/*
 * The stage history's reads (Phase 21 D-08, D-09, D-12, D-17; 21-RESEARCH R7, R8, R11;
 * docs/contract-gaps/phase-21-stage-history.md, "Stage Times, Rounds, Time to Release and Ageing").
 *
 * One latest-row helper, one set of stage and age-band predicates, one episode read and one first-intake read serve
 * every stage figure: the cycle-times report, the queue ageing, the review queue's `stage` and `ageBand` filters and
 * the `inStage` projections all read them, so a figure and the list it opens share one definition (D-12, D-26).
 *
 * Portability (R-08-37, D-24): the latest row is a correlated NOT EXISTS over the stage rows' request link by
 * `sequence` (no window function); an episode is the self-join `st2.sequence = st1.sequence + 1` on the same request
 * link; the first intake is `MIN(entered_at)` grouped by request in a left-joined derived table; every datetime column
 * is compared only with a bound JS `Date` (the band cut-offs are computed in code, `ageBandCutoffs`, and bound as
 * `utcDateToInstant` dates); counts are read through `Number()`; every ordered read ends on an `id` tie-breaker. No
 * date arithmetic, percentile or JSON reaches SQL. The module only reads: it takes no row lock and writes nothing.
 */
import type { Database } from "@strapi/database";

import { REVIEWABLE_REQUEST_STATUSES, RELEASED_REQUEST_STATUSES, type RequestScopeFilters } from "../../api/csrm-assessment-request/services/collection-scope";
import { applyRequestScopeFilters } from "../../api/csrm-assessment-request/services/review-queue-repository";
import { ageBandCutoffs, calendarDaysSince, workingDaysBetween, type AgeBand } from "../insights/working-days";
import { normalizeDateTime, utcDateToInstant, utcToday } from "../insights/utc-date";
import { isRequestStage, type OpenRequestStage, type RequestStage } from "./stage-derivation";

type Knex = Database["connection"];
type QueryBuilder = ReturnType<Knex["queryBuilder"]>;
type RecordValue = Record<string, unknown>;

/** The stage rows, their request link and their round link (record 1's executed names, 21-03). */
const STAGE_TABLE = "csrm_stage_transitions";
const STAGE_REQUEST_LINK = "csrm_stage_transitions_request_lnk";
const STAGE_ROUND_LINK = "csrm_stage_transitions_round_lnk";

/** A request's time in its current stage (spec `RequestInStage`); null reads `Not recorded`. */
export type RequestInStage = { stage: RequestStage; enteredAt: string; workingDays: number; calendarDays: number };

/** One episode: a request's stage row and the row that followed it, with the request, its assessment and the round. */
export type StageEpisodeRow = {
  episodeId: number;
  requestDocumentId: string;
  requestNumber: string;
  title: string;
  assessmentDocumentId: string | null;
  assessmentNumber: string | null;
  stage: RequestStage;
  nextStage: string;
  enteredAt: Date | null;
  leftAt: Date | null;
  round: { documentId: string; kind: string; number: number } | null;
};

export type StageEpisodeRead = {
  /** Episodes that ended at or after this instant are read. */
  periodStart: Date;
  /** Episodes that ended before this instant are read. */
  asOf: Date;
  /** At most `cap + 1` rows are read, newest end first, so the caller knows when the sample is truncated. */
  cap: number;
  /** The analyst's scope (Phase 20 D-22): the request's type, division and business unit. */
  scope: RequestScopeFilters;
  /** One stage's episodes; every stage's when absent. */
  stage?: RequestStage;
};

export class StageHistoryReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StageHistoryReadError";
  }
}

function isValidDate(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** PostgreSQL returns COUNT as a string, so every count is read through Number() and must be whole. */
export function wholeCountOf(value: unknown): number {
  const count = typeof value === "number" ? value
    : typeof value === "bigint" ? Number(value)
    : typeof value === "string" && /^\d+$/.test(value) ? Number(value)
    : Number.NaN;
  if (!Number.isSafeInteger(count) || count < 0) throw new StageHistoryReadError("CSRM stage history data is invalid.");
  return count;
}

/**
 * Each request's latest stage row (21-RESEARCH R7): the row no later row of the same request outranks by `sequence`,
 * a correlated NOT EXISTS over the request link. Columns `request_id`, `stage` and `entered_at`.
 */
export function latestStageRows(connection: Knex): QueryBuilder {
  return connection.queryBuilder()
    .from(`${STAGE_TABLE} as st`)
    .join(`${STAGE_REQUEST_LINK} as stl`, "stl.csrm_stage_transition_id", "st.id")
    .whereNotExists((later) => {
      later.from(`${STAGE_TABLE} as st_later`)
        .join(`${STAGE_REQUEST_LINK} as stl_later`, "stl_later.csrm_stage_transition_id", "st_later.id")
        .whereRaw("?? = ??", ["stl_later.csrm_assessment_request_id", "stl.csrm_assessment_request_id"])
        .whereRaw("?? > ??", ["st_later.sequence", "st.sequence"])
        .select("st_later.id");
    })
    .select("stl.csrm_assessment_request_id as request_id", "st.stage as stage", "st.entered_at as entered_at");
}

/** The aliases the latest-row join may take: a closed, server-chosen identifier, never caller input. */
function checkedAlias(alias: string): string {
  if (!/^[a-z][a-z_]{0,15}$/.test(alias)) throw new StageHistoryReadError("CSRM stage history alias is invalid.");
  return alias;
}

/**
 * Left-joins each request's latest stage row as `alias` (default `ls`) on `requestIdColumn` (the outer request row's
 * id column, a server constant). A request with no row has `alias.request_id` NULL: its stage is `Not recorded`.
 */
export function joinLatestStage<T extends QueryBuilder>(connection: Knex, query: T, requestIdColumn: string, alias = "ls"): T {
  const name = checkedAlias(alias);
  query.leftJoin(latestStageRows(connection).as(name), `${name}.request_id`, requestIdColumn);
  return query;
}

/** The request's current recorded stage is `stage` (the queue's `stage` filter and the ageing rows). */
export function whereCurrentStage<T extends QueryBuilder>(query: T, stage: OpenRequestStage, alias = "ls"): T {
  query.where(`${checkedAlias(alias)}.stage`, stage);
  return query;
}

/**
 * The request's time in its current stage falls in `band` (D-12; 21-RESEARCH R7): each band is an interval of entry
 * instants, its cut-offs the earliest entry date of each band for `today` (`ageBandCutoffs`), bound as UTC-midnight
 * `Date`s. `not-recorded` is a request with no stage row.
 */
export function whereAgeBand<T extends QueryBuilder>(query: T, band: AgeBand, today: string, alias = "ls"): T {
  const name = checkedAlias(alias);
  if (band === "not-recorded") {
    query.whereNull(`${name}.request_id`);
    return query;
  }
  const { c2, c5, c10 } = ageBandCutoffs(today);
  const [at2, at5, at10] = [utcDateToInstant(c2), utcDateToInstant(c5), utcDateToInstant(c10)];
  query.whereNotNull(`${name}.request_id`);
  switch (band) {
    case "0-2":
      query.where(`${name}.entered_at`, ">=", at2);
      return query;
    case "3-5":
      query.where(`${name}.entered_at`, ">=", at5).where(`${name}.entered_at`, "<", at2);
      return query;
    case "6-10":
      query.where(`${name}.entered_at`, ">=", at10).where(`${name}.entered_at`, "<", at5);
      return query;
    case "over-10":
      query.where(`${name}.entered_at`, "<", at10);
      return query;
    default: {
      const unknown: never = band;
      throw new StageHistoryReadError(`Unknown age band ${String(unknown)}.`);
    }
  }
}

/**
 * Phase 21 code review MD-04 (part): whereAgeBand's five bands as count columns of one grouped read, each
 * `COUNT(DISTINCT CASE WHEN <the band's predicate> THEN <idColumn> END)` under the band's own name (`0-2`, `3-5`, `6-10`,
 * `over-10`, `not-recorded`), with the same cut-offs bound as `Date`s; grouped by the latest row's stage, each count
 * equals whereAgeBand's for that stage.
 */
export function ageBandCountColumns(connection: Knex, today: string, idColumn: string, alias = "ls") {
  const name = checkedAlias(alias);
  const { c2, c5, c10 } = ageBandCutoffs(today);
  const [at2, at5, at10] = [utcDateToInstant(c2), utcDateToInstant(c5), utcDateToInstant(c10)];
  const request = `${name}.request_id`;
  const entered = `${name}.entered_at`;
  const count = (condition: string, bindings: (string | Date)[], band: AgeBand) => connection.raw(
    `COUNT(DISTINCT CASE WHEN ${condition} THEN ?? END) AS ??`, [...bindings, idColumn, band],
  );
  return [
    count("?? IS NOT NULL AND ?? >= ?", [request, entered, at2], "0-2"),
    count("?? IS NOT NULL AND ?? >= ? AND ?? < ?", [request, entered, at5, entered, at2], "3-5"),
    count("?? IS NOT NULL AND ?? >= ? AND ?? < ?", [request, entered, at10, entered, at5], "6-10"),
    count("?? IS NOT NULL AND ?? < ?", [request, entered, at10], "over-10"),
    count("?? IS NULL", [request], "not-recorded"),
  ];
}

/** The review scope's statuses: a request now back in draft drops out of every stage figure (D-25). */
const IN_SCOPE_REQUEST_STATUSES = Object.freeze([...REVIEWABLE_REQUEST_STATUSES, ...RELEASED_REQUEST_STATUSES]);

function projectEpisode(row: RecordValue): StageEpisodeRow | null {
  const stage = row.stage;
  if (!isRequestStage(stage)) return null;
  const roundDocumentId = textOrNull(row.round_document_id);
  return {
    episodeId: wholeCountOf(row.episode_id),
    requestDocumentId: text(row.request_document_id),
    requestNumber: text(row.request_number),
    title: text(row.request_title),
    assessmentDocumentId: textOrNull(row.assessment_document_id),
    assessmentNumber: textOrNull(row.assessment_number),
    stage,
    nextStage: text(row.next_stage),
    enteredAt: normalizeDateTime(row.entered_at),
    leftAt: normalizeDateTime(row.left_at),
    round: roundDocumentId === null ? null : {
      documentId: roundDocumentId,
      kind: text(row.round_kind),
      number: Number(row.round_number),
    },
  };
}

/**
 * The episodes that ended within `[periodStart, asOf)` (D-09; 21-RESEARCH R8): each stage row paired with the same
 * request's row whose `sequence` is one higher, on requests whose status is reviewable or released and in the scope,
 * newest end first (`st2.entered_at DESC, st2.id DESC`), at most `cap + 1`. A `released` row has no later row, so it
 * has no episode. Rows whose first stage is outside the vocabulary are dropped.
 */
export async function readStageEpisodes(connection: Knex, input: StageEpisodeRead): Promise<StageEpisodeRow[]> {
  if (!Number.isSafeInteger(input.cap) || input.cap < 1) throw new StageHistoryReadError("CSRM stage history cap is invalid.");
  if (!isValidDate(input.periodStart) || !isValidDate(input.asOf)) throw new StageHistoryReadError("CSRM stage history period is invalid.");
  const query = connection.queryBuilder()
    .from(`${STAGE_TABLE} as st1`)
    .join(`${STAGE_REQUEST_LINK} as stl1`, "stl1.csrm_stage_transition_id", "st1.id")
    .join(`${STAGE_REQUEST_LINK} as stl2`, "stl2.csrm_assessment_request_id", "stl1.csrm_assessment_request_id")
    .join(`${STAGE_TABLE} as st2`, "st2.id", "stl2.csrm_stage_transition_id")
    .join("csrm_assessment_requests as rq", "rq.id", "stl1.csrm_assessment_request_id")
    .leftJoin("csrm_assessments_assessment_request_lnk as episode_assessment_link", "episode_assessment_link.csrm_assessment_request_id", "rq.id")
    .leftJoin("csrm_assessments as episode_assessment", "episode_assessment.id", "episode_assessment_link.csrm_assessment_id")
    .leftJoin(`${STAGE_ROUND_LINK} as episode_round_link`, "episode_round_link.csrm_stage_transition_id", "st1.id")
    .leftJoin("csrm_assessment_rounds as episode_round", "episode_round.id", "episode_round_link.csrm_assessment_round_id")
    .whereRaw("st2.sequence = st1.sequence + 1")
    .where("st2.entered_at", ">=", input.periodStart)
    .where("st2.entered_at", "<", input.asOf)
    .whereIn("rq.request_status", [...IN_SCOPE_REQUEST_STATUSES]);
  if (input.stage !== undefined) query.where("st1.stage", input.stage);
  applyRequestScopeFilters(query as never, input.scope, "rq");
  const rows = await query
    .select(
      "st2.id as episode_id",
      "st1.stage as stage",
      "st2.stage as next_stage",
      "st1.entered_at as entered_at",
      "st2.entered_at as left_at",
      "rq.document_id as request_document_id",
      "rq.request_number as request_number",
      "rq.title as request_title",
      "episode_assessment.document_id as assessment_document_id",
      "episode_assessment.assessment_number as assessment_number",
      "episode_round.document_id as round_document_id",
      "episode_round.kind as round_kind",
      "episode_round.number as round_number",
    )
    .orderBy([{ column: "st2.entered_at", order: "desc" }, { column: "st2.id", order: "desc" }])
    .limit(input.cap + 1) as RecordValue[];
  return rows.flatMap((row) => {
    const episode = projectEpisode(row);
    return episode ? [episode] : [];
  });
}

/**
 * Each request's first `intake` row (D-11): `MIN(entered_at)` of its `intake` rows grouped by request, columns
 * `request_id` and `first_intake`, for a left join under time to release.
 *
 * Phase 21 code review LW-02: only a request whose history begins with its submission (its sequence-1 row is `intake`)
 * has a first intake. A request submitted before the history began has no row for its submission; an `intake` row it
 * gains later (a questionnaire returned to review) is not its submission, so it reads its `submittedDate` instead.
 */
export function firstIntakeSubquery(connection: Knex): QueryBuilder {
  return connection.queryBuilder()
    .from(`${STAGE_TABLE} as fi_st`)
    .join(`${STAGE_REQUEST_LINK} as fi_link`, "fi_link.csrm_stage_transition_id", "fi_st.id")
    .where("fi_st.stage", "intake")
    .where("fi_st.sequence", 1)
    .groupBy("fi_link.csrm_assessment_request_id")
    .select("fi_link.csrm_assessment_request_id as request_id")
    .min({ first_intake: "fi_st.entered_at" });
}

/** The UTC calendar date of the earliest stage row (D-08's history line), or null when no row exists. */
export async function stageHistoryRecordedFrom(connection: Knex): Promise<string | null> {
  const row = await connection.queryBuilder()
    .from(`${STAGE_TABLE} as st`)
    .min({ first_entered: "st.entered_at" })
    .first() as RecordValue | undefined;
  const first = normalizeDateTime(row?.first_entered);
  return first === null ? null : utcToday(first);
}

/**
 * A request's time in its current stage from its latest row (`stage`, `entered_at`), with the working days (queues and
 * ageing) and the calendar days (the Requestor's count) for `today`, both from 21-02's one rule (D-12, D-17); null when
 * the request has no row (`Not recorded`), its stage is outside the vocabulary or its instant cannot be read.
 */
export function projectInStage(row: { stage: unknown; entered_at?: unknown; enteredAt?: unknown } | null | undefined, today: string): RequestInStage | null {
  if (!row || !isRequestStage(row.stage)) return null;
  const enteredAt = normalizeDateTime(row.entered_at ?? row.enteredAt);
  if (enteredAt === null) return null;
  const enteredDate = utcToday(enteredAt);
  return {
    stage: row.stage,
    enteredAt: enteredAt.toISOString(),
    workingDays: workingDaysBetween(enteredDate, today),
    calendarDays: calendarDaysSince(enteredDate, today),
  };
}
