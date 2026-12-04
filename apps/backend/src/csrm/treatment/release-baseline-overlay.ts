/*
 * The released record kept as released (Phase 20 D-06; research §R9; record 1, "The Released Baseline").
 *
 * A released risk changes after release only through Phase 20's operations, and the first of them writes one
 * `release-baseline` history row holding every field D-05 lets change, and its control implementations' delivery
 * facts, as they stood at release (release-baseline.ts). The released reads (the participant and analyst released
 * views, Phase 18's read-only table and its export, Phase 19's released export and A4 report) take those fields from
 * the baseline when one exists and from the live risk otherwise, which is unchanged since release by construction.
 * The living reads (the register, the owner's lists and pages, alerts and reports) never call this module.
 *
 * Reading costs one query per assessment (`loadReleaseBaselines`), never one per risk, plus at most one people read
 * for a relation whose person changed after release. A malformed row is logged once and skipped: the live value is
 * then shown, which is right when nothing wrote after release (the 06.8 posture). Baseline rows exist only after
 * release, so the overlay is a no-op on an assessment under review.
 *
 * This module imports no workflow module, so the released read can use it without a cycle.
 */
import { normaliseHistoryValue, parseReleaseBaseline, RELEASE_BASELINE_CONTROL_FIELDS, type HistoryValue, type ReleaseBaselineV1 } from "../risk-history-changes";

const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";
const USER_UID = "api::idambox-user.idambox-user";

/**
 * Every Risk field D-05 lets change after release, and so every field the baseline records. The same list is every
 * post-release writer's allowlist (D-06): a writer that touches a field outside it fails its unit test. The inherent
 * rating and its reason, the statements, the risk owner and the executive approver are frozen at release and read live.
 */
export const RELEASE_TRACKED_RISK_FIELDS = Object.freeze([
  "treatmentProgress", "treatmentStatus", "treatmentPlan", "treatmentOwner", "treatmentResolveDate", "treatmentCompletedAt",
  "treatmentCompletedBy", "treatmentEvidence", "residualLikelihood", "highestResidualConsequence", "residualRating",
  "residualRatingOverrideReason", "residualRatingRationale", "controlEffectiveness", "closureDate", "closedBy", "closureReason",
  "isExempted", "exemptionReviewDate", "decisionReviewDate", "decisionReviewOutcome",
] as const);
export type ReleaseTrackedRiskField = typeof RELEASE_TRACKED_RISK_FIELDS[number];

/**
 * The one writer of a released risk's fields (D-06; BT-20): every post-release writer (the treatment acts, the analyst
 * acts, the decision review and the daily run's status) writes the risk through it, so a field outside
 * RELEASE_TRACKED_RISK_FIELDS fails at once instead of escaping the release baseline.
 */
export async function writeReleasedRiskFields(strapi: unknown, riskDocumentId: string, data: Readonly<Record<string, unknown>>): Promise<void> {
  for (const key of Object.keys(data)) {
    if (!(RELEASE_TRACKED_RISK_FIELDS as readonly string[]).includes(key)) throw new Error(`CSRM post-release write names an untracked field: ${key}`);
  }
  const risks = (strapi as { documents: (uid: string) => { update: (query: { documentId: string; data: Record<string, unknown> }) => Promise<unknown> } })
    .documents("api::csrm-risk.csrm-risk");
  await risks.update({ documentId: riskDocumentId, data: { ...data } });
}

/** A control implementation's delivery facts (D-16): the only control implementation fields a released risk changes. */
export const RELEASE_TRACKED_CONTROL_FIELDS = RELEASE_BASELINE_CONTROL_FIELDS;
export type ReleaseTrackedControlField = typeof RELEASE_TRACKED_CONTROL_FIELDS[number];

/** The tracked fields that are relations to an IdamBox User, stored in the baseline as `{ documentId, label }`. */
const PERSON_FIELDS: ReadonlySet<string> = new Set(["treatmentOwner", "treatmentCompletedBy", "closedBy"]);

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sameValue(left: HistoryValue, right: HistoryValue): boolean {
  if (isRecord(left) || isRecord(right)) return isRecord(left) && isRecord(right) && left.documentId === right.documentId;
  return left === right;
}

function documentIdOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

/** The person a baseline relation names, as a released read shows a related IdamBox User. */
export type ReleasedPersonLookup = (documentId: string) => RecordValue | undefined;

function releasedPerson(value: HistoryValue, people?: ReleasedPersonLookup): RecordValue | null {
  if (!isRecord(value)) return null;
  const found = people?.(value.documentId);
  // The person as stored now when the read could load them; else the name recorded at release.
  return found ? structuredClone(found) : { documentId: value.documentId, displayName: value.label };
}

function overlayFields(record: RecordValue, stored: Readonly<Record<string, HistoryValue>>, fields: readonly string[], people?: ReleasedPersonLookup): void {
  for (const field of fields) {
    // Only what the loaded record already carries: a field the read did not load stays absent.
    if (!(field in record) || !(field in stored)) continue;
    const released = stored[field];
    // An unchanged field keeps its exact live form (an empty string, a Date, a populated relation).
    if (sameValue(normaliseHistoryValue(field, record[field]), released)) continue;
    record[field] = PERSON_FIELDS.has(field) ? releasedPerson(released, people) : released;
  }
}

/**
 * `risk` with the baseline's values in place of the live ones, as a copy: each tracked field the record carries, and
 * each control implementation's delivery facts by documentId (an implementation the baseline does not hold is left as
 * it is). A relation that changed reads as the released person, through `people` when the read loaded them. No other
 * field is touched, and with no baseline the risk is returned unchanged.
 */
export function overlayReleaseBaseline(risk: RecordValue, baseline: ReleaseBaselineV1 | undefined, people?: ReleasedPersonLookup): RecordValue {
  if (!baseline) return risk;
  const overlaid = { ...risk };
  overlayFields(overlaid, baseline.baseline.risk, RELEASE_TRACKED_RISK_FIELDS, people);
  if (Array.isArray(overlaid.controlImplementations)) {
    overlaid.controlImplementations = overlayReleaseBaselineControls(overlaid.controlImplementations, baseline);
  }
  return overlaid;
}

/** Control implementations with the baseline's delivery facts, by documentId, as copies (D-16). */
export function overlayReleaseBaselineControls(implementations: readonly unknown[], baseline: ReleaseBaselineV1 | undefined): RecordValue[] {
  const byId = new Map((baseline?.baseline.controlImplementations ?? []).map((control) => [control.documentId, control]));
  return implementations.map((implementation) => {
    if (!isRecord(implementation)) return implementation as RecordValue;
    const stored = byId.get(String(implementation.documentId));
    if (!stored) return implementation;
    const overlaid = { ...implementation };
    overlayFields(overlaid, stored, RELEASE_TRACKED_CONTROL_FIELDS);
    return overlaid;
  });
}

type HistoryQuery = { findMany: (query: RecordValue) => Promise<RecordValue[]> };
type BaselineStrapi = {
  db: { query: (uid: string) => HistoryQuery };
  log?: { warn?: (message: string) => void };
};

const malformedLogged = new Set<string>();

function warnMalformed(strapi: BaselineStrapi, riskDocumentId: string): void {
  if (malformedLogged.has(riskDocumentId)) return;
  malformedLogged.add(riskDocumentId);
  strapi.log?.warn?.(`csrm.release-baseline.malformed risk=${riskDocumentId}`);
}

async function baselineRows(strapi: BaselineStrapi, where: RecordValue): Promise<Map<string, ReleaseBaselineV1>> {
  const rows = await strapi.db.query(HISTORY_UID).findMany({
    where: { kind: "release-baseline", ...where },
    select: ["changes"],
    populate: { risk: { select: ["documentId"] } },
  });
  const baselines = new Map<string, ReleaseBaselineV1>();
  for (const row of rows) {
    const riskDocumentId = documentIdOf(row.risk);
    if (!riskDocumentId) continue;
    const baseline = parseReleaseBaseline(row.changes);
    if (!baseline) {
      warnMalformed(strapi, riskDocumentId);
      continue;
    }
    // One baseline per risk by construction; the first read wins should a second ever exist.
    if (!baselines.has(riskDocumentId)) baselines.set(riskDocumentId, baseline);
  }
  return baselines;
}

/** Every baseline of the assessment's risks, by risk documentId, in one query (D-06). */
export function loadReleaseBaselines(strapi: unknown, assessmentDocumentId: string): Promise<Map<string, ReleaseBaselineV1>> {
  return baselineRows(strapi as BaselineStrapi, { assessment: { documentId: assessmentDocumentId } });
}

/** One risk's baseline, or undefined (the single-risk released reads). */
export async function loadReleaseBaselineOfRisk(strapi: unknown, riskDocumentId: string): Promise<ReleaseBaselineV1 | undefined> {
  return (await baselineRows(strapi as BaselineStrapi, { risk: { documentId: riskDocumentId } })).get(riskDocumentId);
}

/** The released people `risks`' baselines name in place of a changed live person, loaded once. */
async function releasedPeople(strapi: unknown, risks: readonly RecordValue[], baselines: ReadonlyMap<string, ReleaseBaselineV1>): Promise<ReleasedPersonLookup> {
  const wanted = new Set<string>();
  for (const risk of risks) {
    const baseline = baselines.get(String(risk.documentId));
    if (!baseline) continue;
    for (const field of PERSON_FIELDS) {
      if (!(field in risk)) continue;
      const released = baseline.baseline.risk[field];
      if (isRecord(released) && released.documentId !== documentIdOf(risk[field])) wanted.add(released.documentId);
    }
  }
  if (wanted.size === 0) return () => undefined;
  const users = await (strapi as { documents: (uid: string) => HistoryQuery }).documents(USER_UID).findMany({
    filters: { documentId: { $in: [...wanted] } },
    limit: wanted.size,
  });
  const byId = new Map(users.filter((user) => typeof user.documentId === "string").map((user) => [String(user.documentId), user]));
  return (documentId) => byId.get(documentId);
}

/**
 * The released assessment's loaded risks as released: one baseline query for the assessment, one people read when a
 * released person changed, then `overlayReleaseBaseline` on each. Risks with no baseline come back as they are.
 */
export async function overlayReleaseBaselines(strapi: unknown, assessmentDocumentId: string, risks: readonly RecordValue[]): Promise<RecordValue[]> {
  if (risks.length === 0) return [...risks];
  const baselines = await loadReleaseBaselines(strapi, assessmentDocumentId);
  if (baselines.size === 0) return [...risks];
  const people = await releasedPeople(strapi, risks, baselines);
  return risks.map((risk) => overlayReleaseBaseline(risk, baselines.get(String(risk.documentId)), people));
}
