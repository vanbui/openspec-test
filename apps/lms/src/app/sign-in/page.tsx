import { ShieldCheckIcon } from 'lucide-react';
import Link from 'next/link';
import { BrandLockup } from '@/components/shell/brand-lockup';
import { resolveRuntimeMode } from '@/lib/auth/runtime';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { isAttestedRuntime } from '@/lib/testing/runtime-attestation';
import { actors } from '@/lib/testing/actors';
import { DevelopmentChooser, SignInHandoff } from './development-chooser';

export const dynamic = 'force-dynamic';

// The same single centred card as CSRM's sign-in: lockup, eyebrow, serif title, lead, actions, ruled note.
export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const returnTo = validatedReturnTo(typeof query.returnTo === 'string' ? query.returnTo : undefined);
  const mode = resolveRuntimeMode(process.env);
  const expired = query.reason === 'session-ended';
  const writingReturn = /^\/(?:homework|submissions)(?:[/?]|$)/.test(returnTo);
  const options = actors.filter((actor) => !actor.isolated || isAttestedRuntime(process.env));
  return <main className="lms-sign-in">
    <section className="lms-sign-in-card" aria-labelledby="sign-in-title">
      <p className="lms-sign-in-wordmark"><BrandLockup /></p>
      <p className="lms-micro-label lms-sign-in-eyebrow">
        <ShieldCheckIcon aria-hidden="true" />
        IdamBox LMS
      </p>
      <h1 id="sign-in-title">Sign in</h1>
      <p className="lms-sign-in-lead">Welcome back. Your classes are ready when you are.</p>
      {expired && <p role="status" className="lms-sign-in-status">Your session has ended. Sign in again to continue.{writingReturn && ' Unsaved changes may be lost.'}</p>}
      <p className="lms-sign-in-lead">Continue to sign in securely with your IdamBox account.</p>
      {mode === 'oidc'
        ? <SignInHandoff returnTo={returnTo} failed={typeof query.error === 'string'} />
        : mode === 'development'
          ? <DevelopmentChooser returnTo={returnTo} options={options} />
          : <p role="status" className="lms-sign-in-lead">Sign-in is unavailable. Please try again later.</p>}
      <p className="lms-sign-in-lead">New to the learning centre? <Link className="lms-inline-link" href="/enrol">Enrol here</Link></p>
      <p className="lms-sign-in-note">
        Access is granted by your organisation’s authorization service, never by navigation alone.
      </p>
    </section>
  </main>;
}
