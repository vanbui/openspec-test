import { normalizeDateTime } from "../insights/utc-date";
import { peerApprovalRequirement, type PeerApprovalRiskFact } from "../review-policy";

/*
 * Phase 17.1 (D-08 to D-10, D-14; docs/contract-gaps/phase-17.1-review-and-peer-approval.md "The reviewLog envelope
 * v1", "Explicit Review", "Peer Approval and the Review Policy"): when an explicit review counts, what changed since
 * it, and when a peer approval stands, each one pure rule. Gates read the review facts only (`reviewedAt`,
 * `reviewedBy`, `reviewWithdrawnAt` and the peer facts); the log is narrative history and the source of "changed since
 * review", parsed closed and failing safe, so a damaged log can never move a review, an approval or a gate. Nothing
 * here imports Strapi; datetimes are read in any driver form through normalizeDateTime.
 */

export const REVIEW_STATES = Object.freeze(["not-reviewed", "current", "withdrawn", "reviewed-before-reassignment", "reviewed-before-recall"] as const);
export type ReviewState = (typeof REVIEW_STATES)[number];

export const PEER_APPROVAL_STATES = Object.freeze(["not-required", "not-asked", "asked", "approved"] as const);
export type PeerApprovalState = (typeof PEER_APPROVAL_STATES)[number];

export const REVIEW_LOG_ACTIONS = Object.freeze(["reviewed", "withdrawn", "undone", "peer-approval-requested", "peer-approval-given"] as const);
export type ReviewLogAction = (typeof REVIEW_LOG_ACTIONS)[number];

/**
 * The edit kinds a `withdrawn` entry's risk descriptor names (record 1, "The reviewLog envelope v1"). Phase 18 (ruling
 * 11; the record's Phase 18 amendment): a risk table save and an import commit name themselves, with their first
 * changed risk, so the log says truthfully what withdrew the review.
 */
export const REVIEW_EDIT_RISK_KINDS = Object.freeze([
  "fields", "created", "withdrawn", "reinstated", "owner", "executive-approver", "control-added", "control-updated", "control-removed",
  "ai-accepted", "response-accepted",
  "table-saved", "import-committed",
] as const);
export type ReviewEditRiskKind = (typeof REVIEW_EDIT_RISK_KINDS)[number];

/** The log holds at most this many entries (record 1, "Bounds"); a longer log does not parse. */
export const REVIEW_LOG_MAX_ENTRIES = 1000;

export type ReviewEdit =
  | { target: "assessment"; kind: "fields" }
  | { target: "risk"; riskId: string; riskNumber: string; kind: ReviewEditRiskKind };

export type ReviewSections = { assessment: string; risks: Array<{ riskId: string; riskNumber: string; fingerprint: string }> };

export type ReviewLogEntry =
  | { action: "reviewed"; by: string; at: string; sections: ReviewSections }
  | { action: "withdrawn"; by: string; at: string; edit: ReviewEdit }
  | { action: "undone"; by: string; at: string }
  | { action: "peer-approval-requested"; by: string; at: string; approverId: string }
  | { action: "peer-approval-given"; by: string; at: string };

/** A parsed log. `readable` is false for a log that does not parse, which projects as "history unavailable". */
export type ReviewLog = { readable: boolean; entries: ReviewLogEntry[] };

const FINGERPRINT = /^sha256:[0-9a-f]{64}$/;
const ID_MAX_LENGTH = 255;

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: RecordValue, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= ID_MAX_LENGTH;
}

function isInstant(value: unknown): value is string {
  return typeof value === "string" && normalizeDateTime(value) !== null;
}

function isFingerprint(value: unknown): value is string {
  return typeof value === "string" && FINGERPRINT.test(value);
}

function parseSections(value: unknown): ReviewSections | null {
  if (!isRecord(value) || !hasExactKeys(value, ["assessment", "risks"]) || !isFingerprint(value.assessment) || !Array.isArray(value.risks)) return null;
  const risks: ReviewSections["risks"] = [];
  for (const risk of value.risks) {
    if (!isRecord(risk) || !hasExactKeys(risk, ["riskId", "riskNumber", "fingerprint"])) return null;
    if (!isId(risk.riskId) || !isId(risk.riskNumber) || !isFingerprint(risk.fingerprint)) return null;
    risks.push({ riskId: risk.riskId, riskNumber: risk.riskNumber, fingerprint: risk.fingerprint });
  }
  return { assessment: value.assessment, risks };
}

function parseEdit(value: unknown): ReviewEdit | null {
  if (!isRecord(value)) return null;
  if (value.target === "assessment") return hasExactKeys(value, ["target", "kind"]) && value.kind === "fields" ? { target: "assessment", kind: "fields" } : null;
  if (value.target !== "risk" || !hasExactKeys(value, ["target", "riskId", "riskNumber", "kind"])) return null;
  if (!isId(value.riskId) || !isId(value.riskNumber) || !(REVIEW_EDIT_RISK_KINDS as readonly unknown[]).includes(value.kind)) return null;
  return { target: "risk", riskId: value.riskId, riskNumber: value.riskNumber, kind: value.kind as ReviewEditRiskKind };
}

function parseEntry(value: unknown): ReviewLogEntry | null {
  if (!isRecord(value) || !isId(value.by) || !isInstant(value.at)) return null;
  const { by, at } = value;
  switch (value.action) {
    case "reviewed": {
      const sections = hasExactKeys(value, ["action", "by", "at", "sections"]) ? parseSections(value.sections) : null;
      return sections ? { action: "reviewed", by, at, sections } : null;
    }
    case "withdrawn": {
      const edit = hasExactKeys(value, ["action", "by", "at", "edit"]) ? parseEdit(value.edit) : null;
      return edit ? { action: "withdrawn", by, at, edit } : null;
    }
    case "undone":
      return hasExactKeys(value, ["action", "by", "at"]) ? { action: "undone", by, at } : null;
    case "peer-approval-requested":
      return hasExactKeys(value, ["action", "by", "at", "approverId"]) && isId(value.approverId)
        ? { action: "peer-approval-requested", by, at, approverId: value.approverId }
        : null;
    case "peer-approval-given":
      return hasExactKeys(value, ["action", "by", "at"]) ? { action: "peer-approval-given", by, at } : null;
    default:
      return null;
  }
}

/**
 * The closed v1 parser. A stored null or absent log is an empty, readable log (never reviewed); an unknown version,
 * action, key or value, a non-object, or more than REVIEW_LOG_MAX_ENTRIES entries is an empty, unreadable log. It
 * never throws to a reader.
 */
export function parseReviewLog(value: unknown): ReviewLog {
  if (value === null || value === undefined) return { readable: true, entries: [] };
  const unreadable: ReviewLog = { readable: false, entries: [] };
  if (!isRecord(value) || !hasExactKeys(value, ["schemaVersion", "entries"]) || value.schemaVersion !== 1) return unreadable;
  if (!Array.isArray(value.entries) || value.entries.length > REVIEW_LOG_MAX_ENTRIES) return unreadable;
  const entries: ReviewLogEntry[] = [];
  for (const raw of value.entries) {
    const entry = parseEntry(raw);
    if (!entry) return unreadable;
    entries.push(entry);
  }
  return { readable: true, entries };
}

/** The latest `reviewed` entry, the only one "changed since review" compares with; null when none. */
export function latestReviewedEntry(log: ReviewLog): Extract<ReviewLogEntry, { action: "reviewed" }> | null {
  for (let index = log.entries.length - 1; index >= 0; index -= 1) {
    const entry = log.entries[index];
    if (entry.action === "reviewed") return entry;
  }
  return null;
}

/**
 * Whether the review counts for submission (D-09, D-10): `current` only when `reviewedAt` is set, the review is not
 * withdrawn, it was recorded by the request's current assignee and after the latest acceptance round closed;
 * otherwise the stale reason. v1's `reviewedBy` without `reviewedAt` is not a review (D-10). An unreadable stamp
 * fails closed as not reviewed.
 */
export function reviewCurrency(facts: {
  reviewedAt: unknown;
  reviewedById: string | null;
  reviewWithdrawnAt: unknown;
  assigneeId: string | null;
  latestAcceptanceRoundClosedAt: unknown;
}): { state: ReviewState } {
  const reviewedAt = normalizeDateTime(facts.reviewedAt);
  if (reviewedAt === null || !isId(facts.reviewedById)) return { state: "not-reviewed" };
  if (facts.reviewWithdrawnAt !== null && facts.reviewWithdrawnAt !== undefined) return { state: "withdrawn" };
  if (facts.reviewedById !== facts.assigneeId) return { state: "reviewed-before-reassignment" };
  const closedAt = normalizeDateTime(facts.latestAcceptanceRoundClosedAt);
  if (facts.latestAcceptanceRoundClosedAt !== null && facts.latestAcceptanceRoundClosedAt !== undefined
    && (closedAt === null || reviewedAt.getTime() <= closedAt.getTime())) {
    return { state: "reviewed-before-recall" };
  }
  return { state: "current" };
}

export type ChangedSections = {
  assessmentChanged: boolean;
  changedRiskNumbers: string[];
  addedRiskNumbers: string[];
  withdrawnRiskNumbers: string[];
};

/**
 * What differs from the latest review (D-08): the assessment's own fields, each active risk whose review-scope
 * fingerprint moved, risks added since and risks withdrawn since, by number. An edit later reverted marks nothing.
 * With no review to compare with, nothing is marked.
 */
export function changedSections(input: { latestReviewed: ReviewSections | null; current: ReviewSections }): ChangedSections {
  const { latestReviewed, current } = input;
  if (latestReviewed === null) return { assessmentChanged: false, changedRiskNumbers: [], addedRiskNumbers: [], withdrawnRiskNumbers: [] };
  const reviewedById = new Map(latestReviewed.risks.map((risk) => [risk.riskId, risk]));
  const currentIds = new Set(current.risks.map((risk) => risk.riskId));
  const changedRiskNumbers: string[] = [];
  const addedRiskNumbers: string[] = [];
  for (const risk of current.risks) {
    const before = reviewedById.get(risk.riskId);
    if (!before) addedRiskNumbers.push(risk.riskNumber);
    else if (before.fingerprint !== risk.fingerprint) changedRiskNumbers.push(risk.riskNumber);
  }
  const withdrawnRiskNumbers = latestReviewed.risks.filter((risk) => !currentIds.has(risk.riskId)).map((risk) => risk.riskNumber);
  return { assessmentChanged: latestReviewed.assessment !== current.assessment, changedRiskNumbers, addedRiskNumbers, withdrawnRiskNumbers };
}

/**
 * The peer approval's state (D-12, D-14; research Open Question 5). `not-required` when the policy needs none. The ask
 * counts only while the review is current, the named colleague is still eligible and it was made at or after the
 * review (a fresh review means asking again); otherwise `not-asked`. `approved` only when the named colleague approved
 * after the review it approved; any other approval leaves the ask standing as `asked`.
 */
export function peerApprovalState(facts: {
  required: boolean;
  peerApproverId: string | null;
  peerApprovalRequestedAt: unknown;
  peerApprovedById: string | null;
  peerApprovedAt: unknown;
  reviewedAt: unknown;
  reviewIsCurrent: boolean;
  approverEligible: boolean;
}): PeerApprovalState {
  if (!facts.required) return "not-required";
  const reviewedAt = normalizeDateTime(facts.reviewedAt);
  const requestedAt = normalizeDateTime(facts.peerApprovalRequestedAt);
  if (reviewedAt === null || requestedAt === null || !isId(facts.peerApproverId) || !facts.reviewIsCurrent || !facts.approverEligible) return "not-asked";
  if (requestedAt.getTime() < reviewedAt.getTime()) return "not-asked";
  const approvedAt = normalizeDateTime(facts.peerApprovedAt);
  if (facts.peerApprovedById === facts.peerApproverId && approvedAt !== null && approvedAt.getTime() > reviewedAt.getTime()) return "approved";
  return "asked";
}

/**
 * Where the review stands for the request lifecycle (D-49; 17.1-UI-SPEC §11.4), composed from the rules above exactly as
 * the review block composes them (assessment-review.ts's loadReviewContext): `recorded` when reviewCurrency reads the
 * review as current, the peer approval's state under the review policy's requirement over the active risks, and
 * `current` when the review is recorded with any peer approval the policy needs. The caller passes the active risks
 * after the active-risk rule and whether the named colleague is still eligible.
 */
export function reviewProgressOf(facts: {
  reviewedAt: unknown;
  reviewedById: string | null;
  reviewWithdrawnAt: unknown;
  assigneeId: string | null;
  latestAcceptanceRoundClosedAt: unknown;
  activeRisks: readonly PeerApprovalRiskFact[];
  peerApproverId: string | null;
  peerApprovalRequestedAt: unknown;
  peerApprovedById: string | null;
  peerApprovedAt: unknown;
  approverEligible: boolean;
}): { recorded: boolean; peerApproval: PeerApprovalState; current: boolean } {
  const recorded = reviewCurrency(facts).state === "current";
  const peerApproval = peerApprovalState({
    required: peerApprovalRequirement(facts.activeRisks).required,
    peerApproverId: facts.peerApproverId,
    peerApprovalRequestedAt: facts.peerApprovalRequestedAt,
    peerApprovedById: facts.peerApprovedById,
    peerApprovedAt: facts.peerApprovedAt,
    reviewedAt: facts.reviewedAt,
    reviewIsCurrent: recorded,
    approverEligible: facts.approverEligible,
  });
  return { recorded, peerApproval, current: recorded && (peerApproval === "not-required" || peerApproval === "approved") };
}
