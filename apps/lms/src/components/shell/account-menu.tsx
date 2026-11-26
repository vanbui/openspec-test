'use client';

import { useActionState } from 'react';
import { User } from 'lucide-react';
import { endSession } from '@/lib/auth/actions';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { LiveMessage } from '@/features/shell/states';

export function SignOutControl() {
  const [state, action, pending] = useActionState(endSession, {});
  return <form action={action}>
    <Button type="submit" variant="outline" disabled={pending}>{pending ? 'Signing out…' : state.error ? 'Retry sign-out' : 'Sign out'}</Button>
    {state.error && <LiveMessage urgent>We couldn’t finish signing you out. Please try again.</LiveMessage>}
  </form>;
}

export function AccountMenu({ name, email, open, onOpenChange, disabled = false }: { name: string; email?: string; open: boolean; onOpenChange: (value: boolean) => void; disabled?: boolean }) {
  return <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
    <DropdownMenuTrigger asChild><Button variant="ghost" disabled={disabled} aria-label="Account"><User className="lms-icon" aria-hidden="true" /><span className="lms-account-label">Account</span></Button></DropdownMenuTrigger>
    <DropdownMenuContent aria-label="Account" onCloseAutoFocus={event => { if (disabled) event.preventDefault(); }}>
      <DropdownMenuLabel className="lms-account-identity"><span>{name}</span>{email && <span>{email}</span>}</DropdownMenuLabel>
      <Separator />
      <AccountSignOut />
    </DropdownMenuContent>
  </DropdownMenu>;
}

function AccountSignOut() {
  const [state, action, pending] = useActionState(endSession, {});
  return <form action={action}>
    <DropdownMenuItem asChild onSelect={event => event.preventDefault()} disabled={pending}>
      <button type="submit" disabled={pending}>{pending ? 'Signing out…' : state.error ? 'Retry sign-out' : 'Sign out'}</button>
    </DropdownMenuItem>
    {state.error && <LiveMessage urgent>We couldn’t finish signing you out. Please try again.</LiveMessage>}
  </form>;
}
