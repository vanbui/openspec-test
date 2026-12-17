import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 17 (D-01, D-05, D-11, D-23; docs/contract-gaps/phase-17-response-rounds.md, "Approved Compatibility Extension"
 * and "Migration"): the approved response storage, mounted. A fresh boot creates the three tables, their link tables and
 * the private gate pair on CsrmAssessment, and holds no round, response or item; a round, a response and an item written
 * through the Document Service in one transaction are stored and linked, and a transaction that throws leaves none; and
 * every existing assessment reads with no gate fact and no round, so the v1 reads answer as before. No core route
 * serves any of the three types.
 */

const harnessPromise = startAuthorizationHttpHarness({ freshDatabase: true });
after(async () => (await harnessPromise).close());

const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";

const NEW_TABLES = ["csrm_assessment_rounds", "csrm_round_responses", "csrm_response_items"] as const;
const GATE_KEYS = ["sharedWithParticipantsAt", "sharedWithParticipantsBy"] as const;

type Json = Record<string, unknown>;

/** The record's link tables, each with its owner column and its target column (Strapi's naming). */
const LINK_TABLES: ReadonlyArray<readonly [table: string, owner: string, target: string]> = [
  ["csrm_assessment_rounds_assessment_lnk", "csrm_assessment_round_id", "csrm_assessment_id"],
  ["csrm_assessment_rounds_opened_by_lnk", "csrm_assessment_round_id", "idambox_user_id"],
  ["csrm_assessment_rounds_closed_by_lnk", "csrm_assessment_round_id", "idambox_user_id"],
  ["csrm_round_responses_round_lnk", "csrm_round_response_id", "csrm_assessment_round_id"],
  ["csrm_round_responses_assessment_lnk", "csrm_round_response_id", "csrm_assessment_id"],
  ["csrm_round_responses_responder_lnk", "csrm_round_response_id", "idambox_user_id"],
  ["csrm_response_items_response_lnk", "csrm_response_item_id", "csrm_round_response_id"],
  ["csrm_response_items_round_lnk", "csrm_response_item_id", "csrm_assessment_round_id"],
  ["csrm_response_items_assessment_lnk", "csrm_response_item_id", "csrm_assessment_id"],
  ["csrm_response_items_risk_lnk", "csrm_response_item_id", "csrm_risk_id"],
  ["csrm_response_items_decided_by_lnk", "csrm_response_item_id", "idambox_user_id"],
  ["csrm_response_items_control_implementation_lnk", "csrm_response_item_id", "csrm_control_implementation_id"],
  ["csrm_assessments_shared_with_participants_by_lnk", "csrm_assessment_id", "idambox_user_id"],
];

async function countRows(table: string): Promise<number> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend) => {
    const [row] = await (backend.db.connection(table).count({ total: "*" }) as unknown as Promise<Array<{ total: unknown }>>);
    return Number(row?.total ?? Number.NaN);
  });
}

type WorkflowFixtures = Awaited<ReturnType<AuthorizationHttpHarness["seedAssessmentWorkflowFixtures"]>>;

/** The workflow fixtures' assessments, every one written before Phase 17 had a gate or a round: the legacy set. */
function legacyAssessmentIds(fixtures: WorkflowFixtures): string[] {
  return [...new Set([...Object.values(fixtures.releaseFacts), fixtures.aggregate.assessment, fixtures.concurrency.assessment])];
}

/** Over the named assessments only: their rows, those gated, their gate links and the rounds linked to them. */
async function legacyCounts(documentIds: readonly string[]): Promise<{ rows: number; gated: number; gateLinks: number; rounds: number }> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend) => {
    type Counted = { whereIn: (column: string, values: readonly unknown[]) => Counted; whereNotNull: (column: string) => Counted; count: (spec: Json) => Promise<Array<{ total: unknown }>>; select: (column: string) => Promise<Array<{ id: unknown }>> };
    const table = (name: string) => backend.db.connection(name) as unknown as Counted;
    const total = async (query: Counted) => Number((await query.count({ total: "*" }))[0]?.total ?? Number.NaN);
    const rowIds = (await table("csrm_assessments").whereIn("document_id", documentIds).select("id")).map((row) => row.id);
    return {
      rows: rowIds.length,
      gated: await total(table("csrm_assessments").whereIn("id", rowIds).whereNotNull("shared_with_participants_at")),
      gateLinks: await total(table("csrm_assessments_shared_with_participants_by_lnk").whereIn("csrm_assessment_id", rowIds)),
      rounds: await total(table("csrm_assessment_rounds_assessment_lnk").whereIn("csrm_assessment_id", rowIds)),
    };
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

async function request(requestPath: string, identity: string): Promise<{ status: number; text: string; body: Json }> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: requestPath, identity });
  const text = await response.text();
  return { status: response.status, text, body: text.length > 0 ? JSON.parse(text) as Json : {} };
}

function specificationProperties(schema: string): string[] {
  const specificationPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "specification.json");
  const specification = JSON.parse(readFileSync(specificationPath, "utf8")) as { components: { schemas: Record<string, { properties?: Json }> } };
  const properties = specification.components.schemas[schema]?.properties;
  assert.ok(properties, `SPECIFICATION_SCHEMA_MISSING_${schema}`);
  return Object.keys(properties);
}

function relationId(value: unknown): string | null {
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string"
    ? (value as { documentId: string }).documentId
    : null;
}

test("a fresh boot creates the three response tables, their link tables and the gate pair, and holds no round, response or item (D-01, D-11)", async () => {
  const harness = await harnessPromise;
  // listTableColumns reads `PRAGMA table_info(<table>)`: the record's names, confirmed on a fresh boot.
  const expectedColumns: Record<(typeof NEW_TABLES)[number], string[]> = {
    csrm_assessment_rounds: ["id", "document_id", "kind", "number", "opened_at", "message", "closed_at", "outcome"],
    csrm_round_responses: ["id", "document_id", "parts_at_opening", "status", "draft", "nothing_to_add", "saved_at", "submitted_at", "carried_from_round"],
    csrm_response_items: ["id", "document_id", "position", "kind", "proposal", "decision", "decided_values", "decision_reason", "decided_at", "accepted_fingerprint", "decision_log"],
  };
  for (const table of NEW_TABLES) {
    const columns = await harness.listTableColumns(table);
    for (const column of expectedColumns[table]) {
      assert.ok(columns.includes(column), `RESPONSE_COLUMN_MISSING_${table}_${column}`);
    }
  }
  const assessmentColumns = await harness.listTableColumns("csrm_assessments");
  assert.ok(assessmentColumns.includes("shared_with_participants_at"), "GATE_COLUMN_MISSING_shared_with_participants_at");
  for (const [table, owner, target] of LINK_TABLES) {
    const linkColumns = await harness.listTableColumns(table);
    assert.ok(linkColumns.includes(owner), `LINK_OWNER_COLUMN_MISSING_${table}`);
    assert.ok(linkColumns.includes(target), `LINK_TARGET_COLUMN_MISSING_${table}`);
  }
  // Unidirectional relations (D-01): no existing type gains an inverse column for a round, a response or an item.
  for (const table of ["idambox_users", "csrm_assessments", "csrm_risks", "csrm_control_implementations"]) {
    const other = await harness.listTableColumns(table);
    assert.ok(other.length > 0, `TABLE_MISSING_${table}`);
    assert.equal(other.some((column) => /round|response_item/.test(column)), false, `UNEXPECTED_RESPONSE_COLUMN_ON_${table}`);
  }
  // Additive and empty (record 1 "Migration"): no backfill and no seed.
  for (const table of NEW_TABLES) {
    assert.equal(await countRows(table), 0, `RESPONSE_TABLE_SEEDED_${table}`);
  }
});

test("legacy: every existing assessment reads with no gate fact and no round, and the v1 reads answer as before (D-05, D-23)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();

  // No existing assessment carries the gate: the column is null on every legacy assessment and none is linked to a
  // sharer or a round. The counts read the workflow fixtures' own assessments, so a gated assessment or a round another
  // test in this file writes never reaches them, whatever order the tests run in.
  const legacy = legacyAssessmentIds(fixtures);
  const counts = await legacyCounts(legacy);
  assert.equal(counts.rows, legacy.length, "LEGACY_ASSESSMENT_ROW_MISSING");
  assert.equal(counts.gated, 0, "LEGACY_ASSESSMENT_GATED");
  assert.equal(counts.gateLinks, 0, "LEGACY_ASSESSMENT_GATE_LINKED");
  assert.equal(counts.rounds, 0, "LEGACY_ASSESSMENT_HAS_A_ROUND");
  const assessments = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents("api::csrm-assessment.csrm-assessment").findMany({
      filters: { documentId: { $in: legacy } },
      fields: ["documentId", "sharedWithParticipantsAt"],
      populate: { sharedWithParticipantsBy: { fields: ["documentId"] } },
      limit: 1000,
    } as never) as Promise<Json[]>
  ));
  assert.equal(assessments.length, legacy.length, "NO_ASSESSMENT_SEEDED");
  for (const assessment of assessments) {
    assert.equal(assessment.sharedWithParticipantsAt ?? null, null, `LEGACY_GATE_SET_${String(assessment.documentId)}`);
    assert.equal(assessment.sharedWithParticipantsBy ?? null, null, `LEGACY_GATE_BY_SET_${String(assessment.documentId)}`);
  }

  // Jane's read of the legacy released fixture answers 200 with the participant detail (17-07 retired the Requestor
  // detail for it), no key outside its schema.
  const released = `/api/v1/risk_assessments/${encodeURIComponent(fixtures.releaseFacts.complete)}`;
  const jane = await request(released, harness.identities.owner);
  assert.equal(jane.status, 200, "REQUESTOR_RELEASED_READ_CHANGED");
  const janeDetail = jane.body.data as Json;
  assert.equal(janeDetail.actor, "participant", "REQUESTOR_RELEASED_READ_NOT_THE_PARTICIPANT_DETAIL");
  assert.equal(janeDetail.documentId, fixtures.releaseFacts.complete);
  const requestorKeys = specificationProperties("ParticipantAssessmentDetail");
  assert.deepEqual(Object.keys(janeDetail).filter((key) => !requestorKeys.includes(key)), [], "REQUESTOR_RELEASED_READ_GAINED_A_KEY");
  // Before release, nobody but the analyst reads (v1): Jane's unreleased assessment stays a missing record.
  assert.equal((await request(`/api/v1/risk_assessments/${encodeURIComponent(fixtures.releaseFacts.unreleased)}`, harness.identities.owner)).status, 404, "REQUESTOR_READ_AN_UNRELEASED_ASSESSMENT");

  // The analyst's read keeps v1's keys too, and neither read carries the private gate pair.
  const analyst = await request(released, harness.identities.analyst);
  assert.equal(analyst.status, 200, "ANALYST_READ_CHANGED");
  const analystKeys = specificationProperties("AnalystAssessmentDetail");
  assert.deepEqual(Object.keys(analyst.body.data as Json).filter((key) => !analystKeys.includes(key)), [], "ANALYST_READ_GAINED_A_KEY");
  for (const [who, text] of [["REQUESTOR", jane.text], ["ANALYST", analyst.text]] as const) {
    assert.equal(text.includes("sharedWithParticipants"), false, `${who}_READ_DISCLOSED_THE_GATE`);
  }
});

test("the gate pair is private: a gated assessment's analyst read and list never carry it (D-11)", async () => {
  const harness = await harnessPromise;
  const requestId = await harness.createAssessmentRequestFixture({
    requestNumber: "RESPONSE-SCHEMA-GATED",
    title: "Response schema gated request",
    requestStatus: "under-review",
    requestor: "owner",
  });
  const assessmentId = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
    assessmentNumber: "ASM-2026-RSGATE",
    assessmentStatus: "in-review",
    summary: "Response schema gated assessment",
    assessmentRequest: requestId,
    sharedWithParticipantsAt: "2026-11-06T01:00:00.000Z",
    sharedWithParticipantsBy: harness.users.analyst,
  });
  // Stored: the Document Service reads both facts back when asked for them.
  const stored = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents("api::csrm-assessment.csrm-assessment").findOne({
      documentId: assessmentId,
      fields: ["sharedWithParticipantsAt"],
      populate: { sharedWithParticipantsBy: { fields: ["documentId"] } },
    } as never) as Promise<Json | null>
  ));
  assert.equal(new Date(String(stored?.sharedWithParticipantsAt)).toISOString(), "2026-11-06T01:00:00.000Z", "GATE_NOT_STORED");
  assert.equal(relationId(stored?.sharedWithParticipantsBy), harness.users.analyst, "GATE_BY_NOT_LINKED");

  const detail = await request(`/api/v1/risk_assessments/${encodeURIComponent(assessmentId)}`, harness.identities.analyst);
  assert.equal(detail.status, 200, "ANALYST_GATED_READ_REFUSED");
  const list = await request("/api/v1/risk_assessments?pageSize=100", harness.identities.analyst);
  assert.equal(list.status, 200, "ANALYST_LIST_REFUSED");
  for (const [who, text] of [["DETAIL", detail.text], ["LIST", list.text]] as const) {
    for (const key of GATE_KEYS) assert.equal(text.includes(key), false, `ANALYST_${who}_DISCLOSED_${key}`);
  }
});

test("a round, a response and an item created in one transaction are stored and linked (D-01)", async () => {
  const harness = await harnessPromise;
  // The test's own assessment and Risk, so no legacy fixture gains a round from it.
  const requestId = await harness.createAssessmentRequestFixture({
    requestNumber: "RESPONSE-SCHEMA-STORED",
    title: "Response schema stored request",
    requestStatus: "under-review",
    requestor: "owner",
  });
  const assessment = await harness.createFixtureDocument("api::csrm-assessment.csrm-assessment", {
    assessmentNumber: "ASM-2026-RSSTORE",
    assessmentStatus: "in-review",
    summary: "Response schema stored assessment",
    assessmentRequest: requestId,
  });
  const risk = await harness.createRiskRegisterFixture(assessment, { riskNumber: "RSK-2026-RSSTORE", riskStatement: "Response schema stored risk" });

  const created = await harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(async () => {
    const round = await (backend.documents(ROUND_UID as never).create({ data: {
      assessment,
      kind: "response",
      number: 1,
      openedAt: "2026-11-06T02:00:00.000Z",
      openedBy: harness.users.analyst,
      message: "Please tell us which controls you have or plan.",
    } } as never) as Promise<Json>);
    const response = await (backend.documents(RESPONSE_UID as never).create({ data: {
      round: round.documentId,
      assessment,
      responder: harness.users.owner,
      partsAtOpening: { schemaVersion: 1, parts: ["requestor"], ownedRiskIds: [risk] },
      status: "requested",
      draft: { schemaVersion: 1, nothingToAdd: false, risks: [] },
    } } as never) as Promise<Json>);
    const item = await (backend.documents(ITEM_UID as never).create({ data: {
      response: response.documentId,
      round: round.documentId,
      assessment,
      risk,
      position: 0,
      kind: "comment",
      proposal: { schemaVersion: 1, text: "We already review this access every quarter." },
    } } as never) as Promise<Json>);
    return { round: String(round.documentId), response: String(response.documentId), item: String(item.documentId) };
  }));

  const stored = await harness.withBackendFixture(async (backend: Core.Strapi) => ({
    round: await (backend.documents(ROUND_UID as never).findOne({
      documentId: created.round,
      populate: { assessment: { fields: ["documentId"] }, openedBy: { fields: ["documentId"] }, closedBy: { fields: ["documentId"] } },
    } as never) as Promise<Json | null>),
    response: await (backend.documents(RESPONSE_UID as never).findOne({
      documentId: created.response,
      populate: { round: { fields: ["documentId"] }, assessment: { fields: ["documentId"] }, responder: { fields: ["documentId"] } },
    } as never) as Promise<Json | null>),
    item: await (backend.documents(ITEM_UID as never).findOne({
      documentId: created.item,
      populate: {
        response: { fields: ["documentId"] }, round: { fields: ["documentId"] }, assessment: { fields: ["documentId"] },
        risk: { fields: ["documentId"] }, decidedBy: { fields: ["documentId"] }, controlImplementation: { fields: ["documentId"] },
      },
    } as never) as Promise<Json | null>),
  }));

  assert.ok(stored.round, "ROUND_NOT_STORED");
  assert.equal(stored.round.kind, "response");
  assert.equal(stored.round.number, 1);
  assert.equal(new Date(String(stored.round.openedAt)).toISOString(), "2026-11-06T02:00:00.000Z");
  assert.equal(stored.round.closedAt ?? null, null, "ROUND_STORED_CLOSED");
  assert.equal(stored.round.outcome ?? null, null, "ROUND_STORED_WITH_AN_OUTCOME");
  assert.equal(relationId(stored.round.assessment), assessment, "ROUND_ASSESSMENT_NOT_LINKED");
  assert.equal(relationId(stored.round.openedBy), harness.users.analyst, "ROUND_OPENER_NOT_LINKED");
  assert.equal(stored.round.closedBy ?? null, null, "ROUND_CLOSER_LINKED");

  assert.ok(stored.response, "RESPONSE_NOT_STORED");
  assert.equal(stored.response.status, "requested");
  assert.equal(stored.response.nothingToAdd, false, "RESPONSE_NOTHING_TO_ADD_DEFAULT_CHANGED");
  assert.deepEqual(stored.response.partsAtOpening, { schemaVersion: 1, parts: ["requestor"], ownedRiskIds: [risk] });
  assert.deepEqual(stored.response.draft, { schemaVersion: 1, nothingToAdd: false, risks: [] }, "RESPONSE_DRAFT_NOT_STORED");
  assert.equal(relationId(stored.response.round), created.round, "RESPONSE_ROUND_NOT_LINKED");
  assert.equal(relationId(stored.response.assessment), assessment, "RESPONSE_ASSESSMENT_NOT_LINKED");
  assert.equal(relationId(stored.response.responder), harness.users.owner, "RESPONSE_RESPONDER_NOT_LINKED");

  assert.ok(stored.item, "ITEM_NOT_STORED");
  assert.equal(stored.item.kind, "comment");
  assert.equal(stored.item.position, 0);
  assert.deepEqual(stored.item.proposal, { schemaVersion: 1, text: "We already review this access every quarter." });
  assert.equal(stored.item.decision ?? null, null, "ITEM_STORED_DECIDED");
  assert.equal(relationId(stored.item.response), created.response, "ITEM_RESPONSE_NOT_LINKED");
  assert.equal(relationId(stored.item.round), created.round, "ITEM_ROUND_NOT_LINKED");
  assert.equal(relationId(stored.item.assessment), assessment, "ITEM_ASSESSMENT_NOT_LINKED");
  assert.equal(relationId(stored.item.risk), risk, "ITEM_RISK_NOT_LINKED");
  assert.equal(stored.item.decidedBy ?? null, null, "ITEM_DECIDER_LINKED");
  assert.equal(stored.item.controlImplementation ?? null, null, "ITEM_CONTROL_IMPLEMENTATION_LINKED");

  // Linked in the record's link tables, one row each for the round, the response and the item this test wrote (counted
  // by their own ids, so rows another test writes never reach the count).
  const ownerTables: Record<string, readonly [table: string, documentId: string]> = {
    csrm_assessment_round_id: ["csrm_assessment_rounds", created.round],
    csrm_round_response_id: ["csrm_round_responses", created.response],
    csrm_response_item_id: ["csrm_response_items", created.item],
  };
  for (const table of ["csrm_assessment_rounds_assessment_lnk", "csrm_assessment_rounds_opened_by_lnk", "csrm_round_responses_round_lnk",
    "csrm_round_responses_assessment_lnk", "csrm_round_responses_responder_lnk", "csrm_response_items_response_lnk",
    "csrm_response_items_round_lnk", "csrm_response_items_assessment_lnk", "csrm_response_items_risk_lnk"]) {
    const ownerColumn = LINK_TABLES.find(([name]) => name === table)?.[1];
    assert.ok(ownerColumn, `LINK_TABLE_UNKNOWN_${table}`);
    const [ownerTable, ownerDocumentId] = ownerTables[ownerColumn];
    assert.equal(await countLinksOf(table, ownerColumn, ownerTable, ownerDocumentId), 1, `LINK_ROW_COUNT_${table}`);
  }
  // Writing a round sets no gate: only the release for response writes it (17-09).
  const gated = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents("api::csrm-assessment.csrm-assessment").findOne({ documentId: assessment, fields: ["sharedWithParticipantsAt"] } as never) as Promise<Json | null>
  ));
  assert.equal(gated?.sharedWithParticipantsAt ?? null, null, "ROUND_WRITE_SET_THE_GATE");
});

test("rollback: a transaction that throws after creating a round, a response and an item leaves none (D-01)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const assessment = fixtures.releaseFacts.approvedAndApprover;
  const before = await Promise.all(NEW_TABLES.map((table) => countRows(table)));

  await assert.rejects(harness.withBackendFixture((backend: Core.Strapi) => backend.db.transaction(async () => {
    const round = await (backend.documents(ROUND_UID as never).create({ data: {
      assessment, kind: "response", number: 1, openedAt: "2026-11-06T03:00:00.000Z", openedBy: harness.users.analyst,
    } } as never) as Promise<Json>);
    const response = await (backend.documents(RESPONSE_UID as never).create({ data: {
      round: round.documentId, assessment, responder: harness.users.owner, status: "requested",
    } } as never) as Promise<Json>);
    await backend.documents(ITEM_UID as never).create({ data: {
      response: response.documentId, round: round.documentId, assessment, position: 0, kind: "comment",
      proposal: { schemaVersion: 1, text: "Thrown away with its round." },
    } } as never);
    throw new Error("the round opening failed after its writes");
  })), /the round opening failed after its writes/);

  assert.deepEqual(await Promise.all(NEW_TABLES.map((table) => countRows(table))), before, "RESPONSE_ROWS_SURVIVED_ROLLBACK");
  const rounds = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(ROUND_UID as never).findMany({ filters: { assessment: { documentId: { $eq: assessment } } } } as never) as Promise<Json[]>
  ));
  assert.equal(rounds.length, 0, "ROUND_SURVIVED_ROLLBACK");
});

test("no core route serves a round, a response or an item: neither the served inventory nor the mounted router (D-01)", async () => {
  const prefixes = ["/api/csrm-assessment-round", "/api/csrm-round-response", "/api/csrm-response-item"];
  const inventoryPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "served-operations.json");
  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8")) as { served: Array<{ path: string; apiName: string }> };
  assert.ok(inventory.served.length > 0, "SERVED_INVENTORY_EMPTY");
  for (const row of inventory.served) {
    assert.equal(prefixes.some((prefix) => row.path.startsWith(prefix)), false, `CORE_RESPONSE_ROUTE_SERVED_${row.path}`);
    assert.equal(["csrm-assessment-round", "csrm-round-response", "csrm-response-item"].includes(row.apiName), false, `RESPONSE_API_ROUTER_SERVED_${row.path}`);
  }
  const harness = await harnessPromise;
  const mounted = harness.listMountedContentApiRoutes();
  for (const route of [...mounted.applicationRoutes, ...mounted.rootRoutes]) {
    assert.equal(prefixes.some((prefix) => route.path.startsWith(prefix)), false, `CORE_RESPONSE_ROUTE_MOUNTED_${route.path}`);
  }
  for (const layer of [...mounted.koaLayers, ...mounted.rootKoaLayers]) {
    assert.equal(prefixes.some((prefix) => layer.path.startsWith(prefix)), false, `CORE_RESPONSE_LAYER_MOUNTED_${layer.path}`);
  }
});
