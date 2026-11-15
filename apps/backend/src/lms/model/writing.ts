import { consumeReviewedWritingDatabaseWrite, isReviewedWritingDocumentWrite } from "../writing/transitions";
import { ADVISORY_FIELDS, consumeAdvisoryDatabaseWrite, isAdvisoryDocumentWrite } from "../writing/feedback-authority";
import type { UID } from "@strapi/strapi";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";

export const LMS_WRITING_HOMEWORK_UID = "api::lms-writing-homework.lms-writing-homework";
export const LMS_WRITING_SUBMISSION_UID = "api::lms-writing-submission.lms-writing-submission";
export const LMS_CRITERION_UID = "api::lms-criterion.lms-criterion";
const USER = "api::idambox-user.idambox-user";
const MODULE = "api::lms-module.lms-module";

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);

function releaseRefused(): never {
  throw new LmsDomainError("LMS_RELEASE_WRITE_FORBIDDEN", "A mark can only be released by the publish operation.");
}

/** Pure: does a database-level relation value link at least one row? Empty and disconnect-only inputs link none. */
export function linksRelation(value: unknown): boolean {
  if (value == null) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") {
    const input = value as Record<string, unknown>;
    if ("set" in input || "connect" in input || "disconnect" in input) {
      return ["set", "connect"].some((key) => linksRelation(input[key]));
    }
    return true;
  }
  return true;
}

/**
 * Pure database-level release guard: data may restate an unreleased state, never set one.
 * No role, caller or bypass exists in this phase (D-14).
 */
export function assertNoReleaseData(data: Record<string, unknown> | undefined): void {
  if (!data) return;
  if (data.published !== undefined && data.published !== false) releaseRefused();
  if (data.releasedAt !== undefined && data.releasedAt !== null) releaseRefused();
  if (linksRelation(data.publishedBy)) releaseRefused();
}

/** Pure Document Service release guard over the effective state after the write. */
export function assertUnreleasedEffectiveState(current: LmsRow | null, data: Record<string, unknown> | undefined): void {
  const value = (field: string) => data?.[field] === undefined ? current?.[field] : data[field];
  if ((value("published") ?? false) !== false) releaseRefused();
  if (value("releasedAt") != null) releaseRefused();
  let publishers: string[];
  try {
    publishers = effectiveRelationIds(persistedRelationIds(current?.publishedBy), data?.publishedBy);
  } catch {
    return releaseRefused();
  }
  if (publishers.length) releaseRefused();
}

function advisoryRefused(): never {
  throw new LmsDomainError("LMS_ADVISORY_WRITE_FORBIDDEN", "Writing feedback suggestions are written only by the feedback service.");
}

function sameAdvisoryValue(field: string, before: unknown, after: unknown): boolean {
  if (before == null || after == null) return before == null && after == null;
  if (field === "aiRequestedAt") return Date.parse(String(before)) === Date.parse(String(after));
  return before === after;
}

/**
 * Pure Document Service advisory guard: outside a trusted purpose a create leaves every advisory field empty and an
 * update may only restate the current values. Only the feedback service's single-use capability may change them.
 */
export function assertAdvisoryUnchanged(current: LmsRow | null, data: Record<string, unknown> | undefined): void {
  if (!data) return;
  for (const field of ADVISORY_FIELDS) {
    if (data[field] === undefined) continue;
    if (field === "aiDraftJob") {
      const before = persistedRelationIds(current?.aiDraftJob);
      let after: string[];
      try { after = effectiveRelationIds(before, data.aiDraftJob); } catch { return advisoryRefused(); }
      if (after.length !== before.length || after.some((id, index) => id !== before[index])) advisoryRefused();
    } else if (!sameAdvisoryValue(field, current?.[field], data[field])) advisoryRefused();
  }
}

/** Database relation input → target ids; undefined when it is not a plain restatement (connect/disconnect). */
function relationTargetIds(value: unknown): number[] | undefined {
  if (value == null) return [];
  if (typeof value === "number") return [value];
  if (Array.isArray(value)) {
    const ids = value.map(entry => relationTargetIds(entry));
    return ids.some(id => id === undefined || id.length !== 1) ? undefined : ids.flat() as number[];
  }
  if (typeof value === "object") {
    const input = value as Record<string, unknown>;
    if ("connect" in input || "disconnect" in input) return undefined;
    if ("set" in input) return relationTargetIds(input.set);
    if (typeof input.id === "number" && Object.keys(input).length === 1) return [input.id];
  }
  return undefined;
}

/** A relation-level aiDraftJob write outside a trusted purpose may only restate the current link. */
export function assertAdvisoryRelationRestated(currentJobId: number | undefined, value: unknown): void {
  const ids = relationTargetIds(value);
  if (!ids || ids.length !== (currentJobId ? 1 : 0) || (currentJobId && ids[0] !== currentJobId)) advisoryRefused();
}

/** Database-level advisory guard for writes outside a trusted purpose, single or bulk. */
async function assertNoAdvisoryDatabaseChange(event: {
  action?: string; params: { where?: Record<string, unknown>; data?: unknown };
}): Promise<void> {
  const entries = (Array.isArray(event.params.data) ? event.params.data : [event.params.data])
    .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === "object");
  if (!entries.some(entry => ADVISORY_FIELDS.some(field => entry[field] !== undefined))) return;
  if (event.action === "beforeCreate" || event.action === "beforeCreateMany") {
    for (const entry of entries) for (const field of ADVISORY_FIELDS) {
      if (entry[field] === undefined) continue;
      if (field === "aiDraftJob" ? relationTargetIds(entry[field])?.length !== 0 : entry[field] !== null) advisoryRefused();
    }
    return;
  }
  if (typeof strapi === "undefined") return advisoryRefused();
  const rows = await strapi.db.query(LMS_WRITING_SUBMISSION_UID).findMany({ where: event.params.where, populate: { aiDraftJob: true } }) as LmsRow[];
  for (const row of rows) for (const entry of entries) for (const field of ADVISORY_FIELDS) {
    if (entry[field] === undefined) continue;
    if (field === "aiDraftJob") {
      const ids = relationTargetIds(entry[field]);
      const current = (row.aiDraftJob as LmsRow | null)?.id;
      if (!ids || ids.length !== (current ? 1 : 0) || (current && ids[0] !== current)) advisoryRefused();
    } else if (!sameAdvisoryValue(field, row[field], entry[field])) advisoryRefused();
  }
}

async function requiredOne(context: LmsRuleContext, current: LmsRow | null, attribute: string, uid: string): Promise<string> {
  const ids = effectiveRelationIds(persistedRelationIds(current?.[attribute]), context.params.data?.[attribute]);
  if (ids.length !== 1 || !await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { documentId: ids[0] } })) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A required relation is missing.");
  }
  return ids[0];
}

function invalidField(message: string): never {
  throw new LmsDomainError("LMS_FIELD_INVALID", message);
}

/** Pure: at least one tier, each with an integer points value and a non-empty description. */
export function assertValidTiers(tiers: unknown): void {
  if (!Array.isArray(tiers) || tiers.length === 0) return invalidField("A criterion needs at least one tier.");
  for (const tier of tiers) {
    const value = tier && typeof tier === "object" ? tier as Record<string, unknown> : {};
    if (!Number.isInteger(value.points) || typeof value.description !== "string" || !value.description.trim()) {
      invalidField("Every tier needs points and a description.");
    }
  }
}

/** Pure: SUBMITTED needs submittedAt; DRAFT needs it empty. */
export function assertSubmissionStatus(status: unknown, submittedAt: unknown): void {
  const value = status ?? "DRAFT";
  if (value === "SUBMITTED" && submittedAt == null) invalidField("A submitted writing needs its submission time.");
  if (value === "DRAFT" && submittedAt != null) invalidField("A draft has no submission time.");
  if (value !== "SUBMITTED" && value !== "DRAFT") invalidField("Unknown submission status.");
}

/** Pure: a final score, when set, is an integer of at least 0 (rubric totals vary, so no upper bound). */
export function assertFinalScore(score: unknown): void {
  if (score != null && (!Number.isInteger(score) || (score as number) < 0)) invalidField("The final score must be a whole number of at least 0.");
}

/** Pure: start must not be after end when both are set. */
export function assertOrderedWindow(start: unknown, end: unknown): void {
  if (start == null || end == null) return;
  const from = new Date(start as string).getTime(), to = new Date(end as string).getTime();
  if (Number.isNaN(from) || Number.isNaN(to) || from > to) invalidField("The start date must not be after the end date.");
}

function effectiveValue(context: LmsRuleContext, current: LmsRow | null, field: string): unknown {
  const value = context.params.data?.[field];
  return value === undefined ? current?.[field] : value;
}

async function checkSubmission(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const reviewed = isReviewedWritingDocumentWrite(context, current);
  if (!reviewed) assertUnreleasedEffectiveState(current, context.params.data);
  if (!reviewed && !isAdvisoryDocumentWrite(context, current)) assertAdvisoryUnchanged(current, context.params.data);
  for (const [attribute, uid] of [["student", USER], ["writingHomework", LMS_WRITING_HOMEWORK_UID]] as const) {
    const id = await requiredOne(context, current, attribute, uid);
    if (current && context.action === "update" && id !== persistedRelationIds(current[attribute])[0]) {
      throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "A submission keeps its Student and homework.");
    }
  }
  assertSubmissionStatus(effectiveValue(context, current, "submissionStatus"), effectiveValue(context, current, "submittedAt"));
  assertFinalScore(effectiveValue(context, current, "finalScore"));
}

/** A parent-side edit may add children but never remove one, since each child needs exactly one parent. */
function keepChildren(context: LmsRuleContext, current: LmsRow | null, attribute: string): void {
  if (!current || context.params.data?.[attribute] === undefined) return;
  const after = new Set(effectiveRelationIds(persistedRelationIds(current[attribute]), context.params.data[attribute]));
  if (persistedRelationIds(current[attribute]).some((id) => !after.has(id))) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A child record cannot lose its required parent.");
  }
}

function refuseWithChildren(current: LmsRow | null, attribute: string): void {
  if (current && persistedRelationIds(current[attribute]).length > 0) {
    throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
  }
}

async function checkHomework(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseWithChildren(current, "submissions");
  if (!CONTENT_ACTIONS.has(context.action)) return;
  await requiredOne(context, current, "module", MODULE);
  assertOrderedWindow(effectiveValue(context, current, "startDate"), effectiveValue(context, current, "endDate"));
  keepChildren(context, current, "submissions");
}

async function checkCriterion(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const tiers = context.params.data?.tiers;
  // The full effective component list: a create or a tiers write replaces it; an untouched list stays as persisted.
  if (!current || tiers !== undefined) assertValidTiers(tiers);
}

/** Module side: writing homeworks keep their module, and a module with homeworks cannot be deleted. */
async function guardModuleHomeworks(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseWithChildren(current, "writingHomeworks");
  if (CONTENT_ACTIONS.has(context.action)) keepChildren(context, current, "writingHomeworks");
}

/** Database lifecycle guard for every create and update of a submission, single or bulk. */
export async function writingReleaseLifecycle(event: {
  action?: string; model?: unknown; params: { where?: Record<string, unknown>; data?: Record<string, unknown> };
}): Promise<void> {
  if (await consumeReviewedWritingDatabaseWrite(event)) return;
  if (await consumeAdvisoryDatabaseWrite(event)) return;
  assertNoReleaseData(event.params.data);
  await assertNoAdvisoryDatabaseChange(event);
  // The framework supplies the current instance globally to its database lifecycle handlers.
  // Check metadata identity before using it; a capability from another instance cannot authorize this write.
  if (event.action === "beforeUpdate" || event.action === "beforeUpdateMany") {
    if (typeof strapi === "undefined") return;
    if (event.model !== strapi.db.metadata.get(LMS_WRITING_SUBMISSION_UID)) return releaseRefused();
    const rows = await strapi.db.query(LMS_WRITING_SUBMISSION_UID).findMany({ where: event.params.where, populate: { publishedBy: true } }) as LmsRow[];
    for (const row of rows) assertUnreleasedEffectiveState(row, undefined);
  }
}

export const writingRules: readonly LmsDocumentRule[] = [
  { uid: LMS_WRITING_SUBMISSION_UID, actions: LMS_WRITE_ACTIONS, check: checkSubmission },
  { uid: LMS_WRITING_HOMEWORK_UID, actions: LMS_WRITE_ACTIONS, check: checkHomework },
  { uid: LMS_CRITERION_UID, actions: LMS_WRITE_ACTIONS, check: checkCriterion },
  { uid: MODULE, actions: LMS_WRITE_ACTIONS, check: guardModuleHomeworks },
];
