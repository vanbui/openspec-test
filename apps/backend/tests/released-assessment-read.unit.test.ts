import assert from "node:assert/strict";
import test from "node:test";

import { RELEASED_REQUEST_STATUSES } from "../src/api/csrm-assessment-request/services/collection-scope";
import {
  PARTICIPATION_POPULATE,
  RELEASED_ASSESSMENT_FILTERS,
  RELEASED_OWNING_REQUEST_STATUSES,
  RELEASED_ASSESSMENT_POPULATE,
  findReadableAssessment,
  findReadableReleasedAssessment,
  isReadableReleasedAssessment,
  isReleasedAssessment,
  type AssessmentViewer,
} from "../src/api/csrm-assessment/services/released-assessment-read";

/*
 * Phase 19 D-14 (19-10): one module decides who may read an assessment. Phase 17 (D-22, D-23, D-29, D-30) splits it in
 * place into "readable now" (the participant rule of assessment-participation.ts, opened by the gate fact) and
 * "released" (the complete release fact on an approved request). Phase 17.1 widens both here alone, so these cases are
 * the contract it widens from.
 */

type Json = Record<string, unknown>;

const JANE = "jane-document-id";
const OWNER = "risk-owner-document-id";
const MAYA = "other-requestor-document-id";
const jane: AssessmentViewer = { kind: "participant", documentId: JANE };
const owner: AssessmentViewer = { kind: "participant", documentId: OWNER };
const maya: AssessmentViewer = { kind: "participant", documentId: MAYA };
const analyst: AssessmentViewer = { kind: "analyst" };
const GATE = "2026-11-06T01:00:00.000Z";

function released(overrides: Json = {}, request: Json = {}): Json {
  return {
    documentId: "assessment-1",
    assessmentNumber: "ASM-2026-000001",
    assessmentStatus: "approved",
    approvalDate: "2026-08-30T00:00:00.000Z",
    assessmentDate: "2026-08-30T00:00:00.000Z",
    approvedBy: { documentId: "bob-document-id", displayName: "Bob" },
    sharedWithParticipantsAt: null,
    risks: [
      { documentId: "risk-1", withdrawnAt: null, riskOwner: { documentId: OWNER } },
      { documentId: "risk-2", withdrawnAt: "2026-10-01T00:00:00.000Z", riskOwner: { documentId: MAYA } },
    ],
    assessmentRequest: { documentId: "request-1", requestStatus: "approved", requestor: { documentId: JANE }, ...request },
    ...overrides,
  };
}

/** An assessment shared with its participants and not yet released. */
function shared(overrides: Json = {}): Json {
  return released({ assessmentStatus: "in-review", approvalDate: null, assessmentDate: null, approvedBy: null, sharedWithParticipantsAt: GATE, ...overrides }, { requestStatus: "under-review" });
}

function reading(document: Json | null, queries: Json[] = []) {
  return {
    findOne: async (query: Json) => {
      queries.push(query);
      return document;
    },
  };
}

function rounds(open: number, queries: Json[] = []) {
  return {
    count: async (query: Json) => {
      queries.push(query);
      return open;
    },
  };
}

test("isReleasedAssessment is the released half alone: the complete release fact on an approved or (Phase 17.1, D-45) closed request", () => {
  assert.equal(isReleasedAssessment(released()), true, "COMPLETE_RELEASE_REFUSED");
  assert.equal(isReleasedAssessment(released({}, { requestStatus: "closed" })), true, "CLOSED_REQUEST_RELEASE_REFUSED");
  for (const [label, document] of [
    ["NO_APPROVER", released({ approvedBy: null })],
    ["NO_APPROVAL_DATE", released({ approvalDate: null })],
    ["NO_ASSESSMENT_DATE", released({ assessmentDate: null })],
    ["IN_REVIEW", released({ assessmentStatus: "in-review" })],
    ["DRAFT", released({ assessmentStatus: "draft" })],
    ["REQUEST_UNDER_REVIEW", released({}, { requestStatus: "under-review" })],
    ["REQUEST_DRAFT", released({}, { requestStatus: "draft" })],
    ["REQUEST_STATUS_MISSING", released({}, { requestStatus: undefined })],
    ["REQUEST_MISSING", released({ assessmentRequest: null })],
    ["SHARED_UNRELEASED", shared()],
  ] as const) {
    assert.equal(isReleasedAssessment(document), false, label);
  }
  for (const value of [null, undefined, "assessment-1", [released()]]) {
    assert.equal(isReleasedAssessment(value), false, `NOT_A_RECORD_${JSON.stringify(value)}`);
  }
});

test("isReadableReleasedAssessment is released and readable now: a legacy release is the Requestor's alone", () => {
  assert.equal(isReadableReleasedAssessment(released(), jane), true, "JANE_REFUSED_HER_RELEASE");
  assert.equal(isReadableReleasedAssessment(released(), analyst), true, "ANALYST_REFUSED_A_RELEASE");
  assert.equal(isReadableReleasedAssessment(released(), maya), false, "MAYA_READS_JANES_RELEASE");
  assert.equal(isReadableReleasedAssessment(released(), owner), false, "LEGACY_OWNER_READS_THE_RELEASE");
  assert.equal(isReadableReleasedAssessment(released({}, { requestor: null }), jane), false, "A_REQUEST_WITHOUT_A_REQUESTOR_IS_JANES");
  // Shared and released: every current participant reads; the owner of withdrawn Risks only does not (G-11).
  assert.equal(isReadableReleasedAssessment(released({ sharedWithParticipantsAt: GATE }), owner), true, "GATED_OWNER_REFUSED");
  assert.equal(isReadableReleasedAssessment(released({ sharedWithParticipantsAt: GATE }), maya), false, "WITHDRAWN_ONLY_OWNER_READS");
  // Readable now but not released is not released.
  assert.equal(isReadableReleasedAssessment(shared(), owner), false, "SHARED_UNRELEASED_IS_RELEASED");
  // Participation facts the read did not load read as null, which refuses a participant (never a guess).
  const { risks: _risks, ...withoutRisks } = released();
  assert.equal(isReadableReleasedAssessment(withoutRisks, jane), false, "UNLOADED_FACTS_ADMITTED");
});

test("RELEASED_ASSESSMENT_FILTERS, RELEASED_ASSESSMENT_POPULATE and PARTICIPATION_POPULATE are frozen", () => {
  assert.deepEqual(RELEASED_ASSESSMENT_FILTERS, {
    assessmentStatus: { $eq: "approved" },
    approvalDate: { $notNull: true },
    assessmentDate: { $notNull: true },
    approvedBy: { documentId: { $notNull: true } },
    assessmentRequest: { requestStatus: { $in: ["approved", "closed"] } },
  });
  // Phase 17.1 (D-45): one list of the owning request's released statuses, the request collection's released bucket.
  assert.deepEqual(RELEASED_OWNING_REQUEST_STATUSES, ["approved", "closed"]);
  assert.deepEqual([...RELEASED_OWNING_REQUEST_STATUSES], [...RELEASED_REQUEST_STATUSES], "THE_RELEASED_STATUSES_DIFFER_FROM_THE_RELEASED_BUCKET");
  assert.ok(Object.isFrozen(RELEASED_OWNING_REQUEST_STATUSES) && Object.isFrozen(RELEASED_ASSESSMENT_FILTERS.assessmentRequest.requestStatus.$in), "RELEASED_STATUSES_NOT_FROZEN");
  assert.deepEqual(RELEASED_ASSESSMENT_POPULATE, { assessmentRequest: { populate: { requestor: true } }, reviewedBy: true, approvedBy: true });
  // Phase 17.1 (D-18; 17.1-08): each Risk's named executive approver is a participation fact.
  assert.deepEqual(PARTICIPATION_POPULATE, { assessmentRequest: { populate: { requestor: true } }, risks: { sort: ["riskNumber:asc"], populate: { riskOwner: true, executiveApprover: true } }, approvedBy: true });
  for (const [label, value] of [["RELEASED_FILTERS", RELEASED_ASSESSMENT_FILTERS], ["RELEASED_POPULATE", RELEASED_ASSESSMENT_POPULATE], ["PARTICIPATION_POPULATE", PARTICIPATION_POPULATE]] as const) {
    assert.ok(Object.isFrozen(value) && Object.isFrozen(value.assessmentRequest), `${label}_NOT_FROZEN`);
  }
});

test("findReadableAssessment reads once with the participation facts and answers the readable record with its stage", async () => {
  const queries: Json[] = [];
  const roundQueries: Json[] = [];
  const found = await findReadableAssessment({ documents: reading(shared(), queries), rounds: rounds(0, roundQueries), viewer: owner, documentId: "assessment-1", populate: { reviewedBy: true } });
  assert.ok(found, "OWNER_REFUSED_AFTER_THE_GATE");
  assert.deepEqual(found.participation, { parts: ["risk-owner"], ownRiskIds: ["risk-1"], approverRiskIds: [], mayReadNow: true, legacy: false });
  assert.equal(found.stage, "with-security-analyst");
  assert.deepEqual(queries[0], {
    documentId: "assessment-1",
    populate: { assessmentRequest: { populate: { requestor: true } }, risks: { sort: ["riskNumber:asc"], populate: { riskOwner: true, executiveApprover: true } }, approvedBy: true, reviewedBy: true },
  }, "READ_NOT_ONE_FIND_WITH_THE_FACTS");
  assert.deepEqual(roundQueries[0], { filters: { assessment: { documentId: { $eq: "assessment-1" } }, kind: { $eq: "response" }, closedAt: { $null: true } } }, "OPEN_ROUND_QUERY");

  assert.equal((await findReadableAssessment({ documents: reading(shared()), rounds: rounds(1), viewer: jane, documentId: "assessment-1" }))?.stage, "released-for-response", "ROUND_OPEN_STAGE");
  assert.deepEqual((await findReadableAssessment({ documents: reading(shared()), rounds: rounds(0), viewer: jane, documentId: "assessment-1" }))?.participation.parts, ["requestor"]);
  assert.equal((await findReadableAssessment({ documents: reading(released()), rounds: rounds(0), viewer: jane, documentId: "assessment-1" }))?.stage, "released", "LEGACY_RELEASE_STAGE");

  for (const [label, document, viewer] of [
    ["MAYA_SHARED", shared(), maya],
    ["OWNER_BEFORE_GATE", shared({ sharedWithParticipantsAt: null }), owner],
    ["REQUESTOR_BEFORE_GATE", shared({ sharedWithParticipantsAt: null }), jane],
    ["LEGACY_OWNER_RELEASED", released(), owner],
    ["FORMER_OWNER", shared({ risks: [{ documentId: "risk-1", withdrawnAt: null, riskOwner: { documentId: JANE } }] }), owner],
    ["MISSING", null, owner],
    ["UNLOADED_FACTS", { ...shared(), risks: undefined }, jane],
  ] as const) {
    assert.equal(await findReadableAssessment({ documents: reading(document as Json | null), rounds: rounds(0), viewer, documentId: "assessment-1" }), null, label);
  }

  const forAnalyst = await findReadableAssessment({ documents: reading(shared({ sharedWithParticipantsAt: null })), rounds: rounds(0), viewer: analyst, documentId: "assessment-1" });
  assert.deepEqual(forAnalyst?.participation, { parts: [], ownRiskIds: [], approverRiskIds: [], mayReadNow: false, legacy: true }, "ANALYST_PARTICIPATION_NOT_EMPTY");
  assert.equal(forAnalyst?.stage, "not-shared");
});

test("findReadableReleasedAssessment is readable and released, and refuses a readable record that is not released", async () => {
  const queries: Json[] = [];
  assert.deepEqual(await findReadableReleasedAssessment({ documents: reading(released(), queries), viewer: jane, documentId: "assessment-1" }), released());
  assert.deepEqual(queries[0], {
    documentId: "assessment-1",
    filters: RELEASED_ASSESSMENT_FILTERS,
    populate: { assessmentRequest: { populate: { requestor: true } }, reviewedBy: true, approvedBy: true, risks: { sort: ["riskNumber:asc"], populate: { riskOwner: true, executiveApprover: true } } },
  }, "RELEASED_READ_NOT_THE_RELEASED_FILTER_AND_THE_FACTS");
  assert.notEqual(await findReadableReleasedAssessment({ documents: reading(released()), viewer: analyst, documentId: "assessment-1" }), null);

  // A record the store returns that fails either rule in memory is still refused: the filter is never trusted alone.
  assert.equal(await findReadableReleasedAssessment({ documents: reading(released()), viewer: maya, documentId: "assessment-1" }), null, "MAYA_GOT_JANES_RECORD");
  assert.equal(await findReadableReleasedAssessment({ documents: reading(released({ approvedBy: null })), viewer: analyst, documentId: "assessment-1" }), null, "PARTIAL_RELEASE_RETURNED");
  assert.equal(await findReadableReleasedAssessment({ documents: reading(shared()), viewer: owner, documentId: "assessment-1" }), null, "READABLE_UNRELEASED_RETURNED");
  assert.equal(await findReadableReleasedAssessment({ documents: reading(null), viewer: jane, documentId: "missing" }), null);
  assert.notEqual(await findReadableReleasedAssessment({ documents: reading(released({ sharedWithParticipantsAt: GATE })), viewer: owner, documentId: "assessment-1" }), null, "GATED_OWNER_REFUSED_THE_RELEASE");

  const populate = { assessmentRequest: { populate: { requestor: true } }, approvedBy: true };
  await findReadableReleasedAssessment({ documents: reading(released(), queries), viewer: jane, documentId: "assessment-1", populate });
  assert.deepEqual(queries[queries.length - 1].populate, { assessmentRequest: { populate: { requestor: true } }, approvedBy: true, risks: { sort: ["riskNumber:asc"], populate: { riskOwner: true, executiveApprover: true } } }, "CALLER_POPULATE_NOT_MERGED_WITH_THE_FACTS");
});
