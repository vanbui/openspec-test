import assert from "node:assert/strict";
import { mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";

import catalogue from "../src/bootstrap/idambox-csrm-role-function-api-catalogue.json";
import { seedCsrmData } from "../src/bootstrap/seed-csrm-data";
import { compileBackendOnce } from "./helpers/backend-build";

/*
 * BE2-08 (Phase 19 code review): an existing database seeded before Phase 19 holds the two FunctionAPIs Phase 19 moved
 * (`GET:/api/v1/risks/export?format={format}` and `POST:/api/v1/reports/{reportKey}/export`) under their old Functions.
 * Re-seeding with the current catalogue must leave exactly one FunctionAPI row per catalogued URL, held by its
 * catalogued Function alone: no orphaned or stale row carries an export URL. The pre-Phase-19 database is made by
 * seeding the pre-Phase-19 catalogue through the same seeder, then the current one.
 *
 * The pre-Phase-19 catalogue is a checked-in fixture, a byte-for-byte copy of
 * `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json` at commit bdd0f698. It is not read
 * with `git show`, because CI checks out a single commit and that history is not there.
 */

type Document = { documentId: string; [key: string]: unknown };
type DocumentService = { findMany: (input: Record<string, unknown>) => Promise<Document[]> };
type RunningStrapi = { documents: (uid: string) => DocumentService; destroy: () => Promise<void> };
type Catalogue = typeof catalogue;

const MOVED_URLS = ["GET:/api/v1/risks/export?format={format}", "POST:/api/v1/reports/{reportKey}/export"] as const;

/*
 * Phase 22 (22-04; D-02; G-B5; record 1, "Migration"): the second moved list, the 24 reference writes, which moved from
 * the eight Administration Functions into the four Admin-only manage Functions with their URLs unchanged. A database
 * seeded at the Phase 22 base holds each under its old Function; the re-seed must leave each with one FunctionAPI row,
 * held by its manage Function alone. The base catalogue is rebuilt from the current one with the re-grant's before-images
 * (tests/fixtures/phase22-contract-before.json, copied from the base by script), so no git history is read.
 */
const PHASE22_REFERENCE_KINDS = [
  ["risk_types", "risk_type_details"],
  ["controls", "control_details"],
  ["information_systems", "information_system_details"],
  ["information_assets", "information_asset_details"],
] as const;
type CatalogueImage = { functionId?: string; functionApiId?: string; roleId?: string; index?: number; before: Record<string, unknown> };

const appDir = path.resolve(__dirname, "..", "..", "..");
const baseCatalogueFile = path.join(appDir, "tests", "fixtures", "catalogue", "pre-phase-19-catalogue.json");
const databaseDir = path.resolve(appDir, ".tmp", "catalogue-reseed");
const databaseFilename = path.join(databaseDir, `catalogue-reseed-${process.pid}.sqlite`);
const originalEnvironment = new Map(
  [
    "APP_KEYS", "ADMIN_JWT_SECRET", "API_TOKEN_SALT", "TRANSFER_TOKEN_SALT", "ENCRYPTION_KEY", "JWT_SECRET",
    "DATABASE_CLIENT", "DATABASE_FILENAME", "IDAMBOX_SEED_CSRM", "IDAMBOX_SEED_CORE",
    "STRAPI_DISABLE_UPDATE_NOTIFICATION", "STRAPI_ADMIN_AUTO_OPEN", "IDAMBOX_KEYCLOAK_PROVISIONING", "IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION",
  ].map((name) => [name, process.env[name]] as const),
);

let strapi: RunningStrapi;
let baseCatalogue: Catalogue;
const beforeReseed = new Map<string, string[]>();
let phase22BaseCatalogue: Catalogue;
const phase22MovedUrls: string[] = [];
/* Each moved URL's FunctionAPI rows and their holders' names on the database seeded at the Phase 22 base. */
const atPhase22Base = new Map<string, { rows: number; holders: string[] }>();

/** The catalogue at the Phase 22 base: the current one with the reference re-grant undone from its before-images. */
async function phase22Base(): Promise<Catalogue> {
  const fixture = JSON.parse(await readFile(path.join(appDir, "tests", "fixtures", "phase22-contract-before.json"), "utf8")) as { catalogue: CatalogueImage[] };
  const manage = new Set(PHASE22_REFERENCE_KINDS.map(([kind]) => `function.administration.${kind}_manage_api`));
  const regranted = new Set(PHASE22_REFERENCE_KINDS.flatMap(([kind, details]) => [`function.administration.${kind}`, `function.administration.${details}`, `function.administration.${kind}_manage_api`]));
  const functionImages = new Map(fixture.catalogue.filter((entry) => entry.functionId).map((entry) => [entry.functionId!, entry.before]));
  const roleImages = new Map(fixture.catalogue.filter((entry) => entry.roleId).map((entry) => [entry.roleId!, entry.before]));
  const apiImages = fixture.catalogue.filter((entry) => entry.functionApiId && typeof entry.index === "number").sort((a, b) => a.index! - b.index!);
  const current = JSON.parse(JSON.stringify(catalogue)) as Catalogue & { roles: Array<{ id: string; functionIds: string[] }> };
  const functionApis = current.functionApis.filter((api) => !manage.has(api.functionId)) as Array<Record<string, unknown>>;
  for (const image of apiImages) functionApis.splice(image.index!, 0, image.before);
  return {
    ...current,
    roles: current.roles.map((role) => (roleImages.get(role.id) ?? (role.id === "role.admin"
      ? { ...role, functionIds: role.functionIds.filter((id) => !regranted.has(id)) }
      : role))),
    functions: current.functions.filter((entry) => !manage.has(entry.id)).map((entry) => functionImages.get(entry.id) ?? entry),
    functionApis,
  } as unknown as Catalogue;
}

/** The seeder loaded with `fixture` in place of the bundled catalogue; the cached modules are restored afterwards. */
function seederWith(fixture: Catalogue): typeof seedCsrmData {
  const seederPath = require.resolve("../src/bootstrap/seed-csrm-data");
  const cataloguePath = require.resolve("../src/bootstrap/idambox-csrm-role-function-api-catalogue.json");
  const saved = { seeder: require.cache[seederPath], catalogue: require.cache[cataloguePath] };
  delete require.cache[seederPath];
  require.cache[cataloguePath] = { id: cataloguePath, filename: cataloguePath, loaded: true, exports: fixture } as unknown as NodeModule;
  try {
    return (require(seederPath) as { seedCsrmData: typeof seedCsrmData }).seedCsrmData;
  } finally {
    if (saved.seeder) require.cache[seederPath] = saved.seeder;
    else delete require.cache[seederPath];
    if (saved.catalogue) require.cache[cataloguePath] = saved.catalogue;
    else delete require.cache[cataloguePath];
  }
}

async function functionApisWithUrl(url: string): Promise<Document[]> {
  return strapi.documents("api::function-api.function-api").findMany({ filters: { url: { $eq: url } }, limit: 10 });
}

async function functionsHolding(functionApiDocumentId: string): Promise<Document[]> {
  return strapi.documents("api::function.function").findMany({
    filters: { functionApis: { documentId: { $eq: functionApiDocumentId } } },
    limit: 10,
  });
}

before(async () => {
  baseCatalogue = JSON.parse(await readFile(baseCatalogueFile, "utf8")) as Catalogue;

  await mkdir(databaseDir, { recursive: true });
  await rm(databaseFilename, { force: true });
  process.env.APP_KEYS = "catalogue-reseed-test-1,catalogue-reseed-test-2";
  process.env.ADMIN_JWT_SECRET = "catalogue-reseed-admin";
  process.env.API_TOKEN_SALT = "catalogue-reseed-api";
  process.env.TRANSFER_TOKEN_SALT = "catalogue-reseed-transfer";
  process.env.ENCRYPTION_KEY = "catalogue-reseed-encryption";
  process.env.JWT_SECRET = "catalogue-reseed-jwt";
  process.env.DATABASE_CLIENT = "sqlite";
  // Strapi's SQLite config resolves this from the app root, so keep it relative.
  process.env.DATABASE_FILENAME = path.relative(appDir, databaseFilename);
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

  process.env.IDAMBOX_SEED_CSRM = "true";
  try {
    await seederWith(baseCatalogue)(strapi as never);
    for (const url of MOVED_URLS) beforeReseed.set(url, (await functionApisWithUrl(url)).map((row) => row.documentId));
    phase22BaseCatalogue = await phase22Base();
    for (const [kind, details] of PHASE22_REFERENCE_KINDS) {
      for (const id of [`function.administration.${kind}.api.02`, `function.administration.${kind}.api.03`, `function.administration.${kind}.api.04`,
        `function.administration.${kind}.api.05`, `function.administration.${kind}.api.06`, `function.administration.${details}.api.02`]) {
        const url = phase22BaseCatalogue.functionApis.find((api) => api.id === id)?.url;
        assert.ok(url, `PHASE22_BASE_LACKS_${id}`);
        phase22MovedUrls.push(url);
      }
    }
    await seederWith(phase22BaseCatalogue)(strapi as never);
    for (const url of phase22MovedUrls) {
      const rows = await functionApisWithUrl(url);
      atPhase22Base.set(url, { rows: rows.length, holders: rows.length === 1 ? (await functionsHolding(rows[0]!.documentId)).map((holder) => String(holder.name)) : [] });
    }
    await seedCsrmData(strapi as never);
  } finally {
    process.env.IDAMBOX_SEED_CSRM = "false";
  }
});

after(async () => {
  if (strapi) await strapi.destroy();
  await rm(databaseFilename, { force: true });
  for (const [name, value] of originalEnvironment) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test("the base catalogue placed each moved URL under its old Function, so the re-seed starts from a pre-Phase-19 database", () => {
  for (const url of MOVED_URLS) {
    const base = baseCatalogue.functionApis.find((entry) => entry.url === url);
    const current = catalogue.functionApis.find((entry) => entry.url === url);
    assert.ok(base && current, url);
    assert.notEqual(base.functionId, current.functionId, `${url} moved in Phase 19`);
    assert.equal(beforeReseed.get(url)?.length, 1, `${url} has one row before the re-seed`);
  }
});

test("after the re-seed each moved URL has exactly one FunctionAPI row, held by its catalogued Function alone (BE2-08)", async () => {
  for (const url of MOVED_URLS) {
    const rows = await functionApisWithUrl(url);
    assert.equal(rows.length, 1, `${url} FunctionAPI rows after the re-seed`);
    const owner = catalogue.functions.find((entry) => entry.id === catalogue.functionApis.find((api) => api.url === url)?.functionId);
    assert.ok(owner, url);
    const holders = await functionsHolding(rows[0]!.documentId);
    assert.deepEqual(holders.map((holder) => holder.name), [owner.name], `${url} is held by ${owner.name} alone`);
  }
});

test("after the re-seed no catalogued URL has an orphaned or second FunctionAPI row (BE2-08)", async () => {
  const problems: string[] = [];
  for (const url of new Set(catalogue.functionApis.map((entry) => entry.url))) {
    const rows = await functionApisWithUrl(url);
    const expected = catalogue.functionApis.filter((entry) => entry.url === url).length;
    if (rows.length !== expected) problems.push(`${url}: ${rows.length} rows, ${expected} catalogued`);
    for (const row of rows) {
      if ((await functionsHolding(row.documentId)).length === 0) problems.push(`${url}: orphaned row ${row.documentId}`);
    }
  }
  assert.deepEqual(problems, []);
});

test("the Phase 22 base placed each of the 24 reference writes under its old Administration Function (22-04; D-02)", () => {
  assert.equal(phase22MovedUrls.length, 24, "PHASE22_MOVED_URL_COUNT");
  for (const url of phase22MovedUrls) {
    const base = phase22BaseCatalogue.functionApis.find((entry) => entry.url === url);
    const current = catalogue.functionApis.find((entry) => entry.url === url);
    assert.ok(base && current, url);
    assert.match(base.functionId, /^function\.administration\.[a-z_]+$/, `${url} sat under an Administration Function at the base`);
    assert.equal(current.functionId, `${base.functionId.replace(/_details$/, "").replace(/^(function\.administration\.)(risk_type|control|information_system|information_asset)$/, "$1$2s")}_manage_api`, `${url} moved to its manage Function`);
    const owner = phase22BaseCatalogue.functions.find((entry) => entry.id === base.functionId);
    assert.deepEqual(atPhase22Base.get(url), { rows: 1, holders: [owner?.name] }, `${url} was held by ${owner?.name} alone at the base`);
  }
});

test("after the re-seed each of the 24 reference writes has exactly one FunctionAPI row, held by its manage Function alone (22-04; D-02)", async () => {
  for (const url of phase22MovedUrls) {
    const rows = await functionApisWithUrl(url);
    assert.equal(rows.length, 1, `${url} FunctionAPI rows after the re-seed`);
    const owner = catalogue.functions.find((entry) => entry.id === catalogue.functionApis.find((api) => api.url === url)?.functionId);
    assert.ok(owner && owner.id.endsWith("_manage_api"), url);
    const holders = await functionsHolding(rows[0]!.documentId);
    assert.deepEqual(holders.map((holder) => holder.name), [owner.name], `${url} is held by ${owner.name} alone`);
  }
});
