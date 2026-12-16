'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Page } from '@/components/kit/page';

/** Client-side redirect: the data lives in the browser, so the check runs here */
export function Redirect({ to }: { to: string }) {
  const router = useRouter();
  React.useEffect(() => {
    router.replace(to);
  }, [router, to]);
  return (
    <Page>
      <p role="status" className="text-sm text-muted">
        Opening…
      </p>
    </Page>
  );
}
