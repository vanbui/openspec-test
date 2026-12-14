'use client';

import { Loader2 } from 'lucide-react';
import { useId, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react';

import { RiskRatingBadge } from '@/components/csrm/risk-rating-badge';
import { useIsPhone } from '@/components/csrm/use-is-phone';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, dialogSizeClassName, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

import {
  BOUNDS,
  FORWARD_EFFECTS,
  REASON_HINT,
  REASON_LABEL,
  confirmationTitle,
  reasonError,
  type ComparisonRow,
  type SettingKey,
} from './configuration-domain';

/*
 * X-74's change confirmation (22-UI-SPEC §6.1): at the complex size, a full-screen sheet below 768px. Only the changed
 * fields under `Now` and `After this change`, then any extra comparison (the scale's scores that change band), the
 * forward effect, any warning the setting repeats, and `Reason for this change`, required. `Apply change` waits for the
 * server; `Ctrl` or `⌘` `Enter` in the reason applies; Esc and `Keep editing` keep editing. The reason is the page's, so
 * a refusal keeps it.
 *
 * The footer holds still under a press (22 verification gap 5; P22-E8 deviation 9): the reason's on-blur error adds a
 * line above the footer, so at phone width an error shown between a press and its release moved `Keep editing` from
 * under the pointer and the click was lost. Focus moving from the reason to a footer action shows no error, and a
 * mouse press on `Keep editing` leaves focus in the reason, so the reason never blurs under the press in any browser.
 * Leaving the reason for anything else still shows its error, and `Apply change` still checks it.
 */

export type ChangeConfirmationProps = {
  settingKey: SettingKey;
  open: boolean;
  rows: readonly ComparisonRow[];
  /** More rows after the changed fields, such as the scores that change band (X-75). */
  extra?: ReactNode;
  /** A warning the setting repeats above the reason (§6.4's `Never`). */
  warning?: ReactNode;
  reason: string;
  onReasonChange: (reason: string) => void;
  applying: boolean;
  error: string | null;
  onApply: () => void;
  onKeepEditing: () => void;
  /** Where focus goes when the dialog closes: by default back to its trigger. */
  onCloseAutoFocus?: (event: Event) => void;
};

export function ComparisonTable({ rows, label }: { rows: readonly ComparisonRow[]; label: string }) {
  /*
   * shrink-0 (22-25): the confirmation is a scrolling flex column, so a wrapper that may shrink became its own vertical
   * scroll region, with nothing to focus, once the dialog outgrew a phone's height; the dialog scrolls instead.
   */
  return (
    <div className="shrink-0 overflow-x-auto">
      <table aria-label={label} className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className="py-1.5 pr-4 font-medium" scope="col"><span className="sr-only">Field</span></th>
            <th className="py-1.5 pr-4 font-medium" scope="col">Now</th>
            <th className="py-1.5 font-medium" scope="col">After this change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (row.heading ? (
            <tr className="border-b border-border" key={row.path}>
              <th className="pt-3 pb-1.5 font-medium text-foreground-secondary" colSpan={3} scope="colgroup">{row.label}</th>
            </tr>
          ) : (
            <tr className="border-b border-border align-top last:border-b-0" key={row.path}>
              <th className="py-1.5 pr-4 font-medium [overflow-wrap:anywhere]" scope="row">{row.label}</th>
              <td className="whitespace-pre-wrap py-1.5 pr-4 tabular-nums [overflow-wrap:anywhere]">{row.bands ? <RiskRatingBadge rating={row.bands.now} /> : row.now}</td>
              <td className="whitespace-pre-wrap py-1.5 tabular-nums [overflow-wrap:anywhere]">{row.bands ? <RiskRatingBadge rating={row.bands.after} /> : row.after}</td>
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  );
}

export function ChangeConfirmation({ settingKey, open, rows, extra, warning, reason, onReasonChange, applying, error, onApply, onKeepEditing, onCloseAutoFocus }: ChangeConfirmationProps) {
  const isPhone = useIsPhone();
  const reasonId = useId();
  const hintId = useId();
  const errorId = useId();
  const footerRef = useRef<HTMLDivElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const [touched, setTouched] = useState(false);
  /* Each opening starts clean: an earlier opening's error is not shown before the Admin acts (22 review F LW-01). */
  const [shownOpen, setShownOpen] = useState(open);
  if (open !== shownOpen) {
    setShownOpen(open);
    if (open) setTouched(false);
  }
  const problem = reasonError(reason);
  const shownError = touched ? problem : null;
  const title = confirmationTitle(settingKey);

  function apply() {
    if (applying) return;
    /* Never silently disabled (22 review UI 3): pressed with no reason, it says why at the field and moves focus there. */
    if (problem !== null) {
      setTouched(true);
      reasonRef.current?.focus();
      return;
    }
    onApply();
  }

  /** Leaving the reason shows its error, unless focus goes to a footer action, which leaves or applies. */
  function onReasonBlur(event: FocusEvent<HTMLTextAreaElement>) {
    const next = event.relatedTarget;
    if (next instanceof Node && footerRef.current?.contains(next)) return;
    setTouched(true);
  }

  function onReasonKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      apply();
    }
  }

  return (
    <Dialog onOpenChange={(next) => { if (!next && !applying) onKeepEditing(); }} open={open}>
      <DialogContent
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] flex-col gap-4 overflow-y-auto',
          dialogSizeClassName.complex,
          isPhone && 'inset-0 top-0 left-0 h-dvh max-h-none w-full max-w-none translate-x-0 translate-y-0 rounded-none border-0 sm:max-w-none',
        )}
        onCloseAutoFocus={onCloseAutoFocus}
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <ComparisonTable label={title} rows={rows} />
        {extra}
        <DialogDescription className="text-sm text-foreground">{FORWARD_EFFECTS[settingKey]}</DialogDescription>
        {warning}
        <div className="grid gap-1.5">
          <label className="text-sm font-medium text-foreground" htmlFor={reasonId}>{REASON_LABEL}</label>
          <textarea
            aria-describedby={shownError ? `${hintId} ${errorId}` : hintId}
            aria-invalid={shownError ? true : undefined}
            aria-required="true"
            className="min-h-20 rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            id={reasonId}
            maxLength={BOUNDS.reasonMaxLength + 100}
            onBlur={onReasonBlur}
            onChange={(event) => onReasonChange(event.target.value)}
            onKeyDown={onReasonKeyDown}
            ref={reasonRef}
            value={reason}
          />
          <p className="text-xs text-foreground-secondary" id={hintId}>{REASON_HINT}</p>
          {shownError ? <p className="text-xs text-destructive" id={errorId}>{shownError}</p> : null}
        </div>
        {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
        <DialogFooter className="max-md:flex-col-reverse max-md:gap-2" ref={footerRef}>
          <Button disabled={applying} onClick={onKeepEditing} onMouseDown={(event) => event.preventDefault()} type="button" variant="ghost">Keep editing</Button>
          <Button aria-busy={applying || undefined} disabled={applying} onClick={apply} type="button">
            {applying ? <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : null}
            Apply change
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
