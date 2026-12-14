import type { WorkStatus } from '@/components/page/work-list';
import type { ListedTest } from '@/features/tests/test-schema';
import type { Homework } from '@/features/writing/writing-schema';

/**
 * One released result: a published writing mark or an own submitted test (P18-10, P18-15). Plain by design: the
 * homework list carries a release time and never a mark (P13-11), so writing shows "Feedback ready" and no score;
 * a test shows the own score the list already carries. No feedback or answers enter this model (P13-03).
 */
export type ResultItem = {
  key: string; kind: 'feedback' | 'test'; title: string; href: string; context?: string;
  date?: { prefix: 'Published' | 'Submitted'; value: string }; status: WorkStatus; score?: string;
};

const time = (value: string | null | undefined) => { const parsed = value ? Date.parse(value) : Number.NaN; return Number.isFinite(parsed) ? parsed : undefined; };
const scoreText = (score: number | null) => score === null ? undefined : `${Math.round(score * 100) / 100}%`;

export function selectResults(sources: { homeworks?: readonly Homework[]; tests?: readonly ListedTest[]; classOf?: ReadonlyMap<string, string> }, now: Date): ResultItem[] {
  const at = now.getTime();
  const rows: (ResultItem & { at: number })[] = [];
  for (const homework of sources.homeworks ?? []) {
    for (const submission of homework.submissions) {
      const released = time(submission.releasedAt);
      if (released === undefined || released > at) continue;
      rows.push({ key: `feedback:${submission.documentId}`, kind: 'feedback', title: homework.title?.trim() || 'Writing homework', href: `/homework/${homework.documentId}`,
        context: sources.classOf?.get(homework.documentId), date: { prefix: 'Published', value: submission.releasedAt! },
        status: { label: 'Feedback ready', tone: 'success' }, at: released });
    }
  }
  for (const test of sources.tests ?? []) {
    const own = test.ownAttempt;
    if (own?.state !== 'SUBMITTED') continue;
    // A submitted attempt without a recorded time is still a result: listed after dated ones, with no date (WR-04).
    const submitted = time(own.submittedAt) ?? -Infinity;
    if (submitted > at) continue;
    const score = scoreText(own.score);
    rows.push({ key: `test:${test.documentId}`, kind: 'test', title: test.title?.trim() || 'Assigned test', href: `/tests/${test.documentId}/result`,
      context: test.testType === 'ENTRANCE' ? 'Entrance test' : sources.classOf?.get(test.documentId),
      ...(own.submittedAt && submitted !== -Infinity ? { date: { prefix: 'Submitted' as const, value: own.submittedAt } } : {}), status: { label: 'Result ready', tone: 'info' }, ...(score ? { score } : {}), at: submitted });
  }
  // Newest first; ties by key so the order never depends on the read order.
  return rows.sort((a, b) => (b.at === a.at ? 0 : b.at > a.at ? 1 : -1) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).map(({ at: _at, ...item }) => item);
}

export const CAME_BACK_DAYS = 14;
export const CAME_BACK_LIMIT = 5;
/** Home's "Came back": results from the last two weeks, newest first, up to five; the rest are on Results. */
export function cameBack(results: readonly ResultItem[], now: Date): ResultItem[] {
  const since = now.getTime() - CAME_BACK_DAYS * 24 * 60 * 60 * 1000;
  return results.filter(item => item.date !== undefined && Date.parse(item.date.value) >= since).slice(0, CAME_BACK_LIMIT);
}
