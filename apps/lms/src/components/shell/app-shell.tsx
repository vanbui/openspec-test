import Link from 'next/link';
import type { ReactNode } from 'react';
import { compiledTheme } from '@/lib/theme/build-theme';
import type { NavigationEntry } from '@/features/access/route-registry';
import { MobileNavigation, NavigationLinks } from './mobile-navigation';

function Brand() {
  const brand = compiledTheme() === 'edbright' ? 'EdBright' : 'BProton';
  return <Link href="/dashboard" className="lms-brand" aria-label={`${brand} IdamBox LMS home`}><span className="lms-wordmark">{brand}</span><span className="lms-metadata">IdamBox LMS</span></Link>;
}

export function AppShell({ children, navigation, name, email, notice, profileAllowed = false }: { children: ReactNode; navigation: NavigationEntry[]; name: string; email?: string; notice?: ReactNode; profileAllowed?: boolean }) {
  return <div className="lms-shell">
    <a href="#main-content" className="lms-skip-link">Skip to main content</a>
    <aside className="lms-sidebar" aria-label="IdamBox LMS navigation"><Brand /><NavigationLinks entries={navigation} desktop /></aside>
    <div className="lms-workspace">
      <MobileNavigation entries={navigation} brand={<Brand />} name={name} email={email} profileAllowed={profileAllowed} />
      <main id="main-content" tabIndex={-1} className="lms-content">{notice}{children}</main>
    </div>
  </div>;
}
