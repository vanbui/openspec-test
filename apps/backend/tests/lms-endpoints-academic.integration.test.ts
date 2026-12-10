import { seedMemberships } from "./helpers/lms-membership-fixture";
import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { projectForCaller } from "../src/lms/scope/projection";
import { decideLmsScope } from "../src/lms/scope/predicates";
import { lmsOperationDescriptor } from "../src/lms/scope/operations";
import type { LmsScopeReader } from "../src/lms/scope/membership";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";
type Row = { documentId: string; [key: string]: unknown };
type Envelope = { data: Row; error?: unknown };
type Collection = { data: Row[]; meta: { pagination: { total: number; page: number; pageSize: number; pageCount: number } } };

test("academic projection: deep class and module branches preserve marks, answers and private links", () => {
  const callerDocumentId = "a".repeat(24), foreign = "b".repeat(24), fileId = "c".repeat(24);
  const file = { documentId: fileId, name: "Prompt", mime: "image/png", size: 1,
    url: "private-storage-secret", provider_metadata: { key: "provider-secret" } };
  const submission = { documentId: "d".repeat(24), student: { documentId: callerDocumentId },
    submissionText: "Own draft", submissionStatus: "SUBMITTED", published: false, releasedAt: null,
    finalScore: 99, tutorFeedback: "unreleased-mark-secret", aiDraftFeedback: "draft-feedback-secret" };
  const question = { documentId: "e".repeat(24), body: "Question", explanation: "answer-secret",
    difficulty: "HARD", knowledgePoints: [{ title: "hint-secret" }],
    options: [{ text: "Choice", isCorrect: true, image: file }] };
  const graph = { documentId: "f".repeat(24), className: "Class", students: [{ documentId: foreign, displayName: "Other", email: "contact-secret" }],
    modules: [{ documentId: "g".repeat(24), title: "Module", materials: [{ title: "Material", pdf: file }],
      classRecordings: [{ title: "Recording", videoFile: file, providerVideoId: "video-secret", embedUrl: "embed-secret" }],
      writingHomeworks: [{ title: "Homework", promptImage: file, submissions: [submission,
        { ...submission, documentId: "h".repeat(24), student: { documentId: foreign }, submissionText: "foreign-work-secret" }] }],
      onlineTests: [{ title: "Test", testType: "MODULE", questions: [question] }] }] };
  const student = { callerDocumentId, branches: ["student"] as const };
  const projected = projectForCaller("class", graph, student);
  const text = JSON.stringify(projected);
  for (const secret of ["private-storage-secret", "provider-secret", "video-secret", "embed-secret", "contact-secret",
    "foreign-work-secret", "unreleased-mark-secret", "draft-feedback-secret", "answer-secret", "hint-secret", "isCorrect"]) {
    assert.equal(text.includes(secret), false, secret);
  }
  assert.ok(text.includes(`/api/v1/lms/files/${fileId}`));
  assert.equal("students" in projected, false);
  const module = (projected.modules as Row[])[0];
  assert.deepEqual(projectForCaller("module", graph.modules[0], student), module);
  const tutor = { callerDocumentId, branches: ["student", "tutor"] as const };
  const tutorClass = projectForCaller("class", graph, tutor);
  assert.deepEqual(tutorClass.students, [{ documentId: foreign, displayName: "Other" }]);
  const homeworks = ((tutorClass.modules as Row[])[0].writingHomeworks as Row[]);
  const submissions = homeworks[0].submissions as Row[];
  assert.equal("finalScore" in submissions[0], false, "Tutor owner retains Student submission view");
  assert.equal(submissions[1].finalScore, 99);
  assert.equal(submissions[1].tutorFeedback, "unreleased-mark-secret");
  const released = projectForCaller("writing-submission", { ...submission, published: true, releasedAt: "2026-11-01T00:00:00Z" }, tutor);
  assert.equal(released.finalScore, 99);
  assert.equal("aiDraftFeedback" in released, false);

  const ownAttempt = { documentId: "i".repeat(24), student: { documentId: callerDocumentId },
    attemptStatus: "IN_PROGRESS", score: 99, answers: [{ documentId: "j".repeat(24),
      selectedOptionIndices: [0], isCorrect: true, pointsAwarded: 99, correctOptionIndices: [0],
      question, knowledgePoints: [{ title: "hint-secret" }] }] };
  const inProgress = projectForCaller("online-test-attempt", ownAttempt, tutor);
  assert.equal("score" in inProgress, false);
  const answer = (inProgress.answers as Row[])[0];
  assert.equal("pointsAwarded" in answer, false);
  assert.equal("correctOptionIndices" in answer, false);
  assert.deepEqual(answer.question, { documentId: question.documentId });
  const submitted = projectForCaller("online-test-attempt", { ...ownAttempt, attemptStatus: "SUBMITTED" }, tutor);
  assert.equal(submitted.score, 99);
  assert.equal((submitted.answers as Row[])[0].pointsAwarded, 99);
  assert.equal("knowledgePoints" in (submitted.answers as Row[])[0], false);
});

test("academic scope: module rules deny missing, malformed, foreign and inconsistent parent links", async () => {
  const moduleId = "a".repeat(24), classId = "b".repeat(24), foreign = "c".repeat(24);
  const descriptor = lmsOperationDescriptor("GET:/api/v1/lms/modules/{moduleId}")!;
  let row: { id: number; documentId: string; lmsClass?: unknown } | null = null;
  const reader: LmsScopeReader = { find: async (uid, id) => {
    assert.equal(uid, MODULE);
    assert.equal(id, moduleId);
    return row;
  }, findFirst: async () => { throw new Error("Unexpected scope query"); } };
  const input = { membership: { userDocumentId: "d".repeat(24), studentClassIds: new Set([classId]),
    tutorClassIds: new Set([foreign]), entranceTestIds: new Set<string>() },
    params: { moduleId }, body: null, now: new Date(), reader };
  for (const invalid of [null, { id: 1, documentId: moduleId },
    { id: 1, documentId: foreign, lmsClass: { documentId: classId } },
    { id: 1, documentId: moduleId, lmsClass: { documentId: "123" } },
    { id: 1, documentId: moduleId, lmsClass: { documentId: foreign } }]) {
    row = invalid;
    assert.equal(await decideLmsScope(descriptor, ["student"], input), null);
  }
  row = { id: 1, documentId: moduleId, lmsClass: { documentId: classId } };
  assert.deepEqual((await decideLmsScope(descriptor, ["student", "tutor"], input))?.branches, ["student"]);
  row = { id: 1, documentId: moduleId, lmsClass: { documentId: foreign } };
  assert.deepEqual((await decideLmsScope(descriptor, ["student", "tutor"], input))?.branches, ["tutor"]);
  row = { id: 1, documentId: moduleId, lmsClass: { documentId: "123" } };
  assert.equal(await decideLmsScope(descriptor, ["student"], {
    ...input, membership: { ...input.membership, studentClassIds: new Set(["123"]) },
  }), null, "a malformed persisted parent cannot become authority through membership");
  assert.equal(await decideLmsScope(descriptor, ["student", "tutor"], { ...input, params: { moduleId: "123" } }), null);
});

// The first request is the member-class tracer; every request crosses real bearer, grant and record policies.
test("academic HTTP: member class, own profile, scoped classes and modules", { timeout: 600_000 }, async (t) => {
  const runtime = await bootLmsEndpointRuntime("lms_academic");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const docs = <T extends UID.ContentType>(uid: T) => strapi.documents(uid);
    const person = async (email: string) => {
      const row = await query(USER).findOne({ where: { email } }) as Row | null;
      assert.ok(row, email);
      return row;
    };
    const one = await person("lms.student.one@idambox.com");
    const two = await person("lms.student.two@idambox.com");
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;
    assert.ok(classA && classB);
    const subject = await runtime.subjectFor("lms.student.one@idambox.com");
    const token = await runtime.token(subject, "lms");
    const dualSubject = await runtime.subjectFor("lms.tutor.analyst@idambox.com");
    const dualToken = await runtime.token(dualSubject, "lms");
    const headers = (bearer: string) => ({ authorization: `Bearer ${bearer}` });
    const get = (path: string, bearer = token) => runtime.request(`/api/v1/lms${path}`, { headers: headers(bearer) });
    const put = (data: unknown, bearer = token) => runtime.request("/api/v1/lms/me/profile", {
      method: "PUT", headers: { ...headers(bearer), "content-type": "application/json" }, body: JSON.stringify({ data }),
    });
    const snapshot = async () => {
      const result: Record<string, unknown> = {};
      for (const uid of [USER, CLASS, MODULE, PROFILE, "api::lms-event-log.lms-event-log", "api::lms-enrolment.lms-enrolment"]) {
        result[uid] = await query(uid).findMany({ populate: true, orderBy: { documentId: "asc" } });
      }
      return result;
    };
    const refused = async (request: () => Promise<Response>, statuses: number[], hidden: string[] = []) => {
      const before = await snapshot();
      const response = await request();
      const text = await response.text();
      assert.ok(statuses.includes(response.status), `${response.status}: ${text}`);
      const envelope = JSON.parse(text) as { data?: unknown; error?: unknown };
      assert.ok(envelope.error);
      assert.equal(envelope.data ?? null, null);
      for (const value of hidden) assert.equal(text.includes(value), false, value);
      assert.deepEqual(await snapshot(), before, "refusal must not change records or audit events");
    };

    await t.test("member class crosses admission and returns only projected fields", async () => {
      await docs(CLASS).update({ documentId: classA.documentId, data: { zoomLink: "https://class.example.test/private-a" } });
      const response = await get(`/classes/${classA.documentId}`);
      assert.equal(response.status, 200);
      const { data } = await response.json() as Envelope;
      assert.equal(data.documentId, classA.documentId);
      assert.equal(data.className, classA.className);
      assert.equal(data.zoomLink, "https://class.example.test/private-a");
      assert.equal("id" in data, false);
      assert.equal("students" in data, false);
      assert.equal("tutors" in data, false);
      assert.ok(data.subjectLevel);
      assert.ok(data.academicPeriod);
      await refused(() => get(`/classes/${classB.documentId}`), [403], [String(classB.className)]);
      await refused(() => get("/classes/zzzzzzzzzzzzzzzzzzzzzzzz"), [403]);
      await refused(() => get("/classes/123"), [403]);
    });

    const ownProfile = await docs(PROFILE).create({ data: {
      idamboxUser: one.documentId, contactPhone: "own-phone", points: 7, enrolmentSource: "MANUAL",
    } }) as Row;
    const foreignProfile = await docs(PROFILE).create({ data: {
      idamboxUser: two.documentId, contactPhone: "foreign-phone-secret", points: 12,
    } }) as Row;
    await t.test("profile reads and updates derive owner and preserve protected fields", async () => {
      const response = await get("/me/profile");
      assert.equal(response.status, 200);
      const { data } = await response.json() as Envelope;
      assert.equal(data.documentId, ownProfile.documentId);
      assert.equal(data.contactPhone, "own-phone");
      assert.equal(data.points, 7);
      assert.equal("idamboxUser" in data, false);
      const updated = await put({ contactPhone: "updated-phone", guardianName: "Guardian", gender: "NON_BINARY", dateOfBirth: "2014-03-01", daySchoolLevel: "Y6" });
      assert.equal(updated.status, 200);
      const saved = (await updated.json() as Envelope).data;
      assert.equal(saved.contactPhone, "updated-phone");
      assert.equal(saved.points, 7);
      assert.equal(saved.enrolmentSource, "MANUAL");
      assert.equal((await query(PROFILE).findOne({ where: { documentId: foreignProfile.documentId } })).contactPhone, "foreign-phone-secret");
      for (const field of ["points", "campus", "idamboxUser", "enrolmentSource", "email", "externalSubject", "documentId"]) {
        await refused(() => put({ contactPhone: "must-not-save", [field]: foreignProfile.documentId }), [400], ["foreign-phone-secret"]);
      }
      await refused(() => put({ dateOfBirth: "2025-02-30" }), [400]);
      await refused(() => put({ contactPhone: "x".repeat(121) }), [400]);
    });

    const moduleA = await docs(MODULE).create({ data: { title: "Member module", moduleType: "LESSON", orderIndex: 1, lmsClass: classA.documentId } }) as Row;
    const moduleB = await docs(MODULE).create({ data: { title: "Foreign module secret", moduleType: "LESSON", orderIndex: 1, lmsClass: classB.documentId } }) as Row;
    const onlineTest = await docs("api::lms-online-test.lms-online-test").create({ data: {
      title: "Academic test summary", testType: "MODULE", deliveryMode: "ONLINE", module: moduleA.documentId,
    } }) as Row;
    await docs("api::lms-online-test-question.lms-online-test-question").create({ data: {
      body: "Question body", explanation: "private-answer-explanation", answerMode: "SINGLE", onlineTest: onlineTest.documentId,
      options: [{ text: "Correct", isCorrect: true }, { text: "Incorrect", isCorrect: false }],
    } });
    await t.test("class and module collections constrain records before count and pagination", async () => {
      const response = await get("/classes?page=1&pageSize=1");
      assert.equal(response.status, 200);
      const result = await response.json() as Collection;
      assert.deepEqual(result.data.map(row => row.documentId), [classA.documentId]);
      assert.deepEqual(result.meta.pagination, { page: 1, pageSize: 1, pageCount: 1, total: 1 });
      const modulesResponse = await get(`/modules?classId=${classA.documentId}`);
      assert.equal(modulesResponse.status, 200);
      const modules = await modulesResponse.json() as Collection;
      assert.deepEqual(modules.data.map(row => row.documentId), [moduleA.documentId]);
      assert.equal(modules.meta.pagination.total, 1);
      const detail = await get(`/modules/${moduleA.documentId}`);
      assert.equal(detail.status, 200);
      const module = (await detail.json() as Envelope).data;
      assert.equal(module.title, "Member module");
      assert.equal("lmsClass" in module, false);
      assert.equal("id" in module, false);
      const summaries = module.onlineTests as Row[];
      assert.deepEqual(summaries.map(row => row.documentId), [onlineTest.documentId]);
      assert.equal("questions" in summaries[0], false);
      assert.equal(JSON.stringify(module).includes("private-answer-explanation"), false);
      const classDetail = await get(`/classes/${classA.documentId}`);
      assert.equal(classDetail.status, 200);
      const nested = (await classDetail.json() as Envelope).data.modules as Row[];
      assert.deepEqual(nested.map(row => row.documentId), [moduleA.documentId]);
      assert.equal(JSON.stringify(nested).includes("Foreign module secret"), false);
      await refused(() => get(`/modules/${moduleB.documentId}`), [403], ["Foreign module secret"]);
      const foreignList = await get(`/modules?classId=${classB.documentId}`);
      assert.equal(foreignList.status, 200);
      assert.deepEqual((await foreignList.json() as Collection).data, []);
      for (const path of ["/classes?populate=students", "/classes?filters[className]=x", "/modules?sort=title", "/classes?pageSize=101", "/classes?page=0", "/classes?page=1&page=2", "/me/profile?owner=foreign"]) {
        await refused(() => get(path), [400]);
      }
    });

    await t.test("paging boundaries and foreign filters never disclose counts", async () => {
      for (const path of ["/classes?page=9007199254740991&pageSize=100", "/modules?page=9007199254740991&pageSize=100"]) {
        const response = await get(path);
        assert.equal(response.status, 200);
        const result = await response.json() as Collection;
        assert.deepEqual(result.data, []);
        assert.deepEqual(result.meta.pagination, { page: Number.MAX_SAFE_INTEGER, pageSize: 100, pageCount: 1, total: 1 });
      }
      const response = await get(`/modules?classId=${classB.documentId}&pageSize=100`);
      assert.equal(response.status, 200);
      const result = await response.json() as Collection;
      assert.deepEqual(result.data, []);
      assert.deepEqual(result.meta.pagination, { page: 1, pageSize: 100, pageCount: 0, total: 0 });
      for (const path of ["/modules?filters[lmsClass][documentId]=x", "/classes?populate[students]=*",
        "/modules?page=9007199254740992", "/classes?pageSize=0", "/classes?page=1.5"]) {
        await refused(() => get(path), [400]);
      }
    });

    await t.test("dual branches union classes and modules but project each class independently", async () => {
      const dual = await person("lms.tutor.analyst@idambox.com");
      await seedMemberships(strapi, () => docs(CLASS).update({ documentId: classA.documentId, data: { students: { connect: [dual.documentId] } } }));
      try {
        const response = await get("/classes?pageSize=100", dualToken);
        assert.equal(response.status, 200);
        const result = await response.json() as Collection;
        assert.equal(result.meta.pagination.total, 2);
        assert.deepEqual(new Set(result.data.map(row => row.documentId)), new Set([classA.documentId, classB.documentId]));
        assert.equal("students" in result.data.find(row => row.documentId === classA.documentId)!, false);
        const tutored = result.data.find(row => row.documentId === classB.documentId)!;
        assert.deepEqual((tutored.students as Row[]).map(row => row.documentId), [two.documentId]);
        assert.equal(JSON.stringify(tutored).includes("foreign-phone-secret"), false);
        const modulesResponse = await get("/modules?pageSize=100", dualToken);
        assert.equal(modulesResponse.status, 200);
        const modules = await modulesResponse.json() as Collection;
        assert.equal(modules.meta.pagination.total, 2);
        assert.deepEqual(new Set(modules.data.map(row => row.documentId)), new Set([moduleA.documentId, moduleB.documentId]));
        const detail = await get(`/classes/${classA.documentId}`, dualToken);
        assert.equal(detail.status, 200);
        assert.equal("students" in (await detail.json() as Envelope).data, false);
      } finally {
        await seedMemberships(strapi, () => docs(CLASS).update({ documentId: classA.documentId, data: { students: { disconnect: [dual.documentId] } } }));
      }
      const after = await get("/classes", dualToken);
      assert.equal(after.status, 200);
      const remaining = await after.json() as Collection;
      assert.equal(remaining.meta.pagination.total, 1);
      assert.deepEqual(remaining.data.map(row => row.documentId), [classB.documentId]);
      await refused(() => get(`/modules/${moduleA.documentId}`, dualToken), [403], ["Member module"]);
    });

    await t.test("membership revocation applies to the next request with the same bearer", async () => {
      await seedMemberships(strapi, () => docs(CLASS).update({ documentId: classA.documentId, data: { students: { disconnect: [one.documentId] } } }));
      try {
        for (const path of ["/classes", "/modules"]) {
          const response = await get(path);
          assert.equal(response.status, 200);
          const result = await response.json() as Collection;
          assert.deepEqual(result.data, []);
          assert.equal(result.meta.pagination.total, 0);
          assert.equal(result.meta.pagination.pageCount, 0);
        }
        await refused(() => get(`/classes/${classA.documentId}`), [403], [String(classA.className)]);
        await refused(() => get(`/modules/${moduleA.documentId}`), [403], ["Member module"]);
      } finally {
        await seedMemberships(strapi, () => docs(CLASS).update({ documentId: classA.documentId, data: { students: { connect: [one.documentId] } } }));
      }
    });

    await t.test("profile update rechecks ownership inside its transaction before writing", async (t) => {
      const repository = query(PROFILE);
      const findOne = repository.findOne.bind(repository);
      let rechecked = false;
      t.mock.method(repository, "findOne", async (params: Parameters<typeof repository.findOne>[0]) => {
        if (strapi.db.inTransaction() && params?.where?.idamboxUser) {
          rechecked = true;
          // Model a profile no longer owned by this caller at the transactional read.
          return null;
        }
        return findOne(params);
      });
      await refused(() => put({ contactPhone: "must-not-save-after-ownership-change" }), [404]);
      assert.equal(rechecked, true);
    });

    await t.test("missing profile stays absent and birthright alone gives no classes", async () => {
      await refused(() => get("/me/profile", dualToken), [404], ["foreign-phone-secret"]);
      await refused(() => put({ contactPhone: "must-not-enrol" }, dualToken), [404]);
      const outsider = await docs(USER).create({ data: {
        email: "academic.outsider@example.test", username: "academic.outsider", displayName: "No enrolment",
        externalSubject: "academic-outsider", accountStatus: "active", protected: false, grantsGeneration: 0,
      } }) as Row;
      const outsiderToken = await runtime.token("academic-outsider", "lms");
      for (const path of ["/classes", "/modules"]) {
        const response = await get(path, outsiderToken);
        assert.equal(response.status, 200);
        const result = await response.json() as Collection;
        assert.deepEqual(result.data, []);
        assert.equal(result.meta.pagination.total, 0);
      }
      await refused(() => get(`/classes/${classA.documentId}`, outsiderToken), [403]);
      await docs(USER).update({ documentId: outsider.documentId, data: { accountStatus: "inactive" } });
      await refused(() => get("/classes", outsiderToken), [401, 403]);
    });

    await t.test("dual application person remains bound to the client application", async () => {
      const response = await get(`/classes/${classB.documentId}`, dualToken);
      assert.equal(response.status, 200);
      assert.equal((await response.json() as Envelope).data.documentId, classB.documentId);
      const wrongClient = await runtime.token(dualSubject, "csrm");
      await refused(() => get(`/classes/${classB.documentId}`, wrongClient), [403]);
    });

    await t.test("missing and invalid bearer credentials cannot reach academic records", async () => {
      await refused(() => runtime.request(`/api/v1/lms/classes/${classA.documentId}`), [401, 403]);
      await refused(() => get(`/classes/${classA.documentId}`, "invalid"), [401, 403]);
      const expired = await runtime.token(subject, "lms", { exp: 1 });
      await refused(() => get(`/classes/${classA.documentId}`, expired), [401, 403]);
      const csrmToken = await runtime.token(subject, "csrm");
      await refused(() => get("/classes", csrmToken), [403]);
      const generic = await runtime.request("/api/lms-classes", { headers: headers(token) });
      assert.equal(generic.status, 404);
    });
  } finally {
    await runtime.close();
  }
});
