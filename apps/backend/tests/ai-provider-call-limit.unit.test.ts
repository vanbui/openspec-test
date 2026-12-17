import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { AI_PROVIDER_CALL_LIMIT, aiProviderCallLimit, aiProviderCallLimitNotice } from "../src/csrm/ai/data-policy";
import { createProviderCallSlots, withProviderCallSlot } from "../src/csrm/ai/provider-call-limit";

/*
 * Phase 22 (22-06; ruling 16; BE2-13): at most a bounded number of CSRM AI provider calls run at once in one process.
 * The bound is the code constant AI_PROVIDER_CALL_LIMIT, overridable by CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS (an
 * integer from 1 to 16); a call waits first in, first out for a free slot and releases it however it ends. The bound
 * wraps CSRM's six provider call sites, never the client lms shares.
 */

type Deferred = { promise: Promise<string>; resolve: (value: string) => void; reject: (error: Error) => void };
function deferred(): Deferred {
  let resolve: (value: string) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<string>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

test("with the limit 2, three runs start two at once and the third only after one releases, first in, first out", async () => {
  const slots = createProviderCallSlots(2);
  const started: string[] = [];
  const calls = ["first", "second", "third", "fourth"].map((name) => ({ name, gate: deferred() }));
  const runs = calls.map(({ name, gate }) => slots.run(async () => { started.push(name); return gate.promise; }));
  await tick();
  assert.deepEqual(started, ["first", "second"], "TWO_AT_ONCE");
  assert.deepEqual([slots.running(), slots.waiting()], [2, 2]);

  calls[1].gate.resolve("second done");
  assert.equal(await runs[1], "second done");
  await tick();
  assert.deepEqual(started, ["first", "second", "third"], "THE_THIRD_AFTER_A_RELEASE");
  assert.deepEqual([slots.running(), slots.waiting()], [2, 1]);

  calls[0].gate.resolve("first done");
  calls[2].gate.resolve("third done");
  calls[3].gate.resolve("fourth done");
  assert.deepEqual(await Promise.all(runs), ["first done", "second done", "third done", "fourth done"]);
  assert.deepEqual(started, ["first", "second", "third", "fourth"], "FIRST_IN_FIRST_OUT");
  assert.deepEqual([slots.running(), slots.waiting()], [0, 0], "EVERY_SLOT_RELEASED");
});

test("a run that throws releases its slot, and its error reaches the caller", async () => {
  const slots = createProviderCallSlots(1);
  const failing = slots.run(async () => { throw new Error("provider timed out"); });
  const next = slots.run(async () => "ran");
  await assert.rejects(failing, /provider timed out/);
  assert.equal(await next, "ran", "THE_SLOT_WAS_RELEASED");
  assert.deepEqual([slots.running(), slots.waiting()], [0, 0]);
  const synchronous = slots.run(() => { throw new Error("thrown before a promise"); });
  await assert.rejects(synchronous, /thrown before a promise/);
  assert.equal(slots.running(), 0, "A_SYNCHRONOUS_THROW_RELEASES");
});

test("aiProviderCallLimit reads an integer from 1 to 16 and otherwise the constant", () => {
  assert.equal(AI_PROVIDER_CALL_LIMIT, 4, "THE_DEFAULT_BOUND");
  assert.equal(aiProviderCallLimit({ CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS: "3" }), 3);
  assert.equal(aiProviderCallLimit({ CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS: "1" }), 1);
  assert.equal(aiProviderCallLimit({ CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS: "16" }), 16);
  assert.equal(aiProviderCallLimit({ CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS: " 5 " }), 5, "SURROUNDING_SPACE_IS_TRIMMED");
  for (const ignored of ["0", "17", "x", "2.5", "-1", "1e1", "0x4", ""]) {
    assert.equal(aiProviderCallLimit({ CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS: ignored }), AI_PROVIDER_CALL_LIMIT, `"${ignored}"`);
  }
  assert.equal(aiProviderCallLimit({}), AI_PROVIDER_CALL_LIMIT, "UNSET");
  // One warning line names a value the bound ignores; unset and empty are silent.
  assert.equal(aiProviderCallLimitNotice({}), null);
  assert.equal(aiProviderCallLimitNotice({ CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS: "" }), null);
  assert.equal(aiProviderCallLimitNotice({ CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS: "3" }), null);
  assert.equal(
    aiProviderCallLimitNotice({ CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS: "17" }),
    "CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS is not a whole number from 1 to 16 and is ignored; CSRM runs at most 4 AI provider calls at once.",
  );
});

test("the process-wide slot runs a call and returns its value", async () => {
  assert.equal(await withProviderCallSlot(async () => "answered"), "answered");
});

/* The six CSRM call sites run inside the slot; the shared client and lms do not. */
const SOURCE_ROOT = path.resolve(__dirname, "../../../src");
const CSRM_PROVIDER_FILES = [
  "api/csrm-assessment/services/openai-compatible-assessment-draft-provider.ts",
  "csrm/ai/risk-proposals/openai-compatible-risk-proposal-provider.ts",
  "csrm/ai/residual-reassessment/residual-reassessment-providers.ts",
  "api/csrm-questionnaire/services/openai-compatible-questionnaire-generation-provider.ts",
  "api/csrm-questionnaire/services/openai-compatible-questionnaire-proposal-provider.ts",
];

test("each of CSRM's six provider calls runs inside the slot, and the client lms shares is not bounded (ruling 16)", () => {
  let calls = 0;
  for (const file of CSRM_PROVIDER_FILES) {
    const source = readFileSync(path.join(SOURCE_ROOT, file), "utf8");
    const all = source.match(/requestJsonCompletion\(/g) ?? [];
    const slotted = source.match(/withProviderCallSlot\(\(\) => requestJsonCompletion\(/g) ?? [];
    assert.ok(all.length > 0, `${file}: NO_PROVIDER_CALL`);
    assert.equal(slotted.length, all.length, `${file}: A_CALL_OUTSIDE_THE_SLOT`);
    calls += all.length;
  }
  assert.equal(calls, 6, "CSRM_HAS_SIX_PROVIDER_CALLS");
  const client = readFileSync(path.join(SOURCE_ROOT, "platform/ai/openai-compatible-client.ts"), "utf8");
  assert.doesNotMatch(client, /provider-call-limit|withProviderCallSlot/, "THE_SHARED_CLIENT_IS_BOUNDED");
});
