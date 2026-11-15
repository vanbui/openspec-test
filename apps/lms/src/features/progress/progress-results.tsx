'use client';
import Link from 'next/link';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import type { ProgressData } from './progress-service';
import { retryProgress } from './progress-actions';
import { MasteryChart, ScoreTrend } from './progress-charts';
import { percentageText } from './progress-model';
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
    return <section role="alert"><p>We could not load your {resource}. Try loading it again.</p><Button type="button" disabled={!ready || !!pending} onClick={() => void retry(section)}>{pending === section ? `Loading ${resource}…` : `Retry ${resource}`}</Button></section>;
  }
  if (refused) return <section role="alert"><p>Your progress is not available. Check your session and access, or try again.</p><Link prefetch={false} href="/progress" className="lms-inline-link">Reload progress</Link></section>;
  const { trend, mastery, stats, query } = data;
  const filtered = Object.values(query).some(Boolean);
  return <>
    {!masteryOnly && <>{stats.status === 'available' ? <section className="space-y-4"><h2 className="lms-section-title">Subject and level statistics</h2><p>{filtered ? 'Statistics cover the latest eligible subject and level within these filters.' : 'Statistics use the latest eligible subject and level in your own history.'}</p><p>Subject: {data.metadata.status === 'available' ? data.metadata.data.subjects.find(option => option.id === stats.data.subjectId)?.label ?? 'Subject name unavailable' : 'Subject name unavailable'}; level: {data.metadata.status === 'available' ? data.metadata.data.levels.find(option => option.id === stats.data.levelId)?.label ?? 'Level name unavailable' : 'Level name unavailable'}</p><dl className="flex flex-wrap gap-6"><div><dt>Scored attempts</dt><dd>{stats.data.count}</dd></div><div><dt>Mean score</dt><dd>{percentageText(stats.data.meanScore)}</dd></div></dl></section> : error('subject statistics', 'stats')}
      {trend.status === 'available' ? <>{!trend.data.length && <p>{filtered ? 'No recorded answers match these filters.' : 'Your progress starts with your first recorded answer.'}</p>}<ScoreTrend rows={trend.data} /></> : error('score trend', 'trend')}</>}
    {mastery.status === 'available' ? <>{!mastery.data.length && <p>No knowledge point evidence yet.</p>}<MasteryChart rows={mastery.data} /></> : error('knowledge point evidence', 'mastery')}
  </>;
}
