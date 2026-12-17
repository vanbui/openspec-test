import type { Knex } from "knex";

import { isReleasedAssessment, type ReadableAssessment } from "./released-assessment-read";
import { deriveAssessmentStage, participantsOf, participationOf, type AssessmentStage, type ParticipantPart, type ParticipationFacts } from "../../../csrm/assessment-participation";
import { ASSESSMENT_AI_FIELDS, parseAssessmentAiProvenance, parseRiskAiProvenance, projectAssessmentAiProvenance, projectRiskAiProvenance, proposedFieldsOf, type AiProvenanceLookups } from "../../../csrm/ai/ai-provenance";
import { loadAiInputsChanged, type AiInputsChanged, type AiInputsSignalStrapi } from "../../../csrm/ai/ai-inputs-signal";
import type { RequestSummaryFacts } from "../../csrm-assessment-request/services/request-summary-facts";
import { isActiveRisk } from "../../../csrm/active-risk";
import { executiveApproverRequired, publishedRiskScale, riskAppetite, RISK_RATINGS } from "../../../csrm/risk-scale";
import type { PeopleSearchSecurityEventReason } from "../../../csrm/audit/security-event-log";
import { projectAcceptanceRound, projectDecisionOutlook, projectParticipantAcceptanceRound, projectRiskDecisionBlock, projectViewerActs } from "./acceptance-projection";
import type { AcceptanceReadFacts, AnalystAcceptanceDetail } from "./acceptance-rounds";
import type { ProjectedReadiness } from "../../../csrm/acceptance/readiness";
import type { ContestPointStatus } from "../../../csrm/contest-point-status";
import type { AssessmentEditability } from "./assessment-workflow";
import { answerDecision, raiseDecision, sendBackDecision, type ContestDecision, type ContestRefusalReason } from "../../../csrm/contest-rules";
import { ASSESSMENT_TARGET_FIELDS, CONTROL_IMPLEMENTATION_TARGET_COVERS, RISK_TARGET_FIELDS, type ContestTargetField } from "../../../csrm/contest-targets";

type RecordValue = Record<string, unknown>;

type AssessmentAuthorizationState = {
  csrmAuthorization?: {
    assessmentRequestActor?: "requestor" | "analyst";
    assessmentOwnerCollectionScope?: "own";
    assessmentOwnerDocumentId?: string;
  };
};

export class AssessmentScopeError extends Error {
  constructor(public readonly status: 400 | 403, message = "CSRM assessment access is denied.") {
    super(message);
    this.name = "AssessmentScopeError";
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function projectUser(value: unknown): RecordValue | null {
  if (!isRecord(value) || typeof value.documentId !== "string" || typeof value.displayName !== "string") return null;
  return { documentId: value.documentId, displayName: value.displayName };
}

export function assertAnalystAssessmentScope(state: unknown): void {
  if (!isRecord(state)
    || (state as AssessmentAuthorizationState).csrmAuthorization?.assessmentRequestActor !== "analyst") {
    throw new AssessmentScopeError(403);
  }
}

export function assertRequestorAssessmentScope(state: unknown): void {
  if (!isRecord(state)
    || (state as AssessmentAuthorizationState).csrmAuthorization?.assessmentRequestActor !== "requestor") {
    throw new AssessmentScopeError(403);
  }
}

export function assessmentOwnerCollectionDocumentId(state: unknown): string {
  const authorization = isRecord(state)
    ? (state as AssessmentAuthorizationState).csrmAuthorization
    : undefined;
  if (authorization?.assessmentOwnerCollectionScope !== "own"
    || typeof authorization.assessmentOwnerDocumentId !== "string"
    || authorization.assessmentOwnerDocumentId.length === 0) {
    throw new AssessmentScopeError(403);
  }
  return authorization.assessmentOwnerDocumentId;
}

export function assertClosedAssessmentQuery(query: unknown): void {
  if (!isRecord(query) || Object.keys(query).length > 0) {
    throw new AssessmentScopeError(400, "CSRM assessment query is invalid.");
  }
}

export type AssessmentPagination = { page: number; pageSize: number };
/*
 * The complete assessment-status vocabulary of the CSRM datamodel. Every status,
 * closed included, is within the analyst assessment scope: its unfiltered
 * collection adds no status predicate of its own, and an analyst may read any
 * assessment. The approved filter presents Released records, so it requires
 * the complete release triple also counted by throughput reports. My risk
 * assessments (Phase 17 D-28, assessment-participation-repository.ts) shares
 * these values, always inside its participant scope, so there a status can
 * narrow the scope but never widen it.
 */
const ASSESSMENT_STATUSES = ["draft", "in-review", "approved", "closed"] as const;

/*
 * Phase 17.1 (UI-D14): `filters` is a shared key: the analyst list and its export read `filters[peer]` from it
 * (assessmentCollectionFilters), and My risk assessments its own three (parseMyRiskAssessmentFilters); each list refuses
 * any other member.
 */
const COLLECTION_KEYS = ["q", "status", "overallRating", "approvedFrom", "approvedTo", "filters", "sort", "page", "pageSize"];
/* D-02 item 2: the overall rating filter's closed vocabulary, the AssessmentRating ladder. */
const OVERALL_RATINGS = ["Low", "Moderate", "High", "Critical"] as const;

/** Phase 20 (D-22): the analyst list's request scope keys, through the assessment's request. */
const ANALYST_SCOPE_KEYS = ["assessmentType", "division", "businessUnit"] as const;
const ANALYST_ASSESSMENT_TYPES = ["Project", "BAU", "Other"] as const;

function scopeText(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.trim().length < 1 || value.trim().length > 200) {
    throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  }
  return value.trim();
}

/**
 * Phase 20 (D-22; 20-review BA-04; security audit S2-U-2): the stored spellings of the list's division and business
 * unit, each the distinct values whose trim and case-fold equal the asked value, as the queue, the register and the
 * reports match them (`LOWER(TRIM(col)) = ?`); read before the list or its export as peerAskedIds is. Undefined when
 * the query asks for neither or asks for an invalid one (its parser refuses it). Stored values are not trimmed on every
 * write path, so a Document Service `$eqi` would miss " Finance". The list then matches the request's column against
 * these spellings, so its bound parameters number the distinct spellings, never the matching requests, and never more
 * than SCOPE_SPELLING_BATCH (the pilot's ruling D-2: beyond it, `requestIds`).
 */
export type ScopeSpellings = Readonly<{
  division?: readonly string[];
  businessUnit?: readonly string[];
  /**
   * The pilot's ruling D-2 on S2-U-2 (2026-12-03): division and business unit are free text, so their spellings are an
   * open set. Where the asked spellings together number more than SCOPE_SPELLING_BATCH, these are the documentIds of the
   * requests they match, read SCOPE_SPELLING_BATCH spellings a statement, and the list matches them in memory while it
   * walks its own order (walkScopedAssessmentIds); no statement then binds more than SCOPE_SPELLING_BATCH spellings.
   */
  requestIds?: ReadonlySet<string>;
}>;

/** The most stored spellings one statement binds (the pilot's ruling D-2 on S2-U-2): my risks' READ_BATCH. */
export const SCOPE_SPELLING_BATCH = 200;

/** The requests whose `column` is one of `values`, read SCOPE_SPELLING_BATCH values a statement. */
async function requestIdsSpelled(connection: Knex, column: "division" | "business_unit", values: readonly string[]): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let start = 0; start < values.length; start += SCOPE_SPELLING_BATCH) {
    const rows = await connection("csrm_assessment_requests").distinct("document_id as id")
      .whereIn(column, values.slice(start, start + SCOPE_SPELLING_BATCH)) as Array<{ id: unknown }>;
    for (const row of rows) if (typeof row.id === "string") ids.add(row.id);
  }
  return ids;
}

export async function loadScopeSpellings(connection: Knex, query: unknown): Promise<ScopeSpellings | undefined> {
  if (!isRecord(query)) return undefined;
  let division: string | undefined;
  let businessUnit: string | undefined;
  try {
    division = scopeText(query.division);
    businessUnit = scopeText(query.businessUnit);
  } catch (error) {
    if (error instanceof AssessmentScopeError) return undefined;
    throw error;
  }
  if (division === undefined && businessUnit === undefined) return undefined;
  const spellings = async (column: "division" | "business_unit", value: string): Promise<string[]> => {
    const rows = await connection("csrm_assessment_requests as rq").distinct(`rq.${column} as value`)
      .whereRaw(`LOWER(TRIM(rq.${column})) = ?`, [value.toLowerCase()]) as Array<{ value: unknown }>;
    return rows.map((row) => String(row.value));
  };
  const resolved = {
    ...(division === undefined ? {} : { division: await spellings("division", division) }),
    ...(businessUnit === undefined ? {} : { businessUnit: await spellings("business_unit", businessUnit) }),
  };
  // Ruling D-2: within the bound, the list filters on the spellings themselves, in one statement as before.
  if ((resolved.division?.length ?? 0) + (resolved.businessUnit?.length ?? 0) <= SCOPE_SPELLING_BATCH) return resolved;
  let requestIds: Set<string> | undefined;
  for (const [column, values] of [["division", resolved.division], ["business_unit", resolved.businessUnit]] as const) {
    if (values === undefined) continue;
    const spelled = await requestIdsSpelled(connection, column, values);
    requestIds = requestIds === undefined ? spelled : new Set([...requestIds].filter((id) => spelled.has(id)));
  }
  return { ...resolved, requestIds: requestIds ?? new Set() };
}

/** Whether a read assessment's request is one of the scope's requests (ruling D-2). */
export function requestInScope(document: unknown, requestIds: ReadonlySet<string>): boolean {
  if (!isRecord(document) || !isRecord(document.assessmentRequest)) return false;
  const id = document.assessmentRequest.documentId;
  return typeof id === "string" && requestIds.has(id);
}

/** The most assessments one step of walkScopedAssessmentIds reads, as my risks' READ_BATCH. */
const SCOPE_WALK_BATCH = 200;
/** The list's sortable fields with the id: read with the id, so every database orders by selected columns. */
const LIST_ORDER_FIELDS = ["documentId", "generatedDate", "approvalDate", "assessmentNumber", "assessmentStatus"] as const;

type AssessmentReader = { findMany: (query: RecordValue) => Promise<RecordValue[]> };

/**
 * Ruling D-2 on S2-U-2: the list beyond SCOPE_SPELLING_BATCH spellings. It walks the list's own filters (every one but
 * the division and business unit) in the list's own order, SCOPE_WALK_BATCH assessments a step, and keeps those whose
 * request is one of `requestIds`: their total, and the documentIds at [start, start + limit) in that order. The order
 * ends with the unique assessment number, so the steps neither skip nor repeat a row. The database orders every row, so
 * the page and the export read exactly as the one-statement filter reads them; no statement binds a spelling or a
 * request id.
 */
export async function walkScopedAssessmentIds(documents: AssessmentReader, input: {
  filters: RecordValue; sort: readonly string[]; requestIds: ReadonlySet<string>; start: number; limit: number;
}): Promise<{ ids: string[]; total: number }> {
  const ids: string[] = [];
  let total = 0;
  for (let offset = 0; ; offset += SCOPE_WALK_BATCH) {
    const rows = await documents.findMany({
      filters: structuredClone(input.filters),
      fields: [...LIST_ORDER_FIELDS],
      populate: { assessmentRequest: { fields: ["documentId"] } },
      sort: [...input.sort],
      start: offset,
      limit: SCOPE_WALK_BATCH,
    });
    for (const row of rows) {
      if (!requestInScope(row, input.requestIds)) continue;
      if (total >= input.start && ids.length < input.limit && typeof row.documentId === "string") ids.push(row.documentId);
      total += 1;
    }
    if (rows.length < SCOPE_WALK_BATCH) return { ids, total };
  }
}

/**
 * The analyst list's page and total (D-02 item 2): one filtered read and one count, or, beyond SCOPE_SPELLING_BATCH
 * spellings (ruling D-2), the walk's page hydrated within the same filters and kept in the walk's order.
 */
export async function readAssessmentCollectionPage(
  documents: AssessmentReader & { count: (query: RecordValue) => Promise<number> },
  built: ReturnType<typeof buildAssessmentCollectionQuery>,
): Promise<{ found: RecordValue[]; total: number }> {
  const { dataQuery, countQuery, scopeRequestIds } = built;
  if (scopeRequestIds === undefined) {
    const [found, total] = await Promise.all([documents.findMany(dataQuery), documents.count(countQuery)]);
    return { found, total };
  }
  const { ids, total } = await walkScopedAssessmentIds(documents, {
    filters: countQuery.filters, sort: dataQuery.sort, requestIds: scopeRequestIds, start: dataQuery.start, limit: dataQuery.limit,
  });
  if (ids.length === 0) return { found: [], total };
  const hydrated = await documents.findMany({
    filters: { $and: [structuredClone(countQuery.filters), { documentId: { $in: ids } }] },
    populate: structuredClone(dataQuery.populate),
    limit: ids.length,
  });
  const byId = new Map<unknown, RecordValue>(hydrated.filter((document) => requestInScope(document, scopeRequestIds)).map((document) => [document.documentId, document]));
  // A row that left the filters between the walk and this read is not shown, as the export's hydrate drops it (BE1-10).
  return { found: ids.flatMap((id) => { const document = byId.get(id); return document ? [document] : []; }), total };
}

/**
 * Phase 20 (D-22): the analyst list's type (`none`: unset or off the vocabulary), division and business unit, each a
 * predicate on the assessment's request that only narrows. Division and business unit match exactly after trim and
 * case-fold, through the stored spellings loadScopeSpellings resolved (20-review BA-04; security audit S2-U-2).
 */
function requestScopePredicates(query: RecordValue, scopeSpellings?: ScopeSpellings): RecordValue[] {
  const type = query.assessmentType;
  if (type !== undefined && (typeof type !== "string" || ![...ANALYST_ASSESSMENT_TYPES, "none"].includes(type))) {
    throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  }
  const division = scopeText(query.division);
  const businessUnit = scopeText(query.businessUnit);
  const predicates: RecordValue[] = [];
  if (type === "none") {
    predicates.push({ $or: [
      { assessmentRequest: { assessmentType: { $null: true } } },
      { assessmentRequest: { assessmentType: { $notIn: [...ANALYST_ASSESSMENT_TYPES] } } },
    ] });
  } else if (type !== undefined) {
    predicates.push({ assessmentRequest: { assessmentType: { $eq: type } } });
  }
  for (const [field, asked] of [["division", division], ["businessUnit", businessUnit]] as const) {
    if (asked === undefined) continue;
    const spellings = scopeSpellings?.[field];
    if (spellings === undefined) throw new TypeError("CSRM assessment scope filter was not resolved.");
    // No stored spelling matches: a documentId is never null, so the list is empty.
    if (spellings.length === 0) predicates.push({ documentId: { $null: true } });
    // Ruling D-2: beyond SCOPE_SPELLING_BATCH spellings the read matches the resolved requests (walkScopedAssessmentIds).
    else if (scopeSpellings?.requestIds === undefined) predicates.push({ assessmentRequest: { [field]: { $in: [...spellings] } } });
  }
  return predicates;
}

function assertCollectionKeys(query: RecordValue, extraKeys: readonly string[] = []): void {
  if (Object.keys(query).some((key) => !COLLECTION_KEYS.includes(key) && !extraKeys.includes(key))) {
    throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  }
}

function collectionRating(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !OVERALL_RATINGS.includes(value as typeof OVERALL_RATINGS[number])) {
    throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  }
  return value;
}

const DAY_MS = 86_400_000;

/** A YYYY-MM-DD calendar date that exists, as the UTC midnight it starts; anything else is a 400. */
function collectionDate(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  }
  const start = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== value) {
    throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  }
  return start;
}

/**
 * D-02 item 2: the released date range compares the approval instant's UTC date, both ends inclusive, so the range
 * is [from at 00:00 UTC, the day after to at 00:00 UTC). A range whose start follows its end is a 400.
 */
function approvalDatePredicates(from: unknown, to: unknown): RecordValue[] {
  const start = collectionDate(from);
  const end = collectionDate(to);
  if (start !== undefined && end !== undefined && start > end) {
    throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  }
  return [
    ...(start !== undefined ? [{ approvalDate: { $gte: new Date(start).toISOString() } }] : []),
    ...(end !== undefined ? [{ approvalDate: { $lt: new Date(end + DAY_MS).toISOString() } }] : []),
  ];
}

/**
 * The values of the filters both assessment lists share, each validated as the analyst list validates it: the search
 * term, the status, the overall rating and the release range, whose bounds are the UTC instants the range covers
 * ([from at 00:00 UTC, the day after to at 00:00 UTC)). A refusal is the list's 400. Phase 17 (D-28): My risk
 * assessments reads them through its own repository (assessment-participation-repository.ts).
 */
export type AssessmentCollectionValues = {
  readonly q: string | undefined;
  readonly status: (typeof ASSESSMENT_STATUSES)[number] | undefined;
  readonly overallRating: string | undefined;
  readonly approvedFrom: string | undefined;
  readonly approvedTo: string | undefined;
  readonly approvedFromInstant: Date | undefined;
  readonly approvedBeforeInstant: Date | undefined;
};

export function parseAssessmentCollectionValues(query: RecordValue): AssessmentCollectionValues {
  const q = collectionText(query.q);
  const overallRating = collectionRating(query.overallRating);
  if (query.status !== undefined && (typeof query.status !== "string" || !ASSESSMENT_STATUSES.includes(query.status as typeof ASSESSMENT_STATUSES[number]))) {
    throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  }
  const start = collectionDate(query.approvedFrom);
  const end = collectionDate(query.approvedTo);
  if (start !== undefined && end !== undefined && start > end) {
    throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  }
  return {
    q,
    status: query.status as (typeof ASSESSMENT_STATUSES)[number] | undefined,
    overallRating,
    // collectionDate has proven each an existing YYYY-MM-DD date.
    approvedFrom: query.approvedFrom as string | undefined,
    approvedTo: query.approvedTo as string | undefined,
    approvedFromInstant: start === undefined ? undefined : new Date(start),
    approvedBeforeInstant: end === undefined ? undefined : new Date(end + DAY_MS),
  };
}

/** A list's keys: the shared collection keys and the list's own `extraKeys`; any other key is the list's 400. */
export function assertAssessmentCollectionKeys(query: RecordValue, extraKeys: readonly string[] = []): void {
  assertCollectionKeys(query, extraKeys);
}

/** A list's page and page size (1 to 100, 25 by default); anything else is the list's 400. */
export function parseAssessmentCollectionPage(query: RecordValue): AssessmentPagination {
  return { page: collectionInteger(query.page, 1, 1_000_000), pageSize: collectionInteger(query.pageSize, 25, 100) };
}

/** A list's order: the chosen sort field and direction, then the assessment number; anything else is the list's 400. */
export function parseAssessmentCollectionSort(value: unknown): string[] {
  return collectionSort(value);
}

function collectionInteger(value: unknown, fallback: number, maximum: number): number {
  if (value === undefined) return fallback;
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  return parsed;
}

function collectionText(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > 200) throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  // An empty or blank term is the absence of a search, not a malformed one. A
  // browser submitting an empty search box must not read as a bad request.
  return value.trim() || undefined;
}

function collectionSort(value: unknown): string[] {
  if (value === undefined) return ["generatedDate:desc", "assessmentNumber:asc"];
  if (typeof value !== "string") throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  const [field, direction = "asc", extra] = value.split(":");
  if (extra !== undefined || !["generatedDate", "approvalDate", "assessmentNumber", "assessmentStatus"].includes(field)
    || !["asc", "desc"].includes(direction)) throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  return [`${field}:${direction}`, "assessmentNumber:asc"];
}

/**
 * Phase 17.1 (UI-D14; D-50): the analyst list's `filters[peer]`, closed to `me`: the assessments whose peer approval is
 * asked of the viewer and not yet given. A `filters` object with any other member or value is a 400; absent reads every
 * assessment. My risk assessments reads its own `filters` members and never this one.
 */
export function parseAnalystPeerFilter(query: RecordValue): "me" | undefined {
  return parseAnalystListFilters(query).peer;
}

/** The analyst list's closed `filters` members (Phase 17.1's peer; Phase 17.2's contestPoints and assigned). */
export type AnalystListFilters = { peer: "me" | undefined; contestPoints: "open" | undefined; assigned: "me" | undefined };

const ANALYST_LIST_FILTERS: Readonly<Record<keyof AnalystListFilters, string>> = Object.freeze({ peer: "me", contestPoints: "open", assigned: "me" });

/**
 * The analyst list's `filters`, closed (Phase 17.1 UI-D14; Phase 17.2 D-16, X-10, 17.2-PLAN-CHECK rulings 15 and 21):
 * `peer` and `assigned` to `me`, `contestPoints` to `open`. Any other member, any other value, a repeated parameter (an
 * array) or an operator object (an object) is a 400; absent reads every assessment. The list and its export read their
 * filters through this one parser, so they share one 400.
 */
export function parseAnalystListFilters(query: RecordValue): AnalystListFilters {
  const parsed: AnalystListFilters = { peer: undefined, contestPoints: undefined, assigned: undefined };
  const own = query.filters;
  if (own === undefined) return parsed;
  if (!isRecord(own) || Object.keys(own).some((key) => !Object.prototype.hasOwnProperty.call(ANALYST_LIST_FILTERS, key))) throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  for (const key of Object.keys(ANALYST_LIST_FILTERS) as Array<keyof AnalystListFilters>) {
    if (own[key] === undefined) continue;
    if (own[key] !== ANALYST_LIST_FILTERS[key]) throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
    (parsed as Record<string, string>)[key] = ANALYST_LIST_FILTERS[key];
  }
  return parsed;
}

/** The analyst viewer's IdamBox User documentId, as the identity middleware resolved it (never a query value). */
export function analystViewerDocumentId(state: unknown): string {
  assertAnalystAssessmentScope(state);
  const identity = isRecord(state) && isRecord(state.idamboxUser) ? state.idamboxUser : null;
  if (!identity || typeof identity.documentId !== "string" || identity.documentId.length === 0) throw new AssessmentScopeError(403);
  return identity.documentId;
}

/** The parsed filters both assessment lists and their exports share, with the scope's own predicate composed in. */
type AssessmentCollectionFilters = {
  readonly filters: RecordValue;
  /**
   * Ruling D-2 on S2-U-2: the requests the division and business unit match, where their spellings exceed
   * SCOPE_SPELLING_BATCH. `filters` then holds every other filter, and a read must keep only these requests'
   * assessments (readAssessmentCollectionPage, walkScopedAssessmentIds, requestInScope).
   */
  readonly scopeRequestIds: ReadonlySet<string> | undefined;
  /** Phase 17.1 (UI-D14): `filters[peer]=me`, whose assessments the caller resolved (peerApprovalsAskedOf). */
  readonly peer: "me" | undefined;
  /** Phase 17.2 (D-16): `filters[contestPoints]=open`, whose assessments the caller resolved (loadOpenContestPointAssessmentIds). */
  readonly contestPoints: "open" | undefined;
  /** Phase 17.2 (ruling 15): `filters[assigned]=me`, the assessments whose request's assigned analyst is the viewer. */
  readonly assigned: "me" | undefined;
  readonly q: string | undefined;
  readonly status: string | undefined;
  readonly overallRating: string | undefined;
  readonly approvedFrom: string | undefined;
  readonly approvedTo: string | undefined;
  /** Phase 20 (D-22): the request scope values, trimmed. */
  readonly assessmentType: string | undefined;
  readonly division: string | undefined;
  readonly businessUnit: string | undefined;
};

/**
 * `peerAskedIds` are the documentIds of the assessments whose peer approval is asked of the viewer (assessment-review.ts's
 * peerApprovalsAskedOf), which the caller reads before the list when `filters[peer]=me`; the filter then matches exactly
 * those, so the list, its count and its export agree.
 */
function assessmentCollectionFilters(query: RecordValue, state: unknown, peerAskedIds?: readonly string[], openPointAssessmentIds?: readonly string[], scopeSpellings?: ScopeSpellings): AssessmentCollectionFilters {
  const { q, overallRating } = parseAssessmentCollectionValues(query);
  const { peer, contestPoints, assigned } = parseAnalystListFilters(query);
  // D-02 item 2: q matches the number, the summary or the request's title.
  const predicates: RecordValue[] = [
    ...(q ? [{ $or: [
      { assessmentNumber: { $containsi: q } },
      { summary: { $containsi: q } },
      { assessmentRequest: { title: { $containsi: q } } },
    ] }] : []),
    ...(query.status ? [{ assessmentStatus: { $eq: query.status } }] : []),
    ...(overallRating ? [{ overallRating: { $eq: overallRating } }] : []),
    ...approvalDatePredicates(query.approvedFrom, query.approvedTo),
    ...requestScopePredicates(query, scopeSpellings),
  ];
  assertAnalystAssessmentScope(state);
  // The UI calls approved "Released". Match the report's complete release
  // triple, excluding dated legacy approvals without an approver. Partial
  // records remain available in the analyst's unfiltered review collection.
  if (query.status === "approved") {
    predicates.push({ approvalDate: { $notNull: true }, approvedBy: { documentId: { $notNull: true } } });
  }
  if (peer === "me") {
    if (peerAskedIds === undefined) throw new TypeError("CSRM assessment peer filter was not resolved.");
    // No ask stands: a documentId is never null, so the list is empty.
    predicates.push(peerAskedIds.length > 0 ? { documentId: { $in: [...peerAskedIds] } } : { documentId: { $null: true } });
  }
  // Phase 17.2 (D-16; X-10): the assessments with an open contest point, as the caller resolved them.
  if (contestPoints === "open") {
    if (openPointAssessmentIds === undefined) throw new TypeError("CSRM assessment contest points filter was not resolved.");
    predicates.push(openPointAssessmentIds.length > 0 ? { documentId: { $in: [...openPointAssessmentIds] } } : { documentId: { $null: true } });
  }
  // Phase 17.2 (ruling 15): the viewer is the resolved IdamBox User, never a query value, read only when asked.
  if (assigned === "me") predicates.push({ assessmentRequest: { assignedAnalyst: { documentId: { $eq: analystViewerDocumentId(state) } } } });
  return {
    filters: predicates.length === 1 ? predicates[0] : { $and: predicates },
    scopeRequestIds: scopeSpellings?.requestIds,
    peer,
    contestPoints,
    assigned,
    q,
    status: query.status as string | undefined,
    overallRating,
    // approvalDatePredicates has proven each an existing YYYY-MM-DD date.
    approvedFrom: query.approvedFrom as string | undefined,
    approvedTo: query.approvedTo as string | undefined,
    assessmentType: query.assessmentType as string | undefined,
    division: scopeText(query.division),
    businessUnit: scopeText(query.businessUnit),
  };
}

/** The analyst list's populate. Phase 17 (D-28): My risk assessments has its own, which never loads the generator (D-23). */
function collectionPopulate(): RecordValue {
  return { assessmentRequest: { populate: { requestor: true } }, generatedBy: true, reviewedBy: true, approvedBy: true };
}

/**
 * The analyst Risk assessments list's query (D-02 item 2). Phase 17 (D-28): My risk assessments reads its own repository.
 * Phase 17.1 (UI-D14): `peerAskedIds` resolves `filters[peer]=me` (assessmentCollectionFilters).
 */
export function buildAssessmentCollectionQuery(query: unknown, state: unknown, peerAskedIds?: readonly string[], openPointAssessmentIds?: readonly string[], scopeSpellings?: ScopeSpellings): {
  dataQuery: { filters: RecordValue; populate: RecordValue; sort: string[]; start: number; limit: number };
  countQuery: { filters: RecordValue };
  pagination: AssessmentPagination;
  /** Ruling D-2: set beyond SCOPE_SPELLING_BATCH spellings; read the list through readAssessmentCollectionPage. */
  scopeRequestIds: ReadonlySet<string> | undefined;
} {
  if (!isRecord(query)) throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  assertCollectionKeys(query, ANALYST_SCOPE_KEYS);
  const page = collectionInteger(query.page, 1, 1_000_000);
  const pageSize = collectionInteger(query.pageSize, 25, 100);
  const { filters, scopeRequestIds } = assessmentCollectionFilters(query, state, peerAskedIds, openPointAssessmentIds, scopeSpellings);
  const countQuery = { filters };
  return {
    scopeRequestIds,
    countQuery,
    dataQuery: {
      ...countQuery,
      populate: collectionPopulate(),
      sort: collectionSort(query.sort),
      start: (page - 1) * pageSize,
      limit: pageSize,
    },
    pagination: { page, pageSize },
  };
}

/** A list's parsed export query (19-10; D-04, D-05): its filters and order, never a page. */
export type AssessmentExportQuery = AssessmentCollectionFilters & {
  /** The list's own count query: its filters, in its scope. */
  readonly countQuery: RecordValue;
  /** The list's order: the chosen sort, then the assessment number. */
  readonly sort: readonly string[];
  /** The list's own populate, for hydration. */
  readonly populate: RecordValue;
};

/**
 * Phase 19 (D-04, D-05): an assessment list's export query, parsed exactly as the list parses its own (the same keys,
 * values, scope and order) except that a page or pageSize is refused, because an export holds the list whole. A
 * refusal is the list's AssessmentScopeError: 400 for the query, 403 for the scope.
 */
export function buildAssessmentExportQuery(query: unknown, state: unknown, peerAskedIds?: readonly string[], openPointAssessmentIds?: readonly string[], scopeSpellings?: ScopeSpellings): AssessmentExportQuery {
  if (!isRecord(query)) throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  assertCollectionKeys(query, ANALYST_SCOPE_KEYS);
  if (query.page !== undefined || query.pageSize !== undefined) throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
  const parsed = assessmentCollectionFilters(query, state, peerAskedIds, openPointAssessmentIds, scopeSpellings);
  return { ...parsed, countQuery: { filters: parsed.filters }, sort: collectionSort(query.sort), populate: collectionPopulate() };
}

export const ASSESSMENT_DETAIL_QUERY = {
  populate: {
    assessmentRequest: true,
    generatedBy: true,
    reviewedBy: true,
    approvedBy: true,
  },
} as const;

export const MAX_ASSESSMENT_RISKS = 1_000;
export const MAX_ASSESSMENT_OWNER_LABELS = 2_000;

/** The Low to Critical residual rating ladder, lowest first: a rating's rank is its index plus one. */
export const RESIDUAL_RATING_LADDER = ["Low", "Moderate", "High", "Critical"] as const;
export type ResidualRating = typeof RESIDUAL_RATING_LADDER[number];

/**
 * D-31: an assessment's Risk count and the highest residual rating among its Risks, read by one grouped
 * aggregate over a page of assessments. A Risk with no residual rating, or one off the ladder, counts but
 * never rates, so an assessment with no rated Risk has a null rating.
 */
export type AssessmentRiskSummary = { riskCount: number; highestResidualRating: ResidualRating | null };

const REQUEST_TITLE_MAX_LENGTH = 255;

/** The populated request's title within the contract's 1-255 bounds; a missing or blank title reads null. */
function projectRequestTitle(value: unknown): string | null {
  if (!isRecord(value) || typeof value.title !== "string") return null;
  const { title } = value;
  return title.trim().length > 0 && title.length <= REQUEST_TITLE_MAX_LENGTH ? title : null;
}

/* The fields both assessment lists' items share (D-02 item 2; Phase 17 D-06). */
function assessmentSummaryFields(document: RecordValue, riskSummary: AssessmentRiskSummary | undefined, stage: AssessmentStage): RecordValue {
  return {
    documentId: document.documentId,
    assessmentNumber: document.assessmentNumber,
    assessmentStatus: document.assessmentStatus,
    summary: document.summary ?? null,
    overallRating: document.overallRating ?? null,
    generatedDate: document.generatedDate ?? null,
    generatedBy: projectUser(document.generatedBy),
    approvalDate: document.approvalDate ?? null,
    requestTitle: projectRequestTitle(document.assessmentRequest),
    riskCount: riskSummary?.riskCount ?? 0,
    highestResidualRating: riskSummary?.highestResidualRating ?? null,
    stage,
  };
}

/**
 * D-02 item 2: the analyst list item (AssessmentSummary), its request title and its Risk summary included. Phase 17
 * (D-06): with the assessment's derived stage, which the caller reads for the page (assessmentStagesFor). Phase 17.1
 * (UI-D14): with readyToReleaseAndClose, an open acceptance round with every active risk decided
 * (readyToReleaseAndCloseIds), the caption fact of the list's Status cell.
 */
export function projectAssessmentSummary(document: RecordValue, riskSummary: AssessmentRiskSummary | undefined, stage: AssessmentStage, readyToReleaseAndClose: boolean, openContestPointCount = 0): RecordValue {
  // Phase 17.2 (17.2-07; D-16): with the assessment's open contest points (loadContestPointListCounts).
  const request = isRecord(document.assessmentRequest) ? document.assessmentRequest : null;
  const type = request && typeof request.assessmentType === "string" && (ANALYST_ASSESSMENT_TYPES as readonly string[]).includes(request.assessmentType)
    ? request.assessmentType : null;
  return {
    ...assessmentSummaryFields(document, riskSummary, stage), readyToReleaseAndClose, openContestPointCount,
    // Phase 20 (D-22): through the request.
    assessmentType: type,
    division: request && typeof request.division === "string" ? request.division : null,
    businessUnit: request && typeof request.businessUnit === "string" ? request.businessUnit : null,
  };
}

/** Phase 17 (D-28; RD-B1): the viewer's own facts on one My risk assessments item. */
export type MyRiskAssessmentFacts = {
  readonly stage: AssessmentStage;
  readonly parts: readonly ParticipantPart[];
  readonly ownRiskCount: number;
  readonly roundNumber: number | null;
  readonly awaitingYourResponse: boolean;
  readonly roundOpenedAt: string | null;
  readonly yourResponseDraft: boolean;
  /** Phase 17.1 (D-50; UI-D13): the viewer's pending acts in the open acceptance round (loadPendingAcceptanceActs). */
  readonly pendingActs: { readonly decide: number; readonly approve: number };
  /** Phase 17.2 (ruling 7): of the decide acts, those on risks whose earlier decision by the viewer was voided. */
  readonly pendingRedecideCount?: number;
  /** Phase 17.2 (D-16): the assessment's open contest points, and the viewer's own answered ones. */
  readonly openContestPointCount?: number;
  readonly viewerAnsweredPointCount?: number;
  /** Phase 17.2 (ruling 7): the open acceptance round, its number and when it was submitted; null when none is open. */
  readonly acceptanceRound?: { readonly number: number; readonly submittedAt: string | null } | null;
  /** Phase 17.2 (ruling 7): how many of the assessment's non-withdrawn risks name the viewer executive approver. */
  readonly executiveApproverRiskCount?: number;
};

/**
 * My risk assessments' item (MyRiskAssessmentSummary; Phase 17 D-28): the shared AssessmentSummary with its stage, whose
 * generatedBy is served as null (D-23, WR-304, D10: only the analyst list's "Draft initiated by" names who generated a
 * draft), and the viewer's parts, owned Risks, round and awaited response. Its highestResidualRating is null until the
 * assessment is released (17-REVIEW BA-02; D-26): between rounds a Risk being prepared may hold an AI-proposed residual
 * rating the Risks read masks, and the list and its export show ratings only once released.
 */
export function projectMyRiskAssessmentSummary(document: RecordValue, riskSummary: AssessmentRiskSummary | undefined, facts: MyRiskAssessmentFacts): RecordValue {
  // Open item 2: the assessment's own AI values a participant may not read yet are null (unconfirmedAssessmentFields).
  const summary = withoutFields(assessmentSummaryFields(document, riskSummary, facts.stage), unconfirmedAssessmentFields(document, facts.stage));
  return {
    ...summary,
    highestResidualRating: facts.stage === "released" ? summary.highestResidualRating : null,
    generatedBy: null,
    parts: [...facts.parts],
    ownRiskCount: facts.ownRiskCount,
    roundNumber: facts.roundNumber,
    awaitingYourResponse: facts.awaitingYourResponse,
    roundOpenedAt: facts.roundOpenedAt,
    yourResponseDraft: facts.yourResponseDraft,
    pendingDecideCount: facts.pendingActs.decide,
    pendingApproveCount: facts.pendingActs.approve,
    // Phase 17.2 (17.2-07; D-16; ruling 7): the point counts (answered points never make the item wait on the viewer),
    // the open round, the re-decide count and the approver's risk count.
    openContestPointCount: facts.openContestPointCount ?? 0,
    viewerAnsweredPointCount: facts.viewerAnsweredPointCount ?? 0,
    acceptanceRound: facts.acceptanceRound && facts.acceptanceRound.number > 0 && facts.acceptanceRound.submittedAt !== null
      ? { number: facts.acceptanceRound.number, submittedAt: facts.acceptanceRound.submittedAt }
      : null,
    pendingRedecideCount: facts.pendingRedecideCount ?? 0,
    executiveApproverRiskCount: facts.executiveApproverRiskCount ?? 0,
  };
}

export function projectAssessmentDetail(document: RecordValue, requestFacts?: RequestSummaryFacts): RecordValue {
  return {
    documentId: document.documentId,
    assessmentNumber: document.assessmentNumber,
    assessmentStatus: document.assessmentStatus,
    assessmentDate: document.assessmentDate ?? null,
    generatedDate: document.generatedDate ?? null,
    nextReviewDate: document.nextReviewDate ?? null,
    approvalDate: document.approvalDate ?? null,
    summary: document.summary ?? null,
    overallRating: document.overallRating ?? null,
    overallControlEffectiveness: document.overallControlEffectiveness ?? null,
    recommendationsSummary: document.recommendationsSummary ?? null,
    overallRiskRationale: document.overallRiskRationale ?? null,
    assessmentRequest: projectAssessmentRequestSummary(document.assessmentRequest, requestFacts),
    generatedBy: projectUser(document.generatedBy),
    reviewedBy: projectUser(document.reviewedBy),
    approvedBy: projectUser(document.approvedBy),
  };
}

/*
 * Phase 13 D-16, D-25 and Phase 14 D-27: the summary also names who holds the request, the notes figures and the files
 * figures, which only the analyst's assessment read loads (`loadAnalystRequestSummaryFacts`); every other read, a
 * Requestor's included, carries null.
 */
export function projectAssessmentRequestSummary(value: unknown, requestFacts?: RequestSummaryFacts): RecordValue {
  if (!isRecord(value)
    || typeof value.documentId !== "string"
    || typeof value.requestNumber !== "string"
    || typeof value.title !== "string"
    || typeof value.requestStatus !== "string") {
    throw new AssessmentScopeError(400, "CSRM assessment Request relation is invalid.");
  }
  return {
    documentId: value.documentId,
    requestNumber: value.requestNumber,
    title: value.title,
    requestStatus: value.requestStatus,
    assignment: requestFacts?.assignment ?? null,
    notes: requestFacts?.notes ?? null,
    files: requestFacts?.files ?? null,
  };
}

/* D-23: an assessment is AI-assisted when it was generated through a provider. */
export function isAiAssistedAssessment(document: RecordValue): boolean {
  const generated = document.generatedDate instanceof Date || (typeof document.generatedDate === "string" && document.generatedDate.length > 0);
  return generated && typeof document.providerName === "string" && document.providerName.trim().length > 0;
}

/*
 * D-23 and D-25: the analyst's generation facts for the assessment, with the run from its aiProvenance, or
 * null for one generated before run records existed; null when the assessment was neither generated nor started.
 * 22-15 (D-23; X-80): a draft started without AI reads its manualStart, from the provenance's start member, with every
 * AI fact null; `actors` names the analyst who started it while their account is active (loadAiProvenanceLookups), else
 * null. A generated draft reads `manualStart: null`.
 */
export function projectAssessmentGenerationFacts(document: RecordValue, aiInputs: AiInputsChanged | null = null, actors: ReadonlyMap<string, string> = new Map()): RecordValue | null {
  if (!(document.generatedDate instanceof Date) && !(typeof document.generatedDate === "string" && document.generatedDate.length > 0)) {
    const provenance = parseAssessmentAiProvenance(document.aiProvenance);
    if (provenance === null || provenance.schemaVersion !== 2) return null;
    const { by, at, reason } = provenance.start;
    const name = actors.get(by);
    return {
      generatedAt: null, generatedBy: null, providerName: null, providerVersion: null, runId: null, aiInputsChanged: null,
      manualStart: { by: name ? { documentId: by, displayName: name } : null, at, reason },
    };
  }
  return {
    generatedAt: document.generatedDate instanceof Date ? document.generatedDate.toISOString() : document.generatedDate,
    generatedBy: projectUser(document.generatedBy),
    providerName: typeof document.providerName === "string" ? document.providerName : null,
    providerVersion: typeof document.providerVersion === "string" ? document.providerVersion : null,
    runId: parseAssessmentAiProvenance(document.aiProvenance)?.runId ?? null,
    // Phase 13 D-29: loaded by the caller for a human Security Analyst (assessmentAiInputsChanged), else null.
    aiInputsChanged: aiInputs,
    manualStart: null,
  };
}

/**
 * Phase 16 D-28: the assessment's newest completed context-wide run, its draft (`assessment-draft`) or a "Suggest more
 * risks" run (`risk-suggestions`), by completion time; never a "Rewrite this risk" run, which reads one Risk's context.
 * One bounded read, as `latestCompletedQuestionnaireContextRun` does for a questionnaire.
 */
export async function latestCompletedAssessmentContextRun(
  strapi: { documents: (uid: string) => { findMany: (query: RecordValue) => Promise<RecordValue[]> } },
  assessmentDocumentId: string,
): Promise<{ documentId: string } | null> {
  const [run] = await strapi.documents("api::csrm-ai-run.csrm-ai-run").findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, operation: { $in: ["assessment-draft", "risk-suggestions"] }, status: { $eq: "completed" } },
    fields: ["documentId", "completedAt"],
    sort: ["completedAt:desc", "id:desc"],
    limit: 1,
  });
  return run && typeof run.documentId === "string" ? { documentId: run.documentId } : null;
}

/*
 * Phase 13 D-29 and Phase 14 D-36: the notes and files that changed the assessment's AI inputs since the AI last read
 * its whole context (one value, `loadAiInputsChanged`). Phase 16 D-28: the baseline is the newest completed
 * `assessment-draft` or `risk-suggestions` run of the assessment (`latestCompletedAssessmentContextRun`), falling back to
 * the run its aiProvenance names, and an assessment generated before run records compares by its generatedDate. The read's
 * generation.runId (projectAssessmentGenerationFacts) still names the draft run. Null for one never generated or with no
 * request. Callers serve it to human Security Analysts only.
 */
export async function assessmentAiInputsChanged(strapi: AiInputsSignalStrapi, document: RecordValue): Promise<AiInputsChanged | null> {
  if (!(document.generatedDate instanceof Date) && !(typeof document.generatedDate === "string" && document.generatedDate.length > 0)) return null;
  const request = isRecord(document.assessmentRequest) ? document.assessmentRequest : null;
  const requestDocumentId = request && typeof request.documentId === "string" ? request.documentId : null;
  if (!requestDocumentId) return null;
  const run = typeof document.documentId === "string" && document.documentId.length > 0
    ? await latestCompletedAssessmentContextRun(strapi as Parameters<typeof latestCompletedAssessmentContextRun>[0], document.documentId)
    : null;
  return loadAiInputsChanged(strapi, {
    requestDocumentId,
    baselineRunId: run?.documentId ?? parseAssessmentAiProvenance(document.aiProvenance)?.runId ?? null,
    generatedDate: document.generatedDate,
  });
}

/**
 * The Requestor variant intentionally contains no analyst-only aggregate fields, and of the AI facts only aiAssisted
 * (D-23). Who generated the draft is one of those facts: the released view dropped "Generated by" (UAT-032), and the
 * read no longer serves it either (WR-304, IN-107).
 */
export function projectReleasedAssessmentDetail(document: RecordValue): RecordValue {
  const { generatedBy: _analystOnly, ...released } = projectAssessmentDetail(document);
  return { ...released, aiAssisted: isAiAssistedAssessment(document) };
}

/**
 * Phase 17 (D-25): what the participant detail loads beside the participation facts: the request's requestor, assigned
 * analyst and the systems and assets in scope (named), and who reviewed and released the assessment. Never the
 * generating analyst, the questionnaire, notes or attachments.
 */
export const PARTICIPANT_DETAIL_POPULATE = {
  assessmentRequest: { populate: { requestor: true, assignedAnalyst: true, informationSystems: true, informationAssets: true } },
  reviewedBy: true,
  approvedBy: true,
  // Code review BA-02: the review disclosure's peer approval rule reads who was asked and who approved (ids only; never
  // projected).
  peerApprover: { fields: ["documentId"] },
  peerApprovedBy: { fields: ["documentId"] },
} as const;

const PARTICIPANT_NAMES_LIMIT = 1_000;

function displayNameOf(value: unknown): string | null {
  return isRecord(value) && typeof value.displayName === "string" && value.displayName.length > 0 ? value.displayName : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/* The related records' names, in their stored order, at most PARTICIPANT_NAMES_LIMIT; a nameless record is left out. */
function namesOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => (isRecord(entry) && typeof entry.name === "string" && entry.name.length > 0 ? [entry.name] : [])).slice(0, PARTICIPANT_NAMES_LIMIT);
}

/*
 * Phase 17 (D-25, G-12): the request summary participants read: what the request is about, never its questionnaire,
 * notes, attachments, assignment log or third-party and regulatory working facts.
 */
function projectParticipantRequestSummary(value: unknown): RecordValue {
  const request = isRecord(value) ? value : {};
  return {
    requestNumber: request.requestNumber,
    title: request.title,
    description: textOrNull(request.description),
    assessmentType: textOrNull(request.assessmentType),
    division: textOrNull(request.division),
    businessUnit: textOrNull(request.businessUnit),
    businessCriticality: textOrNull(request.businessCriticality),
    informationSystems: namesOf(request.informationSystems),
    informationAssets: namesOf(request.informationAssets),
  };
}

/**
 * Phase 17 (D-25, D-27; docs/contract-gaps/phase-17-participant-read.md "The Participant Projection"): the closed
 * participant detail every non-analyst reader gets, the legacy Requestor's released read included. It keeps every field
 * of the released detail and adds the stage, the viewer's parts and own Risks, the Requestor's and the assigned
 * analyst's names, the request summary, the release facts once released and the round summary: the open round, or else
 * the latest one, with the viewer's own response status (plan 17-09; null before the first round). The release facts
 * (approval date, approver) are served only once released, so a partial legacy fact never shows early.
 */
/**
 * Phase 17 post-execution (the pilot's open item 2; D-26's pattern for the assessment itself): the assessment's own AI
 * values (ASSESSMENT_AI_FIELDS) a participant may not read yet. Before release, a value whose fact is `proposed`, as
 * Phase 12's field restore can leave one between rounds, is not served until an analyst confirms it again; a provenance
 * that does not parse fails closed (every AI value). Once released, release readiness has confirmed every value, so
 * nothing is withheld; a confirmed value is never withheld.
 */
export function unconfirmedAssessmentFields(document: RecordValue, stage: AssessmentStage): ReadonlySet<string> {
  const stored = document.aiProvenance;
  if (stage === "released" || stored === null || stored === undefined) return new Set();
  const provenance = parseAssessmentAiProvenance(stored);
  return new Set(provenance === null ? ASSESSMENT_AI_FIELDS : proposedFieldsOf(provenance));
}

/* `record` with each of `fields` it carries served as null. */
function withoutFields(record: RecordValue, fields: ReadonlySet<string>): RecordValue {
  return fields.size === 0 ? record : Object.fromEntries(Object.entries(record).map(([key, value]) => [key, fields.has(key) ? null : value]));
}

/* A populated person relation's documentId, or null for none or a malformed one (the disclosure then fails closed). */
function personIdOf(value: unknown): string | null {
  const documentId = typeof value === "string" ? value : isRecord(value) ? value.documentId : null;
  return typeof documentId === "string" && documentId.length > 0 ? documentId : null;
}

/** An instant's epoch milliseconds, or null when it is not a readable instant. */
function epochOf(value: unknown): number | null {
  const at = value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(at) ? at : null;
}

/**
 * Phase 17.1 (17.1-09; record 2 "What Participants Read": Phase 12's participant disclosure; 17.1-UI-SPEC §6.2): the
 * only review facts a participant reads (ParticipantReviewDisclosure): that a Security Analyst reviewed the
 * assessment (a review is recorded and not withdrawn), and that a second approved that review. Who reviewed and
 * approved, when, the review's currency, what changed and the peer approval's request stay analyst-only (D-26).
 *
 * Code review BA-02: the approval counts by record 1's rule, as the analyst's peerApprovalState reads it: by the named
 * colleague (`peerApprovedBy` is `peerApprover`), strictly after the review, on an ask made at or after the review. The
 * review's currency and the colleague's eligibility now are not re-read here: release and close closes the round after
 * the review, so a released assessment's review reads `reviewed-before-recall`, and the disclosure states what was
 * recorded for the review the participants were given.
 */
export function projectParticipantReviewDisclosure(document: RecordValue): { reviewed: boolean; peerApproved: boolean } {
  const reviewedAt = epochOf(document.reviewedAt);
  const withdrawn = document.reviewWithdrawnAt !== null && document.reviewWithdrawnAt !== undefined;
  const reviewed = reviewedAt !== null && !withdrawn;
  const approvedAt = epochOf(document.peerApprovedAt);
  const requestedAt = epochOf(document.peerApprovalRequestedAt);
  const askedId = personIdOf(document.peerApprover);
  const approvedById = personIdOf(document.peerApprovedBy);
  const peerApproved = reviewed && reviewedAt !== null && askedId !== null && approvedById === askedId
    && requestedAt !== null && requestedAt >= reviewedAt && approvedAt !== null && approvedAt > reviewedAt;
  return { reviewed, peerApproved };
}

/** The participant reads' acceptance facts (acceptance-rounds.ts's loadAcceptanceReadFacts) and who reads them. */
export type ParticipantAcceptanceInput = { facts: AcceptanceReadFacts; viewerId: string };

/* How many acts the viewer's decision waits on now, over the assessment's active risks (17.1-UI-SPEC §6.1). */
function viewerPendingActCount(acceptance: ParticipantAcceptanceInput | null): number {
  if (acceptance === null) return 0;
  const { facts, viewerId } = acceptance;
  let count = 0;
  for (const risk of facts.risks) {
    const rows = facts.rows.filter((row) => row.riskId === risk.documentId);
    count += projectViewerActs({ viewerId, risk, rows, openRoundNumber: facts.openRoundNumber, today: facts.today, appetite: facts.appetite }).filter((act) => act.pending).length;
  }
  return count;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Phase 17.2 (17.2-07; D-04, D-10, D-11, D-13, D-16; docs/contract-gaps/phase-17.2-contest-points.md "What Participants
 * and Analysts Read"): the contest facts both details read. Pure: the caller loads the points (contest-points.ts's
 * loadContestPointsForAssessment, mapped by contestFactPointsOf), so this module never imports the contest service.
 * ------------------------------------------------------------------------------------------------------------------- */

/** One stored point as the detail reads count it. */
export type ContestFactPoint = Readonly<{
  status: ContestPointStatus;
  /** contestTargetKey of its target; null when the stored target cannot be read. */
  key: string | null;
  riskId: string | null;
  /** D-10: its target is no longer part of the assessment (a removed implementation or a withdrawn risk). */
  leftAssessment: boolean;
  roundNumber: number | null;
  raisedById: string | null;
}>;

type ContestStatusCounts = { open: number; answered: number; closed: number };

/** ContestFacts: the points by status in total, per target and per risk (the markers' counts; X-48). */
export type ContestFactsView = {
  counts: ContestStatusCounts;
  byTarget: Array<{ key: string } & ContestStatusCounts>;
  byRisk: Array<{ riskId: string } & ContestStatusCounts>;
};

function countInto(counts: ContestStatusCounts, status: ContestPointStatus): void {
  if (status === "open") counts.open += 1;
  else if (status === "answered") counts.answered += 1;
  else counts.closed += 1;
}

/**
 * The points counted by status (closed is resolved or withdrawn): in total; per target, by its key; and per risk,
 * rolled up over the risk, its fields and its control implementations, in the points' order. A point whose target left
 * the assessment, whose stored target cannot be read, or whose risk is not among `riskIds` (the read's active risks)
 * counts in the totals only: there is no element to mark (D-10; research §3).
 */
export function projectContestFacts(input: { points: readonly ContestFactPoint[]; riskIds: readonly string[] }): ContestFactsView {
  const counts: ContestStatusCounts = { open: 0, answered: 0, closed: 0 };
  const byTarget = new Map<string, { key: string } & ContestStatusCounts>();
  const byRisk = new Map<string, { riskId: string } & ContestStatusCounts>();
  const readable = new Set(input.riskIds);
  for (const point of input.points) {
    countInto(counts, point.status);
    if (point.leftAssessment || point.key === null) continue;
    if (point.riskId !== null && !readable.has(point.riskId)) continue;
    const target = byTarget.get(point.key) ?? { key: point.key, open: 0, answered: 0, closed: 0 };
    countInto(target, point.status);
    byTarget.set(point.key, target);
    if (point.riskId === null) continue;
    const risk = byRisk.get(point.riskId) ?? { riskId: point.riskId, open: 0, answered: 0, closed: 0 };
    countInto(risk, point.status);
    byRisk.set(point.riskId, risk);
  }
  return { counts, byTarget: [...byTarget.values()], byRisk: [...byRisk.values()] };
}

function targetFieldView(field: ContestTargetField): { key: string; label: string; covers: string[] } {
  return { key: field.key, label: field.label, covers: [...field.covers] };
}

/** ContestTargetVocabulary (D-04): the raise form's options and labels, from the one vocabulary (contest-targets.ts). */
export function projectContestTargetVocabulary(): { assessmentFields: RecordValue[]; riskFields: RecordValue[]; controlImplementationCovers: string[] } {
  return {
    assessmentFields: ASSESSMENT_TARGET_FIELDS.map(targetFieldView),
    riskFields: RISK_TARGET_FIELDS.map(targetFieldView),
    controlImplementationCovers: [...CONTROL_IMPLEMENTATION_TARGET_COVERS],
  };
}

const ROUND_OUTCOMES = ["recalled", "returned", "completed"] as const;

/** LatestRoundOutcome (D-11, D-13): the latest closed acceptance round's outcome. */
export type LatestRoundOutcomeView = {
  number: number;
  outcome: (typeof ROUND_OUTCOMES)[number];
  closedAt: string;
  closedByName: string | null;
  closedByParts: ParticipantPart[] | null;
  message: string | null;
};

/**
 * The latest closed acceptance round (the highest-numbered one with a close), with how it closed, when, who closed it
 * and, for a returned round, the parts they sent it back in, and the recall reason or the send-back message; null when
 * no acceptance round has closed, or when the latest closed round's outcome is not one of the three (fails closed).
 */
export function projectLatestRoundOutcome(rounds: readonly RecordValue[]): LatestRoundOutcomeView | null {
  const [latest] = rounds.map(projectAcceptanceRound).filter((round) => round.closedAt !== null).sort((left, right) => right.number - left.number);
  if (!latest || latest.closedAt === null || !(ROUND_OUTCOMES as readonly unknown[]).includes(latest.outcome)) return null;
  const outcome = latest.outcome as LatestRoundOutcomeView["outcome"];
  return {
    number: latest.number,
    outcome,
    closedAt: latest.closedAt,
    closedByName: latest.closedBy?.displayName ?? null,
    closedByParts: outcome === "returned" ? latest.closedByParts : null,
    message: outcome === "completed" ? null : latest.outcomeReason,
  };
}

type ContestActVerdict = { allowed: boolean; reason?: ContestRefusalReason };

/** ViewerContestActs (D-06, D-11, D-16): the viewer's raise and send back now. */
export type ViewerContestActsView = { raise: ContestActVerdict; sendBack: ContestActVerdict & { ownOpenPointCount: number } };

function contestVerdict(decision: ContestDecision): ContestActVerdict {
  return decision.allowed ? { allowed: true } : decision.reason === null ? { allowed: false } : { allowed: false, reason: decision.reason };
}

/**
 * The viewer's raise and send back, from raiseDecision and sendBackDecision, the functions the writes call, over the
 * same facts the writes read: whether the viewer is a current participant who may read the assessment now, whether
 * they own or approve a risk of it, whether it is released, the open acceptance round (the read sees the round it
 * reads, so it is the round the viewer saw), and the points of that round, theirs and everyone's (the caps), and their
 * own open ones (send back). The service identity never reaches a detail read.
 */
export function projectViewerContestActs(input: {
  viewerId: string;
  isParticipant: boolean;
  isRiskOwnerOrApprover: boolean;
  released: boolean;
  openRoundNumber: number | null;
  points: readonly ContestFactPoint[];
}): ViewerContestActsView {
  const viewer = { isServiceIdentity: false, mayRead: true, isParticipant: input.isParticipant };
  const inRound = input.openRoundNumber === null ? [] : input.points.filter((point) => point.roundNumber === input.openRoundNumber);
  const own = inRound.filter((point) => point.raisedById === input.viewerId);
  const ownOpenPointCount = own.filter((point) => point.status === "open").length;
  const round = { openRoundNumber: input.openRoundNumber, roundNumberSeen: input.openRoundNumber ?? 0, released: input.released };
  return {
    raise: contestVerdict(raiseDecision({ viewer, ...round, raisedByViewerThisRound: own.length, raisedThisRound: inRound.length })),
    sendBack: {
      ...contestVerdict(sendBackDecision({ viewer: { ...viewer, isRiskOwnerOrApprover: input.isRiskOwnerOrApprover }, ...round, ownOpenPointsInRound: ownOpenPointCount })),
      ownOpenPointCount,
    },
  };
}

/** The participant detail's contest input: every point of the assessment, as contestFactPointsOf maps them. */
export type ParticipantContestInput = { points: readonly ContestFactPoint[] };

export function projectParticipantAssessmentDetail(
  input: ReadableAssessment,
  responseRound: RecordValue | null = null,
  acceptance: ParticipantAcceptanceInput | null = null,
  contest: ParticipantContestInput | null = null,
): RecordValue {
  const { document, participation, stage } = input;
  const released = stage === "released";
  const detail = withoutFields(projectReleasedAssessmentDetail(document), unconfirmedAssessmentFields(document, stage));
  const request = isRecord(document.assessmentRequest) ? document.assessmentRequest : {};
  return {
    actor: "participant",
    ...detail,
    approvalDate: released ? detail.approvalDate : null,
    approvedBy: released ? detail.approvedBy : null,
    // Phase 17.1 (17.1-09; D-26, D-47 as amended): who reviewed is a review fact, analyst-only until release; before it
    // a participant reads only that a Security Analyst reviewed (`review`).
    reviewedBy: released ? detail.reviewedBy : null,
    stage,
    parts: [...participation.parts],
    ownRiskIds: [...participation.ownRiskIds],
    requestorName: displayNameOf(request.requestor),
    assignedAnalystName: displayNameOf(request.assignedAnalyst),
    request: projectParticipantRequestSummary(document.assessmentRequest),
    releasedAt: released ? detail.approvalDate ?? null : null,
    releasedByName: released ? displayNameOf(document.approvedBy) : null,
    responseRound,
    // Phase 17.1 (17.1-09; D-47 as amended): the latest acceptance round with its recall reason, the review disclosure,
    // and how many of the viewer's acts the round waits on.
    acceptanceRound: acceptance === null ? null : projectParticipantAcceptanceRound(acceptance.facts.rounds),
    review: projectParticipantReviewDisclosure(document),
    viewerPendingActCount: viewerPendingActCount(acceptance),
    // Phase 17.2 (17.2-07; D-04, D-11, D-13, D-16): the raise form's vocabulary, the contest counts over the read's active
    // risks, the latest closed round and the viewer's raise and send back, as the writes decide them.
    ...projectParticipantContest(input, acceptance, contest),
  };
}

function projectParticipantContest(input: ReadableAssessment, acceptance: ParticipantAcceptanceInput | null, contest: ParticipantContestInput | null): RecordValue {
  const points = contest?.points ?? [];
  const { participation } = input;
  const viewerId = acceptance?.viewerId ?? "";
  return {
    contestTargetVocabulary: projectContestTargetVocabulary(),
    contestPoints: projectContestFacts({ points, riskIds: acceptance === null ? [] : acceptance.facts.risks.map((risk) => String(risk.documentId)) }),
    latestRoundOutcome: acceptance === null ? null : projectLatestRoundOutcome(acceptance.facts.rounds),
    viewerContestActs: projectViewerContestActs({
      viewerId,
      isParticipant: participation.parts.length > 0 && participation.mayReadNow,
      isRiskOwnerOrApprover: participation.ownRiskIds.length > 0 || participation.approverRiskIds.length > 0,
      released: input.stage === "released",
      openRoundNumber: acceptance?.facts.openRoundNumber ?? null,
      points,
    }),
  };
}

function projectRelationDocumentId(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const documentId = typeof value === "string" ? value : isRecord(value) ? value.documentId : null;
  if (typeof documentId !== "string" || documentId.length === 0) {
    throw new AssessmentScopeError(400, "CSRM assessment Risk relation is invalid.");
  }
  return documentId;
}

const RISK_DETAIL_FIELDS = [
  "issueStatement", "riskStatement", "riskCategory", "riskSubCategory", "riskCause", "potentialImpact", "riskType", "riskOwner",
  "informationSystemImpacted", "informationAssetImpacted", "dataClassification", "inherentLikelihood", "highestInherentConsequence",
  "inherentRating", "inherentRatingRationale", "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale",
  "controlEffectiveness", "riskVelocity", "identifiedDate", "targetDate", "closureDate", "isExempted", "exemptionReviewDate",
  "escalationDetails", "comments", "riskCommunicationDate", "treatmentAction", "treatmentPlan", "treatmentOwner", "treatmentResolveDate",
  "treatmentStatus",
  // Phase 18 (D-22): RISK_WRITABLE_FIELDS's twin, so the analyst reads why each rating departs from the matrix.
  "inherentRatingOverrideReason", "residualRatingOverrideReason",
] as const;

/**
 * Phase 18 (D-27; spec RiskControlSummary): one control implementation of a risk as the risk table's mitigation column
 * names it, narrowed from projectControlImplementationSummary: the implementation's id, its control's number and title,
 * and its status. A control that does not read reads with a null number and title, never another control's.
 */
export function projectRiskControlSummary(document: RecordValue): RecordValue {
  const summary = projectControlImplementationSummary(document);
  const control = isRecord(summary.controlSummary) ? summary.controlSummary : null;
  return {
    documentId: summary.documentId,
    controlNumber: typeof control?.controlNumber === "string" ? control.controlNumber : null,
    title: typeof control?.name === "string" ? control.name : null,
    status: summary.controlStatus ?? null,
  };
}

/* The controls already mitigating a risk: a proposed suggestion for one of them projects as present (D-21). */
function mitigatingControlIds(document: RecordValue): Set<string> {
  const implementations = Array.isArray(document.controlImplementations) ? document.controlImplementations : [];
  return new Set(implementations.flatMap((implementation) => {
    const control = isRecord(implementation) ? implementation.control : null;
    return isRecord(control) && typeof control.documentId === "string" ? [control.documentId] : [];
  }));
}

/*
 * CR-02: the risk's control implementations, when the read populated them, so an `added` suggestion whose control is
 * gone reads as proposed again; undefined when it did not, and no suggestion is read as gone.
 */
function implementationIdsOf(document: RecordValue): Set<string> | undefined {
  if (!Array.isArray(document.controlImplementations)) return undefined;
  return new Set(document.controlImplementations.flatMap((implementation) =>
    isRecord(implementation) && typeof implementation.documentId === "string" ? [implementation.documentId] : []));
}

/** The stored withdrawal instant as the contract's date-time, or null when it is not a readable instant. */
function withdrawalInstant(value: unknown): string | null {
  const instant = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  return instant && Number.isFinite(instant.getTime()) ? instant.toISOString() : null;
}

/*
 * Phase 16 D-08, D-03 item 9: the analyst's withdrawal block (RiskWithdrawal), null on an active Risk. `by` is the
 * withdrawing analyst as ActiveUserSummary, null when the read did not populate the person or the person is gone; the
 * reason is the stored one. A withdrawn Risk whose facts cannot be read still reads as withdrawn, never as active: its
 * missing instant fails the closed parser rather than hiding the withdrawal.
 */
export function projectRiskWithdrawal(document: RecordValue): RecordValue | null {
  if (isActiveRisk(document)) return null;
  return {
    at: withdrawalInstant(document.withdrawnAt) ?? document.withdrawnAt,
    by: projectUser(document.withdrawnBy),
    reason: typeof document.withdrawalReason === "string" ? document.withdrawalReason : null,
  };
}

export function projectAnalystRiskDetail(document: RecordValue, aiLookups?: AiProvenanceLookups): RecordValue {
  const result: RecordValue = { documentId: document.documentId, riskNumber: document.riskNumber };
  for (const field of RISK_DETAIL_FIELDS) {
    result[field] = ["riskType", "riskOwner", "informationSystemImpacted", "informationAssetImpacted", "treatmentOwner"].includes(field)
      ? projectRelationDocumentId(document[field])
      : document[field] ?? null;
  }
  result.aiProvenance = aiLookups
    ? projectRiskAiProvenance(document.aiProvenance, aiLookups, mitigatingControlIds(document), implementationIdsOf(document))
    : null;
  result.withdrawal = projectRiskWithdrawal(document);
  // Phase 18 (D-27): the controls the detail already loads, as the table's mitigation summary.
  result.controlImplementations = (Array.isArray(document.controlImplementations) ? document.controlImplementations : [])
    .filter(isRecord)
    .map(projectRiskControlSummary);
  return result;
}

/** One person as a response round and the assignee are named (ActiveUserSummary). */
type NamedPerson = { documentId: string; displayName: string };

/**
 * What the analyst detail's response stage is projected from (plan 17-09; D-06, D-10, D-13, D-37), read by
 * response-rounds.ts's loadAnalystResponseStage: the participation facts with the people's names, the rounds newest
 * first (each a ResponseRound), each participant's response in the open or else the latest round, the closed rounds'
 * undecided items, release-for-response readiness, the assigned analyst, and the viewer.
 */
export type AnalystResponseStageFacts = {
  facts: ParticipationFacts;
  names: ReadonlyMap<string, string>;
  released: boolean;
  responseRoundOpen: boolean;
  /** Phase 17.1 (D-47): whether an acceptance round is open, for the stage. */
  acceptanceRoundOpen: boolean;
  rounds: readonly RecordValue[];
  focusResponses: ReadonlyMap<string, { status: string | null; submittedAt: string | null }>;
  undecidedCount: number;
  releaseForResponseReadiness: unknown;
  assignedAnalyst: NamedPerson | null;
  viewerId: string | null;
  viewerMayAct: boolean;
};

/**
 * The analyst detail's response stage (D-06, D-10, D-13, D-37): the derived stage; the current participants from the
 * one enumeration (participantsOf), the Requestor's entry first and then the risk owners by display name (the re-sort
 * is deliberate: participantsOf orders owners by their first owned Risk, and this panel lists them by name); the rounds
 * (current, latest, earlier and the undecided count); readiness; who may release and close; and the viewer's own part.
 */
export function projectAnalystResponseStage(input: AnalystResponseStageFacts): RecordValue {
  const nameOf = (personId: string) => input.names.get(personId) ?? "";
  const people = participantsOf(input.facts);
  const holdsRequest = (parts: readonly ParticipantPart[]) => parts.includes("requestor");
  const ordered = [...people].sort((left, right) => {
    if (holdsRequest(left.parts) !== holdsRequest(right.parts)) return holdsRequest(left.parts) ? -1 : 1;
    return nameOf(left.personId).localeCompare(nameOf(right.personId)) || left.personId.localeCompare(right.personId);
  });
  const viewer = input.viewerId === null ? null : participationOf(input.viewerId, input.facts);
  const [latest = null, ...earlier] = input.rounds;
  return {
    stage: deriveAssessmentStage({
      released: input.released, responseRoundOpen: input.responseRoundOpen, acceptanceRoundOpen: input.acceptanceRoundOpen, sharedWithParticipantsAt: input.facts.sharedWithParticipantsAt,
    }),
    participants: ordered.map((person) => {
      const response = input.focusResponses.get(person.personId);
      return {
        documentId: person.personId,
        displayName: nameOf(person.personId),
        parts: [...person.parts],
        ownedRiskCount: person.ownRiskIds.length,
        responseStatus: response?.status ?? null,
        submittedAt: response?.submittedAt ?? null,
      };
    }),
    responseRounds: { current: input.responseRoundOpen ? latest : null, latest, earlier, undecidedCount: input.undecidedCount },
    releaseForResponseReadiness: input.releaseForResponseReadiness,
    releaseForResponse: { viewerMayAct: input.viewerMayAct, assignedAnalyst: input.assignedAnalyst },
    viewerParticipation: {
      parts: viewer ? [...viewer.parts] : [],
      ownRiskIds: viewer ? [...viewer.ownRiskIds] : [],
      namedOwner: viewer !== null && viewer.ownRiskIds.length > 0,
    },
  };
}

/** The analyst's acts the detail reports (AssessmentAllowedAction), in their order. */
export const ASSESSMENT_ACTIONS = ["mark-reviewed", "ask-peer", "approve-as-peer", "submit", "recall", "release-and-close"] as const;
export type AssessmentAction = (typeof ASSESSMENT_ACTIONS)[number];
export type AssessmentAllowedAction = { action: AssessmentAction; allowed: boolean; reason: string | null };

/**
 * What allowedAcceptanceActions decides from, each read by the operation's own rule in its non-throwing form
 * (acceptance-rounds.ts's loadAnalystAcceptanceDetail): the assigned-analyst rules, the guard and its recall variant,
 * the G-11 rules alone, the record facts, the readiness projections and the review and peer facts.
 */
export type AcceptanceActionFacts = {
  /** OWN_REQUEST, REQUEST_UNASSIGNED or NOT_ASSIGNED_ANALYST for the viewer, or null. */
  controllerRefusal: string | null;
  ownRequest: boolean;
  editableRefusal: string | null;
  recallGuardRefusal: string | null;
  namedRefusal: string | null;
  mutable: boolean;
  responseRoundOpen: boolean;
  acceptanceRoundOpen: boolean;
  forReview: ProjectedReadiness;
  submission: ProjectedReadiness;
  releaseAndClose: ProjectedReadiness;
  historyTakesEntry: boolean;
  reviewCurrent: boolean;
  peerRequired: boolean;
  viewerIsNamedPeer: boolean;
  viewerPeerEligible: boolean;
  peerAskedForCurrentReview: boolean;
  roundCount: number;
  roundLimit: number;
};

/* The first refusal, in the operation's order. */
function firstRefusal(...reasons: ReadonlyArray<string | null>): string | null {
  return reasons.find((reason): reason is string => reason !== null) ?? null;
}

/**
 * Phase 17.1 (17.1-09; D-48; UX-06 criterion 1; research Pattern 2): the analyst detail's allowed actions, each with
 * the reason the operation would refuse it first, in the operation's own order: Mark reviewed (markReviewed), asking a
 * colleague (setPeerApprover, naming someone), approving as peer (approveAsPeer), Submit final assessment
 * (submitFinalAssessment), Recall (recallAcceptanceRound) and Release and close (record 3's order, through
 * release-and-close readiness). The page offers exactly what Strapi would take.
 */
export function allowedAcceptanceActions(facts: AcceptanceActionFacts): AssessmentAllowedAction[] {
  const entry = (action: AssessmentAction, reason: string | null): AssessmentAllowedAction => ({ action, allowed: reason === null, reason });
  const history = facts.historyTakesEntry ? null : "HISTORY_UNAVAILABLE";
  const outstanding = facts.submission.requirements.filter((requirement) => requirement.state === "outstanding");
  const submissionRefusal = facts.submission.ready
    ? null
    : outstanding.length > 0 && outstanding.every((requirement) => requirement.scope === "assessment" && requirement.key === "peerApproval")
      ? "PEER_APPROVAL_REQUIRED"
      : "SUBMISSION_NOT_READY";
  return [
    entry("mark-reviewed", firstRefusal(facts.controllerRefusal, facts.editableRefusal, facts.forReview.ready ? null : "REVIEW_NOT_READY", history)),
    entry("ask-peer", firstRefusal(facts.controllerRefusal, facts.editableRefusal, facts.reviewCurrent && facts.peerRequired ? null : "REVIEW_NOT_READY", history)),
    entry("approve-as-peer", firstRefusal(
      facts.ownRequest ? "OWN_REQUEST" : null,
      facts.viewerIsNamedPeer ? null : "NOT_PEER_APPROVER",
      facts.viewerPeerEligible ? null : "PEER_APPROVER_NOT_ELIGIBLE",
      facts.mutable ? null : "ASSESSMENT_NOT_MUTABLE",
      facts.responseRoundOpen ? "RESPONSE_ROUND_OPEN" : null,
      facts.reviewCurrent && facts.peerAskedForCurrentReview ? null : "REVIEW_NOT_CURRENT",
      history,
    )),
    entry("submit", firstRefusal(facts.controllerRefusal, facts.editableRefusal, submissionRefusal, facts.roundCount >= facts.roundLimit ? "ACCEPTANCE_ROUND_LIMIT" : null)),
    entry("recall", firstRefusal(facts.controllerRefusal, facts.recallGuardRefusal, facts.acceptanceRoundOpen ? null : "ACCEPTANCE_ROUND_NOT_OPEN")),
    entry("release-and-close", firstRefusal(
      facts.controllerRefusal,
      facts.mutable ? null : "ASSESSMENT_NOT_MUTABLE",
      facts.namedRefusal,
      facts.releaseAndClose.ready ? null : "RELEASE_NOT_READY",
    )),
  ];
}

/**
 * Phase 17.1 (17.1-09; D-08, D-40, D-48): each analyst risk's decision facts: the executive approver (named), the
 * decision state, the authority, every decision row (withdrawal voids included: the withdrawn risks are the analyst's),
 * the between-rounds outlook and the viewer's own acts where the analyst is named on the risk.
 */
function projectAnalystRiskAcceptance(document: RecordValue, acceptance: AnalystAcceptanceDetail, viewerId: string | null, released: boolean): RecordValue {
  const { facts } = acceptance;
  const scoped = facts.risks.find((risk) => risk.documentId === document.documentId) ?? document;
  const rows = facts.rows.filter((row) => row.riskId === document.documentId);
  const block = projectRiskDecisionBlock({ viewer: "analyst", viewerId, risk: scoped, rows, openRoundNumber: facts.openRoundNumber, today: facts.today, appetite: facts.appetite });
  return {
    executiveApprover: block.executiveApprover,
    acceptanceState: block.acceptanceState,
    authority: block.authority,
    decisions: block.decisions,
    decisionOutlook: projectDecisionOutlook({ risk: scoped, rows, openRoundNumber: facts.openRoundNumber, released }),
    viewerActs: block.viewerActs,
  };
}

export function projectAnalystAssessmentDetail(input: {
  assessment: RecordValue;
  risks: RecordValue[];
  ownerLabels: RecordValue[];
  releaseReadiness: RecordValue;
  aiLookups?: AiProvenanceLookups;
  /** Phase 13 D-29: the AI-inputs signal the caller loaded for a human Security Analyst. */
  aiInputsChanged?: AiInputsChanged | null;
  /** Phase 13 D-16, D-25: the request summary's assignee and notes figures the caller loaded. */
  requestFacts?: RequestSummaryFacts;
  /** Phase 17 (plan 17-09): the response stage's facts, read by loadAnalystResponseStage. */
  responseStage: AnalystResponseStageFacts;
  /** Phase 17.1 (17.1-09): the review, readiness, round and allowed actions, read by loadAnalystAcceptanceDetail. */
  acceptance: AnalystAcceptanceDetail;
  /** Phase 17.2 (17.2-07): every contest point of the assessment, and whether the viewer is a human Security Analyst. */
  contest?: AnalystContestInput;
  /** Phase 18 (D-05; F-W3): the guard's own answer for the reading analyst, from assessmentEditability's full step set. */
  riskTableMode: AssessmentEditability;
}): RecordValue {
  const { assessment, risks, ownerLabels, releaseReadiness, aiLookups } = input;
  if (risks.length > MAX_ASSESSMENT_RISKS) throw new AssessmentScopeError(400, "CSRM assessment Risk limit is exceeded.");
  for (const risk of risks) {
    if (!isRecord(risk)) throw new AssessmentScopeError(400, "CSRM assessment Risk is invalid.");
  }
  return {
    actor: "analyst",
    ...projectAssessmentDetail(assessment, input.requestFacts),
    // D-14: whether the assessment is released, by the one record-read check, so the analyst page offers its export and
    // print report from the server's rule, never a copy of it.
    released: isReleasedAssessment(assessment),
    generation: projectAssessmentGenerationFacts(assessment, input.aiInputsChanged ?? null, aiLookups?.actors),
    aiProvenance: aiLookups ? projectAssessmentAiProvenance(assessment.aiProvenance, aiLookups) : null,
    risks: risks.map((risk) => ({
      ...projectAnalystRiskDetail(risk, aiLookups),
      ...projectAnalystRiskAcceptance(risk, input.acceptance, input.responseStage.viewerId, isReleasedAssessment(assessment)),
    })),
    ownerLabels,
    releaseReadiness,
    ...projectAnalystResponseStage(input.responseStage),
    // Phase 17.1 (17.1-09; D-08, D-09, D-40, D-48): the review block, submission readiness, the acceptance round and
    // the viewer's allowed actions. `releaseReadiness` (17.1-10) is release-and-close readiness, from the same facts.
    review: input.acceptance.review,
    submissionReadiness: input.acceptance.submissionReadiness,
    acceptanceRound: input.acceptance.acceptanceRound,
    actions: input.acceptance.actions,
    // Phase 17.2 (17.2-07; D-08, D-16, D-19; ruling 16): the contest counts, the answer permission and the viewer's acts.
    ...projectAnalystContest({
      contest: input.contest ?? { points: [], humanAnalyst: false },
      responseStage: input.responseStage,
      openRoundNumber: input.acceptance.facts.openRoundNumber,
      released: isReleasedAssessment(assessment),
      riskIds: risks.map((risk) => String(risk.documentId)),
      acceptanceRisks: input.acceptance.facts.risks,
    }),
    // Phase 18 (D-05): whether the risk table may edit and why not, as the guard decides it; every write re-runs the guard.
    riskTableMode: projectRiskTableMode(input.riskTableMode),
    // Phase 18 (D-20, D-27): the scale in use, so the table labels and derives only from what the server serves.
    riskScale: publishedRiskScale(),
    // 22-26 (ruling 11; 17.1 WD-11; D-11): the residual ratings the current appetite gives an executive approver, in scale
    // order, so the risk editor judges a rating chosen and not yet saved by the Admin's appetite. A saved risk's need
    // stays its served authority.executiveApproverRequired; no participant read serves the list.
    executiveApproverRatings: RISK_RATINGS.filter((rating) => executiveApproverRequired(rating, riskAppetite())),
  };
}

/**
 * Phase 18 (D-05; F-W3; record 3, "The table's mode"): the analyst detail's riskTableMode. `editable` is the guard's
 * answer for the reading analyst; otherwise `reason` is its first refusal in 17.1 D-23's order and `roundNumber` the
 * open round's number where the refusal is a round. Both are null when the table may edit.
 */
export function projectRiskTableMode(mode: AssessmentEditability): { editable: boolean; reason: string | null; roundNumber: number | null } {
  return mode.editable
    ? { editable: true, reason: null, roundNumber: null }
    : { editable: false, reason: mode.reason, roundNumber: mode.roundNumber };
}

/** The analyst detail's contest input: every point of the assessment and whether the viewer is a human Security Analyst. */
export type AnalystContestInput = { points: readonly ContestFactPoint[]; humanAnalyst: boolean };

/**
 * Phase 17.2 (17.2-07; D-08, D-16, D-19; 17.2-PLAN-CHECK ruling 16): the analyst detail's contest facts. `contestPoints`
 * counts as the participant detail does; `viewerContestAnswer` is answerDecision for the viewer on an open point
 * (`kept`, which needs no round closed), so it says whether the viewer may answer at all and why not; and
 * `viewerContestActs` is null for an analyst who takes no part, else raiseDecision and sendBackDecision over the
 * participation facts the detail's viewerParticipation reads (the parts, own risks and approved risks), as the
 * participant detail computes them, so an analyst named risk owner or executive approver is offered what the writes take.
 * 17.2-13 (17.2-PLAN-CHECK ruling 31; the record's amendment of 2026-11-17): `contestTargetVocabulary` is the
 * participant projection's own vocabulary beside those acts, and null exactly when they are. The response stage reads
 * no executive approver (its populate names the Requestor and the risk owners), so each risk's approver comes from the
 * acceptance facts, which populate it, as the participant projection and the writes read it (PARTICIPATION_POPULATE).
 */
function projectAnalystContest(input: {
  contest: AnalystContestInput;
  responseStage: AnalystResponseStageFacts;
  openRoundNumber: number | null;
  released: boolean;
  riskIds: readonly string[];
  /** The acceptance facts' risks (ACCEPTANCE_READ_RISK_POPULATE), which name each risk's executive approver. */
  acceptanceRisks?: readonly RecordValue[];
}): RecordValue {
  const { contest, responseStage } = input;
  const viewerId = responseStage.viewerId;
  const approvers = new Map((input.acceptanceRisks ?? []).map((risk) => [String(risk.documentId), personIdOf(risk.executiveApprover)]));
  const facts: ParticipationFacts = {
    ...responseStage.facts,
    risks: responseStage.facts.risks.map((risk) => ({ ...risk, approverId: risk.approverId ?? approvers.get(risk.documentId) ?? null })),
  };
  const participation = viewerId === null ? null : participationOf(viewerId, facts);
  const ownsOrApproves = participation !== null && (participation.ownRiskIds.length > 0 || participation.approverRiskIds.length > 0);
  const answer = answerDecision({
    viewer: {
      isServiceIdentity: false,
      mayRead: true,
      isHumanAnalyst: contest.humanAnalyst,
      isRequestorOfRequest: participation !== null && participation.parts.includes("requestor"),
      isRiskOwnerOnAssessment: participation !== null && participation.ownRiskIds.length > 0,
      isExecutiveApproverOnAssessment: participation !== null && participation.approverRiskIds.length > 0,
    },
    released: input.released,
    status: "open",
    outcome: "kept",
    roundOpen: input.openRoundNumber !== null,
    expectedSequence: 0,
    lastSequence: 0,
  });
  const acts = viewerId === null || participation === null || participation.parts.length === 0
    ? null
    : projectViewerContestActs({
      viewerId,
      isParticipant: participation.mayReadNow,
      isRiskOwnerOrApprover: ownsOrApproves,
      released: input.released,
      openRoundNumber: input.openRoundNumber,
      points: contest.points,
    });
  return {
    contestPoints: projectContestFacts({ points: contest.points, riskIds: input.riskIds }),
    viewerContestAnswer: contestVerdict(answer),
    viewerContestActs: acts,
    contestTargetVocabulary: acts === null ? null : projectContestTargetVocabulary(),
  };
}

export function projectAssessmentStatusSummary(documents: RecordValue[]): RecordValue {
  const draft = documents.filter((document) => document.assessmentStatus === "draft").length;
  const inReview = documents.filter((document) => document.assessmentStatus === "in-review").length;
  const approved = documents.filter((document) => document.assessmentStatus === "approved").length;
  return { draft, inReview, approved, total: documents.length };
}

export function projectAssessmentRatingSummary(documents: RecordValue[]): RecordValue {
  const summary: RecordValue = { Low: 0, Moderate: 0, High: 0, Critical: 0, total: documents.length };
  for (const document of documents) {
    const rating = document.overallRating;
    if (typeof rating === "string" && rating in summary) summary[rating] = Number(summary[rating]) + 1;
  }
  return summary;
}

export function projectRiskSummary(document: RecordValue): RecordValue {
  return {
    documentId: document.documentId,
    riskNumber: document.riskNumber,
    riskStatement: document.riskStatement ?? null,
    inherentRating: document.inherentRating ?? null,
    residualRating: document.residualRating ?? null,
  };
}

const RELATED_RECORD_MAX_LENGTH = 255;

/** A populated system or asset as `{ documentId, name }` within the 1-255 bounds the contract declares, else null. */
function projectRiskRelatedRecord(value: unknown): RecordValue | null {
  if (!isRecord(value)) return null;
  const { documentId, name } = value;
  if (typeof documentId !== "string" || documentId.length === 0 || documentId.length > RELATED_RECORD_MAX_LENGTH) return null;
  if (typeof name !== "string" || name.length === 0 || name.length > RELATED_RECORD_MAX_LENGTH) return null;
  return { documentId, name };
}

/**
 * The relations the assessment's risk list names (D-34). Owners cross as ActiveUserSummary (id and display
 * name only), exactly as a released assessment already names its analysts.
 */
export const ASSESSMENT_RISK_LIST_POPULATE = {
  informationSystemImpacted: true,
  informationAssetImpacted: true,
  riskOwner: true,
  treatmentOwner: true,
} as const;

/**
 * D-34: one Risk in the assessment's risk list (AssessmentRiskListItem), the read both actors' released views
 * render: the statement, the affected system and asset, the inherent and residual likelihood, consequence and
 * rating, the treatment action, plan and status, and the risk owner, treatment owner and target date (brief §8).
 * Analyst working facts (issue, cause, rationales, escalation, comments, classification, exemption) never cross.
 * The Risk create and update responses keep projectRiskSummary's five fields (research Pitfall 9).
 */
export function projectAssessmentRiskListItem(document: RecordValue): RecordValue {
  return {
    documentId: document.documentId,
    riskNumber: document.riskNumber,
    riskStatement: document.riskStatement ?? null,
    informationSystemImpacted: projectRiskRelatedRecord(document.informationSystemImpacted),
    informationAssetImpacted: projectRiskRelatedRecord(document.informationAssetImpacted),
    inherentLikelihood: document.inherentLikelihood ?? null,
    highestInherentConsequence: document.highestInherentConsequence ?? null,
    inherentRating: document.inherentRating ?? null,
    residualLikelihood: document.residualLikelihood ?? null,
    highestResidualConsequence: document.highestResidualConsequence ?? null,
    residualRating: document.residualRating ?? null,
    treatmentAction: document.treatmentAction ?? null,
    treatmentPlan: document.treatmentPlan ?? null,
    treatmentStatus: document.treatmentStatus ?? null,
    riskOwner: projectUser(document.riskOwner),
    treatmentOwner: projectUser(document.treatmentOwner),
    targetDate: document.targetDate ?? null,
    // Phase 18 (D-22; the Phase 18 amendment to phase-17-participant-read.md): why each rating departs from the matrix,
    // beside its rating in both actors' released views and the participant read (17.1 D-47).
    inherentRatingOverrideReason: typeof document.inherentRatingOverrideReason === "string" ? document.inherentRatingOverrideReason : null,
    residualRatingOverrideReason: typeof document.residualRatingOverrideReason === "string" ? document.residualRatingOverrideReason : null,
  };
}

/**
 * Phase 17 (D-26; T-17-17): whether a Risk is still being prepared for participants: it holds an AI-proposed value a
 * Security Analyst has not confirmed (Phase 12's per-field state), or an open AI proposal item (Phase 15's fold, as
 * openRiskProposalSummary reads it; `openProposalRiskIds`). A stored provenance that does not read fails closed: the
 * Risk stays masked until an administrator repairs it, as release readiness keeps it outstanding (CR-01).
 */
export function isRiskBeingPrepared(document: RecordValue, openProposalRiskIds: ReadonlySet<string>): boolean {
  if (typeof document.documentId === "string" && openProposalRiskIds.has(document.documentId)) return true;
  const stored = document.aiProvenance;
  if (stored === null || stored === undefined) return false;
  const provenance = parseRiskAiProvenance(stored);
  return provenance === null || proposedFieldsOf(provenance).length > 0;
}

const PARTICIPANT_RISK_FACTS = ["issueStatement", "riskCause", "potentialImpact", "inherentRatingRationale", "residualRatingRationale"] as const;

/**
 * Phase 17 (D-25, D-26; W9): one Risk in a participant's risk list (ParticipantRiskListItem): Phase 10 D-34's released
 * fields, the issue statement, cause, impact and rating rationales, and `beingPrepared`. A Risk being prepared projects
 * as its id and number with every other field null, so no unreviewed AI value reaches a participant. Analyst working
 * facts (escalation, comments, classification, exemption, provenance, withdrawal) never cross.
 */
export function projectParticipantRisk(document: RecordValue, options: { beingPrepared: boolean }): RecordValue {
  const item: RecordValue = { ...projectAssessmentRiskListItem(document) };
  for (const field of PARTICIPANT_RISK_FACTS) item[field] = typeof document[field] === "string" ? document[field] : null;
  if (!options.beingPrepared) return { ...item, beingPrepared: false };
  const masked: RecordValue = {};
  for (const key of Object.keys(item)) masked[key] = null;
  return { ...masked, documentId: document.documentId, riskNumber: document.riskNumber, beingPrepared: true };
}

/** D-31: at most this many applicable controls cross on one picker Risk Type (the Administration relation bound). */
/* A stored `date` column as `YYYY-MM-DD`, or null. */
function calendarDateOrNull(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/u.test(value) ? value.slice(0, 10) : null;
}

/**
 * Phase 17.1 (17.1-09; D-20, D-34; ASSESS-20 criterion 1): the Security Analyst's recommendation a decider's form is
 * pre-filled from (RiskRecommendation): the action, its advice, the suggested treatment owner and resolve date, before
 * release only (release writes each risk's decision into these fields). Null with no recommended action.
 */
export function projectRiskRecommendation(document: RecordValue): RecordValue | null {
  if (document.treatmentAction !== "Accept" && document.treatmentAction !== "Treat") return null;
  return {
    treatmentAction: document.treatmentAction,
    advice: typeof document.treatmentPlan === "string" ? document.treatmentPlan : null,
    suggestedTreatmentOwner: projectUser(document.treatmentOwner),
    suggestedResolveDate: calendarDateOrNull(document.treatmentResolveDate),
  };
}

/**
 * Phase 17.1 (17.1-09; D-26, D-36, D-47 as amended; record 2 "What Participants Read"): one active Risk in a participant's
 * risk list with what its deciders read: Phase 17's item (projectParticipantRisk, unchanged, so the decision
 * fingerprint's allowlist still equals it), the analyst's recommendation before release, and the decision block
 * (the executive approver's name, the decision state, the authority, the standing acts and their trail without a
 * withdrawal's void, and the viewer's own acts) from the one projector. A Risk being prepared reads no recommendation,
 * no decision and no act. The decision scope's fingerprints and snapshots are never projected.
 */
export function projectParticipantRiskWithDecision(document: RecordValue, options: {
  beingPrepared: boolean;
  released: boolean;
  acceptance: ParticipantAcceptanceInput;
}): RecordValue {
  const item = projectParticipantRisk(document, { beingPrepared: options.beingPrepared });
  if (options.beingPrepared) {
    return { ...item, recommendation: null, executiveApprover: null, acceptanceState: null, authority: null, decisions: [], viewerActs: [] };
  }
  const { facts, viewerId } = options.acceptance;
  const scoped = facts.risks.find((risk) => risk.documentId === document.documentId) ?? document;
  const block = projectRiskDecisionBlock({
    viewer: "participant",
    viewerId,
    risk: scoped,
    rows: facts.rows.filter((row) => row.riskId === document.documentId),
    openRoundNumber: facts.openRoundNumber,
    today: facts.today,
    // 22-07 (D-11; ruling 10): the open round's criteria snapshot during a round, the appetite in force otherwise.
    appetite: facts.appetite,
  });
  return { ...item, recommendation: options.released ? null : projectRiskRecommendation(document), ...block };
}

const RISK_TYPE_APPLICABLE_CONTROL_LIMIT = 1_000;

/**
 * D-31: the picker's Risk Type with its bounded applicable-control summary (RiskTypeApplicableControl), so the
 * mitigation control picker offers the controls that apply to a Risk's type first. Each control is exactly its
 * document id, number, name and framework within the Administration record's 1-255 bounds; a control outside
 * them is left out rather than served partially. The controls stay sorted by control number.
 */
export function projectRiskTypeSummary(document: RecordValue): RecordValue {
  const applicableControls = Array.isArray(document.applicableControls)
    ? document.applicableControls
      .flatMap((control) => {
        const summary = projectControlImplementationControlSummary(control);
        return summary ? [summary] : [];
      })
      .sort((left, right) => String(left.controlNumber).localeCompare(String(right.controlNumber)))
      .slice(0, RISK_TYPE_APPLICABLE_CONTROL_LIMIT)
    : [];
  return {
    documentId: document.documentId,
    name: document.name,
    description: document.description ?? null,
    applicableControls,
  };
}

export function projectControlSummary(document: RecordValue): RecordValue {
  const description = typeof document.description === "string"
    ? document.description.slice(0, 65_535)
    : null;
  return {
    documentId: document.documentId,
    controlNumber: document.controlNumber,
    name: document.name,
    description,
  };
}

export function projectActiveUserSummary(document: RecordValue): RecordValue {
  return { documentId: document.documentId, displayName: document.displayName };
}

const CONTROL_SUMMARY_FIELDS = ["documentId", "controlNumber", "name", "framework"] as const;
const CONTROL_SUMMARY_MAX_LENGTH = 255;

/**
 * D-34: the bounded summary of the control a mitigation control implements (the contract's
 * ControlImplementationControlSummary, with the Administration control record's 1-255 bounds), so every
 * reader names the control without its id. It is null when the control is not populated or a field falls
 * outside those bounds, never a partial or unbounded object.
 */
export function projectControlImplementationControlSummary(control: unknown): RecordValue | null {
  if (!isRecord(control)) return null;
  const summary: RecordValue = {};
  for (const field of CONTROL_SUMMARY_FIELDS) {
    const value = control[field];
    if (typeof value !== "string" || value.length === 0 || value.length > CONTROL_SUMMARY_MAX_LENGTH) return null;
    summary[field] = value;
  }
  return summary;
}

export function projectControlImplementationSummary(document: RecordValue): RecordValue {
  return {
    documentId: document.documentId,
    control: isRecord(document.control) && typeof document.control.documentId === "string"
      ? document.control.documentId
      : document.control,
    controlSummary: projectControlImplementationControlSummary(document.control),
    controlOwner: projectUser(document.controlOwner),
    controlStatus: document.controlStatus ?? null,
    effectivenessRating: document.effectivenessRating ?? null,
    evidence: document.evidence ?? null,
    implementationDueDate: document.implementationDueDate ?? null,
    implementedDate: document.implementedDate ?? null,
    reviewDate: document.reviewDate ?? null,
  };
}

/*
 * Phase 17 (D-52; ASSESS-23 criteria 1 and 2; docs/contract-gaps/phase-17-participant-read.md "The People Search"): the
 * one hardened people search, for every caller. A term of 2 to 100 characters after trimming, and no other query key;
 * at most 20 eligible people. A refusal names its closed reason, which the people.search line logs (D-54).
 */
export const PEOPLE_SEARCH_MIN_LENGTH = 2;
export const PEOPLE_SEARCH_MAX_LENGTH = 100;
export { PEOPLE_SEARCH_LIMIT } from "../../../csrm/people/eligible-person";

/** The closed refusal reasons, one vocabulary with the people.search line's. */
export type PeopleSearchRefusalReason = PeopleSearchSecurityEventReason;

export type PeopleSearchQuery = { ok: true; term: string } | { ok: false; reason: PeopleSearchRefusalReason };

export function parsePeopleSearchQuery(query: unknown): PeopleSearchQuery {
  if (!isRecord(query) || Object.keys(query).some((key) => key !== "search")) return { ok: false, reason: "UNKNOWN_PARAMETER" };
  if (query.search === undefined) return { ok: false, reason: "TERM_MISSING" };
  // A repeated or structured `search` is not a term.
  if (typeof query.search !== "string") return { ok: false, reason: "UNKNOWN_PARAMETER" };
  const term = query.search.trim();
  if (term.length === 0) return { ok: false, reason: "TERM_MISSING" };
  if (term.length < PEOPLE_SEARCH_MIN_LENGTH) return { ok: false, reason: "TERM_TOO_SHORT" };
  if (term.length > PEOPLE_SEARCH_MAX_LENGTH) return { ok: false, reason: "TERM_TOO_LONG" };
  return { ok: true, term };
}

/**
 * The term a people.search line records (research A6): the trimmed term for a search, a short term and an unknown
 * parameter beside a term within the bound; null for an over-long, missing or malformed term, which is never echoed.
 */
export function peopleSearchLogTerm(query: unknown, parsed: PeopleSearchQuery): string | null {
  if (parsed.ok) return parsed.term;
  if (parsed.reason !== "TERM_TOO_SHORT" && parsed.reason !== "UNKNOWN_PARAMETER") return null;
  if (!isRecord(query) || typeof query.search !== "string") return null;
  const term = query.search.trim();
  return term.length > 0 && term.length <= PEOPLE_SEARCH_MAX_LENGTH ? term : null;
}
