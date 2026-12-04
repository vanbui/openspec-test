import { fenceWritingFeedbackJob } from "./feedback-jobs";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import type { AcademicContext } from "../http/academic";
import { validateLmsInput } from "../http/schemas";
import { admittedFunctionApiGrants } from "../../platform/function-api-gate";
import { lmsScopeDecision } from "../../policies/lms-record-scope";
import { appendLmsEvent } from "../audit/event-log";
import { projectForCaller } from "../scope/projection";
import type { LmsRuleContext, LmsRow } from "../model/rules";

const USER = "api::idambox-user.idambox-user";
const CLASS = "api::lms-class.lms-class";
const MODULE = "api::lms-module.lms-module";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission";
const MARK_FIELDS = ["tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt"];
const RELEASE_FIELDS = ["published", "releasedAt", "publishedBy"];
const ADVISORY_FIELDS = ["aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric", "aiRequestedAt", "aiDraftJob"];
// lms-phase-17-amend-published-mark (A1): the released mark version.
const VERSION_FIELDS = ["markVersion", "amendedAt", "amendmentNote"];
const RESET_FIELDS = [...RELEASE_FIELDS, ...MARK_FIELDS, ...ADVISORY_FIELDS, ...VERSION_FIELDS];
const PUBLISH_FIELDS = [...RELEASE_FIELDS, "markVersion"];
const AMEND_FIELDS = [...MARK_FIELDS, "releasedAt", "publishedBy", ...VERSION_FIELDS];
type Row = LmsRow;
type Action = "marking" | "publish" | "reset" | "amend";
type Rubric = { criterionId: string; points: number }[];
type Input = { expectedUpdatedAt: string; tutorFeedback?: string; tutorCorrection?: string; tutorRubric?: Rubric; finalScore?: number; amendmentNote?: string };
const populate = { student: true, publishedBy: true, aiDraftJob: true, writingHomework: { populate: {
  module: { populate: { lmsClass: true } }, criteria: { populate: { tiers: true } },
} } };
const authority = Symbol("lms-reviewed-writing-transition");
type Capability = {
  authority: symbol; action: Action; host: Core.Strapi; trx: Knex.Transaction; target: Row; actor: Row;
  revision: unknown; data: Record<string, unknown>; fields: Readonly<Record<string, unknown>>; active: boolean; consumed: boolean;
};
const transition = new AsyncLocalStorage<Capability>();
const fail = (status = 403): never => {
  throw Object.assign(new Error(status === 409 ? "The writing revision or transition is no longer valid." : "LMS record access is denied."),
    { status, name: status === 409 ? "ConflictError" : "ForbiddenError", expose: true });
};
const relation = (row: Row, field: string) => row[field] as Row | null;
const read = (host: Core.Strapi, uid: string, documentId: string, relations?: Record<string, unknown>) =>
  host.db.query(uid as UID.ContentType).findOne({ where: { documentId }, ...(relations ? { populate: relations } : {}) }) as Promise<Row | null>;

/** The document guard can recognize only this exact in-flight business write. */
export function isReviewedWritingDocumentWrite(context: LmsRuleContext, current: Row | null): boolean {
  const cap = transition.getStore();
  return !!cap && cap.authority === authority && cap.active && !cap.consumed && context.strapi === cap.host
    && context.uid === SUBMISSION && context.action === "update" && current?.documentId === cap.target.documentId
    && current.updatedAt === cap.revision && context.params.data === cap.data;
}

/** The lifecycle consumes a single exact database write, bound to instance, transaction, target and actor. */
export async function consumeReviewedWritingDatabaseWrite(event: {
  action?: string; model?: unknown; params: { where?: Record<string, unknown>; data?: Record<string, unknown> };
}): Promise<boolean> {
  const cap = transition.getStore();
  if (!cap || !cap.active || cap.consumed || cap.authority !== authority || event.action !== "beforeUpdate"
    || event.model !== cap.host.db.metadata.get(SUBMISSION) || event.params.data !== cap.data
    || Object.keys(event.params.where ?? {}).length !== 1 || event.params.where?.id !== cap.target.id
    || !cap.host.db.inTransaction()) return false;
  const transactionObject = await cap.host.db.transaction();
  if (transactionObject.get() !== cap.trx) return false;
  const allowed = cap.action === "reset" ? RESET_FIELDS : cap.action === "publish" ? PUBLISH_FIELDS : cap.action === "amend" ? AMEND_FIELDS : MARK_FIELDS;
  // The framework timestamp subscriber adds updatedAt before the guard runs.
  const actualFields = Object.keys(cap.data).filter(key => key !== "updatedAt");
  if (actualFields.length !== Object.keys(cap.fields).length
    || actualFields.some(key => !allowed.includes(key) || cap.data[key] !== cap.fields[key])) return false;
  if (cap.data.published === true && cap.data.publishedBy !== cap.actor.id) return false;
  const current = await read(cap.host, SUBMISSION, cap.target.documentId);
  if (!current || current.id !== cap.target.id || String(current.updatedAt) !== String(cap.revision)) return false;
  cap.data.updatedAt = new Date(Math.max(Date.now(), Date.parse(String(cap.revision)) + 1));
  cap.consumed = true;
  return true;
}

/** Relation-level writes inside the already consumed reviewed transition of the same target (reset unlinks aiDraftJob). */
export function reviewedWritingRelationWriteInProgress(host: unknown, id: unknown): boolean {
  const cap = transition.getStore();
  return !!cap && cap.authority === authority && cap.active && cap.consumed && cap.host === host && cap.target.id === id;
}

async function lock(host: Core.Strapi, trx: Knex.Transaction, uid: string, row: Row, links: string[] = []) {
  const metadata = host.db.metadata.get(uid as UID.ContentType);
  if (host.db.dialect.client === "postgres") {
    const query = trx(metadata.tableName).where({ id: row.id }).first("id");
    await (uid === USER ? query.forNoKeyUpdate() : query.forUpdate());
    for (const attribute of links) {
      const join = (metadata.attributes[attribute] as { joinTable?: { name: string; joinColumn: { name: string } } }).joinTable;
      if (!join) throw new Error("LMS_WRITING_RELATION_METADATA_MISSING");
      await trx(join.name).where(join.joinColumn.name, row.id).forUpdate().select("*");
    }
  } else {
    await trx(metadata.tableName).where({ id: row.id }).update({ id: trx.ref("id") });
  }
}

function validateReviewedMark(row: Row): void {
  const homework = relation(row, "writingHomework");
  const criteria = homework?.criteria as Row[] | undefined;
  let rubric: Rubric;
  try { rubric = JSON.parse(String(row.tutorRubric)) as Rubric; } catch { return fail(409); }
  if (!criteria?.length || !Array.isArray(rubric) || rubric.length !== criteria.length || !row.markedAt
    || !Number.isInteger(row.finalScore) || (row.finalScore as number) < 0) return fail(409);
  const seen = new Set<string>();
  let total = 0;
  for (const item of rubric) {
    if (!item || Object.keys(item).length !== 2 || Object.keys(item).some(key => !["criterionId", "points"].includes(key))
      || typeof item.criterionId !== "string" || !Number.isFinite(item.points) || item.points < 0 || seen.has(item.criterionId)) return fail(409);
    const criterion = criteria.find(value => value.documentId === item.criterionId);
    const tiers = criterion?.tiers as { points: number }[] | undefined;
    if (!tiers?.some(tier => tier.points === item.points)) return fail(409);
    seen.add(item.criterionId);
    total += item.points;
  }
  if (!Number.isFinite(total) || row.finalScore !== total) return fail(409);
}

async function serve(host: Core.Strapi, ctx: AcademicContext, action: Action) {
  const params = ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key)));
  const operation = `${action === "marking" ? "PUT" : "POST"}:/api/v1/lms/writing_submissions/{submissionId}/${action}`;
  const operationId = { marking: "update-writing-marking", reset: "reset-writing-submission", publish: "publish-writing-mark", amend: "amend-writing-mark" }[action];
  const input = validateLmsInput(`lms/${operationId}`, {
    params, query: ctx.query, querystring: ctx.querystring, body: ctx.request?.body,
  });
  const admitted = lmsScopeDecision(ctx.state);
  const grants = admittedFunctionApiGrants(ctx.state, "lms", operation);
  if (!admitted || admitted.operation !== operation || !admitted.projection || !admitted.branches.includes("tutor")
    || !grants || grants.registeredSourceService || !grants.explicitRoles.some(role => role.name === "Tutor"
      && role.functions?.some(fn => fn.functionApis?.some(api => api.url === operation)))) return fail();
  const caller = admitted.projection.decision.callerDocumentId;
  const data = (input.body as { data: Input }).data;
  if (data.expectedUpdatedAt.length > 40 || !Number.isFinite(Date.parse(data.expectedUpdatedAt))) return fail(409);
  return host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
    // Acquire SQLite's writer before the first deciding read.
    if (host.db.dialect.client === "sqlite") {
      await trx(host.db.metadata.get(USER).tableName).where({ document_id: caller }).update({ id: trx.ref("id") });
    }
    const actor = await read(host, USER, caller);
    if (!actor || actor.accountStatus !== "active") return fail();
    await lock(host, trx, USER, actor);
    const initial = await read(host, SUBMISSION, admitted.params.submissionId, populate);
    if (!initial) return fail();
    const homework = relation(initial, "writingHomework"), module = homework && relation(homework, "module");
    const lmsClass = module && relation(module, "lmsClass");
    if (!homework || !module || !lmsClass) return fail();
    await lock(host, trx, CLASS, lmsClass, ["tutors", "students"]);
    await lock(host, trx, MODULE, module, ["lmsClass"]);
    await lock(host, trx, HOMEWORK, homework, ["module", "criteria"]);
    // Rubric edits serialize with a release too.
    for (const criterion of [...(homework.criteria as Row[] ?? [])].sort((a, b) => a.id - b.id)) {
      await lock(host, trx, "api::lms-criterion.lms-criterion", criterion);
    }
    await lock(host, trx, SUBMISSION, initial, ["student", "writingHomework"]);
    const current = await read(host, SUBMISSION, initial.documentId, populate);
    const linkedHomework = current && relation(current, "writingHomework");
    const linkedModule = linkedHomework && relation(linkedHomework, "module");
    const linkedClass = linkedModule && relation(linkedModule, "lmsClass");
    if (!current || !relation(current, "student") || linkedHomework?.documentId !== homework.documentId || linkedModule?.documentId !== module.documentId
      || linkedClass?.documentId !== lmsClass.documentId) return fail();
    const activeActor = await read(host, USER, caller);
    if (activeActor?.accountStatus !== "active" || activeActor.id !== actor.id) return fail();
    const member = await host.db.query(CLASS).findOne({ where: { id: lmsClass.id, tutors: { documentId: caller } } });
    // Owner-first: a Tutor never marks, publishes or resets their own submission, even after moving to a class's tutors.
    if (!member || relation(current, "student")!.documentId === caller || current.submissionStatus !== "SUBMITTED") return fail();
    const project = (row: Row) => ({ data: projectForCaller("writing-submission", row, admitted.projection!.decision) });
    if (action === "publish" && current.published === true && current.releasedAt && relation(current, "publishedBy")) return project(current);
    const released = current.published === true || !!current.releasedAt || !!relation(current, "publishedBy");
    const fullyReleased = current.published === true && !!current.releasedAt && !!relation(current, "publishedBy");
    // Marking and publish need unreleased work; an amendment needs a complete release; reset takes either.
    if ((action === "amend" ? !fullyReleased : action !== "reset" && released)
      || new Date(String(current.updatedAt)).toISOString() !== new Date(data.expectedUpdatedAt).toISOString()) return fail(409);
    const now = new Date(Math.max(Date.now(), Date.parse(String(current.updatedAt)) + 1)).toISOString();
    let write: Record<string, unknown>;
    let previous: Record<string, unknown> | undefined;
    if (action === "publish") {
      validateReviewedMark(current);
      write = { published: true, releasedAt: now, publishedBy: actor.id, markVersion: 1 };
    } else if (action === "amend") {
      // The complete new mark, validated exactly as publish validates it; the mark stays released throughout.
      const next = { tutorFeedback: data.tutorFeedback!, tutorCorrection: data.tutorCorrection!, tutorRubric: JSON.stringify(data.tutorRubric), finalScore: data.finalScore! };
      if (!Number.isInteger(next.finalScore)) return fail(409);
      validateReviewedMark({ ...current, ...next, markedAt: now });
      const sameRubric = (() => { try { return JSON.stringify(JSON.parse(String(current.tutorRubric))) === next.tutorRubric; } catch { return false; } })();
      if (current.tutorFeedback === next.tutorFeedback && current.tutorCorrection === next.tutorCorrection && current.finalScore === next.finalScore && sameRubric) return fail(409);
      const version = (Number.isInteger(current.markVersion) && (current.markVersion as number) >= 1 ? current.markVersion as number : 1);
      previous = { version, tutorFeedback: current.tutorFeedback ?? null, tutorCorrection: current.tutorCorrection ?? null,
        tutorRubric: current.tutorRubric ?? null, finalScore: current.finalScore ?? null, amendmentNote: current.amendmentNote ?? null };
      write = { ...next, markedAt: now, releasedAt: now, publishedBy: actor.id, markVersion: version + 1, amendedAt: now, amendmentNote: data.amendmentNote! };
    } else if (action === "reset") {
      await fenceWritingFeedbackJob(host, trx, relation(current, "aiDraftJob"));
      write = Object.fromEntries(RESET_FIELDS.map(field => [field, field === "published" ? false : null]));
    } else {
      write = Object.fromEntries(["tutorFeedback", "tutorCorrection", "finalScore"].filter(key => key in data)
        .map(key => [key, data[key as keyof Input]]));
      if (data.finalScore !== undefined && !Number.isInteger(data.finalScore)) return fail(409);
      if (data.tutorRubric !== undefined) write.tutorRubric = JSON.stringify(data.tutorRubric);
      write.markedAt = now;
    }
    const fields = Object.freeze({ ...write });
    write.updatedAt = now;
    const cap: Capability = { authority, action, host, trx, target: current, actor, revision: current.updatedAt, data: write, fields, active: true, consumed: false };
    try {
      await transition.run(cap, () => host.db.query(SUBMISSION).update({ where: { id: current.id }, data: write }));
      if (!cap.consumed) throw new Error("LMS_WRITING_TRANSITION_NOT_GUARDED");
    } finally { cap.active = false; }
    if (action === "publish" || action === "reset") await appendLmsEvent(host, {
      eventType: action === "reset" ? "RESET" : "PUBLISHED", occurredAt: now, userDocumentId: relation(current, "student")!.documentId,
      actorDocumentId: caller, actorRole: "Tutor", sourceType: "writing-submission", sourceId: current.id,
      sourceDocumentId: current.documentId, dedupeKey: `writing-submission:${current.documentId}:${action === "reset" ? "RESET" : "PUBLISHED"}:${String(current.updatedAt)}`,
      payload: { published: action === "publish", releasedAt: action === "publish" ? now : null },
    });
    // The audit log keeps the version an amendment replaced; no read serves it.
    if (action === "amend") await appendLmsEvent(host, {
      eventType: "AMENDED", occurredAt: now, userDocumentId: relation(current, "student")!.documentId,
      actorDocumentId: caller, actorRole: "Tutor", sourceType: "writing-submission", sourceId: current.id,
      sourceDocumentId: current.documentId, dedupeKey: `writing-submission:${current.documentId}:AMENDED:${String(current.updatedAt)}`,
      payload: { version: (write.markVersion as number), releasedAt: now, previous: previous! },
    });
    const persisted = await read(host, SUBMISSION, current.documentId, populate);
    if (!persisted) return fail();
    return project(persisted);
  });
}

export const updateWritingMarking = (host: Core.Strapi, ctx: AcademicContext) => serve(host, ctx, "marking");
export const publishWritingMark = (host: Core.Strapi, ctx: AcademicContext) => serve(host, ctx, "publish");

export const resetWritingSubmission = (host: Core.Strapi, ctx: AcademicContext) => serve(host, ctx, "reset");
/** lms-phase-17-amend-published-mark, option (a): replace a published mark as a new released version. */
export const amendWritingMark = (host: Core.Strapi, ctx: AcademicContext) => serve(host, ctx, "amend");
