'use client';

import * as React from 'react';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { cn } from '@/lib/cn';

type ToastTone = 'success' | 'info' | 'warning' | 'danger';
type ToastItem = {
  id: number;
  tone: ToastTone;
  title: string;
  body?: string;
  action?: { label: string; onClick: () => void };
};

const ToastContext = React.createContext<{
  /** Shows a toast and returns a function that dismisses it */
  toast: (t: Omit<ToastItem, 'id'>) => () => void;
} | null>(null);

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error('useToast outside ToastProvider');
  return ctx.toast;
}

const toneIcon = { success: CheckCircle2, info: Info, warning: AlertTriangle, danger: XCircle };
const toneEdge = {
  success: 'before:bg-success-fg text-success-fg',
  info: 'before:bg-info-fg text-info-fg',
  warning: 'before:bg-warning-fg text-warning-fg',
  danger: 'before:bg-danger-fg text-danger-fg',
};

/*
  Bottom-right stack, three at most. Success and info leave after 5s
  (paused on hover or focus); warnings and errors stay until dismissed.
*/
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const nextId = React.useRef(1);

  const dismiss = React.useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id));
  }, []);

  const toast = React.useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = nextId.current++;
    setItems((list) => [...list.slice(-2), { ...t, id }]);
    return () => dismiss(id);
  }, [dismiss]);

  const value = React.useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-[calc(var(--bottom-inset)+1rem)] right-4 z-[90] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
      >
        {items.map((t) => (
          <ToastCard key={t.id} item={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const Icon = toneIcon[item.tone];
  const [paused, setPaused] = React.useState(false);
  const sticky = item.tone === 'warning' || item.tone === 'danger';

  React.useEffect(() => {
    if (sticky || paused) return;
    const t = window.setTimeout(onDismiss, 5000);
    return () => window.clearTimeout(t);
  }, [sticky, paused, onDismiss]);

  return (
    <div
      role={sticky ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(
        'toast-in pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-xl border border-line bg-card py-3 pl-4 pr-2 shadow-pop',
        'before:absolute before:inset-y-0 before:left-0 before:w-[3px]',
        toneEdge[item.tone],
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{item.title}</p>
        {item.body ? <p className="mt-0.5 text-[0.8125rem] text-ink-2">{item.body}</p> : null}
        {item.action ? (
          <button
            type="button"
            onClick={() => {
              item.action?.onClick();
              onDismiss();
            }}
            className="mt-2 inline-flex h-7 items-center rounded-full border border-line-strong px-3 text-xs font-medium text-ink-2 transition-[color,border-color,scale] duration-150 hover:border-accent hover:text-accent active:scale-95"
          >
            {item.action.label}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="grid size-7 shrink-0 place-items-center rounded-full text-muted transition-[color,background-color,scale] duration-150 hover:bg-hover hover:text-ink active:scale-95"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
