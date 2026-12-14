import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { Server } from 'node:http';
import type { components } from '../src/lib/api/generated/schema';
import { journeyEnabled, startApiFixture, signIn, openNavigation, state, protocolBase, seed } from './fixtures';

// Synthetic contract fixture evidence; this journey does not exercise a real backend.
let server: Server | undefined;
const submissionId = 's'.repeat(24), criterionId = 'c'.repeat(24);
const manualPath = `/marking/${submissionId}`;
const manualRow = () => ({ documentId: submissionId, submissionText: 'Synthetic essay. '.repeat(400), submissionStatus: 'SUBMITTED' as const,
  updatedAt: '2026-11-13T01:00:00.000Z', published: false,
  student: { documentId: 'p'.repeat(24), displayName: 'Synthetic Learner' },
  writingHomework: { documentId: 'h'.repeat(24), title: 'Manual story review', promptText: 'Tell a story with $x = 0$.',
    criteria: [{ documentId: criterionId, name: 'Ideas', description: 'Explain the ideas. '.repeat(30), tiers: [{ points: 0, description: 'Beginning ideas' }, { points: 2, description: 'Clear ideas' }] }] } });
let manualMode: 'normal' | 'owner' | 'malformed' | 'failure' | 'expired' | 'refused' | 'pending' | 'conflict' = 'normal';
let saved: components['schemas']['LmsWritingSubmissionTutorSafe'] = manualRow();
let lifecycleMode: 'normal' | 'lost' | 'pending' = 'normal';
let releaseSave: (() => void) | undefined;

let queueScenario: 'normal' | 'zero' | 'refused' | 'expired' | 'malformed' | 'failure' | 'no-classes' = 'normal';
let holdQueue = false;
let releaseQueue: (() => void) | undefined;
const queueQueries: string[] = [];
let scenario: 'normal' | 'zero' | 'refused' | 'malformed' | 'failure' = 'normal';
// Suggestions: a deterministic lifecycle advanced by each latest-status read (queued → in progress → completed).
type FixtureJob = components['schemas']['LmsRequestWritingFeedbackResponse']['data'];
let feedbackJob: FixtureJob | null = null;
let feedbackMode: 'normal' | 'unavailable' = 'normal';
let feedbackRequests = 0, statusReads = 0, markingWrites = 0;
const feedbackPath = `/api/v1/lms/writing_submissions/${submissionId}/ai_feedback_jobs`;
test.beforeAll(async () => {
  if (!journeyEnabled) return;
  server = await startApiFixture(async ({ actor, url, json, request }) => {
    if (url.pathname === '/api/v1/me/access') {
      const tutor = actor === 'tutor';
      json({ data: {
        displayName: tutor ? 'Synthetic Tutor' : 'Synthetic Student',
        functions: [{ name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'Profile', menuPath: 'Profile:Profile' }, ...(!tutor ? [{ name: 'Homework', menuPath: 'Homework:Homework' }] : []), ...(tutor ? [{ name: 'Classes', menuPath: 'Classes:My Classes' }, { name: 'Marking', menuPath: 'Marking:Marking' }, { name: 'Workspace', menuPath: 'Marking:Marking Workspace' }] : [])],
        operations: ['GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/me/profile', ...(tutor ? ['GET:/api/v1/lms/classes', 'GET:/api/v1/lms/writing_submissions', 'GET:/api/v1/lms/writing_submissions/counts', 'GET:/api/v1/lms/writing_submissions/{submissionId}', 'PUT:/api/v1/lms/writing_submissions/{submissionId}/marking', 'POST:/api/v1/lms/writing_submissions/{submissionId}/publish', 'POST:/api/v1/lms/writing_submissions/{submissionId}/reset', 'POST:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs', 'GET:/api/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs/latest'] : ['GET:/api/v1/lms/writing_homeworks', 'GET:/api/v1/lms/writing_homeworks/{homeworkId}', 'GET:/api/v1/lms/writing_submissions/{submissionId}'])],
      } }); return true;
    }
    if (url.pathname === '/api/v1/lms/classes' && actor === 'tutor') {
      const data = queueScenario === 'no-classes' ? [] : [seed.classA, seed.classB].map(documentId => ({ documentId, className: seed.names[documentId] }));
      const pageSize = Number(url.searchParams.get('pageSize') ?? 100);
      json({ data, meta: { pagination: { page: 1, pageSize, pageCount: data.length ? 1 : 0, total: data.length } } }); return true;
    }
    if (url.pathname === '/api/v1/lms/writing_submissions') {
      queueQueries.push(url.search);
      if (actor !== 'tutor' || queueScenario === 'refused') { json({ error: { status: 403 } }, 403); return true; }
      if (queueScenario === 'expired') { json({ error: { status: 401 } }, 401); return true; }
      if (queueScenario === 'failure') { json({ error: { status: 503 } }, 503); return true; }
      const classId = url.searchParams.get('classId');
      // lms-phase-17-tutor-workspace item 3: the queue views, filters and sort the web may send.
      const view = url.searchParams.get('queue');
      if (!['to-mark', 'ready-to-publish', 'published'].includes(view ?? '') || [...url.searchParams.keys()].some(key => !['queue', 'page', 'pageSize', 'classId', 'sort', 'homeworkId', 'studentId'].includes(key)) || [...url.searchParams.keys()].some(key => url.searchParams.getAll(key).length !== 1)) { json({ error: { status: 400 } }, 400); return true; }
      if (holdQueue && classId === seed.classA) await new Promise<void>(resolve => { releaseQueue = resolve; });
      const page = Number(url.searchParams.get('page')), pageSize = Number(url.searchParams.get('pageSize'));
      const total = scenario === 'zero' || queueScenario === 'zero' || queueScenario === 'no-classes' || (classId && ![seed.classA, seed.classB].includes(classId)) ? 0 : classId === seed.classB ? 1 : 26;
      const rows = Array.from({ length: total }, (_, index) => ({ ...manualRow(),
        documentId: total === 1 || index === 25 ? submissionId : `q${index.toString(36).padStart(23, '0')}`,
        student: { documentId: 'p'.repeat(24), displayName: 'Synthetic Learner with a long supplied name '.repeat(4) },
        writingHomework: { ...manualRow().writingHomework, title: classId === seed.classB ? 'Class B story review' : 'Manual story review' },
        submittedAt: '2026-11-13T00:00:00Z', markedAt: view === 'ready-to-publish' ? '2026-11-13T01:00:00Z' : undefined,
        lmsClass: { documentId: classId === seed.classB ? seed.classB : seed.classA, name: seed.names[classId === seed.classB ? seed.classB : seed.classA] },
      }));
      json(queueScenario === 'malformed' ? { data: rows } : { data: rows.slice((page - 1) * pageSize, page * pageSize), meta: { pagination: { page, pageSize, total, pageCount: Math.ceil(total / pageSize) } } }); return true;
    }
    if (/^\/api\/v1\/lms\/writing_submissions\/q[a-z0-9]{23}$/.test(url.pathname)) {
      if (actor !== 'tutor') { json({ error: { status: 403 } }, 403); return true; }
      json({ data: { ...manualRow(), documentId: url.pathname.split('/').at(-1) } }); return true;
    }
    if (url.pathname === `/api/v1/lms/writing_submissions/${submissionId}`) {
      if (actor === 'student-one') {
        json({ data: { documentId: submissionId, submissionText: saved.submissionText, submissionStatus: 'SUBMITTED', writingHomework: manualRow().writingHomework,
          ...(saved.published && saved.releasedAt ? { releasedAt: saved.releasedAt, tutorFeedback: saved.tutorFeedback, tutorCorrection: saved.tutorCorrection, tutorRubric: saved.tutorRubric, finalScore: saved.finalScore, markedAt: saved.markedAt } : {}) } }); return true;
      }
      if (actor !== 'tutor') { json({ error: { status: 403 } }, 403); return true; }
      if (manualMode === 'owner') {
        const { student: _student, published: _published, ...owner } = manualRow();
        json({ data: owner }); return true;
      }
      if (manualMode === 'malformed') { json({ data: { ...saved, unexpected: 'private field' } }); return true; }
      json({ data: saved }); return true;
    }
    if (url.pathname === `/api/v1/lms/writing_homeworks/${'h'.repeat(24)}`) { json({ data: { ...manualRow().writingHomework, ...(actor === 'student-one' ? { submissions: [{ documentId: submissionId }] } : {}) } }); return true; }
    if (url.pathname.endsWith(`/${submissionId}/publish`) || url.pathname.endsWith(`/${submissionId}/reset`)) {
      if (actor !== 'tutor' || manualMode === 'refused') { json({ error: { status: 403 } }, 403); return true; }
      if (manualMode === 'failure') { json({ error: { status: 503 } }, 503); return true; }
      let raw = ''; for await (const chunk of request) raw += chunk.toString();
      const body = JSON.parse(raw) as { data: { expectedUpdatedAt: string } };
      if (body.data.expectedUpdatedAt !== saved.updatedAt) { json({ error: { status: 409 } }, 409); return true; }
      if (lifecycleMode === 'pending') await new Promise<void>(resolve => { releaseSave = resolve; });
      const revision = new Date(Date.parse(saved.updatedAt!) + 1000).toISOString();
      if (url.pathname.endsWith('/publish')) saved = { ...saved, published: true, releasedAt: revision, updatedAt: revision };
      else saved = { ...manualRow(), updatedAt: revision };
      if (lifecycleMode === 'lost') json({ error: { status: 503 } }, 503);
      else json({ data: saved });
      return true;
    }
    if (url.pathname === feedbackPath || url.pathname === `${feedbackPath}/latest`) {
      if (actor !== 'tutor') { json({ error: { status: 403 } }, 403); return true; }
      if (url.pathname.endsWith('/latest')) {
        statusReads++;
        if (feedbackJob?.status === 'pending') feedbackJob = { ...feedbackJob, status: 'processing' };
        else if (feedbackJob?.status === 'processing') {
          const revision = new Date(Date.parse(saved.updatedAt!) + 1000).toISOString();
          feedbackJob = { ...feedbackJob, status: 'completed', completedAt: revision };
          saved = { ...saved, updatedAt: revision, aiDraftFeedback: 'Suggested feedback: a clear problem and a kind ending.',
            aiDraftCorrection: 'Suggested correction of the synthetic essay.', aiDraftRubric: [{ criterionId, points: 2 }] } as unknown as typeof saved;
        }
        json({ data: feedbackJob }); return true;
      }
      feedbackRequests++;
      if (feedbackMode === 'unavailable') { json({ error: { status: 503, name: 'ServiceUnavailableError', message: 'Writing feedback is unavailable.' } }, 503); return true; }
      if (feedbackJob) { json({ data: feedbackJob }); return true; }
      feedbackJob = { documentId: 'j'.repeat(24), status: 'pending', createdAt: new Date().toISOString(), completedAt: null };
      json({ data: feedbackJob }, 202); return true;
    }
    if (url.pathname === `/api/v1/lms/writing_submissions/${submissionId}/marking`) {
      markingWrites++;
      if (actor !== 'tutor' || manualMode === 'refused') { json({ error: { status: 403 } }, 403); return true; }
      if (manualMode === 'expired') { json({ error: { status: 401 } }, 401); return true; }
      if (manualMode === 'failure') { json({ error: { status: 503 } }, 503); return true; }
      if (manualMode === 'conflict') { saved = { ...saved, tutorFeedback: 'Other Tutor feedback', updatedAt: new Date(Date.parse(saved.updatedAt!) + 1000).toISOString(), markedAt: saved.updatedAt }; json({ error: { status: 409 } }, 409); return true; }
      let raw = ''; for await (const chunk of request) raw += chunk.toString();
      const body = JSON.parse(raw) as components['schemas']['LmsUpdateWritingMarkingRequest'];
      if (body.data.expectedUpdatedAt !== saved.updatedAt) { json({ error: { status: 409 } }, 409); return true; }
      if (manualMode === 'pending') await new Promise<void>(resolve => { releaseSave = resolve; });
      const { expectedUpdatedAt: _revision, ...reviewed } = body.data;
      const revision = new Date(Date.parse(saved.updatedAt!) + 1000).toISOString();
      saved = { ...saved, ...reviewed, updatedAt: revision, markedAt: revision };
      json({ data: saved }); return true;
    }
    if (url.pathname !== '/api/v1/lms/writing_submissions/counts') return false;
    if (actor !== 'tutor' || scenario === 'refused' || (url.searchParams.has('classId') && ![seed.classA, seed.classB].includes(url.searchParams.get('classId')!))) { json({ error: { status: 403 } }, 403); return true; }
    if (scenario === 'failure') { json({ error: { status: 503 } }, 503); return true; }
    if (scenario === 'malformed') { json({ data: { submitted: 0 } }); return true; }
    const body = { data: scenario === 'zero' || queueScenario === 'zero' || queueScenario === 'no-classes' ? { submitted: 0, unreleased: 0, released: 0, toMark: 0, readyToPublish: 0 } : { submitted: 1203, unreleased: 1200, released: 3, toMark: 1150, readyToPublish: 50 } } satisfies components['schemas']['LmsGetWritingSubmissionCountsResponse'];
    json(body); return true;
  });
});
test.afterEach(() => { releaseSave?.(); releaseQueue?.(); });
test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });
test.beforeEach(async ({ request }) => {
  test.skip(!journeyEnabled, 'Requires the isolated OIDC journey fixture.');
  queueScenario = 'normal'; holdQueue = false; releaseQueue = undefined; queueQueries.length = 0;
  scenario = 'normal'; manualMode = 'normal'; lifecycleMode = 'normal'; saved = manualRow();
  feedbackJob = null; feedbackMode = 'normal'; feedbackRequests = 0; statusReads = 0; markingWrites = 0; releaseSave = undefined; state.requests = []; state.disabled.clear(); state.appDisabled = false;
  await request.post(`${protocolBase}/control/refresh?fail=no`);
});

test('SC1/SC2: the Tutor dashboard shows To mark per class, and the counts link to the queue', async ({ page }) => {
  await signIn(page, 'tutor', '/dashboard');
  // UI18-15: Home's section is Marking, with To mark per class under By class.
  await expect(page.getByRole('heading', { name: 'Marking', exact: true })).toBeVisible();
  // The totals' "N to mark" figure links to the queue view; each class tile is "<class>: N to mark".
  const perClass = page.getByRole('link', { name: /: \d+ to mark$/ });
  expect(await perClass.count()).toBeGreaterThanOrEqual(1);
  await expect(perClass.first()).toHaveAttribute('href', /^\/marking\?classId=[a-z0-9]{24}$/);
  await page.goto('/marking');
  // UI17-09: each tile is the queue view it counts.
  const queue = page.getByRole('region', { name: 'Submission counts' }).getByRole('link', { name: /^To mark/ });
  await expect(queue).toHaveAttribute('href', /^\/marking/);
  await expect(queue).toHaveAttribute('aria-current', 'true');
  await expect(page.getByLabel('Class context')).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(/Saved state|Not provided/);
});
test('counts: Tutor without enrolment reaches labelled full aggregates through the protected RSC', async ({ page }) => {
  await signIn(page, 'tutor', '/marking');
  await expect(page.getByRole('heading', { name: 'Marking', exact: true })).toBeVisible();
  const counts = page.getByRole('region', { name: 'Submission counts' });
  for (const [label, value] of [['To mark', '1150'], ['Ready to publish', '50'], ['Published', '3']]) {
    await expect(counts.locator('li').filter({ has: page.getByText(label, { exact: true }) })).toContainText(value);
  }
  await expect(page.getByLabel('Class context')).toHaveValue('');
  await expect(page.getByText('26 submissions: to mark')).toBeVisible();
  const navigation = await openNavigation(page);
  await expect(navigation.getByRole('link', { name: 'Marking', exact: true })).toHaveAttribute('aria-current', 'page');
  const reads = state.requests.filter(request => request.path.includes('/writing_submissions'));
  expect(reads.length).toBeGreaterThan(0);
  // Recorded paths carry their query; list reads must also carry the approved queue opt-in.
  expect(reads.every(request => {
    const url = new URL(request.path, 'http://fixture.invalid');
    const allowed = url.pathname === '/api/v1/lms/writing_submissions/counts' || (url.pathname === '/api/v1/lms/writing_submissions' && ['to-mark', 'ready-to-publish', 'published'].includes(url.searchParams.get('queue') ?? ''));
    return allowed && request.method === 'GET' && request.actor === 'tutor' && Boolean(request.bearer) && !request.bridge;
  })).toBe(true);
  await expect(page.locator('body')).not.toContainText('submissionText');
});

test('counts: admitted zero stays distinct from unavailable', async ({ page }) => {
  scenario = 'zero'; await signIn(page, 'tutor', '/marking');
  await expect(page.getByRole('region', { name: 'Submission counts' }).locator('.tabular-nums')).toHaveText(['0', '0', '0']);
});
for (const failure of ['refused', 'malformed', 'failure'] as const) test(`counts: ${failure} never becomes zero`, async ({ page }) => {
  scenario = failure; await signIn(page, 'tutor', '/marking');
  const counts = page.getByRole('region', { name: 'Submission counts' });
  await expect(counts).toContainText(failure === 'refused' ? 'Marking unavailable.' : 'Submission counts unavailable.');
  await expect(counts.locator('.tabular-nums')).toHaveCount(0);
});
test('counts: Student birthright alone does not admit the route or transport', async ({ page }) => {
  await signIn(page, 'student-one', '/dashboard');
  // QA-06: the refused page answers 404 with the uniform message.
  expect((await page.goto('/marking'))?.status()).toBe(404);
  await expect(page.getByText("This page isn't available.", { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Awaiting publish' })).toHaveCount(0);
  expect(state.requests.filter(request => request.path.includes('/writing_submissions'))).toHaveLength(0);
  const navigation = await openNavigation(page);
  await expect(navigation.getByRole('link', { name: 'Marking', exact: true })).toHaveCount(0);
});



async function selectWorkspaceTab(page: import('@playwright/test').Page, name: 'Essay' | 'Marking' | 'AI') {
  if ((page.viewportSize()?.width ?? 1440) < 1280) {
    await page.getByRole('tab', { name, exact: true }).click();
  }
}

test('manual: save reviewed text and zero tier through the protected page with long reading content', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
  await expect(page.getByRole('heading', { name: 'Manual story review' })).toBeVisible();
  await selectWorkspaceTab(page, 'Essay');
  await expect(page.getByRole('region', { name: 'Writing prompt content' })).toContainText('Tell a story');
  await selectWorkspaceTab(page, 'Essay');
  await expect(page.getByRole('region', { name: 'Submitted writing' })).toContainText('Synthetic essay.');
  await selectWorkspaceTab(page, 'Marking');
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Reviewed feedback.');
  await page.getByRole('textbox', { name: 'Corrected writing for Student' }).fill('Reviewed correction.');
  await page.getByRole('radio', { name: /Beginning ideas/ }).check();
  await expect(page.getByText('Score: 0 out of 2', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByText('Ready to review and publish', { exact: true })).toBeVisible();
  expect(saved.finalScore).toBe(0); expect(saved.tutorFeedback).toBe('Reviewed feedback.');
  await selectWorkspaceTab(page, 'AI');
  await expect(page.getByRole('region', { name: 'AI suggestions' }).getByRole('status')).toHaveText('No AI suggestions requested.');
  expect(feedbackRequests).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('manual: pending acknowledgement preserves later typing and permits only one mutation', async ({ page }) => {
  manualMode = 'pending'; await signIn(page, 'tutor', manualPath);
  const feedback = page.getByRole('textbox', { name: 'Feedback for Student' });
  await feedback.fill('Sent draft'); await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect.poll(() => Boolean(releaseSave)).toBe(true);
  await feedback.fill('Later typing');
  releaseSave!();
  await expect(page.getByText('Not published · Changes not saved')).toBeVisible();
  await expect(feedback).toHaveValue('Later typing'); expect(saved.tutorFeedback).toBe('Sent draft');
  expect(state.requests.filter(r => r.method === 'PUT' && r.path.endsWith('/marking'))).toHaveLength(1);
});

test('manual: failed save retains text and requires comparison before retry', async ({ page }) => {
  manualMode = 'failure'; await signIn(page, 'tutor', manualPath);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Keep this memory draft');
  await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText('save outcome is uncertain');
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Keep this memory draft');
  await page.getByRole('button', { name: 'Compare latest marking' }).click();
  await page.getByRole('button', { name: 'Reapply my marking' }).click();
  manualMode = 'normal'; await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByText('Not published · Marking saved', { exact: true })).toBeVisible();
});

for (const mode of ['owner', 'malformed'] as const) test(`manual: ${mode} detail cannot enable editing`, async ({ page }) => {
  manualMode = mode; await signIn(page, 'tutor', manualPath);
  await expect(page.getByText(mode === 'owner' ? "This page isn't available." : 'Submission could not be loaded. Try again.')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  expect(state.requests.filter(r => r.method === 'PUT')).toHaveLength(0);
});

for (const mode of ['refused', 'expired'] as const) test(`manual: ${mode} save masks protected content and preserves recovery draft`, async ({ page }) => {
  manualMode = mode; await signIn(page, 'tutor', manualPath);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Memory recovery');
  await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Unsaved marking recovery' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Memory recovery');
  await expect(page.getByRole('region', { name: 'Submitted writing' })).toHaveCount(0);
});

async function saveComplete(page: import('@playwright/test').Page) {
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Reviewed release sentinel');
  await page.getByRole('textbox', { name: 'Corrected writing for Student' }).fill('Reviewed correction sentinel');
  await page.getByRole('radio', { name: /Beginning ideas/ }).check();
  await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByText('Ready to review and publish', { exact: true })).toBeVisible();
}
async function publishReviewed(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Review and publish' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('button', { name: 'Keep reviewing' })).toBeFocused();
  await expect(dialog).toContainText('Reviewed release sentinel');
  await expect(dialog).toContainText('Saved score: 0 out of 2');
  await dialog.getByRole('button', { name: 'Publish marking' }).click();
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly', '');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
}
async function resetReviewed(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Reset marking', exact: true }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('button', { name: 'Keep marking' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Reset marking', exact: true }).click();
}
for (const outcome of ['normal', 'lost'] as const) test(`publish and reset: ${outcome} response uses acknowledged zero and no duplicate transition`, async ({ page }) => {
  await signIn(page, 'tutor', manualPath); await saveComplete(page);
  lifecycleMode = outcome; await publishReviewed(page);
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly', '');
  await expect(page.getByRole('button', { name: 'Review and publish' })).toHaveAttribute('aria-disabled', 'true');
  const publishCalls = state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/publish')).length;
  // Playwright will not click an aria-disabled control; dispatch the pointer activation directly.
  await page.getByRole('button', { name: 'Review and publish' }).dispatchEvent('click');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/publish'))).toHaveLength(publishCalls);
  expect(state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/publish'))).toHaveLength(1);
  await resetReviewed(page);
  await expect(page.getByText('Marking reset. The essay remains submitted.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('');
  await selectWorkspaceTab(page, 'Essay');
  await expect(page.getByRole('region', { name: 'Submitted writing' })).toContainText('Synthetic essay.');
  expect(state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/reset'))).toHaveLength(1);
});
test('reset: pending acknowledgement keeps local unsaved marking and scrollable confirmation', async ({ page }) => {
  await signIn(page, 'tutor', manualPath); await saveComplete(page);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Unsaved before reset');
  lifecycleMode = 'pending'; await resetReviewed(page);
  await expect.poll(() => Boolean(releaseSave)).toBe(true);
  await expect(page.getByRole('alertdialog')).toBeVisible();
  expect(await page.locator('#feedback').inputValue()).toBe('Unsaved before reset');
  releaseSave!(); await expect(page.getByText('Marking reset. The essay remains submitted.')).toBeVisible();
});
test('conflict: repeated stale revisions preserve local values and explicit reapply never saves', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Preserved local feedback');
  manualMode = 'conflict';
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.getByRole('button', { name: /Save marking|Retry marking save/, exact: true }).click();
    await page.getByRole('button', { name: 'Compare latest marking' }).click();
    await expect(page.getByRole('region', { name: 'Latest marking comparison' })).toContainText('Other Tutor feedback');
    const before = state.requests.filter(r => r.method === 'PUT').length;
    await page.getByRole('button', { name: 'Reapply my marking' }).click();
    await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Preserved local feedback');
    expect(state.requests.filter(r => r.method === 'PUT')).toHaveLength(before);
  }
});
test('departure: Keep editing restores focus and failed Save marking and leave retains the page', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Departure draft');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Marking', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Keep editing' })).toBeFocused();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Marking', exact: true })).toBeFocused();
  manualMode = 'failure'; await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Marking', exact: true }).click();
  await page.getByRole('button', { name: 'Save marking and leave' }).click();
  await expect(page).toHaveURL(new RegExp(`${manualPath}$`));
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Departure draft');
});
test('expiry: masks essay on an in-page expired action and offers safe separate-tab recovery', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
  manualMode = 'expired'; await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Recovery sentinel');
  await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Unsaved marking recovery' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly', '');
  await expect(page.getByRole('region', { name: 'Submitted writing' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('href', '/sign-in?returnTo=%2Fmarking');
  await expect(page.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('target', '_blank');
});
test('publish/reset release gate: Student HTML and RSC contain no pre-release or post-reset marks', async ({ page, browser, baseURL }) => {
  await signIn(page, 'tutor', manualPath); await saveComplete(page);
  const student = await browser.newContext({ baseURL });
  const studentPage = await student.newPage();
  try {
    // Phase 16 (R5): the Student reads writing on its one homework page; /submissions/<id> only redirects there.
    const path = `/homework/${'h'.repeat(24)}`;
    await signIn(studentPage, 'student-one', path);
    async function absent() {
      await expect(studentPage.getByRole('region', { name: 'Writing feedback', exact: true })).toContainText('Feedback is not available yet.');
      const rsc = await studentPage.request.get(path, { headers: { RSC: '1' } }); expect(rsc.status()).toBe(200);
      for (const content of [await studentPage.content(), await rsc.text()]) {
        for (const value of ['Reviewed release sentinel', 'Reviewed correction sentinel', 'tutorFeedback', 'finalScore', 'aiDraftFeedback']) expect(content).not.toContain(value);
      }
    }
    await absent(); await publishReviewed(page);
    await studentPage.getByRole('button', { name: 'Refresh feedback' }).click();
    await expect(studentPage.getByText('Reviewed release sentinel', { exact: true })).toBeVisible();
    await resetReviewed(page);
    await expect(page.getByText('Marking reset. The essay remains submitted.')).toBeVisible();
    await studentPage.getByRole('button', { name: 'Refresh feedback' }).click(); await absent();
  } finally { await student.close(); }
});


test('queue: server pages keep aggregate counts and open the scoped workspace', async ({ page }) => {
  await signIn(page, 'tutor', '/marking');
  await expect(page.getByText('26 submissions: to mark')).toBeVisible();
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Submission counts' }).locator('.tabular-nums')).toHaveText(['1150', '50', '3']);
  expect(queueQueries.every(query => new URLSearchParams(query).get('queue') === 'to-mark')).toBe(true);
  // LUAT-054 / QA-06: at this width each row exposes exactly one link to its marking page.
  const hrefs = await page.locator('a[href^="/marking/"]').filter({ visible: true }).evaluateAll(links => links.map(link => link.getAttribute('href')));
  expect(hrefs.length).toBeGreaterThan(0); expect(new Set(hrefs).size).toBe(hrefs.length);
  await page.getByRole('link', { name: /^Open marking for/ }).filter({ visible: true }).click();
  await expect(page).toHaveURL(new RegExp(`${manualPath}$`));
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toBeVisible();
});
test('queue: class changes reset page and latest selection masks the older response', async ({ page }) => {
  await signIn(page, 'tutor', '/marking');
  await page.goto('/marking?page=2');
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  holdQueue = true;
  await page.getByLabel('Class context').selectOption(seed.classA);
  await expect.poll(() => Boolean(releaseQueue)).toBe(true);
  await expect(page.getByRole('link', { name: /^Open marking for/ })).toHaveCount(0);
  await page.getByLabel('Class context').selectOption(seed.classB);
  await expect(page).toHaveURL(new RegExp(`/marking\\?classId=${seed.classB}$`));
  await expect(page.getByText('1 submission: to mark')).toBeVisible();
  releaseQueue!();
  await expect(page.getByLabel('Class context')).toHaveValue(seed.classB);
  await expect(page.getByRole('link', { name: /Open marking for.*Class B story review/ }).filter({ visible: true })).toBeVisible();
  expect(queueQueries.filter(query => new URLSearchParams(query).get('classId')).every(query => new URLSearchParams(query).get('page') === '1')).toBe(true);
});
test('queue: out-of-range page clamps using the server total', async ({ page }) => {
  await signIn(page, 'tutor', '/marking');
  await page.goto('/marking?page=9999');
  await expect(page).toHaveURL(/\/marking\?page=2$/);
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
});
for (const mode of ['zero', 'no-classes', 'refused', 'expired', 'malformed', 'failure'] as const) test(`queue: ${mode} has truthful state and no workspace rows`, async ({ page }) => {
  queueScenario = mode; await signIn(page, 'tutor', '/marking');
  const copy = mode === 'zero' ? 'Nothing to mark here.' : mode === 'no-classes' ? 'No tutored classes available.' : mode === 'refused' ? 'Marking unavailable.' : mode === 'expired' ? 'Your session has ended.' : 'The marking queue could not be loaded. Try refreshing it.';
  await expect(page.getByText(copy, { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Open marking for/ })).toHaveCount(0);
});
test('queue: long supplied names reflow and retain accessible row labels', async ({ page }) => {
  await signIn(page, 'tutor', '/marking');
  await expect(page.getByText('26 submissions: to mark')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('suggestion: explicit request polls safe status, then adopt locally with confirmation and undo, saving only on Save marking', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
  await selectWorkspaceTab(page, 'AI');
  const section = page.getByRole('region', { name: 'AI suggestions' });
  await expect(section.getByText('Suggestions are advisory. Review and adopt them before saving. Only publishing releases your marking.')).toBeVisible();
  await expect(section.getByRole('status')).toHaveText('No AI suggestions requested.');
  expect(feedbackRequests).toBe(0);
  const feedbackEditor = page.getByRole('textbox', { name: 'Feedback for Student' });
  await selectWorkspaceTab(page, 'Marking');
  await feedbackEditor.fill('My own opening note.');
  await selectWorkspaceTab(page, 'AI');
  await section.getByRole('button', { name: 'Request AI suggestions' }).click();
  await expect(section.getByRole('status')).toHaveText(/AI suggestions (queued|in progress)/);
  await expect(section.getByRole('status')).toHaveText('AI suggestions ready — review before adopting.', { timeout: 20_000 });
  expect(feedbackRequests).toBe(1);
  // Completion never replaces the editor.
  await selectWorkspaceTab(page, 'Marking');
  await expect(feedbackEditor).toHaveValue('My own opening note.');
  await selectWorkspaceTab(page, 'AI');
  expect((await new AxeBuilder({ page }).include('section[aria-labelledby="ai-suggestions-heading"]').analyze()).violations).toEqual([]);
  await section.getByRole('button', { name: 'Adopt feedback into editor' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Replace your feedback?' });
  await expect(dialog.getByText('My own opening note.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Keep current feedback' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Replace with suggestion' }).click();
  await expect(feedbackEditor).toHaveValue('Suggested feedback: a clear problem and a kind ending.');
  await selectWorkspaceTab(page, 'AI');
  await expect(section.getByText('Suggestion adopted — changes not saved.')).toBeVisible();
  await expect(page.getByText('Not published · Changes not saved')).toBeVisible();
  await section.getByRole('button', { name: 'Undo adoption' }).click();
  await selectWorkspaceTab(page, 'Marking');
  await expect(feedbackEditor).toHaveValue('My own opening note.');
  await selectWorkspaceTab(page, 'AI');
  await section.getByRole('button', { name: 'Adopt rubric selections' }).click();
  await expect(page.getByRole('radio', { name: /Clear ideas · 2 points/ })).toBeChecked();
  await expect(page.getByText('Score: 2 out of 2', { exact: true })).toBeVisible();
  expect(markingWrites).toBe(0);
  await page.getByRole('button', { name: 'Save marking' }).click();
  await expect(page.getByText('Ready to review and publish', { exact: true })).toBeVisible();
  expect(markingWrites).toBe(1);
  expect(saved.tutorRubric).toEqual([{ criterionId, points: 2 }]);
  expect(saved.published ?? false).toBe(false);
  expect(feedbackRequests).toBe(1);
});

test('poll: Pause updates stops status checks until Resume updates, with no catch-up burst', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
  await selectWorkspaceTab(page, 'AI');
  const section = page.getByRole('region', { name: 'AI suggestions' });
  await section.getByRole('button', { name: 'Request AI suggestions' }).click();
  await expect(section.getByRole('status')).toHaveText('AI suggestions queued');
  await section.getByRole('button', { name: 'Pause updates' }).click();
  const reads = statusReads;
  await page.waitForTimeout(11_000);
  expect(statusReads).toBe(reads);
  await section.getByRole('button', { name: 'Resume updates' }).click();
  await page.waitForTimeout(1_000);
  expect(statusReads).toBe(reads);
  await expect(section.getByRole('status')).toHaveText('AI suggestions in progress', { timeout: 10_000 });
  expect(statusReads).toBe(reads + 1);
});

test('suggestion: unavailable request keeps manual marking usable and creates nothing', async ({ page }) => {
  feedbackMode = 'unavailable';
  await signIn(page, 'tutor', manualPath);
  await selectWorkspaceTab(page, 'AI');
  const section = page.getByRole('region', { name: 'AI suggestions' });
  await section.getByRole('button', { name: 'Request AI suggestions' }).click();
  await expect(section.getByRole('status')).toHaveText('AI suggestions are unavailable. You can continue marking manually.');
  await selectWorkspaceTab(page, 'Marking');
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Manual feedback only.');
  await page.getByRole('button', { name: 'Save marking' }).click();
  await expect(page.getByText('Not published · Marking saved', { exact: true })).toBeVisible();
  expect(feedbackJob).toBeNull();
});

// Phase 12 (12-05): SC1–SC4 geometry, blocked-publish and robustness journeys. Geometry reads use
// getBoundingClientRect inside the page, so locator auto-scrolling never masks an action outside the viewport.
type Rect = { top: number; bottom: number; left: number; right: number; width: number; height: number };
async function rect(locator: import('@playwright/test').Locator): Promise<Rect> {
  return locator.evaluate(el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; });
}
async function viewportBox(page: import('@playwright/test').Page) {
  return page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight,
    header: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lms-header-height')) || 0 }));
}
async function expectInViewport(page: import('@playwright/test').Page, locator: import('@playwright/test').Locator, label: string) {
  const [box, view] = [await rect(locator), await viewportBox(page)];
  expect(box.top >= 0 && box.bottom <= view.height + 0.5 && box.left >= 0 && box.right <= view.width + 0.5, `${label} in viewport ${JSON.stringify(box)}`).toBe(true);
}
const bar = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Marking actions' });
async function expectSingleWorkspace(page: import('@playwright/test').Page, label: string) {
  await expect(page.getByRole('form', { name: 'Reviewed marking' }), label).toHaveCount(1);
  await expect(page.locator('[aria-label="Submitted writing"]'), label).toHaveCount(1);
  await expect(page.locator('section[aria-labelledby="ai-suggestions-heading"]'), label).toHaveCount(1);
  await expect(bar(page), label).toHaveCount(1);
  expect(await page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map(el => el.id); return ids.filter((id, i) => ids.indexOf(id) !== i); }), `${label} duplicate ids`).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${label} reflow`).toBe(true);
}
const publishCount = () => state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/publish')).length;

test('sc1: at 375 the bar is in reach on every tab; save incomplete, then zero, review and publish', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Phone-width journey; the desktop project runs the SC2 journey.');
  await signIn(page, 'tutor', manualPath);
  await expect(page.getByRole('tab', { name: 'Marking', exact: true })).toHaveAttribute('aria-selected', 'true');
  for (const name of ['Save marking', 'Review and publish', 'Reset marking']) await expectInViewport(page, bar(page).getByRole('button', { name, exact: true }), `initial ${name}`);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Reviewed release sentinel');
  for (const tab of ['Essay', 'AI', 'Marking'] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await expect(page.getByRole('tab', { name: tab, exact: true })).toHaveAttribute('aria-selected', 'true');
    for (const name of ['Save marking', 'Review and publish']) await expectInViewport(page, bar(page).getByRole('button', { name, exact: true }), `${tab} ${name}`);
    if (tab === 'Essay') await expect(page.getByRole('region', { name: 'Submitted writing' })).toContainText('Synthetic essay.');
  }
  // Incomplete save: saved, still blocked by the rubric, and no score fabricated.
  await bar(page).getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByText('Not published · Marking saved', { exact: true })).toBeVisible();
  expect(saved.finalScore ?? null).toBeNull();
  await expect(page.locator('#marking-publish-reason')).toHaveText('Choose one tier for each criterion, then save marking.');
  await page.getByRole('textbox', { name: 'Corrected writing for Student' }).fill('Reviewed correction sentinel');
  await page.getByRole('radio', { name: /Beginning ideas/ }).check();
  await expectInViewport(page, bar(page).getByRole('button', { name: 'Save marking', exact: true }), 'save after rubric');
  await bar(page).getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByText('Ready to review and publish', { exact: true })).toBeVisible();
  expect(saved.finalScore).toBe(0);
  expect(publishCount()).toBe(0);
  await expectInViewport(page, bar(page).getByRole('button', { name: 'Review and publish' }), 'publish when ready');
  await publishReviewed(page);
  expect(publishCount()).toBe(1); expect(markingWrites).toBe(2); expect(feedbackRequests).toBe(0);
  await expectSingleWorkspace(page, 'published 375');
});

test('sc1: focus and caret stay above the bar at 375 while tabbing through Marking', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Phone-width geometry.');
  await signIn(page, 'tutor', manualPath);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Line one\nLine two');
  await page.getByRole('tab', { name: 'Marking', exact: true }).focus();
  const seen = new Set<string>();
  for (let step = 0; step < 60; step++) {
    await page.keyboard.press('Tab');
    const probe = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null; const barEl = document.querySelector('.lms-marking-action-bar');
      if (!el || !barEl || el === document.body) return { done: true, inBar: false, name: '', top: 0, bottom: 0, barTop: 0, header: 0 };
      const r = el.getBoundingClientRect();
      return { done: false, inBar: barEl.contains(el), name: `${el.tagName}#${el.id}:${el.getAttribute('aria-label') ?? el.textContent?.slice(0, 40) ?? ''}`,
        top: r.top, bottom: r.bottom, barTop: barEl.getBoundingClientRect().top,
        header: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lms-header-height')) || 0 };
    });
    if (probe.done || probe.inBar) break;
    seen.add(probe.name);
    // WCAG 2.4.11: the focused control is not hidden by the sticky bar or the sticky topbar. A focusable
    // container taller than the space between them (the tab panel) must only be partly visible.
    if (probe.bottom - probe.top > probe.barTop - probe.header) {
      expect(probe.top < probe.barTop && probe.bottom > probe.header, `${probe.name} partly visible`).toBe(true);
      continue;
    }
    expect(probe.bottom, `${probe.name} above the bar`).toBeLessThanOrEqual(probe.barTop + 0.5);
    expect(probe.top, `${probe.name} below the topbar`).toBeGreaterThanOrEqual(probe.header - 0.5);
  }
  expect([...seen].some(name => name.includes('#feedback')), [...seen].join(' | ')).toBe(true);
  expect([...seen].some(name => name.includes('#correction')), [...seen].join(' | ')).toBe(true);
  expect([...seen].some(name => name.includes('#criterion-')), [...seen].join(' | ')).toBe(true);
});

test('sc2: at 1440 the essay stays in view, scrolls on its own and suggestions sit beside Feedback', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Desktop geometry; the mobile project covers tabs.');
  await signIn(page, 'tutor', manualPath);
  const essay = page.locator('[aria-label="Submitted writing"]');
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expectSingleWorkspace(page, '1440');
  // Suggestions are in the track to the right of Feedback, sharing its row.
  const feedbackBox = await rect(page.getByRole('textbox', { name: 'Feedback for Student' }));
  const suggestionBox = await rect(page.locator('section[aria-labelledby="ai-suggestions-heading"]'));
  expect(suggestionBox.left).toBeGreaterThanOrEqual(feedbackBox.right - 0.5);
  expect(suggestionBox.top).toBeLessThan(feedbackBox.bottom);
  // A long correction makes the document scroll; the essay keeps its sticky place between topbar and bar.
  await page.getByRole('textbox', { name: 'Corrected writing for Student' }).fill('Corrected line.\n'.repeat(80));
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(() => window.scrollY > 0);
  const view = await viewportBox(page), essayBox = await rect(essay), barBox = await rect(bar(page));
  expect(essayBox.top).toBeGreaterThanOrEqual(view.header - 0.5);
  expect(essayBox.bottom).toBeLessThanOrEqual(barBox.top + 0.5);
  await expectInViewport(page, bar(page).getByRole('button', { name: 'Save marking', exact: true }), 'save after scroll');
  // Long essay: its own labelled keyboard scroll, and Tab leaves it.
  expect(await essay.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  await essay.focus(); await page.keyboard.press('PageDown');
  await expect.poll(() => essay.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  let left = false;
  for (let step = 0; step < 6 && !left; step++) { await page.keyboard.press('Tab'); left = !(await essay.evaluate(el => el.contains(document.activeElement))); }
  expect(left, 'Tab leaves the essay').toBe(true);
  // 1279 / 1280: one tree either side of the breakpoint, tabs only below it, typing kept.
  await page.setViewportSize({ width: 1279, height: 900 });
  await expect(page.getByRole('tablist', { name: 'Marking workspace' })).toBeVisible();
  await expectSingleWorkspace(page, '1279');
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expectSingleWorkspace(page, '1280');
  await expect(page.getByRole('textbox', { name: 'Corrected writing for Student' })).toHaveValue('Corrected line.\n'.repeat(80));
  expect(markingWrites).toBe(0);
});

test('sc2: a short essay keeps its natural height at 1440', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Desktop geometry.');
  saved = { ...manualRow(), submissionText: 'A short synthetic essay.' };
  await signIn(page, 'tutor', manualPath);
  const essay = page.locator('[aria-label="Submitted writing"]');
  await expect(essay).toContainText('A short synthetic essay.');
  expect(await essay.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  expect((await rect(essay)).height).toBeLessThan(400);
});

test('sc3: blocked publish stays focusable, explains itself and never opens review; the warning outlives a late save', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
  const publish = bar(page).getByRole('button', { name: 'Review and publish' });
  const reason = page.locator('#marking-publish-reason');
  await expect(reason).toHaveText('Save marking before publishing.');
  await expect(publish).toHaveAttribute('aria-describedby', 'marking-publish-reason');
  await publish.focus(); await expect(publish).toBeFocused();
  for (const key of ['Enter', 'Space']) { await page.keyboard.press(key); await expect(page.getByRole('alertdialog')).toHaveCount(0); }
  await publish.dispatchEvent('click');
  await publish.evaluate(el => (el as HTMLButtonElement).click());
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  const feedback = page.getByRole('textbox', { name: 'Feedback for Student' });
  await feedback.fill('Sent draft');
  const warning = bar(page).getByText('Unsaved changes. Save before closing or reloading.');
  await expect(warning).toBeVisible();
  await expect(page.getByText('Not published · Changes not saved', { exact: true })).toHaveCount(1);
  manualMode = 'pending';
  await bar(page).getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect.poll(() => Boolean(releaseSave)).toBe(true);
  await expect(reason).toHaveText('Wait for marking to finish saving or updating.');
  await expect(warning).toBeVisible();
  await feedback.fill('Later typing');
  releaseSave!();
  await expect(page.getByText('Not published · Changes not saved', { exact: true })).toBeVisible();
  await expect(warning).toBeVisible();
  await expect(reason).toHaveText('Save marking before publishing.');
  manualMode = 'normal'; releaseSave = undefined;
  await bar(page).getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByText('Not published · Marking saved', { exact: true })).toHaveCount(1);
  await expect(warning).toHaveCount(0);
  await expect(reason).toHaveText('Choose one tier for each criterion, then save marking.');
  expect(publishCount()).toBe(0);
  expect(saved.tutorFeedback).toBe('Later typing');
});

test('sc4: a save that settles across tab and width changes keeps typing, one write and no release', async ({ page }, testInfo) => {
  await signIn(page, 'tutor', manualPath);
  const feedback = page.getByRole('textbox', { name: 'Feedback for Student' });
  await feedback.fill('Sent draft');
  manualMode = 'pending';
  await bar(page).getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect.poll(() => Boolean(releaseSave)).toBe(true);
  if (testInfo.project.name === 'mobile') {
    for (const tab of ['Essay', 'AI'] as const) await page.getByRole('tab', { name: tab, exact: true }).click();
  } else {
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.getByRole('tablist', { name: 'Marking workspace' })).toBeVisible();
  }
  releaseSave!();
  await expect(page.getByText('Not published · Marking saved', { exact: true })).toBeVisible();
  if (testInfo.project.name === 'mobile') await page.getByRole('tab', { name: 'Marking', exact: true }).click();
  else await page.setViewportSize({ width: 1440, height: 900 });
  await expect(feedback).toHaveValue('Sent draft');
  expect(state.requests.filter(r => r.method === 'PUT' && r.path.endsWith('/marking'))).toHaveLength(1);
  expect(publishCount()).toBe(0); expect(feedbackRequests).toBe(0);
  await expectSingleWorkspace(page, 'after settle');
});

for (const [mode, tab] of [['refused', 'Essay'], ['expired', 'AI']] as const) test(`sc4: ${mode} on the ${tab} tab masks every panel and keeps the local draft`, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Tabs exist below 1280 only; desktop masking is covered by the manual journeys.');
  await signIn(page, 'tutor', manualPath);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Recovery sentinel');
  await page.getByRole('tab', { name: tab, exact: true }).click();
  manualMode = mode;
  await bar(page).getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Unsaved marking recovery' })).toBeVisible();
  await expect(page.locator('[aria-label="Submitted writing"]')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('Synthetic essay.');
  await expect(page.locator('main')).not.toContainText('Tell a story');
  await expect(page.getByRole('button', { name: 'Request AI suggestions' })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('Recovery sentinel');
  await expect(bar(page)).toHaveCount(1);
  await expect(page.locator('#marking-publish-reason')).toHaveText('Sign in again or restore access before publishing.');
  await expect(bar(page).getByText('Unsaved changes. Copy them before closing or reloading.')).toBeVisible();
  expect(publishCount()).toBe(0);
});

test('sc4: correction adoption, cancelled replacement and Undo stay local and unsaved', async ({ page }, testInfo) => {
  await signIn(page, 'tutor', manualPath);
  const correction = page.getByRole('textbox', { name: 'Corrected writing for Student' });
  await correction.fill('My correction');
  await selectWorkspaceTab(page, 'AI');
  const section = page.getByRole('region', { name: 'AI suggestions' });
  await section.getByRole('button', { name: 'Request AI suggestions' }).click();
  await expect(section.getByRole('status')).toHaveText('AI suggestions ready — review before adopting.', { timeout: 20_000 });
  const adopt = section.getByRole('button', { name: 'Adopt correction into editor' });
  await adopt.click();
  const dialog = page.getByRole('alertdialog', { name: 'Replace your correction?' });
  await dialog.getByRole('button', { name: 'Keep current correction' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(adopt).toBeFocused();
  if (testInfo.project.name === 'mobile') await expect(page.getByRole('tab', { name: 'AI', exact: true })).toHaveAttribute('aria-selected', 'true');
  await adopt.click();
  await dialog.getByRole('button', { name: 'Replace with suggestion' }).click();
  await expect(correction).toBeFocused();
  await expect(correction).toHaveValue('Suggested correction of the synthetic essay.');
  await expect(page.getByText('Not published · Changes not saved', { exact: true })).toBeVisible();
  await selectWorkspaceTab(page, 'AI');
  await section.getByRole('button', { name: 'Undo adoption' }).click();
  await selectWorkspaceTab(page, 'Marking');
  await expect(correction).toHaveValue('My correction');
  expect(markingWrites).toBe(0); expect(publishCount()).toBe(0); expect(saved.published ?? false).toBe(false);
});

async function axeClean(page: import('@playwright/test').Page, label: string) {
  expect((await new AxeBuilder({ page }).analyze()).violations, label).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${label} reflow`).toBe(true);
}
async function scanPanels(page: import('@playwright/test').Page, label: string) {
  if ((page.viewportSize()?.width ?? 1440) >= 1280) return axeClean(page, label);
  for (const tab of ['Essay', 'AI', 'Marking'] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await axeClean(page, `${label} ${tab}`);
  }
}
async function expectTargets(page: import('@playwright/test').Page, label: string) {
  const small = await page.evaluate(() => [...document.querySelectorAll('.lms-marking-action-bar button, [role="tab"], .lms-marking-workspace label:has([role="radio"])')]
    .map(el => ({ name: el.getAttribute('aria-label') ?? el.textContent?.slice(0, 30), box: el.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 0 && (box.height < 43.5 || box.width < 43.5)).map(({ name, box }) => `${name} ${box.width}x${box.height}`));
  expect(small, `${label} 44px targets`).toEqual([]);
}
const savedComplete = () => ({ ...manualRow(), tutorFeedback: 'Saved feedback', tutorCorrection: 'Saved correction', tutorRubric: [{ criterionId, points: 0 }], finalScore: 0, markedAt: '2026-11-13T01:00:00.000Z' });

test('a11y: workspace states at 375, 768, 1279 and 1440 scan every panel with 44px targets', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Sets every width itself; one project is enough per theme.');
  test.setTimeout(240_000);
  await signIn(page, 'tutor', manualPath);
  for (const [width, height] of [[375, 812], [768, 1024], [1279, 900], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    saved = savedComplete(); manualMode = 'normal';
    await page.goto(manualPath);
    await expect(page.getByText('Ready to review and publish', { exact: true })).toBeVisible();
    await scanPanels(page, `ready ${width}`); await expectTargets(page, `ready ${width}`);
    await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Dirty edit');
    await expect(page.locator('#marking-publish-reason')).toHaveText('Save marking before publishing.');
    await axeClean(page, `dirty ${width}`);
    await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Saved feedback');
    await page.getByRole('button', { name: 'Save marking', exact: true }).click();
    await expect(page.getByText('Ready to review and publish', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Review and publish' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await axeClean(page, `confirmation ${width}`);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Keep reviewing' }).click();
    saved = { ...savedComplete(), published: true, releasedAt: '2026-11-13T02:00:00.000Z', updatedAt: '2026-11-13T02:00:00.000Z' };
    await page.goto(manualPath);
    await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly', '');
    await scanPanels(page, `published ${width}`);
    saved = manualRow();
    await page.goto(manualPath);
    await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Recovery sentinel');
    manualMode = 'refused';
    await page.getByRole('button', { name: 'Save marking', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Unsaved marking recovery' })).toBeVisible();
    await axeClean(page, `recovery ${width}`); await expectTargets(page, `recovery ${width}`);
  }
});

test('a11y: 400% zoom and 200% text keep the bar reachable; forced colours mark the selected tab and radio', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Sets every width itself.');
  await signIn(page, 'tutor', manualPath);
  // Browser zoom changes the CSS viewport (and so the media queries); CSS `zoom` does not. 400% of a
  // 1280×1024 window is emulated as its 320×256 CSS viewport, where the bar becomes its own scroll area.
  await page.setViewportSize({ width: 320, height: 256 });
  await expect(page.getByRole('tablist', { name: 'Marking workspace' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '400% reflow').toBe(true);
  for (const name of ['Save marking', 'Review and publish', 'Reset marking']) {
    const button = bar(page).getByRole('button', { name, exact: true });
    await button.focus();
    await expectInViewport(page, button, `400% ${name}`);
  }
  await page.setViewportSize({ width: 1280, height: 1024 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '200% text reflow').toBe(true);
  for (const name of ['Save marking', 'Review and publish', 'Reset marking']) await expect(bar(page).getByRole('button', { name, exact: true })).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.getByRole('radio', { name: /Beginning ideas/ }).check();
  const marks = await page.evaluate(() => {
    const visible = (el: Element | null) => { if (!el) return false; const cs = getComputedStyle(el);
      return [cs.borderBottomStyle, cs.borderTopStyle, cs.outlineStyle].some(v => v !== 'none' && v !== 'hidden') || cs.textDecorationLine !== 'none'; };
    const tab = document.querySelector('[role="tab"][aria-selected="true"]');
    const radio = document.querySelector('[role="radio"][aria-checked="true"]');
    return { tab: visible(tab), radio: visible(radio) || !!radio?.querySelector('svg, span') };
  });
  expect(marks, 'forced-colour selected boundaries').toEqual({ tab: true, radio: true });
  expect(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)).toBe(0);
});

// Phase evidence only: set LMS_PHASE_SCREENSHOT_DIR (absolute) to capture the workspace in the build theme.
const screenshotDir = process.env.LMS_PHASE_SCREENSHOT_DIR;
test('screenshots: marking workspace initial and unsaved states', async ({ page }, testInfo) => {
  test.skip(!screenshotDir, 'Set LMS_PHASE_SCREENSHOT_DIR to capture phase screenshots.');
  const prefix = `${screenshotDir}/${process.env.IDAMBOX_LMS_THEME ?? 'edbright'}__marking-workspace__${testInfo.project.name}`;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page, 'tutor', manualPath);
  await expect(page.getByRole('heading', { name: 'Manual story review' })).toBeVisible();
  await page.screenshot({ path: `${prefix}__initial-viewport.png` });
  await page.screenshot({ path: `${prefix}__initial-full.png`, fullPage: true });
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Reviewed feedback.');
  await page.screenshot({ path: `${prefix}__unsaved-viewport.png` });
  // 12-05 after-only states (no before image: capturing them needed this test change).
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Reviewed release sentinel');
  await page.getByRole('textbox', { name: 'Corrected writing for Student' }).fill('Reviewed correction sentinel');
  await page.getByRole('radio', { name: /Beginning ideas/ }).check();
  await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByText('Ready to review and publish', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${prefix}__ready-viewport.png` });
  await selectWorkspaceTab(page, 'AI');
  const section = page.getByRole('region', { name: 'AI suggestions' });
  await section.getByRole('button', { name: 'Request AI suggestions' }).click();
  await expect(section.getByRole('status')).toHaveText('AI suggestions ready — review before adopting.', { timeout: 20_000 });
  await page.screenshot({ path: `${prefix}__ai-ready-viewport.png` });
  await selectWorkspaceTab(page, 'Marking');
  await page.getByRole('button', { name: 'Review and publish' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.screenshot({ path: `${prefix}__publish-confirmation-viewport.png` });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Publish marking' }).click();
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveAttribute('readonly', '');
  await page.screenshot({ path: `${prefix}__published-viewport.png` });
  saved = manualRow(); feedbackJob = null;
  await page.goto(manualPath);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Recovery sentinel');
  manualMode = 'refused';
  await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Unsaved marking recovery' })).toBeVisible();
  await page.screenshot({ path: `${prefix}__recovery-viewport.png` });
});
