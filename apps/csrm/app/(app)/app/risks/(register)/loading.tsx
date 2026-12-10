import { PageHeader } from '@/components/shell/app-shell';
import { Skeleton } from '@/components/ui/skeleton';
import { pageHeadings } from '@/config/navigation/page-headings';

/*
 * The Risk Register's own boundary (21-UI-SPEC §12; 21-PLAN-CHECK P21-E6). It draws the register's shape (the toolbar,
 * the filter row and the table's rows, with cards below 768px) from `Skeleton` alone, so it imports neither the register
 * table (`risk-register*.tsx`) nor `risk-domain.ts`: a boundary that renders a client feature module becomes that
 * module's second entry, and `/app/risks` loaded the register's modules twice (17.2-PLAN-CHECK ruling 22). The page's
 * own Suspense fallback still renders the register's loading state, which reads the address. `components/ui/table` is a
 * client module, so the rows are plain markup.
 */

/** The Standard view's eight columns, as the table shows them by default (REGISTER_STANDARD_COLUMNS; `grid-cols-8`). */
const SKELETON_COLUMNS = 8;
/** The register's default page size. */
const SKELETON_ROWS = 25;
const SKELETON_CARDS = 6;

export default function RisksLoading() {
  return (
    <>
      <PageHeader title={pageHeadings.riskRegister} description="Search and manage Risks from released risk assessments and from those still under assessment." />
      <div aria-busy="true" aria-label="Loading Risk Register" aria-live="polite" className="min-w-0 space-y-4" role="status">
        <span className="sr-only">Loading Risk Register</span>
        <div aria-hidden="true" className="flex flex-wrap items-center gap-3" data-skeleton-part="toolbar">
          <Skeleton className="h-10 w-full sm:w-80" />
          <Skeleton className="h-10 w-28" />
          <div className="flex items-center gap-2 sm:ms-auto">
            <Skeleton className="h-10 w-44" />
            <Skeleton className="h-10 w-24 max-md:hidden" />
          </div>
        </div>
        <div aria-hidden="true" className="flex flex-wrap items-center gap-2" data-skeleton-part="filters">
          {Array.from({ length: 6 }, (_, index) => <Skeleton className="h-10 w-32" key={index} />)}
        </div>
        <div aria-hidden="true" className="space-y-2 md:hidden" data-skeleton-part="cards">
          {Array.from({ length: SKELETON_CARDS }, (_, index) => (
            <div className="space-y-2 rounded-lg border border-border bg-surface p-3" key={index}>
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ))}
        </div>
        <div aria-hidden="true" className="hidden overflow-hidden rounded-lg border border-border bg-surface md:block" data-skeleton-part="table">
          <div className="grid h-10 grid-cols-8 items-center gap-4 border-b border-border px-4">
            {Array.from({ length: SKELETON_COLUMNS }, (_, column) => <Skeleton className="h-3 w-3/5" key={column} />)}
          </div>
          {Array.from({ length: SKELETON_ROWS }, (_, row) => (
            <div className="grid h-11 grid-cols-8 items-center gap-4 border-b border-border px-4 last:border-b-0" data-testid="risk-register-skeleton-row" key={row}>
              {Array.from({ length: SKELETON_COLUMNS }, (_, column) => <Skeleton className="h-3 w-full" key={column} />)}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
