import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { instant, personOf, relationId, RESPONSE_STATUSES } from "../src/api/csrm-assessment/services/response-stage-helpers";
import { RESPONSE_STATUSES as ROUND_RESPONSE_STATUSES } from "../src/api/csrm-assessment/services/round-responses";

/*
 * Phase 17.1 (17-REVIEW-DISPOSITION BR-10, carried; 17.1-PLAN-CHECK iteration 2, W1 and decision 8): the response stage's
 * helpers live once, in response-stage-helpers.ts. Each helper keeps every form a Phase 17 module read from its own copy,
 * so moving them changes no projection: relationId reads an id or a populated record, instant an ISO time, personOf a
 * populated person in both of today's forms, and RESPONSE_STATUSES the four statuses in order.
 */

test("relationId reads an id or a populated record's documentId, and nothing else (BR-10)", () => {
  assert.equal(relationId("doc-1"), "doc-1");
  assert.equal(relationId({ documentId: "doc-2", displayName: "Jane" }), "doc-2");
  for (const value of [null, undefined, "", "x".repeat(256), 7, [], {}, { documentId: "" }, { documentId: 3 }, ["doc-3"]]) {
    assert.equal(relationId(value), null, `RELATION_ID_READ_${JSON.stringify(value)}`);
  }
  assert.equal(relationId("x".repeat(255)), "x".repeat(255), "THE_ID_BOUND_IS_255");
});

test("instant reads a stored time as its ISO string, and an absent or unreadable one as null (BR-10)", () => {
  assert.equal(instant("2026-11-09T01:02:03.000Z"), "2026-11-09T01:02:03.000Z");
  assert.equal(instant("2026-11-09T03:02:03+02:00"), "2026-11-09T01:02:03.000Z");
  assert.equal(instant(new Date("2026-11-09T01:02:03.000Z")), "2026-11-09T01:02:03.000Z");
  for (const value of [null, undefined, "not a time", new Date(Number.NaN)]) assert.equal(instant(value), null, `INSTANT_READ_${String(value)}`);
});

test("personOf keeps both forms: no person without a string displayName by default, a blank name with blankName (BR-10)", () => {
  assert.deepEqual(personOf({ documentId: "user-1", displayName: "Bob Doe", email: "bob@example.test" }), { documentId: "user-1", displayName: "Bob Doe" });
  assert.deepEqual(personOf({ documentId: "user-1", displayName: "Bob Doe" }, { blankName: true }), { documentId: "user-1", displayName: "Bob Doe" });
  // The rounds' openedBy and closedBy form (response-rounds.ts): a record without a name is no person.
  assert.equal(personOf({ documentId: "user-1" }), null, "THE_STRICT_FORM_NAMED_A_NAMELESS_PERSON");
  assert.equal(personOf({ documentId: "user-1", displayName: null }), null);
  // The rounds read's form (round-responses.ts): a record without a name is the person with a blank one.
  assert.deepEqual(personOf({ documentId: "user-1" }, { blankName: true }), { documentId: "user-1", displayName: "" }, "THE_BLANK_FORM_DROPPED_THE_PERSON");
  for (const value of [null, undefined, "user-1", { displayName: "Bob" }, { documentId: "", displayName: "Bob" }]) {
    assert.equal(personOf(value), null, `PERSON_OF_${JSON.stringify(value)}`);
    assert.equal(personOf(value, { blankName: true }), null, `BLANK_PERSON_OF_${JSON.stringify(value)}`);
  }
});

test("RESPONSE_STATUSES are the four statuses in order, and round-responses.ts re-exports the same list (BR-10)", () => {
  assert.deepEqual([...RESPONSE_STATUSES], ["requested", "draft", "submitted", "not-submitted"]);
  assert.equal(ROUND_RESPONSE_STATUSES, RESPONSE_STATUSES, "ROUND_RESPONSES_HOLDS_A_COPY");
});

test("the three Phase 17 modules hold no copy of a shared helper (BR-10)", () => {
  const services = path.resolve(__dirname, "..", "..", "..", "src", "api", "csrm-assessment", "services");
  for (const file of ["response-rounds.ts", "round-responses.ts", "response-decisions.ts"]) {
    const source = readFileSync(path.join(services, file), "utf8");
    assert.doesNotMatch(source, /^function (relationId|instant|personOf)\(/mu, `A_HELPER_COPY_IN_${file}`);
    assert.doesNotMatch(source, /^(export )?const RESPONSE_STATUSES =/mu, `A_STATUS_LIST_COPY_IN_${file}`);
    assert.match(source, /from "\.\/response-stage-helpers";/u, `NO_SHARED_HELPERS_IMPORT_IN_${file}`);
  }
});
