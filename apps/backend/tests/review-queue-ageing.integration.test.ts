import assert from "node:assert/strict";
import test, { after } from "node:test";

import { utcToday } from "../src/csrm/insights/utc-date";
import {
  createInsightRequest,
  injectedToday,
  INSIGHT_FIXTURE_UIDS,
  mountedModule,
  numericIdOf,
  writeInsightStageRows,
} from "./helpers/insight-fixtures";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 21 (21-07; D-03 items 5 and 7, D-12, D-25, D-26; 21-PLAN-CHECK rulings 12 and 13; F-B13): the review queue's
 * stage and ageBand filters, its inStage sort and each row's inStage, over 21-06's one latest-row join and band predicate.
 * The queue's total for every open stage and band, for the team and for one viewer's assignee=me, equals the queue ageing
 * figure 21-06 computes for the same numeric viewer id, so every ageing cell opens a list of exactly its count. Each test
 * owns its requests through a division of its own, read as the queue's scope filter, so no test counts another's rows.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type ReviewQueueModule = typeof import("../src/api/csrm-assessment-request/services/review-queue-repository");
type CollectionScopeModule = typeof import("../src/api/csrm-assessment-request/services/collection-scope");
type CycleTimesModule = typeof import("../src/api/csrm-analyst-insight/services/cycle-times-repository");
type Json = Record<string, unknown>;

const OPEN_STAGES = ["intake", "questionnaire", "drafting", "response", "rework", "acceptance"] as const;
const BANDS = ["0-2", "3-5", "6-10", "over-10", "not-recorded"] as const;
const DAY_MS = 86_400_000;

/** Wednesday 18 November 2026: the injected today of the repository reads. */
const clock = injectedToday("2026-11-18");

let numbering = 0;
function nextNumber(prefix: string): string {
  numbering += 1;
  return `REQ-RQA-${prefix}-${String(numbering).padStart(3, "0")}`;
}

/** One request in `division` whose latest stage row enters `stage` at `at` (after an intake row a month earlier). */
async function staged(harness: AuthorizationHttpHarness, input: {
  division: string;
  prefix: string;
  stage?: string;
  at?: Date;
  status?: string;
  assignedAnalyst?: string;
  rows?: ReadonlyArray<{ stage: string; at: Date }>;
}): Promise<string> {
  const requestId = await createInsightRequest(harness, {
    number: nextNumber(input.prefix),
    status: input.status ?? "under-review",
    division: input.division,
    submittedDate: new Date(Date.UTC(2026, 5, 1)),
    ...(input.assignedAnalyst ? { assignedAnalyst: input.assignedAnalyst } : {}),
  });
  const rows = input.rows ?? (input.stage && input.at
    ? (input.stage === "intake" ? [{ stage: "intake", at: input.at }] : [{ stage: "intake", at: new Date(input.at.getTime() - 30 * DAY_MS) }, { stage: input.stage, at: input.at }])
    : []);
  if (rows.length > 0) await writeInsightStageRows(harness, requestId, rows);
  return requestId;
}

test("for every open stage and band, the queue's total equals the queue ageing figure, for the team and for Bob's assignee=me (D-12, D-26)", async () => {
  const harness = await harnessPromise;
  const division = "RQA equal totals";
  const bob = harness.users.analyst;
  const bobId = await numericIdOf(harness, INSIGHT_FIXTURE_UIDS.user, bob);
  const prefix = "EQ";
  // Today is Wednesday 18 November 2026.
  const reworkOld = await staged(harness, { division, prefix, stage: "rework", at: clock.instant(-30, 9), assignedAnalyst: bob }); // over 10
  const reworkOlder = await staged(harness, { division, prefix, stage: "rework", at: clock.instant(-45, 9) }); // over 10
  await staged(harness, { division, prefix, stage: "rework", at: clock.instant(-1, 9) }); // 1
  await staged(harness, { division, prefix, stage: "rework", at: clock.instant(-7, 9), assignedAnalyst: bob }); // 5
  await staged(harness, { division, prefix, stage: "questionnaire", at: clock.instant(-30, 9), status: "questionnaire-in-progress" }); // over 10
  await staged(harness, { division, prefix, stage: "questionnaire", at: clock.instant(0, 8), status: "questionnaire-in-progress", assignedAnalyst: bob }); // 0
  await staged(harness, { division, prefix, stage: "intake", at: clock.instant(-14, 9), status: "submitted", assignedAnalyst: bob }); // 10
  await staged(harness, { division, prefix, status: "submitted", assignedAnalyst: bob }); // before the history
  await staged(harness, { division, prefix, status: "submitted" }); // before the history
  // Never in the queue or the ageing: a draft, a request returned to draft and a released request.
  await staged(harness, { division, prefix, status: "draft", assignedAnalyst: bob });
  await staged(harness, { division, prefix, status: "draft", rows: [{ stage: "intake", at: clock.instant(-20) }, { stage: "returned-to-draft", at: clock.instant(-12) }] });
  await staged(harness, { division, prefix, status: "approved", rows: [{ stage: "intake", at: clock.instant(-60) }, { stage: "released", at: clock.instant(-40) }] });

  const { repository, collection, ageing } = await harness.withBackendFixture(async (backend) => {
    const queue = mountedModule<ReviewQueueModule>("api/csrm-assessment-request/services/review-queue-repository.js");
    const cycleTimes = mountedModule<CycleTimesModule>("api/csrm-analyst-insight/services/cycle-times-repository.js");
    return {
      repository: queue.createReviewQueueRepository(backend, { now: () => clock.instant(0, 12) }),
      collection: mountedModule<CollectionScopeModule>("api/csrm-assessment-request/services/collection-scope.js"),
      ageing: await cycleTimes.createCycleTimesRepository(backend).queueAgeing({ today: clock.today, viewerId: bobId, scope: { division } }),
    };
  });
  const open = { bucket: "open" as const, statuses: collection.reviewQueueStatuses("open"), division };
  const cell = (table: typeof ageing.team, stage: string, band: string) => table.rows.find((row) => row.stage === stage)?.bands[band as (typeof BANDS)[number]] ?? 0;
  let compared = 0;
  for (const stage of OPEN_STAGES) {
    for (const ageBand of BANDS) {
      const team = await repository.count({ ...open, stage, ageBand }, []);
      assert.equal(team, cell(ageing.team, stage, ageBand), `TEAM_TOTAL_IS_NOT_THE_AGEING_CELL_${stage}_${ageBand}`);
      const yours = await repository.count({ ...open, stage, ageBand, assignee: "me", viewerId: bobId }, []);
      assert.equal(yours, cell(ageing.yours, stage, ageBand), `BOB'S_TOTAL_IS_NOT_THE_AGEING_CELL_${stage}_${ageBand}`);
      compared += 2;
    }
    // A stage alone is its row's total.
    assert.equal(await repository.count({ ...open, stage }, []), ageing.team.rows.find((row) => row.stage === stage)?.total ?? 0, `STAGE_TOTAL_${stage}`);
  }
  assert.equal(compared, 60, "EVERY_CELL_COMPARED");
  // Not recorded alone is every open request whose stage began before the history (21-06 executor decision 1).
  assert.equal(await repository.count({ ...open, ageBand: "not-recorded" }, []), ageing.predatingOpen, "NOT_RECORDED_IS_PREDATING_OPEN");
  assert.equal(ageing.predatingOpen, 2, "TWO_REQUESTS_BEFORE_THE_HISTORY");
  // 22-23 Task 4 (LW-06): each table serves its Not recorded count, the queue's not-recorded list for the same assignee.
  assert.equal(await repository.count({ ...open, ageBand: "not-recorded" }, []), ageing.team.notRecorded, "TEAM_NOT_RECORDED_IS_NOT_ITS_LIST");
  assert.equal(ageing.team.notRecorded, ageing.predatingOpen, "PREDATING_OPEN_IS_NOT_THE_TEAM'S_NOT_RECORDED");
  assert.equal(await repository.count({ ...open, ageBand: "not-recorded", assignee: "me", viewerId: bobId }, []), ageing.yours.notRecorded, "BOB'S_NOT_RECORDED");
  assert.equal(ageing.yours.notRecorded, 1, "BOB'S_ONE_REQUEST_BEFORE_THE_HISTORY");
  assert.equal(await repository.count(open, []), ageing.team.total, "OPEN_IS_THE_TEAM_TOTAL");
  assert.equal(ageing.team.total, 9, "DRAFTS_AND_RELEASED_NOT_COUNTED");

  // stage=rework&ageBand=over-10 lists exactly the rework requests entered more than 10 working days ago.
  const read = (sort: Array<{ field: "inStage" | "requestNumber"; direction: "asc" | "desc" }>, filters: Json = {}) => ({
    kind: "read" as const, pagination: { page: 1, pageSize: 100 }, ...open, ...filters, sort,
  });
  const overTen = await repository.selectPage(read([{ field: "inStage", direction: "desc" }], { stage: "rework", ageBand: "over-10" }), []);
  assert.deepEqual(overTen, [reworkOlder, reworkOld], "REWORK_OVER_TEN_LONGEST_FIRST");
  const hydrated = await repository.hydrate(overTen);
  assert.deepEqual(hydrated.map((document) => document.inStage), [
    { stage: "rework", enteredAt: clock.instant(-45, 9).toISOString(), workingDays: 33, calendarDays: 45 },
    { stage: "rework", enteredAt: clock.instant(-30, 9).toISOString(), workingDays: 22, calendarDays: 30 },
  ], "HYDRATED_IN_STAGE");

  // inStage:desc lists the longest first and the unrecorded last; inStage:asc the shortest first, the unrecorded still last.
  const all = await repository.hydrate(await repository.selectPage(read([{ field: "inStage", direction: "desc" }]), []));
  const days = all.map((document) => (document.inStage as { calendarDays: number } | null)?.calendarDays ?? null);
  assert.deepEqual(days, [45, 30, 30, 14, 7, 1, 0, null, null], "IN_STAGE_DESC");
  const ascending = await repository.hydrate(await repository.selectPage(read([{ field: "inStage", direction: "asc" }]), []));
  assert.deepEqual(ascending.map((document) => (document.inStage as { calendarDays: number } | null)?.calendarDays ?? null), [0, 1, 7, 14, 30, 30, 45, null, null], "IN_STAGE_ASC");
});

test("over HTTP, stage=rework&ageBand=over-10 lists exactly the old rework requests with their time in stage, sorted longest first, and drafts never appear", async () => {
  const harness = await harnessPromise;
  const division = "RQA over HTTP";
  const prefix = "HT";
  const now = Date.now();
  const today = utcToday(new Date(now));
  const longest = await staged(harness, { division, prefix, stage: "rework", at: new Date(now - 40 * DAY_MS) });
  const questionnaire = await staged(harness, { division, prefix, stage: "questionnaire", at: new Date(now - 35 * DAY_MS), status: "questionnaire-in-progress" });
  const fresh = await staged(harness, { division, prefix, stage: "rework", at: new Date(now - 60_000) });
  const unrecorded = await staged(harness, { division, prefix, status: "submitted" });
  const draft = await staged(harness, { division, prefix, status: "draft" });
  const returned = await staged(harness, { division, prefix, status: "draft", rows: [{ stage: "intake", at: new Date(now - 9 * DAY_MS) }, { stage: "returned-to-draft", at: new Date(now - 3 * DAY_MS) }] });

  const read = async (query: string, identity = harness.identities.analyst) => {
    const response = await harness.request({ path: `/api/v1/assessment_requests?filters[division]=${encodeURIComponent(division)}&${query}`, identity });
    return { status: response.status, body: await response.json() as { data: Json[]; meta: { pagination: { total: number } } } };
  };
  const filtered = await read("filters[queue]=open&filters[stage]=rework&filters[ageBand]=over-10");
  assert.equal(filtered.status, 200, JSON.stringify(filtered.body));
  assert.deepEqual(filtered.body.data.map((item) => item.documentId), [longest], "HTTP_REWORK_OVER_TEN");
  assert.equal(filtered.body.meta.pagination.total, 1, "HTTP_REWORK_OVER_TEN_TOTAL");
  const inStage = filtered.body.data[0].inStage as { stage: string; enteredAt: string; workingDays: number; calendarDays: number };
  assert.equal(inStage.stage, "rework");
  assert.equal(inStage.calendarDays, 40, `CALENDAR_DAYS_FROM_${today}`);
  assert.ok(inStage.workingDays > 10 && inStage.workingDays <= 30, `WORKING_DAYS_${inStage.workingDays}`);
  assert.equal(inStage.enteredAt, new Date(now - 40 * DAY_MS).toISOString());

  const longestFirst = await read("filters[queue]=open&sort=inStage:desc");
  assert.deepEqual(longestFirst.body.data.map((item) => item.documentId), [longest, questionnaire, fresh, unrecorded], "HTTP_IN_STAGE_DESC");
  assert.equal(longestFirst.body.data[3].inStage, null, "UNRECORDED_IS_NULL");
  const shortestFirst = await read("filters[queue]=open&sort=inStage:asc");
  assert.deepEqual(shortestFirst.body.data.map((item) => item.documentId), [fresh, questionnaire, longest, unrecorded], "HTTP_IN_STAGE_ASC");

  // Drafts, and a request returned to draft, never enter the queue or its stage filters.
  const everything = await read("filters[queue]=all");
  const listed = everything.body.data.map((item) => item.documentId);
  assert.equal(listed.includes(draft) || listed.includes(returned), false, "DRAFT_LISTED");
  for (const stage of OPEN_STAGES) {
    const byStage = await read(`filters[queue]=all&filters[stage]=${stage}`);
    const ids = byStage.body.data.map((item) => item.documentId);
    assert.equal(ids.includes(draft) || ids.includes(returned), false, `DRAFT_LISTED_IN_${stage}`);
  }

  // Maya is refused the queue as before (403). Since Phase 22 D-09 (22-16) the service identity holds no explicit grant,
  // so it is refused the queue too, the new filters included, and lists nothing.
  const maya = await read("filters[queue]=open&filters[stage]=rework", harness.identities.otherRequestor);
  assert.equal(maya.status, 403, "QUEUE_NOT_REFUSED_TO_MAYA");
  const unfiltered = await read("filters[queue]=open", harness.identities.serviceAnalystAgent);
  const service = await read("filters[queue]=open&filters[stage]=rework", harness.identities.serviceAnalystAgent);
  assert.deepEqual([unfiltered.status, service.status], [403, 403], "SERVICE_IDENTITY_QUEUE_NOT_REFUSED");
  for (const refused of [unfiltered, service]) assert.equal(refused.body.data ?? null, null, "SERVICE_IDENTITY_QUEUE_LISTED");
});

test("every malformed stage, age band, queue or sort value is refused 400 LIST_FILTER_INVALID (ruling 13)", async () => {
  const harness = await harnessPromise;
  for (const query of [
    "filters[stage]=released",
    "filters[stage]=returned-to-draft",
    "filters[stage]=Rework",
    "filters[ageBand]=11",
    "filters[ageBand]=over-10&filters[ageBand]=0-2",
    "filters[stage][0]=rework&filters[stage][1]=intake",
    "filters[stage][$eq]=rework",
    "filters[queue]=nonsense",
    "sort=title:sideways",
    "sort=inStage:sideways",
  ]) {
    const response = await harness.request({ path: `/api/v1/assessment_requests?${query}`, identity: harness.identities.analyst });
    const body = await response.json() as { error?: { details?: Json } };
    assert.deepEqual({ status: response.status, reason: body.error?.details?.reason }, { status: 400, reason: "LIST_FILTER_INVALID" }, `QUEUE_${query}`);
  }
});

/*
 * Phase 21 code review LW-05 (D-12; D-29): one queue read reads the clock once, so its total, its page and each row's
 * time in stage count to the same UTC today, even across midnight; and the queue's export hydrates its rows to the
 * pipeline's one today. The mounted repository module (the one the running controller and export call) is wrapped to
 * record the `today` each call receives.
 */
test("the queue's count, page and hydration, and the queue export's hydration, read one today (LW-05)", async () => {
  const harness = await harnessPromise;
  const division = "RQA LW-05 one today";
  await staged(harness, { division, prefix: "LW5", stage: "rework", at: new Date(Date.now() - 12 * DAY_MS) });
  const mounted = mountedModule<ReviewQueueModule>("api/csrm-assessment-request/services/review-queue-repository.js");
  const original = mounted.createReviewQueueRepository;
  const seen: Array<[string, unknown]> = [];
  const listSeen: Array<[string, unknown]> = [];
  (mounted as { createReviewQueueRepository: unknown }).createReviewQueueRepository = (strapi: unknown) => {
    const repository = original(strapi);
    return {
      ...repository,
      count: (criteria: never, activeIds: readonly string[], today?: string) => { seen.push(["count", today]); return repository.count(criteria, activeIds, today); },
      selectPage: (read: never, activeIds: readonly string[], today?: string) => { seen.push(["selectPage", today]); return repository.selectPage(read, activeIds, today); },
      hydrate: (ids: readonly string[], today?: string) => { seen.push(["hydrate", today]); return repository.hydrate(ids, today); },
    };
  };
  try {
    const response = await harness.request({ path: `/api/v1/assessment_requests?filters[division]=${encodeURIComponent(division)}&filters[queue]=open&filters[stage]=rework`, identity: harness.identities.analyst });
    assert.equal(response.status, 200, await response.text());
    listSeen.push(...seen.splice(0));
    const exported = await harness.request({ path: `/api/v1/assessment_requests/export?format=csv&filters[division]=${encodeURIComponent(division)}&filters[queue]=open`, identity: harness.identities.analyst });
    assert.equal(exported.status, 200, `LW05_EXPORT_FAILED_${exported.status}`);
  } finally {
    (mounted as { createReviewQueueRepository: unknown }).createReviewQueueRepository = original;
  }
  for (const [label, read] of [["LIST", listSeen], ["EXPORT", seen]] as const) {
    const calls = read.map(([call]) => call);
    for (const call of ["count", "selectPage", "hydrate"]) assert.ok(calls.includes(call), `LW05_${label}_NO_${call}_CALL: ${calls.join(",")}`);
    for (const [call, today] of read) assert.equal(typeof today, "string", `LW05_${label}_${call}_READ_ITS_OWN_CLOCK`);
    assert.equal(new Set(read.map(([, today]) => today)).size, 1, `LW05_${label}_MORE_THAN_ONE_TODAY: ${JSON.stringify(read)}`);
  }
});
