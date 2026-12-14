'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Field as FormField } from '@/components/form/field';
import type { EnrolmentFieldName } from './enrolment-schema';
import type { CampusOption, ClassOption } from './enrolment-service';
import type { EnrolmentState } from './enrolment-state';
import { UnavailableSection } from '@/features/shell/states';

type Action = (previous: EnrolmentState, formData: FormData) => Promise<EnrolmentState>;
type Field = { name: EnrolmentFieldName; label: string; type: 'text' | 'email' | 'tel'; autoComplete: string; required?: boolean; max: number };

const learnerFields: Field[] = [
  { name: 'firstName', label: 'First name', type: 'text', autoComplete: 'given-name', required: true, max: 120 },
  { name: 'lastName', label: 'Last name', type: 'text', autoComplete: 'family-name', required: true, max: 120 },
  { name: 'contactEmail', label: 'Email', type: 'email', autoComplete: 'email', required: true, max: 254 },
  { name: 'contactPhone', label: 'Phone', type: 'tel', autoComplete: 'tel', max: 40 },
];
const guardianFields: Field[] = [
  { name: 'guardianName', label: 'Parent or guardian name', type: 'text', autoComplete: 'off', max: 120 },
  { name: 'guardianEmail', label: 'Parent or guardian email', type: 'email', autoComplete: 'off', max: 254 },
  { name: 'guardianPhone', label: 'Parent or guardian phone', type: 'tel', autoComplete: 'off', max: 40 },
];

const notices: Record<'invalid' | 'rate-limited' | 'unavailable', string> = {
  invalid: 'Some details could not be accepted. Check them and try again.',
  'rate-limited': 'Too many attempts. Please try again later.',
  unavailable: 'We could not send your enrolment just now. Your details are still here; please try again.',
};

export function EnrolmentForm({ action, campuses, classes, classesTruncated = false }: { action: Action; campuses: CampusOption[]; classes: ClassOption[]; classesTruncated?: boolean }) {
  const [state, formAction, pending] = useActionState(action, { status: 'idle' } as EnrolmentState);
  const values = 'values' in state ? state.values : {};
  const errors = state.status === 'field-errors' ? state.errors ?? {} : {};
  const [campus, setCampus] = useState(values.campus ?? '');
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status === 'field-errors') {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    } else if (state.status !== 'idle') {
      noticeRef.current?.focus();
    }
  }, [state]);

  if (state.status === 'submitted') {
    return <div ref={noticeRef} tabIndex={-1} className="lms-enrol-done" role="status">
      <CircleCheck className="lms-state-icon" aria-hidden="true" />
      <h2 className="lms-section-title">{state.learner ? `We have received the enrolment for ${state.learner}` : 'We have received the enrolment'}</h2>
      <p>The learning centre will review it and contact you by email with the next steps.</p>
      <p>Enrolling a brother or sister? Send a separate enrolment for each child. You can use the same email.</p>
      <div className="flex flex-wrap gap-4"><a className="lms-inline-link" href="/enrol">Enrol another child</a><Link className="lms-inline-link" href="/sign-in">Go to sign in</Link></div>
    </div>;
  }

  const campusClasses = classes.filter(row => row.campusId === campus);
  const required = <span aria-hidden="true"> *</span>;
  const input = (field: Field) => <FormField key={field.name} id={`enrol-${field.name}`}
    label={<>{field.label}{field.required && required}</>} optional={!field.required} error={errors[field.name]}>
    {control => <Input {...control} name={field.name} type={field.type} autoComplete={field.autoComplete} required={field.required}
      maxLength={field.max} defaultValue={values[field.name] ?? ''} />}
  </FormField>;

  return <form ref={formRef} action={formAction} onSubmit={event => {
    // Dispatch directly so React does not reset the form: a refused or failed submit keeps every value as typed.
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }} noValidate className="lms-enrol-form" aria-describedby="enrol-required-note">
    {state.status === 'invalid' &&
      <div ref={noticeRef} tabIndex={-1}><Alert>
        <CircleAlert className="lms-state-icon" aria-hidden="true" />
        <p>{notices[state.status]}</p>
      </Alert></div>}
    {(state.status === 'rate-limited' || state.status === 'unavailable') &&
      <div ref={noticeRef} tabIndex={-1}><UnavailableSection announce="status" message={notices[state.status]} /></div>}
    <p id="enrol-required-note" className="lms-enrol-note">Fields marked * are required.</p>
    <fieldset disabled={pending} className="lms-enrol-group">
      <legend className="lms-section-title">Learner</legend>
      {learnerFields.map(input)}
    </fieldset>
    <fieldset disabled={pending} className="lms-enrol-group">
      <legend className="lms-section-title">Parent or guardian</legend>
      {guardianFields.map(input)}
    </fieldset>
    <fieldset disabled={pending} className="lms-enrol-group">
      <legend className="lms-section-title">Campus</legend>
      <FormField id="enrol-campus" label={<>Campus{required}</>} error={errors.campus}>
        {control => <NativeSelect {...control} aria-describedby={control['aria-describedby'] ?? 'enrol-classes'}
          name="campus" required value={campus} onChange={event => setCampus(event.target.value)}>
          <option value="">Choose a campus</option>
          {campuses.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </NativeSelect>}
      </FormField>
      <div id="enrol-classes" aria-live="polite" className="lms-enrol-classes">
        {!campus ? <p>Choose a campus to see its classes.</p>
          : campusClasses.length === 0 ? <p>This campus has no open classes listed yet. You can still enrol and the centre will place you.</p>
            : <><p>Classes at this campus. The centre places you in a class after reviewing your enrolment.</p>
              <ul>{campusClasses.map(row => <li key={row.id}>{row.name}</li>)}</ul></>}
        {campus && classesTruncated && <p>Some classes are not listed here. The centre places you in a class after reviewing your enrolment.</p>}
      </div>
    </fieldset>
    <Button type="submit" disabled={pending}>{pending ? 'Sending…' : 'Send enrolment'}</Button>
  </form>;
}
