export type LmsFeatures = Readonly<{ enabled: true; actions: readonly string[] }>;
export function parseFeatures(value: unknown): LmsFeatures | null {
  if (!value || typeof value !== "object" || !("data" in value)) return null;
  const data = value.data;
  if (!data || typeof data !== "object" || !("enabled" in data) || data.enabled !== true
    || !("actions" in data) || !Array.isArray(data.actions) || !data.actions.every(a => typeof a === "string")) return null;
  return { enabled: true, actions: data.actions };
}
export function canOffer(features: LmsFeatures | null, action: string): boolean {
  return features?.enabled === true && features.actions.includes(action);
}
/**
 * Strapi 5.51's admin fetch client throws `new FetchError(message, { data })` and then sets `fetchError.status`
 * (`@strapi/admin` `getFetchClient.mjs`), so the HTTP status is on the error and `response` holds only `{ data }`.
 */
const httpStatus = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599 ? value : undefined;
export function failureStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const direct = httpStatus((error as { status?: unknown }).status);
  if (direct !== undefined) return direct;
  const response = (error as { response?: unknown }).response;
  return response && typeof response === "object" ? httpStatus((response as { status?: unknown }).status) : undefined;
}
export function failureMessage(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const message = (error as { response?: { data?: { error?: { message?: unknown } } } }).response?.data?.error?.message;
  return typeof message === "string" && message.trim() ? message : undefined;
}
