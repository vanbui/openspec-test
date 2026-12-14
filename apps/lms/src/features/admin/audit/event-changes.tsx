import { actionLabel, type SafeEvent } from './schema';
export function EventChanges({ event }: { event: SafeEvent }) {
  return <div className="grid gap-3">{event.changes.length > 0 && <details><summary className="lms-inline-link min-h-11">Show changes</summary>
    <dl className="grid gap-3">{event.changes.map((change, index) => <div key={index}><dt>{actionLabel(change.field)}</dt><dd className="wrap-anywhere">Before: {change.before ?? 'Not recorded'}<br />After: {change.after ?? 'Not recorded'}</dd></div>)}</dl></details>}
    <details><summary className="lms-inline-link min-h-11">About this event</summary><p className="wrap-anywhere">Reference: {event.documentId}</p>{event.correlationId && <p className="wrap-anywhere">Correlation: {event.correlationId}</p>}</details></div>;
}
