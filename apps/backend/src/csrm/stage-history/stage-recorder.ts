/*
 * The one writer of a request's stage history (Phase 21 D-05, D-07, D-08; docs/contract-gaps/phase-21-stage-history.md,
 * "The Recorder, the Acts and the Lock Order" and "Write Discipline"; 21-RESEARCH R3).
 *
 * Every act that can move a request's stage runs its work through `withStageRecording`, inside its own transaction:
 * 1. outside a transaction, with a cause outside `STAGE_CAUSES` or without a valid instant, it refuses and runs nothing
 *    (19.1's `notify` guard);
 * 2. it re-takes the request row lock inside the act's transaction, in 19.1's `lockRequestRow` shape: a nested
 *    `strapi.db.transaction` that joins the open one, then `SELECT id … FOR UPDATE` on the request row bound to it. It
 *    never calls the per-request lock module's in-process tail, which is never nested for one request. Every act has
 *    locked the request row first in its own transaction (ruling 9), so this re-takes a held row and orders nothing new;
 * 3. it derives the stage before the act, runs the act, and derives it after;
 * 4. it appends one row when the stage after is a stage and differs from the request's latest row or, when the request
 *    has none, from the stage before the act: a request that predates deployment gains its first row only when its stage
 *    really changes, so every first row's entry time is true (D-08), and an act that changes nothing writes nothing;
 * 5. the row's `enteredAt` is the act's own instant, the `Date` the act writes as its fact; the recorder reads no clock.
 *    It never precedes the latest row's entry: an act whose instant lags the latest row (one that committed while the
 *    act ran) is entered at the latest row's entry, so no episode is negative (Phase 21 code review MD-01).
 *    `sequence` is the latest row's plus one.
 *
 * Phase 22 (22-14; the pilot's ruling P22-E1 item 8; LW-08's guard, code only): a lock that finds no request row refuses
 * before the act runs, and a history whose latest sequence two rows hold refuses before anything is appended. No index
 * or migration backs either; the unique (request, sequence) index stays deferred to R-08-37's owner.
 *
 * The row is written through the Document Service inside the act's transaction, so an act that fails or rolls back
 * leaves no row. Every await is sequential: a transaction's work never runs two queries at once.
 */
import { deriveRequestStage, type RequestStage, type StageFacts } from "./stage-derivation";
import { isStageCause, type StageCause } from "./stage-causes";
import { loadStageFacts, type StageFactsStrapi } from "./stage-facts";

export const STAGE_TRANSITION_UID = "api::csrm-stage-transition.csrm-stage-transition";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";

export class StageRecordingError extends Error {
  constructor(message = "CSRM stage recording requires the act's transaction.") {
    super(message);
    this.name = "StageRecordingError";
  }
}

/** What an act tells the recorder: the request, the cause, who acted and when, and the round it opened or closed. */
export type StageRecordingInput = {
  requestDocumentId: string;
  cause: StageCause;
  /** The acting IdamBox User; null only for a system act, of which Phase 21 has none. */
  actorDocumentId: string | null;
  /** The act's own instant, the one it writes as its fact. */
  at: Date;
  /**
   * The round the act opened or closed (D-10). An act that creates its round inside `work` passes a getter, which the
   * recorder reads after `work` returns, so the row carries the round the act created (21-05).
   */
  roundDocumentId?: string | null | (() => string | null);
};

/** The latest stage row of a request, as the recorder compares it; `enteredAt` bounds the next row's entry (MD-01). */
export type LatestStageRow = { stage: string; sequence: number; enteredAt?: Date | null };

/** The row the recorder appends. */
export type StageRowData = {
  request: string;
  stage: RequestStage;
  enteredAt: string;
  enteredBy: string | null;
  cause: StageCause;
  round: string | null;
  sequence: number;
};

/** The recorder's dependencies, each scoped to one request; `createStageRecorder` takes them so the rules test alone. */
export type StageRecorderDependencies = {
  inTransaction: () => boolean;
  /** Locks the request row; true when the `SELECT id … FOR UPDATE` found it (P22-E1 item 8). */
  lockRequest: (requestDocumentId: string) => Promise<boolean>;
  loadFacts: (requestDocumentId: string) => Promise<StageFacts | null>;
  readLatest: (requestDocumentId: string) => Promise<LatestStageRow | null>;
  /** How many of the request's rows hold `sequence` (P22-E1 item 8). */
  countAtSequence: (requestDocumentId: string, sequence: number) => Promise<number>;
  append: (data: StageRowData) => Promise<unknown>;
};

export type StageRecorder = <T>(input: StageRecordingInput, work: () => Promise<T>) => Promise<T>;

function validInstant(value: unknown): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function stageOf(facts: StageFacts | null): RequestStage | null {
  return facts === null ? null : deriveRequestStage(facts);
}

/** The recorder over its dependencies: the rules, with no Strapi in reach. */
export function createStageRecorder(dependencies: StageRecorderDependencies): StageRecorder {
  return async function recordStage<T>(input: StageRecordingInput, work: () => Promise<T>): Promise<T> {
    if (!dependencies.inTransaction()) throw new StageRecordingError();
    if (!isStageCause(input?.cause)) throw new StageRecordingError("CSRM stage recording needs a known cause.");
    if (!validInstant(input.at)) throw new StageRecordingError("CSRM stage recording needs the act's instant.");
    if (typeof input.requestDocumentId !== "string" || input.requestDocumentId.length === 0) {
      throw new StageRecordingError("CSRM stage recording needs the request.");
    }
    const { requestDocumentId } = input;
    if (!(await dependencies.lockRequest(requestDocumentId))) throw new StageRecordingError("CSRM stage recording needs the request.");
    const before = stageOf(await dependencies.loadFacts(requestDocumentId));
    const result = await work();
    const after = stageOf(await dependencies.loadFacts(requestDocumentId));
    const latest = await dependencies.readLatest(requestDocumentId);
    if (latest !== null && (await dependencies.countAtSequence(requestDocumentId, latest.sequence)) > 1) {
      throw new StageRecordingError("CSRM stage history has two rows at one sequence.");
    }
    if (after !== null && after !== (latest?.stage ?? before)) {
      // MD-01: never before the latest row's entry, so the entries never decrease by sequence.
      const latestEntry = latest?.enteredAt ?? null;
      const enteredAt = latestEntry !== null && latestEntry.getTime() > input.at.getTime() ? latestEntry : input.at;
      await dependencies.append({
        request: requestDocumentId,
        stage: after,
        enteredAt: enteredAt.toISOString(),
        enteredBy: input.actorDocumentId ?? null,
        cause: input.cause,
        round: (typeof input.roundDocumentId === "function" ? input.roundDocumentId() : input.roundDocumentId) ?? null,
        sequence: (latest?.sequence ?? 0) + 1,
      });
    }
    return result;
  };
}

/** The Strapi surface the recorder reads and writes, all inside the act's transaction. */
export type StageRecordingStrapi = StageFactsStrapi & {
  db: {
    inTransaction: () => boolean;
    transaction: <T>(work: (context: { trx: unknown }) => Promise<T>) => Promise<T>;
    queryBuilder: (uid: string) => {
      select: (columns: string[]) => unknown;
      where: (where: Record<string, unknown>) => unknown;
      forUpdate: () => unknown;
      transacting: (transaction: unknown) => unknown;
      execute: <T>() => Promise<T>;
    };
    query: (uid: string) => unknown;
  };
};

type StageQuery = {
  findOne: (query: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
  count: (query: Record<string, unknown>) => Promise<number>;
};
type StageDocuments = { create: (input: { data: Record<string, unknown> }) => Promise<unknown> };

/** The recorder's dependencies from Strapi. */
function strapiDependencies(strapi: StageRecordingStrapi): StageRecorderDependencies {
  return {
    inTransaction: () => strapi.db.inTransaction(),
    // 19.1's lockRequestRow: inside the act's transaction the nested call joins it, and the row lock binds to it.
    lockRequest: (requestDocumentId) => strapi.db.transaction(async ({ trx }) => {
      const query = strapi.db.queryBuilder(REQUEST_UID);
      query.select(["id"]);
      query.where({ documentId: requestDocumentId });
      query.forUpdate();
      query.transacting(trx);
      const rows = await query.execute<unknown>();
      return Array.isArray(rows) ? rows.length > 0 : rows !== null && rows !== undefined;
    }),
    loadFacts: (requestDocumentId) => loadStageFacts(strapi, requestDocumentId),
    readLatest: async (requestDocumentId) => {
      const row = await (strapi.db.query(STAGE_TRANSITION_UID) as StageQuery).findOne({
        where: { request: { documentId: requestDocumentId } },
        orderBy: { sequence: "desc" },
      });
      if (row === null || row === undefined) return null;
      const sequence = Number(row.sequence);
      const enteredAt = row.enteredAt instanceof Date ? row.enteredAt : new Date(String(row.enteredAt));
      if (typeof row.stage !== "string" || !Number.isSafeInteger(sequence) || sequence < 1 || !validInstant(enteredAt)) {
        throw new StageRecordingError("CSRM stage history is malformed.");
      }
      return { stage: row.stage, sequence, enteredAt };
    },
    countAtSequence: (requestDocumentId, sequence) => (strapi.db.query(STAGE_TRANSITION_UID) as StageQuery).count({
      where: { request: { documentId: requestDocumentId }, sequence },
    }),
    append: (data) => (strapi.documents(STAGE_TRANSITION_UID) as StageDocuments).create({ data }),
  };
}

/**
 * Runs `work`, one act's writes, and records the stage it moved the request into. Call it inside the act's own
 * transaction, after the act has locked the request row.
 */
export async function withStageRecording<T>(strapi: StageRecordingStrapi, input: StageRecordingInput, work: () => Promise<T>): Promise<T> {
  return createStageRecorder(strapiDependencies(strapi))(input, work);
}
