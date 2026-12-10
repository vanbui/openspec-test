import type { Core } from "@strapi/strapi";
import type { AdminActor } from "../audit/admin-context";
import { runAdminRequest } from "../audit/replay";
import { validateLmsInput } from "../http/schemas";
import type { LmsRow } from "../model/rules";
import { appendDecisionContact, checkBacklog } from "./contacts";
import { checkVersion, lockedLead, lockRecord, refuse, writeLifecycle } from "./lifecycle";

const SESSION = "api::lms-session.lms-session";
const CLASS = "api::lms-class.lms-class";
type Write = { expectedUpdatedAt: string; requestId: string; reason: string };
export type TrialOutcome = "ATTENDED" | "NO_SHOW" | "CANCELLED";
const ref = (row: LmsRow, key: string) => (row[key] as LmsRow | null)?.documentId;

/** No membership or attendance is inferred from supervised booking evidence. */
export function assertTrialBooking(lead: LmsRow, session: LmsRow, now = Date.now()): void {
  const cls = session.lmsClass as LmsRow | null;
  if (lead.enrolmentStatus !== "APPROVED" || lead.lifecycleStatus !== "WAITLIST" || !lead.provisionedUser || lead.lmsClass
    || (lead.trialSession && !lead.trialOutcome)) return refuse(409, "INVALID_TRANSITION", "Only a waitlisted learner can book a trial.");
  if (!cls || session.status !== "SCHEDULED" || !(Date.parse(String(session.startsAt)) > now)
    || !(Date.parse(String(session.endsAt)) > Date.parse(String(session.startsAt)))
    || ["academicPeriod", "subjectLevel"].some(key => !ref(lead, key) || ref(cls, key) !== ref(lead, key))
    || !ref(lead, "campus") || ref(session, "campus") !== ref(lead, "campus") || ref(cls, "campus") !== ref(lead, "campus")
    || (cls.endDate != null && Date.parse(String(cls.endDate)) < now)
    || ((cls.academicPeriod as LmsRow | null)?.endDate != null && Date.parse(String((cls.academicPeriod as LmsRow).endDate)) < now)) {
    return refuse(409, "INVALID_TRIAL_SESSION", "Choose a future scheduled session matching the learner's campus, subject-level and period.");
  }
}
export function assertTrialOutcome(lead: LmsRow, session: LmsRow, outcome: TrialOutcome, now = Date.now()): void {
  if (lead.enrolmentStatus !== "APPROVED" || lead.lifecycleStatus !== "TRIAL" || !lead.provisionedUser || lead.trialOutcome
    || ref(lead, "trialSession") !== session.documentId) return refuse(409, "INVALID_TRANSITION", "This enrolment has no outstanding trial.");
  if (!["ATTENDED", "NO_SHOW", "CANCELLED"].includes(outcome)) return refuse(400, "INVALID_TRIAL_OUTCOME", "Choose a trial outcome.");
  if (outcome !== "CANCELLED" && (session.status !== "SCHEDULED" || !(Date.parse(String(session.endsAt)) <= now))) {
    return refuse(409, "TRIAL_NOT_FINISHED", "Record attendance outcomes after the scheduled session ends, or cancel the booking.");
  }
}

/** Match timetable's parent-before-child lock order and reread after waiting for a concurrent move/cancellation. */
export async function lockedTrialSession(host: Core.Strapi, id: string): Promise<LmsRow> {
  const initial = await host.db.query(SESSION).findOne({ where: { documentId: id }, populate: ["lmsClass"] });
  if (!initial?.lmsClass) return refuse(404, "NOT_FOUND", "The trial session was not found.");
  await lockRecord(host, CLASS, initial.lmsClass.documentId);
  if (!await lockRecord(host, SESSION, id)) return refuse(404, "NOT_FOUND", "The trial session was not found.");
  const fresh = await host.db.query(SESSION).findOne({ where: { documentId: id }, populate: { campus: true,
    lmsClass: { populate: ["campus", "subjectLevel", "academicPeriod"] } } }) as LmsRow;
  if (ref(fresh, "lmsClass") !== initial.lmsClass.documentId) return refuse(409, "TRIAL_SESSION_CHANGED", "The session changed. Reload it before booking.");
  return fresh;
}

async function trialRequest(host: Core.Strapi, actor: AdminActor, id: string, body: Write & { sessionId?: string; outcome?: TrialOutcome }, booking: boolean) {
  const operation = `POST:/api/v1/lms/admin/enrolments/{enrolmentId}/${booking ? "trial" : "trial_outcome"}`;
  if (actor.operation !== operation) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  validateLmsInput(booking ? "lms/admin-book-trial" : "lms/admin-complete-trial", { params: { enrolmentId: id }, body: { data: body } });
  let lead: LmsRow;
  return runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
    admit: async () => { lead = await lockedLead(host, actor, id); },
    checkVersion: async () => checkVersion(lead, body.expectedUpdatedAt),
    mutate: async () => {
      checkBacklog(lead);
      const sessionId = booking ? body.sessionId : ref(lead, "trialSession");
      if (!sessionId) return refuse(409, "INVALID_TRANSITION", "This enrolment has no trial session.");
      const session = await lockedTrialSession(host, sessionId);
      if (booking) assertTrialBooking(lead, session);
      else assertTrialOutcome(lead, session, body.outcome!);
      if (booking && await host.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { documentId: { $ne: id },
        provisionedUser: { documentId: ref(lead, "provisionedUser") }, lifecycleStatus: "TRIAL", trialSession: { documentId: sessionId } } })) {
        return refuse(409, "DUPLICATE_TRIAL", "This learner already has a booking for this session.");
      }
      const next = booking ? "TRIAL" : "WAITLIST";
      await writeLifecycle(host, actor, lead, { lifecycleStatus: next, ...(booking ? { trialSession: session.id, trialOutcome: null } : { trialOutcome: body.outcome }),
        lifecycleChangedAt: new Date().toISOString(), decisionReason: body.reason });
      return { outcome: { enrolmentId: id, status: next }, event: { eventType: booking ? "ENROLMENT_TRIAL_BOOKED" : "ENROLMENT_TRIAL_COMPLETED", targetType: "enrolment", targetDocumentId: id,
        userDocumentId: ref(lead, "provisionedUser") ?? null, reason: body.reason, payload: { before: { lifecycleStatus: lead.lifecycleStatus },
          after: { lifecycleStatus: next, trialSessionId: sessionId, ...(booking ? {} : { status: body.outcome }) } } } };
    },
    afterAppend: async event => appendDecisionContact(host, actor, id, event.documentId, booking ? "TRIAL_BOOKED" : "TRIAL_COMPLETED", body.reason),
  });
}
export const bookAdminTrial = (host: Core.Strapi, actor: AdminActor, id: string, body: Write & { sessionId: string }) => trialRequest(host, actor, id, body, true);
export const completeAdminTrial = (host: Core.Strapi, actor: AdminActor, id: string, body: Write & { outcome: TrialOutcome }) => trialRequest(host, actor, id, body, false);
