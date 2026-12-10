import type { Core } from "@strapi/strapi";

import { CSRM_MANUAL_START_OPERATIONS } from "../operations";

/*
 * Phase 22 (22-14; G-20; D-22; ruling 6; C-B2): the starts without AI, in their own router outside the route files lms's
 * 02-07 counts, so its settings count stays as it was. Every route names the shared idambox-keycloak strategy, the
 * application guard and the authorization policy with the record scope generation's own route takes: Strapi refuses
 * every caller without function.generation.manual_start_api, the service identity included, on the resolved IdamBox
 * User before any record is read, never on the auth mode. The handler then holds the start to the request's assigned
 * analyst.
 */
const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "POST",
      path: "/v1/assessment_requests/:requestId/start_questionnaire_without_ai",
      handler: "api::csrm-questionnaire.manual-start.startQuestionnaire",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          "global::csrm-app-enabled",
          { name: "global::csrm-authorization", config: { operation: CSRM_MANUAL_START_OPERATIONS.startQuestionnaireWithoutAi, requireRequestOwnership: true } },
        ],
      },
    },
    {
      method: "POST",
      path: "/v1/questionnaires/:questionnaireId/start_assessment_without_ai",
      handler: "api::csrm-questionnaire.manual-start.startAssessment",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          "global::csrm-app-enabled",
          { name: "global::csrm-authorization", config: { operation: CSRM_MANUAL_START_OPERATIONS.startAssessmentWithoutAi, requireQuestionnaireOwnership: true } },
        ],
      },
    },
  ],
};

export default config;
