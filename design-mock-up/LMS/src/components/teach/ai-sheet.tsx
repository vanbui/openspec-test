'use client';

import * as React from 'react';
import {
  Ban,
  Check,
  CircleDashed,
  Hourglass,
  Loader,
  RotateCcw,
  ShieldOff,
  Sparkles,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/overlay';
import { StatusBadge } from '@/components/ui/badge';
import { Prose, ScoreText } from '@/components/kit/lms';
import { cn } from '@/lib/cn';
import { fmtDateTime } from '@/lib/format';
import { rubricMax, rubricScore } from '@/lib/scoring';
import type { AiSuggestion, Homework } from '@/lib/types';
import { WordDiff } from './word-diff';

export type AiPart = 'feedback' | 'correction' | 'rubric';

type Line = { icon: LucideIcon; text: string; tone: 'muted' | 'accent' | 'warning' | 'success' };

/* Status lines, in the product's words */
export function aiLine(ai: AiSuggestion | undefined, consent: boolean): Line {
  if (!consent) return { icon: ShieldOff, text: 'AI suggestions are off for this learner: no guardian consent.', tone: 'muted' };
  switch (ai?.status ?? 'none') {
    case 'queued':
      return { icon: Hourglass, text: 'AI suggestions queued', tone: 'accent' };
    case 'processing':
      return { icon: Loader, text: 'AI suggestions in progress', tone: 'accent' };
    case 'ready':
      return { icon: Sparkles, text: 'AI suggestions ready: review before adopting.', tone: 'success' };
    case 'cancelled':
      return { icon: Ban, text: 'AI suggestions cancelled.', tone: 'muted' };
    case 'failed':
      return { icon: TriangleAlert, text: 'AI suggestions could not be prepared. Your marking has not changed.', tone: 'warning' };
    default:
      return { icon: CircleDashed, text: 'No AI suggestions requested.', tone: 'muted' };
  }
}

/** Short state for the button that opens the sheet */
export function aiChip(ai: AiSuggestion | undefined, consent: boolean) {
  if (!consent) return 'Off';
  const s = ai?.status ?? 'none';
  if (s === 'ready') return 'Ready';
  if (s === 'queued' || s === 'processing') return 'Working';
  return null;
}

export function AiSheet({
  open,
  onOpenChange,
  ai,
  consent,
  firstName,
  hw,
  essay,
  current,
  canUndo,
  onRequest,
  onCancel,
  onAdopt,
  onUndo,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  ai: AiSuggestion | undefined;
  consent: boolean;
  firstName: string;
  hw: Homework;
  essay: string;
  /** What is in the editor now, to say when adopting would replace it */
  current: { feedback: string; correction: string; rubric: Record<string, number> };
  canUndo: (part: AiPart) => boolean;
  onRequest: () => void;
  onCancel: () => void;
  onAdopt: (part: AiPart) => void;
  onUndo: (part: AiPart) => void;
}) {
  const line = aiLine(ai, consent);
  const status = ai?.status ?? 'none';
  const working = status === 'queued' || status === 'processing';
  const adopted = new Set(ai?.adopted ?? []);
  const LineIcon = line.icon;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="AI suggestions"
      description={`Advisory only. Adopting copies a part into your marking, where you can edit it. Only Publish releases marking to ${firstName}.`}
      width="lg"
      footer={
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Back to marking
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div
          className={cn(
            'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-3',
            line.tone === 'success' && 'border-success-line bg-success-bg',
            line.tone === 'warning' && 'border-warning-line bg-warning-bg',
            line.tone === 'accent' && 'border-accent/35 bg-accent-soft',
            line.tone === 'muted' && 'border-line bg-paper',
          )}
        >
          <p role="status" className="flex min-w-0 flex-1 items-start gap-2 text-sm text-ink">
            <LineIcon
              className={cn(
                'mt-0.5 size-4 shrink-0',
                line.tone === 'success' && 'text-success-fg',
                line.tone === 'warning' && 'text-warning-fg',
                line.tone === 'accent' && 'text-accent',
                line.tone === 'muted' && 'text-muted',
                status === 'processing' && consent && 'motion-safe:animate-spin [animation-duration:2.4s]',
              )}
              aria-hidden="true"
            />
            <span>
              {line.text}
              {ai?.requestedAt && consent && status !== 'none' ? (
                <span className="block text-xs text-muted">Requested {fmtDateTime(ai.requestedAt)}</span>
              ) : null}
            </span>
          </p>
          {/* One slot, one element: focus stays put as Request turns into Cancel and back */}
          {consent && status !== 'ready' ? (
            <Button
              key="ai-action"
              variant={working ? 'ghost' : 'primary'}
              size="sm"
              onClick={working ? onCancel : onRequest}
              data-autofocus={status === 'none' ? '' : undefined}
            >
              {working ? null : status === 'none' ? <Sparkles aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
              {working ? 'Cancel request' : status === 'none' ? 'Request AI suggestions' : 'Request again'}
            </Button>
          ) : null}
        </div>

        {!consent ? (
          <p className="text-sm text-muted">
            A guardian can turn on AI-assisted marking from their consents. Until then, mark this work as usual.
          </p>
        ) : null}

        {consent && working ? (
          <div className="flex flex-col gap-3" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-xl border border-line p-4">
                <div className="skeleton h-3 w-32" />
                <div className="skeleton mt-3 h-3 w-full" />
                <div className="skeleton mt-2 h-3 w-4/5" />
              </div>
            ))}
          </div>
        ) : null}

        {consent && status === 'ready' && ai ? (
          <>
            <PartCard
              title="Suggested feedback"
              part="feedback"
              adopted={adopted.has('feedback')}
              replaces={!!current.feedback.trim() && current.feedback !== ai.feedback}
              canUndo={canUndo('feedback')}
              onAdopt={onAdopt}
              onUndo={onUndo}
            >
              <Prose text={ai.feedback ?? ''} className="text-sm" />
            </PartCard>

            <PartCard
              title="Suggested correction"
              part="correction"
              adopted={adopted.has('correction')}
              replaces={!!current.correction.trim() && current.correction !== ai.correction}
              canUndo={canUndo('correction')}
              onAdopt={onAdopt}
              onUndo={onUndo}
            >
              <WordDiff from={essay} to={ai.correction ?? ''} className="[&_div]:text-[0.9375rem]" />
            </PartCard>

            <PartCard
              title="Suggested rubric"
              part="rubric"
              adopted={adopted.has('rubric')}
              replaces={Object.keys(current.rubric).length > 0}
              canUndo={canUndo('rubric')}
              onAdopt={onAdopt}
              onUndo={onUndo}
              aside={
                <ScoreText points={rubricScore(hw.criteria, ai.rubric ?? {})} max={rubricMax(hw.criteria)} />
              }
            >
              <ul className="flex flex-col divide-y divide-line">
                {hw.criteria.map((c) => {
                  const pts = ai.rubric?.[c.id];
                  const tier = c.tiers.find((t) => t.points === pts);
                  const max = Math.max(...c.tiers.map((t) => t.points));
                  return (
                    <li key={c.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                      <span className="min-w-0">
                        <span className="block text-sm text-ink">{c.name}</span>
                        <span className="block text-xs text-muted">{tier?.description ?? 'No tier suggested'}</span>
                      </span>
                      <ScoreText points={pts ?? 0} max={max} size="sm" className="pt-0.5" />
                    </li>
                  );
                })}
              </ul>
            </PartCard>
          </>
        ) : null}
      </div>
    </Sheet>
  );
}

function PartCard({
  title,
  part,
  adopted,
  replaces,
  canUndo,
  onAdopt,
  onUndo,
  aside,
  children,
}: {
  title: string;
  part: AiPart;
  adopted: boolean;
  replaces: boolean;
  canUndo: boolean;
  onAdopt: (p: AiPart) => void;
  onUndo: (p: AiPart) => void;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = `ai-${part}`;
  return (
    <section aria-labelledby={id} className="rounded-xl border border-line bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <h3 id={id} className="text-sm font-medium text-ink">
          {title}
        </h3>
        {aside}
      </div>
      <div className="px-4 py-3">{children}</div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-2.5">
        {/* The same button adopts and undoes, so keyboard focus is not lost */}
        {!adopted || canUndo ? (
          <Button key="part-action" variant={adopted ? 'ghost' : 'outline'} size="sm" onClick={() => (adopted ? onUndo(part) : onAdopt(part))}>
            {adopted ? <Undo2 aria-hidden="true" /> : null}
            {adopted ? 'Undo' : `Adopt ${part}`}
            {adopted ? <span className="sr-only"> adopting the {part}</span> : null}
          </Button>
        ) : null}
        {adopted ? (
          <StatusBadge tone="success" icon={Check}>
            In your marking
          </StatusBadge>
        ) : replaces ? (
          <span className="text-xs text-muted">Replaces what is in your {part} now. You can undo it.</span>
        ) : null}
        <span role="status" className="sr-only">
          {adopted && canUndo ? `Adopted. The ${part} is in your marking.` : ''}
        </span>
      </div>
    </section>
  );
}
