import assert from "node:assert/strict";
import test, { after } from "node:test";

import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (D-01, D-12; docs/contract-gaps/phase-22-configuration-and-change-log.md and
 * docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md, "Approved Compatibility Extension"; rulings 3 and 9):
 * the approved configuration, change log and list storage, mounted. A fresh boot creates csrm_configuration_settings,
 * csrm_configuration_changes, csrm_divisions and csrm_business_units with their link tables, adds is_active to
 * csrm_risk_types, the owner link to csrm_information_assets and criteria to the round table; it holds no setting row,
 * every Risk Type is active, no asset has an owner and a round reads null criteria. The four new types are hidden from
 * the Content Manager (A-W3, as lms-public-rate-limit-bucket): no admin role can be granted a write of them, and no
 * route serves them.
 */

const harnessPromise = startAuthorizationHttpHarness({ freshDatabase: true });
after(async () => (await harnessPromise).close());

const SETTING_UID = "api::csrm-configuration-setting.csrm-configuration-setting";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const DIVISION_UID = "api::csrm-division.csrm-division";
const BUSINESS_UNIT_UID = "api::csrm-business-unit.csrm-business-unit";
const RISK_TYPE_UID = "api::csrm-risk-type.csrm-risk-type";
const ASSET_UID = "api::csrm-information-asset.csrm-information-asset";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";

const HIDDEN_UIDS = [SETTING_UID, CHANGE_UID, DIVISION_UID, BUSINESS_UNIT_UID] as const;

type Json = Record<string, unknown>;
type JoinTable = { name: string; joinColumn: { name: string }; inverseJoinColumn: { name: string } };
type Metadata = { get: (uid: string) => { tableName: string; attributes: Record<string, { joinTable?: JoinTable }> } };
type ActionProvider = { get: (actionId: string) => { subjects?: string[] } | undefined };

/** The records' scalar columns, as a fresh boot names them (record 2 "Approved Compatibility Extension", record 3). */
const NEW_TABLE_COLUMNS: Record<string, readonly string[]> = {
  csrm_configuration_settings: ["id", "document_id", "key", "value", "version", "changed_at"],
  csrm_configuration_changes: [
    "id", "document_id", "actor_label", "area", "subject_type", "subject_ref", "subject_label", "action", "changes",
    "reason", "origin", "origin_detail", "batch_id", "created_at",
  ],
  csrm_divisions: ["id", "document_id", "label", "position", "is_active"],
  csrm_business_units: ["id", "document_id", "label", "position", "is_active", "retired_with_division"],
};

/** The one column each existing table gains (record 3's isActive and record 2's round criteria). */
const ADDED_COLUMNS: Record<string, string> = {
  csrm_risk_types: "is_active",
  csrm_assessment_rounds: "criteria",
};

/** The four link tables the records expect, by owning type and attribute, with Strapi's owner and target columns. */
const LINKS: ReadonlyArray<readonly [uid: string, attribute: string, table: string, owner: string, target: string]> = [
  [SETTING_UID, "changedBy", "csrm_configuration_settings_changed_by_lnk", "csrm_configuration_setting_id", "idambox_user_id"],
  [CHANGE_UID, "actor", "csrm_configuration_changes_actor_lnk", "csrm_configuration_change_id", "idambox_user_id"],
  [BUSINESS_UNIT_UID, "division", "csrm_business_units_division_lnk", "csrm_business_unit_id", "csrm_division_id"],
  [ASSET_UID, "owner", "csrm_information_assets_owner_lnk", "csrm_information_asset_id", "idambox_user_id"],
];

type RowQuery = {
  whereNull: (column: string) => RowQuery;
  whereNotNull: (column: string) => RowQuery;
  count: (spec: Json) => Promise<Array<{ total: unknown }>>;
};

async function countRows(table: string, narrow: (query: RowQuery) => RowQuery = (query) => query): Promise<number> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend) => {
    const [row] = await narrow(backend.db.connection(table) as unknown as RowQuery).count({ total: "*" });
    return Number(row?.total ?? Number.NaN);
  });
}

test("a fresh boot creates the configuration, change log and list tables, their four link tables and the three added columns (D-01; records 2 and 3)", async () => {
  const harness = await harnessPromise;
  // listTableColumns reads `PRAGMA table_info(<table>)`.
  for (const [table, columns] of Object.entries(NEW_TABLE_COLUMNS)) {
    const present = await harness.listTableColumns(table);
    assert.ok(present.length > 0, `TABLE_MISSING_${table}`);
    for (const column of columns) assert.ok(present.includes(column), `COLUMN_MISSING_${table}_${column}`);
  }
  for (const [table, column] of Object.entries(ADDED_COLUMNS)) {
    assert.ok((await harness.listTableColumns(table)).includes(column), `ADDED_COLUMN_MISSING_${table}_${column}`);
  }
  // The records' expected link-table names, confirmed from the booted metadata, then by PRAGMA.
  const links = await harness.withBackendFixture(async (backend) => {
    const metadata = (backend.db as unknown as { metadata: Metadata }).metadata;
    return LINKS.map(([uid, attribute]) => {
      const joinTable = metadata.get(uid).attributes[attribute]?.joinTable;
      assert.ok(joinTable, `LINK_MISSING_${uid}_${attribute}`);
      return [joinTable.name, joinTable.joinColumn.name, joinTable.inverseJoinColumn.name] as const;
    });
  });
  assert.deepEqual(links, LINKS.map(([, , table, owner, target]) => [table, owner, target]), "LINK_TABLE_NAMES");
  for (const [, , table, owner, target] of LINKS) {
    const linkColumns = await harness.listTableColumns(table);
    assert.ok(linkColumns.includes(owner), `LINK_OWNER_COLUMN_MISSING_${table}`);
    assert.ok(linkColumns.includes(target), `LINK_TARGET_COLUMN_MISSING_${table}`);
  }
  // Unidirectional (no inversedBy): the user and the division gain no column for the new links.
  for (const [table, pattern] of [
    ["idambox_users", /configuration|business_unit|information_asset/],
    ["csrm_divisions", /business_unit/],
  ] as const) {
    const other = await harness.listTableColumns(table);
    assert.ok(other.length > 0, `TABLE_MISSING_${table}`);
    assert.deepEqual(other.filter((column) => pattern.test(column)), [], `UNEXPECTED_INVERSE_COLUMN_ON_${table}`);
  }
});

test("on a fresh boot there is no setting row, every Risk Type is active, no asset has an owner and a round's criteria are null (records 2 and 3, Migration)", async () => {
  const harness = await harnessPromise;
  // The workflow fixtures add Risk Types and assets of their own beside the seed's, all written after the schema sync.
  await harness.seedAssessmentWorkflowFixtures();
  assert.equal(await countRows("csrm_configuration_settings"), 0, "SETTING_ROW_PRESENT");

  const riskTypes = await harness.withBackendFixture((backend) => (
    backend.documents(RISK_TYPE_UID).findMany({ fields: ["name", "isActive"], limit: 10_000 } as never) as unknown as Promise<Json[]>
  ));
  assert.ok(riskTypes.length > 0, "NO_RISK_TYPE_SEEDED");
  for (const riskType of riskTypes) assert.equal(riskType.isActive, true, `RISK_TYPE_NOT_ACTIVE_${String(riskType.name)}`);
  assert.equal(
    await countRows("csrm_risk_types", (query) => query.whereNull("is_active")),
    0,
    "RISK_TYPE_ACTIVE_NULL",
  );

  const assets = await harness.withBackendFixture((backend) => (
    backend.documents(ASSET_UID).findMany({ fields: ["name"], populate: { owner: { fields: ["documentId"] } }, limit: 10_000 } as never) as unknown as Promise<Json[]>
  ));
  assert.ok(assets.length > 0, "NO_ASSET_SEEDED");
  for (const asset of assets) assert.equal(asset.owner ?? null, null, `ASSET_HAS_OWNER_${String(asset.name)}`);
  assert.equal(await countRows("csrm_information_assets_owner_lnk"), 0, "ASSET_OWNER_LINK_PRESENT");

  const requestId = await harness.createAssessmentRequestFixture({
    requestNumber: "CONFIGURATION-SCHEMA-ROUND",
    title: "Configuration schema round request",
    requestStatus: "under-review",
    requestor: "owner",
  });
  const assessment = await harness.createFixtureDocument(ASSESSMENT_UID, {
    assessmentNumber: "ASM-2026-CFGROUND",
    assessmentStatus: "in-review",
    summary: "Configuration schema round assessment",
    assessmentRequest: requestId,
  });
  const round = await harness.createFixtureDocument(ROUND_UID, {
    assessment,
    kind: "acceptance",
    number: 1,
    openedAt: "2026-12-06T01:00:00.000Z",
    openedBy: harness.users.analyst,
  });
  const stored = await harness.withBackendFixture((backend) => (
    backend.documents(ROUND_UID).findOne({ documentId: round } as never) as unknown as Promise<Json | null>
  ));
  assert.ok(stored, "ROUND_NOT_STORED");
  assert.ok("criteria" in stored, "ROUND_CRITERIA_ATTRIBUTE_MISSING");
  assert.equal(stored.criteria, null, "ROUND_CRITERIA_NOT_NULL");
  assert.equal(await countRows("csrm_assessment_rounds", (query) => query.whereNotNull("criteria")), 0, "ROUND_CRITERIA_SET");
});

test("the four new types are hidden from the Content Manager: no admin role can be granted a create, update, delete or publish of them (D-12; A-W3)", async () => {
  const harness = await harnessPromise;
  // The permission registry's accessor, as src/lms/admin/extensions.ts uses it.
  const subjects = await harness.withBackendFixture(async (backend) => {
    const provider = (backend.service("admin::permission") as unknown as { actionProvider: ActionProvider }).actionProvider;
    return Object.fromEntries(["create", "read", "update", "delete", "publish"].map((action) => {
      const registered = provider.get(`plugin::content-manager.explorer.${action}`);
      assert.ok(registered, `CONTENT_MANAGER_ACTION_MISSING_${action}`);
      return [action, registered.subjects ?? []];
    }));
  });
  for (const uid of HIDDEN_UIDS) {
    for (const action of ["create", "update", "delete", "publish"]) {
      assert.equal(subjects[action].includes(uid), false, `HIDDEN_TYPE_WRITABLE_${action}_${uid}`);
    }
    assert.equal(subjects.read.includes(uid), true, `HIDDEN_TYPE_NOT_READ_REGISTERED_${uid}`);
  }
  // A visible type keeps its writes: the Risk Type's active flag does not hide it.
  assert.equal(subjects.update.includes(RISK_TYPE_UID), true, "RISK_TYPE_NOT_UPDATABLE");
  assert.equal(subjects.update.includes(ASSET_UID), true, "ASSET_NOT_UPDATABLE");
});

test("no route serves the four new types (A-W3: content-types-only folders)", async () => {
  const harness = await harnessPromise;
  for (const plural of ["csrm-configuration-settings", "csrm-configuration-changes", "csrm-divisions", "csrm-business-units"]) {
    for (const [method, probePath] of [
      ["GET", `/api/${plural}`],
      ["POST", `/api/${plural}`],
      ["GET", `/api/${plural}/any-document-id`],
      ["PUT", `/api/${plural}/any-document-id`],
      ["DELETE", `/api/${plural}/any-document-id`],
    ] as const) {
      for (const identity of [harness.identities.owner, harness.identities.analyst, harness.identities.serviceAnalystAgent]) {
        const response = await harness.request({
          path: probePath,
          identity,
          init: { method, ...(method === "POST" || method === "PUT" ? { headers: { "content-type": "application/json" }, body: JSON.stringify({ data: { label: "Probe" } }) } : {}) },
        });
        await response.arrayBuffer();
        // No route is mounted: Koa's router answers 404, or 405 where another type's method set covers the path shape
        // (POST to a bare plural already answers 405 before these types exist), as stage-history.integration accepts.
        assert.ok(response.status === 404 || response.status === 405, `ROUTE_ANSWERED_${method}_${probePath}_${identity}_${response.status}`);
      }
    }
    const mounted = harness.listMountedContentApiRoutes();
    for (const route of [...mounted.applicationRoutes, ...mounted.rootRoutes]) {
      assert.equal(route.path.startsWith(`/api/${plural}`), false, `ROUTE_MOUNTED_${route.path}`);
    }
    for (const layer of [...mounted.koaLayers, ...mounted.rootKoaLayers]) {
      assert.equal(layer.path.startsWith(`/api/${plural}`), false, `LAYER_MOUNTED_${layer.path}`);
    }
  }
  const mounted = harness.listMountedContentApiRoutes();
  // 22-05 (D-10): the settings folder mounts exactly its three custom configuration routes, never a core route (the plural
  // probes above); the other three types mount none.
  const configurationRoutes = ["GET /api/v1/configuration_settings", "GET /api/v1/configuration_settings/:settingKey", "PUT /api/v1/configuration_settings/:settingKey"];
  // 22-10 (D-19): the division folder mounts exactly the request list routes and the request form's metadata
  // (routes/request-lists.ts), never a core route; the business unit's acts are served from the division folder too.
  const requestListRoutes = [
    "GET /api/v1/assessment_requests/form_metadata", "GET /api/v1/divisions", "POST /api/v1/divisions", "POST /api/v1/divisions/:divisionId/business_units",
    "PATCH /api/v1/divisions/:divisionId", "POST /api/v1/divisions/:divisionId/retire", "POST /api/v1/divisions/:divisionId/reinstate",
    "PATCH /api/v1/business_units/:businessUnitId", "POST /api/v1/business_units/:businessUnitId/retire", "POST /api/v1/business_units/:businessUnitId/reinstate",
  ].sort();
  // 22-12 (D-07, D-12): the change folder mounts exactly the access review reads (routes/access-review.ts), never a core
  // route.
  const accessReviewRoutes = ["GET /api/v1/role_holders", "GET /api/v1/role_holders/export", "GET /api/v1/configuration_changes", "GET /api/v1/configuration_changes/export"].sort();
  const expected: Record<string, string[]> = {
    "csrm-configuration-setting": configurationRoutes, "csrm-configuration-change": accessReviewRoutes, "csrm-division": requestListRoutes,
  };
  for (const name of ["csrm-configuration-setting", "csrm-configuration-change", "csrm-division", "csrm-business-unit"]) {
    const own = mounted.applicationRoutes.filter((route) => route.apiName === name).map((route) => `${route.method} ${route.path}`).sort();
    assert.deepEqual(own, expected[name] ?? [], `API_ROUTER_MOUNTED_${name}`);
  }
});
