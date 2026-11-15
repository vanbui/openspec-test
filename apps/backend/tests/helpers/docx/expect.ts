import assert from "node:assert/strict";
import { expect as base } from "../expect";
export function expect(actual: unknown) {
  const original = base(actual);
  return { ...original,
    toEqual: (expected: unknown) => {
      if (expected && typeof expected === "object" && "contains" in expected) {
        assert.ok(Array.isArray(actual));
        for (const value of (expected as { contains: unknown[] }).contains) assert.ok(actual.some(item => { try { base(item).toEqual(value); return true; } catch { return false; } }));
      } else original.toEqual(expected);
    },
    toContain: (value: unknown) => assert.ok(typeof actual === "string" ? actual.includes(String(value)) : Array.isArray(actual) && actual.includes(value)),
    toBeDefined: () => assert.notEqual(actual, undefined), toBeUndefined: () => assert.equal(actual, undefined),
    toBeTruthy: () => assert.ok(actual), toBeInstanceOf: (kind: Function) => assert.ok(actual instanceof kind),
    toBeGreaterThan: (value: number) => assert.ok(typeof actual === "number" && actual > value),
    toBeGreaterThanOrEqual: (value: number) => assert.ok(typeof actual === "number" && actual >= value),
    toBeLessThan: (value: number) => assert.ok(typeof actual === "number" && actual < value),
    toBeLessThanOrEqual: (value: number) => assert.ok(typeof actual === "number" && actual <= value),
    not: { ...original.not, toContain: (value: unknown) => assert.ok(typeof actual === "string" ? !actual.includes(String(value)) : Array.isArray(actual) && !actual.includes(value)), toBeNull: () => assert.notEqual(actual, null) },
  };
}
expect.objectContaining = base.objectContaining;

expect.arrayContaining = (contains: unknown[]) => ({ contains });
