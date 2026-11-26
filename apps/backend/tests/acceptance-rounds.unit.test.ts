import assert from "node:assert/strict";
import test from "node:test";

import { loadDecisionRows } from "../src/api/csrm-assessment/services/acceptance-rounds";

/*
 * Phase 17.1 code review BW-05: every rule that reads an assessment's decision rows (submission's voids, allowedActFor,
 * the cached state, release-and-close readiness and the release-time mapping) decides on the whole history. The read is
 * bounded, so a history at the bound must fail closed (the act's transaction rolls back) rather than silently drop the
 * newest rows, which would let a voided or superseded act read as standing.
 */

type Query = { limit?: unknown; sort?: unknown; filters?: unknown };

function stubbed(rowsFor: (limit: number) => number): { strapi: { documents: (uid: string) => unknown }; queries: Query[] } {
  const queries: Query[] = [];
  const strapi = {
    documents: (uid: string) => {
      assert.equal(uid, "api::csrm-risk-decision.csrm-risk-decision", "THE_READ_IS_NOT_OF_DECISION_ROWS");
      return {
        findMany: async (query: Query) => {
          queries.push(query);
          assert.equal(typeof query.limit, "number", "THE_READ_IS_UNBOUNDED");
          const count = rowsFor(query.limit as number);
          return Array.from({ length: count }, (_, index) => ({ documentId: `row-${index}` }));
        },
      };
    },
  };
  return { strapi, queries };
}

test("loadDecisionRows fails closed when the history reaches its read bound, instead of dropping the newest rows (BW-05)", async () => {
  const { strapi } = stubbed((limit) => limit);
  await assert.rejects(() => loadDecisionRows(strapi, "assessment-1"), /decision rows/i, "A_HISTORY_AT_THE_BOUND_WAS_RETURNED_TRUNCATED");
});

test("loadDecisionRows returns a history under its read bound whole, oldest first by the server's act time (BW-05)", async () => {
  const { strapi, queries } = stubbed((limit) => limit - 1);
  const rows = await loadDecisionRows(strapi, "assessment-1");
  assert.equal(queries.length, 1, "ONE_READ");
  assert.equal(rows.length, (queries[0].limit as number) - 1, "A_HISTORY_UNDER_THE_BOUND_WAS_CUT");
  assert.deepEqual(queries[0].sort, ["recordedAt:asc", "id:asc"], "THE_ORDER_CHANGED");
  assert.deepEqual(queries[0].filters, { assessment: { documentId: { $eq: "assessment-1" } } }, "THE_READ_IS_NOT_THE_ASSESSMENT'S");
});
