'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { InsightsOutcome } from './tutor-test-service';
import type { ScoreSummary, CohortRow } from './tutor-test-schema';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { EmptyState, FailureNotice, LiveMessage } from '@/features/shell/states';
import { knowledgePointLabel } from '@/features/progress/progress-model';

type Section<T> = { outcome?: InsightsOutcome<T>; previous?: T; pending: boolean };
type Props = { testId: string; scope: string; denied?: 'refused' | 'expired'; title?: string; className?: string; named?: ReactNode; loadScore: () => Promise<InsightsOutcome<ScoreSummary>>; loadCohort: () => Promise<InsightsOutcome<CohortRow[]>> };
const percent = (value: number | null) => value === null ? 'Unavailable' : `${value}%`;
export function InsightsView(props: Props) {
  // Remount before painting another scope, including when the router reuses this component.
  return <InsightsSession key={`${props.scope}:${props.testId}`} {...props} />;
}
function InsightsSession({ testId, scope, denied, title, className, named, loadScore, loadCohort }: Props) {
  const [blocked, setBlocked] = useState(denied);
  const [now, setNow] = useState(() => Date.now());
  const blockedRef = useRef(!!denied);
  const versions = useRef({ score: 0, cohort: 0 });
  const [score, setScore] = useState<Section<ScoreSummary>>({ pending: true });
  const [cohort, setCohort] = useState<Section<CohortRow[]>>({ pending: true });
  useEffect(() => {
    const deadlines = [score.outcome, cohort.outcome].flatMap(outcome => outcome?.status === 'rate-limited' && outcome.retryAt && outcome.retryAt > now ? [outcome.retryAt] : []);
    if (!deadlines.length) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(1, Math.min(...deadlines) - Date.now())));
    return () => clearTimeout(timer);
  }, [score.outcome, cohort.outcome, now]);
  const scoreHeading = useRef<HTMLHeadingElement>(null), cohortHeading = useRef<HTMLHeadingElement>(null);
  const refuse = useCallback((status: 'refused' | 'expired') => {
    blockedRef.current = true; versions.current.score++; versions.current.cohort++;
    setScore({ pending: false }); setCohort({ pending: false }); setBlocked(status);
  }, []);
  const read = useCallback(async (section: 'score' | 'cohort', focus = false) => {
    if (blockedRef.current) return;
    const version = ++versions.current[section];
    if (section === 'score') setScore(old => ({ ...old, pending: true }));
    else setCohort(old => ({ ...old, pending: true }));
    try {
      const result = await (section === 'score' ? loadScore() : loadCohort());
      if (blockedRef.current || version !== versions.current[section]) return;
      if (['refused', 'expired', 'not-found'].includes(result.status) || (result.status === 'available' && result.scope !== scope)) {
        refuse(result.status === 'expired' ? 'expired' : 'refused'); return;
      }
      if (section === 'score') {
        const outcome = result as InsightsOutcome<ScoreSummary>;
        setScore(old => ({ pending: false, outcome, previous: outcome.status === 'available' ? outcome.data : old.previous }));
      } else {
        const outcome = result as InsightsOutcome<CohortRow[]>;
        setCohort(old => ({ pending: false, outcome, previous: outcome.status === 'available' ? outcome.data : old.previous }));
      }
    } catch {
      if (blockedRef.current || version !== versions.current[section]) return;
      const outcome = { status: 'unavailable' as const, reason: 'network' as const };
      if (section === 'score') setScore(old => ({ ...old, outcome, pending: false }));
      else setCohort(old => ({ ...old, outcome, pending: false }));
    }
    if (focus) (section === 'score' ? scoreHeading : cohortHeading).current?.focus();
  }, [loadScore, loadCohort, refuse, scope]);
  useEffect(() => {
    void read('score'); void read('cohort');
    const storage = (event: StorageEvent) => { if (event.key === null || event.key.includes('auth')) refuse('refused'); };
    const hide = () => refuse('refused');
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('next-auth') : undefined;
    if (channel) channel.onmessage = hide;
    window.addEventListener('storage', storage); window.addEventListener('pagehide', hide);
    return () => { versions.current.score++; versions.current.cohort++; channel?.close(); window.removeEventListener('storage', storage); window.removeEventListener('pagehide', hide); };
  }, [read, refuse]);
  if (blocked) return <section className="space-y-4"><PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/classes', label: 'My classes' }]} current="Test insights" />} title="Test insights unavailable" /><FailureNotice message={blocked === 'expired' ? 'Your session has ended. Sign in again to continue.' : 'Return to your classes to choose an available test.'}><div className="lms-recovery-actions">{blocked === 'expired' && <Link prefetch={false} className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(`/tests/${testId}/insights`)}`}>Sign in again</Link>}<Link prefetch={false} className="lms-inline-link" href="/classes">View my classes</Link></div></FailureNotice></section>;
  const status = <T,>(state: Section<T>, name: string) => <>
    {state.pending && <LiveMessage>Loading {name}…</LiveMessage>}
    {state.previous !== undefined && (state.pending || state.outcome?.status !== 'available') && <LiveMessage>Previous evidence. This view changed. Refresh it to see the latest available information.</LiveMessage>}
    {!state.pending && state.outcome?.status !== 'available' && <LiveMessage urgent>{name === 'score statistics' ? 'Score statistics could not be loaded.' : 'Knowledge point evidence could not be loaded.'}</LiveMessage>}
  </>;
  return <section aria-label="Test insights" className="min-w-0 space-y-6 wrap-anywhere">
    {/* TUT-13 (UI17-17): the test is named in the heading, with its class; the earlier sections follow the named ones. */}
    <PageHeader breadcrumb={<Breadcrumb trail={[{ href: '/classes', label: 'My classes' }]} current="Test insights" />} title={title?.trim() || 'Test insights'} />
    {title ? <p className="lms-metadata">Test insights{className ? ` · ${className}` : ''}</p> : null}
    {named}
    <p>Evidence from submitted module-test attempts by current Students in this test&apos;s linked class.</p>
    <Button variant="outline" onClick={() => { void read('score'); void read('cohort'); }}>Refresh test insights</Button>
    <section aria-labelledby="score-heading" aria-busy={score.pending} className="space-y-4">
      <h2 id="score-heading" ref={scoreHeading} tabIndex={-1} className="lms-section-title">Score statistics</h2>
      {status(score, 'score statistics')}
      {score.previous && <>{score.previous.count === 0 && <EmptyState message="No scored attempts yet." />}<dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[
        ['Scored attempts', score.previous.count], ['Mean score (%)', percent(score.previous.meanScore)], ['Lowest score (%)', percent(score.previous.minScore)], ['Highest score (%)', percent(score.previous.maxScore)],
      ].map(([label, value]) => <div key={label}><dt className="font-medium">{label}</dt><dd>{value}</dd></div>)}</dl></>}
      <p>Mean score is unweighted. Zero-point tests and unscored observations are excluded. Scored attempts counts observations, not Students.</p>
      <Button variant="outline" disabled={score.pending || (score.outcome?.status === 'rate-limited' && (score.outcome.retryAt ?? 0) > now)} onClick={() => void read('score', true)}>Retry score statistics</Button>
    </section>
    <section aria-labelledby="cohort-heading" aria-busy={cohort.pending} className="min-w-0 space-y-4">
      <h2 id="cohort-heading" ref={cohortHeading} tabIndex={-1} className="lms-section-title">Knowledge point evidence</h2>
      {status(cohort, 'knowledge point evidence')}
      <p id="cohort-help">Total counts answer–knowledge-point links, including ungraded links. Correct counts links marked correct. This is evidence, not a percentage of Students.</p>
      <table aria-describedby="cohort-help" className="w-full table-fixed border-collapse text-left lms-metadata">
        <caption className="text-left font-medium">Knowledge point evidence from the linked class</caption>
        <thead><tr>{['Knowledge point', 'Correct', 'Total', 'Mastery (%)'].map(label => <th className="border-b border-border p-1 align-top" scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{cohort.previous?.map(row => <tr key={row.knowledgePointId}><th scope="row" className="border-b border-border p-1 font-normal break-words">{knowledgePointLabel(row.knowledgePoint)}</th><td className="border-b border-border p-1">{row.correct}</td><td className="border-b border-border p-1">{row.total}</td><td className="border-b border-border p-1">{row.total === 0 ? 'No answer evidence yet' : row.mastery === null ? 'Unavailable' : `${Math.round(row.mastery * 100)}%`}</td></tr>)}</tbody>
      </table>
      {cohort.previous?.length === 0 && <EmptyState message="No knowledge point evidence yet." />}
      <Button variant="outline" disabled={cohort.pending || (cohort.outcome?.status === 'rate-limited' && (cohort.outcome.retryAt ?? 0) > now)} onClick={() => void read('cohort', true)}>Retry knowledge point evidence</Button>
    </section>
    <Link prefetch={false} href="/classes" className="lms-inline-link">View my classes</Link>
  </section>;
}
