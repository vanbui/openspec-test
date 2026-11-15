'use client';

import { useSyncExternalStore } from 'react';

/*
 * The breakpoint and the density `Responses` and its decision form follow (17-UI-SPEC §8.3, §9.1; 16 §2.1, UI-D27,
 * UI-D29). Their own small hooks, not Phase 16's decisions module, which reads Phase 16's Server Actions and family R:
 * the response items and the decision form load on demand and carry only what they use (D-72).
 */

const wideQuery = '(min-width: 768px)';

function subscribeToWidth(onChange: () => void): () => void {
  const query = window.matchMedia?.(wideQuery);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

/** From 768px; without matchMedia (a test environment) the page is wide, and the server renders the wide layout. */
export function useIsWide(): boolean {
  return useSyncExternalStore(subscribeToWidth, () => window.matchMedia?.(wideQuery).matches ?? true, () => true);
}

export type ResponsesDensity = 'comfortable' | 'compact';

/* 16 §2.1's `Density` setting, kept per person in this browser by the AI proposals section (its key). */
const densityKey = (ownerKey: string) => `csrm:risk-ai-proposals-density:${ownerKey}`;

function readDensity(ownerKey: string | null): ResponsesDensity {
  if (!ownerKey) return 'comfortable';
  try {
    return window.localStorage.getItem(densityKey(ownerKey)) === 'compact' ? 'compact' : 'comfortable';
  } catch {
    return 'comfortable';
  }
}

function subscribeToStorage(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}

/** §8.3: the person's `Density`, read from the AI proposals' setting; comfortable below 768px. */
export function useResponsesDensity(ownerKey: string | null): ResponsesDensity {
  const chosen = useSyncExternalStore(subscribeToStorage, () => readDensity(ownerKey), () => 'comfortable' as const);
  return useIsWide() ? chosen : 'comfortable';
}
