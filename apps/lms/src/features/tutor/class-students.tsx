import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/form/field';
import { NativeSelect } from '@/components/ui/native-select';
import { UnavailableSection } from '@/features/shell/states';
import { getGradebook } from './tutor-service';
import { columnKindLabel } from './tutor-model';

/**
 * TUT-08 (UI17-02): the Students section of a Tutor's class page. The gradebook read decides: a refusal (not this
 * class's Tutor) renders nothing, so navigation never stands in for authorization.
 */
export async function ClassStudents({ classId }: { classId: string }) {
  const result = await getGradebook(classId, 1, 1);
  if (result.status === 'refused' || result.status === 'not-found') return null;
  const base = `/classes/${classId}/gradebook`;
  if (result.status !== 'available') return <section aria-labelledby="class-students-title" className="min-w-0 space-y-4">
    <h2 id="class-students-title" className="lms-section-title">Students</h2>
    <UnavailableSection headingLevel={3} announce="status" message="We couldn't load this class's Students. Try again." action={<Link className="lms-inline-link" href={`/classes/${classId}`}>Retry Students</Link>} />
  </section>;
  const { columns } = result.data.data;
  const total = result.data.meta.pagination.total;
  return <section aria-labelledby="class-students-title" className="min-w-0 space-y-4 wrap-anywhere">
    <h2 id="class-students-title" className="lms-section-title">Students</h2>
    <p>{total === 0 ? 'No Students in this class yet.' : `${total} ${total === 1 ? 'Student' : 'Students'}`}</p>
    {total > 0 && <p><Link prefetch={false} className="lms-inline-link inline-flex min-h-11 items-center" href={base}>Open gradebook</Link></p>}
    {total > 0 && columns.length > 0 && <form action={base} method="get" className="flex flex-wrap items-end gap-4">
      <Field id="class-students-column" label="Who hasn't submitted" className="max-w-full">{control => <NativeSelect {...control} name="column" defaultValue={columns[0]!.columnId}>
        {columns.map(column => <option key={column.columnId} value={column.columnId}>{column.title.trim() || 'Untitled'} ({columnKindLabel(column)})</option>)}
      </NativeSelect>}</Field>
      <Button type="submit" variant="outline">Show Students</Button>
    </form>}
  </section>;
}
