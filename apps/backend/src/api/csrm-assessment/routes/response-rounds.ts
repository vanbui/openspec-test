import type { Core } from "@strapi/strapi";

import { CSRM_RESPONSE_OPERATIONS } from "../operations";

/*
 * Phase 17 response rounds (D-09, D-12, D-64; docs/contract-gaps/phase-17-response-rounds.md "Rounds"): releasing an
 * assessment for response and closing its round live in their own router beside the assessment routes (the extra-router
 * shape of routes/risk-proposals.ts and Phase 19.1's routes/notifications.ts), on the shared idambox-keycloak bearer.
 * Both operations are human Security Analyst only: an API-only Function on role.security_analyst and
 * HUMAN_ANALYST_ONLY_OPERATIONS; the service then requires the request's assigned analyst.
 */
const policies = (operation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation } },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      // Before any parametrised sibling (research Pitfall 1): the close of round {n}.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/response_rounds/:roundNumber/close",
      handler: "api::csrm-assessment.csrm-assessment.closeResponseRound",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RESPONSE_OPERATIONS.closeResponseRound) },
    },
    {
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/response_rounds",
      handler: "api::csrm-assessment.csrm-assessment.openResponseRound",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_RESPONSE_OPERATIONS.openResponseRound) },
    },
  ],
};

export default config;
