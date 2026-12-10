import { writeParentRole } from "../model/tutor-authority";
import { requireAdminRequestMutation } from "../audit/replay";
import { type AdminActor } from "../audit/admin-context";
import type { Core, UID } from "@strapi/strapi";
import { appendLmsEvent } from "../audit/event-log";
import { LMS_GUARDIAN_LINK_UID, withTrustedFamilyWrite, lockFamilyLearner, touchFamilyVersion } from "../model/family";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md items 1, 5 and 12: the only write paths of guardian links. Each
 * appends its event; a revoked link is never re-activated (linking again creates a new row).
 */
type Row = { id: number; documentId: string; [key: string]: unknown };
const USER = "api::idambox-user.idambox-user" as UID.ContentType;
const ROLE = "api::role.role" as UID.ContentType;

export type LinkInput = {
  guardian: string; student: string; relationship: "PARENT" | "GUARDIAN" | "CARER"; source: "ENROLMENT" | "CENTRE";
  actorDocumentId: string | null; actorRole: string; adminUserId?: number; adminRequest?: AdminActor;
};

/** Creates the ACTIVE link unless one exists; returns the active link either way. */
export async function linkGuardian(host: Core.Strapi, input: LinkInput, at = new Date()): Promise<Row> {
  return host.db.transaction(async () => {
    await lockFamilyLearner(host, input.student);
    const existing = await host.db.query(LMS_GUARDIAN_LINK_UID as UID.ContentType).findOne({ where: {
      guardian: { documentId: input.guardian }, student: { documentId: input.student }, status: "ACTIVE" } }) as Row | null;
    if (existing) return existing;
    const linkedAt = at.toISOString();
    const link = await withTrustedFamilyWrite(host, input.student, () => host.documents(LMS_GUARDIAN_LINK_UID as UID.ContentType).create({ data: {
      guardian: input.guardian, student: input.student, relationship: input.relationship, status: "ACTIVE", source: input.source, linkedAt } } as never)) as unknown as Row;
    if (input.adminRequest) {
      await requireAdminRequestMutation(host, input.adminRequest);
      if (input.adminRequest.operation !== "POST:/api/v1/lms/admin/people/{personId}/guardians") throw new Error("LMS_ADMIN_CONTEXT_REQUIRED");
    } else await appendLmsEvent(host, { eventType: "GUARDIAN_LINKED", occurredAt: linkedAt, userDocumentId: input.student, actorDocumentId: input.actorDocumentId,
      actorRole: input.actorRole, sourceType: "guardian-link", sourceId: link.id, sourceDocumentId: link.documentId, dedupeKey: `guardian-link:${link.documentId}:LINKED`,
      payload: { guardianDocumentId: input.guardian, relationship: input.relationship, source: input.source, ...(input.adminUserId !== undefined ? { adminUserId: input.adminUserId } : {}) } });
    if (!input.adminRequest) await touchFamilyVersion(host, input.student);
    return link;
  });
}

/** Revokes one ACTIVE link; false when it is not active. */
export async function revokeGuardianLink(host: Core.Strapi, linkDocumentId: string, actor: { actorDocumentId: string | null; actorRole: string; adminUserId?: number; adminRequest?: AdminActor }, at = new Date()): Promise<boolean> {
  const initial = await host.db.query(LMS_GUARDIAN_LINK_UID as UID.ContentType).findOne({ where: { documentId: linkDocumentId }, populate: ["student"] }) as Row | null;
  const learner = (initial?.student as Row | null)?.documentId;
  if (!learner) return false;
  return host.db.transaction(async () => {
    await lockFamilyLearner(host, learner);
    const link = await host.db.query(LMS_GUARDIAN_LINK_UID as UID.ContentType).findOne({ where: { documentId: linkDocumentId }, populate: { student: true, guardian: true } }) as Row | null;
    const student = (link?.student as Row | undefined)?.documentId;
    if (!link || link.status !== "ACTIVE" || !student) return false;
    const revokedAt = at.toISOString();
    await withTrustedFamilyWrite(host, student, () => host.documents(LMS_GUARDIAN_LINK_UID as UID.ContentType).update({ documentId: linkDocumentId, data: { status: "REVOKED", revokedAt, updatedAt: new Date(Math.max(at.getTime(), new Date(String(link.updatedAt)).getTime() + 1)).toISOString() } } as never));
    if (actor.adminRequest) {
      await requireAdminRequestMutation(host, actor.adminRequest);
      if (actor.adminRequest.operation !== "POST:/api/v1/lms/admin/guardian_links/{linkId}/revoke") throw new Error("LMS_ADMIN_CONTEXT_REQUIRED");
    } else await appendLmsEvent(host, { eventType: "GUARDIAN_UNLINKED", occurredAt: revokedAt, userDocumentId: student, actorDocumentId: actor.actorDocumentId,
      actorRole: actor.actorRole, sourceType: "guardian-link", sourceId: link.id, sourceDocumentId: linkDocumentId, dedupeKey: `guardian-link:${linkDocumentId}:UNLINKED`,
      payload: { guardianDocumentId: (link.guardian as Row | undefined)?.documentId ?? null, ...(actor.adminUserId !== undefined ? { adminUserId: actor.adminUserId } : {}) } });
    if (!actor.adminRequest) await touchFamilyVersion(host, student);
    return true;
  });
}

/** Merges the LMS Parent Role into a user's Roles (never removes one). */
export async function assignParentRole(host: Core.Strapi, userDocumentId: string): Promise<void> {
  const role = await host.db.query(ROLE).findOne({ where: { name: "Parent", application: { slug: "lms" } } }) as Row | null;
  if (!role) throw Object.assign(new Error("LMS_PARENT_ROLE_MISSING: the LMS catalogue has no Parent Role."), { status: 503, name: "ServiceUnavailableError", expose: true });
  const user = await host.db.query(USER).findOne({ where: { documentId: userDocumentId }, populate: { roles: { select: ["documentId"] } } }) as Row | null;
  if (!user) throw new Error("LMS_GUARDIAN_MISSING");
  if (((user.roles as Row[] | undefined) ?? []).some(entry => entry.documentId === role.documentId)) return;
  await writeParentRole(host, userDocumentId, role.documentId);
}
