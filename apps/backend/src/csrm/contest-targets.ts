/*
 * Phase 17.2 (D-04; G-15; research §1; docs/contract-gaps/phase-17.2-contest-points.md "Targets and Snapshots"): the
 * one vocabulary of what a contest point may target. It is derived from the participant projection allowlist (Phase 17
 * D-25 as 17.1 D-47 widens it), so a field the raiser cannot read can never be targeted: the contest-targets unit test
 * asserts that the covered keys, the named exclusions and the identifiers equal the participant projections and
 * DECISION_SCOPE_V2 (Phase 18's ruling 7, which added the override reasons to 17.1's V1) exactly, so a projection change fails it and forces a deliberate vocabulary change. Labels
 * are the web's served labels. The module is pure and imports nothing from Strapi.
 */

export const CONTEST_TARGET_KINDS = Object.freeze(["assessment-field", "risk", "risk-field", "control-implementation"] as const);
export type ContestTargetKind = (typeof CONTEST_TARGET_KINDS)[number];

export type ContestTargetField = Readonly<{ key: string; label: string; covers: readonly string[] }>;

function targetField(key: string, label: string, covers: readonly string[] = [key]): ContestTargetField {
  return Object.freeze({ key, label, covers: Object.freeze([...covers]) });
}

/** The assessment's own content a participant reads (`targetKind` `assessment-field`), with the served labels. */
export const ASSESSMENT_TARGET_FIELDS: readonly ContestTargetField[] = Object.freeze([
  targetField("summary", "Summary"),
  // One target with its rationale.
  targetField("overallRating", "Overall rating", ["overallRating", "overallRiskRationale"]),
  targetField("overallControlEffectiveness", "Overall control effectiveness"),
  targetField("recommendationsSummary", "Recommendations"),
  targetField("nextReviewDate", "Next review date"),
]);

/** One risk's fields a participant reads (`targetKind` `risk-field`, with the risk), with the served labels. */
export const RISK_TARGET_FIELDS: readonly ContestTargetField[] = Object.freeze([
  targetField("issueStatement", "Issue statement"),
  targetField("riskStatement", "Risk statement"),
  targetField("riskCause", "Risk cause"),
  targetField("potentialImpact", "Potential impact"),
  targetField("informationSystemImpacted", "Information system"),
  targetField("informationAssetImpacted", "Information asset"),
  // Phase 18 (18-PLAN-CHECK ruling 7; F-B12): each rating target also covers its stage's override reason (field set 2).
  targetField("inherentRating", "Inherent rating", ["inherentLikelihood", "highestInherentConsequence", "inherentRating", "inherentRatingRationale", "inherentRatingOverrideReason"]),
  // "Residual rating" is the served label (Orchestrator Confirmation).
  targetField("residualRating", "Residual rating", ["residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingRationale", "residualRatingOverrideReason"]),
  targetField("riskOwner", "Risk owner"),
  // Offered only when the risk has one (cutContestSnapshot refuses it otherwise).
  targetField("executiveApprover", "Executive approver"),
  // The Security Analyst's recommendation.
  targetField("treatmentAction", "Treatment action"),
  targetField("treatmentPlan", "Treatment plan"),
  targetField("treatmentOwner", "Treatment owner"),
  targetField("treatmentResolveDate", "Treatment resolve date"),
  targetField("targetDate", "Target date"),
]);

/**
 * What a `control-implementation` target covers: the eight fields the participant projection discloses of it
 * (`projectControlImplementationSummary`), the control named by number and name.
 */
export const CONTROL_IMPLEMENTATION_TARGET_COVERS = Object.freeze([
  "control", "controlOwner", "controlStatus", "effectivenessRating", "evidence", "implementationDueDate", "implementedDate", "reviewDate",
] as const);

/**
 * The keys of each participant read that identify or display the record rather than hold contestable content:
 * documentIds, the risk number, and the control's projected summary (its number and name, which the snapshot stores as
 * `controlNumber` and `controlName`).
 */
export const CONTEST_TARGET_IDENTIFIERS = Object.freeze({
  assessment: Object.freeze(["documentId"] as const),
  risk: Object.freeze(["documentId", "riskNumber"] as const),
  controlImplementation: Object.freeze(["documentId", "controlSummary"] as const),
});

export type ContestTargetExclusion = Readonly<{ scope: "assessment" | "risk" | "control-implementation"; key: string; why: string }>;

const ASSESSMENT_RECORD_FACT = "an assessment record fact no analyst edit writes (outside REVIEW_SCOPE_V1.assessment)";
const READ_FACT = "a fact of the participant read (the viewer, the rounds or the review disclosure), not assessment content";
const CONTEST_READ_FACT = "a contest fact of the participant read (17.2-07: the vocabulary, the counts, the latest closed round, the viewer's acts), not assessment content";

function exclusion(scope: ContestTargetExclusion["scope"], key: string, why: string): ContestTargetExclusion {
  return Object.freeze({ scope, key, why });
}

/**
 * What a participant reads but may never contest (named exclusions). Everything outside the participant allowlist
 * (`comments`, `escalationDetails`, `riskCategory` and the rest) is never listed: a participant never reads it.
 */
export const CONTEST_TARGET_EXCLUSIONS: readonly ContestTargetExclusion[] = Object.freeze([
  exclusion("risk", "treatmentStatus", "written only at release (17.1 D-43)"),
  ...["assessmentNumber", "assessmentStatus", "assessmentDate", "generatedDate", "approvalDate", "reviewedBy", "approvedBy", "releasedAt",
    "releasedByName", "aiAssisted", "stage", "parts", "assessmentRequest", "request", "requestorName", "assignedAnalystName"]
    .map((key) => exclusion("assessment", key, ASSESSMENT_RECORD_FACT)),
  ...["actor", "ownRiskIds", "responseRound", "acceptanceRound", "review", "viewerPendingActCount"]
    .map((key) => exclusion("assessment", key, READ_FACT)),
  ...["contestTargetVocabulary", "contestPoints", "latestRoundOutcome", "viewerContestActs"]
    .map((key) => exclusion("assessment", key, CONTEST_READ_FACT)),
]);

export type ContestTarget =
  | Readonly<{ kind: "assessment-field"; field: string }>
  | Readonly<{ kind: "risk"; riskId: string }>
  | Readonly<{ kind: "risk-field"; riskId: string; field: string }>
  | Readonly<{ kind: "control-implementation"; riskId: string; controlImplementationId: string }>;

/** Each refusal is a 400 at the service (17.2-04). */
export type ContestTargetRefusal = "unknown-kind" | "unknown-field" | "missing-risk" | "missing-control-implementation" | "unexpected-field";

export type ParsedContestTarget = { ok: true; target: ContestTarget } | { ok: false; reason: ContestTargetRefusal };

/* A documentId bound: Strapi's are 24 characters; anything past this is not an id. */
const TARGET_ID_MAX_LENGTH = 255;

/** The keys each kind takes in the request's `target`. */
const KIND_KEYS: Readonly<Record<ContestTargetKind, readonly string[]>> = Object.freeze({
  "assessment-field": Object.freeze(["kind", "field"]),
  risk: Object.freeze(["kind", "riskId"]),
  "risk-field": Object.freeze(["kind", "field", "riskId"]),
  "control-implementation": Object.freeze(["kind", "riskId", "controlImplementationId"]),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isKind(value: unknown): value is ContestTargetKind {
  return typeof value === "string" && (CONTEST_TARGET_KINDS as readonly string[]).includes(value);
}

function isTargetId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= TARGET_ID_MAX_LENGTH;
}

function fieldOf(fields: readonly ContestTargetField[], key: string): ContestTargetField | undefined {
  return fields.find((field) => field.key === key);
}

/**
 * The request's `target` read closed: the kind first, then any key the kind does not take (`field` on a `risk` or
 * `control-implementation` target included; an absent or null key counts as absent), then the field, the risk and the
 * control implementation.
 */
export function parseContestTarget(input: unknown): ParsedContestTarget {
  if (!isRecord(input) || !isKind(input.kind)) return { ok: false, reason: "unknown-kind" };
  const kind = input.kind;
  const allowed = KIND_KEYS[kind];
  for (const [key, value] of Object.entries(input)) {
    if (!allowed.includes(key) && value !== undefined && value !== null) return { ok: false, reason: "unexpected-field" };
  }
  if (kind === "assessment-field") {
    if (typeof input.field !== "string" || !fieldOf(ASSESSMENT_TARGET_FIELDS, input.field)) return { ok: false, reason: "unknown-field" };
    return { ok: true, target: { kind, field: input.field } };
  }
  if (kind === "risk-field" && (typeof input.field !== "string" || !fieldOf(RISK_TARGET_FIELDS, input.field))) {
    return { ok: false, reason: "unknown-field" };
  }
  if (!isTargetId(input.riskId)) return { ok: false, reason: "missing-risk" };
  const riskId = input.riskId;
  if (kind === "risk") return { ok: true, target: { kind, riskId } };
  if (kind === "risk-field") return { ok: true, target: { kind, field: input.field as string, riskId } };
  if (!isTargetId(input.controlImplementationId)) return { ok: false, reason: "missing-control-implementation" };
  return { ok: true, target: { kind, riskId, controlImplementationId: input.controlImplementationId } };
}

/** The per-target count key the projections and markers use. */
export function contestTargetKey(target: ContestTarget): string {
  switch (target.kind) {
    case "assessment-field":
      return `assessment:${target.field}`;
    case "risk":
      return `risk:${target.riskId}`;
    case "risk-field":
      return `risk:${target.riskId}:${target.field}`;
    case "control-implementation":
      return `control:${target.controlImplementationId}`;
  }
}

/** The served label of an assessment or risk target field, or undefined for a key outside the vocabulary. */
export function contestTargetFieldLabel(kind: "assessment-field" | "risk-field", key: string): string | undefined {
  return fieldOf(kind === "assessment-field" ? ASSESSMENT_TARGET_FIELDS : RISK_TARGET_FIELDS, key)?.label;
}

function requireName(value: string | undefined, what: string): string {
  if (typeof value !== "string" || value.length === 0) throw new RangeError(`The contest target's ${what} is required.`);
  return value;
}

function requireLabel(kind: "assessment-field" | "risk-field", key: string): string {
  const label = contestTargetFieldLabel(kind, key);
  if (label === undefined) throw new RangeError(`The contest target field ${key} is not in the vocabulary.`);
  return label;
}

/**
 * The target named as the reader saw it (17.2-UI-SPEC "Targets are named as the reader saw them"):
 * `Assessment details · {label}`, `{riskNumber}`, `{riskNumber} · {label}` or `{riskNumber} · {controlName}`.
 */
export function contestTargetLabel(target: ContestTarget, names: Readonly<{ riskNumber?: string; controlName?: string }>): string {
  switch (target.kind) {
    case "assessment-field":
      return `Assessment details · ${requireLabel("assessment-field", target.field)}`;
    case "risk":
      return requireName(names.riskNumber, "risk number");
    case "risk-field":
      return `${requireName(names.riskNumber, "risk number")} · ${requireLabel("risk-field", target.field)}`;
    case "control-implementation":
      return `${requireName(names.riskNumber, "risk number")} · ${requireName(names.controlName, "control name")}`;
  }
}

/** The covered keys of a field target, in the vocabulary's order. */
export function contestTargetCovers(kind: "assessment-field" | "risk-field", key: string): readonly string[] {
  return fieldOf(kind === "assessment-field" ? ASSESSMENT_TARGET_FIELDS : RISK_TARGET_FIELDS, key)?.covers ?? [];
}

/** Every key the vocabulary covers in a scope, in order, each once: the current participant field set. */
export function coveredKeys(scope: "assessment" | "risk" | "control-implementation"): readonly string[] {
  if (scope === "control-implementation") return CONTROL_IMPLEMENTATION_TARGET_COVERS;
  const fields = scope === "assessment" ? ASSESSMENT_TARGET_FIELDS : RISK_TARGET_FIELDS;
  return [...new Set(fields.flatMap((field) => [...field.covers]))];
}
