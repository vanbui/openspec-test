import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { NOTIFICATION_UID } from "../src/api/csrm-notification/notification-kinds";
import { notify, type NotificationEvent } from "../src/api/csrm-notification/services/notification-service";
import { attachmentsPath } from "./helpers/attachment-http";
import { decideForReleaseAndClose, releaseThroughAcceptance, startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";
import { assessmentReleasedLead } from "../src/api/csrm-notification/services/notification-projection";

/*
 * Phase 19.1 (D-05, D-06, D-08, D-11, D-21, D-22; G-1; NOTIFY-01): the Phase 13 events that tell people, driven through
 * their own HTTP operations. The assignment tells the new assignee in its compare-and-set transaction and never the
 * person who acted; taking a request away reads the former assignee's waiting notifications on it; a note tells the
 * other part; and reading the thread reads the note notifications it covers. What each person is told is read back
 * through GET /api/v1/notifications as that person, and what is stored straight from the Document Service.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
type HarnessResponse = { status: number; body: Json };
type SeededRequest = { documentId: string; requestNumber: string; title: string };
type StoredNotification = { recipient: string | null; kind: unknown; part: unknown; readAt: unknown; notifiedAt: unknown; facts: unknown };

const LIST_PATH = "/api/v1/notifications?pageSize=50";
const SUMMARY_PATH = "/api/v1/notifications/summary";
const ASSIGNMENT_KEYS = ["actions", "assignedAt", "assignedBy", "assignee", "history", "ownRequest", "viewer"];

let sequence = 0;

function relation(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Json : null;
}

/** A submitted request raised by Jane (or Maya), seeded directly, unassigned. */
async function seedRequest(requestor: "owner" | "otherRequestor" = "owner"): Promise<SeededRequest> {
  const harness = await harnessPromise;
  sequence += 1;
  const requestNumber = `EVENTS-${String(sequence).padStart(3, "0")}`;
  const title = `Event request ${sequence}`;
  const documentId = await harness.createAssessmentRequestFixture({
    requestNumber,
    title,
    requestStatus: "submitted",
    requestor,
    submittedDate: "2026-10-01T00:00:00.000Z",
  });
  return { documentId, requestNumber, title };
}

/** One mounted request as `identity`, with its parsed body (an empty body reads as `{}`). */
async function call(identity: string, requestPath: string, init?: RequestInit): Promise<HarnessResponse> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: requestPath, identity, ...(init ? { init } : {}) });
  const text = await response.text();
  if (text.length === 0) return { status: response.status, body: {} };
  try {
    return { status: response.status, body: JSON.parse(text) as Json };
  } catch {
    return { status: response.status, body: { text } };
  }
}

function dataOf(response: HarnessResponse): Json {
  const data = relation(response.body.data);
  assert.ok(data, `NO_DATA_${response.status}: ${JSON.stringify(response.body).slice(0, 300)}`);
  return data;
}

/** PUT …/assignee as `identity`: the published body, the assignee seen last and the one named. */
async function changeAssignee(requestId: string, identity: string, data: { analyst: string | null; expectedAnalyst: string | null }): Promise<HarnessResponse> {
  return call(identity, `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/assignee`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ data }),
  });
}

/** What `identity` lists through GET /api/v1/notifications, every page, whose destination names one of `recordIds`. */
async function listedAbout(identity: string, ...recordIds: string[]): Promise<Json[]> {
  const items: Json[] = [];
  for (let page = 1, pageCount = 1; page <= pageCount; page += 1) {
    const response = await call(identity, `${LIST_PATH}&page=${page}`);
    assert.equal(response.status, 200, `LIST_${response.status}: ${JSON.stringify(response.body).slice(0, 300)}`);
    assert.ok(Array.isArray(response.body.data), "LIST_DATA_NOT_A_LIST");
    items.push(...response.body.data as Json[]);
    pageCount = Number(relation(relation(response.body.meta)?.pagination)?.pageCount ?? 0);
  }
  return items.filter((item) => {
    const path = String(item.destination).split("#")[0]!;
    return recordIds.some((id) => path.endsWith(`/${id}`));
  });
}

/** `identity`'s unread count, as GET /api/v1/notifications/summary answers it. */
async function unreadOf(identity: string): Promise<number> {
  const response = await call(identity, SUMMARY_PATH);
  assert.equal(response.status, 200, `SUMMARY_${response.status}`);
  const unread = dataOf(response).unread;
  assert.equal(typeof unread, "number", "SUMMARY_UNREAD_MISSING");
  return unread as number;
}

/** Every notification stored about the request, whoever it was told to, oldest first. */
async function storedOn(requestId: string): Promise<StoredNotification[]> {
  const harness = await harnessPromise;
  const rows = await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(NOTIFICATION_UID as never).findMany({
    filters: { assessmentRequest: { documentId: { $eq: requestId } } },
    populate: { recipient: { fields: ["documentId"] } },
    sort: ["id:asc"],
    limit: 1_000,
  } as never)) as unknown as Json[];
  return rows.map((row) => ({
    recipient: typeof relation(row.recipient)?.documentId === "string" ? relation(row.recipient)!.documentId as string : null,
    kind: row.kind,
    part: row.recipientPart,
    readAt: row.readAt ?? null,
    notifiedAt: row.notifiedAt,
    facts: row.facts,
  }));
}

test("tracer: Bob assigns a submitted request to the second analyst, who is told once, worded and linked; Bob, Jane and Maya are not (D-06, D-11)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();
  const secondBefore = await unreadOf(identities.secondAnalyst);
  const bobBefore = await unreadOf(identities.analyst);

  const response = await changeAssignee(request.documentId, identities.analyst, { analyst: users.secondAnalyst, expectedAnalyst: null });
  assert.equal(response.status, 200, `ASSIGN_${response.status}: ${JSON.stringify(response.body).slice(0, 300)}`);
  const assignment = dataOf(response);
  assert.deepEqual(Object.keys(assignment).sort(), ASSIGNMENT_KEYS, "ASSIGNMENT_RESPONSE_CHANGED");
  assert.deepEqual(assignment.assignee, { documentId: users.secondAnalyst, displayName: "Second Analyst" });

  const told = await listedAbout(identities.secondAnalyst, request.documentId);
  assert.equal(told.length, 1, "ASSIGNEE_NOT_TOLD_ONCE");
  assert.equal(told[0]!.kind, "request-assigned");
  assert.equal(told[0]!.readAt, null, "ASSIGNMENT_NOTIFICATION_NOT_UNREAD");
  assert.equal(told[0]!.sentence, `Bob Doe assigned you a request: ${request.requestNumber} · ${request.title}`, "ASSIGNMENT_SENTENCE");
  assert.equal(told[0]!.destination, `/app/review/requests/${request.documentId}`, "ASSIGNMENT_DESTINATION");
  assert.equal(await unreadOf(identities.secondAnalyst), secondBefore + 1, "ASSIGNEE_UNREAD_NOT_RAISED_BY_ONE");

  assert.equal(await unreadOf(identities.analyst), bobBefore, "ACTOR_TOLD_OF_THEIR_OWN_ASSIGNMENT");
  for (const identity of [identities.analyst, identities.owner, identities.otherRequestor]) {
    assert.deepEqual(await listedAbout(identity, request.documentId), [], `ASSIGNMENT_LISTED_FOR_${identity}`);
  }
  const stored = await storedOn(request.documentId);
  assert.deepEqual(stored.map(({ recipient, kind, part }) => ({ recipient, kind, part })),
    [{ recipient: users.secondAnalyst, kind: "request-assigned", part: "security-analyst" }], "ASSIGNMENT_STORED_FOR_ANOTHER_PERSON");
  // The assignment's own instant: the notification and the assignment facts carry one time.
  assert.equal(new Date(String(stored[0]!.notifiedAt)).toISOString(), assignment.assignedAt, "NOTIFIED_AT_IS_NOT_THE_ASSIGNMENT_TIME");
});

test("an analyst who picks a request up herself tells nobody, and naming the current assignee again writes nothing (D-06, D-11)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();

  const pickUp = await changeAssignee(request.documentId, identities.secondAnalyst, { analyst: users.secondAnalyst, expectedAnalyst: null });
  assert.equal(pickUp.status, 200, `PICK_UP_${pickUp.status}`);
  assert.deepEqual(await storedOn(request.documentId), [], "PICK_UP_TOLD_SOMEONE");
  assert.deepEqual(await listedAbout(identities.secondAnalyst, request.documentId), [], "PICK_UP_LISTED");

  const noOp = await changeAssignee(request.documentId, identities.analyst, { analyst: users.secondAnalyst, expectedAnalyst: users.secondAnalyst });
  assert.equal(noOp.status, 200, `NO_OP_${noOp.status}`);
  assert.deepEqual(await storedOn(request.documentId), [], "NO_OP_TOLD_SOMEONE");
});

test("a failed notification write fails the assignment and leaves its facts and log deep-equal, and a refused assignment writes no notification (D-05)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();
  const pickUp = await changeAssignee(request.documentId, identities.analyst, { analyst: users.analyst, expectedAnalyst: null });
  assert.equal(pickUp.status, 200, `PICK_UP_${pickUp.status}`);
  const before = await harness.getRequestAssignment(request.documentId);
  assert.equal(before?.assignedAnalyst, users.analyst, "PICK_UP_NOT_STORED");

  const failed = await harness.withDocumentWriteFailure(NOTIFICATION_UID, "create", 1, () => changeAssignee(
    request.documentId, identities.analyst, { analyst: users.secondAnalyst, expectedAnalyst: users.analyst },
  ));
  assert.equal(failed.status, 500, `ASSIGNMENT_SURVIVED_NOTIFICATION_FAILURE_${failed.status}`);
  assert.doesNotMatch(JSON.stringify(failed.body), /infrastructure detail/, "FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await harness.getRequestAssignment(request.documentId), before, "ASSIGNMENT_FACTS_CHANGED_BY_A_FAILED_ASSIGNMENT");
  assert.deepEqual(await storedOn(request.documentId), [], "NOTIFICATION_SURVIVED_A_FAILED_ASSIGNMENT");

  // A stale compare-and-set is refused before anything is written: no assignment change and no notification.
  const stale = await changeAssignee(request.documentId, identities.analyst, { analyst: users.secondAnalyst, expectedAnalyst: null });
  assert.equal(stale.status, 409, `STALE_${stale.status}`);
  assert.deepEqual(relation(relation(stale.body.error)?.details), { reason: "ASSIGNMENT_CHANGED" });
  assert.deepEqual(await harness.getRequestAssignment(request.documentId), before, "REFUSED_ASSIGNMENT_WROTE");
  assert.deepEqual(await storedOn(request.documentId), [], "REFUSED_ASSIGNMENT_TOLD_SOMEONE");
});

/*
 * D-21 and the Orchestrator Confirmation: an assignment change that takes a request away from an analyst (a
 * reassignment, an unassignment or the Undo of an assignment) reads, in its own transaction, every unread
 * security-analyst-part notification that analyst holds on that request, and nothing on any other request.
 */

const EARLIER = new Date("2026-09-30T08:00:00.000Z");

/** Runs `notify` for `event` inside one transaction, as an event's workflow does, and returns how many it wrote. */
async function notifyInTransaction(event: NotificationEvent): Promise<number> {
  const harness = await harnessPromise;
  // Phase 20 (D-25): notify returns the notifications it wrote; these tests count them.
  return (await harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(() => notify(backend as never, event)))).length;
}

/** Bob assigns `requestId` (unassigned) to the second analyst over HTTP. */
async function bobAssignsToSecond(requestId: string): Promise<void> {
  const harness = await harnessPromise;
  const response = await changeAssignee(requestId, harness.identities.analyst, { analyst: harness.users.secondAnalyst, expectedAnalyst: null });
  assert.equal(response.status, 200, `ASSIGN_${response.status}`);
}

/** The second analyst's notifications on the request and its questionnaire, as `{ kind, read }`, oldest first. */
async function secondAnalystHolds(...recordIds: string[]): Promise<Array<{ kind: unknown; read: boolean }>> {
  const harness = await harnessPromise;
  return (await listedAbout(harness.identities.secondAnalyst, ...recordIds))
    .reverse()
    .map((item) => ({ kind: item.kind, read: item.readAt !== null }));
}

test("Bob taking request A from the second analyst reads all three of her waiting notifications on A, and her assignment on B stays unread (D-21)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const requestA = await seedRequest();
  const requestB = await seedRequest();
  await bobAssignsToSecond(requestA.documentId);
  const { questionnaire } = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: requestA.documentId, released: true, answerState: "submitted" });
  assert.equal(await notifyInTransaction({
    kind: "questionnaire-submitted", actorDocumentId: users.owner, requestDocumentId: requestA.documentId, questionnaireDocumentId: questionnaire, at: EARLIER,
  }), 1, "SUBMISSION_NOT_TOLD");
  assert.equal(await notifyInTransaction({
    kind: "note-added", actorDocumentId: users.owner, requestDocumentId: requestA.documentId,
    note: { documentId: `eventsnote${requestA.requestNumber}`, sequence: 1, authorPart: "requestor" }, at: EARLIER,
  }), 1, "NOTE_NOT_TOLD");
  await bobAssignsToSecond(requestB.documentId);
  assert.equal((await secondAnalystHolds(requestA.documentId, questionnaire)).filter((row) => !row.read).length, 3, "A_NOT_WAITING_THREE");
  const unreadBefore = await unreadOf(identities.secondAnalyst);

  const takeOver = await changeAssignee(requestA.documentId, identities.analyst, { analyst: users.analyst, expectedAnalyst: users.secondAnalyst });
  assert.equal(takeOver.status, 200, `REASSIGN_${takeOver.status}`);

  const onA = await secondAnalystHolds(requestA.documentId, questionnaire);
  assert.equal(onA.length, 3, "READ_ROWS_LEFT_HER_LIST");
  assert.deepEqual(onA.filter((row) => !row.read), [], "FORMER_ASSIGNEE_STILL_HAS_UNREAD_ON_A");
  assert.deepEqual(await secondAnalystHolds(requestB.documentId), [{ kind: "request-assigned", read: false }], "REQUEST_B_READ_BY_A_CHANGE_ON_A");
  assert.equal(await unreadOf(identities.secondAnalyst), unreadBefore - 3, "UNREAD_NOT_DROPPED_BY_THREE");
  // The reversal read writes `readAt` only: every row on A is still hers, in her part, of its own kind.
  assert.deepEqual((await storedOn(requestA.documentId)).map(({ recipient, kind, part }) => ({ recipient, kind, part })), [
    { recipient: users.secondAnalyst, kind: "request-assigned", part: "security-analyst" },
    { recipient: users.secondAnalyst, kind: "questionnaire-submitted", part: "security-analyst" },
    { recipient: users.secondAnalyst, kind: "note-added", part: "security-analyst" },
  ], "REVERSAL_CHANGED_MORE_THAN_THE_READ_TIME");
});

test("Bob moving a request from the second analyst to a third is one event: the former has nothing unread on it and the new assignee holds one unread request-assigned, at the reassignment's instant (D-11, D-21)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const third = await harness.createUserFixture({
    email: "third-analyst@events.test", username: "third-analyst", displayName: "Third Analyst", accountStatus: "active", roles: ["Security Analyst"],
  });
  const thirdIdentity = "third-analyst";
  harness.registerTestIdentity(thirdIdentity, third);
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  assert.equal(await notifyInTransaction({
    kind: "note-added", actorDocumentId: users.owner, requestDocumentId: request.documentId,
    note: { documentId: `eventsnote${request.requestNumber}`, sequence: 1, authorPart: "requestor" }, at: EARLIER,
  }), 1, "NOTE_NOT_TOLD");
  assert.equal((await secondAnalystHolds(request.documentId)).filter((row) => !row.read).length, 2, "FORMER_NOT_WAITING_TWO");
  const thirdBefore = await unreadOf(thirdIdentity);
  const bobBefore = await unreadOf(identities.analyst);

  const moved = await changeAssignee(request.documentId, identities.analyst, { analyst: third, expectedAnalyst: users.secondAnalyst });
  assert.equal(moved.status, 200, `REASSIGN_${moved.status}: ${JSON.stringify(moved.body).slice(0, 300)}`);
  const assignedAt = dataOf(moved).assignedAt;
  assert.equal(typeof assignedAt, "string", "ASSIGNMENT_TIME_NOT_RETURNED");

  assert.deepEqual((await secondAnalystHolds(request.documentId)).filter((row) => !row.read), [], "FORMER_ASSIGNEE_STILL_HAS_UNREAD");
  const told = await listedAbout(thirdIdentity, request.documentId);
  assert.deepEqual(told.map((item) => [item.kind, item.readAt]), [["request-assigned", null]], "NEW_ASSIGNEE_NOT_TOLD_ONCE");
  assert.equal(told[0]!.sentence, `Bob Doe assigned you a request: ${request.requestNumber} · ${request.title}`, "NEW_ASSIGNEE_SENTENCE");
  assert.equal(await unreadOf(thirdIdentity), thirdBefore + 1, "NEW_ASSIGNEE_UNREAD_NOT_RAISED_BY_ONE");
  assert.equal(await unreadOf(identities.analyst), bobBefore, "ACTOR_TOLD_OF_THEIR_OWN_REASSIGNMENT");

  // One event, one instant: the former assignee's rows are read, and the new assignee told, at the assignment's time.
  const stored = await storedOn(request.documentId);
  assert.deepEqual(stored.map(({ recipient, kind, readAt }) => ({ recipient, kind, read: readAt !== null })), [
    { recipient: users.secondAnalyst, kind: "request-assigned", read: true },
    { recipient: users.secondAnalyst, kind: "note-added", read: true },
    { recipient: third, kind: "request-assigned", read: false },
  ], "REASSIGNMENT_STORED_WRONG");
  for (const row of stored.slice(0, 2)) assert.equal(new Date(String(row.readAt)).toISOString(), assignedAt, "FORMER_READ_AT_IS_NOT_THE_REASSIGNMENT_TIME");
  assert.equal(new Date(String(stored[2]!.notifiedAt)).toISOString(), assignedAt, "NEW_NOTIFIED_AT_IS_NOT_THE_REASSIGNMENT_TIME");
});

test("unassigning, or undoing an assignment straight away, leaves the former assignee nothing unread on the request; a later assignment tells her once more (D-21)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;

  const unassigned = await seedRequest();
  await bobAssignsToSecond(unassigned.documentId);
  assert.equal(await notifyInTransaction({
    kind: "note-added", actorDocumentId: users.owner, requestDocumentId: unassigned.documentId,
    note: { documentId: `eventsnote${unassigned.requestNumber}`, sequence: 1, authorPart: "requestor" }, at: EARLIER,
  }), 1, "NOTE_NOT_TOLD");
  const unassign = await changeAssignee(unassigned.documentId, identities.analyst, { analyst: null, expectedAnalyst: users.secondAnalyst });
  assert.equal(unassign.status, 200, `UNASSIGN_${unassign.status}`);
  const afterUnassign = (await secondAnalystHolds(unassigned.documentId)).sort((left, right) => String(left.kind).localeCompare(String(right.kind)));
  assert.deepEqual(afterUnassign, [
    { kind: "note-added", read: true },
    { kind: "request-assigned", read: true },
  ], "UNASSIGN_LEFT_HER_UNREAD");

  // Assigned to her again: exactly one new unread assignment beside the read history.
  await bobAssignsToSecond(unassigned.documentId);
  const again = await secondAnalystHolds(unassigned.documentId);
  assert.equal(again.length, 3, "REASSIGNMENT_NOT_TOLD_ONCE");
  assert.deepEqual(again.filter((row) => !row.read), [{ kind: "request-assigned", read: false }], "REASSIGNMENT_NOT_THE_ONE_UNREAD");

  const undone = await seedRequest();
  await bobAssignsToSecond(undone.documentId);
  const undo = await changeAssignee(undone.documentId, identities.analyst, { analyst: null, expectedAnalyst: users.secondAnalyst });
  assert.equal(undo.status, 200, `UNDO_${undo.status}`);
  assert.deepEqual(await secondAnalystHolds(undone.documentId), [{ kind: "request-assigned", read: true }], "UNDO_LEFT_HER_UNREAD");
  assert.deepEqual((await storedOn(undone.documentId)).map(({ recipient }) => recipient), [users.secondAnalyst], "UNDO_TOLD_SOMEONE");
});

/*
 * D-08, D-11 and D-22 (docs/contract-gaps/phase-13-request-notes.md "Phase 19.1 amendment"): a note tells the other
 * part in the posting transaction, never its author, and nobody for a Requestor-part note while the request is
 * unassigned; marking the thread read through note N reads the reader's note notifications through N, and reading a
 * notification never moves the note read state. A file uploaded with a note adds no notification (Phase 14 D-17).
 */

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend.
const VENDOR_PACK = readFileSync(path.resolve(__dirname, "..", "..", "..", "tests", "fixtures", "attachments", "vendor-security-pack.pdf"));

/** POST …/notes as `identity`; returns the note's documentId and sequence. */
async function postNote(requestId: string, identity: string, body: string): Promise<{ documentId: string; sequence: number }> {
  const response = await call(identity, `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/notes`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { body } }),
  });
  assert.equal(response.status, 200, `NOTE_${response.status}: ${JSON.stringify(response.body).slice(0, 300)}`);
  const note = dataOf(response);
  return { documentId: String(note.documentId), sequence: Number(note.sequence) };
}

/** POST …/notes/read as `identity` through `throughNoteId`; returns the answer's data. */
async function markNotesRead(requestId: string, identity: string, throughNoteId: string): Promise<Json> {
  const response = await call(identity, `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/notes/read`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { throughNoteId } }),
  });
  assert.equal(response.status, 200, `NOTES_READ_${response.status}`);
  return dataOf(response);
}

/** The note notifications stored about the request, as `{ recipient, part, note, sequence, read }`, oldest first. */
async function noteNotificationsOn(requestId: string): Promise<Array<{ recipient: string | null; part: unknown; note: unknown; sequence: unknown; read: boolean }>> {
  return (await storedOn(requestId))
    .filter((row) => row.kind === "note-added")
    .map((row) => ({
      recipient: row.recipient,
      part: row.part,
      note: relation(row.facts)?.noteDocumentId,
      sequence: relation(row.facts)?.noteSequence,
      read: row.readAt !== null,
    }));
}

/** A submitted request raised by `requestorDocumentId` (an analyst, or the service identity), seeded directly. */
async function seedRequestRaisedBy(requestorDocumentId: string): Promise<SeededRequest> {
  const harness = await harnessPromise;
  sequence += 1;
  const requestNumber = `EVENTS-${String(sequence).padStart(3, "0")}`;
  const title = `Event request ${sequence}`;
  const documentId = await harness.createFixtureDocument(REQUEST_UID, {
    requestNumber, title, requestStatus: "submitted", requestor: requestorDocumentId, submittedDate: "2026-10-01T00:00:00.000Z",
  });
  return { documentId, requestNumber, title };
}

test("a note tells the other part: Jane's tells the assignee, the assignee's reply tells Jane, a colleague's tells Jane only, and no author is told (D-08, D-11)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  const record = `${request.requestNumber} · ${request.title}`;

  const janeNote = await postNote(request.documentId, identities.owner, "The vendor's support team is offshore.");
  const toSecond = (await listedAbout(identities.secondAnalyst, request.documentId)).filter((item) => item.kind === "note-added");
  assert.equal(toSecond.length, 1, "ASSIGNEE_NOT_TOLD_OF_JANES_NOTE");
  assert.equal(toSecond[0]!.sentence, `Jane Doe added a note to a request: ${record}`, "JANE_NOTE_SENTENCE");
  assert.equal(toSecond[0]!.destination, `/app/review/requests/${request.documentId}#note-${janeNote.documentId}`, "JANE_NOTE_DESTINATION");
  assert.equal(toSecond[0]!.readAt, null);

  const reply = await postNote(request.documentId, identities.secondAnalyst, "Which country is the team in?");
  const toJane = (await listedAbout(identities.owner, request.documentId)).filter((item) => item.kind === "note-added");
  assert.equal(toJane.length, 1, "JANE_NOT_TOLD_OF_THE_REPLY");
  assert.equal(toJane[0]!.sentence, `Second Analyst added a note to a request: ${record}`, "REPLY_SENTENCE");
  assert.equal(toJane[0]!.destination, `/app/requests/${request.documentId}#note-${reply.documentId}`, "REPLY_DESTINATION");

  const colleague = await postNote(request.documentId, identities.analyst, "Is access brokered through the PAM vault?");
  assert.deepEqual(await noteNotificationsOn(request.documentId), [
    { recipient: users.secondAnalyst, part: "security-analyst", note: janeNote.documentId, sequence: 1, read: false },
    { recipient: users.owner, part: "requestor", note: reply.documentId, sequence: 2, read: false },
    { recipient: users.owner, part: "requestor", note: colleague.documentId, sequence: 3, read: false },
  ], "NOTE_TOLD_THE_WRONG_PEOPLE");
  for (const identity of [identities.analyst, identities.otherRequestor]) {
    assert.deepEqual((await listedAbout(identity, request.documentId)).filter((item) => item.kind === "note-added"), [], `NOTE_LISTED_FOR_${identity}`);
  }
});

test("a Requestor's note on an unassigned request tells nobody (D-06)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequest();
  await postNote(request.documentId, harness.identities.owner, "Nobody holds this request yet.");
  assert.deepEqual(await storedOn(request.documentId), [], "UNASSIGNED_NOTE_TOLD_SOMEONE");
});

test("on a request Bob raised, his note is in the requestor part and tells the assignee, and her reply tells Bob as its Requestor (D-08)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequestRaisedBy(users.analyst);
  const pickUp = await changeAssignee(request.documentId, identities.secondAnalyst, { analyst: users.secondAnalyst, expectedAnalyst: null });
  assert.equal(pickUp.status, 200, `PICK_UP_${pickUp.status}`);

  const bobNote = await postNote(request.documentId, identities.analyst, "My own vendor request: the contract renews next month.");
  const reply = await postNote(request.documentId, identities.secondAnalyst, "Thanks, Bob. I will review it this week.");
  assert.deepEqual(await noteNotificationsOn(request.documentId), [
    { recipient: users.secondAnalyst, part: "security-analyst", note: bobNote.documentId, sequence: 1, read: false },
    { recipient: users.analyst, part: "requestor", note: reply.documentId, sequence: 2, read: false },
  ], "REQUESTING_ANALYST_NOTES_TOLD_THE_WRONG_PART");
  const toBob = await listedAbout(identities.analyst, request.documentId);
  assert.deepEqual(toBob.map((item) => [item.kind, item.destination]), [["note-added", `/app/requests/${request.documentId}#note-${reply.documentId}`]], "BOB_NOT_TOLD_AS_REQUESTOR");
});

test("marking the thread read through note 2 reads the reader's note notifications for notes 1 and 2 only, and reading a notification never moves the note read state (D-22)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  const notes: Array<{ documentId: string; sequence: number }> = [];
  for (const body of ["First thing.", "Second thing.", "Third thing."]) notes.push(await postNote(request.documentId, identities.owner, body));

  const state = await markNotesRead(request.documentId, identities.secondAnalyst, notes[1]!.documentId);
  assert.equal(state.lastReadSequence, 2);
  assert.deepEqual((await noteNotificationsOn(request.documentId)).map(({ sequence, read }) => ({ sequence, read })), [
    { sequence: 1, read: true },
    { sequence: 2, read: true },
    { sequence: 3, read: false },
  ], "NOTE_READ_DID_NOT_READ_EXACTLY_THROUGH_2");
  assert.deepEqual((await secondAnalystHolds(request.documentId)).filter((row) => row.kind === "request-assigned"),
    [{ kind: "request-assigned", read: false }], "NOTE_READ_READ_THE_ASSIGNMENT");

  // Reading note 3's notification directly leaves the thread's read state at 2.
  const third = (await listedAbout(identities.secondAnalyst, request.documentId))
    .find((item) => String(item.destination).endsWith(`#note-${notes[2]!.documentId}`));
  assert.ok(third, "THIRD_NOTE_NOTIFICATION_NOT_LISTED");
  const marked = await call(identities.secondAnalyst, "/api/v1/notifications/read", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { ids: [third.documentId], read: true } }),
  });
  assert.equal(marked.status, 200, `MARK_${marked.status}`);
  const states = (await harness.listRequestNoteReadStates(request.documentId)).filter((row) => row.reader === users.secondAnalyst);
  assert.deepEqual(states.map((row) => row.lastReadSequence), [2], "NOTIFICATION_READ_MOVED_THE_NOTE_READ_STATE");

  // A note notification written after the read state passed its note is still read by a mark through an earlier note.
  assert.equal(await notifyInTransaction({
    kind: "note-added", actorDocumentId: users.owner, requestDocumentId: request.documentId,
    note: { documentId: notes[0]!.documentId, sequence: 1, authorPart: "requestor" }, at: EARLIER,
  }), 1, "LATE_NOTE_NOTIFICATION_NOT_WRITTEN");
  assert.equal((await markNotesRead(request.documentId, identities.secondAnalyst, notes[0]!.documentId)).lastReadSequence, 2, "READ_STATE_MOVED_BACK");
  assert.deepEqual((await noteNotificationsOn(request.documentId)).filter((row) => !row.read), [], "EARLIER_NOTE_NOTIFICATION_LEFT_UNREAD");
});

test("a failed notification write fails the note and leaves no note; a file uploaded with a note adds no notification (D-05; Phase 14 D-17)", async () => {
  const harness = await harnessPromise;
  const { identities } = harness;
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  const before = await storedOn(request.documentId);

  const failed = await harness.withDocumentWriteFailure(NOTIFICATION_UID, "create", 1, () => call(
    identities.owner, `/api/v1/assessment_requests/${encodeURIComponent(request.documentId)}/notes`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { body: "This note must not survive." } }) },
  ));
  assert.equal(failed.status, 500, `NOTE_SURVIVED_NOTIFICATION_FAILURE_${failed.status}`);
  assert.deepEqual(await harness.listRequestNotes(request.documentId), [], "NOTE_LEFT_BY_A_FAILED_POST");
  assert.deepEqual(await storedOn(request.documentId), before, "NOTIFICATION_LEFT_BY_A_FAILED_POST");

  const note = await postNote(request.documentId, identities.owner, "The vendor's security pack is attached.");
  const afterNote = await storedOn(request.documentId);
  assert.equal(afterNote.length, before.length + 1, "NOTE_NOT_TOLD_ONCE");
  const form = new FormData();
  form.set("file", new File([VENDOR_PACK], "vendor-security-pack.pdf"));
  form.set("noteId", note.documentId);
  const uploaded = await call(identities.owner, attachmentsPath(request.documentId), { method: "POST", body: form });
  assert.equal(uploaded.status, 201, `UPLOAD_${uploaded.status}: ${JSON.stringify(uploaded.body).slice(0, 300)}`);
  assert.deepEqual(await storedOn(request.documentId), afterNote, "UPLOAD_ADDED_A_NOTIFICATION");
});

test("G-1: on a request the service identity raised, the assignee's note tells nobody, and no notification in this file names the service identity", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequestRaisedBy(users.serviceAnalystAgent);
  const pickUp = await changeAssignee(request.documentId, identities.secondAnalyst, { analyst: users.secondAnalyst, expectedAnalyst: null });
  assert.equal(pickUp.status, 200, `PICK_UP_${pickUp.status}`);
  await postNote(request.documentId, identities.secondAnalyst, "A question for the automated requestor.");
  assert.deepEqual(await storedOn(request.documentId), [], "SERVICE_IDENTITY_REQUEST_TOLD_SOMEONE");
  assert.deepEqual(await harness.getNotifications(users.serviceAnalystAgent), [], "SERVICE_IDENTITY_HOLDS_A_NOTIFICATION");
});

/*
 * Phase 19.1 (D-05, D-06, D-08, D-11; G-1): releasing a questionnaire tells the request's Requestor in the release's
 * own transaction, in the requestor part even when the Requestor is a Security Analyst, never the releasing analyst,
 * and nobody when the request was raised by the service identity.
 */

type SeededQuestionnaire = { documentId: string; questionnaireNumber: string; title: string; question: string };

/** An unreleased questionnaire with one active question (a draft answer) on `requestId`, ready for an analyst to release. */
async function unreleasedQuestionnaireOn(requestId: string): Promise<SeededQuestionnaire> {
  const harness = await harnessPromise;
  const { questionnaire, question } = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: requestId, released: false, answerState: "draft" });
  const stored = relation(await harness.getQuestionnaire(questionnaire));
  assert.ok(stored, "QUESTIONNAIRE_FIXTURE_MISSING");
  assert.ok(question, "QUESTION_FIXTURE_MISSING");
  return { documentId: questionnaire, questionnaireNumber: String(stored.questionnaireNumber), title: String(stored.title), question };
}

/** POST …/release as `identity`, with no body. */
async function releaseAs(questionnaireId: string, identity: string): Promise<HarnessResponse> {
  return call(identity, `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}/release`, { method: "POST" });
}

test("tracer: Bob's release of Jane's questionnaire tells Jane once, worded and linked; Bob, Maya and the second analyst are not (D-08, D-11)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();
  const questionnaire = await unreleasedQuestionnaireOn(request.documentId);
  const janeBefore = await unreadOf(identities.owner);
  const bobBefore = await unreadOf(identities.analyst);

  const released = await releaseAs(questionnaire.documentId, identities.analyst);
  assert.equal(released.status, 200, `RELEASE_${released.status}: ${JSON.stringify(released.body).slice(0, 300)}`);
  const releasedAt = relation(dataOf(released).release)?.releasedAt;
  assert.equal(typeof releasedAt, "string", "RELEASE_FACT_NOT_RETURNED");

  const told = await listedAbout(identities.owner, questionnaire.documentId);
  assert.equal(told.length, 1, "REQUESTOR_NOT_TOLD_OF_THE_RELEASE_ONCE");
  assert.equal(told[0]!.kind, "questionnaire-released");
  assert.equal(told[0]!.readAt, null, "RELEASE_NOTIFICATION_NOT_UNREAD");
  assert.equal(told[0]!.sentence,
    `A Security Analyst released a questionnaire for you to answer: ${questionnaire.questionnaireNumber} · ${questionnaire.title}`, "RELEASE_SENTENCE");
  assert.equal(told[0]!.destination, `/app/questionnaires/${questionnaire.documentId}`, "RELEASE_DESTINATION");
  assert.equal(await unreadOf(identities.owner), janeBefore + 1, "REQUESTOR_UNREAD_NOT_RAISED_BY_ONE");

  assert.equal(await unreadOf(identities.analyst), bobBefore, "RELEASING_ANALYST_TOLD");
  for (const identity of [identities.analyst, identities.secondAnalyst, identities.otherRequestor]) {
    assert.deepEqual(await listedAbout(identity, questionnaire.documentId, request.documentId), [], `RELEASE_LISTED_FOR_${identity}`);
  }
  const stored = await storedOn(request.documentId);
  assert.deepEqual(stored.map(({ recipient, kind, part }) => ({ recipient, kind, part })),
    [{ recipient: users.owner, kind: "questionnaire-released", part: "requestor" }], "RELEASE_STORED_FOR_ANOTHER_PERSON");
  // The release's own instant: the notification and the release fact carry one time.
  assert.equal(new Date(String(stored[0]!.notifiedAt)).toISOString(), releasedAt, "NOTIFIED_AT_IS_NOT_THE_RELEASE_TIME");
});

test("a questionnaire on a request Bob raised, released by the second analyst, tells Bob as its Requestor (D-08)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequestRaisedBy(users.analyst);
  const questionnaire = await unreleasedQuestionnaireOn(request.documentId);

  const released = await releaseAs(questionnaire.documentId, identities.secondAnalyst);
  assert.equal(released.status, 200, `RELEASE_${released.status}: ${JSON.stringify(released.body).slice(0, 300)}`);

  const toBob = await listedAbout(identities.analyst, questionnaire.documentId);
  assert.deepEqual(toBob.map((item) => [item.kind, item.destination]),
    [["questionnaire-released", `/app/questionnaires/${questionnaire.documentId}`]], "REQUESTING_ANALYST_NOT_TOLD_AS_REQUESTOR");
  assert.deepEqual((await storedOn(request.documentId)).map(({ recipient, kind, part }) => ({ recipient, kind, part })),
    [{ recipient: users.analyst, kind: "questionnaire-released", part: "requestor" }], "REQUESTING_ANALYST_TOLD_IN_THE_WRONG_PART");
  assert.deepEqual(await listedAbout(identities.secondAnalyst, questionnaire.documentId, request.documentId), [], "RELEASING_ANALYST_TOLD");
});

test("G-1: a questionnaire on a request the service identity raised, released by Bob, tells nobody (D-06)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequestRaisedBy(users.serviceAnalystAgent);
  const questionnaire = await unreleasedQuestionnaireOn(request.documentId);

  const released = await releaseAs(questionnaire.documentId, identities.analyst);
  assert.equal(released.status, 200, `RELEASE_${released.status}: ${JSON.stringify(released.body).slice(0, 300)}`);
  assert.deepEqual(await storedOn(request.documentId), [], "SERVICE_IDENTITY_RELEASE_TOLD_SOMEONE");
  assert.deepEqual(await harness.getNotifications(users.serviceAnalystAgent), [], "SERVICE_IDENTITY_HOLDS_A_NOTIFICATION");
});

test("a failed notification write fails the release and leaves its release facts and governance log deep-equal (D-05)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();
  const questionnaire = await unreleasedQuestionnaireOn(request.documentId);
  const before = await harness.getQuestionnaire(questionnaire.documentId);

  const failed = await harness.withDocumentWriteFailure(NOTIFICATION_UID, "create", 1, () => releaseAs(questionnaire.documentId, identities.analyst));
  assert.equal(failed.status, 500, `RELEASE_SURVIVED_NOTIFICATION_FAILURE_${failed.status}`);
  assert.doesNotMatch(JSON.stringify(failed.body), /infrastructure detail/, "FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await harness.getQuestionnaire(questionnaire.documentId), before, "RELEASE_FACTS_CHANGED_BY_A_FAILED_RELEASE");
  assert.deepEqual(await storedOn(request.documentId), [], "NOTIFICATION_SURVIVED_A_FAILED_RELEASE");

  // The questionnaire is still releasable, and the release then tells Jane once.
  const released = await releaseAs(questionnaire.documentId, identities.analyst);
  assert.equal(released.status, 200, `RELEASE_AFTER_FAILURE_${released.status}`);
  assert.deepEqual((await storedOn(request.documentId)).map(({ recipient, kind }) => ({ recipient, kind })),
    [{ recipient: users.owner, kind: "questionnaire-released" }], "RELEASE_AFTER_FAILURE_NOT_TOLD_ONCE");
});

/*
 * Phase 19.1 (D-11, D-13, D-20, D-21; success criterion 4): the Requestor's submission tells the request's assigned
 * analyst and reads the Requestor's own release notification; a return to analyst review reads the release and the
 * submission, and a return of the answers to draft (by either party) reads the submission, each in its own
 * transaction, because that work no longer waits. A release after a return shows exactly one new notification.
 */

type ReadState = { recipient: string | null; kind: unknown; read: boolean };

const JSON_POST = { method: "POST", headers: { "content-type": "application/json" } } as const;

/** POST …/return_to_review as `identity`, with its mandatory reason. */
async function returnToReviewAs(questionnaireId: string, identity: string): Promise<HarnessResponse> {
  return call(identity, `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}/return_to_review`, {
    ...JSON_POST, body: JSON.stringify({ reason: "The questions need another look." }),
  });
}

/** POST …/submit as `identity`, submitting the answers already saved. */
async function submitAs(questionnaireId: string, identity: string): Promise<HarnessResponse> {
  return call(identity, `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}/submit`, { method: "POST" });
}

/** POST …/revert_to_draft as `identity`, with its mandatory reason. */
async function revertAs(questionnaireId: string, identity: string): Promise<HarnessResponse> {
  return call(identity, `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}/revert_to_draft`, {
    ...JSON_POST, body: JSON.stringify({ reason: "One answer needs correcting." }),
  });
}

/** Bob releases a fresh questionnaire on `requestId`; Jane (its Requestor) is then told of it. */
async function releasedQuestionnaireOn(requestId: string): Promise<SeededQuestionnaire> {
  const harness = await harnessPromise;
  const questionnaire = await unreleasedQuestionnaireOn(requestId);
  const released = await releaseAs(questionnaire.documentId, harness.identities.analyst);
  assert.equal(released.status, 200, `RELEASE_${released.status}: ${JSON.stringify(released.body).slice(0, 300)}`);
  return questionnaire;
}

/** Every notification stored about the request, as `{ recipient, kind, read }`, oldest first. */
async function readStatesOn(requestId: string): Promise<ReadState[]> {
  return (await storedOn(requestId)).map(({ recipient, kind, readAt }) => ({ recipient, kind, read: readAt !== null }));
}

test("success criterion 4: returning the questionnaire to analyst review reads Jane's release and hides it; released again, she has exactly one new unread notification (D-13, D-21)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();
  const janeBefore = await unreadOf(identities.owner);
  const questionnaire = await releasedQuestionnaireOn(request.documentId);
  assert.equal(await unreadOf(identities.owner), janeBefore + 1, "RELEASE_NOT_COUNTED");

  const returned = await returnToReviewAs(questionnaire.documentId, identities.analyst);
  assert.equal(returned.status, 200, `RETURN_${returned.status}: ${JSON.stringify(returned.body).slice(0, 300)}`);
  assert.deepEqual(await listedAbout(identities.owner, questionnaire.documentId), [], "RETURNED_RELEASE_STILL_LISTED");
  assert.equal(await unreadOf(identities.owner), janeBefore, "RETURNED_RELEASE_STILL_COUNTED");
  assert.deepEqual(await readStatesOn(request.documentId),
    [{ recipient: users.owner, kind: "questionnaire-released", read: true }], "RETURN_DID_NOT_READ_THE_RELEASE");

  const again = await releaseAs(questionnaire.documentId, identities.analyst);
  assert.equal(again.status, 200, `RELEASE_AGAIN_${again.status}`);
  const listed = await listedAbout(identities.owner, questionnaire.documentId);
  assert.equal(listed.length, 2, "BOTH_RELEASES_NOT_LISTED_ONCE_READABLE_AGAIN");
  assert.deepEqual(listed.map((item) => item.readAt === null), [true, false], "RELEASED_AGAIN_NOT_EXACTLY_ONE_NEW");
  assert.equal(await unreadOf(identities.owner), janeBefore + 1, "RELEASED_AGAIN_NOT_COUNTED_ONCE");
});

test("Jane's submit tells the assigned second analyst once, worded and linked, and reads her own release; Bob is not told, and on an unassigned request nobody is (D-11, D-20)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  const questionnaire = await releasedQuestionnaireOn(request.documentId);
  const secondBefore = await unreadOf(identities.secondAnalyst);
  const bobBefore = await unreadOf(identities.analyst);

  const submitted = await submitAs(questionnaire.documentId, identities.owner);
  assert.equal(submitted.status, 200, `SUBMIT_${submitted.status}: ${JSON.stringify(submitted.body).slice(0, 300)}`);
  const submittedAt = dataOf(submitted).submittedAt;
  assert.equal(typeof submittedAt, "string", "SUBMISSION_TIME_NOT_RETURNED");

  const toSecond = await listedAbout(identities.secondAnalyst, questionnaire.documentId);
  assert.equal(toSecond.length, 1, "ASSIGNED_ANALYST_NOT_TOLD_OF_THE_SUBMISSION_ONCE");
  assert.equal(toSecond[0]!.kind, "questionnaire-submitted");
  assert.equal(toSecond[0]!.readAt, null, "SUBMISSION_NOTIFICATION_NOT_UNREAD");
  assert.equal(toSecond[0]!.sentence,
    `Jane Doe submitted answers to a questionnaire: ${questionnaire.questionnaireNumber} · ${questionnaire.title}`, "SUBMISSION_SENTENCE");
  assert.equal(toSecond[0]!.destination, `/app/review/questionnaires/${questionnaire.documentId}`, "SUBMISSION_DESTINATION");
  assert.equal(await unreadOf(identities.secondAnalyst), secondBefore + 1, "ASSIGNED_ANALYST_UNREAD_NOT_RAISED_BY_ONE");
  assert.equal(await unreadOf(identities.analyst), bobBefore, "COLLEAGUE_TOLD_OF_THE_SUBMISSION");
  assert.deepEqual(await listedAbout(identities.analyst, questionnaire.documentId), [], "SUBMISSION_LISTED_FOR_BOB");
  assert.deepEqual((await listedAbout(identities.owner, questionnaire.documentId)).map((item) => [item.kind, item.readAt !== null]),
    [["questionnaire-released", true]], "SUBMIT_DID_NOT_READ_JANES_RELEASE");
  const stored = (await storedOn(request.documentId)).filter((row) => row.kind !== "request-assigned");
  assert.deepEqual(stored.map(({ recipient, kind, part, readAt }) => ({ recipient, kind, part, read: readAt !== null })), [
    { recipient: users.owner, kind: "questionnaire-released", part: "requestor", read: true },
    { recipient: users.secondAnalyst, kind: "questionnaire-submitted", part: "security-analyst", read: false },
  ], "SUBMISSION_STORED_FOR_THE_WRONG_PEOPLE");
  // The submission's own instant: the notification and the submitted answers carry one time.
  assert.equal(new Date(String(stored[1]!.notifiedAt)).toISOString(), submittedAt, "NOTIFIED_AT_IS_NOT_THE_SUBMISSION_TIME");

  const unassigned = await seedRequest();
  const unassignedQuestionnaire = await releasedQuestionnaireOn(unassigned.documentId);
  const unassignedSubmit = await submitAs(unassignedQuestionnaire.documentId, identities.owner);
  assert.equal(unassignedSubmit.status, 200, `UNASSIGNED_SUBMIT_${unassignedSubmit.status}`);
  assert.deepEqual(await readStatesOn(unassigned.documentId),
    [{ recipient: users.owner, kind: "questionnaire-released", read: true }], "UNASSIGNED_SUBMIT_TOLD_SOMEONE");
});

test("returning the answers to draft reads the assigned analyst's submission, whether Jane or the second analyst returns them; Jane's next submit tells her once more (D-21)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  for (const [reverter, label] of [[identities.owner, "JANE"], [identities.secondAnalyst, "SECOND_ANALYST"]] as const) {
    const request = await seedRequest();
    await bobAssignsToSecond(request.documentId);
    const questionnaire = await releasedQuestionnaireOn(request.documentId);
    const submitted = await submitAs(questionnaire.documentId, identities.owner);
    assert.equal(submitted.status, 200, `SUBMIT_${label}_${submitted.status}`);
    assert.deepEqual(await secondAnalystHolds(questionnaire.documentId), [{ kind: "questionnaire-submitted", read: false }], `SUBMISSION_NOT_WAITING_${label}`);

    const reverted = await revertAs(questionnaire.documentId, reverter);
    assert.equal(reverted.status, 200, `REVERT_${label}_${reverted.status}: ${JSON.stringify(reverted.body).slice(0, 300)}`);
    assert.deepEqual(await secondAnalystHolds(questionnaire.documentId), [{ kind: "questionnaire-submitted", read: true }], `REVERT_LEFT_THE_SUBMISSION_UNREAD_${label}`);
    assert.deepEqual((await readStatesOn(request.documentId)).filter((row) => row.kind !== "request-assigned"), [
      { recipient: users.owner, kind: "questionnaire-released", read: true },
      { recipient: users.secondAnalyst, kind: "questionnaire-submitted", read: true },
    ], `REVERT_CHANGED_THE_WRONG_ROWS_${label}`);

    if (reverter === identities.owner) {
      const again = await submitAs(questionnaire.documentId, identities.owner);
      assert.equal(again.status, 200, `SUBMIT_AGAIN_${again.status}`);
      assert.deepEqual(await secondAnalystHolds(questionnaire.documentId), [
        { kind: "questionnaire-submitted", read: true },
        { kind: "questionnaire-submitted", read: false },
      ], "SUBMITTED_AGAIN_NOT_EXACTLY_ONE_NEW");
    }
  }
});

/**
 * Runs `action` while every Document Service update of a question or a questionnaire first waits `ms`, so two clock
 * reads taken on either side of such a write fall on different milliseconds.
 */
async function withSlowQuestionnaireWrites<T>(ms: number, action: () => Promise<T>): Promise<T> {
  const harness = await harnessPromise;
  type Middleware = (context: { uid: string; action: string }, next: () => Promise<unknown>) => Promise<unknown>;
  const stop = await harness.withBackendFixture(async (backend: Core.Strapi) => (backend.documents as unknown as { use: (middleware: Middleware) => () => void })
    .use(async (context, next) => {
      if (context.action === "update" && (context.uid === "api::csrm-question.csrm-question" || context.uid === "api::csrm-questionnaire.csrm-questionnaire")) {
        await new Promise((resolve) => setTimeout(resolve, ms));
      }
      return next();
    }));
  try {
    return await action();
  } finally {
    stop();
  }
}

test("returning the answers to draft stamps one instant: the draft answers, revertedAt and the analyst's read submission carry the same time (D-21; the pilot's 19.1-06 ruling)", async () => {
  const harness = await harnessPromise;
  const { identities } = harness;
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  const questionnaire = await releasedQuestionnaireOn(request.documentId);
  const submitted = await submitAs(questionnaire.documentId, identities.owner);
  assert.equal(submitted.status, 200, `SUBMIT_${submitted.status}`);

  const reverted = await withSlowQuestionnaireWrites(15, () => revertAs(questionnaire.documentId, identities.owner));
  assert.equal(reverted.status, 200, `REVERT_${reverted.status}: ${JSON.stringify(reverted.body).slice(0, 300)}`);
  const stored = relation(await harness.getQuestionnaire(questionnaire.documentId));
  assert.ok(stored && stored.revertedAt, "REVERTED_AT_NOT_STORED");
  const revertedAt = new Date(String(stored.revertedAt)).toISOString();
  const answer = relation(relation(await harness.getQuestion(questionnaire.question))?.answer);
  assert.ok(answer && typeof answer.updatedAt === "string", "DRAFT_ANSWER_NOT_STORED");
  const submission = (await storedOn(request.documentId)).find((row) => row.kind === "questionnaire-submitted");
  assert.ok(submission && submission.readAt !== null, "REVERT_DID_NOT_READ_THE_SUBMISSION");
  assert.deepEqual({
    answers: new Date(answer.updatedAt).toISOString(),
    readAt: new Date(String(submission.readAt)).toISOString(),
  }, { answers: revertedAt, readAt: revertedAt }, "REVERT_STAMPED_MORE_THAN_ONE_INSTANT");
});

test("a save or submit with no resolved actor is refused 403 as the reversal is, with the answers, the request and every notification unchanged (D-05)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  const questionnaire = await releasedQuestionnaireOn(request.documentId);
  const questionBefore = await harness.getQuestion(questionnaire.question);
  const requestBefore = await harness.getRequest(request.documentId);
  const storedBefore = await storedOn(request.documentId);
  const noActor = undefined as unknown as string;

  assert.deepEqual(await harness.submitQuestionnaireServiceFixture(noActor, questionnaire.documentId),
    { status: 403, message: "CSRM questionnaire mutation is denied." }, "SUBMIT_WITHOUT_AN_ACTOR_NOT_REFUSED");
  const answers = { answers: [{ questionKey: String(relation(questionBefore)?.questionKey), value: "Changed without an actor." }] };
  assert.deepEqual(await harness.saveAnswersServiceFixture(noActor, questionnaire.documentId, answers),
    { status: 403, message: "CSRM questionnaire mutation is denied." }, "SAVE_WITHOUT_AN_ACTOR_NOT_REFUSED");
  assert.deepEqual(await harness.getQuestion(questionnaire.question), questionBefore, "ANSWER_CHANGED_WITHOUT_AN_ACTOR");
  assert.deepEqual(await harness.getRequest(request.documentId), requestBefore, "REQUEST_CHANGED_WITHOUT_AN_ACTOR");
  assert.deepEqual(await storedOn(request.documentId), storedBefore, "NOTIFICATIONS_CHANGED_WITHOUT_AN_ACTOR");
});

test("returning a submitted questionnaire to analyst review reads both Jane's release and the analyst's submission (D-21)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  const questionnaire = await releasedQuestionnaireOn(request.documentId);
  const submitted = await submitAs(questionnaire.documentId, identities.owner);
  assert.equal(submitted.status, 200, `SUBMIT_${submitted.status}`);
  // Jane marks her release notification unread again, so the return has both kinds waiting to read.
  const release = (await listedAbout(identities.owner, questionnaire.documentId)).find((item) => item.kind === "questionnaire-released");
  assert.ok(release, "RELEASE_NOT_LISTED");
  const unmarked = await call(identities.owner, "/api/v1/notifications/read", {
    ...JSON_POST, body: JSON.stringify({ data: { ids: [release.documentId], read: false } }),
  });
  assert.equal(unmarked.status, 200, `MARK_UNREAD_${unmarked.status}`);
  assert.deepEqual((await readStatesOn(request.documentId)).filter((row) => row.kind !== "request-assigned"), [
    { recipient: users.owner, kind: "questionnaire-released", read: false },
    { recipient: users.secondAnalyst, kind: "questionnaire-submitted", read: false },
  ], "BOTH_NOT_WAITING_BEFORE_THE_RETURN");
  const secondBefore = await unreadOf(identities.secondAnalyst);

  const returned = await returnToReviewAs(questionnaire.documentId, identities.analyst);
  assert.equal(returned.status, 200, `RETURN_${returned.status}: ${JSON.stringify(returned.body).slice(0, 300)}`);
  assert.deepEqual((await readStatesOn(request.documentId)).filter((row) => row.kind !== "request-assigned"), [
    { recipient: users.owner, kind: "questionnaire-released", read: true },
    { recipient: users.secondAnalyst, kind: "questionnaire-submitted", read: true },
  ], "RETURN_DID_NOT_READ_BOTH");
  assert.equal(await unreadOf(identities.secondAnalyst), secondBefore - 1, "ANALYST_UNREAD_NOT_DROPPED_BY_ONE");
  assert.deepEqual(await listedAbout(identities.owner, questionnaire.documentId), [], "RETURNED_RELEASE_STILL_LISTED");
});

test("a failed notification write fails the submit with every answer, the request and the release notification deep-equal; a failed submit tells nobody (D-05)", async () => {
  const harness = await harnessPromise;
  const { identities } = harness;
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  const questionnaire = await releasedQuestionnaireOn(request.documentId);
  const questionBefore = await harness.getQuestion(questionnaire.question);
  const requestBefore = await harness.getRequest(request.documentId);
  const storedBefore = await storedOn(request.documentId);

  const failed = await harness.withDocumentWriteFailure(NOTIFICATION_UID, "create", 1, () => submitAs(questionnaire.documentId, identities.owner));
  assert.equal(failed.status, 500, `SUBMIT_SURVIVED_NOTIFICATION_FAILURE_${failed.status}`);
  assert.doesNotMatch(JSON.stringify(failed.body), /infrastructure detail/, "FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await harness.getQuestion(questionnaire.question), questionBefore, "ANSWER_CHANGED_BY_A_FAILED_SUBMIT");
  assert.deepEqual(await harness.getRequest(request.documentId), requestBefore, "REQUEST_CHANGED_BY_A_FAILED_SUBMIT");
  assert.deepEqual(await storedOn(request.documentId), storedBefore, "NOTIFICATIONS_CHANGED_BY_A_FAILED_SUBMIT");

  const brokenSubmit = await harness.withQuestionUpdateFailure(1, () => submitAs(questionnaire.documentId, identities.owner));
  assert.equal(brokenSubmit.status, 500, `SUBMIT_SURVIVED_ITS_OWN_FAILURE_${brokenSubmit.status}`);
  assert.deepEqual(await storedOn(request.documentId), storedBefore, "FAILED_SUBMIT_TOLD_SOMEONE");

  const submitted = await submitAs(questionnaire.documentId, identities.owner);
  assert.equal(submitted.status, 200, `SUBMIT_AFTER_FAILURES_${submitted.status}`);
  assert.deepEqual(await secondAnalystHolds(questionnaire.documentId), [{ kind: "questionnaire-submitted", read: false }], "SUBMIT_AFTER_FAILURES_NOT_TOLD_ONCE");
});

/*
 * Phase 19.1 (D-05, D-06, D-11, D-13, D-20; G-1): the v1 assessment release tells the request's Requestor, listed
 * exactly while the released read returns the assessment to them; the assessment draft, once the job persists it,
 * reads its initiating analyst's submission notification; and no job, AI run or service identity writes or receives a
 * notification.
 */

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const RISK_UID = "api::csrm-risk.csrm-risk";

type SeededAssessment = { request: SeededRequest; documentId: string; assessmentNumber: string };

/** A request under review whose in-review assessment is release-ready (one complete accepted Risk, no AI record). */
async function seedReleaseReadyAssessment(requestorDocumentId: string, riskOwnerDocumentId?: string): Promise<SeededAssessment> {
  const harness = await harnessPromise;
  riskOwnerDocumentId ??= harness.users.owner;
  sequence += 1;
  const requestNumber = `EVENTS-${String(sequence).padStart(3, "0")}`;
  const title = `Event request ${sequence}`;
  const requestId = await harness.createFixtureDocument(REQUEST_UID, {
    requestNumber, title, requestStatus: "under-review", requestor: requestorDocumentId, submittedDate: "2026-10-01T00:00:00.000Z",
    // Phase 17.1 (17.1-10): release and close is the request's assigned analyst's act.
    assignedAnalyst: harness.users.analyst,
  });
  const assessmentNumber = `ASM-EVENTS-${String(sequence).padStart(3, "0")}`;
  const documentId = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber,
    assessmentStatus: "in-review",
    reviewedBy: harness.users.analyst,
    summary: `Release-ready assessment ${sequence}`,
    overallRating: "Moderate",
    overallRiskRationale: "Reviewed and complete.",
    assessmentRequest: requestId,
  });
  await harness.createFixtureDocument(RISK_UID, {
    riskNumber: `RSK-EVENTS-${String(sequence).padStart(3, "0")}`,
    riskStatement: "The vendor's support team holds administrator access.",
    inherentLikelihood: "Likely",
    // 18-06 (D-29): Likely × Minor derives Moderate, so the risk follows the scale.
    highestInherentConsequence: "Minor",
    inherentRating: "Moderate",
    residualLikelihood: "Rare",
    highestResidualConsequence: "Minor",
    residualRating: "Low",
    riskOwner: riskOwnerDocumentId,
    treatmentAction: "Accept",
    // Phase 17.1 (D-20): the recommendation names its advice, which submission readiness requires.
    treatmentPlan: "Accept the residual risk within appetite.",
    targetDate: "2027-08-30",
    assessment: documentId,
  });
  await markReviewed(documentId);
  return { request: { documentId: requestId, requestNumber, title }, documentId, assessmentNumber };
}

/** POST …/risk_assessments/{id}/release as `identity`, with release and close's body (Phase 17.1, 17.1-10). */
async function releaseAssessmentAs(assessmentId: string, identity: string, tokens: { roundNumber: number; lastDecisionId: string }): Promise<HarnessResponse> {
  return call(identity, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/release`, { ...JSON_POST, body: JSON.stringify(tokens) });
}

/* Phase 17.1 (17.1-10): review, submission and each named owner's decisions through the API, the body release takes. */
async function decidedForRelease(assessmentId: string, deciders: ReadonlyArray<"owner" | "riskOwner">): Promise<{ roundNumber: number; lastDecisionId: string }> {
  const harness = await harnessPromise;
  return decideForReleaseAndClose(harness, {
    assessmentDocumentId: assessmentId,
    analyst: harness.identities.analyst,
    deciders: deciders.map((key) => ({ identity: harness.identities[key], documentId: harness.users[key] })),
  });
}

/* Phase 17.1 (D-10): v1 release counts an explicit review only; the assigned analyst's, recorded as Mark reviewed would. */
async function markReviewed(assessmentId: string): Promise<void> {
  const harness = await harnessPromise;
  await harness.setReviewFactsFixture(assessmentId, { reviewedByDocumentId: harness.users.analyst, reviewedAt: new Date().toISOString() });
}

/** The status of `identity`'s read of the assessment: 200 exactly when the released read returns it to a Requestor. */
async function assessmentReadStatus(assessmentId: string, identity: string): Promise<number> {
  return (await call(identity, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`)).status;
}

test("Bob's release and close of Jane's assessment tells Jane once, at the release's instant, with the closed lead, listed exactly while the released read returns it; Bob, the second analyst and Maya are not (D-11, D-13; 17.1 D-54)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const assessment = await seedReleaseReadyAssessment(users.owner);
  const tokens = await decidedForRelease(assessment.documentId, ["owner"]);
  const janeBefore = await unreadOf(identities.owner);
  const storedBefore = await storedOn(assessment.request.documentId);

  const released = await releaseAssessmentAs(assessment.documentId, identities.analyst, tokens);
  assert.equal(released.status, 200, `RELEASE_${released.status}: ${JSON.stringify(released.body).slice(0, 300)}`);
  assert.equal(relation(await harness.getRequest(assessment.request.documentId))?.requestStatus, "closed", "THE_REQUEST_IS_NOT_CLOSED");

  for (const identity of [identities.analyst, identities.secondAnalyst, identities.otherRequestor]) {
    assert.deepEqual((await listedAbout(identity, assessment.documentId, assessment.request.documentId)).filter((item) => item.kind === "assessment-released"), [], `ASSESSMENT_RELEASE_LISTED_FOR_${identity}`);
  }
  // Oldest first, so the release's own rows follow the round's.
  const stored = (await storedOn(assessment.request.documentId)).slice(storedBefore.length);
  assert.deepEqual(stored.map(({ recipient, kind, part, readAt }) => ({ recipient, kind, part, read: readAt !== null })),
    [{ recipient: users.owner, kind: "assessment-released", part: "requestor", read: false }], "ASSESSMENT_RELEASE_STORED_FOR_ANOTHER_PERSON");
  // The release's own instant: the notification and the approval date carry one time.
  const approved = relation(await harness.getAssessment(assessment.documentId));
  assert.equal(new Date(String(stored[0]!.notifiedAt)).toISOString(), new Date(String(approved?.approvalDate)).toISOString(), "NOTIFIED_AT_IS_NOT_THE_RELEASE_TIME");
  // Worded at read time from the request's status: closed reads the closed lead (record 2, "Notifications").
  assert.equal(assessmentReleasedLead("closed").partNamed, "A Security Analyst released a risk assessment and closed its request", "THE_CLOSED_LEAD");
  /*
   * Phase 17.1 (17.1-12; D-45; record 3, "The Released Predicate"): the released read admits a closed request, so the
   * list shows the release with the closed lead; with the request approved (a release from before this flow) it shows
   * the same notification with the release lead. One rule either way.
   */
  const releasesListed = async () => (await listedAbout(identities.owner, assessment.documentId)).filter((item) => item.kind === "assessment-released");
  const closed = await releasesListed();
  assert.equal(closed.length, 1, "A_CLOSED_RELEASE_IS_NOT_LISTED");
  assert.equal(closed[0]!.sentence,
    `A Security Analyst released a risk assessment and closed its request: ${assessment.assessmentNumber} · ${assessment.request.title}`, "THE_CLOSED_RELEASE_SENTENCE");
  await harness.updateFixtureDocument(REQUEST_UID, assessment.request.documentId, { requestStatus: "approved" });
  const told = await releasesListed();
  assert.equal(told.length, 1, "REQUESTOR_NOT_TOLD_OF_THE_ASSESSMENT_RELEASE_ONCE");
  assert.equal(told[0]!.kind, "assessment-released");
  assert.equal(told[0]!.readAt, null, "ASSESSMENT_RELEASE_NOTIFICATION_NOT_UNREAD");
  assert.equal(told[0]!.sentence,
    `A Security Analyst released a risk assessment: ${assessment.assessmentNumber} · ${assessment.request.title}`, "ASSESSMENT_RELEASE_SENTENCE");
  assert.equal(told[0]!.destination, `/app/assessments/${assessment.documentId}`, "ASSESSMENT_RELEASE_DESTINATION");
  assert.equal(await unreadOf(identities.owner), janeBefore + 1, "REQUESTOR_UNREAD_NOT_RAISED_BY_ONE");
  assert.equal(await assessmentReadStatus(assessment.documentId, identities.owner), 200, "RELEASED_ASSESSMENT_NOT_READABLE");

  // One released rule: while a release fact is missing the read refuses Jane and the list hides the notification.
  // Jane takes part in the assessment its acceptance round shared, so she reads it as a participant either way (Phase 17
  // D-22); the released rule is the notification's.
  await harness.updateFixtureDocument(REQUEST_UID, assessment.request.documentId, { requestStatus: "under-review" });
  assert.deepEqual(await releasesListed(), [], "WITHDRAWN_RELEASE_STILL_LISTED");
  assert.equal(await unreadOf(identities.owner), janeBefore, "WITHDRAWN_RELEASE_STILL_COUNTED");
  await harness.updateFixtureDocument(REQUEST_UID, assessment.request.documentId, { requestStatus: "approved" });
  assert.equal(await assessmentReadStatus(assessment.documentId, identities.owner), 200, "RESTORED_RELEASE_NOT_READABLE");
  assert.equal((await releasesListed()).length, 1, "RESTORED_RELEASE_NOT_LISTED");
});

test("G-1: an assessment on a request the service identity raised, released and closed by Bob, tells its risk owner and never the service identity (D-06)", async () => {
  const harness = await harnessPromise;
  const { users } = harness;
  const assessment = await seedReleaseReadyAssessment(users.serviceAnalystAgent, users.riskOwner);
  const tokens = await decidedForRelease(assessment.documentId, ["riskOwner"]);
  const released = await releaseAssessmentAs(assessment.documentId, harness.identities.analyst, tokens);
  assert.equal(released.status, 200, `RELEASE_${released.status}: ${JSON.stringify(released.body).slice(0, 300)}`);
  const releases = (await storedOn(assessment.request.documentId)).filter((row) => row.kind === "assessment-released");
  assert.deepEqual(releases.map(({ recipient, part }) => ({ recipient, part })), [{ recipient: users.riskOwner, part: "risk-owner" }], "SERVICE_IDENTITY_ASSESSMENT_RELEASE_TOLD_SOMEONE_ELSE");
  assert.deepEqual((await storedOn(assessment.request.documentId)).filter((row) => row.recipient === users.serviceAnalystAgent), [], "THE_SERVICE_IDENTITY_WAS_TOLD");
});

test("a failed notification write fails the assessment release with its release triple and the request status deep-equal (D-05)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const assessment = await seedReleaseReadyAssessment(users.owner);
  const tokens = await decidedForRelease(assessment.documentId, ["owner"]);
  const assessmentBefore = await harness.getAssessment(assessment.documentId);
  const requestBefore = await harness.getRequest(assessment.request.documentId);
  const storedBefore = await storedOn(assessment.request.documentId);

  const failed = await harness.withDocumentWriteFailure(NOTIFICATION_UID, "create", 1, () => releaseAssessmentAs(assessment.documentId, identities.analyst, tokens));
  assert.equal(failed.status, 500, `ASSESSMENT_RELEASE_SURVIVED_NOTIFICATION_FAILURE_${failed.status}`);
  assert.doesNotMatch(JSON.stringify(failed.body), /infrastructure detail/, "FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await harness.getAssessment(assessment.documentId), assessmentBefore, "RELEASE_TRIPLE_CHANGED_BY_A_FAILED_RELEASE");
  assert.deepEqual(await harness.getRequest(assessment.request.documentId), requestBefore, "REQUEST_STATUS_CHANGED_BY_A_FAILED_RELEASE");
  assert.deepEqual(await storedOn(assessment.request.documentId), storedBefore, "NOTIFICATION_SURVIVED_A_FAILED_RELEASE");

  const released = await releaseAssessmentAs(assessment.documentId, identities.analyst, tokens);
  assert.equal(released.status, 200, `RELEASE_AFTER_FAILURE_${released.status}`);
  assert.deepEqual((await storedOn(assessment.request.documentId)).filter((row) => row.kind === "assessment-released").map(({ recipient, kind }) => ({ recipient, kind })),
    [{ recipient: users.owner, kind: "assessment-released" }], "RELEASE_AFTER_FAILURE_NOT_TOLD_ONCE");
});

/** A request assigned to the second analyst whose questionnaire Bob released and Jane submitted: she holds one unread submission. */
async function submittedToSecond(): Promise<{ request: SeededRequest; questionnaire: SeededQuestionnaire }> {
  const harness = await harnessPromise;
  const request = await seedRequest();
  await bobAssignsToSecond(request.documentId);
  const questionnaire = await releasedQuestionnaireOn(request.documentId);
  const submitted = await submitAs(questionnaire.documentId, harness.identities.owner);
  assert.equal(submitted.status, 200, `SUBMIT_${submitted.status}`);
  assert.deepEqual(await secondAnalystHolds(questionnaire.documentId), [{ kind: "questionnaire-submitted", read: false }], "SUBMISSION_NOT_WAITING");
  return { request, questionnaire };
}

/** POST …/generate_assessment as `identity`; returns the queued job's id. */
async function generateAssessmentAs(questionnaireId: string, identity: string): Promise<string> {
  const queued = await call(identity, `/api/v1/questionnaires/${encodeURIComponent(questionnaireId)}/generate_assessment`, { method: "POST" });
  assert.equal(queued.status, 202, `GENERATE_${queued.status}: ${JSON.stringify(queued.body).slice(0, 300)}`);
  return String(dataOf(queued).jobId);
}

/** Follows the draft job as `identity` until it reaches `status`, and returns it. */
async function draftJobReaches(jobId: string, identity: string, status: "completed" | "failed"): Promise<Json> {
  let last: unknown;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const response = await call(identity, `/api/v1/assessment_draft_jobs/${encodeURIComponent(jobId)}`);
    assert.equal(response.status, 200, `DRAFT_JOB_${response.status}`);
    const job = dataOf(response);
    last = job.status;
    if (job.status === status) return job;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail(`DRAFT_JOB_DID_NOT_REACH_${status}: last ${String(last)}`);
}

test("the second analyst's draft reads her submission only once the job persists the draft; a failed draft leaves it unread, and Bob's draft reads nothing of hers (D-20)", async () => {
  const harness = await harnessPromise;
  const { identities } = harness;
  await harness.seedAssessmentWorkflowFixtures();

  const drafted = await submittedToSecond();
  let jobId = "";
  await harness.withHeldAssessmentDraftProvider(async (reached) => {
    jobId = await generateAssessmentAs(drafted.questionnaire.documentId, identities.secondAnalyst);
    await reached;
    assert.deepEqual(await secondAnalystHolds(drafted.questionnaire.documentId), [{ kind: "questionnaire-submitted", read: false }], "QUEUED_DRAFT_READ_THE_SUBMISSION");
  });
  const job = await draftJobReaches(jobId, identities.secondAnalyst, "completed");
  assert.equal(typeof job.assessmentId, "string", "DRAFT_NOT_PERSISTED");
  assert.deepEqual(await secondAnalystHolds(drafted.questionnaire.documentId), [{ kind: "questionnaire-submitted", read: true }], "PERSISTED_DRAFT_DID_NOT_READ_THE_SUBMISSION");

  const failing = await submittedToSecond();
  await harness.withProviderFailure(async () => {
    const failedJob = await generateAssessmentAs(failing.questionnaire.documentId, identities.secondAnalyst);
    await draftJobReaches(failedJob, identities.secondAnalyst, "failed");
  });
  assert.deepEqual(await secondAnalystHolds(failing.questionnaire.documentId), [{ kind: "questionnaire-submitted", read: false }], "FAILED_DRAFT_READ_THE_SUBMISSION");

  const colleague = await submittedToSecond();
  const bobJob = await generateAssessmentAs(colleague.questionnaire.documentId, identities.analyst);
  assert.equal(typeof (await draftJobReaches(bobJob, identities.analyst, "completed")).assessmentId, "string", "BOB_DRAFT_NOT_PERSISTED");
  assert.deepEqual(await secondAnalystHolds(colleague.questionnaire.documentId), [{ kind: "questionnaire-submitted", read: false }], "COLLEAGUE_DRAFT_READ_HER_SUBMISSION");
});

test("a draft reads only the submission it was started from, at the persist's own instant: answers returned and submitted again while it runs stay unread for the analyst (D-18, D-20)", async () => {
  const harness = await harnessPromise;
  const { identities } = harness;
  await harness.seedAssessmentWorkflowFixtures();

  // Start the draft, return the answers to draft, submit them again, then let the draft persist: the analyst's
  // notification of the new answers is not about the answers the draft was built from, so it stays unread.
  const raced = await submittedToSecond();
  let racedJobId = "";
  await harness.withHeldAssessmentDraftProvider(async (reached) => {
    racedJobId = await generateAssessmentAs(raced.questionnaire.documentId, identities.secondAnalyst);
    await reached;
    const reverted = await revertAs(raced.questionnaire.documentId, identities.owner);
    assert.equal(reverted.status, 200, `REVERT_WHILE_DRAFTING_${reverted.status}: ${JSON.stringify(reverted.body).slice(0, 300)}`);
    const again = await submitAs(raced.questionnaire.documentId, identities.owner);
    assert.equal(again.status, 200, `SUBMIT_AGAIN_WHILE_DRAFTING_${again.status}: ${JSON.stringify(again.body).slice(0, 300)}`);
    assert.deepEqual(await secondAnalystHolds(raced.questionnaire.documentId), [
      { kind: "questionnaire-submitted", read: true },
      { kind: "questionnaire-submitted", read: false },
    ], "NEW_SUBMISSION_NOT_WAITING_BEFORE_THE_PERSIST");
  });
  assert.equal(typeof (await draftJobReaches(racedJobId, identities.secondAnalyst, "completed")).assessmentId, "string", "RACED_DRAFT_NOT_PERSISTED");
  assert.deepEqual(await secondAnalystHolds(raced.questionnaire.documentId), [
    { kind: "questionnaire-submitted", read: true },
    { kind: "questionnaire-submitted", read: false },
  ], "PERSISTED_DRAFT_READ_THE_NEW_SUBMISSION");

  // The submission the draft was started from is read when the draft persists, never at a time before the provider answered.
  const drafted = await submittedToSecond();
  let jobId = "";
  let heldUntil = 0;
  await harness.withHeldAssessmentDraftProvider(async (reached) => {
    jobId = await generateAssessmentAs(drafted.questionnaire.documentId, identities.secondAnalyst);
    await reached;
    await new Promise((resolve) => setTimeout(resolve, 20));
    heldUntil = Date.now();
  });
  assert.equal(typeof (await draftJobReaches(jobId, identities.secondAnalyst, "completed")).assessmentId, "string", "DRAFT_NOT_PERSISTED");
  const [submission, ...more] = (await storedOn(drafted.request.documentId)).filter((row) => row.kind === "questionnaire-submitted");
  assert.equal(more.length, 0, "MORE_THAN_ONE_SUBMISSION");
  assert.ok(submission && submission.readAt !== null, "PERSISTED_DRAFT_DID_NOT_READ_THE_SUBMISSION");
  const readAt = new Date(String(submission.readAt)).getTime();
  assert.ok(readAt >= heldUntil, `DRAFT_READ_TIME_PRECEDES_THE_PERSIST: read ${new Date(readAt).toISOString()}, held until ${new Date(heldUntil).toISOString()}`);
  assert.ok(readAt >= new Date(String(submission.notifiedAt)).getTime(), "DRAFT_READ_TIME_PRECEDES_THE_NOTIFICATION");
});

/** How many notifications the database holds, whoever they were told to. */
async function notificationCount(): Promise<number> {
  const harness = await harnessPromise;
  return harness.withBackendFixture((backend: Core.Strapi) => backend.documents(NOTIFICATION_UID as never).count({} as never)) as Promise<number>;
}

test("D-06: a questionnaire generation job, an assessment draft job and their AI runs write no notification", async () => {
  const harness = await harnessPromise;
  const { identities } = harness;
  await harness.seedAssessmentWorkflowFixtures();
  // The events first: an assigned request awaiting its questionnaire, and a submission the second analyst holds.
  const generating = await seedRequest();
  await bobAssignsToSecond(generating.documentId);
  const drafting = await submittedToSecond();
  const before = await notificationCount();

  await harness.withHeldQuestionnaireGeneration(generating.documentId, async () => undefined);
  const jobId = await generateAssessmentAs(drafting.questionnaire.documentId, identities.secondAnalyst);
  const assessmentId = String((await draftJobReaches(jobId, identities.secondAnalyst, "completed")).assessmentId);
  assert.ok((await harness.listAiRunsForAssessment(assessmentId)).length >= 1, "DRAFT_RAN_NO_AI_RUN");
  assert.ok(relation(relation(await harness.getRequestLifecycleDocument(generating.documentId))?.questionnaire), "GENERATION_DID_NOT_RUN");

  assert.equal(await notificationCount(), before, "AUTOMATED_EVENT_WROTE_A_NOTIFICATION");
  assert.deepEqual((await storedOn(generating.documentId)).map(({ kind }) => kind), ["request-assigned"], "GENERATION_TOLD_SOMEONE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Phase 17 (D-57; 17-UI-SPEC §12; SC5; docs/contract-gaps/phase-19.1-notifications.md "Phase 17 amendment"): releasing
 * for response tells each participant asked, once, in the round's own transaction; opening a later round reads the
 * earlier rounds' unread requests before it tells anyone (W17); and a reassignment reads the former assignee's response
 * submissions with every other analyst-part kind (B10).
 * ------------------------------------------------------------------------------------------------------------------- */

const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";

type RoundFixture = { request: SeededRequest; assessmentId: string; assessmentNumber: string; riskIds: string[] };

/*
 * Jane's request, drafted by Bob through 12-06's deterministic job and assigned to Bob, then made ready to release for
 * response, written directly (17-09's fixture): the assessment reviewed, every drafted Risk complete with no AI
 * provenance, the first Risk owned by `firstOwner` (the risk owner unless given) and every other Risk by Jane.
 */
async function responseReadyAssessment(label: string, firstOwner?: string): Promise<RoundFixture> {
  const harness = await harnessPromise;
  sequence += 1;
  const seeded = await harness.seedUatALikeRequest(`EVENTS-${label}-${sequence}`);
  const { assessmentId } = await harness.runAssessmentDraftJobFixture(seeded.questionnaireId, harness.users.analyst);
  await harness.updateFixtureDocument(REQUEST_UID, seeded.requestId, {
    assignedAnalyst: harness.users.analyst, assignedBy: harness.users.analyst, assignedAt: new Date().toISOString(),
  });
  await harness.setRequestStatusFixture(seeded.requestId, "under-review");
  const assessment = relation(await harness.getAssessment(assessmentId));
  const riskIds = ((assessment?.risks as Json[] | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "ROUND_DRAFT_NEEDS_TWO_RISKS");
  await harness.updateFixtureDocument(ASSESSMENT_UID, assessmentId, {
    assessmentStatus: "in-review", reviewedBy: harness.users.analyst, aiProvenance: null,
    summary: "Payroll changes are reviewed before each pay run.", overallRating: "High", overallRiskRationale: "Material payroll exposure remains.",
  });
  for (const [index, riskId] of riskIds.entries()) {
    await harness.updateFixtureDocument(RISK_UID, riskId, {
      aiProvenance: null,
      riskStatement: `Unsigned payment file ${index + 1} could be altered before the pay run.`,
      inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High",
      residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate",
      treatmentAction: "Accept", targetDate: "2027-08-30",
      riskOwner: index === 0 ? firstOwner ?? harness.users.riskOwner : harness.users.owner,
    });
  }
  const request = relation(await harness.getRequest(seeded.requestId));
  return {
    request: { documentId: seeded.requestId, requestNumber: String(request?.requestNumber), title: String(request?.title) },
    assessmentId,
    assessmentNumber: String(assessment?.assessmentNumber),
    riskIds,
  };
}

/** "Release for response" as `identity`: POST …/response_rounds with an empty body. */
async function openRoundAs(assessmentId: string, identity: string): Promise<HarnessResponse> {
  return call(identity, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/response_rounds`, { ...JSON_POST, body: "{}" });
}

/** The open round `number` closed straight through the Document Service, so no close read runs (W17's opening alone reads). */
async function closeRoundDirectly(assessmentId: string, number: number): Promise<void> {
  const harness = await harnessPromise;
  const rounds = await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(ROUND_UID as never).findMany({
    filters: { assessment: { documentId: { $eq: assessmentId } }, number: { $eq: number } },
    fields: ["documentId"],
  } as never)) as unknown as Json[];
  assert.equal(rounds.length, 1, `NO_ROUND_${number}`);
  await harness.updateFixtureDocument(ROUND_UID as never, String(rounds[0]!.documentId), {
    closedAt: new Date().toISOString(), closedBy: harness.users.analyst, outcome: "closed",
  });
  const responses = await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(RESPONSE_UID as never).findMany({
    filters: { round: { documentId: { $eq: String(rounds[0]!.documentId) } } },
    fields: ["documentId"],
  } as never)) as unknown as Json[];
  for (const response of responses) await harness.updateFixtureDocument(RESPONSE_UID as never, String(response.documentId), { status: "not-submitted" });
}

/** Everything a release for response writes: the rounds, the responses, the gate pair and the notifications. */
async function roundStateOf(fixture: RoundFixture): Promise<unknown[]> {
  const harness = await harnessPromise;
  return [
    await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(ROUND_UID as never).findMany({
      filters: { assessment: { documentId: { $eq: fixture.assessmentId } } }, fields: ["documentId", "number", "closedAt"],
    } as never)),
    await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(RESPONSE_UID as never).count({
      filters: { assessment: { documentId: { $eq: fixture.assessmentId } } },
    } as never)),
    // The gate is a private attribute, read without a fields list (17-06 deviation 1).
    await harness.withBackendFixture(async (backend: Core.Strapi) => {
      const assessment = await backend.documents(ASSESSMENT_UID as never).findOne({ documentId: fixture.assessmentId } as never) as unknown as Json | null;
      return assessment?.sharedWithParticipantsAt ?? null;
    }),
    await storedOn(fixture.request.documentId),
  ];
}

/** The stored round number of a response notification's envelope. */
function roundOf(notification: StoredNotification): unknown {
  return relation(notification.facts)?.roundNumber;
}

test("tracer: Bob releasing for response tells Jane in the requestor part and the risk owner in the risk-owner part, once each, worded and linked to their response; Bob, the second analyst and Maya are not (D-57; 17-UI-SPEC §12)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const fixture = await responseReadyAssessment("TRACER");
  const janeBefore = await unreadOf(identities.owner);
  const ownerBefore = await unreadOf(identities.riskOwner);

  const opened = await openRoundAs(fixture.assessmentId, identities.analyst);
  assert.equal(opened.status, 201, `OPEN_${opened.status}: ${JSON.stringify(opened.body).slice(0, 300)}`);
  const openedAt = String(dataOf(opened).openedAt);

  // Jane is both Requestor and owner of the other Risks: one notification, in the requestor part.
  const stored = await storedOn(fixture.request.documentId);
  assert.deepEqual(stored.map(({ recipient, kind, part, readAt }) => ({ recipient, kind, part, read: readAt !== null })), [
    { recipient: users.owner, kind: "response-requested", part: "requestor", read: false },
    { recipient: users.riskOwner, kind: "response-requested", part: "risk-owner", read: false },
  ], "NOT_EACH_PARTICIPANT_ONCE");
  for (const notification of stored) {
    assert.deepEqual(notification.facts, { schemaVersion: 1, actorDocumentId: users.analyst, roundNumber: 1 }, "ROUND_ENVELOPE");
    assert.equal(new Date(String(notification.notifiedAt)).toISOString(), openedAt, "NOTIFIED_AT_IS_NOT_THE_ROUND_OPENING");
  }

  const record = `${fixture.assessmentNumber} · ${fixture.request.title}`;
  const toOwner = await listedAbout(identities.riskOwner, fixture.assessmentId);
  assert.equal(toOwner.length, 1, "RISK_OWNER_NOT_TOLD_ONCE");
  assert.equal(toOwner[0]!.kind, "response-requested");
  assert.equal(toOwner[0]!.readAt, null);
  assert.equal(toOwner[0]!.sentence, `A Security Analyst asked for your response as a risk owner: ${record}`, "RISK_OWNER_SENTENCE");
  assert.equal(toOwner[0]!.destination, `/app/assessments/${fixture.assessmentId}#your-response`, "RISK_OWNER_DESTINATION");
  const toJane = await listedAbout(identities.owner, fixture.assessmentId);
  assert.equal(toJane.length, 1, "REQUESTOR_NOT_TOLD_ONCE");
  assert.equal(toJane[0]!.sentence, `A Security Analyst released a risk assessment for your response: ${record}`, "REQUESTOR_SENTENCE");
  assert.equal(toJane[0]!.destination, `/app/assessments/${fixture.assessmentId}#your-response`, "REQUESTOR_DESTINATION");
  assert.equal(await unreadOf(identities.owner), janeBefore + 1, "REQUESTOR_UNREAD_NOT_RAISED_BY_ONE");
  assert.equal(await unreadOf(identities.riskOwner), ownerBefore + 1, "RISK_OWNER_UNREAD_NOT_RAISED_BY_ONE");
  for (const identity of [identities.analyst, identities.secondAnalyst, identities.otherRequestor]) {
    assert.deepEqual(await listedAbout(identity, fixture.assessmentId, fixture.request.documentId), [], `RESPONSE_REQUEST_LISTED_FOR_${identity}`);
  }
});

test("an analyst who takes part as a risk owner is told in the risk-owner part and opens the analyst page at the response (decision 10)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const fixture = await responseReadyAssessment("ANALYST-OWNER", users.secondAnalyst);
  const opened = await openRoundAs(fixture.assessmentId, identities.analyst);
  assert.equal(opened.status, 201, `OPEN_${opened.status}: ${JSON.stringify(opened.body).slice(0, 300)}`);
  assert.deepEqual((await storedOn(fixture.request.documentId)).map(({ recipient, part }) => ({ recipient, part })), [
    { recipient: users.owner, part: "requestor" },
    { recipient: users.secondAnalyst, part: "risk-owner" },
  ], "ANALYST_OWNER_NOT_TOLD_IN_THE_RISK_OWNER_PART");
  const told = await listedAbout(identities.secondAnalyst, fixture.assessmentId);
  assert.equal(told.length, 1, "ANALYST_OWNER_NOT_LISTED_ONCE");
  assert.equal(told[0]!.sentence, `A Security Analyst asked for your response as a risk owner: ${fixture.assessmentNumber} · ${fixture.request.title}`);
  assert.equal(told[0]!.destination, `/app/review/assessments/${fixture.assessmentId}#your-response`, "ANALYST_PARTICIPANT_DESTINATION");
  // Jane, who holds no analyst role, opens the participant page.
  assert.equal((await listedAbout(identities.owner, fixture.assessmentId))[0]?.destination, `/app/assessments/${fixture.assessmentId}#your-response`);
});

test("a failed notification write, or a failure after notify, fails the release for response: no round, response, gate or notification survives (D-05; T-17-35)", async () => {
  const harness = await harnessPromise;
  const { identities } = harness;
  const fixture = await responseReadyAssessment("ROLLBACK");
  const before = await roundStateOf(fixture);

  const failedWrite = await harness.withDocumentWriteFailure(NOTIFICATION_UID, "create", 2, () => openRoundAs(fixture.assessmentId, identities.analyst));
  assert.equal(failedWrite.status, 500, `OPEN_SURVIVED_A_FAILED_NOTIFICATION_${failedWrite.status}`);
  assert.doesNotMatch(JSON.stringify(failedWrite.body), /infrastructure detail/, "FAILURE_DETAIL_LEAKED");
  assert.deepEqual(await roundStateOf(fixture), before, "A_FAILED_NOTIFICATION_LEFT_A_WRITE");

  // The gate pair is written after the notifications: its failure rolls them back with the round.
  const failedAfter = await harness.withDocumentWriteFailure(ASSESSMENT_UID, "update", 1, () => openRoundAs(fixture.assessmentId, identities.analyst));
  assert.equal(failedAfter.status, 500, `OPEN_SURVIVED_A_FAILED_GATE_${failedAfter.status}`);
  assert.deepEqual(await roundStateOf(fixture), before, "A_FAILURE_AFTER_NOTIFY_LEFT_A_WRITE");

  const opened = await openRoundAs(fixture.assessmentId, identities.analyst);
  assert.equal(opened.status, 201, `OPEN_AFTER_FAILURE_${opened.status}`);
  assert.equal((await storedOn(fixture.request.documentId)).length, 2, "OPEN_AFTER_FAILURE_NOT_TOLD");
});

test("opening round 2 leaves round 2's new notifications unread: the opening reads only the earlier rounds' unread requests, before it tells anyone (W17)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const fixture = await responseReadyAssessment("ROUND-TWO");
  assert.equal((await openRoundAs(fixture.assessmentId, identities.analyst)).status, 201, "ROUND_1_NOT_OPENED");
  await closeRoundDirectly(fixture.assessmentId, 1);
  const ownerBefore = await unreadOf(identities.riskOwner);

  const second = await openRoundAs(fixture.assessmentId, identities.analyst);
  assert.equal(second.status, 201, `ROUND_2_${second.status}: ${JSON.stringify(second.body).slice(0, 300)}`);
  const openedAt = String(dataOf(second).openedAt);

  const stored = await storedOn(fixture.request.documentId);
  assert.deepEqual(stored.map((notification) => ({ recipient: notification.recipient, round: roundOf(notification), read: notification.readAt !== null })), [
    { recipient: users.owner, round: 1, read: true },
    { recipient: users.riskOwner, round: 1, read: true },
    { recipient: users.owner, round: 2, read: false },
    { recipient: users.riskOwner, round: 2, read: false },
  ], "ROUND_2_READ_ITS_OWN_OR_LEFT_ROUND_1_UNREAD");
  for (const notification of stored.filter((row) => roundOf(row) === 1)) {
    assert.equal(new Date(String(notification.readAt)).toISOString(), openedAt, "ROUND_1_NOT_READ_AT_ROUND_2_OPENING");
  }
  // Round 1's request read, round 2's told: the count is unchanged and the list holds both.
  assert.equal(await unreadOf(identities.riskOwner), ownerBefore, "RISK_OWNER_UNREAD_CHANGED");
  assert.deepEqual((await listedAbout(identities.riskOwner, fixture.assessmentId)).map((item) => item.readAt === null), [true, false], "RISK_OWNER_LIST");
});

test("the response participants are told once each, in the first part given, never the actor, the service identity or an inactive user; an event without its participants or round is refused (D-06, D-07; G-1)", async () => {
  const harness = await harnessPromise;
  const { users } = harness;
  const assessment = await seedReleaseReadyAssessment(users.owner);
  const event: NotificationEvent = {
    kind: "response-requested",
    actorDocumentId: users.analyst,
    requestDocumentId: assessment.request.documentId,
    assessmentDocumentId: assessment.documentId,
    roundNumber: 1,
    participants: [
      { documentId: users.owner, part: "requestor" },
      { documentId: users.owner, part: "risk-owner" },
      { documentId: users.riskOwner, part: "risk-owner" },
      { documentId: users.analyst, part: "risk-owner" },
      { documentId: users.serviceAnalystAgent, part: "risk-owner" },
      { documentId: users.inactiveAnalyst, part: "risk-owner" },
    ],
    at: EARLIER,
  };
  assert.equal(await notifyInTransaction(event), 2, "NOT_TWO_ELIGIBLE_PARTICIPANTS");
  assert.deepEqual((await storedOn(assessment.request.documentId)).map(({ recipient, part }) => ({ recipient, part })), [
    { recipient: users.owner, part: "requestor" },
    { recipient: users.riskOwner, part: "risk-owner" },
  ], "PARTICIPANTS_NOT_TOLD_ONCE_IN_THEIR_FIRST_PART");
  const { participants: _participants, ...withoutParticipants } = event;
  const { roundNumber: _roundNumber, ...withoutRound } = event;
  for (const [label, refused] of [
    ["NO_PARTICIPANTS", withoutParticipants],
    ["NO_ROUND", withoutRound],
    ["ANALYST_PART", { ...event, participants: [{ documentId: users.riskOwner, part: "security-analyst" }] }],
  ] as const) {
    await assert.rejects(notifyInTransaction(refused as NotificationEvent), /CSRM notification/, `${label}_NOT_REFUSED`);
  }
  assert.equal((await storedOn(assessment.request.documentId)).length, 2, "A_REFUSED_EVENT_WROTE");
});

test("Bob reassigning the request to the second analyst reads his unread response submission with his other analyst-part notifications on it; hers is unread (D-21; B10)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const fixture = await responseReadyAssessment("REASSIGN");
  assert.equal(await notifyInTransaction({
    kind: "response-submitted", actorDocumentId: users.owner, requestDocumentId: fixture.request.documentId,
    assessmentDocumentId: fixture.assessmentId, roundNumber: 1, at: EARLIER,
  }), 1, "SUBMISSION_NOT_TOLD_TO_BOB");
  assert.equal(await notifyInTransaction({
    kind: "note-added", actorDocumentId: users.owner, requestDocumentId: fixture.request.documentId,
    note: { documentId: `eventsnote${sequence}reassign`, sequence: 1, authorPart: "requestor" }, at: EARLIER,
  }), 1, "NOTE_NOT_TOLD_TO_BOB");
  const bobBefore = await listedAbout(identities.analyst, fixture.assessmentId, fixture.request.documentId);
  assert.deepEqual(bobBefore.map((item) => ({ kind: item.kind, read: item.readAt !== null })).sort((a, b) => String(a.kind).localeCompare(String(b.kind))), [
    { kind: "note-added", read: false },
    { kind: "response-submitted", read: false },
  ], "BOB_NOT_HOLDING_TWO_UNREAD");
  const submission = bobBefore.find((item) => item.kind === "response-submitted");
  assert.equal(submission?.sentence, `Jane Doe submitted a response to round 1: ${fixture.assessmentNumber} · ${fixture.request.title}`, "SUBMISSION_SENTENCE");
  assert.equal(submission?.destination, `/app/review/assessments/${fixture.assessmentId}#participants`, "SUBMISSION_DESTINATION");

  const moved = await changeAssignee(fixture.request.documentId, identities.analyst, { analyst: users.secondAnalyst, expectedAnalyst: users.analyst });
  assert.equal(moved.status, 200, `REASSIGN_${moved.status}: ${JSON.stringify(moved.body).slice(0, 300)}`);

  const bobAfter = await listedAbout(identities.analyst, fixture.assessmentId, fixture.request.documentId);
  assert.equal(bobAfter.length, 2, "READ_ROWS_LEFT_BOBS_LIST");
  assert.deepEqual(bobAfter.filter((item) => item.readAt === null), [], "FORMER_ASSIGNEE_STILL_HAS_UNREAD_RESPONSE_NOTIFICATIONS");
  assert.deepEqual((await listedAbout(identities.secondAnalyst, fixture.assessmentId, fixture.request.documentId)).map((item) => ({ kind: item.kind, read: item.readAt !== null })),
    [{ kind: "request-assigned", read: false }], "NEW_ASSIGNEE_NOT_TOLD_ONCE_UNREAD");
});

/** `identity` saves "Nothing to add" and submits it, returning the submission's instant (17-11's operations). */
async function submitNothingToAdd(assessmentId: string, identity: string): Promise<string> {
  const path = `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/my_response`;
  const saved = await call(identity, path, {
    method: "PUT", headers: { "content-type": "application/json" },
    body: JSON.stringify({ expectedSavedAt: null, draft: { schemaVersion: 1, nothingToAdd: true, risks: [] } }),
  });
  assert.equal(saved.status, 200, `SAVE_${saved.status}: ${JSON.stringify(saved.body).slice(0, 300)}`);
  const submitted = await call(identity, `${path}/submit`, { ...JSON_POST, body: JSON.stringify({ expectedSavedAt: dataOf(saved).savedAt }) });
  assert.equal(submitted.status, 200, `SUBMIT_${submitted.status}: ${JSON.stringify(submitted.body).slice(0, 300)}`);
  return String(dataOf(submitted).submittedAt);
}

/** "Close round {n}" as `identity`. */
async function closeRoundAs(assessmentId: string, number: number, identity: string): Promise<HarnessResponse> {
  return call(identity, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/response_rounds/${number}/close`, { ...JSON_POST, body: "{}" });
}

test("Jane submitting tells the assigned analyst once, named with the round and linked to the participants, and reads her own request; nobody else is told (D-57; G-18; D-20)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const fixture = await responseReadyAssessment("SUBMIT");
  assert.equal((await openRoundAs(fixture.assessmentId, identities.analyst)).status, 201, "ROUND_1_NOT_OPENED");
  const bobBefore = await unreadOf(identities.analyst);

  const submittedAt = new Date(await submitNothingToAdd(fixture.assessmentId, identities.owner)).toISOString();

  const stored = await storedOn(fixture.request.documentId);
  const submissions = stored.filter((notification) => notification.kind === "response-submitted");
  assert.deepEqual(submissions.map(({ recipient, part, readAt, facts }) => ({ recipient, part, read: readAt !== null, facts })), [
    { recipient: users.analyst, part: "security-analyst", read: false, facts: { schemaVersion: 1, actorDocumentId: users.owner, roundNumber: 1 } },
  ], "ASSIGNEE_NOT_TOLD_ONCE");
  assert.equal(new Date(String(submissions[0]!.notifiedAt)).toISOString(), submittedAt, "NOTIFIED_AT_IS_NOT_THE_SUBMISSION");
  // Acting on the work reads the submitter's own request, at the submission's instant; the risk owner's still waits.
  const requests = stored.filter((notification) => notification.kind === "response-requested");
  assert.deepEqual(requests.map(({ recipient, readAt }) => ({ recipient, readAt: readAt === null ? null : new Date(String(readAt)).toISOString() })), [
    { recipient: users.owner, readAt: submittedAt },
    { recipient: users.riskOwner, readAt: null },
  ], "SUBMIT_DID_NOT_READ_ONLY_THE_SUBMITTERS_REQUEST");

  const told = await listedAbout(identities.analyst, fixture.assessmentId);
  assert.equal(told.length, 1, "ASSIGNEE_NOT_LISTED_ONCE");
  assert.equal(told[0]!.sentence, `Jane Doe submitted a response to round 1: ${fixture.assessmentNumber} · ${fixture.request.title}`, "SUBMISSION_SENTENCE");
  assert.equal(told[0]!.destination, `/app/review/assessments/${fixture.assessmentId}#participants`, "SUBMISSION_DESTINATION");
  assert.equal(await unreadOf(identities.analyst), bobBefore + 1, "ASSIGNEE_UNREAD_NOT_RAISED_BY_ONE");
  for (const identity of [identities.secondAnalyst, identities.otherRequestor]) {
    assert.deepEqual(await listedAbout(identity, fixture.assessmentId, fixture.request.documentId), [], `SUBMISSION_LISTED_FOR_${identity}`);
  }
  assert.deepEqual(stored.filter((notification) => notification.recipient === users.serviceAnalystAgent || notification.recipient === users.inactiveAnalyst), [], "INELIGIBLE_PERSON_TOLD");
});

test("Bob closing round 1 with the risk owner outstanding reads the risk owner's request and his own submission notification of the round (W17; D-21)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const fixture = await responseReadyAssessment("CLOSE");
  assert.equal((await openRoundAs(fixture.assessmentId, identities.analyst)).status, 201, "ROUND_1_NOT_OPENED");
  await submitNothingToAdd(fixture.assessmentId, identities.owner);
  const ownerBefore = await unreadOf(identities.riskOwner);
  const bobBefore = await unreadOf(identities.analyst);

  const closed = await closeRoundAs(fixture.assessmentId, 1, identities.analyst);
  assert.equal(closed.status, 200, `CLOSE_${closed.status}: ${JSON.stringify(closed.body).slice(0, 300)}`);
  const closedAt = new Date(String(dataOf(closed).closedAt)).toISOString();

  const stored = await storedOn(fixture.request.documentId);
  assert.deepEqual(stored.filter((notification) => notification.readAt === null), [], "A_ROUND_1_NOTIFICATION_STILL_WAITS");
  for (const notification of stored.filter((row) => row.recipient === users.riskOwner || row.kind === "response-submitted")) {
    assert.equal(new Date(String(notification.readAt)).toISOString(), closedAt, `NOT_READ_AT_THE_CLOSE_${String(notification.kind)}`);
  }
  assert.equal(await unreadOf(identities.riskOwner), ownerBefore - 1, "RISK_OWNER_REQUEST_NOT_READ");
  assert.equal(await unreadOf(identities.analyst), bobBefore - 1, "ASSIGNEE_SUBMISSION_NOT_READ");
  // Read, still listed: the notification stays in each person's history.
  assert.equal((await listedAbout(identities.riskOwner, fixture.assessmentId)).length, 1, "READ_REQUEST_LEFT_THE_LIST");
});

test("release and close with the gate open tells Jane in the requestor part and every current owner in the risk-owner part, readable for both; a never-shared assessment no longer releases, because submission shares it (D-57; 19.1 D-12; 17.1 D-19, D-54)", async () => {
  const harness = await harnessPromise;
  const { identities, users } = harness;
  const shared = await responseReadyAssessment("RELEASE-SHARED");
  assert.equal((await openRoundAs(shared.assessmentId, identities.analyst)).status, 201, "ROUND_1_NOT_OPENED");
  assert.equal((await closeRoundAs(shared.assessmentId, 1, identities.analyst)).status, 200, "ROUND_1_NOT_CLOSED");
  for (const riskId of shared.riskIds) {
    await harness.updateFixtureDocument(RISK_UID, riskId, { treatmentPlan: "Accept the residual risk within appetite." });
  }
  await releaseThroughAcceptance(harness, {
    assessmentDocumentId: shared.assessmentId,
    analyst: identities.analyst,
    deciders: [{ identity: identities.riskOwner, documentId: users.riskOwner }, { identity: identities.owner, documentId: users.owner }],
  });

  const releases = (await storedOn(shared.request.documentId)).filter((notification) => notification.kind === "assessment-released");
  assert.deepEqual(releases.map(({ recipient, part, readAt }) => ({ recipient, part, read: readAt !== null })), [
    { recipient: users.owner, part: "requestor", read: false },
    { recipient: users.riskOwner, part: "risk-owner", read: false },
  ], "RELEASE_NOT_TOLD_TO_EACH_PARTICIPANT_ONCE");
  // Phase 17.1 (17.1-12; D-45): both participants read the closed release, worded with the closed lead; with the request
  // approved, as a release from before this flow, they read it with the release lead.
  const record = `${shared.assessmentNumber} · ${shared.request.title}`;
  for (const identity of [identities.owner, identities.riskOwner]) {
    const told = (await listedAbout(identity, shared.assessmentId)).filter((item) => item.kind === "assessment-released");
    assert.equal(told.length, 1, `CLOSED_RELEASE_NOT_LISTED_FOR_${identity}`);
    assert.equal(told[0]!.sentence, `A Security Analyst released a risk assessment and closed its request: ${record}`, `CLOSED_RELEASE_SENTENCE_${identity}`);
  }
  await harness.updateFixtureDocument(REQUEST_UID, shared.request.documentId, { requestStatus: "approved" });
  for (const identity of [identities.owner, identities.riskOwner]) {
    const told = (await listedAbout(identity, shared.assessmentId)).filter((item) => item.kind === "assessment-released");
    assert.equal(told.length, 1, `RELEASE_NOT_LISTED_FOR_${identity}`);
    assert.equal(told[0]!.sentence, `A Security Analyst released a risk assessment: ${record}`, `RELEASE_SENTENCE_${identity}`);
    assert.equal(told[0]!.destination, `/app/assessments/${shared.assessmentId}`, `RELEASE_DESTINATION_${identity}`);
  }

  // Never shared: release and close needs an open acceptance round, and opening one shares the assessment (record 2), so
  // an assessment never shared is refused, telling nobody; the Requestor-alone rule now serves releases from before.
  const legacy = await responseReadyAssessment("RELEASE-LEGACY");
  await markReviewed(legacy.assessmentId);
  const refused = await releaseAssessmentAs(legacy.assessmentId, identities.analyst, { roundNumber: 1, lastDecisionId: "no-such-decision" });
  assert.equal(refused.status, 409, `UNSHARED_RELEASE_${refused.status}: ${JSON.stringify(refused.body).slice(0, 300)}`);
  assert.deepEqual(await storedOn(legacy.request.documentId), [], "AN_UNSHARED_RELEASE_TOLD_SOMEONE");
});

test("G-1: after every case in this file, no notification row names the service identity as its recipient", async () => {
  const harness = await harnessPromise;
  assert.deepEqual(await harness.getNotifications(harness.users.serviceAnalystAgent), [], "SERVICE_IDENTITY_HOLDS_A_NOTIFICATION");
  const named = await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(NOTIFICATION_UID as never).count({
    filters: { recipient: { documentId: { $eq: harness.users.serviceAnalystAgent } } },
  } as never)) as number;
  assert.equal(named, 0, "A_NOTIFICATION_NAMES_THE_SERVICE_IDENTITY");
});
