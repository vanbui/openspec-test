import Link from 'next/link';
import { lifecycleLabels } from '../enrolments/model';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { NativeSelect } from '@/components/ui/native-select';
import { Button } from '@/components/ui/button';
import type { ClassPageQuery, RosterPage } from './schema';
import { rosterHref } from './query';
export function RosterView({ classId, back, query, page, canReview, canList = false }: { classId: string; back: string; query: ClassPageQuery; page: RosterPage; canReview: boolean; canList?: boolean }) {
  const pages = (position: string) => <nav aria-label={`Roster pages ${position}`} className="flex flex-wrap gap-4">{query.page > 1 && <Link className="lms-inline-link" href={rosterHref(classId, back, { ...query, page: query.page - 1 })}>Previous page</Link>}{page.pagination.hasMore && <Link className="lms-inline-link" href={rosterHref(classId, back, { ...query, page: query.page + 1 })}>Next page</Link>}</nav>;
  const review = (row: RosterPage['data'][number]) => !row.enrolmentId ? <span>Placement needs review</span> : canReview ? <Link className="lms-inline-link whitespace-nowrap" href={`/admin/enrolments/${row.enrolmentId}`}>Review enrolment</Link> : null;
  return <section aria-label="Class roster" className="grid min-w-0 gap-4">
    <p>To change class membership, review the learner&apos;s enrolment.</p>
    <form method="get" action={`/admin/classes/${classId}/roster`} className="flex flex-wrap items-end gap-3"><input type="hidden" name="return" value={back} />
      <label className="grid gap-2"><span className="lms-label">Rows per page</span><NativeSelect name="pageSize" defaultValue={String(query.pageSize)}>{[25, 50, 100].map(size => <option key={size}>{size}</option>)}</NativeSelect></label><Button type="submit" variant="outline">Apply page size</Button></form>
    <p className="lms-metadata">{page.data.length ? `${(query.page - 1) * query.pageSize + 1}–${(query.page - 1) * query.pageSize + page.data.length}` : '0'} of {page.pagination.total} {page.pagination.total === 1 ? 'learner' : 'learners'}</p>
    {pages('before')}
    {!page.data.length ? <div className="grid gap-3"><p>No learners enrolled in this class.</p>{canList && <Link className="lms-inline-link" href={`/admin/enrolments?classId=${classId}`}>Review enrolments</Link>}</div> : <>
      <div className="hidden md:block"><ScrollableTable label="Learners"><Table><TableHeader><TableRow>{['Student', 'Year level', 'Campus', 'Academic period', 'Lifecycle', 'Enrolment'].map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{page.data.map(row => <TableRow key={row.studentId}><TableCell>{row.displayName}</TableCell><TableCell>{row.yearLevel ?? 'Not recorded'}</TableCell><TableCell>{row.campus.name}</TableCell><TableCell>{row.period.name}</TableCell><TableCell>{row.lifecycleStatus ? lifecycleLabels[row.lifecycleStatus] : 'Not recorded'}</TableCell><TableCell>{review(row)}</TableCell></TableRow>)}</TableBody></Table></ScrollableTable></div>
      <ul className="grid min-w-0 gap-4 md:hidden" aria-label="Learners">{page.data.map(row => <li className="grid min-w-0 gap-3 rounded-lg border border-border p-4" key={row.studentId}><h2 className="break-words lms-section-title">{row.displayName}</h2>
        <dl className="grid min-w-0 gap-2">{Object.entries({ 'Year level': row.yearLevel, Campus: row.campus.name, 'Academic period': row.period.name, Lifecycle: row.lifecycleStatus ? lifecycleLabels[row.lifecycleStatus] : null }).map(([label, value]) => <div className="min-w-0" key={label}><dt className="lms-label">{label}</dt><dd className="break-words">{value ?? 'Not recorded'}</dd></div>)}</dl>{review(row)}</li>)}</ul>
    </>}{pages('after')}
  </section>;
}
