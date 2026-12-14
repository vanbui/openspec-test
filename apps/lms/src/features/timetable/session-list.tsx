import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { changes, place, rollIsOpen, timeRange } from './timetable-model';
import type { SessionRow } from './timetable-schema';

/**
 * One session (UI19-04): time and class, then the place, then what changed, in words. A cancelled session keeps
 * its place in the list with its badge and note; the strike-through is decoration only.
 */
export function SessionItem({ row, now, rollFor }: { row: SessionRow; now: Date; rollFor?: ReadonlySet<string> | 'all' }) {
  const view = changes(row), where = place(row);
  const roll = rollFor !== undefined && (rollFor === 'all' || rollFor.has(row.class.documentId)) && rollIsOpen(row, now);
  return <li className="grid min-w-0 gap-1 rounded-lg border border-border bg-surface p-4 wrap-anywhere">
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className={cn('font-medium tabular-nums', view.cancelled && 'line-through')}><time dateTime={row.startsAt}>{timeRange(row)}</time></span>
      <Link className="lms-inline-link inline-flex min-h-6 items-center" href={`/classes/${row.class.documentId}`}>{row.class.name || 'Class'}</Link>
      {view.badges.map(badge => <Badge key={badge.label} tone={badge.tone}>{badge.label}</Badge>)}
    </p>
    <p className="lms-metadata">{where.text}</p>
    {view.lines.map(line => <p key={line} className="lms-metadata">{line}</p>)}
    {(where.link || roll) && <div className="flex flex-wrap items-center gap-3 pt-1">
      {where.link && <a className="lms-inline-link inline-flex min-h-11 items-center gap-1" href={where.link} target="_blank" rel="noopener noreferrer">
        Join online session<span className="sr-only"> (opens in a new tab)</span><ExternalLink className="lms-icon" aria-hidden="true" /></a>}
      {roll && <Link className="lms-button inline-flex min-h-11 w-fit items-center rounded-full bg-primary text-primary-foreground" href={`/timetable/sessions/${row.documentId}/roll`}
        aria-label={`Take the roll for ${row.class.name || 'this class'}, ${timeRange(row)}`}>Take the roll</Link>}
    </div>}
  </li>;
}

export function SessionList({ rows, now, label, rollFor }: { rows: readonly SessionRow[]; now: Date; label: string; rollFor?: ReadonlySet<string> | 'all' }) {
  return <ul aria-label={label} className="grid min-w-0 gap-3">{rows.map(row => <SessionItem key={row.documentId} row={row} now={now} rollFor={rollFor} />)}</ul>;
}
