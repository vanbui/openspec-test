import type { Metadata } from 'next';
import { PageUnavailable } from '@/features/shell/page-unavailable';

export const metadata: Metadata = { title: 'Page unavailable | IdamBox LMS', robots: { index: false, follow: false } };

/**
 * QA-06 (LUAT-002): every refused or missing protected page answers 404 with this one message. It names no record,
 * owner, class or reason, so a refusal and a missing record look the same.
 */
export default function ProtectedNotFound() {
  return <PageUnavailable />;
}
