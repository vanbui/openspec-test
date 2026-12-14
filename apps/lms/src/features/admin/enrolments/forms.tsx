'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type ReactNode } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { LiveMessage } from '@/features/shell/states';
import { centreDateText } from '@/lib/format';
import { approveEnrolment, recordFamilyContact, rejectEnrolment, placeEnrolment, bookTrial, completeTrial, withdrawEnrolment, reenrolEnrolment, transferEnrolment, sendPasswordSetup } from './actions';
import { centreInstant, conflictCopy, contactChannelLabels, UNCERTAIN } from './model';
import { lifecycleActions, lifecycleClassChoices, lifecycleCopy, trialChoices, canRecordAttendance, passwordOutcomeCopy } from './lifecycle';
import type { LifecycleKind, LifecycleOptions, AdminEnrolmentDetail, ClassOption, PendingContact, WaitlistReferences } from './schema';
import type { WriteResult } from './service';

type Body = Record<string, string | undefined>;
type Send = (input: unknown) => Promise<WriteResult>;
type Notice = { message: string; recovery: 'reload' | 'home' | 'contact' | 'retry' | 'none' };

/**
 * One reviewed write: the request identity belongs to the exact body sent. Resending that body (an unknown outcome)
 * reuses it, so the server replays rather than repeats; any changed body is a new request.
 */
function useReviewedWrite(send: Send, onSaved: (result: Extract<WriteResult, { status: 'saved' | 'password-saved' }>) => void) {
  const last = useRef<{ key: string; requestId: string } | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice>();
  async function submit(body: Body) {
    const key = JSON.stringify(body);
    const requestId = last.current?.key === key ? last.current.requestId : crypto.randomUUID();
    last.current = { key, requestId };
    setBusy(true); setNotice(undefined); setFields({});
    try {
      const result = await send({ ...body, requestId });
      if (result.status === 'saved' || result.status === 'password-saved') { last.current = undefined; onSaved(result); return; }
      if (result.status === 'invalid') { setFields(result.fields); setNotice({ message: 'Check the highlighted fields.', recovery: 'none' }); return; }
      if (result.status === 'conflict') { last.current = undefined; setNotice(conflictCopy(result.code)); return; }
      if (result.status === 'uncertain' || result.status === 'rate-limited') { setNotice({ message: UNCERTAIN, recovery: 'retry' }); return; }
      if (result.status === 'expired') { window.location.assign('/sign-in'); return; }
      last.current = undefined;
      setNotice({ message: result.status === 'not-found' ? 'We couldn’t find this enrolment.' : 'You don’t have access to make this change. Ask the centre to check your access.', recovery: 'none' });
    } catch { setNotice({ message: UNCERTAIN, recovery: 'retry' }); }
    finally { setBusy(false); }
  }
  return { busy, fields, notice, submit, retry: () => last.current && submit(JSON.parse(last.current.key) as Body) };
}

function ReasonField({ id, value, onChange, error }: { id: string; value: string; onChange: (value: string) => void; error?: string }) {
  return <div className="grid gap-2">
    <Label htmlFor={id}>Reason for the family</Label>
    <p id={`${id}-hint`} className="lms-metadata">Keep this clear and suitable to read to the family.</p>
    <Textarea id={id} name="reason" value={value} maxLength={2000} rows={4} aria-invalid={error ? true : undefined}
      aria-describedby={`${id}-hint ${id}-count${error ? ` ${id}-error` : ''}`} onChange={event => onChange(event.target.value)} />
    <p id={`${id}-count`} className="lms-metadata">{value.trim().length} of 500 characters</p>
    {error && <p id={`${id}-error`} className="text-destructive">{error}</p>}
  </div>;
}

function NoticeBlock({ notice, onRetry, busy }: { notice?: Notice; onRetry: () => void; busy: boolean }) {
  if (!notice) return null;
  return <div className="grid gap-2 rounded-md border border-destructive-border bg-destructive-subtle p-4 text-foreground">
    <LiveMessage urgent>{notice.message}</LiveMessage>
    {notice.recovery === 'retry' && <Button variant="outline" disabled={busy} onClick={onRetry}>Retry this change</Button>}
    {notice.recovery === 'reload' && <Button variant="outline" onClick={() => window.location.reload()}>Reload enrolment</Button>}
    {notice.recovery === 'home' && <Link className="lms-inline-link" href="/dashboard">Return to Admin Home</Link>}
    {notice.recovery === 'contact' && <a className="lms-inline-link" href="#family-contact">Review outstanding contact</a>}
  </div>;
}

function Dialog({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: ReactNode; children: ReactNode }) {
  return <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <AlertDialogTitle className="lms-section-title">{title}</AlertDialogTitle>
      <AlertDialogDescription asChild><div className="grid gap-2">{description}</div></AlertDialogDescription>
      {children}
    </AlertDialogContent>
  </AlertDialog>;
}

const classLabel = (option: ClassOption) => `${option.className} · ${option.campus.name} · ${option.subjectLevel.name} · ${option.academicPeriod.name}`;

/** UI-SPEC confirmation form contract: approve or reject a pending Applicant. Submit closes only on server success. */
export function DecisionControls({ enrolment, learner, classes, references, canApprove, canReject }: {
  enrolment: Pick<AdminEnrolmentDetail, 'documentId' | 'updatedAt' | 'campus' | 'academicPeriod' | 'subjectLevel'>; learner: string;
  classes: ClassOption[] | 'unavailable'; references: WaitlistReferences | 'unavailable'; canApprove: boolean; canReject: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<'approve' | 'reject'>();
  const [saved, setSaved] = useState<string>();
  const [destination, setDestination] = useState<'CLASS' | 'WAITLIST' | ''>('');
  const [classId, setClassId] = useState('');
  const [periodId, setPeriodId] = useState(enrolment.academicPeriod?.documentId ?? '');
  const [levelId, setLevelId] = useState(enrolment.subjectLevel?.documentId ?? '');
  const [reason, setReason] = useState('');
  const ids = useId();
  const done = (message: string) => (result: Extract<WriteResult, { status: 'saved' | 'password-saved' }>) => { setOpen(undefined); setSaved(result.status === 'saved' && result.data.passwordSetup ? `${message} ${passwordOutcomeCopy(result.data.passwordSetup)}` : message); setReason(''); setDestination(''); setClassId(''); router.refresh(); };
  const approve = useReviewedWrite(approveEnrolment, done('Enrolment approved.'));
  const reject = useReviewedWrite(rejectEnrolment, done('Enrolment rejected.'));
  const refs = references === 'unavailable' ? undefined : references;
  const waitlistReady = Boolean(enrolment.campus && refs?.academicPeriods.length && refs.subjectLevels.length);
  const choices = classes === 'unavailable' ? [] : classes;
  const chosen = choices.find(option => option.documentId === classId);
  const reviewed = { enrolmentId: enrolment.documentId, expectedUpdatedAt: enrolment.updatedAt };
  const busy = approve.busy || reject.busy;
  const keep = () => <Button variant="outline" disabled={busy} onClick={() => setOpen(undefined)}>Keep enrolment unchanged</Button>;
  return <div className="grid gap-3">
    <LiveMessage className="lms-metadata">{saved ?? ''}</LiveMessage>
    <div className="flex flex-wrap gap-3">
      {canApprove && <Button onClick={() => setOpen('approve')}>Review approval</Button>}
      {canReject && <Button variant="outline" onClick={() => setOpen('reject')}>Reject enrolment</Button>}
    </div>
    <Dialog open={open === 'approve'} onOpenChange={next => !busy && setOpen(next ? 'approve' : undefined)} title="Approve enrolment" description={<>
      <p>{learner}</p>
      <p>{destination === 'WAITLIST' ? 'This creates the learner’s account and family links without class access.' : 'This creates the learner’s account and family links. Class placement gives access to this class.'}</p>
    </>}>
      <form className="grid gap-4" noValidate onSubmit={event => { event.preventDefault(); void approve.submit({ ...reviewed, destination: destination || undefined, classId: destination === 'CLASS' ? classId || undefined : undefined,
        academicPeriodId: destination === 'WAITLIST' ? periodId || undefined : undefined, subjectLevelId: destination === 'WAITLIST' ? levelId || undefined : undefined, reason }); }}>
        <NoticeBlock notice={approve.notice} busy={busy} onRetry={() => void approve.retry()} />
        <fieldset className="grid gap-2" aria-describedby={approve.fields.destination ? `${ids}-destination-error` : undefined}>
          <legend className="lms-label">Destination</legend>
          <RadioGroup value={destination} onValueChange={value => setDestination(value as 'CLASS' | 'WAITLIST')} disabled={busy}>
            <RadioGroupItem id={`${ids}-class`} value="CLASS" disabled={!choices.length}>Class</RadioGroupItem>
            <RadioGroupItem id={`${ids}-waitlist`} value="WAITLIST" disabled={!waitlistReady}>Waitlist</RadioGroupItem>
          </RadioGroup>
          {!choices.length && <p className="lms-metadata">{classes === 'unavailable' ? 'Class choices are unavailable. Ask the centre to check your access.' : 'No eligible classes are available. Ask the centre to check the setup.'}</p>}
          {!waitlistReady && <p className="lms-metadata">{references === 'unavailable' ? 'Term and subject level choices are unavailable. Ask the centre to check your access.' : 'No eligible academic periods or subject levels are available. Ask the centre to check the setup.'}</p>}
          {approve.fields.destination && <p id={`${ids}-destination-error`} className="text-destructive">{destination === 'WAITLIST' ? 'Choose an academic period and a subject level.' : 'Choose a destination.'}</p>}
        </fieldset>
        {destination === 'CLASS' && <div className="grid gap-2">
          <Label htmlFor={`${ids}-class-id`}>Class</Label>
          <NativeSelect id={`${ids}-class-id`} value={classId} disabled={busy} aria-invalid={approve.fields.classId ? true : undefined} onChange={event => setClassId(event.target.value)}>
            <option value="">Choose a class</option>
            {choices.map(option => <option key={option.documentId} value={option.documentId}>{classLabel(option)}</option>)}
          </NativeSelect>
          {chosen && <p className="lms-metadata">{classLabel(chosen)}</p>}
          {approve.fields.classId && <p className="text-destructive">{approve.fields.classId}</p>}
        </div>}
        {destination === 'WAITLIST' && refs && <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2"><Label htmlFor={`${ids}-period`}>Academic period</Label>
            <NativeSelect id={`${ids}-period`} value={periodId} disabled={busy} aria-invalid={approve.fields.destination && !periodId ? true : undefined} onChange={event => setPeriodId(event.target.value)}>
              <option value="">Choose an academic period</option>{refs.academicPeriods.map(item => <option key={item.documentId} value={item.documentId}>{item.name}</option>)}</NativeSelect></div>
          <div className="grid gap-2"><Label htmlFor={`${ids}-level`}>Subject level</Label>
            <NativeSelect id={`${ids}-level`} value={levelId} disabled={busy} aria-invalid={approve.fields.destination && !levelId ? true : undefined} onChange={event => setLevelId(event.target.value)}>
              <option value="">Choose a subject level</option>{refs.subjectLevels.map(item => <option key={item.documentId} value={item.documentId}>{item.name}</option>)}</NativeSelect></div>
        </div>}
        <ReasonField id={`${ids}-approve-reason`} value={reason} onChange={setReason} error={approve.fields.reason} />
        <LiveMessage className="sr-only">{approve.busy ? 'Saving enrolment change…' : ''}</LiveMessage>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy || !destination}>{approve.busy ? 'Saving enrolment change…' : destination === 'WAITLIST' ? 'Approve onto waitlist' : 'Approve into class'}</Button>
          {keep()}
        </div>
        {!destination && <p className="lms-metadata">Choose a destination to continue.</p>}
      </form>
    </Dialog>
    <Dialog open={open === 'reject'} onOpenChange={next => !busy && setOpen(next ? 'reject' : undefined)} title="Reject enrolment" description={<>
      <p>{learner}</p>
      <p>The application will be rejected. No learner account or class place will be created. Tell the family the reason after saving.</p>
    </>}>
      <form className="grid gap-4" noValidate onSubmit={event => { event.preventDefault(); void reject.submit({ ...reviewed, reason }); }}>
        <NoticeBlock notice={reject.notice} busy={busy} onRetry={() => void reject.retry()} />
        <ReasonField id={`${ids}-reject-reason`} value={reason} onChange={setReason} error={reject.fields.reason} />
        <LiveMessage className="sr-only">{reject.busy ? 'Saving enrolment change…' : ''}</LiveMessage>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy}>{reject.busy ? 'Saving enrolment change…' : 'Reject enrolment'}</Button>
          {keep()}
        </div>
      </form>
    </Dialog>
  </div>;
}

/** "Record family contact" for one decision; no-answer stays outstanding through "Keep contact outstanding". */
export function ContactControl({ enrolment, contact }: { enrolment: Pick<AdminEnrolmentDetail, 'documentId' | 'updatedAt'>; contact: PendingContact }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<'PHONE' | 'IN_PERSON' | 'EMAIL' | ''>('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [outcome, setOutcome] = useState('');
  const [reference, setReference] = useState('');
  const [saved, setSaved] = useState(false);
  const ids = useId();
  const form = useReviewedWrite(recordFamilyContact, () => { setOpen(false); setSaved(true); router.refresh(); });
  // The form takes minutes; contact in the decision's own minute is recorded at the decision instant, never before it.
  const entered = centreInstant(date, time);
  const decided = Date.parse(contact.createdAt);
  const contactedAt = entered && Date.parse(entered) < decided && decided - Date.parse(entered) < 60_000 ? new Date(decided).toISOString() : entered;
  const tooEarlyOrLate = contactedAt !== undefined && (Date.parse(contactedAt) < decided || Date.parse(contactedAt) > Date.now());
  const timeError = form.fields.contactedAt || tooEarlyOrLate ? 'Choose a contact time on or after the decision and no later than now.' : undefined;
  return <div className="grid gap-2">
    <LiveMessage className="lms-metadata">{saved ? 'Family contact recorded.' : ''}</LiveMessage>
    <div><Button variant="outline" onClick={() => setOpen(true)}>Record family contact</Button></div>
    <Dialog open={open} onOpenChange={next => !form.busy && setOpen(next)} title="Record family contact" description={<>
      <p>{contact.summary}</p>
      <p>Contact: {[contact.recipient.name, contact.recipient.phone, contact.recipient.email].filter(Boolean).join(' · ')}</p>
      <p>The family has been told this decision.</p>
    </>}>
      <form className="grid gap-4" noValidate onSubmit={event => {
        event.preventDefault();
        if (tooEarlyOrLate) return;
        void form.submit({ enrolmentId: enrolment.documentId, expectedUpdatedAt: enrolment.updatedAt, decisionEventId: contact.decisionEventId,
          channel: channel || undefined, contactedAt, outcome, sendReference: channel === 'EMAIL' ? reference : undefined });
      }}>
        <NoticeBlock notice={form.notice} busy={form.busy} onRetry={() => void form.retry()} />
        <fieldset className="grid gap-2">
          <legend className="lms-label">Channel</legend>
          <RadioGroup value={channel} onValueChange={value => setChannel(value as 'PHONE' | 'IN_PERSON' | 'EMAIL')} disabled={form.busy}>
            {(['PHONE', 'IN_PERSON', 'EMAIL'] as const).map(value => <RadioGroupItem key={value} id={`${ids}-${value}`} value={value}>{contactChannelLabels[value]}</RadioGroupItem>)}
          </RadioGroup>
          {form.fields.channel && <p className="text-destructive">Choose how you contacted the family.</p>}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2"><Label htmlFor={`${ids}-date`}>Contact date</Label>
            <Input id={`${ids}-date`} type="date" value={date} disabled={form.busy} aria-invalid={timeError ? true : undefined} onChange={event => setDate(event.target.value)} /></div>
          <div className="grid gap-2"><Label htmlFor={`${ids}-time`}>Contact time</Label>
            <Input id={`${ids}-time`} type="time" value={time} disabled={form.busy} aria-invalid={timeError ? true : undefined} onChange={event => setTime(event.target.value)} /></div>
        </div>
        {timeError && <p className="text-destructive">{timeError}</p>}
        <div className="grid gap-2">
          <Label htmlFor={`${ids}-outcome`}>Outcome</Label>
          <p id={`${ids}-outcome-hint`} className="lms-metadata">Record what you successfully told the family.</p>
          <Textarea id={`${ids}-outcome`} value={outcome} rows={3} disabled={form.busy} aria-describedby={`${ids}-outcome-hint`} aria-invalid={form.fields.outcome ? true : undefined} onChange={event => setOutcome(event.target.value)} />
          {form.fields.outcome && <p className="text-destructive">{form.fields.outcome}</p>}
        </div>
        {channel === 'EMAIL' && <div className="grid gap-2">
          <Label htmlFor={`${ids}-reference`}>Successful send reference</Label>
          <p id={`${ids}-reference-hint`} className="lms-metadata">Use the reference for a completed decision email. A queued or simulated send does not count.</p>
          <Input id={`${ids}-reference`} value={reference} maxLength={120} disabled={form.busy} aria-describedby={`${ids}-reference-hint`} aria-invalid={form.fields.sendReference ? true : undefined} onChange={event => setReference(event.target.value)} />
          {form.fields.sendReference && <p className="text-destructive">{form.fields.sendReference}</p>}
        </div>}
        <LiveMessage className="sr-only">{form.busy ? 'Recording family contact…' : ''}</LiveMessage>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={form.busy}>{form.busy ? 'Recording family contact…' : 'Record successful contact'}</Button>
          <Button variant="outline" disabled={form.busy} onClick={() => setOpen(false)}>Keep contact outstanding</Button>
        </div>
      </form>
    </Dialog>
  </div>;
}

const lifecycleSend: Record<LifecycleKind, Send> = { place: placeEnrolment, bookTrial, completeTrial, withdraw: withdrawEnrolment,
  reenrol: reenrolEnrolment, transfer: transferEnrolment, passwordSetup: sendPasswordSetup };

/** One explicit confirmation, with no local access/membership changes. Strapi validates the reviewed destination. */
function LifecycleControl({ kind, enrolment, options }: { kind: LifecycleKind; enrolment: AdminEnrolmentDetail; options: LifecycleOptions }) {
  const router = useRouter();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [choice, setChoice] = useState('');
  const [outcome, setOutcome] = useState('');
  const [saved, setSaved] = useState('');
  const [successor, setSuccessor] = useState<string>();
  const copy = lifecycleCopy[kind];
  const form = useReviewedWrite(lifecycleSend[kind], result => {
    setOpen(false);
    setSaved(result.status === 'password-saved' ? passwordOutcomeCopy(result.data.passwordSetup) : copy.saved);
    if (result.status === 'saved' && result.data.successor) {
      setSuccessor(result.data.successor.documentId);
      router.push(`/admin/enrolments/${result.data.successor.documentId}`);
    }
    router.refresh();
  });
  const classes = lifecycleClassChoices(kind, enrolment, options.targets === 'unavailable' ? [] : options.targets);
  const sessions = trialChoices(enrolment, options.targets === 'unavailable' ? [] : options.targets, options.sessions === 'unavailable' ? [] : options.sessions);
  const needsClass = ['place', 'transfer', 'reenrol'].includes(kind);
  const needsSession = kind === 'bookTrial';
  const unavailable = (needsClass || needsSession) && options.targets === 'unavailable' || needsSession && options.sessions === 'unavailable';
  const empty = needsClass && !classes.length || needsSession && !sessions.length;
  const attendanceReady = canRecordAttendance(enrolment, options.sessions === 'unavailable' ? [] : options.sessions);
  const selected = classes.find(cls => cls.documentId === choice);
  return <div className="grid gap-2">
    <LiveMessage>{saved}</LiveMessage>
    {successor && <Link className="lms-inline-link" href={`/admin/enrolments/${successor}`}>Successor enrolment for {enrolment.firstName} {enrolment.lastName}</Link>}
    <div><Button variant={kind === 'place' || kind === 'completeTrial' ? 'default' : 'outline'} disabled={Boolean(unavailable || empty)} onClick={() => setOpen(true)}>{copy.title}</Button></div>
    {unavailable && <p className="lms-metadata">Class or timetable choices are unavailable. Ask the centre to check your access.</p>}
    {!unavailable && empty && <p className="lms-metadata">No eligible {needsSession ? 'future scheduled sessions in this date range' : 'classes'} are available. Ask the centre to check the setup.</p>}
    <Dialog open={open} onOpenChange={next => !form.busy && setOpen(next)} title={copy.title} description={<>
      <p>{enrolment.firstName} {enrolment.lastName}</p><p>{copy.consequence}</p>
      {kind === 'passwordSetup' && <p>Recipient: {enrolment.contactEmail}</p>}
      {kind === 'transfer' && <p>From: {enrolment.lmsClass?.name} · {enrolment.campus?.name} · {enrolment.academicPeriod?.name}</p>}
      {selected && <p>{kind === 'transfer' ? 'To: ' : ''}{classLabel(selected)}</p>}
      {selected && kind === 'place' && <p>{enrolment.firstName} {enrolment.lastName} will gain access to {selected.className} in {selected.academicPeriod.name}.</p>}
    </>}>
      <form className="grid gap-4" noValidate onSubmit={event => {
        event.preventDefault();
        void form.submit({ enrolmentId: enrolment.documentId, expectedUpdatedAt: enrolment.updatedAt,
          ...(kind === 'passwordSetup' ? {} : { reason }), ...(needsClass ? { [kind === 'place' ? 'classId' : 'targetClassId']: choice || undefined } : {}),
          ...(needsSession ? { sessionId: choice || undefined } : {}), ...(kind === 'completeTrial' ? { outcome: outcome || undefined } : {}) });
      }}>
        <NoticeBlock notice={form.notice} busy={form.busy} onRetry={() => void form.retry()} />
        {needsClass && <div className="grid gap-2"><Label htmlFor={`${ids}-class`}>{kind === 'place' ? 'Class' : 'Target class'}</Label>
          <NativeSelect id={`${ids}-class`} value={choice} disabled={form.busy} onChange={event => setChoice(event.target.value)}>
            <option value="">Choose a class</option>{classes.map(cls => <option key={cls.documentId} value={cls.documentId}>{classLabel(cls)}</option>)}
          </NativeSelect>
          {kind === 'reenrol' && <p className="lms-metadata">Choose a later academic period. The centre checks term order when you save.</p>}
        </div>}
        {needsSession && <div className="grid gap-2"><Label htmlFor={`${ids}-session`}>Trial session</Label>
          <NativeSelect id={`${ids}-session`} value={choice} disabled={form.busy} onChange={event => setChoice(event.target.value)}>
            <option value="">Choose a session</option>{sessions.map(session => <option key={session.documentId} value={session.documentId}>{session.class.name} · {session.campus?.name} · {centreDateText(session.startsAt)} – {centreDateText(session.endsAt)}</option>)}
          </NativeSelect></div>}
        {kind === 'completeTrial' && <fieldset className="grid gap-2"><legend className="lms-label">Outcome</legend>
          <RadioGroup value={outcome} onValueChange={setOutcome} disabled={form.busy}>
            <RadioGroupItem id={`${ids}-attended`} value="ATTENDED" disabled={!attendanceReady}>Attended</RadioGroupItem>
            <RadioGroupItem id={`${ids}-no-show`} value="NO_SHOW" disabled={!attendanceReady}>Did not attend</RadioGroupItem>
            <RadioGroupItem id={`${ids}-cancelled`} value="CANCELLED">Cancelled</RadioGroupItem>
          </RadioGroup>
          {!attendanceReady && <p>Record attendance after the trial has ended.</p>}
          {options.sessions === 'unavailable' && <p>Trial session details are unavailable. Ask the centre to check your timetable access.</p>}
        </fieldset>}
        {kind !== 'passwordSetup' && <ReasonField id={`${ids}-reason`} value={reason} onChange={setReason} error={form.fields.reason} />}
        {Object.entries(form.fields).filter(([field]) => field !== 'reason').map(([field, message]) => <p key={field} className="text-destructive">{message}</p>)}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant={kind === 'withdraw' ? 'outline' : 'default'} className={kind === 'withdraw' ? 'border-destructive-border bg-destructive-subtle text-destructive' : undefined} disabled={form.busy || form.notice?.recovery === 'reload' || ((needsClass || needsSession) && !choice) || (kind === 'completeTrial' && (!outcome || outcome !== 'CANCELLED' && !attendanceReady))}>
            {form.busy ? kind === 'passwordSetup' ? 'Sending password setup…' : 'Saving enrolment change…' : copy.title}</Button>
          <Button variant="outline" disabled={form.busy} onClick={() => setOpen(false)}>{kind === 'passwordSetup' ? 'Keep setup unchanged' : 'Keep enrolment unchanged'}</Button>
        </div>
      </form>
    </Dialog>
  </div>;
}
export function LifecycleControls({ enrolment, options, can }: { enrolment: AdminEnrolmentDetail; options: LifecycleOptions; can: Partial<Record<LifecycleKind, boolean>> }) {
  return <div className="grid gap-4">{lifecycleActions(enrolment).filter(kind => can[kind]).map(kind => <LifecycleControl key={kind} kind={kind} enrolment={enrolment} options={options} />)}</div>;
}
