import assert from "node:assert/strict";
import test from "node:test";

import { parseWritingFeedbackConfig, type WritingFeedbackConfig } from "../src/lms/writing/feedback-config";
import { parseFeedbackContext } from "../src/lms/writing/feedback-context";
import type { WritingCompletionRequest } from "../src/lms/writing/feedback-deterministic";
import { runWritingFeedbackAttempt, type AttemptDependencies, type AttemptObservation } from "../src/lms/writing/feedback-generation";
import type { WritingFeedbackPayload } from "../src/lms/writing/feedback-payload";
import type { CompletionResult } from "../src/lms/writing/feedback-completion";

const id = (c: string) => c.repeat(24);
const ESSAY = "Private learner essay that must not leave the attempt.";
const config = (() => {
  const result = parseWritingFeedbackConfig({}, { attemptMs: 30_000, leaseMs: 60_000 });
  if (result.status !== "available") throw new Error("config");
  return result.config as WritingFeedbackConfig;
})();
const prepared = parseFeedbackContext({
  submission: { documentId: id("s"), submissionText: ESSAY, submissionStatus: "SUBMITTED", published: false, releasedAt: null,
    writingHomework: { documentId: id("h"), writingType: "narrative", promptText: "Write about a pet.", promptImage: null,
      criteria: [{ documentId: id("a"), name: "Ideas", tiers: [{ points: 0, description: "None" }, { points: 2, description: "Some" }] }],
      module: { documentId: id("m"), lmsClass: { documentId: id("l"), subjectLevel: { documentId: id("u"), level: { documentId: id("v"), value: 5 } } } } } },
  settings: { feedbackPrompt: "F {level}", correctionPrompt: "C", rubricPrompt: "R {rubricCriteria}" },
}, { configDigest: config.digest, limits: config.limits });
const payload: WritingFeedbackPayload = { submissionDocumentId: id("s"), actorDocumentId: id("t"), intent: "1".repeat(64),
  inputDigest: "2".repeat(64), configDigest: config.digest, adaptationVersion: 1, schemaVersion: 1 };
const authority = { id: 7, generation: 1, leaseOwner: "00000000-0000-4000-8000-000000000000" };
const outputs: Record<string, unknown> = { feedback: { feedback: "Kind." }, correction: { correction: ESSAY }, rubric: { rubric: [{ criterionId: id("a"), points: 2 }] } };

type Deferred = { resolve: (value: unknown) => void; reject: (error: unknown) => void; request: WritingCompletionRequest };
/** A transport whose calls stay pending until the test settles them; records every start and abort. */
function deferredTransport() {
  const calls: Deferred[] = [];
  const aborted: string[] = [];
  let notify: (() => void) | undefined;
  const allStarted = new Promise<void>(resolve => { notify = resolve; });
  const transport = (request: WritingCompletionRequest) => new Promise<unknown>((resolve, reject) => {
    request.signal.addEventListener("abort", () => { aborted.push(request.generator); reject(new Error("aborted")); }, { once: true });
    calls.push({ resolve, reject, request });
    if (calls.length === 3) notify?.();
  });
  const settle = (generator: string, outcome: "ok" | Error | unknown = "ok") => {
    const call = calls.find(entry => entry.request.generator === generator)!;
    if (outcome instanceof Error) call.reject(outcome); else call.resolve(outcome === "ok" ? outputs[generator] : outcome);
  };
  return { transport, calls, aborted, allStarted, settle };
}

function harness(extra: AttemptDependencies = {}, signal = new AbortController().signal, deadline = Date.now() + 25_000) {
  const completions: unknown[] = [];
  const cancels: number[] = [];
  const observations: AttemptObservation[] = [];
  const dependencies: AttemptDependencies = {
    resolve: async () => ({ status: "ready", prepared }),
    complete: async (_host, input) => { completions.push(input.bundle); return { status: "completed" } as CompletionResult; },
    cancel: async (_host, value) => { cancels.push(value.id); },
    observe: observation => observations.push(observation),
    ...extra,
  };
  const run = () => runWritingFeedbackAttempt({} as never, { authority, payload, config, signal, deadline }, dependencies);
  return { run, completions, cancels, observations };
}
function noUnhandled() {
  const seen: unknown[] = [];
  const listener = (reason: unknown) => { seen.push(reason); };
  process.on("unhandledRejection", listener);
  return { seen, stop: () => process.off("unhandledRejection", listener) };
}
const leakFree = (observations: AttemptObservation[]) => {
  const text = JSON.stringify(observations);
  for (const secret of [ESSAY, id("s"), id("t"), "Kind.", "1".repeat(64)]) assert.equal(text.includes(secret), false, secret);
};

test("all three generators start before any settles, and completion runs once with the whole bundle", async () => {
  const t = deferredTransport();
  const h = harness({ transport: t.transport });
  const pending = h.run();
  await t.allStarted;
  assert.deepEqual(t.calls.map(call => call.request.generator).sort(), ["correction", "feedback", "rubric"]);
  assert.equal(h.completions.length, 0, "nothing completes before every generator settles");
  t.settle("rubric"); t.settle("feedback");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.completions.length, 0);
  t.settle("correction");
  assert.equal(await pending, "completed");
  assert.deepEqual(h.completions, [outputs]);
  assert.equal(new Set(t.calls.map(call => call.request.user)).size, 1, "one frozen input for all three");
  leakFree(h.observations);
});

for (const failing of ["feedback", "correction", "rubric"]) {
  test(`${failing} failing aborts the siblings, consumes every rejection and never completes`, async () => {
    const guard = noUnhandled();
    try {
      const t = deferredTransport();
      const h = harness({ transport: t.transport });
      const pending = h.run();
      await t.allStarted;
      t.settle(failing, new Error(`socket closed during ${ESSAY}`));
      await assert.rejects(pending, (error: unknown) => (error as Error).message === "PROVIDER_OUTPUT_INVALID");
      // Every sibling is aborted (the failing call's own listener may also fire; it has already settled).
      assert.deepEqual(t.aborted.filter(name => name !== failing).sort(), ["correction", "feedback", "rubric"].filter(name => name !== failing).sort());
      assert.equal(h.completions.length, 0);
      assert.equal(h.cancels.length, 0, "a transport failure is retried by the platform, not cancelled");
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(guard.seen, []);
      assert.deepEqual(h.observations.map(o => o.outcome), ["failed"]);
      leakFree(h.observations);
    } finally { guard.stop(); }
  });
}

test("one invalid output discards the whole bundle", async () => {
  const t = deferredTransport();
  const h = harness({ transport: t.transport });
  const pending = h.run();
  await t.allStarted;
  t.settle("feedback"); t.settle("correction"); t.settle("rubric", { rubric: [{ criterionId: id("a"), points: 1 }] });
  await assert.rejects(pending, /PROVIDER_OUTPUT_INVALID/);
  assert.equal(h.completions.length, 0);
});

test("cancellation while generators are pending never completes, even when they settle late", async () => {
  const guard = noUnhandled();
  try {
    const controller = new AbortController();
    const t = deferredTransport();
    const h = harness({ transport: t.transport }, controller.signal);
    const pending = h.run();
    await t.allStarted;
    t.settle("feedback");
    controller.abort();
    t.settle("correction"); t.settle("rubric");
    await assert.rejects(pending, /PROVIDER_CANCELLED/);
    assert.equal(h.completions.length, 0);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(guard.seen, []);
  } finally { guard.stop(); }
});

test("a deadline passed once generation returns stops before completion", async () => {
  let clock = 1_000;
  const h = harness({ generate: async () => { clock = 99_999; return outputs as never; }, now: () => clock }, new AbortController().signal, 50_000);
  assert.equal(await h.run(), "lost-authority");
  assert.equal(h.completions.length, 0);
});

test("an already cancelled attempt does no work", async () => {
  const controller = new AbortController(); controller.abort();
  let resolved = false;
  const h = harness({ resolve: async () => { resolved = true; return { status: "ready", prepared }; } }, controller.signal);
  assert.equal(await h.run(), "lost-authority");
  assert.equal(resolved, false);
});

test("a stale snapshot cancels only this job and starts no generator", async () => {
  let generated = false;
  const h = harness({ resolve: async () => ({ status: "stale", reason: "superseded" }), generate: async () => { generated = true; return outputs as never; } });
  assert.equal(await h.run(), "discarded");
  assert.equal(generated, false);
  assert.deepEqual(h.cancels, [authority.id]);
  assert.deepEqual(h.observations.map(o => [o.outcome, o.category]), [["discarded", "superseded"]]);
});

for (const [reason, expected] of [["superseded", "discarded"], ["input-changed", "discarded"], ["not-eligible", "discarded"], ["grant-revoked", "discarded"],
  ["lost-authority", "lost-authority"], ["cancelled", "lost-authority"]] as const) {
  test(`completion refusal ${reason} → ${expected}`, async () => {
    const h = harness({ generate: async () => outputs as never, complete: async () => ({ status: "refused", reason } as CompletionResult) });
    assert.equal(await h.run(), expected);
    assert.deepEqual(h.cancels, expected === "discarded" ? [authority.id] : [], "lease loss and cancellation write nothing");
  });
}

test("a completion that finds invalid output fails the attempt for a platform retry", async () => {
  const h = harness({ generate: async () => outputs as never, complete: async () => ({ status: "refused", reason: "output-invalid" } as CompletionResult) });
  await assert.rejects(h.run(), /PROVIDER_OUTPUT_INVALID/);
  assert.equal(h.cancels.length, 0);
});
