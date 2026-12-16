import { AsyncLocalStorage } from "node:async_hooks";
import type { Core, UID } from "@strapi/strapi";
import type { Knex } from "knex";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";
import { isWithinTransaction } from "../../platform/database-transaction";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md items 1 to 3: guardian links, learner consents, family
 * enrolments and the optional family fields on enrolments. One ACTIVE link per guardian and Student and one consent per
 * Student and kind are service checks, serialized on PostgreSQL by a lock on the Student's IdamBox User row (the
 * relations live in link tables, so no single index can hold them; the Phase 19 parent-row pattern).
 */
export const LMS_GUARDIAN_LINK_UID = "api::lms-guardian-link.lms-guardian-link";
export const LMS_LEARNER_CONSENT_UID = "api::lms-learner-consent.lms-learner-consent";
export const LMS_FAMILY_ENROLMENT_UID = "api::lms-family-enrolment.lms-family-enrolment";
const ENROLMENT = "api::lms-enrolment.lms-enrolment";
const USER = "api::idambox-user.idambox-user";
const CAMPUS = "api::lms-campus.lms-campus";
const SUBJECT = "api::lms-subject.lms-subject";

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);
export const LMS_CONSENT_KINDS = Object.freeze(["AI_MARKING", "MEDIA", "COMMUNICATION"] as const);
export type LmsConsentKind = typeof LMS_CONSENT_KINDS[number];
const YEAR_LEVELS = new Set(["Y1", "Y2", "Y3", "Y4", "Y5", "Y6", "Y7", "Y8", "Y9", "Y10", "Y11", "Y12"]);

/*
 * The trusted-change capability: a Student documentId whose family service write is in progress. Module-private, so no
 * request input or content-manager edit can grant it; every link and consent change goes through a service that also
 * appends its event (items 1, 2 and 12).
 */
type FamilyWrite = { host: Core.Strapi; student: string; trx: Knex.Transaction; active: boolean };
const trustedWrites = new AsyncLocalStorage<FamilyWrite>();
export async function withTrustedFamilyWrite<T>(host: Core.Strapi, studentDocumentId: string, write: () => Promise<T>): Promise<T> {
  if (!host.db.inTransaction()) return host.db.transaction(() => withTrustedFamilyWrite(host, studentDocumentId, write));
  const cap: FamilyWrite = { host, student: studentDocumentId, trx: (await host.db.transaction()).get(), active: true };
  try { return await trustedWrites.run(cap, write); } finally { cap.active = false; }
}
const trusted = (host: object, studentDocumentId: string | undefined) => {
  const cap = trustedWrites.getStore();
  return !!cap && cap.active && cap.host === host && cap.student === studentDocumentId;
};
async function databaseAuthority(host: Core.Strapi): Promise<FamilyWrite | null> {
  const cap = trustedWrites.getStore();
  return cap?.active && cap.host === host && await isWithinTransaction(host, cap.trx) ? cap : null;
}

const value = (context: LmsRuleContext, current: LmsRow | null, field: string): unknown => {
  const next = context.params.data?.[field];
  return next === undefined ? current?.[field] : next;
};
const relation = (context: LmsRuleContext, current: LmsRow | null, attribute: string): string[] =>
  effectiveRelationIds(persistedRelationIds(current?.[attribute]), context.params.data?.[attribute]);
const instant = (input: unknown): number => {
  const time = input instanceof Date ? input.getTime() : typeof input === "string" ? Date.parse(input) : Number.NaN;
  return Number.isFinite(time) ? time : Number.NaN;
};
const invalid = (message: string): never => { throw new LmsDomainError("LMS_FIELD_INVALID", message); };
const actionRequired = (): never => { throw new LmsDomainError("LMS_FAMILY_ACTION_REQUIRED", "Guardian links and consents change only through the family actions."); };

async function user(context: LmsRuleContext, documentId: string): Promise<LmsRow | null> {
  return await context.strapi.db.query(USER as UID.ContentType).findOne({ where: { documentId } }) as LmsRow | null;
}

async function checkGuardianLink(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") actionRequired();
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const guardians = relation(context, current, "guardian"), students = relation(context, current, "student");
  if (guardians.length !== 1 || students.length !== 1) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A guardian link needs its guardian and Student.");
  if (!trusted(context.strapi, students[0])) actionRequired();
  if (current && (guardians[0] !== persistedRelationIds(current.guardian)[0] || students[0] !== persistedRelationIds(current.student)[0])) {
    throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "A guardian link cannot move to another guardian or Student.");
  }
  if (guardians[0] === students[0]) invalid("A guardian cannot be their own guardian.");
  if (!await user(context, guardians[0]) || !await user(context, students[0])) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The guardian or Student is missing.");
  const status = value(context, current, "status") ?? "ACTIVE";
  if (current?.status === "REVOKED" && status !== "REVOKED") invalid("A revoked link stays revoked; link again instead.");
  const revokedAt = value(context, current, "revokedAt");
  if ((status === "REVOKED") !== (revokedAt != null)) invalid("A revoked link has its revoke time, and only a revoked one.");
  if (revokedAt != null && Number.isNaN(instant(revokedAt))) invalid("The revoke time is invalid.");
  if (Number.isNaN(instant(value(context, current, "linkedAt")))) invalid("A guardian link needs its link time.");
  if (status === "ACTIVE") {
    const other = await context.strapi.db.query(LMS_GUARDIAN_LINK_UID as UID.ContentType).findOne({ where: {
      guardian: { documentId: guardians[0] }, student: { documentId: students[0] }, status: "ACTIVE",
      ...(current ? { documentId: { $ne: current.documentId } } : {}) } });
    if (other) throw new LmsDomainError("LMS_DUPLICATE_KEY", "This guardian is already linked to this Student.");
  }
}

async function checkConsent(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") actionRequired();
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const students = relation(context, current, "student");
  if (students.length !== 1) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A consent needs its Student.");
  if (!trusted(context.strapi, students[0])) actionRequired();
  if (current && students[0] !== persistedRelationIds(current.student)[0]) throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "A consent cannot move to another Student.");
  const kind = value(context, current, "kind");
  if (current && kind !== current.kind) throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "A consent keeps its kind.");
  if (!LMS_CONSENT_KINDS.includes(kind as LmsConsentKind)) invalid("A consent needs its kind.");
  if (!await user(context, students[0])) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The Student is missing.");
  if (Number.isNaN(instant(value(context, current, "recordedAt")))) invalid("A consent needs its recorded time.");
  if (!current) {
    const other = await context.strapi.db.query(LMS_LEARNER_CONSENT_UID as UID.ContentType).findOne({ where: { student: { documentId: students[0] }, kind } });
    if (other) throw new LmsDomainError("LMS_DUPLICATE_KEY", "This Student already has a consent of this kind.");
  }
}

async function checkFamilyEnrolment(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") {
    if (current && await context.strapi.db.query(ENROLMENT as UID.ContentType).findOne({ where: { familyEnrolment: { documentId: current.documentId } } })) {
      throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Enrolments still belong to this family enrolment.");
    }
    return;
  }
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const campuses = relation(context, current, "campus");
  if (campuses.length !== 1 || !await context.strapi.db.query(CAMPUS as UID.ContentType).findOne({ where: { documentId: campuses[0] } })) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A family enrolment needs its campus.");
  }
  if (current && campuses[0] !== persistedRelationIds(current.campus)[0]) throw new LmsDomainError("LMS_IMMUTABLE_IDENTITY", "A family enrolment keeps its campus.");
  if (Number.isNaN(instant(value(context, current, "submittedAt")))) invalid("A family enrolment needs its submitted time.");
}

/** The optional family fields on an enrolment (item 3). Status and provisioning stay with the people rules. */
async function checkEnrolmentFamilyFields(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  const birth = value(context, current, "dateOfBirth");
  if (birth != null) {
    if (typeof birth !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birth) || Number.isNaN(Date.parse(`${birth}T00:00:00Z`))) invalid("The date of birth is invalid.");
    if ((birth as string) >= new Date().toISOString().slice(0, 10)) invalid("A date of birth is in the past.");
  }
  const year = value(context, current, "yearLevel");
  if (year != null && !YEAR_LEVELS.has(year as string)) invalid("yearLevel holds an unknown value.");
  if (context.params.data?.subjects !== undefined) {
    const subjects = relation(context, current, "subjects");
    if (subjects.length > 10) invalid("An enrolment names at most 10 subjects.");
    const found = subjects.length ? await context.strapi.db.query(SUBJECT as UID.ContentType).count({ where: { documentId: { $in: subjects } } }) : 0;
    if (found !== subjects.length) throw new LmsDomainError("LMS_REQUIRED_RELATION", "A subject is missing.");
  }
  const families = relation(context, current, "familyEnrolment");
  if (families.length === 1) {
    const family = await context.strapi.db.query(LMS_FAMILY_ENROLMENT_UID as UID.ContentType).findOne({ where: { documentId: families[0] }, populate: { campus: true } }) as LmsRow | null;
    if (!family) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The family enrolment is missing.");
    const campus = relation(context, current, "campus");
    if (campus.length !== 1 || campus[0] !== persistedRelationIds(family.campus)[0]) invalid("A family's enrolments share its campus.");
  }
}

/** Campus side: a campus with family enrolments cannot be deleted. */
async function guardCampusFamilies(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action !== "delete" || !current) return;
  if (await context.strapi.db.query(LMS_FAMILY_ENROLMENT_UID as UID.ContentType).findOne({ where: { campus: { documentId: current.documentId } } })) {
    throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Family enrolments still reference this campus.");
  }
}

export const familyRules: readonly LmsDocumentRule[] = [
  { uid: LMS_GUARDIAN_LINK_UID, actions: LMS_WRITE_ACTIONS, check: checkGuardianLink },
  { uid: LMS_LEARNER_CONSENT_UID, actions: LMS_WRITE_ACTIONS, check: checkConsent },
  { uid: LMS_FAMILY_ENROLMENT_UID, actions: LMS_WRITE_ACTIONS, check: checkFamilyEnrolment },
  { uid: ENROLMENT, actions: LMS_WRITE_ACTIONS, check: checkEnrolmentFamilyFields },
  { uid: CAMPUS, actions: LMS_WRITE_ACTIONS, check: guardCampusFamilies },
];

/**
 * Serialize link and consent writes per Student on PostgreSQL (FOR NO KEY UPDATE on the Student's IdamBox User row),
 * so the one-ACTIVE-link and one-consent-per-kind checks cannot race. Registered ahead of the rule middleware, it opens
 * the transaction the rule and the write join. SQLite serializes writers already.
 */
export function registerFamilySerialization(strapi: Core.Strapi): void {
  strapi.documents.use(async (context, next) => {
    if (![LMS_GUARDIAN_LINK_UID, LMS_LEARNER_CONSENT_UID].includes(context.uid) || !["create", "update"].includes(context.action)) return next();
    return strapi.db.transaction(async ({ trx }: { trx: Knex.Transaction }) => {
      if (strapi.db.dialect.client === "postgres") {
        let ids: string[] = [];
        // Malformed relation input is refused by the rule; it only skips the lock here.
        try { ids = effectiveRelationIds([], (context.params as { data?: Record<string, unknown> }).data?.student); } catch { ids = []; }
        if (!ids.length && context.action === "update") {
          const documentId = (context.params as { documentId?: string }).documentId;
          const row = documentId ? await strapi.db.query(context.uid as UID.ContentType).findOne({ where: { documentId }, populate: { student: true } }) as LmsRow | null : null;
          ids = persistedRelationIds(row?.student);
        }
        const meta = strapi.db.metadata.get(USER as UID.ContentType);
        const documentId = meta.attributes.documentId as { columnName?: string } | undefined;
        if (!documentId?.columnName) throw new Error("LMS_DATABASE_INVARIANT_VIOLATION");
        if (ids.length === 1) await strapi.db.getConnection(meta.tableName).transacting(trx).where(documentId.columnName, ids[0]).forNoKeyUpdate().select("id");
      }
      return next();
    });
  });
}

/** Guard scalar and relation-only persistence below the Document Service, including unmanaged inverse edits. */
export function registerFamilyDatabaseGuard(host: Core.Strapi, translate: (error: unknown) => unknown): void {
  const family = [LMS_GUARDIAN_LINK_UID, LMS_LEARNER_CONSENT_UID];
  const fail = (): never => { try { return actionRequired(); } catch (error) { throw translate(error); } };
  const guard = async (event: { action: string; model: { uid: string }; params: { where?: Record<string, unknown>; data?: Record<string, unknown> } }) => {
    const cap = await databaseAuthority(host);
    if (!cap || !["beforeCreate", "beforeUpdate"].includes(event.action)) return fail();
    if (event.action === "beforeUpdate") {
      const row = await host.db.query(event.model.uid as UID.ContentType).findOne({ where: event.params.where, populate: ["student"] }) as LmsRow | null;
      if ((row?.student as LmsRow | null)?.documentId !== cap.student) return fail();
    }
  };
  host.db.lifecycles.subscribe({ models: family, beforeCreate: guard, beforeUpdate: guard, beforeDelete: guard,
    beforeCreateMany: guard, beforeUpdateMany: guard, beforeDeleteMany: guard });
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  const inverseCache = new Map<unknown, string[]>();
  const inverses = (uid: unknown) => {
    if (!inverseCache.has(uid)) {
      const attrs = typeof uid === "string" && host.db.metadata.has(uid) ? host.db.metadata.get(uid).attributes : {};
      inverseCache.set(uid, Object.entries(attrs).filter(([, attr]) => family.includes((attr as { target?: string }).target ?? "")).map(([key]) => key));
    }
    return inverseCache.get(uid)!;
  };
  if (!manager) return;
  for (const method of ["attachRelations", "updateRelations", "deleteRelations"]) {
    const original = manager[method];
    manager[method] = async function (uid, id, data, ...rest) {
      if (family.includes(String(uid))) {
        const cap = await databaseAuthority(host);
        if (!cap || method === "deleteRelations") return fail();
        // Every relation write must belong to this learner, including direct entity-manager calls.
        const values = data && typeof data === "object" ? data as Record<string, unknown> : {};
        const student = await host.db.query(USER as UID.ContentType).findOne({ where: { documentId: cap.student } });
        if (!student) return fail();
        if ("student" in values) {
          const raw = values.student;
          const delta = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
          const refs = delta && ("set" in delta || "connect" in delta) ? delta.set ?? delta.connect : raw;
          const entries = Array.isArray(refs) ? refs : [refs];
          if (delta?.disconnect && (delta.disconnect as unknown[]).length) return fail();
          if (entries.length !== 1) return fail();
          const ref = entries[0];
          const key = ref && typeof ref === "object" ? (ref as { id?: unknown; documentId?: unknown }).id ?? (ref as { documentId?: unknown }).documentId : ref;
          if (key !== student.id && key !== cap.student) return fail();
        } else {
          const row = await host.db.query(uid as UID.ContentType).findOne({ where: { id }, populate: ["student"] }) as LmsRow | null;
          if ((row?.student as LmsRow | null)?.documentId !== cap.student) return fail();
        }
      } else {
        const fields = inverses(uid), values = data && typeof data === "object" ? data as Record<string, unknown> : {};
        if (fields.length && (method === "deleteRelations" || fields.some(field => field in values))) return fail();
      }
      return original.call(this, uid, id, data, ...rest);
    };
  }
}

/** Acquire before reading current links/consents; SQLite reserves its writer and PostgreSQL locks the learner. */
export async function lockFamilyLearner(host: Core.Strapi, student: string): Promise<void> {
  const trx = (await host.db.transaction()).get();
  const meta = host.db.metadata.get(USER as UID.ContentType);
  const column = (meta.attributes.documentId as { columnName: string }).columnName;
  await host.db.getConnection(meta.tableName).transacting(trx).where(column, student).update({ [column]: trx.ref(column) });
}

/** Legacy/Parent changes invalidate the portal's learner-profile family version too. */
export async function touchFamilyVersion(host: Core.Strapi, student: string): Promise<void> {
  const uid = "api::lms-learner-profile.lms-learner-profile";
  const profile = await host.db.query(uid).findOne({ where: { idamboxUser: { documentId: student } } });
  if (!profile) return; // Provisioning may not have created the profile yet.
  await host.documents(uid).update({ documentId: profile.documentId, data: {
    updatedAt: new Date(Math.max(Date.now(), new Date(String(profile.updatedAt)).getTime() + 1)).toISOString(),
  } } as never);
}
