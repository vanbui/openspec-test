'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, FileText, Plus, Send, Trash2 } from 'lucide-react';
import { Card, PageHeader } from '@/components/kit/page';
import { ClassDot } from '@/components/kit/lms';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Fieldset, Input, RadioCards, Select } from '@/components/ui/field';
import { Sheet } from '@/components/ui/overlay';
import { PRIVACY_VERSION, PrivacyNotice } from '@/components/family/privacy-notice';
import { relationshipLabel } from '@/components/family/child-context';
import { submitEnrolment } from '@/lib/actions';
import { consentKinds, isPast } from '@/lib/domain';
import { fmtLong, TODAY, TODAY_KEY } from '@/lib/format';
import { cn } from '@/lib/cn';
import { mutate, useDB } from '@/lib/store';
import { usePageTitle } from '@/lib/use-title';
import type { ConsentKind, GuardianLink } from '@/lib/types';

/*
  Enrolment as four short steps with a review, instead of one long page:
  1 Your details, 2 Children, 3 Consents (all off until ticked, with the
  privacy notice in a side sheet), 4 Review. Each step checks itself on
  Continue, with an error summary that links to each field. The draft is
  kept for this browser tab, so reading the privacy notice as a page or
  reloading loses nothing.
*/

type Relationship = GuardianLink['relationship'];
type ChildDraft = {
  key: string;
  firstName: string;
  lastName: string;
  dob: string;
  yearLevel: string;
  school: string;
  subjects: string[];
  ownEmail: string;
};
type Draft = {
  guardian: { firstName: string; lastName: string; email: string; phone: string; relationship: Relationship };
  campusId: string;
  children: ChildDraft[];
  consents: ConsentKind[];
  privacy: boolean;
};
type Done = { reference: string; email: string; names: string[] };
type Errors = { id: string; message: string }[];

const STEPS = ['Your details', 'Children', 'Consents', 'Review'] as const;
const STORE_KEY = 'lms-enrol-draft';
const MAX_CHILDREN = 6;

let keySeq = 0;
const newChild = (lastName = ''): ChildDraft => ({
  key: `child-${Date.now().toString(36)}-${keySeq++}`,
  firstName: '',
  lastName,
  dob: '',
  yearLevel: '',
  school: '',
  subjects: [],
  ownEmail: '',
});

const emptyDraft = (campusId: string): Draft => ({
  guardian: { firstName: '', lastName: '', email: '', phone: '', relationship: 'PARENT' },
  campusId,
  children: [newChild()],
  consents: [],
  privacy: false,
});

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const digits = (v: string) => v.replace(/[^\d]/g, '').length;
const yearsOld = (dob: string) => {
  const b = new Date(`${dob}T00:00:00Z`);
  const t = new Date(`${TODAY_KEY}T00:00:00Z`);
  let y = t.getUTCFullYear() - b.getUTCFullYear();
  if (t.getUTCMonth() < b.getUTCMonth() || (t.getUTCMonth() === b.getUTCMonth() && t.getUTCDate() < b.getUTCDate())) y -= 1;
  return y;
};
const childName = (c: ChildDraft, i: number) => c.firstName.trim() || `child ${i + 1}`;
const listNames = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

function validate(step: number, d: Draft): Errors {
  const e: Errors = [];
  if (step === 0) {
    const g = d.guardian;
    if (!g.firstName.trim()) e.push({ id: 'g-first', message: 'Enter your first name.' });
    if (!g.lastName.trim()) e.push({ id: 'g-last', message: 'Enter your last name.' });
    if (!g.email.trim()) e.push({ id: 'g-email', message: 'Enter your email.' });
    else if (!isEmail(g.email)) e.push({ id: 'g-email', message: 'Enter an email like name@example.com.' });
    if (g.phone.trim() && (digits(g.phone) < 8 || digits(g.phone) > 15))
      e.push({ id: 'g-phone', message: 'Enter a phone number with 8 to 15 digits, or leave it blank.' });
    if (!d.campusId) e.push({ id: 'g-campus', message: 'Choose a campus.' });
  }
  if (step === 1) {
    d.children.forEach((c, i) => {
      const n = i + 1;
      if (!c.firstName.trim()) e.push({ id: `c${n}-first`, message: `Enter a first name for child ${n}.` });
      if (!c.lastName.trim()) e.push({ id: `c${n}-last`, message: `Enter a last name for ${childName(c, i)}.` });
      if (!c.dob) e.push({ id: `c${n}-dob`, message: `Enter a date of birth for ${childName(c, i)}.` });
      else if (c.dob > TODAY_KEY) e.push({ id: `c${n}-dob`, message: 'A date of birth can’t be in the future.' });
      else if (yearsOld(c.dob) < 4 || yearsOld(c.dob) > 18)
        e.push({ id: `c${n}-dob`, message: 'Check the date of birth: the centre teaches children aged 4 to 18.' });
      if (!c.yearLevel) e.push({ id: `c${n}-year`, message: `Choose a year level for ${childName(c, i)}.` });
      if (c.ownEmail.trim() && !isEmail(c.ownEmail))
        e.push({ id: `c${n}-email`, message: 'Enter an email like name@example.com, or leave it blank.' });
    });
  }
  if (step === 2) {
    if (!d.privacy) e.push({ id: 'privacy', message: 'Confirm you have read the privacy notice.' });
  }
  return e;
}

export default function EnrolPage() {
  usePageTitle('Enrol');
  const db = useDB();
  const campuses = db.campuses;
  const [draft, setDraft] = React.useState<Draft>(() => emptyDraft(campuses.length === 1 ? campuses[0].id : ''));
  const [step, setStep] = React.useState(0);
  const [shown, setShown] = React.useState<boolean[]>([false, false, false, false]);
  const [done, setDone] = React.useState<Done | null>(null);
  const [sheet, setSheet] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [restored, setRestored] = React.useState(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const summary = React.useRef<HTMLDivElement>(null);
  const addButton = React.useRef<HTMLButtonElement>(null);
  const focusAfter = React.useRef<string | null>(null);
  const lastShown = React.useRef<{ step: number; done: boolean }>({ step: 0, done: false });

  // Restore this tab's draft (for example after reading the privacy notice as a page)
  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { draft: Draft; step: number };
        if (saved?.draft?.children?.length) {
          setDraft(saved.draft);
          setStep(Math.min(3, Math.max(0, saved.step ?? 0)));
        }
      }
    } catch {
      /* storage blocked: start fresh */
    }
    setRestored(true);
  }, []);

  // Save only once the stored draft has been read back, so a fresh form never overwrites it
  React.useEffect(() => {
    if (!restored || done) return;
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ draft, step }));
    } catch {
      /* ignore */
    }
  }, [draft, step, done, restored]);

  const dirty =
    !done &&
    !!(draft.guardian.firstName || draft.guardian.lastName || draft.guardian.email || draft.children.some((c) => c.firstName || c.dob));
  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Move focus to the heading whenever the step (or the confirmation) changes, never on first load
  React.useEffect(() => {
    const now = { step, done: !!done };
    if (now.step === lastShown.current.step && now.done === lastShown.current.done) return;
    lastShown.current = now;
    heading.current?.focus();
  }, [step, done]);

  React.useEffect(() => {
    if (focusAfter.current) {
      document.getElementById(focusAfter.current)?.focus();
      focusAfter.current = null;
    }
  });

  const errors = shown[step] ? validate(step, draft) : [];
  const errorFor = (id: string) => errors.find((e) => e.id === id)?.message;

  const setG = (patch: Partial<Draft['guardian']>) => setDraft((d) => ({ ...d, guardian: { ...d.guardian, ...patch } }));
  const setChild = (key: string, patch: Partial<ChildDraft>) =>
    setDraft((d) => ({ ...d, children: d.children.map((c) => (c.key === key ? { ...c, ...patch } : c)) }));

  const go = (to: number) => {
    setStep(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const next = () => {
    const errs = validate(step, draft);
    if (errs.length) {
      setShown((s) => s.map((v, i) => (i === step ? true : v)));
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    go(step + 1);
  };

  const send = () => {
    for (let s = 0; s < 3; s++) {
      if (validate(s, draft).length) {
        setShown((x) => x.map((v, i) => (i === s ? true : v)));
        go(s);
        return;
      }
    }
    setSending(true);
    // A short pause so "Sending…" reads as it would against a real server
    window.setTimeout(() => finishSend(), 450);
  };

  const finishSend = () => {
    const g = draft.guardian;
    let reference = '';
    mutate((d) => {
      reference = submitEnrolment(d, {
        campusId: draft.campusId,
        guardian: {
          firstName: g.firstName.trim(),
          lastName: g.lastName.trim(),
          email: g.email.trim(),
          phone: g.phone.trim(),
          relationship: g.relationship,
        },
        children: draft.children.map((c) => ({
          firstName: c.firstName.trim(),
          lastName: c.lastName.trim(),
          dob: c.dob,
          yearLevel: Number(c.yearLevel),
          school: c.school.trim(),
          subjects: c.subjects,
          ownEmail: c.ownEmail.trim() || undefined,
        })),
        consents: draft.consents,
      }).reference;
    });
    try {
      sessionStorage.removeItem(STORE_KEY);
    } catch {
      /* ignore */
    }
    setSending(false);
    setDone({ reference, email: g.email.trim(), names: draft.children.map((c) => c.firstName.trim()) });
  };

  const restart = () => {
    setDraft(emptyDraft(campuses.length === 1 ? campuses[0].id : ''));
    setShown([false, false, false, false]);
    setDone(null);
    setStep(0);
  };

  const addChild = () => {
    const n = draft.children.length + 1;
    setDraft((d) => ({ ...d, children: [...d.children, newChild(d.guardian.lastName.trim())] }));
    focusAfter.current = `c${n}-first`;
  };
  const removeChild = (key: string) => {
    setDraft((d) => ({ ...d, children: d.children.filter((c) => c.key !== key) }));
    requestAnimationFrame(() => addButton.current?.focus());
  };

  const campus = campuses.find((c) => c.id === draft.campusId);
  const campusClasses = db.classes.filter((c) => c.campusId === draft.campusId && !isPast(c));
  const subjects = [...new Set(db.subjectLevels.map((s) => s.subject))];

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-24 pt-8 sm:px-6 lg:pt-12">
      <PageHeader
        eyebrow="Enrolment · about 5 minutes"
        title="Enrol at the learning centre"
        description="Tell us about you and your children. The centre reviews every enrolment and emails sign-in details once it is approved."
      />

      {done ? (
        <Confirmation done={done} heading={heading} onRestart={restart} />
      ) : (
        <>
          <Steps step={step} onGo={go} />

          <Card as="section" aria-labelledby="step-title" className="mt-6 p-5 sm:p-6">
            <p className="font-mono text-xs text-muted">
              Step {step + 1} of {STEPS.length}
            </p>
            <h2
              id="step-title"
              ref={heading}
              tabIndex={-1}
              className="mt-1 font-serif text-2xl font-medium tracking-tight text-ink focus:outline-none"
            >
              {['Your details', 'Your children', 'Consents', 'Check and send'][step]}
            </h2>
            {step < 3 ? <p className="mt-1 text-sm text-muted">Every field is needed unless it says Optional.</p> : null}

            {errors.length ? <ErrorSummary errors={errors} innerRef={summary} /> : null}

            <div className="mt-6">
              {step === 0 ? (
                <div className="flex flex-col gap-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <TextField id="g-first" label="First name" autoComplete="given-name" value={draft.guardian.firstName} onChange={(v) => setG({ firstName: v })} error={errorFor('g-first')} />
                    <TextField id="g-last" label="Last name" autoComplete="family-name" value={draft.guardian.lastName} onChange={(v) => setG({ lastName: v })} error={errorFor('g-last')} />
                  </div>
                  <TextField
                    id="g-email"
                    label="Email"
                    type="email"
                    autoComplete="email"
                    hint="The centre sends sign-in details here."
                    value={draft.guardian.email}
                    onChange={(v) => setG({ email: v })}
                    error={errorFor('g-email')}
                  />
                  <TextField
                    id="g-phone"
                    label="Phone"
                    type="tel"
                    autoComplete="tel"
                    optional
                    value={draft.guardian.phone}
                    onChange={(v) => setG({ phone: v })}
                    error={errorFor('g-phone')}
                  />
                  <Fieldset legend="Your relationship to the children">
                    <RadioCards<Relationship>
                      ariaLabel="Your relationship to the children"
                      value={draft.guardian.relationship}
                      onValueChange={(v) => setG({ relationship: v })}
                      columns={3}
                      options={(['PARENT', 'GUARDIAN', 'CARER'] as Relationship[]).map((r) => ({ value: r, label: relationshipLabel[r] }))}
                    />
                  </Fieldset>
                  <Field id="g-campus" label="Campus" hint="Where your children will have their classes." error={errorFor('g-campus')}>
                    {(f) => (
                      <Select
                        {...f}
                        value={draft.campusId}
                        onValueChange={(v) => setDraft((d) => ({ ...d, campusId: v }))}
                        options={campuses.map((c) => ({ value: c.id, label: c.name }))}
                        placeholder="Choose a campus"
                        className="pointer-coarse:h-11"
                      />
                    )}
                  </Field>
                  {campus ? (
                    <div className="rounded-xl border border-line bg-paper p-4">
                      <p className="text-sm font-medium text-ink">Classes at {campus.name} this term</p>
                      <p className="mt-0.5 text-xs text-muted">For reference: the centre places each child in a class after reviewing your enrolment.</p>
                      {campusClasses.length ? (
                        <ul className="mt-3 flex flex-col gap-1.5">
                          {campusClasses.map((c) => (
                            <li key={c.id} className="flex flex-wrap items-center gap-x-2 text-sm text-ink">
                              <span className="inline-flex items-center gap-1.5">
                                <ClassDot hue={c.hue} />
                                {c.name}
                              </span>
                              <span className="text-xs text-muted">{c.schedule}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm text-ink-2">No open classes are listed yet. You can still enrol and the centre will place your children.</p>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {step === 1 ? (
                <div className="flex flex-col gap-5">
                  {draft.children.map((c, i) => {
                    const n = i + 1;
                    return (
                      <fieldset key={c.key} className="min-w-0 rounded-2xl border border-line p-4 sm:p-5">
                        <legend className="px-1.5 font-mono text-xs text-muted">
                          Child {n}
                          {c.firstName.trim() ? `: ${c.firstName.trim()}` : ''}
                        </legend>
                        <div className="flex flex-col gap-5">
                          <div className="grid gap-5 sm:grid-cols-2">
                            <TextField id={`c${n}-first`} label="First name" value={c.firstName} onChange={(v) => setChild(c.key, { firstName: v })} error={errorFor(`c${n}-first`)} />
                            <TextField id={`c${n}-last`} label="Last name" value={c.lastName} onChange={(v) => setChild(c.key, { lastName: v })} error={errorFor(`c${n}-last`)} />
                          </div>
                          <div className="grid gap-5 sm:grid-cols-2">
                            <TextField
                              id={`c${n}-dob`}
                              label="Date of birth"
                              type="date"
                              max={TODAY_KEY}
                              value={c.dob}
                              onChange={(v) => setChild(c.key, { dob: v })}
                              error={errorFor(`c${n}-dob`)}
                            />
                            <Field id={`c${n}-year`} label="Year level" hint="This year, at school." error={errorFor(`c${n}-year`)}>
                              {(f) => (
                                <Select
                                  {...f}
                                  value={c.yearLevel}
                                  onValueChange={(v) => setChild(c.key, { yearLevel: v })}
                                  options={Array.from({ length: 12 }, (_, y) => ({ value: String(y + 1), label: `Year ${y + 1}` }))}
                                  placeholder="Choose a year level"
                                  className="pointer-coarse:h-11"
                                />
                              )}
                            </Field>
                          </div>
                          <TextField id={`c${n}-school`} label="School" optional value={c.school} onChange={(v) => setChild(c.key, { school: v })} />
                          <Fieldset legend={<>Subjects <span className="ml-1 font-normal text-muted">Optional</span></>} hint="What you would like help with.">
                            <div className="flex flex-wrap gap-x-5 gap-y-2">
                              {subjects.map((s) => (
                                <Checkbox
                                  key={s}
                                  id={`c${n}-subject-${s.toLowerCase()}`}
                                  label={s}
                                  checked={c.subjects.includes(s)}
                                  onCheckedChange={(v) =>
                                    setChild(c.key, { subjects: v ? [...c.subjects, s] : c.subjects.filter((x) => x !== s) })
                                  }
                                />
                              ))}
                            </div>
                          </Fieldset>
                          <TextField
                            id={`c${n}-email`}
                            label={`${c.firstName.trim() ? `${c.firstName.trim()}’s` : 'Child’s'} own email`}
                            type="email"
                            optional
                            hint={`Leave blank if ${c.firstName.trim() || 'your child'} doesn’t have one. If given, it becomes their sign-in.`}
                            value={c.ownEmail}
                            onChange={(v) => setChild(c.key, { ownEmail: v })}
                            error={errorFor(`c${n}-email`)}
                          />
                          {draft.children.length > 1 ? (
                            <div>
                              <Button variant="danger-outline" size="sm" onClick={() => removeChild(c.key)}>
                                <Trash2 aria-hidden="true" />
                                Remove {c.firstName.trim() || `child ${n}`}
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </fieldset>
                    );
                  })}
                  <div className="flex flex-wrap items-center gap-3">
                    <Button ref={addButton} onClick={addChild} disabled={draft.children.length >= MAX_CHILDREN}>
                      <Plus aria-hidden="true" />
                      Add another child
                    </Button>
                    <p className="text-xs text-muted">
                      {draft.children.length >= MAX_CHILDREN ? 'That is the most for one enrolment. ' : ''}
                      Up to {MAX_CHILDREN} children in one enrolment.
                    </p>
                  </div>
                </div>
              ) : null}

              {step === 2 ? (
                <div className="flex flex-col gap-8">
                  <Fieldset
                    legend="What you agree to"
                    hint="Each one is off until you tick it. They apply to every child in this enrolment, and you can change them for each child at any time under My children."
                  >
                    <div className="flex flex-col gap-2">
                      {consentKinds.map((k) => (
                        <div key={k.kind} className="rounded-xl border border-line-strong p-3.5 transition-[border-color] duration-150 has-[[data-state=checked]]:border-accent">
                          <Checkbox
                            id={`consent-${k.kind.toLowerCase()}`}
                            checked={draft.consents.includes(k.kind)}
                            onCheckedChange={(v) =>
                              setDraft((d) => ({
                                ...d,
                                consents: v ? [...d.consents, k.kind] : d.consents.filter((x) => x !== k.kind),
                              }))
                            }
                            label={<span className="font-medium">{k.label}</span>}
                            description={k.body}
                          />
                        </div>
                      ))}
                    </div>
                  </Fieldset>

                  <Fieldset legend="Privacy" error={errorFor('privacy')}>
                    <p className="text-sm text-ink-2">
                      Read how the centre uses and keeps your family’s information before you send the enrolment.
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <Button size="sm" onClick={() => setSheet(true)}>
                        <FileText aria-hidden="true" />
                        Read the privacy notice
                      </Button>
                      <Link href="/enrol/privacy" className="link text-xs">
                        Open it as a page
                      </Link>
                    </div>
                    <div className="mt-2">
                      <Checkbox
                        id="privacy"
                        checked={draft.privacy}
                        onCheckedChange={(v) => setDraft((d) => ({ ...d, privacy: v }))}
                        label="I have read the privacy notice"
                      />
                    </div>
                  </Fieldset>
                </div>
              ) : null}

              {step === 3 ? <Review draft={draft} campusName={campus?.name} onEdit={go} /> : null}
            </div>

            <div className="mt-8 flex flex-wrap-reverse items-center justify-between gap-3 border-t border-line pt-5">
              {step > 0 ? (
                <Button variant="ghost" onClick={() => go(step - 1)}>
                  <ArrowLeft aria-hidden="true" />
                  Back
                </Button>
              ) : (
                <span />
              )}
              {step < 3 ? (
                <Button variant="primary" onClick={next} className="max-sm:flex-1">
                  Continue
                  <ArrowRight aria-hidden="true" />
                </Button>
              ) : (
                <Button variant="primary" onClick={send} disabled={sending} className="max-sm:flex-1">
                  <Send aria-hidden="true" />
                  {sending ? 'Sending…' : 'Send enrolment'}
                </Button>
              )}
            </div>
          </Card>

          <p className="mt-6 text-center text-sm text-muted">
            Already enrolled?{' '}
            <Link href="/sign-in" className="link">
              Sign in
            </Link>
          </p>
        </>
      )}

      <Sheet
        open={sheet}
        onOpenChange={setSheet}
        width="lg"
        title="How we use and keep your family’s information"
        description={`Privacy notice, version ${PRIVACY_VERSION}`}
        footer={
          <Button variant="primary" onClick={() => setSheet(false)}>
            Back to the form
          </Button>
        }
      >
        <PrivacyNotice headingLevel={3} />
      </Sheet>
    </div>
  );
}

/* ---------- Pieces ---------- */

function TextField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  optional,
  type = 'text',
  autoComplete,
  max,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  optional?: boolean;
  type?: string;
  autoComplete?: string;
  max?: string;
}) {
  return (
    <Field id={id} label={label} hint={hint} error={error} optional={optional}>
      {(f) => (
        <Input
          {...f}
          type={type}
          value={value}
          max={max}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          className="pointer-coarse:h-11"
        />
      )}
    </Field>
  );
}

function Steps({ step, onGo }: { step: number; onGo: (i: number) => void }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Enrolment steps">
      {STEPS.map((s, i) => {
        const done = i < step;
        const current = i === step;
        const inner = (
          <>
            <span
              aria-hidden="true"
              className={cn('block h-1 rounded-full transition-colors duration-[250ms]', done ? 'bg-accent' : current ? 'bg-accent/40' : 'bg-line')}
            />
            <span className="mt-2 flex min-w-0 items-start gap-1.5">
              {done ? (
                <Check className="mt-0.5 size-3 shrink-0 text-accent" aria-hidden="true" />
              ) : (
                <span className={cn('font-mono text-[0.6875rem] leading-5', current ? 'text-accent' : 'text-muted')} aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
              )}
              <span className={cn('min-w-0 text-xs leading-5', current ? 'font-medium text-ink' : done ? 'text-ink-2' : 'text-muted')}>{s}</span>
              <span className="sr-only">{done ? ', done' : current ? ', current step' : ', to come'}</span>
            </span>
          </>
        );
        return (
          <li key={s} className="min-w-0" aria-current={current ? 'step' : undefined}>
            {done ? (
              <button
                type="button"
                onClick={() => onGo(i)}
                className="block w-full rounded-md text-left transition-colors duration-150 hover:[&_span]:text-accent"
              >
                {inner}
              </button>
            ) : (
              <div>{inner}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function ErrorSummary({ errors, innerRef }: { errors: Errors; innerRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div
      ref={innerRef}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
      className="mt-5 rounded-xl border border-danger-line bg-danger-bg p-4 focus:outline-2 focus:outline-offset-2 focus:outline-danger-fg"
    >
      <h3 id="error-summary-title" className="flex items-center gap-2 text-sm font-medium text-danger-fg">
        <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
        Check {errors.length === 1 ? 'this detail' : `these ${errors.length} details`}
      </h3>
      <ul className="mt-2 flex flex-col gap-1 pl-6">
        {errors.map((e) => (
          <li key={e.id}>
            <a
              href={`#${e.id}`}
              onClick={(ev) => {
                ev.preventDefault();
                const el = document.getElementById(e.id);
                el?.focus();
                el?.scrollIntoView({ block: 'center' });
              }}
              className="text-sm text-danger-fg underline underline-offset-4"
            >
              {e.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Review({ draft, campusName, onEdit }: { draft: Draft; campusName?: string; onEdit: (step: number) => void }) {
  const g = draft.guardian;
  const block = (title: string, step: number, children: React.ReactNode) => (
    <section aria-label={title} className="rounded-2xl border border-line p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{title}</h3>
        <Button variant="quiet" size="sm" onClick={() => onEdit(step)}>
          Change<span className="sr-only"> {title.toLowerCase()}</span>
        </Button>
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
  const row = (label: string, value: React.ReactNode) => (
    <div className="grid gap-0.5 py-1.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-xs text-muted sm:text-sm">{label}</dt>
      <dd className="text-sm text-ink [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
  const np = <span className="text-muted">Not provided</span>;
  return (
    <div className="flex flex-col gap-4">
      {block(
        'Your details',
        0,
        <dl>
          {row('Name', `${g.firstName} ${g.lastName}`)}
          {row('Email', g.email)}
          {row('Phone', g.phone || np)}
          {row('Relationship', relationshipLabel[g.relationship])}
          {row('Campus', campusName ?? np)}
        </dl>,
      )}
      {block(
        draft.children.length === 1 ? 'Child' : `Children (${draft.children.length})`,
        1,
        <div className="flex flex-col divide-y divide-line">
          {draft.children.map((c) => (
            <dl key={c.key} className="py-2 first:pt-0 last:pb-0">
              <p className="pb-1 text-sm font-medium text-ink">
                {c.firstName} {c.lastName}
              </p>
              {row('Date of birth', c.dob ? fmtLong(`${c.dob}T12:00:00+10:00`) : np)}
              {row('Year level', c.yearLevel ? `Year ${c.yearLevel}` : np)}
              {row('School', c.school || np)}
              {row('Subjects', c.subjects.length ? c.subjects.join(', ') : np)}
              {row('Own email', c.ownEmail || np)}
            </dl>
          ))}
        </div>,
      )}
      {block(
        'Consents',
        2,
        <dl>
          {consentKinds.map((k) => (
            <React.Fragment key={k.kind}>{row(k.label, draft.consents.includes(k.kind) ? 'Given' : 'Not given')}</React.Fragment>
          ))}
          {row('Privacy notice', draft.privacy ? 'Read' : 'Not confirmed')}
        </dl>,
      )}
      <p className="text-sm text-ink-2">
        When you send this, the centre reviews it and emails sign-in details to <span className="font-medium text-ink">{g.email}</span>.
      </p>
    </div>
  );
}

function Confirmation({
  done,
  heading,
  onRestart,
}: {
  done: Done;
  heading: React.RefObject<HTMLHeadingElement | null>;
  onRestart: () => void;
}) {
  const sent = new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Australia/Sydney' })
    .format(TODAY)
    .replace(',', '');
  return (
    <Card as="section" aria-labelledby="done-title" className="p-6 sm:p-8">
      <span className="grid size-11 place-items-center rounded-full bg-success-bg text-success-fg">
        <CheckCircle2 className="size-5" aria-hidden="true" />
      </span>
      <h2 id="done-title" ref={heading} tabIndex={-1} className="mt-4 font-serif text-2xl font-medium tracking-tight text-ink focus:outline-none">
        We have received the enrolment for {listNames(done.names)}
      </h2>
      <p className="mt-2 text-sm text-ink-2">Sent {sent}. Keep your reference in case you need to contact the centre.</p>
      <dl className="mt-5 inline-flex flex-col rounded-xl border border-line bg-paper px-4 py-3">
        <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">Reference</dt>
        <dd className="tabular mt-1 font-mono text-lg font-medium text-ink">{done.reference}</dd>
      </dl>
      <h3 className="mt-7 text-sm font-medium text-ink">What happens next</h3>
      <ol className="mt-3 flex flex-col gap-3">
        {[
          'The centre reviews the enrolment, usually within two school days.',
          `Once it is approved, sign-in details go to ${done.email}.`,
          'The centre places each child in a class and lets you know when the first session is.',
        ].map((t, i) => (
          <li key={i} className="flex items-start gap-3 text-sm text-ink-2">
            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-line-strong font-mono text-[0.6875rem] text-muted">
              {i + 1}
            </span>
            <span className="pt-0.5">{t}</span>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-wrap gap-2">
        <Button asChild variant="primary">
          <Link href="/sign-in">Go to sign in</Link>
        </Button>
        <Button onClick={onRestart}>Enrol another family</Button>
      </div>
    </Card>
  );
}
