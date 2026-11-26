import { ScrollableTable } from '@/components/page/scrollable-table';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { utcDateText } from '@/lib/format';
import { knowledgePointLabel, masteryText, percentageText, trendGeometry } from './progress-model';
import type { MasteryRow, TrendPoint } from './progress-schema';
import { LocalTime } from '@/components/page/local-time';
export function ScoreTrend({ rows }: { rows: TrendPoint[] }) {
  const points = trendGeometry(rows);
  return <section className="min-w-0 space-y-4" aria-labelledby="trend-heading"><h2 id="trend-heading" className="lms-section-title">Score trend</h2>
    {!points.length ? <p>No recorded scores yet.</p> : <><div className="grid min-w-0 grid-cols-[auto_1fr] gap-x-2 gap-y-1">
    <div aria-hidden="true" className="lms-metadata flex flex-col justify-between text-right text-muted-foreground" style={{ height: 'var(--chart-plot-height)' }}><span>100%</span><span>50%</span><span>0%</span></div>
    <svg role="img" aria-labelledby="trend-title" aria-describedby="trend-desc" viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full overflow-visible text-foreground" style={{ height: 'var(--chart-plot-height)' }}>
      <title id="trend-title">Score trend, 0 to 100 percent</title><desc id="trend-desc">Points show recorded scores by date. Missing scores leave gaps. The table below lists every date and score.</desc>
      <path d="M5 5V95H95" fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" />
      {points.map((point, index) => <g key={index}>
        {point.y !== null && <g data-point strokeLinecap="round" vectorEffect="non-scaling-stroke"><path d={`M${point.x} ${point.y}h0`} stroke="currentColor" strokeWidth="10" vectorEffect="non-scaling-stroke" /><path d={`M${point.x} ${point.y}h0`} stroke="var(--chart-1)" strokeWidth="6" vectorEffect="non-scaling-stroke" /></g>}
        {point.y !== null && index > 0 && points[index - 1].y !== null && <line x1={points[index - 1].x} y1={points[index - 1].y!} x2={point.x} y2={point.y} stroke="currentColor" strokeDasharray="4 2" vectorEffect="non-scaling-stroke" />}
      </g>)}
    </svg>
    <span />
    <div aria-hidden="true" className="lms-metadata flex justify-between gap-4 text-muted-foreground"><span>{utcDateText(points[0].date)}</span>{points.length > 1 && utcDateText(points[points.length - 1].date) !== utcDateText(points[0].date) && <span>{utcDateText(points[points.length - 1].date)}</span>}</div>
    </div>
    <ScrollableTable label="Score trend table"><Table><TableCaption className="text-foreground">Recorded attempts in date order</TableCaption><TableHeader><TableRow><TableHead scope="col">Attempt / date</TableHead><TableHead scope="col">Score (%)</TableHead><TableHead scope="col">Total points</TableHead></TableRow></TableHeader><TableBody>{points.map((row, index) => <TableRow key={index}><TableHead scope="row" className="whitespace-normal text-foreground font-normal">{index + 1}. <LocalTime value={row.date} /></TableHead><TableCell>{percentageText(row.score)}</TableCell><TableCell>{row.totalPoints ?? 'Not recorded'}</TableCell></TableRow>)}</TableBody></Table></ScrollableTable></>}
  </section>;
}
export function MasteryChart({ rows }: { rows: MasteryRow[] }) {
  return <section className="min-w-0 space-y-4" aria-labelledby="mastery-heading"><h2 id="mastery-heading" className="lms-section-title">Knowledge point evidence</h2>
    {!rows.length ? <p>No knowledge point evidence yet.</p> : <><ul className="space-y-4">{rows.map((row, index) => <li key={row.knowledgePointId} className="min-w-0 space-y-2"><p className="break-words">{knowledgePointLabel(index)} — {masteryText(row)}; {row.correct} correct of {row.total} answers</p>
      <svg role="img" aria-labelledby={`mastery-title-${index}`} viewBox="0 0 100 10" preserveAspectRatio="none" className="w-full text-foreground" style={{ height: 'var(--chart-bar-thickness)' }}>
        <title id={`mastery-title-${index}`}>{knowledgePointLabel(index)}: {masteryText(row)}, {row.correct} correct of {row.total} answers</title>
        <rect x="0" y="0" width="100" height="10" fill="var(--muted)" stroke="currentColor" vectorEffect="non-scaling-stroke" />
        {row.mastery !== null && row.mastery > 0 && <rect x="0" y="0" width={row.mastery * 100} height="10" fill="var(--chart-1)" stroke="currentColor" vectorEffect="non-scaling-stroke" />}
      </svg></li>)}</ul>
    <ScrollableTable label="Knowledge point evidence table"><Table><TableCaption className="text-foreground">Exact knowledge point answer evidence</TableCaption><TableHeader><TableRow>{['Knowledge point', 'Correct', 'Total', 'Mastery (%)'].map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map((row, index) => <TableRow key={row.knowledgePointId}><TableHead scope="row" className="whitespace-normal text-foreground font-normal">{knowledgePointLabel(index)}</TableHead><TableCell>{row.correct}</TableCell><TableCell>{row.total}</TableCell><TableCell>{masteryText(row)}</TableCell></TableRow>)}</TableBody></Table></ScrollableTable></>}
  </section>;
}
