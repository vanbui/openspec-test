import assert from "node:assert/strict";
import path from "node:path";
import test, { after } from "node:test";

import { riskPartsOf, type RiskPart, type RiskPeopleFacts } from "../src/csrm/treatment/risk-people";
import { seedReleasedTrackedAssessment, startAuthorizationHttpHarness, type AuthorizationHttpHarness, type ReleasedTrackedAssessment } from "./helpers/strapi-http-harness";

/*
 * 20-05 Task 3 (D-13, D-21, D-25): one repository answers, for a viewer and a risk, whether they can read it, the parts
 * they hold and the request's assigned analyst; its SQL twin selects exactly the released, active risks on which the
 * viewer holds a part, held equal to riskPartsOf over fixtures with each part, a former owner, an unreleased risk and a
 * withdrawn risk. The repository is the running Strapi's own module, from its dist.
 */

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;

type Viewer = { documentId: string | null; isHumanAnalyst: boolean; isServiceIdentity: boolean };
type LoadedRiskPeople = {
  riskDocumentId: string;
  assessmentDocumentId: string;
  requestDocumentId: string;
  released: boolean;
  closed: boolean;
  withdrawn: boolean;
  treatmentAction: string | null;
  requestorDocumentId: string | null;
  assignedAnalystDocumentId: string | null;
  people: RiskPeopleFacts;
};
type Repository = {
  viewerFromState: (state: unknown) => Viewer;
  loadRiskPeople: (strapi: unknown, riskDocumentId: string) => Promise<LoadedRiskPeople | null>;
  assignedAnalystOf: (input: { assignedAnalyst: string | null; approvedBy: string | null; eligible: boolean }) => string | null;
  canReadRisk: (viewer: Viewer, loaded: LoadedRiskPeople) => boolean;
  applyRiskPersonPredicate: (strapi: unknown, query: unknown, viewerDocumentId: string) => unknown;
};

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const RISK_UID = "api::csrm-risk.csrm-risk";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";

async function repository(h: Harness): Promise<Repository> {
  return h.withBackendFixture(async (backend) => {
    const root = (backend as unknown as { dirs: { dist: { root: string } } }).dirs.dist.root;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(path.join(root, "src/csrm/treatment/risk-people-repository.js")) as Repository;
  });
}

const viewer = (documentId: string, isHumanAnalyst = false): Viewer => ({ documentId, isHumanAnalyst, isServiceIdentity: false });

type Fixture = ReleasedTrackedAssessment & { controlOwner: string; stranger: string };
let fixturePromise: Promise<Fixture> | null = null;

function fixture(h: Harness): Promise<Fixture> {
  fixturePromise ??= (async () => {
    const controlOwner = await h.createUserFixture({ email: "control.owner@example.test", username: "control-owner", displayName: "Control Owner", accountStatus: "active" });
    const stranger = await h.createUserFixture({ email: "maya@example.test", username: "maya", displayName: "Maya", accountStatus: "active" });
    const seeded = await seedReleasedTrackedAssessment(h, { label: "people", controlOwner });
    return { ...seeded, controlOwner, stranger };
  })();
  return fixturePromise;
}

async function load(h: Harness, riskId: string): Promise<LoadedRiskPeople> {
  const repo = await repository(h);
  const loaded = await h.withBackendFixture((backend) => repo.loadRiskPeople(backend, riskId));
  assert.ok(loaded, `RISK_PEOPLE_MISSING ${riskId}`);
  return loaded;
}

async function canRead(h: Harness, who: Viewer, loaded: LoadedRiskPeople): Promise<boolean> {
  return (await repository(h)).canReadRisk(who, loaded);
}

test("loadRiskPeople names each holder's part and the request's facts; a missing risk is null (D-13)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const repo = await repository(h);
  assert.equal(await h.withBackendFixture((backend) => repo.loadRiskPeople(backend, "no-such-risk")), null, "MISSING_RISK_NOT_NULL");
  const treat = await load(h, f.treatRiskId);
  assert.equal(treat.assessmentDocumentId, f.assessmentId, "ASSESSMENT");
  assert.equal(treat.requestDocumentId, f.requestId, "REQUEST");
  assert.equal(treat.released, true, "RELEASED");
  assert.equal(treat.closed, false, "CLOSED");
  assert.equal(treat.withdrawn, false, "WITHDRAWN");
  assert.equal(treat.treatmentAction, "Treat", "TREATMENT_ACTION");
  assert.equal(treat.requestorDocumentId, h.users.owner, "REQUESTOR");
  assert.equal(treat.assignedAnalystDocumentId, h.users.analyst, "ASSIGNED_ANALYST");
  const parts = (who: string): RiskPart[] => riskPartsOf(who, treat.people);
  assert.deepEqual(parts(h.users.owner), ["treatment-owner"], "JANE_TREATMENT_OWNER");
  assert.deepEqual(parts(f.riskOwner), ["risk-owner"], "RISK_OWNER");
  assert.deepEqual(parts(f.executiveApprover), ["executive-approver"], "EXECUTIVE_APPROVER");
  assert.deepEqual(parts(f.controlOwner), ["control-owner"], "CONTROL_OWNER");
  assert.deepEqual(parts(f.stranger), [], "MAYA_HOLDS_A_PART");
  const accept = await load(h, f.acceptRiskId);
  assert.equal(accept.treatmentAction, "Accept", "ACCEPT_ACTION");
  assert.deepEqual(riskPartsOf(h.users.owner, accept.people), [], "JANE_HOLDS_A_PART_ON_THE_ACCEPT_RISK");
});

test("canReadRisk: a part on the released risk, a participant of the assessment, or a human analyst; nobody else (D-21)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const treat = await load(h, f.treatRiskId);
  const accept = await load(h, f.acceptRiskId);
  assert.equal(await canRead(h, viewer(f.controlOwner), treat), true, "CONTROL_OWNER_CANNOT_READ");
  assert.equal(await canRead(h, viewer(f.controlOwner), accept), false, "CONTROL_OWNER_READS_ANOTHER_RISK");
  assert.equal(await canRead(h, viewer(f.stranger), treat), false, "MAYA_READS");
  assert.equal(await canRead(h, viewer(h.users.owner), accept), true, "JANE_THE_REQUESTOR_CANNOT_READ");
  assert.equal(await canRead(h, viewer(h.users.analyst, true), accept), true, "ANALYST_CANNOT_READ");
  assert.equal(await canRead(h, { documentId: h.users.serviceAnalystAgent, isHumanAnalyst: false, isServiceIdentity: true }, accept), false, "SERVICE_IDENTITY_READS");
});

test("viewerFromState reads the resolved IdamBox User and the policy's facts, never the auth mode", async () => {
  const h = await harnessPromise;
  const repo = await repository(h);
  assert.deepEqual(repo.viewerFromState({ idamboxUser: { documentId: "u1" }, csrmAuthorization: { assessmentRequestActor: "analyst", humanAnalyst: true, eligibleHumanAnalyst: true } }), { documentId: "u1", isHumanAnalyst: true, isServiceIdentity: false }, "HUMAN_ANALYST");
  assert.deepEqual(repo.viewerFromState({ idamboxUser: { documentId: "u2" }, csrmAuthorization: { assessmentRequestActor: "analyst", humanAnalyst: false, eligibleHumanAnalyst: false } }), { documentId: "u2", isHumanAnalyst: false, isServiceIdentity: true }, "SERVICE_IDENTITY");
  assert.deepEqual(repo.viewerFromState({ idamboxUser: { documentId: "u3" }, csrmAuthorization: { assessmentRequestActor: "requestor" } }), { documentId: "u3", isHumanAnalyst: false, isServiceIdentity: false }, "PARTICIPANT");
  // An analyst-role holder who is not an eligible person (the Agent role beside it) is not a human analyst.
  assert.equal(repo.viewerFromState({ idamboxUser: { documentId: "u4" }, csrmAuthorization: { assessmentRequestActor: "analyst", humanAnalyst: true, eligibleHumanAnalyst: false } }).isHumanAnalyst, false, "INELIGIBLE_ANALYST");
  assert.deepEqual(repo.viewerFromState({}), { documentId: null, isHumanAnalyst: false, isServiceIdentity: false }, "NO_STATE");
});

test("the assigned analyst: the current assignee; else approvedBy while an eligible human analyst; else nobody (D-25; 13 D-11)", async () => {
  const h = await harnessPromise;
  const repo = await repository(h);
  assert.equal(repo.assignedAnalystOf({ assignedAnalyst: "a", approvedBy: "b", eligible: true }), "a", "ASSIGNEE_FIRST");
  assert.equal(repo.assignedAnalystOf({ assignedAnalyst: null, approvedBy: "b", eligible: true }), "b", "APPROVER_FALLBACK");
  assert.equal(repo.assignedAnalystOf({ assignedAnalyst: null, approvedBy: "b", eligible: false }), null, "INELIGIBLE_APPROVER");
  assert.equal(repo.assignedAnalystOf({ assignedAnalyst: null, approvedBy: null, eligible: true }), null, "NOBODY");

  const f = await seedReleasedTrackedAssessment(h, { label: "unassigned" });
  await h.updateFixtureDocument(REQUEST_UID, f.requestId, { assignedAnalyst: null });
  assert.equal((await load(h, f.treatRiskId)).assignedAnalystDocumentId, h.users.analyst, "APPROVED_BY_NOT_THE_FALLBACK");
  await h.setUserAccountStatusFixture(h.users.analyst, "inactive");
  try {
    assert.equal((await load(h, f.treatRiskId)).assignedAnalystDocumentId, null, "INACTIVE_APPROVER_STILL_ASSIGNED");
  } finally {
    await h.setUserAccountStatusFixture(h.users.analyst, "active");
  }
});

test("the SQL twin selects exactly the released, active risks where riskPartsOf is non-empty, for every viewer (D-13, D-21)", async () => {
  const h = await harnessPromise;
  const f = await fixture(h);
  const repo = await repository(h);
  // A former treatment owner: the other requestor held it, then Jane took it over after release.
  const former = await seedReleasedTrackedAssessment(h, { label: "former owner", treatmentOwner: h.users.otherRequestor });
  await h.withBackendFixture(async (backend) => {
    await (backend.documents(RISK_UID) as unknown as { update: (input: Json) => Promise<unknown> }).update({ documentId: former.treatRiskId, data: { treatmentOwner: h.users.owner } });
  });
  // A withdrawn risk on a released assessment, and an unreleased assessment's risk, each naming the risk owner.
  const withdrawn = await seedReleasedTrackedAssessment(h, { label: "withdrawn" });
  await h.updateFixtureDocument(RISK_UID, withdrawn.acceptRiskId, { withdrawnAt: "2026-11-01T00:00:00.000Z", withdrawnBy: h.users.analyst });
  const draftRequest = await h.createFixtureDocument(REQUEST_UID, { requestNumber: "REQ-RT-DRAFT", title: "Unreleased", requestStatus: "under-review", requestor: h.users.owner, assignedAnalyst: h.users.analyst });
  const draftAssessment = await h.createFixtureDocument(ASSESSMENT_UID, { assessmentNumber: "ASM-2026-RTDRAFT", assessmentStatus: "in-review", assessmentRequest: draftRequest });
  const unreleased = await h.createRiskRegisterFixture(draftAssessment, { riskNumber: "RSK-RT-DRAFT-1", riskStatement: "Unreleased risk", riskOwner: f.riskOwner, treatmentOwner: h.users.owner, treatmentAction: "Treat" });

  const riskIds = [f.treatRiskId, f.acceptRiskId, former.treatRiskId, former.acceptRiskId, withdrawn.treatRiskId, withdrawn.acceptRiskId, unreleased];
  const loaded = new Map<string, LoadedRiskPeople>();
  for (const id of riskIds) loaded.set(id, await load(h, id));
  const viewers = [h.users.owner, h.users.otherRequestor, f.riskOwner, f.executiveApprover, f.controlOwner, f.stranger, h.users.analyst];
  for (const who of viewers) {
    const oracle = riskIds.filter((id) => {
      const risk = loaded.get(id)!;
      return risk.released && !risk.withdrawn && riskPartsOf(who, risk.people).length > 0;
    }).sort();
    const selected = await h.withBackendFixture(async (backend) => {
      const connection = (backend as unknown as { db: { connection: (table: string) => Json & { select: (column: string) => unknown } } }).db.connection;
      const query = connection("csrm_risks as r").select("r.document_id") as { whereIn: (column: string, values: string[]) => unknown };
      query.whereIn("r.document_id", riskIds);
      repo.applyRiskPersonPredicate(backend, query, who);
      return (await (query as unknown as Promise<Array<{ document_id: string }>>)).map((row) => row.document_id).sort();
    });
    assert.deepEqual(selected, oracle, `SQL_TWIN_DIFFERS_FOR ${who}`);
  }
  // The former owner reads nothing on the risk they gave up, and the withdrawn and unreleased risks reach no list.
  assert.equal(riskPartsOf(h.users.otherRequestor, loaded.get(former.treatRiskId)!.people).length, 0, "FORMER_OWNER_HOLDS_A_PART");
});

/*
 * Phase 20 security audit S1-U-2 (T-20-11): a risk's people read keeps its first 500 control implementations by row id,
 * and its SQL twin and My risks keep the same 500, so past 500 the read, the twin and the list agree on who is a control
 * owner. An implementation moved onto the risk later keeps its place by id, not by when it was linked.
 */
test("past 500 control implementations, the read, its SQL twin and My risks agree on the control owners, by implementation id (S1-U-2)", async () => {
  const h = await harnessPromise;
  const repo = await repository(h);
  const f = await seedReleasedTrackedAssessment(h, { label: "five hundred" });
  const relinked = await h.createUserFixture({ email: "relinked.owner@example.test", username: "relinked-owner", displayName: "Relinked Owner", accountStatus: "active" });
  const late = await h.createUserFixture({ email: "late.owner@example.test", username: "late-owner", displayName: "Late Owner", accountStatus: "active" });
  const CI_UID = "api::csrm-control-implementation.csrm-control-implementation";
  // Created on the Accept risk first, so its id is low; moved onto the Treat risk after the others, so its link is last.
  const moved = await h.createRiskRegisterMitigationFixture(f.acceptRiskId, f.controlId, "Planned", { controlOwner: relinked });
  await h.withBackendFixture(async (backend) => {
    const implementations = backend.documents(CI_UID as never) as unknown as { create: (input: Json) => Promise<unknown>; update: (input: Json) => Promise<unknown> };
    // The seeded implementation, the moved one and 499 more make 501 by id before the late one, which is the 502nd.
    for (let index = 0; index < 499; index += 1) await implementations.create({ data: { risk: f.treatRiskId, control: f.controlId, controlStatus: "Planned" } });
    await implementations.create({ data: { risk: f.treatRiskId, control: f.controlId, controlStatus: "Planned", controlOwner: late } });
    await implementations.update({ documentId: moved, data: { risk: f.treatRiskId } });
  });
  const loaded = await load(h, f.treatRiskId);
  assert.deepEqual(riskPartsOf(relinked, loaded.people), ["control-owner"], "THE_MOVED_IMPLEMENTATION_LOST_ITS_PLACE_BY_ID");
  assert.deepEqual(riskPartsOf(late, loaded.people), [], "AN_OWNER_PAST_500_HOLDS_A_PART");
  for (const who of [relinked, late, f.riskOwner]) {
    const oracle = riskPartsOf(who, loaded.people).length > 0 ? [f.treatRiskId] : [];
    const selected = await h.withBackendFixture(async (backend) => {
      const connection = (backend as unknown as { db: { connection: (table: string) => Json & { select: (column: string) => unknown } } }).db.connection;
      const query = connection("csrm_risks as r").select("r.document_id") as { where: (column: string, value: string) => unknown };
      query.where("r.document_id", f.treatRiskId);
      repo.applyRiskPersonPredicate(backend, query, who);
      return (await (query as unknown as Promise<Array<{ document_id: string }>>)).map((row) => row.document_id);
    });
    assert.deepEqual(selected, oracle, `SQL_TWIN_DIFFERS_PAST_500 ${who}`);
    const listed = await h.withBackendFixture(async (backend) => {
      const root = (backend as unknown as { dirs: { dist: { root: string } } }).dirs.dist.root;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const myRisks = require(path.join(root, "src/csrm/treatment/my-risks-repository.js")) as { listMyRisks: (input: Json) => Promise<{ items: Array<{ id: string }> }> };
      const state = { idamboxUser: { documentId: who }, csrmAuthorization: { assessmentRequestActor: "requestor" } };
      return (await myRisks.listMyRisks({ strapi: backend, state, query: { pageSize: "100" } })).items.map((item) => item.id).filter((id) => id === f.treatRiskId);
    });
    assert.deepEqual(listed, oracle, `MY_RISKS_DIFFERS_PAST_500 ${who}`);
  }
});
