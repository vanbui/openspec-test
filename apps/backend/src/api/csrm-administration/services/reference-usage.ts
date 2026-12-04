/*
 * "Used in" for the reference records (Phase 20 D-24; ADMIN-06; 20-UI-SPEC §11.1). Every figure is counted by the list it
 * opens: the risks through the Risk Register's own repository (its disclosure, active-risk and stage predicates, so each
 * figure equals the register's total for the same filters), and the requests through the review queue's own repository
 * (the queue=all population with its information system or asset filter). No count here is a parallel join.
 */
import { reviewQueueStatuses } from "../../csrm-assessment-request/services/collection-scope";
import { createReviewQueueRepository } from "../../csrm-assessment-request/services/review-queue-repository";
import { createStrapiRiskRegisterRepository } from "../../csrm-risk/services/risk-register";
import type { RiskRegisterFilters } from "../../csrm-risk/services/risk-register-query";
import { utcToday } from "../../../csrm/insights/utc-date";
import { AdministrationWorkflowError, assertAdministrationScope } from "./administration-workflow";

type RecordValue = Record<string, unknown>;
type Docs = { findMany: (query: RecordValue) => Promise<RecordValue[]> };

export type ReferenceUsageKind = "information-systems" | "information-assets" | "controls" | "risk-types";

const UIDS: Readonly<Record<ReferenceUsageKind, string>> = {
  "information-systems": "api::csrm-information-system.csrm-information-system",
  "information-assets": "api::csrm-information-asset.csrm-information-asset",
  controls: "api::csrm-control.csrm-control",
  "risk-types": "api::csrm-risk-type.csrm-risk-type",
};

/* The detail read's own 404 (administration-workflow.ts's unavailable), so a missing record answers alike. */
const NOT_FOUND: Readonly<Record<ReferenceUsageKind, string>> = {
  "information-systems": "CSRM Information System is not available.",
  "information-assets": "CSRM Information Asset is not available.",
  controls: "CSRM Control is not available.",
  "risk-types": "CSRM Risk Type is not available.",
};

/** The register filter that names the record, by kind. */
function registerFilterOf(kind: ReferenceUsageKind, documentId: string): RiskRegisterFilters {
  if (kind === "information-systems") return { system: documentId };
  if (kind === "information-assets") return { asset: documentId };
  if (kind === "controls") return { control: documentId };
  return { riskType: documentId };
}

const RATINGS = [["critical", "Critical"], ["high", "High"], ["moderate", "Moderate"], ["low", "Low"], ["notRated", "none"]] as const;
const CONTROL_STATUSES = [["existing", "Existing"], ["planned", "Planned"], ["implemented", "Implemented"], ["retired", "Retired"]] as const;

export type OpenRisksByResidualRating = Record<typeof RATINGS[number][0], number>;

async function assertRecord(strapi: unknown, kind: ReferenceUsageKind, documentId: string): Promise<void> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(documentId)) throw new AdministrationWorkflowError(404, NOT_FOUND[kind], "ADMINISTRATION_RECORD_NOT_FOUND");
  const rows = await (strapi as { documents: (uid: string) => Docs }).documents(UIDS[kind])
    .findMany({ filters: { documentId: { $eq: documentId } }, fields: ["documentId"], limit: 1 });
  if (rows.length === 0) throw new AdministrationWorkflowError(404, NOT_FOUND[kind], "ADMINISTRATION_RECORD_NOT_FOUND");
}

function counter(strapi: unknown) {
  const register = createStrapiRiskRegisterRepository(strapi);
  const today = utcToday(new Date());
  return (filters: RiskRegisterFilters) => register.count(filters, today);
}

/** The released open risks naming the record, by residual rating, as `stage=released&state=open&…&residualRating=…`. */
async function openRisksByResidualRating(count: (filters: RiskRegisterFilters) => Promise<number>, base: RiskRegisterFilters): Promise<OpenRisksByResidualRating> {
  const totals = await Promise.all(RATINGS.map(([, rating]) => count({ ...base, stage: "released", state: "open", residualRating: rating })));
  return Object.fromEntries(RATINGS.map(([key], index) => [key, totals[index]])) as OpenRisksByResidualRating;
}

/** The open risks under assessment naming the record, as `stage=under-assessment&state=open&…`, never added to a released figure. */
function underAssessment(count: (filters: RiskRegisterFilters) => Promise<number>, base: RiskRegisterFilters): Promise<number> {
  return count({ ...base, stage: "under-assessment", state: "open" });
}

/** The non-draft requests naming a system or asset, as the queue's `queue=all` with its filter. */
function requestsNaming(strapi: unknown, kind: "information-systems" | "information-assets", documentId: string): Promise<number> {
  const scope = kind === "information-systems" ? { informationSystem: documentId } : { informationAsset: documentId };
  return createReviewQueueRepository(strapi).count({ bucket: "all", statuses: [...reviewQueueStatuses("all")], ...scope }, []);
}

async function inventoryUsage(strapi: unknown, state: unknown, kind: "information-systems" | "information-assets", documentId: string) {
  assertAdministrationScope(state);
  await assertRecord(strapi, kind, documentId);
  const count = counter(strapi);
  const base = registerFilterOf(kind, documentId);
  const [requests, openRisks, under] = await Promise.all([requestsNaming(strapi, kind, documentId), openRisksByResidualRating(count, base), underAssessment(count, base)]);
  return { requests, openRisksByResidualRating: openRisks, underAssessment: under };
}

/** GET /v1/information_systems/{id}/usage. */
export function readInformationSystemUsage(strapi: unknown, state: unknown, documentId: string) {
  return inventoryUsage(strapi, state, "information-systems", documentId);
}

/** GET /v1/information_assets/{id}/usage. */
export function readInformationAssetUsage(strapi: unknown, state: unknown, documentId: string) {
  return inventoryUsage(strapi, state, "information-assets", documentId);
}

/**
 * GET /v1/controls/{id}/usage: the open risks holding the control, by the status of that control's own implementation
 * (the register's control and mitigation status filters on one implementation row, BA-01), and in all.
 */
export async function readControlUsage(strapi: unknown, state: unknown, documentId: string) {
  assertAdministrationScope(state);
  await assertRecord(strapi, "controls", documentId);
  const count = counter(strapi);
  const [statuses, holding] = await Promise.all([
    Promise.all(CONTROL_STATUSES.map(([, status]) => count({ control: documentId, mitigationStatus: status, state: "open" }))),
    count({ control: documentId, state: "open" }),
  ]);
  return {
    controlImplementationsByStatus: Object.fromEntries(CONTROL_STATUSES.map(([key], index) => [key, statuses[index]])) as Record<typeof CONTROL_STATUSES[number][0], number>,
    openRisksHoldingControl: holding,
  };
}

/** GET /v1/risk_types/{id}/usage. */
export async function readRiskTypeUsage(strapi: unknown, state: unknown, documentId: string) {
  assertAdministrationScope(state);
  await assertRecord(strapi, "risk-types", documentId);
  const count = counter(strapi);
  const base = registerFilterOf("risk-types", documentId);
  const [openRisks, under] = await Promise.all([openRisksByResidualRating(count, base), underAssessment(count, base)]);
  return { openRisksByResidualRating: openRisks, underAssessment: under };
}

export type ReferenceUsageCounts = { requests?: number; openRisks: number };

/**
 * The administration list's per-row counts (D-24; F-W8): the released open risks naming each record (`stage=released`,
 * `state=open`), the figure the row names `{n} Risks: {name}, released and open` and links to (20-review WA-02; X-10;
 * 20-UI-SPEC §11.1; the risks under assessment are the Used in panel's own row), and for systems and assets the
 * requests naming it. Only listAdministration calls it, after its scope check; the Requestor's selectors and the
 * agent's pickers never do. One page is at most 50 rows.
 */
export async function usageCountsFor(strapi: unknown, kind: ReferenceUsageKind, documentIds: readonly string[]): Promise<Map<string, ReferenceUsageCounts>> {
  const count = counter(strapi);
  const rows = await Promise.all(documentIds.map(async (documentId) => {
    const openRisks = await count({ ...registerFilterOf(kind, documentId), stage: "released", state: "open" });
    if (kind === "information-systems" || kind === "information-assets") {
      return [documentId, { requests: await requestsNaming(strapi, kind, documentId), openRisks }] as const;
    }
    return [documentId, { openRisks }] as const;
  }));
  return new Map(rows);
}
