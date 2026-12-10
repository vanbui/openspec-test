import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { consumeLifecycleWrite } from "../enrolment/lifecycle";
import { applicantWrite } from "../enrolment/lead-write";
import { successorWrite } from "../enrolment/successors";
import { assertUnmanagedLifecycle, assertDecisionLifecycle } from "./enrolment-lifecycle";
import { insideLmsEventAppend } from "../audit/event-log";
import { consumeEnrolmentApprovalWrite, isEnrolmentApprovalWrite } from "../enrolment/approve";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";

export const LMS_LEARNER_PROFILE_UID = "api::lms-learner-profile.lms-learner-profile";
export const LMS_ENROLMENT_UID = "api::lms-enrolment.lms-enrolment";
export const LMS_EVENT_LOG_UID = "api::lms-event-log.lms-event-log";
export const LMS_IMPORT_PREVIEW_UID = "api::lms-import-preview.lms-import-preview";
const CAMPUS = "api::lms-campus.lms-campus";
const USER = "api::idambox-user.idambox-user";

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);

// The record's stored enumeration values; the schema states the same lists.
const PROFILE_ENUMS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  gender: ["MALE", "FEMALE", "NON_BINARY", "PREFER_NOT_TO_SAY"],
  daySchoolLevel: ["Y1", "Y2", "Y3", "Y4", "Y5", "Y6", "Y7", "Y8", "Y9", "Y10", "Y11", "Y12"],
  enrolmentSource: ["ENROL", "MANUAL"],
});

/** Pure: `points` is a non-negative integer and each enumeration holds a stored value (or null where nullable). */
export function assertLearnerProfileFields(data: Record<string, unknown>): void {
  if (data.points !== undefined && !(Number.isInteger(data.points) && (data.points as number) >= 0)) {
    throw new LmsDomainError("LMS_FIELD_INVALID", "points must be a non-negative integer.");
  }
  for (const [field, values] of Object.entries(PROFILE_ENUMS)) {
    const value = data[field];
    if (value === undefined || (value === null && field !== "enrolmentSource")) continue;
    if (typeof value !== "string" || !values.includes(value)) throw new LmsDomainError("LMS_FIELD_INVALID", `${field} holds an unknown value.`);
  }
}

/**
 * Pure: ordinary writes keep an enrolment PENDING and unlinked (record; D-17). Approval and provisioning happen only
 * through the enrolment approval action, which is admitted before this check; an approved or rejected enrolment is
 * read-only to every other write.
 */
export function assertEnrolmentUnapproved(data: Record<string, unknown>, provisionedAfter: readonly string[]): void {
  if ((data.enrolmentStatus !== undefined && data.enrolmentStatus !== "PENDING") || provisionedAfter.length > 0) {
    throw new LmsDomainError("LMS_ENROLMENT_TRANSITION_FORBIDDEN", "Enrolment status and the provisioned user change only through the enrolment approval action; an approved or rejected enrolment cannot be edited here.");
  }
}

/** Pure: the event log is append-only; only appendLmsEvent's own create is admitted. */
export function assertEventLogWrite(action: string, trusted: boolean): void {
  if (action !== "create" || !trusted) throw new LmsDomainError("LMS_EVENT_LOG_APPEND_ONLY", "The LMS event log is append-only.");
}

export function assertEventSubjectPair(data: Record<string, unknown>): void {
  if ((data.userId == null) !== (data.userDocumentId == null)) {
    throw new LmsDomainError("LMS_FIELD_INVALID", "Event subject columns must be null together.");
  }
}

export function refuseImportPreviewWrite(): never {
  throw new LmsDomainError("LMS_IMPORT_PREVIEW_WRITE_FORBIDDEN", "Import preview writes require the import workflow.");
}

/** A learner profile extends exactly one existing IdamBox User, fixed at create, one profile per user (record; ADR 0010). */
async function checkLearnerProfile(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  assertLearnerProfileFields(context.params.data ?? {});
  const users = effectiveRelationIds(persistedRelationIds(current?.idamboxUser), context.params.data?.idamboxUser);
  if (users.length !== 1 || !await context.strapi.db.query(USER as UID.ContentType).findOne({ where: { documentId: users[0] } })) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A learner profile needs its IdamBox User.");
  }
  if (current && users[0] !== persistedRelationIds(current.idamboxUser)[0]) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "A learner profile cannot move to another user.");
  }
  // The unique index on the link table's user column is the atomic backstop for concurrent creates.
  const profiles = context.strapi.db.query(LMS_LEARNER_PROFILE_UID as UID.ContentType);
  const other = await profiles.findOne({ where: { idamboxUser: { documentId: users[0] }, ...(current ? { documentId: { $ne: current.documentId } } : {}) } });
  if (other) throw new LmsDomainError("LMS_DUPLICATE_KEY", "This IdamBox User already has a learner profile.");
}

async function checkEnrolment(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete" || context.action === "clone") throw new LmsDomainError("LMS_ENROLMENT_TRANSITION_FORBIDDEN", "Enrolment history cannot be deleted or cloned.");
  if (!CONTENT_ACTIONS.has(context.action)) return;
  if (await isEnrolmentApprovalWrite(context, current)) return;
  const data = context.params.data ?? {};
  // A successor is validated by its workflow (assertEnrolmentAssociations) before this single create.
  if (context.action === "create" && await successorWrite(context.strapi, data)) return;
  assertUnmanagedLifecycle(data, context.action === "create" && await applicantWrite(context.strapi, data));
  assertDecisionLifecycle(data.enrolmentStatus ?? current?.enrolmentStatus ?? "PENDING", data.lifecycleStatus ?? current?.lifecycleStatus);
  const provisioned = data.provisionedUser === undefined ? persistedRelationIds(current?.provisionedUser)
    : effectiveRelationIds(persistedRelationIds(current?.provisionedUser), data.provisionedUser);
  assertEnrolmentUnapproved(data, provisioned);
}

/** Guard single database writes as well as the ordinary Document Service boundary. */
export function registerEnrolmentDatabaseGuard(strapi: Core.Strapi): void {
  const guard = async (event: { action?: string; params: { where?: Record<string, unknown>; data?: Record<string, unknown> } }) => {
    if (await consumeLifecycleWrite(strapi, event) || await consumeEnrolmentApprovalWrite(strapi, event)) return;
    const data = event.params.data ?? {};
    if (event.action === "beforeCreate" && await successorWrite(strapi, data, true)) return;
    assertUnmanagedLifecycle(data, event.action === "beforeCreate" && await applicantWrite(strapi, data, true));
    const linked = data.provisionedUser;
    assertEnrolmentUnapproved(data, linked == null ? [] : ["untrusted"]);
    if (event.action === "beforeUpdate" || event.action === "beforeUpdateMany") {
      const rows = await strapi.db.query(LMS_ENROLMENT_UID).findMany({ where: event.params.where, populate: ["provisionedUser"] });
      for (const row of rows) assertEnrolmentUnapproved({ enrolmentStatus: row.enrolmentStatus }, persistedRelationIds(row.provisionedUser));
    }
  };
  strapi.db.lifecycles.subscribe({ models: [LMS_ENROLMENT_UID],
    beforeCreate: guard, beforeUpdate: guard, beforeCreateMany: guard, beforeUpdateMany: guard,
    beforeDelete: () => { throw new LmsDomainError("LMS_ENROLMENT_TRANSITION_FORBIDDEN", "Enrolment history cannot be deleted."); },
    beforeDeleteMany: () => { throw new LmsDomainError("LMS_ENROLMENT_TRANSITION_FORBIDDEN", "Enrolment history cannot be deleted."); },
  });
}

async function checkEventLog(context: LmsRuleContext): Promise<void> {
  assertEventLogWrite(context.action, insideLmsEventAppend());
  if (context.action === "create") assertEventSubjectPair(context.params.data ?? {});
}

/** Campus side: a campus that learner profiles or enrolments reference cannot be deleted (record). */
async function guardCampusPeople(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action !== "delete" || !current) return;
  for (const uid of [LMS_LEARNER_PROFILE_UID, LMS_ENROLMENT_UID]) {
    if (await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { campus: { documentId: current.documentId } } })) {
      throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Learner profiles or enrolments still reference this campus.");
    }
  }
}

/** Database lifecycle guard for the event log: single and bulk writes below the Document Service (record). */
export function refuseEventLogDatabaseWrite(action: string): void {
  // A single create inside appendLmsEvent's own Document Service create is the only admitted write.
  assertEventLogWrite(action === "beforeCreate" ? "create" : action, insideLmsEventAppend());
}

/**
 * Serialize learner-profile creates per IdamBox User. Registered ahead of the rule middleware, it opens the
 * transaction the create joins and, on PostgreSQL, locks the user row (FOR NO KEY UPDATE: compatible with the
 * key-share lock of the profile's own link row) before the one-profile rule reads. A concurrent create for the same
 * user then waits and is refused with LMS_DUPLICATE_KEY by that rule; the link-table unique key stays the backstop.
 * SQLite already serializes writers.
 */
export function registerLearnerProfileSerialization(strapi: Core.Strapi): void {
  strapi.documents.use(async (context, next) => {
    if (context.uid !== LMS_LEARNER_PROFILE_UID || context.action !== "create") return next();
    return strapi.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      if (strapi.db.dialect.client === "postgres") {
        let users: string[] = [];
        // Malformed relation input is refused by the rule; it only skips the lock here.
        try { users = effectiveRelationIds([], (context.params as { data?: Record<string, unknown> }).data?.idamboxUser); } catch { users = []; }
        if (users.length === 1) {
          const meta = strapi.db.metadata.get(USER as UID.ContentType);
          const documentId = meta.attributes.documentId as { columnName?: string } | undefined;
          if (!documentId?.columnName) throw new Error("LMS_DATABASE_INVARIANT_VIOLATION");
          await strapi.db.getConnection(meta.tableName).transacting(trx).where(documentId.columnName, users[0]).forNoKeyUpdate().select("id");
        }
      }
      return next();
    });
  });
}

export const peopleRules: readonly LmsDocumentRule[] = [
  { uid: LMS_LEARNER_PROFILE_UID, actions: LMS_WRITE_ACTIONS, check: checkLearnerProfile },
  { uid: LMS_ENROLMENT_UID, actions: LMS_WRITE_ACTIONS, check: checkEnrolment },
  { uid: LMS_EVENT_LOG_UID, actions: LMS_WRITE_ACTIONS, check: checkEventLog },
  { uid: LMS_IMPORT_PREVIEW_UID, actions: LMS_WRITE_ACTIONS, check: async () => refuseImportPreviewWrite() },
  { uid: CAMPUS, actions: LMS_WRITE_ACTIONS, check: guardCampusPeople },
];
