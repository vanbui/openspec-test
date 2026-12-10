import { cleanupEnrolmentPlacement } from "./placement-cleanup";
import { connectEnrolledLearner, disconnectWithdrawnLearner } from "./membership";
import { checkBacklog, appendDecisionContact } from "./contacts";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { assertNoSelfAdministration, requireAdminActor, type AdminActor } from "../audit/admin-context";
import { runAdminRequest } from "../audit/replay";
import { validateLmsInput } from "../http/schemas";
import { assertEnrolmentAssociations, effectiveEnrolmentRow } from "../model/enrolment-lifecycle";
import type { LmsRow } from "../model/rules";
import { approveFamilyGuardian, provisionAdminEnrolmentUser } from "./approve";
import { claimPasswordSetupAttempt, sendEnrolmentPasswordSetup } from "./password-setup";
import { trustedSuccessor } from "./successors";

export const LEAD = "api::lms-enrolment.lms-enrolment";
const USER = "api::idambox-user.idambox-user";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";
const CLASS = "api::lms-class.lms-class";
export const refuse = (status: number, code: string, message: string): never => {
  throw Object.assign(new Error(message), { status, code, details: { code }, expose: true, name: status === 404 ? "NotFoundError" : status === 400 ? "ValidationError" : "ConflictError" });
};
export type WriteInput = { expectedUpdatedAt: string; requestId: string; reason: string; destination: "CLASS" | "WAITLIST";
  classId?: string; subjectLevelId?: string; academicPeriodId?: string };
type Intent = { host: Core.Strapi; trx: Knex.Transaction; actor: AdminActor; id: number; data: Record<string, unknown>; active: boolean; consumed: boolean };
const writes = new AsyncLocalStorage<Intent>();

/** A capability covers one exact database write and its relation persistence in the same transaction. */
export async function lifecycleRelationWrite(host: Core.Strapi, id: unknown): Promise<boolean> {
  const cap = writes.getStore();
  return !!cap && cap.active && cap.consumed && cap.host === host && cap.id === id && host.db.inTransaction()
    && (await host.db.transaction()).get() === cap.trx;
}
export async function consumeLifecycleWrite(host: Core.Strapi, event: { action?: string; params: { where?: Record<string, unknown>; data?: Record<string, unknown> } }): Promise<boolean> {
  const cap = writes.getStore();
  if (!cap || !cap.active || cap.consumed || cap.host !== host || event.action !== "beforeUpdate" || event.params.data !== cap.data
    || Object.keys(event.params.where ?? {}).length !== 1 || event.params.where?.id !== cap.id || !host.db.inTransaction()
    || (await host.db.transaction()).get() !== cap.trx) return false;
  await requireAdminActor(host, cap.actor);
  cap.consumed = true;
  return true;
}
export async function writeLifecycle(host: Core.Strapi, actor: AdminActor, lead: LmsRow, data: Record<string, unknown>) {
  await requireAdminActor(host, actor);
  if (!host.db.inTransaction()) throw new Error("LMS_LIFECYCLE_TRANSACTION_REQUIRED");
  if (!["POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/revoke", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_complete", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/transfer","POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/trial_outcome", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reject",
    "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/family_contact", "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/password_setup"].includes(actor.operation)
    || Object.keys(data).some(key => !["placementAssignment", "closedAt", "trialSession", "trialOutcome", "enrolmentStatus", "provisionedUser", "lifecycleStatus", "lmsClass", "academicPeriod", "subjectLevel", "lifecycleChangedAt", "waitlistedAt", "decisionReason", "pendingContacts", "updatedAt"].includes(key))) {
    throw new Error("LMS_LIFECYCLE_WRITE_FORBIDDEN");
  }
  data.updatedAt = new Date(Math.max(Date.now(), new Date(String(lead.updatedAt)).getTime() + 1)).toISOString();
  const checked = { ...data };
  for (const [field, uid] of [["placementAssignment", "api::lms-online-test-assignment.lms-online-test-assignment"], ["trialSession", "api::lms-session.lms-session"], ["provisionedUser", USER], ["lmsClass", CLASS], ["academicPeriod", "api::lms-academic-period.lms-academic-period"], ["subjectLevel", "api::lms-subject-level.lms-subject-level"]]) {
    if (typeof checked[field] === "number") {
      const row = await host.db.query(uid as never).findOne({ where: { id: checked[field] } });
      if (!row) return refuse(409, "INVALID_DESTINATION", "A required reference is unavailable.");
      checked[field] = row.documentId;
    }
  }
  await assertEnrolmentAssociations(host, effectiveEnrolmentRow(lead, checked), lead);
  const cap: Intent = { host, actor, id: lead.id, data, trx: (await host.db.transaction()).get(), active: true, consumed: false };
  try {
    await writes.run(cap, () => host.db.query(LEAD).update({ where: { id: lead.id }, data }));
    if (!cap.consumed) throw new Error("LMS_LIFECYCLE_WRITE_NOT_GUARDED");
  } finally { cap.active = false; }
}
export async function lockRecord(host: Core.Strapi, uid: string, documentId: string) {
  if (!host.db.inTransaction()) throw new Error("LMS_LIFECYCLE_TRANSACTION_REQUIRED");
  const trx = (await host.db.transaction()).get();
  const meta = host.db.metadata.get(uid as never);
  const column = (meta.attributes.documentId as { columnName: string }).columnName;
  return host.db.getConnection(meta.tableName).transacting(trx).where(column, documentId).update({ [column]: trx.ref(column) });
}
export async function lockedLead(host: Core.Strapi, actor: AdminActor, id: string): Promise<LmsRow> {
  if (!await lockRecord(host, LEAD, id)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  const lead = await host.db.query(LEAD).findOne({ where: { documentId: id }, populate: { provisionedUser: { populate: ["identitySource"] },
    campus: true, familyEnrolment: true, academicPeriod: true, subjectLevel: true, lmsClass: true, predecessor: true, trialSession: true, placementAssignment: true } }) as LmsRow;
  const user = lead.provisionedUser as LmsRow | null;
  if (user) await lockRecord(host, USER, user.documentId);
  assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: [user?.documentId], applicantEmail: String(lead.contactEmail) });
  return lead;
}
export function checkVersion(lead: LmsRow, expected: string) {
  if (new Date(lead.updatedAt as string).getTime() !== new Date(expected).getTime()) return refuse(409, "STALE_WRITE", "The enrolment has changed. Reload it before saving.");
}
/** Approval shares the existing identity owner and family workflow; a request cannot supply a legacy admin id. */
export async function approveAdminEnrolment(host: Core.Strapi, actor: AdminActor, id: string, body: WriteInput) {
  if (actor.operation !== "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve") return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput("lms/admin-approve-enrolment", { params: { enrolmentId: id }, body: { data: body } });
  if (body.destination === "CLASS" ? !body.classId || body.subjectLevelId || body.academicPeriodId : body.classId || !body.subjectLevelId || !body.academicPeriodId) {
    return refuse(400, "INVALID_DESTINATION", "Supply only the references required for the destination.");
  }
  let lead: LmsRow; let remoteCreated = false;
  let delivery: "sent" | "failed" | "not-configured" | undefined;
  let targets: { userDocumentId: string; externalSubject: string | null }[] = [];
  // Predecessor is immutable, so this unlocked read only selects the handler shape; eligibility is rechecked under the lock.
  const successorShape = !!(await host.db.query(LEAD).findOne({ where: { documentId: id }, populate: ["predecessor"] }) as LmsRow | null)?.predecessor;
  let successor = false;
  try {
    const result = await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
      admit: async () => { lead = await lockedLead(host, actor, id); },
      checkVersion: async () => {
        // Historical approvals are never permission to provision another identity.
        if (lead.enrolmentStatus === "APPROVED" && lead.provisionedUser) return;
        checkVersion(lead, body.expectedUpdatedAt);
      },
      mutate: async () => {
        if (lead.enrolmentStatus === "APPROVED" && lead.provisionedUser) return refuse(409, "ALREADY_APPROVED", "This enrolment has already been approved.");
        successor = successorShape && await trustedSuccessor(host, lead);
        if (lead.enrolmentStatus !== "PENDING" || ![null, undefined, "APPLICANT"].includes(lead.lifecycleStatus as never) || (lead.provisionedUser && !successor)) return refuse(409, "INVALID_TRANSITION", "This enrolment cannot be approved.");
        checkBacklog(lead);
        if (lead.familyEnrolment && lead.childHasOwnEmail === false) return refuse(409, "LMS_ENROLMENT_SIGN_IN_REQUIRED", "This learner needs a sign-in of their own.");
        let destination: LmsRow | null = null;
        if (body.classId) {
          await lockRecord(host, CLASS, body.classId);
          destination = await host.db.query(CLASS).findOne({ where: { documentId: body.classId }, populate: ["campus", "academicPeriod", "subjectLevel", "tutors"] }) as LmsRow | null;
        }
        const campus = lead.campus as LmsRow | null;
        const periodId = body.academicPeriodId ?? (destination?.academicPeriod as LmsRow | null)?.documentId;
        const subjectId = body.subjectLevelId ?? (destination?.subjectLevel as LmsRow | null)?.documentId;
        const period = periodId && await host.db.query("api::lms-academic-period.lms-academic-period").findOne({ where: { documentId: periodId } });
        const subject = subjectId && await host.db.query("api::lms-subject-level.lms-subject-level").findOne({ where: { documentId: subjectId } });
        if (!campus || !period || !subject || (body.classId && (!destination || (destination.campus as LmsRow | null)?.documentId !== campus.documentId))
          || (period.endDate && new Date(period.endDate).getTime() < Date.now()) || (destination?.endDate && new Date(String(destination.endDate)).getTime() < Date.now())
          // A successor was reviewed for one term and subject-level; approval cannot move it elsewhere.
          || (successor && (period.documentId !== (lead.academicPeriod as LmsRow | null)?.documentId || subject.documentId !== (lead.subjectLevel as LmsRow | null)?.documentId))) return refuse(409, "INVALID_DESTINATION", "The destination is unavailable or does not match the enrolment.");
        const trx = (await host.db.transaction()).get();
        // A trusted successor reuses its source's verified learner; nothing is provisioned or matched by email.
        const ref = successor ? { documentId: (lead.provisionedUser as LmsRow).documentId, externalSubject: null }
          : await provisionAdminEnrolmentUser(host, actor, Object.freeze({ id: lead.id, documentId: id, firstName: String(lead.firstName), lastName: String(lead.lastName), contactEmail: String(lead.contactEmail) }), trx);
        remoteCreated = !!ref.externalSubject;
        const user = await host.db.query(USER).findOne({ where: { documentId: ref.documentId } }) as LmsRow;
        if (!user) return refuse(409, "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED", "The provisioned learner is unavailable.");
        await lockRecord(host, USER, user.documentId);
        assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: [user.documentId] });
        if (await host.db.query(LEAD).findOne({ where: { documentId: { $ne: id }, provisionedUser: { documentId: user.documentId }, academicPeriod: { documentId: periodId },
          ...(body.classId ? { lmsClass: { documentId: body.classId } } : { subjectLevel: { documentId: subjectId } }), lifecycleStatus: { $in: ["WAITLIST", "TRIAL", "PLACEMENT", "ENROLLED"] } } })) return refuse(409, "DUPLICATE_ENROLMENT", "An open enrolment already exists for this destination.");
        if (!successor) {
          await host.documents(PROFILE).create({ data: { idamboxUser: user.documentId, enrolmentSource: "ENROL", campus: campus.documentId,
            contactPhone: lead.contactPhone, guardianName: lead.guardianName, guardianEmail: lead.guardianEmail, guardianPhone: lead.guardianPhone } } as never);
          targets = [{ userDocumentId: user.documentId, externalSubject: user.externalSubject as string | null }];
        }
        if (lead.familyEnrolment && !successor) {
          const guardian = await approveFamilyGuardian(host, trx, lead, user.documentId, id, actor);
          if (guardian) targets.push(guardian);
        }
        const at = new Date().toISOString();
        await writeLifecycle(host, actor, lead, { enrolmentStatus: "APPROVED", lifecycleStatus: destination ? "ENROLLED" : "WAITLIST", ...(successor ? {} : { provisionedUser: user.id }),
          academicPeriod: period.id, subjectLevel: subject.id, ...(destination ? { lmsClass: destination.id } : { waitlistedAt: at }), lifecycleChangedAt: at, decisionReason: body.reason });
        if (destination) await connectEnrolledLearner(host, actor, id);
        return { outcome: { enrolmentId: id, status: "APPROVED" }, event: { eventType: "ENROLMENT_APPROVED", targetType: "enrolment", targetDocumentId: id, userDocumentId: user.documentId,
          reason: body.reason, payload: { before: { enrolmentStatus: "PENDING" }, after: { enrolmentStatus: "APPROVED", lifecycleStatus: destination ? "ENROLLED" : "WAITLIST", classId: destination?.documentId ?? null, academicPeriodId: period.documentId, subjectLevelId: subject.documentId, campusId: campus.documentId, personId: user.documentId } } } };
      },
      afterAppend: async event => appendDecisionContact(host, actor, id, event.documentId, "APPROVED", body.reason),
      // An existing learner already has a sign-in: a successor approval sends no password setup.
      deliver: successorShape ? undefined : async () => {
        claimPasswordSetupAttempt(id);
        for (const target of targets) {
          const outcome = await sendEnrolmentPasswordSetup(host, { enrolmentDocumentId: id, ...target }, "approval");
          delivery ??= outcome;
        }
        return delivery ?? "unknown";
      },
    });
    return { ...result, ...(delivery ? { passwordSetup: delivery } : {}) };
  } catch (error) {
    if (remoteCreated) host.log.error("LMS_ENROLMENT_RECONCILIATION_REQUIRED", { leadDocumentId: id });
    throw error;
  }
}

export async function rejectAdminEnrolment(host: Core.Strapi, actor: AdminActor, id: string, body: { expectedUpdatedAt: string; requestId: string; reason: string }) {
  if (actor.operation !== "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reject") return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput("lms/admin-reject-enrolment", { params: { enrolmentId: id }, body: { data: body } });
  let lead: LmsRow;
  return runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
    admit: async () => { lead = await lockedLead(host, actor, id); },
    checkVersion: async () => checkVersion(lead, body.expectedUpdatedAt),
    mutate: async () => {
      if (lead.enrolmentStatus !== "PENDING" || (lead.provisionedUser && !await trustedSuccessor(host, lead)) || ![null, undefined, "APPLICANT"].includes(lead.lifecycleStatus as never)) return refuse(409, "INVALID_TRANSITION", "Only an applicant may be rejected.");
      checkBacklog(lead);
      await writeLifecycle(host, actor, lead, { enrolmentStatus: "REJECTED", lifecycleStatus: "REJECTED", decisionReason: body.reason, lifecycleChangedAt: new Date().toISOString() });
      return { outcome: { enrolmentId: id, status: "REJECTED" }, event: { eventType: "ENROLMENT_REJECTED", targetType: "enrolment", targetDocumentId: id,
        userDocumentId: null, reason: body.reason, payload: { before: { enrolmentStatus: "PENDING", lifecycleStatus: lead.lifecycleStatus ?? null }, after: { enrolmentStatus: "REJECTED", lifecycleStatus: "REJECTED" } } } };
    },
    afterAppend: async event => appendDecisionContact(host, actor, id, event.documentId, "REJECTED", body.reason),
  });
}

export type PlaceInput = { expectedUpdatedAt: string; requestId: string; reason: string; classId: string };

/** Explicit placement never infers the destination from existing membership. */
export async function placeAdminEnrolment(host: Core.Strapi, actor: AdminActor, id: string, body: PlaceInput) {
  if (actor.operation !== "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/place") return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput("lms/admin-place-enrolment", { params: { enrolmentId: id }, body: { data: body } });
  let lead: LmsRow;
  return runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
    admit: async () => { lead = await lockedLead(host, actor, id); },
    checkVersion: async () => checkVersion(lead, body.expectedUpdatedAt),
    mutate: async () => {
      const learner = lead.provisionedUser as LmsRow | null;
      if (lead.enrolmentStatus !== "APPROVED" || lead.lifecycleStatus !== "WAITLIST" || !learner || lead.lmsClass) {
        return refuse(409, "INVALID_TRANSITION", "Only an approved waitlisted learner can be placed.");
      }
      checkBacklog(lead);
      if (lead.trialSession && !lead.trialOutcome) return refuse(409, "TRIAL_IN_PROGRESS", "Complete or cancel the trial before placement.");
      const assignment = lead.placementAssignment as LmsRow | null;
      if (assignment && !assignment.revokedAt) {
        const stored = await host.db.query("api::lms-online-test-assignment.lms-online-test-assignment").findOne({ where: { documentId: assignment.documentId }, populate: ["student", "onlineTest"] });
        const attempt = stored && await host.db.query("api::lms-online-test-attempt.lms-online-test-attempt").findOne({ where: {
          student: { documentId: stored.student?.documentId }, onlineTest: { documentId: stored.onlineTest?.documentId }, attemptStatus: "SUBMITTED" } });
        if (!stored || !attempt) return refuse(409, "PLACEMENT_IN_PROGRESS", "Complete or cancel placement testing first.");
      }
      await lockRecord(host, CLASS, body.classId);
      const destination = await host.db.query(CLASS).findOne({ where: { documentId: body.classId }, populate: ["campus", "academicPeriod", "subjectLevel", "tutors"] }) as LmsRow | null;
      const ref = (row: LmsRow | null, field: string) => (row?.[field] as LmsRow | null)?.documentId;
      const expired = (value: unknown) => value != null && new Date(String(value)).getTime() < Date.now();
      if (!destination || ["campus", "academicPeriod", "subjectLevel"].some(field => !ref(lead, field) || ref(destination, field) !== ref(lead, field))
        || expired(destination.endDate) || expired((destination.academicPeriod as LmsRow | null)?.endDate)
        || (destination.tutors as LmsRow[]).some(tutor => tutor.documentId === learner.documentId)) {
        return refuse(409, "INVALID_DESTINATION", "Choose an active class matching the campus, subject-level and academic period.");
      }
      if (await host.db.query(LEAD).findOne({ where: { documentId: { $ne: id }, provisionedUser: { documentId: learner.documentId },
        lmsClass: { documentId: body.classId }, academicPeriod: { documentId: ref(lead, "academicPeriod") },
        lifecycleStatus: { $in: ["WAITLIST", "TRIAL", "PLACEMENT", "ENROLLED"] } } })) {
        return refuse(409, "DUPLICATE_ENROLMENT", "An open enrolment already exists for this class and period.");
      }
      await writeLifecycle(host, actor, lead, { lifecycleStatus: "ENROLLED", lmsClass: destination.id,
        lifecycleChangedAt: new Date().toISOString(), decisionReason: body.reason });
      await connectEnrolledLearner(host, actor, id);
      return { outcome: { enrolmentId: id, status: "ENROLLED" }, event: { eventType: "ENROLMENT_PLACED", targetType: "enrolment", targetDocumentId: id,
        userDocumentId: learner.documentId, reason: body.reason, payload: { before: { lifecycleStatus: "WAITLIST" }, after: { lifecycleStatus: "ENROLLED",
          personId: learner.documentId, classId: destination.documentId, campusId: ref(lead, "campus"), academicPeriodId: ref(lead, "academicPeriod"), subjectLevelId: ref(lead, "subjectLevel") } } } };
    },
    afterAppend: async event => appendDecisionContact(host, actor, id, event.documentId, "PLACED", body.reason),
  });
}


export async function withdrawAdminEnrolment(host: Core.Strapi, actor: AdminActor, id: string, body: { expectedUpdatedAt: string; requestId: string; reason: string }) {
  if (actor.operation !== "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/withdraw") return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput("lms/admin-withdraw-enrolment", { params: { enrolmentId: id }, body: { data: body } });
  let lead: LmsRow;
  return runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
    admit: async () => { lead = await lockedLead(host, actor, id); },
    checkVersion: async () => checkVersion(lead, body.expectedUpdatedAt),
    mutate: async () => {
      if (lead.enrolmentStatus !== "APPROVED" || !lead.provisionedUser || !["WAITLIST", "TRIAL", "PLACEMENT", "ENROLLED"].includes(String(lead.lifecycleStatus))) return refuse(409, "INVALID_TRANSITION", "Only an open approved enrolment can be withdrawn.");
      checkBacklog(lead);
      const cls = lead.lmsClass as LmsRow | null;
      if (cls) await lockRecord(host, CLASS, cls.documentId);
      await cleanupEnrolmentPlacement(host, actor, lead);
      const at = new Date().toISOString();
      await writeLifecycle(host, actor, lead, { lifecycleStatus: "WITHDRAWN", closedAt: at, lifecycleChangedAt: at, decisionReason: body.reason,
        ...(lead.trialSession && !lead.trialOutcome ? { trialOutcome: "CANCELLED" } : {}) });
      await disconnectWithdrawnLearner(host, actor, id);
      return { outcome: { enrolmentId: id, status: "WITHDRAWN" }, event: { eventType: "ENROLMENT_WITHDRAWN", targetType: "enrolment", targetDocumentId: id,
        userDocumentId: (lead.provisionedUser as LmsRow).documentId, reason: body.reason, payload: { before: { lifecycleStatus: lead.lifecycleStatus }, after: { lifecycleStatus: "WITHDRAWN", classId: cls?.documentId ?? null,
          trialSessionId: (lead.trialSession as LmsRow | null)?.documentId ?? null, placementAssignmentId: (lead.placementAssignment as LmsRow | null)?.documentId ?? null } } } };
    },
    afterAppend: async event => appendDecisionContact(host, actor, id, event.documentId, "WITHDRAWN", body.reason),
  });
}
