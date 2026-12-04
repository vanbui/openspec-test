/*
 * The risk's people (Phase 20 D-13, D-21; record 1, "The Risk's People and Who Acts"; research Pitfall 7).
 *
 * For a viewer and a released risk this module answers the parts they hold now, the acts D-13's table allows each
 * part and a Security Analyst, the analyst acts withheld for G-1 (own request) and G-11 (holds a part), and the first
 * refusal of any act, in record 1's fixed order: 404 (cannot read) → 403 (grant, part, authority, G-1, G-11's
 * OWN_REQUEST) → 400 (body) → 409 (state, including G-11's ACTOR_IS_*). Readability itself is the caller's (the
 * repository); this module only orders the outcomes, so every route refuses the same way.
 *
 * Pure: no Strapi import, no write and no clock.
 */

export const RISK_PARTS = Object.freeze(["risk-owner", "executive-approver", "treatment-owner", "control-owner"] as const);
export type RiskPart = typeof RISK_PARTS[number];

/** The people named on one risk, as IdamBox User documentIds. */
export type RiskPeopleFacts = Readonly<{
  riskOwner: string | null;
  executiveApprover: string | null;
  treatmentOwner: string | null;
  controlOwners: readonly string[];
}>;

/** The acts on the owner read (`allowedActs`), in record 1's order. */
export const TREATMENT_ACTS = Object.freeze([
  "set-progress",
  "add-note",
  "complete",
  "undo-completion",
  "reopen-treatment",
  "change-resolve-date",
  "change-plan",
  "change-treatment-owner",
  "add-evidence",
  "review-decision",
] as const);
export type TreatmentAct = typeof TREATMENT_ACTS[number];

/** The human-only Security Analyst acts (decision 10). */
export const ANALYST_ACTS = Object.freeze(["record-residual-review", "close-risk", "reopen-risk", "record-control-delivery"] as const);
export type AnalystAct = typeof ANALYST_ACTS[number];

export type RiskAct = TreatmentAct | AnalystAct;

export type AnalystWithholding = "own-request" | "holds-part";

/**
 * The facts of the risk an act is decided on. Every key is required.
 * - `withdrawn`: the risk was withdrawn before its assessment's release (Phase 16 D-08); no act changes it after.
 * - `applicable`: released, Treat and not withdrawn (treatment-facts.ts); `tracked`: applicable and open.
 * - `completedByViewerWithinUndo`: the viewer completed the treatment and the Undo window has not passed.
 * - `reviewApplicable`: a standing Accept or an exception with a review date (decision-review.ts).
 * - `reviewable`: the review is open to its reviewer now (in the lead, due, overdue or not confirmed).
 * - `viewerIsReviewer`: the viewer is an allowed reviewer; `reviewerMissing`: nobody eligible holds the authority.
 */
export type RiskActState = Readonly<{
  released: boolean;
  withdrawn: boolean;
  applicable: boolean;
  tracked: boolean;
  closed: boolean;
  complete: boolean;
  completedByViewerWithinUndo: boolean;
  reviewable: boolean;
  viewerIsReviewer: boolean;
  reviewApplicable: boolean;
  reviewerMissing: boolean;
}>;

export type RiskActInput = Readonly<{
  act: RiskAct;
  /** The caller's readability answer: false for anyone the risk is not readable to, or a missing risk. */
  canRead: boolean;
  isServiceIdentity: boolean;
  /** A human Security Analyst (the role held explicitly, never the service identity). */
  isHumanAnalyst: boolean;
  /** The viewer raised the risk's request (G-1). */
  raisedRequest: boolean;
  parts: readonly RiskPart[];
  /** The caller's body validation: a 400 reason, or null when the body is valid. */
  bodyRefusal: string | null;
  /** The act's base facts equal the current tracking facts (18 D-14's compare-and-set). */
  factsMatch: boolean;
  state: RiskActState;
}>;

export type RiskActDecision =
  | Readonly<{ ok: true }>
  | Readonly<{ ok: false; status: 400 | 403 | 404 | 409; reason?: string }>;

const WORK_ACTS: ReadonlySet<RiskAct> = new Set(["set-progress", "add-note", "complete", "undo-completion", "reopen-treatment", "add-evidence"]);
const CHANGE_ACTS: ReadonlySet<RiskAct> = new Set(["change-resolve-date", "change-plan", "change-treatment-owner"]);
const ANALYST_ACT_SET: ReadonlySet<RiskAct> = new Set(ANALYST_ACTS);
/** The parts that withhold the analyst acts (G-11; D-13 names three). A control owner is not withheld. */
const WITHHOLDING_PARTS = Object.freeze([
  ["risk-owner", "ACTOR_IS_RISK_OWNER"],
  ["executive-approver", "ACTOR_IS_EXECUTIVE_APPROVER"],
  ["treatment-owner", "ACTOR_IS_TREATMENT_OWNER"],
] as const);

function refuse(status: 400 | 403 | 404 | 409, reason?: string): RiskActDecision {
  return reason === undefined ? Object.freeze({ ok: false, status }) : Object.freeze({ ok: false, status, reason });
}

const ALLOWED: RiskActDecision = Object.freeze({ ok: true });

/** The parts the viewer holds now, in RISK_PARTS order. An empty viewer holds none. */
export function riskPartsOf(viewerDocumentId: string | null, people: RiskPeopleFacts): RiskPart[] {
  if (typeof viewerDocumentId !== "string" || viewerDocumentId === "") return [];
  const parts: RiskPart[] = [];
  if (people.riskOwner === viewerDocumentId) parts.push("risk-owner");
  if (people.executiveApprover === viewerDocumentId) parts.push("executive-approver");
  if (people.treatmentOwner === viewerDocumentId) parts.push("treatment-owner");
  if (people.controlOwners.includes(viewerDocumentId)) parts.push("control-owner");
  return parts;
}

/** Why an analyst act is withheld from this analyst: own-request (G-1) before holds-part (G-11), else null. */
export function analystActWithholding(input: Readonly<{ raisedRequest: boolean; parts: readonly RiskPart[] }>): AnalystWithholding | null {
  if (input.raisedRequest) return "own-request";
  if (WITHHOLDING_PARTS.some(([part]) => input.parts.includes(part))) return "holds-part";
  return null;
}

/** The risk owner or approver of a risk whose required reviewer is missing: not refused 403, but 409 after the body. */
function awaitsMissingReviewer(input: RiskActInput): boolean {
  return input.state.reviewerMissing && (input.parts.includes("risk-owner") || input.parts.includes("executive-approver"));
}

/** The 403 step: grant, part, authority, G-1 and G-11's OWN_REQUEST. Every 409 waits for the body's 400. */
function authorityRefusal(input: RiskActInput): RiskActDecision | null {
  const { act, parts, isHumanAnalyst, state } = input;
  if (act === "review-decision") {
    if (state.viewerIsReviewer || awaitsMissingReviewer(input)) return null;
    return refuse(403, "DECISION_NOT_PERMITTED");
  }
  if (parts.length === 0 && !isHumanAnalyst) return refuse(403, "NOT_RISK_PERSON");
  if (ANALYST_ACT_SET.has(act)) {
    // The analyst acts are human-only behind the analyst grant; a part holder who is not an analyst never reaches them.
    if (!isHumanAnalyst) return refuse(403);
    if (input.raisedRequest) return refuse(403, "OWN_REQUEST");
    return null;
  }
  const worker = isHumanAnalyst || parts.includes("risk-owner") || parts.includes("treatment-owner");
  if (WORK_ACTS.has(act)) return worker ? null : refuse(403, "TREATMENT_ACT_NOT_PERMITTED");
  if (CHANGE_ACTS.has(act)) {
    if (isHumanAnalyst || parts.includes("risk-owner")) return null;
    return refuse(403, parts.includes("treatment-owner") ? "TREATMENT_FIELD_NOT_PERMITTED" : "TREATMENT_ACT_NOT_PERMITTED");
  }
  return refuse(403);
}

/** The 409 step, after the body's 400: G-11's ACTOR_IS_* first, then the risk's state. */
function stateRefusal(input: RiskActInput): RiskActDecision | null {
  const { act, state } = input;
  if (ANALYST_ACT_SET.has(act)) {
    const held = WITHHOLDING_PARTS.find(([part]) => input.parts.includes(part));
    if (held) return refuse(409, held[1]);
  }
  if (!state.released) return refuse(409, "RISK_NOT_RELEASED");
  if (act === "review-decision") {
    if (state.closed) return refuse(409, "RISK_CLOSED");
    if (state.withdrawn || !state.reviewApplicable) return refuse(409, "REVIEW_NOT_APPLICABLE");
    if (!state.viewerIsReviewer) return refuse(409, "REVIEW_AUTHORITY_MISSING");
    if (!state.reviewable) return refuse(409, "REVIEW_NOT_DUE");
    return null;
  }
  if (ANALYST_ACT_SET.has(act)) {
    // BT-05: withdrawal is pre-release (D-15), so a risk withdrawn before its assessment's release takes no analyst act.
    if (state.withdrawn) return refuse(409, "RISK_WITHDRAWN");
    if (act === "reopen-risk") return state.closed ? null : refuse(409, "RISK_NOT_CLOSED");
    return state.closed ? refuse(409, "RISK_CLOSED") : null;
  }
  if (!state.applicable) return refuse(409, "TREATMENT_NOT_TRACKED");
  if (state.closed || !state.tracked) return refuse(409, act === "add-evidence" ? "ATTACHMENTS_CLOSED" : "RISK_CLOSED");
  if ((act === "set-progress" || act === "complete") && state.complete) return refuse(409, "TREATMENT_COMPLETE");
  if ((act === "reopen-treatment" || act === "undo-completion") && !state.complete) return refuse(409, "TREATMENT_NOT_COMPLETE");
  if (act === "undo-completion" && !state.completedByViewerWithinUndo) return refuse(409, "COMPLETION_UNDO_UNAVAILABLE");
  return null;
}

/**
 * The first refusal of an act, or `{ ok: true }`:
 * 1. 404 for anyone who cannot read the risk (D-21);
 * 2. 403 for the service identity, whatever it holds;
 * 3. authority, 403: `NOT_RISK_PERSON` for a reader with no part who is not a human analyst (`DECISION_NOT_PERMITTED`
 *    for `review-decision`, except to the risk owner or approver of a risk whose required reviewer is missing, who
 *    gets step 5's `REVIEW_AUTHORITY_MISSING`); `TREATMENT_ACT_NOT_PERMITTED` for a part the act table excludes, or
 *    `TREATMENT_FIELD_NOT_PERMITTED` for a change act by a treatment owner; for the analyst acts `OWN_REQUEST`;
 * 4. 400 with the caller's body reason;
 * 5. state, 409: for the analyst acts G-11's `ACTOR_IS_RISK_OWNER`, `ACTOR_IS_EXECUTIVE_APPROVER`,
 *    `ACTOR_IS_TREATMENT_OWNER` first; `RISK_NOT_RELEASED`; `RISK_WITHDRAWN` for an analyst act on a risk withdrawn
 *    before release; `TREATMENT_NOT_TRACKED`, `RISK_CLOSED` (`ATTACHMENTS_CLOSED` for evidence; `RISK_NOT_CLOSED` for
 *    reopening an open risk), `TREATMENT_COMPLETE`, `TREATMENT_NOT_COMPLETE`, `COMPLETION_UNDO_UNAVAILABLE`; for
 *    `review-decision` `RISK_CLOSED`, `REVIEW_NOT_APPLICABLE` (a withdrawn risk too), `REVIEW_AUTHORITY_MISSING`,
 *    `REVIEW_NOT_DUE`;
 * 6. 409 `TREATMENT_CHANGED` for a stale base.
 */
export function decideRiskAct(input: RiskActInput): RiskActDecision {
  if (!input.canRead) return refuse(404);
  if (input.isServiceIdentity) return refuse(403);
  const authority = authorityRefusal(input);
  if (authority) return authority;
  if (input.bodyRefusal !== null) return refuse(400, input.bodyRefusal);
  const state = stateRefusal(input);
  if (state) return state;
  if (!input.factsMatch) return refuse(409, "TREATMENT_CHANGED");
  return ALLOWED;
}

/**
 * The acts D-13's table allows this viewer on the risk as it stands, in TREATMENT_ACTS then ANALYST_ACTS order:
 * exactly the acts decideRiskAct permits a reader with a valid body and a current base. A withheld analyst act is
 * absent; analystActWithholding names why.
 */
export function allowedRiskActs(input: Readonly<{
  parts: readonly RiskPart[];
  isHumanAnalyst: boolean;
  raisedRequest: boolean;
  state: RiskActState;
}>): RiskAct[] {
  return [...TREATMENT_ACTS, ...ANALYST_ACTS].filter((act) => decideRiskAct({
    act,
    canRead: true,
    isServiceIdentity: false,
    isHumanAnalyst: input.isHumanAnalyst,
    raisedRequest: input.raisedRequest,
    parts: input.parts,
    bodyRefusal: null,
    factsMatch: true,
    state: input.state,
  }).ok);
}
