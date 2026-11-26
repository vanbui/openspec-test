import assert from "node:assert/strict";
import test from "node:test";

import riskTableController from "../src/api/csrm-assessment/controllers/risk-table";

/*
 * 18-REVIEW BB-04 (defence in depth, as the saved views' controller does, 18-10 decision 10): the bulk save and the
 * import commit are human-only by grant (HUMAN_ANALYST_ONLY_OPERATIONS), and the handler itself re-reads the policy's
 * fact. A caller the policy admitted without `csrmAuthorization.humanAnalyst === true` is refused 403 before the body
 * is read and before any Strapi call, in the policy's own sentence.
 */

type Json = Record<string, unknown>;
const SENTENCE = "CSRM risk table changes require a human Security Analyst.";

function ctx(humanAnalyst: boolean | undefined): { context: Json; answered: Array<[string, string]> } {
  const answered: Array<[string, string]> = [];
  const answer = (kind: string) => (message: string) => { answered.push([kind, message]); return { kind, message }; };
  const context: Json = {
    params: { assessmentId: "assessment-1", table: "risks" },
    query: {},
    request: { body: { updates: "not a change set" }, files: {} },
    state: {
      idamboxUser: { documentId: "user-1" },
      csrmAuthorization: { assessmentRequestActor: "analyst", ...(humanAnalyst === undefined ? {} : { humanAnalyst }) },
    },
    badRequest: answer("badRequest"),
    forbidden: answer("forbidden"),
    notFound: answer("notFound"),
    conflict: answer("conflict"),
  };
  return { context, answered };
}

test("the bulk save and the import commit refuse a caller the policy did not admit as a human analyst, before the body is read (BB-04)", async () => {
  for (const human of [false, undefined]) {
    for (const [label, handler] of [["SAVE", riskTableController.saveRiskChanges], ["COMMIT", riskTableController.commitRiskImport]] as const) {
      const { context, answered } = ctx(human);
      await handler(context);
      assert.deepEqual(answered, [["forbidden", SENTENCE]], `${label}_${String(human)}_NOT_REFUSED_AS_NOT_HUMAN`);
    }
  }
});
