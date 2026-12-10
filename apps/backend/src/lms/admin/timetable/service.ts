import type { Core } from "@strapi/strapi";
import { requireAdminActor, type AdminActor } from "../../audit/admin-context";
import { appendLinkedAdminEvent, requireAdminRequestMutation, runAdminRequest } from "../../audit/replay";
import { checkVersion, lockRecord, refuse } from "../../enrolment/lifecycle";
import { validateLmsInput } from "../../http/schemas";
import { generationPlace, persistGeneratedSessions, lockedChangeSession, persistSessionChange, type SessionChangeKind, type GenerationPattern } from "../../timetable/writes";
import { CLASS, SESSION, SESSION_POPULATE, type Row } from "../../timetable/sessions";

import { adminSessionRow } from "./reads";

export const GENERATE_SESSIONS = "POST:/api/v1/lms/admin/classes/{classId}/sessions/generate";
export type GenerateInput = GenerationPattern & { requestId: string; expectedUpdatedAt: string; reason: string;
  campusId?: string; room?: string; onlineLink?: string };

/** The actor comes from the private policy admission. No Strapi admin user/session is synthesized. */
export async function generateAdminSessions(host: Core.Strapi, actor: AdminActor, classId: string, body: GenerateInput) {
  if (actor.operation !== GENERATE_SESSIONS) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput("lms/admin-generate-sessions", { params: { classId }, body: { data: body } });
  const where = generationPlace(body);
  let current: Row;
  let recipients: string[] = [];
  const result = await runAdminRequest(host, actor, { requestId: body.requestId, body, target: { type: "class", documentId: classId } }, {
    admit: async () => {
      if (!await lockRecord(host, CLASS, classId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
      current = await host.db.query(CLASS).findOne({ where: { documentId: classId }, populate: ["students", "tutors"] }) as Row;
      if (where.campusId && !await lockRecord(host, "api::lms-campus.lms-campus", where.campusId)) return refuse(404, "NOT_FOUND", "LMS record was not found.");
    },
    checkVersion: async () => checkVersion(current, body.expectedUpdatedAt),
    mutate: async () => {
      await requireAdminRequestMutation(host, actor);
      const generated = await persistGeneratedSessions(host, actor, classId, body, where);
      recipients = [...new Set([...(current.students as Row[] ?? []), ...(current.tutors as Row[] ?? [])].map(person => person.documentId))].sort();
      return { outcome: { classId, createdIds: generated.createdIds, skipped: generated.skipped },
        event: { eventType: "SESSIONS_GENERATED", targetType: "class", targetDocumentId: classId,
          userDocumentId: null, reason: body.reason, payload: { createdCount: generated.createdIds.length } } };
    },
    // One correlated learner/Tutor event per affected person, never one per replay or per created session.
    afterAppend: async (_event, outcome) => {
      if (!(outcome.createdIds as string[]).length) return;
      for (const person of recipients) await appendLinkedAdminEvent(host, actor, { eventType: "SESSIONS_GENERATED", targetType: "class",
        targetDocumentId: classId, userDocumentId: person, reason: body.reason, payload: { createdCount: (outcome.createdIds as string[]).length } }, `sessions-${person}`);
    },
  });
  return { data: { createdIds: result.outcome.createdIds as string[], skipped: result.outcome.skipped as number } };
}

export const SESSION_CHANGES = {
  cancel: { operation: "POST:/api/v1/lms/admin/sessions/{sessionId}/cancel", schema: "lms/admin-cancel-session" },
  move: { operation: "POST:/api/v1/lms/admin/sessions/{sessionId}/move", schema: "lms/admin-move-session" },
  "make-up": { operation: "POST:/api/v1/lms/admin/sessions/{sessionId}/make_up", schema: "lms/admin-book-make-up" },
} as const;
export type ChangeInput = { requestId: string; expectedUpdatedAt: string; reason: string; changeNote: string;
  startsAt?: string; endsAt?: string; campusId?: string; room?: string; onlineLink?: string };

/** Replays keep only a reference; the response is reconstructed through the safe Admin-only session projection. */
export async function changeAdminSession(host: Core.Strapi, actor: AdminActor, sessionId: string, kind: SessionChangeKind, body: ChangeInput) {
  const descriptor = SESSION_CHANGES[kind];
  if (actor.operation !== descriptor.operation) return refuse(403, "ADMIN_OPERATION_REQUIRED", "Administrative admission is required.");
  await requireAdminActor(host, actor);
  validateLmsInput(descriptor.schema, { params: { sessionId }, body: { data: body } });
  let current: Row;
  let recipients: string[] = [];
  let eventDetails: Awaited<ReturnType<typeof persistSessionChange>>;
  // A make-up event targets the created row (Phase 19 meaning); the digest still binds the original session id.
  const request = kind === "make-up" ? { requestId: body.requestId, body: { ...body, sessionId }, target: { type: "session", documentId: null } }
    : { requestId: body.requestId, body, target: { type: "session", documentId: sessionId } };
  const result = await runAdminRequest(host, actor, request, {
    admit: async prior => {
      current = await lockedChangeSession(host, sessionId);
      if (prior?.documentId && !await host.db.query(SESSION).findOne({ where: { documentId: prior.documentId,
        lmsClass: { documentId: (current.lmsClass as Row).documentId } } })) return refuse(404, "NOT_FOUND", "LMS record was not found.");
    },
    checkVersion: async () => checkVersion(current, body.expectedUpdatedAt),
    mutate: async () => {
      const changed = await persistSessionChange(host, actor, current, kind, body);
      eventDetails = changed;
      const cls = await host.db.query(CLASS).findOne({ where: { documentId: (current.lmsClass as Row).documentId }, populate: ["students", "tutors"] }) as Row;
      recipients = [...new Set([...(cls.students as Row[] ?? []), ...(cls.tutors as Row[] ?? [])].map(person => person.documentId))].sort();
      return { outcome: { documentId: changed.row.documentId }, event: { eventType: changed.eventType, targetType: "session",
        targetDocumentId: changed.row.documentId, userDocumentId: null, reason: body.reason, payload: changed.payload } };
    },
    afterAppend: async (_event, outcome) => {
      for (const person of recipients) await appendLinkedAdminEvent(host, actor, { eventType: eventDetails.eventType, targetType: "session",
        targetDocumentId: String(outcome.documentId), userDocumentId: person, reason: body.reason, payload: eventDetails.payload }, `session-${person}`);
    },
  });
  const row = await host.db.query(SESSION).findOne({ where: { documentId: result.outcome.documentId }, populate: SESSION_POPULATE }) as Row;
  return { data: adminSessionRow(row) };
}
