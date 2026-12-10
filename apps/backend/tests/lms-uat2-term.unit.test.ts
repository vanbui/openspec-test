import { AsyncLocalStorage } from "node:async_hooks";
import { applicantWrite } from "../src/lms/enrolment/lead-write";
import assert from "node:assert/strict";
import test from "node:test";
import { seedLmsUatScenario } from "../src/bootstrap/seed-lms-uat-writing";
import { seedLmsUat2Term, uat2LearnerName, uat2TermFor, UAT2_CLASSES } from "../src/bootstrap/seed-lms-uat2-term";

type Row = { id: number; documentId: string; [key: string]: unknown };

/**
 * An in-memory Strapi double: a findOne followed by a create links the created row to that lookup, so the same
 * lookup finds it on the next boot. Reference rows (roles, subjects, levels, campuses, the four sign-in people) exist
 * up front, as seedLmsDevelopmentData and the reference seed leave them.
 */
function fakeStrapi() {
  const transactions = new AsyncLocalStorage<object>();
  let next = 1;
  const rows = new Map<number, Row>();
  const byLookup = new Map<string, Row>();
  const pending = new Map<string, string[]>();
  const creates: string[] = [];
  const reference = new Set(["api::role.role", "api::lms-subject.lms-subject", "api::lms-level.lms-level", "api::lms-subject-level.lms-subject-level", "api::lms-campus.lms-campus"]);
  const make = (data: Record<string, unknown>): Row => {
    const id = next++;
    const row = { ...data, id, documentId: `doc${String(id).padStart(21, "0")}` } as Row;
    rows.set(id, row);
    return row;
  };
  const key = (uid: string, where: unknown) => `${uid} ${JSON.stringify(where)}`;
  const strapi = {
    log: { info: () => undefined, warn: () => undefined },
    dirs: { app: { root: "/nonexistent" }, static: { public: "/nonexistent/public" } },
    config: { get: () => undefined },
    db: {
      inTransaction: () => !!transactions.getStore(),
      transaction: async (work?: (input: { trx: unknown }) => Promise<unknown>): Promise<unknown> => work
        ? transactions.run(transactions.getStore() ?? { ref: (name: string) => name }, () => work({ trx: transactions.getStore() }))
        : { get: () => transactions.getStore() },
      metadata: { get: () => ({ tableName: "lms_campuses", attributes: { documentId: { columnName: "document_id" } } }) },
      getConnection: () => { const chain = { transacting: () => chain, where: () => chain, update: async () => 1 }; return chain; },
      query: (uid: string) => ({
        findOne: async ({ where }: { where: Record<string, unknown> }) => {
          if (typeof where.id === "number" && Object.keys(where).length === 1) return rows.get(where.id) ?? null;
          const found = byLookup.get(key(uid, where));
          if (found) return found;
          // lms-phase-20: the consent history event resolves its user by documentId.
          if (uid === "api::idambox-user.idambox-user" && typeof where.documentId === "string" && Object.keys(where).length === 1) {
            for (const row of rows.values()) if (row.documentId === where.documentId) return row;
          }
          const email = typeof where.email === "string" ? where.email : "";
          if (reference.has(uid) || (uid === "api::idambox-user.idambox-user" && email.endsWith("@idambox.com"))) {
            const row = make({ ...where, tiers: [] });
            byLookup.set(key(uid, where), row);
            return row;
          }
          pending.set(uid, [...pending.get(uid) ?? [], key(uid, where)]);
          return null;
        },
        findMany: async () => [make({ code: "KP" })],
      }),
    },
    documents: (uid: string) => ({
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (uid === "api::lms-enrolment.lms-enrolment" && data.lifecycleStatus === "APPLICANT") assert.equal(await applicantWrite(strapi as never, data, true), true);
        creates.push(uid);
        const row = make({ ...data, tiers: data.tiers ?? [] });
        const lookup = pending.get(uid);
        for (const entry of lookup ?? []) byLookup.set(entry, row);
        pending.delete(uid);
        return row;
      },
    }),
  };
  return { strapi: strapi as never, creates };
}

const env = { IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_LMS_UAT: "true", NODE_ENV: "development" };
const now = new Date("2026-11-26T05:00:00.000Z");

test("the UAT2 term seeds one believable term on the first boot and nothing on the second", async () => {
  const { strapi, creates } = fakeStrapi();
  const first = await seedLmsUat2Term(strapi, env, now);
  assert.equal(first.classes, UAT2_CLASSES.length);
  assert.equal(first.people, 66, "64 background learners and 2 background tutors");
  assert.equal(first.homework, 6);
  assert.equal(first.tests, 12);
  assert.ok((first.submissions ?? 0) > 60, "the marking queue needs more than one page");
  assert.ok((first.attempts ?? 0) > 100, "Test Insights needs a distribution");
  // Three single leads and the lms-phase-20 pending two-child family.
  assert.equal(first.enrolments, 4);
  const created = creates.length;
  const second = await seedLmsUat2Term(strapi, env, new Date(now.getTime() + 86_400_000));
  assert.deepEqual(second, {}, "a second boot creates nothing");
  assert.equal(creates.length, created);
});

test("the UAT2 term stays off without both seed flags, and skips while Keycloak provisioning is on", async () => {
  const host = new Proxy({}, { get: () => { throw new Error("no database work"); } }) as never;
  assert.equal(await seedLmsUatScenario(host, { IDAMBOX_SEED_LMS: "true" }), false);
  assert.equal(await seedLmsUatScenario(host, { IDAMBOX_SEED_LMS_UAT: "true" }), false);
  const { strapi, creates } = fakeStrapi();
  assert.deepEqual(await seedLmsUat2Term(strapi, { ...env, IDAMBOX_KEYCLOAK_PROVISIONING: "true" }, now), {});
  assert.equal(creates.length, 0);
});

test("background learner names are unique and the term follows the Australian calendar", () => {
  assert.equal(new Set(Array.from({ length: 64 }, (_, index) => uat2LearnerName(index).email)).size, 64);
  assert.deepEqual(uat2TermFor(now), { year: 2026, sequence: 4 });
  assert.deepEqual(uat2TermFor(new Date("2027-02-10T00:00:00Z")), { year: 2027, sequence: 1 });
});
