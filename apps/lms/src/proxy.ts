import { NextResponse, type NextRequest } from 'next/server';
import { resolveRuntimeMode } from '@/lib/auth/runtime';
import { buildContentSecurityPolicy } from '@/lib/security/csp';
import { validatedReturnTo } from '@/lib/auth/return-to';

export async function proxy(request: NextRequest) {
  let requestHeaders = new Headers(request.headers);
  let setCookies: string[] = [];
  let response: NextResponse | undefined;
  const exam = request.nextUrl.pathname === '/exam' || request.nextUrl.pathname.startsWith('/exam/');
  const mode = exam ? undefined : resolveRuntimeMode(process.env);
  const authProtocol = request.nextUrl.pathname.startsWith('/api/auth/');
  if (!exam && mode === 'oidc' && !authProtocol && !request.headers.has('next-action')) {
    const { refreshedRequest, protectedPath, endedSessionResponse } = await import('@/lib/auth/proxy-refresh');
    const result = await refreshedRequest(request);
    requestHeaders = result.requestHeaders;
    setCookies = result.setCookies;
    if (!result.authenticated && (protectedPath(request.nextUrl.pathname) || (result.failed && request.nextUrl.pathname !== '/sign-in'))) {
      response = endedSessionResponse(request, result.failed, setCookies);
      setCookies = [];
    } else if (result.failed && request.nextUrl.pathname === '/sign-in') {
      // Clear once on the landing page as well; no automatic sign-in is started.
      response = endedSessionResponse(request, true, setCookies);
      response.headers.set('location', new URL(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(validatedReturnTo(request.nextUrl.searchParams.get('returnTo')))}`, request.url).toString());
      setCookies = [];
    }
  }
  if (!exam && mode !== 'oidc' && !authProtocol && !request.headers.has('next-action')) {
    const { protectedPath } = await import('@/lib/auth/proxy-refresh');
    if (protectedPath(request.nextUrl.pathname)) {
      const actor = mode === 'development' ? await import('@/lib/auth/development-adapter') : undefined;
      if (!actor?.permittedActor(request.cookies.get(actor.DEVELOPMENT_COOKIE)?.value)) {
        const { endedSessionResponse } = await import('@/lib/auth/proxy-refresh');
        response = endedSessionResponse(request, false);
      }
    }
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const https = request.nextUrl.protocol === 'https:';
  const policy = buildContentSecurityPolicy({ nonce, development: process.env.NODE_ENV === 'development', https });
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', policy);
  response ??= NextResponse.next({ request: { headers: requestHeaders } });
  for (const cookie of setCookies) response.headers.append('set-cookie', cookie);
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', exam ? 'no-referrer' : 'strict-origin-when-cross-origin');
  if (exam) response.headers.set('X-Robots-Tag', 'noindex');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  response.headers.set('Cache-Control', exam ? 'no-store' : 'private, no-store');
  if (https) response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  return response;
}

export const config = { matcher: ['/((?!_next/static/|_next/image$|favicon\\.ico$).*)'] };
