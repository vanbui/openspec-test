import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import type { Core } from "@strapi/strapi";
import type { createIdentityService } from "../src/iam/identity/identity-service";
import type { SourcePrincipal } from "../src/iam/identity/source-principal";
import { FAKE_KEYCLOAK_CLIENT_ID, FAKE_KEYCLOAK_CLIENT_SECRET, FAKE_KEYCLOAK_REALM, startFakeKeycloakServer } from "./helpers/fake-keycloak-server";
import { parseDeactivationPayload, claimDueDeactivation, completeClaim, retryClaim, cancelClaim, renewClaim, retryDelayMs } from "../src/iam/keycloak-sync/outbox";
import { runOneDeactivation, startKeycloakSyncWorker, stopKeycloakSyncWorker } from "../src/iam/keycloak-sync/worker";
import { readKeycloakSyncConfig } from "../src/iam/keycloak-sync/config";
import { withIdentityUserLock } from "../src/iam/identity/user-lock";
import { FIXTURE_APPLICATION_SLUGS, roleOwnership } from "./helpers/lms-application-role-fixtures";
import { bootPlatformJobRuntime } from "./helpers/platform-job-runtime";
import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import { createIamJobRegistry, type KeycloakHandlerDependencies } from "../src/iam/keycloak-sync/job-handler";
import { createJobRunner, type JobRunnerSeams } from "../src/platform/jobs/runner";
import { readJobRunnerConfig } from "../src/platform/jobs/config";
import { startJobWorker } from "../src/platform/jobs/lifecycle";
import { createJobTransitions, type JobAuthority } from "../src/platform/jobs/transitions";
import { scopedJobDedupeKey } from "../src/platform/jobs/contracts";
import { jobDatabaseLayout } from "../src/platform/jobs/database-invariants";
import { compileBackendOnce } from "./helpers/backend-build";

const USER = "api::idambox-user.idambox-user";
const JOB = "api::idambox-job.idambox-job";
const appDir = path.resolve(__dirname, "../../..");
const fixtureDir = path.join(appDir, ".tmp", `iam-sync-${process.pid}`);
const environment = {
  ENV_PATH: path.join(fixtureDir, "no-env"),
  APP_KEYS: "sync-1,sync-2", ADMIN_JWT_SECRET: "sync-admin", API_TOKEN_SALT: "sync-api",
  TRANSFER_TOKEN_SALT: "sync-transfer", ENCRYPTION_KEY: "sync-encryption", JWT_SECRET: "sync-jwt",
  DATABASE_CLIENT: "sqlite", DATABASE_FILENAME: path.relative(appDir, path.join(fixtureDir, "sync.sqlite")),
  IDAMBOX_SEED_CSRM: "false", IDAMBOX_SEED_CORE: "false", IDAMBOX_SEED_IAM: "false",
  IDAMBOX_KEYCLOAK_PROVISIONING: "false", IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION: "false",
  STRAPI_DISABLE_UPDATE_NOTIFICATION: "true", IDAMBOX_PRIVATE_STORAGE: "local",
  IDAMBOX_PRIVATE_LOCAL_DIR: path.join(fixtureDir, "attachments"), CSRM_ATTACHMENT_SCANNER: "development",
  NODE_ENV: "development", CSRM_ENVIRONMENT: "development",
};
const saved = new Map(Object.keys(environment).map((key) => [key, process.env[key]]));
let strapi: Core.Strapi;
let service: ReturnType<typeof createIdentityService>;
let principal: SourcePrincipal;
let remote: Awaited<ReturnType<typeof startFakeKeycloakServer>>;
let provisioning = false;
let failQueue = false;
let sawPersistedInactive = false;
let remoteClosed = false;
let legacyDocumentId: string;
let watchedReactivation: string | undefined;
let reactivationSawCancelled = false;
const dto = (name: string) => ({ username: name, email: `${name}@sync.test`, displayName: name,
  accountStatus: "active" as const, sourceExternalId: name });
function value<T>(outcome: { ok: true; value: T } | { ok: false; code: string }): T {
  assert.ok(outcome.ok, JSON.stringify(outcome)); return outcome.value;
}
function work(documentId: string) {
  return strapi.documents(JOB).findFirst({ filters: { application: "iam", type: "keycloak-sync", userDocumentId: documentId }, populate: { idamboxUser: true } }).then(row => {
    if (!row) return row;
    const payload = parseDeactivationPayload(row.payload);
    return { ...row, externalSubject: payload.externalSubject, operation: payload.operation };
  });
}
describe("retained identity synchronization", () => {
  before(async () => {
    Object.assign(process.env, environment);
    await mkdir(fixtureDir, { recursive: true });
    remote = await startFakeKeycloakServer();
    const runtime = require("@strapi/strapi") as typeof import("@strapi/strapi");
    const compiled = await compileBackendOnce(appDir, runtime.compileStrapi);
    assert.ok(compiled.distDir);
    strapi = await runtime.createStrapi(compiled).load(); strapi.cron?.destroy();
    const application = await strapi.documents("api::application.application").create({ data: { name: "IdamBox IAM", slug: FIXTURE_APPLICATION_SLUGS.iam, applicationStatus: "active" } });
    const fn = await strapi.documents("api::function.function").create({ data: { name: "Identity Provisioning", application: application.documentId } });
    await strapi.documents("api::role.role").create({ data: { ...roleOwnership(strapi, application.documentId), name: "Identity Provisioning", functions: [fn.documentId] } });
    const { registerIdentitySource } = require(path.join(compiled.distDir, "src/iam/identity/source-registration")) as typeof import("../src/iam/identity/source-registration");
    const { resolveSourcePrincipal } = require(path.join(compiled.distDir, "src/iam/identity/source-principal")) as typeof import("../src/iam/identity/source-principal");
    const source = await registerIdentitySource(strapi, { name: "HR", username: "hr-service", email: "service@sync.test", displayName: "HR" });
    const resolved = await resolveSourcePrincipal(strapi, source.documentId); assert.ok(resolved); principal = resolved;
    service = (require(path.join(compiled.distDir, "src/iam/identity/identity-service")) as typeof import("../src/iam/identity/identity-service")).createIdentityService(strapi);
    const { createIdamboxUserProvisioningMiddleware } = require(path.join(compiled.distDir, "src/keycloak/register-idambox-user-provisioning")) as typeof import("../src/keycloak/register-idambox-user-provisioning");
    const { KeycloakAdminClient } = require(path.join(compiled.distDir, "src/keycloak/admin-client")) as typeof import("../src/keycloak/admin-client");
    const middleware = createIdamboxUserProvisioningMiddleware(strapi, new KeycloakAdminClient({ baseUrl: remote.baseUrl,
      realm: FAKE_KEYCLOAK_REALM, adminClientId: FAKE_KEYCLOAK_CLIENT_ID, adminClientSecret: FAKE_KEYCLOAK_CLIENT_SECRET, requestTimeoutMs: 2000 }));
    strapi.documents.use((context, next) => provisioning ? middleware(context, next) : next());
    strapi.documents.use(async (context, next) => {
      const params = context.params as { documentId?: string; data?: Record<string, unknown> };
      if (context.uid === USER && context.action === "update" && params.documentId === watchedReactivation && params.data?.accountStatus === "active") {
        reactivationSawCancelled = (await work(params.documentId!))?.status === "cancelled";
      }
      if (failQueue && context.uid === JOB && ["create", "update"].includes(context.action)) {
        const id = (context.params as { data: { userDocumentId?: string } }).data.userDocumentId;
        const user = await strapi.documents(USER).findOne({ documentId: id! });
        sawPersistedInactive = user?.accountStatus === "inactive";
        throw new Error("TEST_QUEUE_FAILURE");
      }
      return next();
    });
  });
  after(async () => {
    await strapi?.destroy(); if (!remoteClosed) await remote?.close(); await rm(fixtureDir, { recursive: true, force: true });
    for (const [key, old] of saved) { if (old === undefined) delete process.env[key]; else process.env[key] = old; }
  });

  test("off mode preserves legacy password processing, ownership and durable subjectless enqueue", async () => {
    const user = await strapi.documents(USER).create({ data: { username: "legacy", email: "legacy@sync.test", displayName: "Legacy", accountStatus: "active", protected: false, password: "legacy-password" } as never });
    assert.match(String(user.password), /^\$2/);
    legacyDocumentId = user.documentId;
    await assert.rejects(strapi.documents(USER).update({ documentId: user.documentId, data: { password: "short" } }));
    await strapi.documents(USER).update({ documentId: user.documentId, data: { accountStatus: "inactive" } });
    const row = await work(user.documentId); assert.ok(row);
    assert.equal(row.externalSubject, null); assert.equal(row.idamboxUser?.documentId, user.documentId);
    assert.equal(row.generation, 1); assert.equal(row.status, "pending");
    await assert.rejects(strapi.documents(USER).delete({ documentId: user.documentId }), /IAM_IDENTITY_FORBIDDEN/);
    assert.equal((await work(user.documentId))?.idamboxUser?.documentId, user.documentId);
    const owned = value(await service.createFromSource(principal, dto("off-owned")));
    await assert.rejects(strapi.documents(USER).update({ documentId: owned.documentId, data: { department: "Forbidden" } }), /IAM_IDENTITY_FORBIDDEN/);
    value(await service.deactivateFromSource(principal, owned.documentId));
    assert.ok(await work(owned.documentId)); assert.equal(remote.requests.length, 0);
  });

  test("enabled inactive legacy writes clear retained credentials through Document Service without adopting a remote user", async () => {
    provisioning = true;
    const calls = remote.requests.length;
    await strapi.documents(USER).update({ documentId: legacyDocumentId, data: { displayName: "Legacy inactive", password: "transient-password" } });
    const user = await strapi.documents(USER).findOne({ documentId: legacyDocumentId });
    assert.equal(user?.password, null); assert.equal(user?.externalSubject, null);
    assert.equal((await work(legacyDocumentId))?.externalSubject, null);
    assert.equal(remote.requests.length, calls);
  });

  test("existing inactive full replacements commit HR edits with zero remote calls and replay retains backoff", async () => {
    provisioning = true;
    const user = value(await service.createFromSource(principal, dto("leaver")));
    const linked = await strapi.documents(USER).findOne({ documentId: user.documentId }); assert.ok(linked?.externalSubject);
    const calls = remote.requests.length;
    value(await service.replaceFromSource(principal, user.documentId, { ...dto("leaver"), accountStatus: "inactive", department: "Moved" }));
    const row = await work(user.documentId); assert.ok(row);
    assert.equal(remote.requests.length, calls);
    assert.equal(row.externalSubject, linked.externalSubject); assert.equal(row.idamboxUser?.documentId, user.documentId);
    assert.equal(row.operation, "disableAndEndSessions"); assert.equal(row.generation, 1);
    const nextAttemptAt = "2099-01-01T00:00:00.000Z";
    await strapi.documents(JOB).update({ documentId: row.documentId, data: { attempts: 4, nextAttemptAt, lastErrorCode: "KEYCLOAK_UNAVAILABLE" } });
    value(await service.replaceFromSource(principal, user.documentId, { ...dto("leaver"), accountStatus: "inactive", department: "Again" }));
    const replay = await work(user.documentId); assert.ok(replay);
    assert.equal(replay.documentId, row.documentId); assert.equal(replay.generation, 1); assert.equal(replay.attempts, 4);
    assert.equal(replay.nextAttemptAt, nextAttemptAt); assert.equal(replay.lastErrorCode, "KEYCLOAK_UNAVAILABLE");
    assert.equal(remote.requests.length, calls);
    assert.equal((await strapi.documents(USER).findOne({ documentId: user.documentId }))?.department, "Again");
  });

  test("queue failure after persistence rolls back user HR fields, tombstone and first enqueue", async () => {
    const user = value(await service.createFromSource(principal, dto("queue-fault")));
    const original = await strapi.documents(USER).findOne({ documentId: user.documentId });
    const calls = remote.requests.length;
    failQueue = true; sawPersistedInactive = false;
    try {
      await assert.rejects(service.replaceFromSource(principal, user.documentId, { ...dto("queue-fault"), accountStatus: "inactive", department: "Lost" }), /TEST_QUEUE_FAILURE/);
      assert.equal(sawPersistedInactive, true);
      assert.deepEqual(await strapi.documents(USER).findOne({ documentId: user.documentId }), original);
      sawPersistedInactive = false;
      await assert.rejects(service.deactivateFromSource(principal, user.documentId, true), /TEST_QUEUE_FAILURE/);
      assert.equal(sawPersistedInactive, true);
    } finally { failQueue = false; }
    assert.deepEqual(await strapi.documents(USER).findOne({ documentId: user.documentId }), original);
    assert.equal(await work(user.documentId), null); assert.equal(remote.requests.length, calls);
  });

  test("blocking reactivation cancels old leases, failed enable rolls back and second deactivation rearms one generation", async () => {
    const user = value(await service.createFromSource(principal, dto("reactivate")));
    value(await service.deactivateFromSource(principal, user.documentId));
    const row = await work(user.documentId); assert.ok(row);
    await strapi.documents(JOB).update({ documentId: row.documentId, data: { status: "processing", attempts: 7,
      leaseOwner: "00000000-0000-0000-0000-000000000001", leaseExpiresAt: "2099-01-01T00:00:00.000Z" } });
    const old = await work(user.documentId);
    watchedReactivation = user.documentId; reactivationSawCancelled = false;
    remote.failNext("PUT /admin", { status: 503 });
    assert.equal((await service.patchFromSource(principal, user.documentId, { accountStatus: "active" })).ok, false);
    assert.equal(reactivationSawCancelled, true, "cancellation precedes the blocking enable inside its transaction");
    assert.equal((await strapi.documents(USER).findOne({ documentId: user.documentId }))?.accountStatus, "inactive");
    assert.deepEqual(await work(user.documentId), old);
    value(await service.patchFromSource(principal, user.documentId, { accountStatus: "active" }));
    watchedReactivation = undefined;
    const cancelled = await work(user.documentId); assert.ok(cancelled);
    assert.equal(cancelled.status, "cancelled"); assert.equal(cancelled.generation, 1);
    assert.equal(cancelled.leaseOwner, null); assert.equal(cancelled.leaseExpiresAt, null);
    const calls = remote.requests.length;
    await strapi.documents(USER).update({ documentId: user.documentId, data: { roles: [] } });
    value(await service.patchFromSource(principal, user.documentId, { department: "Nonmirrored" }));
    assert.equal(remote.requests.length, calls, "linked roles-only writes skip remote work");
    value(await service.deactivateFromSource(principal, user.documentId));
    const second = await work(user.documentId); assert.ok(second);
    assert.equal(second.documentId, row.documentId); assert.equal(second.generation, 2);
    assert.equal(second.status, "pending"); assert.equal(second.attempts, 0); assert.equal(second.lastErrorCode, null);
    assert.equal(second.leaseOwner, null); assert.equal(second.completedAt, null); assert.equal(remote.requests.length, calls);
  });

  test("inactive replay repairs missing work, retains completed work and rejects generation overflow atomically", async () => {
    const user = value(await service.createFromSource(principal, dto("repair")));
    value(await service.deactivateFromSource(principal, user.documentId));
    const first = await work(user.documentId); assert.ok(first);
    await strapi.documents(JOB).delete({ documentId: first.documentId });
    const calls = remote.requests.length;
    value(await service.patchFromSource(principal, user.documentId, { department: "Repair" }));
    const repaired = await work(user.documentId); assert.ok(repaired);
    await strapi.documents(JOB).update({ documentId: repaired.documentId, data: { status: "completed", completedAt: "2026-10-14T00:00:00.000Z", attempts: 3 } });
    value(await service.deactivateFromSource(principal, user.documentId));
    assert.equal((await work(user.documentId))?.status, "completed");
    assert.equal((await work(user.documentId))?.attempts, 3); assert.equal(remote.requests.length, calls);
    value(await service.patchFromSource(principal, user.documentId, { accountStatus: "active" }));
    await strapi.documents(JOB).update({ documentId: repaired.documentId, data: { generation: 2147483647 } });
    await assert.rejects(service.deactivateFromSource(principal, user.documentId), /IAM_OUTBOX_GENERATION_OVERFLOW/);
    assert.equal((await strapi.documents(USER).findOne({ documentId: user.documentId }))?.accountStatus, "active");
    assert.equal((await work(user.documentId))?.generation, 2147483647);
  });

  test("inactive creates still block and registered source services remain bearer-only", async () => {
    remote.failNext("POST /admin", { status: 503 });
    assert.equal((await service.createFromSource(principal, { ...dto("inactive-create"), accountStatus: "inactive" })).ok, false);
    assert.equal(await strapi.documents(USER).findFirst({ filters: { username: "inactive-create" } }), null);
    const calls = remote.requests.length;
    await strapi.documents(USER).update({ documentId: principal.serviceUserDocumentId, data: { displayName: "HR updated" } });
    assert.equal(remote.requests.length, calls);
  });

  function syncEnvironment(extra: Record<string, string | undefined> = {}) {
    return { IDAMBOX_KEYCLOAK_PROVISIONING: "true", KEYCLOAK_BASE_URL: remote.baseUrl, KEYCLOAK_REALM: FAKE_KEYCLOAK_REALM,
      KEYCLOAK_ADMIN_CLIENT_ID: FAKE_KEYCLOAK_CLIENT_ID, KEYCLOAK_ADMIN_CLIENT_SECRET: FAKE_KEYCLOAK_CLIENT_SECRET, ...extra };
  }
  function syncConfig() { const config = readKeycloakSyncConfig(syncEnvironment()); assert.ok(config); return config; }
  async function isolateQueue() {
    for (const row of await strapi.documents(JOB).findMany()) {
      if (row.status === "pending" || row.status === "processing") {
        await strapi.documents(JOB).update({ documentId: row.documentId,
          data: { status: "pending", nextAttemptAt: "2099-01-01T00:00:00.000Z" } });
      }
    }
  }
  async function leaver(name: string) {
    await isolateQueue(); provisioning = true;
    const user = value(await service.createFromSource(principal, dto(name)));
    value(await service.deactivateFromSource(principal, user.documentId));
    const stored = await strapi.documents(USER).findOne({ documentId: user.documentId }); assert.ok(stored?.externalSubject);
    remote.sessions.set(stored.externalSubject, new Set(["live-session"]));
    return { ...user, subject: stored.externalSubject };
  }
  function latch() {
    let release!: () => void;
    const promise = new Promise<void>((resolve) => { release = resolve; });
    return { promise, release };
  }

  test("worker config defaults, safe bounds, off-mode inertness and bounded full-jitter backoff", async () => {
    const config = syncConfig(); assert.equal(config.pollMs, 5000); assert.equal(config.leaseMs, 60000); assert.equal(config.attemptMs, 30000);
    for (const extra of [{ KEYCLOAK_REQUEST_TIMEOUT_MS: "5001" }, { IDAMBOX_KEYCLOAK_SYNC_ATTEMPT_MS: "30001" },
      { IDAMBOX_KEYCLOAK_SYNC_LEASE_MS: "31000" }, { IDAMBOX_KEYCLOAK_SYNC_POLL_MS: "0" }, { IDAMBOX_KEYCLOAK_SYNC_LEASE_MS: "NaN" }]) {
      assert.throws(() => readKeycloakSyncConfig(syncEnvironment(extra)));
    }
    assert.equal(retryDelayMs(1, () => 0), 0); assert.equal(retryDelayMs(2, () => 1), 2000);
    assert.equal(retryDelayMs(100, () => 0), 0); assert.equal(retryDelayMs(100, () => 1), 3600000);
    assert.throws(() => retryDelayMs(2147483647, () => 0), /JOB_ATTEMPTS_INVALID/);
    await isolateQueue(); const rows = await strapi.documents(JOB).findMany(); const requests = remote.requests.length;
    for (const env of [{}, { IDAMBOX_KEYCLOAK_PROVISIONING: "false", IDAMBOX_KEYCLOAK_SYNC_POLL_MS: "invalid" }]) {
      startKeycloakSyncWorker(strapi, env, { client: { disableUser: async () => assert.fail("off-mode client"), endUserSessions: async () => assert.fail("off-mode client") } });
      await stopKeycloakSyncWorker(strapi);
    }
    assert.deepEqual(await strapi.documents(JOB).findMany(), rows); assert.equal(remote.requests.length, requests);
  });

  test("simultaneous polls have one lease winner; expired restart and every stale transition are fenced", async () => {
    const user = await leaver("lease-winner");
    const claims = await Promise.all([claimDueDeactivation(strapi), claimDueDeactivation(strapi)]);
    assert.equal(claims.filter(Boolean).length, 1); const first = claims.find((claim) => claim !== null)!;
    assert.equal(first.userDocumentId, user.documentId); assert.equal(first.attempts, 1);
    const row = await work(user.documentId); assert.ok(row);
    await strapi.documents(JOB).update({ documentId: row.documentId, data: { leaseExpiresAt: "2000-01-01T00:00:00.000Z" } });
    const second = await claimDueDeactivation(strapi); assert.ok(second); assert.notEqual(second.leaseOwner, first.leaseOwner); assert.equal(second.attempts, 2);
    await withIdentityUserLock(strapi, user.documentId, async (trx) => {
      for (const stale of [first, { ...second, generation: second.generation + 1 }]) {
        assert.equal(await completeClaim(strapi, trx, stale), false);
        assert.equal(await retryClaim(strapi, trx, stale, "KEYCLOAK_AUTH"), false);
        assert.equal(await cancelClaim(strapi, trx, stale), false);
        assert.equal(await renewClaim(strapi, trx, stale, 60000), false);
      }
      assert.equal(await renewClaim(strapi, trx, second, 60000), true);
      assert.equal(await retryClaim(strapi, trx, second, "KEYCLOAK_AUTH", () => 0), true);
    });
    assert.equal((await work(user.documentId))?.lastErrorCode, "KEYCLOAK_AUTH");
  });

  test("partial disable/logout retries the complete pair with preserved backoff and real session termination", async () => {
    const user = await leaver("worker-partial");
    remote.failNext(`POST /admin/realms/idambox/users/${user.subject}/logout`, { status: 503, body: "private-remote-body" });
    await runOneDeactivation(strapi, syncConfig(), { random: () => 1 });
    const pending = await work(user.documentId); assert.ok(pending);
    assert.equal(pending.status, "pending"); assert.equal(pending.attempts, 1); assert.equal(pending.lastErrorCode, "KEYCLOAK_UNAVAILABLE");
    assert.equal(remote.users.get(user.subject)?.enabled, false); assert.equal(remote.sessions.get(user.subject)?.size, 1);
    const retryAt = pending.nextAttemptAt;
    value(await service.deactivateFromSource(principal, user.documentId)); assert.equal((await work(user.documentId))?.nextAttemptAt, retryAt);
    assert.equal(await runOneDeactivation(strapi, syncConfig()), false);
    await strapi.documents(JOB).update({ documentId: pending.documentId, data: { nextAttemptAt: "2000-01-01T00:00:00.000Z" } });
    const before = remote.adminRequests().length;
    await runOneDeactivation(strapi, syncConfig());
    assert.deepEqual(remote.adminRequests().slice(before).map((r) => r.method), ["PUT", "POST"]);
    assert.equal(remote.sessions.has(user.subject), false); const done = await work(user.documentId);
    assert.equal(done?.status, "completed"); assert.equal(done?.attempts, 2); assert.ok(done?.completedAt); assert.equal(done?.lastErrorCode, null);
  });

  test("subjectless completion never invokes a client; crash after remote success replays both operations", async () => {
    await isolateQueue(); provisioning = false;
    const manual = await strapi.documents(USER).create({ data: { username: "no-subject", email: "no-subject@sync.test", displayName: "No subject", accountStatus: "active", protected: false } as never });
    await strapi.documents(USER).update({ documentId: manual.documentId, data: { accountStatus: "inactive" } });
    const before = remote.requests.length;
    await runOneDeactivation(strapi, syncConfig(), { client: { disableUser: async () => assert.fail("no subject"), endUserSessions: async () => assert.fail("no subject") } });
    assert.equal((await work(manual.documentId))?.status, "completed"); assert.equal(remote.requests.length, before);
    const user = await leaver("crash-replay"); const claim = await claimDueDeactivation(strapi); assert.ok(claim);
    const { KeycloakAdminClient } = require("../src/keycloak/admin-client") as typeof import("../src/keycloak/admin-client");
    const client = new KeycloakAdminClient(syncConfig().client);
    await client.disableUser(user.subject); await client.endUserSessions(user.subject);
    // Simulate death before acknowledgement, then a later process observes the expired lease.
    const row = await work(user.documentId); assert.ok(row);
    await strapi.documents(JOB).update({ documentId: row.documentId, data: { leaseExpiresAt: "2000-01-01T00:00:00.000Z" } });
    const calls = remote.adminRequests().length; await runOneDeactivation(strapi, syncConfig());
    assert.deepEqual(remote.adminRequests().slice(calls).map((r) => r.method), ["PUT", "POST"]);
    assert.equal((await work(user.documentId))?.status, "completed");
  });

  // The approved transition record replaces indefinite retry: bounded attempts end in persistent dead-letter (ADR 0008).
  test("authentication failures retry with capped backoff and closed error codes, then dead-letter on exhaustion", async () => {
    const user = await leaver("auth-retry"); const row = await work(user.documentId); assert.ok(row);
    assert.equal(row.maxAttempts, 10);
    await strapi.documents(JOB).update({ documentId: row.documentId, data: { attempts: 7 } });
    remote.failNext(`PUT /admin/realms/idambox/users/${user.subject}`, { status: 403, body: "private credential personal@example.test" });
    await runOneDeactivation(strapi, syncConfig(), { random: () => 0.5 });
    const pending = await work(user.documentId); assert.ok(pending);
    assert.equal(pending.status, "pending"); assert.equal(pending.attempts, 8); assert.equal(pending.lastErrorCode, "KEYCLOAK_AUTH");
    // Full jitter on the eighth attempt: floor(0.5 * min(3600000, 1000 * 2^7)) = 64000 ms.
    const delay = new Date(pending.nextAttemptAt!).getTime() - Date.now(); assert.ok(delay > 54000 && delay <= 65000);

    await strapi.documents(JOB).update({ documentId: row.documentId, data: { attempts: 9, nextAttemptAt: "2000-01-01T00:00:00.000Z" } });
    remote.failNext(`PUT /admin/realms/idambox/users/${user.subject}`, { status: 403, body: "private credential personal@example.test" });
    await runOneDeactivation(strapi, syncConfig(), { random: () => 0.5 });
    const exhausted = await work(user.documentId); assert.ok(exhausted);
    assert.equal(exhausted.status, "dead-letter"); assert.equal(exhausted.attempts, 10); assert.equal(exhausted.lastErrorCode, "KEYCLOAK_AUTH");
    assert.ok(exhausted.completedAt); assert.equal(exhausted.leaseOwner ?? null, null);
    assert.doesNotMatch(JSON.stringify(exhausted), /private credential|personal@example\.test/);

    // Dead-letter is persistent: no automatic retry and no further remote call.
    const calls = remote.adminRequests().length;
    assert.equal(await runOneDeactivation(strapi, syncConfig()), false);
    assert.equal(remote.adminRequests().length, calls); assert.equal((await work(user.documentId))?.status, "dead-letter");
  });

  test("reactivation before worker lock cancels stale delivery; a later deactivation increments generation", async () => {
    const user = await leaver("before-lock"); const arrived = latch(); const release = latch();
    const execution = runOneDeactivation(strapi, syncConfig(), { afterClaim: async () => { arrived.release(); await release.promise; } });
    await arrived.promise;
    try { value(await service.patchFromSource(principal, user.documentId, { accountStatus: "active" })); }
    finally { release.release(); }
    const calls = remote.adminRequests().length; await execution;
    assert.equal(remote.adminRequests().length, calls); assert.equal((await work(user.documentId))?.status, "cancelled");
    const cancelled = await work(user.documentId); assert.ok(cancelled);
    // A generic claim also advances the fencing generation; the new intent advances it once more.
    assert.equal(cancelled.generation, 2);
    value(await service.deactivateFromSource(principal, user.documentId));
    assert.equal((await work(user.documentId))?.generation, cancelled.generation! + 1);
    await runOneDeactivation(strapi, syncConfig()); assert.equal((await work(user.documentId))?.status, "completed");
  });

  test("reactivation after worker lock waits for disable/logout acknowledgement, then enables", async () => {
    const user = await leaver("after-lock"); const barrier = remote.holdNext(`PUT /admin/realms/idambox/users/${user.subject}`);
    const execution = runOneDeactivation(strapi, syncConfig()); await barrier.entered;
    let settled = false;
    const reactivation = service.patchFromSource(principal, user.documentId, { accountStatus: "active" }).then((result) => { settled = true; return result; });
    try {
      await new Promise((resolve) => setTimeout(resolve, 30)); assert.equal(settled, false);
    } finally { barrier.release(); }
    await execution; value(await reactivation);
    assert.equal(remote.users.get(user.subject)?.enabled, true); assert.equal(remote.sessions.has(user.subject), false);
    assert.equal((await strapi.documents(USER).findOne({ documentId: user.documentId }))?.accountStatus, "active");
  });

  test("expired claim waiting for the user lock cannot execute or acknowledge", async () => {
    const user = await leaver("expired-before-lock"); let claimId: number | undefined;
    const calls = remote.requests.length;
    await runOneDeactivation(strapi, syncConfig(), { afterClaim: async (claim) => {
      claimId = claim.id; const row = await work(user.documentId); assert.ok(row);
      await strapi.documents(JOB).update({ documentId: row.documentId, data: { leaseExpiresAt: "2000-01-01T00:00:00.000Z" } });
    } });
    assert.ok(claimId); assert.equal(remote.requests.length, calls); assert.equal((await work(user.documentId))?.status, "processing");
  });

  test("poller start is per-instance; shutdown aborts in-flight calls, retains recoverable lease and removes timers", async () => {
    const user = await leaver("shutdown"); const barrier = remote.holdNext(`PUT /admin/realms/idambox/users/${user.subject}`);
    startKeycloakSyncWorker(strapi, syncEnvironment({ IDAMBOX_KEYCLOAK_SYNC_POLL_MS: "10" }));
    startKeycloakSyncWorker(strapi, syncEnvironment({ IDAMBOX_KEYCLOAK_SYNC_POLL_MS: "10" }));
    await barrier.entered; const started = Date.now();
    try { await stopKeycloakSyncWorker(strapi); assert.ok(Date.now() - started < 1500); }
    finally { barrier.release(); }
    const pending = await work(user.documentId); assert.equal(pending?.status, "processing"); assert.ok(pending?.leaseOwner);
    await strapi.documents(JOB).update({ documentId: pending!.documentId, data: { leaseExpiresAt: "2000-01-01T00:00:00.000Z" } });
    await runOneDeactivation(strapi, syncConfig());
    assert.equal((await work(user.documentId))?.status, "completed");
    const calls = remote.requests.length; await new Promise((resolve) => setTimeout(resolve, 40)); assert.equal(remote.requests.length, calls);
    await stopKeycloakSyncWorker(strapi);
  });

  test("existing inactive PUT commits even when the remote server is unreachable", async () => {
    const user = value(await service.createFromSource(principal, dto("outage")));
    const calls = remote.requests.length;
    await remote.close(); remoteClosed = true;
    value(await service.replaceFromSource(principal, user.documentId, { ...dto("outage"), accountStatus: "inactive", department: "Leaver HR edit" }));
    value(await service.replaceFromSource(principal, user.documentId, { ...dto("outage"), accountStatus: "inactive", jobTitle: "Inactive replay" }));
    const stored = await strapi.documents(USER).findOne({ documentId: user.documentId });
    assert.equal(stored?.accountStatus, "inactive"); assert.equal(stored?.jobTitle, "Inactive replay");
    assert.ok(await work(user.documentId)); assert.equal(remote.requests.length, calls);
  });
});

for (const dialect of ["sqlite", "postgres"] as const) {
  test(`transactional identity intent and generic dispatch on ${dialect}`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured; evidence pending" : false,
    timeout: 600000,
  }, async (suite) => {
    // The retained suite's teardown restores the runner's NODE_ENV (usually unset); Strapi needs one to boot again.
    const priorNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    const runtime = await bootPlatformJobRuntime(dialect).catch((error: unknown) => {
      if (priorNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = priorNodeEnv;
      throw error;
    });
    const host = runtime.strapi as unknown as Core.Strapi;
    const runnerConfig = readJobRunnerConfig({});
    const handlerEnvironment = {
      IDAMBOX_KEYCLOAK_PROVISIONING: "true", KEYCLOAK_BASE_URL: "http://127.0.0.1:9999",
      KEYCLOAK_REALM: "fixture", KEYCLOAK_ADMIN_CLIENT_ID: "fixture", KEYCLOAK_ADMIN_CLIENT_SECRET: "fixture-secret",
      IDAMBOX_APP_LMS_ENABLED: "false", IDAMBOX_APP_CSRM_ENABLED: "false",
    };
    const handlerConfig = readKeycloakSyncConfig(handlerEnvironment); assert.ok(handlerConfig);
    const calls: Array<[string, string]> = [];
    let authority: JobAuthority | undefined;
    const client: NonNullable<KeycloakHandlerDependencies["client"]> = {
      disableUser: async (subject, options) => {
        assert.ok(subject);
        assert.ok(options?.signal); assert.equal(options.signal.aborted, false);
        assert.ok(options.deadline && options.deadline > Date.now());
        assert.ok(options.deadline - Date.now() <= Math.min(handlerConfig.attemptMs, runnerConfig.attemptMs));
        assert.equal(host.db.inTransaction(), true);
        assert.ok(authority);
        const current = await host.documents(JOB).findFirst({ filters: { id: authority.id } });
        assert.equal(current?.status, "processing"); assert.equal(current?.leaseOwner, authority.leaseOwner);
        assert.equal(current?.generation, authority.generation);
        calls.push(["disable", subject]);
      },
      endUserSessions: async (subject, options) => {
        assert.ok(subject);
        assert.ok(options?.signal); assert.equal(options.signal.aborted, false);
        assert.ok(options.deadline && options.deadline > Date.now());
        assert.ok(options.deadline - Date.now() <= Math.min(handlerConfig.attemptMs, runnerConfig.attemptMs));
        calls.push(["endSessions", subject]);
      },
    };
    const registry = createIamJobRegistry(host, handlerEnvironment, { client });
    const runner = (seams: JobRunnerSeams = {}) => createJobRunner(host, runnerConfig, registry, {
      afterClaim: async (job) => {
        assert.equal(host.db.inTransaction(), false, "claim commits before the identity lock");
        assert.ok(job.leaseOwner);
        authority = { id: job.id, generation: job.generation, leaseOwner: job.leaseOwner };
        await seams.afterClaim?.(job);
      },
    });
    const readWork = (documentId: string) => host.documents(JOB).findFirst({
      filters: { application: "iam", type: "keycloak-sync", dedupeKey: documentId }, populate: { idamboxUser: true },
    });
    const manualUser = (name: string) => host.documents(USER).create({ data: {
      username: name, email: `${name}@intent.test`, displayName: name, accountStatus: "active", protected: false,
      externalSubject: `subject-${name}`, grantsGeneration: 0,
    } });
    const disable = (documentId: string) => host.documents(USER).update({ documentId, data: { accountStatus: "inactive" } });
    const enable = (documentId: string) => host.documents(USER).update({ documentId, data: { accountStatus: "active" } });
    const clearJobs = async () => {
      for (const job of await host.documents(JOB).findMany()) await host.documents(JOB).delete({ documentId: job.documentId });
      calls.length = 0; authority = undefined;
    };
    try {
      await suite.test("Document Service disable commits one intent and bounded dispatch completes under its fence", async () => {
        const user = await manualUser("tracer");
        await host.db.transaction(async () => {
          await disable(user.documentId);
          assert.equal((await host.documents(USER).findOne({ documentId: user.documentId }))?.accountStatus, "inactive");
          const pending = await readWork(user.documentId); assert.ok(pending);
          assert.equal(pending.status, "pending"); assert.equal(pending.attempts, 0);
          assert.equal(pending.userDocumentId, user.documentId); assert.equal(pending.idamboxUser?.documentId, user.documentId);
          assert.equal(await host.documents(JOB).count({}), 1);
          assert.deepEqual(parseDeactivationPayload(pending.payload), {
            operation: "disableAndEndSessions", externalSubject: user.externalSubject,
            userDocumentId: user.documentId, generation: 1,
          });
          assert.deepEqual(calls, []);
        });
        assert.equal((await readWork(user.documentId))?.status, "pending");
        await runner().runOne();
        assert.deepEqual(calls, [["disable", user.externalSubject!], ["endSessions", user.externalSubject!]]);
        const completed = await readWork(user.documentId); assert.ok(completed); assert.ok(authority);
        assert.equal(completed.status, "completed"); assert.equal(completed.attempts, 1);
        assert.equal(completed.generation, authority.generation); assert.ok(completed.completedAt);
        assert.equal(completed.leaseOwner, null); assert.equal(completed.leaseExpiresAt, null);
        assert.deepEqual(await createJobTransitions(host).complete(authority), { status: "lost-authority" });
        assert.deepEqual(await runner().runOne(), { status: "idle" });
        assert.equal(calls.length, 2);
        await clearJobs();
      });
      await suite.test("rolling back a Document Service disable removes both the user write and the pending intent", async () => {
        const user = await manualUser("rollback");
        await assert.rejects(host.db.transaction(async () => {
          await disable(user.documentId);
          assert.equal((await readWork(user.documentId))?.status, "pending");
          assert.equal((await host.documents(USER).findOne({ documentId: user.documentId }))?.accountStatus, "inactive");
          throw new Error("TEST_IDENTITY_ROLLBACK");
        }), /TEST_IDENTITY_ROLLBACK/);
        const unchanged = await host.documents(USER).findOne({ documentId: user.documentId });
        assert.equal(unchanged?.accountStatus, "active"); assert.equal(unchanged?.grantsGeneration, 0);
        assert.equal(await readWork(user.documentId), null);
        assert.deepEqual(await runner().runOne(), { status: "idle" }); assert.deepEqual(calls, []);
      });
      await suite.test("reactivation cancels pending intent atomically; rollback restores both inactivity and pending work", async () => {
        const user = await manualUser("pending-cancel"); await disable(user.documentId);
        const pending = await readWork(user.documentId); assert.ok(pending);
        await assert.rejects(host.db.transaction(async () => {
          await enable(user.documentId);
          assert.equal((await host.documents(USER).findOne({ documentId: user.documentId }))?.accountStatus, "active");
          assert.equal((await readWork(user.documentId))?.status, "cancelled");
          throw new Error("TEST_ENABLE_ROLLBACK");
        }), /TEST_ENABLE_ROLLBACK/);
        assert.equal((await host.documents(USER).findOne({ documentId: user.documentId }))?.accountStatus, "inactive");
        assert.deepEqual(await readWork(user.documentId), pending);
        await host.db.transaction(async () => {
          await enable(user.documentId);
          assert.equal((await readWork(user.documentId))?.status, "cancelled");
        });
        assert.equal((await host.documents(USER).findOne({ documentId: user.documentId }))?.accountStatus, "active");
        assert.equal((await readWork(user.documentId))?.status, "cancelled");
        assert.deepEqual(await runner().runOne(), { status: "idle" }); assert.deepEqual(calls, []);
        await clearJobs();
      });
      await suite.test("reactivation after claim revokes authority before dispatch and refuses late completion", async () => {
        const user = await manualUser("claimed-cancel"); await disable(user.documentId);
        const result = await runner({ afterClaim: async (job) => {
          assert.equal((await readWork(user.documentId))?.status, "processing");
          await host.db.transaction(async () => {
            await enable(user.documentId);
            assert.equal((await readWork(user.documentId))?.status, "cancelled");
          });
          assert.ok(job.leaseOwner);
          assert.deepEqual(await createJobTransitions(host).complete({
            id: job.id, generation: job.generation, leaseOwner: job.leaseOwner,
          }), { status: "lost-authority" });
        } }).runOne();
        assert.deepEqual(result, { status: "lost-authority" });
        assert.equal((await host.documents(USER).findOne({ documentId: user.documentId }))?.accountStatus, "active");
        const cancelled = await readWork(user.documentId); assert.ok(cancelled);
        assert.equal(cancelled.status, "cancelled"); assert.equal(cancelled.leaseOwner, null); assert.ok(cancelled.completedAt);
        assert.deepEqual(await runner().runOne(), { status: "idle" }); assert.deepEqual(calls, []);
        await clearJobs();
      });
      for (const mismatch of ["subject", "grantsGeneration"] as const) {
        await suite.test(`${mismatch} change after enqueue cancels stale intent without contacting the old subject`, async () => {
          const user = await manualUser(`stale-${mismatch}`); await disable(user.documentId);
          const pending = await readWork(user.documentId); assert.ok(pending);
          if (mismatch === "subject") {
            const { runKeycloakLinkage } = require(path.join(appDir, "dist/src/iam/identity/write-context")) as typeof import("../src/iam/identity/write-context");
            await runKeycloakLinkage(host, user.documentId, "replacement-subject");
          } else {
            // Model a newer persisted grants version without re-enqueueing the old intent.
            const attribute = host.db.metadata.get(USER).attributes.grantsGeneration;
            assert.ok(attribute && "columnName" in attribute && attribute.columnName);
            const column = attribute.columnName;
            const layout = jobDatabaseLayout(host);
            await withIdentityUserLock(host, user.documentId, async (trx) => {
              await trx(layout.userTable).where(layout.userDocumentId, user.documentId).update({ [column]: 2 });
            });
          }
          assert.deepEqual(parseDeactivationPayload((await readWork(user.documentId))!.payload), parseDeactivationPayload(pending.payload));
          await runner().runOne();
          const cancelled = await readWork(user.documentId); assert.ok(cancelled);
          assert.equal(cancelled.status, "cancelled"); assert.equal(cancelled.leaseOwner, null); assert.ok(cancelled.completedAt);
          assert.deepEqual(calls, []);
          await clearJobs();
        });
      }
      for (const reference of ["userDocumentId", "idamboxUser"] as const) {
        for (const status of ["pending", "processing", "completed", "cancelled", "dead-letter"] as const) {
          await suite.test(`deletion refuses a ${status} job with only a ${reference} reference from another application`, async () => {
            const user = await manualUser(`delete-${reference}-${status}`);
            const dedupeKey = `${reference}-${status}`;
            // Deliberately incomplete binding: deletion must fail closed even before boot invariants diagnose it.
            const job = await host.documents(JOB).create({ data: {
              application: "lms", type: "reference-fixture", dedupeKey,
              scopedDedupeKey: scopedJobDedupeKey("lms", "reference-fixture", dedupeKey),
              payload: { fixture: true }, payloadVersion: 1, status, generation: 1,
              attempts: status === "dead-letter" ? 10 : status === "processing" ? 1 : 0, maxAttempts: 10,
              nextAttemptAt: "2000-01-01T00:00:00.000Z",
              ...(status === "processing" ? {
                leaseOwner: "bb97d694-7ae8-4ce4-9319-ff121d97581e", leaseExpiresAt: "2099-01-01T00:00:00.000Z",
              } : status === "pending" ? {} : { completedAt: "2026-01-01T00:00:00.000Z" }),
              [reference]: user.documentId,
            } });
            const stored = await host.documents(JOB).findOne({ documentId: job.documentId, populate: { idamboxUser: true } });
            assert.ok(stored);
            assert.equal(stored.userDocumentId ?? null, reference === "userDocumentId" ? user.documentId : null);
            assert.equal(stored.idamboxUser?.documentId ?? null, reference === "idamboxUser" ? user.documentId : null);
            await assert.rejects(host.documents(USER).delete({ documentId: user.documentId }), /IAM_IDENTITY_FORBIDDEN/);
            assert.ok(await host.documents(USER).findOne({ documentId: user.documentId }));
            assert.deepEqual(await host.documents(JOB).findOne({ documentId: job.documentId, populate: { idamboxUser: true } }), stored);
            await host.documents(JOB).delete({ documentId: job.documentId });
            await host.documents(USER).delete({ documentId: user.documentId });
            assert.equal(await host.documents(USER).findOne({ documentId: user.documentId }), null);
          });
        }
      }
      await suite.test("IAM revocation stays eligible and dispatches with both application flags disabled", async () => {
        assert.equal(process.env.IDAMBOX_APP_LMS_ENABLED, "false");
        assert.equal(process.env.IDAMBOX_APP_CSRM_ENABLED, "false");
        assert.equal(registry.resolve("iam", "keycloak-sync")?.eligible(), true);
        const user = await manualUser("apps-disabled"); await disable(user.documentId);
        await runner().runOne();
        assert.deepEqual(calls, [["disable", user.externalSubject!], ["endSessions", user.externalSubject!]]);
        assert.equal((await readWork(user.documentId))?.status, "completed");
        await clearJobs();
      });
      await suite.test("provisioning off registers an ineligible handler and starts no poll or claim", async () => {
        const user = await manualUser("provisioning-off"); await disable(user.documentId);
        const pending = await readWork(user.documentId); assert.ok(pending);
        const offEnvironment = { ...handlerEnvironment, IDAMBOX_KEYCLOAK_PROVISIONING: "false" };
        const offRegistry = createIamJobRegistry(host, offEnvironment, { client });
        assert.equal(offRegistry.resolve("iam", "keycloak-sync")?.eligible(), false);
        let claims = 0;
        startKeycloakSyncWorker(host, offEnvironment, { client, claim: async () => { claims++; return null; } });
        try {
          // A registered worker would make this second start refuse; off mode must leave none behind.
          assert.equal(startJobWorker(host, { IDAMBOX_JOB_POLL_MS: "60000" }, { registry: offRegistry,
            runner: { runOne: async () => { claims++; return { status: "idle" as const }; } } }), true);
          await new Promise<void>((resolve) => setImmediate(resolve));
          assert.equal(claims, 0); assert.deepEqual(calls, []);
          assert.deepEqual(await readWork(user.documentId), pending);
        } finally { await stopKeycloakSyncWorker(host); }
        await clearJobs();
      });
    } finally {
      await runtime.close();
      if (priorNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = priorNodeEnv;
    }
  });
}
