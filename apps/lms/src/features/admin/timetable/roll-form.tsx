'use client';
import { useEffect, useRef, useState } from 'react';
import { RadioGroup as Radio } from 'radix-ui';
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { LiveMessage } from '@/features/shell/states';
import { attendanceStatuses, absenceReasons, type Roll } from '@/features/timetable/timetable-schema';
import { REASON_TEXT, statusText } from '@/features/timetable/timetable-model';
import { usePeopleDeparture } from '../people/reviewed-write';
import { correctSessionRoll, reloadSessionRoll } from './actions';
import type { CorrectionInput } from './schema';
import type { CorrectionResult } from './service';
import { correctionChanges, correctionDraft, learnerName, markText, needsReason, rebaseRollDraft, rollMarks, SELF_ROLL, STALE_ROLL, UNKNOWN_ROLL, type Mark } from './roll-model';
export function AdminRollForm({ initial, selfId, canCorrect }: { initial: Roll; selfId?: string; canCorrect: boolean }) {
  const [base, setBase] = useState(initial), [marks, setMarks] = useState(() => rollMarks(initial));
  const [reason, setReason] = useState(''), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [result, setResult] = useState<CorrectionResult>();
  const [errors, setErrors] = useState<Record<string, string>>({}), [message, setMessage] = useState(''), [request, setRequest] = useState<CorrectionInput>();
  const notice = useRef<HTMLDivElement>(null), dialogNotice = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const changes = correctionChanges(base, marks, selfId);
  const dirty = changes.length > 0 || reason.length > 0;
  const departure = usePeopleDeparture(dirty && result?.status !== 'saved');
  const uncertain = result?.status === 'uncertain' || result?.status === 'rate-limited';
  const conflict = result?.status === 'conflict';
  const locked = busy || uncertain || conflict || ['expired', 'refused', 'not-found'].includes(result?.status ?? '');
  const cancelled = base.session.status === 'CANCELLED';
  const noMembers = !base.entries.length;
  const permitted = base.entries.filter(entry => entry.student.documentId !== selfId);
  const writable = canCorrect && !cancelled && permitted.length > 0 && permitted.length <= 200;
  useEffect(() => { if (message || Object.keys(errors).length) (open ? dialogNotice : notice).current?.focus(); }, [message, errors, open]);
  function update(id: string, next: Partial<Mark>) {
    setMarks(current => { const mark = { ...current[id], ...next }; if (!needsReason(mark.status)) mark.absenceReason = null; return { ...current, [id]: mark }; });
    setErrors({}); setMessage(''); setResult(undefined);
  }
  function markEveryonePresent() {
    for (const entry of permitted) if (marks[entry.student.documentId].status === null) update(entry.student.documentId, { status: 'PRESENT' });
  }
  function review() {
    if (!writable || locked) return;
    const draft = correctionDraft(base, marks, reason, selfId);
    if (!draft.ok) { setErrors(draft.fields); setMessage('Check the highlighted fields.'); return; }
    setErrors({}); setMessage(''); setRequest(draft.input); setOpen(true);
  }
  async function save() {
    if (!request || busy || (locked && !uncertain)) return;
    setBusy(true); setMessage('');
    try {
      const saved = await correctSessionRoll(request); setResult(saved);
      if (saved.status === 'saved') {
        setBase(saved.data); setMarks(rollMarks(saved.data)); setReason(''); setRequest(undefined); departure.allow();
        setOpen(false); setMessage('Roll correction saved.');
      } else if (saved.status === 'conflict') setMessage(saved.code === 'SELF_ADMINISTRATION_REFUSED' ? SELF_ROLL : saved.code === 'ROLL_CLOSED' ? "This session is cancelled. Its roll can't be corrected." : saved.code === 'ROLL_CHANGED' ? STALE_ROLL : 'This correction request was refused. Reload the roll and review your corrections.');
      else if (saved.status === 'uncertain' || saved.status === 'rate-limited') setMessage(UNKNOWN_ROLL);
      else if (saved.status === 'invalid') { setErrors(saved.fields); setMessage('Check the highlighted fields.'); }
      else setMessage(saved.status === 'expired' ? 'Your session has ended. Sign in again before continuing.' : 'You don’t have access to make this correction. Ask the centre to check your access.');
    } catch { setResult({ status: 'uncertain' }); setMessage(UNKNOWN_ROLL); }
    finally { setBusy(false); }
  }
  async function reload() {
    setBusy(true);
    try {
      const latest = await reloadSessionRoll(base.session.documentId);
      if (latest.status === 'available') {
        setMarks(rebaseRollDraft(base, latest.data, marks)); setBase(latest.data); setRequest(undefined); setResult(undefined); setOpen(false);
        setMessage('Latest roll loaded. Your draft is retained. Review every correction against the new roll before saving.');
      } else setMessage('The latest roll is unavailable. Your draft is retained. Retry reloading the roll.');
    } catch { setMessage('The latest roll is unavailable. Your draft is retained. Retry reloading the roll.'); }
    finally { setBusy(false); }
  }
  return <AlertDialog open={open} onOpenChange={value => { if (!busy && !uncertain) setOpen(value); }}><form noValidate aria-label="Admin roll correction" className="grid min-w-0 gap-4 pb-6" onSubmit={event => { event.preventDefault(); review(); }}>
    {cancelled && <p>This session is cancelled. Its roll can&apos;t be corrected.</p>}
    {noMembers && <p>No learners are on this session&apos;s roster.</p>}
    {!canCorrect && <p>You don’t have access to correct this roll.</p>}
    {permitted.length > 200 && <p>This roster exceeds the correction limit. Ask the centre to review it.</p>}
    <div ref={notice} tabIndex={-1}>{!open && message && <LiveMessage urgent={result?.status !== 'saved'}>{message}</LiveMessage>}{!open && Object.entries(errors).map(([key, text]) => <p key={key}><a className="lms-inline-link" href={`#${key}`}>{text}</a></p>)}</div>
    {!open && conflict && <Button type="button" variant="outline" className="w-fit" disabled={busy} onClick={() => void reload()}>Reload roll</Button>}
    {writable && <Button type="button" variant="outline" className="w-fit" disabled={locked} onClick={markEveryonePresent}>Mark everyone present</Button>}
    <ul className="grid min-w-0 gap-3">{base.entries.map(entry => {
      const id = entry.student.documentId, mark = marks[id], own = id === selfId;
      return <li key={id} className="grid min-w-0 gap-3 rounded-lg border border-border bg-surface p-4 wrap-anywhere">
        <p id={`student-${id}`} className="font-medium">{learnerName(entry)}{mark.status === null && ' · Not marked'}</p>
        {own && <p>{SELF_ROLL}</p>}
        <Radio.Root tabIndex={-1} id={`status-${id}`} aria-labelledby={`student-${id}`} aria-invalid={Boolean(errors[`status-${id}`])} value={mark.status ?? ''} disabled={!writable || locked || own} onValueChange={value => update(id, { status: value as Mark['status'] })} className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-4">
          {attendanceStatuses.map(status => <Radio.Item key={status} value={status} className="min-h-11 rounded-lg border border-border px-2 py-2 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground">{statusText(status)}</Radio.Item>)}
        </Radio.Root>
        {errors[`status-${id}`] && <p>{errors[`status-${id}`]}</p>}
        {needsReason(mark.status) && <div className="grid gap-2"><span id={`reason-label-${id}`} className="lms-label">Reason for {learnerName(entry)}</span><NativeSelect id={`reason-${id}`} aria-labelledby={`reason-label-${id}`} aria-invalid={Boolean(errors[`reason-${id}`])} value={mark.absenceReason ?? ''} disabled={!writable || locked || own} onChange={event => update(id, { absenceReason: event.target.value as Mark['absenceReason'] || null })}><option value="">Choose a reason</option>{absenceReasons.map(value => <option key={value} value={value}>{REASON_TEXT[value]}</option>)}</NativeSelect>{errors[`reason-${id}`] && <p>{errors[`reason-${id}`]}</p>}</div>}
        <div className="grid gap-2"><span id={`note-label-${id}`} className="lms-label">Note for centre staff and Tutors — {learnerName(entry)}</span><Textarea id={`note-${id}`} aria-labelledby={`note-label-${id}`} aria-invalid={Boolean(errors[`note-${id}`])} maxLength={200} value={mark.note} disabled={!writable || locked || own} onChange={event => update(id, { note: event.target.value })} /></div>
      </li>;
    })}</ul>
    {writable && <><div className="grid gap-2"><span id="correction-reason-label" className="lms-label">Reason for correction</span><Textarea id="correction-reason" aria-labelledby="correction-reason-label" aria-describedby="correction-reason-hint" aria-invalid={Boolean(errors['correction-reason'])} value={reason} maxLength={500} disabled={locked} onChange={event => { setReason(event.target.value); setErrors({}); setMessage(''); setResult(undefined); }} /><p id="correction-reason-hint" className="lms-metadata">Explain why the centre is correcting this roll.</p></div>
      <AlertDialogTrigger asChild><Button ref={trigger} type="button" className="w-fit" disabled={locked || !changes.length} onClick={event => { event.preventDefault(); review(); }}>Review roll correction</Button></AlertDialogTrigger></>}
    <AlertDialogContent className="max-h-[85dvh] overflow-y-auto wrap-anywhere" onCloseAutoFocus={event => { event.preventDefault(); if (message) notice.current?.focus(); else trigger.current?.focus(); }}>
      <AlertDialogTitle>Review roll correction</AlertDialogTitle><AlertDialogDescription>Review the changed learners and administrative reason before saving the whole roll. Notes remain with centre staff and Tutors.</AlertDialogDescription>
      <ul className="grid gap-3">{changes.map(change => <li key={change.id}><p className="font-medium">{change.name}</p><p>Before: {markText(change.before)}. After: {markText(change.after)}.</p>{change.before.note !== change.after.note && <p>Staff note: {change.before.note || 'None'} → {change.after.note || 'None'}</p>}</li>)}</ul>
      <p>Reason for correction: {reason}</p>
      <div ref={dialogNotice} tabIndex={-1}>{message && <LiveMessage urgent>{message}</LiveMessage>}{Object.entries(errors).map(([key, text]) => <p key={key}>{text}</p>)}</div>
      {conflict && <Button type="button" variant="outline" disabled={busy} onClick={() => void reload()}>Reload roll</Button>}
      <div className="flex flex-wrap gap-3"><AlertDialogCancel asChild><Button type="button" variant="outline" disabled={busy || uncertain}>Keep editing roll</Button></AlertDialogCancel><Button type="button" disabled={busy || (locked && !uncertain)} onClick={() => void save()}>{busy ? 'Saving roll correction…' : uncertain ? 'Retry same request' : 'Save roll correction'}</Button></div>
    </AlertDialogContent>
  </form>{departure.dialog}</AlertDialog>;
}
