import type { Core } from "@strapi/strapi";

import { CSRM_POST_RELEASE_OPERATIONS, CSRM_RISK_TRACKING_OPERATIONS } from "../operations";

/*
 * Phase 20 (D-02, D-03 item 2; form 8; ruling 6): the treatment acts on a released risk, in their own router beside the
 * Risk routes, outside the 20 route files lms's 02-07 counts. Every route names the shared idambox-keycloak strategy;
 * the policy requires function.risk_register.treatment_api, which role.requestor and role.security_analyst hold, and
 * the record rules (risk-people.ts) decide who may take each act.
 */
const policies = (operation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation } },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "PUT",
      path: "/v1/risks/:riskId/treatment/progress",
      handler: "api::csrm-risk.risk-tracking.setProgress",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TRACKING_OPERATIONS.setTreatmentProgress) },
    },
    {
      method: "POST",
      path: "/v1/risks/:riskId/treatment/notes",
      handler: "api::csrm-risk.risk-tracking.addNote",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TRACKING_OPERATIONS.addProgressNote) },
    },
    {
      method: "POST",
      path: "/v1/risks/:riskId/treatment/completion",
      handler: "api::csrm-risk.risk-tracking.complete",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TRACKING_OPERATIONS.completeTreatment) },
    },
    {
      method: "POST",
      path: "/v1/risks/:riskId/treatment/reopening",
      handler: "api::csrm-risk.risk-tracking.reopen",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TRACKING_OPERATIONS.reopenTreatment) },
    },
    {
      method: "PATCH",
      path: "/v1/risks/:riskId/treatment",
      handler: "api::csrm-risk.risk-tracking.change",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RISK_TRACKING_OPERATIONS.changeTreatment) },
    },
    // Phase 20 (20-08): the analyst acts and the decision review.
    {
      method: "POST",
      path: "/v1/risks/:riskId/close",
      handler: "api::csrm-risk.risk-tracking.close",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_POST_RELEASE_OPERATIONS.closeRisk) },
    },
    {
      method: "POST",
      path: "/v1/risks/:riskId/reopen",
      handler: "api::csrm-risk.risk-tracking.reopenRisk",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_POST_RELEASE_OPERATIONS.reopenRisk) },
    },
    {
      method: "POST",
      path: "/v1/risks/:riskId/residual_reviews",
      handler: "api::csrm-risk.risk-tracking.recordResidualReview",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_POST_RELEASE_OPERATIONS.recordResidualReview) },
    },
    {
      method: "PUT",
      path: "/v1/risks/:riskId/control_implementations/:controlImplementationId/delivery",
      handler: "api::csrm-risk.risk-tracking.recordControlDelivery",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_POST_RELEASE_OPERATIONS.recordControlDelivery) },
    },
    {
      method: "POST",
      path: "/v1/risks/:riskId/decision_reviews",
      handler: "api::csrm-risk.risk-tracking.reviewDecision",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_POST_RELEASE_OPERATIONS.reviewDecision) },
    },
  ],
};

export default config;
