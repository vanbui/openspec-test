import { parseNotificationFacts } from "../notification-facts";
import type { NotificationRow } from "./notification-projection";

/*
 * Phase 17.1 (17.1-UI-SPEC §10; 17.1-07's carry-over to 17.1-08): what the decision rows tell the wording of two
 * acceptance kinds, joined at read time and never stored (NotificationRow's `decision`):
 *
 * - `executive-approval-requested`: whether the owner's act its envelope names (`decisionId`) waits on an approval (a
 *   High decide) or a decision (a Critical propose);
 * - `decision-recorded`: the part the decider recorded in, from their rows in the envelope's round on the assessment;
 *   a batch in two parts, or no row found, reads null.
 *
 * Absent or null, those forms read at the record level, never a guessed act or part. Reads go through the Document
 * Service; a page holds at most its page size of rows, so the reads stay bounded.
 */

const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
/* The rows one decider records in one round: 200 risks of at most 20 revisions each keeps far below it. */
const ROUND_ROWS_READ_LIMIT = 5_000;

type RecordValue = Record<string, unknown>;
type Documents = { findMany: (query: RecordValue) => Promise<RecordValue[]> };
export type DecisionContextStrapi = { documents: (uid: string) => unknown };

function decisions(strapi: DecisionContextStrapi): Documents {
  return strapi.documents(DECISION_UID) as Documents;
}

function requestedOf(act: unknown): "approval" | "decision" | null {
  if (act === "decide") return "approval";
  if (act === "propose") return "decision";
  return null;
}

/** `rows` with each acceptance row's `decision` read from its decision rows; every other row as it was. */
export async function withDecisionContext(strapi: DecisionContextStrapi, rows: readonly NotificationRow[]): Promise<NotificationRow[]> {
  const requestedIds = new Set<string>();
  for (const row of rows) {
    if (row.kind !== "executive-approval-requested") continue;
    const facts = parseNotificationFacts("executive-approval-requested", row.facts);
    if (facts) requestedIds.add(facts.decisionId);
  }
  const acts = new Map<string, unknown>();
  if (requestedIds.size > 0) {
    const found = await decisions(strapi).findMany({
      filters: { documentId: { $in: [...requestedIds] } }, fields: ["documentId", "act"], limit: requestedIds.size,
    });
    for (const decision of found) if (typeof decision.documentId === "string") acts.set(decision.documentId, decision.act);
  }
  const result: NotificationRow[] = [];
  for (const row of rows) {
    if (row.kind === "executive-approval-requested") {
      const facts = parseNotificationFacts("executive-approval-requested", row.facts);
      const requested = facts ? requestedOf(acts.get(facts.decisionId)) : null;
      result.push({ ...row, decision: { requested, deciderPart: null } });
      continue;
    }
    if (row.kind === "decision-recorded" && row.assessment !== null) {
      const facts = parseNotificationFacts("decision-recorded", row.facts);
      let deciderPart: "risk-owner" | "executive-approver" | null = null;
      if (facts) {
        const found = await decisions(strapi).findMany({
          filters: {
            actor: { documentId: { $eq: facts.actorDocumentId } },
            assessment: { documentId: { $eq: row.assessment.documentId } },
            round: { number: { $eq: facts.roundNumber }, kind: { $eq: "acceptance" } },
          },
          fields: ["part"],
          limit: ROUND_ROWS_READ_LIMIT,
        });
        const parts = new Set(found.map((decision) => decision.part));
        const [only] = [...parts];
        if (parts.size === 1 && (only === "risk-owner" || only === "executive-approver")) deciderPart = only;
      }
      result.push({ ...row, decision: { requested: null, deciderPart } });
      continue;
    }
    result.push(row);
  }
  return result;
}
