import { createHash } from "node:crypto";

import { isActiveRisk } from "./active-risk";

/*
 * Phase 17.1 (D-37, D-08; research "Fingerprints and Voids", Pitfall 6): the one fingerprint module, in two scopes.
 *
 * - The decision scope is what a decider reads: the participant projection's risk fields (`projectParticipantRisk`:
 *   Phase 10 D-34's released fields plus the issue, cause, impact and both rating rationales), the owner, the
 *   executive approver and the analyst's recommendation, and each control implementation as the projection discloses
 *   it (`projectControlImplementationSummary`). A change a decider cannot see never voids their decision or hints that
 *   a hidden field exists. The decision-fingerprint unit test ties these lists to the projections' outputs, so a
 *   projection change fails it and forces a version 2.
 * - The review scope is every analyst-editable field of the assessment and of each active risk with its control
 *   implementations, for "changed since review".
 *
 * Each scope is a frozen list per version: stored fingerprints are compared across releases of the code, so a change
 * of scope is a new version and never voids a decision on its own (Reversibility: costly). The canonical form sorts
 * keys, writes absent and null both as null, reduces a relation (populated or not) to its documentId, writes dates as
 * `YYYY-MM-DD` and sorts control implementations by documentId; the hash is `sha256:` and lowercase hex. The module is
 * pure and imports nothing from Strapi.
 */

export const DECISION_FINGERPRINT_VERSION = 1;
export const REVIEW_FINGERPRINT_VERSION = 1;

export const DECISION_SCOPE_V1 = Object.freeze({
  risk: Object.freeze([
    "documentId", "executiveApprover", "highestInherentConsequence", "highestResidualConsequence", "informationAssetImpacted",
    "informationSystemImpacted", "inherentLikelihood", "inherentRating", "inherentRatingRationale", "issueStatement", "potentialImpact",
    "residualLikelihood", "residualRating", "residualRatingRationale", "riskCause", "riskNumber", "riskOwner", "riskStatement", "targetDate",
    "treatmentAction", "treatmentOwner", "treatmentPlan", "treatmentResolveDate", "treatmentStatus",
  ] as const),
  controlImplementation: Object.freeze([
    "control", "controlOwner", "controlStatus", "controlSummary", "documentId", "effectivenessRating", "evidence", "implementationDueDate",
    "implementedDate", "reviewDate",
  ] as const),
});

export const REVIEW_SCOPE_V1 = Object.freeze({
  assessment: Object.freeze([
    "nextReviewDate", "overallControlEffectiveness", "overallRating", "overallRiskRationale", "recommendationsSummary", "summary",
  ] as const),
  // The analyst's risk write fields, less the exemption facts only release writes from Phase 17.1 (D-44), plus the
  // executive approver the analyst names (D-15).
  risk: Object.freeze([
    "closureDate", "comments", "controlEffectiveness", "dataClassification", "escalationDetails", "executiveApprover",
    "highestInherentConsequence", "highestResidualConsequence", "identifiedDate", "informationAssetImpacted", "informationSystemImpacted",
    "inherentLikelihood", "inherentRating", "inherentRatingRationale", "issueStatement", "potentialImpact", "residualLikelihood",
    "residualRating", "residualRatingRationale", "riskCategory", "riskCause", "riskCommunicationDate", "riskOwner", "riskStatement",
    "riskSubCategory", "riskType", "riskVelocity", "targetDate", "treatmentAction", "treatmentOwner", "treatmentPlan", "treatmentResolveDate",
    "treatmentStatus",
  ] as const),
  controlImplementation: Object.freeze([
    "control", "controlOwner", "controlStatus", "documentId", "effectivenessRating", "evidence", "implementationDueDate", "implementedDate",
    "reviewDate",
  ] as const),
});

/* The relation fields of either scope: each reads as its documentId, populated or not. */
const RELATION_FIELDS: ReadonlySet<string> = new Set([
  "riskOwner", "executiveApprover", "treatmentOwner", "informationSystemImpacted", "informationAssetImpacted", "riskType", "control",
  "controlOwner",
]);

/* The `date` columns of either scope, written as `YYYY-MM-DD`. */
const DATE_FIELDS: ReadonlySet<string> = new Set([
  "targetDate", "treatmentResolveDate", "implementationDueDate", "implementedDate", "reviewDate", "nextReviewDate", "identifiedDate",
  "closureDate", "riskCommunicationDate",
]);

const CALENDAR_DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})(?:$|T)/;

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function relationId(value: unknown): string | null {
  if (typeof value === "string") return value.length > 0 ? value : null;
  if (isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0) return value.documentId;
  return null;
}

function calendarDate(value: unknown): unknown {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  if (typeof value === "string") {
    const match = CALENDAR_DATE_PREFIX.exec(value);
    return match ? match[1] : value;
  }
  return value ?? null;
}

function fieldValue(record: RecordValue, field: string): unknown {
  // The control's summary is the projection's display of the `control` relation itself (D-34), so it reads as that
  // relation's documentId: an Administration rename of the control changes no risk and voids no decision.
  if (field === "controlSummary") return relationId(record.control);
  const value = record[field];
  if (RELATION_FIELDS.has(field)) return relationId(value);
  if (DATE_FIELDS.has(field)) return calendarDate(value);
  return value ?? null;
}

function pick(record: RecordValue, fields: readonly string[]): RecordValue {
  const out: RecordValue = {};
  for (const field of fields) out[field] = fieldValue(record, field);
  return out;
}

/* Code-unit order, never the host locale's, so every instance sorts alike. */
function byDocumentId(left: RecordValue, right: RecordValue): number {
  const a = String(left.documentId ?? "");
  const b = String(right.documentId ?? "");
  return a < b ? -1 : a > b ? 1 : 0;
}

function implementationsOf(risk: RecordValue, fields: readonly string[]): RecordValue[] {
  const list = Array.isArray(risk.controlImplementations) ? risk.controlImplementations : [];
  return list.filter(isRecord).map((implementation) => pick(implementation, fields)).sort(byDocumentId);
}

function canonical(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (Array.isArray(value)) return value.map(canonical);
  if (isRecord(value)) {
    const out: RecordValue = {};
    for (const key of Object.keys(value).sort()) out[key] = canonical(value[key]);
    return out;
  }
  return value;
}

/** The canonical serialisation: keys sorted at every depth, absent and null both `null`, array order kept. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonical(value));
}

function hashOf(value: unknown): string {
  return `sha256:${createHash("sha256").update(canonicalJson(value), "utf8").digest("hex")}`;
}

function requireVersion(version: number, current: number): void {
  if (version !== current) throw new RangeError(`Fingerprint version ${String(version)} is not supported.`);
}

/**
 * The decided content a decision fingerprint covers (decision scope v1), as the canonical object: each row stores it,
 * so Phase 17.2's before-and-after view diffs it against the risk's current snapshot.
 */
export function decisionSnapshot(risk: RecordValue, version: number = DECISION_FINGERPRINT_VERSION): RecordValue {
  requireVersion(version, DECISION_FINGERPRINT_VERSION);
  return canonical({
    ...pick(risk, DECISION_SCOPE_V1.risk),
    controlImplementations: implementationsOf(risk, DECISION_SCOPE_V1.controlImplementation),
  }) as RecordValue;
}

/** The risk's decision fingerprint under `version` (only version 1 exists). */
export function decisionFingerprint(risk: RecordValue, version: number = DECISION_FINGERPRINT_VERSION): string {
  return hashOf(decisionSnapshot(risk, version));
}

export type RiskReviewFingerprint = { riskId: string; riskNumber: string; fingerprint: string };
export type ReviewFingerprints = { assessment: string; risks: RiskReviewFingerprint[] };

/**
 * The review-scope fingerprints a `reviewed` log entry stores (D-08): the assessment's own fields, and each active risk
 * with its control implementations, in the risks' order. Withdrawn risks are left out.
 */
export function reviewFingerprints(input: { assessment: RecordValue; risks: readonly RecordValue[] }): ReviewFingerprints {
  const risks = input.risks.filter((risk) => isActiveRisk(risk)).map((risk) => {
    if (typeof risk.documentId !== "string" || typeof risk.riskNumber !== "string") throw new RangeError("The risk identity is invalid.");
    const fingerprint = hashOf({
      ...pick(risk, REVIEW_SCOPE_V1.risk),
      controlImplementations: implementationsOf(risk, REVIEW_SCOPE_V1.controlImplementation),
    });
    return { riskId: risk.documentId, riskNumber: risk.riskNumber, fingerprint };
  });
  return { assessment: hashOf(pick(input.assessment, REVIEW_SCOPE_V1.assessment)), risks };
}
