import { Skeleton } from '@/components/ui/skeleton';
import { LoadingState } from '@/features/shell/states';
export default function LoadingTests() {
  return <LoadingState label="test" className="min-w-0 space-y-6"><div aria-hidden="true" className="space-y-4"><Skeleton className="h-8 w-full" /><Skeleton className="h-40 w-full" /></div></LoadingState>;
}
