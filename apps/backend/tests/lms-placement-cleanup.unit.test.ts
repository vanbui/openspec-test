import assert from "node:assert/strict";
import test from "node:test";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import { cleanupEnrolmentPlacement } from "../src/lms/enrolment/placement-cleanup";
import { assertPlacementCleanupBinding } from "../src/lms/exam/token-service";
import { consumeExamDatabaseWrite } from "../src/lms/exam/capability";
import * as context from "../src/lms/audit/admin-context";
import * as gate from "../src/platform/function-api-gate";
import * as scope from "../src/policies/lms-record-scope";
import { auditActor } from "./helpers/lms-admin-admission";
import type { LmsRow } from "../src/lms/model/rules";

const LEAD = "api::lms-enrolment.lms-enrolment", ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment", TOKEN = "api::lms-exam-attempt-token.lms-exam-attempt-token", USER = "api::idambox-user.idambox-user";
const ref = (id: number, documentId: string) => ({ id, documentId });
const learner = ref(2, "learner"), assignment = { ...ref(3, "assignment"), purpose: "PLACEMENT", enrolment: ref(4, "lead"), student: learner, onlineTest: { ...ref(5, "test"), testType: "ENTRANCE", deliveryMode: "ONLINE" }, revokedAt: null };

test("placement cleanup refuses other enrolments, learners, purposes, MODULE and offline tests", () => {
  assert.doesNotThrow(() => assertPlacementCleanupBinding(assignment, "lead", "learner"));
  for (const changed of [{ enrolment: ref(4, "other") }, { student: ref(2, "other") }, { purpose: "ENTRANCE" }, { onlineTest: { ...assignment.onlineTest, testType: "MODULE" } }, { onlineTest: { ...assignment.onlineTest, deliveryMode: "OFFLINE" } }]) assert.throws(() => assertPlacementCleanupBinding({ ...assignment, ...changed }, "lead", "learner"), { status: 409, code: "PLACEMENT_ASSOCIATION_CHANGED" });
});

async function fixture(submitted = false) {
  const transactions = new AsyncLocalStorage<unknown>();
  const linked = { ...assignment }, lead: LmsRow = { ...ref(4, "lead"), enrolmentStatus: "APPROVED", lifecycleStatus: "PLACEMENT", contactEmail: "learner@example.test", provisionedUser: learner, placementAssignment: linked };
  const tokens = [6, 7].map(id => ({ ...ref(id, `token${id}`), assignment: ref(id === 6 ? 3 : 30, "assignment"), expiresAt: "2099-01-01T00:00:00.000Z", usedAt: id === 6 ? "2026-01-01T00:00:00Z" : null }));
  const metadata = new Map<string, object>();
  const meta = (uid: string) => { if (!metadata.has(uid)) metadata.set(uid, { tableName: uid }); return metadata.get(uid); };
  const changes: unknown[] = [];
  const trx = Object.assign(() => { const chain = { where: () => chain, forUpdate: () => chain, first: async () => ({ id: 3 }) }; return chain; }, { ref: (name: string) => name });
  const host = { db: {
    dialect: { client: "postgres" }, inTransaction: () => !!transactions.getStore(),
    transaction: async (work?: (value: { trx: unknown }) => Promise<unknown>) => work ? transactions.run(trx, () => work({ trx })) : { get: () => transactions.getStore() },
    metadata: { get: meta },
    query: (uid: string) => ({
      findOne: async (input: { where?: { id?: number } }) => uid === USER ? { ...ref(1, "a".repeat(24)), email: "admin@example.test", accountStatus: "active" }
        : uid === LEAD ? lead : uid === ASSIGNMENT ? linked : uid === TOKEN ? tokens.find(token => token.id === input.where?.id) : submitted ? { id: 8, attemptStatus: "SUBMITTED", score: 17 } : null,
      findMany: async () => tokens.filter(token => token.assignment.id === linked.id),
      update: async (input: { where: { id: number }; data: Record<string, unknown> }) => {
        assert.equal(await consumeExamDatabaseWrite(host as unknown as Core.Strapi, { action: "beforeUpdate", model: meta(uid), params: input }), true);
        const row = uid === TOKEN ? tokens.find(token => token.id === input.where.id)! : linked;
        Object.assign(row, input.data); changes.push({ uid, id: input.where.id, fields: Object.keys(input.data) }); return row;
      },
    }),
  } } as unknown as Core.Strapi;
  const actor = await auditActor(host, "a".repeat(24), { context, gate, scope }, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw", undefined, { enrolmentId: "a".repeat(24) });
  const clean = () => host.db.transaction(() => cleanupEnrolmentPlacement(host, actor, lead));
  return { host, lead, linked, tokens, changes, clean, actor };
}

test("real cleanup helper joins the transaction, expires only linked unfinished tokens and records no legacy admin id", async () => {
  const f = await fixture();
  const unrelated = { ...f.tokens[1] };
  await assert.rejects(cleanupEnrolmentPlacement(f.host, f.actor, f.lead), /TRANSACTION_REQUIRED/);
  assert.equal(await f.clean(), true);
  assert.ok(Date.parse(f.tokens[0].expiresAt) <= Date.now()); assert.ok(f.linked.revokedAt);
  assert.deepEqual(f.tokens[1], unrelated);
  assert.deepEqual(f.changes, [{ uid: TOKEN, id: 6, fields: ["expiresAt"] }, { uid: ASSIGNMENT, id: 3, fields: ["revokedAt"] }]);
});

test("submitted placement work and capabilities remain untouched", async () => {
  const f = await fixture(true), before = JSON.stringify([f.linked, f.tokens]);
  assert.equal(await f.clean(), false);
  assert.equal(JSON.stringify([f.linked, f.tokens]), before); assert.deepEqual(f.changes, []);
});
