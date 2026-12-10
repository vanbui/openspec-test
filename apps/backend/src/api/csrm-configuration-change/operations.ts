/*
 * Phase 22 (22-12; D-02, D-07, D-12, D-03 groups 5 and 6; docs/contract-gaps/phase-22-admin-role-and-access-review.md
 * "Role Holders and Their Export"): the access review operations, served by routes/access-review.ts. Each is held by an
 * Admin-only API Function (`function.access_review.role_holders_api`, `function.access_review.change_log_api`; role.admin
 * only) and is a literal in ADMIN_ONLY_OPERATIONS, so the service identity is refused whatever it holds. They only read:
 * nothing in CSRM assigns, removes or changes a role or an account (08 D-36).
 */
export const CSRM_ACCESS_REVIEW_OPERATIONS = Object.freeze({
  listRoleHolders: "GET:/api/v1/role_holders",
  listConfigurationChanges: "GET:/api/v1/configuration_changes",
  exportRoleHolders: "GET:/api/v1/role_holders/export",
  exportConfigurationChanges: "GET:/api/v1/configuration_changes/export",
} as const);
