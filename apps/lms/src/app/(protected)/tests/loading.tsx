import { Skeleton } from '@/components/ui/skeleton';
export default function LoadingTests() {
  return <section aria-busy="true" className="min-w-0 space-y-6"><p role="status">Loading test…</p><div aria-hidden="true" className="space-y-4"><Skeleton className="h-8 w-full" /><Skeleton className="h-40 w-full" /></div></section>;
}
