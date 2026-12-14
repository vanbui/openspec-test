import Link from 'next/link';
import { getProgressPage } from './progress-service';
import { ProgressSections } from './progress-results';
import { SecondaryDetails } from '@/components/page/secondary-details';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
export async function ProgressView({ query, masteryOnly = false }: { query: unknown; masteryOnly?: boolean }) {
  const base = masteryOnly ? '/progress/mastery' : '/progress';
  const result = await getProgressPage(query);
  if (result.status !== 'available') return <section className="space-y-4"><PageHeader title="Progress unavailable" /><p>{result.status === 'not-found' ? 'Check the filters. Choose an end date on or after the start date.' : result.status === 'rate-limited' ? 'Please wait before trying again.' : 'Your progress is not available. Check your session and access, or try again.'}</p><Link prefetch={false} href={base} className="lms-inline-link">Clear filters</Link></section>;
  const data = result.data;
  const params = new URLSearchParams(Object.entries(data.query).filter((pair): pair is [string, string] => typeof pair[1] === 'string'));
  const suffix = params.size ? `?${params}` : '';
  const choices = data.metadata.status === 'available' ? data.metadata.data : { subjects: [], levels: [] };
  return <div className="min-w-0 space-y-6"><PageHeader breadcrumb={masteryOnly ? <Breadcrumb trail={[{ href: '/progress', label: 'Progress' }]} current="Knowledge point mastery" /> : undefined} title={masteryOnly ? 'Knowledge point mastery' : 'Progress'} /><p>How you’re doing in your tests and practice.</p>
    <Link prefetch={false} href={`${masteryOnly ? '/progress' : '/progress/mastery'}${suffix}`} className="lms-inline-link">{masteryOnly ? 'View score trend' : 'View knowledge point mastery'}</Link>
    <ProgressSections key={data.scope} data={data} masteryOnly={masteryOnly} filters={{ ...choices, base, resetKey: `${base}${suffix}` }} />
    {/* C24, always closed. */}
    <SecondaryDetails variant="about" summary="About this data" className="rounded-lg border border-border bg-surface px-4">
      <p className="pb-4">Topic progress includes your submitted test answers and saved practice answers. Test scores show tests only. These answers don't cover your whole course. Dates and times use the centre's time. Date filters use the server's whole days, which may start and end at a different time. Missing scores leave a gap in the chart.</p>
    </SecondaryDetails>
    <Link prefetch={false} href="/practice" className="lms-inline-link">View practice</Link>
  </div>;
}
