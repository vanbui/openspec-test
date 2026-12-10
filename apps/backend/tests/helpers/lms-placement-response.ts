import assert from "node:assert/strict";

/** Deep guard for every Admin placement envelope, including nested result and enrolment references. */
export function assertPlacementResponse(value: unknown, privateValues: readonly string[] = []): void {
  const walk = (item: unknown): void => {
    if (!item || typeof item !== "object") return;
    for (const [key, child] of Object.entries(item)) {
      assert.equal(/answer|isCorrect|correctOption|explanation|solution|token|studentTestKey|attemptId|attemptDocumentId|elapsed/i.test(key) || key === "id", false, `private placement field: ${key}`);
      walk(child);
    }
  };
  walk(value);
  const wire = JSON.stringify(value);
  for (const secret of privateValues) if (secret) assert.equal(wire.includes(secret), false, "private placement value");
}
