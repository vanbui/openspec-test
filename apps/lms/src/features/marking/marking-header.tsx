import { CircleAlert, CircleCheck, CircleDashed, LoaderCircle } from 'lucide-react';
import { DescriptionList } from '@/components/page/description-list';
import type { Ref } from 'react';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { LiveMessage } from '@/features/shell/states';
import type { TutorMarking } from './marking-schema';
import { LocalTime } from '@/components/page/local-time';

type MarkingHeaderProps = {
  title: string;
  status: string;
  statusHeading: Ref<HTMLHeadingElement>;
  /** UI17-11: the queue this item was opened from (filters and sort kept). */
  queueHref?: string;
};

export function MarkingHeader({
  title,
  status,
  statusHeading,
  queueHref = '/marking',
}: MarkingHeaderProps) {
  return (
    <>
      <PageHeader
        breadcrumb={
          // Full navigation is intentional (C-12): the capture-phase departure guard
          // and the beforeunload warning protect unsaved marking on this anchor.
          <Breadcrumb
            trail={[{ href: queueHref, label: 'Marking' }]}
            current={title}
            fullNavigation
          />
        }
        title={title}
        headingTabIndex={-1}
        headingRef={statusHeading}
      />
      <LiveMessage aria-live="polite" className="flex items-center gap-2">
        <StatusIcon status={status} />
        {status}
      </LiveMessage>
    </>
  );
}

export function MarkingMetadata({ base, className }: { base: TutorMarking; className?: string }) {
  return (
    <DescriptionList
      items={[
        { term: 'Class', value: className },
        { term: 'Student', value: base.student.displayName },
        {
          term: 'Published at',
          value:
            base.published && base.releasedAt ? (
              <LocalTime value={base.releasedAt} />
            ) : undefined,
        },
      ]}
    />
  );
}

/** Decorative only: the status text always carries the meaning. */
function StatusIcon({ status }: { status: string }) {
  const Icon = status.endsWith('…')
    ? LoaderCircle
    : /not saved|Not published · No marking/.test(status)
      ? /Changes not saved|Marking not saved/.test(status)
        ? CircleAlert
        : CircleDashed
      : CircleCheck;
  return <Icon aria-hidden="true" className="lms-state-icon" />;
}
