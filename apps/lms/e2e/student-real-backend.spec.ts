import { expect, test } from '@playwright/test';
import { privatePdfFixture } from './private-pdf-fixture';
import { realApi, startRealBackend } from './real-backend';
import { captureStudentAction, replayStudentAction } from './student-actions';

let runtime: Awaited<ReturnType<typeof startRealBackend>>;
// A disposable Strapi boot takes far longer than the default hook timeout.
test.beforeEach(async ({}, info) => { info.setTimeout(660_000); runtime = await startRealBackend(); });
test.afterEach(async () => { await runtime?.close(); });
test.setTimeout(660_000);

test('writing actual Strapi withholds, publishes zero, resets and revokes without browser remnants', async ({ page, context, request }) => {
  // Phase 16 (R5): the writing lives on its one homework page; /submissions/<id> only redirects there.
  const path = `/homework/${runtime.homeworkId}`;
  const reviewed = ['Reviewed journey feedback', 'Reviewed journey correction'];
  const privateText = 'Private journey advisory';
  const raw = async (released: boolean) => {
    const response = await request.get(`${realApi}/api/v1/lms/writing_submissions/${runtime.submissionId}`, { headers: { authorization: `Bearer ${runtime.credentials.student}` } });
    expect(response.status()).toBe(200);
    const text = await response.text(); expect(text).not.toContain(privateText); expect(text).not.toMatch(/"ai[^" ]*"\s*:/i);
    const body = JSON.parse(text) as { data: Record<string, unknown> };
    if (released) { expect(body.data.finalScore).toBe(0); expect(body.data.tutorFeedback).toBe(reviewed[0]); expect(body.data.releasedAt).toBeTruthy(); }
    else {
      for (const field of ['finalScore', 'tutorFeedback', 'tutorCorrection', 'tutorRubric', 'markedAt', 'releasedAt']) expect(text).not.toContain(`"${field}"`);
      for (const value of reviewed) expect(text).not.toContain(value);
    }
  };
  await raw(false);
  for (const actor of ['foreign', 'foreignTutor', 'csrm'] as const) {
    const response = await request.get(`${realApi}/api/v1/lms/writing_submissions/${runtime.submissionId}`, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } });
    expect([401, 403, 404]).toContain(response.status());
    const text = await response.text(); for (const secret of [...reviewed, privateText, 'Own journey writing.']) expect(text).not.toContain(secret);
  }
  const tutor = await request.get(`${realApi}/api/v1/lms/writing_submissions/${runtime.submissionId}`, { headers: { authorization: `Bearer ${runtime.credentials.tutor}` } });
  expect(tutor.status()).toBe(200);
  await runtime.session(context);
  const initial = await page.goto(path); const ssr = await initial!.text();
  for (const value of [...reviewed, privateText, 'finalScore', 'tutorFeedback', 'tutorRubric']) expect(ssr).not.toContain(value);
  await expect(page.getByRole('region', { name: 'Writing feedback', exact: true })).toContainText('Feedback is not available yet.');
  const payloads: Promise<string>[] = [];
  page.on('response', response => { if (response.headers()['content-type']?.includes('text/x-component')) payloads.push(response.text().catch(() => '')); });
  // A body the browser discarded on navigation cannot be read back; the explicit SSR and RSC reads below cover each state.
  const initialRsc = await page.request.get(path, { headers: { RSC: '1' } });
  expect(initialRsc.status()).toBe(200);
  for (const value of [...reviewed, privateText, 'finalScore', 'tutorFeedback', 'tutorRubric']) expect(await initialRsc.text()).not.toContain(value);
  await runtime.transition('publish'); await raw(true);
  await page.getByRole('button', { name: 'Refresh feedback' }).click();
  await expect(page.getByText(/^Score: 0 out of \d+$/)).toBeVisible();
  await expect(page.getByText(reviewed[0], { exact: true })).toBeVisible();
  expect(await page.content()).not.toContain(privateText);
  await runtime.transition('reset'); await raw(false);
  payloads.length = 0;
  const resetResponse = page.waitForResponse(response => response.request().isNavigationRequest() && response.url().includes(path));
  await page.getByRole('button', { name: 'Refresh feedback' }).click();
  const resetSsr = await (await resetResponse).text();
  await expect(page.getByRole('region', { name: 'Writing feedback', exact: true })).toContainText('Feedback is not available yet.');
  for (const value of [...reviewed, privateText, 'finalScore', 'tutorFeedback', 'tutorRubric']) { expect(resetSsr).not.toContain(value); expect(await page.content()).not.toContain(value); }
  for (const body of await Promise.all(payloads)) for (const secret of [...reviewed, privateText]) expect(body).not.toContain(secret);
  const resetRsc = await page.request.get(path, { headers: { RSC: '1' } });
  expect(resetRsc.status()).toBe(200);
  for (const value of [...reviewed, privateText, 'finalScore', 'tutorFeedback', 'tutorRubric']) expect(await resetRsc.text()).not.toContain(value);
  await runtime.transition('mark'); await runtime.transition('publish');
  await page.getByRole('button', { name: 'Refresh feedback' }).click();
  await expect(page.getByText(/^Score: 0 out of \d+$/)).toBeVisible();
  await runtime.transition('revoke'); await page.getByRole('button', { name: 'Refresh feedback' }).click();
  // With the enrolment revoked, the homework page says so and shows no writing.
  await expect(page.getByText('You are not enrolled in a class yet.', { exact: true })).toBeVisible();
  for (const value of [...reviewed, privateText, 'Own journey writing.']) expect(await page.content()).not.toContain(value);
  // Tutor-only session cannot render the Student route even though its class-scoped API read above succeeded.
  await runtime.session(context, 'tutor'); await page.goto(path);
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toHaveCount(0);
  await runtime.transition('enrolTutor'); await page.goto(`/submissions/${runtime.tutorSubmissionId}`);
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toContainText('Own enrolled Tutor writing.');
  for (const secret of [...reviewed, privateText, 'Own journey writing.']) expect(await page.content()).not.toContain(secret);
  await page.goto(path);
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toHaveCount(0);
  for (const secret of [...reviewed, privateText, 'Own journey writing.']) expect(await page.content()).not.toContain(secret);
});


test('media actual Strapi admits distinct playback metadata and refuses foreign, wrong-application and revoked access', async ({ page, context, request }) => {
  const media = await runtime.prepareMedia(privatePdfFixture());
  await page.route('https://vod.vimeocdn.com/**', route => route.abort());
  const rows = [
    { api: `class_recordings/${media.recordingId}`, path: `/recordings/${media.recordingId}?classId=${media.classId}`, title: 'Private journey recording' },
    { api: `homework_videos/${media.videoId}`, path: `/homework-videos/${media.videoId}?classId=${media.classId}`, title: 'Private journey homework video' },
  ];
  for (const row of rows) {
    for (const actor of ['foreign', 'foreignTutor', 'csrm'] as const) {
      const response = await request.get(`${realApi}/api/v1/lms/${row.api}`, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } });
      expect([401, 403, 404]).toContain(response.status()); expect(await response.text()).not.toMatch(/Admitted journey video|playbackUrl|vimeocdn/);
    }
    const response = await request.get(`${realApi}/api/v1/lms/${row.api}`, { headers: { authorization: `Bearer ${runtime.credentials.student}` } });
    expect(response.status()).toBe(200); expect(await response.json()).toMatchObject({ data: { title: row.title, playbackUrl: 'https://vod.vimeocdn.com/local-fixture.wav' } });
    await runtime.session(context); await page.goto(row.path); await expect(page.locator('video')).toBeVisible();
    const html = await page.content(); for (const token of Object.values(runtime.credentials)) expect(html).not.toContain(token);
    expect(html).not.toContain(realApi);
    await expect(page.getByRole('note')).toContainText('An accessible version is not available');
  }
  await runtime.transition('revoke');
  await page.getByRole('button', { name: 'Refresh playback access' }).click();
  await expect(page.locator('video')).toHaveCount(0); await expect(page.getByRole('heading', { name: 'Page unavailable' })).toBeVisible();
  for (const row of rows) {
    const response = await request.get(`${realApi}/api/v1/lms/${row.api}`, { headers: { authorization: `Bearer ${runtime.credentials.student}` } });
    expect([401, 403, 404]).toContain(response.status()); expect(await response.text()).not.toContain('playbackUrl');
    await page.goto(row.path); await expect(page.locator('video')).toHaveCount(0); expect(await page.content()).not.toContain('Admitted journey video');
  }
});

test('test detail actual Strapi resolves a cold id beyond 100 rows with no attempt and preserves result admission', async ({ page, context, request }) => {
  const fixture = await runtime.prepareTestDetail();
  const url = `${realApi}/api/v1/lms/online_tests/${fixture.testId}`;
  const headers = { authorization: `Bearer ${runtime.credentials.student}` };
  const safe = (value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      expect(/^(ai|tutor)/i.test(key) || ['isCorrect', 'correctOptionIndices', 'correctOptionTexts', 'explanation', 'solution', 'solutions', 'score', 'answers', 'student', 'attempts'].includes(key)).toBe(false);
      safe(child);
    }
  };
  const list = await request.get(`${realApi}/api/v1/lms/online_tests?pageSize=100`, { headers });
  expect(list.status()).toBe(200);
  expect((await list.json() as { data: { documentId: string }[] }).data.some(row => row.documentId === fixture.testId)).toBe(false);
  // A new request context reads directly by id without a parent id, catalogue cache or test page.
  const initial = await request.get(url, { headers }); expect(initial.status()).toBe(200);
  expect(initial.headers()['cache-control']).toBe('private, no-store');
  const definition: unknown = await initial.json(); safe(definition);
  expect(definition).toMatchObject({ data: { documentId: fixture.testId, questions: [{ documentId: fixture.questionId, body: 'Cold definition question' }] } });
  await runtime.session(context); await page.goto(`/tests/${fixture.testId}`);
  await expect(page.getByRole('heading', { name: 'Cold definition test', exact: true })).toBeVisible();
  expect(await page.content()).not.toContain('Cold definition question');
  await runtime.transition('assertNoTestAttempt');
  for (const actor of ['foreign', 'tutor', 'foreignTutor', 'csrm'] as const) {
    const refused = await request.get(url, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } });
    expect(refused.status()).toBe(403); expect(await refused.text()).not.toContain('Cold definition question');
  }
  expect((await request.get(`${url}/result`, { headers })).status()).toBe(403);
  const start = await request.post(`${url}/attempts`, { headers, data: { data: {} } });
  expect(start.status()).toBe(200); const attempt = await start.json() as { data: { documentId: string } };
  expect((await request.get(`${url}/result`, { headers })).status()).toBe(403);
  const submit = await request.post(`${url}/attempts/${attempt.data.documentId}/submit`, { headers, data: { data: {} } });
  expect(submit.status()).toBe(200);
  expect((await request.get(`${url}/result`, { headers })).status()).toBe(200);
  const submitted = await request.get(url, { headers }); expect(submitted.status()).toBe(200);
  const after: unknown = await submitted.json(); safe(after); expect(after).toEqual(definition);
  await page.reload(); await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Test submitted.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View your result', exact: true })).toHaveAttribute('href', `/tests/${fixture.testId}/result`);
  expect(await page.content()).not.toContain('Withheld definition explanation');
  await runtime.transition('assertUniqueTestAttempt');
  const foreignResult = await request.get(`${url}/result`, { headers: { authorization: `Bearer ${runtime.credentials.foreign}` } });
  expect(foreignResult.status()).toBe(403);
  await runtime.transition('revoke');
  const revoked = await request.get(url, { headers }); expect(revoked.status()).toBe(403);
  expect(await revoked.text()).not.toContain('Cold definition question');
  await runtime.session(context, 'csrm'); await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Access unavailable', exact: true })).toBeVisible();
});

test('test start actual Strapi admits explicit unique start/resume and denies foreign, revoked and wrong-application access', async ({ page, context, request }) => {
  const fixture = await runtime.prepareTestDetail();
  const path = `/tests/${fixture.testId}`, url = `${realApi}/api/v1/lms/online_tests/${fixture.testId}`;
  const headers = { authorization: `Bearer ${runtime.credentials.student}` };
  const start = () => page.getByRole('button', { name: 'Start / Resume test', exact: true });
  await runtime.session(context); const initial = await page.goto(path); const initialBody = await initial!.text();
  await expect(page.getByRole('heading', { name: 'Cold definition test', exact: true })).toBeVisible();
  for (const value of ['Cold definition question', 'Withheld definition explanation', '"isCorrect"', '"score"']) expect(initialBody).not.toContain(value);
  await runtime.transition('assertNoTestAttempt');
  await expect(start()).toBeEnabled(); await start().evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByRole('region', { name: 'Online test player', exact: true })).toBeVisible();
  await runtime.transition('assertUniqueTestAttempt');
  const replay = await request.post(`${url}/attempts`, { headers, data: { data: {} } }); expect(replay.status()).toBe(200);
  const first = await replay.json() as { data: { documentId: string; startedAt: string } };
  await page.reload(); await expect(start()).toBeEnabled(); await start().click();
  await expect(page.getByRole('region', { name: 'Online test player', exact: true })).toBeVisible();
  const again = await request.post(`${url}/attempts`, { headers, data: { data: {} } }); expect(again.status()).toBe(200);
  const second = await again.json() as typeof first; expect(second.data.documentId).toBe(first.data.documentId); expect(second.data.startedAt).toBe(first.data.startedAt);
  const activePlayer = page.getByRole('region', { name: 'Online test player', exact: true });
  const choice = activePlayer.getByRole('radio').first(); await choice.check();
  await expect(activePlayer.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  const persisted = await request.post(`${url}/attempts`, { headers, data: { data: {} } });
  expect(persisted.status()).toBe(200);
  expect((await persisted.json() as { data: { answers: { selectedOptionIndices: number[] }[] } }).data.answers.some(answer => answer.selectedOptionIndices.includes(0))).toBe(true);
  await page.reload(); await expect(start()).toBeEnabled(); await start().click();
  await expect(activePlayer.getByRole('radio').first()).toBeChecked();
  await runtime.transition('assertUniqueTestAttempt');
  await page.reload(); await expect(start()).toBeEnabled(); await runtime.transition('assertUniqueTestAttempt');
  for (const actor of ['foreign', 'tutor', 'foreignTutor', 'csrm'] as const) {
    const refused = await request.post(`${url}/attempts`, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` }, data: { data: {} } });
    expect(refused.status()).toBe(403);
    await runtime.session(context, actor); await page.goto(path);
    // QA-06: a refused test is the uniform 404 page; another application's session keeps Access unavailable.
    await expect(page.getByRole('heading', { name: actor === 'csrm' ? 'Access unavailable' : 'Page unavailable', exact: true })).toBeVisible(); await expect(start()).toHaveCount(0);
  }
  // Enrolment in a separate Student class does not permit the Tutor's linked class test.
  await runtime.transition('enrolTutor'); await runtime.session(context, 'tutor'); await page.goto(path);
  await expect(page.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
  await page.goto(`/tests/${fixture.tutorTestId}`); await expect(start()).toBeEnabled(); await start().click();
  await expect(page.getByRole('region', { name: 'Online test player', exact: true })).toBeVisible();
  const entranceUrl = `${realApi}/api/v1/lms/online_tests/${fixture.entranceTestId}`;
  await runtime.session(context); await page.goto(`/tests/${fixture.entranceTestId}`); await expect(start()).toBeEnabled();
  await runtime.transition('revokeTestAssignment'); await start().click(); await expect(page.getByRole('region', { name: 'Test attempt' }).getByRole('alert')).toContainText('This test is not available to you');
  for (const suffix of ['', '/attempts']) {
    const response = suffix ? await request.post(entranceUrl + suffix, { headers, data: { data: {} } }) : await request.get(entranceUrl, { headers }); expect(response.status()).toBe(403);
  }
  await page.goto(path); await expect(start()).toBeEnabled();
  await runtime.transition('revoke'); await start().click(); await expect(page.getByRole('region', { name: 'Test attempt' }).getByRole('alert')).toContainText('This test is not available to you');
  await expect(page.getByRole('heading', { name: 'Cold definition test', exact: true })).toHaveCount(0);
  expect((await request.post(`${url}/attempts`, { headers, data: { data: {} } })).status()).toBe(403);
  await runtime.transition('assertUniqueTestAttempt');
});

test('test result actual Strapi gates release, acknowledges untimed submit, serves cold analysis and explicitly materializes once', async ({ page, context, request }) => {
  const fixture = await runtime.prepareTestDetail();
  const path = `/tests/${fixture.testId}`, url = `${realApi}/api/v1/lms/online_tests/${fixture.testId}`;
  const headers = { authorization: `Bearer ${runtime.credentials.student}` };
  const secret = 'Withheld definition explanation';
  const prerelease = (value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      expect(['isCorrect', 'correctOptionIndices', 'correctOptionTexts', 'explanation', 'score', 'analysis', 'solution', 'solutions'].includes(key)).toBe(false);
      prerelease(child);
    }
  };
  const detail = await request.get(url, { headers }); expect(detail.status()).toBe(200);
  const definition: unknown = await detail.json(); prerelease(definition);
  const start = await request.post(`${url}/attempts`, { headers, data: { data: {} } }); expect(start.status()).toBe(200);
  const started = await start.json() as { data: { documentId: string } }; prerelease(started);
  const attemptId = started.data.documentId;
  const save = await request.put(`${url}/attempts/${attemptId}`, { headers, data: { data: { answers: [{ questionId: fixture.questionId, selectedOptionIndices: [1] }] } } }); expect(save.status()).toBe(200); prerelease(await save.json());
  const inProgress = await request.get(`${url}/result`, { headers }); expect(inProgress.status()).toBe(403); expect(await inProgress.text()).not.toContain(secret);
  await runtime.session(context);
  for (const suffix of ['result', 'analysis']) {
    const response = await page.goto(`${path}/${suffix}`); const html = await response!.text();
    // QA-06: a result the API refuses (still in progress) is the uniform 404 page.
    await expect(page.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
    for (const withheld of [secret, 'Cold definition question', 'Correct options: One']) expect(html).not.toContain(withheld);
  }
  for (const actor of ['foreign', 'tutor', 'foreignTutor', 'csrm'] as const) {
    const response = await request.get(`${url}/result`, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } }); expect(response.status()).toBe(403); expect(await response.text()).not.toContain(secret);
  }
  await page.goto(path); await page.getByRole('button', { name: 'Start / Resume test', exact: true }).click();
  const player = page.getByRole('region', { name: 'Online test player', exact: true }); await expect(player).toBeVisible(); await expect(player.getByRole('timer')).toHaveCount(0);
  await expect(player.getByRole('radio', { name: 'Two', exact: true })).toBeChecked();
  const payloads: Promise<string>[] = [];
  page.on('response', response => { if (response.headers()['content-type']?.includes('text/x-component')) payloads.push(response.text().catch(() => '')); });
  await player.getByRole('button', { name: 'Submit test', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Submit this test?', exact: true }); await expect(dialog).toContainText('1 answered; 0 unanswered');
  await dialog.getByRole('button', { name: 'Confirm submit', exact: true }).click();
  const result = page.getByRole('region', { name: 'Test result', exact: true }); await expect(result).toContainText('Submitted');
  const released = await request.get(`${url}/result`, { headers }); expect(released.status()).toBe(200);
  const grading = await released.json() as { data: { documentId: string; attemptStatus: string; score: number; analysis: { questionId: string; isCorrect: boolean; pointsAwarded: number; explanation: string }[] } };
  expect(grading).toMatchObject({ data: { documentId: attemptId, attemptStatus: 'SUBMITTED', score: 0, analysis: [{ questionId: fixture.questionId, isCorrect: false, pointsAwarded: 0, explanation: secret }] } });
  const safeAfter = await request.get(url, { headers }); expect(safeAfter.status()).toBe(200); const after: unknown = await safeAfter.json(); prerelease(after); expect(after).toEqual(definition);
  // Cold result and analysis require no parent id or warmed catalogue state.
  await page.goto(`${path}/analysis`); await expect(page).toHaveURL(new RegExp(`${path}/result$`)); await expect(result).toContainText(secret); await expect(result).toContainText('Your answer: Two'); await expect(result).toContainText('Correct answer: One');
  const rsc = await page.request.get(`${path}/result`, { headers: { RSC: '1' } }); expect(rsc.status()).toBe(200); expect(await rsc.text()).toContain(secret);
  const setsUrl = `${realApi}/api/v1/lms/question_sets`;
  const beforePractice = await request.get(setsUrl, { headers }); expect(beforePractice.status()).toBe(200); const beforeSets = await beforePractice.json() as { data: { items?: { question?: { documentId?: string } }[] }[] };
  // UI16-20: submitting already adds the missed question; the explicit add below repairs older tests without duplicating it.
  expect(beforeSets.data.flatMap(set => set.items ?? []).filter(item => item.question?.documentId === fixture.questionId)).toHaveLength(1);
  const practice = page.getByRole('region', { name: 'Add missed questions', exact: true });
  for (let i = 0; i < 2; i++) {
    await practice.getByRole('button', { name: 'Add missed questions', exact: true }).click(); await expect(practice.getByRole('status')).toContainText('Your missed questions are ready to practise');
    const sets = await request.get(setsUrl, { headers }); expect(sets.status()).toBe(200); const body = await sets.json() as typeof beforeSets;
    expect(body.data.flatMap(set => set.items ?? []).filter(item => item.question?.documentId === fixture.questionId)).toHaveLength(1);
  }
  await practice.getByRole('link', { name: 'Open practice', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Practice', exact: true })).toBeVisible();
  await runtime.transition('assertUniqueTestAttempt');
  for (const actor of ['foreign', 'csrm'] as const) {
    const refused = await request.get(`${url}/result`, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } }); expect(refused.status()).toBe(403); expect(await refused.text()).not.toContain(secret);
    await runtime.session(context, actor); const response = await page.goto(`${path}/analysis`); const html = await response!.text();
    await expect(page.getByRole('heading', { name: actor === 'csrm' ? 'Access unavailable' : 'Page unavailable', exact: true })).toBeVisible(); expect(html).not.toContain(secret);
  }
  // The assigned entrance test has the same submitted-owned release gate, including fresh revocation.
  const entrance = `${realApi}/api/v1/lms/online_tests/${fixture.entranceTestId}`;
  const entranceStart = await request.post(`${entrance}/attempts`, { headers, data: { data: {} } }); expect(entranceStart.status()).toBe(200);
  const entranceAttempt = await entranceStart.json() as typeof started;
  expect((await request.post(`${entrance}/attempts/${entranceAttempt.data.documentId}/submit`, { headers, data: { data: {} } })).status()).toBe(200);
  expect((await request.get(`${entrance}/result`, { headers })).status()).toBe(200);
  // lms-phase-16-student-clarity item 5: the result rechecks current scope, so owning a submitted attempt is not enough once the
  // entrance assignment is revoked or the Student leaves the class; both the result and the definition refuse.
  await runtime.transition('revokeTestAssignment'); expect((await request.get(`${entrance}/result`, { headers })).status()).toBe(403); expect((await request.get(entrance, { headers })).status()).toBe(403);
  await runtime.session(context); await page.goto(`/tests/${fixture.entranceTestId}/result`); await expect(page.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible();
  await runtime.transition('revoke'); expect((await request.get(`${url}/result`, { headers })).status()).toBe(403); expect((await request.get(url, { headers })).status()).toBe(403);
  await page.goto(`${path}/analysis`); await expect(page.getByRole('heading', { name: 'Page unavailable', exact: true })).toBeVisible(); expect(await page.content()).not.toContain(secret);
  for (const body of await Promise.all(payloads)) for (const token of Object.values(runtime.credentials)) expect(body).not.toContain(token);
});

test('closure actual Strapi composes persisted writing, practice, progress and class notices with current scope on every action', async ({ page, context, request }) => {
  const testFixture = await runtime.prepareTestDetail();
  const fixture = await runtime.prepareClosure();
  const resources = ['score_trend', 'mastery', 'subject_level_stats'];
  const foreignProgress = new Map<string, unknown>();
  for (const resource of resources) {
    const before = await request.get(`${realApi}/api/v1/lms/progress/${resource}`, { headers: { authorization: `Bearer ${runtime.credentials.foreign}` } }); expect(before.status()).toBe(200);
    foreignProgress.set(resource, await before.json());
  }
  const headers = { authorization: `Bearer ${runtime.credentials.student}` };
  await runtime.session(context); await page.goto(`/homework/${fixture.homeworkId}`);
  const editor = page.getByRole('region', { name: 'Writing editor', exact: true });
  await editor.getByLabel('Your writing', { exact: true }).fill('Private closure draft survives navigation.');
  const save = await captureStudentAction(page, () => editor.getByRole('button', { name: 'Save draft', exact: true }).click());
  await expect(editor.getByRole('status')).toContainText('Saved');
  await page.goto(`/classes/${fixture.classId}`); await page.goto(`/homework/${fixture.homeworkId}`);
  await expect(editor.getByLabel('Your writing', { exact: true })).toHaveValue('Private closure draft survives navigation.');
  await editor.getByRole('button', { name: 'Submit writing', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit writing', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Your submitted writing' })).toContainText('Private closure draft survives navigation.');

  const path = `/tests/${testFixture.testId}`;
  await page.goto(path);
  const start = await captureStudentAction(page, () => page.getByRole('button', { name: 'Start / Resume test', exact: true }).click());
  const player = page.getByRole('region', { name: 'Online test player', exact: true });
  await player.getByRole('radio', { name: 'Two', exact: true }).check();
  await expect(player.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  await player.getByRole('button', { name: 'Submit test', exact: true }).click();
  await page.getByRole('alertdialog', { name: 'Submit this test?', exact: true }).getByRole('button', { name: 'Confirm submit', exact: true }).click();
  const result = page.getByRole('region', { name: 'Test result', exact: true }); await expect(result).toContainText('Submitted');
  await expect(result.getByRole('heading', { name: 'Your answers', exact: true })).toBeVisible();
  const materialize = page.getByRole('region', { name: 'Add missed questions', exact: true });
  const add = await captureStudentAction(page, () => materialize.getByRole('button', { name: 'Add missed questions', exact: true }).click());
  await expect(materialize.getByRole('status')).toContainText('Your missed questions are ready to practise', { timeout: 30_000 });
  const sets = await request.get(`${realApi}/api/v1/lms/question_sets`, { headers }); expect(sets.status()).toBe(200);
  const body = await sets.json() as { data: { subjectLevel: { subject: { documentId: string } }; items?: { question?: { documentId?: string } }[] }[] };
  const set = body.data.find(row => row.items?.some(item => item.question?.documentId === testFixture.questionId)); expect(set).toBeDefined();
  await page.goto(`/practice/${set!.subjectLevel.subject.documentId}`);
  await expect(page.getByRole('region', { name: 'Question prompt' })).toContainText('Cold definition question');
  await page.getByRole('radio', { name: 'One', exact: true }).check();
  const answer = await captureStudentAction(page, () => page.getByRole('button', { name: 'Check answer', exact: true }).click());
  await expect(page.getByRole('status').filter({ hasText: /^Correct$/ })).toBeVisible();
  await page.goto('/progress');
  await expect(page.locator('[role="region"][aria-label$=" test scores table"]').first().locator('table')).toContainText('0%');
  await expect(page.locator('[role="region"][aria-label="Topic results table"]').locator('table')).toContainText('0%');
  for (const resource of resources) {
    const own = await request.get(`${realApi}/api/v1/lms/progress/${resource}`, { headers }); expect(own.status()).toBe(200);
    const foreign = await request.get(`${realApi}/api/v1/lms/progress/${resource}`, { headers: { authorization: `Bearer ${runtime.credentials.foreign}` } }); expect(foreign.status()).toBe(200);
    expect(await foreign.json()).toEqual(foreignProgress.get(resource));
    if (resource === 'mastery') expect(await own.json()).toMatchObject({ data: expect.arrayContaining([expect.objectContaining({ knowledgePointId: fixture.knowledgePointId })]) });
  }
  const noticePath = `/announcements/${fixture.announcementId}?classId=${fixture.classId}`;
  await page.goto(`/classes/${fixture.classId}`);
  await page.getByRole('region', { name: 'Announcements', exact: true }).getByRole('link', { name: 'Closure class notice', exact: true }).click();
  await expect(page).toHaveURL(noticePath); await expect(page.getByRole('region', { name: 'Announcement body' })).toHaveText('Private closure class instructions.');
  const noticeApi = `${realApi}/api/v1/lms/announcements/${fixture.announcementId}?classId=${fixture.classId}`;
  for (const actor of ['foreign', 'foreignTutor', 'csrm'] as const) {
    const refused = await request.get(noticeApi, { headers: { authorization: `Bearer ${runtime.credentials[actor]}` } }); expect([401, 403, 404]).toContain(refused.status()); expect(await refused.text()).not.toContain('Private closure class instructions.');
  }
  await runtime.session(context, 'foreign'); await page.goto('/dashboard');
  for (const action of [save, start, add, answer]) {
    const payload = await replayStudentAction(context, action); expect(payload).toMatch(/refused|replaced/);
    for (const secret of ['Private closure draft survives navigation.', 'Withheld definition explanation', 'Private closure class instructions.']) expect(payload).not.toContain(secret);
  }
  for (const route of [noticePath, `${path}/analysis`, `/homework/${fixture.homeworkId}`]) {
    const response = await page.goto(route); expect(await response!.text()).not.toContain('Private closure draft survives navigation.');
    for (const secret of ['Private closure class instructions.', 'Withheld definition explanation']) expect(await page.content()).not.toContain(secret);
  }
  await runtime.session(context); await page.goto(path);
  const currentStart = await captureStudentAction(page, () => page.getByRole('button', { name: 'Start / Resume test', exact: true }).click());
  await expect(page.getByRole('region', { name: 'Test attempt', exact: true }).getByRole('status')).toContainText('Test submitted.');
  await page.goto(noticePath); await expect(page.getByRole('article')).toBeVisible();
  await runtime.transition('revoke');
  expect(await replayStudentAction(context, currentStart)).toContain('refused');
  for (const action of [save, start, add, answer]) expect(await replayStudentAction(context, action)).toMatch(/refused|replaced/);
  await page.reload(); await expect(page.getByRole('heading', { name: 'Announcement unavailable', exact: true })).toBeVisible(); await expect(page.getByRole('article')).toHaveCount(0);
  for (const resource of [`writing_homeworks/${fixture.homeworkId}`, `announcements/${fixture.announcementId}?classId=${fixture.classId}`, `online_tests/${testFixture.testId}`]) {
    const revoked = await request.get(`${realApi}/api/v1/lms/${resource}`, { headers }); expect([403, 404]).toContain(revoked.status());
  }
  await runtime.transition('assertUniqueTestAttempt');
});

// Plan 16-14 (phase16): actual-Strapi postconditions for approved items 3, 5 and 6, with scope refusal after revocation.
test('phase16 actual Strapi adds missed questions on submit, serves a self-contained result, counts a committed practice answer once and refuses after revocation', async ({ page, context, request }) => {
  const fixture = await runtime.prepareTestDetail();
  const closure = await runtime.prepareClosure();
  const url = `${realApi}/api/v1/lms/online_tests/${fixture.testId}`, api = `${realApi}/api/v1/lms`;
  const headers = { authorization: `Bearer ${runtime.credentials.student}` };
  type Sets = { data: { documentId: string; subjectLevel: { subject: { documentId: string } }; items?: { documentId: string; question?: { documentId?: string } }[] }[] };
  type Mastery = { data: { knowledgePointId: string; correct: number; total: number }[] };
  const sets = async () => (await (await request.get(`${api}/question_sets`, { headers })).json()) as Sets;
  const mastery = async () => ((await (await request.get(`${api}/progress/mastery`, { headers })).json()) as Mastery).data.find(row => row.knowledgePointId === closure.knowledgePointId);
  const missed = (body: Sets) => body.data.flatMap(set => (set.items ?? []).filter(item => item.question?.documentId === fixture.questionId).map(item => ({ set, item })));
  expect(missed(await sets())).toHaveLength(0);
  const before = await mastery();

  // A wrong answer, submitted explicitly through the API the player uses.
  const start = await request.post(`${url}/attempts`, { headers, data: { data: {} } }); expect(start.status()).toBe(200);
  const attemptId = (await start.json() as { data: { documentId: string } }).data.documentId;
  expect((await request.put(`${url}/attempts/${attemptId}`, { headers, data: { data: { answers: [{ questionId: fixture.questionId, selectedOptionIndices: [1] }] } } })).status()).toBe(200);
  const submit = await request.post(`${url}/attempts/${attemptId}/submit`, { headers, data: { data: { submissionOrigin: 'EXPLICIT' } } }); expect(submit.status()).toBe(200);

  // Item 6: the missed question is already in practice before any result visit, exactly once.
  const afterSubmit = missed(await sets()); expect(afterSubmit).toHaveLength(1);
  // Item 5: the result carries its own definition, subject-level and the stored first origin; a replay changes neither.
  const read = async () => (await (await request.get(`${url}/result`, { headers })).json()) as { data: { documentId: string; submissionOrigin: string; definition: { documentId: string; questions: unknown[] }; subjectLevel: { subject: { documentId: string } } } };
  const result = await read();
  expect(result.data).toMatchObject({ documentId: attemptId, submissionOrigin: 'EXPLICIT', definition: { documentId: fixture.testId } });
  expect(result.data.definition.questions).toHaveLength(1); expect(result.data.subjectLevel.subject.documentId).toBeTruthy();
  const replay = await request.post(`${url}/attempts/${attemptId}/submit`, { headers, data: { data: { submissionOrigin: 'TIMER_EXPIRED' } } });
  expect([200, 400, 409]).toContain(replay.status());
  expect((await read()).data.submissionOrigin).toBe('EXPLICIT');
  expect(missed(await sets())).toHaveLength(1);
  await runtime.transition('assertUniqueTestAttempt');

  // The page renders that result: Submitted, the stored marks, the wrong answer and no timer claim.
  await runtime.session(context);
  await page.goto(`/tests/${fixture.testId}/result`);
  const region = page.getByRole('region', { name: 'Test result', exact: true });
  await expect(region.getByText('Submitted', { exact: true })).toBeVisible();
  await expect(region).toContainText('0 out of 1 (0%)');
  await expect(region.getByRole('heading', { level: 3 })).toContainText(['Wrong']);
  await expect(region).not.toContainText('Time ran out');
  await expect(page.getByRole('link', { name: 'Analysis', exact: true })).toHaveCount(0);

  // Item 3: one committed practice answer adds one observation to the topic; replaying its request id adds none.
  const [{ set, item }] = afterSubmit;
  const body = { data: { requestId: `phase16-${attemptId}`, questionSetId: set.documentId, itemId: item.documentId, questionId: fixture.questionId, selectedOptionIndices: [0] } };
  const answer = await request.post(`${api}/practice/${set.subjectLevel.subject.documentId}/attempts`, { headers, data: body }); expect(answer.status()).toBe(200);
  const counted = await mastery(); expect(counted).toBeDefined();
  expect(counted!.total).toBe((before?.total ?? 0) + 2); // the submitted test answer and the practice answer
  expect(counted!.correct).toBe((before?.correct ?? 0) + 1);
  const again = await request.post(`${api}/practice/${set.subjectLevel.subject.documentId}/attempts`, { headers, data: body }); expect([200, 409]).toContain(again.status());
  expect(await mastery()).toEqual(counted);

  // Revoked class membership: the result, the page and a practice answer are all refused, with no data.
  await runtime.transition('revoke');
  const refused = await request.get(`${url}/result`, { headers }); expect(refused.status()).toBe(403); expect(await refused.text()).not.toContain('Cold definition question');
  const response = await page.goto(`/tests/${fixture.testId}/result`); expect(response?.status()).toBe(404);
  expect(await page.content()).not.toContain('Cold definition question');
  const late = await request.post(`${api}/practice/${set.subjectLevel.subject.documentId}/attempts`, { headers, data: { data: { ...body.data, requestId: `phase16-late-${attemptId}` } } });
  expect(late.status()).toBe(403);
});
