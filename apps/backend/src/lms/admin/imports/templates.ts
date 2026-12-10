/** App-owned CSV vocabulary from approved admin operations §7; no API or identity authority. */
export const IMPORT_TEMPLATES = {
  STUDENTS: {
    required: ["studentKey", "firstName", "lastName", "email", "campusId"],
    optional: ["dateOfBirth", "yearLevel", "daySchool", "contactPhone", "guardianName", "guardianEmail", "guardianPhone", "subjectIds"],
  },
  FAMILIES: {
    required: ["familyKey", "childKey", "guardianFirstName", "guardianLastName", "guardianEmail", "relationship", "campusId", "privacyNoticeVersion", "childFirstName", "childLastName", "dateOfBirth", "yearLevel", "AI_MARKING", "MEDIA", "COMMUNICATION"],
    optional: ["guardianPhone", "childEmail", "daySchool", "subjectIds"],
  },
  CLASSES: {
    required: ["classKey", "className", "subjectLevelId", "academicPeriodId", "campusId"],
    optional: ["description", "startDate", "endDate", "classDayTime", "zoomLink", "tutorIds"],
  },
} as const;
export type ImportKind = keyof typeof IMPORT_TEMPLATES;
export type ImportCell = string | boolean | string[];
export type ImportValues = Record<string, ImportCell>;
export type ImportDiagnostic = { column: string; code: string; message: string };
export type ImportRow = { rowNumber: number; key: string; action: "CREATE" | "ERROR"; values: ImportValues; errors: ImportDiagnostic[] };
export type ParsedImport = { kind: ImportKind; rows: ImportRow[] };
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 500;
export const IMPORT_MAX_CELL = 1000;
export const DOCUMENT_ID = /^(?![0-9]+$)[a-z0-9]{24}$/;
export function addImportError(row: ImportRow, column: string, code: string): void {
  if (!row.errors.some(error => error.column === column && error.code === code))
    row.errors.push({ column, code, message: `Check ${column}: ${code}.` });
  row.action = "ERROR";
}
