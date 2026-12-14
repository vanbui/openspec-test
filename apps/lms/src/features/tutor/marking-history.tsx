import { SecondaryDetails } from '@/components/page/secondary-details';
import { LocalTime } from '@/components/page/local-time';
import type { HistoryRow } from '@/features/tutor/tutor-model';

/** UI17-13: earlier published marks for this Student in this class; full navigation keeps the departure guard. */
export function MarkingHistory({ rows, studentHref }: { rows: HistoryRow[]; studentHref?: string }) {
  return <SecondaryDetails summary={<span className="font-medium">Earlier marks in this class</span>}>
    {rows.length ? <ul className="grid gap-2">{rows.map(row => <li key={row.submissionId} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <a className="lms-inline-link inline-flex min-h-11 items-center" href={`/marking/${row.submissionId}`}>{row.title}</a>
      <span>{row.score}</span>{row.releasedAt ? <LocalTime value={row.releasedAt} prefix="Published" /> : null}
    </li>)}</ul> : <p>No earlier marks in this class.</p>}
    {studentHref ? <p className="pt-2"><a className="lms-inline-link inline-flex min-h-11 items-center" href={studentHref}>View this Student&apos;s work</a></p> : null}
  </SecondaryDetails>;
}
