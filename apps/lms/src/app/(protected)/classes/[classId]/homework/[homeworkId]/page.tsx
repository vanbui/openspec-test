import Link from 'next/link';
import { notFound } from 'next/navigation';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { PageHeader } from '@/components/page/page-header';
import { DescriptionList } from '@/components/page/description-list';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { documentIdSchema } from '@/features/classes/classes-schema';
import { SafeMath } from '@/features/content/safe-math';
import { markingQueueHref } from '@/features/marking/marking-schema';
import { UnavailableSection } from '@/features/shell/states';
import { centreDateText } from '@/lib/format';
import { getGradebook, getTutorHomework } from '@/features/tutor/tutor-service';

export const dynamic = 'force-dynamic';

/** TUT-14 (UI17-19): a Tutor reads their class homework, read-only, with its submissions one link away. */
export default async function TutorHomeworkPage({ params }: { params: Promise<{ classId: string; homeworkId: string }> }) {
  const { classId, homeworkId } = await params;
  if (!documentIdSchema.safeParse(classId).success || !documentIdSchema.safeParse(homeworkId).success) notFound();
  const [result, gradebook] = await Promise.all([getTutorHomework(homeworkId), getGradebook(classId, 1, 1)]);
  // QA-06: refused and missing read the same; the homework must also be a column of this tutored class.
  if (result.status === 'refused' || result.status === 'not-found' || gradebook.status === 'refused' || gradebook.status === 'not-found') notFound();
  if (gradebook.status === 'available' && !gradebook.data.data.columns.some(column => column.columnId === homeworkId)) notFound();
  const trail = [{ href: '/classes', label: 'My classes' }, ...(gradebook.status === 'available' ? [{ href: `/classes/${classId}`, label: gradebook.data.data.class.name }] : [])];
  if (result.status !== 'available' || gradebook.status !== 'available') return <section className="space-y-6"><PageHeader breadcrumb={<Breadcrumb trail={trail} current="Homework" />} title="Homework" />
    <UnavailableSection announce="status" message="We couldn't load this homework. Try again." action={<Link className="lms-inline-link" href={`/classes/${classId}/homework/${homeworkId}`}>Retry</Link>} /></section>;
  const homework = result.data;
  const title = homework.title?.trim() || 'Writing homework';
  return <article className="min-w-0 space-y-6 wrap-anywhere">
    <PageHeader breadcrumb={<Breadcrumb trail={trail} current={title} />} title={title} />
    <DescriptionList items={[{ term: 'Opens', value: centreDateText(homework.startDate) }, { term: 'Due', value: centreDateText(homework.dueDate) }, { term: 'Closes', value: centreDateText(homework.endDate) }]} />
    <p><Link prefetch={false} className="lms-inline-link inline-flex min-h-11 items-center" href={markingQueueHref({ classId, homeworkId })}>View submissions</Link></p>
    <section aria-labelledby="homework-prompt" className="space-y-2"><h2 id="homework-prompt" className="lms-section-title">Prompt</h2>
      {homework.promptText?.trim() ? <SafeMath html={renderMathMarkdown(homework.promptText)} label="Writing prompt content" /> : <p>No prompt text.</p>}</section>
    <section aria-labelledby="homework-rubric" className="space-y-2"><h2 id="homework-rubric" className="lms-section-title">Rubric</h2>
      {homework.criteria?.length ? <ul className="grid gap-4">{homework.criteria.map((criterion, index) => <li key={criterion.documentId ?? index} className="space-y-1">
        <h3 className="font-medium">{criterion.name?.trim() || 'Criterion'}</h3>
        {criterion.description?.trim() && <p>{criterion.description.trim()}</p>}
        {criterion.tiers?.length ? <ul className="lms-metadata grid gap-1">{criterion.tiers.map((tier, tierIndex) => <li key={tierIndex}>{tier.points ?? '–'} points: {tier.description?.trim() || 'No description'}</li>)}</ul> : null}
      </li>)}</ul> : <p>No rubric for this homework.</p>}</section>
  </article>;
}
