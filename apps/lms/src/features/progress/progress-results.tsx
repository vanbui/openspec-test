'use client';
import Link from 'next/link';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import type { ProgressData } from './progress-service';
import { retryProgress } from './progress-actions';
import { MasteryChart, ScoreTrend } from './progress-charts';
import { percentageText } from './progress-model';
import { EmptyState, FailureNotice, UnavailableSection } from '@/features/shell/states';
import { DescriptionList } from '@/components/page/description-list';
const subscribe = () => () => {};
export function ProgressSections({ data: initial, masteryOnly }: { data: ProgressData; masteryOnly: boolean }) {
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
  const empty = filtered ? 'No recorded answers match these filters.' : 'Your progress starts with your first recorded answer.';
  const trendEmpty = trend.status === 'available' && !trend.data.length;
  const masteryEmpty = mastery.status === 'available' && !mastery.data.length;
  const statsEmpty = stats.status !== 'available' || stats.data.count === 0;
  // One empty state instead of empty tables when nothing at all is recorded (P13-15).
  if (masteryOnly ? masteryEmpty : trendEmpty && masteryEmpty && statsEmpty) return <>
    <EmptyState message={masteryOnly && !filtered ? 'No knowledge point evidence yet.' : empty} />
    {!masteryOnly && stats.status !== 'available' && error('subject statistics', 'stats')}
  </>;
  const subject = stats.status === 'available' ? names.subjects.find(option => option.id === stats.data.subjectId)?.label : undefined;
  const level = stats.status === 'available' ? names.levels.find(option => option.id === stats.data.levelId)?.label : undefined;
  return <>
    {!masteryOnly && <>{stats.status === 'available' ? <section className="space-y-4"><h2 className="lms-section-title">Subject and level statistics</h2>
      <p>{filtered ? 'For the latest subject and level within these filters.' : 'For the latest subject and level in your history.'}</p>
      <DescriptionList layout="inline" className="flex flex-wrap gap-6" items={[{ term: 'Subject', value: subject }, { term: 'Level', value: level }, { term: 'Scored attempts', value: String(stats.data.count) }, { term: 'Mean score', value: percentageText(stats.data.meanScore) }]} />
    </section> : error('subject statistics', 'stats')}
      {trend.status === 'available' ? <ScoreTrend rows={trend.data} /> : error('score trend', 'trend')}</>}
    {mastery.status === 'available' ? <MasteryChart rows={mastery.data} /> : error('knowledge point evidence', 'mastery')}
  </>;
}
