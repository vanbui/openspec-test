import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { renderMathMarkdown } from '@idambox/math-markdown/render-math-markdown';
import { SafeMath } from '@/features/content/safe-math';
import { getPracticeChoices, readPracticeTopics, readSelectedPractice } from './practice-service';
import { dueItems } from './practice-schema';
import { PracticeFilters, PracticeSession, PracticeWorkspace, StartPractice } from './practice-session';
import { practiceHref, resolvePracticeContext } from './practice-links';
import { PageHeader } from '@/components/page/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Card } from '@/components/ui/card';
import { EmptyState, FailureNotice } from '@/features/shell/states';
import type { Failure } from '@/features/shell/result';

const crumb = (current: string) => <Breadcrumb trail={[{ href: '/practice', label: 'Practice' }]} current={current} />;

/** C13: a section that couldn't load blocks its claims and actions; the retry is a fresh read of the same verified URL. */
function SectionFailure({ result, noun, href }: { result: Failure; noun: 'subjects' | 'topics' | 'practice'; href: string }) {
  const message = result.status === 'rate-limited' ? 'Please wait before trying again.' : `We couldn't load ${noun === 'practice' ? 'your practice' : noun}. Please try again.`;
  return <FailureNotice message={message}><Link className="lms-inline-link" href={href} prefetch={false}>Retry {noun}</Link></FailureNotice>;
}

/** R8 /practice: every enrolled subject-level, including subjects with no tests or sets yet. */
export async function PracticeHome() {
  const result = await getPracticeChoices();
  if (result.status === 'refused' || result.status === 'not-found') notFound();
  if (result.status === 'expired') redirect('/sign-in?reason=session-ended&returnTo=%2Fpractice');
  return <div className="grid min-w-0 gap-6 wrap-anywhere">
    <PageHeader title="Practice" lead="Choose a subject, then a topic, and start practising when you're ready." />
    {result.status !== 'available' ? <SectionFailure result={result} noun="subjects" href="/practice" />
      : !result.data.length ? <EmptyState title="No subjects yet" message="Your subjects will appear here when you join a class." action={<Link className="lms-inline-link" href="/classes">View my classes</Link>} />
        : <ul className="grid gap-4 sm:grid-cols-2" aria-label="Your subjects">{result.data.map(subject => <li key={subject.subjectId}><Card className="grid min-w-0 gap-2 p-4">
          <h2 className="lms-section-title"><Link className="lms-inline-link" prefetch={false} href={practiceHref({ subjectId: subject.subjectId })!}>{subject.name}</Link></h2>
          <p className="lms-metadata">{subject.levels.map(level => level.label).join(' · ')}</p>
        </Card></li>)}</ul>}
  </div>;
}

/** R8 /practice/[subjectId]: verified subject and level, the complete topic catalogue, and the Student's selected items. */
export async function SubjectPractice({ subjectId, query }: { subjectId: string; query: Record<string, unknown> }) {
  const choices = await getPracticeChoices();
  if (choices.status === 'refused' || choices.status === 'not-found') notFound();
  if (choices.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(`/practice/${subjectId}`)}`);
  if (choices.status === 'available' && !choices.scope) notFound();
  if (choices.status !== 'available') return <div className="grid min-w-0 gap-6"><PageHeader breadcrumb={crumb('Subject practice')} title="Subject practice" />
    <SectionFailure result={choices} noun="subjects" href={`/practice/${subjectId}`} /></div>;
  const scope = choices.scope!;
  const context = resolvePracticeContext(choices.data, subjectId, query);
  // A subject outside the current enrolment, or a malformed id, is the uniform boundary.
  if (context.status === 'not-found') notFound();
  const subject = context.subject;
  if (context.status === 'choose-level') return <div className="grid min-w-0 gap-6 wrap-anywhere"><PageHeader breadcrumb={crumb(subject.name)} title={subject.name} lead="Choose a level to practise." />
    <ul className="grid gap-3" aria-label="Levels">{subject.levels.map(level => <li key={level.subjectLevelId}>
      <Link className="lms-inline-link inline-flex min-h-11 items-center" prefetch={false} href={practiceHref({ subjectId, levelId: level.levelId })!}>{level.label}</Link>
    </li>)}</ul></div>;
  const { level, knowledgePointId, review } = context;
  const here = practiceHref({ subjectId, levelId: level.levelId, knowledgePointId, review })!;
  const [topics, selected] = await Promise.all([
    readPracticeTopics(subjectId, level.levelId!, level.subjectLevelId),
    readSelectedPractice(subjectId, level.levelId!, knowledgePointId, review),
  ]);
  // A refusal on either read is the uniform boundary (renewed eligibility, removed enrolment), never a retry panel.
  if ([topics.status, selected.status].some(status => status === 'refused' || status === 'not-found')) notFound();
  if (topics.status === 'expired' || selected.status === 'expired') redirect(`/sign-in?reason=session-ended&returnTo=${encodeURIComponent(here)}`);
  const topic = topics.status === 'available' && knowledgePointId ? topics.data.find(row => row.knowledgePointId === knowledgePointId) : undefined;
  // A topic id the complete catalogue doesn't hold is never used for a selection or a label.
  if (topics.status === 'available' && knowledgePointId && !topic) notFound();
  const eligible = topics.status !== 'available' ? undefined : topic ? topic.questionCount : topics.data.reduce((sum, row) => sum + row.questionCount, 0);
  const items = selected.status === 'available' ? dueItems(selected.data) : [];
  const chooseTopic = practiceHref({ subjectId, levelId: level.levelId })!;
  return <PracticeWorkspace><div className="grid min-w-0 gap-6 wrap-anywhere">
    <PageHeader breadcrumb={crumb(subject.name)} title={subject.name} lead={[level.label, topic?.title.trim()].filter(Boolean).join(' · ')} />
    <Card className="grid min-w-0 gap-4 p-4 md:p-6"><section aria-labelledby="practice-choose" className="grid min-w-0 gap-4">
      <h2 id="practice-choose" className="lms-section-title">Choose what to practise</h2>
      {topics.status !== 'available' ? <SectionFailure result={topics} noun="topics" href={here} />
        : <PracticeFilters action={`/practice/${subjectId}`} levelId={level.levelId!} topics={topics.data} knowledgePointId={topic?.knowledgePointId} review={review} />}
      {eligible === undefined ? null : eligible === 0
        ? <EmptyState headingLevel={3} title="No practice questions yet" message="There aren't any questions available for this topic yet." action={<Link className="lms-inline-link" href={topic ? chooseTopic : '/practice'}>{topic ? 'Choose another topic' : 'Choose another subject'}</Link>} />
        : <StartPractice input={{ scope: scope, subjectId, levelId: level.levelId!, subjectLevelId: level.subjectLevelId, ...(topic ? { knowledgePointId: topic.knowledgePointId } : {}) }} />}
    </section></Card>
    <section aria-labelledby="practice-questions" className="grid min-w-0 gap-4">
      <h2 id="practice-questions" className="lms-section-title">{review === 'all' ? 'All selected questions' : 'Due for review'}</h2>
      {selected.status !== 'available' ? <SectionFailure result={selected} noun="practice" href={here} />
        : !items.length ? (review === 'due'
          ? <EmptyState headingLevel={3} title="No questions due for review" message="You can try your other selected questions." action={<Link className="lms-inline-link" href={practiceHref({ subjectId, levelId: level.levelId, knowledgePointId, review: 'all' })!}>View all selected questions</Link>} />
          : <EmptyState headingLevel={3} title="No selected questions yet" message="Start practice to choose questions for this topic." action={<Link className="lms-inline-link" href={chooseTopic}>Choose a topic</Link>} />)
          : <PracticeSession scope={scope} subjectId={subjectId} items={items} more={false}
            finished={<div className="flex flex-wrap gap-x-6 gap-y-2"><Link className="lms-inline-link" href="/progress">View progress</Link><Link className="lms-inline-link" href={chooseTopic}>Choose another topic</Link></div>}
            optionContent={items.map(({ item }) => item.question.options.map((option, index) => <SafeMath key={index} label={option.text} html={renderMathMarkdown(option.text)} />))}
            content={items.map(({ item }) => <div key={item.documentId} className="space-y-4">{item.question.passage?.body && <SafeMath label="Question passage" html={renderMathMarkdown(item.question.passage.body)} />}<SafeMath label="Question prompt" html={renderMathMarkdown(item.question.body)} /></div>)} />}
    </section>
  </div></PracticeWorkspace>;
}
