'use client';

import * as React from 'react';
import { CheckCircle2, CircleSlash, MinusCircle } from 'lucide-react';
import { BadgeOf, KindChip, kindLabel, ScoreText } from '@/components/kit/lms';
import { StatusBadge, type Tone } from '@/components/ui/badge';
import { consentStatus, overdueBadge, type WorkItem } from '@/lib/domain';
import { dueLabel, fmtDate } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { ConsentKind, DB } from '@/lib/types';

/*
  Read-only pieces for the parent's view of a child. Work rows carry the
  same labels the child sees, but no links: the work pages are the child's.
*/

export function ChildWorkLine({ w, meta, className }: { w: WorkItem; meta?: React.ReactNode; className?: string }) {
  // One score format: writing "9 / 12", tests "70%"
  const score = w.score ? (w.kind === 'test' ? { pct: w.score.pct } : { points: w.score.points, max: w.score.max }) : null;
  const badges = (
    <>
      {w.overdue ? <BadgeOf b={overdueBadge} /> : null}
      <BadgeOf b={w.badge} />
    </>
  );
  return (
    <li className={cn('flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 sm:px-5', className)}>
      <KindChip kind={w.kind} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">
          {w.title}
          <span className="sr-only">, {kindLabel[w.kind]}</span>
        </p>
        <p className="mt-0.5 text-xs text-muted">
          {w.className} · <span className={cn(w.overdue && 'font-medium text-warning-fg')}>{meta ?? dueLabel(w.due)}</span>
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:hidden">
          {badges}
          {score ? <ScoreText {...score} size="sm" className="ml-1" /> : null}
        </div>
      </div>
      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        {badges}
        {score ? <ScoreText {...score} className="min-w-14 text-right" /> : null}
      </div>
    </li>
  );
}

const consentTone: Record<ReturnType<typeof consentStatus>, { tone: Tone; icon: typeof CheckCircle2 }> = {
  GIVEN: { tone: 'success', icon: CheckCircle2 },
  WITHDRAWN: { tone: 'warning', icon: CircleSlash },
  NOT_RECORDED: { tone: 'neutral', icon: MinusCircle },
};

/** "Given 28 Jan 2025" · "Withdrawn 10 Jun 2026" · "Not recorded" */
export function consentText(db: DB, studentId: string, kind: ConsentKind) {
  const st = consentStatus(db, studentId, kind);
  const last = db.consents.find((c) => c.studentId === studentId && c.kind === kind)?.history.at(-1);
  if (st === 'NOT_RECORDED' || !last) return 'Not recorded';
  return `${st === 'GIVEN' ? 'Given' : 'Withdrawn'} ${fmtDate(last.at)}`;
}

export function ConsentBadge({ db, studentId, kind, className }: { db: DB; studentId: string; kind: ConsentKind; className?: string }) {
  const st = consentStatus(db, studentId, kind);
  const s = consentTone[st];
  return (
    <StatusBadge tone={s.tone} icon={s.icon} className={className}>
      {consentText(db, studentId, kind)}
    </StatusBadge>
  );
}
