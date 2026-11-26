import {
  ChevronRightIcon,
  CircleCheckBigIcon,
  CornerDownLeftIcon,
  GitCompareArrowsIcon,
  HistoryIcon,
  LockIcon,
  MessageSquareCheckIcon,
  MessageSquareOffIcon,
  MessageSquareQuoteIcon,
  MessageSquareWarningIcon,
  MessagesSquareIcon,
  RotateCcwIcon,
  Undo2Icon,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { ContestStatusBadge } from '@/components/csrm/contest-status-badge';
import { LocalInstant } from '@/components/csrm/local-time';
import { PageHeader } from '@/components/csrm/page-header';
import { RecordLink } from '@/components/csrm/record-link';
import { EmptyState, ErrorState } from '@/components/states/states';
import { buttonVariants } from '@/components/ui/button';
import { participantRiskCardHref, riskSheetHref } from '@/features/risk-curation/risk-curation-domain';

import {
  HistoryDensityControl,
  HistoryDensityScope,
  HistoryHashLanding,
  HistoryPrintButton,
  HistoryRiskLink,
  HistoryShowControl,
  HistoryShowWhatChanged,
  ShowFullText,
} from './history-controls';
import {
  earlierRoundsHash,
  earlierRoundsLabel,
  historyEmptyState,
  historyEventCaption,
  historyEventQuote,
  historyEventSentence,
  historyGroupHeading,
  historyHref,
  shownWindows,
  type HistoryIconName,
  type HistoryRound,
  type HistoryViewer,
  historyEventIcon,
} from './history-domain';
import type { AssessmentHistory, AssessmentHistoryQuery, HistoryEvent } from './history-schema';

/*
 * Phase 17.2 (17.2-14; D-15, D-23, D-25; X-52; 17.2-UI-SPEC §9): the assessment history, server-rendered. One section per
 * window, newest first, each with its h2, its outcome badge and dates, and its events oldest first, so each round reads
 * as a story. Every word comes from history-domain.ts; quoted texts render as plain text in typographic quotes (T-17.2-43).
 * The client islands (history-controls.tsx) hold only what needs the browser.
 */

const ICONS: Readonly<Record<HistoryIconName, LucideIcon>> = {
  MessageSquareWarning: MessageSquareWarningIcon,
  MessageSquareQuote: MessageSquareQuoteIcon,
  MessageSquareCheck: MessageSquareCheckIcon,
  MessageSquareOff: MessageSquareOffIcon,
  MessagesSquare: MessagesSquareIcon,
  CornerDownLeft: CornerDownLeftIcon,
  Undo2: Undo2Icon,
  History: HistoryIcon,
  GitCompareArrows: GitCompareArrowsIcon,
  CircleCheckBig: CircleCheckBigIcon,
  RotateCcw: RotateCcwIcon,
  Lock: LockIcon,
  ChevronRight: ChevronRightIcon,
};

/** Where the history's links lead for this reader: the assessment page the reader opens, and the assessment's documentId. */
export type HistoryPaths = { readonly assessment: string; readonly history: string; readonly assessmentId: string };

/*
 * 18-17 (ruling 18; D-06): an event's risk opens the analyst's detail sheet on the Risks route, and the participant's card on
 * their own assessment page, which keeps its cards.
 */
const riskHref = (paths: HistoryPaths, viewer: HistoryViewer, riskId: string, riskNumber: string) =>
  viewer === 'analyst' ? riskSheetHref({ assessmentId: paths.assessmentId, riskNumber, riskId }) : participantRiskCardHref(paths.assessmentId, riskId);

function EventLinks({ event, paths, viewer }: { event: HistoryEvent; paths: HistoryPaths; viewer: HistoryViewer }) {
  const links: { href: string; label: string }[] = [];
  if (event.pointNumber !== undefined) links.push({ href: `${paths.assessment}#point-${event.pointNumber}`, label: `Point ${event.pointNumber}` });
  if (event.riskId && event.riskNumber && event.kind !== 'rework-risks-changed') links.push({ href: riskHref(paths, viewer, event.riskId, event.riskNumber), label: event.riskNumber });
  if (links.length === 0) return null;
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm tabular-nums" data-print="hidden">
      {links.map((link) => <RecordLink href={link.href} key={link.href}>{link.label}</RecordLink>)}
    </p>
  );
}

function HistoryEntry({ event, paths, round, viewer }: { event: HistoryEvent; paths: HistoryPaths; round: HistoryRound; viewer: HistoryViewer }) {
  const sentence = historyEventSentence(event, viewer, round);
  if (!sentence) return null;
  const Icon = ICONS[historyEventIcon(event.kind)];
  const quote = historyEventQuote(event);
  return (
    <li className="flex min-w-0 gap-3">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-foreground-secondary" />
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="text-sm text-foreground tabular-nums [overflow-wrap:anywhere]">
          {sentence.name ? <span className="font-medium">{sentence.name}</span> : null}
          {/* Ruling 43 (WC-11's form): a served label inside the sentence is isolated, so its direction never reorders the words. */}
          {sentence.isolated ? <>{sentence.isolated.before}<bdi>{sentence.isolated.label}</bdi>{sentence.isolated.after}</> : sentence.rest}
        </p>
        <p className="text-xs text-foreground-secondary tabular-nums">{historyEventCaption(event)}<LocalInstant style="date-time" value={event.at} /></p>
        {quote ? <ShowFullText text={quote} /> : null}
        {event.kind === 'decision-voided' && event.voidCause === 'risk-changed' && event.comparison && !event.comparison.nothingChanged
          ? <HistoryShowWhatChanged caption={event.riskNumber ?? event.riskId ?? ''} comparison={event.comparison} />
          : null}
        {event.kind === 'rework-risks-changed' && viewer === 'analyst' && event.changedRisks?.length ? (
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {event.changedRisks.map((risk) => <li key={risk.riskId}><HistoryRiskLink riskId={risk.riskId} riskNumber={risk.riskNumber ?? risk.riskId} /></li>)}
          </ul>
        ) : null}
        <EventLinks event={event} paths={paths} viewer={viewer} />
      </div>
    </li>
  );
}

export type HistoryTimelineProps = {
  history: AssessmentHistory;
  viewer: HistoryViewer;
  paths: HistoryPaths;
  query: AssessmentHistoryQuery;
};

/** §9 Paging: `Show earlier rounds ({m})` (outline small), the query before the fragment, onto the first new h2. */
function EarlierRoundsLink({ className, history, paths, query }: Omit<HistoryTimelineProps, 'viewer'> & { className?: string }) {
  const earlier = query.rounds === 'all' ? 0 : history.earlierWindowCount;
  if (earlier === 0) return null;
  return (
    <p className={className} data-print="hidden">
      <Link className={`${buttonVariants({ variant: 'outline', size: 'sm' })} tabular-nums`} href={historyHref(paths.history, { ...query, rounds: 'all' }, earlierRoundsHash(history))}>{earlierRoundsLabel(earlier)}</Link>
    </p>
  );
}

/**
 * The windows the reader reads, or the empty or filtered empty state (§9). The newest rounds can hold nothing a filter
 * shows while an earlier one does, so `Show earlier rounds` stays under the empty state while rounds are left out (WH-05).
 */
export function HistoryTimeline({ history, paths, query, viewer }: HistoryTimelineProps) {
  const windows = shownWindows(history, viewer);
  if (windows.length === 0) {
    const filtered = Boolean(query.show && query.show !== 'everything');
    const empty = historyEmptyState(filtered);
    return (
      <div className="grid gap-4">
        <EmptyState
          clearFiltersHref={filtered ? historyHref(paths.history, { ...query, show: undefined }) : undefined}
          description={empty.description ?? undefined}
          filtered={filtered}
          title={empty.title}
        />
        <EarlierRoundsLink className="flex justify-center" history={history} paths={paths} query={query} />
      </div>
    );
  }
  return (
    <div className="grid gap-8" data-slot="history-timeline">
      {windows.map(({ events, id, window }) => {
        const heading = historyGroupHeading(window);
        return (
          <section aria-labelledby={id} className="grid gap-3" key={id}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-heading-sm text-foreground tabular-nums focus-visible:outline-none" id={id} tabIndex={-1}>{heading}</h2>
              {window.round.outcome === 'returned' && window.kind === 'round' ? <ContestStatusBadge family="acceptanceRoundOutcome" value="returned" /> : null}
            </div>
            {window.kind === 'round' ? (
              <p className="text-xs text-foreground-secondary">
                {window.round.closedAt
                  ? <><LocalInstant style="date" value={window.round.openedAt} /> to <LocalInstant style="date" value={window.round.closedAt} /></>
                  : <>Open since <LocalInstant style="date" value={window.round.openedAt} /></>}
              </p>
            ) : null}
            <ol className="grid gap-4">
              {events.map((event, index) => <HistoryEntry event={event} key={`${event.kind}-${event.at}-${index}`} paths={paths} round={window.round} viewer={viewer} />)}
            </ol>
          </section>
        );
      })}
      <EarlierRoundsLink history={history} paths={paths} query={query} />
    </div>
  );
}

export type HistoryScreenProps = HistoryTimelineProps & {
  assessmentNumber: string;
  requestTitle: string;
};

/** §9's page: eyebrow the assessment number, h1 `History`, the request title, the way back, `Print`, then the timeline. */
export function HistoryScreen({ assessmentNumber, requestTitle, ...timeline }: HistoryScreenProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-2">
        <p className="micro-label text-muted-foreground">{assessmentNumber}</p>
        <PageHeader
          action={<HistoryPrintButton allHref={historyHref(timeline.paths.history, { ...timeline.query, rounds: 'all' })} allShown={timeline.query.rounds === 'all' || timeline.history.earlierWindowCount === 0} />}
          description={requestTitle}
          title="History"
        />
        <p data-print="hidden"><RecordLink href={timeline.paths.assessment}>Back to the risk assessment</RecordLink></p>
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between" data-print="hidden">
        {/* Keyed on the address's `show`: a search-param navigation keeps client state, so after Clear filters, back or forward the control remounts with the filter shown (WH-03). */}
        <HistoryShowControl key={timeline.query.show ?? 'everything'} path={timeline.paths.history} query={timeline.query} />
        <HistoryDensityControl />
      </div>
      {/* Remounted with each address, so it lands on the fragment the earlier-rounds link names once those rounds render. */}
      <HistoryHashLanding key={historyHref('', timeline.query)} />
      <HistoryDensityScope>
        <HistoryTimeline {...timeline} />
      </HistoryDensityScope>
    </div>
  );
}

/** §9 Error: `We couldn’t load the history` with `Try again`, a link to the same address. */
export function HistoryError({ href }: { href: string }) {
  return <ErrorState action={{ label: 'Try again', href }} headingLevel="h1" noun="the history" />;
}
