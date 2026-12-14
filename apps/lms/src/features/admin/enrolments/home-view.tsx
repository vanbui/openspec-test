import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { FailureNotice } from '@/features/shell/states';
import type { AdminQueueModel } from '@/features/dashboard/dashboard-service';
import { adminQueues, contactLabel, decisionLabels, enrolmentContext, learnerName, lifecycleLabel, queueTotal, type AdminQueueKind } from './model';

/** UI21-03: one Admin Home queue, its five newest rows and the server total, failing on its own. */
export function AdminQueueView({ kind, model }: { kind: AdminQueueKind; model: AdminQueueModel }) {
  if (!model.applicable) return null;
  const queue = adminQueues[kind], id = `admin-${kind}`;
  const { result } = model;
  return <section aria-labelledby={`${id}-title`} className="grid min-w-0 gap-4">
    <div className="flex flex-wrap items-baseline justify-between gap-4">
      <h2 id={`${id}-title`} className="lms-section-title">{queue.title}</h2>
      <Link className="lms-inline-link" href={queue.href}>{queue.link}</Link>
    </div>
    {result.status === 'available' ? <>
      <p className="lms-metadata">{queueTotal(kind, result.data.total)}</p>
      {result.data.rows.length === 0 ? <p>{queue.empty}</p> : <ul className="grid gap-3" aria-labelledby={`${id}-title`}>
        {result.data.rows.map(row => <li key={row.documentId} className="lms-card grid min-w-0 gap-2 p-4">
          <Link className="lms-inline-link font-medium break-words" href={`/admin/enrolments/${row.documentId}`}>{learnerName(row)}</Link>
          {enrolmentContext(row) && <p className="lms-metadata break-words">{enrolmentContext(row)}</p>}
          <div className="flex flex-wrap gap-2">
            <Badge>{decisionLabels[row.enrolmentStatus]}</Badge>
            <Badge tone={row.lifecycleStatus ? 'neutral' : 'warning'}>{lifecycleLabel(row)}</Badge>
            {row.contactPending && <Badge tone="warning">{contactLabel(row)}</Badge>}
          </div>
        </li>)}
      </ul>}
    </> : result.status === 'refused' ? <p>You don’t have access to this enrolment list. Ask the centre to check your access.</p>
      : <FailureNotice message={`We couldn’t load ${queue.title.toLowerCase()}.`}><Link className="lms-inline-link" href="/dashboard" prefetch={false}>Retry</Link></FailureNotice>}
  </section>;
}
