import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  createWithAssessmentRequestNumber,
  generateAssessmentRequestNumber,
  REQUEST_NUMBER_CREATE_ATTEMPTS,
} from "../src/api/csrm-assessment-request/services/request-number";
import {
  createWithAssessmentNumber,
  generateAssessmentNumber,
} from "../src/api/csrm-assessment/services/assessment-number";
import {
  createWithRiskNumber,
  generateRiskNumber,
} from "../src/api/csrm-risk/services/risk-number";
import {
  AssessmentWorkflowError,
  type AssessmentMutationStrapi,
  assertMutableAssessment,
  isAssessmentRating,
  isMutableAssessment,
  isReleased,
  parseWritableAssessmentFields,
  parseWritableControlImplementationFields,
  parseWritableRiskFields,
  projectReleaseReadiness,
  validateReleaseReadiness,
  validateWritableRiskFields,
} from "../src/api/csrm-assessment/services/assessment-workflow";
import * as assessmentWorkflowModule from "../src/api/csrm-assessment/services/assessment-workflow";
import type { DecisionRowFacts } from "../src/csrm/acceptance/decision-sequence";
import {
  parseAssessmentDraftProposal,
} from "../src/api/csrm-assessment/services/assessment-draft-provider";
import { buildAssessmentContext } from "../src/csrm/ai/assessment-context";
import { DEFAULT_RISK_APPETITE, highestRating } from "../src/csrm/risk-scale";
import { uatALikeRecords } from "./fixtures/uat-a-like-context";
import { deterministicAssessmentDraftProvider } from "../src/api/csrm-assessment/services/deterministic-assessment-draft-provider";
import {
  ASSESSMENT_DRAFT_JOB_MAX_TERMINAL,
  ASSESSMENT_DRAFT_JOB_TERMINAL_TTL_MS,
  AssessmentDraftJobFailure,
  AssessmentDraftRegistryError,
  createAssessmentDraftRegistry,
  safeAssessmentDraftFailure,
} from "../src/api/csrm-assessment/services/assessment-draft-registry";
import { buildAssessmentCollectionQuery } from "../src/api/csrm-assessment/services/assessment-scope";
import { withRequestLock } from "../src/api/csrm-assessment-request/services/request-lock";
import { parseMyRiskAssessmentFilters } from "../src/api/csrm-assessment/services/assessment-participation-repository";

const CROCKFORD_PATTERN = "[0123456789ABCDEFGHJKMNPQRSTVWXYZ]{6}";

test("assessment collection queries compose scope before matching count and page data", () => {
  const analyst = { csrmAuthorization: { assessmentRequestActor: "analyst" as const } };
  const built = buildAssessmentCollectionQuery({ q: "vendor", status: "in-review", sort: "approvalDate:desc", page: 2, pageSize: 25 }, analyst);
  assert.deepEqual(built.pagination, { page: 2, pageSize: 25 });
  assert.deepEqual(built.dataQuery.filters, built.countQuery.filters);
  assert.equal(built.dataQuery.start, 25);
  for (const invalid of [
    { status: "submitted" }, { q: "x".repeat(201) }, { sort: "summary:asc" },
    { page: 0 }, { pageSize: 101 }, { extra: "query" }, { sort: ["approvalDate:asc"] },
  ]) assert.throws(() => buildAssessmentCollectionQuery(invalid, analyst));

  // An empty search box is the absence of a search, not a malformed query: the
  // collection screens submit `q=` before the user has typed anything.
  for (const blank of [{ q: "" }, { q: "   " }]) {
    const unfiltered = buildAssessmentCollectionQuery(blank, analyst);
    assert.doesNotMatch(JSON.stringify(unfiltered.countQuery.filters), /containsi/);
  }

  // Phase 17 (17-08, D-28): My risk assessments reads its own participation repository, so this query is the analyst
  // list's alone, and an owner scope never reaches it.
  const owner = { csrmAuthorization: { assessmentRequestActor: "requestor" as const, assessmentOwnerCollectionScope: "own" as const, assessmentOwnerDocumentId: "owner-1" } };
  assert.throws(() => buildAssessmentCollectionQuery({}, owner));
});

/*
 * GAP-1 (06.9-04): the assessment status filter accepts the complete datamodel
 * vocabulary. Every status, closed included, is inside the analyst assessment
 * scope. For My risk assessments (Phase 17 D-28) this only asserts that its
 * filter parser accepts each status and returns it as given; that the status
 * narrows the participant scope and never widens it is proven mounted, in
 * assessment-workflow.integration.test.ts (a closed status lists nothing for Jane).
 */
test("assessment collection status filters accept every assessment status without widening either scope", () => {
  const assessmentStatuses = (JSON.parse(readFileSync(
    path.resolve(__dirname, "..", "..", "..", "src", "api", "csrm-assessment", "content-types", "csrm-assessment", "schema.json"),
    "utf8",
  )) as { attributes: { assessmentStatus: { enum: string[] } } }).attributes.assessmentStatus.enum;
  assert.deepEqual(assessmentStatuses, ["draft", "in-review", "approved", "closed"], "ASSESSMENT_STATUS_VOCABULARY_CHANGED");

  const analyst = { csrmAuthorization: { assessmentRequestActor: "analyst" as const } };
  for (const status of assessmentStatuses) {
    const analystQuery = buildAssessmentCollectionQuery({ status }, analyst);
    assert.deepEqual(analystQuery.countQuery.filters, status === "approved" ? {
      $and: [
        { assessmentStatus: { $eq: status } },
        { approvalDate: { $notNull: true }, approvedBy: { documentId: { $notNull: true } } },
      ],
    } : { assessmentStatus: { $eq: status } }, `ANALYST_STATUS_FILTER_${status}`);
    assert.deepEqual(analystQuery.dataQuery.filters, analystQuery.countQuery.filters, `ANALYST_STATUS_PAGE_FILTER_${status}`);
    // Phase 17 (17-08, D-28): My risk assessments parses the same status inside its participant scope.
    assert.equal(parseMyRiskAssessmentFilters({ status }, { paged: true }).filters.status, status, `MY_STATUS_FILTER_${status}`);
  }

  for (const status of ["Closed", "", "submitted", ["closed"], ["closed", "approved"], { $eq: "closed" }]) {
    assert.throws(() => buildAssessmentCollectionQuery({ status }, analyst), `MALFORMED_ASSESSMENT_STATUS_ACCEPTED_${JSON.stringify(status)}`);
  }
});

test("the analyst Released filter selects the complete release population while unfiltered review retains partial records", () => {
  const analyst = { csrmAuthorization: { assessmentRequestActor: "analyst" as const } };
  const released = buildAssessmentCollectionQuery({
    status: "approved", approvedFrom: "2026-09-01", approvedTo: "2026-09-30",
  }, analyst);
  assert.deepEqual(released.countQuery.filters, {
    $and: [
      { assessmentStatus: { $eq: "approved" } },
      { approvalDate: { $gte: "2026-09-01T00:00:00.000Z" } },
      { approvalDate: { $lt: "2026-10-01T00:00:00.000Z" } },
      { approvalDate: { $notNull: true }, approvedBy: { documentId: { $notNull: true } } },
    ],
  });
  assert.deepEqual(released.dataQuery.filters, released.countQuery.filters);
  assert.deepEqual(buildAssessmentCollectionQuery({}, analyst).countQuery.filters, { $and: [] });
});

const draftInput = () => {
  const records = uatALikeRecords();
  records.answers?.push({
    questionKey: "recovery-tested", sectionTitle: "Resilience", questionText: "Has recovery been tested?",
    helpText: "", answerType: "Single select", value: "no", answerLabel: "No",
  });
  return { records, context: buildAssessmentContext(records, { operation: "assessment-draft" }) };
};

test("deterministic draft uses selected systems and assets, repeated types, and an untyped risk", async () => {
  const input = draftInput();
  const first = await deterministicAssessmentDraftProvider.generate(input);
  const second = await deterministicAssessmentDraftProvider.generate(input);
  assert.deepEqual(first, second);
  assert.deepEqual(first.risks.map((risk) => risk.riskTypeName), [
    "Internet Exposure", "Personal Information Handling", "Personal Information Handling", "Third-Party Dependency", null,
  ]);
  assert.equal(first.risks[0].informationSystem, "system-hr");
  assert.equal(first.risks[1].informationAsset, "asset-pay");
  assert.equal(first.risks[1].dataClassification, "Restricted");
  assert.equal(first.risks[3].treatmentAction, "Accept");
  assert.deepEqual(first.risks[3].suggestedControls, []);
  assert.deepEqual(first.risks[4].sources.potentialImpact, []);
  assert.deepEqual(first.risks[4].uncitedClaims, ["Recovery time objectives for the service are not documented."]);
  assert.ok(first.risks.every((risk) => risk.suggestedControls.length <= 5
    && risk.suggestedControls.every((suggestion) => suggestion.controlNumber in input.context.allowed.controlCandidates)));
  assert.deepEqual(parseAssessmentDraftProposal(first, input.context.allowed), first);
});

/*
 * Verifier W-1 (success criterion 1, D-13): each deterministic Risk links the selected record it concerns, chosen from the
 * request's own selection in the context's order (by name), never in the order the records arrive. The service's system
 * is the internet-facing one, else the first selected; the third-party Risk links the first selected system a provider
 * runs (SaaS or Cloud); a personal-information Risk links the asset holding personal data, else the service's system.
 */
test("the deterministic draft links each risk to the selected system or asset it concerns", async () => {
  const linksOf = (proposal: Awaited<ReturnType<typeof deterministicAssessmentDraftProvider.generate>>) =>
    proposal.risks.map((risk) => [risk.riskTypeName ?? "(no type)", risk.riskSubCategory, risk.informationSystem, risk.informationAsset]);
  assert.deepEqual(linksOf(await deterministicAssessmentDraftProvider.generate(draftInput())), [
    ["Internet Exposure", "Internet exposure", "system-hr", null],
    ["Personal Information Handling", "Personal information handling", null, "asset-pay"],
    ["Personal Information Handling", "Regulatory compliance", null, "asset-pay"],
    ["Third-Party Dependency", "Supplier dependency", "system-hr", null],
    ["(no type)", "Recovery", "system-hr", null],
  ], "UAT_A_LIKE_RISK_LINKS");

  /* Nothing internet-facing, a provider runs the identity provider, no asset holds personal data, and the records reversed. */
  const records = draftInput().records;
  records.systems = [...records.systems].reverse().map((system) => ({ ...system, internetFacing: false, deploymentModel: system.documentId === "system-id" ? "SaaS" : "On-prem" }));
  records.assets = records.assets.map((asset) => ({ ...asset, containsPersonalData: false }));
  records.answers?.push({ questionKey: "handles-personal-data", sectionTitle: "Privacy", questionText: "Does the service handle personal information?", helpText: "", answerType: "Single select", value: "yes", answerLabel: "Yes" });
  const context = buildAssessmentContext(records, { operation: "assessment-draft" });
  assert.deepEqual(Object.values(context.allowed.systems), ["system-finance", "system-hr", "system-id"], "THE_CONTEXT_ORDERS_SYSTEMS_BY_NAME");
  assert.deepEqual(linksOf(await deterministicAssessmentDraftProvider.generate({ records, context })), [
    ["Personal Information Handling", "Personal information handling", "system-finance", null],
    ["Personal Information Handling", "Regulatory compliance", "system-finance", null],
    ["Third-Party Dependency", "Supplier dependency", "system-id", null],
    ["(no type)", "Recovery", "system-finance", null],
  ], "FALLBACK_RISK_LINKS");
});

/*
 * Walk D12: a Requestor reads the deterministic draft's statements once it is released (in development and in demos),
 * so they read as an assessment's own, with no back-end term.
 */
test("the deterministic draft's summary and statements read as an assessment's, with no back-end term", async () => {
  const input = draftInput();
  const proposal = await deterministicAssessmentDraftProvider.generate(input);
  assert.equal(proposal.summary, "This assessment identifies 5 risks from the request, its questionnaire answers and its selected systems and information assets.");
  for (const text of [proposal.summary, proposal.overallRiskRationale, proposal.recommendationsSummary]) assert.doesNotMatch(text, /deterministic|assistance|proposal|mapping/i, text);
  const none = { ...input.records, systems: [], assets: [], answers: [], request: { ...input.records.request, thirdPartyInvolvement: false, regulatoryRequirements: "" } };
  const empty = await deterministicAssessmentDraftProvider.generate({ records: none, context: buildAssessmentContext(none, { operation: "assessment-draft" }) });
  assert.equal(empty.risks.length, 0);
  assert.equal(empty.summary, "This assessment identifies no risks from the request, its questionnaire answers or its selected systems and information assets.");
  for (const text of [empty.summary, empty.overallRiskRationale, empty.recommendationsSummary]) assert.doesNotMatch(text, /deterministic|assistance|proposal|mapping/i, text);
});

test("closed parser refuses mismatched ratings, invalid relations and citations, and disallowed Accept", async () => {
  const input = draftInput();
  const proposal = await deterministicAssessmentDraftProvider.generate(input);
  const changed = (index: number, values: Record<string, unknown>) => ({
    ...proposal, risks: proposal.risks.map((risk, riskIndex) => riskIndex === index ? { ...risk, ...values } : risk),
  });
  assert.throws(() => parseAssessmentDraftProposal(changed(0, { inherentRating: "Low" }), input.context.allowed));
  assert.throws(() => parseAssessmentDraftProposal(changed(0, { informationSystem: "other-request-system" }), input.context.allowed));
  assert.throws(() => parseAssessmentDraftProposal(changed(0, { sources: { ...proposal.risks[0].sources, issueStatement: ["unknown"] } }), input.context.allowed));
  assert.throws(() => parseAssessmentDraftProposal(changed(0, { suggestedControls: [{ controlNumber: "unknown", control: "unknown", rationale: "Reason" }] }), input.context.allowed));
  assert.throws(() => parseAssessmentDraftProposal(changed(0, { treatmentAction: "Accept" }), input.context.allowed));
  assert.throws(() => parseAssessmentDraftProposal(changed(3, { suggestedControls: [proposal.risks[0].suggestedControls[0]] }), input.context.allowed));
  assert.throws(() => parseAssessmentDraftProposal({ ...proposal, risks: [...proposal.risks].reverse() }, input.context.allowed));
  assert.throws(() => parseAssessmentDraftProposal({ ...proposal, assessmentStatus: "released" }, input.context.allowed));
});
/*
 * WR-203 (D-11, 06.7 D-07): the closed parser is the unconditional gate for every provider, so it refuses an Accept on a
 * High or Critical residual rating by itself, on a risk with no suggested control, while the same risk as Treat parses.
 */
test("the closed parser refuses a High or Critical residual Accept on a risk with no suggestions", async () => {
  const input = draftInput();
  const proposal = await deterministicAssessmentDraftProvider.generate(input);
  const index = proposal.risks.findIndex((risk) => risk.treatmentAction === "Accept");
  assert.ok(index >= 0 && proposal.risks[index].suggestedControls.length === 0 && proposal.risks[index].residualRating === "Moderate", "the fixture's Accept is Moderate with no suggestion");
  const changed = (values: Record<string, unknown>) => {
    const risks = proposal.risks.map((risk, riskIndex) => riskIndex === index ? { ...risk, ...values } as typeof risk : risk);
    return { ...proposal, risks, overallRating: highestRating(risks.map((risk) => risk.residualRating)) ?? "Low" };
  };
  assert.deepEqual(parseAssessmentDraftProposal(changed({}), input.context.allowed).risks[index].treatmentAction, "Accept");
  for (const residual of [{ residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" }, { residualLikelihood: "Almost certain", highestResidualConsequence: "Severe", residualRating: "Critical" }]) {
    assert.throws(() => parseAssessmentDraftProposal(changed(residual), input.context.allowed), /invalid/, `ACCEPT_ON_${residual.residualRating.toUpperCase()}_PARSED`);
    assert.equal(parseAssessmentDraftProposal(changed({ ...residual, treatmentAction: "Treat" }), input.context.allowed).risks[index].residualRating, residual.residualRating);
  }
});

const analyst = { documentId: "analyst-1", canReadAllDraftJobs: false };
const otherAnalyst = { documentId: "analyst-2", canReadAllDraftJobs: false };
const scopedAnalyst = { documentId: "analyst-2", canReadAllDraftJobs: true };
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

test("draft registry progresses queued to running to completed and is single-flight", async () => {
  let complete: ((value: { assessmentId: string }) => void) | undefined;
  let executions = 0;
  const registry = createAssessmentDraftRegistry({
    createJobId: () => "opaque-job-1",
    execute: async () => {
      executions += 1;
      return new Promise<{ assessmentId: string }>((resolve) => { complete = resolve; });
    },
  });
  const queued = registry.enqueue({ questionnaireId: "questionnaire-1", initiatingAnalystDocumentId: analyst.documentId, providerName: "provider", providerVersion: "1" });
  assert.equal(queued.status, "queued");
  assert.equal(queued.attempt, 1);
  assert.deepEqual(registry.enqueue({ questionnaireId: "questionnaire-1", initiatingAnalystDocumentId: analyst.documentId, providerName: "provider", providerVersion: "1" }), queued);
  const shared = registry.enqueue({ questionnaireId: "questionnaire-1", initiatingAnalystDocumentId: otherAnalyst.documentId, providerName: "provider", providerVersion: "1" });
  assert.equal(shared.jobId, queued.jobId);
  assert.equal(shared.initiatingAnalystDocumentId, analyst.documentId);
  await tick();
  assert.equal(registry.get("opaque-job-1", analyst).status, "running");
  assert.equal(executions, 1);
  complete?.({ assessmentId: "assessment-1" });
  await tick();
  const completed = registry.get("opaque-job-1", analyst);
  assert.equal(completed.status, "completed");
  assert.equal(completed.assessmentId, "assessment-1");
  assert.deepEqual(registry.enqueue({ questionnaireId: "questionnaire-1", initiatingAnalystDocumentId: analyst.documentId, providerName: "provider", providerVersion: "1" }), completed);
  assert.equal(executions, 1);
});

test("draft registry exposes only safe actor-scoped records and retries failed jobs once per event", async () => {
  let executions = 0;
  const registry = createAssessmentDraftRegistry({
    createJobId: () => "opaque-job-2",
    execute: async ({ attempt }) => {
      executions += 1;
      if (attempt === 1) throw new AssessmentDraftJobFailure("PROVIDER_UNAVAILABLE", "Draft assistance is temporarily unavailable.");
      return { assessmentId: "assessment-2" };
    },
  });
  const queued = registry.enqueue({
    questionnaireId: "questionnaire-2",
    initiatingAnalystDocumentId: analyst.documentId,
    providerName: "provider",
    providerVersion: "1",
  });
  assert.equal("answers" in queued, false);
  await tick();
  const failed = registry.get("opaque-job-2", analyst);
  assert.equal(failed.status, "failed");
  assert.deepEqual(failed.failure, { code: "PROVIDER_UNAVAILABLE", message: "Draft assistance is temporarily unavailable." });
  assert.equal(JSON.stringify(failed).includes("questionnaire answer"), false);
  assert.throws(() => registry.get("opaque-job-2", otherAnalyst), (error) => error instanceof AssessmentDraftRegistryError && error.status === 403);
  assert.equal(registry.get("opaque-job-2", scopedAnalyst).status, "failed");
  const retried = registry.retry("opaque-job-2", analyst);
  assert.equal(retried.status, "queued");
  assert.equal(retried.attempt, 2);
  assert.throws(() => registry.retry("opaque-job-2", analyst), /failed jobs/i);
  await tick();
  assert.equal(registry.get("opaque-job-2", analyst).status, "completed");
  assert.equal(executions, 2);
  assert.throws(() => registry.retry("opaque-job-2", analyst), /failed jobs/i);
});

/* D-18, G-3 (13-RESEARCH Pitfall 6): Bob starts a draft, it fails, the second analyst retries it, and the execution receives the second analyst. */
test("a retried assessment draft job is the retrying analyst's attempt", async () => {
  const executions: string[] = [];
  const registry = createAssessmentDraftRegistry({
    createJobId: () => "draft-retried",
    execute: async (job) => {
      executions.push(job.initiatingAnalystDocumentId);
      if (job.attempt === 1) throw new Error("provider failed");
      return { assessmentId: "assessment-retried" };
    },
  });
  registry.enqueue({ questionnaireId: "questionnaire-1", initiatingAnalystDocumentId: "bob", providerName: "provider", providerVersion: "1" });
  await tick();
  const second = { documentId: "second-analyst", canReadAllDraftJobs: true };
  assert.equal(registry.get("draft-retried", second).status, "failed", "BOB_DRAFT_JOB_DID_NOT_FAIL");
  const retried = registry.retry("draft-retried", second);
  assert.equal(retried.initiatingAnalystDocumentId, "second-analyst", "DRAFT_RETRY_NOT_CREDITED_TO_THE_RETRIER");
  await tick();
  assert.deepEqual(executions, ["bob", "second-analyst"], "DRAFT_RETRY_EXECUTED_AS_THE_ORIGINAL_INITIATOR");
});

test("draft registry masks unexpected failures and expires terminal jobs after one hour", async () => {
  let now = new Date("2026-08-30T00:00:00.000Z");
  const registry = createAssessmentDraftRegistry({
    now: () => now,
    createJobId: () => "opaque-job-3",
    execute: async () => { throw new Error("questionnaire secret and provider diagnostic"); },
  });
  registry.enqueue({ questionnaireId: "questionnaire-3", initiatingAnalystDocumentId: analyst.documentId, providerName: "provider", providerVersion: "1" });
  await tick();
  const failed = registry.get("opaque-job-3", analyst);
  assert.deepEqual(failed.failure, { code: "DRAFT_GENERATION_FAILED", message: "Assessment draft generation failed safely." });
  assert.equal(JSON.stringify(failed).includes("secret"), false);
  now = new Date(now.getTime() + ASSESSMENT_DRAFT_JOB_TERMINAL_TTL_MS + 1);
  registry.cleanup();
  assert.throws(() => registry.get("opaque-job-3", analyst), /not found/i);
  assert.equal(ASSESSMENT_DRAFT_JOB_TERMINAL_TTL_MS, 60 * 60 * 1_000);
  assert.equal(ASSESSMENT_DRAFT_JOB_MAX_TERMINAL, 500);
});

/* IN-102: one mapping gives the job and its run the same safe code and message, and only what the run record accepts. */
test("a draft failure maps to one safe code and message for the job and its run", () => {
  assert.deepEqual(safeAssessmentDraftFailure(new AssessmentDraftJobFailure("PROVIDER_TIMEOUT", "Provider request timed out.")),
    { code: "PROVIDER_TIMEOUT", message: "Provider request timed out." });
  for (const error of [
    new Error("questionnaire secret and provider diagnostic"),
    new AssessmentDraftJobFailure("provider_timeout", "Provider request timed out."),
    new AssessmentDraftJobFailure("PROVIDER_TIMEOUT", "   "),
    new AssessmentDraftJobFailure("PROVIDER_TIMEOUT", "Provider request\ntimed out."),
    new AssessmentDraftJobFailure("PROVIDER_TIMEOUT", "Provider <b>timed out</b>."),
    new AssessmentDraftJobFailure("PROVIDER_TIMEOUT", "x".repeat(256)),
  ]) {
    assert.deepEqual(safeAssessmentDraftFailure(error), { code: "DRAFT_GENERATION_FAILED", message: "Assessment draft generation failed safely." }, error.message.slice(0, 40));
  }
});

test("draft registry evicts terminal jobs by LRU while retaining active jobs", async () => {
  let sequence = 0;
  let holdActive: ((value: { assessmentId: string }) => void) | undefined;
  const registry = createAssessmentDraftRegistry({
    maxTerminal: 2,
    createJobId: () => `opaque-job-${++sequence + 10}`,
    execute: async ({ questionnaireId }) => questionnaireId === "active"
      ? new Promise<{ assessmentId: string }>((resolve) => { holdActive = resolve; })
      : { assessmentId: `assessment-${questionnaireId}` },
  });
  const active = registry.enqueue({ questionnaireId: "active", initiatingAnalystDocumentId: analyst.documentId, providerName: "provider", providerVersion: "1" });
  const first = registry.enqueue({ questionnaireId: "first", initiatingAnalystDocumentId: analyst.documentId, providerName: "provider", providerVersion: "1" });
  const second = registry.enqueue({ questionnaireId: "second", initiatingAnalystDocumentId: analyst.documentId, providerName: "provider", providerVersion: "1" });
  await tick();
  registry.get(first.jobId, analyst);
  const third = registry.enqueue({ questionnaireId: "third", initiatingAnalystDocumentId: analyst.documentId, providerName: "provider", providerVersion: "1" });
  await tick();
  registry.cleanup();
  assert.equal(registry.get(active.jobId, analyst).status, "running");
  assert.equal(registry.get(first.jobId, analyst).status, "completed");
  assert.throws(() => registry.get(second.jobId, analyst), /not found/i);
  assert.equal(registry.get(third.jobId, analyst).status, "completed");
  holdActive?.({ assessmentId: "assessment-active" });
  await tick();
});

test("domain numbers use the UTC year, fixed prefixes, and Crockford alphabet", () => {
  const now = new Date("2025-12-31T23:30:00-02:00");

  assert.match(generateAssessmentRequestNumber(now), new RegExp(`^RAR-2026-${CROCKFORD_PATTERN}$`));
  assert.match(generateAssessmentNumber(now), new RegExp(`^ASM-2026-${CROCKFORD_PATTERN}$`));
  assert.match(generateRiskNumber(now), new RegExp(`^RSK-2026-${CROCKFORD_PATTERN}$`));
});

test("domain number allocation retries recognized field-specific unique conflicts only", async () => {
  for (const [allocate, value, field] of [
    [createWithAssessmentRequestNumber, "RAR-2026-X7K4Q2", "requestNumber"],
    [createWithAssessmentNumber, "ASM-2026-X7K4Q2", "assessmentNumber"],
    [createWithRiskNumber, "RSK-2026-X7K4Q2", "riskNumber"],
  ] as const) {
    let attempts = 0;
    const result = await allocate(async () => {
      attempts += 1;
      if (attempts < 3) {
        throw Object.assign(new Error(`${field} unique constraint`), { code: "SQLITE_CONSTRAINT_UNIQUE" });
      }
      return value;
    }, () => value);

    assert.equal(result, value);
    assert.equal(attempts, 3);

    let wrongFieldAttempts = 0;
    await assert.rejects(allocate(async () => {
      wrongFieldAttempts += 1;
      throw Object.assign(new Error(`differentField unique constraint`), { code: "SQLITE_CONSTRAINT_UNIQUE" });
    }, () => value), /differentField/);
    assert.equal(wrongFieldAttempts, 1);

    let ordinaryAttempts = 0;
    await assert.rejects(allocate(async () => {
      ordinaryAttempts += 1;
      throw new Error("database unavailable");
    }, () => value), /database unavailable/);
    assert.equal(ordinaryAttempts, 1);
  }
});

test("domain number allocation stops after the shared five-attempt limit", async () => {
  for (const [allocate, value, field] of [
    [createWithAssessmentRequestNumber, "RAR-2026-X7K4Q2", "requestNumber"],
    [createWithAssessmentNumber, "ASM-2026-X7K4Q2", "assessmentNumber"],
    [createWithRiskNumber, "RSK-2026-X7K4Q2", "riskNumber"],
  ] as const) {
    let attempts = 0;
    await assert.rejects(allocate(async () => {
      attempts += 1;
      throw Object.assign(new Error(`${field} unique constraint`), { code: "SQLITE_CONSTRAINT_UNIQUE" });
    }, () => value));
    assert.equal(attempts, REQUEST_NUMBER_CREATE_ATTEMPTS);
  }
});

const releaseDate = "2026-08-30T00:00:00.000Z";

test("release requires the complete three-part fact and every partial combination fails closed", () => {
  for (let mask = 0; mask < 8; mask += 1) {
    const assessment = {
      assessmentStatus: mask & 1 ? "approved" : "in-review",
      approvedBy: mask & 2 ? { documentId: "analyst-1" } : null,
      approvalDate: mask & 4 ? releaseDate : null,
    };
    assert.equal(isReleased(assessment), mask === 7, `release mask ${mask}`);
    if (mask === 0) assert.doesNotThrow(() => assertMutableAssessment(assessment));
    else assert.throws(() => assertMutableAssessment(assessment), (error: unknown) =>
      error instanceof AssessmentWorkflowError && error.status === 409 && error.reason === "ASSESSMENT_NOT_MUTABLE", `release mask ${mask}`);
  }

  assert.doesNotThrow(() => assertMutableAssessment({ assessmentStatus: "draft", approvedBy: null, approvalDate: null }));
  assert.doesNotThrow(() => assertMutableAssessment({ assessmentStatus: "in-review", approvedBy: null, approvalDate: null }));
  assert.throws(() => assertMutableAssessment({ assessmentStatus: "closed", approvedBy: null, approvalDate: null }), /not mutable/i);
  assert.equal(isReleased({ assessmentStatus: "approved", approvedBy: "analyst-1", approvalDate: "not-a-date" }), false);
});

/*
 * Phase 17.1 (D-04, D-06, D-08; docs/contract-gaps/phase-17.1-review-and-peer-approval.md "The Replaced Edit
 * Transition"): an accepted edit never stamps a reviewer and never returns an assessment to draft. It withdraws a
 * recorded review that is not yet withdrawn, naming the edit, and later edits record nothing more. The transition reads
 * the module namespace so this file compiles before the new signature exists (the RED step fails on assertions).
 */
type ReplacedTransition = (
  current: { assessmentStatus?: unknown; requestStatus?: unknown; reviewedAt?: unknown; reviewWithdrawnAt?: unknown },
  edit: { descriptor: unknown; by: string; at: string },
) => Record<string, unknown>;

function replacedTransition(): ReplacedTransition {
  return (assessmentWorkflowModule as unknown as { transitionForAcceptedEdit: ReplacedTransition }).transitionForAcceptedEdit;
}

const EDIT_AT = "2026-11-08T10:00:00.000Z";
const FIELDS_EDIT = { target: "assessment", kind: "fields" } as const;

test("an accepted edit moves draft to in-review, keeps in-review, never stamps a reviewer and refuses any other pair with ASSESSMENT_CHANGED (D-04, D-06)", () => {
  const transition = replacedTransition();
  const edit = { descriptor: FIELDS_EDIT, by: "analyst-2", at: EDIT_AT };
  const accepted: Array<[string, Record<string, unknown>, Record<string, unknown>]> = [
    ["DRAFTED", { assessmentStatus: "draft", requestStatus: "risk-assessment-drafted", reviewedAt: null, reviewWithdrawnAt: null },
      { assessmentStatus: "in-review", requestStatus: "under-review", withdrawReview: null }],
    // The legacy 06.8 D-13 regressed row (draft on an under-review request) moves to in-review, its request unchanged.
    ["LEGACY_REGRESSED", { assessmentStatus: "draft", requestStatus: "under-review", reviewedAt: null, reviewWithdrawnAt: null },
      { assessmentStatus: "in-review", requestStatus: "under-review", withdrawReview: null }],
    // Pitfall 1: an in-review edit with no reviewer of record stays in review; it is never a 409.
    ["IN_REVIEW", { assessmentStatus: "in-review", requestStatus: "under-review", reviewedAt: null, reviewWithdrawnAt: null },
      { assessmentStatus: "in-review", requestStatus: "under-review", withdrawReview: null }],
  ];
  for (const [label, current, expected] of accepted) {
    const result = transition(current, edit);
    assert.deepEqual(result, expected, `TRANSITION_${label}`);
    assert.equal(Object.prototype.hasOwnProperty.call(result, "reviewedBy"), false, `TRANSITION_${label}_STAMPS_A_REVIEWER`);
  }
  const changed = (error: unknown) => error instanceof AssessmentWorkflowError && error.status === 409 && error.reason === "ASSESSMENT_CHANGED";
  for (const current of [
    { assessmentStatus: "approved", requestStatus: "approved" },
    { assessmentStatus: "in-review", requestStatus: "risk-assessment-drafted" },
    { assessmentStatus: "closed", requestStatus: "under-review" },
    { assessmentStatus: "draft", requestStatus: "approved" },
  ]) {
    assert.throws(() => transition({ ...current, reviewedAt: null, reviewWithdrawnAt: null }, edit), changed, `${current.assessmentStatus}_ON_${current.requestStatus}`);
  }
  // No route reaches it (the wrapper refuses an empty actor first with a 400), but the transition names its reason too.
  const unavailable = (error: unknown) => error instanceof AssessmentWorkflowError && error.status === 409 && error.reason === "ASSESSMENT_RECORD_UNAVAILABLE";
  assert.throws(() => transition({ assessmentStatus: "in-review", requestStatus: "under-review", reviewedAt: null, reviewWithdrawnAt: null }, { ...edit, by: "" }), unavailable, "EMPTY_EDITOR");
});

test("the first accepted edit after a recorded review withdraws it with the edit's descriptor, and an already withdrawn review records nothing more (D-06, D-08)", () => {
  const transition = replacedTransition();
  const riskEdit = { target: "risk", riskId: "risk-1", riskNumber: "RSK-2026-ABCDEF", kind: "control-added" } as const;
  for (const [label, descriptor] of [["ASSESSMENT", FIELDS_EDIT], ["RISK", riskEdit]] as const) {
    for (const status of [
      { assessmentStatus: "draft", requestStatus: "risk-assessment-drafted" },
      { assessmentStatus: "draft", requestStatus: "under-review" },
      { assessmentStatus: "in-review", requestStatus: "under-review" },
    ]) {
      const reviewed = { ...status, reviewedAt: "2026-11-07T09:00:00.000Z", reviewWithdrawnAt: null };
      const result = transition(reviewed, { descriptor, by: "analyst-2", at: EDIT_AT });
      assert.deepEqual(result.withdrawReview, {
        at: EDIT_AT,
        by: "analyst-2",
        entry: { action: "withdrawn", by: "analyst-2", at: EDIT_AT, edit: descriptor },
      }, `WITHDRAWAL_${label}_${status.assessmentStatus}_${status.requestStatus}`);
      assert.equal(result.assessmentStatus, "in-review", `WITHDRAWAL_${label}_STATUS`);
      const already = transition({ ...reviewed, reviewWithdrawnAt: "2026-11-07T10:00:00.000Z" }, { descriptor, by: "analyst-2", at: EDIT_AT });
      assert.equal(already.withdrawReview, null, `ALREADY_WITHDRAWN_${label}_RECORDED_AGAIN`);
    }
  }
});

const readyRisk = {
  riskStatement: "A threat could compromise the service.",
  inherentLikelihood: "Likely",
  highestInherentConsequence: "Major",
  inherentRating: "High",
  residualLikelihood: "Possible",
  highestResidualConsequence: "Moderate",
  residualRating: "Moderate",
  riskOwner: "owner-1",
  treatmentAction: "Accept",
  targetDate: "2026-12-31",
  controlImplementations: [],
};

const readyAssessment = {
  assessmentStatus: "in-review",
  reviewedBy: "analyst-1",
  // Phase 17.1 (D-10): v1 release counts an explicit review only, recorded at reviewedAt and not withdrawn.
  reviewedAt: "2026-11-07T09:00:00.000Z",
  summary: "Reviewed assessment",
  overallRating: "High",
  overallRiskRationale: "Material exposure remains.",
  risks: [readyRisk],
};

test("the field-completeness check counts a review only while reviewedAt is set and the review is not withdrawn; the legacy stamp alone is no review (D-10)", () => {
  assert.deepEqual(validateReleaseReadiness(readyAssessment), { ready: true, missing: [] }, "AN_EXPLICIT_REVIEW_IS_NOT_A_REVIEW");
  const cases: Array<[string, Record<string, unknown>]> = [
    ["LEGACY_STAMP", { reviewedAt: null }],
    ["WITHDRAWN", { reviewWithdrawnAt: "2026-11-07T10:00:00.000Z" }],
    ["NO_REVIEWER", { reviewedBy: null }],
  ];
  for (const [label, facts] of cases) {
    const readiness = validateReleaseReadiness({ ...readyAssessment, ...facts });
    assert.deepEqual(readiness, { ready: false, missing: ["reviewedBy"] }, label);
  }
});

/*
 * The wrapper read through the module namespace with a loose input, so the cases compile before `editDescriptor` exists
 * on its option (the RED step fails on assertions).
 */
type LooseMutation = (input: Record<string, unknown>) => Promise<unknown>;
const runMutation = (input: Record<string, unknown>) => (assessmentWorkflowModule.withMutableAssessmentMutation as unknown as LooseMutation)(input);

/* A stub Strapi over one assessment row and its request: the lock, the round read, and every write recorded. */
function mutationStub(assessment: Record<string, unknown>) {
  const assessmentWrites: Record<string, unknown>[] = [];
  const requestWrites: Record<string, unknown>[] = [];
  const query = {
    select: () => query, where: () => query, forUpdate: () => query,
    transacting: () => query, execute: async () => [],
  };
  const strapi = {
    db: { queryBuilder: () => query, transaction: async (work: (input: { trx: unknown }) => Promise<unknown>) => work({ trx: {} }) },
    // Plan 17-09 (W13, RB-B1): the lock reads the open response round in its transaction; this assessment has none.
    documents: (uid: string) => uid === "api::csrm-assessment-round.csrm-assessment-round"
      ? { findMany: async () => [] }
      : uid === "api::csrm-assessment.csrm-assessment"
      ? {
        findOne: async () => assessment,
        update: async ({ data }: { data: Record<string, unknown> }) => {
          assessmentWrites.push(data);
          Object.assign(assessment, data);
          return assessment;
        },
      }
      : {
        update: async ({ data }: { data: Record<string, unknown> }) => {
          requestWrites.push(data);
          Object.assign(assessment.assessmentRequest as Record<string, unknown>, data);
          return data;
        },
      },
  } as unknown as AssessmentMutationStrapi;
  return { strapi, assessmentWrites, requestWrites };
}

/*
 * 18-REVIEW BB-03 (the lock order): the request's row lock is a database lock, and the accepted-edit transition writes
 * the request row from inside the assessment queue (a drafted assessment's first accepted edit). So every mutation that
 * can write the request row takes the request lock first, then the assessment queue and its row lock; a caller that
 * already holds the request lock says so and is never nested on its own tail. This stub records each lock and the
 * request write, in order.
 */
function lockOrderStub(assessment: Record<string, unknown>) {
  const events: string[] = [];
  const strapi = {
    db: {
      queryBuilder: (uid: string) => {
        let locking = false;
        const query = {
          select: () => query, where: () => query, transacting: () => query,
          forUpdate: () => { locking = true; return query; },
          execute: async () => { if (locking) events.push(`lock ${uid}`); return []; },
        };
        return query;
      },
      transaction: async (work: (input: { trx: unknown }) => Promise<unknown>) => work({ trx: {} }),
    },
    documents: (uid: string) => uid === "api::csrm-assessment-round.csrm-assessment-round"
      ? { findMany: async () => [] }
      : uid === "api::csrm-assessment.csrm-assessment"
      ? { findOne: async () => assessment, update: async ({ data }: { data: Record<string, unknown> }) => Object.assign(assessment, data) }
      : {
        update: async ({ data }: { data: Record<string, unknown> }) => {
          events.push(`update ${uid}`);
          return Object.assign(assessment.assessmentRequest as Record<string, unknown>, data);
        },
      },
  } as unknown as AssessmentMutationStrapi;
  return { strapi, events };
}

function draftedForLockOrder(): Record<string, unknown> {
  return {
    ...readyAssessment,
    assessmentStatus: "draft",
    reviewedBy: null,
    reviewedAt: null,
    assessmentRequest: { documentId: "request-1", requestStatus: "risk-assessment-drafted" },
  };
}

const REQUEST_LOCK = "lock api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_LOCK = "lock api::csrm-assessment.csrm-assessment";
const REQUEST_WRITE = "update api::csrm-assessment-request.csrm-assessment-request";

test("18-REVIEW BB-03: a mutation takes the request lock before the assessment queue, so the first edit of a drafted assessment never writes the request row without it", async () => {
  const { strapi, events } = lockOrderStub(draftedForLockOrder());
  await runMutation({
    strapi, assessmentDocumentId: "assessment-1", analystDocumentId: "analyst-2", editDescriptor: FIELDS_EDIT,
    mutate: async () => ({ changed: true }),
  });
  assert.deepEqual(events, [REQUEST_LOCK, ASSESSMENT_LOCK, REQUEST_WRITE], "THE_REQUEST_ROW_WAS_WRITTEN_WITHOUT_THE_REQUEST_LOCK_TAKEN_FIRST");
});

test("18-REVIEW BB-03: a caller that already holds the request lock is not nested on its own tail, and the order holds", async () => {
  const { strapi, events } = lockOrderStub(draftedForLockOrder());
  const held = withRequestLock(strapi as never, "request-1", () => runMutation({
    strapi, assessmentDocumentId: "assessment-1", analystDocumentId: "analyst-2", editDescriptor: FIELDS_EDIT, requestLock: "held",
    mutate: async () => ({ changed: true }),
  }));
  let timer: NodeJS.Timeout | undefined;
  const deadlock = new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error("NESTED_ON_ITS_OWN_TAIL")), 2_000); });
  try {
    await Promise.race([held, deadlock]);
  } finally {
    clearTimeout(timer);
  }
  assert.deepEqual(events, [REQUEST_LOCK, ASSESSMENT_LOCK, REQUEST_WRITE], "THE_HELD_ORDER");
});

test("a mutation selects its edit transition from its result, never stamps a reviewer and never returns an assessment to draft (D-04, D-06, D-23)", async () => {
  for (const startingStatus of ["draft", "in-review"] as const) {
    for (const choice of ["default", "none", "changed", "unchanged"] as const) {
      const reviewedBy = startingStatus === "draft" ? null : { documentId: "analyst-1" };
      const assessment: Record<string, unknown> = {
        ...readyAssessment,
        assessmentStatus: startingStatus,
        reviewedBy,
        reviewedAt: null,
        assessmentRequest: {
          documentId: "request-1",
          requestStatus: startingStatus === "draft" ? "risk-assessment-drafted" : "under-review",
        },
      };
      const { strapi, assessmentWrites, requestWrites } = mutationStub(assessment);
      const contentChanged = choice === "changed";
      const options = choice === "none" ? { transition: "none" as const }
        : choice === "default" ? { editDescriptor: FIELDS_EDIT }
          : { transition: (result: { contentChanged: boolean }) => result.contentChanged ? "accepted-edit" as const : "none" as const, editDescriptor: FIELDS_EDIT };
      const result = await runMutation({
        strapi,
        assessmentDocumentId: "assessment-1",
        analystDocumentId: "analyst-2",
        ...options,
        mutate: async () => {
          assessment.summary = null;
          return { contentChanged };
        },
      });
      assert.deepEqual(result, { contentChanged });
      const shouldTransition = choice === "default" || choice === "changed";
      assert.equal(assessmentWrites.length, shouldTransition ? 1 : 0, `${startingStatus}/${choice} assessment writes`);
      assert.equal(requestWrites.length, shouldTransition && startingStatus === "draft" ? 1 : 0, `${startingStatus}/${choice} request writes`);
      assert.equal(assessment.assessmentStatus, shouldTransition ? "in-review" : startingStatus, `${startingStatus}/${choice} status`);
      assert.ok(assessmentWrites.every((write) => !Object.prototype.hasOwnProperty.call(write, "reviewedBy")), `${startingStatus}/${choice} WROTE_A_REVIEWER`);
      assert.deepEqual(assessment.reviewedBy, reviewedBy, `${startingStatus}/${choice} reviewer`);
      assert.equal(assessment.reviewWithdrawnAt, undefined, `${startingStatus}/${choice} WITHDREW_A_REVIEW_THAT_WAS_NEVER_RECORDED`);
      assert.equal((assessment.assessmentRequest as Record<string, unknown>).requestStatus,
        shouldTransition ? "under-review" : startingStatus === "draft" ? "risk-assessment-drafted" : "under-review");
    }
  }
});

test("the first accepted edit after a recorded review writes the withdrawal and its log entry in the edit's write, the descriptor read from the result (D-06, D-08)", async () => {
  const reviewedAt = "2026-11-07T09:00:00.000Z";
  const reviewedEntry = { action: "undone", by: "analyst-1", at: "2026-11-06T09:00:00.000Z" };
  const assessment: Record<string, unknown> = {
    ...readyAssessment,
    reviewedBy: { documentId: "analyst-1" },
    reviewedAt,
    reviewWithdrawnAt: null,
    reviewLog: { schemaVersion: 1, entries: [reviewedEntry] },
    assessmentRequest: { documentId: "request-1", requestStatus: "under-review" },
  };
  const { strapi, assessmentWrites } = mutationStub(assessment);
  const descriptor = { target: "risk", riskId: "risk-1", riskNumber: "RSK-2026-ABCDEF", kind: "created" } as const;
  const seen: unknown[] = [];
  await runMutation({
    strapi,
    assessmentDocumentId: "assessment-1",
    analystDocumentId: "analyst-2",
    editDescriptor: (result: unknown) => {
      seen.push(result);
      return descriptor;
    },
    mutate: async () => ({ riskId: "risk-1" }),
  });
  assert.deepEqual(seen, [{ riskId: "risk-1" }], "THE_DESCRIPTOR_DID_NOT_READ_THE_RESULT");
  assert.equal(assessmentWrites.length, 1, "THE_WITHDRAWAL_IS_NOT_IN_THE_EDIT'S_ONE_WRITE");
  const write = assessmentWrites[0];
  assert.equal(write.assessmentStatus, "in-review");
  assert.equal(write.reviewWithdrawnBy, "analyst-2");
  assert.equal(typeof write.reviewWithdrawnAt, "string");
  assert.deepEqual(write.reviewLog, {
    schemaVersion: 1,
    entries: [reviewedEntry, { action: "withdrawn", by: "analyst-2", at: write.reviewWithdrawnAt, edit: descriptor }],
  });
  assert.equal(Object.prototype.hasOwnProperty.call(write, "reviewedBy") || Object.prototype.hasOwnProperty.call(write, "reviewedAt"), false, "THE_WITHDRAWAL_REWROTE_THE_REVIEW");

  // A later edit records nothing more in the review facts.
  await runMutation({ strapi, assessmentDocumentId: "assessment-1", analystDocumentId: "analyst-1", editDescriptor: FIELDS_EDIT, mutate: async () => ({}) });
  assert.equal(assessmentWrites.length, 2);
  assert.deepEqual(Object.keys(assessmentWrites[1]), ["assessmentStatus"], "A_SECOND_EDIT_WROTE_REVIEW_FACTS");
});

test("a withdrawal the review log can't record (at its 1,000-entry bound or unreadable) refuses the edit with HISTORY_UNAVAILABLE and writes nothing", async () => {
  const full = { schemaVersion: 1, entries: Array.from({ length: 1000 }, () => ({ action: "undone", by: "analyst-1", at: "2026-11-06T09:00:00.000Z" })) };
  for (const [label, reviewLog] of [["FULL", full], ["UNREADABLE", { schemaVersion: 2, entries: [] }]] as const) {
    const assessment: Record<string, unknown> = {
      ...readyAssessment,
      reviewedBy: { documentId: "analyst-1" },
      reviewedAt: "2026-11-07T09:00:00.000Z",
      reviewWithdrawnAt: null,
      reviewLog,
      assessmentRequest: { documentId: "request-1", requestStatus: "under-review" },
    };
    const { strapi, assessmentWrites, requestWrites } = mutationStub(assessment);
    await assert.rejects(
      runMutation({ strapi, assessmentDocumentId: "assessment-1", analystDocumentId: "analyst-2", editDescriptor: FIELDS_EDIT, mutate: async () => ({}) }),
      (error: unknown) => error instanceof AssessmentWorkflowError && error.status === 409 && error.reason === "HISTORY_UNAVAILABLE",
      `${label}_LOG_WAS_NOT_REFUSED`,
    );
    assert.equal(assessmentWrites.length + requestWrites.length, 0, `${label}_LOG_REFUSAL_WROTE`);
  }
  // With no recorded review, the log is never read: an unreadable one blocks no edit.
  const unreviewed: Record<string, unknown> = {
    ...readyAssessment, reviewedAt: null, reviewWithdrawnAt: null, reviewLog: { schemaVersion: 2 },
    assessmentRequest: { documentId: "request-1", requestStatus: "under-review" },
  };
  const { strapi } = mutationStub(unreviewed);
  await runMutation({ strapi, assessmentDocumentId: "assessment-1", analystDocumentId: "analyst-2", editDescriptor: FIELDS_EDIT, mutate: async () => ({}) });
});

/*
 * Phase 16 D-22: one exported guard decides whether an assessment can be changed by this actor now. It is read through
 * the module namespace so this file compiles before the guard exists (the RED step fails on assertions, #3770).
 */
type EditableGuardInput = { assessment: unknown; actor: { documentId: string } };
type EditableGuardModule = {
  assertAssessmentEditable?: (input: EditableGuardInput) => void;
  isAssessmentEditable?: (input: EditableGuardInput) => boolean;
};

function editableGuard(): Required<EditableGuardModule> {
  const module = assessmentWorkflowModule as unknown as EditableGuardModule;
  assert.equal(typeof module.assertAssessmentEditable, "function", "ASSERT_ASSESSMENT_EDITABLE_NOT_EXPORTED");
  assert.equal(typeof module.isAssessmentEditable, "function", "IS_ASSESSMENT_EDITABLE_NOT_EXPORTED");
  return module as Required<EditableGuardModule>;
}

test("the one editable guard refuses a released or release-stamped assessment with ASSESSMENT_NOT_MUTABLE and a blank actor with a 400 (D-22)", () => {
  const { assertAssessmentEditable, isAssessmentEditable } = editableGuard();
  const actor = { documentId: "analyst-1" };
  const notMutable = (error: unknown) => error instanceof AssessmentWorkflowError && error.status === 409 && error.reason === "ASSESSMENT_NOT_MUTABLE";
  const refused: Array<[string, Record<string, unknown>]> = [
    ["APPROVED", { assessmentStatus: "approved", approvedBy: { documentId: "analyst-1" }, approvalDate: releaseDate, openResponseRound: null, openAcceptanceRound: null }],
    ["APPROVAL_DATE_ONLY", { assessmentStatus: "in-review", approvedBy: null, approvalDate: releaseDate, openResponseRound: null, openAcceptanceRound: null }],
    ["DRAFT_WITH_APPROVAL_DATE", { assessmentStatus: "draft", approvedBy: null, approvalDate: releaseDate, openResponseRound: null, openAcceptanceRound: null }],
  ];
  for (const [label, assessment] of refused) {
    assert.throws(() => assertAssessmentEditable({ assessment, actor }), notMutable, `GUARD_ADMITTED_${label}`);
    assert.equal(isAssessmentEditable({ assessment, actor }), false, `IS_EDITABLE_${label}`);
  }
  for (const status of ["draft", "in-review"]) {
    const assessment = { assessmentStatus: status, approvedBy: null, approvalDate: null, openResponseRound: null, openAcceptanceRound: null };
    assert.doesNotThrow(() => assertAssessmentEditable({ assessment, actor }), `GUARD_REFUSED_${status}`);
    assert.equal(isAssessmentEditable({ assessment, actor }), true, `IS_EDITABLE_${status}`);
  }
  const draft = { assessmentStatus: "draft", approvedBy: null, approvalDate: null, openResponseRound: null, openAcceptanceRound: null };
  const badRequest = (error: unknown) => error instanceof AssessmentWorkflowError && error.status === 400;
  for (const blank of [{ documentId: "" }, { documentId: "   " }, {} as { documentId: string }]) {
    assert.throws(() => assertAssessmentEditable({ assessment: draft, actor: blank }), badRequest, "GUARD_ADMITTED_A_BLANK_ACTOR");
    assert.throws(() => isAssessmentEditable({ assessment: draft, actor: blank }), badRequest, "IS_EDITABLE_HID_A_BLANK_ACTOR");
  }
});

/* Plan 17-09 (W13, RB-B1): a mutable assessment loaded without its round fact is refused with a plain error, never read as editable. */
test("the guard and isAssessmentEditable refuse an assessment whose round fact was not loaded with a plain error (W13)", () => {
  const { assertAssessmentEditable, isAssessmentEditable } = editableGuard();
  const actor = { documentId: "analyst-1" };
  const unloaded = { assessmentStatus: "draft", approvedBy: null, approvalDate: null };
  const notLoaded = (error: unknown) => error instanceof Error && !(error instanceof AssessmentWorkflowError)
    && error.message === "CSRM assessment round state was not loaded.";
  assert.throws(() => assertAssessmentEditable({ assessment: unloaded, actor }), notLoaded, "GUARD_READ_A_MISSING_ROUND_FACT");
  assert.throws(() => isAssessmentEditable({ assessment: unloaded, actor }), notLoaded, "IS_EDITABLE_READ_A_MISSING_ROUND_FACT");
});

test("a mutation that reports no change keeps a release-ready in-review assessment in review and writes nothing; one that changes keeps it in review too (D-23, D-06)", async () => {
  for (const changed of [false, true]) {
    const assessment: Record<string, unknown> = {
      ...readyAssessment,
      reviewedBy: { documentId: "analyst-1" },
      assessmentRequest: { documentId: "request-1", requestStatus: "under-review" },
    };
    const writes: Record<string, unknown>[] = [];
    const query = { select: () => query, where: () => query, forUpdate: () => query, transacting: () => query, execute: async () => [] };
    const strapi = {
      db: { queryBuilder: () => query, transaction: async (work: (input: { trx: unknown }) => Promise<unknown>) => work({ trx: {} }) },
      documents: () => ({
        // Plan 17-09 (W13, RB-B1): the lock's open response round read answers none.
        findMany: async () => [],
        findOne: async () => assessment,
        update: async ({ data }: { data: Record<string, unknown> }) => {
          writes.push(data);
          Object.assign(assessment, data);
          return assessment;
        },
      }),
    } as unknown as AssessmentMutationStrapi;
    await runMutation({
      strapi,
      assessmentDocumentId: "assessment-1",
      analystDocumentId: "analyst-2",
      transition: (result: { changed: boolean }) => result.changed ? "accepted-edit" : "none",
      editDescriptor: FIELDS_EDIT,
      mutate: async () => ({ changed }),
    });
    assert.equal(writes.length, changed ? 1 : 0, `STATUS_WRITES_WHEN_CHANGED_${changed}`);
    assert.equal(assessment.assessmentStatus, "in-review", `STATUS_WHEN_CHANGED_${changed}`);
  }
});

test("release readiness reports every required assessment and Risk field", () => {
  assert.deepEqual(validateReleaseReadiness(readyAssessment), { ready: true, missing: [] });

  for (const field of ["assessmentStatus", "reviewedBy", "summary", "overallRating", "overallRiskRationale", "risks"]) {
    const candidate = { ...readyAssessment } as Record<string, unknown>;
    candidate[field] = field === "risks" ? [] : null;
    const result = validateReleaseReadiness(candidate);
    assert.equal(result.ready, false, field);
    assert.ok(result.missing.some((item) => item.includes(field)), `${field}: ${result.missing.join(", ")}`);
  }

  for (const field of [
    "riskStatement", "inherentLikelihood", "highestInherentConsequence", "inherentRating",
    "residualLikelihood", "highestResidualConsequence", "residualRating", "riskOwner",
    "treatmentAction", "targetDate",
  ]) {
    const candidateRisk = { ...readyRisk, [field]: null };
    const result = validateReleaseReadiness({ ...readyAssessment, risks: [candidateRisk] });
    assert.equal(result.ready, false, field);
    assert.ok(result.missing.includes(`risks[0].${field}`));
  }
});

/*
 * Phase 17.1 (17.1-10; D-41; 17.1-PLAN-CHECK iteration 2, W6): the analyst's release checklist is release-and-close
 * readiness: the acceptance round open, Phase 17's two round keys kept as fail-closed checks, then one "Valid decision"
 * row per active risk, in the assessment's risk order, naming who an outstanding one waits on. v1's per-risk field
 * rows retired with v1 release (record 3, "Readiness"); field completeness stays validateReleaseReadiness's.
 */
type ReleaseFactsInput = Parameters<typeof projectReleaseReadiness>[0];
const QUIET_ROUNDS = { openRoundNumber: null, undecidedCount: 0, firstUndecidedRiskId: null } as const;
function ownerDecide(riskId: string): DecisionRowFacts {
  return {
    id: `decision-${riskId}`, act: "decide", part: "risk-owner", actorId: "owner-1", choice: "Accept", revision: 1, supersedesId: null,
    approvesId: null, voidsIds: null, fingerprint: "sha256:current", fingerprintVersion: 1, roundNumber: 1, reviewDate: "2027-11-09",
    recordedAt: "2026-11-09T00:00:00.000Z",
  };
}
function releaseRisk(documentId: string, riskNumber: string, decided: boolean, extra: Record<string, unknown> = {}): ReleaseFactsInput["risks"][number] {
  return {
    documentId, riskNumber, residualRating: "Moderate", rows: decided ? [ownerDecide(documentId)] : [], currentFingerprint: () => "sha256:current",
    ownerName: "Risk Owner", executiveApproverName: null, ...extra,
  };
}
function releaseFacts(risks: ReleaseFactsInput["risks"], overrides: Partial<ReleaseFactsInput> = {}): ReleaseFactsInput {
  // 22-07 (D-11): the open round's appetite, passed explicitly (decision 8's here).
  return { mutable: true, openAcceptanceRoundNumber: 1, responseRounds: QUIET_ROUNDS, risks, openContestPoints: [], appetite: DEFAULT_RISK_APPETITE, ...overrides };
}

test("release readiness projects release and close's named set in the risks' order with stable destinations and who each waits on (D-41)", () => {
  const readiness = projectReleaseReadiness(releaseFacts([releaseRisk("risk-document-2", "RSK-002", true), releaseRisk("risk-document-1", "RSK-001", false)]));
  assert.equal(readiness.ready, false);
  assert.deepEqual(readiness.requirements, [
    { scope: "assessment", key: "acceptanceRoundOpen", label: "Acceptance round open", follows: null, state: "met", destination: "acceptance-round" },
    { scope: "assessment", key: "noResponseRoundOpen", label: "No response round open", follows: null, destination: "response-round", state: "met" },
    { scope: "assessment", key: "responsesDecided", label: "Responses decided", follows: null, state: "met" },
    // Phase 17.2 (17.2-06; D-12): after the round rows, before the risks.
    { scope: "assessment", key: "noContestPointOpen", label: "No contest point open", follows: null, state: "met", destination: "contest-points" },
    { scope: "risk", key: "decision", label: "Valid decision", follows: null, state: "met", riskNumber: "RSK-002", destination: "risk-risk-document-2" },
    { scope: "risk", key: "decision", label: "Valid decision", follows: null, state: "outstanding", riskNumber: "RSK-001", destination: "risk-risk-document-1", waitingOn: ["Risk Owner"] },
  ]);
  assert.equal(projectReleaseReadiness(releaseFacts([releaseRisk("risk-document-1", "RSK-001", true)])).ready, true, "EVERY_DECISION_VALID");
  // A decision whose risk changed since (its fingerprint no longer matches) is no valid decision.
  assert.equal(projectReleaseReadiness(releaseFacts([releaseRisk("risk-document-1", "RSK-001", true, { currentFingerprint: () => "sha256:moved" })])).ready, false, "A_MOVED_FINGERPRINT");
});

test("release readiness keeps Phase 17's two round keys as fail-closed checks, and lists the acceptance round outstanding when none is open (D-41; W6)", () => {
  const risks = [releaseRisk("risk-document-1", "RSK-001", true)];
  const open = projectReleaseReadiness(releaseFacts(risks, { responseRounds: { openRoundNumber: 2, undecidedCount: 0, firstUndecidedRiskId: null } }));
  assert.equal(open.ready, false);
  assert.equal(open.requirements.find((row) => row.key === "noResponseRoundOpen")?.state, "outstanding");
  const undecided = projectReleaseReadiness(releaseFacts(risks, { responseRounds: { openRoundNumber: null, undecidedCount: 1, firstUndecidedRiskId: "risk-document-1" } }));
  assert.deepEqual(undecided.requirements.find((row) => row.key === "responsesDecided"),
    { scope: "assessment", key: "responsesDecided", label: "Responses decided", follows: null, state: "outstanding", destination: "risk-risk-document-1-responses" });
  const noRound = projectReleaseReadiness(releaseFacts(risks, { openAcceptanceRoundNumber: null }));
  assert.equal(noRound.ready, false);
  assert.equal(noRound.requirements[0]?.state, "outstanding", "THE_ROUND_IS_NOT_OUTSTANDING");
});

test("release readiness rejects an unpopulated Risk identity, and an assessment without an active risk is never ready (D-12, D-13, D-41)", () => {
  assert.throws(() => projectReleaseReadiness(releaseFacts([releaseRisk("", "RSK-001", true)])), /Risk identity is invalid/i);
  const empty = projectReleaseReadiness(releaseFacts([]));
  assert.equal(empty.ready, false);
  assert.equal(empty.requirements.some((requirement) => requirement.scope === "risk"), false);
  // A withdrawn Risk drops out: an incomplete withdrawn Risk never blocks release and has no row.
  const withdrawnAt = "2026-10-01T00:00:00.000Z";
  const mixed = projectReleaseReadiness(releaseFacts([releaseRisk("risk-withdrawn", "RSK-001", false, { withdrawnAt }), releaseRisk("risk-active", "RSK-002", true)]));
  assert.equal(mixed.ready, true);
  assert.deepEqual(mixed.requirements.filter((row) => row.scope === "risk").map((row) => row.riskNumber), ["RSK-002"], "A_WITHDRAWN_RISK_HAS_A_READINESS_ROW");
  assert.equal(projectReleaseReadiness(releaseFacts([releaseRisk("risk-withdrawn", "RSK-001", true, { withdrawnAt })])).ready, false, "ONLY_WITHDRAWN_RISKS");
});

/*
 * Phase 16 D-12, D-13 (16-RESEARCH Pitfall 2): the field-completeness check counts the active Risks only, so a
 * `risks[index]` path names an active Risk. An incomplete withdrawn Risk never blocks it, and an assessment whose Risks
 * are all withdrawn has "risks" missing.
 */
test("the field-completeness check counts only active Risks, with risks[index] paths over the active list (D-12, D-13)", () => {
  const withdrawnAt = "2026-10-01T00:00:00.000Z";
  const withdrawnIncomplete = { ...readyRisk, documentId: "risk-withdrawn", riskNumber: "RSK-001", riskOwner: null, residualRating: null, withdrawnAt };
  const active = { ...readyRisk, documentId: "risk-active", riskNumber: "RSK-002", withdrawnAt: null };
  assert.deepEqual(validateReleaseReadiness({ ...readyAssessment, risks: [withdrawnIncomplete, active] }), { ready: true, missing: [] });
  assert.deepEqual(validateReleaseReadiness({ ...readyAssessment, risks: [withdrawnIncomplete, { ...active, riskOwner: null }] }), { ready: false, missing: ["risks[0].riskOwner"] });
  assert.deepEqual(validateReleaseReadiness({ ...readyAssessment, risks: [{ ...active, withdrawnAt }, withdrawnIncomplete] }), { ready: false, missing: ["risks"] });
});

test("Treat readiness adds plan, owner, resolve date, and reusable Control requirements", () => {
  const treated = {
    ...readyRisk,
    treatmentAction: "Treat",
    treatmentPlan: "Implement the selected control.",
    treatmentOwner: "owner-1",
    treatmentResolveDate: "2026-11-30",
    controlImplementations: [{ control: "control-1" }],
  };
  assert.equal(validateReleaseReadiness({ ...readyAssessment, risks: [treated] }).ready, true);

  for (const field of ["treatmentPlan", "treatmentOwner", "treatmentResolveDate", "controlImplementations"]) {
    const candidate = { ...treated } as Record<string, unknown>;
    candidate[field] = field === "controlImplementations" ? [] : null;
    const result = validateReleaseReadiness({ ...readyAssessment, risks: [candidate] });
    assert.equal(result.ready, false, field);
    assert.ok(result.missing.some((item) => item.includes(field)));
  }

  const missingReusableControl = { ...treated, controlImplementations: [{ control: null }] };
  assert.ok(validateReleaseReadiness({ ...readyAssessment, risks: [missingReusableControl] }).missing.includes("risks[0].controlImplementations.control"));
});

test("release readiness requires review of proposed fields at each record scope", () => {
  const fact = { state: "proposed" };
  const assessmentProvenance = { schemaVersion: 1, runId: "run-1", proposalKey: "proposal-1", fields: { summary: fact } };
  const riskProvenance = { schemaVersion: 1, runId: "run-1", proposalKey: "proposal-1", fields: { issueStatement: fact }, uncitedClaims: [], suggestions: [], adjustments: [] };
  const value = { ...readyAssessment, aiProvenance: assessmentProvenance, risks: [{ ...readyRisk, documentId: "risk-document-1", riskNumber: "RSK-001", aiProvenance: riskProvenance }] };
  assert.deepEqual(validateReleaseReadiness(value).missing, ["aiProposalsReviewed", "risks[0].aiProposalsReviewed"]);
  const legacy = { ...value, aiProvenance: null, risks: [{ ...value.risks[0], aiProvenance: null }] };
  assert.equal(validateReleaseReadiness(legacy).ready, true);
});

/*
 * CR-01: null is a record that predates AI provenance and adds no requirement. Any other stored value that does not
 * parse stands for AI proposals whose review cannot be shown, so it fails closed: the review is outstanding at the
 * scope of the record that holds it, for the assessment and for each Risk.
 */
test("an AI review record that is present but unreadable keeps the review outstanding at its own scope", () => {
  const risk = { ...readyRisk, documentId: "risk-document-1", riskNumber: "RSK-001", aiProvenance: null };
  const legacy = { ...readyAssessment, aiProvenance: null, risks: [risk] };
  assert.deepEqual(validateReleaseReadiness(legacy), { ready: true, missing: [] });
  for (const malformed of [{ invalid: true }, { schemaVersion: 99 }, { schemaVersion: 1, runId: "run-1" }, [], "corrupted"]) {
    const name = JSON.stringify(malformed);
    assert.deepEqual(validateReleaseReadiness({ ...legacy, aiProvenance: malformed }), { ready: false, missing: ["aiProposalsReviewed"] }, `assessment ${name}`);
    assert.deepEqual(validateReleaseReadiness({ ...legacy, risks: [{ ...risk, aiProvenance: malformed }] }), { ready: false, missing: ["risks[0].aiProposalsReviewed"] }, `risk ${name}`);
  }
});

/*
 * Walk D13(a): the release checklist is for an assessment that can still be released. A record that can no longer
 * change (released, closed, or carrying any release fact, as assertMutableAssessment reads it) presents no requirement,
 * met or outstanding, so "Assessment status" never reads outstanding on a released assessment. The shape stays the
 * contract's ReleaseReadiness: not ready (it can't be released again) and an empty list.
 */
test("an assessment that can no longer change presents no release requirements", () => {
  const ready = releaseFacts([releaseRisk("risk-document-1", "RSK-001", true)]);
  assert.equal(projectReleaseReadiness(ready).ready, true);
  assert.equal(projectReleaseReadiness(ready).requirements.every((item) => item.state === "met"), true);
  // The caller reads `mutable` from isMutableAssessment: released, closed, or carrying any release fact.
  for (const [name, facts] of [
    ["released", { assessmentStatus: "approved", approvedBy: "analyst-1", approvalDate: "2026-10-01T00:00:00.000Z" }],
    ["closed", { assessmentStatus: "closed" }],
    ["approved without its other facts", { assessmentStatus: "approved" }],
    ["in review with an approver", { assessmentStatus: "in-review", approvedBy: "analyst-1" }],
    ["in review with an approval date", { assessmentStatus: "in-review", approvalDate: "2026-10-01T00:00:00.000Z" }],
  ] as const) {
    assert.equal(isMutableAssessment({ ...readyAssessment, ...facts }), false, name);
    assert.deepEqual(projectReleaseReadiness({ ...ready, mutable: isMutableAssessment({ ...readyAssessment, ...facts }) }), { ready: false, requirements: [] }, name);
  }
  assert.deepEqual(projectReleaseReadiness(releaseFacts([releaseRisk("risk-document-1", "RSK-001", false)], { mutable: false })), { ready: false, requirements: [] }, "released with gaps");
});

test("rating validation is closed to the four contract values", () => {
  for (const rating of ["Low", "Moderate", "High", "Critical"]) assert.equal(isAssessmentRating(rating), true);
  for (const rating of ["low", "Very High", "", null, 4]) assert.equal(isAssessmentRating(rating), false);
});

const writableRisk = {
  issueStatement: "Issue", riskStatement: "Risk", riskCategory: "Security", riskSubCategory: "Access",
  riskCause: "Cause", potentialImpact: "Impact", riskType: "risk-type-1", riskOwner: "owner-1", executiveApprover: "approver-1",
  informationSystemImpacted: "system-1", informationAssetImpacted: "asset-1", dataClassification: "Restricted",
  inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High", inherentRatingRationale: "Reason",
  residualLikelihood: "Possible", highestResidualConsequence: "Moderate", residualRating: "Moderate", residualRatingRationale: "Reason",
  controlEffectiveness: "Partially Effective", riskVelocity: "High", identifiedDate: "2026-08-30", targetDate: "2026-12-31",
  closureDate: null, isExempted: false, exemptionReviewDate: "2026-10-01T00:00:00.000Z", escalationDetails: "Details",
  comments: "Comment", riskCommunicationDate: "2026-09-01", treatmentAction: "Treat", treatmentPlan: "Plan",
  treatmentOwner: "owner-2", treatmentResolveDate: "2026-11-30", treatmentStatus: "In Progress",
};

test("Risk parser accepts every and only frozen writable field", () => {
  assert.deepEqual(parseWritableRiskFields(writableRisk), writableRisk);
  for (const [field, value] of Object.entries(writableRisk)) {
    assert.deepEqual(parseWritableRiskFields({ [field]: value }), { [field]: value }, field);
  }
  for (const field of [
    "documentId", "id", "riskNumber", "assessment", "controlImplementations", "assessmentStatus", "requestStatus",
    "generatedBy", "generatedDate", "reviewedBy", "approvedBy", "approvalDate", "assessmentDate", "createdAt", "updatedAt", "publishedAt",
  ]) assert.throws(() => parseWritableRiskFields({ [field]: field === "id" ? 1 : "hostile" }), /invalid/i, field);
});

test("Risk parser rejects whitespace-only statements and canonicalizes meaningful statements", () => {
  for (const riskStatement of ["   ", "\t", "\n\r"]) {
    assert.throws(() => parseWritableRiskFields({ riskStatement }), /invalid/i, JSON.stringify(riskStatement));
  }
  assert.deepEqual(
    parseWritableRiskFields({ riskStatement: "  Meaningful bounded risk statement  " }),
    { riskStatement: "Meaningful bounded risk statement" },
  );
});

test("Risk parser rejects invalid ratings, enums, dates, booleans, and references", () => {
  for (const input of [
    { dataClassification: "Secret" },
    { controlEffectiveness: "Unknown" }, { riskVelocity: "Immediate" }, { treatmentAction: "Transfer" },
    { treatmentStatus: "Done" }, { targetDate: "2026-02-30" }, { exemptionReviewDate: "2026-02-30T00:00:00.000Z" },
    { isExempted: "yes" }, { riskType: { documentId: "risk-type-1" } }, { riskOwner: "" },
  ]) assert.throws(() => parseWritableRiskFields(input), /invalid/i, JSON.stringify(input));
  // Phase 18 (18-06; D-20): a rating is a scale field, which the parser passes as sent to the one rule, and the rule
  // refuses a label off the scale (risk-scale-rules.integration.test.ts proves the 400 and that nothing is written).
  for (const input of [{ inherentRating: "Very High" }, { residualRating: "low" }]) {
    assert.deepEqual(parseWritableRiskFields(input), input, `PARSED_${JSON.stringify(input)}`);
    assert.deepEqual(validateWritableRiskFields(input, {}), [{ field: Object.keys(input)[0], reason: "SCALE_VALUE_INVALID" }], `REFUSED_${JSON.stringify(input)}`);
  }
});

const writableControlImplementation = {
  control: "control-1",
  controlOwner: "owner-1",
  controlStatus: "Implemented",
  effectivenessRating: "Effective",
  evidence: "Evidence",
  implementationDueDate: "2026-09-30",
  implementedDate: "2026-09-01",
  reviewDate: "2026-12-01",
};

test("ControlImplementation parser accepts every and only frozen writable field", () => {
  assert.deepEqual(parseWritableControlImplementationFields(writableControlImplementation), writableControlImplementation);
  for (const [field, value] of Object.entries(writableControlImplementation)) {
    assert.deepEqual(parseWritableControlImplementationFields({ [field]: value }), { [field]: value }, field);
  }
  for (const field of ["documentId", "id", "risk", "assessment", "riskNumber", "approvedBy", "createdAt", "updatedAt"]) {
    assert.throws(() => parseWritableControlImplementationFields({ [field]: field === "id" ? 1 : "hostile" }), /invalid/i, field);
  }
  for (const input of [
    { control: { documentId: "control-1" } }, { controlOwner: "" }, { controlStatus: "Active" },
    { effectivenessRating: "Unknown" }, { reviewDate: "2026-13-01" },
  ]) assert.throws(() => parseWritableControlImplementationFields(input), /invalid/i, JSON.stringify(input));
});

test("Assessment parser owns its exact metadata allowlist and validates ratings, enums, and dates", () => {
  const writable = {
    summary: "Summary",
    overallRating: "Critical",
    overallControlEffectiveness: "Not Assessed",
    recommendationsSummary: "Recommendations",
    overallRiskRationale: "Rationale",
    nextReviewDate: "2027-08-30",
  };
  assert.deepEqual(parseWritableAssessmentFields(writable), writable);
  for (const field of ["documentId", "id", "assessmentNumber", "assessmentStatus", "assessmentRequest", "risks", "generatedBy", "generatedDate", "reviewedBy", "approvedBy", "approvalDate", "assessmentDate", "createdAt", "updatedAt"]) {
    assert.throws(() => parseWritableAssessmentFields({ [field]: "hostile" }), /invalid/i, field);
  }
  for (const input of [
    { overallRating: "Very High" }, { overallControlEffectiveness: "Unknown" }, { nextReviewDate: "2026-02-30" }, { summary: null },
  ]) assert.throws(() => parseWritableAssessmentFields(input), /invalid/i, JSON.stringify(input));
});

test("all writable parsers reject workflow, release, parent, identity, and audit ownership", () => {
  const hostileFields = [
    "documentId", "id", "assessmentNumber", "riskNumber", "assessment", "assessmentRequest", "risk", "risks",
    "controlImplementations", "assessmentStatus", "requestStatus", "generatedBy", "generatedDate", "reviewedBy",
    "approvedBy", "approvalDate", "assessmentDate", "createdAt", "updatedAt", "publishedAt",
  ];
  for (const parse of [parseWritableAssessmentFields, parseWritableRiskFields, parseWritableControlImplementationFields]) {
    for (const field of hostileFields) {
      assert.throws(() => parse({ [field]: field === "id" ? 1 : "hostile" }), /invalid/i, field);
    }
  }
});

/*
 * Phase 17.1 (D-07; research Pitfall 2; T-17.1-11): every call of withMutableAssessmentMutation in apps/backend/src
 * that can take the accepted-edit transition names its edit, so no content path skips the review's withdrawal. The type
 * requires it; this scan proves no caller reaches around the type, and lists exactly the callers there are.
 */
function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return entry.isFile() && entry.name.endsWith(".ts") ? [full] : [];
  });
}

/* The argument text of each call of `name` in `source`: from its opening parenthesis to the one that closes it. */
function callArguments(source: string, name: string): string[] {
  const calls: string[] = [];
  const pattern = new RegExp(`(?<!function )${name}(<[^>(]*>)?\\(`, "g");
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    let depth = 0;
    let end = match.index + match[0].length - 1;
    for (; end < source.length; end += 1) {
      if (source[end] === "(") depth += 1;
      else if (source[end] === ")" && --depth === 0) break;
    }
    calls.push(source.slice(match.index + match[0].length, end));
  }
  return calls;
}

test("every caller of withMutableAssessmentMutation that can take the accepted-edit transition passes editDescriptor (D-07, Pitfall 2)", () => {
  const sourceRoot = path.resolve(__dirname, "..", "..", "..", "src");
  const callers = new Map<string, number>();
  for (const file of sourceFiles(sourceRoot)) {
    const source = readFileSync(file, "utf8");
    for (const args of callArguments(source, "withMutableAssessmentMutation")) {
      const relative = path.relative(sourceRoot, file).split(path.sep).join("/");
      callers.set(relative, (callers.get(relative) ?? 0) + 1);
      if (/transition:\s*"none"/.test(args)) continue;
      assert.match(args, /\beditDescriptor:/, `A_CALLER_NAMES_NO_EDIT_${relative}`);
    }
  }
  assert.deepEqual(Object.fromEntries([...callers].sort(([left], [right]) => left.localeCompare(right))), {
    "api/csrm-assessment/services/ai-proposal-decisions.ts": 1,
    // Phase 17.1 (17.1-05): Mark reviewed, its Undo and asking a colleague, each `transition: "none"` (a review is no edit);
    // 17.1-07's "Submit final assessment" runs through the same wrapper (withAssignedAnalystAct), so the count holds.
    "api/csrm-assessment/services/assessment-review.ts": 1,
    "api/csrm-assessment/services/assessment-workflow.ts": 1,
    // Phase 17.1 (17.1-06): the executive approver batch, accepted-edit only when an item applied, with its descriptor.
    "api/csrm-assessment/services/executive-approvers.ts": 1,
    "api/csrm-assessment/services/response-decisions.ts": 1,
    "api/csrm-assessment/services/risk-owner-nomination.ts": 1,
    "api/csrm-control-implementation/services/control-implementation-workflow.ts": 3,
    "api/csrm-risk/services/risk-curation.ts": 2,
    "api/csrm-risk/services/risk-workflow.ts": 2,
    // Phase 18 (18-07): the risk table's bulk save and the import commit through it, accepted-edit only when the act
    // changed something, with its descriptor.
    "csrm/risk-table/risk-changes.ts": 1,
  }, "THE_CALLERS_OF_THE_WRAPPER_CHANGED");
});

/* Phase 22 (22-14 Task 4; ruling 17): the registry names why a retry is refused, before and after the job runs. */
test("draft registry names why a retry is refused: ASSESSMENT_DRAFT_IN_PROGRESS for a queued or running job, ASSESSMENT_STARTED for a completed one", async () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const registry = createAssessmentDraftRegistry({
    createJobId: () => "draft-reasons",
    execute: async () => { await gate; return { assessmentId: "assessment-reasons" }; },
  });
  const refusedWith = (reason: string) => (error: unknown) =>
    error instanceof AssessmentDraftRegistryError && error.status === 409 && (error as { reason?: unknown }).reason === reason;
  registry.enqueue({ questionnaireId: "questionnaire-reasons", initiatingAnalystDocumentId: analyst.documentId, providerName: "provider", providerVersion: "1" });
  assert.equal(registry.get("draft-reasons", analyst).status, "queued");
  assert.throws(() => registry.retry("draft-reasons", analyst), refusedWith("ASSESSMENT_DRAFT_IN_PROGRESS"), "QUEUED_RETRY_REASON");
  await tick();
  assert.equal(registry.get("draft-reasons", analyst).status, "running");
  assert.throws(() => registry.retry("draft-reasons", analyst), refusedWith("ASSESSMENT_DRAFT_IN_PROGRESS"), "RUNNING_RETRY_REASON");
  release();
  await tick();
  assert.equal(registry.get("draft-reasons", analyst).status, "completed");
  assert.throws(() => registry.retry("draft-reasons", analyst), refusedWith("ASSESSMENT_STARTED"), "COMPLETED_RETRY_REASON");
});
