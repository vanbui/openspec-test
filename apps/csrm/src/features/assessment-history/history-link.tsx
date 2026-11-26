import { History } from 'lucide-react';
import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button';

/*
 * Phase 17.2 (17.2-14; D-23; 17.2-UI-SPEC §9): `History` (outline small, `History`) in an assessment page's header, from
 * the gate on. A server module with no directive: the participant page renders it on the server, so its first load
 * gains no client code (17.2-PLAN-CHECK ruling 33).
 */
export function HistoryLink({ href }: { href: string }) {
  return (
    <Link className={buttonVariants({ variant: 'outline', size: 'sm' })} href={href}>
      <History aria-hidden="true" />
      History
    </Link>
  );
}
