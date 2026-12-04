import type { Core, UID } from "@strapi/strapi";
import { LMS_EXAM_ATTEMPT_TOKEN_UID, LMS_ONLINE_TEST_ASSIGNMENT_UID, LMS_ONLINE_TEST_ATTEMPT_UID, attemptDefinitionLifecycle, attemptRules, refuseExamTokenWrite, examTokenDatabaseWrite, assignmentDeliveryDatabaseWrite } from "./model/attempt";
import { examTokenRelationWriteInProgress } from "./exam/capability";
import { registerDefinitionLocks } from "./attempts/definition-lock";
import { classRules } from "./model/class";
import { contentRules } from "./model/content";
import { onlineTestRules } from "./model/online-test";
import { LMS_EVENT_LOG_UID, peopleRules, refuseEventLogDatabaseWrite, registerLearnerProfileSerialization } from "./model/people";
import { practiceRules, registerPracticeMastery } from "./model/practice";
import { referenceRules } from "./model/reference";
import { registerTimetableSerialization, timetableRules } from "./model/timetable";
import { familyRules, registerFamilySerialization } from "./model/family";
import { LMS_WRITING_SUBMISSION_UID, assertAdvisoryRelationRestated, writingReleaseLifecycle, writingRules } from "./model/writing";
import { advisoryRelationWriteInProgress } from "./writing/feedback-authority";
import { reviewedWritingRelationWriteInProgress } from "./writing/transitions";
import { LMS_WRITE_ACTIONS, LmsDomainError, loadCurrentLmsRow, type LmsDocumentRule, type LmsRuleContext, type LmsRow } from "./model/rules";

// Resolve the framework's own error class without adding a second dependency.
const { errors } = require(require.resolve("@strapi/utils", { paths: [require.resolve("@strapi/strapi")] })) as {
  errors: { ValidationError: new (message: string, details: { code: string }) => Error };
};

function validationError(error: unknown): unknown {
  if (error instanceof LmsDomainError) return new errors.ValidationError(`${error.code}: ${error.message}`, { code: error.code });
  if (error && typeof error === "object") {
    const driver = error as { code?: string; constraint?: string; message?: string; cause?: unknown; original?: unknown };
    if ((driver.code === "23505" && driver.constraint?.startsWith("lms_"))
      || /UNIQUE constraint failed: (?:[\w]+\.)?lms_/.test(driver.message ?? "")) {
      return validationError(new LmsDomainError("LMS_DUPLICATE_KEY", "An LMS reference key already exists."));
    }
    for (const nested of [driver.cause, driver.original]) {
      if (nested && nested !== error) {
        const translated = validationError(nested);
        if (translated !== nested) return translated;
      }
    }
  }
  return error;
}

export function registerLmsModel(strapi: Core.Strapi): void {
  // Mount the Tutor router's static counts path before the Student identifier matcher.
  const writingApi = strapi.api?.("lms-writing-submission");
  if (writingApi?.routes && !Array.isArray(writingApi.routes)) {
    const { "tutor-writing": tutorWriting, ...remaining } = writingApi.routes;
    if (tutorWriting) writingApi.routes = { "tutor-writing": tutorWriting, ...remaining };
  }
  // Storage-only text custom fields (record F-01), always registered and before content types are validated; no admin
  // input component, editor or package. A runtime without the custom-field registry cannot load these schemas at all.
  strapi.customFields?.register([
    { name: "math-markdown", type: "text" },
    { name: "math-markdown-inline", type: "text" },
  ]);
  // Several rules may guard one UID (its own rule and parent-side guards); each runs in order.
  const rules = new Map<string, LmsDocumentRule[]>();
  for (const rule of [...referenceRules, ...classRules, ...contentRules, ...writingRules, ...onlineTestRules, ...attemptRules, ...practiceRules, ...peopleRules, ...timetableRules, ...familyRules]) rules.set(rule.uid, [...rules.get(rule.uid) ?? [], rule]);
  const applicable = (uid: string, action: string) => (rules.get(uid) ?? []).filter((rule) => rule.actions.some((name) => name === action));
  // Outermost: a practice-attempt create, its rules and its mastery application share one transaction, and a
  // learner-profile create takes its per-user lock before the one-profile rule reads.
  registerPracticeMastery(strapi);
  registerLearnerProfileSerialization(strapi);
  registerTimetableSerialization(strapi);
  registerFamilySerialization(strapi);
  strapi.documents.use(async (context, next) => {
    if (!rules.has(context.uid) || !LMS_WRITE_ACTIONS.some((action) => action === context.action)) return next();
    try {
      const matching = applicable(context.uid, context.action);
      if (matching.length) {
        const write = { ...context, strapi } as LmsRuleContext;
        const current = await loadCurrentLmsRow(write);
        for (const rule of matching) await rule.check(write, current);
      }
      return await next();
    } catch (error) {
      throw validationError(error);
    }
  });

  const bulkGuard = async (event: { action: string; model: { uid: string }; params: { where?: Record<string, unknown>; data?: Record<string, unknown> } }) => {
    try {
      const where = event.params.where;
      const keys = Object.keys(where ?? {});
      const key = keys[0];
      if (!where || keys.length !== 1 || !["id", "documentId"].includes(key)
        || !(typeof where[key] === "string" || typeof where[key] === "number")) {
        throw new LmsDomainError("LMS_BULK_WRITE_FORBIDDEN", "Bulk writes require one existing row.");
      }
      const rows = await strapi.db.query(event.model.uid as UID.ContentType).findMany({ where, populate: true, limit: 2 }) as LmsRow[];
      if (rows.length !== 1) throw new LmsDomainError("LMS_BULK_WRITE_FORBIDDEN", "Bulk writes require one existing row.");
      const action = event.action === "beforeDeleteMany" ? "delete" : event.action === "beforeUpdateMany" ? "update" : "create";
      if (action === "create") throw new LmsDomainError("LMS_BULK_WRITE_FORBIDDEN", "Bulk creates are not supported.");
      const write: LmsRuleContext = { strapi, uid: event.model.uid, action, params: { documentId: rows[0].documentId, data: event.params.data } };
      for (const rule of applicable(event.model.uid, action)) await rule.check(write, rows[0]);
    } catch (error) {
      throw validationError(error);
    }
  };
  // Definition locks wrap the write below the rule middleware, so an existing rule refusal keeps its code; bulk writes
  // run the generic bulk guard before the freeze check for the same reason (the guard runs again in its lifecycle).
  registerDefinitionLocks(strapi, validationError, async (uid, action, input) => {
    if (!rules.has(uid)) return;
    await bulkGuard({ action: `before${action.charAt(0).toUpperCase()}${action.slice(1)}`, model: { uid }, params: input as never });
  });
  // Release guard below the Document Service: no database write may set a release field (D-14).
  const releaseGuard = async (event: { params: { data?: Record<string, unknown> } }) => {
    try { await writingReleaseLifecycle(event); } catch (error) { throw validationError(error); }
  };
  const tokenGuard = async (event: Parameters<typeof examTokenDatabaseWrite>[1]) => {
    try { await examTokenDatabaseWrite(strapi, event); } catch (error) { throw validationError(error); }
  };
  strapi.db.lifecycles.subscribe({
    models: [LMS_ONLINE_TEST_ATTEMPT_UID],
    beforeCreate: async (event) => {
      try { await attemptDefinitionLifecycle(strapi, event); } catch (error) { throw validationError(error); }
    },
    beforeCreateMany: async (event) => {
      try { await attemptDefinitionLifecycle(strapi, event); } catch (error) { throw validationError(error); }
    },
  });
  strapi.db.lifecycles.subscribe({
    models: [LMS_EXAM_ATTEMPT_TOKEN_UID],
    beforeCreate: tokenGuard, beforeUpdate: tokenGuard, beforeDelete: tokenGuard,
    beforeCreateMany: tokenGuard, beforeUpdateMany: tokenGuard, beforeDeleteMany: tokenGuard,
  });
  const deliveryGuard = async (event: Parameters<typeof assignmentDeliveryDatabaseWrite>[1]) => {
    try { await assignmentDeliveryDatabaseWrite(strapi, event); } catch (error) { throw validationError(error); }
  };
  strapi.db.lifecycles.subscribe({
    models: [LMS_ONLINE_TEST_ASSIGNMENT_UID],
    beforeCreate: deliveryGuard, beforeUpdate: deliveryGuard, beforeCreateMany: deliveryGuard, beforeUpdateMany: deliveryGuard,
  });
  registerExamTokenRelationGuard(strapi, validationError);
  registerAdvisoryRelationGuard(strapi, validationError);
  strapi.db.lifecycles.subscribe({
    models: [LMS_WRITING_SUBMISSION_UID],
    beforeCreate: releaseGuard,
    beforeUpdate: releaseGuard,
    beforeCreateMany: releaseGuard,
    beforeUpdateMany: releaseGuard,
  });
  // The event log is append-only below the Document Service too; subscribed before the generic bulk guard so its
  // own refusal code wins for bulk writes.
  const eventGuard = (action: string) => async () => {
    try { refuseEventLogDatabaseWrite(action); } catch (error) { throw validationError(error); }
  };
  strapi.db.lifecycles.subscribe({
    models: [LMS_EVENT_LOG_UID],
    beforeCreate: eventGuard("beforeCreate"), beforeUpdate: eventGuard("update"), beforeDelete: eventGuard("delete"),
    beforeCreateMany: eventGuard("createMany"), beforeUpdateMany: eventGuard("update"), beforeDeleteMany: eventGuard("delete"),
  });
  strapi.db.lifecycles.subscribe({
    models: [...rules.keys()],
    beforeCreateMany: bulkGuard,
    beforeUpdateMany: bulkGuard,
    beforeDeleteMany: bulkGuard,
  });
}

/** Relation-only writes must not detach or rebind an issued token below its lifecycle. */
function registerExamTokenRelationGuard(strapi: Core.Strapi, translate: (error: unknown) => unknown): void {
  const manager = strapi.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  if (!manager) return;
  for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    const original = manager[method];
    manager[method] = async function (uid, id, data, ...rest) {
      if (uid === LMS_EXAM_ATTEMPT_TOKEN_UID && (method === "deleteRelations" || !examTokenRelationWriteInProgress(strapi, id, data))) {
        try { refuseExamTokenWrite(); } catch (error) { throw translate(error); }
      }
      return original.call(this, uid, id, data, ...rest);
    };
  }
}

const advisoryRelationGuarded = Symbol.for("idambox.lms.advisory-relation-guard");

/**
 * Relation-only writes do not reach the submission lifecycle, so an aiDraftJob link or unlink below the Document
 * Service is checked here: it passes only inside an already consumed trusted write of the same row (the feedback
 * service's advisory capability or the human reset), and otherwise may only restate the current link.
 */
function registerAdvisoryRelationGuard(strapi: Core.Strapi, translate: (error: unknown) => unknown): void {
  const manager = strapi.db.entityManager as unknown as Record<string | symbol, unknown> | undefined;
  // No entity manager means no relation-write path to guard (only in hosts without a database layer).
  if (!manager || manager[advisoryRelationGuarded]) return;
  manager[advisoryRelationGuarded] = true;
  for (const method of ["attachRelations", "updateRelations"]) {
    const original = manager[method] as (...args: unknown[]) => Promise<unknown>;
    manager[method] = async function (this: unknown, uid: unknown, id: unknown, data: unknown, ...rest: unknown[]) {
      const value = data && typeof data === "object" ? (data as Record<string, unknown>).aiDraftJob : undefined;
      if (uid === LMS_WRITING_SUBMISSION_UID && value !== undefined
        && !advisoryRelationWriteInProgress(strapi, id) && !reviewedWritingRelationWriteInProgress(strapi, id)) {
        const row = await strapi.db.query(LMS_WRITING_SUBMISSION_UID).findOne({ where: { id }, populate: { aiDraftJob: true } }) as LmsRow | null;
        try { assertAdvisoryRelationRestated((row?.aiDraftJob as LmsRow | null | undefined)?.id, value); } catch (error) { throw translate(error); }
      }
      return original.call(this, uid, id, data, ...rest);
    };
  }
}
