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

/*
 * Phase 18 (18-PLAN-CHECK ruling 7; F-W9; the Phase 18 amendments to phase-17.1-acceptance-rounds-and-decisions.md and
 * phase-17.1-review-and-peer-approval.md): version 2 of each scope adds both rating override reasons, which the
 * participant projection now discloses. Version 1 stays computable, so a stored version-1 decision or review compares
 * under its own version and the version change voids nothing on its own (17.1 D-37).
 */
export const DECISION_FINGERPRINT_VERSION = 2;
export const REVIEW_FINGERPRINT_VERSION = 2;

const OVERRIDE_REASON_FIELDS = Object.freeze(["inherentRatingOverrideReason", "residualRatingOverrideReason"] as const);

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

/** Decision scope v2: v1's risk list with both override reasons (sorted), and v1's control-implementation list. */
export const DECISION_SCOPE_V2 = Object.freeze({
  risk: Object.freeze([...DECISION_SCOPE_V1.risk, ...OVERRIDE_REASON_FIELDS].sort()),
  controlImplementation: DECISION_SCOPE_V1.controlImplementation,
});

/** Review scope v2: v1 with both override reasons in its risk list (sorted). */
export const REVIEW_SCOPE_V2 = Object.freeze({
  assessment: REVIEW_SCOPE_V1.assessment,
  risk: Object.freeze([...REVIEW_SCOPE_V1.risk, ...OVERRIDE_REASON_FIELDS].sort()),
  controlImplementation: REVIEW_SCOPE_V1.controlImplementation,
});

type Scope = Readonly<{ risk: readonly string[]; controlImplementation: readonly string[] }>;
type ReviewScope = Scope & Readonly<{ assessment: readonly string[] }>;

const DECISION_SCOPES: Readonly<Record<number, Scope>> = Object.freeze({ 1: DECISION_SCOPE_V1, 2: DECISION_SCOPE_V2 });
const REVIEW_SCOPES: Readonly<Record<number, ReviewScope>> = Object.freeze({ 1: REVIEW_SCOPE_V1, 2: REVIEW_SCOPE_V2 });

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

function requireScope<T>(scopes: Readonly<Record<number, T>>, version: number): T {
  const scope = Object.prototype.hasOwnProperty.call(scopes, version) ? scopes[version] : undefined;
  if (scope === undefined) throw new RangeError(`Fingerprint version ${String(version)} is not supported.`);
  return scope;
}

/**
 * The decided content a decision fingerprint covers (decision scope v1), as the canonical object: each row stores it,
 * so Phase 17.2's before-and-after view diffs it against the risk's current snapshot.
 */
export function decisionSnapshot(risk: RecordValue, version: number = DECISION_FINGERPRINT_VERSION): RecordValue {
  const scope = requireScope(DECISION_SCOPES, version);
  return canonical({
    ...pick(risk, scope.risk),
    controlImplementations: implementationsOf(risk, scope.controlImplementation),
  }) as RecordValue;
}

/** The risk's decision fingerprint under `version` (1 or 2; any other throws RangeError). */
export function decisionFingerprint(risk: RecordValue, version: number = DECISION_FINGERPRINT_VERSION): string {
  return hashOf(decisionSnapshot(risk, version));
}

/**
 * The risk's current decision fingerprint under each act's own version, "" for a version this code cannot compute (so
 * it never matches). The one closure the acceptance rules compare a standing act with (code review BW-07).
 */
export function currentDecisionFingerprintOf(risk: RecordValue): (version: number) => string {
  return (version: number) => {
    try {
      return decisionFingerprint(risk, version);
    } catch (error) {
      if (error instanceof RangeError) return "";
      throw error;
    }
  };
}

export type RiskReviewFingerprint = { riskId: string; riskNumber: string; fingerprint: string };
export type ReviewFingerprints = { assessment: string; risks: RiskReviewFingerprint[] };

/**
 * The review-scope fingerprints a `reviewed` log entry stores (D-08): the assessment's own fields, and each active risk
 * with its control implementations, in the risks' order. Withdrawn risks are left out.
 */
export function reviewFingerprints(
  input: { assessment: RecordValue; risks: readonly RecordValue[] },
  version: number = REVIEW_FINGERPRINT_VERSION,
): ReviewFingerprints {
  const scope = requireScope(REVIEW_SCOPES, version);
  const risks = input.risks.filter((risk) => isActiveRisk(risk)).map((risk) => {
    if (typeof risk.documentId !== "string" || typeof risk.riskNumber !== "string") throw new RangeError("The risk identity is invalid.");
    const fingerprint = hashOf({
      ...pick(risk, scope.risk),
      controlImplementations: implementationsOf(risk, scope.controlImplementation),
    });
    return { riskId: risk.documentId, riskNumber: risk.riskNumber, fingerprint };
  });
  return { assessment: hashOf(pick(input.assessment, scope.assessment)), risks };
}

/**
 * Phase 18 (F-W9; ruling 11): the current review fingerprints to compare with a stored `reviewed` entry, whose sections
 * carry no version. Per section, the version-1 fingerprint when it equals the stored one, else the current version's:
 * a review taken before Phase 18 reads unchanged for an untouched risk, and after a version-2 review a reason-only edit
 * reads changed. With no stored entry it is the current version's.
 */
export function reviewFingerprintsMatching(
  stored: ReviewFingerprints | null,
  input: { assessment: RecordValue; risks: readonly RecordValue[] },
): ReviewFingerprints {
  const current = reviewFingerprints(input);
  if (stored === null) return current;
  const v1 = reviewFingerprints(input, 1);
  const storedById = new Map(stored.risks.map((risk) => [risk.riskId, risk.fingerprint]));
  const v1ById = new Map(v1.risks.map((risk) => [risk.riskId, risk.fingerprint]));
  return {
    assessment: v1.assessment === stored.assessment ? v1.assessment : current.assessment,
    risks: current.risks.map((risk) => {
      const old = v1ById.get(risk.riskId);
      return old !== undefined && old === storedById.get(risk.riskId) ? { ...risk, fingerprint: old } : risk;
    }),
  };
}
