import type { Metadata } from 'next';
import Link from 'next/link';
import { Wordmark } from '@/components/shell/app-shell';
import { ThemeToggle } from '@/components/shell/theme-toggle';

export const metadata: Metadata = { title: 'Enrol' };

/* Public frame for enrolment: a slim header, no navigation, no account */
export default function EnrolLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="flex h-14 items-center justify-between gap-3 border-b border-line px-4 sm:px-6">
        <Link href="/sign-in" aria-label="LMS: go to sign in" className="rounded-lg">
          <Wordmark />
        </Link>
        <div className="flex items-center gap-1.5">
          <Link href="/sign-in" className="link text-sm max-[359px]:hidden">
            Already enrolled? Sign in
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
    </div>
  );
}
