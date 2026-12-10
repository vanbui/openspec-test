import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import type { Knex } from "knex";
import { appendLmsEvent } from "../audit/event-log";
import { validateLmsInput } from "../http/schemas";
import type { LmsRuleContext, LmsRow } from "../model/rules";
import { runEnrolmentUserCreate } from "../../iam/identity/write-context";
import { KeycloakProvisioningError } from "../../keycloak/admin-client";
import { isApplicationEnabled } from "../../platform/application-config";
import { claimPasswordSetupAttempt, sendEnrolmentPasswordSetup, type PasswordSetupOutcome } from "./password-setup";
import { recordConsent } from "../family/consents";
import { assignParentRole, linkGuardian } from "../family/links";
import { LMS_CONSENT_KINDS } from "../model/family";

const LEAD = "api::lms-enrolment.lms-enrolment";
const USER = "api::idambox-user.idambox-user";
const PROFILE = "api::lms-learner-profile.lms-learner-profile";
export type LockedEnrolment = Readonly<{
  id: number; documentId: string; firstName: string; lastName: string; contactEmail: string;
}>;
/** Test transport overrides join the supplied local transaction. */
export type EnrolmentProvisioner = (host: Core.Strapi, lead: LockedEnrolment, trx: Knex.Transaction) => Promise<{ documentId: string; externalSubject?: string | null }>;
const overrides = new WeakMap<Core.Strapi, EnrolmentProvisioner>();
const fail = (status: number, message: string): never => {
  throw Object.assign(new Error(message), { status, name: status === 409 ? "ConflictError" : status === 404 ? "NotFoundError" : "ForbiddenError", expose: true });
};

async function provisionEnrolmentUser(host: Core.Strapi, lead: LockedEnrolment, trx: Knex.Transaction) {
  const provision = process.env.NODE_ENV === "test" ? overrides.get(host) : undefined;
  if (provision) return provision(host, lead, trx);
  const email = lead.contactEmail.trim().toLowerCase();
  if (await host.documents(USER).count({ filters: { $or: [{ email: { $eqi: email } }, { username: { $eqi: email } }] } })) {
    return adminResolution();
  }
  const cap: IdentityCreate = { host, trx, lead, consumed: false, active: true };
  try {
    return await identityCreate.run(cap, () => runEnrolmentUserCreate(host));
  } catch (error) {
    if (error instanceof KeycloakProvisioningError && error.status === 409) return adminResolution();
    throw error;
  } finally { cap.active = false; }
}

/** Administrative provisioning consumes the same locked-lead identity capability as the retained wrapper. */
export async function provisionAdminEnrolmentUser(host: Core.Strapi, actor: import("../audit/admin-context").AdminActor, lead: LockedEnrolment, trx: Knex.Transaction) {
  const { requireAdminActor, assertNoSelfAdministration } = await import("../audit/admin-context");
  const stored = await requireAdminActor(host, actor);
  if (actor.operation !== "POST:/api/v1/lms/admin/enrolments/{enrolmentId}/approve" || !host.db.inTransaction()
    || (await host.db.transaction()).get() !== trx) throw new Error("IAM_IDENTITY_FORBIDDEN");
  assertNoSelfAdministration(stored, { applicantEmail: lead.contactEmail });
  return provisionEnrolmentUser(host, lead, trx);
}

/** In-process test transport only; no request field can select or bypass the identity boundary. */
export function setEnrolmentProvisionerForTests(host: Core.Strapi, provision: EnrolmentProvisioner): () => void {
  if (process.env.NODE_ENV !== "test") throw new Error("LMS_TEST_PROVISIONER_FORBIDDEN");
  const previous = overrides.get(host);
  overrides.set(host, provision);
  return () => { if (previous) overrides.set(host, previous); else overrides.delete(host); };
}

function adminResolution(): never {
  throw Object.assign(new Error("LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED: identity requires administrator resolution."), {
    status: 409, code: "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED", name: "ConflictError", expose: true,
  });
}

type IdentityCreate = { host: Core.Strapi; trx: Knex.Transaction; lead: LockedEnrolment; consumed: boolean; active: boolean };
const identityCreate = new AsyncLocalStorage<IdentityCreate>();

/** Only this workflow constructs the single-use, transaction-bound locked-lead intent. */
export async function consumeEnrolmentIdentityCreate(host: Core.Strapi) {
  const cap = identityCreate.getStore();
  if (!cap || !cap.active || cap.consumed || cap.host !== host || !host.db.inTransaction()
    || (await host.db.transaction()).get() !== cap.trx) throw new Error("IAM_IDENTITY_FORBIDDEN");
  cap.consumed = true;
  const email = cap.lead.contactEmail.trim().toLowerCase();
  // Amendment 1, section 1: the lead's names, so Keycloak does not ask for them at first sign-in.
  return Object.freeze({ username: email, email, firstName: String(cap.lead.firstName).trim(), lastName: String(cap.lead.lastName).trim(),
    displayName: `${cap.lead.firstName} ${cap.lead.lastName}`, accountStatus: "active" as const, protected: false });
}

type Capability = {
  host: Core.Strapi; trx: Knex.Transaction; lead: LmsRow; adminId: number; userId: number;
  data: Record<string, unknown>; active: boolean; consumed: boolean;
};
const transition = new AsyncLocalStorage<Capability>();

/** A read-only predicate; only the approval workflow below can construct the capability. */
export async function isEnrolmentApprovalWrite(context: LmsRuleContext, current: LmsRow | null): Promise<boolean> {
  const cap = transition.getStore();
  return !!cap && cap.active && !cap.consumed && cap.host === context.strapi && context.uid === LEAD
    && context.action === "update" && current?.id === cap.lead.id && context.params.data === cap.data
    && cap.host.db.inTransaction() && (await cap.host.db.transaction()).get() === cap.trx;
}

/** Consume one database write, bound to the exact lead, admin, transaction, field set and user. */
export async function consumeEnrolmentApprovalWrite(host: Core.Strapi, event: {
  action?: string; params: { where?: Record<string, unknown>; data?: Record<string, unknown> };
}): Promise<boolean> {
  const cap = transition.getStore();
  if (!cap || !cap.active || cap.consumed || cap.host !== host || event.action !== "beforeUpdate"
    || event.params.data !== cap.data || Object.keys(event.params.where ?? {}).length !== 1
    || event.params.where?.id !== cap.lead.id || !host.db.inTransaction()
    || (await host.db.transaction()).get() !== cap.trx) return false;
  if (Object.keys(cap.data).some(key => !["enrolmentStatus", "provisionedUser", "lifecycleStatus", "updatedAt"].includes(key))
    || cap.data.lifecycleStatus !== null || cap.data.enrolmentStatus !== "APPROVED" || cap.data.provisionedUser !== cap.userId) return false;
  const current = await host.db.query(LEAD).findOne({ where: { id: cap.lead.id }, populate: ["provisionedUser"] });
  if (!current || current.enrolmentStatus !== "PENDING" || current.provisionedUser
    || !await host.db.query("admin::user").findOne({ where: { id: cap.adminId, isActive: true } })) return false;
  cap.consumed = true;
  return true;
}

type ApprovalInput = { params?: unknown; query?: unknown; body?: unknown; querystring?: string };
export async function approveEnrolment(host: Core.Strapi, adminId: number, input: ApprovalInput) {
  const valid = validateLmsInput("lms/legacy-admin-approve-enrolment", input);
  if (!isApplicationEnabled("lms")) return fail(403, "LMS application behavior is disabled.");
  const { enrolmentId } = valid.params as { enrolmentId: string };
  let remoteSubject: string | null = null;
  type ApprovalData = { documentId: string; enrolmentStatus: "APPROVED"; provisionedUser: { documentId: string }; passwordSetup?: PasswordSetupOutcome };
  let outcome: { body: { data: ApprovalData }; transition?: { userDocumentId: string; externalSubject: string | null };
    guardian?: { userDocumentId: string; externalSubject: string | null } };
  try {
    outcome = await host.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      const meta = host.db.metadata.get(LEAD);
      const column = (meta.attributes.documentId as { columnName: string }).columnName;
      // First statement reserves SQLite's writer and locks the matching PostgreSQL row before deciding reads.
      const count = await host.db.getConnection(meta.tableName).transacting(trx).where(column, enrolmentId)
        .update({ [column]: trx.ref(column) });
      if (!count) return fail(404, "LMS enrolment was not found.");
      const lead = await host.db.query(LEAD).findOne({ where: { documentId: enrolmentId }, populate: ["provisionedUser", "campus", "familyEnrolment"] });
      if (!lead) return fail(404, "LMS enrolment was not found.");
      const result = (userDocumentId: string): { body: { data: ApprovalData } } => ({ body: { data: {
        documentId: enrolmentId, enrolmentStatus: "APPROVED", provisionedUser: { documentId: userDocumentId },
      } } });
      if (lead.enrolmentStatus === "APPROVED" && lead.provisionedUser) {
        const profile = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: lead.provisionedUser.documentId }, enrolmentSource: "ENROL" } });
        const event = await host.db.query("api::lms-event-log.lms-event-log").findOne({ where: { dedupeKey: `enrolment:${enrolmentId}:APPROVED` } });
        if (profile && event) return result(lead.provisionedUser.documentId);
      }
      if (lead.enrolmentStatus !== "PENDING" || lead.provisionedUser) return fail(409, "LMS enrolment cannot be approved in its current state.");
      // lms-phase-20-families-consent item 3: no child is ever provisioned onto a parent's email (decision 6, Phase 25).
      if (lead.familyEnrolment && lead.childHasOwnEmail === false) {
        throw Object.assign(new Error("LMS_ENROLMENT_SIGN_IN_REQUIRED: This learner needs a sign-in of their own (decision 6, Phase 25)."),
          { status: 409, code: "LMS_ENROLMENT_SIGN_IN_REQUIRED", name: "ConflictError", expose: true });
      }
      const userRef = await provisionEnrolmentUser(host, Object.freeze({ id: lead.id, documentId: enrolmentId,
        firstName: lead.firstName, lastName: lead.lastName, contactEmail: lead.contactEmail }), trx);
      remoteSubject = userRef.externalSubject ?? null;
      const user = await host.db.query(USER).findOne({ where: { documentId: userRef.documentId } });
      if (!user) return fail(409, "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED: provisioned user is unavailable.");
      // Legacy approval has no recorded placement decision; retain a review-needed null lifecycle.
      const data = { enrolmentStatus: "APPROVED", provisionedUser: user.id, lifecycleStatus: null };
      const cap: Capability = { host, trx, lead, adminId, userId: user.id, data, active: true, consumed: false };
      try {
        await transition.run(cap, () => host.db.query(LEAD).update({ where: { id: lead.id }, data }));
        if (!cap.consumed) throw new Error("LMS_ENROLMENT_TRANSITION_NOT_GUARDED");
      } finally { cap.active = false; }
      await host.documents(PROFILE).create({ data: {
        idamboxUser: user.documentId, enrolmentSource: "ENROL", campus: lead.campus?.documentId,
        contactPhone: lead.contactPhone, guardianName: lead.guardianName, guardianEmail: lead.guardianEmail, guardianPhone: lead.guardianPhone,
      } });
      await appendLmsEvent(host, { eventType: "APPROVED", occurredAt: new Date(), userDocumentId: user.documentId,
        actorRole: "Admin", sourceType: "enrolment", sourceId: lead.id, sourceDocumentId: enrolmentId,
        dedupeKey: `enrolment:${enrolmentId}:APPROVED`, payload: { adminId } });
      const guardian = lead.familyEnrolment ? await approveFamilyGuardian(host, trx, lead, user.documentId as string, enrolmentId, adminId) : undefined;
      return { ...result(user.documentId), transition: { userDocumentId: user.documentId, externalSubject: (user.externalSubject as string | null) ?? null },
        ...(guardian ? { guardian } : {}) };
    });
  } catch (error) {
    if (remoteSubject) host.log.error("LMS_ENROLMENT_RECONCILIATION_REQUIRED", {
      remoteSubject, leadDocumentId: enrolmentId,
    });
    throw error;
  }
  // Amendment 1, section 2: only after commit and only for this call's transition; a replay sends nothing.
  if (!outcome.transition) return outcome.body;
  claimPasswordSetupAttempt(enrolmentId);
  // Amendment 2, question 2 (A): the documented response carries the outcome; a replay omits it.
  const passwordSetup = await sendEnrolmentPasswordSetup(host, { enrolmentDocumentId: enrolmentId, ...outcome.transition }, "approval");
  // A guardian created by this approval gets the same password-setup email; the response keeps reporting the learner's.
  if (outcome.guardian) await sendEnrolmentPasswordSetup(host, { enrolmentDocumentId: enrolmentId, ...outcome.guardian }, "approval");
  return { data: { ...outcome.body.data, passwordSetup } satisfies ApprovalData };
}

/**
 * lms-phase-20-families-consent item 5: inside the approval transaction, after the learner is provisioned, find or
 * provision the guardian by email, merge the LMS Parent Role, create the ACTIVE link and store the child's consents.
 * Returns the guardian's password-setup target when this approval created the guardian.
 */
export async function approveFamilyGuardian(host: Core.Strapi, trx: Knex.Transaction, lead: LmsRow, learner: string, enrolmentId: string, actor: number | import("../audit/admin-context").AdminActor) {
  if (typeof actor !== "number") await (await import("../audit/admin-context")).requireAdminActor(host, actor);
  const family = lead.familyEnrolment as LmsRow;
  const meta = host.db.metadata.get("api::lms-family-enrolment.lms-family-enrolment");
  const column = (meta.attributes.documentId as { columnName: string }).columnName;
  await host.db.getConnection(meta.tableName).transacting(trx).where(column, family.documentId).update({ [column]: trx.ref(column) });
  const email = String(family.guardianEmail ?? "").trim().toLowerCase();
  let guardian = await host.db.query(USER).findOne({ where: { $or: [{ email: { $eqi: email } }, { username: { $eqi: email } }] } }) as LmsRow | null;
  let created: { userDocumentId: string; externalSubject: string | null } | undefined;
  if (guardian && guardian.accountStatus !== "active") {
    throw Object.assign(new Error("LMS_GUARDIAN_INACTIVE: the guardian's account is not active."), { status: 409, code: "LMS_GUARDIAN_INACTIVE", name: "ConflictError", expose: true });
  }
  if (!guardian) {
    const ref = await provisionEnrolmentUser(host, Object.freeze({ id: lead.id, documentId: enrolmentId, firstName: String(family.guardianFirstName),
      lastName: String(family.guardianLastName), contactEmail: email }), trx);
    guardian = await host.db.query(USER).findOne({ where: { documentId: ref.documentId } }) as LmsRow | null;
    if (!guardian) return fail(409, "LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED: provisioned guardian is unavailable.");
    created = { userDocumentId: guardian.documentId, externalSubject: (guardian.externalSubject as string | null) ?? null };
  }
  if (guardian.documentId === learner) {
    throw Object.assign(new Error("LMS_GUARDIAN_IS_LEARNER: the guardian email is the learner's own."), { status: 409, code: "LMS_GUARDIAN_IS_LEARNER", name: "ConflictError", expose: true });
  }
  if (typeof actor !== "number") {
    const context = await import("../audit/admin-context");
    context.assertNoSelfAdministration(await context.requireAdminActor(host, actor), { personDocumentIds: [guardian.documentId] });
  }
  await assignParentRole(host, guardian.documentId);
  await linkGuardian(host, { guardian: guardian.documentId, student: learner, relationship: family.relationship as "PARENT" | "GUARDIAN" | "CARER",
    source: "ENROLMENT", actorDocumentId: typeof actor === "number" ? null : actor.documentId,
    actorRole: typeof actor === "number" ? "Admin" : "LMS Administrator", ...(typeof actor === "number" ? { adminUserId: actor } : {}) });
  const requested = (lead.requestedConsents ?? {}) as Record<string, unknown>;
  for (const kind of LMS_CONSENT_KINDS) {
    // An unticked box is "not given" (no row), never "withdrawn": nothing was given to withdraw.
    if (requested[kind] !== true) continue;
    await recordConsent(host, { student: learner, kind, status: "GIVEN", via: "ENROLMENT",
      actorDocumentId: guardian.documentId, actorRole: "Parent" });
  }
  return created;
}

/** Relation persistence belonging to the already consumed legacy approval only. */
export async function approvalRelationWrite(host: Core.Strapi, id: unknown): Promise<boolean> {
  const cap = transition.getStore();
  return !!cap && cap.active && cap.consumed && cap.host === host && cap.lead.id === id
    && host.db.inTransaction() && (await host.db.transaction()).get() === cap.trx;
}
