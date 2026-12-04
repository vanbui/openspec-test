/*
 * The Risk history (Phase 16 D-18, D-19, D-21; the approved record "Risk History").
 *
 * This module is the only writer of `csrm_risk_history_events` and its only reader. `recordRiskHistory` validates one
 * entry completely and then appends one row through the Document Service without opening a transaction of its own,
 * so it joins the caller's `strapi.db.transaction` (the pattern of `withMutableAssessmentMutation`): the row commits
 * with the change it records and rolls back with it. It exports no update and no delete, and the type mounts no route,
 * so no code path rewrites or removes a row (append-only).
 *
 * `readRiskHistory` serves one Risk's events newest first in bounded pages, names each actor through one batched
 * people read, and projects a row whose `changes` does not parse as `changes: null` rather than failing the read (the
 * 06.8 posture). Two history reads run on a write path, and neither decides access: every gate reads the Risk's own
 * facts, never this history (D-18). `latestWithdrawalReason` restores a withdrawal's reason on its Undo, and
 * `aiRunCreatedItem` tells the run record which suggestion run added a Risk (the Phase 16 execution amendment of
 * 2026-10-16, item 1: which event family a run's record takes, never who may decide).
 */
import {
  ACTOR_PARTS,
  buildRiskHistoryChanges,
  parseReleaseBaseline,
  parseRiskHistoryChanges,
  POST_RELEASE_KINDS,
  RISK_HISTORY_KINDS,
  RISK_HISTORY_SOURCES,
  RISK_HISTORY_UNRECOGNISED,
  type RiskHistoryChangesV1,
  type ActorPart,
  type ReleaseBaselineV1,
  type RiskHistoryControl,
  type RiskHistoryFieldChange,
  type RiskHistoryKind,
  type RiskHistorySource,
} from "../../../csrm/risk-history-changes";
import { resolvePeople, type Person, type RequestPeopleStrapi } from "../../csrm-assessment-request/services/request-people";

const UID = "api::csrm-risk-history-event.csrm-risk-history-event";

/** The default page size of the history read (D-21). */
export const RISK_HISTORY_PAGE_SIZE = 25;
/** The largest page the history read serves; a larger or non-integer value is a 400 at the caller (D-21). */
export const RISK_HISTORY_PAGE_SIZE_MAX = 100;
/** The longest withdrawal or reinstatement reason, after trimming (the approved record, "Withdrawal Facts"). */
export const RISK_HISTORY_REASON_MAX_LENGTH = 500;

const PROPOSAL_ITEM_MAX_LENGTH = 64;
/* Phase 17 (D-19): the sources whose row may name an item, the AI run's proposal item or the accepted response item. */
const PROPOSAL_ITEM_SOURCES: ReadonlySet<RiskHistorySource> = new Set(["ai-run", "response"]);
/* A nomination batch id: a lowercase canonical UUID, as `randomUUID()` writes it. */
const BATCH_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/* The sources whose every row carries its act's batch id: the owner nomination batch, and (Phase 18) a table save and an import commit. */
const BATCH_SOURCES: ReadonlySet<string> = new Set(["nomination", "table", "import"]);
const DOCUMENT_ID_MAX_LENGTH = 255;
const REASON_KINDS: ReadonlySet<RiskHistoryKind> = new Set(["withdrawn", "reinstated"]);
/** Phase 20 (D-19): the longest note or rationale a post-release row keeps in `reason`, after trimming. */
export const RISK_HISTORY_TEXT_MAX_LENGTH = 2000;
/*
 * Phase 20 (D-19; the Phase 16 record's Phase 20 amendment, "Text in reason"): the post-release kinds whose row keeps
 * its text in `reason`, each with its bound after trimming. `treatment-reopened` needs its reason unless it is an Undo.
 */
const POST_RELEASE_TEXT_BOUNDS: ReadonlyMap<RiskHistoryKind, number> = new Map<RiskHistoryKind, number>([
  ["progress-noted", RISK_HISTORY_TEXT_MAX_LENGTH],
  ["residual-reviewed", RISK_HISTORY_TEXT_MAX_LENGTH],
  ["decision-reviewed", RISK_HISTORY_TEXT_MAX_LENGTH],
  ["treatment-changed", RISK_HISTORY_REASON_MAX_LENGTH],
  ["risk-closed", RISK_HISTORY_REASON_MAX_LENGTH],
  ["risk-reopened", RISK_HISTORY_REASON_MAX_LENGTH],
  ["treatment-reopened", RISK_HISTORY_REASON_MAX_LENGTH],
]);
/* Phase 20 (D-19): the kinds only a change to a released risk writes (every post-release kind but the control delivery). */
const RELEASED_ONLY_KINDS: ReadonlySet<RiskHistoryKind> = new Set(POST_RELEASE_KINDS.filter((kind) => kind !== "control-implementation-updated"));
/* Phase 20 (D-19; research §R10): the scheduled run writes only status changes and, before its first, the baseline. */
const SCHEDULED_RUN_KINDS: ReadonlySet<RiskHistoryKind> = new Set(["status-derived", "release-baseline"]);
const CONTROL_KINDS: ReadonlySet<RiskHistoryKind> = new Set(["control-implementation-added", "control-implementation-updated", "control-implementation-removed"]);
/* A change of nothing writes no row: an update kind always lists at least one field. */
const NON_EMPTY_KINDS: ReadonlySet<RiskHistoryKind> = new Set(["updated", "control-implementation-updated"]);

export type RiskHistoryErrorCode = "RISK_HISTORY_ENTRY_INVALID" | "RISK_HISTORY_PAGE_INVALID";

/**
 * An invalid history entry (a writer bug, never client input) or an invalid page request. Nothing is written when it
 * is thrown; a caller maps `RISK_HISTORY_PAGE_INVALID` to a 400.
 */
export class RiskHistoryError extends Error {
  readonly code: RiskHistoryErrorCode;
  readonly status: 400 | 500;
  constructor(code: RiskHistoryErrorCode, detail: string) {
    super(`${code}: ${detail}`);
    this.name = "RiskHistoryError";
    this.code = code;
    this.status = code === "RISK_HISTORY_PAGE_INVALID" ? 400 : 500;
  }
}

/** One change to record. Relations are documentIds; `occurredAt` defaults to the server's time now. */
export type RiskHistoryEntry = {
  kind: RiskHistoryKind;
  riskDocumentId: string;
  assessmentDocumentId: string;
  /**
   * The person who made the change; Phase 20 (D-19; research §R10): null exactly when `sourceKind` is
   * `scheduled-run`, which names no person, and a person on every other source.
   */
  actorDocumentId: string | null;
  sourceKind: RiskHistorySource;
  /** Required exactly when `sourceKind` is `ai-run`. */
  aiRunDocumentId?: string | null;
  /**
   * The run's proposal item key with an `ai-run` source (optional), or (Phase 17) the accepted response item's
   * documentId with a `response` source (required); refused on every other source.
   */
  proposalItem?: string | null;
  /**
   * Phase 17 (D-19): the nomination batch's id, a UUID; required exactly when `sourceKind` is `nomination`, or (Phase
   * 18) `table` or `import`, the save's or the commit's one id.
   */
  batchId?: string | null;
  /**
   * Required for `withdrawn` and `reinstated` (1 to 500 characters after trimming), and (Phase 20) for
   * `progress-noted`, `residual-reviewed` and `decision-reviewed` (1 to 2,000) and `treatment-changed`, `risk-closed`,
   * `risk-reopened` and `treatment-reopened` (1 to 500; optional on a `treatment-reopened` Undo); refused on every
   * other kind.
   */
  reason?: string | null;
  /**
   * True when the event reverses the previous withdrawal or reinstatement through Undo, or (Phase 16 D-39) is the
   * `updated` row, from its AI run, that undoes a confirmed AI change; no other row.
   */
  undo?: boolean;
  occurredAt?: Date;
  /**
   * The fields changed, with (Phase 20) the acting person's part, required on a `post-release` row and refused on every
   * other source. A `release-baseline` row is a `RiskHistoryBaselineEntry` instead.
   */
  changes: { fields: readonly RiskHistoryFieldChange[]; control?: RiskHistoryControl; actorPart?: ActorPart };
};

/**
 * Phase 20 (D-06, D-19; research §R9): the one row whose `changes` is the release baseline's own closed envelope
 * (`buildReleaseBaselineChanges`), with no field list and no part; written once per risk, before its first post-release
 * change, from `post-release` with the acting person or from `scheduled-run` with none.
 */
export type RiskHistoryBaselineEntry = Omit<RiskHistoryEntry, "kind" | "changes"> & { kind: "release-baseline"; changes: ReleaseBaselineV1 };

export type RiskHistoryEventView = {
  id: string;
  kind: string;
  occurredAt: string | null;
  actor: Person | null;
  sourceKind: string;
  aiRunId: string | null;
  proposalItem: string | null;
  reason: string | null;
  undo: boolean;
  changes: RiskHistoryChangesV1 | null;
  /** Phase 20 (P20-E1 F2): the part a post-release row's person acted in, lifted from the stored envelope; else absent. */
  actorPart?: ActorPart;
};

export type RiskHistoryPage = {
  events: RiskHistoryEventView[];
  pagination: { page: number; pageSize: number; pageCount: number; total: number };
  /** The earliest event's `occurredAt` for the Risk, or null when it has none ("History recorded from {date}"). */
  recordedFrom: string | null;
};

type Row = Record<string, unknown>;
type HistoryDocuments = {
  create: (input: { data: Row }) => Promise<Row & { documentId: string }>;
  findMany: (input: Row) => Promise<Row[]>;
  count: (input: Row) => Promise<number>;
};
type RiskHistoryStrapi = {
  documents: (uid: string) => unknown;
  log?: { warn?: (message: string) => void };
};

const documents = (strapi: unknown): HistoryDocuments => (strapi as RiskHistoryStrapi).documents(UID) as HistoryDocuments;

function isDocumentId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= DOCUMENT_ID_MAX_LENGTH;
}

function invalid(detail: string): never {
  throw new RiskHistoryError("RISK_HISTORY_ENTRY_INVALID", detail);
}

function validEntry(entry: RiskHistoryEntry | RiskHistoryBaselineEntry): Row {
  if (!(RISK_HISTORY_KINDS as readonly unknown[]).includes(entry.kind)) invalid("kind");
  if (!(RISK_HISTORY_SOURCES as readonly unknown[]).includes(entry.sourceKind)) invalid("sourceKind");
  if (!isDocumentId(entry.riskDocumentId)) invalid("risk");
  if (!isDocumentId(entry.assessmentDocumentId)) invalid("assessment");
  // Phase 20 (D-19; research §R10): the scheduled run names no person, and every other source names one.
  if (entry.sourceKind === "scheduled-run" ? entry.actorDocumentId !== null : !isDocumentId(entry.actorDocumentId)) invalid("actor");
  // A post-release kind comes from a person's act on the released risk or, for a status change or its baseline, the run.
  if (RELEASED_ONLY_KINDS.has(entry.kind) && entry.sourceKind !== "post-release" && entry.sourceKind !== "scheduled-run") invalid("sourceKind");
  if (entry.sourceKind === "post-release" && !(POST_RELEASE_KINDS as readonly string[]).includes(entry.kind)) invalid("sourceKind");
  if (entry.sourceKind === "scheduled-run" && !SCHEDULED_RUN_KINDS.has(entry.kind)) invalid("sourceKind");

  const aiRun = entry.aiRunDocumentId ?? null;
  if (entry.sourceKind === "ai-run" ? !isDocumentId(aiRun) : aiRun !== null) invalid("aiRun");
  // Phase 17 (D-19): `ai-run` keeps its optional item, `response` requires its item, and no other source carries one.
  const proposalItem = entry.proposalItem ?? null;
  if (entry.sourceKind === "response" && proposalItem === null) invalid("proposalItem");
  if (proposalItem !== null && (!PROPOSAL_ITEM_SOURCES.has(entry.sourceKind) || typeof proposalItem !== "string" || proposalItem.length < 1 || proposalItem.length > PROPOSAL_ITEM_MAX_LENGTH)) invalid("proposalItem");
  // A nomination row carries its batch's id, a UUID, and so (Phase 18, the Phase 16 record's Phase 18 amendment) does
  // every row of a risk table save or an import commit; no other source carries one.
  const batchId = entry.batchId ?? null;
  if (BATCH_SOURCES.has(entry.sourceKind) ? typeof batchId !== "string" || !BATCH_ID.test(batchId) : batchId !== null) invalid("batchId");

  const undo = entry.undo ?? false;
  // A withdrawal's or reinstatement's Undo, or (Phase 16 D-39) the Undo of a confirmed AI change: an `updated` row from
  // its run, or (Phase 20 D-10) a completion's Undo, the `treatment-reopened` row its completer writes.
  const undoable = REASON_KINDS.has(entry.kind) || (entry.kind === "updated" && entry.sourceKind === "ai-run") || entry.kind === "treatment-reopened";
  if (typeof undo !== "boolean" || (undo && !undoable)) invalid("undo");

  let reason: string | null = null;
  const textBound = REASON_KINDS.has(entry.kind) ? RISK_HISTORY_REASON_MAX_LENGTH : POST_RELEASE_TEXT_BOUNDS.get(entry.kind);
  if (textBound !== undefined) {
    const optional = entry.kind === "treatment-reopened" && undo && (entry.reason === undefined || entry.reason === null);
    if (!optional) {
      reason = typeof entry.reason === "string" ? entry.reason.trim() : "";
      if (reason.length < 1 || reason.length > textBound) invalid("reason");
    }
  } else if (entry.reason !== undefined && entry.reason !== null) {
    invalid("reason");
  }

  const occurredAt = entry.occurredAt ?? new Date();
  if (!(occurredAt instanceof Date) || !Number.isFinite(occurredAt.getTime())) invalid("occurredAt");

  let changes: RiskHistoryChangesV1 | ReleaseBaselineV1;
  if (entry.kind === "release-baseline") {
    // Phase 20 (D-06; research §R9): the baseline's own closed envelope, with no field list and no part.
    const baseline = parseReleaseBaseline(entry.changes);
    if (!baseline) invalid("changes");
    changes = baseline;
  } else {
    const fieldChanges = entry.changes as { fields?: unknown; control?: RiskHistoryControl; actorPart?: ActorPart } | undefined;
    if (!fieldChanges || !Array.isArray(fieldChanges.fields)) invalid("changes");
    const fields = fieldChanges.fields as readonly RiskHistoryFieldChange[];
    if (CONTROL_KINDS.has(entry.kind) !== (fieldChanges.control !== undefined)) invalid("control");
    if (REASON_KINDS.has(entry.kind) && fields.length > 0) invalid("fields");
    if (NON_EMPTY_KINDS.has(entry.kind) && fields.length === 0) invalid("fields");
    // Phase 20 (D-19): a person's post-release row names the part they acted in; no other row carries one.
    const actorPart = fieldChanges.actorPart;
    if (entry.sourceKind === "post-release" ? !(ACTOR_PARTS as readonly unknown[]).includes(actorPart) : actorPart !== undefined) invalid("actorPart");
    try {
      changes = buildRiskHistoryChanges({ fields, ...(fieldChanges.control === undefined ? {} : { control: fieldChanges.control }), ...(actorPart === undefined ? {} : { actorPart }) });
    } catch {
      invalid("changes");
    }
  }

  return {
    kind: entry.kind,
    occurredAt: occurredAt.toISOString(),
    actor: entry.actorDocumentId,
    assessment: entry.assessmentDocumentId,
    risk: entry.riskDocumentId,
    sourceKind: entry.sourceKind,
    aiRun,
    proposalItem,
    batchId,
    reason,
    undo,
    changes,
  };
}

/**
 * Appends one history row in the caller's transaction and returns its documentId. The entry is validated whole
 * before anything is written; an invalid one throws `RiskHistoryError` and writes nothing.
 */
export async function recordRiskHistory(strapi: unknown, entry: RiskHistoryEntry | RiskHistoryBaselineEntry): Promise<string> {
  const data = validEntry(entry);
  const created = await documents(strapi).create({ data });
  return created.documentId;
}

function boundedInteger(value: unknown, fallback: number, max: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > max) {
    throw new RiskHistoryError("RISK_HISTORY_PAGE_INVALID", "page");
  }
  return value;
}

function instant(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value === "number") return Number.isFinite(value) ? new Date(value).toISOString() : null;
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && isDocumentId((value as { documentId?: unknown }).documentId)
    ? (value as { documentId: string }).documentId
    : null;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

const riskFilter = (riskDocumentId: string): Row => ({ risk: { documentId: { $eq: riskDocumentId } } });

/*
 * Phase 20 (D-19): the history read serves the contract's RiskHistoryChanges (schemaVersion, fields and control), so a
 * post-release row's stored part stays in the row until a read publishes it.
 */
function servedChanges(changes: RiskHistoryChangesV1 | null): RiskHistoryChangesV1 | null {
  if (!changes || changes.actorPart === undefined) return changes;
  const { actorPart: _actorPart, ...served } = changes;
  return Object.freeze(served);
}

/**
 * One page of a Risk's history, newest first (`occurredAt` then id, both descending). The caller has already decided
 * the reader may see the Risk; this read decides nothing.
 */
export async function readRiskHistory(
  strapi: unknown,
  input: {
    riskDocumentId: string;
    page?: number;
    pageSize?: number;
    /** Phase 20 (D-19; 20-09): the owner read: the release baseline and the rows after release only. */
    postReleaseOnly?: boolean;
    /** Phase 20 (20-09): whether the reader may see this person; an actor they may not see is served as null. */
    actorVisible?: (documentId: string) => boolean;
  },
): Promise<RiskHistoryPage> {
  const page = boundedInteger(input.page, 1, Number.MAX_SAFE_INTEGER);
  const pageSize = boundedInteger(input.pageSize, RISK_HISTORY_PAGE_SIZE, RISK_HISTORY_PAGE_SIZE_MAX);
  if (!isDocumentId(input.riskDocumentId)) throw new RiskHistoryError("RISK_HISTORY_PAGE_INVALID", "risk");
  const history = documents(strapi);
  const filters: Row = input.postReleaseOnly === true
    ? { ...riskFilter(input.riskDocumentId), $or: [{ kind: { $eq: "release-baseline" } }, { sourceKind: { $in: ["post-release", "scheduled-run"] } }] }
    : riskFilter(input.riskDocumentId);
  const total = await history.count({ filters });
  if (total === 0) return { events: [], pagination: { page, pageSize, pageCount: 0, total: 0 }, recordedFrom: null };

  const rows = await history.findMany({
    filters,
    fields: ["documentId", "kind", "occurredAt", "sourceKind", "proposalItem", "reason", "undo", "changes"],
    populate: { actor: { fields: ["documentId"] }, aiRun: { fields: ["documentId"] } },
    sort: ["occurredAt:desc", "id:desc"],
    start: (page - 1) * pageSize,
    limit: pageSize,
  });
  const [earliest] = await history.findMany({ filters, fields: ["occurredAt"], sort: ["occurredAt:asc", "id:asc"], limit: 1 });
  const people = await resolvePeople(strapi as RequestPeopleStrapi, rows.map((row) => relationId(row.actor)).filter(isDocumentId));

  let malformed = 0;
  // Phase 18 (ruling 8): a stored kind or source the contract does not hold is served as the closed `unrecognised`.
  let offContract = 0;
  const closed = (value: unknown, values: readonly string[]): string => {
    if (typeof value === "string" && values.includes(value)) return value;
    return RISK_HISTORY_UNRECOGNISED;
  };
  const events = rows.map((row): RiskHistoryEventView => {
    const parsed = parseRiskHistoryChanges(row.changes);
    const changes = servedChanges(parsed);
    // Phase 20 (D-19): a readable release baseline is not a field list, so it is served without changes and not counted.
    if (!changes && !(row.kind === "release-baseline" && parseReleaseBaseline(row.changes))) malformed += 1;
    const actorId = relationId(row.actor);
    const kind = closed(row.kind, RISK_HISTORY_KINDS);
    const sourceKind = closed(row.sourceKind, RISK_HISTORY_SOURCES);
    if (kind === RISK_HISTORY_UNRECOGNISED || sourceKind === RISK_HISTORY_UNRECOGNISED) offContract += 1;
    return {
      id: String(row.documentId),
      kind,
      occurredAt: instant(row.occurredAt),
      actor: actorId && (input.actorVisible?.(actorId) ?? true) ? people.get(actorId) ?? null : null,
      sourceKind,
      aiRunId: relationId(row.aiRun),
      proposalItem: optionalString(row.proposalItem),
      reason: optionalString(row.reason),
      undo: row.undo === true,
      changes,
      ...(parsed?.actorPart === undefined ? {} : { actorPart: parsed.actorPart }),
    };
  });
  if (malformed > 0) {
    (strapi as RiskHistoryStrapi).log?.warn?.(`CSRM risk history: ${malformed} event(s) with an unreadable change envelope served without changes.`);
  }
  if (offContract > 0) {
    // A count and the risk only: never the stored value or a person.
    (strapi as RiskHistoryStrapi).log?.warn?.(`CSRM risk history: ${offContract} event(s) with an off-contract kind or source served as unrecognised (risk ${input.riskDocumentId}).`);
  }
  return {
    events,
    pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total },
    recordedFrom: instant(earliest?.occurredAt),
  };
}

/**
 * The reason of the Risk's most recent `withdrawn` event, or null when it has none. The Undo of a reinstatement
 * restores it; it decides no access (D-18).
 */
export async function latestWithdrawalReason(strapi: unknown, riskDocumentId: string): Promise<string | null> {
  if (!isDocumentId(riskDocumentId)) return null;
  const [latest] = await documents(strapi).findMany({
    filters: { ...riskFilter(riskDocumentId), kind: { $eq: "withdrawn" } },
    fields: ["reason"],
    sort: ["occurredAt:desc", "id:desc"],
    limit: 1,
  });
  return optionalString(latest?.reason);
}

/**
 * The Risk's most recent history row as its kind and actor, or null when it has none. The Phase 16 code review
 * amendment (2026-10-16; 16-REVIEW BE1-03) binds a curation Undo to the act it reverses: the acting analyst's own
 * latest withdrawal or reinstatement.
 */
export async function latestRiskHistoryAct(strapi: unknown, riskDocumentId: string): Promise<{ kind: string; actorDocumentId: string | null } | null> {
  if (!isDocumentId(riskDocumentId)) return null;
  const [latest] = await documents(strapi).findMany({
    filters: riskFilter(riskDocumentId),
    fields: ["kind"],
    populate: { actor: { fields: ["documentId"] } },
    sort: ["occurredAt:desc", "id:desc"],
    limit: 1,
  });
  if (!latest) return null;
  const actor = latest.actor as { documentId?: unknown } | null | undefined;
  return { kind: String(latest.kind), actorDocumentId: typeof actor?.documentId === "string" ? actor.documentId : null };
}

/**
 * The Phase 16 execution amendment (2026-10-16, item 1): the proposal item named by the Risk's `created` row when an
 * AI run (`runDocumentId`) created it ("Add to assessment"), or null when the Risk was not created by that run. The
 * run record reads it to take Phase 12's v1 events for a Risk its `risk-suggestions` run added; it decides no access.
 */
export async function aiRunCreatedItem(strapi: unknown, riskDocumentId: string, runDocumentId: string): Promise<string | null> {
  if (!isDocumentId(riskDocumentId) || !isDocumentId(runDocumentId)) return null;
  const [created] = await documents(strapi).findMany({
    filters: { ...riskFilter(riskDocumentId), kind: { $eq: "created" }, sourceKind: { $eq: "ai-run" }, aiRun: { documentId: { $eq: runDocumentId } } },
    fields: ["proposalItem"],
    sort: ["id:asc"],
    limit: 1,
  });
  return optionalString(created?.proposalItem);
}

/** Who last changed one field of a Risk and when, from its history (Phase 18 D-14's narrative). */
export type FieldChangeAuthor = Readonly<{ changedBy: Person | null; changedAt: string | null }>;

const FIELD_CHANGE_PAGE = 100;
/** 18-REVIEW BB-05: the most history pages the author scan reads inside the caller's lock; past it, authors read unknown. */
const FIELD_CHANGE_MAX_PAGES = 10;

/** One stale cell whose author is asked for: a field of the Risk, or (with `controlId`) of its implementation of that control. */
export type FieldChangeCell = Readonly<{ riskId: string; field: string; controlId?: string | null }>;

/** The key of a cell in latestFieldChangeAuthors' answer: the field, or for a control cell the control and the field. */
export function fieldChangeKey(field: string, controlId?: string | null): string {
  return controlId ? `${controlId}:${field}` : field;
}

/**
 * Phase 18 (D-14; RiskCellConflict): per Risk and cell, the newest history row whose `changes` names the field, as
 * who made it and when; a cell no row names is absent. A control cell matches only a row of that control's
 * implementation (`changes.control`; 18-REVIEW BB-05), and each Risk is asked only for its own cells. It reads the rows
 * newest first (`occurredAt` then id, both descending), a page at a time until every asked cell is found, the history
 * ends or FIELD_CHANGE_MAX_PAGES pages are read, inside the caller's transaction when there is one (the document
 * service joins it). It is narrative only: no gate reads it, and it decides nothing.
 */
export async function latestFieldChangeAuthors(
  strapi: unknown,
  input: { cells: readonly FieldChangeCell[] },
): Promise<Map<string, Map<string, FieldChangeAuthor>>> {
  const result = new Map<string, Map<string, FieldChangeAuthor>>();
  const wantedByRisk = new Map<string, Set<string>>();
  for (const cell of input.cells) {
    if (!isDocumentId(cell.riskId)) continue;
    wantedByRisk.set(cell.riskId, (wantedByRisk.get(cell.riskId) ?? new Set<string>()).add(fieldChangeKey(cell.field, cell.controlId)));
  }
  const riskIds = [...wantedByRisk.keys()];
  if (riskIds.length === 0) return result;
  const found = new Map<string, Map<string, { actorId: string | null; changedAt: string | null }>>();
  const complete = () => riskIds.every((riskId) => (found.get(riskId)?.size ?? 0) === wantedByRisk.get(riskId)?.size);
  const history = documents(strapi);
  for (let page = 0, start = 0; !complete() && page < FIELD_CHANGE_MAX_PAGES; page += 1, start += FIELD_CHANGE_PAGE) {
    const rows = await history.findMany({
      filters: { risk: { documentId: { $in: riskIds } } },
      fields: ["occurredAt", "changes"],
      populate: { actor: { fields: ["documentId"] }, risk: { fields: ["documentId"] } },
      sort: ["occurredAt:desc", "id:desc"],
      start,
      limit: FIELD_CHANGE_PAGE,
    });
    for (const row of rows) {
      const riskId = relationId(row.risk);
      if (!riskId) continue;
      const wanted = wantedByRisk.get(riskId);
      if (!wanted) continue;
      const changes = parseRiskHistoryChanges(row.changes);
      for (const change of changes?.fields ?? []) {
        const key = fieldChangeKey(change.field, changes?.control?.documentId);
        if (!wanted.has(key)) continue;
        const byField = found.get(riskId) ?? new Map<string, { actorId: string | null; changedAt: string | null }>();
        if (!byField.has(key)) byField.set(key, { actorId: relationId(row.actor), changedAt: instant(row.occurredAt) });
        found.set(riskId, byField);
      }
    }
    if (rows.length < FIELD_CHANGE_PAGE) break;
  }
  const actorIds = [...found.values()].flatMap((byField) => [...byField.values()].map((entry) => entry.actorId)).filter(isDocumentId);
  const people = await resolvePeople(strapi as RequestPeopleStrapi, actorIds);
  for (const [riskId, byField] of found) {
    result.set(riskId, new Map([...byField].map(([field, entry]) => [field, {
      changedBy: entry.actorId ? people.get(entry.actorId) ?? null : null,
      changedAt: entry.changedAt,
    }])));
  }
  return result;
}
