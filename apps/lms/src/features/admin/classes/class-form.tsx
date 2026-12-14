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
import { createClass, updateClass } from './actions';
import { classHref, classesReturn } from './query';
import type { AdminClass, ClassReferences } from './schema';
import { classDraft, classLabels, initialClassValues, missingClassReferences, referenceKinds, type ClassValues } from './form-model';
import { ClassWriteNotice, useClassDeparture, useClassWrite } from './reviewed-write';
export function ClassForm({ row, references, back, detailAllowed = false }: { row?: AdminClass; references: ClassReferences; back: string; detailAllowed?: boolean }) {
  const router = useRouter(), ids = useId(), summary = useRef<HTMLElement>(null);
  const [values, setValues] = useState(() => initialClassValues(row)), [dirty, setDirty] = useState(false), [errors, setErrors] = useState<Record<string, string>>({}), [saved, setSaved] = useState<AdminClass>();
  const departure = useClassDeparture(dirty && !saved);
  const write = useClassWrite(row ? updateClass : createClass, data => { departure.allow(); setSaved(data); setDirty(false); router.refresh(); });
  if (['refused', 'expired', 'not-found'].includes(write.result?.status ?? '')) return <ClassWriteNotice write={write} reload={departure.reload} />;
  if (saved) return <div className="grid gap-3"><LiveMessage>{row ? 'Class details saved.' : 'Class created.'}</LiveMessage><Link className="lms-inline-link" href={detailAllowed ? classHref(saved.documentId, back) : classesReturn(back)}>{detailAllowed ? 'Return to class' : 'Return to Classes'}</Link></div>;
  const allErrors = { ...errors, ...(write.result?.status === 'invalid' ? write.result.fields : {}) };
  const missing = missingClassReferences(references, row);
  const immutable = write.result?.status === 'conflict' && write.result.code === 'CLASS_REFERENCES_IMMUTABLE';
  async function submit(event: React.FormEvent) {
    event.preventDefault(); const draft = classDraft(values, row); setErrors(draft.errors);
    if (draft.data && !missing) await write.submit({ ...draft.data, ...(row ? { classId: row.documentId, expectedUpdatedAt: row.updatedAt } : {}) });
    requestAnimationFrame(() => summary.current?.focus());
  }
  return <><form id={`${ids}-form`} className="grid min-w-0 gap-5" aria-label={row ? 'Edit class' : 'Create class'} noValidate onSubmit={event => void submit(event)}>
    <p>Usual class time is a description. Generate dated sessions from the timetable.</p>
    {missing && <Alert><p>No eligible class references are available. Ask the centre to check the setup.</p></Alert>}
    {Object.keys(allErrors).length > 0 && <Alert tabIndex={-1} ref={summary}><p>Check the highlighted fields.</p><ul>{Object.entries(allErrors).map(([key, message]) => <li key={key}><a className="lms-inline-link" href={`#${ids}-${key}`}>{message}</a></li>)}</ul></Alert>}
    <ClassWriteNotice write={write} reload={departure.reload} />
    {immutable && row && <dl className="grid gap-2"><dt>Campus</dt><dd>{row.campus.name}</dd><dt>Subject level</dt><dd>{row.subjectLevel.name}</dd><dt>Academic period</dt><dd>{row.academicPeriod.name}</dd></dl>}
    <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2" disabled={write.busy || write.blocked}>
      {Object.entries(classLabels).map(([name, label]) => {
        const key = name as keyof ClassValues, kind = referenceKinds[key as keyof typeof referenceKinds], options = kind ? references[kind] : undefined;
        const common = { id: `${ids}-${key}`, name: key, value: values[key], 'aria-labelledby': `${ids}-${key}-label`, 'aria-invalid': allErrors[key] ? true as const : undefined, 'aria-describedby': allErrors[key] ? `${ids}-${key}-error` : undefined,
          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setValues(current => ({ ...current, [key]: event.target.value })); setDirty(true); } };
        return <label className="grid min-w-0 gap-2" key={key}><span id={`${ids}-${key}-label`} className="lms-label">{label}{['className', 'campusId', 'subjectLevelId', 'academicPeriodId'].includes(key) ? ' (required)' : ''}</span>
          {kind ? <><NativeSelect {...common} required disabled={options === 'unavailable' || !options?.length || immutable}><option value="">Choose {label.toLowerCase()}</option>
            {row && values[key] && (options === 'unavailable' || !options?.some(ref => ref.documentId === values[key])) && <option value={values[key]}>{key === 'campusId' ? row.campus.name : key === 'subjectLevelId' ? row.subjectLevel.name : row.academicPeriod.name}</option>}
            {options !== 'unavailable' && options?.map(ref => <option key={ref.documentId} value={ref.documentId}>{ref.name}</option>)}</NativeSelect>
            {(options === 'unavailable' || !options?.length) && <span className="lms-metadata">{label} choices are unavailable. {row ? 'You can edit the other class fields.' : 'Ask the centre to check the setup.'}</span>}</>
            : key === 'description' ? <Textarea {...common} maxLength={500} /> : <Input {...common} required={key === 'className'} type={key.endsWith('Date') ? 'date' : key === 'zoomLink' ? 'url' : 'text'} maxLength={key === 'zoomLink' ? 2048 : 120} />}
          {allErrors[key] && <span id={`${ids}-${key}-error`} className="text-destructive">{allErrors[key]}</span>}</label>;
      })}
    </fieldset><p className="lms-metadata">Dates must lie inside the academic period. The centre checks reference changes when you save.</p>
    <div className="flex flex-wrap gap-3"><Button type="submit" disabled={!dirty || missing || write.busy || write.blocked}>{write.busy ? 'Saving class…' : row ? 'Save class details' : 'Create class'}</Button>
      <Link className="lms-inline-link" href={row ? classHref(row.documentId, back) : classesReturn(back)}>{row ? 'Keep class unchanged' : 'Keep classes unchanged'}</Link></div><LiveMessage>{write.busy ? 'Saving class…' : ''}</LiveMessage>
  </form>{departure.dialog}</>;
}
