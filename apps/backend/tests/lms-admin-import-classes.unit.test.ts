import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { auditActor } from "./helpers/lms-admin-admission";
import * as context from "../src/lms/audit/admin-context";
import * as gate from "../src/platform/function-api-gate";
import scope from "../src/policies/lms-record-scope";
import * as replay from "../src/lms/audit/replay";
import { createImportedClasses, consumeImportClassWrite } from "../src/lms/model/import-class";
import { registerTutorAuthorityGuard } from "../src/lms/model/tutor-authority";
import type { ImportRow } from "../src/lms/admin/imports/templates";

const CLASS = "api::lms-class.lms-class", USER = "api::idambox-user.idambox-user", PREVIEW = "api::lms-import-preview.lms-import-preview";
const COMMIT = "POST:/api/v1/lms/admin/imports/{previewId}/commit";
const admin = "a".repeat(24), tutor = "b".repeat(24), reference = "c".repeat(24), previewId = "d".repeat(24);

test("class creation cannot issue import authority outside the audited mutation", async () => {
  const host = {} as never;
  await assert.rejects(createImportedClasses(host, {} as never, previewId, [], async () => {}), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
  assert.equal(await consumeImportClassWrite(host, CLASS, undefined, {}, "create"), false);
});

test("exact class capability consumes one create and its matching relation write in the trusted transaction", async t => {
  const rows: ImportRow[] = [{ rowNumber: 2, key: "class", action: "CREATE", errors: [], values: {
    classKey: "class", className: "Imported", campusId: reference, academicPeriodId: reference, subjectLevelId: reference,
    tutorIds: [tutor], startDate: "2099-01-01", endDate: "2099-03-01",
  } }];
  let preview: any = { documentId: previewId, normalizedRows: rows, expiresAt: new Date(Date.now() + 1800000) };
  let transaction: any = { ref: (v: unknown) => v };
  const originalTransaction = transaction;
  let lifecycle: any;
  let createdData: any, count = 0, related = 0;
  let intercept: ((data: any) => Promise<void>) | undefined;
  const person = (id: string) => ({ id: id === admin ? 1 : 2, documentId: id, accountStatus: "active", email: `${id}@example.test`,
    roles: [{ name: "Tutor", birthright: false, application: { slug: "lms" } }] });
  const manager: any = {
    attachRelations: async () => { related++; }, updateRelations: async () => { throw new Error("UNGUARDED_UPDATE"); },
    deleteRelations: async () => { throw new Error("UNGUARDED_DELETE"); },
  };
  const locks: string[] = [];
  const host: any = {
    documents: () => ({ findMany: async () => [] }),
    contentTypes: { [CLASS]: { attributes: { tutors: { target: USER } } },
      "api::inverse.inverse": { attributes: { classes: { target: CLASS, mappedBy: "tutors" } } } },
    db: {
      inTransaction: () => true, transaction: async () => ({ get: () => transaction }), entityManager: manager,
      metadata: { has: () => false, get: (uid: string) => ({ tableName: uid, attributes: { documentId: { columnName: "document_id" } } }) },
      getConnection: (table: string) => ({ transacting: () => ({ where: (_column: string, id: string) => ({ update: async () => { locks.push(`${table}:${id}`); return 1; } }) }) }),
      lifecycles: { subscribe: (hooks: any) => { lifecycle = hooks; } },
      query: (uid: string) => ({
        findMany: async ({ where }: any = {}) => uid === CLASS && where?.id ? [{ id: 5 }] : [],
        findOne: async ({ where }: any) => uid === PREVIEW ? where.actor.documentId === admin ? preview : null
          : uid === USER ? [admin, tutor].includes(where.documentId) ? person(where.documentId) : null
          : uid === CLASS ? createdData ? { id: 5, documentId: createdData.documentId } : null
          : { id: 3, documentId: reference },
        create: async ({ data }: any) => {
          await lifecycle.beforeCreate({ action: "beforeCreate", model: { uid }, params: { data } });
          createdData = data;
          await intercept?.(data);
          await manager.attachRelations(uid, 5, data);
          count++;
          return { id: 5, documentId: data.documentId };
        },
      }),
    },
  };
  const actor = await auditActor(host, admin, { context, gate, scope: { default: scope } as never }, COMMIT, undefined, { previewId });
  // Isolate the lower persistence capability. Real mutation admission is covered above and by integration cases.
  const mutation = t.mock.method(replay, "requireAdminRequestMutation", async (instance: unknown, admitted: unknown) => {
    assert.equal(instance, host); assert.equal(admitted, actor);
  });
  registerTutorAuthorityGuard(host, error => error);
  try {
    intercept = async data => {
      for (const [uid, id, body, stage] of [
        [CLASS, undefined, data, "create"], [CLASS, 5, { ...data }, "attach"], [USER, 5, data, "attach"],
        ["api::inverse.inverse", 5, data, "attach"], [CLASS, "5", data, "attach"], [CLASS, 5, data, undefined],
      ] as const) assert.equal(await consumeImportClassWrite(host, uid, id, body, stage), false);
      const old = data.className; data.className = "Changed";
      assert.equal(await consumeImportClassWrite(host, CLASS, 5, data, "attach"), false); data.className = old;
      transaction = {};
      assert.equal(await consumeImportClassWrite(host, CLASS, 5, data, "attach"), false); transaction = originalTransaction;
      assert.equal(await consumeImportClassWrite({ ...host }, CLASS, 5, data, "attach"), false);
      await assert.rejects(manager.updateRelations(CLASS, 5, data), { code: "LMS_OPERATIONAL_WRITE_FORBIDDEN" });
      await assert.rejects(lifecycle.beforeUpdate({ action: "beforeUpdate", model: { uid: CLASS }, params: { where: { id: 5 }, data } }), { code: "LMS_OPERATIONAL_WRITE_FORBIDDEN" });
      await assert.rejects(lifecycle.beforeCreateMany({ action: "beforeCreateMany", model: { uid: CLASS }, params: { data: [data] } }), { code: "LMS_OPERATIONAL_WRITE_FORBIDDEN" });
      await assert.rejects(manager.attachRelations("api::inverse.inverse", 5, { classes: [5] }), { code: "LMS_OPERATIONAL_WRITE_FORBIDDEN" });
    };
    const events: string[] = [];
    const result = await createImportedClasses(host, actor, previewId, rows, async id => {
      events.push(id);
      assert.equal(await consumeImportClassWrite(host, CLASS, 5, createdData, "attach"), false, "authority ends before the audit callback");
    });
    assert.deepEqual(events, result); assert.equal(count, 1); assert.equal(related, 1);
    assert.deepEqual(createdData.tutors, [2]); assert.equal(createdData.campus, 3); assert.ok(createdData.startDate instanceof Date);
    assert.ok(locks.indexOf(`${USER}:${tutor}`) < locks.indexOf(`api::lms-campus.lms-campus:${reference}`));
    assert.equal(await consumeImportClassWrite(host, CLASS, 5, createdData, "attach"), false);
    for (const changed of [[], [{ ...rows[0], values: { ...rows[0].values, className: "Borrowed" } }]])
      await assert.rejects(createImportedClasses(host, actor, previewId, changed as ImportRow[], async () => {}), { code: "IMPORT_PREVIEW_STALE" });
    preview = null;
    await assert.rejects(createImportedClasses(host, actor, previewId, rows, async () => {}), { code: "IMPORT_PREVIEW_STALE" });
    assert.equal(count, 1);
  } finally { mutation.mock.restore(); }
});

test("real audited mutation admission refuses borrowed preview, actor, host and transaction", async () => {
  const trx = { ref: (v: unknown) => v };
  let current: object = trx, active = false;
  const host: any = { db: {
    inTransaction: () => active,
    transaction: async (work?: (value: object) => Promise<unknown>) => {
      if (!work) return { get: () => current };
      active = true;
      try { return await work({ trx }); } finally { active = false; }
    },
    metadata: { get: () => ({ tableName: "people", attributes: { documentId: { columnName: "document_id" } } }) },
    getConnection: () => ({ transacting: () => ({ where: () => ({ update: async () => 1 }) }) }),
    query: (uid: string) => ({ findOne: async () => uid === USER ? { id: 1, documentId: admin, email: "admin@example.test", accountStatus: "active" } : null }),
  } };
  const actor = await auditActor(host, admin, { context, gate, scope: { default: scope } as never }, COMMIT, undefined, { previewId });
  const target = { type: "import-preview", documentId: previewId };
  let checked = false;
  await assert.rejects(replay.runAdminRequest(host, actor, { requestId: randomUUID(), body: {}, target }, {
    admit: async () => {}, checkVersion: async () => {}, mutate: async () => {
      await replay.requireAdminRequestMutation(host, actor, target);
      for (const value of [{ ...target, documentId: "e".repeat(24) }, { ...target, type: "class" }])
        await assert.rejects(replay.requireAdminRequestMutation(host, actor, value), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
      await assert.rejects(replay.requireAdminRequestMutation(host, { ...actor }, target), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
      await assert.rejects(replay.requireAdminRequestMutation({ ...host }, actor, target), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
      current = {};
      await assert.rejects(replay.requireAdminRequestMutation(host, actor, target), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
      current = trx;
      await replay.requireAdminRequestMutation(host, actor, target);
      checked = true;
      throw new Error("TARGET_BOUNDARY_CHECKED");
    },
  }), /TARGET_BOUNDARY_CHECKED/);
  assert.equal(checked, true);
  await assert.rejects(replay.requireAdminRequestMutation(host, actor, target), /LMS_ADMIN_REQUEST_MUTATION_REQUIRED/);
});
