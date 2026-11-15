import 'server-only';
import { cookies } from 'next/headers';
import { resolveRuntimeMode } from './runtime';
import { parseActor } from '@/lib/testing/actors';
import { isAttestedRuntime } from '@/lib/testing/runtime-attestation';

export const DEVELOPMENT_COOKIE = 'lms-development-actor';

export function permittedActor(value: unknown, env = process.env) {
  if (resolveRuntimeMode(env) !== 'development') return undefined;
  const actor = parseActor(value);
  return actor && (!actor.isolated || isAttestedRuntime(env)) ? actor : undefined;
}

export async function currentDevelopmentActor() {
  return permittedActor((await cookies()).get(DEVELOPMENT_COOKIE)?.value);
}

export async function developmentSession() {
  const actor = await currentDevelopmentActor();
  return actor ? { displayName: actor.name, email: actor.email } : null;
}

export async function setDevelopmentActor(value: unknown) {
  const actor = permittedActor(value);
  if (!actor) throw new Error('Development identity is unavailable.');
  (await cookies()).set(DEVELOPMENT_COOKIE, actor.id, { httpOnly: true, secure: process.env.LMS_AUTH_URL?.startsWith('https:') ?? false, sameSite: 'lax', path: '/', maxAge: 28800 });
}
