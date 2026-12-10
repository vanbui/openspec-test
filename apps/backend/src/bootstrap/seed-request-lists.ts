import type { Core } from "@strapi/strapi";

import { listLabelKey } from "../csrm/configuration/request-lists";
import { MANAGEMENT_METRICS_FIXTURE } from "./seed-management-metrics";
import { csrmUatFixturesEnabled } from "./seed-plan";
import { SEED_REQUEST_LIST_PAIRS, type SeedRequestListPair } from "./seed-request-details";

/*
 * Phase 22 (22-10; D-19, D-12; ruling 8): the development request lists. Behind csrmUatFixturesEnabled() as every CSRM
 * fixture is, so a test boot or a production stack without UAT data writes nothing. Each pair a development fixture or
 * a browser journey saves on a request is listed, because the request field rule (22-10 Task 1) takes a new division or
 * business unit only from the lists. The pairs come from code, never from a database read.
 *
 * Create-only: a missing division or unit, matched by label key (trimmed, inner whitespace collapsed, case ignored), is
 * added at the end of its level's entries in first-seen order; an existing entry, active or retired, is never updated,
 * renamed, retired or reinstated, so the seed never brings back an entry the Admin retired. It writes no change log
 * row (D-12: only the list operations write them).
 */

/**
 * The pairs the browser suite types into the request form, which the form still takes as free text:
 * - `Digital Services` › `Customer Platforms`: e2e/helpers/requests.ts, requestor-request-workflow.spec.ts and
 *   questionnaire-generation-workflow.spec.ts;
 * - `Corporate` › `People and Finance`: e2e/helpers/response-journey.ts, e2e/helpers/risk-table-fixtures.ts,
 *   ai-context-provenance.spec.ts and risk-curation.spec.ts;
 * - `PD20 Division` › `PD20 Unit`: post-release-tracking.spec.ts's F-W20 block (P20_SC6).
 * request-attachments.spec.ts's `Corporate Services` › `People and Culture` is already a development pair.
 */
export const BROWSER_REQUEST_LIST_PAIRS: readonly SeedRequestListPair[] = Object.freeze([
  { division: "Digital Services", businessUnit: "Customer Platforms" },
  { division: "Corporate", businessUnit: "People and Finance" },
  { division: "PD20 Division", businessUnit: "PD20 Unit" },
]);

const DIVISION_UID = "api::csrm-division.csrm-division";
const BUSINESS_UNIT_UID = "api::csrm-business-unit.csrm-business-unit";

type Row = Record<string, unknown>;
type Query = { findMany: (query: Row) => Promise<Row[]> };
type Documents = { create: (query: { data: Row }) => Promise<Row> };

/** Every pair the development data names, in first-seen order: the request details, the metrics fixture, the browser suite. */
export function requestListSeedPairs(): SeedRequestListPair[] {
  return [
    ...SEED_REQUEST_LIST_PAIRS,
    { division: MANAGEMENT_METRICS_FIXTURE.division, businessUnit: MANAGEMENT_METRICS_FIXTURE.businessUnit },
    ...BROWSER_REQUEST_LIST_PAIRS,
  ];
}

export async function seedRequestLists(strapi: Core.Strapi): Promise<void> {
  if (!csrmUatFixturesEnabled()) return;
  const query = (uid: string) => strapi.db.query(uid as never) as unknown as Query;
  const documents = (uid: string) => strapi.documents(uid as never) as unknown as Documents;

  const divisionRows = await query(DIVISION_UID).findMany({ orderBy: { id: "asc" } });
  const unitRows = await query(BUSINESS_UNIT_UID).findMany({ populate: { division: { select: ["documentId"] } }, orderBy: { id: "asc" } });
  const divisions = new Map<string, string>();
  for (const row of divisionRows) {
    if (typeof row.label === "string") divisions.set(listLabelKey(row.label), String(row.documentId));
  }
  const units = new Map<string, Set<string>>();
  for (const row of unitRows) {
    const owner = typeof row.division === "object" && row.division !== null ? (row.division as Row).documentId : null;
    if (typeof owner !== "string" || typeof row.label !== "string") continue;
    units.set(owner, (units.get(owner) ?? new Set<string>()).add(listLabelKey(row.label)));
  }
  // A new entry joins the end of its level's active entries (positions order active siblings only).
  let nextDivisionPosition = divisionRows.filter((row) => row.isActive !== false).length;
  const nextUnitPosition = new Map<string, number>();
  for (const row of unitRows) {
    const owner = typeof row.division === "object" && row.division !== null ? (row.division as Row).documentId : null;
    if (typeof owner === "string" && row.isActive !== false) nextUnitPosition.set(owner, (nextUnitPosition.get(owner) ?? 0) + 1);
  }

  for (const pair of requestListSeedPairs()) {
    const divisionKey = listLabelKey(pair.division);
    let divisionId = divisions.get(divisionKey);
    if (divisionId === undefined) {
      const created = await documents(DIVISION_UID).create({ data: { label: pair.division, position: nextDivisionPosition, isActive: true } });
      nextDivisionPosition += 1;
      divisionId = String(created.documentId);
      divisions.set(divisionKey, divisionId);
    }
    const known = units.get(divisionId) ?? new Set<string>();
    const unitKey = listLabelKey(pair.businessUnit);
    if (known.has(unitKey)) continue;
    const position = nextUnitPosition.get(divisionId) ?? 0;
    await documents(BUSINESS_UNIT_UID).create({ data: { label: pair.businessUnit, position, isActive: true, retiredWithDivision: false, division: divisionId } });
    nextUnitPosition.set(divisionId, position + 1);
    units.set(divisionId, known.add(unitKey));
  }
}
