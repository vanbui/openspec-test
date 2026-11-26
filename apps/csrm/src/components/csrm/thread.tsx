'use client';

import { Lock } from 'lucide-react';
import { useEffect, useId, useState, type ComponentProps, type KeyboardEvent, type ReactNode, type Ref } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

/*
 * X-16's thread pieces (13-UI-SPEC §8.2 to §8.4, §9.1; 17.2-UI-SPEC §5.3; D-25), shared by the request notes and the
 * contest point thread rather than forked. An entry's body is React text only: wrapping anywhere, never HTML, Markdown
 * or auto-linked (T-13-34, T-17.2-33). With no name to show, an entry leaves its name line out (17.2-UI-SPEC pilot
 * amendment 3). Nothing here decides who may read or post; Strapi does.
 */

/** An `ol` named by `label`, oldest first, with `Show earlier entries ({m})` above it while earlier entries remain. */
export function ThreadList<T>({ earlierCount = 0, entries, label, onShowEarlier, renderEntry }: {
  label: string;
  entries: readonly T[];
  earlierCount?: number;
  onShowEarlier?: () => void;
  renderEntry: (entry: T) => ReactNode;
}) {
  return (
    <>
      {earlierCount > 0 && onShowEarlier ? (
        <Button className="w-fit max-md:min-h-11" data-print="hidden" onClick={onShowEarlier} size="sm" type="button" variant="outline">
          {`Show earlier entries (${earlierCount.toLocaleString('en-AU')})`}
        </Button>
      ) : null}
      <ol aria-label={label} className="grid">{entries.map(renderEntry)}</ol>
    </>
  );
}

export type ThreadEntryProps = {
  /** The person's name at 500; null or empty leaves the name line out. */
  name: ReactNode;
  /** `{part} · {instant}` in caption. */
  meta: ReactNode;
  /** The body, as plain text. */
  body?: string | null;
  /** What follows the body: files, a switch, a caption. */
  children?: ReactNode;
  /** `well`: an answer on the inset surface (17.2-UI-SPEC §5.3), named by `wellLabel`. */
  tone?: 'default' | 'well';
  wellLabel?: string;
  /** After the caption in the header line, such as the unread dot. */
  headerExtra?: ReactNode;
  /** The article's id, a link destination (`note-{id}`). */
  id?: string;
  /** The ids' stem: `{stem}-name` and `{stem}-header`. */
  idBase?: string;
  /** Being posted, at the pending opacity (§9.1); leaving, fading out on a rollback. */
  pending?: boolean;
  leaving?: boolean;
};

export function ThreadEntry({ body, children, headerExtra, id, idBase, leaving = false, meta, name, pending = false, tone = 'default', wellLabel }: ThreadEntryProps) {
  const generated = useId();
  const stem = idBase ?? generated;
  const nameId = `${stem}-name`;
  const headerId = `${stem}-header`;
  const named = name !== null && name !== undefined && name !== '';
  const content = (
    <>
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1" id={headerId}>
        {named ? <span className="text-sm font-medium text-foreground break-words" id={nameId}>{name}</span> : null}
        <span className="text-xs text-foreground-secondary" suppressHydrationWarning>{meta}</span>
        {headerExtra}
      </p>
      {body !== undefined && body !== null ? <p className="text-sm text-foreground whitespace-pre-wrap [overflow-wrap:anywhere]" data-thread-body="">{body}</p> : null}
      {children}
    </>
  );
  return (
    <li
      className="border-t border-border py-4 first:border-t-0 transition-opacity duration-(--duration-base) ease-standard data-[leaving=true]:opacity-0 data-[pending=true]:opacity-60 data-[pending=true]:transition-none"
      data-leaving={leaving}
      data-pending={pending && !leaving}
    >
      <article aria-labelledby={named ? nameId : headerId} className="grid min-w-0 scroll-mt-24 gap-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" id={id} tabIndex={-1}>
        {tone === 'well' ? <div aria-label={wellLabel} className="grid gap-1 rounded-lg bg-inset p-3" role="group">{content}</div> : content}
      </article>
    </li>
  );
}

/** Apple devices show ⌘; every other platform shows Ctrl (X-7). Both shortcuts work everywhere. */
function shortcutModifier(userAgent: string): '⌘' | 'Ctrl' {
  return /Mac|iPhone|iPad|iPod/i.test(userAgent) ? '⌘' : 'Ctrl';
}

export type ThreadComposerProps = {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  /** Called with the field's text on the action and on Ctrl or ⌘ and Enter, never while a post is in flight. */
  onSubmit: (value: string) => void;
  /** One post in flight: a second submit does nothing. */
  pending?: boolean;
  error?: string | null;
  actionLabel: string;
  /** The field's description ids, the hint's and the error's included; by default the hint, then the error. */
  describedBy?: string;
  fieldRef?: Ref<HTMLTextAreaElement>;
  /** Between the field and the hint (files), after the hint (captions), after the error (a checkbox). */
  afterField?: ReactNode;
  afterHint?: ReactNode;
  afterError?: ReactNode;
  /** Actions before the primary one: `Attach files` first, then `Try again`. */
  actionsStart?: ReactNode;
  secondaryAction?: ReactNode;
  /** The wrapper's own props: a drop target's handlers and data. */
  wrapperProps?: ComponentProps<'div'>;
};

export function ThreadComposer({ actionLabel, actionsStart, afterError, afterField, afterHint, describedBy, error = null, fieldRef, hint, id, label, onChange, onSubmit, pending = false, secondaryAction, value, wrapperProps }: ThreadComposerProps) {
  /* Decided in the browser after mount, so the server and the first client render agree (X-7). */
  const [modifier, setModifier] = useState<'⌘' | 'Ctrl' | null>(null);
  useEffect(() => {
    setModifier(shortcutModifier(window.navigator.userAgent));
  }, []);

  function submit(text: string) {
    if (pending) return;
    onSubmit(text);
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(event.currentTarget.value);
    }
  }

  const { className: wrapperClassName, ...wrapperRest } = wrapperProps ?? {};
  return (
    <div className={cn('grid gap-2', wrapperClassName)} data-print="hidden" {...wrapperRest}>
      <Label className="text-sm font-medium text-foreground" htmlFor={id}>{label}</Label>
      <Textarea
        aria-describedby={describedBy ?? [`${id}-hint`, error ? `${id}-error` : null].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-keyshortcuts="Control+Enter Meta+Enter"
        className="min-h-[calc(3lh+1rem+2px)] max-h-[calc(12lh+1rem+2px)] overflow-y-auto"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={keyDown}
        ref={fieldRef}
        rows={3}
        value={value}
      />
      {afterField}
      <p className="text-xs text-foreground-secondary" id={`${id}-hint`}>{hint}</p>
      {afterHint}
      {error ? <p className="text-xs text-destructive" id={`${id}-error`} role="alert">{error}</p> : null}
      {afterError}
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-end">
        {actionsStart}
        {secondaryAction}
        <Button className="max-md:min-h-11 max-md:w-full" onClick={() => submit(value)} type="button">{actionLabel}</Button>
        {/* X-7: the keys after the action, from 768px only, once the platform is known. */}
        {modifier ? (
          <span aria-hidden="true" className="hidden md:inline-flex">
            <span className="shortcut-hint">
              <kbd className="shortcut-key micro-label">{modifier}</kbd>
              <kbd className="shortcut-key micro-label">Enter</kbd>
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** §8.4's closed line (`Lock`), in place of the composer; it takes focus when a well's Discard moves it there. */
export function ThreadClosedLine({ children, ref }: { children: ReactNode; ref?: Ref<HTMLParagraphElement> }) {
  return (
    <p className="flex items-start gap-2 text-sm text-foreground-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring" ref={ref} tabIndex={-1}>
      <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}
