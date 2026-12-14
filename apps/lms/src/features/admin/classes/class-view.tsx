import Link from 'next/link';
import { calendarDateText } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import type { AdminClass, ClassPage, ClassQuery, ClassReferences, ClassPermissions } from './schema';
import { classHref, classesHref } from './query';
export function ClassesView({ query, page, references, can }: { query: ClassQuery; page: ClassPage; references: ClassReferences; can: ClassPermissions }) {
  const back = classesHref(query);
  return <div className="grid min-w-0 gap-6">
    {can.create && <Link className="lms-inline-link" href={classHref('new', back)}>Create class</Link>}
    <form method="get" action="/admin/classes" aria-label="Filter classes" className="grid min-w-0 gap-4 sm:grid-cols-2">
      <label className="grid gap-2"><span className="lms-label">Search classes</span><Input name="q" type="search" maxLength={120} defaultValue={query.q} /></label>
      {([['campusId', 'Campus', 'campuses'], ['academicPeriodId', 'Academic period', 'academicPeriods'], ['subjectLevelId', 'Subject level', 'subjectLevels']] as const).map(([key, label, kind]) => {
        const options = references[kind];
        return <label key={key} className="grid min-w-0 gap-2"><span id={`class-filter-${key}`} className="lms-label">{label}</span><NativeSelect aria-labelledby={`class-filter-${key}`} name={key} defaultValue={query[key] ?? ''} disabled={options === 'unavailable'}><option value="">All</option>
          {query[key] && (options === 'unavailable' || !options.some(row => row.documentId === query[key])) && <option value={query[key]}>Current filter</option>}
          {options !== 'unavailable' && options.map(row => <option key={row.documentId} value={row.documentId}>{row.name}</option>)}</NativeSelect>
          {options === 'unavailable' && <><span className="lms-metadata">{label} filters are unavailable.</span>{query[key] && <input type="hidden" name={key} value={query[key]} />}</>}</label>;
      })}
      <label className="grid gap-2"><span className="lms-label">Rows per page</span><NativeSelect name="pageSize" defaultValue={String(query.pageSize)}>{[25, 50, 100].map(size => <option key={size}>{size}</option>)}</NativeSelect></label>
      <div className="flex flex-wrap gap-3"><Button type="submit">Apply filters</Button><Link className="lms-inline-link" href="/admin/classes">Clear filters</Link></div>
    </form>
    <p className="lms-metadata">{page.data.length ? `${(query.page - 1) * query.pageSize + 1}–${(query.page - 1) * query.pageSize + page.data.length}` : '0'} of {page.pagination.total} classes</p>
    {!page.data.length ? <p>{query.q || query.campusId || query.subjectLevelId || query.academicPeriodId ? 'No classes match these filters.' : 'No classes yet.'}</p>
      : <ScrollableTable label="Classes"><Table><TableHeader><TableRow>{['Class', 'Campus', 'Subject level', 'Academic period', 'Tutors', 'Student count'].map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{page.data.map(row => <TableRow key={row.documentId}><TableCell>{can.detail ? <Link className="lms-inline-link whitespace-nowrap" href={classHref(row.documentId, back)}>{row.className}</Link> : row.className}</TableCell>
          <TableCell>{row.campus.name}</TableCell><TableCell>{row.subjectLevel.name}</TableCell><TableCell>{row.academicPeriod.name}</TableCell><TableCell>{row.tutors.length ? row.tutors.map(tutor => tutor.displayName).join(', ') : 'No Tutors assigned.'}</TableCell><TableCell>{row.studentCount}</TableCell></TableRow>)}</TableBody></Table></ScrollableTable>}
    <nav aria-label="Classes pages" className="flex flex-wrap gap-4">{query.page > 1 && <Link className="lms-inline-link" href={classesHref({ ...query, page: query.page - 1 })}>Previous page</Link>}
      {page.pagination.hasMore && <Link className="lms-inline-link" href={classesHref({ ...query, page: query.page + 1 })}>Next page</Link>}</nav>
  </div>;
}
export function ClassView({ row, back, can, roster = false }: { row: AdminClass; back: string; can: ClassPermissions; roster?: boolean }) {
  return <div className="grid min-w-0 gap-6"><Link className="lms-inline-link" href={back}>Return to Classes</Link>
    <nav className="flex flex-wrap gap-4" aria-label="Class pages"><Link className="lms-inline-link" aria-current="page" href={classHref(row.documentId, back)}>Overview</Link>{roster && <Link className="lms-inline-link" href={classHref(row.documentId, back, '/roster')}>View roster</Link>}</nav>
    <dl className="grid min-w-0 gap-3 sm:grid-cols-2">{Object.entries({ Campus: row.campus.name, 'Subject level': row.subjectLevel.name, 'Academic period': row.academicPeriod.name,
      Description: row.description, 'Start date': calendarDateText(row.startDate), 'End date': calendarDateText(row.endDate), 'Usual class time': row.classDayTime, 'Online link': row.zoomLink, 'Student count': row.studentCount }).map(([label, value]) => <div className="min-w-0" key={label}><dt className="lms-label">{label}</dt><dd className="break-words">{value ?? 'Not recorded'}</dd></div>)}</dl>
    <section aria-label="Tutors" className="grid gap-3"><h2 className="lms-section-title">Tutors</h2>{row.tutors.length ? <ul>{row.tutors.map(tutor => <li className="break-words" key={tutor.documentId}>{tutor.displayName}</li>)}</ul> : <p>No Tutors assigned.</p>}</section>
    {can.update && <Link className="lms-inline-link" href={classHref(row.documentId, back, '/edit')}>Edit class</Link>}
  </div>;
}
