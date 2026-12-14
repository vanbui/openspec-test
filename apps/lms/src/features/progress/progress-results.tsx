'use client';
import Link from 'next/link';
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { ProgressData } from './progress-service';
import { retryProgress } from './progress-actions';
import { MasteryChart, ScoreTrend, TopicSummary } from './progress-charts';
import { percentageText, type FilterOption } from './progress-model';
import { ProgressFilters } from './progress-filters';
import { EmptyState, FailureNotice, UnavailableSection } from '@/features/shell/states';
import { DescriptionList } from '@/components/page/description-list';
const subscribe = () => () => {};
export function ProgressSections({ data: initial, masteryOnly, filters }: { data: ProgressData; masteryOnly: boolean; filters: { subjects: FilterOption[]; levels: FilterOption[]; base: string; resetKey: string } }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [data, setData] = useState(initial);
  const busy = useRef(false);
  const [pending, setPending] = useState<string>();
  const [refused, setRefused] = useState(false);
  async function retry(section: 'trend' | 'mastery' | 'stats') {
    if (!ready || busy.current || refused) return;
    busy.current = true;
    setPending(section);
    try {
      const result = await retryProgress({ scope: data.scope, query: data.query, section });
      if (result.status !== 'available') { setRefused(true); return; }
      setData(previous => ({ ...previous, [section]: result.data[section] }));
    } catch { setRefused(true); } finally { busy.current = false; setPending(undefined); }
  }
  function error(resource: string, section: 'trend' | 'mastery' | 'stats') {
    return <UnavailableSection tone="error" message={`We could not load your ${resource}. Try loading it again.`} action={<Button type="button" variant="outline" disabled={!ready || !!pending} onClick={() => void retry(section)}>{pending === section ? `Loading ${resource}…` : `Retry ${resource}`}</Button>} />;
  }
  if (refused) return <FailureNotice message="Your progress is not available. Check your session and access, or try again."><Link prefetch={false} href="/progress" className="lms-inline-link">Reload progress</Link></FailureNotice>;
  const { trend, mastery, stats, query } = data;
  const filtered = Object.values(query).some(Boolean);
  const names = data.metadata.status === 'available' ? data.metadata.data : { subjects: [], levels: [] };
  const trendEmpty = trend.status === 'available' && !trend.data.length;
  const masteryEmpty = mastery.status === 'available' && !mastery.data.some(row => row.total > 0);
  const statsEmpty = stats.status !== 'available' || stats.data.count === 0;
  const form = (children: ReactNode) => <ProgressFilters key={filters.resetKey} query={query} subjects={filters.subjects} levels={filters.levels} base={filters.base}>{children}</ProgressFilters>;
  // One empty state instead of empty tables when nothing at all is recorded (P13-15): C7, or C12 for filters.
  if (masteryOnly ? masteryEmpty : trendEmpty && masteryEmpty && statsEmpty) return form(<>
    {filtered ? <EmptyState title="No results match these filters" message="Try a different choice." action={<Link prefetch={false} href={filters.base} className="lms-inline-link">Clear filters</Link>} />
      : <EmptyState title="No progress to show yet" message="Answer a test or a practice question to see your progress." action={<Link prefetch={false} href="/practice" className="lms-inline-link">Choose a subject</Link>} />}
    {!masteryOnly && stats.status !== 'available' && error('subject statistics', 'stats')}
  </>);
  const subject = stats.status === 'available' ? names.subjects.find(option => option.id === stats.data.subjectId)?.label : undefined;
  const level = stats.status === 'available' ? names.levels.find(option => option.id === stats.data.levelId)?.label : undefined;
  // R7: the topic summary leads; a mastery failure suppresses both rankings, a trend failure keeps them.
  return <>
    <section aria-labelledby="topics-heading" className="min-w-0 space-y-4"><h2 id="topics-heading" className="lms-section-title">Topics</h2>
      {mastery.status === 'available' ? <TopicSummary rows={mastery.data} levelId={query.levelId} /> : error('knowledge point evidence', 'mastery')}
    </section>
    {form(<>
    {!masteryOnly && <>{stats.status === 'available' ? <section className="space-y-4"><h2 className="lms-section-title">Subject and level statistics</h2>
      <p>{filtered ? 'For the latest subject and level within these filters.' : 'For the latest subject and level in your history.'}</p>
      <DescriptionList layout="inline" className="flex flex-wrap gap-6" items={[{ term: 'Subject', value: subject }, { term: 'Level', value: level }, { term: 'Scored attempts', value: String(stats.data.count) }, { term: 'Mean score', value: percentageText(stats.data.meanScore) }]} />
    </section> : error('subject statistics', 'stats')}
      {trend.status === 'available' ? <ScoreTrend rows={trend.data} /> : error('score trend', 'trend')}</>}
    {mastery.status === 'available' && <MasteryChart rows={mastery.data} />}
    </>)}
  </>;
}
