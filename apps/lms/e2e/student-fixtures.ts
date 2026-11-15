import { localPlaybackFixture } from './local-playback-fixture';
import { privatePdfFixture } from './private-pdf-fixture';
import { privateImageFixture } from './private-image-fixture';
import type { components } from '../src/lib/api/generated/schema';
import type { Server } from 'node:http';
import { test } from '@playwright/test';
import { journeyEnabled, seed, startApiFixture, state, type JourneyExtension } from './fixtures';
export { signIn, openNavigation, journeyEnabled, seed, state } from './fixtures';

export const homeworkA = 'h'.repeat(24);
export const homeworkB = 'i'.repeat(24);
export const ownSubmissionId = 's'.repeat(24);
export const longPrompt = '<script>plain prompt text</script>\n' + 'Explain every step in your reasoning. '.repeat(120);
export const mathPrompt = String.raw`Explain \(a^2+b^2=c^2\). A pencil costs $5.

\[\frac{1}{2}\] trailing explanation

<script>untrusted prompt</script>

![private](https://untrusted.example/private.png)

[unsafe](javascript:alert(1))

[Safe reference](https://example.com/reference)`;
export type WritingScenario = 'math' | 'normal' | 'empty' | 'many' | 'long' | 'slow' | 'malformed' | 'refused' | 'missing' | 'expired' | 'rate-limited' | 'failure' | 'media' | 'partial' | 'membership-unavailable' | 'new-draft' | 'save-slow' | 'save-failure' | 'lost-create' | 'lost-submit' | 'submit-failure' | 'save-expired' | 'submit-expired' | 'private-image' | 'private-image-failure';
type FixtureSubmission = { documentId: string; submissionText: string; submissionStatus: 'DRAFT' | 'SUBMITTED'; writingHomework: { documentId: string }; submittedAt?: string };
export const releaseFixture = { state: 'unreleased' as 'unreleased' | 'released' | 'partial' | 'malformed', feedback: 'Reviewed fixture feedback', correction: '<script>Reviewed fixture correction</script>', advisory: 'Private fixture advisory' };
export const writingState: { scenario: WritingScenario; submissions: Record<string, FixtureSubmission[]>; writes: { method: string; body: unknown }[] } = { scenario: 'normal', submissions: {}, writes: [] };
// Same fixed memberships as the shell fixture: Tutor class visibility is never enrolment.
const studentClass: Record<string, string | undefined> = {
  'student-one': seed.classA, 'student-two': seed.classB, 'tutor-student': seed.classB,
  tutor: undefined, 'tutor-analyst': undefined, 'no-enrolment': undefined,
};
export const practiceState = {
  scenario: 'normal' as 'normal' | 'empty' | 'no-subjects' | 'failure' | 'malformed' | 'lost-answer' | 'rate-limited' | 'multiple' | 'long' | 'media' | 'refused' | 'slow-answer' | 'private-image' | 'private-image-failure',
  writes: [] as unknown[], attempts: new Map<string, { body: string; data: components['schemas']['LmsQuestionAttemptSafe'] }>(),
};
export const onlineTestA = 't'.repeat(24), onlineTestB = 'b'.repeat(24), coldTestId = 'c'.repeat(24);
export const onlineTestState = {
  scenario: 'normal' as 'normal' | 'empty' | 'many' | 'lost-start' | 'slow-start' | 'submitted' | 'refused' | 'expired' | 'missing' | 'rate-limited' | 'failure' | 'malformed' | 'incomplete' | 'unknown-status' | 'multiple' | 'long-test' | 'expired-attempt' | 'slow-save' | 'lost-save' | 'save-conflict' | 'malformed-save' | 'lost-submit' | 'unconfirmed-submit' | 'session-submit' | 'slow-submit' | 'malformed-result' | 'partial-result' | 'untimed',
  materialized: new Set<string>(), practiceWrites: [] as unknown[],
  writes: [] as unknown[], attempts: new Map<string, { documentId: string; attemptStatus: 'IN_PROGRESS' | 'SUBMITTED'; startedAt: string; elapsedSeconds: number; answers: { question: { documentId: string }; selectedOptionIndices: number[] }[] }>(),
};
function testDefinition(documentId: string) {
  return { documentId, title: documentId === coldTestId ? 'Cold assigned test' : 'Own assigned test', testType: 'MODULE' as const, deliveryMode: 'ONLINE' as const, ...(onlineTestState.scenario === 'untimed' ? {} : { durationSeconds: 600 }),
    startDate: '2026-11-01T09:00:00Z', dueDate: '2026-11-30T09:00:00Z', passages: [],
    questions: [{ documentId: 'q'.repeat(24), body: 'Unrendered question body', answerMode: 'SINGLE' as const, options: [{ text: 'One' }, { text: 'Two' }] }],
  };
}
export const materialA = 'd'.repeat(24), materialB = 'e'.repeat(24), materialFile = 'g'.repeat(24), materialFileB = 'z'.repeat(24);
export const recordingA = 'r'.repeat(24), recordingB = 'n'.repeat(24), videoA = 'v'.repeat(24), videoB = 'o'.repeat(24);
export const playbackState = { scenario: 'normal' as 'normal' | 'long' | 'pending' | 'refused' | 'expired' | 'revoked' | 'malformed' | 'unsafe' | 'failure' };
export const mediaState = { scenario: 'normal' as 'normal' | 'cap' | 'scan' | 'corrupt' | 'refused' | 'expired' | 'revoked' | 'malformed' | 'mime' | 'oversize' | 'failure' | 'slow' };
export const announcementA = 'x'.repeat(24);
export const announcementB = 'y'.repeat(24);
export const announcementFile = 'f'.repeat(24);
export const announcementState = { scenario: 'normal' as 'normal' | 'empty' | 'many' | 'long' | 'refused' | 'expired' | 'rate-limited' | 'malformed' | 'failure' | 'revoked' | 'membership-failure' | 'image' | 'image-cap' | 'image-failure' | 'image-refused' | 'image-malformed' | 'no-count' };
export const progressState = { scenario: 'normal' as 'normal' | 'empty' | 'partial' | 'malformed' | 'refused' | 'long' | 'metadata-failure' };
export const progressLevel = 'm'.repeat(24);
export const practiceSubjectA = 'j'.repeat(24);
export const practiceSubjectB = 'k'.repeat(24);
function ownedPracticeSets(actor: string): components['schemas']['LmsQuestionSetSafe'][] {
  const subjectId = actor === 'student-one' ? practiceSubjectA : practiceSubjectB;
  const sets: components['schemas']['LmsQuestionSetSafe'][] = [{
    documentId: (actor === 'student-one' ? 'q' : 'r').repeat(24), name: 'Own mathematics practice',
    subjectLevel: { documentId: 'l'.repeat(24), displayName: 'Year 5 Mathematics', level: { documentId: progressLevel, name: 'Year 5' }, subject: { documentId: subjectId, name: progressState.scenario === 'long' ? 'Mathematics with a complete long subject name '.repeat(12) : 'Mathematics' } },
    items: [2, 1].map((order, index) => ({
      documentId: String(index + 1).padStart(24, 'u'), order,
      addedAt: '2026-11-01T09:00:00Z', resolvedAt: null, masteryStreak: 0,
      nextReviewAt: index === 0 ? '2026-11-09T09:00:00Z' : '2026-11-10T09:00:00Z',
      question: { documentId: String(index + 1).padStart(24, 'v'), body: String.raw`Find \(1+1\).`,
        answerMode: practiceState.scenario === 'multiple' ? 'MULTIPLE' as const : 'SINGLE' as const, options: [{ text: '2', ...(['private-image', 'private-image-failure'].includes(practiceState.scenario) ? { image: { documentId: 't'.repeat(24), name: 'Answer illustration' } } : {}) }, { text: '3' }], ...(practiceState.scenario === 'long' ? { passage: { documentId: 'p'.repeat(24), body: 'Read the complete question carefully. '.repeat(200) } } : {}), ...(['private-image', 'private-image-failure'].includes(practiceState.scenario) ? { images: [{ documentId: 'v'.repeat(24), name: 'Question illustration' }], passage: { documentId: 'p'.repeat(24), body: 'Use the question and choice illustrations.', images: [{ documentId: 'u'.repeat(24), name: 'Passage illustration' }] } } : {}), ...(practiceState.scenario === 'media' ? { images: [{ documentId: 'f'.repeat(24), downloadUrl: 'https://untrusted.example/private.png' }] } : {}) },
    })),
  }];
  if (onlineTestState.materialized.has(actor)) sets[0].items!.unshift({ documentId: 'i'.repeat(24), order: 0, addedAt: '2026-11-13T09:01:00Z', resolvedAt: null, masteryStreak: 0, nextReviewAt: '2026-11-01T09:00:00Z', question: testDefinition(onlineTestA).questions[0] });
  return sets;
}
export const closureState = { prefix: '', mode: 'normal' as 'normal' | 'empty' | 'refused' | 'error', revoked: false, hold: undefined as { prefix: string; until: Promise<void> } | undefined };
const extension: JourneyExtension = async ({ actor, url, request, response, json }) => {
  if (closureState.hold && url.pathname.startsWith(closureState.hold.prefix)) await closureState.hold.until;
  if (closureState.revoked && url.pathname.startsWith('/api/v1/lms/')) {
    if (url.pathname === '/api/v1/lms/me/membership') json({ data: { hasStudentEnrolment: false } });
    else json({}, 403);
    return true;
  }
  if (closureState.prefix && url.pathname.startsWith(closureState.prefix) && closureState.mode !== 'normal') {
    if (closureState.mode === 'empty') {
      if (url.pathname.endsWith('/profile')) json({}, 404);
      else json({ data: [], meta: { pagination: { page: Number(url.searchParams.get('page') ?? 1), pageSize: Number(url.searchParams.get('pageSize') ?? 25), total: 0, pageCount: 0 } } });
    } else json({}, closureState.mode === 'refused' ? 403 : 503);
    return true;
  }
  const { scenario } = writingState;
  const ownClass = studentClass[actor];
  const ownId = ownClass === seed.classB ? homeworkB : homeworkA;
  if (url.pathname === '/api/v1/me/access') {
    json({ data: { displayName: actor, functions: [
      { name: 'Dashboard', menuPath: 'Dashboard:Dashboard' }, { name: 'My Classes', menuPath: 'Classes:My Classes' },
      { name: 'Tests', menuPath: 'Tests:Online Tests' }, { name: 'Materials', menuPath: 'Classes:Materials' }, { name: 'Announcements', menuPath: 'Classes:Announcements' }, { name: 'Progress', menuPath: 'Progress:Progress' }, { name: 'Practice', menuPath: 'Practice:Practice' }, { name: 'Homework', menuPath: 'Homework:Homework' }, { name: 'Profile', menuPath: 'Profile:Profile' },
    ], operations: ['GET:/api/v1/lms/online_tests', 'GET:/api/v1/lms/online_tests/{testId}', 'POST:/api/v1/lms/online_tests/{testId}/attempts', 'PUT:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}', 'POST:/api/v1/lms/online_tests/{testId}/attempts/{attemptId}/submit', 'POST:/api/v1/lms/question_sets/materialize', 'GET:/api/v1/lms/online_tests/{testId}/result', 'GET:/api/v1/lms/class_recordings/{recordingId}', 'GET:/api/v1/lms/homework_videos/{videoId}', 'GET:/api/v1/lms/materials', 'GET:/api/v1/lms/materials/{materialId}', 'GET:/api/v1/lms/announcements', 'GET:/api/v1/lms/announcements/{announcementId}', 'GET:/api/v1/lms/files/{fileId}', 'GET:/api/v1/lms/progress/mastery', 'GET:/api/v1/lms/progress/score_trend', 'GET:/api/v1/lms/progress/subject_level_stats', 'GET:/api/v1/lms/question_sets', 'GET:/api/v1/lms/practice/{subjectId}', 'POST:/api/v1/lms/practice/{subjectId}/attempts', 'GET:/api/v1/me/access', 'GET:/api/v1/lms/me/membership', 'GET:/api/v1/lms/me/profile', 'GET:/api/v1/lms/classes', 'GET:/api/v1/lms/classes/{classId}', 'GET:/api/v1/lms/modules', 'GET:/api/v1/lms/writing_homeworks', 'GET:/api/v1/lms/writing_homeworks/{homeworkId}', 'GET:/api/v1/lms/writing_submissions/{submissionId}', 'GET:/api/v1/lms/writing_submissions', 'POST:/api/v1/lms/writing_submissions', 'PUT:/api/v1/lms/writing_submissions/{submissionId}', 'POST:/api/v1/lms/writing_submissions/{submissionId}/submit'] } }); return true;
  }
  if (url.pathname === '/api/v1/lms/online_tests' || url.pathname.startsWith('/api/v1/lms/online_tests/')) {
    const mode = onlineTestState.scenario;
    const id = ownClass === seed.classA ? onlineTestA : onlineTestB;
    const parts = url.pathname.split('/');
    const target = parts[5];
    if (!ownClass || mode === 'refused' || (target && target !== id && !(actor === 'student-one' && target === coldTestId))) { json({}, 403); return true; }
    if (mode === 'expired') { json({}, 401); return true; }
    if (mode === 'missing') { json({}, 404); return true; }
    if (mode === 'rate-limited') { response.setHeader('Retry-After', '1'); json({}, 429); return true; }
    if (mode === 'failure') { json({}, 503); return true; }
    const key = actor + ':' + target;
    if (request.method === 'POST' && parts[6] === 'attempts' && parts.length === 7) {
      let raw = ''; for await (const chunk of request) raw += String(chunk);
      const body = JSON.parse(raw) as unknown; onlineTestState.writes.push(body);
      if (JSON.stringify(body) !== JSON.stringify({ data: {} })) { json({}, 400); return true; }
      if (mode === 'submitted' || onlineTestState.attempts.get(key)?.attemptStatus === 'SUBMITTED') { json({}, 409); return true; }
      const attempt = onlineTestState.attempts.get(key) ?? { documentId: 'a'.repeat(24), attemptStatus: 'IN_PROGRESS' as const, startedAt: new Date(Date.now() - 30_000).toISOString(), elapsedSeconds: mode === 'expired-attempt' ? 601 : 30, answers: [] };
      onlineTestState.attempts.set(key, attempt);
      if (mode === 'lost-start') { response.destroy(); return true; }
      if (mode === 'slow-start') await new Promise(resolve => setTimeout(resolve, 1500));
      json({ data: mode === 'unknown-status' ? { ...attempt, attemptStatus: 'UNKNOWN' } : attempt }); return true;
    }
    if (request.method === 'PUT' && parts[6] === 'attempts' && parts.length === 8) {
      const attempt = onlineTestState.attempts.get(key);
      if (!attempt || parts[7] !== attempt.documentId) { json({}, 404); return true; }
      if (attempt.attemptStatus === 'SUBMITTED') { json({}, 409); return true; }
      if (mode === 'save-conflict') { json({}, 409); return true; }
      let raw = ''; for await (const chunk of request) raw += String(chunk);
      const body = JSON.parse(raw) as { data: { answers: { questionId: string; selectedOptionIndices: number[] }[] } };
      onlineTestState.writes.push(body);
      const answers = body.data.answers.map(answer => ({ question: { documentId: answer.questionId }, selectedOptionIndices: answer.selectedOptionIndices }));
      attempt.answers = answers;
      if (mode === 'lost-save') { response.destroy(); return true; }
      if (mode === 'slow-save') await new Promise(resolve => setTimeout(resolve, 1500));
      json({ data: mode === 'malformed-save' ? { ...attempt, answers: [] } : { ...attempt, answers } }); return true;
    }
    const submitted = () => {
      const attempt = onlineTestState.attempts.get(key);
      return { documentId: attempt?.documentId ?? 'a'.repeat(24), attemptStatus: 'SUBMITTED', startedAt: attempt?.startedAt ?? '2026-11-13T09:00:00Z', submittedAt: '2026-11-13T09:01:00Z', elapsedSeconds: 60,
        answers: attempt?.answers ?? [],
        ...(mode === 'partial-result' ? { score: undefined } : { score: 0, analysis: [{ questionId: 'q'.repeat(24), selectedOptionIndices: attempt?.answers.find(a => a.question.documentId === 'q'.repeat(24))?.selectedOptionIndices ?? [], correctOptionIndices: [0], isCorrect: false, pointsAwarded: 0, explanation: 'Released server explanation', knowledgePoints: [{ code: 'KP1', title: 'Released knowledge point' }] }] }),
      };
    };
    if (request.method === 'POST' && parts[8] === 'submit') {
      const attempt = onlineTestState.attempts.get(key);
      if (!attempt || attempt.documentId !== parts[7]) { json({}, 404); return true; }
      let raw = ''; for await (const chunk of request) raw += String(chunk);
      const body: unknown = JSON.parse(raw); onlineTestState.writes.push(body);
      if (JSON.stringify(body) !== JSON.stringify({ data: {} })) { json({}, 400); return true; }
      if (mode === 'unconfirmed-submit') { response.destroy(); return true; }
      attempt.attemptStatus = 'SUBMITTED';
      if (mode === 'lost-submit') { response.destroy(); return true; }
      if (mode === 'session-submit') { json({}, 401); return true; }
      if (mode === 'slow-submit') await new Promise(resolve => setTimeout(resolve, 1500));
      json({ data: submitted() }); return true;
    }
    if (request.method !== 'GET') { json({}, 405); return true; }
    if (parts[6] === 'result') {
      if (!['submitted', 'partial-result', 'malformed-result'].includes(mode) && onlineTestState.attempts.get(key)?.attemptStatus !== 'SUBMITTED') { json({}, 403); return true; }
      json({ data: mode === 'malformed-result' ? { ...submitted(), analysis: [{ questionId: 'z'.repeat(24), isCorrect: true }] } : submitted() }); return true;
    }
    if (target) {
      const data = testDefinition(target);
      if (mode === 'multiple' || mode === 'long-test') {
        const passage = { documentId: 'p'.repeat(24), body: mode === 'long-test' ? 'Long passage content '.repeat(300) : 'Shared passage with $x^2$.' };
        Object.assign(data, { passages: [passage], questions: [...data.questions.map(question => ({ ...question, passage })), { documentId: 'j'.repeat(24), body: 'Select multiple options', answerMode: 'MULTIPLE', passage, options: [{ text: 'Three' }, { text: 'Four' }] }] });
      }
      json({ data: mode === 'malformed' ? { ...data, explanation: 'Withheld test secret' } : mode === 'incomplete' ? { ...data, questions: [] } : data }); return true;
    }
    const page = Number(url.searchParams.get('page') ?? 1), pageSize = Number(url.searchParams.get('pageSize') ?? 25);
    const all = mode === 'empty' ? [] : mode === 'many' ? Array.from({ length: 101 }, (_, index) => testDefinition(index === 100 ? coldTestId : String(index + 1).padStart(24, 'x'))) : [testDefinition(id)];
    json({ data: all.slice((page - 1) * pageSize, page * pageSize), meta: { pagination: { page, pageSize, total: all.length, pageCount: Math.ceil(all.length / pageSize) } } }); return true;
  }
  if (url.pathname === '/api/v1/lms/question_sets/materialize') {
    let raw = ''; for await (const chunk of request) raw += String(chunk);
    const body = JSON.parse(raw) as { data?: { attemptId?: string } }; onlineTestState.practiceWrites.push(body);
    const attempt = [...onlineTestState.attempts].find(([key, attempt]) => key.startsWith(actor + ':') && attempt.documentId === body.data?.attemptId)?.[1];
    if (request.method !== 'POST' || (!attempt && onlineTestState.scenario !== 'submitted') || (attempt && attempt.attemptStatus !== 'SUBMITTED')) { json({}, 403); return true; }
    onlineTestState.materialized.add(actor);
    json({ data: ownedPracticeSets(actor)[0] }); return true;
  }
  if (url.pathname === '/api/v1/lms/me/membership') {
    if (announcementState.scenario === 'membership-failure') { json({}, 503); return true; }
    if (announcementState.scenario === 'revoked' || mediaState.scenario === 'revoked' || playbackState.scenario === 'revoked') { json({ data: { hasStudentEnrolment: false } }); return true; }
    json(scenario === 'membership-unavailable' ? {} : { data: { hasStudentEnrolment: !!ownClass } }, scenario === 'membership-unavailable' ? 503 : 200); return true;
  }
  if (url.pathname === '/api/playback-fixture') {
    const bytes = localPlaybackFixture(); response.setHeader('Content-Type', 'audio/wav'); response.setHeader('Content-Length', bytes.length); response.writeHead(200); response.end(bytes); return true;
  }
  if (url.pathname.startsWith('/api/v1/lms/class_recordings/') || url.pathname.startsWith('/api/v1/lms/homework_videos/')) {
    const recording = url.pathname.includes('/class_recordings/'), mode = playbackState.scenario;
    const id = recording ? (ownClass === seed.classA ? recordingA : recordingB) : (ownClass === seed.classA ? videoA : videoB);
    if (!ownClass || ['refused', 'revoked'].includes(mode) || url.pathname.split('/').pop() !== id) { json({}, 403); return true; }
    if (mode === 'expired') { json({}, 401); return true; }
    if (mode === 'failure') { json({}, 503); return true; }
    json({ data: { documentId: mode === 'malformed' ? 'bad' : id, title: `${recording ? 'Own class recording' : 'Own homework video'}${mode === 'long' ? ' complete lesson title'.repeat(60) : ''}`, description: 'Private video description', uploadDate: '2026-11-01T09:00:00Z', uploadStatus: mode === 'pending' ? 'PENDING' : 'READY', ...(mode === 'pending' ? {} : { playbackUrl: mode === 'unsafe' ? 'https://untrusted.example/video.mp4' : 'https://vod.vimeocdn.com/local-fixture.wav' }) } }); return true;
  }
  if (url.pathname === '/api/v1/lms/modules' && ownClass && url.searchParams.get('classId') === ownClass) {
    json({ data: [{ documentId: 'm'.repeat(24), title: 'Own lesson', moduleType: 'LESSON', classRecordings: [{ documentId: ownClass === seed.classA ? recordingA : recordingB, title: 'Open class recording' }], homeworkVideos: [{ documentId: ownClass === seed.classA ? videoA : videoB, title: 'Open homework video' }], onlineTests: [{ documentId: ownClass === seed.classA ? onlineTestA : onlineTestB, title: 'Open online test' }] }], meta: { pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } } }); return true;
  }
  if (url.pathname.startsWith('/api/v1/lms/materials') || [materialFile, materialFileB].some(file => url.pathname === `/api/v1/lms/files/${file}`)) {
    const mode = mediaState.scenario;
    if (!ownClass || mode === 'refused' || mode === 'revoked') { json({}, 403); return true; }
    if (mode === 'expired') { json({}, 401); return true; }
    if (mode === 'failure') { json({}, 503); return true; }
    const id = ownClass === seed.classA ? materialA : materialB;
    if (url.pathname.includes('/files/')) {
      if (url.pathname.split('/').pop() !== (ownClass === seed.classA ? materialFile : materialFileB)) { json({}, 403); return true; }
      if (mode === 'slow') await new Promise(resolve => setTimeout(resolve, 1500));
      const bytes = mode === 'corrupt' ? Buffer.from('corrupt private PDF') : privatePdfFixture({ scan: mode === 'scan', atCap: mode === 'cap' });
      response.setHeader('Content-Type', mode === 'mime' ? 'text/html' : 'application/pdf');
      response.setHeader('Content-Length', mode === 'oversize' ? 26214401 : bytes.length); response.writeHead(200); response.end(bytes); return true;
    }
    const classId = url.searchParams.get('classId');
    if ((classId && classId !== ownClass) || (url.pathname !== '/api/v1/lms/materials' && url.pathname.split('/').pop() !== id)) { json({}, 403); return true; }
    const row = { documentId: id, title: 'Private class material', description: 'Authorized material description', pdf: { documentId: ownClass === seed.classA ? materialFile : materialFileB, name: 'Class material.pdf', mime: 'application/pdf', downloadUrl: 'https://untrusted.example/private.pdf' } };
    if (mode === 'malformed') { json({ data: { ...row, private: 'foreign material secret' } }); return true; }
    json({ data: url.pathname === '/api/v1/lms/materials' ? [row] : row, ...(url.pathname === '/api/v1/lms/materials' ? { meta: { pagination: { page: 1, pageSize: 25, total: 1, pageCount: 1 } } } : {}) }); return true;
  }
  if (url.pathname === `/api/v1/lms/files/${'w'.repeat(24)}` || ['v', 'u', 't'].some(id => url.pathname === `/api/v1/lms/files/${id.repeat(24)}`)) {
    if (!ownClass || ownClass !== seed.classA) { json({}, 403); return true; }
    if (scenario === 'private-image-failure' || practiceState.scenario === 'private-image-failure') { json({}, 503); return true; }
    const bytes = privateImageFixture(); response.setHeader('Content-Type', 'image/png'); response.setHeader('Content-Length', bytes.length); response.writeHead(200); response.end(bytes); return true;
  }
  if (url.pathname === `/api/v1/lms/files/${'f'.repeat(24)}` && practiceState.scenario === 'media') { json({}, 503); return true; }
  if (url.pathname === `/api/v1/lms/files/${'p'.repeat(24)}` && scenario === 'media') { json({}, 503); return true; }
  if (url.pathname.startsWith('/api/v1/lms/announcements') || url.pathname.startsWith('/api/v1/lms/files/')) {
    const mode = announcementState.scenario;
    if (request.method !== 'GET') { json({}, 405); return true; }
    if (!ownClass || mode === 'revoked') { json({ private: 'foreign announcement secret' }, 403); return true; }
    const statuses: Record<string, number> = { refused: 403, expired: 401, 'rate-limited': 429, failure: 503 };
    if (statuses[mode]) { response.setHeader('Retry-After', '1'); json({ private: 'foreign announcement secret' }, statuses[mode]); return true; }
    if (url.pathname.startsWith('/api/v1/lms/files/')) {
      if (url.pathname.split('/').pop() !== announcementFile) { json({}, 404); return true; }
      if (mode === 'image-refused') { json({}, 403); return true; }
      if (mode === 'image-failure') { json({}, 503); return true; }
      response.setHeader('Content-Type', mode === 'image-malformed' ? 'image/svg+xml' : 'image/png');
      const bytes = privateImageFixture(mode === 'image-cap');
      response.setHeader('Content-Length', bytes.byteLength); response.writeHead(200); response.end(bytes); return true;
    }
    const classId = url.searchParams.get('classId');
    if (classId !== ownClass) { json({ private: 'foreign announcement secret' }, 403); return true; }
    const id = ownClass === seed.classA ? announcementA : announcementB;
    const row = (documentId = id, index?: number) => ({ documentId, title: `${ownClass === seed.classA ? 'First' : 'Second'} class notice${index === undefined ? '' : ' ' + index}`, body: mode === 'long' ? 'Complete announcement instructions. '.repeat(250) : '<script>Plain class instructions</script> [unsafe](javascript:alert(1))', targetAudience: 'STUDENTS', startDate: '2026-01-01T00:00:00Z', ...(mode.startsWith('image') ? { image: { documentId: announcementFile, name: 'Private attachment', mime: 'image/png', downloadUrl: `/api/v1/lms/files/${announcementFile}` } } : {}) });
    if (url.pathname === '/api/v1/lms/announcements') {
      if (![...url.searchParams.keys()].every(key => ['classId', 'page', 'pageSize'].includes(key))) { json({}, 400); return true; }
      const page = Number(url.searchParams.get('page') ?? 1), pageSize = Number(url.searchParams.get('pageSize') ?? 25), total = mode === 'empty' ? 0 : mode === 'many' ? 27 : 1;
      const data = Array.from({ length: Math.min(pageSize, Math.max(0, total - (page - 1) * pageSize)) }, (_, index) => total > 1 ? row(String((page - 1) * pageSize + index + 1).padStart(24, 'x'), (page - 1) * pageSize + index + 1) : row());
      json(mode === 'malformed' ? { data: [...data, { private: 'foreign announcement secret' }] } : { data, ...(mode === 'no-count' ? {} : { meta: { pagination: { page, pageSize, total, pageCount: Math.ceil(total / pageSize) } } }) }); return true;
    }
    const requested = url.pathname.split('/').pop();
    const allowed = requested === id || (mode === 'many' && /^x+\d+$/.test(requested ?? '') && requested?.length === 24 && Number(requested.replace(/^x+/, '')) <= 27);
    json(!allowed ? { private: 'foreign announcement secret' } : mode === 'malformed' ? { data: { ...row(requested), private: 'foreign announcement secret' } } : { data: row(requested) }, allowed ? 200 : 403); return true;
  }
  if (url.pathname.startsWith('/api/v1/lms/progress/')) {
    if (request.method !== 'GET') { json({}, 405); return true; }
    if (!ownClass || progressState.scenario === 'refused') { json({}, 403); return true; }
    if (![...url.searchParams.keys()].every(key => ['subjectId', 'levelId', 'from', 'to'].includes(key))) { json({}, 400); return true; }
    const subjectId = actor === 'student-one' ? practiceSubjectA : practiceSubjectB;
    const from = url.searchParams.get('from'), to = url.searchParams.get('to');
    const date = '2026-11-12T09:00:00Z';
    const empty = progressState.scenario === 'empty' || (from && Date.parse(from) > Date.parse(date)) || (to && Date.parse(to) < Date.parse(date)) || (url.searchParams.has('subjectId') && url.searchParams.get('subjectId') !== subjectId) || (url.searchParams.has('levelId') && url.searchParams.get('levelId') !== progressLevel);
    if (url.pathname.endsWith('score_trend')) {
      if (progressState.scenario === 'partial') { json({}, 503); return true; }
      json({ data: empty ? [] : [{ date, score: actor === 'student-one' ? 75 : 25, totalPoints: 10 }, { date, score: 0, totalPoints: 10 }, { date, score: null, totalPoints: 0 }] } satisfies components['schemas']['LmsGetScoreTrendResponse']); return true;
    }
    if (url.pathname.endsWith('mastery')) {
      if (progressState.scenario === 'malformed') { json({ data: [{ knowledgePointId: 'z'.repeat(24), mastery: 75, private: 'foreign aggregate secret' }] }); return true; }
      json({ data: empty ? [] : [{ knowledgePointId: 'n'.repeat(24), correct: 3, total: 4, mastery: 0.75 }, { knowledgePointId: 'o'.repeat(24), correct: 0, total: 2, mastery: 0 }, { knowledgePointId: 'p'.repeat(24), correct: 0, total: 0, mastery: null }] } satisfies components['schemas']['LmsGetMasteryResponse']); return true;
    }
    if (url.pathname.endsWith('subject_level_stats')) { json({ data: { subjectId, levelId: progressLevel, count: empty ? 0 : 2, meanScore: empty ? null : actor === 'student-one' ? 37.5 : 12.5 } } satisfies components['schemas']['LmsGetSubjectLevelStatsResponse']); return true; }
    json({}, 404); return true;
  }
  if (/^\/api\/v1\/lms\/practice\/[^/]+\/attempts$/.test(url.pathname)) {
    if (request.method !== 'POST') { json({}, 405); return true; }
    if (!ownClass || practiceState.scenario === 'refused') { json({}, 403); return true; }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString()) as components['schemas']['LmsCreatePracticeAttemptRequest'];
    practiceState.writes.push(body);
    const set = ownedPracticeSets(actor)[0];
    const item = set.items?.find(item => item.documentId === body.data.itemId);
    if (url.pathname.split('/')[5] !== set.subjectLevel?.subject?.documentId || set.documentId !== body.data.questionSetId || !item || item.question?.documentId !== body.data.questionId) { json({}, 404); return true; }
    if (practiceState.scenario === 'rate-limited') { response.setHeader('Retry-After', '1'); json({}, 429); return true; }
    if (practiceState.scenario === 'failure') { json({}, 503); return true; }
    const prior = practiceState.attempts.get(body.data.requestId);
    if (prior && prior.body !== JSON.stringify(body)) { json({}, 409); return true; }
    const data = prior?.data ?? { documentId: String(practiceState.attempts.size + 1).padStart(24, 'a'), isCorrect: body.data.selectedOptionIndices.join(',') === '0', attemptedAt: '2026-11-12T09:00:00Z', selectedOptionIndices: body.data.selectedOptionIndices, selectedOptionTexts: body.data.selectedOptionIndices.map(index => item.question?.options?.[index]?.text ?? '') };
    practiceState.attempts.set(body.data.requestId, { body: JSON.stringify(body), data });
    if (practiceState.scenario === 'lost-answer') { response.destroy(); return true; }
    if (practiceState.scenario === 'slow-answer') await new Promise(resolve => setTimeout(resolve, 1500));
    json({ data } satisfies components['schemas']['LmsCreatePracticeAttemptResponse'], 201); return true;
  }
  if (url.pathname === '/api/v1/lms/question_sets' && progressState.scenario === 'metadata-failure') { json({}, 503); return true; }
  if (url.pathname === '/api/v1/lms/question_sets' || /^\/api\/v1\/lms\/practice\/[^/]+$/.test(url.pathname)) {
    if (request.method !== 'GET') { json({}, 405); return true; }
    if (!ownClass) { json({}, 403); return true; }
    if (practiceState.scenario === 'refused') { json({}, 403); return true; }
    if (practiceState.scenario === 'failure') { json({}, 503); return true; }
    const sets = ownedPracticeSets(actor);
    if (url.pathname.includes('/practice/') && url.pathname.split('/').pop() !== sets[0].subjectLevel?.subject?.documentId) {
      json({}, 404); return true;
    }
    const page = Number(url.searchParams.get('page') ?? 1);
    const pageSize = Number(url.searchParams.get('pageSize') ?? 25);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      json({}, 400); return true;
    }
    const payload = { data: page === 1 && practiceState.scenario !== 'no-subjects' && !(practiceState.scenario === 'empty' && url.pathname.includes('/practice/')) ? sets : [], meta: { pagination: { page, pageSize, total: practiceState.scenario === 'no-subjects' || (practiceState.scenario === 'empty' && url.pathname.includes('/practice/')) ? 0 : 1, pageCount: practiceState.scenario === 'no-subjects' || (practiceState.scenario === 'empty' && url.pathname.includes('/practice/')) ? 0 : 1 } } } satisfies components['schemas']['LmsGetPracticeResponse'];
    if (practiceState.scenario === 'malformed') Object.assign(sets[0].items![0].question!, { explanation: 'private answer secret' });
    json(payload); return true;
  }
  if (!url.pathname.startsWith('/api/v1/lms/writing_')) return false;
  if (scenario === 'slow') await new Promise(resolve => setTimeout(resolve, 2000));
  const statuses: Partial<Record<WritingScenario, number>> = { refused: 403, missing: 404, expired: 401, 'rate-limited': 429, failure: 503 };
  const status = statuses[scenario];
  if (status) { if (status === 429) response.setHeader('Retry-After', '120'); json({ private: 'foreign prompt secret' }, status); return true; }
  if (!ownClass) { json({}, 403); return true; }
  const owned = writingState.submissions[actor] ??= scenario === 'new-draft' || scenario === 'lost-create' || scenario === 'private-image' || scenario === 'private-image-failure' ? [] : [{ documentId: ownSubmissionId, submissionText: 'An acknowledged draft.', submissionStatus: 'DRAFT', writingHomework: { documentId: ownId } }];
  if (url.pathname.startsWith('/api/v1/lms/writing_submissions')) {
    const id = url.pathname.split('/')[5];
    const target = owned.find(row => row.documentId === id);
    if (request.method === 'GET') { json(target ? { data: { ...target, ...(releaseFixture.state === 'released' ? { releasedAt: '2026-11-12T13:00:00Z', finalScore: 0, tutorFeedback: releaseFixture.feedback, tutorCorrection: releaseFixture.correction, tutorRubric: [{ criterionId: 'c'.repeat(24), points: 0 }] } : releaseFixture.state === 'partial' ? { releasedAt: '2026-11-12T13:00:00Z', finalScore: null } : releaseFixture.state === 'malformed' ? { releasedAt: 'invalid', tutorFeedback: releaseFixture.feedback } : {}) } } : {}, target ? 200 : 404); return true; }
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString()) as { data: { homeworkId?: string; submissionText?: string } };
    writingState.writes.push({ method: request.method!, body });
    const submitting = url.pathname.endsWith('/submit');
    if ((scenario === 'save-expired' && !submitting) || (scenario === 'submit-expired' && submitting)) { json({}, 401); return true; }
    if ((scenario === 'save-failure' && !submitting) || (scenario === 'submit-failure' && submitting)) { json({}, 503); return true; }
    if (scenario === 'save-slow' && !submitting) await new Promise(resolve => setTimeout(resolve, 1500));
    if (request.method === 'POST' && !submitting) {
      if (body.data.homeworkId !== ownId) { json({}, 403); return true; }
      const created: FixtureSubmission = { documentId: String(owned.length + 1).padStart(24, 'n'), submissionText: body.data.submissionText ?? '', submissionStatus: 'DRAFT', writingHomework: { documentId: ownId } };
      owned.push(created);
      if (scenario === 'lost-create') { response.destroy(); return true; }
      json({ data: created }); return true;
    }
    if (!target) { json({}, 403); return true; }
    if (submitting) {
      target.submissionStatus = 'SUBMITTED'; target.submittedAt = '2026-11-12T12:00:00Z';
      if (scenario === 'lost-submit') { response.destroy(); return true; }
    } else {
      if (target.submissionStatus !== 'DRAFT') { json({}, 403); return true; }
      target.submissionText = body.data.submissionText ?? '';
    }
    json({ data: target }); return true;
  }
  const row = (id = ownId, index?: number) => ({ documentId: id, title: scenario === 'long' ? 'A complete long homework title '.repeat(25).trim() : `${ownClass === seed.classA ? 'First' : 'Second'} own homework${index === undefined ? '' : ` ${index + 1}`}`, promptText: scenario === 'math' ? mathPrompt : scenario === 'long' ? longPrompt : 'Explain your own reasoning.\nInclude every supplied step.',
    ...(scenario === 'partial' ? {} : { dueDate: '2026-12-01T09:00:00Z', criteria: [{ name: 'Reasoning', description: 'Show all steps.', tiers: [{ points: 0, description: 'Begin here' }, { points: 5, description: 'Complete explanation' }] }] }),
    ...(['private-image', 'private-image-failure'].includes(scenario) ? { promptImage: { documentId: 'w'.repeat(24), name: 'Writing prompt illustration', downloadUrl: 'https://untrusted.example/private.png' } } : {}),
    ...(scenario === 'media' ? { promptImage: { documentId: 'p'.repeat(24), downloadUrl: '/private/never-render' } } : {}),
    submissions: [...owned.map(submission => ({ ...submission, writingHomework: { documentId: id }, submissionText: 'private essay not for discovery' })), ...(actor === 'tutor-student' ? [{ documentId: 't'.repeat(24), student: { documentId: 'f'.repeat(24) }, submissionText: 'foreign essay secret', aiDraftFeedback: 'private advisory secret' }] : [])],
  });
  if (url.pathname === '/api/v1/lms/writing_homeworks') {
    if (scenario === 'malformed') { json({ data: [{ documentId: 42 }] }); return true; }
    const page = Number(url.searchParams.get('page') ?? 1); const pageSize = Number(url.searchParams.get('pageSize') ?? 25);
    const classId = url.searchParams.get('classId');
    const total = scenario === 'empty' || (classId && classId !== ownClass) ? 0 : scenario === 'many' ? 27 : 1;
    const data = Array.from({ length: Math.min(pageSize, Math.max(0, total - (page - 1) * pageSize)) }, (_, index) => {
      const offset = (page - 1) * pageSize + index;
      return row(total > 1 ? String(offset + 1).padStart(24, 'h') : ownId, total > 1 ? offset : undefined);
    });
    json({ data, meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } }); return true;
  }
  if (url.pathname.startsWith('/api/v1/lms/writing_homeworks/')) {
    const id = url.pathname.split('/').pop()!;
    if (id !== ownId && !(scenario === 'many' && /^h+\d+$/.test(id) && id.length === 24 && Number(id.replace(/^h+/, '')) <= 27)) json({ private: 'foreign prompt secret' }, 404);
    else json({ data: row(id) });
    return true;
  }
  json({}, 404); return true;
};

/** Compose the existing signed-token API fixture; no shell fixture behavior changes without opt-in. */
export function useStudentFixture() {
  let server: Server | undefined;
  test.beforeAll(async () => {
    if (!journeyEnabled) throw new Error('Writing journeys require LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1; critical tests must not skip.');
    server = await startApiFixture(extension);
  });
  test.beforeEach(() => { closureState.prefix = ''; closureState.mode = 'normal'; closureState.revoked = false; closureState.hold = undefined; onlineTestState.scenario = 'normal'; onlineTestState.writes = []; onlineTestState.attempts.clear(); onlineTestState.materialized.clear(); onlineTestState.practiceWrites = []; playbackState.scenario = 'normal'; mediaState.scenario = 'normal'; announcementState.scenario = 'normal'; progressState.scenario = 'normal'; practiceState.scenario = 'normal'; practiceState.writes = []; practiceState.attempts.clear(); releaseFixture.state = 'unreleased'; writingState.scenario = 'normal'; writingState.submissions = {}; writingState.writes = []; state.requests = []; state.disabled.clear(); state.appDisabled = false; });
  test.afterAll(async () => { if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve())); });
}
