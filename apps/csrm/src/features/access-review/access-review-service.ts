import 'server-only';

import {
  createStrapiClient,
  normalizeTransportError,
  type StrapiClient,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import type { ContractResponseParser } from '../assessments/assessment-service';
import { checkExportResponse, EXPORT_FILE_CONTENT_TYPES, listExportParams, type ExportResult, type ListExportOptions } from '../exports/export-file-check';
import { roleHoldersFilters, type ChangeLogQuery, type RoleHoldersQuery } from './access-review-domain';
import {
  configurationChangeListResponseSchema,
  roleHoldersResponseSchema,
  type ChangeLogExportQuery,
  type ConfigurationChangeList,
  type RoleHolders,
  type RoleHoldersExportQuery,
} from './access-review-schema';

/*
 * Phase 22 (22-19; D-07, D-12): the access review's reads through the typed API layer. Each is the Admin's alone:
 * Strapi refuses every other person before anything is read (22-12), and the pages check access-review:read first.
 */

export const responseParserModule = {
  modulePath: 'features/access-review/access-review-service.ts',
  mode: 'parsers' as const,
  parsers: [
    { label: 'accessReview.listConfigurationChanges', component: 'ConfigurationChangeListResponse', parser: configurationChangeListResponseSchema },
    { label: 'accessReview.listRoleHolders', component: 'RoleHoldersResponse', parser: roleHoldersResponseSchema },
  ] as const satisfies readonly ContractResponseParser[],
  /* The two files (decision 12), each checked by the shared validator's export rule rather than a zod parser. */
  fileResponses: [
    { label: 'accessReview.exportRoleHolders', path: '/v1/role_holders/export', method: 'get' as const, contentTypes: EXPORT_FILE_CONTENT_TYPES },
    { label: 'accessReview.exportConfigurationChanges', path: '/v1/configuration_changes/export', method: 'get' as const, contentTypes: EXPORT_FILE_CONTENT_TYPES },
  ],
};

type ClientResponse = { data?: unknown; error?: unknown; response: { status: number } };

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

/** The change log's filters as the read takes them: `area` repeatable, the subject's type and key together. */
function changeLogParams(query: Omit<ChangeLogQuery, 'page' | 'pageSize'>) {
  return {
    ...(query.area ? { area: [query.area] } : {}),
    ...(query.subject ? { subject: query.subject } : {}),
    ...(query.subjectType && query.subjectRef ? { subjectType: query.subjectType, subjectRef: query.subjectRef } : {}),
    ...(query.changedBy ? { changedBy: query.changedBy } : {}),
    ...(query.from ? { from: query.from } : {}),
    ...(query.to ? { to: query.to } : {}),
    ...(query.batch ? { batch: query.batch } : {}),
  };
}

/** One page of recorded changes, newest first, unreadable rows served in their place (P22-E1 item 2). */
export async function listConfigurationChanges(query: ChangeLogQuery): Promise<TransportResult<ConfigurationChangeList>> {
  return request(
    (client) => client.GET('/v1/configuration_changes', { params: { query: { ...changeLogParams(query), page: query.page, pageSize: query.pageSize } } }),
    (payload) => configurationChangeListResponseSchema.parse(payload),
  );
}

/** One page of people holding CSRM roles, with the four role summaries (D-07, D-09; X-79). */
export async function listRoleHolders(query: RoleHoldersQuery): Promise<TransportResult<RoleHolders>> {
  return request(
    (client) => client.GET('/v1/role_holders', { params: { query: { ...roleHoldersFilters(query), page: query.page, pageSize: query.pageSize } } }),
    (payload) => roleHoldersResponseSchema.parse(payload),
  );
}

/** Every person the role holders filters choose, in the chosen format and columns. */
export async function exportRoleHolders(input: ListExportOptions & { query: RoleHoldersExportQuery }): Promise<ExportResult> {
  try {
    const client = await createStrapiClient();
    const served = await client.GET('/v1/role_holders/export', { params: { query: { ...input.query, ...listExportParams(input) } }, parseAs: 'arrayBuffer' });
    return checkExportResponse(served, input.format);
  } catch (error) {
    return normalizeTransportError(error);
  }
}

/** Every change the change log filters choose, newest first, in the chosen format and columns. */
export async function exportConfigurationChanges(input: ListExportOptions & { query: ChangeLogExportQuery }): Promise<ExportResult> {
  try {
    const client = await createStrapiClient();
    const served = await client.GET('/v1/configuration_changes/export', { params: { query: { ...changeLogParams(input.query), ...listExportParams(input) } }, parseAs: 'arrayBuffer' });
    return checkExportResponse(served, input.format);
  } catch (error) {
    return normalizeTransportError(error);
  }
}
