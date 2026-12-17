import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import * as workflowModule from "../src/api/csrm-assessment/services/assessment-workflow";
import { CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS } from "../src/api/csrm-saved-view/operations";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 18 (D-01; docs/contract-gaps/phase-18-risk-scales-and-rating-override.md and phase-18-saved-views.md,
 * "Approved Compatibility Extension" and "Migration"): the approved risk-table storage, mounted. A fresh boot creates
 * csrm_risks' two override-reason columns, csrm_saved_views and its owner link table, with no migration file; a risk
 * written before any reason reads both as null, and the analyst detail still answers for it; a reason holds 500
 * characters and refuses 501; a saved view written with an owner reads back with its owner link and its JSON
 * definition, inside the record's bounds; and no core route serves a saved view.
 */

const harnessPromise = startAuthorizationHttpHarness({ freshDatabase: true });
after(async () => (await harnessPromise).close());

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const RISK_UID = "api::csrm-risk.csrm-risk";
const SAVED_VIEW_UID = "api::csrm-saved-view.csrm-saved-view" as const;

type Json = Record<string, unknown>;

/** The record's two reason columns on csrm_risks. */
const REASON_COLUMNS = ["inherent_rating_override_reason", "residual_rating_override_reason"] as const;

/** csrm_saved_views' scalar columns (the record's attribute table, as a fresh boot names them). */
const SAVED_VIEW_COLUMNS = ["id", "document_id", "view_key", "name", "visibility", "definition", "created_at", "updated_at"] as const;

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

/** The test's own request, unreleased assessment and one risk written with no reason, so no seeded fixture changes. */
async function riskFixture(label: string): Promise<{ assessment: string; risk: string }> {
  const harness = await harnessPromise;
  sequence += 1;
  const requestId = await harness.createAssessmentRequestFixture({
    requestNumber: `RISK-TABLE-SCHEMA-${label}-${sequence}`,
    title: `Risk table schema ${label} request`,
    requestStatus: "under-review",
    requestor: "owner",
  });
  const assessment = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: `ASM-2026-RT${label}${sequence}`,
    assessmentStatus: "in-review",
    summary: `Risk table schema ${label} assessment`,
    assessmentRequest: requestId,
  });
  const risk = await harness.createRiskRegisterFixture(assessment, {
    riskNumber: `RSK-2026-RT${label}${sequence}`,
    riskStatement: `Risk table schema ${label} risk`,
    inherentLikelihood: "Likely",
    highestInherentConsequence: "Major",
    inherentRating: "High",
  });
  return { assessment, risk };
}

async function readRiskReasons(documentId: string): Promise<Json | null> {
  const harness = await harnessPromise;
  return harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(RISK_UID).findOne({
      documentId,
      fields: ["riskNumber", "inherentRating", "inherentRatingOverrideReason", "residualRatingOverrideReason"],
    } as never) as Promise<Json | null>
  ));
}

async function readSavedView(documentId: string): Promise<Json | null> {
  const harness = await harnessPromise;
  return harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(SAVED_VIEW_UID as never).findOne({ documentId, populate: { owner: { fields: ["documentId"] } } } as never) as Promise<Json | null>
  ));
}

async function deleteSavedView(documentId: string): Promise<void> {
  const harness = await harnessPromise;
  await harness.withBackendFixture(async (backend: Core.Strapi) => {
    await (backend.documents(SAVED_VIEW_UID as never) as unknown as { delete: (input: Json) => Promise<unknown> }).delete({ documentId });
  });
}

function savedViewData(owner: string, overrides: Json = {}): Json {
  return {
    owner,
    viewKey: "assessment-risks",
    name: "High residual risks",
    visibility: "personal",
    definition: {
      schemaVersion: 1,
      viewKey: "assessment-risks",
      columns: [{ key: "riskNumber", width: 120 }, { key: "residualRating", width: 140 }],
      sort: [{ key: "residualRating", direction: "desc" }],
      filters: [{ key: "residualRating", operator: "in", values: ["High", "Extreme"] }],
    },
    ...overrides,
  };
}

test("a fresh boot creates csrm_risks' two reason columns, csrm_saved_views and its owner link table, holding no view and no migration (D-01)", async () => {
  const harness = await harnessPromise;
  // listTableColumns reads `PRAGMA table_info(<table>)`: the records' names, confirmed on a fresh boot.
  const riskColumns = await harness.listTableColumns("csrm_risks");
  for (const column of REASON_COLUMNS) assert.ok(riskColumns.includes(column), `RISK_REASON_COLUMN_MISSING_${column}`);
  // The four scale fields and the two ratings keep their columns; nothing else on csrm_risks is renamed.
  for (const column of ["inherent_likelihood", "highest_inherent_consequence", "inherent_rating", "residual_likelihood", "highest_residual_consequence", "residual_rating"]) {
    assert.ok(riskColumns.includes(column), `RISK_SCALE_COLUMN_MISSING_${column}`);
  }
  const viewColumns = await harness.listTableColumns("csrm_saved_views");
  for (const column of SAVED_VIEW_COLUMNS) assert.ok(viewColumns.includes(column), `SAVED_VIEW_COLUMN_MISSING_${column}`);
  const linkColumns = await harness.listTableColumns("csrm_saved_views_owner_lnk");
  assert.ok(linkColumns.includes("csrm_saved_view_id"), "SAVED_VIEW_LINK_OWNER_COLUMN_MISSING");
  assert.ok(linkColumns.includes("idambox_user_id"), "SAVED_VIEW_LINK_TARGET_COLUMN_MISSING");
  // The relation is unidirectional (record 2): idambox_users gains no column for a saved view.
  const userColumns = await harness.listTableColumns("idambox_users");
  assert.ok(userColumns.length > 0, "TABLE_MISSING_idambox_users");
  assert.equal(userColumns.some((column) => /saved_view/.test(column)), false, "UNEXPECTED_SAVED_VIEW_COLUMN_ON_idambox_users");
  // Additive and empty (both records' "Migration"): no backfill, no seed and no migration file.
  assert.equal(await countRows("csrm_saved_views"), 0, "SAVED_VIEW_TABLE_SEEDED");
  const migrations = path.resolve(__dirname, "..", "..", "..", "database", "migrations");
  let files: string[] = [];
  try { files = readdirSync(migrations).filter((name) => name !== ".gitkeep"); } catch { files = []; }
  assert.deepEqual(files, [], "MIGRATION_FILE_PRESENT");
});

test("legacy: a risk written before any reason reads both reasons as null, every seeded risk too, and the analyst detail still answers (D-01)", async () => {
  const harness = await harnessPromise;
  const workflow = await harness.seedAssessmentWorkflowFixtures();
  const fixture = await riskFixture("LEGACY");
  const stored = await readRiskReasons(fixture.risk);
  assert.ok(stored, "LEGACY_RISK_MISSING");
  assert.equal(stored.inherentRating, "High", "LEGACY_RISK_RATING_CHANGED");
  assert.equal(stored.inherentRatingOverrideReason ?? null, null, "LEGACY_INHERENT_REASON_NOT_NULL");
  assert.equal(stored.residualRatingOverrideReason ?? null, null, "LEGACY_RESIDUAL_REASON_NOT_NULL");
  // Every risk the seeded workflow fixtures wrote reads null reasons too: the columns are added, never backfilled.
  const legacy = [...new Set([...Object.values(workflow.releaseFacts), workflow.aggregate.assessment, workflow.concurrency.assessment])];
  const seededRisks = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(RISK_UID).findMany({
      filters: { assessment: { documentId: { $in: legacy } } },
      fields: ["documentId", "inherentRatingOverrideReason", "residualRatingOverrideReason"],
      limit: 1000,
    } as never) as Promise<Json[]>
  ));
  assert.ok(seededRisks.length > 0, "NO_SEEDED_RISK");
  for (const risk of seededRisks) {
    assert.equal(risk.inherentRatingOverrideReason ?? null, null, `SEEDED_INHERENT_REASON_SET_${String(risk.documentId)}`);
    assert.equal(risk.residualRatingOverrideReason ?? null, null, `SEEDED_RESIDUAL_REASON_SET_${String(risk.documentId)}`);
  }
  // The analyst detail answers for the legacy risk's assessment as before. It publishes the reasons only from 18-06
  // (record 3, "The table's mode"), so it carries neither key yet.
  const response = await harness.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(fixture.assessment)}`, identity: harness.identities.analyst });
  const text = await response.text();
  assert.equal(response.status, 200, `ANALYST_DETAIL_FAILED_${response.status}`);
  const detail = (JSON.parse(text) as Json).data as Json;
  const risks = Array.isArray(detail.risks) ? detail.risks as Json[] : [];
  assert.equal(risks.some((risk) => risk.documentId === fixture.risk), true, "ANALYST_DETAIL_LOST_THE_LEGACY_RISK");
});

test("a rating override reason holds 500 characters and refuses 501, on each stage (D-01, record 1)", async () => {
  const harness = await harnessPromise;
  const fixture = await riskFixture("BOUND");
  const inherent = "i".repeat(500);
  const residual = "r".repeat(500);
  await harness.updateFixtureDocument(RISK_UID, fixture.risk, { inherentRatingOverrideReason: inherent, residualRatingOverrideReason: residual });
  const stored = await readRiskReasons(fixture.risk);
  assert.ok(stored, "BOUND_RISK_MISSING");
  assert.equal(stored.inherentRatingOverrideReason, inherent, "INHERENT_REASON_500_NOT_STORED_WHOLE");
  assert.equal(stored.residualRatingOverrideReason, residual, "RESIDUAL_REASON_500_NOT_STORED_WHOLE");
  for (const field of ["inherentRatingOverrideReason", "residualRatingOverrideReason"]) {
    await assert.rejects(harness.updateFixtureDocument(RISK_UID, fixture.risk, { [field]: "x".repeat(501) }), `${field}_501_ACCEPTED`);
  }
  assert.deepEqual(await readRiskReasons(fixture.risk), stored, "REFUSED_UPDATE_CHANGED_THE_RISK");
});

test("a saved view written with an owner reads back with its owner link and its JSON definition, inside the record's bounds (D-01, record 2)", async () => {
  const harness = await harnessPromise;
  const before = await countRows("csrm_saved_views");
  const view = await harness.createFixtureDocument(SAVED_VIEW_UID, savedViewData(harness.users.analyst));
  const stored = await readSavedView(view);
  assert.ok(stored, "SAVED_VIEW_MISSING");
  assert.equal(stored.viewKey, "assessment-risks", "SAVED_VIEW_KEY_NOT_STORED");
  assert.equal(stored.name, "High residual risks", "SAVED_VIEW_NAME_NOT_STORED");
  assert.equal(stored.visibility, "personal", "SAVED_VIEW_VISIBILITY_NOT_STORED");
  assert.deepEqual(stored.definition, savedViewData(harness.users.analyst).definition, "SAVED_VIEW_DEFINITION_NOT_STORED");
  assert.equal(relationId(stored.owner), harness.users.analyst, "SAVED_VIEW_OWNER_NOT_LINKED");
  assert.equal(await countLinksOf("csrm_saved_views_owner_lnk", "csrm_saved_view_id", "csrm_saved_views", view), 1, "SAVED_VIEW_OWNER_LINK_ROW");
  assert.equal(await countRows("csrm_saved_views"), before + 1, "SAVED_VIEW_ROW_COUNT");

  // The record's attribute bounds hold at the storage: each required attribute, and each string's maxLength.
  const refused: Array<readonly [label: string, overrides: Json]> = [
    ["VIEW_KEY_MISSING", { viewKey: undefined }],
    ["NAME_MISSING", { name: undefined }],
    ["VISIBILITY_MISSING", { visibility: undefined }],
    ["DEFINITION_MISSING", { definition: undefined }],
    ["VIEW_KEY_65", { viewKey: "k".repeat(65) }],
    ["NAME_81", { name: "n".repeat(81) }],
    ["VISIBILITY_17", { visibility: "v".repeat(17) }],
  ];
  for (const [label, overrides] of refused) {
    const data = savedViewData(harness.users.analyst, overrides);
    for (const key of Object.keys(overrides)) if (data[key] === undefined) delete data[key];
    await assert.rejects(harness.createFixtureDocument(SAVED_VIEW_UID, data), `SAVED_VIEW_${label}_ACCEPTED`);
  }
  assert.equal(await countRows("csrm_saved_views"), before + 1, "REFUSED_SAVED_VIEW_WROTE_A_ROW");
  const longest = await harness.createFixtureDocument(SAVED_VIEW_UID, savedViewData(harness.users.analyst, { viewKey: "k".repeat(64), name: "n".repeat(80), visibility: "v".repeat(16) }));
  assert.ok(await readSavedView(longest), "SAVED_VIEW_AT_ITS_BOUNDS_MISSING");

  await deleteSavedView(longest);
  await deleteSavedView(view);
  assert.equal(await countRows("csrm_saved_views"), before, "SAVED_VIEW_NOT_DELETED");
  assert.equal(await countRows("csrm_saved_views_owner_lnk"), 0, "SAVED_VIEW_OWNER_LINK_LEFT_BEHIND");
});

/* 18-10 (D-09): the four saved-view operations, the only routes that reach the type, in their own standalone router. */
const SAVED_VIEW_ROUTES = ["DELETE /api/v1/saved_views/:viewId", "GET /api/v1/saved_views", "PATCH /api/v1/saved_views/:viewId", "POST /api/v1/saved_views"];
/*
 * Phase 22 (22-13; D-20; ruling 6): the API also serves the Admin's shared-view governance, from its own router
 * (routes/shared-view-governance.ts) and only under /api/v1/shared_views; Phase 18's four operations stay the only ones in
 * csrm-saved-view.ts, and no core route serves a saved view.
 */
const GOVERNANCE_ROUTER_FILE = "csrm-saved-view/routes/shared-view-governance.ts";
const GOVERNANCE_ROUTES = Object.values(CSRM_SHARED_VIEW_GOVERNANCE_OPERATIONS)
  .map((operation) => operation.replace(":", " ").replace(/\{([A-Za-z]+)\}/g, ":$1")).sort();
const isGovernancePath = (routePath: string) => routePath === "/api/v1/shared_views" || routePath.startsWith("/api/v1/shared_views/");

test("no core route serves a saved view: no harness identity reaches one, and the served inventory and the mounted router hold only the four saved-view operations (D-01; 18-10 D-09)", async () => {
  const harness = await harnessPromise;
  const identities = Object.values(harness.identities);
  assert.ok(identities.length > 1, "PROBE_HAS_NO_IDENTITIES");
  const before = await countRows("csrm_saved_views");
  for (const identity of identities) {
    for (const [method, probePath] of [["GET", "/api/csrm-saved-views"], ["POST", "/api/csrm-saved-views"], ["GET", "/api/csrm-saved-views/any-document-id"], ["PUT", "/api/csrm-saved-views/any-document-id"], ["DELETE", "/api/csrm-saved-views/any-document-id"]] as const) {
      const response = await harness.request({
        path: probePath,
        identity,
        init: { method, ...(method === "POST" || method === "PUT" ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: savedViewData(harness.users.analyst) }) } : {}) },
      });
      await response.arrayBuffer();
      assert.ok(response.status === 404 || response.status === 405, `CORE_SAVED_VIEW_ROUTE_ANSWERED_${method}_${probePath}_${identity}_${response.status}`);
    }
  }
  assert.equal(await countRows("csrm_saved_views"), before, "CORE_ROUTE_PROBE_WROTE_A_VIEW");
  const inventoryPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "served-operations.json");
  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8")) as { served: Array<{ method: string; path: string; apiName: string; routerFile: string }> };
  assert.ok(inventory.served.length > 0, "SERVED_INVENTORY_EMPTY");
  assert.equal(inventory.served.some((row) => row.path.startsWith("/api/csrm-saved-view")), false, "CORE_SAVED_VIEW_ROUTE_SERVED");
  const servedViews = inventory.served.filter((row) => row.apiName === "csrm-saved-view" && row.routerFile !== GOVERNANCE_ROUTER_FILE);
  assert.deepEqual(servedViews.map((row) => `${row.method} ${row.path}`).sort(), SAVED_VIEW_ROUTES, "SAVED_VIEW_ROUTES_SERVED");
  assert.deepEqual([...new Set(servedViews.map((row) => row.routerFile))], ["csrm-saved-view/routes/csrm-saved-view.ts"], "SAVED_VIEW_ROUTER_FILE");
  const servedGovernance = inventory.served.filter((row) => row.apiName === "csrm-saved-view" && row.routerFile === GOVERNANCE_ROUTER_FILE);
  assert.deepEqual(servedGovernance.map((row) => `${row.method} ${row.path}`).sort(), GOVERNANCE_ROUTES, "GOVERNANCE_ROUTES_SERVED");
  const mounted = harness.listMountedContentApiRoutes();
  for (const route of [...mounted.applicationRoutes, ...mounted.rootRoutes]) {
    assert.equal(route.path.startsWith("/api/csrm-saved-view"), false, `CORE_SAVED_VIEW_ROUTE_MOUNTED_${route.path}`);
  }
  const mountedViews = mounted.applicationRoutes.filter((route) => route.apiName === "csrm-saved-view" && !isGovernancePath(route.path));
  assert.deepEqual(mountedViews.map((route) => `${route.method} ${route.path}`).sort(), SAVED_VIEW_ROUTES, "SAVED_VIEW_ROUTES_MOUNTED");
  const mountedGovernance = mounted.applicationRoutes.filter((route) => route.apiName === "csrm-saved-view" && isGovernancePath(route.path));
  assert.deepEqual(mountedGovernance.map((route) => `${route.method} ${route.path}`).sort(), GOVERNANCE_ROUTES, "GOVERNANCE_ROUTES_MOUNTED");
  for (const layer of [...mounted.koaLayers, ...mounted.rootKoaLayers]) {
    assert.equal(layer.path.startsWith("/api/csrm-saved-view"), false, `CORE_SAVED_VIEW_LAYER_MOUNTED_${layer.path}`);
  }
});

/*
 * Phase 18 (D-05; F-W3; record 3, "The table's mode"; 17.1 D-23, D-48): the analyst detail's riskTableMode is the one
 * guard's own answer for the reading analyst. assessmentEditability decides over the guard's step set and returns its
 * first refusal in 17.1 D-23's order, with the open round's number for the two round reasons; the guard and its
 * round-close and recall variants throw from it, so the table's mode always equals what Strapi allows. The detail read
 * attaches both round facts and the risks' actor facts first, so it never fails closed for want of a round fact.
 */
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";

type Editability = { editable: true } | { editable: false; reason: string; roundNumber: number | null };
type GuardInput = { assessment: unknown; actor: { documentId: string } };
type GuardModule = {
  assessmentEditability?: (input: GuardInput, steps?: { responseRound: boolean; acceptanceRound: boolean }) => Editability;
  assertAssessmentEditable: (input: GuardInput) => void;
  assertAssessmentEditableForRoundClose: (input: GuardInput) => void;
  assertAssessmentEditableForAcceptanceRecall: (input: GuardInput) => void;
  AssessmentWorkflowError: new (...args: never[]) => Error & { status: number; reason?: string };
};
/* The guard's module, read by name so the mode's absence fails here rather than in the compile. */
const guard = workflowModule as unknown as GuardModule;

const STEP_SETS = [
  ["assertAssessmentEditable", { responseRound: true, acceptanceRound: true }],
  ["assertAssessmentEditableForRoundClose", { responseRound: false, acceptanceRound: true }],
  ["assertAssessmentEditableForAcceptanceRecall", { responseRound: true, acceptanceRound: false }],
] as const;

/** What a guard variant does with the input: passes, or refuses with its status and reason. */
function guardOutcome(variant: (typeof STEP_SETS)[number][0], input: GuardInput): { status: number; reason: string | null } | "passes" {
  try {
    guard[variant](input);
    return "passes";
  } catch (error) {
    assert.ok(error instanceof guard.AssessmentWorkflowError, `GUARD_THREW_A_PLAIN_ERROR_${variant}_${String(error)}`);
    return { status: error.status, reason: error.reason ?? null };
  }
}

function editabilityOf(input: GuardInput, steps?: { responseRound: boolean; acceptanceRound: boolean }): Editability {
  assert.equal(typeof guard.assessmentEditability, "function", "ASSESSMENT_EDITABILITY_MISSING");
  return guard.assessmentEditability!(input, steps);
}

test("assessmentEditability answers the guard's first refusal in D-23's order with the round's number, and each guard variant throws exactly it (D-05; F-W3)", () => {
  const bob = { documentId: "user-bob" };
  const response = { documentId: "round-response", number: 2 };
  const acceptance = { documentId: "round-acceptance", number: 3 };
  const risk = (facts: Json) => ({ documentId: "risk-1", withdrawnAt: null, riskOwner: null, executiveApprover: null, ...facts });
  const assessment = (facts: Json): Json => ({ assessmentStatus: "in-review", approvedBy: null, approvalDate: null, openResponseRound: null, openAcceptanceRound: null, risks: [], ...facts });
  const states: Array<readonly [label: string, record: Json]> = [
    ["EDITABLE", assessment({})],
    ["RELEASED", assessment({ assessmentStatus: "approved", approvedBy: { documentId: "user-sam" }, approvalDate: "2026-11-01T00:00:00.000Z", openResponseRound: response })],
    ["RESPONSE_ROUND", assessment({ openResponseRound: response, risks: [risk({ riskOwner: { documentId: bob.documentId } })] })],
    ["ACCEPTANCE_ROUND", assessment({ openAcceptanceRound: acceptance, risks: [risk({ executiveApprover: { documentId: bob.documentId } })] })],
    ["BOTH_ROUNDS", assessment({ openResponseRound: response, openAcceptanceRound: acceptance })],
    ["OWNER_AND_APPROVER", assessment({ risks: [risk({ riskOwner: { documentId: bob.documentId }, executiveApprover: { documentId: bob.documentId } })] })],
    ["APPROVER", assessment({ risks: [risk({ executiveApprover: { documentId: bob.documentId } })] })],
    ["WITHDRAWN_OWNER", assessment({ risks: [risk({ riskOwner: { documentId: bob.documentId }, withdrawnAt: "2026-11-02T00:00:00.000Z" })] })],
    ["OTHER_OWNER", assessment({ risks: [risk({ riskOwner: { documentId: "user-ann" } })] })],
  ];
  const expected: Record<string, Record<(typeof STEP_SETS)[number][0], Editability>> = {
    EDITABLE: { assertAssessmentEditable: { editable: true }, assertAssessmentEditableForRoundClose: { editable: true }, assertAssessmentEditableForAcceptanceRecall: { editable: true } },
    RELEASED: Object.fromEntries(STEP_SETS.map(([variant]) => [variant, { editable: false, reason: "ASSESSMENT_NOT_MUTABLE", roundNumber: null }])) as never,
    RESPONSE_ROUND: {
      assertAssessmentEditable: { editable: false, reason: "RESPONSE_ROUND_OPEN", roundNumber: 2 },
      assertAssessmentEditableForRoundClose: { editable: false, reason: "ACTOR_IS_RISK_OWNER", roundNumber: null },
      assertAssessmentEditableForAcceptanceRecall: { editable: false, reason: "RESPONSE_ROUND_OPEN", roundNumber: 2 },
    },
    ACCEPTANCE_ROUND: {
      assertAssessmentEditable: { editable: false, reason: "ACCEPTANCE_ROUND_OPEN", roundNumber: 3 },
      assertAssessmentEditableForRoundClose: { editable: false, reason: "ACCEPTANCE_ROUND_OPEN", roundNumber: 3 },
      assertAssessmentEditableForAcceptanceRecall: { editable: false, reason: "ACTOR_IS_EXECUTIVE_APPROVER", roundNumber: null },
    },
    BOTH_ROUNDS: {
      assertAssessmentEditable: { editable: false, reason: "RESPONSE_ROUND_OPEN", roundNumber: 2 },
      assertAssessmentEditableForRoundClose: { editable: false, reason: "ACCEPTANCE_ROUND_OPEN", roundNumber: 3 },
      assertAssessmentEditableForAcceptanceRecall: { editable: false, reason: "RESPONSE_ROUND_OPEN", roundNumber: 2 },
    },
    OWNER_AND_APPROVER: Object.fromEntries(STEP_SETS.map(([variant]) => [variant, { editable: false, reason: "ACTOR_IS_RISK_OWNER", roundNumber: null }])) as never,
    APPROVER: Object.fromEntries(STEP_SETS.map(([variant]) => [variant, { editable: false, reason: "ACTOR_IS_EXECUTIVE_APPROVER", roundNumber: null }])) as never,
    WITHDRAWN_OWNER: Object.fromEntries(STEP_SETS.map(([variant]) => [variant, { editable: true }])) as never,
    OTHER_OWNER: Object.fromEntries(STEP_SETS.map(([variant]) => [variant, { editable: true }])) as never,
  };
  for (const [label, record] of states) {
    // The default step set is the full guard's.
    assert.deepEqual(editabilityOf({ assessment: record, actor: bob }), expected[label].assertAssessmentEditable, `DEFAULT_STEPS_${label}`);
    for (const [variant, steps] of STEP_SETS) {
      const mode = editabilityOf({ assessment: record, actor: bob }, steps);
      assert.deepEqual(mode, expected[label][variant], `MODE_${label}_${variant}`);
      const outcome = guardOutcome(variant, { assessment: record, actor: bob });
      assert.deepEqual(outcome, mode.editable ? "passes" : { status: 409, reason: mode.reason }, `GUARD_DIVERGES_FROM_MODE_${label}_${variant}`);
    }
  }
  // Malformed input is never an answer: a blank actor is the 400, and a record loaded without a round fact fails closed
  // with a plain error, as the guard does (W13, B3).
  assert.throws(() => editabilityOf({ assessment: assessment({}), actor: { documentId: " " } }), (error: unknown) => error instanceof guard.AssessmentWorkflowError && error.status === 400, "BLANK_ACTOR_NOT_400");
  for (const missing of ["openResponseRound", "openAcceptanceRound"]) {
    const record = assessment({});
    delete record[missing];
    assert.throws(() => editabilityOf({ assessment: record, actor: bob }), (error: unknown) => error instanceof Error && !(error instanceof guard.AssessmentWorkflowError), `MISSING_${missing}_NOT_A_PLAIN_ERROR`);
  }
  // The recall still requires the acceptance round's fact; the round close does not read the response round's.
  const noResponseFact = assessment({});
  delete noResponseFact.openResponseRound;
  assert.deepEqual(editabilityOf({ assessment: noResponseFact, actor: bob }, { responseRound: false, acceptanceRound: true }), { editable: true }, "ROUND_CLOSE_READ_THE_RESPONSE_FACT");
});

/** The test's own unreleased assessment with one risk, read by the analyst detail as `identity`. */
async function readMode(assessment: string, identity: string): Promise<Json> {
  const harness = await harnessPromise;
  const response = await harness.request({ path: `/api/v1/risk_assessments/${encodeURIComponent(assessment)}`, identity });
  const text = await response.text();
  assert.equal(response.status, 200, `ANALYST_DETAIL_FAILED_${response.status}_${text.slice(0, 200)}`);
  const detail = (JSON.parse(text) as Json).data as Json;
  assert.ok(detail.riskTableMode !== undefined, "RISK_TABLE_MODE_MISSING");
  return detail.riskTableMode as Json;
}

/** The guard's own outcome on the assessment as a write loads it: its risks with their actor facts and both round facts. */
async function guardOnStored(assessment: string, actor: string): Promise<{ status: number; reason: string | null } | "passes"> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend: Core.Strapi) => {
    const record = await (backend.documents(ASSESSMENT_UID).findOne({
      documentId: assessment,
      populate: { approvedBy: { fields: ["documentId"] }, risks: { fields: ["documentId", "withdrawnAt"], populate: { riskOwner: { fields: ["documentId"] }, executiveApprover: { fields: ["documentId"] } } } },
    } as never) as Promise<Json | null>);
    assert.ok(record, `GUARD_ASSESSMENT_MISSING_${assessment}`);
    const rounds = await (backend.documents(ROUND_UID).findMany({
      filters: { assessment: { documentId: { $eq: assessment } }, closedAt: { $null: true } },
      fields: ["documentId", "kind", "number"],
      sort: ["number:desc"],
    } as never) as Promise<Json[]>);
    const open = (kind: string) => {
      const round = rounds.find((candidate) => candidate.kind === kind);
      return round ? { documentId: String(round.documentId), number: Number(round.number) } : null;
    };
    return guardOutcome("assertAssessmentEditable", { assessment: { ...record, openResponseRound: open("response"), openAcceptanceRound: open("acceptance") }, actor: { documentId: actor } });
  });
}

test("Bob's analyst detail reads riskTableMode as the guard decides it: editable, released, a round open with its number, risk owner or executive approver (D-05; 17.1 D-48)", async () => {
  const harness = await harnessPromise;
  const bob = harness.identities.analyst;
  const bobId = harness.users.analyst;
  const expectMode = async (assessment: string, mode: Json, label: string) => {
    assert.deepEqual(await readMode(assessment, bob), mode, `MODE_${label}`);
    // The served mode is the guard's own answer: the write's guard passes or refuses with the same reason.
    assert.deepEqual(await guardOnStored(assessment, bobId), mode.editable === true ? "passes" : { status: 409, reason: mode.reason }, `GUARD_DIVERGES_${label}`);
  };

  // Unreleased, no round open, Bob owns and approves nothing: editable, and the read needs no round fact from anyone.
  const editable = await riskFixture("MODE");
  await expectMode(editable.assessment, { editable: true, reason: null, roundNumber: null }, "EDITABLE");

  // Released: ASSESSMENT_NOT_MUTABLE.
  const workflow = await harness.seedAssessmentWorkflowFixtures();
  await expectMode(workflow.releaseFacts.complete, { editable: false, reason: "ASSESSMENT_NOT_MUTABLE", roundNumber: null }, "RELEASED");

  // Response round 1 open: RESPONSE_ROUND_OPEN with its number.
  const responding = await riskFixture("RESPONSE");
  await harness.createFixtureDocument(ROUND_UID, { assessment: responding.assessment, kind: "response", number: 1, openedAt: "2026-11-19T01:00:00.000Z", openedBy: bobId });
  await expectMode(responding.assessment, { editable: false, reason: "RESPONSE_ROUND_OPEN", roundNumber: 1 }, "RESPONSE_ROUND");

  // An acceptance round open (as "Submit final assessment" opens it): ACCEPTANCE_ROUND_OPEN with its number.
  const accepting = await riskFixture("ACCEPT");
  await harness.createFixtureDocument(ROUND_UID, { assessment: accepting.assessment, kind: "acceptance", number: 1, openedAt: "2026-11-19T02:00:00.000Z", openedBy: bobId });
  await expectMode(accepting.assessment, { editable: false, reason: "ACCEPTANCE_ROUND_OPEN", roundNumber: 1 }, "ACCEPTANCE_ROUND");

  // Bob named a risk owner on the assessment: ACTOR_IS_RISK_OWNER for Bob, and still editable for another analyst.
  const owned = await riskFixture("OWNER");
  await harness.setRiskOwnerFixture(owned.risk, bobId);
  await expectMode(owned.assessment, { editable: false, reason: "ACTOR_IS_RISK_OWNER", roundNumber: null }, "RISK_OWNER");
  assert.deepEqual(await readMode(owned.assessment, harness.identities.secondAnalyst), { editable: true, reason: null, roundNumber: null }, "MODE_NOT_THE_READERS_OWN");

  // Bob named an executive approver: ACTOR_IS_EXECUTIVE_APPROVER.
  const approved = await riskFixture("APPROVER");
  await harness.updateFixtureDocument(RISK_UID, approved.risk, { executiveApprover: bobId });
  await expectMode(approved.assessment, { editable: false, reason: "ACTOR_IS_EXECUTIVE_APPROVER", roundNumber: null }, "EXECUTIVE_APPROVER");

  // A withdrawn risk names no owner: Bob as the owner of a withdrawn risk only may edit.
  const withdrawn = await riskFixture("WITHDRAWN");
  await harness.setRiskOwnerFixture(withdrawn.risk, bobId);
  await harness.setRiskWithdrawalFactsFixture(withdrawn.risk, { withdrawnAt: "2026-11-19T03:00:00.000Z", withdrawnBy: harness.users.secondAnalyst, withdrawalReason: "Duplicate of another risk" });
  await expectMode(withdrawn.assessment, { editable: true, reason: null, roundNumber: null }, "WITHDRAWN_OWNER");
});

test("the specification publishes riskTableMode on the analyst detail as the closed RiskTableMode, required (D-05)", () => {
  const specificationPath = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "references", "specification.json");
  const specification = JSON.parse(readFileSync(specificationPath, "utf8")) as { components: { schemas: Record<string, any> } };
  const detail = specification.components.schemas.AnalystAssessmentDetail;
  assert.deepEqual(detail?.properties?.riskTableMode, { $ref: "#/components/schemas/RiskTableMode" }, "ANALYST_DETAIL_RISK_TABLE_MODE");
  assert.ok((detail?.required as string[] | undefined)?.includes("riskTableMode"), "ANALYST_DETAIL_RISK_TABLE_MODE_NOT_REQUIRED");
  const mode = specification.components.schemas.RiskTableMode;
  assert.equal(mode?.additionalProperties, false, "RISK_TABLE_MODE_OPEN");
  assert.deepEqual(mode?.required, ["editable", "reason", "roundNumber"]);
  assert.deepEqual(Object.keys(mode?.properties ?? {}), ["editable", "reason", "roundNumber"]);
  assert.equal(mode.properties.editable.type, "boolean");
  assert.deepEqual(mode.properties.reason.type, ["string", "null"]);
  assert.deepEqual(mode.properties.reason.enum, ["ASSESSMENT_NOT_MUTABLE", "RESPONSE_ROUND_OPEN", "ACCEPTANCE_ROUND_OPEN", "ACTOR_IS_RISK_OWNER", "ACTOR_IS_EXECUTIVE_APPROVER", null], "RISK_TABLE_MODE_REASONS");
  assert.deepEqual([mode.properties.roundNumber.type, mode.properties.roundNumber.minimum], [["integer", "null"], 1], "RISK_TABLE_MODE_ROUND_NUMBER");
});
