import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { resolvePeople } from "../src/api/csrm-assessment-request/services/request-people";
import { buildNotificationFacts } from "../src/api/csrm-notification/notification-facts";
import { NOTIFICATION_UID } from "../src/api/csrm-notification/notification-kinds";
import { CSRM_NOTIFICATION_OPERATIONS } from "../src/api/csrm-notification/operations";
import { projectNotification, type NotificationRow } from "../src/api/csrm-notification/services/notification-projection";
import { notify, NotificationServiceError, type NotificationEvent } from "../src/api/csrm-notification/services/notification-service";
import notificationRoutes from "../src/api/csrm-notification/routes/notifications";
import csrmAuthorization from "../src/policies/csrm-authorization";
import { FIXTURE_TITLE_PATTERN, LEAK_PATTERN } from "./fixtures/authorization-matrix";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 19.1 (D-01, D-05, D-09, D-10, D-16, D-17; NOTIFY-01): the approved CsrmNotification, mounted. A fresh boot
 * creates its table and five link tables and holds no notification; a notification written through the Document
 * Service inside a transaction is stored and linked, and leaves nothing behind when the transaction fails; and the
 * stored row reads back worded and linked for its recipient.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;

let sequence = 0;

/** A request raised by Jane, seeded directly in the submitted state, the state an analyst is assigned in. */
async function seedSubmittedRequest(): Promise<{ documentId: string; requestNumber: string; title: string }> {
  const harness = await harnessPromise;
  sequence += 1;
  const requestNumber = `NOTIFY-${String(sequence).padStart(3, "0")}`;
  const title = `Notification request ${sequence}`;
  const documentId = await harness.createAssessmentRequestFixture({
    requestNumber,
    title,
    requestStatus: "submitted",
    requestor: "owner",
    submittedDate: "2026-10-01T00:00:00.000Z",
  });
  return { documentId, requestNumber, title };
}

/** The data of a `request-assigned` notification told to the second analyst, assigned by Bob, about `requestId`. */
async function requestAssignedData(requestId: string, notifiedAt: string): Promise<Json> {
  const harness = await harnessPromise;
  return {
    recipient: harness.users.secondAnalyst,
    recipientPart: "security-analyst",
    kind: "request-assigned",
    assessmentRequest: requestId,
    facts: buildNotificationFacts("request-assigned", { actorDocumentId: harness.users.analyst }),
    notifiedAt,
  };
}

/**
 * How many notifications name no request this file created: every request it creates is numbered `NOTIFY-`, so on a
 * fresh boot this counts what the boot itself wrote, whichever tests ran before.
 */
async function notificationsOutsideThisFile(): Promise<number> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend) => {
    const [row] = await (backend.db.connection("csrm_notifications as n")
      .leftJoin("csrm_notifications_assessment_request_lnk as nrq", "nrq.csrm_notification_id", "n.id")
      .leftJoin("csrm_assessment_requests as r", "r.id", "nrq.csrm_assessment_request_id")
      .where((outside) => { outside.whereNull("r.id").orWhere("r.request_number", "not like", "NOTIFY-%"); })
      .count({ total: "n.id" }) as unknown as Promise<Array<{ total: unknown }>>);
    return Number(row?.total ?? Number.NaN);
  });
}

async function countNotificationRows(): Promise<number> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend) => {
    const [row] = await (backend.db.connection("csrm_notifications").count({ total: "id" }) as unknown as Promise<Array<{ total: unknown }>>);
    return Number(row?.total ?? Number.NaN);
  });
}

function relation(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Json : null;
}

/** The read-time row plan 19.1-03's repository returns, built here from the Document Service's populated row. */
function notificationRow(document: Json): NotificationRow {
  const request = relation(document.assessmentRequest);
  assert.ok(request, "NOTIFICATION_REQUEST_NOT_POPULATED");
  const questionnaire = relation(document.questionnaire);
  const assessment = relation(document.assessment);
  return {
    documentId: String(document.documentId),
    kind: String(document.kind),
    recipientPart: String(document.recipientPart),
    facts: document.facts,
    notifiedAt: new Date(String(document.notifiedAt)),
    readAt: document.readAt === null || document.readAt === undefined ? null : new Date(String(document.readAt)),
    request: {
      documentId: String(request.documentId),
      requestNumber: String(request.requestNumber),
      title: String(request.title),
      requestStatus: String(request.requestStatus),
    },
    questionnaire: questionnaire === null ? null : {
      documentId: String(questionnaire.documentId),
      questionnaireNumber: String(questionnaire.questionnaireNumber),
      title: String(questionnaire.title),
    },
    assessment: assessment === null ? null : {
      documentId: String(assessment.documentId),
      assessmentNumber: String(assessment.assessmentNumber),
    },
  };
}

test("a fresh boot creates csrm_notifications and its five link tables, and holds no notification (D-01, D-10)", async () => {
  const harness = await harnessPromise;
  // listTableColumns reads `PRAGMA table_info(<table>)`: the record's names, confirmed on a fresh boot (research A1).
  const columns = await harness.listTableColumns("csrm_notifications");
  for (const column of ["id", "document_id", "recipient_part", "kind", "facts", "notified_at", "read_at"]) {
    assert.ok(columns.includes(column), `NOTIFICATION_COLUMN_MISSING_${column}`);
  }
  for (const [table, target] of [
    ["csrm_notifications_recipient_lnk", "idambox_user_id"],
    ["csrm_notifications_assessment_request_lnk", "csrm_assessment_request_id"],
    ["csrm_notifications_questionnaire_lnk", "csrm_questionnaire_id"],
    ["csrm_notifications_assessment_lnk", "csrm_assessment_id"],
    ["csrm_notifications_risk_lnk", "csrm_risk_id"],
  ] as const) {
    const linkColumns = await harness.listTableColumns(table);
    assert.ok(linkColumns.includes("csrm_notification_id"), `NOTIFICATION_OWNER_COLUMN_MISSING_${table}`);
    assert.ok(linkColumns.includes(target), `NOTIFICATION_TARGET_COLUMN_MISSING_${table}`);
  }
  // No inverse attribute (D-01): no existing type gains a notification column.
  for (const table of ["idambox_users", "csrm_assessment_requests", "csrm_questionnaires", "csrm_assessments", "csrm_risks"]) {
    const other = await harness.listTableColumns(table);
    assert.ok(other.length > 0, `TABLE_MISSING_${table}`);
    assert.equal(other.some((column) => column.includes("notification")), false, `UNEXPECTED_NOTIFICATION_COLUMN_ON_${table}`);
  }
  // No backfill and no seed (D-10): the seeded requests, questionnaires and assessments notify nobody.
  assert.equal(await notificationsOutsideThisFile(), 0, "NOTIFICATION_SEEDED");
});

test("a notification created inside a transaction is stored for its recipient and linked to its request (D-01, D-05)", async () => {
  const harness = await harnessPromise;
  const request = await seedSubmittedRequest();
  const data = await requestAssignedData(request.documentId, "2026-10-24T01:02:03.000Z");

  const created = await harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(async () => (
    backend.documents(NOTIFICATION_UID as never).create({ data } as never) as Promise<Json>
  )));

  const [row, ...rest] = (await harness.getNotifications(harness.users.secondAnalyst))
    .filter((notification) => relation(notification.assessmentRequest)?.documentId === request.documentId);
  assert.equal(rest.length, 0, "NOTIFICATION_WRITTEN_TWICE");
  assert.ok(row, "NOTIFICATION_NOT_STORED");
  assert.equal(row.documentId, created.documentId, "NOTIFICATION_DOCUMENT_ID_CHANGED");
  assert.equal(relation(row.recipient)?.documentId, harness.users.secondAnalyst, "NOTIFICATION_RECIPIENT_NOT_LINKED");
  assert.equal(row.recipientPart, "security-analyst");
  assert.equal(row.kind, "request-assigned");
  assert.deepEqual(row.facts, { schemaVersion: 1, actorDocumentId: harness.users.analyst }, "NOTIFICATION_FACTS_CHANGED");
  assert.equal(new Date(String(row.notifiedAt)).toISOString(), "2026-10-24T01:02:03.000Z");
  assert.equal(row.readAt ?? null, null, "NOTIFICATION_STORED_READ");
  const linked = relation(row.assessmentRequest);
  assert.equal(linked?.requestNumber, request.requestNumber, "NOTIFICATION_REQUEST_NOT_LINKED");
  assert.equal(row.questionnaire ?? null, null);
  assert.equal(row.assessment ?? null, null);
  assert.equal(row.risk ?? null, null);
  // Nobody else is told: the notification is the recipient's alone.
  for (const other of [harness.users.analyst, harness.users.owner]) {
    const theirs = (await harness.getNotifications(other)).filter((notification) => notification.documentId === created.documentId);
    assert.equal(theirs.length, 0, "NOTIFICATION_TOLD_TO_ANOTHER_PERSON");
  }
});

test("rollback: a transaction that fails after the notification is created leaves no notification and no event (D-05)", async () => {
  const harness = await harnessPromise;
  const before = await countNotificationRows();

  // The event fails after its notification was written: the notification goes with it.
  const thrown = await seedSubmittedRequest();
  const thrownData = await requestAssignedData(thrown.documentId, "2026-10-24T02:00:00.000Z");
  await assert.rejects(harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(async () => {
    await backend.documents(NOTIFICATION_UID as never).create({ data: thrownData } as never);
    throw new Error("the event failed after its notification was written");
  })), /the event failed after its notification was written/);

  // The notification write fails: the event's own write goes with it (the existing injector, D-05).
  const failed = await seedSubmittedRequest();
  const failedData = await requestAssignedData(failed.documentId, "2026-10-24T03:00:00.000Z");
  await assert.rejects(harness.withDocumentWriteFailure(NOTIFICATION_UID, "create", 1, () => harness.withBackendFixture(
    (backend: Core.Strapi) => backend.db.transaction(async () => {
      await backend.documents("api::csrm-assessment-request.csrm-assessment-request").update({
        documentId: failed.documentId,
        data: { title: "Renamed by the failed event" },
      } as never);
      await backend.documents(NOTIFICATION_UID as never).create({ data: failedData } as never);
    }),
  )), /unexpected api::csrm-notification\.csrm-notification create infrastructure detail/);

  assert.equal(await countNotificationRows(), before, "NOTIFICATION_SURVIVED_ROLLBACK");
  const mine = await harness.getNotifications(harness.users.secondAnalyst);
  for (const requestId of [thrown.documentId, failed.documentId]) {
    assert.equal(mine.some((notification) => relation(notification.assessmentRequest)?.documentId === requestId), false, "NOTIFICATION_SURVIVED_ROLLBACK");
  }
  const request = await harness.getRequest(failed.documentId);
  assert.equal(request?.title, failed.title, "EVENT_SURVIVED_NOTIFICATION_FAILURE");
});

test("the stored notification reads back worded for its recipient and linked to the analyst request page (D-16, D-17)", async () => {
  const harness = await harnessPromise;
  const request = await seedSubmittedRequest();
  const data = await requestAssignedData(request.documentId, "2026-10-24T04:05:06.000Z");
  await harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(async () => {
    await backend.documents(NOTIFICATION_UID as never).create({ data } as never);
  }));
  const [document] = (await harness.getNotifications(harness.users.secondAnalyst))
    .filter((notification) => relation(notification.assessmentRequest)?.documentId === request.documentId);
  assert.ok(document, "NOTIFICATION_NOT_STORED");
  const row = notificationRow(document);

  const people = await harness.withBackendFixture((backend: Core.Strapi) => resolvePeople(
    backend as unknown as Parameters<typeof resolvePeople>[0],
    [harness.users.analyst],
  ));
  const view = projectNotification(row, people);
  assert.ok(view, "NOTIFICATION_NOT_PROJECTED");
  assert.deepEqual(view, {
    documentId: row.documentId,
    kind: "request-assigned",
    notifiedAt: "2026-10-24T04:05:06.000Z",
    readAt: null,
    sentence: `Bob Doe assigned you a request: ${request.requestNumber} · ${request.title}`,
    recordNumber: request.requestNumber,
    recordTitle: request.title,
    destination: `/app/review/requests/${encodeURIComponent(request.documentId)}`,
  });
  // The projection carries no facts envelope and no person's id (T-19.1-03).
  assert.equal(JSON.stringify(view).includes(harness.users.analyst), false, "NOTIFICATION_PROJECTION_LEAKS_FACTS");
});

/*
 * 19.1-03: the notification service. `notify` writes through the Document Service inside the event's own transaction,
 * so the notification exists exactly when its event does (D-05).
 */

/** A request raised by Jane with a released questionnaire: the event a `questionnaire-released` notification reports. */
async function seedReleasedQuestionnaire(): Promise<{ request: { documentId: string; title: string }; questionnaire: string }> {
  const harness = await harnessPromise;
  const request = await seedSubmittedRequest();
  const { questionnaire } = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: request.documentId, released: true, answerState: "none" });
  return { request, questionnaire };
}

function releaseEvent(actorDocumentId: string, requestDocumentId: string, questionnaireDocumentId: string): NotificationEvent {
  return { kind: "questionnaire-released", actorDocumentId, requestDocumentId, questionnaireDocumentId, at: new Date("2026-10-24T06:00:00.000Z") };
}

test("notify refuses to run outside a transaction and writes nothing (D-05)", async () => {
  const harness = await harnessPromise;
  const { request, questionnaire } = await seedReleasedQuestionnaire();
  const before = await countNotificationRows();
  await assert.rejects(
    harness.withBackendFixture((backend: Core.Strapi) => notify(backend as never, releaseEvent(harness.users.analyst, request.documentId, questionnaire))),
    (error: unknown) => error instanceof NotificationServiceError,
  );
  assert.equal(await countNotificationRows(), before, "NOTIFICATION_WRITTEN_OUTSIDE_A_TRANSACTION");
});

test("rollback: notify inside a failing event leaves no notification, and a failing notification write fails the event (D-05)", async () => {
  const harness = await harnessPromise;
  const before = await countNotificationRows();

  // The event fails after notify wrote its notification: the notification goes with it.
  const thrown = await seedReleasedQuestionnaire();
  await assert.rejects(harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(async () => {
    const written = await notify(backend as never, releaseEvent(harness.users.analyst, thrown.request.documentId, thrown.questionnaire));
    assert.equal(written.length, 1, "NOTIFY_WROTE_NOTHING_BEFORE_THE_FAILURE");
    throw new Error("the release failed after notify");
  })), /the release failed after notify/);
  assert.equal(await countNotificationRows(), before, "NOTIFICATION_SURVIVED_ROLLBACK");

  // The notification write fails inside notify: notify throws and the event's own write rolls back with it.
  const failed = await seedReleasedQuestionnaire();
  await assert.rejects(harness.withDocumentWriteFailure(NOTIFICATION_UID, "create", 1, () => harness.withBackendFixture(
    (backend: Core.Strapi) => backend.db.transaction(async () => {
      await backend.documents("api::csrm-assessment-request.csrm-assessment-request").update({
        documentId: failed.request.documentId,
        data: { title: "Renamed by the failed release" },
      } as never);
      await notify(backend as never, releaseEvent(harness.users.analyst, failed.request.documentId, failed.questionnaire));
    }),
  )), /unexpected api::csrm-notification\.csrm-notification create infrastructure detail/);
  assert.equal(await countNotificationRows(), before, "NOTIFICATION_SURVIVED_ROLLBACK");
  const request = await harness.getRequest(failed.request.documentId);
  assert.equal(request?.title, failed.request.title, "EVENT_SURVIVED_NOTIFICATION_FAILURE");
  const failedEvents = [thrown.request.documentId, failed.request.documentId];
  assert.equal((await harness.getNotifications(harness.users.owner))
    .some((notification) => failedEvents.includes(String(relation(notification.assessmentRequest)?.documentId))), false, "NOTIFICATION_SURVIVED_ROLLBACK");
});

/*
 * 19.1-03: the four recipient rules (D-06 to D-08). Each event tells exactly its eligible recipients, in the part the
 * rule names, and nobody else: never the actor, never an inactive user, and nobody for "the assigned analyst" while the
 * request is unassigned.
 */

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const RECIPIENT_TIME = new Date("2026-09-20T08:00:00.000Z");

/** A request raised by `requestorDocumentId`, assigned to `assigneeDocumentId` when given. */
async function seedRequestFor(requestorDocumentId: string, assigneeDocumentId?: string): Promise<string> {
  const harness = await harnessPromise;
  sequence += 1;
  const documentId = await harness.createFixtureDocument(REQUEST_UID, {
    requestNumber: `NOTIFY-${String(sequence).padStart(3, "0")}`,
    title: `Notification request ${sequence}`,
    requestStatus: "questionnaire-in-progress",
    requestor: requestorDocumentId,
    submittedDate: "2026-09-01T00:00:00.000Z",
  });
  if (assigneeDocumentId !== undefined) {
    await harness.updateFixtureDocument(REQUEST_UID, documentId, { assignedAnalyst: assigneeDocumentId, assignedAt: "2026-09-02T00:00:00.000Z" });
  }
  return documentId;
}

/** Runs `notify` for `event` inside one transaction and returns how many notifications it wrote. */
async function notifyInTransaction(event: NotificationEvent): Promise<number> {
  const harness = await harnessPromise;
  // Phase 20 (D-25): notify returns the notifications it wrote; these tests count them.
  return (await harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(() => notify(backend as never, event)))).length;
}

/** The notifications told to `userDocumentId` about `requestDocumentId`, as `{ kind, part }`, newest first. */
async function toldAbout(userDocumentId: string, requestDocumentId: string): Promise<Array<{ kind: unknown; part: unknown }>> {
  const harness = await harnessPromise;
  return (await harness.getNotifications(userDocumentId))
    .filter((notification) => relation(notification.assessmentRequest)?.documentId === requestDocumentId)
    .map((notification) => ({ kind: notification.kind, part: notification.recipientPart }));
}

test("request-assigned tells the new assignee in the security-analyst part, never an analyst who assigns themselves or an inactive one (D-06, D-08)", async () => {
  const harness = await harnessPromise;
  const { owner, analyst, secondAnalyst, inactiveAnalyst } = harness.users;

  const request = await seedRequestFor(owner);
  assert.equal(await notifyInTransaction({ kind: "request-assigned", actorDocumentId: analyst, requestDocumentId: request, assigneeDocumentId: secondAnalyst, at: RECIPIENT_TIME }), 1);
  assert.deepEqual(await toldAbout(secondAnalyst, request), [{ kind: "request-assigned", part: "security-analyst" }]);
  for (const other of [owner, analyst]) assert.deepEqual(await toldAbout(other, request), [], "ASSIGNMENT_TOLD_TO_ANOTHER_PERSON");

  const selfAssigned = await seedRequestFor(owner);
  assert.equal(await notifyInTransaction({ kind: "request-assigned", actorDocumentId: analyst, requestDocumentId: selfAssigned, assigneeDocumentId: analyst, at: RECIPIENT_TIME }), 0);
  assert.deepEqual(await toldAbout(analyst, selfAssigned), [], "ACTOR_TOLD_OF_THEIR_OWN_ASSIGNMENT");

  const toInactive = await seedRequestFor(owner);
  assert.equal(await notifyInTransaction({ kind: "request-assigned", actorDocumentId: analyst, requestDocumentId: toInactive, assigneeDocumentId: inactiveAnalyst, at: RECIPIENT_TIME }), 0);
  assert.deepEqual(await toldAbout(inactiveAnalyst, toInactive), [], "INACTIVE_USER_TOLD");
});

test("questionnaire-submitted tells the assigned analyst, read under the request lock, and nobody while the request is unassigned (D-06, D-08)", async () => {
  const harness = await harnessPromise;
  const { owner, secondAnalyst } = harness.users;

  const assigned = await seedRequestFor(owner, secondAnalyst);
  const { questionnaire } = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: assigned, released: true, answerState: "submitted" });
  assert.equal(await notifyInTransaction({ kind: "questionnaire-submitted", actorDocumentId: owner, requestDocumentId: assigned, questionnaireDocumentId: questionnaire, at: RECIPIENT_TIME }), 1);
  assert.deepEqual(await toldAbout(secondAnalyst, assigned), [{ kind: "questionnaire-submitted", part: "security-analyst" }]);
  assert.deepEqual(await toldAbout(owner, assigned), [], "SUBMITTER_TOLD_OF_THEIR_OWN_SUBMISSION");

  const unassigned = await seedRequestFor(owner);
  const pool = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: unassigned, released: true, answerState: "submitted" });
  assert.equal(await notifyInTransaction({ kind: "questionnaire-submitted", actorDocumentId: owner, requestDocumentId: unassigned, questionnaireDocumentId: pool.questionnaire, at: RECIPIENT_TIME }), 0);
  for (const analyst of [harness.users.analyst, secondAnalyst]) assert.deepEqual(await toldAbout(analyst, unassigned), [], "UNASSIGNED_SUBMISSION_FANNED_OUT");
});

test("note-added tells the part opposite the note's author part, and nobody for an analyst while unassigned (D-08, D-11)", async () => {
  const harness = await harnessPromise;
  const { owner, analyst, secondAnalyst } = harness.users;

  const request = await seedRequestFor(owner, secondAnalyst);
  const fromAnalyst = { documentId: "note-from-analyst", sequence: 1, authorPart: "security-analyst" as const };
  assert.equal(await notifyInTransaction({ kind: "note-added", actorDocumentId: analyst, requestDocumentId: request, note: fromAnalyst, at: RECIPIENT_TIME }), 1);
  assert.deepEqual(await toldAbout(owner, request), [{ kind: "note-added", part: "requestor" }]);
  assert.deepEqual(await toldAbout(secondAnalyst, request), [], "ANALYST_NOTE_TOLD_TO_THE_ANALYST_PART");

  const fromRequestor = { documentId: "note-from-requestor", sequence: 2, authorPart: "requestor" as const };
  assert.equal(await notifyInTransaction({ kind: "note-added", actorDocumentId: owner, requestDocumentId: request, note: fromRequestor, at: RECIPIENT_TIME }), 1);
  assert.deepEqual(await toldAbout(secondAnalyst, request), [{ kind: "note-added", part: "security-analyst" }]);
  const stored = (await harness.getNotifications(secondAnalyst)).find((notification) => relation(notification.assessmentRequest)?.documentId === request);
  assert.deepEqual(stored?.facts, { schemaVersion: 1, actorDocumentId: owner, noteDocumentId: "note-from-requestor", noteSequence: 2 });

  const unassigned = await seedRequestFor(owner);
  assert.equal(await notifyInTransaction({ kind: "note-added", actorDocumentId: owner, requestDocumentId: unassigned, note: { ...fromRequestor, documentId: "note-unassigned" }, at: RECIPIENT_TIME }), 0);
  for (const someone of [analyst, secondAnalyst]) assert.deepEqual(await toldAbout(someone, unassigned), [], "UNASSIGNED_NOTE_FANNED_OUT");
});

test("a request raised by a Security Analyst tells that analyst in the requestor part (D-08)", async () => {
  const harness = await harnessPromise;
  const { analyst, secondAnalyst } = harness.users;
  const request = await seedRequestFor(secondAnalyst, analyst);
  const { questionnaire } = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: request, released: true, answerState: "none" });
  assert.equal(await notifyInTransaction({ kind: "questionnaire-released", actorDocumentId: analyst, requestDocumentId: request, questionnaireDocumentId: questionnaire, at: RECIPIENT_TIME }), 1);
  assert.deepEqual(await toldAbout(secondAnalyst, request), [{ kind: "questionnaire-released", part: "requestor" }]);
  const later = new Date(RECIPIENT_TIME.getTime() + 60_000);
  assert.equal(await notifyInTransaction({ kind: "note-added", actorDocumentId: analyst, requestDocumentId: request, note: { documentId: "note-to-analyst-requestor", sequence: 1, authorPart: "security-analyst" }, at: later }), 1);
  assert.deepEqual(await toldAbout(secondAnalyst, request), [
    { kind: "note-added", part: "requestor" },
    { kind: "questionnaire-released", part: "requestor" },
  ]);
});

test("notify refuses an unknown kind and an event missing the relation its kind needs (D-05)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequestFor(harness.users.owner, harness.users.secondAnalyst);
  const refused: NotificationEvent[] = [
    { kind: "risk-accepted" as never, actorDocumentId: harness.users.analyst, requestDocumentId: request, at: RECIPIENT_TIME },
    { kind: "questionnaire-released", actorDocumentId: harness.users.analyst, requestDocumentId: request, at: RECIPIENT_TIME },
    { kind: "assessment-released", actorDocumentId: harness.users.analyst, requestDocumentId: request, at: RECIPIENT_TIME },
    { kind: "request-assigned", actorDocumentId: harness.users.analyst, requestDocumentId: request, at: RECIPIENT_TIME },
    { kind: "note-added", actorDocumentId: harness.users.analyst, requestDocumentId: request, at: RECIPIENT_TIME },
  ];
  const before = await countNotificationRows();
  for (const event of refused) {
    await assert.rejects(notifyInTransaction(event), (error: unknown) => error instanceof NotificationServiceError, `NOT_REFUSED_${String(event.kind)}`);
  }
  assert.equal(await countNotificationRows(), before, "REFUSED_EVENT_WROTE_A_NOTIFICATION");
});

/*
 * G-1 (the pilot's ruling of 2026-10-18): no notification is ever written for the Security Analyst Agent or any
 * registered source service identity. The writer skips such a candidate at fan-out; the same event told to an eligible
 * person still writes exactly one row, so the skip is per candidate, never the whole kind.
 */

let sourceServiceUser: Promise<string> | undefined;

/**
 * Registers an identity source as iam-human-selectors.integration.test.ts does, once per file, and returns its service
 * user.
 */
async function registeredSourceServiceUser(): Promise<string> {
  const harness = await harnessPromise;
  sourceServiceUser ??= harness.withBackendFixture(async (backend: Core.Strapi) => {
    const root = path.resolve(__dirname, "../../..");
    const { registerIdentitySource } = require(path.join(root, "dist/src/iam/identity/source-registration")) as typeof import("../src/iam/identity/source-registration");
    const source = await registerIdentitySource(backend, {
      name: "Notification source", username: "notification-service", email: "notification-service@idambox.test", displayName: "Notification Service",
    });
    return source.serviceUser.documentId;
  });
  return sourceServiceUser;
}

test("G-1: notify writes no row for the Security Analyst Agent or a registered source service, as assignee or as requestor", async () => {
  const harness = await harnessPromise;
  const { owner, analyst, secondAnalyst, serviceAnalystAgent } = harness.users;
  const sourceService = await registeredSourceServiceUser();

  for (const [label, identity] of [["SERVICE_ANALYST_AGENT", serviceAnalystAgent], ["SOURCE_SERVICE", sourceService]] as const) {
    // As the new assignee of a request-assigned event; the same event to an eligible analyst writes exactly one row.
    const assigned = await seedRequestFor(owner);
    assert.equal(await notifyInTransaction({ kind: "request-assigned", actorDocumentId: analyst, requestDocumentId: assigned, assigneeDocumentId: identity, at: RECIPIENT_TIME }), 0, `${label}_TOLD_AS_ASSIGNEE`);
    assert.equal(await notifyInTransaction({ kind: "request-assigned", actorDocumentId: analyst, requestDocumentId: assigned, assigneeDocumentId: secondAnalyst, at: RECIPIENT_TIME }), 1, `${label}_SKIP_WAS_NOT_PER_CANDIDATE`);
    assert.deepEqual(await toldAbout(secondAnalyst, assigned), [{ kind: "request-assigned", part: "security-analyst" }]);

    // As the requestor of a request whose questionnaire is released; the same event on Jane's request tells Jane once.
    const raised = await seedRequestFor(identity, secondAnalyst);
    const released = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: raised, released: true, answerState: "none" });
    assert.equal(await notifyInTransaction({ kind: "questionnaire-released", actorDocumentId: analyst, requestDocumentId: raised, questionnaireDocumentId: released.questionnaire, at: RECIPIENT_TIME }), 0, `${label}_TOLD_AS_REQUESTOR`);
    const eligible = await seedRequestFor(owner, secondAnalyst);
    const eligibleRelease = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: eligible, released: true, answerState: "none" });
    assert.equal(await notifyInTransaction({ kind: "questionnaire-released", actorDocumentId: analyst, requestDocumentId: eligible, questionnaireDocumentId: eligibleRelease.questionnaire, at: RECIPIENT_TIME }), 1, `${label}_SKIP_WAS_NOT_PER_CANDIDATE`);

    assert.deepEqual(await harness.getNotifications(identity), [], `${label}_HOLDS_A_NOTIFICATION`);
  }
});

/*
 * 19.1-04: the three operations (D-03, D-36; G-1). Each person reaches their own notifications through Strapi and only
 * theirs: the recipient is the resolved IdamBox User in ctx.state, never a query or body value, and the service identity
 * is refused every operation in the notifications' own sentence and offered none of them.
 */

const NOTIFICATION_REFUSED_TO_AUTOMATION = "CSRM notifications are refused to automation identities.";
const FUNCTION_API_DENIED = "CSRM FunctionAPI access is denied.";
const SUMMARY_PATH = "/api/v1/notifications/summary";
const SUMMARY_OPERATION = "GET:/api/v1/notifications/summary";

type HarnessResponse = { status: number; body: Json };

/** One mounted request as `identity`, with its parsed body (an empty body reads as `{}`). */
async function call(identity: string | undefined, requestPath: string, init?: RequestInit): Promise<HarnessResponse> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: requestPath, ...(identity === undefined ? {} : { identity }), ...(init ? { init } : {}) });
  const text = await response.text();
  if (text.length === 0) return { status: response.status, body: {} };
  try {
    return { status: response.status, body: JSON.parse(text) as Json };
  } catch {
    // Strapi answers an unmounted method in plain text; keep it readable for the assertion that reports it.
    return { status: response.status, body: { text } };
  }
}

function dataOf(response: HarnessResponse): Json {
  const data = relation(response.body.data);
  assert.ok(data, `NO_DATA_${response.status}: ${JSON.stringify(response.body).slice(0, 300)}`);
  return data;
}

function errorMessageOf(response: HarnessResponse): unknown {
  return relation(response.body.error)?.message;
}

type PolicyConfig = Parameters<typeof csrmAuthorization>[1];

/** The csrm-authorization config the notification router gives `routePath`, read from the router itself. */
function notificationRouteConfig(method: string, routePath: string): PolicyConfig {
  const route = ((notificationRoutes as unknown as { routes: unknown }).routes as Array<{ method: string; path: string; config?: { policies?: unknown[] } }>)
    .find((candidate) => candidate.method === method && candidate.path === routePath);
  assert.ok(route, `NOTIFICATION_ROUTE_MISSING_${method}_${routePath}`);
  const policy = (route.config?.policies ?? []).find((entry) => (entry as { name?: string }).name === "global::csrm-authorization") as { config?: PolicyConfig } | undefined;
  assert.ok(policy?.config, `NOTIFICATION_ROUTE_UNAUTHORISED_${method}_${routePath}`);
  return policy.config;
}

/*
 * The sentence the policy refuses `userDocumentId` in, run against the mounted backend with the route's own config: the
 * HTTP surface answers every policy refusal with Strapi's generic message (exports.integration.test.ts does the same).
 */
async function policyRefusal(method: string, routePath: string, userDocumentId: string): Promise<string | null> {
  const harness = await harnessPromise;
  const config = notificationRouteConfig(method, routePath);
  return harness.withBackendFixture(async (backend: Core.Strapi) => {
    let refusal: string | null = null;
    const allowed = await csrmAuthorization(
      { state: { idamboxUser: { documentId: userDocumentId } }, params: {}, query: {}, forbidden: (message: string) => { refusal = message; } },
      config,
      { strapi: backend },
    );
    return allowed ? null : refusal ?? "REFUSED_WITHOUT_A_MESSAGE";
  });
}

/** A questionnaire-released notification told to Jane, at a time before the server's clock. */
async function notifyJaneOfARelease(): Promise<{ request: { documentId: string; title: string }; questionnaire: string }> {
  const harness = await harnessPromise;
  const released = await seedReleasedQuestionnaire();
  assert.equal(await notifyInTransaction({
    kind: "questionnaire-released", actorDocumentId: harness.users.analyst, requestDocumentId: released.request.documentId,
    questionnaireDocumentId: released.questionnaire, at: RECIPIENT_TIME,
  }), 1, "JANE_NOT_TOLD_OF_THE_RELEASE");
  return released;
}

test("mounted: each person's GET /api/v1/notifications/summary counts only their own unread notifications, and the service identity is refused (D-03, D-36)", async () => {
  const harness = await harnessPromise;
  const before = await call(harness.identities.owner, SUMMARY_PATH);
  assert.equal(before.status, 200, `JANE_SUMMARY_${before.status}: ${JSON.stringify(before.body).slice(0, 300)}`);
  const unreadBefore = dataOf(before).unread;
  assert.equal(typeof unreadBefore, "number", "SUMMARY_UNREAD_NOT_A_NUMBER");
  const mayaBefore = dataOf(await call(harness.identities.otherRequestor, SUMMARY_PATH)).unread;
  assert.equal(typeof mayaBefore, "number", "MAYA_SUMMARY_UNREAD_NOT_A_NUMBER");

  await notifyJaneOfARelease();
  const after = await call(harness.identities.owner, SUMMARY_PATH);
  assert.equal(after.status, 200);
  const summary = dataOf(after);
  // Exactly one more: the notification just told to Jane, and nothing of anyone else's.
  assert.deepEqual(Object.keys(summary).sort(), ["asOf", "unread"], "SUMMARY_NOT_CLOSED");
  assert.equal(summary.unread, (unreadBefore as number) + 1, "SUMMARY_DID_NOT_COUNT_JANE_S_NOTIFICATION");
  assert.equal(typeof summary.asOf, "string");
  assert.ok(Date.parse(String(summary.asOf)) <= Date.now(), "SUMMARY_AS_OF_IN_THE_FUTURE");

  // Maya's figure does not move: Jane's notification is never hers.
  const maya = await call(harness.identities.otherRequestor, SUMMARY_PATH);
  assert.equal(maya.status, 200);
  assert.equal(dataOf(maya).unread, mayaBefore, "MAYA_COUNTED_ANOTHER_PERSON_S_NOTIFICATION");

  // The service identity is refused 403, in the notifications' own sentence, never the exports'.
  const agent = await call(harness.identities.serviceAnalystAgent, SUMMARY_PATH);
  assert.equal(agent.status, 403);
  assert.doesNotMatch(JSON.stringify(agent.body), /export/i);
  assert.equal(await policyRefusal("GET", "/v1/notifications/summary", harness.users.serviceAnalystAgent), NOTIFICATION_REFUSED_TO_AUTOMATION);

  // No query key is accepted, a recipient least of all.
  for (const query of [`?recipient=${encodeURIComponent(harness.users.owner)}`, "?recipient=", "?view=unread", "?foo=1"]) {
    const refused = await call(harness.identities.otherRequestor, `${SUMMARY_PATH}${query}`);
    assert.equal(refused.status, 400, `SUMMARY_QUERY_ACCEPTED_${query}`);
    assert.equal(errorMessageOf(refused), "CSRM notification query is invalid.");
  }
});

test("effective access offers the notification operations to every human and withholds them from the service identity (G-1)", async () => {
  const harness = await harnessPromise;
  const operationsOf = async (identity: string): Promise<string[]> => {
    const response = await call(identity, "/api/v1/me/access");
    assert.equal(response.status, 200, `ACCESS_${identity}_${response.status}`);
    return dataOf(response).operations as string[];
  };
  const notificationOperations: readonly string[] = Object.values(CSRM_NOTIFICATION_OPERATIONS);
  assert.ok(notificationOperations.includes(SUMMARY_OPERATION) && notificationOperations.length === 3, "NOTIFICATION_OPERATIONS_CHANGED");
  const withheld = await operationsOf(harness.identities.serviceAnalystAgent);
  for (const operation of notificationOperations) {
    assert.ok(!withheld.includes(operation), `SERVICE_IDENTITY_OFFERED_${operation}`);
  }
  for (const [label, identity] of [["JANE", harness.identities.owner], ["MAYA", harness.identities.otherRequestor], ["BOB", harness.identities.analyst]] as const) {
    const offered = await operationsOf(identity);
    for (const operation of notificationOperations) assert.ok(offered.includes(operation), `${label}_NOT_OFFERED_${operation}`);
  }
});

/*
 * 19.1-04 Task 2: the list and the mark (D-03, D-15 to D-19, D-23). Closed queries and bodies, hidden-means-missing for
 * the whole call, no write on a read, and Mark all as read bounded by the view the person saw, with its Undo.
 */

const LIST_PATH = "/api/v1/notifications";
const MARK_PATH = "/api/v1/notifications/read";
const NOTIFICATION_NOT_FOUND = "CSRM notification was not found.";

/** Every notification's read time, by documentId, straight from the table: the whole store, so any stray write shows. */
async function readTimes(): Promise<Record<string, unknown>> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend: Core.Strapi) => {
    const rows = await (backend.db.connection("csrm_notifications").select("document_id", "read_at").orderBy("id") as unknown as Promise<Array<{ document_id: string; read_at: unknown }>>);
    return Object.fromEntries(rows.map((row) => [row.document_id, row.read_at ?? null]));
  });
}

function post(body: unknown): RequestInit {
  return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function itemsOf(response: HarnessResponse): Json[] {
  assert.ok(Array.isArray(response.body.data), `LIST_DATA_NOT_A_LIST_${response.status}: ${JSON.stringify(response.body).slice(0, 300)}`);
  return response.body.data as Json[];
}

function metaOf(response: HarnessResponse): Json {
  const meta = relation(response.body.meta);
  assert.ok(meta, "LIST_META_MISSING");
  return meta;
}

function totalOf(response: HarnessResponse): number {
  const total = relation(metaOf(response).pagination)?.total;
  assert.equal(typeof total, "number", "LIST_TOTAL_MISSING");
  return total as number;
}

/** A note-added notification told to Jane on `requestDocumentId` at `at`, from Bob's note; returns its documentId. */
async function notifyJaneOfANote(requestDocumentId: string, at: Date, noteSequence: number): Promise<string> {
  const harness = await harnessPromise;
  const note = { documentId: `notificationnote${noteSequence}`, sequence: noteSequence, authorPart: "security-analyst" as const };
  assert.equal(await notifyInTransaction({ kind: "note-added", actorDocumentId: harness.users.analyst, requestDocumentId, note, at }), 1, "JANE_NOT_TOLD_OF_THE_NOTE");
  const told = (await harness.getNotifications(harness.users.owner))
    .filter((row) => relation(row.assessmentRequest)?.documentId === requestDocumentId && relation(row.facts)?.noteSequence === noteSequence);
  assert.equal(told.length, 1, "JANE_NOTE_NOTIFICATION_NOT_FOUND");
  return String(told[0]!.documentId);
}

test("mounted: Jane lists her own notifications newest first, worded and linked, paged, and the unread view totals her unread count (D-03, D-16, D-17)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequestFor(harness.users.owner);
  const stored = await harness.getRequest(request);
  for (let index = 0; index < 11; index += 1) {
    await notifyJaneOfANote(request, new Date(RECIPIENT_TIME.getTime() + (index + 1) * 60_000), 100 + index);
  }

  const all = await call(harness.identities.owner, `${LIST_PATH}?pageSize=50`);
  assert.equal(all.status, 200, `JANE_LIST_${all.status}: ${JSON.stringify(all.body).slice(0, 300)}`);
  assert.deepEqual(Object.keys(all.body).sort(), ["data", "meta"]);
  const meta = metaOf(all);
  assert.deepEqual(Object.keys(meta).sort(), ["asOf", "pagination", "unread"], "LIST_META_NOT_CLOSED");
  assert.ok(Date.parse(String(meta.asOf)) <= Date.now(), "LIST_AS_OF_IN_THE_FUTURE");
  const items = itemsOf(all);
  assert.ok(items.length >= 11, "JANE_LIST_TOO_SHORT");
  for (const item of items) {
    assert.deepEqual(Object.keys(item).sort(), ["destination", "documentId", "kind", "notifiedAt", "readAt", "recordNumber", "recordTitle", "sentence"], "ITEM_NOT_CLOSED");
    assert.equal(typeof item.sentence, "string");
    assert.match(String(item.destination), /^\/app\//, "ITEM_DESTINATION_NOT_IN_APP");
  }
  const times = items.map((item) => Date.parse(String(item.notifiedAt)));
  assert.deepEqual(times, [...times].sort((left, right) => right - left), "LIST_NOT_NEWEST_FIRST");
  const latest = items.find((item) => String(item.destination) === `/app/requests/${request}#note-notificationnote110`);
  assert.ok(latest, "JANE_NOTE_NOTIFICATION_NOT_LISTED");
  assert.deepEqual({ kind: latest.kind, recordNumber: latest.recordNumber, recordTitle: latest.recordTitle },
    { kind: "note-added", recordNumber: stored?.requestNumber, recordTitle: stored?.title });
  assert.equal(latest.sentence, `Bob Doe added a note to a request: ${String(stored?.requestNumber)} · ${String(stored?.title)}`, "NOTE_SENTENCE_NOT_WORDED_FOR_JANE");

  // Pages of 10, in the same order, with no notification on both.
  const total = totalOf(all);
  const page1 = await call(harness.identities.owner, `${LIST_PATH}?pageSize=10&page=1`);
  const page2 = await call(harness.identities.owner, `${LIST_PATH}?page=2&pageSize=10`);
  assert.equal(page1.status, 200);
  assert.equal(page2.status, 200);
  assert.deepEqual(relation(metaOf(page1).pagination), { page: 1, pageSize: 10, pageCount: Math.ceil(total / 10), total });
  assert.equal(itemsOf(page1).length, 10);
  const paged = [...itemsOf(page1), ...itemsOf(page2)].map((item) => item.documentId);
  assert.deepEqual(paged, items.slice(0, paged.length).map((item) => item.documentId), "PAGES_NOT_IN_LIST_ORDER");

  // The unread view: only unread rows, its total the summary's unread.
  const unread = await call(harness.identities.owner, `${LIST_PATH}?view=unread&pageSize=50`);
  const summary = await call(harness.identities.owner, SUMMARY_PATH);
  assert.equal(unread.status, 200);
  assert.ok(itemsOf(unread).every((item) => item.readAt === null), "UNREAD_VIEW_HOLDS_A_READ_ROW");
  assert.equal(totalOf(unread), dataOf(summary).unread, "UNREAD_TOTAL_IS_NOT_THE_SUMMARY");
  assert.equal(metaOf(unread).unread, dataOf(summary).unread);
});

test("mounted: Maya lists only her own notifications and never a word of Jane's, and the service identity is refused the list and the mark (D-36; success criterion 4)", async () => {
  const harness = await harnessPromise;
  const jane = await notifyJaneOfARelease();
  const janeRequest = await harness.getRequest(jane.request.documentId);
  const janeNumber = String(janeRequest?.requestNumber);

  const mayaRequest = await seedRequestFor(harness.users.otherRequestor);
  const mayaRelease = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: mayaRequest, released: true, answerState: "none" });
  assert.equal(await notifyInTransaction({ kind: "questionnaire-released", actorDocumentId: harness.users.analyst, requestDocumentId: mayaRequest, questionnaireDocumentId: mayaRelease.questionnaire, at: RECIPIENT_TIME }), 1);

  for (const query of ["", "?view=unread", "?view=all&page=1&pageSize=50"]) {
    const maya = await call(harness.identities.otherRequestor, `${LIST_PATH}${query}`);
    assert.equal(maya.status, 200, `MAYA_LIST_${query}`);
    const text = JSON.stringify(maya.body);
    assert.ok(!text.includes(jane.request.documentId) && !text.includes(janeNumber) && !text.includes(jane.questionnaire), `MAYA_SAW_JANE_${query}`);
    assert.ok(itemsOf(maya).length >= 1 && itemsOf(maya).every((item) => String(item.destination) === `/app/questionnaires/${mayaRelease.questionnaire}`), `MAYA_LIST_NOT_HERS_${query}`);
  }

  const before = await readTimes();
  for (const [requestPath, init] of [[LIST_PATH, undefined], [MARK_PATH, post({ data: { all: true, asOf: new Date().toISOString() } })]] as const) {
    const agent = await call(harness.identities.serviceAnalystAgent, requestPath, init);
    assert.equal(agent.status, 403, `AGENT_ADMITTED_${requestPath}`);
    assert.doesNotMatch(JSON.stringify(agent.body), /export/i);
  }
  assert.deepEqual(await readTimes(), before, "AGENT_REFUSAL_WROTE");
  assert.equal(await policyRefusal("GET", "/v1/notifications", harness.users.serviceAnalystAgent), NOTIFICATION_REFUSED_TO_AUTOMATION);
  assert.equal(await policyRefusal("POST", "/v1/notifications/read", harness.users.serviceAnalystAgent), NOTIFICATION_REFUSED_TO_AUTOMATION);
});

test("mounted: a query or body outside the closed sets is 400 with nothing written (D-03, D-15)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequestFor(harness.users.owner);
  const mine = await notifyJaneOfANote(request, new Date(RECIPIENT_TIME.getTime() + 30 * 60_000), 200);
  const future = new Date(Date.now() + 60_000).toISOString();

  for (const query of ["?foo=1", `?recipient=${encodeURIComponent(harness.users.owner)}`, "?view=read", "?pageSize=20", "?page=0", "?page=1.5", "?page=10001", "?view=all&view=unread"]) {
    const refused = await call(harness.identities.owner, `${LIST_PATH}${query}`);
    assert.equal(refused.status, 400, `LIST_QUERY_ACCEPTED_${query}`);
    assert.equal(errorMessageOf(refused), "CSRM notification query is invalid.");
  }

  const ids51 = Array.from({ length: 51 }, (_unused, index) => `n${String(index).padStart(23, "0")}`);
  const bodies: ReadonlyArray<readonly [string, unknown]> = [
    ["TWO_FORMS", { data: { ids: [mine], read: true, all: true, asOf: new Date().toISOString() } }],
    ["EXTRA_KEY", { data: { ids: [mine], read: true, recipient: harness.users.owner } }],
    ["RECIPIENT_BESIDE_DATA", { data: { ids: [mine], read: true }, recipient: harness.users.owner }],
    ["NO_IDS", { data: { ids: [], read: true } }],
    ["FIFTY_ONE_IDS", { data: { ids: ids51, read: true } }],
    ["DUPLICATE_IDS", { data: { ids: [mine, mine], read: true } }],
    ["LONG_ID", { data: { ids: ["x".repeat(256)], read: true } }],
    ["NON_STRING_ID", { data: { ids: [42], read: true } }],
    ["READ_NOT_BOOLEAN", { data: { ids: [mine], read: "true" } }],
    ["ALL_NOT_TRUE", { data: { all: false, asOf: new Date().toISOString() } }],
    ["AS_OF_IN_THE_FUTURE", { data: { all: true, asOf: future } }],
    ["AS_OF_NOT_AN_INSTANT", { data: { all: true, asOf: "yesterday" } }],
    ["MARKED_AT_IN_THE_FUTURE", { data: { undo: true, markedAt: future } }],
    ["NO_DATA", {}],
    ["DATA_NOT_AN_OBJECT", { data: [mine] }],
  ];
  const before = await readTimes();
  for (const [label, body] of bodies) {
    const refused = await call(harness.identities.owner, MARK_PATH, post(body));
    assert.equal(refused.status, 400, `MARK_BODY_ACCEPTED_${label}: ${JSON.stringify(refused.body).slice(0, 200)}`);
    assert.equal(errorMessageOf(refused), "CSRM notification request is invalid.", label);
    assert.deepEqual(await readTimes(), before, `MARK_REFUSAL_WROTE_${label}`);
  }
});

test("mounted: Jane marks her own notification read once and unread again, and any id that is not hers to read refuses the whole call as not found (D-15, D-18, D-19)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequestFor(harness.users.owner);
  const mine = await notifyJaneOfANote(request, new Date(RECIPIENT_TIME.getTime() + 40 * 60_000), 300);
  const unreadBefore = dataOf(await call(harness.identities.owner, SUMMARY_PATH)).unread as number;

  const first = await call(harness.identities.owner, MARK_PATH, post({ data: { ids: [mine], read: true } }));
  assert.equal(first.status, 200, `JANE_MARK_${first.status}: ${JSON.stringify(first.body).slice(0, 300)}`);
  const marked = dataOf(first);
  assert.deepEqual(Object.keys(marked).sort(), ["asOf", "changed", "markedAt", "unread"], "MARK_RESULT_NOT_CLOSED");
  assert.deepEqual({ changed: marked.changed, markedAt: marked.markedAt, unread: marked.unread }, { changed: 1, markedAt: null, unread: unreadBefore - 1 });
  const readAt = (await readTimes())[mine];
  assert.notEqual(readAt, null, "MARK_DID_NOT_READ");

  const again = await call(harness.identities.owner, MARK_PATH, post({ data: { ids: [mine], read: true } }));
  assert.equal(again.status, 200);
  assert.equal(dataOf(again).changed, 0, "SECOND_MARK_CHANGED_A_ROW");
  assert.deepEqual((await readTimes())[mine], readAt, "SECOND_MARK_MOVED_THE_FIRST_READ_TIME");

  // Not hers, hidden from her now (its questionnaire returned to review), or unknown: 404 for the whole call, nothing changed.
  const hiddenRelease = await notifyJaneOfARelease();
  const hidden = (await harness.getNotifications(harness.users.owner))
    .find((row) => relation(row.assessmentRequest)?.documentId === hiddenRelease.request.documentId);
  assert.ok(hidden, "HIDDEN_FIXTURE_MISSING");
  await harness.updateFixtureDocument("api::csrm-questionnaire.csrm-questionnaire", hiddenRelease.questionnaire, { releasedAt: null });
  const unknown = "zzzzzzzzzzzzzzzzzzzzzzzz";
  const cases: ReadonlyArray<readonly [string, string, readonly string[]]> = [
    ["MAYA_MARKS_JANE_S", harness.identities.otherRequestor, [mine]],
    ["BOB_MARKS_JANE_S", harness.identities.analyst, [mine]],
    ["JANE_MARKS_HER_HIDDEN", harness.identities.owner, [String(hidden.documentId)]],
    ["JANE_MARKS_AN_UNKNOWN_ID", harness.identities.owner, [unknown]],
    ["JANE_MARKS_HERS_WITH_AN_UNKNOWN_ID", harness.identities.owner, [mine, unknown]],
  ];
  for (const [label, identity, ids] of cases) {
    for (const read of [true, false]) {
      const before = await readTimes();
      const refused = await call(identity, MARK_PATH, post({ data: { ids, read } }));
      assert.equal(refused.status, 404, `${label}_${read}_${refused.status}`);
      assert.equal(errorMessageOf(refused), NOTIFICATION_NOT_FOUND, label);
      const text = JSON.stringify(refused.body);
      assert.doesNotMatch(text, FIXTURE_TITLE_PATTERN, `${label}_LEAKED_A_TITLE`);
      assert.doesNotMatch(text, LEAK_PATTERN, `${label}_LEAKED_INTERNALS`);
      assert.ok(!text.includes(hiddenRelease.request.title) && !text.includes(mine), `${label}_DISCLOSED`);
      assert.deepEqual(await readTimes(), before, `${label}_${read}_WROTE`);
    }
  }

  const unmarked = await call(harness.identities.owner, MARK_PATH, post({ data: { ids: [mine], read: false } }));
  assert.equal(unmarked.status, 200);
  assert.deepEqual({ changed: dataOf(unmarked).changed, unread: dataOf(unmarked).unread }, { changed: 1, unread: unreadBefore });
  assert.equal((await readTimes())[mine], null, "UNREAD_MARK_DID_NOT_CLEAR");
});

test("mounted: Mark all as read reads exactly the view Jane saw, Undo restores exactly those, and Maya's Mark all touches only hers (D-19)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequestFor(harness.users.owner);
  await notifyJaneOfANote(request, new Date(RECIPIENT_TIME.getTime() + 50 * 60_000), 400);
  await notifyJaneOfANote(request, new Date(RECIPIENT_TIME.getTime() + 51 * 60_000), 401);
  const seen = await call(harness.identities.owner, `${LIST_PATH}?view=unread`);
  const asOf = String(metaOf(seen).asOf);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const later = await notifyJaneOfANote(request, new Date(), 402);
  const before = await readTimes();
  const janeRowsBefore = (await harness.getNotifications(harness.users.owner)).map((row) => String(row.documentId));
  const janeUnreadBefore = dataOf(await call(harness.identities.owner, SUMMARY_PATH)).unread as number;

  const all = await call(harness.identities.owner, MARK_PATH, post({ data: { all: true, asOf } }));
  assert.equal(all.status, 200, `MARK_ALL_${all.status}: ${JSON.stringify(all.body).slice(0, 300)}`);
  const result = dataOf(all);
  assert.equal(typeof result.markedAt, "string", "MARK_ALL_RETURNED_NO_READ_TIME");
  assert.ok((result.changed as number) >= 2, "MARK_ALL_CHANGED_TOO_FEW");
  assert.equal(result.unread, janeUnreadBefore - (result.changed as number), "MARK_ALL_LEFT_OTHER_THAN_THE_LATER_ONE");
  const afterAll = await readTimes();
  assert.equal(afterAll[later], null, "MARK_ALL_READ_A_NOTIFICATION_AFTER_THE_VIEW");
  const changedIds = Object.keys(afterAll).filter((id) => before[id] === null && afterAll[id] !== null);
  assert.equal(changedIds.length, result.changed, "MARK_ALL_COUNT_IS_NOT_THE_ROWS_IT_READ");
  assert.deepEqual(changedIds.filter((id) => !janeRowsBefore.includes(id)), [], "MARK_ALL_READ_ANOTHER_PERSON_S_ROW");

  // Maya's Undo naming Jane's read time clears none of Jane's rows: Undo reaches only the caller's own.
  const mayaUndo = await call(harness.identities.otherRequestor, MARK_PATH, post({ data: { undo: true, markedAt: result.markedAt } }));
  assert.equal(mayaUndo.status, 200, `MAYA_UNDO_${mayaUndo.status}: ${JSON.stringify(mayaUndo.body).slice(0, 300)}`);
  assert.deepEqual(await readTimes(), afterAll, "MAYA_UNDO_CLEARED_JANE_S_READ_TIMES");
  assert.equal(dataOf(mayaUndo).changed, 0, "MAYA_UNDO_CHANGED_A_ROW");

  const undo = await call(harness.identities.owner, MARK_PATH, post({ data: { undo: true, markedAt: result.markedAt } }));
  assert.equal(undo.status, 200);
  assert.deepEqual({ changed: dataOf(undo).changed, markedAt: dataOf(undo).markedAt }, { changed: result.changed, markedAt: null });
  assert.deepEqual(await readTimes(), before, "UNDO_DID_NOT_RESTORE_EXACTLY");

  // Maya's Mark all reads only Maya's.
  const mayaRequest = await seedRequestFor(harness.users.otherRequestor);
  const mayaRelease = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: mayaRequest, released: true, answerState: "none" });
  await notifyInTransaction({ kind: "questionnaire-released", actorDocumentId: harness.users.analyst, requestDocumentId: mayaRequest, questionnaireDocumentId: mayaRelease.questionnaire, at: RECIPIENT_TIME });
  const janeRows = (await harness.getNotifications(harness.users.owner)).map((row) => String(row.documentId));
  const beforeMaya = await readTimes();
  const maya = await call(harness.identities.otherRequestor, MARK_PATH, post({ data: { all: true, asOf: new Date().toISOString() } }));
  assert.equal(maya.status, 200);
  assert.equal(dataOf(maya).unread, 0);
  const afterMaya = await readTimes();
  for (const id of janeRows) assert.deepEqual(afterMaya[id], beforeMaya[id], "MAYA_MARK_ALL_READ_JANE_S");
});

test("mounted: neither the list nor the summary ever writes a read time (D-23)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequestFor(harness.users.owner);
  await notifyJaneOfANote(request, new Date(RECIPIENT_TIME.getTime() + 60 * 60_000), 500);
  const before = await readTimes();
  for (const requestPath of [LIST_PATH, `${LIST_PATH}?view=unread`, `${LIST_PATH}?view=all&page=1&pageSize=10`, SUMMARY_PATH]) {
    for (const identity of [harness.identities.owner, harness.identities.otherRequestor, harness.identities.analyst]) {
      assert.equal((await call(identity, requestPath)).status, 200, requestPath);
    }
  }
  assert.deepEqual(await readTimes(), before, "A_GET_WROTE_A_READ_TIME");
});

test("G-1: a registered source service is refused the summary, the list and the mark, and effective access offers it none of the notification operations", async () => {
  const harness = await harnessPromise;
  const identity = "notification-source-service";
  harness.registerTestIdentity(identity, await registeredSourceServiceUser());
  const before = await readTimes();
  for (const [requestPath, init] of [
    [SUMMARY_PATH, undefined],
    [LIST_PATH, undefined],
    [MARK_PATH, post({ data: { all: true, asOf: new Date().toISOString() } })],
  ] as const) {
    const refused = await call(identity, requestPath, init);
    assert.equal(refused.status, 403, `SOURCE_SERVICE_ADMITTED_${requestPath}_${refused.status}: ${JSON.stringify(refused.body).slice(0, 300)}`);
    assert.doesNotMatch(JSON.stringify(refused.body), /export/i);
  }
  // Refused earlier than the notifications' own sentence, by the generic FunctionAPI gate: it holds no birthright.
  const sourceUser = await registeredSourceServiceUser();
  for (const [method, routePath] of [["GET", "/v1/notifications/summary"], ["GET", "/v1/notifications"], ["POST", "/v1/notifications/read"]] as const) {
    assert.equal(await policyRefusal(method, routePath, sourceUser), FUNCTION_API_DENIED, `SOURCE_SERVICE_REFUSED_ELSEWHERE_${method}_${routePath}`);
  }
  assert.deepEqual(await readTimes(), before, "SOURCE_SERVICE_REFUSAL_WROTE");

  // It holds no grant for effective access either, so it is refused that read and offered nothing at all.
  const access = await call(identity, "/api/v1/me/access");
  assert.equal(access.status, 403, `SOURCE_SERVICE_OFFERED_ACCESS_${access.status}: ${JSON.stringify(access.body).slice(0, 300)}`);
  assert.equal(errorMessageOf(access), FUNCTION_API_DENIED, "SOURCE_SERVICE_ACCESS_REFUSED_ELSEWHERE");
  assert.equal(access.body.data ?? null, null, "SOURCE_SERVICE_ACCESS_CARRIED_DATA");
  const text = JSON.stringify(access.body);
  for (const operation of Object.values(CSRM_NOTIFICATION_OPERATIONS)) assert.ok(!text.includes(operation), `SOURCE_SERVICE_OFFERED_${operation}`);
});

test("mounted: a notification whose facts were damaged is still listed, at the record level and opening the record's page (D-16, D-17)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequestFor(harness.users.owner);
  const damaged = await notifyJaneOfANote(request, new Date(RECIPIENT_TIME.getTime() + 70 * 60_000), 600);
  await harness.withBackendFixture(async (backend: Core.Strapi) => {
    await backend.db.connection("csrm_notifications").where({ document_id: damaged }).update({ facts: "{not json" });
  });
  const stored = await harness.getRequest(request);
  const list = await call(harness.identities.owner, `${LIST_PATH}?pageSize=50`);
  assert.equal(list.status, 200, `DAMAGED_LIST_${list.status}: ${JSON.stringify(list.body).slice(0, 300)}`);
  const item = itemsOf(list).find((candidate) => candidate.documentId === damaged);
  assert.ok(item, "DAMAGED_NOTIFICATION_NOT_LISTED");
  assert.equal(item.sentence, `New note on a request: ${String(stored?.requestNumber)} · ${String(stored?.title)}`);
  assert.equal(item.destination, `/app/requests/${request}`, "DAMAGED_NOTIFICATION_NOT_LINKED_TO_THE_REQUEST");
});

test("the served inventory holds exactly the three notification operations and no core notification route (D-01, D-02)", () => {
  const inventoryPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "served-operations.json");
  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8")) as { served: Array<{ catalogueUrl: string; path: string; routerFile: string }> };
  const notificationRows = inventory.served.filter((row) => row.path.includes("notification") || row.routerFile.startsWith("csrm-notification/"));
  assert.deepEqual(notificationRows.map((row) => row.catalogueUrl).sort(), [...Object.values(CSRM_NOTIFICATION_OPERATIONS)].sort());
  assert.ok(inventory.served.every((row) => !row.path.includes("csrm-notifications")), "CORE_NOTIFICATION_ROUTE_SERVED");
});
