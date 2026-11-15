import { createHash } from "node:crypto";
import { FEEDBACK_GENERATORS, FEEDBACK_LIMITS, feedbackLimits, type FeedbackGenerator, type FeedbackLimits } from "./feedback-schemas";

/**
 * Writing-feedback configuration (approved record lms-writing-feedback-provider.md). Raw values come only from
 * `ai.writingFeedback` (LMS_AI_WRITING_*); CSRM settings are never read as fallbacks. Anything malformed makes
 * writing feedback unavailable; nothing falls back to a remote provider.
 */
export type WritingProviderMode = "deterministic" | "openai-compatible";
export type WritingGeneratorConfig = Readonly<{ model: string; temperature: number; maxOutputTokens: number }>;
export type WritingFeedbackConfig = Readonly<{
  provider: WritingProviderMode;
  /** Remote only. */
  baseURL?: string;
  /** Remote only; server-side, never part of the digest. */
  apiKey?: string;
  /** Remote only: explicit supported capacity. */
  contextWindowTokens?: number;
  requestTimeoutMs: number;
  limits: FeedbackLimits;
  generators: Readonly<Record<FeedbackGenerator, WritingGeneratorConfig>>;
  /** Fixed writing policy: never configurable. */
  structuredOutputMode: true;
  reasoningEffort: "";
  completionTranscriptDiagnostics: false;
  /** SHA-256 over the non-secret configuration: provider, endpoint, capacity, timeout, limits and generators. */
  digest: string;
}>;
export type WritingFeedbackConfigResult =
  | { status: "available"; config: WritingFeedbackConfig }
  | { status: "unavailable"; reason: "invalid-config" | "deadline-does-not-fit" };

/** Time kept after the provider deadline for validation and the atomic completion write. */
export const WRITING_COMPLETION_ALLOWANCE_MS = 5_000;
/** The writing handler's own attempt budget; the runner uses min(runner.attemptMs, handler.attemptMs). */
export const WRITING_HANDLER_ATTEMPT_MS = 30_000;
export const DETERMINISTIC_WRITING_MODELS: Readonly<Record<FeedbackGenerator, string>> = Object.freeze({
  feedback: "lms-writing-deterministic-feedback-v1",
  correction: "lms-writing-deterministic-correction-v1",
  rubric: "lms-writing-deterministic-rubric-v1",
});
const OUTPUT_TOKEN_CEILINGS: Readonly<Record<FeedbackGenerator, number>> = Object.freeze({ feedback: 2_000, correction: 8_000, rubric: 2_000 });
const MAX_CONTEXT_WINDOW_TOKENS = 1_000_000;

class ConfigFault extends Error {}
const fault = (): never => { throw new ConfigFault("invalid writing feedback configuration"); };

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? value as Raw : {});

/** Absent or empty means unset; anything else must be a well-formed string (no surrounding whitespace). */
function text(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !value.trim() || value !== value.trim()) return fault();
  return value;
}
function integer(value: unknown, fallback: number, min: number, max: number): number {
  const raw = text(value);
  if (raw === undefined) return fallback;
  if (!/^(0|[1-9][0-9]*)$/.test(raw)) return fault();
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : fault();
}
function temperature(value: unknown): number {
  const raw = text(value);
  if (raw === undefined) return 0;
  if (!/^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(raw)) return fault();
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 2 ? parsed : fault();
}
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
function endpoint(value: unknown): { baseURL: string; loopback: boolean } {
  const raw = text(value) ?? fault();
  let url: URL;
  try { url = new URL(raw); } catch { return fault(); }
  const loopback = LOOPBACK.has(url.hostname);
  if (!["https:", "http:"].includes(url.protocol) || (url.protocol === "http:" && !loopback)
    || url.username || url.password || url.search || url.hash || raw.includes("?") || raw.includes("#")) return fault();
  return { baseURL: raw, loopback };
}

/** Validates the provider deadline plus settlement allowance against the effective attempt and lease. */
export function writingDeadlineFits(requestTimeoutMs: number, runner: { attemptMs: number; leaseMs: number }): boolean {
  const attemptMs = Math.min(runner.attemptMs, WRITING_HANDLER_ATTEMPT_MS);
  return requestTimeoutMs + WRITING_COMPLETION_ALLOWANCE_MS <= attemptMs && attemptMs < runner.leaseMs;
}

/** Parse and freeze the writing configuration once per instance, before any admission. */
export function parseWritingFeedbackConfig(rawValue: unknown, runner: { attemptMs: number; leaseMs: number }): WritingFeedbackConfigResult {
  try {
    const raw = record(rawValue);
    const providerText = text(raw.provider);
    if (providerText !== undefined && providerText !== "deterministic" && providerText !== "openai-compatible") return fault();
    const provider: WritingProviderMode = providerText ?? "deterministic";
    const remote = provider === "openai-compatible";

    const requestTimeoutMs = integer(raw.requestTimeoutMs, 20_000, 100, 20_000);
    const limits = feedbackLimits({
      ...FEEDBACK_LIMITS,
      maxStudentChars: integer(raw.maxStudentChars, FEEDBACK_LIMITS.maxStudentChars, 1, FEEDBACK_LIMITS.maxStudentChars),
      maxAssembledPromptChars: integer(raw.maxAssembledPromptChars, FEEDBACK_LIMITS.maxAssembledPromptChars, 1, FEEDBACK_LIMITS.maxAssembledPromptChars),
      maxFeedbackChars: integer(raw.maxFeedbackChars, FEEDBACK_LIMITS.maxFeedbackChars, 1, FEEDBACK_LIMITS.maxFeedbackChars),
      maxCorrectionChars: integer(raw.maxCorrectionChars, FEEDBACK_LIMITS.maxCorrectionChars, 1, FEEDBACK_LIMITS.maxCorrectionChars),
      maxCriteria: integer(raw.maxCriteria, FEEDBACK_LIMITS.maxCriteria, 1, FEEDBACK_LIMITS.maxCriteria),
      maxResponseBytes: integer(raw.maxResponseBytes, FEEDBACK_LIMITS.maxResponseBytes, 1, FEEDBACK_LIMITS.maxResponseBytes),
    });
    const generators = Object.fromEntries(FEEDBACK_GENERATORS.map(generator => {
      const values = record(raw[generator]);
      const model = text(values.model) ?? (remote ? fault() : DETERMINISTIC_WRITING_MODELS[generator]);
      return [generator, Object.freeze({
        model,
        temperature: temperature(values.temperature),
        maxOutputTokens: integer(values.maxOutputTokens, OUTPUT_TOKEN_CEILINGS[generator], 1, OUTPUT_TOKEN_CEILINGS[generator]),
      })];
    })) as Record<FeedbackGenerator, WritingGeneratorConfig>;

    let remoteSettings: { baseURL: string; apiKey: string; contextWindowTokens: number } | undefined;
    if (remote) {
      const { baseURL, loopback } = endpoint(raw.baseURL);
      const apiKey = typeof raw.apiKey === "string" ? raw.apiKey : raw.apiKey === undefined || raw.apiKey === null ? "" : fault();
      // An empty key is allowed only for a deliberately configured local compatible service.
      if (!apiKey && !loopback) return fault();
      if (apiKey && apiKey !== apiKey.trim()) return fault();
      const contextWindowTokens = integer(raw.contextWindowTokens, 0, 1, MAX_CONTEXT_WINDOW_TOKENS);
      if (contextWindowTokens === 0) return fault();
      remoteSettings = { baseURL, apiKey, contextWindowTokens };
    }
    if (!writingDeadlineFits(requestTimeoutMs, runner)) return { status: "unavailable", reason: "deadline-does-not-fit" };

    const nonSecret = {
      provider, baseURL: remoteSettings?.baseURL ?? null, contextWindowTokens: remoteSettings?.contextWindowTokens ?? null,
      requestTimeoutMs, limits, generators, structuredOutputMode: true, reasoningEffort: "",
    };
    const digest = createHash("sha256").update(JSON.stringify(nonSecret), "utf8").digest("hex");
    return {
      status: "available",
      config: Object.freeze({
        provider,
        ...(remoteSettings ?? {}),
        requestTimeoutMs,
        limits,
        generators: Object.freeze(generators),
        structuredOutputMode: true,
        reasoningEffort: "",
        completionTranscriptDiagnostics: false,
        digest,
      }),
    };
  } catch (error) {
    if (error instanceof ConfigFault || (error instanceof Error && error.name === "ZodError")) return { status: "unavailable", reason: "invalid-config" };
    throw error;
  }
}
