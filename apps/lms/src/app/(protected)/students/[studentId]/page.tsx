import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PageHeader } from '@/components/page/page-header';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { WorkList } from '@/components/page/work-list';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { centreDateText } from '@/lib/format';
import { cellView, columnKindLabel } from '@/features/tutor/tutor-model';
import { getTutoredStudent } from '@/features/tutor/tutor-service';

export const dynamic = 'force-dynamic';
const querySchema = z.strictObject({ classId: documentIdSchema.optional() });

/** TUT-09 (UI17-07): one Student across the classes they share with this Tutor; nothing else about them. */
export default async function TutoredStudentPage({ params, searchParams }: { params: Promise<{ studentId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { studentId } = await params;
  const query = querySchema.safeParse(await searchParams);
  if (!documentIdSchema.safeParse(studentId).success || !query.success) notFound();
  const result = await getTutoredStudent(studentId, query.data.classId);
  // QA-06: a Student this Tutor doesn't teach and a missing one are the same 404.
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const trail = [{ href: '/classes', label: 'My classes' }];
  if (result.status !== 'available') return <section className="space-y-6"><PageHeader breadcrumb={<Breadcrumb trail={trail} current="Student" />} title="Student" />
    <UnavailableSection announce="status" message="We couldn't load this Student's work. Try again." action={<Link className="lms-inline-link" href={`/students/${studentId}`}>Retry</Link>} /></section>;
  const { student, classes, testResults } = result.data;
  const name = student.displayName?.trim() || 'Student name unavailable';
  const only = classes.length === 1 ? classes[0] : undefined;
  return <section className="min-w-0 space-y-8 wrap-anywhere">
    <PageHeader breadcrumb={<Breadcrumb trail={only ? [...trail, { href: `/classes/${only.class.documentId}`, label: only.class.name }] : trail} current={name} />} title={name} />
    {classes.length > 1 || query.data.classId ? <nav aria-label="Shared classes" className="flex flex-wrap gap-4">
      <Link prefetch={false} aria-current={!query.data.classId ? 'page' : undefined} className="lms-inline-link inline-flex min-h-11 items-center" href={`/students/${studentId}`}>All shared classes</Link>
      {classes.length > 1 && classes.map(entry => <Link prefetch={false} key={entry.class.documentId} className="lms-inline-link inline-flex min-h-11 items-center" href={`/students/${studentId}?classId=${entry.class.documentId}`}>{entry.class.name}</Link>)}
    </nav> : null}
    {classes.every(entry => !entry.columns.length) ? <EmptyState message="No homework or tests in your shared classes yet." /> : classes.map(entry => <section key={entry.class.documentId} aria-labelledby={`class-${entry.class.documentId}`} className="space-y-3">
      <h2 id={`class-${entry.class.documentId}`} className="lms-section-title">{entry.class.name}</h2>
      {entry.columns.length ? <WorkList label={`${entry.class.name}: work`} headingLevel={3} items={entry.columns.map((column, index) => {
        const view = cellView(entry.cells[index]?.columnId === column.columnId ? entry.cells[index] : undefined, column);
        return { key: column.columnId, kind: 'submission' as const, title: column.title.trim() || 'Untitled',
          context: `${columnKindLabel(column)}${column.dueAt ? ` · Due ${centreDateText(column.dueAt)}` : ''}`,
          ...(view.href ? { href: view.href, linkName: `${column.title}: ${view.label}` } : {}), statuses: [{ label: view.label, tone: view.tone }] };
      })} /> : <p>No homework or tests in this class yet.</p>}
    </section>)}
    <section aria-labelledby="test-results" className="space-y-3">
      <h2 id="test-results" className="lms-section-title">Test results</h2>
      {!testResults.length ? <p>No submitted tests yet.</p> : testResults.map((group, index) => <ScrollableTable key={group.subjectLevel?.documentId ?? index} label={`${group.subjectLevel?.displayName ?? 'Test'} results`}>
        <Table>
          <TableCaption>{group.subjectLevel?.displayName ?? 'Tests'}</TableCaption>
          <TableHeader><TableRow>{['Test', 'Submitted', 'Score'].map(heading => <TableHead key={heading} scope="col">{heading}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{group.results.map(row => <TableRow key={row.testId}><TableCell>{row.title.trim() || 'Untitled test'}</TableCell>
            <TableCell>{centreDateText(row.submittedAt) ?? 'Date unavailable'}</TableCell><TableCell>{row.score !== null ? `${Math.round(row.score * 10) / 10}%` : 'Score unavailable'}</TableCell></TableRow>)}</TableBody>
        </Table>
      </ScrollableTable>)}
    </section>
  </section>;
}
