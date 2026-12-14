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
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const importLabels = { STUDENTS: 'Students', FAMILIES: 'Families', CLASSES: 'Classes' } as const;
export const importEffects = {
  STUDENTS: 'This creates pending applications. It does not create learner accounts or class access.',
  FAMILIES: "This creates family submissions and pending applications. Consent choices take effect only when approved. Group children by familyKey, with 1–6 children per family. A child without their own email cannot be approved yet.",
  CLASSES: 'This creates classes with the listed existing Tutors. It does not add learners.',
} as const;
export function templateCsv(kind: ImportKind): string {
  return [...IMPORT_TEMPLATES[kind].required, ...IMPORT_TEMPLATES[kind].optional].join(',') + '\r\n';
}
export function templateHref(kind: ImportKind): string { return `data:text/csv;charset=utf-8,${encodeURIComponent(templateCsv(kind))}`; }
