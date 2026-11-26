import type { ReactNode } from 'react';
import { BrandLockup } from './brand-lockup';

/**
 * UIX-08 (P10-09/10): the one frame for public and fallback pages: sign-in, enrol, the exam player, not-found and
 * global-error. It owns the skip link, the brand header and the page's single `main#main-content`. It reads no session
 * or access, so it renders for a signed-out visitor and when the application itself has failed.
 */
export type PublicFrameWidth = 'compact' | 'form' | 'reading';

export function PublicFrame({ children, width = 'compact' }: { children: ReactNode; width?: PublicFrameWidth }) {
  return <div className="lms-public">
    <a href="#main-content" className="lms-skip-link">Skip to main content</a>
    <header className="lms-public-header">
      <p className="lms-sign-in-wordmark"><BrandLockup /><span className="lms-public-product">IdamBox LMS</span></p>
    </header>
    <main id="main-content" tabIndex={-1} className="lms-public-main" data-width={width}>{children}</main>
  </div>;
}

/** The bordered surface public content sits on; compact and form pages use it, the exam player does not. */
export function PublicCard({ children, labelledBy }: { children: ReactNode; labelledBy?: string }) {
  return <section className="lms-public-card" aria-labelledby={labelledBy}>{children}</section>;
}
