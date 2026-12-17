import { CSRM_AI_PROVIDER_MODE, type CsrmAiProviderMode } from "../../ai-provider-selection";
import { CompletionProviderError, requestJsonCompletion } from "../../../platform/ai/openai-compatible-client";
import { readCsrmAiOperationConfig } from "../operation-config";
import { withProviderCallSlot } from "../provider-call-limit";
import { CONSEQUENCES, LIKELIHOODS, type Consequence, type Likelihood } from "../../risk-scale";
import type { SlotInstruction } from "../analyst-instruction";
import type { AssessmentContext } from "../assessment-context";
import { AiJobFailure } from "../ai-jobs";
import { residualReassessmentSystemInstructions, residualReassessmentWireSchema, type ResidualContextAllowed, type ResidualTargetControl, type ResidualTargetRisk } from "./residual-reassessment";

/*
 * The residual reassessment providers (Phase 17 D-47, D-51). A provider returns model-facing wire JSON, never the stored
 * envelope: the job passes whatever it returns through the one adapter (`toResidualReassessmentProposal`), so the
 * deterministic provider every suite runs exercises every rule the adapter owns.
 *
 * The deterministic provider, per target Risk, on the controls the context lists:
 * - R1: with at least one Existing or Implemented control rated Effective, the residual likelihood one step lower
 *   (floored at Rare), citing those controls;
 * - R2: with only Planned controls, the residual likelihood one step lower, citing and naming them all (G-14: planned
 *   controls count as in place);
 * - R3: with only Ineffective controls, the current residual likelihood and consequence and a rationale citing none
 *   (the adapter flags it uncited);
 * - R4: with only Retired controls, the inherent likelihood with a consequence one step above the inherent one, a score
 *   above inherent that the adapter drops.
 * Its sentences are CSRM's own; it reads no Requestor text and no instruction.
 *
 * The hosted, OpenAI-compatible provider uses the assessment draft's settings (`config/ai.ts` `assessmentDraft`; no new
 * setting), as Phase 16's risk proposal provider does: the system message is the task and the residual rules after
 * Phase 12's untrusted-data instruction, the user message the built context with the instruction in its own slot, and
 * the response format the residual wire schema. It returns the model's wire JSON unchanged.
 *
 * `setDeterministicResidualReassessmentHold` lets a test hold the provider before it returns (the lapse proof).
 * Production code never calls it.
 */

export type ResidualReassessmentProviderInput = {
  context: AssessmentContext;
  residual: ResidualContextAllowed;
  /** The validated analyst instruction the context's slot carries, or null for the default task. */
  instruction: SlotInstruction | null;
};

export interface ResidualReassessmentProvider {
  readonly name: string;
  readonly version: string;
  /** "Reassess residual risk": `{ schemaVersion: 1, risks: [...] }` wire JSON. */
  reassess(input: ResidualReassessmentProviderInput): Promise<unknown>;
}

let hold: Promise<unknown> | null = null;
/** Holds every deterministic residual reassessment call before it returns, until the promise settles; null releases. Tests only. @public Backend tests load it by its compiled path. */
export function setDeterministicResidualReassessmentHold(promise: Promise<unknown> | null): void {
  hold = promise;
}
async function held(): Promise<void> {
  if (hold) await hold.catch(() => undefined);
}

type WireRisk = { key: string; residualLikelihood: string; highestResidualConsequence: string; residualRatingRationale: string; citedControls: string[] };

const stepDown = (likelihood: Likelihood): Likelihood => LIKELIHOODS[Math.max(0, LIKELIHOODS.indexOf(likelihood) - 1)];
const labels = (controls: readonly ResidualTargetControl[]): string => {
  const names = controls.map(({ label }) => label.replace(" · ", " "));
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};
const currentLikelihood = (risk: ResidualTargetRisk): Likelihood => {
  const stored = risk.base.residualLikelihood;
  return LIKELIHOODS.includes(stored as Likelihood) ? stored as Likelihood : risk.inherent.likelihood;
};
const currentConsequence = (risk: ResidualTargetRisk): string => risk.base.highestResidualConsequence ?? risk.inherent.consequence;
const stepUp = <T extends string>(scale: readonly T[], value: T): T | null => scale.indexOf(value) < scale.length - 1 ? scale[scale.indexOf(value) + 1] : null;

function reassessRisk(risk: ResidualTargetRisk): WireRisk | null {
  const effective = risk.controls.filter((control) => (control.status === "Existing" || control.status === "Implemented") && control.effectiveness === "Effective");
  const planned = risk.controls.filter((control) => control.status === "Planned");
  const consequence = currentConsequence(risk);
  if (effective.length) {
    const likelihood = stepDown(currentLikelihood(risk));
    return {
      key: risk.key, residualLikelihood: likelihood, highestResidualConsequence: consequence,
      residualRatingRationale: `With ${labels(effective)} operating effectively, the residual likelihood falls one step to ${likelihood}; the consequence stays ${consequence}.`,
      citedControls: effective.map(({ key }) => key),
    };
  }
  if (planned.length && planned.length === risk.controls.length) {
    const likelihood = stepDown(currentLikelihood(risk));
    return {
      key: risk.key, residualLikelihood: likelihood, highestResidualConsequence: consequence,
      residualRatingRationale: `Counting the planned ${planned.length === 1 ? "control" : "controls"} ${labels(planned)} as in place, the residual likelihood falls one step to ${likelihood}; the consequence stays ${consequence}.`,
      citedControls: planned.map(({ key }) => key),
    };
  }
  if (risk.controls.every((control) => control.effectiveness === "Ineffective")) {
    return {
      key: risk.key, residualLikelihood: currentLikelihood(risk), highestResidualConsequence: consequence,
      residualRatingRationale: "The recorded controls are not yet effective, so the residual likelihood and consequence stay as they are.",
      citedControls: [],
    };
  }
  if (risk.controls.every((control) => control.status === "Retired")) {
    const raisedConsequence = stepUp<Consequence>(CONSEQUENCES, risk.inherent.consequence);
    const raisedLikelihood = raisedConsequence ? risk.inherent.likelihood : stepUp<Likelihood>(LIKELIHOODS, risk.inherent.likelihood);
    if (!raisedLikelihood) return null;
    return {
      key: risk.key, residualLikelihood: raisedLikelihood, highestResidualConsequence: raisedConsequence ?? risk.inherent.consequence,
      residualRatingRationale: `With ${labels(risk.controls)} retired, nothing now reduces this risk, so the residual risk is rated above the inherent risk.`,
      citedControls: risk.controls.map(({ key }) => key),
    };
  }
  return null;
}

export const deterministicResidualReassessmentProvider: ResidualReassessmentProvider = {
  name: "deterministic-residual-reassessment",
  version: "1",
  async reassess({ residual }) {
    await held();
    return { schemaVersion: 1, risks: residual.risks.map(reassessRisk).filter((risk): risk is WireRisk => risk !== null) };
  },
};

export const RESIDUAL_REASSESSMENT_TASK = "Reassess the residual risk of the target risks below, as one JSON object.";

function providerFailure(error: unknown): AiJobFailure {
  if (error instanceof AiJobFailure) return error;
  if (error instanceof CompletionProviderError) return new AiJobFailure(error.code, error.safeMessage);
  return new AiJobFailure("PROVIDER_OUTPUT_INVALID", "Provider returned invalid output.");
}

export const openAiCompatibleResidualReassessmentProvider: ResidualReassessmentProvider = {
  get name() { return readCsrmAiOperationConfig("assessmentDraft").providerLabel; },
  get version() { return readCsrmAiOperationConfig("assessmentDraft").model; },
  async reassess({ context, residual }) {
    try {
      return await withProviderCallSlot(() => requestJsonCompletion({
        config: readCsrmAiOperationConfig("assessmentDraft"),
        systemPrompt: `${RESIDUAL_REASSESSMENT_TASK} ${residualReassessmentSystemInstructions()}`,
        userPrompt: context.userPrompt,
        schemaName: "residual_reassessment",
        jsonSchema: residualReassessmentWireSchema(residual),
      }));
    } catch (error) {
      throw providerFailure(error);
    }
  },
};

/** The provider `CSRM_AI_PROVIDER` selects, as Phase 16 selects the risk proposal provider: the deterministic one unless the hosted provider is configured. */
export function selectResidualReassessmentProvider(mode: CsrmAiProviderMode = CSRM_AI_PROVIDER_MODE): ResidualReassessmentProvider {
  return mode === "openai-compatible" ? openAiCompatibleResidualReassessmentProvider : deterministicResidualReassessmentProvider;
}
