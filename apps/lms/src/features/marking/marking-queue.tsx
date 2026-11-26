'use client';

import { useEffect, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import type { ClassesModel } from '@/features/classes/classes-service';
import type { Result } from '@/features/shell/result';
import { markingQueueHref, markingQueueQuerySchema, markingQueueRowModel, type MarkingQueueData, type MarkingQueueQuery } from './marking-schema';
import { Field } from '@/components/form/field';
import { DescriptionList } from '@/components/page/description-list';
import { NativeSelect } from '@/components/ui/native-select';
import { EmptyState, ExpiredState, FailureNotice, LoadingState, UnavailableSection } from '@/features/shell/states';
import { ScrollableTable } from '@/components/page/scrollable-table';
import { WorkList } from '@/components/page/work-list';
import { LocalTime } from '@/components/page/local-time';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function classChoices(model: Result<ClassesModel>) {
  if (model.status !== 'available') return [];
  return model.data.classes.flatMap(row => row.href && /^\/classes\/[a-z0-9]{24}$/.test(row.href) ? [{ id: row.href.slice('/classes/'.length), title: row.title }] : []);
}
export function MarkingQueueResults({ result, query }: { result: Result<MarkingQueueData>; query: MarkingQueueQuery }) {
  const href = markingQueueHref(query);
  if (result.status === 'expired') return <ExpiredState announce="status" message="Your session has ended." action={<Link className="lms-inline-link" href={`/sign-in?returnTo=${encodeURIComponent(href)}`}>Sign in again</Link>} />;
  if (result.status === 'refused' || result.status === 'not-found') return <FailureNotice announce="status" message="Marking unavailable."><Link className="lms-inline-link" href="/dashboard">Return to your dashboard</Link></FailureNotice>;
  if (result.status !== 'available') return <UnavailableSection announce="status" message="The marking queue could not be loaded. Try refreshing it." action={<Link className="lms-inline-link" href={href}>Refresh marking queue</Link>} />;
  const { rows, pagination } = result.data;
  if (!rows.length) return <EmptyState message="No submissions awaiting publish." detail="Submitted writing for your tutored classes will appear here until it is published."
    action={<Link className="lms-inline-link" href={query.classId ? '/marking' : '/classes'}>{query.classId ? 'View all tutored classes' : 'View my classes'}</Link>} />;
  const models = rows.map(row => ({ id: row.documentId, ...markingQueueRowModel(row) }));
  return <div className="space-y-4">
    <p>{pagination.total} {pagination.total === 1 ? 'submission' : 'submissions'} awaiting publish</p>
    <ScrollableTable label="Submissions awaiting publish" className="hidden md:block">
      <Table>
        <TableCaption className="sr-only">Submissions awaiting publish</TableCaption>
        <TableHeader><TableRow>{['Student', 'Homework', 'Submitted', 'Status', 'Action'].map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{models.map(row => <TableRow key={row.id}>
          <TableCell>{row.student}</TableCell><TableCell>{row.homework}</TableCell>
          <TableCell>{row.submittedAt ? <LocalTime value={row.submittedAt} /> : null}</TableCell>
          <TableCell><Badge tone={row.status.tone}>{row.status.label}</Badge></TableCell>
          <TableCell><Link className="lms-inline-link inline-flex min-h-11 items-center" href={row.href} aria-label={row.link}>Mark</Link></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </ScrollableTable>
    <WorkList className="md:hidden" label="Submissions awaiting publish" items={models.map(row => ({
      key: row.id, kind: 'submission', title: row.homework, context: row.student, href: row.href, linkName: row.link,
      due: row.submittedAt ? <LocalTime value={row.submittedAt} prefix="Submitted" /> : undefined, statuses: [row.status],
    }))} />
    <nav aria-label="Marking queue pages" className="flex flex-wrap items-center gap-4">
      {pagination.page > 1 && <Link className="inline-flex min-h-11 items-center text-primary underline" href={markingQueueHref({ ...query, page: pagination.page - 1 })}>Previous page</Link>}
      <p>Page {pagination.page} of {pagination.pageCount}</p>
      {pagination.page < pagination.pageCount && <Link className="inline-flex min-h-11 items-center text-primary underline" href={markingQueueHref({ ...query, page: pagination.page + 1 })}>Next page</Link>}
    </nav>
  </div>;
}

/** Server slots stream independently; navigation masks the previous scope until its matching render arrives. */
export function MarkingQueue({ query, result, choices, children, content }: {
  query: MarkingQueueQuery; result?: Result<MarkingQueueData>; choices: Result<ClassesModel>; children?: ReactNode; content?: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<string>();
  const href = markingQueueHref(query);
  const busy = pending || (target !== undefined && target !== href);
  const selectedId = busy && target ? new URL(target, 'http://queue.invalid').searchParams.get('classId') ?? '' : query.classId ?? '';
  const options = classChoices(choices);
  const complete = choices.status === 'available' && choices.data.pagination?.total === options.length;
  const none = complete && options.length === 0;
  const single = complete && options.length === 1;
  const selected = options.find(row => row.id === query.classId);
  useEffect(() => {
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const navigate = (event: Event) => {
      const destination = (event as Event & { destination?: { url: string } }).destination;
      if (!destination) return;
      const url = new URL(destination.url, window.location.href);
      if (url.origin !== window.location.origin || url.pathname !== '/marking') return;
      // Same path and query is also used by route revalidation.
      if (event.type !== 'popstate' && url.pathname + url.search === window.location.pathname + window.location.search) return;
      const raw: Record<string, string | string[]> = Object.create(null);
      for (const key of url.searchParams.keys()) {
        const values = url.searchParams.getAll(key); raw[key] = values.length === 1 ? values[0] : values;
      }
      const parsed = markingQueueQuerySchema.safeParse(raw);
      setTarget(parsed.success ? markingQueueHref(parsed.data) : url.pathname + url.search);
    };
    const popstate = () => navigate(Object.assign(new Event('popstate'), { destination: { url: window.location.href } }));
    navigation?.addEventListener('navigate', navigate);
    window.addEventListener('popstate', popstate);
    return () => { navigation?.removeEventListener('navigate', navigate); window.removeEventListener('popstate', popstate); };
  }, []);
  function choose(classId: string) {
    if (classId && !options.some(row => row.id === classId)) return;
    const next = markingQueueHref({ ...query, page: 1, classId: classId || undefined });
    if (next === href && !busy) return;
    setTarget(next);
    startTransition(async () => { await router.push(next); });
  }
  return <div className="space-y-6" aria-busy={busy} onClickCapture={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
    const link = event.target.closest('a');
    if (!link || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin || url.pathname !== '/marking') return;
    const raw: Record<string, string | string[]> = Object.create(null);
    for (const key of url.searchParams.keys()) { const values = url.searchParams.getAll(key); raw[key] = values.length === 1 ? values[0] : values; }
    const parsed = markingQueueQuerySchema.safeParse(raw);
    if (!parsed.success) return;
    const next = markingQueueHref(parsed.data);
    event.preventDefault(); setTarget(next);
    startTransition(async () => { if (next === href) router.refresh(); else await router.push(next); });
  }}>
    {options.length > 0 && !single ? <Field id="marking-class" label="Class context" className="max-w-full" hint={complete ? 'Filters the counts and the queue.' : <>Showing linked class choices from the first page. <Link href="/classes">View my classes</Link></>}>{control => <NativeSelect {...control} value={selectedId} onChange={event => choose(event.target.value)}>
      <option value="">All tutored classes</option>{options.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
    </NativeSelect>}</Field>
      : <DescriptionList items={[{ term: 'Class context', value: single ? options[0]!.title : selected?.title ?? (query.classId ? 'Selected class scope' : 'All tutored classes') }]} />}
    {busy ? <LoadingState label="marking queue" /> : <>
      {children}
      <section aria-labelledby="marking-queue-heading" className="space-y-3"><h2 id="marking-queue-heading" className="lms-section-title">Awaiting publish</h2>
        {none ? <EmptyState message="No tutored classes available." detail="Marking becomes available when you are linked to a class." action={<Link className="lms-inline-link" href="/dashboard">View dashboard</Link>} /> : result ? <MarkingQueueResults result={result} query={query} /> : content}
      </section>
    </>}
    {busy && <Link href={target ?? href}>Refresh marking queue</Link>}
    <Button variant="outline" onClick={() => startTransition(() => router.refresh())} disabled={busy}>Refresh marking queue</Button>
  </div>;
}
