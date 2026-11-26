'use client';

import { useSyncExternalStore } from 'react';

/*
 * Below 768px (the design direction's phone width), read from the media query and kept in step with it, as the response
 * stage's dialog frame reads it (`features/responses/response-dialog.tsx`). The server and the first client render read
 * false, so a sheet renders its desktop frame until the browser says otherwise.
 */

const phoneQuery = '(max-width: 767.98px)';

function subscribeToPhone(onChange: () => void): () => void {
  const query = window.matchMedia?.(phoneQuery);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribeToPhone, () => window.matchMedia?.(phoneQuery).matches ?? false, () => false);
}
