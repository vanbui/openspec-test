'use client';

import * as React from 'react';
import { Dialog as RDialog, DropdownMenu as RMenu, Popover as RPopover, Tooltip as RTooltip } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

/* Open on the first field, or else the first footer action, never the close X */
function focusFirst(e: Event) {
  const root = e.currentTarget as HTMLElement | null;
  if (!root) return;
  const target =
    root.querySelector<HTMLElement>('[data-autofocus]') ??
    root.querySelector<HTMLElement>('[data-body] :is(input:not([type=hidden]),textarea,select,[role=combobox],[role=radiogroup],[role=radio],[role=checkbox]):not([disabled]):not([tabindex="-1"])') ??
    root.querySelector<HTMLElement>('[data-footer] button:not([disabled])');
  if (target) {
    e.preventDefault();
    target.focus();
  }
}

/*
  Controlled dialogs have no Radix trigger to return to, so remember what had
  focus when one opened and go back there on close. If that control is gone
  (the action changed the page), land on the main region instead of <body>.
*/
function useReturnFocus(open: boolean | undefined) {
  const returnTo = React.useRef<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (open) returnTo.current = document.activeElement as HTMLElement | null;
  }, [open]);
  return React.useCallback((e: Event) => {
    const el = returnTo.current;
    returnTo.current = null;
    if (!el) return;
    e.preventDefault();
    if (el.isConnected && el !== document.body) el.focus();
    else document.getElementById('main')?.focus();
  }, []);
}

/* ---------- Dialog ---------- */

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
  trigger,
}: {
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  trigger?: React.ReactNode;
}) {
  const onCloseAutoFocus = useReturnFocus(open);
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <RDialog.Trigger asChild>{trigger}</RDialog.Trigger> : null}
      <RDialog.Portal>
        <RDialog.Overlay className="anim-overlay fixed inset-0 z-[60] bg-scrim" />
        <RDialog.Content
          onOpenAutoFocus={focusFirst}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            'anim-pop fixed left-1/2 top-1/2 z-[61] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-line bg-card shadow-pop',
            size === 'sm' && 'max-w-[30rem]',
            size === 'md' && 'max-w-[40rem]',
            size === 'lg' && 'max-w-[52rem]',
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <RDialog.Title className="font-serif text-xl font-medium tracking-tight text-ink">
                {title}
              </RDialog.Title>
              {description ? (
                <RDialog.Description className="mt-1 text-sm text-muted">{description}</RDialog.Description>
              ) : (
                <RDialog.Description className="sr-only">Dialog</RDialog.Description>
              )}
            </div>
            <RDialog.Close
              aria-label="Close"
              className="-mr-1 grid size-8 shrink-0 place-items-center rounded-full text-muted transition-[color,background-color,scale] duration-150 hover:bg-hover hover:text-ink active:scale-95"
            >
              <X className="size-4" aria-hidden="true" />
            </RDialog.Close>
          </div>
          {children ? <div data-body className="min-h-0 overflow-y-auto px-5 py-4">{children}</div> : null}
          {footer ? (
            <div data-footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>
          ) : null}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export const DialogClose = RDialog.Close;

/* ---------- Sheet (side panel) ---------- */

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  side = 'right',
  width = 'md',
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  side?: 'left' | 'right';
  width?: 'sm' | 'md' | 'lg';
}) {
  const onCloseAutoFocus = useReturnFocus(open);
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="anim-overlay fixed inset-0 z-[60] bg-scrim" />
        <RDialog.Content
          onOpenAutoFocus={focusFirst}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            'fixed inset-y-0 z-[61] flex w-full flex-col border-line bg-card shadow-pop',
            side === 'right' ? 'anim-sheet-right right-0 border-l' : 'anim-sheet-left left-0 border-r',
            width === 'sm' && 'max-w-[20rem]',
            width === 'md' && 'max-w-[32rem]',
            width === 'lg' && 'max-w-[40rem]',
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <RDialog.Title className="font-serif text-xl font-medium tracking-tight text-ink">{title}</RDialog.Title>
              {description ? (
                <RDialog.Description className="mt-1 text-sm text-muted">{description}</RDialog.Description>
              ) : (
                <RDialog.Description className="sr-only">Panel</RDialog.Description>
              )}
            </div>
            <RDialog.Close
              aria-label="Close"
              className="-mr-1 grid size-9 shrink-0 place-items-center rounded-full text-muted transition-[color,background-color,scale] duration-150 hover:bg-hover hover:text-ink active:scale-95"
            >
              <X className="size-4" aria-hidden="true" />
            </RDialog.Close>
          </div>
          <div data-body className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? (
            <div data-footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>
          ) : null}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

/* ---------- Menu ---------- */

export const Menu = RMenu.Root;
export const MenuTrigger = RMenu.Trigger;

export function MenuContent({
  children,
  align = 'end',
  className,
}: {
  children: React.ReactNode;
  align?: 'start' | 'end' | 'center';
  className?: string;
}) {
  return (
    <RMenu.Portal>
      <RMenu.Content
        align={align}
        sideOffset={6}
        className={cn(
          'anim-pop z-[70] min-w-48 origin-[var(--radix-dropdown-menu-content-transform-origin)] overflow-hidden rounded-xl border border-line bg-card p-1 shadow-pop',
          className,
        )}
      >
        {children}
      </RMenu.Content>
    </RMenu.Portal>
  );
}

export function MenuItem({
  children,
  onSelect,
  danger,
  disabled,
  asChild,
}: {
  children: React.ReactNode;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
  asChild?: boolean;
}) {
  return (
    <RMenu.Item
      asChild={asChild}
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        'flex cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted',
        danger
          ? 'text-danger-fg data-[highlighted]:bg-danger-bg [&_svg]:text-danger-fg'
          : 'text-ink data-[highlighted]:bg-accent-soft',
      )}
    >
      {children}
    </RMenu.Item>
  );
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return (
    <RMenu.Label className="px-2.5 pb-1 pt-2 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-muted">
      {children}
    </RMenu.Label>
  );
}

export function MenuSeparator() {
  return <RMenu.Separator className="my-1 h-px bg-line" />;
}

export const MenuRadioGroup = RMenu.RadioGroup;

export function MenuRadioItem({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <RMenu.RadioItem
      value={value}
      className="relative flex cursor-pointer select-none items-center gap-2 rounded-lg py-1.5 pl-7 pr-2.5 text-sm text-ink outline-none data-[highlighted]:bg-accent-soft"
    >
      <RMenu.ItemIndicator className="absolute left-2.5">
        <span className="block size-1.5 rounded-full bg-accent" />
      </RMenu.ItemIndicator>
      {children}
    </RMenu.RadioItem>
  );
}

/* ---------- Popover ---------- */

export const Popover = RPopover.Root;
export const PopoverTrigger = RPopover.Trigger;
export const PopoverClose = RPopover.Close;

export function PopoverContent({
  children,
  align = 'end',
  className,
  ariaLabel,
}: {
  children: React.ReactNode;
  align?: 'start' | 'end' | 'center';
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <RPopover.Portal>
      <RPopover.Content
        align={align}
        sideOffset={8}
        collisionPadding={12}
        aria-label={ariaLabel}
        className={cn(
          'anim-pop z-[70] w-[min(24rem,calc(100vw-1.5rem))] origin-[var(--radix-popover-content-transform-origin)] rounded-xl border border-line bg-card shadow-pop',
          className,
        )}
      >
        {children}
      </RPopover.Content>
    </RPopover.Portal>
  );
}

/* ---------- Tooltip ---------- */

export function TooltipProvider({ children }: { children: React.ReactNode }) {
  return (
    <RTooltip.Provider delayDuration={350} skipDelayDuration={150}>
      {children}
    </RTooltip.Provider>
  );
}

export function Tooltip({
  content,
  children,
  side = 'top',
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
}) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content
          side={side}
          sideOffset={6}
          className="anim-pop z-[80] max-w-64 origin-[var(--radix-tooltip-content-transform-origin)] rounded-md bg-ink px-2 py-1 text-xs text-paper"
        >
          {content}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}
