import type { UID } from "@strapi/strapi";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";

const MODULE = "api::lms-module.lms-module";
export const LMS_ANNOUNCEMENT_UID = "api::lms-announcement.lms-announcement";
export const LMS_MATERIAL_UID = "api::lms-material.lms-material";
export const LMS_CLASS_RECORDING_UID = "api::lms-class-recording.lms-class-recording";
export const LMS_HOMEWORK_VIDEO_UID = "api::lms-homework-video.lms-homework-video";
export const ANNOUNCEMENT_AUDIENCES = Object.freeze(["STUDENTS", "TUTORS", "ALL"] as const);

// Module-side relations whose children each need exactly one module. Later plans extend this list.
export const MODULE_CHILD_RELATIONS = Object.freeze(["materials", "classRecordings", "homeworkVideos"] as const);

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);

function effectiveValue(context: LmsRuleContext, current: LmsRow | null, field: string): unknown {
  const value = context.params.data?.[field];
  return value === undefined ? current?.[field] : value;
}

/** Pure: a window is valid unless both ends are set and the start is after the end. */
export function windowIsOrdered(start: unknown, end: unknown): boolean {
  if (start == null || end == null) return true;
  const from = new Date(start as string).getTime(), to = new Date(end as string).getTime();
  return !Number.isNaN(from) && !Number.isNaN(to) && from <= to;
}

/** Pure: only the three stored audience values are accepted. */
export function audienceIsValid(value: unknown): boolean {
  return ANNOUNCEMENT_AUDIENCES.some((audience) => audience === value);
}

async function requireModule(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const ids = effectiveRelationIds(persistedRelationIds(current?.module), context.params.data?.module);
  if (ids.length !== 1 || !await context.strapi.db.query(MODULE as UID.ContentType).findOne({ where: { documentId: ids[0] } })) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "Module content needs its module.");
  }
}

async function checkAnnouncement(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  // An announcement with no class is accepted (record): record scope makes it unreachable for every human caller.
  if (!audienceIsValid(effectiveValue(context, current, "targetAudience"))) {
    throw new LmsDomainError("LMS_FIELD_INVALID", "The announcement audience is invalid.");
  }
  if (!windowIsOrdered(effectiveValue(context, current, "startDate"), effectiveValue(context, current, "endDate"))) {
    throw new LmsDomainError("LMS_FIELD_INVALID", "The start date must not be after the end date.");
  }
}

/** Module side: keep every content child on update, and refuse a delete while any exists. */
async function guardModuleContent(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!current) return;
  for (const relation of MODULE_CHILD_RELATIONS) {
    const before = persistedRelationIds(current[relation]);
    if (context.action === "delete") {
      if (before.length) throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
      continue;
    }
    if (!CONTENT_ACTIONS.has(context.action) || context.params.data?.[relation] === undefined) continue;
    const after = new Set(effectiveRelationIds(before, context.params.data[relation]));
    if (before.some((id) => !after.has(id))) {
      throw new LmsDomainError("LMS_REQUIRED_RELATION", "Module content cannot lose its module.");
    }
  }
}

export const contentRules: readonly LmsDocumentRule[] = [
  { uid: LMS_ANNOUNCEMENT_UID, actions: LMS_WRITE_ACTIONS, check: checkAnnouncement },
  { uid: LMS_MATERIAL_UID, actions: LMS_WRITE_ACTIONS, check: requireModule },
  { uid: LMS_CLASS_RECORDING_UID, actions: LMS_WRITE_ACTIONS, check: requireModule },
  { uid: LMS_HOMEWORK_VIDEO_UID, actions: LMS_WRITE_ACTIONS, check: requireModule },
  { uid: MODULE, actions: LMS_WRITE_ACTIONS, check: guardModuleContent },
];
