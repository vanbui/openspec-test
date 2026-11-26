'use client';

import { GitCompareArrowsIcon, Printer } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { SegmentedControl } from '@/components/csrm/segmented-control';
import { landOn, useHashLanding } from '@/components/csrm/use-hash-landing';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { historyHref, isLongQuote, type HistoryShow } from './history-domain';
import type { AssessmentHistoryQuery, HistoryEvent } from './history-schema';

/*
 * Phase 17.2 (17.2-14; D-15, D-24; F-W6; 17.2-UI-SPEC §9): the history's client islands. The timeline renders on the
 * server around them; each island holds only what needs the browser: the `Show` filter and the density, landing on a
 * round, revealing a text, printing, a void's comparison and a changed risk's history sheet. Zod-free
 * (zod-client-boundary.test.ts walks this module as a client entry; the walk stops at the two import() calls, whose
 * bodies 17.2-13 and Phase 16 already keep zod-free).
 */

/* 17.2-13's one decision comparison body, and Phase 16's history sheet, loaded only once a reader asks (F-B11). */
const DecisionComparison = dynamic(() => import('@/features/acceptance/decision-comparison').then((module) => module.DecisionComparison), {
  loading: () => null,
});
const RiskHistoryDialog = dynamic(() => import('@/features/risk-curation/risk-history-trigger').then((module) => module.RiskHistoryDialog), {
  loading: () => null,
});

/* ---- Density (§9; Phase 16's density, kept in this browser as the risk history's is) ---- */

type Density = 'comfortable' | 'compact';
const DENSITY_KEY = 'csrm:assessment-history-density';
const DENSITY_OPTIONS = [{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }] as const;
const densityListeners = new Set<() => void>();

function readDensity(): Density {
  try {
    return window.localStorage.getItem(DENSITY_KEY) === 'compact' ? 'compact' : 'comfortable';
  } catch {
    return 'comfortable';
  }
}

function subscribeToDensity(onChange: () => void): () => void {
  densityListeners.add(onChange);
  return () => { densityListeners.delete(onChange); };
}

function chooseDensity(next: Density): void {
  try {
    window.localStorage.setItem(DENSITY_KEY, next);
  } catch {
    /* A browser that keeps nothing still shows the choice until it reloads. */
  }
  for (const listener of densityListeners) listener();
}

const DensityContext = createContext<Density>('comfortable');

/** The density the history renders in; the server renders comfortable, so the first paint never differs. */
function useDensity(): Density {
  return useSyncExternalStore(subscribeToDensity, readDensity, () => 'comfortable');
}

/** Provides the chosen density to the timeline's texts, which the server renders inside it. */
export function HistoryDensityScope({ children }: { children: ReactNode }) {
  return <DensityContext value={useDensity()}>{children}</DensityContext>;
}

/** The `Density` control, from 768px only (Phase 16 §8.2); the stored choice applies at every width. */
export function HistoryDensityControl() {
  return (
    <div className="hidden md:block" data-density-control="">
      <SegmentedControl label="Density" onValueChange={chooseDensity} options={DENSITY_OPTIONS} stackBelowMd value={useDensity()} />
    </div>
  );
}

/* ---- Show (§9): a client radio group that writes the address, as report-period-control.tsx does ---- */

const SHOW_OPTIONS = [
  { value: 'everything', label: 'Everything' },
  { value: 'contest-points', label: 'Contest points' },
  { value: 'decisions-and-rounds', label: 'Decisions and rounds' },
] as const satisfies readonly { value: HistoryShow; label: string }[];

/**
 * `Show`: Everything, Contest points, Decisions and rounds. A choice replaces the address, keeping `rounds`. The page keys
 * it on the address's `show`, so the choice shown is always the address's (WH-03); the local state only shows a choice at
 * once, before the address moves.
 */
export function HistoryShowControl({ path, query }: { path: string; query: AssessmentHistoryQuery }) {
  const router = useRouter();
  const [shown, setShown] = useState<HistoryShow>(query.show ?? 'everything');
  return (
    <SegmentedControl
      className="md:shrink-0"
      label="Show"
      onValueChange={(value: HistoryShow) => {
        setShown(value);
        router.replace(historyHref(path, { ...query, show: value }), { scroll: false });
      }}
      options={SHOW_OPTIONS}
      stackBelowMd
      value={shown}
    />
  );
}

/* ---- Landing (§9 Paging): a fragment only scrolls, so the round's h2 takes focus once it is on the page ---- */

const ROUND_ID = /^round-(\d+)$/;

/** The group the fragment names, or, where a filter left that one empty, the first older group shown (WH-04). */
function roundGroupFrom(id: string): HTMLElement | null {
  const named = ROUND_ID.exec(id);
  if (!named) return null;
  const exact = document.getElementById(id);
  if (exact) return exact;
  const from = Number(named[1]);
  let found: { k: number; element: HTMLElement } | null = null;
  for (const element of document.querySelectorAll<HTMLElement>('[id^="round-"]')) {
    const k = Number(ROUND_ID.exec(element.id)?.[1] ?? Number.NaN);
    if (k >= from && (found === null || k < found.k)) found = { k, element };
  }
  return found?.element ?? null;
}

export function HistoryHashLanding() {
  useHashLanding((id) => {
    const target = roundGroupFrom(id);
    if (target) landOn(target);
  });
  return null;
}

/* ---- Quoted text (X-52) ---- */

/**
 * A quoted text, clamped to four lines with `Show full text`; in compact density collapsed behind `Show text`. Print
 * shows it whole and hides the control (§4 Print).
 */
export function ShowFullText({ text }: { text: string }) {
  const density = useContext(DensityContext);
  /* Revealed in one density only: choosing the other density collapses or clamps every text again. */
  const [expandedIn, setExpandedIn] = useState<Density | null>(null);
  const expanded = expandedIn === density;
  const collapsed = density === 'compact' && !expanded;
  const clamped = !expanded && !collapsed && isLongQuote(text);
  return (
    <div className="grid justify-items-start gap-1">
      <blockquote className={cn('whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]', clamped && 'line-clamp-4 print:line-clamp-none', collapsed && 'hidden print:block')}>{`“${text}”`}</blockquote>
      {clamped || collapsed ? (
        <Button className="h-auto px-0" data-print="hidden" onClick={() => setExpandedIn(density)} size="sm" type="button" variant="link">{collapsed ? 'Show text' : 'Show full text'}</Button>
      ) : null}
    </div>
  );
}

/* ---- Print (§9): the whole history prints, so Print loads every round first ---- */

/** The header's `Print` (outline small, `Printer`): with earlier rounds left out, it loads `rounds=all`, then prints. */
export function HistoryPrintButton({ allHref, allShown }: { allHref: string; allShown: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!pending || !allShown) return;
    setPending(false);
    window.print();
  }, [allShown, pending]);
  return (
    <Button
      onClick={() => {
        if (allShown) {
          window.print();
          return;
        }
        setPending(true);
        router.replace(allHref, { scroll: false });
      }}
      size="sm"
      type="button"
      variant="outline"
    >
      <Printer aria-hidden="true" />
      Print
    </Button>
  );
}

/* ---- A void's comparison (§8, §9) ---- */

/**
 * A void's `Show what changed` (ghost small, GitCompareArrows): the event's served comparison under `As decided` and
 * `Now`, revealed inline. The comparison is the server's; nothing here compares a value.
 */
export function HistoryShowWhatChanged({ caption, comparison }: { caption: string; comparison: NonNullable<HistoryEvent['comparison']> }) {
  const [shown, setShown] = useState(false);
  const regionId = useId();
  return (
    <div className="grid min-w-0 gap-2">
      <Button aria-controls={regionId} aria-expanded={shown} className="justify-self-start max-md:min-h-11" data-print="hidden" onClick={() => setShown((value) => !value)} size="sm" type="button" variant="ghost">
        <GitCompareArrowsIcon aria-hidden="true" />Show what changed
      </Button>
      <div className="min-w-0" hidden={!shown} id={regionId}>
        {shown ? <DecisionComparison caption={caption} comparison={comparison} /> : null}
      </div>
    </div>
  );
}

/* ---- A changed risk's history (analysts; X-29) ---- */

/** One changed risk of a rework row: its number, opening its Phase 16 history sheet. */
export function HistoryRiskLink({ riskId, riskNumber }: { riskId: string; riskNumber: string }) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        aria-haspopup="dialog"
        className="record-link text-sm"
        onClick={() => {
          setOpened(true);
          setOpen(true);
        }}
        ref={trigger}
        type="button"
      >
        {riskNumber}
      </button>
      {opened ? <RiskHistoryDialog onOpenChange={setOpen} open={open} ownerKey={null} returnFocusTo={trigger} riskId={riskId} riskNumber={riskNumber} /> : null}
    </>
  );
}
