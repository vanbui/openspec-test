import assert from "node:assert/strict";
import test from "node:test";

import { advisoryRelationWriteInProgress, consumeAdvisoryDatabaseWrite, isAdvisoryDocumentWrite, runAdvisoryWrite } from "../src/lms/writing/feedback-authority";
import { WRITING_FEEDBACK_JOB, writingFeedbackDedupeKey, writingFeedbackPayloadSchema } from "../src/lms/writing/feedback-completion";
import { assertAdvisoryRelationRestated, assertAdvisoryUnchanged } from "../src/lms/model/writing";

const id = (c: string) => c.repeat(24);
const payload = {
  submissionDocumentId: id("s"), actorDocumentId: id("a"), intent: "1".repeat(64), inputDigest: "2".repeat(64), configDigest: "3".repeat(64),
  adaptationVersion: 1, schemaVersion: 1,
};
const forbidden = (fn: () => unknown) => assert.throws(fn, (error: unknown) => (error as { code?: string }).code === "LMS_ADVISORY_WRITE_FORBIDDEN");

test("the private payload is strict and carries no essay, prompt or output", () => {
  assert.equal(writingFeedbackPayloadSchema.safeParse(payload).success, true);
  assert.equal(writingFeedbackPayloadSchema.safeParse({ ...payload, retriedFromJobId: id("j") }).success, true);
  for (const bad of [{ ...payload, essay: "x" }, { ...payload, intent: "short" }, { ...payload, intent: "G".repeat(64) }, { ...payload, adaptationVersion: 2 },
    { ...payload, schemaVersion: "1" }, { ...payload, actorDocumentId: "A".repeat(24) }, { ...payload, retriedFromJobId: "x" }]) {
    assert.equal(writingFeedbackPayloadSchema.safeParse(bad).success, false, JSON.stringify(Object.keys(bad)));
  }
  assert.equal(writingFeedbackDedupeKey(payload), `writing-feedback:${id("s")}:${"1".repeat(64)}`);
  assert.deepEqual({ ...WRITING_FEEDBACK_JOB }, { application: "lms", type: "writing-feedback", payloadVersion: 1 });
});

test("no capability exists outside a running trusted write", async () => {
  assert.equal(isAdvisoryDocumentWrite({ strapi: {}, uid: "api::lms-writing-submission.lms-writing-submission", action: "update", params: { data: {} } }, { documentId: id("s") }), false);
  assert.equal(await consumeAdvisoryDatabaseWrite({ action: "beforeUpdate", params: { where: { id: 1 }, data: {} } }), false);
  assert.equal(advisoryRelationWriteInProgress({}, 1), false);
});

test("issuing refuses outside a transaction and for any field set beyond its purpose", async () => {
  const host = { db: { inTransaction: () => true } } as never;
  const outside = { db: { inTransaction: () => false } } as never;
  const binding = (purpose: "request-link" | "advisory-complete", value = host) => ({ purpose, host: value, trx: {} as never, target: { id: 1, documentId: id("s"), updatedAt: "x" }, jobId: 7, intent: "1".repeat(64) });
  const complete = { aiDraftFeedback: "f", aiDraftCorrection: "c", aiDraftRubric: "[]" };
  const link = { aiDraftJob: 7, aiRequestedAt: "2026-11-14T00:00:00.000Z", aiDraftFeedback: null, aiDraftCorrection: null, aiDraftRubric: null };
  await assert.rejects(runAdvisoryWrite(binding("advisory-complete", outside), complete, async () => undefined), /TRANSACTION_REQUIRED/);
  for (const [purpose, fields] of [
    ["advisory-complete", { ...complete, tutorFeedback: "x" }], ["advisory-complete", { ...complete, finalScore: 1 }], ["advisory-complete", { ...complete, published: true }],
    ["advisory-complete", { ...complete, aiDraftJob: 7 }], ["advisory-complete", { aiDraftFeedback: "f" }], ["advisory-complete", { ...complete, aiDraftRubric: "" }],
    ["request-link", { ...link, aiDraftJob: 8 }], ["request-link", { ...link, aiDraftFeedback: "kept" }], ["request-link", { ...link, aiRequestedAt: "not a time" }],
    ["request-link", { ...link, releasedAt: null }],
  ] as const) {
    await assert.rejects(runAdvisoryWrite(binding(purpose), fields as Record<string, unknown>, async () => undefined), /CAPABILITY_INVALID/, `${purpose} ${Object.keys(fields)}`);
  }
  // A write that never reaches the guard is itself an error, so a bypassed guard cannot look like success.
  await assert.rejects(runAdvisoryWrite(binding("advisory-complete"), complete, async () => undefined), /NOT_GUARDED/);
  await assert.rejects(runAdvisoryWrite({ ...binding("advisory-complete"), intent: "bad" }, complete, async () => undefined), /CAPABILITY_INVALID/);
});

test("ordinary writes may leave advisory fields empty or restate them, never change them", () => {
  assert.doesNotThrow(() => assertAdvisoryUnchanged(null, { aiDraftFeedback: null, aiDraftJob: null }));
  forbidden(() => assertAdvisoryUnchanged(null, { aiDraftFeedback: "x" }));
  forbidden(() => assertAdvisoryUnchanged(null, { aiDraftJob: id("j") }));
  const current = { id: 1, documentId: id("s"), aiDraftFeedback: "kept", aiRequestedAt: "2026-11-14T00:00:00.000Z", aiDraftJob: { id: 7, documentId: id("j") } };
  assert.doesNotThrow(() => assertAdvisoryUnchanged(current, { aiDraftFeedback: "kept", aiRequestedAt: new Date("2026-11-14T00:00:00Z"), aiDraftJob: id("j") }));
  forbidden(() => assertAdvisoryUnchanged(current, { aiDraftFeedback: "changed" }));
  forbidden(() => assertAdvisoryUnchanged(current, { aiDraftFeedback: null }));
  forbidden(() => assertAdvisoryUnchanged(current, { aiRequestedAt: "2026-11-14T00:00:01.000Z" }));
  forbidden(() => assertAdvisoryUnchanged(current, { aiDraftJob: null }));
  forbidden(() => assertAdvisoryUnchanged(current, { aiDraftJob: { disconnect: [id("j")] } }));
  forbidden(() => assertAdvisoryUnchanged(current, { aiDraftJob: id("k") }));
});

test("relation-level aiDraftJob writes may only restate the current link", () => {
  assert.doesNotThrow(() => assertAdvisoryRelationRestated(undefined, null));
  assert.doesNotThrow(() => assertAdvisoryRelationRestated(7, 7));
  assert.doesNotThrow(() => assertAdvisoryRelationRestated(7, { set: [{ id: 7 }] }));
  forbidden(() => assertAdvisoryRelationRestated(undefined, 7));
  forbidden(() => assertAdvisoryRelationRestated(7, null));
  forbidden(() => assertAdvisoryRelationRestated(7, 8));
  forbidden(() => assertAdvisoryRelationRestated(7, { connect: [{ id: 7 }] }));
  forbidden(() => assertAdvisoryRelationRestated(7, { disconnect: [{ id: 7 }] }));
});
