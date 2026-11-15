import { isActiveRisk } from "../../../csrm/active-risk";
import {
  ACCEPTANCE_STATES,
  allowedActFor,
  standingActs,
  type AcceptanceState,
  type DecisionBecause,
  type DecisionPart,
  type DecisionRowFacts,
} from "../../../csrm/acceptance/decision-sequence";
import { decisionFingerprint } from "../../../csrm/decision-fingerprint";
import {
  acceptanceAuthority,
  executiveApproverRequired,
  isException,
  isRiskRating,
  reviewDateFor,
  reviewIntervalMonths,
  type AcceptanceAuthority,
} from "../../../csrm/risk-scale";
import { instant, personOf, relationId } from "./response-stage-helpers";

/*
 * Phase 17.1 (D-22, D-39, D-47 as amended; docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md "Submission
 * and Acceptance Rounds" and "What Participants Read"): the one projector of acceptance rounds and decision rows for a
 * viewer. The acceptance read, submit and recall answer through it, and the analyst and participant details read the
 * same projection (17.1-08 onwards), so two views of one round never disagree.
 *
 * - A round (AcceptanceRound) shows who opened and closed it, when, its message, its outcome and the recall reason, to
 *   every reader who may read the assessment: participants see why a round was recalled (D-47 as amended).
 * - A decision row (RiskDecisionView) shows the act, its part, the decider and what they chose, with its revision and
 *   void trail by row id. It never carries the fingerprint or the snapshot: those are the server's comparison facts.
 * - A participant never sees a row on a withdrawn risk, or a void caused by a withdrawal (D-39; Phase 16 D-08): the
 *   withdrawn risks themselves are analyst-only.
 *
 * Pure: the caller reads the rows; nothing here reads Strapi.
 */

type RecordValue = Record<string, unknown>;

/** Who reads the projection: an analyst through the analyst read, or a participant through the record-read check. */
export type AcceptanceViewer = "analyst" | "participant";

export type AcceptanceRoundView = {
  number: number;
  openedAt: string | null;
  openedBy: { documentId: string; displayName: string } | null;
  message: string | null;
  closedAt: string | null;
  closedBy: { documentId: string; displayName: string } | null;
  outcome: string | null;
  outcomeReason: string | null;
};

export type RiskDecisionView = {
  id: string;
  riskId: string;
  riskNumber: string | null;
  roundNumber: number | null;
  act: string;
  part: string | null;
  actor: { documentId: string; displayName: string } | null;
  choice: string | null;
  rationale: string | null;
  comment: string | null;
  treatmentPlan: string | null;
  treatmentOwner: { documentId: string; displayName: string } | null;
  treatmentResolveDate: string | null;
  reviewDate: string | null;
  authority: string | null;
  residualRating: string | null;
  revision: number | null;
  supersedesId: string | null;
  approvesId: string | null;
  voidsIds: string[];
  voidCause: string | null;
  voidRoundNumber: number | null;
  recordedAt: string | null;
};

/** The relations a decision row is read with for the projection (and for the decision rules, 17.1-08). */
export const RISK_DECISION_POPULATE = {
  risk: { fields: ["documentId", "riskNumber", "withdrawnAt"] },
  round: { fields: ["documentId", "number"] },
  actor: { fields: ["documentId", "displayName"] },
  treatmentOwner: { fields: ["documentId", "displayName"] },
  supersedes: { fields: ["documentId"] },
  approves: { fields: ["documentId"] },
} as const;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function wholeNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

/* A stored `date` column as `YYYY-MM-DD`. */
function calendarDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/u.test(value) ? value.slice(0, 10) : null;
}

/** The void row's voided ids, parsed closed: an array of ids, anything else none. */
export function voidsIdsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 255);
}

/** One acceptance round as AcceptanceRound publishes it. */
export function projectAcceptanceRound(round: RecordValue): AcceptanceRoundView {
  const number = wholeNumber(round.number);
  if (number === null || number < 1) throw new Error("CSRM acceptance round state is malformed.");
  return {
    number,
    openedAt: instant(round.openedAt),
    openedBy: personOf(round.openedBy),
    message: text(round.message),
    closedAt: instant(round.closedAt),
    closedBy: personOf(round.closedBy),
    outcome: text(round.outcome),
    outcomeReason: text(round.outcomeReason),
  };
}

/** One decision row as RiskDecisionView publishes it: people as ActiveUserSummary, no fingerprint and no snapshot. */
export function projectRiskDecision(row: RecordValue): RiskDecisionView {
  const id = relationId(row.documentId);
  const riskId = relationId(row.risk);
  if (id === null || riskId === null || typeof row.act !== "string") throw new Error("CSRM risk decision state is malformed.");
  const risk = isRecord(row.risk) ? row.risk : {};
  return {
    id,
    riskId,
    riskNumber: text(risk.riskNumber),
    roundNumber: isRecord(row.round) ? wholeNumber(row.round.number) : null,
    act: row.act,
    part: text(row.part),
    actor: personOf(row.actor),
    choice: text(row.choice),
    rationale: text(row.rationale),
    comment: text(row.comment),
    treatmentPlan: text(row.treatmentPlan),
    treatmentOwner: personOf(row.treatmentOwner),
    treatmentResolveDate: calendarDate(row.treatmentResolveDate),
    reviewDate: calendarDate(row.reviewDate),
    authority: text(row.authority),
    residualRating: text(row.residualRating),
    revision: wholeNumber(row.revision),
    supersedesId: relationId(row.supersedes),
    approvesId: relationId(row.approves),
    voidsIds: voidsIdsOf(row.voids),
    voidCause: text(row.voidCause),
    voidRoundNumber: wholeNumber(row.voidRoundNumber),
    recordedAt: instant(row.recordedAt),
  };
}

/* Oldest first, by the server's act time, then by id, so a batch's rows read in a stable order. */
function byRecordedAt(left: RiskDecisionView, right: RiskDecisionView): number {
  const a = left.recordedAt ?? "";
  const b = right.recordedAt ?? "";
  if (a !== b) return a < b ? -1 : 1;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

/**
 * The acceptance view for `viewer` (AcceptanceView): every acceptance round newest first, and every decision row oldest
 * first. A participant's view leaves out each row on a risk withdrawn now and each void a withdrawal caused (D-39).
 * `risks` is the assessment's risks as the caller read them (with `withdrawnAt`), so a row on a risk the read does not
 * hold is never shown to a participant.
 */
export function projectAcceptanceView(input: {
  viewer: AcceptanceViewer;
  rounds: readonly RecordValue[];
  rows: readonly RecordValue[];
  risks: readonly RecordValue[];
}): { rounds: AcceptanceRoundView[]; decisions: RiskDecisionView[] } {
  const rounds = input.rounds.map(projectAcceptanceRound).sort((left, right) => right.number - left.number);
  const activeRiskIds = new Set(input.risks.filter((risk) => isActiveRisk(risk)).map((risk) => relationId(risk.documentId)).filter((id): id is string => id !== null));
  const visible = input.viewer === "analyst"
    ? input.rows
    : input.rows.filter((row) => {
      const riskId = relationId(row.risk);
      return riskId !== null && activeRiskIds.has(riskId) && row.voidCause !== "risk-withdrawn";
    });
  return { rounds, decisions: visible.map(projectRiskDecision).sort(byRecordedAt) };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * 17.1-09: the per-risk decision block, the viewer's acts, the round summary and the between-rounds outlook (D-08,
 * D-26, D-36, D-40, D-47 as amended, D-48). The analyst detail, the participant risk list and the participant detail
 * read these, so the reads never disagree with each other or with the acceptance read. Every predicate is the operation's
 * own (allowedActFor, standingActs, the appetite's getters): the UI never offers what Strapi refuses (UX-06 criterion 1;
 * D-58: the web computes no authority, interval, date or threshold).
 * ------------------------------------------------------------------------------------------------------------------- */

/** A decision row with the rules' facts beside it (acceptance-rounds.ts's decisionRowFactsOf output). */
export type DecisionRowInput = DecisionRowFacts & { riskId: string; row: RecordValue };

/** RiskAuthority: what the risk's residual rating needs under the appetite in force (D-26, D-36). */
export type RiskAuthorityView = {
  kind: AcceptanceAuthority;
  reviewIntervalMonths: number;
  exception: boolean;
  executiveApproverRequired: boolean;
};

/** The authority a rating needs, or null for a risk with no residual rating. */
export function projectRiskAuthority(rating: unknown): RiskAuthorityView | null {
  if (!isRiskRating(rating)) return null;
  return {
    kind: acceptanceAuthority(rating),
    reviewIntervalMonths: reviewIntervalMonths(rating),
    exception: isException(rating),
    executiveApproverRequired: executiveApproverRequired(rating),
  };
}

type ViewerAct = "decide" | "propose" | "approve";

/** ViewerDecisionAct: one act the viewer may take on the risk now, or why not, with what it needs (D-26 to D-36). */
export type ViewerActView = {
  act: ViewerAct;
  part: DecisionPart;
  allowed: boolean;
  /** The risk's decision state waits on this act (Awaiting your decision, Awaiting your approval). */
  pending: boolean;
  because: DecisionBecause | null;
  /** The review date this act would record (D-36): only on the act that completes the authority, while allowed. */
  previewReviewDate: string | null;
  /** Whether Accept may be chosen: never while a control implementation is Planned (D-27); never on an approval. */
  acceptAvailable: boolean;
  /** The Planned control that rules Accept out, as `{number} · {name}`. */
  plannedControlLabel: string | null;
  /** The viewer's standing act this act would revise (the item's revisesDecisionId; D-35), null for a first act. */
  revisesDecisionId: string | null;
  /** The risk owner's standing decision an approval approves (the item's approvesDecisionId; D-29). */
  approvesDecisionId: string | null;
};

/* Each authority's act per part (decision-sequence.ts's sequences); null where the part takes no act at that rating. */
const PART_ACTS: Readonly<Record<AcceptanceAuthority, Readonly<Record<DecisionPart, ViewerAct | null>>>> = Object.freeze({
  "risk-owner": Object.freeze({ "risk-owner": "decide", "executive-approver": null }),
  "risk-owner-with-executive-approval": Object.freeze({ "risk-owner": "decide", "executive-approver": "approve" }),
  "executive-exception": Object.freeze({ "risk-owner": "propose", "executive-approver": "decide" }),
});

/* Whether the act completes the authority and so carries the review date (risk-decisions.ts's rule). */
function completesAuthority(authority: AcceptanceAuthority, part: DecisionPart, act: ViewerAct): boolean {
  if (authority === "risk-owner") return part === "risk-owner" && act === "decide";
  if (authority === "risk-owner-with-executive-approval") return act === "approve";
  return part === "executive-approver" && act === "decide";
}

/*
 * The risk's Planned control implementations (D-27: the residual rating counts them, so Accept is not available), and
 * the first one's control as `{number} · {name}` (round-responses.ts's label form), null when its control is unreadable.
 */
function plannedControlOf(risk: RecordValue): { planned: boolean; label: string | null } {
  const implementations = Array.isArray(risk.controlImplementations) ? risk.controlImplementations : [];
  const first = implementations.find((implementation) => isRecord(implementation) && implementation.controlStatus === "Planned");
  if (!isRecord(first)) return { planned: false, label: null };
  const control = isRecord(first.control) ? first.control : {};
  const number = typeof control.controlNumber === "string" ? control.controlNumber.trim() : "";
  const name = typeof control.name === "string" ? control.name.trim() : "";
  if (number.length === 0) return { planned: true, label: name.length > 0 ? name : null };
  return { planned: true, label: name.length > 0 && name !== number ? `${number} · ${name}` : number };
}

/** The stored decision state (D-33's cache) of an active risk, or null. */
export function acceptanceStateOf(risk: RecordValue): AcceptanceState | null {
  if (!isActiveRisk(risk)) return null;
  return (ACCEPTANCE_STATES as readonly unknown[]).includes(risk.acceptanceState) ? risk.acceptanceState as AcceptanceState : null;
}

/**
 * The viewer's own acts on one risk (ViewerDecisionAct[]): for each part the viewer is named in, the act that part
 * takes at the risk's rating, allowed or refused by allowedActFor exactly as the decision operation decides it. None
 * while no acceptance round is open (the operation refuses ACCEPTANCE_ROUND_NOT_OPEN), on a withdrawn risk, or on a
 * risk with no residual rating. `risk` carries riskOwner, executiveApprover, residualRating, acceptanceState and its
 * control implementations with their controls; `rows` are the risk's decision rows; `today` is the UTC calendar date.
 */
export function projectViewerActs(input: {
  viewerId: string | null;
  risk: RecordValue;
  rows: readonly DecisionRowInput[];
  openRoundNumber: number | null;
  today: string;
}): ViewerActView[] {
  const { risk, viewerId, openRoundNumber } = input;
  if (viewerId === null || openRoundNumber === null || !isActiveRisk(risk) || !isRiskRating(risk.residualRating)) return [];
  const rating = risk.residualRating;
  const actor = { isOwner: relationId(risk.riskOwner) === viewerId, isExecutive: relationId(risk.executiveApprover) === viewerId };
  if (!actor.isOwner && !actor.isExecutive) return [];
  const authority = acceptanceAuthority(rating);
  const standing = standingActs(input.rows);
  const state = acceptanceStateOf(risk);
  const awaited: DecisionPart | null = state === "awaiting-owner" ? "risk-owner" : state === "awaiting-executive" ? "executive-approver" : null;
  const planned = plannedControlOf(risk);
  const acts: ViewerActView[] = [];
  for (const part of ["risk-owner", "executive-approver"] as const) {
    if ((part === "risk-owner" && !actor.isOwner) || (part === "executive-approver" && !actor.isExecutive)) continue;
    const act = PART_ACTS[authority][part];
    if (act === null) continue;
    const allowed = allowedActFor({ rating, standing, actor, act, roundNumber: openRoundNumber });
    const own = standing.find((row) => row.part === part && row.act === act) ?? null;
    const approves = act === "approve" ? standing.find((row) => row.part === "risk-owner" && row.act === "decide") ?? null : null;
    acts.push({
      act,
      part,
      allowed: allowed.allowed,
      pending: allowed.allowed && awaited === part,
      because: allowed.allowed || allowed.reason !== "DECISION_NOT_AVAILABLE" ? null : allowed.because,
      previewReviewDate: allowed.allowed && completesAuthority(authority, part, act) ? reviewDateFor(rating, input.today) : null,
      acceptAvailable: act !== "approve" && !planned.planned,
      plannedControlLabel: act === "approve" ? null : planned.label,
      revisesDecisionId: own?.id ?? null,
      approvesDecisionId: approves?.id ?? null,
    });
  }
  return acts;
}

/** The per-risk decision block both details serve (D-47 as amended, D-48). */
export type RiskDecisionBlock = {
  executiveApprover: { documentId: string; displayName: string } | null;
  acceptanceState: AcceptanceState | null;
  authority: RiskAuthorityView | null;
  decisions: RiskDecisionView[];
  viewerActs: ViewerActView[];
};

/**
 * One risk's decision block for `viewer`: the executive approver (ActiveUserSummary), the stored decision state, the
 * authority its rating needs, its decision rows oldest first (a participant's without a withdrawal's void, D-39) and
 * the viewer's own acts. `risk` is read with its riskOwner, executiveApprover (named), residualRating, acceptanceState,
 * withdrawnAt and control implementations with their controls.
 */
export function projectRiskDecisionBlock(input: {
  viewer: AcceptanceViewer;
  viewerId: string | null;
  risk: RecordValue;
  rows: readonly DecisionRowInput[];
  openRoundNumber: number | null;
  today: string;
}): RiskDecisionBlock {
  const { risk } = input;
  const visible = input.viewer === "analyst" ? input.rows : input.rows.filter((row) => row.row.voidCause !== "risk-withdrawn");
  return {
    executiveApprover: personOf(risk.executiveApprover),
    acceptanceState: acceptanceStateOf(risk),
    authority: projectRiskAuthority(risk.residualRating),
    decisions: visible.map((row) => projectRiskDecision(row.row)).sort(byRecordedAt),
    viewerActs: projectViewerActs(input),
  };
}

/* The risk's current decision fingerprint under `version`, "" for a version this code cannot compute (never matches). */
function currentFingerprintOf(risk: RecordValue): (version: number) => string {
  return (version: number) => {
    try {
      return decisionFingerprint(risk, version);
    } catch (error) {
      if (error instanceof RangeError) return "";
      throw error;
    }
  };
}

/** DecisionOutlook: between rounds, whether the risk's recorded decision stands if the analyst submits again (D-40). */
export type DecisionOutlookView = { stands: boolean; decidedBy: { documentId: string; displayName: string } | null; roundNumber: number | null };

/**
 * The between-rounds outlook of one risk (D-08, D-40; X-47): with no acceptance round open and the assessment not
 * released, a risk with standing acts either keeps them at the next submission (every act still matches the risk's
 * fingerprint under its own version, as submission compares them) or has them voided, its decider deciding again. The
 * decider named is the actor of the latest standing act that carries a choice (the owner's decide or proposal, the
 * executive's decide on a Critical risk). Null during a round, once released, on a withdrawn risk and with no standing
 * act. `risk` is loaded with DECISION_SCOPE_POPULATE, so its fingerprint is the one submission computes.
 */
export function projectDecisionOutlook(input: {
  risk: RecordValue;
  rows: readonly DecisionRowInput[];
  openRoundNumber: number | null;
  released: boolean;
}): DecisionOutlookView | null {
  if (input.openRoundNumber !== null || input.released || !isActiveRisk(input.risk)) return null;
  const standing = standingActs(input.rows);
  if (standing.length === 0) return null;
  const current = currentFingerprintOf(input.risk);
  const stands = standing.every((act) => typeof act.fingerprint === "string" && typeof act.fingerprintVersion === "number"
    && act.fingerprint === current(act.fingerprintVersion));
  const chosen = standing.filter((act) => act.act !== "approve").sort((left, right) => (left.recordedAt < right.recordedAt ? 1 : left.recordedAt > right.recordedAt ? -1 : 0))[0]
    ?? standing[standing.length - 1];
  return { stands, decidedBy: personOf(chosen.row.actor), roundNumber: chosen.roundNumber > 0 ? chosen.roundNumber : null };
}

/** The participant's round summary (ParticipantAcceptanceRound): the latest acceptance round with its recall reason. */
export type ParticipantAcceptanceRoundView = {
  number: number;
  message: string | null;
  openedAt: string | null;
  openedByName: string | null;
  closedAt: string | null;
  outcome: string | null;
  outcomeReason: string | null;
};

/** The latest acceptance round as a participant reads it (D-47 as amended: the recall reason is visible), or null. */
export function projectParticipantAcceptanceRound(rounds: readonly RecordValue[]): ParticipantAcceptanceRoundView | null {
  const [latest] = rounds.map(projectAcceptanceRound).sort((left, right) => right.number - left.number);
  if (!latest) return null;
  return {
    number: latest.number,
    message: latest.message,
    openedAt: latest.openedAt,
    openedByName: latest.openedBy?.displayName ?? null,
    closedAt: latest.closedAt,
    outcome: latest.outcome,
    outcomeReason: latest.outcomeReason,
  };
}

/** AcceptanceRoundSummary: the analyst's round panel (D-41, D-48; 17.1-UI-SPEC §5.1). */
export type AcceptanceRoundSummaryView = {
  current: AcceptanceRoundView | null;
  latest: AcceptanceRoundView | null;
  progress: { decided: number; total: number };
  waitingOn: Array<{ person: { documentId: string; displayName: string }; toDecide: number; toApprove: number }>;
  lastDecisionId: string | null;
};

/**
 * The analyst's acceptance round summary: the open round (current) and the newest round (latest); how many active risks
 * are decided of how many; while a round is open, who each undecided risk waits on, with how many they decide and how
 * many they approve (a High risk's executive approver approves; a Critical risk's decides); and the newest decision
 * row of the current or latest round (release and close's `lastDecisionId`, record 3). `risks` are the assessment's
 * active risks with their riskOwner and executiveApprover named; `rows` every decision row.
 */
export function projectAcceptanceRoundSummary(input: {
  rounds: readonly RecordValue[];
  rows: readonly DecisionRowInput[];
  risks: readonly RecordValue[];
}): AcceptanceRoundSummaryView {
  const rounds = input.rounds.map(projectAcceptanceRound).sort((left, right) => right.number - left.number);
  const latest = rounds[0] ?? null;
  const current = latest !== null && latest.closedAt === null ? latest : null;
  const active = input.risks.filter((risk) => isActiveRisk(risk));
  const decided = active.filter((risk) => acceptanceStateOf(risk) === "decided").length;
  const waiting = new Map<string, { person: { documentId: string; displayName: string }; toDecide: number; toApprove: number }>();
  if (current !== null) {
    for (const risk of active) {
      const state = acceptanceStateOf(risk);
      const person = state === "awaiting-owner" ? personOf(risk.riskOwner) : state === "awaiting-executive" ? personOf(risk.executiveApprover) : null;
      if (person === null) continue;
      const entry = waiting.get(person.documentId) ?? { person, toDecide: 0, toApprove: 0 };
      const approves = state === "awaiting-executive" && isRiskRating(risk.residualRating) && PART_ACTS[acceptanceAuthority(risk.residualRating)]["executive-approver"] === "approve";
      if (approves) entry.toApprove += 1;
      else entry.toDecide += 1;
      waiting.set(person.documentId, entry);
    }
  }
  const focus = current ?? latest;
  const newestId = focus === null ? null : newestRoundDecisionId(input.rows, focus.number);
  return {
    current,
    latest,
    progress: { decided, total: active.length },
    waitingOn: [...waiting.values()].sort((left, right) => left.person.displayName.localeCompare(right.person.displayName)
      || (left.person.documentId < right.person.documentId ? -1 : left.person.documentId > right.person.documentId ? 1 : 0)),
    lastDecisionId: newestId,
  };
}

/**
 * The newest decision row of round `roundNumber` (record 3, "The body": release and close's `lastDecisionId`), by
 * recorded time then id, void rows included; null when the round holds none. The analyst detail serves it and release
 * and close compares it, so the token the page sends and the check the operation makes are one definition.
 */
export function newestRoundDecisionId(rows: readonly DecisionRowInput[], roundNumber: number): string | null {
  const roundRows = rows.filter((row) => row.roundNumber === roundNumber);
  return roundRows.map((row) => projectRiskDecision(row.row)).sort(byRecordedAt).pop()?.id ?? null;
}
