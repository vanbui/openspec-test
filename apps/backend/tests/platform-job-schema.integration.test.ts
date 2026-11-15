import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { postgresGateConfigured } from "./helpers/lms-disposable-database";
import {
  bootPlatformJobRuntime, jobProbeDedupeKey, PLATFORM_JOB_BACKEND_DIR, PLATFORM_JOB_UID,
  startPlatformJobHttpRuntime, type JobProbeDocument,
} from "./helpers/platform-job-runtime";

const USER_UID = "api::idambox-user.idambox-user";
const leaseOwner = "2b7feb14-25c0-4db1-bb6b-cfda9bf5891c";
const nextAttemptAt = "2099-01-01T00:00:00.000Z";
const leaseExpiresAt = "2099-01-01T00:01:00.000Z";

test("the job JDL is exactly the approved block and the schema has only the approved fields", async () => {
  const repository = path.resolve(PLATFORM_JOB_BACKEND_DIR, "..", "..");
  // A checkout with core.autocrlf=true has CRLF line endings: compare the text with LF line endings.
  const readText = async (file: string) => (await readFile(path.join(repository, file), "utf8")).replace(/\r\n/g, "\n");
  const record = await readText("docs/contract-gaps/lms-platform-jobs.md");
  const approvedJdl = /```jdl\n([\s\S]*?)\n```/.exec(record)?.[1];
  assert.ok(approvedJdl, "approved JDL block missing");
  const jdl = await readText("docs/references/idambox-datamodel.jdl");
  assert.ok(jdl.includes(approvedJdl), "job JDL differs from the approved record");
  const schema = JSON.parse(await readFile(path.join(PLATFORM_JOB_BACKEND_DIR,
    "src/api/idambox-job/content-types/idambox-job/schema.json"), "utf8")) as {
      collectionName: string; options: { draftAndPublish: boolean }; attributes: Record<string, { private?: boolean }>;
    };
  assert.equal(schema.collectionName, "idambox_jobs");
  assert.equal(schema.options.draftAndPublish, false);
  const approvedFields = [...record.matchAll(/^\| (\w+) \|/gm)].map((match) => match[1]).filter((name) => name !== "Field");
  assert.deepEqual(Object.keys(schema.attributes).sort(), approvedFields.sort());
  assert.deepEqual(Object.entries(schema.attributes).filter(([, field]) => field.private).map(([name]) => name).sort(),
    ["leaseExpiresAt", "leaseOwner", "payload"]);
});

for (const dialect of ["sqlite", "postgres"] as const) {
  test(`job schema persists defaults, private fields and many-to-one references across restart on ${dialect}`, {
    skip: dialect === "postgres" && !postgresGateConfigured() ? "Disposable PostgreSQL gate not configured; evidence pending" : false,
    timeout: 600_000,
  }, async () => {
    const runtime = await bootPlatformJobRuntime(dialect);
    try {
      assert.equal(runtime.dialect, dialect);
      const registered = runtime.strapi.contentTypes[PLATFORM_JOB_UID];
      assert.ok(registered, "disabled applications must retain the job content type");
      assert.equal(registered.collectionName, "idambox_jobs");
      assert.equal(registered.options.draftAndPublish, false);

      const user = await runtime.strapi.documents(USER_UID).create({ data: {
        email: "job-schema@example.test", username: "job-schema", displayName: "Job Schema", accountStatus: "inactive",
      } });
      const storedUser = await runtime.strapi.db.query(USER_UID).findOne({ where: { documentId: user.documentId } });
      assert.ok(storedUser);
      const payload = { operation: "disableAndEndSessions", externalSubject: null, userDocumentId: user.documentId,
        generation: storedUser.grantsGeneration };
      const fixture = (dedupeKey: string) => ({
        application: "iam", type: "schema-fixture", dedupeKey,
        scopedDedupeKey: jobProbeDedupeKey("iam", "schema-fixture", dedupeKey), payload, nextAttemptAt,
        userDocumentId: user.documentId, idamboxUser: user.documentId,
      });
      const jobs = runtime.strapi.documents(PLATFORM_JOB_UID);
      const pending = await jobs.create({ data: fixture("schema-pending") });
      const processing = await jobs.create({ data: {
        ...fixture("schema-processing"), status: "processing", attempts: 1, leaseOwner, leaseExpiresAt,
      } });

      const read = async (documentId: string) => {
        // Query engine reads must retain private attributes for internal consumers.
        const row = await runtime.strapi.db.query(PLATFORM_JOB_UID).findOne({
          where: { documentId }, populate: { idamboxUser: true },
        });
        assert.ok(row, "persisted job missing");
        return row;
      };
      const assertJob = (row: JobProbeDocument, processing: boolean) => {
        assert.equal(row.application, "iam");
        assert.equal(row.type, "schema-fixture");
        assert.equal(row.scopedDedupeKey, jobProbeDedupeKey("iam", "schema-fixture", String(row.dedupeKey)));
        assert.deepEqual(row.payload, payload);
        assert.equal(row.payloadVersion, 1);
        assert.equal(row.status, processing ? "processing" : "pending");
        assert.equal(row.attempts, processing ? 1 : 0);
        assert.equal(row.maxAttempts, 10);
        assert.equal(row.generation, 1);
        assert.equal(new Date(String(row.nextAttemptAt)).toISOString(), nextAttemptAt);
        assert.equal(row.leaseOwner ?? null, processing ? leaseOwner : null);
        assert.equal(row.leaseExpiresAt ? new Date(String(row.leaseExpiresAt)).toISOString() : null,
          processing ? leaseExpiresAt : null);
        assert.equal(row.completedAt ?? null, null);
        assert.equal(row.lastErrorCode ?? null, null);
        assert.equal(row.userDocumentId, user.documentId);
        assert.equal((row.idamboxUser as JobProbeDocument | null)?.documentId, user.documentId);
      };
      assertJob(await read(pending.documentId), false);
      assertJob(await read(processing.documentId), true);
      await runtime.restart();
      assert.ok(runtime.strapi.contentTypes[PLATFORM_JOB_UID]);
      assertJob(await read(pending.documentId), false);
      assertJob(await read(processing.documentId), true);
    } finally { await runtime.close(); }
  });
}

test("the mounted content API has no job collection routes for anonymous or authenticated callers", { timeout: 600_000 }, async () => {
  const runtime = await startPlatformJobHttpRuntime();
  try {
    const { harness } = runtime;
    const routes = harness.listMountedContentApiRoutes();
    const jobRoute = /idambox-job/;
    for (const route of [...routes.applicationRoutes, ...routes.rootRoutes, ...routes.pluginRoutes]) {
      assert.equal(jobRoute.test(`${route.path} ${route.handler}`), false, "job content route mounted");
    }
    for (const layer of [...routes.koaLayers, ...routes.rootKoaLayers]) {
      assert.equal(jobRoute.test(layer.path), false, "job router layer mounted");
    }
    for (const identity of [undefined, harness.identities.owner, harness.identities.analyst]) {
      for (const endpoint of ["/api/idambox-jobs", "/api/idambox-jobs/schema-probe", "/api/idambox-job"]) {
        for (const method of ["GET", "POST", "PUT", "DELETE"]) {
          const response = await harness.request({ path: endpoint, identity, init: { method } });
          // Any unmounted /api path answers GET 404 and a mutation 405 (docs/security/strapi-http-hardening.md).
          assert.equal(response.status, method === "GET" ? 404 : 405, `${method} ${endpoint} must not expose a job route`);
          await response.arrayBuffer();
        }
      }
    }
  } finally { await runtime.close(); }
});
