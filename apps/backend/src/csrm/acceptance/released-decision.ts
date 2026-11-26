import type { AcceptanceAuthority } from "../risk-scale";
import { releasedDecisionOf, standingActs, type DecisionRowFacts, type ValidDecision } from "./decision-sequence";

/*
 * Phase 17.1 (17.1-12; D-51, D-52; 17.1-UI-SPEC §9): each released risk's decision, as the released export's Risks sheet
 * and the Risk Register's risk detail show it. Pure: the caller loads the assessment's decision rows (loadDecisionRows,
 * read through decisionRowFactsOf); this groups them by risk and reads the decision each risk was released with
 * (releasedDecisionOf), in the authority its acts recorded. A risk released before this flow has no rows, so no entry.
 */

type RecordValue = Record<string, unknown>;

/** A stored decision row with the rules' facts beside it (acceptance-rounds.ts's StoredDecisionRow). */
export type ReleasedDecisionRow = DecisionRowFacts & { riskId: string; row: RecordValue };

export type ReleasedDecision<T extends ReleasedDecisionRow = ReleasedDecisionRow> = ValidDecision<T> & {
  /** Whether the decision is a time-limited exception (the executive approver's decide on a Critical risk). */
  exception: boolean;
};

const AUTHORITIES: ReadonlySet<string> = new Set<AcceptanceAuthority>(["risk-owner", "risk-owner-with-executive-approval", "executive-exception"]);

function recordedAuthority(value: unknown): AcceptanceAuthority | null {
  return typeof value === "string" && AUTHORITIES.has(value) ? value as AcceptanceAuthority : null;
}

/** One risk's released decision from its rows, or null: the authority the newest standing act recorded, its sequence complete. */
export function releasedDecisionOfRisk<T extends ReleasedDecisionRow>(rows: readonly T[]): ReleasedDecision<T> | null {
  const authority = standingActs(rows).map((row) => recordedAuthority(row.row.authority)).filter((value): value is AcceptanceAuthority => value !== null).at(-1);
  if (!authority) return null;
  const decision = releasedDecisionOf(rows, authority);
  return decision ? { ...decision, exception: authority === "executive-exception" } : null;
}

/** Every released risk's decision, by risk documentId; a risk with none has no entry. */
export function releasedDecisionsByRisk<T extends ReleasedDecisionRow>(rows: readonly T[]): Map<string, ReleasedDecision<T>> {
  const byRisk = new Map<string, T[]>();
  for (const row of rows) byRisk.set(row.riskId, [...(byRisk.get(row.riskId) ?? []), row]);
  const decisions = new Map<string, ReleasedDecision<T>>();
  for (const [riskId, own] of byRisk) {
    const decision = releasedDecisionOfRisk(own);
    if (decision) decisions.set(riskId, decision);
  }
  return decisions;
}
