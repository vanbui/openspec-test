import type { Core, UID } from "@strapi/strapi";
import { isApplicationEnabled } from "../../platform/application-config";
import { LMS_CONSENT_KINDS, type LmsConsentKind } from "../model/family";
import { LmsDomainError } from "../model/rules";
import { LEARNER_RECORD_OPENED, appendLearnerRecordOpened } from "./access-events";
import { recordConsent } from "./consents";
import { assignParentRole, linkGuardian, revokeGuardianLink } from "./links";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md items 11 and 12: centre staff link and revoke guardians, record
 * paper consents and read a learner's history in Strapi admin, LMS-gated, until ADM-03 (Phase 23). Every write goes
 * through the family services, so it leaves its event with the admin user id in the payload.
 */
export const FAMILIES_ACTION = "admin::lms.families.manage";
export const HISTORY_ACTION = "admin::lms.learner-history.read";
const ACTIONS = [
  { uid: "lms.families.manage", displayName: "Manage LMS families and consents" },
  { uid: "lms.learner-history.read", displayName: "Read LMS learner history" },
].map(action => ({ ...action, pluginName: "admin", section: "plugins", subCategory: "LMS" }));
const USER = "api::idambox-user.idambox-user" as UID.ContentType;
const PROFILE = "api::lms-learner-profile.lms-learner-profile" as UID.ContentType;
const ENROLMENT = "api::lms-enrolment.lms-enrolment" as UID.ContentType;
const LINK = "api::lms-guardian-link.lms-guardian-link" as UID.ContentType;
const CONSENT = "api::lms-learner-consent.lms-learner-consent" as UID.ContentType;
const EVENT = "api::lms-event-log.lms-event-log" as UID.ContentType;
const ID = /^[a-z0-9]{24}$/;
const RELATIONSHIPS = ["PARENT", "GUARDIAN", "CARER"] as const;
const HISTORY_TYPES = [LEARNER_RECORD_OPENED, "CONSENT_RECORDED", "GUARDIAN_LINKED", "GUARDIAN_UNLINKED"] as const;
type Row = { id: number; documentId: string; [key: string]: unknown };

type AdminContext = {
  state: { user?: { id: number }; session?: { id: string }; userAbility?: { can: (action: string) => boolean } };
  params: Record<string, string>; query?: Record<string, unknown>; request: { body?: unknown }; status?: number; body?: unknown;
};
export class FamilyAdminError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
const refuse = (status: number, code: string, message: string): never => { throw new FamilyAdminError(status, code, message); };
const iso = (value: unknown) => {
  const time = value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
};
const person = (row: Row | null | undefined) => row ? { documentId: row.documentId, displayName: String(row.displayName ?? ""), email: String(row.email ?? "") } : null;
const body = (ctx: AdminContext) => {
  const raw = (ctx.request.body as { data?: unknown } | undefined)?.data;
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : refuse(400, "request-shape", "Invalid request.");
};
const only = (data: Record<string, unknown>, keys: readonly string[]) => { if (Object.keys(data).some(key => !keys.includes(key))) refuse(400, "request-shape", "Invalid request."); };
const learnerId = (ctx: AdminContext) => ID.test(ctx.params.studentId ?? "") ? ctx.params.studentId : refuse(404, "not-found", "Learner not found.");
const queryKeys = (ctx: AdminContext, allowed: readonly string[]) => {
  const query = ctx.query ?? {};
  if (Object.keys(query).some(key => !allowed.includes(key)) || Object.values(query).some(value => typeof value !== "string")) refuse(400, "request-shape", "Invalid request.");
  return query as Record<string, string>;
};

const pending = new WeakMap<Core.Strapi, Promise<{ error?: unknown }>>();
export function startLmsFamilyActions(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms")) return;
  pending.set(host, Promise.resolve(host.service("admin::permission").actionProvider.registerMany(ACTIONS)).then(() => ({}), (error: unknown) => ({ error })));
}

async function learner(host: Core.Strapi, studentId: string): Promise<Row> {
  return await host.db.query(USER).findOne({ where: { documentId: studentId } }) as Row | null ?? refuse(404, "not-found", "Learner not found.");
}

/** Name or email search over IdamBox Users with a learner profile, at most 20. */
export async function searchLearners(host: Core.Strapi, term: string) {
  const text = term.trim();
  if (text.length < 2 || text.length > 120) return [];
  const profiles = await host.db.query(PROFILE).findMany({ where: { idamboxUser: { $or: [{ displayName: { $containsi: text } }, { email: { $containsi: text } }] } },
    populate: { idamboxUser: true }, limit: 20 }) as Row[];
  return profiles.map(row => person(row.idamboxUser as Row)).filter(Boolean);
}

export async function learnerFamily(host: Core.Strapi, studentId: string) {
  const student = await learner(host, studentId);
  const links = await host.db.query(LINK).findMany({ where: { student: { documentId: studentId } }, populate: { guardian: true },
    orderBy: [{ linkedAt: "desc" }, { documentId: "asc" }] }) as Row[];
  const consents = await host.db.query(CONSENT).findMany({ where: { student: { documentId: studentId } } }) as Row[];
  return {
    learner: person(student),
    guardians: links.map(row => ({ documentId: row.documentId, guardian: person(row.guardian as Row), relationship: row.relationship, status: row.status,
      source: row.source, linkedAt: iso(row.linkedAt), revokedAt: iso(row.revokedAt) })),
    consents: LMS_CONSENT_KINDS.map(kind => {
      const row = consents.find(entry => entry.kind === kind);
      return { kind, status: row ? row.status : "NOT_RECORDED", recordedVia: row?.recordedVia ?? null, recordedAt: iso(row?.recordedAt) };
    }),
  };
}

export async function learnerHistory(host: Core.Strapi, studentId: string, page: number, type?: string) {
  await learner(host, studentId);
  if (type !== undefined && !(HISTORY_TYPES as readonly string[]).includes(type)) refuse(400, "request-shape", "Invalid request.");
  const where = { userDocumentId: studentId, eventType: type ?? { $in: [...HISTORY_TYPES] } };
  const total = await host.db.query(EVENT).count({ where });
  const rows = await host.db.query(EVENT).findMany({ where, populate: { actor: true }, orderBy: [{ occurredAt: "desc" }, { id: "desc" }], offset: (page - 1) * 25, limit: 25 }) as Row[];
  return { entries: rows.map(row => ({ eventType: row.eventType, occurredAt: iso(row.occurredAt), actor: person(row.actor as Row), actorRole: row.actorRole ?? null,
    resource: (row.payload as Record<string, unknown> | null)?.resource ?? null, payload: row.payload })), page, pageCount: Math.ceil(total / 25), total };
}

export async function linkByEmail(host: Core.Strapi, adminId: number, studentId: string, data: Record<string, unknown>) {
  only(data, ["email", "relationship"]);
  if (typeof data.email !== "string" || !/^\S+@\S+$/.test(data.email.trim())) refuse(400, "field-invalid", "Give the guardian's email.");
  if (!RELATIONSHIPS.includes(data.relationship as never)) refuse(400, "field-invalid", "Choose the relationship.");
  await learner(host, studentId);
  const email = (data.email as string).trim().toLowerCase();
  const guardian = await host.db.query(USER).findOne({ where: { email: { $eqi: email } } }) as Row | null;
  if (!guardian || guardian.accountStatus !== "active") refuse(404, "guardian-not-found", "No active person has that email. Approve the family's enrolment or provision them first.");
  if (guardian!.documentId === studentId) refuse(400, "field-invalid", "A learner cannot be their own guardian.");
  await assignParentRole(host, guardian!.documentId);
  await linkGuardian(host, { guardian: guardian!.documentId, student: studentId, relationship: data.relationship as (typeof RELATIONSHIPS)[number], source: "CENTRE",
    actorDocumentId: null, actorRole: "CentreStaff", adminUserId: adminId });
  return learnerFamily(host, studentId);
}

export async function paperConsent(host: Core.Strapi, adminId: number, studentId: string, data: Record<string, unknown>) {
  only(data, ["kind", "status", "note"]);
  if (!LMS_CONSENT_KINDS.includes(data.kind as LmsConsentKind)) refuse(400, "field-invalid", "Choose the kind of consent.");
  if (data.status !== "GIVEN" && data.status !== "WITHDRAWN") refuse(400, "field-invalid", "Choose given or withdrawn.");
  if (typeof data.note !== "string" || !data.note.trim() || data.note.length > 500) refuse(400, "field-required", "Say which form this came from (500 characters at most).");
  await learner(host, studentId);
  await recordConsent(host, { student: studentId, kind: data.kind as LmsConsentKind, status: data.status as "GIVEN" | "WITHDRAWN", via: "CENTRE", actorDocumentId: null,
    actorRole: "CentreStaff", adminUserId: adminId, note: (data.note as string).trim() });
  return learnerFamily(host, studentId);
}

export async function registerLmsFamilyRoutes(host: Core.Strapi): Promise<void> {
  if (!isApplicationEnabled("lms")) return;
  const registration = await pending.get(host);
  if (registration?.error) throw registration.error;
  const route = (method: string, path: string, action: string, operation: (ctx: AdminContext, adminId: number) => Promise<unknown>) => ({ method, path,
    handler: async (ctx: AdminContext) => {
      const fail = (status: number, code: string, message: string) => {
        ctx.status = status;
        ctx.body = { data: null, error: { status, name: status === 409 ? "ConflictError" : status === 403 ? "ForbiddenError" : status === 404 ? "NotFoundError" : "ValidationError", message, details: { code } } };
      };
      if (!isApplicationEnabled("lms")) return fail(404, "not-found", "Not found.");
      const adminId = ctx.state.user?.id;
      if (!ctx.state.session?.id || !Number.isSafeInteger(adminId)) return fail(401, "unauthenticated", "An authenticated admin session is required.");
      if (!ctx.state.userAbility?.can(action)) return fail(403, "forbidden", "Forbidden.");
      try { ctx.body = { data: await operation(ctx, adminId!) }; }
      catch (error) {
        if (error instanceof FamilyAdminError) return fail(error.status, error.code, error.message);
        if (error instanceof LmsDomainError || (error as { name?: string })?.name === "ValidationError") return fail(400, "invalid", (error as Error).message.replace(/^LMS_[A-Z_]+: /, ""));
        throw error;
      }
    }, config: { policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } }, "admin::isAuthenticatedAdmin",
      { name: "admin::hasPermissions", config: { actions: [action] } }], auth: { scope: [action] } } });
  host.server.routes({ type: "admin", prefix: "/lms", routes: [
    route("GET", "/learners", FAMILIES_ACTION, async ctx => ({ learners: await searchLearners(host, queryKeys(ctx, ["q"]).q ?? "") })),
    route("GET", "/learners/:studentId/family", FAMILIES_ACTION, async ctx => { queryKeys(ctx, []); return learnerFamily(host, learnerId(ctx)); }),
    route("POST", "/learners/:studentId/guardians", FAMILIES_ACTION, async (ctx, adminId) => { queryKeys(ctx, []); return linkByEmail(host, adminId, learnerId(ctx), body(ctx)); }),
    route("POST", "/guardian-links/:linkId/revoke", FAMILIES_ACTION, async (ctx, adminId) => {
      queryKeys(ctx, []);
      if (!ID.test(ctx.params.linkId ?? "")) refuse(404, "not-found", "Link not found.");
      const link = await host.db.query(LINK).findOne({ where: { documentId: ctx.params.linkId }, populate: { student: true } }) as Row | null;
      if (!link) refuse(404, "not-found", "Link not found.");
      if (!await revokeGuardianLink(host, ctx.params.linkId, { actorDocumentId: null, actorRole: "CentreStaff", adminUserId: adminId })) refuse(409, "not-active", "This link is already revoked.");
      return learnerFamily(host, (link!.student as Row).documentId);
    }),
    route("POST", "/learners/:studentId/consents", FAMILIES_ACTION, async (ctx, adminId) => { queryKeys(ctx, []); return paperConsent(host, adminId, learnerId(ctx), body(ctx)); }),
    route("GET", "/learners/:studentId/history", HISTORY_ACTION, async ctx => {
      const query = queryKeys(ctx, ["page", "type"]);
      const page = query.page === undefined ? 1 : /^[1-9]\d{0,4}$/.test(query.page) ? Number(query.page) : refuse(400, "request-shape", "Invalid request.");
      return learnerHistory(host, learnerId(ctx), page, query.type);
    }),
  ] } as unknown as Parameters<Core.Strapi["server"]["routes"]>[0]);
}

/**
 * Item 11: a content-manager read of a learner profile or of an approved enrolment is recorded in the learner's history
 * (actor role CentreStaff, the admin user id in the payload). Only admin content-manager requests are recorded, never
 * the service's own reads.
 */
export function registerLearnerRecordReadHook(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms")) return;
  host.documents.use(async (context, next) => {
    const result = await next();
    if (context.action !== "findOne" || (context.uid !== PROFILE && context.uid !== ENROLMENT)) return result;
    const request = (host as unknown as { requestContext?: { get: () => { request?: { url?: string }; state?: { user?: { id?: number } } } | undefined } }).requestContext?.get();
    const adminId = request?.state?.user?.id;
    if (!request?.request?.url?.startsWith("/content-manager/") || !Number.isSafeInteger(adminId)) return result;
    const documentId = (result as { documentId?: unknown } | null)?.documentId;
    if (typeof documentId !== "string") return result;
    const row = await host.db.query(context.uid as UID.ContentType).findOne({ where: { documentId }, populate: context.uid === PROFILE ? { idamboxUser: true } : { provisionedUser: true } }) as Row | null;
    const student = ((context.uid === PROFILE ? row?.idamboxUser : row?.provisionedUser) as Row | null | undefined)?.documentId;
    if (student) await appendLearnerRecordOpened(host, { actorDocumentId: null, actorRole: "CentreStaff", studentDocumentId: student,
      resource: context.uid === PROFILE ? "learner-profile" : "enrolment", operation: "content-manager.findOne", adminUserId: adminId });
    return result;
  });
}
