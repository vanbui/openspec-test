import assert from "node:assert/strict";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 20 (20-12; D-22): division and business-unit suggestions, at most eight distinct trimmed values in use,
 * case-folded and alphabetical, containing q: every request but another person's draft for a human Security Analyst,
 * and only the caller's own requests for anyone else, so no Requestor learns of another's request.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

async function suggest(query: string, identity?: string): Promise<{ status: number; data: unknown }> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: `/api/v1/request_field_suggestions?${query}`, identity: identity ?? harness.identities.analyst });
  const body = await response.json().catch(() => ({})) as { data?: unknown };
  return { status: response.status, data: body.data };
}

test("suggestions are distinct, trimmed, case-folded and alphabetical, scoped to the caller (Phase 20 D-22)", async () => {
  const harness = await harnessPromise;
  const make = (number: string, requestor: "owner" | "otherRequestor", division: string, requestStatus = "submitted") =>
    harness.createAssessmentRequestFixture({ requestNumber: number, title: `Suggestion ${number}`, requestStatus, requestor, division } as never);
  await make("SUGG-1", "owner", "Fiscal Planning");
  await make("SUGG-2", "otherRequestor", " fiscal planning ");
  await make("SUGG-3", "otherRequestor", "FISCAL PLANNING");
  await make("SUGG-4", "otherRequestor", "Fiscal Field Operations");
  await make("SUGG-5", "otherRequestor", "Fiscal Secret Draft", "draft");

  const bob = await suggest("field=division&q=fiscal");
  assert.equal(bob.status, 200, "SUGGEST_ANALYST_STATUS");
  assert.deepEqual(bob.data, ["Fiscal Field Operations", "Fiscal Planning"], "SUGGEST_ANALYST_VALUES");
  const jane = await suggest("field=division&q=fiscal", harness.identities.owner);
  assert.equal(jane.status, 200, "SUGGEST_REQUESTOR_STATUS");
  assert.deepEqual(jane.data, ["Fiscal Planning"], "SUGGEST_REQUESTOR_SEES_ANOTHERS_REQUEST");
  const maya = await suggest("field=division&q=fiscal", harness.identities.otherRequestor);
  assert.ok((maya.data as string[]).includes("Fiscal Secret Draft"), "SUGGEST_OWN_DRAFT_MISSING");

  for (const query of ["field=division&q=", `field=division&q=${"x".repeat(101)}`, "field=title&q=a", "field=division&q=a&x=1", "q=a"]) {
    assert.equal((await suggest(query)).status, 400, `SUGGEST_ACCEPTED_${query.slice(0, 40)}`);
  }
  assert.equal((await suggest("field=division&q=fiscal", harness.identities.serviceAnalystAgent)).status, 403, "SUGGEST_SERVICE_NOT_REFUSED");
  const many = await suggest("field=division&q=a");
  assert.ok(Array.isArray(many.data) && (many.data as string[]).length <= 8, "SUGGEST_MORE_THAN_EIGHT");
});

/*
 * 20-review BA-12 (D-22): past the 2,000-request scan bound the newest requests are read, so a value just introduced is
 * suggested. Last in the file: it adds 2,000 submitted requests.
 */
test("BA-12: past the scan bound a value on the newest request is still suggested (D-22)", async () => {
  const harness = await harnessPromise;
  await harness.seedReviewableRequestsDirectly(2_000, "SUGGSCAN");
  await harness.withBackendFixture(async (backend) => {
    const connection = (backend.db as unknown as { connection: (table: string) => { where: (column: string, operator: string, value: string) => { update: (row: Record<string, unknown>) => Promise<unknown> } } }).connection;
    await connection("csrm_assessment_requests").where("request_number", "like", "SUGGSCAN-%").update({ division: "Scanbound Established" });
  });
  await harness.createAssessmentRequestFixture({ requestNumber: "SUGGSCAN-NEWEST", title: "Suggestion newest", requestStatus: "submitted", requestor: "owner", division: "Scanbound Newest" } as never);
  const found = await suggest("field=division&q=scanbound");
  assert.equal(found.status, 200, "SUGGEST_SCAN_STATUS");
  assert.deepEqual(found.data, ["Scanbound Established", "Scanbound Newest"], "SUGGEST_SCAN_DROPS_THE_NEWEST");
});
