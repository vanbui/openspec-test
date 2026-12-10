import assert from "node:assert/strict";
import path from "node:path";
import test, { after, beforeEach } from "node:test";

import { defaultSettingValue } from "../src/csrm/configuration/configuration-settings";
import csrmAuthorization from "../src/policies/csrm-authorization";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-05; D-02, D-10, D-12, D-27; ADMIN-07 criteria 2 and 4): the Admin's configuration settings. Five keys, each
 * read at its code default with version 0 until the Admin changes it; one write with the version read and a reason, the
 * setting row and its change row in one transaction, and the in-memory store replaced only after the commit. Only the
 * Admin reaches the three operations; Strapi refuses everyone else on the resolved IdamBox User before a key or a body is
 * read. The store, the writer and the boot load are the mounted instance's (`dist/src`), never this file's own copies.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend, whose `dist` Strapi mounts.
const backendDir = path.resolve(__dirname, "..", "..", "..");

const SETTING_UID = "api::csrm-configuration-setting.csrm-configuration-setting";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const KEYS = ["risk-scale", "risk-appetite", "review-policy", "ai-data-policy", "record-retention"] as const;
const SETTINGS = "/api/v1/configuration_settings";
const REVIEW_POLICY = `${SETTINGS}/review-policy`;
const REASON = "Risk Committee 2026-10-01, minute 4.2";

const FUNCTION_API_DENIED = "CSRM FunctionAPI access is denied.";
const ADMINISTRATION_REQUIRES_ADMIN = "CSRM administration requires the Admin role.";
const ADMINISTRATION_REFUSED_TO_AUTOMATION = "CSRM administration is refused to automation identities.";
const SETTINGS_FUNCTION = "Configuration Settings API";

type StoredSetting = { key: string; value: Json; version: number; changedAt: string; changedBy: { documentId: string; displayName: string } | null };
type MountedStore = {
  storedSetting: (key: string) => StoredSetting | undefined;
  storedSettingValue: (key: string) => Json | undefined;
  resetConfigurationStore: () => void;
};

/** The store module the mounted Strapi loaded (one per process), so a test reads what the routes serve. */
function mountedStore(): MountedStore {
  return require(path.join(backendDir, "dist", "src", "csrm", "configuration", "configuration-store.js")) as MountedStore;
}

type Rows = { findMany: (query: Json) => Promise<Json[]>; deleteMany: (query: Json) => Promise<unknown>; create: (query: Json) => Promise<Json> };
const rowsOf = (backend: unknown, uid: string) => (backend as { db: { query: (uid: string) => Rows } }).db.query(uid);

/** Every setting row and change row, in id order, with their links' document ids. */
async function storedRows(h: Harness): Promise<{ settings: Json[]; changes: Json[] }> {
  return h.withBackendFixture(async (backend) => ({
    settings: await rowsOf(backend, SETTING_UID).findMany({ populate: { changedBy: { select: ["documentId"] } }, orderBy: { id: "asc" } }),
    changes: await rowsOf(backend, CHANGE_UID).findMany({ populate: { actor: { select: ["documentId"] } }, orderBy: { id: "asc" } }),
  }));
}

/** The rows and the store together: a refusal must leave all three as they were. */
async function everything(h: Harness): Promise<unknown> {
  const rows = await storedRows(h);
  return { ...rows, store: KEYS.map((key) => mountedStore().storedSetting(key) ?? null) };
}

/* Each test starts from a fresh database's state: no setting row, no change row and an empty store. */
beforeEach(async () => {
  const h = await harnessPromise;
  await h.withBackendFixture(async (backend) => {
    await rowsOf(backend, CHANGE_UID).deleteMany({ where: {} });
    await rowsOf(backend, SETTING_UID).deleteMany({ where: {} });
  });
  mountedStore().resetConfigurationStore();
});

type Reply = { status: number; body: Json; text: string };

async function send(h: Harness, identity: string | undefined, requestPath: string, init?: RequestInit): Promise<Reply> {
  const response = await h.request({ path: requestPath, ...(identity === undefined ? {} : { identity }), ...(init === undefined ? {} : { init }) });
  const text = await response.text();
  let body: Json = {};
  try { body = text ? JSON.parse(text) as Json : {}; } catch { body = { unparsed: text }; }
  return { status: response.status, body, text };
}

function put(body: unknown): RequestInit {
  return { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

const dataOf = (reply: Reply) => reply.body.data as Json;

type PolicyConfig = Parameters<typeof csrmAuthorization>[1];
type MountedRouter = { routes: Array<{ method: string; path: string; config?: { policies?: unknown[]; auth?: unknown } }> };

/** The authorization policy configuration of one mounted configuration route, as Strapi registered it. */
function mountedPolicyConfig(h: Harness, method: string, routePath: string): Promise<PolicyConfig> {
  return h.withBackendFixture(async (backend) => {
    const routers = (backend as unknown as { apis: Record<string, { routes: Record<string, MountedRouter> }> }).apis["csrm-configuration-setting"]?.routes ?? {};
    const route = Object.values(routers).flatMap((router) => router.routes).find((candidate) => candidate.method === method && candidate.path === routePath);
    assert.ok(route, `CONFIGURATION_ROUTE_MISSING_${method}_${routePath}`);
    const policy = route.config?.policies?.find((entry) => typeof entry === "object" && entry !== null && (entry as { name?: string }).name === "global::csrm-authorization");
    assert.ok(policy, `CONFIGURATION_ROUTE_POLICY_MISSING_${routePath}`);
    return (policy as { config: PolicyConfig }).config;
  });
}

/* Strapi answers a policy refusal over HTTP with its generic body, so the sentence is read by running the route's policy. */
async function policyRefusal(h: Harness, config: PolicyConfig, userDocumentId: string): Promise<string | null> {
  return h.withBackendFixture(async (backend) => {
    let refusal: string | null = null;
    const allowed = await csrmAuthorization(
      { state: { idamboxUser: { documentId: userDocumentId } }, params: {}, query: {}, forbidden: (message: string) => { refusal = message; } },
      config,
      { strapi: backend },
    );
    return allowed ? null : refusal ?? "REFUSED_WITHOUT_A_MESSAGE";
  });
}

/** Runs `action` while the seeded Role `roleName` also holds the Function `functionName` (a mis-grant), then restores it. */
async function withRoleGrantedFunction<T>(h: Harness, roleName: string, functionName: string, action: () => Promise<T>): Promise<T> {
  type RoleService = {
    findMany: (query: Json) => Promise<Array<{ documentId: string; functions?: Array<{ documentId: string }> }>>;
    update: (query: { documentId: string; data: Json }) => Promise<unknown>;
  };
  const { roles, role, granted } = await h.withBackendFixture(async (backend) => {
    const roleService = backend.documents("api::role.role") as unknown as RoleService;
    const [found] = await roleService.findMany({ filters: { name: { $eq: roleName } }, populate: { functions: true }, limit: 1 });
    const functions = backend.documents("api::function.function") as unknown as { findMany: (query: Json) => Promise<Array<{ documentId: string }>> };
    const [grant] = await functions.findMany({ filters: { name: { $eq: functionName } }, limit: 1 });
    assert.ok(found && grant, `CONFIGURATION_GRANT_FIXTURE_MISSING_${roleName}_${functionName}`);
    return { roles: roleService, role: found, granted: grant };
  });
  const held = (role.functions ?? []).map((grant) => grant.documentId);
  assert.ok(!held.includes(granted.documentId), `THE_ROLE_${roleName}_ALREADY_HOLDS_${functionName}`);
  await roles.update({ documentId: role.documentId, data: { functions: [...held, granted.documentId] } });
  try {
    return await action();
  } finally {
    await roles.update({ documentId: role.documentId, data: { functions: held } });
  }
}

test("the Admin turns peer review to high with a reason and the change log records it", async () => {
  const h = await harnessPromise;
  const admin = h.identities.admin;

  // A fresh boot: the code default at version 0, and nothing stored.
  const fresh = await send(h, admin, REVIEW_POLICY);
  assert.equal(fresh.status, 200, fresh.text.slice(0, 300));
  assert.deepEqual(fresh.body, { data: { key: "review-policy", value: { schemaVersion: 1, peerApproval: "critical" }, version: 0, changedAt: null, changedBy: null, recentChanges: [] } }, "FRESH_READ");
  const list = await send(h, admin, SETTINGS);
  assert.equal(list.status, 200, list.text.slice(0, 300));
  const listed = list.body.data as Json[];
  assert.deepEqual(listed.map((setting) => [setting.key, setting.version, setting.changedAt, setting.changedBy]), KEYS.map((key) => [key, 0, null, null]), "FRESH_LIST");
  assert.deepEqual(listed.find((setting) => setting.key === "review-policy")?.value, { schemaVersion: 1, peerApproval: "critical" }, "FRESH_LIST_VALUE");
  assert.deepEqual(await storedRows(h), { settings: [], changes: [] }, "NOTHING_STORED_AT_BOOT");

  const changed = await send(h, admin, REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "high" }, expectedVersion: 0, reason: REASON }));
  assert.equal(changed.status, 200, changed.text.slice(0, 300));
  const setting = dataOf(changed);
  assert.equal(setting.key, "review-policy");
  assert.deepEqual(setting.value, { schemaVersion: 1, peerApproval: "high" }, "CHANGED_VALUE");
  assert.equal(setting.version, 1, "CHANGED_VERSION");
  assert.deepEqual(setting.changedBy, { documentId: h.users.admin, displayName: "Admin" }, "CHANGED_BY");
  assert.ok(typeof setting.changedAt === "string" && !Number.isNaN(Date.parse(setting.changedAt)), "CHANGED_AT");
  assert.equal(mountedStore().storedSettingValue("review-policy")?.peerApproval, "high", "STORE_NOT_REPLACED");
  assert.equal(mountedStore().storedSetting("review-policy")?.version, 1, "STORE_VERSION");

  // One setting row and one change row: who, when, the field's old and new value, the reason.
  const rows = await storedRows(h);
  assert.equal(rows.settings.length, 1, "ONE_SETTING_ROW");
  assert.equal(rows.settings[0]!.key, "review-policy");
  assert.equal(rows.settings[0]!.version, 1);
  assert.equal((rows.settings[0]!.changedBy as Json | null)?.documentId, h.users.admin, "SETTING_ROW_CHANGED_BY");
  assert.equal(rows.changes.length, 1, "ONE_CHANGE_ROW");
  const row = rows.changes[0]!;
  assert.deepEqual({ area: row.area, subjectType: row.subjectType, subjectRef: row.subjectRef, subjectLabel: row.subjectLabel, action: row.action,
    changes: row.changes, reason: row.reason, origin: row.origin, actorLabel: row.actorLabel, actor: (row.actor as Json | null)?.documentId, batchId: row.batchId ?? null },
  { area: "configuration", subjectType: "setting", subjectRef: "review-policy", subjectLabel: "Peer review", action: "updated",
    changes: { schemaVersion: 1, fields: [{ field: "peerApproval", before: "critical", after: "high" }] }, reason: REASON, origin: "csrm",
    actorLabel: "Admin", actor: h.users.admin, batchId: null }, "CHANGE_ROW");

  const again = await send(h, admin, REVIEW_POLICY);
  assert.equal(again.status, 200, again.text.slice(0, 300));
  const recent = dataOf(again).recentChanges as Json[];
  assert.equal(recent.length, 1, "RECENT_CHANGES");
  assert.equal(recent[0]!.id, row.documentId, "RECENT_CHANGE_ID");
  assert.ok(typeof recent[0]!.createdAt === "string", "RECENT_CHANGE_CREATED_AT");
  assert.deepEqual({ ...recent[0], id: null, createdAt: null }, { id: null, createdAt: null, area: "configuration", subjectType: "setting", subjectRef: "review-policy",
    subjectLabel: "Peer review", subjectExists: true, action: "updated", fields: [{ field: "peerApproval", before: "critical", after: "high" }], reason: REASON,
    changedBy: { kind: "person", documentId: h.users.admin, displayName: "Admin" }, batchId: null }, "RECENT_CHANGE");
  assert.deepEqual(dataOf(again).value, { schemaVersion: 1, peerApproval: "high" });
  assert.equal(dataOf(again).version, 1);

  // P22-E1 item 2: a row outside the vocabulary is served in its place with its problems, never dropped.
  const corrupt = await h.withBackendFixture(async (backend) => rowsOf(backend, CHANGE_UID).create({ data: {
    area: "not-an-area", subjectType: "setting", subjectRef: "review-policy", subjectLabel: "Peer review", action: "updated",
    changes: { schemaVersion: 1, fields: [{ field: "peerApproval", before: "high", after: "all" }] }, reason: "Written directly by the test",
    actor: null, actorLabel: "Admin", origin: "system", originDetail: { source: "seed" }, createdAt: new Date(Date.now() + 60_000), updatedAt: new Date(),
  } }));
  const withCorrupt = await send(h, admin, REVIEW_POLICY);
  assert.equal(withCorrupt.status, 200, withCorrupt.text.slice(0, 300));
  const served = dataOf(withCorrupt).recentChanges as Json[];
  assert.equal(served.length, 2, "UNREADABLE_ROW_DROPPED");
  assert.deepEqual(served[0], { id: corrupt.documentId, createdAt: new Date(corrupt.createdAt as string).toISOString(), unreadable: true, problems: ["area"] }, "UNREADABLE_ROW");
  assert.equal(served[1]!.id, row.documentId, "READABLE_ROW_AFTER_IT");
});

test("only the Admin reaches the three configuration operations: every other caller is refused 403 with nothing written (D-02, D-27)", async () => {
  const h = await harnessPromise;
  const before = await everything(h);
  const callers: Array<[string, string | undefined]> = [
    ["BOB", h.identities.analyst], ["JANE", h.identities.owner], ["MAYA", h.identities.otherRequestor], ["RISK_OWNER", h.identities.riskOwner],
    ["SERVICE_AGENT", h.identities.serviceAnalystAgent], ["NO_IDAMBOX_USER", undefined],
  ];
  for (const [who, identity] of callers) {
    for (const [label, requestPath, init] of [
      ["LIST", SETTINGS, undefined],
      ["READ", REVIEW_POLICY, undefined],
      ["READ_UNKNOWN_KEY", `${SETTINGS}/no-such-setting`, undefined],
      ["CHANGE", REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "high" }, expectedVersion: 0, reason: REASON })],
      ["CHANGE_INVALID", REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "sometimes" }, expectedVersion: 7 })],
    ] as const) {
      const reply = await send(h, identity, requestPath, init);
      assert.equal(reply.status, 403, `${who}_${label}_NOT_REFUSED: ${reply.text.slice(0, 300)}`);
      assert.equal(reply.text.includes("peerApproval"), false, `${who}_${label}_DISCLOSED_A_VALUE`);
    }
  }
  assert.deepEqual(await everything(h), before, "A_REFUSAL_WROTE");

  // The policy's own sentences: Bob holds no configuration operation, so the FunctionAPI gate refuses him; holding it
  // through any role but the Admin's, a person reads the administration sentence and the service identity its own.
  for (const [method, routePath] of [["GET", "/v1/configuration_settings"], ["GET", "/v1/configuration_settings/:settingKey"], ["PUT", "/v1/configuration_settings/:settingKey"]] as const) {
    const config = await mountedPolicyConfig(h, method, routePath);
    assert.equal((config as { requireAdminScope?: boolean }).requireAdminScope, true, `NOT_ADMIN_SCOPED_${method}_${routePath}`);
    assert.equal(await policyRefusal(h, config, h.users.analyst), FUNCTION_API_DENIED, `BOB_${method}_${routePath}`);
    assert.equal(await policyRefusal(h, config, h.users.admin), null, `THE_ADMIN_REFUSED_${method}_${routePath}`);
    await withRoleGrantedFunction(h, "Security Analyst", SETTINGS_FUNCTION, async () => {
      assert.equal(await policyRefusal(h, config, h.users.analyst), ADMINISTRATION_REQUIRES_ADMIN, `BOB_MIS_GRANTED_${method}_${routePath}`);
    });
    await withRoleGrantedFunction(h, "Requestor", SETTINGS_FUNCTION, async () => {
      assert.equal(await policyRefusal(h, config, h.users.owner), ADMINISTRATION_REQUIRES_ADMIN, `JANE_MIS_GRANTED_${method}_${routePath}`);
      assert.equal(await policyRefusal(h, config, h.users.serviceAnalystAgent), ADMINISTRATION_REFUSED_TO_AUTOMATION, `SERVICE_IDENTITY_${method}_${routePath}`);
    });
  }
  assert.deepEqual(await everything(h), before, "A_POLICY_CHECK_WROTE");

  // The Admin's unknown key is 404, read after the policy admitted her.
  const unknown = await send(h, h.identities.admin, `${SETTINGS}/no-such-setting`);
  assert.equal(unknown.status, 404, unknown.text.slice(0, 300));
  assert.equal((unknown.body.error as Json | undefined)?.message, "CSRM configuration setting was not found.");
});

/* 22-05 Task 2 (D-10, D-12): every key's change, and the stale, invalid and reasonless refusals with their details. */
type MountedService = { aiPolicySource: (strapi: unknown) => string };
function mountedService(): MountedService {
  return require(path.join(backendDir, "dist", "src", "api", "csrm-configuration-setting", "services", "configuration-settings.js")) as MountedService;
}

const CHANGES: ReadonlyArray<{ key: (typeof KEYS)[number]; change: (value: Json) => Json; fields: Json[] }> = [
  { key: "risk-scale", change: (value) => ({ ...value, bands: { lowMax: 4, moderateMax: 9, highMax: 12 } }), fields: [{ field: "bands.highMax", before: 16, after: 12 }] },
  { key: "risk-appetite", change: (value) => {
    const bands = value.bands as Record<string, Json>;
    return { ...value, bands: { ...bands, High: { ...bands.High, reviewIntervalMonths: 3 } } };
  }, fields: [{ field: "bands.High.reviewIntervalMonths", before: 6, after: 3 }] },
  { key: "review-policy", change: (value) => ({ ...value, peerApproval: "all" }), fields: [{ field: "peerApproval", before: "critical", after: "all" }] },
  { key: "ai-data-policy", change: () => ({ schemaVersion: 1, ceiling: "Internal", unclassifiedDefault: "Internal" }), fields: [{ field: "ceiling", before: null, after: "Internal" }] },
  { key: "record-retention", change: () => ({ schemaVersion: 1, years: 10 }), fields: [{ field: "years", before: 7, after: 10 }] },
];

test("each of the five keys reads its default at version 0 and accepts one valid change whose fields are exactly the changed leaves (D-10, D-12)", async () => {
  const h = await harnessPromise;
  for (const { key, change, fields } of CHANGES) {
    const fresh = await send(h, h.identities.admin, `${SETTINGS}/${key}`);
    assert.equal(fresh.status, 200, `${key}: ${fresh.text.slice(0, 300)}`);
    assert.deepEqual(dataOf(fresh).value, defaultSettingValue(key), `DEFAULT_${key}`);
    assert.equal(dataOf(fresh).version, 0, `DEFAULT_VERSION_${key}`);
    const before = (await storedRows(h)).changes.length;
    const changed = await send(h, h.identities.admin, `${SETTINGS}/${key}`, put({ value: change(dataOf(fresh).value as Json), expectedVersion: 0, reason: `Annual review of ${key}` }));
    assert.equal(changed.status, 200, `${key}: ${changed.text.slice(0, 300)}`);
    assert.equal(dataOf(changed).version, 1, `CHANGED_VERSION_${key}`);
    const read = await send(h, h.identities.admin, `${SETTINGS}/${key}`);
    assert.equal(dataOf(read).version, 1, `READ_VERSION_${key}`);
    assert.deepEqual(dataOf(read).value, change(defaultSettingValue(key) as unknown as Json), `READ_VALUE_${key}`);
    assert.deepEqual(mountedStore().storedSettingValue(key), dataOf(read).value, `STORE_${key}`);
    const rows = (await storedRows(h)).changes;
    assert.equal(rows.length, before + 1, `ONE_CHANGE_ROW_${key}`);
    const row = rows[rows.length - 1]!;
    assert.equal(row.subjectRef, key);
    assert.deepEqual((row.changes as Json).fields, fields, `CHANGED_LEAVES_${key}`);
    assert.equal(row.reason, `Annual review of ${key}`);
    assert.deepEqual(((dataOf(read).recentChanges as Json[])[0] as Json).fields, fields, `RECENT_FIELDS_${key}`);
  }
  const listed = (await send(h, h.identities.admin, SETTINGS)).body.data as Json[];
  assert.deepEqual(listed.map((setting) => [setting.key, setting.version]), KEYS.map((key) => [key, 1]), "LIST_AFTER_EACH_CHANGE");
});

test("a stale version is 409 CONFIGURATION_CHANGED with the current read, and writes nothing (D-10)", async () => {
  const h = await harnessPromise;
  const first = await send(h, h.identities.admin, REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "high" }, expectedVersion: 0, reason: REASON }));
  assert.equal(first.status, 200, first.text.slice(0, 300));
  const before = await everything(h);
  const stale = await send(h, h.identities.admin, REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "all" }, expectedVersion: 0, reason: "A second Admin's change, from a stale read" }));
  assert.equal(stale.status, 409, stale.text.slice(0, 300));
  const error = stale.body.error as Json;
  const details = error.details as Json;
  assert.equal(details.reason, "CONFIGURATION_CHANGED", "STALE_REASON");
  const current = details.current as Json;
  assert.equal(current.version, 1, "details.current version");
  assert.deepEqual(current.value, { schemaVersion: 1, peerApproval: "high" }, "details.current value");
  assert.equal((current.recentChanges as Json[]).length, 1, "details.current recentChanges");
  assert.deepEqual(current.changedBy, { documentId: h.users.admin, displayName: "Admin" });
  assert.deepEqual(await everything(h), before, "STALE_WROTE");
});

test("an invalid value, a missing or long reason, an extra key and a fractional version are 400 CONFIGURATION_INVALID naming every problem, and write nothing (D-10)", async () => {
  const h = await harnessPromise;
  const appetite = defaultSettingValue("risk-appetite") as unknown as { bands: Record<string, Json> };
  const lengthened = { ...appetite, bands: { ...appetite.bands, High: { ...appetite.bands.High, reviewIntervalMonths: 13 } } };
  const valid = { schemaVersion: 1, peerApproval: "high" };
  const cases: Array<[string, string, unknown, Json[]]> = [
    ["APPETITE_INTERVAL_LENGTHENS", `${SETTINGS}/risk-appetite`, { value: lengthened, expectedVersion: 0, reason: REASON }, [{ path: "bands.High.reviewIntervalMonths", code: "interval-lengthens" }]],
    ["EMPTY_REASON", REVIEW_POLICY, { value: valid, expectedVersion: 0, reason: "   " }, [{ path: "reason", code: "required" }]],
    ["MISSING_REASON", REVIEW_POLICY, { value: valid, expectedVersion: 0 }, [{ path: "reason", code: "required" }]],
    ["LONG_REASON", REVIEW_POLICY, { value: valid, expectedVersion: 0, reason: "r".repeat(501) }, [{ path: "reason", code: "too-long" }]],
    ["EXTRA_KEY", REVIEW_POLICY, { value: valid, expectedVersion: 0, reason: REASON, note: "not a field" }, [{ path: "note", code: "not-allowed" }]],
    ["FRACTIONAL_VERSION", REVIEW_POLICY, { value: valid, expectedVersion: 0.5, reason: REASON }, [{ path: "expectedVersion", code: "not-integer" }]],
    ["NEGATIVE_VERSION", REVIEW_POLICY, { value: valid, expectedVersion: -1, reason: REASON }, [{ path: "expectedVersion", code: "not-integer" }]],
    ["MISSING_VERSION_AND_VALUE", REVIEW_POLICY, { reason: REASON }, [{ path: "value", code: "required" }, { path: "expectedVersion", code: "required" }]],
    ["SEVERAL", REVIEW_POLICY, { value: { schemaVersion: 1, peerApproval: "sometimes" }, expectedVersion: "1", reason: "", extra: true },
      [{ path: "extra", code: "not-allowed" }, { path: "peerApproval", code: "not-allowed" }, { path: "expectedVersion", code: "not-integer" }, { path: "reason", code: "required" }]],
    ["NOT_AN_OBJECT", REVIEW_POLICY, ["value"], [{ path: "value", code: "required" }, { path: "expectedVersion", code: "required" }, { path: "reason", code: "required" }]],
  ];
  const before = await everything(h);
  for (const [label, requestPath, body, problems] of cases) {
    const reply = await send(h, h.identities.admin, requestPath, put(body));
    assert.equal(reply.status, 400, `${label}: ${reply.text.slice(0, 300)}`);
    const details = (reply.body.error as Json).details as Json;
    assert.equal(details.reason, "CONFIGURATION_INVALID", `${label}_REASON`);
    for (const problem of problems) {
      assert.ok((details.problems as Json[]).some((listed) => listed.path === problem.path && listed.code === problem.code), `${label}_PROBLEM ${JSON.stringify(problem)}: ${JSON.stringify(details.problems)}`);
    }
    assert.equal((details.problems as Json[]).length, problems.length, `${label}_EXACTLY_THESE: ${JSON.stringify(details.problems)}`);
    assert.equal("current" in details, false, `${label}_CURRENT_BESIDE_INVALID`);
    assert.deepEqual(await everything(h), before, `${label}_WROTE`);
  }
});

test("an unchanged value is 200 with no new version and no change row (D-10)", async () => {
  const h = await harnessPromise;
  const before = await everything(h);
  const unchanged = await send(h, h.identities.admin, REVIEW_POLICY, put({ value: defaultSettingValue("review-policy"), expectedVersion: 0, reason: REASON }));
  assert.equal(unchanged.status, 200, unchanged.text.slice(0, 300));
  assert.equal(dataOf(unchanged).version, 0, "UNCHANGED_VERSION");
  assert.deepEqual(dataOf(unchanged).recentChanges, [], "UNCHANGED_RECENT");
  assert.deepEqual(await everything(h), before, "UNCHANGED_WROTE");
  const changed = await send(h, h.identities.admin, REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "off" }, expectedVersion: 0, reason: REASON }));
  assert.equal(changed.status, 200, changed.text.slice(0, 300));
  const after = await everything(h);
  const again = await send(h, h.identities.admin, REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "off" }, expectedVersion: 1, reason: REASON }));
  assert.equal(again.status, 200, again.text.slice(0, 300));
  assert.equal(dataOf(again).version, 1, "UNCHANGED_AFTER_A_CHANGE_VERSION");
  assert.deepEqual(await everything(h), after, "UNCHANGED_AFTER_A_CHANGE_WROTE");
});

test("the AI data policy's read reports its source: none on the default harness, setting after its change, deployment from the deployment's ceiling; no other key carries source (D-16)", async () => {
  const h = await harnessPromise;
  const fresh = await send(h, h.identities.admin, `${SETTINGS}/ai-data-policy`);
  assert.equal(dataOf(fresh).source, "none", "SOURCE_NONE");
  const listed = (await send(h, h.identities.admin, SETTINGS)).body.data as Json[];
  for (const setting of listed) assert.equal("source" in setting, setting.key === "ai-data-policy", `SOURCE_ON_${String(setting.key)}`);
  assert.equal("source" in dataOf(await send(h, h.identities.admin, REVIEW_POLICY)), false, "SOURCE_ON_REVIEW_POLICY");
  const deployment = { config: { get: (name: string) => (name === "ai" ? { dataClassificationCeiling: "Internal" } : undefined) } };
  assert.equal(mountedService().aiPolicySource(deployment), "deployment", "SOURCE_DEPLOYMENT");
  const changed = await send(h, h.identities.admin, `${SETTINGS}/ai-data-policy`, put({ value: { schemaVersion: 1, ceiling: "Internal", unclassifiedDefault: "Internal" }, expectedVersion: 0, reason: REASON }));
  assert.equal(changed.status, 200, changed.text.slice(0, 300));
  assert.equal(dataOf(changed).source, "setting", "SOURCE_SETTING_ON_THE_WRITE");
  assert.equal(dataOf(await send(h, h.identities.admin, `${SETTINGS}/ai-data-policy`)).source, "setting", "SOURCE_SETTING");
  assert.equal(mountedService().aiPolicySource(deployment), "setting", "SOURCE_SETTING_OVER_DEPLOYMENT");
});

/* 22-05 Task 3 (D-10, D-12; Pitfall 5): the change log's one guarded writer, the swap only after commit, the unique-key race, the boot stop and no core route. */
type ChangeEntry = Record<string, unknown>;
type MountedChangeLog = { writeConfigurationChanges: (strapi: unknown, entries: readonly ChangeEntry[]) => Promise<string[]> };
function mountedChangeLog(): MountedChangeLog {
  return require(path.join(backendDir, "dist", "src", "api", "csrm-configuration-change", "services", "change-log.js")) as MountedChangeLog;
}
type MountedLoader = { loadConfigurationStore: (strapi: unknown) => Promise<void> };
function mountedLoader(): MountedLoader {
  return require(path.join(backendDir, "dist", "src", "api", "csrm-configuration-setting", "services", "configuration-settings.js")) as MountedLoader;
}

const SEED_ENTRY: ChangeEntry = Object.freeze({
  area: "configuration", subjectType: "setting", subjectRef: "record-retention", subjectLabel: "Records retention", action: "updated",
  fields: [{ field: "years", before: 7, after: 8 }], reason: null, origin: "system", originDetail: { source: "seed" },
});

type Middleware = (context: { uid: string; action: string; params?: Json }, next: () => Promise<unknown>) => Promise<unknown>;
/* Document middleware cannot be removed once registered, so one is registered for the file and switched per test. */
let documentIntrusion: Middleware | null = null;
let intrusionRegistered = false;
async function withDocumentIntrusion<T>(h: Harness, intrusion: Middleware, action: () => Promise<T>): Promise<T> {
  if (!intrusionRegistered) {
    await h.withBackendFixture(async (backend) => {
      (backend.documents as unknown as { use: (middleware: Middleware) => void }).use(async (context, next) => (documentIntrusion ? documentIntrusion(context, next) : next()));
    });
    intrusionRegistered = true;
  }
  documentIntrusion = intrusion;
  try {
    return await action();
  } finally {
    documentIntrusion = null;
  }
}

test("the writer refuses to write outside a transaction, and writes nothing (D-12)", async () => {
  const h = await harnessPromise;
  const before = await everything(h);
  await h.withBackendFixture(async (backend) => {
    assert.equal((backend.db as unknown as { inTransaction: () => boolean }).inTransaction(), false, "FIXTURE_IN_A_TRANSACTION");
    await assert.rejects(mountedChangeLog().writeConfigurationChanges(backend, [SEED_ENTRY]), /transaction/u, "WROTE_OUTSIDE_A_TRANSACTION");
  });
  assert.deepEqual(await everything(h), before, "OUTSIDE_WROTE");
});

test("an entry outside the change log's vocabulary, or a CSRM change without its actor, throws inside the transaction and the change rolls back (D-12)", async () => {
  const h = await harnessPromise;
  const before = await everything(h);
  const bad: Array<[string, ChangeEntry]> = [
    ["AREA", { ...SEED_ENTRY, area: "not-an-area" }],
    ["SUBJECT_TYPE", { ...SEED_ENTRY, subjectType: "not-a-subject" }],
    ["ACTION", { ...SEED_ENTRY, action: "rewritten" }],
    ["ORIGIN", { ...SEED_ENTRY, origin: "somewhere" }],
    ["SYSTEM_SOURCE", { ...SEED_ENTRY, originDetail: { source: "folklore" } }],
    ["CSRM_WITHOUT_ACTOR", { ...SEED_ENTRY, origin: "csrm", originDetail: undefined }],
    ["CSRM_UNKNOWN_ACTOR", { ...SEED_ENTRY, origin: "csrm", originDetail: undefined, actorDocumentId: "no-such-idambox-user" }],
  ];
  for (const [label, entry] of bad) {
    await h.withBackendFixture(async (backend) => {
      const db = backend.db as unknown as { transaction: <T>(work: () => Promise<T>) => Promise<T> };
      await assert.rejects(db.transaction(async () => {
        // A valid row first: the bad entry's throw must take it back with it.
        await mountedChangeLog().writeConfigurationChanges(backend, [SEED_ENTRY]);
        await mountedChangeLog().writeConfigurationChanges(backend, [entry]);
      }), `${label}_ACCEPTED`);
    });
    assert.deepEqual(await everything(h), before, `${label}_DID_NOT_ROLL_BACK`);
  }
  // The same writer, in a transaction, with a valid CSRM entry: one row, its label the actor's display name.
  await h.withBackendFixture(async (backend) => {
    const db = backend.db as unknown as { transaction: <T>(work: () => Promise<T>) => Promise<T> };
    await db.transaction(() => mountedChangeLog().writeConfigurationChanges(backend, [{ ...SEED_ENTRY, origin: "csrm", originDetail: undefined, actorDocumentId: h.users.admin }]));
  });
  const rows = (await storedRows(h)).changes;
  assert.equal(rows.length, 1, "VALID_ENTRY_NOT_WRITTEN");
  assert.equal(rows[0]!.actorLabel, "Admin");
});

test("a change row that fails to write takes its setting change with it: the setting row keeps its version and the store its value (Pitfall 5)", async () => {
  const h = await harnessPromise;
  const first = await send(h, h.identities.admin, REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "high" }, expectedVersion: 0, reason: REASON }));
  assert.equal(first.status, 200, first.text.slice(0, 300));
  const before = await everything(h);
  const failChangeRow: Middleware = async (context, next) => {
    if (context.uid === CHANGE_UID && context.action === "create") throw new Error("Simulated change log failure");
    return next();
  };
  const failed = await withDocumentIntrusion(h, failChangeRow, () =>
    send(h, h.identities.admin, REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "all" }, expectedVersion: 1, reason: REASON })));
  assert.equal(failed.status, 500, failed.text.slice(0, 300));
  assert.deepEqual(await everything(h), before, "FAILED_CHANGE_ROW_KEPT_THE_SETTING");
  assert.deepEqual(mountedStore().storedSettingValue("review-policy"), { schemaVersion: 1, peerApproval: "high" }, "STORE_SWAPPED_BEFORE_COMMIT");
  const retentionBefore = await everything(h);
  const firstCreate = await withDocumentIntrusion(h, failChangeRow, () =>
    send(h, h.identities.admin, `${SETTINGS}/record-retention`, put({ value: { schemaVersion: 1, years: 10 }, expectedVersion: 0, reason: REASON })));
  assert.equal(firstCreate.status, 500, firstCreate.text.slice(0, 300));
  assert.deepEqual(await everything(h), retentionBefore, "FAILED_FIRST_CREATE_KEPT_ITS_ROW");
  assert.equal(mountedStore().storedSetting("record-retention"), undefined, "FIRST_CREATE_REACHED_THE_STORE");
});

test("two first changes of one key at version 0: one is written at version 1 with one change row, the other is 409 CONFIGURATION_CHANGED, never 500 (D-10)", async () => {
  const h = await harnessPromise;
  const replies = await h.simultaneousRequests(["high", "all"].map((peerApproval) => ({
    path: REVIEW_POLICY, identity: h.identities.admin,
    init: put({ value: { schemaVersion: 1, peerApproval }, expectedVersion: 0, reason: `Concurrent change to ${peerApproval}` }),
  })));
  const statuses = await Promise.all(replies.map(async (reply) => ({ status: reply.status, body: JSON.parse(await reply.text()) as Json })));
  assert.deepEqual(statuses.map(({ status }) => status).sort(), [200, 409], JSON.stringify(statuses));
  const conflict = statuses.find(({ status }) => status === 409)!;
  assert.equal(((conflict.body.error as Json).details as Json).reason, "CONFIGURATION_CHANGED");
  const rows = await storedRows(h);
  assert.equal(rows.settings.length, 1, "ONE_SETTING_ROW");
  assert.equal(rows.settings[0]!.version, 1, "AT_VERSION_1");
  assert.equal(rows.changes.length, 1, "ONE_CHANGE_ROW");

  // The race's other order, made deterministic: a competing first row lands between the version check and the create.
  const retentionBefore = await everything(h);
  const backend = await h.withBackendFixture(async (mounted) => mounted);
  const competingFirstCreate: Middleware = async (context, next) => {
    if (context.uid === SETTING_UID && context.action === "create") {
      // Inside the write's own transaction (the query layer joins it), as a competing commit would stand in the index.
      await rowsOf(backend, SETTING_UID).create({ data: {
        documentId: "competing-retention-row", key: "record-retention", value: { schemaVersion: 1, years: 9 }, version: 1, changedAt: new Date(),
      } });
    }
    return next();
  };
  const raced = await withDocumentIntrusion(h, competingFirstCreate, () =>
    send(h, h.identities.admin, `${SETTINGS}/record-retention`, put({ value: { schemaVersion: 1, years: 10 }, expectedVersion: 0, reason: REASON })));
  assert.equal(raced.status, 409, raced.text.slice(0, 400));
  const details = (raced.body.error as Json).details as Json;
  assert.equal(details.reason, "CONFIGURATION_CHANGED", "UNIQUE_KEY_REASON");
  assert.equal((details.current as Json).key, "record-retention", "UNIQUE_KEY_CURRENT");
  assert.deepEqual(await everything(h), retentionBefore, "UNIQUE_KEY_RACE_WROTE");
});

test("a stored setting no rule can read stops the boot's load with CONFIGURATION_INVALID: {key}, and the store keeps what it held (D-10)", async () => {
  const h = await harnessPromise;
  await h.withBackendFixture(async (backend) => {
    const settings = rowsOf(backend, SETTING_UID);
    await settings.create({ data: { documentId: "valid-review-row", key: "review-policy", value: { schemaVersion: 1, peerApproval: "all" }, version: 2, changedAt: new Date() } });
    await settings.create({ data: { documentId: "corrupt-retention-row", key: "record-retention", value: { schemaVersion: 1, years: "many" }, version: 1, changedAt: new Date() } });
    await assert.rejects(mountedLoader().loadConfigurationStore(backend), (error: Error) => error.message === "CONFIGURATION_INVALID: record-retention", "BOOT_LOADED_A_CORRUPT_ROW");
  });
  assert.equal(mountedStore().storedSetting("review-policy"), undefined, "PARTIAL_LOAD_REACHED_THE_STORE");
  assert.equal(mountedStore().storedSetting("record-retention"), undefined, "CORRUPT_ROW_REACHED_THE_STORE");
  await h.withBackendFixture((backend) => rowsOf(backend, SETTING_UID).deleteMany({ where: { key: "record-retention" } }));
  await h.withBackendFixture((backend) => mountedLoader().loadConfigurationStore(backend));
  assert.deepEqual(mountedStore().storedSettingValue("review-policy"), { schemaVersion: 1, peerApproval: "all" }, "VALID_ROWS_LOAD");
  assert.equal(mountedStore().storedSetting("review-policy")!.version, 2);
});

test("no core route writes a setting or the change log: the Admin's POST, PUT and DELETE are 404 or 405, with nothing written (D-12)", async () => {
  const h = await harnessPromise;
  const written = await send(h, h.identities.admin, REVIEW_POLICY, put({ value: { schemaVersion: 1, peerApproval: "high" }, expectedVersion: 0, reason: REASON }));
  assert.equal(written.status, 200, written.text.slice(0, 300));
  const changeId = String(((await storedRows(h)).changes[0] as Json).documentId);
  const before = await everything(h);
  const probes: Array<[string, string]> = [
    ["POST", "/api/csrm-configuration-changes"],
    ["PUT", `/api/csrm-configuration-changes/${changeId}`],
    ["DELETE", `/api/csrm-configuration-changes/${changeId}`],
    ["POST", "/api/csrm-configuration-settings"],
  ];
  for (const [method, probePath] of probes) {
    const reply = await send(h, h.identities.admin, probePath, {
      method, ...(method === "DELETE" ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { key: "review-policy", value: { schemaVersion: 1, peerApproval: "off" }, version: 9 } }) }),
    });
    // No route is mounted: Koa's router answers 404, or 405 where another type's method set covers the path shape (22-03's probe).
    assert.ok(reply.status === 404 || reply.status === 405, `CORE_ROUTE_ANSWERED_${method}_${probePath}_${reply.status}`);
  }
  assert.deepEqual(await everything(h), before, "CORE_ROUTE_WROTE");
});

/*
 * Phase 22 (22-06; D-10, D-13; B-W3): the configuration points read the store, so the Admin's scale is the one the
 * analyst detail publishes and every risk write derives under, from the next act. The test restores the setting in its
 * own teardown (the rows deleted and the store emptied, as a fresh database reads).
 */
test("the Admin's bands and description reach Bob's analyst detail and the next risk write derives under them (D-10, D-13)", async () => {
  const h = await harnessPromise;
  try {
    const fixture = await h.seedUatALikeRequest("CONFIG-SCALE");
    const { assessmentId } = await h.runAssessmentDraftJobFixture(fixture.questionnaireId, h.users.analyst);
    const riskId = await h.createRiskRegisterFixture(assessmentId, {
      riskNumber: "RSK-CONFIG-001",
      riskStatement: "Configuration scale risk",
      residualLikelihood: "Unlikely",
      highestResidualConsequence: "Minor",
      residualRating: "Low",
    });
    const detailPath = `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
    const before = await send(h, h.identities.analyst, detailPath);
    assert.equal(before.status, 200, before.text.slice(0, 300));
    assert.deepEqual((dataOf(before).riskScale as Json).bands, [
      { rating: "Low", minScore: 1, maxScore: 4 }, { rating: "Moderate", minScore: 5, maxScore: 9 },
      { rating: "High", minScore: 10, maxScore: 16 }, { rating: "Critical", minScore: 20, maxScore: 25 },
    ], "DEFAULT_BANDS_BEFORE_THE_CHANGE");

    const fresh = await send(h, h.identities.admin, `${SETTINGS}/risk-scale`);
    assert.equal(fresh.status, 200, fresh.text.slice(0, 300));
    const value = dataOf(fresh).value as Json;
    const likely = "Expected within the next year in this sector.";
    const changed = await send(h, h.identities.admin, `${SETTINGS}/risk-scale`, put({
      value: { ...value, bands: { lowMax: 4, moderateMax: 8, highMax: 12 }, likelihoodDescriptions: { ...(value.likelihoodDescriptions as Json), Likely: likely } },
      expectedVersion: 0,
      reason: "Risk Committee 2026-12-01: tighter bands",
    }));
    assert.equal(changed.status, 200, changed.text.slice(0, 300));

    const after = await send(h, h.identities.analyst, detailPath);
    assert.equal(after.status, 200, after.text.slice(0, 300));
    const scale = dataOf(after).riskScale as Json;
    assert.deepEqual(scale.bands, [
      { rating: "Low", minScore: 1, maxScore: 4 }, { rating: "Moderate", minScore: 5, maxScore: 8 },
      { rating: "High", minScore: 9, maxScore: 12 }, { rating: "Critical", minScore: 15, maxScore: 25 },
    ], "THE_ADMINS_BANDS_PUBLISHED");
    assert.equal((scale.likelihoods as Json[]).find((entry) => entry.label === "Likely")?.description, likely, "THE_ADMINS_DESCRIPTION_PUBLISHED");

    const patched = await send(h, h.identities.analyst, `/api/v1/risks/${encodeURIComponent(riskId)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ residualLikelihood: "Possible", highestResidualConsequence: "Moderate" }),
    });
    assert.equal(patched.status, 200, patched.text.slice(0, 300));
    const risk = await h.getRisk(riskId);
    assert.ok(risk, "RISK_MISSING");
    assert.equal(risk.residualRating, "High", "DERIVED_UNDER_THE_ADMINS_BANDS");
  } finally {
    await h.withBackendFixture(async (backend) => {
      await rowsOf(backend, CHANGE_UID).deleteMany({ where: {} });
      await rowsOf(backend, SETTING_UID).deleteMany({ where: {} });
    });
    mountedStore().resetConfigurationStore();
  }
});
