'use client';
import { useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { LiveMessage } from '@/features/shell/states';
import { linkGuardian, revokeGuardian, recordConsent } from './actions';
import { consentInputSchema, consentKinds, guardianInputSchema, revokeGuardianInputSchema, type Family, type GuardianLink } from './schema';
import { consentLabels, relationshipLabels } from './family-model';
import { SELF_REFUSAL, usePeopleDeparture, usePeopleWrite, WriteNotice } from './reviewed-write';

export function FamilyForm({ kind, family, version, link, self = false, selfEmail }: { kind: 'link' | 'revoke' | 'consent'; family: Family; version?: string; link?: GuardianLink; self?: boolean; selfEmail?: string }) {
  const router = useRouter(), id = useId(), errorRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false), [review, setReview] = useState(false), [reason, setReason] = useState(''), [email, setEmail] = useState('');
  const [relationship, setRelationship] = useState(''), [consentKind, setConsentKind] = useState(''), [status, setStatus] = useState('');
  const [error, setError] = useState(''), [saved, setSaved] = useState('');
  const title = kind === 'link' ? 'Link guardian' : kind === 'revoke' ? 'Revoke guardian link' : 'Record consent';
  const exit = kind === 'link' ? 'Keep guardians unchanged' : kind === 'revoke' ? 'Keep guardian linked' : 'Keep consent unchanged';
  const departure = usePeopleDeparture(open && Boolean(reason || email || relationship || consentKind || status));
  const write = usePeopleWrite(kind === 'link' ? linkGuardian : kind === 'revoke' ? revokeGuardian : recordConsent, () => {
    departure.allow(); setOpen(false); setReview(false); setReason(''); setEmail(''); setRelationship(''); setConsentKind(''); setStatus('');
    setSaved(kind === 'link' ? 'Guardian linked.' : kind === 'revoke' ? 'Guardian link revoked.' : 'Consent recorded.'); router.refresh();
  });
  if (['refused', 'not-found', 'expired'].includes(write.result?.status ?? '')) return <WriteNotice family write={write} reload={departure.reload} />;
  if (self) return <LiveMessage>{SELF_REFUSAL}</LiveMessage>;
  if (kind !== 'revoke' && !version) return <p>Family changes are unavailable. Reload the person before trying again.</p>;
  const schema = kind === 'link' ? guardianInputSchema : kind === 'revoke' ? revokeGuardianInputSchema : consentInputSchema;
  const body = kind === 'revoke' ? { linkId: link?.documentId, expectedUpdatedAt: link?.updatedAt, reason }
    : { personId: family.student.documentId, expectedUpdatedAt: version, reason, ...(kind === 'link' ? { guardianEmail: email.trim(), relationship } : { kind: consentKind, status }) };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!schema.safeParse({ ...body, requestId: crypto.randomUUID() }).success) { setError('Check the highlighted fields. Enter all required choices and a note of 1 to 500 characters.'); requestAnimationFrame(() => errorRef.current?.focus()); return; }
    if (kind === 'link' && selfEmail && email.trim().toLowerCase() === selfEmail.toLowerCase()) { setError(SELF_REFUSAL); requestAnimationFrame(() => errorRef.current?.focus()); return; }
    setError(''); if (!review) { setReview(true); return; } await write.submit(body);
  }
  return <div className="grid gap-3"><LiveMessage>{saved}</LiveMessage><Button variant="outline" onClick={() => setOpen(true)}>{kind === 'link' ? 'Link a guardian' : title}</Button>
    <AlertDialog open={open} onOpenChange={value => { if (!write.busy && !write.uncertain) setOpen(value); }}><AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription asChild><div className="grid gap-2 break-words"><p>{family.student.displayName}</p>
        {kind === 'link' ? <><p>{review ? email : 'Link an existing eligible account. Linking never creates an identity.'}</p><p>This person will be able to view this learner&apos;s family pages.</p></>
          : kind === 'revoke' ? <><p>{link?.guardian.displayName} · {link?.guardian.email}</p><p>This guardian will lose access to this learner&apos;s family pages. Existing history will be kept.</p></>
            : <p>Record only the choice evidenced by the family&apos;s form.</p>}</div></AlertDialogDescription>
      <form noValidate className="grid gap-4" onSubmit={event => void submit(event)}><WriteNotice family write={write} reload={departure.reload} />
        {(error || Object.keys(write.fields).length > 0) && <Alert ref={errorRef} tabIndex={-1}><a className="lms-inline-link" href={`#${id}`}>{error || 'Check the highlighted fields.'}</a></Alert>}
        <fieldset disabled={review || write.busy || write.blocked} className="grid min-w-0 gap-4"><legend className="sr-only">Required details</legend>
          {kind === 'link' && <><label className="grid gap-2"><span className="lms-label">Guardian email</span><Input id={`${id}-email`} type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label>
            <label className="grid gap-2"><span className="lms-label">Relationship</span><NativeSelect value={relationship} onChange={e => setRelationship(e.target.value)}><option value="">Choose relationship</option>{Object.entries(relationshipLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</NativeSelect></label></>}
          {kind === 'consent' && <><label className="grid gap-2"><span className="lms-label">Consent kind</span><NativeSelect value={consentKind} onChange={e => setConsentKind(e.target.value)}><option value="">Choose consent</option>{consentKinds.map(value => <option key={value} value={value}>{consentLabels[value]}</option>)}</NativeSelect></label>
            <fieldset className="grid gap-2"><legend className="lms-label">Status</legend>{[['GIVEN', 'Give consent'], ['WITHDRAWN', 'Withdraw consent']].map(([value, label]) => <label className="flex min-h-11 items-center gap-2" key={value}><input type="radio" name={`${id}-status`} value={value} checked={status === value} onChange={() => setStatus(value!)} />{label}</label>)}</fieldset></>}
          <label className="grid gap-2"><span className="lms-label">{kind === 'link' ? 'Reason for linking' : kind === 'revoke' ? 'Reason for revoking' : 'Paper verification note'}</span><Textarea id={id} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} aria-invalid={Boolean(error) || undefined} /></label>
        </fieldset>
        {review && <div className="grid gap-2 break-words"><p>{kind === 'link' ? `${email} · ${relationshipLabels[relationship as keyof typeof relationshipLabels]}` : kind === 'consent' ? `${consentLabels[consentKind as keyof typeof consentLabels]} · ${status === 'GIVEN' ? 'Give consent' : 'Withdraw consent'}` : link?.guardian.displayName}</p><p>{reason}</p></div>}
        <div className="flex flex-wrap gap-3"><Button type="submit" disabled={write.busy || write.blocked}>{write.busy ? 'Saving family change…' : review ? title : `Review ${kind === 'link' ? 'guardian link' : kind === 'revoke' ? 'revocation' : 'consent'}`}</Button>
          {review && <Button variant="outline" disabled={write.busy || write.blocked} onClick={() => setReview(false)}>Keep editing</Button>}
          <Button variant="outline" disabled={write.busy || write.uncertain} onClick={() => { setOpen(false); setReview(false); setReason(''); setEmail(''); setRelationship(''); setConsentKind(''); setStatus(''); setError(''); write.reset(); }}>{exit}</Button></div>
      </form></AlertDialogContent></AlertDialog>{departure.dialog}</div>;
}
