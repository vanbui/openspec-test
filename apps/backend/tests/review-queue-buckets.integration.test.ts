import assert from "node:assert/strict";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness, type ReviewQueueBucketFixture } from "./helpers/strapi-http-harness";
import { selectReviewQueueBucket } from "../src/api/csrm-assessment-request/services/collection-scope";
import { loadLifecycleRoundFacts } from "../src/api/csrm-assessment-request/services/request-lifecycle";
import { utcToday } from "../src/csrm/insights/utc-date";

/*
 * D-21 and D-30: every analyst review queue is an exact database result at any
 * volume, and agrees with the semantic lifecycle rule at every lifecycle step.
 * The mounted seam is GET /api/v1/assessment_requests as the analyst; the
 * shared-counter seam is the application's own countReviewQueueBucket, which
 * the analyst dashboard reuses.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Bucket = ReviewQueueBucketFixture;
/** The four lifecycle queues: All requests is their status union, proved on its own below. */
const BUCKETS: readonly Bucket[] = ["requires-attention", "awaiting-requestor", "generation-in-progress", "released"];
const REVIEWABLE: readonly string[] = ["submitted", "questionnaire-in-progress", "risk-assessment-drafted", "under-review"];
/** What each queue reads, restated literally so the test never trusts the implementation's own sets. */
const QUEUE_STATUSES: Readonly<Record<Bucket, readonly string[]>> = {
  "requires-attention": REVIEWABLE,
  "awaiting-requestor": REVIEWABLE,
  "generation-in-progress": REVIEWABLE,
  open: REVIEWABLE,
  released: ["approved", "closed"],
  all: [...REVIEWABLE, "approved", "closed"],
};
const ITEM_KEYS = [
  "assessmentType", "assignee", "businessCriticality", "daysSinceSubmission", "documentId", "dueDate",
  // Phase 21 (21-07; D-12): each row's time in its current recorded stage.
  "inStage",
  "pickUp", "requestNumber", "requestStatus", "requestorName", "submittedDate", "title", "unreadNotes",
];
const DAY_MS = 86_400_000;

/**
 * Whole days from a UTC calendar date to `today`, counted here from the two
 * dates rather than by the implementation's own calendar helpers.
 */
function daysFrom(date: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00.000Z`) - Date.parse(`${date}T00:00:00.000Z`)) / DAY_MS);
}

/**
 * The days since submission the server may serve during a read: its UTC today
 * is read once per request, and the day can turn between the two clock reads.
 */
function servedDaysSince(date: string, before: string, after: string): number[] {
  return [...new Set([daysFrom(date, before), daysFrom(date, after)])];
}

type Pagination = { page: number; pageSize: number; pageCount: number; total: number };
type Person = { documentId: string; displayName: string };
type QueuePage = { rows: Array<Record<string, unknown>>; pagination: Pagination; viewer: Person | undefined };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function queueQuery(parameters: ReadonlyArray<readonly [string, string]>): string {
  return parameters.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&");
}

async function readQueue(parameters: ReadonlyArray<readonly [string, string]>, identity?: string): Promise<QueuePage> {
  const harness = await harnessPromise;
  const query = queueQuery(parameters);
  const response = await harness.request({ path: `/api/v1/assessment_requests?${query}`, identity: identity ?? harness.identities.analyst });
  assert.equal(response.status, 200, `REVIEW_QUEUE_READ_FAILED_${query}`);
  const body = await response.json() as { data?: unknown; meta?: { pagination?: Pagination; viewer?: Person } };
  assert.ok(Array.isArray(body.data), `REVIEW_QUEUE_DATA_NOT_A_LIST_${query}`);
  assert.ok(body.meta?.pagination, `REVIEW_QUEUE_PAGINATION_MISSING_${query}`);
  return { rows: body.data as Array<Record<string, unknown>>, pagination: body.meta.pagination, viewer: body.meta.viewer };
}

const idsOf = (page: QueuePage) => page.rows.map((row) => String(row.documentId));
const numbersOf = (page: QueuePage) => page.rows.map((row) => String(row.requestNumber));

type Expected = Bucket | "none";
type LifecycleFixture = { step: string; documentId: string; expected: Expected };

/*
 * One owner request per lifecycle step, with the questionnaire, answers and
 * assessment that step implies. The numbered steps are reachable states. X1 is
 * not (an assessment is only drafted from a submitted questionnaire); it is kept
 * because it is the only fixture whose action-queue membership rests on the
 * assessment existing alone.
 */
async function buildLifecycleFixtures(): Promise<LifecycleFixture[]> {
  const harness = await harnessPromise;
  const analyst = harness.users.analyst;
  const request = (step: string, requestStatus: string, day: number) => harness.createAssessmentRequestFixture({
    requestNumber: `RQB-STEP-${step}`,
    title: `Lifecycle step ${step}`,
    requestStatus,
    requestor: "owner",
    submittedDate: `2026-05-${String(day).padStart(2, "0")}T00:00:00.000Z`,
  });
  const questionnaire = (requestDocumentId: string, released: boolean, answerState: "none" | "draft" | "submitted") =>
    harness.createQuestionnaireLifecycleFixture({ requestDocumentId, released, answerState });
  const assessment = (step: string, requestDocumentId: string, facts: Record<string, unknown>) =>
    harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
      assessmentNumber: `ASM-RQB-${step}`,
      summary: `Lifecycle step ${step} assessment`,
      assessmentRequest: requestDocumentId,
      ...facts,
    });
  const approval = { approvalDate: "2026-08-30T00:00:00.000Z", assessmentDate: "2026-08-30T00:00:00.000Z" };

  const fixtures: LifecycleFixture[] = [];
  const add = (step: string, documentId: string, expected: Expected) => { fixtures.push({ step, documentId, expected }); };

  // 1. Submitted, nothing generated yet: the analyst generates the questionnaire.
  add("01", await request("01", "submitted", 1), "requires-attention");

  // 2. Generated, not yet released: the analyst reviews and releases it.
  const step02 = await request("02", "questionnaire-in-progress", 2);
  await questionnaire(step02, false, "draft");
  add("02", step02, "requires-attention");

  // 3. Released, the Requestor is drafting answers.
  const step03 = await request("03", "questionnaire-in-progress", 3);
  await questionnaire(step03, true, "draft");
  add("03", step03, "awaiting-requestor");

  // 4. Released, the Requestor has not answered anything yet.
  const step04 = await request("04", "questionnaire-in-progress", 4);
  await questionnaire(step04, true, "none");
  add("04", step04, "awaiting-requestor");

  // 5. Released and submitted: the analyst drafts the assessment.
  const step05 = await request("05", "questionnaire-in-progress", 5);
  await questionnaire(step05, true, "submitted");
  add("05", step05, "requires-attention");

  // 6. Assessment drafted.
  const step06 = await request("06", "risk-assessment-drafted", 6);
  await questionnaire(step06, true, "submitted");
  await assessment("06", step06, { assessmentStatus: "draft" });
  add("06", step06, "requires-attention");

  // 7. Assessment in review.
  const step07 = await request("07", "under-review", 7);
  await questionnaire(step07, true, "submitted");
  await assessment("07", step07, { assessmentStatus: "in-review", reviewedBy: analyst });
  add("07", step07, "requires-attention");

  // 8. Approved but without an approver: partial release facts are not a release.
  const step08 = await request("08", "under-review", 8);
  await questionnaire(step08, true, "submitted");
  await assessment("08", step08, { assessmentStatus: "approved", ...approval });
  add("08", step08, "requires-attention");

  // 9. Released with the complete release triple.
  const step09 = await request("09", "approved", 9);
  await questionnaire(step09, true, "submitted");
  await assessment("09", step09, { assessmentStatus: "approved", approvedBy: analyst, reviewedBy: analyst, ...approval });
  add("09", step09, "released");

  // 10. Closed.
  const step10 = await request("10", "closed", 10);
  await questionnaire(step10, true, "submitted");
  await assessment("10", step10, { assessmentStatus: "approved", approvedBy: analyst, reviewedBy: analyst, ...approval });
  add("10", step10, "released");

  // 11. A draft belongs to its Requestor and is in no queue.
  add("11", await request("11", "draft", 11), "none");

  // X1. Released questionnaire still in draft, yet an assessment exists.
  const stepX1 = await request("X1", "questionnaire-in-progress", 12);
  await questionnaire(stepX1, true, "draft");
  await assessment("X1", stepX1, { assessmentStatus: "draft" });
  add("X1", stepX1, "requires-attention");

  return fixtures;
}

let lifecycleFixturesPromise: Promise<LifecycleFixture[]> | null = null;
const lifecycleFixtures = () => (lifecycleFixturesPromise ??= buildLifecycleFixtures());
const lifecycleId = async (step: string) => {
  const fixture = (await lifecycleFixtures()).find((candidate) => candidate.step === step);
  assert.ok(fixture, `LIFECYCLE_FIXTURE_MISSING_${step}`);
  return fixture.documentId;
};

/*
 * The oracle is the semantic rule over the fully populated document, applied
 * within the queue's own status bound, exactly as the application applies it:
 * the rule itself does not read the bound (to it, a draft is "awaiting the
 * Requestor"), because no queue ever reads a draft in the first place.
 */
function oracleMembership(bucket: Bucket, document: Record<string, unknown>): boolean {
  return QUEUE_STATUSES[bucket].includes(String(document.requestStatus))
    && selectReviewQueueBucket(bucket, document, () => false);
}

/** Proves the oracle is fed the relations it reads, not an under-populated document (research pitfall 4). */
function assertFullyPopulated(step: string, document: Record<string, unknown>): void {
  if (isRecord(document.questionnaire)) {
    assert.ok(Array.isArray(document.questionnaire.questions), `LIFECYCLE_QUESTIONS_NOT_POPULATED_${step}`);
  }
  if (isRecord(document.assessment)) {
    for (const relation of ["approvedBy", "reviewedBy", "risks"]) {
      assert.ok(relation in document.assessment, `LIFECYCLE_ASSESSMENT_${relation}_NOT_POPULATED_${step}`);
    }
  }
}

async function assertQueueMemberships(fixtures: readonly LifecycleFixture[]): Promise<void> {
  const harness = await harnessPromise;
  const members = new Map<Bucket, Set<string>>();
  for (const bucket of BUCKETS) {
    const page = await readQueue([["filters[queue]", bucket], ["pagination[pageSize]", "100"]]);
    // One page holds every member, so membership is read from the whole queue.
    assert.ok(page.pagination.total <= 100, `LIFECYCLE_QUEUE_TOO_LARGE_FOR_ONE_PAGE_${bucket}`);
    assert.equal(page.rows.length, page.pagination.total, `LIFECYCLE_QUEUE_PAGE_INCOMPLETE_${bucket}`);
    members.set(bucket, new Set(idsOf(page)));
  }
  for (const fixture of fixtures) {
    const document = await harness.getRequestLifecycleDocument(fixture.documentId);
    assert.ok(document, `LIFECYCLE_DOCUMENT_MISSING_${fixture.step}`);
    assertFullyPopulated(fixture.step, document);
    for (const bucket of BUCKETS) {
      const label = `${fixture.step}_${bucket}`;
      const served = members.get(bucket)?.has(fixture.documentId) ?? false;
      assert.equal(served, fixture.expected === bucket, `LIFECYCLE_BUCKET_MEMBERSHIP_${label}`);
      assert.equal(served, oracleMembership(bucket, document), `LIFECYCLE_ORACLE_DISAGREES_${label}`);
    }
  }
}

test("every lifecycle step lands in exactly the queue the semantic rule assigns (D-30)", async () => {
  await assertQueueMemberships(await lifecycleFixtures());
});

/*
 * A released assessment takes its request out of the action queues, even while
 * the request itself still reads "under review". The release transaction also
 * approves the request, so production never holds this state; it is the one
 * fixture that shows the queue implements the release rule itself. The former
 * scan populated the assessment without its approver, so to it no assessment
 * was ever released (research Q3).
 */
test("a request whose assessment is released is in no action queue, whatever its request status says", async () => {
  const harness = await harnessPromise;
  await lifecycleFixtures();
  const requestDocumentId = await harness.createAssessmentRequestFixture({
    requestNumber: "RQB-STEP-X2",
    title: "Lifecycle step X2",
    requestStatus: "under-review",
    requestor: "owner",
    submittedDate: "2026-05-13T00:00:00.000Z",
  });
  await harness.createQuestionnaireLifecycleFixture({ requestDocumentId, released: true, answerState: "submitted" });
  await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
    assessmentNumber: "ASM-RQB-X2",
    summary: "Lifecycle step X2 assessment",
    assessmentRequest: requestDocumentId,
    assessmentStatus: "approved",
    approvedBy: harness.users.analyst,
    reviewedBy: harness.users.analyst,
    approvalDate: "2026-08-30T00:00:00.000Z",
    assessmentDate: "2026-08-30T00:00:00.000Z",
  });
  await assertQueueMemberships([{ step: "X2", documentId: requestDocumentId, expected: "none" }]);
});

/*
 * Phase 17 D-08 (17-UI-SPEC §14.6): an open response round with a response not yet submitted waits on the business, so
 * its request is in awaiting-requestor ("Awaiting the business"); an open round with every response submitted, and a
 * closed round, are the analyst's, so requires-attention. The SQL buckets equal selectReviewQueueBucket over the same
 * round facts.
 */
test("a response round puts its request where its work waits, and the SQL equals the oracle over the round facts (D-08)", async () => {
  const harness = await harnessPromise;
  const { analyst, owner, riskOwner } = harness.users;
  const at = (minute: number) => `2026-11-06T03:${String(minute).padStart(2, "0")}:00.000Z`;
  const cases: Array<{ label: string; documentId: string; expected: Bucket }> = [];
  const build = async (label: string, closed: boolean, statuses: readonly [string, string], expected: Bucket) => {
    const documentId = await harness.createAssessmentRequestFixture({
      requestNumber: `RQB-ROUND-${label}`, title: `Response round ${label}`, requestStatus: "under-review", requestor: "owner",
      submittedDate: "2026-05-14T00:00:00.000Z",
    });
    await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: documentId, released: true, answerState: "submitted" });
    const assessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
      assessmentNumber: `ASM-RQB-ROUND-${label}`, summary: `Response round ${label} assessment`, assessmentRequest: documentId,
      assessmentStatus: "in-review", reviewedBy: analyst, sharedWithParticipantsAt: at(1), sharedWithParticipantsBy: analyst,
    });
    const round = await harness.createFixtureDocument("api::csrm-assessment-round.csrm-assessment-round", {
      assessment, kind: "response", number: 1, openedAt: at(1), openedBy: analyst, ...(closed ? { closedAt: at(5), closedBy: analyst } : {}),
    });
    for (const [responder, status] of [[owner, statuses[0]], [riskOwner, statuses[1]]] as const) {
      await harness.createFixtureDocument("api::csrm-round-response.csrm-round-response", {
        round, assessment, responder, status, ...(status === "submitted" ? { submittedAt: at(3) } : {}),
      });
    }
    cases.push({ label, documentId, expected });
  };
  await build("REQUESTOR", false, ["requested", "draft"], "awaiting-requestor");
  await build("PARTICIPANTS", false, ["submitted", "requested"], "awaiting-requestor");
  await build("SUBMITTED", false, ["submitted", "submitted"], "requires-attention");
  await build("CLOSED", true, ["submitted", "not-submitted"], "requires-attention");

  const rounds = await harness.withBackendFixture((backend) => loadLifecycleRoundFacts(backend, cases.map((entry) => entry.documentId)));
  const scope: Array<readonly [string, string]> = [["filters[requestNumber]", "RQB-ROUND-"], ["pagination[pageSize]", "100"]];
  for (const bucket of BUCKETS) {
    const members = new Set(idsOf(await readQueue([...scope, ["filters[queue]", bucket]])));
    for (const entry of cases) {
      const document = await harness.getRequestLifecycleDocument(entry.documentId);
      assert.ok(document, `ROUND_DOCUMENT_MISSING_${entry.label}`);
      const label = `${entry.label}_${bucket}`;
      const served = members.has(entry.documentId);
      assert.equal(served, entry.expected === bucket, `ROUND_BUCKET_MEMBERSHIP_${label}`);
      const oracle = QUEUE_STATUSES[bucket].includes(String(document.requestStatus))
        && selectReviewQueueBucket(bucket, document, () => false, rounds.get(entry.documentId));
      assert.equal(served, oracle, `ROUND_ORACLE_DISAGREES_${label}`);
    }
  }
  // The shared counter counts with the same predicates.
  for (const bucket of ["awaiting-requestor", "requires-attention"] as const) {
    const total = (await readQueue([["filters[queue]", bucket], ["pagination[pageSize]", "1"]])).pagination.total;
    assert.equal(await harness.countReviewQueueBucketFixture(bucket, []), total, `ROUND_SHARED_COUNTER_${bucket}`);
  }
});

/*
 * Phase 17.1 (D-49; 17.1-UI-SPEC §11.5): an open acceptance round with a risk still awaiting its owner or its executive
 * approver waits on the business, so its request is in awaiting-requestor ("Awaiting the business"); an open round with
 * every active risk decided is the analyst's to release and close, so requires-attention; a recalled round (none open)
 * leaves the request in the analyst's bucket as before; a closed request is released. The SQL buckets equal
 * selectReviewQueueBucket over the same round facts. Phase 17.2 (D-13; 17.2-06): a returned round leaves it in
 * requires-attention as a recall does, and an open round with every risk decided and a contest point open is still the
 * analyst's (they answer, then release and close).
 */
test("an acceptance round puts its request where its decisions wait, and the SQL equals the oracle over the round facts (D-49)", async () => {
  const harness = await harnessPromise;
  const { analyst, owner, riskOwner, executiveApprover } = harness.users;
  const at = (minute: number) => `2026-11-08T04:${String(minute).padStart(2, "0")}:00.000Z`;
  type RiskFacts = { owner: string; approver?: string; rating: "Moderate" | "High" | "Critical"; state: string; withdrawn?: boolean };
  const cases: Array<{ label: string; documentId: string; expected: Bucket }> = [];
  const build = async (label: string, round: "open" | "recalled" | "returned" | "completed", risks: readonly RiskFacts[], expected: Bucket, openPoints = 0) => {
    const closed = round === "completed";
    const documentId = await harness.createAssessmentRequestFixture({
      requestNumber: `RQB-ACC-${label}`, title: `Acceptance round ${label}`, requestStatus: closed ? "closed" : "under-review", requestor: "owner",
      submittedDate: "2026-05-15T00:00:00.000Z",
    });
    await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: documentId, released: true, answerState: "submitted" });
    const assessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
      assessmentNumber: `ASM-RQB-ACC-${label}`, summary: `Acceptance round ${label} assessment`, assessmentRequest: documentId,
      assessmentStatus: closed ? "approved" : "in-review", reviewedBy: analyst, sharedWithParticipantsAt: at(1), sharedWithParticipantsBy: analyst,
      ...(closed ? { approvedBy: analyst, approvalDate: at(9), assessmentDate: at(9) } : {}),
    });
    const roundId = await harness.createFixtureDocument("api::csrm-assessment-round.csrm-assessment-round", {
      assessment, kind: "acceptance", number: 1, openedAt: at(1), openedBy: analyst,
      ...(round === "open" ? {} : round === "returned"
        ? { closedAt: at(8), closedBy: riskOwner, closedByParts: { schemaVersion: 1, parts: ["risk-owner"] }, outcome: "returned" }
        : { closedAt: at(8), closedBy: analyst, outcome: round === "recalled" ? "recalled" : "completed" }),
    });
    for (let number = 1; number <= openPoints; number += 1) {
      await harness.createFixtureDocument("api::csrm-contest-point.csrm-contest-point", {
        assessment, round: roundId, number, raisedBy: riskOwner, raiserParts: ["risk-owner"], raisedAt: at(4), targetKind: "assessment-field",
        targetField: "summary", targetSnapshot: {}, reason: `Acceptance round ${label} point ${number}`, status: "open",
      });
    }
    for (const [index, risk] of risks.entries()) {
      await harness.createFixtureDocument("api::csrm-risk.csrm-risk", {
        riskNumber: `RSK-RQB-ACC-${label}-${index + 1}`, riskStatement: `Acceptance round ${label} risk ${index + 1}`, assessment,
        inherentRating: risk.rating, residualRating: risk.rating, riskOwner: risk.owner, acceptanceState: risk.state,
        ...(risk.approver ? { executiveApprover: risk.approver } : {}), ...(risk.withdrawn ? { withdrawnAt: at(2) } : {}),
      });
    }
    cases.push({ label, documentId, expected });
  };
  await build("OWNER", "open", [{ owner: riskOwner, rating: "Moderate", state: "awaiting-owner" }, { owner, rating: "Moderate", state: "decided" }], "awaiting-requestor");
  await build("REQUESTOR", "open", [{ owner, rating: "Moderate", state: "awaiting-owner" }], "awaiting-requestor");
  await build("EXECUTIVE", "open", [{ owner: riskOwner, approver: executiveApprover, rating: "Critical", state: "awaiting-executive" }], "awaiting-requestor");
  await build("DECIDED", "open", [
    { owner: riskOwner, rating: "Moderate", state: "decided" }, { owner: riskOwner, approver: executiveApprover, rating: "High", state: "decided" },
    // A withdrawn risk waits on nobody (the active-risk rule).
    { owner, rating: "Moderate", state: "awaiting-owner", withdrawn: true },
  ], "requires-attention");
  await build("RECALLED", "recalled", [{ owner: riskOwner, rating: "Moderate", state: "awaiting-owner" }], "requires-attention");
  await build("CLOSED", "completed", [{ owner: riskOwner, rating: "Moderate", state: "decided" }], "released");
  // Phase 17.2 (17.2-06): the risk owner sent round 1 back with a point open; and round 1 open, decided, a point open.
  await build("RETURNED", "returned", [{ owner: riskOwner, rating: "Moderate", state: "awaiting-owner" }], "requires-attention", 1);
  await build("CONTESTED", "open", [{ owner: riskOwner, rating: "Moderate", state: "decided" }], "requires-attention", 2);

  const rounds = await harness.withBackendFixture((backend) => loadLifecycleRoundFacts(backend, cases.map((entry) => entry.documentId)));
  // The lifecycle facts the oracle reads (17.2-06): the returned round counts closed, and each request's open points.
  const acceptanceOf = (label: string) => rounds.get(cases.find((entry) => entry.label === label)?.documentId ?? "")?.acceptance;
  assert.deepEqual([acceptanceOf("RETURNED")?.closedCount, acceptanceOf("RETURNED")?.openNumber, (acceptanceOf("RETURNED") as Record<string, unknown> | undefined)?.openContestPointCount,
    (acceptanceOf("RETURNED") as Record<string, unknown> | undefined)?.latestAcceptanceRound], [1, null, 1, { number: 1, outcome: "returned", closedByName: "Risk Owner", closedByPart: "risk-owner" }], "RETURNED_FACTS");
  assert.deepEqual([(acceptanceOf("CONTESTED") as Record<string, unknown> | undefined)?.openContestPointCount, acceptanceOf("CONTESTED")?.allRisksDecided], [2, true], "CONTESTED_FACTS");
  assert.equal((acceptanceOf("RECALLED") as Record<string, unknown> | undefined)?.openContestPointCount, 0, "RECALLED_HAS_NO_POINT");
  const scope: Array<readonly [string, string]> = [["filters[requestNumber]", "RQB-ACC-"], ["pagination[pageSize]", "100"]];
  for (const bucket of BUCKETS) {
    const members = new Set(idsOf(await readQueue([...scope, ["filters[queue]", bucket]])));
    for (const entry of cases) {
      const document = await harness.getRequestLifecycleDocument(entry.documentId);
      assert.ok(document, `ACCEPTANCE_DOCUMENT_MISSING_${entry.label}`);
      const label = `${entry.label}_${bucket}`;
      const served = members.has(entry.documentId);
      assert.equal(served, entry.expected === bucket, `ACCEPTANCE_BUCKET_MEMBERSHIP_${label}`);
      const oracle = QUEUE_STATUSES[bucket].includes(String(document.requestStatus))
        && selectReviewQueueBucket(bucket, document, () => false, rounds.get(entry.documentId));
      assert.equal(served, oracle, `ACCEPTANCE_ORACLE_DISAGREES_${label}`);
    }
  }
  // The shared counter counts with the same predicates.
  for (const bucket of ["awaiting-requestor", "requires-attention", "released"] as const) {
    const total = (await readQueue([["filters[queue]", bucket], ["pagination[pageSize]", "1"]])).pagination.total;
    assert.equal(await harness.countReviewQueueBucketFixture(bucket, []), total, `ACCEPTANCE_SHARED_COUNTER_${bucket}`);
  }
});

type FilterFixtures = {
  ordering: Record<"A" | "B" | "C" | "D" | "E", string>;
  escape: Record<"percent" | "percentWildcard" | "underscore" | "underscoreWildcard" | "bang", string>;
};

/*
 * Submitted requests with nothing generated, so every one of them requires
 * attention. The ordering probes are created A to E, so their ids ascend in that
 * order; B has no submission or due date, and A and D share a submission date.
 */
async function buildFilterFixtures(): Promise<FilterFixtures> {
  const harness = await harnessPromise;
  const submitted = (requestNumber: string, title: string, submittedDate: string | null, dueDate: string | null) =>
    harness.createAssessmentRequestFixture({ requestNumber, title, requestStatus: "submitted", requestor: "owner", submittedDate, dueDate });
  const A = await submitted("RQB-ORD-A", "Ordering probe A", "2026-03-01T00:00:00.000Z", "2026-11-10");
  const B = await submitted("RQB-ORD-B", "Ordering probe B", null, null);
  const C = await submitted("RQB-ORD-C", "Ordering probe C", "2026-02-01T00:00:00.000Z", "2026-10-05");
  const D = await submitted("RQB-ORD-D", "Ordering probe D", "2026-03-01T00:00:00.000Z", null);
  const E = await submitted("RQB-ORD-E", "Ordering probe E", "2026-01-15T00:00:00.000Z", "2026-12-01");
  const percent = await submitted("RQB-ESC_1", "Escape probe 50% complete", "2026-04-01T00:00:00.000Z", null);
  const percentWildcard = await submitted("RQB-ESCX1", "Escape probe 500 units", "2026-04-02T00:00:00.000Z", null);
  const underscore = await submitted("RQB-ESC-3", "Escape probe under_score", "2026-04-03T00:00:00.000Z", null);
  const underscoreWildcard = await submitted("RQB-ESC-4", "Escape probe underXscore", "2026-04-04T00:00:00.000Z", null);
  const bang = await submitted("RQB-ESC-5", "Escape probe bang! mark", "2026-04-05T00:00:00.000Z", null);
  return {
    ordering: { A, B, C, D, E },
    escape: { percent, percentWildcard, underscore, underscoreWildcard, bang },
  };
}

let filterFixturesPromise: Promise<FilterFixtures> | null = null;
const filterFixtures = () => (filterFixturesPromise ??= buildFilterFixtures());

test("the queue text, date and status filters match exactly as published", async () => {
  const { ordering } = await filterFixtures();
  const orderingIds = Object.values(ordering).sort();

  // Title and request number match case-insensitively, anywhere in the value.
  const byTitle = await readQueue([["filters[title]", "ORDERING PROBE"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(byTitle).sort(), orderingIds, "TITLE_FILTER_NOT_CASE_INSENSITIVE");
  const byNumber = await readQueue([["filters[requestNumber]", "rqb-ord-"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(byNumber).sort(), orderingIds, "REQUEST_NUMBER_FILTER_NOT_CASE_INSENSITIVE");

  // The due date is an exact match, not a range.
  const due = await readQueue([["filters[dueDate]", "2026-10-05"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(due), [ordering.C], "DUE_DATE_FILTER_NOT_EXACT");
  const dueBefore = await readQueue([["filters[dueDate]", "2026-10-04"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(dueBefore.pagination, { page: 1, pageSize: 100, pageCount: 0, total: 0 }, "DUE_DATE_FILTER_MATCHED_ANOTHER_DAY");

  // The status filter narrows the queue to that one status.
  const inProgress = await readQueue([
    ["filters[queue]", "requires-attention"], ["filters[requestStatus]", "questionnaire-in-progress"], ["pagination[pageSize]", "100"],
  ]);
  assert.ok(inProgress.rows.every((row) => row.requestStatus === "questionnaire-in-progress"), "STATUS_FILTER_NOT_APPLIED");
  assert.deepEqual(
    idsOf(inProgress).sort(),
    [await lifecycleId("02"), await lifecycleId("05"), await lifecycleId("X1")].sort(),
    "STATUS_FILTER_NOT_INTERSECTED_WITH_QUEUE",
  );
  // Within the lifecycle fixtures: the acceptance cases add a closed request of their own (Phase 17.1).
  const closed = await readQueue([["filters[queue]", "released"], ["filters[requestStatus]", "closed"], ["filters[requestNumber]", "RQB-STEP-"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(closed), [await lifecycleId("10")], "RELEASED_STATUS_FILTER_NOT_INTERSECTED");

  // A status outside the queue answers the empty page.
  const outside = await readQueue([["filters[queue]", "requires-attention"], ["filters[requestStatus]", "approved"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(outside.rows, [], "OUTSIDE_QUEUE_STATUS_RETURNED_ROWS");
  assert.deepEqual(outside.pagination, { page: 1, pageSize: 100, pageCount: 0, total: 0 }, "OUTSIDE_QUEUE_STATUS_NOT_EMPTY");
});

test("a percent sign, underscore or exclamation mark in a text filter is matched literally", async () => {
  const { escape } = await filterFixtures();
  const percent = await readQueue([["filters[title]", "50%"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(percent), [escape.percent], "PERCENT_TREATED_AS_WILDCARD");
  const underscore = await readQueue([["filters[title]", "under_score"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(underscore), [escape.underscore], "UNDERSCORE_TREATED_AS_WILDCARD");
  const number = await readQueue([["filters[requestNumber]", "ESC_1"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(number), [escape.percent], "REQUEST_NUMBER_UNDERSCORE_TREATED_AS_WILDCARD");
  const bang = await readQueue([["filters[title]", "bang!"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(bang), [escape.bang], "ESCAPE_CHARACTER_NOT_LITERAL");
});

test("the queue orders, pages and projects exactly as published", async () => {
  const { ordering } = await filterFixtures();
  const { A, B, C, D, E } = ordering;
  const probes: Array<readonly [string, string]> = [["filters[title]", "Ordering probe"]];

  // The default order: submission date ascending with no date first, then request number.
  const todayBefore = utcToday(new Date());
  const byDefault = await readQueue([...probes, ["pagination[pageSize]", "100"]]);
  const todayAfter = utcToday(new Date());
  assert.deepEqual(idsOf(byDefault), [B, E, C, A, D], "DEFAULT_ORDER_CHANGED");

  // A page is the literal slice of that order.
  const secondPage = await readQueue([...probes, ["pagination[page]", "2"], ["pagination[pageSize]", "2"]]);
  assert.deepEqual(idsOf(secondPage), [C, A], "SECOND_PAGE_NOT_THIRD_AND_FOURTH_ROWS");
  assert.deepEqual(secondPage.pagination, { page: 2, pageSize: 2, pageCount: 3, total: 5 }, "SECOND_PAGE_META_CHANGED");

  // No due date sorts first ascending and last descending.
  const dueAscending = idsOf(await readQueue([...probes, ["sort", "dueDate:asc"], ["pagination[pageSize]", "100"]]));
  assert.deepEqual(dueAscending.slice(0, 2).sort(), [B, D].sort(), "NULL_DUE_DATES_NOT_FIRST_ASCENDING");
  assert.deepEqual(dueAscending.slice(2), [C, A, E], "DUE_DATE_ASCENDING_CHANGED");
  const dueDescending = idsOf(await readQueue([...probes, ["sort", "dueDate:desc"], ["pagination[pageSize]", "100"]]));
  assert.deepEqual(dueDescending.slice(0, 3), [E, A, C], "DUE_DATE_DESCENDING_CHANGED");
  assert.deepEqual(dueDescending.slice(3).sort(), [B, D].sort(), "NULL_DUE_DATES_NOT_LAST_DESCENDING");

  // Two explicit keys: no submission date sorts last descending, and the second key breaks the tie.
  const twoKeys = await readQueue([...probes, ["sort", "submittedDate:desc"], ["sort", "requestNumber:desc"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(twoKeys), [D, A, C, E, B], "TWO_KEY_ORDER_CHANGED");

  // The item keeps its ten published keys and values (D-02 item 1).
  for (const row of byDefault.rows) {
    assert.deepEqual(Object.keys(row).sort(), ITEM_KEYS, `REVIEW_QUEUE_ITEM_KEYS_CHANGED_${String(row.requestNumber)}`);
  }
  const rowA = byDefault.rows.find((row) => row.documentId === A);
  assert.ok(
    servedDaysSince("2026-03-01", todayBefore, todayAfter).includes(Number(rowA?.daysSinceSubmission)),
    "REVIEW_QUEUE_ITEM_AGE_WRONG",
  );
  assert.deepEqual(rowA, {
    documentId: A,
    requestNumber: "RQB-ORD-A",
    title: "Ordering probe A",
    requestStatus: "submitted",
    submittedDate: "2026-03-01T00:00:00.000Z",
    requestorName: "Jane Doe",
    assessmentType: null,
    businessCriticality: null,
    dueDate: "2026-11-10",
    daysSinceSubmission: rowA?.daysSinceSubmission,
    assignee: null,
    pickUp: "allowed",
    unreadNotes: 0,
    // Phase 21 (21-07): a request written without its stage history is Not recorded.
    inStage: null,
  }, "REVIEW_QUEUE_ITEM_VALUES_CHANGED");
  const rowB = byDefault.rows.find((row) => row.documentId === B);
  assert.equal(rowB?.submittedDate, null, "MISSING_SUBMISSION_DATE_NOT_NULL");
  assert.equal(rowB?.daysSinceSubmission, null, "MISSING_SUBMISSION_AGE_NOT_NULL");
  assert.equal(rowB?.dueDate, null, "MISSING_DUE_DATE_NOT_NULL");

  // The total is the number of rows across every page, each row exactly once.
  const whole = await readQueue([["filters[queue]", "requires-attention"], ["pagination[pageSize]", "100"]]);
  assert.ok(whole.pagination.total <= 100, "REQUIRES_ATTENTION_TOO_LARGE_FOR_ONE_PAGE");
  const paged: string[] = [];
  const pageSize = 7;
  const pageCount = Math.ceil(whole.pagination.total / pageSize);
  for (let page = 1; page <= pageCount; page += 1) {
    const read = await readQueue([["filters[queue]", "requires-attention"], ["pagination[page]", String(page)], ["pagination[pageSize]", String(pageSize)]]);
    assert.deepEqual(read.pagination, { page, pageSize, pageCount, total: whole.pagination.total }, `PAGE_META_INCONSISTENT_${page}`);
    paged.push(...idsOf(read));
  }
  assert.deepEqual(paged, idsOf(whole), "PAGES_DO_NOT_TILE_THE_QUEUE");
  assert.equal(new Set(paged).size, whole.pagination.total, "PAGES_REPEAT_OR_DROP_ROWS");
});

/*
 * D-02 item 1 and D-29: the analyst triages a row by who raised it, its type,
 * its business criticality, its due date and its age. The requestor is named
 * by display name alone: the item carries no email, username or identifier of
 * the requestor (T-11-19).
 */
test("a submitted request reads with its triage facts, and no more of its requestor than the display name", async () => {
  const harness = await harnessPromise;
  const triage = await harness.createAssessmentRequestFixture({
    requestNumber: "RQB-TRIAGE-001",
    title: "Triage probe",
    requestStatus: "submitted",
    requestor: "owner",
    assessmentType: "Project",
    businessCriticality: "High",
    dueDate: "2026-12-15",
    // Late on 20 May in UTC: the age counts from that UTC calendar date.
    submittedDate: "2026-05-20T23:30:00.000Z",
  });

  const todayBefore = utcToday(new Date());
  const page = await readQueue([["filters[requestNumber]", "RQB-TRIAGE-001"]]);
  const todayAfter = utcToday(new Date());
  assert.deepEqual(idsOf(page), [triage], "TRIAGE_PROBE_NOT_READ");
  const [row] = page.rows;
  assert.ok(servedDaysSince("2026-05-20", todayBefore, todayAfter).includes(Number(row.daysSinceSubmission)), "TRIAGE_AGE_WRONG");
  assert.deepEqual(row, {
    documentId: triage,
    requestNumber: "RQB-TRIAGE-001",
    title: "Triage probe",
    requestStatus: "submitted",
    submittedDate: "2026-05-20T23:30:00.000Z",
    requestorName: "Jane Doe",
    assessmentType: "Project",
    businessCriticality: "High",
    dueDate: "2026-12-15",
    daysSinceSubmission: row.daysSinceSubmission,
    assignee: null,
    pickUp: "allowed",
    unreadNotes: 0,
    // Phase 21 (21-07): a request written without its stage history is Not recorded.
    inStage: null,
  }, "TRIAGE_FIELDS_WRONG");

  const served = JSON.stringify(row);
  assert.equal(served.includes("jane.doe@idambox.com"), false, "REQUESTOR_EMAIL_SERVED");
  assert.equal(served.includes("jane.doe\""), false, "REQUESTOR_USERNAME_SERVED");
  assert.equal(served.includes(harness.users.owner), false, "REQUESTOR_IDENTIFIER_SERVED");
  assert.equal("requestor" in row, false, "REQUESTOR_RELATION_SERVED");
});

/*
 * D-30: one search box finds a request by its number or by a word of its
 * title, case-insensitively, so a search for "RAR-2026-..." finds the request.
 * The term is bound as a parameter and its wildcards are matched literally
 * (T-11-03).
 */
test("the queue search finds a request by its number or a word of its title, literally", async () => {
  const harness = await harnessPromise;
  const { escape } = await filterFixtures();
  const search = await harness.createAssessmentRequestFixture({
    requestNumber: "RQB-SRCH-001",
    title: "Search probe kestrel",
    requestStatus: "submitted",
    requestor: "owner",
    submittedDate: "2026-05-21T00:00:00.000Z",
  });
  const find = async (q: string, queue = "all") =>
    idsOf(await readQueue([["filters[q]", q], ["filters[queue]", queue], ["pagination[pageSize]", "100"]]));

  assert.deepEqual(await find("RQB-SRCH-001"), [search], "SEARCH_BY_NUMBER_MISSED");
  assert.deepEqual(await find("rqb-srch-001"), [search], "SEARCH_BY_NUMBER_NOT_CASE_INSENSITIVE");
  assert.deepEqual(await find("KESTREL"), [search], "SEARCH_BY_TITLE_WORD_MISSED");
  assert.deepEqual(await find("kestrel", "requires-attention"), [search], "SEARCH_NOT_APPLIED_IN_THE_DEFAULT_QUEUE");
  assert.deepEqual(await find("kestrel", "released"), [], "SEARCH_WIDENED_THE_QUEUE");

  // A percent sign, underscore or exclamation mark matches itself, in the number or the title.
  assert.deepEqual(await find("50%"), [escape.percent], "SEARCH_PERCENT_TREATED_AS_WILDCARD");
  assert.deepEqual(await find("ESC_1"), [escape.percent], "SEARCH_UNDERSCORE_IN_NUMBER_TREATED_AS_WILDCARD");
  assert.deepEqual(await find("under_score"), [escape.underscore], "SEARCH_UNDERSCORE_IN_TITLE_TREATED_AS_WILDCARD");
  assert.deepEqual(await find("bang!"), [escape.bang], "SEARCH_ESCAPE_CHARACTER_NOT_LITERAL");
});

/*
 * D-30: All requests lists every request in the analyst's review scope, the
 * reviewable and the released, and never a draft, which belongs to its
 * Requestor until it is submitted (T-11-03).
 */
test("All requests reads every reviewable and released request and no draft", async () => {
  const harness = await harnessPromise;
  const fixtures = await lifecycleFixtures();
  const all = await readQueue([["filters[queue]", "all"], ["pagination[pageSize]", "100"]]);
  assert.ok(all.pagination.total <= 100, "ALL_REQUESTS_TOO_LARGE_FOR_ONE_PAGE");
  assert.equal(all.rows.length, all.pagination.total, "ALL_REQUESTS_PAGE_INCOMPLETE");
  assert.ok(all.rows.every((row) => QUEUE_STATUSES.all.includes(String(row.requestStatus))), "ALL_REQUESTS_READ_A_DRAFT");

  const members = new Set(idsOf(all));
  for (const fixture of fixtures) {
    assert.equal(members.has(fixture.documentId), fixture.expected !== "none", `ALL_REQUESTS_MEMBERSHIP_${fixture.step}`);
  }

  // The total is the released queue's plus every reviewable status's.
  const released = await readQueue([["filters[queue]", "released"], ["pagination[pageSize]", "1"]]);
  let reviewable = 0;
  for (const requestStatus of REVIEWABLE) {
    reviewable += (await readQueue([["filters[queue]", "all"], ["filters[requestStatus]", requestStatus], ["pagination[pageSize]", "1"]])).pagination.total;
  }
  assert.equal(all.pagination.total, released.pagination.total + reviewable, "ALL_REQUESTS_TOTAL_NOT_THE_SUM");
  assert.equal(await harness.countReviewQueueBucketFixture("all", []), all.pagination.total, "SHARED_COUNTER_DISAGREES_all");

  // A released status narrows All requests to the released requests of that status; a draft selects nothing.
  const approvedInAll = await readQueue([["filters[queue]", "all"], ["filters[requestStatus]", "approved"], ["pagination[pageSize]", "100"]]);
  const approvedInReleased = await readQueue([["filters[queue]", "released"], ["filters[requestStatus]", "approved"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(approvedInAll), idsOf(approvedInReleased), "ALL_REQUESTS_APPROVED_DIFFERS_FROM_RELEASED");
  assert.ok(idsOf(approvedInAll).includes(await lifecycleId("09")), "ALL_REQUESTS_APPROVED_FIXTURE_ABSENT");
  const drafts = await readQueue([["filters[queue]", "all"], ["filters[requestStatus]", "draft"]]);
  assert.deepEqual(drafts.pagination, { page: 1, pageSize: 25, pageCount: 0, total: 0 }, "ALL_REQUESTS_DRAFT_FILTER_NOT_EMPTY");
});

/*
 * D-13, D-16, D-24 (13-12): each queue item names who holds the request, whether this viewer may pick it up (from the
 * assignment operation's own rule) and the viewer's unread notes on it, by the request read's unread rule. The read
 * names its viewer, whom the queue's Pick up sends as the analyst. People are a documentId and a display name only.
 */
const notesPath = (requestId: string, suffix = "") => `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/notes${suffix}`;
const jsonBody = (body: unknown, method = "POST"): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function addNote(requestId: string, identity: string, body: string): Promise<string> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: notesPath(requestId), identity, init: jsonBody({ data: { body } }) });
  assert.equal(response.status, 200, `NOTE_NOT_ADDED_${identity}`);
  return String(((await response.json()) as { data: { documentId: string } }).data.documentId);
}

async function markRead(requestId: string, identity: string, throughNoteId: string): Promise<void> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: notesPath(requestId, "/read"), identity, init: jsonBody({ data: { throughNoteId } }) });
  assert.equal(response.status, 200, `NOTES_NOT_MARKED_READ_${identity}`);
}

async function assignTo(requestId: string, identity: string, analyst: string, expectedAnalyst: string | null = null): Promise<void> {
  const harness = await harnessPromise;
  const response = await harness.request({
    path: `/api/v1/assessment_requests/${encodeURIComponent(requestId)}/assignee`,
    identity,
    init: jsonBody({ data: { analyst, expectedAnalyst } }, "PUT"),
  });
  assert.equal(response.status, 200, `ASSIGNMENT_FAILED_${identity}`);
}

/** The request read's unread count for `identity`: the figure the queue's unreadNotes must equal. */
async function requestReadUnread(requestId: string, identity: string): Promise<unknown> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: `/api/csrm-assessment-requests/${encodeURIComponent(requestId)}`, identity });
  assert.equal(response.status, 200, `REQUEST_READ_FAILED_${identity}`);
  return ((await response.json()) as { data?: { notes?: { unread?: unknown } | null } }).data?.notes?.unread;
}

const rowOf = (page: QueuePage, documentId: string) => {
  const row = page.rows.find((candidate) => candidate.documentId === documentId);
  assert.ok(row, `QUEUE_ROW_MISSING_${documentId}`);
  return row;
};

test("each queue item names who holds it, whether the viewer may pick it up and the viewer's new notes (D-13)", async () => {
  const harness = await harnessPromise;
  const bob = { documentId: harness.users.analyst, displayName: "Bob Doe" };
  const seed = (suffix: string) => harness.createAssessmentRequestFixture({
    requestNumber: `RQB-HOLD-${suffix}`,
    title: `Holder probe ${suffix}`,
    requestStatus: "submitted",
    requestor: "owner",
    submittedDate: "2026-06-02T00:00:00.000Z",
  });
  const janes = await seed("001");
  const quiet = await seed("002");
  const bobs = await seed("003");
  // Bob raised this one (G-1, D-07): the requestor link names him.
  await harness.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", bobs, { requestor: harness.users.analyst });
  const probes: Array<readonly [string, string]> = [["filters[requestNumber]", "RQB-HOLD-"], ["filters[queue]", "all"], ["pagination[pageSize]", "100"]];

  const before = await readQueue(probes);
  assert.deepEqual(before.viewer, bob, "QUEUE_VIEWER_NOT_NAMED");
  assert.deepEqual(idsOf(before).sort(), [janes, quiet, bobs].sort(), "HOLDER_PROBES_NOT_READ");
  assert.deepEqual([rowOf(before, janes).assignee, rowOf(before, janes).pickUp, rowOf(before, janes).unreadNotes], [null, "allowed", 0], "UNASSIGNED_ROW_WRONG");
  assert.deepEqual([rowOf(before, bobs).assignee, rowOf(before, bobs).pickUp], [null, "own-request"], "OWN_REQUEST_ROW_WRONG");

  // Jane writes; Bob's own note in the analysts' part is never new to him.
  const janeNote = await addNote(janes, harness.identities.owner, "The vendor support team works from Manila.");
  await addNote(janes, harness.identities.analyst, "Thanks, noted.");
  const afterNotes = await readQueue(probes);
  assert.equal(rowOf(afterNotes, janes).unreadNotes, 1, "JANES_NOTE_NOT_NEW_TO_BOB");
  assert.equal(rowOf(afterNotes, quiet).unreadNotes, 0, "QUIET_REQUEST_HAS_NEW_NOTES");
  assert.equal(await requestReadUnread(janes, harness.identities.analyst), 1, "REQUEST_READ_DISAGREES");

  await assignTo(janes, harness.identities.analyst, harness.users.analyst);
  const held = await readQueue(probes);
  assert.deepEqual(rowOf(held, janes).assignee, bob, "PICKED_UP_ROW_NOT_NAMED");
  assert.equal(rowOf(held, janes).pickUp, "not-offered", "PICKED_UP_ROW_STILL_OFFERED");

  // The second analyst sees Bob as the holder, is offered nothing, and has Jane's note still to read.
  const second = await readQueue(probes, harness.identities.secondAnalyst);
  assert.deepEqual(second.viewer, { documentId: harness.users.secondAnalyst, displayName: "Second Analyst" }, "SECOND_VIEWER_NOT_NAMED");
  assert.deepEqual(rowOf(second, janes).assignee, bob, "SECOND_ANALYST_SEES_ANOTHER_HOLDER");
  assert.equal(rowOf(second, janes).pickUp, "not-offered", "SECOND_ANALYST_OFFERED_A_HELD_REQUEST");
  assert.equal(rowOf(second, bobs).pickUp, "allowed", "SECOND_ANALYST_NOT_OFFERED_BOBS_REQUEST");
  assert.equal(rowOf(second, janes).unreadNotes, 1, "SECOND_ANALYST_UNREAD_WRONG");
  assert.equal(await requestReadUnread(janes, harness.identities.secondAnalyst), 1, "SECOND_REQUEST_READ_DISAGREES");

  // Reading is personal: Bob's read leaves the second analyst's count alone.
  await markRead(janes, harness.identities.analyst, janeNote);
  assert.equal(rowOf(await readQueue(probes), janes).unreadNotes, 0, "READ_NOTE_STILL_NEW_TO_BOB");
  assert.equal(rowOf(await readQueue(probes, harness.identities.secondAnalyst), janes).unreadNotes, 1, "BOBS_READ_CLEARED_ANOTHER_ANALYST");

  // No person crosses the queue as more than a documentId and a display name (T-13-42).
  const served = JSON.stringify(await readQueue(probes));
  assert.equal(served.includes("@"), false, "QUEUE_SERVED_AN_EMAIL");
  for (const row of held.rows) assert.deepEqual(Object.keys(row).sort(), ITEM_KEYS, `HOLDER_ITEM_KEYS_${String(row.requestNumber)}`);
});

/*
 * D-13, D-24 (13-12): the open queue and the assignee and notes filters are database predicates with exact totals.
 * Every combination of the six queues with {anyone, me, not picked up} and {all, new notes} returns, for each analyst,
 * exactly the requests the semantic oracle names: the lifecycle rule within the queue's status bound, the assignee as
 * the Document Service holds it, and the viewer's unread count as the request read states it (summarizeRequestNotes,
 * the Document Service path, not the queue's SQL). The viewer is the policy's, never a query value (T-13-40).
 */
const ALL_BUCKETS: readonly Bucket[] = ["requires-attention", "awaiting-requestor", "generation-in-progress", "open", "released", "all"];
const ASSIGNEE_FILTERS = [undefined, "me", "unassigned"] as const;
const NOTES_FILTERS = [undefined, "unread"] as const;

type MixFixture = { label: string; documentId: string };

async function buildMixFixtures(): Promise<MixFixture[]> {
  const harness = await harnessPromise;
  const { analyst, secondAnalyst } = harness.users;
  const ids = harness.identities;
  const fixtures: MixFixture[] = [];
  const request = async (label: string, requestStatus: string, day: number) => {
    const documentId = await harness.createAssessmentRequestFixture({
      requestNumber: `RQB-MIX-${label}`,
      title: `Mixed holder probe ${label}`,
      requestStatus,
      requestor: "owner",
      submittedDate: requestStatus === "draft" ? null : `2026-07-${String(day).padStart(2, "0")}T00:00:00.000Z`,
    });
    fixtures.push({ label, documentId });
    return documentId;
  };
  const release = { approvalDate: "2026-08-30T00:00:00.000Z", assessmentDate: "2026-08-30T00:00:00.000Z" };
  const assessment = (label: string, requestDocumentId: string, facts: Record<string, unknown>) =>
    harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
      assessmentNumber: `ASM-RQB-MIX-${label}`, summary: `Mixed holder probe ${label} assessment`, assessmentRequest: requestDocumentId, ...facts,
    });

  // M01: waiting for pick-up, with a note from Jane that both analysts have still to read.
  const m01 = await request("01", "submitted", 1);
  await addNote(m01, ids.owner, "The platform stores payroll data for 4,000 staff.");
  // M02: Bob holds it and has read Jane's note; the second analyst has not.
  const m02 = await request("02", "submitted", 2);
  await assignTo(m02, ids.analyst, analyst);
  await markRead(m02, ids.analyst, await addNote(m02, ids.owner, "Single sign-on goes through Entra ID."));
  // M03: the second analyst holds it; no notes.
  const m03 = await request("03", "submitted", 3);
  await assignTo(m03, ids.secondAnalyst, secondAnalyst);
  // M04: with the Requestor, Bob holds it and has read the first of Jane's two notes.
  const m04 = await request("04", "questionnaire-in-progress", 4);
  await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: m04, released: true, answerState: "draft" });
  await assignTo(m04, ids.analyst, analyst);
  const firstNote = await addNote(m04, ids.owner, "I will answer the hosting questions tomorrow.");
  await addNote(m04, ids.owner, "Hosting answers are in.");
  await markRead(m04, ids.analyst, firstNote);
  // M05: with the Requestor, nobody holds it; no notes.
  const m05 = await request("05", "questionnaire-in-progress", 5);
  await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: m05, released: true, answerState: "none" });
  // M06: assessment drafted, the second analyst holds it and has answered Jane in the analysts' part.
  const m06 = await request("06", "risk-assessment-drafted", 6);
  await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: m06, released: true, answerState: "submitted" });
  await assessment("06", m06, { assessmentStatus: "draft" });
  await assignTo(m06, ids.secondAnalyst, secondAnalyst);
  await addNote(m06, ids.owner, "Is the draft ready?");
  await addNote(m06, ids.secondAnalyst, "Nearly; one control is still open.");
  // M07: released and held by Bob, with a note Jane wrote before release that nobody has read.
  const m07 = await request("07", "approved", 7);
  await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: m07, released: true, answerState: "submitted" });
  await assessment("07", m07, { assessmentStatus: "approved", approvedBy: analyst, reviewedBy: analyst, ...release });
  await assignTo(m07, ids.analyst, analyst);
  await harness.createRequestNoteFixtures(m07, 1);
  // M08: closed, and nobody holds it.
  const m08 = await request("08", "closed", 8);
  await harness.createQuestionnaireLifecycleFixture({ requestDocumentId: m08, released: true, answerState: "submitted" });
  await assessment("08", m08, { assessmentStatus: "approved", approvedBy: analyst, reviewedBy: analyst, ...release });
  // M09: a draft is in no queue, whatever the filters say.
  await request("09", "draft", 9);
  // M10: Bob raised it; the second analyst holds it; Bob's note is in the Requestor's part, so it is new to the second
  // analyst and never to Bob (G-1, D-07). WR-206: the second analyst's reply is in the Security Analysts' part, so it is
  // new to Bob, who views his own request as its Requestor: only the viewer's part decided by the requestor link says so.
  const m10 = await request("10", "submitted", 10);
  await harness.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", m10, { requestor: analyst });
  await assignTo(m10, ids.secondAnalyst, secondAnalyst);
  await addNote(m10, ids.analyst, "Raised for the vendor onboarding project.");
  await addNote(m10, ids.secondAnalyst, "Picked up; one question on the vendor contract.");
  return fixtures;
}

type OracleFacts = { documentId: string; document: Record<string, unknown>; assignee: string | null; unread: Map<string, number> };

async function oracleFacts(fixtures: readonly MixFixture[], viewers: ReadonlyArray<{ identity: string }>): Promise<OracleFacts[]> {
  const harness = await harnessPromise;
  const facts: OracleFacts[] = [];
  for (const { documentId, label } of fixtures) {
    const document = await harness.getRequestLifecycleDocument(documentId);
    assert.ok(document, `MIX_DOCUMENT_MISSING_${label}`);
    const assignment = await harness.getRequestAssignment(documentId);
    const unread = new Map<string, number>();
    for (const { identity } of viewers) unread.set(identity, Number(await requestReadUnread(documentId, identity) ?? 0));
    facts.push({ documentId, document, assignee: assignment?.assignedAnalyst ?? null, unread });
  }
  return facts;
}

test("every queue with every assignee and notes filter returns exactly the oracle's requests, with exact totals (D-13, D-24)", async () => {
  const harness = await harnessPromise;
  const fixtures = await buildMixFixtures();
  const viewers = [
    { identity: harness.identities.analyst, documentId: harness.users.analyst },
    { identity: harness.identities.secondAnalyst, documentId: harness.users.secondAnalyst },
  ];
  const facts = await oracleFacts(fixtures, viewers);
  const scope: Array<readonly [string, string]> = [["filters[requestNumber]", "RQB-MIX-"], ["pagination[pageSize]", "100"]];
  let combinations = 0;

  for (const viewer of viewers) {
    for (const bucket of ALL_BUCKETS) {
      for (const assignee of ASSIGNEE_FILTERS) {
        for (const notes of NOTES_FILTERS) {
          const label = `${viewer.identity}_${bucket}_${assignee ?? "anyone"}_${notes ?? "all"}`;
          const expected = facts.filter((fact) => QUEUE_STATUSES[bucket].includes(String(fact.document.requestStatus))
            && selectReviewQueueBucket(bucket, fact.document, () => false)
            && (assignee === undefined || (assignee === "me" ? fact.assignee === viewer.documentId : fact.assignee === null))
            && (notes === undefined || (fact.unread.get(viewer.identity) ?? 0) > 0)).map((fact) => fact.documentId).sort();
          const page = await readQueue([
            ...scope,
            ["filters[queue]", bucket],
            ...(assignee ? [["filters[assignee]", assignee] as const] : []),
            ...(notes ? [["filters[notes]", notes] as const] : []),
          ], viewer.identity);
          assert.equal(page.pagination.total, expected.length, `MIX_TOTAL_${label}`);
          assert.deepEqual(idsOf(page).sort(), expected, `MIX_MEMBERS_${label}`);
          for (const row of page.rows) {
            const fact = facts.find((candidate) => candidate.documentId === row.documentId);
            assert.equal(row.unreadNotes, fact?.unread.get(viewer.identity), `MIX_UNREAD_COUNT_${label}_${String(row.requestNumber)}`);
          }
          combinations += 1;
        }
      }
    }
  }
  assert.equal(combinations, 72, "MIX_COMBINATIONS_SKIPPED");

  // The mix is not degenerate: each filter selects some requests and leaves others out.
  const bob = viewers[0];
  const mine = await readQueue([...scope, ["filters[queue]", "open"], ["filters[assignee]", "me"]], bob.identity);
  assert.deepEqual(numbersOf(mine).sort(), ["RQB-MIX-02", "RQB-MIX-04"], "BOB_OPEN_ASSIGNED_TO_ME");
  const unread = await readQueue([...scope, ["filters[queue]", "all"], ["filters[notes]", "unread"]], bob.identity);
  assert.deepEqual(numbersOf(unread).sort(), ["RQB-MIX-01", "RQB-MIX-04", "RQB-MIX-06", "RQB-MIX-07", "RQB-MIX-10"], "BOB_NEW_NOTES");
  const waiting = await readQueue([...scope, ["filters[queue]", "requires-attention"], ["filters[assignee]", "unassigned"]], bob.identity);
  assert.deepEqual(numbersOf(waiting).sort(), ["RQB-MIX-01"], "BOB_WAITING_FOR_PICK_UP");

  // open and released partition All requests.
  for (const viewer of viewers) {
    const open = idsOf(await readQueue([...scope, ["filters[queue]", "open"]], viewer.identity));
    const released = idsOf(await readQueue([...scope, ["filters[queue]", "released"]], viewer.identity));
    const all = idsOf(await readQueue([...scope, ["filters[queue]", "all"]], viewer.identity));
    assert.deepEqual([...open, ...released].sort(), [...all].sort(), `OPEN_AND_RELEASED_NOT_ALL_${viewer.identity}`);
    assert.equal(open.filter((id) => released.includes(id)).length, 0, `OPEN_AND_RELEASED_OVERLAP_${viewer.identity}`);
  }

  // "Me" is whoever the policy resolved: the second analyst asking for assignee=me sees only their own requests,
  // and no query parameter names anyone else.
  const theirs = await readQueue([...scope, ["filters[queue]", "all"], ["filters[assignee]", "me"]], harness.identities.secondAnalyst);
  assert.deepEqual(numbersOf(theirs).sort(), ["RQB-MIX-03", "RQB-MIX-06", "RQB-MIX-10"], "SECOND_ANALYST_ASSIGNED_TO_ME");
  for (const forged of [[["filters[viewer]", harness.users.analyst]], [["filters[assignee]", harness.users.analyst]], [["filters[viewerId]", "1"]]] as const) {
    const response = await harness.request({
      path: `/api/v1/assessment_requests?${queueQuery([...scope, ...forged])}`,
      identity: harness.identities.secondAnalyst,
    });
    assert.equal(response.status, 400, `FORGED_VIEWER_ACCEPTED_${forged[0][0]}`);
  }

  // The shared counter (13-13's and the dashboard's) counts with the same predicates.
  for (const viewer of viewers) {
    for (const bucket of ALL_BUCKETS) {
      for (const assignee of ASSIGNEE_FILTERS) {
        for (const notes of NOTES_FILTERS) {
          if (!assignee && !notes) continue;
          const whole = await readQueue([["filters[queue]", bucket], ["pagination[pageSize]", "1"],
            ...(assignee ? [["filters[assignee]", assignee] as const] : []), ...(notes ? [["filters[notes]", notes] as const] : [])], viewer.identity);
          const counted = await harness.countReviewQueueBucketFixture(bucket, [], {
            viewerDocumentId: viewer.documentId,
            ...(assignee ? { assignee } : {}),
            ...(notes ? { notesUnread: true } : {}),
          });
          assert.equal(counted, whole.pagination.total, `SHARED_COUNTER_DISAGREES_${viewer.identity}_${bucket}_${assignee ?? "anyone"}_${notes ?? "all"}`);
        }
      }
    }
  }
});

/*
 * The last three groups change the queue volumes, so they run after every test
 * above. D-21: the former scan read at most 1,000 reviewable requests, so beyond
 * that bound a queue reported what it had read rather than the truth.
 */
test("every queue is exact beyond a thousand reviewable requests, and the shared counter agrees", async () => {
  const harness = await harnessPromise;
  await lifecycleFixtures();
  await filterFixtures();
  const baseline = (await readQueue([["filters[queue]", "requires-attention"], ["pagination[pageSize]", "1"]])).pagination.total;
  const direct = 1_050;
  const { requestNumbers } = await harness.seedReviewableRequestsDirectly(direct, "P7Q");
  const total = baseline + direct;
  assert.ok(total > 1_000 && total - 1_000 <= 100, "BEYOND_BOUND_FIXTURE_MUST_END_ON_PAGE_ELEVEN");

  const first = await readQueue([["filters[queue]", "requires-attention"], ["pagination[pageSize]", "100"]]);
  assert.equal(first.pagination.total, total, "REQUIRES_ATTENTION_TOTAL_CAPPED");
  assert.equal(first.pagination.pageCount, Math.ceil(total / 100), "REQUIRES_ATTENTION_PAGE_COUNT_CAPPED");

  // Every direct request was submitted after every other fixture, so the rows
  // beyond the 1,000th are the last direct requests, in submission order.
  const eleventh = await readQueue([["filters[queue]", "requires-attention"], ["pagination[page]", "11"], ["pagination[pageSize]", "100"]]);
  assert.equal(eleventh.rows.length, total - 1_000, "ROWS_BEYOND_THE_THOUSANDTH_NOT_SERVED");
  assert.deepEqual(numbersOf(eleventh), requestNumbers.slice(direct - (total - 1_000)), "ROWS_BEYOND_THE_THOUSANDTH_OUT_OF_ORDER");
  assert.deepEqual(eleventh.pagination, { page: 11, pageSize: 100, pageCount: 11, total }, "ELEVENTH_PAGE_META_WRONG");

  // One definition serves the page, its total and the dashboard's count.
  assert.equal(await harness.countReviewQueueBucketFixture("requires-attention", []), total, "SHARED_COUNTER_DISAGREES_WITH_QUEUE_TOTAL");
  for (const bucket of BUCKETS) {
    const queueTotal = (await readQueue([["filters[queue]", bucket], ["pagination[pageSize]", "1"]])).pagination.total;
    assert.equal(await harness.countReviewQueueBucketFixture(bucket, []), queueTotal, `SHARED_COUNTER_DISAGREES_${bucket}`);
  }
  // An active generation job takes its request out of the action queue count.
  assert.equal(
    await harness.countReviewQueueBucketFixture("requires-attention", [await lifecycleId("01")]),
    total - 1,
    "SHARED_COUNTER_IGNORES_ACTIVE_GENERATION",
  );
});

test("a request with a running questionnaire generation job is generating, not requiring attention", async () => {
  const harness = await harnessPromise;
  const held = await harness.createAssessmentRequestFixture({
    requestNumber: "RQB-HELD-001",
    title: "Held generation probe",
    requestStatus: "submitted",
    requestor: "owner",
    submittedDate: "2026-06-01T00:00:00.000Z",
  });
  const heldAttention: Array<readonly [string, string]> = [["filters[queue]", "requires-attention"], ["filters[requestNumber]", "RQB-HELD-001"]];

  await harness.withHeldQuestionnaireGeneration(held, async () => {
    const generating = await readQueue([["filters[queue]", "generation-in-progress"], ["pagination[pageSize]", "100"]]);
    assert.deepEqual(idsOf(generating), [held], "HELD_REQUEST_NOT_GENERATING");
    assert.equal(generating.pagination.total, 1, "GENERATING_TOTAL_WRONG");
    const attention = await readQueue(heldAttention);
    assert.deepEqual(attention.rows, [], "HELD_REQUEST_REQUIRES_ATTENTION");
    assert.equal(attention.pagination.total, 0, "HELD_REQUEST_COUNTED_AS_REQUIRING_ATTENTION");
    assert.equal(await harness.countReviewQueueBucketFixture("generation-in-progress", [held]), 1, "SHARED_COUNTER_MISSES_GENERATION");
  });

  // Once the job completes the questionnaire awaits the analyst's review.
  const generated = await readQueue([["filters[queue]", "generation-in-progress"], ["pagination[pageSize]", "100"]]);
  assert.deepEqual(idsOf(generated), [], "COMPLETED_GENERATION_STILL_IN_PROGRESS");
  assert.deepEqual(idsOf(await readQueue(heldAttention)), [held], "GENERATED_REQUEST_NOT_BACK_WITH_THE_ANALYST");
});

test("the awaiting-requestor and released counts ignore active generation jobs", async () => {
  const harness = await harnessPromise;
  const step03 = await lifecycleId("03");
  const awaiting = await harness.countReviewQueueBucketFixture("awaiting-requestor", []);
  assert.equal(await harness.countReviewQueueBucketFixture("awaiting-requestor", [step03]), awaiting, "AWAITING_REQUESTOR_EXCLUDES_ACTIVE_JOBS");
  const awaitingPage = await readQueue([["filters[queue]", "awaiting-requestor"], ["pagination[pageSize]", "100"]]);
  assert.ok(idsOf(awaitingPage).includes(step03), "AWAITING_REQUESTOR_FIXTURE_ABSENT");
  assert.equal(awaitingPage.pagination.total, awaiting, "AWAITING_REQUESTOR_COUNT_DISAGREES");
  const released = await harness.countReviewQueueBucketFixture("released", []);
  assert.equal(await harness.countReviewQueueBucketFixture("released", [await lifecycleId("09")]), released, "RELEASED_EXCLUDES_ACTIVE_JOBS");
});

/*
 * Phase 20 (20-10; D-22, D-24): the queue filters by the request's type, division and business unit and by a system or
 * asset it names, each only narrowing the selected queue; the analyst Risk assessments list shows and filters by the
 * request's type, division and business unit.
 */
test("the queue and the analyst assessment list filter by the request's type, division, business unit, system and asset (Phase 20 D-22, D-24)", async () => {
  const harness = await harnessPromise;
  const { relations } = await harness.seedRequestWorkflowFixtures();
  const submitted = (requestNumber: string, extra: Record<string, unknown>) => harness.createAssessmentRequestFixture({
    requestNumber, title: `Scope probe ${requestNumber}`, requestStatus: "submitted", requestor: "owner", submittedDate: "2026-05-01T00:00:00.000Z", ...extra,
  } as never);
  const project = await submitted("RQB-SCOPE-P", { assessmentType: "Project", division: " Finance", businessUnit: "Payroll", informationSystems: [relations.informationSystem] });
  const bau = await submitted("RQB-SCOPE-B", { assessmentType: "BAU", division: "Operations", informationAssets: [relations.informationAsset] });
  const untyped = await submitted("RQB-SCOPE-N", {});
  const scoped = async (extra: Array<[string, string]>) => idsOf(await readQueue([["filters[requestNumber]", "RQB-SCOPE-"], ["filters[queue]", "all"], ["pagination[pageSize]", "100"], ...extra])).sort();
  assert.deepEqual(await scoped([]), [project, bau, untyped].sort(), "SCOPE_ALL");
  assert.deepEqual(await scoped([["filters[assessmentType]", "Project"]]), [project], "SCOPE_TYPE");
  assert.deepEqual(await scoped([["filters[assessmentType]", "none"]]), [untyped], "SCOPE_TYPE_NONE");
  assert.deepEqual(await scoped([["filters[division]", "finance"]]), [project], "SCOPE_DIVISION");
  assert.deepEqual(await scoped([["filters[businessUnit]", "PAYROLL"]]), [project], "SCOPE_BUSINESS_UNIT");
  assert.deepEqual(await scoped([["filters[informationSystem]", relations.informationSystem]]), [project], "SCOPE_SYSTEM");
  assert.deepEqual(await scoped([["filters[informationAsset]", relations.informationAsset]]), [bau], "SCOPE_ASSET");
  assert.deepEqual(await scoped([["filters[assessmentType]", "BAU"]]), [bau], "SCOPE_BAU");
  for (const invalid of [["filters[assessmentType]", "bau"], ["filters[division]", " "], ["filters[informationSystem]", "a b"]] as Array<[string, string]>) {
    const response = await harness.request({ path: `/api/v1/assessment_requests?${queueQuery([invalid])}`, identity: harness.identities.analyst });
    assert.equal(response.status, 400, `SCOPE_ACCEPTED_${invalid.join("=")}`);
  }

  const assessment = await harness.createAssessmentFixture({ assessmentNumber: "ASM-RQB-SCOPE-P", assessmentStatus: "draft", assessmentRequest: project });
  const list = async (query: string) => {
    const response = await harness.request({ path: `/api/v1/risk_assessments?pageSize=100&q=ASM-RQB-SCOPE&${query}`, identity: harness.identities.analyst });
    assert.equal(response.status, 200, `SCOPE_LIST_FAILED_${query}: ${await response.clone().text()}`);
    return (await response.json() as { data: Array<Record<string, unknown>> }).data;
  };
  const listed = await list("");
  assert.deepEqual(listed.map((item) => [item.documentId, item.assessmentType, item.division, item.businessUnit]), [[assessment, "Project", " Finance", "Payroll"]], "SCOPE_LIST_FIELDS");
  assert.equal((await list("assessmentType=Project")).length, 1, "SCOPE_LIST_TYPE");
  assert.equal((await list("assessmentType=BAU")).length, 0, "SCOPE_LIST_TYPE_NARROWS");
  assert.equal((await list("businessUnit=payroll")).length, 1, "SCOPE_LIST_BUSINESS_UNIT");
  // 20-review BA-04 (D-22): the list matches the stored " Finance" exactly after trim and case-fold, as the queue, the
  // register and the reports do, so a filter chosen from a suggestion finds the same requests everywhere.
  assert.equal((await list("division=finance")).length, 1, "SCOPE_LIST_DIVISION_NOT_TRIMMED");
  assert.equal((await list("division=Finance&businessUnit=PAYROLL")).length, 1, "SCOPE_LIST_BOTH_NOT_TRIMMED");
  assert.equal((await list("division=Operations")).length, 0, "SCOPE_LIST_DIVISION_NARROWS");
  const exported = await harness.request({ path: "/api/v1/risk_assessments/export?format=csv&q=ASM-RQB-SCOPE&division=finance", identity: harness.identities.analyst });
  assert.equal(exported.status, 200, "SCOPE_LIST_EXPORT_STATUS");
  assert.ok((await exported.text()).includes("ASM-RQB-SCOPE-P"), "SCOPE_LIST_EXPORT_NOT_THE_LIST");
  const refusedList = await harness.request({ path: "/api/v1/risk_assessments?assessmentType=project", identity: harness.identities.analyst });
  assert.equal(refusedList.status, 400, "SCOPE_LIST_ACCEPTED_LOWER_CASE_TYPE");
});

/*
 * Phase 20 security audit S2-U-2 (20-review BA-04): the analyst assessment list's division and business unit filter is
 * bounded by the distinct stored spellings that match, never by the number of matching requests. More matching requests
 * than SQLite binds in one statement (32,766) still list exactly the assessment whose request matches, in the list, its
 * count and its export.
 */
test("the analyst assessment list's division filter holds beyond the database's bound-parameter limit (S2-U-2)", async () => {
  const harness = await harnessPromise;
  await harness.seedRequestWorkflowFixtures();
  const BULK = 33_000;
  const spellings = ["Bulk Scope", " bulk scope", "BULK SCOPE  "];
  type Connection = ((table: string) => { insert: (rows: unknown[]) => Promise<unknown>; where: (column: string, operator: string, value: string) => { delete: () => Promise<unknown> } });
  const connection = () => harness.withBackendFixture(async (backend) => (backend as unknown as { db: { connection: Connection } }).db.connection);
  const now = new Date().toISOString();
  const knex = await connection();
  // 250 rows an insert: under SQLite's 500 terms in one compound SELECT, which knex's multi-row insert builds.
  for (let start = 0; start < BULK; start += 250) {
    const rows = [];
    for (let index = start; index < Math.min(start + 250, BULK); index += 1) {
      rows.push({ document_id: `rqbbulk${String(index).padStart(6, "0")}`, request_number: `RQB-BULK-${index}`, title: `Bulk ${index}`, request_status: "submitted", division: spellings[index % spellings.length], business_unit: "Bulk unit", created_at: now, updated_at: now, published_at: now });
    }
    try {
      await knex("csrm_assessment_requests").insert(rows);
    } catch (error) {
      throw new Error(`BULK_INSERT_FAILED_AT_${start}: ${(error as Error).message}`);
    }
  }
  try {
    const matched = await harness.createAssessmentRequestFixture({
      requestNumber: "RQB-BULK-MATCH", title: "Bulk scope match", requestStatus: "submitted", requestor: "owner", submittedDate: "2026-05-01T00:00:00.000Z",
      division: "  bULK Scope ", businessUnit: "Bulk Unit",
    } as never);
    const other = await harness.createAssessmentRequestFixture({
      requestNumber: "RQB-BULK-OTHER", title: "Bulk scope other", requestStatus: "submitted", requestor: "owner", submittedDate: "2026-05-01T00:00:00.000Z",
      division: "Bulk Scoped", businessUnit: "Bulk Unit",
    } as never);
    const assessment = await harness.createAssessmentFixture({ assessmentNumber: "ASM-RQB-BULK-1", assessmentStatus: "draft", assessmentRequest: matched });
    await harness.createAssessmentFixture({ assessmentNumber: "ASM-RQB-BULK-2", assessmentStatus: "draft", assessmentRequest: other });
    for (const query of ["division=bulk%20scope", "division=BULK%20SCOPE&businessUnit=bulk%20unit"]) {
      const response = await harness.request({ path: `/api/v1/risk_assessments?pageSize=100&q=ASM-RQB-BULK&${query}`, identity: harness.identities.analyst });
      assert.equal(response.status, 200, `BULK_LIST_FAILED_${query}: ${(await response.clone().text()).slice(0, 300)}`);
      const body = await response.json() as { data: Array<Record<string, unknown>>; meta: { pagination: { total: number } } };
      assert.deepEqual(body.data.map((item) => item.documentId), [assessment], `BULK_LIST_ROWS_${query}`);
      assert.equal(body.meta.pagination.total, 1, `BULK_LIST_TOTAL_${query}`);
      const exported = await harness.request({ path: `/api/v1/risk_assessments/export?format=csv&q=ASM-RQB-BULK&${query}`, identity: harness.identities.analyst });
      assert.equal(exported.status, 200, `BULK_EXPORT_FAILED_${query}: ${(await exported.clone().text()).slice(0, 300)}`);
      const file = await exported.text();
      assert.ok(file.includes("ASM-RQB-BULK-1") && !file.includes("ASM-RQB-BULK-2"), `BULK_EXPORT_NOT_THE_LIST_${query}`);
    }
  } finally {
    await (await connection())("csrm_assessment_requests").where("request_number", "like", "RQB-BULK-%").delete();
  }
});

/*
 * The pilot's ruling D-2 on S2-U-2 (2026-12-03): division and business unit are free text (the request's attributes are
 * plain strings, and the suggestion field keeps whatever is typed), so their stored spellings are an open set. More
 * than 200 distinct spellings of one division, varying case and padding, must still never put more than 200 of them in
 * one statement, while the list, its total, its paging, its order and its export stay exactly the oracle's.
 */
test("the analyst assessment list's division and business unit filters bind at most 200 stored spellings a statement, beyond 200 spellings (S2-U-2, ruling D-2)", async () => {
  const harness = await harnessPromise;
  await harness.seedRequestWorkflowFixtures();
  const SPELLING_BOUND = 200;
  // Case from the index's bits, padding from its remainder: distinct for every index used here.
  const variant = (base: string, index: number) => {
    let bit = 0;
    const cased = [...base].map((character) => (/[a-z]/.test(character) ? (((index >> bit++) & 1) === 1 ? character.toUpperCase() : character) : character)).join("");
    return `${" ".repeat(index % 3)}${cased}${" ".repeat(Math.floor(index / 3) % 2)}`;
  };
  const SPELLINGS = 265;
  const divisions = Array.from({ length: SPELLINGS }, (_, index) => variant("wide scope", index));
  const units = Array.from({ length: SPELLINGS }, (_, index) => variant("wide business unit", index));
  assert.equal(new Set(divisions).size, SPELLINGS, "WIDE_DIVISION_SPELLINGS_NOT_DISTINCT");
  assert.equal(new Set(units).size, SPELLINGS, "WIDE_UNIT_SPELLINGS_NOT_DISTINCT");
  type QueryEvent = { sql?: string; bindings?: readonly unknown[] };
  type Knex = ((table: string) => { insert: (rows: unknown[]) => Promise<unknown>; where: (column: string, operator: string, value: string) => { delete: () => Promise<unknown> } })
    & { on: (event: "query", listener: (event: QueryEvent) => void) => unknown; removeListener: (event: "query", listener: (event: QueryEvent) => void) => unknown };
  const knex = await harness.withBackendFixture(async (backend) => (backend as unknown as { db: { connection: Knex } }).db.connection);
  const now = new Date().toISOString();
  // Spellings 6 and up are requests without an assessment; 0 to 5 are the fixtures' own below.
  for (let start = 6; start < SPELLINGS; start += 250) {
    const rows = [];
    for (let index = start; index < Math.min(start + 250, SPELLINGS); index += 1) {
      rows.push({ document_id: `rqbwide${String(index).padStart(6, "0")}`, request_number: `RQB-WIDE-${index}`, title: `Wide ${index}`, request_status: "submitted", division: divisions[index], business_unit: units[index], created_at: now, updated_at: now, published_at: now });
    }
    await knex("csrm_assessment_requests").insert(rows);
  }
  const bound = { statements: 0, most: 0, sql: "" };
  const spellingSet = new Set([...divisions, ...units]);
  const listener = (event: QueryEvent) => {
    bound.statements += 1;
    const spellings = (event.bindings ?? []).filter((value) => typeof value === "string" && spellingSet.has(value)).length;
    if (spellings > bound.most) Object.assign(bound, { most: spellings, sql: String(event.sql ?? "").slice(0, 160) });
  };
  try {
    // The oracle, restated: each fixture's number, generated date and request's spellings (X matches no division).
    const fixtures = [
      { key: "1", date: "2026-03-02", division: divisions[0], unit: units[0] },
      { key: "2", date: "2026-03-05", division: divisions[1], unit: units[1] },
      { key: "3", date: "2026-03-01", division: divisions[2], unit: units[2] },
      { key: "4", date: "2026-03-05", division: divisions[3], unit: units[3] },
      { key: "5", date: "2026-03-04", division: divisions[4], unit: units[4] },
      { key: "6", date: "2026-03-03", division: divisions[5], unit: "Other unit" },
      { key: "X", date: "2026-03-06", division: "Wide Scoped", unit: units[5] },
    ];
    const numberOf = (key: string) => `ASM-RQB-WIDE-${key}`;
    const idOf = new Map<string, string>();
    for (const fixture of fixtures) {
      const request = await harness.createAssessmentRequestFixture({
        requestNumber: `RQB-WIDE-F${fixture.key}`, title: `Wide fixture ${fixture.key}`, requestStatus: "submitted", requestor: "owner", submittedDate: "2026-05-01T00:00:00.000Z",
        division: fixture.division, businessUnit: fixture.unit,
      } as never);
      idOf.set(fixture.key, await harness.createAssessmentFixture({ assessmentNumber: numberOf(fixture.key), assessmentStatus: "draft", assessmentRequest: request, generatedDate: `${fixture.date}T00:00:00.000Z` } as never));
    }
    const divisionKeys = ["1", "2", "3", "4", "5", "6"];
    const bothKeys = ["1", "2", "3", "4", "5"];
    const unitKeys = ["1", "2", "3", "4", "5", "X"];
    const byDefault = (keys: string[]) => keys.map((key) => fixtures.find((fixture) => fixture.key === key)!)
      .sort((a, b) => (a.date === b.date ? numberOf(a.key).localeCompare(numberOf(b.key)) : b.date.localeCompare(a.date))).map((fixture) => fixture.key);
    const byNumberDesc = (keys: string[]) => [...keys].sort((a, b) => numberOf(b).localeCompare(numberOf(a)));
    const cases: Array<{ query: string; expected: string[] }> = [
      { query: "division=wide%20scope", expected: byDefault(divisionKeys) },
      { query: "division=WIDE%20SCOPE&sort=assessmentNumber:desc", expected: byNumberDesc(divisionKeys) },
      { query: "division=Wide%20Scope&businessUnit=wide%20business%20unit", expected: byDefault(bothKeys) },
      { query: "businessUnit=WIDE%20BUSINESS%20UNIT&sort=assessmentNumber:asc", expected: [...unitKeys].sort((a, b) => numberOf(a).localeCompare(numberOf(b))) },
    ];
    assert.deepEqual(cases[0].expected, ["2", "4", "5", "6", "1", "3"], "WIDE_ORACLE_DEFAULT_ORDER");
    knex.on("query", listener);
    for (const { query, expected } of cases) {
      const served: string[] = [];
      const pageCount = Math.ceil(expected.length / 2);
      // Every page and one past the end: each with the exact total and page count.
      for (let page = 1; page <= pageCount + 1; page += 1) {
        const response = await harness.request({ path: `/api/v1/risk_assessments?pageSize=2&page=${page}&q=ASM-RQB-WIDE&${query}`, identity: harness.identities.analyst });
        assert.equal(response.status, 200, `WIDE_LIST_FAILED_${query}_${page}: ${(await response.clone().text()).slice(0, 300)}`);
        const body = await response.json() as { data: Array<Record<string, unknown>>; meta: { pagination: Pagination } };
        assert.equal(body.meta.pagination.total, expected.length, `WIDE_LIST_TOTAL_${query}_${page}`);
        assert.equal(body.meta.pagination.pageCount, pageCount, `WIDE_LIST_PAGE_COUNT_${query}_${page}`);
        assert.equal(body.data.length, page <= pageCount ? Math.min(2, expected.length - (page - 1) * 2) : 0, `WIDE_LIST_PAGE_SIZE_${query}_${page}`);
        served.push(...body.data.map((item) => String(item.documentId)));
      }
      assert.deepEqual(served, expected.map((key) => idOf.get(key)), `WIDE_LIST_ROWS_${query}`);
      const exported = await harness.request({ path: `/api/v1/risk_assessments/export?format=csv&q=ASM-RQB-WIDE&${query}`, identity: harness.identities.analyst });
      assert.equal(exported.status, 200, `WIDE_EXPORT_FAILED_${query}: ${(await exported.clone().text()).slice(0, 300)}`);
      const file = await exported.text();
      const written = fixtures.map((fixture) => fixture.key).filter((key) => file.includes(numberOf(key)))
        .sort((a, b) => file.indexOf(numberOf(a)) - file.indexOf(numberOf(b)));
      assert.deepEqual(written, expected, `WIDE_EXPORT_ROWS_${query}`);
    }
    assert.ok(bound.statements > 0, "WIDE_NO_STATEMENT_OBSERVED");
    assert.ok(bound.most <= SPELLING_BOUND, `WIDE_SPELLINGS_BOUND_EXCEEDED: ${bound.most} in ${bound.sql}`);
  } finally {
    knex.removeListener("query", listener);
    await knex("csrm_assessment_requests").where("request_number", "like", "RQB-WIDE-%").delete();
  }
});
