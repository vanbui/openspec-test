'use client';

import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { ContestStatusBadge } from '@/components/csrm/contest-status-badge';
import { DetailSection } from '@/components/csrm/detail-section';
import { useViewerTimeZone } from '@/components/csrm/local-time';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { landOn, useHashLanding } from '@/components/csrm/use-hash-landing';
import { EmptyState, ErrorState } from '@/components/states/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { formatCount } from '@/lib/copy/english';

import { loadContestPointsAction } from './contest-actions';
import {
  latestAnswerLine, listFilter, ordered, panelFilterFromSearchParams, panelFilterHref, pointCountLine, pointHash, presetOf, raisedByLine, riskTargetChip, withPanelFilter,
  type ContestPreset, type PanelActor, type PanelFilter, type PanelPoints,
} from './contest-domain';
import type { ContestPointList, ContestPointSummary } from './contest-schema';
import type { RaiseContestContext } from './raise-contest-point';

/*
 * Phase 17.2 (17.2-11; D-16, D-23, D-24; X-49; 17.2-UI-SPEC §4, §13): the `Contest points` section on both assessment
 * pages, from the first acceptance round on. Every line comes from contest-domain.ts, so a person with no name to show
 * reads pilot amendment 3's nameless form. Reasons are plain text, never HTML or Markdown (17.2-05 decision 4).
 * - Filters live in the address (`?points=open&round=2&mine=1&target=…`, before the fragment; pilot amendment 2). The
 *   participant page reads its points on the server with them; the analyst's panel reads them on demand. A risk's
 *   roll-up writes `targetRisk` in place of `target` (17.2-13; ruling 32; pilot amendment 6), read as the served riskId.
 * - The panel owns two destinations and lands on them itself (useHashLanding): `#contest-points` focuses its h2, and
 *   `#point-{k}` opens that point's sheet, which loads on demand.
 * Strapi decides who reads which point; nothing here is authorisation.
 */

const ContestPointSheet = dynamic(() => import('./contest-point-sheet').then((module) => module.ContestPointSheet), {
  loading: () => null,
});
/* 17.2-12 (§3.1, §3.2): the panel's `Raise a contest point` opens the raise form on demand, with no target pre-set. */
const RaiseContestPoint = dynamic(() => import('./raise-contest-point').then((module) => module.RaiseContestPoint), {
  loading: () => null,
});

/** A point this page raised that the list does not show yet: pending while in flight, then numbered (§3.2's Apply). */
export type LocalContestPoint = { id: string; number: number | null; targetLabel: string; reason: string };

export type ContestPointsPanelProps = {
  actor: PanelActor;
  assessmentId: string;
  /** The first page of points, read on the server (the participant page); without it the panel reads on demand. */
  initial?: ContestPointList | null;
  /** The rounds the Round filter offers, oldest first. */
  roundNumbers: readonly number[];
  /** The served raise act: true or false for a participant or an analyst who takes part (D-19); null for one who takes none. */
  canRaise: boolean | null;
  /** 17.2-12: the raise form's context, from the page; without it the panel offers no raise. */
  raise?: RaiseContestContext | null;
  /** 17.2-12: points this page raised that the list does not show yet, at the pending opacity. */
  localPoints?: readonly LocalContestPoint[];
  /** 17.2-12 (§5.4): the open acceptance round, which a point's answer names; null when none is open. */
  openRoundNumber?: number | null;
  /** The signed-in person's opaque draft key, for the sheet's unsent reply. */
  draftOwnerKey?: string | null;
  /** The assessment is released: every thread is closed. */
  released?: boolean;
  /** The analyst who raised the request (13 §8.3's hint). */
  requestingAnalyst?: boolean;
  /** 17.2-13 (ruling 32): the page's risks by documentId, which name a `targetRisk` chip; a risk not here is no filter. */
  riskNumbers?: Readonly<Record<string, string>>;
  /** WC-04: every target key the page names, by its label (contestTargetLabels); a target not here is no filter. */
  targetLabels?: Readonly<Record<string, string>>;
};

type Density = 'comfortable' | 'compact';
type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; list: ContestPointList };

const SKELETON_AFTER_MS = 300;
function targetText(point: Pick<ContestPointSummary, 'target'>): string {
  return point.target.label ?? 'Not recorded';
}

function repliesLine(count: number): string {
  return `${formatCount(count)} ${count === 1 ? 'reply' : 'replies'}`;
}

const NO_RISKS: Readonly<Record<string, string>> = {};
const NO_TARGETS: Readonly<Record<string, string>> = {};

export function ContestPointsPanel({ actor, assessmentId, canRaise, draftOwnerKey = null, initial, localPoints = [], openRoundNumber = null, raise = null, released = false, requestingAnalyst = false, riskNumbers = NO_RISKS, roundNumbers, targetLabels = NO_TARGETS }: ContestPointsPanelProps) {
  const zone = useViewerTimeZone();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filter = panelFilterFromSearchParams(searchParams ?? new URLSearchParams(), actor, Object.keys(riskNumbers), Object.keys(targetLabels));
  const defaultPoints: PanelPoints = actor === 'analyst' ? 'open' : 'all';
  const filtered = filter.points !== defaultPoints || filter.round !== null || filter.mine || filter.target !== null || filter.targetRisk !== null;
  const [openPoint, setOpenPoint] = useState<number | null>(null);
  const [density, setDensity] = useState<Density>('comfortable');
  const [raising, setRaising] = useState<{ preset: ContestPreset; followsUp: { pointNumber: number; answer: string | null } | null; opener?: HTMLElement | null } | null>(null);
  /*
   * WC-01, WC-05 (pilot amendment 8, R6): where focus goes once the point sheet has closed. It moves after the sheet has
   * unmounted, so the sheet's focus trap no longer bounces it: to the point's row link, or to the panel's h2 when the
   * active filter no longer lists the point; then an act's Undo toast is raised, with no trap or pointer lock left.
   */
  const [returning, setReturning] = useState<{ pointNumber: number; listed: boolean; then: (() => void) | null; anchorId?: string } | null>(null);

  /* The analyst reads on demand (§13): a skeleton of three rows after 300ms, the error state with Try again. */
  const onDemand = initial === undefined;
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  const query = JSON.stringify(listFilter(filter));
  useEffect(() => {
    if (!onDemand) return undefined;
    let current = true;
    setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), SKELETON_AFTER_MS);
    loadContestPointsAction({ assessmentId, filter: JSON.parse(query) as ReturnType<typeof listFilter> }).then(
      (result) => { if (current) setLoad(result.ok ? { state: 'ready', list: result.data } : { state: 'error' }); },
      () => { if (current) setLoad({ state: 'error' }); },
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [assessmentId, attempt, onDemand, query]);
  const list = onDemand ? (load.state === 'ready' ? load.list : null) : initial;
  const failed = onDemand ? load.state === 'error' : initial === null;

  useHashLanding((id) => {
    if (id === 'contest-points') {
      const heading = document.getElementById(id);
      if (heading) landOn(heading);
      return;
    }
    const match = /^point-([1-9][0-9]{0,5})$/.exec(id);
    if (match) setOpenPoint(Number(match[1]));
  });

  /*
   * 17.2-12 (§2): a marker names its target; once the list filtered to it has loaded, its one point opens in the sheet,
   * and for several the focus stays on the panel's h2, where the marker landed.
   */
  const [markerTarget, setMarkerTarget] = useState<string | null>(null);
  /* 17.2-13 (ruling 32): a risk's roll-up names the risk; its points are every point on the risk, as the served riskId reads them. */
  const [markerRisk, setMarkerRisk] = useState<string | null>(null);
  useEffect(() => {
    const heard = (event: Event) => {
      const detail = (event as CustomEvent<{ targetKey: string | null; targetRisk?: string | null }>).detail;
      setMarkerTarget(detail?.targetKey ?? null);
      setMarkerRisk(detail?.targetKey ? null : detail?.targetRisk ?? null);
    };
    window.addEventListener('csrm:contest-marker', heard);
    return () => window.removeEventListener('csrm:contest-marker', heard);
  }, []);
  const markerPoints = markerTarget && list && filter.target === markerTarget && list.points.length > 0 && list.points.every((point) => point.target.key === markerTarget)
    ? list.points
    : markerRisk && list && filter.targetRisk === markerRisk && list.points.length > 0 && list.points.every((point) => point.target.riskId === markerRisk) ? list.points : null;
  useEffect(() => {
    if (!markerPoints) return;
    setMarkerTarget(null);
    setMarkerRisk(null);
    if (markerPoints.length === 1) open(markerPoints[0]!.number);
    else {
      const heading = document.getElementById('contest-points');
      if (heading) landOn(heading);
    }
  }, [markerPoints]);

  function open(pointNumber: number) {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${pointHash(pointNumber)}`);
    setOpenPoint(pointNumber);
  }

  /** The row link of a point, or the panel's h2 when the point is not listed (or not listed after an act). */
  function rowOrHeading(pointNumber: number, listed = true): HTMLElement | null {
    return (listed ? document.getElementById(`contest-point-link-${pointNumber}`) : null) ?? document.getElementById('contest-points');
  }

  /* WC-06: after an act in the sheet, the on-demand list reads again and a server-read page refreshes its props. */
  function acted() {
    if (onDemand) setAttempt((value) => value + 1);
    else router.refresh();
  }

  function close({ anchorId, listed = true, returnFocus = true, then = null }: { anchorId?: string; listed?: boolean; returnFocus?: boolean; then?: (() => void) | null } = {}) {
    const closed = openPoint;
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
    setOpenPoint(null);
    if (closed !== null && returnFocus) setReturning({ pointNumber: closed, listed, then, ...(anchorId ? { anchorId } : {}) });
  }
  useEffect(() => {
    if (!returning || openPoint !== null) return;
    /* WC-13: a followed target link lands on the target's place instead. */
    const target = returning.anchorId ? document.getElementById(returning.anchorId) : null;
    if (target) landOn(target);
    else rowOrHeading(returning.pointNumber, returning.listed)?.focus();
    setReturning(null);
    returning.then?.();
  }, [openPoint, returning]);

  /* §4: the filter kept in the address, before the fragment (pilot amendment 2), with no scroll. */
  function applyFilter(next: Partial<PanelFilter>) {
    router.replace(panelFilterHref(pathname, withPanelFilter(filter, next)), { scroll: false });
  }
  function clearFilters() {
    router.replace(panelFilterHref(pathname, { points: defaultPoints }), { scroll: false });
  }

  const counts = list?.counts ?? { open: 0, answered: 0, closed: 0 };
  const points = list ? ordered(list.points) : [];
  const listed = new Set(points.map((point) => point.number));
  const pendingPoints = localPoints.filter((point) => point.number === null || !listed.has(point.number));
  const statusOptions: { value: PanelPoints; label: string }[] = [
    { value: 'open', label: `Open (${formatCount(counts.open)})` },
    { value: 'answered', label: `Answered (${formatCount(counts.answered)})` },
    { value: 'closed', label: `Closed (${formatCount(counts.closed)})` },
    { value: 'all', label: 'All' },
  ];

  return (
    <DetailSection headingFocusable headingId="contest-points" title="Contest points">
      <div className="grid gap-4" data-contest-points-panel={actor}>
        {list ? <p className="text-xs text-foreground-secondary tabular-nums">{pointCountLine(list.counts)}</p> : null}
        {canRaise === false ? <p className="text-sm text-foreground-secondary">You can raise contest points while an acceptance round is open.</p> : null}
        {canRaise === true && raise ? (
          <Button className="w-fit max-md:min-h-11" data-print="hidden" onClick={() => setRaising({ preset: { where: 'assessment', what: null }, followsUp: null })} type="button" variant="outline">Raise a contest point</Button>
        ) : null}
        <div className="grid gap-3 md:flex md:flex-wrap md:items-end" data-print="hidden">
          <SegmentedControl className="tabular-nums" label="Status" onValueChange={(points) => applyFilter({ points })} options={statusOptions} stackBelowMd value={filter.points} />
          {roundNumbers.length > 1 ? (
            <label className="grid gap-1.5 text-sm font-medium text-foreground">
              Round
              <select
                className="h-11 rounded-md border border-border bg-surface px-3 text-sm tabular-nums md:h-9"
                onChange={(event) => applyFilter({ round: event.target.value ? Number(event.target.value) : null })}
                value={filter.round ?? ''}
              >
                <option value="">All rounds</option>
                {roundNumbers.map((round) => <option key={round} value={round}>{`Round ${formatCount(round)}`}</option>)}
              </select>
            </label>
          ) : null}
          {actor === 'participant' ? (
            <label className="flex min-h-11 items-center gap-2 text-sm text-foreground md:min-h-9">
              <Switch checked={filter.mine} onCheckedChange={(mine) => applyFilter({ mine })} />
              Raised by you
            </label>
          ) : null}
          <SegmentedControl label="Density" onValueChange={setDensity} options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]} stackBelowMd value={density} />
        </div>
        {filter.target && targetLabels[filter.target] ? (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full border border-border px-3 py-1 [overflow-wrap:anywhere]">{/* WC-11: the target is isolated inside the chip's words. */}Target: <bdi>{targetLabels[filter.target]}</bdi></span>
            <Button className="max-md:min-h-11" onClick={() => applyFilter({ target: null })} size="sm" type="button" variant="ghost">Clear</Button>
          </p>
        ) : null}
        {filter.targetRisk && riskNumbers[filter.targetRisk] ? (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full border border-border px-3 py-1 [overflow-wrap:anywhere]">{riskTargetChip(riskNumbers[filter.targetRisk]!)}</span>
            <Button className="max-md:min-h-11" onClick={() => applyFilter({ targetRisk: null })} size="sm" type="button" variant="ghost">Clear</Button>
          </p>
        ) : null}
        {onDemand && load.state === 'loading' && slow ? (
          <div aria-label="Loading contest points" className="grid gap-3" role="status">
            {[0, 1, 2].map((row) => <div className="grid gap-2" data-testid="contest-point-skeleton-row" key={row}><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></div>)}
          </div>
        ) : null}
        {failed ? (
          <ErrorState density="compact" headingLevel="h3" noun="the contest points" retry={() => { setLoad({ state: 'loading' }); setAttempt((value) => value + 1); if (!onDemand) router.refresh(); }} />
        ) : null}
        {pendingPoints.length > 0 ? (
          <ul aria-label="Contest points being raised" className="grid gap-3 md:gap-0">
            {pendingPoints.map((point) => (
              <li className="grid gap-1 rounded-lg border border-border p-3 opacity-60 md:rounded-none md:border-0 md:border-b md:px-0 md:py-3" data-pending="true" key={point.id}>
                <p className="text-sm font-medium text-foreground tabular-nums [overflow-wrap:anywhere]">{point.number === null ? <bdi>{point.targetLabel}</bdi> : <>{`Point ${point.number} · `}<bdi>{point.targetLabel}</bdi></>}</p>
                <p className="line-clamp-2 whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]"><bdi>{point.reason}</bdi></p>
              </li>
            ))}
          </ul>
        ) : null}
        {list && points.length === 0 && pendingPoints.length === 0 ? (
          filtered
            ? <EmptyState density="compact" filtered headingLevel="h3" noun="contest points" onClearFilters={clearFilters} title="No contest points match these filters" />
            : actor === 'participant'
              ? <EmptyState density="compact" description="If you disagree with anything here, raise a contest point and say why. The Security Analyst answers every one." headingLevel="h3" noun="contest points" title="No contest points yet" />
              : <EmptyState density="compact" description="No one has contested this assessment." headingLevel="h3" kind="cleared" noun="contest points" title="No contest points" />
        ) : null}
        {points.length > 0 ? (
          <ul aria-label="Contest points" className="grid gap-3 md:gap-0">
            {points.map((point) => (
              <li key={point.number}>
                <article aria-labelledby={`contest-point-link-${point.number}`} className="grid gap-1 rounded-lg border border-border p-3 md:rounded-none md:border-0 md:border-b md:px-0 md:py-3" data-density={density}>
                  <p className="flex min-w-0 flex-wrap items-center gap-2">
                    <a
                      className="record-link text-sm font-medium tabular-nums [overflow-wrap:anywhere]"
                      href={pointHash(point.number)}
                      id={`contest-point-link-${point.number}`}
                      onClick={(event) => {
                        event.preventDefault();
                        open(point.number);
                      }}
                    >
                      {`Point ${point.number} · `}<bdi>{targetText(point)}</bdi>
                    </a>
                    <ContestStatusBadge family="contestPoint" value={point.status} />
                    {point.leftAssessment ? <Badge variant="outline">No longer part of this assessment</Badge> : null}
                  </p>
                  {density === 'comfortable' ? <p className="line-clamp-2 whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]" data-contest-reason=""><bdi>{point.reason}</bdi></p> : null}
                  <p className="text-xs text-foreground-secondary tabular-nums" suppressHydrationWarning>{raisedByLine(point, { zone })}</p>
                  {latestAnswerLine(point, { zone }) ? <p className="text-xs text-foreground-secondary" suppressHydrationWarning>{latestAnswerLine(point, { zone })}</p> : null}
                  {density === 'comfortable' ? <p className="text-xs text-foreground-secondary tabular-nums">{repliesLine(point.replyCount)}</p> : null}
                </article>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {raising && raise ? <RaiseContestPoint {...raise} followsUp={raising.followsUp} onClose={() => setRaising(null)} opener={raising.opener ?? null} preset={raising.preset} /> : null}
      {openPoint !== null ? (
        <ContestPointSheet
          actor={actor}
          assessmentId={assessmentId}
          draftOwnerKey={draftOwnerKey}
          key={openPoint}
          /* An act closes a point, so it stays listed only under `Closed` or `All`. */
          onActed={acted}
          onActClosed={(raiseToast) => close({ listed: filter.points === 'closed' || filter.points === 'all', then: raiseToast })}
          onClose={() => close()}
          onTarget={(anchorId) => close({ anchorId })}
          onFollowUp={canRaise === true && raise ? (point, answer) => {
            /* WC-05: the follow-up's form returns focus to the point's row (or the h2), never to the closing sheet's button. */
            const opener = rowOrHeading(point.number);
            close({ returnFocus: false });
            setRaising({ preset: presetOf(point.target), followsUp: { pointNumber: point.number, answer }, opener });
          } : null}
          openRoundNumber={openRoundNumber}
          pointNumber={openPoint}
          released={released}
          requestingAnalyst={requestingAnalyst}
        />
      ) : null}
    </DetailSection>
  );
}
