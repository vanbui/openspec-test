/*
 * Phase 20 (D-08, D-25 to D-27; NOTIFY-02): the one reminder run. Over the current facts and the UTC today it first
 * writes the server's treatment status where the stored one differs (under the request then risk lock, the baseline
 * first, a scheduled-run status-derived row with no actor), then each reminder rule: treatments, decision reviews,
 * decisions waiting and assessment reviews. Every reminder is claimed by its unique key before it is written, in the
 * subject's own transaction, which re-derives the subject's reminders under its locks (a risk's request, assessment
 * and row; a round's or an assessment's request), so a repeated or concurrent run writes nothing twice and an act
 * cannot commit between the run's read and its claim (record 2, "The Run"; 20-review BT-13). Subjects are read as ids
 * in batches of REMINDER_BATCH_SIZE outside any transaction; a failure in one subject, or in one step's subject query,
 * is counted and the run goes on to the next (20-review BT-15). The one log line holds counts only, never an id, a name
 * or an address (R-08-13).
 */
import { notify, type NotificationEvent, type NotifyStrapi } from "../../api/csrm-notification/services/notification-service";
import { recordRiskHistory } from "../../api/csrm-risk-history-event/services/risk-history";
import { activeRiskSql, isActiveRisk } from "../active-risk";
import {
  RELEASED_PARENT_SQL,
  TREATMENT_APPLICABLE_SQL,
  TREATMENT_DERIVED_STATUS_SQL,
  TREATMENT_EFFECTIVE_PROGRESS_SQL,
  TREATMENT_GOVERNING_DATE_SQL,
} from "../insights/treatment-due-state";
import { addUtcDays, utcToday } from "../insights/utc-date";
import { isRiskRating } from "../risk-scale";
import { applyDecisionReviewStatePredicate, decisionReviewDate, decisionReviewers, decisionReviewState } from "../treatment/decision-review";
import { completingActFacts } from "../treatment/analyst-acts";
import { withRequestLock } from "../../api/csrm-assessment-request/services/request-lock";
import { ReleasedRiskMutationError, withReleasedRiskLocks, withReleasedRiskMutation } from "../treatment/release-baseline";
import { writeReleasedRiskFields } from "../treatment/release-baseline-overlay";
import { eligibleReviewers } from "../treatment/reviewer-eligibility";
import { ASSESSMENT_ASSIGNED_ANALYST_POPULATE, assessmentAssignedAnalyst, loadRiskPeople, type LoadedRiskPeople } from "../treatment/risk-people-repository";
import { deriveTreatmentStatus, effectiveTreatmentProgress, governingTreatmentDate, isTreatmentTracked } from "../treatment/treatment-facts";
import { emailSender } from "../email/email-sender";
import { claimReminderDelivery, linkDeliveryNotification, skipDelivery } from "./reminder-delivery";
import { reminderLeadDays } from "./reminder-policy";
import {
  assessmentReviewCandidates,
  collapseOnePerPerson,
  decisionReviewCandidates,
  decisionWaitingCandidates,
  treatmentCandidates,
  type ReminderCandidate,
} from "./reminder-rules";

export const REMINDER_BATCH_SIZE = 200;
const RISK_UID = "api::csrm-risk.csrm-risk";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";

type RecordValue = Record<string, unknown>;
type Builder = {
  from: (table: string) => Builder;
  select: (...columns: unknown[]) => Builder;
  whereRaw: (sql: string, bindings?: unknown[]) => Builder;
  where: (column: string, operator: string, value: unknown) => Builder;
  orderBy: (column: string, direction: "asc" | "desc") => Builder;
  limit: (value: number) => Builder;
  then: Promise<RecordValue[]>["then"];
};
type RunStrapi = {
  db: {
    connection: ((table: string) => Builder) & { client?: { config?: { client?: unknown } } };
    transaction: <T>(work: (context: { trx: unknown; onCommit?: (callback: () => void) => void }) => Promise<T>) => Promise<T>;
  };
  documents: (uid: string) => { findOne: (query: RecordValue) => Promise<RecordValue | null>; findMany: (query: RecordValue) => Promise<RecordValue[]> };
  log?: { info?: (message: string) => void; error?: (message: string) => void };
};

export type ReminderTrigger = "startup" | "daily" | "act" | "test";
export type ReminderRunResult = { statusesWritten: number; remindersWritten: number; failures: number };

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}
function dateOnly(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}
function instant(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  if (typeof value === "string" && value !== "") {
    const time = /^\d+$/.test(value) ? Number(value) : Date.parse(value);
    return Number.isNaN(time) ? null : new Date(time);
  }
  return null;
}
function dialectOf(strapi: RunStrapi): "sqlite" | "postgres" {
  const client = strapi.db.connection.client?.config?.client;
  return client === "pg" || client === "postgres" || client === "postgresql" ? "postgres" : "sqlite";
}

/** The ids `query` selects, in id order, a batch at a time. */
async function* batchesOf(strapi: RunStrapi, build: () => Builder, idColumn: string, documentIdColumn: string): AsyncGenerator<string[]> {
  let after = 0;
  for (;;) {
    const rows = await build().select(`${idColumn} as id`, `${documentIdColumn} as document_id`).where(idColumn, ">", after).orderBy(idColumn, "asc").limit(REMINDER_BATCH_SIZE);
    if (rows.length === 0) return;
    after = Number(rows[rows.length - 1].id);
    yield rows.map((row) => String(row.document_id));
    if (rows.length < REMINDER_BATCH_SIZE) return;
  }
}

/** Released, active risks as `r`; each step narrows them. */
function releasedRisks(strapi: RunStrapi): Builder {
  return strapi.db.connection("csrm_risks as r").whereRaw(activeRiskSql("r")).whereRaw(RELEASED_PARENT_SQL);
}

/** The phase20 facts the notification envelope stores for a candidate's kind. */
function factsOf(candidate: ReminderCandidate): NotificationEvent["phase20"] & { roundNumber?: number } {
  const facts = candidate.facts;
  switch (candidate.kind) {
    case "treatment-due-soon":
    case "treatment-overdue":
      return { dueDate: String(facts.dueDate) };
    case "treatment-overdue-escalated":
      return { dueDate: String(facts.dueDate), treatmentOwnerDocumentId: typeof facts.treatmentOwnerDocumentId === "string" ? facts.treatmentOwnerDocumentId : null };
    case "decision-waiting":
      return { daysWaiting: Number(facts.daysWaiting), roundNumber: Number(facts.roundNumber) };
    case "decision-review-due":
      return { reviewDate: String(facts.reviewDate), stage: facts.stage as "lead" | "due" | "overdue", subjectKind: facts.subjectKind as "acceptance" | "exception" };
    case "assessment-review-due":
      return { reviewDate: String(facts.reviewDate) };
    default:
      return {};
  }
}

/**
 * One subject's transaction (D-27; 20-15): its claims are sent by email after it commits, never inside it; a rollback
 * sends nothing. A nested call shares the caller's transaction, whose commit runs the callback.
 */
async function inSubjectTransaction(strapi: RunStrapi, now: Date, work: (trx: unknown, claimed: string[]) => Promise<number>): Promise<number> {
  return strapi.db.transaction(async ({ trx, onCommit }) => {
    const claimed: string[] = [];
    const written = await work(trx, claimed);
    if (claimed.length > 0 && onCommit) {
      onCommit(() => {
        void emailSender(strapi)?.flush(claimed, now).catch(() => undefined);
      });
    }
    return written;
  });
}

/** Claims and writes each candidate, in the subject's transaction: the number written; `claimed` gains each delivery. */
async function deliver(strapi: RunStrapi, trx: unknown, requestDocumentId: string, candidates: readonly ReminderCandidate[], now: Date, claimed: string[] = []): Promise<number> {
  let written = 0;
  for (const candidate of collapseOnePerPerson(candidates)) {
    const claim = await claimReminderDelivery(strapi, trx, { reminderKey: candidate.reminderKey, kind: candidate.kind, periodKey: candidate.periodKey, email: true });
    if (claim === null) continue;
    const { roundNumber, ...phase20 } = factsOf(candidate);
    const told = await notify(strapi as unknown as NotifyStrapi, {
      kind: candidate.kind,
      actorDocumentId: null,
      requestDocumentId,
      ...(candidate.subject.riskDocumentId === undefined ? {} : { riskDocumentId: candidate.subject.riskDocumentId }),
      ...(candidate.subject.assessmentDocumentId === undefined ? {} : { assessmentDocumentId: candidate.subject.assessmentDocumentId }),
      ...(roundNumber === undefined ? {} : { roundNumber }),
      // The reminder rules never tell a control owner, so every candidate's part is a notification part.
      recipients: [{ userDocumentId: candidate.recipientDocumentId, part: candidate.part as Exclude<ReminderCandidate["part"], "control-owner"> }],
      phase20,
      at: now,
    });
    if (told.length === 0) {
      await skipDelivery(strapi, claim, "not-readable");
      continue;
    }
    await linkDeliveryNotification(strapi, claim, {
      notificationDocumentId: told[0].notificationId,
      recipientDocumentId: candidate.recipientDocumentId,
      ...(candidate.subject.riskDocumentId === undefined ? {} : { riskDocumentId: candidate.subject.riskDocumentId }),
      ...(candidate.subject.assessmentDocumentId === undefined ? {} : { assessmentDocumentId: candidate.subject.assessmentDocumentId }),
    });
    claimed.push(claim);
    written += 1;
  }
  return written;
}

async function trackingRisk(strapi: RunStrapi, riskDocumentId: string): Promise<RecordValue | null> {
  return strapi.documents(RISK_UID).findOne({ documentId: riskDocumentId, fields: ["documentId", "treatmentAction", "treatmentProgress", "treatmentStatus", "treatmentResolveDate", "targetDate", "closureDate", "withdrawnAt", "residualRating", "decisionReviewDate", "decisionReviewOutcome", "isExempted", "exemptionReviewDate"] });
}

function trackingFacts(loaded: LoadedRiskPeople, risk: RecordValue) {
  return {
    released: loaded.released, treatmentAction: text(risk.treatmentAction), withdrawnAt: text(risk.withdrawnAt), closureDate: dateOnly(risk.closureDate),
    treatmentProgress: text(risk.treatmentProgress), treatmentStatus: text(risk.treatmentStatus), treatmentResolveDate: dateOnly(risk.treatmentResolveDate), targetDate: dateOnly(risk.targetDate),
  };
}

/** Step 1 for one risk: the server's status where the stored one differs; true when written. */
async function writeDerivedStatus(strapi: RunStrapi, riskDocumentId: string, now: Date, requestLock?: "held"): Promise<boolean> {
  const today = utcToday(now);
  return withReleasedRiskMutation({
    strapi, riskDocumentId, actor: null, source: "scheduled-run", now, ...(requestLock ? { requestLock } : {}),
    mutate: async () => {
      const loaded = await loadRiskPeople(strapi, riskDocumentId);
      const risk = loaded ? await trackingRisk(strapi, riskDocumentId) : null;
      if (!loaded || !risk) return false;
      const facts = trackingFacts(loaded, risk);
      const derived = deriveTreatmentStatus(facts, today);
      if (derived === facts.treatmentStatus) return false;
      await writeReleasedRiskFields(strapi, riskDocumentId, { treatmentStatus: derived });
      const governing = governingTreatmentDate(facts);
      await recordRiskHistory(strapi, {
        kind: "status-derived", riskDocumentId, assessmentDocumentId: loaded.assessmentDocumentId, actorDocumentId: null, sourceKind: "scheduled-run", occurredAt: now,
        changes: { fields: [{ field: "treatmentStatus", from: facts.treatmentStatus, to: derived }, { field: "governingDate", from: governing, to: governing }] },
      });
      return true;
    },
  });
}

type SubjectCandidates = { requestDocumentId: string; candidates: ReminderCandidate[] } | null;

/** Steps 2 and 3 for one risk: its treatment and decision review candidates over the current facts. */
async function riskCandidates(strapi: RunStrapi, riskDocumentId: string, now: Date): Promise<SubjectCandidates> {
  const today = utcToday(now);
  const loaded = await loadRiskPeople(strapi, riskDocumentId);
  const risk = loaded ? await trackingRisk(strapi, riskDocumentId) : null;
  if (!loaded || !risk || !loaded.released || loaded.withdrawn) return null;
  const facts = trackingFacts(loaded, risk);
  const candidates: ReminderCandidate[] = [...treatmentCandidates({
    riskDocumentId, governingDate: governingTreatmentDate(facts), tracked: isTreatmentTracked(facts), complete: effectiveTreatmentProgress(facts) === "Complete",
    treatmentOwner: loaded.people.treatmentOwner, riskOwner: loaded.people.riskOwner, assignedAnalyst: loaded.assignedAnalystDocumentId,
  }, today)];
  const completing = await completingActFacts(strapi, riskDocumentId);
  const reviewDate = decisionReviewDate({
    decisionReviewDate: dateOnly(risk.decisionReviewDate), completingActReviewDate: completing.reviewDate, isExempted: risk.isExempted === true,
    exemptionReviewDate: (risk.exemptionReviewDate as string | Date | null) ?? null, hasDecisionRows: completing.hasRows,
  });
  // 20-review BT-07 (D-17, D-25): the act's own eligibility, so the run reminds the reviewer the act would admit, and a
  // risk whose required holder is missing or ineligible reads reviewer-missing here as it does there (no reminder).
  const reviewers = isRiskRating(risk.residualRating)
    ? decisionReviewers({
      residualRating: risk.residualRating, riskOwner: loaded.people.riskOwner, executiveApprover: loaded.people.executiveApprover,
      eligible: await eligibleReviewers(strapi, [loaded.people.riskOwner, loaded.people.executiveApprover]),
    })
    : null;
  const state = decisionReviewState({
    released: loaded.released, closureDate: facts.closureDate, treatmentAction: facts.treatmentAction, isExempted: risk.isExempted === true,
    reviewDate, outcome: text(risk.decisionReviewOutcome), reviewerMissing: reviewers?.missing ?? false,
  }, today);
  const reviewer = reviewers && reviewers.allowed.length > 0
    ? { documentId: reviewers.allowed[0], part: reviewers.allowed[0] === loaded.people.riskOwner && reviewers.required === "risk-owner" ? "risk-owner" as const : "executive-approver" as const }
    : null;
  candidates.push(...decisionReviewCandidates({
    riskDocumentId, reviewDate, state, reviewer, subjectKind: risk.isExempted === true && facts.treatmentAction !== "Accept" ? "exception" : "acceptance",
  }, today));
  return { requestDocumentId: loaded.requestDocumentId, candidates };
}

/** Steps 2 and 3 for one risk, in the caller's transaction. */
async function riskReminders(strapi: RunStrapi, trx: unknown, riskDocumentId: string, now: Date, claimed: string[]): Promise<number> {
  const subject = await riskCandidates(strapi, riskDocumentId, now);
  return subject ? deliver(strapi, trx, subject.requestDocumentId, subject.candidates, now, claimed) : 0;
}

/**
 * The per-act evaluation (D-26): a treatment act or a decision review re-reads its risk's reminders inside the act's
 * own transaction, with the request lock it holds, so a date moved into the lead reminds at once.
 */
export async function evaluateRiskReminders(strapi: unknown, input: Readonly<{ riskDocumentId: string; now: Date }>): Promise<number> {
  const run = strapi as RunStrapi;
  return inSubjectTransaction(run, input.now, (trx, claimed) => riskReminders(run, trx, input.riskDocumentId, input.now, claimed));
}

/**
 * Each risk's latest decision row in the round (17.1's acts and voids, by recordedAt then id), by risk documentId: one
 * read per REMINDER_BATCH_SIZE risks, whatever the round holds.
 */
async function latestDecisionInRound(strapi: RunStrapi, roundDocumentId: string, riskDocumentIds: readonly string[]): Promise<Map<string, Date>> {
  const latest = new Map<string, Date>();
  for (let start = 0; start < riskDocumentIds.length; start += REMINDER_BATCH_SIZE) {
    const rows = await strapi.documents(DECISION_UID).findMany({
      filters: { round: { documentId: { $eq: roundDocumentId } }, risk: { documentId: { $in: riskDocumentIds.slice(start, start + REMINDER_BATCH_SIZE) } } },
      fields: ["recordedAt"], populate: { risk: { fields: ["documentId"] } }, sort: ["recordedAt:desc", "id:desc"],
    });
    for (const row of rows) {
      const riskId = isRecord(row.risk) ? text(row.risk.documentId) : null;
      const at = instant(row.recordedAt);
      // Rows come newest first, so the first per risk is its latest.
      if (riskId && at && !latest.has(riskId)) latest.set(riskId, at);
    }
  }
  return latest;
}

/** One open acceptance round's waiting candidates over the current facts (step 4). */
async function roundCandidates(strapi: RunStrapi, round: Readonly<{ documentId: string; number: unknown; openedAt: unknown }>, now: Date): Promise<SubjectCandidates> {
  const roundId = round.documentId;
  const roundDoc = await strapi.documents("api::csrm-assessment-round.csrm-assessment-round").findOne({ documentId: roundId, fields: ["documentId"], populate: { assessment: { fields: ["documentId"], populate: { assessmentRequest: { fields: ["documentId"] } } } } });
  const assessment = isRecord(roundDoc?.assessment) ? roundDoc.assessment : null;
  const request = assessment && isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
  if (!assessment || !request) return null;
  const opened = instant(round.openedAt) ?? now;
  const risks = await strapi.documents(RISK_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessment.documentId } }, withdrawnAt: { $null: true }, acceptanceState: { $in: ["awaiting-owner", "awaiting-executive"] } },
    fields: ["documentId", "acceptanceState", "withdrawnAt"], populate: { riskOwner: { fields: ["documentId"] }, executiveApprover: { fields: ["documentId"] } }, limit: 1_000,
  });
  // Phase 16 D-13: a withdrawn risk waits on nobody (isActiveRisk, beside the withdrawnAt filter above).
  const active = risks.filter((risk) => isActiveRisk(risk));
  const latest = await latestDecisionInRound(strapi, roundId, active.map((risk) => String(risk.documentId)));
  const pending = active.map((risk) => {
    const owner = risk.acceptanceState === "awaiting-owner";
    const person = owner ? risk.riskOwner : risk.executiveApprover;
    // 20-review BT-06 (research §R8): the act became pending at the later of the round's opening and the risk's latest
    // decision row in this round (the owner's decision an approval now waits on, or the void a decision must be made
    // again after).
    const decided = latest.get(String(risk.documentId));
    const pendingSince = decided && decided.getTime() > opened.getTime() ? decided : opened;
    return { riskDocumentId: String(risk.documentId), recipientDocumentId: isRecord(person) ? text(person.documentId) : null, part: owner ? "risk-owner" as const : "executive-approver" as const, pendingSince };
  });
  const candidates = decisionWaitingCandidates({ roundDocumentId: roundId, assessmentDocumentId: String(assessment.documentId), pending }, now)
    .map((candidate) => ({ ...candidate, facts: { ...candidate.facts, roundNumber: Number(round.number) } }));
  return { requestDocumentId: String(request.documentId), candidates };
}

/** One released assessment's review candidates over the current facts (step 5). */
async function assessmentCandidates(strapi: RunStrapi, assessmentDocumentId: string, now: Date): Promise<SubjectCandidates> {
  const assessment = await strapi.documents(ASSESSMENT_UID).findOne({ documentId: assessmentDocumentId, fields: ["documentId", "nextReviewDate", "assessmentStatus", "approvalDate"], populate: ASSESSMENT_ASSIGNED_ANALYST_POPULATE });
  const request = assessment && isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
  if (!assessment || !request || assessment.assessmentStatus !== "approved" || assessment.approvalDate === null || assessment.approvalDate === undefined) return null;
  // 20-review BT-08 (D-25; record 2): the assignee, else the releasing analyst while an eligible human Security Analyst.
  const analyst = await assessmentAssignedAnalyst(strapi, assessment);
  const candidates = assessmentReviewCandidates({ assessmentDocumentId, nextReviewDate: dateOnly(assessment.nextReviewDate), assignedAnalyst: analyst }, utcToday(now));
  return { requestDocumentId: String(request.documentId), candidates };
}

/**
 * Whether a claimed reminder still applies now (20-15; D-25: reminders stop when the work is done, the date moves, the
 * round closes or the risk closes): its key is among its subject's current candidates, after the one-per-person rule.
 * The email sender reads it at send time; an answer of false is recorded skipped, superseded.
 */
export async function reminderStillApplies(strapi: unknown, delivery: Readonly<{ kind: string; reminderKey: string; riskDocumentId: string | null; assessmentDocumentId: string | null }>, now: Date): Promise<boolean> {
  const run = strapi as RunStrapi;
  const holds = (subject: SubjectCandidates) => subject !== null && collapseOnePerPerson(subject.candidates).some((candidate) => candidate.reminderKey === delivery.reminderKey);
  if (delivery.kind === "decision-waiting") {
    if (delivery.assessmentDocumentId === null) return false;
    const open = await run.documents("api::csrm-assessment-round.csrm-assessment-round").findMany({
      filters: { assessment: { documentId: { $eq: delivery.assessmentDocumentId } }, kind: { $eq: "acceptance" }, closedAt: { $null: true } },
      fields: ["documentId", "number", "openedAt"], limit: 10,
    });
    for (const round of open) {
      if (holds(await roundCandidates(run, { documentId: String(round.documentId), number: round.number, openedAt: round.openedAt }, now))) return true;
    }
    return false;
  }
  if (delivery.kind === "assessment-review-due") {
    return delivery.assessmentDocumentId !== null && holds(await assessmentCandidates(run, delivery.assessmentDocumentId, now));
  }
  return delivery.riskDocumentId !== null && holds(await riskCandidates(run, delivery.riskDocumentId, now));
}

/** Step 4: each open acceptance round's pending acts older than the waiting threshold. */
async function waitingReminders(strapi: RunStrapi, now: Date, result: ReminderRunResult): Promise<void> {
  const open = await strapi.db.connection("csrm_assessment_rounds as ro")
    .select("ro.document_id as round_id", "ro.number as number", "ro.opened_at as opened_at")
    .whereRaw("ro.kind = 'acceptance' AND ro.closed_at IS NULL") as unknown as RecordValue[];
  for (const round of open) {
    try {
      const facts = { documentId: String(round.round_id), number: round.number, openedAt: round.opened_at };
      const subject = await roundCandidates(strapi, facts, now);
      if (!subject) continue;
      // BT-13: re-derived under the request's lock, so a decision recorded meanwhile is seen before the claim.
      result.remindersWritten += await withRequestLock(strapi as never, subject.requestDocumentId, () => inSubjectTransaction(strapi, now, async (trx, claimed) => {
        const current = await roundCandidates(strapi, facts, now);
        return current ? deliver(strapi, trx, current.requestDocumentId, current.candidates, now, claimed) : 0;
      }));
    } catch {
      result.failures += 1;
    }
  }
}

/** Step 5: released assessments whose next review falls within the lead, to their assigned analyst. */
async function assessmentReviewReminders(strapi: RunStrapi, now: Date, result: ReminderRunResult): Promise<void> {
  const today = utcToday(now);
  const horizon = addUtcDays(today, reminderLeadDays());
  const build = () => strapi.db.connection("csrm_assessments as a")
    .whereRaw("a.assessment_status = 'approved' AND a.approval_date IS NOT NULL AND a.next_review_date IS NOT NULL")
    .whereRaw("a.next_review_date <= ?", [horizon]);
  for await (const ids of batchesOf(strapi, build, "a.id", "a.document_id")) {
    for (const id of ids) {
      try {
        const subject = await assessmentCandidates(strapi, id, now);
        if (!subject) continue;
        // BT-13: re-derived under the request's lock, so a reassignment or a new review date meanwhile is seen first.
        result.remindersWritten += await withRequestLock(strapi as never, subject.requestDocumentId, () => inSubjectTransaction(strapi, now, async (trx, claimed) => {
          const current = await assessmentCandidates(strapi, id, now);
          return current ? deliver(strapi, trx, current.requestDocumentId, current.candidates, now, claimed) : 0;
        }));
      } catch {
        result.failures += 1;
      }
    }
  }
}

/** The whole run, its steps in order; never throws for one subject's failure or one step's subject query (BT-15). */
export async function runReminders(strapi: unknown, input: Readonly<{ now: Date; trigger: ReminderTrigger }>): Promise<ReminderRunResult> {
  const run = strapi as RunStrapi;
  const { now } = input;
  const today = utcToday(now);
  const result: ReminderRunResult = { statusesWritten: 0, remindersWritten: 0, failures: 0 };
  // 20-review BT-15: a step whose subject query fails is one failure, and the later steps still run.
  const step = async (work: () => Promise<void>) => {
    try { await work(); } catch { result.failures += 1; }
  };
  // 1. Status drift: applicable open risks whose stored status differs from the derived one.
  await step(async () => {
    const drift = () => releasedRisks(run).whereRaw(`${TREATMENT_APPLICABLE_SQL} AND r.closure_date IS NULL`)
      .whereRaw(`COALESCE(r.treatment_status, '') <> COALESCE(${TREATMENT_DERIVED_STATUS_SQL}, '')`, [today]);
    for await (const ids of batchesOf(run, drift, "r.id", "r.document_id")) {
      for (const id of ids) {
        try {
          if (await writeDerivedStatus(run, id, now)) result.statusesWritten += 1;
        } catch (error) {
          // 20-review BT-19: a risk the SQL takes as released but the released rule does not (its request has left a
          // released status, or its release facts are partial) is not the run's to write, so it is passed by, not failed.
          if (!(error instanceof ReleasedRiskMutationError)) result.failures += 1;
        }
      }
    }
  });
  // 2 and 3. Treatments in their lead or overdue, and decision reviews due soon, due or overdue.
  await step(async () => {
    const horizon = addUtcDays(today, reminderLeadDays());
    const treatment = () => releasedRisks(run).whereRaw(`${TREATMENT_APPLICABLE_SQL} AND r.closure_date IS NULL AND ${TREATMENT_EFFECTIVE_PROGRESS_SQL} <> 'Complete'`)
      .whereRaw(`${TREATMENT_GOVERNING_DATE_SQL} <= ?`, [horizon]);
    const reviewDueSoon = () => applyDecisionReviewStatePredicate(releasedRisks(run), "due-soon", { today, dialect: dialectOf(run) });
    const reviewOverdue = () => applyDecisionReviewStatePredicate(releasedRisks(run), "overdue", { today, dialect: dialectOf(run) });
    const seen = new Set<string>();
    for (const build of [treatment, reviewDueSoon, reviewOverdue]) {
      for await (const ids of batchesOf(run, build, "r.id", "r.document_id")) {
        for (const id of ids) {
          if (seen.has(id)) continue;
          seen.add(id);
          try {
            // BT-13: under the risk's locks (request, assessment, row), re-derived inside them; riskCandidates passes by
            // a risk that is not released by the released rule (BT-19), writing nothing.
            result.remindersWritten += await withReleasedRiskLocks(run, id, () => inSubjectTransaction(run, now, (trx, claimed) => riskReminders(run, trx, id, now, claimed)));
          } catch {
            result.failures += 1;
          }
        }
      }
    }
  });
  // 4 and 5.
  await step(() => waitingReminders(run, now, result));
  await step(() => assessmentReviewReminders(run, now, result));
  // 20-15 (D-27): the retries, pending and failed deliveries within their bounds; tracked by the sender, not awaited.
  void emailSender(run)?.flushPending(now);
  run.log?.info?.(JSON.stringify({ event: "csrm.reminders.run", trigger: input.trigger, today, ...result }));
  return result;
}

/** A run that never rejects: one error line on a failure, naming its trigger and the error's name only. */
async function settledRun(strapi: unknown, now: Date, trigger: "startup" | "daily"): Promise<ReminderRunResult | null> {
  try {
    return await runReminders(strapi, { now, trigger });
  } catch (error) {
    (strapi as RunStrapi).log?.error?.(JSON.stringify({ event: "csrm.reminders.run.failed", trigger, error: error instanceof Error ? error.name : "unknown" }));
    return null;
  }
}

/** The start-up run: never fails boot; one error line on a failure, counts only. */
export async function runStartupReminders(strapi: unknown, now: Date): Promise<ReminderRunResult | null> {
  return settledRun(strapi, now, "startup");
}

/** The daily job's run (20-review BT-15): never rejects to the scheduler; one error line on a failure, as at start-up. */
export async function runDailyReminders(strapi: unknown, now: Date): Promise<ReminderRunResult | null> {
  return settledRun(strapi, now, "daily");
}
