import assert from "node:assert/strict";
import test from "node:test";
import { safeReplayOutcome } from "../src/lms/audit/replay";

test("the maximum family file can retain every created id without personal replay data", () => {
  // 500 one-child submissions create 500 families and 500 pending applicants.
  const ids = Array.from({ length: 1000 }, (_, index) => index.toString(36).padStart(24, "a"));
  const source = { previewId: "p".repeat(24), kind: "FAMILIES", createdCount: ids.length, createdIds: ids };
  const saved = safeReplayOutcome(source);
  assert.deepEqual(saved, source);
  ids[0] = "z".repeat(24);
  assert.notDeepEqual(saved.createdIds, ids, "the persisted safe snapshot cannot alias a caller's mutable array");
  assert.throws(() => safeReplayOutcome({ ...source, createdIds: [...ids, "b".repeat(24)] }), /LMS_REPLAY_OUTCOME_INVALID/);
  assert.throws(() => safeReplayOutcome({ ...source, createdIds: ["person@example.test"] }), /LMS_REPLAY_OUTCOME_INVALID/);
});
