import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";

import { assertDuration, assertOptions, assertTestTarget, testSubjectLevel } from "../src/lms/model/online-test";
import { LmsDomainError } from "../src/lms/model/rules";
import { registerLmsModel } from "../src/lms/register";

const MODULE = "api::lms-module.lms-module";
const TEST = "api::lms-online-test.lms-online-test";
const PASSAGE = "api::lms-online-test-passage.lms-online-test-passage";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const CLASS = "api::lms-class.lms-class";

type Row = { id: number; documentId: string; [attribute: string]: unknown };
type Middleware = (context: { uid: string; action: string; params: Record<string, unknown> }, next: () => Promise<unknown>) => Promise<unknown>;
type Event = { action: string; model: { uid: string }; params: { where?: Record<string, unknown>; data?: Record<string, unknown> } };

const ref = (id: number, documentId: string) => ({ id, documentId });
const correct = [{ text: "a", isCorrect: true }, { text: "b", isCorrect: false }];

function harness() {
  const subjectLevel = { id: 1, documentId: "sl-4" };
  const lmsClass = { id: 1, documentId: "c1", subjectLevel };
  const store: Record<string, Row[]> = {
    [SUBJECT_LEVEL]: [subjectLevel, { id: 2, documentId: "sl-5" }],
    [CLASS]: [lmsClass],
    [MODULE]: [{ id: 1, documentId: "m1", lmsClass, materials: [], classRecordings: [], homeworkVideos: [], writingHomeworks: [], onlineTests: [ref(1, "t-module")] }],
    [TEST]: [
      { id: 1, documentId: "t-module", testType: "MODULE", deliveryMode: "ONLINE", module: { id: 1, documentId: "m1", lmsClass }, subjectLevel: null,
        questions: [ref(1, "q1")], passages: [ref(1, "p1")] },
      { id: 2, documentId: "t-entrance", testType: "ENTRANCE", deliveryMode: "ONLINE", module: null, subjectLevel: ref(2, "sl-5"), questions: [], passages: [ref(2, "p2")] },
      { id: 3, documentId: "t-empty", testType: "MODULE", deliveryMode: "ONLINE", module: ref(1, "m1"), subjectLevel: null, questions: [], passages: [] },
    ],
    [PASSAGE]: [{ id: 1, documentId: "p1", onlineTest: ref(1, "t-module") }, { id: 2, documentId: "p2", onlineTest: ref(2, "t-entrance") },
      { id: 3, documentId: "p3", onlineTest: ref(3, "t-empty") }],
    [QUESTION]: [{ id: 1, documentId: "q1", answerMode: "MULTIPLE", options: [{ isCorrect: true }, { isCorrect: true }], onlineTest: ref(1, "t-module"),
      passage: ref(1, "p1"), knowledgePoints: [] }],
    [KNOWLEDGE_POINT]: [{ id: 1, documentId: "kp-4", subjectLevel: ref(1, "sl-4") }, { id: 2, documentId: "kp-5", subjectLevel: ref(2, "sl-5") }],
  };
  const matches = (row: Row, where: Record<string, unknown>): boolean => Object.entries(where).every(([key, value]) => {
    if (value && typeof value === "object" && "$in" in value) return ((value as { $in: unknown[] }).$in).includes(row[key]);
    if (value && typeof value === "object" && "documentId" in value) return (row[key] as Row | null)?.documentId === (value as Row).documentId;
    return row[key] === value;
  });
  let middleware: Middleware | undefined;
  const subscribers: Array<{ models: string[] } & Record<string, (event: Event) => Promise<void>>> = [];
  registerLmsModel({
    hook: () => ({ register: () => undefined }),
    documents: { use: (fn: Middleware) => { middleware = fn; } },
    contentTypes: {},
    db: {
      query: (uid: string) => ({
        findOne: async ({ where }: { where: Record<string, unknown> }) => (store[uid] ?? []).find((row) => matches(row, where)) ?? null,
        findMany: async ({ where }: { where: Record<string, unknown> }) => (store[uid] ?? []).filter((row) => matches(row, where)),
      }),
      lifecycles: { subscribe: (subscriber: never) => { subscribers.push(subscriber); } },
    },
  } as unknown as Core.Strapi);
  const write = async (uid: string, action: string, params: Record<string, unknown>) => {
    let calls = 0;
    await middleware!({ uid, action, params }, async () => { calls++; return null; });
    assert.equal(calls, 1);
  };
  const bulkDelete = async (uid: string, where: Record<string, unknown>) => {
    for (const subscriber of subscribers) {
      if (subscriber.models.includes(uid) && subscriber.beforeDeleteMany) await subscriber.beforeDeleteMany({ action: "beforeDeleteMany", model: { uid }, params: { where } });
    }
  };
  return { write, bulkDelete };
}

const code = (expected: string) => (error: unknown) =>
  (error instanceof LmsDomainError && error.code === expected) || (error instanceof Error && error.message.startsWith(`${expected}:`));

test("SINGLE needs exactly one correct option and MULTIPLE at least one", async () => {
  assert.throws(() => assertOptions("SINGLE", []), code("LMS_FIELD_INVALID"));
  assert.throws(() => assertOptions("SINGLE", [{ isCorrect: false }]), code("LMS_FIELD_INVALID"));
  assert.throws(() => assertOptions("SINGLE", [{ isCorrect: true }, { isCorrect: true }]), code("LMS_FIELD_INVALID"));
  assert.throws(() => assertOptions("MULTIPLE", [{ isCorrect: false }]), code("LMS_FIELD_INVALID"));
  assert.throws(() => assertOptions("MULTIPLE", undefined), code("LMS_FIELD_INVALID"));
  assertOptions("SINGLE", correct);
  assertOptions(undefined, correct);
  assertOptions("MULTIPLE", [{ isCorrect: true }, { isCorrect: true }]);
  const { write } = harness();
  await assert.rejects(write(QUESTION, "update", { documentId: "q1", data: { answerMode: "SINGLE" } }), code("LMS_FIELD_INVALID"));
  await assert.rejects(write(QUESTION, "update", { documentId: "q1", data: { options: [{ isCorrect: false }] } }), code("LMS_FIELD_INVALID"));
  await write(QUESTION, "update", { documentId: "q1", data: { options: [{ isCorrect: true }] } });
  await write(QUESTION, "update", { documentId: "q1", data: { answerMode: "SINGLE", options: correct } });
});

test("a question passage must belong to the same test", async () => {
  const { write } = harness();
  await assert.rejects(write(QUESTION, "create", { data: { options: correct, onlineTest: "t-module", passage: "p2" } }), code("LMS_RELATION_MISMATCH"));
  await assert.rejects(write(QUESTION, "update", { documentId: "q1", data: { passage: { set: ["p3"] } } }), code("LMS_RELATION_MISMATCH"));
  await write(QUESTION, "create", { data: { options: correct, onlineTest: "t-module", passage: "p1" } });
});

test("knowledge points must belong to the test's effective subject-level", async () => {
  const { write } = harness();
  assert.equal(testSubjectLevel({ id: 1, documentId: "t", testType: "MODULE", module: { id: 1, documentId: "m", lmsClass: { id: 1, documentId: "c", subjectLevel: { id: 1, documentId: "sl" } } } }), "sl");
  assert.equal(testSubjectLevel({ id: 1, documentId: "t", testType: "ENTRANCE", subjectLevel: { id: 1, documentId: "sl-e" } }), "sl-e");
  await assert.rejects(write(QUESTION, "create", { data: { options: correct, onlineTest: "t-module", knowledgePoints: ["kp-5"] } }), code("LMS_RELATION_MISMATCH"));
  await assert.rejects(write(QUESTION, "create", { data: { options: correct, onlineTest: "t-entrance", knowledgePoints: ["kp-4"] } }), code("LMS_RELATION_MISMATCH"));
  await assert.rejects(write(QUESTION, "create", { data: { options: correct, onlineTest: "t-module", knowledgePoints: ["kp-missing"] } }), code("LMS_RELATION_MISMATCH"));
  await write(QUESTION, "create", { data: { options: correct, onlineTest: "t-module", knowledgePoints: ["kp-4"] } });
  await write(QUESTION, "create", { data: { options: correct, onlineTest: "t-entrance", knowledgePoints: { connect: ["kp-5"] } } });
});

test("a question keeps its test", async () => {
  const { write } = harness();
  await assert.rejects(write(QUESTION, "update", { documentId: "q1", data: { onlineTest: "t-empty" } }), code("LMS_IMMUTABLE_IDENTITY"));
  await assert.rejects(write(QUESTION, "create", { data: { options: correct } }), code("LMS_REQUIRED_RELATION"));
});

test("testType and deliveryMode cannot change on a test with questions, and can on an empty one", async () => {
  const { write } = harness();
  await assert.rejects(write(TEST, "update", { documentId: "t-module", data: { deliveryMode: "OFFLINE" } }), code("LMS_IMMUTABLE_IDENTITY"));
  await assert.rejects(write(TEST, "update", { documentId: "t-module", data: { testType: "ENTRANCE", module: null, subjectLevel: "sl-4" } }), code("LMS_IMMUTABLE_IDENTITY"));
  await write(TEST, "update", { documentId: "t-empty", data: { deliveryMode: "OFFLINE" } });
  await write(TEST, "update", { documentId: "t-empty", data: { testType: "ENTRANCE", module: null, subjectLevel: "sl-4" } });
  await write(TEST, "update", { documentId: "t-module", data: { deliveryMode: "ONLINE", title: "Same mode restated" } });
});

test("durationSeconds 0 or negative is refused and null is accepted", async () => {
  for (const seconds of [0, -60, 90, 1.5, "600"]) assert.throws(() => assertDuration(seconds), code("LMS_FIELD_INVALID"), String(seconds));
  for (const seconds of [null, undefined, 60, 3600]) assertDuration(seconds);
  assert.throws(() => assertTestTarget("MODULE", [], []), code("LMS_REQUIRED_RELATION"));
  const { write } = harness();
  await assert.rejects(write(TEST, "update", { documentId: "t-empty", data: { durationSeconds: 0 } }), code("LMS_FIELD_INVALID"));
  await write(TEST, "update", { documentId: "t-empty", data: { durationSeconds: null } });
});

test("tests with questions or passages, and passages used by a question, cannot be deleted (document and bulk)", async () => {
  const { write, bulkDelete } = harness();
  await assert.rejects(write(TEST, "delete", { documentId: "t-module" }), code("LMS_DEPENDANTS_EXIST"));
  await assert.rejects(write(TEST, "delete", { documentId: "t-entrance" }), code("LMS_DEPENDANTS_EXIST"));
  await assert.rejects(write(PASSAGE, "delete", { documentId: "p1" }), code("LMS_DEPENDANTS_EXIST"));
  await assert.rejects(write(MODULE, "delete", { documentId: "m1" }), code("LMS_DEPENDANTS_EXIST"));
  await assert.rejects(write(TEST, "update", { documentId: "t-module", data: { questions: [] } }), code("LMS_REQUIRED_RELATION"));
  await assert.rejects(bulkDelete(TEST, { documentId: "t-module" }), code("LMS_DEPENDANTS_EXIST"));
  await assert.rejects(bulkDelete(PASSAGE, { documentId: "p1" }), code("LMS_DEPENDANTS_EXIST"));
  await assert.rejects(bulkDelete(TEST, {}), code("LMS_BULK_WRITE_FORBIDDEN"));
  await write(PASSAGE, "delete", { documentId: "p2" });
  await write(TEST, "delete", { documentId: "t-empty" });
});
