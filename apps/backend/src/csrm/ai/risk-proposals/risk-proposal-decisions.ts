/*
 * Human decisions on risk AI proposals (Phase 16 D-23, D-25, D-33, D-36 to D-40, G-14; the approved Phase 16 amendment
 * to docs/contract-gaps/phase-12-ai-run-record-and-provenance.md, "Decisions and item states").
 *
 * Phase 12's one decision operation (`decideAiProposals`) routes its run-scoped targets `{ kind: "proposal", runId,
 * item }` here, inside the assessment's one mutation (`withMutableAssessmentMutation`): every function in this module
 * runs in the caller's locked transaction and never serialises again (16-RESEARCH Pitfall 1), so a Risk is created or
 * changed only through `createRiskWithinMutation` and `updateRiskWithinMutation`.
 *
 * An item's state is never stored: it is Phase 15's fold of the run's append-only decision events, the ones this batch
 * already decided included. A repeated decision is a no-op; a decision on an item that is no longer open (decided,
 * superseded or lapsed) is refused with AI_PROPOSAL_ALREADY_DECIDED. Each run takes one append of its new events. Any
 * refusal throws, and the caller's transaction rolls the whole batch back.
 *
 * - Add a suggestion ("Add to assessment", accept): creates the Risk with its `created` history row (source: the run
 *   and the item) and AI provenance naming the run on each field, its suggested controls as Phase 12 suggestions. It has
 *   no Undo: a wrong addition is withdrawn (D-33).
 * - Confirm a change (accept): only while the Risk still holds the unit's base (AI_PROPOSAL_STALE), through the Risk
 *   update path with an `updated` row from the run; each confirmed field's fact names the run (D-25, D-37).
 * - Reject: records the decision with its optional reason and changes nothing.
 * - Restore (Undo): a rejection returns to open; a confirmed change returns to its base values and earlier field facts
 *   only while the Risk still holds what it confirmed (AI_PROPOSAL_UNDO_UNAVAILABLE otherwise).
 * - After every decision, an AI-proposed Accept confirmed in the batch, or a confirmed residual rating under an Accept a
 *   person confirmed from an AI proposal, must pass the one Accept rule (D-38, G-14).
 *
 * Content decisions (an add, a confirm, the restore of a confirmed change) report `contentChanged`, so the caller takes
 * the accepted-edit transition once; rejections and restores of rejections take none (D-23).
 */
import { foldItemStates, nextState, type DecisionAction, type ProposalItemState } from "../proposal-items";
import { isActiveRisk } from "../../active-risk";
import { parseRunDecisionsFor, parseRunProposalFor } from "../../../api/csrm-ai-run/services/ai-run-record";
import { emptyRiskAiProvenance, markFieldsConfirmedFromRun, parseRiskAiProvenance, type AiFieldFact, type RiskAiProvenanceV1 } from "../../../api/csrm-assessment/services/ai-provenance";
import { riskHasPlannedControl } from "../../../api/csrm-assessment/services/ai-proposal-decisions";
import { AssessmentWorkflowError, appendAiRunDecisionsWithinMutation, initialRiskAiProvenance } from "../../../api/csrm-assessment/services/assessment-workflow";
import { assertAssessmentRiskRoom, createRiskWithinMutation, RiskWorkflowError, updateRiskWithinMutation, type RiskWorkflowStrapi } from "../../../api/csrm-risk/services/risk-workflow";
import { aiAcceptCheck, isUnitStale, normaliseRiskValues, residualRatingAfter, unitApplyValues, withRatingsInForce, type AiAcceptRefusal, type ChangeUnit } from "./field-units";
import { isResidualUnitStale } from "../residual-reassessment/residual-reassessment";
import type { RiskChangeUnitItem, RiskDecisionEvent, RiskProposalItem, RiskProposalOperation, RiskSuggestionItem } from "./risk-proposal-envelope";

type Row = Record<string, unknown>;

/** A rejection's optional reason, after trimming: 1 to 500 characters (the amendment's bound). */
export const RISK_PROPOSAL_REASON_MAX_LENGTH = 500;

export type RiskProposalDecisionAction = "accept" | "reject" | "restore";
/** One parsed run-scoped decision, in the order the batch sent it. */
export type RiskProposalDecision = { runId: string; item: string; action: RiskProposalDecisionAction; reason?: string };
/** Phase 17.1 (D-07): `firstEditRiskId` is the first Risk a content decision added or changed, which names the edit. */
export type RiskProposalDecisionOutcome = { applied: number; unchanged: number; contentChanged: boolean; firstEditRiskId: string | null };

/** A named run as the decisions read it: its items by key and its events, the ones this batch adds appended in order. */
export type RiskProposalDecisionRun = {
  runId: string;
  operation: RiskProposalOperation;
  items: ReadonlyMap<string, RiskProposalItem>;
  events: RiskDecisionEvent[];
  additions: RiskDecisionEvent[];
};

const RUN_UID = "api::csrm-ai-run.csrm-ai-run";
const RISK_UID = "api::csrm-risk.csrm-risk";
const RISK_TYPE_UID = "api::csrm-risk-type.csrm-risk-type";
/* Phase 16's two operations and Phase 17's residual reassessment, whose units decide as a rewrite's do (D-50). */
const OPERATIONS: readonly RiskProposalOperation[] = ["risk-suggestions", "risk-rewrite", "residual-reassessment"];
const RUN_NOT_FOUND = "CSRM AI proposal run was not found.";
const INVALID = "Proposal decision data is invalid.";

const record = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);
const relationId = (value: unknown): string | null => typeof value === "string" ? value : record(value) && typeof value.documentId === "string" ? value.documentId : null;

const EVENT_ACTION: Readonly<Record<RiskProposalDecisionAction, DecisionAction>> = { accept: "accepted", reject: "rejected", restore: "restored" };

type DecisionRefusal = "AI_PROPOSAL_ALREADY_DECIDED" | "AI_PROPOSAL_STALE" | "AI_PROPOSAL_UNDO_UNAVAILABLE" | "AI_RUN_RECORD_UNAVAILABLE" | "AI_ACCEPT_NOT_PERMITTED" | "AI_ACCEPT_WITH_PLANNED_CONTROL";
const ACCEPT_REFUSALS: Readonly<Record<AiAcceptRefusal, { reason: DecisionRefusal; message: string }>> = {
  "accept-not-permitted": { reason: "AI_ACCEPT_NOT_PERMITTED", message: "A proposed Accept can be confirmed only for a Low or Moderate residual rating, with a treatment plan." },
  "accept-with-planned-control": { reason: "AI_ACCEPT_WITH_PLANNED_CONTROL", message: "A proposed Accept cannot be confirmed while the risk has a planned control." },
};
const UNREADABLE_PROVENANCE = "This risk's AI review record can't be read. An administrator needs to repair it.";

function refusal(message: string, reason: DecisionRefusal): never {
  throw new AssessmentWorkflowError(409, message, reason);
}

type DecisionStrapi = RiskWorkflowStrapi;

/**
 * Every run the batch names, read inside the transaction: each must exist, be a completed `risk-suggestions`,
 * `risk-rewrite` or `residual-reassessment` run and belong to the path's assessment, otherwise the whole batch is 404 and no run is named
 * (T-16-28). A run whose proposal or decisions do not read takes no decision (AI_RUN_RECORD_UNAVAILABLE). An item the
 * run's proposal does not hold is a 400.
 */
export async function loadRiskProposalDecisionRuns(strapi: DecisionStrapi, assessmentDocumentId: string, decisions: readonly RiskProposalDecision[]): Promise<Map<string, RiskProposalDecisionRun>> {
  const runs = new Map<string, RiskProposalDecisionRun>();
  const documents = strapi.documents(RUN_UID);
  for (const runId of new Set(decisions.map((decision) => decision.runId))) {
    const run = await documents.findOne({ documentId: runId, fields: ["documentId", "operation", "status", "proposal", "decisions"], populate: { assessment: { fields: ["documentId"] } } });
    const operation = OPERATIONS.find((candidate) => candidate === run?.operation);
    if (!run || !operation || run.status !== "completed" || relationId(run.assessment) !== assessmentDocumentId) {
      throw new AssessmentWorkflowError(404, RUN_NOT_FOUND);
    }
    const proposal = parseRunProposalFor(operation, run.proposal);
    const events = parseRunDecisionsFor(operation, run.decisions);
    if (!proposal || !events || !foldItemStates(proposal.items.map(({ key }) => key), events)) {
      refusal("This AI proposal's record can't take a decision. An administrator needs to repair it.", "AI_RUN_RECORD_UNAVAILABLE");
    }
    runs.set(runId, { runId, operation, items: new Map(proposal.items.map((item) => [item.key, item])), events: [...events], additions: [] });
  }
  for (const decision of decisions) {
    if (!runs.get(decision.runId)?.items.has(decision.item)) throw new AssessmentWorkflowError(400, INVALID);
  }
  return runs;
}

function stateOf(run: RiskProposalDecisionRun, item: string): ProposalItemState {
  const states = foldItemStates([...run.items.keys()], run.events);
  const state = states?.get(item);
  if (!state) return refusal("This AI proposal's record can't take a decision. An administrator needs to repair it.", "AI_RUN_RECORD_UNAVAILABLE");
  return state;
}

function addEvent(run: RiskProposalDecisionRun, event: Omit<RiskDecisionEvent, "schemaVersion">): void {
  const stored = { schemaVersion: 2, ...event } as RiskDecisionEvent;
  run.events.push(stored);
  run.additions.push(stored);
}

/*
 * Phase 17.1 (carried BE2-11; docs/contract-gaps/phase-17.1-review-and-peer-approval.md "The assessment-side reasons"):
 * what a Risk create or update refusal means for an AI decision, by its class. Only a record the proposal names that no
 * longer exists is stale (AI_PROPOSAL_STALE); a limit the change would pass is RISK_LIMIT_REACHED; any other refusal of
 * the proposal's values by the Risk's own validation (a RiskWorkflowError 400, or the Risk field parser's 400) is
 * AI_PROPOSAL_NOT_APPLICABLE. A 409 keeps its own reason, and a 404 its status, in the decision operation's error type.
 */
export function decisionErrorOf(error: unknown): unknown {
  if (error instanceof RiskWorkflowError) {
    if (error.status !== 400) return new AssessmentWorkflowError(error.status, error.message);
    if (error.failure === "missing-relation") return new AssessmentWorkflowError(409, "The records this AI proposal names have changed.", "AI_PROPOSAL_STALE");
    if (error.failure === "limit") return new AssessmentWorkflowError(409, "The assessment cannot hold the risk this AI proposal adds.", "RISK_LIMIT_REACHED");
    return new AssessmentWorkflowError(409, "This AI proposal's values cannot be applied to the risk.", "AI_PROPOSAL_NOT_APPLICABLE");
  }
  if (error instanceof AssessmentWorkflowError && error.status === 400) {
    return new AssessmentWorkflowError(409, "This AI proposal's values cannot be applied to the risk.", "AI_PROPOSAL_NOT_APPLICABLE");
  }
  return error;
}

/* A Risk's create and update refusals answer in the decision operation's own error type (decisionErrorOf). */
async function asDecisionError<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw decisionErrorOf(error);
  }
}

/*
 * The proposed Risk Type by name. Phase 22 (22-09; D-18; ruling 12): a type the Admin retired after it was proposed is no
 * new choice, so accepting the proposal is 409 RISK_TYPE_RETIRED naming it, the risk workflow's own refusal
 * (riskTypeRetired, whose shape riskTypeRetiredDetails reads), built here from AssessmentWorkflowError because this AI
 * module's imports from the risk workflow are pinned (contest-rules TS-02); a name that resolves to no type keeps its
 * AI_PROPOSAL_STALE refusal.
 */
async function riskTypeIdByName(strapi: DecisionStrapi, name: string | null): Promise<string | null> {
  if (name === null) return null;
  const [type] = await strapi.documents(RISK_TYPE_UID).findMany({ filters: { name: { $eq: name } }, fields: ["documentId", "isActive"], limit: 1 });
  const documentId = relationId(type);
  if (documentId === null) return refusal("The records this AI proposal names have changed.", "AI_PROPOSAL_STALE");
  if (type?.isActive === false) {
    throw Object.assign(new AssessmentWorkflowError(409, "CSRM Risk Type is retired, so it cannot be newly chosen.", "RISK_TYPE_RETIRED"), { riskTypeId: documentId });
  }
  return documentId;
}

/* "Add to assessment" (D-33): the proposed Risk through the create path, then its AI provenance naming the run. */
async function addSuggestedRisk(input: ApplyInput, run: RiskProposalDecisionRun, item: RiskSuggestionItem): Promise<string> {
  // 22-REVIEW-BACKEND HI-01: the ratings the bands in force derive, and a proposed Accept checked under the appetite in force.
  const proposed = withRatingsInForce(item.proposed);
  const acceptRefused = proposed.treatmentAction === "Accept" ? aiAcceptCheck({ residualRating: proposed.residualRating, plan: proposed.treatmentPlan, hasPlannedControl: false }) : null;
  if (acceptRefused) refusal(ACCEPT_REFUSALS[acceptRefused].message, ACCEPT_REFUSALS[acceptRefused].reason);
  // The Phase 18 code review amendment R4 (TS-01): the 1,000-risk bound, counted under the lock before each create; its
  // 409 ASSESSMENT_RISK_LIMIT rolls back every decision of the call, as the call's other refusals do.
  await assertAssessmentRiskRoom(input.strapi, String(relationId(input.assessment)));
  const created = await asDecisionError(async () => createRiskWithinMutation({
    strapi: input.strapi,
    assessment: input.assessment,
    actorDocumentId: input.analystDocumentId,
    source: { kind: "ai-run", runDocumentId: run.runId, proposalItem: item.key },
    fields: {
      riskType: await riskTypeIdByName(input.strapi, proposed.riskTypeName),
      issueStatement: proposed.issueStatement,
      riskStatement: proposed.riskStatement,
      riskCategory: proposed.riskCategory,
      riskSubCategory: proposed.riskSubCategory,
      riskCause: proposed.riskCause,
      potentialImpact: proposed.potentialImpact,
      informationSystemImpacted: proposed.informationSystem,
      informationAssetImpacted: proposed.informationAsset,
      dataClassification: proposed.dataClassification,
      inherentLikelihood: proposed.inherentLikelihood,
      highestInherentConsequence: proposed.highestInherentConsequence,
      inherentRating: proposed.inherentRating,
      inherentRatingRationale: proposed.inherentRatingRationale,
      residualLikelihood: proposed.residualLikelihood,
      highestResidualConsequence: proposed.highestResidualConsequence,
      residualRating: proposed.residualRating,
      residualRatingRationale: proposed.residualRatingRationale,
      treatmentAction: proposed.treatmentAction,
      treatmentPlan: proposed.treatmentPlan,
      // As a drafted Risk starts (Phase 12's draft persistence).
      treatmentStatus: "Not Started",
    },
  }));
  const riskDocumentId = relationId(created);
  if (!riskDocumentId) return refusal("This AI proposal's record can't take a decision. An administrator needs to repair it.", "AI_RUN_RECORD_UNAVAILABLE");
  await input.strapi.documents(RISK_UID).update({
    documentId: riskDocumentId,
    data: { aiProvenance: initialRiskAiProvenance(proposed, run.runId, { fieldRunIds: true, proposalKey: item.key }) },
  });
  return riskDocumentId;
}

async function loadRisk(strapi: DecisionStrapi, riskDocumentId: string): Promise<Row | null> {
  return strapi.documents(RISK_UID).findOne({
    documentId: riskDocumentId,
    populate: { assessment: { fields: ["documentId"] }, riskType: true, informationSystemImpacted: true, informationAssetImpacted: true, controlImplementations: true },
  });
}

/* A change decides only on an active Risk of this assessment (D-07). */
async function activeRiskOf(input: ApplyInput, unit: RiskChangeUnitItem): Promise<Row> {
  const risk = await loadRisk(input.strapi, unit.riskDocumentId);
  if (!risk || relationId(risk.assessment) !== relationId(input.assessment)) {
    return refusal("The risk this AI proposal changes is no longer in this assessment.", "AI_PROPOSAL_STALE");
  }
  if (!isActiveRisk(risk)) throw new AssessmentWorkflowError(409, "CSRM Risk has been withdrawn.", "RISK_WITHDRAWN");
  return risk;
}

/* The Risk's stored AI provenance: null when it has none (created by hand); one that does not parse takes no AI change. */
function storedProvenance(risk: Row): RiskAiProvenanceV1 | null {
  if (risk.aiProvenance === null || risk.aiProvenance === undefined) return null;
  return parseRiskAiProvenance(risk.aiProvenance) ?? refusal(UNREADABLE_PROVENANCE, "AI_RUN_RECORD_UNAVAILABLE");
}

/*
 * "Confirm" (D-25, D-37): only while the Risk still holds the unit's base, through the Risk update path with its
 * `updated` row from the run; each unit field's fact is then `accepted`, by the analyst, naming the run. The event's
 * `before` keeps the values and facts an Undo restores.
 */
async function confirmChange(input: ApplyInput, run: RiskProposalDecisionRun, unit: RiskChangeUnitItem, risk: Row, at: string): Promise<void> {
  const change = unit as unknown as ChangeUnit;
  if (isUnitStale(change, risk) || isResidualUnitStale(unit, risk)) refusal("The risk has changed since the AI proposed this, so it can only be rejected.", "AI_PROPOSAL_STALE");
  const provenance = storedProvenance(risk);
  const fieldFacts: Record<string, AiFieldFact | null> = Object.fromEntries(unit.fields.map((field) => [field, (provenance?.fields as Record<string, AiFieldFact | undefined> | undefined)?.[field] ?? null]));
  // 22-REVIEW-BACKEND HI-01: the ratings the bands in force derive, recorded as applied so an Undo finds what was written.
  const values = unitApplyValues(change);
  await asDecisionError(() => updateRiskWithinMutation({
    strapi: input.strapi,
    assessment: input.assessment,
    actorDocumentId: input.analystDocumentId,
    source: { kind: "ai-run", runDocumentId: run.runId, proposalItem: unit.key },
    riskDocumentId: unit.riskDocumentId,
    fields: values,
    humanAnalyst: input.humanAnalyst,
  }));
  const confirmed = markFieldsConfirmedFromRun(provenance ?? emptyRiskAiProvenance(run.runId, unit.key), unit.fields, run.runId, input.analystDocumentId, at, { sources: unit.sources ?? [] });
  await input.strapi.documents(RISK_UID).update({ documentId: unit.riskDocumentId, data: { aiProvenance: confirmed } });
  addEvent(run, {
    at, by: input.analystDocumentId, item: unit.key, action: "accepted",
    before: { riskDocumentId: unit.riskDocumentId, values: unit.base, fieldFacts },
    applied: { riskDocumentId: unit.riskDocumentId, values },
  });
}

/*
 * Undo of a confirmed change (D-39): only while the Risk still holds exactly what the confirmation wrote, it writes the
 * base values back (an `updated` row marked `undo`) and returns each field's fact to what it was before.
 */
async function undoConfirmedChange(input: ApplyInput, run: RiskProposalDecisionRun, unit: RiskChangeUnitItem, risk: Row, at: string): Promise<void> {
  const confirmation = [...run.events].reverse().find((event) => event.item === unit.key && event.action === "accepted");
  const before = confirmation?.before;
  const confirmedValues = confirmation?.applied?.values;
  const current = normaliseRiskValues(risk, unit.fields);
  if (!before || !confirmedValues || unit.fields.some((field) => current[field] !== (confirmedValues[field] ?? null))) {
    refusal("The risk has changed since this was confirmed, so it can't be undone.", "AI_PROPOSAL_UNDO_UNAVAILABLE");
  }
  await asDecisionError(() => updateRiskWithinMutation({
    strapi: input.strapi,
    assessment: input.assessment,
    actorDocumentId: input.analystDocumentId,
    source: { kind: "ai-run", runDocumentId: run.runId, proposalItem: unit.key },
    riskDocumentId: unit.riskDocumentId,
    fields: { ...before.values },
    humanAnalyst: input.humanAnalyst,
    undo: true,
  }));
  const provenance = storedProvenance(risk);
  if (provenance) {
    const fields = { ...provenance.fields } as Record<string, AiFieldFact | undefined>;
    for (const field of unit.fields) {
      const fact = before.fieldFacts[field];
      if (fact) fields[field] = { ...fact };
      else delete fields[field];
    }
    await input.strapi.documents(RISK_UID).update({ documentId: unit.riskDocumentId, data: { aiProvenance: { ...provenance, fields } } });
  }
  addEvent(run, { at, by: input.analystDocumentId, item: unit.key, action: "restored", applied: { riskDocumentId: unit.riskDocumentId, values: before.values } });
}

const RESIDUAL_FIELDS: readonly string[] = ["residualLikelihood", "highestResidualConsequence", "residualRating"];

/*
 * D-38 and G-14, after every decision of the batch, against each Risk as the batch leaves it (so either order inside a
 * batch, and an earlier batch's values, count): a confirmed AI-proposed Accept must have a Low or Moderate residual
 * rating and a plan, and no planned control; and a confirmed residual change may not leave a High or Critical rating
 * under an Accept a person confirmed from an AI proposal (16-RESEARCH Pitfall 11).
 */
async function assertAcceptRule(input: ApplyInput, confirmed: ReadonlyMap<string, { aiAccept: boolean; residual: boolean }>): Promise<void> {
  for (const [riskDocumentId, units] of confirmed) {
    const risk = await loadRisk(input.strapi, riskDocumentId);
    if (!risk || risk.treatmentAction !== "Accept") continue;
    const residualRating = residualRatingAfter(risk, []);
    let refused: AiAcceptRefusal | null = null;
    if (units.aiAccept) {
      refused = aiAcceptCheck({ residualRating, plan: risk.treatmentPlan, hasPlannedControl: riskHasPlannedControl(Array.isArray(risk.controlImplementations) ? risk.controlImplementations : []) });
    } else if (units.residual && storedProvenance(risk)?.fields.treatmentAction?.state === "accepted") {
      refused = aiAcceptCheck({ residualRating, plan: risk.treatmentPlan, hasPlannedControl: false });
    }
    if (refused) refusal(ACCEPT_REFUSALS[refused].message, ACCEPT_REFUSALS[refused].reason);
  }
}

type ApplyInput = {
  strapi: DecisionStrapi;
  /** The assessment the mutation loaded and locked. */
  assessment: Row;
  analystDocumentId: string;
  /** Verifier W-3: the deciding analyst holds the operation through the human Security Analyst Role. */
  humanAnalyst: boolean;
  runs: ReadonlyMap<string, RiskProposalDecisionRun>;
  decisions: readonly RiskProposalDecision[];
};

/**
 * Applies the batch's run-scoped decisions in the order sent, inside the caller's mutation, and appends each run's new
 * events once. Throws on any refusal, so the caller's transaction rolls the whole batch back.
 */
export async function applyRiskProposalDecisions(input: ApplyInput): Promise<RiskProposalDecisionOutcome> {
  let applied = 0;
  let unchanged = 0;
  let contentChanged = false;
  let firstEditRiskId: string | null = null;
  const confirmed = new Map<string, { aiAccept: boolean; residual: boolean }>();
  for (const decision of input.decisions) {
    const run = input.runs.get(decision.runId) as RiskProposalDecisionRun;
    const item = run.items.get(decision.item) as RiskProposalItem;
    const action = EVENT_ACTION[decision.action];
    const state = stateOf(run, item.key);
    const next = nextState(state, action, { withEdits: false });
    if (next === "no-op") {
      unchanged += 1;
      continue;
    }
    if (next === "not-open") refusal("This AI proposal was already decided.", "AI_PROPOSAL_ALREADY_DECIDED");
    const at = new Date().toISOString();
    const by = input.analystDocumentId;

    if (item.kind === "risk") {
      if (action === "accepted") {
        const riskDocumentId = await addSuggestedRisk(input, run, item);
        addEvent(run, { at, by, item: item.key, action, applied: { riskDocumentId } });
        contentChanged = true;
        firstEditRiskId ??= riskDocumentId;
      } else if (action === "rejected") {
        addEvent(run, { at, by, item: item.key, action, ...(decision.reason ? { reason: decision.reason } : {}) });
      } else {
        // D-33: an added Risk is never removed by Undo; it is withdrawn instead.
        if (state === "accepted") refusal("An added risk can't be undone. Withdraw it instead.", "AI_PROPOSAL_UNDO_UNAVAILABLE");
        addEvent(run, { at, by, item: item.key, action });
      }
      applied += 1;
      continue;
    }

    const risk = await activeRiskOf(input, item);
    if (action === "rejected") {
      addEvent(run, { at, by, item: item.key, action, ...(decision.reason ? { reason: decision.reason } : {}) });
    } else if (action === "restored" && state === "rejected") {
      addEvent(run, { at, by, item: item.key, action });
    } else if (action === "accepted") {
      await confirmChange(input, run, item, risk, at);
      const units = confirmed.get(item.riskDocumentId) ?? { aiAccept: false, residual: false };
      confirmed.set(item.riskDocumentId, {
        aiAccept: units.aiAccept || item.aiAccept === true,
        residual: units.residual || item.fields.some((field) => RESIDUAL_FIELDS.includes(field)),
      });
      contentChanged = true;
      firstEditRiskId ??= item.riskDocumentId;
    } else {
      await undoConfirmedChange(input, run, item, risk, at);
      // 16-REVIEW BE2-02 (D-38, T-16-30): an Undo that writes a residual rating back is a residual change, so the Accept rule re-checks it.
      const units = confirmed.get(item.riskDocumentId) ?? { aiAccept: false, residual: false };
      confirmed.set(item.riskDocumentId, { aiAccept: units.aiAccept, residual: units.residual || item.fields.some((field) => RESIDUAL_FIELDS.includes(field)) });
      contentChanged = true;
      firstEditRiskId ??= item.riskDocumentId;
    }
    applied += 1;
  }
  await assertAcceptRule(input, confirmed);
  // WR-103: one append per run; a history that can't take the events refuses the whole batch.
  for (const run of input.runs.values()) {
    if (run.additions.length) await appendAiRunDecisionsWithinMutation(input.strapi, run.runId, run.additions);
  }
  return { applied, unchanged, contentChanged, firstEditRiskId };
}
