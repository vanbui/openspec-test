import assert from "node:assert/strict";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";

import { participationFactsFrom, participationOf } from "../src/api/csrm-assessment/services/assessment-participation";
import {
  RELEASED_ASSESSMENT_FILTERS,
  composeAssessmentFilters,
  isReleasedAssessment,
  whereReleasedAssessmentReadable,
  withParticipationFacts,
} from "../src/api/csrm-assessment/services/released-assessment-read";
import { resolvePeople } from "../src/api/csrm-assessment-request/services/request-people";
import { NOTIFICATION_KINDS, NOTIFICATION_UID, notificationKindSpec, type NotificationKind } from "../src/api/csrm-notification/notification-kinds";
import { projectNotification } from "../src/api/csrm-notification/services/notification-projection";
import {
  NotificationNotVisibleError,
  countNotifications,
  listNotificationsPage,
  markAllNotificationsRead,
  markNotificationsById,
  readNoteNotificationsThrough,
  readNotificationsOnActing,
  readNotificationsOnReversal,
  readableNotifications,
  undoMarkAllNotifications,
  type NotificationReadScope,
} from "../src/api/csrm-notification/services/notification-repository";
import { notify, type NotificationEvent } from "../src/api/csrm-notification/services/notification-service";
import { canUseRequestNotes } from "../src/api/csrm-request-note/services/request-notes-policy";
import { hasHumanAnalystOperation, loadEffectiveGrants } from "../src/policies/csrm-authorization";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 19.1 (D-05, D-13, D-14, D-15; NOTIFY-01): a notification is listed and counted only while its recipient may
 * read its subject, decided by one SQL predicate in the notification repository. Every case here compares the
 * repository's ids, order, total and unread figure with a semantic oracle: every notification of the person, loaded
 * through the Document Service with its records populated, kept by the record predicates themselves (the request's
 * requestor, the questionnaire's release fact, Phase 19's released rule (isReleasedAssessment), canUseRequestNotes, the
 * kind's analyst read through hasHumanAnalystOperation, and Phase 17's participant rule (participationOf's mayReadNow)
 * for the response kinds and the risk-owner part). The Phase 7 D-21 and D-30 pattern.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;

let sequence = 0;

function relation(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Json : null;
}

function documentIdOf(value: unknown): string | null {
  const record = relation(value);
  return typeof record?.documentId === "string" ? record.documentId : null;
}

/** A request raised by `requestorDocumentId` in `requestStatus`, created through the Document Service. */
async function seedRequest(requestorDocumentId: string, requestStatus: string): Promise<{ documentId: string; requestNumber: string; title: string }> {
  const harness = await harnessPromise;
  sequence += 1;
  const requestNumber = `READ-${String(sequence).padStart(3, "0")}`;
  const title = `Readability request ${sequence}`;
  const documentId = await harness.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", {
    requestNumber,
    title,
    requestStatus,
    requestor: requestorDocumentId,
    submittedDate: "2026-10-01T00:00:00.000Z",
  });
  return { documentId, requestNumber, title };
}

/** Runs `notify` inside one transaction, as an event's workflow does, and returns how many notifications it wrote. */
async function notifyInTransaction(event: NotificationEvent): Promise<number> {
  const harness = await harnessPromise;
  // Phase 20 (D-25): notify returns the notifications it wrote; these tests count them.
  return (await harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(() => notify(backend as never, event)))).length;
}

/** The kinds whose analyst read `userDocumentId` holds through the human Security Analyst role, from current grants. */
async function analystKindsOf(userDocumentId: string): Promise<NotificationKind[]> {
  const harness = await harnessPromise;
  const grants = await harness.withBackendFixture((backend: Core.Strapi) => loadEffectiveGrants(backend as never, { documentId: userDocumentId }, "csrm"));
  if (grants === null) return [];
  return NOTIFICATION_KINDS.filter((kind) => {
    const operation = notificationKindSpec(kind)?.analystReadOperation ?? null;
    return operation !== null && hasHumanAnalystOperation(grants.explicitRoles, operation);
  });
}

/** The read scope the policy would build for `userDocumentId` now: its documentId, its analyst kinds and `asOf`. */
async function scopeFor(userDocumentId: string, asOf = new Date()): Promise<NotificationReadScope> {
  return { recipientDocumentId: userDocumentId, analystKinds: await analystKindsOf(userDocumentId), asOf };
}

const ORACLE_POPULATE = {
  recipient: { fields: ["documentId"] },
  assessmentRequest: { fields: ["documentId", "requestStatus"], populate: { requestor: { fields: ["documentId"] } } },
  questionnaire: { fields: ["documentId", "releasedAt"], populate: { assessmentRequest: { fields: ["documentId"] } } },
  assessment: {
    fields: ["documentId", "assessmentStatus", "approvalDate", "assessmentDate"],
    populate: {
      approvedBy: { fields: ["documentId"] },
      assessmentRequest: { fields: ["documentId", "requestStatus"], populate: { requestor: { fields: ["documentId"] } } },
    },
  },
} as const;

type OracleResult = { ids: string[]; unreadIds: string[]; total: number; unread: number };

/**
 * Phase 17 (D-22 to D-24): whether `userDocumentId` may read the assessment now, by the participant rule itself over the
 * facts the record read loads (no fields list: the gate is a private attribute).
 */
async function mayReadNowOf(userDocumentId: string, assessmentDocumentId: string): Promise<boolean> {
  const harness = await harnessPromise;
  const document = await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(ASSESSMENT_UID as never).findOne({
    documentId: assessmentDocumentId,
    populate: withParticipationFacts(),
  } as never) as Promise<Json | null>);
  const facts = document === null ? null : participationFactsFrom(document, isReleasedAssessment);
  return facts !== null && participationOf(userDocumentId, facts).mayReadNow;
}

/**
 * The semantic oracle (D-14): every notification told to `userDocumentId`, newest first, kept when it was notified by
 * `asOf` and its part and kind pass the record predicates themselves, with the analyst rule read from current grants.
 */
async function oracle(userDocumentId: string, asOf: Date): Promise<OracleResult> {
  const harness = await harnessPromise;
  const grants = await harness.withBackendFixture((backend: Core.Strapi) => loadEffectiveGrants(backend as never, { documentId: userDocumentId }, "csrm"));
  const holdsAnalystRead = (operation: string | null) => operation !== null && grants !== null && hasHumanAnalystOperation(grants.explicitRoles, operation);
  const documents = await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(NOTIFICATION_UID as never).findMany({
    filters: { recipient: { documentId: { $eq: userDocumentId } } },
    populate: ORACLE_POPULATE,
    sort: ["notifiedAt:desc", "id:desc"],
    limit: 10_000,
  } as never) as Promise<Json[]>);
  const keeps = async (document: Json): Promise<boolean> => {
    if (new Date(String(document.notifiedAt)).getTime() > asOf.getTime()) return false;
    const request = relation(document.assessmentRequest);
    if (request === null) return false;
    const spec = notificationKindSpec(document.kind);
    if (spec === null || !spec.parts.some((part) => part === document.recipientPart)) return false;
    // Phase 17: the request's own assessment, read now by the person (never the released half for a response request).
    const ownAssessment = () => {
      const assessment = relation(document.assessment);
      return assessment !== null && documentIdOf(assessment.assessmentRequest) === request.documentId ? assessment : null;
    };
    const readableNow = async () => {
      const assessment = ownAssessment();
      return assessment !== null && await mayReadNowOf(userDocumentId, String(assessment.documentId));
    };
    if (document.recipientPart === "risk-owner") {
      if (spec.kind === "response-requested") return readableNow();
      if (spec.kind === "assessment-released") return isReleasedAssessment(ownAssessment()) && readableNow();
      return false;
    }
    if (document.recipientPart === "requestor") {
      const requestorDocumentId = documentIdOf(request.requestor);
      // The request read's ownership rule: the request's requestor is the person, whatever role they hold.
      if (requestorDocumentId !== userDocumentId) return false;
      if (spec.kind === "questionnaire-released") {
        const questionnaire = relation(document.questionnaire);
        // requireQuestionnaireReleasedForRequestor's release fact, on the request's own questionnaire.
        return questionnaire !== null
          && documentIdOf(questionnaire.assessmentRequest) === request.documentId
          && typeof questionnaire.releasedAt === "string" && questionnaire.releasedAt.length > 0;
      }
      if (spec.kind === "assessment-released") {
        const assessment = relation(document.assessment);
        // Phase 19's one released rule (the released half of the split check), on the request's own assessment; the
        // Requestor rule is the request's requestor, required above.
        return assessment !== null
          && documentIdOf(assessment.assessmentRequest) === request.documentId
          && isReleasedAssessment(assessment);
      }
      if (spec.kind === "note-added") {
        return canUseRequestNotes({ requestorDocumentId }, { documentId: userDocumentId, humanAnalyst: false });
      }
      if (spec.kind === "response-requested") return readableNow();
      return false;
    }
    if (!holdsAnalystRead(spec.analystReadOperation)) return false;
    // The kind's subject exists and is the request's own questionnaire or assessment, as in the requestor part.
    if (spec.subject === "questionnaire") {
      const questionnaire = relation(document.questionnaire);
      return questionnaire !== null && documentIdOf(questionnaire.assessmentRequest) === request.documentId;
    }
    if (spec.subject === "assessment") {
      const assessment = relation(document.assessment);
      return assessment !== null && documentIdOf(assessment.assessmentRequest) === request.documentId;
    }
    return true;
  };
  const kept: Json[] = [];
  for (const document of documents) if (await keeps(document)) kept.push(document);
  const ids = kept.map((document) => String(document.documentId));
  const unreadIds = kept.filter((document) => document.readAt === null || document.readAt === undefined).map((document) => String(document.documentId));
  return { ids, unreadIds, total: ids.length, unread: unreadIds.length };
}

/**
 * The repository's ids, order, total and unread figure for `scope`, through every public read (the full list, the
 * summary counts, the first page of the all and unread views), each equal to the oracle's.
 */
async function assertMatchesOracle(scope: NotificationReadScope, label: string): Promise<OracleResult> {
  const harness = await harnessPromise;
  const expected = await oracle(scope.recipientDocumentId, scope.asOf);
  const connection = await harness.withBackendFixture(async (backend: Core.Strapi) => backend.db.connection);
  assert.deepEqual(await readableNotifications(connection, scope), expected.ids, `${label}_IDS`);
  assert.deepEqual(await countNotifications(connection, scope), { total: expected.total, unread: expected.unread }, `${label}_COUNTS`);
  const all = await listNotificationsPage(connection, scope, { view: "all", page: 1, pageSize: 50 });
  assert.deepEqual(all.rows.map((row) => row.documentId), expected.ids.slice(0, 50), `${label}_PAGE_IDS`);
  assert.equal(all.total, expected.total, `${label}_PAGE_TOTAL`);
  assert.equal(all.unread, expected.unread, `${label}_PAGE_UNREAD`);
  const unread = await listNotificationsPage(connection, scope, { view: "unread", page: 1, pageSize: 50 });
  assert.deepEqual(unread.rows.map((row) => row.documentId), expected.unreadIds.slice(0, 50), `${label}_UNREAD_PAGE_IDS`);
  assert.equal(unread.total, expected.unread, `${label}_UNREAD_VIEW_TOTAL`);
  assert.equal(unread.unread, expected.unread, `${label}_UNREAD_VIEW_UNREAD`);
  return expected;
}

test("a released questionnaire's Requestor is told in its transaction and reads it, worded, in her list (D-05, D-07, D-13, D-14)", async () => {
  const harness = await harnessPromise;
  const request = await seedRequest(harness.users.owner, "questionnaire-in-progress");
  const { questionnaire } = await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: request.documentId, released: true, answerState: "none" });
  const stored = await harness.getQuestionnaire(questionnaire);
  assert.ok(stored, "QUESTIONNAIRE_FIXTURE_MISSING");
  const at = new Date("2026-09-24T05:00:00.000Z");
  const scope: NotificationReadScope = { recipientDocumentId: harness.users.owner, analystKinds: [], asOf: new Date() };
  const before = await harness.withBackendFixture((backend: Core.Strapi) => countNotifications(backend.db.connection, scope));
  const aboutRequest = (notification: Json) => documentIdOf(notification.assessmentRequest) === request.documentId;

  const written = await notifyInTransaction({
    kind: "questionnaire-released",
    actorDocumentId: harness.users.analyst,
    requestDocumentId: request.documentId,
    questionnaireDocumentId: questionnaire,
    at,
  });
  assert.equal(written, 1, "RELEASE_NOT_NOTIFIED_ONCE");

  // One row about the request, for Jane, in the requestor part, carrying ids only.
  const [document, ...others] = (await harness.getNotifications(harness.users.owner)).filter(aboutRequest);
  assert.equal(others.length, 0, "RELEASE_NOTIFIED_TWICE");
  assert.ok(document, "RELEASE_NOTIFICATION_MISSING");
  assert.equal(document.kind, "questionnaire-released");
  assert.equal(document.recipientPart, "requestor");
  assert.equal(documentIdOf(document.assessmentRequest), request.documentId);
  assert.equal(documentIdOf(document.questionnaire), questionnaire);
  assert.deepEqual(document.facts, { schemaVersion: 1, actorDocumentId: harness.users.analyst });
  assert.equal(new Date(String(document.notifiedAt)).toISOString(), at.toISOString());
  for (const other of [harness.users.analyst, harness.users.otherRequestor, harness.users.secondAnalyst]) {
    assert.equal((await harness.getNotifications(other)).filter(aboutRequest).length, 0, "RELEASE_TOLD_TO_ANOTHER_PERSON");
  }

  // Her list, by her documentId only: the row, and a total and unread figure each one more, equal to the oracle.
  const page = await harness.withBackendFixture((backend: Core.Strapi) => listNotificationsPage(backend.db.connection, scope, { view: "all", page: 1, pageSize: 50 }));
  assert.equal(page.total, before.total + 1, "RELEASE_TOTAL");
  assert.equal(page.unread, before.unread + 1, "RELEASE_UNREAD");
  assert.equal(page.pageCount, Math.ceil(page.total / 50), "RELEASE_PAGE_COUNT");
  const row = page.rows.find((candidate) => candidate.documentId === document.documentId);
  assert.ok(row, "RELEASE_NOT_LISTED");
  assert.equal(row.documentId, document.documentId);
  assert.equal(row.readAt, null);
  assert.equal(row.notifiedAt.toISOString(), at.toISOString(), "RELEASE_TIME_NOT_A_DATE");
  assert.deepEqual(row.facts, { schemaVersion: 1, actorDocumentId: harness.users.analyst }, "RELEASE_FACTS_NOT_PARSED");

  const people = await harness.withBackendFixture((backend: Core.Strapi) => resolvePeople(backend as unknown as Parameters<typeof resolvePeople>[0], [harness.users.analyst]));
  const view = projectNotification(row, people);
  assert.ok(view, "RELEASE_NOT_PROJECTED");
  assert.equal(view.sentence, `A Security Analyst released a questionnaire for you to answer: ${String(stored.questionnaireNumber)} · ${String(stored.title)}`);
  assert.equal(view.destination, `/app/questionnaires/${encodeURIComponent(questionnaire)}`);

  const expected = await assertMatchesOracle(scope, "RELEASE");
  assert.ok(expected.ids.includes(String(document.documentId)), "RELEASE_ORACLE");
  assert.equal(expected.total, before.total + 1, "RELEASE_ORACLE_TOTAL");
});

/*
 * 19.1-03 Task 2: every readability branch, exact against the oracle, whatever happens to the records and to access.
 */

const QUESTIONNAIRE_UID = "api::csrm-questionnaire.csrm-questionnaire";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";

/* Every stored row gets its own minute, in the past, so the order is known and `asOf = now` admits it. */
let storedMinute = 0;
function nextNotifiedAt(): string {
  storedMinute += 1;
  return new Date(Date.UTC(2026, 7, 1) + storedMinute * 60_000).toISOString();
}

type StoredNotification = {
  recipient: string;
  part: string;
  kind: string;
  request: string;
  questionnaire?: string;
  assessment?: string;
  notifiedAt?: string;
  readAt?: string;
  noteSequence?: number;
  /** An envelope stored as given, for a case that needs one the parser refuses. */
  facts?: unknown;
};

/**
 * A notification stored directly through the Document Service, as no workflow would write it where the case needs an
 * unknown kind or part, a kind in a part it is not told in, or a missing subject. Facts carry ids only.
 */
async function store(input: StoredNotification): Promise<string> {
  const harness = await harnessPromise;
  const facts = input.facts !== undefined ? input.facts : input.kind === "note-added"
    ? { schemaVersion: 1, actorDocumentId: harness.users.analyst, noteDocumentId: `note-${storedMinute + 1}`, noteSequence: input.noteSequence ?? 1 }
    : { schemaVersion: 1, actorDocumentId: harness.users.analyst };
  return harness.createFixtureDocument(NOTIFICATION_UID, {
    recipient: input.recipient,
    recipientPart: input.part,
    kind: input.kind,
    assessmentRequest: input.request,
    ...(input.questionnaire === undefined ? {} : { questionnaire: input.questionnaire }),
    ...(input.assessment === undefined ? {} : { assessment: input.assessment }),
    facts,
    notifiedAt: input.notifiedAt ?? nextNotifiedAt(),
    ...(input.readAt === undefined ? {} : { readAt: input.readAt }),
  });
}

let assessmentSequence = 0;

type AssessmentFacts = { requestStatus: string; assessmentStatus: string; approvalDate: boolean; assessmentDate: boolean; approver: boolean };

const FULLY_RELEASED: AssessmentFacts = { requestStatus: "approved", assessmentStatus: "approved", approvalDate: true, assessmentDate: true, approver: true };

/** An assessment of a new request raised by `requestorDocumentId`, holding exactly the release facts given. */
async function seedAssessment(requestorDocumentId: string, facts: AssessmentFacts): Promise<{ request: string; assessment: string }> {
  const harness = await harnessPromise;
  const request = (await seedRequest(requestorDocumentId, facts.requestStatus)).documentId;
  assessmentSequence += 1;
  const assessment = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-READ-${String(assessmentSequence).padStart(4, "0")}`,
    assessmentStatus: facts.assessmentStatus,
    summary: `Readability assessment ${assessmentSequence}`,
    assessmentRequest: request,
    ...(facts.approvalDate ? { approvalDate: "2026-08-30T00:00:00.000Z" } : {}),
    ...(facts.assessmentDate ? { assessmentDate: "2026-08-30T00:00:00.000Z" } : {}),
    ...(facts.approver ? { approvedBy: harness.users.analyst, reviewedBy: harness.users.analyst } : {}),
  });
  return { request, assessment };
}

/** `scope`'s list holds every id of `shown` and none of `hidden`. */
async function assertListing(scope: NotificationReadScope, shown: readonly string[], hidden: readonly string[], label: string): Promise<void> {
  const harness = await harnessPromise;
  const ids = await harness.withBackendFixture((backend: Core.Strapi) => readableNotifications(backend.db.connection, scope));
  for (const id of shown) assert.ok(ids.includes(id), `${label}_HIDES_${id}`);
  for (const id of hidden) assert.equal(ids.includes(id), false, `${label}_SHOWS_${id}`);
}

test("readability matrix: each person's ids, order, total and unread equal the oracle as records and access change (D-13, D-14, D-15, D-34)", async () => {
  const harness = await harnessPromise;
  const { owner: jane, otherRequestor: maya, analyst: bob, secondAnalyst: second } = harness.users;
  const people = [["JANE", jane], ["MAYA", maya], ["BOB", bob], ["SECOND", second]] as const;
  const janeBefore = await harness.withBackendFixture(async (backend: Core.Strapi) => countNotifications(backend.db.connection, await scopeFor(jane)));

  // Jane's request with a released, answered questionnaire: rows of every kind but the assessment's.
  const r1 = (await seedRequest(jane, "questionnaire-in-progress")).documentId;
  const q1 = (await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: r1, released: true, answerState: "submitted" })).questionnaire;
  const janeReleasedQ1 = await store({ recipient: jane, part: "requestor", kind: "questionnaire-released", request: r1, questionnaire: q1 });
  const janeNoteR1 = await store({ recipient: jane, part: "requestor", kind: "note-added", request: r1, readAt: "2026-09-01T00:00:00.000Z" });
  const bobSubmittedQ1 = await store({ recipient: bob, part: "security-analyst", kind: "questionnaire-submitted", request: r1, questionnaire: q1 });
  const bobAssignedR1 = await store({ recipient: bob, part: "security-analyst", kind: "request-assigned", request: r1 });
  const secondAssignedR1 = await store({ recipient: second, part: "security-analyst", kind: "request-assigned", request: r1 });
  const secondNoteR1 = await store({ recipient: second, part: "security-analyst", kind: "note-added", request: r1 });
  // A subject gone: a questionnaire kind without its questionnaire (hidden in either part).
  const secondSubmittedNoSubject = await store({ recipient: second, part: "security-analyst", kind: "questionnaire-submitted", request: r1 });
  const janeReleasedNoSubject = await store({ recipient: jane, part: "requestor", kind: "questionnaire-released", request: r1 });
  // Unknown kind, unknown part, and a known kind in a part it is not told in.
  const unknownKind = await store({ recipient: jane, part: "requestor", kind: "risk-accepted", request: r1 });
  const unknownPart = await store({ recipient: bob, part: "approver", kind: "request-assigned", request: r1 });
  const undeclaredPart = await store({ recipient: jane, part: "requestor", kind: "request-assigned", request: r1 });

  // A questionnaire that will be returned to analyst review.
  const r2 = (await seedRequest(jane, "questionnaire-in-progress")).documentId;
  const q2 = (await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: r2, released: true, answerState: "draft" })).questionnaire;
  const janeReleasedQ2 = await store({ recipient: jane, part: "requestor", kind: "questionnaire-released", request: r2, questionnaire: q2 });

  // Maya's request: hers to read; a row told to Jane about it is not.
  const r3 = (await seedRequest(maya, "questionnaire-in-progress")).documentId;
  const q3 = (await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: r3, released: true, answerState: "none" })).questionnaire;
  const mayaReleasedQ3 = await store({ recipient: maya, part: "requestor", kind: "questionnaire-released", request: r3, questionnaire: q3 });
  const janeNoteOnMayas = await store({ recipient: jane, part: "requestor", kind: "note-added", request: r3 });

  // Another request's questionnaire never makes a notification readable, in either part: Jane's released q2 named on
  // her own r1, and Maya's q3 named on r1 in Bob's analyst part.
  const janeReleasedQ2OnR1 = await store({ recipient: jane, part: "requestor", kind: "questionnaire-released", request: r1, questionnaire: q2 });
  const bobSubmittedQ3OnR1 = await store({ recipient: bob, part: "security-analyst", kind: "questionnaire-submitted", request: r1, questionnaire: q3 });

  // A request that will be deleted.
  const r4 = (await seedRequest(jane, "submitted")).documentId;
  const janeNoteR4 = await store({ recipient: jane, part: "requestor", kind: "note-added", request: r4 });
  const secondAssignedR4 = await store({ recipient: second, part: "security-analyst", kind: "request-assigned", request: r4 });

  // Assessments: Jane's before release, Maya's released, and Jane's approved with no assessmentDate.
  const a5 = await seedAssessment(jane, { requestStatus: "under-review", assessmentStatus: "in-review", approvalDate: false, assessmentDate: false, approver: false });
  const janeReleasedA5 = await store({ recipient: jane, part: "requestor", kind: "assessment-released", request: a5.request, assessment: a5.assessment });
  const a6 = await seedAssessment(maya, FULLY_RELEASED);
  const mayaReleasedA6 = await store({ recipient: maya, part: "requestor", kind: "assessment-released", request: a6.request, assessment: a6.assessment });
  const janeOnMayasA6 = await store({ recipient: jane, part: "requestor", kind: "assessment-released", request: a6.request, assessment: a6.assessment });
  const a7 = await seedAssessment(jane, { ...FULLY_RELEASED, assessmentDate: false });
  const janeReleasedA7 = await store({ recipient: jane, part: "requestor", kind: "assessment-released", request: a7.request, assessment: a7.assessment });
  // Another request's assessment, fully released and Jane's, never makes a notification readable: a9 named on a8's
  // request is hidden, while a9 named on its own request is shown. No analyst-part kind names an assessment.
  const a8 = await seedAssessment(jane, FULLY_RELEASED);
  const a9 = await seedAssessment(jane, FULLY_RELEASED);
  const janeReleasedA9 = await store({ recipient: jane, part: "requestor", kind: "assessment-released", request: a9.request, assessment: a9.assessment });
  const janeReleasedA9OnA8 = await store({ recipient: jane, part: "requestor", kind: "assessment-released", request: a8.request, assessment: a9.assessment });

  const everyoneMatchesOracle = async (label: string) => {
    for (const [name, user] of people) await assertMatchesOracle(await scopeFor(user), `${label}_${name}`);
  };

  await everyoneMatchesOracle("INITIAL");
  await assertListing(await scopeFor(jane), [janeReleasedQ1, janeNoteR1, janeReleasedQ2, janeNoteR4, janeReleasedA9], [
    janeReleasedNoSubject, unknownKind, undeclaredPart, janeNoteOnMayas, janeReleasedA5, janeOnMayasA6, janeReleasedA7,
    janeReleasedQ2OnR1, janeReleasedA9OnA8,
  ], "INITIAL_JANE");
  await assertListing(await scopeFor(bob), [bobSubmittedQ1, bobAssignedR1], [unknownPart, bobSubmittedQ3OnR1], "INITIAL_BOB");
  await assertListing(await scopeFor(second), [secondAssignedR1, secondNoteR1, secondAssignedR4], [secondSubmittedNoSubject], "INITIAL_SECOND");
  await assertListing(await scopeFor(maya), [mayaReleasedQ3, mayaReleasedA6], [
    janeReleasedQ1, janeNoteR1, janeReleasedQ2, janeNoteR4, janeNoteOnMayas, janeOnMayasA6,
  ], "INITIAL_MAYA");
  assert.equal((await scopeFor(jane)).analystKinds.length, 0, "JANE_HOLDS_AN_ANALYST_KIND");
  // Phase 17 adds response-submitted, read through CSRM_ASSESSMENT_OPERATIONS.findOne, which the human role holds, and
  // Phase 17.1 decision-recorded and the two peer approval kinds, read through the same operation, and Phase 17.2 the
  // three contest kinds told in the analyst part (a raise, a reply and a return), read through it too.
  assert.deepEqual([...(await scopeFor(second)).analystKinds].sort(), [
    "assessment-returned", "assessment-review-due", "contest-point-raised", "contest-point-replied",
    "decision-recorded", "decision-review-not-confirmed", "note-added", "peer-approval-given", "peer-approval-requested", "questionnaire-submitted", "request-assigned", "response-submitted",
    // Phase 20 (D-25): the escalation and the not-confirmed review through the register's risk read.
    "treatment-overdue-escalated",
  ], "SECOND_ANALYST_KINDS");

  // The approved assessment with no assessmentDate: its destination page answers 404, and it is in no figure.
  const destination = await harness.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(a7.assessment)}`, identity: harness.identities.owner });
  assert.equal(destination.status, 404, "UNRELEASED_ASSESSMENT_DESTINATION_ANSWERED");
  const janeCounts = await harness.withBackendFixture(async (backend: Core.Strapi) => countNotifications(backend.db.connection, await scopeFor(jane)));
  // Five of Jane's new rows are readable, four of them unread (her note on r1 was read).
  assert.deepEqual(janeCounts, { total: janeBefore.total + 5, unread: janeBefore.unread + 4 }, "JANE_COUNTS");

  // The questionnaire returned to analyst review (06.8 clears its release fact), and Jane's assessment released.
  await harness.updateFixtureDocument(QUESTIONNAIRE_UID, q2, { releasedAt: null });
  await harness.updateFixtureDocument(REQUEST_UID, a5.request, { requestStatus: "approved" });
  await harness.updateFixtureDocument(ASSESSMENT_UID, a5.assessment, {
    assessmentStatus: "approved",
    approvalDate: "2026-09-02T00:00:00.000Z",
    assessmentDate: "2026-09-02T00:00:00.000Z",
    approvedBy: bob,
    reviewedBy: bob,
  });
  await everyoneMatchesOracle("RETURNED_AND_RELEASED");
  await assertListing(await scopeFor(jane), [janeReleasedA5], [janeReleasedQ2, janeReleasedA7], "RETURNED_AND_RELEASED_JANE");

  // The Security Analyst role removed from the second analyst (hidden), then restored (shown), grants re-derived each time.
  await harness.removeRoleFromUser(second, "Security Analyst");
  assert.deepEqual((await scopeFor(second)).analystKinds, [], "REMOVED_ROLE_STILL_GRANTS_ANALYST_KINDS");
  await everyoneMatchesOracle("ROLE_REMOVED");
  await assertListing(await scopeFor(second), [], [secondAssignedR1, secondNoteR1, secondAssignedR4], "ROLE_REMOVED_SECOND");
  await harness.restoreRolesOfUser(second);
  await everyoneMatchesOracle("ROLE_RESTORED");
  await assertListing(await scopeFor(second), [secondAssignedR1, secondNoteR1, secondAssignedR4], [], "ROLE_RESTORED_SECOND");

  // The request deleted: its notifications leave every list (inner join), and nothing deletes them (D-34).
  await harness.deleteRequestDirectly(r4);
  await everyoneMatchesOracle("REQUEST_DELETED");
  await assertListing(await scopeFor(jane), [], [janeNoteR4], "REQUEST_DELETED_JANE");
  await assertListing(await scopeFor(second), [], [secondAssignedR4], "REQUEST_DELETED_SECOND");
  const kept = await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(NOTIFICATION_UID as never).findMany({
    filters: { documentId: { $in: [janeNoteR4, secondAssignedR4] } },
  } as never) as Promise<Json[]>);
  assert.equal(kept.length, 2, "DELETED_REQUEST_DELETED_ITS_NOTIFICATIONS");
});

/*
 * One fixture per release fact with that fact alone missing, keyed by the filters' own keys: a fact added to
 * RELEASED_ASSESSMENT_FILTERS without a fixture here fails this test, and without its SQL form fails tsc.
 */
const MISSING_FACT: Readonly<Record<string, Partial<AssessmentFacts>>> = {
  assessmentStatus: { assessmentStatus: "in-review" },
  approvalDate: { approvalDate: false },
  assessmentDate: { assessmentDate: false },
  approvedBy: { approver: false },
  assessmentRequest: { requestStatus: "under-review" },
};

test("parity: whereReleasedAssessmentReadable admits exactly what RELEASED_ASSESSMENT_FILTERS and the Requestor's own-request filter admit, fact by fact", async () => {
  const harness = await harnessPromise;
  const { owner: jane, otherRequestor: maya } = harness.users;
  for (const fact of Object.keys(RELEASED_ASSESSMENT_FILTERS)) {
    assert.ok(Object.prototype.hasOwnProperty.call(MISSING_FACT, fact), `RELEASE_FACT_WITHOUT_A_MISSING_FIXTURE_${fact}`);
  }
  const released = await seedAssessment(jane, FULLY_RELEASED);
  const missing: string[] = [];
  for (const fact of Object.keys(RELEASED_ASSESSMENT_FILTERS)) {
    missing.push((await seedAssessment(jane, { ...FULLY_RELEASED, ...MISSING_FACT[fact] })).assessment);
  }
  const fixtures = [released.assessment, ...missing];

  for (const [name, viewer, expected] of [["JANE", jane, [released.assessment]], ["MAYA", maya, []]] as const) {
    const [sqlAdmitted, documentAdmitted] = await harness.withBackendFixture(async (backend: Core.Strapi) => {
      const connection = backend.db.connection;
      const [user] = await connection("idambox_users").where("document_id", viewer).select("id") as Array<{ id: number }>;
      assert.ok(user, `VIEWER_ROW_MISSING_${name}`);
      const query = connection.queryBuilder()
        .from("csrm_assessments as a")
        .join("csrm_assessments_assessment_request_lnk as al", "al.csrm_assessment_id", "a.id")
        .join("csrm_assessment_requests as r", "r.id", "al.csrm_assessment_request_id")
        .whereIn("a.document_id", fixtures)
        .select("a.document_id as documentId");
      whereReleasedAssessmentReadable(query, { assessmentAlias: "a", requestAlias: "r", viewerId: user.id });
      const sql = (await query as Array<{ documentId: string }>).map((row) => row.documentId).sort();
      const documents = await backend.documents(ASSESSMENT_UID as never).findMany({
        filters: composeAssessmentFilters(
          RELEASED_ASSESSMENT_FILTERS,
          // The Requestor rule as a literal filter: the request's requestor is the viewer.
          { assessmentRequest: { requestor: { documentId: { $eq: viewer } } } },
          { documentId: { $in: fixtures } },
        ),
        fields: ["documentId"],
      } as never) as Json[];
      return [sql, documents.map((document) => String(document.documentId)).sort()] as const;
    });
    assert.deepEqual(sqlAdmitted, documentAdmitted, `RELEASED_RULE_FORMS_DIFFER_${name}`);
    assert.deepEqual(documentAdmitted, [...expected], `RELEASED_RULE_ADMITS_${name}`);
  }
});

/** A new Requestor with one request of their own, so a case counts only its own rows. */
async function seedOwnRequestor(label: string): Promise<{ user: string; request: string }> {
  const harness = await harnessPromise;
  const user = await harness.createUserFixture({
    email: `${label}@readability.test`,
    username: label,
    displayName: `Readability ${label}`,
    accountStatus: "active",
    roles: ["Requestor"],
  });
  return { user, request: (await seedRequest(user, "submitted")).documentId };
}

test("a questionnaire and an assessment removed after their notifications were written: each notification leaves every list and is kept (D-13, D-14, D-34)", async () => {
  const harness = await harnessPromise;
  // A Requestor and an analyst of this case's own, so each figure holds only this case's rows.
  const { user: requestor, request } = await seedOwnRequestor("subject-gone-reader");
  const analyst = await harness.createUserFixture({
    email: "subject-gone-analyst@readability.test",
    username: "subject-gone-analyst",
    displayName: "Readability subject-gone analyst",
    accountStatus: "active",
    roles: ["Security Analyst"],
  });
  const questionnaire = (await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: request, released: true, answerState: "submitted" })).questionnaire;
  const released = await store({ recipient: requestor, part: "requestor", kind: "questionnaire-released", request, questionnaire });
  const submitted = await store({ recipient: analyst, part: "security-analyst", kind: "questionnaire-submitted", request, questionnaire });
  const assessment = await seedAssessment(requestor, FULLY_RELEASED);
  const assessmentReleased = await store({ recipient: requestor, part: "requestor", kind: "assessment-released", request: assessment.request, assessment: assessment.assessment });
  const people = [["REQUESTOR", requestor], ["ANALYST", analyst]] as const;

  for (const [name, user] of people) await assertMatchesOracle(await scopeFor(user), `SUBJECTS_STORED_${name}`);
  await assertListing(await scopeFor(requestor), [released, assessmentReleased], [], "SUBJECTS_STORED_REQUESTOR");
  await assertListing(await scopeFor(analyst), [submitted], [], "SUBJECTS_STORED_ANALYST");

  await harness.withBackendFixture(async (backend: Core.Strapi) => {
    await backend.documents(QUESTIONNAIRE_UID as never).delete({ documentId: questionnaire } as never);
    await backend.documents(ASSESSMENT_UID as never).delete({ documentId: assessment.assessment } as never);
  });
  assert.equal(await harness.getQuestionnaire(questionnaire), null, "QUESTIONNAIRE_NOT_DELETED");
  assert.equal(await harness.getAssessment(assessment.assessment), null, "ASSESSMENT_NOT_DELETED");

  for (const [name, user] of people) {
    const after = await assertMatchesOracle(await scopeFor(user), `SUBJECTS_DELETED_${name}`);
    assert.deepEqual(after.ids, [], `SUBJECTS_DELETED_${name}_STILL_LISTED`);
  }
  await assertListing(await scopeFor(requestor), [], [released, assessmentReleased], "SUBJECTS_DELETED_REQUESTOR");
  await assertListing(await scopeFor(analyst), [], [submitted], "SUBJECTS_DELETED_ANALYST");
  const kept = await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(NOTIFICATION_UID as never).findMany({
    filters: { documentId: { $in: [released, submitted, assessmentReleased] } },
  } as never) as Promise<Json[]>);
  assert.equal(kept.length, 3, "DELETED_SUBJECT_DELETED_ITS_NOTIFICATIONS");
});

test("asOf: a notification notified after the read's asOf is in no figure, the page, the total or the unread (D-14)", async () => {
  const { user, request } = await seedOwnRequestor("as-of-reader");
  const asOf = new Date("2026-09-10T00:00:00.000Z");
  const before = await store({ recipient: user, part: "requestor", kind: "note-added", request, notifiedAt: "2026-09-09T23:59:00.000Z" });
  const atAsOf = await store({ recipient: user, part: "requestor", kind: "note-added", request, notifiedAt: asOf.toISOString() });
  const after = await store({ recipient: user, part: "requestor", kind: "note-added", request, notifiedAt: "2026-09-10T00:01:00.000Z" });

  const bounded = await assertMatchesOracle({ recipientDocumentId: user, analystKinds: [], asOf }, "AS_OF_BOUNDED");
  assert.deepEqual(bounded.ids, [atAsOf, before], "AS_OF_BOUNDED_IDS");
  assert.equal(bounded.unread, 2, "AS_OF_BOUNDED_UNREAD");
  const now = await assertMatchesOracle(await scopeFor(user), "AS_OF_NOW");
  assert.deepEqual(now.ids, [after, atAsOf, before], "AS_OF_NOW_IDS");
});

test("pages: 23 rows at 10 a page give 3 pages in a stable order, and the unread view's total is the unread figure (D-14)", async () => {
  const harness = await harnessPromise;
  const { user, request } = await seedOwnRequestor("page-reader");
  const stored: string[] = [];
  for (let index = 0; index < 23; index += 1) {
    // Three rows share one time, so the row id decides their order.
    const notifiedAt = new Date(Date.UTC(2026, 8, 5) + Math.min(index, 20) * 60_000).toISOString();
    stored.push(await store({
      recipient: user,
      part: "requestor",
      kind: "note-added",
      request,
      notifiedAt,
      noteSequence: index + 1,
      ...(index % 5 === 0 ? { readAt: "2026-09-06T00:00:00.000Z" } : {}),
    }));
  }
  const scope = await scopeFor(user);
  const expected = await assertMatchesOracle(scope, "PAGES");
  assert.equal(expected.total, 23, "PAGES_TOTAL");
  assert.equal(expected.unread, 18, "PAGES_UNREAD");

  const connection = await harness.withBackendFixture(async (backend: Core.Strapi) => backend.db.connection);
  const pages: Array<Awaited<ReturnType<typeof listNotificationsPage>>> = [];
  for (const page of [1, 2, 3, 4]) pages.push(await listNotificationsPage(connection, scope, { view: "all", page, pageSize: 10 }));
  assert.deepEqual(pages.map((page) => page.rows.length), [10, 10, 3, 0], "PAGE_SIZES");
  for (const page of pages) {
    assert.equal(page.pageCount, 3, "PAGE_COUNT");
    assert.equal(page.total, 23, "PAGE_TOTAL");
    assert.equal(page.unread, 18, "PAGE_UNREAD");
  }
  assert.deepEqual(pages.flatMap((page) => page.rows.map((row) => row.documentId)), expected.ids, "PAGES_ORDER");
  const again = await listNotificationsPage(connection, scope, { view: "all", page: 2, pageSize: 10 });
  assert.deepEqual(again.rows.map((row) => row.documentId), pages[1]?.rows.map((row) => row.documentId), "PAGE_ORDER_NOT_STABLE");
  assert.deepEqual([...expected.ids].sort(), [...stored].sort(), "PAGES_ROWS");

  const unreadPages: Array<Awaited<ReturnType<typeof listNotificationsPage>>> = [];
  for (const page of [1, 2]) unreadPages.push(await listNotificationsPage(connection, scope, { view: "unread", page, pageSize: 10 }));
  const summary = await countNotifications(connection, scope);
  for (const page of unreadPages) {
    assert.equal(page.total, summary.unread, "UNREAD_VIEW_TOTAL_IS_NOT_THE_UNREAD_FIGURE");
    assert.equal(page.pageCount, 2, "UNREAD_PAGE_COUNT");
  }
  assert.deepEqual(unreadPages.flatMap((page) => page.rows.map((row) => row.documentId)), expected.unreadIds, "UNREAD_PAGES_ORDER");
});

/*
 * 19.1-03 Task 3: every readAt write (D-15, D-18 to D-22). Each runs in a transaction, takes documentIds only, and
 * changes exactly the rows it names; the oracle's totals are checked after each.
 */

/** Runs `work` with the caller's transaction, as the operation or the event's workflow will. */
async function inTransaction<T>(work: (trx: Knex.Transaction) => Promise<T>): Promise<T> {
  const harness = await harnessPromise;
  return harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(({ trx }) => work(trx as Knex.Transaction)));
}

/** Every stored notification's readAt (ISO or null), keyed by documentId, as the Document Service holds them. */
async function readAtOfEvery(): Promise<Record<string, string | null>> {
  const harness = await harnessPromise;
  const documents = await harness.withBackendFixture((backend: Core.Strapi) => backend.documents(NOTIFICATION_UID as never).findMany({
    fields: ["documentId", "readAt"],
    limit: 10_000,
  } as never) as Promise<Json[]>);
  const readAt: Record<string, string | null> = {};
  for (const document of documents) {
    readAt[String(document.documentId)] = document.readAt === null || document.readAt === undefined ? null : new Date(String(document.readAt)).toISOString();
  }
  return readAt;
}

async function readAtOf(documentId: string): Promise<string | null> {
  const readAt = await readAtOfEvery();
  assert.ok(Object.prototype.hasOwnProperty.call(readAt, documentId), `NOTIFICATION_MISSING_${documentId}`);
  return readAt[documentId] ?? null;
}

test("marks by id keep the first read time, unread clears it, and any id the caller cannot see fails the whole call with nothing changed (D-15, D-18)", async () => {
  const harness = await harnessPromise;
  const { user, request } = await seedOwnRequestor("mark-reader");
  const [first, second, third] = [
    await store({ recipient: user, part: "requestor", kind: "note-added", request }),
    await store({ recipient: user, part: "requestor", kind: "note-added", request }),
    await store({ recipient: user, part: "requestor", kind: "note-added", request }),
  ];
  const hidden = await store({ recipient: user, part: "requestor", kind: "risk-accepted", request });
  const mayas = await store({ recipient: harness.users.otherRequestor, part: "requestor", kind: "note-added", request: (await seedRequest(harness.users.otherRequestor, "submitted")).documentId });
  const t1 = new Date("2026-09-15T01:00:00.000Z");
  const t2 = new Date("2026-09-15T02:00:00.000Z");

  assert.equal(await inTransaction(async (trx) => markNotificationsById(trx, await scopeFor(user), [first], true, t1)), 1);
  assert.equal(await readAtOf(first), t1.toISOString());
  // Marking read again keeps the first read time; only the unread row changes.
  assert.equal(await inTransaction(async (trx) => markNotificationsById(trx, await scopeFor(user), [first, second], true, t2)), 1);
  assert.equal(await readAtOf(first), t1.toISOString(), "MARK_READ_AGAIN_MOVED_THE_FIRST_TIME");
  assert.equal(await readAtOf(second), t2.toISOString());
  await assertMatchesOracle(await scopeFor(user), "MARKED_READ");
  // Marking unread clears it.
  assert.equal(await inTransaction(async (trx) => markNotificationsById(trx, await scopeFor(user), [first], false, t2)), 1);
  assert.equal(await readAtOf(first), null, "MARK_UNREAD_KEPT_THE_TIME");
  await assertMatchesOracle(await scopeFor(user), "MARKED_UNREAD");

  // Another person's row, a hidden row and an unknown documentId: missing, the whole call refused, nothing changed.
  for (const [label, invisible] of [["ANOTHER_PERSONS", mayas], ["HIDDEN", hidden], ["UNKNOWN", "no-such-notification"]] as const) {
    const before = await readAtOfEvery();
    await assert.rejects(
      inTransaction(async (trx) => markNotificationsById(trx, await scopeFor(user), [third, invisible], true, t2)),
      (error: unknown) => error instanceof NotificationNotVisibleError,
      `${label}_NOT_REFUSED`,
    );
    assert.deepEqual(await readAtOfEvery(), before, `${label}_CHANGED_A_ROW`);
  }
  // An unknown recipient sees nothing, so every id is missing for them.
  await assert.rejects(
    inTransaction((trx) => markNotificationsById(trx, { recipientDocumentId: "no-such-user", analystKinds: [], asOf: new Date() }, [third], true, t2)),
    (error: unknown) => error instanceof NotificationNotVisibleError,
  );
  assert.equal(await readAtOf(third), null);
});

test("Mark all as read changes exactly the readable unread rows up to the view's asOf, and Undo restores exactly those (D-18, D-19)", async () => {
  const harness = await harnessPromise;
  const { user, request } = await seedOwnRequestor("mark-all-reader");
  const viewAsOf = new Date("2026-09-12T00:00:00.000Z");
  const unreadA = await store({ recipient: user, part: "requestor", kind: "note-added", request, notifiedAt: "2026-09-11T01:00:00.000Z" });
  const unreadB = await store({ recipient: user, part: "requestor", kind: "note-added", request, notifiedAt: "2026-09-11T02:00:00.000Z" });
  const markedSingly = await store({ recipient: user, part: "requestor", kind: "note-added", request, notifiedAt: "2026-09-11T03:00:00.000Z" });
  const arrivedLater = await store({ recipient: user, part: "requestor", kind: "note-added", request, notifiedAt: "2026-09-12T01:00:00.000Z" });
  const hidden = await store({ recipient: user, part: "requestor", kind: "risk-accepted", request, notifiedAt: "2026-09-11T04:00:00.000Z" });
  const someoneElses = await store({ recipient: harness.users.owner, part: "requestor", kind: "note-added", request: (await seedRequest(harness.users.owner, "submitted")).documentId, notifiedAt: "2026-09-11T05:00:00.000Z" });
  const singly = new Date("2026-09-13T00:00:00.000Z");
  assert.equal(await inTransaction(async (trx) => markNotificationsById(trx, await scopeFor(user), [markedSingly], true, singly)), 1);

  const markedAt = new Date("2026-09-14T00:00:00.000Z");
  const view = { ...(await scopeFor(user)), asOf: viewAsOf };
  const result = await inTransaction((trx) => markAllNotificationsRead(trx, view, markedAt));
  assert.deepEqual(result, { markedAt, changed: 2 }, "MARK_ALL_RESULT");
  assert.equal(await readAtOf(unreadA), markedAt.toISOString());
  assert.equal(await readAtOf(unreadB), markedAt.toISOString());
  assert.equal(await readAtOf(markedSingly), singly.toISOString(), "MARK_ALL_MOVED_A_READ_ROW");
  assert.equal(await readAtOf(arrivedLater), null, "MARK_ALL_READ_A_ROW_AFTER_AS_OF");
  assert.equal(await readAtOf(hidden), null, "MARK_ALL_READ_A_HIDDEN_ROW");
  assert.equal(await readAtOf(someoneElses), null, "MARK_ALL_READ_ANOTHER_PERSONS_ROW");
  const afterMark = await assertMatchesOracle(await scopeFor(user), "MARKED_ALL");
  assert.deepEqual(afterMark.unreadIds, [arrivedLater], "MARK_ALL_UNREAD_LEFT");

  // Another person's row read at the very same instant: only Undo's recipient bound keeps it read.
  assert.equal(await inTransaction(async (trx) => markNotificationsById(trx, await scopeFor(harness.users.owner), [someoneElses], true, markedAt)), 1);
  assert.equal(await readAtOf(someoneElses), markedAt.toISOString(), "ANOTHER_PERSONS_ROW_NOT_READ_AT_THE_MARK_TIME");

  // Undo by the single read time: exactly the rows it changed; the one read singly before stays read.
  const undone = await inTransaction(async (trx) => undoMarkAllNotifications(trx, await scopeFor(user), markedAt));
  assert.equal(await readAtOf(someoneElses), markedAt.toISOString(), "UNDO_CLEARED_ANOTHER_PERSONS_ROW");
  assert.equal(undone, 2, "UNDO_COUNT");
  assert.equal(await readAtOf(unreadA), null);
  assert.equal(await readAtOf(unreadB), null);
  assert.equal(await readAtOf(markedSingly), singly.toISOString(), "UNDO_CLEARED_A_ROW_READ_SINGLY");
  const afterUndo = await assertMatchesOracle(await scopeFor(user), "UNDONE");
  assert.deepEqual(afterUndo.unreadIds, [arrivedLater, unreadB, unreadA], "UNDO_UNREAD");

  // An unknown recipient changes nothing.
  const before = await readAtOfEvery();
  const unknown = { recipientDocumentId: "no-such-user", analystKinds: [], asOf: new Date() };
  assert.deepEqual(await inTransaction((trx) => markAllNotificationsRead(trx, unknown, markedAt)), { markedAt, changed: 0 });
  assert.equal(await inTransaction((trx) => undoMarkAllNotifications(trx, unknown, markedAt)), 0);
  assert.deepEqual(await readAtOfEvery(), before, "UNKNOWN_RECIPIENT_CHANGED_A_ROW");
});

test("acting reads only the actor's own notification of that kind about that record (D-20)", async () => {
  const harness = await harnessPromise;
  const { user: actor, request } = await seedOwnRequestor("acting-reader");
  const { analyst: bob, secondAnalyst: second } = harness.users;
  const questionnaire = (await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: request, released: true, answerState: "submitted" })).questionnaire;
  const otherRequest = (await seedRequest(actor, "questionnaire-in-progress")).documentId;
  const otherQuestionnaire = (await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: otherRequest, released: true, answerState: "none" })).questionnaire;
  const released = await store({ recipient: actor, part: "requestor", kind: "questionnaire-released", request, questionnaire });
  const releasedElsewhere = await store({ recipient: actor, part: "requestor", kind: "questionnaire-released", request: otherRequest, questionnaire: otherQuestionnaire });
  const actorsNote = await store({ recipient: actor, part: "requestor", kind: "note-added", request });
  const bobsSubmitted = await store({ recipient: bob, part: "security-analyst", kind: "questionnaire-submitted", request, questionnaire });
  const secondsSubmitted = await store({ recipient: second, part: "security-analyst", kind: "questionnaire-submitted", request, questionnaire });
  const now = new Date("2026-09-16T00:00:00.000Z");

  // The Requestor submits: only their questionnaire-released for that questionnaire.
  assert.equal(await inTransaction((trx) => readNotificationsOnActing(trx, { act: "submit-questionnaire", recipientDocumentId: actor, subjectDocumentId: questionnaire, now })), 1);
  assert.equal(await readAtOf(released), now.toISOString());
  for (const unchanged of [releasedElsewhere, actorsNote, bobsSubmitted, secondsSubmitted]) assert.equal(await readAtOf(unchanged), null, "SUBMIT_READ_ANOTHER_ROW");
  await assertMatchesOracle(await scopeFor(actor), "SUBMIT_ACT");

  // Bob starts the draft: his questionnaire-submitted only; his colleague's stays unread.
  assert.equal(await inTransaction((trx) => readNotificationsOnActing(trx, { act: "persist-assessment-draft", recipientDocumentId: bob, subjectDocumentId: questionnaire, now })), 1);
  assert.equal(await readAtOf(bobsSubmitted), now.toISOString());
  assert.equal(await readAtOf(secondsSubmitted), null, "A_COLLEAGUES_ACT_READ_ANOTHER_PERSONS_ROW");
  await assertMatchesOracle(await scopeFor(bob), "DRAFT_ACT_BOB");
  await assertMatchesOracle(await scopeFor(second), "DRAFT_ACT_SECOND");

  // Unknown documentIds change nothing.
  const before = await readAtOfEvery();
  assert.equal(await inTransaction((trx) => readNotificationsOnActing(trx, { act: "persist-assessment-draft", recipientDocumentId: second, subjectDocumentId: "no-such-questionnaire", now })), 0);
  assert.equal(await inTransaction((trx) => readNotificationsOnActing(trx, { act: "persist-assessment-draft", recipientDocumentId: "no-such-user", subjectDocumentId: questionnaire, now })), 0);
  assert.deepEqual(await readAtOfEvery(), before, "UNKNOWN_ACT_CHANGED_A_ROW");
});

test("reversals read the rows the registry names, and a later notification of the same kind stays unread (D-21, Pitfall 10)", async () => {
  const harness = await harnessPromise;
  const { user: requestor, request } = await seedOwnRequestor("reversal-reader");
  const { analyst: bob, secondAnalyst: former } = harness.users;
  const questionnaire = (await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: request, released: true, answerState: "submitted" })).questionnaire;
  const now = new Date("2026-09-17T00:00:00.000Z");

  // A change of assignee: every analyst-part row of the former assignee on that request, nothing of the new assignee's.
  const formerAssigned = await store({ recipient: former, part: "security-analyst", kind: "request-assigned", request });
  const formerSubmitted = await store({ recipient: former, part: "security-analyst", kind: "questionnaire-submitted", request, questionnaire });
  const formerNote = await store({ recipient: former, part: "security-analyst", kind: "note-added", request });
  const formerElsewhere = await store({ recipient: former, part: "security-analyst", kind: "request-assigned", request: (await seedRequest(requestor, "submitted")).documentId });
  const newAssigned = await store({ recipient: bob, part: "security-analyst", kind: "request-assigned", request });
  assert.equal(await inTransaction((trx) => readNotificationsOnReversal(trx, { reversal: "change-assignee", subjectDocumentId: request, formerAssigneeDocumentId: former, now })), 3);
  for (const read of [formerAssigned, formerSubmitted, formerNote]) assert.equal(await readAtOf(read), now.toISOString(), "REASSIGNMENT_LEFT_A_ROW_UNREAD");
  assert.equal(await readAtOf(formerElsewhere), null, "REASSIGNMENT_READ_ANOTHER_REQUEST");
  assert.equal(await readAtOf(newAssigned), null, "REASSIGNMENT_READ_THE_NEW_ASSIGNEE");
  await assertMatchesOracle(await scopeFor(former), "REASSIGNED_FORMER");
  await assertMatchesOracle(await scopeFor(bob), "REASSIGNED_NEW");

  // Answers returned to draft: the analyst's questionnaire-submitted, not the Requestor's release.
  const released = await store({ recipient: requestor, part: "requestor", kind: "questionnaire-released", request, questionnaire });
  const submitted = await store({ recipient: bob, part: "security-analyst", kind: "questionnaire-submitted", request, questionnaire });
  const requestorsNote = await store({ recipient: requestor, part: "requestor", kind: "note-added", request });
  assert.equal(await inTransaction((trx) => readNotificationsOnReversal(trx, { reversal: "revert-answers-to-draft", subjectDocumentId: questionnaire, now })), 1);
  assert.equal(await readAtOf(submitted), now.toISOString());
  assert.equal(await readAtOf(released), null, "REVERT_READ_THE_RELEASE");

  // Returned to analyst review: the Requestor's release and the analyst's submission, nothing else.
  const resubmitted = await store({ recipient: bob, part: "security-analyst", kind: "questionnaire-submitted", request, questionnaire });
  assert.equal(await inTransaction((trx) => readNotificationsOnReversal(trx, { reversal: "return-questionnaire-to-review", subjectDocumentId: questionnaire, now })), 2);
  assert.equal(await readAtOf(released), now.toISOString());
  assert.equal(await readAtOf(resubmitted), now.toISOString());
  assert.equal(await readAtOf(requestorsNote), null, "RETURN_READ_A_NOTE");

  // Released again: exactly one new unread release for the Requestor (Pitfall 10).
  const releasedAgain = await notifyInTransaction({ kind: "questionnaire-released", actorDocumentId: bob, requestDocumentId: request, questionnaireDocumentId: questionnaire, at: new Date("2026-09-18T00:00:00.000Z") });
  assert.equal(releasedAgain, 1);
  const afterRelease = await assertMatchesOracle(await scopeFor(requestor), "RELEASED_AGAIN");
  const unreadReleases = (await harness.getNotifications(requestor)).filter((notification) => notification.kind === "questionnaire-released" && afterRelease.unreadIds.includes(String(notification.documentId)));
  assert.equal(unreadReleases.length, 1, "RELEASED_AGAIN_UNREAD_RELEASES");

  // Unknown documentIds change nothing.
  const before = await readAtOfEvery();
  assert.equal(await inTransaction((trx) => readNotificationsOnReversal(trx, { reversal: "return-questionnaire-to-review", subjectDocumentId: "no-such-questionnaire", now })), 0);
  assert.equal(await inTransaction((trx) => readNotificationsOnReversal(trx, { reversal: "change-assignee", subjectDocumentId: request, formerAssigneeDocumentId: "no-such-user", now })), 0);
  assert.deepEqual(await readAtOfEvery(), before, "UNKNOWN_REVERSAL_CHANGED_A_ROW");
});

test("the note read through sequence N reads the reader's note-added rows up to N, an unreadable envelope among them, and leaves N+1 unread (D-22)", async () => {
  const { user: reader, request } = await seedOwnRequestor("note-reader");
  const otherRequest = (await seedRequest(reader, "submitted")).documentId;
  const one = await store({ recipient: reader, part: "requestor", kind: "note-added", request, noteSequence: 1 });
  const two = await store({ recipient: reader, part: "requestor", kind: "note-added", request, noteSequence: 2 });
  const three = await store({ recipient: reader, part: "requestor", kind: "note-added", request, noteSequence: 3 });
  const unreadable = await store({ recipient: reader, part: "requestor", kind: "note-added", request, facts: { schemaVersion: 99 } });
  const elsewhere = await store({ recipient: reader, part: "requestor", kind: "note-added", request: otherRequest, noteSequence: 1 });
  const now = new Date("2026-09-19T00:00:00.000Z");

  assert.equal(await inTransaction((trx) => readNoteNotificationsThrough(trx, { readerDocumentId: reader, requestDocumentId: request, throughSequence: 2, now })), 3);
  for (const read of [one, two, unreadable]) assert.equal(await readAtOf(read), now.toISOString(), "NOTE_READ_LEFT_A_ROW_UNREAD");
  assert.equal(await readAtOf(three), null, "NOTE_READ_PASSED_N");
  assert.equal(await readAtOf(elsewhere), null, "NOTE_READ_READ_ANOTHER_REQUEST");
  const after = await assertMatchesOracle(await scopeFor(reader), "NOTES_READ");
  assert.deepEqual(after.unreadIds, [elsewhere, three], "NOTES_READ_UNREAD");

  const before = await readAtOfEvery();
  assert.equal(await inTransaction((trx) => readNoteNotificationsThrough(trx, { readerDocumentId: "no-such-user", requestDocumentId: request, throughSequence: 5, now })), 0);
  assert.equal(await inTransaction((trx) => readNoteNotificationsThrough(trx, { readerDocumentId: reader, requestDocumentId: "no-such-request", throughSequence: 5, now })), 0);
  assert.deepEqual(await readAtOfEvery(), before, "UNKNOWN_NOTE_READ_CHANGED_A_ROW");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * Phase 17 (D-22, D-24, D-57; research Pitfall 2; TE-03; T-17-33): the response kinds and the risk-owner part are read
 * through the readable-now half of the one record-read check, never the released half, so a participant reads a response
 * request before release, a former owner's notifications disappear with their read, and a notification naming another
 * request's assessment is hidden. Every figure equals the oracle, which applies participationOf itself.
 * ------------------------------------------------------------------------------------------------------------------- */

const RISK_UID = "api::csrm-risk.csrm-risk";

/** Jane's request under review and its unreleased assessment, its first Risk owned by `firstOwner`, its second by Jane. */
async function seedParticipantAssessment(firstOwner: string): Promise<{ request: string; assessment: string; risks: [string, string] }> {
  const harness = await harnessPromise;
  const request = (await seedRequest(harness.users.owner, "under-review")).documentId;
  assessmentSequence += 1;
  const assessment = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-READ-${String(assessmentSequence).padStart(4, "0")}`,
    assessmentStatus: "in-review",
    summary: `Participant readability assessment ${assessmentSequence}`,
    assessmentRequest: request,
  });
  const risk = (index: number, owner: string) => harness.createFixtureDocument(RISK_UID, {
    riskNumber: `RSK-READ-${String(assessmentSequence).padStart(4, "0")}-${index}`,
    riskStatement: `Participant readability risk ${index}`,
    assessment,
    riskOwner: owner,
  });
  return { request, assessment, risks: [await risk(1, firstOwner), await risk(2, harness.users.owner)] };
}

function roundEnvelope(actorDocumentId: string): Json {
  return { schemaVersion: 1, actorDocumentId, roundNumber: 1 };
}

test("response notifications: readable now, never through the released half; a former owner's disappear; another request's assessment and a non-participant are hidden; every figure and Mark all as read equal the oracle (D-22, D-24, D-57; TE-03)", async () => {
  const harness = await harnessPromise;
  const { owner: jane, otherRequestor: maya, analyst: bob, riskOwner } = harness.users;
  const people = [["JANE", jane], ["MAYA", maya], ["BOB", bob], ["RISK_OWNER", riskOwner]] as const;
  const shared = await seedParticipantAssessment(riskOwner);
  const other = await seedParticipantAssessment(riskOwner);

  const ownerRequest = await store({ recipient: riskOwner, part: "risk-owner", kind: "response-requested", request: shared.request, assessment: shared.assessment, facts: roundEnvelope(bob) });
  const janeRequest = await store({ recipient: jane, part: "requestor", kind: "response-requested", request: shared.request, assessment: shared.assessment, facts: roundEnvelope(bob) });
  const bobSubmission = await store({ recipient: bob, part: "security-analyst", kind: "response-submitted", request: shared.request, assessment: shared.assessment, facts: roundEnvelope(jane) });
  const ownerRelease = await store({ recipient: riskOwner, part: "risk-owner", kind: "assessment-released", request: shared.request, assessment: shared.assessment });
  // TE-03: the subject is another request's assessment, though the request is the participant's.
  const ownerForeign = await store({ recipient: riskOwner, part: "risk-owner", kind: "response-requested", request: shared.request, assessment: other.assessment, facts: roundEnvelope(bob) });
  const janeForeign = await store({ recipient: jane, part: "requestor", kind: "response-requested", request: shared.request, assessment: other.assessment, facts: roundEnvelope(bob) });
  // Maya takes no part: neither part reads for her.
  const mayaOwner = await store({ recipient: maya, part: "risk-owner", kind: "response-requested", request: shared.request, assessment: shared.assessment, facts: roundEnvelope(bob) });
  const mayaRequestor = await store({ recipient: maya, part: "requestor", kind: "response-requested", request: shared.request, assessment: shared.assessment, facts: roundEnvelope(bob) });
  // The risk-owner part reads only its two kinds.
  const ownerNote = await store({ recipient: riskOwner, part: "risk-owner", kind: "note-added", request: shared.request });
  const hiddenForEveryone = [ownerForeign, janeForeign, mayaOwner, mayaRequestor, ownerNote];
  const matchesForEveryone = async (label: string) => {
    for (const [name, user] of people) await assertMatchesOracle(await scopeFor(user), `${label}_${name}`);
  };

  // Before the gate nobody reads the assessment, so no response notification is listed.
  await assertListing(await scopeFor(riskOwner), [], [ownerRequest, ownerRelease, ...hiddenForEveryone], "BEFORE_THE_GATE_OWNER");
  await assertListing(await scopeFor(jane), [], [janeRequest, ...hiddenForEveryone], "BEFORE_THE_GATE_JANE");
  await matchesForEveryone("BEFORE_THE_GATE");

  // The gate open and the assessment unreleased: the requests are read now; the release is not yet.
  await harness.updateFixtureDocument(ASSESSMENT_UID, shared.assessment, { sharedWithParticipantsAt: "2026-08-02T00:00:00.000Z", sharedWithParticipantsBy: bob });
  await harness.updateFixtureDocument(ASSESSMENT_UID, other.assessment, { sharedWithParticipantsAt: "2026-08-02T00:00:00.000Z", sharedWithParticipantsBy: bob });
  await assertListing(await scopeFor(riskOwner), [ownerRequest], [ownerRelease, ...hiddenForEveryone], "SHARED_OWNER");
  await assertListing(await scopeFor(jane), [janeRequest], hiddenForEveryone, "SHARED_JANE");
  await assertListing(await scopeFor(bob), [bobSubmission], [], "SHARED_BOB");
  await assertListing(await scopeFor(maya), [], [mayaOwner, mayaRequestor], "SHARED_MAYA");
  await matchesForEveryone("SHARED");

  // Released: the owner's release reads too, through "readable now and released".
  await harness.updateFixtureDocument(ASSESSMENT_UID, shared.assessment, {
    assessmentStatus: "approved", approvalDate: "2026-08-30T00:00:00.000Z", assessmentDate: "2026-08-30T00:00:00.000Z", approvedBy: bob, reviewedBy: bob,
  });
  await harness.updateFixtureDocument(REQUEST_UID, shared.request, { requestStatus: "approved" });
  await assertListing(await scopeFor(riskOwner), [ownerRequest, ownerRelease], hiddenForEveryone, "RELEASED_OWNER");
  await matchesForEveryone("RELEASED");

  // Bob renominates the Risk to Jane: the former owner reads nothing of the assessment, so both leave list and count.
  const ownerCounts = await countNotifications((await harness.withBackendFixture(async (backend: Core.Strapi) => backend.db.connection)), await scopeFor(riskOwner));
  await harness.updateFixtureDocument(RISK_UID, shared.risks[0], { riskOwner: jane });
  await assertListing(await scopeFor(riskOwner), [], [ownerRequest, ownerRelease, ...hiddenForEveryone], "FORMER_OWNER");
  const formerCounts = await countNotifications((await harness.withBackendFixture(async (backend: Core.Strapi) => backend.db.connection)), await scopeFor(riskOwner));
  assert.deepEqual(formerCounts, { total: ownerCounts.total - 2, unread: ownerCounts.unread - 2 }, "FORMER_OWNER_STILL_COUNTED");
  await matchesForEveryone("RENOMINATED");

  // Given the Risk back, they read both again; Mark all as read changes exactly the oracle's unread rows.
  await harness.updateFixtureDocument(RISK_UID, shared.risks[0], { riskOwner });
  for (const [name, user] of people) {
    const expected = await oracle(user, new Date());
    const marked = await inTransaction(async (trx) => markAllNotificationsRead(trx, await scopeFor(user), new Date()));
    assert.equal(marked.changed, expected.unread, `MARK_ALL_${name}`);
    const after = await assertMatchesOracle(await scopeFor(user), `MARKED_ALL_${name}`);
    assert.equal(after.unread, 0, `MARK_ALL_LEFT_UNREAD_${name}`);
  }
  // A hidden row is never marked by Mark all as read.
  for (const hidden of hiddenForEveryone) assert.equal(await readAtOf(hidden), null, `MARK_ALL_READ_A_HIDDEN_ROW_${hidden}`);
});
