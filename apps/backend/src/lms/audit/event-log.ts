import { AsyncLocalStorage } from "node:async_hooks";
import type { Core, UID } from "@strapi/strapi";
import { LmsDomainError } from "../model/rules";
import { ADMIN_TARGETS, consumeAdminEvent, requireAdminActor, withAdminEvent, type AdminActor } from "./admin-context";
import { replayMetadataForAppend, consumeReplayMetadata } from "./replay";

export const LMS_EVENT_LOG_UID = "api::lms-event-log.lms-event-log";
const USER = "api::idambox-user.idambox-user";

/** One audit event as a server-side caller states it. The user and actor are resolved from stored IdamBox Users. */
export type LmsEventInput = {
  eventType: string;
  occurredAt: string | Date;
  /** The IdamBox User the event is about. */
  userDocumentId: string | null;
  /** Who acted; absent for the system. */
  actorDocumentId?: string | null;
  /** An audit snapshot of the actor's role, never authority. */
  actorRole?: string | null;
  sourceType: string;
  sourceId?: number | null;
  sourceDocumentId?: string | null;
  dedupeKey: string;
  payload: Record<string, unknown>;
  schemaVersion?: number;
  targetType?: string | null;
  targetDocumentId?: string | null;
  reason?: string | null;
  correlationId?: string | null;
};

export type LmsEventRow = { id: number; documentId: string; dedupeKey: string; [attribute: string]: unknown };

export const ADMIN_EVENT_TYPES = ["ENROLMENT_APPROVED", "ENROLMENT_REJECTED", "ENROLMENT_PLACED", "ENROLMENT_TRIAL_BOOKED", "ENROLMENT_TRIAL_COMPLETED",
  "ENROLMENT_WITHDRAWN", "ENROLMENT_REENROLMENT_CREATED", "ENROLMENT_TRANSFERRED", "ENROLMENT_TRANSFER_RECEIVED", "FAMILY_CONTACT_RECORDED", "FAMILY_CONTACT_CANCELLED",
  "PASSWORD_SETUP_REQUESTED", "LEARNER_PROFILE_UPDATED", "GUARDIAN_LINKED", "GUARDIAN_UNLINKED", "CONSENT_RECORDED", "TUTOR_ROLE_GRANTED", "TUTOR_ROLE_REVOKED",
  "CLASS_CREATED", "CLASS_UPDATED", "CLASS_TUTORS_CHANGED", "SESSIONS_GENERATED", "SESSION_CANCELLED", "SESSION_MOVED", "SESSION_MAKE_UP", "ATTENDANCE_CORRECTED",
  "PLACEMENT_ASSIGNED", "PLACEMENT_LINK_REQUESTED", "PLACEMENT_LINK_SENT", "PLACEMENT_LINK_FAILED", "PLACEMENT_REVOKED", "PLACEMENT_COMPLETED",
  "IMPORT_PREVIEWED", "IMPORT_COMMITTED", "DATA_EXPORTED", "LEARNER_RECORD_OPENED"] as const;
export const ADMIN_CHANGE_FIELDS = ["enrolmentStatus", "lifecycleStatus", "classId", "academicPeriodId", "subjectLevelId", "trialSessionId", "placementAssignmentId",
  "campusId", "personId", "guardianId", "learnerId", "roleId", "tutorIds", "studentIds", "status", "startsAt", "endsAt", "consentKind", "consentStatus",
  "daySchoolLevel", "gender", "points", "className", "reason", "decisionEventId", "channel", "contactedAt", "contactOutcome"] as const;
const SAFE_PAYLOAD = new Set(["targetLabel", "before", "after", "createdCount", "rowCount", "previewDigest", "format", "deliveryOutcome", "contactOutcome", "resource", "operation"]);
const scalar = (value: unknown) => value === null || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)) || (typeof value === "string" && value.length <= 500);

/** No object spreading from domain rows: only explicitly named scalar summaries cross this boundary. */
export function safeAdminPayload(payload: Record<string, unknown>): Record<string, unknown> {
  if (!plainObject(payload) || Object.keys(payload).some(key => !SAFE_PAYLOAD.has(key))) invalid("Unknown administrative payload field.");
  boundedText(payload.targetLabel, "targetLabel", 200);
  for (const [key, value] of Object.entries(payload)) {
    if (key === "before" || key === "after") {
      if (!plainObject(value) || Object.entries(value).some(([field, entry]) => !(ADMIN_CHANGE_FIELDS as readonly string[]).includes(field) || !scalar(entry))) invalid("Only allowlisted scalar changes may be recorded.");
    } else if (!scalar(value)) invalid("Only scalar administrative summaries may be recorded.");
    if (["createdCount", "rowCount"].includes(key) && (!Number.isInteger(value) || (value as number) < 0)) invalid("Counts must be non-negative integers.");
    if (key === "previewDigest" && (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value))) invalid("Invalid preview digest.");
    if (key === "format" && !["csv", "xlsx"].includes(String(value))) invalid("Invalid export format.");
    if (["deliveryOutcome", "contactOutcome"].includes(key) && !["pending", "sent", "failed", "unknown", "not-configured", "recorded", "cancelled"].includes(String(value))) invalid("Invalid delivery outcome.");
  }
  return JSON.parse(JSON.stringify(payload)) as Record<string, unknown>;
}

export type AdminEventInput = { eventType: typeof ADMIN_EVENT_TYPES[number]; targetType: string; targetDocumentId: string;
  userDocumentId: string | null; requestId: string; dedupeKey: string; reason?: string; payload?: Record<string, unknown> };

/** Called by admitted services inside their domain transaction; append errors must escape to roll back. */
export async function appendAdminEvent(host: Core.Strapi, actor: AdminActor, input: AdminEventInput): Promise<LmsEventRow> {
  await requireAdminActor(host, actor);
  if (!host.db.inTransaction()) invalid("Administrative events require the domain transaction.");
  const uid = ADMIN_TARGETS[input.targetType];
  const target = uid && await host.db.query(uid as UID.ContentType).findOne({ where: { documentId: input.targetDocumentId } });
  if (!target) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The administrative event target does not exist.");
  const label = actor.operation === "POST:/api/v1/lms/admin/imports/{previewId}/commit"
    ? `${input.targetType} ${target.documentId}` : input.targetType === "enrolment" ? [target.firstName, target.lastName].filter(Boolean).join(" ")
    : target.className ?? target.displayName ?? target.name ?? `${input.targetType} ${target.documentId}`;
  const event: LmsEventInput = { eventType: input.eventType, occurredAt: new Date(), schemaVersion: 2,
    userDocumentId: input.userDocumentId, actorDocumentId: actor.documentId, actorRole: "LMS Administrator",
    sourceType: input.targetType, sourceId: target.id, sourceDocumentId: target.documentId,
    targetType: input.targetType, targetDocumentId: target.documentId, correlationId: input.requestId,
    dedupeKey: input.dedupeKey, reason: input.reason, payload: safeAdminPayload({ ...input.payload, targetLabel: String(label).slice(0, 200) }) };
  const metadata = await replayMetadataForAppend(host, input);
  return withAdminEvent(host, actor, { type: input.targetType, documentId: input.targetDocumentId }, event, () => appendLmsEvent(host, event, metadata));
}

// Module-private marker: only appendLmsEvent enters it, so no caller can claim the trusted append context.
const appendContext = new AsyncLocalStorage<symbol>();
const APPENDING = Symbol("lms-event-append");

/** True only inside appendLmsEvent's own create (the event-log guard reads this; callers cannot set it). */
export function insideLmsEventAppend(): boolean {
  return appendContext.getStore() === APPENDING;
}

function invalid(message: string): never {
  throw new LmsDomainError("LMS_FIELD_INVALID", message);
}

function boundedText(value: unknown, label: string, max: number): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > max) invalid(`${label} must be 1 to ${max} characters.`);
  return value;
}

function plainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Validate the record's event shape and return the normalised scalar fields. */
export function validateLmsEvent(event: LmsEventInput) {
  if (!plainObject(event)) invalid("An event must be an object.");
  const occurredAt = event.occurredAt instanceof Date ? event.occurredAt : typeof event.occurredAt === "string" ? new Date(event.occurredAt) : null;
  if (!occurredAt || Number.isNaN(occurredAt.getTime())) invalid("occurredAt must be a valid instant.");
  const schemaVersion = event.schemaVersion ?? 1;
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1) invalid("schemaVersion must be a positive integer.");
  if (!plainObject(event.payload)) invalid("payload must be a JSON object.");
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(JSON.stringify(event.payload)) as Record<string, unknown>;
  } catch {
    return invalid("payload must be JSON.");
  }
  if (event.sourceId !== undefined && event.sourceId !== null && (!Number.isInteger(event.sourceId) || event.sourceId < 1)) invalid("sourceId must be a positive integer.");
  const optionalText = (value: unknown, label: string) => (value === undefined || value === null ? null : boundedText(value, label, 255));
  if (event.userDocumentId == null && (schemaVersion !== 2 || event.actorRole !== "LMS Administrator" || !event.actorDocumentId
    || !["enrolment", "class", "session", "import-preview", "export"].includes(event.targetType ?? "") || !event.targetDocumentId)) {
    invalid("Subjectless events require a trusted centre actor and target.");
  }
  if (schemaVersion === 2) {
    if (event.actorRole !== "LMS Administrator" || !event.actorDocumentId || !event.targetType || !event.targetDocumentId) invalid("Administrative events require actor and target.");
    boundedText(payload.targetLabel, "targetLabel", 200);
    if (!(ADMIN_EVENT_TYPES as readonly string[]).includes(event.eventType)) invalid("Unknown administrative event type.");
    payload = safeAdminPayload(payload);
  }
  if (event.correlationId != null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event.correlationId)) invalid("correlationId must be a UUID.");
  return {
    eventType: boundedText(event.eventType, "eventType", 120),
    sourceType: boundedText(event.sourceType, "sourceType", 120),
    dedupeKey: boundedText(event.dedupeKey, "dedupeKey", 255),
    occurredAt: occurredAt.toISOString(),
    userDocumentId: event.userDocumentId == null ? null : boundedText(event.userDocumentId, "userDocumentId", 255),
    actorDocumentId: optionalText(event.actorDocumentId, "actorDocumentId"),
    actorRole: optionalText(event.actorRole, "actorRole"),
    sourceId: event.sourceId ?? null,
    sourceDocumentId: optionalText(event.sourceDocumentId, "sourceDocumentId"),
    payload,
    schemaVersion,
    targetType: event.targetType == null ? null : boundedText(event.targetType, "targetType", 120),
    targetDocumentId: event.targetDocumentId == null ? null : boundedText(event.targetDocumentId, "targetDocumentId", 24),
    reason: event.reason == null ? null : boundedText(event.reason, "reason", 500),
    correlationId: event.correlationId ?? null,
  };
}

async function existing(strapi: Core.Strapi, dedupeKey: string): Promise<LmsEventRow | null> {
  return strapi.db.query(LMS_EVENT_LOG_UID as UID.ContentType).findOne({ where: { dedupeKey } }) as Promise<LmsEventRow | null>;
}

/**
 * The only write path of the append-only LMS event log (record). Validates the event, derives `userId` and the
 * actor from stored IdamBox Users, and creates the row through the Document Service inside a trusted context. A
 * repeated dedupeKey returns the stored row; a concurrent append that loses the unique key re-reads the winner.
 */
export async function appendLmsEvent(strapi: Core.Strapi, event: LmsEventInput, replay?: Awaited<ReturnType<typeof replayMetadataForAppend>>): Promise<LmsEventRow> {
  const valid = validateLmsEvent(event);
  if (replay) {
    if (valid.schemaVersion !== 2) invalid("Replay metadata requires an administrative event.");
    consumeReplayMetadata(strapi, valid.dedupeKey, replay);
  }
  if (valid.schemaVersion === 2) await consumeAdminEvent(strapi, event, valid.targetType, valid.targetDocumentId, valid.actorDocumentId);
  const prior = await existing(strapi, valid.dedupeKey);
  if (prior) return prior;
  const users = strapi.db.query(USER as UID.ContentType);
  const user = valid.userDocumentId == null ? null : await users.findOne({ where: { documentId: valid.userDocumentId } }) as { id: number; documentId: string } | null;
  if (valid.userDocumentId != null && !user) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The event user does not exist.");
  const actor = valid.actorDocumentId ? await users.findOne({ where: { documentId: valid.actorDocumentId } }) : null;
  if (valid.actorDocumentId && (!actor || (valid.schemaVersion === 2 && actor.accountStatus !== "active"))) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "The event actor does not exist.");
  }
  if (valid.schemaVersion === 2) {
    const type = ADMIN_TARGETS[valid.targetType ?? ""];
    if (!type || !await strapi.db.query(type as UID.ContentType).findOne({ where: { documentId: valid.targetDocumentId } })) {
      throw new LmsDomainError("LMS_REQUIRED_RELATION", "The administrative event target does not exist.");
    }
  }
  const data = {
    eventType: valid.eventType, occurredAt: valid.occurredAt, userId: user?.id ?? null, userDocumentId: user?.documentId ?? null,
    actor: valid.actorDocumentId, actorRole: valid.actorRole, sourceType: valid.sourceType, sourceId: valid.sourceId,
    sourceDocumentId: valid.sourceDocumentId, dedupeKey: valid.dedupeKey, payload: replay ? { ...valid.payload, _request: replay } : valid.payload, schemaVersion: valid.schemaVersion,
    targetType: valid.targetType, targetDocumentId: valid.targetDocumentId, reason: valid.reason, correlationId: valid.correlationId,
  };
  try {
    const created = await appendContext.run(APPENDING, () => strapi.documents(LMS_EVENT_LOG_UID as UID.ContentType).create({ data } as never));
    return await existing(strapi, valid.dedupeKey) ?? created as unknown as LmsEventRow;
  } catch (error) {
    // PostgreSQL unique failures abort the transaction: never attempt recovery reads inside it.
    if (strapi.db.inTransaction()) throw error;
    const winner = await existing(strapi, valid.dedupeKey);
    if (winner) return winner;
    throw error;
  }
}
