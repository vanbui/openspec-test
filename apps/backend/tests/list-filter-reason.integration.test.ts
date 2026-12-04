import assert from "node:assert/strict";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 21 (D-03 item 7; 21-PLAN-CHECK ruling 13, F-B13; docs/contract-gaps/phase-21-stage-history.md, "Report Keys,
 * Drill-downs, Filters and Reasons"): one refusal shape per list. Every 400 of the Risk Register's query and of the review
 * queue's query names 400 LIST_FILTER_INVALID, an unknown key as well as an unknown value. The two exports keep their
 * reasonless 400s, as their published descriptions say ("No reason is named.").
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;

async function refusalOf(path: string): Promise<{ status: number; reason: unknown }> {
  const harness = await harnessPromise;
  const response = await harness.request({ path, identity: harness.identities.analyst });
  const body = await response.json() as { data?: unknown; error?: { details?: Json } };
  return { status: response.status, reason: body.error?.details?.reason };
}

const REGISTER_REFUSALS = [
  "inherentRating=Extreme",
  "residualRating=None",
  "dueState=due_soon",
  "mitigationStatus=Any",
  "unknownFilter=1",
  "sort=nope:asc",
  "pageSize=1000",
] as const;

const QUEUE_REFUSALS = [
  "filters[queue]=nope",
  "filters[requestStatus]=nope",
  "filters[unknown]=1",
  "unknownKey=1",
  "sort=nope:asc",
  "pagination[pageSize]=1000",
] as const;

test("every Risk Register query refusal is 400 LIST_FILTER_INVALID, for an unknown value and an unknown key (ruling 13)", async () => {
  for (const query of REGISTER_REFUSALS) {
    const refusal = await refusalOf(`/api/v1/risks?${query}`);
    assert.deepEqual(refusal, { status: 400, reason: "LIST_FILTER_INVALID" }, `REGISTER_${query}`);
  }
});

test("every review queue query refusal is 400 LIST_FILTER_INVALID, for an unknown value and an unknown key (ruling 13)", async () => {
  for (const query of QUEUE_REFUSALS) {
    const refusal = await refusalOf(`/api/v1/assessment_requests?${query}`);
    assert.deepEqual(refusal, { status: 400, reason: "LIST_FILTER_INVALID" }, `QUEUE_${query}`);
  }
});

test("the two list exports refuse the same queries with no reason, as their published 400s say (ruling 13)", async () => {
  for (const query of ["inherentRating=Extreme", "unknownFilter=1"]) {
    const refusal = await refusalOf(`/api/v1/risks/export?format=csv&${query}`);
    assert.deepEqual(refusal, { status: 400, reason: undefined }, `REGISTER_EXPORT_${query}`);
  }
  for (const query of ["filters[queue]=nope", "filters[unknown]=1"]) {
    const refusal = await refusalOf(`/api/v1/assessment_requests/export?format=csv&${query}`);
    assert.deepEqual(refusal, { status: 400, reason: undefined }, `QUEUE_EXPORT_${query}`);
  }
});
