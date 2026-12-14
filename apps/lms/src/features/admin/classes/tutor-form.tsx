'use client';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { StatePanel } from '@/features/shell/state-panel';
import { LiveMessage } from '@/features/shell/states';
import type { Result } from '@/features/shell/result';
import { getTutorCandidates, setClassTutors } from './actions';
import { tutorAssignmentSchema, type AdminClass, type Reference, type ReferencePage } from './schema';
import { ClassWriteNotice, useClassDeparture, useClassWrite } from './reviewed-write';

/** References carry names and ids only. Conservatively suppress new names matching the admitted access;
 * the server compares authenticated identity and always enforces self-add refusal. */
export function TutorForm({ row, selfEmail, canPeople = false }: { row: AdminClass; /** Unused: Tutor references carry no person id or email, so self is never guessed by name. */ selfName?: string; selfEmail?: string; canPeople?: boolean }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const router = useRouter(), id = useId(), summary = useRef<HTMLDivElement>(null), searchRef = useRef<HTMLInputElement>(null);
  const [reviewed, setReviewed] = useState(row);
  const initial = reviewed.tutors.map(person => ({ documentId: person.documentId, name: person.displayName }));
  const [selected, setSelected] = useState<Reference[]>(initial), [open, setOpen] = useState(false), [reason, setReason] = useState(''), [saved, setSaved] = useState('');
  const [q, setQ] = useState(''), [query, setQuery] = useState(''), [page, setPage] = useState(1), [candidates, setCandidates] = useState<Result<ReferencePage>>(), [loading, setLoading] = useState(false), [error, setError] = useState('');
  const dirty = reason.length > 0 || selected.length !== initial.length || selected.some(person => !initial.some(old => old.documentId === person.documentId));
  const departure = useClassDeparture(open && dirty);
  const write = useClassWrite(setClassTutors, () => { departure.allow(); setOpen(false); setReason(''); setSaved('Tutor assignments saved.'); router.refresh(); });
  useEffect(() => { if (write.result?.status === 'invalid') summary.current?.focus(); }, [write.result]);
  const blocked = write.busy || write.blocked;
  async function load(nextPage: number, search: string) {
    if (loading) return;
    setLoading(true); setQuery(search); setPage(nextPage);
    try { setCandidates(await getTutorCandidates({ page: nextPage, pageSize: 25, ...(search.trim() ? { q: search.trim() } : {}) })); }
    catch { setCandidates({ status: 'unavailable', reason: 'network' }); }
    finally { setLoading(false); }
  }
  function remove(person: Reference) { setSelected(selected.filter(item => item.documentId !== person.documentId)); }
  const ownRemoval = reviewed.tutors.some(person => person.email.toLowerCase() === selfEmail?.toLowerCase() && !selected.some(item => item.documentId === person.documentId));
  const added = selected.filter(person => !initial.some(item => item.documentId === person.documentId));
  const removed = initial.filter(person => !selected.some(item => item.documentId === person.documentId));
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = { classId: row.documentId, expectedUpdatedAt: reviewed.updatedAt, tutorIds: selected.map(person => person.documentId), reason };
    if (!tutorAssignmentSchema.safeParse({ ...body, requestId: crypto.randomUUID() }).success) { setError('Enter a reason of 1 to 500 characters.'); requestAnimationFrame(() => summary.current?.focus()); return; }
    setError(''); await write.submit(body);
  }
  if (['refused', 'expired', 'not-found'].includes(write.result?.status ?? '')) return <ClassWriteNotice write={write} reload={departure.reload} />;
  return <div className="grid gap-3"><LiveMessage>{saved}</LiveMessage><Button ref={trigger} variant="outline" onClick={() => { setReviewed(row); setSelected(row.tutors.map(person => ({ documentId: person.documentId, name: person.displayName }))); write.reset(); setQ(''); setSaved(''); setOpen(true); void load(1, ''); }}>Assign Tutors</Button>
    <AlertDialog open={open}><AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus(); }} onOpenAutoFocus={event => { event.preventDefault(); searchRef.current?.focus(); }}>
      <AlertDialogTitle>Assign Tutors</AlertDialogTitle><AlertDialogDescription asChild><div className="grid gap-2"><p className="break-words">{row.className}</p><p>Current Tutors: {initial.map(person => person.name).join(', ') || 'No Tutors assigned'}</p>
        <p>Choose up to 20 existing active Tutors. You cannot add yourself. You can remove your existing assignment.</p></div></AlertDialogDescription>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); void load(1, q); }}>
        <label className="grid min-w-0 flex-1 gap-2"><span className="lms-label">Search Tutors</span><Input ref={searchRef} type="search" maxLength={120} value={q} disabled={blocked} onChange={event => setQ(event.target.value)} /></label><Button type="submit" variant="outline" disabled={blocked || loading}>Search Tutors</Button>
      </form>
      <section aria-label="Eligible Tutors" aria-busy={loading} className="grid gap-3">
        {loading ? <LiveMessage>Loading Tutors…</LiveMessage> : candidates?.status === 'available' ? <>
          {!candidates.data.data.length && <p>No eligible Tutors match this search.</p>}
          {candidates.data.data.map(person => { const checked = selected.some(item => item.documentId === person.documentId);
            // Self is not knowable from a Tutor reference (documentId and name only); the server refuses a self addition and the form shows that refusal.
            return <Checkbox key={person.documentId} id={`${id}-${person.documentId}`} checked={checked} disabled={blocked || (!checked && selected.length >= 20)} onCheckedChange={value => value ? setSelected([...selected, person]) : remove(person)}><span className="break-words">{person.name}</span></Checkbox>; })}
          <nav aria-label="Tutor candidate pages" className="flex flex-wrap gap-3">{page > 1 && <Button variant="outline" disabled={blocked} onClick={() => void load(page - 1, query)}>Previous Tutors</Button>}{candidates.data.pagination.hasMore && <Button variant="outline" disabled={blocked} onClick={() => void load(page + 1, query)}>Next Tutors</Button>}</nav>
        </> : candidates && (candidates.status === 'refused' || candidates.status === 'expired' ? <LiveMessage urgent>{candidates.status === 'expired' ? 'Your session has ended.' : 'Tutor references are unavailable with your current access.'}</LiveMessage>
          : <StatePanel message="We couldn't load Tutors. Please try again." retryLabel="Retry Tutors" rateLimited={candidates.status === 'rate-limited'} retryAt={candidates.status === 'rate-limited' ? candidates.retryAt : undefined} retry={async () => { await load(page, query); return undefined; }} />)}
      </section>
      <form noValidate className="grid gap-4" onSubmit={event => void submit(event)}>
        <ClassWriteNotice write={write} reload={departure.reload} />
        {(error || write.result?.status === 'invalid') && <Alert ref={summary} tabIndex={-1}><p>Check the highlighted fields.</p><a id={`${id}-reason-error`} className="lms-inline-link" href={`#${id}-reason`}>{error || 'Review your Tutor selection and reason. A selected Tutor may no longer be eligible.'}</a></Alert>}
        <section aria-label="Selected Tutors" className="grid gap-2"><p>{selected.length} of 20 selected</p>{!selected.length ? <p>No Tutors assigned</p> : <ul className="grid gap-2">{selected.map(person => <li key={person.documentId} className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-border p-2"><span className="break-words">{person.name}</span><Button className="min-w-0 max-w-full whitespace-normal break-words" variant="outline" aria-label={`Remove ${person.name}`} disabled={blocked} onClick={() => remove(person)}>Remove {person.name}</Button></li>)}</ul>}</section>
        <p className="break-words">Add: {added.map(person => person.name).join(', ') || 'None'}</p><p className="break-words">Remove: {removed.map(person => person.name).join(', ') || 'None'}</p>
        {ownRemoval && <p>You are removing your own Tutor assignment from this class.</p>}
        <label className="grid gap-2"><span className="lms-label">Reason for Tutor changes</span><Textarea id={`${id}-reason`} value={reason} required maxLength={500} disabled={blocked} aria-invalid={Boolean(error) || write.result?.status === 'invalid' || undefined} aria-describedby={error || write.result?.status === 'invalid' ? `${id}-reason-error` : undefined} onChange={event => setReason(event.target.value)} /></label>
        {canPeople && <Link className="lms-inline-link" href="/admin/people">Review People</Link>}
        <div className="flex flex-wrap gap-3"><Button type="submit" disabled={blocked || loading || candidates?.status !== 'available'}>{write.busy ? 'Saving Tutor assignments…' : 'Save Tutor assignments'}</Button>
          <Button variant="outline" disabled={write.busy || write.uncertain} onClick={() => { setOpen(false); setSelected(initial); setReason(''); setError(''); }}>Keep Tutor assignments</Button></div>
      </form>
    </AlertDialogContent></AlertDialog>{departure.dialog}</div>;
}
