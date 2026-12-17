import type { Database } from "@strapi/database";

import { activeRiskSql } from "../../../csrm/active-risk";
import { criteriaAppetite, criteriaFor } from "../../../csrm/configuration/round-criteria";
import { isException, RISK_RATINGS } from "../../../csrm/risk-scale";
import { normalizeDateTime } from "../../../csrm/insights/utc-date";
import { literalContains } from "../../csrm-assessment-request/services/review-queue-repository";
import {
  ASSESSMENT_STAGES,
  deriveAssessmentStage,
  openAcceptanceRoundOf,
  PARTICIPATION_SQL_NAMES,
  PARTICIPANT_PARTS,
  pendingAcceptanceActOf,
  participationFactsFrom,
  type RoundExceptionRatings,
  participationOf,
  whereViewerParticipates,
  type AssessmentStage,
  type ParticipantPart,
} from "../../../csrm/assessment-participation";
import {
  assertAssessmentCollectionKeys,
  assessmentOwnerCollectionDocumentId,
  AssessmentScopeError,
  parseAssessmentCollectionPage,
  parseAssessmentCollectionSort,
  parseAssessmentCollectionValues,
  projectAssessmentRatingSummary,
  projectMyRiskAssessmentSummary,
  RESIDUAL_RATING_LADDER,
  type AssessmentCollectionValues,
  type AssessmentPagination,
  type AssessmentRiskSummary,
} from "./assessment-scope";
import {
  isReleasedAssessment,
  whereAssessmentReadable,
  whereAssessmentReleased,
  withParticipationFacts,
} from "./released-assessment-read";

/*
 * My risk assessments as one repository (Phase 17 D-28, D-29; ASSESS-22 criterion 5; docs/contract-gaps/
 * phase-17-participant-read.md; the review-queue repository's pattern). Every list, count, summary and export of the
 * assessments a person takes part in reads the participant SQL predicate here, through the one record-read check's SQL
 * twin (whereAssessmentReadable, which delegates to assessment-participation.ts's whereViewerMayReadAssessment), so the
 * rows, their total, the rating summary and the My export never disagree, and nothing here restates who participates:
 * the parts and owned Risks of each hydrated item come from participationOf over the loaded facts, which also checks
 * each item again in memory (BE1-06: a record that left the scope between the two reads is not shown).
 *
 * - The list holds every assessment the viewer may read now, for every actor, a Security Analyst included (their own
 *   participations only): from the gate on, the Requestor and each current owner of a non-withdrawn Risk; with no gate
 *   (legacy), the Requestor once released (D-22, D-23).
 * - Its closed filters are the shared collection filters (assessment-scope.ts) and Phase 17's three: `filters[part]`,
 *   `filters[stage]` and `filters[awaiting]` (me, and Phase 17.1's decision and any). Every filter narrows the
 *   participant scope; none widens it (T-17-22).
 * - Each item carries the derived stage (D-06), the viewer's parts and owned Risk count, the open or latest response
 *   round's number, the open round's openedAt, and whether the viewer's response in the open round is awaited
 *   (requested or draft) or a saved draft (RD-B1), all read in one batched round read and one response read per page.
 * - The rating summary counts the participations that are released (whereAssessmentReleased).
 *
 * Every table and column the raw queries name is a server constant or is resolved from Strapi's metadata; every value
 * is bound. These are reads outside any transaction (the list, its summary and its export open none), so each runs on
 * the connection.
 */

type Knex = Database["connection"];
type QueryBuilder = ReturnType<Knex["queryBuilder"]>;
type RecordValue = Record<string, unknown>;
type Documents = { findMany: (query: RecordValue) => Promise<RecordValue[]> };

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";

/** The stages My risk assessments can hold, and so the closed values of `filters[stage]`: never `not-shared` (D-23). */
export const MY_RISK_ASSESSMENT_STAGES = ASSESSMENT_STAGES.filter((stage) => stage !== "not-shared") as readonly Exclude<AssessmentStage, "not-shared">[];
export type MyRiskAssessmentStage = (typeof MY_RISK_ASSESSMENT_STAGES)[number];

/**
 * `filters[awaiting]`'s closed values (17.1-PLAN-CHECK iteration 2, B4): `me` keeps Phase 17's meaning, the viewer's
 * response awaited in an open response round, for every web caller; Phase 17.1 (D-50) adds `decision`, a decision or an
 * approval of the viewer's waiting in the open acceptance round, and `any`, either (the sidebar figure, UI-D13).
 */
export const MY_RISK_ASSESSMENT_AWAITING = ["me", "decision", "any"] as const;
export type MyRiskAssessmentAwaiting = (typeof MY_RISK_ASSESSMENT_AWAITING)[number];

/** The response statuses that leave a response awaited from its participant (17-03's response vocabulary). */
const AWAITED_RESPONSE_STATUSES = ["requested", "draft"] as const;

/** The most items one page or one export batch hydrates. */
export const MAX_MY_RISK_ASSESSMENT_HYDRATION = 500;

/** The viewer, as the policy resolved them: their IdamBox User documentId and numeric row id (never a query value). */
export type MyRiskAssessmentViewer = { readonly documentId: string; readonly rowId: number };

/** The parsed filters: the shared collection values and Phase 17's three. */
export type MyRiskAssessmentFilters = AssessmentCollectionValues & {
  readonly part: ParticipantPart | undefined;
  readonly stage: MyRiskAssessmentStage | undefined;
  readonly awaiting: MyRiskAssessmentAwaiting | undefined;
};

/** One parsed read: its filters, its order, and its page (null for an export, which holds the list whole). */
export type MyRiskAssessmentQuery = {
  readonly filters: MyRiskAssessmentFilters;
  readonly sort: readonly string[];
  readonly pagination: AssessmentPagination | null;
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalid(): never {
  throw new AssessmentScopeError(400, "CSRM assessment collection query is invalid.");
}

/**
 * The viewer of My risk assessments, its rating summary and its export: the IdamBox User the policy resolved for the
 * owner collection scope, with the numeric row id the policy read (`csrmAuthorization.viewerId`). Anything else is 403.
 */
export function myRiskAssessmentViewer(state: unknown): MyRiskAssessmentViewer {
  const documentId = assessmentOwnerCollectionDocumentId(state);
  const authorization = isRecord(state) && isRecord(state.csrmAuthorization) ? state.csrmAuthorization : null;
  const rowId = authorization?.viewerId;
  if (typeof rowId !== "number" || !Number.isSafeInteger(rowId) || rowId < 1) throw new AssessmentScopeError(403);
  return { documentId, rowId };
}

function closedValue<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !allowed.includes(value as T)) invalid();
  return value as T;
}

/**
 * My risk assessments' closed parser (D-28; T-17-22): the shared collection keys and values, the sort, a page when
 * `paged` (an export refuses page and pageSize, D-05), and `filters` holding at most `part` (requestor, risk-owner,
 * executive-approver), `stage` (every stage but not-shared, awaiting-acceptance included) and `awaiting` (me, decision,
 * any). Anything else is a 400: an unknown key or value, a repeated parameter or an operator object.
 */
export function parseMyRiskAssessmentFilters(query: unknown, options: { paged: boolean }): MyRiskAssessmentQuery {
  if (!isRecord(query)) invalid();
  assertAssessmentCollectionKeys(query, ["filters"]);
  if (!options.paged && (query.page !== undefined || query.pageSize !== undefined)) invalid();
  const values = parseAssessmentCollectionValues(query);
  const sort = parseAssessmentCollectionSort(query.sort);
  const pagination = options.paged ? parseAssessmentCollectionPage(query) : null;
  const own = query.filters;
  if (own !== undefined && !isRecord(own)) invalid();
  if (own && Object.keys(own).some((key) => !["part", "stage", "awaiting"].includes(key))) invalid();
  return {
    filters: {
      ...values,
      // Phase 17.1 (D-50; UI-D13): the executive approver's part and the acceptance stage are filters too.
      part: closedValue(own?.part, PARTICIPANT_PARTS),
      stage: closedValue(own?.stage, MY_RISK_ASSESSMENT_STAGES),
      awaiting: closedValue(own?.awaiting, MY_RISK_ASSESSMENT_AWAITING),
    },
    sort,
    pagination,
  };
}

/* ------------------------------------------------------------------------------------------------------------------
 * Names: the rounds and responses tables, their links and columns, resolved from Strapi's metadata (research Pitfall
 * 5), and checked as plain identifiers before any query names them.
 * ---------------------------------------------------------------------------------------------------------------- */

type Link = { table: string; from: string; to: string };
type SqlNames = {
  rounds: string;
  roundAssessment: Link;
  roundColumns: { kind: string; number: string; openedAt: string; closedAt: string; criteria: string };
  responses: string;
  responseRound: Link;
  responseResponder: Link;
  responseStatus: string;
};

type Metadata = { get: (uid: string) => { tableName?: unknown; attributes?: Record<string, { columnName?: unknown; joinTable?: { name?: unknown; joinColumn?: { name?: unknown }; inverseJoinColumn?: { name?: unknown } } }> } | undefined };

const SQL_IDENTIFIER = /^[a-z][a-z0-9_]*$/u;

function identifier(value: unknown, label: string): string {
  if (typeof value !== "string" || !SQL_IDENTIFIER.test(value)) throw new Error(`CSRM participation repository cannot resolve ${label}.`);
  return value;
}

function resolveSqlNames(metadata: Metadata): SqlNames {
  const model = (uid: string) => {
    const found = metadata.get(uid);
    if (!found) throw new Error(`CSRM participation repository cannot resolve ${uid}.`);
    return found;
  };
  const column = (uid: string, attribute: string) => identifier(model(uid).attributes?.[attribute]?.columnName, `${uid}.${attribute}`);
  const link = (uid: string, attribute: string): Link => {
    const joinTable = model(uid).attributes?.[attribute]?.joinTable;
    return {
      table: identifier(joinTable?.name, `${uid}.${attribute}`),
      from: identifier(joinTable?.joinColumn?.name, `${uid}.${attribute}`),
      to: identifier(joinTable?.inverseJoinColumn?.name, `${uid}.${attribute}`),
    };
  };
  return {
    rounds: identifier(model(ROUND_UID).tableName, ROUND_UID),
    roundAssessment: link(ROUND_UID, "assessment"),
    roundColumns: { kind: column(ROUND_UID, "kind"), number: column(ROUND_UID, "number"), openedAt: column(ROUND_UID, "openedAt"), closedAt: column(ROUND_UID, "closedAt"), criteria: column(ROUND_UID, "criteria") },
    responses: identifier(model(RESPONSE_UID).tableName, RESPONSE_UID),
    responseRound: link(RESPONSE_UID, "round"),
    responseResponder: link(RESPONSE_UID, "responder"),
    responseStatus: column(RESPONSE_UID, "status"),
  };
}

type RepositoryStrapi = { db: { connection: Knex; metadata: Metadata }; documents: (uid: string) => Documents };

function repositoryStrapi(strapi: unknown): RepositoryStrapi {
  if (!isRecord(strapi) || !isRecord(strapi.db) || typeof strapi.db.connection !== "function" || typeof strapi.documents !== "function") {
    throw new Error("CSRM participation repository is unavailable.");
  }
  return strapi as unknown as RepositoryStrapi;
}

/* ------------------------------------------------------------------------------------------------------------------
 * The criteria: the participant predicate, then each filter, over the assessment row `a`.
 * ---------------------------------------------------------------------------------------------------------------- */

/* EXISTS: the assessment row `a` is released, read through its owning request (the released half's SQL form). */
function releasedRow(query: QueryBuilder): void {
  const { assessments, requests, assessmentRequestLink: link } = PARTICIPATION_SQL_NAMES;
  query.from(`${assessments} as my_rel`)
    .join(`${link.table} as my_rel_l`, `my_rel_l.${link.from}`, "my_rel.id")
    .join(`${requests} as my_rel_r`, "my_rel_r.id", `my_rel_l.${link.to}`)
    .whereRaw("my_rel.id = a.id");
  whereAssessmentReleased(query, { assessmentAlias: "my_rel", requestAlias: "my_rel_r" });
  query.select("my_rel.id");
}

/* EXISTS: the assessment row `a` has an open response round. */
function openResponseRound(names: SqlNames) {
  return (query: QueryBuilder): void => {
    const { rounds, roundAssessment: link, roundColumns: column } = names;
    query.from(`${rounds} as my_or`)
      .join(`${link.table} as my_orl`, `my_orl.${link.from}`, "my_or.id")
      .whereRaw(`my_orl.${link.to} = a.id`)
      .where(`my_or.${column.kind}`, "response")
      .whereNull(`my_or.${column.closedAt}`)
      .select("my_or.id");
  };
}

/* EXISTS: the assessment row `a` has an open acceptance round (Phase 17.1 D-22). */
function openAcceptanceRound(query: QueryBuilder): void {
  openAcceptanceRoundOf(query, "a.id");
}

/* EXISTS: the open acceptance round of the assessment row `a` waits on a decision or an approval of the viewer's (D-50). */
function awaitedDecision(viewerRowId: number) {
  return (query: QueryBuilder): void => {
    pendingAcceptanceActOf(query, { assessmentIdColumn: "a.id", actor: { rowId: viewerRowId }, act: "any" });
  };
}

/* EXISTS: the viewer's response in an open response round of the assessment row `a` is awaited (requested or draft). */
function awaitedResponse(names: SqlNames, viewerRowId: number) {
  return (query: QueryBuilder): void => {
    const { rounds, roundAssessment, roundColumns: column, responses, responseRound, responseResponder } = names;
    query.from(`${responses} as my_rr`)
      .join(`${responseRound.table} as my_rrl`, `my_rrl.${responseRound.from}`, "my_rr.id")
      .join(`${rounds} as my_rro`, "my_rro.id", `my_rrl.${responseRound.to}`)
      .join(`${roundAssessment.table} as my_rral`, `my_rral.${roundAssessment.from}`, "my_rro.id")
      .join(`${responseResponder.table} as my_rpl`, `my_rpl.${responseResponder.from}`, "my_rr.id")
      .whereRaw(`my_rral.${roundAssessment.to} = a.id`)
      .where(`my_rro.${column.kind}`, "response")
      .whereNull(`my_rro.${column.closedAt}`)
      .where(`my_rpl.${responseResponder.to}`, viewerRowId)
      .whereIn(`my_rr.${names.responseStatus}`, [...AWAITED_RESPONSE_STATUSES])
      .select("my_rr.id");
  };
}

/* EXISTS: the assessment row `a`'s owning request's title contains the literal term. */
function requestTitleContains(pattern: string) {
  return (query: QueryBuilder): void => {
    const { requests, assessmentRequestLink: link } = PARTICIPATION_SQL_NAMES;
    query.from(`${link.table} as my_ql`)
      .join(`${requests} as my_qr`, "my_qr.id", `my_ql.${link.to}`)
      .whereRaw(`my_ql.${link.from} = a.id`)
      .whereRaw("LOWER(my_qr.title) LIKE LOWER(?) ESCAPE '!'", [pattern])
      .select("my_ql.id");
  };
}

type Criteria = { viewer: MyRiskAssessmentViewer; filters: MyRiskAssessmentFilters; documentIds?: readonly string[] };

function applyCriteria(query: QueryBuilder, names: SqlNames, criteria: Criteria): QueryBuilder {
  const { viewer, filters } = criteria;
  // The participant predicate: what the viewer may read now (D-22, D-23), through the record-read check's SQL twin.
  whereAssessmentReadable(query, { assessmentAlias: "a", viewerId: viewer.rowId });
  if (filters.part !== undefined) whereViewerParticipates(query, { viewerId: viewer.rowId, assessmentIdColumn: "a.id", part: filters.part });
  if (filters.q !== undefined) {
    // D-02 item 2: the number, the summary or the request's title, matched literally and case-insensitively.
    const pattern = literalContains(filters.q);
    query.where((matches) => {
      matches.whereRaw("LOWER(a.assessment_number) LIKE LOWER(?) ESCAPE '!'", [pattern])
        .orWhereRaw("LOWER(a.summary) LIKE LOWER(?) ESCAPE '!'", [pattern])
        .orWhereExists(requestTitleContains(pattern));
    });
  }
  if (filters.status !== undefined) query.where("a.assessment_status", filters.status);
  /*
   * UL-01 (the pilot's revised fix; X-10): a participant never reads a rating before release (BA-02), so the overall
   * rating matches released assessments only, through the released half the rating summary reads: each of its counts is
   * this filter's total, in the list, its count and the My export alike.
   */
  if (filters.overallRating !== undefined) query.where("a.overall_rating", filters.overallRating).whereExists(releasedRow);
  // The release range bounds the approval instant; a datetime column binds JS Dates on every database.
  if (filters.approvedFromInstant !== undefined) query.where("a.approval_date", ">=", filters.approvedFromInstant);
  if (filters.approvedBeforeInstant !== undefined) query.where("a.approval_date", "<", filters.approvedBeforeInstant);
  /*
   * The stage, as deriveAssessmentStage derives it (D-06; Phase 17.1 D-47): released first, then an open response round,
   * then an open acceptance round, then the gate.
   */
  if (filters.stage === "released") query.whereExists(releasedRow);
  else if (filters.stage === "released-for-response") query.whereNotExists(releasedRow).whereExists(openResponseRound(names));
  else if (filters.stage === "awaiting-acceptance") {
    query.whereNotExists(releasedRow).whereNotExists(openResponseRound(names)).whereExists(openAcceptanceRound);
  } else if (filters.stage === "with-security-analyst") {
    query.whereNotExists(releasedRow).whereNotExists(openResponseRound(names)).whereNotExists(openAcceptanceRound)
      .whereNotNull(`a.${PARTICIPATION_SQL_NAMES.gateColumn}`);
  }
  // B4: me is the viewer's awaited response, decision a pending act of theirs in the open acceptance round, any either.
  if (filters.awaiting === "me") query.whereExists(awaitedResponse(names, viewer.rowId));
  else if (filters.awaiting === "decision") query.whereExists(awaitedDecision(viewer.rowId));
  else if (filters.awaiting === "any") {
    query.where((waiting) => {
      waiting.whereExists(awaitedResponse(names, viewer.rowId)).orWhereExists(awaitedDecision(viewer.rowId));
    });
  }
  if (criteria.documentIds !== undefined) query.whereIn("a.document_id", [...criteria.documentIds]);
  return query;
}

/** A parsed sort field names a column only through this closed map. */
const SORT_COLUMNS: Readonly<Record<string, string>> = Object.freeze({
  generatedDate: "a.generated_date",
  approvalDate: "a.approval_date",
  assessmentNumber: "a.assessment_number",
  assessmentStatus: "a.assessment_status",
});

/*
 * The list's order (assessment-scope.ts's parsed sort: the chosen field, then the assessment number). NULL sorts as the
 * smallest value in both directions, SQLite's native order, kept on PostgreSQL by the CASE term; the row id is the final
 * tiebreak, so pages never overlap.
 */
function applyOrder(query: QueryBuilder, sort: readonly string[]): void {
  for (const entry of sort) {
    const [field, direction] = entry.split(":");
    const column = SORT_COLUMNS[field ?? ""];
    if (!column || (direction !== "asc" && direction !== "desc")) invalid();
    query.orderByRaw(`CASE WHEN ${column} IS NULL THEN 0 ELSE 1 END ${direction === "desc" ? "DESC" : "ASC"}`).orderBy(column, direction);
  }
  query.orderBy("a.id", "asc");
}

function assessmentRows(strapi: RepositoryStrapi): QueryBuilder {
  return strapi.db.connection.queryBuilder().from(`${PARTICIPATION_SQL_NAMES.assessments} as a`);
}

/** How many assessments the viewer's list holds under `filters`: the same criteria as its rows (D-28). */
export async function countMyRiskAssessments(strapi: unknown, input: { viewer: MyRiskAssessmentViewer; filters: MyRiskAssessmentFilters }): Promise<number> {
  const s = repositoryStrapi(strapi);
  const row = await applyCriteria(assessmentRows(s), resolveSqlNames(s.db.metadata), input).countDistinct({ total: "a.id" }).first() as RecordValue | undefined;
  // PostgreSQL returns COUNT as a string.
  return Number(row?.total ?? 0);
}

/** The documentIds of the viewer's list under `filters`, in its order, from `start`, at most `limit`. */
export async function selectMyRiskAssessmentIds(strapi: unknown, input: Criteria & { sort: readonly string[]; start: number; limit: number }): Promise<string[]> {
  const s = repositoryStrapi(strapi);
  const query = applyCriteria(assessmentRows(s), resolveSqlNames(s.db.metadata), input).select("a.document_id");
  applyOrder(query, input.sort);
  const rows = await query.offset(input.start).limit(input.limit) as RecordValue[];
  return rows.map((row) => row.document_id).filter((documentId): documentId is string => typeof documentId === "string");
}

/* ------------------------------------------------------------------------------------------------------------------
 * Hydration: the page's documents, their Risk summaries, their rounds and the viewer's responses, each one batched read.
 * ---------------------------------------------------------------------------------------------------------------- */

/*
 * The residual rating ladder as ranks, 1 (Low) to 4 (Critical), in RESIDUAL_RATING_LADDER's order; any other value, null
 * included, has no rank. Constant SQL: no caller value reaches it.
 */
const RESIDUAL_RANK_SQL = "MAX(CASE r.residual_rating WHEN 'Low' THEN 1 WHEN 'Moderate' THEN 2 WHEN 'High' THEN 3 WHEN 'Critical' THEN 4 END)";

/**
 * D-31 (research Pitfall 9): each listed assessment's Risk count and highest residual rating, from one grouped aggregate
 * restricted to the page's assessments, never a per-Risk populate. Only positive integer ids are bound. Phase 16 D-13:
 * every assessment list counts and rates active Risks only (activeRiskSql), so a withdrawn Risk sets neither figure.
 * PostgreSQL returns the aggregates as strings, so both read through Number(). An assessment with no Risk has no row,
 * and the projection reads it as 0 and null; a Risk with no rating, or one off the ladder, has no rank.
 */
export async function riskSummariesFor(connection: Knex, assessmentIds: readonly unknown[]): Promise<Map<number, AssessmentRiskSummary>> {
  const ids = [...new Set(assessmentIds.filter((id): id is number => Number.isSafeInteger(id) && (id as number) > 0))];
  const summaries = new Map<number, AssessmentRiskSummary>();
  if (ids.length === 0) return summaries;
  const rows = await connection("csrm_risks_assessment_lnk as l")
    .join("csrm_risks as r", "r.id", "l.csrm_risk_id")
    .whereIn("l.csrm_assessment_id", ids)
    .whereRaw(activeRiskSql("r"))
    .groupBy("l.csrm_assessment_id")
    .select(
      "l.csrm_assessment_id as assessment_id",
      connection.raw("COUNT(DISTINCT r.id) as risk_count"),
      connection.raw(`${RESIDUAL_RANK_SQL} as highest_rank`),
    ) as Array<{ assessment_id: unknown; risk_count: unknown; highest_rank: unknown }>;
  for (const row of rows) {
    const rank = row.highest_rank === null || row.highest_rank === undefined ? null : Number(row.highest_rank);
    summaries.set(Number(row.assessment_id), {
      riskCount: Number(row.risk_count),
      highestResidualRating: rank !== null && Number.isInteger(rank) ? RESIDUAL_RATING_LADDER[rank - 1] ?? null : null,
    });
  }
  return summaries;
}

/** One assessment's response rounds as a list item reads them (D-06; RD-B1). */
export type AssessmentRoundFacts = {
  /** The open response round's number, else the latest response round's, else null. */
  readonly roundNumber: number | null;
  /** Whether a response round is open. */
  readonly open: boolean;
  /** The open response round's openedAt as an ISO instant; null when no round is open. */
  readonly openedAt: string | null;
  /** The viewer's response status in the open round; null when no round is open, no viewer was asked, or none exists. */
  readonly viewerResponseStatus: string | null;
};

const NO_ROUND: AssessmentRoundFacts = Object.freeze({ roundNumber: null, open: false, openedAt: null, viewerResponseStatus: null });

function wholeNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" && /^\d+$/u.test(value) ? Number(value) : Number.NaN;
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/**
 * The response rounds of the assessments with row ids `assessmentRowIds`, keyed by row id: one batched round read and,
 * when `viewerRowId` is given, one read of that viewer's responses in the open rounds. An assessment with no response
 * round is absent from the map (NO_ROUND).
 */
export async function loadAssessmentRoundFacts(strapi: unknown, assessmentRowIds: readonly unknown[], viewerRowId: number | null): Promise<Map<number, AssessmentRoundFacts>> {
  const s = repositoryStrapi(strapi);
  const ids = [...new Set(assessmentRowIds.filter((id): id is number => Number.isSafeInteger(id) && (id as number) > 0))];
  const facts = new Map<number, AssessmentRoundFacts>();
  if (ids.length === 0) return facts;
  const names = resolveSqlNames(s.db.metadata);
  const { rounds, roundAssessment: link, roundColumns: column } = names;
  const rows = await s.db.connection.queryBuilder().from(`${rounds} as ro`)
    .join(`${link.table} as rol`, `rol.${link.from}`, "ro.id")
    .whereIn(`rol.${link.to}`, ids)
    .where(`ro.${column.kind}`, "response")
    .select(`rol.${link.to} as assessment_id`, "ro.id as round_id", `ro.${column.number} as round_number`, `ro.${column.openedAt} as opened_at`, `ro.${column.closedAt} as closed_at`) as RecordValue[];
  type Round = { roundId: number; number: number; openedAt: Date | null; open: boolean };
  const byAssessment = new Map<number, Round[]>();
  for (const row of rows) {
    const assessmentId = wholeNumber(row.assessment_id);
    const roundId = wholeNumber(row.round_id);
    const number = wholeNumber(row.round_number);
    if (assessmentId === null || roundId === null || number === null) continue;
    const list = byAssessment.get(assessmentId) ?? [];
    list.push({ roundId, number, openedAt: normalizeDateTime(row.opened_at), open: row.closed_at === null || row.closed_at === undefined });
    byAssessment.set(assessmentId, list);
  }
  const openRounds = new Map<number, Round>();
  for (const [assessmentId, list] of byAssessment) {
    const open = list.filter((round) => round.open).sort((left, right) => right.number - left.number)[0];
    if (open) openRounds.set(assessmentId, open);
  }
  const statuses = new Map<number, string>();
  if (viewerRowId !== null && openRounds.size > 0) {
    if (!Number.isSafeInteger(viewerRowId) || viewerRowId < 1) throw new Error("CSRM participation repository viewer is invalid.");
    const { responses, responseRound, responseResponder } = names;
    const responseRows = await s.db.connection.queryBuilder().from(`${responses} as rr`)
      .join(`${responseRound.table} as rrl`, `rrl.${responseRound.from}`, "rr.id")
      .join(`${responseResponder.table} as rpl`, `rpl.${responseResponder.from}`, "rr.id")
      .whereIn(`rrl.${responseRound.to}`, [...openRounds.values()].map((round) => round.roundId))
      .where(`rpl.${responseResponder.to}`, viewerRowId)
      .select(`rrl.${responseRound.to} as round_id`, `rr.${names.responseStatus} as status`) as RecordValue[];
    for (const row of responseRows) {
      const roundId = wholeNumber(row.round_id);
      if (roundId !== null && typeof row.status === "string") statuses.set(roundId, row.status);
    }
  }
  for (const [assessmentId, list] of byAssessment) {
    const open = openRounds.get(assessmentId);
    const latest = Math.max(...list.map((round) => round.number));
    facts.set(assessmentId, {
      roundNumber: open ? open.number : latest,
      open: open !== undefined,
      openedAt: open?.openedAt ? open.openedAt.toISOString() : null,
      viewerResponseStatus: open ? statuses.get(open.roundId) ?? null : null,
    });
  }
  return facts;
}

/**
 * Phase 17.1 (D-47): the row ids, among `assessmentRowIds`, of the assessments with an acceptance round open, in one
 * batched read, for the stage awaiting-acceptance.
 */
export async function loadOpenAcceptanceAssessmentIds(strapi: unknown, assessmentRowIds: readonly unknown[]): Promise<Set<number>> {
  return new Set((await loadOpenAcceptanceRounds(strapi, assessmentRowIds)).keys());
}

/** Phase 17.2 (17.2-PLAN-CHECK ruling 7): an open acceptance round's number and when it was submitted (its opening). */
export type OpenAcceptanceRoundFact = { readonly number: number; readonly submittedAt: string | null };

/**
 * Phase 17.1 (D-47), widened by Phase 17.2 (ruling 7): the open acceptance round of each assessment among
 * `assessmentRowIds` that has one, keyed by row id, with its number and opening, in one batched read.
 */
export async function loadOpenAcceptanceRounds(strapi: unknown, assessmentRowIds: readonly unknown[]): Promise<Map<number, OpenAcceptanceRoundFact>> {
  const s = repositoryStrapi(strapi);
  const ids = [...new Set(assessmentRowIds.filter((id): id is number => Number.isSafeInteger(id) && (id as number) > 0))];
  const open = new Map<number, OpenAcceptanceRoundFact>();
  if (ids.length === 0) return open;
  const { rounds, roundAssessment: link, roundColumns: column } = resolveSqlNames(s.db.metadata);
  const rows = await s.db.connection.queryBuilder().from(`${rounds} as ro`)
    .join(`${link.table} as rol`, `rol.${link.from}`, "ro.id")
    .whereIn(`rol.${link.to}`, ids)
    .where(`ro.${column.kind}`, "acceptance")
    .whereNull(`ro.${column.closedAt}`)
    .select(`rol.${link.to} as assessment_id`, `ro.${column.number} as round_number`, `ro.${column.openedAt} as opened_at`) as RecordValue[];
  for (const row of rows) {
    const assessmentId = wholeNumber(row.assessment_id);
    const number = wholeNumber(row.round_number);
    if (assessmentId !== null) open.set(assessmentId, Object.freeze({ number: number ?? 0, submittedAt: normalizeDateTime(row.opened_at)?.toISOString() ?? null }));
  }
  return open;
}

/**
 * The viewer's pending acts on one assessment in its open acceptance round (D-50): risks to decide, decisions to approve,
 * and (Phase 17.2, ruling 7) of the risks to decide, those the viewer decides again because their decision was voided.
 */
export type PendingAcceptanceActs = { readonly decide: number; readonly approve: number; readonly redecide: number };

const NO_PENDING_ACTS: PendingAcceptanceActs = Object.freeze({ decide: 0, approve: 0, redecide: 0 });

/**
 * Phase 17.1 (D-50; UI-D13): the viewer's pending acts on each of the assessments with row ids `assessmentRowIds`, keyed by
 * row id, by the same SQL predicate as `filters[awaiting]=decision` (assessment-participation.ts's pendingAcceptanceActOf),
 * in one grouped read per act, so an item counts acts exactly when that filter lists it. An assessment with none is absent.
 */
/**
 * Phase 22 (D-11, D-14; 22 verification gap 1): the ratings the open acceptance round of each of `ids` makes the executive
 * approver's exception under the criteria it recorded at submission (criteriaFor: a round before Phase 22 reads the code
 * defaults; an unreadable snapshot fails the read closed, 22-07 decision 4), keyed by assessment row id.
 */
async function loadRoundExceptionRatings(s: RepositoryStrapi, ids: readonly number[]): Promise<RoundExceptionRatings> {
  const { rounds, roundAssessment: link, roundColumns: column } = resolveSqlNames(s.db.metadata);
  const rows = await s.db.connection.queryBuilder().from(`${rounds} as ro`)
    .join(`${link.table} as rol`, `rol.${link.from}`, "ro.id")
    .whereIn(`rol.${link.to}`, [...ids])
    .where(`ro.${column.kind}`, "acceptance")
    .whereNull(`ro.${column.closedAt}`)
    .select(`rol.${link.to} as assessment_id`, `ro.${column.criteria} as criteria`) as RecordValue[];
  const exceptions = new Map<number, readonly (typeof RISK_RATINGS)[number][]>();
  for (const row of rows) {
    const assessmentId = wholeNumber(row.assessment_id);
    if (assessmentId === null) continue;
    // SQLite stores the JSON column as text; PostgreSQL answers it parsed. Text that is not JSON is refused by criteriaFor.
    let criteria: unknown = row.criteria ?? null;
    if (typeof criteria === "string") {
      try { criteria = JSON.parse(criteria); } catch { /* left as text: criteriaFor refuses it */ }
    }
    const appetite = criteriaAppetite(criteriaFor({ criteria }));
    exceptions.set(assessmentId, Object.freeze(RISK_RATINGS.filter((rating) => isException(rating, appetite))));
  }
  return exceptions;
}

export async function loadPendingAcceptanceActs(strapi: unknown, assessmentRowIds: readonly unknown[], viewerRowId: number): Promise<Map<number, PendingAcceptanceActs>> {
  const s = repositoryStrapi(strapi);
  const ids = [...new Set(assessmentRowIds.filter((id): id is number => Number.isSafeInteger(id) && (id as number) > 0))];
  const acts = new Map<number, PendingAcceptanceActs>();
  if (ids.length === 0) return acts;
  const exceptions = await loadRoundExceptionRatings(s, ids);
  for (const act of ["decide", "approve"] as const) {
    const query = pendingAcceptanceActOf(s.db.connection.queryBuilder(), { assessmentIdColumn: "pa_ra.csrm_assessment_id", actor: { rowId: viewerRowId }, act, exceptions });
    const rows = await query.whereIn("pa_ra.csrm_assessment_id", ids)
      .clearSelect()
      .select("pa_ra.csrm_assessment_id as assessment_id")
      .countDistinct({ total: "pa_r.id" })
      .groupBy("pa_ra.csrm_assessment_id") as RecordValue[];
    for (const row of rows) {
      const assessmentId = wholeNumber(row.assessment_id);
      // PostgreSQL returns COUNT as a string.
      const total = wholeNumber(row.total);
      if (assessmentId === null || total === null || total < 1) continue;
      const before = acts.get(assessmentId) ?? NO_PENDING_ACTS;
      acts.set(assessmentId, Object.freeze({ ...before, [act]: total }));
    }
  }
  for (const [assessmentId, count] of await loadPendingRedecideCounts(s, ids, viewerRowId, exceptions)) {
    const before = acts.get(assessmentId) ?? NO_PENDING_ACTS;
    acts.set(assessmentId, Object.freeze({ ...before, redecide: count }));
  }
  return acts;
}

/**
 * Phase 17.2 (17.2-PLAN-CHECK ruling 7; 17.2-01's participant-read amendment): of the risks the viewer decides in each
 * open acceptance round (the same predicate as their pending decide acts), how many hold a void row that voided an act
 * of the viewer's, so they decide again: one read for the risks, then the acceptance module's two decision row reads.
 */
async function loadPendingRedecideCounts(s: ReturnType<typeof repositoryStrapi>, ids: readonly number[], viewerRowId: number, exceptions: RoundExceptionRatings): Promise<Map<number, number>> {
  const counts = new Map<number, number>();
  const query = pendingAcceptanceActOf(s.db.connection.queryBuilder(), { assessmentIdColumn: "pa_ra.csrm_assessment_id", actor: { rowId: viewerRowId }, act: "decide", exceptions });
  const pending = await query.whereIn("pa_ra.csrm_assessment_id", [...ids])
    .clearSelect()
    .distinct("pa_ra.csrm_assessment_id as assessment_id", "pa_r.document_id as risk_id") as RecordValue[];
  const riskAssessment = new Map<string, number>();
  for (const row of pending) {
    const assessmentId = wholeNumber(row.assessment_id);
    if (assessmentId !== null && typeof row.risk_id === "string") riskAssessment.set(row.risk_id, assessmentId);
  }
  if (riskAssessment.size === 0) return counts;
  // Read at call time: the acceptance module, which reads the decision rows, imports modules that import this one.
  const { loadVoidedActorRowIdsByRisk } = await import("./acceptance-rounds");
  const voidedActors = await loadVoidedActorRowIdsByRisk(s, [...riskAssessment.keys()]);
  const redecided = [...voidedActors].filter(([, actors]) => actors.has(viewerRowId)).map(([riskId]) => riskId);
  for (const riskId of redecided) {
    const assessmentId = riskAssessment.get(riskId);
    if (assessmentId !== undefined) counts.set(assessmentId, (counts.get(assessmentId) ?? 0) + 1);
  }
  return counts;
}

const CONTEST_POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const CONTEST_READ_PAGE = 1_000;

/** Phase 17.2 (D-16): one assessment's open contest points and the viewer's own answered ones. */
export type ContestPointListCounts = { readonly open: number; readonly viewerAnswered: number };

/**
 * Phase 17.2 (D-16; 17.2-07): the open contest points of each assessment among `assessmentDocumentIds`, and the
 * viewer's own answered ones (answered and not yet resolved or withdrawn), keyed by documentId, read from the points'
 * cached status in pages. An assessment with neither is absent.
 */
export async function loadContestPointListCounts(strapi: unknown, assessmentDocumentIds: readonly string[], viewerDocumentId: string | null): Promise<Map<string, ContestPointListCounts>> {
  const s = repositoryStrapi(strapi);
  const ids = [...new Set(assessmentDocumentIds.filter((id) => typeof id === "string" && id.length > 0))];
  const counts = new Map<string, { open: number; viewerAnswered: number }>();
  if (ids.length === 0) return counts;
  for (let start = 0; ; start += CONTEST_READ_PAGE) {
    const page = await s.documents(CONTEST_POINT_UID).findMany({
      filters: { assessment: { documentId: { $in: ids } }, status: { $in: ["open", "answered"] } },
      fields: ["status"],
      populate: { assessment: { fields: ["documentId"] }, raisedBy: { fields: ["documentId"] } },
      sort: ["id:asc"],
      start,
      limit: CONTEST_READ_PAGE,
    });
    for (const point of page) {
      const assessment = typeof point.assessment === "object" && point.assessment !== null ? (point.assessment as RecordValue).documentId : null;
      if (typeof assessment !== "string") continue;
      const entry = counts.get(assessment) ?? { open: 0, viewerAnswered: 0 };
      const raiser = typeof point.raisedBy === "object" && point.raisedBy !== null ? (point.raisedBy as RecordValue).documentId : null;
      if (point.status === "open") entry.open += 1;
      else if (viewerDocumentId !== null && raiser === viewerDocumentId) entry.viewerAnswered += 1;
      counts.set(assessment, entry);
    }
    if (page.length < CONTEST_READ_PAGE) break;
  }
  return counts;
}

/**
 * Phase 17.2 (D-16; X-10; 17.2-07): the documentIds of every assessment with at least one open contest point, which the
 * analyst list's filters[contestPoints]=open matches, read before the list or its export reads its rows.
 */
export async function loadOpenContestPointAssessmentIds(strapi: unknown): Promise<string[]> {
  const s = repositoryStrapi(strapi);
  const ids = new Set<string>();
  for (let start = 0; ; start += CONTEST_READ_PAGE) {
    const page = await s.documents(CONTEST_POINT_UID).findMany({
      filters: { status: { $eq: "open" } },
      fields: ["number"],
      populate: { assessment: { fields: ["documentId"] } },
      sort: ["id:asc"],
      start,
      limit: CONTEST_READ_PAGE,
    });
    for (const point of page) {
      const assessment = typeof point.assessment === "object" && point.assessment !== null ? (point.assessment as RecordValue).documentId : null;
      if (typeof assessment === "string") ids.add(assessment);
    }
    if (page.length < CONTEST_READ_PAGE) break;
  }
  return [...ids];
}

/**
 * Phase 17.1 (UI-D14; D-49): the row ids, among the loaded assessments, of those ready to release and close: an
 * acceptance round is open and no active risk waits on its owner or its executive approver (the queue's requires-attention
 * rule for an acceptance round), in one read.
 */
export async function readyToReleaseAndCloseIds(strapi: unknown, documents: readonly RecordValue[]): Promise<Set<number>> {
  const s = repositoryStrapi(strapi);
  const ids = [...new Set(documents.map((document) => document.id).filter((id): id is number => Number.isSafeInteger(id) && (id as number) > 0))];
  const ready = new Set<number>();
  if (ids.length === 0) return ready;
  const rows = await assessmentRows(s).whereIn("a.id", ids)
    .whereExists(openAcceptanceRound)
    .whereNotExists((pending) => { pendingAcceptanceActOf(pending, { assessmentIdColumn: "a.id", actor: "anybody", act: "any" }); })
    .select("a.id as assessment_id") as RecordValue[];
  for (const row of rows) {
    const assessmentId = wholeNumber(row.assessment_id);
    if (assessmentId !== null) ready.add(assessmentId);
  }
  return ready;
}

/** The gate's time as an ISO string, or null (unset or not a date). */
function gateTime(value: unknown): string | null {
  return normalizeDateTime(value)?.toISOString() ?? null;
}

/**
 * The derived stage of each loaded assessment (D-06), keyed by row id, from its gate, its release facts (the loaded
 * document must hold the released half's facts) and whether a response round is open, read in one batched query for the
 * page. Every assessment list item carries it.
 */
export async function assessmentStagesFor(strapi: unknown, documents: readonly RecordValue[]): Promise<Map<number, AssessmentStage>> {
  const rounds = await loadAssessmentRoundFacts(strapi, documents.map((document) => document.id), null);
  const accepting = await loadOpenAcceptanceAssessmentIds(strapi, documents.map((document) => document.id));
  return new Map(documents.map((document) => [Number(document.id), deriveAssessmentStage({
    released: isReleasedAssessment(document),
    responseRoundOpen: rounds.get(Number(document.id))?.open === true,
    acceptanceRoundOpen: accepting.has(Number(document.id)),
    sharedWithParticipantsAt: gateTime(document.sharedWithParticipantsAt),
  })]));
}

/** What My risk assessments loads: the request (its title), the reviewer and the approver; never the generator (D-23). */
const MY_RISK_ASSESSMENT_POPULATE: RecordValue = Object.freeze({ assessmentRequest: { populate: { requestor: true } }, reviewedBy: true, approvedBy: true });

/**
 * One window of the viewer's list as items (MyRiskAssessmentSummary), in its order: the ids under the criteria, then
 * their documents with the participation facts, their Risk summaries and their round facts, each in one read. Each item
 * is checked again in memory by participationOf (BE1-06), which also gives its parts and owned Risks. With
 * `documentIds`, the window is those ids re-read under the same scope and filters (the export's hydrate).
 */
export async function listMyRiskAssessments(strapi: unknown, input: Criteria & { sort: readonly string[]; start: number; limit: number }): Promise<RecordValue[]> {
  if (input.limit > MAX_MY_RISK_ASSESSMENT_HYDRATION) throw new Error("CSRM My risk assessments page is too large.");
  const s = repositoryStrapi(strapi);
  const ids = await selectMyRiskAssessmentIds(s, input);
  if (ids.length === 0) return [];
  // Phase 17.2 (D-16; 17.2-07): the open points and the viewer's own answered ones, one paged read for the window's ids.
  const points = await loadContestPointListCounts(s, ids, input.viewer.documentId);
  const found = await s.documents(ASSESSMENT_UID).findMany({
    filters: { documentId: { $in: ids } },
    populate: withParticipationFacts(structuredClone(MY_RISK_ASSESSMENT_POPULATE)),
    limit: ids.length,
  });
  const summaries = await riskSummariesFor(s.db.connection, found.map((document) => document.id));
  const rounds = await loadAssessmentRoundFacts(s, found.map((document) => document.id), input.viewer.rowId);
  const accepting = await loadOpenAcceptanceRounds(s, found.map((document) => document.id));
  const pending = await loadPendingAcceptanceActs(s, found.map((document) => document.id), input.viewer.rowId);
  const items = new Map<string, RecordValue>();
  for (const document of found) {
    const facts = participationFactsFrom(document, isReleasedAssessment);
    if (!facts) continue;
    const participation = participationOf(input.viewer.documentId, facts);
    if (!participation.mayReadNow) continue;
    const round = rounds.get(Number(document.id)) ?? NO_ROUND;
    const stage = deriveAssessmentStage({
      released: isReleasedAssessment(document), responseRoundOpen: round.open, acceptanceRoundOpen: accepting.has(Number(document.id)),
      sharedWithParticipantsAt: facts.sharedWithParticipantsAt,
    });
    items.set(String(document.documentId), projectMyRiskAssessmentSummary(document, summaries.get(Number(document.id)), {
      stage,
      parts: participation.parts,
      ownRiskCount: participation.ownRiskIds.length,
      roundNumber: round.roundNumber,
      awaitingYourResponse: (AWAITED_RESPONSE_STATUSES as readonly string[]).includes(round.viewerResponseStatus ?? ""),
      roundOpenedAt: round.openedAt,
      yourResponseDraft: round.viewerResponseStatus === "draft",
      pendingActs: pending.get(Number(document.id)) ?? NO_PENDING_ACTS,
      pendingRedecideCount: (pending.get(Number(document.id)) ?? NO_PENDING_ACTS).redecide,
      openContestPointCount: points.get(String(document.documentId))?.open ?? 0,
      viewerAnsweredPointCount: points.get(String(document.documentId))?.viewerAnswered ?? 0,
      acceptanceRound: accepting.get(Number(document.id)) ?? null,
      executiveApproverRiskCount: participation.approverRiskIds.length,
    }));
  }
  // Restore the list's order. An assessment that left the scope between the two reads is not shown.
  return ids.flatMap((documentId) => {
    const item = items.get(documentId);
    return item ? [item] : [];
  });
}

/**
 * The rating summary of the viewer's participations that are released (D-28): their count by overall rating, through
 * the same participant predicate and the released half's SQL form, in today's shape.
 */
export async function myRiskAssessmentRatingSummary(strapi: unknown, input: { viewer: MyRiskAssessmentViewer }): Promise<RecordValue> {
  const s = repositoryStrapi(strapi);
  const query = assessmentRows(s);
  whereAssessmentReadable(query, { assessmentAlias: "a", viewerId: input.viewer.rowId });
  const rows = await query.whereExists(releasedRow).select("a.overall_rating as overall_rating") as RecordValue[];
  return projectAssessmentRatingSummary(rows.map((row) => ({ overallRating: row.overall_rating })));
}
