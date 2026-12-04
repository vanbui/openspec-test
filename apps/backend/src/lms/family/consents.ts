import type { Core, UID } from "@strapi/strapi";
import { appendLmsEvent } from "../audit/event-log";
import type { AcademicContext } from "../http/academic";
import { LMS_CONSENT_KINDS, LMS_LEARNER_CONSENT_UID, withTrustedFamilyWrite, type LmsConsentKind } from "../model/family";
import { admitParent, familyFail } from "./admission";
import { appendLearnerRecordOpened } from "./access-events";

/*
 * docs/contract-gaps/lms-phase-20-families-consent.md items 2 and 9, and lms-phase-20-ai-consent.md (option A): one
 * current consent per learner and kind; no row means not given. Every change appends CONSENT_RECORDED with the old and
 * new value, so the history is never overwritten.
 */
type Row = { id: number; documentId: string; [key: string]: unknown };
export type ConsentStatus = "GIVEN" | "WITHDRAWN";
export type ConsentVia = "PARENT" | "ENROLMENT" | "CENTRE";
const iso = (value: unknown): string | null => {
  const time = value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
};

async function currentConsents(host: Core.Strapi, student: string): Promise<Map<string, Row>> {
  const rows = await host.db.query(LMS_LEARNER_CONSENT_UID as UID.ContentType).findMany({ where: { student: { documentId: student } } }) as Row[];
  return new Map(rows.map(row => [String(row.kind), row]));
}

/** Whether the learner's guardian consent of this kind is GIVEN now (absent means not given; decision 5 item 2). */
export async function consentGiven(host: Core.Strapi, student: string, kind: LmsConsentKind): Promise<boolean> {
  const row = await host.db.query(LMS_LEARNER_CONSENT_UID as UID.ContentType).findOne({ where: { student: { documentId: student }, kind } }) as Row | null;
  return row?.status === "GIVEN";
}

export type RecordConsentInput = {
  student: string; kind: LmsConsentKind; status: ConsentStatus; via: ConsentVia;
  /** The IdamBox User who recorded it; null for Strapi admin staff, whose admin id goes in the event. */
  actorDocumentId: string | null; actorRole: string; adminUserId?: number; note?: string;
};

/**
 * Records one consent and its history event in one transaction. Returns false when the status is unchanged (no write,
 * no event). The only write path of lms-learner-consent: callers are the Parent operation, approval and Strapi admin.
 */
export async function recordConsent(host: Core.Strapi, input: RecordConsentInput, at = new Date()): Promise<boolean> {
  return host.db.transaction(async () => {
    const current = await host.db.query(LMS_LEARNER_CONSENT_UID as UID.ContentType).findOne({ where: { student: { documentId: input.student }, kind: input.kind } }) as Row | null;
    if (current?.status === input.status) return false;
    const recordedAt = at.toISOString();
    const data = { status: input.status, recordedVia: input.via, recordedBy: input.actorDocumentId, recordedAt };
    const documents = host.documents(LMS_LEARNER_CONSENT_UID as UID.ContentType);
    const written = await withTrustedFamilyWrite(host, input.student, () => current
      ? documents.update({ documentId: current.documentId, data } as never)
      : documents.create({ data: { student: input.student, kind: input.kind, ...data } } as never)) as unknown as Row;
    await appendLmsEvent(host, {
      eventType: "CONSENT_RECORDED", occurredAt: recordedAt, userDocumentId: input.student, actorDocumentId: input.actorDocumentId,
      actorRole: input.actorRole, sourceType: "learner-consent", sourceId: written.id, sourceDocumentId: written.documentId,
      dedupeKey: `consent:${input.student}:${input.kind}:${recordedAt}:${input.status}`,
      payload: { kind: input.kind, from: current?.status ?? "NOT_RECORDED", to: input.status, via: input.via,
        ...(input.adminUserId !== undefined ? { adminUserId: input.adminUserId } : {}), ...(input.note ? { note: input.note } : {}) },
    });
    return true;
  });
}

async function consentsBody(host: Core.Strapi, student: string) {
  const current = await currentConsents(host, student);
  return { data: LMS_CONSENT_KINDS.map(kind => {
    const row = current.get(kind);
    return { kind, status: row ? row.status as ConsentStatus : "NOT_RECORDED" as const, recordedAt: row ? iso(row.recordedAt) : null,
      recordedVia: row ? row.recordedVia as ConsentVia : null, updatedAt: row ? iso(row.updatedAt) : null };
  }) };
}

const GET = "GET:/api/v1/lms/children/{studentId}/consents";
const PUT = "PUT:/api/v1/lms/children/{studentId}/consents";

/** GET /api/v1/lms/children/{studentId}/consents (lms/get-child-consents). */
export async function serveGetChildConsents(host: Core.Strapi, ctx: AcademicContext) {
  const { caller, child } = await admitParent(host, ctx, "lms/get-child-consents", GET);
  if (!child) return familyFail(404);
  const body = await consentsBody(host, child);
  await appendLearnerRecordOpened(host, { actorDocumentId: caller, actorRole: "Parent", studentDocumentId: child, resource: "consents", operation: "lms/get-child-consents" });
  return body;
}

/** PUT /api/v1/lms/children/{studentId}/consents (lms/record-child-consents). */
export async function serveRecordChildConsents(host: Core.Strapi, ctx: AcademicContext) {
  const { input, caller, child } = await admitParent(host, ctx, "lms/record-child-consents", PUT);
  if (!child) return familyFail(404);
  const changes = (input.body as { data: Partial<Record<LmsConsentKind, { status: ConsentStatus; expectedUpdatedAt: string | null }>> }).data;
  // The approved request names at least one kind (the shared validator does not check minProperties).
  if (!LMS_CONSENT_KINDS.some(kind => changes[kind])) return familyFail(400);
  const at = new Date();
  await host.db.transaction(async () => {
    const current = await currentConsents(host, child);
    for (const kind of LMS_CONSENT_KINDS) {
      const change = changes[kind];
      if (!change) continue;
      const expected = change.expectedUpdatedAt === null ? null : iso(change.expectedUpdatedAt);
      if (expected !== (current.has(kind) ? iso(current.get(kind)!.updatedAt) : null)) familyFail(409, "CONSENT_CHANGED");
    }
    for (const kind of LMS_CONSENT_KINDS) {
      const change = changes[kind];
      if (change) await recordConsent(host, { student: child, kind, status: change.status, via: "PARENT", actorDocumentId: caller, actorRole: "Parent" }, at);
    }
  });
  return consentsBody(host, child);
}
