import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { DEVELOPMENT_FIXTURE_SUBJECTS } from "../src/keycloak/development-fixture-subjects";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

// Compiled to .tmp/tests-dist/tests; seeders are called from the build the backend loaded.
const backendDir = path.resolve(__dirname, "..", "..", "..");
const repoRoot = path.resolve(backendDir, "..", "..");
const served = <T>(file: string) => require(path.join(backendDir, "dist", "src", "bootstrap", `${file}.js`)) as T;
type DevelopmentModule = typeof import("../src/bootstrap/seed-lms-development-data");
const development = () => served<DevelopmentModule>("seed-lms-development-data");

const USER = "api::idambox-user.idambox-user";
const ROLE = "api::role.role";
const CLASS = "api::lms-class.lms-class";
const PEOPLE = {
  studentOne: "lms.student.one@idambox.com", studentTwo: "lms.student.two@idambox.com",
  tutor: "lms.tutor@idambox.com", tutorAnalyst: "lms.tutor.analyst@idambox.com",
} as const;
const ADMINS = { adminOne: "lms.admin.one@idambox.com", adminTwo: "lms.admin.two@idambox.com" } as const;

type Row = { id: number; documentId: string; [attribute: string]: unknown };
type Strapi = Awaited<ReturnType<typeof bootLmsDomainRuntime>>["strapi"];

async function person(strapi: Strapi, email: string): Promise<Row | null> {
  return strapi.db.query(USER as never).findOne({ where: { email }, populate: { roles: { populate: { application: true } } } }) as Promise<Row | null>;
}
const roleNames = (row: Row | null) => ((row?.roles as Row[] | undefined) ?? []).map((role) => `${(role.application as Row).slug}:${role.name}`).sort();
async function classes(strapi: Strapi) {
  const rows = await strapi.db.query(CLASS as never).findMany({ where: { className: { $startsWith: "LMS Development Class" } },
    populate: { students: true, tutors: true, subjectLevel: true, academicPeriod: true }, orderBy: { className: "asc" } }) as Row[];
  return rows.map((row) => ({ className: row.className, subjectLevel: (row.subjectLevel as Row).displayName,
    period: [(row.academicPeriod as Row).year, (row.academicPeriod as Row).periodType, (row.academicPeriod as Row).sequence],
    students: (row.students as Row[]).map((user) => user.email).sort(), tutors: (row.tutors as Row[]).map((user) => user.email).sort() }));
}
async function janeAndBob(strapi: Strapi) {
  return strapi.db.query(USER as never).findMany({ where: { email: { $in: ["jane.doe@idambox.com", "bob.doe@idambox.com"] } },
    populate: { roles: true }, orderBy: { id: "asc" } });
}
async function reseed(strapi: Strapi) {
  await development().seedLmsDevelopmentData(strapi as never);
}

test("example people and classes are enabled by the exact flag alone, whatever NODE_ENV says", () => {
  const enabled = (env: Record<string, string | undefined>) => development().lmsDevelopmentFixturesEnabled(env as NodeJS.ProcessEnv);
  for (const env of [{ IDAMBOX_SEED_LMS: "true", NODE_ENV: "development" }, { IDAMBOX_SEED_LMS: "true", NODE_ENV: "test" },
    { IDAMBOX_SEED_LMS: "true", NODE_ENV: "production" }, { IDAMBOX_SEED_LMS: "true" }]) {
    assert.equal(enabled(env), true, JSON.stringify(env));
  }
  for (const env of [{ IDAMBOX_SEED_LMS: "TRUE", NODE_ENV: "test" }, { IDAMBOX_SEED_LMS: "1", NODE_ENV: "development" },
    { IDAMBOX_SEED_LMS: "false", NODE_ENV: "development" }, { IDAMBOX_SEED_LMS: "", NODE_ENV: "development" }, { NODE_ENV: "development" }]) {
    assert.equal(enabled(env), false, JSON.stringify(env));
  }
});

test("the realm import holds the four LMS people, the five Phase 20 personas and the two Phase 21 Administrators with ids equal to their subjects", () => {
  const realm = JSON.parse(readFileSync(path.join(repoRoot, "docker", "keycloak", "import", "idambox-realm.json"), "utf8")) as {
    users: Array<{ id?: string; email?: string; username?: string }>;
  };
  // Nine before Phase 20, plus its five personas (docs/contract-gaps/lms-phase-20-personas.md).
  // Re-pinned on 2026-12-06 for csrm Phase 22's Admin persona avery.quinn (22-04), the only realm change since the base.
  // Re-pinned on 2026-12-07 for lms Phase 21's two development Administrators (21-07).
  assert.equal(realm.users.length, 17);
  for (const entry of [...development().LMS_DEVELOPMENT_PEOPLE, ...development().LMS_PHASE20_PERSONAS, ...development().LMS_PHASE21_ADMINS]) {
    const user = realm.users.find((candidate) => candidate.email === entry.email);
    assert.deepEqual([user?.id, user?.username], [DEVELOPMENT_FIXTURE_SUBJECTS[entry.email], entry.username], entry.email);
  }
});

test("the showcase renderer still emits only persona and service-account users", async () => {
  const load = new Function("specifier", "return import(specifier)") as (specifier: string) => Promise<{ renderRealm: (realm: unknown, options: unknown) => string }>;
  const { renderRealm } = await load(pathToFileURL(path.join(repoRoot, "docker", "showcase", "lib.mjs")).href);
  const realm = JSON.parse(readFileSync(path.join(repoRoot, "docker", "keycloak", "import", "idambox-realm.json"), "utf8"));
  const values: Record<string, string> = { AUTH_KEYCLOAK_SECRET: "rendered-a", KEYCLOAK_ADMIN_CLIENT_SECRET: "rendered-b", DEMO_PERSONA_PASSWORD: "rendered-c", LMS_AUTH_KEYCLOAK_SECRET: "rendered-d" };
  const persona = { keycloakId: "00000000-0000-4000-8000-000000000001", username: "persona", email: "persona@example.test", firstName: "P", lastName: "One" };
  const rendered = JSON.parse(renderRealm(realm, { env: { get: (name: string) => values[name] }, personas: [persona], domain: "example.test" })) as {
    users: Array<{ username: string; serviceAccountClientId?: string }>;
  };
  assert.deepEqual(rendered.users.map((user) => user.username), ["persona", "service-account-idambox-strapi-admin"]);
});

bothEngines("LMS development people with CSRM seeded and development identity on", async (dialect, t) => {
  const booted = await bootLmsDomainRuntime("domain_dev_people", { dialect, environment: {
    IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_LMS: "true",
    NODE_ENV: "development", CSRM_ENVIRONMENT: "development", CSRM_DEV_IDENTITY: "true" } });
  try {
    const strapi = booted.strapi;

    await t.test("the four people, their Roles and classes are exactly the record's", async () => {
      assert.deepEqual(roleNames(await person(strapi, PEOPLE.studentOne)), []);
      assert.deepEqual(roleNames(await person(strapi, PEOPLE.studentTwo)), []);
      assert.deepEqual(roleNames(await person(strapi, PEOPLE.tutor)), ["lms:Tutor"]);
      assert.deepEqual(roleNames(await person(strapi, PEOPLE.tutorAnalyst)), ["csrm:Security Analyst", "lms:Tutor"]);
      const one = await person(strapi, PEOPLE.studentOne);
      assert.deepEqual([one?.username, one?.displayName, one?.accountStatus], ["lms.student.one", "Student One", "active"]);
      assert.deepEqual(await classes(strapi), [
        { className: "LMS Development Class A", subjectLevel: "English Grade 3", period: [2026, "TERM", 1], students: [PEOPLE.studentOne], tutors: [PEOPLE.tutor] },
        { className: "LMS Development Class B", subjectLevel: "Maths Grade 3", period: [2026, "TERM", 1], students: [PEOPLE.studentTwo], tutors: [ADMINS.adminTwo, PEOPLE.tutorAnalyst].sort() },
      ]);
    });

    await t.test("the two Phase 21 Administrators hold exactly their Roles; Administrator Two is Student Two's Parent", async () => {
      assert.deepEqual(roleNames(await person(strapi, ADMINS.adminOne)), ["lms:LMS Administrator"]);
      assert.deepEqual(roleNames(await person(strapi, ADMINS.adminTwo)), ["lms:LMS Administrator", "lms:Parent", "lms:Tutor"]);
      const [one, two, child] = await Promise.all([person(strapi, ADMINS.adminOne), person(strapi, ADMINS.adminTwo), person(strapi, PEOPLE.studentTwo)]);
      for (const [row, email] of [[one, ADMINS.adminOne], [two, ADMINS.adminTwo]] as const) assert.equal(row?.externalSubject, DEVELOPMENT_FIXTURE_SUBJECTS[email], email);
      const links = await strapi.db.query("api::lms-guardian-link.lms-guardian-link" as never).findMany({ where: { guardian: { documentId: two!.documentId }, status: "ACTIVE" }, populate: ["student"] }) as Row[];
      assert.deepEqual(links.map((link) => (link.student as Row).documentId), [child!.documentId]);
      assert.equal(await strapi.db.query("api::lms-class.lms-class" as never).count({ where: { students: { documentId: one!.documentId } } }), 0);
    });

    await t.test("with development identity on, each person's externalSubject is its fixed subject", async () => {
      for (const email of Object.values(PEOPLE)) assert.equal((await person(strapi, email))?.externalSubject, DEVELOPMENT_FIXTURE_SUBJECTS[email], email);
    });

    await t.test("a repeat seed changes nothing and Jane and Bob stay identical", async () => {
      const before = [await janeAndBob(strapi), await classes(strapi), await Promise.all(Object.values(PEOPLE).map((email) => person(strapi, email)))];
      assert.equal((before[0] as Row[]).length, 2);
      await reseed(strapi);
      assert.deepEqual([await janeAndBob(strapi), await classes(strapi), await Promise.all(Object.values(PEOPLE).map((email) => person(strapi, email)))], before);
    });

    await t.test("a dual person who already holds other Roles keeps them", async () => {
      const requestor = await strapi.db.query(ROLE as never).findOne({ where: { name: "Security Analyst Agent", application: { slug: "csrm" } } })
        ?? await strapi.db.query(ROLE as never).findOne({ where: { application: { slug: "csrm" }, birthright: false, name: { $ne: "Security Analyst" } } }) as Row | null;
      assert.ok(requestor);
      const dual = await person(strapi, PEOPLE.tutorAnalyst);
      await strapi.documents(USER as never).update({ documentId: dual!.documentId, data: { roles: { connect: [(requestor as Row).documentId] } } } as never);
      const held = roleNames(await person(strapi, PEOPLE.tutorAnalyst));
      await reseed(strapi);
      assert.deepEqual(roleNames(await person(strapi, PEOPLE.tutorAnalyst)), held);
      assert.ok(held.includes(`csrm:${(requestor as Row).name}`));
    });

    await t.test("class membership is reset to exactly the record's members", async () => {
      const [classA] = await strapi.db.query(CLASS as never).findMany({ where: { className: "LMS Development Class A" } }) as Row[];
      const two = await person(strapi, PEOPLE.studentTwo);
      await seedMemberships(strapi, () => strapi.documents(CLASS as never).update({ documentId: classA.documentId, data: { students: { connect: [two!.documentId] } } } as never));
      await reseed(strapi);
      assert.deepEqual((await classes(strapi))[0].students, [PEOPLE.studentOne]);
    });
  } finally {
    await booted.close();
  }
});

bothEngines("LMS development people without CSRM and with development identity off", async (dialect, t) => {
  const booted = await bootLmsDomainRuntime("domain_dev_people_solo", { dialect, environment: { IDAMBOX_SEED_LMS: "true", NODE_ENV: "test" } });
  try {
    const strapi = booted.strapi;

    await t.test("without the CSRM Security Analyst Role the dual person gets Tutor only and the skip is logged", async () => {
      assert.deepEqual(roleNames(await person(strapi, PEOPLE.tutorAnalyst)), ["lms:Tutor"]);
      assert.equal(await strapi.db.query(ROLE as never).count({ where: { application: { slug: "csrm" } } }), 0);
      const logged: string[] = [];
      const info = strapi.log.info.bind(strapi.log);
      strapi.log.info = ((message: string) => { logged.push(String(message)); return info(message); }) as typeof strapi.log.info;
      try { await reseed(strapi); } finally { strapi.log.info = info; }
      assert.deepEqual(logged.filter((line) => line.startsWith("lms.dev_fixture")), [development().SECURITY_ANALYST_SKIPPED]);
    });

    await t.test("with development identity off no externalSubject is written", async () => {
      for (const email of Object.values(PEOPLE)) assert.equal((await person(strapi, email))?.externalSubject ?? null, null, email);
    });
  } finally {
    await booted.close();
  }
});

bothEngines("LMS development people with the LMS flag off", async (dialect, t) => {
  const booted = await bootLmsDomainRuntime("domain_dev_people_off", { dialect, environment: { IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_CSRM: "true", NODE_ENV: "test" } });
  try {
    const strapi = booted.strapi;
    await t.test("no person, class or period is seeded", async () => {
      for (const email of Object.values(PEOPLE)) assert.equal(await person(strapi, email), null, email);
      assert.equal(await strapi.db.query(CLASS as never).count({}), 0);
      assert.equal(await strapi.db.query("api::lms-academic-period.lms-academic-period" as never).count({}), 0);
    });

    await t.test("Jane and Bob rows are identical before and after every LMS seed runs", async () => {
      const before = await janeAndBob(strapi);
      assert.equal(before.length, 2);
      process.env.IDAMBOX_SEED_LMS = "true";
      try {
        await served<typeof import("../src/bootstrap/seed-lms-data")>("seed-lms-data").seedLmsData(strapi as never);
        await served<typeof import("../src/bootstrap/seed-lms-reference-data")>("seed-lms-reference-data").seedLmsReferenceData(strapi as never);
        await reseed(strapi);
      } finally { process.env.IDAMBOX_SEED_LMS = "false"; }
      assert.deepEqual(roleNames(await person(strapi, PEOPLE.tutorAnalyst)), ["csrm:Security Analyst", "lms:Tutor"]);
      assert.deepEqual(await janeAndBob(strapi), before);
    });
  } finally {
    await booted.close();
  }
});
