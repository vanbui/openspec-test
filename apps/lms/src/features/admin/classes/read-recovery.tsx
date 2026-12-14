'use client';
import { useRouter } from 'next/navigation';
import { StatePanel } from '@/features/shell/state-panel';
export function ClassReadRecovery({ label, retry, retryAt, rateLimited = false }: { label: string; retry: string; retryAt?: number; rateLimited?: boolean }) {
  const router = useRouter();
  return <StatePanel message={`We couldn't load ${label}. Please try again.`} retryLabel={retry} rateLimited={rateLimited} retryAt={retryAt} retry={async () => { router.refresh(); return undefined; }} />;
}
