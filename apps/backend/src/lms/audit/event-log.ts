import { AsyncLocalStorage } from "node:async_hooks";
import type { Core, UID } from "@strapi/strapi";
import { LmsDomainError } from "../model/rules";

export const LMS_EVENT_LOG_UID = "api::lms-event-log.lms-event-log";
const USER = "api::idambox-user.idambox-user";

/** One audit event as a server-side caller states it. The user and actor are resolved from stored IdamBox Users. */
export type LmsEventInput = {
  eventType: string;
  occurredAt: string | Date;
  /** The IdamBox User the event is about. */
  userDocumentId: string;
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
};

export type LmsEventRow = { id: number; documentId: string; dedupeKey: string; [attribute: string]: unknown };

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
  return {
    eventType: boundedText(event.eventType, "eventType", 120),
    sourceType: boundedText(event.sourceType, "sourceType", 120),
    dedupeKey: boundedText(event.dedupeKey, "dedupeKey", 255),
    occurredAt: occurredAt.toISOString(),
    userDocumentId: boundedText(event.userDocumentId, "userDocumentId", 255),
    actorDocumentId: optionalText(event.actorDocumentId, "actorDocumentId"),
    actorRole: optionalText(event.actorRole, "actorRole"),
    sourceId: event.sourceId ?? null,
    sourceDocumentId: optionalText(event.sourceDocumentId, "sourceDocumentId"),
    payload,
    schemaVersion,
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
export async function appendLmsEvent(strapi: Core.Strapi, event: LmsEventInput): Promise<LmsEventRow> {
  const valid = validateLmsEvent(event);
  const prior = await existing(strapi, valid.dedupeKey);
  if (prior) return prior;
  const users = strapi.db.query(USER as UID.ContentType);
  const user = await users.findOne({ where: { documentId: valid.userDocumentId } }) as { id: number; documentId: string } | null;
  if (!user) throw new LmsDomainError("LMS_REQUIRED_RELATION", "The event user does not exist.");
  if (valid.actorDocumentId && !await users.findOne({ where: { documentId: valid.actorDocumentId } })) {
    throw new LmsDomainError("LMS_REQUIRED_RELATION", "The event actor does not exist.");
  }
  const data = {
    eventType: valid.eventType, occurredAt: valid.occurredAt, userId: user.id, userDocumentId: user.documentId,
    actor: valid.actorDocumentId, actorRole: valid.actorRole, sourceType: valid.sourceType, sourceId: valid.sourceId,
    sourceDocumentId: valid.sourceDocumentId, dedupeKey: valid.dedupeKey, payload: valid.payload, schemaVersion: valid.schemaVersion,
  };
  try {
    const created = await appendContext.run(APPENDING, () => strapi.documents(LMS_EVENT_LOG_UID as UID.ContentType).create({ data } as never));
    return await existing(strapi, valid.dedupeKey) ?? created as unknown as LmsEventRow;
  } catch (error) {
    const winner = await existing(strapi, valid.dedupeKey);
    if (winner) return winner;
    throw error;
  }
}
