/*
 * The decision review on a released risk (Phase 20 D-17; record 1, "Decision Review"). The reviewer, the risk owner for
 * an acceptance within their authority and the executive approver otherwise (decisionReviewers), confirms or does not
 * confirm a standing Accept or exception with a rationale, once the review is open (its lead, due, overdue or not
 * confirmed). In record 1's order (404, 403, 400, 409): readers who are not an allowed reviewer get 403
 * DECISION_NOT_PERMITTED, except the risk owner or approver of a risk whose required holder is missing or ineligible;
 * then the body's 400; then 409 RISK_CLOSED, REVIEW_NOT_APPLICABLE (a withdrawn risk too), REVIEW_AUTHORITY_MISSING to
 * that risk owner or approver, REVIEW_NOT_DUE and TREATMENT_CHANGED for a stale base.
 *
 * Confirming writes decisionReviewOutcome "confirmed" and the next review date (today plus the appetite's interval),
 * and for an exception its exemptionReviewDate; not confirming writes "not-confirmed". One decision-reviewed row
 * records the outcome, the dates (an exception's exemption date with them, WR-02) and the rationale, through
 * withReleasedRiskMutation.
 */
import { recordRiskHistory } from "../../api/csrm-risk-history-event/services/risk-history";
import { notify, type NotifyStrapi } from "../../api/csrm-notification/services/notification-service";
import { evaluateRiskReminders } from "../reminders/reminder-run";
import { utcDateToInstant, utcToday } from "../insights/utc-date";
import { isRiskRating, type RiskRating } from "../risk-scale";
import { withReleasedRiskMutation } from "./release-baseline";
import { writeReleasedRiskFields } from "./release-baseline-overlay";
import { decideRiskAct, riskPartsOf } from "./risk-people";
import { eligibleReviewers } from "./reviewer-eligibility";
import { canReadRisk, loadRiskPeople, viewerFromState, type LoadedRiskPeople, type RiskViewer } from "./risk-people-repository";
import { completingActFacts, loadReviewRisk, projectRiskReviewState, trimmedWithin, RATIONALE_MAX_LENGTH, type RiskReviewState } from "./analyst-acts";
import { decisionReviewDate, decisionReviewers, decisionReviewState, isDecisionReviewApplicable, nextDecisionReviewDate } from "./decision-review";
import { TreatmentActError } from "./treatment-acts";

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function instant(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value !== "string" || value === "") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

function dateOnly(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

export type DecisionReviewActFacts = Readonly<{ reviewDate: string | null; reviewerMissing: boolean; allowed: readonly string[]; applicable: boolean; reviewable: boolean; rating: RiskRating | null }>;
type ReviewFacts = DecisionReviewActFacts;

/**
 * The decision review's facts on `today`, as the act decides on them: the date, who may review (D-17's eligible
 * authority), whether a review applies (never to a risk withdrawn before release, BT-05) and whether it is open. The owner
 * read and the register detail serve their acts from the same facts (WT-01).
 */
export async function decisionReviewActFacts(strapi: unknown, loaded: LoadedRiskPeople, risk: RecordValue, today: string): Promise<DecisionReviewActFacts> {
  const completing = await completingActFacts(strapi, loaded.riskDocumentId);
  const reviewDate = decisionReviewDate({
    decisionReviewDate: dateOnly(risk.decisionReviewDate), completingActReviewDate: completing.reviewDate, isExempted: risk.isExempted === true,
    exemptionReviewDate: (risk.exemptionReviewDate as string | Date | null) ?? null, hasDecisionRows: completing.hasRows,
  });
  const rating = isRiskRating(risk.residualRating) ? risk.residualRating as RiskRating : null;
  const eligible = await eligibleReviewers(strapi, [loaded.people.riskOwner, loaded.people.executiveApprover]);
  const reviewers = rating
    ? decisionReviewers({ residualRating: rating, riskOwner: loaded.people.riskOwner, executiveApprover: loaded.people.executiveApprover, eligible })
    : { required: "risk-owner" as const, allowed: [], missing: true };
  const applicability = { released: loaded.released, withdrawn: loaded.withdrawn, closureDate: dateOnly(risk.closureDate), treatmentAction: text(risk.treatmentAction), isExempted: risk.isExempted === true, reviewDate };
  const state = decisionReviewState({ ...applicability, outcome: text(risk.decisionReviewOutcome), reviewerMissing: reviewers.missing }, today);
  return {
    reviewDate, reviewerMissing: reviewers.missing, allowed: reviewers.allowed, applicable: isDecisionReviewApplicable(applicability),
    reviewable: state === "due-soon" || state === "due" || state === "overdue" || state === "not-confirmed", rating,
  };
}

type Parsed = Readonly<{ outcome: "confirmed" | "not-confirmed"; rationale: string; base: { reviewDate: string | null } }>;

function parse(body: unknown): Parsed | null {
  if (!isRecord(body) || !isRecord(body.base)) return null;
  const keys = Object.keys(body);
  if (keys.length !== 3 || !keys.includes("outcome") || !keys.includes("rationale") || !keys.includes("base")) return null;
  if (body.outcome !== "confirmed" && body.outcome !== "not-confirmed") return null;
  if (Object.keys(body.base).length !== 1 || !("reviewDate" in body.base)) return null;
  const base = body.base.reviewDate === null ? null : dateOnly(body.base.reviewDate);
  if (body.base.reviewDate !== null && base === null) return null;
  const rationale = trimmedWithin(body.rationale, RATIONALE_MAX_LENGTH);
  return rationale ? { outcome: body.outcome, rationale, base: { reviewDate: base } } : null;
}

function decide(viewer: RiskViewer, loaded: LoadedRiskPeople | null, risk: RecordValue | null, facts: ReviewFacts | null, parsed: Parsed | null) {
  if (!loaded || !risk || !facts) return { ok: false as const, status: 404 as const };
  return decideRiskAct({
    act: "review-decision",
    canRead: canReadRisk(viewer, loaded),
    isServiceIdentity: viewer.isServiceIdentity,
    isHumanAnalyst: viewer.isHumanAnalyst,
    raisedRequest: viewer.documentId !== null && viewer.documentId === loaded.requestorDocumentId,
    parts: riskPartsOf(viewer.documentId, loaded.people),
    bodyRefusal: parsed ? null : "BODY_INVALID",
    factsMatch: !parsed || parsed.base.reviewDate === facts.reviewDate,
    state: {
      released: loaded.released, withdrawn: loaded.withdrawn, applicable: false, tracked: false, closed: dateOnly(risk.closureDate) !== null, complete: false, completedByViewerWithinUndo: false,
      reviewable: facts.reviewable, viewerIsReviewer: viewer.documentId !== null && facts.allowed.includes(viewer.documentId),
      reviewApplicable: facts.applicable, reviewerMissing: facts.reviewerMissing,
    },
  });
}

function refusalOf(decided: { ok: false; status: 400 | 403 | 404 | 409; reason?: string }): TreatmentActError {
  if (decided.status === 404) return new TreatmentActError(404, "Not Found");
  const reason = decided.reason === "BODY_INVALID" ? undefined : decided.reason;
  return new TreatmentActError(decided.status, decided.status === 400 ? "CSRM decision review is invalid." : decided.status === 403 ? "CSRM decision review is not permitted." : "CSRM decision review is not available.", reason);
}

/** POST …/decision_reviews: confirm or not confirm a standing acceptance, as its reviewer. */
export async function reviewDecision(input: Readonly<{ strapi: unknown; state: unknown; riskDocumentId: string; body: unknown; now?: Date }>): Promise<RiskReviewState> {
  const now = input.now ?? new Date();
  const today = utcToday(now);
  const viewer = viewerFromState(input.state);
  const parsed = parse(input.body);
  const loaded = await loadRiskPeople(input.strapi, input.riskDocumentId);
  const risk = loaded ? await loadReviewRisk(input.strapi, input.riskDocumentId) : null;
  const facts = loaded && risk ? await decisionReviewActFacts(input.strapi, loaded, risk, today) : null;
  const decided = decide(viewer, loaded, risk, facts, parsed);
  if (!decided.ok) throw refusalOf(decided);
  if (!parsed || !loaded || !viewer.documentId) throw new TreatmentActError(400, "CSRM decision review is invalid.");
  const actor = viewer.documentId;
  return withReleasedRiskMutation({
    strapi: input.strapi, riskDocumentId: input.riskDocumentId, actor: { documentId: actor }, source: "post-release", now,
    mutate: async () => {
      const lockedPeople = await loadRiskPeople(input.strapi, input.riskDocumentId);
      const locked = lockedPeople ? await loadReviewRisk(input.strapi, input.riskDocumentId) : null;
      const lockedFacts = lockedPeople && locked ? await decisionReviewActFacts(input.strapi, lockedPeople, locked, today) : null;
      const again = decide(viewer, lockedPeople, locked, lockedFacts, parsed);
      if (!again.ok) throw refusalOf(again);
      const current = locked as RecordValue;
      const reviewFact = lockedFacts as ReviewFacts;
      const data: RecordValue = { decisionReviewOutcome: parsed.outcome };
      let nextDate: string | null = reviewFact.reviewDate;
      const fields: { field: string; from: string | null; to: string | null }[] = [];
      if (parsed.outcome === "confirmed" && reviewFact.rating) {
        nextDate = nextDecisionReviewDate(today, reviewFact.rating);
        data.decisionReviewDate = nextDate;
        if (current.isExempted === true) {
          const exemptionReviewDate = utcDateToInstant(nextDate).toISOString();
          data.exemptionReviewDate = exemptionReviewDate;
          // WR-02 (D-17, D-19): an exception's renewal records its exemption date's move, so the history reads it as one.
          fields.push({ field: "exemptionReviewDate", from: instant(current.exemptionReviewDate), to: exemptionReviewDate });
        }
      }
      await writeReleasedRiskFields(input.strapi, input.riskDocumentId, data);
      const part = (lockedPeople as LoadedRiskPeople).people.riskOwner === actor ? "risk-owner" : "executive-approver";
      await recordRiskHistory(input.strapi, {
        kind: "decision-reviewed", riskDocumentId: input.riskDocumentId, assessmentDocumentId: (lockedPeople as LoadedRiskPeople).assessmentDocumentId,
        actorDocumentId: actor, sourceKind: "post-release", occurredAt: now, reason: parsed.rationale,
        changes: { fields: [{ field: "decisionReviewOutcome", from: text(current.decisionReviewOutcome), to: parsed.outcome }, { field: "decisionReviewDate", from: reviewFact.reviewDate, to: nextDate }, ...fields], actorPart: part },
      });
      // Phase 20 (D-17, D-25): a decision not confirmed tells the risk's analyst (13's assignee, else the eligible
      // releasing analyst, else nobody), in the review's transaction.
      const analyst = (lockedPeople as LoadedRiskPeople).assignedAnalystDocumentId;
      if (parsed.outcome === "not-confirmed" && analyst) {
        await notify(input.strapi as NotifyStrapi, {
          kind: "decision-review-not-confirmed",
          actorDocumentId: actor,
          requestDocumentId: (lockedPeople as LoadedRiskPeople).requestDocumentId,
          riskDocumentId: input.riskDocumentId,
          recipients: [{ userDocumentId: analyst, part: "security-analyst" }],
          phase20: { reviewerPart: part },
          at: now,
        });
      }
      // Phase 20 (D-26): a confirmed review's moved date stops the old date's reminders and starts the new one's.
      await evaluateRiskReminders(input.strapi, { riskDocumentId: input.riskDocumentId, now });
      const written = await loadReviewRisk(input.strapi, input.riskDocumentId);
      return projectRiskReviewState(input.strapi, lockedPeople as LoadedRiskPeople, written as RecordValue, today, reviewFact.reviewerMissing);
    },
  }).catch((error: unknown) => {
    if (error instanceof Error && error.name === "ReleasedRiskMutationError") throw new TreatmentActError(409, "CSRM Risk is not released.", "RISK_NOT_RELEASED");
    throw error;
  });
}

