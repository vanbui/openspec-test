import { Skeleton } from '@/components/ui/skeleton';
import { DEFAULT_COLUMN_KEYS, riskTableColumns } from './risk-table-columns';

/*
 * The Risks route while it loads (18-UI-SPEC §13's Grid row as pilot amendment 11 amends it for this boundary), as a server
 * module: `(record)/risks/loading.tsx` renders it, so the boundary sends no client code and the route builds no second
 * chunk group of the grid (18-PLAN-CHECK ruling 14 as the re-check's ruling 1 amends it; PHASE18_SERVER_BOUNDARIES). A
 * server boundary reads neither the stored density nor a view held in the browser, and runs no timer: it shows at once,
 * with the grid region under the default view's columns at the default density, its rows filling the region. The record's
 * layout renders the real page header and local navigation above this boundary (18-17), so it shows the grid region alone;
 * AssessmentRecordSkeleton is the frame the record's own boundary (`[documentId]/loading.tsx`) shows before the layout
 * has read the record. `components/ui/table` is a client module, so the grid uses plain table
 * markup. Its status takes the grid's own name, as the DataGrid's loading state does.
 */

const SKELETON_ROWS = 16;
const SKELETON_CARDS = 6;

/** The DataTable's micro header class (data-table.tsx's `tableHeaderMicroClassName`), written here because that module is a client one. */
const headerMicroClassName = 'font-mono text-[length:var(--text-micro-size)] font-normal uppercase tracking-[var(--tracking-micro)] text-muted-foreground';

/** The default view's headers, in order, as the grid shows them before release. */
function defaultHeaders(): string[] {
  const byKey = new Map(riskTableColumns({ actor: 'analyst', released: false }).map((column) => [column.key, column.header]));
  return DEFAULT_COLUMN_KEYS.map((key) => byKey.get(key) ?? key);
}

/*
 * The record's frame while its layout reads the record (F-B21; pilot amendment 11, no new words): the page header's frame
 * and the local navigation's frame, with no record fact, because this boundary fronts the Overview, Risks, the report and
 * the history alike. A server module from `Skeleton` alone, so the boundary sends no client code.
 */
export function AssessmentRecordSkeleton() {
  return (
    <div aria-busy="true" className="min-w-0 space-y-6" data-skeleton-part="record">
      <div aria-hidden="true" className="page-header">
        <div>
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="mt-2 h-4 w-32" />
        </div>
      </div>
      <div aria-hidden="true" className="flex h-11 items-end gap-6 border-b border-border md:h-10" data-skeleton-part="local-navigation">
        <Skeleton className="mb-3 h-4 w-20" />
        <Skeleton className="mb-3 h-4 w-24" />
      </div>
    </div>
  );
}

export function RiskTableSkeleton() {
  const headers = defaultHeaders();
  return (
    <div className="min-w-0 space-y-6">
      <div aria-label="Risks" aria-live="polite" className="space-y-3" role="status">
        <span className="sr-only">Risks</span>
        <div aria-hidden="true" className="space-y-2 md:hidden" data-skeleton-part="cards">
          {Array.from({ length: SKELETON_CARDS }, (_, index) => (
            <div className="space-y-2 rounded-lg border border-border bg-surface p-3" key={index}>
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ))}
        </div>
        <div aria-hidden="true" className="hidden h-[80dvh] min-h-80 overflow-hidden rounded-lg border border-border bg-surface md:block" data-skeleton-part="grid">
          <table className="w-max min-w-full border-collapse text-[length:var(--text-table-size)]">
            <thead className="border-b border-border">
              <tr>
                {headers.map((header) => (
                  <th className={`h-10 min-w-36 px-4 text-start ${headerMicroClassName}`} key={header} scope="col">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: SKELETON_ROWS }, (_, row) => (
                <tr className="h-11 border-b border-border" data-testid="risk-table-skeleton-row" key={row}>
                  {headers.map((header) => (
                    <td className="px-4 py-0" key={header}><Skeleton className="h-3 w-full" /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
