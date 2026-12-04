'use client';

import { ErrorState } from '@/components/states/states';

/* Phase 20 (20-18; 20-UI-SPEC §2.4; F-W16): `We couldn’t load your risks` · `Try again`, from the shared states only. */
export default function MyRisksError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState headingLevel="h1" noun="your risks" retry={reset} />;
}
