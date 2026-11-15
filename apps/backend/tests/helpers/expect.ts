import assert from "node:assert/strict";

/**
 * A small expect() over node:assert for pure domain tests ported from the LMS source (D-20).
 * Covers only the matchers those tests use; anything else should be written with assert directly.
 */
type Matchers = {
  toBe(expected: unknown): void;
  toEqual(expected: unknown): void;
  toBeNull(): void;
  toHaveLength(length: number): void;
  toMatch(pattern: RegExp | string): void;
  toMatchObject(expected: Record<string, unknown>): void;
  toThrow(expected?: RegExp | string | Partial | (new (...args: never[]) => Error)): void;
  toThrowError(expected?: RegExp | string | Partial): void;
};

const PARTIAL = Symbol("objectContaining");
type Partial = { readonly [PARTIAL]: Record<string, unknown> };
const isPartial = (value: unknown): value is Partial => typeof value === "object" && value !== null && PARTIAL in value;

function errorOf(actual: unknown): unknown {
  assert.equal(typeof actual, "function", "toThrow expects a function");
  try { (actual as () => unknown)(); } catch (error) { return error; }
  return undefined;
}

function messageMatches(error: unknown, expected: RegExp | string): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return typeof expected === "string" ? message.includes(expected) : expected.test(message);
}

function partialMatch(actual: unknown, expected: unknown, path: string): void {
  if (expected !== null && typeof expected === "object" && !Array.isArray(expected)) {
    assert.ok(actual !== null && typeof actual === "object", `${path || "value"} is not an object`);
    for (const [key, value] of Object.entries(expected)) partialMatch((actual as Record<string, unknown>)[key], value, `${path}.${key}`);
    return;
  }
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual) && actual.length === expected.length, `${path || "value"} array length differs`);
    expected.forEach((value, index) => partialMatch((actual as unknown[])[index], value, `${path}[${index}]`));
    return;
  }
  assert.deepStrictEqual(actual, expected, path);
}

export function expect(actual: unknown): Matchers & { not: Pick<Matchers, "toBe" | "toThrow" | "toEqual"> } {
  const matchers: Matchers = {
    toBe: (expected) => assert.ok(Object.is(actual, expected), `expected ${String(actual)} to be ${String(expected)}`),
    toEqual: (expected) => assert.deepStrictEqual(stripUndefined(actual), stripUndefined(expected)),
    toBeNull: () => assert.equal(actual, null),
    toHaveLength: (length) => assert.equal((actual as { length?: number }).length, length),
    toMatch: (pattern) => assert.ok(typeof actual === "string" && (typeof pattern === "string" ? actual.includes(pattern) : pattern.test(actual)), `expected ${String(actual)} to match ${String(pattern)}`),
    toMatchObject: (expected) => partialMatch(actual, expected, ""),
    toThrow: (expected) => {
      const error = errorOf(actual);
      assert.ok(error !== undefined, "expected the function to throw");
      if (expected === undefined) return;
      if (isPartial(expected)) partialMatch(error, expected[PARTIAL], "error");
      else if (typeof expected === "function") assert.ok(error instanceof expected, `expected ${String(error)} to be a ${expected.name}`);
      else assert.ok(messageMatches(error, expected), `expected "${error instanceof Error ? error.message : String(error)}" to match ${String(expected)}`);
    },
    toThrowError: (expected) => matchers.toThrow(expected),
  };
  return {
    ...matchers,
    not: {
      toBe: (expected) => assert.ok(!Object.is(actual, expected), `expected ${String(actual)} not to be ${String(expected)}`),
      toEqual: (expected) => assert.notDeepStrictEqual(stripUndefined(actual), stripUndefined(expected)),
      toThrow: () => { const error = errorOf(actual); assert.equal(error, undefined, `expected no throw, got ${String(error)}`); },
    },
  };
}

/** toEqual ignores properties whose value is undefined, as the source tests assumed. */
function stripUndefined(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripUndefined);
  if (value instanceof Date || value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, stripUndefined(v)]));
}

/** expect.objectContaining for thrown errors: every listed property must match. */
expect.objectContaining = (expected: Record<string, unknown>): Partial => ({ [PARTIAL]: expected });
