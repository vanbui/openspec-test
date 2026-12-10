import assert from "node:assert/strict";
import test, { after, before } from "node:test";

import { runOutcomeOf } from "../src/csrm/insights/ai-run-groups";
import {
  createInsightAiRun,
  createInsightAssessment,
  createInsightRequest,
  createInsightRisk,
  injectedToday,
  INSIGHT_FIXTURE_UIDS,
  mountedModule,
  updateInsightRisk,
} from "./helpers/insight-fixtures";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 21 (21-06; D-21 to D-23, D-25, D-26; G-3; F-I6; record 2 as amended by the pilot at G-6, P21-E1): failed AI
 * runs in today and the six days before with their recovery, AI assistance health and the runs records, read with an
 * injected today over runs written at given instants. No run row carries the instruction, the context summary, the
 * proposal or the decisions, proven by searching the serialised records for seeded content. A completed run whose every
 * proposed item the system closed reads `lapsed` through the repository, never `still-proposed`.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type AiAssistanceModule = typeof import("../src/api/csrm-analyst-insight/services/ai-assistance-repository");

/** Wednesday 18 November 2026: the failed-jobs window runs from Thursday 12 November, 00:00 UTC. */
const clock = injectedToday("2026-11-18");
const at = (iso: string): Date => new Date(iso);
const SEEDED = ["SEEDED-INSTRUCTION-21", "SEEDED-PROPOSAL-21", "SEEDED-SUMMARY-21", "SEEDED-DECISION-21"] as const;
const FINGERPRINT = `sha256:${"c".repeat(64)}`;

function module(): AiAssistanceModule {
  return mountedModule<AiAssistanceModule>("api/csrm-analyst-insight/services/ai-assistance-repository.js");
}

function repository(harness: AuthorizationHttpHarness) {
  return harness.withBackendFixture(async (backend) => module().createAiAssistanceRepository(backend));
}

/** A questionnaire proposal envelope v1 with one item, `i-1` (the shape ai-run.integration stores). */
function questionnaireProposal(textSnapshot = "Other recovery notes?") {
  return {
    schemaVersion: 1, operation: "questionnaire-proposals", outcome: "items",
    items: [{
      key: "i-1", kind: "remove",
      target: { questionDocumentId: "question-optional", questionKey: "optional", textSnapshot },
      rationale: "The instruction asks for fewer optional questions.",
      sources: [{ kind: "instruction", ref: "instruction" }],
      base: { kind: "question", fingerprint: FINGERPRINT, unanswered: true },
    }],
    adjustments: [],
  };
}

const ids: Record<string, string> = {};

before(async () => {
  const harness = await harnessPromise;
  const bob = harness.users.analyst;
  const second = harness.users.secondAnalyst;
  const request = await createInsightRequest(harness, { number: "REQ-AI-001", status: "under-review" });
  const otherRequest = await createInsightRequest(harness, { number: "REQ-AI-002", status: "under-review" });
  const draftRequest = await createInsightRequest(harness, { number: "REQ-AI-003", status: "draft" });
  const questionnaire = await harness.createFixtureDocument("api::csrm-questionnaire.csrm-questionnaire", { questionnaireNumber: "QUES-AI-001", title: "AI fixture questionnaire", assessmentRequest: request });
  const otherQuestionnaire = await harness.createFixtureDocument("api::csrm-questionnaire.csrm-questionnaire", { questionnaireNumber: "QUES-AI-002", title: "AI fixture questionnaire two", assessmentRequest: otherRequest });
  const assessment = await createInsightAssessment(harness, { requestDocumentId: request, number: "ASM-AI-001" });
  const draftAssessment = await createInsightAssessment(harness, { requestDocumentId: draftRequest, number: "ASM-AI-003" });
  const activeRisk = await createInsightRisk(harness, { assessmentDocumentId: assessment, number: "RSK-AI-1", statement: "AI fixture active risk" });
  const withdrawnRisk = await createInsightRisk(harness, { assessmentDocumentId: assessment, number: "RSK-AI-2", statement: "AI fixture withdrawn risk", withdrawnAt: at("2026-11-01T00:00:00.000Z") });
  Object.assign(ids, { request, otherRequest, draftRequest, questionnaire, otherQuestionnaire, assessment, activeRisk, withdrawnRisk });
  const run = (key: string, input: Parameters<typeof createInsightAiRun>[1]) => createInsightAiRun(harness, input).then((id) => { ids[key] = id; });

  // The failed-jobs window: 12 November 00:00 to 18 November's end.
  await run("F1", { operation: "assessment-draft", status: "failed", startedAt: at("2026-11-12T00:00:00.000Z"), requestDocumentId: request, assessmentDocumentId: assessment, jobId: "job-a", attempt: 1, failureCode: "AI_PROVIDER_FAILED", failureMessage: "The provider did not answer." });
  await run("F1-retry", { operation: "assessment-draft", status: "completed", startedAt: at("2026-11-19T01:00:00.000Z"), completedAt: at("2026-11-19T01:05:00.000Z"), requestDocumentId: request, assessmentDocumentId: assessment, jobId: "job-a", attempt: 2 });
  await run("F2", { operation: "questionnaire-generation", status: "failed", startedAt: clock.instant(0, 10), requestDocumentId: request, jobId: null, attempt: 1, initiatedBy: second });
  await run("I1", { operation: "assessment-draft", status: "interrupted", startedAt: at("2026-11-15T08:00:00.000Z"), requestDocumentId: request, jobId: "job-b", attempt: 1 });
  await run("I1-retry", { operation: "assessment-draft", status: "completed", startedAt: at("2026-11-15T09:00:00.000Z"), requestDocumentId: request, jobId: "job-b", attempt: 2 });
  await run("OUT", { operation: "assessment-draft", status: "failed", startedAt: at("2026-11-11T23:59:59.999Z"), requestDocumentId: request, jobId: "job-c", attempt: 1 });
  await run("C", { operation: "assessment-draft", status: "completed", startedAt: at("2026-11-14T08:00:00.000Z"), requestDocumentId: request, assessmentDocumentId: assessment });
  await run("RUN", { operation: "assessment-draft", status: "running", startedAt: at("2026-11-17T08:00:00.000Z"), requestDocumentId: request });
  await run("D", { operation: "questionnaire-generation", status: "failed", startedAt: at("2026-11-16T08:00:00.000Z"), requestDocumentId: draftRequest, assessmentDocumentId: draftAssessment, jobId: "job-d", attempt: 1 });
  await run("W", { operation: "residual-reassessment", status: "failed", startedAt: at("2026-11-13T08:00:00.000Z"), requestDocumentId: request, assessmentDocumentId: assessment, riskDocumentId: withdrawnRisk, jobId: "job-w", attempt: 1 });
  await run("S", {
    operation: "questionnaire-proposals", status: "failed", startedAt: at("2026-11-16T10:00:00.000Z"), requestDocumentId: request, questionnaireDocumentId: questionnaire,
    jobId: "job-s", attempt: 1, instruction: SEEDED[0], proposal: { note: SEEDED[1] }, contextSummary: { note: SEEDED[2] }, decisions: [{ note: SEEDED[3] }],
  });
  await run("K", { operation: "risk-rewrite", status: "failed", startedAt: at("2026-11-17T10:00:00.000Z"), requestDocumentId: request, assessmentDocumentId: assessment, riskDocumentId: activeRisk, jobId: "job-k", attempt: 1 });

  // September: one completed run of each proposal outcome.
  await run("O-confirmed", {
    operation: "questionnaire-proposals", status: "completed", startedAt: at("2026-09-05T08:00:00.000Z"), requestDocumentId: request, questionnaireDocumentId: questionnaire,
    proposal: questionnaireProposal(), decisions: [{ schemaVersion: 2, at: "2026-09-05T09:00:00.000Z", by: bob, item: "i-1", action: "accepted", applied: { questionDocumentId: "question-optional", questionKey: "optional", fingerprint: FINGERPRINT } }],
  });
  await run("O-edited", { operation: "assessment-draft", status: "completed", startedAt: at("2026-09-06T08:00:00.000Z"), requestDocumentId: request, assessmentDocumentId: assessment, decisions: [{ schemaVersion: 1, at: "2026-09-06T09:00:00.000Z", by: bob, target: "assessment", kind: "edited" }] });
  await run("O-dismissed", { operation: "assessment-draft", status: "completed", startedAt: at("2026-09-07T08:00:00.000Z"), requestDocumentId: request, assessmentDocumentId: assessment, decisions: [{ schemaVersion: 1, at: "2026-09-07T09:00:00.000Z", by: bob, target: "assessment", kind: "dismissed" }] });
  // P21-E1: every proposed item closed by the system (the questionnaire froze), with no later run and an unreleased target.
  await run("O-lapsed", {
    operation: "questionnaire-proposals", status: "completed", startedAt: at("2026-09-08T08:00:00.000Z"), requestDocumentId: otherRequest, questionnaireDocumentId: otherQuestionnaire,
    proposal: questionnaireProposal(), decisions: [{ schemaVersion: 2, at: "2026-09-08T09:00:00.000Z", by: bob, item: "i-1", action: "lapsed", cause: { kind: "questionnaire-frozen" } }],
  });
  await run("O-open", {
    operation: "questionnaire-proposals", status: "completed", startedAt: at("2026-09-09T08:00:00.000Z"), requestDocumentId: request, questionnaireDocumentId: questionnaire,
    instruction: SEEDED[0], proposal: questionnaireProposal(`${SEEDED[1]} recovery notes?`), decisions: [],
  });

  // The edit share's fields: on the assessment one edited and one accepted (one still proposed), on the active Risk the
  // same, and on the withdrawn Risk one edited, which is in no figure.
  const fact = (state: string, day: string) => ({ state, by: bob, at: `2026-10-${day}T00:00:00.000Z` });
  // 22-14: an AI-drafted assessment carries its generation date; the edit share samples only such assessments.
  await harness.updateFixtureDocument(INSIGHT_FIXTURE_UIDS.assessment as never, assessment, {
    generatedDate: "2026-09-30T00:00:00.000Z",
    aiProvenance: { schemaVersion: 1, runId: ids["O-edited"], proposalKey: "assessment", fields: { summary: fact("edited", "01"), overallRating: fact("accepted", "02"), overallRiskRationale: { state: "proposed" } } },
  });
  const riskProvenance = (fields: Record<string, unknown>) => ({ schemaVersion: 1, runId: ids.K, proposalKey: "risk-1", fields, uncitedClaims: [], suggestions: [], adjustments: [] });
  await updateInsightRisk(harness, activeRisk, { aiProvenance: riskProvenance({ issueStatement: fact("edited", "03"), riskStatement: fact("accepted", "04") }) });
  await updateInsightRisk(harness, withdrawnRisk, { aiProvenance: riskProvenance({ riskStatement: fact("edited", "05") }) });
});

test("the run row's columns name none of the run's content", () => {
  for (const column of module().AI_RUN_ROW_COLUMNS) {
    assert.doesNotMatch(column, /instruction|context_summary|proposal|decisions/, `A_CONTENT_COLUMN_${column}`);
  }
});

test("failed runs are the failed and interrupted runs in scope started in the window, newest first, with recovery from their job", async () => {
  const harness = await harnessPromise;
  const repo = await repository(harness);
  assert.equal(await repo.failedRunCount({ today: clock.today }), 6, "FAILED_RUN_COUNT");
  const records = await repo.aiRunRecords({ today: clock.today, period: 6 });
  assert.deepEqual(records.figure, { outcome: "failed-or-interrupted", window: "7d", count: 6, truncated: false }, "FAILED_FIGURE");
  const byId = new Map(Object.entries(ids).map(([key, id]) => [id, key]));
  assert.deepEqual(records.rows.map((row) => byId.get(row.runDocumentId)), ["F2", "K", "S", "I1", "W", "F1"], "FAILED_ROWS_NEWEST_FIRST");
  const row = (key: string) => records.rows.find((candidate) => candidate.runDocumentId === ids[key]);
  assert.equal(row("F1")?.recovery, "completed-on-retry", "THE_RETRIED_JOB_IS_NOT_RECOVERED");
  assert.equal(row("I1")?.recovery, null, "AN_INTERRUPTED_RUN_IS_RECOVERED");
  assert.equal(row("F2")?.recovery, null, "A_RUN_WITH_NO_JOB_IS_RECOVERED");
  assert.deepEqual(row("F1")?.target, { kind: "assessment", documentId: ids.assessment, number: "ASM-AI-001", title: "Insight fixture REQ-AI-001" }, "F1_TARGET");
  assert.deepEqual(row("W")?.target, { kind: "assessment", documentId: ids.assessment, number: "ASM-AI-001", title: "Insight fixture REQ-AI-001" }, "A_WITHDRAWN_RISK_IS_THE_TARGET");
  assert.deepEqual(row("K")?.target, { kind: "risk", documentId: ids.activeRisk, number: "RSK-AI-1", title: "AI fixture active risk" }, "THE_ACTIVE_RISK_IS_NOT_THE_TARGET");
  assert.equal(row("S")?.target.kind, "questionnaire", "S_TARGET");
  assert.equal(row("F2")?.target.kind, "request", "F2_TARGET");
  assert.equal(row("F2")?.startedBy?.documentId, harness.users.secondAnalyst, "STARTED_BY_IS_NOT_THE_RUN'S_INITIATOR");
  assert.equal(row("F2")?.startedBy?.displayName, "Second Analyst", "STARTED_BY_NAME");
  assert.equal(row("F1")?.startedBy?.documentId, harness.users.analyst, "F1_STARTED_BY");
  assert.deepEqual([row("F1")?.failureCode, row("F1")?.failureMessage, row("F1")?.attempt, row("F1")?.status], ["AI_PROVIDER_FAILED", "The provider did not answer.", 1, "failed"], "F1_FACTS");
  assert.equal(records.rows.some((candidate) => candidate.runDocumentId === ids.D), false, "A_DRAFT'S_RUN_IS_LISTED");
  assert.equal(records.rows.some((candidate) => candidate.runDocumentId === ids.OUT), false, "A_RUN_BEFORE_THE_WINDOW_IS_LISTED");

  const failed = await repo.aiRunRecords({ today: clock.today, period: 6, outcome: "failed" });
  assert.equal(failed.figure.count, 5, "FAILED_ONLY");
  const interrupted = await repo.aiRunRecords({ today: clock.today, period: 6, outcome: "interrupted" });
  assert.deepEqual(interrupted.rows.map((candidate) => candidate.runDocumentId), [ids.I1], "INTERRUPTED_ONLY");
  const page = await repo.aiRunRecords({ today: clock.today, period: 6, page: 2, pageSize: 5 });
  assert.deepEqual(page.rows.map((candidate) => candidate.runDocumentId), [ids.F1], "THE_SECOND_PAGE");
  const operation = await repo.aiRunRecords({ today: clock.today, period: 6, operation: "assessment-draft" });
  assert.deepEqual(operation.rows.map((candidate) => byId.get(candidate.runDocumentId)), ["I1", "F1"], "BY_OPERATION");
});

test("no run content reaches a record, the report or a proposal-outcome list", async () => {
  const harness = await harnessPromise;
  const repo = await repository(harness);
  const served = [
    JSON.stringify(await repo.aiRunRecords({ today: clock.today, period: 6 })),
    JSON.stringify(await repo.aiRunRecords({ today: clock.today, period: 6, outcome: "still-proposed", window: "period" })),
    JSON.stringify(await repo.aiAssistance({ today: clock.today, period: 6 })),
  ];
  assert.ok(served[0].includes(ids.S), "THE_SEEDED_RUN_IS_NOT_LISTED");
  assert.ok(served[1].includes(ids["O-open"]), "THE_SEEDED_PROPOSAL_RUN_IS_NOT_LISTED");
  for (const text of served) for (const seeded of SEEDED) assert.ok(!text.includes(seeded), `SEEDED_CONTENT_SERVED_${seeded}`);
});

test("AI health folds the period's runs by month, by operation and provider and by proposal outcome, each outcome equal to its list", async () => {
  const harness = await harnessPromise;
  const repo = await repository(harness);
  const health = await repo.aiAssistance({ today: clock.today, period: 6 });
  assert.equal(health.failedLastSevenDays.count, 6, "FAILED_LAST_SEVEN_DAYS");
  assert.equal(health.failedLastSevenDays.windowStart, "2026-11-12T00:00:00.000Z", "WINDOW_START");
  assert.equal(health.failedLastSevenDays.newest.length, 5, "NEWEST_FIVE");
  assert.deepEqual(health.months.map((month) => [month.monthStart, month.runs, month.failedOrInterrupted, month.failureRate]), [
    ["2026-06-01", 0, 0, null],
    ["2026-07-01", 0, 0, null],
    ["2026-08-01", 0, 0, null],
    ["2026-09-01", 5, 0, 0],
    ["2026-10-01", 0, 0, null],
    ["2026-11-01", 10, 7, 70],
  ], "HEALTH_MONTHS");
  assert.equal(health.byOperationAndProvider.reduce((sum, group) => sum + group.runs, 0), 15, "GROUP_TOTAL");
  const draftGroup = health.byOperationAndProvider.find((group) => group.operation === "assessment-draft");
  assert.deepEqual(draftGroup, { operation: "assessment-draft", providerName: "deterministic", runs: 8, completed: 4, failed: 2, interrupted: 1, failureRate: 37.5 }, "ASSESSMENT_DRAFT_GROUP");
  assert.deepEqual(health.outcomes, { confirmed: 1, edited: 1, dismissedOrRejected: 1, lapsed: 1, stillProposed: 3 }, "OUTCOMES");
  for (const [outcome, key] of [["confirmed", "confirmed"], ["edited", "edited"], ["dismissed-or-rejected", "dismissedOrRejected"], ["lapsed", "lapsed"], ["still-proposed", "stillProposed"]] as const) {
    const list = await repo.aiRunRecords({ today: clock.today, period: 6, outcome, window: "period", pageSize: 50 });
    assert.equal(list.figure.count, health.outcomes[key], `${outcome}_COUNT_IS_NOT_ITS_LIST`);
    assert.equal(list.rows.length, health.outcomes[key], `${outcome}_ROWS`);
  }
  // P21-E1: the run whose every proposed item the system closed reads lapsed through the repository. Without its item
  // keys the same run would read still-proposed, so the reader passes them.
  const lapsed = await repo.aiRunRecords({ today: clock.today, period: 6, outcome: "lapsed", window: "period" });
  assert.deepEqual(lapsed.rows.map((row) => row.runDocumentId), [ids["O-lapsed"]], "THE_SYSTEM_CLOSED_RUN_IS_NOT_LAPSED");
  const stillProposed = await repo.aiRunRecords({ today: clock.today, period: 6, outcome: "still-proposed", window: "period" });
  assert.equal(stillProposed.rows.some((row) => row.runDocumentId === ids["O-lapsed"]), false, "THE_SYSTEM_CLOSED_RUN_READS_STILL_PROPOSED");
  const closedEvents = [{ action: "lapsed", item: "i-1" }];
  assert.equal(runOutcomeOf({ status: "completed", decisions: closedEvents }, { laterCompletedForTarget: false, targetReleased: false }), "still-proposed", "THE_PURE_RULE_WITHOUT_ITEM_KEYS");
  // A month window narrows the list; the edit share reads the active records' decided fields only.
  const september = await repo.aiRunRecords({ today: clock.today, period: 6, outcome: "still-proposed", window: "2026-09" });
  assert.deepEqual(september.rows.map((row) => row.runDocumentId), [ids["O-open"]], "SEPTEMBER_STILL_PROPOSED");
  assert.deepEqual(health.editShare, { share: 50, sampleSize: 4, truncated: false }, "EDIT_SHARE");
});

/*
 * Phase 21 code review MD-05 (D-26): above the health read's cap, the month and operation-and-provider figures are still
 * the exact counts their lists total, because they are counted in SQL over bound month bounds; only the proposal
 * outcomes come from the capped read, and each still equals its list, which reads the same capped runs. The cap is
 * injected small so the read is cut over these fixtures.
 */
test("above the health read's cap, every month and every operation-and-provider figure equals its exact list (MD-05)", async () => {
  const harness = await harnessPromise;
  const capped = await harness.withBackendFixture(async (backend) => module().createAiAssistanceRepository(backend, { healthRunCap: 2 }));
  const health = await capped.aiAssistance({ today: clock.today, period: 6 });
  assert.equal(health.truncated, true, "THE_HEALTH_READ_IS_CAPPED");
  assert.deepEqual(health.months.map((month) => [month.monthStart, month.runs, month.failedOrInterrupted, month.failureRate]), [
    ["2026-06-01", 0, 0, null],
    ["2026-07-01", 0, 0, null],
    ["2026-08-01", 0, 0, null],
    ["2026-09-01", 5, 0, 0],
    ["2026-10-01", 0, 0, null],
    ["2026-11-01", 10, 7, 70],
  ], "CAPPED_HEALTH_MONTHS");
  for (const month of health.months) {
    const window = month.monthStart.slice(0, 7) as `${number}-${number}`;
    const runs = await capped.aiRunRecords({ today: clock.today, period: 6, outcome: "any", window, pageSize: 50 });
    assert.equal(runs.figure.count, month.runs, `MONTH_RUNS_${window}`);
    const failed = await capped.aiRunRecords({ today: clock.today, period: 6, outcome: "failed-or-interrupted", window, pageSize: 50 });
    assert.equal(failed.figure.count, month.failedOrInterrupted, `MONTH_FAILED_${window}`);
  }
  assert.equal(health.byOperationAndProvider.reduce((sum, group) => sum + group.runs, 0), 15, "CAPPED_GROUP_TOTAL");
  assert.deepEqual(health.byOperationAndProvider.find((group) => group.operation === "assessment-draft"), { operation: "assessment-draft", providerName: "deterministic", runs: 8, completed: 4, failed: 2, interrupted: 1, failureRate: 37.5 }, "CAPPED_ASSESSMENT_DRAFT_GROUP");
  for (const group of health.byOperationAndProvider) {
    for (const outcome of ["completed", "failed", "interrupted"] as const) {
      const list = await capped.aiRunRecords({ today: clock.today, period: 6, outcome, operation: group.operation, provider: group.providerName, window: "period", pageSize: 50 });
      assert.equal(list.figure.count, group[outcome], `GROUP_${group.operation}_${outcome}`);
    }
  }
  // The proposal outcomes read the capped runs, and each still equals its list, which reads the same runs.
  for (const [outcome, key] of [["confirmed", "confirmed"], ["edited", "edited"], ["dismissed-or-rejected", "dismissedOrRejected"], ["lapsed", "lapsed"], ["still-proposed", "stillProposed"]] as const) {
    const list = await capped.aiRunRecords({ today: clock.today, period: 6, outcome, window: "period", pageSize: 50 });
    assert.equal(list.figure.count, health.outcomes[key], `CAPPED_${outcome}`);
    assert.equal(list.figure.truncated, true, `CAPPED_${outcome}_TRUNCATED`);
  }
});

/*
 * Phase 22 (22-14; D-23; C-W5): a draft started without AI holds the manual provenance member and no generation date. The
 * edit share samples only assessments with a generation date, so a started draft takes no sample slot and adds no field.
 */
test("a draft started without AI takes no edit share sample slot and adds no field (22-14; C-W5)", async () => {
  const harness = await harnessPromise;
  const request = await createInsightRequest(harness, { number: "REQ-AI-MANUAL", status: "under-review" });
  const started = await createInsightAssessment(harness, { requestDocumentId: request, number: "ASM-AI-MANUAL", status: "draft" });
  await harness.updateFixtureDocument(INSIGHT_FIXTURE_UIDS.assessment as never, started, {
    aiProvenance: { schemaVersion: 2, start: { origin: "manual", by: harness.users.analyst, at: "2026-11-17T00:00:00.000Z", reason: "GENERATION_FAILED" } },
  });
  type Query = { findMany: (input: Record<string, unknown>) => Promise<unknown[]> };
  const assessmentReads: Record<string, unknown>[] = [];
  const health = await harness.withBackendFixture(async (backend) => {
    const strapi = backend as { db: { query: (uid: string) => Query } };
    const db = new Proxy(strapi.db, {
      get(target, key) {
        if (key !== "query") return Reflect.get(target, key);
        return (uid: string) => {
          const query = target.query(uid);
          if (uid !== INSIGHT_FIXTURE_UIDS.assessment) return query;
          return new Proxy(query, {
            get: (inner, name) => (name === "findMany"
              ? (input: Record<string, unknown>) => { assessmentReads.push(input); return inner.findMany(input); }
              : Reflect.get(inner, name)),
          });
        };
      },
    });
    const spied = new Proxy(backend as object, { get: (target, key) => (key === "db" ? db : Reflect.get(target, key)) });
    return module().createAiAssistanceRepository(spied).aiAssistance({ today: clock.today, period: 6 });
  });
  assert.deepEqual(health.editShare, { share: 50, sampleSize: 4, truncated: false }, "THE_STARTED_DRAFT_CHANGED_THE_EDIT_SHARE");
  const sample = assessmentReads.find((read) => Array.isArray(read.select) && (read.select as string[]).includes("aiProvenance"));
  assert.ok(sample, "NO_EDIT_SHARE_SAMPLE_READ");
  assert.deepEqual((sample.where as Record<string, unknown>).generatedDate, { $notNull: true }, "A_STARTED_DRAFT_TAKES_A_SAMPLE_SLOT");
});
