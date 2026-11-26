'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/*
 * WR-03 (E-10; 18-17 ruling 18): an old `?risks=withdrawn` address with a risk's fragment on the Overview opens the Risks
 * route's Withdrawn view on that risk's sheet. A server redirect inside the Overview's Suspense boundary is streamed and done by
 * the client router, which never sees the browser's fragment, so this forward runs in the browser and keeps it. It renders
 * only after the Overview's gate, and before its read.
 */
export function RisksForward({ href }: { readonly href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(`${href}${window.location.hash}`);
  }, [href, router]);
  return null;
}
