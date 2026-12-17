'use client';

import { AlertCircle, CheckCircle2, Clock3, LoaderCircle, Lock, RotateCcw, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  getAssessmentDraftJobAction,
  getRequestGenerationJobsAction,
  retryAssessmentDraftJobAction,
  startAssessmentDraftAction,
} from './assessment-actions';
import { aiJobFailureCopy, type AiPolicyStatus } from '../ai-assistance/ai-assistance-domain';
import { AiPolicyGate } from '../ai-assistance/ai-policy-gate';
import { ContextTooLargeFailure } from '../attachments/context-too-large-files';
import { draftGateLine, type QuestionnaireAiProposalsView } from '../questionnaire-ai/questionnaire-ai-domain';
import { assessmentDraftJobFailureCopy, assessmentDraftRefusalRefreshes } from '@/lib/api/refusal-copy';
import { ManualStart, RefreshPageButton } from '../generation/manual-start';
import type { AssessmentDraftJob as AssessmentDraftJobRecord, RequestGenerationJobs } from './assessment-schema';
import { settleGenerationAction } from './generation-failure-copy';
import { defaultGenerationJobTiming, startedByLine, useGenerationJob, type GenerationJobCheck, type GenerationJobTiming, type GenerationRefusal } from './use-generation-job';

/** The request's assessment draft job as the jobs read serves it: the job and whether this viewer may retry it (the job's own canRetry). */
export type SeededAssessmentDraftJob = NonNullable<RequestGenerationJobs['assessmentDraft']>;

type JobStatus = AssessmentDraftJobRecord['status'];

const statusCopy = {
  queued: 'Draft generation is queued',
  running: 'Draft generation is running',
  completed: 'Draft generation is ready for Security Analyst review',
  failed: 'Draft generation failed',
} satisfies Record<JobStatus, string>;

/*
 * A draft is generated from the questionnaire's submitted answers, so until the linked questionnaire is
 * submitted the card offers no action and says why (WR-06). Strapi still refuses an early start (409).
 */
export const draftGenerationPrecondition = 'Draft generation can begin only after the linked questionnaire is submitted.';

/* UI-SPEC §12.1, §12.2 and §12.5; the questionnaire card states the same copy. */
const automaticChecksStopped = 'Automatic checks stopped after 30 seconds. Generation may still be running.';
/* True because each registry hands back the request's active job instead of starting a second one (§12.5). */
const jobsReadFailedNotice = 'We couldn’t check whether a generation is already running. If one is, starting generation shows its progress instead of starting another.';

function assessmentHref(assessmentId: string): string {
  return `/app/review/assessments/${encodeURIComponent(assessmentId)}`;
}

/*
 * D-18: a job the viewer did not start is followed through the request's jobs read, as the questionnaire card
 * follows its job (the route is keyed on initiatedByViewer, never on canRetry). The by-id result's canRetry is the
 * served job's own.
 */
async function pollJob(requestId: string, jobId: string, byRequest: boolean): Promise<GenerationJobCheck<AssessmentDraftJobRecord>> {
  if (byRequest) {
    const result = await settleGenerationAction('generationJobs', () => getRequestGenerationJobsAction({ requestId }));
    return result.ok ? { ok: true, entry: result.data.assessmentDraft } : { ok: false, formError: result.formError };
  }
  const result = await settleGenerationAction('assessmentDraft', () => getAssessmentDraftJobAction({ jobId }));
  return result.ok ? { ok: true, entry: { job: result.data, canRetry: result.data.canRetry } } : { ok: false, formError: result.formError };
}

const DRAFT_JOB_GATE = 'The AI is preparing proposals for the questionnaire. Decide them before you generate the draft.';

/* The gate line's text with its link label rendered as the link (the label appears in the sentence, or follows it). */
function gateText(gate: { text: string; link: { label: string; href: string } | null }): ReactNode {
  if (!gate.link) return gate.text;
  const link = <Link className="font-medium text-primary underline-offset-4 hover:underline" href={gate.link.href}>{gate.link.label}</Link>;
  const at = gate.text.indexOf(gate.link.label);
  if (at < 0) return <>{gate.text}{' '}{link}</>;
  return <>{gate.text.slice(0, at)}{link}{gate.text.slice(at + gate.link.label.length)}</>;
}

function JobState({ job, requestId }: { job: AssessmentDraftJobRecord; requestId: string }) {
  const startedBy = startedByLine(job);
  if (job.status === 'completed') {
    return <div className="grid grid-cols-[auto_1fr] gap-x-3 rounded-lg border border-border p-4"><CheckCircle2 aria-hidden="true" /><div><p className="font-medium">{statusCopy.completed}</p><p className="text-sm text-muted-foreground">The generated draft is advisory and has not been released.</p></div></div>;
  }
  if (job.status === 'failed') {
    /* 15-UI-SPEC §13 (D-29, D-33): CONTEXT_TOO_LARGE reads by the shared rule; every other code keeps today's order. */
    return <Alert variant="destructive"><AlertCircle aria-hidden="true" /><AlertTitle>{statusCopy.failed}</AlertTitle><AlertDescription>{job.failureCode === 'CONTEXT_TOO_LARGE' ? <ContextTooLargeFailure failure={job} fallback={aiJobFailureCopy('CONTEXT_TOO_LARGE') ?? job.failureMessage} requestId={requestId} /> : <p>{aiJobFailureCopy(job.failureCode) ?? assessmentDraftJobFailureCopy(job.failureCode) ?? job.failureMessage}</p>}{startedBy ? <p>{startedBy}</p> : null}</AlertDescription></Alert>;
  }
  const another = startedBy ? <p className="text-sm text-muted-foreground">{startedBy}</p> : null;
  if (job.status === 'running') {
    return <div className="grid grid-cols-[auto_1fr] gap-x-3 rounded-lg border border-border p-4"><LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" /><div><p className="font-medium">{statusCopy.running}</p><p className="text-sm text-muted-foreground">A reviewable draft is being prepared from the request, its systems and assets, and the questionnaire answers.</p>{another}</div></div>;
  }
  return <div className="grid grid-cols-[auto_1fr] gap-x-3 rounded-lg border border-border p-4"><Clock3 aria-hidden="true" /><div><p className="font-medium">{statusCopy.queued}</p><p className="text-sm text-muted-foreground">Generation is waiting to start. You can leave this page; the status shows here when you come back.</p>{another}</div></div>;
}

function JobLifecycle({ job }: { job: AssessmentDraftJobRecord }) {
  const reached = [
    { label: 'Queued', reached: Boolean(job.queuedAt) },
    { label: 'Running', reached: 'startedAt' in job && Boolean(job.startedAt) },
    { label: job.status === 'failed' ? 'Failed' : 'Completed', reached: 'completedAt' in job && Boolean(job.completedAt) },
  ].filter((step) => step.reached);

  return (
    <ol aria-label="Draft generation lifecycle" className="flex flex-wrap gap-2 text-sm">
      {reached.map((step) => <li className="rounded-lg border border-border bg-muted px-2 py-1 text-foreground" key={step.label}>{step.label}</li>)}
    </ol>
  );
}

export function AssessmentDraftJob({
  aiInputsChanged,
  aiPolicy,
  aiProposals = null,
  assessmentExists = false,
  className,
  jobsReadFailed = false,
  onJobStatusChange,
  questionnaireId,
  questionnaireSubmitted,
  requestId,
  seededJob,
  timing = defaultGenerationJobTiming,
}: {
  /**
   * Whether the request already has an assessment. A request has at most one, and Strapi refuses a second
   * draft (409), so with no job of this session the card offers nothing and renders nothing (W-1).
   */
  assessmentExists?: boolean;
  /**
   * Phase 13 D-29 (13-UI-SPEC §10.2): the draft's "AI inputs changed" block, rendered on the server by the hub page and
   * handed through as a slot, set above the card's action or state line.
   */
  aiInputsChanged?: ReactNode;
  /** The served AI data policy (D-29); absent when the jobs read failed. */
  aiPolicy?: AiPolicyStatus | null;
  /** Phase 15 (15-UI-SPEC §8.2; D-08): the questionnaire's AI proposals read; open proposals or a proposal job hold the draft back. */
  aiProposals?: QuestionnaireAiProposalsView | null;
  className?: string;
  /** The page's jobs read failed, so nothing could be seeded (UI-SPEC §12.5). */
  jobsReadFailed?: boolean;
  /** Reports the shown job's status, or `null` for none, so the hub can say generation is in progress (§12.3). */
  onJobStatusChange?: (status: JobStatus | null) => void;
  questionnaireId: string;
  /** Whether the linked questionnaire is submitted; until it is, generation cannot begin. */
  questionnaireSubmitted: boolean;
  /** The request the questionnaire belongs to: a job a colleague started is polled through its jobs read (D-18). */
  requestId: string;
  /**
   * The questionnaire's queued, running or failed draft job from the page's jobs read (D-26). A completed job
   * is never seeded.
   */
  seededJob?: SeededAssessmentDraftJob;
  timing?: GenerationJobTiming;
}) {
  /* A served reason of 22-14's may ask for a refresh beside the refusal. */
  const [startRefresh, setStartRefresh] = useState(false);
  const generation = useGenerationJob<AssessmentDraftJobRecord>({
    aiPolicy, name: 'Draft generation', onJobStatusChange, operation: 'assessmentDraft', requestId, seededJob, statusCopy, timing,
    check: (jobId, byRequest) => pollJob(requestId, jobId, byRequest),
  });
  const { announcement, checkAgain, formError, job, pending, startError, timedOut } = generation;
  const refused = (refusal: GenerationRefusal) => {
    generation.showRefusal(refusal);
    setStartRefresh(assessmentDraftRefusalRefreshes(refusal.reason));
  };
  const start = () => generation.start(() => startAssessmentDraftAction({ questionnaireId }), refused);
  const retry = () => generation.retry((jobId) => retryAssessmentDraftJobAction({ jobId }), refused);

  /*
   * The card stays mounted while the page re-renders: starting a draft revalidates this page, and the new
   * assessment can exist by then. The session that generated it keeps its job, its state and its link.
   */
  if (assessmentExists && !job) return aiInputsChanged ? <GenerationSignalCard className={className} title="Assessment draft generation">{aiInputsChanged}</GenerationSignalCard> : null;

  const generateButton = <Button data-print="hidden" disabled={pending} onClick={() => void start()} type="button"><Sparkles aria-hidden="true" />{pending ? 'Starting draft generation…' : 'Generate assessment draft'}</Button>;
  /* 12-UI-SPEC §11.1: the policy gates the action wherever the card offers one. */
  /*
   * 15-UI-SPEC §8.2 (D-08): while the questionnaire has open AI proposals, or a proposal job is preparing more, the draft
   * waits; the line links to the panel. Strapi refuses the draft too (AI_PROPOSALS_OPEN), so this is guidance, not the gate.
   */
  const proposalJobActive = aiProposals?.jobs.some((job) => job.status === 'queued' || job.status === 'running') ?? false;
  const gate = aiProposals
    ? draftGateLine(aiProposals.openCount, aiProposals.questionnaireId)
      ?? (proposalJobActive ? { text: DRAFT_JOB_GATE, link: { label: 'Go to AI proposals', href: `/app/review/questionnaires/${encodeURIComponent(aiProposals.questionnaireId)}#ai-proposals` } } : null)
    : null;
  const gateLine = gate ? <p className="flex items-start gap-2 text-sm text-foreground-secondary"><Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><span>{gateText(gate)}</span></p> : null;
  const generate = gateLine ?? <AiPolicyGate action={generateButton} policy={aiPolicy} />;

  return (
    <Card className={className}>
      <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-heading-sm">Assessment draft generation</h2>
          <p className="mt-1 text-sm text-muted-foreground">Generate a draft Risk Assessment from the submitted questionnaire. The draft is advisory: it is recorded as initiated by you and is released only by a Security Analyst after review.</p>
        </div>
        {job ? <Badge variant="outline">Attempt {job.attempt}</Badge> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <div aria-atomic="true" aria-live="polite" className="sr-only" role="status">{announcement}</div>
        {aiInputsChanged}
        {!job && questionnaireSubmitted && jobsReadFailed ? <p className="text-sm text-foreground-secondary">{jobsReadFailedNotice}</p> : null}
        {job ? <JobLifecycle job={job} />
          : questionnaireSubmitted ? generate
            : <p className="text-sm text-muted-foreground">{draftGenerationPrecondition}</p>}
        {job && !timedOut ? <JobState job={job} requestId={requestId} /> : null}
        {startError ? <Alert variant="destructive" role="alert"><AlertCircle aria-hidden="true" /><AlertTitle>Draft generation couldn’t start</AlertTitle><AlertDescription className="grid gap-2"><p>{startError}</p>{startRefresh ? <RefreshPageButton /> : null}</AlertDescription></Alert> : null}
        {formError ? <Alert variant="destructive" role="alert"><AlertCircle aria-hidden="true" /><AlertTitle>Status unavailable</AlertTitle><AlertDescription>{formError}</AlertDescription></Alert> : null}
        {timedOut ? <div className="grid gap-3 rounded-lg border border-border p-4"><div className="flex items-center gap-2"><Clock3 aria-hidden="true" /><p className="font-medium">Taking longer than expected</p></div><p className="text-sm text-muted-foreground">{automaticChecksStopped}</p><Button className="w-fit" data-print="hidden" onClick={checkAgain} type="button" variant="outline">Check again</Button></div> : null}
        {/* D-18 (UI-SPEC §13): every analyst on the request may retry a failed job; one the viewer may not retry offers a new draft. */}
        {/* WR-308 (D-29): Retry generates too, so the served policy gates it, without the idle state's caption. */}
        {job?.status === 'failed'
          ? (job.canRetry
            ? <AiPolicyGate action={<Button data-print="hidden" disabled={pending} onClick={() => void retry()} type="button" variant="outline"><RotateCcw aria-hidden="true" />{pending ? 'Retrying draft generation…' : 'Retry draft generation'}</Button>} caption={false} policy={aiPolicy} />
            : (questionnaireSubmitted ? generate : null))
          : null}
        {/*
          * 22-24 (G-20; D-22; X-80; 22-UI-SPEC §11.1): after the policy alert or the failed run's retry, the start without AI,
          * from the served state alone; a job this card shows as live or completed is the card's own news first.
          */}
        {!job || job.status === 'failed' ? <ManualStart kind="assessmentDraft" policy={aiPolicy} recordId={questionnaireId} state={aiPolicy?.manualStart.assessmentDraft} /> : null}
        {job?.status === 'completed' ? <Link className={buttonVariants()} data-print="hidden" href={assessmentHref(job.assessmentId)}>Open assessment draft</Link> : null}
      </CardContent>
    </Card>
  );
}

/*
 * Phase 13 D-29 (13-UI-SPEC §10.2): a generation card that offers nothing, kept for its target's served signal. The draft
 * card once the request has its assessment (W-1), and the questionnaire card once the Requestor starts answering
 * (WR-306): while the signal says notes changed the target's AI inputs since it was generated, the card stays to say so,
 * titled as the card is, with no action of its own.
 */
export function GenerationSignalCard({ children, className, title }: { children: ReactNode; className?: string; title: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <h2 className="text-heading-sm">{title}</h2>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
