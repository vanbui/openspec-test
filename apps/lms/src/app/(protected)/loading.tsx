import { Skeleton } from '@/components/ui/skeleton';
import { LoadingState } from '@/features/shell/states';

/** 09-07 (05-UI-REVIEW Experience): content placeholders, not navigation rows, inside main. */
export default function ProtectedLoading() {
  return <LoadingState label="page"><div aria-hidden="true" className="grid gap-4">
    <Skeleton className="h-8 w-2/3 max-w-md" />
    <Skeleton className="h-24 w-full" />
    <Skeleton className="h-24 w-full" />
  </div></LoadingState>;
}
