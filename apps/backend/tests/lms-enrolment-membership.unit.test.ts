import * as context from "../src/lms/audit/admin-context";
import * as gate from "../src/platform/function-api-gate";
import * as scope from "../src/policies/lms-record-scope";
import { auditActor } from "./helpers/lms-admin-admission";
import assert from "node:assert/strict";
import test from "node:test";
import { AsyncLocalStorage } from "node:async_hooks";
import { disconnectWithdrawnLearner, membershipRequired, registerClassMembershipGuard, withSeedClassMemberships } from "../src/lms/enrolment/membership";
import type { Core } from "@strapi/strapi";

const CLASS = "api::lms-class.lms-class";
const USER = "api::idambox-user.idambox-user";

type Event = { model: { uid: string }; params: { where?: object; data?: unknown } };
function fixture() {
  const transactions = new AsyncLocalStorage<object>();
  let hooks: Record<string, (event: Event) => Promise<unknown>> = {};
  let related = true, required = false;
  const queries: unknown[] = [], persisted: unknown[] = [];
  const lead = { id: 10, documentId: "withdrawn", enrolmentStatus: "APPROVED", lifecycleStatus: "WITHDRAWN", provisionedUser: { id: 11, documentId: "learner" }, lmsClass: { id: 42, documentId: "class" } };
  const host = {
    documents: () => ({ update: async (input: { data: unknown }): Promise<unknown> => host.db.entityManager.updateRelations(CLASS, 42, input.data) }),
    db: {
      inTransaction: () => !!transactions.getStore(),
      transaction: async (work?: (value: { trx: object }) => Promise<unknown>) => work
        ? transactions.run({}, () => work({ trx: transactions.getStore()! }))
        : { get: () => transactions.getStore() },
      metadata: { has: () => true, get: (uid: string) => ({ attributes: uid === USER ? { classes: { target: CLASS, mappedBy: "students" } } : {} }) },
      query: (uid: string) => ({
        findOne: async (query: unknown) => {
          queries.push(query);
          return uid === "api::lms-enrolment.lms-enrolment" ? (query as { where: { documentId: unknown } }).where.documentId === "withdrawn" ? lead : required ? { id: 1 } : null
            : uid === USER ? { id: 9, documentId: "a".repeat(24), accountStatus: "active", email: "admin@example.test", classes: related ? [{ documentId: "class" }] : [] }
            : { id: 42, students: related ? [{ documentId: "learner" }] : [], classes: related ? [{ documentId: "class" }] : [] };
        },
        findMany: async () => [{ id: 42 }],
      }),
      lifecycles: { subscribe: (value: { models: string[] } & typeof hooks) => { hooks = value; } },
      entityManager: Object.fromEntries(["attachRelations", "updateRelations", "deleteRelations"].map(method => [method, async (...args: unknown[]) => { persisted.push(args); }])),
    },
  };
  registerClassMembershipGuard(host as unknown as Core.Strapi, error => error);
  return { host: host as unknown as Core.Strapi, lead, hooks: () => hooks, queries, persisted,
    unrelated: () => { related = false; }, require: () => { required = true; } };
}

test("unmanaged single, bulk, nested and inverse membership writes are refused below the Document Service", async () => {
  const f = fixture();
  for (const uid of [CLASS, USER]) {
    const field = uid === CLASS ? "students" : "classes";
    for (const value of [null, [], { connect: ["learner"] }, { disconnect: ["learner"] }, { set: [] }]) {
      await assert.rejects(f.hooks().beforeCreateMany({ model: { uid }, params: { data: [{ [field]: value }] } }), { code: "LMS_MEMBERSHIP_WRITE_FORBIDDEN" });
      for (const action of ["beforeCreate", "beforeUpdate", "beforeUpdateMany"]) {
        await assert.rejects(f.hooks()[action]({ model: { uid }, params: { where: { id: 42 }, data: { [field]: value } } }), { code: "LMS_MEMBERSHIP_WRITE_FORBIDDEN" });
      }
      for (const method of ["attachRelations", "updateRelations"]) {
        await assert.rejects((f.host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)[method](uid, 42, { [field]: value }), { code: "LMS_MEMBERSHIP_WRITE_FORBIDDEN" });
      }
    }
    for (const action of ["beforeDelete", "beforeDeleteMany"]) await assert.rejects(f.hooks()[action]({ model: { uid }, params: { where: { id: 42 } } }), { code: "LMS_MEMBERSHIP_WRITE_FORBIDDEN" });
    await assert.rejects(f.host.db.entityManager.deleteRelations(uid, 42), { code: "LMS_MEMBERSHIP_WRITE_FORBIDDEN" });
  }
  assert.equal(f.persisted.length, 0);
});

test("trusted seed membership scope is transaction and host bound and expires on success or failure", async () => {
  const f = fixture(), other = fixture();
  const update = () => f.host.db.entityManager.updateRelations(CLASS, 42, { students: { connect: [1] } } as never);
  await withSeedClassMemberships(f.host, async () => {
    await update();
    await assert.rejects(other.host.db.entityManager.updateRelations(CLASS, 42, { students: [] } as never), { code: "LMS_MEMBERSHIP_WRITE_FORBIDDEN" });
  });
  assert.equal(f.persisted.length, 1);
  await assert.rejects(update(), { code: "LMS_MEMBERSHIP_WRITE_FORBIDDEN" });
  await assert.rejects(withSeedClassMemberships(f.host, async () => { throw new Error("seed rollback"); }), /seed rollback/);
  await assert.rejects(update(), { code: "LMS_MEMBERSHIP_WRITE_FORBIDDEN" });
  // An inherited callback cannot retain authority after the seed scope closes.
  let later: () => Promise<unknown> = update;
  await withSeedClassMemberships(f.host, async () => { later = AsyncLocalStorage.bind(update); });
  await assert.rejects(later(), { code: "LMS_MEMBERSHIP_WRITE_FORBIDDEN" });
});

test("class metadata edits and removal of an empty class do not change historical memberships", async () => {
  const f = fixture();
  await f.hooks().beforeUpdate({ model: { uid: CLASS }, params: { where: { id: 42 }, data: { className: "Renamed" } } });
  await f.host.db.entityManager.updateRelations(CLASS, 42, { tutors: { connect: [1] } } as never);
  f.unrelated();
  await f.hooks().beforeDelete({ model: { uid: CLASS }, params: { where: { id: 42 } } });
});

test("retaining access requires another approved ENROLLED row for the same learner and class", async () => {
  const f = fixture();
  assert.equal(await membershipRequired(f.host, "learner", "class", "withdrawn"), false);
  f.require();
  assert.equal(await membershipRequired(f.host, "learner", "class", "withdrawn"), true);
  assert.deepEqual(f.queries.at(-1), { where: { documentId: { $ne: "withdrawn" }, provisionedUser: { documentId: "learner" },
    lmsClass: { documentId: "class" }, enrolmentStatus: "APPROVED", lifecycleStatus: "ENROLLED" }, select: ["id"] });
});


test("withdrawal disconnects exactly the learner link only when no second ENROLLED row requires it", async () => {
  const f = fixture();
  const actor = await auditActor(f.host, "a".repeat(24), { context, gate, scope }, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw", undefined, { enrolmentId: "a".repeat(24) });
  await assert.rejects(disconnectWithdrawnLearner(f.host, actor, "withdrawn"), /MEMBERSHIP_WRITE_FORBIDDEN/);
  const remove = () => f.host.db.transaction(() => disconnectWithdrawnLearner(f.host, actor, "withdrawn"));
  assert.equal(await remove(), true);
  assert.deepEqual(f.persisted, [[CLASS, 42, { students: { disconnect: ["learner"] } }]]);
  f.require();
  assert.equal(await remove(), false); assert.equal(f.persisted.length, 1);
  f.lead.lifecycleStatus = "ENROLLED";
  await assert.rejects(remove(), /WITHDRAWN_MEMBERSHIP_REQUIRED/);
  assert.equal(f.persisted.length, 1);
});
