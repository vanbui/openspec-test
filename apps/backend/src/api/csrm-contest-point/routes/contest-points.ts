import type { Core } from "@strapi/strapi";

import { CSRM_CONTEST_OPERATIONS } from "../operations";

/*
 * Phase 17.2 (D-02 items 1 to 5, D-20; docs/contract-gaps/phase-17.2-contest-points.md "Operations, Functions, Reasons
 * and Bounds"): the contest point operations, in their own standalone router. CsrmContestPoint and CsrmContestEntry have
 * no core router, controller or service, so nothing else reaches either type. Each route selects the shared user
 * bearer by name, so it always resolves an IdamBox User, and runs the CSRM composite policy with its operation.
 */
const policies = (operation: string) => [
  "global::csrm-app-enabled",
  { name: "global::csrm-authorization", config: { operation } },
];

const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      // 17.2-04 (D-05, D-16): the participants and human Security Analysts list the points.
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/contest_points",
      handler: "api::csrm-contest-point.contest-point.list",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONTEST_OPERATIONS.list) },
    },
    {
      // 17.2-04 (D-04, D-06): a participant raises a point in the open acceptance round.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/contest_points",
      handler: "api::csrm-contest-point.contest-point.raise",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONTEST_OPERATIONS.raise) },
    },
    {
      // 17.2-04 (D-05, D-14, D-16): one point with its thread, snapshot, comparison and the viewer's acts.
      method: "GET",
      path: "/v1/risk_assessments/:assessmentId/contest_points/:pointNumber",
      handler: "api::csrm-contest-point.contest-point.findOne",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONTEST_OPERATIONS.findOne) },
    },
    {
      // 17.2-04 (D-07): a reply by a participant or a human Security Analyst.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/contest_points/:pointNumber/replies",
      handler: "api::csrm-contest-point.contest-point.reply",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONTEST_OPERATIONS.reply) },
    },
    {
      // 17.2-04 (D-08): a human Security Analyst's answer, changed or kept.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/contest_points/:pointNumber/answers",
      handler: "api::csrm-contest-point.contest-point.answer",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONTEST_OPERATIONS.answer) },
    },
    {
      // 17.2-04 (D-09): the raiser resolves an answered point.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/contest_points/:pointNumber/resolve",
      handler: "api::csrm-contest-point.contest-point.resolve",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONTEST_OPERATIONS.resolve) },
    },
    {
      // 17.2-04 (D-06, D-09): the raiser withdraws a point, the raise's Undo included.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/contest_points/:pointNumber/withdraw",
      handler: "api::csrm-contest-point.contest-point.withdraw",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONTEST_OPERATIONS.withdraw) },
    },
    {
      // 17.2-04 (D-09): the raiser undoes their last resolution or withdrawal.
      method: "POST",
      path: "/v1/risk_assessments/:assessmentId/contest_points/:pointNumber/undo",
      handler: "api::csrm-contest-point.contest-point.undo",
      config: { auth: { strategies: ["idambox-keycloak"] }, policies: policies(CSRM_CONTEST_OPERATIONS.undo) },
    },
  ],
};

export default config;
