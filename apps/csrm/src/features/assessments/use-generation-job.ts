import { useEffect, useRef, useState } from 'react';

import type { ConflictReason } from '@/lib/api/conflict-reasons';
import type { AiPolicyStatus } from '../ai-assistance/ai-assistance-domain';
import { settleGenerationAction, type GenerationOperation } from './generation-failure-copy';
import { generationRefusalMessage, servedReason } from './generation-refusal';

/*
 * The state of one generation card: the job it shows, the status checks that follow it, and its start and retry. The
 * questionnaire and assessment draft cards run the same cycle, and each keeps its own actions, copy and markup.
 */

export interface GenerationJobTiming {
  pollIntervalMs: number;
  timeoutMs: number;
  now: () => number;
  setTimeout: (handler: () => void, timeout: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (handle: ReturnType<typeof setTimeout>) => void;
}

export const defaultGenerationJobTiming: GenerationJobTiming = {
  pollIntervalMs: 1_000,
  timeoutMs: 30_000,
  now: () => Date.now(),
  setTimeout: (handler, timeout) => globalThis.setTimeout(handler, timeout),
  clearTimeout: (handle) => globalThis.clearTimeout(handle),
};

type GenerationJobRecord = {
  jobId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  canRetry: boolean;
  initiatedByViewer: boolean;
  initiatedBy: { displayName: string } | null;
};

/** The request's job as the jobs read serves it: the job and whether this viewer may retry it (the job's own canRetry). */
export type SeededGenerationJob<Job> = { job: Job; canRetry: boolean };

type ActionResult<Job> = { ok: true; data: Job } | { ok: false; formError: string; reason?: ConflictReason };
export type GenerationJobCheck<Job> = { ok: true; entry: SeededGenerationJob<Job> | null } | { ok: false; formError: string };

/** A refused start or retry: what to tell the analyst, the action's own sentence, and the served reason when it named one. */
export type GenerationRefusal = { message: string; formError: string; reason: ConflictReason | undefined };

/*
 * UI-SPEC §13 (D-18): a job a colleague started names them, whether it is queued, running or failed; the viewer's
 * own job, including the attempt their retry started, shows no line. A person who can no longer be read is not named.
 */
export function startedByLine(job: GenerationJobRecord): string | null {
  return job.initiatedByViewer || !job.initiatedBy ? null : `Started by ${job.initiatedBy.displayName}.`;
}

export function useGenerationJob<Job extends GenerationJobRecord>({ aiPolicy, check, name, onJobStatusChange, operation, requestId, seededJob, statusCopy, timing }: {
  aiPolicy?: AiPolicyStatus | null;
  /**
   * Reads the job again. D-18: a job the viewer did not start is followed through the request's jobs read
   * (`byRequest`), which also follows a job that a colleague's start replaced.
   */
  check: (jobId: string, byRequest: boolean) => Promise<GenerationJobCheck<Job>>;
  /** What the card generates, as its announcements begin: `Draft generation`. */
  name: string;
  /** Reports the shown job's status, or `null` for none, so the hub can say generation is in progress (§12.3). */
  onJobStatusChange?: (status: Job['status'] | null) => void;
  operation: GenerationOperation;
  requestId: string;
  seededJob?: SeededGenerationJob<Job>;
  statusCopy: Readonly<Record<Job['status'], string>>;
  timing: GenerationJobTiming;
}) {
  const statusLine = (job: Job): string => statusCopy[job.status as Job['status']];
  /* D-18: the job carries whether this viewer may retry it and whether they started it, so the card keeps no copy. */
  const [job, setJob] = useState<Job | null>(seededJob?.job ?? null);
  const [announcement, setAnnouncement] = useState(seededJob ? statusLine(seededJob.job) : '');
  /* A status check that failed (UI-SPEC §12.1 `Status unavailable`). */
  const [formError, setFormError] = useState<string | null>(null);
  /* A start or retry Strapi refused: not a status check, so it has its own title. */
  const [startError, setStartError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [pollCycle, setPollCycle] = useState(0);
  const mountedRef = useRef(true);
  const requestInFlightRef = useRef(false);
  const activeJobIdRef = useRef<string | null>(seededJob?.job.jobId ?? null);
  const pollingStartedAtRef = useRef<number | null>(seededJob ? timing.now() : null);
  /* The render's own check, so a new function identity never restarts the wait for the next one. */
  const checkRef = useRef(check);
  checkRef.current = check;

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const shownStatus = job?.status ?? null;
  useEffect(() => { onJobStatusChange?.(shownStatus); }, [onJobStatusChange, shownStatus]);

  /** Follows `next` from now: the checks restart their 30 seconds. */
  function follow(next: Job) {
    activeJobIdRef.current = next.jobId;
    pollingStartedAtRef.current = timing.now();
    setTimedOut(false);
    setJob(next);
    setAnnouncement(statusLine(next));
  }

  /*
   * `router.refresh()` and revalidation hand the card a new seed object with the same content, so the card
   * resets only when the seeded job, its status, the viewer's retry right or whose it is changes. A seed that disappears
   * (the job completed, so it is no longer seeded) leaves this session's job, and its link, in place.
   */
  const seededKey = seededJob ? `${seededJob.job.jobId}:${seededJob.job.status}:${seededJob.job.canRetry}:${seededJob.job.initiatedByViewer}` : null;
  useEffect(() => {
    if (!seededJob) return;
    setFormError(null);
    setStartError(null);
    follow(seededJob.job);
    // Keyed on the seed's content, not on the object (see above); `seededJob` is this render's seed.
  }, [seededKey]);

  useEffect(() => {
    if (!job || job.status === 'completed' || job.status === 'failed' || timedOut) return;
    if (pollingStartedAtRef.current === null) pollingStartedAtRef.current = timing.now();
    const remaining = timing.timeoutMs - (timing.now() - pollingStartedAtRef.current);
    if (remaining <= 0) {
      setTimedOut(true);
      setAnnouncement(`${name} polling timed out`);
      return;
    }
    const polledJobId = job.jobId;
    const byRequest = job.initiatedByViewer !== true;
    const handle = timing.setTimeout(() => {
      if (!mountedRef.current || requestInFlightRef.current) return;
      requestInFlightRef.current = true;
      void checkRef.current(polledJobId, byRequest).then((result) => {
        if (!mountedRef.current || activeJobIdRef.current !== polledJobId) return;
        if (!result.ok) {
          setFormError(result.formError);
          setAnnouncement(`${name} status could not be checked`);
          return;
        }
        setFormError(null);
        const { entry } = result;
        if (!entry) {
          /* The server no longer holds a job for this request. */
          activeJobIdRef.current = null;
          setJob(null);
          setAnnouncement('');
          return;
        }
        activeJobIdRef.current = entry.job.jobId;
        setJob((current) => {
          if (current?.jobId !== entry.job.jobId || current.status !== entry.job.status) setAnnouncement(statusLine(entry.job));
          return entry.job;
        });
      }).finally(() => {
        requestInFlightRef.current = false;
        /*
         * WR-202: always schedule the next check. A tick that found this check in flight was skipped, and the
         * job shown may have changed meanwhile (a refreshed seed); the effect re-reads whichever job is shown,
         * and stops for none, a completed or failed job, or the timeout.
         */
        if (mountedRef.current) setPollCycle((current) => current + 1);
      });
    }, Math.min(timing.pollIntervalMs, remaining));
    return () => timing.clearTimeout(handle);
  }, [job, pollCycle, requestId, timedOut, timing]);

  /** Runs a start or a retry and follows the job it answers with. Resolves `false` when there is none. */
  async function send(action: () => Promise<ActionResult<Job>>, refusedAnnouncement: string, onRefused: (refusal: GenerationRefusal) => void): Promise<boolean> {
    requestInFlightRef.current = true;
    setPending(true);
    setFormError(null);
    setStartError(null);
    const result: ActionResult<Job> = await settleGenerationAction(operation, action);
    /*
     * WR-408, IN-303, IN-104: a refusal by the AI data policy names the classification and the approved limit as they
     * stand, for a start and a retry alike.
     */
    const reason = result.ok ? undefined : servedReason(result);
    const message = result.ok ? null : await generationRefusalMessage({ requestId, formError: result.formError, reason, servedPolicy: aiPolicy });
    requestInFlightRef.current = false;
    if (!mountedRef.current) return false;
    setPending(false);
    if (!result.ok) {
      onRefused({ message: message ?? result.formError, formError: result.formError, reason });
      setAnnouncement(refusedAnnouncement);
      return false;
    }
    /*
     * A start hands back the request's active job, which a colleague may have started, and a retry is the retrying
     * analyst's own attempt (D-18, G-3); the served job says whose it is (§12.5, §13).
     */
    follow(result.data);
    return true;
  }

  const showRefusal = (refusal: GenerationRefusal) => setStartError(refusal.message);
  /* A failed job is terminal, so starting again from it is how another analyst moves on (D-26). A live one blocks a start. */
  const canStart = () => !requestInFlightRef.current && !pending && (!job || job.status === 'failed');

  return {
    job, announcement, formError, pending, startError, timedOut,
    canStart,
    clearErrors() {
      setFormError(null);
      setStartError(null);
    },
    showRefusal,
    async start(action: () => Promise<ActionResult<Job>>, onRefused = showRefusal): Promise<boolean> {
      return canStart() ? send(action, `${name} could not be started`, onRefused) : false;
    },
    async retry(action: (jobId: string) => Promise<ActionResult<Job>>, onRefused = showRefusal): Promise<boolean> {
      if (job?.status !== 'failed' || !canStart()) return false;
      return send(() => action(job.jobId), `${name} could not be retried`, onRefused);
    },
    checkAgain() {
      pollingStartedAtRef.current = timing.now();
      setTimedOut(false);
      setFormError(null);
      setAnnouncement(`Checking the current ${name.charAt(0).toLowerCase()}${name.slice(1)} status`);
      setPollCycle((current) => current + 1);
    },
  };
}
