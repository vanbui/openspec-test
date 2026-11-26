'use client';

/*
 * The unsaved-changes bar (18-UI-SPEC §3.2; X-54; D-12, D-28): a sticky footer bar that slides up, as the DataTable's
 * bulk-action bar does, while the change set holds changes, by a CSS transition (no animation class; form 15). Its changes
 * group counts the changes, offers Undo and Redo, `Discard changes` (orchestrator amendment 3: no confirmation; the toast
 * offers Undo) and `Save changes` (Ctrl S), and states what saving withdraws while a review stands (17.1 D-07). While rows
 * are selected its selection group (18-12) offers the bulk acts: withdraw and reinstate (not offered while a selected row
 * holds unsaved changes; its line says why), `Confirm AI values ({a})`, `Duplicate` for one row, and `Clear selection`.
 * The bar presents what the table decided; Strapi decides every act.
 */

import { Archive, ArchiveRestore, Check, CopyPlus, Info, Loader2, PenLine, Redo2, Undo2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type UnsavedChanges = {
  /** `{n}`: the cells and new rows the change set holds. */
  count: number;
  /** `{r}`: the risks they change or add. */
  risks: number;
  saving: boolean;
  canUndo: boolean;
  canRedo: boolean;
};

/** A review that stands, named by its reviewer (17.1 D-07). */
export type StandingReview = { reviewerName: string; assessmentNumber: string };

/** The selection group's facts (§3.2), as the table decided them from the selected rows. */
export type BarSelection = {
  /** `{k} selected`: the rows the selection covers. */
  count: number;
  /** `Withdraw {k}`'s active rows, or null when none is selected or a selected one holds unsaved changes. */
  withdraw: number | null;
  /** `Reinstate {k}`'s withdrawn rows, or null. */
  reinstate: number | null;
  /** `Save or discard the changes to {risk numbers} first.`, in place of Withdraw. */
  unsavedLine: string | null;
  /** `Confirm AI values ({a})`'s cells: zero hides it, as it is for the analyst who raised the request (G-1). */
  confirmAi: number;
  /** One row is selected, so it may be duplicated. */
  duplicate: boolean;
};

export type UnsavedChangesBarProps = {
  changes: UnsavedChanges;
  review: StandingReview | null;
  selection?: BarSelection | null;
  /** The bar's element, which the bulk acts' popover is anchored to. */
  anchorRef?: Ref<HTMLDivElement>;
  onWithdraw?: (opener: HTMLElement) => void;
  onReinstate?: (opener: HTMLElement) => void;
  onConfirmAi?: () => void;
  onDuplicate?: () => void;
  onClearSelection?: () => void;
  onSave: () => void;
  onDiscard: () => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Focus was on a bar control that went (the changes group after a save, a discard or the last undo): the grid takes it. */
  onFocusLost?: () => void;
};

const countFormat = new Intl.NumberFormat('en-AU');
const counted = (count: number, one: string, many: string) => `${countFormat.format(count)} ${count === 1 ? one : many}`;

/** Apple devices show ⌘; every other platform shows Ctrl (X-7). Both shortcuts work everywhere. */
function shortcutModifier(userAgent: string): '⌘' | 'Ctrl' {
  return /Mac|iPhone|iPad|iPod/i.test(userAgent) ? '⌘' : 'Ctrl';
}

/** X-7's keys, from 768px only, hidden from assistive technology (the control's name says what it does). */
function ShortcutHint({ keys }: { keys: readonly string[] }) {
  return (
    <span aria-hidden="true" className="hidden md:inline-flex">
      <span className="shortcut-hint">
        {keys.map((key) => <kbd className="shortcut-key micro-label" key={key}>{key}</kbd>)}
      </span>
    </span>
  );
}

/*
 * A bar control that can't act now stays focusable (`aria-disabled`, its press ignored), so focus never falls to the page
 * under it (WCAG 2.4.3; 19-UI-REVIEW UI-01; 18-REVIEW WG-06).
 */
const offClass = 'rounded-full aria-disabled:opacity-50';

function IconAction({ label, keys, disabled, onClick, children }: {
  label: string;
  keys: readonly string[] | null;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button aria-disabled={disabled || undefined} aria-label={label} className={offClass} onClick={disabled ? undefined : onClick} size="icon-sm" type="button" variant="ghost">
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <span className="inline-flex items-center gap-2">{label}{keys ? <ShortcutHint keys={keys} /> : null}</span>
      </TooltipContent>
    </Tooltip>
  );
}

export function UnsavedChangesBar({ changes, review, selection = null, anchorRef, onWithdraw, onReinstate, onConfirmAi, onDuplicate, onClearSelection, onSave, onDiscard, onUndo, onRedo, onFocusLost }: UnsavedChangesBarProps) {
  const hasChanges = changes.count > 0 || changes.saving;
  const open = hasChanges || selection !== null;
  /* Decided in the browser after mount, so the server and the first client render agree (X-7). */
  const [modifier, setModifier] = useState<'⌘' | 'Ctrl' | null>(null);
  useEffect(() => {
    setModifier(shortcutModifier(window.navigator.userAgent));
  }, []);

  /*
   * The bar is sticky at the page's bottom: while it is open the page's scroll padding takes its height, so a focused
   * cell or control scrolls clear of it (2.4.11; 18-REVIEW WG-05). Closed or gone, the padding goes.
   */
  const element = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const page = document.documentElement.style;
    page.scrollPaddingBottom = open && element.current ? `${element.current.offsetHeight}px` : '';
  });
  useEffect(() => () => {
    document.documentElement.style.scrollPaddingBottom = '';
  }, []);
  /* The control focus was last on in the bar: once it is gone with focus on the page, the grid's active cell takes it. */
  const focused = useRef<Element | null>(null);
  useEffect(() => {
    const control = focused.current;
    if (!control || control.isConnected) return;
    focused.current = null;
    if (document.activeElement === document.body || document.activeElement === null) onFocusLost?.();
  });
  const barRef = (node: HTMLDivElement | null) => {
    element.current = node;
    if (typeof anchorRef === 'function') anchorRef(node);
    else if (anchorRef) anchorRef.current = node;
  };

  /* Ctrl+S in the bar saves, as it does in the grid (§2.5). */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (!changes.saving) onSave();
    }
  };

  return (
    <div
      aria-hidden={open ? undefined : true}
      ref={barRef}
      className={cn(
        'sticky bottom-0 z-20 rounded-lg border border-border bg-surface px-4 py-3 shadow-button',
        'transition-[translate,opacity] duration-(--duration-base) ease-out-expo motion-reduce:transition-none',
        open ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0',
      )}
      data-slot="unsaved-changes-bar"
      data-state={open ? 'open' : 'closed'}
      inert={!open}
      onFocus={(event) => { focused.current = event.target; }}
      onKeyDown={onKeyDown}
      role="region"
      aria-label="Unsaved changes"
    >
      <TooltipProvider>
        {review && hasChanges ? (
          <p className="mb-2 flex items-center gap-1 text-xs text-foreground-secondary" data-slot="unsaved-changes-review-line">
            <Info aria-hidden="true" className="size-3.5 shrink-0" />
            {`Saving withdraws ${review.reviewerName}’s review of ${review.assessmentNumber}.`}
          </p>
        ) : null}
        {selection ? (
          <div className={cn('flex flex-wrap items-center gap-2', hasChanges && 'mb-3 border-b border-border pb-3')} data-slot="unsaved-changes-selection">
            <p className="me-1 text-sm text-foreground tabular-nums">{`${countFormat.format(selection.count)} selected`}</p>
            {selection.unsavedLine ? <p className="text-sm text-foreground-secondary">{selection.unsavedLine}</p> : null}
            {selection.withdraw !== null ? (
              <Button onClick={(event) => onWithdraw?.(event.currentTarget)} size="sm" type="button" variant="outline">
                <Archive aria-hidden="true" />
                {`Withdraw ${counted(selection.withdraw, 'risk', 'risks')}`}
              </Button>
            ) : null}
            {selection.reinstate !== null ? (
              <Button onClick={(event) => onReinstate?.(event.currentTarget)} size="sm" type="button" variant="outline">
                <ArchiveRestore aria-hidden="true" />
                {`Reinstate ${counted(selection.reinstate, 'risk', 'risks')}`}
              </Button>
            ) : null}
            {selection.confirmAi > 0 ? (
              <Button onClick={onConfirmAi} size="sm" type="button" variant="outline">
                <Check aria-hidden="true" />
                {`Confirm AI values (${countFormat.format(selection.confirmAi)})`}
              </Button>
            ) : null}
            {selection.duplicate ? (
              <Button onClick={onDuplicate} size="sm" type="button" variant="outline">
                <CopyPlus aria-hidden="true" />
                Duplicate
              </Button>
            ) : null}
            <Button onClick={onClearSelection} size="sm" type="button" variant="ghost">Clear selection</Button>
          </div>
        ) : null}
        {hasChanges ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex items-center gap-2 text-sm text-foreground tabular-nums">
              <PenLine aria-hidden="true" className="size-4 shrink-0 text-foreground-secondary" />
              {`${counted(changes.count, 'unsaved change', 'unsaved changes')} to ${counted(changes.risks, 'risk', 'risks')}`}
            </p>
            <div className="ms-auto flex flex-wrap items-center gap-2">
              <IconAction disabled={!changes.canUndo || changes.saving} keys={modifier ? [modifier, 'Z'] : null} label="Undo" onClick={onUndo}>
                <Undo2 aria-hidden="true" />
              </IconAction>
              <IconAction disabled={!changes.canRedo || changes.saving} keys={modifier ? [modifier, 'Y'] : null} label="Redo" onClick={onRedo}>
                <Redo2 aria-hidden="true" />
              </IconAction>
              <Button aria-disabled={changes.saving || undefined} className={offClass} onClick={changes.saving ? undefined : onDiscard} size="sm" type="button" variant="ghost">Discard changes</Button>
              <Button aria-busy={changes.saving || undefined} aria-disabled={changes.saving || undefined} className={offClass} onClick={changes.saving ? undefined : onSave} size="sm" type="button">
                {changes.saving ? (
                  <>
                    <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
                    Saving…
                  </>
                ) : 'Save changes'}
              </Button>
              {modifier && !changes.saving ? <ShortcutHint keys={[modifier, 'S']} /> : null}
            </div>
          </div>
        ) : null}
      </TooltipProvider>
    </div>
  );
}
