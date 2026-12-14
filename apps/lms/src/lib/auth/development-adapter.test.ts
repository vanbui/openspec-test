// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
vi.mock('server-only', () => ({}));
const jar = vi.hoisted(() => ({ values: [] as { name: string; value: string }[], set: vi.fn(), get: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ ...jar, getAll: () => jar.values }) }));
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); } }));
const oidcSignOut = vi.hoisted(() => vi.fn());
const oidcSignIn = vi.hoisted(() => vi.fn());
vi.mock('./oidc', () => ({ signOut: oidcSignOut, signIn: oidcSignIn }));
import { resolveRuntimeMode } from './runtime';
import { isAttestedRuntime } from '@/lib/testing/runtime-attestation';
import { actors } from '@/lib/testing/actors';
import { permittedActor, setDevelopmentActor } from './development-adapter';
import { endSession } from './actions';
import { currentRequestCredentials, createLmsServerClient } from '@/lib/api/server-client';
import { beginSignIn } from '@/app/sign-in/actions';

const cleanups: string[] = [];
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); jar.values = []; for (const path of cleanups.splice(0)) rmSync(path, { recursive: true, force: true }); });
function evidence() {
  // The attestation trusts only an app-local temporary directory (as the browser harness sets); do not depend on the
  // caller's shell. os.tmpdir() reads TMPDIR on POSIX but TEMP, then TMP, on Windows, so set all three.
  const local = resolve(process.cwd(), '.tmp', 'unit-tmp');
  mkdirSync(local, { recursive: true });
  for (const name of ['TMPDIR', 'TEMP', 'TMP']) vi.stubEnv(name, local);
  const parent = resolve(tmpdir(), 'csrm-playwright-e2e');
  mkdirSync(parent, { recursive: true });
  const root = mkdtempSync(join(parent, 'lms-unit-'));
  cleanups.push(root);
  const file = join(root, 'attestation.json');
  const nonce = randomUUID();
  writeFileSync(file, JSON.stringify({ nonce, createdAt: new Date().toISOString() }), { mode: 0o600 });
  const env: NodeJS.ProcessEnv = { NODE_ENV: 'production', LMS_ENVIRONMENT: 'development', LMS_DEV_IDENTITY: 'true', CSRM_E2E_RUNTIME_ROOT: root, CSRM_E2E_RUNTIME_ATTESTATION_PATH: file, CSRM_E2E_RUNTIME_NONCE: nonce };
  return { env, file, root, nonce };
}

describe('isolated development identities', () => {
  it('requires explicit mode and rejects mixed mode and compilation spoofing', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'development', LMS_DEV_IDENTITY: 'true', LMS_ENVIRONMENT: 'development' };
    expect(resolveRuntimeMode(env, 'development')).toBe('development');
    expect(resolveRuntimeMode(env, 'production')).toBe('unavailable');
    expect(resolveRuntimeMode({ ...env, LMS_AUTH_OIDC_ENABLED: 'true' }, 'development')).toBe('unavailable');
    expect(resolveRuntimeMode({ NODE_ENV: 'production', LMS_DEV_IDENTITY: 'true' }, 'production')).toBe('unavailable');
    expect(resolveRuntimeMode({ NODE_ENV: 'development' }, 'development')).toBe('unavailable');
    expect(() => resolveRuntimeMode({ ...env, LMS_DEV_IDENTITY: 'typo' }, 'development')).toThrow('flag');
  });
  it('accepts only fresh matching contained evidence and refuses malformed/forged/outside/symlink evidence', () => {
    const { env, file, nonce, root } = evidence();
    expect(isAttestedRuntime(env)).toBe(true);
    expect(resolveRuntimeMode(env, 'production')).toBe('development');
    expect(resolveRuntimeMode({ ...env, NODE_ENV: 'development' }, 'production')).toBe('unavailable');
    expect(isAttestedRuntime({ ...env, CSRM_E2E_RUNTIME_NONCE: randomUUID() })).toBe(false);
    for (const content of ['broken', JSON.stringify({ nonce, createdAt: new Date(Date.now() - 3600001).toISOString() }), JSON.stringify({ nonce, createdAt: new Date(Date.now() + 60000).toISOString() })]) {
      writeFileSync(file, content);
      expect(isAttestedRuntime(env)).toBe(false);
    }
    expect(isAttestedRuntime({ ...env, CSRM_E2E_RUNTIME_ROOT: resolve(root, '..', '..') })).toBe(false);
    const link = join(root, 'link.json');
    try { symlinkSync(file, link); } catch (error) {
      // Windows refuses symbolic links without elevation or Developer Mode; the refusal case cannot be set up there.
      if (process.platform === 'win32' && (error as NodeJS.ErrnoException).code === 'EPERM') return;
      throw error;
    }
    expect(isAttestedRuntime({ ...env, CSRM_E2E_RUNTIME_ATTESTATION_PATH: link })).toBe(false);
  });
  it('limits actors to fixed people and attested isolated fixtures', async () => {
    vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('LMS_DEV_IDENTITY', 'true'); vi.stubEnv('LMS_ENVIRONMENT', 'development');
    // The four D-27 people, the five Phase 20 personas (decision 8), the two Phase 21 Administrators and two isolated fixtures.
    expect(actors).toHaveLength(13);
    expect(permittedActor('lms-admin-two')?.email).toBe('lms.admin.two@idambox.com');
    expect(permittedActor('student-one')?.email).toBe('lms.student.one@idambox.com');
    expect(permittedActor('parent')?.email).toBe('lms.parent@idambox.com');
    expect(permittedActor('no-enrolment')).toBeUndefined();
    expect(permittedActor('arbitrary')).toBeUndefined();
    await expect(setDevelopmentActor('arbitrary')).rejects.toThrow('unavailable');
    await setDevelopmentActor('student-two');
    expect(jar.set).toHaveBeenCalledWith('lms-development-actor', 'student-two', expect.objectContaining({ httpOnly: true, maxAge: 28800 }));
    jar.get.mockReturnValue({ value: 'student-two' });
    expect(await currentRequestCredentials()).toEqual({ 'x-lms-dev-identity': 'lms.student.two@idambox.com' });
    vi.stubEnv('LMS_AUTH_OIDC_ENABLED', 'true');
    expect(await currentRequestCredentials()).toBeUndefined();
  });
  it('permits additional fixture actors only in the isolated attested production run', () => {
    const { env } = evidence();
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    expect(permittedActor('no-enrolment')?.isolated).toBe(true);
    expect(permittedActor('tutor-student')?.isolated).toBe(true);
    vi.stubEnv('CSRM_E2E_RUNTIME_NONCE', randomUUID());
    expect(permittedActor('no-enrolment')).toBeUndefined();
  });
  it('hands off only a safe return and reports recoverable errors without private details', async () => {
    vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('LMS_AUTH_OIDC_ENABLED', 'true'); vi.stubEnv('LMS_DEV_IDENTITY', 'false');
    const data = new FormData(); data.set('returnTo', '//evil.test');
    oidcSignIn.mockResolvedValueOnce('http://localhost:3901/realm/authorize');
    await expect(beginSignIn({}, data)).rejects.toThrow('REDIRECT:http://localhost:3901/realm/authorize');
    expect(oidcSignIn).toHaveBeenCalledWith('keycloak', { redirect: false, redirectTo: '/dashboard' });
    oidcSignIn.mockRejectedValueOnce(new Error('private-token-body'));
    expect(await beginSignIn({}, data)).toEqual({ error: 'We couldn’t open sign-in. Please try again.' });
  });
  it('refuses mixed injected headers before transport and preserves authenticated Strapi refusal', async () => {
    const fetch = vi.fn(async () => Response.json({ error: { status: 403 } }, { status: 403 }));
    const mixed = createLmsServerClient({ baseUrl: 'http://localhost:1337/api', getCredentials: async () => ({ authorization: 'Bearer fixture', 'x-lms-dev-identity': 'lms.student.one@idambox.com' }), fetch });
    await expect(mixed.GET('/v1/lms/me/profile')).rejects.toThrow('credentials');
    expect(fetch).not.toHaveBeenCalled();
    const authenticated = createLmsServerClient({ baseUrl: 'http://localhost:1337/api', getCredentials: async () => ({ authorization: 'Bearer fixture' }), fetch });
    const result = await authenticated.GET('/v1/lms/me/profile');
    expect(result.response.status).toBe(403);
    expect(result.data).toBeUndefined();
  });
  it('clears LMS chunks/transients before token-free realm logout and leaves CSRM alone', async () => {
    vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('LMS_AUTH_OIDC_ENABLED', 'true');
    vi.stubEnv('LMS_DEV_IDENTITY', 'false');
    vi.stubEnv('LMS_AUTH_URL', 'http://localhost:3001'); vi.stubEnv('LMS_AUTH_KEYCLOAK_ID', 'idambox-lms');
    vi.stubEnv('LMS_AUTH_KEYCLOAK_ISSUER', 'http://localhost:3901/realm');
    vi.stubEnv('LMS_AUTH_SECRET', 'in-memory-fixture-secret-at-least-32'); vi.stubEnv('LMS_AUTH_KEYCLOAK_SECRET', 'fixture');
    jar.values = ['lms.authjs.session-token.0', 'lms.authjs.session-token.1', 'lms.authjs.state', 'authjs.session-token'].map((name) => ({ name, value: 'fixture' }));
    await expect(endSession()).rejects.toThrow('REDIRECT:http://localhost:3901/realm/protocol/openid-connect/logout?client_id=idambox-lms&post_logout_redirect_uri=http%3A%2F%2Flocalhost%3A3001');
    expect(oidcSignOut).toHaveBeenCalledWith({ redirect: false });
    expect(jar.set).toHaveBeenCalledTimes(3);
    expect(jar.set.mock.calls.every(([name]) => name.startsWith('lms.'))).toBe(true);
    oidcSignOut.mockRejectedValueOnce(new Error('private failure'));
    expect(await endSession()).toEqual({ error: 'We couldn’t finish signing you out. Please try again.' });
  });
});
