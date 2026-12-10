import type { AssignmentPerson, AssignmentRow, AssignmentTest } from "../../../lms/admin/assignments/service";

export type AssignmentList = {
  data: AssignmentRow[]; pagination: { page: number; pageSize: number; total: number; hasMore: boolean };
  context: { test: AssignmentTest; candidates: AssignmentPerson[] } | { student: AssignmentPerson };
};
export type Filter = { kind: "test" | "student"; documentId: string };
export type PendingAction = { kind: "send" | "revoke"; row: AssignmentRow } | { kind: "assign"; count: number } | null;

export const isDocumentId = (value: string) => /^[a-z0-9]{24}$/.test(value.trim());

export function listPath(filter: Filter, page: number): string {
  return `/lms/module-test-assignments?${filter.kind === "test" ? "testDocumentId" : "studentDocumentId"}=${encodeURIComponent(filter.documentId.trim())}&page=${page}`;
}

export function recipient(person: AssignmentPerson): string {
  return person.email ? `${person.displayName} (${person.email})` : person.displayName;
}

export function deliveryStatus(row: AssignmentRow): string {
  if (row.revokedAt) return "Revoked";
  if (row.attempt === "SUBMITTED") return "Submitted";
  if (row.attempt === "IN_PROGRESS") return "In progress";
  return row.sendCount > 0 ? "Link sent" : "Not sent";
}

export const canSend = (row: AssignmentRow) => row.test.testType === "MODULE" && !row.revokedAt && row.attempt !== "SUBMITTED";
export const canRevoke = (row: AssignmentRow) => row.test.testType === "MODULE" && !row.revokedAt;

/** The confirmation names the recipient, so a link is never sent to the wrong person by a stray click. */
export function confirmationText(action: Exclude<PendingAction, null>): { title: string; body: string } {
  if (action.kind === "assign") return { title: "Assign this test?", body: `Assign the test to ${action.count} Student${action.count === 1 ? "" : "s"}. No link is sent until you send it.` };
  if (action.kind === "revoke") return { title: "Revoke this assignment?", body: `${recipient(action.row.student)} loses access to "${action.row.test.title}". Every link already sent stops working.` };
  const again = action.row.sendCount > 0;
  return { title: again ? "Resend the exam link?" : "Send the exam link?",
    body: `Email a link for "${action.row.test.title}" to ${recipient(action.row.student)}.${again ? " The earlier link stops working; the student keeps their saved answers." : ""}` };
}

export function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";
}
