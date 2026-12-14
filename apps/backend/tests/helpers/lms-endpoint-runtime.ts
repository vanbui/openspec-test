import { seedMemberships } from "./lms-membership-fixture";
import assert from "node:assert/strict";
import { stopBackgroundJobWorker } from "./background-job-worker";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import type { Core } from "@strapi/strapi";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { DEVELOPMENT_FIXTURE_SUBJECTS } from "../../src/keycloak/development-fixture-subjects";
import { createApplicationAccessTokenVerifier } from "../../src/keycloak/access-token-verifier";
import { cancelScheduledJobs, createDisposableDatabase } from "./lms-disposable-database";

export const repositoryDir = path.resolve(__dirname, "..", "..", "..", "..", "..", "..");
const backendDir = path.join(repositoryDir, "apps/backend");
type Operation = { row: string; method: string; path: string; handler: string; routeFiles: string[]; controllerFile: string; functionAPI: string | null };
const record = fs.readFileSync(path.join(repositoryDir, "docs/contract-gaps/lms-endpoint-contract.md"), "utf8");
export const reviewedLmsOperations = (JSON.parse(record.match(/```json\n([\s\S]*?)\n```/)![1]) as { operations: Operation[] }).operations;
type MembershipRecord = {
  method: string; path: string; wirePath: string; operationKey: string; operationId: string;
  handler: string; routeFiles: string[]; functionAPI: { id: string; functionId: string; roleIds: string[] };
  scope: { resource: string; kind: string; params: string[]; student: string; tutor: string };
};
export const approvedMembership = (JSON.parse(fs.readFileSync(path.join(repositoryDir,
  "docs/contract-gaps/lms-shell-membership.md"), "utf8").match(/```json\n([\s\S]*?)\n```/)![1]) as { operations: MembershipRecord[] }).operations[0];
assert.equal(approvedMembership.operationKey, "GET:/api/v1/lms/me/membership");
assert.equal(approvedMembership.operationId, "getLmsMeMembership");
const membershipOperation: Operation = { row: "membership", method: approvedMembership.method,
  path: approvedMembership.wirePath, handler: approvedMembership.handler,
  routeFiles: ["apps/backend/src/api/lms-class/routes/academic.ts"], controllerFile: "apps/backend/src/api/lms-class/controllers/academic.ts",
  functionAPI: approvedMembership.functionAPI.id };
/** Reuse the contract reader so all route consumers refuse partial activation identically. */
export function readApprovedTestDetailOperation(): (Operation & { specPath: string; operationId: string; role: string[]; ownerPlan: string; response: { name: string } }) | null {
  const result = JSON.parse(execFileSync(process.execPath,
    [path.join(repositoryDir, "scripts/lms/check-phase4-contract.mjs"), "--register"],
    { cwd: repositoryDir, encoding: "utf8", maxBuffer: 1024 * 1024 }));
  return result.testDetail;
}
/** The approved feedback request activation's composed schemas, verified by the same checker; null while inactive. */
export function readApprovedFeedbackSchemas(): Record<string, unknown> | null {
  const result = JSON.parse(execFileSync(process.execPath,
    [path.join(repositoryDir, "scripts/lms/check-phase4-contract.mjs"), "--register"],
    { cwd: repositoryDir, encoding: "utf8", maxBuffer: 1024 * 1024 }));
  return result.feedback ? result.feedback.schemas : null;
}
/**
 * Amendment 2 (docs/contract-gaps/lms-enrolment-approval-amendment-2.md), question 2 (A): the admin approve response
 * gains one optional field. Same approval rule and property as scripts/lms/check-phase4-contract.mjs
 * (`passwordSetupAddition`, `PASSWORD_SETUP_PROPERTY`); null without the operator's approval line.
 */
export function readApprovedPasswordSetupSchemas(ledgerSchemas: Record<string, unknown>): Record<string, unknown> | null {
  const file = path.join(repositoryDir, "docs/contract-gaps/lms-enrolment-approval-amendment-2.md");
  if (!fs.existsSync(file)) return null;
  const lines = fs.readFileSync(file, "utf8").split("\n").filter(line => line.startsWith("Operator approval:"));
  if (lines.length !== 1 || !/^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — .*question 2: A\b/.test(lines[0])) return null;
  type Schema = { properties: { data: { properties: Record<string, unknown> } } };
  const schema = ledgerSchemas.LmsAdminApproveEnrolmentResponse as Schema;
  return { LmsAdminApproveEnrolmentResponse: { ...schema, properties: { ...schema.properties, data: { ...schema.properties.data,
    properties: { ...schema.properties.data.properties, passwordSetup: { type: "string", enum: ["sent", "failed", "not-configured"],
      description: "lms-enrolment-approval-amendment-2: what the approval did about the learner's password-setup email; absent on an idempotent replay." } } } } } };
}
const testDetailOperation = readApprovedTestDetailOperation();
/** Approved Phase 16 additions (docs/contract-gaps/lms-phase-16-student-clarity.md), read through the same checker. */
export const readApprovedPhase16Operations = () => phase16Operations;
const phase16Operations = (JSON.parse(execFileSync(process.execPath,
  [path.join(repositoryDir, "scripts/lms/check-phase4-contract.mjs"), "--register"],
  { cwd: repositoryDir, encoding: "utf8", maxBuffer: 1024 * 1024 })).phase16Operations ?? []) as Operation[];
/** Approved Phase 17 additions (docs/contract-gaps/lms-phase-17-*.md), read through the same checker. */
const phase17Result = JSON.parse(execFileSync(process.execPath,
  [path.join(repositoryDir, "scripts/lms/check-phase4-contract.mjs"), "--register"],
  { cwd: repositoryDir, encoding: "utf8", maxBuffer: 1024 * 1024 })) as { phase17Operations?: Operation[]; phase17Grants?: { id: string; url: string }[]; phase17MatrixRows?: { row: string; role: string[]; scope: Record<string, string | null> }[] };
const phase17Operations = (phase17Result.phase17Operations ?? []) as Operation[];
export const readApprovedPhase17Operations = () => phase17Operations;
/** FunctionAPIs Phase 17 adds to existing operations (lms-phase-17-tutor-workspace item 5). */
export const readApprovedPhase17Grants = () => phase17Result.phase17Grants ?? [];
/** Approved Phase 19 additions (docs/contract-gaps/lms-phase-19-timetable-attendance.md), read through the same checker. */
const phase19Operations = ((phase17Result as { phase19Operations?: Operation[] }).phase19Operations ?? []) as Operation[];
export const readApprovedPhase19Operations = () => phase19Operations;
/** Approved Phase 20 additions (docs/contract-gaps/lms-phase-20-families-consent.md), read through the same checker. */
const phase20Operations = ((phase17Result as { phase20Operations?: Operation[] }).phase20Operations ?? []) as Operation[];
export const readApprovedPhase20Operations = () => phase20Operations;
/** Approved rows include pending work; mounted consumers use only the closed served subset. */
export const readApprovedPhase21Operations = () => (phase17Result as { phase21Operations?: Operation[] }).phase21Operations ?? [];
export const readServedPhase21Operations = () => (phase17Result as { phase21ServedOperations?: Operation[] }).phase21ServedOperations ?? [];
const phase17MatrixRows = new Map((phase17Result.phase17MatrixRows ?? []).map(row => [row.row, row]));
export const approvedExamOperations = (JSON.parse(execFileSync(process.execPath,
  [path.join(repositoryDir, "scripts/lms/check-phase4-contract.mjs"), "--register"],
  { cwd: repositoryDir, encoding: "utf8", maxBuffer: 1024 * 1024 })).exams ?? []) as (Operation & {
    operationId: string; specPath: string; role: string[]; ownerPlan: string; response: { name: string };
  })[];
/** The independently checked media row never joins the original four exam envelopes or Admin rows. */
export const approvedExamMediaOperations = (phase17Result as { examMediaOperations?: (Operation & { operationId: string; specPath: string })[] }).examMediaOperations ?? [];
export type ReviewedRoute = { method: string; path: string; handler: unknown; config?: { auth?: unknown; policies?: unknown[] } };
type Api = { routes?: Record<string, { type?: string; routes?: ReviewedRoute[] } | ReviewedRoute[]> };

const routePath = (value: string) => value.replace(/:([A-Za-z0-9_]+)/g, "{$1}");

/** Missing future rows are allowed here; the final contract gate requires the complete ledger. */
export function assertReviewedLmsRoute(apiName: string, routerName: string, route: ReviewedRoute, mounted = false): void {
  const file = `apps/backend/src/api/${apiName}/routes/${routerName}.ts`;
  const operation = [...reviewedLmsOperations, membershipOperation, ...(testDetailOperation ? [testDetailOperation] : []), ...phase16Operations, ...phase17Operations, ...phase19Operations, ...phase20Operations, ...readServedPhase21Operations(), ...approvedExamOperations, ...approvedExamMediaOperations].find((entry) => entry.routeFiles.includes(file)
    && entry.method === route.method && entry.path === `/api${routePath(route.path)}`);
  assert.ok(operation, `Unreviewed LMS route: ${file} ${route.method} ${route.path}`);
  assert.equal(route.handler, operation.handler, `Handler drift: ${operation.row}`);
  const policies = route.config?.policies ?? [];
  const app = { name: "global::idambox-app-enabled", config: { application: "lms" } };
  if (operation.functionAPI) {
    // Strapi adds precisely this handler scope when registering a content route.
    assert.deepEqual(route.config?.auth, { strategies: ["idambox-keycloak"],
      ...(mounted ? { scope: [`api::${apiName}.${operation.handler}`] } : {}),
    });
    assert.deepEqual(policies, [app,
      { name: "global::idambox-function-api", config: { application: "lms", operation: `${operation.method}:${operation.path}` } },
      { name: "global::lms-record-scope", config: { operation: `${operation.method}:${operation.path}` } },
    ]);
  } else {
    const exam = [...approvedExamOperations, ...approvedExamMediaOperations].some(row => row.row === operation.row);
    assert.ok(exam || ["44", "45", "46", "family-enrolment"].includes(operation.row), "Only reviewed public rows bypass bearer admission");
    assert.equal(route.config?.auth, false);
    assert.deepEqual(policies, exam ? [app, "global::lms-exam-token"] : [app]);
  }
}

export function assertReviewedLmsApis(apis: Record<string, Api>): void {
  const seen = new Set<string>();
  for (const [name, api] of Object.entries(apis)) {
    for (const [routerName, router] of Object.entries(api.routes ?? {})) {
      const routes = Array.isArray(router) ? router : router.routes ?? [];
      if (name.startsWith("lms-")) {
        if (!Array.isArray(router)) assert.equal(router.type, "content-api");
        for (const route of routes) {
          assertReviewedLmsRoute(name, routerName, route, true);
          const key = `${route.method}:${route.path}`;
          assert.equal(seen.has(key), false, `Duplicate LMS route: ${key}`);
          seen.add(key);
        }
      } else {
        for (const route of routes) {
          assert.doesNotMatch(String(route.handler), /(?:api::)?lms-/);
          assert.equal(route.path.startsWith("/v1/lms/"), false, "LMS routes must use their reviewed API owner");
        }
      }
    }
  }
}

/**
 * Strapi emits document events after commit and loads each entry's relations to do so; that lookup is not part of the
 * response. Wait, bounded, until the pool has no connection in use or awaited, or a late lookup fails on the closed pool.
 */
async function settleDatabase(strapi: Core.Strapi): Promise<void> {
  type Pool = { numUsed: () => number; numPendingAcquires: () => number; numPendingCreates: () => number };
  const pool = (strapi.db.connection.client as unknown as { pool?: Pool }).pool;
  if (!pool) return;
  const deadline = Date.now() + 10_000;
  for (let quiet = 0; quiet < 4 && Date.now() < deadline;) {
    await new Promise(resolve => setTimeout(resolve, 25));
    quiet = pool.numUsed() + pool.numPendingAcquires() + pool.numPendingCreates() === 0 ? quiet + 1 : 0;
  }
}

// The host fetch as loaded, before any boot or fixture replaces it: test HTTP requests to the local server always use it,
// even when an earlier test in the same process restored a wrapped or blocked fetch out of order.
const hostFetch = globalThis.fetch;

/** Serial disposable HTTP boots. Only token key transport is replaced; admission and policies are production code. */
export async function bootLmsEndpointRuntime(label: string, environment: Record<string, string> = {},
  options: { dialect?: "sqlite" | "postgres"; port?: number; jobWorker?: boolean } = {}) {
  const saved = { ...process.env };
  const savedFetch = globalThis.fetch;
  const restore = () => {
    for (const name of Object.keys(process.env)) if (!(name in saved)) delete process.env[name];
    Object.assign(process.env, saved);
    globalThis.fetch = savedFetch;
  };
  const database = await createDisposableDatabase(backendDir, label, options.dialect === "sqlite" ? {} : process.env);
  if (options.dialect && database.dialect !== options.dialect) {
    await database.cleanup();
    throw new Error("Requested LMS database is not configured");
  }
  let instance: Core.Strapi | undefined;
  try {
    Object.assign(process.env, {
      ENV_PATH: path.join(backendDir, ".tmp/lms-endpoint-no-env"), NODE_ENV: "test", CSRM_ENVIRONMENT: "development",
      APP_KEYS: `${label}-1,${label}-2`, ADMIN_JWT_SECRET: `${label}-admin`, API_TOKEN_SALT: `${label}-api`,
      TRANSFER_TOKEN_SALT: `${label}-transfer`, ENCRYPTION_KEY: `${label}-encryption`, JWT_SECRET: `${label}-jwt`,
      DATABASE_URL: "", ...database.environment,
      IDAMBOX_APP_LMS_ENABLED: "true", IDAMBOX_APP_CSRM_ENABLED: "true",
      IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_LMS: "true", IDAMBOX_SEED_IAM: "false",
      STRAPI_TELEMETRY_DISABLED: "true", STRAPI_DISABLE_UPDATE_NOTIFICATION: "true", STRAPI_ADMIN_AUTO_OPEN: "false",
      ...environment, CSRM_DEV_IDENTITY: "false", IDAMBOX_KEYCLOAK_PROVISIONING: "false", IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "false",
    });
    globalThis.fetch = async () => { throw new Error("LMS_TEST_NETWORK_FORBIDDEN"); };
    const issuer = "https://identity.example.test/realms/idambox";
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const verify = createApplicationAccessTokenVerifier({ issuer, clientId: "lms-client", clientIds: ["csrm-client", "lms-client"],
      clientApplications: { "csrm-client": "csrm", "lms-client": "lms" }, requestTimeoutMs: 1000 },
    createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: "test", alg: "RS256" }] }));
    const pkg = require("@strapi/strapi") as {
      compileStrapi: (options: { appDir: string }) => Promise<{ appDir: string; distDir: string }>;
      createStrapi: (options: { appDir: string; distDir: string }) => Core.Strapi;
    };
    const compiled = await pkg.compileStrapi({ appDir: backendDir });
    instance = pkg.createStrapi(compiled);
    const strapi = instance;
    const auth = strapi.get("auth");
    const register = auth.register.bind(auth);
    auth.register = (type: string, strategy: ReturnType<typeof import("../../src/platform/keycloak-auth-strategy").createKeycloakAuthStrategy>) => {
      if (type === "content-api" && strategy.name === "idambox-keycloak") {
        const { createKeycloakAuthStrategy } = require(path.join(compiled.distDir, "src/platform/keycloak-auth-strategy.js")) as typeof import("../../src/platform/keycloak-auth-strategy");
        strategy = createKeycloakAuthStrategy(strapi, verify);
      }
      return register(type, strategy);
    };
    // Suppress scheduled telemetry; no test boot sends provider traffic.
    strapi.cron.add = () => strapi.cron;
    await strapi.load();
    strapi.cron.destroy();
    cancelScheduledJobs();
    // Tests drive the job runner themselves unless they opt in to the boot-started worker.
    if (!options.jobWorker) await stopBackgroundJobWorker(strapi);
    await new Promise<void>((resolve, reject) => {
      strapi.server.httpServer.once("error", reject);
      strapi.server.httpServer.once("listening", resolve);
      strapi.server.listen(options.port ?? 0, "127.0.0.1");
    });
    const address = strapi.server.httpServer.address();
    assert.ok(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}`;
    let closed = false;
    return {
      strapi, baseUrl, dialect: database.dialect,
      token: (subject: string, application: "csrm" | "lms" = "lms", claims: Record<string, unknown> = {}) => new SignJWT({
        iss: issuer, aud: ["csrm-client", "lms-client"], azp: `${application}-client`, sub: subject, typ: "Bearer",
        // Matrix fixtures mint tokens once; the PostgreSQL matrix runs longer than five minutes, so a short lifetime
        // expired every later actor token and the identity gate refused them. Expiry refusals pass their own exp.
        exp: Math.floor(Date.now() / 1000) + 3600, ...claims,
      }).setProtectedHeader({ alg: "RS256", kid: "test" }).sign(privateKey),
      /**
       * The fixed D-27 Keycloak subject of a seeded person. The development seed writes it only while the development
       * identity bridge is on, and this runtime keeps that bridge off, so the subject is linked here in the disposable
       * database instead. Bearer admission then resolves the person through externalSubject exactly as in production.
       */
      subjectFor: async (email: keyof typeof DEVELOPMENT_FIXTURE_SUBJECTS): Promise<string> => {
        const subject = DEVELOPMENT_FIXTURE_SUBJECTS[email];
        const people = await strapi.db.query("api::idambox-user.idambox-user").findMany({ where: { email } }) as { id: number; externalSubject?: string | null }[];
        assert.equal(people.length, 1, `seeded person ${email}`);
        if (people[0].externalSubject !== subject) {
          assert.equal(people[0].externalSubject ?? null, null, `unexpected subject for ${email}`);
          await strapi.db.query("api::idambox-user.idambox-user").update({ where: { id: people[0].id }, data: { externalSubject: subject } });
        }
        return subject;
      },
      request: (requestPath: string, init: RequestInit = {}) => {
        assert.ok(requestPath.startsWith("/") && !requestPath.startsWith("//"));
        return hostFetch(`${baseUrl}${requestPath}`, { ...init, redirect: "manual" });
      },
      close: async () => {
        if (closed) return;
        closed = true;
        try { await settleDatabase(strapi); await strapi.destroy(); }
        finally {
          try { cancelScheduledJobs(); await database.cleanup(); }
          finally { restore(); }
        }
      },
    };
  } catch (error) {
    try { await instance?.destroy(); }
    finally {
      try { cancelScheduledJobs(); await database.cleanup(); }
      finally { restore(); }
    }
    throw error;
  }
}

// Shared proof fixtures: each mutable operation gets its own record; all rows share one application boot.
type ExistingLmsMatrixActor = "student1" | "student2" | "tutor" | "unlinkedTutor" | "dualCsrm" | "dualLmsUnlinked"
  | "dualLmsLinked" | "anonymous" | "noLms" | "inactive" | "invalidSignature" | "expired" | "appDisabled"
  | "seedDisabled" | "adminNoSession" | "adminNoPermission" | "adminPermitted";
export type AdminMatrixActor = "administratorOne" | "administratorTwo" | "parentOnly" | "copiedAdmin" | "sourcePrincipal" | "administratorCsrm";
export type LmsMatrixActor = ExistingLmsMatrixActor | AdminMatrixActor;
export type LmsMatrixRow = {
  row: string; method: string; path: string; security: "bearer+grant" | "public" | "admin";
  functionAPI: string | null; scope: Record<string, string | null>; projection: string;
  actors: Record<ExistingLmsMatrixActor, number | null> & Partial<Record<AdminMatrixActor, number | null>>;
};
type WireSchema = {
  $ref?: string; type?: string | string[]; properties?: Record<string, WireSchema>; additionalProperties?: boolean;
  required?: string[]; items?: WireSchema; enum?: unknown[]; const?: unknown; nullable?: boolean;
  anyOf?: WireSchema[]; oneOf?: WireSchema[]; allOf?: WireSchema[]; pattern?: string; format?: string;
  minimum?: number; maximum?: number; minLength?: number; maxLength?: number; maxItems?: number; uniqueItems?: boolean;
};
type LedgerOperation = Operation & {
  role: string[]; scope: Record<string, string | null>; projection: string; specPath: string | null;
  request: { schema: WireSchema } | null; response: { name?: string }; errors: number[];
};
export const lmsLedger = [...reviewedLmsOperations.filter(operation => operation.row !== "47").map(operation => phase17MatrixRows.has(operation.row)
  ? { ...operation, role: phase17MatrixRows.get(operation.row)!.role, scope: phase17MatrixRows.get(operation.row)!.scope } : operation),
...(testDetailOperation ? [testDetailOperation] : []), ...phase16Operations, ...phase17Operations, ...phase19Operations, ...phase20Operations, ...readServedPhase21Operations()] as LedgerOperation[];
const openApi = JSON.parse(fs.readFileSync(path.join(repositoryDir, "docs/references/specification.json"), "utf8")) as {
  paths: Record<string, Record<string, { responses: Record<string, { content?: Record<string, { schema: WireSchema }> }> }>>;
  components: { schemas: Record<string, WireSchema> };
};

export function assertLmsMatrixLedger(rows: LmsMatrixRow[]): void {
  assert.equal(new Set(rows.map(row => row.row)).size, rows.length, "duplicate matrix row");
  assert.deepEqual(rows.map(({ row, method, path: route, security, functionAPI, scope, projection }) =>
    ({ row, method, path: route, security, functionAPI, scope, projection })), lmsLedger.map(operation => ({
    row: operation.row, method: operation.method, path: operation.path,
    security: operation.row === "47" ? "admin" : operation.functionAPI ? "bearer+grant" : "public",
    functionAPI: operation.functionAPI, scope: operation.scope, projection: operation.projection,
  })), "matrix must equal the entire approved ledger in order");
}

/** Validate against the independent OpenAPI response, recursively closing objects with declared properties. */
export function assertLmsWireSchema(schema: WireSchema, value: unknown, location = "response"): void {
  if (schema.$ref) {
    const name = schema.$ref.replace("#/components/schemas/", "");
    assert.ok(openApi.components.schemas[name], `unknown response reference ${schema.$ref}`);
    return assertLmsWireSchema(openApi.components.schemas[name], value, location);
  }
  if (value === null && schema.nullable) return;
  for (const branch of schema.allOf ?? []) assertLmsWireSchema(branch, value, location);
  const choices = schema.oneOf ?? schema.anyOf;
  if (choices) {
    const matches = choices.filter(branch => { try { assertLmsWireSchema(branch, value, location); return true; } catch { return false; } });
    assert.ok(matches.length > 0 && (!schema.oneOf || matches.length === 1), `${location}: response union`);
  }
  if (Object.prototype.hasOwnProperty.call(schema, "const")) assert.deepEqual(value, schema.const, location);
  if (schema.enum) assert.ok(schema.enum.includes(value), `${location}: enum`);
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  if (types.length) assert.ok(types.some(type => type === "null" ? value === null
    : type === "array" ? Array.isArray(value) : type === "object" ? value !== null && typeof value === "object" && !Array.isArray(value)
      : type === "integer" ? Number.isSafeInteger(value) : type === "number" ? typeof value === "number" && Number.isFinite(value)
        : typeof value === type), `${location}: ${types.join("|")}`);
  if (typeof value === "number") {
    if (schema.minimum !== undefined) assert.ok(value >= schema.minimum, location);
    if (schema.maximum !== undefined) assert.ok(value <= schema.maximum, location);
  }
  if (typeof value === "string") {
    if (schema.pattern) assert.match(value, new RegExp(schema.pattern), location);
    if (schema.minLength !== undefined) assert.ok(value.length >= schema.minLength, location);
    if (schema.maxLength !== undefined) assert.ok(value.length <= schema.maxLength, location);
    if (schema.format === "date-time") assert.ok(Number.isFinite(Date.parse(value)) && /^\d{4}-\d\d-\d\dT/.test(value), location);
    if (schema.format === "date") assert.equal(new Date(value).toISOString().slice(0, 10), value, location);
  }
  if (Array.isArray(value)) {
    if (schema.maxItems !== undefined) assert.ok(value.length <= schema.maxItems, location);
    if (schema.uniqueItems) assert.equal(new Set(value.map(item => JSON.stringify(item))).size, value.length, location);
    value.forEach((item, index) => { if (schema.items) assertLmsWireSchema(schema.items, item, `${location}[${index}]`); });
  } else if (value !== null && typeof value === "object") {
    const object = value as Record<string, unknown>;
    for (const key of schema.required ?? []) assert.ok(Object.prototype.hasOwnProperty.call(object, key), `${location}.${key}: required`);
    if (schema.properties || schema.additionalProperties === false) {
      for (const [key, item] of Object.entries(object)) {
        assert.ok(schema.properties && Object.prototype.hasOwnProperty.call(schema.properties, key), `${location}.${key}: extra key`);
        assertLmsWireSchema(schema.properties[key], item, `${location}.${key}`);
      }
    }
  }
}

export async function assertLmsResponse(operation: LedgerOperation, response: Response, expected: number, bytes?: Buffer): Promise<unknown> {
  if (operation.row.startsWith("admin-export-") && expected === 200) {
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.match(response.headers.get("content-disposition") ?? "", /^attachment; filename="lms-(roster|gradebook|results)-[0-9a-f-]{36}\.(csv|xlsx)"$/);
    const bytes = Buffer.from(await response.arrayBuffer());
    const mime = response.headers.get("content-type");
    assert.ok(["text/csv; charset=utf-8", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"].includes(mime ?? ""));
    if (mime?.startsWith("text/csv")) assert.deepEqual([...bytes.subarray(0, 3)], [239, 187, 191]);
    else assert.equal(bytes.subarray(0, 2).toString(), "PK");
    return bytes;
  }
  const body = await response.text();
  assert.equal(response.status, expected, `${operation.row}: ${body}`);
  if (operation.row === "10" && expected === 200) {
    assert.ok(bytes);
    assert.deepEqual(Buffer.from(body), bytes);
    assert.equal(response.headers.get("content-type"), "application/pdf");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(response.headers.get("content-disposition") ?? "", /^attachment;/);
    return body;
  }
  const value: unknown = JSON.parse(body);
  const pathItem = operation.specPath ? openApi.paths[operation.specPath]?.[operation.method.toLowerCase()] : undefined;
  // Admin intentionally has no content-API OpenAPI path; its named response is in the shared contract.
  const schema = expected === 503 ? openApi.components.schemas.LmsError
    : operation.row === "47" ? openApi.components.schemas[operation.response.name!]
      : pathItem?.responses[String(expected)]?.content?.["application/json"]?.schema;
  assert.ok(schema, `${operation.row}: missing OpenAPI response schema`);
  assertLmsWireSchema(schema, value, `row ${operation.row}`);
  return value;
}

type EndpointRuntime = Awaited<ReturnType<typeof bootLmsEndpointRuntime>>;
type FixtureRow = { id: number; documentId: string; [key: string]: unknown };
type FixtureDocuments = { create(input: { data: Record<string, unknown> }): Promise<FixtureRow>;
  update(input: { documentId: string; data: Record<string, unknown> }): Promise<FixtureRow> };
export type LmsMatrixRequest = { path: string; init: RequestInit };

/** Every api:: table, including identity, grants, audit and jobs; only the abuse bucket is exempt. */
export async function lmsSideEffectCounts(runtime: EndpointRuntime) {
  const counts: Record<string, number> = {};
  for (const uid of Object.keys(runtime.strapi.contentTypes).filter(uid => uid.startsWith("api::")
    && uid !== "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket").sort()) {
    counts[uid] = await runtime.strapi.db.query(uid as never).count({});
  }
  counts["plugin::upload.file"] = await runtime.strapi.db.query("plugin::upload.file").count({});
  return counts;
}

export async function assertLmsRefusal(runtime: EndpointRuntime, request: LmsMatrixRequest, expected: number,
  effects: { calls: string[]; privateValues: string[] }, label: string): Promise<void> {
  const before = await lmsSideEffectCounts(runtime), calls = [...effects.calls];
  const response = await runtime.request(request.path, request.init);
  const body = await response.text();
  if (request.path.startsWith("/api/v1/lms/admin/")) assert.match(response.headers.get("cache-control") ?? "", /no-store/, `${label}: refusal must not cache`);
  // Collect evidence before asserting status, so a wrong refusal still checks side effects and leakage.
  assert.deepEqual(await lmsSideEffectCounts(runtime), before, `${label}: refusal changed rows`);
  assert.deepEqual(effects.calls, calls, `${label}: refusal reached a provider`);
  for (const secret of effects.privateValues) assert.equal(body.includes(secret), false, `${label}: private bytes ${secret}`);
  assert.equal(response.status, expected, `${label}: ${body}`);
  // The admin router answers an unknown path with its own plain 404; LMS error envelopes cover content-API routes only.
  if (expected !== 405 && !(request.path.startsWith("/admin/") && expected === 404)) {
    const value = JSON.parse(body) as { data?: unknown; error?: unknown };
    assert.equal(value.data ?? null, null, label);
    assert.ok(value.error, `${label}: missing error envelope`);
    assertLmsWireSchema(openApi.components.schemas.LmsError, value, `${label}: error`);
  }
}

/** A private storage directory of the test's own: the matrix fixture stores a real file whatever the caller's environment holds. */
export function privateStorageEnvironment(t: import("node:test").TestContext): Record<string, string> {
  const parent = path.join(backendDir, ".tmp");
  fs.mkdirSync(parent, { recursive: true });
  const directory = fs.mkdtempSync(path.join(parent, "lms-fixture-storage-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return { IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: directory };
}

/** A fixture that fails closes its runtime: callers have no handle to close yet, and a live one keeps the file running forever. */
export async function createLmsMatrixFixtures(runtime: EndpointRuntime, t: import("node:test").TestContext) {
  try { return await buildLmsMatrixFixtures(runtime, t); } catch (error) { await runtime.close(); throw error; }
}

async function buildLmsMatrixFixtures(runtime: EndpointRuntime, t: import("node:test").TestContext) {
  const { strapi } = runtime;
  const USER = "api::idambox-user.idambox-user", CLASS = "api::lms-class.lms-class";
  const MODULE = "api::lms-module.lms-module", HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
  const SUBMISSION = "api::lms-writing-submission.lms-writing-submission", TEST = "api::lms-online-test.lms-online-test";
  const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt", QUESTION = "api::lms-online-test-question.lms-online-test-question";
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as FixtureDocuments;
  const create = (uid: string, data: Record<string, unknown>) => docs(uid).create({ data });
  const find = async (uid: string, where: Record<string, unknown>, populate?: unknown) => {
    const row = await strapi.db.query(uid as never).findOne({ where, ...(populate ? { populate } : {}) }) as FixtureRow | null;
    assert.ok(row, `${uid} fixture`); return row;
  };
  const calls: string[] = [];
  const fetchBefore = globalThis.fetch;
  globalThis.fetch = async (...args) => { calls.push(`fetch:${String(args[0])}`); return fetchBefore(...args); };
  const one = await find(USER, { email: "lms.student.one@idambox.com" });
  const two = await find(USER, { email: "lms.student.two@idambox.com" });
  const tutor = await find(USER, { email: "lms.tutor@idambox.com" });
  const dual = await find(USER, { email: "lms.tutor.analyst@idambox.com" });
  const classA = await find(CLASS, { className: "LMS Development Class A" }, { subjectLevel: { populate: { subject: true } } });
  const pair = classA.subjectLevel as FixtureRow;
  const subject = (pair.subject as FixtureRow).documentId;
  const module = await create(MODULE, { title: "Matrix module", moduleType: "LESSON", orderIndex: 101, lmsClass: classA.documentId });
  const criterion = await create("api::lms-criterion.lms-criterion", { name: "Matrix ideas", tiers: [{ points: 3, description: "Developed" }] });
  const homework = await create(HOMEWORK, { title: "Matrix writing", promptText: "Write a story", module: module.documentId, criteria: [criterion.documentId] });
  for (const person of [one, two, tutor, dual]) {
    const profile = await strapi.db.query("api::lms-learner-profile.lms-learner-profile").findOne({ where: { idamboxUser: { documentId: person.documentId } } });
    if (!profile) await create("api::lms-learner-profile.lms-learner-profile", { idamboxUser: person.documentId, contactPhone: "matrix-private-phone" });
  }
  const inactive = await create(USER, { username: "matrix-inactive", email: "matrix-inactive@example.test", displayName: "Inactive",
    accountStatus: "inactive", externalSubject: "matrix-inactive", protected: false });
  assert.ok(inactive.documentId);
  const studentSubject = await runtime.subjectFor("lms.student.one@idambox.com");
  const dualSubject = await runtime.subjectFor("lms.tutor.analyst@idambox.com");
  const studentToken = await runtime.token(studentSubject);
  const parts = studentToken.split(".");
  parts[2] = (parts[2][0] === "a" ? "b" : "a") + parts[2].slice(1);
  const tokens: Partial<Record<LmsMatrixActor, string>> = {
    student1: studentToken, student2: await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com")),
    tutor: await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com")),
    dualCsrm: await runtime.token(dualSubject, "csrm"), dualLmsUnlinked: await runtime.token(dualSubject),
    dualLmsLinked: await runtime.token(dualSubject), unlinkedTutor: await runtime.token(dualSubject),
    noLms: await runtime.token(await runtime.subjectFor("jane.doe@idambox.com")),
    inactive: await runtime.token("matrix-inactive"), invalidSignature: parts.join("."),
    expired: await runtime.token(studentSubject, "lms", { exp: 1 }),
  };
  const adminActors = await createAdminMatrixActors(runtime, { classId: classA.documentId, childId: one.documentId });
  Object.assign(tokens, adminActors.tokens);
  const action = "admin::lms.enrolment.approve";
  for (const permitted of [false, true]) {
    const name = permitted ? "matrix-approver" : "matrix-observer";
    const role = await strapi.db.query("admin::role").create({ data: { name, code: name } });
    if (permitted) await strapi.db.query("admin::permission").create({ data: { action, role: role.id, conditions: [], properties: {}, actionParameters: {} } });
    const admin = await strapi.db.query("admin::user").create({ data: { firstname: "Matrix", lastname: "Operator", email: `${name}@example.test`, isActive: true, roles: [role.id] } });
    const session = await strapi.sessionManager("admin").generateRefreshToken(String(admin.id), `${name}-device`, { type: "session" });
    const access = await strapi.sessionManager("admin").generateAccessToken(session.token);
    assert.ok("token" in access);
    tokens[permitted ? "adminPermitted" : "adminNoPermission"] = access.token;
    if (permitted) tokens.adminNoSession = await new SignJWT({ id: admin.id }).setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("5m").sign(new TextEncoder().encode(process.env.ADMIN_JWT_SECRET!));
  }
  const campus = await create("api::lms-campus.lms-campus", { name: "Matrix campus", code: "MATRIX" });
  const adminPeriod = (await find(CLASS, { documentId: classA.documentId }, ["academicPeriod"])).academicPeriod as FixtureRow;
  const adminReadClass = await create(CLASS, { className: "Matrix operational class", campus: campus.documentId,
    subjectLevel: pair.documentId, academicPeriod: adminPeriod.documentId });
  await seedMemberships(strapi, () => docs(CLASS).update({ documentId: adminReadClass.documentId, data: { students: [one.documentId] } }));
  const lead = await create("api::lms-enrolment.lms-enrolment", { firstName: "Matrix", lastName: "Learner",
    contactEmail: "matrix-approval@example.test", enrolmentStatus: "PENDING", campus: campus.documentId });
  const secondCampus = await create("api::lms-campus.lms-campus", { name: "Matrix second campus", code: "MATRIX2" });
  const secondLead = await create("api::lms-enrolment.lms-enrolment", { firstName: "Matrix second", lastName: "Learner",
    contactEmail: "matrix-secret-contact@example.test", contactPhone: "matrix-secret-phone", enrolmentStatus: "PENDING", campus: secondCampus.documentId });
  const bytes = Buffer.from("%PDF-1.7\nMatrix private class material\n");
  // Private storage is real local storage under the repository, supplied through the existing production port.
  const storagePort = require(path.join(strapi.dirs.dist.root, "src/platform/files/storage-port.js")) as typeof import("../../src/platform/files/storage-port");
  const { createLocalPrivateObjectTransport, createPrivateFileStorage } = storagePort;
  const storage = createPrivateFileStorage({ expectedApplication: "lms", kind: "local", extensions: new Set([".pdf"]),
    files: () => strapi.db.query("plugin::upload.file"), providerName: () => "local",
    transport: () => createLocalPrivateObjectTransport(process.env.IDAMBOX_PRIVATE_LOCAL_DIR!, { expectedApplication: "lms", kind: "local" }, 10485760) });
  const stored = await storage.put(bytes, { ext: ".pdf", mime: "application/pdf" });
  const file = await find("plugin::upload.file", { id: stored.fileId });
  const material = await create("api::lms-material.lms-material", { title: "Matrix notes", module: module.documentId, pdf: file.id });
  const originalStorage = storagePort.createPrivateFileStorage;
  t.mock.method(storagePort, "createPrivateFileStorage", (options: Parameters<typeof originalStorage>[0]) => {
    calls.push("storage:construct"); const real = originalStorage(options);
    return { ...real, read: async (id: number) => { calls.push("storage:read"); return real.read(id); } };
  });
  const videoPort = require(path.join(strapi.dirs.dist.root, "src/lms/media/video-provider.js")) as typeof import("../../src/lms/media/video-provider");
  const playbackUrl = "https://vod.vimeocdn.com/matrix-private.mp4";
  t.mock.method(videoPort, "createVideoProvider", () => { calls.push("video:construct"); return { resolve: async () => {
    calls.push("video:resolve"); return { playbackUrl, videoDuration: 120 };
  } }; });
  for (const name of ["upload", "uploadStream", "delete", "getSignedUrl"]) {
    const provider = strapi.plugin("upload").provider as Record<string, (...args: unknown[]) => Promise<unknown>>;
    if (typeof provider[name] === "function") t.mock.method(provider, name, async () => { calls.push(`upload:${name}`); throw new Error("Unexpected upload provider call"); });
  }
  const recording = await create("api::lms-class-recording.lms-class-recording", { title: "Matrix recording", module: module.documentId,
    uploadStatus: "READY", videoProviderId: "12345", videoEmbedUrl: "https://private.example.test/matrix-embed" });
  const video = await create("api::lms-homework-video.lms-homework-video", { title: "Matrix walkthrough", module: module.documentId,
    uploadStatus: "READY", videoProviderId: "12345", videoEmbedUrl: "https://private.example.test/matrix-embed" });
  const announcement = await create("api::lms-announcement.lms-announcement", { title: "Matrix notice", body: "Class notice", targetAudience: "ALL", classes: [classA.documentId] });
  const makeTest = async () => {
    const test = await create(TEST, { title: "Matrix test", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId });
    const question = await create(QUESTION, { onlineTest: test.documentId, body: "Matrix question", order: 1, points: 1, answerMode: "SINGLE",
      options: [{ text: "right", isCorrect: true }, { text: "wrong", isCorrect: false }], explanation: "matrix-private-answer" });
    return { test, question };
  };
  const stable = await makeTest();
  const submitted = await create(ATTEMPT, { student: one.documentId, onlineTest: stable.test.documentId, attemptSource: "ONLINE",
    attemptStatus: "SUBMITTED", startedAt: new Date().toISOString(), submittedAt: new Date().toISOString(), score: 0 });
  const mistake = await create("api::lms-online-test-answer.lms-online-test-answer", { attempt: submitted.documentId, question: stable.question.documentId,
    selectedOptionIndices: [1], selectedOptionTexts: ["wrong"], isCorrect: false, pointsAwarded: 0 });
  const set = await create("api::lms-question-set.lms-question-set", { owner: one.documentId, subjectLevel: pair.documentId, name: "Matrix mistakes" });
  // A mistake item keeps its source answer; without it the item is bank content, practice only after its test closes (Phase 16 item 2).
  const item = await create("api::lms-question-set-item.lms-question-set-item", { questionSet: set.documentId, question: stable.question.documentId, sourceAnswer: mistake.documentId });
  const approval = require(path.join(strapi.dirs.dist.root, "src/lms/enrolment/approve.js")) as typeof import("../../src/lms/enrolment/approve");
  const restoreProvisioner = approval.setEnrolmentProvisionerForTests(strapi, async (host, lead) => host.documents(USER as never).create({ data: {
    username: lead.contactEmail, email: lead.contactEmail, displayName: `${lead.firstName} ${lead.lastName}`, accountStatus: "active", protected: false, grantsGeneration: 0,
  } } as never) as unknown as { documentId: string });
  let sequence = 0;
  const privateValues = [bytes.toString(), "Matrix private class material", "Matrix private Student writing", playbackUrl, "https://private.example.test/matrix-embed", "matrix-private-answer", "matrix-private-phone", "matrix-secret-contact@example.test", "matrix-secret-phone"];
  return {
    calls, privateValues, bytes, tokens, classA, dual, adminActors,
    one, two, tutor, module, homework, criterion, pair, stable, submitted, set, item, lead, campus, secondLead, secondCampus, makeTest, adminReadClass,
    linkDual: (linked: boolean) => seedMemberships(strapi, () => docs(CLASS).update({ documentId: classA.documentId,
      data: { tutors: { [linked ? "connect" : "disconnect"]: [dual.documentId] } } })),
    prepare: async (operation: LedgerOperation, actor: LmsMatrixActor): Promise<LmsMatrixRequest> => {
      const row = operation.row;
      const ids: Record<string, string> = { classId: classA.documentId, moduleId: module.documentId, homeworkId: homework.documentId,
        announcementId: announcement.documentId, materialId: material.documentId, fileId: file.documentId,
        recordingId: recording.documentId, videoId: video.documentId, testId: stable.test.documentId, subjectId: subject,
        attemptId: submitted.documentId, enrolmentId: lead.documentId, studentId: one.documentId, personId: one.documentId };
      if (["admin-get-class", "admin-get-roster"].includes(row)) ids.classId = adminReadClass.documentId;
      let data: Record<string, unknown> = {};
      if (["15", "16", "18", "31", "32", "33", "34", "35"].includes(row)) {
        const draft = row === "15" || row === "16";
        const submission = await create(SUBMISSION, { student: one.documentId, writingHomework: homework.documentId,
          submissionText: "Matrix private Student writing", submissionStatus: draft ? "DRAFT" : "SUBMITTED", published: false,
          ...(!draft ? { submittedAt: new Date().toISOString() } : {}),
          ...(row === "35" ? { tutorFeedback: "Reviewed", tutorRubric: JSON.stringify([{ criterionId: criterion.documentId, points: 3 }]), finalScore: 3,
            markedAt: new Date().toISOString() } : {}) });
        ids.submissionId = submission.documentId;
        if (["31", "34", "35"].includes(row)) data.expectedUpdatedAt = new Date(String(submission.updatedAt)).toISOString();
        if (row === "31") Object.assign(data, { tutorFeedback: "Matrix reviewed feedback", tutorCorrection: "Matrix reviewed correction",
          tutorRubric: [{ criterionId: criterion.documentId, points: 3 }], finalScore: 3 });
      }
      if (row === "admin-generate-sessions") {
        const period = await create("api::lms-academic-period.lms-academic-period", { year: 2097, periodType: "TERM", sequence: ++sequence,
          startDate: "2097-03-01T00:00:00.000Z", endDate: "2097-03-08T00:00:00.000Z" });
        const target = await create(CLASS, { className: `Matrix generation ${sequence}`, campus: campus.documentId, academicPeriod: period.documentId, subjectLevel: pair.documentId });
        ids.classId = target.documentId;
        data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(String(target.updatedAt)).toISOString(),
          weekday: 6, startTime: "09:00", durationMinutes: 60, campusId: campus.documentId, reason: "Matrix reviewed generation" };
      }
      if (["admin-cancel-session", "admin-move-session", "admin-book-make-up"].includes(row)) {
        const start = require("../../src/lms/timetable/centre-time").centreInstant("2099-06-01", 9).getTime() + ++sequence * 3600000;
        const target = await create("api::lms-session.lms-session", { lmsClass: adminReadClass.documentId, campus: campus.documentId,
          startsAt: new Date(start).toISOString(), endsAt: new Date(start + 3600000).toISOString() });
        ids.sessionId = target.documentId;
        data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(String(target.updatedAt)).toISOString(),
          changeNote: "Family-visible change", reason: "Matrix reviewed session change",
          ...(row === "admin-cancel-session" ? {} : { startsAt: new Date(start + 1800000).toISOString(), endsAt: new Date(start + 5400000).toISOString() }) };
      }
      if (["admin-get-session-roll", "admin-correct-session-roll"].includes(row)) {
        const start = require("../../src/lms/timetable/centre-time").centreInstant("2020-06-01", 9).getTime() + ++sequence * 3600000;
        const target = await create("api::lms-session.lms-session", { lmsClass: adminReadClass.documentId, campus: campus.documentId,
          startsAt: new Date(start).toISOString(), endsAt: new Date(start + 3600000).toISOString() });
        ids.sessionId = target.documentId;
        data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: null, entries: [{ studentId: one.documentId, status: "PRESENT" }], reason: "Matrix reviewed roll" };
      }
      if (row === "admin-create-class") data = { requestId: require("node:crypto").randomUUID(), className: `Matrix operational create ${require("node:crypto").randomUUID().slice(0, 8)}`, campusId: campus.documentId,
        academicPeriodId: adminPeriod.documentId, subjectLevelId: pair.documentId };
      if (["admin-update-class", "admin-set-class-tutors"].includes(row)) {
        const target = await create(CLASS, { className: `Matrix operational edit ${++sequence}`, campus: campus.documentId, academicPeriod: adminPeriod.documentId, subjectLevel: pair.documentId });
        ids.classId = target.documentId;
        data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(String(target.updatedAt)).toISOString(), ...(row === "admin-set-class-tutors" ? { tutorIds: [], reason: "Reviewed Tutor set" } : { description: "Reviewed operational edit" }) };
      }
      // lms-phase-17-amend-published-mark: a freshly published mark per request, amended with complete new values.
      if (row === "amend-writing-mark") {
        const submission = await create(SUBMISSION, { student: one.documentId, writingHomework: homework.documentId,
          submissionText: "Matrix private Student writing", submissionStatus: "SUBMITTED", published: false, submittedAt: new Date().toISOString(),
          tutorFeedback: "Reviewed", tutorRubric: JSON.stringify([{ criterionId: criterion.documentId, points: 3 }]), finalScore: 3, markedAt: new Date().toISOString() });
        const meta = strapi.db.metadata.get(SUBMISSION as never);
        const column = (name: string) => (meta.attributes[name] as unknown as { columnName: string }).columnName;
        const join = (meta.attributes.publishedBy as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }).joinTable;
        await strapi.db.getConnection(meta.tableName).where(column("documentId"), submission.documentId)
          .update({ [column("published")]: true, [column("releasedAt")]: new Date().toISOString(), [column("markVersion")]: 1 });
        const stored = await strapi.db.query(SUBMISSION as never).findOne({ where: { documentId: submission.documentId } }) as { id: number; updatedAt: unknown };
        const tutorRow = await strapi.db.query(USER as never).findOne({ where: { documentId: tutor.documentId } }) as { id: number };
        await strapi.db.getConnection(join.name).insert({ [join.joinColumn.name]: stored.id, [join.inverseJoinColumn.name]: tutorRow.id });
        ids.submissionId = submission.documentId;
        data = { expectedUpdatedAt: new Date(String(stored.updatedAt)).toISOString(), tutorFeedback: "Matrix amended feedback",
          tutorCorrection: "Matrix amended correction", tutorRubric: [{ criterionId: criterion.documentId, points: 3 }], finalScore: 3,
          amendmentNote: "Matrix amendment note" };
      }
      // lms-phase-19: a fresh open session in Class A per request, so each roll save starts from an empty roll.
      if (row === "session-roll" || row === "record-session-roll") {
        const start = Date.now() - 10 * 60 * 1000 + (++sequence) * 1000;
        const session = await create("api::lms-session.lms-session", { lmsClass: classA.documentId, campus: campus.documentId,
          startsAt: new Date(start).toISOString(), endsAt: new Date(start + 60 * 60 * 1000).toISOString() });
        ids.sessionId = session.documentId;
        if (row === "record-session-roll") data = { expectedUpdatedAt: null, entries: [{ studentId: one.documentId, status: "PRESENT" }] };
      }
      if (row === "14") data = { homeworkId: homework.documentId, submissionText: "Matrix draft" };
      if (row === "15") data = { submissionText: "Matrix revised draft" };
      if (row === "03") data = { contactPhone: "matrix-private-phone" };
      if (["20", "21", "22"].includes(row)) {
        const fresh = await makeTest(); ids.testId = fresh.test.documentId;
        if (row !== "20") {
          const attempt = await create(ATTEMPT, { student: one.documentId, onlineTest: ids.testId, attemptSource: "ONLINE", attemptStatus: "IN_PROGRESS", startedAt: new Date().toISOString() });
          ids.attemptId = attempt.documentId;
          data = { answers: [{ questionId: fresh.question.documentId, selectedOptionIndices: [1] }] };
        }
      }
      if (row === "26") data = { requestId: `matrix-${++sequence}`, questionSetId: set.documentId, itemId: item.documentId,
        questionId: stable.question.documentId, selectedOptionIndices: [1] };
      if (row === "43") data = { attemptId: submitted.documentId };
      if (row === "46") data = { firstName: "Matrix", lastName: "Public", contactEmail: "matrix-public@example.test", campus: campus.documentId };
      // lms-phase-20: no matrix actor holds the Parent Role, so every child read is refused before scope; the child is Student One.
      if (["child-sessions", "child-work", "child-results", "child-attendance", "child-progress", "child-consents", "record-child-consents"].includes(row)) ids.studentId = one.documentId;
      if (row === "record-child-consents") data = { AI_MARKING: { status: "GIVEN", expectedUpdatedAt: null } };
      if (row === "family-enrolment") data = { guardian: { firstName: "Matrix", lastName: "Family", email: `matrix-family-${++sequence}@example.test`, relationship: "PARENT" },
        campus: campus.documentId, privacyNoticeVersion: "2026-11-28",
        children: [{ firstName: "Matrix", lastName: `Child ${sequence}`, dateOfBirth: "2016-05-01", yearLevel: "Y4", consents: { AI_MARKING: false, MEDIA: false, COMMUNICATION: false } }] };
      if (row === "admin-record-family-contact") {
        const target = await create("api::lms-enrolment.lms-enrolment", { firstName: "Matrix", lastName: "Contact", contactEmail: `matrix-contact-${++sequence}@example.test`, campus: campus.documentId });
        const load = (name: string) => require(path.join(strapi.dirs.dist.root, `src/${name}.js`));
        const { auditActor } = await import("./lms-admin-admission");
        const admitted = await auditActor(strapi, adminActors.one.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") },
          "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reject", undefined, { enrolmentId: target.documentId });
        const stored = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
        await load("lms/enrolment/lifecycle").rejectAdminEnrolment(strapi, admitted, target.documentId, { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(stored.updatedAt).toISOString(), reason: "No suitable place is available." });
        const current = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
        ids.enrolmentId = target.documentId;
        data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(current.updatedAt).toISOString(), decisionEventId: current.pendingContacts[0].decisionEventId,
          channel: "PHONE", contactedAt: new Date().toISOString(), outcome: "Told the family the decision." };
      }
      if (row === "admin-resend-password-setup") {
        const user = await create(USER, { username: `matrix-password-${++sequence}`, email: `matrix-password-${sequence}@example.test`, displayName: "Matrix Password", accountStatus: "active", protected: false, externalSubject: `matrix-password-subject-${sequence}` });
        await create("api::lms-learner-profile.lms-learner-profile", { idamboxUser: user.documentId, enrolmentSource: "ENROL" });
        const target = await create("api::lms-enrolment.lms-enrolment", { firstName: "Matrix", lastName: "Password", contactEmail: `matrix-password-${sequence}@example.test` });
        const meta = strapi.db.metadata.get("api::lms-enrolment.lms-enrolment");
        await strapi.db.getConnection(meta.tableName).where({ id: target.id }).update({ [(meta.attributes.enrolmentStatus as { columnName: string }).columnName]: "APPROVED" });
        const join = (meta.attributes.provisionedUser as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } }).joinTable;
        await strapi.db.getConnection(join.name).insert({ [join.joinColumn.name]: target.id, [join.inverseJoinColumn.name]: user.id });
        ids.enrolmentId = target.documentId;
        const current = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
        data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(current.updatedAt).toISOString() };
      }
      if (row === "admin-reject-enrolment") {
        const target = await create("api::lms-enrolment.lms-enrolment", { firstName: "Matrix", lastName: "Applicant", contactEmail: `matrix-admin-reject-${++sequence}@example.test`, campus: campus.documentId });
        ids.enrolmentId = target.documentId;
        const stored = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
        data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(stored.updatedAt).toISOString(), reason: "No suitable place is available." };
      }
      if (["admin-revoke-placement", "admin-complete-placement", "admin-send-exam-link", "admin-assign-placement", "admin-place-enrolment", "admin-book-trial", "admin-complete-trial", "admin-withdraw-enrolment", "admin-reenrol-enrolment", "admin-transfer-enrolment"].includes(row)) {
        const target = await create("api::lms-enrolment.lms-enrolment", { firstName: "Matrix", lastName: "Placement", dateOfBirth: "1990-01-01", contactEmail: `matrix-place-${++sequence}@example.test`, campus: campus.documentId });
        const period = await create("api::lms-academic-period.lms-academic-period", { year: 2099, periodType: "TERM", sequence });
        const destination = await strapi.db.query("api::lms-class.lms-class").findOne({ where: { documentId: classA.documentId }, populate: ["subjectLevel"] });
        const cls = await create("api::lms-class.lms-class", { className: `Matrix placement ${sequence}`, campus: campus.documentId, academicPeriod: period.documentId, subjectLevel: destination.subjectLevel.documentId });
        const load = (name: string) => require(path.join(strapi.dirs.dist.root, `src/${name}.js`));
        const { auditActor } = await import("./lms-admin-admission");
        const admitted = await auditActor(strapi, adminActors.one.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") },
          "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve", undefined, { enrolmentId: target.documentId });
        const stored = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
        await load("lms/enrolment/lifecycle").approveAdminEnrolment(strapi, admitted, target.documentId, { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(stored.updatedAt).toISOString(), destination: "WAITLIST", academicPeriodId: period.documentId, subjectLevelId: destination.subjectLevel.documentId, reason: "Waitlist before matrix placement." });
        const current = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
        ids.enrolmentId = target.documentId;
        data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(current.updatedAt).toISOString(), classId: cls.documentId, reason: "Matrix explicit placement." };
        if (["admin-assign-placement", "admin-send-exam-link", "admin-revoke-placement", "admin-complete-placement"].includes(row)) {
          const test = await create("api::lms-online-test.lms-online-test", { title: "Matrix placement", testType: "ENTRANCE", deliveryMode: "ONLINE", subjectLevel: destination.subjectLevel.documentId });
          data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(current.updatedAt).toISOString(), testId: test.documentId, reason: "Matrix placement assignment." };
          if (["admin-send-exam-link", "admin-revoke-placement", "admin-complete-placement"].includes(row)) {
            const assigning = await auditActor(strapi, adminActors.one.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") }, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments", undefined, { enrolmentId: target.documentId });
            const result = await load("lms/admin/placement/service").assignAdminPlacement(strapi, assigning, target.documentId, data);
            ids.assignmentId = result.outcome.assignmentId;
            const assignment = await strapi.db.query("api::lms-online-test-assignment.lms-online-test-assignment").findOne({ where: { documentId: ids.assignmentId } });
            data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(assignment.updatedAt).toISOString() };
            if (row === "admin-revoke-placement") data = { ...data, reason: "Matrix explicit revocation." };
            if (["admin-revoke-placement", "admin-complete-placement"].includes(row)) {
              const attempt = await create("api::lms-online-test-attempt.lms-online-test-attempt", { student: (await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId }, populate: ["provisionedUser"] })).provisionedUser.documentId, onlineTest: test.documentId, attemptSource: "ONLINE", startedAt: new Date().toISOString() });
              privateValues.push(attempt.documentId);
              const meta = strapi.db.metadata.get("api::lms-online-test-attempt.lms-online-test-attempt");
              await strapi.db.connection(meta.tableName).where("id", attempt.id).update({
                [(meta.attributes.score as { columnName: string }).columnName]: 72.5,
                [(meta.attributes.attemptStatus as { columnName: string }).columnName]: "SUBMITTED",
                [(meta.attributes.submittedAt as { columnName: string }).columnName]: new Date().toISOString(),
              });
              if (row === "admin-complete-placement") {
                const lead = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
                data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(lead.updatedAt).toISOString(), assignmentId: assignment.documentId, reason: "Matrix explicit completion." };
              }
            }
          }
        }
        if (row === "admin-withdraw-enrolment") data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(current.updatedAt).toISOString(), reason: "Matrix withdrawal." };
        if (["admin-reenrol-enrolment", "admin-transfer-enrolment"].includes(row)) {
          const placing = await auditActor(strapi, adminActors.one.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") }, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place", undefined, { enrolmentId: target.documentId });
          await load("lms/enrolment/lifecycle").placeAdminEnrolment(strapi, placing, target.documentId, data);
          const placed = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
          const later = row === "admin-reenrol-enrolment" ? await create("api::lms-academic-period.lms-academic-period", { year: 2100, periodType: "TERM", sequence }) : period;
          const next = await create("api::lms-class.lms-class", { className: `Matrix successor ${sequence}`, campus: campus.documentId, academicPeriod: later.documentId, subjectLevel: destination.subjectLevel.documentId });
          data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(placed.updatedAt).toISOString(), targetClassId: next.documentId, reason: row === "admin-reenrol-enrolment" ? "Matrix later-term re-enrolment." : "Matrix same-term transfer." };
        }
        if (["admin-book-trial", "admin-complete-trial"].includes(row)) {
          const session = await create("api::lms-session.lms-session", { lmsClass: cls.documentId, campus: campus.documentId, startsAt: new Date(Date.now() + 3600_000).toISOString(), endsAt: new Date(Date.now() + 7200_000).toISOString() });
          data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(current.updatedAt).toISOString(), sessionId: session.documentId, reason: "Matrix supervised trial." };
          if (row === "admin-complete-trial") {
            const admittedTrial = await auditActor(strapi, adminActors.one.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") }, "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial", undefined, { enrolmentId: target.documentId });
            await load("lms/enrolment/trials").bookAdminTrial(strapi, admittedTrial, target.documentId, data);
            const booked = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
            data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(booked.updatedAt).toISOString(), outcome: "CANCELLED", reason: "Matrix trial cancellation." };
          }
        }
      }
      if (row === "admin-approve-enrolment") {
        const target = await create("api::lms-enrolment.lms-enrolment", { firstName: "Matrix", lastName: "Adult", dateOfBirth: "1990-01-01", contactEmail: `matrix-admin-approval-${++sequence}@example.test`, campus: campus.documentId });
        const period = await create("api::lms-academic-period.lms-academic-period", { year: 2099, periodType: "TERM", sequence: sequence });
        ids.enrolmentId = target.documentId;
        const stored = await strapi.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: target.documentId } });
        const destination = await strapi.db.query("api::lms-class.lms-class").findOne({ where: { documentId: classA.documentId }, populate: ["subjectLevel"] });
        data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: new Date(stored.updatedAt).toISOString(), destination: "WAITLIST", academicPeriodId: period.documentId, subjectLevelId: destination.subjectLevel.documentId, reason: "Matrix requested waitlist." };
      }
      if (["admin-grant-tutor", "admin-revoke-tutor"].includes(row)) {
        const target = await create(USER, { username: `matrix-tutor-${++sequence}`, email: `matrix-tutor-${sequence}@example.test`, displayName: "Matrix Tutor", accountStatus: "active", protected: false });
        ids.personId = target.documentId;
        if (row === "admin-revoke-tutor") {
          const role = await strapi.db.query("api::role.role").findOne({ where: { name: "Tutor", application: { slug: "lms" }, birthright: false } });
          await strapi.documents(USER).update({ documentId: target.documentId, data: { roles: { connect: [role.documentId] } } } as never);
        }
        const stored = await strapi.db.query(USER).findOne({ where: { documentId: target.documentId } });
        data = { expectedUpdatedAt: new Date(stored.updatedAt).toISOString(), requestId: require("node:crypto").randomUUID(), reason: "Matrix explicit Tutor standing." };
      }
      if (["admin-link-guardian", "admin-revoke-guardian", "admin-record-consent"].includes(row)) {
        const learner = await create(USER, { username: `matrix-family-learner-${++sequence}`, email: `matrix-family-learner-${sequence}@example.test`, displayName: "Matrix family learner", accountStatus: "active", protected: false });
        const profile = await create("api::lms-learner-profile.lms-learner-profile", { idamboxUser: learner.documentId });
        ids.personId = learner.documentId;
        data = { expectedUpdatedAt: new Date(String(profile.updatedAt)).toISOString(), requestId: require("node:crypto").randomUUID(), reason: "Verified paper family evidence." };
        if (row === "admin-record-consent") data = { ...data, kind: "MEDIA", status: "GIVEN" };
        else {
          const guardian = await create(USER, { username: `matrix-family-guardian-${sequence}`, email: `matrix-family-guardian-${sequence}@example.test`, displayName: "Matrix guardian", accountStatus: "active", protected: false });
          if (row === "admin-link-guardian") data = { ...data, guardianEmail: guardian.email, relationship: "PARENT" };
          else {
            const family = require(path.join(strapi.dirs.dist.root, "src/lms/family/links.js"));
            const link = await family.linkGuardian(strapi, { student: learner.documentId, guardian: guardian.documentId, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Test" });
            ids.linkId = link.documentId;
            data = { ...data, expectedUpdatedAt: new Date(link.updatedAt).toISOString() };
          }
        }
      }
      if (row === "admin-get-import-preview" || row === "admin-commit-import") {
        const load = (name: string) => require(path.join(strapi.dirs.dist.root, `src/${name}.js`));
        const { auditActor } = await import("./lms-admin-admission");
        const owner = actor === "administratorTwo" ? adminActors.two : adminActors.one;
        const admitted = await auditActor(strapi, owner.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") }, "POST:/api/v1/lms/admin/imports/preview");
        const result = await load("lms/admin/imports/preview").previewImport(strapi, admitted, { requestId: require("node:crypto").randomUUID(), kind: "STUDENTS" },
          Buffer.from(`studentKey,firstName,lastName,email,campusId\ns1,Matrix,Import,matrix-import-${++sequence}@example.test,${campus.documentId}`));
        ids.previewId = result.data.documentId;
        if (row === "admin-commit-import") data = { requestId: require("node:crypto").randomUUID(), expectedUpdatedAt: result.data.updatedAt, digest: result.data.digest };
      }
      let route = operation.path.replace(/\{([^}]+)\}/g, (_whole, key: string) => { assert.ok(ids[key], key); return ids[key]; });
      if (row === "admin-update-learner-profile") {
        const current = await strapi.db.query("api::lms-learner-profile.lms-learner-profile").findOne({ where: { idamboxUser: { documentId: one.documentId } } });
        assert.ok(current);
        data = { expectedUpdatedAt: new Date(current.updatedAt).toISOString(), requestId: require("node:crypto").randomUUID(), profile: { daySchoolLevel: "Y6" } };
      }
      if (row.startsWith("admin-export-")) {
        // Exports select operational classes only (campus, subject level and period); seeded Class A has no campus.
        data = { requestId: require("node:crypto").randomUUID(), classId: adminReadClass.documentId, format: "CSV",
          ...(row === "admin-export-results" ? { academicPeriodId: adminPeriod.documentId } : {}) };
      }
      if (row === "admin-get-references") route += "?kind=campuses";
      if (row === "01") route += "?application=lms";
      if (row === "timetable-sessions" || row === "child-sessions" || row === "admin-list-sessions") {
        const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
        route += `?from=${day(-2)}&to=${day(2)}`;
      }
      // Explicit class filters make empty foreign collections meaningful instead of leaking other classes/counts.
      if (operation.scope.kind === "collection" && ["06", "08", "11", "13", "17", "39"].includes(row)) route += `?classId=${classA.documentId}`;
      let bearer = tokens[actor];
      if (actor === "appDisabled" && row.startsWith("admin-")) bearer = tokens.administratorOne;
      else if (actor === "appDisabled") bearer = row === "47" ? tokens.adminPermitted : operation.functionAPI
        ? (operation.role.includes("Tutor") && !operation.role.includes("Student") ? tokens.tutor : tokens.student1) : undefined;
      if (row === "admin-preview-import") {
        const form = new FormData();
        form.set("data", JSON.stringify({ requestId: require("node:crypto").randomUUID(), kind: "STUDENTS" }));
        form.set("file", new Blob([`studentKey,firstName,lastName,email,campusId\ns1,Matrix,Import,matrix-import@example.test,${campus.documentId}`], { type: "text/csv" }), "import.csv");
        return { path: route, init: { method: operation.method, headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) }, body: form } };
      }
      return { path: route, init: { method: operation.method,
        headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...(operation.request ? { "content-type": "application/json" } : {}) },
        ...(operation.request ? { body: JSON.stringify({ data }) } : {}) } };
    },
    restore: () => { restoreProvisioner(); globalThis.fetch = fetchBefore; },
  };
}

/** Signed synthetic actors only; no development chooser or production persona is changed. */
export async function createAdminMatrixActors(runtime: EndpointRuntime, links?: { classId: string; childId: string }) {
  const { strapi } = runtime;
  const query = (uid: string) => strapi.db.query(uid as never);
  const create = (uid: string, data: Record<string, unknown>) => strapi.documents(uid as never).create({ data } as never) as unknown as Promise<FixtureRow>;
  const role = async (name: string) => {
    const row = await query("api::role.role").findOne({ where: { name }, populate: { functions: true } }) as FixtureRow;
    assert.ok(row, name); return row;
  };
  const admin = await role("LMS Administrator"), tutor = await role("Tutor"), parent = await role("Parent");
  const lms = await query("api::application.application").findOne({ where: { slug: "lms" } }) as FixtureRow;
  const copied = await create("api::role.role", { name: "Copied Administrator fixture", birthright: false, application: lms.documentId,
    functions: (admin.functions as FixtureRow[]).map(row => row.documentId) });
  const person = (name: string, roles: string[]) => create("api::idambox-user.idambox-user", { username: `matrix-${name}`,
    email: `matrix-${name}@example.test`, externalSubject: `matrix-${name}`, displayName: name, accountStatus: "active", protected: false, roles });
  const one = await person("administrator-one", [admin.documentId]);
  const two = await person("administrator-two", [admin.documentId, tutor.documentId, parent.documentId]);
  const parentOnly = await person("parent-only", [parent.documentId]);
  const copiedAdmin = await person("copied-admin", [copied.documentId]);
  const { registerIdentitySource } = require(path.join(strapi.dirs.dist.root, "src/iam/identity/source-registration.js")) as typeof import("../../src/iam/identity/source-registration");
  const source = await registerIdentitySource(strapi, { name: "Matrix admin source", username: "matrix-admin-source",
    email: "matrix-admin-source@example.test", displayName: "Matrix source" });
  const { administerSourceToken } = require(path.join(strapi.dirs.dist.root, "src/iam/scim/token-service.js")) as typeof import("../../src/iam/scim/token-service");
  const sourceToken = await administerSourceToken(strapi, source.documentId, "issue");
  assert.ok("token" in sourceToken);
  if (links) {
    await seedMemberships(strapi, () => strapi.documents("api::lms-class.lms-class").update({ documentId: links.classId, data: { tutors: { connect: [two.documentId] } } } as never));
    const { linkGuardian } = require(path.join(strapi.dirs.dist.root, "src/lms/family/links.js")) as typeof import("../../src/lms/family/links");
    await linkGuardian(strapi, { guardian: two.documentId, student: links.childId, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Test" });
  }
  return { one, two, admin, tokens: {
    administratorOne: await runtime.token("matrix-administrator-one"), administratorTwo: await runtime.token("matrix-administrator-two"),
    parentOnly: await runtime.token("matrix-parent-only"), copiedAdmin: await runtime.token("matrix-copied-admin"),
    sourcePrincipal: sourceToken.token,
    administratorCsrm: await runtime.token("matrix-administrator-one", "csrm"),
  } };
}
