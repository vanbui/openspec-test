'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, ChevronRight, ClipboardCheck, Loader } from 'lucide-react';
import { StatusBadge } from '@/components/ui/badge';
import { KindChip } from '@/components/kit/lms';
import { cn } from '@/lib/cn';
import { classById, rollLabel, type Badge, type RollState } from '@/lib/domain';
import { fmtDate, fmtShort, TODAY } from '@/lib/format';
import type { Class, DB, Module, Person, Video } from '@/lib/types';

/*
  Small pieces shared by the Learn screens: who may open a class, where a
  module sits in time, how a video's state reads, and one resource row.
*/

/* ---------- Access ---------- */

export const isStudentOf = (c: Class, me: Person) => me.roles.includes('student') && c.studentIds.includes(me.id);
export const isTutorOf = (c: Class, me: Person) => me.roles.includes('tutor') && c.tutorIds.includes(me.id);

/** The class, if this viewer is enrolled in it or teaches it; missing and not-yours look the same */
export function classForViewer(db: DB, me: Person, classId: string | undefined) {
  if (!classId) return null;
  const c = classById(db, classId);
  if (!c) return null;
  return isStudentOf(c, me) || isTutorOf(c, me) ? c : null;
}

/* ---------- Modules in time ---------- */

export type ModulePhase = 'done' | 'now' | 'next';

export function modulePhase(m: Module): ModulePhase {
  const now = TODAY.getTime();
  if (new Date(m.end).getTime() < now) return 'done';
  if (new Date(m.start).getTime() <= now) return 'now';
  return 'next';
}

export const modulesOf = (db: DB, classId: string) =>
  db.modules.filter((m) => m.classId === classId).sort((a, b) => a.order - b.order);

/** "16 Nov – 22 Nov", with the year only when it isn't this year */
export function moduleDates(m: Module) {
  const sameYear = new Date(m.start).getFullYear() === TODAY.getFullYear() && new Date(m.end).getFullYear() === TODAY.getFullYear();
  return sameYear ? `${fmtShort(m.start)} – ${fmtShort(m.end)}` : `${fmtDate(m.start)} – ${fmtDate(m.end)}`;
}

/* ---------- Videos ---------- */

export const videoKindLabel: Record<Video['kind'], string> = {
  RECORDING: 'Class recording',
  HOMEWORK_VIDEO: 'Homework video',
};

export const videoHref = (v: Video) => (v.kind === 'RECORDING' ? `/recordings/${v.id}` : `/homework-videos/${v.id}`);

/** Only READY videos play; everything else reads as one of two plain states */
export function videoBadge(v: Video): Badge | null {
  if (v.status === 'READY') return null;
  if (v.status === 'FAILED') return { label: 'Upload failed', tone: 'danger', icon: AlertTriangle };
  return { label: 'Processing', tone: 'info', icon: Loader };
}

/** 12:04 or 1:28:00 */
export function fmtHms(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** "12 minutes 4 seconds" for screen readers */
export function spokenTime(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} hour${h === 1 ? '' : 's'}`);
  if (m) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  if (r || !parts.length) parts.push(`${r} second${r === 1 ? '' : 's'}`);
  return parts.join(' ');
}

/* ---------- Roll ---------- */

export function RollBadge({ r }: { r: RollState }) {
  const tone = r.kind === 'due' ? 'warning' : r.kind === 'done' ? 'success' : 'neutral';
  return (
    <StatusBadge tone={tone} icon={r.kind === 'done' ? CheckCircle2 : ClipboardCheck}>
      {rollLabel(r)}
    </StatusBadge>
  );
}

/* ---------- One resource row ---------- */

export const resourceKindText = {
  homework: 'Writing homework',
  test: 'Online test',
  material: 'Material',
  recording: 'Class recording',
  'homework-video': 'Homework video',
} as const;

export type ResourceKind = keyof typeof resourceKindText;

const chipKind: Record<ResourceKind, 'homework' | 'test' | 'material' | 'video'> = {
  homework: 'homework',
  test: 'test',
  material: 'material',
  recording: 'video',
  'homework-video': 'video',
};

/**
  A module item: kind chip, title, a meta line, badges and an optional
  right-hand slot. With `href` and no `actions` the whole row is the link;
  with `actions` the title is the link (or plain text) and the actions sit
  beside it, so a row never nests one link inside another.
*/
export function ResourceRow({
  kind,
  title,
  href,
  meta,
  badges,
  aside,
  actions,
  stacked = false,
}: {
  kind: ResourceKind;
  title: string;
  href?: string;
  meta?: React.ReactNode;
  badges?: React.ReactNode;
  aside?: React.ReactNode;
  actions?: React.ReactNode;
  /** Keep badges, progress and actions under the title at every width */
  stacked?: boolean;
}) {
  const hasSide = !!(badges || aside);
  const body = (
    <>
      <KindChip kind={chipKind[kind]} />
      <span className="min-w-0 flex-1">
        <span className={cn('block text-sm font-medium text-ink', href && !actions && 'transition-colors duration-150 group-hover:text-accent')}>
          {href && actions ? (
            <Link href={href} className="record-link">
              {title}
            </Link>
          ) : (
            title
          )}
          <span className="sr-only">, {resourceKindText[kind]}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span aria-hidden="true" className="font-mono text-[0.6875rem] uppercase tracking-[0.06em]">
            {resourceKindText[kind]}
          </span>
          {meta ? (
            <>
              <span aria-hidden="true" className="text-faint">
                ·
              </span>
              {meta}
            </>
          ) : null}
        </span>
        {hasSide || (stacked && actions) ? (
          <span className={cn('mt-2 flex flex-wrap items-center gap-x-3 gap-y-2', !stacked && 'sm:hidden')}>
            {hasSide ? (
              <span className="flex flex-wrap items-center gap-1.5">
                {badges}
                {aside}
              </span>
            ) : null}
            {stacked && actions ? <span className="flex flex-wrap gap-2">{actions}</span> : null}
          </span>
        ) : null}
        {!stacked && actions ? <span className="mt-2.5 flex flex-wrap gap-2 sm:hidden">{actions}</span> : null}
      </span>
      {!stacked && hasSide ? (
        <span className="hidden shrink-0 items-center gap-2 sm:flex">
          {badges}
          {aside}
        </span>
      ) : null}
      {!stacked && actions ? <span className="hidden shrink-0 items-center gap-2 sm:flex">{actions}</span> : null}
    </>
  );

  if (href && !actions) {
    return (
      <li className="border-b border-line last:border-0">
        <Link href={href} className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-hover sm:px-5">
          {body}
          <ChevronRight
            className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
            aria-hidden="true"
          />
        </Link>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 sm:px-5">
      {body}
    </li>
  );
}

/** "820 KB" · "1.2 MB" */
export const sizeText = (kb: number) => (kb >= 1000 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);

/** "Year 8 English" as a link for people who can open it, plain text otherwise */
export function ClassName({ c, link }: { c: Class; link: boolean }) {
  return link ? (
    <Link href={`/classes/${c.id}`} className="link">
      {c.name}
    </Link>
  ) : (
    <span>{c.name}</span>
  );
}
