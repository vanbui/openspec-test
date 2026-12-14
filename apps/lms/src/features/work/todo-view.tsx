import Link from 'next/link';
import { PageHeader } from '@/components/page/page-header';
import { LocalTime } from '@/components/page/local-time';
import { WorkList, type WorkItem } from '@/components/page/work-list';
import { SecondaryDetails } from '@/components/page/secondary-details';
import { EmptyState, FailureNotice } from '@/features/shell/states';
import { bucketWork, type WorkEntry } from './todo-model';
import type { WorkInventory } from './work-service';

export function workItem(entry: WorkEntry): WorkItem {
  return { key: entry.key, kind: entry.kind, title: entry.title, context: entry.context, href: entry.href, actionLabel: entry.actionLabel,
    statuses: entry.statuses, note: entry.note, due: entry.due ? <LocalTime value={entry.due} prefix="Due" /> : 'No due date' };
}

const sections = [
  { id: 'overdue', title: 'Overdue', empty: 'Nothing overdue.' },
  { id: 'thisWeek', title: 'This week', empty: 'Nothing else due this week.' },
  { id: 'later', title: 'Later', empty: 'Nothing due later.' },
] as const;

/** R4: Overdue, This week, Later; counts and empty claims only from a complete inventory. */
export function TodoView({ inventory, now }: { inventory: WorkInventory; now: Date }) {
  const buckets = bucketWork(inventory.entries, now);
  const total = inventory.entries.length;
  const firstOpen = sections.findIndex(section => buckets[section.id].length > 0);
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    <PageHeader title="To do" lead="Your unfinished homework and tests, soonest first. Dates and times use the centre's time." />
    {!inventory.complete && <FailureNotice message="Some of your work couldn't be loaded. Please try again."><Link className="lms-inline-link" href="/todo" prefetch={false}>Retry to do</Link></FailureNotice>}
    {inventory.complete && total === 0 ? <EmptyState title="You're all caught up" message="You have no unfinished work to do." action={<Link className="lms-inline-link" href="/classes">View my classes</Link>} />
      : <>
        {inventory.complete && <p className="lms-metadata">{total} {total === 1 ? 'item' : 'items'} to do</p>}
        {sections.map((section, index) => {
          const rows = buckets[section.id];
          if (!inventory.complete && rows.length === 0) return null;
          const heading = `${section.title}${inventory.complete ? ` (${rows.length})` : ''}`;
          return <section key={section.id} aria-labelledby={`todo-${section.id}`} className="grid gap-3">
            <SecondaryDetails mobileOpen={index === firstOpen} summary={<h2 id={`todo-${section.id}`} className="lms-section-title">{heading}</h2>}>
              {rows.length ? <WorkList label={section.title} headingLevel={3} items={rows.map(workItem)} /> : <p>{section.empty}</p>}
            </SecondaryDetails>
          </section>;
        })}
      </>}
  </div>;
}
