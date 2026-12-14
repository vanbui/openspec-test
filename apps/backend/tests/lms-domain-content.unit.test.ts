import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";

import { audienceIsValid, windowIsOrdered } from "../src/lms/model/content";
import { registerLmsModel } from "../src/lms/register";

const MODULE = "api::lms-module.lms-module";
const CLASS = "api::lms-class.lms-class";
const MATERIAL = "api::lms-material.lms-material";
const RECORDING = "api::lms-class-recording.lms-class-recording";
const VIDEO = "api::lms-homework-video.lms-homework-video";
const ANNOUNCEMENT = "api::lms-announcement.lms-announcement";

type Row = { id: number; documentId: string; [attribute: string]: unknown };
type Middleware = (context: { uid: string; action: string; params: Record<string, unknown> }, next: () => Promise<unknown>) => Promise<unknown>;
type BulkEvent = { action: string; model: { uid: string }; params: { where?: Record<string, unknown>; data?: Record<string, unknown> } };

// A registrar over an in-memory store: the same rule path the Document Service middleware and bulk guards use.
function harness() {
  const store: Record<string, Row[]> = {
    [CLASS]: [{ id: 1, documentId: "c1" }],
    [MODULE]: [
      { id: 1, documentId: "m1", moduleType: "LESSON", lmsClass: { id: 1, documentId: "c1" }, materials: [{ id: 1, documentId: "mat1" }], classRecordings: [], homeworkVideos: [] },
      { id: 2, documentId: "m2", moduleType: "LESSON", lmsClass: { id: 1, documentId: "c1" }, materials: [], classRecordings: [], homeworkVideos: [] },
    ],
    [MATERIAL]: [{ id: 1, documentId: "mat1", title: "Worksheet", module: { id: 1, documentId: "m1" } }],
    [RECORDING]: [], [VIDEO]: [], [ANNOUNCEMENT]: [],
  };
  const match = (uid: string, where: Record<string, unknown> = {}) => (store[uid] ?? []).filter((row) =>
    Object.entries(where).every(([key, value]) => row[key] === value));
  let middleware: Middleware | undefined;
  const subscribers: ({ models: string[] } & Record<string, unknown>)[] = [];
  const strapi = {
    hook: () => ({ register: () => undefined }),
    documents: { use: (fn: Middleware) => { middleware = fn; } },
    contentTypes: {},
    db: {
      query: (uid: string) => ({
        findOne: async ({ where }: { where: Record<string, unknown> }) => match(uid, where)[0] ?? null,
        findMany: async ({ where }: { where: Record<string, unknown> }) => match(uid, where),
      }),
      lifecycles: { subscribe: (subscriber: { models: string[] } & Record<string, unknown>) => {
        subscribers.push(subscriber);
      } },
    },
  } as unknown as Core.Strapi;
  registerLmsModel(strapi);
  let calls = 0;
  const write = async (uid: string, action: string, params: Record<string, unknown>) => {
    calls = 0;
    await middleware!({ uid, action, params }, async () => { calls++; return null; });
    assert.equal(calls, 1);
  };
  return { write, bulk: async (action: string, uid: string, where: Record<string, unknown>) => {
    for (const subscriber of subscribers) {
      const callback = subscriber[action];
      if (subscriber.models.includes(uid) && typeof callback === "function") await (callback as (event: BulkEvent) => Promise<void>)({ action, model: { uid }, params: { where } });
    }
  }, models: () => [...new Set(subscribers.flatMap(subscriber => subscriber.models))] };
}

const code = (expected: string) => (error: unknown) => error instanceof Error && error.message.startsWith(`${expected}:`);

test("material, recording and homework video creates need an existing module", async () => {
  const { write } = harness();
  for (const uid of [MATERIAL, RECORDING, VIDEO]) {
    await assert.rejects(write(uid, "create", { data: { title: "No module" } }), code("LMS_REQUIRED_RELATION"));
    await assert.rejects(write(uid, "create", { data: { title: "Missing", module: "m-missing" } }), code("LMS_REQUIRED_RELATION"));
    await write(uid, "create", { data: { title: "Ok", module: { connect: [{ documentId: "m2" }] } } });
  }
});

test("a partial update that disconnects the module is refused, a scalar update is not", async () => {
  const { write } = harness();
  await assert.rejects(write(MATERIAL, "update", { documentId: "mat1", data: { module: null } }), code("LMS_REQUIRED_RELATION"));
  await assert.rejects(write(MATERIAL, "update", { documentId: "mat1", data: { module: { disconnect: ["m1"] } } }), code("LMS_REQUIRED_RELATION"));
  await write(MATERIAL, "update", { documentId: "mat1", data: { title: "Renamed" } });
  await write(MATERIAL, "update", { documentId: "mat1", data: { module: { disconnect: ["m1"], connect: ["m2"] } } });
});

test("module-side edits that would orphan content are refused", async () => {
  const { write } = harness();
  await assert.rejects(write(MODULE, "update", { documentId: "m1", data: { materials: [] } }), code("LMS_REQUIRED_RELATION"));
  await assert.rejects(write(MODULE, "update", { documentId: "m1", data: { materials: { disconnect: [{ documentId: "mat1" }] } } }), code("LMS_REQUIRED_RELATION"));
  await write(MODULE, "update", { documentId: "m2", data: { classRecordings: { connect: ["r1"] }, homeworkVideos: { set: ["v1"] } } });
  await write(MODULE, "update", { documentId: "m1", data: { title: "Week 1" } });
});

test("deleting a module with content is refused, through documents and bulk deletes", async () => {
  const { write, bulk, models } = harness();
  await assert.rejects(write(MODULE, "delete", { documentId: "m1" }), code("LMS_DEPENDANTS_EXIST"));
  await write(MODULE, "delete", { documentId: "m2" });
  for (const uid of [MODULE, MATERIAL, RECORDING, VIDEO, ANNOUNCEMENT]) assert.ok(models().includes(uid), uid);
  await assert.rejects(bulk("beforeDeleteMany", MODULE, { documentId: "m1" }), code("LMS_DEPENDANTS_EXIST"));
  await assert.rejects(bulk("beforeDeleteMany", MODULE, {}), code("LMS_BULK_WRITE_FORBIDDEN"));
  await bulk("beforeDeleteMany", MODULE, { documentId: "m2" });
});

test("an announcement window must be ordered, and an announcement with no class is accepted", async () => {
  const { write } = harness();
  await assert.rejects(write(ANNOUNCEMENT, "create", { data: { title: "Late", targetAudience: "ALL",
    startDate: "2026-03-02T00:00:00.000Z", endDate: "2026-03-01T00:00:00.000Z" } }), code("LMS_FIELD_INVALID"));
  await write(ANNOUNCEMENT, "create", { data: { title: "No class", targetAudience: "STUDENTS" } });
  assert.equal(windowIsOrdered("2026-03-01T00:00:00.000Z", "2026-03-01T00:00:00.000Z"), true);
  assert.equal(windowIsOrdered(null, "2026-03-01T00:00:00.000Z"), true);
  assert.equal(windowIsOrdered("not a date", "2026-03-01T00:00:00.000Z"), false);
});

test("targetAudience accepts only STUDENTS, TUTORS and ALL", async () => {
  const { write } = harness();
  for (const audience of ["STUDENTS", "TUTORS", "ALL"]) assert.equal(audienceIsValid(audience), true);
  for (const audience of ["EVERYONE", "STUDENTS_ONLY", "students", null, undefined]) assert.equal(audienceIsValid(audience), false);
  await assert.rejects(write(ANNOUNCEMENT, "create", { data: { title: "Old value", targetAudience: "EVERYONE" } }), code("LMS_FIELD_INVALID"));
});
