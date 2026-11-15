import 'server-only';

/*
 * The outbound HTTP boundary for the OIDC refresh_token grant (docs/adr/0004).
 * The shared auth package constructs the request, parses the response and sanitizes
 * failures. This transport passes through fetch unchanged and never logs bodies.
 */
export async function keycloakTokenTransport(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, init);
}
