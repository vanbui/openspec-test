'use client';
import { useSyncExternalStore, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
const subscribe = () => () => {};
export function MaterialRefresh() {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const router = useRouter();
  const [pending, start] = useTransition();
  return <Button variant="outline" disabled={!ready || pending} onClick={() => start(() => router.refresh())}>{pending ? 'Refreshing material…' : 'Refresh material'}</Button>;
}
