import type { Core } from "@strapi/strapi";

import { ACTIVE_RISK_FILTER } from "../csrm/active-risk";
import { addUtcDays, utcDateToInstant, utcToday } from "../csrm/insights/utc-date";
import { deriveRating, type Consequence, type Likelihood } from "../csrm/risk-scale";
import { completeAiRun, createRunningAiRun, failAiRun, type CreateRunningAiRunInput } from "../api/csrm-ai-run/services/ai-run-record";
import { readRiskHistory, recordRiskHistory } from "../api/csrm-risk-history-event/services/risk-history";
import { csrmUatFixturesEnabled } from "./seed-plan";

/*
 * Phase 21 (D-08, D-28; Orchestrator Confirmation; F-W3, F-W24; docs/contract-gaps/phase-21-stage-history.md, "Write
 * Discipline"; the Phase 16 record's Phase 21 amendment; phase-21-ai-job-history.md): the time-relative management
 * metrics fixture. It gives every Phase 21 figure deterministic records in a fresh E2E database and in the development
 * database, behind csrmUatFixturesEnabled() as every CSRM fixture is, reconciled at each start to today (UTC).
 *
 * - Twelve released requests of Jane's walk every stage with known episode lengths (response, rework and acceptance
 *   rounds included; every acceptance round completes, because only closeAcceptanceRoundAndReopen writes a recalled or
 *   returned outcome, acceptance-round-close.unit); ten were released within the last six months, so
 *   every stage's 90th percentile has its sample, and two earlier ones carry the twelve-month trend. Each has one Risk
 *   whose positions feed the heat map; one Risk has no residual position (not on the scale, Not rated).
 * - Open requests stand in every open stage and every ageing band: intake 6-10, questionnaire 3-5, drafting 6-10 (left
 *   unassigned, so a Security Analyst can pick it up), response over 10, rework 3-5, acceptance 0-2; one predates the
 *   history (no stage row: Not recorded); one was returned to its Requestor as a draft. The 0-2 band is held by an
 *   acceptance round's opening, which the analyst Home's Recent activity does not list: every event the feed lists
 *   (a submission, a questionnaire's release, a generated draft, a release) is older than the Phase 7 fixture's release
 *   five days ago, so the feed's eight newest events, which analyst-insights.spec.ts reads, never lose it to this fixture.
 * - The Risks' residual reviews, closures and a reopening are history rows created once, with their occurredAt set at
 *   creation, through Phase 16's writer (never updated: a later start finds them and creates none); one closure has no
 *   row, and one closure date an analyst wrote lies in the future.
 * - AI runs, through ai-run-record.ts's functions: a failed attempt 1 and a completed attempt 2 of one job inside the
 *   seven-day window, a failed run with no job (no recovery, F-W19), an interrupted run inside the window, a failed run
 *   outside it and a failed run on the request returned to draft. The functions stamp the clock, so each run's times are
 *   then moved to its day offset on this seed path (phase-21-ai-job-history.md names this file their writer).
 *
 * Stage rows are reconciled by (request number, sequence) through this file, the one other writer 21-05's guard names;
 * nothing is deleted. Each request's facts (its status, questionnaire, assessment, gate and rounds) are written to match
 * its latest stage row, so the stage-history oracle holds, and the round times and approval dates equal the rows'
 * instants. Every Risk read applies the active-risk rule. The requests carry the division `Phase 21 Metrics`, so a report
 * scoped to it reads the fixture alone, and an updatedAt older than every other fixture of Jane's, set after the writes
 * at each start, so her default list, sorted by last update, keeps every other spec's first page. For the same reason
 * their assessments' generatedDate is older than every other assessment of Jane's: My risk assessments sorts by it,
 * newest first, and the stage history, not this date, times the drafting stage.
 *
 * The browser specs duplicate these numbers, titles and offsets by value.
 */

const OWNER_EMAIL = "jane.doe@idambox.com";
const ANALYST_EMAIL = "bob.doe@idambox.com";

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const QUESTIONNAIRE_UID = "api::csrm-questionnaire.csrm-questionnaire";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const STAGE_UID = "api::csrm-stage-transition.csrm-stage-transition";
const RUN_UID = "api::csrm-ai-run.csrm-ai-run";
const USER_UID = "api::idambox-user.idambox-user";

type StageName = "intake" | "questionnaire" | "drafting" | "response" | "rework" | "acceptance" | "released" | "returned-to-draft";

/** One released request: its release's day offset, its stage lengths in days, and its one Risk's positions. */
type ReleasedFixture = {
  key: string;
  requestNumber: string;
  title: string;
  assessmentNumber: string;
  riskNumber: string;
  assessmentType: "Project" | "BAU" | "Other";
  /** The release (approvalDate) as whole days from today. */
  releasedDay: number;
  /** Days in intake, questionnaire, drafting, response and rework, then each acceptance round, in order. */
  days: { intake: number; questionnaire: number; drafting: number; response: number; rework: number };
  /** Each acceptance round in order and its days; each completes (the fixture writes no early close). */
  acceptance: readonly { days: number; outcome: "completed" }[];
  inherent: { likelihood: Likelihood; consequence: Consequence };
  residual: { likelihood: Likelihood; consequence: Consequence } | null;
};

const released = (
  index: number,
  title: string,
  assessmentType: ReleasedFixture["assessmentType"],
  releasedDay: number,
  days: ReleasedFixture["days"],
  acceptance: ReleasedFixture["acceptance"],
  inherent: ReleasedFixture["inherent"],
  residual: ReleasedFixture["residual"],
): ReleasedFixture => {
  const key = `REL-${String(index).padStart(2, "0")}`;
  return {
    key,
    requestNumber: `RAR-E2E-P21-${key}`,
    title: `Phase 21 metrics ${title}`,
    assessmentNumber: `ASM-E2E-P21-${key}`,
    riskNumber: `RSK-E2E-P21-${key}`,
    assessmentType,
    releasedDay,
    days,
    acceptance,
    inherent,
    residual,
  };
};

const L = (likelihood: Likelihood, consequence: Consequence) => ({ likelihood, consequence });

/** The open requests, one per open stage, the predating request and the returned draft. */
const OPEN_REQUESTS = Object.freeze({
  intake: { requestNumber: "RAR-E2E-P21-INTAKE-001", title: "Phase 21 metrics supplier portal single sign-on", assessmentType: "Project" },
  questionnaire: { requestNumber: "RAR-E2E-P21-QUESTIONNAIRE-001", title: "Phase 21 metrics records archive migration", assessmentType: "BAU", questionnaireNumber: "QUES-E2E-P21-QUESTIONNAIRE-001" },
  drafting: { requestNumber: "RAR-E2E-P21-DRAFTING-001", title: "Phase 21 metrics field service tablet rollout", assessmentType: "Project", assessmentNumber: "ASM-E2E-P21-DRAFTING-001" },
  response: { requestNumber: "RAR-E2E-P21-RESPONSE-001", title: "Phase 21 metrics customer chat assistant", assessmentType: "Project", assessmentNumber: "ASM-E2E-P21-RESPONSE-001" },
  rework: { requestNumber: "RAR-E2E-P21-REWORK-001", title: "Phase 21 metrics treasury payment gateway", assessmentType: "BAU", assessmentNumber: "ASM-E2E-P21-REWORK-001" },
  acceptance: { requestNumber: "RAR-E2E-P21-ACCEPTANCE-001", title: "Phase 21 metrics warehouse sensor network", assessmentType: "Other", assessmentNumber: "ASM-E2E-P21-ACCEPTANCE-001" },
  predating: { requestNumber: "RAR-E2E-P21-PREDATING-001", title: "Phase 21 metrics legacy intranet decommission", assessmentType: "BAU", assessmentNumber: "ASM-E2E-P21-PREDATING-001" },
  returned: { requestNumber: "RAR-E2E-P21-RETURNED-001", title: "Phase 21 metrics contractor laptop pool", assessmentType: "Other" },
} as const);

export const MANAGEMENT_METRICS_FIXTURE = Object.freeze({
  /** Every request's division: a report or register list scoped to it reads the fixture alone. */
  division: "Phase 21 Metrics",
  businessUnit: "Metrics Office",
  requestPrefix: "RAR-E2E-P21-",
  riskPrefix: "RSK-E2E-P21-",
  released: Object.freeze([
    released(1, "identity governance platform upgrade", "Project", -12, { intake: 1, questionnaire: 3, drafting: 2, response: 4, rework: 2 }, [{ days: 2, outcome: "completed" }], L("Almost certain", "Severe"), L("Likely", "Severe")),
    released(2, "payroll vendor onboarding", "BAU", -20, { intake: 2, questionnaire: 4, drafting: 3, response: 5, rework: 1 }, [{ days: 3, outcome: "completed" }], L("Likely", "Major"), L("Possible", "Major")),
    released(3, "data warehouse cloud migration", "Project", -28, { intake: 1, questionnaire: 5, drafting: 2, response: 6, rework: 3 }, [{ days: 4, outcome: "completed" }], L("Likely", "Moderate"), L("Possible", "Moderate")),
    released(4, "mobile banking release train", "Project", -36, { intake: 3, questionnaire: 2, drafting: 4, response: 3, rework: 2 }, [{ days: 2, outcome: "completed" }], L("Possible", "Minor"), L("Unlikely", "Minor")),
    released(5, "branch network refresh", "BAU", -44, { intake: 2, questionnaire: 6, drafting: 1, response: 7, rework: 2 }, [{ days: 7, outcome: "completed" }], L("Almost certain", "Major"), L("Possible", "Severe")),
    released(6, "board portal replacement", "Other", -52, { intake: 4, questionnaire: 3, drafting: 3, response: 4, rework: 4 }, [{ days: 2, outcome: "completed" }], L("Possible", "Major"), L("Rare", "Major")),
    released(7, "claims document scanning", "BAU", -60, { intake: 1, questionnaire: 2, drafting: 5, response: 5, rework: 1 }, [{ days: 3, outcome: "completed" }], L("Likely", "Severe"), L("Unlikely", "Moderate")),
    released(8, "contact centre telephony", "Project", -68, { intake: 5, questionnaire: 4, drafting: 2, response: 8, rework: 2 }, [{ days: 1, outcome: "completed" }], L("Unlikely", "Major"), null),
    released(9, "endpoint encryption rollout", "BAU", -76, { intake: 2, questionnaire: 3, drafting: 6, response: 3, rework: 3 }, [{ days: 5, outcome: "completed" }], L("Possible", "Moderate"), L("Rare", "Minor")),
    released(10, "partner API gateway", "Project", -90, { intake: 3, questionnaire: 7, drafting: 2, response: 4, rework: 1 }, [{ days: 2, outcome: "completed" }], L("Likely", "Major"), L("Likely", "Moderate")),
    released(11, "enterprise backup modernisation", "BAU", -230, { intake: 2, questionnaire: 2, drafting: 2, response: 2, rework: 2 }, [{ days: 2, outcome: "completed" }], L("Almost certain", "Severe"), L("Likely", "Major")),
    released(12, "fleet telematics platform", "Other", -290, { intake: 3, questionnaire: 3, drafting: 3, response: 3, rework: 3 }, [{ days: 3, outcome: "completed" }], L("Likely", "Minor"), L("Possible", "Minor")),
  ] as readonly ReleasedFixture[]),
  open: OPEN_REQUESTS,
  /** The AI runs' jobs, by the attempt each holds. */
  jobs: Object.freeze({
    retried: "00000000-0000-4000-8000-000000002101",
    interrupted: "00000000-0000-4000-8000-000000002102",
    outsideWindow: "00000000-0000-4000-8000-000000002103",
    returnedDraft: "00000000-0000-4000-8000-000000002104",
  }),
});

/**
 * Every other day the fixture writes, as whole UTC days from the run's today, each at least three days from a band or
 * window edge in the direction time moves (07 D-23's rule): the open requests' stage entries (each band's working days
 * hold on any weekday), the Risks' history and closures, and the AI runs' starts.
 */
export const MANAGEMENT_METRICS_DAY_OFFSETS = Object.freeze({
  "RAR-E2E-P21-INTAKE-001.intake": -11,
  "RAR-E2E-P21-QUESTIONNAIRE-001.intake": -10,
  "RAR-E2E-P21-QUESTIONNAIRE-001.questionnaire": -6,
  "RAR-E2E-P21-DRAFTING-001.intake": -20,
  "RAR-E2E-P21-DRAFTING-001.questionnaire": -16,
  "RAR-E2E-P21-DRAFTING-001.drafting": -11,
  "RAR-E2E-P21-RESPONSE-001.intake": -40,
  "RAR-E2E-P21-RESPONSE-001.questionnaire": -36,
  "RAR-E2E-P21-RESPONSE-001.drafting": -31,
  "RAR-E2E-P21-RESPONSE-001.response": -25,
  "RAR-E2E-P21-REWORK-001.intake": -30,
  "RAR-E2E-P21-REWORK-001.questionnaire": -27,
  "RAR-E2E-P21-REWORK-001.drafting": -22,
  "RAR-E2E-P21-REWORK-001.response": -15,
  "RAR-E2E-P21-REWORK-001.rework": -6,
  "RAR-E2E-P21-ACCEPTANCE-001.intake": -45,
  "RAR-E2E-P21-ACCEPTANCE-001.questionnaire": -42,
  "RAR-E2E-P21-ACCEPTANCE-001.drafting": -38,
  "RAR-E2E-P21-ACCEPTANCE-001.response": -32,
  "RAR-E2E-P21-ACCEPTANCE-001.rework": -24,
  "RAR-E2E-P21-ACCEPTANCE-001.acceptance": 0,
  /** Submitted before the fixture's first stage row, with no row of its own: its stage reads Not recorded. */
  "RAR-E2E-P21-PREDATING-001.submittedDate": -320,
  "RAR-E2E-P21-RETURNED-001.intake": -8,
  "RAR-E2E-P21-RETURNED-001.returned-to-draft": -5,
  /** RSK-…-REL-11: a residual review from Critical to High. */
  "RSK-E2E-P21-REL-11.residual-reviewed": -100,
  /** RSK-…-REL-03: a residual review from High to Moderate. */
  "RSK-E2E-P21-REL-03.residual-reviewed": -10,
  /** RSK-…-REL-12: closed, then reopened. */
  "RSK-E2E-P21-REL-12.risk-closed": -200,
  "RSK-E2E-P21-REL-12.risk-reopened": -120,
  /** RSK-…-REL-06: closed, with its row. */
  "RSK-E2E-P21-REL-06.risk-closed": -20,
  /** RSK-…-REL-10: a closure with no row. */
  "RSK-E2E-P21-REL-10.closureDate": -45,
  /** RSK-…-REL-04: a closure date an analyst wrote in the future, with no row. */
  "RSK-E2E-P21-REL-04.closureDate": 10,
  /** The AI runs' starts. */
  "run.retried.attempt-1": -2,
  "run.retried.attempt-2": -2,
  "run.no-job": -3,
  "run.interrupted": -1,
  "run.outside-window": -20,
  "run.returned-draft": -2,
  /** Every fixture request's updatedAt: older than every other fixture of Jane's. */
  "request.updatedAt": -400,
  /** Every fixture assessment's generatedDate: older than every other assessment of Jane's (My risk assessments' order). */
  "assessment.generatedDate": -400,
} as const);
type DayOffsetKey = keyof typeof MANAGEMENT_METRICS_DAY_OFFSETS;

type SeedDocument = { documentId: string; [key: string]: unknown };
type SeedDocumentService = {
  create: (input: { data: Record<string, unknown> }) => Promise<SeedDocument>;
  findMany: (input: Record<string, unknown>) => Promise<SeedDocument[]>;
  update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<SeedDocument>;
};

export type SeedManagementMetricsOptions = {
  /** The clock the fixture is anchored on. Tests pass a fixed instant. */
  now?: () => Date;
};

function service(strapi: Core.Strapi, uid: string): SeedDocumentService {
  return strapi.documents(uid as never) as unknown as SeedDocumentService;
}

async function required(strapi: Core.Strapi, email: string): Promise<string> {
  const [user] = await service(strapi, USER_UID).findMany({ filters: { email: { $eqi: email } }, fields: ["documentId"], limit: 1 });
  if (!user) throw new Error(`Phase 21 management metrics fixture person ${email} was not found.`);
  return user.documentId;
}

/** Updates the one record matching the filters, or creates it. */
async function reconcile(strapi: Core.Strapi, uid: string, filters: Record<string, unknown>, data: Record<string, unknown>): Promise<SeedDocument> {
  const documents = service(strapi, uid);
  const [existing] = await documents.findMany({ filters, limit: 1 });
  return existing ? documents.update({ documentId: existing.documentId, data }) : documents.create({ data });
}

type Clock = {
  today: string;
  /** Midnight UTC of the day `offset` days from today, plus `minutes`, as a Date. */
  at: (offset: number, minutes?: number) => Date;
  day: (offset: number) => string;
};

function clockOf(now: Date): Clock {
  const today = utcToday(now);
  return {
    today,
    at: (offset, minutes = 0) => new Date(utcDateToInstant(addUtcDays(today, offset)).getTime() + minutes * 60_000),
    day: (offset) => addUtcDays(today, offset),
  };
}

const offset = (key: DayOffsetKey): number => MANAGEMENT_METRICS_DAY_OFFSETS[key];

type StageRowSpec = { stage: StageName; at: Date; cause: string; round?: string | null };

/**
 * Writes a request's stage rows by sequence (1, 2, …): each existing row is moved to its spec, each missing one created.
 * Rows a development session appended after them are left as they are; nothing is deleted.
 */
async function reconcileStageRows(strapi: Core.Strapi, requestDocumentId: string, actor: string, rows: readonly StageRowSpec[]): Promise<void> {
  const stageRows = service(strapi, STAGE_UID);
  for (const [index, row] of rows.entries()) {
    const sequence = index + 1;
    const data = { stage: row.stage, enteredAt: row.at.toISOString(), cause: row.cause, enteredBy: actor, round: row.round ?? null };
    const [existing] = await stageRows.findMany({ filters: { request: { documentId: { $eq: requestDocumentId } }, sequence: { $eq: sequence } }, limit: 1 });
    if (existing) await stageRows.update({ documentId: existing.documentId, data });
    else await stageRows.create({ data: { ...data, request: requestDocumentId, sequence } });
  }
}

async function reconcileRound(
  strapi: Core.Strapi,
  assessmentDocumentId: string,
  round: { kind: "response" | "acceptance"; number: number; openedAt: Date; closedAt: Date | null; outcome: string | null; actor: string },
): Promise<string> {
  const data = {
    assessment: assessmentDocumentId,
    kind: round.kind,
    number: round.number,
    openedAt: round.openedAt.toISOString(),
    openedBy: round.actor,
    closedAt: round.closedAt ? round.closedAt.toISOString() : null,
    closedBy: round.closedAt ? round.actor : null,
    outcome: round.outcome,
    ...(round.kind === "response" ? { message: "Please confirm the risks and their owners." } : {}),
  };
  const document = await reconcile(strapi, ROUND_UID, {
    assessment: { documentId: { $eq: assessmentDocumentId } },
    kind: { $eq: round.kind },
    number: { $eq: round.number },
  }, data);
  return document.documentId;
}

type People = { owner: string; analyst: string };

function requestData(
  fixture: { requestNumber: string; title: string; assessmentType: string },
  people: People,
  facts: { requestStatus: string; submittedDate: Date | null; assigned: boolean; revertedAt?: Date | null },
): Record<string, unknown> {
  return {
    requestNumber: fixture.requestNumber,
    title: fixture.title,
    description: `${fixture.title.replace(/^Phase 21 metrics /u, "")}: a dedicated Phase 21 management metrics fixture request.`,
    assessmentType: fixture.assessmentType,
    division: MANAGEMENT_METRICS_FIXTURE.division,
    businessUnit: MANAGEMENT_METRICS_FIXTURE.businessUnit,
    businessPurpose: "Keep the management metrics fixture deterministic.",
    businessCriticality: "Moderate",
    thirdPartyInvolvement: false,
    thirdPartyDetails: null,
    regulatoryRequirements: "None identified.",
    requestStatus: facts.requestStatus,
    submittedDate: facts.submittedDate ? facts.submittedDate.toISOString() : null,
    dueDate: null,
    revertReason: facts.revertedAt ? "Please add the contractor numbers and the laptop models." : null,
    revertedAt: facts.revertedAt ? facts.revertedAt.toISOString() : null,
    revertedBy: facts.revertedAt ? people.analyst : null,
    requestor: people.owner,
    assignedAnalyst: facts.assigned ? people.analyst : null,
    assignedAt: facts.assigned && facts.submittedDate ? facts.submittedDate.toISOString() : null,
    assignedBy: facts.assigned ? people.analyst : null,
  };
}

/** A released request's stage rows and rounds from its release backwards; returns the rows, the first instant and the gate. */
function releasedTimeline(fixture: ReleasedFixture, clock: Clock): {
  rows: (StageRowSpec & { roundKey?: string })[];
  rounds: { key: string; kind: "response" | "acceptance"; number: number; openedAt: Date; closedAt: Date; outcome: string }[];
  submittedAt: Date;
  draftedAt: Date;
  sharedAt: Date;
  releasedAt: Date;
} {
  const { days } = fixture;
  const acceptanceDays = fixture.acceptance.reduce((sum, round) => sum + round.days, 0);
  const total = days.intake + days.questionnaire + days.drafting + days.response + days.rework + acceptanceDays;
  let day = fixture.releasedDay - total;
  let minute = 0;
  const rows: (StageRowSpec & { roundKey?: string })[] = [];
  const rounds: { key: string; kind: "response" | "acceptance"; number: number; openedAt: Date; closedAt: Date; outcome: string }[] = [];
  const next = (stage: StageName, cause: string, length: number, roundKey?: string): Date => {
    const at = clock.at(day, minute);
    rows.push({ stage, at, cause, ...(roundKey ? { roundKey } : {}) });
    day += length;
    minute += 1;
    return at;
  };
  const submittedAt = next("intake", "request-submitted", days.intake);
  next("questionnaire", "questionnaire-released", days.questionnaire);
  const draftedAt = next("drafting", "answers-submitted", days.drafting);
  const sharedAt = next("response", "response-round-opened", days.response, "response-1");
  const responseClosedAt = next("rework", "response-round-closed", days.rework, "response-1");
  rounds.push({ key: "response-1", kind: "response", number: 1, openedAt: sharedAt, closedAt: responseClosedAt, outcome: "closed" });
  fixture.acceptance.forEach((round, index) => {
    const key = `acceptance-${index + 1}`;
    const openedAt = next("acceptance", "final-assessment-submitted", round.days, key);
    rounds.push({ key, kind: "acceptance", number: index + 1, openedAt, closedAt: clock.at(day, minute), outcome: round.outcome });
  });
  const releasedAt = next("released", "released-and-closed", 0, `acceptance-${fixture.acceptance.length}`);
  return { rows, rounds, submittedAt, draftedAt, sharedAt, releasedAt };
}

const POST_RELEASE_RESET = Object.freeze({
  treatmentCompletedAt: null, treatmentCompletedBy: null, treatmentEvidence: null, treatmentResolveDate: null, treatmentPlan: "Deliver the agreed controls.",
  residualRatingOverrideReason: null, residualRatingRationale: null, controlEffectiveness: null, closureDate: null, closedBy: null, closureReason: null,
  isExempted: false, exemptionReviewDate: null, decisionReviewDate: null, decisionReviewOutcome: null, targetDate: null, identifiedDate: null,
});

/** The Risk number's active Risk, reconciled by number (Phase 16 D-13: the read applies the active-risk rule). */
async function reconcileRisk(strapi: Core.Strapi, riskNumber: string, data: Record<string, unknown>): Promise<SeedDocument> {
  const risks = strapi.documents("api::csrm-risk.csrm-risk" as never) as unknown as SeedDocumentService;
  const [existing] = await risks.findMany({ filters: { $and: [ACTIVE_RISK_FILTER, { riskNumber: { $eq: riskNumber } }] }, limit: 1 });
  return existing ? risks.update({ documentId: existing.documentId, data }) : risks.create({ data: { ...data, riskNumber } });
}

type HistorySpec = {
  kind: "residual-reviewed" | "risk-closed" | "risk-reopened";
  at: Date;
  reason: string;
  fields: { field: string; from: string | null; to: string | null }[];
};

/** Creates each history row the Risk does not hold yet, with its occurredAt set at creation; never updates one. */
async function ensureHistory(strapi: Core.Strapi, risk: { documentId: string; assessmentDocumentId: string }, actor: string, rows: readonly HistorySpec[]): Promise<void> {
  if (rows.length === 0) return;
  const page = await readRiskHistory(strapi, { riskDocumentId: risk.documentId, pageSize: 100 });
  const held = new Set(page.events.map((event) => event.kind));
  for (const row of rows) {
    if (held.has(row.kind)) continue;
    await recordRiskHistory(strapi, {
      kind: row.kind,
      riskDocumentId: risk.documentId,
      assessmentDocumentId: risk.assessmentDocumentId,
      actorDocumentId: actor,
      sourceKind: "post-release",
      occurredAt: row.at,
      reason: row.reason,
      changes: { fields: row.fields, actorPart: "security-analyst" },
    });
  }
}

async function reconcileReleased(strapi: Core.Strapi, clock: Clock, people: People): Promise<void> {
  for (const fixture of MANAGEMENT_METRICS_FIXTURE.released) {
    const timeline = releasedTimeline(fixture, clock);
    const request = await reconcile(strapi, REQUEST_UID, { requestNumber: { $eq: fixture.requestNumber } },
      requestData(fixture, people, { requestStatus: "approved", submittedDate: timeline.submittedAt, assigned: true }));
    const inherentRating = deriveRating(fixture.inherent.likelihood, fixture.inherent.consequence);
    const residualRating = fixture.residual ? deriveRating(fixture.residual.likelihood, fixture.residual.consequence) : null;
    const assessment = await reconcile(strapi, ASSESSMENT_UID, { assessmentNumber: { $eq: fixture.assessmentNumber } }, {
      assessmentNumber: fixture.assessmentNumber,
      assessmentStatus: "approved",
      summary: `Released management metrics fixture assessment for ${fixture.title.replace(/^Phase 21 metrics /u, "")}.`,
      overallRating: residualRating ?? inherentRating,
      overallControlEffectiveness: "Partially Effective",
      generatedDate: clock.at(offset("assessment.generatedDate")).toISOString(),
      assessmentDate: timeline.releasedAt.toISOString(),
      approvalDate: timeline.releasedAt.toISOString(),
      nextReviewDate: null,
      generatedBy: people.analyst,
      reviewedBy: people.analyst,
      approvedBy: people.analyst,
      sharedWithParticipantsAt: timeline.sharedAt.toISOString(),
      sharedWithParticipantsBy: people.analyst,
      assessmentRequest: request.documentId,
    });
    const roundIds = new Map<string, string>();
    for (const round of timeline.rounds) {
      roundIds.set(round.key, await reconcileRound(strapi, assessment.documentId, { ...round, actor: people.analyst }));
    }
    await reconcileStageRows(strapi, request.documentId, people.analyst, timeline.rows.map((row) => ({
      stage: row.stage, at: row.at, cause: row.cause, round: row.roundKey ? roundIds.get(row.roundKey) ?? null : null,
    })));

    const closure = closureOf(fixture.riskNumber, clock, people);
    const risk = await reconcileRisk(strapi, fixture.riskNumber, {
      ...POST_RELEASE_RESET,
      riskStatement: `Phase 21 metrics: ${fixture.title.replace(/^Phase 21 metrics /u, "")} could expose customer records if its controls fail.`,
      riskCategory: "Cyber Security",
      inherentLikelihood: fixture.inherent.likelihood,
      highestInherentConsequence: fixture.inherent.consequence,
      inherentRating,
      residualLikelihood: fixture.residual?.likelihood ?? null,
      highestResidualConsequence: fixture.residual?.consequence ?? null,
      residualRating,
      // Treated and in progress, with no dates, so the fixture raises no treatment or untreated alert.
      treatmentAction: "Treat",
      treatmentStatus: "In Progress",
      treatmentProgress: "In Progress",
      riskOwner: people.owner,
      treatmentOwner: people.owner,
      informationSystemImpacted: null,
      assessment: assessment.documentId,
      ...closure.fields,
    });
    await ensureHistory(strapi, { documentId: risk.documentId, assessmentDocumentId: assessment.documentId }, people.analyst, historyOf(fixture.riskNumber, clock));
  }
}

const CLOSURE_REASON = "The service was retired and its data destroyed.";

/** The closure fields a Risk carries now: closed with its row, closed with no row, closed in the future, or open. */
function closureOf(riskNumber: string, clock: Clock, people: People): { fields: Record<string, unknown> } {
  const closed = (day: string) => ({ fields: { closureDate: day, closedBy: people.analyst, closureReason: CLOSURE_REASON } });
  if (riskNumber === "RSK-E2E-P21-REL-06") return closed(clock.day(offset("RSK-E2E-P21-REL-06.risk-closed")));
  if (riskNumber === "RSK-E2E-P21-REL-10") return closed(clock.day(offset("RSK-E2E-P21-REL-10.closureDate")));
  if (riskNumber === "RSK-E2E-P21-REL-04") return closed(clock.day(offset("RSK-E2E-P21-REL-04.closureDate")));
  return { fields: {} };
}

/** The history rows a Risk's residual reviews, closures and reopening left, each at its day offset. */
function historyOf(riskNumber: string, clock: Clock): HistorySpec[] {
  const at = (key: DayOffsetKey) => clock.at(offset(key), 600);
  switch (riskNumber) {
    case "RSK-E2E-P21-REL-11":
      return [{ kind: "residual-reviewed", at: at("RSK-E2E-P21-REL-11.residual-reviewed"), reason: "The new backup vault lowered the likelihood of loss.", fields: [
        { field: "residualLikelihood", from: "Almost certain", to: "Likely" },
        { field: "residualRating", from: "Critical", to: "High" },
      ] }];
    case "RSK-E2E-P21-REL-03":
      return [{ kind: "residual-reviewed", at: at("RSK-E2E-P21-REL-03.residual-reviewed"), reason: "Encryption at rest is now in place.", fields: [
        { field: "residualLikelihood", from: "Likely", to: "Possible" },
        { field: "residualRating", from: "High", to: "Moderate" },
      ] }];
    case "RSK-E2E-P21-REL-12": {
      const closedDay = clock.day(offset("RSK-E2E-P21-REL-12.risk-closed"));
      return [
        { kind: "risk-closed", at: at("RSK-E2E-P21-REL-12.risk-closed"), reason: CLOSURE_REASON, fields: [
          { field: "closureDate", from: null, to: closedDay },
          { field: "closureReason", from: null, to: CLOSURE_REASON },
        ] },
        { kind: "risk-reopened", at: at("RSK-E2E-P21-REL-12.risk-reopened"), reason: "The telematics units were redeployed to a new fleet.", fields: [
          { field: "closureDate", from: closedDay, to: null },
          { field: "closureReason", from: CLOSURE_REASON, to: null },
        ] },
      ];
    }
    case "RSK-E2E-P21-REL-06":
      return [{ kind: "risk-closed", at: at("RSK-E2E-P21-REL-06.risk-closed"), reason: CLOSURE_REASON, fields: [
        { field: "closureDate", from: null, to: clock.day(offset("RSK-E2E-P21-REL-06.risk-closed")) },
        { field: "closureReason", from: null, to: CLOSURE_REASON },
      ] }];
    default:
      return [];
  }
}

async function reconcileOpen(strapi: Core.Strapi, clock: Clock, people: People): Promise<Record<string, string>> {
  const O = MANAGEMENT_METRICS_FIXTURE.open;
  const ids: Record<string, string> = {};
  const at = (key: DayOffsetKey) => clock.at(offset(key));
  const row = (stage: StageName, key: DayOffsetKey, cause: string, round?: string | null): StageRowSpec => ({ stage, at: at(key), cause, round: round ?? null });

  // Intake: submitted today, no questionnaire yet.
  const intake = await reconcile(strapi, REQUEST_UID, { requestNumber: { $eq: O.intake.requestNumber } },
    requestData(O.intake, people, { requestStatus: "submitted", submittedDate: at("RAR-E2E-P21-INTAKE-001.intake"), assigned: true }));
  ids.intake = intake.documentId;
  await reconcileStageRows(strapi, intake.documentId, people.analyst, [row("intake", "RAR-E2E-P21-INTAKE-001.intake", "request-submitted")]);

  // Questionnaire: released and waiting for answers.
  const questionnaire = await reconcile(strapi, REQUEST_UID, { requestNumber: { $eq: O.questionnaire.requestNumber } },
    requestData(O.questionnaire, people, { requestStatus: "questionnaire-in-progress", submittedDate: at("RAR-E2E-P21-QUESTIONNAIRE-001.intake"), assigned: true }));
  ids.questionnaire = questionnaire.documentId;
  await reconcile(strapi, QUESTIONNAIRE_UID, { questionnaireNumber: { $eq: O.questionnaire.questionnaireNumber } }, {
    questionnaireNumber: O.questionnaire.questionnaireNumber,
    title: `${O.questionnaire.title} questionnaire`,
    description: "Management metrics fixture questionnaire, released and waiting for answers.",
    generatedDate: at("RAR-E2E-P21-QUESTIONNAIRE-001.intake").toISOString(),
    generatedBy: people.analyst,
    releasedAt: at("RAR-E2E-P21-QUESTIONNAIRE-001.questionnaire").toISOString(),
    releasedBy: people.analyst,
    revertReason: null,
    revertedAt: null,
    revertedBy: null,
    assessmentRequest: questionnaire.documentId,
  });
  await reconcileStageRows(strapi, questionnaire.documentId, people.analyst, [
    row("intake", "RAR-E2E-P21-QUESTIONNAIRE-001.intake", "request-submitted"),
    row("questionnaire", "RAR-E2E-P21-QUESTIONNAIRE-001.questionnaire", "questionnaire-released"),
  ]);

  // Drafting: a draft assessment, not shared; nobody has picked it up.
  const drafting = await reconcile(strapi, REQUEST_UID, { requestNumber: { $eq: O.drafting.requestNumber } },
    requestData(O.drafting, people, { requestStatus: "risk-assessment-drafted", submittedDate: at("RAR-E2E-P21-DRAFTING-001.intake"), assigned: false }));
  ids.drafting = drafting.documentId;
  await reconcileOpenAssessment(strapi, O.drafting.assessmentNumber, drafting.documentId, people, {
    generatedDate: at("assessment.generatedDate"), sharedAt: null,
  });
  await reconcileStageRows(strapi, drafting.documentId, people.analyst, [
    row("intake", "RAR-E2E-P21-DRAFTING-001.intake", "request-submitted"),
    row("questionnaire", "RAR-E2E-P21-DRAFTING-001.questionnaire", "questionnaire-released"),
    row("drafting", "RAR-E2E-P21-DRAFTING-001.drafting", "answers-submitted"),
  ]);

  // Response: an open response round.
  const response = await reconcile(strapi, REQUEST_UID, { requestNumber: { $eq: O.response.requestNumber } },
    requestData(O.response, people, { requestStatus: "under-review", submittedDate: at("RAR-E2E-P21-RESPONSE-001.intake"), assigned: true }));
  ids.response = response.documentId;
  const responseAssessment = await reconcileOpenAssessment(strapi, O.response.assessmentNumber, response.documentId, people, {
    generatedDate: at("assessment.generatedDate"), sharedAt: at("RAR-E2E-P21-RESPONSE-001.response"),
  });
  const openResponseRound = await reconcileRound(strapi, responseAssessment, {
    kind: "response", number: 1, openedAt: at("RAR-E2E-P21-RESPONSE-001.response"), closedAt: null, outcome: null, actor: people.analyst,
  });
  await reconcileStageRows(strapi, response.documentId, people.analyst, [
    row("intake", "RAR-E2E-P21-RESPONSE-001.intake", "request-submitted"),
    row("questionnaire", "RAR-E2E-P21-RESPONSE-001.questionnaire", "questionnaire-released"),
    row("drafting", "RAR-E2E-P21-RESPONSE-001.drafting", "answers-submitted"),
    row("response", "RAR-E2E-P21-RESPONSE-001.response", "response-round-opened", openResponseRound),
  ]);

  // Rework: the response round closed, back with the Security Analyst.
  const rework = await reconcile(strapi, REQUEST_UID, { requestNumber: { $eq: O.rework.requestNumber } },
    requestData(O.rework, people, { requestStatus: "under-review", submittedDate: at("RAR-E2E-P21-REWORK-001.intake"), assigned: true }));
  ids.rework = rework.documentId;
  const reworkAssessment = await reconcileOpenAssessment(strapi, O.rework.assessmentNumber, rework.documentId, people, {
    generatedDate: at("assessment.generatedDate"), sharedAt: at("RAR-E2E-P21-REWORK-001.response"),
  });
  const closedResponseRound = await reconcileRound(strapi, reworkAssessment, {
    kind: "response", number: 1, openedAt: at("RAR-E2E-P21-REWORK-001.response"), closedAt: at("RAR-E2E-P21-REWORK-001.rework"), outcome: "closed", actor: people.analyst,
  });
  await reconcileStageRows(strapi, rework.documentId, people.analyst, [
    row("intake", "RAR-E2E-P21-REWORK-001.intake", "request-submitted"),
    row("questionnaire", "RAR-E2E-P21-REWORK-001.questionnaire", "questionnaire-released"),
    row("drafting", "RAR-E2E-P21-REWORK-001.drafting", "answers-submitted"),
    row("response", "RAR-E2E-P21-REWORK-001.response", "response-round-opened", closedResponseRound),
    row("rework", "RAR-E2E-P21-REWORK-001.rework", "response-round-closed", closedResponseRound),
  ]);

  // Acceptance: the response round closed, then an open acceptance round.
  const acceptance = await reconcile(strapi, REQUEST_UID, { requestNumber: { $eq: O.acceptance.requestNumber } },
    requestData(O.acceptance, people, { requestStatus: "under-review", submittedDate: at("RAR-E2E-P21-ACCEPTANCE-001.intake"), assigned: true }));
  ids.acceptance = acceptance.documentId;
  const acceptanceAssessment = await reconcileOpenAssessment(strapi, O.acceptance.assessmentNumber, acceptance.documentId, people, {
    generatedDate: at("assessment.generatedDate"), sharedAt: at("RAR-E2E-P21-ACCEPTANCE-001.response"),
  });
  const acceptanceResponseRound = await reconcileRound(strapi, acceptanceAssessment, {
    kind: "response", number: 1, openedAt: at("RAR-E2E-P21-ACCEPTANCE-001.response"), closedAt: at("RAR-E2E-P21-ACCEPTANCE-001.rework"), outcome: "closed", actor: people.analyst,
  });
  const openAcceptanceRound = await reconcileRound(strapi, acceptanceAssessment, {
    kind: "acceptance", number: 1, openedAt: at("RAR-E2E-P21-ACCEPTANCE-001.acceptance"), closedAt: null, outcome: null, actor: people.analyst,
  });
  await reconcileStageRows(strapi, acceptance.documentId, people.analyst, [
    row("intake", "RAR-E2E-P21-ACCEPTANCE-001.intake", "request-submitted"),
    row("questionnaire", "RAR-E2E-P21-ACCEPTANCE-001.questionnaire", "questionnaire-released"),
    row("drafting", "RAR-E2E-P21-ACCEPTANCE-001.drafting", "answers-submitted"),
    row("response", "RAR-E2E-P21-ACCEPTANCE-001.response", "response-round-opened", acceptanceResponseRound),
    row("rework", "RAR-E2E-P21-ACCEPTANCE-001.rework", "response-round-closed", acceptanceResponseRound),
    row("acceptance", "RAR-E2E-P21-ACCEPTANCE-001.acceptance", "final-assessment-submitted", openAcceptanceRound),
  ]);

  // Predating: submitted before the history, with a draft assessment and no stage row (Not recorded).
  const predating = await reconcile(strapi, REQUEST_UID, { requestNumber: { $eq: O.predating.requestNumber } },
    requestData(O.predating, people, { requestStatus: "under-review", submittedDate: at("RAR-E2E-P21-PREDATING-001.submittedDate"), assigned: true }));
  ids.predating = predating.documentId;
  await reconcileOpenAssessment(strapi, O.predating.assessmentNumber, predating.documentId, people, {
    generatedDate: at("assessment.generatedDate"), sharedAt: null,
  });

  // Returned to draft: submitted, then returned to its Requestor.
  const returned = await reconcile(strapi, REQUEST_UID, { requestNumber: { $eq: O.returned.requestNumber } },
    requestData(O.returned, people, {
      requestStatus: "draft", submittedDate: at("RAR-E2E-P21-RETURNED-001.intake"), assigned: false, revertedAt: at("RAR-E2E-P21-RETURNED-001.returned-to-draft"),
    }));
  ids.returned = returned.documentId;
  await reconcileStageRows(strapi, returned.documentId, people.analyst, [
    row("intake", "RAR-E2E-P21-RETURNED-001.intake", "request-submitted"),
    row("returned-to-draft", "RAR-E2E-P21-RETURNED-001.returned-to-draft", "request-returned-to-draft"),
  ]);
  return ids;
}

async function reconcileOpenAssessment(
  strapi: Core.Strapi,
  assessmentNumber: string,
  requestDocumentId: string,
  people: People,
  facts: { generatedDate: Date; sharedAt: Date | null },
): Promise<string> {
  const assessment = await reconcile(strapi, ASSESSMENT_UID, { assessmentNumber: { $eq: assessmentNumber } }, {
    assessmentNumber,
    assessmentStatus: "in-review",
    summary: "Management metrics fixture assessment in progress.",
    overallRating: "Moderate",
    overallControlEffectiveness: "Partially Effective",
    generatedDate: facts.generatedDate.toISOString(),
    assessmentDate: null,
    approvalDate: null,
    nextReviewDate: null,
    generatedBy: people.analyst,
    reviewedBy: people.analyst,
    approvedBy: null,
    sharedWithParticipantsAt: facts.sharedAt ? facts.sharedAt.toISOString() : null,
    sharedWithParticipantsBy: facts.sharedAt ? people.analyst : null,
    assessmentRequest: requestDocumentId,
  });
  return assessment.documentId;
}

/** A context summary v1 (Phase 12), which a Phase 12 operation's run carries; it names no request content. */
function contextSummary(operation: "questionnaire-generation" | "assessment-draft"): CreateRunningAiRunInput["contextSummary"] {
  return {
    schemaVersion: 1,
    operation,
    request: { fields: [] },
    questions: { included: 0, answered: 0, sources: [] },
    systems: [],
    assets: [],
    riskTypes: { offered: 0, total: 0, names: [] },
    controlCandidates: { offered: 0, total: 0 },
    classification: { level: "Internal", source: "default", ceiling: null, decision: "allowed" },
    characters: 0,
    budget: 0,
    digest: `sha256:${"0".repeat(64)}`,
  } as unknown as CreateRunningAiRunInput["contextSummary"];
}

type RunSpec = {
  key: string;
  operation: "questionnaire-generation" | "assessment-draft";
  requestDocumentId: string;
  jobId: string | null;
  attempt: number | null;
  outcome: "failed" | "completed" | "interrupted";
  startedAt: Date;
};

const FAILURE = { code: "AI_PROVIDER_FAILED", message: "The AI provider could not complete the request." } as const;

/**
 * One run, found by its request, operation, job and attempt: created through ai-run-record.ts's functions and taken to
 * its outcome by them (an interrupted run as the boot reconciliation marks one), then given its day's times here.
 */
async function reconcileRun(strapi: Core.Strapi, analyst: string, spec: RunSpec): Promise<void> {
  const runs = service(strapi, RUN_UID);
  const [existing] = await runs.findMany({
    filters: {
      assessmentRequest: { documentId: { $eq: spec.requestDocumentId } },
      operation: { $eq: spec.operation },
      jobId: spec.jobId === null ? { $null: true } : { $eq: spec.jobId },
      attempt: spec.attempt === null ? { $null: true } : { $eq: spec.attempt },
    },
    limit: 1,
  });
  let runId = existing?.documentId;
  if (!runId) {
    const created = await createRunningAiRun(strapi, {
      operation: spec.operation,
      initiatedBy: analyst,
      providerName: "deterministic",
      providerVersion: "1",
      assessmentRequest: spec.requestDocumentId,
      contextSummary: contextSummary(spec.operation),
      ...(spec.jobId === null ? {} : { jobId: spec.jobId }),
      ...(spec.attempt === null ? {} : { attempt: spec.attempt }),
    });
    runId = created.documentId;
    if (spec.outcome === "failed") await failAiRun(strapi, runId, FAILURE);
    else if (spec.outcome === "completed") await completeAiRun(strapi, runId, { proposal: { schemaVersion: 2, proposal: {}, adjustments: [] } });
    else await runs.update({ documentId: runId, data: { status: "interrupted" } });
  }
  const completedAt = new Date(spec.startedAt.getTime() + 2 * 60_000);
  await runs.update({ documentId: runId, data: { startedAt: spec.startedAt.toISOString(), completedAt: completedAt.toISOString() } });
}

async function reconcileRuns(strapi: Core.Strapi, clock: Clock, analyst: string, ids: Record<string, string>): Promise<void> {
  const { jobs } = MANAGEMENT_METRICS_FIXTURE;
  const at = (key: DayOffsetKey, minutes: number) => clock.at(offset(key), minutes);
  const specs: RunSpec[] = [
    { key: "retried-1", operation: "assessment-draft", requestDocumentId: ids.drafting, jobId: jobs.retried, attempt: 1, outcome: "failed", startedAt: at("run.retried.attempt-1", 600) },
    { key: "retried-2", operation: "assessment-draft", requestDocumentId: ids.drafting, jobId: jobs.retried, attempt: 2, outcome: "completed", startedAt: at("run.retried.attempt-2", 610) },
    { key: "no-job", operation: "questionnaire-generation", requestDocumentId: ids.intake, jobId: null, attempt: null, outcome: "failed", startedAt: at("run.no-job", 540) },
    { key: "interrupted", operation: "assessment-draft", requestDocumentId: ids.predating, jobId: jobs.interrupted, attempt: 1, outcome: "interrupted", startedAt: at("run.interrupted", 480) },
    { key: "outside-window", operation: "questionnaire-generation", requestDocumentId: ids.rework, jobId: jobs.outsideWindow, attempt: 1, outcome: "failed", startedAt: at("run.outside-window", 600) },
    { key: "returned-draft", operation: "questionnaire-generation", requestDocumentId: ids.returned, jobId: jobs.returnedDraft, attempt: 1, outcome: "failed", startedAt: at("run.returned-draft", 660) },
  ];
  for (const spec of specs) await reconcileRun(strapi, analyst, spec);
}

/** Every fixture request's updatedAt, older than every other fixture of Jane's (F-W24), set after the writes above. */
async function ageRequests(strapi: Core.Strapi, clock: Clock): Promise<void> {
  type Requests = { where: (column: string, operator: string, value: string) => { update: (data: Record<string, unknown>) => Promise<unknown> } };
  const connection = (strapi.db as unknown as { connection: (table: string) => Requests }).connection;
  await connection("csrm_assessment_requests")
    .where("request_number", "like", `${MANAGEMENT_METRICS_FIXTURE.requestPrefix}%`)
    .update({ updated_at: clock.at(offset("request.updatedAt")) });
}

async function reconcileManagementMetrics(strapi: Core.Strapi, options: SeedManagementMetricsOptions): Promise<void> {
  const clock = clockOf(options.now?.() ?? new Date());
  const [owner, analyst] = await Promise.all([required(strapi, OWNER_EMAIL), required(strapi, ANALYST_EMAIL)]);
  const people = { owner, analyst };
  await reconcileReleased(strapi, clock, people);
  const ids = await reconcileOpen(strapi, clock, people);
  await reconcileRuns(strapi, clock, analyst, ids);
  await ageRequests(strapi, clock);
  strapi.log.info(`CSRM Phase 21 management metrics fixture reconciled for ${clock.today}.`);
}

let reconciliationQueue: Promise<void> = Promise.resolve();

/**
 * Reconciles the Phase 21 fixture behind csrmUatFixturesEnabled(), as every CSRM fixture is (seed-plan.ts). Runs are
 * serialised, so concurrent starts never create a record twice.
 */
export function seedManagementMetrics(strapi: Core.Strapi, options: SeedManagementMetricsOptions = {}): Promise<void> {
  if (!csrmUatFixturesEnabled()) return Promise.resolve();
  const reconciliation = reconciliationQueue.then(
    () => reconcileManagementMetrics(strapi, options),
    () => reconcileManagementMetrics(strapi, options),
  );
  reconciliationQueue = reconciliation.catch(() => undefined);
  return reconciliation;
}

