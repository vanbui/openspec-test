'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { LiveMessage } from '@/features/shell/states';
import type { Reference } from '../enrolments/schema';
import { saveLearnerProfile } from './actions';
import { profileFields, type PersonDetail, type ProfileFields } from './schema';
import { personHref } from './query';
import { SELF_REFUSAL, usePeopleDeparture, usePeopleWrite, WriteNotice } from './reviewed-write';

export const profileLabels = { contactPhone: 'Contact phone', guardianName: 'Guardian name', guardianEmail: 'Guardian email', guardianPhone: 'Guardian phone', gender: 'Gender',
  dateOfBirth: 'Date of birth', homeAddress: 'Home address', daySchool: 'Day school', daySchoolLevel: 'Year level', campusId: 'Campus' } as const;
const genderLabels = { MALE: 'Male', FEMALE: 'Female', NON_BINARY: 'Non-binary', PREFER_NOT_TO_SAY: 'Prefer not to say' };
export function ProfileForm({ person, back, campuses, self = false }: { person: PersonDetail; back: string; campuses: Reference[] | 'unavailable'; self?: boolean }) {
  const router = useRouter(), ids = useId();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(Object.keys(profileLabels).map(key => [key, person.learnerProfile?.[key as keyof ProfileFields] ?? ''])));
  const [dirty, setDirty] = useState(false), [saved, setSaved] = useState(false), [errors, setErrors] = useState<Record<string, string>>({});
  const summary = useRef<HTMLElement>(null);
  const departure = usePeopleDeparture(dirty && !saved);
  const write = usePeopleWrite(saveLearnerProfile, () => { departure.allow(); setSaved(true); setDirty(false); router.refresh(); });
  const denied = ['refused', 'not-found', 'expired'].includes(write.result?.status ?? '');
  if (denied) return <WriteNotice write={write} profile reload={departure.reload} />;
  if (!person.learnerProfile) return <div><p>This person has no learner profile.</p><Link className="lms-inline-link" href={personHref(person.documentId, back)}>Return to person</Link></div>;
  if (self) return <LiveMessage>{SELF_REFUSAL}</LiveMessage>;
  if (saved) return <div className="grid gap-3"><LiveMessage>Learner profile saved.</LiveMessage><Link className="lms-inline-link" href={personHref(person.documentId, back)}>Return to person</Link></div>;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const profile = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== '' || person.learnerProfile?.[key as keyof ProfileFields] !== undefined));
    const parsed = profileFields.safeParse(profile);
    if (!parsed.success || !Object.keys(profile).length) {
      setErrors(parsed.success ? { form: 'Enter a learner profile field.' } : Object.fromEntries(parsed.error.issues.map(issue => [String(issue.path[0]), issue.code === 'too_big' ? `Use ${'maximum' in issue ? issue.maximum : 500} characters or fewer.` : issue.path[0] === 'guardianEmail' ? 'Enter a valid email address.' : issue.path[0] === 'dateOfBirth' ? 'Enter a valid date.' : 'Check this field.'])));
      requestAnimationFrame(() => summary.current?.focus()); return;
    }
    setErrors({}); await write.submit({ personId: person.documentId, expectedUpdatedAt: person.learnerProfile!.updatedAt, profile: parsed.data });
    requestAnimationFrame(() => summary.current?.focus());
  }
  const allErrors = { ...errors, ...Object.fromEntries(Object.entries(write.fields).map(([key, value]) => [key.replace(/^profile\./, ''), value])) };
  return <><form id={`${ids}-form`} className="grid min-w-0 gap-5" noValidate aria-label="Edit learner profile" onSubmit={event => void submit(event)}>
    <p>{person.displayName}</p><p>Account names, email and sign-in status are managed by the person who manages accounts.</p>
    <p>Guardian contact details do not grant access to the learner&apos;s records.</p><p>Changing this profile does not move an enrolment.</p>
    {Object.keys(allErrors).length > 0 && <Alert tabIndex={-1} ref={summary}><p>Check the highlighted fields.</p><ul>{Object.entries(allErrors).map(([key, error]) => <li key={key}><a href={`#${ids}-${key}`}>{error}</a></li>)}</ul></Alert>}
    <WriteNotice write={write} profile reload={departure.reload} />
    <fieldset disabled={write.busy || write.blocked} className="grid min-w-0 gap-4 sm:grid-cols-2">
      {Object.entries(profileLabels).map(([key, label]) => {
        const field = key as keyof ProfileFields;
        const common = { id: `${ids}-${key}`, name: key, value: values[key], 'aria-invalid': allErrors[key] ? true as const : undefined,
          'aria-describedby': allErrors[key] ? `${ids}-${key}-error` : undefined,
          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setValues(current => ({ ...current, [key]: event.target.value })); setDirty(true); } };
        return <label key={key} className="grid min-w-0 gap-2"><span className="lms-label">{label}</span>
          {field === 'gender' ? <NativeSelect {...common}><option value="">Not recorded</option>{Object.entries(genderLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</NativeSelect>
            : field === 'daySchoolLevel' ? <NativeSelect {...common}><option value="">Not recorded</option>{profileFields.shape.daySchoolLevel.unwrap().options.map(value => <option key={value} value={value}>{`Year ${value.slice(1)}`}</option>)}</NativeSelect>
              : field === 'campusId' ? <><NativeSelect {...common} disabled={campuses === 'unavailable' || campuses.length === 0}><option value="">Not recorded</option>
                {values.campusId && (campuses === 'unavailable' || !campuses.some(row => row.documentId === values.campusId)) && <option value={values.campusId}>Current campus</option>}
                {campuses !== 'unavailable' && campuses.map(row => <option key={row.documentId} value={row.documentId}>{row.name}</option>)}</NativeSelect>
                {campuses === 'unavailable' ? <span className="lms-metadata">Campus choices are unavailable. You can edit the other profile fields.</span> : campuses.length === 0 && <span className="lms-metadata">No eligible campuses are available. Ask the centre to check the setup.</span>}</>
                : field === 'homeAddress' ? <Textarea {...common} maxLength={500} />
                  : <Input {...common} type={field === 'dateOfBirth' ? 'date' : field === 'guardianEmail' ? 'email' : field.endsWith('Phone') ? 'tel' : 'text'} maxLength={field.endsWith('Phone') ? 40 : field === 'guardianEmail' ? 254 : 120} />}
          {allErrors[key] && <span id={`${ids}-${key}-error`} className="text-destructive">{allErrors[key]}</span>}
        </label>;
      })}
    </fieldset><div className="flex flex-wrap gap-3"><Button type="submit" disabled={!dirty || write.busy || write.blocked}>{write.busy ? 'Saving learner profile…' : 'Save learner profile'}</Button>
      <Link className="lms-inline-link" href={personHref(person.documentId, back)}>Keep profile unchanged</Link></div><LiveMessage>{write.busy ? 'Saving learner profile…' : ''}</LiveMessage>
  </form>{departure.dialog}</>;
}
