import { lifecycleFixture } from "./helpers/lms-admin-lifecycle-fixture";
import assert from "node:assert/strict";
import path from "node:path";

import { bothEngines, bootLmsDomainRuntime } from "./helpers/lms-domain-runtime";

// Compiled to .tmp/tests-dist/tests; served modules are the copies the backend loaded.
const backendDir = path.resolve(__dirname, "..", "..", "..");
type Row = { id: number; documentId: string; [attribute: string]: unknown };
type Policy = (context: Record<string, unknown>, config: Record<string, unknown>, host: { strapi: unknown }) => Promise<unknown> | unknown;
type Strapi = Awaited<ReturnType<typeof bootLmsDomainRuntime>>["strapi"];

const CLASS_READ = "GET:/api/v1/lms/classes/{classId}";
const PEOPLE = {
  studentOne: "lms.student.one@idambox.com", studentTwo: "lms.student.two@idambox.com",
  tutor: "lms.tutor@idambox.com", tutorAnalyst: "lms.tutor.analyst@idambox.com",
} as const;

export async function scopeHarness(strapi: Strapi) {
  const policies = (strapi as unknown as { get: (name: string) => { get: (uid: string) => Policy | undefined } }).get("policies");
  const gate = policies.get("global::idambox-function-api");
  const scope = policies.get("global::lms-record-scope");
  assert.equal(typeof gate, "function");
  assert.equal(typeof scope, "function", "LMS_RECORD_SCOPE_NOT_REGISTERED");
  const person = async (email: string) => await strapi.db.query("api::idambox-user.idambox-user" as never).findOne({ where: { email } }) as Row;
  const className = async (name: string) => await strapi.db.query("api::lms-class.lms-class" as never).findOne({ where: { className: name } }) as Row;
  /** Run the real grant gate (unless skipped), then the scope policy, as a future route lists them. */
  const call = async (who: Row | null, operation: string, params: Record<string, unknown>, options: { client?: string | null; skipGate?: boolean; body?: Record<string, unknown> } = {}) => {
    const messages: string[] = [];
    const state: Record<string, unknown> = who ? { idamboxUser: { documentId: who.documentId } } : {};
    const client = options.client === undefined ? "lms" : options.client;
    if (client !== null) state.idamboxClient = { clientId: null, application: client };
    const context = { state, params, query: {}, request: { body: options.body === undefined ? undefined : { data: options.body } }, forbidden: (message: string) => { messages.push(message); return false; } };
    if (!options.skipGate) {
      const admitted = await gate!(context, { application: "lms", operation }, { strapi });
      if (admitted !== true) return { allowed: false, stage: "gate", messages, state };
    }
    const allowed = (await scope!(context, { operation }, { strapi })) === true;
    return { allowed, stage: "scope", messages, state };
  };
  return { call, person, className };
}

bothEngines("lms-record-scope with the D-27 people", async (dialect, t) => {
  const booted = await bootLmsDomainRuntime("record_scope", { dialect, environment: {
    IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_LMS: "true", IDAMBOX_APP_LMS_ENABLED: "true", NODE_ENV: "test" } });
  try {
    const strapi = booted.strapi;
    const { call, person, className } = await scopeHarness(strapi);
    const [classA, classB] = [await className("LMS Development Class A"), await className("LMS Development Class B")];
    const [studentOne, tutor, tutorAnalyst] = [await person(PEOPLE.studentOne), await person(PEOPLE.tutor), await person(PEOPLE.tutorAnalyst)];
    const read = (who: Row | null, target: Row | string, options?: { client?: string | null; skipGate?: boolean }) =>
      call(who, CLASS_READ, { classId: typeof target === "string" ? target : target.documentId }, options);

    await t.test("Student one is admitted to class A and refused class B", async () => {
      assert.equal((await read(studentOne, classA)).allowed, true);
      const refused = await read(studentOne, classB);
      assert.deepEqual([refused.allowed, refused.stage, refused.messages], [false, "scope", ["LMS record access is denied."]]);
    });

    await t.test("the Tutor is admitted to class A and refused class B", async () => {
      assert.equal((await read(tutor, classA)).allowed, true);
      assert.equal((await read(tutor, classB)).allowed, false);
    });

    await t.test("the dual person is admitted to class B", async () => {
      assert.equal((await read(tutorAnalyst, classB)).allowed, true);
      assert.equal((await read(tutorAnalyst, classA)).allowed, false);
    });

    await t.test("a CSRM-bound client is refused", async () => {
      assert.equal((await read(studentOne, classA, { client: "csrm" })).allowed, false);
      assert.equal((await read(studentOne, classA, { client: null })).allowed, false);
    });

    await t.test("a call without the gate's admission is refused", async () => {
      const refused = await read(studentOne, classA, { skipGate: true });
      assert.deepEqual([refused.allowed, refused.stage], [false, "scope"]);
      assert.equal((await read(null, classA, { skipGate: true })).allowed, false);
    });

    await t.test("a malformed or numeric class id is refused", async () => {
      for (const value of [String(classA.id), "", classA.documentId.toUpperCase(), `${classA.documentId}x`]) {
        assert.equal((await read(studentOne, value)).allowed, false, value);
      }
      assert.equal((await call(studentOne, CLASS_READ, { classId: classA.id })).allowed, false);
    });

    await t.test("an operation outside the registry is refused", async () => {
      const context = { state: { idamboxUser: { documentId: studentOne.documentId }, idamboxClient: { clientId: null, application: "lms" } }, params: {} };
      const scope = (strapi as unknown as { get: (name: string) => { get: (uid: string) => Policy } }).get("policies").get("global::lms-record-scope");
      assert.equal(await scope(context, { operation: "GET:/api/v1/lms/unknown" }, { strapi }), false);
      assert.equal(await scope(context, {}, { strapi }), false);
    });

    // ---- 03-14 adversarial suite over real documents: gate, then scope, then the projection the controller applies.
    const servedPolicy = require(path.join(backendDir, "dist", "src", "policies", "lms-record-scope.js")) as typeof import("../src/policies/lms-record-scope");
    const servedProjection = require(path.join(backendDir, "dist", "src", "lms", "scope", "projection.js")) as typeof import("../src/lms/scope/projection");
    const docs = (uid: string) => strapi.documents(uid as never) as unknown as {
      create: (input: { data: Record<string, unknown> }) => Promise<Row>; update: (input: { documentId: string; data: Record<string, unknown> }) => Promise<Row>;
    };
    const query = (uid: string) => strapi.db.query(uid as never) as unknown as {
      findOne: (input: Record<string, unknown>) => Promise<Row | null>; findMany: (input: Record<string, unknown>) => Promise<Row[]>; count: (input: Record<string, unknown>) => Promise<number>;
    };
    /** Raw column write below every guard, for fixtures no Phase 3 path can produce (a release, a submit). */
    const rawUpdate = async (uid: string, documentId: string, values: Record<string, unknown>) => {
      const meta = strapi.db.metadata.get(uid as never) as unknown as { tableName: string; attributes: Record<string, { columnName?: string }> };
      const columns = Object.fromEntries(Object.entries(values).map(([attribute, value]) => [meta.attributes[attribute].columnName!, value]));
      await strapi.db.getConnection(meta.tableName).where(meta.attributes.documentId.columnName!, documentId).update(columns);
    };
    const studentTwo = await person(PEOPLE.studentTwo);
    const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
    const lesson = (lmsClass: Row, title: string) => docs("api::lms-module.lms-module").create({ data: { title, moduleType: "LESSON", orderIndex: 1, lmsClass: lmsClass.documentId } });
    const [moduleA, moduleB] = [await lesson(classA, "Week A"), await lesson(classB, "Week B")];
    const homework = (module: Row, title: string) => docs("api::lms-writing-homework.lms-writing-homework").create({ data: { title, promptText: "Write", module: module.documentId } });
    const [homeworkA, homeworkB] = [await homework(moduleA, "Essay A"), await homework(moduleB, "Essay B")];
    const submit = (who: Row, work: Row, text: string) => docs(SUBMISSION).create({ data: { submissionText: text, submissionStatus: "DRAFT", published: false,
      writingHomework: work.documentId, student: who.documentId } });
    const draft = await submit(studentOne, homeworkA, "my draft");
    const crossClass = await submit(studentOne, homeworkB, "cross-class");
    const theirs = await submit(studentTwo, homeworkB, "theirs");
    await rawUpdate(SUBMISSION, draft.documentId, { aiDraftFeedback: "ai says", tutorFeedback: "tutor says", finalScore: 7 });
    const submissionView = async (who: Row, submissionId: string) => {
      const outcome = await call(who, "GET:/api/v1/lms/writing_submissions/{submissionId}", { submissionId });
      if (!outcome.allowed) return null;
      const decision = servedPolicy.lmsScopeDecision(outcome.state as never)!;
      const row = await query(SUBMISSION).findOne({ where: { documentId: submissionId }, populate: { student: true, writingHomework: true } });
      return servedProjection.projectForCaller(decision.projection!.resource, row, decision.projection!.decision);
    };

    await t.test("an own draft is projected without marks; another Student and the other class's Tutor are denied; the class Tutor sees the Tutor view", async () => {
      const own = await submissionView(studentOne, draft.documentId);
      assert.ok(own);
      assert.ok(!Object.keys(own).some((key) => /^(ai|tutor)|^finalScore$/.test(key)), Object.keys(own).join());
      assert.equal(await submissionView(studentTwo, draft.documentId), null);
      assert.equal(await submissionView(tutorAnalyst, draft.documentId), null);
      const tutorView = await submissionView(tutor, draft.documentId);
      assert.deepEqual([tutorView?.aiDraftFeedback, tutorView?.tutorFeedback, tutorView?.finalScore], ["ai says", "tutor says", 7]);
    });

    await t.test("a released raw fixture shows its owner only the release fields", async () => {
      const released = await submit(studentOne, homeworkA, "released");
      await rawUpdate(SUBMISSION, released.documentId, { published: true, releasedAt: new Date("2026-06-03T00:00:00.000Z"), tutorFeedback: "well done", finalScore: 9,
        aiDraftFeedback: "never shown" });
      const view = await submissionView(studentOne, released.documentId);
      assert.equal(view?.tutorFeedback, "well done");
      assert.equal(view?.finalScore, 9);
      assert.ok(!Object.keys(view!).some((key) => key.startsWith("ai")));
      // Published without releasedAt stays unreleased.
      await rawUpdate(SUBMISSION, released.documentId, { releasedAt: null });
      assert.equal((await submissionView(studentOne, released.documentId))?.finalScore, undefined);
    });

    await t.test("a homework read with its submissions shows Student one only their own", async () => {
      const outcome = await call(studentOne, "GET:/api/v1/lms/writing_homeworks/{homeworkId}", { homeworkId: homeworkA.documentId });
      assert.equal(outcome.allowed, true);
      await submit(studentTwo, homeworkA, "intruder in A");
      const row = await query("api::lms-writing-homework.lms-writing-homework").findOne({ where: { documentId: homeworkA.documentId }, populate: { submissions: { populate: { student: true } } } });
      const decision = servedPolicy.lmsScopeDecision(outcome.state as never)!;
      const view = servedProjection.projectForCaller(decision.projection!.resource, row, decision.projection!.decision);
      const shown = view.submissions as Row[];
      assert.ok(shown.length >= 1 && shown.every((entry) => entry.submissionText !== "intruder in A"));
      assert.ok(shown.every((entry) => !("finalScore" in entry) && !("tutorFeedback" in entry)));
    });

    await t.test("a forged caller filter cannot widen the submissions list, and the count equals the visible rows", async () => {
      const outcome = await call(studentOne, "GET:/api/v1/lms/writing_submissions", {});
      const decision = servedPolicy.lmsScopeDecision(outcome.state as never)!;
      const served = require(path.join(backendDir, "dist", "src", "lms", "scope", "filters.js")) as typeof import("../src/lms/scope/filters");
      for (const forged of [{ student: { documentId: { $eq: studentTwo.documentId } } }, { $or: [{ student: { documentId: { $eq: studentTwo.documentId } } }, {}] }, {}]) {
        const where = served.composeLmsFilter(decision.filter!, forged);
        const rows = await query(SUBMISSION).findMany({ where, populate: { student: true } });
        assert.ok(rows.every((row) => (row.student as Row).documentId === studentOne.documentId), JSON.stringify(forged));
        assert.equal(await query(SUBMISSION).count({ where }), rows.length);
      }
      assert.ok((await query(SUBMISSION).findMany({ where: served.composeLmsFilter(decision.filter!, {}) })).length >= 3);
      void theirs;
    });

    await t.test("a cross-class submission is the owner's record and its homework class's, never class A's Tutor's", async () => {
      assert.ok(await submissionView(studentOne, crossClass.documentId));
      assert.equal(await submissionView(tutor, crossClass.documentId), null);
      assert.ok(await submissionView(tutorAnalyst, crossClass.documentId));
    });

    await t.test("an attempt in progress hides correctness; after a raw submit the result appears for its owner only", async () => {
      const onlineTest = await docs("api::lms-online-test.lms-online-test").create({ data: { title: "Quiz", testType: "MODULE", deliveryMode: "ONLINE", module: moduleA.documentId } });
      const question = await docs("api::lms-online-test-question.lms-online-test-question").create({ data: { body: "1+1", answerMode: "SINGLE", explanation: "two",
        onlineTest: onlineTest.documentId, options: [{ text: "2", isCorrect: true }, { text: "3", isCorrect: false }] } });
      const attempt = await docs("api::lms-online-test-attempt.lms-online-test-attempt").create({ data: { student: studentOne.documentId, onlineTest: onlineTest.documentId } });
      const answer = await docs("api::lms-online-test-answer.lms-online-test-answer").create({ data: { attempt: attempt.documentId, question: question.documentId,
        selectedOptionIndices: [0], selectedOptionTexts: ["2"] } });
      await rawUpdate("api::lms-online-test-answer.lms-online-test-answer", answer.documentId, { isCorrect: true, pointsAwarded: 1 });
      const params = { testId: onlineTest.documentId, attemptId: attempt.documentId };
      const progress = await call(studentOne, "PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}", params, { body: { answers: [{ questionId: question.documentId }] } });
      assert.equal(progress.allowed, true);
      const load = () => query("api::lms-online-test-attempt.lms-online-test-attempt").findOne({ where: { documentId: attempt.documentId }, populate: { answers: { populate: { question: true } } } });
      const projection = servedPolicy.lmsScopeDecision(progress.state as never)!.projection!;
      const before = servedProjection.projectForCaller(projection.resource, await load(), projection.decision);
      assert.ok(!("score" in before));
      assert.ok((before.answers as Row[]).every((entry) => !("isCorrect" in entry) && !("pointsAwarded" in entry)));
      // A question that belongs to another test is refused in the write body.
      const elsewhere = await docs("api::lms-online-test.lms-online-test").create({ data: { title: "Other", testType: "MODULE", deliveryMode: "ONLINE", module: moduleA.documentId } });
      const foreign = await docs("api::lms-online-test-question.lms-online-test-question").create({ data: { body: "x", answerMode: "SINGLE", onlineTest: elsewhere.documentId,
        options: [{ text: "x", isCorrect: true }] } });
      assert.equal((await call(studentOne, "PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}", params, { body: { answers: [{ questionId: foreign.documentId }] } })).allowed, false);
      assert.equal((await call(studentOne, "GET:/api/v1/lms/online_tests/{testId}/result", { testId: onlineTest.documentId })).allowed, false);
      await rawUpdate("api::lms-online-test-attempt.lms-online-test-attempt", attempt.documentId, { attemptStatus: "SUBMITTED", submittedAt: new Date(), score: 1 });
      const result = await call(studentOne, "GET:/api/v1/lms/online_tests/{testId}/result", { testId: onlineTest.documentId });
      assert.equal(result.allowed, true);
      const after = servedProjection.projectForCaller(projection.resource, await load(), servedPolicy.lmsScopeDecision(result.state as never)!.projection!.decision);
      assert.equal(after.score, 1);
      assert.deepEqual((after.answers as Row[]).map((entry) => entry.isCorrect), [true]);
      assert.equal((await call(studentTwo, "GET:/api/v1/lms/online_tests/{testId}/result", { testId: onlineTest.documentId })).allowed, false);
      assert.equal((await call(studentOne, "PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}", params)).allowed, false);
    });

    await t.test("no-enrolment, inactive, anonymous, CSRM-bound and source-service callers are denied; admin-only resources have no shape", async () => {
      const user = (name: string, accountStatus: string) => docs("api::idambox-user.idambox-user").create({ data: { username: name, email: `${name}@lms.test`, displayName: name,
        accountStatus, protected: false } });
      const outsider = await user("scope-outsider", "active");
      const inactive = await user("scope-inactive", "active");
      for (const who of [outsider, inactive]) await docs("api::lms-learner-profile.lms-learner-profile").create({ data: { idamboxUser: who.documentId } });
      await docs("api::idambox-user.idambox-user").update({ documentId: inactive.documentId, data: { accountStatus: "inactive" } });
      const { registerIdentitySource } = require(path.join(backendDir, "dist", "src", "iam", "identity", "source-registration.js")) as typeof import("../src/iam/identity/source-registration");
      const source = await registerIdentitySource(strapi as never, { name: "Scope source", username: "scope-source", email: "scope-source@idambox.test", displayName: "Scope Source" });
      const service = { id: 0, documentId: source.serviceUser.documentId } as Row;
      const cases: [string, Record<string, string>][] = [
        [CLASS_READ, { classId: classA.documentId }], ["GET:/api/v1/lms/writing_submissions/{submissionId}", { submissionId: draft.documentId }],
        ["GET:/api/v1/lms/online_tests/{testId}/result", { testId: classA.documentId }],
      ];
      for (const [operation, params] of cases) {
        for (const who of [outsider, inactive, service]) assert.equal((await call(who, operation, params)).allowed, false, `${operation} ${who.documentId}`);
        assert.equal((await call(null, operation, params)).allowed, false);
        assert.equal((await call(studentOne, operation, params, { client: "csrm" })).allowed, false);
      }
      const enrolment = await docs("api::lms-enrolment.lms-enrolment").create({ data: { firstName: "A", lastName: "B", contactEmail: "ab@lms.test" } });
      for (const resource of servedProjection.LMS_PROJECTION_DENIED_RESOURCES) {
        assert.throws(() => servedProjection.projectForCaller(resource, enrolment, { branches: ["student", "tutor"], callerDocumentId: studentOne.documentId }), /LMS_PROJECTION_DENIED/);
      }
    });
  } finally {
    await booted.close();
  }
});

bothEngines("Administrator scope uses exact Role and live grant invalidation", async (dialect) => {
  const booted = await bootLmsDomainRuntime("admin_scope", { dialect, environment: {
    IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_LMS: "true", IDAMBOX_APP_LMS_ENABLED: "true", NODE_ENV: "test",
  } });
  try {
    const host = booted.strapi;
    const { call } = await scopeHarness(host);
    const query = (uid: string) => host.db.query(uid as never);
    const admin = await query("api::role.role").findOne({ where: { name: "LMS Administrator" }, populate: { functions: true } }) as Row;
    const data = { username: "admin-scope", email: "admin-scope@lms.test", displayName: "Admin scope", accountStatus: "active", protected: false };
    const actor = await host.documents("api::idambox-user.idambox-user" as never).create({ data: { ...data, roles: [admin.documentId] } } as never) as unknown as Row;
    const operation = "GET:/api/v1/lms/admin/enrolments";
    assert.equal((await call(actor, operation, {})).allowed, true);
    assert.equal((await call(actor, operation, {}, { client: "csrm" })).allowed, false);
    assert.equal((await call(actor, operation, {}, { skipGate: true })).allowed, false);
    const lms = await query("api::application.application").findOne({ where: { slug: "lms" } }) as Row;
    const copied = await host.documents("api::role.role" as never).create({ data: { name: "Copied admin probe", birthright: false,
      application: lms.documentId, functions: (admin.functions as Row[]).map(fn => fn.documentId) } } as never) as unknown as Row;
    await host.documents("api::idambox-user.idambox-user" as never).update({ documentId: actor.documentId, data: { roles: [copied.documentId] } } as never);
    assert.equal((await call(actor, operation, {})).allowed, false, "copied grants do not select Administrator");
    await host.documents("api::idambox-user.idambox-user" as never).update({ documentId: actor.documentId, data: { roles: [admin.documentId] } } as never);
    assert.equal((await call(actor, operation, {})).allowed, true, "restored explicit Role invalidates cached grants");
    await host.documents("api::role.role" as never).update({ documentId: admin.documentId, data: { functions: [] } } as never);
    assert.equal((await call(actor, operation, {})).allowed, false, "revoked operation invalidates admission");
  } finally { await booted.close(); }
});


bothEngines("a supervised trial grants no ordinary class, work or roster scope", async (dialect) => {
  const booted = await bootLmsDomainRuntime("trial_scope", { dialect, environment: { IDAMBOX_SEED_LMS: "true", IDAMBOX_APP_LMS_ENABLED: "true" } });
  try {
    const host = booted.strapi, f = await lifecycleFixture(host);
    try {
      const row = await f.waitlist(), session = await f.session();
      const module = await f.create("api::lms-module.lms-module", { title: "Trial class lesson", moduleType: "LESSON", orderIndex: 1, lmsClass: f.cls.documentId });
      const homework = await f.create("api::lms-writing-homework.lms-writing-homework", { title: "Regular class work", promptText: "Existing student task.", module: module.documentId });
      await f.trials.bookAdminTrial(host, await f.actor("trial"), row.documentId, { ...f.input(row), sessionId: session.documentId });
      const { call } = await scopeHarness(host);
      for (const [operation, params] of [
        ["GET:/api/v1/lms/classes/{classId}", { classId: f.cls.documentId }],
        ["GET:/api/v1/lms/writing_homeworks/{homeworkId}", { homeworkId: homework.documentId }],
        ["GET:/api/v1/lms/sessions/{sessionId}/roll", { sessionId: session.documentId }],
      ] as [string, Record<string, string>][]) assert.equal((await call(row.provisionedUser as Row, operation, params)).allowed, false, operation);
      assert.equal((await f.read(row.documentId)).lmsClass, null);
    } finally { f.restore(); }
  } finally { await booted.close(); }
});

bothEngines("placement completion and revocation grant no ordinary class/work scope", async dialect => {
  let runtime: Awaited<ReturnType<typeof bootLmsDomainRuntime>> | undefined;
  let fixture: Awaited<ReturnType<typeof import("./helpers/lms-admin-exam-fixture").adminExamFixture>> | undefined;
  try {
    runtime = await bootLmsDomainRuntime("placement_decision_scope", { dialect, environment: { IDAMBOX_SEED_LMS: "true" } });
    const host = runtime.strapi;
    fixture = await (await import("./helpers/lms-admin-exam-fixture")).adminExamFixture(host);
    const f = fixture, { call } = await scopeHarness(host);
    const module = await f.create("api::lms-module.lms-module", { title: "Regular lesson", moduleType: "LESSON", orderIndex: 1, lmsClass: f.cls.documentId });
    const homework = await f.create("api::lms-writing-homework.lms-writing-homework", { title: "Regular work", promptText: "Existing class work.", module: module.documentId });
    for (const complete of [false, true]) {
      const item = await f.make(), clear = await f.issue(item.assignment);
      if (complete) { await f.examAction(clear, "start-exam-attempt"); await f.examAction(clear, "submit-exam-attempt"); }
      const actor = await f.decisionActor(complete), current = await f.snapshot(item.lead.documentId, item.assignment.documentId);
      if (complete) await f.service.completeAdminPlacement(host, actor, item.lead.documentId,
        { ...f.lifecycleInput(current.lead), assignmentId: item.assignment.documentId });
      else await f.service.revokeAdminPlacement(host, actor, item.assignment.documentId, f.lifecycleInput(current.assignment));
      for (const [operation, params] of [
        ["GET:/api/v1/lms/classes/{classId}", { classId: f.cls.documentId }],
        ["GET:/api/v1/lms/writing_homeworks/{homeworkId}", { homeworkId: homework.documentId }],
      ] as [string, Record<string, string>][]) assert.equal((await call(item.lead.provisionedUser as Row, operation, params)).allowed, false, operation);
    }
  } finally { fixture?.restore(); await runtime?.close(); }
});

bothEngines("import-preview owner and TTL admission precedes all reads", async dialect => {
  const runtime = await bootLmsDomainRuntime("import_scope", { dialect, environment: {
    IDAMBOX_SEED_CORE: "true", IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_LMS: "true", IDAMBOX_APP_LMS_ENABLED: "true",
  } });
  const host = runtime.strapi, f = await lifecycleFixture(host);
  try {
    const { call } = await scopeHarness(host);
    const one = await f.serviceAdministrator("Administrator One", "import-scope-one@example.test");
    const two = await f.serviceAdministrator("Administrator Two", "import-scope-two@example.test");
    const { auditActor } = await import("./helpers/lms-admin-admission");
    const service = f.load("lms/admin/imports/preview") as typeof import("../src/lms/admin/imports/preview");
    const uid = "api::lms-import-preview.lms-import-preview";
    const operation = "GET:/api/v1/lms/admin/imports/{previewId}";
    const modules = { context: f.load("lms/audit/admin-context"), gate: f.load("platform/function-api-gate"), scope: f.load("policies/lms-record-scope") };
    for (const [owner, other] of [[one, two], [two, one]]) {
      const actor = await auditActor(host, owner.documentId, modules, service.PREVIEW_IMPORT);
      const created = await service.previewImport(host, actor, { requestId: require("node:crypto").randomUUID(), kind: "STUDENTS" },
        Buffer.from(`studentKey,firstName,lastName,email,campusId\ns1,Scope,Import,scope-import@example.test,${f.campus.documentId}`));
      const params = { previewId: created.data.documentId };
      assert.equal((await call(owner as Row, operation, params)).allowed, true);
      for (const id of [created.data.documentId, "bad", "z".repeat(24), f.cls.documentId]) await assert.rejects(call(other as Row, operation, { previewId: id }), { status: 404 });
      const stored = await host.db.query(uid).findOne({ where: { documentId: created.data.documentId } });
      for (const status of ["COMMITTED", "EXPIRED"]) {
        await f.inject(uid, stored, { status });
        await assert.rejects(call(owner as Row, operation, params), { status: 404 });
      }
      await f.inject(uid, stored, { status: "READY", expiresAt: new Date(Date.now() - 1000) });
      await assert.rejects(call(owner as Row, operation, params), { status: 404 });
    }
  } finally { f.restore(); await runtime.close(); }
});
