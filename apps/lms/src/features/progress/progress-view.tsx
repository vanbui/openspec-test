import Link from 'next/link';
import { getProgressPage } from './progress-service';
import { ProgressSections } from './progress-results';
import { ProgressFilters } from './progress-filters';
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
  return <div className="min-w-0 space-y-6"><PageHeader breadcrumb={masteryOnly ? <Breadcrumb trail={[{ href: '/progress', label: 'Progress' }]} current="Knowledge point mastery" /> : undefined} title={masteryOnly ? 'Knowledge point mastery' : 'Progress'} /><p>How you’re doing in your class tests.</p>
    <Link prefetch={false} href={`${masteryOnly ? '/progress' : '/progress/mastery'}${suffix}`} className="lms-inline-link">{masteryOnly ? 'View score trend' : 'View knowledge point mastery'}</Link>
    <ProgressFilters key={`${base}${suffix}`} query={data.query} {...choices} base={base}>
      <ProgressSections key={data.scope} data={data} masteryOnly={masteryOnly} />
    </ProgressFilters>
    <details className="rounded-lg border border-border bg-surface p-4">
      <summary className="lms-inline-link cursor-pointer">About this data</summary>
      <ul className="mt-4 list-disc space-y-2 pl-6">
        <li>Progress shows your class tests. Practice answers and entrance tests are not counted.</li>
        <li>Dates are shown in UTC, and a filter date covers the whole day.</li>
        <li>Knowledge points are numbered in the order they were recorded. Their names aren’t available yet, and the list isn’t your whole course.</li>
        <li>Subject and level choices come from your practice sets, so a subject may be missing from the filters.</li>
        <li>A missing score leaves a gap in the trend.</li>
      </ul>
    </details>
    <Link prefetch={false} href="/practice" className="lms-inline-link">View practice</Link>
  </div>;
}
