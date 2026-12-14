'use client';
import { createContext, useContext, useId, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { LiveMessage } from '@/features/shell/states';
import { Textarea } from '@/components/ui/textarea';
import type { AdminClass, Reference } from '../classes/schema';
import type { AdminSession, TimetableWrite } from './schema';
import type { WriteResult } from './service';
import { generateSessions, cancelSession, moveSession, bookMakeUp, readGenerationClass, reloadReviewedSession } from './actions';
import { confirmationCopy, confirmationFields, fieldLabels, initialValues, proposedDates, timetableDraft } from './form-model';
import { centreDate } from '@/features/classes/class-schedule';
import { timeRange, place } from '@/features/timetable/timetable-model';
const operations = { generate: generateSessions, cancel: cancelSession, move: moveSession, 'make-up': bookMakeUp };
export function SessionConfirmation({ kind, session, classes, campuses, periods, sessions, initialOpen = false, hideTrigger = false, onDialogClose }: { initialOpen?: boolean; hideTrigger?: boolean; onDialogClose?: () => void; kind: TimetableWrite; session?: AdminSession; classes: Reference[] | 'unavailable'; campuses: Reference[] | 'unavailable'; periods: Reference[] | 'unavailable'; sessions: AdminSession[] }) {
  const router = useRouter(), id = useId(), notice = useRef<HTMLDivElement>(null), selection = useRef(0);
  const [reviewed, setReviewed] = useState(session);
  const [open, setOpen] = useState(initialOpen), [row, setRow] = useState<AdminClass>(), [selected, setSelected] = useState('');
  const [values, setValues] = useState(() => initialValues(session)), [result, setResult] = useState<WriteResult>(), [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [preview, setPreview] = useState(false);
  const retained = useRef<unknown>(undefined);
  const copy = confirmationCopy[kind], target = kind === 'generate' ? row : reviewed;
  const uncertain = result?.status === 'uncertain', stale = result?.status === 'conflict', saved = result?.status === 'saved';
  const blocked = busy || uncertain || stale || saved || ['refused', 'expired', 'not-found'].includes(result?.status ?? '');
  const allErrors = { ...errors, ...(result?.status === 'invalid' ? result.fields : {}) };
  async function choose(classId: string) {
    const token = ++selection.current; setSelected(classId); setRow(undefined); setPreview(false); setBusy(true);
    try { const loaded = await readGenerationClass(classId); if (token !== selection.current) return; if (loaded.status === 'available') { setRow(loaded.data); setErrors({}); } else setErrors({ classId: 'Class details are unavailable. Choose the class again.' }); }
    catch { if (token === selection.current) setErrors({ classId: 'Class details are unavailable. Choose the class again.' }); }
    finally { if (token === selection.current) setBusy(false); }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (!target || busy || (blocked && !uncertain)) return;
    if (!uncertain) {
      const parsed = timetableDraft(kind, values, target, crypto.randomUUID());
      if (!parsed.success) { setErrors(Object.fromEntries(parsed.error.issues.map(issue => [issue.path.join('.') || 'form', issue.message]))); requestAnimationFrame(() => notice.current?.focus()); return; }
      retained.current = parsed.data;
    }
    setBusy(true);
    try { const response = await operations[kind](retained.current); setResult(response); setErrors({}); if (response.status === 'saved') router.refresh(); }
    catch { setResult({ status: 'uncertain' }); }
    finally { setBusy(false); requestAnimationFrame(() => notice.current?.focus()); }
  }
  async function reload() {
    setBusy(true);
    try {
      const fresh = kind === 'generate' ? await readGenerationClass(selected) : reviewed ? await reloadReviewedSession({ sessionId: reviewed.documentId, classId: reviewed.class.documentId, date: centreDate(new Date(reviewed.startsAt)) }) : undefined;
      router.refresh();
      if (fresh?.status === 'available') {
        if ('className' in fresh.data) setRow(fresh.data); else setReviewed(fresh.data);
        retained.current = undefined; setResult(undefined); setPreview(false);
      } else setErrors({ form: 'Timetable is unavailable. Try again.' });
    } catch { setErrors({ form: 'Timetable is unavailable. Try again.' }); } finally { setBusy(false); }
  }
  const dates = preview && row ? proposedDates(row, periods === 'unavailable' ? undefined : periods.find(period => period.documentId === row.academicPeriod.documentId), Number(values.weekday), values.startTime, sessions) : [];
  return <AlertDialog open={open} onOpenChange={value => { if (!busy && !uncertain) { if (value) { setReviewed(session); if (saved) { setResult(undefined); setValues(initialValues(session)); retained.current = undefined; if (kind === 'generate' && selected) void choose(selected); } } setOpen(value); if (!value) onDialogClose?.(); } }} >{!hideTrigger && <AlertDialogTrigger asChild><Button variant="outline">{copy.title}</Button></AlertDialogTrigger>}
    <AlertDialogContent className="max-h-[90dvh] overflow-y-auto"><AlertDialogTitle className="lms-section-title">{copy.title}</AlertDialogTitle><AlertDialogDescription>{copy.description}</AlertDialogDescription>
      {reviewed && <p className="break-words">{kind === 'move' ? 'Before: ' : 'Source session: '}{reviewed.class.name} · {new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', dateStyle: 'medium' }).format(new Date(reviewed.startsAt))} · {timeRange(reviewed)} · {place(reviewed).text}</p>}
      <p className="lms-metadata">All dates and times are in Australia/Sydney.</p>{kind === 'generate' && <p className="lms-metadata">Weekday: 1 is Monday, 7 is Sunday.</p>}
      <div ref={notice} tabIndex={-1} className="break-words">
        {Object.entries(allErrors).map(([field, error]) => <p key={field}><a className="lms-inline-link" href={`#${id}-${field}`}>{error}</a></p>)}
        {uncertain && <LiveMessage>We couldn't confirm whether the timetable was saved. Retry the same request.</LiveMessage>}
        {stale && <><p>This timetable changed while you were editing. Reload it and check the dates before trying again.</p><Button type="button" onClick={() => { void reload(); }}>Reload timetable</Button><p>Your draft is kept. Review the refreshed timetable before confirming again.</p></>}
        {result && ['refused', 'expired', 'not-found', 'rate-limited'].includes(result.status) && <p>The timetable could not be saved. Check your access and reload the timetable.</p>}
        {saved && <LiveMessage>{'createdIds' in result.data ? `${result.data.createdIds.length} sessions created. ${result.data.skipped} already scheduled.` : copy.success}</LiveMessage>}
      </div>
      <form aria-label={copy.title} noValidate onSubmit={event => void submit(event)} className="grid min-w-0 gap-4">
        <fieldset disabled={blocked} className="grid min-w-0 gap-4">
          {kind === 'generate' && <><label className="grid gap-2" htmlFor={`${id}-classId`}><span id={`${id}-classId-label`} className="lms-label">Class</span><NativeSelect id={`${id}-classId`} aria-labelledby={`${id}-classId-label`} value={selected} disabled={classes === 'unavailable'} onChange={event => void choose(event.target.value)}><option value="">Choose class</option>{classes !== 'unavailable' && classes.map(item => <option key={item.documentId} value={item.documentId}>{item.name}</option>)}</NativeSelect></label>{row && <p>Academic period: {row.academicPeriod.name}</p>}{classes === 'unavailable' && <p>Class choices are unavailable.</p>}</>}
          {confirmationFields(kind).map(field => <label key={field} className="grid min-w-0 gap-2" htmlFor={`${id}-${field}`}><span id={`${id}-${field}-label`} className="lms-label">{fieldLabels[field]}</span>
            {field === 'campusId' ? <NativeSelect id={`${id}-${field}`} aria-labelledby={`${id}-${field}-label`} value={values[field]} disabled={campuses === 'unavailable'} onChange={event => setValues(current => ({ ...current, [field]: event.target.value }))}><option value="">Choose campus</option>{campuses !== 'unavailable' && campuses.map(item => <option key={item.documentId} value={item.documentId}>{item.name}</option>)}</NativeSelect>
              : field === 'reason' || field === 'changeNote' ? <Textarea id={`${id}-${field}`} aria-labelledby={`${id}-${field}-label`} value={values[field]} maxLength={field === 'reason' ? 500 : 200} aria-invalid={Boolean(allErrors[field])} aria-describedby={`${id}-${field}-hint`} onChange={event => setValues(current => ({ ...current, [field]: event.target.value }))} />
              : <Input id={`${id}-${field}`} aria-labelledby={`${id}-${field}-label`} value={values[field]} type={field === 'date' ? 'date' : field === 'startTime' || field === 'endTime' ? 'time' : field === 'weekday' || field === 'durationMinutes' ? 'number' : field === 'onlineLink' ? 'url' : 'text'} min={field === 'weekday' || field === 'durationMinutes' ? 1 : undefined} max={field === 'weekday' ? 7 : field === 'durationMinutes' ? 480 : undefined} maxLength={field === 'room' ? 100 : field === 'onlineLink' ? 2048 : undefined} aria-invalid={Boolean(allErrors[field])} onChange={event => setValues(current => ({ ...current, [field]: event.target.value }))} />}
            {field === 'reason' || field === 'changeNote' ? <span id={`${id}-${field}-hint`} className="lms-metadata">{field === 'reason' ? 'Recorded in the administrative history.' : 'Shown to the class.'}</span> : null}
          </label>)}
          {kind === 'move' && <p>After: {values.date} · {values.startTime}–{values.endTime} · {values.room || values.onlineLink}</p>}
          {kind === 'generate' && <><Button type="button" variant="outline" disabled={!row} onClick={() => setPreview(true)}>Preview dates</Button>{preview && <><p>Proposed dates — checked again when created</p><ul>{dates.map(date => <li key={date.startsAt}>{date.date} · {values.startTime}{date.duplicate ? ' · Already scheduled' : ''}</li>)}</ul>{!dates.length && <p>No proposed dates. Dates are checked against the academic period when sessions are created.</p>}</>}</>}
        </fieldset>
        <div className="flex flex-wrap gap-3">{!saved && <Button type="submit" disabled={busy || !target || (blocked && !uncertain)}>{busy ? 'Saving timetable…' : uncertain ? 'Retry same request' : copy.submit}</Button>}<AlertDialogCancel asChild><Button variant="outline" disabled={busy || uncertain}>{copy.exit}</Button></AlertDialogCancel></div>
      </form>
    </AlertDialogContent>
  </AlertDialog>;
}

type Selection = { kind: TimetableWrite; session?: AdminSession };
const ConfirmationContext = createContext<((selection: Selection) => void) | undefined>(undefined);
/** The reviewed snapshot outlives a row moving out of the loaded week or losing its scheduled actions. */
export function TimetableConfirmations({ classes, campuses, periods, sessions, children }: { classes: Reference[] | 'unavailable'; campuses: Reference[] | 'unavailable'; periods: Reference[] | 'unavailable'; sessions: AdminSession[]; children: ReactNode }) {
  const [active, setActive] = useState<Selection>();
  return <ConfirmationContext.Provider value={setActive}>{children}{active && <SessionConfirmation key={`${active.kind}-${active.session?.documentId ?? 'class'}`} {...active} classes={classes} campuses={campuses} periods={periods} sessions={sessions} initialOpen hideTrigger onDialogClose={() => setActive(undefined)} />}</ConfirmationContext.Provider>;
}
export function SessionAction({ kind, session }: Selection) {
  const select = useContext(ConfirmationContext);
  return <Button variant="outline" onClick={() => select?.({ kind, session })}>{confirmationCopy[kind].title}</Button>;
}
