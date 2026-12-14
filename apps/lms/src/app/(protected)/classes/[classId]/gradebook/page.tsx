import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PageHeader } from '@/components/page/page-header';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { WorkList } from '@/components/page/work-list';
import { Badge } from '@/components/ui/badge';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { centreDateText } from '@/lib/format';
import { cellView, columnKindLabel, rosterGroups } from '@/features/tutor/tutor-model';
import { getGradebook } from '@/features/tutor/tutor-service';
import type { Gradebook } from '@/features/tutor/tutor-schema';

const querySchema = z.strictObject({ column: documentIdSchema.optional(), page: z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).optional() });
export const dynamic = 'force-dynamic';

/** TUT-08 (UI17-05): every current Student for one column, complete across pages, grouped by who is behind. */
async function completeColumn(classId: string, columnId: string): Promise<Gradebook | null> {
  const rows: Gradebook['data']['rows'] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await getGradebook(classId, page, 100, columnId);
    if (result.status !== 'available') return null;
    rows.push(...result.data.data.rows);
    const { pageCount, total } = result.data.meta.pagination;
    if (page >= pageCount) return rows.length === total ? { data: { ...result.data.data, rows }, meta: result.data.meta } : null;
  }
  return null;
}

export default async function GradebookPage({ params, searchParams }: { params: Promise<{ classId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { classId } = await params;
  const query = querySchema.safeParse(await searchParams);
  if (!documentIdSchema.safeParse(classId).success || !query.success) notFound();
  const { column, page = 1 } = query.data;
  const result = await getGradebook(classId, page, 25);
  // QA-06: a class the caller doesn't tutor and a missing one are the same 404.
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  const trail = [{ href: '/classes', label: 'My classes' }, ...(result.status === 'available' ? [{ href: `/classes/${classId}`, label: result.data.data.class.name }] : [])];
  if (result.status !== 'available') return <section className="space-y-6"><PageHeader breadcrumb={<Breadcrumb trail={trail} current="Gradebook" />} title="Gradebook" />
    <UnavailableSection announce="status" message="We couldn't load the gradebook. Try again." action={<Link className="lms-inline-link" href={`/classes/${classId}/gradebook`}>Retry gradebook</Link>} /></section>;
  const { columns, rows } = result.data.data;
  const name = result.data.data.class.name;
  const selected = column ? columns.find(entry => entry.columnId === column) : undefined;
  if (column && !selected) notFound();
  const header = <PageHeader breadcrumb={<Breadcrumb trail={trail} current="Gradebook" />} title={selected ? `Students for ${selected.title.trim() || 'this item'}` : `${name} gradebook`} />;
  if (selected) {
    const complete = await completeColumn(classId, selected.columnId);
    if (!complete) return <section className="space-y-6">{header}<UnavailableSection announce="status" message="We couldn't load every Student for this item. Try again." action={<Link className="lms-inline-link" href={`/classes/${classId}/gradebook?column=${selected.columnId}`}>Retry</Link>} /></section>;
    const groups = rosterGroups(complete, selected.columnId);
    return <section className="min-w-0 space-y-6 wrap-anywhere">{header}
      <p className="lms-metadata">{columnKindLabel(selected)}{selected.dueAt ? ` · Due ${centreDateText(selected.dueAt)}` : ''}</p>
      <p><Link prefetch={false} className="lms-inline-link inline-flex min-h-11 items-center" href={`/classes/${classId}/gradebook`}>Show the whole gradebook</Link></p>
      {!groups.length ? <EmptyState message="No Students in this class yet." /> : groups.map(group => <section key={group.heading} aria-label={`${group.heading}: ${group.rows.length}`} className="space-y-2">
        <h2 className="lms-section-title">{group.heading} ({group.rows.length})</h2>
        <WorkList label={group.heading} headingLevel={3} items={group.rows.map(row => ({ key: row.studentId, kind: 'submission', title: row.name,
          href: `/students/${row.studentId}?classId=${classId}`, linkName: `${row.name}: ${row.cell.label}`, statuses: [{ label: row.cell.label, tone: row.cell.tone }] }))} />
      </section>)}
    </section>;
  }
  if (!rows.length) return <section className="space-y-6">{header}<EmptyState message="No Students in this class yet." /></section>;
  if (!columns.length) return <section className="space-y-6">{header}<EmptyState message="This class has no homework or tests yet." /></section>;
  const { pageCount } = result.data.meta.pagination;
  return <section className="min-w-0 space-y-6">{header}
    <ScrollableTable label={`${name} gradebook`}>
      <Table>
        <TableCaption className="sr-only">{name} gradebook: Students by homework and test</TableCaption>
        <TableHeader><TableRow>
          <TableHead scope="col" className="sticky left-0 z-10 bg-surface">Student</TableHead>
          {columns.map(entry => <TableHead key={entry.columnId} scope="col"><Link prefetch={false} className="lms-inline-link" href={`/classes/${classId}/gradebook?column=${entry.columnId}`}>{entry.title.trim() || 'Untitled'}</Link>
            <span className="lms-metadata block font-normal">{columnKindLabel(entry)}{entry.dueAt ? ` · Due ${centreDateText(entry.dueAt)}` : ''}</span></TableHead>)}
        </TableRow></TableHeader>
        <TableBody>{rows.map(row => <TableRow key={row.student.documentId}>
          <TableHead scope="row" className="sticky left-0 z-10 bg-surface font-normal"><Link prefetch={false} className="lms-inline-link" href={`/students/${row.student.documentId}?classId=${classId}`}>{row.student.displayName?.trim() || 'Student name unavailable'}</Link></TableHead>
          {columns.map(entry => { const view = cellView(row.cells.find(cell => cell.columnId === entry.columnId), entry);
            return <TableCell key={entry.columnId}>{view.href ? <Link prefetch={false} className="lms-inline-link" href={view.href}><Badge tone={view.tone}>{view.label}</Badge></Link> : <Badge tone={view.tone}>{view.label}</Badge>}</TableCell>; })}
        </TableRow>)}</TableBody>
      </Table>
    </ScrollableTable>
    {pageCount > 1 && <nav aria-label="Gradebook pages" className="flex flex-wrap items-center gap-4">
      {page > 1 && <Link className="lms-inline-link inline-flex min-h-11 items-center" href={`/classes/${classId}/gradebook${page - 1 > 1 ? `?page=${page - 1}` : ''}`}>Previous page</Link>}
      <p>Page {page} of {pageCount}</p>
      {page < pageCount && <Link className="lms-inline-link inline-flex min-h-11 items-center" href={`/classes/${classId}/gradebook?page=${page + 1}`}>Next page</Link>}
    </nav>}
  </section>;
}
