import type { NextAuthConfig } from 'next-auth';

/** Pinned Auth.js cookie defaults with only the application namespace changed. */
export function lmsCookies(secure: boolean) {
  const options = { httpOnly: true, sameSite: 'lax' as const, path: '/', secure };
  const prefix = secure ? '__Secure-' : '';
  return {
    sessionToken: { name: `${prefix}lms.authjs.session-token`, options },
    callbackUrl: { name: `${prefix}lms.authjs.callback-url`, options },
    csrfToken: { name: `${secure ? '__Host-' : ''}lms.authjs.csrf-token`, options },
    pkceCodeVerifier: { name: `${prefix}lms.authjs.pkce.code_verifier`, options: { ...options, maxAge: 900 } },
    state: { name: `${prefix}lms.authjs.state`, options: { ...options, maxAge: 900 } },
    nonce: { name: `${prefix}lms.authjs.nonce`, options },
    webauthnChallenge: { name: `${prefix}lms.authjs.challenge`, options: { ...options, maxAge: 900 } },
  } satisfies NextAuthConfig['cookies'];
}

export function isLmsCookie(name: string): boolean {
  return Object.values(lmsCookies(false)).concat(Object.values(lmsCookies(true))).some((cookie) =>
    name === cookie.name || (name.startsWith(`${cookie.name}.`) && /^\d+$/.test(name.slice(cookie.name.length + 1))));
}
