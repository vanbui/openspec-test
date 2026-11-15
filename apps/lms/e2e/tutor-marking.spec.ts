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
      json({ data, meta: { pagination: { page: 1, pageSize: 100, pageCount: data.length ? 1 : 0, total: data.length } } }); return true;
    }
    if (url.pathname === '/api/v1/lms/writing_submissions') {
      queueQueries.push(url.search);
      if (actor !== 'tutor' || queueScenario === 'refused') { json({ error: { status: 403 } }, 403); return true; }
      if (queueScenario === 'expired') { json({ error: { status: 401 } }, 401); return true; }
      if (queueScenario === 'failure') { json({ error: { status: 503 } }, 503); return true; }
      const classId = url.searchParams.get('classId');
      if (url.searchParams.get('queue') !== 'awaiting-marking' || [...url.searchParams.keys()].some(key => !['queue', 'page', 'pageSize', 'classId'].includes(key)) || [...url.searchParams.keys()].some(key => url.searchParams.getAll(key).length !== 1)) { json({ error: { status: 400 } }, 400); return true; }
      if (holdQueue && classId === seed.classA) await new Promise<void>(resolve => { releaseQueue = resolve; });
      const page = Number(url.searchParams.get('page')), pageSize = Number(url.searchParams.get('pageSize'));
      const total = scenario === 'zero' || queueScenario === 'zero' || queueScenario === 'no-classes' || (classId && ![seed.classA, seed.classB].includes(classId)) ? 0 : classId === seed.classB ? 1 : 26;
      const rows = Array.from({ length: total }, (_, index) => ({ ...manualRow(),
        documentId: total === 1 || index === 25 ? submissionId : `q${index.toString(36).padStart(23, '0')}`,
        student: { documentId: 'p'.repeat(24), displayName: 'Synthetic Learner with a long supplied name '.repeat(4) },
        writingHomework: { ...manualRow().writingHomework, title: classId === seed.classB ? 'Class B story review' : 'Manual story review' },
        submittedAt: '2026-11-13T00:00:00Z', markedAt: index === 0 ? '2026-11-13T01:00:00Z' : undefined,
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
    const body = { data: scenario === 'zero' || queueScenario === 'zero' || queueScenario === 'no-classes' ? { submitted: 0, unreleased: 0, released: 0 } : { submitted: 1203, unreleased: 1200, released: 3 } } satisfies components['schemas']['LmsGetWritingSubmissionCountsResponse'];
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

test('counts: Tutor without enrolment reaches labelled full aggregates through the protected RSC', async ({ page }) => {
  await signIn(page, 'tutor', '/marking');
  await expect(page.getByRole('heading', { name: 'Marking', exact: true })).toBeVisible();
  const counts = page.getByRole('region', { name: 'Submission counts' });
  for (const [label, value] of [['Submitted', '1203'], ['Awaiting publish', '1200'], ['Published', '3']]) {
    await expect(counts.locator('div').filter({ has: page.getByText(label, { exact: true }) })).toContainText(value);
  }
  await expect(page.getByLabel('Class')).toHaveValue('');
  await expect(page.getByText('26 submissions awaiting publish')).toBeVisible();
  const navigation = await openNavigation(page);
  await expect(navigation.getByRole('link', { name: 'Marking', exact: true })).toHaveAttribute('aria-current', 'page');
  const reads = state.requests.filter(request => request.path.includes('/writing_submissions'));
  expect(reads.length).toBeGreaterThan(0);
  // Recorded paths carry their query; list reads must also carry the approved queue opt-in.
  expect(reads.every(request => {
    const url = new URL(request.path, 'http://fixture.invalid');
    const allowed = url.pathname === '/api/v1/lms/writing_submissions/counts' || (url.pathname === '/api/v1/lms/writing_submissions' && url.searchParams.get('queue') === 'awaiting-marking');
    return allowed && request.method === 'GET' && request.actor === 'tutor' && Boolean(request.bearer) && !request.bridge;
  })).toBe(true);
  await expect(page.locator('body')).not.toContainText('submissionText');
});

test('counts: admitted zero stays distinct from unavailable', async ({ page }) => {
  scenario = 'zero'; await signIn(page, 'tutor', '/marking');
  await expect(page.getByRole('region', { name: 'Submission counts' }).locator('dd')).toHaveText(['0', '0', '0']);
});
for (const failure of ['refused', 'malformed', 'failure'] as const) test(`counts: ${failure} never becomes zero`, async ({ page }) => {
  scenario = failure; await signIn(page, 'tutor', '/marking');
  const counts = page.getByRole('region', { name: 'Submission counts' });
  await expect(counts).toContainText(failure === 'refused' ? 'Marking unavailable.' : 'Submission counts unavailable.');
  await expect(counts.locator('dd')).toHaveCount(0);
});
test('counts: Student birthright alone does not admit the route or transport', async ({ page }) => {
  await signIn(page, 'student-one', '/marking');
  await expect(page.getByText('Marking unavailable.', { exact: false })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Awaiting publish' })).toHaveCount(0);
  expect(state.requests.filter(request => request.path.includes('/writing_submissions'))).toHaveLength(0);
  const navigation = await openNavigation(page);
  await expect(navigation.getByRole('link', { name: 'Marking', exact: true })).toHaveCount(0);
});


test('manual: save reviewed text and zero tier through the protected page with long reading content', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
  await expect(page.getByRole('heading', { name: 'Manual story review' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Writing prompt content' })).toContainText('Tell a story');
  await expect(page.getByRole('region', { name: 'Submitted writing' })).toContainText('Synthetic essay.');
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Reviewed feedback.');
  await page.getByRole('textbox', { name: 'Corrected writing for Student' }).fill('Reviewed correction.');
  await page.getByRole('radio', { name: /Beginning ideas/ }).check();
  await expect(page.getByText('Final score: 0 points')).toBeVisible();
  await page.getByRole('button', { name: 'Save marking', exact: true }).click();
  await expect(page.getByText('Marking saved', { exact: true })).toBeVisible();
  expect(saved.finalScore).toBe(0); expect(saved.tutorFeedback).toBe('Reviewed feedback.');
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
  await expect(page.getByText('Editing — changes not saved')).toBeVisible();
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
  await expect(page.getByText('Marking saved', { exact: true })).toBeVisible();
});

for (const mode of ['owner', 'malformed'] as const) test(`manual: ${mode} detail cannot enable editing`, async ({ page }) => {
  manualMode = mode; await signIn(page, 'tutor', manualPath);
  await expect(page.getByText(mode === 'owner' ? 'Submission unavailable.' : 'Submission could not be loaded. Try again.')).toBeVisible();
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
  await expect(page.getByText('Marking saved', { exact: true })).toBeVisible();
}
async function publishReviewed(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Review and publish' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByRole('button', { name: 'Keep reviewing' })).toBeFocused();
  await expect(dialog).toContainText('Reviewed release sentinel');
  await expect(dialog).toContainText('Final score: 0 points');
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
  await expect(page.getByRole('button', { name: 'Review and publish' })).toBeDisabled();
  expect(state.requests.filter(r => r.method === 'POST' && r.path.endsWith('/publish'))).toHaveLength(1);
  await resetReviewed(page);
  await expect(page.getByText('Marking reset. The essay remains submitted.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toHaveValue('');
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
  await page.getByRole('link', { name: 'Return to marking' }).click();
  await expect(page.getByRole('button', { name: 'Keep editing' })).toBeFocused();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('link', { name: 'Return to marking' })).toBeFocused();
  manualMode = 'failure'; await page.getByRole('link', { name: 'Return to marking' }).click();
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
    const path = `/submissions/${submissionId}`;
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
  await expect(page.getByText('26 submissions awaiting publish')).toBeVisible();
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Submission counts' }).locator('dd')).toHaveText(['1203', '1200', '3']);
  expect(queueQueries.every(query => new URLSearchParams(query).get('queue') === 'awaiting-marking')).toBe(true);
  await page.getByRole('link', { name: /^Open marking for/ }).filter({ visible: true }).click();
  await expect(page).toHaveURL(new RegExp(`${manualPath}$`));
  await expect(page.getByRole('textbox', { name: 'Feedback for Student' })).toBeVisible();
});
test('queue: class changes reset page and latest selection masks the older response', async ({ page }) => {
  await signIn(page, 'tutor', '/marking');
  await page.goto('/marking?page=2');
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  holdQueue = true;
  await page.getByLabel('Class').selectOption(seed.classA);
  await expect.poll(() => Boolean(releaseQueue)).toBe(true);
  await expect(page.getByRole('link', { name: /^Open marking for/ })).toHaveCount(0);
  await page.getByLabel('Class').selectOption(seed.classB);
  await expect(page).toHaveURL(new RegExp(`/marking\\?classId=${seed.classB}$`));
  await expect(page.getByText('1 submission awaiting publish')).toBeVisible();
  releaseQueue!();
  await expect(page.getByLabel('Class')).toHaveValue(seed.classB);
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
  const copy = mode === 'zero' ? 'No submissions awaiting publish.' : mode === 'no-classes' ? 'No tutored classes available.' : mode === 'refused' ? 'Marking unavailable.' : mode === 'expired' ? 'Your session has ended.' : 'The marking queue could not be loaded. Try refreshing it.';
  await expect(page.getByText(copy, { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Open marking for/ })).toHaveCount(0);
});
test('queue: long supplied names reflow and retain accessible row labels', async ({ page }) => {
  await signIn(page, 'tutor', '/marking');
  await expect(page.getByText('26 submissions awaiting publish')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('suggestion: explicit request polls safe status, then adopt locally with confirmation and undo, saving only on Save marking', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
  const section = page.getByRole('region', { name: 'AI suggestions' });
  await expect(section.getByText('Suggestions are advisory. Review and adopt them before saving. Only publishing releases your marking.')).toBeVisible();
  await expect(section.getByRole('status')).toHaveText('No AI suggestions requested.');
  expect(feedbackRequests).toBe(0);
  const feedbackEditor = page.getByRole('textbox', { name: 'Feedback for Student' });
  await feedbackEditor.fill('My own opening note.');
  await section.getByRole('button', { name: 'Request AI suggestions' }).click();
  await expect(section.getByRole('status')).toHaveText(/AI suggestions (queued|in progress)/);
  await expect(section.getByRole('status')).toHaveText('AI suggestions ready — review before adopting.', { timeout: 20_000 });
  expect(feedbackRequests).toBe(1);
  // Completion never replaces the editor.
  await expect(feedbackEditor).toHaveValue('My own opening note.');
  expect((await new AxeBuilder({ page }).include('section[aria-labelledby="ai-suggestions-heading"]').analyze()).violations).toEqual([]);
  await section.getByRole('button', { name: 'Adopt feedback into editor' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Replace your feedback?' });
  await expect(dialog.getByText('My own opening note.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Keep current feedback' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Replace with suggestion' }).click();
  await expect(feedbackEditor).toHaveValue('Suggested feedback: a clear problem and a kind ending.');
  await expect(section.getByText('Suggestion adopted — changes not saved.')).toBeVisible();
  await expect(page.getByText('Editing — changes not saved')).toBeVisible();
  await section.getByRole('button', { name: 'Undo adoption' }).click();
  await expect(feedbackEditor).toHaveValue('My own opening note.');
  await section.getByRole('button', { name: 'Adopt rubric selections' }).click();
  await expect(page.getByRole('radio', { name: /Clear ideas · 2 points/ })).toBeChecked();
  await expect(page.getByText('Final score: 2 points')).toBeVisible();
  expect(markingWrites).toBe(0);
  await page.getByRole('button', { name: 'Save marking' }).click();
  await expect(page.getByText('Marking saved')).toBeVisible();
  expect(markingWrites).toBe(1);
  expect(saved.tutorRubric).toEqual([{ criterionId, points: 2 }]);
  expect(saved.published ?? false).toBe(false);
  expect(feedbackRequests).toBe(1);
});

test('poll: Pause updates stops status checks until Resume updates, with no catch-up burst', async ({ page }) => {
  await signIn(page, 'tutor', manualPath);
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
  const section = page.getByRole('region', { name: 'AI suggestions' });
  await section.getByRole('button', { name: 'Request AI suggestions' }).click();
  await expect(section.getByRole('status')).toHaveText('AI suggestions are unavailable. You can continue marking manually.');
  await page.getByRole('textbox', { name: 'Feedback for Student' }).fill('Manual feedback only.');
  await page.getByRole('button', { name: 'Save marking' }).click();
  await expect(page.getByText('Marking saved')).toBeVisible();
  expect(feedbackJob).toBeNull();
});
