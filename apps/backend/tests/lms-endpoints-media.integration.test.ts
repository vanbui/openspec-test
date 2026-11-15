import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { fileReadable } from "../src/lms/media/file-owners";
import type { LmsScopeInput } from "../src/lms/scope/predicates";
import { createLocalPrivateObjectTransport, createPrivateFileStorage } from "../src/platform/files/storage-port";
import { PRIVATE_READ_MAX_BYTES } from "../src/platform/files/send-stored-file";
import { createVideoProvider, VIDEO_RESPONSE_MAX_BYTES, type VideoProvider } from "../src/lms/media/video-provider";

const CLASS = "api::lms-class.lms-class", MODULE = "api::lms-module.lms-module";
const MATERIAL = "api::lms-material.lms-material", FILE = "plugin::upload.file";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const PASSAGE = "api::lms-online-test-passage.lms-online-test-passage";
const TEST = "api::lms-online-test.lms-online-test";
type Row = { id: number; documentId: string; [key: string]: unknown };

test("file scope refuses missing uploads and never trusts a polymorphic owner without its actual media relation", async () => {
  const fileId = "a".repeat(24);
  const input: LmsScopeInput = { params: { fileId }, body: null, now: new Date(),
    membership: { userDocumentId: "b".repeat(24), studentClassIds: new Set(["c".repeat(24)]),
      tutorClassIds: new Set(), entranceTestIds: new Set() },
    reader: { find: async () => null, findFirst: async () => { throw new Error("Missing upload must stop resolution"); } } };
  assert.equal(await fileReadable(input, "student"), false);
  input.reader.find = async () => ({ id: 1, documentId: fileId,
    related: [{ __type: CLASS, documentId: "c".repeat(24) }, { __type: "lms.test-option", id: 42 }] });
  input.reader.findFirst = async () => null;
  assert.equal(await fileReadable(input, "student"), false);
});

test("file scope follows media and component metadata paths and refuses broken or inconsistent test chains", async () => {
  const fileId = "a".repeat(24), classId = "b".repeat(24), testId = "c".repeat(24);
  const ref = (documentId: string) => ({ id: 1, documentId });
  const module = { ...ref("d".repeat(24)), lmsClass: ref(classId) };
  let selectedUid = MATERIAL, selectedField = "pdf";
  let owner: Row | null = { ...ref("e".repeat(24)), module };
  const queries: Record<string, unknown>[] = [];
  const input: LmsScopeInput = { params: { fileId }, body: null, now: new Date("2026-11-07T00:00:00Z"),
    membership: { userDocumentId: "f".repeat(24), studentClassIds: new Set([classId]),
      tutorClassIds: new Set([classId]), entranceTestIds: new Set([testId]) },
    reader: { find: async () => ({ ...ref(fileId) }), findFirst: async (uid, where) => {
      queries.push(where);
      return uid === selectedUid && selectedField in where ? owner : null;
    } } };
  for (const [uid, field] of [[MATERIAL, "pdf"], ["api::lms-writing-homework.lms-writing-homework", "promptImage"],
    ["api::lms-class-recording.lms-class-recording", "videoFile"], ["api::lms-homework-video.lms-homework-video", "videoFile"]]) {
    selectedUid = uid; selectedField = field;
    owner = { ...ref("e".repeat(24)), module };
    assert.equal(await fileReadable(input, "student"), true);
    assert.equal(await fileReadable(input, "tutor"), true);
    for (const invalid of [null, { ...owner, module: null }, { ...owner, module: { lmsClass: ref(classId) } },
      { ...owner, module: { ...module, lmsClass: ref("z".repeat(24)) } }]) {
      owner = invalid;
      assert.equal(await fileReadable(input, "student"), false);
    }
  }
  for (const [uid, field] of [[PASSAGE, "images"], [QUESTION, "images"], [QUESTION, "options"]]) {
    selectedUid = uid; selectedField = field;
    const test = { ...ref(testId), testType: "MODULE", module };
    const base = { ...ref("e".repeat(24)), onlineTest: test };
    owner = base;
    assert.equal(await fileReadable(input, "student"), true);
    if (field === "options") assert.ok(queries.some((where) => JSON.stringify(where.options) === JSON.stringify({ image: { documentId: { $eq: fileId } } })));
    for (const invalid of [null, { ...base, onlineTest: null }, { ...base, onlineTest: { ...test, module: null } },
      { ...base, onlineTest: { ...test, subjectLevel: ref("g".repeat(24)) } },
      ...(uid === QUESTION ? [{ ...base, passage: { ...ref("h".repeat(24)), onlineTest: ref("i".repeat(24)) } }] : [])]) {
      owner = invalid;
      assert.equal(await fileReadable(input, "student"), false);
    }
    owner = { ...base, onlineTest: { ...test, testType: "ENTRANCE", module: null } };
    assert.equal(await fileReadable(input, "student"), true);
    assert.equal(await fileReadable(input, "tutor"), false);
    owner = { ...base, onlineTest: { ...test, testType: "ENTRANCE" } };
    assert.equal(await fileReadable(input, "student"), false);
    owner = { ...base, onlineTest: { ...test, documentId: "j".repeat(24), testType: "ENTRANCE", module: null } };
    assert.equal(await fileReadable(input, "student"), false);
  }
});

test("private file HTTP: real owner chains, application admission, bounded bytes and refusal isolation", { timeout: 600_000 }, async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "lms-media-"));
  const runtime = await bootLmsEndpointRuntime("lms_media", { IDAMBOX_PRIVATE_STORAGE: "local", IDAMBOX_PRIVATE_LOCAL_DIR: directory });
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const docs = <T extends UID.ContentType>(uid: T) => strapi.documents(uid);
    const one = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const two = await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"), "lms");
    const tutor = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
    const otherTutor = await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com"), "lms");
    const wrongApp = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "csrm");
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    // The development seed has classes but no modules; the owner chain needs a real class module.
    const moduleA = await docs(MODULE).create({ data: { title: "Media module", moduleType: "LESSON", orderIndex: 1, lmsClass: classA.documentId } }) as Row;
    assert.ok(moduleA);
    const bytes = Buffer.from("%PDF-1.7\nPrivate class material\n");
    const storage = createPrivateFileStorage({ expectedApplication: "lms", kind: "local", extensions: new Set([".pdf", ".png", ".mp4"]),
      files: () => query(FILE), providerName: () => "local",
      transport: () => createLocalPrivateObjectTransport(directory, { expectedApplication: "lms", kind: "local" }, PRIVATE_READ_MAX_BYTES) });
    const upload = async (image = false, video = false) => {
      const stored = await storage.put(bytes, { ext: video ? ".mp4" : image ? ".png" : ".pdf", mime: video ? "video/mp4" : image ? "image/png" : "application/pdf" });
      const row = await query(FILE).update({ where: { id: stored.fileId }, data: { name: "Class résumé.pdf" } }) as Row;
      return row;
    };
    const pdf = await upload();
    await docs(MATERIAL).create({ data: { title: "Private PDF", module: moduleA.documentId, pdf: pdf.id } });
    const cover = await upload(true);
    await docs(CLASS).update({ documentId: classA.documentId, data: { coverImage: cover.id } });
    const notice = await upload(true), tutorNotice = await upload(true), futureNotice = await upload(true);
    for (const [file, targetAudience, extra] of [[notice, "ALL", {}], [tutorNotice, "TUTORS", {}],
      [futureNotice, "ALL", { startDate: "2099-01-01T00:00:00Z" }]] as const) {
      await docs("api::lms-announcement.lms-announcement").create({ data: {
        title: "Private notice", body: "Notice", targetAudience, classes: [classA.documentId], image: file.id, ...extra,
      } });
    }
    const homework = await upload(true);
    await docs("api::lms-writing-homework.lms-writing-homework").create({ data: {
      title: "Private prompt", promptText: "Write", module: moduleA.documentId, promptImage: homework.id,
    } });
    const testRow = await docs(TEST).create({ data: { title: "Media test", testType: "MODULE", deliveryMode: "ONLINE", module: moduleA.documentId } }) as Row;
    const passage = await upload(true), question = await upload(true), option = await upload(true);
    const passageRow = await docs(PASSAGE).create({ data: { body: "Passage", onlineTest: testRow.documentId, images: [passage.id] } }) as Row;
    await docs(QUESTION).create({ data: { body: "Question", answerMode: "SINGLE", onlineTest: testRow.documentId, passage: passageRow.documentId,
      images: [question.id], options: [{ text: "Option", isCorrect: true, image: option.id }] } });
    const recording = await upload(false, true), homeworkVideo = await upload(false, true);
    await docs("api::lms-class-recording.lms-class-recording").create({ data: {
      title: "Private recording", module: moduleA.documentId, videoFile: recording.id,
    } });
    await docs("api::lms-homework-video.lms-homework-video").create({ data: {
      title: "Private walkthrough", module: moduleA.documentId, videoFile: homeworkVideo.id,
    } });
    const assignedImage = await upload(true), assignedOption = await upload(true);
    const classWithSubject = await query(CLASS).findOne({ where: { documentId: classA.documentId }, populate: { subjectLevel: true } }) as Row;
    const subjectLevel = classWithSubject.subjectLevel as Row;
    const entrance = await docs(TEST).create({ data: { title: "Assigned entrance media", testType: "ENTRANCE",
      deliveryMode: "ONLINE", subjectLevel: subjectLevel.documentId } }) as Row;
    await docs(QUESTION).create({ data: { body: "Assigned question", answerMode: "SINGLE", onlineTest: entrance.documentId,
      images: [assignedImage.id], options: [{ text: "Assigned option", isCorrect: true, image: assignedOption.id }] } });
    const student = await query("api::idambox-user.idambox-user").findOne({ where: { email: "lms.student.one@idambox.com" } }) as Row;
    const assignment = await docs("api::lms-online-test-assignment.lms-online-test-assignment").create({ data: {
      student: student.documentId, onlineTest: entrance.documentId,
    } }) as Row;
    const orphan = await upload();
    const foreignOwner = await upload();
    // A real upload relation in another application cannot confer LMS ownership, even with an LMS-shaped key.
    await query("api::csrm-request-attachment.csrm-request-attachment").create({ data: {
      documentId: "x".repeat(24), file: foreignOwner.id, fileName: "Other application file", fileType: "pdf",
      byteSize: bytes.length, sha256: "0".repeat(64), uploaderPart: "requestor", uploadedAt: new Date().toISOString(),
      scanStatus: "clean", aiTextIncluded: false,
    } });
    const foreign = await upload();
    await query(FILE).update({ where: { id: foreign.id }, data: { hash: `csrm_${"a".repeat(32)}` } });
    await docs(MATERIAL).create({ data: { title: "Foreign key", module: moduleA.documentId, pdf: foreign.id } });

    // Patch the compiled production port used by the HTTP runtime; refused scope must not construct or read storage.
    const require = createRequire(__filename);
    const port = require(path.join(strapi.dirs.dist.root, "src/platform/files/storage-port.js")) as typeof import("../src/platform/files/storage-port");
    let storageCalls = 0, reads = 0;
    let failure: "missing" | "failed" | "oversize" | null = null;
    const original = port.createPrivateFileStorage;
    t.mock.method(port, "createPrivateFileStorage", (options: Parameters<typeof original>[0]) => {
      storageCalls++;
      const real = original(options);
      return { ...real, read: async (id: number) => {
        reads++;
        if (failure === "missing") throw new port.PrivateStorageError("STORAGE_FILE_MISSING");
        if (failure === "failed") throw new Error("private-provider-secret");
        if (failure === "oversize") return Buffer.alloc(PRIVATE_READ_MAX_BYTES + 1);
        return real.read(id);
      } };
    });
    const get = (id: string, token = one, suffix = "") => runtime.request(`/api/v1/lms/files/${id}${suffix}`,
      { headers: { authorization: `Bearer ${token}` } });
    const classFiles = [pdf, cover, notice, homework, passage, question, option, recording, homeworkVideo];
    for (const file of classFiles) {
      for (const token of [one, tutor]) {
        const response = await get(file.documentId, token);
        assert.equal(response.status, 200, `${file.documentId}: ${await (response.status === 200 ? Promise.resolve("") : response.text())}`);
        assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
        assert.match(response.headers.get("content-disposition")!, /^attachment;.*filename\*=UTF-8''Class%20r%C3%A9sum%C3%A9.pdf$/);
        assert.equal(response.headers.get("content-type"), file.mime);
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.equal(response.headers.get("x-content-type-options"), "nosniff");
        assert.equal(response.headers.get("content-security-policy"), "default-src 'none'; sandbox");
      }
    }
    assert.equal((await get(tutorNotice.documentId, tutor)).status, 200);
    for (const file of [assignedImage, assignedOption]) assert.equal((await get(file.documentId)).status, 200);
    const counts = async () => {
      const snapshot: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter((uid) => uid.startsWith("api::lms-")
        || uid.includes("audit") || uid.includes("job") || uid === "api::idambox-user.idambox-user" || uid === FILE)) {
        snapshot[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return snapshot;
    };
    const before = await counts();
    for (const [id, token, suffix] of [
      ...classFiles.flatMap((file) =>
        [[file.documentId, two, ""], [file.documentId, otherTutor, ""]]),
      [orphan.documentId, one, ""], [tutorNotice.documentId, one, ""], [futureNotice.documentId, one, ""],
      [foreignOwner.documentId, one, ""], [assignedImage.documentId, two, ""], [assignedOption.documentId, tutor, ""],
      [pdf.documentId, "", ""],
      ["z".repeat(24), one, ""], [pdf.documentId, wrongApp, ""], [pdf.documentId, one, "?populate=*"]]) {
      const calls = storageCalls, readCount = reads;
      const response = await get(id, token, suffix);
      assert.ok([400, 401, 403, 404].includes(response.status), `${response.status}: ${await response.text()}`);
      assert.equal(storageCalls, calls);
      assert.equal(reads, readCount);
    }
    assert.deepEqual(await counts(), before);
    // Revocation has no public workflow yet. Change only this disposable fixture through database metadata.
    const assignmentMeta = strapi.db.metadata.get("api::lms-online-test-assignment.lms-online-test-assignment");
    const revokedColumn = (assignmentMeta.attributes.revokedAt as { columnName: string }).columnName;
    assert.ok(revokedColumn);
    await strapi.db.getConnection(assignmentMeta.tableName).where({ id: assignment.id }).update({ [revokedColumn]: new Date().toISOString() });
    for (const file of [assignedImage, assignedOption]) {
      const calls = storageCalls;
      assert.equal((await get(file.documentId)).status, 403);
      assert.equal(storageCalls, calls, "revoked assignments deny before storage");
    }
    const foreignResponse = await get(foreign.documentId);
    assert.equal(foreignResponse.status, 503);
    assert.doesNotMatch(await foreignResponse.text(), /csrm_|provider|hash|private-provider-secret/);
    for (const [mode, status] of [["missing", 404], ["failed", 503], ["oversize", 503]] as const) {
      failure = mode;
      const response = await get(pdf.documentId);
      assert.equal(response.status, status);
      assert.doesNotMatch(await response.text(), /private-provider-secret|STORAGE_|lms\//);
    }
  } finally { await runtime.close(); await rm(directory, { recursive: true, force: true }); }
});

// Provider transport is in-process in every test, including explicitly configured cases.
test("video provider: closed defaults, bounded transport and safe response projection", async () => {
  let calls = 0;
  const secret = "server-only-video-secret";
  let response: () => Response = () => new Response(JSON.stringify({
    files: [{ type: "video/mp4", link: "https://vod.vimeocdn.com/authorized.mp4" }],
    pictures: { sizes: [{ link: "https://i.vimeocdn.com/thumbnail.jpg" }] }, duration: 120,
    owner: "private-owner", token: secret,
  }));
  const transport: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(String(url), "https://api.vimeo.com/videos/12345?fields=files,pictures,duration");
    assert.equal((init?.headers as Record<string, string>).authorization, `Bearer ${secret}`);
    assert.equal(init?.redirect, "error");
    assert.ok(init?.signal);
    return response();
  };
  for (const config of [undefined, {}, { enabled: true }, { accessToken: secret }, { enabled: true, accessToken: "" }]) {
    await assert.rejects(createVideoProvider(config, transport).resolve("12345"), { status: 503 });
  }
  assert.equal(calls, 0);
  const provider = createVideoProvider({ enabled: true, accessToken: secret }, transport);
  await assert.rejects(provider.resolve("12345/../../users"), { status: 503 });
  assert.equal(calls, 0);
  assert.deepEqual(await provider.resolve("12345"), {
    playbackUrl: "https://vod.vimeocdn.com/authorized.mp4", videoThumbnailUrl: "https://i.vimeocdn.com/thumbnail.jpg", videoDuration: 120,
  });
  response = () => new Response(JSON.stringify({ files: [{ type: "video/mp4",
    link: "https://player.vimeo.com/progressive_redirect/playback/authorized/file.mp4" }] }));
  assert.deepEqual(await provider.resolve("12345"), {
    playbackUrl: "https://player.vimeo.com/progressive_redirect/playback/authorized/file.mp4",
  });
  for (const value of [
    { files: [{ type: "video/mp4", link: "https://public.example.test/leak" }] },
    { files: [{ type: "video/mp4", link: "https://user:password@vod.vimeocdn.com/video" }] },
    { files: [{ type: "video/mp4", link: `https://vod.vimeocdn.com/${secret}` }] },
    { files: [{ type: "video/mp4", link: "http://vod.vimeocdn.com/video" }] },
    { files: [{ type: "video/mp4", link: "https://vimeocdn.com.evil.test/video" }] },
    { files: [{ type: "video/mp4", link: "https://api.vimeo.com/videos/12345" }] },
    { files: [{ type: "video/mp4", link: "https://player.vimeo.com/video/12345" }] },
    {}, null, { files: "malformed" },
  ]) {
    response = () => new Response(JSON.stringify(value));
    await assert.rejects(provider.resolve("12345"), (error: Error & { status?: number }) => {
      assert.equal(error.status, 503);
      assert.equal(error.message, "LMS playback is unavailable.");
      return true;
    });
  }
  response = () => new Response(`remote-body-${secret}`, { status: 401 });
  await assert.rejects(provider.resolve("12345"), { status: 503, message: "LMS playback is unavailable." });
  response = () => new Response("x".repeat(VIDEO_RESPONSE_MAX_BYTES + 1));
  await assert.rejects(provider.resolve("12345"), { status: 503 });
  let cancelled = false;
  response = () => new Response(new ReadableStream<Uint8Array>({
    pull(controller) { controller.enqueue(new Uint8Array(VIDEO_RESPONSE_MAX_BYTES)); },
    cancel() { cancelled = true; },
  }));
  await assert.rejects(provider.resolve("12345"), { status: 503 });
  assert.equal(cancelled, true);
  const timeoutProvider = createVideoProvider({ enabled: true, accessToken: secret }, async (_url, init) => {
    throw Object.assign(new Error(`remote timeout ${secret}`), { name: init?.signal ? "TimeoutError" : "Error" });
  });
  await assert.rejects(timeoutProvider.resolve("12345"), { status: 503, message: "LMS playback is unavailable." });
});

test("playback HTTP: both resources require complete class membership before deterministic provider resolution", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_playback");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const one = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms");
    const two = await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"), "lms");
    const tutor = await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms");
    const otherTutor = await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com"), "lms");
    const wrongApp = await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "csrm");
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const moduleA = await strapi.documents(MODULE).create({ data: {
      title: "Playback module", moduleType: "LESSON", orderIndex: 1, lmsClass: classA.documentId,
    } }) as Row;
    const require = createRequire(__filename);
    const port = require(path.join(strapi.dirs.dist.root, "src/lms/media/video-provider.js")) as typeof import("../src/lms/media/video-provider");
    let calls = 0, constructions = 0, storageCalls = 0;
    let mode: "safe" | "failure" | "unsafe" = "safe";
    const provider: VideoProvider = { resolve: async (id) => {
      calls++;
      assert.equal(id, "12345");
      if (mode === "failure") throw new Error("private-remote-body-server-token-owner");
      return { playbackUrl: mode === "unsafe" ? "https://user:secret@untrusted.test/video" : "https://vod.vimeocdn.com/authorized.mp4",
        videoThumbnailUrl: "https://i.vimeocdn.com/thumbnail.jpg", videoDuration: 120 };
    } };
    const storagePort = require(path.join(strapi.dirs.dist.root, "src/platform/files/storage-port.js")) as typeof import("../src/platform/files/storage-port");
    t.mock.method(storagePort, "createPrivateFileStorage", () => { storageCalls++; throw new Error("Playback must not open private storage"); });
    const snapshot = async () => {
      const data: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter((uid) => uid.startsWith("api::lms-") || uid.includes("audit")
        || uid.includes("job") || uid === FILE || uid === "api::idambox-user.idambox-user")) {
        data[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return data;
    };
    const fixtures = [];
    for (const [uid, route] of [
      ["api::lms-class-recording.lms-class-recording", "class_recordings"],
      ["api::lms-homework-video.lms-homework-video", "homework_videos"],
    ] as const) {
      const row = await strapi.documents(uid).create({ data: {
        title: "Scoped playback", description: "Safe description", module: moduleA.documentId, uploadStatus: "READY",
        videoProviderId: "12345", videoEmbedUrl: "https://private-owner.test/embed/server-token",
        videoThumbnailUrl: "https://private-owner.test/thumbnail/server-token", videoDuration: 999,
      } }) as Row;
      fixtures.push({ uid, route, row });
      const response = await runtime.request(`/api/v1/lms/${route}/${row.documentId}`, { headers: { authorization: `Bearer ${one}` } });
      assert.equal(response.status, 503, "Default provider is closed without server configuration");
      assert.doesNotMatch(await response.text(), /private-owner|server-token|12345/);
    }
    t.mock.method(port, "createVideoProvider", () => { constructions++; return provider; });
    for (const { uid, route, row } of fixtures) {
      const get = (id = row.documentId, token = one, suffix = "") => runtime.request(`/api/v1/lms/${route}/${id}${suffix}`,
        { headers: { authorization: `Bearer ${token}` } });
      for (const token of [one, tutor]) {
        const response = await get(row.documentId, token);
        assert.equal(response.status, 200, await (response.status === 200 ? Promise.resolve("") : response.text()));
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.deepEqual(await response.json(), { data: { documentId: row.documentId, title: "Scoped playback", description: "Safe description",
          uploadStatus: "READY", playbackUrl: "https://vod.vimeocdn.com/authorized.mp4",
          videoThumbnailUrl: "https://i.vimeocdn.com/thumbnail.jpg", videoDuration: 120 } });
      }
      const before = await snapshot();
      const beforeCalls = calls, beforeConstructions = constructions;
      for (const [id, token, suffix] of [[row.documentId, two, ""], [row.documentId, otherTutor, ""],
        [row.documentId, wrongApp, ""], [row.documentId, "", ""], ["z".repeat(24), one, ""],
        ["123", one, ""], [row.documentId, one, "?populate=*"], [row.documentId, one, "?token=secret"]]) {
        const response = await get(id, token, suffix);
        assert.ok([400, 401, 403, 404].includes(response.status), `${response.status}: ${await response.text()}`);
      }
      assert.equal(calls, beforeCalls);
      assert.equal(constructions, beforeConstructions);
      assert.deepEqual(await snapshot(), before);
      for (const next of ["failure", "unsafe"] as const) {
        mode = next;
        const response = await get();
        assert.equal(response.status, 503);
        assert.doesNotMatch(await response.text(), /private-remote|server-token|owner|untrusted|12345/);
      }
      mode = "safe";
      await strapi.documents(uid).update({ documentId: row.documentId, data: { uploadStatus: "PENDING" } });
      const pendingCalls = calls;
      assert.equal((await get()).status, 503);
      assert.equal(calls, pendingCalls);
      await strapi.documents(uid).update({ documentId: row.documentId, data: { uploadStatus: "READY", videoProviderId: "" } });
      assert.equal((await get()).status, 503);
      assert.equal(calls, pendingCalls);
      // A broken stored chain must deny before constructing a provider, including an otherwise eligible caller.
      await query(uid).update({ where: { id: row.id }, data: { module: null, videoProviderId: "12345" } });
      const brokenConstructions = constructions;
      assert.equal((await get()).status, 403);
      assert.equal(constructions, brokenConstructions);
      assert.equal(calls, pendingCalls);
    }
    assert.equal(storageCalls, 0);
  } finally { await runtime.close(); }
});
