import type { ComponentProps, ReactNode } from 'react';
import { CircleAlert, Clock, Inbox } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';

/*
 * The server-safe members of the StatePanel family (UIX-07). They hold no state, so Server Components render
 * them without a client boundary. The interactive members (StatePanel, SectionRefusal) are in state-panel.tsx,
 * which re-exports these.
 */

/**
 * How a state is announced: `alert` interrupts; `status` waits politely (recoverable waits and retries, 09-07);
 * `none` is for a state that is the page's own first render, which the page heading already introduces.
 */
export type StateAnnouncement = 'alert' | 'status' | 'none';
const roleFor = (announce: StateAnnouncement) => announce === 'none' ? undefined : announce;

/** A failure that repeating the request cannot fix: the message and the page's own way back, never Retry (P10-07). */
export function FailureNotice({ message, detail, children, announce = 'alert' }: { message: ReactNode; detail?: ReactNode; children?: ReactNode; announce?: StateAnnouncement }) {
  return <div><Alert tone="error" role={roleFor(announce)}><CircleAlert className="lms-state-icon" aria-hidden="true" /><p>{message}</p>{detail && <p>{detail}</p>}</Alert>{children}</div>;
}

/** Nothing to show yet: neutral, with at most one next step. Not an alert. */
export function EmptyState({ title, message, detail, action, headingLevel = 2 }: { title?: string; message: ReactNode; detail?: ReactNode; action?: ReactNode; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return <section data-slot="empty-state" className="lms-state-panel lms-empty-state">
    <Inbox className="lms-state-icon" aria-hidden="true" />
    {title && <Heading className="lms-section-title">{title}</Heading>}
    <p>{message}</p>
    {detail && <p>{detail}</p>}
    {action && <div className="lms-recovery-actions">{action}</div>}
  </section>;
}

/** A session or link that has expired: one action that starts again. */
export function ExpiredState({ title, message, action, announce = 'alert' }: { title?: string; message: ReactNode; action: ReactNode; announce?: StateAnnouncement }) {
  return <Alert tone="warning" role={roleFor(announce)} data-state="expired">
    <Clock className="lms-state-icon" aria-hidden="true" />
    {title && <h2 className="lms-section-title">{title}</h2>}
    <p>{message}</p>
    <div className="lms-recovery-actions">{action}</div>
  </Alert>;
}

/** A section inside a page that cannot be shown; the page keeps its own h1. At most one action. */
export function UnavailableSection({ title, message, detail, action, headingLevel = 2, announce = 'alert', tone = 'warning' }: {
  title?: string; message: ReactNode; detail?: ReactNode; action?: ReactNode; headingLevel?: 2 | 3; announce?: StateAnnouncement; tone?: 'warning' | 'error';
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return <Alert tone={tone} role={roleFor(announce)} data-state="unavailable">
    <CircleAlert className="lms-state-icon" aria-hidden="true" />
    {title && <Heading className="lms-section-title">{title}</Heading>}
    <p>{message}</p>
    {detail && <p>{detail}</p>}
    {action && <div className="lms-recovery-actions">{action}</div>}
  </Alert>;
}

/** Loading: content-shaped skeletons with one polite status, "Loading {thing}…". */
export function LoadingState({ label, rows = 3, className = 'grid gap-4', children }: { label: string; rows?: number; className?: string; children?: ReactNode }) {
  return <section aria-busy="true" aria-label={`Loading ${label}`} data-slot="loading-state" className={className}>
    <p role="status" aria-live="polite" className="sr-only">{`Loading ${label}…`}</p>
    {children ?? <div aria-hidden="true" className="grid gap-4">{Array.from({ length: rows }, (_, row) => <Skeleton key={row} className="lms-skeleton-row w-full" />)}</div>}
  </section>;
}

/**
 * A one-line live message beside a control or a running operation (saving, checking, a timer, an inline
 * failure). It is the only place outside a full state that writes a status or alert role. `urgent`
 * interrupts (role="alert"); otherwise it waits politely (role="status").
 */
export function LiveMessage({ urgent = false, ...props }: Omit<ComponentProps<'p'>, 'role'> & { urgent?: boolean }) {
  return <p role={urgent ? 'alert' : 'status'} {...props} />;
}
