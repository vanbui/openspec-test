import Link from 'next/link';
import { getProgressPage } from './progress-service';
import { ProgressSections } from './progress-results';
import { ProgressFilters } from './progress-filters';
export async function ProgressView({ query, masteryOnly = false }: { query: unknown; masteryOnly?: boolean }) {
  const base = masteryOnly ? '/progress/mastery' : '/progress';
  const result = await getProgressPage(query);
  if (result.status !== 'available') return <section className="space-y-4"><h1 className="lms-page-title">Progress unavailable</h1><p>{result.status === 'not-found' ? 'Check the filters. Choose an end date on or after the start date.' : result.status === 'rate-limited' ? 'Please wait before trying again.' : 'Your progress is not available. Check your session and access, or try again.'}</p><Link prefetch={false} href={base} className="lms-inline-link">Clear filters</Link></section>;
  const data = result.data;
  const params = new URLSearchParams(Object.entries(data.query).filter((pair): pair is [string, string] => typeof pair[1] === 'string'));
  const suffix = params.size ? `?${params}` : '';
  const choices = data.metadata.status === 'available' ? data.metadata.data : { subjects: [], levels: [] };
  return <div className="min-w-0 space-y-6"><h1 className="lms-page-title">{masteryOnly ? 'Knowledge point mastery' : 'Progress'}</h1><p>Your recorded class test history. Practice answers and entrance tests are not included.</p>
    <Link prefetch={false} href={`${masteryOnly ? '/progress' : '/progress/mastery'}${suffix}`} className="lms-inline-link">{masteryOnly ? 'View score trend' : 'View knowledge point mastery'}</Link>
    <ProgressFilters key={`${base}${suffix}`} query={data.query} {...choices} base={base}>
      <ProgressSections key={data.scope} data={data} masteryOnly={masteryOnly} />
    </ProgressFilters>
    <Link prefetch={false} href="/practice" className="lms-inline-link">View practice</Link>
  </div>;
}
