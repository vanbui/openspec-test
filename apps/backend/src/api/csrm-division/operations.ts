/*
 * Phase 22 (22-10; D-02, D-03 group 2, D-19; docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md): the
 * division and business unit lists, served by routes/request-lists.ts. The list operations are held by
 * `function.configuration.request_lists_api` (role.admin only), each a literal in ADMIN_ONLY_OPERATIONS, so the service
 * identity is refused whatever it holds; they are the only way to write CsrmDivision and CsrmBusinessUnit, which have no
 * core router. The request form's metadata (`function.risk_assessment_requests.new_request.api.01`) is the exception: it
 * is the Requestor birthright's, so every active user reads the lists through it.
 */
export const CSRM_REQUEST_LIST_OPERATIONS = Object.freeze({
  listDivisions: "GET:/api/v1/divisions",
  createDivision: "POST:/api/v1/divisions",
  updateDivision: "PATCH:/api/v1/divisions/{divisionId}",
  retireDivision: "POST:/api/v1/divisions/{divisionId}/retire",
  reinstateDivision: "POST:/api/v1/divisions/{divisionId}/reinstate",
  createBusinessUnit: "POST:/api/v1/divisions/{divisionId}/business_units",
  updateBusinessUnit: "PATCH:/api/v1/business_units/{businessUnitId}",
  retireBusinessUnit: "POST:/api/v1/business_units/{businessUnitId}/retire",
  reinstateBusinessUnit: "POST:/api/v1/business_units/{businessUnitId}/reinstate",
  getRequestFormMetadata: "GET:/api/v1/assessment_requests/form_metadata",
} as const);
