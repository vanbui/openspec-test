import type { Database } from "@strapi/database";

import { RELEASED_REQUEST_STATUSES, REVIEWABLE_REQUEST_STATUSES, reviewQueueStatuses } from "../../csrm-assessment-request/services/collection-scope";
import { applyRequestScopeFilters } from "../../csrm-assessment-request/services/review-queue-repository";
import { AGEING_BANDS, SLOWEST_ITEMS_LIMIT, STAGE_PERCENTILE_MIN_SAMPLE, THROUGHPUT_PERIODS, THROUGHPUT_SAMPLE_CAP } from "../../../csrm/insights/insight-constants";
import { throughputMonths } from "../../../csrm/insights/report-math";
import { nearestRank, sampleMedian, stageStatistics, type StageStatistics } from "../../../csrm/insights/stage-statistics";
import { addUtcDays, isUtcDate, normalizeDateTime, utcDateToInstant } from "../../../csrm/insights/utc-date";
import type { AgeBand } from "../../../csrm/insights/working-days";
import { OPEN_REQUEST_STAGES, REQUEST_STAGES, type OpenRequestStage, type RequestStage } from "../../../csrm/stage-history/stage-derivation";
import {
  ageBandCountColumns,
  firstIntakeSubquery,
  joinLatestStage,
  readStageEpisodes,
  stageHistoryRecordedFrom,
  wholeCountOf,
  type StageEpisodeRow,
} from "../../../csrm/stage-history/stage-history-read";
import type { ReportScope, ThroughputPeriod } from "./report-query";
import { contestPointCountsOfRounds, firstAnswersPostedIn, type ContestReadStrapi } from "./contest-measure-reads";
import { assessmentsInScope, releasedAssessments, type ReportAssessmentType } from "./report-repository";

/*
 * Cycle times from the recorded stage history and the round records (Phase 21 D-08 to D-12, D-18, D-25, D-26;
 * 21-RESEARCH R7, R8, Pitfall 4; docs/contract-gaps/phase-21-stage-history.md, "Stage Times, Rounds, Time to Release
 * and Ageing").
 *
 * Every figure and the records behind it come from one function returning both, so a figure and its list cannot
 * diverge (D-26): a stage's median and 90th percentile and its episode records are one capped sample, newest end first
 * under THROUGHPUT_SAMPLE_CAP, the records that sample sorted slowest first; each round measure's records are its own
 * read's rows. Time to release is one sample (`timeToReleaseSample`), which the throughput report's medians read too
 * (F-B17). Queue ageing reads the review queue's open bucket through the shared latest-row join and band predicate, so
 * each cell equals the queue's list for that stage and band (D-12, D-18).
 *
 * Portability (R-08-37, D-24): the shared stage-history reads, typed columns only (the round records hold no JSON this
 * reads), bound `Date`s for every datetime comparison, counts through `Number()`, an `id` tie-breaker on every ordered
 * read; durations and statistics are computed in code. The module only reads. The clock is the caller's `today`
 * (07 D-02, D-24): nothing here reads one.
 */

type Knex = Database["connection"];
type QueryBuilder = ReturnType<Knex["queryBuilder"]>;
type RecordValue = Record<string, unknown>;

/** A stage with episodes: every stage but `released`, in process order. */
export const EPISODE_STAGES = Object.freeze(REQUEST_STAGES.filter((stage) => stage !== "released") as Exclude<RequestStage, "released">[]);
export type EpisodeStage = (typeof EPISODE_STAGES)[number];

/** D-10: the round measures, in the report's order. */
export const ROUND_MEASURES = Object.freeze([
  "response-rounds",
  "days-to-response",
  "acceptance-rounds",
  "contest-points",
  "days-to-first-answer",
  "days-to-decision",
] as const);
export type RoundMeasure = (typeof ROUND_MEASURES)[number];

/** D-10: the acceptance rounds' outcome filter: every round opened in the period, or those recalled or returned. */
export const ROUND_OUTCOME_FILTERS = Object.freeze(["any", "recalled", "returned"] as const);
export type RoundOutcomeFilter = (typeof ROUND_OUTCOME_FILTERS)[number];

/** Rounds named in one read (R-08-37 item 9's bound on an id list). */
const ROUND_ID_CHUNK = 100;

const COUNT_MEASURES: ReadonlySet<RoundMeasure> = new Set(["response-rounds", "acceptance-rounds", "contest-points"]);

/** One episode as a figure's records list it: the request, its assessment, the round, the instants and the days. */
export type StageEpisodeRecord = {
  requestDocumentId: string;
  requestNumber: string;
  title: string;
  assessmentDocumentId: string | null;
  assessmentNumber: string | null;
  stage: EpisodeStage;
  round: { documentId: string; kind: string; number: number } | null;
  enteredAt: string;
  leftAt: string;
  /** Calendar days in the stage, to one decimal. */
  durationDays: number;
};

export type StageTimes = StageStatistics & { stage: EpisodeStage };
export type StageTimesWithSlowest = StageTimes & { slowest: StageEpisodeRecord[] };

/** D-11: time to release over one sample, with how many releases fell back to the submission date. */
export type TimeToRelease = { medianDays: number | null; p90Days: number | null; sampleSize: number; truncated: boolean; submissionFallbackCount: number };

/** D-10: one round measure; `unit` says whether its values are days (one decimal) or counts. */
export type RoundMeasureFigure = { measure: RoundMeasure; unit: "days" | "count"; median: number | null; p90: number | null; sampleSize: number; truncated: boolean };
/** D-10: the acceptance rounds opened in the period of one outcome (`any`: all of them). */
export type AcceptanceOutcomeFigure = { measure: "acceptance-rounds"; roundOutcome: RoundOutcomeFilter; count: number; truncated: boolean };
export type AcceptanceRoundOutcomes = { any: number; recalled: number; returned: number };

/** One row behind a round measure: the assessment and request, the round when the value is one round's, and the value. */
export type RoundMeasureRecord = {
  assessmentDocumentId: string;
  assessmentNumber: string;
  requestDocumentId: string;
  requestNumber: string;
  title: string;
  round: { documentId: string; kind: string; number: number; outcome: string | null } | null;
  /** Days to one decimal, or a count; null for an acceptance round listed by its outcome. */
  value: number | null;
  /** The instant the row was counted at: the release, the submission, the answer, the decision or the round's close or opening. */
  at: string | null;
};

/** D-12: one ageing table, its rows the open stages present, its columns the five bands. */
export type AgeingTable = {
  rows: { stage: (typeof OPEN_REQUEST_STAGES)[number]; bands: Record<(typeof AGEING_BANDS)[number], number>; total: number }[];
  /** Every open request in scope, those with no stage row (`Not recorded`) included. */
  total: number;
  /**
   * 22-23 (P22-E1 item 8; 21-REVIEW LW-06): the open requests in scope with no stage row, counted with the predicate of the
   * queue's `ageBand=not-recorded` list, so the figure equals the list its link opens. Served, never derived as the total
   * less the rows: an open request whose latest stage row is not an open stage sits in neither, and the gap stays visible.
   */
  notRecorded: number;
};
/** D-08, D-12, D-18: the history line's facts and the team's and the viewer's ageing, one value for the report and the dashboard. */
export type QueueAgeingFigures = { recordedFrom: string | null; predatingOpen: number; team: AgeingTable; yours: AgeingTable };

/** The period's window and the analyst's scope, shared by every cycle-times read. */
export type CycleTimesInput = { today: string; period: ThroughputPeriod; scope: ReportScope };

export type CycleTimesFigures = {
  recordedFrom: string | null;
  predatingOpen: number;
  timeToRelease: TimeToRelease;
  stages: StageTimesWithSlowest[];
  rounds: RoundMeasureFigure[];
  acceptanceRoundOutcomes: AcceptanceRoundOutcomes;
  queueAgeing: { team: AgeingTable; yours: AgeingTable };
};

export type RoundMeasureRecordsInput = CycleTimesInput & { measure: RoundMeasure; roundOutcome?: RoundOutcomeFilter };

export type CycleTimesRepository = {
  cycleTimes: (input: CycleTimesInput & { viewerId: number | null }) => Promise<CycleTimesFigures>;
  /** One stage's statistics and its episodes, slowest first: the figure and its records from one read. */
  stageRecords: (input: CycleTimesInput & { stage: EpisodeStage }) => Promise<{ figure: StageTimes; rows: StageEpisodeRecord[] }>;
  /** One round measure and its rows; `acceptance-rounds` with `roundOutcome` lists the rounds of that outcome. */
  roundMeasureRecords: (input: RoundMeasureRecordsInput) => Promise<{ figure: RoundMeasureFigure | AcceptanceOutcomeFigure; rows: RoundMeasureRecord[] }>;
  queueAgeing: (input: { today: string; viewerId: number | null; scope: ReportScope }) => Promise<QueueAgeingFigures>;
};

export class CycleTimesRepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CycleTimesRepositoryError";
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const oneDecimal = (value: number) => Math.round(value * 10) / 10;
const DAY_MS = 86_400_000;

/** The review scope's statuses: a request now back in draft drops out of every figure (D-25). */
const IN_SCOPE_REQUEST_STATUSES = Object.freeze([...REVIEWABLE_REQUEST_STATUSES, ...RELEASED_REQUEST_STATUSES]);

/** The period's bounds: the first instant of its oldest month, its end, and the end of today (exclusive). */
export function cycleTimesWindow(today: string, period: ThroughputPeriod): { periodStart: Date; periodEnd: Date; asOf: Date } {
  if (!isUtcDate(today)) throw new CycleTimesRepositoryError("CSRM report date is invalid.");
  if (!(THROUGHPUT_PERIODS as readonly number[]).includes(period)) throw new CycleTimesRepositoryError("CSRM report period is invalid.");
  const months = throughputMonths(today, period);
  return { periodStart: months[0].start, periodEnd: months[months.length - 1].end, asOf: utcDateToInstant(addUtcDays(today, 1)) };
}

function isEpisodeStage(stage: unknown): stage is EpisodeStage {
  return (EPISODE_STAGES as readonly unknown[]).includes(stage);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * The stage's figure and records from one capped sample: the statistics over the first `cap` episodes (newest end
 * first), the records those same episodes with a readable, non-negative duration, sorted slowest first, so the
 * records' count equals the sample size (D-09, D-26).
 */
function stageFigureAndRecords(stage: EpisodeStage, episodes: readonly StageEpisodeRow[], cap: number): { figure: StageTimes; rows: StageEpisodeRecord[] } {
  const statistics = stageStatistics(episodes.map((episode) => ({ from: episode.enteredAt, to: episode.leftAt })), cap);
  const rows = episodes.slice(0, cap).flatMap((episode) => {
    if (episode.enteredAt === null || episode.leftAt === null) return [];
    const elapsed = episode.leftAt.getTime() - episode.enteredAt.getTime();
    if (elapsed < 0) return [];
    return [{ episode, elapsed }];
  });
  rows.sort((left, right) => right.elapsed - left.elapsed
    || (right.episode.leftAt as Date).getTime() - (left.episode.leftAt as Date).getTime()
    || right.episode.episodeId - left.episode.episodeId);
  return {
    figure: { stage, ...statistics },
    rows: rows.map(({ episode, elapsed }) => ({
      requestDocumentId: episode.requestDocumentId,
      requestNumber: episode.requestNumber,
      title: episode.title,
      assessmentDocumentId: episode.assessmentDocumentId,
      assessmentNumber: episode.assessmentNumber,
      stage,
      round: episode.round,
      enteredAt: (episode.enteredAt as Date).toISOString(),
      leftAt: (episode.leftAt as Date).toISOString(),
      durationDays: oneDecimal(elapsed / DAY_MS),
    })),
  };
}

/**
 * D-11; F-B17: time to release over the releases in `[periodStart, periodEnd)`, newest first under the cap: from the
 * request's first `intake` row, else its `submittedDate` (counted in `submissionFallbackCount`), to `approvalDate`. A
 * release with neither has no interval and is left out. The scope and the optional type row narrow exactly as
 * `assessmentThroughput`'s `releasedOfType` does (the report's scope, then the row's type on top of it), so the
 * throughput report's overall and per-type medians and the cycle-times total read one definition.
 */
export async function timeToReleaseSample(connection: Knex, input: {
  periodStart: Date;
  periodEnd: Date;
  scope: ReportScope;
  assessmentType?: ReportAssessmentType;
  cap?: number;
}): Promise<TimeToRelease> {
  const cap = input.cap ?? THROUGHPUT_SAMPLE_CAP;
  const released = assessmentsInScope(releasedAssessments(connection), input.scope);
  const narrowed = input.assessmentType === undefined ? released : assessmentsInScope(released, { assessmentType: input.assessmentType ?? "none" });
  const rows = await narrowed
    .join("csrm_assessments_assessment_request_lnk as ttr_request_link", "ttr_request_link.csrm_assessment_id", "a.id")
    .join("csrm_assessment_requests as ttr_request", "ttr_request.id", "ttr_request_link.csrm_assessment_request_id")
    .leftJoin(firstIntakeSubquery(connection).as("ttr_first_intake"), "ttr_first_intake.request_id", "ttr_request.id")
    .where("a.approval_date", ">=", input.periodStart)
    .where("a.approval_date", "<", input.periodEnd)
    .where((has) => { has.whereNotNull("ttr_first_intake.first_intake").orWhereNotNull("ttr_request.submitted_date"); })
    .select("ttr_first_intake.first_intake as first_intake", "ttr_request.submitted_date as submitted_date", "a.approval_date as approval_date")
    .orderBy([{ column: "a.approval_date", order: "desc" }, { column: "a.id", order: "desc" }])
    .limit(cap + 1) as RecordValue[];
  let submissionFallbackCount = 0;
  const pairs = rows.map((row, index) => {
    const intake = normalizeDateTime(row.first_intake);
    const from = intake ?? normalizeDateTime(row.submitted_date);
    const to = normalizeDateTime(row.approval_date);
    if (index < cap && intake === null && from !== null && to !== null && to.getTime() >= from.getTime()) submissionFallbackCount += 1;
    return { from, to };
  });
  const statistics = stageStatistics(pairs, cap);
  return { medianDays: statistics.medianDays, p90Days: statistics.p90Days, sampleSize: statistics.sampleSize, truncated: statistics.truncated, submissionFallbackCount };
}

/** The round row `ar`'s assessment `a` and request `rq`, the request in the analyst's review scope and report scope (D-25). */
function inScopeRound(query: QueryBuilder, scope: ReportScope): QueryBuilder {
  query.join("csrm_assessment_rounds_assessment_lnk as round_assessment_link", "round_assessment_link.csrm_assessment_round_id", "ar.id")
    .join("csrm_assessments as a", "a.id", "round_assessment_link.csrm_assessment_id");
  return inScopeAssessment(query, scope);
}

/** The assessment row `a`'s request `rq`, in the analyst's review scope and the report scope (D-25). */
function inScopeAssessment(query: QueryBuilder, scope: ReportScope): QueryBuilder {
  query.join("csrm_assessments_assessment_request_lnk as measure_request_link", "measure_request_link.csrm_assessment_id", "a.id")
    .join("csrm_assessment_requests as rq", "rq.id", "measure_request_link.csrm_assessment_request_id")
    .whereIn("rq.request_status", [...IN_SCOPE_REQUEST_STATUSES]);
  applyRequestScopeFilters(query as never, scope, "rq");
  return query;
}

const SUBJECT_COLUMNS = [
  "a.document_id as assessment_document_id",
  "a.assessment_number as assessment_number",
  "rq.document_id as request_document_id",
  "rq.request_number as request_number",
  "rq.title as request_title",
] as const;
const SUBJECT_GROUP = ["a.id", "a.document_id", "a.assessment_number", "rq.document_id", "rq.request_number", "rq.title"] as const;
const ROUND_COLUMNS = ["ar.document_id as round_document_id", "ar.kind as round_kind", "ar.number as round_number", "ar.outcome as round_outcome"] as const;

type MeasureRow = { record: RoundMeasureRecord; value: number | null; tieBreaker: number };

function subjectOf(row: RecordValue): Omit<RoundMeasureRecord, "round" | "value" | "at"> {
  return {
    assessmentDocumentId: text(row.assessment_document_id),
    assessmentNumber: text(row.assessment_number),
    requestDocumentId: text(row.request_document_id),
    requestNumber: text(row.request_number),
    title: text(row.request_title),
  };
}

function roundOf(row: RecordValue): RoundMeasureRecord["round"] {
  return typeof row.round_document_id === "string"
    ? { documentId: row.round_document_id, kind: text(row.round_kind), number: Number(row.round_number), outcome: typeof row.round_outcome === "string" ? row.round_outcome : null }
    : null;
}

function isoOrNull(value: unknown): string | null {
  return normalizeDateTime(value)?.toISOString() ?? null;
}

/** Elapsed days between two stored instants, or null when either is unreadable or the gap is negative. */
function elapsedDays(from: unknown, to: unknown): number | null {
  const start = normalizeDateTime(from);
  const end = normalizeDateTime(to);
  if (start === null || end === null || end.getTime() < start.getTime()) return null;
  return (end.getTime() - start.getTime()) / DAY_MS;
}

function idOf(row: RecordValue): number {
  return wholeCountOf(row.row_id);
}

export function createCycleTimesRepository(strapi: unknown): CycleTimesRepository {
  if (!isRecord(strapi) || !isRecord(strapi.db) || typeof strapi.db.connection !== "function") {
    throw new CycleTimesRepositoryError("CSRM cycle times repository is unavailable.");
  }
  const connection = strapi.db.connection as Knex;
  const contestReads = strapi as unknown as ContestReadStrapi;
  /* The application's logger, read when a warning is written, so a test may watch it. */
  const warn = (message: string) => {
    const log = (strapi as { log?: { warn?: (line: string) => void } }).log;
    if (typeof log?.warn === "function") log.warn(message);
  };
  const rounds = () => connection.queryBuilder().from("csrm_assessment_rounds as ar");

  async function stageRecords(input: CycleTimesInput & { stage: EpisodeStage }) {
    if (!isEpisodeStage(input.stage)) throw new CycleTimesRepositoryError("CSRM cycle times stage is invalid.");
    const { periodStart, asOf } = cycleTimesWindow(input.today, input.period);
    const episodes = await readStageEpisodes(connection, { periodStart, asOf, cap: THROUGHPUT_SAMPLE_CAP, scope: input.scope, stage: input.stage });
    return stageFigureAndRecords(input.stage, episodes, THROUGHPUT_SAMPLE_CAP);
  }

  /** One measure's rows, newest first under the cap, each with its value: the figure's sample and its records. */
  async function measureRows(measure: RoundMeasure, scope: ReportScope, periodStart: Date, asOf: Date): Promise<{ rows: RecordValue[]; truncated: boolean }> {
    const limit = THROUGHPUT_SAMPLE_CAP + 1;
    switch (measure) {
      case "response-rounds":
        // Per assessment with a response round closed in the period: its count of response rounds.
        return { rows: await inScopeRound(rounds(), scope)
          .where("ar.kind", "response")
          .whereExists((closed) => {
            closed.from("csrm_assessment_rounds as closed_round")
              .join("csrm_assessment_rounds_assessment_lnk as closed_round_link", "closed_round_link.csrm_assessment_round_id", "closed_round.id")
              .whereRaw("?? = ??", ["closed_round_link.csrm_assessment_id", "a.id"])
              .where("closed_round.kind", "response")
              .where("closed_round.closed_at", ">=", periodStart)
              .where("closed_round.closed_at", "<", asOf)
              .select("closed_round.id");
          })
          .groupBy(...SUBJECT_GROUP)
          .select("a.id as row_id", ...SUBJECT_COLUMNS)
          .countDistinct({ total: "ar.id" })
          .orderBy("a.id", "desc")
          .limit(limit) as RecordValue[], truncated: false };
      case "days-to-response":
        // Per response submitted in the period: from its round's opening to its submission.
        return { rows: await inScopeRound(connection.queryBuilder().from("csrm_round_responses as rr")
          .join("csrm_round_responses_round_lnk as response_round_link", "response_round_link.csrm_round_response_id", "rr.id")
          .join("csrm_assessment_rounds as ar", "ar.id", "response_round_link.csrm_assessment_round_id"), scope)
          .where("ar.kind", "response")
          .where("rr.submitted_at", ">=", periodStart)
          .where("rr.submitted_at", "<", asOf)
          .select("rr.id as row_id", ...SUBJECT_COLUMNS, ...ROUND_COLUMNS, "ar.opened_at as from_at", "rr.submitted_at as to_at")
          .orderBy([{ column: "rr.submitted_at", order: "desc" }, { column: "rr.id", order: "desc" }])
          .limit(limit) as RecordValue[], truncated: false };
      case "acceptance-rounds":
        // Per release in the period: its count of acceptance rounds.
        return { rows: await inScopeAssessment(releasedAssessments(connection), scope)
          .leftJoin("csrm_assessment_rounds_assessment_lnk as release_round_link", "release_round_link.csrm_assessment_id", "a.id")
          .leftJoin("csrm_assessment_rounds as release_round", (join) => {
            join.on("release_round.id", "=", "release_round_link.csrm_assessment_round_id").andOnVal("release_round.kind", "=", "acceptance");
          })
          .where("a.approval_date", ">=", periodStart)
          .where("a.approval_date", "<", asOf)
          .groupBy(...SUBJECT_GROUP, "a.approval_date")
          .select("a.id as row_id", ...SUBJECT_COLUMNS, "a.approval_date as to_at")
          .countDistinct({ total: "release_round.id" })
          .orderBy([{ column: "a.approval_date", order: "desc" }, { column: "a.id", order: "desc" }])
          .limit(limit) as RecordValue[], truncated: false };
      case "contest-points": {
        // Per acceptance round closed in the period: its contest points, counted through the contest reads.
        const closed = await inScopeRound(rounds(), scope)
          .where("ar.kind", "acceptance")
          .where("ar.closed_at", ">=", periodStart)
          .where("ar.closed_at", "<", asOf)
          .select("ar.id as row_id", ...SUBJECT_COLUMNS, ...ROUND_COLUMNS, "ar.closed_at as to_at")
          .orderBy([{ column: "ar.closed_at", order: "desc" }, { column: "ar.id", order: "desc" }])
          .limit(limit) as RecordValue[];
        const points = await contestPointCountsOfRounds(contestReads, closed.flatMap((row) => (typeof row.round_document_id === "string" ? [row.round_document_id] : [])));
        return {
          rows: closed.map((row) => ({ ...row, total: points.counts.get(String(row.round_document_id)) ?? 0 })),
          truncated: points.truncated,
        };
      }
      case "days-to-first-answer": {
        // Per point first answered in the period (its first `answer` entry by sequence): from its raising to that answer,
        // for the points whose round is in the analyst's scope. MD-05 (b): the in-scope acceptance rounds (a contest point
        // is raised only in one) opened before the period's end are read first, and the answers are read on them only,
        // so the scope applies before the cap.
        const scopedRounds = await inScopeRound(rounds(), scope)
          .where("ar.kind", "acceptance")
          .where("ar.opened_at", "<", asOf)
          .select("ar.document_id as round_document_id")
          .orderBy("ar.id", "asc") as RecordValue[];
        const firstAnswers = await firstAnswersPostedIn(contestReads, periodStart, asOf, THROUGHPUT_SAMPLE_CAP,
          scopedRounds.flatMap((row) => (typeof row.round_document_id === "string" ? [row.round_document_id] : [])));
        const roundIds = [...new Set(firstAnswers.answers.flatMap((answer) => (answer.roundDocumentId === null ? [] : [answer.roundDocumentId])))];
        const inScope = new Map<string, RecordValue>();
        for (let index = 0; index < roundIds.length; index += ROUND_ID_CHUNK) {
          const found = await inScopeRound(rounds(), scope)
            .whereIn("ar.document_id", roundIds.slice(index, index + ROUND_ID_CHUNK))
            .select(...SUBJECT_COLUMNS, ...ROUND_COLUMNS)
            .orderBy("ar.id", "asc") as RecordValue[];
          for (const row of found) inScope.set(String(row.round_document_id), row);
        }
        const rows = firstAnswers.answers.flatMap((answer) => {
          const round = answer.roundDocumentId === null ? undefined : inScope.get(answer.roundDocumentId);
          return round ? [{ ...round, row_id: answer.entryId, from_at: answer.raisedAt, to_at: answer.postedAt }] : [];
        });
        return { rows, truncated: firstAnswers.truncated };
      }
      case "days-to-decision":
        // Per completing decision recorded in the period (17.1 D-36: an act that recorded a review date): from its
        // round's opening to the decision.
        return { rows: await inScopeRound(connection.queryBuilder().from("csrm_risk_decisions as d")
          .join("csrm_risk_decisions_round_lnk as decision_round_link", "decision_round_link.csrm_risk_decision_id", "d.id")
          .join("csrm_assessment_rounds as ar", "ar.id", "decision_round_link.csrm_assessment_round_id"), scope)
          .whereNotNull("d.review_date")
          .whereNot("d.act", "void")
          .where("d.recorded_at", ">=", periodStart)
          .where("d.recorded_at", "<", asOf)
          .select("d.id as row_id", ...SUBJECT_COLUMNS, ...ROUND_COLUMNS, "ar.opened_at as from_at", "d.recorded_at as to_at")
          .orderBy([{ column: "d.recorded_at", order: "desc" }, { column: "d.id", order: "desc" }])
          .limit(limit) as RecordValue[], truncated: false };
      default: {
        const unknown: never = measure;
        throw new CycleTimesRepositoryError(`Unknown round measure ${String(unknown)}.`);
      }
    }
  }

  /** A measure's figure and its records from its one read: the first `cap` rows with a value, slowest or largest first. */
  async function measureFigureAndRecords(measure: RoundMeasure, scope: ReportScope, periodStart: Date, asOf: Date) {
    const cap = THROUGHPUT_SAMPLE_CAP;
    const { rows: raw, truncated: readTruncated } = await measureRows(measure, scope, periodStart, asOf);
    const counted = COUNT_MEASURES.has(measure);
    const kept: MeasureRow[] = raw.slice(0, cap).flatMap((row) => {
      const value = counted ? wholeCountOf(row.total) : elapsedDays(row.from_at, row.to_at);
      if (value === null) return [];
      return [{
        value,
        tieBreaker: idOf(row),
        record: { ...subjectOf(row), round: roundOf(row), value: counted ? value : oneDecimal(value), at: isoOrNull(row.to_at) },
      }];
    });
    const sorted = kept.map((row) => row.value as number).sort((left, right) => left - right);
    const figure: RoundMeasureFigure = {
      measure,
      unit: counted ? "count" : "days",
      median: sampleMedian(sorted),
      p90: nearestRank(sorted, 0.9, STAGE_PERCENTILE_MIN_SAMPLE),
      sampleSize: sorted.length,
      truncated: raw.length > cap || readTruncated,
    };
    kept.sort((left, right) => (right.value as number) - (left.value as number) || right.tieBreaker - left.tieBreaker);
    return { figure, rows: kept.map((row) => row.record) };
  }

  /** The acceptance rounds opened in the period, of one outcome (`any`: all), newest first under the cap. */
  async function acceptanceRoundsOfOutcome(roundOutcome: RoundOutcomeFilter, scope: ReportScope, periodStart: Date, asOf: Date) {
    const cap = THROUGHPUT_SAMPLE_CAP;
    const query = inScopeRound(rounds(), scope)
      .where("ar.kind", "acceptance")
      .where("ar.opened_at", ">=", periodStart)
      .where("ar.opened_at", "<", asOf);
    if (roundOutcome !== "any") query.where("ar.outcome", roundOutcome);
    const raw = await query
      .select("ar.id as row_id", ...SUBJECT_COLUMNS, ...ROUND_COLUMNS, "ar.opened_at as to_at")
      .orderBy([{ column: "ar.opened_at", order: "desc" }, { column: "ar.id", order: "desc" }])
      .limit(cap + 1) as RecordValue[];
    const rows = raw.slice(0, cap).map((row) => ({ ...subjectOf(row), round: roundOf(row), value: null, at: isoOrNull(row.to_at) }));
    const figure: AcceptanceOutcomeFigure = { measure: "acceptance-rounds", roundOutcome, count: rows.length, truncated: raw.length > cap };
    return { figure, rows };
  }

  /** The open bucket of the review queue (its own status bound) in the scope, with each request's latest stage row as `ls`. */
  function openRequests(scope: ReportScope, viewerId?: number): QueryBuilder {
    const query = connection.queryBuilder().from("csrm_assessment_requests as r")
      .whereIn("r.request_status", [...reviewQueueStatuses("open")]);
    applyRequestScopeFilters(query as never, scope, "r");
    if (viewerId !== undefined) {
      // The queue's assignee=me: the request's assigned-analyst link names the viewer's numeric IdamBox User id.
      query.whereExists((assigned) => {
        assigned.from("csrm_assessment_requests_assigned_analyst_lnk as aa")
          .whereRaw("aa.csrm_assessment_request_id = r.id")
          .where("aa.idambox_user_id", viewerId)
          .select("aa.id");
      });
    }
    return joinLatestStage(connection, query, "r.id", "ls");
  }

  async function ageingTable(today: string, scope: ReportScope, viewerId?: number): Promise<AgeingTable> {
    const recordedBands = AGEING_BANDS.filter((band): band is Exclude<AgeBand, "not-recorded"> => band !== "not-recorded");
    // MD-04 (part): every band of every stage, and the not-recorded count, in one grouped read (whereAgeBand's bounds as
    // count columns), plus the open bucket's total: two queries per table where there were six.
    const [byStage, totalRow] = await Promise.all([
      openRequests(scope, viewerId)
        .groupBy("ls.stage")
        .select("ls.stage as stage", ...ageBandCountColumns(connection, today, "r.id", "ls")) as Promise<RecordValue[]>,
      openRequests(scope, viewerId).countDistinct({ total: "r.id" }).first() as Promise<RecordValue | undefined>,
    ]);
    const stageRows = new Map(byStage.map((row) => [row.stage, row]));
    const rows: AgeingTable["rows"] = [];
    for (const stage of OPEN_REQUEST_STAGES as readonly OpenRequestStage[]) {
      const bands = Object.fromEntries(AGEING_BANDS.map((band) => [band, 0])) as Record<AgeBand, number>;
      const counts = stageRows.get(stage);
      recordedBands.forEach((band) => { bands[band] = counts === undefined ? 0 : wholeCountOf(counts[band] ?? 0); });
      const total = Object.values(bands).reduce((sum, count) => sum + count, 0);
      if (total > 0) rows.push({ stage, bands, total });
    }
    const notRecorded = byStage.reduce((sum, row) => sum + wholeCountOf(row["not-recorded"] ?? 0), 0);
    const total = wholeCountOf(totalRow?.total ?? 0);
    /*
     * LW-06 (P22-E1 item 8; P22-E2 item 4): every figure is served as counted, each equal to its list. An open request whose
     * latest stage row is outside the open stages (inconsistent data, or an act that bypassed the recorder) is in the total
     * and in no row: the table does not add up, and the gap is logged and left visible, never folded into Not recorded.
     */
    const inRows = rows.reduce((sum, row) => sum + row.total, 0);
    if (inRows + notRecorded !== total) {
      warn(`CSRM queue ageing does not add up: ${total} open, ${inRows} in stage rows, ${notRecorded} not recorded.`);
    }
    return { rows, total, notRecorded };
  }

  async function queueAgeing(input: { today: string; viewerId: number | null; scope: ReportScope }): Promise<QueueAgeingFigures> {
    if (!isUtcDate(input.today)) throw new CycleTimesRepositoryError("CSRM report date is invalid.");
    if (input.viewerId !== null && (!Number.isSafeInteger(input.viewerId) || input.viewerId < 1)) {
      throw new CycleTimesRepositoryError("CSRM queue ageing viewer is invalid.");
    }
    const viewerId = input.viewerId;
    const [recordedFrom, team, yours] = await Promise.all([
      stageHistoryRecordedFrom(connection),
      ageingTable(input.today, input.scope),
      viewerId === null ? Promise.resolve({ rows: [], total: 0, notRecorded: 0 }) : ageingTable(input.today, input.scope, viewerId),
    ]);
    return { recordedFrom, predatingOpen: team.notRecorded, team, yours };
  }

  async function roundMeasureRecords(input: RoundMeasureRecordsInput) {
    if (!(ROUND_MEASURES as readonly unknown[]).includes(input.measure)) throw new CycleTimesRepositoryError("CSRM cycle times measure is invalid.");
    const { periodStart, asOf } = cycleTimesWindow(input.today, input.period);
    if (input.roundOutcome !== undefined) {
      if (input.measure !== "acceptance-rounds" || !(ROUND_OUTCOME_FILTERS as readonly unknown[]).includes(input.roundOutcome)) {
        throw new CycleTimesRepositoryError("CSRM cycle times round outcome is invalid.");
      }
      return acceptanceRoundsOfOutcome(input.roundOutcome, input.scope, periodStart, asOf);
    }
    return measureFigureAndRecords(input.measure, input.scope, periodStart, asOf);
  }

  return {
    stageRecords,
    roundMeasureRecords,
    queueAgeing,
    async cycleTimes(input) {
      const { periodStart, periodEnd, asOf } = cycleTimesWindow(input.today, input.period);
      const [ageing, timeToRelease, stages, roundFigures, outcomes] = await Promise.all([
        queueAgeing({ today: input.today, viewerId: input.viewerId, scope: input.scope }),
        // The throughput report's window (F-B17): the same function over the same bounds, so the two read one sample.
        timeToReleaseSample(connection, { periodStart, periodEnd, scope: input.scope }),
        Promise.all(EPISODE_STAGES.map(async (stage) => {
          const { figure, rows } = await stageRecords({ ...input, stage });
          return { ...figure, slowest: rows.slice(0, SLOWEST_ITEMS_LIMIT) };
        })),
        Promise.all(ROUND_MEASURES.map(async (measure) => (await measureFigureAndRecords(measure, input.scope, periodStart, asOf)).figure)),
        Promise.all(ROUND_OUTCOME_FILTERS.map(async (outcome) => (await acceptanceRoundsOfOutcome(outcome, input.scope, periodStart, asOf)).figure.count)),
      ]);
      const [any, recalled, returned] = outcomes;
      return {
        recordedFrom: ageing.recordedFrom,
        predatingOpen: ageing.predatingOpen,
        timeToRelease,
        stages,
        rounds: roundFigures,
        acceptanceRoundOutcomes: { any, recalled, returned },
        queueAgeing: { team: ageing.team, yours: ageing.yours },
      };
    },
  };
}
