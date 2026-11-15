'use server';
import { redirect } from 'next/navigation';
import { resolveRuntimeMode } from '@/lib/auth/runtime';
import { validatedReturnTo } from '@/lib/auth/return-to';

export type HandoffState = { error?: string };

export async function beginSignIn(_previous: HandoffState, data: FormData): Promise<HandoffState> {
  const returnTo = validatedReturnTo(typeof data.get('returnTo') === 'string' ? String(data.get('returnTo')) : null);
  if (resolveRuntimeMode(process.env) !== 'oidc') return { error: 'We couldn’t open sign-in. Please try again.' };
  // Auth.js returns the destination so redirect control flow is outside error handling.
  let destination: string;
  try {
    destination = await (await import('@/lib/auth/oidc')).signIn('keycloak', { redirect: false, redirectTo: returnTo });
  } catch { return { error: 'We couldn’t open sign-in. Please try again.' }; }
  redirect(destination);
}

export async function chooseDevelopmentActor(data: FormData) {
  await (await import('@/lib/auth/development-adapter')).setDevelopmentActor(data.get('actor'));
  redirect(validatedReturnTo(String(data.get('returnTo') ?? '')));
}
