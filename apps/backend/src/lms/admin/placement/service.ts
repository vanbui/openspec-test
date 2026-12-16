import { runExamWrite } from "../../exam/capability";
import { readExamConfig } from "../../exam/config";
import { EXAM_TOKEN_UID, expireExamToken, assertPlacementCleanupBinding, lockExamAssignment, PLACEMENT_SEND_OPERATION, preparePlacementExamLink, type ExamSendOptions } from "../../exam/token-service";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { requireAdminRequestMutation, runAdminRequest } from "../../audit/replay";
import { checkVersion, lockedLead, lockRecord, refuse, writeLifecycle } from "../../enrolment/lifecycle";
import { validateLmsInput } from "../../http/schemas";
import { studentTestKey } from "../../model/attempt";
import type { LmsRow } from "../../model/rules";
import { isWithinTransaction } from "../../../platform/database-transaction";

export const ASSIGNMENT = "api::lms-online-test-assignment.lms-online-test-assignment";
export const TEST = "api::lms-online-test.lms-online-test";
const ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
export const ASSIGN_OPERATION = "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_assignments";
type Input = { expectedUpdatedAt: string; requestId: string; testId: string; reason: string };
type Binding = { host: Core.Strapi; trx: Knex.Transaction; id: number; data: object; active: boolean; consumed: boolean };
const bindings = new AsyncLocalStorage<Binding>();

/** One exact existing-row update; creation still uses the ordinary derived-key Document Service. */
export async function consumePlacementBinding(host: Core.Strapi, event: { action?: string; params: { where?: Record<string, unknown>; data?: unknown } }): Promise<boolean> {
  const cap = bindings.getStore();
  if (!cap?.active || cap.consumed || cap.host !== host || event.action !== "beforeUpdate" || event.params.data !== cap.data
    || Object.keys(event.params.where ?? {}).length !== 1 || event.params.where?.id !== cap.id || !await isWithinTransaction(host, cap.trx)) return false;
  cap.consumed = true;
  return true;
}
export async function placementBindingRelations(host: Core.Strapi, id: unknown): Promise<boolean> {
  const cap = bindings.getStore();
  return !!cap?.active && cap.consumed && cap.host === host && cap.id === id && await isWithinTransaction(host, cap.trx);
}
async function bind(host: Core.Strapi, actor: AdminActor, assignment: LmsRow, lead: LmsRow) {
  await requireAdminRequestMutation(host, actor);
  const data = { purpose: "PLACEMENT", enrolment: lead.id, updatedAt: new Date().toISOString() };
  const cap: Binding = { host, trx: (await host.db.transaction()).get(), id: assignment.id, data, active: true, consumed: false };
  try {
    await bindings.run(cap, () => host.db.query(ASSIGNMENT).update({ where: { id: assignment.id }, data }));
    if (!cap.consumed) throw new Error("LMS_PLACEMENT_BINDING_NOT_GUARDED");
  } finally { cap.active = false; }
}

export async function assignAdminPlacement(host: Core.Strapi, actor: AdminActor, id: string, body: Input) {
  if (actor.operation !== ASSIGN_OPERATION) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput("lms/admin-assign-placement", { params: { enrolmentId: id }, body: { data: body } });
  let lead: LmsRow;
  return runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
    admit: async () => { await requireAdminActor(host, actor); lead = await lockedLead(host, actor, id); },
    checkVersion: async () => checkVersion(lead, body.expectedUpdatedAt),
    mutate: async () => {
      const user = lead.provisionedUser as LmsRow | null;
      if (lead.enrolmentStatus !== "APPROVED" || lead.lifecycleStatus !== "WAITLIST" || !user || user.accountStatus !== "active"
        || lead.childHasOwnEmail === false || !String(user.email ?? "").trim() || lead.lmsClass || (lead.trialSession && !lead.trialOutcome)) {
        return refuse(409, "INVALID_TRANSITION", "Only an approved waitlisted learner with their own sign-in can be assigned placement.");
      }
      if (!await lockRecord(host, TEST, body.testId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const test = await host.db.query(TEST).findOne({ where: { documentId: body.testId }, populate: ["subjectLevel", "module"] }) as LmsRow;
      if (test.testType !== "ENTRANCE" || test.deliveryMode !== "ONLINE" || test.module || !(test.subjectLevel as LmsRow | null)?.documentId
        || (test.subjectLevel as LmsRow).documentId !== (lead.subjectLevel as LmsRow | null)?.documentId) return refuse(409, "INVALID_PLACEMENT_TEST", "Choose a matching online entrance test.");
      const key = studentTestKey(user.documentId, body.testId);
      // Never reinterpret an existing attempt or reset any assignment, including unambiguous historical ENTRANCE rows.
      if (await host.db.query(ATTEMPT).findOne({ where: { studentTestKey: key } })
        || await host.db.query(ASSIGNMENT).findOne({ where: { studentTestKey: key } })) return refuse(409, "DUPLICATE_ASSIGNMENT", "This learner already has this test or attempt.");
      const assignment = await host.documents(ASSIGNMENT).create({ data: { student: user.documentId, onlineTest: body.testId } } as never) as unknown as LmsRow;
      await bind(host, actor, assignment, lead);
      await writeLifecycle(host, actor, lead, { placementAssignment: assignment.id, lifecycleStatus: "PLACEMENT", lifecycleChangedAt: new Date().toISOString(), decisionReason: body.reason });
      return { outcome: { assignmentId: assignment.documentId }, event: { eventType: "PLACEMENT_ASSIGNED", targetType: "enrolment", targetDocumentId: id,
        userDocumentId: user.documentId, reason: body.reason, payload: { before: { lifecycleStatus: "WAITLIST" }, after: { lifecycleStatus: "PLACEMENT", placementAssignmentId: assignment.documentId } } } };
    },
  });
}

/** Assignment W version; request identity commits before the external send. */
export async function sendAdminPlacementLink(host: Core.Strapi, actor: AdminActor, id: string,
  body: { expectedUpdatedAt: string; requestId: string }, options: ExamSendOptions = {}) {
  if (actor.operation !== PLACEMENT_SEND_OPERATION) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput("lms/admin-send-exam-link", { params: { assignmentId: id }, body: { data: body } });
  let assignment: LmsRow;
  let prepared: Awaited<ReturnType<typeof preparePlacementExamLink>> | undefined;
  const result = await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "placement", documentId: id } }, {
    admit: async () => {
      await requireAdminActor(host, actor);
      // This read only chooses the lock target. Every association is checked again under the locks.
      const initial = await host.db.query(ASSIGNMENT).findOne({ where: { documentId: id }, populate: ["enrolment"] }) as LmsRow | null;
      const leadId = (initial?.enrolment as LmsRow | null)?.documentId;
      if (!leadId) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const lead = await lockedLead(host, actor, leadId);
      assignment = await lockExamAssignment(host, (await host.db.transaction()).get(), id, true);
      const user = lead.provisionedUser as LmsRow | null;
      if (!user || user.accountStatus !== "active" || lead.childHasOwnEmail === false || !String(user.email ?? "").trim()
        || lead.enrolmentStatus !== "APPROVED" || lead.lifecycleStatus !== "PLACEMENT"
        || (lead.placementAssignment as LmsRow | null)?.documentId !== id) return refuse(409, "INVALID_TRANSITION", "The placement association is unavailable.");
      assertPlacementCleanupBinding(assignment, leadId, user.documentId);
      const exam = assignment.onlineTest as LmsRow;
      if (!await lockRecord(host, TEST, exam.documentId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const stored = await host.db.query(TEST).findOne({ where: { documentId: exam.documentId }, populate: ["module", "subjectLevel"] }) as LmsRow;
      if (stored.testType !== "ENTRANCE" || stored.deliveryMode !== "ONLINE" || stored.module
        || !(stored.subjectLevel as LmsRow | null)?.documentId
        || (stored.subjectLevel as LmsRow).documentId !== (lead.subjectLevel as LmsRow | null)?.documentId) return refuse(409, "INVALID_PLACEMENT_TEST", "Choose a matching online entrance test.");
    },
    checkVersion: async () => checkVersion(assignment, body.expectedUpdatedAt),
    mutate: async () => {
      if ((options.config ?? readExamConfig()).publicUrl) prepared = await preparePlacementExamLink(host, id, actor, options);
      return { outcome: { assignmentId: id, deliveryOutcome: "unknown" }, event: {
        eventType: "PLACEMENT_LINK_REQUESTED", targetType: "placement", targetDocumentId: id,
        userDocumentId: (assignment.student as LmsRow).documentId, payload: { deliveryOutcome: "pending" },
      } };
    },
    deliver: async () => {
      if (!prepared) return "not-configured";
      const delivery = await prepared.deliver();
      if (!delivery) return "unknown";
      // A simulated send is never evidence of family contact or actual delivery.
      if (delivery.provider === "stub" || delivery.errorName === "MAIL_NOT_CONFIGURED") return "not-configured";
      return delivery.ok ? "sent" : "failed";
    },
  });
  // The primary event deliberately retains unknown after commit. Only a durable outcome can claim sent.
  const event = await host.db.query("api::lms-event-log.lms-event-log").findOne({ where: {
    targetType: "placement", targetDocumentId: id, correlationId: body.requestId, actor: { documentId: actor.documentId },
    eventType: { $in: ["PLACEMENT_LINK_SENT", "PLACEMENT_LINK_FAILED"] },
  } });
  const outcome = (event?.payload as { deliveryOutcome?: string } | null)?.deliveryOutcome;
  return { data: { assignmentId: String(result.outcome.assignmentId), delivery: outcome === "sent" ? "sent" as const
    : outcome === "not-configured" ? "not-configured" as const : "failed" as const } };
}

export const REVOKE_OPERATION = "POST:/api/v1/lms/admin/placement_assignments/{assignmentId}/revoke";
export const COMPLETE_OPERATION = "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/placement_complete";
type DecisionInput = { expectedUpdatedAt: string; requestId: string; reason: string };

/** Read only to select locks; the current association is rechecked after learner → class → assignment. */
async function lockedPlacement(host: Core.Strapi, actor: AdminActor, enrolmentId: string, assignmentId?: string) {
  const lead = await lockedLead(host, actor, enrolmentId);
  const cls = lead.lmsClass as LmsRow | null;
  if (cls) await lockRecord(host, "api::lms-class.lms-class", cls.documentId);
  const currentId = (lead.placementAssignment as LmsRow | null)?.documentId;
  if (!currentId || (assignmentId && currentId !== assignmentId)) return refuse(409, "PLACEMENT_ASSOCIATION_CHANGED", "The placement association has changed. Reload the enrolment.");
  const assignment = await lockExamAssignment(host, (await host.db.transaction()).get(), currentId, true);
  const user = lead.provisionedUser as LmsRow | null;
  if (!user) return refuse(409, "INVALID_TRANSITION", "The placement learner is unavailable.");
  assertPlacementCleanupBinding(assignment, enrolmentId, user.documentId);
  return { lead, assignment, user };
}
async function decidePlacement(host: Core.Strapi, actor: AdminActor, id: string, body: DecisionInput & { assignmentId?: string }, complete: boolean) {
  const operation = complete ? COMPLETE_OPERATION : REVOKE_OPERATION;
  if (actor.operation !== operation) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput(`lms/admin-${complete ? "complete" : "revoke"}-placement`, {
    params: complete ? { enrolmentId: id } : { assignmentId: id }, body: { data: body },
  });
  let locked: Awaited<ReturnType<typeof lockedPlacement>>;
  return runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: complete ? "enrolment" : "placement", documentId: id } }, {
    admit: async () => {
      await requireAdminActor(host, actor);
      let enrolmentId = id;
      if (!complete) {
        const initial = await host.db.query(ASSIGNMENT).findOne({ where: { documentId: id }, populate: ["enrolment"] }) as LmsRow | null;
        const associated = (initial?.enrolment as LmsRow | null)?.documentId;
        if (!associated) return refuse(404, "NOT_FOUND", "LMS record was not found.");
        enrolmentId = associated;
      }
      // Admission (including §13) also runs on replay; transition eligibility belongs only to a fresh mutation.
      locked = await lockedPlacement(host, actor, enrolmentId, complete ? body.assignmentId : id);
    },
    checkVersion: async () => checkVersion(complete ? locked.lead : locked.assignment, body.expectedUpdatedAt),
    mutate: async () => {
      const { lead, assignment, user } = locked;
      if (lead.enrolmentStatus !== "APPROVED" || lead.lifecycleStatus !== "PLACEMENT" || lead.lmsClass || assignment.revokedAt
        || user.accountStatus !== "active" || lead.childHasOwnEmail === false || !String(user.email ?? "").trim()) {
        return refuse(409, "INVALID_TRANSITION", "Only a current eligible placement can be decided.");
      }
      const exam = assignment.onlineTest as LmsRow;
      if (!await lockRecord(host, TEST, exam.documentId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      const stored = await host.db.query(TEST).findOne({ where: { documentId: exam.documentId }, populate: ["subjectLevel", "module"] }) as LmsRow;
      if (stored.testType !== "ENTRANCE" || stored.deliveryMode !== "ONLINE" || stored.module
        || !(stored.subjectLevel as LmsRow | null)?.documentId
        || (stored.subjectLevel as LmsRow).documentId !== (lead.subjectLevel as LmsRow | null)?.documentId) return refuse(409, "INVALID_PLACEMENT_TEST", "Choose a matching online entrance test.");
      const attempt = await host.db.query(ATTEMPT).findOne({ where: { studentTestKey: assignment.studentTestKey } });
      if (complete && attempt?.attemptStatus !== "SUBMITTED") return refuse(409, "PLACEMENT_IN_PROGRESS", "Submit the placement attempt before completing placement.");
      if (!complete) {
        await requireAdminRequestMutation(host, actor);
        const trx = (await host.db.transaction()).get(), now = new Date();
        const tokens = await host.db.query(EXAM_TOKEN_UID).findMany({ where: { assignment: { id: assignment.id }, expiresAt: { $gt: now.toISOString() } } });
        for (const token of tokens) await expireExamToken(host, trx, assignment.id, token.id, now);
        // revokedBy belongs to legacy Strapi admins. IdamBox attribution lives in the trusted event.
        await runExamWrite({ host, trx, assignmentId: assignment.id, targetId: assignment.id, purpose: "assignment-placement-revoke" },
          { revokedAt: now.toISOString() }, data => host.db.query(ASSIGNMENT).update({ where: { id: assignment.id }, data }));
      }
      await writeLifecycle(host, actor, lead, { lifecycleStatus: "WAITLIST", lifecycleChangedAt: new Date().toISOString(), decisionReason: body.reason });
      return { outcome: { enrolmentId: lead.documentId, assignmentId: assignment.documentId }, event: {
        eventType: complete ? "PLACEMENT_COMPLETED" : "PLACEMENT_REVOKED", targetType: complete ? "enrolment" : "placement", targetDocumentId: id,
        userDocumentId: user.documentId, reason: body.reason,
        payload: { before: { lifecycleStatus: "PLACEMENT" }, after: { lifecycleStatus: "WAITLIST", placementAssignmentId: assignment.documentId } },
      } };
    },
  });
}
export const revokeAdminPlacement = (host: Core.Strapi, actor: AdminActor, id: string, body: DecisionInput) => decidePlacement(host, actor, id, body, false);
export const completeAdminPlacement = (host: Core.Strapi, actor: AdminActor, id: string, body: DecisionInput & { assignmentId: string }) => decidePlacement(host, actor, id, body, true);
