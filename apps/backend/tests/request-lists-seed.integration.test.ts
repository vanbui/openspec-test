import assert from "node:assert/strict";
import { mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";

import { BROWSER_REQUEST_LIST_PAIRS, seedRequestLists } from "../src/bootstrap/seed-request-lists";
import { SEED_REQUEST_LIST_PAIRS } from "../src/bootstrap/seed-request-details";
import { compileBackendOnce } from "./helpers/backend-build";

/*
 * Phase 22 (22-10; D-19, D-12; ruling 8): the development request lists. With the CSRM UAT fixtures on, the seed lists
 * every pair the development requests, the management metrics fixture and the browser suite save, in first-seen order
 * with positions 0..n-1; it is create-only (a second run adds nothing, and an entry the Admin retired or renamed is left
 * exactly as it is), writes no change row, and with the fixtures off creates nothing.
 */

type Row = Record<string, unknown>;
type RunningStrapi = {
  db: { query: (uid: string) => { findMany: (input: Row) => Promise<Row[]>; count: (input?: Row) => Promise<number> } };
  documents: (uid: string) => { update: (input: { documentId: string; data: Row }) => Promise<Row> };
  destroy: () => Promise<void>;
};

const appDir = path.resolve(__dirname, "..", "..", "..");
const databaseDir = path.resolve(appDir, ".tmp", "request-lists-seed-tests");
const databaseFilename = path.join(databaseDir, `request-lists-seed-${process.pid}.sqlite`);
const originalEnvironment = new Map(
  ["NODE_ENV", "CSRM_ENVIRONMENT", "CSRM_DEV_IDENTITY", "IDAMBOX_SEED_CSRM", "IDAMBOX_SEED_CSRM_UAT", "IDAMBOX_SEED_CORE", "DATABASE_CLIENT", "DATABASE_FILENAME", "STRAPI_ADMIN_AUTO_OPEN", "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION"]
    .map((name) => [name, process.env[name]] as const),
);

const DIVISION_UID = "api::csrm-division.csrm-division";
const BUSINESS_UNIT_UID = "api::csrm-business-unit.csrm-business-unit";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";

/** The lists the development data needs, in first-seen order (22-10 "List seed"). */
const EXPECTED: ReadonlyArray<[string, string[]]> = [
  ["Technology", ["Enterprise DevSecOps Services", "Security Operations", "Data and Reporting", "Infrastructure Services", "Workplace Technology", "Network Services"]],
  ["Customer and Digital", ["Digital Services"]],
  ["Corporate Services", ["People and Culture", "Finance", "Facilities"]],
  ["Phase 21 Metrics", ["Metrics Office"]],
  ["Digital Services", ["Customer Platforms"]],
  ["Corporate", ["People and Finance"]],
  ["PD20 Division", ["PD20 Unit"]],
];

let strapi: RunningStrapi;

const enabled = { NODE_ENV: "development", CSRM_ENVIRONMENT: "development", CSRM_DEV_IDENTITY: "true", IDAMBOX_SEED_CSRM: "true" } as const;

async function withEnvironment<T>(values: Readonly<Record<string, string | undefined>>, action: () => Promise<T>): Promise<T> {
  const names = ["NODE_ENV", "CSRM_ENVIRONMENT", "CSRM_DEV_IDENTITY", "IDAMBOX_SEED_CSRM", "IDAMBOX_SEED_CSRM_UAT"];
  const previous = new Map(names.map((name) => [name, process.env[name]]));
  for (const name of names) {
    const value = values[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    return await action();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const seed = (values: Readonly<Record<string, string | undefined>> = enabled) => withEnvironment(values, () => seedRequestLists(strapi as never));

/** Every division with its units, each as [label, position, isActive, retiredWithDivision?], in id order. */
async function lists(): Promise<Array<{ documentId: string; entry: unknown[]; units: Array<{ documentId: string; entry: unknown[] }> }>> {
  const divisions = await strapi.db.query(DIVISION_UID).findMany({ orderBy: { id: "asc" } });
  const units = await strapi.db.query(BUSINESS_UNIT_UID).findMany({ populate: { division: { select: ["documentId"] } }, orderBy: { id: "asc" } });
  return divisions.map((division) => ({
    documentId: String(division.documentId),
    entry: [division.label, division.position, division.isActive],
    units: units
      .filter((unit) => (unit.division as Row | null)?.documentId === division.documentId)
      .map((unit) => ({ documentId: String(unit.documentId), entry: [unit.label, unit.position, unit.isActive, unit.retiredWithDivision] })),
  }));
}

/** The lists as label trees, in id order, active and retired alike. */
async function labels(): Promise<Array<[string, string[]]>> {
  return (await lists()).map((division) => [String(division.entry[0]), division.units.map((unit) => String(unit.entry[0]))]);
}

before(async () => {
  await mkdir(databaseDir, { recursive: true });
  await rm(databaseFilename, { force: true });
  process.env.APP_KEYS = "request-lists-seed-test-1,request-lists-seed-test-2";
  process.env.ADMIN_JWT_SECRET = "request-lists-seed-admin";
  process.env.API_TOKEN_SALT = "request-lists-seed-api";
  process.env.TRANSFER_TOKEN_SALT = "request-lists-seed-transfer";
  process.env.ENCRYPTION_KEY = "request-lists-seed-encryption";
  process.env.JWT_SECRET = "request-lists-seed-jwt";
  process.env.DATABASE_CLIENT = "sqlite";
  process.env.DATABASE_FILENAME = path.relative(appDir, databaseFilename);
  // The boot itself seeds nothing: each test runs the list seed under the environment it names.
  process.env.IDAMBOX_SEED_CSRM = "false";
  process.env.IDAMBOX_SEED_CORE = "false";
  process.env.STRAPI_DISABLE_UPDATE_NOTIFICATION = "true";
  // Tests never reach Keycloak, whatever the developer .env enables.
  process.env.IDAMBOX_KEYCLOAK_PROVISIONING = "false";
  process.env.IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION = "false";
  process.env.STRAPI_ADMIN_AUTO_OPEN = "false";

  const strapiPackage = require("@strapi/strapi") as {
    compileStrapi: (options: { appDir: string }) => Promise<{ appDir: string; distDir: string }>;
    createStrapi: (options: { appDir: string; distDir: string }) => RunningStrapi & { load: () => Promise<RunningStrapi> };
  };
  const compiled = await compileBackendOnce(appDir, strapiPackage.compileStrapi);
  strapi = await strapiPackage.createStrapi(compiled).load();
  (strapi as unknown as { cron?: { destroy?: () => void } }).cron?.destroy?.();
});

after(async () => {
  if (strapi) await strapi.destroy();
  await rm(databaseFilename, { force: true });
  for (const [name, value] of originalEnvironment) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test("the development pairs come from the request details, in first-seen order, and the browser pairs are named", () => {
  assert.deepEqual(SEED_REQUEST_LIST_PAIRS.map((pair) => [pair.division, pair.businessUnit]), [
    ["Technology", "Enterprise DevSecOps Services"], ["Customer and Digital", "Digital Services"], ["Technology", "Security Operations"],
    ["Technology", "Data and Reporting"], ["Technology", "Infrastructure Services"], ["Technology", "Workplace Technology"],
    ["Corporate Services", "People and Culture"], ["Corporate Services", "Finance"], ["Technology", "Network Services"],
    ["Corporate Services", "Facilities"],
  ], "SEED_REQUEST_LIST_PAIRS");
  assert.deepEqual(BROWSER_REQUEST_LIST_PAIRS.map((pair) => [pair.division, pair.businessUnit]), [
    ["Digital Services", "Customer Platforms"], ["Corporate", "People and Finance"], ["PD20 Division", "PD20 Unit"],
  ], "BROWSER_REQUEST_LIST_PAIRS");
});

test("while csrmUatFixturesEnabled() is false, the seed creates nothing", async () => {
  for (const values of [
    { ...enabled, IDAMBOX_SEED_CSRM: undefined },
    { ...enabled, IDAMBOX_SEED_CSRM: "false" },
    { ...enabled, CSRM_DEV_IDENTITY: "false" },
    { ...enabled, CSRM_DEV_IDENTITY: "false", IDAMBOX_SEED_CSRM_UAT: "false" },
    { ...enabled, NODE_ENV: "production", IDAMBOX_SEED_CSRM_UAT: "true" },
  ]) {
    await seed(values);
  }
  assert.equal(await strapi.db.query(DIVISION_UID).count(), 0, "A_GATED_SEED_WROTE_DIVISIONS");
  assert.equal(await strapi.db.query(BUSINESS_UNIT_UID).count(), 0, "A_GATED_SEED_WROTE_UNITS");
});

test("with the fixtures on, the seed lists every pair once, in first-seen order with positions 0..n-1, and writes no change row; a second run adds nothing", async () => {
  await seed();
  assert.deepEqual(await labels(), EXPECTED, "THE_SEEDED_LISTS");
  const first = await lists();
  assert.deepEqual(first.map((division) => division.entry), EXPECTED.map(([label], position) => [label, position, true]), "DIVISION_POSITIONS");
  for (const division of first) {
    assert.deepEqual(division.units.map((unit) => unit.entry.slice(1)), division.units.map((_unit, position) => [position, true, false]), `UNIT_POSITIONS_${String(division.entry[0])}`);
  }
  // The browser pairs, by name, are active entries beside the development pairs and the metrics fixture's.
  for (const [division, unit] of [["Digital Services", "Customer Platforms"], ["Corporate", "People and Finance"], ["PD20 Division", "PD20 Unit"], ["Phase 21 Metrics", "Metrics Office"]] as const) {
    const entry = first.find((candidate) => candidate.entry[0] === division);
    assert.ok(entry && entry.entry[2] === true, `BROWSER_DIVISION_${division}`);
    assert.ok(entry.units.some((candidate) => candidate.entry[0] === unit && candidate.entry[2] === true), `BROWSER_UNIT_${division}_${unit}`);
  }
  assert.equal(await strapi.db.query(CHANGE_UID).count({ where: { area: "request-lists" } }), 0, "THE_SEED_WROTE_A_CHANGE_ROW");

  await seed();
  assert.deepEqual(await lists(), first, "A_SECOND_RUN_CHANGED_THE_LISTS");
  assert.equal(await strapi.db.query(CHANGE_UID).count({ where: { area: "request-lists" } }), 0, "A_SECOND_RUN_WROTE_A_CHANGE_ROW");
});

test("an entry retired or renamed beforehand is left exactly as it is: the seed never reinstates, renames or moves an entry", async () => {
  const current = await lists();
  const corporate = current.find((division) => division.entry[0] === "Corporate")!;
  const technology = current.find((division) => division.entry[0] === "Technology")!;
  const facilities = current.find((division) => division.entry[0] === "Corporate Services")!.units.find((unit) => unit.entry[0] === "Facilities")!;
  // As the Admin's acts would leave them: Corporate retired with its unit, Technology's Network Services retired alone,
  // and Facilities renamed.
  await strapi.documents(DIVISION_UID).update({ documentId: corporate.documentId, data: { isActive: false } });
  await strapi.documents(BUSINESS_UNIT_UID).update({ documentId: corporate.units[0]!.documentId, data: { isActive: false, retiredWithDivision: true } });
  const network = technology.units.find((unit) => unit.entry[0] === "Network Services")!;
  await strapi.documents(BUSINESS_UNIT_UID).update({ documentId: network.documentId, data: { isActive: false } });
  await strapi.documents(BUSINESS_UNIT_UID).update({ documentId: facilities.documentId, data: { label: "Facilities and Property" } });
  const before = await lists();

  await seed();
  const afterSeed = await lists();
  // Every entry that was there is exactly as it was.
  for (const division of before) {
    const now = afterSeed.find((candidate) => candidate.documentId === division.documentId);
    assert.deepEqual(now?.entry, division.entry, `DIVISION_CHANGED_${String(division.entry[0])}`);
    for (const unit of division.units) {
      assert.deepEqual(now?.units.find((candidate) => candidate.documentId === unit.documentId)?.entry, unit.entry, `UNIT_CHANGED_${String(unit.entry[0])}`);
    }
  }
  // Create-only by label key: the renamed unit's old label is missing, so it is listed again, at the end of its division.
  const corporateServices = afterSeed.find((division) => division.entry[0] === "Corporate Services")!;
  const added = afterSeed.flatMap((division) => division.units).filter((unit) => !before.some((division) => division.units.some((candidate) => candidate.documentId === unit.documentId)));
  assert.deepEqual(added.map((unit) => unit.entry), [["Facilities", 3, true, false]], "ONLY_THE_RENAMED_LABEL_IS_LISTED_AGAIN");
  assert.ok(corporateServices.units.some((unit) => unit.documentId === added[0]!.documentId), "THE_LABEL_IS_LISTED_AGAIN_IN_ITS_DIVISION");
  assert.equal(afterSeed.length, before.length, "A_DIVISION_WAS_ADDED");
  assert.equal(await strapi.db.query(CHANGE_UID).count({ where: { area: "request-lists" } }), 0, "THE_SEED_WROTE_A_CHANGE_ROW");
});

test("bootstrap seeds the request lists after the management metrics fixture and before the LMS seeds, gated and without a change row", async () => {
  const bootstrap = await readFile(path.join(appDir, "src", "index.ts"), "utf8");
  const metrics = bootstrap.indexOf("await seedManagementMetrics(strapi);");
  const listsAt = bootstrap.indexOf("await seedRequestLists(strapi);");
  const lms = bootstrap.indexOf("await seedLmsData(strapi);");
  assert.ok(metrics > 0 && listsAt > metrics && lms > listsAt, `BOOTSTRAP_SEED_ORDER_${metrics}_${listsAt}_${lms}`);
  const source = await readFile(path.join(appDir, "src", "bootstrap", "seed-request-lists.ts"), "utf8");
  assert.match(source, /if \(!csrmUatFixturesEnabled\(\)\) return;/u, "THE_SEED_IS_NOT_GATED");
  assert.doesNotMatch(source, /writeConfigurationChanges|process\.env\.IDAMBOX_SEED_CSRM/u, "THE_SEED_WRITES_A_CHANGE_ROW_OR_READS_THE_RAW_FLAG");
});
