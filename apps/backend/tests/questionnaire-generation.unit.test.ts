import assert from "node:assert/strict";
import test from "node:test";

import { deterministicQuestionnaireGenerationProvider } from "../src/api/csrm-questionnaire/services/deterministic-questionnaire-generation-provider";
import { AiJobError } from "../src/csrm/ai/ai-jobs";
import { aiJobQuery } from "./helpers/ai-job-rows";
import { parseQuestionnaireGenerationProposal } from "../src/api/csrm-questionnaire/services/questionnaire-generation-provider";
import { generateQuestionnaireNumber } from "../src/api/csrm-questionnaire/services/questionnaire-number";
import { questionnaireContextFixture } from "./helpers/questionnaire-context-fixture";
import {
  MAX_ACTIVE_GENERATION_REQUEST_IDS,
  QuestionnaireGenerationCapacityError,
  activeQuestionnaireGenerationRequestIds,
  assertActiveGenerationCapacity,
  getQuestionnaireGenerationJob,
  hasQuestionnaireAnswerEvidence,
  latestQuestionnaireGenerationFailureCode,
  persistGeneratedQuestionnaire,
} from "../src/api/csrm-questionnaire/services/questionnaire-generation-workflow";

test("questionnaire generation validates deterministic contextual proposals", async () => {
  const proposal = await deterministicQuestionnaireGenerationProvider.generate(questionnaireContextFixture({ businessPurpose: "pay employees", thirdPartyDetails: "Hosted provider" }));
  assert.equal(parseQuestionnaireGenerationProposal(proposal).questions.length, 7);
  assert.ok(proposal.questions.every((question) => typeof question.helpText === "string" && question.helpText.length > 0));
  assert.deepEqual(proposal.questions.map((question) => question.options.questionKey), ["security-objectives", "business-criticality", "third-party-involvement", "third-party-details", "regulatory-obligations", "asset-protection", "recovery-tested"]);
  assert.ok(proposal.questions.some((question) => question.options.required === false));
  assert.throws(() => parseQuestionnaireGenerationProposal({ ...proposal, unknown: true }), /invalid/);
  assert.match(generateQuestionnaireNumber(new Date("2026-09-03T00:00:00.000Z")), /^QNR-2026-/);
});

/*
 * WR-105 (G-3) and walk D12: the deterministic questionnaire writes its own text. It echoes no Requestor text into the
 * questions, title or description the run's proposal keeps (only the request's business criticality, a closed value,
 * and the selected asset's name, reference data), and it ends every sentence with one mark of its own.
 */
test("the deterministic questionnaire echoes no Requestor text and punctuates its own sentences", async () => {
  const SENTINEL = "SENTINEL-REQUESTOR-TEXT";
  const fields = Object.fromEntries(["title", "description", "division", "businessUnit", "businessPurpose", "thirdPartyDetails", "regulatoryRequirements", "businessCriticality"]
    .map((field) => [field, `${SENTINEL} in ${field}.`]));
  const proposal = await deterministicQuestionnaireGenerationProvider.generate(questionnaireContextFixture({ ...fields, businessPurpose: `Pay employees on time (${SENTINEL}).` }));
  assert.ok(!JSON.stringify(proposal).includes(SENTINEL), "REQUESTOR_TEXT_ECHOED_BY_THE_DETERMINISTIC_QUESTIONNAIRE");
  const sentences = [proposal.title, proposal.description ?? "", ...proposal.questions.map((question) => question.questionText)];
  for (const sentence of sentences) assert.doesNotMatch(sentence, /[.?!]\s*[.?!]/, `DOUBLE_PUNCTUATION: ${sentence}`);
  for (const question of proposal.questions) assert.match(question.questionText, /[^.?!][?.]$/, question.questionText);
  const criticality = (value: string) => deterministicQuestionnaireGenerationProvider.generate(questionnaireContextFixture({ businessCriticality: value }))
    .then((generated) => generated.questions.find((question) => question.options.questionKey === "business-criticality")?.questionText);
  assert.equal(await criticality("High"), "Is the stated business criticality (High) right?");
  assert.equal((await deterministicQuestionnaireGenerationProvider.generate(questionnaireContextFixture())).questions.find((question) => question.options.questionKey === "asset-protection")?.questionText, "How is Payroll records protected?");
});

/*
 * D-18: the workflow widens the by-id read to every human Security Analyst from the policy's humanAnalyst fact,
 * never a constant, and projects who started the job, whether the viewer did, and whether the viewer may retry it.
 * Without the fact the read stays the initiator's alone (fail closed).
 */
function generationJobStrapi(jobs: Parameters<typeof aiJobQuery>[1]) {
  const documents = (uid: string) => ({
    findOne: async () => null,
    findMany: async () => (uid === "api::idambox-user.idambox-user" ? [{ documentId: "bob", displayName: "Bob Doe" }] : []),
    create: async () => ({ documentId: "created" }),
    update: async () => ({ documentId: "updated" }),
    delete: async () => undefined,
  });
  const chain = { select: () => chain, where: () => chain, forUpdate: () => chain, transacting: () => chain, execute: async <T>() => [] as T };
  const query = aiJobQuery("csrm-questionnaire-generation", jobs);
  return { documents, config: { get: () => undefined }, db: { query: () => query, transaction: async <T>(work: (context: { trx: unknown }) => Promise<T>) => work({ trx: {} }), queryBuilder: () => chain } };
}
const generationJob = (requestId: string, status: "pending" | "processing" | "completed" | "cancelled", overrides: Record<string, unknown> = {}) => ({
  jobId: `job-${requestId}`, key: requestId, by: "bob", status, ...overrides,
  data: { requestId, providerName: "provider", providerVersion: "1", replaceUnansweredQuestionnaire: false, instruction: null },
});

test("the by-id generation job read is open to every human analyst and names the analyst who started it", async () => {
  const strapi = generationJobStrapi([generationJob("request-viewers", "cancelled")]);
  const bob = { analystDocumentId: "bob", humanAnalyst: true };
  const second = { analystDocumentId: "second-analyst", humanAnalyst: true };
  const withoutFact = { analystDocumentId: "second-analyst", humanAnalyst: false };
  const read = (viewer: typeof bob) => getQuestionnaireGenerationJob({ strapi, jobId: "job-request-viewers", ...viewer }).catch((error: unknown) => error);

  const colleague = await read(second) as Record<string, unknown>;
  assert.equal(colleague instanceof Error, false, `A_HUMAN_ANALYST_WAS_REFUSED_THE_JOB: ${String(colleague)}`);
  assert.deepEqual([colleague.status, colleague.failureCode], ["failed", "QUESTIONNAIRE_GENERATION_FAILED"]);
  assert.deepEqual(colleague.initiatedBy, { documentId: "bob", displayName: "Bob Doe" }, "INITIATOR_NOT_NAMED");
  assert.equal(colleague.initiatedByViewer, false, "COLLEAGUE_READ_AS_THE_INITIATOR");
  assert.equal(colleague.canRetry, true, "COLLEAGUE_MAY_NOT_RETRY_A_FAILED_JOB");

  const own = await read(bob) as Record<string, unknown>;
  assert.equal(own.initiatedByViewer, true, "INITIATOR_NOT_TOLD_THEY_STARTED_IT");
  assert.equal(own.canRetry, true, "INITIATOR_MAY_NOT_RETRY_A_FAILED_JOB");

  const refused = await read(withoutFact);
  assert.ok(refused instanceof AiJobError && refused.status === 403, "THE_READ_WIDENED_WITHOUT_THE_HUMAN_ANALYST_FACT");
  const missing = await getQuestionnaireGenerationJob({ strapi, jobId: "lost-job", ...bob }).catch((error: unknown) => error);
  assert.ok(missing instanceof AiJobError && missing.status === 404);
});

/* D-21: the review queues bind the requests with a queued or running job as an id set; a finished job leaves it. */
test("the workflow exposes the active generation request ids and fails closed beyond its cap", async () => {
  const strapi = generationJobStrapi([generationJob("req-b", "processing"), generationJob("req-a", "pending"), generationJob("req-c", "completed"), generationJob("req-d", "cancelled", { failure: { code: "CONTEXT_TOO_LARGE", message: "Too large." } })]);
  assert.deepEqual(await activeQuestionnaireGenerationRequestIds(strapi), ["req-a", "req-b"], "SNAPSHOT_NOT_THE_SORTED_ACTIVE_REQUESTS");
  assert.deepEqual([await latestQuestionnaireGenerationFailureCode(strapi, "req-d"), await latestQuestionnaireGenerationFailureCode(strapi, "req-c"), await latestQuestionnaireGenerationFailureCode(strapi, "req-x")], ["CONTEXT_TOO_LARGE", null, null]);

  assert.equal(MAX_ACTIVE_GENERATION_REQUEST_IDS, 1_000);
  const atCap = Array.from({ length: MAX_ACTIVE_GENERATION_REQUEST_IDS }, (_, index) => `request-${index}`);
  assert.deepEqual(assertActiveGenerationCapacity(atCap), atCap, "SNAPSHOT_AT_CAP_REFUSED");
  assert.deepEqual(assertActiveGenerationCapacity([]), [], "EMPTY_SNAPSHOT_REFUSED");
  assert.throws(
    () => assertActiveGenerationCapacity([...atCap, "request-over-cap"]),
    QuestionnaireGenerationCapacityError,
    "SNAPSHOT_OVER_CAP_ACCEPTED",
  );
});

test("replacement guard preserves every requestor answer envelope", () => {
  assert.equal(hasQuestionnaireAnswerEvidence([{ answer: null }]), false);
  assert.equal(hasQuestionnaireAnswerEvidence([{ answer: { schemaVersion: 1, value: "  " } }]), false);
  assert.equal(hasQuestionnaireAnswerEvidence([{ answer: { schemaVersion: 1, value: [], state: "draft" } }]), true);
  assert.equal(hasQuestionnaireAnswerEvidence([{ answer: { schemaVersion: 1, value: ["cloud"] } }]), true);
  assert.equal(hasQuestionnaireAnswerEvidence([{ answer: { schemaVersion: 1, value: false } }]), true);
  assert.equal(hasQuestionnaireAnswerEvidence([{ answer: { schemaVersion: 1, value: null, state: "submitted" } }]), true);
});

test("oversized questionnaire context refuses before creating a run", async () => {
  let writes = 0;
  const request = { documentId: "request-oversized", requestStatus: "submitted", title: "Oversized", informationSystems: [], informationAssets: Array.from({ length: 101 }, (_, index) => ({ documentId: `asset-${index}`, name: `Asset ${index}` })) };
  const strapi = {
    documents: (uid: string) => ({ findOne: async () => uid.includes("assessment-request") ? request : null, findMany: async () => [], create: async () => { writes++; return { documentId: "created" }; }, update: async () => ({ documentId: "updated" }), delete: async () => undefined }),
    config: { get: () => undefined },
    db: { transaction: async <T>(work: (context: { trx: unknown }) => Promise<T>) => work({ trx: {} }), queryBuilder: () => { throw new Error("unexpected transaction"); } },
  };
  await assert.rejects(() => persistGeneratedQuestionnaire(strapi, "request-oversized", "analyst-1", false), (error: unknown) => (error as { code?: string }).code === "CONTEXT_TOO_LARGE");
  assert.equal(writes, 0);
});

/*
 * WR-104 (D-06): a request within every published limit whose run summary would pass the run record's 64 KB bound
 * (100 systems and 100 assets with long names in a non-Latin script) fails as CONTEXT_TOO_LARGE before any run is
 * created or the provider is called, not as a generic failure at the run.
 */
test("a context whose run summary would pass its bound refuses as too large before creating a run", async () => {
  let writes = 0;
  const name = (prefix: string, index: number) => `${prefix} ${index} ${"é".repeat(250)}`.slice(0, 255);
  const request = {
    documentId: "request-wide", requestStatus: "submitted", title: "Wide request",
    informationSystems: Array.from({ length: 100 }, (_, index) => ({ documentId: `system-${index}`, name: name("Système", index) })),
    informationAssets: Array.from({ length: 100 }, (_, index) => ({ documentId: `asset-${index}`, name: name("Données", index), dataClassification: "Internal" })),
  };
  const strapi = {
    documents: (uid: string) => ({ findOne: async () => uid.includes("assessment-request") ? request : null, findMany: async () => [], create: async () => { writes++; return { documentId: "created" }; }, update: async () => ({ documentId: "updated" }), delete: async () => undefined }),
    // The classification ceiling admits everything, so only the size can refuse it.
    config: { get: (key: string) => (key === "ai" ? { dataClassificationCeiling: "Critical Infrastructure Sensitive" } : undefined) },
    db: { transaction: async <T>(work: (context: { trx: unknown }) => Promise<T>) => work({ trx: {} }), queryBuilder: () => { throw new Error("unexpected transaction"); } },
  };
  await assert.rejects(() => persistGeneratedQuestionnaire(strapi, "request-wide", "analyst-1", false), (error: unknown) => (error as { code?: string }).code === "CONTEXT_TOO_LARGE", "SUMMARY_BOUND_NOT_CONTEXT_TOO_LARGE");
  assert.equal(writes, 0, "a run was created");
});

test("locked replacement refuses answered work before deleting question rows", async () => {
  let deleted = 0;
  const request = {
    documentId: "request-1",
    requestStatus: "submitted",
    title: "Payroll replacement",
    questionnaire: {
      documentId: "questionnaire-1",
      questions: [{ documentId: "question-1", answer: { schemaVersion: 1, value: "do not replace", state: "draft" } }],
    },
  };
  const documents = (uid: string) => ({
    findOne: async () => uid.includes("assessment-request") ? request : null,
    findMany: async () => [],
    create: async () => ({ documentId: "created" }),
    update: async () => ({ documentId: "updated" }),
    delete: async () => { deleted += 1; },
  });
  const chain = { select: () => chain, where: () => chain, forUpdate: () => chain, transacting: () => chain, execute: async <T>() => [] as T };
  const strapi = { documents, config: { get: () => undefined }, db: { transaction: async <T>(work: (context: { trx: unknown }) => Promise<T>) => work({ trx: {} }), queryBuilder: () => chain } };
  await assert.rejects(
    () => persistGeneratedQuestionnaire(strapi, "request-1", "analyst-1", true),
    /Answered questionnaires cannot be regenerated/,
  );
  assert.equal(deleted, 0);
});
