import * as React from 'react';
import Link from 'next/link';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

/* Page frame: wide data pages up to 90rem, reading pages up to 72rem */
export function Page({
  children,
  width = 'wide',
  className,
}: {
  children: React.ReactNode;
  width?: 'wide' | 'read';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mx-auto w-full px-4 pb-24 pt-5 sm:px-6 lg:px-10 lg:pt-8',
        width === 'wide' ? 'max-w-[90rem]' : 'max-w-[72rem]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export type Crumb = { label: string; href?: string };

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-3 min-w-0">
      <ol className="flex min-w-0 items-center gap-1 overflow-hidden text-xs text-muted">
        {items.map((c, i) => (
          <li key={i} className={cn('flex min-w-0 items-center gap-1', i < items.length - 1 && 'shrink-0')}>
            {c.href && i < items.length - 1 ? (
              <Link href={c.href} className="truncate transition-colors duration-150 hover:text-accent">
                {c.label}
              </Link>
            ) : (
              <span aria-current={i === items.length - 1 ? 'page' : undefined} className="truncate">
                {c.label}
              </span>
            )}
            {i < items.length - 1 ? <ChevronRight className="size-3 shrink-0" aria-hidden="true" /> : null}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/*
  Page header: optional mono eyebrow (record number, section), serif title,
  a meta row joined by middle dots, actions on the right (stacked on phones).
*/
export function PageHeader({
  eyebrow,
  title,
  description,
  meta,
  actions,
  crumbs,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  crumbs?: Crumb[];
  className?: string;
}) {
  return (
    <header className={cn('mb-6 lg:mb-8', className)}>
      {crumbs ? <Breadcrumbs items={crumbs} /> : null}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="mb-1.5 font-mono text-xs text-muted">{eyebrow}</p>
          ) : null}
          <h1 className="font-serif text-[1.75rem] font-medium leading-tight tracking-tight text-ink sm:text-[2rem]">
            {title}
          </h1>
          {description ? <p className="mt-1.5 max-w-2xl text-sm text-ink-2">{description}</p> : null}
          {meta ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 text-[0.8125rem] text-muted">{meta}</div>
          ) : null}
        </div>
        {actions ? (
          <div className="no-print flex flex-wrap items-center gap-2 md:shrink-0 md:justify-end [&>*]:max-md:flex-1">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}

export function Dot({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('text-faint', className)}>
      ·
    </span>
  );
}

/*
  Numbered section: mono index, serif heading, hairline that draws out once.
*/
export function Section({
  index,
  title,
  id,
  actions,
  description,
  children,
  className,
  headingLevel = 2,
}: {
  index?: string;
  title: React.ReactNode;
  id?: string;
  actions?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
}) {
  const auto = React.useId();
  const headingId = id ? `${id}-title` : auto;
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section id={id} aria-labelledby={headingId} className={cn('scroll-mt-24', className)}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 items-baseline gap-3">
          {index ? (
            <span className="font-mono text-xs text-muted" aria-hidden="true">
              {index}
            </span>
          ) : null}
          <H id={headingId} className="font-serif text-xl font-medium tracking-tight text-ink">
            {title}
          </H>
          <span aria-hidden="true" className="rule-draw mb-1.5 hidden h-px min-w-6 flex-1 bg-line sm:block" />
        </div>
        {actions ? <div className="no-print flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {description ? <p className="-mt-2 mb-4 max-w-2xl text-sm text-muted">{description}</p> : null}
      {children}
    </section>
  );
}

export function Card({
  children,
  className,
  as: As = 'div',
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  as?: 'div' | 'section' | 'article' | 'li';
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={cn('rounded-2xl border border-line bg-card', className)} {...rest}>
      {children}
    </As>
  );
}

/* Mono micro-label */
export function Micro({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted', className)}>
      {children}
    </span>
  );
}

/* Definition list for record facts */
export function Facts({
  items,
  columns = 2,
  className,
}: {
  items: { label: string; value: React.ReactNode; wide?: boolean }[];
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        'grid gap-x-8 gap-y-4',
        columns === 2 && 'sm:grid-cols-2',
        columns === 3 && 'sm:grid-cols-2 lg:grid-cols-3',
        className,
      )}
    >
      {items.map((it) => (
        <div key={it.label} className={cn('min-w-0', it.wide && 'sm:col-span-full')}>
          <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">{it.label}</dt>
          <dd className="mt-1 text-sm text-ink [overflow-wrap:anywhere]">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------- States ---------- */

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
  texture,
  heading,
}: {
  icon?: LucideIcon;
  title: string;
  body?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  texture?: React.ReactNode;
  /** When this state is the whole page, its title is the page heading */
  heading?: boolean;
}) {
  const Title = heading ? 'h1' : 'p';
  return (
    <div
      className={cn(
        'relative isolate flex flex-col items-center overflow-hidden rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center',
        className,
      )}
    >
      {texture}
      {Icon ? (
        <span className="mb-3 grid size-10 place-items-center rounded-full border border-line bg-card text-muted">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      ) : null}
      <Title className="font-serif text-lg font-medium tracking-tight text-ink">{title}</Title>
      {body ? <p className="mt-1 max-w-sm text-sm text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4', className)} aria-hidden="true" />;
}

export function BlockLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group flex items-center gap-3 transition-colors duration-150 hover:bg-hover',
        className,
      )}
    >
      <div className="min-w-0 flex-1">{children}</div>
      <ChevronRight
        className="size-4 shrink-0 text-muted transition-[translate,color] duration-[250ms] ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-accent"
        aria-hidden="true"
      />
    </Link>
  );
}
