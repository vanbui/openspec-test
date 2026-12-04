import type { ReactNode } from 'react';

import { PageHeader } from '@/components/csrm/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { pageHeadings } from '@/config/navigation/page-headings';

/*
 * The analyst's review lists while they load, as a server module. The header and the skeleton used to live in
 * the 'use client' `assessment-list.tsx`, so `review/assessments/loading.tsx` was a client entry of its own for that
 * module and its imports, and the build loaded a second chunk group of them on the editor route below it (17.2-PLAN-CHECK
 * rulings 22 and 26; route-boundary-client-imports.test.ts). Here both render on the server from `PageHeader` and
 * `Skeleton` alone and send no client code; `assessment-list.tsx` re-exports them. 18-03 (18-PLAN-CHECK ruling 14) moved
 * the request queues' two headers and their skeleton here too, for `review/requests/loading.tsx` and
 * `review/assigned/loading.tsx`. `components/ui/table` is a client module, so the skeleton uses plain table markup.
 */

const LIST_SKELETON_ROWS = 10;

/*
 * The header of Risk assessments for review. `action` is the header's Export, which only the page's data component
 * passes, after a successful read; the Suspense fallback and the loading boundary render it without one (Phase 19
 * export placement).
 */
export function AssessmentListHeader({ action }: { action?: ReactNode } = {}) {
  return <PageHeader action={action} description="Open reviewable assessment drafts and continue analyst-controlled review." title={pageHeadings.reviewAssessments} />;
}

/**
 * The list's DataTable while it loads: its controls row, then the rows as cards below 768px and a table from 768px, named
 * `Loading risk assessments for review`, the DataTable's own loading name for this list.
 */
export function AssessmentListSkeleton() {
  return (
    <section aria-label="Risk assessments for review controls" className="space-y-3">
      <div aria-hidden="true" className="flex flex-wrap items-center justify-end gap-3" data-skeleton-part="controls">
        <Skeleton className="h-8 w-44 max-md:hidden" />
      </div>
      <div aria-label="Loading risk assessments for review" aria-live="polite" role="status">
        <span className="sr-only">Loading risk assessments for review</span>
        <div className="space-y-2 md:hidden" data-skeleton-part="cards">
          {Array.from({ length: LIST_SKELETON_ROWS }, (_, index) => (
            <div className="h-11 space-y-2 rounded-lg border border-border bg-surface p-3" key={index}>
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ))}
        </div>
        <div className="hidden overflow-hidden rounded-lg border border-border bg-surface md:block" data-skeleton-part="table">
          <div className="h-10 border-b border-border px-4 py-3"><Skeleton className="h-3 w-1/3" /></div>
          {Array.from({ length: LIST_SKELETON_ROWS }, (_, index) => (
            <div className="flex h-11 items-center gap-4 border-b border-border px-4 last:border-b-0" key={index}>
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/*
 * The request queues' headers (Requests and Assigned to me). `action` is the header's Export, which only each page's data
 * component passes, after a successful read; the Suspense fallback and the loading boundary render it without one
 * (Phase 19 export placement).
 */
type ListHeaderProps = { action?: ReactNode };

export function AssessmentRequestListHeader({ action }: ListHeaderProps = {}) {
  return <PageHeader action={action} description="Submitted requests across the team. Pick up a request to make it yours." title={pageHeadings.reviewRequests} />;
}

export function AssignedRequestListHeader({ action }: ListHeaderProps = {}) {
  return <PageHeader action={action} description="Requests you’re accountable for, and what each needs next." title={pageHeadings.assignedToMe} />;
}

/** The DataTable's micro header class (data-table.tsx's `tableHeaderMicroClassName`), written here because that module is a client one. */
const headerMicroClassName = 'font-mono text-[length:var(--text-micro-size)] font-normal uppercase tracking-[var(--tracking-micro)] text-muted-foreground';

/** The queue's default column headers (13-UI-SPEC §2.2): `Assigned to` after `Status` on Requests only. */
const QUEUE_HEADERS_BEFORE_ASSIGNEE = ['Request', 'Title', 'Requestor', 'Assessment type', 'Business criticality', 'Status'] as const;
// 21-07 (21-UI-SPEC §7): In stage after Age, shown by default.
const QUEUE_HEADERS_AFTER_ASSIGNEE = ['Due date', 'Age', 'In stage', 'Submitted'] as const;

/**
 * A list's loading layout on the server, in the DataTable's loading anatomy: the controls row, then the rows as cards
 * below 768px and a table under the list's default column headers from 768px, named by the list's loading name. It cannot
 * read the density or a column choice held in the browser, so it shows the defaults.
 */
export function ServerListSkeleton({ ariaLabel, headers, loadingLabel }: { ariaLabel: string; headers: readonly string[]; loadingLabel: string }) {
  return (
    <section aria-label={`${ariaLabel} controls`} className="space-y-3">
      <div aria-hidden="true" className="flex flex-wrap items-center justify-end gap-3" data-skeleton-part="controls">
        <Skeleton className="h-8 w-44 max-md:hidden" />
      </div>
      <div aria-label={loadingLabel} aria-live="polite" role="status">
        <span className="sr-only">{loadingLabel}</span>
        <div className="space-y-2 md:hidden" data-slot="data-table-loading-mobile">
          {Array.from({ length: LIST_SKELETON_ROWS }, (_, index) => (
            <div className="h-11 space-y-2 rounded-lg border border-border bg-surface p-3" key={index}>
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ))}
        </div>
        <div className="hidden overflow-hidden rounded-lg border border-border bg-surface md:block" data-slot="data-table-loading-desktop">
          <table aria-label={`${loadingLabel} layout`} className="w-full text-[length:var(--text-table-size)]">
            <thead className="border-b border-border">
              <tr>
                {headers.map((header) => (
                  <th className={`h-10 px-4 text-left whitespace-nowrap ${headerMicroClassName}`} key={header} scope="col">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: LIST_SKELETON_ROWS }, (_, rowIndex) => (
                <tr className="h-11 border-b border-border last:border-b-0" data-testid="data-table-skeleton-row" key={rowIndex}>
                  {headers.map((header) => (
                    <td className="px-4 py-0" key={header}><Skeleton className="h-3 w-full" /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/** The queue's loading state: ten columns on Requests, nine on Assigned to me (13-UI-SPEC §2.1). */
export function AssessmentRequestListSkeleton({ view = 'requests' }: { view?: 'requests' | 'assigned' } = {}) {
  const headers = view === 'requests'
    ? [...QUEUE_HEADERS_BEFORE_ASSIGNEE, 'Assigned to', ...QUEUE_HEADERS_AFTER_ASSIGNEE]
    : [...QUEUE_HEADERS_BEFORE_ASSIGNEE, ...QUEUE_HEADERS_AFTER_ASSIGNEE];
  return <ServerListSkeleton ariaLabel="Assessment requests for review" headers={headers} loadingLabel="Loading assessment requests for review" />;
}
