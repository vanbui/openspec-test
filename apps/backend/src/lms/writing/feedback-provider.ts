import { CompletionProviderError, requestJsonCompletion, type CompletionFailureCode } from "../../platform/ai/openai-compatible-client";
import type { WritingFeedbackConfig } from "./feedback-config";
import { FeedbackContextError, type PreparedFeedbackContext } from "./feedback-context";
import { deterministicWritingTransport, type WritingCompletionRequest, type WritingCompletionTransport } from "./feedback-deterministic";
import { FEEDBACK_GENERATORS, createFeedbackOutputSchemas, feedbackTransportSchemas, type FeedbackBundle, type FeedbackGenerator } from "./feedback-schemas";

/** Fixed overhead reserved for message framing on a remote call; a selected budget, not a tokenizer claim. */
export const WRITING_TOKEN_OVERHEAD_RESERVE = 4_096;

/** Sanitized writing failure: an allowlisted code only, never provider text, prompts or output. */
export class WritingFeedbackProviderError extends Error {
  constructor(readonly code: CompletionFailureCode | "PROVIDER_CANCELLED") {
    super(`Writing feedback generation failed: ${code}`);
    this.name = "WritingFeedbackProviderError";
  }
}

function sanitize(error: unknown, signal: AbortSignal): WritingFeedbackProviderError {
  // Once aborted (caller cancellation or a sibling's failure), any further failure is an induced cancellation.
  if (signal.aborted) return new WritingFeedbackProviderError("PROVIDER_CANCELLED");
  if (error instanceof WritingFeedbackProviderError) return error;
  if (error instanceof CompletionProviderError) return new WritingFeedbackProviderError(error.code);
  return new WritingFeedbackProviderError("PROVIDER_OUTPUT_INVALID");
}

/** The remote transport: the shared compatible client in its writing branch (no diagnostics, bounded, cancellable). */
export function remoteWritingTransport(config: WritingFeedbackConfig): WritingCompletionTransport {
  if (config.provider !== "openai-compatible" || !config.baseURL) throw new WritingFeedbackProviderError("PROVIDER_AUTH_ERROR");
  const baseURL = config.baseURL;
  return request => requestJsonCompletion({
    config: {
      baseURL, apiKey: config.apiKey ?? "", model: request.model, maxOutputTokens: request.maxOutputTokens,
      requestTimeoutMs: config.requestTimeoutMs, structuredOutputMode: true, providerLabel: "openai-compatible",
      reasoningEffort: "", completionTranscriptDiagnostics: false,
    },
    systemPrompt: request.system,
    userPrompt: request.user,
    schemaName: request.schemaName,
    jsonSchema: request.jsonSchema,
    writing: { signal: request.signal, deadline: request.deadline, temperature: request.temperature, maxResponseBytes: config.limits.maxResponseBytes },
  });
}

export function writingTransportFor(config: WritingFeedbackConfig): WritingCompletionTransport {
  return config.provider === "deterministic" ? deterministicWritingTransport : remoteWritingTransport(config);
}

/** Remote admission: UTF-8 bytes of system, user and schema, plus the reserve and output cap, must fit the stated capacity. */
export function fitsRemoteCapacity(config: WritingFeedbackConfig, request: Pick<WritingCompletionRequest, "system" | "user" | "jsonSchema" | "maxOutputTokens">): boolean {
  if (config.provider === "deterministic") return true;
  if (!config.contextWindowTokens) return false;
  const bytes = Buffer.byteLength(request.system, "utf8") + Buffer.byteLength(request.user, "utf8") + Buffer.byteLength(JSON.stringify(request.jsonSchema), "utf8");
  return bytes + WRITING_TOKEN_OVERHEAD_RESERVE + request.maxOutputTokens <= config.contextWindowTokens;
}

/**
 * Run the three generators in parallel over one immutable prepared context, validate every output strictly and
 * return the bundle only when all three succeed. One failure aborts the siblings, every rejection is consumed,
 * and a cancelled call never yields a late result.
 */
function generatorRequests(prepared: PreparedFeedbackContext, config: WritingFeedbackConfig) {
  const transportSchemas = feedbackTransportSchemas(config.limits);
  return FEEDBACK_GENERATORS.map(generator => {
    const generatorConfig = config.generators[generator];
    return {
      generator, model: generatorConfig.model, temperature: generatorConfig.temperature, maxOutputTokens: generatorConfig.maxOutputTokens,
      system: prepared.prompts.prompts[generator].system, user: prepared.prompts.prompts[generator].user,
      schemaName: `lms_writing_${generator}`, jsonSchema: transportSchemas[generator] as Record<string, unknown>,
    };
  });
}

/** Admission-time check: every generator call of this exact input fits the configured remote capacity. */
export function writingFeedbackFitsCapacity(prepared: PreparedFeedbackContext, config: WritingFeedbackConfig): boolean {
  return generatorRequests(prepared, config).every(request => fitsRemoteCapacity(config, request));
}

export async function generateWritingFeedback(prepared: PreparedFeedbackContext, options: {
  config: WritingFeedbackConfig; signal: AbortSignal; deadline: number; transport?: WritingCompletionTransport;
}): Promise<FeedbackBundle> {
  const { config, signal, deadline } = options;
  // The prepared identity covers this exact configuration; a different instance configuration refuses.
  if (prepared.configDigest !== config.digest) throw new FeedbackContextError("missing-context");
  const transport = options.transport ?? writingTransportFor(config);
  const schemas = createFeedbackOutputSchemas(prepared.input.criteria, config.limits);
  const requests = generatorRequests(prepared, config);
  if (requests.some(request => !fitsRemoteCapacity(config, request))) throw new FeedbackContextError("over-budget");
  if (signal.aborted || Date.now() >= deadline) throw new WritingFeedbackProviderError("PROVIDER_CANCELLED");

  const controller = new AbortController();
  const forward = () => controller.abort();
  signal.addEventListener("abort", forward, { once: true });
  // The attempt is bounded by its own deadline even if the caller's timer is late.
  const timer = setTimeout(forward, Math.max(0, deadline - Date.now()));
  try {
    const settled = await Promise.allSettled(requests.map(async request => {
      try {
        const raw = await untilAborted(transport({ ...request, signal: controller.signal, deadline }), controller.signal);
        const parsed = schemas[request.generator as FeedbackGenerator].safeParse(raw);
        if (!parsed.success) throw new WritingFeedbackProviderError("PROVIDER_OUTPUT_INVALID");
        return parsed.data;
      } catch (error) {
        const safe = sanitize(error, controller.signal);
        controller.abort();
        throw safe;
      }
    }));
    if (signal.aborted) throw new WritingFeedbackProviderError("PROVIDER_CANCELLED");
    const failure = settled.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failure) {
      // Report the originating failure, not a sibling's induced cancellation.
      const reasons = settled.flatMap(result => result.status === "rejected" ? [result.reason as WritingFeedbackProviderError] : []);
      throw reasons.find(reason => reason.code !== "PROVIDER_CANCELLED") ?? failure.reason;
    }
    const [feedback, correction, rubric] = settled.map(result => (result as PromiseFulfilledResult<unknown>).value);
    return Object.freeze({ feedback, correction, rubric }) as FeedbackBundle;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", forward);
  }
}

/**
 * Settle with the call, or reject as soon as the attempt aborts, so a transport that ignores its signal cannot
 * hold the attempt open. A late rejection of the abandoned call is consumed.
 */
function untilAborted<T>(call: Promise<T>, signal: AbortSignal): Promise<T> {
  call.catch(() => undefined);
  if (signal.aborted) return Promise.reject(new Error("aborted"));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new Error("aborted"));
    signal.addEventListener("abort", onAbort, { once: true });
    call.then(value => { signal.removeEventListener("abort", onAbort); resolve(value); },
      error => { signal.removeEventListener("abort", onAbort); reject(error); });
  });
}
