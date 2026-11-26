/*
 * Phase 17.2 (D-02 items 1 to 5, D-20; docs/contract-gaps/phase-17.2-contest-points.md "Operations, Functions, Reasons
 * and Bounds"): the contest point operations, served from routes/contest-points.ts on the shared `idambox-keycloak`
 * bearer. They are the only way to reach CsrmContestPoint and CsrmContestEntry, which have no core router. Every literal
 * of function.contest_points.read_api and function.contest_points.raise_api is a member of
 * SERVICE_IDENTITY_REFUSED_OPERATIONS, and the answer (function.contest_points.answer_api) of
 * HUMAN_ANALYST_ONLY_OPERATIONS, each written there as a literal beside the handler it guards.
 */
export const CSRM_CONTEST_OPERATIONS = Object.freeze({
  /* 17.2-04 Task 1 (D-04, D-06): a participant raises a point in the open acceptance round (raise_api.api.01). */
  raise: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points",
  /* 17.2-04 Task 2 (D-05, D-16): the assessment's points with their counts by status (read_api.api.01). */
  list: "GET:/api/v1/risk_assessments/{assessmentId}/contest_points",
  /* 17.2-04 Task 2 (D-05, D-14, D-16): one point with its thread, snapshot, comparison and acts (read_api.api.02). */
  findOne: "GET:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}",
  /* 17.2-04 Task 2 (D-07): a reply on an open or answered point (read_api.api.03). */
  reply: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/replies",
  /* 17.2-04 Task 3 (D-08): a human Security Analyst's answer, changed or kept (answer_api.api.01). */
  answer: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/answers",
  /* 17.2-04 Task 4 (D-09): the raiser resolves an answered point (raise_api.api.02). */
  resolve: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/resolve",
  /* 17.2-04 Task 4 (D-06, D-09): the raiser withdraws a point, the raise's Undo included (raise_api.api.03). */
  withdraw: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/withdraw",
  /* 17.2-04 Task 4 (D-09): the raiser undoes their last resolution or withdrawal (raise_api.api.04). */
  undo: "POST:/api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}/undo",
} as const);
