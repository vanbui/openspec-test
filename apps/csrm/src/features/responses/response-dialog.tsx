'use client';

import { useLayoutEffect, useRef, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

/*
 * The response stage's dialog frame (17-UI-SPEC §3.2, §4.2; orchestrator amendment 2; D-70): from 768px a dialog at the
 * form width (640px, the release confirmation) or the confirm width (480px, Close round); below it a full-screen sheet
 * with a visible title row and Close (X-8's sheet pattern), its body scrolling and its actions stacked full width at the
 * foot at the touch-target height, the primary last. Escape and Close dismiss it; the owner keeps any typed text.
 */

const phoneQuery = '(max-width: 767.98px)';

function subscribeToPhone(onChange: () => void): () => void {
  const query = window.matchMedia?.(phoneQuery);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

function useIsPhone(): boolean {
  return useSyncExternalStore(subscribeToPhone, () => window.matchMedia?.(phoneQuery).matches ?? false, () => false);
}

export type ResponseStageDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /**
   * The phone's Close control's words, when it should say what it closes. It is the control's visible text, so its label
   * and its name are one (17.2-UI-SPEC pilot amendment 8, R10; WCAG 2.5.3); `Close` without it.
   */
  closeName?: string;
  /** `form`: 640px from 768px; `confirm`: 480px. */
  size: 'form' | 'confirm';
  children: ReactNode;
  /** The actions, secondary first and primary last. */
  actions: ReactNode;
  /**
   * The caller's close handling. Unless it prevents the default (it placed focus itself), focus returns to the control
   * that had focus when the dialog opened, its opener (UR-05).
   */
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>['onCloseAutoFocus'];
  /** Where focus goes as it opens, when not Radix's first focusable control (UR-03: a field the error summary named). */
  onOpenAutoFocus?: ComponentProps<typeof DialogContent>['onOpenAutoFocus'];
};

export function ResponseStageDialog({ actions, children, closeName, onCloseAutoFocus, onOpenAutoFocus, onOpenChange, open, size, title }: ResponseStageDialogProps) {
  const isPhone = useIsPhone();
  /*
   * UR-05 (accessibility contract 2.4.3): the dialog has no Radix trigger, so it remembers the control that had focus as
   * it opened (a layout effect runs before Radix's focus scope moves focus in) and returns focus there on dismissal. An
   * opener the act removed is skipped, and a caller that places focus itself prevents the default in its own handler.
   */
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  }, [open]);
  const closeAutoFocus: NonNullable<ResponseStageDialogProps['onCloseAutoFocus']> = (event) => {
    const control = opener.current;
    opener.current = null;
    onCloseAutoFocus?.(event);
    if (event.defaultPrevented) return;
    event.preventDefault();
    if (control?.isConnected) control.focus();
  };
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        aria-describedby={undefined}
        className={cn(
          'flex flex-col gap-4',
          isPhone
            ? 'inset-0 top-0 left-0 h-dvh max-h-none w-full max-w-none translate-x-0 translate-y-0 gap-0 rounded-none border-0 p-0 sm:max-w-none'
            : cn('max-h-[calc(100dvh-2rem)]', size === 'form' ? 'sm:max-w-[640px]' : 'sm:max-w-[480px]'),
        )}
        data-response-dialog={isPhone ? 'phone-sheet' : 'dialog'}
        onCloseAutoFocus={closeAutoFocus}
        onOpenAutoFocus={onOpenAutoFocus}
        showCloseButton={false}
      >
        {isPhone ? (
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
            <DialogTitle className="text-heading-sm text-foreground">{title}</DialogTitle>
            <DialogClose asChild>
              <Button className="min-h-11" type="button" variant="outline">{closeName ?? 'Close'}</Button>
            </DialogClose>
          </div>
        ) : (
          <DialogTitle className="pr-2 text-heading-sm text-foreground">{title}</DialogTitle>
        )}
        <div className={cn('grid min-h-0 gap-4 overflow-y-auto', isPhone ? 'flex-1 content-start px-4 py-4' : '')}>{children}</div>
        <div className={cn('flex gap-2', isPhone ? 'flex-col border-t border-border px-4 py-3 [&>button]:min-h-11 [&>button]:w-full' : 'flex-row justify-end')}>
          {actions}
        </div>
      </DialogContent>
    </Dialog>
  );
}
