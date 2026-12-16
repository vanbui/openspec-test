'use client';

import * as React from 'react';
import Link from 'next/link';
import { Popover as RPopover, RadioGroup as RRadio } from 'radix-ui';
import { AlertCircle, ChevronDown, MessageSquarePlus, MessageSquareText, PencilLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { PopoverContent, Tooltip } from '@/components/ui/overlay';
import { attendanceIcon, attendanceLabel, reasonLabel } from '@/lib/domain';
import { cn } from '@/lib/cn';
import type { AbsenceReason, AttendanceStatus, Person } from '@/lib/types';
import styles from './roll-room.module.css';

/*
  One student on the roll. From 640px it is a tile in the room: initials, name,
  and the four states as compact buttons, the chosen one filled and named. On
  a phone it is a single row with the four states as 44px targets under the
  thumb, and the chosen state's word beside the name.

  The tile takes the colour of its state; a tile with a dashed outline has not
  been marked. A reason (Absent, Excused) and the note for tutors open in a
  small popover anchored to the tile.
*/

export type Entry = { status?: AttendanceStatus; reason?: AbsenceReason; note?: string };

export const STATUSES: AttendanceStatus[] = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'];
export const needsReason = (st?: AttendanceStatus) => st === 'ABSENT' || st === 'EXCUSED';

const REASONS = Object.keys(reasonLabel) as AbsenceReason[];
const SHORTCUT: Record<string, AttendanceStatus> = { p: 'PRESENT', l: 'LATE', a: 'ABSENT', e: 'EXCUSED' };

const tileTone: Record<AttendanceStatus, string> = {
  PRESENT: 'border-success-line bg-success-bg/60',
  LATE: 'border-warning-line bg-warning-bg/70',
  ABSENT: 'border-danger-line bg-danger-bg/70',
  EXCUSED: 'border-info-line bg-info-bg/70',
};

const chosenTone: Record<AttendanceStatus, string> = {
  PRESENT: 'aria-checked:border-success-fg aria-checked:bg-success-fg',
  LATE: 'aria-checked:border-warning-fg aria-checked:bg-warning-fg',
  ABSENT: 'aria-checked:border-danger-fg aria-checked:bg-danger-fg',
  EXCUSED: 'aria-checked:border-info-fg aria-checked:bg-info-fg',
};

const wordTone: Record<AttendanceStatus, string> = {
  PRESENT: 'text-success-fg',
  LATE: 'text-warning-fg',
  ABSENT: 'text-danger-fg',
  EXCUSED: 'text-info-fg',
};

export function RollTile({
  p,
  v,
  saved,
  changed,
  error,
  editable,
  detailOpen,
  onDetail,
  onChange,
  delay,
}: {
  p: Person;
  v: Entry;
  saved?: Entry;
  changed: boolean;
  error?: string;
  editable: boolean;
  detailOpen: boolean;
  onDetail: (open: boolean) => void;
  onChange: (patch: Entry) => void;
  /** Milliseconds this tile waits in the "Mark everyone present" sweep */
  delay?: number;
}) {
  const nameId = `name-${p.id}`;
  const st = v.status;
  const note = v.note ?? '';
  const hasNote = note.trim().length > 0;
  const groupRef = React.useRef<HTMLDivElement>(null);

  // The chosen state's icon pops when the state changes while the tile is on screen
  const [seen, setSeen] = React.useState(st);
  const [pops, setPops] = React.useState(0);
  if (seen !== st) {
    setSeen(st);
    setPops((n) => n + 1);
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!editable || e.ctrlKey || e.metaKey || e.altKey) return;
    const to = SHORTCUT[e.key.toLowerCase()];
    if (!to) return;
    e.preventDefault();
    onChange({ status: to });
    groupRef.current?.querySelector<HTMLElement>(`[data-status="${to}"]`)?.focus();
    // A letter is a deliberate choice, so go straight on to the reason
    if (needsReason(to)) onDetail(true);
  };

  /* ---------- Second line: what the state still needs, and the way into it ---------- */

  const showTrigger = !!st && (editable || needsReason(st) || hasNote);
  // On a phone a reason or a note takes the full width of the row, under the name and the states
  const wideLine = !!st && (needsReason(st) || hasNote);
  const word = st ? <span className={cn('shrink-0 font-medium sm:hidden', wordTone[st])}>{attendanceLabel[st]}</span> : null;
  let detail: React.ReactNode = null;
  if (st && needsReason(st)) {
    detail = v.reason ? (
      <span className="shrink-0">{reasonLabel[v.reason]}</span>
    ) : editable ? (
      <span className={cn('inline-flex shrink-0 items-center gap-1', error ? 'font-medium text-danger-fg' : 'text-ink-2')}>
        {error ? <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" /> : null}
        Choose a reason
      </span>
    ) : (
      <span className="shrink-0">No reason recorded</span>
    );
  }
  const noteMark = hasNote ? (
    <span className="inline-flex min-w-0 items-center gap-1 text-ink-2">
      <MessageSquareText className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
      <span className="sr-only">Note: </span>
      <span className="truncate">{note}</span>
    </span>
  ) : editable && st && !needsReason(st) ? (
    <span className="inline-flex shrink-0 items-center gap-1">
      <MessageSquarePlus className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="max-sm:sr-only">Add note</span>
    </span>
  ) : null;

  return (
    <RPopover.Root open={detailOpen} onOpenChange={onDetail}>
      <RPopover.Anchor asChild>
        <li
          data-status={st ?? 'NONE'}
          style={delay ? { transitionDelay: `${delay}ms` } : undefined}
          className={cn(
            'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl border px-3 py-2',
            'transition-[background-color,border-color] duration-150 ease-[var(--ease-out)]',
            'sm:flex sm:flex-col sm:items-stretch sm:gap-2.5 sm:rounded-2xl sm:p-3',
            st ? tileTone[st] : 'border-dashed border-line-strong',
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5 max-sm:contents">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full border border-line-strong bg-card font-mono text-[0.6875rem] font-medium text-ink-2 max-sm:hidden"
            >
              {p.initials}
            </span>
            <div className="min-w-0 flex-1 max-sm:contents">
              <p
                className={cn(
                  'flex min-w-0 items-center gap-1.5 max-sm:col-start-1 max-sm:row-start-1',
                  wideLine ? 'max-sm:self-center' : 'max-sm:self-end',
                )}
              >
                <Link
                  id={nameId}
                  href={`/students/${p.id}`}
                  className="truncate text-sm font-medium text-ink transition-colors duration-150 hover:text-accent"
                >
                  {p.name}
                </Link>
                {changed && st ? (
                  <Tooltip content={saved?.status ? 'Changed, not saved' : 'New, not saved'}>
                    <span className="inline-flex shrink-0 text-accent">
                      <PencilLine className="size-3" aria-hidden="true" />
                      <span className="sr-only">{saved?.status ? 'Changed, not saved' : 'New, not saved'}</span>
                    </span>
                  </Tooltip>
                ) : null}
              </p>
              <div
                className={cn(
                  'flex h-6 min-w-0 items-center text-xs text-muted max-sm:col-start-1 max-sm:row-start-2',
                  wideLine && 'max-sm:col-span-2 max-sm:mt-0.5',
                )}
              >
                {!st ? (
                  <span>Not marked</span>
                ) : showTrigger ? (
                  <RPopover.Trigger asChild>
                    <button
                      type="button"
                      className={cn(
                        'relative -mx-1 inline-flex h-6 min-w-0 max-w-full items-center gap-1.5 rounded-md px-1 text-left',
                        'transition-colors duration-150 hover:text-accent',
                        "pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-bottom-2.5 pointer-coarse:after:-top-1 pointer-coarse:after:content-['']",
                        // On a phone the row has room below the line, so the target reaches 44px
                        'max-sm:pointer-coarse:after:-bottom-4',
                      )}
                    >
                      {word}
                      {word && (detail || noteMark) ? (
                        <span aria-hidden="true" className="text-faint sm:hidden">
                          ·
                        </span>
                      ) : null}
                      {detail}
                      {detail && hasNote ? (
                        <span aria-hidden="true" className="text-faint">
                          ·
                        </span>
                      ) : null}
                      {detail && !hasNote ? null : noteMark}
                      {needsReason(st) && editable ? <ChevronDown className="size-3 shrink-0" aria-hidden="true" /> : null}
                      <span className="sr-only"> for {p.name}</span>
                    </button>
                  </RPopover.Trigger>
                ) : (
                  word
                )}
              </div>
            </div>
          </div>

          <RRadio.Root
            ref={groupRef}
            value={st ?? ''}
            onValueChange={(x) => onChange({ status: x as AttendanceStatus })}
            onKeyDown={onKeyDown}
            disabled={!editable}
            aria-labelledby={nameId}
            orientation="horizontal"
            className={cn(
              'flex gap-1 max-sm:col-start-2 max-sm:row-start-1 max-sm:self-center',
              !wideLine && 'max-sm:row-span-2',
            )}
          >
            {STATUSES.map((s) => {
              const Icon = attendanceIcon[s];
              const checked = st === s;
              return (
                <Tooltip key={s} content={`${attendanceLabel[s]} (${attendanceLabel[s][0]})`}>
                  <RRadio.Item
                    value={s}
                    data-status={s}
                    aria-label={attendanceLabel[s]}
                    onClick={(e) => {
                      // A pointer choice of Absent or Excused goes straight on to the reason
                      if (editable && e.detail > 0 && needsReason(s)) onDetail(true);
                    }}
                    className={cn(
                      'inline-flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-card text-[0.8125rem] font-medium text-ink-2',
                      'transition-[background-color,border-color,color,scale] duration-150 ease-[var(--ease-out)]',
                      'aria-[checked=false]:hover:border-field active:scale-[0.96] disabled:cursor-not-allowed disabled:active:scale-100',
                      'disabled:aria-[checked=false]:opacity-50',
                      'sm:h-9 sm:w-auto sm:min-w-0 sm:flex-1 sm:shrink sm:pointer-coarse:h-11',
                      'sm:aria-checked:flex-none sm:aria-checked:px-2.5',
                      'aria-checked:text-paper',
                      chosenTone[s],
                    )}
                  >
                    <span
                      key={checked ? pops : 0}
                      style={checked && delay ? { animationDelay: `${delay}ms` } : undefined}
                      className={cn('inline-flex', checked && pops ? styles.pop : undefined)}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" strokeWidth={checked ? 2.5 : 2} />
                    </span>
                    {checked ? <span className="max-sm:hidden">{attendanceLabel[s]}</span> : null}
                  </RRadio.Item>
                </Tooltip>
              );
            })}
          </RRadio.Root>
        </li>
      </RPopover.Anchor>

      {st ? (
        <PopoverContent
          align="start"
          ariaLabel={`${p.name}: ${attendanceLabel[st].toLowerCase()}`}
          className="w-[min(20rem,calc(100vw-1.5rem))] p-4"
        >
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
            {p.name} · {attendanceLabel[st]}
          </p>

          {needsReason(st) ? (
            <fieldset className="mt-3 min-w-0" aria-describedby={error ? `reason-${p.id}-error` : undefined}>
              <legend className="text-sm font-medium text-ink">Reason</legend>
              {editable ? (
                <div id={`reason-${p.id}`} className="mt-1.5 flex flex-wrap gap-1.5">
                  {REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={v.reason === r}
                      onClick={() => onChange({ reason: r })}
                      className={cn(
                        'inline-flex h-8 items-center rounded-full border px-3 text-[0.8125rem] font-medium pointer-coarse:h-11',
                        'transition-[background-color,border-color,color,scale] duration-150 ease-[var(--ease-out)] active:scale-95',
                        v.reason === r
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line-strong bg-card text-ink-2 hover:border-field',
                      )}
                    >
                      {reasonLabel[r]}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-sm text-ink">{v.reason ? reasonLabel[v.reason] : 'Not recorded'}</p>
              )}
              {error ? (
                <p id={`reason-${p.id}-error`} className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-danger-fg">
                  <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                  {error}
                </p>
              ) : null}
            </fieldset>
          ) : null}

          <div className="mt-3 flex min-w-0 flex-col gap-1.5">
            {editable ? (
              <label htmlFor={`note-${p.id}`} className="text-sm font-medium text-ink">
                Note for tutors
                <span className="ml-1.5 font-normal text-muted">Optional</span>
              </label>
            ) : (
              <p className="text-sm font-medium text-ink">Note for tutors</p>
            )}
            {editable ? (
              <>
                <Input
                  id={`note-${p.id}`}
                  value={note}
                  maxLength={200}
                  aria-describedby={`note-${p.id}-hint`}
                  onChange={(e) => onChange({ note: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onDetail(false);
                  }}
                  className="pointer-coarse:h-11"
                />
                <p id={`note-${p.id}-hint`} className="text-xs text-muted">
                  {note.length >= 160
                    ? `${200 - note.length} characters left. Only tutors see this.`
                    : 'Only tutors see this, never students or parents.'}
                </p>
              </>
            ) : (
              <p className="text-sm text-ink">{note || 'No note'}</p>
            )}
          </div>

          {editable ? (
            <div className="mt-3 flex justify-end">
              <Button size="sm" variant="primary" onClick={() => onDetail(false)}>
                Done
              </Button>
            </div>
          ) : null}
        </PopoverContent>
      ) : null}
    </RPopover.Root>
  );
}
