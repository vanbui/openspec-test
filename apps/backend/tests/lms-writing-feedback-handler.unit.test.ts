import assert from "node:assert/strict";
import test from "node:test";

import { parseWritingFeedbackConfig, type WritingFeedbackConfig } from "../src/lms/writing/feedback-config";
import { createWritingFeedbackHandler, writingAdvisoryGuardsInstalled } from "../src/lms/writing/feedback-handler";
import { WRITING_FEEDBACK_JOB, writingFeedbackDedupeKey, writingFeedbackPayloadParser, type WritingFeedbackPayload } from "../src/lms/writing/feedback-payload";

const id = (c: string) => c.repeat(24);
const payload: WritingFeedbackPayload = { submissionDocumentId: id("s"), actorDocumentId: id("t"), intent: "1".repeat(64),
  inputDigest: "2".repeat(64), configDigest: "3".repeat(64), adaptationVersion: 1, schemaVersion: 1 };
const ENABLED = { IDAMBOX_APP_LMS_ENABLED: "true" };
const config = (() => {
  const result = parseWritingFeedbackConfig({}, { attemptMs: 30_000, leaseMs: 60_000 });
  if (result.status !== "available") throw new Error("config");
  return result.config as WritingFeedbackConfig;
})();
/** A host with the LMS advisory guard marker, a writing configuration and a log sink. */
function host(options: { guard?: boolean; writing?: unknown } = {}) {
  const entityManager: Record<string | symbol, unknown> = {};
  if (options.guard !== false) entityManager[Symbol.for("idambox.lms.advisory-relation-guard")] = true;
  return { db: { entityManager }, config: { get: (key: string) => key === "ai" ? { writingFeedback: options.writing ?? {} } : undefined },
    log: { info: () => undefined } } as never;
}
const job = (patch: Record<string, unknown> = {}) => Object.freeze({
  id: 7, generation: 1, leaseOwner: "00000000-0000-4000-8000-000000000000", application: "lms", type: "writing-feedback",
  dedupeKey: writingFeedbackDedupeKey(payload), userDocumentId: payload.actorDocumentId, payload, payloadVersion: 1, ...patch,
}) as never;

test("the payload is strict version 1 and refuses with the platform's safe code", () => {
  assert.deepEqual(writingFeedbackPayloadParser.parse(payload), payload);
  assert.equal(Object.isFrozen(writingFeedbackPayloadParser.parse(payload)), true);
  for (const bad of [{ ...payload, essay: "text" }, { ...payload, intent: "x" }, { ...payload, adaptationVersion: 2 }, null, "text"]) {
    assert.throws(() => writingFeedbackPayloadParser.parse(bad), (error: unknown) => (error as Error).message === "JOB_PAYLOAD_SCHEMA_INVALID"
      && !(error as Error).message.includes("text"));
  }
  const handler = createWritingFeedbackHandler(host(), ENABLED, { config });
  assert.deepEqual([handler.application, handler.type, handler.payloadVersion, handler.attemptMs], ["lms", "writing-feedback", 1, 30_000]);
  assert.throws(() => handler.prepare(payload, 2), /JOB_PAYLOAD_VERSION_UNSUPPORTED/);
  assert.throws(() => handler.prepare({ ...payload, extra: "x".repeat(70_000) }, 1), /JOB_PAYLOAD/);
});

test("eligibility fails closed: LMS enabled, a valid frozen configuration and installed guards are all required", () => {
  assert.equal(createWritingFeedbackHandler(host(), ENABLED).eligible(), true, "deterministic default");
  assert.equal(createWritingFeedbackHandler(host(), { IDAMBOX_APP_LMS_ENABLED: "false" }).eligible(), false);
  assert.equal(createWritingFeedbackHandler(host(), {}).eligible(), false, "LMS off by default");
  assert.equal(createWritingFeedbackHandler(host({ guard: false }), ENABLED).eligible(), false);
  assert.equal(createWritingFeedbackHandler(host({ writing: { provider: "openai" } }), ENABLED).eligible(), false);
  assert.equal(createWritingFeedbackHandler(host({ writing: { provider: "openai-compatible" } }), ENABLED).eligible(), false, "remote without endpoint");
  assert.equal(createWritingFeedbackHandler(host(), { ...ENABLED, IDAMBOX_JOB_ATTEMPT_MS: "20000" }).eligible(), false, "deadline does not fit");
  assert.equal(createWritingFeedbackHandler(host(), { ...ENABLED, IDAMBOX_JOB_ATTEMPT_MS: "abc" }).eligible(), false, "malformed runner config");
  assert.equal(writingAdvisoryGuardsInstalled(host()), true);
  assert.equal(writingAdvisoryGuardsInstalled({ db: {} } as never), false);
});

test("the database job must be exactly this payload's work before anything runs", async () => {
  let resolved = 0;
  const handler = createWritingFeedbackHandler(host(), ENABLED, { config, resolve: async () => { resolved++; return { status: "stale", reason: "superseded" }; }, cancel: async () => undefined });
  const run = (value: never) => handler.prepare(payload, 1)({ job: value, signal: new AbortController().signal, deadline: Date.now() + 25_000 });
  for (const patch of [{ application: "csrm" }, { type: "writing-feedback-test" }, { dedupeKey: "writing-feedback:other" }, { userDocumentId: id("x") }, { leaseOwner: null }]) {
    await assert.rejects(run(job(patch)), /LMS_WRITING_FEEDBACK_JOB_MISMATCH/, JSON.stringify(patch));
  }
  assert.equal(resolved, 0);
  await run(job());
  assert.equal(resolved, 1);
  assert.equal(WRITING_FEEDBACK_JOB.type, "writing-feedback");
});

test("an ineligible configuration never runs work", async () => {
  const handler = createWritingFeedbackHandler(host({ writing: { provider: "unknown" } }), ENABLED);
  await assert.rejects(handler.prepare(payload, 1)({ job: job(), signal: new AbortController().signal, deadline: Date.now() + 25_000 }), /INELIGIBLE/);
});
