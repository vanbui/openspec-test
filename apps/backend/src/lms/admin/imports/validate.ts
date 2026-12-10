import type { Core, UID } from "@strapi/strapi";
import { requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { validateFamilyEligibility, validateFamilyChildEligibility, familyLearnerKey, type FamilyChildInput, type FamilyEnrolmentInput } from "../../enrolment/family";
import { isPendingDuplicate, learnerKey } from "../../enrolment/pending";
import { LMS_SCHEMAS, validateLmsValue } from "../../http/schemas";
import { validateClassFields } from "../../model/class";
import { validateOperationalTutors } from "../../model/tutor-authority";
import type { LmsRow } from "../../model/rules";
import { validateClassInput, type ClassInput } from "../classes/service";
import { addImportError, DOCUMENT_ID, IMPORT_TEMPLATES, type ImportRow, type ImportValues, type ParsedImport } from "./templates";
import { ImportFileError } from "./parse";

const LEAD = "api::lms-enrolment.lms-enrolment", USER = "api::idambox-user.idambox-user", CLASS = "api::lms-class.lms-class";
const CAMPUS = "api::lms-campus.lms-campus", SUBJECT = "api::lms-subject.lms-subject";
const text = (v: ImportValues, column: string): string => typeof v[column] === "string" ? v[column] as string : "";
const ids = (v: ImportValues, column: string): string[] => Array.isArray(v[column]) ? v[column] as string[] : [];
const normalized = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
const classKey = (v: ImportValues) => JSON.stringify([normalized(v.className), v.campusId, v.academicPeriodId, v.subjectLevelId]);
const familySchema = LMS_SCHEMAS.LmsCreateFamilyEnrolmentRequest.properties.data.properties;
const classSchema = LMS_SCHEMAS.LmsAdminPortalCreateClassRequest.properties.data.properties;
const singleSchema = LMS_SCHEMAS.LmsCreateEnrolmentRequest.properties.data.properties;
type Schema = Parameters<typeof validateLmsValue>[0];

function field(row: ImportRow, column: string, definition: Schema): void {
  if (row.values[column] === undefined) return;
  try { validateLmsValue(definition, row.values[column]); }
  catch { addImportError(row, column, "FIELD_INVALID"); }
}
function expected(error: unknown, row: ImportRow, column: string, code: string): void {
  const e = error as { name?: string; status?: number; code?: string };
  if (e.name === "ValidationError" || (e.status !== undefined && [400, 404, 409].includes(e.status)) || e.code === "LMS_FIELD_INVALID") {
    addImportError(row, column, e.code === "SELF_ADMINISTRATION_REFUSED" ? e.code : code); return;
  }
  throw error; // Infrastructure/programming errors must not become a misleading invalid preview.
}
function duplicates(rows: ImportRow[], key: (row: ImportRow) => string, column: string, code: string): void {
  const groups = new Map<string, ImportRow[]>();
  for (const row of rows) { const value = key(row); const group = groups.get(value) ?? []; group.push(row); groups.set(value, group); }
  for (const group of groups.values()) if (group.length > 1) for (const row of group) addImportError(row, column, code);
}
/** Same family-service input shape: missing email stays undefined; never substitute a guardian identity. */
export function importFamilyChild(v: ImportValues): FamilyChildInput {
  return { firstName: text(v, "childFirstName"), lastName: text(v, "childLastName"),
    ...(v.childEmail === undefined ? {} : { email: text(v, "childEmail") }), dateOfBirth: text(v, "dateOfBirth"), yearLevel: text(v, "yearLevel"),
    daySchool: text(v, "daySchool") || undefined, subjects: ids(v, "subjectIds"),
    consents: { AI_MARKING: v.AI_MARKING as boolean, MEDIA: v.MEDIA as boolean, COMMUNICATION: v.COMMUNICATION as boolean } };
}
function familyInput(rows: ImportRow[]): FamilyEnrolmentInput {
  const v = rows[0].values;
  return { guardian: { firstName: text(v, "guardianFirstName"), lastName: text(v, "guardianLastName"), email: text(v, "guardianEmail"),
    phone: text(v, "guardianPhone") || undefined, relationship: text(v, "relationship") as FamilyEnrolmentInput["guardian"]["relationship"] },
    campus: text(v, "campusId"), privacyNoticeVersion: text(v, "privacyNoticeVersion"), children: rows.map(row => importFamilyChild(row.values)) };
}

/** Complete-file, read-only eligibility. No transaction locks, mutating service, write capability, or audit append.
 * Task 3 must provide fresh actor/grant admission; Task 21-18 must revalidate under its write transaction locks.
 */
export async function validateImport(host: Core.Strapi, actor: AdminActor, parsed: ParsedImport, now = new Date()): Promise<ParsedImport> {
  await requireAdminActor(host, actor);
  if (!parsed.rows.length || parsed.rows.length > 500) throw new ImportFileError("ROW_COUNT");
  const result: ParsedImport = { kind: parsed.kind, rows: parsed.rows.map(row => ({ ...row,
    values: Object.fromEntries(Object.entries(row.values).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value])),
    errors: row.errors.map(error => ({ ...error })) })) };
  const { rows, kind } = result;
  const reference = async (row: ImportRow, column: string, uid: string) => {
    const value = text(row.values, column);
    if (!DOCUMENT_ID.test(value)) { addImportError(row, column, "REFERENCE_INVALID"); return null; }
    const found = await host.db.query(uid as UID.ContentType).findOne({ where: { documentId: value } }) as LmsRow | null;
    if (!found) addImportError(row, column, "REFERENCE_INVALID");
    return found;
  };
  const subjects = async (row: ImportRow) => {
    const list = ids(row.values, "subjectIds");
    if (list.length > 10 || new Set(list).size !== list.length) addImportError(row, "subjectIds", "SUBJECT_SET");
    for (const id of list) if (!DOCUMENT_ID.test(id) || !await host.db.query(SUBJECT).findOne({ where: { documentId: id } })) addImportError(row, "subjectIds", "REFERENCE_INVALID");
  };
  for (const row of rows) {
    for (const column of IMPORT_TEMPLATES[kind].required) if (row.values[column] === undefined || row.values[column] === "") addImportError(row, column, "REQUIRED");
    await reference(row, "campusId", CAMPUS);
    if (kind !== "CLASSES") await subjects(row);
    if (kind === "STUDENTS") {
      const columns = { firstName: "firstName", lastName: "lastName", email: "contactEmail", contactPhone: "contactPhone", guardianName: "guardianName", guardianEmail: "guardianEmail", guardianPhone: "guardianPhone" } as const;
      for (const [column, domain] of Object.entries(columns)) field(row, column, singleSchema[domain]);
      for (const column of ["firstName", "lastName"]) if (!text(row.values, column).trim()) addImportError(row, column, "REQUIRED");
      for (const column of ["dateOfBirth", "yearLevel", "daySchool"]) field(row, column, familySchema.children.items.properties[column as "dateOfBirth" | "yearLevel" | "daySchool"]);
      if (row.values.dateOfBirth) {
        const child = { ...importFamilyChild(row.values), firstName: text(row.values, "firstName"), lastName: text(row.values, "lastName") };
        try { validateFamilyChildEligibility(child, now); } catch (error) { expected(error, row, "dateOfBirth", "AGE"); }
      }
      const email = text(row.values, "email");
      if (await host.db.query(USER).findOne({ where: { email: { $eqi: email } }, select: ["documentId"] })) addImportError(row, "email", "IDENTITY_COLLISION");
      const pending = await host.db.query(LEAD).findMany({ where: { enrolmentStatus: "PENDING", campus: { documentId: text(row.values, "campusId") }, contactEmail: { $eqi: email } }, select: ["firstName", "lastName"] });
      if (isPendingDuplicate({ firstName: text(row.values, "firstName"), lastName: text(row.values, "lastName") }, pending)) addImportError(row, "studentKey", "LEAD_DUPLICATE");
    } else if (kind === "FAMILIES") {
      const mapping = { guardianFirstName: familySchema.guardian.properties.firstName, guardianLastName: familySchema.guardian.properties.lastName,
        guardianEmail: familySchema.guardian.properties.email, guardianPhone: familySchema.guardian.properties.phone, relationship: familySchema.guardian.properties.relationship,
        privacyNoticeVersion: familySchema.privacyNoticeVersion, childFirstName: familySchema.children.items.properties.firstName,
        childLastName: familySchema.children.items.properties.lastName, childEmail: familySchema.children.items.properties.email,
        dateOfBirth: familySchema.children.items.properties.dateOfBirth, yearLevel: familySchema.children.items.properties.yearLevel,
        daySchool: familySchema.children.items.properties.daySchool, ...familySchema.children.items.properties.consents.properties };
      for (const [column, definition] of Object.entries(mapping)) field(row, column, definition);
      if (!text(row.values, "privacyNoticeVersion")) addImportError(row, "privacyNoticeVersion", "PRIVACY_NOTICE");
      try { validateFamilyEligibility(familyInput([row]), now); } catch (error) { expected(error, row, "dateOfBirth", "FAMILY_ELIGIBILITY"); }
      const pending = await host.db.query(LEAD).findMany({ where: { enrolmentStatus: "PENDING", campus: { documentId: text(row.values, "campusId") } }, select: ["firstName", "lastName", "dateOfBirth"] });
      if (pending.some(candidate => familyLearnerKey(candidate.firstName, candidate.lastName, candidate.dateOfBirth)
        === familyLearnerKey(row.values.childFirstName, row.values.childLastName, row.values.dateOfBirth))) addImportError(row, "childKey", "LEAD_DUPLICATE");
    } else {
      const input = Object.fromEntries(Object.entries(row.values).filter(([column]) => !["classKey", "tutorIds"].includes(column))) as ClassInput;
      for (const column of Object.keys(input) as (keyof ClassInput)[]) field(row, column, classSchema[column]);
      try { validateClassInput(input); } catch (error) { expected(error, row, "className", "CLASS_INPUT"); }
      await reference(row, "subjectLevelId", "api::lms-subject-level.lms-subject-level");
      const period = await reference(row, "academicPeriodId", "api::lms-academic-period.lms-academic-period");
      for (const column of ["className", "description", "classDayTime", "zoomLink"] as const) {
        if (input[column] === undefined) continue;
        try { validateClassFields({ [column]: input[column] }, null); } catch (error) { expected(error, row, column, "CLASS_FIELDS"); }
      }
      try { validateClassFields({ startDate: input.startDate, endDate: input.endDate }, period, ["startDate", "endDate", "academicPeriod"]); }
      catch (error) { expected(error, row, "startDate", "CLASS_DATES"); }
      // Run per candidate so one invalid Tutor never hides a later self/eligibility diagnostic.
      const tutors = ids(row.values, "tutorIds");
      if (tutors.length > 20 || new Set(tutors).size !== tutors.length) addImportError(row, "tutorIds", "TUTOR_SET");
      for (const tutor of tutors) {
        try { await validateOperationalTutors(host, actor, [], [tutor]); } catch (error) { expected(error, row, "tutorIds", "TUTOR_INELIGIBLE"); }
      }
      const existing = await host.db.query(CLASS).findMany({ where: { campus: { documentId: text(row.values, "campusId") },
        academicPeriod: { documentId: text(row.values, "academicPeriodId") }, subjectLevel: { documentId: text(row.values, "subjectLevelId") } }, select: ["className"] });
      if (existing.some(candidate => normalized(candidate.className) === normalized(row.values.className))) addImportError(row, "className", "CLASS_DUPLICATE");
    }
  }
  if (kind === "STUDENTS") {
    duplicates(rows, row => text(row.values, "studentKey"), "studentKey", "DUPLICATE_KEY");
    duplicates(rows, row => JSON.stringify([learnerKey(row.values.firstName, row.values.lastName), row.values.email, row.values.campusId]), "studentKey", "DUPLICATE_ROW");
  } else if (kind === "CLASSES") {
    duplicates(rows, row => text(row.values, "classKey"), "classKey", "DUPLICATE_KEY");
    duplicates(rows, row => classKey(row.values), "className", "DUPLICATE_ROW");
  } else {
    duplicates(rows, row => JSON.stringify([row.values.familyKey, row.values.childKey]), "childKey", "DUPLICATE_KEY");
    duplicates(rows, row => JSON.stringify([familyLearnerKey(row.values.childFirstName, row.values.childLastName, row.values.dateOfBirth), row.values.campusId]), "childKey", "DUPLICATE_ROW");
    const groups = new Map<string, ImportRow[]>();
    for (const row of rows) { const key = text(row.values, "familyKey"); const group = groups.get(key) ?? []; group.push(row); groups.set(key, group); }
    for (const group of groups.values()) {
      if (group.length < 1 || group.length > 6) for (const row of group) addImportError(row, "familyKey", "FAMILY_SIZE");
      for (const column of ["guardianFirstName", "guardianLastName", "guardianEmail", "guardianPhone", "relationship", "campusId", "privacyNoticeVersion"]) {
        if (new Set(group.map(row => row.values[column] ?? "")).size > 1) for (const row of group) addImportError(row, column, "FAMILY_DISAGREEMENT");
      }
    }
  }
  return result;
}
