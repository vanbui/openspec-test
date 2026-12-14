import { PageHeader } from '@/components/csrm/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { DIVISIONS_DESCRIPTION, DIVISIONS_HEADING } from '@/features/configuration/configuration-domain';

/** 22-UI-SPEC §13: two division card skeletons with three rows each, in the final layout. */
export default function DivisionsLoading() {
  return (
    <>
      <PageHeader description={DIVISIONS_DESCRIPTION} title={DIVISIONS_HEADING} />
      <ul aria-busy="true" aria-label="Loading divisions" className="grid gap-4" role="list">
        {[0, 1].map((card) => (
          <li className="grid gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" key={card}>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
            {[0, 1, 2].map((row) => <Skeleton className="h-10 w-full" key={row} />)}
          </li>
        ))}
      </ul>
    </>
  );
}
