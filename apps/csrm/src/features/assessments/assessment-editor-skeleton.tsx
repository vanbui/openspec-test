import { Skeleton } from '@/components/ui/skeleton';

/*
 * The editor route's loading skeleton, as a server module. It used to live in the 'use client' `assessment-editor.tsx`,
 * so `review/assessments/[documentId]/loading.tsx` was a client entry of its own for that module and its imports, and the
 * build loaded a second chunk group of them on `/app/review/assessments/{documentId}` (17.2-PLAN-CHECK rulings 22 and 26;
 * route-boundary-client-imports.test.ts). Here it renders on the server from `Skeleton` alone and sends no client code;
 * `assessment-editor.tsx` re-exports it. The record's layout shows the page header above it (18-17), so it has no header row.
 */
export function AssessmentEditorSkeleton() {
  return (
    <div aria-label="Loading risk assessment editor" className="grid gap-6" role="status">
      <span className="sr-only">Loading risk assessment editor</span>
      <Skeleton className="h-24 w-full rounded-lg" data-testid="ai-provenance-header-skeleton" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]"><Skeleton className="h-80 w-full" /><Skeleton className="h-80 w-full" /></div>
      <Skeleton className="h-96 w-full" />
    </div>
  );
}
