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

/** The kind's facts for a well-formed envelope. */
function factsFor(kind: string): Record<string, unknown> {
  if (kind === "note-added") return noteFacts();
  if (kind in ACCEPTANCE_FACTS) return { ...ACCEPTANCE_FACTS[kind] };
  return ROUND_KINDS.includes(kind) ? roundFacts() : actorFacts();
}

/** The three kinds a decider is asked in, which open the analyst page for a human Security Analyst (decision 11). */
const DECIDER_KINDS: readonly string[] = ["acceptance-requested", "decision-voided", "executive-approval-requested"];

/* ---------------------------------------------------------------- the registry ---------------------------------------------------------------- */

test("registry: exactly the fourteen kinds and the four parts, under the approved content type (D-08, D-11; Phase 17 D-57; Phase 17.1 D-54)", () => {
  assert.equal(NOTIFICATION_UID, "api::csrm-notification.csrm-notification");
  assert.deepEqual([...NOTIFICATION_KINDS], [
    "request-assigned", "questionnaire-released", "questionnaire-submitted", "assessment-released", "note-added", "response-requested", "response-submitted",
    "acceptance-requested", "decision-voided", "executive-approval-requested", "decision-recorded", "acceptance-round-recalled",
    "peer-approval-requested", "peer-approval-given",
  ]);
  assert.deepEqual([...NOTIFICATION_PARTS], ["requestor", "security-analyst", "risk-owner", "executive-approver"]);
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
      kinds: ["request-assigned", "questionnaire-submitted", "note-added", "response-submitted", "decision-recorded", "peer-approval-requested", "peer-approval-given"],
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
  // participant panel (17.1-15). Every other kind and part keeps its part's shape with the flag set.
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
