import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { WRITING_FEEDBACK_REQUEST_OPERATION, canonicalJson, writingFeedbackInputDigest } from "../src/lms/writing/feedback-coordination";

const id = (c: string) => c.repeat(24);
const DIGEST = "d".repeat(64);
function stored() {
  return {
    submission: {
      id: 1, documentId: id("s"), submissionText: "Exact essay  text\n", submissionStatus: "SUBMITTED", submittedAt: "2026-11-13T00:00:00.000Z",
      updatedAt: "2026-11-13T01:00:00.000Z", tutorFeedback: null, finalScore: null, markedAt: null,
      student: { id: 2, documentId: id("p") },
      writingHomework: {
        id: 3, documentId: id("h"), title: "Kite story", promptText: "Write a narrative.", writingType: "narrative", promptImage: null,
        criteria: [
          { id: 4, documentId: id("a"), name: "Ideas", description: "Ideas", tiers: [{ id: 1, points: 0, description: "None" }, { id: 2, points: 2, description: "Some" }] },
          { id: 5, documentId: id("b"), name: "Ideas", description: "Organisation", tiers: [{ id: 3, points: 3, description: "Clear" }] },
        ],
        module: { id: 6, documentId: id("m"), lmsClass: { id: 7, documentId: id("c"),
          subjectLevel: { id: 8, documentId: id("u"), subject: { id: 9, documentId: id("e") }, level: { id: 10, documentId: id("v"), value: 3 } } } },
      },
    },
    settings: { id: 11, documentId: id("t"), feedbackPrompt: "F {level}", correctionPrompt: "C", rubricPrompt: "R {rubricCriteria}" },
  };
}
type Stored = ReturnType<typeof stored>;
const digest = (mutate: (value: Stored) => void = () => undefined, config = DIGEST) => { const value = stored(); mutate(value); return writingFeedbackInputDigest(value as never, config); };

test("canonical JSON sorts keys at every level, keeps array order and refuses ambiguous values", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [3, 1], c: null } }), '{"a":{"c":null,"d":[3,1]},"b":1}');
  assert.equal(canonicalJson({ text: "é  \n" }), '{"text":"é  \\n"}');
  assert.equal(canonicalJson(new Date("2026-11-13T00:00:00Z")), '"2026-11-13T00:00:00.000Z"');
  for (const value of [undefined, Number.NaN, Number.POSITIVE_INFINITY, { a: undefined }, [1, undefined], () => 1, BigInt(1)]) {
    assert.throws(() => canonicalJson(value), /DIGEST_VALUE_INVALID/);
  }
});

test("the input digest changes with every generation input", () => {
  const base = digest();
  assert.match(base, /^[a-f0-9]{64}$/);
  assert.equal(digest(), base);
  const changes: [string, (value: Stored) => void][] = [
    ["essay text", v => { v.submission.submissionText += "."; }],
    ["submission time", v => { v.submission.submittedAt = "2026-11-13T00:00:01.000Z"; }],
    ["status", v => { v.submission.submissionStatus = "DRAFT"; }],
    ["Student", v => { v.submission.student.documentId = id("q"); }],
    ["task title", v => { v.submission.writingHomework.title = "Renamed"; }],
    ["task text", v => { v.submission.writingHomework.promptText += " Now."; }],
    ["writing type", v => { v.submission.writingHomework.writingType = "persuasive"; }],
    ["prompt image", v => { (v.submission.writingHomework as { promptImage: unknown }).promptImage = { id: 12, documentId: id("f") }; }],
    ["class", v => { v.submission.writingHomework.module.lmsClass.documentId = id("k"); }],
    ["subject", v => { v.submission.writingHomework.module.lmsClass.subjectLevel.subject.documentId = id("j"); }],
    ["level value", v => { v.submission.writingHomework.module.lmsClass.subjectLevel.level.value = 4; }],
    ["criterion description", v => { v.submission.writingHomework.criteria[1]!.description = "Structure"; }],
    ["criterion order", v => { v.submission.writingHomework.criteria.reverse(); }],
    ["tier order", v => { v.submission.writingHomework.criteria[0]!.tiers.reverse(); }],
    ["tier points", v => { v.submission.writingHomework.criteria[0]!.tiers[1]!.points = 1; }],
    ["template", v => { v.settings.correctionPrompt = "C2"; }],
    ["settings identity", v => { v.settings.documentId = id("w"); }],
  ];
  for (const [name, change] of changes) assert.notEqual(digest(change), base, name);
  assert.notEqual(digest(undefined, "e".repeat(64)), base, "configuration digest");
});

test("reviewed marks, timestamps and row ids are not inputs", () => {
  const base = digest();
  assert.equal(digest(v => {
    Object.assign(v.submission, { tutorFeedback: "Reviewed", finalScore: 9, markedAt: "2026-11-14T00:00:00.000Z", updatedAt: "2026-11-14T00:00:00.000Z", id: 99 });
    v.submission.writingHomework.id = 98;
  }), base);
});

test("an incomplete parent chain cannot be digested", () => {
  assert.throws(() => digest(v => { (v.submission.writingHomework.module.lmsClass as { subjectLevel: unknown }).subjectLevel = null; }), /CONTEXT_MISSING/);
  assert.throws(() => digest(v => { (v.submission as { student: unknown }).student = null; }), /CONTEXT_MISSING/);
});

test("the re-checked grant is the catalogue's explicit Tutor request operation", () => {
  const catalogue = readFileSync(path.resolve(__dirname, "..", "..", "..", "src", "bootstrap", "idambox-lms-role-function-api-catalogue.json"), "utf8");
  assert.ok(catalogue.includes(`"url": "${WRITING_FEEDBACK_REQUEST_OPERATION}"`));
});

test("the lock order is recorded once and shared with the human transitions", () => {
  const source = readFileSync(path.resolve(__dirname, "..", "..", "..", "src", "lms", "writing", "feedback-coordination.ts"), "utf8");
  const calls = [...source.matchAll(/await lockRow\(host, trx, (\w+),/g)].map(match => match[1]);
  assert.deepEqual(calls, ["USER", "CLASS", "MODULE", "SUBJECT_LEVEL", "LEVEL", "HOMEWORK", "CRITERION", "SETTINGS", "SUBMISSION"]);
  // The human transitions keep the same relative order for the rows they lock.
  const human = readFileSync(path.resolve(__dirname, "..", "..", "..", "src", "lms", "writing", "transitions.ts"), "utf8");
  const humanCalls = [...human.matchAll(/await lock\(host, trx, ("api::lms-criterion\.lms-criterion"|\w+),/g)].map(match => match[1] === '"api::lms-criterion.lms-criterion"' ? "CRITERION" : match[1]);
  assert.deepEqual(humanCalls, ["USER", "CLASS", "MODULE", "HOMEWORK", "CRITERION", "SUBMISSION"]);
  assert.deepEqual(calls.filter(call => humanCalls.includes(call)), humanCalls);
});
