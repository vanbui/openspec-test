import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/page/page-header';
import { SecondaryDetails } from '@/components/page/secondary-details';
import { WorkList, type WorkItem } from '@/components/page/work-list';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { EmptyState, UnavailableSection } from '@/features/shell/states';
import { ChildSwitcher } from './child-switcher';
import { WORK_STATE_TEXT, childHref, childTabs, classesText, dueText, fullName, resultLine, scoreText, yearText, type ChildTab } from './family-model';
import type { ChildRow, ResultRow, WorkRow } from './family-schema';

/** UI20-04: breadcrumb, the child's name and year, the page links and the sibling switcher. */
export function ChildFrame({ child, family, tab, children }: { child: ChildRow; family: ChildRow[]; tab: ChildTab; children: ReactNode }) {
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/children', label: 'My children' }]} current={child.firstName || 'Child'} />}
      title={fullName(child) || 'Child'} lead={yearText(child.yearLevel)} headingTabIndex={-1}
      actions={<ChildSwitcher current={child.documentId} tab={tab} options={family.map(row => ({ id: row.documentId, label: fullName(row) }))} />} />
    <nav aria-label={`${child.firstName}'s pages`} className="-mx-1 overflow-x-auto">
      <ul className="flex min-w-max gap-1 px-1">
        {childTabs.map(entry => <li key={entry.segment}>
          <Link href={childHref(child.documentId, entry.segment)} aria-current={entry.segment === tab ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center rounded-md px-3 ${entry.segment === tab ? 'bg-secondary font-medium text-secondary-foreground' : 'lms-inline-link'}`}>{entry.label}</Link>
        </li>)}
      </ul>
    </nav>
    {children}
  </div>;
}

/** UI20-02/03: one card per linked child. */
export function ChildCards({ family, lines }: { family: ChildRow[]; lines?: Record<string, string[]> }) {
  if (!family.length) return <EmptyState message="No children are linked to your account. Contact the centre if this looks wrong." />;
  return <ul className="grid min-w-0 gap-4 md:grid-cols-2" aria-label="Your children">
    {family.map(child => <li key={child.documentId} className="grid min-w-0 gap-2 rounded-lg border border-border bg-card p-4">
      <h3 className="lms-section-title">{fullName(child)}</h3>
      <p className="lms-metadata">{[yearText(child.yearLevel), classesText(child)].filter(Boolean).join(' · ')}</p>
      {(lines?.[child.documentId] ?? []).map(line => <p key={line} className="lms-body">{line}</p>)}
      <Link className="lms-inline-link inline-flex min-h-11 items-center" href={childHref(child.documentId)}>View {child.firstName}</Link>
    </li>)}
  </ul>;
}

/** UI20-07: due work with the child's state as text, never a link into the child's work. */
export function ChildWorkList({ rows, label }: { rows: readonly WorkRow[]; label: string }) {
  const items: WorkItem[] = rows.map(row => ({ key: `${row.kind}-${row.documentId}`, kind: row.kind === 'HOMEWORK' ? 'homework' : 'test', title: row.title,
    context: row.class.name, due: dueText(row.dueAt), statuses: [{ label: WORK_STATE_TEXT[row.state], tone: row.state === 'MARKED' ? 'success' : row.state === 'SUBMITTED' ? 'info' : 'neutral' }] }));
  return <WorkList items={items} label={label} />;
}

/** UI20-08: published marks and submitted scores only; feedback behind a disclosure. */
export function ChildResultsList({ rows, firstName }: { rows: readonly ResultRow[]; firstName: string }) {
  return <ul className="grid min-w-0 gap-3" aria-label={`${firstName}'s results`}>
    {rows.map(row => <li key={`${row.kind}-${row.documentId}`} className="grid min-w-0 gap-2 rounded-lg border border-border bg-card p-4">
      <h3 className="lms-section-title">{row.title}</h3>
      <p className="lms-metadata">{[row.class.name, row.kind === 'WRITING' ? 'Writing homework' : 'Online test'].join(' · ')}</p>
      <p className="lms-body">{scoreText(row) ?? 'No score'}</p>
      <p className="lms-metadata">{resultLine(row).split(' · ').slice(-1)[0]}</p>
      {row.feedback && <SecondaryDetails summary="Read the Tutor's feedback"><p className="lms-body whitespace-pre-line">{row.feedback}</p></SecondaryDetails>}
    </li>)}
  </ul>;
}

/** A child page whose reads failed: a retry, never another child's data. */
export function ChildUnavailable({ href, what }: { href: string; what: string }) {
  return <div className="grid min-w-0 gap-6"><PageHeader title="My children" headingTabIndex={-1} />
    <UnavailableSection announce="status" message={`We couldn't load ${what}. Try again.`} action={<Link className="lms-inline-link" href={href} prefetch={false}>Retry</Link>} /></div>;
}
