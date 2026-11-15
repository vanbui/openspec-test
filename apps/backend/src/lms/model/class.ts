import type { UID } from "@strapi/strapi";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";

export const LMS_CLASS_UID = "api::lms-class.lms-class";
export const LMS_MODULE_UID = "api::lms-module.lms-module";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const ACADEMIC_PERIOD = "api::lms-academic-period.lms-academic-period";

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);

function effective(context: LmsRuleContext, current: LmsRow | null, attribute: string): string[] {
  return effectiveRelationIds(persistedRelationIds(current?.[attribute]), context.params.data?.[attribute]);
}

function effectiveValue(context: LmsRuleContext, current: LmsRow | null, field: string): unknown {
  const value = context.params.data?.[field];
  return value === undefined ? current?.[field] : value;
}

async function requiredParent(context: LmsRuleContext, current: LmsRow | null, attribute: string, uid: string): Promise<void> {
  const ids = effective(context, current, attribute);
  if (ids.length !== 1 || !await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { documentId: ids[0] } })) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A required parent is missing.");
  }
}

function dateWindow(context: LmsRuleContext, current: LmsRow | null): void {
  const start = effectiveValue(context, current, "startDate");
  const end = effectiveValue(context, current, "endDate");
  if (start == null || end == null) return;
  const from = new Date(start as string).getTime(), to = new Date(end as string).getTime();
  if (Number.isNaN(from) || Number.isNaN(to) || from > to) {
    throw new LmsDomainError("LMS_FIELD_INVALID", "The start date must not be after the end date.");
  }
}

/** A parent-side edit may add children but never remove one, since each child needs exactly one parent. */
function keepChildren(context: LmsRuleContext, current: LmsRow | null, attribute: string): void {
  if (!current || context.params.data?.[attribute] === undefined) return;
  const after = new Set(effective(context, current, attribute));
  if (persistedRelationIds(current[attribute]).some((id) => !after.has(id))) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A child record cannot lose its required parent.");
  }
}

function refuseWithChildren(current: LmsRow | null, attribute: string): void {
  if (current && persistedRelationIds(current[attribute]).length > 0) {
    throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
  }
}

async function checkClass(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseWithChildren(current, "modules");
  if (!CONTENT_ACTIONS.has(context.action)) return;
  await requiredParent(context, current, "subjectLevel", SUBJECT_LEVEL);
  await requiredParent(context, current, "academicPeriod", ACADEMIC_PERIOD);
  const tutors = new Set(effective(context, current, "tutors"));
  if (effective(context, current, "students").some((id) => tutors.has(id))) {
    throw new LmsDomainError("LMS_MEMBERSHIP_CONFLICT", "A person cannot be both a Student and a Tutor of one class.");
  }
  dateWindow(context, current);
  keepChildren(context, current, "modules");
}

async function checkModule(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  await requiredParent(context, current, "lmsClass", LMS_CLASS_UID);
  const moduleType = effectiveValue(context, current, "moduleType") ?? "LESSON";
  if (effectiveValue(context, current, "assessmentType") != null && moduleType !== "TEST") {
    throw new LmsDomainError("LMS_FIELD_INVALID", "Only a TEST module has an assessment type.");
  }
  dateWindow(context, current);
}

/** Parent-side guard: subject-level and academic period keep every class they own, and cannot be deleted under one. */
async function guardClassParent(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseWithChildren(current, "classes");
  if (CONTENT_ACTIONS.has(context.action)) keepChildren(context, current, "classes");
}

export const classRules: readonly LmsDocumentRule[] = [
  { uid: LMS_CLASS_UID, actions: LMS_WRITE_ACTIONS, check: checkClass },
  { uid: LMS_MODULE_UID, actions: LMS_WRITE_ACTIONS, check: checkModule },
  { uid: SUBJECT_LEVEL, actions: LMS_WRITE_ACTIONS, check: guardClassParent },
  { uid: ACADEMIC_PERIOD, actions: LMS_WRITE_ACTIONS, check: guardClassParent },
];
