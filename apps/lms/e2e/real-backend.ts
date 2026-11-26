import { fork, type ChildProcess } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { BrowserContext } from '@playwright/test';
import { replaceSession } from './fixtures';

type PreparedMedia = { materialId: string; fileId: string; classId: string; recordingId: string; videoId: string };
type PreparedTestDetail = { testId: string; questionId: string; tutorTestId: string; entranceTestId: string };
type PreparedClosure = { homeworkId: string; announcementId: string; classId: string; knowledgePointId: string };
type PreparedTutorMarking = { tutorSubmissionId: string; homeworkTitle: string };
type PreparedMilestoneHomework = { homeworkId: string; homeworkTitle: string };
type FeedbackJobs = { count: number };
type PreparedFixture = PreparedMedia | PreparedTestDetail | PreparedClosure | PreparedTutorMarking | PreparedMilestoneHomework | FeedbackJobs;
type Ready = { ready: true; subject: string; submissionId: string; homeworkId: string; tutorSubmissionId: string; credentials: { student: string; foreign: string; tutor: string; foreignTutor: string; csrm: string } };
export const realBackendEnabled = process.env.LMS_E2E_REAL_BACKEND === '1';
export const realApi = 'http://127.0.0.1:3903';

/** Dedicated child owns actual Strapi, local signing keys and disposable storage; no stand-in fallback. */
export async function startRealBackend() {
  if (!realBackendEnabled || process.env.LMS_E2E_AUTH_MODE !== 'oidc' || process.env.LMS_E2E_JOURNEY_FIXTURE === '1') throw new Error('Real writing proof requires isolated OIDC real-backend mode.');
  const backend = resolve(__dirname, '../../backend');
  const entry = resolve(backend, '.tmp/tests-dist/tests/helpers/lms-journey-runtime.js');
  if (!existsSync(entry)) throw new Error('Compile the backend test helpers before real-backend proof.');
  const log = createWriteStream(resolve(__dirname, '../.tmp', `real-writing-${randomUUID()}.log`), { flags: 'wx', mode: 0o600 });
  const child: ChildProcess = fork(entry, [], { cwd: backend, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: { ...process.env, DATABASE_CLIENT: 'sqlite', DATABASE_URL: '', IDAMBOX_TEST_POSTGRES_URL: '' } });
  child.stdout?.pipe(log, { end: false }); child.stderr?.pipe(log, { end: false });
  const pending = new Map<number, { resolve: (data?: PreparedFixture) => void; reject: (error: Error) => void }>();
  let sequence = 0;
  const close = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise<void>(done => child.once('exit', () => done()));
      child.kill('SIGTERM');
      const timer = setTimeout(() => child.kill('SIGKILL'), 30_000);
      try { await exited; } finally { clearTimeout(timer); }
    }
    log.end();
  };
  try {
    const ready = await new Promise<Ready>((done, reject) => {
      const timer = setTimeout(() => reject(new Error('Real Strapi did not start within 600 seconds.')), 600_000);
      const fail = (error: Error) => { clearTimeout(timer); reject(error); for (const item of pending.values()) item.reject(error); pending.clear(); };
      child.once('error', fail);
      child.once('exit', code => fail(new Error(`Real Strapi exited (${code}). Inspect the repository-owned real-writing log.`)));
      child.on('message', (raw: unknown) => {
        const message = raw as Ready & { id?: number; error?: string; ok?: boolean; data?: PreparedFixture };
        if (message.ready) { clearTimeout(timer); done(message); }
        else if (typeof message.id === 'number') {
          const item = pending.get(message.id); pending.delete(message.id);
          if (message.ok) item?.resolve(message.data); else item?.reject(new Error(message.error ?? 'Real transition failed.'));
        } else if (message.error) fail(new Error(message.error));
      });
    });
    return {
      ...ready, close,
      async session(context: BrowserContext, actor: keyof Ready['credentials'] = 'student') {
        await replaceSession(context, { sub: actor === 'student' ? ready.subject : actor, name: 'Journey student', email: 'lms.student.one@idambox.com', accessToken: ready.credentials[actor], accessTokenExpiresAt: Math.floor(Date.now() / 1000) + 240 });
      },
      async prepareMedia(bytes: Buffer): Promise<PreparedMedia> {
        const id = ++sequence;
        return new Promise<PreparedMedia>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real media preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'materialId' in data) done(data); else reject(new Error('Missing real media identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareMedia', bytes: bytes.toString('base64') });
        });
      },
      async prepareClosure(): Promise<PreparedClosure> {
        const id = ++sequence;
        return new Promise<PreparedClosure>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real closure preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'announcementId' in data) done(data); else reject(new Error('Missing closure identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareClosure' });
        });
      },
      /** A complete Class A writing scenario for the Tutor journey (seed data only; every transition is through the UI). */
      /** A configured writing homework in Class A with no submission yet (09-01 milestone journey). */
      async prepareMilestoneHomework(): Promise<PreparedMilestoneHomework> {
        const id = ++sequence;
        return new Promise<PreparedMilestoneHomework>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real milestone homework preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'homeworkId' in data && 'homeworkTitle' in data) done(data); else reject(new Error('Missing milestone homework identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareMilestoneHomework' });
        });
      },
      async prepareTutorMarking(): Promise<PreparedTutorMarking> {
        const id = ++sequence;
        return new Promise<PreparedTutorMarking>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real Tutor marking preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'tutorSubmissionId' in data && 'homeworkTitle' in data) done(data); else reject(new Error('Missing Tutor marking identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareTutorMarking' });
        });
      },
      /** Persisted writing-feedback jobs for one submission, read from the disposable database. */
      async feedbackJobs(submissionId: string): Promise<number> {
        const id = ++sequence;
        return new Promise<number>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real job count timed out.')); }, 30_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'count' in data) done(data.count); else reject(new Error('Missing job count.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'feedbackJobs', submissionId });
        });
      },
      /** A link issued through the backend token service for one test, with a second test it must not open. */
      async prepareExamLink(): Promise<{ token: string; testId: string; otherTestId: string }> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real exam link preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); const value = data as unknown as { token?: string; testId?: string; otherTestId?: string } | undefined;
            if (value?.token && value.testId && value.otherTestId) done({ token: value.token, testId: value.testId, otherTestId: value.otherTestId }); else reject(new Error('Missing exam link identifiers.')); },
            reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareExamLink' });
        });
      },
      async prepareTestDetail(): Promise<PreparedTestDetail> {
        const id = ++sequence;
        return new Promise<PreparedTestDetail>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real definition preparation timed out.')); }, 180_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'testId' in data) done(data); else reject(new Error('Missing test identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareTestDetail' });
        });
      },
      async transition(action: 'assertNoTestAttempt' | 'assertUniqueTestAttempt' | 'revokeTestAssignment' | 'mark' | 'publish' | 'reset' | 'revoke' | 'enrolTutor') {
        const id = ++sequence;
        await new Promise<void>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real transition timed out.')); }, 30_000);
          pending.set(id, { resolve: () => { clearTimeout(timer); done(); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action });
        });
      },
    };
  } catch (error) { await close(); throw error; }
}
