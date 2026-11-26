import type { Metadata } from 'next';
import { PublicFrame } from '@/components/shell/public-frame';
import { NotFoundContent } from '@/components/shell/fallback-content';

export const metadata: Metadata = { title: 'Page not found | IdamBox LMS', robots: { index: false, follow: false } };

/** Root not-found (UIX-03): any unknown URL gets the branded public frame and a way back. */
export default function NotFound() {
  return <PublicFrame width="compact"><NotFoundContent /></PublicFrame>;
}
