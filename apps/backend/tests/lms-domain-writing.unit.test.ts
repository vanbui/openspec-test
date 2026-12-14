import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";

import { registerLmsModel } from "../src/lms/register";
import {
  assertFinalScore, assertNoReleaseData, assertSubmissionStatus, assertUnreleasedEffectiveState, assertValidTiers, linksRelation,
} from "../src/lms/model/writing";
import { LmsDomainError } from "../src/lms/model/rules";

const MODULE = "api::lms-module.lms-module";
const CLASS = "api::lms-class.lms-class";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const CRITERION = "api::lms-criterion.lms-criterion";
const USER = "api::idambox-user.idambox-user";

type Row = { id: number; documentId: string; [attribute: string]: unknown };
type Middleware = (context: { uid: string; action: string; params: Record<string, unknown> }, next: () => Promise<unknown>) => Promise<unknown>;
type Event = { action: string; model: { uid: string }; params: { where?: Record<string, unknown>; data?: Record<string, unknown> } };

const ref = (id: number, documentId: string) => ({ id, documentId });

// The real registrar over an in-memory store, as the Document Service middleware and database lifecycles call it.
function harness() {
  const store: Record<string, Row[]> = {
    [CLASS]: [{ id: 1, documentId: "c1" }],
    [USER]: [{ id: 1, documentId: "u-student" }, { id: 2, documentId: "u-other" }, { id: 3, documentId: "u-tutor" }],
    [MODULE]: [
      { id: 1, documentId: "m1", moduleType: "LESSON", lmsClass: ref(1, "c1"), materials: [], classRecordings: [], homeworkVideos: [], writingHomeworks: [ref(1, "h1")] },
      { id: 2, documentId: "m2", moduleType: "LESSON", lmsClass: ref(1, "c1"), materials: [], classRecordings: [], homeworkVideos: [], writingHomeworks: [] },
    ],
    [HOMEWORK]: [
      { id: 1, documentId: "h1", title: "Narrative", module: ref(1, "m1"), submissions: [ref(1, "s1")] },
      { id: 2, documentId: "h2", title: "Empty", module: ref(1, "m1"), submissions: [] },
    ],
    [SUBMISSION]: [{ id: 1, documentId: "s1", submissionStatus: "DRAFT", submittedAt: null, published: false, releasedAt: null,
      publishedBy: null, student: ref(1, "u-student"), writingHomework: ref(1, "h1"), finalScore: null }],
    [CRITERION]: [{ id: 1, documentId: "k1", name: "Ideas", tiers: [{ id: 1, points: 1, description: "Limited" }] }],
  };
  const match = (uid: string, where: Record<string, unknown> = {}) => (store[uid] ?? []).filter((row) =>
    Object.entries(where).every(([key, value]) => row[key] === value));
  let middleware: Middleware | undefined;
  const subscribers: Array<{ models: string[] } & Record<string, (event: Event) => Promise<void>>> = [];
  registerLmsModel({
    hook: () => ({ register: () => undefined }),
    documents: { use: (fn: Middleware) => { middleware = fn; } },
    contentTypes: {},
    db: {
      query: (uid: string) => ({
        findOne: async ({ where }: { where: Record<string, unknown> }) => match(uid, where)[0] ?? null,
        findMany: async ({ where }: { where: Record<string, unknown> }) => match(uid, where),
      }),
      lifecycles: { subscribe: (subscriber: never) => { subscribers.push(subscriber); } },
    },
  } as unknown as Core.Strapi);
  const write = async (uid: string, action: string, params: Record<string, unknown>) => {
    let calls = 0;
    await middleware!({ uid, action, params }, async () => { calls++; return null; });
    assert.equal(calls, 1);
  };
  const lifecycle = async (action: string, uid: string, params: Event["params"]) => {
    for (const subscriber of subscribers) {
      if (subscriber.models.includes(uid) && subscriber[action]) await subscriber[action]({ action, model: { uid }, params });
    }
  };
  return { write, lifecycle };
}

const code = (expected: string) => (error: unknown) =>
  (error instanceof LmsDomainError && error.code === expected) || (error instanceof Error && error.message.startsWith(`${expected}:`));

test("release guard refuses every combination of release fields on create and update", async () => {
  const fields = { published: true, releasedAt: "2026-05-01T00:00:00.000Z", publishedBy: "u-tutor" } as const;
  const names = Object.keys(fields) as (keyof typeof fields)[];
  const { write, lifecycle } = harness();
  for (let mask = 1; mask < 1 << names.length; mask++) {
    const data = Object.fromEntries(names.filter((_, index) => mask & (1 << index)).map((name) => [name, fields[name]]));
    assert.throws(() => assertNoReleaseData(data), code("LMS_RELEASE_WRITE_FORBIDDEN"), JSON.stringify(data));
    assert.throws(() => assertUnreleasedEffectiveState(null, data), code("LMS_RELEASE_WRITE_FORBIDDEN"), JSON.stringify(data));
    await assert.rejects(write(SUBMISSION, "create", { data: { ...data, submissionText: "x", student: "u-student", writingHomework: "h1" } }),
      code("LMS_RELEASE_WRITE_FORBIDDEN"));
    await assert.rejects(write(SUBMISSION, "update", { documentId: "s1", data }), code("LMS_RELEASE_WRITE_FORBIDDEN"));
    for (const action of ["beforeCreate", "beforeUpdate", "beforeCreateMany", "beforeUpdateMany"]) {
      await assert.rejects(lifecycle(action, SUBMISSION, { where: { documentId: "s1" }, data }), code("LMS_RELEASE_WRITE_FORBIDDEN"), action);
    }
  }
});

test("release guard refuses published false with releasedAt set, and nested publishedBy shapes", async () => {
  const { write } = harness();
  await assert.rejects(write(SUBMISSION, "update", { documentId: "s1", data: { published: false, releasedAt: "2026-05-01T00:00:00.000Z" } }),
    code("LMS_RELEASE_WRITE_FORBIDDEN"));
  for (const publishedBy of [{ connect: ["u-tutor"] }, { set: [{ documentId: "u-tutor" }] }, [{ documentId: "u-tutor" }], { documentId: "u-tutor" }, { connect: [{ id: 3 }] }, 3]) {
    await assert.rejects(write(SUBMISSION, "update", { documentId: "s1", data: { publishedBy } }), code("LMS_RELEASE_WRITE_FORBIDDEN"), JSON.stringify(publishedBy));
    assert.equal(linksRelation(publishedBy), true);
  }
  for (const publishedBy of [null, [], { set: [] }, { disconnect: ["u-tutor"] }, { connect: [], disconnect: [] }]) assert.equal(linksRelation(publishedBy), false);
});

test("an unrelated administrator edit is accepted and leaves release fields untouched", async () => {
  const { write, lifecycle } = harness();
  const data: Record<string, unknown> = { tutorFeedback: "Good start.", tutorRubric: "Ideas 3", finalScore: 7 };
  await write(SUBMISSION, "update", { documentId: "s1", data });
  await lifecycle("beforeUpdate", SUBMISSION, { where: { id: 1 }, data });
  assert.deepEqual(Object.keys(data).sort(), ["finalScore", "tutorFeedback", "tutorRubric"]);
  await write(SUBMISSION, "update", { documentId: "s1", data: { published: false, releasedAt: null, publishedBy: { set: [] } } });
});

test("a submission's Student and homework cannot change after create", async () => {
  const { write } = harness();
  await assert.rejects(write(SUBMISSION, "update", { documentId: "s1", data: { student: "u-other" } }), code("LMS_IMMUTABLE_IDENTITY"));
  await assert.rejects(write(SUBMISSION, "update", { documentId: "s1", data: { writingHomework: { set: ["h2"] } } }), code("LMS_IMMUTABLE_IDENTITY"));
  await assert.rejects(write(SUBMISSION, "update", { documentId: "s1", data: { student: null } }), code("LMS_REQUIRED_RELATION"));
  await write(SUBMISSION, "update", { documentId: "s1", data: { student: "u-student" } });
});

test("a homework needs an effective module and cannot be deleted with submissions", async () => {
  const { write } = harness();
  await assert.rejects(write(HOMEWORK, "create", { data: { title: "No module", promptText: "x" } }), code("LMS_REQUIRED_RELATION"));
  await assert.rejects(write(HOMEWORK, "update", { documentId: "h1", data: { module: null } }), code("LMS_REQUIRED_RELATION"));
  await assert.rejects(write(HOMEWORK, "update", { documentId: "h1", data: { submissions: [] } }), code("LMS_REQUIRED_RELATION"));
  await assert.rejects(write(HOMEWORK, "update", { documentId: "h1", data: { startDate: "2026-03-02T00:00:00.000Z", endDate: "2026-03-01T00:00:00.000Z" } }),
    code("LMS_FIELD_INVALID"));
  await assert.rejects(write(HOMEWORK, "delete", { documentId: "h1" }), code("LMS_DEPENDANTS_EXIST"));
  await write(HOMEWORK, "delete", { documentId: "h2" });
  await assert.rejects(write(MODULE, "delete", { documentId: "m1" }), code("LMS_DEPENDANTS_EXIST"));
  await assert.rejects(write(MODULE, "update", { documentId: "m1", data: { writingHomeworks: { disconnect: ["h1"] } } }), code("LMS_REQUIRED_RELATION"));
  await write(MODULE, "delete", { documentId: "m2" });
});

test("a criterion needs at least one complete tier on create and update", async () => {
  const { write } = harness();
  for (const tiers of [undefined, [], [{ points: 1 }], [{ description: "No points" }], [{ points: 1.5, description: "x" }], [{ points: 1, description: " " }]]) {
    assert.throws(() => assertValidTiers(tiers), code("LMS_FIELD_INVALID"), JSON.stringify(tiers));
    await assert.rejects(write(CRITERION, "create", { data: { name: "Bad", tiers } }), code("LMS_FIELD_INVALID"));
    if (tiers !== undefined) await assert.rejects(write(CRITERION, "update", { documentId: "k1", data: { tiers } }), code("LMS_FIELD_INVALID"));
  }
  await write(CRITERION, "create", { data: { name: "Ideas", tiers: [{ points: 0, description: "None" }, { points: 3, description: "Strong" }] } });
  await write(CRITERION, "update", { documentId: "k1", data: { name: "Ideas and content" } });
});

test("submission status and final score follow the record", async () => {
  const { write } = harness();
  assert.throws(() => assertSubmissionStatus("SUBMITTED", null), code("LMS_FIELD_INVALID"));
  assert.throws(() => assertSubmissionStatus("DRAFT", "2026-05-01T00:00:00.000Z"), code("LMS_FIELD_INVALID"));
  assertSubmissionStatus("SUBMITTED", "2026-05-01T00:00:00.000Z");
  assertSubmissionStatus(undefined, null);
  await assert.rejects(write(SUBMISSION, "update", { documentId: "s1", data: { submissionStatus: "SUBMITTED" } }), code("LMS_FIELD_INVALID"));
  await write(SUBMISSION, "update", { documentId: "s1", data: { submissionStatus: "SUBMITTED", submittedAt: "2026-05-01T00:00:00.000Z" } });
  for (const score of [-1, 2.5, "7"]) {
    assert.throws(() => assertFinalScore(score), code("LMS_FIELD_INVALID"), String(score));
    await assert.rejects(write(SUBMISSION, "update", { documentId: "s1", data: { finalScore: score } }), code("LMS_FIELD_INVALID"));
  }
  for (const score of [null, 0, 120]) assertFinalScore(score);
});
