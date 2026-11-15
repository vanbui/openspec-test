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
