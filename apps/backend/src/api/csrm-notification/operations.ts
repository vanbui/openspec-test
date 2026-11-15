/*
 * Phase 19.1 (D-02, D-03, D-35; docs/contract-gaps/phase-19.1-notifications.md "Operations, Function and Grants"): the
 * three notification operations, held by `function.notifications.notifications_api` (the Requestor and the Security
 * Analyst, never the Security Analyst Agent). They are the only way to reach CsrmNotification, which has no core router.
 * Each is a member of SERVICE_IDENTITY_REFUSED_OPERATIONS, written there as a literal beside the handler it guards.
 */
export const CSRM_NOTIFICATION_OPERATIONS = Object.freeze({
  list: "GET:/api/v1/notifications",
  summary: "GET:/api/v1/notifications/summary",
  mark: "POST:/api/v1/notifications/read",
} as const);
