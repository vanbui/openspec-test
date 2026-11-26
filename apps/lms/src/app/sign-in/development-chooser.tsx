'use client';
import { ExternalLink } from 'lucide-react';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/ui/button';
import { beginSignIn, chooseDevelopmentActor } from './actions';
import { LiveMessage } from '@/features/shell/states';

function Submit({ children, variant }: { children: React.ReactNode; variant?: 'outline' }) {
  const { pending } = useFormStatus();
  return <Button type="submit" variant={variant} disabled={pending} className="w-full h-control-h" aria-disabled={pending}>{pending ? <><ExternalLink aria-hidden="true" className="size-4" />Opening sign-in…</> : children}</Button>;
}

export function SignInHandoff({ returnTo, failed = false }: { returnTo: string; failed?: boolean }) {
  const [state, action] = useActionState(beginSignIn, failed ? { error: 'We couldn’t open sign-in. Please try again.' } : {});
  return <form action={action} className="lms-sign-in-actions">
    <input type="hidden" name="returnTo" value={returnTo} />
    {state.error && <LiveMessage urgent className="lms-sign-in-error">{state.error}</LiveMessage>}
    <Submit>{state.error ? 'Try sign-in again' : 'Continue to sign in'}</Submit>
  </form>;
}

// As in CSRM's development card: the first identity is the primary action, the rest are outline buttons.
export function DevelopmentChooser({ returnTo, options }: { returnTo: string; options: readonly { id: string; name: string }[] }) {
  return <section aria-label="Development identities" className="lms-sign-in-actions">
    <h2 className="lms-micro-label lms-sign-in-eyebrow">Development identities — test fixtures only</h2>
    {options.map((actor, index) => <form key={actor.id} action={chooseDevelopmentActor}>
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="actor" value={actor.id} />
      <Submit variant={index === 0 ? undefined : 'outline'}>{actor.name}</Submit>
    </form>)}
  </section>;
}
