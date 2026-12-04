import 'server-only';

import { createStrapiClient, normalizeTransportError, type StrapiClient, type TransportResult } from '../../lib/api/transport/server-client';
import type { ContractResponseParser } from '../assessments/assessment-service';
import { checkExportResponse, EXPORT_FILE_CONTENT_TYPES, listExportParams, type ExportResult, type ListExportOptions } from '../exports/export-file-check';
import { myRisksExportQuery, type MyRiskItem, type MyRisksPagination, type MyRisksQuery } from './my-risks-domain';
import { myRisksListResponseSchema, myRisksSummaryResponseSchema, type MyRisksSummary } from './my-risks-schema';

/*
 * Phase 20 (20-18; D-20, D-21): "My risks and treatments" through the typed server client only. Strapi scopes every row
 * to the viewer's parts (20-09), so nothing here filters by person: what Strapi returns is what the viewer may see.
 */
export const responseParserModule = {
  modulePath: 'features/my-risks/my-risks-service.ts',
  mode: 'parsers' as const,
  parsers: [
    { label: 'myRisks.listMyRisks', component: 'MyRisksListResponse', parser: myRisksListResponseSchema },
    { label: 'myRisks.myRisksSummary', component: 'MyRisksSummaryResponse', parser: myRisksSummaryResponseSchema },
  ] as const satisfies readonly ContractResponseParser[],
  // Phase 19 D-19: the list's export is a file, checked by the shared validator's export rule.
  fileResponses: [
    { label: 'myRisks.exportMyRisks', path: '/v1/my_risks/export', method: 'get' as const, contentTypes: EXPORT_FILE_CONTENT_TYPES },
  ],
};

type ClientResponse = { data?: unknown; error?: unknown; response: { status: number } };

async function read<T>(invoke: (client: StrapiClient) => Promise<ClientResponse>, parse: (payload: unknown) => T): Promise<TransportResult<T>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await invoke(client);
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parse(data), error: null };
  } catch (error) {
    return normalizeTransportError(error);
  }
}

export type MyRisksPage = { readonly items: readonly MyRiskItem[]; readonly pagination: MyRisksPagination };

/** The query parameters the list operation takes: the closed query with no unset value. */
function listParams(query: MyRisksQuery, assessment?: string) {
  return { ...myRisksExportQuery(query), ...(assessment ? { assessment } : {}), page: query.page, pageSize: query.pageSize };
}

/** One page of the viewer's risks (§2), as the URL's closed query chooses it. */
export function listMyRisks(query: MyRisksQuery): Promise<TransportResult<MyRisksPage>> {
  return read(
    (client) => client.GET('/v1/my_risks', { params: { query: listParams(query) } }) as Promise<ClientResponse>,
    (payload) => {
      const { data, meta } = myRisksListResponseSchema.parse(payload);
      return { items: data, pagination: meta.pagination };
    },
  );
}

/** What needs the viewer: overdue and due-soon treatments and the reviews due to them (20-19's Home reads it). */
export function myRisksSummary(): Promise<TransportResult<MyRisksSummary>> {
  return read(
    (client) => client.GET('/v1/my_risks/summary') as Promise<ClientResponse>,
    (payload) => myRisksSummaryResponseSchema.parse(payload).data,
  );
}

const TRACKABLE_PAGE_SIZE = 100;
const TRACKABLE_MAX_PAGES = 20;

/**
 * The released risks of one assessment the viewer holds a part on, whose owner page they may open (D-21; §8): every
 * page of `my_risks?assessment={id}` in both Show states (open and closed), read until the last page. A failed read
 * returns none, so the released page shows no link rather than a link Strapi would refuse.
 */
export async function trackableRiskIds(assessmentId: string): Promise<ReadonlySet<string>> {
  const ids = new Set<string>();
  for (const show of ['open', 'closed'] as const) {
    for (let page = 1; page <= TRACKABLE_MAX_PAGES; page += 1) {
      const result = await read(
        (client) => client.GET('/v1/my_risks', { params: { query: { show, stage: 'released', assessment: assessmentId, page, pageSize: TRACKABLE_PAGE_SIZE } } }) as Promise<ClientResponse>,
        (payload) => myRisksListResponseSchema.parse(payload),
      );
      if (result.error) return new Set();
      for (const item of result.data.data) if (item.destination === 'owner-page') ids.add(item.id);
      if (page >= result.data.meta.pagination.pageCount) break;
    }
  }
  return ids;
}

/** The list as the viewer reads it, every page, as a file (CSV-01; the `my-risks` export view). */
export async function exportMyRisks(input: ListExportOptions & { query: Omit<MyRisksQuery, 'page' | 'pageSize'> }): Promise<ExportResult> {
  try {
    const client = await createStrapiClient();
    const exported = await client.GET('/v1/my_risks/export', {
      params: { query: { ...myRisksExportQuery({ ...input.query, page: 1, pageSize: 25 }), ...listExportParams(input) } },
      parseAs: 'arrayBuffer',
    });
    return checkExportResponse(exported, input.format);
  } catch (error) {
    return normalizeTransportError(error);
  }
}
