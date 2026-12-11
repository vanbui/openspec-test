import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { LMS_FILTER_RULES, composeLmsFilter, openWindow } from "../src/lms/scope/filters";
import type { LmsMembership, LmsScopeReader } from "../src/lms/scope/membership";
import { LMS_DENIED_RESOURCES, LMS_SCOPE_OPERATIONS, lmsOperationDescriptor, type LmsOperationDescriptor } from "../src/lms/scope/operations";
import {
  LMS_ADMIN_RULES, LMS_ENTITY_RULES, answerReadable, attemptReadable, criterionClasses, decideLmsScope, materializeTarget, practiceOwned, profileReadable, submissionReadable,
  type LmsBranch, type LmsScopeInput,
} from "../src/lms/scope/predicates";
import lmsRecordScope, { lmsScopeDecision } from "../src/policies/lms-record-scope";
import { serveMembership, type MembershipContext } from "../src/lms/http/membership";
import { projectForCaller } from "../src/lms/scope/projection";
import { evaluateFunctionApiGate, type GateState } from "../src/platform/function-api-gate";

// Compiled to .tmp/tests-dist/tests.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const id = (name: string) => `${name}${"0".repeat(24)}`.slice(0, 24);
type Row = { id: number; documentId: string; [attribute: string]: unknown };

const UID = {
  class: "api::lms-class.lms-class", announcement: "api::lms-announcement.lms-announcement", material: "api::lms-material.lms-material",
  recording: "api::lms-class-recording.lms-class-recording", homework: "api::lms-writing-homework.lms-writing-homework",
  criterion: "api::lms-criterion.lms-criterion", submission: "api::lms-writing-submission.lms-writing-submission", test: "api::lms-online-test.lms-online-test",
  question: "api::lms-online-test-question.lms-online-test-question", attempt: "api::lms-online-test-attempt.lms-online-test-attempt",
  answer: "api::lms-online-test-answer.lms-online-test-answer", set: "api::lms-question-set.lms-question-set", item: "api::lms-question-set-item.lms-question-set-item",
  practice: "api::lms-question-attempt.lms-question-attempt", profile: "api::lms-learner-profile.lms-learner-profile", file: "plugin::upload.file",
};

// ---- An in-memory world: classes A and B, class C with no Tutor, the four D-27 roles plus an outsider.
const user = (name: string) => ({ id: 0, documentId: id(name) });
const [s1, s2, t1, dual] = ["sone", "stwo", "tutor", "dual"].map(user);
const cls = (name: string) => ({ id: 0, documentId: id(name) });
const [A, B, C] = ["classa", "classb", "classc"].map(cls);
const mod = (name: string, lmsClass: Row | null) => ({ id: 0, documentId: id(name), lmsClass });
const [mA, mB, mBroken] = [mod("moda", A), mod("modb", B), mod("modbroken", null)];
const hwA = { id: 0, documentId: id("hwa"), module: mA }, hwB = { id: 0, documentId: id("hwb"), module: mB };
const tA = { id: 0, documentId: id("testa"), testType: "MODULE", module: mA }, tE = { id: 0, documentId: id("teste"), testType: "ENTRANCE", module: null };
const qA = { id: 0, documentId: id("qa"), onlineTest: tA }, qE = { id: 0, documentId: id("qe"), onlineTest: tE };
const atS1 = { id: 0, documentId: id("ats1"), student: s1, onlineTest: tA, attemptStatus: "IN_PROGRESS" };
const atS1E = { id: 0, documentId: id("ats1e"), student: s1, onlineTest: tE, attemptStatus: "SUBMITTED" };
const ansGood = { id: 0, documentId: id("ansgood"), attempt: atS1, question: qA }, ansCross = { id: 0, documentId: id("anscross"), attempt: atS1, question: qE };
const maths = { id: 0, documentId: id("maths") }, english = { id: 0, documentId: id("english") };
const ps1 = { id: 0, documentId: id("psone"), owner: s1, subjectLevel: { documentId: id("slmaths"), subject: maths } };
const ansOther = { id: 0, documentId: id("ansother"), attempt: { documentId: id("atother"), student: s2 }, question: qA };
const items: Record<string, Row> = {
  [id("itgood")]: { id: 0, documentId: id("itgood"), questionSet: ps1, question: qA, sourceAnswer: { ...ansGood, attempt: atS1 } },
  [id("itforeign")]: { id: 0, documentId: id("itforeign"), questionSet: ps1, question: qA, sourceAnswer: ansOther },
};
const now = new Date("2026-06-15T12:00:00.000Z");
const ann = (name: string, classes: Row[], targetAudience: string, startDate: string | null, endDate: string | null) =>
  ({ id: 0, documentId: id(name), classes, targetAudience, startDate, endDate });

const STORE: Record<string, Record<string, Row>> = {
  [UID.class]: Object.fromEntries([A, B, C].map((row) => [row.documentId, { ...row, students: row === A ? [s1] : row === B ? [s2] : [s1, s2] }])),
  [UID.material]: { [id("mata")]: { id: 0, documentId: id("mata"), module: mA }, [id("matbroken")]: { id: 0, documentId: id("matbroken"), module: mBroken } },
  [UID.recording]: { [id("recb")]: { id: 0, documentId: id("recb"), module: mB } },
  [UID.homework]: { [hwA.documentId]: hwA, [hwB.documentId]: hwB },
  [UID.criterion]: { [id("crit")]: { id: 0, documentId: id("crit"), writingHomeworks: [hwA, hwB] } },
  [UID.submission]: {
    [id("subs1a")]: { id: 0, documentId: id("subs1a"), student: s1, submissionStatus: "DRAFT", writingHomework: hwA },
    // Its homework sits in class B while its student is enrolled only in class A.
    [id("subs1b")]: { id: 0, documentId: id("subs1b"), student: s1, submissionStatus: "SUBMITTED", writingHomework: hwB },
    [id("subbroken")]: { id: 0, documentId: id("subbroken"), student: s1, submissionStatus: "DRAFT", writingHomework: { documentId: id("hwbroken"), module: mBroken } },
  },
  [UID.test]: { [tA.documentId]: tA, [tE.documentId]: tE },
  [UID.question]: { [qA.documentId]: qA, [qE.documentId]: qE },
  [UID.attempt]: { [atS1.documentId]: atS1, [atS1E.documentId]: atS1E },
  [UID.answer]: { [ansGood.documentId]: ansGood, [ansCross.documentId]: ansCross },
  [UID.set]: { [ps1.documentId]: ps1 },
  [UID.item]: items,
  [UID.practice]: {
    [id("pras1")]: { id: 0, documentId: id("pras1"), student: s1, questionSet: ps1, questionSetItem: { documentId: id("itgood"), questionSet: ps1 } },
    [id("prafree")]: { id: 0, documentId: id("prafree"), student: s1, questionSet: null, questionSetItem: null },
  },
  [UID.profile]: { [id("profs1")]: { id: 0, documentId: id("profs1"), idamboxUser: s1 }, [id("profs2")]: { id: 0, documentId: id("profs2"), idamboxUser: s2 } },
  [UID.announcement]: Object.fromEntries([
    ann("annstudents", [A], "STUDENTS", "2026-06-15T12:00:00.000Z", "2026-06-15T12:00:00.000Z"),
    ann("anntutors", [A], "TUTORS", null, null), ann("annall", [A, B], "ALL", null, "2026-06-15T12:00:00.000Z"),
    ann("annlater", [A], "ALL", "2026-06-15T12:00:00.001Z", null), ann("annover", [A], "ALL", null, "2026-06-15T11:59:59.999Z"),
  ].map((row) => [row.documentId, row])),
  [UID.file]: {
    [id("filemat")]: { id: 0, documentId: id("filemat"), related: [{ __type: UID.material, documentId: id("mata") }] },
    [id("filequestion")]: { id: 0, documentId: id("filequestion"), related: [{ __type: UID.question, documentId: qA.documentId }] },
    [id("fileorphan")]: { id: 0, documentId: id("fileorphan"), related: [] },
  },
};

function matches(row: unknown, where: Record<string, unknown>): boolean {
  if (Array.isArray(row)) return row.some((entry) => matches(entry, where));
  if (!row || typeof row !== "object") return false;
  return Object.entries(where).every(([key, condition]) => {
    const value = (row as Record<string, unknown>)[key];
    if (condition && typeof condition === "object" && ("$eq" in condition || "$in" in condition)) {
      const op = condition as { $eq?: unknown; $in?: unknown[] };
      return "$eq" in op ? value === op.$eq : (op.$in ?? []).includes(value);
    }
    if (condition && typeof condition === "object") return matches(value, condition as Record<string, unknown>);
    return value === condition;
  });
}
const reader: LmsScopeReader = {
  find: async (uid, documentId) => (STORE[uid]?.[documentId] ?? null) as never,
  findFirst: async (uid, where) => (Object.values(STORE[uid] ?? {}).find((row) => matches(row, where)) ?? null) as never,
};
const member = (who: Row, students: Row[], tutors: Row[], entrance: Row[] = []): LmsMembership => ({
  userDocumentId: who.documentId, studentClassIds: new Set(students.map((row) => row.documentId)),
  tutorClassIds: new Set(tutors.map((row) => row.documentId)), entranceTestIds: new Set(entrance.map((row) => row.documentId)),
});
const M = { s1: member(s1, [A], [], [tE]), s2: member(s2, [B], []), t1: member(t1, [], [A]), dual: member(dual, [], [B]), none: member(user("nobody"), [], []) };
const input = (membership: LmsMembership, params: Record<string, string> = {}, body: Record<string, unknown> | null = null): LmsScopeInput =>
  ({ membership, params, body, now, reader });
const rule = async (name: string, membership: LmsMembership, params: Record<string, string> = {}, body: Record<string, unknown> | null = null) =>
  (await LMS_ENTITY_RULES[name](input(membership, params, body))) === true;
const op = (operation: string) => LMS_SCOPE_OPERATIONS[operation];

test("the registry holds exactly the 111 operation URLs of the bootstrap catalogue, each with a resource, a kind and a branch", () => {
  const catalogue = JSON.parse(readFileSync(path.join(backendDir, "src", "bootstrap", "idambox-lms-role-function-api-catalogue.json"), "utf8")) as { functionApis: { url: string }[] };
  assert.deepEqual(Object.keys(LMS_SCOPE_OPERATIONS).sort(), [...new Set(catalogue.functionApis.map((api) => api.url))].sort());
  // 46 before Phase 17, plus its four new operations (lms-phase-17-*); item 5's two grants reuse existing URLs.
  // Phase 19 adds four more (lms-phase-19-timetable-attendance items 3 to 6); Phase 20 eight Parent operations (items 7 to 9).
  assert.equal(Object.keys(LMS_SCOPE_OPERATIONS).length, 111);
  for (const [operation, descriptor] of Object.entries(LMS_SCOPE_OPERATIONS)) {
    assert.ok(descriptor.resource && descriptor.kind && (descriptor.student || descriptor.tutor || descriptor.parent || descriptor.admin), operation);
    // A Parent operation has the Parent branch only: Parent Functions are disjoint from Student and Tutor ones.
    if (descriptor.parent) assert.ok(!descriptor.student && !descriptor.tutor, operation);
    for (const name of [descriptor.student, descriptor.tutor, descriptor.parent, descriptor.admin].filter(Boolean) as string[]) {
      assert.ok(name in LMS_ENTITY_RULES || name in LMS_FILTER_RULES || name in LMS_ADMIN_RULES, `${operation}: ${name}`);
    }
    for (const param of descriptor.params) assert.ok(operation.includes(`{${param}}`), `${operation}: ${param}`);
  }
});

test("every approved protected operation has its exact scope descriptor and documentId parameters", () => {
  const record = readFileSync(path.resolve(backendDir, "../../docs/contract-gaps/lms-endpoint-contract.md"), "utf8");
  const ledger = JSON.parse(record.split("```json\n")[1].split("\n```")[0]) as {
    operations: { method: string; path: string; functionAPI: string | null; parameters: Record<string, unknown>;
      scope: { resource: string; kind: string; student?: string | null; tutor?: string | null } }[];
  };
  const protectedRows = ledger.operations.filter((row) => row.functionAPI);
  assert.equal(protectedRows.length, 43);
  // lms-phase-17-tutor-workspace item 5: the two homework reads gain their approved Tutor branch.
  const phase17Tutor: Record<string, string> = { "GET:/api/v1/lms/writing_homeworks": "tutor-homeworks", "GET:/api/v1/lms/writing_homeworks/{homeworkId}": "tutor-homework" };
  for (const row of protectedRows) {
    const key = `${row.method}:${row.path}`;
    if (phase17Tutor[key]) row.scope = { ...row.scope, tutor: phase17Tutor[key] };
    const descriptor = op(`${row.method}:${row.path}`);
    assert.deepEqual({ resource: descriptor.resource, kind: descriptor.kind,
      student: descriptor.student ?? null, tutor: descriptor.tutor ?? null, params: [...descriptor.params] },
    { resource: row.scope.resource, kind: row.scope.kind,
      student: row.scope.student ?? null, tutor: row.scope.tutor ?? null, params: Object.keys(row.parameters) }, row.path);
  }
  assert.equal(lmsOperationDescriptor("GET:/api/v1/current_user/effective_access"), null);
  for (const operation of ["GET:/api/lms-modules", "POST:/api/lms-classes", "DELETE:/api/v1/lms/classes/{classId}"])
    assert.equal(lmsOperationDescriptor(operation), null);
});

test("Student detail delegates the existing test predicate and has no Tutor branch", async () => {
  const descriptor = op("GET:/api/v1/lms/online_tests/{testId}");
  assert.deepEqual(descriptor, { resource: "online-test", kind: "entity", params: ["testId"], student: "student-test" });
  for (const [membership, testId, allowed] of [[M.s1, tA.documentId, true], [M.s2, tA.documentId, false],
    [M.dual, tA.documentId, false]] as const) {
    const result = await decideLmsScope(descriptor, ["student", "tutor"], { ...input(membership), params: { testId } });
    assert.equal(!!result, allowed);
    if (result) assert.deepEqual(result.branches, ["student"]);
  }
});

test("an unknown operation and a descriptor without a branch rule both deny", async () => {
  assert.equal(lmsOperationDescriptor("GET:/api/v1/lms/unknown"), null);
  assert.equal(lmsOperationDescriptor("constructor"), null);
  assert.equal(lmsOperationDescriptor(undefined), null);
  const bare: LmsOperationDescriptor = { resource: "class", kind: "entity", params: [] };
  assert.equal(await decideLmsScope(bare, ["student", "tutor"], input(M.s1)), null);
  assert.equal(await decideLmsScope({ ...bare, student: "no-such-rule" }, ["student"], input(M.s1)), null);
});

test("enrolment, event log, writing AI settings and exam tokens have no operation, and profile writes are own-only", () => {
  const resources = new Set(Object.values(LMS_SCOPE_OPERATIONS).map((descriptor) => descriptor.resource as string));
  for (const denied of LMS_DENIED_RESOURCES) assert.equal(resources.has(denied), false, denied);
  const write = op("PUT:/api/v1/lms/me/profile");
  assert.deepEqual([write.kind, write.params, write.student, write.tutor], ["write", [], "self", "self"]);
  assert.ok(!write.writable?.some((field) => ["points", "enrolmentSource", "campus", "idamboxUser"].includes(field)));
  assert.ok(!op("PUT:/api/v1/lms/writing_submissions/{submissionId}/marking").writable?.some((field) => /^(published|releasedAt|publishedBy)$/.test(field)));
});

test("collection filters are built from membership and composed with a caller filter that can only narrow", async () => {
  const classes = await decideLmsScope(op("GET:/api/v1/lms/classes"), ["student"], input(M.s1));
  assert.deepEqual(classes, { branches: ["student"], filter: { documentId: { $in: [A.documentId] } } });
  const forged = { documentId: { $in: [B.documentId] } };
  const composed = composeLmsFilter(classes!.filter!, forged);
  assert.deepEqual(composed, { $and: [{ documentId: { $in: [A.documentId] } }, forged] });
  assert.deepEqual(composeLmsFilter({ a: 1 }, undefined), { $and: [{ a: 1 }, {}] });
  assert.deepEqual(composeLmsFilter({ a: 1 }, ["$or"]), { $and: [{ a: 1 }, {}] });
  const own = { student: { documentId: { $eq: s1.documentId } } };
  assert.deepEqual((await decideLmsScope(op("GET:/api/v1/lms/writing_submissions"), ["student"], input(M.s1)))?.filter, own);
  assert.deepEqual((await decideLmsScope(op("GET:/api/v1/lms/question_sets"), ["student"], input(M.s1)))?.filter, { owner: own.student });
  assert.deepEqual((await decideLmsScope(op("GET:/api/v1/lms/progress/mastery"), ["student"], input(M.s1)))?.filter, own);
  assert.deepEqual((await decideLmsScope(op("GET:/api/v1/lms/materials"), ["tutor"], input(M.t1)))?.filter, { module: { lmsClass: { documentId: { $in: [A.documentId] } } } });
  assert.deepEqual((await decideLmsScope(op("GET:/api/v1/lms/practice/{subjectId}"), ["student"], input(M.s1, { subjectId: maths.documentId })))?.filter,
    { $and: [{ owner: own.student }, { subjectLevel: { subject: { documentId: { $eq: maths.documentId } } } }] });
  const tests = (await decideLmsScope(op("GET:/api/v1/lms/online_tests"), ["student"], input(M.s1)))?.filter as { $or: unknown[] };
  assert.deepEqual(tests.$or[1], { $and: [{ testType: { $eq: "ENTRANCE" } }, { documentId: { $in: [tE.documentId] } }] });
  // Filters for modules, announcements, homework and the open-homework feed are built for both branches where catalogued.
  for (const name of ["student-announcements", "tutor-announcements", "student-homeworks", "student-open-homeworks", "tutored-submissions", "own-practice-sets"]) {
    assert.ok(LMS_FILTER_RULES[name](input(M.t1, { subjectId: maths.documentId })), name);
  }
});

test("each branch applies only when its condition holds, and the dual person gets the union of both, never more", async () => {
  const list = op("GET:/api/v1/lms/writing_submissions");
  const dualPerson = member(dual, [A], [B]);
  const both = await decideLmsScope(list, ["student", "tutor"], input(dualPerson));
  assert.deepEqual(both, { branches: ["student", "tutor"], filter: { $or: [
    { student: { documentId: { $eq: dual.documentId } } },
    { writingHomework: { module: { lmsClass: { documentId: { $in: [B.documentId] } } } } },
  ] } });
  assert.deepEqual((await decideLmsScope(list, ["tutor"], input(dualPerson)))?.branches, ["tutor"]);
  // A Tutor-only operation is not widened by the Student branch, and a Student-only one not by the Tutor branch.
  assert.equal(await decideLmsScope(op("GET:/api/v1/lms/question_sets"), ["tutor"], input(M.t1)), null);
  assert.equal(await decideLmsScope(op("PUT:/api/v1/lms/writing_submissions/{submissionId}/marking"), ["student"], input(M.s1, { submissionId: id("subs1a") })), null);
  const entity = op("GET:/api/v1/lms/classes/{classId}");
  assert.deepEqual(await decideLmsScope(entity, ["student", "tutor"], input(member(dual, [A], [B]), { classId: B.documentId })), { branches: ["tutor"] });
  assert.equal(await decideLmsScope(entity, ["student", "tutor"], input(member(dual, [A], [B]), { classId: C.documentId })), null);
});

test("materials, recordings, homework and criteria reach their class through module", async () => {
  assert.equal(await rule("student-material", M.s1, { materialId: id("mata") }), true);
  assert.equal(await rule("student-material", M.s2, { materialId: id("mata") }), false);
  assert.equal(await rule("tutor-material", M.dual, { materialId: id("recb") }), true);
  assert.equal(await rule("tutor-material", M.t1, { materialId: id("recb") }), false);
  assert.equal(await rule("student-material", M.s1, { materialId: id("matbroken") }), false);
  assert.equal(await rule("student-material", M.s1, { materialId: id("missing") }), false);
  assert.equal(await rule("student-homework", M.s1, { homeworkId: hwA.documentId }), true);
  assert.equal(await rule("student-homework", M.s1, { homeworkId: hwB.documentId }), false);
  assert.deepEqual(await criterionClasses(reader, id("crit")), [A.documentId, B.documentId]);
});

test("a submission is visible to its owner and to its homework class's Tutors only", async () => {
  const crossClass = { submissionId: id("subs1b") };
  assert.equal(await rule("student-submission", M.s1, crossClass), true);
  assert.equal(await rule("tutor-submission", M.dual, crossClass), true);
  assert.equal(await rule("tutor-submission", M.t1, crossClass), false);
  assert.equal(await rule("student-submission", M.s2, crossClass), false);
  assert.equal(await rule("own-draft-submission", M.s1, { submissionId: id("subs1a") }), true);
  assert.equal(await rule("own-draft-submission", M.s1, crossClass), false);
  assert.equal(await rule("student-submission", M.s1, { submissionId: id("subbroken") }), false);
  assert.equal(await submissionReadable(input(M.t1), "tutor", id("subs1a")), true);
});

test("creates force the caller as owner: a client student value denies and the parent must be readable", async () => {
  assert.equal(await rule("submission-create", M.s1, {}, { homeworkId: hwA.documentId, submissionText: "x" }), true);
  assert.equal(await rule("submission-create", M.s1, {}, { homeworkId: hwA.documentId, student: s1.documentId }), false);
  assert.equal(await rule("submission-create", M.s1, {}, { homeworkId: hwB.documentId }), false);
  assert.equal(await rule("submission-create", M.s1, {}, { homeworkId: 7 }), false);
  assert.equal(await rule("submission-create", M.s1, {}, null), false);
  assert.equal(await rule("attempt-create", M.s1, { testId: tA.documentId }, {}), true);
  assert.equal(await rule("attempt-create", M.s1, { testId: tA.documentId }, { student: s2.documentId }), false);
  const practice = { questionSetId: ps1.documentId, itemId: id("itgood"), questionId: qA.documentId };
  assert.equal(await rule("practice-attempt-create", M.s1, { subjectId: maths.documentId }, practice), true);
  assert.equal(await rule("practice-attempt-create", M.s1, { subjectId: english.documentId }, practice), false);
  assert.equal(await rule("practice-attempt-create", M.s2, { subjectId: maths.documentId }, practice), false);
  assert.equal(await rule("practice-attempt-create", M.s1, { subjectId: maths.documentId }, { ...practice, questionId: qE.documentId }), false);
  assert.equal(await rule("practice-attempt-create", M.s1, { subjectId: maths.documentId }, { ...practice, student: s1.documentId }), false);
});

test("module tests go through their class; entrance tests through the Student's own assignment and never to Tutors", async () => {
  assert.equal(await rule("attempt-create", M.s1, { testId: tE.documentId }, {}), true);
  assert.equal(await rule("attempt-create", M.s2, { testId: tE.documentId }, {}), false);
  assert.equal(await rule("attempt-create", M.s2, { testId: tA.documentId }, {}), false);
  assert.equal(await rule("tutored-module-test", M.t1, { testId: tA.documentId }), true);
  assert.equal(await rule("tutored-module-test", M.t1, { testId: tE.documentId }), false);
  assert.equal(await rule("tutored-module-test", member(t1, [], [A, B, C]), { testId: tE.documentId }), false);
});

test("attempts and answers: owner or the test's class Tutor, and an answer's question belongs to the attempt's test", async () => {
  const attempt = { testId: tA.documentId, attemptId: atS1.documentId };
  assert.equal(await rule("own-in-progress-attempt", M.s1, attempt, { answers: [{ questionId: qA.documentId }] }), true);
  assert.equal(await rule("own-in-progress-attempt", M.s1, attempt, { answers: [{ questionId: qE.documentId }] }), false);
  assert.equal(await rule("own-in-progress-attempt", M.s1, attempt, { answers: "all" }), false);
  assert.equal(await rule("own-in-progress-attempt", M.s2, attempt), false);
  assert.equal(await rule("own-in-progress-attempt", M.s1, { testId: tE.documentId, attemptId: atS1.documentId }), false);
  assert.equal(await rule("own-submitted-attempt", M.s1, { testId: tE.documentId }), true);
  assert.equal(await rule("own-submitted-attempt", M.s1, { testId: tA.documentId }), false);
  assert.equal(await attemptReadable(input(M.t1), "tutor", atS1.documentId), true);
  assert.equal(await attemptReadable(input(M.dual), "tutor", atS1.documentId), false);
  assert.equal(await attemptReadable(input(M.t1), "tutor", atS1E.documentId), false);
  assert.equal(await answerReadable(input(M.s1), "student", ansGood.documentId), true);
  assert.equal(await answerReadable(input(M.s1), "student", ansCross.documentId), false);
});

test("question sets, items and practice attempts are reached by their owner only, with an agreeing chain", async () => {
  assert.equal(await practiceOwned(input(M.s1), "set", ps1.documentId), true);
  assert.equal(await practiceOwned(input(M.s2), "set", ps1.documentId), false);
  assert.equal(await practiceOwned(input(M.s1), "item", id("itgood")), true);
  assert.equal(await practiceOwned(input(M.s1), "item", id("itforeign")), false);
  assert.equal(await practiceOwned(input(M.s1), "attempt", id("pras1")), true);
  assert.equal(await practiceOwned(input(M.s1), "attempt", id("prafree")), true);
  assert.equal(await practiceOwned(input(M.t1), "attempt", id("pras1")), false);
});

test("a learner profile is own, or for the Tutor branch a student of a tutored class", async () => {
  assert.equal(await profileReadable(input(M.s1), "student", id("profs1")), true);
  assert.equal(await profileReadable(input(M.s1), "student", id("profs2")), false);
  assert.equal(await profileReadable(input(M.t1), "tutor", id("profs1")), true);
  assert.equal(await profileReadable(input(M.t1), "tutor", id("profs2")), false);
  assert.equal(await profileReadable(input(M.t1), "student", id("profs1")), false);
});

test("announcements need membership, the branch audience and an open window inclusive at both ends", async () => {
  const see = (name: string, membership: LmsMembership, branch: LmsBranch) => rule(`${branch}-announcement`, membership, { announcementId: id(name) });
  assert.equal(await see("annstudents", M.s1, "student"), true);
  assert.equal(await see("annstudents", M.t1, "tutor"), false);
  assert.equal(await see("anntutors", M.t1, "tutor"), true);
  assert.equal(await see("anntutors", M.s1, "student"), false);
  assert.equal(await see("annall", M.s2, "student"), true);
  assert.equal(await see("annall", M.dual, "tutor"), true);
  assert.equal(await see("annlater", M.s1, "student"), false);
  assert.equal(await see("annover", M.s1, "student"), false);
  assert.equal(await see("annall", M.none, "student"), false);
  assert.deepEqual(openWindow(now), { $and: [
    { $or: [{ startDate: { $null: true } }, { startDate: { $lte: now.toISOString() } }] },
    { $or: [{ endDate: { $null: true } }, { endDate: { $gte: now.toISOString() } }] },
  ] });
  // Class C has no Tutor, so no Tutor branch reaches it.
  assert.deepEqual(LMS_FILTER_RULES["tutor-announcements"](input(M.none)), { $and: [{ classes: { documentId: { $in: [] } } },
    { targetAudience: { $in: ["TUTORS", "ALL"] } }, openWindow(now)] });
});

test("a private file is readable only through a readable owning record", async () => {
  assert.equal(await rule("student-file", M.s1, { fileId: id("filemat") }), true);
  assert.equal(await rule("student-file", M.s2, { fileId: id("filemat") }), false);
  assert.equal(await rule("tutor-file", M.t1, { fileId: id("filequestion") }), true);
  assert.equal(await rule("student-file", M.s2, { fileId: id("filequestion") }), false);
  assert.equal(await rule("student-file", M.s1, { fileId: id("fileorphan") }), false);
  assert.equal(await rule("student-file", M.s1, { fileId: id("filemissing") }), false);
});

test("without the gate's admission (inactive, anonymous or unbound callers never get one) the policy denies", async () => {
  const strapi = { db: { query: () => { throw new Error("no read may happen before admission"); } } };
  const messages: string[] = [];
  const forbidden = (message: string) => { messages.push(message); return false; };
  const operation = "GET:/api/v1/lms/classes/{classId}";
  for (const state of [{}, { idamboxUser: { documentId: s1.documentId } }, { idamboxUser: { documentId: s1.documentId }, idamboxClient: { clientId: null, application: "lms" } }]) {
    assert.equal(await lmsRecordScope({ state, params: { classId: A.documentId }, forbidden } as never, { operation }, { strapi } as never), false);
  }
  assert.deepEqual(new Set(messages), new Set(["LMS record access is denied."]));
});

test("module filters target the row's class and preserve empty and dual membership", () => {
  for (const branch of ["student", "tutor"] as const) {
    const membership = member(s1, [A], [B]);
    assert.deepEqual(LMS_FILTER_RULES[`${branch}-modules`](input(membership)),
      { lmsClass: { documentId: { $in: [branch === "student" ? A.documentId : B.documentId] } } });
    assert.deepEqual(LMS_FILTER_RULES[`${branch}-modules`](input(M.none)), { lmsClass: { documentId: { $in: [] } } });
  }
});

test("module and media rules use only their exact UID and parameter and deny broken or foreign chains", async () => {
  for (const [resource, uid, param] of [
    ["module", "api::lms-module.lms-module", "moduleId"],
    ["class-recording", UID.recording, "recordingId"],
    ["homework-video", "api::lms-homework-video.lms-homework-video", "videoId"],
  ]) {
    for (const branch of ["student", "tutor"] as const) {
      for (const parent of [A, B, null]) {
        const calls: string[] = [];
        const target = { id: 1, documentId: id("target"), ...(resource === "module" ? { lmsClass: parent } : { module: mod("parent", parent) }) };
        const scoped = input(branch === "student" ? M.s1 : M.t1, { [param]: target.documentId, materialId: id("decoy") });
        scoped.reader = { findFirst: async () => { throw new Error("unexpected collection read"); },
          find: async (actualUid, documentId) => { calls.push(actualUid); assert.equal(actualUid, uid); assert.equal(documentId, target.documentId); return target; } };
        assert.equal(await LMS_ENTITY_RULES[`${branch}-${resource}`](scoped), parent === A);
        assert.deepEqual(calls, [uid]);
        scoped.reader.find = async () => ({ ...target, documentId: id("mismatch") });
        assert.equal(await LMS_ENTITY_RULES[`${branch}-${resource}`](scoped), false);
        scoped.reader.find = async () => ({ ...target, module: { lmsClass: A }, lmsClass: null });
        assert.equal(await LMS_ENTITY_RULES[`${branch}-${resource}`](scoped), false);
        scoped.reader.find = async () => null;
        assert.equal(await LMS_ENTITY_RULES[`${branch}-${resource}`](scoped), false);
        scoped.params = { materialId: target.documentId };
        scoped.reader.find = async () => { throw new Error("missing parameter must deny before read"); };
        assert.equal(await LMS_ENTITY_RULES[`${branch}-${resource}`](scoped), false);
      }
    }
  }
});

test("dedicated submit rules admit owned retries but keep save/update strict and recheck eligibility", async () => {
  for (const status of ["DRAFT", "SUBMITTED", "MARKED"]) {
    const scoped = input(M.s1, { submissionId: id("submission") });
    scoped.reader = { ...reader, find: async () => ({ id: 1, documentId: id("submission"), student: s1, writingHomework: hwA, submissionStatus: status }) };
    assert.equal(await LMS_ENTITY_RULES["own-submittable-submission"](scoped), status !== "MARKED");
    assert.equal(await LMS_ENTITY_RULES["own-draft-submission"](scoped), status === "DRAFT");
    scoped.body = { student: s2.documentId };
    assert.equal(await LMS_ENTITY_RULES["own-submittable-submission"](scoped), false);
    scoped.body = null;
    scoped.membership = M.s2;
    assert.equal(await LMS_ENTITY_RULES["own-submittable-submission"](scoped), false);
    scoped.membership = member(s1, [], []);
    assert.equal(await LMS_ENTITY_RULES["own-submittable-submission"](scoped), false);
  }
  for (const status of ["IN_PROGRESS", "SUBMITTED", "UNKNOWN"]) {
    const scoped = input(M.s1, { testId: tA.documentId, attemptId: atS1.documentId });
    scoped.reader = { ...reader, find: async (uid, documentId, populate) => uid === UID.attempt ? { ...atS1, attemptStatus: status } : reader.find(uid, documentId, populate) };
    assert.equal(await LMS_ENTITY_RULES["own-submittable-attempt"](scoped), status !== "UNKNOWN");
    assert.equal(await LMS_ENTITY_RULES["own-in-progress-attempt"](scoped), status === "IN_PROGRESS");
    scoped.body = { answers: [{ questionId: qA.documentId, selectedOptionIndices: [0] }] };
    assert.equal(await LMS_ENTITY_RULES["own-submittable-attempt"](scoped), status !== "UNKNOWN");
    scoped.body = { answers: [{ questionId: qE.documentId, selectedOptionIndices: [0] }] };
    assert.equal(await LMS_ENTITY_RULES["own-submittable-attempt"](scoped), false);
    scoped.body = { score: 100 };
    assert.equal(await LMS_ENTITY_RULES["own-submittable-attempt"](scoped), false);
    scoped.body = null;
    scoped.params = { ...scoped.params, testId: tE.documentId };
    assert.equal(await LMS_ENTITY_RULES["own-submittable-attempt"](scoped), false);
    scoped.params = { testId: tA.documentId, attemptId: atS1.documentId };
    scoped.membership = member(s1, [], []);
    assert.equal(await LMS_ENTITY_RULES["own-submittable-attempt"](scoped), false);
  }
});

test("materialise accepts only one owned submitted attempt with a complete eligible subject chain", async () => {
  const subjectLevel = { id: 1, documentId: id("subjectlevel"), subject: maths, level: { documentId: id("level") } };
  for (const entrance of [false, true]) {
    const testRow = { ...tA, testType: entrance ? "ENTRANCE" : "MODULE", module: entrance ? null : { ...mA, lmsClass: { ...A, subjectLevel } }, subjectLevel: entrance ? subjectLevel : null };
    let attempt: Row = { ...atS1, attemptStatus: "SUBMITTED" };
    let currentTest: Row | null = testRow;
    const scoped = input(member(s1, [A], [], [tA]), {}, { attemptId: atS1.documentId });
    scoped.reader = { ...reader, find: async (uid, documentId) => {
      if (uid === UID.attempt) { assert.equal(documentId, atS1.documentId); return attempt; }
      if (uid === UID.test) return currentTest;
      throw new Error("scope must not read or write unrelated resources");
    } };
    const allowed = () => LMS_ENTITY_RULES["materialize-owned-attempt"](scoped);
    assert.equal(await allowed(), true);
    assert.deepEqual(await materializeTarget(scoped), { ownerDocumentId: s1.documentId, subjectLevelDocumentId: subjectLevel.documentId });
    for (const body of [null, { attemptId: 1 }, { attemptId: { documentId: atS1.documentId } }, { attemptId: atS1.documentId, owner: s2.documentId }, { attemptId: atS1.documentId, subjectLevel: subjectLevel.documentId }]) {
      scoped.body = body;
      assert.equal(await allowed(), false);
    }
    scoped.body = { attemptId: atS1.documentId };
    attempt = { ...attempt, student: s2 };
    assert.equal(await allowed(), false);
    attempt = { ...attempt, student: s1, attemptStatus: "IN_PROGRESS" };
    assert.equal(await allowed(), false);
    attempt = { ...attempt, attemptStatus: "SUBMITTED" };
    scoped.membership = member(s1, [], []);
    assert.equal(await allowed(), false);
    scoped.membership = member(s1, [A], [], [tA]);
    currentTest = { ...testRow, module: null, subjectLevel: null };
    assert.equal(await allowed(), false);
    currentTest = { ...testRow, ...(entrance ? { module: mA } : { subjectLevel }) };
    assert.equal(await allowed(), false);
    currentTest = { ...testRow, documentId: id("mismatch") };
    assert.equal(await allowed(), false);
    currentTest = null;
    assert.equal(await allowed(), false);
  }
});

test("nested module media projections contain safe summaries and namespaced files only", () => {
  const file = { documentId: id("file"), name: "lesson.pdf", mime: "application/pdf", size: 12, url: "private", provider: "secret", hash: "secret" };
  const video = { documentId: id("video"), title: "Lesson", videoProviderId: "secret", videoEmbedUrl: "private", videoThumbnailUrl: "private", videoFile: file };
  const decision = { branches: ["student"] as const, callerDocumentId: s1.documentId };
  const out = projectForCaller("module", { documentId: mA.documentId, classRecordings: [video], homeworkVideos: [video], materials: [{ pdf: file }] }, decision);
  assert.equal(JSON.stringify(out).includes("secret"), false);
  assert.equal(JSON.stringify(out).includes("private"), false);
  assert.deepEqual(projectForCaller("file", file, decision), { documentId: file.documentId, name: file.name, mime: file.mime, size: 12, downloadUrl: `/api/v1/lms/files/${file.documentId}` });
  assert.deepEqual(projectForCaller("class-recording", video, decision), projectForCaller("homework-video", video, decision));
});

test("production grant admission and scope policy admit granted descriptors and deny operations absent from caller grants", async () => {
  const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = "true";
  try {
    const operation = "GET:/api/v1/lms/classes/{classId}";
    let reads = 0;
    const host = {
      documents: () => ({ findMany: async () => [] }),
      db: {
        metadata: { get: () => ({ attributes: Object.fromEntries(["students", "tutors"].map((key) => [key,
          { joinTable: { name: key, joinColumn: { name: "class_id" }, inverseJoinColumn: { name: "user_id" } } }])) }) },
        getConnection: (table: string) => ({ select: () => ({ where: async () => table === "students" ? [{ class_id: 1 }] : [] }) }),
        query: (uid: string) => {
          reads++;
          return {
            findOne: async () => {
              assert.equal(uid, "api::idambox-user.idambox-user");
              return { ...s1, id: 1, accountStatus: "active", grantsGeneration: 0 };
            },
            findMany: async () => {
              if (uid === "api::application.application") return [{ applicationStatus: "active" }];
              if (uid === "api::role.role") return [{ name: "Student", functions: [{ functionApis: [{ url: operation }] }] }];
              if (uid === UID.class) return [A];
              if (uid === "api::lms-online-test-assignment.lms-online-test-assignment") return [];
              throw new Error(`unexpected read ${uid}`);
            },
          };
        },
      },
    };
    const state: GateState = { idamboxUser: s1, idamboxClient: { application: "lms", clientId: "lms-test" } };
    assert.equal((await evaluateFunctionApiGate(host as never, state, { application: "lms", operation })).ok, true);
    const context = { state, params: { classId: A.documentId } };
    assert.equal(await lmsRecordScope(context, { operation }, { strapi: host } as never), true);
    assert.equal(lmsScopeDecision(state)?.projection?.resource, "class");
    context.params.classId = B.documentId;
    assert.equal(await lmsRecordScope(context, { operation }, { strapi: host } as never), false);
    assert.equal(lmsScopeDecision(state), null);
    const before = reads;
    for (const ungranted of ["GET:/api/v1/lms/modules", "GET:/api/v1/lms/class_recordings/{recordingId}", "POST:/api/v1/lms/question_sets/materialize"]) {
      assert.equal(await lmsRecordScope(context, { operation: ungranted }, { strapi: host } as never), false);
    }
    assert.equal(reads, before);
    state.idamboxClient = { application: "csrm", clientId: "csrm-test" };
    assert.equal(await lmsRecordScope(context, { operation }, { strapi: host } as never), false);
    assert.equal(reads, before);
  } finally {
    if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED;
    else process.env.IDAMBOX_APP_LMS_ENABLED = saved;
  }
});


test("membership self read requires both private admissions, uses only Student classes and returns safe failures", async () => {
  const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = "true";
  const operation = "GET:/api/v1/lms/me/membership";
  try {
    for (const enrolled of [false, true]) {
      let membershipFails = false;
      let membershipReads = 0;
      const host = {
        documents: () => ({ findMany: async () => [] }),
        db: {
          metadata: { get: () => ({ attributes: Object.fromEntries(["students", "tutors"].map(key => [key,
            { joinTable: { name: key, joinColumn: { name: "class_id" }, inverseJoinColumn: { name: "user_id" } } }])) }) },
          getConnection: (table: string) => ({ select: () => ({ where: async () => {
            membershipReads++;
            if (membershipFails) throw new Error("private database detail");
            return table === "tutors" || enrolled ? [{ class_id: 1 }] : [];
          } }) }),
          query: (uid: string) => ({
            findOne: async () => ({ ...s1, id: 1, accountStatus: "active", grantsGeneration: 0 }),
            findMany: async () => {
              if (uid === "api::application.application") return [{ applicationStatus: "active" }];
              if (uid === "api::role.role") return [{ name: "Student", functions: [{ functionApis: [{ url: operation }] }] }];
              if (uid === UID.class) return [A];
              if (uid === "api::lms-online-test-assignment.lms-online-test-assignment") return [];
              throw new Error(`unexpected read ${uid}`);
            },
          }),
        },
      };
      const headers: Record<string, string> = {};
      const state: GateState = { idamboxUser: s1, idamboxClient: { application: "lms", clientId: "lms-test" } };
      const context: MembershipContext = { state, params: {}, query: {}, request: { body: {} },
        set: (name, value) => { headers[name] = value; } };
      await assert.rejects(() => serveMembership(host as never, context), { status: 403 });
      assert.equal(membershipReads, 0);
      assert.equal((await evaluateFunctionApiGate(host as never, state, { application: "lms", operation })).ok, true);
      await assert.rejects(() => serveMembership(host as never, context), { status: 403 });
      assert.equal(await lmsRecordScope(context, { operation }, { strapi: host } as never), true);
      assert.equal(lmsScopeDecision(state)?.projection, null);
      assert.deepEqual(await serveMembership(host as never, context), { data: { hasStudentEnrolment: enrolled } });
      assert.equal(headers["Cache-Control"], "private, no-store");
      for (const invalid of [{ query: { userId: s2.documentId } }, { params: { userId: s2.documentId } },
        { request: { body: { user: s2.documentId } } }, { request: { body: {}, headers: { "content-length": "2" } } }]) {
        const before: number = membershipReads;
        await assert.rejects(() => serveMembership(host as never, { ...context, ...invalid }), { status: 400 });
        assert.equal(membershipReads, before);
      }
      membershipFails = true;
      await assert.rejects(() => serveMembership(host as never, context), { status: 503, message: "LMS membership is unavailable." });
      await assert.rejects(() => lmsRecordScope(context, { operation }, { strapi: host } as never), { status: 503, message: "LMS membership is unavailable." });
      membershipFails = false;
      assert.equal(await lmsRecordScope(context, { operation }, { strapi: host } as never), true);
      const before: number = membershipReads;
      state.idamboxUser = s2;
      await assert.rejects(() => serveMembership(host as never, context), { status: 403 });
      state.idamboxUser = s1;
      state.idamboxClient = { application: "csrm", clientId: "csrm-test" };
      await assert.rejects(() => serveMembership(host as never, context), { status: 403 });
      assert.equal(membershipReads, before);
    }
    assert.deepEqual(lmsOperationDescriptor(operation), { resource: "membership", kind: "self", params: [], student: "self", tutor: "self" });
  } finally {
    if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED;
    else process.env.IDAMBOX_APP_LMS_ENABLED = saved;
  }
});

test("Administrator branch requires exact explicit non-birthright Role holding this operation through private admission", async () => {
  const saved = process.env.IDAMBOX_APP_LMS_ENABLED;
  process.env.IDAMBOX_APP_LMS_ENABLED = "true";
  const operation = "GET:/api/v1/lms/admin/enrolments";
  try {
    for (const [name, birthright, granted, expected] of [
      ["LMS Administrator", false, true, true], ["Tutor", false, true, false], ["Parent", false, true, false],
      ["Security Analyst", false, true, false], ["LMS Administrator", true, true, false], ["LMS Administrator", false, false, false],
    ] as const) {
      const role = { name, birthright, functions: [{ functionApis: granted ? [{ url: operation }] : [] }] };
      const host = { documents: () => ({ findMany: async () => [] }), db: { query: (uid: string) => ({
        findOne: async () => ({ ...s1, id: 1, accountStatus: "active", grantsGeneration: 0 }),
        findMany: async (args: { where?: { birthright?: unknown } }) => uid === "api::application.application" ? [{ applicationStatus: "active" }]
          : uid === "api::role.role" ? args.where?.birthright ? [] : [role] : [],
      }) } };
      const state: GateState = { idamboxUser: s1, idamboxClient: { application: "lms", clientId: "lms-test" } };
      const gate = await evaluateFunctionApiGate(host as never, state, { application: "lms", operation });
      const context = { state, params: {}, request: { body: { data: { admin: true } } } };
      assert.equal(gate.ok && await lmsRecordScope(context, { operation }, { strapi: host } as never), expected, name);
      assert.equal(lmsScopeDecision(state)?.branches.includes("admin") ?? false, expected);
      if (expected) {
        assert.deepEqual(lmsScopeDecision(state)?.filter, {});
        state.idamboxClient = { application: "csrm", clientId: "csrm-test" };
        assert.equal(await lmsRecordScope(context, { operation }, { strapi: host } as never), false);
      }
    }
  } finally { if (saved === undefined) delete process.env.IDAMBOX_APP_LMS_ENABLED; else process.env.IDAMBOX_APP_LMS_ENABLED = saved; }
});

test("all eight Administrator rules exist, resolve persisted targets and deny unknown rules and foreign previews", async () => {
  assert.equal(Object.keys(LMS_ADMIN_RULES).length, 8);
  const collection = op("GET:/api/v1/lms/admin/enrolments");
  assert.deepEqual(await decideLmsScope(collection, ["admin"], input(M.none)), { branches: ["admin"], filter: {} });
  assert.equal(await decideLmsScope({ ...collection, admin: "unknown" }, ["admin"], input(M.none)), null);
  const detail = op("GET:/api/v1/lms/admin/enrolments/{enrolmentId}");
  assert.equal(await decideLmsScope(detail, ["admin"], input(M.none, { enrolmentId: id("missing") })), null);
  const preview = op("GET:/api/v1/lms/admin/imports/{previewId}");
  const scope = input(M.s1, { previewId: id("preview") });
  scope.reader = { ...reader, find: async () => ({ id: 1, documentId: id("preview"), actor: s2, status: "READY", expiresAt: "2099-01-01T00:00:00.000Z" }) };
  assert.equal(await decideLmsScope(preview, ["admin"], scope), null);
  scope.reader = { ...reader, find: async () => ({ id: 1, documentId: id("preview"), actor: s1, status: "READY", expiresAt: "2099-01-01T00:00:00.000Z" }) };
  assert.ok(await decideLmsScope(preview, ["admin"], scope));
});


test("Administrator operations cannot reuse generic learner, content or marking projectors", () => {
  for (const resource of ["enrolment", "event-log", "learner-profile", "class", "writing-submission", "online-test-question"]) {
    assert.throws(() => projectForCaller(resource, { documentId: id("secret"), finalScore: 99 }, { branches: ["admin"], callerDocumentId: s1.documentId }), /LMS_PROJECTION_DENIED/);
  }
});


test("only commit admission lets an owned committed or expired preview reach authorized replay", async () => {
  const commit = "POST:/api/v1/lms/admin/imports/{previewId}/commit", read = "GET:/api/v1/lms/admin/imports/{previewId}";
  for (const status of ["READY", "INVALID", "COMMITTED", "EXPIRED"]) for (const owner of [s1, s2]) {
    const scope = input(M.s1, { previewId: id("preview") });
    scope.reader = { ...reader, find: async () => ({ id: 1, documentId: id("preview"), actor: owner, status, expiresAt: "2000-01-01T00:00:00.000Z" }) };
    assert.equal(!!await decideLmsScope(op(commit), ["admin"], { ...scope, operation: commit }), owner === s1);
    assert.equal(await decideLmsScope(op(read), ["admin"], { ...scope, operation: read }), null);
  }
});
