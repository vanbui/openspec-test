import assert from "node:assert/strict";
import nodePath from "node:path";
import test, { after } from "node:test";
import { AGENT_BASE_EDIT_FUNCTIONS, withRoleGrantedFunctions } from "./helpers/role-function-grant";
import { servedSubmissionReadiness, startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 18 (D-14, D-20, D-21, D-22; docs/contract-gaps/phase-18-risk-scales-and-rating-override.md) on a mounted Strapi:
 * every single-risk write takes exactly the scale labels, derives each stage's rating, needs a reason for a rating that
 * departs from the matrix and clears it when an input changes; a legacy off-scale value is never rewritten or refused
 * when resent unchanged; and the risk PATCH's optional `bases` refuses a stale edit with every conflicting field, who
 * changed it and when, instead of overwriting another analyst's newer value.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;

let draftedPromise: Promise<string> | null = null;

/* One assessment drafted by the deterministic job, so its analyst may edit it (16-03's style). */
function draftedAssessment(harness: AuthorizationHttpHarness): Promise<string> {
  draftedPromise ??= (async () => {
    const fixture = await harness.seedUatALikeRequest("SCALE-RULES");
    const { assessmentId } = await harness.runAssessmentDraftJobFixture(fixture.questionnaireId, harness.users.analyst);
    return assessmentId;
  })();
  return draftedPromise;
}

let riskSequence = 0;
/* A Risk written directly, as a Risk stored before Phase 18 is: its values are whatever `data` holds, on the scale or not. */
async function storedRisk(harness: AuthorizationHttpHarness, data: Json): Promise<string> {
  riskSequence += 1;
  return harness.createRiskRegisterFixture(await draftedAssessment(harness), {
    riskNumber: `RSK-SCALE-${String(riskSequence).padStart(3, "0")}`,
    riskStatement: `Scale rules risk ${riskSequence}`,
    ...data,
  });
}

async function patchRisk(harness: AuthorizationHttpHarness, riskId: string, body: unknown, identity = harness.identities.analyst): Promise<Response> {
  return harness.request({ path: `/api/v1/risks/${encodeURIComponent(riskId)}`, identity, init: { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
}

async function createRisk(harness: AuthorizationHttpHarness, body: unknown, identity = harness.identities.analyst): Promise<Response> {
  const assessmentId = await draftedAssessment(harness);
  return harness.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risks`, identity, init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } });
}

async function json(response: Response): Promise<Json> {
  return await response.json() as Json;
}

async function reasonOf(response: Response, status: number, label: string): Promise<unknown> {
  const body = await json(response);
  assert.equal(response.status, status, `${label}_STATUS ${JSON.stringify(body)}`);
  return ((body.error as Json | undefined)?.details as Json | undefined)?.reason;
}

/* The Risk's stored fields and its history rows: a refusal leaves both deep-equal. */
function persisted(harness: AuthorizationHttpHarness, riskId: string): Promise<unknown[]> {
  return harness.snapshot([() => harness.getRisk(riskId), () => harness.riskHistoryRowsFixture(riskId)]);
}

async function stored(harness: AuthorizationHttpHarness, riskId: string): Promise<Json> {
  const risk = await harness.getRisk(riskId);
  assert.ok(risk, "RISK_MISSING");
  return risk;
}

type FieldChange = { field: string; from: unknown; to: unknown };
async function lastChanges(harness: AuthorizationHttpHarness, riskId: string): Promise<FieldChange[]> {
  const rows = await harness.riskHistoryRowsFixture(riskId);
  const last = rows[rows.length - 1];
  assert.ok(last, "NO_HISTORY_ROW");
  return ((last.changes as { fields?: FieldChange[] } | undefined)?.fields ?? []);
}

async function refusedUnchanged(harness: AuthorizationHttpHarness, riskId: string, body: Json, reason: string, label: string): Promise<void> {
  const before = await persisted(harness, riskId);
  assert.equal(await reasonOf(await patchRisk(harness, riskId, body), 400, label), reason, `${label}_REASON`);
  assert.deepEqual(await persisted(harness, riskId), before, `${label}_CHANGED_PERSISTENCE`);
}

test("a likelihood on the scale derives the rating; a label off the scale is SCALE_VALUE_INVALID and writes nothing (D-20, D-22)", async () => {
  const harness = await harnessPromise;
  const riskId = await storedRisk(harness, { residualLikelihood: "Possible", highestResidualConsequence: "Major", residualRating: "High" });
  await refusedUnchanged(harness, riskId, { residualLikelihood: "likely" }, "SCALE_VALUE_INVALID", "LOWER_CASE_LIKELIHOOD");
  await refusedUnchanged(harness, riskId, { residualLikelihood: " Likely " }, "SCALE_VALUE_INVALID", "PADDED_LIKELIHOOD");
  await refusedUnchanged(harness, riskId, { highestResidualConsequence: "4" }, "SCALE_VALUE_INVALID", "SCORE_CONSEQUENCE");
  await refusedUnchanged(harness, riskId, { residualRating: "Severe" }, "SCALE_VALUE_INVALID", "RATING_OFF_SCALE");
  const saved = await patchRisk(harness, riskId, { residualLikelihood: "Likely" });
  assert.equal(saved.status, 200, "ON_SCALE_LIKELIHOOD_REFUSED");
  const risk = await stored(harness, riskId);
  assert.equal(risk.residualLikelihood, "Likely");
  assert.equal(risk.residualRating, "High", "RATING_NOT_DERIVED");
  assert.equal(risk.residualRatingOverrideReason ?? null, null, "REASON_NOT_NULL");
});

test("a rating that departs from the matrix needs its reason in the same write; with one, both are written in one history row (D-22)", async () => {
  const harness = await harnessPromise;
  const riskId = await storedRisk(harness, { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" });
  await refusedUnchanged(harness, riskId, { residualRating: "Critical" }, "RATING_OVERRIDE_REASON_REQUIRED", "OVERRIDE_WITHOUT_REASON");
  await refusedUnchanged(harness, riskId, { residualRating: "Critical", residualRatingOverrideReason: "   " }, "RATING_OVERRIDE_REASON_REQUIRED", "OVERRIDE_WITH_BLANK_REASON");
  const rowsBefore = (await harness.riskHistoryRowsFixture(riskId)).length;
  const saved = await patchRisk(harness, riskId, { residualRating: "Critical", residualRatingOverrideReason: "Board-level exposure" });
  assert.equal(saved.status, 200, "OVERRIDE_WITH_REASON_REFUSED");
  const risk = await stored(harness, riskId);
  assert.equal(risk.residualRating, "Critical");
  assert.equal(risk.residualRatingOverrideReason, "Board-level exposure");
  const rows = await harness.riskHistoryRowsFixture(riskId);
  assert.equal(rows.length, rowsBefore + 1, "NOT_ONE_HISTORY_ROW");
  assert.equal(rows[rows.length - 1].kind, "updated");
  assert.deepEqual((await lastChanges(harness, riskId)).map((change) => change.field).sort(), ["residualRating", "residualRatingOverrideReason"]);
});

test("changing an input of an overridden rating derives it again, clears the reason and reports it (D-22 step 6)", async () => {
  const harness = await harnessPromise;
  const riskId = await storedRisk(harness, { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" });
  assert.equal((await patchRisk(harness, riskId, { residualRating: "Critical", residualRatingOverrideReason: "Board-level exposure" })).status, 200);
  const response = await patchRisk(harness, riskId, { highestResidualConsequence: "Moderate" });
  const body = await json(response);
  assert.equal(response.status, 200, `INPUT_CHANGE_REFUSED ${JSON.stringify(body)}`);
  assert.deepEqual(body.overridesCleared, [{ stage: "residual", reason: "Board-level exposure" }], "OVERRIDE_CLEARED_NOT_REPORTED");
  const risk = await stored(harness, riskId);
  assert.equal(risk.residualRating, "High", "RATING_NOT_DERIVED_AFTER_INPUT_CHANGE");
  assert.equal(risk.residualRatingOverrideReason ?? null, null, "REASON_NOT_CLEARED");
  const changes = await lastChanges(harness, riskId);
  assert.deepEqual(changes.find((change) => change.field === "residualRatingOverrideReason"), { field: "residualRatingOverrideReason", from: "Board-level exposure", to: null }, "REASON_CLEARING_NOT_IN_HISTORY");
  assert.ok(changes.some((change) => change.field === "highestResidualConsequence"), "INPUT_NOT_IN_HISTORY");
  const quiet = await json(await patchRisk(harness, riskId, { riskStatement: "Restated with no rating change" }));
  assert.deepEqual(quiet.overridesCleared, [], "OVERRIDES_CLEARED_NOT_EMPTY");
});

test("a rating with an empty likelihood is RATING_SCALE_VALUES_REQUIRED (D-22 step 3)", async () => {
  const harness = await harnessPromise;
  const riskId = await storedRisk(harness, { residualLikelihood: null, highestResidualConsequence: "Major", residualRating: null });
  await refusedUnchanged(harness, riskId, { residualRating: "High" }, "RATING_SCALE_VALUES_REQUIRED", "RATING_WITHOUT_LIKELIHOOD");
});

test("a legacy value off the scale is kept by an edit that does not touch it, and resending it unchanged is not refused (D-21)", async () => {
  const harness = await harnessPromise;
  const riskId = await storedRisk(harness, { residualLikelihood: "Likely", highestResidualConsequence: "Low", residualRating: "Moderate" });
  const saved = await patchRisk(harness, riskId, { riskStatement: "Restated beside a legacy consequence" });
  assert.equal(saved.status, 200, "STATEMENT_EDIT_REFUSED");
  const resent = await patchRisk(harness, riskId, { riskStatement: "Restated again", highestResidualConsequence: "Low", residualRating: "Moderate" });
  assert.equal(resent.status, 200, "UNCHANGED_LEGACY_VALUE_REFUSED");
  const risk = await stored(harness, riskId);
  assert.equal(risk.highestResidualConsequence, "Low", "LEGACY_VALUE_REWRITTEN");
  assert.equal(risk.residualRating, "Moderate", "LEGACY_RATING_REWRITTEN");
  assert.equal(risk.riskStatement, "Restated again");
});

/* A stored Risk's executive approver, as its documentId (getRisk does not populate it). */
async function approverOf(harness: AuthorizationHttpHarness, riskId: string): Promise<string | null> {
  return harness.withBackendFixture(async (backend) => {
    const risk = await (backend.documents as unknown as (uid: string) => { findOne: (input: Json) => Promise<Json | null> })("api::csrm-risk.csrm-risk")
      .findOne({ documentId: riskId, populate: { executiveApprover: { fields: ["documentId"] } } });
    const approver = risk?.executiveApprover as Json | null | undefined;
    return typeof approver?.documentId === "string" ? approver.documentId : null;
  });
}

test("18-REVIEW BS-01 (Critical): a scale value resent with spaces equal to the stored one is not sent, so it is stored trimmed and a High risk keeps its executive approver", async () => {
  const harness = await harnessPromise;
  const riskId = await storedRisk(harness, {
    residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High", executiveApprover: harness.users.owner,
  });
  assert.equal(await approverOf(harness, riskId), harness.users.owner, "FIXTURE_APPROVER");
  const saved = await patchRisk(harness, riskId, { residualRating: "High ", comments: "Resent with a trailing space" });
  assert.equal(saved.status, 200, `RESENT_RATING_REFUSED ${await saved.text()}`);
  assert.equal(await approverOf(harness, riskId), harness.users.owner, "THE_EXECUTIVE_APPROVER_WAS_SILENTLY_CLEARED");
  assert.equal((await stored(harness, riskId)).residualRating, "High", "THE_UNTRIMMED_RATING_WAS_STORED");
  assert.deepEqual((await lastChanges(harness, riskId)).map((change) => change.field), ["comments"], "THE_HISTORY_LISTS_MORE_THAN_THE_REAL_CHANGE");
});

test("18-REVIEW BS-01: an uncarried likelihood resent with spaces beside another change, in another field or in its own stage, is stored as its label", async () => {
  const harness = await harnessPromise;
  const otherField = await storedRisk(harness, { inherentLikelihood: "Rare", highestInherentConsequence: "Minor", inherentRating: "Low" });
  assert.equal((await patchRisk(harness, otherField, { inherentLikelihood: "Rare ", comments: "Beside another field" })).status, 200, "OTHER_FIELD_REFUSED");
  assert.equal((await stored(harness, otherField)).inherentLikelihood, "Rare", "OTHER_FIELD_STORED_THE_PADDED_LABEL");
  assert.deepEqual((await lastChanges(harness, otherField)).map((change) => change.field), ["comments"], "OTHER_FIELD_HISTORY");

  const sameStage = await storedRisk(harness, { inherentLikelihood: "Rare", highestInherentConsequence: "Minor", inherentRating: "Low" });
  assert.equal((await patchRisk(harness, sameStage, { inherentLikelihood: " Rare", highestInherentConsequence: "Moderate" })).status, 200, "SAME_STAGE_REFUSED");
  const risk = await stored(harness, sameStage);
  assert.equal(risk.inherentLikelihood, "Rare", "SAME_STAGE_STORED_THE_PADDED_LABEL");
  assert.equal(risk.highestInherentConsequence, "Moderate");
  assert.equal(risk.inherentRating, "Low", "RATING_NOT_DERIVED");
  assert.deepEqual((await lastChanges(harness, sameStage)).map((change) => change.field), ["highestInherentConsequence"], "SAME_STAGE_HISTORY");
});

test("18-REVIEW BS-02: a stored rating that is a case variant of High still needs its executive approver: an edit keeps it, and one can be named", async () => {
  const harness = await harnessPromise;
  const kept = await storedRisk(harness, {
    residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "high", executiveApprover: harness.users.owner,
  });
  assert.equal((await patchRisk(harness, kept, { comments: "An unrelated edit" })).status, 200, "UNRELATED_EDIT_REFUSED");
  assert.equal(await approverOf(harness, kept), harness.users.owner, "A_HIGH_VARIANT_LOST_ITS_EXECUTIVE_APPROVER");
  const named = await storedRisk(harness, { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "high" });
  const reply = await patchRisk(harness, named, { executiveApprover: harness.users.owner });
  assert.equal(reply.status, 200, `A_HIGH_VARIANT_REFUSED_ITS_APPROVER ${await reply.text()}`);
  assert.equal(await approverOf(harness, named), harness.users.owner, "THE_APPROVER_WAS_NOT_NAMED");
});

test("a stale base refuses the whole PATCH with RISK_CHANGES_CONFLICT naming the field, its value, who changed it and when (D-14)", async () => {
  const harness = await harnessPromise;
  const riskId = await storedRisk(harness, { residualLikelihood: "Possible", highestResidualConsequence: "Major", residualRating: "High" });
  const read = await json(await harness.request({ path: `/api/v1/risks/${encodeURIComponent(riskId)}`, identity: harness.identities.analyst }));
  const seen = (read.data as Json).residualLikelihood;
  assert.equal(seen, "Possible", "READ_DID_NOT_SHOW_THE_LIKELIHOOD");
  const statementSeen = (read.data as Json).riskStatement;

  const other = await patchRisk(harness, riskId, { residualLikelihood: "Likely" }, harness.identities.secondAnalyst);
  assert.equal(other.status, 200, `SECOND_ANALYST_EDIT_REFUSED ${JSON.stringify(await other.clone().json())}`);

  const before = await persisted(harness, riskId);
  const stale = await patchRisk(harness, riskId, { residualLikelihood: "Almost certain", bases: { residualLikelihood: seen } });
  const body = await json(stale);
  assert.equal(stale.status, 409, `STALE_EDIT_NOT_REFUSED ${JSON.stringify(body)}`);
  const details = (body.error as Json).details as Json;
  assert.equal(details.reason, "RISK_CHANGES_CONFLICT");
  const conflicts = details.conflicts as Json[];
  assert.equal(conflicts.length, 1, "NOT_ONE_CONFLICT");
  const [conflict] = conflicts;
  assert.equal(conflict.riskId, riskId);
  assert.equal(conflict.field, "residualLikelihood");
  assert.equal(conflict.base, "Possible");
  assert.equal(conflict.current, "Likely");
  assert.deepEqual(conflict.changedBy, { documentId: harness.users.secondAnalyst, displayName: "Second Analyst" }, "CONFLICT_DOES_NOT_NAME_WHO");
  assert.equal(typeof conflict.changedAt, "string", "CONFLICT_DOES_NOT_SAY_WHEN");
  assert.ok(Number.isFinite(Date.parse(String(conflict.changedAt))), "CONFLICT_TIME_INVALID");
  assert.deepEqual(await persisted(harness, riskId), before, "STALE_EDIT_CHANGED_PERSISTENCE");

  const statement = await patchRisk(harness, riskId, { riskStatement: "Restated by Bob", bases: { riskStatement: statementSeen } });
  assert.equal(statement.status, 200, "DIFFERENT_FIELD_WITH_ITS_OWN_BASE_REFUSED");
  assert.equal((await stored(harness, riskId)).riskStatement, "Restated by Bob");
  const unbased = await patchRisk(harness, riskId, { riskStatement: "Restated without bases" });
  assert.equal(unbased.status, 200, "PATCH_WITHOUT_BASES_REFUSED");
});

test("a base for a field the body does not carry is 400, and so is a create carrying bases (D-14)", async () => {
  const harness = await harnessPromise;
  const riskId = await storedRisk(harness, { residualLikelihood: "Possible", highestResidualConsequence: "Major", residualRating: "High" });
  const before = await persisted(harness, riskId);
  const orphan = await patchRisk(harness, riskId, { riskStatement: "Restated", bases: { residualLikelihood: "Possible" } });
  assert.equal(orphan.status, 400, "ORPHAN_BASE_NOT_REFUSED");
  const notAnObject = await patchRisk(harness, riskId, { riskStatement: "Restated", bases: ["riskStatement"] });
  assert.equal(notAnObject.status, 400, "ARRAY_BASES_NOT_REFUSED");
  assert.deepEqual(await persisted(harness, riskId), before, "REFUSED_BASES_CHANGED_PERSISTENCE");
  const assessmentId = await draftedAssessment(harness);
  const risksBefore = ((await harness.getAssessment(assessmentId))?.risks as unknown[] | undefined)?.length ?? 0;
  const created = await createRisk(harness, { riskStatement: "Created with bases", bases: { riskStatement: null } });
  assert.equal(created.status, 400, "CREATE_WITH_BASES_NOT_REFUSED");
  assert.equal(((await harness.getAssessment(assessmentId))?.risks as unknown[] | undefined)?.length ?? 0, risksBefore, "CREATE_WITH_BASES_WROTE_A_RISK");
});

test("invariant: the create and the PATCH share the rule, so a create whose rating departs from the matrix without a reason is refused (assumption delta)", async () => {
  const harness = await harnessPromise;
  const assessmentId = await draftedAssessment(harness);
  const risksBefore = ((await harness.getAssessment(assessmentId))?.risks as unknown[] | undefined)?.length ?? 0;
  const refused = await createRisk(harness, { riskStatement: "Created off the matrix", inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "Low" });
  assert.equal(await reasonOf(refused, 400, "CREATE_OVERRIDE_WITHOUT_REASON"), "RATING_OVERRIDE_REASON_REQUIRED");
  assert.equal(((await harness.getAssessment(assessmentId))?.risks as unknown[] | undefined)?.length ?? 0, risksBefore, "REFUSED_CREATE_WROTE_A_RISK");
  const derived = await createRisk(harness, { riskStatement: "Created on the matrix", inherentLikelihood: "Likely", highestInherentConsequence: "Major" });
  const body = await json(derived);
  assert.equal(derived.status, 201, `DERIVED_CREATE_REFUSED ${JSON.stringify(body)}`);
  const risk = await stored(harness, String((body.data as Json).documentId));
  assert.equal(risk.inherentRating, "High", "CREATE_RATING_NOT_DERIVED");
  assert.equal(await reasonOf(await createRisk(harness, { riskStatement: "Created off the scale", residualLikelihood: "Medium" }), 400, "CREATE_OFF_SCALE"), "SCALE_VALUE_INVALID");
});

/*
 * Phase 18 code review amendment R1 (BS-03; record 1, "rating overrides are a human Security Analyst's"): the Security
 * Analyst Agent holds the risk update and the risk create for its other edits, but can't set or change a rating override
 * or its reason. A body carrying a reason is refused before any lock or read; on the update, a departing rating alone that
 * would keep a person's stored reason is refused by the one rule, inside the lock. Both are 403 in the human-only
 * sentence, and nothing is written. An edit that leaves no override of its own still passes.
 */
const RATING_OVERRIDE_HUMAN_ONLY = "CSRM rating overrides require a human Security Analyst.";

async function refusedToTheAgent(response: Response, label: string): Promise<void> {
  const body = await json(response);
  assert.equal(response.status, 403, `${label}_STATUS ${JSON.stringify(body)}`);
  assert.equal((body.error as Json | undefined)?.message, RATING_OVERRIDE_HUMAN_ONLY, `${label}_SENTENCE`);
}

async function riskCount(harness: AuthorizationHttpHarness): Promise<number> {
  return ((await harness.getAssessment(await draftedAssessment(harness)))?.risks as unknown[] | undefined)?.length ?? 0;
}

/*
 * Since Phase 22 D-09 (22-16) the Security Analyst Agent holds no explicit grant: the Risk update and create refuse it by
 * grant before the override rule, and nothing is written. The rule stays as defence in depth, proven below while the
 * agent's role is mis-granted the two edit Functions it held at PHASE_22_BASE.
 */
test("18-REVIEW BS-03 (R1): the Security Analyst Agent can't set or change a rating override or its reason on the PATCH or the create (403), and nothing is written; clearing one by an input change still passes", async () => {
  const harness = await harnessPromise;
  const agent = harness.identities.serviceAnalystAgent;
  const derivedHigh = { inherentLikelihood: "Likely", highestInherentConsequence: "Major", inherentRating: "High" };
  const riskId = await storedRisk(harness, derivedHigh);
  const before = await persisted(harness, riskId);
  // 22-16 (D-09): with no grant, the agent's override, its input change and its create are refused by grant.
  for (const [response, label] of [
    [await patchRisk(harness, riskId, { inherentRating: "Critical", inherentRatingOverrideReason: "x" }, agent), "AGENT_PATCH_OVERRIDE_UNGRANTED"],
    [await patchRisk(harness, riskId, { inherentLikelihood: "Rare" }, agent), "AGENT_INPUT_CHANGE_UNGRANTED"],
  ] as const) {
    const body = await json(response);
    assert.equal(response.status, 403, `${label}_STATUS ${JSON.stringify(body)}`);
    assert.notEqual((body.error as Json | undefined)?.message, RATING_OVERRIDE_HUMAN_ONLY, `${label}_REFUSED_BY_THE_RULE_NOT_THE_GRANT`);
  }
  assert.deepEqual(await persisted(harness, riskId), before, "AGENT_UNGRANTED_PATCH_WROTE");
  const ungrantedCount = await riskCount(harness);
  assert.equal((await createRisk(harness, { riskStatement: "The ungranted agent's risk", ...derivedHigh }, agent)).status, 403, "AGENT_UNGRANTED_CREATE_NOT_REFUSED");
  assert.equal(await riskCount(harness), ungrantedCount, "AGENT_UNGRANTED_CREATE_WROTE_A_RISK");

  await withRoleGrantedFunctions(harness, "Security Analyst Agent", AGENT_BASE_EDIT_FUNCTIONS, async () => {
    await refusedToTheAgent(await patchRisk(harness, riskId, { inherentRating: "Critical", inherentRatingOverrideReason: "x" }, agent), "AGENT_PATCH_OVERRIDE");
    await refusedToTheAgent(await patchRisk(harness, riskId, { inherentRatingOverrideReason: null }, agent), "AGENT_PATCH_NULL_REASON");
    assert.deepEqual(await persisted(harness, riskId), before, "AGENT_PATCH_OVERRIDE_WROTE");

    const countBefore = await riskCount(harness);
    await refusedToTheAgent(await createRisk(harness, { riskStatement: "The agent's override", ...derivedHigh, inherentRating: "Critical", inherentRatingOverrideReason: "x" }, agent), "AGENT_CREATE_OVERRIDE");
    assert.equal(await riskCount(harness), countBefore, "AGENT_CREATE_OVERRIDE_WROTE_A_RISK");

    // A person's override, then the agent moves it to another departing rating, relying on the person's stored reason.
    const overridden = await storedRisk(harness, { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "High" });
    assert.equal((await patchRisk(harness, overridden, { residualRating: "Critical", residualRatingOverrideReason: "Board-level exposure" })).status, 200, "PERSON_OVERRIDE_REFUSED");
    const overriddenBefore = await persisted(harness, overridden);
    await refusedToTheAgent(await patchRisk(harness, overridden, { residualRating: "Moderate" }, agent), "AGENT_MOVES_A_PERSONS_OVERRIDE");
    assert.deepEqual(await persisted(harness, overridden), overriddenBefore, "AGENT_MOVED_A_PERSONS_OVERRIDE");

    // Allowed: a stored departing rating resent unchanged, and an input change that clears the override.
    assert.equal((await patchRisk(harness, overridden, { residualRating: "Critical", riskStatement: "The agent restates the risk." }, agent)).status, 200, "AGENT_RESENT_RATING_REFUSED");
    const cleared = await patchRisk(harness, overridden, { residualLikelihood: "Rare" }, agent);
    const clearedBody = await json(cleared);
    assert.equal(cleared.status, 200, `AGENT_INPUT_CHANGE_REFUSED ${JSON.stringify(clearedBody)}`);
    assert.deepEqual(clearedBody.overridesCleared, [{ stage: "residual", reason: "Board-level exposure" }], "AGENT_INPUT_CHANGE_DID_NOT_CLEAR");
    const risk = await stored(harness, overridden);
    assert.equal(risk.residualRatingOverrideReason ?? null, null, "AGENT_INPUT_CHANGE_KEPT_THE_REASON");
    assert.equal(risk.residualRating, "Low", "AGENT_INPUT_CHANGE_DID_NOT_DERIVE");
    // Allowed: sending the derived rating.
    assert.equal((await patchRisk(harness, riskId, { inherentRating: "High", riskStatement: "The agent resends the derived rating." }, agent)).status, 200, "AGENT_DERIVED_RATING_REFUSED");
  });
});

/* ---------------------------------------------------------------------------------------------------------------------
 * 18-06 Task 2 (D-03 item 7, D-20, D-22, D-27): the analyst read publishes the scale, each risk's control summary and
 * both reasons; the participant and released reads gain the two reasons and nothing else.
 * ------------------------------------------------------------------------------------------------------------------- */

const REASON_KEYS = ["inherentRatingOverrideReason", "residualRatingOverrideReason"];

async function readData(harness: AuthorizationHttpHarness, path: string, identity: string): Promise<unknown> {
  const response = await harness.request({ path, identity });
  const body = await json(response);
  assert.equal(response.status, 200, `${path} ${JSON.stringify(body).slice(0, 400)}`);
  return body.data;
}

test("the analyst detail publishes riskScale: five likelihoods, five consequences with six area descriptions, four bands (D-20, D-27)", async () => {
  const harness = await harnessPromise;
  const assessmentId = await draftedAssessment(harness);
  const detail = await readData(harness, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`, harness.identities.analyst) as Json;
  const scale = detail.riskScale as Json;
  assert.ok(scale, "RISK_SCALE_MISSING");
  assert.equal(scale.schemaVersion, 1);
  const likelihoods = scale.likelihoods as Json[];
  assert.deepEqual(likelihoods.map((entry) => [entry.label, entry.score]), [["Rare", 1], ["Unlikely", 2], ["Possible", 3], ["Likely", 4], ["Almost certain", 5]]);
  for (const entry of likelihoods) assert.ok(typeof entry.description === "string" && entry.description.length > 0, `LIKELIHOOD_${String(entry.label)}_UNDESCRIBED`);
  const consequences = scale.consequences as Json[];
  assert.deepEqual(consequences.map((entry) => [entry.label, entry.score]), [["Insignificant", 1], ["Minor", 2], ["Moderate", 3], ["Major", 4], ["Severe", 5]]);
  for (const entry of consequences) {
    const areas = entry.descriptions as Json;
    assert.deepEqual(Object.keys(areas).sort(), ["financial", "operational", "privacy", "regulatoryLegal", "reputational", "safety"]);
    for (const text of Object.values(areas)) assert.ok(typeof text === "string" && text.length > 0, `CONSEQUENCE_${String(entry.label)}_UNDESCRIBED`);
  }
  assert.deepEqual(scale.bands, [
    { rating: "Low", minScore: 1, maxScore: 4 }, { rating: "Moderate", minScore: 5, maxScore: 9 },
    { rating: "High", minScore: 10, maxScore: 16 }, { rating: "Critical", minScore: 20, maxScore: 25 },
  ]);
});

test("each analyst risk item holds its controls' summary and both reasons (D-03 item 7, D-22)", async () => {
  const harness = await harnessPromise;
  const assessmentId = await draftedAssessment(harness);
  const { aggregate } = await harness.seedAssessmentWorkflowFixtures();
  const riskId = await storedRisk(harness, { residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "Critical", residualRatingOverrideReason: "Board-level exposure" });
  const implementationId = await harness.createRiskRegisterMitigationFixture(riskId, aggregate.control, "Planned");
  const detail = await readData(harness, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`, harness.identities.analyst) as Json;
  const risks = detail.risks as Json[];
  const item = risks.find((risk) => risk.documentId === riskId);
  assert.ok(item, "RISK_NOT_IN_DETAIL");
  assert.equal(item.residualRatingOverrideReason, "Board-level exposure");
  assert.equal(item.inherentRatingOverrideReason, null);
  const controls = item.controlImplementations as Json[];
  assert.equal(controls.length, 1, "CONTROL_SUMMARY_MISSING");
  assert.deepEqual(Object.keys(controls[0]).sort(), ["controlNumber", "documentId", "status", "title"]);
  assert.equal(controls[0].documentId, implementationId);
  assert.equal(controls[0].status, "Planned");
  assert.ok(typeof controls[0].controlNumber === "string" && typeof controls[0].title === "string", "CONTROL_SUMMARY_UNNAMED");
  for (const risk of risks) {
    for (const key of [...REASON_KEYS, "controlImplementations"]) assert.ok(key in risk, `ANALYST_RISK_WITHOUT_${key}`);
  }
});

let participantSequence = 0;
test("a participant's read after the gate and the released read hold both reasons, and a risk being prepared discloses none (17 D-26; 17.1 D-47)", async () => {
  const harness = await harnessPromise;
  participantSequence += 1;
  const fixture = await harness.seedUatALikeRequest(`SCALE-PARTICIPANT-${participantSequence}`);
  const { assessmentId } = await harness.runAssessmentDraftJobFixture(fixture.questionnaireId, harness.users.analyst);
  await harness.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", fixture.requestId, { assignedAnalyst: harness.users.analyst, assignedBy: harness.users.analyst, assignedAt: new Date().toISOString() });
  const riskIds = (((await harness.getAssessment(assessmentId))?.risks as Json[] | undefined) ?? []).map((risk) => String(risk.documentId));
  assert.ok(riskIds.length >= 2, "PARTICIPANT_DRAFT_NEEDS_TWO_RISKS");
  await harness.updateFixtureDocument("api::csrm-risk.csrm-risk", riskIds[0], { aiProvenance: null, inherentRatingOverrideReason: "Payments are irreversible.", residualRatingOverrideReason: "Board-level exposure" });
  await harness.updateFixtureDocument("api::csrm-risk.csrm-risk", riskIds[1], { residualRatingOverrideReason: "Proposed reason not yet reviewed" });
  await harness.updateFixtureDocument("api::csrm-assessment.csrm-assessment", assessmentId, { sharedWithParticipantsAt: new Date().toISOString(), sharedWithParticipantsBy: harness.users.analyst });
  const items = await readData(harness, `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risks`, harness.identities.owner) as Json[];
  const confirmed = items.find((item) => item.documentId === riskIds[0]);
  const prepared = items.find((item) => item.documentId === riskIds[1]);
  assert.ok(confirmed && prepared, "PARTICIPANT_RISKS_MISSING");
  assert.equal(confirmed.inherentRatingOverrideReason, "Payments are irreversible.");
  assert.equal(confirmed.residualRatingOverrideReason, "Board-level exposure");
  assert.equal(prepared.beingPrepared, true, "PREPARED_RISK_NOT_MASKED");
  for (const key of REASON_KEYS) assert.equal(prepared[key], null, `PREPARED_RISK_DISCLOSED_${key}`);
  const text = JSON.stringify(items);
  for (const marker of ["Proposed reason not yet reviewed", "aiProvenance", "controlImplementations", "riskScale"]) assert.equal(text.includes(marker), false, `PARTICIPANT_DISCLOSED_${marker}`);

  // The released read: a legacy assessment released to its Requestor lists both reasons beside their ratings.
  const requestId = await harness.createAssessmentRequestFixture({ requestNumber: `SCALE-RELEASED-${participantSequence}`, title: `Scale released ${participantSequence}`, requestStatus: "under-review", requestor: "owner" });
  const releasedId = await harness.createAssessmentFixture({ assessmentNumber: `ASM-2026-SCR${String(participantSequence).padStart(2, "0")}`, assessmentStatus: "in-review", assessmentRequest: requestId, summary: "Scale released assessment" });
  const releasedRisk = await harness.createRiskRegisterFixture(releasedId, { riskNumber: `RSK-2026-SCR${String(participantSequence).padStart(2, "0")}`, riskStatement: "Released risk", residualLikelihood: "Likely", highestResidualConsequence: "Major", residualRating: "Critical", residualRatingOverrideReason: "Board-level exposure" });
  const at = "2026-11-06T02:00:00.000Z";
  await harness.updateFixtureDocument("api::csrm-assessment.csrm-assessment", releasedId, { assessmentStatus: "approved", approvalDate: at, assessmentDate: at, approvedBy: harness.users.analyst });
  await harness.setRequestStatusFixture(requestId, "approved");
  const released = await readData(harness, `/api/v1/risk_assessments/${encodeURIComponent(releasedId)}/risks`, harness.identities.owner) as Json[];
  const releasedItem = released.find((item) => item.documentId === releasedRisk);
  assert.ok(releasedItem, "RELEASED_RISK_MISSING");
  assert.equal(releasedItem.residualRatingOverrideReason, "Board-level exposure");
  assert.equal(releasedItem.inherentRatingOverrideReason, null);
  assert.equal(releasedItem.residualRating, "Critical", "RELEASED_RATING_NOT_AS_RECORDED");
});

/* 18-06 Task 3 (F-W6; D-21, D-22; 17.1 D-19): ratings that do not follow the scale hold back submission. */
test("an unreleased risk off the scale or overridden without a reason is outstanding as Ratings follow the scale, and fixing it clears the item", async () => {
  const harness = await harnessPromise;
  const assessmentId = await draftedAssessment(harness);
  const riskId = await storedRisk(harness, { residualLikelihood: "Likely", highestResidualConsequence: "Low", residualRating: "Moderate" });
  const rowOf = async () => (await servedSubmissionReadiness(harness, assessmentId)).requirements
    .find((row) => row.key === "ratingsFollowScale" && (row as { destination?: string }).destination === `risk-${riskId}`) as (Record<string, unknown> | undefined);
  const legacy = await rowOf();
  assert.ok(legacy, "RATINGS_FOLLOW_SCALE_MISSING");
  assert.equal(legacy.state, "outstanding", "AN_OFF_SCALE_CONSEQUENCE_IS_NOT_OUTSTANDING");
  assert.equal(legacy.label, "Ratings follow the scale");
  assert.equal((await patchRisk(harness, riskId, { highestResidualConsequence: "Major" })).status, 200);
  assert.equal((await rowOf())?.state, "met", "FIXING_THE_CONSEQUENCE_DID_NOT_CLEAR_IT");
  await harness.updateFixtureDocument("api::csrm-risk.csrm-risk", riskId, { residualRating: "Critical", residualRatingOverrideReason: null });
  assert.equal((await rowOf())?.state, "outstanding", "AN_UNEXPLAINED_OVERRIDE_IS_NOT_OUTSTANDING");
});

/*
 * Code review TS-05 (18-REVIEW.md; cross-cutting check 1, no existence oracle): the risk PATCH with bases on a
 * well-formed fabricated risk reads as the PATCH without bases and as an unknown id (the operation's own sentence,
 * "CSRM Risk was not found."; the risk detail GET answers in its own, "CSRM Risk is not available."), and a caller
 * without the grant reads the same 403 with bases on a real risk as on a fabricated one. Nothing is written.
 */
const FABRICATED_RISK_ID = "e2emissingrisk0000000000";

test("18-REVIEW TS-05: a PATCH with bases on a fabricated risk is the PATCH's own 404, and a non-grant caller's 403 with bases is the same on a fabricated risk, deep-equal", async () => {
  const harness = await harnessPromise;
  const riskId = await storedRisk(harness, { comments: "Parity probe" });
  const withBases = { comments: "A stale edit", bases: { comments: "Parity probe" } };
  const reply = async (response: Response): Promise<[number, unknown]> => {
    const text = await response.text();
    return [response.status, text ? JSON.parse(text) : null];
  };
  const before = await persisted(harness, riskId);
  const unknown = await reply(await patchRisk(harness, "no-such-risk", { comments: "No bases" }));
  assert.deepEqual(unknown, [404, { data: null, error: { status: 404, name: "NotFoundError", message: "CSRM Risk was not found.", details: {} } }], "UNKNOWN_RISK_PATCH_404");
  assert.deepEqual(await reply(await patchRisk(harness, FABRICATED_RISK_ID, withBases)), unknown, "FABRICATED_PATCH_WITH_BASES_IS_NOT_THE_PATCH_404");
  assert.deepEqual(await reply(await patchRisk(harness, FABRICATED_RISK_ID, { comments: "No bases" })), unknown, "FABRICATED_PATCH_WITHOUT_BASES_IS_NOT_THE_PATCH_404");
  for (const [label, identity] of [["OWNER", harness.identities.owner], ["OTHER_REQUESTOR", harness.identities.otherRequestor]] as const) {
    const real = await reply(await patchRisk(harness, riskId, withBases, identity));
    assert.equal(real[0], 403, `${label}_REAL_STATUS ${JSON.stringify(real[1])}`);
    assert.deepEqual(await reply(await patchRisk(harness, FABRICATED_RISK_ID, withBases, identity)), real, `${label}_403_DIFFERS_ON_A_FABRICATED_RISK`);
  }
  assert.deepEqual(await persisted(harness, riskId), before, "A_PROBE_WROTE");
});

/* ---------------------------------------------------------------------------------------------------------------------
 * 22-26 (ruling 11; 17.1 WD-11; 22-UI-SPEC pilot amendment 1): the analyst detail serves executiveApproverRatings, the
 * residual ratings the current appetite gives an executive approver, so the risk editor's clearing line follows the
 * Admin's appetite for a rating chosen and not yet saved. The participant read serves no such list. The test restores
 * the appetite it changed (the setting and change rows deleted and the mounted store emptied).
 * ------------------------------------------------------------------------------------------------------------------- */

// Tests compile into `.tmp/tests-dist/tests`; three parents resolve apps/backend, whose `dist` Strapi mounts.
const backendDir = nodePath.resolve(__dirname, "..", "..", "..");

async function restoreConfiguration(harness: AuthorizationHttpHarness): Promise<void> {
  await harness.withBackendFixture(async (backend) => {
    const rows = (uid: string) => (backend as unknown as { db: { query: (uid: string) => { deleteMany: (q: Json) => Promise<unknown> } } }).db.query(uid);
    await rows("api::csrm-configuration-change.csrm-configuration-change").deleteMany({ where: {} });
    await rows("api::csrm-configuration-setting.csrm-configuration-setting").deleteMany({ where: {} });
  });
  (require(nodePath.join(backendDir, "dist", "src", "csrm", "configuration", "configuration-store.js")) as { resetConfigurationStore: () => void }).resetConfigurationStore();
}

let approverRatingsSequence = 0;
test("22-26: the analyst detail serves executiveApproverRatings, High and Critical by default and Moderate too once the Admin's appetite gives it an executive approval; the participant read serves none (ruling 11; WD-11)", async () => {
  const harness = await harnessPromise;
  const assessmentId = await draftedAssessment(harness);
  const analystPath = `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`;
  assert.deepEqual((await readData(harness, analystPath, harness.identities.analyst) as Json).executiveApproverRatings, ["High", "Critical"], "DEFAULT_APPROVER_RATINGS");
  try {
    const settingPath = "/api/v1/configuration_settings/risk-appetite";
    const current = await readData(harness, settingPath, harness.identities.admin) as Json;
    const value = JSON.parse(JSON.stringify(current.value)) as { bands: Record<string, Json> };
    value.bands.Moderate = { ...value.bands.Moderate, authority: "risk-owner-with-executive-approval" };
    const changed = await harness.request({
      path: settingPath, identity: harness.identities.admin,
      init: { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ value, expectedVersion: current.version, reason: "Risk Committee 2026-12-06: Moderate needs an approval" }) },
    });
    assert.equal(changed.status, 200, `CHANGE_APPETITE ${(await changed.text()).slice(0, 300)}`);
    assert.deepEqual((await readData(harness, analystPath, harness.identities.analyst) as Json).executiveApproverRatings, ["Moderate", "High", "Critical"], "CHANGED_APPROVER_RATINGS");
  } finally {
    await restoreConfiguration(harness);
  }
  assert.deepEqual((await readData(harness, analystPath, harness.identities.analyst) as Json).executiveApproverRatings, ["High", "Critical"], "RESTORED_APPROVER_RATINGS");

  // The participant read of a shared assessment serves no list: no participant edits a rating.
  approverRatingsSequence += 1;
  const fixture = await harness.seedUatALikeRequest(`SCALE-APPROVERS-${approverRatingsSequence}`);
  const shared = await harness.runAssessmentDraftJobFixture(fixture.questionnaireId, harness.users.analyst);
  await harness.updateFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", fixture.requestId, { assignedAnalyst: harness.users.analyst, assignedBy: harness.users.analyst, assignedAt: new Date().toISOString() });
  await harness.updateFixtureDocument("api::csrm-assessment.csrm-assessment", shared.assessmentId, { sharedWithParticipantsAt: new Date().toISOString(), sharedWithParticipantsBy: harness.users.analyst });
  const participant = await readData(harness, `/api/v1/risk_assessments/${encodeURIComponent(shared.assessmentId)}`, harness.identities.owner) as Json;
  assert.equal(participant.actor, "participant", "PARTICIPANT_READ_NOT_THE_PARTICIPANT'S");
  assert.equal("executiveApproverRatings" in participant, false, "PARTICIPANT_SERVED_APPROVER_RATINGS");
});
