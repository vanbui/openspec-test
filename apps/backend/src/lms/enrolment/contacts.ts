import type { Core } from "@strapi/strapi";
import { requireAdminActor, type AdminActor } from "../audit/admin-context";
import { runAdminRequest, type ReplayOutcome } from "../audit/replay";
import { validateLmsInput } from "../http/schemas";
import type { LmsRow } from "../model/rules";
import { checkVersion, lockedLead, refuse, writeLifecycle } from "./lifecycle";

export function checkBacklog(lead: LmsRow) {
  if (Array.isArray(lead.pendingContacts) && lead.pendingContacts.length >= 50) return refuse(409, "CONTACT_BACKLOG_FULL", "Record outstanding family contact before another decision.");
}
export type Contact = { decisionEventId: string; action: string; createdAt: string; summary: string; reason: string;
  recipient: { name: string; phone: string | null; email: string | null } };
export async function decisionRecipient(host: Core.Strapi, lead: LmsRow): Promise<Contact["recipient"]> {
  const learner = lead.provisionedUser as LmsRow | null;
  if (learner) {
    const links = await host.db.query("api::lms-guardian-link.lms-guardian-link").findMany({ where: { student: { documentId: learner.documentId }, status: "ACTIVE", guardian: { accountStatus: "active" } }, populate: ["guardian"], orderBy: [{ linkedAt: "asc" }, { documentId: "asc" }] });
    if (links[0]) {
      const guardian = links[0].guardian as LmsRow;
      const family = lead.familyEnrolment as LmsRow | null;
      const email = String(guardian.email).toLowerCase();
      const phone = String(family?.guardianEmail ?? "").toLowerCase() === email ? family?.guardianPhone
        : String(lead.guardianEmail ?? "").toLowerCase() === email ? lead.guardianPhone : null;
      return { name: String(guardian.displayName), email: String(guardian.email), phone: phone as string | null ?? null };
    }
    const adult = lead.dateOfBirth && new Date(String(lead.dateOfBirth)).getTime() <= new Date(new Date().setFullYear(new Date().getFullYear() - 18)).getTime();
    if (!adult) return refuse(409, "CONTACT_RECIPIENT_UNAVAILABLE", "An active guardian or an adult learner contact is required.");
  }
  const family = lead.familyEnrolment as LmsRow | null;
  return { name: family ? `${family.guardianFirstName} ${family.guardianLastName}` : `${lead.firstName} ${lead.lastName}`,
    email: String(family?.guardianEmail ?? lead.contactEmail), phone: (family?.guardianPhone ?? lead.contactPhone ?? null) as string | null };
}
export async function appendDecisionContact(host: Core.Strapi, actor: AdminActor, id: string, eventId: string, action: string, reason: string) {
  const lead = await lockedLead(host, actor, id);
  checkBacklog(lead);
  const decision = await host.db.query("api::lms-event-log.lms-event-log").findOne({ where: { documentId: eventId, targetDocumentId: id, targetType: "enrolment" } });
  if (!decision) throw new Error("LMS_DECISION_EVENT_REQUIRED");
  const item: Contact = { decisionEventId: eventId, action, createdAt: new Date(decision.occurredAt).toISOString(), summary: `Enrolment ${action.toLowerCase()}.`, reason, recipient: await decisionRecipient(host, lead) };
  await writeLifecycle(host, actor, lead, { pendingContacts: [...(lead.pendingContacts as Contact[] ?? []), item] });
}



export type ContactInput = { expectedUpdatedAt: string; requestId: string; decisionEventId: string; channel: "PHONE" | "IN_PERSON" | "EMAIL";
  contactedAt: string; outcome: string; sendReference?: string };
const DECISIONS = ["ENROLMENT_APPROVED", "ENROLMENT_REJECTED", "ENROLMENT_PLACED", "ENROLMENT_WITHDRAWN", "ENROLMENT_TRANSFER_RECEIVED", "ENROLMENT_TRIAL_BOOKED", "ENROLMENT_TRIAL_COMPLETED", "PLACEMENT_LINK_SENT"];

/** Recipient identity is re-resolved under the learner lock; legacy contact strings grant no guardian standing. */
async function eligibleRecipient(host: Core.Strapi, lead: LmsRow, item: Contact | null, prior: ReplayOutcome | null): Promise<string | null> {
  const learner = lead.provisionedUser as LmsRow | null;
  if (!learner) {
    const current = await decisionRecipient(host, lead);
    if (prior?.documentId || (item && (current.email !== item.recipient.email || current.phone !== item.recipient.phone))) {
      return refuse(409, "CONTACT_RECIPIENT_CHANGED", "The family contact has changed. Reload the enrolment.");
    }
    return null;
  }
  const guardians = await host.db.query("api::lms-guardian-link.lms-guardian-link").findMany({ where: { student: { documentId: learner.documentId }, status: "ACTIVE", guardian: { accountStatus: "active" } }, populate: ["guardian"] });
  for (const link of guardians) {
    const guardian = link.guardian as LmsRow;
    if (prior ? prior.documentId === guardian.documentId : item?.recipient.email?.toLowerCase() === String(guardian.email).toLowerCase()) return guardian.documentId;
  }
  const adult = lead.dateOfBirth && new Date(String(lead.dateOfBirth)).getTime() <= new Date(new Date().setFullYear(new Date().getFullYear() - 18)).getTime();
  if (adult && learner.accountStatus === "active" && (prior ? prior.documentId === learner.documentId : item?.recipient.email?.toLowerCase() === String(lead.contactEmail).toLowerCase())) return learner.documentId;
  return refuse(409, "CONTACT_RECIPIENT_CHANGED", "The family contact has changed. Reload the enrolment.");
}

export async function recordFamilyContact(host: Core.Strapi, actor: AdminActor, id: string, body: ContactInput) {
  if (actor.operation !== "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/family_contact") return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput("lms/admin-record-family-contact", { params: { enrolmentId: id }, body: { data: body } });
  let lead: LmsRow, decision: LmsRow, item: Contact | null, recipientId: string | null;
  return runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "enrolment", documentId: id } }, {
    admit: async prior => {
      lead = await lockedLead(host, actor, id);
      const stored = await host.db.query("api::lms-event-log.lms-event-log").findOne({ where: { documentId: body.decisionEventId, targetType: "enrolment", targetDocumentId: id, schemaVersion: 2, eventType: { $in: DECISIONS } } }) as LmsRow | null;
      if (!stored) return refuse(409, "CONTACT_DECISION_INVALID", "Choose an outstanding decision on this enrolment.");
      decision = stored;
      item = ((lead.pendingContacts ?? []) as Contact[]).find(contact => contact.decisionEventId === body.decisionEventId) ?? null;
      if (!prior && !item) return refuse(409, "CONTACT_DECISION_INVALID", "This decision has no outstanding contact task.");
      recipientId = await eligibleRecipient(host, lead, item, prior);
    },
    checkVersion: async () => checkVersion(lead, body.expectedUpdatedAt),
    mutate: async () => {
      const at = new Date(body.contactedAt).getTime();
      if (at < new Date(String(decision.occurredAt)).getTime() || at > Date.now()) return refuse(409, "CONTACT_TIME_INVALID", "Choose a contact time on or after the decision and no later than now.");
      const outcome = body.outcome.trim();
      if (!outcome || /\b(?:no[\s_-]*answer|unanswered|voicemail|failed|not[\s_-]*contacted|no[\s_-]*reply|unsuccessful)\b/i.test(outcome)) return refuse(409, "CONTACT_NOT_SUCCESSFUL", "Describe successful contact or keep this task outstanding.");
      // No existing service issues a verified enrolment-decision email receipt. Password/exam sends cannot qualify.
      if (body.channel === "EMAIL") return refuse(409, "CONTACT_SEND_NOT_VERIFIED", "A completed decision email is required. Record a successful phone or in-person contact instead.");
      if (body.sendReference) return refuse(400, "CONTACT_SEND_REFERENCE_UNEXPECTED", "A send reference belongs only to email contact.");
      await writeLifecycle(host, actor, lead, { pendingContacts: ((lead.pendingContacts ?? []) as Contact[]).filter(contact => contact.decisionEventId !== body.decisionEventId) });
      return { outcome: { enrolmentId: id, documentId: recipientId, status: "recorded" }, event: { eventType: "FAMILY_CONTACT_RECORDED", targetType: "enrolment", targetDocumentId: id,
        userDocumentId: (lead.provisionedUser as LmsRow | null)?.documentId ?? null, payload: { contactOutcome: "recorded", after: {
          decisionEventId: body.decisionEventId, channel: body.channel, contactedAt: body.contactedAt, contactOutcome: outcome,
        } } } };
    },
  });
}
