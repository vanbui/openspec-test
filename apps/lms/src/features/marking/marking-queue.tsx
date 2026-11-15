'use client';

import { useEffect, useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import type { ClassesModel } from '@/features/classes/classes-service';
import type { Result } from '@/features/shell/result';
import { markingQueueHref, markingQueueQuerySchema, markingQueueRowModel, type MarkingQueueData, type MarkingQueueQuery } from './marking-schema';

function classChoices(model: Result<ClassesModel>) {
  if (model.status !== 'available') return [];
  return model.data.classes.flatMap(row => row.href && /^\/classes\/[a-z0-9]{24}$/.test(row.href) ? [{ id: row.href.slice('/classes/'.length), title: row.title }] : []);
}
export function MarkingQueueResults({ result, query }: { result: Result<MarkingQueueData>; query: MarkingQueueQuery }) {
  const href = markingQueueHref(query);
  if (result.status === 'expired') return <p role="status">Your session has ended. <Link href={`/sign-in?returnTo=${encodeURIComponent(href)}`}>Sign in again</Link></p>;
  if (result.status === 'refused' || result.status === 'not-found') return <p role="status">Marking unavailable. <Link href="/dashboard">Return to your dashboard</Link>.</p>;
  if (result.status !== 'available') return <div role="status"><p>The marking queue could not be loaded. Try refreshing it.</p><Link href={href}>Refresh marking queue</Link></div>;
  const { rows, pagination } = result.data;
  if (!rows.length) return <div role="status" className="space-y-3"><p>No submissions awaiting publish.</p><p>Submitted writing for your tutored classes will appear here until it is published.</p><Link href={href}>Refresh marking queue</Link><p><Link href={query.classId ? '/marking' : '/classes'}>{query.classId ? 'View all tutored classes' : 'View my classes'}</Link></p></div>;
  const models = rows.map(row => ({ id: row.documentId, ...markingQueueRowModel(row) }));
  return <div className="space-y-4">
    <p>{pagination.total} {pagination.total === 1 ? 'submission' : 'submissions'} awaiting publish</p>
    <table className="hidden w-full table-fixed text-left md:table">
      <caption className="sr-only">Submissions awaiting publish</caption>
      <thead><tr>{['Student', 'Homework', 'Submitted', 'Saved state', 'Marking'].map(label => <th key={label} scope="col" className="border-b border-border p-3">{label}</th>)}</tr></thead>
      <tbody>{models.map(row => <tr key={row.id}>
        <td className="break-words border-b border-border p-3">{row.student}</td><td className="break-words border-b border-border p-3">{row.homework}</td>
        <td className="border-b border-border p-3">{row.date ?? 'Not provided'}</td><td className="border-b border-border p-3">{row.saved ?? 'Not provided'}</td>
        <td className="break-words border-b border-border p-3"><Link className="text-primary underline" href={row.href}>{row.link}</Link></td>
      </tr>)}</tbody>
    </table>
    <ul className="space-y-4 md:hidden" aria-label="Submissions awaiting publish">{models.map(row => <li key={row.id} className="space-y-3 rounded-lg border border-border bg-card p-4 text-card-foreground">
      <dl className="space-y-2">{[['Student', row.student], ['Homework', row.homework], ['Submitted', row.date], ['Saved state', row.saved]].map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="break-words">{value ?? 'Not provided'}</dd></div>)}</dl>
      <Link className="inline-flex min-h-11 items-center break-words text-primary underline" href={row.href}>{row.link}</Link>
    </li>)}</ul>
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
    {options.length > 0 && !single ? <div className="space-y-2"><label htmlFor="marking-class" className="block">Class</label><select id="marking-class" className="min-h-11 w-full max-w-full rounded-md border border-input bg-background p-2 text-foreground" value={selectedId} onChange={event => choose(event.target.value)}>
      <option value="">All tutored classes</option>{options.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
    </select>{!complete && <p className="text-sm text-muted-foreground">Showing linked class choices from the first page. <Link href="/classes">View my classes</Link></p>}</div>
      : <p className="text-muted-foreground">{single ? options[0]!.title : selected?.title ?? (query.classId ? 'Selected class scope' : 'All tutored classes')}</p>}
    {busy ? <p role="status">Loading marking queue…</p> : <>
      {children}
      <section aria-labelledby="marking-queue-heading" className="space-y-3"><h2 id="marking-queue-heading" className="text-xl font-semibold">Awaiting publish</h2>
        {none ? <div role="status"><p>No tutored classes available.</p><p>Marking becomes available when you are linked to a class.</p><Link href="/dashboard">View dashboard</Link></div> : result ? <MarkingQueueResults result={result} query={query} /> : content}
      </section>
    </>}
    {busy && <Link href={target ?? href}>Refresh marking queue</Link>}
    <Button variant="outline" onClick={() => startTransition(() => router.refresh())} disabled={busy}>Refresh marking queue</Button>
  </div>;
}
