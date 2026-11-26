import { isClosedContestPointStatus, type ContestEntryKind, type ContestPointStatus } from "./contest-point-status";

/*
 * Phase 17.2 (D-05 to D-09, D-11, D-19; 17.2-PLAN-CHECK ruling 17; 17.1's ruling 53; docs/contract-gaps/
 * phase-17.2-contest-points.md "Raising, Replies, Answers, Resolving and Withdrawing", "Sending Back and Readiness" and
 * "Operations, Functions, Reasons and Bounds"): every contest act's permission and refusal as one pure predicate. The
 * writes (17.2-04, 17.2-05) and the reads (`viewerContestActs`, the answer permission) call these functions and never
 * restate them. Inputs are plain facts the service resolves against the IdamBox User; nothing here imports Strapi.
 *
 * One refusal order in every act (participation before mutability):
 *   1. the service identity's 403;
 *   2. a caller who may not read the assessment now (a former participant included, D-09): 404;
 *   3. the act's participation refusals (403);
 *   4. only then 409 ASSESSMENT_NOT_MUTABLE and the act's state checks.
 * So a Security Analyst who takes no part gets 403 NOT_A_PARTICIPANT at every stage, after release included, and only
 * someone who may already read the released assessment learns that it is read-only.
 *
 * A malformed body (parseContestText, parseContestTarget, the closed body keys) is 400 and depends on no record, so the
 * service parses it before reading any record: after the policy's 403, before the 404 (executor decision, pending the
 * pilot's confirmation; 17.1's recall parses its body the same way).
 */

export const CONTEST_REASON_MAX_LENGTH = 2_000;
export const CONTEST_ANSWER_MAX_LENGTH = 2_000;
export const CONTEST_REPLY_MAX_LENGTH = 5_000;
export const SEND_BACK_MESSAGE_MAX_LENGTH = 2_000;
export const CONTEST_POINTS_PER_PERSON_PER_ROUND = 20;
export const CONTEST_POINTS_PER_ROUND = 100;
export const CONTEST_REPLIES_PER_POINT = 100;
export const CONTEST_POINTS_PAGE_DEFAULT = 25;
export const CONTEST_POINTS_PAGE_MAX = 100;
export const CONTEST_THREAD_PAGE_DEFAULT = 20;
export const CONTEST_THREAD_PAGE_MAX = 50;
/** The undo window, on the server clock inside the transaction (D-09; research §5). */
export const CONTEST_UNDO_WINDOW_MS = 120_000;

/** The parts a contest entry is written in: the three participant parts and the Security Analyst's. */
export const CONTEST_PARTS = Object.freeze(["requestor", "risk-owner", "executive-approver", "security-analyst"] as const);
export type ContestPart = (typeof CONTEST_PARTS)[number];

/** The closed reasons the contest acts refuse with (17.2-03 adds the new ones to conflict-reasons.ts). */
export const CONTEST_REFUSAL_REASONS = Object.freeze([
  "NOT_A_PARTICIPANT",
  "SEND_BACK_NOT_PERMITTED",
  "OWN_REQUEST",
  "CONTEST_POINT_NOT_RAISER",
  "ASSESSMENT_NOT_MUTABLE",
  "ACTOR_IS_RISK_OWNER",
  "ACTOR_IS_EXECUTIVE_APPROVER",
  "ACCEPTANCE_ROUND_NOT_OPEN",
  "ACCEPTANCE_ROUND_CHANGED",
  "ACCEPTANCE_ROUND_OPEN",
  "CONTEST_POINT_CLOSED",
  "CONTEST_POINT_CHANGED",
  "CONTEST_POINT_NOT_ANSWERED",
  "CONTEST_POINT_LIMIT",
  "SEND_BACK_NEEDS_OPEN_POINT",
  "UNDO_NOT_AVAILABLE",
] as const);
export type ContestRefusalReason = (typeof CONTEST_REFUSAL_REASONS)[number];

export type ContestPointLimit = "per-person" | "per-round" | "replies";

/**
 * An act's verdict. A refusal with a null reason carries no conflict reason: the policy's 403 for the service identity
 * or a caller without the grant, the 404 for a caller who may not read the assessment (or an unknown record), and a
 * target's 400.
 */
export type ContestDecision =
  | { allowed: true }
  | { allowed: false; status: 400 | 403 | 404 | 409; reason: ContestRefusalReason | null; details?: Readonly<{ limit: ContestPointLimit }> };

const ALLOWED: ContestDecision = Object.freeze({ allowed: true });

function refuse(status: 400 | 403 | 404 | 409, reason: ContestRefusalReason | null): ContestDecision {
  return { allowed: false, status, reason };
}

function limit(which: ContestPointLimit): ContestDecision {
  return { allowed: false, status: 409, reason: "CONTEST_POINT_LIMIT", details: { limit: which } };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Text
 * ------------------------------------------------------------------------------------------------------------------- */

/*
 * R2 (BC-02; 17.2-PLAN-CHECK ruling 41; the record's amendment of 2026-11-18): contest text follows Phase 13's note rule
 * (request-notes-policy.ts's parseNoteBody, T-13-19). CR and CRLF become LF, then the text is trimmed, then any C0
 * control other than tab and LF is refused; the length bound applies after normalising. Nothing else is changed,
 * because it is audit text, and bidirectional controls stay (the web isolates them on display).
 */
const DISALLOWED_CONTROL = /[\u0000-\u0008\u000b-\u001f]/;

function normalisedText(value: string): string {
  return value.replace(/\r\n?/g, "\n").trim();
}

export type ParsedContestText = { ok: true; text: string } | { ok: false; reason: "empty" | "control" | "too-long" };

/**
 * A required plain text (a reason, an answer, a reply): 1 to `max` characters after CR and CRLF become LF and the text
 * is trimmed, with no C0 control but tab and LF. Each refusal is 400.
 */
export function parseContestText(value: unknown, max: number): ParsedContestText {
  if (typeof value !== "string") return { ok: false, reason: "empty" };
  const text = normalisedText(value);
  if (text.length === 0) return { ok: false, reason: "empty" };
  if (DISALLOWED_CONTROL.test(text)) return { ok: false, reason: "control" };
  if (text.length > max) return { ok: false, reason: "too-long" };
  return { ok: true, text };
}

export type ParsedOptionalContestText = { ok: true; text: string | null } | { ok: false; reason: "too-long" | "control" | "not-text" };

/**
 * An optional plain text (the send-back message): absent, null or blank is null; else at most `max` after the same
 * normalising, with no C0 control but tab and LF.
 */
export function parseOptionalContestText(value: unknown, max: number): ParsedOptionalContestText {
  if (value === undefined || value === null) return { ok: true, text: null };
  if (typeof value !== "string") return { ok: false, reason: "not-text" };
  const text = normalisedText(value);
  if (text.length === 0) return { ok: true, text: null };
  if (DISALLOWED_CONTROL.test(text)) return { ok: false, reason: "control" };
  if (text.length > max) return { ok: false, reason: "too-long" };
  return { ok: true, text };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The acts
 * ------------------------------------------------------------------------------------------------------------------- */

/** Who the caller is, as the service resolved it against the IdamBox User. */
export type ContestViewer = Readonly<{
  /** The automation identity (the policy refuses it every contest operation, reads included). */
  isServiceIdentity: boolean;
  /** May read the assessment now: a current participant or a human Security Analyst who may read it. */
  mayRead: boolean;
  /** A current participant (Phase 17 D-22 with 17.1 D-18), in any part. */
  isParticipant: boolean;
}>;

/* Steps 1 and 2 of every act. */
function readable(viewer: Readonly<{ isServiceIdentity: boolean; mayRead: boolean }>): ContestDecision | null {
  if (viewer.isServiceIdentity) return refuse(403, null);
  if (!viewer.mayRead) return refuse(404, null);
  return null;
}

/* The compare-and-set every act on a point carries: the last entry sequence the caller saw (0 for none). */
function sequenceChanged(expectedSequence: number, lastSequence: number): boolean {
  return expectedSequence !== lastSequence;
}

/** A target's own refusal, computed by the service from parseContestTarget and cutContestSnapshot. */
export type ContestTargetCheck = Readonly<{ status: 400 | 404 }>;

/**
 * Raise (D-06): a current participant, in any part, while an acceptance round is open and on the round the caller saw.
 * The state checks run in this order after mutability: the round, the target (`targetRefusal`), the follow-up point
 * (`followsUpMissing`: an unknown point of the assessment is 404), then the caps.
 */
export function raiseDecision(facts: Readonly<{
  viewer: ContestViewer;
  openRoundNumber: number | null;
  roundNumberSeen: number;
  released: boolean;
  targetRefusal?: ContestTargetCheck | null;
  followsUpMissing?: boolean;
  raisedByViewerThisRound: number;
  raisedThisRound: number;
}>): ContestDecision {
  const unreadable = readable(facts.viewer);
  if (unreadable) return unreadable;
  if (!facts.viewer.isParticipant) return refuse(403, "NOT_A_PARTICIPANT");
  if (facts.released) return refuse(409, "ASSESSMENT_NOT_MUTABLE");
  if (facts.openRoundNumber === null) return refuse(409, "ACCEPTANCE_ROUND_NOT_OPEN");
  if (facts.roundNumberSeen !== facts.openRoundNumber) return refuse(409, "ACCEPTANCE_ROUND_CHANGED");
  if (facts.targetRefusal) return refuse(facts.targetRefusal.status, null);
  if (facts.followsUpMissing === true) return refuse(404, null);
  if (facts.raisedByViewerThisRound >= CONTEST_POINTS_PER_PERSON_PER_ROUND) return limit("per-person");
  if (facts.raisedThisRound >= CONTEST_POINTS_PER_ROUND) return limit("per-round");
  return ALLOWED;
}

/**
 * Reply (D-07): participants, and human Security Analysts who may read the assessment, while the point is open or
 * answered and the assessment unreleased, whether or not a round is open; at most 100 replies per point.
 */
export function replyDecision(facts: Readonly<{
  viewer: ContestViewer & Readonly<{ isHumanAnalyst: boolean }>;
  released: boolean;
  status: ContestPointStatus;
  expectedSequence: number;
  lastSequence: number;
  replyCount: number;
}>): ContestDecision {
  const unreadable = readable(facts.viewer);
  if (unreadable) return unreadable;
  if (!facts.viewer.isParticipant && !facts.viewer.isHumanAnalyst) return refuse(403, "NOT_A_PARTICIPANT");
  if (facts.released) return refuse(409, "ASSESSMENT_NOT_MUTABLE");
  if (isClosedContestPointStatus(facts.status)) return refuse(409, "CONTEST_POINT_CLOSED");
  if (sequenceChanged(facts.expectedSequence, facts.lastSequence)) return refuse(409, "CONTEST_POINT_CHANGED");
  if (facts.replyCount >= CONTEST_REPLIES_PER_POINT) return limit("replies");
  return ALLOWED;
}

/**
 * Answer (D-08): any human Security Analyst who may act on the assessment as one; never the request's requestor
 * (403 OWN_REQUEST, a participation refusal, so before mutability) and never a named risk owner or executive approver
 * of the assessment (409, after mutability, as in 17.1's order; 17.2-01's confirmed decision 4). `changed` needs no
 * acceptance round open; `kept` may be given at any time before release. Answers are never capped (research
 * Pitfall 2), so a full thread never blocks resubmission, and an answer never withdraws "Mark reviewed".
 */
export function answerDecision(facts: Readonly<{
  viewer: Readonly<{
    isServiceIdentity: boolean;
    mayRead: boolean;
    isHumanAnalyst: boolean;
    isRequestorOfRequest: boolean;
    isRiskOwnerOnAssessment: boolean;
    isExecutiveApproverOnAssessment: boolean;
  }>;
  released: boolean;
  status: ContestPointStatus;
  outcome: "changed" | "kept";
  roundOpen: boolean;
  expectedSequence: number;
  lastSequence: number;
}>): ContestDecision {
  const { viewer } = facts;
  const unreadable = readable(viewer);
  if (unreadable) return unreadable;
  if (!viewer.isHumanAnalyst) return refuse(403, null);
  if (viewer.isRequestorOfRequest) return refuse(403, "OWN_REQUEST");
  if (facts.released) return refuse(409, "ASSESSMENT_NOT_MUTABLE");
  if (viewer.isRiskOwnerOnAssessment) return refuse(409, "ACTOR_IS_RISK_OWNER");
  if (viewer.isExecutiveApproverOnAssessment) return refuse(409, "ACTOR_IS_EXECUTIVE_APPROVER");
  if (isClosedContestPointStatus(facts.status)) return refuse(409, "CONTEST_POINT_CLOSED");
  if (sequenceChanged(facts.expectedSequence, facts.lastSequence)) return refuse(409, "CONTEST_POINT_CHANGED");
  if (facts.outcome === "changed" && facts.roundOpen) return refuse(409, "ACCEPTANCE_ROUND_OPEN");
  return ALLOWED;
}

/**
 * Resolve and withdraw (D-09): only the raiser, at any time before release, round open or not; resolve only from
 * `answered`, withdraw from `open` or `answered`. Neither is capped.
 */
export function closingActDecision(facts: Readonly<{
  act: "resolve" | "withdraw";
  viewer: ContestViewer & Readonly<{ isRaiser: boolean }>;
  released: boolean;
  status: ContestPointStatus;
  expectedSequence: number;
  lastSequence: number;
}>): ContestDecision {
  const unreadable = readable(facts.viewer);
  if (unreadable) return unreadable;
  if (!facts.viewer.isParticipant) return refuse(403, "NOT_A_PARTICIPANT");
  if (!facts.viewer.isRaiser) return refuse(403, "CONTEST_POINT_NOT_RAISER");
  if (facts.released) return refuse(409, "ASSESSMENT_NOT_MUTABLE");
  if (isClosedContestPointStatus(facts.status)) return refuse(409, "CONTEST_POINT_CLOSED");
  if (sequenceChanged(facts.expectedSequence, facts.lastSequence)) return refuse(409, "CONTEST_POINT_CHANGED");
  if (facts.act === "resolve" && facts.status !== "answered") return refuse(409, "CONTEST_POINT_NOT_ANSWERED");
  return ALLOWED;
}

/** An instant as the store or the clock gives it. */
export type ContestInstant = string | number | Date;

function epochOf(value: ContestInstant): number | null {
  const at = value instanceof Date ? value.getTime() : typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(at) ? at : null;
}

/* Inside the window on the server clock; an unreadable instant fails closed. */
function insideWindow(now: ContestInstant, at: ContestInstant): boolean {
  const nowAt = epochOf(now);
  const atAt = epochOf(at);
  return nowAt !== null && atAt !== null && nowAt - atAt <= CONTEST_UNDO_WINDOW_MS;
}

/** The point's last entry, as undo reads it. `viaUndo` marks the raise's Undo (a `withdrawn` entry, D-06). */
export type ContestLastEntry = Readonly<{ sequence: number; kind: ContestEntryKind; authorId: string; postedAt: ContestInstant; viaUndo: boolean }>;

/**
 * What the assessment's review and acceptance rounds have recorded, as undo reads it (R1; 17.2-PLAN-CHECK ruling 41;
 * docs/contract-gaps/phase-17.2-contest-points.md, the amendment of 2026-11-18). The service reads both under the
 * act's lock: the 17.1 review log's entries (null when the log does not parse, which fails closed) and every
 * acceptance round of the assessment, with its opening and, once recalled, returned or completed, its close.
 */
export type ContestMovedOnFacts = Readonly<{
  reviewLog: ReadonlyArray<Readonly<{ action: string; at: ContestInstant }>> | null;
  acceptanceRounds: ReadonlyArray<Readonly<{ openedAt: ContestInstant | null; closedAt: ContestInstant | null }>>;
}>;

/* The review-log entries that move the assessment's review on: reviewed, and peer approval asked for or given. */
const REVIEW_MOVED_ON_ACTIONS: ReadonlySet<string> = new Set(["reviewed", "peer-approval-requested", "peer-approval-given"]);

/*
 * Whether the review or a round moved on after `since`: a moving review-log entry, or an acceptance round's opening or
 * close, recorded after it. An unreadable log or instant fails closed (moved on).
 */
function movedOnSince(facts: ContestMovedOnFacts, since: ContestInstant): boolean {
  const from = epochOf(since);
  if (from === null || facts.reviewLog === null) return true;
  const after = (value: ContestInstant | null): boolean => {
    const at = value === null ? null : epochOf(value);
    return at === null || at > from;
  };
  return facts.reviewLog.some((entry) => REVIEW_MOVED_ON_ACTIONS.has(entry.action) && after(entry.at))
    || facts.acceptanceRounds.some((round) => after(round.openedAt) || (round.closedAt !== null && after(round.closedAt)));
}

/**
 * Undo (D-09; research §5), with the closing acts' participation refusals. An undo is accepted only when the caller
 * authored the point's last entry, that entry is `resolved` or `withdrawn` (an `undo` is never itself undoable, and nor
 * is the raise's Undo, a `withdrawn` entry with `viaUndo`), `expectedSequence` equals its sequence and it is inside the
 * window. The raise's Undo (`viaUndoRaise`: the withdraw operation with `viaUndo: true`, D-06) is accepted only from the
 * raiser, with no entries, `expectedSequence` 0 and inside the window after the raise. Either is also refused once the
 * review or a round moved on after the undone entry's `postedAt` (after `raisedAt` for the raise's Undo; R1,
 * `movedOn`), so an undo corrects a slip and never reopens a point the review or the next round was taken on.
 * Otherwise 409 UNDO_NOT_AVAILABLE, always after the readable, participation and mutability refusals.
 */
export function undoDecision(facts: Readonly<{
  now: ContestInstant;
  viewer: ContestViewer;
  released: boolean;
  lastEntry: ContestLastEntry | null;
  callerId: string;
  expectedSequence: number;
  movedOn: ContestMovedOnFacts;
  viaUndoRaise?: Readonly<{ raisedAt: ContestInstant; raisedById: string; entryCount: number }>;
}>): ContestDecision {
  const unreadable = readable(facts.viewer);
  if (unreadable) return unreadable;
  if (!facts.viewer.isParticipant) return refuse(403, "NOT_A_PARTICIPANT");
  if (facts.released) return refuse(409, "ASSESSMENT_NOT_MUTABLE");
  const raise = facts.viaUndoRaise;
  if (raise !== undefined) {
    const available = raise.entryCount === 0 && facts.lastEntry === null && facts.expectedSequence === 0
      && facts.callerId === raise.raisedById && insideWindow(facts.now, raise.raisedAt) && !movedOnSince(facts.movedOn, raise.raisedAt);
    return available ? ALLOWED : refuse(409, "UNDO_NOT_AVAILABLE");
  }
  const last = facts.lastEntry;
  const available = last !== null && last.authorId === facts.callerId && (last.kind === "resolved" || last.kind === "withdrawn")
    && last.viaUndo !== true && facts.expectedSequence === last.sequence && insideWindow(facts.now, last.postedAt)
    && !movedOnSince(facts.movedOn, last.postedAt);
  return available ? ALLOWED : refuse(409, "UNDO_NOT_AVAILABLE");
}

/**
 * Send back (D-11): a current risk owner or executive approver of the assessment (the Requestor only by owning or
 * approving a risk; an analyst named in either part sends back as one), while its acceptance round is open, on the
 * round the caller saw, with at least one open point the sender raised in that round (`ownOpenPointsInRound`, the
 * sender's own only).
 */
export function sendBackDecision(facts: Readonly<{
  viewer: ContestViewer & Readonly<{ isRiskOwnerOrApprover: boolean }>;
  released: boolean;
  openRoundNumber: number | null;
  roundNumberSeen: number;
  ownOpenPointsInRound: number;
}>): ContestDecision {
  const unreadable = readable(facts.viewer);
  if (unreadable) return unreadable;
  if (!facts.viewer.isParticipant) return refuse(403, "NOT_A_PARTICIPANT");
  if (!facts.viewer.isRiskOwnerOrApprover) return refuse(403, "SEND_BACK_NOT_PERMITTED");
  if (facts.released) return refuse(409, "ASSESSMENT_NOT_MUTABLE");
  if (facts.openRoundNumber === null) return refuse(409, "ACCEPTANCE_ROUND_NOT_OPEN");
  if (facts.roundNumberSeen !== facts.openRoundNumber) return refuse(409, "ACCEPTANCE_ROUND_CHANGED");
  if (facts.ownOpenPointsInRound <= 0) return refuse(409, "SEND_BACK_NEEDS_OPEN_POINT");
  return ALLOWED;
}
