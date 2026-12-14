import assert from "node:assert/strict";
import test, { after } from "node:test";

import { isRiskRating } from "../src/csrm/risk-scale";
import { loadReviewRisk } from "../src/csrm/treatment/analyst-acts";
import { decisionReviewers } from "../src/csrm/treatment/decision-review";
import { decisionReviewActFacts } from "../src/csrm/treatment/decision-review-act";
import { listMyRisks, summariseMyRisks } from "../src/csrm/treatment/my-risks-repository";
import { projectDecisionReview } from "../src/csrm/treatment/owner-risk-read";
import { riskPartsOf } from "../src/csrm/treatment/risk-people";
import { loadRiskPeople } from "../src/csrm/treatment/risk-people-repository";
import { projectTreatmentTracking } from "../src/csrm/treatment/treatment-acts";
import { readExportCsv } from "./helpers/export-files";
import { seedAwaitingExecutiveAssessment, seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness, type ReleasedTrackedAssessment } from "./helpers/strapi-http-harness";

/*
 * 20-09 (D-19 to D-21; SC3): "My risks and treatments", its summary and export, the owner risk read and its history.
 * Jane is the Treat risk's treatment owner, the risk-owner persona both risks' risk owner, Maya nobody.
 */

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

async function get(h: Harness, identity: string, pathname: string): Promise<{ status: number; body: Json; text: string }> {
  const response = await h.request({ path: pathname, identity });
  const text = await response.text();
  let body: Json = {};
  try { body = text ? JSON.parse(text) as Json : {}; } catch { body = {}; }
  return { status: response.status, body, text };
}
const ids = (body: Json) => ((body.data as Json[]) ?? []).map((item) => item.id);
const reasonOf = (body: Json) => ((body.error as Json | undefined)?.details as Json | undefined)?.reason;

let fixturePromise: Promise<ReleasedTrackedAssessment> | null = null;
const fixture = (h: Harness) => (fixturePromise ??= seedReleasedTrackedAssessment(h, { label: "my risks" }));

test("each person lists only the risks they hold a part on, with the tracking facts and next step (D-20, D-21; SC3)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const jane = await get(h, h.identities.owner, "/api/v1/my_risks?pageSize=100");
  assert.equal(jane.status, 200, jane.text.slice(0, 300));
  assert.ok(ids(jane.body).includes(f.treatRiskId), "JANE_LACKS_HER_TREATMENT");
  assert.equal(ids(jane.body).includes(f.acceptRiskId), false, "JANE_SEES_A_RISK_WITHOUT_A_PART");
  const item = (jane.body.data as Json[]).find((entry) => entry.id === f.treatRiskId) as Json;
  assert.deepEqual(item.parts, ["treatment-owner"], "JANE_PARTS");
  assert.equal(item.destination, "owner-page", "DESTINATION");
  assert.equal(item.nextStep, "update-treatment", "NEXT_STEP");
  assert.equal(((item.tracking as Json).applicable), true, "TRACKING");
  const owner = await get(h, h.identities.riskOwner, "/api/v1/my_risks?pageSize=100");
  for (const id of [f.treatRiskId, f.acceptRiskId]) assert.ok(ids(owner.body).includes(id), `RISK_OWNER_LACKS_${id}`);
  const maya = await get(h, h.identities.otherRequestor, "/api/v1/my_risks?pageSize=100");
  assert.equal(maya.status, 200, "MAYA_LIST");
  for (const id of [f.treatRiskId, f.acceptRiskId]) assert.equal(ids(maya.body).includes(id), false, `MAYA_SEES_${id}`);
  assert.equal((await get(h, h.identities.owner, "/api/v1/my_risks?colour=red")).status, 400, "UNKNOWN_QUERY");
  assert.equal((await get(h, h.identities.serviceAnalystAgent, "/api/v1/my_risks")).status, 403, "SERVICE");
});

test("the owner read answers the risk with its tracking, notes and allowed acts; refusals follow 404, then 403 (D-21)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const read = await get(h, h.identities.owner, `/api/v1/my_risks/${f.treatRiskId}`);
  assert.equal(read.status, 200, read.text.slice(0, 400));
  const data = read.body.data as Json;
  assert.deepEqual(data.parts, ["treatment-owner"], "PARTS");
  assert.ok((data.allowedActs as string[]).includes("set-progress"), "ACTS");
  assert.equal((data.allowedActs as string[]).includes("change-resolve-date"), false, "TREATMENT_OWNER_CHANGES");
  assert.equal(((data.tracking as Json).riskId), f.treatRiskId, "TRACKING");
  const maya = await get(h, h.identities.otherRequestor, `/api/v1/my_risks/${f.treatRiskId}`);
  const missing = await get(h, h.identities.otherRequestor, "/api/v1/my_risks/no-such-risk");
  assert.equal(maya.status, 404, "MAYA");
  assert.deepEqual(maya.body, missing.body, "MAYA_NOT_THE_MISSING_BODY");
  const noPart = await get(h, h.identities.owner, `/api/v1/my_risks/${f.acceptRiskId}`);
  assert.equal(noPart.status, 403, "NO_PART");
  assert.equal(reasonOf(noPart.body), "NOT_RISK_PERSON", "NO_PART_REASON");
});

test("the owner history holds the rows after release only, and the summary counts what needs the person (D-19, D-20)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const note = await h.request({ path: `/api/v1/risks/${f.treatRiskId}/treatment/notes`, identity: h.identities.owner, init: { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "Started the restore test." }) } });
  assert.equal(note.status, 201, "NOTE");
  const history = await get(h, h.identities.riskOwner, `/api/v1/my_risks/${f.treatRiskId}/history`);
  assert.equal(history.status, 200, history.text.slice(0, 300));
  const kinds = (history.body.data as Json[]).map((event) => event.kind);
  assert.deepEqual([...kinds].sort(), ["progress-noted", "release-baseline"], `POST_RELEASE_ONLY ${kinds.join(",")}`);
  const noted = (history.body.data as Json[]).find((event) => event.kind === "progress-noted") as Json;
  assert.equal(noted.actorPart, "treatment-owner", "ACTOR_PART");
  assert.equal((noted.actor as Json).documentId, h.users.owner, "ACTOR_VISIBLE");
  const summary = await get(h, h.identities.owner, "/api/v1/my_risks/summary");
  assert.equal(summary.status, 200, "SUMMARY");
  const counts = summary.body.data as Json;
  // 20-review BT-09: needsYou is the needs-you list's total (X-10), pending decisions included, not a sum of the three.
  const needing = await get(h, h.identities.owner, "/api/v1/my_risks?show=needs-you&pageSize=100");
  assert.equal(counts.needsYou, ((needing.body.meta as Json).pagination as Json).total, "NEEDS_YOU_IS_THE_LIST");
});

test("the export holds the list's nine columns in its words, and only the viewer's rows (ruling 17)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const response = await h.request({ path: "/api/v1/my_risks/export?format=csv", identity: h.identities.owner });
  assert.equal(response.status, 200, "EXPORT");
  const table = readExportCsv(Buffer.from(await response.arrayBuffer()));
  assert.deepEqual(table[0], ["Risk", "Risk statement", "Your part", "Residual rating", "Treatment", "Treatment owner", "Review by", "Next step", "Assessment"], "HEADERS");
  const numbers = table.slice(1).map((row) => row[0]);
  const treat = (await get(h, h.identities.owner, `/api/v1/my_risks/${f.treatRiskId}`)).body.data as Json;
  assert.ok(numbers.includes(String(treat.riskNumber)), "TREAT_ROW");
  const row = table.find((cells) => cells[0] === treat.riskNumber) as string[];
  assert.equal(row[2], "Treatment owner", "YOUR_PART_WORDS");
  assert.equal(row[7], "Update the treatment", "NEXT_STEP_WORDS");
});

/*
 * The Requestor layout reads the summary on every render (20-19's sidebar count). It and the list are read in a bounded
 * number of queries whatever the person's count: Jane, given 300 more risks to treat, is summarised and listed in no
 * more queries than a fixed bound, and every item equals the one-risk-at-a-time read the batch replaced.
 */
const BULK_RISKS = 300;
const QUERY_BOUND = 60;

type Strapi = Parameters<Parameters<Harness["withBackendFixture"]>[0]>[0];

/** The item as the per-risk reads answered it before the batch: the oracle the batched list must equal. */
async function oneRiskItem(strapi: Strapi, viewerDocumentId: string, riskDocumentId: string, today: string): Promise<Json | null> {
  const loaded = await loadRiskPeople(strapi, riskDocumentId);
  if (!loaded || loaded.withdrawn) return null;
  const parts = riskPartsOf(viewerDocumentId, loaded.people);
  if (parts.length === 0) return null;
  const review = await loadReviewRisk(strapi, riskDocumentId) as Json;
  const assessment = await (strapi.documents("api::csrm-assessment.csrm-assessment") as unknown as { findOne: (q: Json) => Promise<Json | null> })
    .findOne({ documentId: loaded.assessmentDocumentId, fields: ["documentId", "assessmentNumber"] });
  assert.equal(loaded.released, true, "ORACLE_COVERS_RELEASED_RISKS");
  const facts = await projectTreatmentTracking(strapi, { loaded, risk: review, today });
  const projected = await projectDecisionReview(strapi, loaded, review, today, await decisionReviewActFacts(strapi, loaded, review, today));
  const reviewer = isRiskRating(review.residualRating)
    ? decisionReviewers({ residualRating: review.residualRating, riskOwner: loaded.people.riskOwner, executiveApprover: loaded.people.executiveApprover, eligible: () => true })
    : null;
  let nextStep: string | null = null;
  if (projected && reviewer?.allowed.includes(viewerDocumentId) && ["due-soon", "due", "overdue", "not-confirmed"].includes(projected.state)) {
    nextStep = review.isExempted === true ? "renew-exception" : "review-acceptance";
  } else if (facts.tracked && parts.some((part) => part === "treatment-owner" || part === "risk-owner")) {
    nextStep = "update-treatment";
  }
  const owner = review.treatmentOwner as Json | null;
  const text = (value: unknown) => typeof value === "string" && value !== "" ? value : null;
  return {
    id: riskDocumentId, riskNumber: text(review.riskNumber), riskStatement: text(review.riskStatement), parts, residualRating: text(review.residualRating),
    stage: "released", closed: loaded.closed,
    tracking: { applicable: facts.applicable, status: facts.status, progress: facts.progress, dueState: facts.dueState, resolveDate: facts.resolveDate },
    treatmentOwner: owner ? { documentId: String(owner.documentId), displayName: text(owner.displayName), isViewer: owner.documentId === viewerDocumentId } : null,
    decisionReview: projected ? { date: projected.date, state: projected.state } : null,
    nextStep, assessment: { id: loaded.assessmentDocumentId, assessmentNumber: text(assessment?.assessmentNumber) }, destination: "owner-page",
  };
}

async function countingQueries<T>(strapi: Strapi, action: () => Promise<T>): Promise<{ result: T; queries: number }> {
  const connection = (strapi as unknown as { db: { connection: { on: (event: string, listener: () => void) => void; off: (event: string, listener: () => void) => void } } }).db.connection;
  let queries = 0;
  const listener = () => { queries += 1; };
  connection.on("query", listener);
  try {
    return { result: await action(), queries };
  } finally {
    connection.off("query", listener);
  }
}

test("300 owned risks are summarised and listed in a bounded number of queries, each item as the one-risk read answers it (20-21)", async (t) => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
  const state = { idamboxUser: { documentId: h.users.owner }, csrmAuthorization: {} };
  await h.withBackendFixture(async (strapi) => {
    const before = await countingQueries(strapi, () => summariseMyRisks({ strapi, state, now }));
    const risks = strapi.documents("api::csrm-risk.csrm-risk") as unknown as { create: (input: Json) => Promise<Json> };
    for (let index = 0; index < BULK_RISKS; index += 1) {
      // A third overdue, a third due soon, a third later: every summary count moves.
      const resolveDate = [inDays(-5), inDays(3), inDays(90)][index % 3];
      await risks.create({ data: {
        assessment: f.assessmentId, riskNumber: `RSK-BULK-${String(index).padStart(3, "0")}`, riskStatement: `Bulk treated risk ${index}`,
        issueStatement: "Bulk", residualRating: index % 2 === 0 ? "High" : "Moderate", inherentRating: "High",
        treatmentAction: "Treat", treatmentPlan: "Bulk plan.", treatmentOwner: h.users.owner, treatmentResolveDate: resolveDate,
        ...(index % 10 === 0 ? { riskOwner: h.users.owner } : {}),
      } });
    }
    const summary = await countingQueries(strapi, () => summariseMyRisks({ strapi, state, now }));
    const list = await countingQueries(strapi, () => listMyRisks({ strapi, state, query: { pageSize: "100" }, now }));
    const all = await listMyRisks({ strapi, state, query: {}, now, paged: false });
    assert.ok(all.items.length >= BULK_RISKS, `BULK_LISTED ${all.items.length}`);
    assert.ok(summary.result.overdueTreatments >= BULK_RISKS / 3 && summary.result.dueSoonTreatments >= BULK_RISKS / 3, `BULK_COUNTED ${JSON.stringify(summary.result)}`);
    // 20-review BT-09: the query counts, recorded in the run's log (the summary now reads the pending decisions too).
    t.diagnostic(`MY_RISKS_QUERIES summary-before-bulk=${before.queries} summary=${summary.queries} list=${list.queries}`);
    assert.ok(summary.queries <= QUERY_BOUND, `SUMMARY_QUERIES ${summary.queries} (before the bulk risks ${before.queries})`);
    assert.ok(list.queries <= QUERY_BOUND, `LIST_QUERIES ${list.queries}`);
    for (const item of all.items) {
      assert.deepEqual(item, await oneRiskItem(strapi, h.users.owner, String(item.id), today), `ITEM_${String(item.riskNumber)}`);
    }
  });
  // BX-15: the query bound above proves the read is bounded; its wall-clock time depends on the runner, so it is
  // recorded in the run's log, never asserted.
  const started = Date.now();
  const response = await get(h, h.identities.owner, "/api/v1/my_risks/summary");
  assert.equal(response.status, 200, "SUMMARY_OVER_HTTP");
  t.diagnostic(`MY_RISKS_SUMMARY_OVER_HTTP ${Date.now() - started} ms`);
});

/*
 * 20-review BT-09 and WA-03 (D-20; X-10): the summary's needsYou, the sidebar's and the analyst Home's figure, equals the
 * total of the needs-you list it opens, pending decisions included: the executive approver whose approval a risk under
 * assessment waits on is counted once, by the same batched read as the list (one acceptance read per assessment).
 */
test("BT-09: the summary's needsYou equals the needs-you list's total, a pending decision counted in both (D-20; X-10)", async () => {
  const h = await harnessPromise;
  const f = await seedAwaitingExecutiveAssessment(h, { label: "my risks waiting" });
  const list = await get(h, h.identities.executiveApprover, "/api/v1/my_risks?show=needs-you&pageSize=100");
  assert.equal(list.status, 200, list.text.slice(0, 300));
  const item = (list.body.data as Json[]).find((entry) => entry.id === f.riskId);
  assert.ok(item, "THE_PENDING_DECISION_IS_NOT_LISTED");
  assert.equal(item.stage, "under-assessment", "STAGE");
  assert.equal(item.nextStep, "approve", "NEXT_STEP");
  const summary = await get(h, h.identities.executiveApprover, "/api/v1/my_risks/summary");
  assert.equal(summary.status, 200, summary.text.slice(0, 300));
  const total = ((list.body.meta as Json).pagination as Json).total;
  assert.equal((summary.body.data as Json).needsYou, total, `SUMMARY_IS_NOT_THE_LIST ${JSON.stringify(summary.body.data)}`);
});

/*
 * 20-review BT-16: the person's list is bounded (MY_RISKS_MAX), so each population read is ordered by the risk's row id
 * before its limit, and a list past the bound always keeps the same, oldest, risks.
 */
test("BT-16: each population read of My risks is ordered by the risk's row id before its bound", async () => {
  const h = await harnessPromise;
  await fixture(h);
  const state = { idamboxUser: { documentId: h.users.riskOwner }, csrmAuthorization: {} };
  const statements: string[] = [];
  await h.withBackendFixture(async (strapi) => {
    const connection = (strapi as unknown as { db: { connection: { on: (event: string, listener: (data: { sql?: string }) => void) => void; off: (event: string, listener: (data: { sql?: string }) => void) => void } } }).db.connection;
    const listener = (data: { sql?: string }) => { if (typeof data.sql === "string") statements.push(data.sql); };
    connection.on("query", listener);
    try {
      await summariseMyRisks({ strapi, state, now: new Date() });
    } finally {
      connection.off("query", listener);
    }
  });
  const population = statements.filter((sql) => /^select `r`\.`document_id` from `csrm_risks` as `r`/i.test(sql));
  assert.equal(population.length, 2, `POPULATION_READS ${population.length}`);
  for (const sql of population) assert.match(sql, /order by `r`\.`id` asc limit \?$/i, "A_POPULATION_READ_IS_UNORDERED");
});

test("BT-10: the owner read serves the newest 200 progress notes, oldest first, so a note written today always shows (D-11)", async () => {
  const h = await harnessPromise;
  const f = await seedReleasedTrackedAssessment(h, { label: "my risks notes" });
  const start = Date.UTC(2026, 0, 1);
  for (let index = 0; index < 201; index += 1) {
    await h.writeRawHistoryRowFixture({
      kind: "progress-noted", sourceKind: "post-release", risk: f.treatRiskId, assessment: f.assessmentId, actor: h.users.owner,
      occurredAt: new Date(start + index * 60_000).toISOString(), reason: `Note ${index}`, undo: false,
      changes: { schemaVersion: 1, fields: [], actorPart: "treatment-owner" },
    });
  }
  const read = await get(h, h.identities.owner, `/api/v1/my_risks/${f.treatRiskId}`);
  assert.equal(read.status, 200, read.text.slice(0, 300));
  const notes = ((read.body.data as Json).notes as Json[]).map((note) => note.text);
  assert.equal(notes.length, 200, "NOTES_BOUND");
  assert.equal(notes[0], "Note 1", "OLDEST_SERVED");
  assert.equal(notes.at(-1), "Note 200", "NEWEST_SERVED");
});

test("BT-02: a reader without a part on a risk before release is 403 NOT_RISK_PERSON, before the 409 RISK_NOT_RELEASED (record 1's order 404, 403, 400, 409)", async () => {
  const h = await harnessPromise;
  const request = await h.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", { requestNumber: "REQ-MY-DRAFT-1", title: "Unreleased", requestStatus: "under-review", requestor: h.users.owner, assignedAnalyst: h.users.analyst });
  const assessment = await h.createFixtureDocument("api::csrm-assessment.csrm-assessment", { assessmentNumber: "ASM-2026-MYDRAFT1", assessmentStatus: "in-review", assessmentRequest: request });
  const risk = await h.createRiskRegisterFixture(assessment, { riskNumber: "RSK-MY-DRAFT-1", riskStatement: "Unreleased", treatmentAction: "Treat", riskOwner: h.users.riskOwner });
  const bob = await get(h, h.identities.analyst, `/api/v1/my_risks/${risk}`);
  assert.equal(bob.status, 403, `BOB_NO_PART ${bob.text.slice(0, 300)}`);
  assert.equal(reasonOf(bob.body), "NOT_RISK_PERSON", "BOB_NO_PART_REASON");
});

/*
 * BX-12 (D-21; cross-cutting check 2): an unrelated Requestor reads and acts on a tracked risk exactly as on a fabricated
 * id, the same 404 status and body, on every Phase 20 owner route.
 */
test("Maya gets the fabricated id's 404, status and body, on every owner read, act, evidence and history route (D-21)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const upload = (): RequestInit => {
    const data = new FormData();
    data.append("file", new Blob([Buffer.from("x\n", "utf8")], { type: "text/plain" }), "a.txt");
    return { method: "POST", body: data };
  };
  const routes: Array<[string, (risk: string) => string, () => RequestInit | undefined]> = [
    ["OWNER_READ", (risk) => `/api/v1/my_risks/${risk}`, () => undefined],
    ["OWNER_HISTORY", (risk) => `/api/v1/my_risks/${risk}/history`, () => undefined],
    ["PROGRESS", (risk) => `/api/v1/risks/${risk}/treatment/progress`, () => json("PUT", { progress: "In Progress", base: { progress: "Not Started" } })],
    ["NOTE", (risk) => `/api/v1/risks/${risk}/treatment/notes`, () => json("POST", { text: "A note." })],
    ["COMPLETION", (risk) => `/api/v1/risks/${risk}/treatment/completion`, () => json("POST", { evidenceStatement: "Done.", base: { progress: "Not Started" } })],
    ["REOPENING", (risk) => `/api/v1/risks/${risk}/treatment/reopening`, () => json("POST", { reason: "Again.", base: { completedAt: "2026-11-01T00:00:00.000Z" } })],
    ["CHANGE", (risk) => `/api/v1/risks/${risk}/treatment`, () => json("PATCH", { field: "treatmentPlan", value: "A plan.", reason: "Why.", base: { value: null } })],
    ["EVIDENCE_LIST", (risk) => `/api/v1/risks/${risk}/evidence`, () => undefined],
    ["EVIDENCE_UPLOAD", (risk) => `/api/v1/risks/${risk}/evidence`, upload],
    ["EVIDENCE_CONTENT", (risk) => `/api/v1/risks/${risk}/evidence/no-such-file/content`, () => undefined],
    ["EVIDENCE_REMOVAL", (risk) => `/api/v1/risks/${risk}/evidence/no-such-file/removal`, () => json("PUT", { data: { removed: true } })],
    ["DECISION_REVIEW", (risk) => `/api/v1/risks/${risk}/decision_reviews`, () => json("POST", { outcome: "confirmed", rationale: "Why.", base: { reviewDate: null } })],
  ];
  for (const [label, path, init] of routes) {
    for (const risk of [f.treatRiskId, f.acceptRiskId]) {
      const real = await h.request({ path: path(risk), identity: h.identities.otherRequestor, ...(init() ? { init: init() } : {}) });
      const fabricated = await h.request({ path: path("no-such-risk"), identity: h.identities.otherRequestor, ...(init() ? { init: init() } : {}) });
      const [realText, fabricatedText] = [await real.text(), await fabricated.text()];
      assert.equal(real.status, 404, `${label}_STATUS ${realText.slice(0, 200)}`);
      assert.equal(fabricated.status, 404, `${label}_FABRICATED_STATUS`);
      assert.deepEqual(JSON.parse(realText || "{}"), JSON.parse(fabricatedText || "{}"), `${label}_BODY`);
    }
  }
});

/*
 * BX-10 (D-20, D-21; RISK-05 criterion 1; X-10): each filter of the person's list, the risk owner's risk before release
 * from the assessment's gate on (and never Maya's or the requestor's without a part), and a decision review in its lead
 * counted in reviewsDue and in needsYou, which equals the needs-you list's total and is above zero.
 */
const utcDate = (offsetDays: number): string => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)).toISOString().slice(0, 10);
};

test("BX-10: the list's filters and sorts, a risk before release from the gate on, and a review due counted in needsYou (D-20)", async () => {
  const h = await harnessPromise;
  const f = await seedReleasedTrackedAssessment(h, { label: "my risks filters", treatmentResolveDate: utcDate(3) });
  const list = async (identity: string, query: string) => {
    const reply = await get(h, identity, `/api/v1/my_risks?pageSize=100&${query}`);
    assert.equal(reply.status, 200, `LIST_${query}: ${reply.text.slice(0, 300)}`);
    return reply;
  };
  const owner = h.identities.riskOwner;
  const jane = h.identities.owner;
  const mine = `assessment=${encodeURIComponent(f.assessmentId)}`;
  const reviewsBefore = ((await get(h, owner, "/api/v1/my_risks/summary")).body.data as Json).reviewsDue as number;
  await h.updateFixtureDocument("api::csrm-risk.csrm-risk", f.acceptRiskId, { decisionReviewDate: utcDate(3) });

  const all = await list(owner, mine);
  const treat = (all.body.data as Json[]).find((item) => item.id === f.treatRiskId) as Json;
  assert.ok(treat, "OWNER_LACKS_THE_TREAT_RISK");
  const sorted = (values: unknown[]) => [...values].map(String).sort();
  const cases: Array<[string, string, string[]]> = [
    [owner, mine, [f.treatRiskId, f.acceptRiskId]],
    [owner, `${mine}&part=risk-owner`, [f.treatRiskId, f.acceptRiskId]],
    [owner, `${mine}&part=executive-approver`, []],
    [jane, `${mine}&part=treatment-owner`, [f.treatRiskId]],
    [owner, `${mine}&status=not-tracked`, [f.acceptRiskId]],
    [owner, `${mine}&status=Not%20Started`, [f.treatRiskId]],
    [owner, `${mine}&status=Overdue`, []],
    [owner, `${mine}&dueState=due-soon`, [f.treatRiskId]],
    [owner, `${mine}&dueState=overdue`, []],
    [owner, `${mine}&stage=released`, [f.treatRiskId, f.acceptRiskId]],
    [owner, `${mine}&stage=under-assessment`, []],
    [owner, `${mine}&q=${encodeURIComponent(String(treat.riskNumber).toLowerCase())}`, [f.treatRiskId]],
    [owner, `${mine}&show=needs-you`, [f.acceptRiskId]],
    [owner, `${mine}&show=closed`, []],
    [jane, `${mine}&show=needs-you`, [f.treatRiskId]],
  ];
  for (const [identity, query, expected] of cases) {
    assert.deepEqual(sorted(ids((await list(identity, query)).body)), sorted(expected), `FILTER_${query}`);
  }
  assert.deepEqual(ids((await list(owner, `${mine}&sort=risk`)).body), [f.treatRiskId, f.acceptRiskId], "SORT_RISK_ASC");
  assert.deepEqual(ids((await list(owner, `${mine}&sort=risk:desc`)).body), [f.acceptRiskId, f.treatRiskId], "SORT_RISK_DESC");
  for (const query of ["part=analyst", "status=Done", "dueState=soon", "stage=draft", "show=all", "sort=colour", "sort=risk:up", "q=%20"]) {
    assert.equal((await get(h, owner, `/api/v1/my_risks?${query}`)).status, 400, `INVALID_${query}`);
  }

  // A review in its lead: the risk owner's next step, counted in reviewsDue and needsYou, which is the list's total.
  const accept = ((await list(owner, `${mine}&show=needs-you`)).body.data as Json[])[0];
  assert.deepEqual(accept.decisionReview, { date: utcDate(3), state: "due-soon" }, "REVIEW_IN_ITS_LEAD");
  assert.equal(accept.nextStep, "review-acceptance", "REVIEW_NEXT_STEP");
  for (const [identity, label] of [[owner, "RISK_OWNER"], [jane, "JANE"]] as const) {
    const summary = (await get(h, identity, "/api/v1/my_risks/summary")).body.data as Json;
    const total = (((await list(identity, "show=needs-you")).body.meta as Json).pagination as Json).total as number;
    assert.equal(summary.needsYou, total, `${label}_NEEDS_YOU_IS_NOT_THE_LIST`);
    assert.ok((summary.needsYou as number) > 0, `${label}_NEEDS_YOU_ZERO`);
    assert.ok((summary.needsYou as number) >= (summary.overdueTreatments as number) + (summary.dueSoonTreatments as number) + (summary.reviewsDue as number), `${label}_NEEDS_YOU_BELOW_ITS_PARTS`);
  }
  const ownerSummary = (await get(h, owner, "/api/v1/my_risks/summary")).body.data as Json;
  assert.equal(ownerSummary.reviewsDue, reviewsBefore + 1, "REVIEWS_DUE_DID_NOT_COUNT_THE_REVIEW");
  assert.ok(((await get(h, jane, "/api/v1/my_risks/summary")).body.data as Json).dueSoonTreatments as number >= 1, "JANE_DUE_SOON");

  // Before release: listed for the risk owner only once the assessment is shared (its gate), and never for Maya or Jane.
  const request = await h.createFixtureDocument("api::csrm-assessment-request.csrm-assessment-request", { requestNumber: "REQ-MY-PRE-1", title: "Before release", requestStatus: "under-review", requestor: h.users.owner, assignedAnalyst: h.users.analyst });
  const assessment = await h.createFixtureDocument("api::csrm-assessment.csrm-assessment", { assessmentNumber: "ASM-2026-MYPRE1", assessmentStatus: "in-review", assessmentRequest: request });
  const before = await h.createRiskRegisterFixture(assessment, { riskNumber: "RSK-MY-PRE-1", riskStatement: "Before release", treatmentAction: "Treat", riskOwner: h.users.riskOwner });
  const preRelease = `assessment=${encodeURIComponent(assessment)}`;
  for (const identity of [owner, jane, h.identities.otherRequestor]) {
    assert.deepEqual(ids((await list(identity, preRelease)).body), [], `LISTED_BEFORE_THE_GATE_${identity}`);
  }
  await h.updateFixtureDocument("api::csrm-assessment.csrm-assessment", assessment, { sharedWithParticipantsAt: new Date().toISOString(), sharedWithParticipantsBy: h.users.analyst });
  const shared = (await list(owner, `${preRelease}&stage=under-assessment`)).body.data as Json[];
  assert.deepEqual(shared.map((item) => item.id), [before], "NOT_LISTED_FROM_THE_GATE");
  assert.equal(shared[0].stage, "under-assessment", "PRE_RELEASE_STAGE");
  assert.equal(shared[0].destination, "decision-view", "PRE_RELEASE_DESTINATION");
  assert.equal(shared[0].tracking, null, "PRE_RELEASE_TRACKING");
  assert.deepEqual(shared[0].parts, ["risk-owner"], "PRE_RELEASE_PARTS");
  assert.deepEqual(ids((await list(owner, `${preRelease}&stage=released`)).body), [], "PRE_RELEASE_AS_RELEASED");
  for (const identity of [jane, h.identities.otherRequestor]) {
    assert.deepEqual(ids((await list(identity, preRelease)).body), [], `PRE_RELEASE_LISTED_WITHOUT_A_PART_${identity}`);
  }
});

/*
 * Phase 20 security audit (T-20-25): a page holds at most 100 risks, and a larger, smaller or malformed pageSize is the
 * closed query's 400 (record 1, "Operations, Functions, Reasons and Bounds": 25 by default, at most 100), never clamped.
 */
test("my risks' pageSize is 1 to 100: 101, 0 and a malformed size are 400, never clamped (T-20-25)", async () => {
  const h = await harnessPromise;
  await fixture(h);
  const most = await get(h, h.identities.owner, "/api/v1/my_risks?pageSize=100");
  assert.equal(most.status, 200, `PAGE_SIZE_100_REFUSED: ${most.text.slice(0, 300)}`);
  assert.equal(((most.body.meta as Json).pagination as Json).pageSize, 100, "PAGE_SIZE_100_NOT_SERVED");
  for (const pageSize of ["101", "1000", "0", "-1", "25.5", "1e2", "0100", ""]) {
    const refused = await get(h, h.identities.owner, `/api/v1/my_risks?pageSize=${encodeURIComponent(pageSize)}`);
    assert.equal(refused.status, 400, `PAGE_SIZE_${pageSize}_NOT_REFUSED: ${refused.status} ${refused.text.slice(0, 200)}`);
    assert.equal(Array.isArray(refused.body.data), false, `PAGE_SIZE_${pageSize}_SERVED_A_PAGE`);
  }
});

/*
 * 22-26 (ruling 11; follow-up item 4; 20 D-17): the owner read serves who reviews the standing acceptance now, the
 * person the review act admits and the part they hold, beside the review's dates; the page derives no reviewer itself.
 */
test("22-26: the owner read serves the decision review's reviewerPart and reviewerName, the risk owner of a Moderate acceptance (ruling 11)", async () => {
  const h = await harnessPromise;
  const f = await seedReleasedTrackedAssessment(h, { label: "my risks reviewer" });
  const due = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  await h.withBackendFixture(async (strapi) => (strapi.documents("api::csrm-risk.csrm-risk" as never) as unknown as { update: (q: Json) => Promise<unknown> })
    .update({ documentId: f.acceptRiskId, data: { decisionReviewDate: due } }));
  const read = await get(h, h.identities.riskOwner, `/api/v1/my_risks/${f.acceptRiskId}`);
  assert.equal(read.status, 200, read.text.slice(0, 300));
  const review = (read.body.data as Json).decisionReview as Json;
  // 22-09 (ruling 12; follow-up item 7) adds the earlier reviews and their count.
  assert.deepEqual(Object.keys(review).sort(), ["date", "earlierReviewCount", "earlierReviews", "intervalMonths", "lastConfirmation", "opensOn", "outcome", "reviewerName", "reviewerPart", "state"], "DECISION_REVIEW_KEYS");
  assert.deepEqual([review.reviewerPart, review.reviewerName, review.state, review.date], ["risk-owner", "Risk Owner", "later", due], "SERVED_REVIEWER");
});

/*
 * 22-09 (ruling 12; follow-up item 6): the owner read carries the risk's category, its Risk Type with its active flag (a
 * retired type stays on the risk) and its mitigation controls, each with its control's label, owner, status and dates,
 * beside `risk`; no effectiveness, evidence or review date, which are the analyst's.
 */
test("22-09: the owner read serves the risk's category, its retired Risk Type and its two mitigation controls, with no analyst-only fact (ruling 12; follow-up item 6)", async () => {
  const h = await harnessPromise;
  const f = await seedReleasedTrackedAssessment(h, { label: "my risks facts", controlOwner: h.users.owner });
  const typeName = `Owner read type ${process.pid}`;
  const typeId = await h.createFixtureDocument("api::csrm-risk-type.csrm-risk-type", { name: typeName, description: "Held by a released risk, then retired" });
  const controlNumber = `OWN-${process.pid}`;
  const secondControl = await h.createFixtureDocument("api::csrm-control.csrm-control", { controlNumber, name: `${controlNumber} — Owner read control`, framework: "Owner read framework" });
  const secondImplementation = await h.createFixtureDocument("api::csrm-control-implementation.csrm-control-implementation", {
    risk: f.treatRiskId, control: secondControl, controlStatus: "Implemented", implementationDueDate: "2026-09-30", implementedDate: "2026-10-01",
    effectivenessRating: "Effective", evidence: "ANALYST-ONLY EVIDENCE", reviewDate: "2027-03-31",
  });
  await h.withBackendFixture(async (strapi) => (strapi.documents("api::csrm-risk.csrm-risk" as never) as unknown as { update: (q: Json) => Promise<unknown> })
    .update({ documentId: f.treatRiskId, data: { riskCategory: "Operational", riskType: typeId } }));
  const retired = await h.request({ path: `/api/v1/risk_types/${typeId}/retire`, identity: h.identities.admin, init: { method: "POST", headers: { "content-type": "application/json" }, body: "{}" } });
  assert.equal(retired.status, 200, `THE_ADMIN_RETIRES_THE_TYPE ${(await retired.text()).slice(0, 300)}`);

  const read = await get(h, h.identities.owner, `/api/v1/my_risks/${f.treatRiskId}`);
  assert.equal(read.status, 200, read.text.slice(0, 300));
  const data = read.body.data as Json;
  assert.equal(data.category, "Operational", "CATEGORY");
  assert.deepEqual(data.riskType, { id: typeId, name: typeName, isActive: false }, "RISK_TYPE");
  const controls = data.mitigationControls as Json[];
  assert.equal(controls.length, 2, `MITIGATION_CONTROLS ${JSON.stringify(controls)}`);
  for (const entry of controls) {
    assert.deepEqual(Object.keys(entry).sort(), ["control", "controlOwner", "id", "implementationDueDate", "implementedDate", "status"], "MITIGATION_CONTROL_KEYS");
  }
  assert.deepEqual(controls.find((entry) => entry.id === secondImplementation), {
    id: secondImplementation, control: { id: secondControl, label: `${controlNumber} · Owner read control` }, controlOwner: null,
    status: "Implemented", implementationDueDate: "2026-09-30", implementedDate: "2026-10-01",
  }, "THE_SECOND_CONTROL");
  const seeded = controls.find((entry) => entry.id === f.controlImplementationId);
  assert.ok(seeded, "THE_SEEDED_CONTROL");
  assert.equal((seeded.control as Json).id, f.controlId, "THE_SEEDED_CONTROL_ID");
  assert.equal((seeded.controlOwner as Json | null)?.documentId, h.users.owner, "THE_SEEDED_CONTROL_OWNER");
  for (const secret of ["ANALYST-ONLY EVIDENCE", "effectivenessRating", "2027-03-31"]) assert.equal(read.text.includes(secret), false, `ANALYST_ONLY_FACT_SERVED ${secret}`);

  // A risk with no category, type or control reads null, null and none.
  const plain = await get(h, h.identities.riskOwner, `/api/v1/my_risks/${f.acceptRiskId}`);
  assert.equal(plain.status, 200, plain.text.slice(0, 300));
  const plainData = plain.body.data as Json;
  assert.equal(plainData.riskType, null, "NO_RISK_TYPE");
  assert.deepEqual(plainData.mitigationControls, [], "NO_MITIGATION_CONTROLS");
  assert.equal("category" in plainData, true, "CATEGORY_ALWAYS_SERVED");
});

/*
 * 22 verification gap 3 (P22-E3, "the date state against reviewer-missing"; 20 §5): the My risks list states
 * reviewer-missing by the owner page's rule. An accepted High risk with no executive approver is one nobody can review
 * under the appetite, so its list row reads reviewer-missing, as its page does, never its date's state.
 */
test("22 gap 3: an accepted High risk with no executive approver lists reviewer-missing in the risk owner's My risks, as its owner page reads it (20 §5; P22-E3)", async () => {
  const h = await harnessPromise;
  const f = await seedReleasedTrackedAssessment(h, { label: "my risks no reviewer" });
  const due = utcDate(-2);
  await h.updateFixtureDocument("api::csrm-risk.csrm-risk", f.acceptRiskId, { residualRating: "High", executiveApprover: null, decisionReviewDate: due });
  const page = await get(h, h.identities.riskOwner, `/api/v1/my_risks/${f.acceptRiskId}`);
  assert.equal(page.status, 200, page.text.slice(0, 300));
  assert.equal(((page.body.data as Json).decisionReview as Json).state, "reviewer-missing", "THE_PAGE_READS_REVIEWER_MISSING");
  const list = await get(h, h.identities.riskOwner, `/api/v1/my_risks?pageSize=100&assessment=${encodeURIComponent(f.assessmentId)}`);
  assert.equal(list.status, 200, list.text.slice(0, 300));
  const item = (list.body.data as Json[]).find((entry) => entry.id === f.acceptRiskId) as Json | undefined;
  assert.ok(item, "THE_RISK_OWNER_LACKS_THE_RISK");
  assert.deepEqual(item.decisionReview, { date: due, state: "reviewer-missing" }, "THE_LIST_READS_ITS_DATE_STATE");
});
