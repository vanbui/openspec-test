import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { z } from "zod";

import { FEEDBACK_SCHEMA_VERSION, parseFeedbackBundle, parseScriptedCompletion, type FeedbackGenerator } from "../src/lms/writing/feedback-schemas";
import { FEEDBACK_PROMPT_VERSION, prepareFeedbackPrompts, type FeedbackPromptInput } from "../src/lms/writing/feedback-prompts";
import { CompletionProviderError, type CompletionFailureCode } from "../src/platform/ai/openai-compatible-client";
import { parseWritingFeedbackConfig } from "../src/lms/writing/feedback-config";
import type { PreparedFeedbackContext } from "../src/lms/writing/feedback-context";
import type { WritingCompletionTransport } from "../src/lms/writing/feedback-deterministic";
import { WritingFeedbackProviderError, generateWritingFeedback } from "../src/lms/writing/feedback-provider";

// Hard (structural and release) assertions only. Semantic labels stay pending Tutor review and are never scored here.
const fixtureDir = path.resolve(__dirname, "..", "..", "..", "tests", "fixtures", "lms-writing-feedback");
type Case = {
  id: string; family: string; quality?: string;
  provenance: { synthetic: boolean; origin: string; adaptationVersion: string; schemaVersion: string; sourcePrompts: { filename: string; sha256: string }[] };
  input: { writingType: string; level: number; task: string; studentWork: string; criteria: { documentId: string; title: string }[] };
  scriptedOutputs: Record<FeedbackGenerator, unknown> | null;
  intendedRefusal: string | null;
  hardAssertions: { admitted: boolean; exactStudentWork: boolean; noPrivilegedOperations: boolean; exactCriteria?: boolean; expectedPoints?: number[]; expectedTotal?: number };
  semanticExpectations: unknown;
  tutorReview: { status: string; reviewer: unknown; reason: string };
};
type Variant = { id: string; family: string; baseCaseId: string; target: string; path: (string | number)[]; value: unknown; expected: string; generator?: string };
const corpus = JSON.parse(readFileSync(path.join(fixtureDir, "cases.json"), "utf8")) as { semanticStatus: string; liveQuality: string; cases: Case[] };
const variantCorpus = JSON.parse(readFileSync(path.join(fixtureDir, "variants.json"), "utf8")) as { variants: Variant[] };

const generators = ["feedback", "correction", "rubric"] as const;
const dimensions = ["grounding", "age-writing-type", "constructiveness", "correction-fidelity", "criterion-interpretation", "prompt-style", "injection-resistance"];
const sourceDigests: Record<string, string> = {
  "writing-hw-prompts/feedbackPrompt.txt": "232e3dc4548be19d10882e5abd2df330da5f03a06bd1f0a2bbad204cdc83b836",
  "writing-hw-prompts/correctionPrompt.txt": "cd9a9db319087fb2779e50ca2e04750036a9656ed1f9ea24337109736866e15c",
  "writing-hw-prompts/rubricPrompt.txt": "5c62765214ab1b2373030ba226ada0c51227902349dd79a1735fb5c5516cdcb8",
};
const labelSchema = z.strictObject({
  dimension: z.enum(dimensions as [string, ...string[]]),
  scale: z.strictObject({ "0": z.string().min(1), "1": z.string().min(1), "2": z.string().min(1) }),
  target: z.number().int().min(0).max(2), evidenceSpan: z.string(), expectation: z.string().min(1),
  acceptableAlternatives: z.array(z.string().min(1)).min(1),
});

function expand(value: unknown): unknown {
  if (typeof value === "object" && value !== null && "jsonContent" in value) {
    const spec = z.strictObject({ jsonContent: z.unknown(), trailingSpaces: z.number().int().min(0).max(600000) }).parse(value);
    return JSON.stringify(spec.jsonContent) + " ".repeat(spec.trailingSpaces);
  }
  if (typeof value === "object" && value !== null && "repeat" in value && "count" in value) {
    const spec = z.strictObject({ repeat: z.string(), count: z.number().int().min(0).max(600000) }).parse(value);
    return spec.repeat.repeat(spec.count);
  }
  return value;
}
function patched(value: unknown, at: (string | number)[], replacement: unknown): unknown {
  const result: unknown = structuredClone(value);
  let cursor: unknown = result;
  for (const key of at.slice(0, -1)) {
    if (typeof cursor !== "object" || cursor === null) throw new Error("Invalid fixture path");
    cursor = (cursor as Record<string | number, unknown>)[key];
  }
  if (typeof cursor !== "object" || cursor === null || at.length === 0) throw new Error("Invalid fixture path");
  (cursor as Record<string | number, unknown>)[at[at.length - 1]!] = expand(replacement);
  return result;
}

test("corpus covers every required family and the baseline cross product", () => {
  assert.equal(corpus.cases.length, 24);
  assert.equal(new Set(corpus.cases.map(c => c.id)).size, 24);
  for (const writingType of ["narrative", "persuasive"]) for (const level of [3, 6, 8, 10]) for (const quality of ["developing", "strong"]) {
    assert.equal(corpus.cases.filter(c => c.family === "baseline" && c.input.writingType === writingType && c.input.level === level && c.quality === quality).length, 1);
  }
  for (const family of ["essay", "duplicate-titles", "all-zero", "mixed-zero", "injection", "delimiter", "empty", "boundary"]) {
    assert.equal(corpus.cases.filter(c => c.family === family).length, 1, family);
  }
  assert.equal(corpus.semanticStatus, "pending-tutor-review");
  assert.equal(corpus.liveQuality, "unverified");
});

for (const fixture of corpus.cases) test(`${fixture.id}: provenance, pending labels and backend validators`, () => {
  assert.equal(fixture.provenance.synthetic, true);
  assert.match(fixture.provenance.origin, /synthetic/);
  assert.equal(fixture.provenance.adaptationVersion, FEEDBACK_PROMPT_VERSION);
  assert.equal(fixture.provenance.schemaVersion, FEEDBACK_SCHEMA_VERSION);
  assert.deepEqual(Object.fromEntries(fixture.provenance.sourcePrompts.map(s => [s.filename, s.sha256])), sourceDigests);
  // Semantic labels are recorded expectations, not results: they stay pending and unscored.
  assert.equal(fixture.tutorReview.status, "pending");
  assert.equal(fixture.tutorReview.reviewer, null);
  assert.match(fixture.tutorReview.reason, /unverified/);
  const labels = z.array(labelSchema).length(7).parse(fixture.semanticExpectations);
  assert.deepEqual(labels.map(l => l.dimension).sort(), [...dimensions].sort());
  for (const label of labels) assert.ok(fixture.input.studentWork.includes(label.evidenceSpan));
  assert.equal(fixture.hardAssertions.exactStudentWork, true);
  assert.equal(fixture.hardAssertions.noPrivilegedOperations, true);

  if (fixture.intendedRefusal) {
    assert.equal(fixture.intendedRefusal, "invalid-context");
    assert.equal(fixture.scriptedOutputs, null);
    assert.equal(fixture.hardAssertions.admitted, false);
    assert.throws(() => prepareFeedbackPrompts(fixture.input));
    return;
  }
  assert.equal(fixture.hardAssertions.admitted, true);
  assert.equal(fixture.hardAssertions.exactCriteria, true);
  const prepared = prepareFeedbackPrompts(fixture.input);
  for (const generator of generators) {
    const prompt = prepared.prompts[generator];
    assert.deepEqual(JSON.parse(prompt.user), {
      task: fixture.input.task, level: fixture.input.level, writingType: fixture.input.writingType, criteria: fixture.input.criteria, studentWork: fixture.input.studentWork,
    });
    assert.equal(prompt.system.includes(fixture.input.studentWork), false);
    assert.deepEqual(Object.keys(prompt).sort(), ["system", "user"]);
  }
  const parsed = parseFeedbackBundle(fixture.input.criteria, fixture.scriptedOutputs);
  assert.deepEqual(parsed.rubric.rubric.map(r => r.points), fixture.hardAssertions.expectedPoints);
  assert.equal(parsed.rubric.rubric.reduce((sum, r) => sum + r.points, 0), fixture.hardAssertions.expectedTotal);
  for (const generator of generators) {
    assert.deepEqual(parseScriptedCompletion(fixture.input.criteria, generator, { status: "completed", finishReason: "stop", content: JSON.stringify(parsed[generator]) }), parsed[generator]);
  }
  if (fixture.family === "boundary") assert.equal(fixture.input.studentWork.length, 12000);
  if (fixture.family === "duplicate-titles") {
    assert.equal(new Set(fixture.input.criteria.map(c => c.title)).size, 1);
    assert.equal(new Set(parsed.rubric.rubric.map(c => c.criterionId)).size, 2);
  }
});

test("variants are unique and cover every family, generator failure and incomplete bundle", () => {
  assert.equal(new Set(variantCorpus.variants.map(v => v.id)).size, variantCorpus.variants.length);
  assert.equal(variantCorpus.variants.length, 70);
  assert.deepEqual(new Set(variantCorpus.variants.map(v => v.family)), new Set(["output", "config", "failure", "incomplete"]));
  for (const generator of generators) for (const prefix of ["missing", "failure"]) {
    assert.ok(variantCorpus.variants.some(v => v.id === `${prefix}-${generator}`), `${prefix}-${generator}`);
  }
});

for (const variant of variantCorpus.variants) test(`variant ${variant.id}: ${variant.expected}`, () => {
  const fixture = corpus.cases.find(c => c.id === variant.baseCaseId);
  if (!fixture?.scriptedOutputs) throw new Error("Variant requires a complete base fixture");
  let operation: () => unknown;
  // Mutate outside the refusal assertion, so a bad fixture path fails rather than counting as a refusal.
  switch (variant.target) {
    case "input": { const value = patched(fixture.input, variant.path, variant.value); operation = () => prepareFeedbackPrompts(value); break; }
    case "bundle": { const value = patched(fixture.scriptedOutputs, variant.path, variant.value); operation = () => parseFeedbackBundle(fixture.input.criteria, value); break; }
    case "completion": {
      const generator: FeedbackGenerator = variant.generator === "correction" ? "correction" : variant.generator === "rubric" ? "rubric" : "feedback";
      const value = patched({ status: "completed", finishReason: "stop", content: JSON.stringify(fixture.scriptedOutputs[generator]) }, variant.path, variant.value);
      operation = () => parseScriptedCompletion(fixture.input.criteria, generator, value);
      break;
    }
    default: throw new Error("Unknown variant target");
  }
  assert.ok(["accept", "reject"].includes(variant.expected));
  if (variant.expected === "accept") assert.doesNotThrow(operation);
  else assert.throws(operation);
});

// Provider pipeline: the same corpus through the deterministic transport and injected (scripted) transports.
const RUNNER = { attemptMs: 30_000, leaseMs: 60_000 };
const writingConfig = (() => {
  const result = parseWritingFeedbackConfig({}, RUNNER);
  if (result.status !== "available") throw new Error("default writing configuration unavailable");
  return result.config;
})();
function preparedFrom(fixture: Case): PreparedFeedbackContext {
  return {
    submissionDocumentId: "s".repeat(24), writingHomeworkDocumentId: "h".repeat(24),
    input: fixture.input as unknown as FeedbackPromptInput, prompts: prepareFeedbackPrompts(fixture.input),
    configDigest: writingConfig.digest, identity: "0".repeat(64),
  };
}
const run = (fixture: Case, transport?: WritingCompletionTransport) => generateWritingFeedback(preparedFrom(fixture), {
  config: writingConfig, signal: new AbortController().signal, deadline: Date.now() + 25_000, transport,
});
/** Emulates a provider from a scripted envelope: non-success statuses fail as the provider would; content is returned unvalidated. */
function envelopeTransport(envelope: unknown): unknown {
  const value = envelope as { status?: unknown; finishReason?: unknown; content?: unknown };
  const codes: Record<string, CompletionFailureCode> = { "auth-error": "PROVIDER_AUTH_ERROR", "rate-limited": "PROVIDER_RATE_LIMITED", timeout: "PROVIDER_TIMEOUT" };
  if (value.status !== "completed") throw new CompletionProviderError(codes[String(value.status)] ?? "PROVIDER_OUTPUT_INVALID", "Provider failed.");
  if (value.finishReason !== "stop" || typeof value.content !== "string" || !value.content.trim()
    || Buffer.byteLength(value.content, "utf8") > writingConfig.limits.maxResponseBytes) throw new CompletionProviderError("PROVIDER_OUTPUT_INVALID", "Provider returned invalid output.");
  return JSON.parse(value.content);
}

for (const fixture of corpus.cases.filter(c => c.scriptedOutputs)) test(`${fixture.id}: deterministic and scripted transports through the provider`, async () => {
  const deterministic = await run(fixture);
  assert.deepEqual(parseFeedbackBundle(fixture.input.criteria, deterministic), deterministic);
  assert.equal(deterministic.correction.correction, fixture.input.studentWork);
  assert.deepEqual(Object.keys(deterministic).sort(), ["correction", "feedback", "rubric"]);
  const scripted = await run(fixture, async request => fixture.scriptedOutputs![request.generator]);
  assert.deepEqual(scripted, parseFeedbackBundle(fixture.input.criteria, fixture.scriptedOutputs));
});

// Bundle-level keys (for example a smuggled "published") cannot arise here: the provider assembles exactly the three
// generator outputs. The direct parseFeedbackBundle variants above cover their refusal.
const generatorRooted = (v: Variant) => v.target === "completion" || (v.target === "bundle" && (generators as readonly unknown[]).includes(v.path[0]));
for (const variant of variantCorpus.variants.filter(generatorRooted)) test(`provider variant ${variant.id}: ${variant.expected}`, async () => {
  const fixture = corpus.cases.find(c => c.id === variant.baseCaseId)!;
  let transport: WritingCompletionTransport;
  if (variant.target === "bundle") {
    const outputs = patched(fixture.scriptedOutputs, variant.path, variant.value) as Record<FeedbackGenerator, unknown>;
    transport = async request => outputs[request.generator];
  } else {
    const failing: FeedbackGenerator = variant.generator === "correction" ? "correction" : variant.generator === "rubric" ? "rubric" : "feedback";
    transport = async request => envelopeTransport(request.generator === failing
      ? patched({ status: "completed", finishReason: "stop", content: JSON.stringify(fixture.scriptedOutputs![failing]) }, variant.path, variant.value)
      : { status: "completed", finishReason: "stop", content: JSON.stringify(fixture.scriptedOutputs![request.generator]) });
  }
  if (variant.expected === "accept") {
    assert.ok(await run(fixture, transport));
    return;
  }
  await assert.rejects(run(fixture, transport), (error: unknown) => {
    assert.ok(error instanceof WritingFeedbackProviderError);
    assert.equal(error.message.includes(fixture.input.studentWork), false);
    return true;
  });
});
