'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Field as FormField } from '@/components/form/field';
import { CONSENT_TEXT } from '@/features/family/family-model';
import { UnavailableSection } from '@/features/shell/states';
import { MAX_CHILDREN, consentFieldNames, familyYearLevels } from './enrolment-schema';
import type { CampusOption, ClassOption } from './enrolment-service';
import { childInput, namesText, type FamilyState } from './family-state';

type Action = (previous: FamilyState, formData: FormData) => Promise<FamilyState>;
const notices: Record<'invalid' | 'rate-limited' | 'unavailable', string> = {
  invalid: 'Some details could not be accepted. Check them and try again.',
  'rate-limited': 'Too many attempts. Please try again later.',
  unavailable: 'We could not send your enrolment just now. Your details are still here; please try again.',
};
const GUARDIAN_FIELDS = [
  { name: 'guardianFirstName', label: 'First name', type: 'text', autoComplete: 'given-name', required: true, max: 120 },
  { name: 'guardianLastName', label: 'Last name', type: 'text', autoComplete: 'family-name', required: true, max: 120 },
  { name: 'guardianEmail', label: 'Email', type: 'email', autoComplete: 'email', required: true, max: 254 },
  { name: 'guardianPhone', label: 'Phone', type: 'tel', autoComplete: 'tel', required: false, max: 40 },
] as const;

/** UI20-11: one guardian, one to six children, each with their details and consents, and the privacy notice. */
export function FamilyEnrolmentForm({ action, campuses, classes, classesTruncated = false }: { action: Action; campuses: CampusOption[]; classes: ClassOption[]; classesTruncated?: boolean }) {
  const [state, formAction, pending] = useActionState(action, { status: 'idle' } as FamilyState);
  const values = 'values' in state ? state.values : {};
  const errors = state.status === 'field-errors' ? state.errors ?? {} : {};
  const [count, setCount] = useState('count' in state ? state.count : 1);
  const [keys, setKeys] = useState<number[]>(() => Array.from({ length: 'count' in state ? state.count : 1 }, (_, index) => index));
  const [names, setNames] = useState<Record<number, string>>({});
  const [campus, setCampus] = useState(values.campus ?? '');
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const focusLegend = useRef<number | null>(null);

  useEffect(() => {
    if (state.status === 'field-errors') summaryRef.current?.focus();
    else if (state.status !== 'idle') noticeRef.current?.focus();
  }, [state]);
  useEffect(() => {
    if (focusLegend.current === null) return;
    formRef.current?.querySelector<HTMLElement>(`#child-legend-${focusLegend.current}`)?.focus();
    focusLegend.current = null;
  }, [count]);

  if (state.status === 'submitted') {
    return <div ref={noticeRef} tabIndex={-1} className="lms-enrol-done" role="status">
      <CircleCheck className="lms-state-icon" aria-hidden="true" />
      <h2 className="lms-section-title">We have received the enrolment for {namesText(state.learners)}.</h2>
      <p>The centre will contact you at {state.email}.</p>
      <div className="flex flex-wrap gap-4"><a className="lms-inline-link" href="/enrol">Enrol another family</a><Link className="lms-inline-link" href="/sign-in">Go to sign in</Link></div>
    </div>;
  }

  const required = <span aria-hidden="true"> *</span>;
  const errorEntries = Object.entries(errors);
  const campusClasses = classes.filter(row => row.campusId === campus);
  const add = () => { if (count >= MAX_CHILDREN) return; setKeys(current => [...current, Math.max(-1, ...current) + 1]); setCount(count + 1); };
  const remove = (position: number) => { setKeys(current => current.filter((_, index) => index !== position)); focusLegend.current = Math.max(0, position - 1); setCount(count - 1); };

  return <form ref={formRef} action={formAction} onSubmit={event => {
    // Dispatch directly so React does not reset the form: a refused or failed submit keeps every value as typed.
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }} noValidate className="lms-enrol-form" aria-describedby="enrol-required-note">
    <input type="hidden" name="childCount" value={count} />
    {errorEntries.length > 0 && <div ref={summaryRef} tabIndex={-1}><Alert>
      <CircleAlert className="lms-state-icon" aria-hidden="true" />
      <div className="grid gap-2"><p className="font-medium">Check these details:</p>
        <ul className="grid gap-1">{errorEntries.map(([name, message]) => <li key={name}><a className="lms-inline-link" href={`#enrol-${name}`}>{message}</a></li>)}</ul></div>
    </Alert></div>}
    {state.status === 'invalid' && <div ref={noticeRef} tabIndex={-1}><Alert><CircleAlert className="lms-state-icon" aria-hidden="true" /><p>{notices.invalid}</p></Alert></div>}
    {(state.status === 'rate-limited' || state.status === 'unavailable') && <div ref={noticeRef} tabIndex={-1}><UnavailableSection announce="status" message={notices[state.status]} /></div>}
    <p id="enrol-required-note" className="lms-enrol-note">Fields marked * are required.</p>

    <fieldset disabled={pending} className="lms-enrol-group">
      <legend className="lms-section-title">Your details</legend>
      {GUARDIAN_FIELDS.map(field => <FormField key={field.name} id={`enrol-${field.name}`} label={<>{field.label}{field.required && required}</>} optional={!field.required} error={errors[field.name]}>
        {control => <Input {...control} name={field.name} type={field.type} autoComplete={field.autoComplete} required={field.required} maxLength={field.max} defaultValue={values[field.name] ?? ''} />}
      </FormField>)}
      <FormField id="enrol-guardianRelationship" label={<>Relationship to the children{required}</>} error={errors.guardianRelationship}>
        {control => <NativeSelect {...control} name="guardianRelationship" required defaultValue={values.guardianRelationship ?? 'PARENT'}>
          <option value="PARENT">Parent</option><option value="GUARDIAN">Guardian</option><option value="CARER">Carer</option>
        </NativeSelect>}
      </FormField>
    </fieldset>

    <fieldset disabled={pending} className="lms-enrol-group">
      <legend className="lms-section-title">Campus</legend>
      <FormField id="enrol-campus" label={<>Campus{required}</>} error={errors.campus}>
        {control => <NativeSelect {...control} aria-describedby={control['aria-describedby'] ?? 'enrol-classes'} name="campus" required value={campus} onChange={event => setCampus(event.target.value)}>
          <option value="">Choose a campus</option>
          {campuses.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </NativeSelect>}
      </FormField>
      <div id="enrol-classes" aria-live="polite" className="lms-enrol-classes">
        {!campus ? <p>Choose a campus to see its classes.</p>
          : campusClasses.length === 0 ? <p>This campus has no open classes listed yet. You can still enrol and the centre will place your children.</p>
            : <><p>Classes at this campus. The centre places each child in a class after reviewing your enrolment.</p><ul>{campusClasses.map(row => <li key={row.id}>{row.name}</li>)}</ul></>}
        {campus && classesTruncated && <p>Some classes are not listed here. The centre places each child in a class after reviewing your enrolment.</p>}
      </div>
    </fieldset>

    {keys.map((key, index) => {
      const field = (name: string) => childInput(index, name);
      const first = names[key] ?? values[field('firstName')] ?? '';
      return <fieldset key={key} disabled={pending} className="lms-enrol-group">
        <legend id={`child-legend-${index}`} tabIndex={-1} className="lms-section-title">Child {index + 1}{first.trim() ? `: ${first.trim()}` : ''}</legend>
        <FormField id={`enrol-${field('firstName')}`} label={<>First name{required}</>} error={errors[field('firstName')]}>
          {control => <Input {...control} name={field('firstName')} autoComplete="off" required maxLength={120} defaultValue={values[field('firstName')] ?? ''}
            onBlur={event => setNames(current => ({ ...current, [key]: event.target.value }))} />}
        </FormField>
        <FormField id={`enrol-${field('lastName')}`} label={<>Last name{required}</>} error={errors[field('lastName')]}>
          {control => <Input {...control} name={field('lastName')} autoComplete="off" required maxLength={120} defaultValue={values[field('lastName')] ?? ''} />}
        </FormField>
        <FormField id={`enrol-${field('dateOfBirth')}`} label={<>Date of birth{required}</>} error={errors[field('dateOfBirth')]}>
          {control => <Input {...control} name={field('dateOfBirth')} type="date" required defaultValue={values[field('dateOfBirth')] ?? ''} />}
        </FormField>
        <FormField id={`enrol-${field('yearLevel')}`} label={<>Year level{required}</>} error={errors[field('yearLevel')]}>
          {control => <NativeSelect {...control} name={field('yearLevel')} required defaultValue={values[field('yearLevel')] ?? ''}>
            <option value="">Choose a year level</option>
            {familyYearLevels.map(level => <option key={level} value={level}>{`Year ${level.slice(1)}`}</option>)}
          </NativeSelect>}
        </FormField>
        <FormField id={`enrol-${field('daySchool')}`} label="School" optional error={errors[field('daySchool')]}>
          {control => <Input {...control} name={field('daySchool')} autoComplete="off" maxLength={120} defaultValue={values[field('daySchool')] ?? ''} />}
        </FormField>
        <FormField id={`enrol-${field('email')}`} label="Child's own email" optional hint={`Leave blank if ${first.trim() || 'your child'} doesn't have one.`} error={errors[field('email')]}>
          {control => <Input {...control} name={field('email')} type="email" autoComplete="off" maxLength={254} defaultValue={values[field('email')] ?? ''} />}
        </FormField>
        <div className="grid gap-3">
          <p className="lms-label">Consents</p>
          {consentFieldNames.map(kind => <label key={kind} className="lms-choice-row items-start">
            <input className="lms-native-choice mt-1" type="checkbox" name={field(kind)} defaultChecked={values[field(kind)] === 'on'} />
            <span className="grid gap-1"><span className="font-medium">{CONSENT_TEXT[kind].title}</span><span className="lms-metadata">{CONSENT_TEXT[kind].explain(first.trim() || 'your child')}</span></span>
          </label>)}
        </div>
        {index > 0 && <Button type="button" variant="outline" className="w-fit" onClick={() => remove(index)}>Remove child {index + 1}</Button>}
      </fieldset>;
    })}
    {count < MAX_CHILDREN && <Button type="button" variant="outline" className="w-fit" disabled={pending} onClick={add}>Add another child</Button>}

    <fieldset disabled={pending} className="lms-enrol-group">
      <legend className="lms-section-title">Privacy</legend>
      <p>Read <Link className="lms-inline-link" href="/enrol/privacy" target="_blank">how we use and keep your family&apos;s information (opens in a new tab)</Link>.</p>
      <FormField id="enrol-privacy" label={<>I have read the privacy notice{required}</>} error={errors.privacy}>
        {control => <input {...control} className="lms-native-choice" type="checkbox" name="privacy" required defaultChecked={values.privacy === 'on'} />}
      </FormField>
    </fieldset>
    <Button type="submit" disabled={pending}>{pending ? 'Sending…' : 'Send enrolment'}</Button>
  </form>;
}
