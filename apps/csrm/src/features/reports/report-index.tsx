import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { RetryableErrorState } from '@/components/states/retryable-error-state';
import { EmptyState } from '@/components/states/states';
import { Skeleton } from '@/components/ui/skeleton';
import { formatInstant } from '@/lib/time/format-instant';
import { asAtLabel, type AsAtLabel } from './report-presentation';
import type { ReportDefinition } from './report-schema';

/*
 * The report index (UI-SPEC §4.1). Every card comes from a definition the server returned, in the
 * server's order (D-13): the index shows no report the analyst's grants do not serve. Phase 21 (21-17; D-19; UI-D19;
 * 21-UI-SPEC §3.1): the cards sit under h2 `All reports`, after the leadership view, each titled by an h3.
 */

/*
 * 21-UI-SPEC pilot amendment item 11: the Reports index reads the stage history, the trend and the runs, so its as-at line
 * is `Computed from recorded history as at {date}.`, from the server's own today. Every report page keeps 07 §4.2's
 * `Computed from current records as at {date}.` (report-presentation.ts's asAtLabel, unchanged).
 */
export function indexAsAtLabel(today: string): AsAtLabel {
  const { date, dateTime, end } = asAtLabel(today);
  const lead = 'Computed from recorded history as at ';
  return { text: `${lead}${date}${end}`, lead, date, dateTime, end };
}

/** The index's as-at line, under the header and before the leadership view. */
export function ReportIndexAsAt({ today }: { today: string }) {
  const asAt = indexAsAtLabel(today);
  return (
    <p className="text-xs text-foreground-secondary" data-slot="report-index-as-at">
      {asAt.lead}
      <time dateTime={asAt.dateTime}>{asAt.date}</time>
      {asAt.end}
    </p>
  );
}

/*
 * Phase 21 (21-17; X-73; 21-UI-SPEC §3.4 and pilot amendment 6): the print-only closing note of the index and of every
 * report page. `{instant with time zone}` is the instant the page was rendered, in the viewer's zone, named UTC while
 * the zone is unknown (X-3; the Print report's note); `{date}` is the reads' as-at date.
 */
export function printNoteText(printedAt: string, timeZone: string | null, today: string): string {
  const zone = timeZone ?? 'UTC';
  const instant = formatInstant(printedAt, { zone, style: 'date-time' }) ?? printedAt;
  return `Printed from CSRM on ${instant} (${zone}). Figures count the records the printing Security Analyst can read, as at ${asAtLabel(today).date}.`;
}

/** The closing note: hidden on screen, the caption size on paper. */
export function ReportPrintNote({ printedAt, timeZone, today }: { printedAt: string; timeZone: string | null; today: string }) {
  return <p className="hidden text-xs text-foreground-secondary print:block" data-slot="report-print-note">{printNoteText(printedAt, timeZone, today)}</p>;
}

const catalogueHeadingId = 'all-reports-heading';

/*
 * A card is the widget frame on a white surface. The title link's box stretches over the whole
 * card, so the card is one hit area with one tab stop, and the card rather than the link text draws
 * the focus ring. Hover darkens the hairline to ink and lifts the card only when motion is welcome
 * (direction §4 Cards). The chevron is the at-rest cue that the block opens something (X-13).
 */
const reportCardClassName =
  'relative flex h-full min-w-0 flex-col gap-2 rounded-lg border border-border bg-surface p-5 text-foreground '
  + 'transition-[border-color,transform] duration-(--duration-fast) ease-out-expo hover:border-line-ink-20 motion-safe:hover:-translate-y-px '
  + 'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring';

/* One column below md and two from md; list gaps follow the grid gap (§3.9). */
const reportGridClassName = 'grid gap-gutter-xs sm:gap-gutter-sm md:grid-cols-2';

function ReportCard({ definition }: { definition: ReportDefinition }) {
  return (
    <li className="min-w-0">
      <div className={reportCardClassName} data-slot="report-card">
        <div className="flex min-w-0 items-start gap-2">
          <h3 className="min-w-0 flex-1 text-heading-sm text-foreground">
            <Link
              className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none"
              href={`/app/reports/${encodeURIComponent(definition.key)}`}
            >
              {definition.title}
            </Link>
          </h3>
          <ChevronRightIcon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
        </div>
        <p className="text-sm text-foreground-secondary">{definition.description}</p>
      </div>
    </li>
  );
}

/** The catalogue's body: the cards, the cleared state, or, when the definitions read failed, its compact error. */
function ReportCatalogue({ definitions }: { definitions: readonly ReportDefinition[] | null }) {
  if (definitions === null) return <RetryableErrorState density="compact" headingLevel="h3" noun="reports" />;
  if (definitions.length === 0) {
    return <EmptyState description="Reports available to your role appear here." headingLevel="h3" kind="cleared" noun="reports" />;
  }

  return (
    <ul aria-label="Reports" className={reportGridClassName} data-slot="report-index" role="list">
      {definitions.map((definition) => <ReportCard definition={definition} key={definition.key} />)}
    </ul>
  );
}

/**
 * The served report definitions as cards under h2 `All reports`, the cleared state when the server lists none, or the
 * catalogue's own compact error (`definitions` null) while the leadership view still renders. The list keeps an explicit
 * list role: its markers are removed, and some screen readers then drop list semantics unless the role is stated.
 */
export function ReportIndex({ definitions }: { definitions: readonly ReportDefinition[] | null }) {
  return (
    <section aria-labelledby={catalogueHeadingId} className="space-y-4" data-print="hidden" data-slot="report-catalogue">
      <h2 className="text-heading-md text-foreground" id={catalogueHeadingId}>All reports</h2>
      <ReportCatalogue definitions={definitions} />
    </section>
  );
}

/**
 * The loading index: the leadership view's skeleton where given (21-17), then one card skeleton per report, with a title
 * bar and two description bars, all inside the one `Loading reports` status.
 */
export function ReportIndexSkeleton({ leadership }: { leadership?: ReactNode } = {}) {
  return (
    <div aria-label="Loading reports" aria-live="polite" className="space-y-8" role="status">
      <span className="sr-only">Loading reports</span>
      {leadership}
      <div className={reportGridClassName}>
        {Array.from({ length: 4 }, (_, index) => (
          <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-5" data-slot="report-card-skeleton" key={index}>
            <Skeleton className="h-5 w-2/5" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
