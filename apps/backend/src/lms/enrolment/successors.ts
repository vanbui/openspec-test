import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { requireAdminActor, type AdminActor } from "../audit/admin-context";
import { appendLinkedAdminEvent, runAdminRequest } from "../audit/replay";
import { validateLmsInput } from "../http/schemas";
import { assertEnrolmentAssociations } from "../model/enrolment-lifecycle";
import type { LmsRow } from "../model/rules";
import { appendDecisionContact } from "./contacts";
import { checkVersion, LEAD, lockedLead, lockRecord, refuse, writeLifecycle } from "./lifecycle";
import { connectEnrolledLearner, disconnectClosedLearner } from "./membership";
import { cleanupEnrolmentPlacement } from "./placement-cleanup";
import { isWithinTransaction } from "../../platform/database-transaction";

const CLASS = "api::lms-class.lms-class";
const REENROL = "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/reenrol";
const TRANSFER = "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/transfer";
const OPEN = ["WAITLIST", "TRIAL", "PLACEMENT", "ENROLLED"];
/** Learner details carried to a successor. Family links, consents and decision evidence stay on the source. */
const CARRIED = ["firstName", "lastName", "contactEmail", "contactPhone", "guardianName", "guardianEmail", "guardianPhone", "dateOfBirth", "yearLevel", "daySchool", "childHasOwnEmail"];
const MATCHED = ["firstName", "lastName", "contactEmail", "enrolmentStatus", "lifecycleStatus"];

export type SuccessorInput = { expectedUpdatedAt: string; requestId: string; reason: string; targetClassId: string };
type Intent = { host: Core.Strapi; trx: Knex.Transaction; data: Record<string, unknown>; active: boolean; consumed: boolean; createdId?: number };
const writes = new AsyncLocalStorage<Intent>();
const ref = (row: LmsRow | null | undefined, field: string) => ((row?.[field] ?? null) as LmsRow | null)?.documentId ?? null;

/** Read-only for the Document Service rule; the database guard consumes the single create. */
export async function successorWrite(host: Core.Strapi, data: Record<string, unknown>, consume = false): Promise<boolean> {
  const cap = writes.getStore();
  if (!cap || !cap.active || cap.consumed || cap.host !== host || !await isWithinTransaction(host, cap.trx)
    || MATCHED.some(key => data[key] !== cap.data[key])) return false;
  if (consume) cap.consumed = true;
  return true;
}
/** Relation persistence of the one successor row created under the capability. */
export async function successorRelationWrite(host: Core.Strapi, id: unknown): Promise<boolean> {
  const cap = writes.getStore();
  if (!cap || !cap.active || !cap.consumed || cap.host !== host || typeof id !== "number" || !await isWithinTransaction(host, cap.trx) || (cap.createdId !== undefined && cap.createdId !== id)) return false;
  cap.createdId = id;
  return true;
}

/** A successor reuses only the source's verified learner; it never reprovisions or matches by email. */
async function createSuccessor(host: Core.Strapi, actor: AdminActor, source: LmsRow, fields: Record<string, unknown>): Promise<LmsRow> {
  await requireAdminActor(host, actor);
  if (!host.db.inTransaction() || ![REENROL, TRANSFER].includes(actor.operation)) throw new Error("LMS_SUCCESSOR_WRITE_FORBIDDEN");
  const learner = ref(source, "provisionedUser");
  if (!learner) throw new Error("LMS_SUCCESSOR_LEARNER_REQUIRED");
  const data: Record<string, unknown> = { ...Object.fromEntries(CARRIED.filter(key => source[key] != null).map(key => [key, source[key]])), ...fields,
    predecessor: source.documentId, provisionedUser: learner };
  const relations = ["campus", "academicPeriod", "subjectLevel", "lmsClass", "predecessor", "provisionedUser"];
  await assertEnrolmentAssociations(host, { ...data, ...Object.fromEntries(relations.map(key => [key, data[key] ? [{ documentId: data[key] }] : []])) } as LmsRow, null);
  const cap: Intent = { host, trx: (await host.db.transaction()).get(), data, active: true, consumed: false };
  try {
    const row = await writes.run(cap, () => host.documents(LEAD).create({ data } as never)) as unknown as LmsRow;
    if (!cap.consumed) throw new Error("LMS_SUCCESSOR_WRITE_NOT_GUARDED");
    return row;
  } finally { cap.active = false; }
}

/** True only for a pending successor bound to its approved source's verified learner. */
export async function trustedSuccessor(host: Core.Strapi, lead: LmsRow): Promise<boolean> {
  const predecessor = ref(lead, "predecessor"), learner = ref(lead, "provisionedUser");
  if (!predecessor || !learner) return false;
  const source = await host.db.query(LEAD).findOne({ where: { documentId: predecessor }, populate: ["provisionedUser"] }) as LmsRow | null;
  return source?.enrolmentStatus === "APPROVED" && ref(source, "provisionedUser") === learner && ["ENROLLED", "WITHDRAWN", "TRANSFERRED"].includes(String(source.lifecycleStatus));
}

/** Classes lock in documentId order, after the learner, as approval/placement/withdrawal do. */
async function lockedClasses(host: Core.Strapi, ids: string[]): Promise<Map<string, LmsRow>> {
  const found = new Map<string, LmsRow>();
  for (const id of [...new Set(ids)].sort()) {
    await lockRecord(host, CLASS, id);
    const row = await host.db.query(CLASS).findOne({ where: { documentId: id }, populate: { campus: true, academicPeriod: true, subjectLevel: true, tutors: true } }) as LmsRow | null;
    if (row) found.set(id, row);
  }
  return found;
}
const ended = (value: unknown) => value != null && new Date(String(value)).getTime() < Date.now();
function activeTarget(target: LmsRow | undefined, learner: string): LmsRow {
  if (!target || !ref(target, "campus") || !ref(target, "academicPeriod") || !ref(target, "subjectLevel") || ended(target.endDate)
    || ended((target.academicPeriod as LmsRow).endDate) || (target.tutors as LmsRow[] ?? []).some(tutor => tutor.documentId === learner)) {
    return refuse(409, "INVALID_DESTINATION", "Choose an active class for this learner.");
  }
  return target;
}
/** Dated periods compare by start; undated periods only within one period type. Anything else needs review, not a guess. */
function laterPeriod(source: LmsRow, target: LmsRow): boolean {
  if (source.documentId === target.documentId) return false;
  if (source.startDate && target.startDate) return new Date(String(target.startDate)).getTime() > new Date(String(source.startDate)).getTime();
  if (source.startDate || target.startDate || source.periodType !== target.periodType) return refuse(409, "LIFECYCLE_REVIEW_REQUIRED", "These academic periods cannot be ordered. Review the term dates first.");
  return Number(target.year) > Number(source.year) || (Number(target.year) === Number(source.year) && Number(target.sequence) > Number(source.sequence));
}
async function sourcePeriod(host: Core.Strapi, lead: LmsRow): Promise<LmsRow> {
  const id = ref(lead, "academicPeriod");
  const period = id && await host.db.query("api::lms-academic-period.lms-academic-period").findOne({ where: { documentId: id } }) as LmsRow | null;
  if (!period || !ref(lead, "subjectLevel") || !ref(lead, "campus")) return refuse(409, "LIFECYCLE_REVIEW_REQUIRED", "This enrolment's placement needs review first.");
  return period;
}

export async function reenrolAdminEnrolment(host: Core.Strapi, actor: AdminActor, id: string, body: SuccessorInput) {
  if (actor.operation !== REENROL) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput("lms/admin-reenrol-enrolment", { params: { enrolmentId: id }, body: { data: body } });
  let lead: LmsRow;
  const result = await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
    admit: async () => { lead = await lockedLead(host, actor, id); },
    checkVersion: async () => checkVersion(lead, body.expectedUpdatedAt),
    mutate: async () => {
      const learner = ref(lead, "provisionedUser");
      // Legacy rows with no lifecycle are reconciled by staff from evidence; their meaning is never inferred here.
      if (lead.enrolmentStatus === "APPROVED" && learner && lead.lifecycleStatus == null) return refuse(409, "LIFECYCLE_REVIEW_REQUIRED", "This enrolment's placement needs review first.");
      if (lead.enrolmentStatus !== "APPROVED" || !learner || !["ENROLLED", "WITHDRAWN", "TRANSFERRED"].includes(String(lead.lifecycleStatus))) {
        return refuse(409, "INVALID_TRANSITION", "Only an enrolled, withdrawn or transferred learner can re-enrol.");
      }
      const period = await sourcePeriod(host, lead);
      const target = activeTarget((await lockedClasses(host, [body.targetClassId])).get(body.targetClassId), learner);
      const targetPeriod = target.academicPeriod as LmsRow;
      if (!laterPeriod(period, targetPeriod)) return refuse(409, "INVALID_DESTINATION", "A re-enrolment needs a class in a later academic period.");
      if (await host.db.query(LEAD).findOne({ where: { provisionedUser: { documentId: learner }, academicPeriod: { documentId: targetPeriod.documentId }, $or: [
        { enrolmentStatus: "PENDING", subjectLevel: { documentId: ref(target, "subjectLevel") } },
        { enrolmentStatus: "APPROVED", lmsClass: { documentId: target.documentId }, lifecycleStatus: { $in: OPEN } }] }, select: ["id"] })) {
        return refuse(409, "DUPLICATE_ENROLMENT", "An open or pending enrolment already exists for this learner and term.");
      }
      const at = new Date().toISOString();
      const successor = await createSuccessor(host, actor, lead, { enrolmentStatus: "PENDING", lifecycleStatus: "APPLICANT", campus: ref(target, "campus"),
        academicPeriod: targetPeriod.documentId, subjectLevel: ref(target, "subjectLevel"), lifecycleChangedAt: at, decisionReason: body.reason });
      return { outcome: { enrolmentId: id, successorId: successor.documentId, status: "PENDING" }, event: { eventType: "ENROLMENT_REENROLMENT_CREATED", targetType: "enrolment",
        targetDocumentId: id, userDocumentId: learner, reason: body.reason, payload: { before: { lifecycleStatus: String(lead.lifecycleStatus) }, after: { enrolmentStatus: "PENDING",
          lifecycleStatus: "APPLICANT", personId: learner, classId: target.documentId, campusId: ref(target, "campus"), academicPeriodId: targetPeriod.documentId, subjectLevelId: ref(target, "subjectLevel") } } } };
    },
  });
  return { ...result, successorId: String(result.outcome.successorId) };
}

export async function transferAdminEnrolment(host: Core.Strapi, actor: AdminActor, id: string, body: SuccessorInput) {
  if (actor.operation !== TRANSFER) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput("lms/admin-transfer-enrolment", { params: { enrolmentId: id }, body: { data: body } });
  let lead: LmsRow, learner: string, target: LmsRow, sourceClass: string, successorId: string;
  const result = await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
    admit: async () => { lead = await lockedLead(host, actor, id); },
    checkVersion: async () => checkVersion(lead, body.expectedUpdatedAt),
    mutate: async () => {
      learner = ref(lead, "provisionedUser") as string;
      sourceClass = ref(lead, "lmsClass") as string;
      if (lead.enrolmentStatus !== "APPROVED" || !learner || lead.lifecycleStatus !== "ENROLLED" || !sourceClass) return refuse(409, "INVALID_TRANSITION", "Only an enrolled learner can transfer.");
      if (body.targetClassId === sourceClass) return refuse(409, "INVALID_DESTINATION", "Choose a different class.");
      await sourcePeriod(host, lead);
      target = activeTarget((await lockedClasses(host, [sourceClass, body.targetClassId])).get(body.targetClassId), learner);
      // A different subject-level is a fresh reviewed application, not a transfer. Campus may differ.
      if (ref(target, "academicPeriod") !== ref(lead, "academicPeriod") || ref(target, "subjectLevel") !== ref(lead, "subjectLevel")) {
        return refuse(409, "INVALID_DESTINATION", "A transfer needs a class with the same subject-level in the same academic period.");
      }
      if (await host.db.query(LEAD).findOne({ where: { documentId: { $ne: id }, provisionedUser: { documentId: learner }, lmsClass: { documentId: target.documentId },
        academicPeriod: { documentId: ref(target, "academicPeriod") }, enrolmentStatus: "APPROVED", lifecycleStatus: { $in: OPEN } }, select: ["id"] })) {
        return refuse(409, "DUPLICATE_ENROLMENT", "An open enrolment already exists for this class and period.");
      }
      await cleanupEnrolmentPlacement(host, actor, lead);
      const at = new Date().toISOString();
      await writeLifecycle(host, actor, lead, { lifecycleStatus: "TRANSFERRED", closedAt: at, lifecycleChangedAt: at, decisionReason: body.reason });
      const successor = await createSuccessor(host, actor, lead, { enrolmentStatus: "APPROVED", lifecycleStatus: "ENROLLED", campus: ref(target, "campus"),
        academicPeriod: ref(target, "academicPeriod"), subjectLevel: ref(target, "subjectLevel"), lmsClass: target.documentId, lifecycleChangedAt: at, decisionReason: body.reason });
      successorId = successor.documentId;
      await connectEnrolledLearner(host, actor, successorId);
      await disconnectClosedLearner(host, actor, id);
      return { outcome: { enrolmentId: id, successorId, status: "TRANSFERRED" }, event: { eventType: "ENROLMENT_TRANSFERRED", targetType: "enrolment", targetDocumentId: id,
        userDocumentId: learner, reason: body.reason, payload: { before: { lifecycleStatus: "ENROLLED", classId: sourceClass, campusId: ref(lead, "campus") },
          after: { lifecycleStatus: "TRANSFERRED", classId: target.documentId, campusId: ref(target, "campus"), personId: learner } } } };
    },
    // The received event shares the request's correlation; the single contact task belongs to the successor.
    afterAppend: async () => {
      const received = await appendLinkedAdminEvent(host, actor, { eventType: "ENROLMENT_TRANSFER_RECEIVED", targetType: "enrolment", targetDocumentId: successorId,
        userDocumentId: learner, reason: body.reason, payload: { before: { classId: sourceClass, campusId: ref(lead, "campus") }, after: { enrolmentStatus: "APPROVED",
          lifecycleStatus: "ENROLLED", classId: target.documentId, campusId: ref(target, "campus"), academicPeriodId: ref(target, "academicPeriod"),
          subjectLevelId: ref(target, "subjectLevel"), personId: learner } } }, "transfer-received");
      await appendDecisionContact(host, actor, successorId, received.documentId, "TRANSFERRED", body.reason);
    },
  });
  return { ...result, successorId: String(result.outcome.successorId) };
}
