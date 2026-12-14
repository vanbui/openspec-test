import 'server-only';

import {
  createStrapiClient,
  normalizeTransportError,
  type StrapiClient,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import type { ContractResponseParser } from '../assessments/assessment-service';
import {
  requestListDivisionResponseSchema,
  requestListsResponseSchema,
  type RequestListDivisionResponse,
  type RequestListsResponse,
} from './lists-schema';

/*
 * Phase 22 (22-21; D-19): the Admin's division and business unit lists through the typed API layer, 22-10's nine
 * operations under function.configuration.request_lists_api. Strapi refuses everyone else before a body is read, and the
 * page checks configuration:manage first. Every write answers the division it changed, with its units.
 */

export const responseParserModule = {
  modulePath: 'features/lists/lists-service.ts',
  mode: 'parsers' as const,
  parsers: [
    { label: 'lists.listDivisions', component: 'RequestListsResponse', parser: requestListsResponseSchema },
    { label: 'lists.createDivision', component: 'RequestListDivisionResponse', parser: requestListDivisionResponseSchema },
    { label: 'lists.updateDivision', component: 'RequestListDivisionResponse', parser: requestListDivisionResponseSchema },
    { label: 'lists.retireDivision', component: 'RequestListDivisionResponse', parser: requestListDivisionResponseSchema },
    { label: 'lists.reinstateDivision', component: 'RequestListDivisionResponse', parser: requestListDivisionResponseSchema },
    { label: 'lists.createBusinessUnit', component: 'RequestListDivisionResponse', parser: requestListDivisionResponseSchema },
    { label: 'lists.updateBusinessUnit', component: 'RequestListDivisionResponse', parser: requestListDivisionResponseSchema },
    { label: 'lists.retireBusinessUnit', component: 'RequestListDivisionResponse', parser: requestListDivisionResponseSchema },
    { label: 'lists.reinstateBusinessUnit', component: 'RequestListDivisionResponse', parser: requestListDivisionResponseSchema },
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

const division = (payload: unknown) => requestListDivisionResponseSchema.parse(payload);

/** A rename or a move, exactly one of the two (RequestListUpdateRequest). */
export type ListEntryUpdate = { label: string } | { position: number };

/** Every division with its business units, retired entries included. */
export async function listDivisions(): Promise<TransportResult<RequestListsResponse>> {
  return request((client) => client.GET('/v1/divisions'), (payload) => requestListsResponseSchema.parse(payload));
}

export async function createDivision(label: string): Promise<TransportResult<RequestListDivisionResponse>> {
  return request((client) => client.POST('/v1/divisions', { body: { label } }), division);
}

export async function updateDivision(divisionId: string, update: ListEntryUpdate): Promise<TransportResult<RequestListDivisionResponse>> {
  return request((client) => client.PATCH('/v1/divisions/{divisionId}', { params: { path: { divisionId } }, body: update }), division);
}

/** Retires the division and its active business units (orchestrator amendment 1). */
export async function retireDivision(divisionId: string): Promise<TransportResult<RequestListDivisionResponse>> {
  return request((client) => client.POST('/v1/divisions/{divisionId}/retire', { params: { path: { divisionId } } }), division);
}

/** Reinstates the division and only the business units retired with it. */
export async function reinstateDivision(divisionId: string): Promise<TransportResult<RequestListDivisionResponse>> {
  return request((client) => client.POST('/v1/divisions/{divisionId}/reinstate', { params: { path: { divisionId } } }), division);
}

export async function createBusinessUnit(divisionId: string, label: string): Promise<TransportResult<RequestListDivisionResponse>> {
  return request((client) => client.POST('/v1/divisions/{divisionId}/business_units', { params: { path: { divisionId } }, body: { label } }), division);
}

export async function updateBusinessUnit(businessUnitId: string, update: ListEntryUpdate): Promise<TransportResult<RequestListDivisionResponse>> {
  return request((client) => client.PATCH('/v1/business_units/{businessUnitId}', { params: { path: { businessUnitId } }, body: update }), division);
}

export async function retireBusinessUnit(businessUnitId: string): Promise<TransportResult<RequestListDivisionResponse>> {
  return request((client) => client.POST('/v1/business_units/{businessUnitId}/retire', { params: { path: { businessUnitId } } }), division);
}

export async function reinstateBusinessUnit(businessUnitId: string): Promise<TransportResult<RequestListDivisionResponse>> {
  return request((client) => client.POST('/v1/business_units/{businessUnitId}/reinstate', { params: { path: { businessUnitId } } }), division);
}
