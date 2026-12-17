import { CompletionProviderError, type CompletionConfig } from "../../platform/ai/openai-compatible-client";

export type CsrmAiOperation = "assessmentDraft" | "questionnaireGeneration";
type AiConfig = Omit<CompletionConfig, "baseURL" | "apiKey" | "model" | "maxOutputTokens"> & Record<CsrmAiOperation, Pick<CompletionConfig, "baseURL" | "apiKey" | "model" | "maxOutputTokens">>;

/** The `ai` configuration of one CSRM operation, as the shared completion client takes it. */
export function readCsrmAiOperationConfig(operation: CsrmAiOperation): CompletionConfig {
  const config = globalThis.strapi.config.get("ai") as AiConfig;
  const operationConfig = config?.[operation];
  const baseURL = operationConfig?.baseURL?.trim();
  const model = operationConfig?.model?.trim();
  if (!baseURL || !model) throw new CompletionProviderError("PROVIDER_AUTH_ERROR", "Provider configuration is unavailable.");
  return {
    baseURL,
    apiKey: operationConfig.apiKey ?? "",
    model,
    maxOutputTokens: operationConfig.maxOutputTokens,
    requestTimeoutMs: config.requestTimeoutMs,
    structuredOutputMode: config.structuredOutputMode,
    providerLabel: config.providerLabel,
    reasoningEffort: config.reasoningEffort ?? "",
    completionTranscriptDiagnostics: config.completionTranscriptDiagnostics === true,
  };
}
