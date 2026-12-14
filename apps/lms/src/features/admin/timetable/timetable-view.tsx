import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { EmptyState } from '@/features/shell/states';
import { groupByDay, changes, dayHeading, place, rangeText, timeRange, weekStart } from '@/features/timetable/timetable-model';
import { addDays, centreDate } from '@/features/classes/class-schedule';
import type { AdminSession } from './schema';
import type { Reference } from '../classes/schema';
import { timetableHref, type TimetableWrite } from './schema';
import { sessionOperations } from './form-model';
import { SessionAction, TimetableConfirmations } from './session-form';
export type WeekQuery = { week: string; classId?: string; campusId?: string };
export function TimetableView({ query, rows, classes, campuses, now, children, actions, permissions = [], periods = 'unavailable', canRoll = false }: { query: WeekQuery; rows?: AdminSession[]; classes: Reference[] | 'unavailable'; campuses: Reference[] | 'unavailable'; now: string; children?: ReactNode; actions?: ReactNode; permissions?: TimetableWrite[]; canRoll?: boolean; periods?: Reference[] | 'unavailable' }) {
  return <TimetableConfirmations classes={classes} campuses={campuses} periods={periods} sessions={rows ?? []}><div className="grid min-w-0 gap-6">
    <nav aria-label="Timetable weeks" className="flex flex-wrap gap-4">{([['Previous week', addDays(query.week, -7)], ['This week', weekStart(centreDate(new Date(now)))], ['Next week', addDays(query.week, 7)]] as const).map(([label, week]) => <Link key={label} className="lms-inline-link" href={timetableHref({ ...query, week })}>{label}</Link>)}</nav>
    <h2 className="lms-section-title break-words">{rangeText(query.week)}</h2><p className="lms-metadata">All dates and times are in Australia/Sydney.</p>
    <form method="get" action="/admin/timetable" aria-label="Filter timetable" className="grid min-w-0 gap-4 sm:grid-cols-2"><input type="hidden" name="week" value={query.week} />
      {([['classId', 'Class', classes], ['campusId', 'Campus', campuses]] as const).map(([key, label, options]) => <div key={key} className="grid min-w-0 gap-2"><span className="lms-label" id={`timetable-filter-${key}`}>{label}</span>
        <NativeSelect aria-labelledby={`timetable-filter-${key}`} name={key} defaultValue={query[key] ?? ''} disabled={options === 'unavailable'}><option value="">All</option>{query[key] && (options === 'unavailable' || !options.some(row => row.documentId === query[key])) && <option value={query[key]}>Current filter</option>}{options !== 'unavailable' && options.map(row => <option key={row.documentId} value={row.documentId}>{row.name}</option>)}</NativeSelect>
        {options === 'unavailable' && <><span className="lms-metadata">{label} filters are unavailable.</span>{query[key] && <input type="hidden" name={key} value={query[key]} />}</>}</div>)}
      <div className="flex flex-wrap gap-3"><Button type="submit">Apply filters</Button><Link className="lms-inline-link" href={timetableHref({ week: query.week })}>Clear filters</Link></div>
    </form>
    {permissions.includes('generate') && rows && <div><SessionAction kind="generate" /></div>}
    {children}
    {rows && !rows.length && <EmptyState message="No sessions this week." />}
    {rows && groupByDay(rows).map(group => <section key={group.day} aria-labelledby={`day-${group.day}`} className="grid min-w-0 gap-3"><h3 id={`day-${group.day}`} className="lms-section-title">{dayHeading(group.day, new Date(now))}</h3>
      <ScrollableTable label={`Sessions for ${group.day}`}><Table><TableHeader><TableRow>{['Class', 'Time', 'Location', 'Changes'].map(label => <TableHead scope="col" key={label}>{label}</TableHead>)}</TableRow></TableHeader><TableBody>{group.rows.map(row => <TableRow key={row.documentId} id={`session-${row.documentId}`}>
        <TableCell><span>{row.class.name}</span><div className="flex flex-wrap gap-2">{sessionOperations(permissions, rows.find(session => session.documentId === row.documentId)!).map(kind => <SessionAction key={kind} kind={kind} session={rows.find(session => session.documentId === row.documentId)!} />)}{canRoll && row.status === 'SCHEDULED' && <Link className="lms-inline-link" href={`/admin/timetable/sessions/${row.documentId}/roll`}>Correct roll</Link>}</div></TableCell><TableCell><time dateTime={row.startsAt}>{timeRange(row)}</time></TableCell><TableCell>{place(row).text}</TableCell><TableCell>{changes(row).badges.map(badge => badge.label).join(' · ')}{changes(row).lines.map(line => <p className="break-words" key={line}>{line}</p>)}</TableCell>
      </TableRow>)}</TableBody></Table></ScrollableTable>
    </section>)}
    {actions}
  </div></TimetableConfirmations>;
}
