/*
 * Phase 18 (D-09, D-25; docs/contract-gaps/phase-18-saved-views.md "Operations, Grants and Ownership"): the four
 * saved-view operations, held by `function.saved_views.manage_api` (role.security_analyst only, never the Security
 * Analyst Agent or the Requestor birthright). They are the only way to reach CsrmSavedView, which has no core router.
 * Each is a literal in HUMAN_ANALYST_ONLY_OPERATIONS, so automation is refused again whatever it holds.
 */
export const CSRM_SAVED_VIEW_OPERATIONS = Object.freeze({
  listSavedViews: "GET:/api/v1/saved_views",
  createSavedView: "POST:/api/v1/saved_views",
  updateSavedView: "PATCH:/api/v1/saved_views/{viewId}",
  deleteSavedView: "DELETE:/api/v1/saved_views/{viewId}",
} as const);
