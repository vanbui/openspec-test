'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { resolveRuntimeMode } from './runtime';
import { realmLogoutUrl, readOidcConfiguration } from './configuration';
import { isLmsCookie } from './cookies';

export type SignOutState = { error?: string };

export async function endSession(_previous: SignOutState = {}): Promise<SignOutState> {
  const mode = resolveRuntimeMode(process.env);
  let destination = '/sign-in';
  try {
    if (mode === 'oidc') {
      destination = realmLogoutUrl(readOidcConfiguration(process.env));
      await (await import('./oidc')).signOut({ redirect: false });
    } else if (mode !== 'development') {
      throw new Error('Session unavailable.');
    }
    // Auth.js handles session chunk deletion. Clear every remaining LMS transient too.
    const jar = await cookies();
    for (const cookie of jar.getAll()) {
      if (isLmsCookie(cookie.name) || cookie.name === 'lms-development-actor') {
        jar.set(cookie.name, '', { httpOnly: true, secure: cookie.name.startsWith('__') || process.env.LMS_AUTH_URL?.startsWith('https:') === true, sameSite: 'lax', path: '/', expires: new Date(0), maxAge: 0 });
      }
    }
  } catch {
    return { error: 'We couldn’t finish signing you out. Please try again.' };
  }
  // No ID token hint is sent through the browser. The realm may require confirmation.
  redirect(destination);
}
