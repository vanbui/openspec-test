import assert from "node:assert/strict";
import test, { afterEach, beforeEach } from "node:test";

import { buildAssessmentContext } from "../src/csrm/ai/assessment-context";
import { renderRatingScaleInstruction, UNTRUSTED_DATA_INSTRUCTION } from "../src/csrm/ai/prompt-sections";
import { buildResidualContextPart, type ResidualContextRisk } from "../src/csrm/ai/residual-reassessment/residual-reassessment";
import { openAiCompatibleResidualReassessmentProvider } from "../src/csrm/ai/residual-reassessment/residual-reassessment-providers";
import { openAiCompatibleRiskProposalProvider } from "../src/csrm/ai/risk-proposals/openai-compatible-risk-proposal-provider";
import { openaiCompatibleAssessmentDraftProvider } from "../src/api/csrm-assessment/services/openai-compatible-assessment-draft-provider";
import { defaultSettingValue } from "../src/csrm/configuration/configuration-settings";
import { replaceStoredSetting, resetConfigurationStore } from "../src/csrm/configuration/configuration-store";
import { publishedRiskScale } from "../src/csrm/risk-scale";
import { startFakeOpenAiCompatibleServer } from "./helpers/fake-openai-compatible-server";
import { riskProposalContext, suggestionRiskRecords } from "./helpers/risk-proposal-fixture";
import { uatALikeRecords } from "./fixtures/uat-a-like-context";

/*
 * Phase 22 (22-06; D-13; B-W1; T-22-16): the providers that propose ratings (the draft, risk proposals and the residual
 * reassessment) send the Admin's scale as trusted configuration: a `Rating scale` section of the system message, after
 * the untrusted-data instruction, with each label, score and description and the four band ranges, built from
 * publishedRiskScale() when the request is built. It is never inside <requestorData> or <referenceData>, and no user
 * (data) message carries it. The questionnaire providers propose no rating and send no scale.
 */
beforeEach(() => resetConfigurationStore());
afterEach(() => resetConfigurationStore());

const LIKELY = "Expected within the next year in this sector (Admin wording).";
const MAJOR_FINANCIAL = "A loss above five million dollars (Admin wording).";

function storeAdminScale(): void {
  const value = { ...defaultSettingValue("risk-scale"), bands: { lowMax: 4, moderateMax: 8, highMax: 12 } };
  value.likelihoodDescriptions.Likely = LIKELY;
  value.consequenceDescriptions.Major.financial = MAJOR_FINANCIAL;
  replaceStoredSetting({ key: "risk-scale", value, version: 1, changedAt: "2026-12-06T00:00:00.000Z", changedBy: null });
}

function setHostedConfig(baseURL: string): void {
  globalThis.strapi = { config: { get: (key: string) => key === "ai" ? {
    providerLabel: "local-compatible", structuredOutputMode: true, requestTimeoutMs: 1_000, reasoningEffort: "", completionTranscriptDiagnostics: false,
    assessmentDraft: { baseURL, apiKey: "", model: "draft-model", maxOutputTokens: 2048 },
    questionnaireGeneration: { baseURL: "http://127.0.0.1:1/v1", apiKey: "", model: "unused", maxOutputTokens: 1024 },
  } : undefined }, log: { info: () => undefined } } as never;
}

type Message = { role: string; content: string };

/** Runs one provider call against the fake server and returns the messages it sent (the answer itself is ignored). */
async function sentMessages(call: () => Promise<unknown>): Promise<Message[]> {
  const server = await startFakeOpenAiCompatibleServer({ response: { body: "{}" } });
  const original = globalThis.strapi;
  try {
    setHostedConfig(server.baseURL);
    await call().catch(() => undefined);
    assert.equal(server.requests.length, 1, "ONE_REQUEST_SENT");
    return (server.requests[0].body as { messages: Message[] }).messages;
  } finally {
    globalThis.strapi = original;
    await server.close();
  }
}

const residualRisk: ResidualContextRisk = {
  documentId: "risk-scale-1", riskStatement: "Payroll data exposed through the vendor portal", riskCause: null, potentialImpact: null,
  inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "Critical",
  residualLikelihood: null, highestResidualConsequence: null, residualRating: null, residualRatingRationale: null,
  controls: [{ controlImplementationId: "impl-mfa", controlNumber: "CTL-MFA", name: "Multi-factor authentication", status: "Planned", effectiveness: null, dueDate: null, evidence: null }],
  comments: [], decidedItems: [],
};

const PROVIDERS: ReadonlyArray<[string, () => Promise<unknown>]> = [
  ["assessment draft", () => {
    const records = uatALikeRecords();
    const context = buildAssessmentContext(records, { operation: "assessment-draft" });
    return openaiCompatibleAssessmentDraftProvider.generate({ context, records });
  }],
  ["risk proposals", () => openAiCompatibleRiskProposalProvider.suggest({ context: riskProposalContext(suggestionRiskRecords()).context, instruction: null } as never)],
  ["residual reassessment", () => {
    const part = buildResidualContextPart([residualRisk], { scope: "risk" });
    const context = buildAssessmentContext(uatALikeRecords(), { operation: "residual-reassessment", riskProposals: part });
    return openAiCompatibleResidualReassessmentProvider.reassess({ context, residual: part.residual, instruction: null });
  }],
];

test("the section names every label, score and description and the four band ranges of the scale it is given", () => {
  storeAdminScale();
  const section = renderRatingScaleInstruction(publishedRiskScale());
  assert.ok(section.startsWith("Rating scale"), "THE_SECTION_HEADING");
  for (const line of ["Low: 1 to 4", "Moderate: 5 to 8", "High: 9 to 12", "Critical: 15 to 25"]) assert.ok(section.includes(line), `RANGE_MISSING ${line}`);
  for (const line of ["1 Rare: ", "4 Likely: " + LIKELY, "5 Almost certain: ", "1 Insignificant: ", "5 Severe: "]) assert.ok(section.includes(line), `LEVEL_MISSING ${line}`);
  assert.ok(section.includes(`financial: ${MAJOR_FINANCIAL}`), "THE_ADMINS_CONSEQUENCE_DESCRIPTION");
  for (const scale of [publishedRiskScale()]) {
    for (const likelihood of scale.likelihoods) assert.ok(section.includes(likelihood.description), likelihood.label);
    for (const consequence of scale.consequences) for (const text of Object.values(consequence.descriptions)) assert.ok(section.includes(text), consequence.label);
  }
  assert.doesNotMatch(section, /<requestorData>|<referenceData>/);
  resetConfigurationStore();
  const defaults = renderRatingScaleInstruction(publishedRiskScale());
  for (const line of ["Low: 1 to 4", "Moderate: 5 to 9", "High: 10 to 16", "Critical: 20 to 25"]) assert.ok(defaults.includes(line), `DEFAULT_RANGE_MISSING ${line}`);
  assert.ok(!defaults.includes(LIKELY));
});

for (const [name, call] of PROVIDERS) {
  test(`the ${name} request carries the Admin's scale in its system message after the untrusted-data instruction, and no data message carries it (D-13; B-W1)`, async () => {
    storeAdminScale();
    const messages = await sentMessages(call);
    const system = messages.filter((message) => message.role === "system");
    const data = messages.filter((message) => message.role !== "system");
    assert.equal(system.length, 1, "ONE_SYSTEM_MESSAGE");
    assert.ok(data.length >= 1, "A_DATA_MESSAGE");
    const instructions = system[0].content;
    const at = instructions.indexOf("Rating scale");
    assert.ok(at >= 0, "THE_SCALE_IS_NOT_IN_THE_SYSTEM_MESSAGE");
    assert.ok(instructions.indexOf(UNTRUSTED_DATA_INSTRUCTION) >= 0 && instructions.indexOf(UNTRUSTED_DATA_INSTRUCTION) < at, "THE_SCALE_PRECEDES_THE_UNTRUSTED_DATA_INSTRUCTION");
    assert.ok(instructions.includes(renderRatingScaleInstruction(publishedRiskScale())), "THE_SECTION_IS_NOT_THE_PUBLISHED_SCALE");
    for (const text of [LIKELY, MAJOR_FINANCIAL, "Moderate: 5 to 8", "High: 9 to 12", "Critical: 15 to 25"]) assert.ok(instructions.includes(text), `${text}_NOT_SENT`);
    for (const message of data) {
      assert.ok(!message.content.includes("Rating scale"), "THE_SCALE_IN_A_DATA_MESSAGE");
      assert.ok(!message.content.includes(LIKELY) && !message.content.includes(MAJOR_FINANCIAL), "A_DESCRIPTION_IN_A_DATA_MESSAGE");
    }
    // The prompt is built when the request is: with the store emptied, the next request carries decision 8's scale.
    resetConfigurationStore();
    const next = (await sentMessages(call)).find((message) => message.role === "system")?.content ?? "";
    assert.ok(next.includes("Moderate: 5 to 9") && !next.includes(LIKELY), "THE_SCALE_WAS_BUILT_ONCE_NOT_PER_REQUEST");
  });
}
