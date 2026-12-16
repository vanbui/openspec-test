'use client';

import * as React from 'react';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';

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
