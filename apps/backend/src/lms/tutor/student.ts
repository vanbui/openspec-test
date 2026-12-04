import type { Core, UID } from "@strapi/strapi";
import { appendLearnerRecordOpened } from "../family/access-events";
import type { AcademicContext } from "../http/academic";
import { projectForCaller } from "../scope/projection";
import { admitTutorRead, fail, person, publicColumn, readCells, readClassColumns, type Row } from "./gradebook";

const CLASS = "api::lms-class.lms-class" as UID.ContentType;
const USER = "api::idambox-user.idambox-user" as UID.ContentType;
/** Above this many cells the page is refused rather than truncated (lms-phase-17-tutor-workspace item 2). */
export const TUTORED_STUDENT_CELL_CAP = 500;

const subjectLevel = (row: Row | undefined, callerDocumentId: string) => !row || !/^[a-z0-9]{24}$/.test(row.documentId) ? null
  : projectForCaller("subject-level", row, { branches: ["tutor"], callerDocumentId });

/** GET /api/v1/lms/tutor/students/{studentId} (lms/get-tutored-student): the Student across the classes they share with the caller. */
export async function serveTutoredStudent(host: Core.Strapi, ctx: AcademicContext) {
  const operation = "GET:/api/v1/lms/tutor/students/{studentId}";
  const { input, caller, membership, params } = await admitTutorRead(host, ctx, "lms/get-tutored-student", operation);
  const studentId = params.studentId;
  const { classId } = input.query as { classId?: string };
  if (studentId === caller) return fail(404);
  const shared = await host.db.query(CLASS).findMany({
    where: { documentId: { $in: [...membership.tutorClassIds].filter(id => classId === undefined || id === classId) },
      students: { documentId: { $eq: studentId } } },
    orderBy: [{ className: "asc" }, { documentId: "asc" }],
  }) as Row[];
  if (!shared.length) return fail(404);
  const student = await host.db.query(USER).findOne({ where: { documentId: studentId } }) as Row | null;
  if (!student) return fail(404);
  const now = new Date();
  const classes = [];
  const results = new Map<string, { subjectLevel: ReturnType<typeof subjectLevel>; results: { testId: string; title: string; score: number | null; submittedAt: string | null }[] }>();
  let cellCount = 0;
  for (const row of shared) {
    const { lmsClass, columns } = await readClassColumns(host, row.documentId);
    cellCount += columns.length;
    if (cellCount > TUTORED_STUDENT_CELL_CAP) return fail(422);
    const cells = (await readCells(host, columns, [studentId], now)).get(studentId) ?? [];
    const level = subjectLevel(lmsClass.subjectLevel as Row | undefined, caller);
    classes.push({ class: { documentId: lmsClass.documentId, name: String(lmsClass.className), subjectLevel: level }, columns: columns.map(publicColumn), cells });
    const key = typeof level?.documentId === "string" ? level.documentId : "";
    const group = results.get(key) ?? { subjectLevel: level, results: [] };
    for (const [index, column] of columns.entries()) {
      const cell = cells[index];
      if (column.kind !== "WRITING_HOMEWORK" && cell?.state === "SUBMITTED") {
        group.results.push({ testId: column.columnId, title: column.title, score: cell.score, submittedAt: cell.submittedAt });
      }
    }
    results.set(key, group);
  }
  const testResults = [...results.values()].filter(group => group.results.length).map(group => ({ ...group,
    results: group.results.sort((a, b) => (a.submittedAt ?? "") < (b.submittedAt ?? "") ? -1 : (a.submittedAt ?? "") > (b.submittedAt ?? "") ? 1
      : a.testId < b.testId ? -1 : 1) }));
  // lms-phase-20-families-consent item 11: opening a learner's page is recorded in their access history.
  await appendLearnerRecordOpened(host, { actorDocumentId: caller, actorRole: "Tutor", studentDocumentId: studentId, resource: "tutor-student", operation: "lms/get-tutored-student" });
  return { data: { student: person(student), classes, testResults } };
}
