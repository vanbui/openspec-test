import type { ProfileField, ProfileResult } from './profile-service';
import { SectionRefusal, type SectionRetry, StatePanel } from '@/features/shell/state-panel';
import { EmptyState, FailureNotice, LoadingState } from '@/features/shell/states';
import { canRetryFailure } from '@/features/shell/result';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/page/page-header';
import { DescriptionList } from '@/components/page/description-list';

function DefinitionList({ fields }: { fields: ProfileField[] }) {
  return <DescriptionList items={fields.map(field => ({ term: field.label, value: field.value }))} />;
}

export function LearnerDetails({ result, retry, dashboardAllowed }: { result: ProfileResult; retry: SectionRetry; dashboardAllowed: boolean }) {
  if (result.status === 'available') return <DefinitionList fields={result.data} />;
  if (result.status === 'absent') return <EmptyState headingLevel={3} title="No learner details" message="Your account is available, but no learner profile is linked. If you expected learner details, contact your learning centre." />;
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed={dashboardAllowed} />;
  if (result.status === 'expired') return null;
  if (!canRetryFailure(result)) return <FailureNotice message="We couldn’t load your learner details." />;
  return <StatePanel message="We couldn’t load your learner details. Please try again." retryLabel="Retry learner details" retry={retry} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
}

/** `learner` is omitted for a Tutor without Student enrolment (P10-04): the page then shows Identity alone. */
export function ProfileView({ identity, learner, retry, dashboardAllowed }: { identity: ProfileField[]; learner?: ProfileResult; retry: SectionRetry; dashboardAllowed: boolean }) {
  return <>
    <PageHeader title="Profile" headingTabIndex={-1} />
    <div className={learner ? 'grid min-w-0 gap-8 lg:grid-cols-2' : 'grid min-w-0 gap-8'}>
      <section aria-labelledby="identity-title" className="lms-profile-identity content-start">
        <h2 id="identity-title" className="lms-section-title">Identity</h2>
        <DefinitionList fields={identity} />
        <p>Your name and email come from your organisation’s sign-in. Contact your learning centre to change them.</p>
      </section>
      {learner && <section aria-labelledby="learner-title" className="grid min-w-0 content-start gap-6">
        <h2 id="learner-title" className="lms-section-title">Learner details</h2>
        <LearnerDetails result={learner} retry={retry} dashboardAllowed={dashboardAllowed} />
      </section>}
    </div>
  </>;
}

export function ProfileSkeleton() {
  return <LoadingState label="your profile" className="">
    <div className="grid gap-8 lg:grid-cols-2" aria-hidden="true">{[0, 1].map(group => <div className="grid gap-6" key={group}>{[0, 1, 2].map(row => <div className="grid gap-2" key={row}><Skeleton className="h-5 w-full" /><Skeleton className="h-6 w-full" /></div>)}</div>)}</div>
  </LoadingState>;
}
