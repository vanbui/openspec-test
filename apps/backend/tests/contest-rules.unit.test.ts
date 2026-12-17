import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  CONTEST_ANSWER_MAX_LENGTH,
  CONTEST_PARTS,
  CONTEST_POINTS_PAGE_DEFAULT,
  CONTEST_POINTS_PAGE_MAX,
  CONTEST_POINTS_PER_PERSON_PER_ROUND,
  CONTEST_POINTS_PER_ROUND,
  CONTEST_REASON_MAX_LENGTH,
  CONTEST_REPLIES_PER_POINT,
  CONTEST_REPLY_MAX_LENGTH,
  CONTEST_THREAD_PAGE_DEFAULT,
  CONTEST_THREAD_PAGE_MAX,
  CONTEST_UNDO_WINDOW_MS,
  SEND_BACK_MESSAGE_MAX_LENGTH,
  answerDecision,
  closingActDecision,
  parseContestText,
  parseOptionalContestText,
  raiseDecision,
  replyDecision,
  sendBackDecision,
  undoDecision,
  type ContestDecision,
} from "../src/csrm/contest-rules";

/*
 * Phase 17.2 (D-05 to D-09, D-11, D-19, D-21; 17.2-PLAN-CHECK ruling 17; docs/contract-gaps/phase-17.2-contest-points.md
 * "Raising, Replies, Answers, Resolving and Withdrawing", "Sending Back and Readiness" and "Operations, Functions,
 * Reasons and Bounds"): every act's permission and refusal as one pure predicate, in one order: the service identity's
 * 403, the unreadable caller's 404, the act's participation refusals, and only then mutability and the state checks.
 */

const ALLOWED: ContestDecision = { allowed: true };

function refused(status: number, reason: string | null, details?: Record<string, unknown>): ContestDecision {
  return details === undefined
    ? { allowed: false, status, reason } as ContestDecision
    : { allowed: false, status, reason, details } as ContestDecision;
}

const PARTICIPANT = { isServiceIdentity: false, mayRead: true, isParticipant: true };
const ANALYST_NO_PART = { isServiceIdentity: false, mayRead: true, isParticipant: false };
const SERVICE = { isServiceIdentity: true, mayRead: true, isParticipant: false };
const STRANGER = { isServiceIdentity: false, mayRead: false, isParticipant: false };

test("the bounds and the undo window are pinned", () => {
  assert.equal(CONTEST_REASON_MAX_LENGTH, 2_000);
  assert.equal(CONTEST_ANSWER_MAX_LENGTH, 2_000);
  assert.equal(CONTEST_REPLY_MAX_LENGTH, 5_000);
  assert.equal(SEND_BACK_MESSAGE_MAX_LENGTH, 2_000);
  assert.equal(CONTEST_POINTS_PER_PERSON_PER_ROUND, 20);
  assert.equal(CONTEST_POINTS_PER_ROUND, 100);
  assert.equal(CONTEST_REPLIES_PER_POINT, 100);
  assert.equal(CONTEST_POINTS_PAGE_DEFAULT, 25);
  assert.equal(CONTEST_POINTS_PAGE_MAX, 100);
  assert.equal(CONTEST_THREAD_PAGE_DEFAULT, 20);
  assert.equal(CONTEST_THREAD_PAGE_MAX, 50);
  assert.equal(CONTEST_UNDO_WINDOW_MS, 120_000);
  assert.deepEqual([...CONTEST_PARTS], ["requestor", "risk-owner", "executive-approver", "security-analyst"]);
});

test("parseContestText trims and bounds the text", () => {
  assert.deepEqual(parseContestText("  The owner is wrong.  ", CONTEST_REASON_MAX_LENGTH), { ok: true, text: "The owner is wrong." });
  assert.deepEqual(parseContestText("   ", CONTEST_REASON_MAX_LENGTH), { ok: false, reason: "empty" });
  assert.deepEqual(parseContestText(undefined, CONTEST_REASON_MAX_LENGTH), { ok: false, reason: "empty" });
  assert.deepEqual(parseContestText(42, CONTEST_REASON_MAX_LENGTH), { ok: false, reason: "empty" });
  assert.deepEqual(parseContestText("x".repeat(2_000), CONTEST_REASON_MAX_LENGTH), { ok: true, text: "x".repeat(2_000) });
  assert.deepEqual(parseContestText("x".repeat(2_001), CONTEST_REASON_MAX_LENGTH), { ok: false, reason: "too-long" });
  assert.deepEqual(parseContestText(` ${"x".repeat(2_000)} `, CONTEST_ANSWER_MAX_LENGTH), { ok: true, text: "x".repeat(2_000) });
  assert.deepEqual(parseContestText("y".repeat(5_000), CONTEST_REPLY_MAX_LENGTH), { ok: true, text: "y".repeat(5_000) });
  assert.deepEqual(parseContestText("y".repeat(5_001), CONTEST_REPLY_MAX_LENGTH), { ok: false, reason: "too-long" });
});

/*
 * R2 (BC-02; 17.2-PLAN-CHECK ruling 41; the record's amendment of 2026-11-18): contest text follows Phase 13's note
 * rule (parseNoteBody): CR and CRLF become LF, then trim, then any C0 control other than tab and LF is refused; the
 * length bound applies after normalising. Bidirectional controls stay (the web isolates them).
 */
test("parseContestText (R2): NUL, BEL, ESC and the other C0 controls are refused, tab and LF are kept, CR and CRLF become LF before the bound", () => {
  for (const [label, control] of [["NUL", "\u0000"], ["BEL", "\u0007"], ["ESC", "\u001b"], ["BS", "\u0008"], ["US", "\u001f"], ["FS", "\u001c"]] as const) {
    assert.deepEqual(parseContestText(`a${control}b`, CONTEST_REASON_MAX_LENGTH), { ok: false, reason: "control" }, `REASON_${label}`);
    assert.deepEqual(parseContestText(`a${control}b`, CONTEST_REPLY_MAX_LENGTH), { ok: false, reason: "control" }, `REPLY_${label}`);
    assert.deepEqual(parseContestText(`a${control}b`, CONTEST_ANSWER_MAX_LENGTH), { ok: false, reason: "control" }, `ANSWER_${label}`);
  }
  assert.deepEqual(parseContestText("a\u0000", CONTEST_REASON_MAX_LENGTH), { ok: false, reason: "control" }, "TRAILING_NUL");
  assert.deepEqual(parseContestText("a\tb", CONTEST_REASON_MAX_LENGTH), { ok: true, text: "a\tb" }, "TAB_KEPT");
  assert.deepEqual(parseContestText("a\nb", CONTEST_REASON_MAX_LENGTH), { ok: true, text: "a\nb" }, "LF_KEPT");
  assert.deepEqual(parseContestText("a\r\nb", CONTEST_REASON_MAX_LENGTH), { ok: true, text: "a\nb" }, "CRLF_TO_LF");
  assert.deepEqual(parseContestText("a\rb\r\n", CONTEST_REASON_MAX_LENGTH), { ok: true, text: "a\nb" }, "CR_TO_LF_THEN_TRIM");
  assert.deepEqual(parseContestText("a‮b⁦c⁩", CONTEST_REASON_MAX_LENGTH), { ok: true, text: "a‮b⁦c⁩" }, "BIDI_KEPT");
  // The bound applies after normalising: 1,000 CRLF pairs between two letters are 1,002 characters, not 2,002.
  assert.deepEqual(parseContestText(`a${"\r\n".repeat(1_000)}b`, CONTEST_REASON_MAX_LENGTH), { ok: true, text: `a${"\n".repeat(1_000)}b` }, "BOUND_AFTER_NORMALISING");
  assert.deepEqual(parseContestText(`${"x".repeat(1_999)}\r\ny`, CONTEST_REASON_MAX_LENGTH), { ok: false, reason: "too-long" }, "TOO_LONG_AFTER_NORMALISING");
});

test("parseOptionalContestText (R2): the send-back message refuses the same C0 controls and normalises CR and CRLF to LF", () => {
  for (const control of ["\u0000", "\u0007", "\u001b"]) {
    assert.deepEqual(parseOptionalContestText(`Please rework${control}`, SEND_BACK_MESSAGE_MAX_LENGTH), { ok: false, reason: "control" }, `MESSAGE_${control.charCodeAt(0)}`);
  }
  assert.deepEqual(parseOptionalContestText("Please\r\nrework\tR-002.", SEND_BACK_MESSAGE_MAX_LENGTH), { ok: true, text: "Please\nrework\tR-002." }, "MESSAGE_NORMALISED");
  assert.deepEqual(parseOptionalContestText(" \r\n ", SEND_BACK_MESSAGE_MAX_LENGTH), { ok: true, text: null }, "MESSAGE_BLANK");
});

test("parseOptionalContestText reads the send-back message: absent, null or blank is null", () => {
  assert.deepEqual(parseOptionalContestText(undefined, SEND_BACK_MESSAGE_MAX_LENGTH), { ok: true, text: null });
  assert.deepEqual(parseOptionalContestText(null, SEND_BACK_MESSAGE_MAX_LENGTH), { ok: true, text: null });
  assert.deepEqual(parseOptionalContestText("  ", SEND_BACK_MESSAGE_MAX_LENGTH), { ok: true, text: null });
  assert.deepEqual(parseOptionalContestText(" Please rework R-002. ", SEND_BACK_MESSAGE_MAX_LENGTH), { ok: true, text: "Please rework R-002." });
  assert.deepEqual(parseOptionalContestText("m".repeat(2_001), SEND_BACK_MESSAGE_MAX_LENGTH), { ok: false, reason: "too-long" });
  assert.deepEqual(parseOptionalContestText(7, SEND_BACK_MESSAGE_MAX_LENGTH), { ok: false, reason: "not-text" });
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Raise
 * ------------------------------------------------------------------------------------------------------------------- */

function raise(overrides: Partial<Parameters<typeof raiseDecision>[0]> = {}): ContestDecision {
  return raiseDecision({
    viewer: PARTICIPANT,
    openRoundNumber: 2,
    roundNumberSeen: 2,
    released: false,
    raisedByViewerThisRound: 0,
    raisedThisRound: 0,
    ...overrides,
  });
}

test("raise: the service identity 403, an unreadable caller 404", () => {
  assert.deepEqual(raise({ viewer: SERVICE }), refused(403, null));
  assert.deepEqual(raise({ viewer: STRANGER }), refused(404, null));
  // A former participant no longer reads the assessment (D-09; G-12).
  assert.deepEqual(raise({ viewer: STRANGER, released: true, openRoundNumber: null }), refused(404, null));
});

test("raise: participation before mutability (ruling 17)", () => {
  assert.deepEqual(raise({ viewer: ANALYST_NO_PART }), refused(403, "NOT_A_PARTICIPANT"));
  assert.deepEqual(raise({ viewer: ANALYST_NO_PART, released: true, openRoundNumber: null }), refused(403, "NOT_A_PARTICIPANT"));
  assert.deepEqual(raise({ released: true, openRoundNumber: null }), refused(409, "ASSESSMENT_NOT_MUTABLE"));
});

test("raise: the round, then the target, then the follow-up, then the caps", () => {
  assert.deepEqual(raise({ openRoundNumber: null }), refused(409, "ACCEPTANCE_ROUND_NOT_OPEN"));
  assert.deepEqual(raise({ roundNumberSeen: 1 }), refused(409, "ACCEPTANCE_ROUND_CHANGED"));
  assert.deepEqual(raise({ roundNumberSeen: 1, targetRefusal: { status: 404 } }), refused(409, "ACCEPTANCE_ROUND_CHANGED"));
  assert.deepEqual(raise({ targetRefusal: { status: 404 }, followsUpMissing: true }), refused(404, null));
  assert.deepEqual(raise({ targetRefusal: { status: 400 } }), refused(400, null));
  assert.deepEqual(raise({ followsUpMissing: true, raisedByViewerThisRound: 20 }), refused(404, null));
  assert.deepEqual(raise({ raisedByViewerThisRound: 20, raisedThisRound: 40 }), refused(409, "CONTEST_POINT_LIMIT", { limit: "per-person" }));
  assert.deepEqual(raise({ raisedByViewerThisRound: 19, raisedThisRound: 100 }), refused(409, "CONTEST_POINT_LIMIT", { limit: "per-round" }));
  assert.deepEqual(raise({ raisedByViewerThisRound: 19, raisedThisRound: 99 }), ALLOWED);
});

test("raise: the Requestor who owns no risk, in an open round, may raise; so may an analyst who is a participant", () => {
  assert.deepEqual(raise({ viewer: PARTICIPANT, targetRefusal: null, followsUpMissing: false }), ALLOWED);
  assert.deepEqual(raise(), ALLOWED);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Reply
 * ------------------------------------------------------------------------------------------------------------------- */

function reply(overrides: Partial<Parameters<typeof replyDecision>[0]> = {}): ContestDecision {
  return replyDecision({
    viewer: { ...PARTICIPANT, isHumanAnalyst: false },
    released: false,
    status: "open",
    expectedSequence: 3,
    lastSequence: 3,
    replyCount: 2,
    ...overrides,
  });
}

test("reply: the service identity 403, an unreadable caller 404", () => {
  assert.deepEqual(reply({ viewer: { ...SERVICE, isHumanAnalyst: false } }), refused(403, null));
  assert.deepEqual(reply({ viewer: { ...STRANGER, isHumanAnalyst: false } }), refused(404, null));
});

test("reply: participation before mutability (ruling 17)", () => {
  const neither = { ...ANALYST_NO_PART, isHumanAnalyst: false };
  assert.deepEqual(reply({ viewer: neither }), refused(403, "NOT_A_PARTICIPANT"));
  assert.deepEqual(reply({ viewer: neither, released: true }), refused(403, "NOT_A_PARTICIPANT"));
  assert.deepEqual(reply({ released: true }), refused(409, "ASSESSMENT_NOT_MUTABLE"));
  // A human analyst who takes no part may reply, so after release they learn it is read-only.
  const analyst = { ...ANALYST_NO_PART, isHumanAnalyst: true };
  assert.deepEqual(reply({ viewer: analyst, released: true }), refused(409, "ASSESSMENT_NOT_MUTABLE"));
  assert.deepEqual(reply({ viewer: analyst }), ALLOWED);
});

test("reply: a closed point, a stale sequence and the hundred-and-first reply are refused; no round need be open", () => {
  assert.deepEqual(reply({ status: "resolved" }), refused(409, "CONTEST_POINT_CLOSED"));
  assert.deepEqual(reply({ status: "withdrawn" }), refused(409, "CONTEST_POINT_CLOSED"));
  assert.deepEqual(reply({ expectedSequence: 2 }), refused(409, "CONTEST_POINT_CHANGED"));
  assert.deepEqual(reply({ replyCount: 100 }), refused(409, "CONTEST_POINT_LIMIT", { limit: "replies" }));
  assert.deepEqual(reply({ replyCount: 99 }), ALLOWED);
  assert.deepEqual(reply({ status: "answered" }), ALLOWED);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Answer
 * ------------------------------------------------------------------------------------------------------------------- */

const HUMAN_ANALYST = {
  isServiceIdentity: false,
  mayRead: true,
  isHumanAnalyst: true,
  isRequestorOfRequest: false,
  isRiskOwnerOnAssessment: false,
  isExecutiveApproverOnAssessment: false,
};

function answer(overrides: Partial<Parameters<typeof answerDecision>[0]> = {}): ContestDecision {
  return answerDecision({
    viewer: HUMAN_ANALYST,
    released: false,
    status: "open",
    outcome: "kept",
    roundOpen: false,
    expectedSequence: 0,
    lastSequence: 0,
    ...overrides,
  });
}

test("answer: the service identity 403, an unreadable caller 404, a participant 403 (no grant)", () => {
  assert.deepEqual(answer({ viewer: { ...HUMAN_ANALYST, isServiceIdentity: true, isHumanAnalyst: false } }), refused(403, null));
  assert.deepEqual(answer({ viewer: { ...HUMAN_ANALYST, mayRead: false } }), refused(404, null));
  assert.deepEqual(answer({ viewer: { ...HUMAN_ANALYST, isHumanAnalyst: false } }), refused(403, null));
});

test("answer: OWN_REQUEST before mutability, ACTOR_IS_* after it (17.2-01 confirmed decision 4)", () => {
  assert.deepEqual(answer({ viewer: { ...HUMAN_ANALYST, isRequestorOfRequest: true } }), refused(403, "OWN_REQUEST"));
  assert.deepEqual(answer({ viewer: { ...HUMAN_ANALYST, isRequestorOfRequest: true }, released: true }), refused(403, "OWN_REQUEST"));
  assert.deepEqual(answer({ released: true }), refused(409, "ASSESSMENT_NOT_MUTABLE"));
  assert.deepEqual(answer({ viewer: { ...HUMAN_ANALYST, isRiskOwnerOnAssessment: true }, released: true }), refused(409, "ASSESSMENT_NOT_MUTABLE"));
  assert.deepEqual(answer({ viewer: { ...HUMAN_ANALYST, isRiskOwnerOnAssessment: true } }), refused(409, "ACTOR_IS_RISK_OWNER"));
  assert.deepEqual(answer({ viewer: { ...HUMAN_ANALYST, isExecutiveApproverOnAssessment: true } }), refused(409, "ACTOR_IS_EXECUTIVE_APPROVER"));
});

test("answer: closed, stale and changed-with-a-round-open are refused; kept with a round open, again, and past 100 replies are allowed", () => {
  assert.deepEqual(answer({ status: "resolved" }), refused(409, "CONTEST_POINT_CLOSED"));
  assert.deepEqual(answer({ status: "withdrawn" }), refused(409, "CONTEST_POINT_CLOSED"));
  assert.deepEqual(answer({ expectedSequence: 1, lastSequence: 2 }), refused(409, "CONTEST_POINT_CHANGED"));
  assert.deepEqual(answer({ outcome: "changed", roundOpen: true }), refused(409, "ACCEPTANCE_ROUND_OPEN"));
  assert.deepEqual(answer({ outcome: "changed", roundOpen: false }), ALLOWED);
  assert.deepEqual(answer({ outcome: "kept", roundOpen: true }), ALLOWED);
  assert.deepEqual(answer({ status: "answered", expectedSequence: 4, lastSequence: 4 }), ALLOWED);
  // Answers are never capped (research Pitfall 2): the facts carry no reply count at all.
  assert.deepEqual(answer({ expectedSequence: 100, lastSequence: 100 }), ALLOWED);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Resolve and withdraw
 * ------------------------------------------------------------------------------------------------------------------- */

function closing(overrides: Partial<Parameters<typeof closingActDecision>[0]> = {}): ContestDecision {
  return closingActDecision({
    act: "resolve",
    viewer: { ...PARTICIPANT, isRaiser: true },
    released: false,
    status: "answered",
    expectedSequence: 1,
    lastSequence: 1,
    ...overrides,
  });
}

test("resolve and withdraw: 403, 404, then NOT_A_PARTICIPANT and CONTEST_POINT_NOT_RAISER before mutability", () => {
  assert.deepEqual(closing({ viewer: { ...SERVICE, isRaiser: false } }), refused(403, null));
  assert.deepEqual(closing({ viewer: { ...STRANGER, isRaiser: true } }), refused(404, null));
  assert.deepEqual(closing({ viewer: { ...ANALYST_NO_PART, isRaiser: false } }), refused(403, "NOT_A_PARTICIPANT"));
  assert.deepEqual(closing({ viewer: { ...ANALYST_NO_PART, isRaiser: false }, released: true }), refused(403, "NOT_A_PARTICIPANT"));
  assert.deepEqual(closing({ viewer: { ...PARTICIPANT, isRaiser: false } }), refused(403, "CONTEST_POINT_NOT_RAISER"));
  assert.deepEqual(closing({ viewer: { ...PARTICIPANT, isRaiser: false }, released: true }), refused(403, "CONTEST_POINT_NOT_RAISER"));
  assert.deepEqual(closing({ released: true }), refused(409, "ASSESSMENT_NOT_MUTABLE"));
});

test("resolve only from answered; withdraw from open or answered; nothing on a closed point", () => {
  assert.deepEqual(closing({ status: "open" }), refused(409, "CONTEST_POINT_NOT_ANSWERED"));
  assert.deepEqual(closing(), ALLOWED);
  assert.deepEqual(closing({ act: "withdraw", status: "answered" }), ALLOWED);
  assert.deepEqual(closing({ act: "withdraw", status: "open", expectedSequence: 0, lastSequence: 0 }), ALLOWED);
  assert.deepEqual(closing({ act: "withdraw", status: "withdrawn" }), refused(409, "CONTEST_POINT_CLOSED"));
  assert.deepEqual(closing({ act: "resolve", status: "resolved" }), refused(409, "CONTEST_POINT_CLOSED"));
  assert.deepEqual(closing({ act: "withdraw", expectedSequence: 0 }), refused(409, "CONTEST_POINT_CHANGED"));
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Undo (clock injected)
 * ------------------------------------------------------------------------------------------------------------------- */

const POSTED_AT = "2026-11-16T10:00:00.000Z";
const AT = Date.parse(POSTED_AT);

/* Nothing recorded in the review log or the acceptance rounds after the undone entry (R1's facts, the amendment of 2026-11-18). */
const NOTHING_MOVED_ON = { reviewLog: [], acceptanceRounds: [{ openedAt: "2026-11-16T09:00:00.000Z", closedAt: null }] };

/* The undo facts with `overrides`; loosely typed, so a case can name any input the rule reads. */
function undo(overrides: Readonly<Record<string, unknown>> = {}): ContestDecision {
  return undoDecision({
    now: AT + 60_000,
    viewer: PARTICIPANT,
    released: false,
    lastEntry: { sequence: 2, kind: "resolved", authorId: "user-riley", postedAt: POSTED_AT, viaUndo: false },
    callerId: "user-riley",
    expectedSequence: 2,
    movedOn: NOTHING_MOVED_ON,
    ...overrides,
  } as Parameters<typeof undoDecision>[0]);
}

test("undo: 403, 404 and NOT_A_PARTICIPANT before mutability", () => {
  assert.deepEqual(undo({ viewer: SERVICE }), refused(403, null));
  assert.deepEqual(undo({ viewer: STRANGER }), refused(404, null));
  assert.deepEqual(undo({ viewer: ANALYST_NO_PART }), refused(403, "NOT_A_PARTICIPANT"));
  assert.deepEqual(undo({ viewer: ANALYST_NO_PART, released: true }), refused(403, "NOT_A_PARTICIPANT"));
  assert.deepEqual(undo({ released: true }), refused(409, "ASSESSMENT_NOT_MUTABLE"));
});

test("undo: the raiser's resolution inside the window only, by its author, of the last entry only", () => {
  assert.deepEqual(undo({ now: AT + 119_000 }), ALLOWED);
  assert.deepEqual(undo({ now: AT + 120_000 }), ALLOWED);
  // TS-11: one millisecond past the window is refused, so a window rounded to whole seconds fails here.
  assert.deepEqual(undo({ now: AT + 120_001 }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ now: AT + 121_000 }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ now: new Date(AT + 30_000) }), ALLOWED);
  assert.deepEqual(undo({ callerId: "user-morgan" }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ lastEntry: { sequence: 3, kind: "undo", authorId: "user-riley", postedAt: POSTED_AT }, expectedSequence: 3 }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ lastEntry: { sequence: 2, kind: "answer", authorId: "user-riley", postedAt: POSTED_AT } }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ lastEntry: { sequence: 2, kind: "reply", authorId: "user-riley", postedAt: POSTED_AT } }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ expectedSequence: 1 }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ lastEntry: null, expectedSequence: 0 }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ lastEntry: { sequence: 2, kind: "withdrawn", authorId: "user-riley", postedAt: POSTED_AT } }), ALLOWED);
  assert.deepEqual(undo({ lastEntry: { sequence: 2, kind: "withdrawn", authorId: "user-riley", postedAt: "not a time" } }), refused(409, "UNDO_NOT_AVAILABLE"));
});

test("undo of the raise: the raiser, no entries, expectedSequence 0, inside the window after raisedAt", () => {
  const viaUndoRaise = { raisedAt: POSTED_AT, raisedById: "user-riley", entryCount: 0 };
  assert.deepEqual(undo({ now: AT + 30_000, lastEntry: null, expectedSequence: 0, viaUndoRaise }), ALLOWED);
  assert.deepEqual(undo({ now: AT + 120_000, lastEntry: null, expectedSequence: 0, viaUndoRaise }), ALLOWED);
  assert.deepEqual(undo({ now: AT + 120_001, lastEntry: null, expectedSequence: 0, viaUndoRaise }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ now: AT + 121_000, lastEntry: null, expectedSequence: 0, viaUndoRaise }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({
    now: AT + 30_000,
    lastEntry: { sequence: 1, kind: "answer", authorId: "user-ana", postedAt: POSTED_AT },
    expectedSequence: 0,
    viaUndoRaise: { ...viaUndoRaise, entryCount: 1 },
  }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ now: AT + 30_000, lastEntry: null, expectedSequence: 1, viaUndoRaise }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ now: AT + 30_000, lastEntry: null, expectedSequence: 0, callerId: "user-morgan", viaUndoRaise }), refused(409, "UNDO_NOT_AVAILABLE"));
  assert.deepEqual(undo({ now: AT + 30_000, lastEntry: null, expectedSequence: 0, viaUndoRaise, released: true }), refused(409, "ASSESSMENT_NOT_MUTABLE"));
});

/*
 * R1 (BC-01, BR-03, BC-06; 17.2-PLAN-CHECK ruling 41; the record's amendment of 2026-11-18): once the assessment's review
 * or round has moved on after the undone entry, the undo would reopen a point rather than correct a slip.
 */
const BEFORE = "2026-11-16T09:59:00.000Z";
const AFTER = "2026-11-16T10:00:30.000Z";
const WITHDRAWN_BY_RILEY = { sequence: 2, kind: "withdrawn", authorId: "user-riley", postedAt: POSTED_AT, viaUndo: false };

test("undo (R1): refused UNDO_NOT_AVAILABLE once the review log records reviewed, peer approval asked for or peer approval given after the undone entry", () => {
  const withLog = (action: string, at: string) => ({ ...NOTHING_MOVED_ON, reviewLog: [{ action, at }] });
  for (const action of ["reviewed", "peer-approval-requested", "peer-approval-given"]) {
    assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: withLog(action, AFTER) }), refused(409, "UNDO_NOT_AVAILABLE"), `AFTER_${action}`);
    assert.deepEqual(undo({ movedOn: withLog(action, AFTER) }), refused(409, "UNDO_NOT_AVAILABLE"), `RESOLUTION_AFTER_${action}`);
    assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: withLog(action, BEFORE) }), ALLOWED, `BEFORE_${action}`);
  }
  // A withdrawal of the review or its undo is not the review moving on.
  for (const action of ["withdrawn", "undone"]) {
    assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: withLog(action, AFTER) }), ALLOWED, `NOT_MOVED_ON_BY_${action}`);
  }
  // An unreadable review log fails closed.
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: { ...NOTHING_MOVED_ON, reviewLog: null } }), refused(409, "UNDO_NOT_AVAILABLE"), "UNREADABLE_LOG");
});

test("undo (R1): refused UNDO_NOT_AVAILABLE once an acceptance round opened or closed (recalled, returned, completed) after the undone entry", () => {
  const rounds = (...acceptanceRounds: Array<{ openedAt: string | null; closedAt: string | null }>) => ({ reviewLog: [], acceptanceRounds });
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: rounds({ openedAt: BEFORE, closedAt: AFTER }) }), refused(409, "UNDO_NOT_AVAILABLE"), "CLOSED_AFTER");
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: rounds({ openedAt: "2026-11-16T08:00:00.000Z", closedAt: BEFORE }, { openedAt: AFTER, closedAt: null }) }), refused(409, "UNDO_NOT_AVAILABLE"), "OPENED_AFTER");
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: rounds({ openedAt: "2026-11-16T08:00:00.000Z", closedAt: BEFORE }) }), ALLOWED, "CLOSED_BEFORE");
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: rounds({ openedAt: BEFORE, closedAt: null }) }), ALLOWED, "OPEN_SINCE_BEFORE");
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: rounds() }), ALLOWED, "NO_ROUND");
  // An unreadable instant fails closed.
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: rounds({ openedAt: null, closedAt: null }) }), refused(409, "UNDO_NOT_AVAILABLE"), "UNREADABLE_OPENING");
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: rounds({ openedAt: BEFORE, closedAt: "not a time" }) }), refused(409, "UNDO_NOT_AVAILABLE"), "UNREADABLE_CLOSE");
});

test("undo (R1): the raise's Undo is refused once the review or a round moved on after raisedAt; participation and mutability still come first", () => {
  const viaUndoRaise = { raisedAt: POSTED_AT, raisedById: "user-riley", entryCount: 0 };
  const raise = { now: AT + 30_000, lastEntry: null, expectedSequence: 0, viaUndoRaise };
  assert.deepEqual(undo({ ...raise, movedOn: { ...NOTHING_MOVED_ON, reviewLog: [{ action: "reviewed", at: AFTER }] } }), refused(409, "UNDO_NOT_AVAILABLE"), "RAISE_UNDO_AFTER_REVIEW");
  assert.deepEqual(undo({ ...raise, movedOn: { reviewLog: [], acceptanceRounds: [{ openedAt: BEFORE, closedAt: AFTER }] } }), refused(409, "UNDO_NOT_AVAILABLE"), "RAISE_UNDO_AFTER_RECALL");
  assert.deepEqual(undo({ ...raise, movedOn: { ...NOTHING_MOVED_ON, reviewLog: [{ action: "reviewed", at: BEFORE }] } }), ALLOWED, "RAISE_UNDO_AFTER_AN_EARLIER_REVIEW");
  const movedOn = { reviewLog: [{ action: "reviewed", at: AFTER }], acceptanceRounds: [{ openedAt: BEFORE, closedAt: AFTER }] };
  assert.deepEqual(undo({ viewer: STRANGER, movedOn }), refused(404, null), "READABLE_FIRST");
  assert.deepEqual(undo({ viewer: ANALYST_NO_PART, movedOn }), refused(403, "NOT_A_PARTICIPANT"), "PARTICIPATION_SECOND");
  assert.deepEqual(undo({ released: true, movedOn }), refused(409, "ASSESSMENT_NOT_MUTABLE"), "MUTABILITY_THIRD");
});

/*
 * R1's word "after" (the validation audit of 2026-11-18; B1's executor decision 1): an entry or a round instant equal to the
 * undone entry's postedAt is not after it, so it leaves the undo open; one millisecond later closes it.
 */
test("undo (R1): an instant equal to the undone entry's leaves the undo open, one millisecond later closes it", () => {
  const ONE_MS_LATER = "2026-11-16T10:00:00.001Z";
  for (const action of ["reviewed", "peer-approval-requested", "peer-approval-given"]) {
    assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: { ...NOTHING_MOVED_ON, reviewLog: [{ action, at: POSTED_AT }] } }), ALLOWED, `SAME_INSTANT_${action}`);
    assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: { ...NOTHING_MOVED_ON, reviewLog: [{ action, at: ONE_MS_LATER }] } }), refused(409, "UNDO_NOT_AVAILABLE"), `ONE_MS_LATER_${action}`);
  }
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: { reviewLog: [], acceptanceRounds: [{ openedAt: BEFORE, closedAt: POSTED_AT }] } }), ALLOWED, "SAME_INSTANT_CLOSE");
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: { reviewLog: [], acceptanceRounds: [{ openedAt: POSTED_AT, closedAt: null }] } }), ALLOWED, "SAME_INSTANT_OPENING");
  assert.deepEqual(undo({ lastEntry: WITHDRAWN_BY_RILEY, movedOn: { reviewLog: [], acceptanceRounds: [{ openedAt: BEFORE, closedAt: ONE_MS_LATER }] } }), refused(409, "UNDO_NOT_AVAILABLE"), "ONE_MS_LATER_CLOSE");
});

test("undo (R1, BC-06): an undo of the raise's Undo is always refused UNDO_NOT_AVAILABLE, inside the window and with nothing moved on", () => {
  const raiseUndone = { sequence: 1, kind: "withdrawn", authorId: "user-riley", postedAt: POSTED_AT, viaUndo: true };
  assert.deepEqual(undo({ now: AT + 1_000, lastEntry: raiseUndone, expectedSequence: 1 }), refused(409, "UNDO_NOT_AVAILABLE"), "UNDO_OF_THE_RAISE_UNDO");
  // A withdrawal that is not the raise's Undo stays undoable.
  assert.deepEqual(undo({ now: AT + 1_000, lastEntry: { ...raiseUndone, viaUndo: false }, expectedSequence: 1 }), ALLOWED, "UNDO_OF_A_WITHDRAWAL");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Send back
 * ------------------------------------------------------------------------------------------------------------------- */

function sendBack(overrides: Partial<Parameters<typeof sendBackDecision>[0]> = {}): ContestDecision {
  return sendBackDecision({
    viewer: { ...PARTICIPANT, isRiskOwnerOrApprover: true },
    released: false,
    openRoundNumber: 2,
    roundNumberSeen: 2,
    ownOpenPointsInRound: 1,
    ...overrides,
  });
}

test("send back: 403, 404, NOT_A_PARTICIPANT and SEND_BACK_NOT_PERMITTED before mutability", () => {
  assert.deepEqual(sendBack({ viewer: { ...SERVICE, isRiskOwnerOrApprover: false } }), refused(403, null));
  assert.deepEqual(sendBack({ viewer: { ...STRANGER, isRiskOwnerOrApprover: false } }), refused(404, null));
  assert.deepEqual(sendBack({ viewer: { ...ANALYST_NO_PART, isRiskOwnerOrApprover: false } }), refused(403, "NOT_A_PARTICIPANT"));
  // The Requestor who owns and approves no risk.
  assert.deepEqual(sendBack({ viewer: { ...PARTICIPANT, isRiskOwnerOrApprover: false } }), refused(403, "SEND_BACK_NOT_PERMITTED"));
  assert.deepEqual(sendBack({ viewer: { ...PARTICIPANT, isRiskOwnerOrApprover: false }, released: true }), refused(403, "SEND_BACK_NOT_PERMITTED"));
  assert.deepEqual(sendBack({ released: true }), refused(409, "ASSESSMENT_NOT_MUTABLE"));
});

test("send back: the round, the round seen, then the sender's own open point in that round", () => {
  assert.deepEqual(sendBack({ openRoundNumber: null }), refused(409, "ACCEPTANCE_ROUND_NOT_OPEN"));
  assert.deepEqual(sendBack({ roundNumberSeen: 1 }), refused(409, "ACCEPTANCE_ROUND_CHANGED"));
  // Another participant's open point does not count: the caller passes the sender's own count only.
  assert.deepEqual(sendBack({ ownOpenPointsInRound: 0 }), refused(409, "SEND_BACK_NEEDS_OPEN_POINT"));
  assert.deepEqual(sendBack(), ALLOWED);
  // An executive approver (or an analyst named in either part) qualifies the same way.
  assert.deepEqual(sendBack({ viewer: { ...PARTICIPANT, isRiskOwnerOrApprover: true }, ownOpenPointsInRound: 3 }), ALLOWED);
});

/* ---------------------------------------------------------------------------------------------------------------------
 * D-21: no AI path touches a contest point
 * ------------------------------------------------------------------------------------------------------------------- */

const SRC_DIR = path.resolve(__dirname, "..", "..", "..", "src");

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full));
    else if (/\.(ts|js|mjs|cjs|mts|cts)$/.test(entry.name)) files.push(full);
  }
  return files;
}

const IMPORT_SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)["']([^"']+)["']/gm;

/* A module the scan treats as contest code by its name: contest-*, the snapshot comparison, or the history read. */
function isContestModuleName(specifierOrPath: string): boolean {
  const base = (specifierOrPath.split(/[\\/]/).pop() ?? specifierOrPath).replace(/\.(ts|js|mjs|cjs|mts|cts)$/, "");
  return base.startsWith("contest-") || base === "snapshot-comparison" || base === "assessment-history";
}

/*
 * The contest references a module's text makes: a contest module, the comparison or the history imported, the contest
 * uids, the contest tables, and a read of a round's `outcomeReason` (where send back's message is stored).
 */
function contestReferences(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(IMPORT_SPECIFIER)) if (isContestModuleName(match[1])) found.push(match[1]);
  if (text.includes("api::csrm-contest-point")) found.push("api::csrm-contest-point");
  if (text.includes("csrm_contest_")) found.push("csrm_contest_");
  if (/\boutcomeReason\b/.test(text)) found.push("outcomeReason");
  return found;
}

type ImportEdge = { to: string; bindings: string[] };

/* A relative specifier from `from` (a posix path under src) to the module it names among `modules`, or null. */
function resolveSpecifier(modules: ReadonlyMap<string, string>, from: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const base = path.posix.join(path.posix.dirname(from), specifier);
  for (const candidate of [base, `${base}.ts`, `${base}.js`, `${base}.mts`, `${base}.cts`, `${base}/index.ts`, `${base}/index.js`]) {
    if (modules.has(candidate)) return candidate;
  }
  return null;
}

/* What `from` imports, module by module: each import, re-export, dynamic import and require, with the names it binds. */
function importEdges(modules: ReadonlyMap<string, string>, from: string): ImportEdge[] {
  const text = modules.get(from) ?? "";
  const edges = new Map<string, Set<string>>();
  const add = (specifier: string, names: string[]) => {
    const to = resolveSpecifier(modules, from, specifier);
    if (to === null) return;
    const held = edges.get(to) ?? new Set<string>();
    for (const name of names) held.add(name);
    edges.set(to, held);
  };
  // A clause is a default, named bindings, a namespace or a star, each without a statement inside it.
  const statics = /\b(?:import|export)\s+(?:type\s+)?((?:[A-Za-z_$][\w$]*\s*,\s*)?(?:\{[^{}]*\}|\*\s+as\s+[A-Za-z_$][\w$]*|\*|[A-Za-z_$][\w$]*))\s+from\s*["']([^"']+)["']/g;
  for (const match of text.matchAll(statics)) {
    const clause = match[1];
    const names: string[] = [];
    const braces = /\{([\s\S]*)\}/.exec(clause);
    if (braces) for (const part of braces[1].split(",")) {
      const name = part.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0]?.trim();
      if (name) names.push(name);
    }
    const rest = clause.replace(/\{[\s\S]*\}/, "").split(",").map((part) => part.trim()).filter(Boolean);
    for (const part of rest) names.push(part.startsWith("*") ? "*" : "default");
    add(match[2], names);
  }
  for (const match of text.matchAll(IMPORT_SPECIFIER)) add(match[1], []);
  for (const match of text.matchAll(/\b(?:import\s*\(|require\s*\()\s*["']([^"']+)["']/g)) add(match[1], ["*"]);
  return [...edges].map(([to, names]) => ({ to, bindings: [...names].sort() }));
}

/*
 * The AI roots (TS-02), by what a module does rather than its name: every module that imports the OpenAI-compatible
 * client, everything under csrm/ai/, and every `*-provider` or `*-context` module a root imports or that imports a root
 * (the context builders and the deterministic stand-ins of each provider), to a fixed point.
 */
function aiRoots(modules: ReadonlyMap<string, string>): Set<string> {
  const roots = new Set<string>();
  const edges = new Map([...modules.keys()].map((module) => [module, importEdges(modules, module).map((edge) => edge.to)]));
  for (const module of modules.keys()) {
    if ((edges.get(module) ?? []).some((to) => to === "platform/ai/openai-compatible-client.ts") || module.startsWith("csrm/ai/")) roots.add(module);
  }
  const providerOrContext = (module: string) => /-(provider|context)\.(ts|js|mts|cts)$/.test(module);
  for (let grown = true; grown;) {
    grown = false;
    for (const module of modules.keys()) {
      if (roots.has(module) || !providerOrContext(module)) continue;
      const imported = [...roots].some((root) => (edges.get(root) ?? []).includes(module));
      if (imported || (edges.get(module) ?? []).some((to) => roots.has(to))) { roots.add(module); grown = true; }
    }
  }
  roots.delete("platform/ai/openai-compatible-client.ts");
  return roots;
}

/* An import from an AI module into the rest of the backend, reviewed: the scan does not follow it, and pins its names. */
type ReviewedAiEdge = { from: string; to: string; bindings: readonly string[]; reason: string };

/*
 * TS-02's reviewed exceptions (17.2's code review, 2026-11-18), as D-05's RAW_READERS records its raw reader. The
 * backend's services import one another, so a module-level closure from any AI module that imports a workflow service
 * reaches the contest service: assessment-workflow.ts imports contest-points.ts for release's readiness. Each edge below
 * was traced to the functions it binds. None of them reads or returns a contest point, an entry, the history, or a
 * round's outcomeReason, and no AI context builder or provider calls a function that does:
 *  - every AI context (questionnaire-proposal-context.ts, csrm/ai/assessment-context*.ts, the risk proposal context and
 *    the requestor text corpus) reads the request, its notes, the questionnaire's answers, attachments' extracted text,
 *    the assessment's risks, controls, systems and assets, and the library, and never a contest type or a round;
 *  - the decision and workflow modules under csrm/ai/ apply a human analyst's decision on an AI proposal, under the
 *    assessment's lock, and build no prompt.
 * So contest text cannot reach an AI context. A new name through one of these edges fails until it is reviewed here.
 */
const REVIEWED_AI_EDGES: readonly ReviewedAiEdge[] = [
  {
    from: "api/csrm-questionnaire/services/openai-compatible-questionnaire-proposal-provider.ts", to: "api/csrm-questionnaire/services/questionnaire-proposal-adapter.ts",
    bindings: ["questionRewriteWireSchema", "questionnaireProposalsWireSchema"], reason: "the schemas the model's reply is parsed with; they read nothing",
  },
  {
    from: "csrm/ai/assessment-context-loader.ts", to: "api/csrm-questionnaire/services/questionnaire-answer-preservation.ts",
    bindings: ["isAnsweredValue"], reason: "a pure test of one stored answer's value",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposal-adapter.ts", to: "api/csrm-assessment/services/ai-proposal-decisions.ts",
    bindings: ["riskHasPlannedControl"], reason: "a pure test over a risk's control implementations",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposal-decisions.ts", to: "api/csrm-assessment/services/ai-proposal-decisions.ts",
    bindings: ["riskHasPlannedControl"], reason: "a pure test over a risk's control implementations",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposal-decisions.ts", to: "api/csrm-assessment/services/assessment-workflow.ts",
    bindings: ["AssessmentWorkflowError", "appendAiRunDecisionsWithinMutation", "initialRiskAiProvenance"],
    reason: "the analyst's decision on a proposal: an error class, the AI run's decision log write and a risk's initial provenance; no prompt is built",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposal-decisions.ts", to: "api/csrm-risk/services/risk-workflow.ts",
    bindings: ["RiskWorkflowError", "RiskWorkflowStrapi", "assertAssessmentRiskRoom", "createRiskWithinMutation", "updateRiskWithinMutation"],
    reason: "the analyst's accepted risk written to the register, within the 1,000-risk bound it counts first (the Phase 18 code review amendment R4, which counts stored risks only); risk-workflow.ts names no contest type",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposal-workflow.ts", to: "api/csrm-assessment/services/assessment-workflow.ts",
    bindings: ["AssessmentMutationStrapi", "AssessmentWorkflowError", "assertAssessmentEditable", "assessmentReleasePopulate", "isAssessmentEditable", "withAssessmentLock"],
    reason: "the lock and the editable guard; the locked load holds the assessment, its request, risks, owners and controls, and the open rounds' documentId and number, never a contest point or a round's outcomeReason",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposal-workflow.ts", to: "api/csrm-questionnaire/services/questionnaire-proposals-workflow.ts",
    bindings: ["ProposalWorkflowStrapi", "loadRequestorTextCorpus"],
    reason: "the requestor's own text: the request's fields, the requestor-part notes, the submitted answers and the attachments' extracted text",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposal-workflow.ts", to: "api/csrm-assessment/services/response-rounds.ts",
    bindings: ["loadOpenResponseRound"], reason: "the open response round's documentId and number",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposals-read.ts", to: "api/csrm-assessment/services/ai-proposal-decisions.ts",
    bindings: ["riskHasPlannedControl"], reason: "a pure test over a risk's control implementations",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposals-read.ts", to: "api/csrm-assessment/services/assessment-workflow.ts",
    bindings: ["isAssessmentEditable"], reason: "a pure test of the assessment's stage",
  },
  {
    from: "csrm/ai/risk-proposals/risk-proposals-read.ts", to: "api/csrm-assessment/services/response-rounds.ts",
    bindings: ["loadOpenResponseRound"], reason: "the open response round's documentId and number",
  },
];

type AiClosure = { roots: string[]; offenders: Array<{ module: string; references: string[]; via: string[] }>; staleEdges: string[]; edgeBindings: string[] };

/* The AI roots' transitive import closure inside `modules`, but the reviewed edges, and every contest reference in it. */
function aiClosure(modules: ReadonlyMap<string, string>, reviewed: readonly ReviewedAiEdge[] = REVIEWED_AI_EDGES): AiClosure {
  const roots = aiRoots(modules);
  const parent = new Map<string, string | null>([...roots].map((root) => [root, null]));
  const queue = [...roots].sort();
  const used = new Set<ReviewedAiEdge>();
  const edgeBindings: string[] = [];
  while (queue.length > 0) {
    const module = queue.shift() as string;
    for (const edge of importEdges(modules, module)) {
      const exception = reviewed.find((entry) => entry.from === module && entry.to === edge.to);
      if (exception) {
        used.add(exception);
        if (edge.bindings.join(",") !== [...exception.bindings].sort().join(",")) {
          edgeBindings.push(`${module} -> ${edge.to}: imports ${edge.bindings.join(", ")}; reviewed ${[...exception.bindings].sort().join(", ")}`);
        }
        continue;
      }
      if (parent.has(edge.to)) continue;
      parent.set(edge.to, module);
      queue.push(edge.to);
    }
  }
  const offenders: AiClosure["offenders"] = [];
  for (const module of [...parent.keys()].sort()) {
    const references = [...(isContestModuleName(module) ? [module] : []), ...contestReferences(modules.get(module) ?? "")];
    if (references.length === 0) continue;
    const via: string[] = [];
    for (let at: string | null = module; at !== null; at = parent.get(at) ?? null) via.unshift(at);
    offenders.push({ module, references, via });
  }
  const staleEdges = reviewed.filter((entry) => !used.has(entry)).map((entry) => `${entry.from} -> ${entry.to}`);
  return { roots: [...roots].sort(), offenders, staleEdges, edgeBindings };
}

function backendModules(): Map<string, string> {
  return new Map(sourceFiles(SRC_DIR).map((file) => [path.relative(SRC_DIR, file).split(path.sep).join("/"), readFileSync(file, "utf8")]));
}

test("the D-21 scan's matcher sees each form of a contest reference", () => {
  assert.deepEqual(contestReferences('import { raiseDecision } from "../contest-rules";'), ["../contest-rules"]);
  assert.deepEqual(contestReferences("const x = require('../../csrm/snapshot-comparison');"), ["../../csrm/snapshot-comparison"]);
  assert.deepEqual(contestReferences('const m = await import("./contest-snapshot");'), ["./contest-snapshot"]);
  assert.deepEqual(contestReferences('strapi.documents("api::csrm-contest-point.csrm-contest-point")'), ["api::csrm-contest-point"]);
  assert.deepEqual(contestReferences('import { x } from "../decision-fingerprint";'), []);
  // TS-02: the history read, the contest tables and a round's outcomeReason.
  assert.deepEqual(contestReferences('import { getAssessmentHistory } from "../../api/csrm-assessment/services/assessment-history";'), ["../../api/csrm-assessment/services/assessment-history"]);
  assert.deepEqual(contestReferences('knex("csrm_contest_entries")'), ["csrm_contest_"]);
  assert.deepEqual(contestReferences("const message = round.outcomeReason;"), ["outcomeReason"]);
});

test("the D-21 scan's roots and closure: an AI module by what it does, and a contest module reached in two hops (TS-02)", () => {
  const modules = new Map<string, string>([
    ["platform/ai/openai-compatible-client.ts", "export async function requestJsonCompletion() {}"],
    ["api/x/services/x-provider.ts", 'import { requestJsonCompletion } from "../../../platform/ai/openai-compatible-client";\nimport { build } from "./x-context";'],
    ["api/x/services/x-context.ts", 'import { read } from "./x-reader";'],
    ["api/x/services/x-reader.ts", 'import { decide } from "../../../csrm/contest-rules";'],
    ["api/x/services/deterministic-x-provider.ts", 'import type { XProvider } from "./x-provider";'],
    ["csrm/contest-rules.ts", "export function decide() {}"],
    ["csrm/ai/y.ts", 'import { read } from "../y-reader";'],
    ["csrm/y-reader.ts", 'import { getAssessmentHistory } from "../api/csrm-assessment/services/assessment-history";'],
    ["api/csrm-assessment/services/assessment-history.ts", "export function getAssessmentHistory() {}"],
    ["api/x/services/unrelated.ts", 'import { decide } from "../../../csrm/contest-rules";'],
  ]);
  const closure = aiClosure(modules, []);
  // Roots: the client's importer, a context it imports, a provider that imports it, and csrm/ai/.
  assert.deepEqual(closure.roots, ["api/x/services/deterministic-x-provider.ts", "api/x/services/x-context.ts", "api/x/services/x-provider.ts", "csrm/ai/y.ts"]);
  assert.deepEqual(closure.offenders.map((offender) => [offender.module, offender.via]), [
    ["api/csrm-assessment/services/assessment-history.ts", ["csrm/ai/y.ts", "csrm/y-reader.ts", "api/csrm-assessment/services/assessment-history.ts"]],
    ["csrm/contest-rules.ts", ["api/x/services/x-context.ts", "api/x/services/x-reader.ts", "csrm/contest-rules.ts"]],
    ["csrm/y-reader.ts", ["csrm/ai/y.ts", "csrm/y-reader.ts"]],
    ["api/x/services/x-reader.ts", ["api/x/services/x-context.ts", "api/x/services/x-reader.ts"]],
  ].sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1)));
  // A reviewed edge is not followed, and pins its names: a new one fails, as does an exception no edge uses.
  const reviewed = [{ from: "api/x/services/x-context.ts", to: "api/x/services/x-reader.ts", bindings: ["read"], reason: "test" }];
  assert.deepEqual(aiClosure(modules, reviewed).offenders.map((offender) => offender.module), ["api/csrm-assessment/services/assessment-history.ts", "csrm/y-reader.ts"]);
  const grown = new Map(modules).set("api/x/services/x-context.ts", 'import { read, readMore } from "./x-reader";');
  assert.equal(aiClosure(grown, reviewed).edgeBindings.length, 1, "A_NEW_NAME_THROUGH_A_REVIEWED_EDGE");
  assert.deepEqual(aiClosure(modules, [...reviewed, { from: "csrm/ai/y.ts", to: "api/x/services/x.ts", bindings: [], reason: "test" }]).staleEdges, ["csrm/ai/y.ts -> api/x/services/x.ts"]);
});

test("D-21: no AI module's import closure reaches a contest module, the comparison, the history, a contest uid or table, or a round's outcomeReason (TS-02)", () => {
  const closure = aiClosure(backendModules());
  // The roots include the AI context builders and providers that path words missed (17.2-REVIEW.md TS-02).
  for (const root of [
    "api/csrm-questionnaire/services/questionnaire-proposal-context.ts",
    "api/csrm-assessment/services/assessment-draft-provider.ts",
    "api/csrm-assessment/services/deterministic-assessment-draft-provider.ts",
    "api/csrm-assessment/services/openai-compatible-assessment-draft-provider.ts",
    "csrm/ai/assessment-context-loader.ts",
    "csrm/ai/risk-proposals/risk-proposal-context.ts",
  ]) assert.ok(closure.roots.includes(root), `NOT_A_ROOT_${root}`);
  assert.ok(closure.roots.length >= 30, `the scan found only ${closure.roots.length} AI roots`);
  assert.deepEqual({
    staleEdges: closure.staleEdges,
    edgeBindings: closure.edgeBindings,
    offenders: closure.offenders.map((offender) => `${offender.module} (${offender.references.join(", ")}) via ${offender.via.join(" -> ")}`),
  }, { staleEdges: [], edgeBindings: [], offenders: [] }, "AI output is advisory and never reads, raises, answers, resolves or summarises a contest point");
});
