import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { projectForCaller } from "../src/lms/scope/projection";
import { decideLmsScope } from "../src/lms/scope/predicates";
import { lmsOperationDescriptor } from "../src/lms/scope/operations";
import type { LmsScopeReader } from "../src/lms/scope/membership";

const ANNOUNCEMENT = "api::lms-announcement.lms-announcement";
const CLASS = "api::lms-class.lms-class";
const USER = "api::idambox-user.idambox-user";
type Row = { documentId: string; [key: string]: unknown };
type Envelope = { data: Row };
type Collection = { data: Row[]; meta: { pagination: { total: number; page: number; pageSize: number; pageCount: number } } };

test("announcement projection emits only approved fields and namespaced image references", () => {
  const fileId = "c".repeat(24);
  const result = projectForCaller("announcement", {
    documentId: "a".repeat(24), title: "Notice", body: "Body", targetAudience: "STUDENTS",
    classes: [{ documentId: "b".repeat(24), students: [{ email: "private-contact" }] }],
    image: { documentId: fileId, name: "Notice image", mime: "image/png", size: 1,
      url: "storage-secret", hash: "key-secret", provider_metadata: { key: "provider-secret" } },
  }, { callerDocumentId: "d".repeat(24), branches: ["student"] });
  assert.deepEqual(result, { documentId: "a".repeat(24), title: "Notice", body: "Body", targetAudience: "STUDENTS",
    image: { documentId: fileId, name: "Notice image", mime: "image/png", size: 1, downloadUrl: `/api/v1/lms/files/${fileId}` } });
});

test("announcement scope enforces audience, class membership and inclusive server time windows", async () => {
  const announcementId = "a".repeat(24), classA = "b".repeat(24), classB = "c".repeat(24);
  const now = new Date("2026-11-06T12:00:00Z");
  let row: { id: number; documentId: string; [key: string]: unknown } | null = null;
  const reader: LmsScopeReader = { find: async () => row, findFirst: async () => null };
  const input = { membership: { userDocumentId: "d".repeat(24), studentClassIds: new Set([classA]),
    tutorClassIds: new Set([classB]), entranceTestIds: new Set<string>() }, reader, now, params: { announcementId }, body: null };
  const descriptor = lmsOperationDescriptor("GET:/api/v1/lms/announcements/{announcementId}")!;
  const base = { id: 1, documentId: announcementId, classes: [{ documentId: classA }], targetAudience: "STUDENTS" };
  for (const invalid of [null, { ...base, classes: [] }, { ...base, targetAudience: "TUTORS" },
    { ...base, classes: [{ documentId: classB }] }, { ...base, startDate: "2026-11-06T12:00:01Z" },
    { ...base, endDate: "2026-11-06T11:59:59Z" }]) {
    row = invalid;
    assert.equal(await decideLmsScope(descriptor, ["student"], input), null);
  }
  row = { ...base, targetAudience: "ALL", startDate: now.toISOString(), endDate: now.toISOString() };
  assert.deepEqual((await decideLmsScope(descriptor, ["student", "tutor"], input))?.branches, ["student"]);
  row = { ...base, targetAudience: "TUTORS", classes: [{ documentId: classB }] };
  assert.deepEqual((await decideLmsScope(descriptor, ["student", "tutor"], input))?.branches, ["tutor"]);
});

test("announcement HTTP: audience-aware lists, detail, counts and refusal isolation", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_content");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const docs = strapi.documents(ANNOUNCEMENT);
    const tokens = {
      one: await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms"),
      two: await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"), "lms"),
      tutor: await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms"),
      otherTutor: await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com"), "lms"),
    };
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    assert.ok(classA && classB);
    // Keep exact page and count expectations independent of development announcement fixtures.
    for (const row of await query(ANNOUNCEMENT).findMany() as Row[]) await docs.delete({ documentId: row.documentId });
    const create = (title: string, targetAudience: "STUDENTS" | "TUTORS" | "ALL", classes: string[], extra = {}) =>
      docs.create({ data: { title, body: `${title} body`, targetAudience, classes, ...extra } }) as Promise<Row>;
    const studentsA = await create("Student A notice", "STUDENTS", [classA.documentId]);
    const tutorsA = await create("Tutor A private notice", "TUTORS", [classA.documentId]);
    const allA = await create("All A notice", "ALL", [classA.documentId]);
    const studentsB = await create("Student B private notice", "STUDENTS", [classB.documentId]);
    const tutorsB = await create("Tutor B private notice", "TUTORS", [classB.documentId]);
    const shared = await create("Shared notice", "ALL", [classA.documentId, classB.documentId]);
    const future = await create("Future private notice", "ALL", [classA.documentId], { startDate: "2099-01-01T00:00:00Z" });
    const expired = await create("Expired private notice", "ALL", [classA.documentId], { endDate: "2000-01-01T00:00:00Z" });
    const orphan = await create("Orphan private notice", "ALL", []);
    const file = await query("plugin::upload.file").create({ data: {
      name: "Notice image", hash: "private-announcement-key", ext: ".png", mime: "image/png", size: 1,
      url: "/private-announcement-url", provider: "local", provider_metadata: { key: "private-provider-key" }, folderPath: "/",
    } }) as { id: number; documentId: string };
    await docs.update({ documentId: studentsA.documentId, data: { image: file.id } });
    const tutorFile = await query("plugin::upload.file").create({ data: {
      name: "Tutor image", hash: "private-tutor-key", ext: ".png", mime: "image/png", size: 1,
      url: "/private-tutor-url", provider: "local", folderPath: "/",
    } }) as { id: number; documentId: string };
    await docs.update({ documentId: tutorsA.documentId, data: { image: tutorFile.id } });
    // Metadata reads must never ask the upload provider for bytes, mutations or a public signed URL.
    let providerCalls = 0;
    const provider = strapi.plugin("upload").provider as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const method of ["upload", "uploadStream", "delete", "getSignedUrl"]) {
      if (typeof provider[method] === "function") t.mock.method(provider, method, async () => {
        providerCalls++;
        throw new Error("Unexpected announcement provider call");
      });
    }
    const get = (suffix = "", token = tokens.one) => runtime.request(`/api/v1/lms/announcements${suffix}`,
      { headers: { authorization: `Bearer ${token}` } });
    const snapshot = async () => {
      const result: Record<string, unknown> = {};
      const uids = Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::lms-")
        || uid.includes("job") || uid === USER || uid === "plugin::upload.file");
      for (const uid of uids) result[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      return result;
    };
    const refused = async (request: () => Promise<Response>, statuses: number[]) => {
      const before = await snapshot();
      const response = await request();
      const text = await response.text();
      assert.ok(statuses.includes(response.status), `${response.status}: ${text}`);
      const result = JSON.parse(text) as { data?: unknown; error?: unknown };
      assert.ok(result.error);
      assert.equal(result.data ?? null, null);
      for (const secret of ["private notice", "private-announcement", "private-provider", file.documentId]) {
        assert.equal(text.includes(secret), false, secret);
      }
      assert.deepEqual(await snapshot(), before, "refusal leaves records, relations, audit and jobs unchanged");
      assert.equal(providerCalls, 0, "refusal never calls the upload provider");
    };
    const collection = async (token: string, expected: Row[], suffix = "") => {
      const response = await get(suffix, token);
      assert.equal(response.status, 200);
      const result = await response.json() as Collection;
      assert.deepEqual(result.data.map(row => row.documentId), expected.map(row => row.documentId).sort());
      assert.equal(result.meta.pagination.total, expected.length);
      const text = JSON.stringify(result);
      for (const secret of ["private-announcement", "private-provider", "classes", "provider_metadata"]) assert.equal(text.includes(secret), false);
      return result;
    };

    await t.test("two Students and linked/unlinked Tutors see only their class and audience", async () => {
      const studentList = await collection(tokens.one, [studentsA, allA, shared]);
      assert.equal(JSON.stringify(studentList).includes(tutorFile.documentId), false, "Tutor image links never enter Student output");
      await collection(tokens.two, [studentsB, shared]);
      await collection(tokens.tutor, [tutorsA, allA, shared]);
      await collection(tokens.otherTutor, [tutorsB, shared]);
      for (const [token, visible, hidden] of [
        [tokens.one, studentsA, tutorsA], [tokens.two, studentsB, studentsA],
        [tokens.tutor, tutorsA, tutorsB], [tokens.otherTutor, tutorsB, tutorsA],
      ] as const) {
        const response = await get(`/${visible.documentId}`, token);
        assert.equal(response.status, 200);
        assert.equal((await response.json() as Envelope).data.documentId, visible.documentId);
        await refused(() => get(`/${hidden.documentId}`, token), [403]);
      }
      const response = await get(`/${studentsA.documentId}`);
      const result = (await response.json() as Envelope).data;
      assert.deepEqual(result.image, { documentId: file.documentId, name: "Notice image", mime: "image/png", size: 1,
        downloadUrl: `/api/v1/lms/files/${file.documentId}` });
      for (const hidden of [future, expired, orphan]) await refused(() => get(`/${hidden.documentId}`), [403]);
      // Class and module constructors must not embed unseen announcement records or image links.
      const nested = await runtime.request(`/api/v1/lms/classes/${classA.documentId}`, { headers: { authorization: `Bearer ${tokens.one}` } });
      assert.equal(nested.status, 200);
      const nestedText = await nested.text();
      assert.equal(nestedText.includes(String(tutorsA.title)), false);
      assert.equal(nestedText.includes(tutorFile.documentId), false);
      assert.equal(providerCalls, 0);
    });

    await t.test("filters narrow authorized classes before counts, including shared announcements", async () => {
      await collection(tokens.one, [studentsA, allA, shared], `?classId=${classA.documentId}`);
      await collection(tokens.one, [], `?classId=${classB.documentId}`);
      await refused(() => get(`/${shared.documentId}?classId=${classB.documentId}`), [403]);
      const ordered = [studentsA, allA, shared].map(row => row.documentId).sort();
      for (let page = 1; page <= 4; page++) {
        const response = await get(`?page=${page}&pageSize=1`);
        assert.equal(response.status, 200);
        const result = await response.json() as Collection;
        assert.deepEqual(result.data.map(row => row.documentId), ordered.slice(page - 1, page));
        assert.deepEqual(result.meta.pagination, { page, pageSize: 1, pageCount: 3, total: 3 });
      }
      const response = await get("?page=9007199254740991&pageSize=100");
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json() as Collection).data, []);
    });

    await t.test("dual branches keep each audience tied to its own class and reflect revocation", async () => {
      const dual = await query(USER).findOne({ where: { email: "lms.tutor.analyst@idambox.com" } }) as Row;
      await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { students: { connect: [dual.documentId] } } }));
      try {
        await collection(tokens.otherTutor, [studentsA, allA, shared, tutorsB]);
        await collection(tokens.otherTutor, [studentsA, allA, shared], `?classId=${classA.documentId}`);
        await collection(tokens.otherTutor, [tutorsB, shared], `?classId=${classB.documentId}`);
        await refused(() => get(`/${tutorsA.documentId}`, tokens.otherTutor), [403]);
        await refused(() => get(`/${studentsB.documentId}`, tokens.otherTutor), [403]);
      } finally {
        await seedMemberships(strapi, () => strapi.documents(CLASS).update({ documentId: classA.documentId, data: { students: { disconnect: [dual.documentId] } } }));
      }
      await collection(tokens.otherTutor, [tutorsB, shared]);
      await refused(() => get(`/${studentsA.documentId}`, tokens.otherTutor), [403]);
    });

    await t.test("unapproved input and admission failures have no domain side effects", async () => {
      for (const suffix of ["?populate=image", "?filters[classes]=x", "?sort=title", "?pageSize=101", "?page=0",
        "?page=1&page=2", "?classId=123", "?startDate=2026-11-06", "?page=9007199254740992", "/123", "/zzzzzzzzzzzzzzzzzzzzzzzz"]) {
        await refused(() => get(suffix), suffix.startsWith("/") ? [403] : [400]);
      }
      await refused(() => runtime.request("/api/v1/lms/announcements"), [401, 403]);
      await refused(() => get("", "invalid"), [401, 403]);
      const subject = await runtime.subjectFor("lms.student.one@idambox.com");
      const wrongClient = await runtime.token(subject, "csrm");
      await refused(() => get("", wrongClient), [403]);
      const expiredToken = await runtime.token(subject, "lms", { exp: 1 });
      await refused(() => get("", expiredToken), [401, 403]);
      const generic = await runtime.request("/api/lms-announcements", { headers: { authorization: `Bearer ${tokens.one}` } });
      assert.equal(generic.status, 404);
    });
  } finally {
    await runtime.close();
  }
});

test("material and deep parent projections keep storage, answers and unreleased marks private", () => {
  const documentId = "a".repeat(24), fileId = "b".repeat(24), callerDocumentId = "c".repeat(24);
  const material = { documentId, title: "PDF", description: "Notes", module: { documentId },
    pdf: { documentId: fileId, name: "Notes.pdf", mime: "application/pdf", size: 1,
      url: "private-url", hash: "private-key", provider_metadata: { key: "private-provider" } } };
  const decision = { callerDocumentId, branches: ["student"] as const };
  const safe = { documentId, title: "PDF", description: "Notes", pdf: { documentId: fileId, name: "Notes.pdf",
    mime: "application/pdf", size: 1, downloadUrl: `/api/v1/lms/files/${fileId}` } };
  assert.deepEqual(projectForCaller("material", material, decision), safe);
  const nested = projectForCaller("class", { documentId, modules: [{ documentId, materials: [material],
    onlineTests: [{ documentId, questions: [{ documentId, body: "Question", explanation: "hidden-explanation",
      options: [{ text: "Option", isCorrect: true }] }] }],
    writingHomeworks: [{ documentId, submissions: [{ documentId, student: { documentId: callerDocumentId },
      submissionText: "Draft", published: false, finalScore: 99, tutorFeedback: "hidden-feedback" },
      { documentId: fileId, student: { documentId: fileId }, submissionText: "hidden-other-submission" }] }],
  }] }, decision);
  const text = JSON.stringify(nested);
  for (const secret of ["private-", "hidden-", "isCorrect", "finalScore", "tutorFeedback"]) assert.equal(text.includes(secret), false, secret);
  assert.deepEqual(((nested.modules as Row[])[0].materials as Row[])[0], safe);
});

test("material HTTP: complete parent chains, filtered counts, safe files and refusal isolation", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_materials");
  try {
    const { strapi } = runtime;
    const MATERIAL = "api::lms-material.lms-material", MODULE = "api::lms-module.lms-module";
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const tokens = {
      one: await runtime.token(await runtime.subjectFor("lms.student.one@idambox.com"), "lms"),
      two: await runtime.token(await runtime.subjectFor("lms.student.two@idambox.com"), "lms"),
      tutor: await runtime.token(await runtime.subjectFor("lms.tutor@idambox.com"), "lms"),
      otherTutor: await runtime.token(await runtime.subjectFor("lms.tutor.analyst@idambox.com"), "lms"),
    };
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    assert.ok(classA && classB);
    const moduleA = await strapi.documents(MODULE).create({ data: { title: "A module", moduleType: "LESSON", orderIndex: 1, lmsClass: classA.documentId } }) as Row;
    const moduleB = await strapi.documents(MODULE).create({ data: { title: "B module", moduleType: "LESSON", orderIndex: 1, lmsClass: classB.documentId } }) as Row;
    const docs = strapi.documents(MATERIAL);
    for (const row of await query(MATERIAL).findMany() as Row[]) await docs.delete({ documentId: row.documentId });
    const file = await query("plugin::upload.file").create({ data: {
      name: "Notes.pdf", hash: "private-material-key", ext: ".pdf", mime: "application/pdf", size: 1,
      url: "/private-material-url", provider: "local", provider_metadata: { key: "private-provider-key" }, folderPath: "/",
    } }) as { id: number; documentId: string };
    const create = (title: string, module: string) => docs.create({ data: { title, description: "Notes", module, pdf: file.id } }) as Promise<Row>;
    const first = await create("A notes", moduleA.documentId);
    const second = await create("A extra notes", moduleA.documentId);
    const foreign = await create("B private notes", moduleB.documentId);
    const orphan = await create("Orphan private notes", moduleA.documentId);
    // Bypass write invariants only to represent corrupt persisted parent links.
    await query(MATERIAL).update({ where: { documentId: orphan.documentId }, data: { module: null } });
    const brokenModule = await strapi.documents(MODULE).create({ data: { title: "Broken parent", moduleType: "LESSON", orderIndex: 100, lmsClass: classA.documentId } }) as Row;
    const broken = await create("Broken private notes", brokenModule.documentId);
    await query(MODULE).update({ where: { documentId: brokenModule.documentId }, data: { lmsClass: null } });
    let providerCalls = 0;
    const provider = strapi.plugin("upload").provider as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const method of ["upload", "uploadStream", "delete", "getSignedUrl"]) {
      if (typeof provider[method] === "function") t.mock.method(provider, method, async () => {
        providerCalls++;
        throw new Error("Unexpected material provider call");
      });
    }
    const get = (suffix = "", token = tokens.one) => runtime.request(`/api/v1/lms/materials${suffix}`,
      { headers: { authorization: `Bearer ${token}` } });
    const snapshot = async () => {
      const result: Record<string, unknown> = {};
      for (const uid of Object.keys(strapi.contentTypes).filter(uid => uid.startsWith("api::lms-")
        || uid.includes("job") || uid === USER || uid === "plugin::upload.file")) {
        result[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return result;
    };
    const refused = async (request: () => Promise<Response>, statuses: number[]) => {
      const before = await snapshot();
      const response = await request(), text = await response.text();
      assert.ok(statuses.includes(response.status), `${response.status}: ${text}`);
      // The router answers an unmounted method with a plain-text 405 before any LMS code runs.
      if (response.status !== 405) {
        const result = JSON.parse(text) as { data?: unknown; error?: unknown };
        assert.ok(result.error);
        assert.equal(result.data ?? null, null);
      }
      for (const secret of ["private notes", "private-material", "private-provider", file.documentId]) assert.equal(text.includes(secret), false);
      assert.deepEqual(await snapshot(), before, "refusal leaves domain records, audit, jobs and file relations unchanged");
      assert.equal(providerCalls, 0);
    };
    const collection = async (token: string, expected: Row[], suffix = "") => {
      const response = await get(suffix, token);
      assert.equal(response.status, 200);
      const result = await response.json() as Collection;
      assert.deepEqual(result.data.map(row => row.documentId), expected.map(row => row.documentId).sort());
      assert.equal(result.meta.pagination.total, expected.length);
      for (const secret of ["private-material", "private-provider", "provider_metadata", '"module"']) assert.equal(JSON.stringify(result).includes(secret), false);
      return result;
    };
    await t.test("two Students and linked/unlinked Tutors see only their complete class chains", async () => {
      await collection(tokens.one, [first, second]);
      await collection(tokens.two, [foreign]);
      await collection(tokens.tutor, [first, second]);
      await collection(tokens.otherTutor, [foreign]);
      for (const [token, visible, hidden] of [[tokens.one, first, foreign], [tokens.two, foreign, first],
        [tokens.tutor, first, foreign], [tokens.otherTutor, foreign, first]] as const) {
        const response = await get(`/${visible.documentId}`, token);
        assert.equal(response.status, 200);
        const data = (await response.json() as Envelope).data;
        assert.deepEqual(data, { documentId: visible.documentId, title: visible.title, description: "Notes",
          pdf: { documentId: file.documentId, name: "Notes.pdf", mime: "application/pdf", size: 1,
            downloadUrl: `/api/v1/lms/files/${file.documentId}` } });
        await refused(() => get(`/${hidden.documentId}`, token), [403]);
      }
      for (const row of [orphan, broken]) await refused(() => get(`/${row.documentId}`), [403]);
      await collection(tokens.one, [], `?classId=${classB.documentId}`);
      await collection(tokens.one, [first, second], `?classId=${classA.documentId}`);
      const ordered = [first, second].map(row => row.documentId).sort();
      for (let page = 1; page <= 3; page++) {
        const response = await get(`?page=${page}&pageSize=1`);
        assert.equal(response.status, 200);
        const result = await response.json() as Collection;
        assert.deepEqual(result.data.map(row => row.documentId), ordered.slice(page - 1, page));
        assert.deepEqual(result.meta.pagination, { page, pageSize: 1, pageCount: 2, total: 2 });
      }
      const response = await get("?page=9007199254740991&pageSize=100");
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json() as Collection).data, []);
      for (const path of [`classes/${classA.documentId}`, `modules/${moduleA.documentId}`]) {
        const nested = await runtime.request(`/api/v1/lms/${path}`, { headers: { authorization: `Bearer ${tokens.one}` } });
        assert.equal(nested.status, 200);
        const text = await nested.text();
        assert.ok(text.includes(first.documentId));
        for (const secret of [foreign.documentId, orphan.documentId, broken.documentId, "private-material", "provider_metadata"]) assert.equal(text.includes(secret), false);
      }
      // Move a formerly accessible record to another class; the same token loses both detail and count access.
      await docs.update({ documentId: first.documentId, data: { module: moduleB.documentId } });
      await refused(() => get(`/${first.documentId}`), [403]);
      await collection(tokens.one, [second]);
      await collection(tokens.two, [first, foreign]);
      assert.equal(providerCalls, 0);
    });
    await t.test("forged input, wrong admission and authoring routes cannot expose metadata or mutate records", async () => {
      for (const suffix of ["?populate=pdf", "?filters[module]=x", "?sort=title", "?moduleId=abc", "?page=0", "?pageSize=101",
        "?page=1&page=2", "?classId=123", `/${second.documentId}?classId=${classB.documentId}`, "/123", "/zzzzzzzzzzzzzzzzzzzzzzzz"]) {
        await refused(() => get(suffix), suffix === "/123" || suffix === "/zzzzzzzzzzzzzzzzzzzzzzzz" ? [403] : [400]);
      }
      await refused(() => runtime.request("/api/v1/lms/materials"), [401, 403]);
      await refused(() => get("", "invalid"), [401, 403]);
      const subject = await runtime.subjectFor("lms.student.one@idambox.com");
      const wrongClient = await runtime.token(subject, "csrm");
      await refused(() => get("", wrongClient), [403]);
      const expiredToken = await runtime.token(subject, "lms", { exp: 1 });
      await refused(() => get("", expiredToken), [401, 403]);
      for (const [method, path] of [["POST", "/api/v1/lms/materials"], ["PUT", `/api/v1/lms/materials/${second.documentId}`],
        ["DELETE", `/api/v1/lms/materials/${second.documentId}`], ["GET", "/api/lms-materials"]]) {
        await refused(() => runtime.request(path, { method, headers: { authorization: `Bearer ${tokens.one}` } }), [404, 405]);
      }
    });
  } finally { await runtime.close(); }
});
