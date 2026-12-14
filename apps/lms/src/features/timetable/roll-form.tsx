'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { LiveMessage } from '@/features/shell/states';
import { cn } from '@/lib/utils';
import { saveSessionRoll } from './roll-actions';
import { REASON_TEXT, clockText, statusText } from './timetable-model';
import { absenceReasons, attendanceStatuses, type Roll } from './timetable-schema';

type Status = (typeof attendanceStatuses)[number];
type Reason = (typeof absenceReasons)[number];
type Mark = { status: Status | null; absenceReason: Reason | null; note: string };
const needsReason = (status: Status | null) => status === 'ABSENT' || status === 'EXCUSED';
const fromRoll = (roll: Roll): Record<string, Mark> => Object.fromEntries(roll.entries.map(entry => [entry.student.documentId, {
  status: entry.attendance?.status ?? null, absenceReason: entry.attendance?.absenceReason ?? null, note: entry.attendance?.note ?? '' }]));
const same = (a: Mark, b: Mark) => a.status === b.status && a.absenceReason === b.absenceReason && a.note.trim() === b.note.trim();
const name = (entry: Roll['entries'][number]) => entry.student.displayName?.trim() || 'Student name unavailable';

/**
 * The Tutor roll (SCH-04; UI19-05, UI19-06): one row per Student, four choices each, one save for the whole roll.
 * Nothing is saved until "Save roll"; leaving with changes asks first; a stale roll is never overwritten.
 */
export function RollForm({ initial }: { initial: Roll }) {
  const [base, setBase] = useState(initial);
  const [marks, setMarks] = useState(() => fromRoll(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState<'conflict' | 'closed' | 'failed' | ''>('');
  const [leaving, setLeaving] = useState<string | null>(null);
  const leaveAuthorized = useRef(false);
  const saved = useMemo(() => fromRoll(base), [base]);
  const changed = base.entries.filter(entry => !same(marks[entry.student.documentId], saved[entry.student.documentId])).map(entry => entry.student.documentId);
  const dirty = changed.length > 0;
  const open = base.rollOpen;

  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => { if (!leaveAuthorized.current) { event.preventDefault(); event.returnValue = ''; } };
    const click = (event: MouseEvent) => {
      if (leaveAuthorized.current || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') as HTMLAnchorElement | null : null;
      if (!link || link.target === '_blank') return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;
      event.preventDefault(); event.stopPropagation();
      setLeaving(url.href);
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', click, true); };
  }, [dirty]);

  const update = (studentId: string, next: Partial<Mark>) => {
    setMarks(current => {
      const mark = { ...current[studentId], ...next };
      if (!needsReason(mark.status)) mark.absenceReason = null;
      return { ...current, [studentId]: mark };
    });
    setErrors(current => { const { [studentId]: _removed, ...rest } = current; return rest; });
    setNotice('');
  };
  const markEveryonePresent = () => {
    setMarks(current => Object.fromEntries(Object.entries(current).map(([id, mark]) => [id, mark.status === null ? { ...mark, status: 'PRESENT' as const } : mark])));
    setErrors({}); setNotice('');
  };

  async function save() {
    if (!dirty || busy || !open) return;
    const invalid = Object.fromEntries(changed.filter(id => needsReason(marks[id].status) && !marks[id].absenceReason).map(id => [id, 'Choose a reason.']));
    if (Object.keys(invalid).length) {
      setErrors(invalid);
      window.setTimeout(() => document.getElementById(`reason-${Object.keys(invalid)[0]}`)?.focus(), 0);
      return;
    }
    const entries = changed.filter(id => marks[id].status !== null).map(id => ({ studentId: id, status: marks[id].status as Status,
      absenceReason: marks[id].absenceReason, note: marks[id].note.trim() || null }));
    if (!entries.length) return;
    setBusy(true); setProblem(''); setNotice('');
    try {
      const result = await saveSessionRoll({ sessionId: base.session.documentId, expectedUpdatedAt: base.updatedAt, entries });
      if (result.status === 'available') {
        // Unsaved rows that were cleared back to "Not marked" keep their local state; everything sent is now the baseline.
        setBase(result.data); setMarks(current => ({ ...current, ...fromRoll(result.data) }));
        setNotice(`Roll saved ${result.data.updatedAt ? clockText(result.data.updatedAt) : ''}.`.replace(' .', '.'));
        return;
      }
      setProblem(result.status === 'conflict' ? 'conflict' : result.status === 'closed' ? 'closed' : 'failed');
    } catch { setProblem('failed'); } finally { setBusy(false); }
  }

  return <AlertDialog open={leaving !== null} onOpenChange={value => { if (!value) setLeaving(null); }}>
    <form noValidate className="grid min-w-0 gap-4 pb-24 sm:pb-0" aria-label="Roll" onSubmit={event => { event.preventDefault(); void save(); }}>
      {!open && <p className="rounded-lg border border-border bg-surface-muted p-4">The roll for this session is closed.</p>}
      {problem === 'conflict' && <div className="grid gap-2 rounded-lg border border-warning-border bg-warning-subtle p-4">
        <LiveMessage urgent>Someone else changed this roll. Reload to see their changes.</LiveMessage>
        <Button variant="outline" className="w-fit" onClick={() => { leaveAuthorized.current = true; window.location.reload(); }}>Reload roll</Button></div>}
      {problem === 'closed' && <LiveMessage urgent className="rounded-lg border border-warning-border bg-warning-subtle p-4">The roll for this session is closed. Your changes weren't saved.</LiveMessage>}
      {problem === 'failed' && <LiveMessage urgent className="rounded-lg border border-warning-border bg-warning-subtle p-4">The roll wasn't saved. Check your connection and try again.</LiveMessage>}
      <ul className="grid min-w-0 gap-3">{base.entries.map(entry => {
        const id = entry.student.documentId, mark = marks[id], error = errors[id];
        return <li key={id} className="grid min-w-0 gap-3 rounded-lg border border-border bg-surface p-4">
          <p id={`student-${id}`} className="font-medium wrap-anywhere">{name(entry)}{mark.status === null && <span className="lms-metadata font-normal"> · Not marked</span>}</p>
          <RadioGroupPrimitive.Root aria-labelledby={`student-${id}`} orientation="horizontal" disabled={!open} value={mark.status ?? ''}
            onValueChange={value => update(id, { status: value as Status })} className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-4">
            {attendanceStatuses.map(status => <RadioGroupPrimitive.Item key={status} value={status}
              className={cn('inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border px-2 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
                mark.status === status ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface text-foreground hover:bg-surface-hover')}>
              {mark.status === status && <Check className="lms-icon" aria-hidden="true" />}{statusText(status)}</RadioGroupPrimitive.Item>)}
          </RadioGroupPrimitive.Root>
          {needsReason(mark.status) && <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <label htmlFor={`reason-${id}`} className="font-medium">Reason</label>
              <NativeSelect id={`reason-${id}`} required disabled={!open} value={mark.absenceReason ?? ''} aria-invalid={error ? true : undefined}
                aria-describedby={error ? `reason-${id}-error` : undefined} onChange={event => update(id, { absenceReason: (event.target.value || null) as Reason | null })}>
                <option value="">Choose a reason</option>
                {absenceReasons.map(reason => <option key={reason} value={reason}>{REASON_TEXT[reason]}</option>)}
              </NativeSelect>
              {error && <p id={`reason-${id}-error`} className="lms-field-error">{error}</p>}
            </div>
            <div className="grid gap-1">
              <label htmlFor={`note-${id}`} className="font-medium">Note for Tutors <span className="lms-field-optional">(optional)</span></label>
              <Input id={`note-${id}`} maxLength={200} disabled={!open} value={mark.note} onChange={event => update(id, { note: event.target.value })} />
            </div>
          </div>}
        </li>;
      })}</ul>
      {open && <div className="fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center gap-3 border-t border-border bg-background p-4 sm:static sm:border-0 sm:bg-transparent sm:p-0">
        <Button variant="outline" onClick={markEveryonePresent} disabled={busy || base.entries.every(entry => marks[entry.student.documentId].status !== null)}>Mark everyone present</Button>
        <Button type="submit" disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save roll'}</Button>
        <LiveMessage className="lms-metadata">{notice}</LiveMessage>
      </div>}
    </form>
    <AlertDialogContent>
      <AlertDialogTitle className="lms-section-title">Leave without saving the roll?</AlertDialogTitle>
      <AlertDialogDescription>Your changes to this roll haven't been saved.</AlertDialogDescription>
      <div className="flex flex-wrap gap-3"><AlertDialogCancel asChild><Button variant="outline">Stay on the roll</Button></AlertDialogCancel>
        <AlertDialogAction asChild><Button onClick={() => { leaveAuthorized.current = true; if (leaving) window.location.assign(leaving); }}>Leave without saving</Button></AlertDialogAction></div>
    </AlertDialogContent>
  </AlertDialog>;
}
