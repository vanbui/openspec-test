import type { Core } from "@strapi/strapi";
import { assertNoSelfAdministration, requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { appendLinkedAdminEvent, runAdminRequest } from "../../audit/replay";
import { refuse } from "../../enrolment/lifecycle";
import { validateLmsInput } from "../../http/schemas";
import { ADMIN_CORRECT_ROLL, withAdminRecorder } from "../../model/attendance-recorder";
import { lockedChangeSession } from "../../timetable/writes";
import { readRoll, rollBody, type Entry } from "../../timetable/roll";
import { ATTENDANCE, iso } from "../../timetable/sessions";

export const ADMIN_GET_ROLL = "GET:/api/v1/lms/admin/sessions/{sessionId}/roll";
export { ADMIN_CORRECT_ROLL };
export type CorrectRollInput = { requestId: string; expectedUpdatedAt: string | null; reason: string; entries: Entry[] };
export function validateRollEntries(entries: Entry[]) {
  if (!entries.length) return refuse(400, "ROLL_EMPTY", "A roll needs at least one entry.");
  if (new Set(entries.map(entry => entry.studentId)).size !== entries.length) return refuse(422, "ROLL_DUPLICATE_STUDENT", "Duplicate Student.");
  for (const entry of entries) {
    const absent = entry.status === "ABSENT" || entry.status === "EXCUSED";
    if (absent !== (entry.absenceReason != null)) return refuse(422, "ROLL_REASON_INVALID", "An absence reason goes with Absent or Excused only.");
  }
}
export async function getAdminSessionRoll(host: Core.Strapi, actor: AdminActor, sessionId: string) {
  if (actor.operation !== ADMIN_GET_ROLL) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput("lms/admin-get-session-roll", { params: { sessionId } });
  return rollBody(await readRoll(host, sessionId, null, null), new Date());
}
export async function correctAdminSessionRoll(host: Core.Strapi, actor: AdminActor, sessionId: string, body: CorrectRollInput) {
  if (actor.operation !== ADMIN_CORRECT_ROLL) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput("lms/admin-correct-session-roll", { params: { sessionId }, body: { data: body } });
  validateRollEntries(body.entries);
  let roll: Awaited<ReturnType<typeof readRoll>>;
  await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "session", documentId: sessionId } }, {
    admit: async () => { await lockedChangeSession(host, sessionId); roll = await readRoll(host, sessionId, null, null); },
    checkVersion: async () => {
      if ((iso(body.expectedUpdatedAt) ?? null) !== roll.updatedAt) return refuse(409, "ROLL_CHANGED", "The roll has changed.");
    },
    mutate: async () => {
      if (roll.session.status !== "SCHEDULED") return refuse(409, "ROLL_CLOSED", "A cancelled session has no writable roll.");
      assertNoSelfAdministration(await requireAdminActor(host, actor), { personDocumentIds: body.entries.map(entry => entry.studentId) });
      const students = new Set(roll.students.map(student => student.documentId));
      if (body.entries.some(entry => !students.has(entry.studentId))) return refuse(422, "ROLL_STUDENT_NOT_IN_CLASS", "Student is not in this class.");
      await withAdminRecorder(host, actor, sessionId, body.entries.map(entry => entry.studentId), async () => {
        const recordedAt = new Date(Math.max(Date.now(), roll.updatedAt ? Date.parse(roll.updatedAt) + 1 : 0)).toISOString();
        for (const entry of body.entries) {
          const data = { status: entry.status, absenceReason: entry.absenceReason ?? null, note: entry.note ?? null, recordedBy: actor.documentId, recordedAt };
          const existing = roll.byStudent.get(entry.studentId);
          if (existing) await host.documents(ATTENDANCE).update({ documentId: existing.documentId, data } as never);
          else await host.documents(ATTENDANCE).create({ data: { ...data, session: sessionId, student: entry.studentId } } as never);
        }
      });
      return { outcome: { documentId: sessionId }, event: { eventType: "ATTENDANCE_CORRECTED", targetType: "session", targetDocumentId: sessionId,
        userDocumentId: null, reason: body.reason, payload: { rowCount: body.entries.length } } };
    },
    afterAppend: async () => {
      for (const entry of body.entries) await appendLinkedAdminEvent(host, actor, { eventType: "ATTENDANCE_CORRECTED", targetType: "session",
        targetDocumentId: sessionId, userDocumentId: entry.studentId, reason: body.reason, payload: { rowCount: 1 } }, `roll-${entry.studentId}`);
    },
  });
  return rollBody(await readRoll(host, sessionId, null, null), new Date());
}
