import { isReleased } from "../../scope/projection";
import { roundedResultScore } from "../../attempts/result-score";

/** Fixed public columns from the approved operations record §8. No arbitrary fields or totals. */
export const EXPORT_HEADERS = {
  roster: ["studentId", "studentName", "yearLevel", "campus", "classId", "className", "academicPeriod", "enrolmentId", "lifecycleStatus"],
  gradebook: ["studentId", "studentName", "classId", "className", "academicPeriod", "workId", "workTitle", "workType", "dueAt", "submissionStatus", "releaseStatus", "score", "maxScore", "publishedAt", "feedback"],
  results: ["studentId", "studentName", "classId", "className", "academicPeriod", "workId", "workTitle", "workType", "attemptId", "submittedAt", "releaseStatus", "score", "maxScore", "publishedAt", "feedback"],
} as const;
export type ExportKind = keyof typeof EXPORT_HEADERS;
export type ExportCell = string | number;
export type ExportRow = Record<string, ExportCell>;
export type Source = { documentId: string; [key: string]: unknown };
export const text = (value: unknown): string => typeof value === "string" ? value : "";
export const iso = (value: unknown): string => {
  const time = value instanceof Date ? value.getTime() : typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : "";
};
export const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
/** Same rounding as the family released-result read, so PostgreSQL decimal strings export like SQLite numbers. */
export const number = (value: unknown): number | "" => { const rounded = roundedResultScore(value); return rounded !== null && rounded >= 0 ? rounded : ""; };

/** Parent-equivalent publication only. Called before a row can cross the selector boundary. */
export function releasedResult(type: "WRITING" | "ONLINE_TEST", row?: Source) {
  const blank = { releaseStatus: "Not released", score: "" as ExportCell, maxScore: "" as ExportCell, publishedAt: "", feedback: "" };
  if (!row) return blank;
  if (type === "WRITING") {
    if (row.submissionStatus !== "SUBMITTED" || !isReleased(row) || !iso(row.releasedAt)) return blank;
    return { releaseStatus: "Released", score: number(row.finalScore), maxScore: "", publishedAt: iso(row.releasedAt), feedback: text(row.tutorFeedback) };
  }
  if (row.attemptStatus !== "SUBMITTED" || !iso(row.submittedAt)) return blank;
  const score = number(row.score);
  return { releaseStatus: "Released", score, maxScore: score === "" ? "" : 100, publishedAt: iso(row.submittedAt), feedback: "" };
}

export function fixedRow(kind: ExportKind, values: ExportRow): ExportRow {
  return Object.fromEntries(EXPORT_HEADERS[kind].map(key => [key, values[key] ?? ""]));
}
export function sortRows(kind: ExportKind, rows: ExportRow[]) {
  return rows.sort((a, b) => kind === "results"
    ? compare(text(a.submittedAt), text(b.submittedAt)) || compare(text(a.studentId), text(b.studentId)) || compare(text(a.workId), text(b.workId)) || compare(text(a.attemptId), text(b.attemptId))
    : compare(text(a.studentName), text(b.studentName)) || compare(text(a.studentId), text(b.studentId))
      || (kind === "gradebook" ? compare(text(a.dueAt) || "\uffff", text(b.dueAt) || "\uffff") || compare(text(a.workId), text(b.workId)) : 0));
}
