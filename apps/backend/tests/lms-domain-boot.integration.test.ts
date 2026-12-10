import assert from "node:assert/strict";

import { assertReviewedLmsApis } from "./helpers/lms-endpoint-runtime";
import { LMS_COMPONENT_UIDS, LMS_CONTENT_TYPE_UIDS } from "../src/lms/model/uids";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

type Strapi = Awaited<ReturnType<typeof bootLmsDomainRuntime>>["strapi"];
type Row = { id: number; documentId: string; [attribute: string]: unknown };

const PEOPLE = ["lms.student.one@idambox.com", "lms.student.two@idambox.com", "lms.tutor@idambox.com", "lms.tutor.analyst@idambox.com"];

async function lmsSeedCounts(strapi: Strapi) {
  const count = (uid: string, where: Record<string, unknown> = {}) => strapi.db.query(uid as never).count({ where }) as Promise<number>;
  const lms = { application: { slug: "lms" } };
  return {
    application: await count("api::application.application", { slug: "lms" }),
    roles: await count("api::role.role", lms),
    functions: await count("api::function.function", lms),
    // FunctionAPI has no inverse relation; count the URLs the LMS Functions hold.
    functionApis: (await strapi.db.query("api::function.function" as never).findMany({ where: lms, populate: { functionApis: true } }) as Row[])
      .reduce((total, fn) => total + ((fn.functionApis as Row[] | undefined) ?? []).length, 0),
    levels: await count("api::lms-level.lms-level"),
    subjectLevels: await count("api::lms-subject-level.lms-subject-level"),
    strands: await count("api::lms-strand.lms-strand"),
    knowledgePoints: await count("api::lms-knowledge-point.lms-knowledge-point"),
    classes: await count("api::lms-class.lms-class"),
    people: await count("api::idambox-user.idambox-user", { email: { $in: PEOPLE } }),
  };
}

bothEngines("the whole LMS model on a real boot", async (dialect, t) => {
  const apiSets = new Map<string, string[]>();
  for (const enabled of ["true", "false"]) {
    for (const seed of ["true", "false"]) {
      const label = `LMS ${enabled === "true" ? "on" : "off"}, seed ${seed === "true" ? "on" : "off"}`;
      const booted = await bootLmsDomainRuntime("domain_boot", { dialect, environment: {
        IDAMBOX_APP_LMS_ENABLED: enabled, IDAMBOX_SEED_LMS: seed, IDAMBOX_SEED_CORE: "true", NODE_ENV: "test" } });
      try {
        const strapi = booted.strapi;

        await t.test(`${label}: every LMS content type, component and custom field is registered`, () => {
          for (const uid of LMS_CONTENT_TYPE_UIDS) assert.ok(strapi.contentTypes[uid as never], uid);
          for (const uid of LMS_COMPONENT_UIDS) assert.ok(strapi.components[uid as never], uid);
          const fields = (strapi as unknown as { get: (name: string) => { get: (uid: string) => unknown } }).get("custom-fields");
          for (const uid of ["global::math-markdown", "global::math-markdown-inline"]) assert.ok(fields.get(uid), uid);
          apiSets.set(label, Object.keys(strapi.contentTypes).filter((uid) => uid.startsWith("api::")).sort());
        });

        await t.test(`${label}: only reviewed LMS routes exist and no public or authenticated permission names an LMS type`, async () => {
          assertReviewedLmsApis(strapi.apis);
          const permissions = await strapi.db.query("plugin::users-permissions.permission" as never).findMany({
            where: { action: { $contains: "api::lms-" } }, populate: { role: true } }) as Row[];
          assert.deepEqual(permissions.filter((row) => ["public", "authenticated"].includes(String((row.role as Row | null)?.type))), []);
        });

        await t.test(`${label}: seeds 45 FunctionAPIs only when the seed flag is on`, async () => {
          const counts = await lmsSeedCounts(strapi);
          if (seed === "true") {
            // lms-phase-20-families-consent item 13: the Parent Role, two Functions and eight FunctionAPIs.
            assert.deepEqual(counts, { application: 1, roles: 4, functions: 30, functionApis: 113, levels: 6, subjectLevels: 16, strands: 9, knowledgePoints: 266,
              classes: 2, people: 4 });
          } else {
            assert.deepEqual(counts, { application: 1, roles: 0, functions: 0, functionApis: 0, levels: 0, subjectLevels: 0, strands: 0, knowledgePoints: 0,
              classes: 0, people: 0 });
          }
        });
      } finally {
        await booted.close();
      }
    }
  }

  await t.test("the registered api:: UID set is identical across the four combinations", () => {
    const sets = [...apiSets.values()];
    assert.equal(sets.length, 4);
    for (const set of sets.slice(1)) assert.deepEqual(set, sets[0]);
  });
});
