'use client';

import * as React from 'react';
import { ArrowRight, FileSpreadsheet, FileText, Paperclip, Sparkles, Upload } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/field';
import { Sheet } from '@/components/ui/overlay';
import { ago, fmtDateTime } from '@/lib/format';
import { fileSize } from '@/lib/domain';
import type { DB, FileRef, HistoryItem, Note } from '@/lib/types';

/*
  Record page: the content column with a sticky side rail on wide screens
  (the portfolio's sticky rail, moved to the right because the app's
  navigation already holds the left). The rail carries the record's next
  step, its key facts and a numbered "on this page" index. On narrower
  screens the rail's next step sits above the content instead.
*/
export function RecordLayout({
  children,
  rail,
  railTop,
}: {
  children: React.ReactNode;
  rail: React.ReactNode;
  /** Shown above the content below xl (usually the next-step card) */
  railTop?: React.ReactNode;
}) {
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-12">
      <div className="flex min-w-0 flex-col gap-10">
        {railTop ? <div className="xl:hidden">{railTop}</div> : null}
        {children}
      </div>
      <aside aria-label="Record summary" className="hidden xl:block">
        <div className="sticky top-20 flex flex-col gap-6">{rail}</div>
      </aside>
    </div>
  );
}

export function RailBlock({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{title}</p>
      {children}
    </div>
  );
}

/* The one primary action for this viewer, stated in words */
export function NextStep({
  title,
  body,
  children,
  tone = 'accent',
}: {
  title: string;
  body?: React.ReactNode;
  children?: React.ReactNode;
  tone?: 'accent' | 'quiet';
}) {
  return (
    <section
      aria-label="Next step"
      className={cn(
        'rounded-2xl border p-4',
        tone === 'accent' ? 'border-accent/35 bg-accent-soft' : 'border-line bg-card',
      )}
    >
      <p className={cn('flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em]', tone === 'accent' ? 'text-ink-2' : 'text-muted')}>
        {tone === 'accent' ? <span className="pulse-dot" aria-hidden="true" /> : null}
        Next step
      </p>
      <p className="mt-1.5 font-serif text-lg font-medium leading-snug tracking-tight text-ink">{title}</p>
      {body ? <div className="mt-1 text-[0.8125rem] text-ink-2">{body}</div> : null}
      {children ? <div className="mt-3 flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none xl:[&>*]:flex-1">{children}</div> : null}
    </section>
  );
}

/* Numbered in-page index that follows the scroll */
export function OnThisPage({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = React.useState(items[0]?.id);
  React.useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: '-80px 0px -60% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav aria-label="On this page">
      <p className="mb-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">On this page</p>
      <ol className="flex flex-col border-l border-line">
        {items.map((i, n) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? 'location' : undefined}
              className={cn(
                '-ml-px flex items-baseline gap-2.5 border-l py-1.5 pl-3 text-[0.8125rem] transition-colors duration-150',
                active === i.id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink',
              )}
            >
              <span className="font-mono text-[0.6875rem]">{String(n + 1).padStart(2, '0')}</span>
              {i.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* ---------- History (one pattern: a side sheet) ---------- */

export function HistorySheet({
  open,
  onOpenChange,
  title,
  items,
  db,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  items: HistoryItem[];
  db: DB;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title} description={`${items.length} change${items.length === 1 ? '' : 's'}, newest first`}>
      <Timeline items={items} db={db} />
    </Sheet>
  );
}

export function Timeline({ items, db }: { items: HistoryItem[]; db: DB }) {
  if (!items.length) return <p className="text-sm text-muted">No changes recorded yet.</p>;
  return (
    <ol className="relative flex flex-col gap-5 border-l border-line pl-5">
      {items.map((h, i) => (
        <li key={i} className="relative">
          <span aria-hidden="true" className="absolute -left-[1.6rem] top-1 size-2.5 rounded-full border-2 border-paper bg-line-strong" />
          <p className="text-sm text-ink">{h.text}</p>
          <p className="mt-0.5 text-xs text-muted">
            {db.people.find((p) => p.id === h.actorId)?.name ?? 'Someone'} · {fmtDateTime(h.at)}
          </p>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Notes thread (append-only) ---------- */

export function NotesThread({
  notes,
  db,
  meId,
  onAdd,
  canAdd = true,
  placeholder = 'Write a note',
  emptyText = 'No notes yet. Notes are shared between the requestor and security.',
  roleOf,
}: {
  notes: Note[];
  db: DB;
  meId: string;
  onAdd?: (body: string) => void;
  canAdd?: boolean;
  placeholder?: string;
  emptyText?: string;
  /* The author's part in this thread; defaults to Security or Requestor */
  roleOf?: (authorId: string) => string;
}) {
  const [body, setBody] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const id = React.useId();
  return (
    <div className="flex flex-col gap-4">
      {notes.length ? (
        <ol className="flex flex-col">
          {notes.map((n) => {
            const author = db.people.find((p) => p.id === n.authorId);
            return (
              <li key={n.id} className="border-b border-line py-3.5 first:pt-0 last:border-0">
                <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                  <span className={cn('font-medium', n.authorId === meId ? 'text-accent' : 'text-ink')}>
                    {n.authorId === meId ? 'You' : author?.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{author?.role === 'analyst' ? 'Security' : (roleOf?.(n.authorId) || 'Requestor')}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={n.at}>{ago(n.at)}</time>
                  {n.aiInput ? (
                    <span className="ml-1 inline-flex items-center gap-1 text-warning-fg">
                      <Sparkles className="size-3" aria-hidden="true" /> AI input
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-ink-2">{n.body}</p>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm text-muted">{emptyText}</p>
      )}
      {canAdd && onAdd ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!body.trim()) {
              setError('Write the note before posting it.');
              return;
            }
            onAdd(body.trim());
            setBody('');
            setError(null);
          }}
          className="flex flex-col gap-2"
        >
          <label htmlFor={id} className="sr-only">
            New note
          </label>
          <Textarea
            id={id}
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={placeholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-e` : undefined}
          />
          <div className="flex items-center justify-between gap-3">
            {error ? (
              <p id={`${id}-e`} className="text-xs font-medium text-danger-fg">
                {error}
              </p>
            ) : (
              <p className="text-xs text-muted">Notes cannot be edited once posted.</p>
            )}
            <Button type="submit" size="sm">
              Post note
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

/* ---------- Files ---------- */

export function FileList({
  files,
  db,
  onAdd,
  canAdd = true,
}: {
  files: FileRef[];
  db: DB;
  onAdd?: (files: { name: string; size: number }[]) => void;
  canAdd?: boolean;
}) {
  const input = React.useRef<HTMLInputElement>(null);
  const [drag, setDrag] = React.useState(false);
  const take = (list: FileList | null) => {
    if (!list || !onAdd) return;
    onAdd(Array.from(list).map((f) => ({ name: f.name, size: f.size })));
  };
  return (
    <div className="flex flex-col gap-3">
      {files.length ? (
        <ul className="overflow-hidden rounded-2xl border border-line bg-card">
          {files.map((f) => {
            const Icon = /\.(xlsx|csv)$/i.test(f.name) ? FileSpreadsheet : FileText;
            return (
              <li key={f.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0">
                <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink" title={f.name}>
                    {f.name}
                  </p>
                  <p className="tabular text-xs text-muted">
                    {fileSize(f.size)} · {db.people.find((p) => p.id === f.addedBy)?.name} · {ago(f.at)}
                  </p>
                </div>
                {f.aiInput ? (
                  <span className="hidden items-center gap-1 text-xs text-warning-fg sm:inline-flex">
                    <Sparkles className="size-3" aria-hidden="true" /> AI input
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {canAdd && onAdd ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            take(e.dataTransfer.files);
          }}
          className={cn(
            'flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-6 text-center transition-colors duration-150',
            drag ? 'border-accent bg-accent-soft' : 'border-field bg-card',
          )}
        >
          <Upload className="size-4 text-muted" aria-hidden="true" />
          <p className="text-sm text-ink-2">Drop files here, or</p>
          <Button size="sm" onClick={() => input.current?.click()}>
            <Paperclip aria-hidden="true" />
            Add files
          </Button>
          <p className="text-xs text-muted">PDF, Word, Excel, PowerPoint, CSV, text, PNG or JPEG · up to 25 MB each</p>
          <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => take(e.target.files)} />
        </div>
      ) : !files.length ? (
        <p className="text-sm text-muted">No files.</p>
      ) : null}
    </div>
  );
}

/* Small link row used in the rail for related records */
export function RelatedLink({ href, label, meta }: { href: string; label: string; meta?: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-2.5 transition-[border-color] duration-150 hover:border-accent"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.8125rem] font-medium text-ink">{label}</span>
        {meta ? <span className="block truncate text-xs text-muted">{meta}</span> : null}
      </span>
      <ArrowRight className="size-3.5 shrink-0 text-muted transition-[translate,color] duration-[250ms] group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden="true" />
    </Link>
  );
}
