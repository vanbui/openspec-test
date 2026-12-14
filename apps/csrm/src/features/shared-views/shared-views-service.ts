import 'server-only';

import {
  createStrapiClient,
  normalizeTransportError,
  type StrapiClient,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import { listRoleHolders } from '../access-review/access-review-service';
import type { ContractResponseParser } from '../assessments/assessment-service';
import { sharedViewsReadQuery, type SharedViewsQuery } from './shared-views-domain';
import {
  sharedViewListResponseSchema,
  sharedViewResponseSchema,
  type SharedViewListResponse,
  type SharedViewResponse,
} from './shared-views-schema';

/*
 * Phase 22 (22-23; D-20): the Admin's shared view governance through the typed API layer, 22-13's five operations under
 * function.saved_views.governance_api. Strapi refuses everyone else before a view is read, and the page checks
 * configuration:manage first. Every act answers the view as it now is and `meta.changeId`, the change log entry its Undo
 * sends back as `undoOf`. No operation here reads a view's definition or the register (UI-D13).
 */

export const responseParserModule = {
  modulePath: 'features/shared-views/shared-views-service.ts',
  mode: 'parsers' as const,
  parsers: [
    { label: 'sharedViews.listSharedViews', component: 'SharedViewListResponse', parser: sharedViewListResponseSchema },
    { label: 'sharedViews.renameSharedView', component: 'SharedViewResponse', parser: sharedViewResponseSchema },
    { label: 'sharedViews.unshareSharedView', component: 'SharedViewResponse', parser: sharedViewResponseSchema },
    { label: 'sharedViews.restoreSharedViewSharing', component: 'SharedViewResponse', parser: sharedViewResponseSchema },
    { label: 'sharedViews.transferSharedView', component: 'SharedViewResponse', parser: sharedViewResponseSchema },
  ] as const satisfies readonly ContractResponseParser[],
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

const view = (payload: unknown) => sharedViewResponseSchema.parse(payload);

/** One page of shared views, filtered to the views whose owner needs replacing when the page asks. */
export async function listSharedViews(query: SharedViewsQuery): Promise<TransportResult<SharedViewListResponse>> {
  return request(
    (client) => client.GET('/v1/shared_views', { params: { query: sharedViewsReadQuery(query) } }),
    (payload) => sharedViewListResponseSchema.parse(payload),
  );
}

export async function renameSharedView(viewId: string, body: { name: string; expectedUpdatedAt: string }): Promise<TransportResult<SharedViewResponse>> {
  return request((client) => client.PATCH('/v1/shared_views/{viewId}', { params: { path: { viewId } }, body }), view);
}

export async function unshareSharedView(viewId: string, body: { expectedUpdatedAt: string }): Promise<TransportResult<SharedViewResponse>> {
  return request((client) => client.POST('/v1/shared_views/{viewId}/unshare', { params: { path: { viewId } }, body }), view);
}

/** The exact Undo of this Admin's unshare: `undoOf` is the unshare's `meta.changeId`. */
export async function restoreSharedViewSharing(viewId: string, body: { undoOf: string }): Promise<TransportResult<SharedViewResponse>> {
  return request((client) => client.POST('/v1/shared_views/{viewId}/restore_sharing', { params: { path: { viewId } }, body }), view);
}

/** A transfer to a new owner (`expectedUpdatedAt`), or its exact Undo back to the previous owner (`undoOf`). */
export async function transferSharedView(
  viewId: string,
  body: { ownerId: string; expectedUpdatedAt: string } | { ownerId: string; undoOf: string },
): Promise<TransportResult<SharedViewResponse>> {
  return request((client) => client.POST('/v1/shared_views/{viewId}/transfer', { params: { path: { viewId } }, body }), view);
}

/* The role holders read serves at most 100 people a page; ten pages bound the read the transfer picker marks against. */
const ANALYST_PAGE_SIZE = 100;
const ANALYST_PAGE_LIMIT = 10;

/**
 * The documentIds of every active Security Analyst, read from the role holders review (22-19) the Admin already holds, so
 * the transfer picker can list anyone else as not eligible (X-40). Null when the read fails: the picker then marks no one,
 * and Strapi still refuses an ineligible owner (VIEW_OWNER_NOT_ELIGIBLE).
 */
export async function listActiveSecurityAnalystIds(): Promise<readonly string[] | null> {
  const ids: string[] = [];
  for (let page = 1; page <= ANALYST_PAGE_LIMIT; page += 1) {
    const result = await listRoleHolders({ role: 'security-analyst', status: 'active', page, pageSize: ANALYST_PAGE_SIZE });
    if (result.error) return null;
    for (const person of result.data.data.people) ids.push(person.documentId);
    if (page >= result.data.meta.pagination.pageCount) break;
  }
  return ids;
}
