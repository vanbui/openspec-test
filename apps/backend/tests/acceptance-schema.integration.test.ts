import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.1 (D-01, D-02, D-10, D-32, D-61; docs/contract-gaps/phase-17.1-review-and-peer-approval.md and
 * docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md, "Approved Compatibility Extension" and "Migration"):
 * the approved review, acceptance and decision storage, mounted. A fresh boot creates the new columns, the eleven link
 * tables and csrm_risk_decisions, holding no decision; a decision row written through the Document Service is stored and
 * linked; no core route serves the decision type for any harness identity; and every existing assessment reads with
 * null review, peer and acceptance facts and no acceptance round, a released one keeping its request approved.
 */

const harnessPromise = startAuthorizationHttpHarness({ freshDatabase: true });
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const RISK_UID = "api::csrm-risk.csrm-risk";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const DECISION_UID = "api::csrm-risk-decision.csrm-risk-decision";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const USER_UID = "api::idambox-user.idambox-user";

type Json = Record<string, unknown>;
type WorkflowFixtures = Awaited<ReturnType<AuthorizationHttpHarness["seedAssessmentWorkflowFixtures"]>>;

/** The new scalar columns on existing tables (records 1 and 2), as a fresh boot names them. */
const NEW_COLUMNS: Record<string, readonly string[]> = {
  csrm_assessments: ["reviewed_at", "review_withdrawn_at", "peer_approval_requested_at", "peer_approved_at", "review_log"],
  csrm_risks: ["acceptance_state"],
  csrm_assessment_rounds: ["outcome_reason"],
};

/** csrm_risk_decisions' scalar columns (record 2's attribute table). */
const DECISION_COLUMNS = [
  "id", "document_id", "part", "act", "choice", "rationale", "comment", "treatment_plan", "treatment_resolve_date",
  "review_date", "residual_rating", "authority", "fingerprint", "fingerprint_version", "snapshot", "revision", "voids",
  "void_cause", "void_round_number", "recorded_at",
] as const;

/**
 * Columns on the target tables whose names contain "decision" but are scalar facts, not inverse relations to
 * csrm_risk_decisions: Phase 20's decisionReviewDate and decisionReviewOutcome on the Risk (20-03, record 1, D-01).
 */
const SCALAR_DECISION_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  csrm_risks: ["decision_review_date", "decision_review_outcome"],
};

/** The eleven link tables the records name, each with its owner column and its target column (Strapi's naming). */
const LINK_TABLES: ReadonlyArray<readonly [table: string, owner: string, target: string]> = [
  ["csrm_assessments_review_withdrawn_by_lnk", "csrm_assessment_id", "idambox_user_id"],
  ["csrm_assessments_peer_approver_lnk", "csrm_assessment_id", "idambox_user_id"],
  ["csrm_assessments_peer_approved_by_lnk", "csrm_assessment_id", "idambox_user_id"],
  ["csrm_risks_executive_approver_lnk", "csrm_risk_id", "idambox_user_id"],
  ["csrm_risk_decisions_risk_lnk", "csrm_risk_decision_id", "csrm_risk_id"],
  ["csrm_risk_decisions_assessment_lnk", "csrm_risk_decision_id", "csrm_assessment_id"],
  ["csrm_risk_decisions_round_lnk", "csrm_risk_decision_id", "csrm_assessment_round_id"],
  ["csrm_risk_decisions_actor_lnk", "csrm_risk_decision_id", "idambox_user_id"],
  ["csrm_risk_decisions_treatment_owner_lnk", "csrm_risk_decision_id", "idambox_user_id"],
  // The two unidirectional self-relations: Strapi names the target column `inv_<owner>` when both ends are one type.
  ["csrm_risk_decisions_supersedes_lnk", "csrm_risk_decision_id", "inv_csrm_risk_decision_id"],
  ["csrm_risk_decisions_approves_lnk", "csrm_risk_decision_id", "inv_csrm_risk_decision_id"],
];

/** The review and peer facts on CsrmAssessment, read through the Document Service. */
const REVIEW_SCALARS = ["reviewedAt", "reviewWithdrawnAt", "peerApprovalRequestedAt", "peerApprovedAt", "reviewLog"] as const;
const REVIEW_RELATIONS = ["reviewedBy", "reviewWithdrawnBy", "peerApprover", "peerApprovedBy"] as const;

async function countRows(table: string): Promise<number> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend) => {
    const [row] = await (backend.db.connection(table).count({ total: "*" }) as unknown as Promise<Array<{ total: unknown }>>);
    return Number(row?.total ?? Number.NaN);
  });
}

/** The link rows whose owner is the one record `ownerDocumentId` names in `ownerTable`. */
async function countLinksOf(table: string, ownerColumn: string, ownerTable: string, ownerDocumentId: string): Promise<number> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend) => {
    type Query = { where: (column: string, value: unknown) => Query; select: (column: string) => Promise<Array<{ id: unknown }>>; count: (spec: Json) => Promise<Array<{ total: unknown }>> };
    const owners = await (backend.db.connection(ownerTable) as unknown as Query).where("document_id", ownerDocumentId).select("id");
    assert.equal(owners.length, 1, `LINK_OWNER_ROW_${ownerTable}_${ownerDocumentId}`);
    const [row] = await (backend.db.connection(table) as unknown as Query).where(ownerColumn, owners[0].id).count({ total: "*" });
    return Number(row?.total ?? Number.NaN);
  });
}

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string"
    ? (value as { documentId: string }).documentId
    : null;
}

function specificationProperties(schema: string): string[] {
  const specificationPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "specification.json");
  const specification = JSON.parse(readFileSync(specificationPath, "utf8")) as { components: { schemas: Record<string, { properties?: Json }> } };
  const properties = specification.components.schemas[schema]?.properties;
  assert.ok(properties, `SPECIFICATION_SCHEMA_MISSING_${schema}`);
  return Object.keys(properties);
}

/** One published schema's property and whether the schema requires it. */
function specificationProperty(schema: string, key: string): { property: Json | undefined; required: boolean } {
  const specificationPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "specification.json");
  const specification = JSON.parse(readFileSync(specificationPath, "utf8")) as { components: { schemas: Record<string, { properties?: Record<string, Json>; required?: string[] }> } };
  const published = specification.components.schemas[schema];
  return { property: published?.properties?.[key], required: published?.required?.includes(key) ?? false };
}

/** The workflow fixtures' assessments, every one written before Phase 17.1 had a review fact or a decision: the legacy set. */
function legacyAssessmentIds(fixtures: WorkflowFixtures): string[] {
  return [...new Set([...Object.values(fixtures.releaseFacts), fixtures.aggregate.assessment, fixtures.concurrency.assessment])];
}

async function readReviewFacts(assessmentDocumentId: string): Promise<Json | null> {
  const harness = await harnessPromise;
  return harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(ASSESSMENT_UID).findOne({
      documentId: assessmentDocumentId,
      fields: ["documentId", ...REVIEW_SCALARS],
      populate: Object.fromEntries(REVIEW_RELATIONS.map((relation) => [relation, { fields: ["documentId"] }])),
    } as never) as Promise<Json | null>
  ));
}

test("a fresh boot creates the review, acceptance and decision columns, the eleven link tables and csrm_risk_decisions, holding no decision (D-01)", async () => {
  const harness = await harnessPromise;
  // listTableColumns reads `PRAGMA table_info(<table>)`: the records' names, confirmed on a fresh boot.
  for (const [table, columns] of Object.entries(NEW_COLUMNS)) {
    const present = await harness.listTableColumns(table);
    for (const column of columns) assert.ok(present.includes(column), `ACCEPTANCE_COLUMN_MISSING_${table}_${column}`);
  }
  const decisionColumns = await harness.listTableColumns("csrm_risk_decisions");
  for (const column of DECISION_COLUMNS) assert.ok(decisionColumns.includes(column), `DECISION_COLUMN_MISSING_${column}`);
  // The self-relations took the approved relation form, not the fallback strings.
  for (const fallback of ["supersedes_id", "approves_id"]) assert.equal(decisionColumns.includes(fallback), false, `DECISION_FALLBACK_COLUMN_${fallback}`);
  for (const [table, owner, target] of LINK_TABLES) {
    const linkColumns = await harness.listTableColumns(table);
    assert.ok(linkColumns.includes(owner), `LINK_OWNER_COLUMN_MISSING_${table}`);
    assert.ok(linkColumns.includes(target), `LINK_TARGET_COLUMN_MISSING_${table}`);
  }
  // Unidirectional relations (D-01): no target type gains an inverse column for a decision or a review fact.
  for (const table of ["idambox_users", "csrm_assessments", "csrm_risks", "csrm_assessment_rounds"]) {
    const other = await harness.listTableColumns(table);
    assert.ok(other.length > 0, `TABLE_MISSING_${table}`);
    const scalar = SCALAR_DECISION_COLUMNS[table] ?? [];
    const unexpected = other.filter((column) => /decision/.test(column) && !scalar.includes(column));
    assert.deepEqual(unexpected, [], `UNEXPECTED_DECISION_COLUMN_ON_${table}`);
  }
  // Additive and empty (records' "Migration"): no backfill and no seed.
  assert.equal(await countRows("csrm_risk_decisions"), 0, "DECISION_TABLE_SEEDED");
});

test("a decision row written through the Document Service is stored with every attribute and linked (D-01)", async () => {
  const harness = await harnessPromise;
  // The test's own request, assessment, Risk and acceptance round, so no legacy fixture gains a decision from it.
  const requestId = await harness.createAssessmentRequestFixture({
    requestNumber: "ACCEPTANCE-SCHEMA-STORED",
    title: "Acceptance schema stored request",
    requestStatus: "under-review",
    requestor: "owner",
  });
  const assessment = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: "ASM-2026-ACSTORE",
    assessmentStatus: "in-review",
    summary: "Acceptance schema stored assessment",
    assessmentRequest: requestId,
  });
  const risk = await harness.createRiskRegisterFixture(assessment, { riskNumber: "RSK-2026-ACSTORE", riskStatement: "Acceptance schema stored risk" });
  await harness.updateFixtureDocument(RISK_UID, risk, { executiveApprover: harness.users.executiveApprover, acceptanceState: "awaiting-owner", riskOwner: harness.users.riskOwner });
  const round = await harness.createFixtureDocument(ROUND_UID, {
    assessment,
    kind: "acceptance",
    number: 1,
    openedAt: "2026-11-08T01:00:00.000Z",
    openedBy: harness.users.analyst,
  });
  const fingerprint = `sha256:${"a".repeat(64)}`;

  const created = await harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(async () => {
    const propose = await (backend.documents(DECISION_UID as never).create({ data: {
      risk, assessment, round, actor: harness.users.riskOwner, part: "risk-owner", act: "propose", choice: "Treat",
      treatmentPlan: "Rotate the shared credential and enforce MFA.", treatmentOwner: harness.users.riskOwner,
      treatmentResolveDate: "2027-03-01", residualRating: "High", fingerprint, fingerprintVersion: 1,
      snapshot: { schemaVersion: 1, riskStatement: "Acceptance schema stored risk" }, revision: 1,
      recordedAt: "2026-11-08T02:00:00.000Z",
    } } as never) as Promise<Json>);
    const approve = await (backend.documents(DECISION_UID as never).create({ data: {
      risk, assessment, round, actor: harness.users.executiveApprover, part: "executive-approver", act: "approve",
      comment: "Approved with the plan as written.", reviewDate: "2027-05-08", residualRating: "High",
      authority: "risk-owner-with-executive-approval", fingerprint, fingerprintVersion: 1, revision: 1,
      approves: propose.documentId, recordedAt: "2026-11-08T03:00:00.000Z",
    } } as never) as Promise<Json>);
    const revised = await (backend.documents(DECISION_UID as never).create({ data: {
      risk, assessment, round, actor: harness.users.riskOwner, part: "risk-owner", act: "decide", choice: "Accept",
      rationale: "Accepted within the owner's authority after the plan was approved.", residualRating: "High",
      fingerprint, fingerprintVersion: 1, revision: 2, supersedes: propose.documentId,
      recordedAt: "2026-11-08T04:00:00.000Z",
    } } as never) as Promise<Json>);
    const voided = await (backend.documents(DECISION_UID as never).create({ data: {
      risk, assessment, round, actor: harness.users.analyst, act: "void", voids: [String(revised.documentId)],
      voidCause: "risk-changed", voidRoundNumber: 1, recordedAt: "2026-11-08T05:00:00.000Z",
    } } as never) as Promise<Json>);
    return { propose: String(propose.documentId), approve: String(approve.documentId), revised: String(revised.documentId), voided: String(voided.documentId) };
  }));

  const populate = {
    risk: { fields: ["documentId"] }, assessment: { fields: ["documentId"] }, round: { fields: ["documentId"] },
    actor: { fields: ["documentId"] }, treatmentOwner: { fields: ["documentId"] },
    supersedes: { fields: ["documentId"] }, approves: { fields: ["documentId"] },
  };
  const read = (documentId: string) => harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(DECISION_UID as never).findOne({ documentId, populate } as never) as Promise<Json | null>
  ));
  const [propose, approve, revised, voided] = await Promise.all([read(created.propose), read(created.approve), read(created.revised), read(created.voided)]);

  assert.ok(propose, "PROPOSE_NOT_STORED");
  assert.deepEqual([propose.part, propose.act, propose.choice, propose.revision, propose.fingerprint, propose.fingerprintVersion], ["risk-owner", "propose", "Treat", 1, fingerprint, 1]);
  assert.equal(propose.treatmentPlan, "Rotate the shared credential and enforce MFA.");
  assert.equal(propose.treatmentResolveDate, "2027-03-01");
  assert.equal(propose.residualRating, "High");
  assert.deepEqual(propose.snapshot, { schemaVersion: 1, riskStatement: "Acceptance schema stored risk" }, "SNAPSHOT_NOT_STORED");
  assert.equal(new Date(String(propose.recordedAt)).toISOString(), "2026-11-08T02:00:00.000Z", "RECORDED_AT_NOT_STORED");
  assert.equal(relationId(propose.risk), risk, "DECISION_RISK_NOT_LINKED");
  assert.equal(relationId(propose.assessment), assessment, "DECISION_ASSESSMENT_NOT_LINKED");
  assert.equal(relationId(propose.round), round, "DECISION_ROUND_NOT_LINKED");
  assert.equal(relationId(propose.actor), harness.users.riskOwner, "DECISION_ACTOR_NOT_LINKED");
  assert.equal(relationId(propose.treatmentOwner), harness.users.riskOwner, "DECISION_TREATMENT_OWNER_NOT_LINKED");
  assert.equal(propose.supersedes ?? null, null, "PROPOSE_SUPERSEDES_SET");
  assert.equal(propose.approves ?? null, null, "PROPOSE_APPROVES_SET");

  assert.ok(approve, "APPROVE_NOT_STORED");
  assert.deepEqual([approve.part, approve.act, approve.authority, approve.reviewDate, approve.comment], ["executive-approver", "approve", "risk-owner-with-executive-approval", "2027-05-08", "Approved with the plan as written."]);
  assert.equal(relationId(approve.approves), created.propose, "APPROVES_SELF_RELATION_NOT_LINKED");
  assert.equal(relationId(approve.actor), harness.users.executiveApprover, "APPROVER_NOT_LINKED");

  assert.ok(revised, "REVISION_NOT_STORED");
  assert.deepEqual([revised.act, revised.choice, revised.revision], ["decide", "Accept", 2]);
  assert.equal(revised.rationale, "Accepted within the owner's authority after the plan was approved.");
  assert.equal(relationId(revised.supersedes), created.propose, "SUPERSEDES_SELF_RELATION_NOT_LINKED");

  assert.ok(voided, "VOID_NOT_STORED");
  assert.deepEqual([voided.act, voided.part ?? null, voided.voidCause, voided.voidRoundNumber], ["void", null, "risk-changed", 1]);
  assert.deepEqual(voided.voids, [created.revised], "VOIDS_NOT_STORED");

  // Linked in the record's link tables, one row each for the rows this test wrote (counted by their own ids).
  for (const [table, documentId] of [
    ["csrm_risk_decisions_risk_lnk", created.propose], ["csrm_risk_decisions_assessment_lnk", created.propose],
    ["csrm_risk_decisions_round_lnk", created.propose], ["csrm_risk_decisions_actor_lnk", created.propose],
    ["csrm_risk_decisions_treatment_owner_lnk", created.propose], ["csrm_risk_decisions_approves_lnk", created.approve],
    ["csrm_risk_decisions_supersedes_lnk", created.revised],
  ] as const) {
    assert.equal(await countLinksOf(table, "csrm_risk_decision_id", "csrm_risk_decisions", documentId), 1, `LINK_ROW_COUNT_${table}`);
  }

  // The risk's two new facts are stored, and the round's recall reason.
  const storedRisk = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(RISK_UID).findOne({ documentId: risk, fields: ["acceptanceState"], populate: { executiveApprover: { fields: ["documentId"] } } } as never) as Promise<Json | null>
  ));
  assert.equal(storedRisk?.acceptanceState, "awaiting-owner", "ACCEPTANCE_STATE_NOT_STORED");
  assert.equal(relationId(storedRisk?.executiveApprover), harness.users.executiveApprover, "EXECUTIVE_APPROVER_NOT_LINKED");
  assert.equal(await countLinksOf("csrm_risks_executive_approver_lnk", "csrm_risk_id", "csrm_risks", risk), 1, "EXECUTIVE_APPROVER_LINK_ROW_COUNT");
  await harness.updateFixtureDocument(ROUND_UID, round, { closedAt: "2026-11-08T06:00:00.000Z", closedBy: harness.users.analyst, outcome: "recalled", outcomeReason: "The residual rating needs another look." });
  const storedRound = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(ROUND_UID).findOne({ documentId: round, fields: ["kind", "outcome", "outcomeReason"] } as never) as Promise<Json | null>
  ));
  assert.deepEqual([storedRound?.kind, storedRound?.outcome, storedRound?.outcomeReason], ["acceptance", "recalled", "The residual rating needs another look."], "ROUND_OUTCOME_REASON_NOT_STORED");
});

test("the review fixture records a current review and the peer facts link, each in its own link table (D-01, D-68)", async () => {
  const harness = await harnessPromise;
  const requestId = await harness.createAssessmentRequestFixture({
    requestNumber: "ACCEPTANCE-SCHEMA-REVIEW",
    title: "Acceptance schema review request",
    requestStatus: "under-review",
    requestor: "owner",
  });
  const assessment = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: "ASM-2026-ACREVW",
    assessmentStatus: "in-review",
    summary: "Acceptance schema review assessment",
    assessmentRequest: requestId,
  });
  // A withdrawn review first, so the fixture is seen to clear the withdrawal when it records a current one.
  await harness.updateFixtureDocument(ASSESSMENT_UID, assessment, {
    reviewedBy: harness.users.analyst, reviewedAt: "2026-11-08T01:00:00.000Z",
    reviewWithdrawnAt: "2026-11-08T02:00:00.000Z", reviewWithdrawnBy: harness.users.secondAnalyst,
    peerApprover: harness.users.secondAnalyst, peerApprovalRequestedAt: "2026-11-08T01:30:00.000Z",
    reviewLog: { schemaVersion: 1, entries: [] },
  });
  const withdrawn = await readReviewFacts(assessment);
  assert.equal(relationId(withdrawn?.reviewWithdrawnBy), harness.users.secondAnalyst, "WITHDRAWN_BY_NOT_LINKED");
  assert.equal(relationId(withdrawn?.peerApprover), harness.users.secondAnalyst, "PEER_APPROVER_NOT_LINKED");
  assert.deepEqual(withdrawn?.reviewLog, { schemaVersion: 1, entries: [] }, "REVIEW_LOG_NOT_STORED");
  assert.equal(await countLinksOf("csrm_assessments_review_withdrawn_by_lnk", "csrm_assessment_id", "csrm_assessments", assessment), 1, "WITHDRAWN_BY_LINK_ROW_COUNT");
  assert.equal(await countLinksOf("csrm_assessments_peer_approver_lnk", "csrm_assessment_id", "csrm_assessments", assessment), 1, "PEER_APPROVER_LINK_ROW_COUNT");

  await harness.setReviewFactsFixture(assessment, { reviewedByDocumentId: harness.users.secondAnalyst, reviewedAt: "2026-11-08T03:00:00.000Z" });
  const current = await readReviewFacts(assessment);
  assert.equal(relationId(current?.reviewedBy), harness.users.secondAnalyst, "FIXTURE_REVIEWER_NOT_LINKED");
  assert.equal(new Date(String(current?.reviewedAt)).toISOString(), "2026-11-08T03:00:00.000Z", "FIXTURE_REVIEWED_AT_NOT_STORED");
  assert.equal(current?.reviewWithdrawnAt ?? null, null, "FIXTURE_LEFT_THE_WITHDRAWAL");
  assert.equal(current?.reviewWithdrawnBy ?? null, null, "FIXTURE_LEFT_THE_WITHDRAWER");
  assert.equal(await countLinksOf("csrm_assessments_review_withdrawn_by_lnk", "csrm_assessment_id", "csrm_assessments", assessment), 0, "FIXTURE_LEFT_THE_WITHDRAWER_LINK");
  // The peer facts are not the fixture's: they stay as written.
  assert.equal(relationId(current?.peerApprover), harness.users.secondAnalyst, "FIXTURE_CHANGED_THE_PEER_APPROVER");

  await harness.updateFixtureDocument(ASSESSMENT_UID, assessment, { peerApprovedBy: harness.users.secondAnalyst, peerApprovedAt: "2026-11-08T04:00:00.000Z" });
  assert.equal(await countLinksOf("csrm_assessments_peer_approved_by_lnk", "csrm_assessment_id", "csrm_assessments", assessment), 1, "PEER_APPROVED_BY_LINK_ROW_COUNT");
});

test("the executive-approver identity holds the Requestor role only (D-61)", async () => {
  const harness = await harnessPromise;
  assert.equal(harness.identities.executiveApprover, "executive-approver");
  const user = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(USER_UID).findOne({
      documentId: harness.users.executiveApprover,
      fields: ["email", "username", "displayName", "accountStatus"],
      populate: { roles: { fields: ["name"] } },
    } as never) as Promise<Json | null>
  ));
  assert.ok(user, "EXECUTIVE_APPROVER_MISSING");
  assert.deepEqual([user.email, user.username, user.displayName, user.accountStatus], ["executive.approver@example.test", "executive-approver", "Executive Approver", "active"]);
  assert.deepEqual((user.roles as Array<{ name: string }>).map((role) => role.name), ["Requestor"], "EXECUTIVE_APPROVER_ROLES");
  // The identity resolves: its own (empty) notification list answers as a Requestor's does.
  const response = await harness.request({ path: "/api/v1/notifications", identity: harness.identities.executiveApprover });
  assert.equal(response.status, 200, "EXECUTIVE_APPROVER_NOT_RESOLVED");
});

test("legacy: every existing assessment reads with null review, peer and acceptance facts and no acceptance round, and a released one keeps its request approved (D-10)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const legacy = legacyAssessmentIds(fixtures);
  for (const documentId of legacy) {
    const facts = await readReviewFacts(documentId);
    assert.ok(facts, `LEGACY_ASSESSMENT_MISSING_${documentId}`);
    for (const key of [...REVIEW_SCALARS, ...REVIEW_RELATIONS]) {
      // `reviewedBy` is the JDL relation older phases may write; the legacy fixtures never do.
      assert.equal(facts[key] ?? null, null, `LEGACY_REVIEW_FACT_SET_${key}_${documentId}`);
    }
  }
  const legacyRounds = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(ROUND_UID).findMany({ filters: { assessment: { documentId: { $in: legacy } }, kind: { $eq: "acceptance" } }, limit: 1000 } as never) as Promise<Json[]>
  ));
  assert.equal(legacyRounds.length, 0, "LEGACY_ASSESSMENT_HAS_AN_ACCEPTANCE_ROUND");
  const legacyDecisions = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(DECISION_UID as never).findMany({ filters: { assessment: { documentId: { $in: legacy } } }, limit: 1000 } as never) as Promise<Json[]>
  ));
  assert.equal(legacyDecisions.length, 0, "LEGACY_ASSESSMENT_HAS_A_DECISION");
  const risks = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(RISK_UID).findMany({
      filters: { assessment: { documentId: { $in: legacy } } },
      fields: ["documentId", "acceptanceState"],
      populate: { executiveApprover: { fields: ["documentId"] } },
      limit: 1000,
    } as never) as Promise<Json[]>
  ));
  assert.ok(risks.some((risk) => risk.documentId === fixtures.aggregate.risk), "LEGACY_RISK_MISSING");
  for (const risk of risks) {
    assert.equal(risk.acceptanceState ?? null, null, `LEGACY_ACCEPTANCE_STATE_SET_${String(risk.documentId)}`);
    assert.equal(risk.executiveApprover ?? null, null, `LEGACY_EXECUTIVE_APPROVER_SET_${String(risk.documentId)}`);
  }

  // Released before Phase 17.1: the request reads approved, not closed (record 3 "Migration").
  const releasedRequest = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(REQUEST_UID).findOne({ documentId: fixtures.requests.complete, fields: ["requestStatus"] } as never) as Promise<Json | null>
  ));
  assert.equal(releasedRequest?.requestStatus, "approved", "LEGACY_RELEASED_REQUEST_CHANGED");
  // Both reads of the released assessment answer as before, with no key outside their published schemas.
  const released = `/api/v1/risk_assessments/${encodeURIComponent(fixtures.releaseFacts.complete)}`;
  for (const [identity, schema] of [[harness.identities.owner, "ParticipantAssessmentDetail"], [harness.identities.analyst, "AnalystAssessmentDetail"]] as const) {
    const response = await harness.request({ path: released, identity });
    assert.equal(response.status, 200, `LEGACY_RELEASED_READ_CHANGED_${identity}`);
    const detail = (await response.json() as { data: Json }).data;
    const keys = specificationProperties(schema);
    assert.deepEqual(Object.keys(detail).filter((key) => !keys.includes(key)), [], `LEGACY_RELEASED_READ_GAINED_A_KEY_${identity}`);
    // 17.2-PLAN-CHECK ruling 31: both details publish and serve the raise vocabulary; on the analyst detail it is null
    // exactly when viewerContestActs is (an analyst who takes no part).
    assert.ok(keys.includes("contestTargetVocabulary"), `CONTEST_VOCABULARY_NOT_PUBLISHED_${schema}`);
    assert.ok("contestTargetVocabulary" in detail, `CONTEST_VOCABULARY_NOT_SERVED_${identity}`);
    if (schema === "AnalystAssessmentDetail") {
      assert.equal(detail.contestTargetVocabulary === null, detail.viewerContestActs === null, "ANALYST_VOCABULARY_NULL_EXACTLY_WITH_ITS_ACTS");
      const published = specificationProperty(schema, "contestTargetVocabulary");
      assert.ok(published.required, "ANALYST_VOCABULARY_NOT_REQUIRED");
      assert.deepEqual(published.property?.anyOf, [{ $ref: "#/components/schemas/ContestTargetVocabulary" }, { type: "null" }], "ANALYST_VOCABULARY_NOT_THE_NULLABLE_PARTICIPANT_SCHEMA");
    }
  }
});

test("no core route serves a risk decision: no harness identity reaches one, and neither the served inventory nor the mounted router holds one (D-02, D-32)", async () => {
  const harness = await harnessPromise;
  const prefix = "/api/csrm-risk-decision";
  const identities = Object.values(harness.identities);
  assert.ok(identities.includes(harness.identities.executiveApprover), "PROBE_LACKS_THE_EXECUTIVE_APPROVER");
  for (const identity of identities) {
    for (const [method, probePath] of [["GET", "/api/csrm-risk-decisions"], ["POST", "/api/csrm-risk-decisions"], ["GET", "/api/csrm-risk-decisions/any-document-id"], ["PUT", "/api/csrm-risk-decisions/any-document-id"], ["DELETE", "/api/csrm-risk-decisions/any-document-id"]] as const) {
      const response = await harness.request({
        path: probePath,
        identity,
        init: { method, ...(method === "POST" || method === "PUT" ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: { act: "decide" } }) } : {}) },
      });
      await response.arrayBuffer();
      assert.ok(response.status === 404 || response.status === 405, `CORE_DECISION_ROUTE_ANSWERED_${method}_${probePath}_${identity}_${response.status}`);
    }
  }
  const inventoryPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "served-operations.json");
  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8")) as { served: Array<{ path: string; apiName: string }> };
  assert.ok(inventory.served.length > 0, "SERVED_INVENTORY_EMPTY");
  for (const row of inventory.served) {
    assert.equal(row.path.startsWith(prefix), false, `CORE_DECISION_ROUTE_SERVED_${row.path}`);
    assert.equal(row.apiName === "csrm-risk-decision", false, `DECISION_API_ROUTER_SERVED_${row.path}`);
  }
  const mounted = harness.listMountedContentApiRoutes();
  for (const route of [...mounted.applicationRoutes, ...mounted.rootRoutes]) {
    assert.equal(route.path.startsWith(prefix), false, `CORE_DECISION_ROUTE_MOUNTED_${route.path}`);
  }
  for (const route of mounted.applicationRoutes) assert.notEqual(route.apiName, "csrm-risk-decision", `DECISION_API_ROUTER_MOUNTED_${route.path}`);
  for (const layer of [...mounted.koaLayers, ...mounted.rootKoaLayers]) {
    assert.equal(layer.path.startsWith(prefix), false, `CORE_DECISION_LAYER_MOUNTED_${layer.path}`);
  }
});
