import assert from "node:assert/strict";
import test, { after } from "node:test";

import { seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness, type ReleasedTrackedAssessment } from "./helpers/strapi-http-harness";

/*
 * 20-06 (D-08, D-10 to D-13, D-19, D-21; RISK-04, RISK-05, RISK-06): the five treatment acts on a released risk, served
 * on idambox-keycloak routes and granted through function.risk_register.treatment_api. Jane is the Treat risk's
 * treatment owner, the risk-owner persona its risk owner, the executive-approver persona its executive approver and
 * Bob (the analyst) any human Security Analyst; Maya (the other requestor) takes no part.
 */

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const RISK_UID = "api::csrm-risk.csrm-risk";
const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";

type Reply = { status: number; body: Json; text: string };

async function send(h: Harness, identity: string, method: string, pathname: string, body?: unknown): Promise<Reply> {
  const init: RequestInit = body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  const response = await h.request({ path: pathname, identity, init });
  const text = await response.text();
  let parsed: Json = {};
  try { parsed = text ? JSON.parse(text) as Json : {}; } catch { parsed = {}; }
  return { status: response.status, body: parsed, text };
}

const treatment = (riskId: string, suffix = "") => `/api/v1/risks/${encodeURIComponent(riskId)}/treatment${suffix}`;
const reasonOf = (reply: Reply) => ((reply.body.error as Json | undefined)?.details as Json | undefined)?.reason;
const dataOf = (reply: Reply) => reply.body.data as Json;

function expectStatus(reply: Reply, status: number, label: string): void {
  assert.equal(reply.status, status, `${label}: ${reply.status} ${reply.text.slice(0, 400)}`);
}

function expectRefusal(reply: Reply, status: number, reason: string | undefined, label: string): void {
  expectStatus(reply, status, label);
  assert.equal(reasonOf(reply), reason, `${label}_REASON: ${reply.text.slice(0, 300)}`);
}

type Documents = { findOne: (q: Json) => Promise<Json | null>; findMany: (q: Json) => Promise<Json[]>; update: (q: { documentId: string; data: Json }) => Promise<Json> };
const docs = (h: Harness, uid: string) => h.withBackendFixture(async (backend) => backend.documents(uid as never) as unknown as Documents);

async function historyOf(h: Harness, riskId: string): Promise<Json[]> {
  return (await docs(h, HISTORY_UID)).findMany({ filters: { risk: { documentId: { $eq: riskId } } }, sort: ["occurredAt:asc", "id:asc"], populate: { actor: { fields: ["documentId"] } } });
}

async function stored(h: Harness, riskId: string): Promise<Json> {
  const risk = await (await docs(h, RISK_UID)).findOne({ documentId: riskId, populate: { treatmentOwner: true, treatmentCompletedBy: true } });
  assert.ok(risk, "RISK_GONE");
  return risk;
}

async function setRisk(h: Harness, riskId: string, data: Json): Promise<void> {
  await (await docs(h, RISK_UID)).update({ documentId: riskId, data });
}

async function snapshot(h: Harness, riskId: string): Promise<unknown> {
  return { risk: await stored(h, riskId), history: (await historyOf(h, riskId)).length };
}

function utcDate(offsetDays: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)).toISOString().slice(0, 10);
}

function endOfNextMonth(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0)).toISOString().slice(0, 10);
}

let counter = 0;
function fixture(h: Harness, options: { treatmentResolveDate?: string; treatmentOwner?: string } = {}): Promise<ReleasedTrackedAssessment> {
  counter += 1;
  return seedReleasedTrackedAssessment(h, { label: `acts ${counter}`, ...options });
}

test("Jane, the treatment owner, sets her released treatment In Progress: 200, a progress-set row after the baseline, the released read unchanged (D-08, D-19)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const releasedPath = `/api/v1/risk_assessments/${encodeURIComponent(f.assessmentId)}/risks`;
  const releasedBefore = await send(h, h.identities.owner, "GET", releasedPath);
  expectStatus(releasedBefore, 200, "RELEASED_READ_BEFORE");

  const set = await send(h, h.identities.owner, "PUT", treatment(f.treatRiskId, "/progress"), { progress: "In Progress", base: { progress: "Not Started" } });
  expectStatus(set, 200, "JANE_SETS_PROGRESS");
  assert.equal(dataOf(set).progress, "In Progress", "PROGRESS");
  assert.equal(dataOf(set).status, "In Progress", "STATUS");
  assert.equal(dataOf(set).progressRecordedInCsrm, true, "RECORDED_IN_CSRM");
  const rows = await historyOf(h, f.treatRiskId);
  const kinds = rows.map((row) => row.kind);
  assert.equal(kinds.indexOf("release-baseline") >= 0 && kinds.indexOf("release-baseline") < kinds.indexOf("progress-set"), true, `BASELINE_BEFORE_PROGRESS ${kinds.join(",")}`);
  const progressRow = rows.find((row) => row.kind === "progress-set") as Json;
  assert.equal((progressRow.actor as Json).documentId, h.users.owner, "PROGRESS_ACTOR");
  assert.equal(progressRow.sourceKind, "post-release", "PROGRESS_SOURCE");
  assert.deepEqual(progressRow.changes, { schemaVersion: 1, fields: [{ field: "treatmentProgress", from: "Not Started", to: "In Progress" }], actorPart: "treatment-owner" }, "PROGRESS_CHANGES");
  assert.deepEqual((await send(h, h.identities.owner, "GET", releasedPath)).body, releasedBefore.body, "RELEASED_READ_CHANGED");
});

test("on a treatment overdue by its resolve date, In Progress answers Overdue with a status-derived row the first time it becomes Overdue (D-08)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, { treatmentResolveDate: utcDate(-10) });
  const set = await send(h, h.identities.owner, "PUT", treatment(f.treatRiskId, "/progress"), { progress: "In Progress", base: { progress: "Not Started" } });
  expectStatus(set, 200, "OVERDUE_SET");
  assert.equal(dataOf(set).status, "Overdue", "STATUS_OVERDUE");
  assert.equal(dataOf(set).progress, "In Progress", "PROGRESS_KEPT");
  const derived = (await historyOf(h, f.treatRiskId)).filter((row) => row.kind === "status-derived");
  assert.equal(derived.length, 1, "ONE_STATUS_DERIVED_ROW");
  const fields = ((derived[0].changes as Json).fields as Json[]);
  assert.deepEqual(fields.find((field) => field.field === "treatmentStatus")?.to, "Overdue", "DERIVED_TO_OVERDUE");
  assert.deepEqual(fields.find((field) => field.field === "governingDate")?.to, utcDate(-10), "DERIVED_ROW_NAMES_THE_DATE");
  const again = await send(h, h.identities.owner, "PUT", treatment(f.treatRiskId, "/progress"), { progress: "Not Started", base: { progress: "In Progress" } });
  expectStatus(again, 200, "OVERDUE_SET_AGAIN");
  assert.equal((await historyOf(h, f.treatRiskId)).filter((row) => row.kind === "status-derived").length, 1, "SECOND_STATUS_DERIVED_ROW");
});

test("Maya and a missing risk get the same 404; the service identity 403; a stale base 409 TREATMENT_CHANGED with current; the executive approver 403 TREATMENT_ACT_NOT_PERMITTED (D-21)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const before = await snapshot(h, f.treatRiskId);
  const body = { progress: "In Progress", base: { progress: "Not Started" } };
  const maya = await send(h, h.identities.otherRequestor, "PUT", treatment(f.treatRiskId, "/progress"), body);
  const missing = await send(h, h.identities.otherRequestor, "PUT", treatment("no-such-risk", "/progress"), body);
  expectStatus(maya, 404, "MAYA");
  expectStatus(missing, 404, "MISSING");
  assert.deepEqual(maya.body, missing.body, "MAYA_BODY_NOT_THE_MISSING_RECORDS");
  expectStatus(await send(h, h.identities.serviceAnalystAgent, "PUT", treatment(f.treatRiskId, "/progress"), body), 403, "SERVICE_IDENTITY");
  expectRefusal(await send(h, h.identities.executiveApprover, "PUT", treatment(f.treatRiskId, "/progress"), body), 403, "TREATMENT_ACT_NOT_PERMITTED", "EXECUTIVE_APPROVER");
  const stale = await send(h, h.identities.owner, "PUT", treatment(f.treatRiskId, "/progress"), { progress: "In Progress", base: { progress: "In Progress" } });
  expectRefusal(stale, 409, "TREATMENT_CHANGED", "STALE");
  assert.equal(((stale.body.error as Json).details as Json & { current: Json }).current.progress, "Not Started", "STALE_CURRENT");
  assert.deepEqual(await snapshot(h, f.treatRiskId), before, "REFUSALS_CHANGED_PERSISTENCE");
});

test("notes: Jane, the risk owner and Bob each add one; bounds, an accepted risk, an unreleased risk, a participant without a part and the executive approver are refused (D-11, D-21)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const notes = treatment(f.treatRiskId, "/notes");
  for (const [identity, part] of [[h.identities.owner, "treatment-owner"], [h.identities.riskOwner, "risk-owner"], [h.identities.analyst, "security-analyst"]] as const) {
    const added = await send(h, identity, "POST", notes, { text: `  A note in the ${part} part.  ` });
    expectStatus(added, 201, `NOTE_${part}`);
    assert.equal(dataOf(added).text, `A note in the ${part} part.`, `NOTE_TEXT_${part}`);
    assert.equal(dataOf(added).authorPart, part, `NOTE_PART_${part}`);
  }
  const rows = (await historyOf(h, f.treatRiskId)).filter((row) => row.kind === "progress-noted");
  assert.deepEqual(rows.map((row) => (row.changes as Json).actorPart), ["treatment-owner", "risk-owner", "security-analyst"], "NOTE_ROWS");
  assert.equal(rows[0].reason, "A note in the treatment-owner part.", "NOTE_IN_REASON");
  expectStatus(await send(h, h.identities.owner, "POST", notes, { text: "   " }), 400, "BLANK_NOTE");
  expectStatus(await send(h, h.identities.owner, "POST", notes, { text: "x".repeat(2001) }), 400, "LONG_NOTE");
  expectStatus(await send(h, h.identities.owner, "POST", notes, { text: "x", extra: true }), 400, "UNKNOWN_KEY");
  expectRefusal(await send(h, h.identities.riskOwner, "POST", treatment(f.acceptRiskId, "/notes"), { text: "On an accepted risk" }), 409, "TREATMENT_NOT_TRACKED", "ACCEPTED");
  expectRefusal(await send(h, h.identities.owner, "POST", treatment(f.acceptRiskId, "/notes"), { text: "No part" }), 403, "NOT_RISK_PERSON", "NO_PART");
  expectRefusal(await send(h, h.identities.executiveApprover, "POST", notes, { text: "Approver" }), 403, "TREATMENT_ACT_NOT_PERMITTED", "APPROVER_NOTE");
  const request = await h.createFixtureDocument(REQUEST_UID, { requestNumber: `REQ-ACT-DRAFT-${counter}`, title: "Unreleased", requestStatus: "under-review", requestor: h.users.owner, assignedAnalyst: h.users.analyst });
  const assessment = await h.createFixtureDocument(ASSESSMENT_UID, { assessmentNumber: `ASM-2026-ACTD${counter}`, assessmentStatus: "in-review", assessmentRequest: request });
  const unreleased = await h.createRiskRegisterFixture(assessment, { riskNumber: `RSK-ACT-DRAFT-${counter}`, riskStatement: "Unreleased", treatmentAction: "Treat", treatmentOwner: h.users.owner });
  expectRefusal(await send(h, h.identities.analyst, "POST", treatment(unreleased, "/notes"), { text: "Too early" }), 409, "RISK_NOT_RELEASED", "UNRELEASED");
});

test("completion needs an evidence statement, records who and when, and completing again is 409 TREATMENT_COMPLETE (D-10)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const completion = treatment(f.treatRiskId, "/completion");
  const before = await snapshot(h, f.treatRiskId);
  for (const [label, body] of [["MISSING", { base: { progress: "Not Started" } }], ["BLANK", { evidenceStatement: "  ", base: { progress: "Not Started" } }], ["LONG", { evidenceStatement: "x".repeat(2001), base: { progress: "Not Started" } }]] as const) {
    expectRefusal(await send(h, h.identities.owner, "POST", completion, body), 400, "TREATMENT_EVIDENCE_REQUIRED", `EVIDENCE_${label}`);
  }
  assert.deepEqual(await snapshot(h, f.treatRiskId), before, "EVIDENCE_REFUSAL_CHANGED_PERSISTENCE");
  const done = await send(h, h.identities.owner, "POST", completion, { evidenceStatement: "Restore test report RT-7", base: { progress: "Not Started" } });
  expectStatus(done, 200, "COMPLETE");
  assert.equal(dataOf(done).progress, "Complete", "PROGRESS_COMPLETE");
  assert.equal(dataOf(done).status, "Complete", "STATUS_COMPLETE");
  const completionFacts = dataOf(done).completion as Json;
  assert.equal((completionFacts.by as Json).documentId, h.users.owner, "COMPLETED_BY");
  assert.equal(completionFacts.part, "treatment-owner", "COMPLETED_PART");
  assert.equal(completionFacts.statement, "Restore test report RT-7", "COMPLETED_STATEMENT");
  const risk = await stored(h, f.treatRiskId);
  assert.equal((risk.treatmentCompletedBy as Json).documentId, h.users.owner, "STORED_COMPLETED_BY");
  assert.equal(risk.treatmentEvidence, "Restore test report RT-7", "STORED_EVIDENCE");
  assert.ok(risk.treatmentCompletedAt, "STORED_COMPLETED_AT");
  assert.equal((await historyOf(h, f.treatRiskId)).filter((row) => row.kind === "treatment-completed").length, 1, "ONE_COMPLETION_ROW");
  expectRefusal(await send(h, h.identities.owner, "POST", completion, { evidenceStatement: "Again", base: { progress: "Complete" } }), 409, "TREATMENT_COMPLETE", "COMPLETE_AGAIN");
});

test("the completer undoes within 120 seconds with no reason; later, or by anyone else, Undo is 409 COMPLETION_UNDO_UNAVAILABLE (D-10)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  await send(h, h.identities.owner, "PUT", treatment(f.treatRiskId, "/progress"), { progress: "In Progress", base: { progress: "Not Started" } });
  const done = await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/completion"), { evidenceStatement: "Done", base: { progress: "In Progress" } });
  expectStatus(done, 200, "COMPLETE");
  const completedAt = (dataOf(done).completion as Json).at as string;
  expectRefusal(await send(h, h.identities.riskOwner, "POST", treatment(f.treatRiskId, "/reopening"), { undo: true, base: { completedAt } }), 409, "COMPLETION_UNDO_UNAVAILABLE", "UNDO_BY_ANOTHER");
  const undone = await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/reopening"), { undo: true, base: { completedAt } });
  expectStatus(undone, 200, "UNDO");
  assert.equal(dataOf(undone).progress, "In Progress", "UNDO_RESTORES_PROGRESS");
  assert.equal(dataOf(undone).completion, null, "UNDO_CLEARS_COMPLETION");
  const reopened = (await historyOf(h, f.treatRiskId)).filter((row) => row.kind === "treatment-reopened");
  assert.equal(reopened.length, 1, "ONE_REOPENED_ROW");
  assert.equal(reopened[0].undo, true, "UNDO_FLAG");

  const late = await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/completion"), { evidenceStatement: "Done again", base: { progress: "In Progress" } });
  expectStatus(late, 200, "COMPLETE_AGAIN");
  const longAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  await setRisk(h, f.treatRiskId, { treatmentCompletedAt: longAgo });
  expectRefusal(await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/reopening"), { undo: true, base: { completedAt: longAgo } }), 409, "COMPLETION_UNDO_UNAVAILABLE", "UNDO_TOO_LATE");
});

test("the risk owner reopens with a reason; no reason is 400, a treatment not complete 409 TREATMENT_NOT_COMPLETE, a closed risk 409 RISK_CLOSED (D-10)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  expectRefusal(await send(h, h.identities.riskOwner, "POST", treatment(f.treatRiskId, "/reopening"), { reason: "Not done", base: { completedAt: new Date().toISOString() } }), 409, "TREATMENT_NOT_COMPLETE", "NOT_COMPLETE");
  const done = await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/completion"), { evidenceStatement: "Done", base: { progress: "Not Started" } });
  const completedAt = (dataOf(done).completion as Json).at as string;
  expectStatus(await send(h, h.identities.riskOwner, "POST", treatment(f.treatRiskId, "/reopening"), { base: { completedAt } }), 400, "NO_REASON");
  const reopened = await send(h, h.identities.riskOwner, "POST", treatment(f.treatRiskId, "/reopening"), { reason: "The restore test failed in production.", base: { completedAt } });
  expectStatus(reopened, 200, "REOPEN");
  assert.equal(dataOf(reopened).progress, "In Progress", "REOPEN_PROGRESS");
  assert.equal(dataOf(reopened).completion, null, "REOPEN_CLEARS");
  const row = (await historyOf(h, f.treatRiskId)).find((entry) => entry.kind === "treatment-reopened") as Json;
  assert.equal(row.reason, "The restore test failed in production.", "REOPEN_REASON");
  assert.ok(((row.changes as Json).fields as Json[]).some((field) => field.field === "treatmentEvidence" && field.from === "Done"), "REOPEN_HISTORY_KEEPS_EVIDENCE");
  await setRisk(h, f.treatRiskId, { closureDate: utcDate(0), closureReason: "Closed for the test" });
  expectRefusal(await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/notes"), { text: "After closure" }), 409, "RISK_CLOSED", "CLOSED");
});

test("the risk owner moves an overdue treatment's date with a reason: 200, a treatment-changed row then a status-derived row back to In Progress (D-12; G-16)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, { treatmentResolveDate: utcDate(-3) });
  expectStatus(await send(h, h.identities.owner, "PUT", treatment(f.treatRiskId, "/progress"), { progress: "In Progress", base: { progress: "Not Started" } }), 200, "IN_PROGRESS");
  assert.equal((await stored(h, f.treatRiskId)).treatmentStatus, "Overdue", "STORED_OVERDUE");
  const newDate = endOfNextMonth();
  const moved = await send(h, h.identities.riskOwner, "PATCH", treatment(f.treatRiskId), { field: "treatmentResolveDate", value: newDate, reason: "Vendor delivery slipped a month.", base: { value: utcDate(-3) } });
  expectStatus(moved, 200, "MOVE_DATE");
  assert.equal(dataOf(moved).status, "In Progress", "BACK_TO_PROGRESS");
  assert.equal(dataOf(moved).resolveDate, newDate, "NEW_DATE");
  const rows = await historyOf(h, f.treatRiskId);
  const changed = rows.findIndex((row) => row.kind === "treatment-changed");
  assert.ok(changed >= 0, "CHANGED_ROW");
  assert.equal(rows[changed].reason, "Vendor delivery slipped a month.", "CHANGED_REASON");
  assert.deepEqual(((rows[changed].changes as Json).fields as Json[])[0], { field: "treatmentResolveDate", from: utcDate(-3), to: newDate }, "CHANGED_VALUES");
  const derived = rows.slice(changed + 1).find((row) => row.kind === "status-derived") as Json;
  assert.deepEqual(((derived.changes as Json).fields as Json[])[0], { field: "treatmentStatus", from: "Overdue", to: "In Progress" }, "DERIVED_BACK");
});

test("change bounds: a past or far date, a missing or long reason are 400; an ineligible owner 409 OWNER_NOT_ELIGIBLE; an eligible owner and a plan change land (D-12)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const current = (await stored(h, f.treatRiskId)).treatmentResolveDate as string;
  const change = (body: Json) => send(h, h.identities.riskOwner, "PATCH", treatment(f.treatRiskId), body);
  expectStatus(await change({ field: "treatmentResolveDate", value: utcDate(0), reason: "Today", base: { value: current } }), 400, "DATE_TODAY");
  expectStatus(await change({ field: "treatmentResolveDate", value: utcDate(366 * 5 + 10), reason: "Far", base: { value: current } }), 400, "DATE_FAR");
  expectStatus(await change({ field: "treatmentResolveDate", value: endOfNextMonth(), base: { value: current } }), 400, "NO_REASON");
  expectStatus(await change({ field: "treatmentResolveDate", value: endOfNextMonth(), reason: "x".repeat(501), base: { value: current } }), 400, "LONG_REASON");
  const inactive = await h.createUserFixture({ email: `inactive.owner.${counter}@example.test`, username: `inactive-owner-${counter}`, displayName: "Inactive Owner", accountStatus: "inactive" });
  const owner = (await stored(h, f.treatRiskId)).treatmentOwner as Json;
  for (const [label, id] of [["INACTIVE", inactive], ["SERVICE_IDENTITY", h.users.serviceAnalystAgent]] as const) {
    expectRefusal(await change({ field: "treatmentOwner", value: id, reason: "Hand over", base: { value: owner.documentId } }), 409, "OWNER_NOT_ELIGIBLE", `OWNER_${label}`);
  }
  const handed = await change({ field: "treatmentOwner", value: h.users.otherRequestor, reason: "Hand over to the platform team.", base: { value: owner.documentId } });
  expectStatus(handed, 200, "OWNER_CHANGED");
  assert.equal((dataOf(handed).treatmentOwner as Json).documentId, h.users.otherRequestor, "NEW_OWNER");
  const releasedPlan = (await stored(h, f.treatRiskId)).treatmentPlan as string;
  const plan = await send(h, h.identities.analyst, "PATCH", treatment(f.treatRiskId), { field: "treatmentPlan", value: "Deliver a tested restore twice a year.", reason: "Twice yearly testing.", base: { value: releasedPlan } });
  expectStatus(plan, 200, "PLAN_CHANGED");
  const row = (await historyOf(h, f.treatRiskId)).filter((entry) => entry.kind === "treatment-changed").at(-1) as Json;
  assert.deepEqual(((row.changes as Json).fields as Json[])[0], { field: "treatmentPlan", from: releasedPlan, to: "Deliver a tested restore twice a year." }, "PLAN_VALUES");
});

test("Jane, the treatment owner, is refused every change with 403 TREATMENT_FIELD_NOT_PERMITTED, even with an invalid body, and holds no risk update; Bob changes it (D-12, D-13)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const before = await snapshot(h, f.treatRiskId);
  for (const body of [
    { field: "treatmentResolveDate", value: endOfNextMonth(), reason: "Mine", base: { value: null } },
    { field: "treatmentPlan", value: "My plan", reason: "Mine", base: { value: null } },
    { field: "treatmentOwner", value: h.users.otherRequestor, reason: "Mine", base: { value: null } },
    { nonsense: true },
  ]) {
    expectRefusal(await send(h, h.identities.owner, "PATCH", treatment(f.treatRiskId), body), 403, "TREATMENT_FIELD_NOT_PERMITTED", `JANE_${String((body as Json).field ?? "INVALID")}`);
  }
  expectStatus(await send(h, h.identities.owner, "PATCH", `/api/v1/risks/${f.treatRiskId}`, { treatmentPlan: "Through the risk update" }), 403, "JANE_RISK_UPDATE");
  assert.deepEqual(await snapshot(h, f.treatRiskId), before, "JANE_CHANGED_SOMETHING");
  const current = (await stored(h, f.treatRiskId)).treatmentResolveDate as string;
  expectStatus(await send(h, h.identities.analyst, "PATCH", treatment(f.treatRiskId), { field: "treatmentResolveDate", value: endOfNextMonth(), reason: "Analyst moved it.", base: { value: current } }), 200, "BOB_CHANGES");
});

const ownerRead = (riskId: string) => `/api/v1/my_risks/${encodeURIComponent(riskId)}`;

test("the risk owner sets progress and completes the treatment, each recorded in the risk owner's part (D-10, D-13)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const set = await send(h, h.identities.riskOwner, "PUT", treatment(f.treatRiskId, "/progress"), { progress: "In Progress", base: { progress: "Not Started" } });
  expectStatus(set, 200, "RISK_OWNER_SETS_PROGRESS");
  assert.equal(dataOf(set).progress, "In Progress", "RISK_OWNER_PROGRESS");
  const progressRow = (await historyOf(h, f.treatRiskId)).find((row) => row.kind === "progress-set") as Json;
  assert.equal((progressRow.actor as Json).documentId, h.users.riskOwner, "RISK_OWNER_PROGRESS_ACTOR");
  assert.equal((progressRow.changes as Json).actorPart, "risk-owner", "RISK_OWNER_PROGRESS_PART");
  const done = await send(h, h.identities.riskOwner, "POST", treatment(f.treatRiskId, "/completion"), { evidenceStatement: "Restore test report RT-9, signed off.", base: { progress: "In Progress" } });
  expectStatus(done, 200, "RISK_OWNER_COMPLETES");
  const completion = dataOf(done).completion as Json;
  assert.equal((completion.by as Json).documentId, h.users.riskOwner, "RISK_OWNER_COMPLETED_BY");
  assert.equal(completion.part, "risk-owner", "RISK_OWNER_COMPLETED_PART");
  assert.equal(dataOf(done).progress, "Complete", "RISK_OWNER_COMPLETE");
});

test("Bob, a Security Analyst, sets progress, completes and reopens the treatment with a reason, each recorded as the Security Analyst (D-10, D-13)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const set = await send(h, h.identities.analyst, "PUT", treatment(f.treatRiskId, "/progress"), { progress: "In Progress", base: { progress: "Not Started" } });
  expectStatus(set, 200, "BOB_SETS_PROGRESS");
  const done = await send(h, h.identities.analyst, "POST", treatment(f.treatRiskId, "/completion"), { evidenceStatement: "The analyst checked the restore report.", base: { progress: "In Progress" } });
  expectStatus(done, 200, "BOB_COMPLETES");
  const completion = dataOf(done).completion as Json;
  assert.equal((completion.by as Json).documentId, h.users.analyst, "BOB_COMPLETED_BY");
  assert.equal(completion.part, "security-analyst", "BOB_COMPLETED_PART");
  const reopened = await send(h, h.identities.analyst, "POST", treatment(f.treatRiskId, "/reopening"), { reason: "The report covers the wrong system.", base: { completedAt: completion.at } });
  expectStatus(reopened, 200, "BOB_REOPENS");
  assert.equal(dataOf(reopened).progress, "In Progress", "BOB_REOPEN_PROGRESS");
  const rows = await historyOf(h, f.treatRiskId);
  const parts = Object.fromEntries(["progress-set", "treatment-completed", "treatment-reopened"].map((kind) => [kind, ((rows.find((row) => row.kind === kind) as Json).changes as Json).actorPart]));
  assert.deepEqual(parts, { "progress-set": "security-analyst", "treatment-completed": "security-analyst", "treatment-reopened": "security-analyst" }, "BOB_PARTS");
  assert.equal((rows.find((row) => row.kind === "treatment-reopened") as Json).reason, "The report covers the wrong system.", "BOB_REOPEN_REASON");
});

test("BT-01: a tracked treatment whose only date is its target date moves it, the served governing date being the base (D-12; G-16)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const target = utcDate(20);
  await setRisk(h, f.treatRiskId, { treatmentResolveDate: null, targetDate: target });
  const read = await send(h, h.identities.riskOwner, "GET", ownerRead(f.treatRiskId));
  expectStatus(read, 200, "OWNER_READ");
  assert.equal((dataOf(read).tracking as Json).resolveDate, target, "SERVED_GOVERNING_DATE");
  const newDate = endOfNextMonth();
  const moved = await send(h, h.identities.riskOwner, "PATCH", treatment(f.treatRiskId), { field: "treatmentResolveDate", value: newDate, reason: "The vendor fixed the delivery date.", base: { value: target } });
  expectStatus(moved, 200, "MOVE_TARGET_ONLY_DATE");
  assert.equal(dataOf(moved).resolveDate, newDate, "NEW_DATE");
  const row = (await historyOf(h, f.treatRiskId)).filter((entry) => entry.kind === "treatment-changed").at(-1) as Json;
  assert.deepEqual(((row.changes as Json).fields as Json[])[0], { field: "treatmentResolveDate", from: target, to: newDate }, "CHANGED_FROM_THE_GOVERNING_DATE");
});

test("BT-03: an earlier release stored Complete without completion facts is offered reopening, never progress or completion, and reopens on its state (D-07, D-10)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  await setRisk(h, f.treatRiskId, { treatmentProgress: null, treatmentStatus: "Complete", treatmentCompletedAt: null, treatmentCompletedBy: null, treatmentEvidence: null });
  const read = await send(h, h.identities.owner, "GET", ownerRead(f.treatRiskId));
  expectStatus(read, 200, "OWNER_READ");
  const acts = dataOf(read).allowedActs as string[];
  assert.equal((dataOf(read).tracking as Json).progress, "Complete", "EFFECTIVE_PROGRESS");
  assert.equal((dataOf(read).tracking as Json).completion, null, "NO_COMPLETION_FACTS");
  assert.deepEqual(["set-progress", "complete", "reopen-treatment"].map((act) => acts.includes(act)), [false, false, true], `OWNER_ACTS ${acts.join(",")}`);
  const detail = await send(h, h.identities.analyst, "GET", `/api/v1/risks/${encodeURIComponent(f.treatRiskId)}`);
  expectStatus(detail, 200, "REGISTER_DETAIL");
  const analystActs = dataOf(detail).allowedActs as string[];
  assert.deepEqual(["set-progress", "complete", "reopen-treatment"].map((act) => analystActs.includes(act)), [false, false, true], `ANALYST_ACTS ${analystActs.join(",")}`);
  const reopened = await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/reopening"), { reason: "Recorded complete before CSRM tracked it; the restore was never tested.", base: { completedAt: "1970-01-01T00:00:00.000Z" } });
  expectStatus(reopened, 200, "REOPEN_STORED_COMPLETE");
  assert.equal(dataOf(reopened).progress, "In Progress", "REOPENED_PROGRESS");
  expectRefusal(await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/reopening"), { reason: "Again", base: { completedAt: "1970-01-01T00:00:00.000Z" } }), 409, "TREATMENT_NOT_COMPLETE", "REOPEN_AGAIN");
});

test("BT-03 (pilot ruling 4): the reopening base is ignored only when no completion is stored; with one stored, a stale base or the fixed instant is 409 TREATMENT_CHANGED", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const reopen = (completedAt: string) => send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/reopening"), { reason: "The restore test failed in production.", base: { completedAt } });
  // No completion stored: any instant is read as no base at all.
  await setRisk(h, f.treatRiskId, { treatmentProgress: null, treatmentStatus: "Complete", treatmentCompletedAt: null, treatmentCompletedBy: null, treatmentEvidence: null });
  expectStatus(await reopen("2001-02-03T04:05:06.000Z"), 200, "NO_COMPLETION_ANY_INSTANT");
  // A completion stored: the base must be its instant.
  const done = await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/completion"), { evidenceStatement: "Restore test report RT-9", base: { progress: "In Progress" } });
  expectStatus(done, 200, "COMPLETE");
  const completedAt = (dataOf(done).completion as Json).at as string;
  const before = await snapshot(h, f.treatRiskId);
  for (const [label, base] of [["FIXED_INSTANT", "1970-01-01T00:00:00.000Z"], ["STALE", new Date(Date.parse(completedAt) - 1000).toISOString()]] as const) {
    const stale = await reopen(base);
    expectRefusal(stale, 409, "TREATMENT_CHANGED", `STORED_COMPLETION_${label}`);
    assert.equal((((stale.body.error as Json).details as Json).current as Json).progress, "Complete", `STORED_COMPLETION_${label}_CURRENT`);
  }
  assert.deepEqual(await snapshot(h, f.treatRiskId), before, "STALE_REOPENING_CHANGED_PERSISTENCE");
  expectStatus(await reopen(completedAt), 200, "STORED_COMPLETION_CURRENT_BASE");
});

test("BT-04: a person who is the executive approver and the treatment owner acts in the treatment owner's part (D-13, D-19)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h, { treatmentOwner: h.users.executiveApprover });
  const set = await send(h, h.identities.executiveApprover, "PUT", treatment(f.treatRiskId, "/progress"), { progress: "In Progress", base: { progress: "Not Started" } });
  expectStatus(set, 200, "APPROVER_AS_TREATMENT_OWNER");
  const row = (await historyOf(h, f.treatRiskId)).find((entry) => entry.kind === "progress-set") as Json;
  assert.equal((row.changes as Json).actorPart, "treatment-owner", "ACTOR_PART");
  const note = await send(h, h.identities.executiveApprover, "POST", treatment(f.treatRiskId, "/notes"), { text: "Started as the treatment owner." });
  expectStatus(note, 201, "NOTE");
  assert.equal(dataOf(note).authorPart, "treatment-owner", "NOTE_PART");
});

/*
 * Phase 22 (22-06; ruling 13; docs/contract-gaps/phase-20-followup-amendment.md item 3): a reopening that has no
 * completion to name sends `base: { completedAt: null }`. A null base matches only a risk stored with no completion
 * instant; on a risk with one it is stale, 409 TREATMENT_CHANGED with the current facts; a body without a base stays 400.
 */
test("a reopening of an earlier release stored Complete sends a null base; the same body on a completed risk is 409 TREATMENT_CHANGED (ruling 13)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const reopenWith = (body: unknown) => send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/reopening"), body);
  const nullBase = { reason: "Recorded complete before CSRM tracked it; the restore was never tested.", base: { completedAt: null } };
  expectStatus(await reopenWith({ reason: "No base at all." }), 400, "NO_BASE");
  await setRisk(h, f.treatRiskId, { treatmentProgress: null, treatmentStatus: "Complete", treatmentCompletedAt: null, treatmentCompletedBy: null, treatmentEvidence: null });
  expectStatus(await reopenWith({ reason: "No base at all." }), 400, "NO_BASE_STORED_COMPLETE");
  const reopened = await reopenWith(nullBase);
  expectStatus(reopened, 200, "NULL_BASE_STORED_COMPLETE");
  assert.equal(dataOf(reopened).progress, "In Progress", "REOPENED_PROGRESS");

  const done = await send(h, h.identities.owner, "POST", treatment(f.treatRiskId, "/completion"), { evidenceStatement: "Restore test report RT-11", base: { progress: "In Progress" } });
  expectStatus(done, 200, "COMPLETE");
  const before = await snapshot(h, f.treatRiskId);
  const stale = await reopenWith(nullBase);
  expectRefusal(stale, 409, "TREATMENT_CHANGED", "NULL_BASE_ON_A_COMPLETION");
  const current = ((stale.body.error as Json).details as Json).current as Json;
  assert.equal(current.progress, "Complete", "THE_CURRENT_FACTS");
  assert.equal((current.completion as Json).at, (dataOf(done).completion as Json).at, "THE_CURRENT_COMPLETION");
  assert.deepEqual(await snapshot(h, f.treatRiskId), before, "A_STALE_NULL_BASE_CHANGED_PERSISTENCE");
  expectStatus(await reopenWith({ ...nullBase, base: { completedAt: "not an instant" } }), 400, "AN_UNREADABLE_INSTANT_STAYS_400");
});
