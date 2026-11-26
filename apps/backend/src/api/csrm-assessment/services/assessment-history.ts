/*
 * Phase 17.2 (D-03, D-10, D-15, D-19; ASSESS-26 criterion 4; SC4; docs/contract-gaps/phase-17.2-contest-points.md
 * "Comparisons and History"): the assessment history, one read of the whole acceptance story round by round.
 *
 * - **Events** are structured facts of a closed kind vocabulary (HISTORY_EVENT_KINDS, history-windows.ts), each with who
 *   (a name the server resolves), their parts and when. The web words each kind (17.2-UI-SPEC §9); bodies come back
 *   whole, because the page prints whole.
 * - **Windows** are time windows over the rounds of both kinds, never round keys (research §4, Pitfall 4): every event
 *   is placed by placeHistoryEvent (the analyst's review log before the first round joins the first window, R3), an
 *   analyst's window is split at an early close by splitAnalystWindow (never a completed round's, BR-01), and the
 *   windows one read returns are chosen by selectHistoryWindows (`rounds=recent`, the default two, or `all`; at most
 *   HISTORY_EVENTS_PER_READ_MAX events, a window never split). Newest window first, events oldest first.
 * - **Readers.** A human Security Analyst reads through the analyst read; anyone else through Phase 17's record-read
 *   check as a participant (from the gate on, through the released record), and the missing record's 404 otherwise, so
 *   Maya and a former participant read 404. The policy refuses the service identity before this module is reached
 *   (SERVICE_IDENTITY_REFUSED_OPERATIONS).
 * - **Per reader** (projectHistoryEvent): participants never get the analyst-only kinds (HISTORY_ANALYST_ONLY_KINDS:
 *   17.1's review log and each rework period's changed risks, Phase 16's history), nor a decision or void on a risk
 *   withdrawn now nor a withdrawal's void (the acceptance read's one projector, projectAcceptanceView, decides that, 17.1
 *   D-39). A point on a withdrawn risk or a removed control implementation stays, with the label its snapshot holds and
 *   no withdrawal fact (D-10): no point event carries one, for any reader.
 * - **Decisions and voids** go through the acceptance read's projector, projectRiskDecision, and a void's comparison is
 *   the acceptance read's own (loadDecisionComparisons), so the history and the acceptance read never disagree.
 * - **Reads** (loadHistoryFacts): one query each for the rounds, the submitted responses, the decision rows, the points,
 *   their entries and, for analysts, the risk history's changed risks, plus one batched lookup of the review log's
 *   people; each is bounded by the assessment and joins its relations in SQL, so the count never grows with the
 *   assessment's size. Nothing here writes.
 */
import type { Knex } from "knex";

import { CONTEST_PARTS, type ContestPart } from "../../../csrm/contest-rules";
import { parseContestSnapshot } from "../../../csrm/contest-snapshot";
import {
  buildHistoryWindows,
  HISTORY_ANALYST_ONLY_KINDS,
  HISTORY_EVENT_KINDS,
  placeHistoryEvent,
  selectHistoryWindows,
  splitAnalystWindow,
  splitPartOf,
  type HistoryEventKind,
  type HistoryWindow,
} from "../../../csrm/history-windows";
import { parseReviewLog, type ReviewEditRiskKind, type ReviewLogAction } from "../../../csrm/acceptance/review-currency";
import type { SnapshotComparison } from "../../../csrm/snapshot-comparison";
import { isHumanSecurityAnalyst } from "../../../policies/csrm-authorization";
import { CSRM_ASSESSMENT_OPERATIONS } from "../operations";
import { projectAcceptanceView, projectRiskDecision, type RiskDecisionView } from "./acceptance-projection";
import { decisionRowFactsOf, loadDecisionComparisons } from "./acceptance-rounds";
import { findReadableAssessment } from "./released-assessment-read";

type RecordValue = Record<string, unknown>;

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const ENTRY_UID = "api::csrm-contest-point.csrm-contest-entry";
const RISK_UID = "api::csrm-risk.csrm-risk";
const RISK_HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";
const USER_UID = "api::idambox-user.idambox-user";

const NOT_FOUND_MESSAGE = "CSRM assessment was not found.";
const INVALID_QUERY_MESSAGE = "CSRM assessment history query is invalid.";
const ID_MAX_LENGTH = 255;

/* ---------------------------------------------------------------------------------------------------------------------
 * The query and its refusals
 * ------------------------------------------------------------------------------------------------------------------- */

/** `rounds`: the newest two windows (the default) or every window. */
export const HISTORY_ROUNDS_MODES = Object.freeze(["recent", "all"] as const);
/** `show`: every event (the default), the contest point events only, or the round and decision events only. */
export const HISTORY_SHOW_FILTERS = Object.freeze(["everything", "contest-points", "decisions-and-rounds"] as const);

export type HistoryQuery = Readonly<{ rounds: (typeof HISTORY_ROUNDS_MODES)[number]; show: (typeof HISTORY_SHOW_FILTERS)[number] }>;

/** A refused history read: 400 for a query outside the closed set, 404 for an assessment the caller may not read. */
export class HistoryReadError extends Error {
  readonly status: 400 | 404;
  constructor(status: 400 | 404, message: string) {
    super(message);
    this.name = "HistoryReadError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= ID_MAX_LENGTH;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) throw new HistoryReadError(400, INVALID_QUERY_MESSAGE);
  return value as T;
}

/**
 * The closed history query: `rounds` and `show`, each at most once with one of its values. Any other key, a repeated
 * key (an array) or an operator object is a 400, decided before any record is read.
 */
export function parseHistoryQuery(query: unknown): HistoryQuery {
  if (query === undefined || query === null) return { rounds: "recent", show: "everything" };
  if (!isRecord(query) || Object.keys(query).some((key) => key !== "rounds" && key !== "show")) throw new HistoryReadError(400, INVALID_QUERY_MESSAGE);
  return { rounds: oneOf(query.rounds, HISTORY_ROUNDS_MODES, "recent"), show: oneOf(query.show, HISTORY_SHOW_FILTERS, "everything") };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * What the read serves (AssessmentHistory)
 * ------------------------------------------------------------------------------------------------------------------- */

export type HistoryViewer = "analyst" | "participant";

/** The decision an event names: the act recorded, or, on a void, the act it voided. */
export type HistoryDecisionView = {
  act: string;
  choice: string | null;
  revision: number | null;
  /** The round the act was recorded in. */
  roundNumber: number | null;
  /** On an approval, the risk owner whose decision it approved; null otherwise. */
  approvesOwnerName: string | null;
};

/**
 * One event (HistoryEventView): the common facts, then exactly the keys its kind carries (HISTORY_EVENT_KEYS). `at` is
 * the server's instant, `actorName` the name the server resolves (null when nobody is named, as on a rework row), and
 * `parts` the parts the person acted in (`security-analyst` for the analyst's acts).
 */
export type HistoryEventView = {
  kind: HistoryEventKind;
  at: string;
  actorName: string | null;
  parts: ContestPart[];
  roundNumber: number | null;
  message?: string | null;
  reason?: string | null;
  riskId?: string;
  riskNumber?: string | null;
  decision?: HistoryDecisionView;
  voidCause?: string | null;
  comparison?: SnapshotComparison | null;
  pointNumber?: number;
  targetLabel?: string | null;
  text?: string | null;
  answerOutcome?: "changed" | "kept" | null;
  undoneKind?: "resolved" | "withdrawn" | null;
  viaUndo?: boolean;
  reviewAction?: ReviewLogAction;
  /** Phase 18 (ruling 2): a withdrawn entry's edit kind, when its descriptor names a risk (table-saved, import-committed, …). */
  reviewEditKind?: ReviewEditRiskKind;
  changedRisks?: Array<{ riskId: string; riskNumber: string | null }>;
};

export type HistoryRoundView = {
  kind: "response" | "acceptance";
  number: number;
  outcome: string | null;
  openedAt: string;
  closedAt: string | null;
};

/** One group: a round's window (participants see one per round), or an analyst's period between two rounds. */
export type HistoryWindowView = {
  kind: "round" | "between";
  round: HistoryRoundView;
  between: { fromRoundNumber: number; toRoundNumber: number } | null;
  events: HistoryEventView[];
};

export type AssessmentHistoryView = { windows: HistoryWindowView[]; earlierWindowCount: number };

/* The keys beyond the common five each kind carries, closed: the projector copies exactly these. */
const COMMON_KEYS = ["kind", "at", "actorName", "parts", "roundNumber"] as const;
const HISTORY_EVENT_KEYS: Readonly<Record<HistoryEventKind, readonly (keyof HistoryEventView)[]>> = Object.freeze({
  "response-round-opened": ["message"],
  "response-submitted": [],
  "response-round-closed": [],
  "acceptance-round-opened": ["message"],
  "acceptance-round-recalled": ["reason"],
  "acceptance-round-returned": ["message"],
  "acceptance-round-completed": [],
  "decision-recorded": ["riskId", "riskNumber", "decision"],
  "decision-voided": ["riskId", "riskNumber", "decision", "voidCause", "comparison"],
  "contest-point-raised": ["pointNumber", "targetLabel", "text"],
  "contest-point-replied": ["pointNumber", "targetLabel", "text"],
  "contest-point-answered": ["pointNumber", "targetLabel", "text", "answerOutcome"],
  "contest-point-resolved": ["pointNumber", "targetLabel", "viaUndo"],
  "contest-point-withdrawn": ["pointNumber", "targetLabel", "viaUndo"],
  "contest-point-undone": ["pointNumber", "targetLabel", "undoneKind"],
  "review-logged": ["reviewAction", "riskId", "riskNumber", "reviewEditKind"],
  "rework-risks-changed": ["changedRisks"],
});

const ANALYST_ONLY: ReadonlySet<string> = new Set(HISTORY_ANALYST_ONLY_KINDS);
const ROUND_KINDS: ReadonlySet<string> = new Set(HISTORY_EVENT_KINDS.filter((kind) => kind.startsWith("response-") || kind.startsWith("acceptance-")));
const DECISION_KINDS: ReadonlySet<string> = new Set(["decision-recorded", "decision-voided"]);

/**
 * One event as `viewer` reads it, or null when the viewer never reads its kind: participants never get the analyst-only
 * kinds. The copy holds the common facts and exactly its kind's keys, so no event carries a fact its kind does not.
 */
export function projectHistoryEvent(event: HistoryEventView, viewer: HistoryViewer): HistoryEventView | null {
  if (!(HISTORY_EVENT_KINDS as readonly string[]).includes(event.kind)) return null;
  if (viewer !== "analyst" && ANALYST_ONLY.has(event.kind)) return null;
  const projected: RecordValue = {};
  for (const key of [...COMMON_KEYS, ...HISTORY_EVENT_KEYS[event.kind]]) {
    const value = event[key];
    projected[key] = value === undefined ? null : value;
  }
  return projected as HistoryEventView;
}

/** Whether `show` keeps an event of `kind`. */
function shown(kind: HistoryEventKind, show: HistoryQuery["show"]): boolean {
  if (show === "contest-points") return kind.startsWith("contest-point-");
  if (show === "decisions-and-rounds") return ROUND_KINDS.has(kind) || DECISION_KINDS.has(kind);
  return true;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The reads (loadHistoryFacts): one query each, every relation joined in SQL through Strapi's own metadata
 * ------------------------------------------------------------------------------------------------------------------- */

type JoinTableMeta = { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } };
type AttributeMeta = { columnName?: string; joinTable?: JoinTableMeta };
type ModelMeta = { tableName: string; attributes: Record<string, AttributeMeta> };

/** What the history reads need of Strapi: the Document Service (the viewer's read), the connection and the metadata. */
export type HistoryStrapi = {
  documents: (uid: string) => unknown;
  db: { connection: Knex; metadata: { get: (uid: string) => ModelMeta } };
};

function modelOf(strapi: HistoryStrapi, uid: string): ModelMeta {
  const meta = strapi.db.metadata.get(uid);
  if (!meta || typeof meta.tableName !== "string") throw new Error("CSRM history metadata is missing.");
  return meta;
}

function columnOf(model: ModelMeta, attribute: string): string {
  const column = model.attributes[attribute]?.columnName;
  if (typeof column !== "string" || column.length === 0) throw new Error("CSRM history metadata is missing.");
  return column;
}

/* A manyToOne relation's link table: `from` holds the owner's row id, `to` the target's. */
function linkOf(model: ModelMeta, attribute: string): { table: string; from: string; to: string } {
  const join = model.attributes[attribute]?.joinTable;
  if (!join?.name || !join.joinColumn?.name || !join.inverseJoinColumn?.name) throw new Error("CSRM history metadata is missing.");
  return { table: join.name, from: join.joinColumn.name, to: join.inverseJoinColumn.name };
}

type Builder = Knex.QueryBuilder;

/* `alias`'s relation `attribute`, left-joined to its target table as `target`. */
function joinRelation(query: Builder, model: ModelMeta, alias: string, attribute: string, targetTable: string, target: string): Builder {
  const link = linkOf(model, attribute);
  const linkAlias = `${target}_lnk`;
  return query
    .leftJoin(`${link.table} as ${linkAlias}`, `${linkAlias}.${link.from}`, `${alias}.id`)
    .leftJoin(`${targetTable} as ${target}`, `${target}.id`, `${linkAlias}.${link.to}`);
}

/* `alias` restricted to the assessment's rows through its `assessment` relation. */
function ofAssessment(query: Builder, model: ModelMeta, alias: string, assessmentRowId: number): Builder {
  const link = linkOf(model, "assessment");
  return query.join(`${link.table} as ${alias}_asm`, `${alias}_asm.${link.from}`, `${alias}.id`).where(`${alias}_asm.${link.to}`, assessmentRowId);
}

/* A stored instant from any dialect (a Date, epoch milliseconds or an ISO string) as ISO 8601, or null. */
function isoOf(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const time = value instanceof Date ? value.getTime()
    : typeof value === "number" ? value
      : typeof value === "string" && /^\d+$/u.test(value) ? Number(value)
        : typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/* A stored JSON column from any dialect: parsed text, or the value itself; unreadable text reads as null. */
function jsonOf(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function textOf(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function numberOf(value: unknown): number | null {
  const number = typeof value === "string" && /^\d+$/u.test(value) ? Number(value) : value;
  return typeof number === "number" && Number.isSafeInteger(number) ? number : null;
}

/* A calendar date column as `YYYY-MM-DD`, from a Date or a string. */
function dateOf(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  if (typeof value === "number") return new Date(value).toISOString().slice(0, 10);
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/u.test(value) ? value.slice(0, 10) : null;
}

function partsOf(value: unknown): ContestPart[] {
  const parsed = jsonOf(value);
  const stored = Array.isArray(parsed) ? parsed : isRecord(parsed) && Array.isArray(parsed.parts) ? parsed.parts : [];
  return CONTEST_PARTS.filter((part) => stored.includes(part));
}

/* A related row as the projectors read one: `{ documentId, ...named }`, or null when the relation is empty. */
function related(documentId: unknown, named: RecordValue = {}): RecordValue | null {
  return isId(documentId) ? { documentId, ...named } : null;
}

type RoundFact = {
  kind: "response" | "acceptance";
  number: number;
  openedAt: string;
  closedAt: string | null;
  openedByName: string | null;
  closedByName: string | null;
  message: string | null;
  outcome: string | null;
  outcomeReason: string | null;
  closedByParts: ContestPart[];
};

type ResponseFact = { roundNumber: number; submittedAt: string; responderName: string | null; parts: ContestPart[] };

type PointFact = {
  documentId: string;
  number: number;
  roundNumber: number | null;
  raisedAt: string;
  raisedByName: string | null;
  raiserParts: ContestPart[];
  reason: string;
  targetLabel: string | null;
};

type EntryFact = {
  pointNumber: number;
  sequence: number;
  kind: string;
  authorName: string | null;
  authorParts: ContestPart[];
  body: string | null;
  answerOutcome: "changed" | "kept" | null;
  viaUndo: boolean;
  postedAt: string;
};

type RiskChangeFact = { riskId: string; riskNumber: string | null; occurredAt: string };

/** Every fact the history projects, read once per call. */
export type HistoryFacts = {
  rounds: RoundFact[];
  responses: ResponseFact[];
  /** Every decision row of the assessment, oldest first, in the Document Service's shape (projectRiskDecision's input). */
  decisionRows: RecordValue[];
  points: PointFact[];
  entries: EntryFact[];
  /** Analysts only: the risk history's changes, each with its risk (Phase 16). */
  riskChanges: RiskChangeFact[];
  /** Analysts only: the review log's people by documentId. */
  peopleNames: Record<string, string>;
};

async function loadRounds(strapi: HistoryStrapi, assessmentRowId: number): Promise<RoundFact[]> {
  const R = modelOf(strapi, ROUND_UID);
  const U = modelOf(strapi, USER_UID);
  let query = strapi.db.connection(`${R.tableName} as r`);
  query = ofAssessment(query, R, "r", assessmentRowId);
  query = joinRelation(query, R, "r", "openedBy", U.tableName, "ou");
  query = joinRelation(query, R, "r", "closedBy", U.tableName, "cu");
  const rows = await query.select({
    kind: `r.${columnOf(R, "kind")}`,
    number: `r.${columnOf(R, "number")}`,
    openedAt: `r.${columnOf(R, "openedAt")}`,
    closedAt: `r.${columnOf(R, "closedAt")}`,
    message: `r.${columnOf(R, "message")}`,
    outcome: `r.${columnOf(R, "outcome")}`,
    outcomeReason: `r.${columnOf(R, "outcomeReason")}`,
    closedByParts: `r.${columnOf(R, "closedByParts")}`,
    openedByName: `ou.${columnOf(U, "displayName")}`,
    closedByName: `cu.${columnOf(U, "displayName")}`,
  }) as RecordValue[];
  const rounds: RoundFact[] = [];
  for (const row of rows) {
    const number = numberOf(row.number);
    const openedAt = isoOf(row.openedAt);
    if ((row.kind !== "response" && row.kind !== "acceptance") || number === null || openedAt === null) continue;
    const outcome = textOf(row.outcome);
    rounds.push({
      kind: row.kind,
      number,
      openedAt,
      closedAt: isoOf(row.closedAt),
      openedByName: textOf(row.openedByName),
      closedByName: textOf(row.closedByName),
      message: textOf(row.message),
      outcome,
      outcomeReason: textOf(row.outcomeReason),
      closedByParts: outcome === "returned" ? partsOf(row.closedByParts) : [],
    });
  }
  return rounds;
}

async function loadResponses(strapi: HistoryStrapi, assessmentRowId: number): Promise<ResponseFact[]> {
  const S = modelOf(strapi, RESPONSE_UID);
  const R = modelOf(strapi, ROUND_UID);
  const U = modelOf(strapi, USER_UID);
  let query = strapi.db.connection(`${S.tableName} as s`).whereNotNull(`s.${columnOf(S, "submittedAt")}`);
  query = ofAssessment(query, S, "s", assessmentRowId);
  query = joinRelation(query, S, "s", "round", R.tableName, "sr");
  query = joinRelation(query, S, "s", "responder", U.tableName, "su");
  const rows = await query.select({
    submittedAt: `s.${columnOf(S, "submittedAt")}`,
    partsAtOpening: `s.${columnOf(S, "partsAtOpening")}`,
    roundNumber: `sr.${columnOf(R, "number")}`,
    roundKind: `sr.${columnOf(R, "kind")}`,
    responderName: `su.${columnOf(U, "displayName")}`,
  }) as RecordValue[];
  const responses: ResponseFact[] = [];
  for (const row of rows) {
    const roundNumber = numberOf(row.roundNumber);
    const submittedAt = isoOf(row.submittedAt);
    if (row.roundKind !== "response" || roundNumber === null || submittedAt === null) continue;
    responses.push({ roundNumber, submittedAt, responderName: textOf(row.responderName), parts: partsOf(row.partsAtOpening) });
  }
  return responses;
}

async function loadDecisionRowsJoined(strapi: HistoryStrapi, assessmentRowId: number): Promise<RecordValue[]> {
  const D = modelOf(strapi, DECISION_UID);
  const K = modelOf(strapi, RISK_UID);
  const R = modelOf(strapi, ROUND_UID);
  const U = modelOf(strapi, USER_UID);
  let query = strapi.db.connection(`${D.tableName} as d`);
  query = ofAssessment(query, D, "d", assessmentRowId);
  query = joinRelation(query, D, "d", "risk", K.tableName, "dk");
  query = joinRelation(query, D, "d", "round", R.tableName, "dr");
  query = joinRelation(query, D, "d", "actor", U.tableName, "da");
  query = joinRelation(query, D, "d", "treatmentOwner", U.tableName, "dt");
  query = joinRelation(query, D, "d", "supersedes", D.tableName, "ds");
  query = joinRelation(query, D, "d", "approves", D.tableName, "dp");
  const scalar = (attribute: string) => `d.${columnOf(D, attribute)}`;
  const rows = await query.select({
    id: "d.id",
    documentId: scalar("documentId"),
    act: scalar("act"),
    part: scalar("part"),
    choice: scalar("choice"),
    rationale: scalar("rationale"),
    comment: scalar("comment"),
    treatmentPlan: scalar("treatmentPlan"),
    treatmentResolveDate: scalar("treatmentResolveDate"),
    reviewDate: scalar("reviewDate"),
    residualRating: scalar("residualRating"),
    authority: scalar("authority"),
    fingerprint: scalar("fingerprint"),
    fingerprintVersion: scalar("fingerprintVersion"),
    snapshot: scalar("snapshot"),
    revision: scalar("revision"),
    voids: scalar("voids"),
    voidCause: scalar("voidCause"),
    voidRoundNumber: scalar("voidRoundNumber"),
    recordedAt: scalar("recordedAt"),
    riskDocumentId: `dk.${columnOf(K, "documentId")}`,
    riskNumber: `dk.${columnOf(K, "riskNumber")}`,
    riskWithdrawnAt: `dk.${columnOf(K, "withdrawnAt")}`,
    roundDocumentId: `dr.${columnOf(R, "documentId")}`,
    roundNumber: `dr.${columnOf(R, "number")}`,
    actorDocumentId: `da.${columnOf(U, "documentId")}`,
    actorName: `da.${columnOf(U, "displayName")}`,
    treatmentOwnerDocumentId: `dt.${columnOf(U, "documentId")}`,
    treatmentOwnerName: `dt.${columnOf(U, "displayName")}`,
    supersedesDocumentId: `ds.${columnOf(D, "documentId")}`,
    approvesDocumentId: `dp.${columnOf(D, "documentId")}`,
  }).orderBy([{ column: scalar("recordedAt"), order: "asc" }, { column: "d.id", order: "asc" }]) as RecordValue[];
  // The Document Service's shape, so the acceptance read's rules and projector read these rows unchanged.
  return rows.map((row) => ({
    documentId: row.documentId,
    act: row.act,
    part: textOf(row.part),
    choice: textOf(row.choice),
    rationale: textOf(row.rationale),
    comment: textOf(row.comment),
    treatmentPlan: textOf(row.treatmentPlan),
    treatmentResolveDate: dateOf(row.treatmentResolveDate),
    reviewDate: dateOf(row.reviewDate),
    residualRating: textOf(row.residualRating),
    authority: textOf(row.authority),
    fingerprint: textOf(row.fingerprint),
    fingerprintVersion: numberOf(row.fingerprintVersion),
    snapshot: jsonOf(row.snapshot),
    revision: numberOf(row.revision),
    voids: jsonOf(row.voids),
    voidCause: textOf(row.voidCause),
    voidRoundNumber: numberOf(row.voidRoundNumber),
    recordedAt: isoOf(row.recordedAt),
    risk: related(row.riskDocumentId, { riskNumber: textOf(row.riskNumber), withdrawnAt: isoOf(row.riskWithdrawnAt) }),
    round: related(row.roundDocumentId, { number: numberOf(row.roundNumber) }),
    actor: related(row.actorDocumentId, { displayName: textOf(row.actorName) }),
    treatmentOwner: related(row.treatmentOwnerDocumentId, { displayName: textOf(row.treatmentOwnerName) }),
    supersedes: related(row.supersedesDocumentId),
    approves: related(row.approvesDocumentId),
  }));
}

async function loadPoints(strapi: HistoryStrapi, assessmentRowId: number): Promise<PointFact[]> {
  const P = modelOf(strapi, POINT_UID);
  const R = modelOf(strapi, ROUND_UID);
  const U = modelOf(strapi, USER_UID);
  let query = strapi.db.connection(`${P.tableName} as p`);
  query = ofAssessment(query, P, "p", assessmentRowId);
  query = joinRelation(query, P, "p", "round", R.tableName, "pr");
  query = joinRelation(query, P, "p", "raisedBy", U.tableName, "pu");
  const rows = await query.select({
    documentId: `p.${columnOf(P, "documentId")}`,
    number: `p.${columnOf(P, "number")}`,
    raisedAt: `p.${columnOf(P, "raisedAt")}`,
    raiserParts: `p.${columnOf(P, "raiserParts")}`,
    reason: `p.${columnOf(P, "reason")}`,
    targetSnapshot: `p.${columnOf(P, "targetSnapshot")}`,
    roundNumber: `pr.${columnOf(R, "number")}`,
    raisedByName: `pu.${columnOf(U, "displayName")}`,
  }) as RecordValue[];
  const points: PointFact[] = [];
  for (const row of rows) {
    const number = numberOf(row.number);
    const raisedAt = isoOf(row.raisedAt);
    if (!isId(row.documentId) || number === null || raisedAt === null || typeof row.reason !== "string") continue;
    // The label the stored snapshot holds; a snapshot the closed parser refuses reads as null (it fails safe, never a guess).
    const snapshot = parseContestSnapshot(jsonOf(row.targetSnapshot));
    points.push({
      documentId: row.documentId,
      number,
      roundNumber: numberOf(row.roundNumber),
      raisedAt,
      raisedByName: textOf(row.raisedByName),
      raiserParts: partsOf(row.raiserParts),
      reason: row.reason,
      targetLabel: snapshot?.target.label ?? null,
    });
  }
  return points;
}

async function loadEntries(strapi: HistoryStrapi, assessmentRowId: number): Promise<EntryFact[]> {
  const E = modelOf(strapi, ENTRY_UID);
  const P = modelOf(strapi, POINT_UID);
  const U = modelOf(strapi, USER_UID);
  let query = strapi.db.connection(`${E.tableName} as e`);
  const pointLink = linkOf(E, "point");
  query = query.join(`${pointLink.table} as ep_lnk`, `ep_lnk.${pointLink.from}`, "e.id").join(`${P.tableName} as ep`, "ep.id", `ep_lnk.${pointLink.to}`);
  query = ofAssessment(query, P, "ep", assessmentRowId);
  query = joinRelation(query, E, "e", "author", U.tableName, "eu");
  const rows = await query.select({
    sequence: `e.${columnOf(E, "sequence")}`,
    kind: `e.${columnOf(E, "kind")}`,
    authorParts: `e.${columnOf(E, "authorParts")}`,
    body: `e.${columnOf(E, "body")}`,
    answerOutcome: `e.${columnOf(E, "answerOutcome")}`,
    viaUndo: `e.${columnOf(E, "viaUndo")}`,
    postedAt: `e.${columnOf(E, "postedAt")}`,
    pointNumber: `ep.${columnOf(P, "number")}`,
    authorName: `eu.${columnOf(U, "displayName")}`,
  }) as RecordValue[];
  const entries: EntryFact[] = [];
  for (const row of rows) {
    const pointNumber = numberOf(row.pointNumber);
    const sequence = numberOf(row.sequence);
    const postedAt = isoOf(row.postedAt);
    if (pointNumber === null || sequence === null || postedAt === null || typeof row.kind !== "string") continue;
    entries.push({
      pointNumber,
      sequence,
      kind: row.kind,
      authorName: textOf(row.authorName),
      authorParts: partsOf(row.authorParts),
      body: textOf(row.body),
      answerOutcome: row.answerOutcome === "changed" || row.answerOutcome === "kept" ? row.answerOutcome : null,
      viaUndo: row.viaUndo === true || row.viaUndo === 1 || row.viaUndo === "1",
      postedAt,
    });
  }
  return entries.sort((left, right) => left.pointNumber - right.pointNumber || left.sequence - right.sequence);
}

async function loadRiskChanges(strapi: HistoryStrapi, assessmentRowId: number): Promise<RiskChangeFact[]> {
  const H = modelOf(strapi, RISK_HISTORY_UID);
  const K = modelOf(strapi, RISK_UID);
  let query = strapi.db.connection(`${H.tableName} as h`);
  query = ofAssessment(query, H, "h", assessmentRowId);
  query = joinRelation(query, H, "h", "risk", K.tableName, "hk");
  const rows = await query.select({
    occurredAt: `h.${columnOf(H, "occurredAt")}`,
    riskId: `hk.${columnOf(K, "documentId")}`,
    riskNumber: `hk.${columnOf(K, "riskNumber")}`,
  }) as RecordValue[];
  const changes: RiskChangeFact[] = [];
  for (const row of rows) {
    const occurredAt = isoOf(row.occurredAt);
    if (!isId(row.riskId) || occurredAt === null) continue;
    changes.push({ riskId: row.riskId, riskNumber: textOf(row.riskNumber), occurredAt });
  }
  return changes;
}

async function loadPeopleNames(strapi: HistoryStrapi, ids: readonly string[]): Promise<Record<string, string>> {
  const names: Record<string, string> = {};
  const unique = [...new Set(ids.filter(isId))];
  if (unique.length === 0) return names;
  const U = modelOf(strapi, USER_UID);
  const rows = await strapi.db.connection(U.tableName).whereIn(columnOf(U, "documentId"), unique).select({
    documentId: columnOf(U, "documentId"),
    displayName: columnOf(U, "displayName"),
  }) as RecordValue[];
  for (const row of rows) if (isId(row.documentId) && typeof row.displayName === "string") names[row.documentId] = row.displayName;
  return names;
}

/**
 * Every fact one history read projects, for `viewer`: the rounds, the submitted responses, the decision rows, the points
 * and their entries, and for analysts the risk history's changed risks and the review log's people (`reviewLog`, the
 * assessment's stored envelope, already loaded with the record). One query each, bounded by the assessment.
 */
export async function loadHistoryFacts(strapi: HistoryStrapi, input: { assessmentRowId: number; viewer: HistoryViewer; reviewLog: unknown }): Promise<HistoryFacts> {
  const { assessmentRowId, viewer } = input;
  const rounds = await loadRounds(strapi, assessmentRowId);
  const responses = await loadResponses(strapi, assessmentRowId);
  const decisionRows = await loadDecisionRowsJoined(strapi, assessmentRowId);
  const points = await loadPoints(strapi, assessmentRowId);
  const entries = await loadEntries(strapi, assessmentRowId);
  const riskChanges = viewer === "analyst" ? await loadRiskChanges(strapi, assessmentRowId) : [];
  const peopleNames = viewer === "analyst" ? await loadPeopleNames(strapi, parseReviewLog(input.reviewLog).entries.map((entry) => entry.by)) : {};
  return { rounds, responses, decisionRows, points, entries, riskChanges, peopleNames };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The events
 * ------------------------------------------------------------------------------------------------------------------- */

/* Within one instant: a round's opening first, its acts in the order they happen, and its closing last. */
const SOURCE_ORDER: Readonly<Record<HistoryEventKind, number>> = Object.freeze({
  "response-round-opened": 0,
  "acceptance-round-opened": 0,
  "response-submitted": 1,
  "decision-voided": 2,
  "decision-recorded": 3,
  "contest-point-raised": 4,
  "contest-point-replied": 5,
  "contest-point-answered": 5,
  "contest-point-resolved": 5,
  "contest-point-withdrawn": 5,
  "contest-point-undone": 5,
  "review-logged": 6,
  "rework-risks-changed": 7,
  "response-round-closed": 8,
  "acceptance-round-recalled": 8,
  "acceptance-round-returned": 8,
  "acceptance-round-completed": 8,
});

type PlacedEvent = { event: HistoryEventView; order: number; tie: number };

const ANALYST_PARTS: ContestPart[] = ["security-analyst"];

function base(kind: HistoryEventKind, at: string, actorName: string | null, parts: readonly ContestPart[], roundNumber: number | null): HistoryEventView {
  return { kind, at, actorName, parts: [...parts], roundNumber };
}

function roundEvents(rounds: readonly RoundFact[]): PlacedEvent[] {
  const events: PlacedEvent[] = [];
  for (const round of rounds) {
    const tie = round.kind === "response" ? 0 : 1;
    if (round.kind === "response") {
      events.push({ event: { ...base("response-round-opened", round.openedAt, round.openedByName, ANALYST_PARTS, round.number), message: round.message }, order: 0, tie });
      if (round.closedAt !== null) events.push({ event: base("response-round-closed", round.closedAt, round.closedByName, ANALYST_PARTS, round.number), order: 0, tie });
      continue;
    }
    events.push({ event: { ...base("acceptance-round-opened", round.openedAt, round.openedByName, ANALYST_PARTS, round.number), message: round.message }, order: 0, tie });
    if (round.closedAt === null) continue;
    if (round.outcome === "recalled") {
      events.push({ event: { ...base("acceptance-round-recalled", round.closedAt, round.closedByName, ANALYST_PARTS, round.number), reason: round.outcomeReason }, order: 0, tie });
    } else if (round.outcome === "returned") {
      events.push({ event: { ...base("acceptance-round-returned", round.closedAt, round.closedByName, round.closedByParts, round.number), message: round.outcomeReason }, order: 0, tie });
    } else if (round.outcome === "completed") {
      events.push({ event: base("acceptance-round-completed", round.closedAt, round.closedByName, ANALYST_PARTS, round.number), order: 0, tie });
    }
  }
  return events;
}

function responseEvents(responses: readonly ResponseFact[]): PlacedEvent[] {
  return responses.map((response) => ({ event: base("response-submitted", response.submittedAt, response.responderName, response.parts, response.roundNumber), order: 0, tie: 0 }));
}

function partOf(view: RiskDecisionView): ContestPart[] {
  return CONTEST_PARTS.filter((part) => part === view.part);
}

function decisionOf(view: RiskDecisionView, byId: ReadonlyMap<string, RiskDecisionView>): HistoryDecisionView {
  const approved = view.approvesId === null ? undefined : byId.get(view.approvesId);
  return {
    act: view.act,
    choice: view.choice,
    revision: view.revision,
    roundNumber: view.roundNumber,
    approvesOwnerName: view.act === "approve" ? approved?.actor?.displayName ?? null : null,
  };
}

/**
 * The decision events of the views the acceptance read's projector served `viewer`: one `decision-recorded` per act, and
 * one `decision-voided` per act a void cancelled, naming that act's decider and part (17.2-UI-SPEC §9: "{name}'s
 * decision on {risk number} from round {n} was voided"), with the void's comparison.
 */
function decisionEvents(views: readonly RiskDecisionView[]): PlacedEvent[] {
  const byId = new Map(views.map((view) => [view.id, view]));
  const events: PlacedEvent[] = [];
  views.forEach((view, index) => {
    if (view.recordedAt === null) return;
    if (view.act !== "void") {
      events.push({
        event: { ...base("decision-recorded", view.recordedAt, view.actor?.displayName ?? null, partOf(view), view.roundNumber), riskId: view.riskId, riskNumber: view.riskNumber, decision: decisionOf(view, byId) },
        order: index,
        tie: 0,
      });
      return;
    }
    const voided = view.voidsIds.map((id) => byId.get(id)).filter((act): act is RiskDecisionView => act !== undefined);
    for (const act of voided.length > 0 ? voided : [null]) {
      events.push({
        event: {
          ...base("decision-voided", view.recordedAt, act?.actor?.displayName ?? null, act === null ? [] : partOf(act), view.voidRoundNumber ?? view.roundNumber),
          riskId: view.riskId,
          riskNumber: view.riskNumber,
          decision: act === null ? { act: "void", choice: null, revision: null, roundNumber: null, approvesOwnerName: null } : decisionOf(act, byId),
          voidCause: view.voidCause,
          comparison: view.comparison ?? null,
        },
        order: index,
        tie: 0,
      });
    }
  });
  return events;
}

const ENTRY_KINDS: Readonly<Record<string, HistoryEventKind>> = Object.freeze({
  reply: "contest-point-replied",
  answer: "contest-point-answered",
  resolved: "contest-point-resolved",
  withdrawn: "contest-point-withdrawn",
  undo: "contest-point-undone",
});

/** Every point's raise and every entry of its thread. No event carries a withdrawal fact of the point's target (D-10). */
function contestEvents(points: readonly PointFact[], entries: readonly EntryFact[]): PlacedEvent[] {
  const events: PlacedEvent[] = [];
  const byNumber = new Map(points.map((point) => [point.number, point]));
  for (const point of points) {
    events.push({
      event: { ...base("contest-point-raised", point.raisedAt, point.raisedByName, point.raiserParts, point.roundNumber), pointNumber: point.number, targetLabel: point.targetLabel, text: point.reason },
      order: point.number,
      tie: 0,
    });
  }
  const closingByPoint = new Map<number, EntryFact[]>();
  for (const entry of entries) {
    const point = byNumber.get(entry.pointNumber);
    const kind = ENTRY_KINDS[entry.kind];
    if (point === undefined || kind === undefined) continue;
    const event: HistoryEventView = { ...base(kind, entry.postedAt, entry.authorName, entry.authorParts, point.roundNumber), pointNumber: point.number, targetLabel: point.targetLabel };
    if (kind === "contest-point-replied") event.text = entry.body;
    if (kind === "contest-point-answered") {
      event.text = entry.body;
      event.answerOutcome = entry.answerOutcome;
    }
    if (kind === "contest-point-resolved" || kind === "contest-point-withdrawn") event.viaUndo = entry.viaUndo;
    if (kind === "contest-point-undone") {
      // An undo reverses the raiser's latest closing act before it (17.2-02's undo rules).
      const undone = [...(closingByPoint.get(point.number) ?? [])].reverse().find((closing) => closing.sequence < entry.sequence);
      event.undoneKind = undone?.kind === "resolved" || undone?.kind === "withdrawn" ? undone.kind : null;
    }
    if (entry.kind === "resolved" || entry.kind === "withdrawn") closingByPoint.set(point.number, [...(closingByPoint.get(point.number) ?? []), entry]);
    events.push({ event, order: point.number, tie: entry.sequence });
  }
  return events;
}

/** Analysts only: 17.1's review log, each entry with who and when. An unreadable log yields no event (it fails closed). */
function reviewEvents(reviewLog: unknown, names: Readonly<Record<string, string>>): PlacedEvent[] {
  const log = parseReviewLog(reviewLog);
  return log.entries.map((entry, index) => {
    const event: HistoryEventView = { ...base("review-logged", new Date(entry.at).toISOString(), names[entry.by] ?? null, ANALYST_PARTS, null), reviewAction: entry.action };
    if (entry.action === "withdrawn" && entry.edit.target === "risk") {
      event.riskId = entry.edit.riskId;
      event.riskNumber = entry.edit.riskNumber;
      event.reviewEditKind = entry.edit.kind;
    }
    return { event, order: index, tie: 0 };
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The windows
 * ------------------------------------------------------------------------------------------------------------------- */

type WindowRound = RoundFact & { openedAt: string };

function byTime(left: PlacedEvent, right: PlacedEvent): number {
  return Date.parse(left.event.at) - Date.parse(right.event.at)
    || SOURCE_ORDER[left.event.kind] - SOURCE_ORDER[right.event.kind]
    || left.order - right.order
    || left.tie - right.tie;
}

const RESPONSE_CLOSING_KINDS: ReadonlySet<string> = new Set(["response-round-closed"]);
const ACCEPTANCE_CLOSING_KINDS: ReadonlySet<string> = new Set(["acceptance-round-recalled", "acceptance-round-returned", "acceptance-round-completed"]);

/* Whether `event` is `round`'s own close: its kind's closing event, for that round's number. */
function closesRound(event: HistoryEventView, round: RoundFact): boolean {
  const kinds = round.kind === "response" ? RESPONSE_CLOSING_KINDS : ACCEPTANCE_CLOSING_KINDS;
  return kinds.has(event.kind) && event.roundNumber === round.number;
}

function roundView(round: RoundFact): HistoryRoundView {
  return { kind: round.kind, number: round.number, outcome: round.outcome, openedAt: round.openedAt, closedAt: round.closedAt };
}

/*
 * BR-01: an analyst's window splits at its round's close only when the round closed early (a response round's close, a
 * recall or a return). A completed round (release and close) ends the assessment's rounds, so nothing after it is
 * between rounds, and release's own risk writes are never rework: its window stays whole.
 */
function analystSplitOf(window: HistoryWindow<WindowRound>) {
  return splitAnalystWindow(window, window.round.outcome === "completed" ? null : window.round.closedAt);
}

/**
 * Analysts only: each rework period's changed risks, one event per period between a round's close and the next round's
 * opening, the distinct risks of the risk history's rows in it in risk-number order, at the period's last change. A
 * completed round has no such period (analystSplitOf).
 */
function reworkEvents(windows: readonly HistoryWindow<WindowRound>[], changes: readonly RiskChangeFact[]): PlacedEvent[] {
  const events: PlacedEvent[] = [];
  for (const window of windows) {
    const between = analystSplitOf(window).between;
    if (between === null) continue;
    const from = Date.parse(between.from);
    const to = Date.parse(between.to);
    const inPeriod = changes.filter((change) => {
      const at = Date.parse(change.occurredAt);
      return at >= from && at < to;
    });
    if (inPeriod.length === 0) continue;
    const risks = new Map<string, string | null>();
    for (const change of inPeriod) risks.set(change.riskId, change.riskNumber);
    const changedRisks = [...risks].map(([riskId, riskNumber]) => ({ riskId, riskNumber }))
      .sort((left, right) => (left.riskNumber ?? "").localeCompare(right.riskNumber ?? "", "en") || left.riskId.localeCompare(right.riskId, "en"));
    // A reduce, not a spread: a long rework period's rows never reach the engine's argument limit.
    const at = new Date(inPeriod.reduce((latest, change) => Math.max(latest, Date.parse(change.occurredAt)), Number.NEGATIVE_INFINITY)).toISOString();
    events.push({ event: { ...base("rework-risks-changed", at, null, [], window.round.number), changedRisks }, order: 0, tie: 0 });
  }
  return events;
}

/* The review-log actions recorded before the first round that still read in the analyst's history (R3). */
const PRE_ROUND_REVIEW_ACTIONS: ReadonlySet<string> = new Set(["reviewed", "peer-approval-requested", "peer-approval-given"]);

/*
 * R3 (BR-06; 17.2-PLAN-CHECK ruling 41; the record's amendment of 2026-11-18): the windows start at the first round's
 * opening, and an event before it belongs to no window, with one exception. The analyst-only review-log events recorded
 * before the first round (reviewed, and peer approval asked for and given) join the first window, where they sort
 * oldest first, before the round's opening: a four-eyes control on the first submission shows in the analyst's audit
 * trail. Participants never read the review log, so nothing changes for them.
 */
function joinsFirstWindow(event: HistoryEventView, viewer: HistoryViewer): boolean {
  return viewer === "analyst" && event.kind === "review-logged" && event.reviewAction !== undefined && PRE_ROUND_REVIEW_ACTIONS.has(event.reviewAction);
}

/**
 * The history `viewer` reads from `facts`: every event projected for the viewer and kept by `show`, placed in its window,
 * the windows chosen by `rounds` and the cap, newest first, each split for an analyst at its round's close (a period
 * between rounds is served only when it holds an event). `decisionViews` are the acceptance read's projections of the
 * decision rows for the viewer.
 */
export function projectAssessmentHistory(input: {
  viewer: HistoryViewer;
  query: HistoryQuery;
  facts: HistoryFacts;
  decisionViews: readonly RiskDecisionView[];
  reviewLog: unknown;
  now: Date;
}): AssessmentHistoryView {
  const { viewer, query, facts } = input;
  const windows = buildHistoryWindows<WindowRound>({ rounds: facts.rounds, now: input.now });
  const drafts: PlacedEvent[] = [
    ...roundEvents(facts.rounds),
    ...responseEvents(facts.responses),
    ...decisionEvents(input.decisionViews),
    ...contestEvents(facts.points, facts.entries),
    ...(viewer === "analyst" ? [...reviewEvents(input.reviewLog, facts.peopleNames), ...reworkEvents(windows, facts.riskChanges)] : []),
  ];
  const byWindow: PlacedEvent[][] = windows.map(() => []);
  for (const draft of drafts) {
    const event = projectHistoryEvent(draft.event, viewer);
    if (event === null || !shown(event.kind, query.show)) continue;
    const index = placeHistoryEvent(windows, event.at) ?? (joinsFirstWindow(event, viewer) && windows.length > 0 ? 0 : null);
    if (index === null) continue;
    byWindow[index].push({ ...draft, event });
  }
  for (const events of byWindow) events.sort(byTime);
  const { selected, earlierWindowCount } = selectHistoryWindows({ windows, mode: query.rounds, eventCounts: byWindow.map((events) => events.length) });
  const views: HistoryWindowView[] = [];
  for (const window of [...selected].reverse()) {
    const events = byWindow[window.index];
    const round = roundView(window.round);
    const split = viewer === "analyst" ? analystSplitOf(window) : null;
    if (split === null || split.between === null) {
      views.push({ kind: "round", round, between: null, events: events.map((placed) => placed.event) });
      continue;
    }
    // The round's own close is the end of its group, at the very instant the period between rounds starts.
    const partOf = (event: HistoryEventView): "round" | "between" => (closesRound(event, window.round) ? "round" : splitPartOf(split, event.at));
    const betweenEvents = events.filter((placed) => partOf(placed.event) === "between").map((placed) => placed.event);
    if (betweenEvents.length > 0) {
      views.push({ kind: "between", round, between: { fromRoundNumber: split.between.roundNumber, toRoundNumber: split.between.nextRoundNumber }, events: betweenEvents });
    }
    views.push({ kind: "round", round, between: null, events: events.filter((placed) => partOf(placed.event) === "round").map((placed) => placed.event) });
  }
  return { windows: views, earlierWindowCount };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The read (GET /api/v1/risk_assessments/{assessmentId}/history)
 * ------------------------------------------------------------------------------------------------------------------- */

/** The caller: the resolved IdamBox User's documentId and the identity the policy resolved, never a request value. */
export type HistoryReader = { documentId: string; identity: unknown };

function notFound(): never {
  throw new HistoryReadError(404, NOT_FOUND_MESSAGE);
}

/**
 * The assessment history for the caller. A human Security Analyst reads as `analyst`; anyone else through Phase 17's
 * record-read check as a participant (from the gate on, through the released record), and the missing record's 404
 * otherwise (Maya, a former participant, a participant before the gate). The query is parsed by the caller first, so a
 * refused query reads nothing. Read-only at every stage, after release included.
 */
export async function getAssessmentHistory(input: {
  strapi: HistoryStrapi;
  assessmentDocumentId: string;
  caller: HistoryReader;
  query: HistoryQuery;
  now?: () => Date;
}): Promise<AssessmentHistoryView> {
  const { strapi, assessmentDocumentId, caller, query } = input;
  if (!isId(assessmentDocumentId) || !isRecord(caller) || !isId(caller.documentId)) notFound();
  const analyst = await isHumanSecurityAnalyst(strapi as never, caller.identity, CSRM_ASSESSMENT_OPERATIONS.findOne);
  const viewer: HistoryViewer = analyst ? "analyst" : "participant";
  const readable = await findReadableAssessment({
    documents: strapi.documents(ASSESSMENT_UID) as never,
    rounds: strapi.documents(ROUND_UID) as never,
    viewer: analyst ? { kind: "analyst" } : { kind: "participant", documentId: caller.documentId },
    documentId: assessmentDocumentId,
  });
  if (!readable || (viewer === "participant" && readable.participation.parts.length === 0)) notFound();
  const assessmentRowId = numberOf(readable.document.id);
  if (assessmentRowId === null) throw new Error("CSRM assessment row is malformed.");
  const reviewLog = readable.document.reviewLog;
  const facts = await loadHistoryFacts(strapi, { assessmentRowId, viewer, reviewLog });
  const risks = Array.isArray(readable.document.risks) ? readable.document.risks.filter(isRecord) : [];
  // A void's comparison is the acceptance read's own, read only when a void row could be shown.
  const rows = facts.decisionRows.map(decisionRowFactsOf);
  const comparisons = query.show !== "contest-points" && rows.some((row) => row.act === "void")
    ? await loadDecisionComparisons(strapi as never, { assessmentDocumentId, viewer, viewerId: caller.documentId, rows })
    : new Map<string, SnapshotComparison>();
  // Which rows the viewer reads is the acceptance read's own rule (projectAcceptanceView: a participant gets no row on a
  // risk withdrawn now, no withdrawal's void and no act such a void cancelled); each is then cut by the one projector,
  // a void with its comparison, in the acceptance read's order (oldest first, by the server's act time, then by id).
  const visible = new Set(projectAcceptanceView({ viewer, rounds: [], rows: facts.decisionRows, risks }).decisions.map((view) => view.id));
  const decisionViews = facts.decisionRows
    .filter((row) => visible.has(String(row.documentId)))
    .map((row) => projectRiskDecision(row, row.act === "void" ? comparisons.get(String(row.documentId)) ?? null : undefined));
  return projectAssessmentHistory({ viewer, query, facts, decisionViews, reviewLog, now: (input.now ?? (() => new Date()))() });
}
