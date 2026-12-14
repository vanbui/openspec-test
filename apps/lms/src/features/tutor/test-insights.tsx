import Link from 'next/link';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { SecondaryDetails } from '@/components/page/secondary-details';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from '@/features/shell/states';
import { centreDateText } from '@/lib/format';
import type { TestInsights } from './tutor-schema';

const pct = (value: number | null) => value === null ? 'Unavailable' : `${Math.round(value * 10) / 10}%`;
const STATE: Record<TestInsights['students'][number]['state'], string> = { NOT_STARTED: 'Not started', IN_PROGRESS: 'In progress', MISSED: 'Missed', SUBMITTED: 'Submitted' };

/** TUT-13 (UI17-17, UI17-18): the named summary, a distribution with its table, Students lowest first and each question. */
export function TestInsightsSections({ data }: { data: TestInsights }) {
  const { summary, distribution, students, questions } = data;
  const classSize = summary.submitted + summary.notSubmitted;
  const peak = Math.max(1, ...distribution.map(bin => bin.count));
  const range = (bin: { from: number; to: number }) => bin.to === 100 ? `${bin.from}–100%` : `${bin.from}–${bin.to - 1}%`;
  return <div className="min-w-0 space-y-8">
    <section aria-labelledby="insights-summary" className="space-y-3">
      <h2 id="insights-summary" className="lms-section-title">Summary</h2>
      <dl className="grid gap-4 sm:grid-cols-3">
        <div><dt className="font-medium">Submitted</dt><dd>{summary.submitted} of {classSize}</dd></div>
        <div><dt className="font-medium">Mean score</dt><dd>{pct(summary.meanScore)}</dd></div>
        <div><dt className="font-medium">Median score</dt><dd>{pct(summary.medianScore)}</dd></div>
      </dl>
    </section>
    {summary.submitted === 0 ? <EmptyState message="No one has submitted this test yet." detail={`${classSize} ${classSize === 1 ? 'Student is' : 'Students are'} in this class.`} /> : <>
      <section aria-labelledby="insights-distribution" className="space-y-3">
        <h2 id="insights-distribution" className="lms-section-title">Score distribution</h2>
        <svg role="img" aria-labelledby="insights-distribution-title insights-distribution-desc" viewBox="0 0 100 60" className="h-48 w-full text-primary">
          <title id="insights-distribution-title">Score distribution for {data.test.title}</title>
          <desc id="insights-distribution-desc">{distribution.map(bin => `${range(bin)}: ${bin.count}`).join('; ')}</desc>
          {distribution.map((bin, index) => { const height = (bin.count / peak) * 44;
            return <g key={bin.from}><rect x={index * 10 + 1} y={48 - height} width={8} height={height} fill="currentColor" />
              <text x={index * 10 + 5} y={46 - height} textAnchor="middle" fontSize="4" className="fill-foreground">{bin.count || ''}</text>
              <text x={index * 10 + 5} y={55} textAnchor="middle" fontSize="3.2" className="fill-muted-foreground">{bin.from}</text></g>; })}
        </svg>
        <SecondaryDetails summary="Show distribution table" variant="about">
          <ScrollableTable label="Score distribution table"><Table><TableCaption className="sr-only">Students per score range</TableCaption>
            <TableHeader><TableRow><TableHead scope="col">Score range</TableHead><TableHead scope="col">Students</TableHead></TableRow></TableHeader>
            <TableBody>{distribution.map(bin => <TableRow key={bin.from}><TableCell>{range(bin)}</TableCell><TableCell>{bin.count}</TableCell></TableRow>)}</TableBody>
          </Table></ScrollableTable>
        </SecondaryDetails>
      </section>
      <section aria-labelledby="insights-students" className="space-y-3">
        <h2 id="insights-students" className="lms-section-title">Students</h2>
        <ScrollableTable label="Students and scores"><Table><TableCaption className="sr-only">Students, lowest score first</TableCaption>
          <TableHeader><TableRow>{['Student', 'Status', 'Score', 'Submitted'].map(heading => <TableHead key={heading} scope="col">{heading}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{students.map(row => <TableRow key={row.student.documentId}>
            <TableHead scope="row" className="font-normal"><Link prefetch={false} className="lms-inline-link" href={`/students/${row.student.documentId}?classId=${data.test.class.documentId}`}>{row.student.displayName?.trim() || 'Student name unavailable'}</Link></TableHead>
            <TableCell><Badge>{STATE[row.state]}</Badge></TableCell><TableCell>{row.state === 'SUBMITTED' ? pct(row.score) : '—'}</TableCell>
            <TableCell>{centreDateText(row.submittedAt) ?? '—'}</TableCell></TableRow>)}</TableBody>
        </Table></ScrollableTable>
      </section>
      <section aria-labelledby="insights-questions" className="space-y-3">
        <h2 id="insights-questions" className="lms-section-title">Questions</h2>
        <ScrollableTable label="Questions and correct rates"><Table><TableCaption className="sr-only">Correct, incorrect and unanswered per question</TableCaption>
          <TableHeader><TableRow>{['Question', 'Knowledge points', 'Correct', 'Incorrect', 'Unanswered', 'Correct rate'].map(heading => <TableHead key={heading} scope="col">{heading}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{questions.map(row => { const answered = row.correct + row.incorrect + row.unanswered;
            return <TableRow key={row.questionId}><TableHead scope="row" className="font-normal">{row.order}. {row.stem || 'Question text unavailable'}</TableHead>
              <TableCell>{row.knowledgePoints.map(point => point.title).join(', ') || '—'}</TableCell>
              <TableCell>{row.correct}</TableCell><TableCell>{row.incorrect}</TableCell><TableCell>{row.unanswered}</TableCell>
              <TableCell>{answered ? `${Math.round((row.correct / answered) * 100)}%` : '—'}</TableCell></TableRow>; })}</TableBody>
        </Table></ScrollableTable>
      </section>
    </>}
  </div>;
}
