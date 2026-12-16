'use client';

import * as React from 'react';
import { CornerDownRight, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Card, Section } from '@/components/csrm/page';
import type { Tone } from '@/components/ui/badge';
import { isAnswered } from '@/lib/domain';
import { fmtDate } from '@/lib/format';
import type { AnswerType, Question, Questionnaire } from '@/lib/types';

/* ---------- Grouping and numbering ---------- */

export type NumberedQuestion = { q: Question; num: string };
export type QuestionSection = { name: string; slug: string; items: NumberedQuestion[] };

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

/** Sections in order of first appearance; questions numbered "section.question" */
export function groupSections(questions: Question[]): QuestionSection[] {
  const out: QuestionSection[] = [];
  for (const q of questions) {
    let s = out.find((x) => x.name === q.section);
    if (!s) {
      s = { name: q.section, slug: `s-${slugify(q.section)}`, items: [] };
      out.push(s);
    }
    s.items.push({ q, num: `${out.indexOf(s) + 1}.${s.items.length + 1}` });
  }
  return out;
}

export function numberMap(sections: QuestionSection[]) {
  const m = new Map<string, string>();
  sections.forEach((s) => s.items.forEach((i) => m.set(i.q.id, i.num)));
  return m;
}

/* ---------- Labels ---------- */

export const answerTypeLabel: Record<AnswerType, string> = {
  TEXT: 'Short text',
  LONG_TEXT: 'Long text',
  BOOLEAN: 'Yes or no',
  SINGLE_SELECT: 'One choice',
  MULTI_SELECT: 'Several choices',
  DATE: 'Date',
};

/** The analyst's view of where a questionnaire stands (the requestor sees questionnaireStatus) */
export const analystStatus: Record<Questionnaire['status'], { label: string; tone: Tone }> = {
  DRAFTING: { label: 'Drafting', tone: 'warning' },
  RELEASED: { label: 'With requestor', tone: 'info' },
  SUBMITTED: { label: 'To review', tone: 'warning' },
  REVIEWED: { label: 'Reviewed', tone: 'success' },
};

export function formatAnswer(q: Question): string | null {
  if (!isAnswered(q)) return null;
  if (Array.isArray(q.answer)) return q.answer.join(', ');
  if (q.answerType === 'DATE') return fmtDate(String(q.answer));
  return String(q.answer);
}

/* ---------- Progress ---------- */

export function ProgressMeter({
  answered,
  total,
  label = 'Questionnaire progress',
  className,
}: {
  answered: number;
  total: number;
  label?: string;
  className?: string;
}) {
  const p = total ? answered / total : 0;
  return (
    <div className={className}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={answered}
        aria-valuetext={`${answered} of ${total} answered`}
        className="h-1.5 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-[600ms] ease-[var(--ease-out)]"
          style={{ transform: `scaleX(${p})` }}
        />
      </div>
      <p className="tabular mt-1.5 text-xs text-ink-2">
        {answered} of {total} answered
      </p>
    </div>
  );
}

/* ---------- Small pieces ---------- */

export function QuestionNumber({ num }: { num: string }) {
  return <span className="tabular shrink-0 pt-px font-mono text-xs text-muted">{num}</span>;
}

export function ShownWhen({ q, numbers }: { q: Question; numbers: Map<string, string> }) {
  if (!q.showIf) return null;
  return (
    <p className="mt-1 flex items-center gap-1 text-xs text-muted">
      <CornerDownRight className="size-3 shrink-0" aria-hidden="true" />
      Asked when {numbers.get(q.showIf.questionId) ?? 'an earlier question'} is “{q.showIf.equals}”
    </p>
  );
}

export function AiMark({ children = 'AI proposal' }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-warning-line bg-warning-bg px-1.5 py-px text-[0.6875rem] font-medium text-warning-fg">
      <Sparkles className="size-3" aria-hidden="true" />
      {children}
    </span>
  );
}

/* ---------- Read-only answers, grouped by section ---------- */

export function AnswersBySection({
  questionnaire,
  questions,
  startIndex = 1,
  showUnanswered = true,
  answersHidden = false,
}: {
  questionnaire: Questionnaire;
  questions: Question[];
  startIndex?: number;
  showUnanswered?: boolean;
  /** Show only whether a question is answered, not the answer (drafts stay the requestor's) */
  answersHidden?: boolean;
}) {
  const sections = groupSections(questions);
  const numbers = numberMap(sections);
  return (
    <>
      {sections.map((s, si) => (
        <Section key={s.slug} id={s.slug} index={String(si + startIndex).padStart(2, '0')} title={s.name}>
          <Card as="article" className="overflow-hidden">
            <ol>
              {s.items
                .filter(({ q }) => showUnanswered || isAnswered(q))
                .map(({ q, num }) => {
                  const a = formatAnswer(q);
                  return (
                    <li key={q.id} className="flex gap-3 border-b border-line px-4 py-4 last:border-0 sm:px-5">
                      <QuestionNumber num={num} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink">
                          {q.text}
                          {!q.required ? <span className="ml-1.5 text-xs font-normal text-muted">Optional</span> : null}
                        </p>
                        <ShownWhen q={q} numbers={numbers} />
                        {answersHidden ? (
                          <p className={cn('mt-1.5 text-[0.8125rem]', a ? 'text-success-fg' : 'text-muted')}>
                            {a ? 'Answered' : 'Not answered yet'}
                          </p>
                        ) : a ? (
                          <p className="mt-1.5 whitespace-pre-line text-sm text-ink-2 [overflow-wrap:anywhere]">{a}</p>
                        ) : (
                          <p className="mt-1.5 text-sm italic text-muted">No answer</p>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ol>
          </Card>
        </Section>
      ))}
    </>
  );
}
