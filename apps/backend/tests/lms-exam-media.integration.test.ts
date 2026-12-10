import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { request as httpRequest } from "node:http";
import { bothEngines } from "./helpers/lms-domain-runtime";
import { bootExamRuntime, TOKEN, type ExamRow } from "./helpers/lms-exam-runtime";
import { adminExamFixture } from "./helpers/lms-admin-exam-fixture";
import { createLocalPrivateObjectTransport, createPrivateFileStorage } from "../src/platform/files/storage-port";
import { PRIVATE_READ_MAX_BYTES } from "../src/platform/files/send-stored-file";
import { examOperation } from "../src/policies/lms-exam-token";

const FILE = "plugin::upload.file", QUESTION = "api::lms-online-test-question.lms-online-test-question";
const PASSAGE = "api::lms-online-test-passage.lms-online-test-passage";

bothEngines("token-scoped private exam images", async (dialect, t) => {
  let runtime: Awaited<ReturnType<typeof bootExamRuntime>> | undefined;
  let fixture: Awaited<ReturnType<typeof adminExamFixture>> | undefined;
  const saved = { storage: process.env.IDAMBOX_PRIVATE_STORAGE, directory: process.env.IDAMBOX_PRIVATE_LOCAL_DIR };
  const directory = await mkdtemp(path.join(os.tmpdir(), "lms-exam-images-"));
  process.env.IDAMBOX_PRIVATE_STORAGE = "local"; process.env.IDAMBOX_PRIVATE_LOCAL_DIR = directory;
  const logs: string[] = [], secrets: string[] = [], keys: string[] = [];
  try {
    runtime = await bootExamRuntime("exam_media", dialect);
    const r = runtime, { host, docs, request } = r;
    fixture = await adminExamFixture(host);
    const f = fixture, actor = await f.actor();
    for (const method of ["debug", "info", "warn", "error", "http"] as const) {
      const original = host.log[method].bind(host.log);
      t.mock.method(host.log, method, (...args: unknown[]) => { logs.push(args.map(String).join(" ")); Reflect.apply(original, host.log, args); });
    }
    const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
    const storage = createPrivateFileStorage({ expectedApplication: "lms", kind: "local", extensions: new Set([".png"]),
      files: () => host.db.query(FILE), providerName: () => "local",
      transport: () => createLocalPrivateObjectTransport(directory, { expectedApplication: "lms", kind: "local" }, PRIVATE_READ_MAX_BYTES) });
    const upload = async () => {
      const stored = await storage.put(bytes, { ext: ".png", mime: "image/png" });
      keys.push(stored.hash);
      return await host.db.query(FILE).findOne({ where: { id: stored.fileId } }) as ExamRow;
    };
    const send = async (assignment: { documentId: string; updatedAt: string }) => {
      let clear = "";
      await f.service.sendAdminPlacementLink(host, actor, assignment.documentId, f.input(assignment), {
        mailer: { send: async message => {
          clear = message.text!.match(/\/exam\/([A-Za-z0-9_-]{43})/)![1];
          return { ok: true, provider: "resend" };
        } },
      });
      secrets.push(clear, f.tokens.hashExamToken(clear)); return clear;
    };
    const own = async (testId: string, kind: "question" | "passage" | "option", file: ExamRow) => {
      if (kind === "passage") return docs(PASSAGE).create({ data: { onlineTest: testId, body: "Private passage", images: [file.id] } });
      return docs(QUESTION).create({ data: { onlineTest: testId, body: "Image question", order: 3, points: 1, answerMode: "SINGLE",
        ...(kind === "question" ? { images: [file.id] } : {}),
        options: [{ text: "One", isCorrect: true, ...(kind === "option" ? { image: file.id } : {}) }, { text: "Two", isCorrect: false }] } });
    };
    const first = await f.make(), second = await f.make();
    const question = await upload(), passage = await upload(), option = await upload(), unrelated = await upload();
    for (const [kind, file] of [["question", question], ["passage", passage], ["option", option]] as const) await own(first.exam.documentId, kind, file);
    const foreign = await Promise.all([upload(), upload(), upload()]);
    for (const [i, kind] of (["question", "passage", "option"] as const).entries()) await own(second.exam.documentId, kind, foreign[i]);
    const token = await send(first.assignment), otherToken = await send(second.assignment);
    const media = (file: ExamRow, clear?: string, suffix = "") => request("GET", `/files/${file.documentId}${suffix}`, clear);
    const safeText = (value: string) => {
      for (const secret of [...secrets, ...keys]) assert.equal(value.includes(secret), false, "private identifier disclosed");
      assert.equal(/https?:\/\/|provider_metadata|storageObjectKey/.test(value), false);
    };
    const refused = async (response: Response, status = 404) => {
      assert.equal(response.status, status);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const text = await response.text(); safeText(text);
      if (status === 404) assert.deepEqual(JSON.parse(text), { data: null, error: { status: 404, name: "NotFoundError", message: "Exam link unavailable." } });
    };
    const image = async (response: Response, mime = "image/png") => {
      assert.equal(response.status, 200); assert.equal(response.headers.get("content-type"), mime);
      assert.equal(response.headers.get("cache-control"), "no-store"); assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.equal(response.headers.get("location"), null); // The global Content-Security-Policy legitimately lists https: sources; every other header must carry no URL.
      safeText(JSON.stringify([...response.headers].filter(([name]) => name !== "content-security-policy")));
      for (const secret of [...secrets, ...keys]) assert.equal((response.headers.get("content-security-policy") ?? "").includes(secret), false);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    };
    await t.test("real Admin capability streams question, passage, option and shared uploads, without redeeming", async () => {
      for (const file of [question, passage, option]) await image(await media(file, token));
      await own(second.exam.documentId, "question", question);
      await image(await media(question, otherToken));
      const stored = await host.db.query(TOKEN).findOne({ where: { tokenHash: f.tokens.hashExamToken(token) } });
      assert.equal(stored.usedAt, null);
      for (const mime of ["image/jpeg", "image/gif", "image/webp"]) {
        await f.inject(FILE, option, { mime }); await image(await media(option, token), mime);
      }
      await f.inject(FILE, option, { mime: "image/png" });
    });
    await t.test("cross-test question, passage, component and unrelated ids confer no access", async () => {
      for (const file of [...foreign, unrelated, { ...unrelated, documentId: "z".repeat(24) }]) await refused(await media(file, token));
      await refused(await media(passage, otherToken));
      // A question associated to a different test's passage is not an eligible owner.
      const brokenFile = await upload(), foreignPassage = await own(second.exam.documentId, "passage", await upload());
      const owner = await own(first.exam.documentId, "question", brokenFile);
      const relation = host.db.metadata.get(QUESTION).attributes.passage as unknown as { joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } };
      await host.db.getConnection(relation.joinTable.name).insert({ [relation.joinTable.joinColumn.name]: owner.id,
        [relation.joinTable.inverseJoinColumn.name]: foreignPassage.id });
      await refused(await media(brokenFile, token));
    });
    await t.test("closed MIME, unsafe headers, storage keys, provider failure and byte limit", async sub => {
      for (const mime of ["image/svg+xml", "application/pdf", "", null, "IMAGE/PNG", "image/png; charset=utf-8", "image/png\r\nX-Evil: yes"]) {
        await f.inject(FILE, option, { mime }); await refused(await media(option, token));
      }
      await f.inject(FILE, option, { mime: "image/png" });
      const original = await host.db.query(FILE).findOne({ where: { id: option.id } });
      for (const hash of ["../private", "idambox_csrm_private_other", "bad\r\nheader"]) {
        await f.inject(FILE, option, { hash }); await refused(await media(option, token), 503);
      }
      await f.inject(FILE, option, { hash: original.hash });
      const get = host.config.get.bind(host.config);
      sub.mock.method(host.config, "get", ((name: string, ...args: unknown[]) => name === "plugin::upload.provider" ? "unavailable-provider" : get(name, ...args)) as typeof host.config.get);
      await refused(await media(option, token), 503); sub.mock.restoreAll();
      // Existing private reader enforces bytes and missing-object isolation, not upload metadata size.
      const { storageObjectKey } = await import("../src/platform/files/namespace");
      const location = path.join(directory, storageObjectKey({ expectedApplication: "lms", kind: "local" }, original.hash, original.ext));
      const { writeFile, unlink } = await import("node:fs/promises");
      await writeFile(location, Buffer.alloc(PRIVATE_READ_MAX_BYTES + 1)); await refused(await media(option, token), 503);
      await unlink(location); await refused(await media(option, token));
    });
    await t.test("exact raw id and complete method/path; static segments retain router case and slash behavior", async () => {
      await image(await media(question, token, "/"));
      await image(await r.httpRequest(`/API/V1/LMS/EXAM/FILES/${question.documentId}`, { headers: { "x-lms-exam-token": token } }));
      for (const raw of [question.documentId.toUpperCase(), question.documentId.slice(1), question.documentId + "a", question.documentId + ".png",
        question.documentId + "/extra", question.documentId + "%2fextra", question.documentId + "%2F", question.documentId + "%5c", "%61".repeat(24)]) {
        assert.equal(examOperation("GET", `/api/v1/lms/exam/files/${raw}`), undefined);
        assert.equal((await request("GET", `/files/${raw}`, token)).status, 404);
      }
      for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
        assert.equal(examOperation(method, `/api/v1/lms/exam/files/${question.documentId}`), undefined);
        assert.ok([404, 405].includes((await request(method, `/files/${question.documentId}`, token)).status));
      }
    });
    await t.test("anonymous, bearer-only and foreign capabilities; strict query, body and repeated header refusal", async () => {
      await refused(await media(question));
      const bearer = await r.token(await r.subjectFor("lms.student.two@idambox.com"), "lms");
      await refused(await request("GET", `/files/${question.documentId}`, undefined, undefined, { authorization: `Bearer ${bearer}` }));
      await refused(await media(passage, otherToken));
      const unknown = f.tokens.newExamToken(); secrets.push(unknown, f.tokens.hashExamToken(unknown));
      await refused(await media(question, unknown));
      for (const suffix of [`?token=${token}`, `?x-lms-exam-token=${token}`, "?anything=1", "?token=a&token=b"]) await refused(await media(question, token, suffix), 400);
      await refused(await request("GET", `/files/${question.documentId}`, `${token},${token}`), 400);
      // Raw HTTP covers GET bodies and genuinely repeated token header fields.
      const wire = async (body?: string, repeated = false): Promise<Response> => new Promise((resolve, reject) => {
        // Raw-array headers get no automatic Host or framing, and Node 24 servers refuse a request without Host before
        // the application, so both are explicit: the refusal under test must come from the exam policy.
        const headers: string[] = ["host", new URL(r.baseUrl).host, "x-lms-exam-token", token];
        if (repeated) headers.push("x-lms-exam-token", token);
        if (body !== undefined) headers.push("content-type", "application/json", "content-length", String(Buffer.byteLength(body)));
        const req = httpRequest(new URL(`/api/v1/lms/exam/files/${question.documentId}`, r.baseUrl), { method: "GET", headers }, res => {
          const chunks: Buffer[] = []; res.on("data", chunk => chunks.push(Buffer.from(chunk)));
          res.on("end", () => resolve(new Response(Buffer.concat(chunks), { status: res.statusCode,
            headers: Object.fromEntries(Object.entries(res.headers).filter((entry): entry is [string, string] => typeof entry[1] === "string")) })));
          res.on("error", () => reject(new Error("media response transport failed")));
        });
        req.on("error", () => reject(new Error("media request transport failed"))); req.end(body);
      });
      await refused(await wire(JSON.stringify({ token })), 400);
      await refused(await wire(undefined, true), 400);
      // The shared schema also rejects bodies when invoked directly with the real admission.
      const handler = f.load("lms/exam/files") as typeof import("../src/lms/exam/files");
      const admission = { ...await f.tokens.resolveExamToken(host, token), operation: "get-exam-file" as const };
      for (const body of [{ token }, { data: {} }, [], "token"]) await assert.rejects(handler.serveExamFile(host, {
        method: "GET", path: `/api/v1/lms/exam/files/${question.documentId}`, params: { fileId: question.documentId }, query: {},
        state: { lmsExamAdmission: admission }, request: { body }, get: () => "", set: () => {}, body: undefined,
      }), { status: 400 });
    });
    await t.test("expired, revoked, replaced, submitted and changed test bindings recheck before read", async () => {
      for (const state of ["expired", "revoked", "replaced", "submitted", "binding", "offline", "future", "ended"] as const) {
        const target = await r.make(), file = await upload(); await own(target.test.documentId, "question", file);
        const clear = await r.issue(target.assignment.documentId); secrets.push(clear, f.tokens.hashExamToken(clear));
        if (state === "expired") {
          const row = await host.db.query(TOKEN).findOne({ where: { tokenHash: f.tokens.hashExamToken(clear) } });
          await host.db.transaction(async ({ trx }) => f.tokens.expireExamToken(host, trx, target.assignment.id, row.id, new Date(Date.now() - 1000)));
        } else if (state === "revoked") await f.tokens.revokeAssignment(host, target.assignment.documentId, 1);
        else if (state === "replaced") { const next = await r.issue(target.assignment.documentId); secrets.push(next, f.tokens.hashExamToken(next)); }
        else if (state === "submitted") {
          assert.equal((await request("POST", "/attempt", clear, { data: {} })).status, 200);
          assert.equal((await request("POST", "/attempt/submit", clear, { data: {} })).status, 200);
        } else if (state === "binding") {
          const admission = { ...await f.tokens.resolveExamToken(host, clear), operation: "get-exam-file" as const };
          // Even a forged earlier admission cannot cross its token's bound student/test.
          const handler = f.load("lms/exam/files") as typeof import("../src/lms/exam/files");
          await assert.rejects(handler.serveExamFile(host, { method: "GET", path: `/api/v1/lms/exam/files/${file.documentId}`,
            params: { fileId: file.documentId }, state: { lmsExamAdmission: { ...admission, testDocumentId: second.exam.documentId } },
            get: () => "", set: () => {}, body: undefined }), { status: 404 });
          continue;
        } else await f.inject("api::lms-online-test.lms-online-test", target.test, state === "offline" ? { deliveryMode: "OFFLINE" }
          : state === "future" ? { startDate: "2099-01-01T00:00:00.000Z" } : { endDate: "2000-01-01T00:00:00.000Z" });
        await refused(await media(file, clear));
      }
    });
    if (dialect === "postgres") await t.test("ownership and token changes while waiting for the assignment lock are re-read", async () => {
      for (const change of ["ownership", "token"] as const) {
        const target = await r.make(), file = await upload(), owner = await own(target.test.documentId, "question", file);
        const clear = await r.issue(target.assignment.documentId); secrets.push(clear, f.tokens.hashExamToken(clear));
        const admission = { ...await f.tokens.resolveExamToken(host, clear), operation: "get-exam-file" as const };
        const handler = f.load("lms/exam/files") as typeof import("../src/lms/exam/files");
        let release!: () => void, locked!: () => void;
        const ready = new Promise<void>(resolve => { locked = resolve; }), gate = new Promise<void>(resolve => { release = resolve; });
        const held = host.db.transaction(async ({ trx }) => {
          await f.tokens.lockExamAssignment(host, trx, target.assignment.documentId); locked(); await gate;
          if (change === "ownership") await host.db.query(QUESTION).update({ where: { id: owner.id }, data: { images: [] } });
          else {
            const row = await host.db.query(TOKEN).findOne({ where: { tokenHash: f.tokens.hashExamToken(clear) } });
            await f.tokens.expireExamToken(host, trx, target.assignment.id, row.id, new Date(Date.now() - 1000));
          }
        });
        await ready;
        let read: Promise<void> | undefined;
        let settled: Promise<void> | undefined;
        try {
          read = handler.serveExamFile(host, { method: "GET", path: `/api/v1/lms/exam/files/${file.documentId}`, params: { fileId: file.documentId },
            state: { lmsExamAdmission: admission }, get: () => "", set: () => {}, body: undefined });
          settled = assert.rejects(read, { status: 404 });
          // Wait for an actual PostgreSQL lock wait, not elapsed time as proof.
          let waiting = false;
          for (let i = 0; i < 200; i++) {
            const result = await host.db.connection.raw("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query like '%for update%'");
            if (Number(result.rows[0].n) > 0) { waiting = true; break; }
            await new Promise(resolve => setTimeout(resolve, 10));
          }
          assert.equal(waiting, true, "media read must wait for held assignment lock");
        } finally { release(); await held; await settled; }
      }
    });
    await t.test("storage/limiter unavailability suppress diagnostics; token and address budgets apply", async sub => {
      const bucket = "api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket";
      const connection = host.db.connection;
      // Private storage configuration refusal is uniform and does not include the supplied directory.
      const previous = process.env.IDAMBOX_PRIVATE_LOCAL_DIR;
      process.env.IDAMBOX_PRIVATE_LOCAL_DIR = host.dirs.static.public;
      try { await refused(await media(question, token), 503); } finally { process.env.IDAMBOX_PRIVATE_LOCAL_DIR = previous; }
      const query = host.db.metadata.get.bind(host.db.metadata);
      sub.mock.method(host.db.metadata, "get", ((uid: string) => { if (uid === bucket) throw new Error("provider-diagnostic"); return query(uid); }) as typeof host.db.metadata.get);
      try { await refused(await media(question, token), 503); } finally { sub.mock.restoreAll(); }
      await connection(host.db.metadata.get(bucket).tableName).delete();
      const instant = Date.now(); sub.mock.method(Date, "now", () => instant);
      let tokenLimited = false;
      for (let i = 0; i < 121; i++) {
        const response = await media(question, token);
        if (response.status === 429) {
          assert.ok(Number(response.headers.get("retry-after")) > 0); await refused(response, 429); tokenLimited = true; break;
        }
        await image(response);
      }
      assert.equal(tokenLimited, true);
      let addressLimited = false;
      for (let i = 0; i < 241; i++) {
        const unknown = f.tokens.newExamToken(); secrets.push(unknown, f.tokens.hashExamToken(unknown));
        const response = await media(question, unknown);
        if (response.status === 429) { assert.ok(Number(response.headers.get("retry-after")) > 0); await refused(response, 429); addressLimited = true; break; }
        await refused(response);
      }
      assert.equal(addressLimited, true);
    });
    await t.test("responses, audit events and logs disclose no clear token, hash, storage key or URL", async () => {
      const events = JSON.stringify(await f.events(first.assignment.documentId)); safeText(events);
      const text = logs.join("\n");
      for (const secret of secrets) assert.equal(text.includes(secret), false, "exam credential logged");
      assert.equal(text.includes("provider-diagnostic"), false);
    });
  } finally {
    fixture?.restore(); await runtime?.close();
    for (const [key, value] of [["IDAMBOX_PRIVATE_STORAGE", saved.storage], ["IDAMBOX_PRIVATE_LOCAL_DIR", saved.directory]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await rm(directory, { recursive: true, force: true });
  }
});
