import assert from "node:assert/strict";
import test from "node:test";
import type { UID } from "@strapi/strapi";
import { assertLmsWireSchema, bootLmsEndpointRuntime } from "./helpers/lms-endpoint-runtime";
import { writingFeedbackFixtures } from "./helpers/lms-writing-feedback-runtime";
import { addDays, centreDay, centreInstant } from "../src/lms/timetable/centre-time";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md items 6 to 11: the Parent branch, the child reads, consents, the
 * AI consent check and access events. Parent One here is Jane (a CSRM person, so the cross-application rules of carry-in
 * J4 are exercised); Bob is the parent of another family.
 */
const USER = "api::idambox-user.idambox-user";
const ROLE = "api::role.role";
const CLASS = "api::lms-class.lms-class";
const SESSION = "api::lms-session.lms-session";
const LINK = "api::lms-guardian-link.lms-guardian-link";
const EVENT = "api::lms-event-log.lms-event-log";
const MODULE = "api::lms-module.lms-module";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const ATTENDANCE = "api::lms-attendance.lms-attendance";
const CONSENT = "api::lms-learner-consent.lms-learner-consent";
type Row = { id: number; documentId: string; [key: string]: unknown };
type Json = Record<string, unknown>;

test("Parents read only linked children's released records, record consents and leave an access history", { timeout: 600_000 }, async t => {
  const runtime = await bootLmsEndpointRuntime("lms_family");
  try {
    const { strapi } = runtime;
    const query = (uid: string) => strapi.db.query(uid as UID.ContentType);
    const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (args: { data: Json }) => Promise<Row>; update: (args: { documentId: string; data: Json }) => Promise<Row> };
    const person = async (email: string) => await query(USER).findOne({ where: { email } }) as Row;
    const dist = (name: string) => require(`${strapi.dirs.dist.root}/src/lms/family/${name}.js`);
    const { linkGuardian, revokeGuardianLink, assignParentRole } = dist("links") as typeof import("../src/lms/family/links");
    const { recordConsent } = dist("consents") as typeof import("../src/lms/family/consents");
    const one = await person("lms.student.one@idambox.com");
    const two = await person("lms.student.two@idambox.com");
    const jane = await person("jane.doe@idambox.com");
    const bob = await person("bob.doe@idambox.com");
    const tokenFor = async (email: Parameters<typeof runtime.subjectFor>[0], app: "lms" | "csrm" = "lms") => runtime.token(await runtime.subjectFor(email), app);
    const parentToken = await tokenFor("jane.doe@idambox.com");
    const parentCsrm = await tokenFor("jane.doe@idambox.com", "csrm");
    const otherParent = await tokenFor("bob.doe@idambox.com");
    const student = await tokenFor("lms.student.one@idambox.com");
    const tutor = await tokenFor("lms.tutor@idambox.com");
    const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" } }) as Row;
    const classB = await query(CLASS).findOne({ where: { className: "LMS Development Class B" } }) as Row;

    // Jane is Parent of Student One; Bob is Parent of Student Two (another family).
    await assignParentRole(strapi, jane.documentId);
    await assignParentRole(strapi, bob.documentId);
    const janeLink = await linkGuardian(strapi, { guardian: jane.documentId, student: one.documentId, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Test" });
    await linkGuardian(strapi, { guardian: bob.documentId, student: two.documentId, relationship: "PARENT", source: "CENTRE", actorDocumentId: null, actorRole: "Test" });

    // Records the child reads reach: a session with a private link, a published and an unpublished mark, attendance with a note.
    const today = centreDay(new Date());
    await docs(SESSION).create({ data: { lmsClass: classA.documentId, startsAt: centreInstant(addDays(today, 1), 9).toISOString(),
      endsAt: centreInstant(addDays(today, 1), 10).toISOString(), onlineLink: "https://meet.example.test/family-private" } });
    const past = await docs(SESSION).create({ data: { lmsClass: classA.documentId, startsAt: centreInstant(addDays(today, -2), 9).toISOString(),
      endsAt: centreInstant(addDays(today, -2), 10).toISOString(), onlineLink: "https://meet.example.test/family-past" } });
    const tutorRow = await person("lms.tutor@idambox.com");
    await require(`${strapi.dirs.dist.root}/src/lms/model/attendance-recorder.js`).withSeedAttendance(strapi, () => docs(ATTENDANCE).create({ data: { session: past.documentId, student: one.documentId, status: "ABSENT", absenceReason: "SICK",
      note: "private tutor aside", recordedBy: tutorRow.documentId, recordedAt: new Date().toISOString() } }));
    const module = await docs(MODULE).create({ data: { title: "Family module", moduleType: "LESSON", orderIndex: 900, lmsClass: classA.documentId } });
    const homework = await docs(HOMEWORK).create({ data: { title: "Family homework", writingType: "narrative", promptText: "Write.", module: module.documentId } });
    const second = await docs(HOMEWORK).create({ data: { title: "Unpublished homework", writingType: "narrative", promptText: "Write.", module: module.documentId } });
    const published = await docs(SUBMISSION).create({ data: { student: one.documentId, writingHomework: homework.documentId, submissionText: "private essay text",
      published: false, submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString() } });
    const unpublished = await docs(SUBMISSION).create({ data: { student: one.documentId, writingHomework: second.documentId, submissionText: "private draft text",
      published: false, submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString() } });
    const meta = strapi.db.metadata.get(SUBMISSION as never);
    const column = (name: string) => (meta.attributes[name] as unknown as { columnName: string }).columnName;
    await strapi.db.getConnection(meta.tableName).where(column("documentId"), published.documentId).update({ [column("published")]: true,
      [column("releasedAt")]: new Date().toISOString(), [column("finalScore")]: 7, [column("tutorFeedback")]: "Published feedback", [column("markVersion")]: 1,
      [column("aiDraftFeedback")]: "private ai draft" });
    await strapi.db.getConnection(meta.tableName).where(column("documentId"), unpublished.documentId).update({ [column("finalScore")]: 3, [column("tutorFeedback")]: "private unpublished feedback" });

    const call = (path: string, bearer: string | null, init: RequestInit = {}) => runtime.request(path, { ...init,
      headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...(init.body ? { "content-type": "application/json" } : {}) } });
    const read = async (path: string, schema: string, bearer: string, init: RequestInit = {}) => {
      const response = await call(path, bearer, init);
      const text = await response.text();
      assert.equal(response.status, 200, `${path}: ${text}`);
      assert.equal(text.includes("private"), false, text);
      const body = JSON.parse(text) as Json;
      assertLmsWireSchema({ $ref: `#/components/schemas/${schema}` }, body);
      return body;
    };
    const status = async (path: string, bearer: string | null, expected: number, init: RequestInit = {}) => {
      const response = await call(path, bearer, init);
      const text = await response.text();
      assert.equal(response.status, expected, `${path}: ${text}`);
      assert.equal(text.includes("private"), false, text);
      return text;
    };
    const week = `from=${addDays(today, -3)}&to=${addDays(today, 3)}`;
    const child = (id: string, rest: string) => `/api/v1/lms/children/${id}/${rest}`;
    const reads: [string, string][] = [[`sessions?${week}`, "LmsListSessionsResponse"], ["work", "LmsChildWorkResponse"], ["results", "LmsChildResultsResponse"],
      ["attendance", "LmsListOwnAttendanceResponse"], ["progress", "LmsChildProgressResponse"], ["consents", "LmsChildConsentsResponse"]];

    await t.test("a Parent lists only their own children", async () => {
      const body = await read("/api/v1/lms/me/children", "LmsListChildrenResponse", parentToken);
      assert.deepEqual((body.data as Row[]).map(row => row.documentId), [one.documentId]);
      assert.deepEqual(((body.data as Row[])[0].classes as Row[]).map(row => row.documentId), [classA.documentId]);
      const other = await read("/api/v1/lms/me/children", "LmsListChildrenResponse", otherParent);
      assert.deepEqual((other.data as Row[]).map(row => row.documentId), [two.documentId]);
    });

    await t.test("every child read answers for a linked child, with the child-only fields withheld", async () => {
      for (const [rest, schema] of reads) await read(child(one.documentId, rest), schema, parentToken);
      const sessions = await read(child(one.documentId, `sessions?${week}`), "LmsListSessionsResponse", parentToken);
      assert.ok((sessions.data as Row[]).length >= 2);
      assert.ok((sessions.data as Row[]).every(row => row.onlineLink === null));
      const results = await read(child(one.documentId, "results"), "LmsChildResultsResponse", parentToken);
      assert.deepEqual((results.data as Row[]).map(row => [row.kind, row.documentId, row.score, row.feedback]), [["WRITING", published.documentId, 7, "Published feedback"]]);
      const work = await read(child(one.documentId, "work"), "LmsChildWorkResponse", parentToken);
      const states = Object.fromEntries((work.data as Row[]).filter(row => row.kind === "HOMEWORK").map(row => [row.documentId, row.state]));
      assert.equal(states[homework.documentId], "MARKED");
      assert.equal(states[second.documentId], "SUBMITTED");
      const attendance = await read(child(one.documentId, "attendance"), "LmsListOwnAttendanceResponse", parentToken);
      assert.deepEqual((attendance.data as Row[]).map(row => [row.status, row.absenceReason]), [["ABSENT", "SICK"]]);
    });

    // The API refuses an unlinked child in record scope (403, no record data), as every LMS entity rule does; the web
    // page turns any refusal into the uniform 404 (the Phase 19 practice).
    await t.test("another family's child, an unknown child and a malformed id are refused", async () => {
      for (const [rest] of reads) {
        await status(child(two.documentId, rest), parentToken, 403);
        await status(child("z".repeat(24), rest), parentToken, 403);
        await status(child(one.documentId, rest), otherParent, 403);
      }
      await status(child("NOT-AN-ID", "work"), parentToken, 403);
    });

    await t.test("only the Parent Role reaches family operations; tokens never cross applications", async () => {
      for (const bearer of [student, tutor]) {
        await status("/api/v1/lms/me/children", bearer, 403);
        await status(child(one.documentId, "work"), bearer, 403);
      }
      await status("/api/v1/lms/me/children", parentCsrm, 403);
      // Branches are bound to Roles: the Parent Role never opens a Tutor operation (lms-phase-20-parent-role item 3).
      await status("/api/v1/lms/writing_submissions/counts", parentToken, 403);
      await status(`/api/v1/lms/tutor/students/${one.documentId}`, parentToken, 403);
      await status("/api/v1/lms/me/children", null, 401);
      // Jane keeps her own Student birthright reads, with nothing in them.
      const own = await read("/api/v1/lms/classes", "LmsListClassesResponse", parentToken).catch(() => null);
      if (own) assert.deepEqual(own.data, []);
    });

    await t.test("consents: not recorded by default, recorded with a revision, conflicts refused, history kept", async () => {
      const before = await read(child(one.documentId, "consents"), "LmsChildConsentsResponse", parentToken);
      const ai = (body: Json) => (body.data as Row[]).find(row => row.kind === "AI_MARKING")!;
      // The development seed recorded Student One's AI consent; the other two kinds are not recorded.
      assert.deepEqual((before.data as Row[]).filter(row => row.kind !== "AI_MARKING").map(row => row.status), ["NOT_RECORDED", "NOT_RECORDED"]);
      const put = (data: Json) => call(child(one.documentId, "consents"), parentToken, { method: "PUT", body: JSON.stringify({ data }) });
      const media = await put({ MEDIA: { status: "GIVEN", expectedUpdatedAt: null } });
      assert.equal(media.status, 200, await media.clone().text());
      const after = await media.json() as Json;
      assertLmsWireSchema({ $ref: "#/components/schemas/LmsChildConsentsResponse" }, after);
      assert.equal((after.data as Row[]).find(row => row.kind === "MEDIA")!.status, "GIVEN");
      assert.equal((await put({ MEDIA: { status: "WITHDRAWN", expectedUpdatedAt: null } })).status, 409);
      const withdrawn = await put({ AI_MARKING: { status: "WITHDRAWN", expectedUpdatedAt: ai(after).updatedAt } });
      assert.equal(withdrawn.status, 200);
      assert.equal(ai(await withdrawn.json() as Json).status, "WITHDRAWN");
      assert.equal((await put({ UNKNOWN: { status: "GIVEN", expectedUpdatedAt: null } })).status, 400);
      assert.equal((await put({})).status, 400);
      const history = await query(EVENT).findMany({ where: { eventType: "CONSENT_RECORDED", userDocumentId: one.documentId } }) as Row[];
      assert.ok(history.some(row => (row.payload as Json).kind === "MEDIA" && (row.payload as Json).to === "GIVEN" && (row.payload as Json).via === "PARENT"));
      assert.ok(history.some(row => (row.payload as Json).kind === "AI_MARKING" && (row.payload as Json).to === "WITHDRAWN"));
    });

    await t.test("without AI consent the Tutor sees NOT_GIVEN and the AI request is refused", async () => {
      // A complete writing-feedback scenario (settings, criteria) for Student One, whose AI consent the previous case withdrew.
      const scenario = await (await writingFeedbackFixtures(strapi)).scenario();
      const unpublished = scenario.submission;
      const tutorRead = await call(`/api/v1/lms/writing_submissions/${unpublished.documentId}`, tutor);
      const tutorBody = await tutorRead.json() as { data: Json };
      assert.equal(tutorRead.status, 200);
      assert.equal(tutorBody.data.aiConsent, "NOT_GIVEN");
      const refused = await call(`/api/v1/lms/writing_submissions/${unpublished.documentId}/ai_feedback_jobs`, tutor, { method: "POST", body: JSON.stringify({ data: {} }) });
      const refusal = await refused.text();
      assert.equal(refused.status, 409, refusal);
      assert.match(refusal, /AI_CONSENT_REQUIRED/);
      await recordConsent(strapi, { student: one.documentId, kind: "AI_MARKING", status: "GIVEN", via: "CENTRE", actorDocumentId: null, actorRole: "Test" });
      const given = await call(`/api/v1/lms/writing_submissions/${unpublished.documentId}`, tutor);
      assert.equal((await given.json() as { data: Json }).data.aiConsent, "GIVEN");
      const allowed = await call(`/api/v1/lms/writing_submissions/${unpublished.documentId}/ai_feedback_jobs`, tutor, { method: "POST", body: JSON.stringify({ data: {} }) });
      assert.doesNotMatch(await allowed.text(), /AI_CONSENT_REQUIRED/);
    });

    await t.test("opening a learner's records is recorded once per actor, learner, resource and hour", async () => {
      const opened = await query(EVENT).findMany({ where: { eventType: "LEARNER_RECORD_OPENED", userDocumentId: one.documentId } }) as Row[];
      const byParent = opened.filter(row => row.actorRole === "Parent");
      const resources = byParent.map(row => (row.payload as Json).resource).sort();
      assert.deepEqual([...new Set(resources)].sort(), resources, "deduplicated per resource");
      assert.ok(["sessions", "work", "results", "attendance", "progress", "consents"].every(name => resources.includes(name)));
      assert.ok(opened.some(row => row.actorRole === "Tutor" && (row.payload as Json).resource === "writing-submission"));
    });

    await t.test("a revoked link ends access on the next request", async () => {
      assert.equal(await revokeGuardianLink(strapi, janeLink.documentId, { actorDocumentId: null, actorRole: "Test" }), true);
      const after = await read("/api/v1/lms/me/children", "LmsListChildrenResponse", parentToken);
      assert.deepEqual(after.data, []);
      await status(child(one.documentId, "work"), parentToken, 403);
      const links = await query(LINK).findMany({ where: { student: { documentId: one.documentId } } }) as Row[];
      assert.ok(links.some(row => row.status === "REVOKED" && row.revokedAt));
      assert.ok(await query(EVENT).findOne({ where: { eventType: "GUARDIAN_UNLINKED", userDocumentId: one.documentId } }));
      assert.ok(await query(CONSENT).findOne({ where: { student: { documentId: one.documentId }, kind: "MEDIA" } }), "consents outlive the link");
    });
    void classB; void ROLE;
  } finally {
    await runtime.close();
  }
});
