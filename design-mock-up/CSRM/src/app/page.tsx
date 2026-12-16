'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useHydrated, useSession } from '@/lib/store';

export default function Index() {
  const router = useRouter();
  const hydrated = useHydrated();
  const { signedIn } = useSession();
  useEffect(() => {
    if (hydrated) router.replace(signedIn ? '/app' : '/sign-in');
  }, [hydrated, signedIn, router]);
  return null;
}
