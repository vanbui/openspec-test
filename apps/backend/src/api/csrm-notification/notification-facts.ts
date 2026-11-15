import type { NotificationKind } from "./notification-kinds";

/*
 * Phase 19.1 (D-09; docs/contract-gaps/phase-19.1-notifications.md "Facts Envelope"): the versioned envelope a
 * notification stores in `facts`. It holds identifiers and numbers only: no title, no name, no Requestor text and no
 * copy of access, so nothing is copied out of a record's own access rules (T-19.1-03). Titles and names are joined at
 * read time.
 *
 * The builder throws on a missing or malformed value, so a write can never store a bad envelope. The parser is closed
 * per kind and returns null on any deviation, so a notification whose envelope cannot be read fails safe: it is worded
 * at the record level and sent to the record's page without an anchor.
 */

export const NOTIFICATION_FACTS_SCHEMA_VERSION = 1 as const;

/** The bounds of every id the envelope holds. */
export const NOTIFICATION_FACTS_ID_MAX_LENGTH = 255;

/** Every kind: who acted. */
export type ActorNotificationFacts = {
  schemaVersion: typeof NOTIFICATION_FACTS_SCHEMA_VERSION;
  actorDocumentId: string;
};

/** `note-added`: who acted, and the note the destination opens at (D-17) and the note read state passes (D-22). */
export type NoteNotificationFacts = ActorNotificationFacts & {
  noteDocumentId: string;
  noteSequence: number;
};

/**
 * Phase 17 (D-57): the response kinds: who acted (the analyst who opened the round, or the responder) and the round's
 * number, a positive safe integer. The round is a sub-record, so it travels as its number, never as a copy of it.
 */
export type RoundNotificationFacts = ActorNotificationFacts & {
  roundNumber: number;
};

/*
 * Phase 17.1 (D-54; docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md "Notifications"): the acceptance
 * kinds' envelopes, the round's number with the counts, the decision id or the all-decided flag each sentence reads.
 * Counts are whole numbers (a risk, voided or act count at least 1; a new count at least 0).
 */
export type AcceptanceRequestedNotificationFacts = RoundNotificationFacts & { riskCount: number };
export type DecisionVoidedNotificationFacts = RoundNotificationFacts & { voidedCount: number; newCount: number };
export type ExecutiveApprovalNotificationFacts = RoundNotificationFacts & { decisionId: string };
export type DecisionRecordedNotificationFacts = RoundNotificationFacts & { actCount: number; allDecided: boolean };

type NotificationFactsByKind = {
  "request-assigned": ActorNotificationFacts;
  "questionnaire-released": ActorNotificationFacts;
  "questionnaire-submitted": ActorNotificationFacts;
  "assessment-released": ActorNotificationFacts;
  "note-added": NoteNotificationFacts;
  "response-requested": RoundNotificationFacts;
  "response-submitted": RoundNotificationFacts;
  "acceptance-requested": AcceptanceRequestedNotificationFacts;
  "decision-voided": DecisionVoidedNotificationFacts;
  "executive-approval-requested": ExecutiveApprovalNotificationFacts;
  "decision-recorded": DecisionRecordedNotificationFacts;
  "acceptance-round-recalled": RoundNotificationFacts;
  "peer-approval-requested": ActorNotificationFacts;
  "peer-approval-given": ActorNotificationFacts;
};

/** The envelope of `K`, or of any kind. */
export type NotificationFacts<K extends NotificationKind = NotificationKind> = NotificationFactsByKind[K];

/**
 * The values a writer passes; each is checked before it is stored. `note` is given for `note-added` only,
 * `roundNumber` for the round kinds only, and each Phase 17.1 value for the acceptance kind whose envelope holds it.
 */
export type NotificationFactsInput = {
  actorDocumentId: unknown;
  note?: { documentId: unknown; sequence: unknown };
  roundNumber?: unknown;
  riskCount?: unknown;
  voidedCount?: unknown;
  newCount?: unknown;
  decisionId?: unknown;
  actCount?: unknown;
  allDecided?: unknown;
};

export class NotificationFactsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotificationFactsError";
  }
}

type FactsShape = "actor" | "actor-note" | "actor-round" | "acceptance-requested" | "decision-voided" | "executive-approval" | "decision-recorded";

/* Each kind's envelope shape; `satisfies` keeps the table total, and a Map keeps a prototype key out (T-19.1-04). */
const FACTS_SHAPE_BY_KIND = {
  "request-assigned": "actor",
  "questionnaire-released": "actor",
  "questionnaire-submitted": "actor",
  "assessment-released": "actor",
  "note-added": "actor-note",
  "response-requested": "actor-round",
  "response-submitted": "actor-round",
  "acceptance-requested": "acceptance-requested",
  "decision-voided": "decision-voided",
  "executive-approval-requested": "executive-approval",
  "decision-recorded": "decision-recorded",
  "acceptance-round-recalled": "actor-round",
  "peer-approval-requested": "actor",
  "peer-approval-given": "actor",
} as const satisfies Record<NotificationKind, FactsShape>;

const FACTS_SHAPES: ReadonlyMap<string, FactsShape> = new Map(Object.entries(FACTS_SHAPE_BY_KIND));

const SHAPE_KEYS: Readonly<Record<FactsShape, readonly string[]>> = Object.freeze({
  actor: Object.freeze(["schemaVersion", "actorDocumentId"]),
  "actor-note": Object.freeze(["schemaVersion", "actorDocumentId", "noteDocumentId", "noteSequence"]),
  "actor-round": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber"]),
  "acceptance-requested": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "riskCount"]),
  "decision-voided": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "voidedCount", "newCount"]),
  "executive-approval": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "decisionId"]),
  "decision-recorded": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "actCount", "allDecided"]),
});

/*
 * Phase 17.1: each acceptance value with its check, by envelope shape, after the round. Every key of the input that is
 * not its shape's is refused by the builder, so a writer never stores a value the kind does not read.
 */
type ExtraValue = { key: Exclude<keyof NotificationFactsInput, "actorDocumentId" | "note" | "roundNumber">; check: (value: unknown) => boolean };
const EXTRA_VALUES: Readonly<Record<FactsShape, readonly ExtraValue[]>> = Object.freeze({
  actor: [],
  "actor-note": [],
  "actor-round": [],
  "acceptance-requested": [{ key: "riskCount", check: (value: unknown) => isPositiveWholeNumber(value) }],
  "decision-voided": [
    { key: "voidedCount", check: (value: unknown) => isPositiveWholeNumber(value) },
    { key: "newCount", check: (value: unknown) => isWholeNumber(value) },
  ],
  "executive-approval": [{ key: "decisionId", check: (value: unknown) => isFactsId(value) }],
  "decision-recorded": [
    { key: "actCount", check: (value: unknown) => isPositiveWholeNumber(value) },
    { key: "allDecided", check: (value: unknown) => typeof value === "boolean" },
  ],
});
const EXTRA_KEYS: readonly ExtraValue["key"][] = ["riskCount", "voidedCount", "newCount", "decisionId", "actCount", "allDecided"];

/** The shapes that carry a round number: the response kinds' and every acceptance kind's. */
const ROUND_SHAPES: ReadonlySet<FactsShape> = new Set<FactsShape>(["actor-round", "acceptance-requested", "decision-voided", "executive-approval", "decision-recorded"]);

function isFactsId(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= NOTIFICATION_FACTS_ID_MAX_LENGTH;
}

/** A note sequence or a round number: a positive safe integer. */
function isPositiveWholeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** A count that may be zero: a non-negative safe integer. */
function isWholeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

/** The envelope a notification of `kind` stores; throws NotificationFactsError on any missing or malformed value. */
export function buildNotificationFacts<K extends NotificationKind>(kind: K, input: NotificationFactsInput): NotificationFacts<K> {
  const shape = FACTS_SHAPES.get(kind);
  if (shape === undefined) throw new NotificationFactsError("CSRM notification kind is unknown.");
  if (!isFactsId(input.actorDocumentId)) throw new NotificationFactsError("CSRM notification actor is invalid.");
  const actor: ActorNotificationFacts = { schemaVersion: NOTIFICATION_FACTS_SCHEMA_VERSION, actorDocumentId: input.actorDocumentId };
  if (shape !== "actor-note" && input.note !== undefined) throw new NotificationFactsError("CSRM notification kind carries no note.");
  if (!ROUND_SHAPES.has(shape) && input.roundNumber !== undefined) throw new NotificationFactsError("CSRM notification kind carries no round.");
  const extras = EXTRA_VALUES[shape];
  for (const key of EXTRA_KEYS) {
    if (input[key] !== undefined && !extras.some((extra) => extra.key === key)) throw new NotificationFactsError("CSRM notification kind carries no such value.");
  }
  if (shape === "actor") return actor as NotificationFacts<K>;
  if (ROUND_SHAPES.has(shape)) {
    if (!isPositiveWholeNumber(input.roundNumber)) throw new NotificationFactsError("CSRM notification round is invalid.");
    const facts: Record<string, unknown> = { ...actor, roundNumber: input.roundNumber };
    for (const extra of extras) {
      if (!extra.check(input[extra.key])) throw new NotificationFactsError(`CSRM notification ${extra.key} is invalid.`);
      facts[extra.key] = input[extra.key];
    }
    return facts as NotificationFacts<K>;
  }
  const note = input.note;
  if (note === undefined || !isFactsId(note.documentId) || !isPositiveWholeNumber(note.sequence)) {
    throw new NotificationFactsError("CSRM notification note is invalid.");
  }
  const facts: NoteNotificationFacts = { ...actor, noteDocumentId: note.documentId, noteSequence: note.sequence };
  return facts as NotificationFacts<K>;
}

/**
 * The envelope a stored `value` holds for `kind`, or null when the kind is unknown, the value is not an object, the
 * version differs, a key is unknown or missing, an id is not a string of 1 to 255 characters, the note sequence or
 * the round number is not a positive safe integer, or an acceptance count or flag is not of its type and bound.
 */
export function parseNotificationFacts<K extends NotificationKind>(kind: K, value: unknown): NotificationFacts<K> | null {
  const shape = FACTS_SHAPES.get(kind);
  if (shape === undefined || !isPlainRecord(value)) return null;
  const keys = Object.keys(value);
  const expected = SHAPE_KEYS[shape];
  if (keys.length !== expected.length || !expected.every((key) => Object.prototype.hasOwnProperty.call(value, key))) return null;
  if (value.schemaVersion !== NOTIFICATION_FACTS_SCHEMA_VERSION || !isFactsId(value.actorDocumentId)) return null;
  const actor: ActorNotificationFacts = { schemaVersion: NOTIFICATION_FACTS_SCHEMA_VERSION, actorDocumentId: value.actorDocumentId };
  if (shape === "actor") return actor as NotificationFacts<K>;
  if (ROUND_SHAPES.has(shape)) {
    if (!isPositiveWholeNumber(value.roundNumber)) return null;
    const facts: Record<string, unknown> = { ...actor, roundNumber: value.roundNumber };
    for (const extra of EXTRA_VALUES[shape]) {
      if (!extra.check(value[extra.key])) return null;
      facts[extra.key] = value[extra.key];
    }
    return facts as NotificationFacts<K>;
  }
  if (!isFactsId(value.noteDocumentId) || !isPositiveWholeNumber(value.noteSequence)) return null;
  const facts: NoteNotificationFacts = { ...actor, noteDocumentId: value.noteDocumentId, noteSequence: value.noteSequence };
  return facts as NotificationFacts<K>;
}
