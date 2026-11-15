import assert from "node:assert/strict";
import test from "node:test";
import { requestWritingFeedbackIntent, utcInstant } from "../src/lms/writing/feedback-intent";

test("database times become UTC strings on both engines; null stays null; garbage refuses", () => {
  const iso = "2026-11-14T02:03:04.005Z";
  assert.equal(utcInstant(new Date(iso)), iso);
  assert.equal(utcInstant(Date.parse(iso)), iso);
  assert.equal(utcInstant(String(Date.parse(iso))), iso);
  assert.equal(utcInstant(iso), iso);
  assert.equal(utcInstant("2026-11-14 02:03:04.005"), iso);
  assert.equal(utcInstant("2026-11-14T13:03:04.005+11:00"), iso);
  assert.equal(utcInstant(null), null);
  assert.equal(utcInstant(undefined), null);
  for (const bad of ["yesterday", {}, true]) assert.throws(() => utcInstant(bad), /LMS_WRITING_JOB_TIME_INVALID/);
});

test("without a composed, eligible writing handler the request is unavailable before any database work", async () => {
  let touched = false;
  const host = new Proxy({}, { get: () => { touched = true; throw new Error("no database work"); } }) as never;
  await assert.rejects(requestWritingFeedbackIntent(host, { submissionDocumentId: "s".repeat(24), actorDocumentId: "t".repeat(24) }),
    (error: unknown) => (error as { status?: number; name?: string }).status === 503
      && (error as { name?: string }).name === "ServiceUnavailableError" && (error as Error).message === "Writing feedback is unavailable.");
  assert.equal(touched, false);
});
