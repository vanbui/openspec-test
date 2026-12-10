import type { Core } from "@strapi/strapi";
import { admittedAdminActor, requireAdminActor } from "../../audit/admin-context";
import { registeredSourceServiceUserDocumentIds } from "../../../iam/identity/source-principal";
import { validateLmsInput } from "../../http/schemas";
import type { AcademicContext } from "../../http/academic";
import { strapiScopeReader } from "../../scope/membership";
import { lmsPeopleFilter } from "../../scope/predicates";
import { appendLearnerRecordOpened } from "../../family/access-events";
import { refuse } from "../../enrolment/lifecycle";
import type { LmsRow } from "../../model/rules";

export const USER = "api::idambox-user.idambox-user";
export const PROFILE = "api::lms-learner-profile.lms-learner-profile";
export const PROFILE_FIELDS = ["contactPhone", "guardianName", "guardianEmail", "guardianPhone", "gender", "dateOfBirth", "homeAddress", "daySchool", "daySchoolLevel"] as const;
const ROLES = ["Student", "Tutor", "Parent", "LMS Administrator"];
export const personPopulate = { roles: { populate: ["application"] }, identitySource: true };
export const instant = (value: unknown) => new Date(value as string | number | Date).toISOString();

/** Student is the LMS birthright Role and has no explicit link: a learner profile is what makes a person an LMS Student. */
export async function learnerUserIds(host: Core.Strapi, userDocumentIds?: string[]): Promise<Set<string>> {
  if (userDocumentIds && !userDocumentIds.length) return new Set();
  const rows = await host.db.query(PROFILE).findMany({ where: userDocumentIds ? { idamboxUser: { documentId: { $in: userDocumentIds } } } : {}, populate: { idamboxUser: { select: ["documentId"] } } }) as LmsRow[];
  return new Set(rows.map(row => (row.idamboxUser as LmsRow | null)?.documentId).filter((id): id is string => typeof id === "string"));
}

/** Explicit Admin DTO: primary email is visible here, no identity owner/credential fields escape. */
export function adminPerson(row: LmsRow, learner = false) {
  const roles = ((row.roles ?? []) as LmsRow[]).filter(role => (role.application as LmsRow | null)?.slug === "lms" && ROLES.includes(String(role.name))
    && (role.name === "Student" || role.birthright === false)).map(role => String(role.name));
  if (learner) roles.push("Student");
  return { documentId: row.documentId, displayName: row.displayName, email: row.email, accountStatus: row.accountStatus,
    lmsRoles: [...new Set(roles)].sort(), updatedAt: instant(row.updatedAt) };
}
export async function personDetail(host: Core.Strapi, row: LmsRow) {
  const profile = await host.db.query(PROFILE).findOne({ where: { idamboxUser: { documentId: row.documentId } }, populate: ["campus"] }) as LmsRow | null;
  const fields: Record<string, unknown> = {};
  if (profile) {
    for (const key of PROFILE_FIELDS) if (profile[key] != null) fields[key] = profile[key];
    if (profile.campus) fields.campusId = (profile.campus as LmsRow).documentId;
    fields.updatedAt = instant(profile.updatedAt);
  }
  return { ...adminPerson(row, !!profile), learnerProfile: profile ? fields : null };
}

/** The candidate exception is exact, active, manual and human; it never widens fuzzy search. */
type PeoplePage = { data: ReturnType<typeof adminPerson>[]; pagination: { page: number; pageSize: number; total: number; hasMore: boolean } };
export function servePeopleRead(host: Core.Strapi, ctx: AcademicContext, detail: true): Promise<{ data: Awaited<ReturnType<typeof personDetail>> }>;
export function servePeopleRead(host: Core.Strapi, ctx: AcademicContext, detail?: false): Promise<PeoplePage>;
export async function servePeopleRead(host: Core.Strapi, ctx: AcademicContext, detail = false) {
  const operation = detail ? "GET:/api/v1/lms/admin/people/{personId}" : "GET:/api/v1/lms/admin/people";
  const actor = admittedAdminActor(host, ctx.state, operation);
  await requireAdminActor(host, actor);
  const raw = ctx.request?.body;
  const input = validateLmsInput(detail ? "lms/admin-get-person" : "lms/admin-list-people", {
    params: ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))), query: ctx.query, querystring: ctx.querystring,
    body: raw && typeof raw === "object" && !Array.isArray(raw) && !Object.keys(raw).length ? undefined : raw,
  });
  const eligible = await lmsPeopleFilter(strapiScopeReader(host));
  if (!eligible) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  const services = await registeredSourceServiceUserDocumentIds(host);
  const human = { documentId: { $notIn: services } };
  if (detail) {
    const row = await host.db.query(USER).findOne({ where: { $and: [eligible, human, { documentId: ctx.params?.personId }] }, populate: personPopulate }) as LmsRow | null;
    if (!row) return refuse(404, "NOT_FOUND", "LMS record was not found.");
    const data = await personDetail(host, row);
    if (data.learnerProfile) await appendLearnerRecordOpened(host, { actorDocumentId: actor.documentId, actorRole: "LMS Administrator",
      studentDocumentId: row.documentId, resource: "learner-profile", operation: "admin-get-person" });
    return { data };
  }
  const q = input.query as { q?: string; role?: string; campusId?: string; page: number; pageSize: number };
  const clauses: Record<string, unknown>[] = [eligible, human];
  const email = q.q?.trim().toLowerCase();
  const exactCandidate = q.role === "Tutor" && !!email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (exactCandidate) {
    // Campus still narrows this result below; no profile is fabricated for a candidate.
    clauses[0] = { accountStatus: "active", protected: false, identitySource: null, sourceExternalId: null, sourceIdentityKey: null, sourceDeletedAt: null, email: { $eqi: email } };
  } else {
    if (q.q) clauses.push({ $or: [{ displayName: { $containsi: q.q } }, { email: { $containsi: q.q } }] });
    if (q.role === "Student") clauses.push({ $or: [{ roles: { name: "Student", application: { slug: "lms" } } }, { documentId: { $in: [...await learnerUserIds(host)] } }] });
    else if (q.role) clauses.push({ roles: { name: q.role, application: { slug: "lms" }, birthright: false } });
  }
  if (q.campusId) {
    if (!await host.db.query("api::lms-campus.lms-campus").findOne({ where: { documentId: q.campusId } })) return refuse(404, "NOT_FOUND", "LMS record was not found.");
    const profiles = await host.db.query(PROFILE).findMany({ where: { campus: { documentId: q.campusId } }, populate: ["idamboxUser"] });
    clauses.push({ documentId: { $in: profiles.map(row => (row.idamboxUser as LmsRow | null)?.documentId).filter(Boolean) } });
  }
  const where = { $and: clauses }, offset = (q.page - 1) * q.pageSize;
  const repository = host.db.query(USER);
  const total = await repository.count({ where });
  const rows = await repository.findMany({ where, populate: personPopulate, orderBy: [{ displayName: "asc" }, { documentId: "asc" }], offset, limit: q.pageSize }) as LmsRow[];
  const learners = await learnerUserIds(host, rows.map(row => String(row.documentId)));
  return { data: rows.map(row => adminPerson(row, learners.has(String(row.documentId)))), pagination: { page: q.page, pageSize: q.pageSize, total, hasMore: offset + rows.length < total } };
}
