import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17.2 (D-01, D-04, D-10, D-20; docs/contract-gaps/phase-17.2-contest-points.md, "Approved Compatibility
 * Extension", "Targets and Snapshots" and "Migration"; 17.2-PLAN-CHECK ruling 13): the approved contest storage, mounted.
 * A fresh boot creates csrm_contest_points, csrm_contest_entries, their eight link tables and the round's
 * closed_by_parts column; a point and an entry round-trip through the Document Service with every attribute; no core
 * route serves either type for any harness identity; hard-deleting a contested control implementation inside a
 * transaction nulls the point's link and keeps the point and its snapshot; the round's outcomeReason holds a 2,000
 * character send-back message and refuses 2,001; and every seeded assessment and round reads as before, with no point.
 */

const harnessPromise = startAuthorizationHttpHarness({ freshDatabase: true });
after(async () => (await harnessPromise).close());

const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const ENTRY_UID = "api::csrm-contest-point.csrm-contest-entry";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const RISK_UID = "api::csrm-risk.csrm-risk";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const CONTROL_UID = "api::csrm-control.csrm-control";
const IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";

type Json = Record<string, unknown>;

/** csrm_contest_points' scalar columns (the record's attribute table, as a fresh boot names them). */
const POINT_COLUMNS = [
  "id", "document_id", "number", "raiser_parts", "raised_at", "target_kind", "target_field", "target_snapshot", "reason", "status",
] as const;

/** csrm_contest_entries' scalar columns. */
const ENTRY_COLUMNS = ["id", "document_id", "sequence", "kind", "author_parts", "body", "answer_outcome", "via_undo", "posted_at"] as const;

/** The eight link tables the record names, each with its owner column and its target column (Strapi's naming). */
const LINK_TABLES: ReadonlyArray<readonly [table: string, owner: string, target: string]> = [
  ["csrm_contest_points_assessment_lnk", "csrm_contest_point_id", "csrm_assessment_id"],
  ["csrm_contest_points_round_lnk", "csrm_contest_point_id", "csrm_assessment_round_id"],
  ["csrm_contest_points_raised_by_lnk", "csrm_contest_point_id", "idambox_user_id"],
  ["csrm_contest_points_risk_lnk", "csrm_contest_point_id", "csrm_risk_id"],
  ["csrm_contest_points_control_implementation_lnk", "csrm_contest_point_id", "csrm_control_implementation_id"],
  // The unidirectional self-relation: Strapi names the target column `inv_<owner>` when both ends are one type.
  ["csrm_contest_points_follows_up_lnk", "csrm_contest_point_id", "inv_csrm_contest_point_id"],
  ["csrm_contest_entries_point_lnk", "csrm_contest_entry_id", "csrm_contest_point_id"],
  ["csrm_contest_entries_author_lnk", "csrm_contest_entry_id", "idambox_user_id"],
];

let sequence = 0;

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

/** The test's own request, assessment, risk and open acceptance round, so no seeded fixture gains a point from it. */
async function contestFixture(label: string): Promise<{ assessment: string; risk: string; round: string }> {
  const harness = await harnessPromise;
  sequence += 1;
  const requestId = await harness.createAssessmentRequestFixture({
    requestNumber: `CONTEST-SCHEMA-${label}-${sequence}`,
    title: `Contest schema ${label} request`,
    requestStatus: "under-review",
    requestor: "owner",
  });
  const assessment = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-CS${label}${sequence}`,
    assessmentStatus: "in-review",
    summary: `Contest schema ${label} assessment`,
    assessmentRequest: requestId,
  });
  const risk = await harness.createRiskRegisterFixture(assessment, { riskNumber: `RSK-2026-CS${label}${sequence}`, riskStatement: `Contest schema ${label} risk` });
  await harness.updateFixtureDocument(RISK_UID, risk, { riskOwner: harness.users.riskOwner, acceptanceState: "awaiting-owner" });
  const round = await harness.createFixtureDocument(ROUND_UID, {
    assessment,
    kind: "acceptance",
    number: 1,
    openedAt: "2026-11-16T01:00:00.000Z",
    openedBy: harness.users.analyst,
  });
  return { assessment, risk, round };
}

/** A control-implementation target's envelope v1 snapshot, as the raiser's projection showed it. */
function implementationSnapshot(fixture: { assessment: string; risk: string }, implementation: string): Json {
  return {
    schemaVersion: 1,
    fieldSetVersion: 1,
    target: {
      kind: "control-implementation", field: null, label: "CTL-CS-001 Contest schema control", assessmentId: fixture.assessment,
      riskId: fixture.risk, riskNumber: "RSK-2026-CS", controlImplementationId: implementation, controlNumber: "CTL-CS-001",
      controlName: "Contest schema control",
    },
    fields: [
      { key: "controlStatus", value: "Implemented" },
      { key: "effectivenessRating", value: "Effective" },
      { key: "evidence", value: "Quarterly access review minutes." },
    ],
  };
}

const POINT_POPULATE = {
  assessment: { fields: ["documentId"] }, round: { fields: ["documentId"] }, raisedBy: { fields: ["documentId"] },
  risk: { fields: ["documentId"] }, controlImplementation: { fields: ["documentId"] }, followsUp: { fields: ["documentId"] },
};

async function readPoint(documentId: string): Promise<Json | null> {
  const harness = await harnessPromise;
  return harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(POINT_UID as never).findOne({ documentId, populate: POINT_POPULATE } as never) as Promise<Json | null>
  ));
}

test("a fresh boot creates csrm_contest_points, csrm_contest_entries, the eight link tables and the round's closed_by_parts, holding no point (D-01)", async () => {
  const harness = await harnessPromise;
  // listTableColumns reads `PRAGMA table_info(<table>)`: the record's names, confirmed on a fresh boot.
  const pointColumns = await harness.listTableColumns("csrm_contest_points");
  for (const column of POINT_COLUMNS) assert.ok(pointColumns.includes(column), `POINT_COLUMN_MISSING_${column}`);
  const entryColumns = await harness.listTableColumns("csrm_contest_entries");
  for (const column of ENTRY_COLUMNS) assert.ok(entryColumns.includes(column), `ENTRY_COLUMN_MISSING_${column}`);
  // The self-relation took the approved relation form, not the fallback string.
  assert.equal(pointColumns.includes("follows_up_id"), false, "POINT_FALLBACK_COLUMN_follows_up_id");
  const roundColumns = await harness.listTableColumns("csrm_assessment_rounds");
  for (const column of ["closed_by_parts", "outcome", "outcome_reason"]) assert.ok(roundColumns.includes(column), `ROUND_COLUMN_MISSING_${column}`);
  for (const [table, owner, target] of LINK_TABLES) {
    const linkColumns = await harness.listTableColumns(table);
    assert.ok(linkColumns.includes(owner), `LINK_OWNER_COLUMN_MISSING_${table}`);
    assert.ok(linkColumns.includes(target), `LINK_TARGET_COLUMN_MISSING_${table}`);
  }
  // Unidirectional relations (D-01): no target type gains an inverse column for a point or an entry.
  for (const table of ["idambox_users", "csrm_assessments", "csrm_risks", "csrm_assessment_rounds", "csrm_control_implementations"]) {
    const other = await harness.listTableColumns(table);
    assert.ok(other.length > 0, `TABLE_MISSING_${table}`);
    assert.equal(other.some((column) => /contest/.test(column)), false, `UNEXPECTED_CONTEST_COLUMN_ON_${table}`);
  }
  // Additive and empty (the record's "Migration"): no backfill, no seed and no migration file.
  assert.equal(await countRows("csrm_contest_points"), 0, "POINT_TABLE_SEEDED");
  assert.equal(await countRows("csrm_contest_entries"), 0, "ENTRY_TABLE_SEEDED");
  const migrations = path.resolve(__dirname, "..", "..", "..", "database", "migrations");
  let files: string[] = [];
  try { files = readdirSync(migrations).filter((name) => name !== ".gitkeep"); } catch { files = []; }
  assert.deepEqual(files, [], "MIGRATION_FILE_PRESENT");
});

test("a point and its entries round-trip through the Document Service with every attribute, linked in their link tables (D-01)", async () => {
  const harness = await harnessPromise;
  const fixture = await contestFixture("STORE");
  const snapshot = {
    schemaVersion: 1,
    fieldSetVersion: 1,
    target: { kind: "risk-field", field: "riskStatement", label: "Risk statement", assessmentId: fixture.assessment, riskId: fixture.risk, riskNumber: "RSK-2026-CS", controlImplementationId: null, controlNumber: null, controlName: null },
    fields: [{ key: "riskStatement", value: "Contest schema STORE risk" }],
  };
  const created = await harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(async () => {
    const first = await (backend.documents(POINT_UID as never).create({ data: {
      assessment: fixture.assessment, round: fixture.round, number: 1, raisedBy: harness.users.riskOwner,
      raiserParts: { schemaVersion: 1, parts: ["risk-owner"] }, raisedAt: "2026-11-16T02:00:00.000Z",
      targetKind: "risk-field", targetField: "riskStatement", risk: fixture.risk, targetSnapshot: snapshot,
      reason: "The statement understates the exposure of the payroll export.", status: "open",
    } } as never) as Promise<Json>);
    const second = await (backend.documents(POINT_UID as never).create({ data: {
      assessment: fixture.assessment, round: fixture.round, number: 2, raisedBy: harness.users.riskOwner,
      raiserParts: { schemaVersion: 1, parts: ["risk-owner"] }, raisedAt: "2026-11-16T02:10:00.000Z",
      targetKind: "assessment-field", targetField: "summary",
      targetSnapshot: { schemaVersion: 1, fieldSetVersion: 1, target: { kind: "assessment-field", field: "summary", label: "Summary", assessmentId: fixture.assessment }, fields: [{ key: "summary", value: "Contest schema STORE assessment" }] },
      reason: "A follow-up on point 1.", followsUp: first.documentId, status: "open",
    } } as never) as Promise<Json>);
    const answer = await (backend.documents(ENTRY_UID as never).create({ data: {
      point: first.documentId, sequence: 1, kind: "answer", author: harness.users.analyst,
      authorParts: { schemaVersion: 1, parts: ["security-analyst"] }, body: "Changed: the statement now names the export.",
      answerOutcome: "changed", postedAt: "2026-11-16T03:00:00.000Z",
    } } as never) as Promise<Json>);
    const withdrawn = await (backend.documents(ENTRY_UID as never).create({ data: {
      point: second.documentId, sequence: 1, kind: "withdrawn", author: harness.users.riskOwner,
      authorParts: { schemaVersion: 1, parts: ["risk-owner"] }, viaUndo: true, postedAt: "2026-11-16T02:10:30.000Z",
    } } as never) as Promise<Json>);
    return { first: String(first.documentId), second: String(second.documentId), answer: String(answer.documentId), withdrawn: String(withdrawn.documentId) };
  }));

  const first = await readPoint(created.first);
  assert.ok(first, "POINT_NOT_STORED");
  assert.deepEqual([first.number, first.targetKind, first.targetField, first.status], [1, "risk-field", "riskStatement", "open"]);
  assert.equal(first.reason, "The statement understates the exposure of the payroll export.");
  assert.deepEqual(first.raiserParts, { schemaVersion: 1, parts: ["risk-owner"] }, "RAISER_PARTS_NOT_STORED");
  assert.deepEqual(first.targetSnapshot, snapshot, "TARGET_SNAPSHOT_NOT_STORED");
  assert.equal(new Date(String(first.raisedAt)).toISOString(), "2026-11-16T02:00:00.000Z", "RAISED_AT_NOT_STORED");
  assert.equal(relationId(first.assessment), fixture.assessment, "POINT_ASSESSMENT_NOT_LINKED");
  assert.equal(relationId(first.round), fixture.round, "POINT_ROUND_NOT_LINKED");
  assert.equal(relationId(first.raisedBy), harness.users.riskOwner, "POINT_RAISER_NOT_LINKED");
  assert.equal(relationId(first.risk), fixture.risk, "POINT_RISK_NOT_LINKED");
  assert.equal(first.controlImplementation ?? null, null, "POINT_CONTROL_IMPLEMENTATION_SET");
  assert.equal(first.followsUp ?? null, null, "FIRST_POINT_FOLLOWS_UP_SET");

  const second = await readPoint(created.second);
  assert.ok(second, "FOLLOW_UP_NOT_STORED");
  assert.deepEqual([second.number, second.targetKind, second.targetField], [2, "assessment-field", "summary"]);
  assert.equal(second.risk ?? null, null, "ASSESSMENT_FIELD_POINT_RISK_SET");
  assert.equal(relationId(second.followsUp), created.first, "FOLLOWS_UP_SELF_RELATION_NOT_LINKED");

  const readEntry = (documentId: string) => harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(ENTRY_UID as never).findOne({ documentId, populate: { point: { fields: ["documentId"] }, author: { fields: ["documentId"] } } } as never) as Promise<Json | null>
  ));
  const answer = await readEntry(created.answer);
  assert.ok(answer, "ANSWER_NOT_STORED");
  assert.deepEqual([answer.sequence, answer.kind, answer.answerOutcome, answer.body], [1, "answer", "changed", "Changed: the statement now names the export."]);
  assert.equal(answer.viaUndo, false, "VIA_UNDO_DEFAULT_NOT_FALSE");
  assert.deepEqual(answer.authorParts, { schemaVersion: 1, parts: ["security-analyst"] }, "AUTHOR_PARTS_NOT_STORED");
  assert.equal(new Date(String(answer.postedAt)).toISOString(), "2026-11-16T03:00:00.000Z", "POSTED_AT_NOT_STORED");
  assert.equal(relationId(answer.point), created.first, "ENTRY_POINT_NOT_LINKED");
  assert.equal(relationId(answer.author), harness.users.analyst, "ENTRY_AUTHOR_NOT_LINKED");
  const withdrawn = await readEntry(created.withdrawn);
  assert.ok(withdrawn, "WITHDRAWN_NOT_STORED");
  assert.deepEqual([withdrawn.kind, withdrawn.viaUndo, withdrawn.body ?? null, withdrawn.answerOutcome ?? null], ["withdrawn", true, null, null]);

  // Linked in the record's link tables, one row each for the rows this test wrote (counted by their own ids).
  for (const [table, ownerColumn, ownerTable, documentId] of [
    ["csrm_contest_points_assessment_lnk", "csrm_contest_point_id", "csrm_contest_points", created.first],
    ["csrm_contest_points_round_lnk", "csrm_contest_point_id", "csrm_contest_points", created.first],
    ["csrm_contest_points_raised_by_lnk", "csrm_contest_point_id", "csrm_contest_points", created.first],
    ["csrm_contest_points_risk_lnk", "csrm_contest_point_id", "csrm_contest_points", created.first],
    ["csrm_contest_points_follows_up_lnk", "csrm_contest_point_id", "csrm_contest_points", created.second],
    ["csrm_contest_entries_point_lnk", "csrm_contest_entry_id", "csrm_contest_entries", created.answer],
    ["csrm_contest_entries_author_lnk", "csrm_contest_entry_id", "csrm_contest_entries", created.answer],
  ] as const) {
    assert.equal(await countLinksOf(table, ownerColumn, ownerTable, documentId), 1, `LINK_ROW_COUNT_${table}`);
  }
});

test("hard-deleting a contested control implementation inside a transaction nulls the point's link and keeps the point and its snapshot (D-04, D-10)", async () => {
  const harness = await harnessPromise;
  const fixture = await contestFixture("CASCADE");
  const control = await harness.createFixtureDocument(CONTROL_UID, {
    controlNumber: `CTL-CS-CASCADE-${sequence}`, name: "Contest schema control", description: "Contest schema control", controlType: "Preventive", framework: "Mounted test framework", frameworkVersion: "1",
  });
  const implementation = await harness.createFixtureDocument(IMPLEMENTATION_UID, {
    control, risk: fixture.risk, controlStatus: "Implemented", controlOwner: harness.users.riskOwner, effectivenessRating: "Effective", evidence: "Quarterly access review minutes.",
  });
  const snapshot = implementationSnapshot(fixture, implementation);
  const point = await harness.createFixtureDocument(POINT_UID, {
    assessment: fixture.assessment, round: fixture.round, number: 1, raisedBy: harness.users.riskOwner,
    raiserParts: { schemaVersion: 1, parts: ["risk-owner"] }, raisedAt: "2026-11-16T04:00:00.000Z",
    targetKind: "control-implementation", risk: fixture.risk, controlImplementation: implementation, targetSnapshot: snapshot,
    reason: "The evidence is a meeting note, not a review record.", status: "open",
  });
  await harness.createFixtureDocument(ENTRY_UID, {
    point, sequence: 1, kind: "reply", author: harness.users.riskOwner, authorParts: { schemaVersion: 1, parts: ["risk-owner"] },
    body: "Attach the signed review instead.", postedAt: "2026-11-16T04:05:00.000Z",
  });
  const linked = await readPoint(point);
  assert.equal(relationId(linked?.controlImplementation), implementation, "POINT_CONTROL_IMPLEMENTATION_NOT_LINKED");
  assert.equal(await countLinksOf("csrm_contest_points_control_implementation_lnk", "csrm_contest_point_id", "csrm_contest_points", point), 1, "CASCADE_LINK_ROW_BEFORE");
  const pointsBefore = await countRows("csrm_contest_points");
  const entriesBefore = await countRows("csrm_contest_entries");

  // deleteControlImplementation's own call (control-implementation-workflow.ts), inside the assessment mutation's transaction.
  await harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(async () => {
    await backend.documents(IMPLEMENTATION_UID).delete({ documentId: implementation } as never);
  }));

  assert.equal(await harness.getControlImplementation(implementation), null, "CONTROL_IMPLEMENTATION_NOT_DELETED");
  const after = await readPoint(point);
  assert.ok(after, "CASCADE_DELETED_THE_POINT");
  assert.equal(after.controlImplementation ?? null, null, "CASCADE_LEFT_THE_LINK");
  assert.deepEqual(after.targetSnapshot, snapshot, "CASCADE_CHANGED_THE_SNAPSHOT");
  assert.deepEqual([after.number, after.targetKind, after.status, after.reason], [1, "control-implementation", "open", "The evidence is a meeting note, not a review record."]);
  assert.equal(relationId(after.risk), fixture.risk, "CASCADE_CHANGED_THE_RISK_LINK");
  assert.equal(await countLinksOf("csrm_contest_points_control_implementation_lnk", "csrm_contest_point_id", "csrm_contest_points", point), 0, "CASCADE_LINK_ROW_AFTER");
  assert.equal(await countRows("csrm_contest_points"), pointsBefore, "CASCADE_CHANGED_THE_POINT_COUNT");
  assert.equal(await countRows("csrm_contest_entries"), entriesBefore, "CASCADE_CHANGED_THE_ENTRY_COUNT");
});

test("ruling 13: a returned round's outcomeReason holds a 2,000 character message and refuses 2,001, and closedByParts is stored (D-11)", async () => {
  const harness = await harnessPromise;
  const fixture = await contestFixture("RETURN");
  const message = "m".repeat(2000);
  await harness.updateFixtureDocument(ROUND_UID, fixture.round, {
    closedAt: "2026-11-16T05:00:00.000Z", closedBy: harness.users.riskOwner, outcome: "returned", outcomeReason: message,
    closedByParts: { schemaVersion: 1, parts: ["risk-owner"] },
  });
  const read = () => harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(ROUND_UID).findOne({ documentId: fixture.round, fields: ["kind", "outcome", "outcomeReason", "closedByParts", "closedAt"], populate: { closedBy: { fields: ["documentId"] } } } as never) as Promise<Json | null>
  ));
  const stored = await read();
  assert.ok(stored, "RETURNED_ROUND_MISSING");
  assert.equal(stored.outcome, "returned", "RETURNED_OUTCOME_NOT_STORED");
  assert.equal(typeof stored.outcomeReason === "string" ? stored.outcomeReason.length : -1, 2000, "OUTCOME_REASON_2000_NOT_STORED_WHOLE");
  assert.equal(stored.outcomeReason, message);
  assert.deepEqual(stored.closedByParts, { schemaVersion: 1, parts: ["risk-owner"] }, "CLOSED_BY_PARTS_NOT_STORED");
  assert.equal(relationId(stored.closedBy), harness.users.riskOwner, "CLOSED_BY_NOT_LINKED");

  await assert.rejects(
    harness.updateFixtureDocument(ROUND_UID, fixture.round, { outcomeReason: "n".repeat(2001) }),
    "OUTCOME_REASON_2001_ACCEPTED",
  );
  assert.deepEqual(await read(), stored, "REFUSED_UPDATE_CHANGED_THE_ROUND");
});

test("legacy: every seeded assessment's rounds read with no closedByParts and as seeded, its risks unchanged, and no point exists for it (D-01)", async () => {
  const harness = await harnessPromise;
  const participant = await harness.seedParticipantFixtures();
  const workflow = await harness.seedAssessmentWorkflowFixtures();
  const legacy = [...new Set([participant.assessment, ...Object.values(workflow.releaseFacts), workflow.aggregate.assessment, workflow.concurrency.assessment])];
  const rounds = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(ROUND_UID).findMany({ filters: { assessment: { documentId: { $in: legacy } } }, fields: ["documentId", "kind", "number", "closedAt", "outcome", "outcomeReason", "closedByParts"], limit: 1000 } as never) as Promise<Json[]>
  ));
  const seeded = rounds.find((round) => round.documentId === participant.round);
  assert.ok(seeded, "LEGACY_ROUND_MISSING");
  assert.deepEqual([seeded.kind, seeded.number, seeded.closedAt ?? null, seeded.outcome ?? null, seeded.outcomeReason ?? null], ["response", 1, null, null, null], "LEGACY_ROUND_CHANGED");
  for (const round of rounds) assert.equal(round.closedByParts ?? null, null, `LEGACY_ROUND_CLOSED_BY_PARTS_SET_${String(round.documentId)}`);
  const risks = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(RISK_UID).findMany({ filters: { documentId: { $in: [participant.risks.requestor, participant.risks.owner, participant.risks.withdrawn] } }, fields: ["documentId", "acceptanceState", "withdrawnAt"], limit: 10 } as never) as Promise<Json[]>
  ));
  assert.equal(risks.length, 3, "LEGACY_RISKS_MISSING");
  for (const risk of risks) {
    assert.equal(risk.acceptanceState ?? null, null, `LEGACY_RISK_ACCEPTANCE_STATE_SET_${String(risk.documentId)}`);
    // P3 is seeded withdrawn and P1 and P2 current; the contest storage changes neither.
    assert.equal((risk.withdrawnAt ?? null) !== null, risk.documentId === participant.risks.withdrawn, `LEGACY_RISK_WITHDRAWAL_CHANGED_${String(risk.documentId)}`);
  }
  assert.ok(await harness.getControlImplementation(participant.controlImplementation), "LEGACY_CONTROL_IMPLEMENTATION_MISSING");
  const points = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(POINT_UID as never).findMany({ filters: { assessment: { documentId: { $in: legacy } } }, limit: 1000 } as never) as Promise<Json[]>
  ));
  assert.equal(points.length, 0, "LEGACY_ASSESSMENT_HAS_A_POINT");
});

test("no core route serves a contest point or entry: no harness identity reaches one, and neither the served inventory nor the mounted router holds one (D-01, D-20)", async () => {
  const harness = await harnessPromise;
  const identities = Object.values(harness.identities);
  assert.ok(identities.length > 1, "PROBE_HAS_NO_IDENTITIES");
  const pointsBefore = await countRows("csrm_contest_points");
  const entriesBefore = await countRows("csrm_contest_entries");
  for (const plural of ["csrm-contest-points", "csrm-contest-entries"]) {
    for (const identity of identities) {
      for (const [method, probePath] of [["GET", `/api/${plural}`], ["POST", `/api/${plural}`], ["GET", `/api/${plural}/any-document-id`], ["PUT", `/api/${plural}/any-document-id`], ["DELETE", `/api/${plural}/any-document-id`]] as const) {
        const response = await harness.request({
          path: probePath,
          identity,
          init: { method, ...(method === "POST" || method === "PUT" ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: { number: 1, status: "open", kind: "reply" } }) } : {}) },
        });
        await response.arrayBuffer();
        assert.ok(response.status === 404 || response.status === 405, `CORE_CONTEST_ROUTE_ANSWERED_${method}_${probePath}_${identity}_${response.status}`);
      }
    }
  }
  assert.equal(await countRows("csrm_contest_points"), pointsBefore, "CORE_ROUTE_PROBE_WROTE_A_POINT");
  assert.equal(await countRows("csrm_contest_entries"), entriesBefore, "CORE_ROUTE_PROBE_WROTE_AN_ENTRY");
  const prefixes = ["/api/csrm-contest-point", "/api/csrm-contest-entr"];
  const inventoryPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "served-operations.json");
  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8")) as { served: Array<{ path: string; apiName: string; routerFile: string; handler: string }> };
  assert.ok(inventory.served.length > 0, "SERVED_INVENTORY_EMPTY");
  // 17.2-04 serves the contest point operations from the API's own standalone router (routes/contest-points.ts) and no
  // other: every row of the API is that router's, under the assessment's contest_points path, to one of its handlers.
  const operationsPrefix = "/api/v1/risk_assessments/:assessmentId/contest_points";
  for (const row of inventory.served) {
    for (const prefix of prefixes) assert.equal(row.path.startsWith(prefix), false, `CORE_CONTEST_ROUTE_SERVED_${row.path}`);
    if (row.apiName !== "csrm-contest-point") continue;
    assert.equal(row.routerFile, "csrm-contest-point/routes/contest-points.ts", `CONTEST_API_OTHER_ROUTER_SERVED_${row.path}`);
    assert.ok(row.path.startsWith(operationsPrefix), `CONTEST_API_ROUTE_OUTSIDE_THE_OPERATIONS_${row.path}`);
    assert.ok(row.handler.startsWith("api::csrm-contest-point.contest-point."), `CONTEST_API_CORE_HANDLER_${row.handler}`);
  }
  assert.equal(inventory.served.filter((row) => row.apiName === "csrm-contest-point").length, 8, "CONTEST_API_SERVES_THE_EIGHT_OPERATIONS");
  const mounted = harness.listMountedContentApiRoutes();
  for (const route of [...mounted.applicationRoutes, ...mounted.rootRoutes]) {
    for (const prefix of prefixes) assert.equal(route.path.startsWith(prefix), false, `CORE_CONTEST_ROUTE_MOUNTED_${route.path}`);
  }
  for (const route of mounted.applicationRoutes.filter((candidate) => candidate.apiName === "csrm-contest-point")) {
    assert.equal(route.routerName, "contest-points", `CONTEST_API_OTHER_ROUTER_MOUNTED_${route.path}`);
    assert.ok(route.handler.startsWith("api::csrm-contest-point.contest-point."), `CONTEST_API_CORE_HANDLER_MOUNTED_${route.handler}`);
  }
  assert.equal(mounted.applicationRoutes.filter((route) => route.apiName === "csrm-contest-point").length, 8, "CONTEST_API_MOUNTS_THE_EIGHT_OPERATIONS");
  for (const layer of [...mounted.koaLayers, ...mounted.rootKoaLayers]) {
    for (const prefix of prefixes) assert.equal(layer.path.startsWith(prefix), false, `CORE_CONTEST_LAYER_MOUNTED_${layer.path}`);
  }
  // The types are mounted, with no core router (they exist, and only the operations reach them).
  const mountedTypes = await harness.withBackendFixture(async (backend: Core.Strapi) => [POINT_UID, ENTRY_UID].filter((uid) => Boolean(backend.contentTypes[uid as never])));
  assert.deepEqual(mountedTypes, [POINT_UID, ENTRY_UID], "CONTEST_TYPES_NOT_MOUNTED");
});
