import type { Core } from "@strapi/strapi";
import type { AcademicContext } from "../../http/academic";
import { validateLmsInput } from "../../http/schemas";
import { admittedAdminActor, requireAdminActor } from "../../audit/admin-context";
import { registeredSourceServiceUserDocumentIds } from "../../../iam/identity/source-principal";
import { adminPerson, learnerUserIds } from "../people/reads";
import { refuse } from "../../enrolment/lifecycle";
import type { LmsRow } from "../../model/rules";

export function ref(row: LmsRow) {
  return { documentId: row.documentId, name: String(row.name || row.className || row.displayName || (row.year ? `${row.year} ${row.periodType} ${row.sequence}` :
    [(row.subject as LmsRow | null)?.name, (row.level as LmsRow | null)?.name].filter(Boolean).join(" "))) };
}
export const person = adminPerson;
const day = (value: unknown) => value ? new Date(value as string | number | Date).toISOString().slice(0, 10) : null;
const CLASS = "api::lms-class.lms-class";
export const classPopulate = { campus: true, academicPeriod: true, subjectLevel: { populate: ["subject", "level"] },
  students: { select: ["documentId"] }, tutors: { populate: { roles: { populate: ["application"] } } } };
const operational = { campus: { documentId: { $notNull: true } }, academicPeriod: { documentId: { $notNull: true } }, subjectLevel: { documentId: { $notNull: true } } };
export function classProjection(row: LmsRow, learners: ReadonlySet<string> = new Set()) {
  return { documentId: row.documentId, className: row.className, description: row.description ?? null, startDate: day(row.startDate), endDate: day(row.endDate),
    campus: ref(row.campus as LmsRow), academicPeriod: ref(row.academicPeriod as LmsRow), subjectLevel: ref(row.subjectLevel as LmsRow),
    classDayTime: row.classDayTime ?? null, zoomLink: row.zoomLink ?? null, tutors: ((row.tutors ?? []) as LmsRow[]).map(tutor => person(tutor, learners.has(tutor.documentId))),
    studentCount: ((row.students ?? []) as LmsRow[]).length, updatedAt: new Date(String(row.updatedAt)).toISOString() };
}
type ReadKind = "list-classes" | "get-references" | "get-class" | "get-roster";
/** Reviewed operational DTOs stay separate from the Tutor content/gradebook projectors. */
export async function serveClassRead(host: Core.Strapi, ctx: AcademicContext, kind: ReadKind | true = "list-classes") {
  const name = kind === true ? "get-references" : kind;
  const references = name === "get-references";
  const entity = name === "get-class" || name === "get-roster";
  const operation = references ? "GET:/api/v1/lms/admin/references" : `GET:/api/v1/lms/admin/classes${entity ? "/{classId}" : ""}${name === "get-roster" ? "/roster" : ""}`;
  const actor = admittedAdminActor(host, ctx.state, operation);
  await requireAdminActor(host, actor);
  const raw = ctx.request?.body;
  const input = validateLmsInput(`lms/admin-${name}`, { params: ctx.params && Object.fromEntries(Object.entries(ctx.params).filter(([key]) => !/^\d+$/.test(key))), query: ctx.query, querystring: ctx.querystring,
    body: raw && typeof raw === "object" && !Array.isArray(raw) && !Object.keys(raw).length ? undefined : raw });
  const q = input.query as { page: number; pageSize: number; kind?: string; q?: string; campusId?: string; academicPeriodId?: string; subjectLevelId?: string };
  if (entity) {
    const row = await host.db.query(CLASS).findOne({ where: { ...operational, documentId: ctx.params?.classId }, populate: classPopulate }) as LmsRow | null;
    if (!row) return refuse(404, "NOT_FOUND", "LMS record was not found.");
    if (name === "get-roster") return roster(host, row, q);
    const learners = await learnerUserIds(host, ((row.tutors ?? []) as LmsRow[]).map(tutor => tutor.documentId));
    return { data: classProjection(row, learners) };
  }
  let uid = CLASS;
  let where: Record<string, unknown> = {};
  let populate: object | string[] = classPopulate;
  if (references) {
    uid = ({ campuses: "api::lms-campus.lms-campus", academicPeriods: "api::lms-academic-period.lms-academic-period", subjectLevels: "api::lms-subject-level.lms-subject-level", tutors: "api::idambox-user.idambox-user" } as Record<string, string>)[q.kind!];
    populate = q.kind === "subjectLevels" ? ["subject", "level"] : [];
    if (q.kind === "tutors") where = { accountStatus: "active", protected: false, identitySource: null, sourceExternalId: null, sourceIdentityKey: null, sourceDeletedAt: null,
      documentId: { $notIn: await registeredSourceServiceUserDocumentIds(host) },
      roles: { name: "Tutor", birthright: false, application: { slug: "lms" } } };
  } else {
    // Resolve typed references before either count or page query.
    for (const [field, relation, target] of [["campusId", "campus", "lms-campus"], ["academicPeriodId", "academicPeriod", "lms-academic-period"], ["subjectLevelId", "subjectLevel", "lms-subject-level"]] as const) {
      if (q[field]) {
        if (!await host.db.query(`api::${target}.${target}` as never).findOne({ where: { documentId: q[field] } })) return refuse(404, "NOT_FOUND", "LMS record was not found.");
        where[relation] = { documentId: q[field] };
      }
    }
    where.campus ??= { documentId: { $notNull: true } };
    where.academicPeriod ??= { documentId: { $notNull: true } };
    where.subjectLevel ??= { documentId: { $notNull: true } };
  }
  const field = !references ? "className" : q.kind === "tutors" ? "displayName" : q.kind === "subjectLevels" ? "displayName" : "name";
  if (q.q) where[field] = { $containsi: q.q };
  const repository = host.db.query(uid as never);
  const total = await repository.count({ where });
  const offset = (q.page - 1) * q.pageSize;
  const rows = await repository.findMany({ where, populate, orderBy: [{ [field]: "asc" }, { documentId: "asc" }], offset, limit: q.pageSize }) as LmsRow[];
  const learners = references ? new Set<string>() : await learnerUserIds(host, rows.flatMap(row => ((row.tutors ?? []) as LmsRow[]).map(tutor => tutor.documentId)));
  return { data: rows.map(row => references ? { ...ref(row), ...(q.kind === "academicPeriods" ? {
    startDate: row.startDate == null ? null : new Date(row.startDate as string | number | Date).toISOString(),
    endDate: row.endDate == null ? null : new Date(row.endDate as string | number | Date).toISOString(),
  } : {}) } : classProjection(row, learners)), pagination: { page: q.page, pageSize: q.pageSize, total, hasMore: offset + rows.length < total } };
}

/** Membership is authoritative. Only one matching current enrolment is evidence of an enrolment id. */
async function roster(host: Core.Strapi, cls: LmsRow, q: { page: number; pageSize: number }) {
  const where = { documentId: { $in: ((cls.students ?? []) as LmsRow[]).map(student => student.documentId) } };
  const repository = host.db.query("api::idambox-user.idambox-user");
  const total = await repository.count({ where });
  const offset = (q.page - 1) * q.pageSize;
  const rows = await repository.findMany({ where, select: ["documentId", "displayName"], orderBy: [{ displayName: "asc" }, { documentId: "asc" }], offset, limit: q.pageSize }) as LmsRow[];
  const ids = rows.map(row => row.documentId);
  const profiles = ids.length ? await host.db.query("api::lms-learner-profile.lms-learner-profile").findMany({ where: { idamboxUser: { documentId: { $in: ids } } }, populate: { idamboxUser: { select: ["documentId"] } } }) as LmsRow[] : [];
  const enrolments = ids.length ? await host.db.query("api::lms-enrolment.lms-enrolment").findMany({ where: {
    provisionedUser: { documentId: { $in: ids } }, lmsClass: { documentId: cls.documentId },
    academicPeriod: { documentId: (cls.academicPeriod as LmsRow).documentId }, enrolmentStatus: "APPROVED", lifecycleStatus: "ENROLLED",
  }, select: ["documentId", "lifecycleStatus", "yearLevel"], populate: { provisionedUser: { select: ["documentId"] } } }) as LmsRow[] : [];
  return { data: rows.map(student => {
    const matches = enrolments.filter(row => (row.provisionedUser as LmsRow | null)?.documentId === student.documentId);
    const current = matches.length === 1 ? matches[0] : null;
    const profile = profiles.find(row => (row.idamboxUser as LmsRow | null)?.documentId === student.documentId);
    return { studentId: student.documentId, displayName: student.displayName, enrolmentId: current?.documentId ?? null,
      lifecycleStatus: current?.lifecycleStatus ?? null, yearLevel: profile?.daySchoolLevel ?? current?.yearLevel ?? null,
      campus: ref(cls.campus as LmsRow), period: ref(cls.academicPeriod as LmsRow) };
  }), pagination: { page: q.page, pageSize: q.pageSize, total, hasMore: offset + rows.length < total } };
}
