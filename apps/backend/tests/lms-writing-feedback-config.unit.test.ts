import assert from "node:assert/strict";
import test from "node:test";

import aiConfig from "../config/ai";
import { DETERMINISTIC_WRITING_MODELS, parseWritingFeedbackConfig, writingDeadlineFits, type WritingFeedbackConfig } from "../src/lms/writing/feedback-config";
import { FEEDBACK_LIMITS } from "../src/lms/writing/feedback-schemas";

const RUNNER = { attemptMs: 30_000, leaseMs: 60_000 };
const available = (raw: unknown, runner = RUNNER): WritingFeedbackConfig => {
  const result = parseWritingFeedbackConfig(raw, runner);
  assert.equal(result.status, "available", JSON.stringify(result));
  return (result as { config: WritingFeedbackConfig }).config;
};
const unavailable = (raw: unknown, reason = "invalid-config", runner = RUNNER) =>
  assert.deepEqual(parseWritingFeedbackConfig(raw, runner), { status: "unavailable", reason });
const remote = (patch: Record<string, unknown> = {}) => ({
  provider: "openai-compatible", baseURL: "https://writing.example.test/v1", apiKey: "test-key", contextWindowTokens: "128000",
  feedback: { model: "writer-a" }, correction: { model: "writer-b" }, rubric: { model: "writer-c" }, ...patch,
});

/** The real config/ai.ts factory over a controlled environment (Strapi's env helper semantics). */
function strapiConfig(environment: Record<string, string>) {
  const read = (key: string, fallback?: unknown) => environment[key] ?? fallback;
  const env = Object.assign(read, {
    bool: (key: string, fallback: boolean) => (environment[key] === undefined ? fallback : environment[key] === "true"),
    int: (key: string, fallback: number) => (environment[key] === undefined ? fallback : Number.parseInt(environment[key]!, 10)),
  });
  return (aiConfig as unknown as (params: { env: typeof env }) => Record<string, unknown>)({ env });
}

test("with nothing configured, writing is deterministic with the version-one defaults", () => {
  const config = available(strapiConfig({}).writingFeedback);
  assert.equal(config.provider, "deterministic");
  assert.equal(config.baseURL, undefined);
  assert.equal(config.apiKey, undefined);
  assert.equal(config.requestTimeoutMs, 20_000);
  assert.deepEqual({ ...config.limits }, { ...FEEDBACK_LIMITS });
  assert.deepEqual(Object.fromEntries(Object.entries(config.generators).map(([k, v]) => [k, { ...v }])), {
    feedback: { model: DETERMINISTIC_WRITING_MODELS.feedback, temperature: 0, maxOutputTokens: 2_000 },
    correction: { model: DETERMINISTIC_WRITING_MODELS.correction, temperature: 0, maxOutputTokens: 8_000 },
    rubric: { model: DETERMINISTIC_WRITING_MODELS.rubric, temperature: 0, maxOutputTokens: 2_000 },
  });
  assert.equal(config.structuredOutputMode, true);
  assert.equal(config.reasoningEffort, "");
  assert.equal(config.completionTranscriptDiagnostics, false);
  assert.match(config.digest, /^[a-f0-9]{64}$/);
  assert.equal(Object.isFrozen(config), true);
  assert.equal(Object.isFrozen(config.generators.rubric), true);
});

test("CSRM settings are unchanged and never feed the writing namespace", () => {
  const csrm = {
    CSRM_AI_PROVIDER: "openai-compatible", CSRM_AI_ASSESSMENT_BASE_URL: "https://csrm.example.test/v1", CSRM_AI_ASSESSMENT_API_KEY: "csrm-key",
    CSRM_AI_ASSESSMENT_MODEL: "csrm-model", CSRM_AI_COMPLETION_TRANSCRIPT_DIAGNOSTICS: "true", CSRM_AI_REASONING_EFFORT: "high",
  };
  const config = strapiConfig(csrm);
  assert.equal(config.requestTimeoutMs, 60000);
  assert.deepEqual(config.assessmentDraft, { baseURL: "https://csrm.example.test/v1", apiKey: "csrm-key", model: "csrm-model", maxOutputTokens: 8000 });
  assert.deepEqual(config.questionnaireGeneration, { baseURL: undefined, apiKey: "", model: undefined, maxOutputTokens: 16000 });
  assert.equal(config.completionTranscriptDiagnostics, true);
  const writing = available(config.writingFeedback);
  assert.equal(writing.provider, "deterministic");
  assert.equal(writing.completionTranscriptDiagnostics, false);
  assert.equal(writing.reasoningEffort, "");
  assert.equal(JSON.stringify(writing).includes("csrm"), false);
});

test("each LMS_AI_WRITING_* variable maps to its own setting", () => {
  const config = available(strapiConfig({
    LMS_AI_WRITING_PROVIDER: "openai-compatible", LMS_AI_WRITING_BASE_URL: "https://writing.example.test/v1", LMS_AI_WRITING_API_KEY: "k",
    LMS_AI_WRITING_CONTEXT_WINDOW_TOKENS: "64000", LMS_AI_WRITING_REQUEST_TIMEOUT_MS: "15000", LMS_AI_WRITING_MAX_STUDENT_CHARS: "8000",
    LMS_AI_WRITING_MAX_ASSEMBLED_PROMPT_CHARS: "30000", LMS_AI_WRITING_MAX_FEEDBACK_CHARS: "4000", LMS_AI_WRITING_MAX_CORRECTION_CHARS: "50000",
    LMS_AI_WRITING_MAX_CRITERIA: "20", LMS_AI_WRITING_MAX_RESPONSE_BYTES: "100000",
    LMS_AI_WRITING_FEEDBACK_MODEL: "m-f", LMS_AI_WRITING_CORRECTION_MODEL: "m-c", LMS_AI_WRITING_RUBRIC_MODEL: "m-r",
    LMS_AI_WRITING_FEEDBACK_TEMPERATURE: "0.7", LMS_AI_WRITING_CORRECTION_TEMPERATURE: "0", LMS_AI_WRITING_RUBRIC_TEMPERATURE: "2",
    LMS_AI_WRITING_FEEDBACK_MAX_OUTPUT_TOKENS: "1500", LMS_AI_WRITING_CORRECTION_MAX_OUTPUT_TOKENS: "6000", LMS_AI_WRITING_RUBRIC_MAX_OUTPUT_TOKENS: "500",
  }).writingFeedback);
  assert.equal(config.provider, "openai-compatible");
  assert.equal(config.baseURL, "https://writing.example.test/v1");
  assert.equal(config.apiKey, "k");
  assert.equal(config.contextWindowTokens, 64_000);
  assert.equal(config.requestTimeoutMs, 15_000);
  assert.deepEqual([config.limits.maxStudentChars, config.limits.maxAssembledPromptChars, config.limits.maxFeedbackChars, config.limits.maxCorrectionChars, config.limits.maxCriteria, config.limits.maxResponseBytes],
    [8_000, 30_000, 4_000, 50_000, 20, 100_000]);
  assert.deepEqual({ ...config.generators.feedback }, { model: "m-f", temperature: 0.7, maxOutputTokens: 1_500 });
  assert.deepEqual({ ...config.generators.correction }, { model: "m-c", temperature: 0, maxOutputTokens: 6_000 });
  assert.deepEqual({ ...config.generators.rubric }, { model: "m-r", temperature: 2, maxOutputTokens: 500 });
});

test("unknown provider values and malformed numbers make writing unavailable, never remote", () => {
  for (const provider of ["openai", "OPENAI-COMPATIBLE", " deterministic", "remote"]) unavailable({ provider });
  for (const value of ["20000.0", "2e4", "0x10", " 100", "100 ", "-1", "NaN", "Infinity", "12abc", "   "]) unavailable({ requestTimeoutMs: value });
  unavailable({ requestTimeoutMs: "99" });
  unavailable({ requestTimeoutMs: "20001" });
  unavailable({ maxStudentChars: "12001" });
  unavailable({ maxAssembledPromptChars: "48001" });
  unavailable({ maxFeedbackChars: "12001" });
  unavailable({ maxCorrectionChars: "100001" });
  unavailable({ maxCriteria: "101" });
  unavailable({ maxResponseBytes: "524289" });
  unavailable({ maxCriteria: "0" });
  unavailable({ feedback: { maxOutputTokens: "2001" } });
  unavailable({ correction: { maxOutputTokens: "8001" } });
  unavailable({ rubric: { maxOutputTokens: "2001" } });
  for (const temperature of ["2.01", "-0.1", "NaN", "Infinity", "1e0", ".5", "1."]) unavailable({ feedback: { temperature } });
  unavailable({ provider: 42 });
});

test("lowering a limit is allowed and changes the digest", () => {
  const base = available({});
  const lowered = available({ maxFeedbackChars: "500", correction: { temperature: "0.25" } });
  assert.equal(lowered.limits.maxFeedbackChars, 500);
  assert.equal(lowered.generators.correction.temperature, 0.25);
  assert.notEqual(lowered.digest, base.digest);
  assert.equal(available({}).digest, base.digest);
});

test("remote needs an explicit endpoint, capacity and every model; credentials never enter the digest", () => {
  const config = available(remote());
  assert.equal(config.contextWindowTokens, 128_000);
  assert.equal(JSON.stringify({ ...config, apiKey: undefined }).includes("test-key"), false);
  assert.equal(available(remote({ apiKey: "rotated-key" })).digest, config.digest);
  assert.notEqual(available(remote({ baseURL: "https://other.example.test/v1" })).digest, config.digest);
  assert.notEqual(available(remote({ rubric: { model: "writer-d" } })).digest, config.digest);
  unavailable(remote({ baseURL: undefined }));
  unavailable(remote({ contextWindowTokens: undefined }));
  unavailable(remote({ contextWindowTokens: "1000001" }));
  unavailable(remote({ rubric: {} }));
  unavailable(remote({ feedback: { model: "  " } }));
  for (const baseURL of ["ftp://writing.example.test", "http://writing.example.test/v1", "https://user:pass@writing.example.test/v1",
    "https://writing.example.test/v1?key=x", "https://writing.example.test/v1#frag", "https://writing.example.test/v1?", "not a url"]) unavailable(remote({ baseURL }));
  // Plain HTTP and an empty key only for an explicitly local loopback service.
  assert.equal(available(remote({ baseURL: "http://127.0.0.1:8000/v1", apiKey: "" })).apiKey, "");
  assert.equal(available(remote({ baseURL: "http://localhost:8000/v1", apiKey: undefined })).apiKey, "");
  unavailable(remote({ apiKey: "" }));
});

test("deterministic mode needs no endpoint or key and still validates the same bounds", () => {
  const config = available({ provider: "deterministic", baseURL: "not checked", apiKey: "ignored" });
  assert.equal(config.baseURL, undefined);
  assert.equal(config.apiKey, undefined);
  unavailable({ provider: "deterministic", maxResponseBytes: "524289" });
});

test("the provider deadline plus settlement allowance must fit the effective attempt and lease", () => {
  assert.equal(writingDeadlineFits(20_000, RUNNER), true);
  assert.equal(writingDeadlineFits(20_000, { attemptMs: 24_999, leaseMs: 60_000 }), false);
  assert.equal(writingDeadlineFits(20_000, { attemptMs: 300_000, leaseMs: 400_000 }), true, "the writing handler caps the attempt at 30000");
  assert.equal(writingDeadlineFits(1_000, { attemptMs: 30_000, leaseMs: 30_000 }), false);
  unavailable({}, "deadline-does-not-fit", { attemptMs: 20_000, leaseMs: 60_000 });
  assert.equal(available({ requestTimeoutMs: "15000" }, { attemptMs: 20_000, leaseMs: 60_000 }).requestTimeoutMs, 15_000);
});
