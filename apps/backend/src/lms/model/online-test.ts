import type { UID } from "@strapi/strapi";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";

export const LMS_ONLINE_TEST_UID = "api::lms-online-test.lms-online-test";
export const LMS_ONLINE_TEST_PASSAGE_UID = "api::lms-online-test-passage.lms-online-test-passage";
export const LMS_ONLINE_TEST_QUESTION_UID = "api::lms-online-test-question.lms-online-test-question";
const KNOWLEDGE_POINT = "api::lms-knowledge-point.lms-knowledge-point";
const MODULE = "api::lms-module.lms-module";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);

/** MODULE never acquires placement authority; historical ENTRANCE assignments can retain a null purpose. */
export function assertAssignmentPurpose(testType: unknown, purpose: unknown, enrolment: readonly string[]): void {
  if ((testType === "MODULE" && (purpose != null || enrolment.length > 0))
    || (purpose != null && !["ENTRANCE", "PLACEMENT"].includes(String(purpose)))
    || (purpose === "PLACEMENT" && (testType !== "ENTRANCE" || enrolment.length !== 1))
    || (enrolment.length > 0 && purpose !== "PLACEMENT")) {
    throw new LmsDomainError("LMS_RELATION_MISMATCH", "Assignment purpose and enrolment must match its test.");
  }
}

/** Fields whose interpretation is fixed by the first persisted attempt. */
export function changesOnlineTestDefinition(action: string, data: Record<string, unknown>): boolean {
  return action.startsWith("delete") || ["durationSeconds", "testType", "deliveryMode", "questions", "passages", "attempts"]
    .some((field) => field in data);
}

// Test-side children that need their test. 03-08 extends this with attempts and assignments.
export const ONLINE_TEST_CHILD_RELATIONS: readonly string[] = Object.freeze(["questions", "passages"]);

function invalidField(message: string): never {
  throw new LmsDomainError("LMS_FIELD_INVALID", message);
}

function effectiveIds(context: LmsRuleContext, current: LmsRow | null, attribute: string): string[] {
  return effectiveRelationIds(persistedRelationIds(current?.[attribute]), context.params.data?.[attribute]);
}

function effectiveValue(context: LmsRuleContext, current: LmsRow | null, field: string): unknown {
  const value = context.params.data?.[field];
  return value === undefined ? current?.[field] : value;
}

async function exists(context: LmsRuleContext, uid: string, documentId: string): Promise<boolean> {
  return Boolean(await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { documentId } }));
}

function refuseWithChildren(current: LmsRow | null, attributes: readonly string[]): void {
  if (current && attributes.some((attribute) => persistedRelationIds(current[attribute]).length > 0)) {
    throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
  }
}

/** A parent-side edit may add children but never remove one, since each child needs its parent. */
function keepChildren(context: LmsRuleContext, current: LmsRow | null, attributes: readonly string[]): void {
  if (!current) return;
  for (const attribute of attributes) {
    if (context.params.data?.[attribute] === undefined) continue;
    const after = new Set(effectiveIds(context, current, attribute));
    if (persistedRelationIds(current[attribute]).some((id) => !after.has(id))) {
      throw new LmsDomainError("LMS_REQUIRED_RELATION", "A child record cannot lose its required parent.");
    }
  }
}

/** Pure: a duration is null (untimed) or a positive whole number of minutes in seconds. */
export function assertDuration(seconds: unknown): void {
  if (seconds == null) return;
  if (!Number.isInteger(seconds) || (seconds as number) <= 0 || (seconds as number) % 60 !== 0) {
    invalidField("A test duration is empty or a positive multiple of 60 seconds.");
  }
}

/** Pure: MODULE tests hang off one module and no subject-level; ENTRANCE tests the reverse. */
export function assertTestTarget(testType: unknown, moduleIds: readonly string[], subjectLevelIds: readonly string[]): void {
  const type = testType ?? "MODULE";
  if (type !== "MODULE" && type !== "ENTRANCE") invalidField("Unknown test type.");
  const [own, other] = type === "MODULE" ? [moduleIds, subjectLevelIds] : [subjectLevelIds, moduleIds];
  if (own.length !== 1 || other.length !== 0) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A module test needs one module and an entrance test one subject-level, and not both.");
  }
}

/** Pure: SINGLE has exactly one correct option, MULTIPLE at least one; so an empty list is never valid. */
export function assertOptions(answerMode: unknown, options: unknown): void {
  const mode = answerMode ?? "SINGLE";
  if (mode !== "SINGLE" && mode !== "MULTIPLE") invalidField("Unknown answer mode.");
  if (!Array.isArray(options) || options.length === 0) invalidField("A question needs options.");
  const correct = options.filter((option) => option && typeof option === "object" && (option as Record<string, unknown>).isCorrect === true).length;
  if (mode === "SINGLE" ? correct !== 1 : correct < 1) {
    invalidField(mode === "SINGLE" ? "A single-answer question needs exactly one correct option." : "A multiple-answer question needs a correct option.");
  }
}

type TestScope = LmsRow & {
  subjectLevel?: LmsRow | null;
  module?: (LmsRow & { lmsClass?: (LmsRow & { subjectLevel?: LmsRow | null }) | null }) | null;
};

/** Pure: the subject-level of a test, its own for an entrance test and its module class one for a module test. */
export function testSubjectLevel(test: TestScope): string | null {
  const id = (test.testType ?? "MODULE") === "ENTRANCE" ? test.subjectLevel?.documentId : test.module?.lmsClass?.subjectLevel?.documentId;
  return typeof id === "string" ? id : null;
}

async function checkOnlineTest(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseWithChildren(current, ONLINE_TEST_CHILD_RELATIONS);
  if (!CONTENT_ACTIONS.has(context.action)) return;
  if (current && persistedRelationIds(current.questions).length > 0) {
    for (const field of ["testType", "deliveryMode"]) {
      const value = context.params.data?.[field];
      if (value !== undefined && value !== current[field]) {
        throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "A test with questions keeps its type and delivery mode.");
      }
    }
  }
  keepChildren(context, current, ONLINE_TEST_CHILD_RELATIONS);
  const testType = effectiveValue(context, current, "testType");
  const modules = effectiveIds(context, current, "module");
  const subjectLevels = effectiveIds(context, current, "subjectLevel");
  assertTestTarget(testType, modules, subjectLevels);
  const [uid, id] = (testType ?? "MODULE") === "MODULE" ? [MODULE, modules[0]] : [SUBJECT_LEVEL, subjectLevels[0]];
  if (!await exists(context, uid, id)) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The test target does not exist.");
  assertDuration(effectiveValue(context, current, "durationSeconds"));
}

async function checkPassage(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") {
    const query = context.strapi.db.query(LMS_ONLINE_TEST_QUESTION_UID as UID.ContentType);
    if (current && await query.findOne({ where: { passage: { documentId: current.documentId } } })) {
      throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "A question still uses this passage.");
    }
    return;
  }
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const tests = effectiveIds(context, current, "onlineTest");
  if (tests.length !== 1 || !await exists(context, LMS_ONLINE_TEST_UID, tests[0])) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A passage needs its test.");
  }
}

async function checkQuestion(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const tests = effectiveIds(context, current, "onlineTest");
  if (tests.length !== 1) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A question needs its test.");
  if (current && context.action === "update" && tests[0] !== persistedRelationIds(current.onlineTest)[0]) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "A question keeps its test.");
  }
  const test = await context.strapi.db.query(LMS_ONLINE_TEST_UID as UID.ContentType).findOne({ where: { documentId: tests[0] },
    populate: { subjectLevel: true, module: { populate: { lmsClass: { populate: { subjectLevel: true } } } } } }) as TestScope | null;
  if (!test) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A question needs its test.");
  // Full effective option list, never component pivot rows: a partial write is checked against the persisted other side.
  assertOptions(effectiveValue(context, current, "answerMode"), effectiveValue(context, current, "options"));
  const passages = effectiveIds(context, current, "passage");
  if (passages.length > 1) throw new LmsDomainError("LMS_RELATION_INPUT_INVALID", "A question has at most one passage.");
  if (passages.length === 1) {
    const passage = await context.strapi.db.query(LMS_ONLINE_TEST_PASSAGE_UID as UID.ContentType)
      .findOne({ where: { documentId: passages[0] }, populate: { onlineTest: true } }) as LmsRow | null;
    if (!passage || persistedRelationIds(passage.onlineTest)[0] !== test.documentId) {
      throw new LmsDomainError("LMS_RELATION_MISMATCH", "A question passage belongs to the same test.");
    }
  }
  const knowledgePoints = effectiveIds(context, current, "knowledgePoints");
  if (knowledgePoints.length) {
    const subjectLevel = testSubjectLevel(test);
    const rows = await context.strapi.db.query(KNOWLEDGE_POINT as UID.ContentType)
      .findMany({ where: { documentId: { $in: knowledgePoints } }, populate: { subjectLevel: true } }) as LmsRow[];
    if (!subjectLevel || rows.length !== knowledgePoints.length || rows.some((row) => persistedRelationIds(row.subjectLevel)[0] !== subjectLevel)) {
      throw new LmsDomainError("LMS_RELATION_MISMATCH", "Every knowledge point belongs to the test subject-level.");
    }
  }
}

/** Module side: module tests keep their module, and a module with tests cannot be deleted. */
async function guardModuleTests(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseWithChildren(current, ["onlineTests"]);
  if (CONTENT_ACTIONS.has(context.action)) keepChildren(context, current, ["onlineTests"]);
}

export const onlineTestRules: readonly LmsDocumentRule[] = [
  { uid: LMS_ONLINE_TEST_UID, actions: LMS_WRITE_ACTIONS, check: checkOnlineTest },
  { uid: LMS_ONLINE_TEST_PASSAGE_UID, actions: LMS_WRITE_ACTIONS, check: checkPassage },
  { uid: LMS_ONLINE_TEST_QUESTION_UID, actions: LMS_WRITE_ACTIONS, check: checkQuestion },
  { uid: MODULE, actions: LMS_WRITE_ACTIONS, check: guardModuleTests },
];
