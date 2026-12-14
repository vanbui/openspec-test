'use client';
import { useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { LiveMessage } from '@/features/shell/states';
import { grantTutor, revokeTutor } from './actions';
import { tutorInputSchema, type Person } from './schema';
import { SELF_REFUSAL, usePeopleDeparture, usePeopleWrite, WriteNotice } from './reviewed-write';

export function TutorForm({ person, canGrant, canRevoke, self = false, hasLearnerProfile = false }: { person: Person; canGrant: boolean; canRevoke: boolean; self?: boolean; hasLearnerProfile?: boolean }) {
  const router = useRouter(), id = useId();
  const [open, setOpen] = useState(false), [reason, setReason] = useState(''), [saved, setSaved] = useState('');
  const [error, setError] = useState('');
  const errorRef = useRef<HTMLElement>(null);
  const revoke = person.lmsRoles.includes('Tutor');
  const title = revoke ? 'Revoke Tutor role' : 'Grant Tutor role';
  const departure = usePeopleDeparture(open && reason.length > 0);
  const write = usePeopleWrite(revoke ? revokeTutor : grantTutor, () => { departure.allow(); setOpen(false); setReason(''); setSaved(revoke ? 'Tutor role revoked.' : 'Tutor role granted.'); if (revoke && !hasLearnerProfile && !person.lmsRoles.some(role => role === 'Parent' || role === 'LMS Administrator')) router.replace('/admin/people'); else router.refresh(); });
  if (['refused', 'not-found', 'expired'].includes(write.result?.status ?? '')) return <WriteNotice write={write} reload={departure.reload} />;
  if (!(revoke ? canRevoke : canGrant)) return null;
  if (self) return <LiveMessage>{SELF_REFUSAL}</LiveMessage>;
  if (person.accountStatus !== 'active') return <p>This account is inactive. Ask the person who manages accounts to check it.</p>;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = { personId: person.documentId, expectedUpdatedAt: person.updatedAt, reason };
    const parsed = tutorInputSchema.safeParse({ ...body, requestId: crypto.randomUUID() });
    if (!parsed.success) { setError('Enter a reason of 1 to 500 characters.'); requestAnimationFrame(() => errorRef.current?.focus()); return; }
    setError(''); await write.submit(body);
  }
  return <div className="grid gap-3"><LiveMessage>{saved}</LiveMessage><Button variant="outline" onClick={() => setOpen(true)}>{title}</Button>
    <AlertDialog open={open} onOpenChange={value => { if (!write.busy && !write.uncertain) setOpen(value); }}><AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription asChild><div className="grid gap-2"><p className="break-words">{person.displayName} · {person.email}</p>
        <p>{revoke ? 'This removes the Tutor role and all their Tutor class assignments. Granting the role again will not restore those assignments.' : 'This grants the Tutor role. Class assignments are managed separately.'}</p></div></AlertDialogDescription>
      <form className="grid gap-4" noValidate onSubmit={event => void submit(event)}>
        <WriteNotice write={write} reload={departure.reload} />
        {(error || Object.keys(write.fields).length > 0) && <Alert tabIndex={-1} ref={errorRef}><p>Check the highlighted fields.</p><a href={`#${id}`}>{error || 'Enter a reason of 1 to 500 characters.'}</a></Alert>}
        <label className="grid gap-2"><span className="lms-label">{revoke ? 'Reason for revoking' : 'Reason for granting'}</span><Textarea id={id} value={reason} disabled={write.busy || write.blocked} maxLength={500} aria-invalid={Boolean(error) || undefined} onChange={event => setReason(event.target.value)} /></label>
        <p className="lms-metadata">{reason.length} of 500 characters</p><div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={write.busy || write.blocked}>{write.busy ? 'Saving Tutor role…' : title}</Button>
          <Button variant="outline" disabled={write.busy || write.uncertain} onClick={() => { setOpen(false); setReason(''); }}>{revoke ? 'Keep Tutor role' : 'Keep roles unchanged'}</Button>
        </div><LiveMessage>{write.busy ? 'Saving Tutor role…' : ''}</LiveMessage>
      </form></AlertDialogContent></AlertDialog>{departure.dialog}</div>;
}
