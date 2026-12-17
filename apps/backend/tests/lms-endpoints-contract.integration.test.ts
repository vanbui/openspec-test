import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime, createLmsMatrixFixtures, assertLmsRefusal, assertLmsResponse,
  lmsLedger, lmsOperations, operationKey, repositoryDir, type LmsMatrixActor } from "./helpers/lms-endpoint-runtime";

test("mounted LMS routes equal the ledger, aliases remain absent, and every served projection matches OpenAPI", { timeout: 600_000 }, async t => {
  const directory = await mkdtemp(path.join(repositoryDir, "apps/backend/.tmp/lms-contract-storage-"));
  let runtime: Awaited<ReturnType<typeof bootLmsEndpointRuntime>> | undefined;
  try {
    runtime = await bootLmsEndpointRuntime("lms_contract_matrix", { IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: directory });
    const fixtures = await createLmsMatrixFixtures(runtime, t);
    try {
      const normalize = (route: string) => route.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
      const isLms = (route: string) => /(?:^|\/)(?:v1\/)?lms(?:[/-]|$)/.test(route) || route === "/api/v1/me/access";
      const content = runtime.strapi.server.api("content-api").listRoutes() as Array<{ path: string; methods: string[] }>;
      const root = (runtime.strapi.server.router as unknown as { stack: Array<{ path: string; methods: string[] }> }).stack;
      const operations = (layers: typeof content) => layers.filter(layer => isLms(layer.path)).flatMap(layer => layer.methods
        .filter(method => ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)).map(method => `${method}:${normalize(layer.path)}`)).sort();
      const approved = lmsOperations.map(operationKey).sort();
      assert.equal(approved.length, 120);
      for (const key of ["POST:/api/v1/lms/admin/imports/preview", "GET:/api/v1/lms/admin/imports/{previewId}", "POST:/api/v1/lms/admin/imports/{previewId}/commit"]) {
        assert.ok(approved.includes(key), key);
      }
      assert.deepEqual(operations(content), approved, "the content route table must hold exactly the approved operations");
      const admin = operations(root).filter(route => !approved.includes(route));
      // Retained admin routes only: the Phase 8 admin extensions of lms-admin-authoring-extensions.md
      // (features, online-test authoring, offline exam import, test assignments, exam link send and revoke), each
      // behind its own admin permission (src/lms/admin/extensions.ts, src/lms/admin/exam-links.ts).
      assert.deepEqual(admin.sort(), [
        "DELETE:/lms/online-tests/{testId}",
        "GET:/lms/features",
        "GET:/lms/offline-exams/assignment-state",
        "GET:/lms/online-tests",
        "GET:/lms/online-tests/{testId}",
        "GET:/lms/online-tests/{testId}/stats",
        "GET:/lms/module-test-assignments",
        "POST:/lms/offline-exams/confirm",
        "POST:/lms/offline-exams/recognize",
        "POST:/lms/online-tests",
        "POST:/lms/online-tests/import",
        "POST:/lms/online-tests/{testId}/confirm-answer-key",
        "POST:/lms/online-tests/{testId}/reset",
        "POST:/lms/module-test-assignments",
        "POST:/lms/module-test-assignments/{assignmentId}/exam-link",
        "POST:/lms/module-test-assignments/{assignmentId}/revoke",
        "PUT:/lms/online-tests/{testId}",
      ].sort(), "separate admin routes, with no aliases or generated CRUD");
      await t.test("deep private upload chains, nested marks/answers, forged parents and scoped pagination", async () => {
        const host = runtime!.strapi;
        type Row = { id: number; documentId: string; [key: string]: unknown };
        const query = (uid: string) => host.db.query(uid as UID.ContentType);
        const snapshot = async () => {
          const rows: Record<string, unknown> = {};
          for (const uid of Object.keys(host.contentTypes).filter(uid => uid.startsWith("api::") || uid === "plugin::upload.file").sort()) {
            rows[uid] = await query(uid).findMany({ populate: true, orderBy: { id: "asc" } });
          }
          return rows;
        };
        const refuse: typeof assertLmsRefusal = async (...args) => {
          const before = await snapshot();
          await assertLmsRefusal(...args);
          assert.deepEqual(await snapshot(), before, "deep refusal preserves values and relations as well as counts");
        };
        const storagePort = require(path.join(host.dirs.dist.root, "src/platform/files/storage-port.js")) as typeof import("../src/platform/files/storage-port");
        const storage = storagePort.createPrivateFileStorage({ expectedApplication: "lms", kind: "local", extensions: new Set([".png"]),
          files: () => query("plugin::upload.file"), providerName: () => "local",
          transport: () => storagePort.createLocalPrivateObjectTransport(directory, { expectedApplication: "lms", kind: "local" }, 10485760) });
        const bytes = Buffer.from("89504e470d0a1a0a0000000049454e44ae426082", "hex");
        const images: Row[] = [];
        for (let i = 0; i < 2; i++) {
          const stored = await storage.put(bytes, { ext: ".png", mime: "image/png" });
          images.push(await query("plugin::upload.file").findOne({ where: { id: stored.fileId } }) as Row);
        }
        const target = await host.documents("api::lms-online-test.lms-online-test").create({ data: {
          title: "Deep upload chain", testType: "MODULE", deliveryMode: "ONLINE", module: fixtures.module.documentId,
        } });
        const passage = await host.documents("api::lms-online-test-passage.lms-online-test-passage").create({ data: {
          body: "Deep passage", onlineTest: target.documentId, images: [images[0].id],
        } });
        const question = await host.documents("api::lms-online-test-question.lms-online-test-question").create({ data: {
          onlineTest: target.documentId, passage: passage.documentId, body: "Deep question", order: 1, points: 2,
          explanation: "Deep explanation", answerMode: "SINGLE",
          options: [{ text: "Right", isCorrect: true, image: images[1].id }, { text: "Wrong", isCorrect: false }],
        } });
        const headers = (token = fixtures.tokens.student1) => ({ authorization: `Bearer ${token}` });
        const send = (method: string, route: string, data: unknown, token = fixtures.tokens.student1) => runtime!.request(route, {
          method, headers: { ...headers(token), "content-type": "application/json" }, body: JSON.stringify({ data }),
        });
        const response = async (row: string, res: Response) => await assertLmsResponse(lmsLedger.find(o => o.row === row)!, res, 200) as { data: Row };
        const base = `/api/v1/lms/online_tests/${target.documentId}/attempts`;
        const started = await response("20", await send("POST", base, {}));
        const listing = await runtime!.request("/api/v1/lms/online_tests", { headers: headers() });
        await assertLmsResponse(lmsLedger.find(o => o.row === "19")!, listing.clone(), 200);
        const test = (await listing.json() as { data: Row[] }).data.find(row => row.documentId === target.documentId)!;
        assert.ok(test);
        const projectedQuestion = (test.questions as Row[])[0];
        const projectedPassage = projectedQuestion.passage as Row;
        assert.equal((projectedPassage.images as Row[])[0].documentId, images[0].documentId);
        assert.equal(((projectedQuestion.options as Row[])[0].image as Row).documentId, images[1].documentId);
        assert.equal("isCorrect" in (projectedQuestion.options as Row[])[0], false);
        assert.equal("explanation" in projectedQuestion, false);
        for (const image of images) {
          const route = `/api/v1/lms/files/${image.documentId}`;
          for (const token of [fixtures.tokens.student1, fixtures.tokens.tutor]) {
            const res = await runtime!.request(route, { headers: headers(token) });
            assert.equal(res.status, 200, await res.clone().text());
            assert.equal(res.headers.get("content-type"), "image/png");
            assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);
          }
          for (const token of [fixtures.tokens.student2, fixtures.tokens.unlinkedTutor]) {
            await refuse(runtime!, { path: route, init: { headers: headers(token) } }, 403, fixtures, "foreign deep image");
          }
        }
        const route = `${base}/${started.data.documentId}`;
        const saved = await response("21", await send("PUT", route, { answers: [{ questionId: question.documentId, selectedOptionIndices: [0] }] }));
        assert.deepEqual((saved.data.answers as Row[])[0].selectedOptionTexts, ["Right"]);
        const forged = [
          { path: `/api/v1/lms/online_tests/${fixtures.stable.test.documentId}/attempts/${started.data.documentId}`, data: { answers: [] } },
          { path: route, data: { answers: [{ questionId: fixtures.stable.question.documentId, selectedOptionIndices: [0] }] } },
          { path: route, data: { answers: [], onlineTest: fixtures.stable.test.documentId } },
        ];
        for (const request of forged) await refuse(runtime!, { path: request.path, init: {
          method: "PUT", headers: { ...headers(), "content-type": "application/json" }, body: JSON.stringify({ data: request.data }),
        } }, "onlineTest" in request.data ? 400 : 403, fixtures, "forged deep parent");
        await response("22", await send("POST", `${route}/submit`, {}));
        const result = await response("23", await runtime!.request(`/api/v1/lms/online_tests/${target.documentId}/result`, { headers: headers() }));
        const answer = (result.data.answers as Row[])[0];
        assert.equal((answer.question as Row).documentId, question.documentId);
        assert.deepEqual(answer.correctOptionIndices, [0]);
        assert.deepEqual(answer.selectedOptionTexts, ["Right"]);
        assert.equal((result.data.analysis as Row[])[0].explanation, "Deep explanation");
        const marked = await fixtures.prepare(lmsLedger.find(o => o.row === "35")!, "tutor");
        const published = await response("35", await runtime!.request(marked.path, marked.init));
        const submission = await response("18", await runtime!.request(`/api/v1/lms/writing_submissions/${published.data.documentId}`, { headers: headers() }));
        assert.deepEqual(submission.data.tutorRubric, [{ criterionId: fixtures.criterion.documentId, points: 3 }]);
        assert.equal("aiDraftRubric" in submission.data, false);
        const nestedHomework = submission.data.writingHomework as Row;
        assert.equal(nestedHomework.documentId, fixtures.homework.documentId);
        const nestedCriterion = (nestedHomework.criteria as Row[])[0];
        assert.equal(nestedCriterion.documentId, fixtures.criterion.documentId);
        assert.deepEqual(nestedCriterion.tiers, [{ points: 3, description: "Developed" }]);
        await refuse(runtime!, { path: marked.path.replace(/publish$/, "marking"), init: {
          method: "PUT", headers: { ...headers(fixtures.tokens.tutor), "content-type": "application/json" },
          body: JSON.stringify({ data: { expectedUpdatedAt: published.data.updatedAt, tutorFeedback: "After release" } }),
        } }, 409, fixtures, "released nested mark edit");
        const list = async (page: number) => {
          const res = await runtime!.request(`/api/v1/lms/modules?classId=${fixtures.classA.documentId}&pageSize=1&page=${page}`, { headers: headers() });
          await assertLmsResponse(lmsLedger.find(o => o.row === "39")!, res.clone(), 200);
          return await res.json() as { data: Row[]; meta: { pagination: { total: number; pageCount: number } } };
        };
        const baseline = await list(1);
        const foreignClass = await query("api::lms-class.lms-class").findOne({ where: { className: "LMS Development Class B" } }) as Row;
        const foreign = await host.documents("api::lms-module.lms-module").create({ data: {
          title: "Foreign pagination", moduleType: "LESSON", orderIndex: 999, lmsClass: foreignClass.documentId,
        } });
        assert.deepEqual(await list(1), baseline);
        const ids: string[] = [];
        for (let page = 1; page <= baseline.meta.pagination.pageCount; page++) {
          const part = await list(page);
          assert.equal(part.meta.pagination.total, baseline.meta.pagination.total);
          ids.push(...part.data.map(row => row.documentId));
        }
        assert.equal(ids.length, baseline.meta.pagination.total);
        assert.equal(new Set(ids).size, ids.length);
        assert.equal(ids.includes(foreign.documentId), false);
        assert.deepEqual((await list(999)).data, []);
        // Both images have no direct class/material/announcement link: breaking the module chain must revoke them.
        await host.documents("api::lms-module.lms-module").update({ documentId: fixtures.module.documentId, data: { lmsClass: foreignClass.documentId } });
        try {
          for (const image of images) await refuse(runtime!, { path: `/api/v1/lms/files/${image.documentId}`, init: { headers: headers() } }, 403, fixtures, "broken full image chain");
        } finally {
          await host.documents("api::lms-module.lms-module").update({ documentId: fixtures.module.documentId, data: { lmsClass: fixtures.classA.documentId } });
        }
      });
      for (const route of ["/api/lms-classes", "/api/lms-modules", "/api/lms-writing-submissions", "/api/lms-enrolments",
        "/api/lms-online-tests", "/api/lms-online-test-attempts", "/api/lms-online-test-answers",
        "/api/lms-online-test-passages", "/api/lms-online-test-questions", "/api/lms-question-sets", "/api/lms-question-attempts",
        "/api/strapi/lmsuser/me", "/api/lmsuser/me", "/api/v1/lms/online-tests", "/api/v1/lms/writing-homework",
        "/api/lms/enrolments/zzzzzzzzzzzzzzzzzzzzzzzz/approve", "/admin/lms/enrolments/zzzzzzzzzzzzzzzzzzzzzzzz/approve"]) {
        await t.test(`unserved ${route}`, async () => {
          const init = { headers: { authorization: `Bearer ${fixtures.tokens.student1}` } };
          if (route.startsWith("/admin/")) {
            // When an admin build exists (after `pnpm build`), Strapi answers every unknown /admin/* GET with its admin
            // shell. That page is not an LMS route: accept only the shell itself, never JSON or an API response.
            const response = await runtime!.request(route, init);
            if ((response.headers.get("content-type") ?? "").includes("text/html")) {
              const html = await response.text();
              assert.match(html, /<title>Strapi Admin<\/title>/, route);
              assert.doesNotMatch(html, /"data"\s*:|lmsEnrolment|enrolmentStatus/, route);
              return;
            }
          }
          await assertLmsRefusal(runtime!, { path: route, init }, 404, fixtures, route);
        });
      }
      for (const operation of lmsLedger) {
        const actors: LmsMatrixActor[] = operation.access === "public" ? ["anonymous"]
          : [...(operation.roles.includes("Student") ? ["student1" as const] : []), ...(operation.roles.includes("Tutor") ? ["tutor" as const] : [])];
        for (const actor of actors) await t.test(`${operation.row}/${actor}: independent OpenAPI response`, async () => {
          const request = await fixtures.prepare(operation, actor);
          const expected = operation.row === "32" ? 503 : 200;
          if (expected === 503) await assertLmsRefusal(runtime!, request, expected, fixtures, `${operation.row}/${actor}`);
          const response = await runtime!.request(request.path, request.init);
          await assertLmsResponse(operation, response, expected, fixtures.bytes);
        });
      }
    } finally { fixtures.restore(); }
  } finally {
    try { await runtime?.close(); } finally { await rm(directory, { recursive: true, force: true }); }
  }
});
