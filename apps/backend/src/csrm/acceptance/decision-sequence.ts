import { acceptanceAuthority, type AcceptanceAuthority, type RiskAppetite, type RiskRating } from "../risk-scale";

/*
 * Phase 17.1 (D-26, D-29, D-30, D-33, D-35; research "The Risk Decision", Pitfalls 19 and 20): who acts on a risk, in
 * which order, when an act still stands, and the risk's decision state, as one pure definition. The decision operation,
 * submission, the projections, release-and-close readiness and release all read these functions and never restate
 * them. The rating rules come from the appetite (`acceptanceAuthority`), never from a rating literal here. Nothing here
 * imports Strapi: callers pass the risk's decision rows.
 *
 * Phase 22 (22-07; D-11; ruling 10; B-B6): every function takes the appetite as a required argument and none falls back to
 * the appetite in force. An open acceptance round's acts and reads pass the round's criteria snapshot
 * (round-criteria.ts's criteriaFor), so an Admin's change never rewrites a round that is open; a caller outside a round
 * passes the current appetite explicitly. A missing appetite is refused at run time too (a plain JavaScript caller).
 */

export const DECISION_ACTS = Object.freeze(["decide", "propose", "approve", "void"] as const);
export type DecisionAct = (typeof DECISION_ACTS)[number];

/** The part a decider acts in. A `void` row has none. */
export const DECISION_PARTS = Object.freeze(["risk-owner", "executive-approver"] as const);
export type DecisionPart = (typeof DECISION_PARTS)[number];

/** The risk's decision state (D-33): the stored `acceptanceState` is this derivation's cached result. */
export const ACCEPTANCE_STATES = Object.freeze(["awaiting-owner", "awaiting-executive", "decided"] as const);
export type AcceptanceState = (typeof ACCEPTANCE_STATES)[number];

/** At most this many revisions of one actor's act on one risk in one round (the twenty-first is refused). */
export const DECISION_REVISION_MAX = 20;

/** The closed reasons `allowedActFor` refuses with, as `details.because` (17.1-01 new decision 23). */
export const DECISION_BECAUSE = Object.freeze([
  "owner-has-not-decided",
  "executive-has-decided",
  "owner-proposal-missing",
  "not-this-rating",
  "revision-limit",
] as const);
export type DecisionBecause = (typeof DECISION_BECAUSE)[number];

/** One `CsrmRiskDecision` row as the rules read it. Callers may carry more fields; every function keeps them. */
export type DecisionRowFacts = {
  id: string;
  act: DecisionAct;
  part: DecisionPart | null;
  actorId: string | null;
  choice: "Accept" | "Treat" | null;
  revision: number;
  supersedesId: string | null;
  approvesId: string | null;
  voidsIds: readonly string[] | null;
  fingerprint: string | null;
  fingerprintVersion: number | null;
  roundNumber: number;
  reviewDate: string | null;
  recordedAt: string;
};

export type DecisionActor = { isOwner: boolean; isExecutive: boolean };

/*
 * Whether an act in `part` completes the authority, and so carries the review date (D-36): the owner's decide under
 * owner authority, the executive approver's approval (High) and the executive approver's decide (Critical). Callers
 * read it here and never restate it (code review BW-07).
 */
export function completesAuthority(authority: AcceptanceAuthority, part: DecisionPart, act: DecisionAct): boolean {
  if (authority === "risk-owner") return part === "risk-owner" && act === "decide";
  if (authority === "risk-owner-with-executive-approval") return act === "approve";
  return part === "executive-approver" && act === "decide";
}

/*
 * The appetite a caller passed; never the configuration in force (22-07, ruling 10). Exported so every in-round reader
 * (readiness, the release mapping, the projector) refuses a call without one the same way.
 */
export function requireAppetite(appetite: RiskAppetite | undefined): RiskAppetite {
  if (appetite === undefined || appetite === null) throw new TypeError("The decision sequence needs the appetite it is judged under.");
  return appetite;
}

export type AllowedAct =
  | { allowed: true }
  | { allowed: false; reason: "DECISION_NOT_PERMITTED"; because: null }
  | { allowed: false; reason: "DECISION_NOT_AVAILABLE"; because: DecisionBecause };

type PartAct = Readonly<{ part: DecisionPart; act: Exclude<DecisionAct, "void"> }>;

/*
 * Each authority's acts, in order (research's act sequencing table). The last act completes the authority and carries
 * the review date. `risk-owner`: the owner decides. `risk-owner-with-executive-approval`: the owner decides, then the
 * executive approver approves that decide. `executive-exception`: the owner proposes, then the executive approver decides.
 */
const OWNER_DECIDES: PartAct = Object.freeze({ part: "risk-owner", act: "decide" });
const OWNER_PROPOSES: PartAct = Object.freeze({ part: "risk-owner", act: "propose" });
const EXECUTIVE_APPROVES: PartAct = Object.freeze({ part: "executive-approver", act: "approve" });
const EXECUTIVE_DECIDES: PartAct = Object.freeze({ part: "executive-approver", act: "decide" });

const SEQUENCES: Readonly<Record<AcceptanceAuthority, readonly PartAct[]>> = Object.freeze({
  "risk-owner": Object.freeze([OWNER_DECIDES]),
  "risk-owner-with-executive-approval": Object.freeze([OWNER_DECIDES, EXECUTIVE_APPROVES]),
  "executive-exception": Object.freeze([OWNER_PROPOSES, EXECUTIVE_DECIDES]),
});

function matches(row: DecisionRowFacts, step: PartAct): boolean {
  return row.act === step.act && row.part === step.part;
}

/**
 * The acts that still stand, in their order: every non-void row that no other row supersedes (`supersedesId`), that no
 * `void` row names (`voidsIds`), and, for an approval, whose approved row itself still stands (an owner's revision
 * supersedes the approval of the decide it replaced; D-29, D-35).
 */
export function standingActs<T extends DecisionRowFacts>(rows: readonly T[]): T[] {
  const superseded = new Set<string>();
  const voided = new Set<string>();
  for (const row of rows) {
    if (row.supersedesId !== null) superseded.add(row.supersedesId);
    if (row.act === "void" && Array.isArray(row.voidsIds)) for (const id of row.voidsIds) voided.add(id);
  }
  const candidates = rows.filter((row) => row.act !== "void" && !superseded.has(row.id) && !voided.has(row.id));
  const standingIds = new Set(candidates.map((row) => row.id));
  return candidates.filter((row) => row.act !== "approve" || (row.approvesId !== null && standingIds.has(row.approvesId)));
}

/** The revision number of an actor's next act: one more than the act it supersedes in the same round, else 1. */
export function nextRevisionOf(previous: DecisionRowFacts | null, roundNumber: number): number {
  return previous !== null && previous.roundNumber === roundNumber ? previous.revision + 1 : 1;
}

/**
 * Whether `actor` may record `act` on a risk at `rating` now, given its standing acts (D-29 to D-31, D-35):
 * `DECISION_NOT_PERMITTED` for someone named in no part; otherwise `DECISION_NOT_AVAILABLE` with its `because` for an
 * act the authority does not use (`not-this-rating`), an approval before the owner decided (`owner-has-not-decided`), an
 * executive decide before the owner's proposal (`owner-proposal-missing`; Pitfall 19), a proposal once the executive
 * approver decided (`executive-has-decided`) and the twenty-first revision in the round (`revision-limit`).
 */
export function allowedActFor(input: {
  rating: RiskRating;
  standing: readonly DecisionRowFacts[];
  actor: DecisionActor;
  act: Exclude<DecisionAct, "void">;
  roundNumber: number;
  /** The appetite the act is judged under: the open round's criteria (22-07). */
  appetite: RiskAppetite;
}): AllowedAct {
  const { actor, act, standing, roundNumber } = input;
  const appetite = requireAppetite(input.appetite);
  if (!actor.isOwner && !actor.isExecutive) return { allowed: false, reason: "DECISION_NOT_PERMITTED", because: null };
  const sequence = SEQUENCES[acceptanceAuthority(input.rating, appetite)];
  const index = sequence.findIndex((step) => step.act === act
    && ((step.part === "risk-owner" && actor.isOwner) || (step.part === "executive-approver" && actor.isExecutive)));
  if (index < 0) return { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "not-this-rating" };
  const step = sequence[index];
  // A proposal closes once the executive approver has decided (D-30). An owner's decide stays revisable after its
  // approval, which the revision then supersedes (D-29, D-35).
  const later = sequence[index + 1];
  if (step.act === "propose" && later && standing.some((row) => matches(row, later))) {
    return { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "executive-has-decided" };
  }
  const earlier = index > 0 ? sequence[index - 1] : undefined;
  if (earlier && !standing.some((row) => matches(row, earlier))) {
    return { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: earlier.act === "propose" ? "owner-proposal-missing" : "owner-has-not-decided" };
  }
  const own = standing.find((row) => matches(row, step));
  if (own && nextRevisionOf(own, roundNumber) > DECISION_REVISION_MAX) return { allowed: false, reason: "DECISION_NOT_AVAILABLE", because: "revision-limit" };
  return { allowed: true };
}

export type ValidDecision<T extends DecisionRowFacts = DecisionRowFacts> = {
  /** The act whose choice the risk takes: the owner's decide (Low, Moderate, High) or the executive's decide (Critical). */
  decision: T;
  /** The executive approver's approval naming `decision`, where the authority needs one. */
  approval: T | null;
  authority: AcceptanceAuthority;
  /** The review date the completing act recorded (D-36). */
  reviewDate: string | null;
};

type DecisionInput<T extends DecisionRowFacts> = {
  rating: RiskRating;
  rows: readonly T[];
  /** The risk's current decision fingerprint under the given version (decision-fingerprint.ts). */
  currentFingerprint: (version: number) => string;
  /** The appetite the sequence is read under: the open round's criteria, or the round the cached state was written in (22-07). */
  appetite: RiskAppetite;
};

function counts(row: DecisionRowFacts, currentFingerprint: (version: number) => string): boolean {
  return typeof row.fingerprint === "string" && typeof row.fingerprintVersion === "number"
    && row.fingerprint === currentFingerprint(row.fingerprintVersion);
}

/* The leading steps of `authority`'s sequence that `counted` holds, in order, each approval naming the step before it. */
function stepsOf<T extends DecisionRowFacts>(counted: readonly T[], authority: AcceptanceAuthority): T[] {
  const steps: T[] = [];
  for (const step of SEQUENCES[authority]) {
    const previous = steps[steps.length - 1];
    const found = counted.find((row) => matches(row, step) && (step.act !== "approve" || row.approvesId === previous?.id));
    if (!found) break;
    steps.push(found);
  }
  return steps;
}

/* How far the authority's sequence is complete: the number of leading steps whose acts stand and still match the risk. */
function progressOf<T extends DecisionRowFacts>(input: DecisionInput<T>): { authority: AcceptanceAuthority; steps: T[] } {
  // The Phase 22 seam (code review BW-08), closed by 22-07: record 2 judges an open round by the authority in force when
  // it opened, so the round stores its criteria at submission and every caller passes that snapshot's appetite here.
  const authority = acceptanceAuthority(input.rating, requireAppetite(input.appetite));
  const counted = standingActs(input.rows).filter((row) => counts(row, input.currentFingerprint));
  return { authority, steps: stepsOf(counted, authority) };
}

/* The completed sequence as the valid decision: the choice-carrying act, the approval behind it and the review date. */
function decisionOfSteps<T extends DecisionRowFacts>(authority: AcceptanceAuthority, steps: readonly T[]): ValidDecision<T> | null {
  const sequence = SEQUENCES[authority];
  if (steps.length < sequence.length) return null;
  const completing = steps[steps.length - 1];
  const approval = sequence[sequence.length - 1].act === "approve" ? completing : null;
  const decision = approval ? steps[steps.length - 2] : completing;
  return { decision, approval, authority, reviewDate: completing.reviewDate };
}

/**
 * The valid decision (D-26): every act of the authority's sequence standing, matching the risk's current fingerprint
 * under its own version, and an approval naming the owner's standing decide; null otherwise.
 */
export function validDecisionOf<T extends DecisionRowFacts>(input: DecisionInput<T>): ValidDecision<T> | null {
  const { authority, steps } = progressOf(input);
  return decisionOfSteps(authority, steps);
}

/**
 * Phase 17.1 (17.1-12; D-44, D-46, D-51, D-52): the decision a released risk was released with. Release took the valid
 * decision (validDecisionOf) and froze the risk and its rows (ASSESSMENT_NOT_MUTABLE), so the acts standing now are the
 * acts release found valid. They are read in the sequence of `authority`, the authority the acts recorded, never the
 * appetite in force now, and without the fingerprint, which a later fingerprint version may no longer compute. Null
 * when the sequence is incomplete (a risk released before this flow has no rows).
 */
export function releasedDecisionOf<T extends DecisionRowFacts>(rows: readonly T[], authority: AcceptanceAuthority): ValidDecision<T> | null {
  return decisionOfSteps(authority, stepsOf(standingActs(rows), authority));
}

/**
 * The risk's decision state (D-33): `decided` with a valid decision, else who the sequence waits on. Only for a risk
 * of an unreleased assessment (code review BW-10): release writes the decision's treatment fields, which are in the
 * decision scope, so over a released risk the fingerprints no longer match and this reads `awaiting-owner`. A released
 * risk's decision is releasedDecisionOf's.
 */
export function deriveAcceptanceState<T extends DecisionRowFacts>(input: DecisionInput<T>): AcceptanceState {
  const { authority, steps } = progressOf(input);
  const sequence = SEQUENCES[authority];
  if (steps.length >= sequence.length) return "decided";
  return sequence[steps.length].part === "risk-owner" ? "awaiting-owner" : "awaiting-executive";
}
