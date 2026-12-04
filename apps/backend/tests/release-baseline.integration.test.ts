import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { withAssessmentMovedUnderTheLock } from "./helpers/assessment-move";
import { readExportCsv } from "./helpers/export-files";
import { buildCsvBytes } from "./helpers/spreadsheet-fixtures";
import { seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness, type ReleasedTrackedAssessment } from "./helpers/strapi-http-harness";

/*
 * 20-05 (D-05, D-06, D-30; 18-REVIEW BB-03; research §R9, Pitfall 2): a post-release write keeps the released record as
 * released. Every write here goes through the running Strapi's own withReleasedRiskMutation (loaded from its dist, so it
 * shares the server's lock queues), and every released read is taken through the API before and after: Jane's participant
 * detail, risks and control implementations, Bob's analyst detail (Phase 18's risk table read), the released export and
 * Phase 18's risk table export.
 */

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const RISK_UID = "api::csrm-risk.csrm-risk";
const CONTROL_UID = "api::csrm-control-implementation.csrm-control-implementation";
const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";

type Mutation = (context: { risk: Json; assessment: Json; trx: unknown; afterCommit: (work: () => Promise<void> | void) => void; today: string }) => Promise<unknown>;
type WrapperModule = {
  withReleasedRiskMutation: (input: Json & { mutate: Mutation }) => Promise<unknown>;
};

/* The server's own module instance: the compiled source under the running Strapi's dist. */
async function wrapper(h: Harness): Promise<WrapperModule> {
  return h.withBackendFixture(async (backend) => {
    const root = (backend as unknown as { dirs: { dist: { root: string } } }).dirs.dist.root;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(path.join(root, "src/csrm/treatment/release-baseline.js")) as WrapperModule;
  });
}

type Documents = {
  findOne: (query: Json) => Promise<Json | null>;
  findMany: (query: Json) => Promise<Json[]>;
  update: (query: { documentId: string; data: Json }) => Promise<Json>;
};

function documents(h: Harness, uid: string): Promise<Documents> {
  return h.withBackendFixture(async (backend) => backend.documents(uid as never) as unknown as Documents);
}

async function write(h: Harness, input: { riskId: string; actor: string | null; mutate: Mutation; requestLock?: "held" }): Promise<unknown> {
  const module = await wrapper(h);
  return h.withBackendFixture(async (backend) => module.withReleasedRiskMutation({
    strapi: backend,
    riskDocumentId: input.riskId,
    actor: input.actor === null ? null : { documentId: input.actor },
    source: input.actor === null ? "scheduled-run" : "post-release",
    now: new Date(),
    mutate: input.mutate,
  }));
}

/* A risk's field change inside the wrapper's transaction, through the Document Service (which joins it). */
function setRisk(h: Harness, data: Json): Mutation {
  return async ({ risk }) => (await documents(h, RISK_UID)).update({ documentId: String(risk.documentId), data });
}

async function readJson(h: Harness, pathname: string, identity: string, init?: RequestInit): Promise<unknown> {
  const response = await h.request({ path: pathname, identity, init });
  const text = await response.text();
  assert.equal(response.status, 200, `READ_${pathname}: ${response.status} ${text.slice(0, 500)}`);
  return (JSON.parse(text) as { data: unknown }).data;
}

async function readCsv(h: Harness, pathname: string, identity: string, init?: RequestInit): Promise<string[][]> {
  const response = await h.request({ path: pathname, identity, init });
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(response.status, 200, `EXPORT_${pathname}: ${response.status} ${bytes.toString("utf8").slice(0, 500)}`);
  return readExportCsv(bytes);
}

const TABLE_COLUMNS = [
  "riskNumber", "residualLikelihood", "highestResidualConsequence", "residualRating", "residualRatingOverrideReason", "residualRatingRationale",
  "controlEffectiveness", "treatmentPlan", "treatmentOwner", "treatmentResolveDate", "treatmentStatus", "closureDate", "isExempted",
  "exemptionReviewDate", "mitigationControls",
];

/* Every released read the plan names, as the API serves it now. */
async function releasedReads(h: Harness, fixture: ReleasedTrackedAssessment): Promise<Json> {
  const assessment = `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}`;
  const tableBody = { format: "csv", timeZone: "UTC", columns: TABLE_COLUMNS, sort: [{ key: "riskNumber", direction: "asc" }], filters: [], show: "active" };
  return {
    participantDetail: await readJson(h, assessment, h.identities.owner),
    participantRisks: await readJson(h, `${assessment}/risks`, h.identities.owner),
    participantControls: await readJson(h, `/api/v1/risks/${encodeURIComponent(fixture.treatRiskId)}/control_implementations`, h.identities.owner),
    analystDetail: await readJson(h, assessment, h.identities.analyst),
    analystRisks: await readJson(h, `${assessment}/risks`, h.identities.analyst),
    releasedRisksCsv: await readCsv(h, `${assessment}/export?format=csv&table=risks&timeZone=UTC`, h.identities.owner),
    releasedControlsCsv: await readCsv(h, `${assessment}/export?format=csv&table=mitigation-controls&timeZone=UTC`, h.identities.analyst),
    riskTableCsv: await readCsv(h, `${assessment}/risks/export`, h.identities.analyst, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(tableBody),
    }),
  };
}

async function baselineRows(h: Harness, riskId: string): Promise<Json[]> {
  return (await documents(h, HISTORY_UID)).findMany({ filters: { kind: { $eq: "release-baseline" }, risk: { documentId: { $eq: riskId } } } });
}

async function liveRisk(h: Harness, riskId: string): Promise<Json> {
  const risk = await (await documents(h, RISK_UID)).findOne({ documentId: riskId, populate: { closedBy: true, controlImplementations: true } });
  assert.ok(risk, "LIVE_RISK_GONE");
  return risk;
}

function assertSameReads(after: Json, before: Json, label: string): void {
  for (const key of Object.keys(before)) assert.deepEqual(after[key], before[key], `${label}_${key}_CHANGED`);
}

test("a post-release write of progress, resolve date, residual rating, control delivery and closure, then a scheduled status write, leave every released read as released, with one baseline (D-06, D-30)", async () => {
  const h = await harnessPromise;
  const fixture = await seedReleasedTrackedAssessment(h, { label: "deep equal" });
  const before = await releasedReads(h, fixture);
  assert.equal((await baselineRows(h, fixture.treatRiskId)).length, 0, "BASELINE_BEFORE_ANY_WRITE");

  const bob = h.users.analyst;
  await write(h, { riskId: fixture.treatRiskId, actor: fixture.treatmentOwner, mutate: setRisk(h, { treatmentProgress: "In Progress" }) });
  assert.equal((await baselineRows(h, fixture.treatRiskId)).length, 1, "FIRST_WRITE_WROTE_NO_BASELINE");
  assertSameReads(await releasedReads(h, fixture), before, "AFTER_PROGRESS");

  await write(h, { riskId: fixture.treatRiskId, actor: fixture.riskOwner, mutate: setRisk(h, { treatmentResolveDate: "2027-12-31" }) });
  await write(h, {
    riskId: fixture.treatRiskId, actor: bob,
    mutate: setRisk(h, { residualLikelihood: "Unlikely", highestResidualConsequence: "Minor", residualRating: "Low", residualRatingRationale: "Restore tested", controlEffectiveness: "Effective" }),
  });
  await write(h, {
    riskId: fixture.treatRiskId, actor: bob,
    mutate: async () => (await documents(h, CONTROL_UID)).update({ documentId: fixture.controlImplementationId, data: { controlStatus: "Implemented", implementedDate: "2026-11-20", effectivenessRating: "Effective", evidence: "Restore test report" } }),
  });
  await write(h, { riskId: fixture.treatRiskId, actor: null, mutate: setRisk(h, { treatmentStatus: "Overdue" }) });
  await write(h, { riskId: fixture.treatRiskId, actor: bob, mutate: setRisk(h, { closureDate: "2026-11-29", closedBy: bob, closureReason: "Restore delivered and tested" }) });

  assertSameReads(await releasedReads(h, fixture), before, "AFTER_EVERY_WRITE");
  const live = await liveRisk(h, fixture.treatRiskId);
  assert.equal(live.treatmentProgress, "In Progress", "LIVE_PROGRESS");
  assert.equal(live.treatmentResolveDate, "2027-12-31", "LIVE_RESOLVE_DATE");
  assert.equal(live.residualRating, "Low", "LIVE_RESIDUAL");
  assert.equal(live.treatmentStatus, "Overdue", "LIVE_STATUS");
  assert.equal(live.closureDate, "2026-11-29", "LIVE_CLOSURE");
  assert.equal((live.closedBy as Json | null)?.documentId, bob, "LIVE_CLOSED_BY");
  assert.equal(((live.controlImplementations as Json[])[0]).controlStatus, "Implemented", "LIVE_CONTROL_STATUS");
  const rows = await baselineRows(h, fixture.treatRiskId);
  assert.equal(rows.length, 1, "NOT_ONE_BASELINE");
  assert.equal(rows[0].sourceKind, "post-release", "BASELINE_NOT_FROM_THE_FIRST_WRITE");
  assert.equal(((rows[0].changes as Json).baseline as Json & { risk: Json }).risk.residualRating, "High", "BASELINE_NOT_AS_RELEASED");
  // The Accept risk was never written: no baseline, and its reads never moved.
  assert.equal((await baselineRows(h, fixture.acceptRiskId)).length, 0, "UNWRITTEN_RISK_HAS_A_BASELINE");
});

test("a scheduled run's first write records the baseline with no actor (D-19)", async () => {
  const h = await harnessPromise;
  const fixture = await seedReleasedTrackedAssessment(h, { label: "scheduled first" });
  await write(h, { riskId: fixture.treatRiskId, actor: null, mutate: setRisk(h, { treatmentStatus: "Overdue" }) });
  const rows = await (await documents(h, HISTORY_UID)).findMany({ filters: { kind: { $eq: "release-baseline" }, risk: { documentId: { $eq: fixture.treatRiskId } } }, populate: { actor: true } });
  assert.equal(rows.length, 1, "NOT_ONE_BASELINE");
  assert.equal(rows[0].sourceKind, "scheduled-run", "BASELINE_SOURCE");
  assert.equal(rows[0].actor, null, "SCHEDULED_BASELINE_NAMES_A_PERSON");
});

test("two concurrent writes to one released risk serialise and both land, with one baseline (BB-03)", async () => {
  const h = await harnessPromise;
  const fixture = await seedReleasedTrackedAssessment(h, { label: "concurrent" });
  await Promise.all([
    write(h, { riskId: fixture.treatRiskId, actor: fixture.treatmentOwner, mutate: setRisk(h, { treatmentProgress: "In Progress" }) }),
    write(h, { riskId: fixture.treatRiskId, actor: fixture.riskOwner, mutate: setRisk(h, { treatmentPlan: "Deliver and test a restore twice." }) }),
  ]);
  const live = await liveRisk(h, fixture.treatRiskId);
  assert.equal(live.treatmentProgress, "In Progress", "FIRST_WRITE_LOST");
  assert.equal(live.treatmentPlan, "Deliver and test a restore twice.", "SECOND_WRITE_LOST");
  assert.equal((await baselineRows(h, fixture.treatRiskId)).length, 1, "NOT_ONE_BASELINE");
});

test("an assessment moved to another request between the first read and the locks is refused 409 ASSESSMENT_CHANGED, with nothing written (BB-03)", async () => {
  const h = await harnessPromise;
  const fixture = await seedReleasedTrackedAssessment(h, { label: "moved" });
  const elsewhere = await h.createFixtureDocument(REQUEST_UID, { requestNumber: "REQ-RT-MOVEDTO", title: "Moved to", requestStatus: "closed", requestor: h.users.owner, assignedAnalyst: h.users.analyst });
  const beforeRisk = await liveRisk(h, fixture.treatRiskId);
  const { result, moved } = await withAssessmentMovedUnderTheLock(h, { assessmentId: fixture.assessmentId, toRequestId: elsewhere }, async () => {
    try {
      await write(h, { riskId: fixture.treatRiskId, actor: fixture.treatmentOwner, mutate: setRisk(h, { treatmentProgress: "In Progress" }) });
      return null;
    } catch (error) {
      return error as { status?: number; reason?: string };
    }
  });
  assert.equal(moved, true, "THE_MOVE_NEVER_RAN");
  assert.equal(result?.status, 409, "MOVED_NOT_409");
  assert.equal(result?.reason, "ASSESSMENT_CHANGED", "MOVED_NOT_ASSESSMENT_CHANGED");
  assert.deepEqual(await liveRisk(h, fixture.treatRiskId), beforeRisk, "MOVED_WRITE_CHANGED_THE_RISK");
  assert.equal((await baselineRows(h, fixture.treatRiskId)).length, 0, "MOVED_WRITE_LEFT_A_BASELINE");
});

test("afterCommit work runs after a committed write and never after one that throws; a throw after the baseline leaves neither the baseline nor the change", async () => {
  const h = await harnessPromise;
  const fixture = await seedReleasedTrackedAssessment(h, { label: "after commit" });
  const ran: string[] = [];
  const beforeRisk = await liveRisk(h, fixture.treatRiskId);
  await assert.rejects(write(h, {
    riskId: fixture.treatRiskId, actor: fixture.treatmentOwner,
    mutate: async (context) => {
      await setRisk(h, { treatmentProgress: "In Progress" })(context);
      context.afterCommit(() => { ran.push("rolled-back"); });
      throw new Error("FAIL_AFTER_THE_CHANGE");
    },
  }), /FAIL_AFTER_THE_CHANGE/);
  assert.equal(ran.length, 0, "AFTER_COMMIT_RAN_ON_A_ROLLBACK");
  assert.deepEqual(await liveRisk(h, fixture.treatRiskId), beforeRisk, "ROLLED_BACK_WRITE_CHANGED_THE_RISK");
  assert.equal((await baselineRows(h, fixture.treatRiskId)).length, 0, "ROLLED_BACK_WRITE_LEFT_A_BASELINE");

  let seenInside: number | null = null;
  await write(h, {
    riskId: fixture.treatRiskId, actor: fixture.treatmentOwner,
    mutate: async (context) => {
      await setRisk(h, { treatmentProgress: "In Progress" })(context);
      context.afterCommit(async () => {
        ran.push("committed");
        seenInside = (await baselineRows(h, fixture.treatRiskId)).length;
      });
    },
  });
  assert.deepEqual(ran, ["committed"], "AFTER_COMMIT_DID_NOT_RUN_ONCE");
  assert.equal(seenInside, 1, "AFTER_COMMIT_RAN_BEFORE_THE_COMMIT");
});

/*
 * 20-05 Task 2 (D-05): every pre-release write path still refuses a released risk, with persistence deep-equal. Bob is
 * the request's assigned analyst, so each refusal is the released assessment's, never his authority's.
 */
async function persistence(h: Harness, fixture: ReleasedTrackedAssessment): Promise<unknown> {
  const byAssessment = { assessment: { documentId: { $eq: fixture.assessmentId } } };
  const riskIds = [fixture.treatRiskId, fixture.acceptRiskId];
  return {
    risks: await (await documents(h, RISK_UID)).findMany({ filters: byAssessment, sort: ["riskNumber:asc"], populate: { riskOwner: true, treatmentOwner: true, executiveApprover: true } }),
    controls: await (await documents(h, CONTROL_UID)).findMany({ filters: { risk: { documentId: { $in: riskIds } } }, sort: ["id:asc"] }),
    history: await (await documents(h, HISTORY_UID)).findMany({ filters: byAssessment, sort: ["id:asc"] }),
  };
}

async function reasonOf(response: Response): Promise<{ status: number; reason: unknown; text: string }> {
  const text = await response.text();
  let reason: unknown = null;
  try {
    reason = (JSON.parse(text) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason ?? null;
  } catch {
    reason = null;
  }
  return { status: response.status, reason, text };
}

test("every pre-release write path refuses a released risk with 409 ASSESSMENT_NOT_MUTABLE and changes nothing (D-05)", async () => {
  const h = await harnessPromise;
  // The import commit needs a preview the analyst reviewed while the assessment could change: taken before release.
  let importBytes: Buffer = Buffer.alloc(0);
  let previewDigest = "";
  const fixture = await seedReleasedTrackedAssessment(h, {
    label: "old paths",
    beforeRelease: async ({ assessmentId, treatRiskNumber }) => {
      importBytes = buildCsvBytes(["Risk number,Comments", `${treatRiskNumber},Imported after release`]);
      const previewed = await h.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}/risk_imports/risks/preview`, identity: h.identities.analyst, init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes: importBytes }) } });
      const text = await previewed.text();
      assert.equal(previewed.status, 200, `PREVIEW_BEFORE_RELEASE: ${text.slice(0, 300)}`);
      previewDigest = String(((JSON.parse(text) as { data: Json }).data).previewDigest);
    },
  });
  const assessment = `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}`;
  const json = (method: string, body?: unknown): RequestInit => (body === undefined ? { method } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const paths: ReadonlyArray<readonly [string, () => Promise<Response>, string]> = [
    ["RISK_UPDATE", () => h.request({ path: `/api/v1/risks/${fixture.treatRiskId}`, identity: h.identities.analyst, init: json("PATCH", { treatmentPlan: "Changed after release" }) }), "ASSESSMENT_NOT_MUTABLE"],
    ["RISK_CREATE", () => h.request({ path: `${assessment}/risks`, identity: h.identities.analyst, init: json("POST", { riskStatement: "A risk added after release" }) }), "ASSESSMENT_NOT_MUTABLE"],
    ["RISK_TABLE_SAVE", () => h.request({ path: `${assessment}/risk_changes`, identity: h.identities.analyst, init: json("POST", { updates: [{ riskId: fixture.treatRiskId, fields: { comments: "Saved from the table after release" } }] }) }), "ASSESSMENT_NOT_MUTABLE"],
    ["IMPORT_PREVIEW", () => h.request({ path: `${assessment}/risk_imports/risks/preview`, identity: h.identities.analyst, init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes: importBytes }) } }), "ASSESSMENT_NOT_MUTABLE"],
    ["IMPORT_COMMIT", () => h.request({ path: `${assessment}/risk_imports/risks/commit`, identity: h.identities.analyst, init: { method: "POST", body: h.createCsvMultipart({ filename: "risks.csv", bytes: importBytes, digest: previewDigest, confirmed: true }) } }), "ASSESSMENT_NOT_MUTABLE"],
    ["WITHDRAWAL", () => h.request({ path: `${assessment}/risk_withdrawals`, identity: h.identities.analyst, init: json("POST", { riskIds: [fixture.acceptRiskId], reason: "Withdrawn after release" }) }), "ASSESSMENT_NOT_MUTABLE"],
    ["CONTROL_CREATE", () => h.request({ path: `/api/v1/risks/${fixture.treatRiskId}/control_implementations`, identity: h.identities.analyst, init: json("POST", { control: fixture.controlId, controlStatus: "Existing" }) }), "ASSESSMENT_NOT_MUTABLE"],
    ["CONTROL_UPDATE", () => h.request({ path: `/api/v1/control_implementations/${fixture.controlImplementationId}`, identity: h.identities.analyst, init: json("PATCH", { evidence: "Changed after release" }) }), "ASSESSMENT_NOT_MUTABLE"],
    ["CONTROL_REMOVE", () => h.request({ path: `/api/v1/control_implementations/${fixture.controlImplementationId}`, identity: h.identities.analyst, init: json("DELETE") }), "ASSESSMENT_NOT_MUTABLE"],
    ["AI_REWRITE", () => h.request({ path: `/api/v1/risks/${fixture.treatRiskId}/rewrite`, identity: h.identities.analyst, init: json("POST", { focus: ["statement"] }) }), "ASSESSMENT_NOT_MUTABLE"],
  ];
  const before = await persistence(h, fixture);
  for (const [label, send, reason] of paths) {
    const refused = await reasonOf(await send());
    assert.equal(refused.status, 409, `${label}_NOT_409: ${refused.status} ${refused.text.slice(0, 300)}`);
    assert.equal(refused.reason, reason, `${label}_NOT_${reason}: ${refused.text.slice(0, 300)}`);
    assert.deepEqual(await persistence(h, fixture), before, `${label}_CHANGED_PERSISTENCE`);
  }
});

/*
 * 20-05 Task 4 (ruling 11; 18-01's decision 4): the released export's Risks sheet carries each override's reason
 * directly after its rating, the residual one through the baseline; a risk with no override has empty cells there.
 */
test("the released export carries each override's released reason after its rating, through the baseline after a post-release residual review (ruling 11)", async () => {
  const h = await harnessPromise;
  const fixture = await seedReleasedTrackedAssessment(h, { label: "override reasons", overrides: true });
  const exportPath = `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessmentId)}/export?format=csv&table=risks&timeZone=UTC`;
  const cellsOf = (table: string[][], riskNumber: string) => {
    const header = table[0];
    const row = table.find((candidate) => candidate[0] === riskNumber);
    assert.ok(row, `ROW_MISSING ${riskNumber}`);
    const at = (label: string) => {
      const index = header.indexOf(label);
      assert.ok(index >= 0, `COLUMN_MISSING ${label}`);
      return { index, value: row[index] };
    };
    return {
      inherent: at("Inherent rating"),
      inherentReason: at("Reason for overriding the inherent rating"),
      residual: at("Residual rating"),
      residualReason: at("Reason for overriding the residual rating"),
    };
  };
  const treatNumber = (await liveRisk(h, fixture.treatRiskId)).riskNumber as string;
  const acceptNumber = (await liveRisk(h, fixture.acceptRiskId)).riskNumber as string;

  const before = await readCsv(h, exportPath, h.identities.owner);
  const treat = cellsOf(before, treatNumber);
  assert.equal(treat.inherentReason.index, treat.inherent.index + 1, "INHERENT_REASON_NOT_AFTER_ITS_RATING");
  assert.equal(treat.residualReason.index, treat.residual.index + 1, "RESIDUAL_REASON_NOT_AFTER_ITS_RATING");
  assert.equal(treat.inherentReason.value, "Inherent override override reasons: regulator scrutiny", "INHERENT_REASON");
  assert.equal(treat.residualReason.value, "Residual override override reasons: tested restore", "RESIDUAL_REASON");
  const accept = cellsOf(before, acceptNumber);
  assert.deepEqual([accept.inherentReason.value, accept.residualReason.value], ["", ""], "NO_OVERRIDE_NOT_EMPTY");

  // A post-release residual review changes the live reason; the released export keeps the released one.
  await write(h, {
    riskId: fixture.treatRiskId, actor: h.users.analyst,
    mutate: setRisk(h, { residualRating: "Low", residualRatingOverrideReason: "Changed after release" }),
  });
  assert.equal((await liveRisk(h, fixture.treatRiskId)).residualRatingOverrideReason, "Changed after release", "LIVE_REASON_NOT_CHANGED");
  assert.deepEqual(await readCsv(h, exportPath, h.identities.owner), before, "RELEASED_EXPORT_CHANGED");
});
