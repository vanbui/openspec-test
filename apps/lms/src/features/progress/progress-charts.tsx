import Link from 'next/link';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { SecondaryDetails } from '@/components/page/secondary-details';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { centreDateText } from '@/lib/format';
import { answersText, groupBySubject, knowledgePointLabel, masteryText, percentageText, subjectTrends, testTitle, topicSummary, trendGeometry, type SubjectTrend, type TopicSummaryRow } from './progress-model';
import type { MasteryRow, TrendPoint } from './progress-schema';
import { LocalTime } from '@/components/page/local-time';

function TopicRow({ row }: { row: TopicSummaryRow }) {
  return <li className="min-w-0 space-y-1 rounded-lg border border-border bg-card p-4">
    <p className="font-medium wrap-anywhere">{row.title ?? 'Topic details unavailable'}{row.subject && <span className="lms-metadata font-normal"> · {row.subject}</span>}</p>
    <p>{answersText(row)}</p>
    {row.total === 1 && <p className="lms-metadata">Based on 1 answer.</p>}
    {row.href && row.title && <Link prefetch={false} href={row.href} className="lms-inline-link inline-flex min-h-11 items-center">Practise {row.title}</Link>}
  </li>;
}
/** R7: the focal summary. Observed, named evidence only; no diagnosis and no invented level. */
export function TopicSummary({ rows, levelId }: { rows: MasteryRow[]; levelId?: string }) {
  const { weakest, strongest } = topicSummary(rows, levelId);
  if (!weakest.length) return <p>Answer a test or a practice question to see your progress.</p>;
  return <div className="grid min-w-0 gap-6 lg:grid-cols-2">
    <section aria-labelledby="topics-practise" className="min-w-0 space-y-3"><h3 id="topics-practise" className="font-medium">Topics to practise</h3><ul className="space-y-3">{weakest.map(row => <TopicRow key={row.id} row={row} />)}</ul></section>
    {strongest.length > 0 && <section aria-labelledby="topics-strongest" className="min-w-0 space-y-3"><h3 id="topics-strongest" className="font-medium">Your strongest topics</h3><ul className="space-y-3">{strongest.map(row => <TopicRow key={row.id} row={row} />)}</ul></section>}
  </div>;
}

function SubjectScoreTrend({ trend, index }: { trend: SubjectTrend; index: number }) {
  const points = trendGeometry(trend.points);
  const valid = points.filter(point => point.y !== null).length;
  const heading = `subject-trend-${index}`;
  // Named "{subject} test scores" so it never duplicates the subject's region in All topic results (landmark-unique).
  return <section className="min-w-0 space-y-3" aria-label={`${trend.subject} test scores`}>
    <h3 id={heading} className="font-medium">{trend.subject}</h3>
    {valid === 0 ? <p>No progress to show yet. Answer a test to see your scores.</p> : <div className="grid min-w-0 grid-cols-[auto_1fr] gap-x-2 gap-y-1">
      <div aria-hidden="true" className="lms-metadata flex flex-col justify-between text-right text-muted-foreground" style={{ height: 'var(--chart-plot-height)' }}><span>100%</span><span>50%</span><span>0%</span></div>
      <svg role="img" aria-labelledby={`${heading}-title`} aria-describedby={`${heading}-desc`} viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full overflow-visible text-foreground" style={{ height: 'var(--chart-plot-height)' }}>
        <title id={`${heading}-title`}>{trend.subject} test scores, 0 to 100 percent</title>
        <desc id={`${heading}-desc`}>Points show each test score in the order you submitted. A missing score leaves a gap. Show test scores lists every test and score.</desc>
        <path d="M5 5V95H95" fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" />
        {points.map((point, at) => <g key={point.test.documentId}>
          {point.y !== null && <g data-point strokeLinecap="round" vectorEffect="non-scaling-stroke"><path d={`M${point.x} ${point.y}h0`} stroke="currentColor" strokeWidth="10" vectorEffect="non-scaling-stroke" /><path d={`M${point.x} ${point.y}h0`} stroke="var(--chart-1)" strokeWidth="6" vectorEffect="non-scaling-stroke" /></g>}
          {point.y !== null && at > 0 && points[at - 1].y !== null && <line x1={points[at - 1].x} y1={points[at - 1].y!} x2={point.x} y2={point.y} stroke="currentColor" strokeDasharray="4 2" vectorEffect="non-scaling-stroke" />}
        </g>)}
      </svg>
      <span />
      <div aria-hidden="true" className="lms-metadata flex justify-between gap-4 text-muted-foreground"><span>{centreDateText(points[0].date)}</span>{points.length > 1 && centreDateText(points[points.length - 1].date) !== centreDateText(points[0].date) && <span>{centreDateText(points[points.length - 1].date)}</span>}</div>
    </div>}
    {valid === 1 && <p>Complete another test to see a trend.</p>}
    {/* P16-20 supersedes P13-15: the table stays in the DOM behind a named disclosure, closed on phones. */}
    <SecondaryDetails summary="Show test scores">
      <ScrollableTable label={`${trend.subject} test scores table`}><Table><TableCaption className="text-foreground">{trend.subject} test scores in the order you submitted them</TableCaption>
        <TableHeader><TableRow><TableHead scope="col">Test</TableHead><TableHead scope="col">Submitted</TableHead><TableHead scope="col">Score (%)</TableHead><TableHead scope="col">Maximum marks</TableHead></TableRow></TableHeader>
        <TableBody>{points.map(point => <TableRow key={point.test.documentId}><TableHead scope="row" className="whitespace-normal text-foreground font-normal">{testTitle(point)}</TableHead><TableCell><LocalTime value={point.date} /></TableCell><TableCell>{percentageText(point.score)}</TableCell><TableCell>{point.totalPoints ?? 'Unavailable'}</TableCell></TableRow>)}</TableBody></Table></ScrollableTable>
    </SecondaryDetails>
  </section>;
}
/** P16-13: one named trend per subject; tests only, never practice. */
export function ScoreTrend({ rows }: { rows: TrendPoint[] }) {
  const trends = subjectTrends(rows);
  return <section className="min-w-0 space-y-4" aria-labelledby="trend-heading"><h2 id="trend-heading" className="lms-section-title">Test scores</h2>
    {!trends.length ? <p>No recorded scores yet.</p> : trends.map((trend, index) => <SubjectScoreTrend key={trend.subjectId} trend={trend} index={index} />)}
  </section>;
}
/** The full topic history, secondary to the summary. */
export function MasteryChart({ rows }: { rows: MasteryRow[] }) {
  const groups = groupBySubject(rows);
  if (!rows.length) return <p>No topic results yet.</p>;
  return <SecondaryDetails summary="All topic results"><div className="min-w-0 space-y-4">{groups.map((group, groupIndex) => <section key={group.subject} className="min-w-0 space-y-3" aria-labelledby={`mastery-subject-${groupIndex}`}>
      <h3 id={`mastery-subject-${groupIndex}`} className="font-medium">{group.subject}</h3>
      <ul className="space-y-4">{group.rows.map(row => <li key={row.knowledgePointId} className="min-w-0 space-y-2"><p className="break-words">{knowledgePointLabel(row.knowledgePoint)}: {masteryText(row)}, {row.correct} correct out of {row.total}</p>
      <svg role="img" aria-labelledby={`mastery-title-${row.knowledgePointId}`} viewBox="0 0 100 10" preserveAspectRatio="none" className="w-full text-foreground" style={{ height: 'var(--chart-bar-thickness)' }}>
        <title id={`mastery-title-${row.knowledgePointId}`}>{knowledgePointLabel(row.knowledgePoint)}: {masteryText(row)}, {row.correct} correct out of {row.total}</title>
        <rect x="0" y="0" width="100" height="10" fill="var(--muted)" stroke="currentColor" vectorEffect="non-scaling-stroke" />
        {row.mastery !== null && row.mastery > 0 && <rect x="0" y="0" width={row.mastery * 100} height="10" fill="var(--chart-1)" stroke="currentColor" vectorEffect="non-scaling-stroke" />}
      </svg></li>)}</ul></section>)}
    <ScrollableTable label="Topic results table"><Table><TableCaption className="text-foreground">Topic results by subject</TableCaption><TableHeader><TableRow>{['Subject', 'Topic', 'Correct', 'Total', 'Mastery (%)'].map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader><TableBody>{groups.flatMap(group => group.rows.map(row => <TableRow key={row.knowledgePointId}><TableCell>{group.subject}</TableCell><TableHead scope="row" className="whitespace-normal text-foreground font-normal">{knowledgePointLabel(row.knowledgePoint)}</TableHead><TableCell>{row.correct}</TableCell><TableCell>{row.total}</TableCell><TableCell>{masteryText(row)}</TableCell></TableRow>))}</TableBody></Table></ScrollableTable>
  </div></SecondaryDetails>;
}
