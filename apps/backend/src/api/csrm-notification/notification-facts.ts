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

/*
 * Phase 17.2 (D-17, D-18; docs/contract-gaps/phase-17.2-contest-points.md "Notifications"): the contest kinds'
 * envelopes. A point travels as its number on the assessment and an entry as its sequence on the point, each a
 * positive safe integer; an answer's outcome is the closed pair `changed` or `kept`. The point's target, its reason and
 * every reply's text stay on the point: the sentence reads the target from the point at read time.
 */
export type ContestAnswerOutcome = "changed" | "kept";
export type ContestPointRaisedNotificationFacts = RoundNotificationFacts & { pointNumber: number };
export type ContestPointAnsweredNotificationFacts = ActorNotificationFacts & { pointNumber: number; entrySequence: number; answerOutcome: ContestAnswerOutcome };
export type ContestPointRepliedNotificationFacts = ActorNotificationFacts & { pointNumber: number; entrySequence: number };

/*
 * Phase 20 (D-25; the Phase 19.1 record's Phase 20 amendment): the system kinds' envelopes carry a null actor, because no
 * person acted; their values are calendar dates, counts and closed words. The two act kinds carry the acting person.
 */
export type SystemNotificationFacts = { schemaVersion: typeof NOTIFICATION_FACTS_SCHEMA_VERSION; actorDocumentId: null };
export type TreatmentDueNotificationFacts = SystemNotificationFacts & { dueDate: string };
export type TreatmentEscalatedNotificationFacts = TreatmentDueNotificationFacts & { treatmentOwnerDocumentId: string | null };
export type DecisionWaitingNotificationFacts = SystemNotificationFacts & { roundNumber: number; daysWaiting: number };
export type DecisionReviewDueNotificationFacts = SystemNotificationFacts & { reviewDate: string; stage: "lead" | "due" | "overdue"; subjectKind: "acceptance" | "exception" };
export type AssessmentReviewDueNotificationFacts = SystemNotificationFacts & { reviewDate: string };
export type DecisionNotConfirmedNotificationFacts = ActorNotificationFacts & { reviewerPart: "risk-owner" | "executive-approver" };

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
  "contest-point-raised": ContestPointRaisedNotificationFacts;
  "contest-point-answered": ContestPointAnsweredNotificationFacts;
  "contest-point-replied": ContestPointRepliedNotificationFacts;
  /* The send back's round, by number: who sent it back is the envelope's actor. */
  "assessment-returned": RoundNotificationFacts;
  "treatment-due-soon": TreatmentDueNotificationFacts;
  "treatment-overdue": TreatmentDueNotificationFacts;
  "treatment-overdue-escalated": TreatmentEscalatedNotificationFacts;
  "decision-waiting": DecisionWaitingNotificationFacts;
  "decision-review-due": DecisionReviewDueNotificationFacts;
  "assessment-review-due": AssessmentReviewDueNotificationFacts;
  "treatment-assigned": ActorNotificationFacts;
  "decision-review-not-confirmed": DecisionNotConfirmedNotificationFacts;
};

/** The envelope of `K`, or of any kind. */
export type NotificationFacts<K extends NotificationKind = NotificationKind> = NotificationFactsByKind[K];

/**
 * The values a writer passes; each is checked before it is stored. `note` is given for `note-added` only,
 * `roundNumber` for the round kinds only, and each Phase 17.1 and 17.2 value for the kind whose envelope holds it. Any
 * other key is refused, so a name, a title or a contest text can never be passed into an envelope (T-17.2-29).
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
  pointNumber?: unknown;
  entrySequence?: unknown;
  answerOutcome?: unknown;
  /* Phase 20 (D-25): the system and act kinds' values. */
  dueDate?: unknown;
  treatmentOwnerDocumentId?: unknown;
  daysWaiting?: unknown;
  reviewDate?: unknown;
  stage?: unknown;
  subjectKind?: unknown;
  reviewerPart?: unknown;
};

/* Every key a writer may pass; anything else is refused before any value is read. */
const INPUT_KEYS: ReadonlySet<string> = new Set<keyof NotificationFactsInput>([
  "actorDocumentId", "note", "roundNumber", "riskCount", "voidedCount", "newCount", "decisionId", "actCount", "allDecided",
  "pointNumber", "entrySequence", "answerOutcome",
  "dueDate", "treatmentOwnerDocumentId", "daysWaiting", "reviewDate", "stage", "subjectKind", "reviewerPart",
]);

export class NotificationFactsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotificationFactsError";
  }
}

type FactsShape =
  | "actor" | "actor-note" | "actor-round" | "acceptance-requested" | "decision-voided" | "executive-approval" | "decision-recorded"
  | "contest-raised" | "contest-answered" | "contest-replied"
  | "system-due" | "system-escalated" | "system-decision-waiting" | "system-review-due" | "system-assessment-review" | "not-confirmed";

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
  "contest-point-raised": "contest-raised",
  "contest-point-answered": "contest-answered",
  "contest-point-replied": "contest-replied",
  "assessment-returned": "actor-round",
  "treatment-due-soon": "system-due",
  "treatment-overdue": "system-due",
  "treatment-overdue-escalated": "system-escalated",
  "decision-waiting": "system-decision-waiting",
  "decision-review-due": "system-review-due",
  "assessment-review-due": "system-assessment-review",
  "treatment-assigned": "actor",
  "decision-review-not-confirmed": "not-confirmed",
} as const satisfies Record<NotificationKind, FactsShape>;

/* Phase 20 (D-25): the shapes whose envelope's actor is null, because the system acted. */
const SYSTEM_SHAPES: ReadonlySet<FactsShape> = new Set<FactsShape>([
  "system-due", "system-escalated", "system-decision-waiting", "system-review-due", "system-assessment-review",
]);

const FACTS_SHAPES: ReadonlyMap<string, FactsShape> = new Map(Object.entries(FACTS_SHAPE_BY_KIND));

const SHAPE_KEYS: Readonly<Record<FactsShape, readonly string[]>> = Object.freeze({
  actor: Object.freeze(["schemaVersion", "actorDocumentId"]),
  "actor-note": Object.freeze(["schemaVersion", "actorDocumentId", "noteDocumentId", "noteSequence"]),
  "actor-round": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber"]),
  "acceptance-requested": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "riskCount"]),
  "decision-voided": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "voidedCount", "newCount"]),
  "executive-approval": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "decisionId"]),
  "decision-recorded": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "actCount", "allDecided"]),
  "contest-raised": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "pointNumber"]),
  "contest-answered": Object.freeze(["schemaVersion", "actorDocumentId", "pointNumber", "entrySequence", "answerOutcome"]),
  "contest-replied": Object.freeze(["schemaVersion", "actorDocumentId", "pointNumber", "entrySequence"]),
  "system-due": Object.freeze(["schemaVersion", "actorDocumentId", "dueDate"]),
  "system-escalated": Object.freeze(["schemaVersion", "actorDocumentId", "dueDate", "treatmentOwnerDocumentId"]),
  "system-decision-waiting": Object.freeze(["schemaVersion", "actorDocumentId", "roundNumber", "daysWaiting"]),
  "system-review-due": Object.freeze(["schemaVersion", "actorDocumentId", "reviewDate", "stage", "subjectKind"]),
  "system-assessment-review": Object.freeze(["schemaVersion", "actorDocumentId", "reviewDate"]),
  "not-confirmed": Object.freeze(["schemaVersion", "actorDocumentId", "reviewerPart"]),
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
  /* Phase 17.2: the point's number, the entry's sequence and the answer's closed outcome. */
  "contest-raised": [{ key: "pointNumber", check: (value: unknown) => isPositiveWholeNumber(value) }],
  "contest-answered": [
    { key: "pointNumber", check: (value: unknown) => isPositiveWholeNumber(value) },
    { key: "entrySequence", check: (value: unknown) => isPositiveWholeNumber(value) },
    { key: "answerOutcome", check: (value: unknown) => value === "changed" || value === "kept" },
  ],
  "contest-replied": [
    { key: "pointNumber", check: (value: unknown) => isPositiveWholeNumber(value) },
    { key: "entrySequence", check: (value: unknown) => isPositiveWholeNumber(value) },
  ],
  /* Phase 20 (D-25): calendar dates, counts, a nullable person and closed words. */
  "system-due": [{ key: "dueDate", check: (value: unknown) => isCalendarDate(value) }],
  "system-escalated": [
    { key: "dueDate", check: (value: unknown) => isCalendarDate(value) },
    { key: "treatmentOwnerDocumentId", check: (value: unknown) => value === null || isFactsId(value) },
  ],
  "system-decision-waiting": [{ key: "daysWaiting", check: (value: unknown) => isPositiveWholeNumber(value) }],
  "system-review-due": [
    { key: "reviewDate", check: (value: unknown) => isCalendarDate(value) },
    { key: "stage", check: (value: unknown) => value === "lead" || value === "due" || value === "overdue" },
    { key: "subjectKind", check: (value: unknown) => value === "acceptance" || value === "exception" },
  ],
  "system-assessment-review": [{ key: "reviewDate", check: (value: unknown) => isCalendarDate(value) }],
  "not-confirmed": [{ key: "reviewerPart", check: (value: unknown) => value === "risk-owner" || value === "executive-approver" }],
});
const EXTRA_KEYS: readonly ExtraValue["key"][] = [
  "riskCount", "voidedCount", "newCount", "decisionId", "actCount", "allDecided", "pointNumber", "entrySequence", "answerOutcome",
  "dueDate", "treatmentOwnerDocumentId", "daysWaiting", "reviewDate", "stage", "subjectKind", "reviewerPart",
];

/** The shapes that carry a round number: the response kinds', every acceptance kind's and a contest point's raise. */
const ROUND_SHAPES: ReadonlySet<FactsShape> = new Set<FactsShape>([
  "actor-round", "acceptance-requested", "decision-voided", "executive-approval", "decision-recorded", "contest-raised",
  "system-decision-waiting",
]);

/** A `YYYY-MM-DD` calendar date that exists. */
function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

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
  if (!isPlainRecord(input) || Object.keys(input).some((key) => !INPUT_KEYS.has(key))) throw new NotificationFactsError("CSRM notification facts carry an unknown value.");
  // Phase 20 (D-25): a system kind's actor is null, and only a system kind's.
  if (SYSTEM_SHAPES.has(shape) ? input.actorDocumentId !== null : !isFactsId(input.actorDocumentId)) {
    throw new NotificationFactsError("CSRM notification actor is invalid.");
  }
  const actor = { schemaVersion: NOTIFICATION_FACTS_SCHEMA_VERSION, actorDocumentId: input.actorDocumentId } as ActorNotificationFacts;
  if (shape !== "actor-note" && input.note !== undefined) throw new NotificationFactsError("CSRM notification kind carries no note.");
  if (!ROUND_SHAPES.has(shape) && input.roundNumber !== undefined) throw new NotificationFactsError("CSRM notification kind carries no round.");
  const extras = EXTRA_VALUES[shape];
  for (const key of EXTRA_KEYS) {
    if (input[key] !== undefined && !extras.some((extra) => extra.key === key)) throw new NotificationFactsError("CSRM notification kind carries no such value.");
  }
  if (shape === "actor") return actor as NotificationFacts<K>;
  if (shape === "actor-note") {
    const note = input.note;
    if (note === undefined || !isFactsId(note.documentId) || !isPositiveWholeNumber(note.sequence)) {
      throw new NotificationFactsError("CSRM notification note is invalid.");
    }
    const facts: NoteNotificationFacts = { ...actor, noteDocumentId: note.documentId, noteSequence: note.sequence };
    return facts as NotificationFacts<K>;
  }
  const facts: Record<string, unknown> = { ...actor };
  if (ROUND_SHAPES.has(shape)) {
    if (!isPositiveWholeNumber(input.roundNumber)) throw new NotificationFactsError("CSRM notification round is invalid.");
    facts.roundNumber = input.roundNumber;
  }
  for (const extra of extras) {
    if (!extra.check(input[extra.key])) throw new NotificationFactsError(`CSRM notification ${extra.key} is invalid.`);
    facts[extra.key] = input[extra.key];
  }
  return facts as NotificationFacts<K>;
}

/**
 * The envelope a stored `value` holds for `kind`, or null when the kind is unknown, the value is not an object, the
 * version differs, a key is unknown or missing, an id is not a string of 1 to 255 characters, the note sequence or
 * the round number is not a positive safe integer, an acceptance count or flag is not of its type and bound, or a
 * contest point's number, entry sequence or answer outcome is not (Phase 17.2).
 */
export function parseNotificationFacts<K extends NotificationKind>(kind: K, value: unknown): NotificationFacts<K> | null {
  const shape = FACTS_SHAPES.get(kind);
  if (shape === undefined || !isPlainRecord(value)) return null;
  const keys = Object.keys(value);
  const expected = SHAPE_KEYS[shape];
  if (keys.length !== expected.length || !expected.every((key) => Object.prototype.hasOwnProperty.call(value, key))) return null;
  if (value.schemaVersion !== NOTIFICATION_FACTS_SCHEMA_VERSION) return null;
  if (SYSTEM_SHAPES.has(shape) ? value.actorDocumentId !== null : !isFactsId(value.actorDocumentId)) return null;
  const actor = { schemaVersion: NOTIFICATION_FACTS_SCHEMA_VERSION, actorDocumentId: value.actorDocumentId } as ActorNotificationFacts;
  if (shape === "actor") return actor as NotificationFacts<K>;
  if (shape === "actor-note") {
    if (!isFactsId(value.noteDocumentId) || !isPositiveWholeNumber(value.noteSequence)) return null;
    const facts: NoteNotificationFacts = { ...actor, noteDocumentId: value.noteDocumentId, noteSequence: value.noteSequence };
    return facts as NotificationFacts<K>;
  }
  const facts: Record<string, unknown> = { ...actor };
  if (ROUND_SHAPES.has(shape)) {
    if (!isPositiveWholeNumber(value.roundNumber)) return null;
    facts.roundNumber = value.roundNumber;
  }
  for (const extra of EXTRA_VALUES[shape]) {
    if (!extra.check(value[extra.key])) return null;
    facts[extra.key] = value[extra.key];
  }
  return facts as NotificationFacts<K>;
}
