import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";
import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import { auditActor } from "./helpers/lms-admin-admission";
import { importDomainCounts } from "./helpers/lms-import-domain-counts";
import { assertLmsWireSchema, bootLmsEndpointRuntime, createLmsMatrixFixtures, privateStorageEnvironment } from "./helpers/lms-endpoint-runtime";

const PREVIEW = "api::lms-import-preview.lms-import-preview", EVENT = "api::lms-event-log.lms-event-log";
const POST = "POST:/api/v1/lms/admin/imports/preview", COMMIT = "POST:/api/v1/lms/admin/imports/{previewId}/commit";
bothEngines("Students and families commit atomically with fresh eligibility", async (dialect, t) => {
  const runtime = await bootLmsDomainRuntime("import_commit", { dialect });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  const service = f.load("lms/admin/imports/commit") as typeof import("../src/lms/admin/imports/commit");
  const previews = f.load("lms/admin/imports/preview") as typeof import("../src/lms/admin/imports/preview");
  const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
  const person = await f.serviceAdministrator("Administrator One", "commit-owner@example.test");
  const app = await host.db.query("api::application.application").findOne({ where: { slug: "lms" } });
  const api = await f.create("api::function-api.function-api", { name: "Commit fixture", url: COMMIT });
  const fn = await f.create("api::function.function", { name: "Commit fixture", application: app.documentId, functionApis: [api.documentId] });
  const role = await host.db.query("api::role.role").findOne({ where: { name: "LMS Administrator", application: { documentId: app.documentId } } });
  await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { set: [fn.documentId] } } } as never);
  const actor = (operation = COMMIT, owner = person) => auditActor(host, owner.documentId, modules, operation, undefined,
    operation === COMMIT ? { previewId: "a".repeat(24) } : undefined);
  let sequence = 0;
  const students = (n = 1, suffix = `batch${++sequence}`, extra = "") => Buffer.from("studentKey,firstName,lastName,email,campusId" + (extra ? ",subjectIds" : "") + "\n"
    + Array.from({ length: n }, (_, i) => `s${i},Learner ${i},${suffix},${suffix}-${i}@example.test,${f.campus.documentId}${extra ? `,${extra}` : ""}`).join("\n"));
  const preview = async (bytes: Buffer, kind: "STUDENTS" | "FAMILIES" = "STUDENTS") =>
    (await previews.previewImport(host, await actor(POST), { requestId: randomUUID(), kind }, bytes)).data;
  const body = (row: { updatedAt: string; digest: unknown }) => ({ requestId: randomUUID(), expectedUpdatedAt: row.updatedAt, digest: String(row.digest) });
  const counts = () => Promise.all([f.LEAD, f.USER, "api::role.role", "api::lms-family-enrolment.lms-family-enrolment",
    "api::lms-guardian-link.lms-guardian-link", "api::lms-learner-consent.lms-learner-consent", EVENT].map(uid => host.db.query(uid as never).count()));
  const stored = (id: string) => host.db.query(PREVIEW).findOne({ where: { documentId: id } });
  const familyCsv = (size: number, suffix: string, consent = "true,false,true") => Buffer.from(
    "familyKey,childKey,guardianFirstName,guardianLastName,guardianEmail,relationship,campusId,privacyNoticeVersion,childFirstName,childLastName,dateOfBirth,yearLevel,AI_MARKING,MEDIA,COMMUNICATION\n"
    + Array.from({ length: size }, (_, i) => `family,c${i},Parent,${suffix},${suffix}@example.test,PARENT,${f.campus.documentId},2026-11-28,Child ${i},${suffix},2016-01-01,Y5,${consent}`).join("\n"));
  try {
    await t.test("direct managed applicant writes cannot impersonate an atomic import", async () => {
      const p = await preview(students()), saved = await stored(p.documentId);
      const data = { firstName: "Synthetic", lastName: "Bypass", contactEmail: "import-bypass@example.test",
        campus: f.campus.documentId, enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT" };
      const before = await importDomainCounts(host);
      for (const write of [
        () => host.documents("api::lms-enrolment.lms-enrolment").create({ data } as never),
        () => host.db.query(f.LEAD).create({ data: { ...data, campus: f.campus.id } }),
        () => host.db.query(f.LEAD).createMany({ data: [data] } as never),
        () => host.db.query(f.LEAD).updateMany({ where: {}, data: { lifecycleStatus: "APPLICANT" } }),
        () => host.requestContext.run({ path: `/content-manager/collection-types/${f.LEAD}`, state: {} } as never,
          async () => { await host.documents("api::lms-enrolment.lms-enrolment").create({ data } as never); }),
      ]) {
        // Raw LmsDomainError carries its code apart from the message; the Document Service wraps it in a ValidationError message.
        const refused = /LMS_ENROLMENT_TRANSITION_FORBIDDEN|LMS_BULK_WRITE_FORBIDDEN/;
        await assert.rejects(write, (error: { code?: string; message?: string }) => refused.test(String(error.code)) || refused.test(String(error.message)));
        assert.deepEqual(await importDomainCounts(host), before);
        assert.equal(isDeepStrictEqual(await stored(p.documentId), saved), true, "Refused bypass preserves private preview");
      }
    });
    await t.test("exactly 50 pending applicants, no accounts, safe summary, replay before TTL/version", async () => {
      const p = await preview(students(50)), input = body(p), before = await counts();
      const admitted = await actor(), result = await service.commitImport(host, admitted, p.documentId, input);
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminImportCommit" }, result.data);
      assert.equal(result.data.created, 50); assert.equal((result.data.documentIds as string[]).length, 50);
      const after = await counts(); assert.equal(after[0], before[0] + 50); assert.deepEqual(after.slice(1, 6), before.slice(1, 6));
      assert.equal(after[6], before[6] + 51);
      const rows = await host.db.query(f.LEAD).findMany({ where: { documentId: { $in: result.data.documentIds } }, populate: ["provisionedUser"] });
      assert.equal(rows.length, 50);
      for (const row of rows) { assert.equal(row.enrolmentStatus, "PENDING"); assert.equal(row.lifecycleStatus, "APPLICANT"); assert.equal(row.provisionedUser, null); }
      const saved = await stored(p.documentId); assert.equal(saved.status, "COMMITTED"); assert.ok(saved.committedAt);
      for (const value of [JSON.stringify(result.data), JSON.stringify(saved.commitSummary), JSON.stringify(await f.events(p.documentId))]) {
        assert.equal(value.includes("@example.test"), false); assert.equal(value.includes("Learner 0"), false);
      }
      await f.inject(PREVIEW, saved, { expiresAt: new Date(Date.now() - 1000) });
      assert.deepEqual(await service.commitImport(host, admitted, p.documentId, input), result);
      assert.deepEqual(await counts(), after);
      await assert.rejects(service.commitImport(host, admitted, p.documentId, { ...input, digest: "f".repeat(64) }), { code: "REQUEST_REPLAY_CONFLICT" });
      await assert.rejects(service.commitImport(host, admitted, p.documentId, { ...input, requestId: randomUUID() }), { code: "IMPORT_PREVIEW_STALE" });
    });
    await t.test("first commit admits just before the 30-minute deadline and refuses at and after it", async () => {
      for (const offset of [-1, 0, 1]) {
        const p = await preview(students()), row = await stored(p.documentId), admitted = await actor();
        const deadline = new Date(row.createdAt).getTime() + 30 * 60_000;
        assert.ok(Math.abs(Date.parse(p.expiresAt) - deadline) < 1000);
        await f.inject(PREVIEW, row, { expiresAt: new Date(deadline) });
        const before = await counts();
        const clock = t.mock.method(Date, "now", () => deadline + offset);
        try {
          if (offset < 0) {
            assert.equal((await service.commitImport(host, admitted, p.documentId, body(p))).data.created, 1);
            const after = await counts(); assert.equal(after[0], before[0] + 1); assert.equal(after[6], before[6] + 2);
          } else {
            await assert.rejects(service.commitImport(host, admitted, p.documentId, body(p)), { code: "IMPORT_PREVIEW_STALE" });
            assert.deepEqual(await counts(), before); assert.equal((await stored(p.documentId)).status, "READY");
          }
        } finally { clock.mock.restore(); }
      }
    });
    await t.test("parallel first requests create once: identical replay, changed body conflict and distinct request stale", async () => {
      for (const mode of ["same", "body", "request"] as const) {
        const p = await preview(students(3)), input = body(p), admitted = await actor(), before = await counts();
        const second = mode === "same" ? input : mode === "body" ? { ...input, expectedUpdatedAt: new Date(input.expectedUpdatedAt).toISOString().replace("Z", "0Z") } : { ...input, requestId: randomUUID() };
        const results = await Promise.allSettled([
          service.commitImport(host, admitted, p.documentId, input), service.commitImport(host, admitted, p.documentId, second),
        ]);
        if (mode === "same") {
          assert.equal(results[0].status, "fulfilled");
          assert.equal(results[1].status, "fulfilled");
          assert.deepEqual(results[1], results[0]);
        } else {
          assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
          assert.equal((results.find(result => result.status === "rejected") as PromiseRejectedResult).reason.code, mode === "body" ? "REQUEST_REPLAY_CONFLICT" : "IMPORT_PREVIEW_STALE");
        }
        const after = await counts(); assert.equal(after[0], before[0] + 3); assert.equal(after[6], before[6] + 4);
        assert.deepEqual(after.slice(1, 6), before.slice(1, 6));
        const events = await f.events(p.documentId); assert.equal(events.filter(row => row.eventType === "IMPORT_COMMITTED").length, 1);
      }
    });
    await t.test("commit and cleanup serialize each preview without partial creation or evidence", async () => {
      const cleanup = f.load("lms/admin/imports/cleanup") as typeof import("../src/lms/admin/imports/cleanup");
      await cleanup.stopImportPreviewCleanup(host);
      for (const cleanupFirst of [false, true]) for (const expired of [false, true]) {
        const p = await preview(students(3)), saved = await stored(p.documentId), admitted = await actor(), input = body(p);
        const now = new Date();
        await f.inject(PREVIEW, saved, { createdAt: new Date(now.getTime() - cleanup.IMPORT_RETENTION_MS - 1),
          ...(expired ? { expiresAt: new Date(now.getTime() - 1) } : {}) });
        const before = await counts();
        const commit = () => service.commitImport(host, admitted, p.documentId, input);
        const sweep = () => cleanup.cleanupImportPreviews(host, now);
        const results = await Promise.allSettled(cleanupFirst ? [sweep(), commit()] : [commit(), sweep()]);
        const outcome = results[cleanupFirst ? 1 : 0], swept = results[cleanupFirst ? 0 : 1];
        assert.equal(swept.status, "fulfilled", swept.status === "rejected" ? String(swept.reason) : "");
        const after = await counts(), row = await stored(p.documentId);
        if (outcome.status === "fulfilled") {
          assert.equal(expired, false); assert.equal(after[0], before[0] + 3); assert.equal(after[6], before[6] + 4);
          assert.equal(row.status, "COMMITTED"); assert.equal(row.normalizedRows.length, 3);
          assert.deepEqual(await service.commitImport(host, admitted, p.documentId, input), outcome.value);
        } else {
          assert.ok(outcome.reason.status === 404 || outcome.reason.code === "IMPORT_PREVIEW_STALE", String(outcome.reason));
          assert.deepEqual(after, before); assert.equal(row, null);
        }
      }
    });
    await t.test("parallel subject deletion and commit either validate all rows or create nothing", async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const subject = await f.create("api::lms-subject.lms-subject", { name: `Racing subject ${attempt}` });
        const p = await preview(students(3, `subject-race-${attempt}`, subject.documentId)), admitted = await actor(), before = await counts();
        const outcomes = await Promise.allSettled([
          service.commitImport(host, admitted, p.documentId, body(p)),
          host.documents("api::lms-subject.lms-subject").delete({ documentId: subject.documentId }),
        ]);
        assert.equal(outcomes[1].status, "fulfilled");
        const after = await counts();
        if (outcomes[0].status === "fulfilled") {
          assert.equal(after[0], before[0] + 3); assert.equal(after[6], before[6] + 4);
          assert.equal((await stored(p.documentId)).status, "COMMITTED");
        } else {
          assert.equal(outcomes[0].reason.code, "IMPORT_PREVIEW_STALE"); assert.deepEqual(after, before);
          assert.equal((await stored(p.documentId)).status, "READY");
        }
      }
    });
    await t.test("grouped families of one through six preserve privacy and explicit consent assertions without provisioning", async () => {
      for (let size = 1; size <= 6; size++) {
        const p = await preview(familyCsv(size, `family${size}`), "FAMILIES"), before = await counts();
        assert.equal(p.status, "READY");
        const result = await service.commitImport(host, await actor(), p.documentId, body(p));
        assert.equal(result.data.created, size + 1);
        const after = await counts(); assert.equal(after[0], before[0] + size); assert.equal(after[3], before[3] + 1);
        assert.deepEqual([after[1], after[2], after[4], after[5]], [before[1], before[2], before[4], before[5]]);
        const children = await host.db.query(f.LEAD).findMany({ where: { documentId: { $in: result.data.documentIds } }, populate: ["familyEnrolment", "provisionedUser"] });
        assert.equal(children.length, size);
        for (const row of children) {
          assert.equal(row.childHasOwnEmail, false); assert.equal(row.provisionedUser, null); assert.equal(row.lifecycleStatus, "APPLICANT");
          assert.deepEqual(row.requestedConsents, { AI_MARKING: true, MEDIA: false, COMMUNICATION: true });
          assert.equal(row.familyEnrolment.privacyNoticeVersion, "2026-11-28"); assert.equal(row.contactEmail, `family${size}@example.test`);
        }
        assert.equal(new Set(children.map(row => row.familyEnrolment.documentId)).size, 1);
        await assert.rejects(f.lifecycle.approveAdminEnrolment(host, await f.actor("approve", person), children[0].documentId, {
          ...f.input(children[0]), destination: "WAITLIST", academicPeriodId: f.period.documentId, subjectLevelId: f.subjectLevel.documentId,
        }), { code: "LMS_ENROLMENT_SIGN_IN_REQUIRED" });
      }
    });
    await t.test("distinct groups stay separate and optional Student fields and child email retain their meaning", async () => {
      const first = familyCsv(2, "multi-family-one").toString(), second = familyCsv(1, "multi-family-two").toString().split("\n").slice(1).join("\n").replace(/^family,/, "second,");
      const p = await preview(Buffer.from(`${first}\n${second}`), "FAMILIES"); assert.equal(p.status, "READY");
      const result = await service.commitImport(host, await actor(), p.documentId, body(p)); assert.equal(result.data.created, 5);
      const children = await host.db.query(f.LEAD).findMany({ where: { documentId: { $in: result.data.documentIds } }, populate: ["familyEnrolment"] });
      assert.equal(children.length, 3); assert.equal(new Set(children.map(row => row.familyEnrolment.documentId)).size, 2);
      const subject = await f.create("api::lms-subject.lms-subject", { name: "Optional import subject" });
      const optional = await preview(Buffer.from(`studentKey,firstName,lastName,email,campusId,dateOfBirth,yearLevel,daySchool,contactPhone,guardianName,guardianEmail,guardianPhone,subjectIds\ns1,Optional,Student,optional-student@example.test,${f.campus.documentId},2016-01-01,Y5,Day School,123,Guardian,optional-guardian@example.test,456,${subject.documentId}`));
      assert.equal(optional.status, "READY");
      const created = await service.commitImport(host, await actor(), optional.documentId, body(optional));
      const row = await host.db.query(f.LEAD).findOne({ where: { documentId: (created.data.documentIds as string[])[0] }, populate: ["subjects"] });
      assert.equal(row.dateOfBirth, "2016-01-01"); assert.equal(row.yearLevel, "Y5"); assert.equal(row.daySchool, "Day School");
      assert.equal(row.guardianEmail, "optional-guardian@example.test"); assert.equal(row.contactPhone, "123");
      assert.deepEqual(row.subjects.map((item: { documentId: string }) => item.documentId), [subject.documentId]);
      assert.equal(row.requestedConsents == null, true);
      const ownCsv = familyCsv(1, "own-email").toString().replace("COMMUNICATION\n", "COMMUNICATION,childEmail\n") + ",own-child@example.test";
      const own = await preview(Buffer.from(ownCsv), "FAMILIES"); assert.equal(own.status, "READY");
      const ownResult = await service.commitImport(host, await actor(), own.documentId, body(own));
      const child = await host.db.query(f.LEAD).findOne({ where: { documentId: { $in: ownResult.data.documentIds } } });
      assert.equal(child.childHasOwnEmail, true); assert.equal(child.contactEmail, "own-child@example.test");
    });
    await t.test("owner, invalid preview, TTL, digest and version failures have no effects", async () => {
      const p = await preview(students()), saved = await stored(p.documentId), before = await counts();
      const other = await f.serviceAdministrator("Administrator Two", "foreign-commit@example.test");
      const afterPerson = await counts();
      await assert.rejects(service.commitImport(host, await actor(COMMIT, other), p.documentId, body(p)), { status: 404 });
      for (const change of [{ digest: "e".repeat(64) }, { expectedUpdatedAt: "2000-01-01T00:00:00.000Z" }])
        await assert.rejects(service.commitImport(host, await actor(), p.documentId, { ...body(p), ...change }), { code: "IMPORT_PREVIEW_STALE" });
      for (const change of [{ status: "INVALID" }, { expiresAt: new Date(Date.now() - 1) }, { status: "EXPIRED" }]) {
        await f.inject(PREVIEW, saved, change);
        await assert.rejects(service.commitImport(host, await actor(), p.documentId, body(p)), { code: "IMPORT_PREVIEW_STALE" });
        await f.inject(PREVIEW, saved, { status: "READY", expiresAt: new Date(Date.now() + 1800000) });
      }
      assert.deepEqual(await counts(), afterPerson); assert.equal(afterPerson[0], before[0]);
      const invalid = await preview(familyCsv(7, "invalid-family"), "FAMILIES"); assert.equal(invalid.status, "INVALID");
      const snapshot = await counts();
      await assert.rejects(service.commitImport(host, await actor(), invalid.documentId, body(invalid)), { code: "IMPORT_PREVIEW_STALE" });
      assert.deepEqual(await counts(), snapshot);
      for (const consent of ["true,,true", "yes,false,true"]) {
        const invalid = await preview(familyCsv(1, `invalid${++sequence}`, consent), "FAMILIES"); assert.equal(invalid.status, "INVALID");
      }
    });
    await t.test("late-row pending duplicate, identity collision and deleted subject require a fresh upload", async () => {
      for (const cause of ["duplicate", "identity", "reference"]) {
        const suffix = `stale${++sequence}`;
        const subject = cause === "reference" ? await f.create("api::lms-subject.lms-subject", { name: suffix }) : null;
        const p = await preview(students(50, suffix, subject?.documentId)); assert.equal(p.status, "READY");
        if (cause === "duplicate") await f.create(f.LEAD, { firstName: "Learner 49", lastName: suffix, contactEmail: `${suffix}-49@example.test`, campus: f.campus.documentId });
        if (cause === "identity") await f.create(f.USER, { username: suffix, email: `${suffix}-49@example.test`, displayName: suffix, accountStatus: "active", protected: false });
        if (subject) await host.documents("api::lms-subject.lms-subject").delete({ documentId: subject.documentId });
        const before = await counts(), saved = await stored(p.documentId);
        await assert.rejects(service.commitImport(host, await actor(), p.documentId, body(p)), { code: "IMPORT_PREVIEW_STALE" });
        assert.deepEqual(await counts(), before); assert.deepEqual(await stored(p.documentId), saved);
      }
      const p = await preview(familyCsv(6, "family-duplicate"), "FAMILIES");
      await f.create(f.LEAD, { firstName: "Child 5", lastName: "family-duplicate", dateOfBirth: "2016-01-01", contactEmail: "different@example.test", campus: f.campus.documentId });
      const before = await counts();
      await assert.rejects(service.commitImport(host, await actor(), p.documentId, body(p)), { code: "IMPORT_PREVIEW_STALE" });
      assert.deepEqual(await counts(), before);
    });
    await t.test("row one/middle/last and per-record/final append failures roll back every row/event/status and remain retryable", async () => {
      const leads = f.load("lms/enrolment/lead-write") as typeof import("../src/lms/enrolment/lead-write");
      for (const kind of ["STUDENTS", "FAMILIES"] as const) for (const failure of [1, 3, 6, "record", "final"] as const) {
        const p = await preview(kind === "STUDENTS" ? students(6) : familyCsv(6, `rollback${++sequence}`), kind);
        const input = body(p), admitted = await actor(), before = await counts(), saved = await stored(p.documentId);
        let call = 0;
        const original = leads.createApplicant, append = f.writer.appendAdminEvent;
        const mock = typeof failure === "number" ? t.mock.method(leads, "createApplicant", async (...args: Parameters<typeof original>) => {
          const row = await original(...args); if (++call === failure) throw new Error("IMPORT_INJECTED_FAILURE"); return row;
        }) : t.mock.method(f.writer, "appendAdminEvent", async (...args: Parameters<typeof append>) => {
          if (args[2].eventType === "IMPORT_COMMITTED" && args[2].targetType === (failure === "final" ? "import-preview" : "enrolment")) throw new Error("IMPORT_INJECTED_FAILURE");
          return append(...args);
        });
        try { await assert.rejects(service.commitImport(host, admitted, p.documentId, input), /IMPORT_INJECTED_FAILURE/); }
        finally { mock.mock.restore(); }
        assert.deepEqual(await counts(), before); assert.deepEqual(await stored(p.documentId), saved);
        await service.commitImport(host, admitted, p.documentId, input);
      }
    });
    await t.test("current exact grant is re-read inside the transaction even for an admitted actor and replay", async () => {
      const p = await preview(students()), admitted = await actor(), input = body(p);
      await service.commitImport(host, admitted, p.documentId, input);
      const before = await counts();
      await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { disconnect: [fn.documentId] } } } as never);
      try {
        await assert.rejects(service.commitImport(host, admitted, p.documentId, input), { status: 403 });
        assert.deepEqual(await counts(), before);
      } finally { await host.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { connect: [fn.documentId] } } } as never); }
    });
    await t.test("committed summary and authorized replay survive purge and a process restart", async () => {
      const cleanup = f.load("lms/admin/imports/cleanup") as typeof import("../src/lms/admin/imports/cleanup");
      await cleanup.stopImportPreviewCleanup(host);
      const p = await preview(students(3)), input = body(p), admitted = await actor();
      const result = await service.commitImport(host, admitted, p.documentId, input);
      const row = await stored(p.documentId);
      await f.inject(PREVIEW, row, { committedAt: new Date(Date.now() - cleanup.IMPORT_RETENTION_MS - 1000), expiresAt: new Date(Date.now() - 1000) });
      const before = await counts();
      await cleanup.cleanupImportPreviews(host);
      const purged = await stored(p.documentId);
      assert.deepEqual(purged.normalizedRows, []); assert.deepEqual(purged.diagnostics, []);
      assert.deepEqual(purged.commitSummary, row.commitSummary); assert.equal(purged.digest, row.digest);
      assert.deepEqual(await service.commitImport(host, admitted, p.documentId, input), result);
      assert.deepEqual(await counts(), before);
      const other = await f.serviceAdministrator("Administrator Two", "restart-foreign@example.test");
      f.restore();
      const restarted = await runtime.restart();
      const load = (name: string) => require(path.join(restarted.dirs.dist.root, `src/${name}.js`));
      await load("lms/admin/imports/cleanup").stopImportPreviewCleanup(restarted);
      const current = await auditActor(restarted, person.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") }, COMMIT, undefined, { previewId: p.documentId });
      const commit = load("lms/admin/imports/commit") as typeof service;
      assert.deepEqual(await commit.commitImport(restarted, current, p.documentId, input), result);
      await assert.rejects(commit.commitImport(restarted, current, p.documentId, { ...input, expectedUpdatedAt: "2000-01-01T00:00:00.000Z" }), { code: "REQUEST_REPLAY_CONFLICT" });
      await assert.rejects(commit.commitImport(restarted, current, p.documentId, { ...input, requestId: randomUUID() }), { code: "IMPORT_PREVIEW_STALE" });
      const foreign = await auditActor(restarted, other.documentId,
        { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") }, COMMIT, undefined, { previewId: p.documentId });
      await assert.rejects(commit.commitImport(restarted, foreign, p.documentId, input), { status: 404 });
      await restarted.documents("api::role.role").update({ documentId: role.documentId, data: { functions: { disconnect: [fn.documentId] } } } as never);
      await assert.rejects(commit.commitImport(restarted, current, p.documentId, input), { status: 403 });
      const after = await Promise.all([f.LEAD, EVENT].map(uid => restarted.db.query(uid as never).count()));
      assert.deepEqual(after, [before[0], before[6]]);
    });
  } finally { f.restore(); await runtime.close(); }
});

bothEngines("commit HTTP closes input, protects ownership and replays after committed admission", async (dialect, t) => {
  const runtime = await bootLmsEndpointRuntime("import_commit_http", privateStorageEnvironment(t), { dialect });
  const f = await createLmsMatrixFixtures(runtime, t), host = runtime.strapi;
  const load = (name: string) => require(path.join(host.dirs.dist.root, `src/${name}.js`));
  const actor = await auditActor(host, f.adminActors.one.documentId, { context: load("lms/audit/admin-context"), gate: load("platform/function-api-gate"), scope: load("policies/lms-record-scope") }, POST);
  const headers = { authorization: `Bearer ${f.tokens.administratorOne}`, "content-type": "application/json" };
  try {
    const preview = await load("lms/admin/imports/preview").previewImport(host, actor, { requestId: randomUUID(), kind: "STUDENTS" },
      Buffer.from(`studentKey,firstName,lastName,email,campusId\ns1,Http,Commit,http-commit@example.test,${f.campus.documentId}`));
    const p = preview.data, route = `/api/v1/lms/admin/imports/${p.documentId}/commit`;
    const data = { requestId: randomUUID(), expectedUpdatedAt: p.updatedAt, digest: p.digest };
    for (const body of [{ data: { ...data, actor: f.adminActors.two.documentId } }, { data: {} }, { data: { ...data, digest: "bad" } }]) {
      const response = await runtime.request(route, { method: "POST", headers, body: JSON.stringify(body) }); assert.equal(response.status, 400);
    }
    for (const id of [p.documentId, "bad", "z".repeat(24)]) {
      const response = await runtime.request(`/api/v1/lms/admin/imports/${id}/commit`, { method: "POST", headers: { ...headers, authorization: `Bearer ${f.tokens.administratorTwo}` }, body: JSON.stringify({ data }) });
      assert.equal(response.status, 404); assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    }
    const first = await runtime.request(route, { method: "POST", headers, body: JSON.stringify({ data }) });
    const result = await first.json(); assert.equal(first.status, 200, JSON.stringify(result));
    assertLmsWireSchema({ $ref: "#/components/schemas/LmsAdminPortalCommitImportResponse" }, result);
    assert.match(first.headers.get("cache-control") ?? "", /private.*no-store/);
    const replay = await runtime.request(route, { method: "POST", headers, body: JSON.stringify({ data }) });
    assert.equal(replay.status, 200); assert.deepEqual(await replay.json(), result);
    const cleanup = load("lms/admin/imports/cleanup") as typeof import("../src/lms/admin/imports/cleanup");
    await cleanup.stopImportPreviewCleanup(host);
    const meta = host.db.metadata.get(PREVIEW);
    const committedAt = (meta.attributes.committedAt as { columnName: string }).columnName;
    const documentId = (meta.attributes.documentId as { columnName: string }).columnName;
    await host.db.connection(meta.tableName).where(documentId, p.documentId).update({ [committedAt]: new Date(Date.now() - cleanup.IMPORT_RETENTION_MS - 1000) });
    const before = await host.db.query(EVENT).count();
    await cleanup.cleanupImportPreviews(host);
    assert.deepEqual((await host.db.query(PREVIEW).findOne({ where: { documentId: p.documentId } })).normalizedRows, []);
    const purgedReplay = await runtime.request(route, { method: "POST", headers, body: JSON.stringify({ data }) });
    assert.equal(purgedReplay.status, 200); assert.deepEqual(await purgedReplay.json(), result);
    const changed = await runtime.request(route, { method: "POST", headers, body: JSON.stringify({ data: { ...data, digest: "f".repeat(64) } }) });
    assert.equal(changed.status, 409);
    const foreign = await runtime.request(route, { method: "POST", headers: { ...headers, authorization: `Bearer ${f.tokens.administratorTwo}` }, body: JSON.stringify({ data }) });
    assert.equal(foreign.status, 404);
    assert.equal(await host.db.query(EVENT).count(), before);
    process.env.IDAMBOX_APP_LMS_ENABLED = "false";
    try { assert.equal((await runtime.request(route, { method: "POST", headers, body: JSON.stringify({ data }) })).status, 403); }
    finally { process.env.IDAMBOX_APP_LMS_ENABLED = "true"; }
  } finally { f.restore(); await runtime.close(); }
});
