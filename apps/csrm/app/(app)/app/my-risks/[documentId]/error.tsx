'use client';

import { ErrorState } from '@/components/states/states';

/* 20-UI-SPEC §16: `We couldn’t load this risk` · `Try again`, from the shared states only (F-W16). */
export default function OwnerRiskError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState headingLevel="h1" noun="this risk" retry={reset} />;
}
