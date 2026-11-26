import assert from "node:assert/strict";
import test from "node:test";

import { latestFieldChangeAuthors } from "../src/api/csrm-risk-history-event/services/risk-history";

/*
 * 18-REVIEW BB-05: the conflict list's who and when is a narrative read inside the assessment's lock, so it is bounded:
 * the author scan stops after ten pages of history, and an author it did not find reads as unknown (absent, so null).
 */

type Json = Record<string, unknown>;

test("the author scan reads at most ten pages of a risk's history inside the lock, then gives up (BB-05)", async () => {
  let pages = 0;
  const rows = Array.from({ length: 100 }, (_, index) => ({
    occurredAt: "2026-11-22T00:00:00.000Z",
    changes: { schemaVersion: 1, fields: [{ field: "comments", from: null, to: `note ${index}` }] },
    actor: { documentId: "user-1" },
    risk: { documentId: "risk-1" },
  }));
  const strapi = {
    documents: (uid: string) => ({
      findMany: async (_query: Json) => {
        if (uid !== "api::csrm-risk-history-event.csrm-risk-history-event") return [];
        pages += 1;
        if (pages > 50) throw new Error("UNBOUNDED_SCAN");
        return rows;
      },
    }),
  };
  const authors = await latestFieldChangeAuthors(strapi, { cells: [{ riskId: "risk-1", field: "riskStatement" }] });
  assert.equal(pages, 10, "THE_SCAN_IS_NOT_CAPPED_AT_TEN_PAGES");
  assert.equal(authors.get("risk-1")?.get("riskStatement"), undefined, "AN_UNFOUND_AUTHOR_WAS_INVENTED");
});
