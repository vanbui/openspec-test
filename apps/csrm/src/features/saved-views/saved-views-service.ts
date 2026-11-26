import 'server-only';

import { z } from 'zod';

import {
  createStrapiClient,
  normalizeResponseParserError,
  normalizeTransportError,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import type { ContractResponseParser } from '../assessments/assessment-service';
import {
  savedViewCreateRequestSchema,
  savedViewIdSchema,
  savedViewKeySchema,
  savedViewListResponseSchema,
  savedViewResponseSchema,
  savedViewUpdateRequestSchema,
  type SavedView,
  type SavedViewCreateRequest,
  type SavedViewUpdateRequest,
} from './saved-views-schema';

/*
 * The typed API layer for saved views (18-10; D-09; AGENTS.md: no raw fetch, no facade). Each function names the
 * generated client's literal contract path and parses the answer with its closed parser; a refusal crosses only as the
 * transport's closed reason (NOT_VIEW_OWNER, SAVED_VIEW_NAME_TAKEN, SAVED_VIEW_LIMIT, SAVED_VIEW_INVALID). Strapi decides
 * who reads and changes a view: the list never holds another analyst's personal view (T-18-40), and only an owner
 * changes one. Nothing here is authorisation.
 */

/** The caller's views of a table, then the views other analysts share (by owner, then name). */
export async function listSavedViews(viewKey: string): Promise<TransportResult<SavedView[]>> {
  const key = savedViewKeySchema.safeParse(viewKey);
  if (!key.success) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.GET('/v1/saved_views', { params: { query: { viewKey: key.data } } });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: savedViewListResponseSchema.parse(data).data, error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('listSavedViews');
    return normalizeTransportError(error);
  }
}

/** A new view of the caller's; the owner is always the caller, never a body field. */
export async function createSavedView(input: SavedViewCreateRequest): Promise<TransportResult<SavedView>> {
  const body = savedViewCreateRequestSchema.safeParse(input);
  if (!body.success) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.POST('/v1/saved_views', { body: body.data as never });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: savedViewResponseSchema.parse(data).data, error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('createSavedView');
    return normalizeTransportError(error);
  }
}

/** Any of a view's name, visibility and definition, changed by its owner. */
export async function updateSavedView(viewId: string, input: SavedViewUpdateRequest): Promise<TransportResult<SavedView>> {
  const id = savedViewIdSchema.safeParse(viewId);
  const body = savedViewUpdateRequestSchema.safeParse(input);
  if (!id.success || !body.success) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.PATCH('/v1/saved_views/{viewId}', {
      params: { path: { viewId: id.data } },
      body: body.data as never,
    });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: savedViewResponseSchema.parse(data).data, error: null };
  } catch (error) {
    if (error instanceof z.ZodError) return normalizeResponseParserError('updateSavedView');
    return normalizeTransportError(error);
  }
}

/** Deletes one of the caller's views (204). The web's Undo saves it again under a new id. */
export async function deleteSavedView(viewId: string): Promise<TransportResult<void>> {
  const id = savedViewIdSchema.safeParse(viewId);
  if (!id.success) return normalizeTransportError(undefined, 400);
  try {
    const client = await createStrapiClient();
    const { error, response } = await client.DELETE('/v1/saved_views/{viewId}', { params: { path: { viewId: id.data } } });
    if (error !== undefined || response.status < 200 || response.status >= 300) return normalizeTransportError(error, response.status);
    return { data: undefined, error: null };
  } catch (error) {
    return normalizeTransportError(error);
  }
}

export const contractResponseParsers: readonly ContractResponseParser[] = [
  { label: 'listSavedViews', component: 'SavedViewListResponse', parser: savedViewListResponseSchema },
  { label: 'createSavedView', component: 'SavedViewResponse', parser: savedViewResponseSchema },
  { label: 'updateSavedView', component: 'SavedViewResponse', parser: savedViewResponseSchema },
];

export const responseParserModule = {
  modulePath: 'features/saved-views/saved-views-service.ts',
  mode: 'parsers' as const,
  parsers: contractResponseParsers,
};
