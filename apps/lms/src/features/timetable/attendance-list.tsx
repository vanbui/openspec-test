import { attendanceText, sessionDateText, timeRange } from './timetable-model';
import type { AttendancePage } from './timetable-schema';

/** Attendance rows (UI19-07): date and time, class, status in words. */
export function AttendanceList({ rows, label, showClass = true }: { rows: AttendancePage['data']; label: string; showClass?: boolean }) {
  return <ul aria-label={label} className="grid min-w-0 gap-2">{rows.map(row => <li key={row.sessionId} className="grid gap-1 rounded-lg border border-border bg-surface p-4 sm:grid-cols-[1fr_auto] sm:items-center">
    <div className="grid min-w-0 gap-1">
      <p><time dateTime={row.startsAt}>{sessionDateText(row.startsAt)}, {timeRange(row)}</time></p>
      {showClass && <p className="lms-metadata">{row.class.name}</p>}
    </div>
    <p className="font-medium">{attendanceText(row.status, row.absenceReason)}</p>
  </li>)}</ul>;
}
