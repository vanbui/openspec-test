import { fork, type ChildProcess } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { BrowserContext } from '@playwright/test';
import { replaceSession } from './fixtures';
import type { AdminExports, ExportControl, ExportEvidence } from './fixtures/admin-exports';

type PreparedMedia = { materialId: string; fileId: string; classId: string; recordingId: string; videoId: string };
type PreparedTestDetail = { testId: string; questionId: string; tutorTestId: string; entranceTestId: string };
type PreparedClosure = { homeworkId: string; announcementId: string; classId: string; knowledgePointId: string };
type PreparedTutorMarking = { tutorSubmissionId: string; homeworkTitle: string };
type PreparedMilestoneHomework = { homeworkId: string; homeworkTitle: string };
type FeedbackJobs = { count: number };
export type PreparedAdminLifecycle = { trialIds: string[]; sessionIds: string[]; trialCredentials: { userId: string; bearer: string }[];
  withdrawalId: string; enrolledId: string; terminalId: string; transferredId: string; placementId: string; ambiguousId: string; selfOneId: string;
  laterClassId: string; laterPeriodId: string; workId: string };
export type PreparedAdminEnrolments = { tutorId: string; lifecycle?: PreparedAdminLifecycle; approveId: string; rejectId: string; className: string; classId: string; campusId: string; secondId: string; secondCampusId: string; secondClassId: string; secondClassName: string; selfId: string; staleId: string; retryId: string; foreignId: string; familyIds: string[]; noEmailId: string; academicPeriodId: string; subjectLevelId: string; learners: { approve: string; reject: string } };
export type PreparedAdminPeople = { learnerId: string; learnerName: string; secondId: string; secondName: string; campusId: string; secondCampusId: string;
  secondEmail: string; candidateId: string; candidateEmail: string; candidateName: string; tutorId: string; tutorName: string; tutorEmail: string; classId: string; adminOneId: string; adminTwoId: string };
export type AdminAuditProof = PreparedAdminAudit & { actorId: string; actorName: string; approvedId: string; approvedName: string;
  refusedRequestId: string; rolledBackRequestId: string; expected: { documentId: string; action: string; correlationId: string; reason: string | null;
    targetId: string; targetType: string; targetLabel: string; studentId: string | null }[] };
type PreparedAdminAudit = PreparedAdminPeople & { eventIds: string[]; correlationId: string };
type PreparedAdminClassJob = { selfClassId: string; adminOneName: string; adminTwoName: string };
type PreparedAdminTimetable = { timetableClassIds: string[]; timetableCampusIds: string[]; timetableSessionIds: string[]; timetableAdminIds: string[] };
export type PreparedAdminPlacement = { fileId: string; classIds: string[]; placementEnrolmentIds: string[]; selfIds: string[]; testIds: string[]; offlineId: string; moduleId: string; subjectLevelId: string; foreignId: string };
type PreparedExportRows = { rowClassIds: string[]; longTitle: string; feedback: string; academicPeriodId: string };
type PreparedFixture = AdminAuditProof | PreparedAdminAudit | PreparedExportRows | AdminExports | ExportEvidence | { importCounts: Record<string, number> } | { capability: string } | PreparedAdminPlacement | PreparedAdminTimetable | PreparedAdminClassJob | PreparedAdminPeople | PreparedMedia | PreparedTestDetail | PreparedClosure | PreparedTutorMarking | PreparedMilestoneHomework | FeedbackJobs | PreparedAdminEnrolments;
type Ready = { ready: true; subject: string; submissionId: string; homeworkId: string; tutorSubmissionId: string; credentials: { student: string; foreign: string; tutor: string; foreignTutor: string; csrm: string; adminOne: string; adminTwo: string } };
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
        await replaceSession(context, { sub: actor === 'student' ? ready.subject : actor, name: 'Journey student', email: actor === 'adminOne' ? 'lms.admin.one@idambox.com' : actor === 'adminTwo' ? 'lms.admin.two@idambox.com' : actor === 'foreign' ? 'lms.student.two@idambox.com' : 'lms.student.one@idambox.com', accessToken: ready.credentials[actor], accessTokenExpiresAt: Math.floor(Date.now() / 1000) + (actor === 'adminOne' || actor === 'adminTwo' || actor === 'foreign' ? 1800 : 240) });
      },
      async prepareAdminExportRows(): Promise<PreparedExportRows> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Export rows timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'rowClassIds' in data) done(data); else reject(new Error('Missing export rows.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareAdminExportRows' });
        });
      },
      async prepareAdminExports(): Promise<AdminExports> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Export fixture timed out.')); }, 120_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'exactClassId' in data) done(data); else reject(new Error('Missing export fixture.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareAdminExports' });
        });
      },
      async exportControl(control: ExportControl): Promise<void> {
        const id = ++sequence;
        await new Promise<void>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Export control timed out.')); }, 60_000);
          pending.set(id, { resolve: () => { clearTimeout(timer); done(); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'exportControl', ...control });
        });
      },
      async exportEvidence(requestId?: string): Promise<ExportEvidence> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Export evidence timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'events' in data) done(data); else reject(new Error('Missing export evidence.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'exportEvidence', requestId });
        });
      },
      async importDomainCounts(): Promise<Record<string, number>> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Import domain counts timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'importCounts' in data) done(data.importCounts); else reject(new Error('Missing import domain counts.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'importDomainCounts' });
        });
      },
      async importPreviewClock(advance: boolean): Promise<void> {
        const id = ++sequence;
        await new Promise<void>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Import clock timed out.')); }, 60_000);
          pending.set(id, { resolve: () => { clearTimeout(timer); done(); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'importPreviewClock', advance });
        });
      },
      /** 21-07: two pending applicants at Class A's campus, term and subject level. */
      async prepareAdminEnrolments(mode: 'decisions' | 'lifecycle' = 'decisions'): Promise<PreparedAdminEnrolments> {
        const id = ++sequence;
        return new Promise<PreparedAdminEnrolments>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real Admin enrolment preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'approveId' in data && 'rejectId' in data) done(data); else reject(new Error('Missing Admin enrolment identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareAdminEnrolments', mode });
        });
      },
      async placementCapability(assignmentId: string, expire = false): Promise<string> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Capability preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'capability' in data) done(data.capability); else reject(new Error('Missing capability.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'placementCapability', assignmentId, expire });
        });
      },
      async prepareAdminPlacement(): Promise<PreparedAdminPlacement> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Placement preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'placementEnrolmentIds' in data) done(data); else reject(new Error('Missing placement identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareAdminPlacement' });
        });
      },
      /** How many classes list this person as a Tutor (Admin class reads are served in a later plan). */
      async tutorClassCount(personId: string): Promise<number> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Tutor class count timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); const count = (data as { count?: unknown } | undefined)?.count; if (typeof count === 'number') done(count); else reject(new Error('Missing Tutor class count.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'countTutorClasses', personId });
        });
      },
      async prepareAdminAudit(): Promise<PreparedAdminAudit> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Audit fixture timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'eventIds' in data) done(data); else reject(new Error('Missing audit fixture.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareAdminAudit' });
        });
      },
      async proveAdminAudit(persona: 'adminOne' | 'adminTwo'): Promise<AdminAuditProof> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Audit action proof timed out.')); }, 180_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'expected' in data) done(data); else reject(new Error('Missing audit proof.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'proveAdminAudit', persona });
        });
      },
      async auditAccess(mode: 'audit-only' | 'no-audit' | 'no-audit-people' | 'restore'): Promise<void> {
        const id = ++sequence;
        await new Promise<void>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Audit access timed out.')); }, 60_000);
          pending.set(id, { resolve: () => { clearTimeout(timer); done(); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'auditAccess', mode });
        });
      },
      async prepareAdminPeople(): Promise<PreparedAdminPeople> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('People preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'candidateId' in data) done(data); else reject(new Error('Missing People identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareAdminPeople' });
        });
      },
      async prepareAdminTimetable(): Promise<PreparedAdminTimetable> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Timetable preparation timed out.')); }, 120_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'timetableClassIds' in data) done(data); else reject(new Error('Missing timetable identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareAdminTimetable' });
        });
      },
      async prepareAdminClassJob(classId: string): Promise<PreparedAdminClassJob> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Class job preparation timed out.')); }, 120_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); if (data && 'selfClassId' in data) done(data); else reject(new Error('Missing class job identifiers.')); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action: 'prepareAdminClassJob', classId });
        });
      },
      async adminControl(action: 'rosterOnlyAdminExports' | 'readOnlyAdminImports' | 'readOnlyAdminClasses' | 'rosterOnlyAdminClasses' | 'verifyAdminFamily' | 'restrictAdmin' | 'finishAdminTrialSessions' | 'verifyAdminLifecycle' | 'limitAdminEnrolments' | 'limitAdminPlacement'): Promise<void> {
        const id = ++sequence;
        await new Promise<void>((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Admin control timed out.')); }, 60_000);
          pending.set(id, { resolve: () => { clearTimeout(timer); done(); }, reject: error => { clearTimeout(timer); reject(error); } });
          child.send({ id, action });
        });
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
      async prepareExamLink(): Promise<{ token: string; testId: string; otherTestId: string; fileId: string }> {
        const id = ++sequence;
        return new Promise((done, reject) => {
          const timer = setTimeout(() => { pending.delete(id); reject(new Error('Real exam link preparation timed out.')); }, 60_000);
          pending.set(id, { resolve: data => { clearTimeout(timer); const value = data as unknown as { token?: string; testId?: string; otherTestId?: string; fileId?: string } | undefined;
            if (value?.token && value.testId && value.otherTestId && value.fileId) done({ token: value.token, testId: value.testId, otherTestId: value.otherTestId, fileId: value.fileId }); else reject(new Error('Missing exam link identifiers.')); },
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
