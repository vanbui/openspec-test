import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { CSRM_ASSESSMENT_OPERATIONS } from "../src/api/csrm-assessment/operations";
import { CSRM_ASSESSMENT_REQUEST_OPERATIONS } from "../src/api/csrm-assessment-request/operations";
import type { Person } from "../src/api/csrm-assessment-request/services/request-people";
import {
  NOTIFICATION_FACTS_SCHEMA_VERSION,
  NotificationFactsError,
  buildNotificationFacts,
  parseNotificationFacts,
} from "../src/api/csrm-notification/notification-facts";
import {
  NOTIFICATION_ACTING_READS,
  NOTIFICATION_KINDS,
  NOTIFICATION_PARTS,
  NOTIFICATION_REVERSAL_READS,
  NOTIFICATION_UID,
  isNotificationKind,
  isNotificationPart,
  notificationKindSpec,
} from "../src/api/csrm-notification/notification-kinds";
import {
  assessmentReleasedLead,
  notificationDestination,
  notificationSentence,
  projectNotification,
  type NotificationRow,
} from "../src/api/csrm-notification/services/notification-projection";
import { notify, NotificationServiceError, type NotifyStrapi } from "../src/api/csrm-notification/services/notification-service";
import { CSRM_QUESTIONNAIRE_OPERATIONS } from "../src/api/csrm-questionnaire/operations";
import { CSRM_REQUEST_NOTE_OPERATIONS } from "../src/api/csrm-request-note/operations";

/*
 * Phase 19.1 (D-08, D-09, D-11, D-12, D-16, D-17; NOTIFY-01): the notification registry, facts envelope and read-time
 * wording and destinations, without Strapi. The mounted file proves the stored row; this one proves each seam's edges.
 */

const ACTOR = "actor-document-id";
const NOTE = "note-document-id";
const LONG_ID = "x".repeat(256);

const PEOPLE: ReadonlyMap<string, Person> = new Map([[ACTOR, { documentId: ACTOR, displayName: "Bob Doe" }]]);
const NOBODY: ReadonlyMap<string, Person> = new Map();

const REQUEST_RECORD = "REQ-2026-0042 · Vendor onboarding";
const QUESTIONNAIRE_RECORD = "QUES-2026-0007 · Vendor onboarding questionnaire";
const ASSESSMENT_RECORD = "ASMT-2026-0003 · Vendor onboarding";

function actorFacts(): Record<string, unknown> {
  return { schemaVersion: 1, actorDocumentId: ACTOR };
}

function noteFacts(): Record<string, unknown> {
  return { schemaVersion: 1, actorDocumentId: ACTOR, noteDocumentId: NOTE, noteSequence: 7 };
}

function row(kind: string, recipientPart: string, facts: unknown, overrides: Partial<NotificationRow> = {}): NotificationRow {
  return {
    documentId: "notification-document-id",
    kind,
    recipientPart,
    facts,
    notifiedAt: new Date("2026-10-24T01:02:03.000Z"),
    readAt: null,
    request: { documentId: "request-document-id", requestNumber: "REQ-2026-0042", title: "Vendor onboarding", requestStatus: "approved" },
    questionnaire: { documentId: "questionnaire-document-id", questionnaireNumber: "QUES-2026-0007", title: "Vendor onboarding questionnaire" },
    assessment: { documentId: "assessment-document-id", assessmentNumber: "ASMT-2026-0003" },
    ...overrides,
  };
}

/** Phase 17 (D-57): the response kinds' `actor-round` envelope, round 2. */
function roundFacts(): Record<string, unknown> {
  return { schemaVersion: 1, actorDocumentId: ACTOR, roundNumber: 2 };
}

const ROUND_KINDS: readonly string[] = ["response-requested", "response-submitted", "acceptance-round-recalled"];

/* Phase 17.1 (D-54; the acceptance record's "Notifications"): each acceptance kind's envelope, ids and numbers only. */
const DECISION = "decision-document-id";
const ACCEPTANCE_FACTS: Readonly<Record<string, Record<string, unknown>>> = {
  "acceptance-requested": { schemaVersion: 1, actorDocumentId: ACTOR, roundNumber: 2, riskCount: 2 },
  "decision-voided": { schemaVersion: 1, actorDocumentId: ACTOR, roundNumber: 2, voidedCount: 3, newCount: 1 },
  "executive-approval-requested": { schemaVersion: 1, actorDocumentId: ACTOR, roundNumber: 2, decisionId: DECISION },
  "decision-recorded": { schemaVersion: 1, actorDocumentId: ACTOR, roundNumber: 2, actCount: 2, allDecided: false },
};

/* Phase 17.2 (D-17, D-18; the contest record's "Notifications"): each contest kind's envelope, ids and numbers only. */
const CONTEST_FACTS: Readonly<Record<string, Record<string, unknown>>> = {
  "contest-point-raised": { schemaVersion: 1, actorDocumentId: ACTOR, roundNumber: 2, pointNumber: 3 },
  "contest-point-answered": { schemaVersion: 1, actorDocumentId: ACTOR, pointNumber: 3, entrySequence: 4, answerOutcome: "kept" },
  "contest-point-replied": { schemaVersion: 1, actorDocumentId: ACTOR, pointNumber: 3, entrySequence: 5 },
  "assessment-returned": { schemaVersion: 1, actorDocumentId: ACTOR, roundNumber: 2 },
};

/** The kind's facts for a well-formed envelope. */
function factsFor(kind: string): Record<string, unknown> {
  if (kind === "note-added") return noteFacts();
  if (kind in ACCEPTANCE_FACTS) return { ...ACCEPTANCE_FACTS[kind] };
  if (kind in CONTEST_FACTS) return { ...CONTEST_FACTS[kind] };
  return ROUND_KINDS.includes(kind) ? roundFacts() : actorFacts();
}

/** The three kinds a decider is asked in, which open the analyst page for a human Security Analyst (decision 11). */
// Phase 20 (D-25): a decision waiting opens the same decisions, under decision 11, as the decider kinds do.
/* Phase 20 (D-25): notify returns the notifications it wrote; these cases count them. */
const notifyCount = async (...args: Parameters<typeof notify>): Promise<number> => (await notify(...args)).length;
const DECIDER_KINDS: readonly string[] = ["acceptance-requested", "decision-voided", "executive-approval-requested", "decision-waiting"];

/* ---------------------------------------------------------------- the registry ---------------------------------------------------------------- */

test("registry: exactly the twenty-six kinds and the five parts (Phase 20 adds eight and the treatment owner), under the approved content type (D-08, D-11; Phase 17 D-57; Phase 17.1 D-54; Phase 17.2 D-17)", () => {
  assert.equal(NOTIFICATION_UID, "api::csrm-notification.csrm-notification");
  assert.deepEqual([...NOTIFICATION_KINDS], [
    "request-assigned", "questionnaire-released", "questionnaire-submitted", "assessment-released", "note-added", "response-requested", "response-submitted",
    "acceptance-requested", "decision-voided", "executive-approval-requested", "decision-recorded", "acceptance-round-recalled",
    "peer-approval-requested", "peer-approval-given",
    "contest-point-raised", "contest-point-answered", "contest-point-replied", "assessment-returned",
    // Phase 20 (D-25; 20-UI-SPEC §13): the six reminders and the two acts' notifications.
    "treatment-due-soon", "treatment-overdue", "treatment-overdue-escalated", "decision-waiting", "decision-review-due",
    "assessment-review-due", "treatment-assigned", "decision-review-not-confirmed",
  ]);
  assert.deepEqual([...NOTIFICATION_PARTS], ["requestor", "security-analyst", "risk-owner", "executive-approver", "treatment-owner"]);
  for (const kind of NOTIFICATION_KINDS) {
    assert.equal(isNotificationKind(kind), true, `KIND_NOT_HELD_${kind}`);
    assert.equal(notificationKindSpec(kind)?.kind, kind, `KIND_SPEC_MISSING_${kind}`);
  }
  for (const part of NOTIFICATION_PARTS) assert.equal(isNotificationPart(part), true, `PART_NOT_HELD_${part}`);
});

/*
 * TS-10 (Phase 17 D-57): the published vocabulary is the registry's. Phase 19.1's delta strips NotificationKind before
 * the contract digest, so this is the one test that ties the specification's enum to NOTIFICATION_KINDS, in order.
 */
test("registry: the specification's NotificationKind enum is exactly NOTIFICATION_KINDS, in order, and Notification.kind refers to it", () => {
  // Tests compile into `.tmp/tests-dist/tests`; five parents resolve the repository root.
  const specificationPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "specification.json");
  const specification = JSON.parse(readFileSync(specificationPath, "utf8")) as {
    components: { schemas: Record<string, { enum?: unknown; properties?: Record<string, { $ref?: unknown }> }> };
  };
  assert.deepEqual(specification.components.schemas.NotificationKind?.enum, [...NOTIFICATION_KINDS], "PUBLISHED_NOTIFICATION_KINDS_DRIFTED");
  assert.equal(specification.components.schemas.Notification?.properties?.kind?.$ref, "#/components/schemas/NotificationKind", "NOTIFICATION_KIND_NOT_THE_PUBLISHED_ENUM");
});

test("registry: an unknown kind or part, a prototype key or a non-string is refused by the lookup (T-19.1-04)", () => {
  for (const value of ["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf", "file-added", "response-received", "", "REQUEST-ASSIGNED", "RESPONSE-REQUESTED", 1, null, undefined, {}, ["request-assigned"]]) {
    assert.equal(notificationKindSpec(value), null, `KIND_SPEC_FOR_${String(value)}`);
    assert.equal(isNotificationKind(value), false, `KIND_HELD_${String(value)}`);
  }
  // Phase 17 adds the risk-owner part and Phase 17.1 executive-approver, so four are held.
  assert.equal(isNotificationPart("executive-approver"), true, "EXECUTIVE_APPROVER_PART_NOT_HELD");
  for (const value of ["EXECUTIVE-APPROVER", "approver", "RISK-OWNER", "owner", "constructor", "toString", "__proto__", "analyst", "", 0, null]) {
    assert.equal(isNotificationPart(value), false, `PART_HELD_${String(value)}`);
  }
});

test("registry: each kind's parts, subject, recipients, analyst read, actor naming and note anchor (D-08, D-11, D-13, D-16)", () => {
  const expected = {
    "request-assigned": {
      kind: "request-assigned", parts: ["security-analyst"], subject: "request", recipients: "new-assignee",
      analystReadOperation: CSRM_ASSESSMENT_REQUEST_OPERATIONS.findOne,
      namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "questionnaire-released": {
      kind: "questionnaire-released", parts: ["requestor"], subject: "questionnaire", recipients: "requestor",
      analystReadOperation: null,
      namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "questionnaire-submitted": {
      kind: "questionnaire-submitted", parts: ["security-analyst"], subject: "questionnaire", recipients: "assigned-analyst",
      analystReadOperation: CSRM_QUESTIONNAIRE_OPERATIONS.findOne,
      namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    /* Phase 17 (D-57): every participant once the gate is open, each current owner in the risk-owner part. */
    "assessment-released": {
      kind: "assessment-released", parts: ["requestor", "risk-owner", "executive-approver"], subject: "assessment", recipients: "release-participants",
      analystReadOperation: null,
      namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "note-added": {
      kind: "note-added", parts: ["requestor", "security-analyst"], subject: "request", recipients: "note-other-part",
      analystReadOperation: CSRM_REQUEST_NOTE_OPERATIONS.list,
      namesActor: { requestor: true, "security-analyst": true, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: true,
    },
    /* Phase 17 (D-57; 17-UI-SPEC §12, UI-D21): a response request never names the analyst who released it. */
    "response-requested": {
      kind: "response-requested", parts: ["requestor", "risk-owner"], subject: "assessment", recipients: "response-participants",
      analystReadOperation: null,
      namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "response-submitted": {
      kind: "response-submitted", parts: ["security-analyst"], subject: "assessment", recipients: "assigned-analyst",
      analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
      namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    /*
     * Phase 17.1 (D-54; 17.1-UI-SPEC §10): the decider kinds never name the analyst (UI-D20); the executive approver's
     * request names the owner who acted, and the analyst kinds name the decider, the assignee or the peer.
     */
    "acceptance-requested": {
      kind: "acceptance-requested", parts: ["requestor", "risk-owner", "executive-approver"], subject: "assessment", recipients: "acceptance-participants",
      analystReadOperation: null,
      namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "decision-voided": {
      kind: "decision-voided", parts: ["requestor", "risk-owner", "executive-approver"], subject: "assessment", recipients: "voided-deciders",
      analystReadOperation: null,
      namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "executive-approval-requested": {
      kind: "executive-approval-requested", parts: ["executive-approver"], subject: "assessment", recipients: "executive-approver",
      analystReadOperation: null,
      namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": true }, usesNoteAnchor: false,
    },
    "decision-recorded": {
      kind: "decision-recorded", parts: ["security-analyst"], subject: "assessment", recipients: "assigned-analyst",
      analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
      namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "acceptance-round-recalled": {
      kind: "acceptance-round-recalled", parts: ["requestor", "risk-owner", "executive-approver"], subject: "assessment", recipients: "acceptance-participants",
      analystReadOperation: null,
      namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "peer-approval-requested": {
      kind: "peer-approval-requested", parts: ["security-analyst"], subject: "assessment", recipients: "peer-approver",
      analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
      namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "peer-approval-given": {
      kind: "peer-approval-given", parts: ["security-analyst"], subject: "assessment", recipients: "assigned-analyst",
      analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
      namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    /*
     * Phase 17.2 (D-17; 17.2-UI-SPEC §10): the assigned analyst is told of a raise and names the raiser; the raiser is
     * told of every answer and never reads the analyst's name (UI-D6); a reply reaches the raiser, the assigned analyst
     * and every analyst who answered, and a return the assigned analyst and every other participant, each naming the
     * person who acted wherever the recipient's own read shows them.
     */
    "contest-point-raised": {
      kind: "contest-point-raised", parts: ["security-analyst"], subject: "assessment", recipients: "assigned-analyst",
      analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
      namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "contest-point-answered": {
      kind: "contest-point-answered", parts: ["requestor", "risk-owner", "executive-approver"], subject: "assessment", recipients: "contest-raiser",
      analystReadOperation: null,
      namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false }, usesNoteAnchor: false,
    },
    "contest-point-replied": {
      kind: "contest-point-replied", parts: ["requestor", "security-analyst", "risk-owner", "executive-approver"], subject: "assessment", recipients: "contest-thread",
      analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
      namesActor: { requestor: true, "security-analyst": true, "risk-owner": true, "executive-approver": true }, usesNoteAnchor: false,
    },
    "assessment-returned": {
      kind: "assessment-returned", parts: ["requestor", "security-analyst", "risk-owner", "executive-approver"], subject: "assessment", recipients: "returned-participants",
      analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
      namesActor: { requestor: true, "security-analyst": true, "risk-owner": true, "executive-approver": true }, usesNoteAnchor: false,
    },
    /* Phase 20 (D-25): the system's reminders (actor system, emailed) and the two acts' notifications, each explicit. */
    "treatment-due-soon": { kind: "treatment-due-soon", parts: ["treatment-owner"], subject: "risk", recipients: "explicit", analystReadOperation: null, namesActor: {}, usesNoteAnchor: false, actor: "system", email: true },
    "treatment-overdue": { kind: "treatment-overdue", parts: ["treatment-owner"], subject: "risk", recipients: "explicit", analystReadOperation: null, namesActor: {}, usesNoteAnchor: false, actor: "system", email: true },
    "treatment-overdue-escalated": { kind: "treatment-overdue-escalated", parts: ["security-analyst", "risk-owner"], subject: "risk", recipients: "explicit", analystReadOperation: "GET:/api/v1/risks/{riskId}", namesActor: { "security-analyst": true }, usesNoteAnchor: false, actor: "system", email: true },
    "decision-waiting": { kind: "decision-waiting", parts: ["risk-owner", "executive-approver"], subject: "assessment", recipients: "explicit", analystReadOperation: null, namesActor: {}, usesNoteAnchor: false, actor: "system", email: true },
    "decision-review-due": { kind: "decision-review-due", parts: ["risk-owner", "executive-approver"], subject: "risk", recipients: "explicit", analystReadOperation: null, namesActor: {}, usesNoteAnchor: false, actor: "system", email: true },
    "assessment-review-due": { kind: "assessment-review-due", parts: ["security-analyst"], subject: "assessment", recipients: "explicit", analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne, namesActor: {}, usesNoteAnchor: false, actor: "system", email: true },
    "treatment-assigned": { kind: "treatment-assigned", parts: ["treatment-owner"], subject: "risk", recipients: "explicit", analystReadOperation: null, namesActor: {}, usesNoteAnchor: false },
    "decision-review-not-confirmed": { kind: "decision-review-not-confirmed", parts: ["security-analyst"], subject: "risk", recipients: "explicit", analystReadOperation: "GET:/api/v1/risks/{riskId}", namesActor: { "security-analyst": true }, usesNoteAnchor: false },
  } as const;
  assert.deepEqual(Object.keys(expected), [...NOTIFICATION_KINDS], "KIND_SPECS_NOT_EVERY_KIND");
  for (const [kind, spec] of Object.entries(expected)) {
    assert.deepEqual(notificationKindSpec(kind), spec, `KIND_SPEC_${kind}`);
  }
  // The analyst read is the operation the destination page's first call needs (research A3).
  assert.equal(CSRM_ASSESSMENT_REQUEST_OPERATIONS.findOne, "GET:/api/csrm-assessment-requests/{id}");
  assert.equal(CSRM_QUESTIONNAIRE_OPERATIONS.findOne, "GET:/api/v1/questionnaires/{questionnaireId}");
  assert.equal(CSRM_REQUEST_NOTE_OPERATIONS.list, "GET:/api/v1/assessment_requests/{requestId}/notes");
  assert.equal(CSRM_ASSESSMENT_OPERATIONS.findOne, "GET:/api/v1/risk_assessments/{assessmentId}");
});

test("registry: every security-analyst kind names its analyst read, and no requestor-only kind has one (D-13)", () => {
  for (const kind of NOTIFICATION_KINDS) {
    const spec = notificationKindSpec(kind);
    assert.ok(spec);
    assert.equal(spec.analystReadOperation !== null, spec.parts.includes("security-analyst"), `ANALYST_READ_${kind}`);
  }
});

test("registry: a spec read through the lookup cannot be changed by its reader (T-19.1-04)", () => {
  const spec = notificationKindSpec("request-assigned");
  assert.ok(spec);
  assert.throws(() => { (spec as { subject: string }).subject = "questionnaire"; }, TypeError);
  assert.throws(() => { (spec.parts as string[]).push("requestor"); }, TypeError);
  assert.equal(notificationKindSpec("request-assigned")?.subject, "request");
});

/* ------------------------------------------------------------------ the envelope ------------------------------------------------------------------ */

test("envelope: the builder stores ids only, with the note's id and sequence for note-added (D-09)", () => {
  assert.equal(NOTIFICATION_FACTS_SCHEMA_VERSION, 1);
  assert.deepEqual(buildNotificationFacts("request-assigned", { actorDocumentId: ACTOR }), actorFacts());
  for (const kind of ["questionnaire-released", "questionnaire-submitted", "assessment-released"] as const) {
    assert.deepEqual(buildNotificationFacts(kind, { actorDocumentId: ACTOR }), actorFacts(), `ENVELOPE_${kind}`);
  }
  assert.deepEqual(buildNotificationFacts("note-added", { actorDocumentId: ACTOR, note: { documentId: NOTE, sequence: 7 } }), noteFacts());
  assert.deepEqual(buildNotificationFacts("request-assigned", { actorDocumentId: "x".repeat(255) }), { schemaVersion: 1, actorDocumentId: "x".repeat(255) });
});

test("envelope: the builder throws on a missing or malformed value, so no write stores a bad envelope (D-09, T-19.1-03)", () => {
  const cases: Array<[string, () => unknown]> = [
    ["missing actor", () => buildNotificationFacts("request-assigned", { actorDocumentId: undefined })],
    ["empty actor", () => buildNotificationFacts("request-assigned", { actorDocumentId: "" })],
    ["256-character actor", () => buildNotificationFacts("questionnaire-released", { actorDocumentId: LONG_ID })],
    ["numeric actor", () => buildNotificationFacts("assessment-released", { actorDocumentId: 42 })],
    ["note-added without its note", () => buildNotificationFacts("note-added", { actorDocumentId: ACTOR })],
    ["note sequence 0", () => buildNotificationFacts("note-added", { actorDocumentId: ACTOR, note: { documentId: NOTE, sequence: 0 } })],
    ["negative note sequence", () => buildNotificationFacts("note-added", { actorDocumentId: ACTOR, note: { documentId: NOTE, sequence: -3 } })],
    ["fractional note sequence", () => buildNotificationFacts("note-added", { actorDocumentId: ACTOR, note: { documentId: NOTE, sequence: 1.5 } })],
    ["unsafe note sequence", () => buildNotificationFacts("note-added", { actorDocumentId: ACTOR, note: { documentId: NOTE, sequence: Number.MAX_SAFE_INTEGER + 1 } })],
    ["string note sequence", () => buildNotificationFacts("note-added", { actorDocumentId: ACTOR, note: { documentId: NOTE, sequence: "7" } })],
    ["256-character note id", () => buildNotificationFacts("note-added", { actorDocumentId: ACTOR, note: { documentId: LONG_ID, sequence: 7 } })],
    ["a note on a kind without one", () => buildNotificationFacts("request-assigned", { actorDocumentId: ACTOR, note: { documentId: NOTE, sequence: 7 } })],
    ["an unknown kind", () => buildNotificationFacts("file-added" as never, { actorDocumentId: ACTOR })],
  ];
  for (const [name, build] of cases) assert.throws(build, NotificationFactsError, `BUILDER_ACCEPTED_${name}`);
});

test("envelope: the closed parser returns the envelope for a valid value and null for any deviation (D-09)", () => {
  assert.deepEqual(parseNotificationFacts("request-assigned", actorFacts()), actorFacts());
  assert.deepEqual(parseNotificationFacts("note-added", noteFacts()), noteFacts());
  const nulls: Array<[string, string, unknown]> = [
    ["a string", "request-assigned", JSON.stringify(actorFacts())],
    ["null", "request-assigned", null],
    ["an array", "request-assigned", [actorFacts()]],
    ["a number", "request-assigned", 1],
    ["schemaVersion 2", "request-assigned", { ...actorFacts(), schemaVersion: 2 }],
    ["a missing version", "request-assigned", { actorDocumentId: ACTOR }],
    ["an extra key", "request-assigned", { ...actorFacts(), extra: true }],
    ["a title-like key", "questionnaire-released", { ...actorFacts(), title: "Vendor onboarding" }],
    ["a name-like key", "note-added", { ...noteFacts(), authorName: "Bob Doe" }],
    ["a missing actor", "assessment-released", { schemaVersion: 1 }],
    ["an empty actor", "request-assigned", { schemaVersion: 1, actorDocumentId: "" }],
    ["a 256-character actor", "request-assigned", { schemaVersion: 1, actorDocumentId: LONG_ID }],
    ["a missing note sequence", "note-added", { schemaVersion: 1, actorDocumentId: ACTOR, noteDocumentId: NOTE }],
    ["a missing note id", "note-added", { schemaVersion: 1, actorDocumentId: ACTOR, noteSequence: 7 }],
    ["a negative sequence", "note-added", { ...noteFacts(), noteSequence: -1 }],
    ["a zero sequence", "note-added", { ...noteFacts(), noteSequence: 0 }],
    ["a fractional sequence", "note-added", { ...noteFacts(), noteSequence: 2.5 }],
    ["a string sequence", "note-added", { ...noteFacts(), noteSequence: "7" }],
    ["note fields on an actor kind", "questionnaire-submitted", noteFacts()],
    ["an unknown kind", "file-added", actorFacts()],
    ["a prototype kind", "constructor", actorFacts()],
  ];
  for (const [name, kind, value] of nulls) {
    assert.equal(parseNotificationFacts(kind as never, value), null, `PARSER_ACCEPTED_${name}`);
  }
});

test("envelope: the two response kinds store the actor and the round number, a positive safe integer, and refuse anything else (Phase 17 D-57)", () => {
  for (const kind of ["response-requested", "response-submitted"] as const) {
    assert.deepEqual(buildNotificationFacts(kind, { actorDocumentId: ACTOR, roundNumber: 2 }), roundFacts(), `ROUND_ENVELOPE_${kind}`);
    assert.deepEqual(parseNotificationFacts(kind, roundFacts()), roundFacts(), `ROUND_PARSED_${kind}`);
    const refused: Array<[string, () => unknown]> = [
      ["a missing round", () => buildNotificationFacts(kind, { actorDocumentId: ACTOR })],
      ["round 0", () => buildNotificationFacts(kind, { actorDocumentId: ACTOR, roundNumber: 0 })],
      ["a negative round", () => buildNotificationFacts(kind, { actorDocumentId: ACTOR, roundNumber: -1 })],
      ["a fractional round", () => buildNotificationFacts(kind, { actorDocumentId: ACTOR, roundNumber: 1.5 })],
      ["an unsafe round", () => buildNotificationFacts(kind, { actorDocumentId: ACTOR, roundNumber: Number.MAX_SAFE_INTEGER + 1 })],
      ["a string round", () => buildNotificationFacts(kind, { actorDocumentId: ACTOR, roundNumber: "2" })],
      ["a missing actor", () => buildNotificationFacts(kind, { actorDocumentId: undefined, roundNumber: 2 })],
      ["a note on a round kind", () => buildNotificationFacts(kind, { actorDocumentId: ACTOR, roundNumber: 2, note: { documentId: NOTE, sequence: 7 } })],
    ];
    for (const [name, build] of refused) assert.throws(build, NotificationFactsError, `BUILDER_ACCEPTED_${kind}_${name}`);
    const nulls: Array<[string, unknown]> = [
      ["a missing round", actorFacts()],
      ["round 0", { ...roundFacts(), roundNumber: 0 }],
      ["a negative round", { ...roundFacts(), roundNumber: -2 }],
      ["a fractional round", { ...roundFacts(), roundNumber: 2.5 }],
      ["a string round", { ...roundFacts(), roundNumber: "2" }],
      ["schemaVersion 2", { ...roundFacts(), schemaVersion: 2 }],
      ["an extra key", { ...roundFacts(), responseDocumentId: "r1" }],
      ["note fields", { ...noteFacts(), roundNumber: 2 }],
    ];
    for (const [name, value] of nulls) assert.equal(parseNotificationFacts(kind, value), null, `PARSER_ACCEPTED_${kind}_${name}`);
  }
  // A round number belongs to the response kinds only.
  assert.throws(() => buildNotificationFacts("assessment-released", { actorDocumentId: ACTOR, roundNumber: 2 }), NotificationFactsError, "ROUND_ON_AN_ACTOR_KIND");
  assert.throws(() => buildNotificationFacts("note-added", { actorDocumentId: ACTOR, roundNumber: 2, note: { documentId: NOTE, sequence: 7 } }), NotificationFactsError, "ROUND_ON_A_NOTE_KIND");
  assert.equal(parseNotificationFacts("assessment-released", roundFacts()), null, "ROUND_PARSED_ON_AN_ACTOR_KIND");
});

/* ------------------------------------------------------------------- the wording ------------------------------------------------------------------- */

/** The named, part-named and record-level sentences of one kind and part (19.1-UI-SPEC §3.2). */
function sentences(kind: string, part: string, overrides: Partial<NotificationRow> = {}): { named: string | null; partNamed: string | null; recordLevel: string | null } {
  return {
    named: notificationSentence(row(kind, part, factsFor(kind), overrides), PEOPLE),
    partNamed: notificationSentence(row(kind, part, factsFor(kind), overrides), NOBODY),
    recordLevel: notificationSentence(row(kind, part, { schemaVersion: 2 }, overrides), PEOPLE),
  };
}

test("wording: request-assigned to the security-analyst part, in its three forms (19.1-UI-SPEC §3.2)", () => {
  assert.deepEqual(sentences("request-assigned", "security-analyst"), {
    named: `Bob Doe assigned you a request: ${REQUEST_RECORD}`,
    partNamed: `A Security Analyst assigned you a request: ${REQUEST_RECORD}`,
    recordLevel: `Request assigned to you: ${REQUEST_RECORD}`,
  });
});

test("wording: questionnaire-released to the requestor part never names the actor (19.1-UI-SPEC §3.2, UI-D6)", () => {
  assert.deepEqual(sentences("questionnaire-released", "requestor"), {
    named: `A Security Analyst released a questionnaire for you to answer: ${QUESTIONNAIRE_RECORD}`,
    partNamed: `A Security Analyst released a questionnaire for you to answer: ${QUESTIONNAIRE_RECORD}`,
    recordLevel: `Questionnaire ready for you to answer: ${QUESTIONNAIRE_RECORD}`,
  });
});

test("wording: questionnaire-submitted to the security-analyst part, in its three forms (19.1-UI-SPEC §3.2)", () => {
  assert.deepEqual(sentences("questionnaire-submitted", "security-analyst"), {
    named: `Bob Doe submitted answers to a questionnaire: ${QUESTIONNAIRE_RECORD}`,
    partNamed: `The Requestor submitted answers to a questionnaire: ${QUESTIONNAIRE_RECORD}`,
    recordLevel: `Questionnaire answers submitted: ${QUESTIONNAIRE_RECORD}`,
  });
});

test("wording: assessment-released to the requestor part names the assessment by its number and its request's title, never the actor (19.1-UI-SPEC §3.2)", () => {
  assert.deepEqual(sentences("assessment-released", "requestor"), {
    named: `A Security Analyst released a risk assessment: ${ASSESSMENT_RECORD}`,
    partNamed: `A Security Analyst released a risk assessment: ${ASSESSMENT_RECORD}`,
    recordLevel: `Risk assessment released: ${ASSESSMENT_RECORD}`,
  });
});

test("wording: note-added to the requestor part, in its three forms (19.1-UI-SPEC §3.2)", () => {
  assert.deepEqual(sentences("note-added", "requestor"), {
    named: `Bob Doe added a note to a request: ${REQUEST_RECORD}`,
    partNamed: `A Security Analyst added a note to a request: ${REQUEST_RECORD}`,
    recordLevel: `New note on a request: ${REQUEST_RECORD}`,
  });
});

test("wording: note-added to the security-analyst part, in its three forms (19.1-UI-SPEC §3.2)", () => {
  assert.deepEqual(sentences("note-added", "security-analyst"), {
    named: `Bob Doe added a note to a request: ${REQUEST_RECORD}`,
    partNamed: `The Requestor added a note to a request: ${REQUEST_RECORD}`,
    recordLevel: `New note on a request: ${REQUEST_RECORD}`,
  });
});

test("wording: assessment-released to the risk-owner part reads the release sentences, never the actor (Phase 17 D-57; 19.1-UI-SPEC §3.2)", () => {
  assert.deepEqual(sentences("assessment-released", "risk-owner"), {
    named: `A Security Analyst released a risk assessment: ${ASSESSMENT_RECORD}`,
    partNamed: `A Security Analyst released a risk assessment: ${ASSESSMENT_RECORD}`,
    recordLevel: `Risk assessment released: ${ASSESSMENT_RECORD}`,
  });
});

test("wording: response-requested to the requestor part names the part, never the releaser (17-UI-SPEC §12, UI-D21)", () => {
  assert.deepEqual(sentences("response-requested", "requestor"), {
    named: `A Security Analyst released a risk assessment for your response: ${ASSESSMENT_RECORD}`,
    partNamed: `A Security Analyst released a risk assessment for your response: ${ASSESSMENT_RECORD}`,
    recordLevel: `Response requested: ${ASSESSMENT_RECORD}`,
  });
});

test("wording: response-requested to the risk-owner part names the part, never the releaser (17-UI-SPEC §12, UI-D21)", () => {
  assert.deepEqual(sentences("response-requested", "risk-owner"), {
    named: `A Security Analyst asked for your response as a risk owner: ${ASSESSMENT_RECORD}`,
    partNamed: `A Security Analyst asked for your response as a risk owner: ${ASSESSMENT_RECORD}`,
    recordLevel: `Response requested: ${ASSESSMENT_RECORD}`,
  });
});

test("wording: response-submitted to the security-analyst part names the responder and the round from the envelope (17-UI-SPEC §12)", () => {
  assert.deepEqual(sentences("response-submitted", "security-analyst"), {
    named: `Bob Doe submitted a response to round 2: ${ASSESSMENT_RECORD}`,
    partNamed: `A participant submitted a response to round 2: ${ASSESSMENT_RECORD}`,
    recordLevel: `Response submitted: ${ASSESSMENT_RECORD}`,
  });
  // The round is the envelope's own: round 7 reads as round 7.
  assert.equal(notificationSentence(row("response-submitted", "security-analyst", { ...roundFacts(), roundNumber: 7 }), NOBODY),
    `A participant submitted a response to round 7: ${ASSESSMENT_RECORD}`);
  // An envelope without its round reads at the record level, never "round undefined".
  assert.equal(notificationSentence(row("response-submitted", "security-analyst", actorFacts()), PEOPLE), `Response submitted: ${ASSESSMENT_RECORD}`);
});

test("wording: the record is `{identifier} · {name}` with a middle dot between single spaces and no closing full stop (X-4, UI-D5)", () => {
  for (const kind of NOTIFICATION_KINDS) {
    const spec = notificationKindSpec(kind);
    assert.ok(spec);
    for (const part of spec.parts) {
      const sentence = notificationSentence(row(kind, part, factsFor(kind)), PEOPLE);
      assert.ok(sentence, `SENTENCE_MISSING_${kind}_${part}`);
      assert.match(sentence, /: [A-Z]+-\d{4}-\d{4} · [^·]+$/u, `RECORD_FORM_${kind}_${part}`);
      assert.equal(sentence.endsWith("."), false, `CLOSING_FULL_STOP_${kind}_${part}`);
    }
  }
});

test("wording: a renamed record reads with its current title, and an unnamed or blank person reads the part (D-16)", () => {
  const renamed = row("request-assigned", "security-analyst", actorFacts(), {
    request: { documentId: "request-document-id", requestNumber: "REQ-2026-0042", title: "Vendor onboarding (renamed)", requestStatus: "submitted" },
  });
  assert.equal(notificationSentence(renamed, PEOPLE), "Bob Doe assigned you a request: REQ-2026-0042 · Vendor onboarding (renamed)");
  const blank: ReadonlyMap<string, Person> = new Map([[ACTOR, { documentId: ACTOR, displayName: "   " }]]);
  assert.equal(notificationSentence(row("note-added", "requestor", noteFacts()), blank), `A Security Analyst added a note to a request: ${REQUEST_RECORD}`);
});

test("wording: assessment-released chooses its lead from the request status at read time: the closed lead for a closed request, the release lead otherwise (Orchestrator Confirmation; 17.1-UI-SPEC §10)", () => {
  const release = { partNamed: "A Security Analyst released a risk assessment", recordLevel: "Risk assessment released" };
  const closedLead = { partNamed: "A Security Analyst released a risk assessment and closed its request", recordLevel: "Risk assessment released and request closed" };
  assert.deepEqual(assessmentReleasedLead("closed"), closedLead, "LEAD_closed");
  for (const status of ["approved", "under-review", "nonsense", "constructor", "CLOSED", "", undefined, null, 7]) {
    assert.deepEqual(assessmentReleasedLead(status), release, `LEAD_${String(status)}`);
  }
  const withStatus = (requestStatus: string) => ({
    request: { documentId: "request-document-id", requestNumber: "REQ-2026-0042", title: "Vendor onboarding", requestStatus },
  });
  for (const part of ["requestor", "risk-owner", "executive-approver"]) {
    assert.equal(notificationSentence(row("assessment-released", part, actorFacts(), withStatus("closed")), PEOPLE),
      `A Security Analyst released a risk assessment and closed its request: ${ASSESSMENT_RECORD}`, `CLOSED_LEAD_${part}`);
    assert.equal(notificationSentence(row("assessment-released", part, { schemaVersion: 2 }, withStatus("closed")), PEOPLE),
      `Risk assessment released and request closed: ${ASSESSMENT_RECORD}`, `CLOSED_RECORD_LEVEL_${part}`);
    // A request released before Phase 17.1 stays approved and reads the release lead.
    assert.equal(notificationSentence(row("assessment-released", part, actorFacts(), withStatus("approved")), PEOPLE),
      `A Security Analyst released a risk assessment: ${ASSESSMENT_RECORD}`, `RELEASE_LEAD_${part}`);
  }
});

test("wording: a kind or part the registry does not hold, or a part the kind is not told in, has no sentence (T-19.1-04)", () => {
  assert.equal(notificationSentence(row("file-added", "requestor", actorFacts()), PEOPLE), null);
  assert.equal(notificationSentence(row("constructor", "requestor", actorFacts()), PEOPLE), null);
  assert.equal(notificationSentence(row("request-assigned", "risk-owner", actorFacts()), PEOPLE), null);
  assert.equal(notificationSentence(row("request-assigned", "requestor", actorFacts()), PEOPLE), null);
  assert.equal(notificationSentence(row("questionnaire-released", "security-analyst", actorFacts()), PEOPLE), null);
  assert.equal(notificationSentence(row("request-assigned", "executive-approver", actorFacts()), PEOPLE), null);
  assert.equal(notificationSentence(row("response-requested", "security-analyst", roundFacts()), PEOPLE), null);
  assert.equal(notificationSentence(row("response-submitted", "risk-owner", roundFacts()), PEOPLE), null);
  assert.equal(notificationSentence(row("response-requested", "executive-approver", roundFacts()), PEOPLE), null);
});

/* ---------------------------------------------------------------- the destinations ---------------------------------------------------------------- */

const ENCODED_IDS: Partial<NotificationRow> = {
  request: { documentId: "req id/1", requestNumber: "REQ-2026-0042", title: "Vendor onboarding", requestStatus: "approved" },
  questionnaire: { documentId: "ques?id#2", questionnaireNumber: "QUES-2026-0007", title: "Vendor onboarding questionnaire" },
  assessment: { documentId: "asmt&id 3", assessmentNumber: "ASMT-2026-0003" },
};

function destination(kind: string, part: string, facts: unknown, overrides: Partial<NotificationRow> = ENCODED_IDS): string | null {
  const notification = row(kind, part, facts, overrides);
  return notificationDestination(notification, parseNotificationFacts(kind as never, facts));
}

test("destinations: each kind opens its part's page, with every id URI-encoded (D-17)", () => {
  assert.equal(destination("questionnaire-released", "requestor", actorFacts()), "/app/questionnaires/ques%3Fid%232");
  assert.equal(destination("assessment-released", "requestor", actorFacts()), "/app/assessments/asmt%26id%203");
  assert.equal(destination("note-added", "requestor", { ...noteFacts(), noteDocumentId: "note/4" }), "/app/requests/req%20id%2F1#note-note%2F4");
  assert.equal(destination("request-assigned", "security-analyst", actorFacts()), "/app/review/requests/req%20id%2F1");
  assert.equal(destination("questionnaire-submitted", "security-analyst", actorFacts()), "/app/review/questionnaires/ques%3Fid%232");
  assert.equal(destination("note-added", "security-analyst", { ...noteFacts(), noteDocumentId: "note/4" }), "/app/review/requests/req%20id%2F1#note-note%2F4");
});

test("destinations: a note-added notification whose envelope fails opens the request page without the anchor (D-09, D-17)", () => {
  assert.equal(destination("note-added", "requestor", { schemaVersion: 1, actorDocumentId: ACTOR }), "/app/requests/req%20id%2F1");
  assert.equal(destination("note-added", "security-analyst", "not an envelope"), "/app/review/requests/req%20id%2F1");
  // A failed envelope never changes another kind's destination: only a note kind has an anchor.
  assert.equal(destination("questionnaire-released", "requestor", null), "/app/questionnaires/ques%3Fid%232");
  assert.equal(destination("request-assigned", "security-analyst", { schemaVersion: 2 }), "/app/review/requests/req%20id%2F1");
});

test("destinations: a kind or part the registry does not hold, or a part the kind is not told in, has no destination (T-19.1-04)", () => {
  assert.equal(destination("file-added", "requestor", actorFacts()), null);
  assert.equal(destination("toString", "security-analyst", actorFacts()), null);
  assert.equal(destination("note-added", "risk-owner", noteFacts()), null);
  assert.equal(destination("assessment-released", "security-analyst", actorFacts()), null);
  assert.equal(destination("note-added", "executive-approver", noteFacts()), null);
  assert.equal(destination("response-requested", "security-analyst", roundFacts()), null);
  assert.equal(destination("response-submitted", "requestor", roundFacts()), null);
});

test("destinations: a response request opens the participant page at the response, and a submission the analyst page at the participants (17-UI-SPEC §12)", () => {
  for (const part of ["requestor", "risk-owner"]) {
    assert.equal(destination("response-requested", part, roundFacts()), "/app/assessments/asmt%26id%203#your-response", `RESPONSE_REQUESTED_${part}`);
    // The envelope never changes where it opens.
    assert.equal(destination("response-requested", part, null), "/app/assessments/asmt%26id%203#your-response", `RESPONSE_REQUESTED_FAILED_ENVELOPE_${part}`);
  }
  assert.equal(destination("response-submitted", "security-analyst", roundFacts()), "/app/review/assessments/asmt%26id%203#participants");
  // A risk owner told of the release opens the same participant page as the Requestor.
  assert.equal(destination("assessment-released", "risk-owner", actorFacts()), "/app/assessments/asmt%26id%203");
  assert.equal(destination("response-submitted", "security-analyst", { schemaVersion: 2 }), "/app/review/assessments/asmt%26id%203#participants");
  // A subject the row does not carry falls back to the part's request page, as 19.1's kinds do.
  const missing: Partial<NotificationRow> = { ...ENCODED_IDS, assessment: null };
  assert.equal(destination("response-requested", "risk-owner", roundFacts(), missing), "/app/requests/req%20id%2F1");
  assert.equal(destination("response-submitted", "security-analyst", roundFacts(), missing), "/app/review/requests/req%20id%2F1");
  assert.equal(destination("assessment-released", "risk-owner", actorFacts(), missing), "/app/requests/req%20id%2F1");
});

test("destinations: a human Security Analyst asked for a response opens the analyst page at the response, and no other kind or part reads the flag (decision 10)", () => {
  const asAnalyst = (kind: string, part: string, overrides: Partial<NotificationRow> = ENCODED_IDS) =>
    notificationDestination(row(kind, part, factsFor(kind), overrides), parseNotificationFacts(kind as never, factsFor(kind)), { recipientIsHumanAnalyst: true });
  for (const part of ["requestor", "risk-owner"]) {
    assert.equal(asAnalyst("response-requested", part), "/app/review/assessments/asmt%26id%203#your-response", `ANALYST_PARTICIPANT_${part}`);
    assert.equal(asAnalyst("response-requested", part, { ...ENCODED_IDS, assessment: null }), "/app/review/requests/req%20id%2F1", `ANALYST_PARTICIPANT_FALLBACK_${part}`);
    // The flag false, or absent, is the participant page.
    assert.equal(notificationDestination(row("response-requested", part, roundFacts(), ENCODED_IDS), null, { recipientIsHumanAnalyst: false }),
      "/app/assessments/asmt%26id%203#your-response", `FLAG_FALSE_${part}`);
  }
  assert.equal(asAnalyst("response-submitted", "security-analyst"), "/app/review/assessments/asmt%26id%203#participants");
  assert.equal(asAnalyst("assessment-released", "requestor"), "/app/assessments/asmt%26id%203");
  assert.equal(asAnalyst("assessment-released", "risk-owner"), "/app/assessments/asmt%26id%203");
  assert.equal(asAnalyst("note-added", "requestor"), "/app/requests/req%20id%2F1#note-note-document-id");
  assert.equal(asAnalyst("questionnaire-released", "requestor"), "/app/questionnaires/ques%3Fid%232");
});

test("destinations: a subject record the row does not carry falls back to the request page of the part (fail safe)", () => {
  const missing: Partial<NotificationRow> = { ...ENCODED_IDS, questionnaire: null, assessment: null };
  assert.equal(destination("questionnaire-released", "requestor", actorFacts(), missing), "/app/requests/req%20id%2F1");
  assert.equal(destination("assessment-released", "requestor", actorFacts(), missing), "/app/requests/req%20id%2F1");
  assert.equal(destination("questionnaire-submitted", "security-analyst", actorFacts(), missing), "/app/review/requests/req%20id%2F1");
  assert.equal(notificationSentence(row("questionnaire-released", "requestor", actorFacts(), missing), PEOPLE),
    `A Security Analyst released a questionnaire for you to answer: ${REQUEST_RECORD}`);
});

/* ---------------------------------------------------------------- the projection ---------------------------------------------------------------- */

test("projection: the recipient's view carries the sentence, the record and the destination, never the envelope (D-16, T-19.1-03)", () => {
  const view = projectNotification(row("note-added", "requestor", noteFacts(), { readAt: new Date("2026-10-24T05:00:00.000Z") }), PEOPLE);
  assert.deepEqual(view, {
    documentId: "notification-document-id",
    kind: "note-added",
    notifiedAt: "2026-10-24T01:02:03.000Z",
    readAt: "2026-10-24T05:00:00.000Z",
    sentence: `Bob Doe added a note to a request: ${REQUEST_RECORD}`,
    recordNumber: "REQ-2026-0042",
    recordTitle: "Vendor onboarding",
    destination: "/app/requests/request-document-id#note-note-document-id",
  });
  const serialized = JSON.stringify(view);
  for (const leaked of [ACTOR, "schemaVersion", "noteSequence", "facts"]) {
    assert.equal(serialized.includes(leaked), false, `PROJECTION_LEAKS_${leaked}`);
  }
  const assessment = projectNotification(row("assessment-released", "requestor", actorFacts()), PEOPLE);
  assert.equal(assessment?.recordNumber, "ASMT-2026-0003");
  assert.equal(assessment?.recordTitle, "Vendor onboarding");
  const questionnaire = projectNotification(row("questionnaire-submitted", "security-analyst", actorFacts()), PEOPLE);
  assert.equal(questionnaire?.recordNumber, "QUES-2026-0007");
  assert.equal(questionnaire?.recordTitle, "Vendor onboarding questionnaire");
});

test("projection: an unknown kind or part, or a part the kind is not told in, projects to null (T-19.1-04)", () => {
  for (const [kind, part] of [
    ["file-added", "requestor"], ["constructor", "security-analyst"], ["__proto__", "requestor"], ["note-added", "risk-owner"], ["note-added", "toString"],
    ["request-assigned", "requestor"], ["note-added", "executive-approver"], ["response-requested", "security-analyst"], ["response-submitted", "risk-owner"],
  ]) {
    assert.equal(projectNotification(row(kind, part, actorFacts()), PEOPLE), null, `PROJECTED_${kind}_${part}`);
    assert.equal(projectNotification(row(kind, part, actorFacts()), PEOPLE, { recipientIsHumanAnalyst: true }), null, `PROJECTED_AS_ANALYST_${kind}_${part}`);
  }
});

test("projection: a response request is projected with its sentence and destination, the analyst page for a human Security Analyst (17-UI-SPEC §12; decision 10)", () => {
  const owner = row("response-requested", "risk-owner", roundFacts());
  assert.deepEqual(projectNotification(owner, PEOPLE), {
    documentId: "notification-document-id",
    kind: "response-requested",
    notifiedAt: "2026-10-24T01:02:03.000Z",
    readAt: null,
    sentence: `A Security Analyst asked for your response as a risk owner: ${ASSESSMENT_RECORD}`,
    recordNumber: "ASMT-2026-0003",
    recordTitle: "Vendor onboarding",
    destination: "/app/assessments/assessment-document-id#your-response",
  });
  assert.equal(projectNotification(owner, PEOPLE, { recipientIsHumanAnalyst: true })?.destination, "/app/review/assessments/assessment-document-id#your-response");
  const submitted = projectNotification(row("response-submitted", "security-analyst", roundFacts()), PEOPLE);
  assert.equal(submitted?.sentence, `Bob Doe submitted a response to round 2: ${ASSESSMENT_RECORD}`);
  assert.equal(submitted?.destination, "/app/review/assessments/assessment-document-id#participants");
  assert.equal(JSON.stringify(submitted).includes("roundNumber"), false, "PROJECTION_LEAKS_THE_ENVELOPE");
});

test("projection: a failed envelope is still projected, at the record level and without an anchor (D-09)", () => {
  const view = projectNotification(row("note-added", "security-analyst", { schemaVersion: 1, actorDocumentId: ACTOR, noteDocumentId: NOTE, noteSequence: -1 }), PEOPLE);
  assert.equal(view?.sentence, `New note on a request: ${REQUEST_RECORD}`);
  assert.equal(view?.destination, "/app/review/requests/request-document-id");
});

/* ------------------------------------------------------- the acting and reversal reads ------------------------------------------------------- */

test("acting reads: acting on the work reads the actor's own notification of that kind about that record (D-20)", () => {
  assert.deepEqual(NOTIFICATION_ACTING_READS, {
    "submit-questionnaire": { kinds: ["questionnaire-released"], subject: "questionnaire", recipient: "actor" },
    "persist-assessment-draft": { kinds: ["questionnaire-submitted"], subject: "questionnaire", recipient: "actor" },
    /* Phase 17 (W17): submitting reads the submitter's own response request; the open round's, by the order of reads. */
    "submit-response": { kinds: ["response-requested"], subject: "assessment", recipient: "actor" },
    /* Phase 17.1 (D-55): a decider's own requests in the open round, the colleague's ask, the analyst's decisions recorded. */
    "record-risk-decisions": { kinds: ["acceptance-requested", "decision-voided", "executive-approval-requested"], subject: "assessment", recipient: "actor" },
    "approve-as-peer": { kinds: ["peer-approval-requested"], subject: "assessment", recipient: "actor" },
    "release-and-close": { kinds: ["decision-recorded"], subject: "assessment", recipient: "actor" },
  });
});

test("reversal reads: reversing the event reads the recipient's notification about it, because the work no longer waits for them (D-21)", () => {
  assert.deepEqual(NOTIFICATION_REVERSAL_READS, {
    "change-assignee": {
      part: "security-analyst",
      kinds: [
        "request-assigned", "questionnaire-submitted", "note-added", "response-submitted", "decision-recorded", "peer-approval-requested", "peer-approval-given",
        "contest-point-raised", "contest-point-replied", "assessment-returned",
        "treatment-overdue-escalated", "assessment-review-due", "decision-review-not-confirmed",
      ],
      subject: "request",
      recipient: "former-assignee",
    },
    "return-questionnaire-to-review": {
      part: null, kinds: ["questionnaire-released", "questionnaire-submitted"], subject: "questionnaire", recipient: "any",
    },
    "revert-answers-to-draft": {
      part: null, kinds: ["questionnaire-submitted"], subject: "questionnaire", recipient: "any",
    },
    /* Phase 17 (W17): opening round n reads the earlier rounds' unread requests, before round n's are written. */
    "open-response-round": {
      part: null, kinds: ["response-requested"], subject: "assessment", recipient: "any",
    },
    /* Closing reads the outstanding participants' requests and the assignee's submissions: the work no longer waits. */
    "close-response-round": {
      part: null, kinds: ["response-requested", "response-submitted"], subject: "assessment", recipient: "any",
    },
    /* Phase 17.1 (D-55): recall reads every participant's round requests and the analyst's decisions recorded. */
    "recall-acceptance-round": {
      part: null, kinds: ["acceptance-requested", "decision-voided", "executive-approval-requested", "decision-recorded"], subject: "assessment", recipient: "any",
    },
    /* Asking another colleague, or a withdrawn review, reads the former colleague's ask; a revision the approver's request. */
    "replace-peer-approver": {
      part: "security-analyst", kinds: ["peer-approval-requested"], subject: "assessment", recipient: "named",
    },
    "review-withdrawn": {
      part: "security-analyst", kinds: ["peer-approval-requested"], subject: "assessment", recipient: "named",
    },
    "revise-high-decision": {
      part: "executive-approver", kinds: ["executive-approval-requested"], subject: "assessment", recipient: "named",
    },
    /*
     * Phase 17.2 (D-18): the next submission reads every unread return on the assessment, the assigned analyst's
     * (acting) and the participants' (round n+1's opening) in one read.
     */
    "submit-final-assessment": {
      part: null, kinds: ["assessment-returned"], subject: "assessment", recipient: "any",
    },
  });
});

test("acting and reversal reads: every kind named is a registry kind, read on its own subject, or on the request for a reassignment (D-12)", () => {
  for (const [act, read] of Object.entries(NOTIFICATION_ACTING_READS)) {
    assert.ok(read.kinds.length > 0, `ACTING_READ_EMPTY_${act}`);
    for (const kind of read.kinds) {
      const spec = notificationKindSpec(kind);
      assert.ok(spec, `ACTING_READ_UNKNOWN_KIND_${act}_${kind}`);
      assert.equal(read.subject, spec.subject, `ACTING_READ_SUBJECT_${act}_${kind}`);
    }
  }
  for (const [reversal, read] of Object.entries(NOTIFICATION_REVERSAL_READS)) {
    assert.ok(read.kinds.length > 0, `REVERSAL_READ_EMPTY_${reversal}`);
    for (const kind of read.kinds) {
      const spec = notificationKindSpec(kind);
      assert.ok(spec, `REVERSAL_READ_UNKNOWN_KIND_${reversal}_${kind}`);
      const expectedSubject = reversal === "change-assignee" ? "request" : spec.subject;
      assert.equal(read.subject, expectedSubject, `REVERSAL_READ_SUBJECT_${reversal}_${kind}`);
      if (read.part !== null) assert.ok((spec.parts as readonly string[]).includes(read.part), `REVERSAL_READ_PART_${reversal}_${kind}`);
    }
  }
});

test("reversal reads: a reassignment reads every analyst-part kind the registry holds, so a later analyst kind fails here until it is covered (Orchestrator Confirmation)", () => {
  const analystKinds = NOTIFICATION_KINDS.filter((kind) => (notificationKindSpec(kind)?.parts as readonly string[] | undefined)?.includes("security-analyst"));
  assert.ok(analystKinds.length > 0);
  assert.deepEqual([...NOTIFICATION_REVERSAL_READS["change-assignee"].kinds].sort(), [...analystKinds].sort());
});

test("assumption delta: every kind's destination has its part's shape, and a requestor-part notification opens the Requestor's pages whoever raised the request (D-08, D-17)", () => {
  for (const kind of NOTIFICATION_KINDS) {
    const spec = notificationKindSpec(kind);
    assert.ok(spec);
    for (const part of spec.parts) {
      for (const facts of [factsFor(kind), null]) {
        const path = notificationDestination(row(kind, part, factsFor(kind)), facts === null ? null : parseNotificationFacts(kind, facts));
        assert.ok(path, `DESTINATION_MISSING_${kind}_${part}`);
        assert.ok(path.startsWith("/app/"), `DESTINATION_OUTSIDE_APP_${kind}_${part}`);
        assert.equal(path.startsWith("/app/review/"), part === "security-analyst", `DESTINATION_PART_SHAPE_${kind}_${part}`);
      }
    }
  }
  // A Security Analyst who raised a request is told as its Requestor: the destination reads the part told in, never
  // the recipient's actor class, so the same requestor-part row opens the Requestor's pages for them too.
  const analystRaised = row("note-added", "requestor", noteFacts(), {
    request: { documentId: "analyst-raised-request", requestNumber: "REQ-2026-0099", title: "Raised by an analyst", requestStatus: "submitted" },
  });
  assert.equal(notificationDestination(analystRaised, parseNotificationFacts("note-added", noteFacts())), "/app/requests/analyst-raised-request#note-note-document-id");
  assert.equal(projectNotification(analystRaised, PEOPLE)?.destination, "/app/requests/analyst-raised-request#note-note-document-id");

  // Decision 10, the first recorded exception: for a recipient who is a human Security Analyst, a response-requested in
  // the requestor or risk-owner part opens the analyst page at the response, because an analyst who takes part responds
  // there (Phase 17 D-27, D-37). Decision 11, the second: acceptance-requested, decision-voided and
  // executive-approval-requested in a decider's part open /app/review/assessments/{id}#your-decisions, the analyst-
  // participant panel (17.1-15). The third (2026-12-14): a recall, a point's answer or reply, and a return, told in a
  // participant part. Every other kind and part keeps its part's shape with the flag set.
  const BEFORE_RELEASE: ReadonlySet<string> = new Set(["acceptance-round-recalled", "contest-point-answered", "contest-point-replied", "assessment-returned"]);
  for (const kind of NOTIFICATION_KINDS) {
    const spec = notificationKindSpec(kind);
    assert.ok(spec);
    for (const part of spec.parts) {
      for (const facts of [factsFor(kind), null]) {
        const path = notificationDestination(row(kind, part, factsFor(kind)), facts === null ? null : parseNotificationFacts(kind, facts), { recipientIsHumanAnalyst: true });
        assert.ok(path, `ANALYST_DESTINATION_MISSING_${kind}_${part}`);
        if (kind === "response-requested") {
          assert.equal(path, "/app/review/assessments/assessment-document-id#your-response", `ANALYST_PARTICIPANT_DESTINATION_${part}`);
          continue;
        }
        // Decision 11 (Phase 17.1, extending decision 10): the decider kinds open the analyst-participant panel.
        if (DECIDER_KINDS.includes(kind)) {
          assert.equal(path, "/app/review/assessments/assessment-document-id#your-decisions", `ANALYST_DECIDER_DESTINATION_${kind}_${part}`);
          continue;
        }
        // The same exception for the other kinds told before release: the participant page reads as missing to an analyst.
        if (part !== "security-analyst" && BEFORE_RELEASE.has(kind)) {
          const anchor = kind === "assessment-returned" ? "#acceptance-round" : kind === "acceptance-round-recalled" || facts === null ? "" : "#point-3";
          assert.equal(path, `/app/review/assessments/assessment-document-id${anchor}`, `ANALYST_BEFORE_RELEASE_DESTINATION_${kind}_${part}`);
          assert.equal(notificationDestination({ ...row(kind, part, factsFor(kind)), assessment: null }, null, { recipientIsHumanAnalyst: true }),
            "/app/review/requests/request-document-id", `ANALYST_BEFORE_RELEASE_FALLBACK_${kind}_${part}`);
          continue;
        }
        assert.equal(path.startsWith("/app/review/"), part === "security-analyst", `ANALYST_DESTINATION_PART_SHAPE_${kind}_${part}`);
      }
    }
  }
  assert.equal(notificationDestination(analystRaised, parseNotificationFacts("note-added", noteFacts()), { recipientIsHumanAnalyst: true }),
    "/app/requests/analyst-raised-request#note-note-document-id", "ANALYST_RAISED_NOTE_READS_THE_FLAG");
  assert.equal(projectNotification(analystRaised, PEOPLE, { recipientIsHumanAnalyst: true })?.destination, "/app/requests/analyst-raised-request#note-note-document-id");
  // Decision 11, stated by name: each decider kind, in each decider part, for a human Security Analyst.
  for (const kind of ["acceptance-requested", "decision-voided", "executive-approval-requested"] as const) {
    for (const part of notificationKindSpec(kind)?.parts ?? []) {
      assert.equal(notificationDestination(row(kind, part, factsFor(kind)), parseNotificationFacts(kind, factsFor(kind)), { recipientIsHumanAnalyst: true }),
        "/app/review/assessments/assessment-document-id#your-decisions", `DECISION_11_${kind}_${part}`);
    }
  }
});

/* ------------------------------------------------------ Phase 17.1: the acceptance kinds ------------------------------------------------------ */

test("acceptance envelopes: each kind stores exactly its recorded ids and numbers, and the parser refuses an extra key or a string number (Phase 17.1 D-54)", () => {
  const built: Array<[string, Parameters<typeof buildNotificationFacts>[1], Record<string, unknown>]> = [
    ["acceptance-requested", { actorDocumentId: ACTOR, roundNumber: 2, riskCount: 2 }, ACCEPTANCE_FACTS["acceptance-requested"]],
    ["decision-voided", { actorDocumentId: ACTOR, roundNumber: 2, voidedCount: 3, newCount: 1 }, ACCEPTANCE_FACTS["decision-voided"]],
    ["decision-voided", { actorDocumentId: ACTOR, roundNumber: 2, voidedCount: 3, newCount: 0 }, { ...ACCEPTANCE_FACTS["decision-voided"], newCount: 0 }],
    ["executive-approval-requested", { actorDocumentId: ACTOR, roundNumber: 2, decisionId: DECISION }, ACCEPTANCE_FACTS["executive-approval-requested"]],
    ["decision-recorded", { actorDocumentId: ACTOR, roundNumber: 2, actCount: 2, allDecided: false }, ACCEPTANCE_FACTS["decision-recorded"]],
    ["decision-recorded", { actorDocumentId: ACTOR, roundNumber: 2, actCount: 1, allDecided: true }, { ...ACCEPTANCE_FACTS["decision-recorded"], actCount: 1, allDecided: true }],
    ["acceptance-round-recalled", { actorDocumentId: ACTOR, roundNumber: 2 }, roundFacts()],
    ["peer-approval-requested", { actorDocumentId: ACTOR }, actorFacts()],
    ["peer-approval-given", { actorDocumentId: ACTOR }, actorFacts()],
  ];
  for (const [kind, input, expected] of built) {
    assert.deepEqual(buildNotificationFacts(kind as never, input), expected, `ACCEPTANCE_ENVELOPE_${kind}`);
    assert.deepEqual(parseNotificationFacts(kind as never, expected), expected, `ACCEPTANCE_PARSED_${kind}`);
    assert.equal(parseNotificationFacts(kind as never, { ...expected, extra: 1 }), null, `ACCEPTANCE_EXTRA_KEY_${kind}`);
    assert.equal(parseNotificationFacts(kind as never, { ...expected, schemaVersion: 2 }), null, `ACCEPTANCE_VERSION_${kind}`);
  }
  const refused: Array<[string, () => unknown]> = [
    ["a string risk count", () => buildNotificationFacts("acceptance-requested", { actorDocumentId: ACTOR, roundNumber: 2, riskCount: "2" })],
    ["no risk count", () => buildNotificationFacts("acceptance-requested", { actorDocumentId: ACTOR, roundNumber: 2 })],
    ["a zero risk count", () => buildNotificationFacts("acceptance-requested", { actorDocumentId: ACTOR, roundNumber: 2, riskCount: 0 })],
    ["no round", () => buildNotificationFacts("acceptance-requested", { actorDocumentId: ACTOR, riskCount: 2 })],
    ["a negative new count", () => buildNotificationFacts("decision-voided", { actorDocumentId: ACTOR, roundNumber: 2, voidedCount: 1, newCount: -1 })],
    ["a zero voided count", () => buildNotificationFacts("decision-voided", { actorDocumentId: ACTOR, roundNumber: 2, voidedCount: 0, newCount: 1 })],
    ["a numeric decision id", () => buildNotificationFacts("executive-approval-requested", { actorDocumentId: ACTOR, roundNumber: 2, decisionId: 7 })],
    ["a 256-character decision id", () => buildNotificationFacts("executive-approval-requested", { actorDocumentId: ACTOR, roundNumber: 2, decisionId: LONG_ID })],
    ["a string all-decided", () => buildNotificationFacts("decision-recorded", { actorDocumentId: ACTOR, roundNumber: 2, actCount: 1, allDecided: "true" })],
    ["a fractional act count", () => buildNotificationFacts("decision-recorded", { actorDocumentId: ACTOR, roundNumber: 2, actCount: 1.5, allDecided: true })],
    ["a count on a peer kind", () => buildNotificationFacts("peer-approval-requested", { actorDocumentId: ACTOR, riskCount: 1 })],
    ["a round on a peer kind", () => buildNotificationFacts("peer-approval-given", { actorDocumentId: ACTOR, roundNumber: 1 })],
    ["a decision id on a round kind", () => buildNotificationFacts("acceptance-round-recalled", { actorDocumentId: ACTOR, roundNumber: 2, decisionId: DECISION })],
    ["a risk count on a response kind", () => buildNotificationFacts("response-requested", { actorDocumentId: ACTOR, roundNumber: 2, riskCount: 1 })],
  ];
  for (const [name, build] of refused) assert.throws(build, NotificationFactsError, `BUILDER_ACCEPTED_${name}`);
  const nulls: Array<[string, string, unknown]> = [
    ["a string risk count", "acceptance-requested", { ...ACCEPTANCE_FACTS["acceptance-requested"], riskCount: "2" }],
    ["a string round", "decision-voided", { ...ACCEPTANCE_FACTS["decision-voided"], roundNumber: "2" }],
    ["a string new count", "decision-voided", { ...ACCEPTANCE_FACTS["decision-voided"], newCount: "1" }],
    ["a missing decision id", "executive-approval-requested", roundFacts()],
    ["a numeric all-decided", "decision-recorded", { ...ACCEPTANCE_FACTS["decision-recorded"], allDecided: 1 }],
    ["a name beside the ids", "decision-recorded", { ...ACCEPTANCE_FACTS["decision-recorded"], deciderName: "Riley" }],
    ["a round on a peer kind", "peer-approval-requested", roundFacts()],
  ];
  for (const [name, kind, value] of nulls) assert.equal(parseNotificationFacts(kind as never, value), null, `PARSER_ACCEPTED_${name}`);
});

test("acceptance wording: the decider kinds name the part asked, never the analyst (17.1-UI-SPEC §10; UI-D20)", () => {
  for (const part of ["requestor", "risk-owner", "executive-approver"]) {
    assert.deepEqual(sentences("acceptance-requested", part), {
      named: `A Security Analyst asked you to decide 2 risks: ${ASSESSMENT_RECORD}`,
      partNamed: `A Security Analyst asked you to decide 2 risks: ${ASSESSMENT_RECORD}`,
      recordLevel: `Decision requested: ${ASSESSMENT_RECORD}`,
    }, `ACCEPTANCE_REQUESTED_${part}`);
    assert.deepEqual(sentences("decision-voided", part), {
      named: `A change in round 2 means you need to decide 3 risks again: ${ASSESSMENT_RECORD}`,
      partNamed: `A change in round 2 means you need to decide 3 risks again: ${ASSESSMENT_RECORD}`,
      recordLevel: `Decision needed again: ${ASSESSMENT_RECORD}`,
    }, `DECISION_VOIDED_${part}`);
    assert.deepEqual(sentences("acceptance-round-recalled", part), {
      named: `A Security Analyst recalled acceptance round 2: ${ASSESSMENT_RECORD}`,
      partNamed: `A Security Analyst recalled acceptance round 2: ${ASSESSMENT_RECORD}`,
      recordLevel: `Acceptance round recalled: ${ASSESSMENT_RECORD}`,
    }, `ROUND_RECALLED_${part}`);
    for (const kind of ["acceptance-requested", "decision-voided", "acceptance-round-recalled"]) {
      assert.equal(String(notificationSentence(row(kind, part, factsFor(kind)), PEOPLE)).includes("Bob Doe"), false, `DECIDER_SENTENCE_NAMES_THE_ANALYST_${kind}_${part}`);
    }
  }
  // One risk reads in the singular.
  assert.equal(notificationSentence(row("acceptance-requested", "risk-owner", { ...ACCEPTANCE_FACTS["acceptance-requested"], riskCount: 1 }), NOBODY),
    `A Security Analyst asked you to decide 1 risk: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("decision-voided", "requestor", { ...ACCEPTANCE_FACTS["decision-voided"], roundNumber: 4, voidedCount: 1 }), NOBODY),
    `A change in round 4 means you need to decide 1 risk again: ${ASSESSMENT_RECORD}`);
});

test("acceptance wording: an executive approver reads the owner's act, worded from the decision it waits on (17.1-UI-SPEC §10)", () => {
  const forAct = (requested: "approval" | "decision" | null) => ({ decision: { requested, deciderPart: null } });
  assert.equal(notificationSentence(row("executive-approval-requested", "executive-approver", factsFor("executive-approval-requested"), forAct("approval")), PEOPLE),
    `Bob Doe recorded a decision for your approval: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("executive-approval-requested", "executive-approver", factsFor("executive-approval-requested"), forAct("decision")), PEOPLE),
    `Bob Doe proposed a decision for you to decide: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("executive-approval-requested", "executive-approver", factsFor("executive-approval-requested"), forAct("approval")), NOBODY),
    `A risk owner asked for your approval as executive approver: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("executive-approval-requested", "executive-approver", factsFor("executive-approval-requested"), forAct("decision")), NOBODY),
    `A risk owner asked for your decision as executive approver: ${ASSESSMENT_RECORD}`);
  // Without the decision it waits on, the request reads at the record level, never a guessed act.
  for (const overrides of [forAct(null), {}]) {
    assert.equal(notificationSentence(row("executive-approval-requested", "executive-approver", factsFor("executive-approval-requested"), overrides), PEOPLE),
      `Executive approval requested: ${ASSESSMENT_RECORD}`);
  }
  assert.equal(notificationSentence(row("executive-approval-requested", "executive-approver", { schemaVersion: 2 }, forAct("approval")), PEOPLE),
    `Executive approval requested: ${ASSESSMENT_RECORD}`);
});

test("acceptance wording: the analyst kinds name the decider, the assignee and the peer, and say when every risk is decided (17.1-UI-SPEC §10)", () => {
  assert.equal(notificationSentence(row("decision-recorded", "security-analyst", factsFor("decision-recorded")), PEOPLE),
    `Bob Doe recorded 2 decisions: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("decision-recorded", "security-analyst", { ...ACCEPTANCE_FACTS["decision-recorded"], actCount: 1, allDecided: true }), PEOPLE),
    `Bob Doe recorded 1 decision, and every risk is now decided: ${ASSESSMENT_RECORD}`);
  const byPart = (deciderPart: "risk-owner" | "executive-approver" | null) => ({ decision: { requested: null, deciderPart } });
  assert.equal(notificationSentence(row("decision-recorded", "security-analyst", factsFor("decision-recorded"), byPart("risk-owner")), NOBODY),
    `A risk owner recorded 2 decisions: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("decision-recorded", "security-analyst", { ...ACCEPTANCE_FACTS["decision-recorded"], allDecided: true }, byPart("executive-approver")), NOBODY),
    `An executive approver recorded 2 decisions, and every risk is now decided: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("decision-recorded", "security-analyst", factsFor("decision-recorded"), byPart(null)), NOBODY), `Decisions recorded: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("decision-recorded", "security-analyst", { schemaVersion: 2 }), PEOPLE), `Decisions recorded: ${ASSESSMENT_RECORD}`);
  assert.deepEqual(sentences("peer-approval-requested", "security-analyst"), {
    named: `Bob Doe asked you to approve a risk assessment: ${ASSESSMENT_RECORD}`,
    partNamed: `A Security Analyst asked you to approve a risk assessment: ${ASSESSMENT_RECORD}`,
    recordLevel: `Peer approval requested: ${ASSESSMENT_RECORD}`,
  });
  assert.deepEqual(sentences("peer-approval-given", "security-analyst"), {
    named: `Bob Doe approved a risk assessment as the second Security Analyst: ${ASSESSMENT_RECORD}`,
    partNamed: `A second Security Analyst approved a risk assessment: ${ASSESSMENT_RECORD}`,
    recordLevel: `Peer approval given: ${ASSESSMENT_RECORD}`,
  });
});

test("acceptance destinations: a decider opens their decisions, an analyst the round, the peer approval or review and submit (17.1-UI-SPEC §10)", () => {
  for (const kind of ["acceptance-requested", "decision-voided"]) {
    for (const part of ["requestor", "risk-owner", "executive-approver"]) {
      assert.equal(destination(kind, part, factsFor(kind)), "/app/assessments/asmt%26id%203#your-decisions", `DECIDER_${kind}_${part}`);
      assert.equal(destination(kind, part, null), "/app/assessments/asmt%26id%203#your-decisions", `DECIDER_FAILED_ENVELOPE_${kind}_${part}`);
    }
  }
  assert.equal(destination("executive-approval-requested", "executive-approver", factsFor("executive-approval-requested")), "/app/assessments/asmt%26id%203#your-decisions");
  for (const part of ["requestor", "risk-owner", "executive-approver"]) {
    assert.equal(destination("acceptance-round-recalled", part, roundFacts()), "/app/assessments/asmt%26id%203", `RECALLED_${part}`);
    assert.equal(destination("assessment-released", part, actorFacts()), "/app/assessments/asmt%26id%203", `RELEASED_${part}`);
  }
  assert.equal(destination("decision-recorded", "security-analyst", factsFor("decision-recorded")), "/app/review/assessments/asmt%26id%203#acceptance-round");
  assert.equal(destination("peer-approval-requested", "security-analyst", actorFacts()), "/app/review/assessments/asmt%26id%203#peer-approval");
  assert.equal(destination("peer-approval-given", "security-analyst", actorFacts()), "/app/review/assessments/asmt%26id%203#review-and-submit");
  // A row without its assessment falls back to the request page of the part; for a human analyst decider, the analyst's.
  const missing: Partial<NotificationRow> = { ...ENCODED_IDS, assessment: null };
  assert.equal(destination("acceptance-requested", "risk-owner", factsFor("acceptance-requested"), missing), "/app/requests/req%20id%2F1");
  assert.equal(destination("decision-recorded", "security-analyst", factsFor("decision-recorded"), missing), "/app/review/requests/req%20id%2F1");
  assert.equal(notificationDestination(row("decision-voided", "requestor", factsFor("decision-voided"), missing), null, { recipientIsHumanAnalyst: true }), "/app/review/requests/req%20id%2F1");
  // Not told in these parts: no sentence and no destination.
  for (const [kind, part] of [["executive-approval-requested", "risk-owner"], ["decision-recorded", "requestor"], ["peer-approval-requested", "executive-approver"], ["acceptance-requested", "security-analyst"]]) {
    assert.equal(destination(kind, part, factsFor(kind)), null, `DESTINATION_${kind}_${part}`);
    assert.equal(notificationSentence(row(kind, part, factsFor(kind)), PEOPLE), null, `SENTENCE_${kind}_${part}`);
  }
});

/* ------------------------------------------------------- Phase 17.2: the contest kinds ------------------------------------------------------- */

/** A row's read-time contest context (the target, the reply's author part, the sender's part), never stored. */
function withContest(contest: Record<string, unknown> | null): Partial<NotificationRow> {
  return { contest } as unknown as Partial<NotificationRow>;
}

/* 17.2-UI-SPEC pilot amendment 3: a person whose display name is blank after trimming has no name to show. */
const BLANK: ReadonlyMap<string, Person> = new Map([[ACTOR, { documentId: ACTOR, displayName: " " }]]);

const CONTEST_TARGET = "RSK-2026-0001 · Treatment plan";
const PARTICIPANT_PARTS_TOLD = ["requestor", "risk-owner", "executive-approver"] as const;

test("contest envelopes: each kind stores exactly its recorded ids and numbers, and the builder and the parser refuse a name, free text or any other value (Phase 17.2 D-17, D-18; T-17.2-29)", () => {
  const inputs: Readonly<Record<string, Record<string, unknown>>> = {
    "contest-point-raised": { actorDocumentId: ACTOR, roundNumber: 2, pointNumber: 3 },
    "contest-point-answered": { actorDocumentId: ACTOR, pointNumber: 3, entrySequence: 4, answerOutcome: "kept" },
    "contest-point-replied": { actorDocumentId: ACTOR, pointNumber: 3, entrySequence: 5 },
    "assessment-returned": { actorDocumentId: ACTOR, roundNumber: 2 },
  };
  for (const [kind, input] of Object.entries(inputs)) {
    assert.deepEqual(buildNotificationFacts(kind as never, input as never), CONTEST_FACTS[kind], `CONTEST_ENVELOPE_${kind}`);
    assert.deepEqual(parseNotificationFacts(kind as never, CONTEST_FACTS[kind]), CONTEST_FACTS[kind], `CONTEST_PARSED_${kind}`);
    // A name, a title or the point's text never enters the envelope: the builder refuses an unknown value outright.
    for (const extra of [{ actorName: "Bob Doe" }, { reason: "The plan owner is wrong" }, { body: "Agreed." }, { targetLabel: CONTEST_TARGET }]) {
      assert.throws(() => buildNotificationFacts(kind as never, { ...input, ...extra } as never), NotificationFactsError, `CONTEST_BUILDER_ACCEPTED_${kind}_${Object.keys(extra)[0]}`);
      assert.equal(parseNotificationFacts(kind as never, { ...CONTEST_FACTS[kind], ...extra }), null, `CONTEST_PARSER_ACCEPTED_${kind}_${Object.keys(extra)[0]}`);
    }
  }
  const answered = (overrides: Record<string, unknown>) => () => buildNotificationFacts("contest-point-answered" as never, { ...inputs["contest-point-answered"], ...overrides } as never);
  const refused: Array<[string, () => unknown]> = [
    ["a raise without its point", () => buildNotificationFacts("contest-point-raised" as never, { actorDocumentId: ACTOR, roundNumber: 2 } as never)],
    ["a raise without its round", () => buildNotificationFacts("contest-point-raised" as never, { actorDocumentId: ACTOR, pointNumber: 3 } as never)],
    ["point 0", () => buildNotificationFacts("contest-point-raised" as never, { actorDocumentId: ACTOR, roundNumber: 2, pointNumber: 0 } as never)],
    ["a string point", () => buildNotificationFacts("contest-point-raised" as never, { actorDocumentId: ACTOR, roundNumber: 2, pointNumber: "3" } as never)],
    ["a fractional point", () => buildNotificationFacts("contest-point-replied" as never, { actorDocumentId: ACTOR, pointNumber: 1.5, entrySequence: 2 } as never)],
    ["a reply without its entry", () => buildNotificationFacts("contest-point-replied" as never, { actorDocumentId: ACTOR, pointNumber: 3 } as never)],
    ["entry 0", () => buildNotificationFacts("contest-point-replied" as never, { actorDocumentId: ACTOR, pointNumber: 3, entrySequence: 0 } as never)],
    ["a round on a reply", () => buildNotificationFacts("contest-point-replied" as never, { actorDocumentId: ACTOR, pointNumber: 3, entrySequence: 5, roundNumber: 2 } as never)],
    ["an outcome on a reply", () => buildNotificationFacts("contest-point-replied" as never, { actorDocumentId: ACTOR, pointNumber: 3, entrySequence: 5, answerOutcome: "kept" } as never)],
    ["an outcome outside the closed pair", answered({ answerOutcome: "accepted" })],
    ["an outcome as free text", answered({ answerOutcome: "kept, because the owner is right" })],
    ["an answer without its outcome", answered({ answerOutcome: undefined })],
    ["an answer without its entry", answered({ entrySequence: undefined })],
    ["a point on a return", () => buildNotificationFacts("assessment-returned" as never, { actorDocumentId: ACTOR, roundNumber: 2, pointNumber: 3 } as never)],
    ["a return without its round", () => buildNotificationFacts("assessment-returned" as never, { actorDocumentId: ACTOR } as never)],
    ["a point on an actor kind", () => buildNotificationFacts("assessment-released", { actorDocumentId: ACTOR, pointNumber: 3 } as never)],
    ["a point on a note kind", () => buildNotificationFacts("note-added", { actorDocumentId: ACTOR, note: { documentId: NOTE, sequence: 7 }, pointNumber: 3 } as never)],
  ];
  for (const [name, build] of refused) assert.throws(build, NotificationFactsError, `CONTEST_BUILDER_ACCEPTED_${name}`);
  const nulls: Array<[string, string, unknown]> = [
    ["a string point", "contest-point-raised", { ...CONTEST_FACTS["contest-point-raised"], pointNumber: "3" }],
    ["a missing point", "contest-point-replied", { schemaVersion: 1, actorDocumentId: ACTOR, entrySequence: 5 }],
    ["an outcome outside the pair", "contest-point-answered", { ...CONTEST_FACTS["contest-point-answered"], answerOutcome: "Kept" }],
    ["a reply's envelope on an answer", "contest-point-answered", CONTEST_FACTS["contest-point-replied"]],
    ["a raise's envelope on a return", "assessment-returned", CONTEST_FACTS["contest-point-raised"]],
    ["schemaVersion 2", "contest-point-raised", { ...CONTEST_FACTS["contest-point-raised"], schemaVersion: 2 }],
  ];
  for (const [name, kind, value] of nulls) assert.equal(parseNotificationFacts(kind as never, value), null, `CONTEST_PARSER_ACCEPTED_${name}`);
});

test("contest wording: a raise names the raiser and the target to the assigned analyst, else the part, else the record (17.2-UI-SPEC §10)", () => {
  const target = withContest({ targetLabel: CONTEST_TARGET, authorPart: null, senderPart: null });
  assert.equal(notificationSentence(row("contest-point-raised", "security-analyst", factsFor("contest-point-raised"), target), PEOPLE),
    `Bob Doe raised contest point 3 on ${CONTEST_TARGET}: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("contest-point-raised", "security-analyst", factsFor("contest-point-raised"), target), NOBODY),
    `A participant raised a contest point: ${ASSESSMENT_RECORD}`);
  // Without the point's target to show, the raise reads its part-named form, never an empty target.
  for (const overrides of [{}, withContest(null), withContest({ targetLabel: null, authorPart: null, senderPart: null })]) {
    assert.equal(notificationSentence(row("contest-point-raised", "security-analyst", factsFor("contest-point-raised"), overrides), PEOPLE),
      `A participant raised a contest point: ${ASSESSMENT_RECORD}`, "RAISE_WITHOUT_ITS_TARGET");
  }
  assert.equal(notificationSentence(row("contest-point-raised", "security-analyst", { schemaVersion: 2 }, target), PEOPLE), `Contest point raised: ${ASSESSMENT_RECORD}`);
});

test("contest wording: an answer tells the raiser the point and its outcome and never names the analyst (17.2-UI-SPEC §10; 19.1 UI-D6)", () => {
  for (const part of PARTICIPANT_PARTS_TOLD) {
    assert.equal(notificationSentence(row("contest-point-answered", part, factsFor("contest-point-answered")), PEOPLE),
      `A Security Analyst answered your contest point 3 (Kept): ${ASSESSMENT_RECORD}`, `ANSWERED_KEPT_${part}`);
    assert.equal(notificationSentence(row("contest-point-answered", part, { ...CONTEST_FACTS["contest-point-answered"], answerOutcome: "changed" }), PEOPLE),
      `A Security Analyst answered your contest point 3 (Changed): ${ASSESSMENT_RECORD}`, `ANSWERED_CHANGED_${part}`);
    assert.equal(notificationSentence(row("contest-point-answered", part, { schemaVersion: 2 }), PEOPLE), `Contest point answered: ${ASSESSMENT_RECORD}`, `ANSWERED_RECORD_${part}`);
    assert.equal(String(notificationSentence(row("contest-point-answered", part, factsFor("contest-point-answered")), PEOPLE)).includes("Bob Doe"), false, `ANSWER_NAMES_THE_ANALYST_${part}`);
  }
});

test("contest wording: a reply names its author to an analyst, and to a participant only when the author took part; an analyst author is never named to a participant (17.2-UI-SPEC §10)", () => {
  const byParticipant = withContest({ targetLabel: null, authorPart: "participant", senderPart: null });
  const byAnalyst = withContest({ targetLabel: null, authorPart: "security-analyst", senderPart: null });
  const unknown = withContest({ targetLabel: null, authorPart: null, senderPart: null });
  const replied = (part: string, overrides: Partial<NotificationRow>, people: ReadonlyMap<string, Person>) =>
    notificationSentence(row("contest-point-replied", part, factsFor("contest-point-replied"), overrides), people);
  assert.equal(replied("security-analyst", byParticipant, PEOPLE), `Bob Doe replied to contest point 3: ${ASSESSMENT_RECORD}`);
  assert.equal(replied("security-analyst", byAnalyst, PEOPLE), `Bob Doe replied to contest point 3: ${ASSESSMENT_RECORD}`);
  assert.equal(replied("security-analyst", byParticipant, NOBODY), `A participant replied to contest point 3: ${ASSESSMENT_RECORD}`);
  assert.equal(replied("security-analyst", byAnalyst, NOBODY), `A Security Analyst replied to contest point 3: ${ASSESSMENT_RECORD}`);
  assert.equal(replied("security-analyst", unknown, NOBODY), `New reply on a contest point: ${ASSESSMENT_RECORD}`);
  for (const part of PARTICIPANT_PARTS_TOLD) {
    assert.equal(replied(part, byParticipant, PEOPLE), `Bob Doe replied to contest point 3: ${ASSESSMENT_RECORD}`, `REPLY_BY_PARTICIPANT_${part}`);
    assert.equal(replied(part, byAnalyst, PEOPLE), `A Security Analyst replied to contest point 3: ${ASSESSMENT_RECORD}`, `REPLY_BY_ANALYST_${part}`);
    assert.equal(replied(part, byParticipant, NOBODY), `A participant replied to contest point 3: ${ASSESSMENT_RECORD}`, `REPLY_BY_PARTICIPANT_NAMELESS_${part}`);
    // Not knowing who wrote it, a participant's line never risks the analyst's name: it reads at the record level.
    assert.equal(replied(part, unknown, PEOPLE), `New reply on a contest point: ${ASSESSMENT_RECORD}`, `REPLY_UNKNOWN_AUTHOR_${part}`);
    assert.equal(replied(part, {}, PEOPLE), `New reply on a contest point: ${ASSESSMENT_RECORD}`, `REPLY_NO_CONTEXT_${part}`);
  }
  assert.equal(notificationSentence(row("contest-point-replied", "risk-owner", { schemaVersion: 2 }, byParticipant), PEOPLE), `New reply on a contest point: ${ASSESSMENT_RECORD}`);
});

test("contest wording: a return names its sender in every part, else the sender's part, else the record (17.2-UI-SPEC §10)", () => {
  const byOwner = withContest({ targetLabel: null, authorPart: null, senderPart: "risk-owner" });
  const byApprover = withContest({ targetLabel: null, authorPart: null, senderPart: "executive-approver" });
  for (const part of ["requestor", "security-analyst", "risk-owner", "executive-approver"]) {
    const returned = (overrides: Partial<NotificationRow>, people: ReadonlyMap<string, Person>) =>
      notificationSentence(row("assessment-returned", part, factsFor("assessment-returned"), overrides), people);
    assert.equal(returned(byOwner, PEOPLE), `Bob Doe sent the assessment back in acceptance round 2: ${ASSESSMENT_RECORD}`, `RETURNED_NAMED_${part}`);
    assert.equal(returned(byOwner, NOBODY), `A risk owner sent the assessment back: ${ASSESSMENT_RECORD}`, `RETURNED_BY_OWNER_${part}`);
    assert.equal(returned(byApprover, NOBODY), `An executive approver sent the assessment back: ${ASSESSMENT_RECORD}`, `RETURNED_BY_APPROVER_${part}`);
    assert.equal(returned({}, NOBODY), `Assessment sent back: ${ASSESSMENT_RECORD}`, `RETURNED_NO_CONTEXT_${part}`);
    assert.equal(notificationSentence(row("assessment-returned", part, { schemaVersion: 2 }, byOwner), PEOPLE), `Assessment sent back: ${ASSESSMENT_RECORD}`, `RETURNED_RECORD_${part}`);
  }
});

test("contest wording, nameless first (17.2-UI-SPEC pilot amendment 3): an actor whose display name is blank reads each kind's §10 part-named sentence, never an empty name", () => {
  const raised = notificationSentence(row("contest-point-raised", "security-analyst", factsFor("contest-point-raised"),
    withContest({ targetLabel: CONTEST_TARGET, authorPart: null, senderPart: null })), BLANK);
  assert.equal(raised, `A participant raised a contest point: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("contest-point-replied", "security-analyst", { ...CONTEST_FACTS["contest-point-replied"], pointNumber: 1 },
    withContest({ targetLabel: null, authorPart: "participant", senderPart: null })), BLANK), `A participant replied to contest point 1: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("contest-point-replied", "risk-owner", { ...CONTEST_FACTS["contest-point-replied"], pointNumber: 1 },
    withContest({ targetLabel: null, authorPart: "security-analyst", senderPart: null })), BLANK), `A Security Analyst replied to contest point 1: ${ASSESSMENT_RECORD}`);
  assert.equal(notificationSentence(row("assessment-returned", "security-analyst", factsFor("assessment-returned"),
    withContest({ targetLabel: null, authorPart: null, senderPart: "risk-owner" })), BLANK), `A risk owner sent the assessment back: ${ASSESSMENT_RECORD}`);
  for (const kind of ["contest-point-raised", "contest-point-answered", "contest-point-replied", "assessment-returned"]) {
    for (const part of notificationKindSpec(kind)?.parts ?? []) {
      const sentence = String(notificationSentence(row(kind, part, factsFor(kind), withContest({ targetLabel: CONTEST_TARGET, authorPart: "participant", senderPart: "risk-owner" })), BLANK));
      assert.equal(/^\s|\s\s|^ ?(raised|replied|sent)\b/u.test(sentence), false, `EMPTY_NAME_${kind}_${part}: ${sentence}`);
    }
  }
});

test("contest destinations: each kind opens the point or the assessment on its part's page, and a failed envelope opens the page without the anchor (17.2-UI-SPEC §10; D-18)", () => {
  assert.equal(destination("contest-point-raised", "security-analyst", factsFor("contest-point-raised")), "/app/review/assessments/asmt%26id%203#point-3");
  assert.equal(destination("contest-point-raised", "security-analyst", null), "/app/review/assessments/asmt%26id%203");
  for (const part of PARTICIPANT_PARTS_TOLD) {
    assert.equal(destination("contest-point-answered", part, factsFor("contest-point-answered")), "/app/assessments/asmt%26id%203#point-3", `ANSWERED_${part}`);
    assert.equal(destination("contest-point-replied", part, factsFor("contest-point-replied")), "/app/assessments/asmt%26id%203#point-3", `REPLIED_${part}`);
    assert.equal(destination("assessment-returned", part, factsFor("assessment-returned")), "/app/assessments/asmt%26id%203#acceptance-round", `RETURNED_${part}`);
    assert.equal(destination("contest-point-answered", part, null), "/app/assessments/asmt%26id%203", `ANSWERED_FAILED_ENVELOPE_${part}`);
    // The third analyst-participant exception (2026-12-14): the participant page reads as missing to a human Security
    // Analyst before release, so the point and the round open on the analyst page.
    for (const [kind, anchor] of [["contest-point-answered", "#point-3"], ["contest-point-replied", "#point-3"], ["assessment-returned", "#acceptance-round"]] as const) {
      assert.equal(notificationDestination(row(kind, part, factsFor(kind), ENCODED_IDS), parseNotificationFacts(kind, factsFor(kind)), { recipientIsHumanAnalyst: true }),
        `/app/review/assessments/asmt%26id%203${anchor}`, `HUMAN_ANALYST_${kind}_${part}`);
    }
    assert.equal(notificationDestination(row("contest-point-answered", part, factsFor("contest-point-answered"), ENCODED_IDS), null, { recipientIsHumanAnalyst: true }),
      "/app/review/assessments/asmt%26id%203", `HUMAN_ANALYST_FAILED_ENVELOPE_${part}`);
  }
  assert.equal(destination("contest-point-replied", "security-analyst", factsFor("contest-point-replied")), "/app/review/assessments/asmt%26id%203#point-3");
  assert.equal(destination("assessment-returned", "security-analyst", factsFor("assessment-returned")), "/app/review/assessments/asmt%26id%203#review-and-submit");
  const missing: Partial<NotificationRow> = { ...ENCODED_IDS, assessment: null };
  assert.equal(destination("contest-point-raised", "security-analyst", factsFor("contest-point-raised"), missing), "/app/review/requests/req%20id%2F1");
  assert.equal(destination("contest-point-answered", "risk-owner", factsFor("contest-point-answered"), missing), "/app/requests/req%20id%2F1");
  for (const [kind, part] of [["contest-point-raised", "risk-owner"], ["contest-point-raised", "requestor"], ["contest-point-answered", "security-analyst"]]) {
    assert.equal(destination(kind, part, factsFor(kind)), null, `CONTEST_DESTINATION_${kind}_${part}`);
    assert.equal(notificationSentence(row(kind, part, factsFor(kind)), PEOPLE), null, `CONTEST_SENTENCE_${kind}_${part}`);
  }
});

/* ------------------------------------------------- Phase 17.2: the three new recipient rules ------------------------------------------------- */

const BOB = "bob-document-id";
const SECOND = "second-analyst-document-id";
const JANE = "jane-document-id";
const OWNER = "risk-owner-document-id";
const APPROVER = "approver-document-id";
const INACTIVE = "inactive-document-id";

/**
 * A NotifyStrapi stand-in: the request names `assignedAnalyst` (or nobody), every user is an active person but
 * `inactive`, no user is a registered source service, and every notification written is kept in `created`.
 */
function notifyStub(assignedAnalyst: string | null): { strapi: NotifyStrapi; created: Array<Record<string, unknown>> } {
  const created: Array<Record<string, unknown>> = [];
  const query = { select: () => query, where: () => query, forUpdate: () => query, transacting: () => query, execute: async () => [] };
  const strapi = {
    documents: (uid: string) => ({
      findOne: async (params: { documentId: string }) => {
        if (uid === "api::csrm-assessment-request.csrm-assessment-request") {
          return { documentId: params.documentId, requestor: { documentId: JANE }, assignedAnalyst: assignedAnalyst === null ? null : { documentId: assignedAnalyst } };
        }
        if (uid === "api::idambox-user.idambox-user") {
          return { documentId: params.documentId, accountStatus: params.documentId === INACTIVE ? "inactive" : "active", roles: [] };
        }
        return null;
      },
      findMany: async () => [],
      create: async (params: { data: Record<string, unknown> }) => {
        created.push(params.data);
        return params.data;
      },
    }),
    db: {
      inTransaction: () => true,
      transaction: async <T>(work: (context: { trx: unknown }) => Promise<T>) => work({ trx: {} }),
      queryBuilder: () => query,
    },
  };
  return { strapi: strapi as unknown as NotifyStrapi, created };
}

const AT = new Date("2026-11-16T09:00:00.000Z");
const told = (created: ReadonlyArray<Record<string, unknown>>) => created.map((data) => [data.recipient, data.recipientPart]);

test("recipient rule contest-raiser: the raiser alone, in the part the event names; nobody when they no longer take part; refused without the raiser (Phase 17.2 D-17; F-W2)", async () => {
  const answered = (contestRaiser: unknown, actor = BOB) => ({
    kind: "contest-point-answered", actorDocumentId: actor, requestDocumentId: "request-document-id", assessmentDocumentId: "assessment-document-id",
    contest: { pointNumber: 2, entrySequence: 3, answerOutcome: "kept" }, contestRaiser, at: AT,
  }) as never;
  const one = notifyStub(BOB);
  assert.equal(await notifyCount(one.strapi, answered({ documentId: OWNER, part: "risk-owner" })), 1);
  assert.deepEqual(told(one.created), [[OWNER, "risk-owner"]]);
  assert.deepEqual(one.created[0].facts, { schemaVersion: 1, actorDocumentId: BOB, pointNumber: 2, entrySequence: 3, answerOutcome: "kept" });
  assert.equal(one.created[0].assessment, "assessment-document-id");
  const none = notifyStub(BOB);
  assert.equal(await notifyCount(none.strapi, answered(null)), 0, "A_FORMER_RAISER_WAS_TOLD");
  assert.equal(await notifyCount(notifyStub(BOB).strapi, answered({ documentId: INACTIVE, part: "requestor" })), 0, "AN_INACTIVE_RAISER_WAS_TOLD");
  assert.equal(await notifyCount(notifyStub(BOB).strapi, answered({ documentId: OWNER, part: "risk-owner" }, OWNER)), 0, "THE_ACTOR_WAS_TOLD");
  await assert.rejects(notify(notifyStub(BOB).strapi, answered(undefined)), NotificationServiceError, "ANSWER_WITHOUT_ITS_RAISER");
  await assert.rejects(notify(notifyStub(BOB).strapi, answered({ documentId: OWNER, part: "security-analyst" })), NotificationServiceError, "RAISER_IN_THE_ANALYST_PART");
  await assert.rejects(notify(notifyStub(BOB).strapi, { ...(answered({ documentId: OWNER, part: "risk-owner" }) as object), contest: { pointNumber: 2 } } as never),
    NotificationServiceError, "ANSWER_WITHOUT_ITS_ENTRY");
});

test("recipient rule contest-thread: the raiser in their part, the assigned analyst and every analyst who answered, each once and never the author (Phase 17.2 D-17; F-W2)", async () => {
  const replied = (actor: string, contestRaiser: unknown, answerers: unknown) => ({
    kind: "contest-point-replied", actorDocumentId: actor, requestDocumentId: "request-document-id", assessmentDocumentId: "assessment-document-id",
    contest: { pointNumber: 1, entrySequence: 4 }, contestRaiser, contestAnswererDocumentIds: answerers, at: AT,
  }) as never;
  const byJane = notifyStub(BOB);
  assert.equal(await notifyCount(byJane.strapi, replied(JANE, { documentId: OWNER, part: "risk-owner" }, [BOB, SECOND, JANE])), 3);
  assert.deepEqual(told(byJane.created), [[OWNER, "risk-owner"], [BOB, "security-analyst"], [SECOND, "security-analyst"]]);
  assert.deepEqual(byJane.created[0].facts, { schemaVersion: 1, actorDocumentId: JANE, pointNumber: 1, entrySequence: 4 });
  const byRaiser = notifyStub(BOB);
  assert.equal(await notifyCount(byRaiser.strapi, replied(OWNER, { documentId: OWNER, part: "risk-owner" }, [SECOND])), 2);
  assert.deepEqual(told(byRaiser.created), [[BOB, "security-analyst"], [SECOND, "security-analyst"]]);
  const unassigned = notifyStub(null);
  assert.equal(await notifyCount(unassigned.strapi, replied(BOB, null, [])), 0, "AN_UNASSIGNED_THREAD_WITHOUT_ITS_RAISER_TOLD_SOMEONE");
  await assert.rejects(notify(notifyStub(BOB).strapi, replied(JANE, { documentId: OWNER, part: "risk-owner" }, undefined)), NotificationServiceError, "REPLY_WITHOUT_ITS_ANSWERERS");
  await assert.rejects(notify(notifyStub(BOB).strapi, replied(JANE, { documentId: OWNER, part: "risk-owner" }, [""])), NotificationServiceError, "REPLY_WITH_AN_EMPTY_ANSWERER");
  await assert.rejects(notify(notifyStub(BOB).strapi, replied(JANE, undefined, [])), NotificationServiceError, "REPLY_WITHOUT_ITS_RAISER");
});

test("recipient rule returned-participants: the assigned analyst in the analyst part and every participant but the sender in their part (Phase 17.2 D-17; F-W2)", async () => {
  const returned = (participants: unknown) => ({
    kind: "assessment-returned", actorDocumentId: OWNER, requestDocumentId: "request-document-id", assessmentDocumentId: "assessment-document-id",
    roundNumber: 1, participants, at: AT,
  }) as never;
  const participants = [{ documentId: JANE, part: "requestor" }, { documentId: OWNER, part: "risk-owner" }, { documentId: APPROVER, part: "executive-approver" }];
  const assigned = notifyStub(BOB);
  assert.equal(await notifyCount(assigned.strapi, returned(participants)), 3);
  assert.deepEqual(told(assigned.created), [[BOB, "security-analyst"], [JANE, "requestor"], [APPROVER, "executive-approver"]]);
  assert.deepEqual(assigned.created[0].facts, { schemaVersion: 1, actorDocumentId: OWNER, roundNumber: 1 });
  const unassigned = notifyStub(null);
  assert.equal(await notifyCount(unassigned.strapi, returned(participants)), 2);
  assert.deepEqual(told(unassigned.created), [[JANE, "requestor"], [APPROVER, "executive-approver"]]);
  await assert.rejects(notify(notifyStub(BOB).strapi, returned(undefined)), NotificationServiceError, "RETURN_WITHOUT_ITS_PARTICIPANTS");
  await assert.rejects(notify(notifyStub(BOB).strapi, returned([{ documentId: SECOND, part: "security-analyst" }])), NotificationServiceError, "A_PARTICIPANT_IN_THE_ANALYST_PART");
});

/* ------------------------------------- Phase 20 (D-25; T-20-32): who may act, a person or the system ------------------------------------- */

/* The six system kinds, whose actor is null because no person acted; every other kind names who acted. */
const SYSTEM_KINDS: readonly string[] = [
  "treatment-due-soon", "treatment-overdue", "treatment-overdue-escalated", "decision-waiting", "decision-review-due", "assessment-review-due",
];

/* Each Phase 20 kind's well-formed envelope: calendar dates, counts, a nullable person and closed words. */
const PHASE20_FACTS: Readonly<Record<string, Record<string, unknown>>> = {
  "treatment-due-soon": { schemaVersion: 1, actorDocumentId: null, dueDate: "2026-12-10" },
  "treatment-overdue": { schemaVersion: 1, actorDocumentId: null, dueDate: "2026-11-30" },
  "treatment-overdue-escalated": { schemaVersion: 1, actorDocumentId: null, dueDate: "2026-11-30", treatmentOwnerDocumentId: "treatment-owner-document-id" },
  "decision-waiting": { schemaVersion: 1, actorDocumentId: null, roundNumber: 2, daysWaiting: 5 },
  "decision-review-due": { schemaVersion: 1, actorDocumentId: null, reviewDate: "2027-01-15", stage: "lead", subjectKind: "acceptance" },
  "assessment-review-due": { schemaVersion: 1, actorDocumentId: null, reviewDate: "2027-01-15" },
  "treatment-assigned": { schemaVersion: 1, actorDocumentId: ACTOR },
  "decision-review-not-confirmed": { schemaVersion: 1, actorDocumentId: ACTOR, reviewerPart: "executive-approver" },
};

/** Any kind's well-formed envelope, Phase 20's included. */
function anyKindFacts(kind: string): Record<string, unknown> {
  return kind in PHASE20_FACTS ? { ...PHASE20_FACTS[kind] } : factsFor(kind);
}

/** The writer's input that builds `facts`: the note travels as its id and sequence, and the version is the builder's. */
function inputOf(facts: Record<string, unknown>): Record<string, unknown> {
  const { schemaVersion: _version, noteDocumentId, noteSequence, ...rest } = facts;
  return noteDocumentId === undefined ? rest : { ...rest, note: { documentId: noteDocumentId, sequence: noteSequence } };
}

test("actor: the six system kinds, and only they, are the registry's system kinds (Phase 20 D-25; T-20-32)", () => {
  assert.deepEqual(NOTIFICATION_KINDS.filter((kind) => notificationKindSpec(kind)?.actor === "system"), SYSTEM_KINDS);
});

test("actor: the builder takes a null actor for a system kind alone, and refuses a person's id on a system kind and a null actor on a person kind (Phase 20 D-25; T-20-32)", () => {
  for (const kind of NOTIFICATION_KINDS) {
    const valid = anyKindFacts(kind);
    assert.deepEqual(buildNotificationFacts(kind, inputOf(valid) as never), valid, `VALID_REFUSED_${kind}`);
    if (SYSTEM_KINDS.includes(kind)) {
      assert.equal(valid.actorDocumentId, null, `SYSTEM_FIXTURE_NAMES_AN_ACTOR_${kind}`);
      for (const actor of [ACTOR, "", undefined]) {
        assert.throws(() => buildNotificationFacts(kind, { ...inputOf(valid), actorDocumentId: actor } as never), NotificationFactsError, `SYSTEM_KIND_TOOK_AN_ACTOR_${kind}_${String(actor)}`);
      }
    } else {
      assert.equal(valid.actorDocumentId, ACTOR, `PERSON_FIXTURE_NAMES_NOBODY_${kind}`);
      for (const actor of [null, undefined, ""]) {
        assert.throws(() => buildNotificationFacts(kind, { ...inputOf(valid), actorDocumentId: actor } as never), NotificationFactsError, `PERSON_KIND_TOOK_NO_ACTOR_${kind}_${String(actor)}`);
      }
    }
  }
});

test("actor: the parser reads a null actor for a system kind alone, and returns null for a person's id on a system kind or a null actor on a person kind (Phase 20 D-25; T-20-32)", () => {
  for (const kind of NOTIFICATION_KINDS) {
    const valid = anyKindFacts(kind);
    assert.deepEqual(parseNotificationFacts(kind, valid), valid, `VALID_NOT_READ_${kind}`);
    const swapped = { ...valid, actorDocumentId: SYSTEM_KINDS.includes(kind) ? ACTOR : null };
    assert.equal(parseNotificationFacts(kind, swapped), null, `${SYSTEM_KINDS.includes(kind) ? "SYSTEM_KIND_READ_AN_ACTOR" : "PERSON_KIND_READ_NO_ACTOR"}_${kind}`);
  }
});

test("actor: notify writes a system kind with a null actor and a person kind with its actor, and refuses each the other way, writing nothing (Phase 20 D-25; T-20-32)", async () => {
  const event = (kind: string, actorDocumentId: string | null) => {
    const facts = PHASE20_FACTS[kind];
    const { schemaVersion: _version, actorDocumentId: _actor, roundNumber, ...phase20 } = facts;
    const part = notificationKindSpec(kind)!.parts[0];
    return {
      kind, actorDocumentId, requestDocumentId: "request-document-id", riskDocumentId: "risk-document-id", assessmentDocumentId: "assessment-document-id",
      recipients: [{ userDocumentId: SECOND, part }], ...(roundNumber === undefined ? {} : { roundNumber }), phase20, at: AT,
    } as never;
  };
  for (const kind of Object.keys(PHASE20_FACTS)) {
    const system = SYSTEM_KINDS.includes(kind);
    const own = system ? null : BOB;
    const written = notifyStub(BOB);
    assert.equal(await notifyCount(written.strapi, event(kind, own)), 1, `NOT_WRITTEN_${kind}`);
    assert.deepEqual(written.created[0].facts, { ...PHASE20_FACTS[kind], actorDocumentId: own }, `FACTS_${kind}`);
    const refused = notifyStub(BOB);
    await assert.rejects(notify(refused.strapi, event(kind, system ? BOB : null)), NotificationServiceError, `${system ? "SYSTEM_KIND_TOOK_AN_ACTOR" : "PERSON_KIND_TOOK_NO_ACTOR"}_${kind}`);
    assert.deepEqual(refused.created, [], `REFUSED_BUT_WROTE_${kind}`);
  }
  // An earlier person kind is refused with no actor too: the new kinds widened nothing.
  const assigned = notifyStub(BOB);
  await assert.rejects(notify(assigned.strapi, { kind: "request-assigned", actorDocumentId: null, requestDocumentId: "request-document-id", assigneeDocumentId: SECOND, at: AT } as never),
    NotificationServiceError, "REQUEST_ASSIGNED_TOOK_NO_ACTOR");
  assert.deepEqual(assigned.created, [], "REQUEST_ASSIGNED_REFUSED_BUT_WROTE");
});
