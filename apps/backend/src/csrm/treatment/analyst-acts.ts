/*
 * The human Security Analyst's acts on a released risk (Phase 20 D-14 to D-16, D-19; record 1, "Analyst Acts"): close
 * and reopen with a reason, record a residual review, and record a control implementation's delivery. Each is decided by
 * decideRiskAct (404, 403 OWN_REQUEST, 409 ACTOR_IS_RISK_OWNER / ACTOR_IS_EXECUTIVE_APPROVER / ACTOR_IS_TREATMENT_OWNER,
 * 400, then the state's 409) before any lock and again under it, written through withReleasedRiskMutation with its
 * history row, and answered with the risk's review state. The route policy already requires the human analyst grant.
 */
import { recordRiskHistory, type RiskHistoryEntry } from "../../api/csrm-risk-history-event/services/risk-history";
import { utcToday } from "../insights/utc-date";
import { RATING_FIELDS, isException, resolveRatingWrite, overlayStageWrite, riskAppetite, scaleLabel, type RatingWriteRefusal } from "../risk-scale";
import type { HistoryValue, RiskHistoryFieldChange } from "../risk-history-changes";
import { withReleasedRiskMutation } from "./release-baseline";
import { writeReleasedRiskFields } from "./release-baseline-overlay";
import { decideRiskAct, riskPartsOf, type RiskAct } from "./risk-people";
import { canReadRisk, loadRiskPeople, viewerFromState, type LoadedRiskPeople, type RiskViewer } from "./risk-people-repository";
import { deriveTreatmentStatus, governingTreatmentDate, isTreatmentApplicable, isTreatmentTracked } from "./treatment-facts";
import { projectTreatmentTracking, TreatmentActError, type TreatmentTracking } from "./treatment-acts";
import { decisionReviewDate, decisionReviewState, type DecisionReviewState } from "./decision-review";

const RISK_UID = "api::csrm-risk.csrm-risk";
const CONTROL_UID = "api::csrm-control-implementation.csrm-control-implementation";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";

export const ANALYST_REASON_MAX_LENGTH = 500;
export const RATIONALE_MAX_LENGTH = 2000;

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function idOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function dateOnly(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

function instant(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== "string" || value === "") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

type Documents = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findFirst: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  count: (query: RecordValue) => Promise<number>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
};

export function analystDocuments(strapi: unknown, uid: string): Documents {
  return (strapi as { documents: (uid: string) => Documents }).documents(uid);
}

const REVIEW_POPULATE = Object.freeze({
  closedBy: { fields: ["documentId", "displayName"] },
  treatmentOwner: { fields: ["documentId", "displayName"] },
  treatmentCompletedBy: { fields: ["documentId", "displayName"] },
});

export async function loadReviewRisk(strapi: unknown, riskDocumentId: string): Promise<RecordValue | null> {
  return analystDocuments(strapi, RISK_UID).findOne({ documentId: riskDocumentId, populate: REVIEW_POPULATE });
}

/** The latest completing act's review date and whether the risk has decision rows (17.1 D-36). */
export async function completingActFacts(strapi: unknown, riskDocumentId: string): Promise<{ reviewDate: string | null; hasRows: boolean }> {
  const decisions = analystDocuments(strapi, DECISION_UID);
  const onRisk = { risk: { documentId: { $eq: riskDocumentId } } };
  const latest = await decisions.findFirst({ filters: { ...onRisk, reviewDate: { $notNull: true } }, sort: ["recordedAt:desc", "id:desc"], fields: ["reviewDate"] });
  const rows = await decisions.count({ filters: onRisk });
  return { reviewDate: latest ? dateOnly(latest.reviewDate) : null, hasRows: rows > 0 };
}

/** The most risks one batched completing-act read filters on: well under SQLite's bound-variable limit. */
const COMPLETING_ACT_BATCH = 200;

/**
 * completingActFacts for many risks in one read per COMPLETING_ACT_BATCH risks, keyed by risk documentId; a risk with
 * no decision rows is absent. The same rows, in the same order, as the one-risk read takes.
 */
export async function completingActFactsByRisk(strapi: unknown, riskDocumentIds: readonly string[]): Promise<Map<string, { reviewDate: string | null; hasRows: boolean }>> {
  const facts = new Map<string, { reviewDate: string | null; hasRows: boolean }>();
  for (let start = 0; start < riskDocumentIds.length; start += COMPLETING_ACT_BATCH) {
    const batch = riskDocumentIds.slice(start, start + COMPLETING_ACT_BATCH);
    const rows = await analystDocuments(strapi, DECISION_UID).findMany({
      filters: { risk: { documentId: { $in: batch } } },
      sort: ["recordedAt:desc", "id:desc"],
      fields: ["reviewDate"],
      populate: { risk: { fields: ["documentId"] } },
    });
    for (const row of rows) {
      const riskId = idOf(row.risk);
      if (!riskId) continue;
      const current = facts.get(riskId) ?? { reviewDate: null, hasRows: true };
      const reviewDate = dateOnly(row.reviewDate);
      // Rows come newest first: the first with a review date is the latest completing act's, as findFirst reads it.
      if (current.reviewDate === null && row.reviewDate !== null && row.reviewDate !== undefined) current.reviewDate = reviewDate;
      facts.set(riskId, current);
    }
  }
  return facts;
}

/** RiskReviewState: what an analyst act answers. */
export type RiskReviewState = Readonly<{
  riskId: string;
  closure: { closedOn: string; closedBy: { documentId: string; displayName: string | null } | null; reason: string | null } | null;
  residual: { likelihood: string | null; consequence: string | null; rating: string | null; overrideReason: string | null; rationale: string | null; controlEffectiveness: string | null };
  exception: { isExempted: boolean; exemptionReviewDate: string | null };
  decisionReview: { date: string | null; state: DecisionReviewState; outcome: string | null } | null;
  tracking: TreatmentTracking;
}>;

function personOf(value: unknown) {
  const documentId = idOf(value);
  return documentId ? { documentId, displayName: isRecord(value) && typeof value.displayName === "string" ? value.displayName : null } : null;
}

export async function projectRiskReviewState(strapi: unknown, loaded: LoadedRiskPeople, risk: RecordValue, today: string, reviewerMissing = false): Promise<RiskReviewState> {
  const closedOn = dateOnly(risk.closureDate);
  const completing = await completingActFacts(strapi, loaded.riskDocumentId);
  const reviewDate = decisionReviewDate({
    decisionReviewDate: dateOnly(risk.decisionReviewDate), completingActReviewDate: completing.reviewDate,
    isExempted: risk.isExempted === true, exemptionReviewDate: (risk.exemptionReviewDate as string | Date | null) ?? null, hasDecisionRows: completing.hasRows,
  });
  const state = decisionReviewState({
    released: loaded.released, withdrawn: loaded.withdrawn, closureDate: closedOn, treatmentAction: text(risk.treatmentAction), isExempted: risk.isExempted === true, reviewDate,
    outcome: text(risk.decisionReviewOutcome), reviewerMissing,
  }, today);
  return {
    riskId: loaded.riskDocumentId,
    closure: closedOn ? { closedOn, closedBy: personOf(risk.closedBy), reason: text(risk.closureReason) } : null,
    residual: {
      likelihood: text(risk.residualLikelihood), consequence: text(risk.highestResidualConsequence), rating: text(risk.residualRating),
      overrideReason: text(risk.residualRatingOverrideReason), rationale: text(risk.residualRatingRationale), controlEffectiveness: text(risk.controlEffectiveness),
    },
    exception: { isExempted: risk.isExempted === true, exemptionReviewDate: instant(risk.exemptionReviewDate) },
    decisionReview: state === "not-applicable" ? null : { date: reviewDate, state, outcome: text(risk.decisionReviewOutcome) },
    tracking: await projectTreatmentTracking(strapi, { loaded, risk, today }),
  };
}

/* ---- Bodies ---- */

export type AnalystActKind = "close" | "reopen" | "residual-review" | "control-delivery";

function hasOnly(value: RecordValue, allowed: readonly string[], required: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.every((key) => allowed.includes(key)) && required.every((key) => keys.includes(key));
}

export function trimmedWithin(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= max ? trimmed : null;
}

const CONTROL_FIELDS = ["controlStatus", "implementedDate", "effectivenessRating", "evidence", "reviewDate"] as const;
const CONTROL_STATUS = ["Existing", "Planned", "Implemented", "Retired"];
const EFFECTIVENESS = ["Effective", "Partially Effective", "Ineffective", "Not Assessed"];
const DELIVERY_MOVES: Readonly<Record<string, readonly string[]>> = Object.freeze({ Planned: ["Implemented", "Retired"], Existing: ["Retired"] });
const RESIDUAL_KEYS = ["residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingOverrideReason", "residualRatingRationale", "controlEffectiveness"] as const;

type Parsed =
  | { act: "close"; reason: string; base: { closureDate: null } }
  | { act: "reopen"; reason: string; base: { closureDate: string } }
  | { act: "residual-review"; fields: RecordValue; rationale: string; base: RecordValue }
  | { act: "control-delivery"; controlImplementationId: string; fields: RecordValue; base: RecordValue };

function parse(act: AnalystActKind, body: unknown, controlImplementationId?: string): Parsed | null {
  if (!isRecord(body) || !isRecord(body.base)) return null;
  const base = body.base;
  switch (act) {
    case "close": {
      if (!hasOnly(body, ["reason", "base"], ["reason", "base"]) || !hasOnly(base, ["closureDate"], ["closureDate"]) || base.closureDate !== null) return null;
      const reason = trimmedWithin(body.reason, ANALYST_REASON_MAX_LENGTH);
      return reason ? { act, reason, base: { closureDate: null } } : null;
    }
    case "reopen": {
      if (!hasOnly(body, ["reason", "base"], ["reason", "base"]) || !hasOnly(base, ["closureDate"], ["closureDate"])) return null;
      const reason = trimmedWithin(body.reason, ANALYST_REASON_MAX_LENGTH);
      const closureDate = dateOnly(base.closureDate);
      return reason && closureDate ? { act, reason, base: { closureDate } } : null;
    }
    case "residual-review": {
      if (!hasOnly(body, [...RESIDUAL_KEYS, "base"], ["residualLikelihood", "highestResidualConsequence", "residualRatingRationale", "base"])) return null;
      if (!hasOnly(base, ["residualLikelihood", "highestResidualConsequence", "residualRating"], ["residualLikelihood", "highestResidualConsequence", "residualRating"])) return null;
      const rationale = trimmedWithin(body.residualRatingRationale, RATIONALE_MAX_LENGTH);
      if (!rationale) return null;
      if (body.controlEffectiveness !== undefined && !EFFECTIVENESS.includes(body.controlEffectiveness as string)) return null;
      const fields: RecordValue = {};
      for (const key of RESIDUAL_KEYS) if (key in body && key !== "residualRatingRationale") fields[key] = body[key];
      return { act, fields, rationale, base };
    }
    case "control-delivery": {
      if (!controlImplementationId || !hasOnly(body, [...CONTROL_FIELDS, "base"], ["base"]) || !hasOnly(base, [...CONTROL_FIELDS], [...CONTROL_FIELDS])) return null;
      const fields: RecordValue = {};
      for (const key of CONTROL_FIELDS) if (key in body) fields[key] = body[key];
      if (Object.keys(fields).length === 0) return null;
      if (fields.controlStatus !== undefined && !CONTROL_STATUS.includes(fields.controlStatus as string)) return null;
      if (fields.effectivenessRating !== undefined && fields.effectivenessRating !== null && !EFFECTIVENESS.includes(fields.effectivenessRating as string)) return null;
      for (const key of ["implementedDate", "reviewDate"] as const) {
        if (fields[key] !== undefined && fields[key] !== null && dateOnly(fields[key]) !== fields[key]) return null;
      }
      if (fields.evidence !== undefined && fields.evidence !== null && trimmedWithin(fields.evidence, RATIONALE_MAX_LENGTH) === null) return null;
      return { act, controlImplementationId, fields, base };
    }
  }
}

const RISK_ACT: Readonly<Record<AnalystActKind, RiskAct>> = Object.freeze({
  close: "close-risk", reopen: "reopen-risk", "residual-review": "record-residual-review", "control-delivery": "record-control-delivery",
});

function decide(act: AnalystActKind, viewer: RiskViewer, loaded: LoadedRiskPeople | null, risk: RecordValue | null, bodyRefusal: string | null, factsMatch: boolean) {
  if (!loaded || !risk) return { ok: false as const, status: 404 as const };
  const facts = { released: loaded.released, treatmentAction: text(risk.treatmentAction), withdrawnAt: instant(risk.withdrawnAt), closureDate: dateOnly(risk.closureDate) };
  return decideRiskAct({
    act: RISK_ACT[act],
    canRead: canReadRisk(viewer, loaded),
    isServiceIdentity: viewer.isServiceIdentity,
    isHumanAnalyst: viewer.isHumanAnalyst,
    raisedRequest: viewer.documentId !== null && viewer.documentId === loaded.requestorDocumentId,
    parts: riskPartsOf(viewer.documentId, loaded.people),
    bodyRefusal,
    factsMatch,
    state: {
      released: loaded.released, withdrawn: loaded.withdrawn, applicable: isTreatmentApplicable(facts), tracked: isTreatmentTracked(facts), closed: facts.closureDate !== null,
      complete: false, completedByViewerWithinUndo: false, reviewable: false, viewerIsReviewer: false, reviewApplicable: false, reviewerMissing: false,
    },
  });
}

function baseMatches(parsed: Parsed | null, risk: RecordValue, control: RecordValue | null): boolean {
  if (!parsed) return true;
  if (parsed.act === "close") return dateOnly(risk.closureDate) === null;
  if (parsed.act === "reopen") return dateOnly(risk.closureDate) === parsed.base.closureDate;
  if (parsed.act === "residual-review") {
    return ["residualLikelihood", "highestResidualConsequence", "residualRating"].every((key) => (text(parsed.base[key]) ?? null) === (text(risk[key]) ?? null));
  }
  if (!control) return true;
  return CONTROL_FIELDS.every((key) => {
    const current = key === "implementedDate" || key === "reviewDate" ? dateOnly(control[key]) : text(control[key]);
    const base = key === "implementedDate" || key === "reviewDate" ? dateOnly(parsed.base[key]) : text(parsed.base[key]);
    return current === base;
  });
}

function refusalOf(decided: { ok: false; status: 400 | 403 | 404 | 409; reason?: string }): TreatmentActError {
  if (decided.status === 404) return new TreatmentActError(404, "Not Found");
  const reason = decided.reason === "BODY_INVALID" ? undefined : decided.reason;
  return new TreatmentActError(decided.status, decided.status === 400 ? "CSRM risk review is invalid." : decided.status === 403 ? "CSRM risk review is not permitted." : "CSRM risk review is not available.", reason);
}

function change(field: string, from: HistoryValue, to: HistoryValue): RiskHistoryFieldChange {
  return { field, from, to };
}

async function controlOnRisk(strapi: unknown, riskDocumentId: string, id: string | undefined): Promise<RecordValue | null> {
  if (!id || id.length > 255) return null;
  return analystDocuments(strapi, CONTROL_UID).findFirst({ filters: { documentId: { $eq: id }, risk: { documentId: { $eq: riskDocumentId } } }, populate: { control: { fields: ["documentId", "controlNumber", "name"] } } });
}

/** One analyst act, decided and written as the header says. */
export async function takeAnalystAct(input: Readonly<{ strapi: unknown; state: unknown; riskDocumentId: string; act: AnalystActKind; body: unknown; controlImplementationId?: string; now?: Date }>): Promise<RiskReviewState> {
  const now = input.now ?? new Date();
  const today = utcToday(now);
  const viewer = viewerFromState(input.state);
  const parsed = parse(input.act, input.body, input.controlImplementationId);
  const loaded = await loadRiskPeople(input.strapi, input.riskDocumentId);
  const risk = loaded ? await loadReviewRisk(input.strapi, input.riskDocumentId) : null;
  const control = input.act === "control-delivery" && risk ? await controlOnRisk(input.strapi, input.riskDocumentId, input.controlImplementationId) : null;
  const decided = decide(input.act, viewer, loaded, risk, parsed ? null : "BODY_INVALID", risk ? baseMatches(parsed, risk, control) : true);
  if (!decided.ok) throw refusalOf(decided);
  if (input.act === "control-delivery" && !control) throw new TreatmentActError(404, "Not Found");
  if (!parsed || !loaded || !viewer.documentId) throw new TreatmentActError(400, "CSRM risk review is invalid.");
  const actor = viewer.documentId;

  return withReleasedRiskMutation({
    strapi: input.strapi,
    riskDocumentId: input.riskDocumentId,
    actor: { documentId: actor },
    source: "post-release",
    now,
    mutate: async () => {
      const lockedPeople = await loadRiskPeople(input.strapi, input.riskDocumentId);
      const locked = lockedPeople ? await loadReviewRisk(input.strapi, input.riskDocumentId) : null;
      const lockedControl = input.act === "control-delivery" && locked ? await controlOnRisk(input.strapi, input.riskDocumentId, input.controlImplementationId) : null;
      const again = decide(input.act, viewer, lockedPeople, locked, null, locked ? baseMatches(parsed, locked, lockedControl) : true);
      if (!again.ok) throw refusalOf(again);
      const current = locked as RecordValue;
      const people = lockedPeople as LoadedRiskPeople;
      const history = (entry: Omit<RiskHistoryEntry, "riskDocumentId" | "assessmentDocumentId" | "actorDocumentId" | "sourceKind" | "occurredAt" | "changes"> & { fields: readonly RiskHistoryFieldChange[]; control?: { documentId: string; controlNumber: string; name: string } }) => {
        const { fields, control: controlFact, ...rest } = entry;
        return recordRiskHistory(input.strapi, {
          ...rest, riskDocumentId: input.riskDocumentId, assessmentDocumentId: people.assessmentDocumentId, actorDocumentId: actor, sourceKind: "post-release", occurredAt: now,
          changes: { fields, ...(controlFact ? { control: controlFact } : {}), actorPart: "security-analyst" },
        });
      };
      // BT-20 (D-06): every write of the released risk goes through the one allowlisted writer.
      const writeRisk = (data: RecordValue) => writeReleasedRiskFields(input.strapi, input.riskDocumentId, data);
      if (parsed.act === "close") {
        await writeRisk({ closureDate: today, closedBy: actor, closureReason: parsed.reason });
        await history({ kind: "risk-closed", reason: parsed.reason, fields: [change("closureDate", null, today), change("closureReason", null, parsed.reason)] });
      } else if (parsed.act === "reopen") {
        await writeRisk({ closureDate: null, closedBy: null, closureReason: null });
        await history({ kind: "risk-reopened", reason: parsed.reason, fields: [change("closureDate", dateOnly(current.closureDate), null), change("closureReason", text(current.closureReason), null)] });
        await rederive(input.strapi, people, input.riskDocumentId, today, history);
      } else if (parsed.act === "residual-review") {
        const resolution = resolveRatingWrite({ stage: "residual", current, incoming: parsed.fields });
        if (!resolution.ok) throw new TreatmentActError(400, "CSRM residual review is invalid.", ratingReason(resolution.reason));
        const fields: RecordValue = { ...parsed.fields, residualRatingRationale: parsed.rationale };
        overlayStageWrite(fields, "residual", resolution.write);
        const rating = scaleLabel("rating", text(fields[RATING_FIELDS.residual.rating]) ?? text(current.residualRating));
        // D-14 (22 verification gap 1; P22-E3): a time-limited exception ends when the new rating is not an exception
        // under the risk appetite in force (the review is after release, so no round's snapshot applies), never by a fixed
        // rating: the Admin may give High the executive approver's exception.
        if (current.isExempted === true && (rating === null || !isException(rating, riskAppetite()))) Object.assign(fields, { isExempted: false, exemptionReviewDate: null });
        const changes: RiskHistoryFieldChange[] = [];
        for (const [key, value] of Object.entries(fields)) {
          const before = key === "exemptionReviewDate" ? instant(current[key]) : (typeof current[key] === "boolean" ? current[key] as boolean : text(current[key]));
          const after = typeof value === "boolean" ? value : (text(value) ?? null);
          if (before !== after || key === "residualRating") changes.push(change(key, before, after));
        }
        if (!changes.some((entry) => entry.field === "residualRating")) changes.push(change("residualRating", text(current.residualRating), text(current.residualRating)));
        await writeRisk(fields);
        await history({ kind: "residual-reviewed", reason: parsed.rationale, fields: changes });
      } else {
        const implementation = lockedControl as RecordValue;
        const status = parsed.fields.controlStatus as string | undefined;
        if (status !== undefined && status !== implementation.controlStatus && !(DELIVERY_MOVES[String(implementation.controlStatus)] ?? []).includes(status)) {
          throw new TreatmentActError(409, "CSRM control delivery is not allowed.", "CONTROL_DELIVERY_NOT_ALLOWED");
        }
        const changes = CONTROL_FIELDS.filter((key) => key in parsed.fields).map((key) => {
          const before = key === "implementedDate" || key === "reviewDate" ? dateOnly(implementation[key]) : text(implementation[key]);
          return change(key, before, (parsed.fields[key] as string | null) ?? null);
        }).filter((entry) => entry.from !== entry.to);
        if (changes.length === 0) throw new TreatmentActError(400, "CSRM control delivery changes nothing.");
        await analystDocuments(input.strapi, CONTROL_UID).update({ documentId: String(implementation.documentId), data: parsed.fields });
        const controlRecord = isRecord(implementation.control) ? implementation.control : {};
        await history({
          kind: "control-implementation-updated", fields: changes,
          control: { documentId: String(implementation.documentId), controlNumber: String(controlRecord.controlNumber ?? ""), name: String(controlRecord.name ?? "") },
        });
      }
      const written = await loadReviewRisk(input.strapi, input.riskDocumentId);
      return projectRiskReviewState(input.strapi, people, written as RecordValue, today);
    },
  }).catch((error: unknown) => {
    if (error instanceof Error && error.name === "ReleasedRiskMutationError") throw new TreatmentActError(409, "CSRM Risk is not released.", "RISK_NOT_RELEASED");
    throw error;
  });
}

function ratingReason(reason: RatingWriteRefusal): string | undefined {
  return reason === "VALUE_TOO_LONG" ? undefined : reason;
}

type HistoryWriter = (entry: { kind: RiskHistoryEntry["kind"]; fields: readonly RiskHistoryFieldChange[] }) => Promise<string>;

/** D-08: re-derive the stored status after a reopening, with a status-derived row naming the governing date. */
async function rederive(strapi: unknown, loaded: LoadedRiskPeople, riskDocumentId: string, today: string, history: HistoryWriter): Promise<void> {
  const risk = await loadReviewRisk(strapi, riskDocumentId);
  if (!risk) return;
  const facts = {
    released: loaded.released, treatmentAction: text(risk.treatmentAction), withdrawnAt: instant(risk.withdrawnAt), closureDate: dateOnly(risk.closureDate),
    treatmentProgress: text(risk.treatmentProgress), treatmentStatus: text(risk.treatmentStatus), treatmentResolveDate: dateOnly(risk.treatmentResolveDate), targetDate: dateOnly(risk.targetDate),
  };
  const derived = deriveTreatmentStatus(facts, today);
  if (derived === facts.treatmentStatus) return;
  await writeReleasedRiskFields(strapi, riskDocumentId, { treatmentStatus: derived });
  const governing = governingTreatmentDate(facts);
  await history({ kind: "status-derived", fields: [change("treatmentStatus", facts.treatmentStatus, derived), change("governingDate", governing, governing)] });
}
