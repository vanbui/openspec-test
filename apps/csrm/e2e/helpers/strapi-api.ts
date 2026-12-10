import type { APIRequestContext } from '@playwright/test';

import { strapiOrigin } from '../harness-urls';

/*
 * Direct Strapi proofs of the response stage's refusals (Phase 17, plan 17-19; D-24, D-32, D-37). A request goes to
 * `${strapiOrigin}/api{path}` as the named persona with only the guarded development identity header, exactly as
 * risk-curation.spec.ts's `strapiAs` does: with an `authorization` header present, keycloak-auth-strategy.ts never
 * resolves the development identity, so every request would read a bare 403 and a 404 or a 403 reason would not come
 * from record scope. The E2E Strapi runs with `CSRM_DEV_IDENTITY: 'true'` and no API token (playwright.config.ts).
 *
 * Test code only: specs drive the UI as people do, and this helper only proves what the server refuses. It is never
 * imported by `apps/csrm/src`.
 */

/** The development people Strapi seeds, by the email the development identity header names. */
export const personaIdentities = {
  Jane: 'jane.doe@idambox.com',
  Bob: 'bob.doe@idambox.com',
  Maya: 'maya.requestor@idambox.com',
  Riley: 'riley.chen@idambox.com',
  Morgan: 'morgan.lee@idambox.com',
  Sam: 'sam.analyst@idambox.com',
  Admin: 'avery.quinn@idambox.com',
} as const;

export type Persona = keyof typeof personaIdentities;

export type StrapiRequestInput = {
  identity: Persona;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH';
  /** The path after `/api`, starting with `/`, for example `/v1/risk_assessments/{id}`. */
  path: string;
  body?: unknown;
};

export type StrapiResult = {
  status: number;
  /** The parsed JSON body, or null when there is none or it is not JSON. */
  json: unknown;
  /** The error's `details.reason`, when Strapi served one. */
  reason: string | undefined;
};

function reasonOf(json: unknown): string | undefined {
  if (typeof json !== 'object' || json === null) return undefined;
  const error = (json as { error?: { details?: { reason?: unknown } } }).error;
  return typeof error?.details?.reason === 'string' ? error.details.reason : undefined;
}

/** Calls Strapi as `identity`, with only `x-csrm-dev-identity`, and returns the status, the JSON and the reason. */
export async function strapiRequest(request: APIRequestContext, input: StrapiRequestInput): Promise<StrapiResult> {
  if (!input.path.startsWith('/')) throw new Error(`STRAPI_REQUEST_PATH_INVALID:${input.path}`);
  const response = await request.fetch(`${strapiOrigin}/api${input.path}`, {
    method: input.method,
    headers: { 'x-csrm-dev-identity': personaIdentities[input.identity] },
    ...(input.body === undefined ? {} : { data: input.body }),
    failOnStatusCode: false,
    /*
     * Node 24 closes an idle keep-alive socket at keepAliveTimeout + keepAliveTimeoutBuffer (5 s + 1 s). A probe sent as
     * the server closes the pooled socket fails with ECONNRESET before Strapi reads it, so it is sent again once on a new
     * socket. Playwright retries only ECONNRESET, never on a status; a server that is down still fails.
     */
    maxRetries: 1,
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status(), json, reason: reasonOf(json) };
}
