import assert from "node:assert/strict";
import test from "node:test";
import { academicPeriodName, canonicalKnowledgePointCode, normaliseStrandName, strandKey } from "../src/lms/model/reference";

test("academic period names derive from the identity triple", () => {
  assert.equal(academicPeriodName(2026, "TERM", 1), "2026 Term 1");
  assert.equal(academicPeriodName(2026, "HOLIDAY", 2), "2026 Holiday 2");
  for (const values of [[2026, "Term", 1], [2026, "TERM", null], [null, "TERM", 1]] as const) {
    assert.throws(() => academicPeriodName(values[0], values[1], values[2]), /period identity/i);
  }
});

test("KP code source vectors retain ASCII-only syntax and refuse legacy codes", () => {
  for (const input of ["G5-M-06", "g5-m-06 ", "  G5-M-06", "\tG5-M-06\r\n"]) {
    assert.equal(canonicalKnowledgePointCode(input), "G5-M-06");
  }
  for (const input of ["LEGACY-ABC123", "   ", "\u00a0G5-M-06", "G5-M-06\u3000", "G5-\u200b-06",
    "G5-\u00df-06", "G5-\u212a-06", "G5-M-\uff10\uff16", "G5-M", "MATHS-1", "G5- M-06",
    "G12345678-ABCDEFGHIJ-12345678901234567890"]) {
    assert.throws(() => canonicalKnowledgePointCode(input), /code/i);
  }
  assert.equal(canonicalKnowledgePointCode("G12345678-ABCDEFGHIJ-1234567890123456789"), "G12345678-ABCDEFGHIJ-1234567890123456789");
});

test("strand keys normalize Unicode, whitespace and case with bounded length", () => {
  assert.equal(strandKey("subject", "  NUMBER\t and\n Algebra  "), "subject:number and algebra");
  assert.equal(normaliseStrandName("Cafe\u0301"), "caf\u00e9");
  assert.equal(normaliseStrandName("\u212a"), "k");
  assert.throws(() => strandKey("subject", " \t\n"), /name/i);
  assert.equal(strandKey("s", "x".repeat(253)).length, 255);
  assert.throws(() => strandKey("s", "x".repeat(254)), /key/i);
});
