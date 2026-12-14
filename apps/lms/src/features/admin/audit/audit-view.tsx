import Link from 'next/link';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { LiveMessage } from '@/features/shell/states';
import { centreDateText } from '@/lib/format';
import { actionLabel, auditActions, auditHref, targetTypes, type AuditFilters, type AuditPage } from './schema';
import { EventChanges } from './event-changes';
export type AuditChoices = { documentId: string; displayName: string }[];
export function AuditView({ filters, page, error, actors = [], learners = [], choicesUnavailable = false, children }: {
  filters: AuditFilters; page?: AuditPage; error?: string; actors?: AuditChoices; learners?: AuditChoices; choicesUnavailable?: boolean; children?: React.ReactNode;
}) {
  const counts = new Map<string, number>();
  for (const row of page?.data ?? []) if (row.correlationId) counts.set(row.correlationId, (counts.get(row.correlationId) ?? 0) + 1);
  const related = [...counts].filter(([, count]) => count > 1).map(([correlationId]) => ({ correlationId, events: page!.data.filter(row => row.correlationId === correlationId) }));
  const pagination = <nav aria-label="Audit pagination" className="flex flex-wrap gap-4">{filters.page > 1 && <Link className="lms-inline-link" href={auditHref({ ...filters, page: filters.page - 1 })}>Previous page</Link>}{page?.pagination.hasMore && <Link className="lms-inline-link" href={auditHref({ ...filters, page: filters.page + 1 })}>Next page</Link>}</nav>;
  return <div className="grid min-w-0 gap-6"><p>Centre time (Sydney)</p>
    <form method="get" autoComplete="off" aria-label="Filter audit events" className="grid min-w-0 gap-4 sm:grid-cols-2">
      {([['actorId', 'Actor', actors], ['studentId', 'Learner', learners]] as const).map(([key, label, choices]) => <div key={key} className="grid min-w-0 gap-2"><label htmlFor={`audit-${key}`} className="lms-label">{label}</label>
        <NativeSelect id={`audit-${key}`} name={key} key={filters[key] ?? ''} defaultValue={filters[key] ?? ''}><option value="">All</option>{filters[key] && !choices.some(choice => choice.documentId === filters[key]) && <option value={filters[key]}>Selected reference: {filters[key]}</option>}{choices.map(choice => <option key={choice.documentId} value={choice.documentId}>{choice.displayName}</option>)}</NativeSelect></div>)}
      {([['action', 'Action', auditActions], ['targetType', 'Target type', targetTypes]] as const).map(([key, label, values]) => <div key={key} className="grid gap-2"><label htmlFor={`audit-${key}`} className="lms-label">{label}</label><NativeSelect id={`audit-${key}`} name={key} key={filters[key] ?? ''} defaultValue={filters[key] ?? ''}><option value="">All</option>{values.map(value => <option key={value} value={value}>{actionLabel(value)}</option>)}</NativeSelect></div>)}
      <div className="grid gap-2"><label htmlFor="audit-target" className="lms-label">Target reference</label><Input id="audit-target" name="targetId" key={filters.targetId ?? ''} defaultValue={filters.targetId} /></div>
      {(['from', 'to'] as const).map(key => <div className="grid gap-2" key={key}><label htmlFor={`audit-${key}`} className="lms-label">{key === 'from' ? 'From date' : 'To date'}</label><Input id={`audit-${key}`} name={key} type="date" key={filters[key]} defaultValue={filters[key]} /></div>)}
      <div className="grid gap-2"><label htmlFor="audit-size" className="lms-label">Rows per page</label><NativeSelect id="audit-size" name="pageSize" key={filters.pageSize} defaultValue={filters.pageSize}>{Array.from(new Set([25, 50, 100, filters.pageSize])).sort((a, b) => a - b).map(size => <option key={size} value={size}>{size}</option>)}</NativeSelect></div>
      <div className="flex flex-wrap gap-3"><Button type="submit">Apply filters</Button><Link className="lms-inline-link" href="/admin/audit">Clear audit filters</Link></div>
    </form>
    {choicesUnavailable && <p>People choices are unavailable. Existing audit filters and events remain available.</p>}{error && <LiveMessage urgent>{error}</LiveMessage>}{children}
    {page && <><LiveMessage>{page.pagination.total} events · Page {page.pagination.page}</LiveMessage>{pagination}{related.length > 0 && <section aria-label="Related events" className="grid gap-3"><h2 className="lms-section-title">Related events</h2><p>Events on this page only. Related events may also be on other pages.</p>{related.map(group => <div key={group.correlationId} className="grid gap-2"><p className="wrap-anywhere">Correlation: {group.correlationId}</p><ul className="grid gap-2">{group.events.map(row => <li key={row.documentId}><a className="lms-inline-link wrap-anywhere" href={`#event-${row.documentId}`}>{actionLabel(row.action)} · {row.documentId}</a></li>)}</ul></div>)}</section>}{page.data.length ? <ScrollableTable label="Audit events"><table className="w-full min-w-[64rem] text-left"><caption className="sr-only">Events on this page, newest first</caption><thead><tr>{['When', 'Actor and role', 'Action', 'Target', 'Learner', 'Summary', 'Reason', 'Details'].map(label => <th scope="col" className="p-3" key={label}>{label}</th>)}</tr></thead><tbody>{page.data.map(row => <tr id={`event-${row.documentId}`} key={row.documentId} className="border-t border-border align-top">
      <td className="p-3"><time dateTime={row.occurredAt}>{centreDateText(row.occurredAt)}</time></td><td className="wrap-anywhere p-3"><p>{row.actor.displayName}</p><p>{row.actor.role}</p></td><td className="p-3">{actionLabel(row.action)}</td><td className="wrap-anywhere p-3">{row.target.label}</td><td className="wrap-anywhere p-3">{row.student?.displayName ?? 'Not applicable'}</td><td className="wrap-anywhere p-3">{row.summary}</td><td className="wrap-anywhere p-3">{row.reason ? <details><summary className="lms-inline-link min-h-11">Read full reason</summary>{row.reason}</details> : 'No reason recorded'}</td><td className="p-3"><EventChanges event={row} />{row.correlationId && (counts.get(row.correlationId) ?? 0) > 1 && <p>Related events. Related events may also be on other pages.</p>}</td>
    </tr>)}</tbody></table></ScrollableTable> : <p>No administrative events in this date range.</p>}{pagination}</>}
  </div>;
}
