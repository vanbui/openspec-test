import assert from "node:assert/strict";
import test from "node:test";
import type { Core } from "@strapi/strapi";
import { EXPORT_HEADERS, fixedRow, releasedResult, sortRows, iso } from "../src/lms/admin/exports/projection";
import { assertExportSize, selectExport } from "../src/lms/admin/exports/select";

const expected = {
  roster: "studentId,studentName,yearLevel,campus,classId,className,academicPeriod,enrolmentId,lifecycleStatus",
  gradebook: "studentId,studentName,classId,className,academicPeriod,workId,workTitle,workType,dueAt,submissionStatus,releaseStatus,score,maxScore,publishedAt,feedback",
  results: "studentId,studentName,classId,className,academicPeriod,workId,workTitle,workType,attemptId,submittedAt,releaseStatus,score,maxScore,publishedAt,feedback",
} as const;
const blank = { releaseStatus: "Not released", score: "", maxScore: "", publishedAt: "", feedback: "" };
const at = "2026-12-01T23:59:59.123Z";
const refusal = (code: string) => (error: any) => error.code === code || String(error.message).includes(code);
test("exact fixed columns and closed rows for each kind, with no extra values or totals", () => {
  for (const kind of ["roster", "gradebook", "results"] as const) {
    assert.equal(EXPORT_HEADERS[kind].join(","), expected[kind]);
    const row = fixedRow(kind, { studentId: "s", privateField: "UNPUBLISHED_SENTINEL", total: 987654 });
    assert.deepEqual(Object.keys(row), [...EXPORT_HEADERS[kind]]);
    assert.equal(JSON.stringify(row).includes("SENTINEL"), false);
    assert.equal(JSON.stringify(row).includes("987654"), false);
  }
});
test("writing release requires submitted publication; no draft fields, marks or inferred maximum escape", () => {
  for (const changes of [{}, { published: true }, { releasedAt: at }, { published: true, releasedAt: at, submissionStatus: "DRAFT" }, { published: true, releasedAt: "invalid" }]) {
    assert.deepEqual(releasedResult("WRITING", { documentId: "s", submissionStatus: "SUBMITTED", published: false,
      finalScore: 987654, tutorFeedback: "UNPUBLISHED_FEEDBACK_SENTINEL", ...changes }), blank);
  }
  assert.deepEqual(releasedResult("WRITING", { documentId: "s", submissionStatus: "SUBMITTED", published: true, releasedAt: at,
    finalScore: 7, tutorFeedback: "Family publication", tutorCorrection: "INTERNAL_SENTINEL" }),
  { releaseStatus: "Released", score: 7, maxScore: "", publishedAt: at, feedback: "Family publication" });
});
test("online submitted instant is released, in-progress scores stay blank, nonfinite scores stay blank", () => {
  for (const attemptStatus of ["IN_PROGRESS", "NOT_STARTED", "DRAFT"]) assert.deepEqual(releasedResult("ONLINE_TEST", { documentId: "a", attemptStatus, score: 987654, submittedAt: at }), blank);
  assert.deepEqual(releasedResult("ONLINE_TEST", { documentId: "a", attemptStatus: "SUBMITTED", submittedAt: at, score: 0 }),
    { releaseStatus: "Released", score: 0, maxScore: 100, publishedAt: at, feedback: "" });
  assert.equal(releasedResult("ONLINE_TEST", { documentId: "a", attemptStatus: "SUBMITTED", score: 5 }).releaseStatus, "Not released");
  for (const score of [NaN, Infinity, -1, "", "x", null]) assert.equal(releasedResult("ONLINE_TEST", { documentId: "a", attemptStatus: "SUBMITTED", submittedAt: at, score }).score, "");
  // PostgreSQL returns decimal columns as strings; the family read rounds them, and so does the export.
  for (const [score, expected] of [["8", 8], ["7.6", 8], [7.4, 7]] as const)
    assert.equal(releasedResult("ONLINE_TEST", { documentId: "a", attemptStatus: "SUBMITTED", submittedAt: at, score }).score, expected);
  assert.equal(iso(Date.parse(at)), at); assert.equal(iso(new Date(at)), at);
});
test("stable order uses names/ids then dueAt/workId, or submittedAt/studentId/workId/attemptId", () => {
  const items = [{ studentName: "B", studentId: "a", dueAt: at, workId: "a" }, { studentName: "A", studentId: "b", dueAt: "", workId: "z" },
    { studentName: "A", studentId: "a", dueAt: at, workId: "z" }, { studentName: "A", studentId: "a", dueAt: at, workId: "a" }];
  assert.deepEqual(sortRows("gradebook", items).map(row => `${row.studentId}:${row.workId}`), ["a:a", "a:z", "b:z", "a:a"]);
  const results = [{ submittedAt: at, studentId: "b", workId: "a" }, { submittedAt: "2026-01-01T00:00:00.000Z", studentId: "z", workId: "a" }, { submittedAt: at, studentId: "a", workId: "a" }];
  assert.deepEqual(sortRows("results", results).map(row => row.studentId), ["z", "a", "b"]);
});
test("zero, one and 10000 rows are valid; 10001 refuses without truncation", () => {
  for (const count of [0, 1, 10000]) assert.doesNotThrow(() => assertExportSize(count));
  for (const count of [10001, -1, NaN, Infinity]) assert.throws(() => assertExportSize(count), refusal("EXPORT_TOO_LARGE"));
});

/** Query contract double: validates that oversize/class refusals precede source selection. */
function fakeHost(members: number, workCount = 1, exists = true) {
  const reads: string[] = [];
  const cls = { id: 1, documentId: "c".repeat(24), className: "Synthetic", campus: { documentId: "campus", name: "Campus" }, academicPeriod: { documentId: "p".repeat(24), year: 2099, periodType: "TERM", sequence: 1 } };
  const host = { db: {
    metadata: { get: () => ({ attributes: { students: { joinTable: { name: "members", joinColumn: { name: "class_id" }, inverseJoinColumn: { name: "user_id" } } } } }) },
    // The selector runs raw join reads through db.transaction so they join the caller's transaction.
    transaction: async (callback: (context: { trx: unknown }) => unknown) => callback({ trx: {} }),
    getConnection: () => ({ transacting() { return this; }, where() { return this; }, count() { return this; }, first: async () => ({ total: members }) }),
    query: (uid: string) => ({ findOne: async () => exists ? cls : null, count: async () => uid.includes("homework") ? workCount : 0,
      findMany: async () => { reads.push(uid); throw new Error("Unexpected source selection"); } }),
  } } as unknown as Core.Strapi;
  return { host, reads };
}
test("selectors check class/period and row cap before source reads; empty selection keeps headers", async () => {
  for (const kind of ["roster", "gradebook", "results"] as const) {
    const input = { classId: "c".repeat(24), ...(kind === "results" ? { academicPeriodId: "p".repeat(24) } : {}) };
    const missing = fakeHost(0, 0, false);
    await assert.rejects(selectExport(missing.host, kind, input), refusal("NOT_FOUND"));
    const empty = await selectExport(fakeHost(0).host, kind, input);
    assert.deepEqual(empty.rows, []); assert.deepEqual(empty.headers, EXPORT_HEADERS[kind]);
  }
  for (const [kind, members, works] of [["roster", 10001, 1], ["gradebook", 100, 101]] as const) {
    const f = fakeHost(members, works);
    await assert.rejects(selectExport(f.host, kind, { classId: "c".repeat(24) }), refusal("EXPORT_TOO_LARGE"));
    assert.deepEqual(f.reads, []);
  }
  await assert.rejects(selectExport(fakeHost(0).host, "results", { classId: "c".repeat(24) }), refusal("INVALID_INPUT"));
});

function selectionHost(memberCount: number, workCount: number, resultCount: number) {
  const students = Array.from({ length: memberCount }, (_, i) => ({ id: i + 1, documentId: `s${String(i).padStart(23, "0")}`, displayName: `Synthetic ${String(i).padStart(5, "0")}` }));
  const cls = { id: 1, documentId: "c".repeat(24), className: "Synthetic", campus: { documentId: "campus", name: "Campus" }, academicPeriod: { documentId: "p".repeat(24), year: 2099, periodType: "TERM", sequence: 1 } };
  const works = Array.from({ length: workCount }, (_, i) => ({ documentId: `w${String(i).padStart(23, "0")}`, title: "Synthetic work", dueDate: at }));
  const submissions = Array.from({ length: resultCount }, (_, i) => ({ documentId: `a${String(i).padStart(23, "0")}`, student: students[0], writingHomework: works[0],
    submissionStatus: "SUBMITTED", submittedAt: at, published: false, finalScore: 987654, tutorFeedback: "UNPUBLISHED_SENTINEL" }));
  let selectedSources = 0;
  const matches = (row: any, where: any): boolean => Object.entries(where ?? {}).every(([key, value]: [string, any]) => {
    if (value && typeof value === "object") {
      if ("$in" in value) return value.$in.includes(row[key]);
      return matches(row[key], value);
    }
    return row?.[key] === value;
  });
  const host = { db: {
    metadata: { get: () => ({ attributes: { students: { joinTable: { name: "members", joinColumn: { name: "class_id" }, inverseJoinColumn: { name: "user_id" } } } } }) },
    transaction: async (callback: (context: { trx: unknown }) => unknown) => callback({ trx: {} }),
    getConnection: () => ({ start: 0, size: 250, transacting() { return this; }, where() { return this; }, count() { return this; }, first: async () => ({ total: memberCount }),
      select() { return this; }, orderBy() { return this; }, offset(value: number) { this.start = value; return this; },
      limit(value: number) { this.size = value; return students.slice(this.start, this.start + this.size).map(student => ({ user_id: student.id })); } }),
    query: (uid: string) => {
      const all = uid === "api::idambox-user.idambox-user" ? students : uid === "api::lms-writing-homework.lms-writing-homework" ? works : uid === "api::lms-writing-submission.lms-writing-submission" ? submissions : [];
      return { findOne: async () => cls, count: async ({ where }: any) => uid.includes("homework") ? workCount : uid.includes("submission") ? submissions.filter(row => matches(row, { student: where.student, submissionStatus: where.submissionStatus })).length : 0,
        findMany: async ({ where, offset = 0, limit }: any) => {
          if (uid.includes("submission")) selectedSources++;
          return all.filter(row => matches(row, uid.includes("homework") ? {} : uid.includes("submission") ? { student: where.student, ...(where.submissionStatus ? { submissionStatus: where.submissionStatus } : {}) } : where)).slice(offset, limit == null ? undefined : offset + limit);
        } };
    },
  } } as unknown as Core.Strapi;
  return { host, sourceReads: () => selectedSources };
}
test("all selectors return zero/one/10000 exact rows; 10001 refuses before reading results", async () => {
  for (const count of [0, 1, 10000, 10001]) for (const kind of ["roster", "gradebook", "results"] as const) {
    const f = kind === "roster" ? selectionHost(count, 0, 0) : kind === "gradebook" ? selectionHost(1, count, 0) : selectionHost(1, 1, count);
    const input = { classId: "c".repeat(24), ...(kind === "results" ? { academicPeriodId: "p".repeat(24) } : {}) };
    if (count === 10001) {
      await assert.rejects(selectExport(f.host, kind, input), refusal("EXPORT_TOO_LARGE"));
      assert.equal(f.sourceReads(), 0);
    } else {
      const result = await selectExport(f.host, kind, input);
      assert.equal(result.rows.length, count);
      assert.equal(JSON.stringify(result).includes("UNPUBLISHED_SENTINEL"), false);
      assert.equal(JSON.stringify(result).includes("987654"), false);
    }
  }
});
