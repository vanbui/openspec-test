import { cn } from '@/lib/cn';
import { daysFromToday, fmtShort } from '@/lib/format';

/* Due date as a short mono chip: red when overdue, amber inside a week */
export function DueText({ due, className, done }: { due?: string | null; className?: string; done?: boolean }) {
  if (!due) return <span className={cn('text-xs text-muted', className)}>—</span>;
  const n = daysFromToday(due);
  const tone = done ? 'text-muted' : n < 0 ? 'text-danger-fg' : n <= 7 ? 'text-warning-fg' : 'text-ink-2';
  return (
    <span className={cn('tabular whitespace-nowrap font-mono text-xs', tone, className)}>
      {!done && n < 0 ? `Overdue ${-n}d` : fmtShort(due)}
    </span>
  );
}
