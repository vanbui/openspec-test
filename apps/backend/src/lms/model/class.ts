import type { Core } from "@strapi/strapi";
import { lockRecord } from "../enrolment/lifecycle";
import type { UID } from "@strapi/strapi";
import { effectiveRelationIds, persistedRelationIds } from "./effective-relations";
import { LMS_WRITE_ACTIONS, LmsDomainError, type LmsDocumentRule, type LmsRow, type LmsRuleContext } from "./rules";

export const LMS_CLASS_UID = "api::lms-class.lms-class";
export const LMS_MODULE_UID = "api::lms-module.lms-module";
const SUBJECT_LEVEL = "api::lms-subject-level.lms-subject-level";
const ACADEMIC_PERIOD = "api::lms-academic-period.lms-academic-period";

const CONTENT_ACTIONS = new Set(["create", "update", "clone"]);

function effective(context: LmsRuleContext, current: LmsRow | null, attribute: string): string[] {
  return effectiveRelationIds(persistedRelationIds(current?.[attribute]), context.params.data?.[attribute]);
}

function effectiveValue(context: LmsRuleContext, current: LmsRow | null, field: string): unknown {
  const value = context.params.data?.[field];
  return value === undefined ? current?.[field] : value;
}

async function requiredParent(context: LmsRuleContext, current: LmsRow | null, attribute: string, uid: string): Promise<void> {
  const ids = effective(context, current, attribute);
  if (ids.length !== 1 || !await context.strapi.db.query(uid as UID.ContentType).findOne({ where: { documentId: ids[0] } })) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A required parent is missing.");
  }
}

function dateWindow(context: LmsRuleContext, current: LmsRow | null): void {
  const start = effectiveValue(context, current, "startDate");
  const end = effectiveValue(context, current, "endDate");
  if (start == null || end == null) return;
  const from = new Date(start as string).getTime(), to = new Date(end as string).getTime();
  if (Number.isNaN(from) || Number.isNaN(to) || from > to) {
    throw new LmsDomainError("LMS_FIELD_INVALID", "The start date must not be after the end date.");
  }
}

/** A parent-side edit may add children but never remove one, since each child needs exactly one parent. */
function keepChildren(context: LmsRuleContext, current: LmsRow | null, attribute: string): void {
  if (!current || context.params.data?.[attribute] === undefined) return;
  const after = new Set(effective(context, current, attribute));
  if (persistedRelationIds(current[attribute]).some((id) => !after.has(id))) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "A child record cannot lose its required parent.");
  }
}

function refuseWithChildren(current: LmsRow | null, attribute: string): void {
  if (current && persistedRelationIds(current[attribute]).length > 0) {
    throw new LmsDomainError("LMS_DEPENDANTS_EXIST", "Dependent records still exist.");
  }
}

/** Import and operational creates share the same normalized tuple under their reference locks. */
export async function classTupleExists(host: Core.Strapi, data: Record<string, unknown>): Promise<boolean> {
  const rows = await host.db.query(LMS_CLASS_UID).findMany({ where: {
    campus: { documentId: data.campus }, academicPeriod: { documentId: data.academicPeriod },
    subjectLevel: { documentId: data.subjectLevel },
  }, select: ["className"] });
  const name = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
  return rows.some(row => name(row.className) === name(data.className));
}

/** Shared by the operational writer and model rules. Caller holds the class row lock. */
export async function assertClassReferencesMutable(host: Core.Strapi, current: LmsRow | null, data: Record<string, unknown>): Promise<void> {
  if (!current || !["subjectLevel", "academicPeriod", "campus"].some(field => {
    const before = persistedRelationIds(current[field]);
    const after = effectiveRelationIds(before, data[field]);
    return before.length !== after.length || before.some(id => !after.includes(id));
  })) return;
  const enrolment = await host.db.query("api::lms-enrolment.lms-enrolment").findOne({ where: { lmsClass: { documentId: current.documentId },
    lifecycleStatus: { $in: ["WAITLIST", "TRIAL", "PLACEMENT", "ENROLLED"] } } });
  const session = await host.db.query("api::lms-session.lms-session").findOne({ where: { lmsClass: { documentId: current.documentId } } });
  if (enrolment || session) throw new LmsDomainError("CLASS_REFERENCES_IMMUTABLE", "An active class keeps its campus, period and subject level.");
}

/** Operational edits share the same parent-row lock as enrolment placement and session creation. */
export function registerClassSerialization(host: Core.Strapi): void {
  host.documents.use(async (context, next) => {
    if (context.uid !== LMS_CLASS_UID || context.action !== "update") return next();
    return host.db.transaction(async () => {
      const id = (context.params as { documentId?: string }).documentId;
      if (id) await lockRecord(host, LMS_CLASS_UID, id);
      return next();
    });
  });
}

/** Pure operational bounds/date/HTTPS checks shared by model writes and CSV validation. */
export function validateClassFields(values: Record<string, unknown>, period: LmsRow | null,
  touchedFields: string[] = Object.keys(values)): void {
  const invalid = (message: string): never => { throw new LmsDomainError("LMS_FIELD_INVALID", message); };
  // Only fields this write supplies are bound-checked, so a stored legacy value never blocks an unrelated write (membership, Tutors, content).
  const touched = (field: string) => touchedFields.includes(field);
  for (const [field, max] of [["className", 120], ["description", 500], ["classDayTime", 120], ["zoomLink", 2048]] as const) {
    const value = values[field];
    if (touched(field) && value != null && (typeof value !== "string" || value.length > max)) invalid("A class field exceeds its bound.");
  }
  const link = values.zoomLink;
  if (touched("zoomLink") && link != null) {
    try { if (typeof link !== "string" || /\s/.test(link) || new URL(link).protocol !== "https:" || !new URL(link).hostname) invalid("Use an HTTPS meeting link."); }
    catch { invalid("Use an HTTPS meeting link."); }
  }
  if (!["startDate", "endDate", "academicPeriod"].some(touched)) return;
  const dates = [values.startDate, values.endDate];
  const instant = (value: unknown) => new Date(value as string | number).getTime();
  const [start, end] = dates.map(value => value == null ? null : instant(value));
  if ((start != null && !Number.isFinite(start)) || (end != null && !Number.isFinite(end)) || (start != null && end != null && end <= start)) invalid("A class ends after it starts.");
  // A period may have no date bounds; each existing bound is authoritative at day precision.
  const day = (value: unknown) => new Date(value as string | number).toISOString().slice(0, 10);
  for (const value of dates) if (value != null && ((period?.startDate && day(value) < day(period.startDate)) || (period?.endDate && day(value) > day(period.endDate)))) invalid("Class dates must be inside the academic period.");
}

async function operationalFields(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  const touched = Object.keys(context.params.data ?? {}).filter(field => context.params.data?.[field] !== undefined);
  const fields = ["className", "description", "classDayTime", "zoomLink", "startDate", "endDate"];
  const values = Object.fromEntries(fields.map(field => [field, effectiveValue(context, current, field)]));
  const periodId = effective(context, current, "academicPeriod")[0];
  const period = ["startDate", "endDate", "academicPeriod"].some(field => touched.includes(field))
    ? await context.strapi.db.query(ACADEMIC_PERIOD).findOne({ where: { documentId: periodId } }) : null;
  validateClassFields(values, period, touched);
  await assertClassReferencesMutable(context.strapi, current, context.params.data ?? {});
}

async function checkClass(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseWithChildren(current, "modules");
  if (!CONTENT_ACTIONS.has(context.action)) return;
  await requiredParent(context, current, "subjectLevel", SUBJECT_LEVEL);
  await requiredParent(context, current, "academicPeriod", ACADEMIC_PERIOD);
  const tutors = new Set(effective(context, current, "tutors"));
  if (effective(context, current, "students").some((id) => tutors.has(id))) {
    throw new LmsDomainError("LMS_MEMBERSHIP_CONFLICT", "A person cannot be both a Student and a Tutor of one class.");
  }
  await operationalFields(context, current);
  keepChildren(context, current, "modules");
}

async function checkModule(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (!CONTENT_ACTIONS.has(context.action)) return;
  await requiredParent(context, current, "lmsClass", LMS_CLASS_UID);
  const moduleType = effectiveValue(context, current, "moduleType") ?? "LESSON";
  if (effectiveValue(context, current, "assessmentType") != null && moduleType !== "TEST") {
    throw new LmsDomainError("LMS_FIELD_INVALID", "Only a TEST module has an assessment type.");
  }
  dateWindow(context, current);
}

/** Parent-side guard: subject-level and academic period keep every class they own, and cannot be deleted under one. */
async function guardClassParent(context: LmsRuleContext, current: LmsRow | null): Promise<void> {
  if (context.action === "delete") return refuseWithChildren(current, "classes");
  if (CONTENT_ACTIONS.has(context.action)) keepChildren(context, current, "classes");
}

export const classRules: readonly LmsDocumentRule[] = [
  { uid: LMS_CLASS_UID, actions: LMS_WRITE_ACTIONS, check: checkClass },
  { uid: LMS_MODULE_UID, actions: LMS_WRITE_ACTIONS, check: checkModule },
  { uid: SUBJECT_LEVEL, actions: LMS_WRITE_ACTIONS, check: guardClassParent },
  { uid: ACADEMIC_PERIOD, actions: LMS_WRITE_ACTIONS, check: guardClassParent },
];

const CLASS_REFERENCES: Record<string, string> = { campus: "api::lms-campus.lms-campus", academicPeriod: ACADEMIC_PERIOD, subjectLevel: "api::lms-subject-level.lms-subject-level" };

/**
 * Below the Document Service rule: raw query, bulk and relation-manager writes, on the class or on the inverse side
 * of a campus, academic period or subject level, may not change a frozen class's references either. No capability
 * exists: nothing, trusted or not, may change a reference once an active enrolment or a session exists.
 * Registration runs before database metadata loads, so the subscription reads content-type schemas.
 */
export function registerClassReferenceGuard(host: Core.Strapi, translate: (error: unknown) => unknown): void {
  const schemas = () => (host.contentTypes ?? {}) as unknown as Record<string, { attributes?: Record<string, unknown> }>;
  // [attribute on this model, class reference field it controls]
  const scan = (uid: string): Array<[string, string]> => {
    if (uid === LMS_CLASS_UID) return Object.keys(CLASS_REFERENCES).map(field => [field, field]);
    const result: Array<[string, string]> = [];
    for (const [key, raw] of Object.entries(schemas()[uid]?.attributes ?? {})) {
      const attr = raw as { target?: string; mappedBy?: string; inversedBy?: string };
      const field = attr.target === LMS_CLASS_UID ? [attr.mappedBy, attr.inversedBy].find(name => name && CLASS_REFERENCES[name] === uid) : undefined;
      if (field) result.push([key, field]);
    }
    return result;
  };
  const classRow = (where: Record<string, unknown>) => host.db.query(LMS_CLASS_UID as UID.ContentType).findOne({ where, populate: Object.keys(CLASS_REFERENCES) }) as Promise<LmsRow | null>;
  const guard = async (uid: string, id: unknown, data: unknown) => {
    const values = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
    const touched = scan(uid).filter(([key]) => key in values);
    if (!touched.length || id == null) return;
    const { afterIds } = await import("./tutor-authority");
    if (uid === LMS_CLASS_UID) {
      const row = await classRow({ id });
      if (!row) return;
      for (const [field] of touched) {
        const before = persistedRelationIds(row[field]);
        const after = await afterIds(host, CLASS_REFERENCES[field], before, values[field]);
        await assertClassReferencesMutable(host, row, { [field]: { set: after } });
      }
      return;
    }
    const parent = await host.db.query(uid as UID.ContentType).findOne({ where: { id }, populate: touched.map(([key]) => key) }) as LmsRow | null;
    if (!parent) return;
    for (const [key, field] of touched) {
      const before = persistedRelationIds(parent[key]);
      const after = await afterIds(host, LMS_CLASS_UID, before, values[key]);
      for (const classId of [...before.filter(cls => !after.includes(cls)), ...after.filter(cls => !before.includes(cls))]) {
        const row = await classRow({ documentId: classId });
        if (row) await assertClassReferencesMutable(host, row, { [field]: { set: after.includes(classId) ? [parent.documentId] : [] } });
      }
    }
  };
  const safe = async (uid: string, id: unknown, data: unknown) => {
    try { return await guard(uid, id, data); } catch (error) { throw translate(error); }
  };
  const manager = host.db.entityManager as unknown as Record<string, (...args: unknown[]) => Promise<unknown>> | undefined;
  if (manager) for (const method of ["attachRelations", "updateRelations"]) {
    const original = manager[method];
    manager[method] = async function (uid, id, data, ...rest) {
      await safe(String(uid), id, data);
      return original.call(this, uid, id, data, ...rest);
    };
  }
  const lifecycle = async (event: { model: { uid: string }; params: { where?: unknown; data?: Record<string, unknown> } }) => {
    const uid = event.model.uid;
    if (!scan(uid).some(([key]) => key in (event.params.data ?? {}))) return;
    const rows = await host.db.query(uid as UID.ContentType).findMany({ where: event.params.where as never, select: ["id"] });
    for (const row of rows) await safe(uid, row.id, event.params.data);
  };
  host.db.lifecycles.subscribe({ models: Object.keys(schemas()).filter(uid => scan(uid).length > 0), beforeUpdate: lifecycle, beforeUpdateMany: lifecycle });
}
