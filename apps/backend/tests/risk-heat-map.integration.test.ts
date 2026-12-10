import assert from "node:assert/strict";
import test, { after } from "node:test";

import { readExportCsv, readExportWorkbook } from "./helpers/export-files";
import { createInsightAssessment, createInsightRequest, mountedModule } from "./helpers/insight-fixtures";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";
import { CONSEQUENCES, LIKELIHOODS, deriveRating, publishedRiskScale } from "../src/csrm/risk-scale";
import { utcToday } from "../src/csrm/insights/utc-date";

/*
 * Phase 21 (21-12; D-02, D-03 item 4, D-15, D-16, D-25, D-26; ruling 5; F-B11): GET /api/v1/risk_heat_map, the
 * likelihood-by-consequence counts of the register's own query. Every risk here sits under a request in a division of
 * its own, read as the register's scope filter (Phase 20 D-22), so no other test's risks decide a count.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, any>;
type Cell = { likelihood: string; consequence: string; band: string; count: number };
type Side = { cells: Cell[]; offScale: { likelihood: number; consequence: number; total: number } };

const HEAT_MAP_PATH = "/api/v1/risk_heat_map";
let sequence = 0;

async function read(harness: AuthorizationHttpHarness, path: string, identity: string | undefined = harness.identities.analyst): Promise<{ status: number; body: Json }> {
  const response = await harness.request({ path, identity });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) as Json : {} };
}

/** A request in `division`, a released assessment under it and one under assessment, for this test alone. */
async function scope(harness: AuthorizationHttpHarness, division: string): Promise<{ released: string; underAssessment: string }> {
  sequence += 1;
  const releasedRequest = await createInsightRequest(harness, { number: `P21-12-HM-R-${sequence}`, status: "approved", division });
  const released = await createInsightAssessment(harness, { requestDocumentId: releasedRequest, number: `ASM-P21-12-HM-R-${sequence}`, releasedAt: new Date("2026-10-01T09:00:00.000Z") });
  const draftRequest = await createInsightRequest(harness, { number: `P21-12-HM-D-${sequence}`, status: "risk-assessment-drafted", division });
  const underAssessment = await createInsightAssessment(harness, { requestDocumentId: draftRequest, number: `ASM-P21-12-HM-D-${sequence}` });
  return { released, underAssessment };
}

async function risk(harness: AuthorizationHttpHarness, assessment: string, data: Json): Promise<string> {
  sequence += 1;
  return harness.createRiskRegisterFixture(assessment, { riskNumber: `RSK-P21-12-HM-${String(sequence).padStart(4, "0")}`, riskStatement: "Heat map fixture", ...data });
}

const position = (inherent: readonly [string | null, string | null], residual: readonly [string | null, string | null]): Json => ({
  inherentLikelihood: inherent[0], highestInherentConsequence: inherent[1], residualLikelihood: residual[0], highestResidualConsequence: residual[1],
});

function countOf(side: Side, likelihood: string, consequence: string): number {
  const cell = side.cells.find((entry) => entry.likelihood === likelihood && entry.consequence === consequence);
  assert.ok(cell, `HEAT_MAP_CELL_MISSING_${likelihood}_${consequence}`);
  return cell.count;
}

/** Every side holds the 25 cells in scale order, each with deriveRating's band; each risk lands once, in a cell or off the scale. */
function assertSide(side: Side, total: number, label: string): void {
  assert.deepEqual(side.cells.map((cell) => [cell.likelihood, cell.consequence]),
    LIKELIHOODS.flatMap((likelihood) => CONSEQUENCES.map((consequence) => [likelihood, consequence])), `${label}_CELL_ORDER`);
  for (const cell of side.cells) {
    assert.equal(cell.band, deriveRating(cell.likelihood as never, cell.consequence as never), `${label}_BAND_${cell.likelihood}_${cell.consequence}`);
  }
  assert.equal(side.cells.reduce((sum, cell) => sum + cell.count, 0) + side.offScale.total, total, `${label}_EVERY_RISK_ONCE`);
}

async function listTotal(harness: AuthorizationHttpHarness, query: string): Promise<number> {
  const listed = await read(harness, `/api/v1/risks?${query}`);
  assert.equal(listed.status, 200, `HEAT_MAP_LIST_FAILED_${query}: ${JSON.stringify(listed.body)}`);
  return listed.body.meta.pagination.total as number;
}

test("an analyst reads the heat map of the released open register: 25 cells a side with their bands, missing and off-scale positions off the scale, withdrawn risks nowhere, the list's total and the served scale (D-15, D-16)", async () => {
  const harness = await harnessPromise;
  const division = "P21-12 heat map positions";
  const { released, underAssessment } = await scope(harness, division);
  await risk(harness, released, position(["Likely", "Major"], ["Possible", "Minor"]));
  await risk(harness, released, position(["Likely", "Major"], ["Unlikely", "Minor"]));
  await risk(harness, released, position(["Almost certain", "Severe"], ["Somewhat", "Minor"]));
  await risk(harness, released, position(["Rare", "Insignificant"], ["   ", "Moderate"]));
  await risk(harness, released, { ...position(["Likely", "Major"], ["Possible", "Minor"]), withdrawnAt: "2026-10-02T09:00:00.000Z", withdrawalReason: "Recorded twice" });
  await risk(harness, released, { ...position(["Likely", "Major"], ["Possible", "Minor"]), closureDate: "2026-10-03" });
  await risk(harness, underAssessment, position(["Likely", "Major"], ["Possible", "Minor"]));

  const query = `stage=released&state=open&division=${encodeURIComponent(division)}`;
  const served = await read(harness, `${HEAT_MAP_PATH}?${query}`);
  assert.equal(served.status, 200, `HEAT_MAP_READ_FAILED: ${JSON.stringify(served.body)}`);
  assert.deepEqual(Object.keys(served.body), ["data"], "HEAT_MAP_ENVELOPE");
  const map = served.body.data as Json;
  assert.deepEqual(Object.keys(map).sort(), ["available", "inherent", "residual", "scale", "total"], "HEAT_MAP_KEYS");
  assert.equal(map.available, true, "HEAT_MAP_NOT_AVAILABLE");
  assert.equal(map.total, 4, "HEAT_MAP_TOTAL");
  assert.equal(map.total, await listTotal(harness, query), "HEAT_MAP_TOTAL_NOT_THE_LIST_TOTAL");
  assert.deepEqual(map.scale, JSON.parse(JSON.stringify(publishedRiskScale())), "HEAT_MAP_SCALE");
  const inherent = map.inherent as Side;
  const residual = map.residual as Side;
  assertSide(inherent, 4, "HEAT_MAP_INHERENT");
  assertSide(residual, 4, "HEAT_MAP_RESIDUAL");
  assert.equal(countOf(inherent, "Likely", "Major"), 2, "HEAT_MAP_INHERENT_LIKELY_MAJOR");
  assert.equal(countOf(inherent, "Almost certain", "Severe"), 1, "HEAT_MAP_INHERENT_ALMOST_CERTAIN_SEVERE");
  assert.equal(countOf(inherent, "Rare", "Insignificant"), 1, "HEAT_MAP_INHERENT_RARE_INSIGNIFICANT");
  assert.deepEqual(inherent.offScale, { likelihood: 0, consequence: 0, total: 0 }, "HEAT_MAP_INHERENT_OFF_SCALE");
  assert.equal(countOf(residual, "Possible", "Minor"), 1, "HEAT_MAP_RESIDUAL_POSSIBLE_MINOR");
  assert.equal(countOf(residual, "Unlikely", "Minor"), 1, "HEAT_MAP_RESIDUAL_UNLIKELY_MINOR");
  // F-W2: the off-scale value and the blank one are both not on the scale.
  assert.deepEqual(residual.offScale, { likelihood: 2, consequence: 0, total: 2 }, "HEAT_MAP_RESIDUAL_OFF_SCALE");
  assert.equal(countOf(inherent, "Likely", "Major") + countOf(residual, "Possible", "Minor"), 3, "HEAT_MAP_WITHDRAWN_OR_CLOSED_COUNTED");

  // The unfiltered released open register: the heat map's total is the list's, whatever else the database holds.
  const whole = await read(harness, `${HEAT_MAP_PATH}?stage=released&state=open`);
  assert.equal(whole.status, 200, `HEAT_MAP_WHOLE_FAILED: ${JSON.stringify(whole.body)}`);
  assert.equal(whole.body.data.total, await listTotal(harness, "stage=released&state=open"), "HEAT_MAP_WHOLE_TOTAL_NOT_THE_LIST_TOTAL");

  // The aggregate below the scope check, as a report read calls it: the same body for the same filters, with no policy state.
  const today = utcToday(new Date());
  const counted = await harness.withBackendFixture(async (backend) => {
    const register = mountedModule<{
      riskHeatMapCounts: (input: { repository: unknown; filters: Json; today: string; cap?: number }) => Promise<Json>;
      createStrapiRiskRegisterRepository: (strapi: unknown) => unknown;
    }>("api/csrm-risk/services/risk-register.js");
    const repository = register.createStrapiRiskRegisterRepository(backend);
    return {
      direct: await register.riskHeatMapCounts({ repository, filters: { stage: "released", state: "open", division }, today }),
      capped: await register.riskHeatMapCounts({ repository, filters: { stage: "released", state: "open", division }, today, cap: 3 }),
    };
  });
  assert.deepEqual(JSON.parse(JSON.stringify(counted.direct)), map, "HEAT_MAP_COUNTS_NOT_THE_ROUTE_BODY");
  // D-16: over the cap the map is Not available: the total and the scale, and no side.
  assert.deepEqual(JSON.parse(JSON.stringify(counted.capped)), { available: false, total: 4, scale: map.scale }, "HEAT_MAP_OVER_THE_CAP");
});

test("every heat-map query refusal is the register's 400 naming LIST_FILTER_INVALID: withdrawn risks, a page, an unknown key or value (ruling 13)", async () => {
  const harness = await harnessPromise;
  for (const query of ["state=withdrawn", "page=2", "pageSize=25", "populate=*", "residualRating=not-rated", "stage=released&stage=under-assessment", "sort=unknown:asc"]) {
    const refused = await read(harness, `${HEAT_MAP_PATH}?${query}`);
    assert.equal(refused.status, 400, `HEAT_MAP_ACCEPTED_${query}`);
    assert.equal(refused.body.data, null, `HEAT_MAP_400_DATA_${query}`);
    assert.equal(refused.body.error?.details?.reason, "LIST_FILTER_INVALID", `HEAT_MAP_400_REASON_${query}: ${JSON.stringify(refused.body)}`);
    assert.doesNotMatch(JSON.stringify(refused.body), /SQL|stack|database|total|cells/i, `HEAT_MAP_400_DISCLOSES_${query}`);
  }
});

test("only the human Security Analyst holding the register read reads the heat map; every other identity is refused before any count (D-02, D-25)", async () => {
  const harness = await harnessPromise;
  for (const identity of [
    harness.identities.owner,
    harness.identities.otherRequestor,
    harness.identities.riskOwner,
    harness.identities.analystAgent,
    harness.identities.serviceAnalystAgent,
    harness.identities.inactiveAnalyst,
    undefined,
  ]) {
    // Sent as is: an absent identity is a request with no identity, never the analyst's.
    const refused = await harness.request({ path: `${HEAT_MAP_PATH}?stage=released`, identity });
    assert.equal(refused.status, 403, `HEAT_MAP_ADMITTED_${identity ?? "missing"}`);
    assert.doesNotMatch(await refused.text(), /cells|offScale|total|RSK-/i, `HEAT_MAP_DENIAL_DISCLOSES_${identity ?? "missing"}`);
  }
  const missingToken = await harness.request({ path: `${HEAT_MAP_PATH}?stage=released`, identity: harness.identities.analyst, omitApiToken: true });
  assert.equal(missingToken.status, 401, "HEAT_MAP_WITHOUT_A_TOKEN");
  // The register list is the heat map's underlying read: without it the analyst is refused too.
  await harness.withRoleOperationWithdrawn("Security Analyst", "GET:/api/v1/risks", async () => {
    const refused = await read(harness, `${HEAT_MAP_PATH}?stage=released`);
    assert.equal(refused.status, 403, "HEAT_MAP_WITHOUT_THE_REGISTER_READ");
  });
  const allowed = await read(harness, `${HEAT_MAP_PATH}?stage=released`);
  assert.equal(allowed.status, 200, `HEAT_MAP_ANALYST_REFUSED: ${JSON.stringify(allowed.body)}`);
});

/*
 * 21-12 Task 2 (D-03 items 5 and 7, D-26; rulings 12 to 14; F-W2): the register's four position filters and exception.
 * Every heat-map cell and off-scale figure opens a register list with the same total; not-on-scale reads a missing and an
 * off-scale value alike, by the fold's one rule; exception=yes is the JDL exemption, never appetite's reading.
 */
test("every heat-map cell and off-scale figure equals the register's total with its position filters, and exception lists the exempted risks (D-26; F-W2; ruling 14)", async () => {
  const harness = await harnessPromise;
  const division = "P21-12 heat map filters";
  const { released } = await scope(harness, division);
  const likely = await risk(harness, released, position(["Possible", "Major"], ["Likely", "Major"]));
  const spaced = await risk(harness, released, position(["Possible", "Major"], [" likely ", "Major"]));
  const shouted = await risk(harness, released, { ...position(["Unlikely", "minor"], ["LIKELY", "Major"]), isExempted: true });
  const somewhat = await risk(harness, released, position(["Possible", "Catastrophic"], ["Somewhat", "Major"]));
  const blank = await risk(harness, released, { ...position([null, "Major"], ["", "Major"]), isExempted: true });
  const missing = await risk(harness, released, position(["Rare", "Minor"], [null, "Minor"]));
  // Critical at its rating, which appetite's isException would read, and no exemption recorded.
  const critical = await risk(harness, released, { ...position(["Almost certain", "Severe"], ["Almost certain", "Severe"]), residualRating: "Critical", isExempted: false });

  const base = `stage=released&state=open&division=${encodeURIComponent(division)}`;
  const served = await read(harness, `${HEAT_MAP_PATH}?${base}`);
  assert.equal(served.status, 200, `HEAT_MAP_FILTERS_READ_FAILED: ${JSON.stringify(served.body)}`);
  const map = served.body.data as Json;
  assert.equal(map.total, 7, "HEAT_MAP_FILTERS_TOTAL");
  const ids = async (query: string): Promise<string[]> => {
    const listed = await read(harness, `/api/v1/risks?${base}&${query}&sort=riskNumber:asc&pageSize=50`);
    assert.equal(listed.status, 200, `HEAT_MAP_FILTER_LIST_FAILED_${query}: ${JSON.stringify(listed.body)}`);
    assert.equal(listed.body.meta.pagination.total, listed.body.data.length, `HEAT_MAP_FILTER_TOTAL_NOT_ITS_ROWS_${query}`);
    return (listed.body.data as Json[]).map((row) => String(row.documentId));
  };
  // D-26: each non-zero cell of each side, and each off-scale axis, opens a list of exactly its count.
  let checked = 0;
  for (const side of ["inherent", "residual"] as const) {
    for (const cell of (map[side] as Side).cells.filter((entry) => entry.count > 0)) {
      const query = `${side}Likelihood=${encodeURIComponent(cell.likelihood)}&${side}Consequence=${encodeURIComponent(cell.consequence)}`;
      assert.equal(await listTotal(harness, `${base}&${query}`), cell.count, `HEAT_MAP_CELL_NOT_ITS_LIST_${side}_${cell.likelihood}_${cell.consequence}`);
      checked += 1;
    }
    for (const axis of ["likelihood", "consequence"] as const) {
      const key = `${side}${axis === "likelihood" ? "Likelihood" : "Consequence"}`;
      assert.equal(await listTotal(harness, `${base}&${key}=not-on-scale`), (map[side] as Side).offScale[axis], `HEAT_MAP_OFF_SCALE_NOT_ITS_LIST_${key}`);
    }
  }
  assert.ok(checked >= 5, `HEAT_MAP_TOO_FEW_CELLS_CHECKED_${checked}`);
  // F-W2: one rule in the fold and the filter: trimmed and case-folded labels on the scale, missing and off-scale off it.
  assert.deepEqual((await ids("residualLikelihood=Likely")).sort(), [likely, spaced, shouted].sort(), "HEAT_MAP_LIKELY_NOT_TRIMMED_AND_FOLDED");
  assert.equal(countOf(map.residual as Side, "Likely", "Major"), 3, "HEAT_MAP_LIKELY_CELL");
  assert.deepEqual((await ids("residualLikelihood=not-on-scale")).sort(), [somewhat, blank, missing].sort(), "HEAT_MAP_NOT_ON_SCALE_RESIDUAL");
  assert.deepEqual((await ids("inherentLikelihood=not-on-scale")).sort(), [blank].sort(), "HEAT_MAP_NOT_ON_SCALE_INHERENT");
  assert.deepEqual((await ids("inherentConsequence=Minor")).sort(), [shouted, missing].sort(), "HEAT_MAP_INHERENT_CONSEQUENCE_FOLDED");
  assert.deepEqual((await ids("inherentConsequence=not-on-scale")).sort(), [somewhat].sort(), "HEAT_MAP_OFF_SCALE_CONSEQUENCE");
  // Ruling 14: the JDL exemption (isExempted), never a rating appetite reads as an exception.
  assert.deepEqual((await ids("exception=yes")).sort(), [shouted, blank].sort(), "HEAT_MAP_EXCEPTION_NOT_THE_EXEMPTION");
  assert.ok(!(await ids("exception=yes")).includes(critical), "HEAT_MAP_EXCEPTION_READ_APPETITE");
  // The filters compose with each other and with the heat map's own query.
  assert.deepEqual(await ids("residualLikelihood=Likely&exception=yes"), [shouted], "HEAT_MAP_FILTERS_DO_NOT_COMPOSE");
  const narrowed = await read(harness, `${HEAT_MAP_PATH}?${base}&residualLikelihood=Likely&exception=yes`);
  assert.equal(narrowed.status, 200, `HEAT_MAP_NARROWED_FAILED: ${JSON.stringify(narrowed.body)}`);
  assert.equal(narrowed.body.data.total, 1, "HEAT_MAP_NARROWED_TOTAL");
  assert.equal(countOf(narrowed.body.data.residual as Side, "Likely", "Major"), 1, "HEAT_MAP_NARROWED_CELL");

  // The recorded residual of the one rule: JavaScript's trim() strips every whitespace, SQL's TRIM spaces only. The stored
  // position values whose two readings differ, counted over the seeded database (expected none).
  const differing = await harness.withBackendFixture(async (backend) => {
    type Knex = ((table: string) => { select: (...columns: unknown[]) => Promise<Json[]> }) & { raw: (sql: string) => unknown };
    const knex = (backend as unknown as { db: { connection: Knex } }).db.connection;
    const columns = ["inherent_likelihood", "highest_inherent_consequence", "residual_likelihood", "highest_residual_consequence"];
    const rows = await knex("csrm_risks").select(...columns, ...columns.map((column) => knex.raw(`LOWER(TRIM(${column})) AS sql_${column}`)));
    let count = 0;
    for (const row of rows) {
      for (const column of columns) {
        if (row[column] === null || row[column] === undefined) continue;
        if (String(row[column]).trim().toLowerCase() !== String(row[`sql_${column}`])) count += 1;
      }
    }
    return count;
  });
  console.log(`STORED_POSITION_READINGS_DIFFER ${differing}`);
  assert.equal(differing, 0, "STORED_POSITION_READINGS_DIFFER");
});

test("the position, exception and old filters' bad values are the list's and the heat map's 400 naming LIST_FILTER_INVALID, and the export's reasonless 400 (ruling 13)", async () => {
  const harness = await harnessPromise;
  for (const query of [
    "residualLikelihood=Somewhat",
    "residualLikelihood=likely",
    "inherentConsequence=Likely",
    "exception=no",
    "exception=YES",
    "residualLikelihood=Likely&residualLikelihood=Unlikely",
    "residualLikelihood[$eq]=Likely",
    "heatMapCell=Likely",
    "residualRating=not-rated",
  ]) {
    for (const path of ["/api/v1/risks", HEAT_MAP_PATH]) {
      const refused = await read(harness, `${path}?${query}`);
      assert.equal(refused.status, 400, `FILTER_ACCEPTED_${path}_${query}`);
      assert.equal(refused.body.error?.details?.reason, "LIST_FILTER_INVALID", `FILTER_400_REASON_${path}_${query}: ${JSON.stringify(refused.body)}`);
    }
    const exported = await read(harness, `/api/v1/risks/export?format=csv&${query}`);
    assert.equal(exported.status, 400, `EXPORT_FILTER_ACCEPTED_${query}`);
    assert.equal(exported.body.error?.details?.reason, undefined, `EXPORT_FILTER_400_NAMES_A_REASON_${query}: ${JSON.stringify(exported.body)}`);
  }
});

test("the register export takes the position and exception filters: the list's rows, and the About sheet's chips (ruling 12)", async () => {
  const harness = await harnessPromise;
  const division = "P21-12 heat map export";
  const { released } = await scope(harness, division);
  const exempted = await risk(harness, released, { ...position(["Likely", "Major"], ["Likely", "Minor"]), isExempted: true });
  await risk(harness, released, position(["Likely", "Major"], ["Likely", "Minor"]));
  await risk(harness, released, { ...position(["Likely", "Major"], ["Rare", "Minor"]), isExempted: true });
  const query = `residualLikelihood=Likely&exception=yes&division=${encodeURIComponent(division)}&sort=riskNumber:asc`;
  const listed = await read(harness, `/api/v1/risks?${query}`);
  assert.equal(listed.status, 200, `EXPORT_FILTER_LIST_FAILED: ${JSON.stringify(listed.body)}`);
  assert.deepEqual((listed.body.data as Json[]).map((row) => row.documentId), [exempted], "EXPORT_FILTER_LIST");
  const numbers = (listed.body.data as Json[]).map((row) => row.riskNumber);
  const csv = await harness.request({ path: `/api/v1/risks/export?format=csv&${query}`, identity: harness.identities.analyst });
  assert.equal(csv.status, 200, `EXPORT_FILTER_CSV_FAILED: ${await csv.clone().text()}`);
  const table = readExportCsv(new Uint8Array(await csv.arrayBuffer()));
  assert.deepEqual(table.slice(1).map((row) => row[0]), numbers, "EXPORT_FILTER_CSV_NOT_THE_LIST");
  const xlsx = await harness.request({ path: `/api/v1/risks/export?format=xlsx&${query}`, identity: harness.identities.analyst });
  assert.equal(xlsx.status, 200, `EXPORT_FILTER_XLSX_FAILED: ${await xlsx.clone().text()}`);
  const [sheet, about] = await readExportWorkbook(new Uint8Array(await xlsx.arrayBuffer()));
  assert.deepEqual(sheet.rows.slice(1).map((row) => String(row[0])), numbers, "EXPORT_FILTER_XLSX_NOT_THE_LIST");
  const filters = String(new Map(about.rows.map((row) => [String(row[0]), String(row[1])])).get("Filters")).split("\n");
  assert.ok(filters.includes("Residual likelihood: Likely"), `EXPORT_FILTER_CHIP_POSITION: ${filters.join(" | ")}`);
  assert.ok(filters.includes("Exception: With an exception"), `EXPORT_FILTER_CHIP_EXCEPTION: ${filters.join(" | ")}`);
  const offScale = await harness.request({ path: `/api/v1/risks/export?format=xlsx&inherentConsequence=not-on-scale&division=${encodeURIComponent(division)}`, identity: harness.identities.analyst });
  assert.equal(offScale.status, 200, "EXPORT_FILTER_NOT_ON_SCALE_FAILED");
  const [, offScaleAbout] = await readExportWorkbook(new Uint8Array(await offScale.arrayBuffer()));
  assert.ok(String(new Map(offScaleAbout.rows.map((row) => [String(row[0]), String(row[1])])).get("Filters")).split("\n").includes("Inherent consequence: Not on the scale"), "EXPORT_FILTER_CHIP_NOT_ON_SCALE");
});

/*
 * Phase 21 code review LW-04 (D-26; F-W2): the fold trims spaces only, as the register's SQL TRIM does, so a stored
 * position with a tab (or another non-space whitespace) at its edge reads off the scale in both, and the cell and the
 * not-on-scale figure each still equal their lists.
 */
test("a tab-suffixed stored position reads off the scale in the heat map and in the register alike (LW-04)", async () => {
  const harness = await harnessPromise;
  const division = "P21 LW-04 tab position";
  const { released } = await scope(harness, division);
  const likely = await risk(harness, released, position(["Possible", "Major"], ["Likely", "Major"]));
  const spaced = await risk(harness, released, position(["Possible", "Major"], [" Likely ", "Major"]));
  const tabbed = await risk(harness, released, position(["Possible", "Major"], ["Likely\t", "Major"]));
  const base = `stage=released&state=open&division=${encodeURIComponent(division)}`;
  const served = await read(harness, `${HEAT_MAP_PATH}?${base}`);
  assert.equal(served.status, 200, `LW04_HEAT_MAP_READ_FAILED: ${JSON.stringify(served.body)}`);
  const residual = (served.body.data as Json).residual as Side;
  const listed = await read(harness, `/api/v1/risks?${base}&residualLikelihood=Likely&sort=riskNumber:asc&pageSize=50`);
  assert.deepEqual((listed.body.data as Json[]).map((row) => String(row.documentId)).sort(), [likely, spaced].sort(), "LW04_THE_LIKELY_LIST");
  assert.equal(countOf(residual, "Likely", "Major"), 2, "LW04_THE_LIKELY_CELL_COUNTS_THE_TAB");
  assert.equal(countOf(residual, "Likely", "Major"), await listTotal(harness, `${base}&residualLikelihood=Likely&residualConsequence=Major`), "LW04_THE_CELL_IS_NOT_ITS_LIST");
  const offScale = await read(harness, `/api/v1/risks?${base}&residualLikelihood=not-on-scale&pageSize=50`);
  assert.deepEqual((offScale.body.data as Json[]).map((row) => String(row.documentId)), [tabbed], "LW04_THE_TAB_IS_NOT_OFF_THE_SCALE_IN_THE_LIST");
  assert.equal(residual.offScale.likelihood, 1, "LW04_THE_TAB_IS_NOT_OFF_THE_SCALE_IN_THE_HEAT_MAP");
});
