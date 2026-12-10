import type { Core } from "@strapi/strapi";
import { isRegisteredSourceServiceUser } from "../../../iam/identity/source-principal";
import { admittedAdminActor, assertNoSelfAdministration, requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { runAdminRequest } from "../../audit/replay";
import { checkVersion, lockRecord, refuse } from "../../enrolment/lifecycle";
import { appendLearnerRecordOpened } from "../../family/access-events";
import { assignParentRole, linkGuardian, revokeGuardianLink } from "../../family/links";
import { recordConsent } from "../../family/consents";
import { LMS_CONSENT_KINDS, LMS_GUARDIAN_LINK_UID as LINK, LMS_LEARNER_CONSENT_UID as CONSENT, type LmsConsentKind } from "../../model/family";
import type { LmsRow } from "../../model/rules";
import type { AcademicContext } from "../../http/academic";
import { validateLmsInput } from "../../http/schemas";
import { USER, PROFILE, adminPerson, instant, learnerUserIds, personPopulate } from "./reads";

export const FAMILY = "GET:/api/v1/lms/admin/people/{personId}/family";
export const LINK_GUARDIAN = "POST:/api/v1/lms/admin/people/{personId}/guardians";
export const REVOKE_GUARDIAN = "POST:/api/v1/lms/admin/guardian_links/{linkId}/revoke";
export const RECORD_CONSENT = "POST:/api/v1/lms/admin/people/{personId}/consents";
export type FamilyInput = { requestId: string; expectedUpdatedAt: string; reason: string };
export type LinkInput = FamilyInput & { guardianEmail: string; relationship: "PARENT" | "GUARDIAN" | "CARER" };
export type ConsentInput = FamilyInput & { kind: LmsConsentKind; status: "GIVEN" | "WITHDRAWN" };
const operations: Readonly<Record<string, string>> = { [LINK_GUARDIAN]: "link-guardian", [REVOKE_GUARDIAN]: "revoke-guardian", [RECORD_CONSENT]: "record-consent" };
const missing = (): never => refuse(404, "NOT_FOUND", "LMS record was not found.");
const ineligible = (): never => refuse(409, "PERSON_INELIGIBLE", "The family parties cannot be administered here.");
const person = (host: Core.Strapi, id: string) => host.db.query(USER).findOne({ where: { documentId: id }, populate: personPopulate }) as Promise<LmsRow | null>;
async function eligible(host: Core.Strapi, row: LmsRow | null) {
  if (!row || row.accountStatus !== "active" || row.protected || row.identitySource || row.sourceExternalId != null || row.sourceIdentityKey != null
    || row.sourceDeletedAt || await isRegisteredSourceServiceUser(host, row.documentId)) ineligible();
}

/** Closed Family DTO; the legacy admin projection is deliberately not returned over this transport. */
export async function adminFamily(host: Core.Strapi, studentId: string) {
  const student = await person(host, studentId);
  if (!student || !await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: studentId } } })
    || await isRegisteredSourceServiceUser(host, studentId)) return missing();
  const links = await host.db.query(LINK).findMany({ where: { student: { documentId: studentId } }, populate: { guardian: { populate: personPopulate } }, orderBy: [{ linkedAt: "desc" }, { documentId: "asc" }] }) as LmsRow[];
  const consents = await host.db.query(CONSENT).findMany({ where: { student: { documentId: studentId } } }) as LmsRow[];
  const learners = await learnerUserIds(host, links.map(row => String((row.guardian as LmsRow).documentId)));
  return { student: adminPerson(student, true), links: links.map(row => ({ documentId: row.documentId, guardian: adminPerson(row.guardian as LmsRow, learners.has(String((row.guardian as LmsRow).documentId))),
    relationship: row.relationship, status: row.status, source: row.source, linkedAt: instant(row.linkedAt), revokedAt: row.revokedAt == null ? null : instant(row.revokedAt), updatedAt: instant(row.updatedAt) })),
    consents: LMS_CONSENT_KINDS.map(kind => { const row = consents.find(entry => entry.kind === kind); return { kind, status: row?.status ?? "NOT_GIVEN", recordedAt: row ? instant(row.recordedAt) : null, recordedVia: row?.recordedVia ?? null }; }) };
}
export async function serveAdminFamily(host: Core.Strapi, ctx: AcademicContext) {
  const actor = admittedAdminActor(host, ctx.state, FAMILY);
  await requireAdminActor(host, actor);
  const raw = ctx.request?.body;
  validateLmsInput("lms/admin-get-family", { params: { personId: ctx.params?.personId }, query: ctx.query, querystring: ctx.querystring,
    body: raw && typeof raw === "object" && !Array.isArray(raw) && !Object.keys(raw).length ? undefined : raw });
  const id = String(ctx.params?.personId), data = await adminFamily(host, id);
  await appendLearnerRecordOpened(host, { actorDocumentId: actor.documentId, actorRole: "LMS Administrator", studentDocumentId: id, resource: "family", operation: "lms/admin-get-family" });
  return { data };
}

/** All three writes share the learner/profile lock and re-resolve stored parties before replay or version checks. */
export async function writeAdminFamily(host: Core.Strapi, actor: AdminActor, id: string, body: FamilyInput | LinkInput | ConsentInput) {
  const name = operations[actor.operation];
  if (!name) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  const revoke = actor.operation === REVOKE_GUARDIAN, link = actor.operation === LINK_GUARDIAN;
  validateLmsInput(`lms/admin-${name}`, { params: { [revoke ? "linkId" : "personId"]: id }, body: { data: body } });
  const initial = revoke ? await host.db.query(LINK).findOne({ where: { documentId: id }, populate: ["student"] }) as LmsRow | null : null;
  const studentId = revoke ? (initial?.student as LmsRow | null)?.documentId : id;
  if (!studentId) return missing();
  let previousConsent: string = "NOT_GIVEN";
  let profile: LmsRow, storedLink: LmsRow | null = null, guardianId: string | undefined;
  const result = await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: revoke ? "guardian-link" : "person", documentId: id } }, {
    admit: async prior => {
      if (!await lockRecord(host, USER, studentId)) return missing();
      const student = await person(host, studentId);
      assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: [studentId] });
      await eligible(host, student);
      const found = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: studentId } } }) as LmsRow | null;
      if (!found || !await lockRecord(host, PROFILE, found.documentId)) return missing();
      profile = (await host.db.query(PROFILE).findOne({ where: { documentId: found.documentId } })) as LmsRow;
      const parties: string[] = [];
      if (revoke) {
        storedLink = await host.db.query(LINK).findOne({ where: { documentId: id }, populate: ["student", "guardian"] }) as LmsRow | null;
        if (!storedLink || (storedLink.student as LmsRow)?.documentId !== studentId) return missing();
        guardianId = (storedLink.guardian as LmsRow)?.documentId;
        if (!guardianId) return ineligible();
        parties.push(guardianId);
      } else if (link) {
        const matches = await host.db.query(USER).findMany({ where: { email: { $eqi: (body as LinkInput).guardianEmail.trim().toLowerCase() } }, limit: 2 });
        if (matches.length !== 1) return ineligible();
        guardianId = matches[0].documentId;
        parties.push(guardianId!);
      } else {
        const current = await host.db.query(CONSENT).findOne({ where: { student: { documentId: studentId }, kind: (body as ConsentInput).kind } });
        previousConsent = String(current?.status ?? "NOT_GIVEN");
        const active = await host.db.query(LINK).findMany({ where: { student: { documentId: studentId }, status: "ACTIVE" }, populate: ["guardian"] }) as LmsRow[];
        parties.push(...active.map(row => (row.guardian as LmsRow).documentId));
      }
      if (prior?.guardianId) {
        // Replay is bound to the stored guardian, even if email ownership changes later.
        parties.push(String(prior.guardianId));
        if (guardianId !== prior.guardianId) return ineligible();
      }
      assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: parties });
      // Serialize identity/Role changes of the resolved guardians in a stable order.
      for (const party of [...new Set(parties)].sort()) {
        if (!await lockRecord(host, USER, party)) return ineligible();
        const stored = await person(host, party);
        await eligible(host, stored);
        if (link && String(stored!.email).trim().toLowerCase() !== (body as LinkInput).guardianEmail.trim().toLowerCase()) return ineligible();
      }
      if (guardianId === studentId) return ineligible();
    },
    checkVersion: async () => {
      checkVersion(revoke ? storedLink! : profile, body.expectedUpdatedAt);
      if (revoke && storedLink!.status !== "ACTIVE") return refuse(409, "LINK_NOT_ACTIVE", "This guardian link is already revoked.");
      if (link && await host.db.query(LINK).findOne({ where: { student: { documentId: studentId }, guardian: { documentId: guardianId }, status: "ACTIVE" } })) return refuse(409, "GUARDIAN_ALREADY_LINKED", "This guardian is already linked.");
    },
    mutate: async () => {
      if (link) {
        await assignParentRole(host, guardianId!);
        await linkGuardian(host, { student: studentId, guardian: guardianId!, relationship: (body as LinkInput).relationship, source: "CENTRE", actorDocumentId: actor.documentId, actorRole: "LMS Administrator", adminRequest: actor });
      } else if (revoke) {
        await revokeGuardianLink(host, id, { actorDocumentId: actor.documentId, actorRole: "LMS Administrator", adminRequest: actor });
      } else {
        await recordConsent(host, { student: studentId, kind: (body as ConsentInput).kind, status: (body as ConsentInput).status, via: "CENTRE", actorDocumentId: actor.documentId, actorRole: "LMS Administrator", note: body.reason, adminRequest: actor });
      }
      // W for link/consent is the learner profile; revoke uses the stored link's version.
      await host.documents(PROFILE).update({ documentId: profile.documentId, data: { updatedAt: new Date(Math.max(Date.now(), new Date(String(profile.updatedAt)).getTime() + 1)).toISOString() } } as never);
      return { outcome: { documentId: studentId, ...(guardianId ? { guardianId } : {}) }, event: { eventType: link ? "GUARDIAN_LINKED" as const : revoke ? "GUARDIAN_UNLINKED" as const : "CONSENT_RECORDED" as const,
        targetType: revoke ? "guardian-link" : "person", targetDocumentId: id, userDocumentId: studentId, reason: body.reason,
        payload: { resource: "family", ...(link || revoke ? {} : { before: { consentKind: (body as ConsentInput).kind, consentStatus: previousConsent } }), after: link || revoke ? { guardianId: guardianId!, status: revoke ? "REVOKED" : "ACTIVE" } : { consentKind: (body as ConsentInput).kind, consentStatus: (body as ConsentInput).status } } } };
    },
  });
  return { data: await adminFamily(host, String(result.outcome.documentId)) };
}
