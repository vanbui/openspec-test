import Link from 'next/link';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import { getPracticePage } from './practice-service';
import { dueItems } from './practice-schema';
import { PracticeSession } from './practice-session';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
export async function PracticeView({ subjectId, query }: { subjectId?: string; query: unknown }) {
  const result = await getPracticePage(subjectId, query);
  if (result.status !== 'available') return <section className="space-y-4"><PageHeader breadcrumb={subjectId ? <Breadcrumb trail={[{ href: '/practice', label: 'Practice' }]} current="Subject practice" /> : undefined} title="Practice unavailable" /><p>{result.status === 'rate-limited' ? 'Please wait before trying again.' : 'This practice is not available. Check your session and access, or try again.'}</p><Link className="lms-inline-link" href={subjectId ? `/practice/${subjectId}` : '/practice'} prefetch={false}>Reload practice</Link></section>;
  const { sets, page, pageCount } = result.data;
  const base = subjectId ? `/practice/${subjectId}` : '/practice';
  const items = dueItems(sets);
  return <div className="min-w-0 space-y-6"><PageHeader breadcrumb={subjectId ? <Breadcrumb trail={[{ href: '/practice', label: 'Practice' }]} current={sets[0]?.subjectLevel.subject.name || 'Subject practice'} /> : undefined} title={subjectId ? sets[0]?.subjectLevel.subject.name || 'Subject practice' : 'Practice'} />
    {!sets.length ? <section><h2 className="lms-section-title">{page > 1 ? 'No practice on this page.' : subjectId ? 'No practice is due for this subject.' : 'Practice is not available yet.'}</h2><p>{subjectId ? 'Return later, or choose another subject.' : 'Submit an assigned test, then add its questions to practice when that option is available.'}</p><Link href="/practice" className="lms-inline-link">Choose another subject</Link></section>
      : subjectId ? <PracticeSession scope={result.scope} subjectId={subjectId} items={items} optionContent={items.map(({ item }) => item.question.options.map((option, index) => <SafeMath key={index} label={option.text} html={renderMathMarkdown(option.text)} />))} more={pageCount !== undefined && page < pageCount} content={items.map(({ item }) => <div key={item.documentId} className="space-y-4">{item.question.passage?.body && <SafeMath label="Question passage" html={renderMathMarkdown(item.question.passage.body)} />}<SafeMath label="Question prompt" html={renderMathMarkdown(item.question.body)} /></div>)} />
        : <ul className="space-y-3">{sets.map(set => <li key={set.documentId} className="rounded-lg border border-border bg-card p-4"><Link prefetch={false} href={`/practice/${set.subjectLevel.subject.documentId}`} className="lms-inline-link break-words">{set.subjectLevel.subject.name || 'Subject name unavailable'}</Link><p>{set.subjectLevel.displayName || set.subjectLevel.level?.name || 'Level not provided'}</p></li>)}</ul>}
    <nav aria-label="Practice pages" className="flex flex-wrap gap-6">{page > 1 && <Link className="lms-inline-link" href={`${base}?page=${page - 1}`}>Previous page</Link>}{pageCount !== undefined && page < pageCount && <Link className="lms-inline-link" href={`${base}?page=${page + 1}`}>Next page</Link>}</nav>
    {subjectId && <Link href="/practice" className="lms-inline-link">Choose another subject</Link>}
  </div>;
}
