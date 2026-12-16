'use client';

import * as React from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Card } from '@/components/csrm/page';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/overlay';
import type { Question, Questionnaire } from '@/lib/types';
import { AiMark, answerTypeLabel, groupSections, numberMap, QuestionNumber, ShownWhen } from './shared';

/*
  The questions as security will release them, grouped by section. AI
  proposals sit in place with their decision buttons, so the analyst reads
  each one in context rather than in a separate queue.
*/
export function GovernanceList({
  questionnaire,
  onAccept,
  onEdit,
  onRemove,
  onAdd,
  pending,
}: {
  questionnaire: Questionnaire;
  onAccept: (q: Question) => void;
  onEdit: (q: Question) => void;
  onRemove: (q: Question) => void;
  onAdd: (section: string) => void;
  /** Placeholder rows while the AI drafts more questions */
  pending?: React.ReactNode;
}) {
  const sections = groupSections(questionnaire.questions);
  const numbers = numberMap(sections);
  return (
    <div className="flex flex-col gap-4">
      {sections.map((s) => (
        <Card key={s.slug} as="section" aria-labelledby={`${s.slug}-h`} className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 sm:px-5">
            <h3 id={`${s.slug}-h`} className="text-sm font-medium text-ink">
              {s.name}
              <span className="tabular ml-2 font-mono text-[0.6875rem] font-normal text-muted">{s.items.length}</span>
            </h3>
            <Button size="sm" variant="quiet" onClick={() => onAdd(s.name)} aria-label={`Add a question to ${s.name}`}>
              <Plus aria-hidden="true" />
              Add
            </Button>
          </div>
          <ol>
            {s.items.map(({ q, num }) => (
              <li
                key={q.id}
                className={cn(
                  'flex flex-col gap-3 border-b border-line px-4 py-4 last:border-0 sm:flex-row sm:items-start sm:px-5',
                  q.proposal && 'shadow-[inset_3px_0_0_var(--warning-fg)]',
                )}
              >
                <div className="flex min-w-0 flex-1 gap-3">
                  <QuestionNumber num={num} />
                  <div className="min-w-0 flex-1">
                    {q.proposal ? (
                      <p className="mb-1.5">
                        <AiMark>{q.proposal === 'change' ? 'AI reworded' : 'AI proposal'}</AiMark>
                      </p>
                    ) : null}
                    <p className="text-sm font-medium text-ink">{q.text}</p>
                    {q.help ? <p className="mt-1 text-xs text-muted">{q.help}</p> : null}
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
                      <span>{answerTypeLabel[q.answerType]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.required ? 'Required' : 'Optional'}</span>
                      {q.options?.length ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="min-w-0 text-ink-2">{q.options.join(' / ')}</span>
                        </>
                      ) : null}
                    </p>
                    <ShownWhen q={q} numbers={numbers} />
                  </div>
                </div>
                {q.proposal ? (
                  <div className="flex shrink-0 flex-wrap gap-2 pl-8 sm:pl-0">
                    <Button size="sm" variant="primary" onClick={() => onAccept(q)} aria-label={`Accept ${num}`}>
                      <Check aria-hidden="true" />
                      Accept
                    </Button>
                    <Button size="sm" onClick={() => onEdit(q)} aria-label={`Edit ${num}`}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onRemove(q)} aria-label={`Remove ${num}`}>
                      Remove
                    </Button>
                  </div>
                ) : (
                  <div className="flex shrink-0 gap-1 pl-8 sm:pl-0">
                    <Tooltip content="Edit">
                      <Button size="icon-sm" variant="ghost" onClick={() => onEdit(q)} aria-label={`Edit ${num}`}>
                        <Pencil aria-hidden="true" />
                      </Button>
                    </Tooltip>
                    <Tooltip content="Remove">
                      <Button size="icon-sm" variant="ghost" onClick={() => onRemove(q)} aria-label={`Remove ${num}`}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </Tooltip>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </Card>
      ))}
      {pending}
    </div>
  );
}
