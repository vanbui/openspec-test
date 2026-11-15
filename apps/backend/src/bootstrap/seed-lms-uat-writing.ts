import type { Core } from "@strapi/strapi";
import { lmsUatScenarioEnabled } from "./seed-plan";
import { createPendingEnrolment } from "../lms/enrolment/pending";

export { lmsUatScenarioEnabled };

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const CRITERION = "api::lms-criterion.lms-criterion";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const SETTINGS = "api::lms-writing-ai-settings.lms-writing-ai-settings";
const TEST = "api::lms-online-test.lms-online-test";
const QUESTION = "api::lms-online-test-question.lms-online-test-question";
const CAMPUS = "api::lms-campus.lms-campus";
const ENROLMENT = "api::lms-enrolment.lms-enrolment";
type Row = { id: number; documentId: string; [attribute: string]: unknown };

/** Campuses that make public enrolment (`/enrol`) selectable, keyed by their immutable code. */
export const LMS_UAT_CAMPUSES = Object.freeze([
  { code: "UAT-NORTH", name: "North Learning Centre" },
  { code: "UAT-SOUTH", name: "South Learning Centre" },
]);
/** One pending lead at the first campus, ready for the Strapi admin enrolment approval panel. */
export const LMS_UAT_ENROLMENT_LEAD = Object.freeze({
  firstName: "Uma", lastName: "Tester", contactEmail: "uat.enrolment.lead@example.test",
  guardianName: "Grace Tester", guardianEmail: "uat.enrolment.guardian@example.test",
});

/**
 * Enrolment UAT data, independent of the writing scenario so it also reaches databases seeded before it existed. Each
 * campus is created once by code. The lead is created once by email, through the same pending-enrolment service the
 * public route uses; once approved or rejected it is not recreated, so a later boot never offers a second lead that
 * would collide with the identity the first approval created.
 */
export async function seedLmsUatEnrolment(strapi: Core.Strapi): Promise<{ campuses: number; lead: boolean }> {
  let campuses = 0;
  let first: string | undefined;
  for (const campus of LMS_UAT_CAMPUSES) {
    const existing = await strapi.db.query(CAMPUS as never).findOne({ where: { code: campus.code } }) as Row | null;
    const row = existing ?? await (strapi.documents(CAMPUS as never) as unknown as { create: (input: { data: Record<string, unknown> }) => Promise<Row> })
      .create({ data: { code: campus.code, name: campus.name } });
    if (!existing) campuses += 1;
    first ??= row.documentId;
  }
  const known = await strapi.db.query(ENROLMENT as never).findOne({ where: { contactEmail: LMS_UAT_ENROLMENT_LEAD.contactEmail } });
  if (!known && first) await createPendingEnrolment(strapi, { ...LMS_UAT_ENROLMENT_LEAD, campus: first });
  const lead = !known && !!first;
  if (campuses || lead) strapi.log.info(`lms.uat_fixture: enrolment data ready: ${campuses} campus(es) created`
    + `${lead ? `, a pending enrolment lead "${LMS_UAT_ENROLMENT_LEAD.firstName} ${LMS_UAT_ENROLMENT_LEAD.lastName}" at ${LMS_UAT_CAMPUSES[0]!.name}` : ""}.`);
  return { campuses, lead };
}

/** The module whose title identifies the scenario; its presence makes every later boot a no-op. */
export const LMS_UAT_MODULE_TITLE = "UAT writing and tests";
export const LMS_UAT_HOMEWORK_TITLE = "UAT narrative: a small challenge";

/**
 * One complete Phase 7 UAT scenario in LMS Development Class A: a narrative writing homework with two criteria and
 * tiers, the writing AI settings (only if none exist), a submitted essay by lms.student.one ready for lms.tutor, and a
 * module test with a question plus an entrance test for the preview and insights checks. Created once, through the
 * same services as Admin content, after the development people and classes exist.
 */
export async function seedLmsUatScenario(strapi: Core.Strapi, env: NodeJS.ProcessEnv = process.env): Promise<boolean> {
  if (!lmsUatScenarioEnabled(env)) return false;
  await seedLmsUatEnrolment(strapi);
  const query = (uid: string) => strapi.db.query(uid as never) as unknown as {
    findOne: (input: Record<string, unknown>) => Promise<Row | null>; create: (input: { data: Record<string, unknown> }) => Promise<Row>;
  };
  const docs = (uid: string) => strapi.documents(uid as never) as unknown as { create: (input: { data: Record<string, unknown> }) => Promise<Row> };

  const classA = await query(CLASS).findOne({ where: { className: "LMS Development Class A" }, populate: { subjectLevel: true } });
  const student = await query(USER).findOne({ where: { email: "lms.student.one@idambox.com" } });
  if (!classA || !student || !classA.subjectLevel) throw new Error("LMS_UAT_FIXTURE_PREREQUISITE_MISSING");
  if (await query(MODULE).findOne({ where: { title: LMS_UAT_MODULE_TITLE, lmsClass: { id: classA.id } } })) {
    strapi.log.info(`lms.uat_fixture: the "${LMS_UAT_MODULE_TITLE}" module already exists in LMS Development Class A; nothing to create.`);
    return false;
  }

  const module = await docs(MODULE).create({ data: { title: LMS_UAT_MODULE_TITLE, moduleType: "LESSON", orderIndex: 900, lmsClass: classA.documentId } });
  const ideas = await docs(CRITERION).create({ data: { name: "Ideas and events", description: "A clear problem, events in order and an ending.",
    tiers: [{ points: 0, description: "Ideas are not yet clear" }, { points: 2, description: "Some clear ideas" }, { points: 4, description: "Developed ideas in a clear order" }] } });
  const language = await docs(CRITERION).create({ data: { name: "Language and punctuation", description: "Sentences, word choice and punctuation.",
    tiers: [{ points: 0, description: "Hard to follow" }, { points: 3, description: "Clear sentences and punctuation" }] } });
  const homework = await docs(HOMEWORK).create({ data: { title: LMS_UAT_HOMEWORK_TITLE, writingType: "narrative",
    promptText: "Write a short story about a small challenge you faced and how you solved it.", module: module.documentId,
    criteria: [ideas.documentId, language.documentId] } });
  if (!await query(SETTINGS).findOne({})) {
    await query(SETTINGS).create({ data: { feedbackPrompt: "Give kind, specific feedback on this Year {level} {writingType}.",
      correctionPrompt: "Correct spelling, grammar and punctuation in this Year {level} {writingType}, keeping the student's words.",
      rubricPrompt: "Score the writing against {rubricCriteria}." } });
  }
  await docs(SUBMISSION).create({ data: { student: student.documentId, writingHomework: homework.documentId, published: false,
    submissionStatus: "SUBMITTED", submittedAt: new Date().toISOString(),
    submissionText: "Last week my kite got stuck in a tall tree. I was sad because it was my favourite kite. My brother and I found a long stick and we tried to reach it. At last the wind blew and the kite fell down. We were so happy and we flew it all afternoon." } });

  const test = await docs(TEST).create({ data: { title: "UAT module test", testType: "MODULE", deliveryMode: "ONLINE", module: module.documentId } });
  await docs(QUESTION).create({ data: { onlineTest: test.documentId, body: "Which word is a verb?", order: 1, points: 1, answerMode: "SINGLE",
    explanation: "A verb is a doing word.", options: [{ text: "run", isCorrect: true }, { text: "blue", isCorrect: false }] } });
  const entrance = await docs(TEST).create({ data: { title: "UAT entrance test", testType: "ENTRANCE", deliveryMode: "ONLINE",
    subjectLevel: (classA.subjectLevel as Row).documentId } });
  await docs(QUESTION).create({ data: { onlineTest: entrance.documentId, body: "Which word is a noun?", order: 1, points: 1, answerMode: "SINGLE",
    options: [{ text: "kite", isCorrect: true }, { text: "quickly", isCorrect: false }] } });
  strapi.log.info(`lms.uat_fixture: Phase 7 UAT scenario created in LMS Development Class A: module "${LMS_UAT_MODULE_TITLE}", homework `
    + `"${LMS_UAT_HOMEWORK_TITLE}" with 2 criteria and a submitted essay by lms.student.one for lms.tutor, "UAT module test" and "UAT entrance test".`);
  return true;
}
