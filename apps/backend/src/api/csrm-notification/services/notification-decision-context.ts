import { parseContestSnapshot } from "../../../csrm/contest-snapshot";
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

/*
 * Phase 17.2 (17.2-UI-SPEC §10; 17.2-09): what the contest records tell the wording of three contest kinds, joined at
 * read time and never stored (NotificationRow's `contest`), each from the record its envelope names on the row's own
 * assessment:
 *
 * - `contest-point-raised`: the point's target as its snapshot labels it (the participant-visible label, trimmed);
 * - `contest-point-replied`: whether the reply's entry was written in the analyst part or in a participant's part;
 * - `assessment-returned`: the part the sender sent the round back in, from the returned round's `closedByParts`
 *   (risk-owner before executive-approver when the sender held both).
 *
 * A record that is missing or unreadable reads null, and the sentence then reads its next form down, never a guessed
 * target or part. A page holds at most its page size of rows, and each row reads at most two records, by number.
 */

const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const ENTRY_UID = "api::csrm-contest-point.csrm-contest-entry";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";

type ContestContext = NonNullable<NotificationRow["contest"]>;

function documentsOf(strapi: DecisionContextStrapi, uid: string): Documents {
  return strapi.documents(uid) as Documents;
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function targetLabelOf(strapi: DecisionContextStrapi, assessmentDocumentId: string, pointNumber: number): Promise<string | null> {
  const [point] = await documentsOf(strapi, POINT_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, number: { $eq: pointNumber } },
    fields: ["targetSnapshot"],
    limit: 1,
  });
  const label = point ? parseContestSnapshot(point.targetSnapshot)?.target.label.trim() : undefined;
  return label ? label : null;
}

async function replyAuthorPartOf(strapi: DecisionContextStrapi, assessmentDocumentId: string, pointNumber: number, entrySequence: number): Promise<ContestContext["authorPart"]> {
  const [entry] = await documentsOf(strapi, ENTRY_UID).findMany({
    filters: {
      point: { assessment: { documentId: { $eq: assessmentDocumentId } }, number: { $eq: pointNumber } },
      sequence: { $eq: entrySequence },
      kind: { $eq: "reply" },
    },
    fields: ["authorParts"],
    limit: 1,
  });
  const parts = entry && Array.isArray(entry.authorParts) ? entry.authorParts : [];
  if (parts.includes("security-analyst")) return "security-analyst";
  return parts.some((part) => part === "requestor" || part === "risk-owner" || part === "executive-approver") ? "participant" : null;
}

async function senderPartOf(strapi: DecisionContextStrapi, assessmentDocumentId: string, roundNumber: number): Promise<ContestContext["senderPart"]> {
  const [round] = await documentsOf(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: "acceptance" }, number: { $eq: roundNumber } },
    fields: ["outcome", "closedByParts"],
    limit: 1,
  });
  if (!round || round.outcome !== "returned" || !isRecord(round.closedByParts) || round.closedByParts.schemaVersion !== 1) return null;
  const parts = Array.isArray(round.closedByParts.parts) ? round.closedByParts.parts : [];
  if (parts.includes("risk-owner")) return "risk-owner";
  return parts.includes("executive-approver") ? "executive-approver" : null;
}

/** `rows` with each contest row's `contest` read from its point, entry or round; every other row as it was. */
export async function withContestContext(strapi: DecisionContextStrapi, rows: readonly NotificationRow[]): Promise<NotificationRow[]> {
  const result: NotificationRow[] = [];
  for (const row of rows) {
    const assessmentId = row.assessment?.documentId ?? null;
    if (assessmentId !== null && row.kind === "contest-point-raised") {
      const facts = parseNotificationFacts("contest-point-raised", row.facts);
      const targetLabel = facts ? await targetLabelOf(strapi, assessmentId, facts.pointNumber) : null;
      result.push({ ...row, contest: { targetLabel, authorPart: null, senderPart: null } });
      continue;
    }
    if (assessmentId !== null && row.kind === "contest-point-replied") {
      const facts = parseNotificationFacts("contest-point-replied", row.facts);
      const authorPart = facts ? await replyAuthorPartOf(strapi, assessmentId, facts.pointNumber, facts.entrySequence) : null;
      result.push({ ...row, contest: { targetLabel: null, authorPart, senderPart: null } });
      continue;
    }
    if (assessmentId !== null && row.kind === "assessment-returned") {
      const facts = parseNotificationFacts("assessment-returned", row.facts);
      const senderPart = facts ? await senderPartOf(strapi, assessmentId, facts.roundNumber) : null;
      result.push({ ...row, contest: { targetLabel: null, authorPart: null, senderPart } });
      continue;
    }
    result.push(row);
  }
  return result;
}
