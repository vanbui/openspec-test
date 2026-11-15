import { dateText, knowledgePointLabel, masteryText, percentageText, trendGeometry } from './progress-model';
import type { MasteryRow, TrendPoint } from './progress-schema';
export function ScoreTrend({ rows }: { rows: TrendPoint[] }) {
  const points = trendGeometry(rows);
  return <section className="min-w-0 space-y-4" aria-labelledby="trend-heading"><h2 id="trend-heading" className="lms-section-title">Score trend</h2>
    {points.length > 0 && <svg role="img" aria-labelledby="trend-title" aria-describedby="trend-desc" viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full overflow-visible text-foreground" style={{ height: 'var(--chart-plot-height)' }}>
      <title id="trend-title">Score trend, 0 to 100 percent</title><desc id="trend-desc">Points show recorded scores by date in UTC. Missing scores leave gaps. Exact dates and values follow in the table.</desc>
      <path d="M5 5V95H95" fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" />
      {points.map((point, index) => <g key={index}>
        {point.y !== null && <g data-point strokeLinecap="round" vectorEffect="non-scaling-stroke"><path d={`M${point.x} ${point.y}h0`} stroke="currentColor" strokeWidth="10" vectorEffect="non-scaling-stroke" /><path d={`M${point.x} ${point.y}h0`} stroke="var(--chart-1)" strokeWidth="6" vectorEffect="non-scaling-stroke" /></g>}
        {point.y !== null && index > 0 && points[index - 1].y !== null && <line x1={points[index - 1].x} y1={points[index - 1].y!} x2={point.x} y2={point.y} stroke="currentColor" strokeDasharray="4 2" vectorEffect="non-scaling-stroke" />}
      </g>)}
    </svg>}
    <p>Score axis: 0–100%. Dates are UTC; missing scores leave gaps.</p>
    <div role="region" aria-label="Score trend table" tabIndex={0} className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-left"><caption className="p-4 text-left">Recorded attempts in date order</caption><thead><tr><th scope="col" className="p-4">Attempt / date (UTC)</th><th scope="col" className="p-4">Score (%)</th><th scope="col" className="p-4">Total points</th></tr></thead><tbody>{points.map((row, index) => <tr key={index} className="border-t border-border"><th scope="row" className="break-words p-4 font-normal">{index + 1}. {dateText(row.date)}</th><td className="p-4">{percentageText(row.score)}</td><td className="p-4">{row.totalPoints ?? 'Not provided'}</td></tr>)}</tbody></table></div>
  </section>;
}
export function MasteryChart({ rows }: { rows: MasteryRow[] }) {
  return <section className="min-w-0 space-y-4" aria-labelledby="mastery-heading"><h2 id="mastery-heading" className="lms-section-title">Knowledge point evidence</h2>
    <p>Names are not supplied with this evidence. Rows follow the returned order; this is not a complete curriculum. Mastery is shown on a 0–100% scale.</p>
    <ul className="space-y-4">{rows.map((row, index) => <li key={row.knowledgePointId} className="min-w-0 space-y-2"><p className="break-words">{knowledgePointLabel(index)} — {masteryText(row)}; {row.correct} correct of {row.total} answers</p>
      <svg role="img" aria-labelledby={`mastery-title-${index}`} viewBox="0 0 100 10" preserveAspectRatio="none" className="w-full text-foreground" style={{ height: 'var(--chart-bar-thickness)' }}>
        <title id={`mastery-title-${index}`}>{knowledgePointLabel(index)}: {masteryText(row)}, {row.correct} correct of {row.total} answers</title>
        <rect x="0" y="0" width="100" height="10" fill="var(--muted)" stroke="currentColor" vectorEffect="non-scaling-stroke" />
        {row.mastery !== null && row.mastery > 0 && <rect x="0" y="0" width={row.mastery * 100} height="10" fill="var(--chart-1)" stroke="currentColor" vectorEffect="non-scaling-stroke" />}
      </svg></li>)}</ul>
    <div role="region" aria-label="Knowledge point evidence table" tabIndex={0} className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-left"><caption className="p-4 text-left">Exact knowledge point answer evidence</caption><thead><tr>{['Knowledge point', 'Correct', 'Total', 'Mastery (%)'].map(label => <th key={label} scope="col" className="p-4">{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={row.knowledgePointId} className="border-t border-border"><th scope="row" className="break-words p-4 font-normal">{knowledgePointLabel(index)}</th><td className="p-4">{row.correct}</td><td className="p-4">{row.total}</td><td className="p-4">{masteryText(row)}</td></tr>)}</tbody></table></div>
  </section>;
}
