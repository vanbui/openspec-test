import type { ProfileField, ProfileResult } from './profile-service';
import { SectionRefusal, StatePanel, type SectionRetry } from '@/features/shell/state-panel';
import { Skeleton } from '@/components/ui/skeleton';

function DefinitionList({ fields }: { fields: ProfileField[] }) {
  return <dl className="lms-definition-list">{fields.map(field => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>;
}

export function LearnerDetails({ result, retry, dashboardAllowed }: { result: ProfileResult; retry: SectionRetry; dashboardAllowed: boolean }) {
  if (result.status === 'available') return <DefinitionList fields={result.data} />;
  if (result.status === 'absent') return <div className="lms-state-panel"><h3 className="lms-section-title">No learner details</h3><p>Your account is available, but no learner profile is linked. If you expected learner details, contact your learning centre.</p></div>;
  if (result.status === 'refused') return <SectionRefusal dashboardAllowed={dashboardAllowed} />;
  if (result.status === 'expired') return null;
  return <StatePanel message="We couldn’t load your learner details. Please try again." retryLabel="Retry learner details" retry={retry} rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} />;
}

export function ProfileView({ identity, learner, retry, dashboardAllowed }: { identity: ProfileField[]; learner: ProfileResult; retry: SectionRetry; dashboardAllowed: boolean }) {
  return <>
    <h1 className="lms-page-title" tabIndex={-1}>Profile</h1>
    <div className="grid min-w-0 gap-8 lg:grid-cols-2">
      <section aria-labelledby="identity-title" className="lms-profile-identity content-start">
        <h2 id="identity-title" className="lms-section-title">Identity</h2>
        <DefinitionList fields={identity} />
        <p>Identity details are managed by Keycloak.</p>
      </section>
      <section aria-labelledby="learner-title" className="grid min-w-0 content-start gap-6">
        <h2 id="learner-title" className="lms-section-title">Learner details</h2>
        <LearnerDetails result={learner} retry={retry} dashboardAllowed={dashboardAllowed} />
      </section>
    </div>
  </>;
}

export function ProfileSkeleton() {
  return <section aria-busy="true" aria-label="Loading learner details">
    <p role="status" aria-live="polite">Loading learner details</p>
    <div className="grid gap-8 lg:grid-cols-2" aria-hidden="true">{[0, 1].map(group => <div className="grid gap-6" key={group}>{[0, 1, 2].map(row => <div className="grid gap-2" key={row}><Skeleton className="h-5 w-full" /><Skeleton className="h-6 w-full" /></div>)}</div>)}</div>
  </section>;
}
