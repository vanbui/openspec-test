import Link from 'next/link';
import { PublicFrame } from '@/components/shell/public-frame';
import { resolveRuntimeMode } from '@/lib/auth/runtime';
import { validatedReturnTo } from '@/lib/auth/return-to';
import { isAttestedRuntime } from '@/lib/testing/runtime-attestation';
import { actors } from '@/lib/testing/actors';
import { DevelopmentChooser, SignInHandoff } from './development-chooser';
import { PageHeader } from '@/components/page/page-header';
import { LiveMessage } from '@/features/shell/states';

export const dynamic = 'force-dynamic';

// CSRM's sign-in card language (serif title, lead, actions, ruled note) inside the shared PublicFrame.
export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const returnTo = validatedReturnTo(typeof query.returnTo === 'string' ? query.returnTo : undefined);
  const mode = resolveRuntimeMode(process.env);
  const expired = query.reason === 'session-ended';
  const writingReturn = /^\/(?:homework|submissions)(?:[/?]|$)/.test(returnTo);
  const options = actors.filter((actor) => !actor.isolated || isAttestedRuntime(process.env));
  // UIX-08: the PublicFrame header carries the brand lockup and product name; the card keeps the sign-in content.
  return <PublicFrame width="compact">
    <section className="lms-sign-in-card" aria-labelledby="sign-in-title">
      <PageHeader title="Sign in" headingId="sign-in-title" />
      <p className="lms-sign-in-lead">Welcome back. Your classes are ready when you are.</p>
      {expired && <LiveMessage className="lms-sign-in-status">Your session has ended. Sign in again to continue.{writingReturn && ' Unsaved changes may be lost.'}</LiveMessage>}
      <p className="lms-sign-in-lead">Continue to sign in securely with your IdamBox account.</p>
      {mode === 'oidc'
        ? <SignInHandoff returnTo={returnTo} failed={typeof query.error === 'string'} />
        : mode === 'development'
          ? <DevelopmentChooser returnTo={returnTo} options={options} />
          : <LiveMessage className="lms-sign-in-lead">Sign-in is unavailable. Please try again later.</LiveMessage>}
      <p className="lms-sign-in-lead">New to the learning centre? <Link className="lms-inline-link" href="/enrol">Enrol here</Link></p>
      <p className="lms-sign-in-note">
        Use the account your learning centre gave you. If you can’t sign in, contact your learning centre.
      </p>
    </section>
  </PublicFrame>;
}
