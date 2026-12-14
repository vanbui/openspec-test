import type { ReactNode } from 'react';
import Link from 'next/link';
import { BarChart3, ChevronRight, ClipboardCheck, Eye, FileText, Megaphone, MessageSquareText, PenLine, Video, type LucideIcon } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type WorkKind = 'homework' | 'test' | 'insights' | 'preview' | 'material' | 'recording' | 'homework-video' | 'announcement' | 'feedback' | 'submission';

/** Each kind has an icon and the same text, so the type is never shown by the icon alone (P13-08). */
export const workKinds: Record<WorkKind, { icon: LucideIcon; label: string }> = {
  homework: { icon: PenLine, label: 'Writing homework' },
  test: { icon: ClipboardCheck, label: 'Online test' },
  insights: { icon: BarChart3, label: 'Test insights' },
  preview: { icon: Eye, label: 'Test preview' },
  material: { icon: FileText, label: 'Material' },
  recording: { icon: Video, label: 'Class recording' },
  'homework-video': { icon: Video, label: 'Homework video' },
  announcement: { icon: Megaphone, label: 'Announcement' },
  feedback: { icon: MessageSquareText, label: 'Feedback' },
  submission: { icon: PenLine, label: 'Writing submission' },
};

const stretched = "lms-inline-link outline-none after:absolute after:inset-0 after:rounded-lg after:content-['']";

export type WorkStatus = { label: string; tone?: BadgeTone };
export type WorkItem = {
  key: string;
  kind: WorkKind;
  title: string;
  /** The one primary action. Without it the title is plain text and `note` says why. */
  href?: string;
  actionLabel?: string;
  /** Overrides the link's accessible name when it must match another view of the same item. */
  linkName?: string;
  className?: string;
  context?: string;
  due?: ReactNode;
  statuses?: WorkStatus[];
  meta?: ReactNode[];
  note?: string;
};

function present(value: ReactNode) {
  return value !== undefined && value !== null && value !== false && !(typeof value === 'string' && !value.trim());
}

/** One list/card pattern: type icon, title link with a stretched hit area, class, due date, status Badges (UIX-11). */
export function WorkListItem({ item, headingLevel = 2 }: { item: WorkItem; headingLevel?: 2 | 3 | 4 }) {
  const kind = workKinds[item.kind];
  const Icon = kind.icon;
  const Heading = (['h2', 'h3', 'h4'] as const)[headingLevel - 2];
  const details = [kind.label, item.context].filter(present);
  const meta = (item.meta ?? []).filter(present);
  const action = item.href && (item.actionLabel || item.linkName) ? item.actionLabel ?? 'Open' : undefined;
  return <article data-slot="work-item" data-kind={item.kind} className={cn('group/work relative grid min-w-0 gap-2 rounded-lg border border-border bg-surface p-4 text-foreground wrap-anywhere has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring', item.href && 'hover:bg-surface-hover', item.className)}>
    <div className="flex min-w-0 items-start gap-3">
      <span className="mt-1 inline-flex shrink-0 rounded-md bg-primary-subtle p-1 text-primary" aria-hidden="true"><Icon className="lms-icon" /></span>
      <div className="grid min-w-0 flex-1 gap-1">
        {/* With an action label the heading stays the plain title and the action is its own named link;
            otherwise the title itself is the link. Either way there is one link, stretched over the card. */}
        <Heading className="lms-section-title">
          {item.href && !action ? <Link href={item.href} prefetch={false} className={stretched}>{item.title}</Link> : item.title}
        </Heading>
        <p className={cn('lms-metadata text-muted-foreground', item.href && 'group-hover/work:text-foreground')}>{details.join(' · ')}</p>
      </div>
      {item.href && <ChevronRight className="lms-icon mt-1 text-muted-foreground" aria-hidden="true" />}
    </div>
    {(present(item.due) || (item.statuses?.length ?? 0) > 0 || meta.length > 0) && <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 pl-9">
      {item.statuses?.map(status => <Badge key={status.label} tone={status.tone}>{status.label}</Badge>)}
      {present(item.due) && <span className="lms-metadata">{item.due}</span>}
      {meta.map((value, index) => <span key={index} className={cn('lms-metadata text-muted-foreground', item.href && 'group-hover/work:text-foreground')}>{value}</span>)}
    </div>}
    {item.note && <p className="lms-metadata pl-9" data-resource-note>{item.note}</p>}
    {action && <Link href={item.href!} prefetch={false} aria-label={item.linkName ?? `${action}: ${item.title}`} className={cn(stretched, 'lms-metadata w-fit pl-9')}>{action}</Link>}
  </article>;
}

export function WorkList({ items, label, headingLevel = 2, className }: { items: WorkItem[]; label?: string; headingLevel?: 2 | 3 | 4; className?: string }) {
  return <ul aria-label={label} className={cn('grid min-w-0 gap-3', className)}>
    {items.map(item => <li key={item.key} className="min-w-0"><WorkListItem item={item} headingLevel={headingLevel} /></li>)}
  </ul>;
}
