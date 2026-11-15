import assert from "node:assert/strict";
import test from "node:test";

import { effectiveRelationIds, persistedRelationIds } from "../src/lms/model/effective-relations";
import { LmsDomainError } from "../src/lms/model/rules";

const current = ["a", "b"];
const refused = (error: unknown) => error instanceof LmsDomainError && error.code === "LMS_RELATION_INPUT_INVALID";

test("omitted input keeps the current set", () => {
  assert.deepEqual(effectiveRelationIds(current, undefined), ["a", "b"]);
});

test("null and [] empty the set", () => {
  assert.deepEqual(effectiveRelationIds(current, null), []);
  assert.deepEqual(effectiveRelationIds(current, []), []);
  assert.deepEqual(effectiveRelationIds(current, { set: [] }), []);
});

test("documentId strings and objects replace the set", () => {
  assert.deepEqual(effectiveRelationIds(current, "c"), ["c"]);
  assert.deepEqual(effectiveRelationIds(current, ["c", { documentId: "d" }]), ["c", "d"]);
  assert.deepEqual(effectiveRelationIds(current, { documentId: "e" }), ["e"]);
  assert.deepEqual(effectiveRelationIds(current, ["c", "c"]), ["c"]);
});

test("set replaces the set", () => {
  assert.deepEqual(effectiveRelationIds(current, { set: ["x", { documentId: "y" }] }), ["x", "y"]);
});

test("connect and disconnect apply together, and repeats are no-ops", () => {
  assert.deepEqual(effectiveRelationIds(current, { connect: [{ documentId: "c" }], disconnect: ["a"] }).sort(), ["b", "c"]);
  assert.deepEqual(effectiveRelationIds(current, { connect: ["a"] }).sort(), ["a", "b"]);
  assert.deepEqual(effectiveRelationIds(current, { disconnect: [{ documentId: "zz" }] }).sort(), ["a", "b"]);
  assert.deepEqual(effectiveRelationIds(current, { connect: { documentId: "c", position: { end: true } } }).sort(), ["a", "b", "c"]);
});

test("numeric ids and unknown shapes are refused", () => {
  for (const input of [1, "12", [3], { id: 4 }, { documentId: 5 }, { connect: [{ id: 6 }] }, { documentId: "a", id: 1 },
    { set: ["a"], connect: ["b"] }, {}, { add: ["a"] }, true, ""]) {
    assert.throws(() => effectiveRelationIds(current, input), refused, JSON.stringify(input));
  }
});

test("persisted relation values resolve to document ids", () => {
  assert.deepEqual(persistedRelationIds(null), []);
  assert.deepEqual(persistedRelationIds({ id: 1, documentId: "a" }), ["a"]);
  assert.deepEqual(persistedRelationIds([{ id: 1, documentId: "a" }, { id: 2, documentId: "b" }]), ["a", "b"]);
});
