'use client';

/*
 * The Risks route's phone surfaces (18-UI-SPEC §11; D-26), loaded on demand by risk-card-list.tsx: `Filters and sort`'s
 * full-screen sheet (the view choice as a radio list, `Show`, sort and every column's filter, applied by its primary
 * `Show {n} risks`), the `More` menu with `Add risk`, and the create form in a full-screen sheet. The filters' words are
 * the column menu's and filter popover's (§5.1); the create form is the Risk form (RiskEditor) with its own Save.
 */

import Link from 'next/link';
import { Dialog as SheetPrimitive } from 'radix-ui';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/csrm/confirm-dialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { RiskEditor, type NewRiskDraft, type RiskEditorProps } from '@/features/assessments/risk-editor';
import { ASSIGNED_ANALYST_NOT_ELIGIBLE } from '@/features/responses/response-domain';
import { discardToast, newRiskLeaveCopy } from '@/features/risk-curation/risk-curation-domain';
import type { RiskSheetContext } from './risk-detail-sheet';
import type { RiskTableColumn } from './risk-table-columns';
import type { ResolvedView, RiskTableFilter, RiskTableViewRow, RiskTableViewState, SavedViewSummary } from './risk-table-view';

type ViewModule = typeof import('./risk-table-view');

const countFormat = new Intl.NumberFormat('en-AU');
const plural = (count: number, one: string, many: string) => `${countFormat.format(count)} ${count === 1 ? one : many}`;
const sheetClass = 'fixed inset-0 z-50 flex flex-col bg-surface shadow-overlay outline-none';

/** A full-screen sheet with its title and `Close` (§11), its body scrolling between them. */
function PhoneSheet({ title, slot, onClose, children, footer, holdClose }: { title: string; slot: string; onClose: () => void; children: ReactNode; footer?: ReactNode; holdClose?: () => boolean }) {
  /*
   * WR-10 (WCAG 2.4.3): the sheet has no trigger of its own, so on close, and when the table unmounts it, focus goes back
   * to the control focused when it opened; one a menu removed (`Add risk`) hands it to the `More` pill.
   */
  const [opener] = useState(() => (typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null));
  const back = (event: Event) => {
    event.preventDefault();
    const target = opener?.isConnected && opener !== document.body ? opener : document.querySelector<HTMLElement>('[data-risk-phone-more]');
    target?.focus();
  };
  return (
    /* WR-11: `holdClose` keeps the sheet open while its surface asks first; the surface closes it after. */
    <SheetPrimitive.Root onOpenChange={(open) => { if (!open && !holdClose?.()) onClose(); }} open>
      <SheetPrimitive.Portal>
        <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay" />
        <SheetPrimitive.Content aria-describedby={undefined} className={sheetClass} data-slot={slot} onCloseAutoFocus={back}>
          <div className="flex items-center justify-between gap-4 border-b border-border p-4">
            <SheetPrimitive.Title className="text-heading-sm text-foreground">{title}</SheetPrimitive.Title>
            <SheetPrimitive.Close asChild>
              <Button className="h-11 shrink-0" type="button" variant="outline">Close</Button>
            </SheetPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">{children}</div>
          {footer ? <div className="border-t border-border p-4">{footer}</div> : null}
        </SheetPrimitive.Content>
      </SheetPrimitive.Portal>
    </SheetPrimitive.Root>
  );
}

function RadioGroup({ label, name, options, value, onChange }: { label: string; name: string; options: readonly { value: string; label: string }[]; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div aria-labelledby={id} className="grid gap-2" role="radiogroup">
      <p className="text-sm font-medium text-foreground" id={id}>{label}</p>
      {options.map((option) => (
        <label className="flex min-h-11 items-center gap-3 text-sm text-foreground" key={option.value}>
          <input checked={value === option.value} className="size-4 accent-primary" name={name} onChange={() => onChange(option.value)} type="radio" />
          {option.label}
        </label>
      ))}
    </div>
  );
}

/** One column's filter (§5.1's kinds, in the popover's words), inside its disclosure. */
function ColumnFilter({ column, kind, filter, options, onChange }: {
  column: RiskTableColumn;
  kind: ReturnType<ViewModule['filterKindOf']>;
  filter: RiskTableFilter | null;
  options: readonly { value: string; label: string }[];
  onChange: (filter: RiskTableFilter | null) => void;
}) {
  const id = useId();
  const chosen = filter?.kind === 'oneOf' ? filter.value : [];
  const range = filter?.kind === 'dateRange' ? filter.value : {};
  const dates = (from: string | undefined, to: string | undefined) => {
    const value = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
    onChange(value.from || value.to ? { key: column.key, kind: 'dateRange', value } : null);
  };
  return (
    <div className="grid gap-2 ps-1">
      {kind === 'contains' ? (
        <label className="grid gap-1 text-sm text-foreground" htmlFor={`${id}-contains`}>
          Contains
          <Input id={`${id}-contains`} onChange={(event) => onChange(event.target.value.trim() ? { key: column.key, kind: 'contains', value: event.target.value } : null)} value={filter?.kind === 'contains' ? filter.value : ''} />
        </label>
      ) : null}
      {kind === 'dateRange' ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1 text-sm text-foreground">From<Input onChange={(event) => dates(event.target.value || undefined, range.to)} type="date" value={range.from ?? ''} /></label>
          <label className="grid gap-1 text-sm text-foreground">To<Input onChange={(event) => dates(range.from, event.target.value || undefined)} type="date" value={range.to ?? ''} /></label>
        </div>
      ) : null}
      {kind === 'oneOf' ? options.map((option) => (
        <label className="flex min-h-11 items-center gap-3 text-sm text-foreground" key={option.value}>
          <input
            checked={chosen.includes(option.value)}
            className="size-4 accent-primary"
            onChange={(event) => {
              const next = event.target.checked ? [...chosen.filter((value) => value !== option.value), option.value] : chosen.filter((value) => value !== option.value);
              onChange(next.length > 0 ? { key: column.key, kind: 'oneOf', value: next.slice(0, 50) } : null);
            }}
            type="checkbox"
          />
          {option.label}
        </label>
      )) : null}
      <label className="flex min-h-11 items-center gap-3 text-sm text-foreground">
        <input checked={filter?.kind === 'isEmpty'} className="size-4 accent-primary" onChange={(event) => onChange(event.target.checked ? { key: column.key, kind: 'isEmpty' } : null)} type="checkbox" />
        Is empty
      </label>
    </div>
  );
}

export type RiskFiltersSheetProps = {
  columns: readonly RiskTableColumn[];
  module: ViewModule;
  /** Every row the view reads, the withdrawn ones included, so the count follows `Show`. */
  rows: readonly RiskTableViewRow[];
  state: RiskTableViewState;
  views: readonly SavedViewSummary[];
  /** How many of the rows are withdrawn (`Withdrawn ({w})`). */
  withdrawn: number;
  onApply: (state: RiskTableViewState, view: ResolvedView | null) => void;
  onClose: () => void;
  /** WR-02 (§7.1): a round is open, so Standard holds the Decision column. */
  roundOpen?: boolean | undefined;
};

/** `Filters and sort` (§11): a draft of the view's state, applied only by `Show {n} risks`. */
export function RiskFiltersSheetPanel({ columns, module, rows, state, views, withdrawn, onApply, onClose, roundOpen }: RiskFiltersSheetProps) {
  const offeredKeys = columns.map((column) => column.key);
  const [draft, setDraft] = useState(state);
  const [opened, setOpened] = useState<string | null>(null);
  const viewChoices = [...Object.values(module.BUILT_IN_VIEWS), ...views].map((view) => ({ value: view.id, label: view.name }));
  const count = module.applyRiskTableView(rows, draft).length;
  const sort = draft.definition.sort[0] ?? null;
  const filterOf = (key: string) => draft.definition.filters.find((filter) => filter.key === key) ?? null;
  const setFilter = (key: string, filter: RiskTableFilter | null) => setDraft((current) => ({ ...current, definition: module.withFilter(current.definition, key, filter) }));
  const filterable = columns.filter((column) => column.key !== 'status');
  return (
    <PhoneSheet
      footer={<Button className="h-11 w-full" onClick={() => { onApply(draft, module.resolveView(draft.view, views, offeredKeys, { roundOpen })); onClose(); }} type="button">{`Show ${plural(count, 'risk', 'risks')}`}</Button>}
      onClose={onClose}
      slot="risk-filters-sheet"
      title="Filters and sort"
    >
      <RadioGroup
        label="View"
        name="risk-view"
        onChange={(id) => {
          const view = module.resolveView(id, views, offeredKeys, { roundOpen });
          if (view) setDraft((current) => ({ ...current, view: view.id, definition: view.definition }));
        }}
        options={viewChoices}
        value={draft.view}
      />
      <RadioGroup
        label="Show"
        name="risk-show"
        onChange={(show) => setDraft((current) => ({ ...current, show: show as RiskTableViewState['show'] }))}
        options={[
          { value: 'active', label: `Active (${countFormat.format(rows.length - withdrawn)})` },
          { value: 'withdrawn', label: `Withdrawn (${countFormat.format(withdrawn)})` },
        ]}
        value={draft.show}
      />
      <div className="grid gap-2">
        <label className="grid gap-1 text-sm font-medium text-foreground">
          Sort
          <select
            className="h-11 rounded-md border border-input bg-surface px-3 text-sm text-foreground"
            onChange={(event) => setDraft((current) => ({ ...current, definition: module.sortBy(current.definition, event.target.value, sort?.direction ?? 'asc', false) }))}
            value={sort?.key ?? 'riskNumber'}
          >
            {columns.filter((column) => column.key !== 'status').map((column) => <option key={column.key} value={column.key}>{column.header}</option>)}
          </select>
        </label>
        <RadioGroup
          label="Sort"
          name="risk-sort-direction"
          onChange={(direction) => setDraft((current) => ({ ...current, definition: module.sortBy(current.definition, sort?.key ?? 'riskNumber', direction as 'asc' | 'desc', false) }))}
          options={[{ value: 'asc', label: 'Sort ascending' }, { value: 'desc', label: 'Sort descending' }]}
          value={sort?.direction ?? 'asc'}
        />
      </div>
      <div className="grid gap-1">
        <p className="text-sm font-medium text-foreground">Filter</p>
        {filterable.map((column) => {
          const shown = opened === column.key;
          return (
            <div className="border-b border-border" key={column.key}>
              <button aria-expanded={shown} className="flex min-h-11 w-full items-center justify-between text-left text-sm text-foreground" onClick={() => setOpened(shown ? null : column.key)} type="button">
                {column.header}
                {filterOf(column.key) ? <span aria-hidden="true" className="size-2 rounded-full bg-primary" /> : null}
              </button>
              {shown ? (
                <ColumnFilter
                  column={column}
                  filter={filterOf(column.key)}
                  kind={module.filterKindOf(column.kind)}
                  onChange={(filter) => setFilter(column.key, filter)}
                  options={module.checklistOptions(rows, column.key, column.options)}
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </PhoneSheet>
  );
}

/** §11's `More`, mounted open by its pill's press: `Add risk`, then `Import` (18-19), each when the analyst may. */
export function RiskPhoneMoreMenu({ onAdd, importHref = null, trigger }: { onAdd: (() => void) | null; importHref?: string | null; trigger: ReactNode }) {
  return (
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onAdd ? <DropdownMenuItem className="min-h-11" onSelect={onAdd}>Add risk</DropdownMenuItem> : null}
        {importHref ? <DropdownMenuItem asChild className="min-h-11"><Link href={importHref}>Import</Link></DropdownMenuItem> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const unavailableSearch: RiskEditorProps['options']['searchSystems'] = async () => ({ ok: false, formError: 'The selection service is unavailable. Please try again later.' });

/* The last discard's toast while it offers Undo. It outlives the sheet that raised it, so it is not the sheet's state. */
let discardToastId: string | null = null;

/** §11's `Add risk`: the Risk form in create mode, full screen, with its own Save; Strapi decides the write. */
export function RiskAddSheetPanel({ context, draft = null, onClose, onCreated, onReopen }: {
  context: RiskSheetContext;
  /** What a discarded new risk held, when its Undo reopened the sheet. */
  draft?: NewRiskDraft | null;
  onClose: () => void;
  onCreated: () => void;
  /** The discard's Undo: open the sheet again from what was typed. */
  onReopen: (draft: NewRiskDraft) => void;
}) {
  const { assessment } = context;
  const assigned = assessment.releaseForResponse.assignedAnalyst?.documentId ?? null;
  const options: RiskEditorProps['options'] = {
    riskTypes: context.riskTypes,
    users: assessment.ownerLabels,
    requestSystems: context.requestSystems,
    requestAssets: context.requestAssets,
    relationLabels: context.relationLabels,
    searchSystems: context.searchSystems ?? unavailableSearch,
    searchAssets: context.searchAssets ?? unavailableSearch,
    ownerNotEligible: (person: { documentId: string }) => (person.documentId === assigned ? ASSIGNED_ANALYST_NOT_ELIGIBLE : null),
  };
  /* WR-11 (D-17; 16 §7): closing with a typed new risk asks with Phase 16's leave words, as the shell's links do. */
  const [holds, setHolds] = useState(false);
  const [asking, setAsking] = useState(false);
  /* FE3-16: an open sheet withdraws an earlier discard's toast, whose Undo could no longer reopen what was discarded. */
  useEffect(() => {
    if (discardToastId !== null) toast.dismiss(discardToastId);
    discardToastId = null;
  }, []);
  /*
   * 16-UI-SPEC §7 (D-17, UI-D28): Discard new risk closes the sheet at once. A form that held input offers Undo, which
   * reopens it with what was typed; an untouched one closes silently. Nothing is sent, so nothing is recorded.
   */
  const discard = (typed: NewRiskDraft | null) => {
    onClose();
    if (typed) discardToastId = successToast(discardToast(), { action: toastAction('Undo', () => onReopen(typed)) });
  };
  return (
    <PhoneSheet holdClose={() => { if (holds) setAsking(true); return holds; }} onClose={onClose} slot="risk-add-sheet" title="Add risk">
      <ConfirmDialog
        {...newRiskLeaveCopy}
        confirmVariant="destructive"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.querySelector<HTMLElement>('[data-slot="risk-add-sheet"] input, [data-slot="risk-add-sheet"] textarea')?.focus();
        }}
        onConfirm={() => { setAsking(false); onClose(); }}
        onOpenChange={(open) => { if (!open) setAsking(false); }}
        open={asking}
      />
      <RiskEditor
        assessmentId={assessment.documentId}
        draft={draft ?? undefined}
        focusFirstField
        mode="create"
        onCreated={() => { onCreated(); onClose(); }}
        onDiscard={discard}
        onHoldsInput={setHolds}
        options={options}
        requestId={assessment.assessmentRequest.documentId}
        riskScale={assessment.riskScale ?? null}
        searchOwners={context.searchOwners}
      />
    </PhoneSheet>
  );
}
