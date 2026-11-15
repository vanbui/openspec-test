import type { ReactNode } from 'react';
import { BrandLockup } from '@/components/shell/brand-lockup';

/** Public pages: no shell, no session reads. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <div className="lms-public">
    <header className="lms-public-header"><p className="lms-sign-in-wordmark"><BrandLockup /></p></header>
    {children}
  </div>;
}
