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

/*
 * Phase 22 (22-13; D-20, D-03 group 7, D-02; docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md "Shared View
 * Governance"): the Admin's governance of the analysts' shared register views, served by routes/shared-view-governance.ts
 * and held by `function.saved_views.governance_api` (role.admin only). Each is a literal in ADMIN_ONLY_OPERATIONS, so the
 * service identity is refused whatever it holds. They act on definitions' metadata only; sharing stays the owner's act
 * through the four operations above (18 D-09).
 */
export const CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS = Object.freeze({
  listSharedViews: "GET:/api/v1/shared_views",
  renameSharedView: "PATCH:/api/v1/shared_views/{viewId}",
  unshareSharedView: "POST:/api/v1/shared_views/{viewId}/unshare",
  restoreSharedViewSharing: "POST:/api/v1/shared_views/{viewId}/restore_sharing",
  transferSharedView: "POST:/api/v1/shared_views/{viewId}/transfer",
} as const);
