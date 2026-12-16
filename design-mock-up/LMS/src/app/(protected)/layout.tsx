'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell, ShellSkeleton } from '@/components/shell/app-shell';
import { useHydrated, useSession } from '@/lib/store';

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  const { signedIn } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (hydrated && !signedIn) router.replace('/sign-in');
  }, [hydrated, signedIn, router]);

  if (!hydrated || !signedIn) return <ShellSkeleton />;
  return <AppShell>{children}</AppShell>;
}
