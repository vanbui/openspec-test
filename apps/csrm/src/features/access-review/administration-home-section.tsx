import { ChevronRightIcon, Settings2 } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { LocalInstant } from '@/components/csrm/local-time';
import { RetryableErrorState } from '@/components/states/retryable-error-state';
import { HomeSection, homeLinkRowClassName, homeRowClassName, type HomeSectionCopy } from '@/features/home/home-section';

import {
  COULD_NOT_BE_READ,
  changeAreaLabel,
  changedByLabel,
  isUnreadableChange,
} from './access-review-domain';
import type { ConfigurationChangeItem } from './access-review-schema';

/*
 * The Admin's Home section (22-19; D-24; 22-UI-SPEC §3 and pilot amendment 10), after Needs your action in 11 §5.2's
 * anatomy: three link rows (X-10), the review notes' total, the newest change and Configuration. It is read only when
 * the viewer holds access-review:read, and a failed read fails this section alone (11 §5.4).
 */

export type AdministrationHomeSummary = {
  /** How many role holders carry a review note (the role holders read with notes=any, its total). */
  reviewNotes: number;
  /** The newest change, or null when none is recorded. */
  lastChange: ConfigurationChangeItem | null;
};

export type AdministrationHomeSectionState = { status: 'ready'; data: AdministrationHomeSummary } | { status: 'unavailable' };

const copy: HomeSectionCopy = {
  heading: 'Administration',
  headingId: 'home-administration',
  icon: Settings2,
  description: 'Configuration, access review and recent changes.',
};

function LinkRow({ caption, children, href }: { caption: ReactNode; children: ReactNode; href: string }) {
  return (
    <li className={homeRowClassName}>
      <Link className={homeLinkRowClassName} href={href}>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-medium tabular-nums text-foreground">{children}</span>
          <span className="text-xs text-foreground-secondary">{caption}</span>
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

function TextRow({ children }: { children: ReactNode }) {
  return <li className={homeRowClassName}><p className="text-sm text-foreground-secondary">{children}</p></li>;
}

function ReviewNotesRow({ count }: { count: number }) {
  if (count === 0) {
    return (
      <li className={homeRowClassName}>
        <Link className={homeLinkRowClassName} href="/app/admin/role-holders">
          <span className="min-w-0 flex-1 font-medium text-foreground">Role holders</span>
          <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Link>
        <p className="mt-1 text-sm text-foreground-secondary">No review notes</p>
      </li>
    );
  }
  return (
    <LinkRow caption="Role holders to check in the access review." href="/app/admin/role-holders?notes=any">
      {`${count} review ${count === 1 ? 'note' : 'notes'}`}
    </LinkRow>
  );
}

function LastChangeRow({ change }: { change: ConfigurationChangeItem | null }) {
  if (!change) return <TextRow>No changes recorded yet</TextRow>;
  if (isUnreadableChange(change)) {
    return <LinkRow caption={COULD_NOT_BE_READ} href="/app/admin/change-log">Last change <LocalInstant style="date-time" value={change.createdAt} /></LinkRow>;
  }
  return (
    <LinkRow caption={`${changeAreaLabel(change.area)}: ${change.subjectLabel}`} href="/app/admin/change-log">
      Last change <LocalInstant style="date-time" value={change.createdAt} /> by {changedByLabel(change.changedBy)}
    </LinkRow>
  );
}

export function AdministrationHomeSection({ section }: { section: AdministrationHomeSectionState }) {
  if (section.status === 'unavailable') {
    return <HomeSection copy={copy}><RetryableErrorState density="compact" headingLevel="h3" noun="the administration summary" /></HomeSection>;
  }
  return (
    <HomeSection copy={copy}>
      <ul role="list">
        <ReviewNotesRow count={section.data.reviewNotes} />
        <LastChangeRow change={section.data.lastChange} />
        <LinkRow caption="Scale, appetite, peer review, AI data policy and retention." href="/app/admin/configuration">Configuration</LinkRow>
      </ul>
    </HomeSection>
  );
}
