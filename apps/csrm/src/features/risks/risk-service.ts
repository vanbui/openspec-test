import 'server-only';

import {
  createStrapiClient,
  normalizeTransportError,
  type StrapiClient,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import type { ExportFileFormat } from '../../lib/files/file-response';
import { checkExportResponse, EXPORT_FILE_CONTENT_TYPES, type ExportResult } from '../exports/export-file-check';
import {
  parseRiskOwnerSearch,
  parseRiskDetailPayload,
  parseRiskHeatMapPayload,
  parseRiskPickerPayload,
  parseRiskRegisterPayload,
  riskDetailPayloadSchema,
  riskHeatMapResponseSchema,
  riskRegisterPayloadSchema,
  serializeRiskRegisterQuery,
  type RiskPickerKind,
  type RiskPickerOption,
  type RiskDetail,
  type RiskHeatMap,
  type RiskRegisterPayload,
  type RiskRegisterQuery,
} from './risk-schema';
import type { ContractResponseParser } from '../assessments/assessment-service';
import { getRiskHistory } from '../risk-curation/risk-curation-service';
import { riskReviewStateResponseSchema, type ProgressNote, type RiskReviewState } from '../treatment/treatment-schema';

type ClientResponse = {
  data?: unknown;
  error?: unknown;
  response: { status: number };
};

/*
 * The guard reads the closed schemas parseRiskRegisterPayload and
 * parseRiskDetailPayload use, so every rejection keeps the path of the field
 * that caused it (G1).
 */
export const responseParserModule = {
  modulePath: 'features/risks/risk-service.ts',
  mode: 'parsers' as const,
  parsers: [
    { label: 'risks.listRiskRegister', component: 'RiskRegisterResponse', parser: riskRegisterPayloadSchema },
    { label: 'risks.getRiskDetail', component: 'RiskDetailResponse', parser: riskDetailPayloadSchema },
    // Phase 21 (21-12; D-03 item 4, D-15): the register's heat map for the register's query.
    { label: 'risks.getRiskHeatMap', component: 'RiskHeatMapResponse', parser: riskHeatMapResponseSchema },
    // Phase 20 (20-22; D-14 to D-16): the analyst's post-release acts, each answered with the risk's review state.
    { label: 'risks.closeRisk', component: 'RiskReviewStateResponse', parser: riskReviewStateResponseSchema },
    { label: 'risks.reopenRisk', component: 'RiskReviewStateResponse', parser: riskReviewStateResponseSchema },
    { label: 'risks.recordResidualReview', component: 'RiskReviewStateResponse', parser: riskReviewStateResponseSchema },
    { label: 'risks.recordControlDelivery', component: 'RiskReviewStateResponse', parser: riskReviewStateResponseSchema },
  ] as const satisfies readonly ContractResponseParser[],
  // Phase 19 D-19: the register export is a file, checked by the shared validator's export rule instead of a zod parser.
  fileResponses: [
    {
      label: 'risks.exportRiskRegister',
      path: '/v1/risks/export',
      method: 'get' as const,
      contentTypes: EXPORT_FILE_CONTENT_TYPES,
    },
  ],
};

async function request<T>(
  invoke: (client: StrapiClient) => Promise<ClientResponse>,
  parse: (payload: unknown) => T,
): Promise<TransportResult<T>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await invoke(client);
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parse(data), error: null };
  } catch (error) {
    return normalizeTransportError(error);
  }
}

export async function listRiskRegister(query: RiskRegisterQuery): Promise<TransportResult<RiskRegisterPayload>> {
  const canonical = serializeRiskRegisterQuery(query);
  return request(
    (client) => client.GET('/v1/risks', { params: { query: canonical } }),
    parseRiskRegisterPayload,
  );
}

export async function getRiskDetail(riskId: string): Promise<TransportResult<RiskDetail>> {
  return request(
    (client) => client.GET('/v1/risks/{riskId}', {
      params: { path: { riskId } },
    }),
    parseRiskDetailPayload,
  );
}

function pickerRequest(
  kind: RiskPickerKind,
  invoke: (client: StrapiClient) => Promise<ClientResponse>,
): Promise<TransportResult<readonly RiskPickerOption[]>> {
  return request(invoke, (payload) => parseRiskPickerPayload(kind, payload));
}

/*
 * D-32 and UAT-048: the Related assessment picker searches on the server, which matches the assessment number, the
 * summary or the request title, so an assessment beyond the first page is found by any of them.
 */
export function listRiskRegisterAssessments(search?: string): Promise<TransportResult<readonly RiskPickerOption[]>> {
  const q = search === undefined ? undefined : parseRiskOwnerSearch(search);
  return pickerRequest('assessments', (client) => client.GET('/v1/risk_assessments', {
    params: { query: { ...(q ? { q } : {}), pageSize: 25 } },
  }));
}

/*
 * 20-REVIEW WT-09 / WC-02 (20-UI-SPEC §6.2; X-2): the register's Risk Type and Control pickers search the whole library
 * on the server through the list operation's `q`, one bounded page at a time, so a record past the first page is found.
 */
export function listRiskRegisterRiskTypes(search?: string): Promise<TransportResult<readonly RiskPickerOption[]>> {
  const q = search === undefined ? '' : parseRiskOwnerSearch(search);
  return pickerRequest('riskTypes', (client) => client.GET('/v1/risk_types', { params: { query: { ...(q ? { q } : {}), pageSize: 25 } } }));
}

export function listRiskRegisterControls(search?: string): Promise<TransportResult<readonly RiskPickerOption[]>> {
  const q = search === undefined ? '' : parseRiskOwnerSearch(search);
  return pickerRequest('controls', (client) => client.GET('/v1/controls', { params: { query: { ...(q ? { q } : {}), pageSize: 25 } } }));
}

export function searchRiskRegisterOwners(search: string): Promise<TransportResult<readonly RiskPickerOption[]>> {
  return pickerRequest('owners', (client) => client.GET('/v1/users', {
    params: { query: { search: parseRiskOwnerSearch(search) } },
  }));
}

const inventoryQuery = {
  sort: 'name:asc' as const,
  page: 1,
  pageSize: 100 as const,
};

function inventorySearchQuery(search: string) {
  return {
    q: parseRiskOwnerSearch(search),
    sort: 'name:asc' as const,
    page: 1,
    pageSize: 25 as const,
  };
}

export function listRiskRegisterSystems(): Promise<TransportResult<readonly RiskPickerOption[]>> {
  return pickerRequest('systems', (client) => client.GET('/v1/information_systems', {
    params: { query: inventoryQuery },
  }));
}

export function searchRiskRegisterSystems(search: string): Promise<TransportResult<readonly RiskPickerOption[]>> {
  return pickerRequest('systems', (client) => client.GET('/v1/information_systems', {
    params: { query: inventorySearchQuery(search) },
  }));
}

export function listRiskRegisterAssets(): Promise<TransportResult<readonly RiskPickerOption[]>> {
  return pickerRequest('assets', (client) => client.GET('/v1/information_assets', {
    params: { query: inventoryQuery },
  }));
}

export function searchRiskRegisterAssets(search: string): Promise<TransportResult<readonly RiskPickerOption[]>> {
  return pickerRequest('assets', (client) => client.GET('/v1/information_assets', {
    params: { query: inventorySearchQuery(search) },
  }));
}

/** The register's query as an export takes it: the whole filtered list, so no page and no page size (D-13). */
export type RiskRegisterExportQuery = Omit<RiskRegisterQuery, 'page' | 'pageSize'>;

/**
 * Phase 21 (21-12; D-03 item 4, D-15; ruling 5): the register's heat map for the register's closed query, its filters
 * and sort and never a page, through the generated path. Strapi decides who may read it (human Security Analysts with the
 * register read), refuses withdrawn risks and any value it does not take with 400 LIST_FILTER_INVALID, and counts.
 */
export async function getRiskHeatMap(query: RiskRegisterExportQuery): Promise<TransportResult<RiskHeatMap>> {
  const { page: _page, pageSize: _pageSize, ...canonical } = serializeRiskRegisterQuery({ ...query, page: 1, pageSize: 25 });
  return request(
    (client) => client.GET('/v1/risk_heat_map', { params: { query: canonical } }),
    parseRiskHeatMapPayload,
  );
}

/**
 * Exports the whole filtered Risk register as CSV or XLSX (D-13, D-19) through the generated path with a binary parse.
 * Strapi decides who may export, refuses an invalid query or more than 10,000 rows with its closed reason, and builds
 * the file; the shared validator then checks the type, the server's name, the size and the signature before any byte
 * is returned. Columns and the viewer's zone are sent only when given.
 */
export async function exportRiskRegister(input: {
  query: RiskRegisterExportQuery;
  format: ExportFileFormat;
  columns?: readonly string[];
  timeZone?: string;
}): Promise<ExportResult> {
  try {
    const { page: _page, pageSize: _pageSize, ...canonical } = serializeRiskRegisterQuery({ ...input.query, page: 1, pageSize: 25 });
    const client = await createStrapiClient();
    const exported = await client.GET('/v1/risks/export', {
      params: {
        query: {
          ...canonical,
          format: input.format,
          ...(input.columns && input.columns.length > 0 ? { columns: input.columns.join(',') } : {}),
          ...(input.timeZone ? { timeZone: input.timeZone } : {}),
        },
      },
      parseAs: 'arrayBuffer',
    });
    return checkExportResponse(exported, input.format);
  } catch (error) {
    return normalizeTransportError(error);
  }
}

/* ---- Phase 20 (20-22; D-13 to D-16; 20-UI-SPEC §7): the analyst's acts on a released risk ---- */

/** Strapi decides each act (Role → Function → FunctionAPI, separation of duties and the risk's state) and answers with the review state. */
function reviewAct(invoke: (client: StrapiClient) => Promise<ClientResponse>): Promise<TransportResult<RiskReviewState>> {
  return request(invoke, (payload) => riskReviewStateResponseSchema.parse(payload).data);
}

/** D-15: closes a released, open risk with the analyst's reason; the base is the closure the analyst read (none). */
export function closeRisk(riskId: string, input: { reason: string; base: { closureDate: null } }): Promise<TransportResult<RiskReviewState>> {
  // The contract's base is `{ closureDate: null }` (RiskClosureRequest); openapi-fetch's body type drops a null-only property,
  // so the body, typed by this function's own signature, is passed through as the generated path's.
  return reviewAct((client) => client.POST('/v1/risks/{riskId}/close', { params: { path: { riskId } }, body: input as never }));
}

/** D-15: reopens a closed risk with the analyst's reason; the base is the closure date the analyst read. */
export function reopenRisk(riskId: string, input: { reason: string; base: { closureDate: string } }): Promise<TransportResult<RiskReviewState>> {
  return reviewAct((client) => client.POST('/v1/risks/{riskId}/reopen', { params: { path: { riskId } }, body: input }));
}

export type ResidualReviewInput = {
  residualLikelihood: string;
  highestResidualConsequence: string;
  residualRating?: string;
  residualRatingOverrideReason?: string | null;
  residualRatingRationale: string;
  controlEffectiveness?: 'Effective' | 'Partially Effective' | 'Ineffective' | 'Not Assessed';
  base: { residualLikelihood: string | null; highestResidualConsequence: string | null; residualRating: string | null };
};

/** D-14: the analyst's residual review, recorded with its rationale on the residual values the analyst read. */
export function recordResidualReview(riskId: string, input: ResidualReviewInput): Promise<TransportResult<RiskReviewState>> {
  return reviewAct((client) => client.POST('/v1/risks/{riskId}/residual_reviews', { params: { path: { riskId } }, body: input }));
}

type DeliveryValues = {
  controlStatus: 'Existing' | 'Planned' | 'Implemented' | 'Retired' | null;
  implementedDate: string | null;
  effectivenessRating: 'Effective' | 'Partially Effective' | 'Ineffective' | 'Not Assessed' | null;
  evidence: string | null;
  reviewDate: string | null;
};
export type ControlDeliveryInput = Partial<Omit<DeliveryValues, 'controlStatus'>> & {
  controlStatus?: 'Existing' | 'Planned' | 'Implemented' | 'Retired';
  base: DeliveryValues;
};

/** D-16: a mitigation control's delivery after release, its changed facts on the values the analyst read. */
export function recordControlDelivery(riskId: string, controlImplementationId: string, input: ControlDeliveryInput): Promise<TransportResult<RiskReviewState>> {
  return reviewAct((client) => client.PUT('/v1/risks/{riskId}/control_implementations/{controlImplementationId}/delivery', {
    params: { path: { riskId, controlImplementationId } },
    body: input,
  }));
}

const NOTE_HISTORY_PAGE_SIZE = 100;
const NOTE_HISTORY_PAGES = 5;

/**
 * D-11 (20-UI-SPEC §7 item 1): a released risk's progress notes as the analyst reads them. The register detail serves no
 * notes (20-10), and the notes are the risk's `progress-noted` history rows, the same rows the owner read lists, so they
 * are read from the analyst's own history read, oldest first, over at most 500 history rows. A failed read is a failure.
 */
export async function listRiskProgressNotes(riskId: string): Promise<TransportResult<readonly ProgressNote[]>> {
  const notes: ProgressNote[] = [];
  for (let page = 1; page <= NOTE_HISTORY_PAGES; page += 1) {
    const result = await getRiskHistory(riskId, { page, pageSize: NOTE_HISTORY_PAGE_SIZE });
    if (result.error) return { data: null, error: result.error };
    for (const event of result.data.events) {
      const text = event.reason?.trim();
      if (event.kind !== 'progress-noted' || !text || !event.occurredAt) continue;
      notes.push({
        id: event.id,
        text,
        author: event.actor ? { documentId: event.actor.documentId, displayName: event.actor.displayName } : null,
        authorPart: event.actorPart ?? 'security-analyst',
        notedAt: event.occurredAt,
      });
    }
    if (page >= result.data.pagination.pageCount) break;
  }
  return { data: notes.reverse(), error: null };
}
