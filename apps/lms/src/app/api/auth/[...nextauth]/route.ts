import type { NextRequest } from 'next/server';
import { resolveRuntimeMode } from '@/lib/auth/runtime';
import { readOidcConfiguration, requestOrigin } from '@/lib/auth/configuration';

async function handle(request: NextRequest, method: 'GET' | 'POST') {
  if (resolveRuntimeMode(process.env) !== 'oidc') return new Response(null, { status: 404 });
  const config = readOidcConfiguration(process.env);
  // Auth.js builds its redirects from the forwarded host, so that is the origin held to the configured one.
  if (requestOrigin(request.headers, request.nextUrl.protocol) !== new URL(config.authUrl).origin) return new Response(null, { status: 400 });
  const { handlers } = await import('@/lib/auth/oidc');
  return handlers[method](request);
}
export const GET = (request: NextRequest) => handle(request, 'GET');
export const POST = (request: NextRequest) => handle(request, 'POST');
