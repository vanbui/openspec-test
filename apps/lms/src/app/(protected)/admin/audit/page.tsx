import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/page/page-header';
import { SignOutControl } from '@/components/shell/account-menu';
import { StatePanel } from '@/features/shell/state-panel';
import { LiveMessage, UnavailableSection } from '@/features/shell/states';
import { AuditView } from '@/features/admin/audit/audit-view';
import { auditHref, parseAuditFilters } from '@/features/admin/audit/schema';
import { createAuditService } from '@/features/admin/audit/service';
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return AuditPage({ search: await searchParams });
}
async function AuditPage({ search }: { search: Record<string, string | string[] | undefined> }) {
  const parsed = parseAuditFilters(search);
  if (!parsed.query) return <><PageHeader title="Audit" /><LiveMessage urgent>{parsed.error}</LiveMessage><Link className="lms-inline-link" href="/admin/audit">Clear audit filters</Link></>;
  const path = auditHref(parsed.filters);
  const options = { baseUrl: process.env.LMS_API_BASE_URL };
  const result = await createAuditService(options).list(parsed.filters);
  if (result.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(path)}`);
  if (result.status === 'refused') return <><PageHeader title="Access unavailable" /><UnavailableSection message="Your account does not have access to this page. If you expected access, contact your learning centre." action={<><Link className="lms-inline-link" href="/dashboard">Return to dashboard</Link><SignOutControl /></>} /></>;
  if (result.status !== 'available') return <StatePanel title="Audit" message="We couldn't load audit events. Please try again." retryLabel="Retry audit events" rateLimited={result.status === 'rate-limited'} retryAt={result.status === 'rate-limited' ? result.retryAt : undefined} retry={async () => { 'use server'; return AuditPage({ search }); }}><AuditView filters={parsed.filters} /></StatePanel>;
  const people = await createAuditService(options).choices();
  if (people.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(path)}`);
  const choices = people.status === 'available' ? people.data : [];
  return <><PageHeader title="Audit" /><AuditView filters={parsed.filters} page={result.data} actors={choices} learners={choices.filter(person => person.lmsRoles.includes('Student'))} choicesUnavailable={people.status !== 'available'} /></>;
}
