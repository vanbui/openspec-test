'use client';

import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Checkbox, Input, RadioCards, Textarea } from '@/components/ui/field';
import type { Question } from '@/lib/types';
import { QuestionNumber } from './shared';

/*
  One question, one control. Text answers save after a short pause and on
  blur; choices save as soon as they change. Each question is a labelled
  group so a screen reader hears the question before the control.
*/

export type AnswerValue = string | string[] | null;

export function AnswerField({
  q,
  num,
  error,
  onSave,
  shownWhen,
  focusId,
}: {
  q: Question;
  num: string;
  error?: string | null;
  onSave: (value: AnswerValue) => void;
  shownWhen?: React.ReactNode;
  /** id given to the first focusable control, used to jump to a question with an error */
  focusId: string;
}) {
  const textLike = q.answerType === 'TEXT' || q.answerType === 'LONG_TEXT' || q.answerType === 'DATE';
  const [text, setText] = React.useState(typeof q.answer === 'string' ? q.answer : '');
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = React.useRef(text);

  // Keep local text in step if the stored answer changes elsewhere (reset demo, another tab)
  React.useEffect(() => {
    if (!textLike) return;
    const stored = typeof q.answer === 'string' ? q.answer : '';
    if (stored !== last.current) {
      setText(stored);
      last.current = stored;
    }
  }, [q.answer, textLike]);

  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const commit = (v: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (v === last.current) return;
    last.current = v;
    onSave(v.trim() ? v : null);
  };
  const schedule = (v: string) => {
    setText(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => commit(v), 700);
  };

  const hintId = q.help ? `${focusId}-hint` : undefined;
  const errorId = error ? `${focusId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  const labelId = `${focusId}-label`;

  let control: React.ReactNode;
  switch (q.answerType) {
    case 'TEXT':
      control = (
        <Input
          id={focusId}
          value={text}
          onChange={(e) => schedule(e.target.value)}
          onBlur={() => commit(text)}
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          aria-required={q.required || undefined}
        />
      );
      break;
    case 'LONG_TEXT':
      control = (
        <Textarea
          id={focusId}
          rows={4}
          value={text}
          onChange={(e) => schedule(e.target.value)}
          onBlur={() => commit(text)}
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          aria-required={q.required || undefined}
        />
      );
      break;
    case 'DATE':
      control = (
        <Input
          id={focusId}
          type="date"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            commit(e.target.value);
          }}
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          aria-required={q.required || undefined}
          className="w-auto min-w-44"
        />
      );
      break;
    case 'BOOLEAN':
    case 'SINGLE_SELECT': {
      const options = q.answerType === 'BOOLEAN' ? ['Yes', 'No'] : (q.options ?? []);
      control = (
        <div id={focusId} tabIndex={-1} className="rounded-xl outline-none">
          <RadioCards
            value={typeof q.answer === 'string' ? q.answer : ''}
            onValueChange={(v) => onSave(v)}
            options={options.map((o) => ({ value: o, label: o }))}
            columns={options.length <= 2 ? 2 : options.length === 3 ? 3 : 2}
            ariaLabel={q.text}
          />
        </div>
      );
      break;
    }
    case 'MULTI_SELECT': {
      const cur = Array.isArray(q.answer) ? q.answer : [];
      control = (
        <div id={focusId} tabIndex={-1} className="grid gap-2 rounded-xl outline-none sm:grid-cols-2">
          {(q.options ?? []).map((o) => (
            <label
              key={o}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-[border-color,background-color] duration-150',
                cur.includes(o) ? 'border-accent bg-accent-soft' : 'border-line-strong bg-card hover:border-field',
              )}
            >
              <Checkbox
                checked={cur.includes(o)}
                aria-label={o}
                onCheckedChange={(v) => onSave(v ? [...cur, o] : cur.filter((x) => x !== o))}
              />
              <span className="text-sm font-medium text-ink" aria-hidden="true">
                {o}
              </span>
            </label>
          ))}
        </div>
      );
      break;
    }
  }

  const grouped = q.answerType === 'BOOLEAN' || q.answerType === 'SINGLE_SELECT' || q.answerType === 'MULTI_SELECT';

  return (
    <div
      role={grouped ? 'group' : undefined}
      aria-labelledby={grouped ? labelId : undefined}
      aria-describedby={grouped ? describedBy : undefined}
      className={cn('flex gap-3 border-b border-line px-4 py-5 last:border-0 sm:px-5', error && 'shadow-[inset_3px_0_0_var(--danger-fg)]')}
    >
      <QuestionNumber num={num} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <p id={labelId} className="text-sm font-medium text-ink">
            {q.text}
            {!q.required ? <span className="ml-1.5 text-xs font-normal text-muted">Optional</span> : null}
          </p>
          {shownWhen}
          {q.help ? (
            <p id={hintId} className="mt-1 text-xs text-muted">
              {q.help}
            </p>
          ) : null}
        </div>
        <div key={error ? 'err' : 'ok'} className={error ? 'nudge' : undefined}>
          {control}
        </div>
        {error ? (
          <p id={errorId} className="flex items-start gap-1.5 text-xs font-medium text-danger-fg">
            <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
