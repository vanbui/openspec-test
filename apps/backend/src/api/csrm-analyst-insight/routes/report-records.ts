import type { Core } from "@strapi/strapi";

import { CSRM_ANALYST_INSIGHT_OPERATIONS } from "../operations";

/*
 * Phase 21 (21-09; D-02, D-03 item 2, D-26; 21-PLAN-CHECK rulings 5 and 6): GET /api/v1/reports/{reportKey}/records, the
 * records behind a report figure. It is granted to the human Security Analyst only, through its own API-only Function
 * (function.reports.records_api); the policy refuses any automation identity and sets the analyst insight scope, with
 * each underlying read the report key needs, before the controller reads the key or the query. The route lives in a
 * file of its own, so the route files lms counts are unchanged.
 */
const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET",
      path: "/v1/reports/:reportKey/records",
      handler: "api::csrm-analyst-insight.reports.records",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          "global::csrm-app-enabled",
          { name: "global::csrm-authorization", config: { operation: CSRM_ANALYST_INSIGHT_OPERATIONS.listReportRecords, requireAnalystInsightScope: true } },
        ],
      },
    },
  ],
};

export default config;
