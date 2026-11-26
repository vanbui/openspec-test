export const APPROVE_ACTION = "admin::lms.enrolment.approve";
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
export function canApprove(model: string, documentId: string | undefined, status: unknown, features: LmsFeatures | null): boolean {
  return model === "api::lms-enrolment.lms-enrolment" && !!documentId && status === "PENDING" && canOffer(features, APPROVE_ACTION);
}
export type ApprovalState = "idle" | "confirm" | "saving" | "success" | "resolution" | "failure";
export function approvalOutcome(status: number): ApprovalState { return status >= 200 && status < 300 ? "success" : status === 409 ? "resolution" : "failure"; }
export function approvalMessage(state: ApprovalState): string {
  if (state === "success") return "Enrolment approved. The learner can sign in with their Student access.";
  if (state === "resolution") return "This enrolment needs administrator resolution. Check the existing identity and enrolment state before trying again.";
  if (state === "failure") return "Approval could not be completed. Check the enrolment before trying again.";
  return "Approve this pending enrolment and create or link the learner identity.";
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
/** The confirm dialog opens only from idle; closing it leaves saving and the outcomes untouched (one POST per confirmation). */
export function approvalDialogState(current: ApprovalState, open: boolean): ApprovalState {
  if (open) return current === "idle" ? "confirm" : current;
  return current === "confirm" ? "idle" : current;
}

/** Amendment 1: what the approval did about the learner's password-setup email. */
export type PasswordSetupOutcome = "sent" | "failed" | "not-configured";
export function parsePasswordSetup(value: unknown): PasswordSetupOutcome | undefined {
  const outcome = value && typeof value === "object" ? (value as { data?: { passwordSetup?: unknown } }).data?.passwordSetup : undefined;
  return outcome === "sent" || outcome === "failed" || outcome === "not-configured" ? outcome : undefined;
}
export function approvalSuccessMessage(outcome: PasswordSetupOutcome | undefined): string {
  if (outcome === "sent") return "Approved. A password setup email was sent.";
  if (outcome === "failed") return "Approved, but the password setup email could not be sent. Use Resend password email.";
  if (outcome === "not-configured") return "Enrolment approved. No password setup email is sent in this environment.";
  return approvalMessage("success");
}
export function canResendPasswordSetup(model: string, documentId: string | undefined, status: unknown, features: LmsFeatures | null): boolean {
  return model === "api::lms-enrolment.lms-enrolment" && !!documentId && status === "APPROVED" && canOffer(features, APPROVE_ACTION);
}
export function resendMessage(outcome: PasswordSetupOutcome): string {
  if (outcome === "sent") return "A password setup email was sent.";
  if (outcome === "failed") return "The password setup email could not be sent. Try again in a minute.";
  return "No password setup email is sent in this environment.";
}
