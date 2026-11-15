import assert from "node:assert/strict";
import path from "node:path";

import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

// Compiled to .tmp/tests-dist/tests; the seed is called from the build the backend loaded.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const servedSeed = () => require(path.join(backendDir, "dist", "src", "bootstrap", "seed-lms-reference-data.js")) as typeof import("../src/bootstrap/seed-lms-reference-data");

const UIDS = {
  level: "api::lms-level.lms-level", subject: "api::lms-subject.lms-subject", subjectLevel: "api::lms-subject-level.lms-subject-level",
  strand: "api::lms-strand.lms-strand", knowledgePoint: "api::lms-knowledge-point.lms-knowledge-point",
} as const;

type Row = { id: number; documentId: string; [attribute: string]: unknown };

bothEngines("LMS reference and knowledge-point seed", async (dialect, t) => {
  const booted = await bootLmsDomainRuntime("domain_reference_seed", { dialect, environment: { IDAMBOX_SEED_LMS: "true" } });
  let armed = false;
  const writes: string[] = [];
  const spy = (action: string) => (event: { model: { uid: string } }) => { if (armed) writes.push(`${action} ${event.model.uid}`); };
  try {
    const strapi = booted.strapi;
    strapi.db.lifecycles.subscribe({
      beforeCreate: spy("create"), beforeUpdate: spy("update"), beforeDelete: spy("delete"),
      beforeCreateMany: spy("createMany"), beforeUpdateMany: spy("updateMany"), beforeDeleteMany: spy("deleteMany"),
    } as never);
    const query = (uid: string) => strapi.db.query(uid as never) as unknown as {
      findMany: (input?: Record<string, unknown>) => Promise<Row[]>; count: (input?: Record<string, unknown>) => Promise<number>;
      findOne: (input: Record<string, unknown>) => Promise<Row | null>; update: (input: Record<string, unknown>) => Promise<Row>; delete: (input: Record<string, unknown>) => Promise<Row>;
    };
    const snapshot = async () => Object.fromEntries(await Promise.all(Object.entries(UIDS).map(async ([name, uid]) =>
      [name, (await query(uid).findMany({ orderBy: { id: "asc" } })).map((row) => [row.documentId, row.name ?? row.code ?? row.uniqueKey, row.title ?? null])] as const)));
    const seed = async (flag: string, sources?: Parameters<ReturnType<typeof servedSeed>["seedLmsReferenceData"]>[1]) => {
      process.env.IDAMBOX_SEED_LMS = flag;
      try { await servedSeed().seedLmsReferenceData(strapi, sources); } finally { process.env.IDAMBOX_SEED_LMS = "true"; }
    };

    await t.test("seeds 266 knowledge points (81/83/102)", async () => {
      const rows = await query(UIDS.knowledgePoint).findMany({ populate: { subjectLevel: { populate: { subject: true } } } });
      assert.equal(rows.length, 266);
      const bySubject: Record<string, number> = {};
      for (const row of rows) {
        const name = ((row.subjectLevel as Row).subject as Row).name as string;
        bySubject[name] = (bySubject[name] ?? 0) + 1;
      }
      assert.deepEqual(bySubject, { English: 81, GA: 83, Maths: 102 });
      const first = await query(UIDS.knowledgePoint).findOne({ where: { code: "G3-E-01" }, populate: { strand: true } });
      assert.equal(first?.title, "Spelling, Phonics and Word Study");
      assert.equal((first?.strand as Row).name, "Language Foundations");
    });

    await t.test("seeds nine strands and 16 subject-levels", async () => {
      assert.equal(await query(UIDS.level).count(), 6);
      assert.equal(await query(UIDS.subject).count(), 3);
      assert.equal(await query(UIDS.strand).count(), 9);
      const pairs = await query(UIDS.subjectLevel).findMany();
      assert.equal(pairs.length, 16);
      assert.ok(pairs.some((pair) => pair.displayName === "English Grade 2"));
    });

    await t.test("repeat seed keeps documentIds", async () => {
      const before = await snapshot();
      armed = true;
      try { await seed("true"); } finally { armed = false; }
      assert.deepEqual(writes, []);
      assert.deepEqual(await snapshot(), before);
    });

    await t.test("flag off writes nothing", async () => {
      for (const flag of ["", "false", "TRUE", "1", "yes"]) {
        armed = true;
        try { await seed(flag, { reference: { levels: [] } }); } finally { armed = false; }
      }
      assert.deepEqual(writes, []);
    });

    await t.test("a code collision aborts before any write", async () => {
      const victim = await query(UIDS.knowledgePoint).findOne({ where: { code: "G7-M-01" } });
      const changed = await query(UIDS.knowledgePoint).findOne({ where: { code: "G3-E-01" } });
      assert.ok(victim && changed);
      await query(UIDS.knowledgePoint).delete({ where: { id: victim.id } });
      await query(UIDS.knowledgePoint).update({ where: { id: changed.id }, data: { title: "Operator retitled" } });
      armed = true;
      try { await assert.rejects(seed("true"), /LMS_REFERENCE_SEED_COLLISION/); } finally { armed = false; }
      assert.deepEqual(writes, []);
      assert.equal(await query(UIDS.knowledgePoint).count(), 265);
      await query(UIDS.knowledgePoint).update({ where: { id: changed.id }, data: { title: changed.title } });
      await seed("true");
      assert.equal(await query(UIDS.knowledgePoint).count(), 266);
    });

    await t.test("an empty catalogue refuses before any write", async () => {
      armed = true;
      try {
        await assert.rejects(seed("true", { catalogue: { knowledgePoints: [] } }), /LMS_REFERENCE_DATA_INVALID/);
        await assert.rejects(seed("true", { catalogue: {} }), /LMS_REFERENCE_DATA_INVALID/);
      } finally { armed = false; }
      assert.deepEqual(writes, []);
    });

    await t.test("operator-edited descriptions survive a reseed", async () => {
      const row = await query(UIDS.knowledgePoint).findOne({ where: { code: "G4-N-01" } });
      assert.ok(row);
      await query(UIDS.knowledgePoint).update({ where: { id: row.id }, data: { description: "Edited by an operator" } });
      await seed("true");
      assert.equal((await query(UIDS.knowledgePoint).findOne({ where: { id: row.id } }))?.description, "Edited by an operator");
    });
  } finally {
    await booted.close();
  }
});
