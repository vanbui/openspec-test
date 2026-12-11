import type { Core, UID } from "@strapi/strapi";
import { refuse } from "../../enrolment/lifecycle";
import { ref } from "../classes/reads";
import type { LmsRow } from "../../model/rules";
import { EXPORT_HEADERS, compare, fixedRow, iso, releasedResult, sortRows, text, type ExportKind, type ExportRow, type Source } from "./projection";

const CLASS = "api::lms-class.lms-class", USER = "api::idambox-user.idambox-user";
const HOMEWORK = "api::lms-writing-homework.lms-writing-homework", TEST = "api::lms-online-test.lms-online-test";
const SUBMISSION = "api::lms-writing-submission.lms-writing-submission", ATTEMPT = "api::lms-online-test-attempt.lms-online-test-attempt";
export const EXPORT_ROW_LIMIT = 10_000;
export function assertExportSize(count: number) {
  if (!Number.isSafeInteger(count) || count < 0 || count > EXPORT_ROW_LIMIT) refuse(413, "EXPORT_TOO_LARGE", "Narrow the class or academic period.");
}
const id = /^[a-z0-9]{24}$/;
const relation = (row: Source, key: string) => row[key] as Source | null | undefined;
const query = (host: Core.Strapi, uid: string) => host.db.query(uid as UID.ContentType);
const rows = async (host: Core.Strapi, uid: string, options: object) => await query(host, uid).findMany(options) as Source[];

/** Trusted internal selector. The route owner must admit/recheck the Admin actor in its transaction before calling. */
export async function selectExport(host: Core.Strapi, kind: ExportKind, input: { classId: string; academicPeriodId?: string }) {
  if (!Object.prototype.hasOwnProperty.call(EXPORT_HEADERS, kind) || !id.test(input.classId) || (kind === "results" ? !id.test(input.academicPeriodId ?? "") : input.academicPeriodId !== undefined))
    return refuse(400, "INVALID_INPUT", "Invalid export selection.");
  const cls = await query(host, CLASS).findOne({ where: { documentId: input.classId,
    campus: { documentId: { $notNull: true } }, subjectLevel: { documentId: { $notNull: true } },
    academicPeriod: { documentId: input.academicPeriodId ?? { $notNull: true } } },
    select: ["id", "documentId", "className"], populate: { campus: true, academicPeriod: true } }) as Source | null;
  if (!cls) return refuse(404, "NOT_FOUND", "LMS record was not found.");
  const base = { classId: cls.documentId, className: text(cls.className), academicPeriod: ref(relation(cls, "academicPeriod") as LmsRow).name };
  // This unidirectional membership relation has no User inverse. Page its metadata-owned join table,
  // rather than populating the entire class or inventing an inverse domain relation.
  const attr = host.db.metadata.get(CLASS).attributes.students as unknown as {
    joinTable: { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } } };
  const join = attr.joinTable;
  // Raw join reads must join the caller's audited transaction (SQLite has one connection). Nested
  // db.transaction reuses the outer trx; a standalone call gets its own short read transaction.
  const membership = <T>(read: (builder: ReturnType<typeof host.db.getConnection>) => Promise<T>) =>
    host.db.transaction(({ trx }) => read(host.db.getConnection(join.name).transacting(trx).where(join.joinColumn.name, cls.id as number)));
  const count = Number((await membership(builder => builder.count({ total: "*" }).first()) as { total?: unknown } | undefined)?.total ?? 0);
  const workWhere = { module: { lmsClass: { documentId: cls.documentId } } };
  const testWhere = { ...workWhere, testType: "MODULE" };
  let works: Source[] = [];
  if (kind === "roster") assertExportSize(count);
  if (kind === "gradebook" && count) {
    const workCount = await query(host, HOMEWORK).count({ where: workWhere }) + await query(host, TEST).count({ where: testWhere });
    assertExportSize(count * workCount);
    if (!workCount) return { kind, headers: EXPORT_HEADERS[kind], rows: [] as ExportRow[] };
    works = [
      ...(await rows(host, HOMEWORK, { where: workWhere, select: ["documentId", "title", "dueDate"], limit: EXPORT_ROW_LIMIT })).map(row => ({ ...row, workType: "WRITING" })),
      ...(await rows(host, TEST, { where: testWhere, select: ["documentId", "title", "dueDate"], limit: EXPORT_ROW_LIMIT })).map(row => ({ ...row, workType: "ONLINE_TEST" })),
    ];
  }
  const memberBatch = async (offset: number) => {
    const links = await membership(builder => builder.select(join.inverseJoinColumn.name).orderBy(join.inverseJoinColumn.name, "asc").offset(offset).limit(250)) as Record<string, number>[];
    return rows(host, USER, { where: { id: { $in: links.map(row => row[join.inverseJoinColumn.name]) } }, select: ["documentId", "displayName"], limit: 250 });
  };
  // Preflight the complete submitted selection before allocating any output rows.
  if (kind === "results") {
    let total = 0;
    for (let offset = 0; offset < count; offset += 250) {
      const ids = (await memberBatch(offset)).map(row => row.documentId);
      for (const [uid, field, status, scoped] of [[SUBMISSION, "writingHomework", "submissionStatus", workWhere], [ATTEMPT, "onlineTest", "attemptStatus", testWhere]] as const) {
        total += await query(host, uid).count({ where: { student: { documentId: { $in: ids } }, [field]: scoped, [status]: "SUBMITTED" } });
        assertExportSize(total);
      }
    }
  }
  const output: ExportRow[] = [];
  for (let offset = 0; offset < count; offset += 250) {
    const students = await memberBatch(offset);
    const ids = students.map(row => row.documentId);
    const studentWhere = { documentId: { $in: ids } };
    if (kind === "roster") {
      const profiles = await rows(host, "api::lms-learner-profile.lms-learner-profile", { where: { idamboxUser: studentWhere }, select: ["documentId", "daySchoolLevel"], populate: { idamboxUser: { select: ["documentId"] } } });
      const enrolments = await rows(host, "api::lms-enrolment.lms-enrolment", { where: { provisionedUser: studentWhere, lmsClass: { documentId: cls.documentId },
        academicPeriod: { documentId: relation(cls, "academicPeriod")!.documentId }, enrolmentStatus: "APPROVED", lifecycleStatus: "ENROLLED" },
        select: ["documentId", "yearLevel"], populate: { provisionedUser: { select: ["documentId"] } } });
      for (const student of students) {
        const matches = enrolments.filter(row => relation(row, "provisionedUser")?.documentId === student.documentId);
        const current = matches.length === 1 ? matches[0] : undefined;
        const profile = profiles.find(row => relation(row, "idamboxUser")?.documentId === student.documentId);
        output.push(fixedRow(kind, { ...base, studentId: student.documentId, studentName: text(student.displayName), yearLevel: text(profile?.daySchoolLevel ?? current?.yearLevel),
          campus: ref(relation(cls, "campus") as LmsRow).name, enrolmentId: current?.documentId ?? "", lifecycleStatus: current ? "ENROLLED" : "" }));
      }
      continue;
    }
    const byWork = new Map<string, Source>();
    for (const [uid, field, type, statusField, scoped] of [
      [SUBMISSION, "writingHomework", "WRITING", "submissionStatus", workWhere],
      [ATTEMPT, "onlineTest", "ONLINE_TEST", "attemptStatus", testWhere],
    ] as const) {
      const where = { student: studentWhere, [field]: scoped, ...(kind === "results" ? { [statusField]: "SUBMITTED" } : {}) };
      if (kind === "results") assertExportSize(output.length + await query(host, uid).count({ where }));
      // Batch source reads as well as members. Only publication fields are read; no content/answers.
      for (let at = 0; ; at += 250) {
        const batch = await rows(host, uid, { where, select: ["documentId", statusField, "submittedAt", ...(type === "WRITING" ? ["published", "releasedAt", "finalScore", "tutorFeedback"] : ["score", "startedAt"])],
          populate: { student: { select: ["documentId"] }, [field]: { select: ["documentId", "title", "dueDate"] } }, orderBy: { documentId: "asc" }, offset: at, limit: 250 });
        for (const row of batch) {
          const work = relation(row, field)!;
          const studentId = relation(row, "student")!.documentId;
          if (kind === "results") {
            assertExportSize(output.length + 1);
            output.push(fixedRow(kind, { ...base, studentId, studentName: text(students.find(item => item.documentId === studentId)?.displayName), workId: work.documentId,
              workTitle: text(work.title), workType: type, attemptId: row.documentId, submittedAt: iso(row.submittedAt), ...releasedResult(type, row) }));
          } else {
            const key = `${studentId}:${work.documentId}`;
            const previous = byWork.get(key);
            const rank = (item: Source) => `${item[statusField] === "SUBMITTED" ? "1" : "0"}:${iso(item.submittedAt) || iso(item.startedAt)}:${item.documentId}`;
            if (!previous || compare(rank(row), rank(previous)) > 0) byWork.set(key, row);
          }
        }
        if (batch.length < 250) break;
      }
    }
    if (kind === "gradebook") for (const student of students) for (const work of works) {
      assertExportSize(output.length + 1);
      const row = byWork.get(`${student.documentId}:${work.documentId}`);
      const type = work.workType as "WRITING" | "ONLINE_TEST";
      output.push(fixedRow(kind, { ...base, studentId: student.documentId, studentName: text(student.displayName), workId: work.documentId, workTitle: text(work.title), workType: type,
        dueAt: iso(work.dueDate), submissionStatus: !row ? "NOT_STARTED" : row.submissionStatus === "SUBMITTED" || row.attemptStatus === "SUBMITTED" ? "SUBMITTED" : "DRAFT", ...releasedResult(type, row) }));
    }
  }
  assertExportSize(output.length);
  return { kind, headers: EXPORT_HEADERS[kind], rows: sortRows(kind, output) };
}
