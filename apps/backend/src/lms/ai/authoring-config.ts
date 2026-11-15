export type AuthoringAiConfig = Readonly<{ provider: "deterministic" | "openai-compatible"; model: string; temperature: number; requestTimeoutMs: number; baseURL?: string; apiKey?: string }>;
export type DocxConfig = AuthoringAiConfig;
export type DocxConfigResult = { status: "available"; config: AuthoringAiConfig } | { status: "unavailable" };
export type OmrConfigResult = DocxConfigResult;
/** LMS_AI_DOCX_* settings (ai.docx). Unset means deterministic; anything malformed means unavailable. */
export function parseDocxConfig(value: unknown): DocxConfigResult { return parseAuthoringAiConfig(value, "lms-docx-deterministic-v1"); }
/** LMS_AI_OMR_* settings (ai.omr), parsed by the same strict rules as the DOCX settings. */
export function parseOmrConfig(value: unknown): OmrConfigResult { return parseAuthoringAiConfig(value, "lms-omr-deterministic-v1"); }
function parseAuthoringAiConfig(value: unknown, deterministicModel: string): DocxConfigResult {
  try {
    if (value != null && (typeof value !== "object" || Array.isArray(value))) throw new Error();
    const raw = (value ?? {}) as Record<string, unknown>;
    const text = (key: string, fallback = "") => {
      const value = raw[key];
      if (value == null || value === "") return fallback;
      if (typeof value !== "string" || value !== value.trim() || !value) throw new Error();
      return value;
    };
    const provider = text("provider", "deterministic");
    if (provider !== "deterministic" && provider !== "openai-compatible") throw new Error();
    const number = (key: string, fallback: string, min: number, max: number, whole = false) => {
      const raw = text(key, fallback);
      if (!/^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(raw)) throw new Error();
      const value = Number(raw);
      if (!Number.isFinite(value) || value < min || value > max || (whole && !Number.isInteger(value))) throw new Error();
      return value;
    };
    const model = text("model", provider === "deterministic" ? deterministicModel : "");
    const temperature = number("temperature", "0", 0, 1);
    const requestTimeoutMs = number("requestTimeoutMs", "20000", 1000, 120000, true);
    const baseURL = text("baseURL");
    const apiKey = text("apiKey");
    if (baseURL) {
      const url = new URL(baseURL);
      const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if ((url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) || url.username || url.password || baseURL.includes("?") || baseURL.includes("#")) throw new Error();
    }
    if (provider !== "deterministic" && (!model || !baseURL || !apiKey)) throw new Error();
    return { status: "available", config: Object.freeze({ provider, model, temperature, requestTimeoutMs, ...(provider === "deterministic" ? {} : { baseURL, apiKey }) }) };
  } catch { return { status: "unavailable" }; }
}
