import { createServer, type Server, type ServerResponse } from 'node:http';
import { test } from '@playwright/test';
import { encode, decode } from 'next-auth/jwt';
import type { BrowserContext, Page } from '@playwright/test';
import { actors } from '../src/lib/testing/actors';

/**
 * Isolated LMS API stand-in for the OIDC journeys. It admits only bearer tokens that the local
 * protocol fixture issued to the LMS client (resolved through its introspection control), so
 * every scoping decision below is keyed on the signed-in person, never on a header the browser
 * could send. It never contacts a realm, Strapi or any shared service.
 */
export const journeyEnabled = process.env.LMS_E2E_AUTH_MODE === 'oidc' && process.env.LMS_E2E_JOURNEY_FIXTURE === '1';
export const protocolBase = 'http://127.0.0.1:3901';
export const sessionName = 'lms.authjs.session-token';

/** Fixed seed: class identifiers, names and the clock that dated fixture data would use. */
export const seed = {
  clock: '2026-01-05T09:00:00.000Z',
  classA: 'a'.repeat(24),
  classB: 'b'.repeat(24),
  names: { ['a'.repeat(24)]: 'Year 5 Mathematics A', ['b'.repeat(24)]: 'Year 6 English B' } as Record<string, string>,
} as const;

type ActorId = (typeof actors)[number]['id'];
/** Student enrolments and Tutor links per fixed person; a Tutor holds no Student membership. */
const scope: Record<ActorId, { student: string[]; tutor: string[] }> = {
  'student-one': { student: [seed.classA], tutor: [] },
  'student-two': { student: [seed.classB], tutor: [] },
  tutor: { student: [], tutor: [seed.classA] },
  'tutor-analyst': { student: [], tutor: [seed.classB] },
  'no-enrolment': { student: [], tutor: [] },
  'tutor-student': { student: [seed.classB], tutor: [seed.classA] },
  // lms-phase-20-personas: the stand-in gives them no class of their own unless a spec serves one.
  'student-year2': { student: [], tutor: [] },
  'student-year11': { student: [], tutor: [] },
  'tutor-two': { student: [], tutor: [] },
  parent: { student: [], tutor: [] },
  'student-new': { student: [], tutor: [] },
  // 21-07 Admin personas: Administrator Two also tutors Class B (and is a Parent); neither holds Student membership.
  'lms-admin-one': { student: [], tutor: [] },
  'lms-admin-two': { student: [], tutor: [seed.classB] },
};

/** Private values a foreign or refused read must never surface in a page. */
export const secrets = ['roster secret', 'guardian secret', 'private material'];

export type ApiState = {
  requests: { path: string; method: string; actor: string | undefined; bearer: string | undefined; bridge: boolean }[];
  disabled: Set<string>;
  appDisabled: boolean;
};

export const state: ApiState = { requests: [], disabled: new Set(), appDisabled: false };

async function introspect(token: string): Promise<string | undefined> {
  const response = await fetch(`${protocolBase}/control/introspect`, { method: 'POST', body: token });
  const body = await response.json() as { active: boolean; actor?: string; aud?: string };
  return body.active && body.aud === 'idambox-lms' ? body.actor : undefined;
}

function classRow(documentId: string, actor: ActorId) {
  return {
    documentId,
    className: seed.names[documentId],
    classDayTime: 'Monday afternoon',
    // Ids match the Student practice stand-in (practiceSubjectA/B, progressLevel) so practice choices verify (16-11).
    subjectLevel: documentId === seed.classA
      ? { documentId: 'l'.repeat(24), displayName: 'Mathematics · Year 5', subject: { documentId: 'j'.repeat(24), name: 'Mathematics' }, level: { documentId: 'm'.repeat(24), name: 'Year 5', value: 5 } }
      : { documentId: 'g'.repeat(24), displayName: 'English · Year 6', subject: { documentId: 'k'.repeat(24), name: 'English' }, level: { documentId: 'e'.repeat(24), name: 'Year 6', value: 6 } },
    academicPeriod: { name: 'Term 1' },
    description: `Class notes for ${seed.names[documentId]}`,
    zoomLink: `https://meeting.example.test/${documentId === seed.classA ? 'a' : 'b'}`,
    // Served to a Tutor in the approved projection, but never rendered by the shell.
    students: [{ displayName: `roster secret ${actor}` }],
  };
}

export type JourneyExtension = (context: { actor: string; url: URL; request: import('node:http').IncomingMessage; response: ServerResponse; json: (data: unknown, status?: number) => void }) => boolean | Promise<boolean>;

export function startApiFixture(extension?: JourneyExtension): Promise<Server> {
  const base = new URL(process.env.LMS_API_BASE_URL ?? '');
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || !base.port || ['3001', '3901'].includes(base.port) || base.pathname !== '/api') {
    throw new Error('Journey fixture requires an isolated loopback API base.');
  }
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Content-Type', 'application/json');
    const json = (data: unknown, status = 200) => { response.writeHead(status); response.end(JSON.stringify(data)); };
    const authorization = request.headers.authorization;
    const bearer = typeof authorization === 'string' && authorization.startsWith('Bearer ') ? authorization.slice(7) : undefined;
    const actor = bearer ? await introspect(bearer) as ActorId | undefined : undefined;
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    state.requests.push({ path: url.pathname + url.search, method: request.method ?? 'GET', actor, bearer, bridge: request.headers['x-lms-dev-identity'] !== undefined });
    // ADR 0004: presented credentials that do not resolve are refused, as are disabled people and a disabled application.
    if (!actor || state.appDisabled || state.disabled.has(actor)) return json({ error: { status: 403, message: 'Forbidden' } }, 403);
    if (extension && await extension({ actor, url, request, response, json })) return;
    const person = actors.find(value => value.id === actor)!;
    const own = scope[actor];
    const visible = [...new Set([...own.student, ...own.tutor])];
    if (url.pathname === '/api/v1/me/access' && url.searchParams.get('application') === 'lms') {
      return json({ data: {
        displayName: person.name,
        functions: [
          { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' },
          { name: 'My Classes', menuPath: 'Classes:My Classes' },
          { name: 'Profile', menuPath: 'Profile:Profile' },
        ],
        operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/me/profile', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules'],
      } });
    }
    if (url.pathname === '/api/v1/lms/me/membership') return json({ data: { hasStudentEnrolment: own.student.length > 0 } });
    if (url.pathname === '/api/v1/lms/me/profile') {
      return own.student.length > 0 ? json({ data: { contactPhone: '0400000000', points: 12, guardianName: 'guardian secret' } }) : json({ error: { status: 404 } }, 404);
    }
    if (url.pathname === '/api/v1/lms/classes') {
      const page = Number(url.searchParams.get('page') ?? 1);
      const pageSize = Number(url.searchParams.get('pageSize') ?? 25);
      const data = visible.slice((page - 1) * pageSize, page * pageSize).map(id => classRow(id, actor));
      return json({ data, meta: { pagination: { page, pageSize, pageCount: Math.ceil(visible.length / pageSize), total: visible.length } } });
    }
    if (url.pathname.startsWith('/api/v1/lms/classes/')) {
      const target = url.pathname.split('/').pop() ?? '';
      // A foreign or unknown class is indistinguishable: the same 404 without the record.
      return visible.includes(target) ? json({ data: classRow(target, actor) }) : json({ error: { status: 404, message: 'Not Found' } }, 404);
    }
    if (url.pathname === '/api/v1/lms/modules') {
      const target = url.searchParams.get('classId') ?? '';
      if (!visible.includes(target)) return json({ error: { status: 404, message: 'Not Found' } }, 404);
      return json({ data: [{ documentId: 'm'.repeat(24), title: `${seed.names[target]} module`, description: 'Module summary', moduleType: 'LESSON', materials: [{ title: 'private material' }] }], meta: { pagination: { page: Number(url.searchParams.get('page') ?? 1), pageSize: Number(url.searchParams.get('pageSize') ?? 25), pageCount: 1, total: 1 } } });
    }
    return json({ error: { status: 404 } }, 404);
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(Number(base.port), base.hostname, () => resolve(server)); });
}

/** Registers the API fixture for one spec file and resets its per-test state. */
export function useApiFixture() {
  let server: Server | undefined;
  test.beforeAll(async () => { if (journeyEnabled) server = await startApiFixture(); });
  test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });
  test.beforeEach(async ({ request }) => {
    state.requests = []; state.disabled.clear(); state.appDisabled = false;
    if (journeyEnabled) await request.post(`${protocolBase}/control/refresh?fail=no`);
  });
}

export const actorName = (id: ActorId) => actors.find(actor => actor.id === id)!.name;
export const actorEmail = (id: ActorId) => actors.find(actor => actor.id === id)!.email;

/** Real authorization-code sign-in through the local protocol fixture's chooser. */
export async function signIn(page: Page, actor: ActorId, returnTo = '/dashboard') {
  await page.goto(`/sign-in?returnTo=${encodeURIComponent(returnTo)}`);
  await page.getByRole('button', { name: 'Continue to sign in', exact: true }).click();
  if (actors.findIndex(value => value.id === actor) < 4) {
    await page.getByRole('link', { name: actorName(actor), exact: true }).click();
  } else {
    // Isolated fixtures are not listed on the chooser; select them by the fixture's actor parameter.
    await page.getByRole('heading', { name: 'Isolated sign-in fixture' }).waitFor();
    const chooser = new URL(page.url()); chooser.searchParams.set('actor', actor);
    await page.goto(chooser.toString());
  }
  await page.waitForURL(url => url.pathname === returnTo);
}

export async function privateSession(context: BrowserContext) {
  const cookies = (await context.cookies()).filter(cookie => cookie.name === sessionName || cookie.name.startsWith(`${sessionName}.`))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (cookies.length === 0) return null;
  return decode({ token: cookies.map(cookie => cookie.value).join(''), secret: process.env.LMS_AUTH_SECRET!, salt: sessionName });
}

export async function replaceSession(context: BrowserContext, token: Record<string, unknown>) {
  await context.clearCookies({ name: new RegExp(`^${sessionName.replaceAll('.', '\\.')}`) });
  const value = await encode({ token, secret: process.env.LMS_AUTH_SECRET!, salt: sessionName, maxAge: 28800 });
  const chunks = value.match(/.{1,3936}/g)!;
  await context.addCookies(chunks.map((chunk, index) => ({ name: chunks.length === 1 ? sessionName : `${sessionName}.${index}`, value: chunk, url: 'http://localhost:3001', httpOnly: true, sameSite: 'Lax' as const })));
}

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;
export async function openNavigation(page: Page) {
  if (isMobile(page)) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  return page.getByRole('navigation', { name: 'Main navigation' });
}
