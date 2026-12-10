/*
 * Phase 17.1 (D-22, D-23; 17.1-PLAN-CHECK iteration 2, B3): the open acceptance round as the guard's three loaders read
 * it inside their transactions (withAssessmentLock, the risk proposals read and the risk proposal job's execution), in
 * the form of Phase 17's loadOpenResponseRound (W13). It lives in this leaf module, which imports nothing of the
 * workflow, because the guard's module loads it: acceptance-rounds.ts, which re-exports it, imports the review module,
 * which imports the guard's, so a load from the guard's side through it would read a class before its definition.
 */

type RecordValue = Record<string, unknown>;
type DocumentReader = { documents: (uid: string) => unknown };
type Documents = { findMany: (query: RecordValue) => Promise<RecordValue[]> };

const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";

/** The round entity's kind for an acceptance round (record 2, "Rounds"). */
export const ACCEPTANCE_ROUND_KIND = "acceptance";

/**
 * The open acceptance round of an assessment: at most one round of either kind is open at a time (D-22). Phase 22
 * (22-07; D-11): with its stored `criteria`, as written, which every in-round act reads through round-criteria.ts's
 * criteriaFor (null for a round opened before Phase 22). A fact built without reading them (a guard's own fixture) has
 * none, and criteriaFor refuses it rather than read it as a pre-Phase 22 round.
 */
export type OpenAcceptanceRound = { documentId: string; number: number; criteria?: unknown };

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 255;
}

/**
 * The assessment's open acceptance round, the newest `acceptance` round whose `closedAt` is null, or null. Called inside
 * a lock it reads in that transaction (the Document Service joins it), so the guard decides on what the lock holds. A
 * malformed row fails closed.
 */
export async function loadOpenAcceptanceRound(strapi: DocumentReader, assessmentDocumentId: string): Promise<OpenAcceptanceRound | null> {
  const rows = await (strapi.documents(ROUND_UID) as Documents).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ACCEPTANCE_ROUND_KIND }, closedAt: { $null: true } },
    fields: ["documentId", "number", "criteria"],
    sort: ["number:desc"],
    limit: 1,
  });
  const row = rows[0];
  if (!row) return null;
  if (!isId(row.documentId) || !Number.isSafeInteger(row.number) || (row.number as number) < 1) {
    throw new Error("CSRM acceptance round state is malformed.");
  }
  return { documentId: row.documentId, number: row.number as number, criteria: row.criteria ?? null };
}
