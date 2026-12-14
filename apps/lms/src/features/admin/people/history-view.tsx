import Link from 'next/link';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Alert } from '@/components/ui/alert';
import { centreDateText } from '@/lib/format';
import { historyEventTypes, type AuditEvent, type HistoryPage } from './schema';
import { eventLabel, historyHref, type HistoryFilters } from './history-query';
import { personHref } from './query';
import { PersonNavigation } from './person-navigation';

/** Closed AuditEvent presentation, reusable by the later centre audit job. */
export function SafeEvents({ events }: { events: AuditEvent[] }) {
  const related = new Set(events.filter(row => row.correlationId && events.filter(other => other.correlationId === row.correlationId).length > 1).map(row => row.correlationId));
  return <ScrollableTable label="History events"><table className="w-full text-left"><caption className="sr-only">Events on this page, newest first</caption><thead><tr>{['When', 'Actor and role', 'Action', 'Target', 'Learner', 'Summary', 'Reason', 'Details'].map(label => <th className="p-3" scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{events.map(row => <tr key={row.documentId} className="border-t border-border align-top"><td className="p-3"><time dateTime={row.occurredAt}>{centreDateText(row.occurredAt)}</time></td><td className="break-words p-3"><p>{row.actor.displayName}</p><p>{row.actor.role}</p></td>
      <td className="p-3">{eventLabel(row.action)}</td><td className="break-words p-3">{row.target.label}</td><td className="break-words p-3">{row.student?.displayName ?? 'Not applicable'}</td><td className="break-words p-3">{row.summary}</td><td className="break-words p-3">{row.reason ?? 'No reason recorded'}</td>
      <td className="p-3">{row.changes.length > 0 && <details><summary className="lms-inline-link whitespace-nowrap">Show changes</summary><dl className="grid gap-2">{row.changes.map((change, index) => <div key={index}><dt>{change.field}</dt><dd className="break-words">Before: {change.before ?? 'Not recorded'}<br />After: {change.after ?? 'Not recorded'}</dd></div>)}</dl></details>}
        <details><summary className="lms-inline-link whitespace-nowrap">About this event</summary><p className="break-all">Reference: {row.documentId}</p>{row.correlationId && <p className="break-all">Correlation: {row.correlationId}</p>}</details>
        {related.has(row.correlationId) && <p className="break-words">Related events · {row.correlationId}. Related events may also be on other pages.</p>}</td></tr>)}</tbody></table></ScrollableTable>;
}
export function HistoryView({ personId, back, filters, page, error, family = false }: { personId: string; back: string; filters: HistoryFilters; page?: HistoryPage; error?: string; family?: boolean }) {
  return <div className="grid min-w-0 gap-6"><Link className="lms-inline-link" href={back}>Return to People</Link><PersonNavigation personId={personId} back={back} current="History" family={family} history />
    <form method="get" aria-label="Filter learner history" className="grid min-w-0 gap-4 sm:grid-cols-2"><input type="hidden" name="return" value={back} />
      <label className="grid gap-2"><span className="lms-label">Event type</span><NativeSelect name="eventType" defaultValue={filters.eventType ?? ''}><option value="">All</option>{historyEventTypes.map(value => <option key={value} value={value}>{eventLabel(value)}</option>)}</NativeSelect></label>
      <label className="grid gap-2"><span className="lms-label">From date</span><Input name="from" type="date" defaultValue={filters.from} /></label><label className="grid gap-2"><span className="lms-label">To date</span><Input name="to" type="date" defaultValue={filters.to} /></label>
      <label className="grid gap-2"><span className="lms-label">Rows per page</span><NativeSelect name="pageSize" defaultValue={filters.pageSize}>{[25, 50, 100].map(size => <option key={size}>{size}</option>)}</NativeSelect></label>
      <div className="flex flex-wrap gap-3"><Button type="submit">Apply filters</Button><Link className="lms-inline-link" href={personHref(personId, back, '/history')}>Clear history filters</Link></div></form>
    {error && <Alert>{error}</Alert>}{page && <><p className="lms-metadata">{page.pagination.total} events · Page {page.pagination.page}</p>{page.data.length ? <SafeEvents events={page.data} /> : <p>No history recorded for this learner yet.</p>}
      <nav aria-label="History pagination" className="flex flex-wrap gap-4">{filters.page > 1 && <Link className="lms-inline-link" href={historyHref(personId, back, { ...filters, page: filters.page - 1 })}>Previous page</Link>}{page.pagination.hasMore && <Link className="lms-inline-link" href={historyHref(personId, back, { ...filters, page: filters.page + 1 })}>Next page</Link>}</nav></>}
    <details><summary className="lms-inline-link">About this history</summary><p>Record-opening history is kept for 24 months. Other history follows the centre&apos;s retention policy.</p><Link className="lms-inline-link" href="/enrol/privacy">How we use and keep your family&apos;s information</Link></details>
  </div>;
}
