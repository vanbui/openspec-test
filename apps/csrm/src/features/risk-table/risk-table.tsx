'use client';

/*
 * The risk table (18-UI-SPEC §1.3, §2; D-05, D-07, D-12, D-16, D-17; X-53, X-60): an assessment's risks in the DataTable's
 * grid mode. It owns the cell selection, the change set and the editing cell in React state; every key maps through
 * gridKeyAction and every edit through applyCellEdits. Whether anything may be written is the caller's mode, from the
 * server's riskTableMode (18-04): the grid presents it and Strapi re-authorises every write (18-07). The change set is
 * kept for the tab in session storage (18-12; D-12), restored on mount, and leaving the record with it asks first (§1.1).
 * Rows are added and duplicated into it, and the bar's selection group withdraws, reinstates and confirms AI values
 * through Phase 16's and Phase 12's operations (§3.2, §3.7). `Save changes` and Ctrl+S send it in one request through the Server
 * Action (§3.4; D-13): the saved values show at once, pending until the save answers, then the rows read as stored and the
 * toast offers the save's Undo, which saves the inverse with the saved values as bases (D-15). Copy, cut, paste and the
 * cell menu load on demand (risk-table-clipboard-ui.tsx, 18-13), prefetched on the grid's first focus.
 */

import type { CellSelectionState, ColumnVisibilityState, Updater } from '@tanstack/react-table';
import { functionalUpdate } from '@tanstack/react-table';
import { ChevronDown, Columns3, Download, Ellipsis, Keyboard, Plus, Search, Upload, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition, type ComponentType, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';

import { RegisterRecordHeaderActions } from '@/components/csrm/record-header-actions';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { DataGrid, type DataGridApi, type DataGridCellState, type DataGridColumn } from '@/components/csrm/data-grid';
import { useLeaveGuard } from '@/components/csrm/navigation-guard';
import { EmptyState } from '@/components/states/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import type { CurationAct } from '@/features/risk-curation/risk-curation-domain';
import { formatInstant } from '@/lib/time/format-instant';
import type { RiskTableFacts, RiskTableLookups } from './risk-table-columns';
import type { ResolvedView, RiskTableViewDefinition, RiskTableViewPresentation, RiskTableViewState, SavedViewSummary } from './risk-table-view';
import { RiskTableHeader } from './risk-table-header';
import type { CellEditorMove, CellEditorProps } from './cell-editors/basic-cell-editors';
import type { BulkRisk } from './risk-table-bulk';
import type { RestoredChangeSet } from './risk-table-session';
import type { ClipboardBridge } from './risk-table-clipboard-ui';
import type { NewRiskDraft } from '@/features/assessments/risk-editor';
import type { RiskSheetContext } from './risk-detail-sheet';
import { RiskGridCell } from './risk-grid-cell';
import { loadViewsMenu } from './views-menu-loader';
import { DEFAULT_COLUMN_KEYS, controlLine, controlsLabel, controlsOf, formatTableDate, type RiskTableColumn, type RiskTableColumnKind, type RiskTableRow } from './risk-table-columns';
import {
  announcement,
  applyCellEdits,
  conflictCount,
  conflictUndoLabels,
  keepAllMine,
  takeAllTheirs,
  deriveStageRating,
  errorCount,
  keepMine,
  markedCells,
  storedValueOf,
  takeTheirs,
  changedCellCount,
  changedRowCount,
  changeSetToRequest,
  clearCells,
  discardToastText,
  EMPTY_UNDO_STACK,
  emptyChangeSet,
  fillSelection,
  gridKeyAction,
  pendingEditOf,
  pushUndo,
  redoChange,
  undoChange,
  undoLabels,
  addPlannedControl,
  addNewRow,
  aiProposedCells,
  duplicateRow,
  isNewRow,
  removeNewRow,
  riskTableLeaveCopy,
  rowsWithUnsavedChanges,
  selectedRowIds,
  selectionCells,
  unsavedSelectionLine,
  markCellErrors,
  pendingControlsOf,
  parseTypedDate,
  typedDateText,
  type CellErrorReason,
  type CellValue,
  type ChangeCell,
  type ChangeSet,
  type GridAnnouncement,
  type ChangeCellRef,
  type RiskChangesBody,
  type SaveOutcome,
  type StandingReviewLine,
  type StoredRow,
  type UndoStack,
} from './risk-table-domain';
import {
  RATING_STAGE_FIELDS,
  convertTypedLevel,
  convertTypedRating,
  deriveFromServedScale,
  levelReading,
  ratingReading,
  stageFieldOf,
  type RatingStage,
  type ServedScale,
} from './risk-scale-domain';

/*
 * An editor's code still loading shows a skeleton only after 300ms, by the loader's own timer (D-27; §13). A surface (the
 * sheet, the paste preview) passes its own placement and takes no room until then (18-REVIEW WG-08).
 */
const EDITOR_SKELETON_DELAY_MS = 300;
export function EditorLoading({ surface }: { surface?: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), EDITOR_SKELETON_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return shown ? <Skeleton className={surface ?? 'h-8 w-full'} data-slot="risk-table-editor-skeleton" /> : surface ? null : <span className="block h-8 w-full" />;
}
/* A rejected on-demand load: the press does nothing, and the next press loads again (18-REVIEW WG-08). */
const ignore = () => undefined;

/* The editors load on demand (D-27): the grid's first load carries none of them, and focusing the grid prefetches them. */
const loadBasicEditors = () => import('./cell-editors/basic-cell-editors');
const loadPickerEditors = () => import('./cell-editors/picker-cell-editors');
const TextCellEditor = dynamic(() => loadBasicEditors().then((module) => module.TextCellEditor), { ssr: false, loading: () => <EditorLoading /> });
const PickListCellEditor = dynamic(() => loadBasicEditors().then((module) => module.PickListCellEditor), { ssr: false, loading: () => <EditorLoading /> });
const DateCellEditor = dynamic(() => loadBasicEditors().then((module) => module.DateCellEditor), { ssr: false, loading: () => <EditorLoading /> });
const PersonCellEditor = dynamic(() => loadPickerEditors().then((module) => module.PersonCellEditor), { ssr: false, loading: () => <EditorLoading /> });
const RecordCellEditor = dynamic(() => loadPickerEditors().then((module) => module.RecordCellEditor), { ssr: false, loading: () => <EditorLoading /> });
const ControlCellEditor = dynamic(() => loadPickerEditors().then((module) => module.ControlCellEditor), { ssr: false, loading: () => <EditorLoading /> });
const LongTextCellEditor = dynamic(() => loadBasicEditors().then((module) => module.LongTextCellEditor), { ssr: false, loading: () => <EditorLoading /> });
/* X-57: the matrix picker loads on demand too (form 15: nothing here reaches risk-editor.tsx). */
const MatrixPicker = dynamic(() => import('./matrix-picker').then((module) => module.MatrixPicker), { ssr: false, loading: () => <EditorLoading /> });
/* The bar's bulk acts and the kept change set load on demand too (E-9): the first load carries neither. */
const loadBulk = () => import('./risk-table-bulk');
const BulkCurationPopover = dynamic(() => loadBulk().then((module) => module.BulkCurationPopover), { ssr: false, loading: () => <EditorLoading /> });
/*
 * The unsaved-changes bar loads on demand too (18-14; E-1, E-6): it is mounted once the editable grid first takes focus or
 * has content, so it still slides in on its first change, and a read-only table never loads it or its tooltips.
 */
const loadBar = () => import('./unsaved-changes-bar');
const UnsavedChangesBar = dynamic(() => loadBar().then((module) => module.UnsavedChangesBar), { ssr: false });
const RiskTableSession = dynamic(() => import('./risk-table-session').then((module) => module.RiskTableSession), { ssr: false });
/* §6 (D-06; F-B19): the risk detail sheet, with the per-risk card, loads only when a risk is opened. */
/*
 * 18-18 (E-1, E-6): the save path, family X's cell lines and the save alert load on the table's first change, refused
 * paste or save (risk-table-save.tsx), so a read-only or untouched grid's first load carries none of them.
 */
type SaveModule = typeof import('./risk-table-save');
/*
 * 18-18 (§11; D-26; E-1, E-6): below 768px the phone cards, `Filters and sort` and `More` load once the width says phone;
 * until then, and at every wider width, the grid's own cards render (number and statement), so the first load is the grid's.
 */
type CardsModule = typeof import('./risk-card-list');
let cardsModule: CardsModule | null = null;
const PHONE_QUERY = '(max-width: 767.98px)';
let saveModule: SaveModule | null = null;
const loadSaveModule = () => import('./risk-table-save').then((module) => (saveModule = module));
const loadSheet = () => import('./risk-detail-sheet');
const RiskDetailSheet = dynamic(() => loadSheet().then((module) => module.RiskDetailSheet), { ssr: false, loading: () => <EditorLoading surface="fixed inset-y-0 right-0 z-50 w-full rounded-none sm:max-w-xl" /> });
/* §2.2 (D-06): `More risk actions` loads its menu and the four acts' forms on the pill's first press. */
const actionsPill = (onClick?: () => void) => <Button className="rounded-full max-md:hidden" onClick={onClick} size="sm" type="button" variant="outline"><Ellipsis aria-hidden="true" />More risk actions</Button>;
const RiskTableActionsMenu = dynamic(() => import('./risk-table-actions-menu').then((module) => module.RiskTableActionsMenu), { ssr: false, loading: () => actionsPill() });
/*
 * 18-19 (§9.2; D-24; E-1, E-6): the header's Export is a placeholder whose press loads 19-06's ExportButton and dialog with
 * the view's columns and the unsaved note (risk-table-export.tsx), opened at once; a hover or focus only fetches the code.
 */
type ExportModule = typeof import('./risk-table-export');
/* 18-19 (§2.5; D-17): the `Keyboard shortcuts` dialog loads on the toolbar pill's press or `?` in the grid. */
type ShortcutsModule = typeof import('./keyboard-shortcuts-dialog');
const loadShortcuts = () => import('./keyboard-shortcuts-dialog');
const loadExportModule = () => import('./risk-table-export');
/** The placeholder, as 19-06's ExportButton renders: an outline pill named `Export {heading}`, never disabled. */
const exportPill = (heading: string, onOpen?: (open: boolean) => void) => (
  <Button aria-haspopup="dialog" aria-label={`Export ${heading}`} onClick={() => onOpen?.(true)} onFocus={() => onOpen?.(false)} onPointerEnter={() => onOpen?.(false)} type="button" variant="outline">
    <Download aria-hidden="true" className="size-4" />
    Export
  </Button>
);
/* Copy, cut, paste and the cell menu load on demand too (18-13): the first load carries only these hooks. */
type ClipModule = typeof import('./risk-table-clipboard-ui');
let clipModule: ClipModule | null = null;
function withClip(run: (module: ClipModule) => void): void {
  if (clipModule) run(clipModule);
  else void import('./risk-table-clipboard-ui').then((module) => run((clipModule = module)), ignore);
}

/*
 * The views (18-14; §5.1, §5.2): the Risks page applies the address's view on the server for the first render, so the
 * grid's first load carries only the toolbar, the headers and this state. The view module, the column menu and filter,
 * the views menu and the column chooser load on demand (E-1, E-6), from the analyst's act or the remembered view.
 */
type ViewModule = typeof import('./risk-table-view');
type ArrivalModule = typeof import('./risk-table-arrival');
type PopModule = typeof import('./column-filter-popover');
type MenuModule = typeof import('./views-menu');
type ChooserModule = typeof import('@/components/csrm/column-chooser');
let viewModule: ViewModule | null = null;
let popModule: PopModule | null = null;
const loadViewModule = () => import('./risk-table-view').then((module) => (viewModule = module));
const loadPopModule = () => import('./column-filter-popover').then((module) => (popModule = module));
const SEARCH_DELAY_MS = 150;
type Floating = { kind: 'menu' | 'filter'; key: string; host: HTMLElement; opener: HTMLElement | null };

/* What `Duplicate` copies besides the columns' fields: each stage's override reason, so a copied override stays explained. */
const DUPLICATED_REASONS = ['inherentRatingOverrideReason', 'residualRatingOverrideReason'] as const;

/** The editor for each kind (§2.4; D-11). Strapi validates every write; the web mirrors its checks per cell. */
const EDITORS: Partial<Record<RiskTableColumnKind, ComponentType<CellEditorProps>>> = {
  text: TextCellEditor,
  longText: LongTextCellEditor,
  record: RecordCellEditor,
  controls: ControlCellEditor,
  pickList: PickListCellEditor,
  date: DateCellEditor,
  person: PersonCellEditor,
  // A typed level, score or rating converts on commit (§4.2); Enter and F2 open the matrix picker instead.
  likelihood: TextCellEditor,
  consequence: TextCellEditor,
  rating: TextCellEditor,
};

/** The kinds a stage's matrix picker sets together (§4.1). */
const STAGE_KINDS: ReadonlySet<RiskTableColumnKind> = new Set<RiskTableColumnKind>(['likelihood', 'consequence', 'rating']);

/** Selection announcements wait for the keys to settle (§2.5: debounced). */
const SELECTION_ANNOUNCEMENT_DELAY_MS = 250;

export type RiskTableMode = { editable: boolean; reason: string | null };

export type RiskTableProps = {
  assessment: { documentId: string; assessmentNumber: string };
  rows: readonly RiskTableRow[];
  columns: readonly RiskTableColumn[];
  mode: RiskTableMode;
  densityUserId: string;
  /** The scale in use (D-20): the matrix, the conversions and the ratings' readings come only from it. */
  riskScale?: ServedScale | null;
  /** Whether the assessment is released: its ratings then read as released, with no derivation shown (§4.3). */
  released?: boolean;
  /** The review that stands, if any (17.1 D-07): the bar says saving withdraws it. */
  review?: StandingReviewLine | null;
  /** The person editor's search: 17-04's hardened people search (G-17). */
  searchPeople?: CellEditorProps['searchPeople'];
  /** The record pickers' searches (X-2): the impacted system's, the impacted asset's and the control library's. */
  searchSystems?: CellEditorProps['recordSearch'];
  searchAssets?: CellEditorProps['recordSearch'];
  searchControls?: CellEditorProps['recordSearch'];
  /** The Risk Types the Risk Type picker offers, as the route serves them (the active ones; 22-09). */
  riskTypes?: readonly { documentId: string; name: string }[];
  /** Phase 22 (22-22; X-77): the retired Risk Types the rows hold, by their served names; never offered. */
  heldRiskTypes?: readonly { documentId: string; name: string }[];
  /** The session draft owner key (draft-owner-key.ts): the change set and typed reasons are kept per person; null keeps none. */
  draftOwnerKey?: string | null;
  /**
   * What the proposals read serves: whether the analyst may confirm AI values (false for the analyst who raised the
   * request, G-1), and each risk's open AI changes, or null when no count is served.
   */
  aiReview?: { mayConfirm: boolean; openChanges: Readonly<Record<string, number>> | null };
  /** The saved views the page read (18-10), each read fail safe; null when the read failed. */
  views?: readonly SavedViewSummary[] | null;
  /** The address's view as the page applied it for the first render (D-08; X-10); none keeps the table without views. */
  initialView?: RiskTableViewPresentation | null;
  /** Where the browser keeps the last view used, per person (`csrm:risk-table-view:{owner}`); null keeps none. */
  viewMemoryKey?: string | null;
  /** What the view's rows read beside the risks: the read's names and the computed columns' facts (18-12). */
  viewContext?: { lookups?: RiskTableLookups; facts?: RiskTableFacts };
  /** What the risk detail sheet reads beside its on-open read (§6; F-W17); none offers no sheet. */
  sheet?: RiskSheetContext;
  /** The page's server-rendered toolbar figure: `{n} open AI {proposal|proposals}` (18-17; UI-D15). */
  toolbarFigure?: ReactNode;
  /**
   * 18-19 (§2.2, §9; D-23, D-24): the analyst's record header actions, which the table places because Export sends its
   * current view: the record's `History` (none before the gate), `Import` in editable mode, then `Export`, last.
   */
  headerActions?: { history: ReactNode };
  /**
   * The participant's table (18-18; §8): no views menu and no `Show` of its own (the page's filter gives the rows), the
   * Risk number cell its owner renders (the card link, the roll-up and `Your risk`), and the working definition handed
   * to its owner to keep, never written to the address.
   */
  participant?: { numberCell: (row: RiskTableRow) => ReactNode; keep: (definition: RiskTableViewDefinition) => void };
  /** 22-24 (22-UI-SPEC §11.2; D-23): the served analyst detail says this draft was started without AI. */
  startedWithoutAi?: boolean;
};

/** The bar's reason popover while it is open: the act, its risks, the control that opened it, and a refusal's reason and line. */
type CurationOpen = { act: CurationAct; risks: readonly BulkRisk[]; opener: HTMLElement | null; reason?: string; error?: string | null };

/** An unsaved new row as the grid shows it: marked `New` in its number cell (the number arrives on save), active. */
function newRowOf(row: ChangeSet['newRows'][number]): RiskTableRow {
  return { ...row.fields, documentId: row.key, riskNumber: 'New', withdrawal: null } as unknown as RiskTableRow;
}

/* The rating stages: an edit of an input clears the stage's override when the save applies it (D-22). */
const STAGE_OF: Readonly<Record<string, { rating: string; reason: string }>> = Object.freeze({
  inherentLikelihood: { rating: 'inherentRating', reason: 'inherentRatingOverrideReason' },
  highestInherentConsequence: { rating: 'inherentRating', reason: 'inherentRatingOverrideReason' },
  inherentRating: { rating: 'inherentRating', reason: 'inherentRatingOverrideReason' },
  residualLikelihood: { rating: 'residualRating', reason: 'residualRatingOverrideReason' },
  highestResidualConsequence: { rating: 'residualRating', reason: 'residualRatingOverrideReason' },
  residualRating: { rating: 'residualRating', reason: 'residualRatingOverrideReason' },
});
const STAGE_INPUTS: Readonly<Record<string, readonly [string, string]>> = Object.freeze({
  inherentRating: ['inherentLikelihood', 'highestInherentConsequence'],
  residualRating: ['residualLikelihood', 'highestResidualConsequence'],
});

/** The alert above the grid after a refused save (§3.4, §3.5): it stays until the next save. */
type SaveAlert = 'conflicts' | 'invalid' | null;

/** The viewer's own zone for an instant the browser shows after an act (X-3). */
function browserZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

type EditingCell = {
  rowId: string;
  columnKey: string;
  initial: string;
  typed: boolean;
  /** The stage's matrix picker is open on the cell, with the override shown for a typed departing rating (§4.2). */
  matrix?: { overrideRating: string | null };
};
type ActiveCell = { rowId: string; columnId: string };

/* A read-only cell in an editable grid (pilot amendment 20). */
const cannotEdit = (header: string) => `You can’t edit ${header} in the table.`;

const countFormat = new Intl.NumberFormat('en-AU');
const plural = (count: number, one: string, many: string) => `${countFormat.format(count)} ${count === 1 ? one : many}`;

function textValue(value: unknown): CellValue {
  return typeof value === 'string' ? value : null;
}

function firstCellSelection(rows: readonly RiskTableRow[], columnKey: string | undefined): CellSelectionState {
  const row = rows[0];
  if (!row || !columnKey) return [];
  return [{ anchorRowId: row.documentId, anchorColumnId: columnKey, focusRowId: row.documentId, focusColumnId: columnKey }];
}

/** The rows a save answered with, as stored after it, over the rows the page served when they were taken. */
type SavedRows = { readonly served: readonly RiskTableRow[]; readonly risks: ReadonlyMap<string, StoredRow> };

const asStored = (rows: readonly RiskTableRow[]): StoredRow[] => rows as unknown as StoredRow[];

const sameAddress = (a: URL, b: URL) => a.pathname === b.pathname && a.hash === b.hash && new URLSearchParams(a.search).toString() === new URLSearchParams(b.search).toString();

/*
 * The route's address (X-10; §6's `?risk=`) moves through the router, with no scroll: 16-15's rule on the Overview. A
 * native history.replaceState left the router's tree keyed to the address the page loaded with, so the next act's
 * refreshed page counted as a new page and moved the page behind the sheet to its top (18-16). Each change reads the
 * page once for its address; the table and the sheet keep their state, as on any refresh. `current` is the address
 * last asked for until the router has it, so a change made meanwhile builds on it; an unchanged address asks nothing.
 */
function useRouterAddress() {
  const router = useRouter();
  const asked = useRef<string | null>(null);
  return useMemo(() => {
    const current = () => {
      if (asked.current && sameAddress(new URL(asked.current), new URL(window.location.href))) asked.current = null;
      return new URL(asked.current ?? window.location.href);
    };
    const replace = (href: string) => {
      const next = new URL(href, window.location.href);
      if (sameAddress(next, current())) return;
      asked.current = next.href;
      router.replace(`${next.pathname}${next.search}${next.hash}`, { scroll: false });
    };
    return { current, replace };
  }, [router]);
}

export function RiskTable(props: RiskTableProps) {
  const { assessment, rows: servedRows, columns, mode: servedMode, densityUserId, riskScale = null, review = null, searchPeople, searchSystems, searchAssets, searchControls, riskTypes, heldRiskTypes, released = false, draftOwnerKey = null, aiReview, initialView = null, viewMemoryKey = null, viewContext } = props;
  const router = useRouter();
  const address = useRouterAddress();
  const alertTitleRef = useRef<HTMLDivElement | null>(null);
  const lineId = useId();
  const referenceId = useId();
  const apiRef = useRef<DataGridApi | null>(null);

  /*
   * What a save stored shows at once, over the rows the page served (§3.4). The save revalidates the route, so the page
   * serves the stored rows with the read's own facts (the decision state, the review) and the saved rows step aside.
   */
  const [savedRows, setSavedRows] = useState<SavedRows>(() => ({ served: servedRows, risks: new Map() }));
  const rows = useMemo<readonly RiskTableRow[]>(() => {
    if (savedRows.served !== servedRows || savedRows.risks.size === 0) return servedRows;
    return servedRows.map((row) => {
      const stored = savedRows.risks.get(row.documentId);
      return stored ? ({ ...row, ...stored } as RiskTableRow) : row;
    });
  }, [savedRows, servedRows]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const servedRef = useRef(servedRows);
  servedRef.current = servedRows;

  const [viewMod, setViewMod] = useState<ViewModule | null>(viewModule);
  const [viewState, setViewState] = useState<RiskTableViewState | null>(initialView?.state ?? null);
  const [savedViews, setSavedViews] = useState<readonly SavedViewSummary[]>(props.views ?? []);
  const [viewBase, setViewBase] = useState<ResolvedView | null>(() => initialView && {
    id: initialView.state.view, name: initialView.name, builtIn: initialView.state.view.startsWith('builtin:'), definition: initialView.base,
    saved: (props.views ?? []).find((view) => view.id === initialView.state.view) ?? null,
  });
  const [searchText, setSearchText] = useState(initialView?.state.search ?? '');
  /* §6: the risk whose sheet is open, by documentId; `?risk={risk number}` opens it on arrival (18-14 keeps it). */
  const [actionsMenu, setActionsMenu] = useState(false);
  /* §11: the phone surface open now: `Filters and sort` or `Add risk`'s form. */
  const [phoneSheet, setPhoneSheet] = useState<'filters' | 'add' | null>(null);
  /* 16-UI-SPEC §7 (D-17): what a discarded new risk held, once its toast's Undo reopens the phone's Add risk sheet. */
  const [newRiskDraft, setNewRiskDraft] = useState<NewRiskDraft | null>(null);
  const openAddRisk = (draft: NewRiskDraft | null) => { setNewRiskDraft(draft); setPhoneSheet('add'); };
  /* §2.5: the shortcuts dialog once its code is in, and the control focus returns to when it closes. */
  const [shortcuts, setShortcuts] = useState<{ module: ShortcutsModule; open: boolean } | null>(null);
  const shortcutsOpener = useRef<HTMLElement | null>(null);
  const openShortcuts = (opener: HTMLElement | null) => {
    shortcutsOpener.current = opener;
    void loadShortcuts().then((module) => setShortcuts({ module, open: true }), () => undefined);
  };
  const [cardsMod, setCardsMod] = useState<CardsModule | null>(cardsModule);
  useEffect(() => {
    // A browser without media queries (a test environment) keeps the grid's own cards.
    const query = typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : null;
    if (!query) return;
    const load = () => {
      if (query.matches && !cardsModule) void import('./risk-card-list').then((module) => setCardsMod((cardsModule = module)), ignore);
    };
    load();
    query.addEventListener('change', load);
    return () => query.removeEventListener('change', load);
  }, []);
  const [sheetRisk, setSheetRisk] = useState<string | null>(() => {
    const number = initialView?.keep.find(([name]) => name === 'risk')?.[1];
    return (number && servedRows.find((row) => row.riskNumber === number)?.documentId) || null;
  });
  const viewTouched = useRef(false);
  /* Under Withdrawn the grid is read-only (§7.3; 16 D-08): Reinstate, in the bar, is the only act. */
  const showWithdrawn = viewState?.show === 'withdrawn';
  const mode = useMemo<RiskTableMode>(() => (showWithdrawn ? { editable: false, reason: servedMode.reason } : servedMode), [showWithdrawn, servedMode]);
  const offeredKeys = useMemo(() => columns.map((column) => column.key), [columns]);
  const withView = (run: (module: ViewModule) => void) => {
    if (viewModule) {
      if (!viewMod) setViewMod(viewModule);
      run(viewModule);
    } else void loadViewModule().then((module) => { setViewMod(module); run(module); }, ignore);
  };
  const changeView = (update: (state: RiskTableViewState, module: ViewModule) => RiskTableViewState) => withView((module) => {
    viewTouched.current = true;
    setViewState((state) => (state ? update(state, module) : state));
  });
  const changeDefinition = (update: (definition: RiskTableViewDefinition, module: ViewModule) => RiskTableViewDefinition) =>
    changeView((state, module) => ({ ...state, definition: update(state.definition, module) }));
  const selectView = (picked: ResolvedView, options?: { keep?: boolean }) => withView((module) => {
    const view = module.withRoundView(picked, initialView?.roundDefaults);
    viewTouched.current = true;
    setViewBase(view);
    setViewState((state) => (state ? { ...state, view: view.id, definition: options?.keep ? state.definition : view.definition } : state));
  });
  /* The view's rows (the stored values, never unsaved edits) and their order: the page's until the module loads. */
  const viewRows = useMemo(() => (viewMod && viewState ? rows.map((row) => viewMod.riskTableRowFromRisk(row, { scale: riskScale, ...viewContext })) : null), [viewMod, viewState, rows, riskScale, viewContext]);
  const viewOrder = useMemo(() => {
    if (!viewState) return null;
    return viewMod && viewRows ? viewMod.applyRiskTableView(viewRows, viewState).map((row) => row.id) : initialView?.order ?? null;
  }, [viewMod, viewRows, viewState, initialView]);
  const orderedRows = useMemo(() => {
    if (!viewOrder) return rows;
    const byId = new Map(rows.map((row) => [row.documentId, row]));
    return viewOrder.flatMap((id) => { const row = byId.get(id); return row ? [row] : []; });
  }, [rows, viewOrder]);

  const [changeSet, setChangeSet] = useState<ChangeSet>(() => emptyChangeSet(assessment.documentId));
  /* Rows a withdrawal is on its way for leave the grid at once (§13: optimistic), and come back if it is refused. */
  const [hiddenRows, setHiddenRows] = useState<ReadonlySet<string>>(() => new Set());
  const gridRows = useMemo<readonly RiskTableRow[]>(
    () => [...orderedRows.filter((row) => !hiddenRows.has(row.documentId)), ...changeSet.newRows.map(newRowOf)],
    [orderedRows, hiddenRows, changeSet.newRows],
  );

  const columnByKey = useMemo(() => new Map(columns.map((column) => [column.key, column])), [columns]);
  const rowById = useMemo(() => new Map(gridRows.map((row) => [row.documentId, row])), [gridRows]);
  const gridColumns = useMemo<DataGridColumn[]>(() => columns.map((column) => ({
    id: column.key,
    header: column.header,
    pinned: column.kind === 'identifier',
    readOnly: column.kind === 'computed',
    wrap: column.kind === 'longText',
  })), [columns]);
  const defaultVisibility = useMemo<ColumnVisibilityState>(
    () => Object.fromEntries(columns.map((column) => [column.key, DEFAULT_COLUMN_KEYS.includes(column.key)])),
    [columns],
  );

  const [cellSelection, setCellSelection] = useState<CellSelectionState>(() => firstCellSelection(rows, columns[0]?.key));
  const [undoStack, setUndoStack] = useState<UndoStack>(EMPTY_UNDO_STACK);
  const selectionTimer = useRef<number | null>(null);
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>(defaultVisibility);
  const viewColumns = viewState?.definition.columns ?? null;
  const viewKeys = useMemo(() => {
    if (!viewColumns) return null;
    const keys = viewColumns.map((column) => column.key).filter((key) => key !== 'status');
    // The Status column shows under Withdrawn only, after Risk number (§2.3).
    return showWithdrawn && offeredKeys.includes('status') ? [keys[0]!, 'status', ...keys.slice(1)] : keys;
  }, [viewColumns, showWithdrawn, offeredKeys]);
  const effectiveVisibility = useMemo<ColumnVisibilityState>(
    () => (viewKeys ? Object.fromEntries(columns.map((column) => [column.key, column.key === 'riskNumber' || viewKeys.includes(column.key)])) : columnVisibility),
    [viewKeys, columns, columnVisibility],
  );
  const columnOrder = useMemo(() => (viewKeys ? [...viewKeys, ...offeredKeys.filter((key) => !viewKeys.includes(key))] : undefined), [viewKeys, offeredKeys]);
  const columnSizing = useMemo(() => Object.fromEntries((viewColumns ?? []).flatMap((column) => (column.width === undefined ? [] : [[column.key, column.width]]))), [viewColumns]);
  const [editing, setEditing] = useState<EditingCell | null>(null);
  /*
   * The names of the people and records chosen in the editors, by id: a saved row shows its chosen person's name at once,
   * before the page serves its lookups again. Ids never show (18-UI-SPEC "Voice").
   */
  const [chosenNames, setChosenNames] = useState<Readonly<Record<string, string>>>({});
  /* The Risk Type picker searches the served Risk Types: a small closed list the route already reads. */
  const searchRiskTypes = useCallback(async ({ search }: { search: string }) => {
    const needle = search.trim().toLocaleLowerCase('en-AU');
    const data = (riskTypes ?? []).filter((type) => type.name.toLocaleLowerCase('en-AU').includes(needle)).slice(0, 25);
    return { ok: true as const, data };
  }, [riskTypes]);
  /*
   * 22-22 (X-77): the Risk Type a row's cell holds, for the picker's selected value: its served name from the active list,
   * the held retired types or a name chosen in this session, else 10-UI-SPEC's fallback.
   */
  const activeRiskTypeIds = useMemo(() => (riskTypes ?? []).map((type) => type.documentId), [riskTypes]);
  const heldRiskTypeOf = (row: RiskTableRow, column: RiskTableColumn): { documentId: string; name: string } | null => {
    const field = column.field ?? column.key;
    const id = pendingEditOf(changeSet, row.documentId, field)?.value ?? textValue(storedValueOf(changeSet, row as unknown as StoredRow, field));
    if (!id) return null;
    const known = [...(riskTypes ?? []), ...(heldRiskTypes ?? [])].find((type) => type.documentId === id);
    return known ?? { documentId: id, name: chosenNames[id] ?? 'Name not available' };
  };
  const recordSearchOf = (field: string): CellEditorProps['recordSearch'] => {
    if (field === 'riskType') return searchRiskTypes;
    if (field === 'informationSystemImpacted') return searchSystems;
    if (field === 'informationAssetImpacted') return searchAssets;
    if (field === 'mitigationControls') return searchControls;
    return undefined;
  };
  const bridge = useRef<ClipboardBridge>(null!);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [clipUi, setClipUi] = useState<ReactNode>(null);
  const prefetched = useRef(false);
  const [barWanted, setBarWanted] = useState(false);
  const prefetchEditors = () => {
    if (prefetched.current) return;
    prefetched.current = true;
    withClip(() => undefined);
    // The sheet's code comes with the editors', so the first Enter on a Risk number opens it at once (18-REVIEW WG-08).
    if (props.sheet) void loadSheet().catch(ignore);
    if (!mode.editable) return;
    setBarWanted(true);
    void loadBasicEditors();
    void loadPickerEditors();
  };
  /* The polite region's sentence and its count: each announcement is a new node, so a repeated sentence speaks again (WG-07). */
  const [live, setLive] = useState<[string, number]>(['', 0]);
  const setLiveText = (text: string) => setLive(([, count]) => [text, count + 1]);
  const [reasonShown, setReasonShown] = useState(false);
  /* The change set a save in flight carries: its cells show at the pending opacity until the save answers. */
  const [inFlight, setInFlight] = useState<ChangeSet | null>(null);
  const [, startSave] = useTransition();
  const [saveMod, setSaveMod] = useState<SaveModule | null>(saveModule);
  const [saveAlert, setSaveAlert] = useState<SaveAlert>(null);
  /* `Show conflicts` and `Show cells that need attention` filter the grid to those rows until pressed again. */
  const [rowFilter, setRowFilter] = useState<SaveAlert>(null);
  const [focusAlert, setFocusAlert] = useState(0);
  /*
   * A save that changed something withdrew the standing review (17.1 D-07), so its line goes at once, until the page serves
   * the review again; a save answered `changed: false` withdrew nothing and keeps it.
   */
  const [withdrawnReview, setWithdrawnReview] = useState<StandingReviewLine | null>(null);
  const reviewRef = useRef(review);
  reviewRef.current = review;
  const reviewLine = review && withdrawnReview !== review ? review : null;

  useEffect(() => {
    if (focusAlert > 0) alertTitleRef.current?.focus();
  }, [focusAlert]);

  const onCellSelectionChange = useCallback((updater: Updater<CellSelectionState>) => {
    setCellSelection((current) => functionalUpdate(updater, current));
    setReasonShown(false);
  }, []);

  const announce = (event: GridAnnouncement) => {
    // A later act's sentence outdates a range count still waiting on its debounce, which would otherwise land after it and
    // replace it ("Undid …" overwritten by "10 rows by 1 column selected.", 2026-12-04).
    if (event.kind !== 'range' && selectionTimer.current !== null) {
      window.clearTimeout(selectionTimer.current);
      selectionTimer.current = null;
    }
    setLiveText(announcement(event));
  };

  /* A cell to make active once the grid renders it: a new row's statement, or the row after the ones withdrawn. */
  const [focusTarget, setFocusTarget] = useState<ActiveCell | null>(null);
  useEffect(() => {
    const api = apiRef.current;
    if (!focusTarget || !api || !gridRows.some((row) => row.documentId === focusTarget.rowId)) return;
    setFocusTarget(null);
    api.setFocusedCell(focusTarget.rowId, focusTarget.columnId);
    api.focusActiveCell();
  }, [focusTarget, gridRows]);
  /* `cell`, `changes=1` and a card fragment with no `risk` (18-17; UI-D15, UI-D16; ruling 18): their code loads only then. */
  const [arrival, setArrival] = useState<ArrivalModule | null>(null);
  useEffect(() => {
    const keep = initialView?.keep ?? [];
    if (keep.some(([name]) => name !== 'risk') || location.hash.startsWith('#risk')) void import('./risk-table-arrival').then((module) => {
      setArrival(module);
      module.landOnCell(keep, rowsRef.current, apiRef, rootRef.current, openSheet);
    }, ignore);
    // Once, on arrival.
  }, []);

  /* The kept change set comes back once, unless something was typed meanwhile; dropped entries are announced once. */
  const restoreKept = useCallback((kept: RestoredChangeSet) => {
    setChangeSet((current) => (changedCellCount(current) === 0 ? kept.set : current));
    if (kept.message) setLiveText(kept.message);
  }, []);

  /* §1.1: leaving the record with unsaved changes asks first; its own routes keep the set (their links do not ask). */
  const unsavedCount = changedCellCount(changeSet);
  const leaveCopy = useMemo(() => riskTableLeaveCopy(unsavedCount), [unsavedCount]);
  useLeaveGuard(servedMode.editable && unsavedCount > 0, 'waiting', leaveCopy);

  useEffect(() => () => {
    if (selectionTimer.current !== null) window.clearTimeout(selectionTimer.current);
  }, []);

  /* Ctrl+C, Ctrl+X and Ctrl+V on a focused cell (§3.6), never inside an editor: the event goes where the DOM selection is. */
  useEffect(() => {
    const onClip = (event: ClipboardEvent) => {
      const cell = document.activeElement;
      if (!cell?.hasAttribute('data-grid-cell') || !rootRef.current?.contains(cell)) return;
      event.preventDefault();
      const data = event.clipboardData;
      const flavours = event.type === 'paste' ? { text: data?.getData('text/plain') ?? '', html: data?.getData('text/html') ?? '' } : null;
      const late = !clipModule;
      withClip((module) => module.onClipboardEvent(bridge, event.type, data, flavours, late));
    };
    const types = ['copy', 'cut', 'paste'] as const;
    for (const type of types) document.addEventListener(type, onClip);
    return () => {
      for (const type of types) document.removeEventListener(type, onClip);
    };
  }, []);

  /* A range's size, announced once the keys settle: `{r} rows by {c} columns selected.` */
  const announceSelection = () => {
    if (selectionTimer.current !== null) window.clearTimeout(selectionTimer.current);
    selectionTimer.current = window.setTimeout(() => {
      selectionTimer.current = null;
      const selected = apiRef.current?.selectedCells() ?? [];
      if (selected.length < 2) return;
      announce({
        kind: 'range',
        rows: new Set(selected.map((cell) => cell.rowId)).size,
        columns: new Set(selected.map((cell) => cell.columnId)).size,
      });
    }, SELECTION_ANNOUNCEMENT_DELAY_MS);
  };

  /** Records a change as one undo step, named for the announcements (§3.3). */
  const recordChange = (label: string, before: ChangeSet, after: ChangeSet) => {
    setChangeSet(after);
    if (before !== after) setUndoStack((stack) => pushUndo(stack, { label, before, after }));
  };

  /** The selected cells that name a writable field, with their stored values. */
  const changeCellsOf = (selected: readonly { rowId: string; columnId: string }[]): ChangeCell[] => selected.flatMap((cell) => {
    const row = rowById.get(cell.rowId);
    const column = columnByKey.get(cell.columnId);
    if (!row || !column) return [];
    const field = column.field ?? column.key;
    return [{ rowId: row.documentId, field, current: textValue(storedValueOf(changeSet, row as unknown as StoredRow, field)) }];
  });

  /* A cell the save in flight sends takes no edit until it answers, so a newer edit can't lose to it (18-REVIEW WG-03). */
  const sending = (rowId: string, field: string) => inFlight !== null && pendingEditOf(inFlight, rowId, field) !== null;
  const cellIsEditable = (cell: ChangeCell): boolean => {
    const row = rowById.get(cell.rowId);
    const column = columns.find((candidate) => (candidate.field ?? candidate.key) === cell.field);
    return Boolean(mode.editable && row && column && column.field !== undefined && column.editable(row) && !sending(cell.rowId, cell.field));
  };

  // The active cell is the anchor of the most recent range (TanStack's focused cell); the first cell before any.
  const lastRange = cellSelection[cellSelection.length - 1];
  const active: ActiveCell | null = lastRange
    ? { rowId: lastRange.anchorRowId, columnId: lastRange.anchorColumnId }
    : gridRows[0] && columns[0] ? { rowId: gridRows[0].documentId, columnId: columns[0].key } : null;

  /** The row as stored, with any value a conflict settled on (Take theirs) over the served one. */
  const storedRow = (row: RiskTableRow): RiskTableRow => {
    const rebased = changeSet.rebased?.[row.documentId];
    return rebased ? ({ ...row, ...rebased } as RiskTableRow) : row;
  };

  /*
   * A stage's values as the save will leave them (D-22): unsaved edits over the stored values, and, when an input is edited
   * and the rating is not, the rating the matrix derives with no reason, as Strapi re-derives it.
   */
  const stageValues = (row: RiskTableRow, stage: RatingStage) => {
    const fields = RATING_STAGE_FIELDS[stage];
    const valueOf = (name: string) => {
      const pending = pendingEditOf(changeSet, row.documentId, name);
      return pending ? pending.value : textValue(storedValueOf(changeSet, row as unknown as StoredRow, name));
    };
    const likelihood = valueOf(fields.likelihood);
    const consequence = valueOf(fields.consequence);
    const inputEdited = pendingEditOf(changeSet, row.documentId, fields.likelihood) !== null || pendingEditOf(changeSet, row.documentId, fields.consequence) !== null;
    const ratingEdited = pendingEditOf(changeSet, row.documentId, fields.rating) !== null;
    const derived = deriveFromServedScale(riskScale, likelihood, consequence)?.rating ?? null;
    const rating = ratingEdited || !inputEdited ? valueOf(fields.rating) : derived;
    const reason = pendingEditOf(changeSet, row.documentId, fields.overrideReason) !== null || !inputEdited ? valueOf(fields.overrideReason) : null;
    return { likelihood, consequence, rating, reason };
  };

  /** How a rating or a stage's level reads in its cell and the cell line (§4.3), from the served scale only. */
  const scaleReadingOf = (row: RiskTableRow, column: RiskTableColumn) => {
    const at = stageFieldOf(column.field ?? column.key);
    if (!riskScale || !at || at.kind === 'overrideReason') return null;
    const values = stageValues(row, at.stage);
    if (at.kind === 'rating') return ratingReading(riskScale, { ...values, released });
    const level = levelReading(riskScale, at.kind, at.kind === 'likelihood' ? values.likelihood : values.consequence);
    return level ? { kind: 'off-scale' as const, value: level.value, line: level.line, use: null } : null;
  };

  const displayOf = (row: RiskTableRow, column: RiskTableColumn): string | null => {
    const field = column.field ?? column.key;
    const reading = column.kind === 'rating' ? scaleReadingOf(row, column) : null;
    if (reading) return reading.value;
    if (column.kind === 'controls') return controlsLabel(controlsOf(row).length + pendingControlsOf(changeSet, row.documentId).length);
    const pending = pendingEditOf(changeSet, row.documentId, field);
    if (pending) return pending.label ?? pending.value;
    const stored = storedRow(row);
    const shown = column.display(stored);
    if (shown !== null || (column.kind !== 'person' && column.kind !== 'record')) return shown;
    const id = textValue((stored as unknown as StoredRow)[field]);
    return id ? chosenNames[id] ?? null : null;
  };

  /** The text an editor opens with: a date as `30/11/2026`, a pick list's value, or the cell's display value. */
  const editTextOf = (row: RiskTableRow, column: RiskTableColumn): string => {
    const field = column.field ?? column.key;
    const raw = pendingEditOf(changeSet, row.documentId, field)?.value ?? textValue(storedValueOf(changeSet, row as unknown as StoredRow, field));
    if (column.kind === 'date') return parseTypedDate(raw ?? '') ? typedDateText(parseTypedDate(raw ?? '')) : typedDateText(raw) || (raw ?? '');
    if (column.kind === 'pickList') return raw ?? '';
    return displayOf(row, column) ?? '';
  };

  const startEdit = (cell: ActiveCell, typed: string | null): boolean => {
    const row = rowById.get(cell.rowId);
    const column = columnByKey.get(cell.columnId);
    if (!row || !column || !column.editable(row) || !EDITORS[column.kind]) return false;
    if (sending(row.documentId, column.field ?? column.key)) {
      announce({ kind: 'saving', changes: changedCellCount(inFlight!) });
      return true;
    }
    // Enter and F2 on a stage's cell open its matrix picker (§4.1); a typed character converts on commit (§4.2).
    const matrix = typed === null && riskScale !== null && STAGE_KINDS.has(column.kind) ? { overrideRating: null } : undefined;
    setEditing({ rowId: cell.rowId, columnKey: cell.columnId, initial: typed ?? editTextOf(row, column), typed: typed !== null, ...(matrix ? { matrix } : {}) });
    return true;
  };

  const finishEdit = (move?: Exclude<CellEditorMove, 'fill'> | null) => {
    setEditing(null);
    // Ctrl+S in an editor: the save runs once the commit has rendered, as it reads the change set (18-REVIEW WG-04).
    if (move === 'save') askSave();
    const api = apiRef.current;
    if (!api) return;
    if (move && move !== 'save') api.move(move);
    api.focusActiveCell();
  };

  /*
   * What an editor's text means in its cell (§2.4; D-11): a date converts to `YYYY-MM-DD` and reads as an X-3 date, or
   * keeps the typed text and the cell's DATE_INVALID mark, as Strapi would refuse it; a person or record carries its name.
   */
  const converted = (column: RiskTableColumn, value: string, label: string | null | undefined): { value: CellValue; label: string | null; invalid: CellErrorReason | null } => {
    const text = value.trim() === '' ? null : value;
    if (text === null) return { value: null, label: null, invalid: null };
    if (column.kind === 'date') {
      const iso = parseTypedDate(text);
      return iso ? { value: iso, label: formatTableDate(iso), invalid: null } : { value: text, label: text, invalid: 'DATE_INVALID' };
    }
    if (riskScale && (column.kind === 'likelihood' || column.kind === 'consequence')) {
      const level = convertTypedLevel(riskScale, column.kind, text);
      return level.ok ? { value: level.value, label: level.value, invalid: null } : { value: text, label: text, invalid: level.reason };
    }
    if (riskScale && column.kind === 'rating') {
      const rating = convertTypedRating(riskScale, text);
      return rating ? { value: rating, label: rating, invalid: null } : { value: text, label: text, invalid: 'SCALE_VALUE_INVALID' };
    }
    return { value: text, label: label ?? text, invalid: null };
  };

  const commitEdit = (value: string, move: CellEditorMove, chosenLabel?: string | null) => {
    if (!editing) return;
    const row = rowById.get(editing.rowId);
    const column = columnByKey.get(editing.columnKey);
    if (!row || !column) return;
    const field = column.field ?? column.key;
    if (column.kind === 'controls') {
      // The control picker adds a planned mitigation control (D-11), one undo step; it never fills or removes.
      const set = addPlannedControl(changeSet, { rowId: row.documentId, controlId: value, label: chosenLabel ?? value });
      recordChange(undoLabels.edit(column.header, row.riskNumber), changeSet, set);
      announce({ kind: 'edit-committed', column: column.header, riskNumber: row.riskNumber, value: controlsLabel(controlsOf(row).length + pendingControlsOf(set, row.documentId).length) ?? 'Not set', unsaved: changedCellCount(set) });
      finishEdit(move === 'fill' ? null : move);
      return;
    }
    const { value: next, label, invalid } = converted(column, value, chosenLabel);
    // §4.2: a typed rating that departs from the derived one opens the picker with the override shown, never a silent write.
    const at = stageFieldOf(field);
    if (riskScale && at && at.kind === 'rating' && next !== null && invalid === null) {
      const values = stageValues(row, at.stage);
      const derived = deriveFromServedScale(riskScale, values.likelihood, values.consequence)?.rating ?? null;
      if (derived !== null && next !== derived) {
        setEditing({ ...editing, matrix: { overrideRating: next } });
        return;
      }
    }
    if (next !== null && label !== null && (column.kind === 'person' || column.kind === 'record')) {
      setChosenNames((names) => (names[next] === label ? names : { ...names, [next]: label }));
    }
    const withMarks = (set: ChangeSet, cells: readonly ChangeCellRef[]) => (invalid ? markCellErrors(set, cells, invalid) : set);
    if (move === 'fill') {
      // Ctrl+Enter: the value goes into every selected editable cell of this column (D-16), the edited cell included.
      const selected = apiRef.current?.selectedCells() ?? [];
      const inColumn = selected.filter((cell) => cell.columnId === column.key);
      const targets = changeCellsOf(inColumn.length > 0 ? inColumn : [{ rowId: row.documentId, columnId: column.key }]);
      const filledSet = fillSelection(changeSet, { field, value: next, label, cells: targets, isEditable: cellIsEditable });
      const set = withMarks(filledSet.set, targets.filter(cellIsEditable).map((cell) => ({ rowId: cell.rowId, field })));
      recordChange(undoLabels.fill(column.header), changeSet, set);
      announce({ kind: 'fill', column: column.header, cells: filledSet.filled });
      finishEdit(null);
      return;
    }
    const edited = applyCellEdits(changeSet, [{ rowId: row.documentId, field, value: next, current: textValue(storedValueOf(changeSet, row as unknown as StoredRow, field)), label }]);
    const set = withMarks(edited, [{ rowId: row.documentId, field }]);
    recordChange(undoLabels.edit(column.header, row.riskNumber), changeSet, set);
    announce({ kind: 'edit-committed', column: column.header, riskNumber: row.riskNumber, value: label ?? 'Not set', unsaved: changedCellCount(set) });
    finishEdit(move);
  };

  /* The matrix picker's Apply rating (§4.1): the stage's cells as one undo step, from the save's own rule (resolveRatingEdit). */
  const applyMatrix = (write: Readonly<Record<string, string | null>>, thenSave?: boolean) => {
    if (!editing) return;
    const row = rowById.get(editing.rowId);
    const column = columnByKey.get(editing.columnKey);
    if (!row || !column) return;
    const edits = Object.entries(write).map(([field, value]) => ({
      rowId: row.documentId,
      field,
      value,
      current: textValue(storedValueOf(changeSet, row as unknown as StoredRow, field)),
      label: value,
    }));
    const set = applyCellEdits(changeSet, edits);
    recordChange(undoLabels.edit(column.header, row.riskNumber), changeSet, set);
    const shown = write[column.field ?? column.key] ?? null;
    announce({ kind: 'edit-committed', column: column.header, riskNumber: row.riskNumber, value: shown ?? displayOf(row, column) ?? 'Not set', unsaved: changedCellCount(set) });
    finishEdit(thenSave ? 'save' : null);
  };

  /* `Use {rating}` (§4.3): an off-scale rating takes the rating the matrix derives, with no override, as one undo step. */
  const useDerived = (row: RiskTableRow, column: RiskTableColumn, rating: string) => {
    const at = stageFieldOf(column.field ?? column.key);
    if (!at) return;
    const fields = RATING_STAGE_FIELDS[at.stage];
    const edits = [fields.rating, fields.overrideReason].map((field) => ({
      rowId: row.documentId,
      field,
      value: field === fields.rating ? rating : null,
      current: textValue(storedValueOf(changeSet, row as unknown as StoredRow, field)),
      label: field === fields.rating ? rating : null,
    }));
    const set = applyCellEdits(changeSet, edits);
    recordChange(undoLabels.edit(column.header, row.riskNumber), changeSet, set);
    announce({ kind: 'edit-committed', column: column.header, riskNumber: row.riskNumber, value: rating, unsaved: changedCellCount(set) });
  };

  const undo = () => {
    const result = undoChange(undoStack);
    if (!result) return;
    setUndoStack(result.stack);
    setChangeSet(result.set);
    announce({ kind: 'undo', what: result.step.label });
  };

  const redo = () => {
    const result = redoChange(undoStack);
    if (!result) return;
    setUndoStack(result.stack);
    setChangeSet(result.set);
    announce({ kind: 'redo', what: result.step.label });
  };

  const clearSelection = (api: DataGridApi) => {
    const targets = changeCellsOf(api.selectedCells());
    const { set, cleared, skipped } = clearCells(changeSet, { cells: targets, isEditable: cellIsEditable });
    recordChange(undoLabels.clear(cleared), changeSet, set);
    announce({ kind: 'clear', cells: cleared, skipped });
  };

  /** The rows a save answered with replace the touched rows until the page serves them itself. */
  const showStored = (result: SaveOutcome) => {
    if (result.risks.length === 0) return;
    setSavedRows((current) => {
      const served = servedRef.current;
      const risks = new Map(current.served === served ? current.risks : []);
      for (const risk of result.risks) risks.set(risk.documentId, risk);
      return { served, risks };
    });
  };

  /** A conflict choice for one cell or for all, recorded as one undo step (§3.5). */
  const settle = (label: string, next: (set: ChangeSet) => ChangeSet) => {
    recordChange(label, changeSet, next(changeSet));
  };

  const columnOfField = (field: string): RiskTableColumn | undefined => columns.find((column) => (column.field ?? column.key) === field);

  /** `Go to first`: the first marked cell becomes the active cell, with focus on it. */
  const goToFirst = (cells: readonly ChangeCellRef[]) => {
    const api = apiRef.current;
    const first = cells.find((cell) => rowById.has(cell.rowId) && columnOfField(cell.field));
    if (!api || !first) return;
    setRowFilter(null);
    api.setFocusedCell(first.rowId, columnOfField(first.field)!.key);
    api.focusActiveCell();
  };

  /*
   * Save changes and Ctrl+S (§3.4; D-13): one request for every unsaved change. The cells keep their new values at the
   * pending opacity; on success the rows read as stored, the change set and the undo stack empty, and a save that wrote
   * something toasts with Undo. One the server answered `changed: false` wrote nothing and withdrew no review, so it only
   * clears the markers. A refusal keeps every change.
   */
  const save = () => {
    if (inFlight || changedCellCount(changeSet) === 0) return;
    const sent = changeSet;
    const before = asStored(rowsRef.current);
    const body = changeSetToRequest(sent, before);
    setInFlight(sent);
    setSaveAlert(null);
    setRowFilter(null);
    announce({ kind: 'saving', changes: changedCellCount(sent) });
    const context = {
      assessment, rowById, columnOfField, startSave, setChangeSet, setInFlight, setUndoStack, setSaveAlert, showStored, announce,
      focusAlert: () => setFocusAlert((count) => count + 1),
      withdrawReview: () => setWithdrawnReview(reviewRef.current),
      refresh: () => router.refresh(),
      retry: askSave,
    };
    startSave(async () => {
      let module = saveModule;
      try {
        module ??= await loadSaveModule();
      } catch {
        // 18-REVIEW WG-08: the save's code didn't load, so nothing was sent: X1's retryable line, and the save can run again.
        setInFlight(null);
        toast.error('We couldn’t save your changes. They’re kept. Try again.', { duration: Infinity, action: toastAction('Try again', askSave) });
        return;
      }
      setSaveMod(module);
      await module.runSave(context, { sent, body, before });
    });
  };

  const [saveAsked, setSaveAsked] = useState(0);
  /* `Try again` saves the change set as it is when pressed, through the render's own save, never an earlier one's. */
  const askSave = () => setSaveAsked((count) => count + 1);
  useEffect(() => {
    if (saveAsked) save();
  }, [saveAsked]);

  /* Discard changes (§3.2; orchestrator amendment 3): no question asked; the toast's Undo restores the change set. */
  const discard = () => {
    const discarded = changeSet;
    const count = changedCellCount(discarded);
    if (count === 0) return;
    const empty = emptyChangeSet(assessment.documentId);
    setChangeSet(empty);
    setUndoStack(EMPTY_UNDO_STACK);
    // The alert and its filter were about the discarded changes (18-REVIEW WG-01).
    setSaveAlert(null);
    setRowFilter(null);
    successToast(discardToastText(count), {
      action: toastAction('Undo', () => setChangeSet((current) => (changedCellCount(current) === 0 ? discarded : current))),
    });
  };

  const onGridKeyDown = (event: KeyboardEvent<HTMLElement>, api: DataGridApi) => {
    // §2.5: `?` on a cell opens the keymap rather than editing the cell with it.
    if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      openShortcuts(event.target as HTMLElement);
      return;
    }
    if (event.altKey && event.key === 'ArrowDown' && viewState) {
      const cell = api.focusedCell();
      event.preventDefault();
      if (cell) openFloating('menu', cell.columnId, null);
      return;
    }
    const action = gridKeyAction(event, { editing: false, editable: mode.editable });
    const focused = api.focusedCell();
    if (!focused) return;
    const rowIds = api.rowIds();
    const columnIds = api.columnIds();
    const rowAt = rowIds.indexOf(focused.rowId);
    const go = (rowId: string | undefined, columnId: string | undefined) => {
      event.preventDefault();
      if (rowId !== undefined && columnId !== undefined) api.setFocusedCell(rowId, columnId);
    };

    switch (action) {
      case 'extend-up': event.preventDefault(); api.extend('up'); announceSelection(); return;
      case 'extend-down': event.preventDefault(); api.extend('down'); announceSelection(); return;
      case 'extend-left': event.preventDefault(); api.extend('left'); announceSelection(); return;
      case 'extend-right': event.preventDefault(); api.extend('right'); announceSelection(); return;
      case 'select-row':
      case 'select-column': {
        // Two ranges anchored on the active cell, out to each end, so the active cell (the last anchor) keeps focus (WG-14).
        event.preventDefault();
        const row = action === 'select-row';
        const ends = row ? [columnIds[0]!, columnIds[columnIds.length - 1]!] : [rowIds[0]!, rowIds[rowIds.length - 1]!];
        setCellSelection(ends.map((end) => ({ anchorRowId: focused.rowId, anchorColumnId: focused.columnId, focusRowId: row ? focused.rowId : end, focusColumnId: row ? end : focused.columnId })));
        announceSelection();
        return;
      }
      case 'select-all': event.preventDefault(); api.selectAll(); announceSelection(); return;
      case 'clear': event.preventDefault(); clearSelection(api); return;
      case 'undo': event.preventDefault(); undo(); return;
      case 'redo': event.preventDefault(); redo(); return;
      case 'save': event.preventDefault(); save(); return;
      case 'move-up': event.preventDefault(); api.move('up'); return;
      case 'move-down': event.preventDefault(); api.move('down'); return;
      case 'move-left': event.preventDefault(); api.move('left'); return;
      case 'move-right': event.preventDefault(); api.move('right'); return;
      case 'row-start': go(focused.rowId, columnIds[0]); return;
      case 'row-end': go(focused.rowId, columnIds[columnIds.length - 1]); return;
      case 'grid-start': go(rowIds[0], columnIds[0]); return;
      case 'grid-end': go(rowIds[rowIds.length - 1], columnIds[columnIds.length - 1]); return;
      case 'page-up': go(rowIds[Math.max(0, rowAt - api.visibleRowCount())], focused.columnId); return;
      case 'page-down': go(rowIds[Math.min(rowIds.length - 1, rowAt + api.visibleRowCount())], focused.columnId); return;
      case 'edit':
        // §6: Enter on a Risk number opens its detail sheet.
        if (focused.columnId === 'riskNumber' && openSheet(focused.rowId)) event.preventDefault();
        else if (startEdit(focused, null)) event.preventDefault();
        else if (mode.editable) {
          // A cell no editor writes (the risk number, a computed column) shows its reason in the cell line and says it
          // (§2.4; pilot amendment 20; 18-REVIEW WG-16). §2.5's sentence stays for a grid read-only as a whole.
          event.preventDefault();
          setLiveText(cannotEdit(columnByKey.get(focused.columnId)!.header));
          setReasonShown(true);
        }
        return;
      case 'edit-replace':
        if (startEdit(focused, event.key)) event.preventDefault();
        return;
      case 'read-only':
        event.preventDefault();
        announce({ kind: 'read-only' });
        setReasonShown(true);
        return;
      case 'cancel':
        event.preventDefault();
        api.setFocusedCell(focused.rowId, focused.columnId);
        return;
      case 'cell-menu': {
        event.preventDefault();
        const at = (event.target as HTMLElement).getBoundingClientRect();
        withClip((module) => module.openCellMenu(bridge, focused, { x: at.left, y: at.bottom }));
        return;
      }
      // Copy, cut and paste keep the browser's default, so their clipboard events fire (§3.6); the column menu and the
      // shortcuts dialog are wired by 18-14.
      default:
        return;
    }
  };

  const renderCell = (row: RiskTableRow, columnId: string, state: DataGridCellState) => {
    const column = columnByKey.get(columnId);
    if (!column) return null;
    if (props.participant && column.kind === 'identifier') return props.participant.numberCell(row);
    if (editing && editing.rowId === row.documentId && editing.columnKey === columnId && editing.matrix && riskScale) {
      const at = stageFieldOf(column.field ?? column.key);
      if (at && at.kind !== 'overrideReason') {
        return (
          <MatrixPicker
            current={stageValues(row, at.stage)}
            onApply={applyMatrix}
            onCancel={() => finishEdit(null)}
            overrideRating={editing.matrix.overrideRating}
            riskNumber={row.riskNumber}
            scale={riskScale}
            stage={at.stage}
          />
        );
      }
    }
    if (editing && editing.rowId === row.documentId && editing.columnKey === columnId) {
      const Editor = EDITORS[column.kind];
      if (Editor) {
        return (
          <Editor
            initialValue={editing.initial}
            label={`${row.riskNumber} · ${column.header}`}
            labelledBy={referenceId}
            onCancel={finishEdit}
            onCommit={commitEdit}
            typed={editing.typed}
            {...(column.options ? { options: column.options } : {})}
            {...(searchPeople ? { searchPeople } : {})}
            {...(recordSearchOf(column.field ?? column.key) ? { field: column.field ?? column.key, recordSearch: recordSearchOf(column.field ?? column.key) } : {})}
            {...((column.field ?? column.key) === 'riskType' ? { selectedRecord: heldRiskTypeOf(row, column), activeRecordIds: activeRiskTypeIds } : {})}
          />
        );
      }
    }
    const field = column.field ?? column.key;
    const identifier = column.kind === 'identifier';
    const rowChanges = identifier ? Object.keys(changeSet.edits[row.documentId] ?? {}).length : 0;
    const rowConflicts = identifier ? Object.keys(changeSet.conflicts?.[row.documentId] ?? {}).length : 0;
    const rowErrors = identifier ? Object.keys(changeSet.errors?.[row.documentId] ?? {}).length : 0;
    const reading = STAGE_KINDS.has(column.kind) ? scaleReadingOf(row, column) : null;
    return (
      <RiskGridCell
        emptyText={reading?.kind === 'missing-input' ? 'Set likelihood and consequence' : column.needed ? 'Needed to submit' : undefined}
        note={reading?.kind === 'overridden' ? 'overridden' : reading?.kind === 'off-scale' ? 'off-scale' : undefined}
        changed={pendingEditOf(changeSet, row.documentId, field) !== null || (column.kind === 'controls' && pendingControlsOf(changeSet, row.documentId).length > 0)}
        conflict={!identifier && changeSet.conflicts?.[row.documentId]?.[field] !== undefined}
        invalid={!identifier && changeSet.errors?.[row.documentId]?.[field] !== undefined}
        rowConflicts={rowConflicts}
        rowErrors={rowErrors}
        pending={sending(row.documentId, field)}
        columnKey={columnId}
        rowChanges={rowChanges}
        rowHeader={column.kind === 'identifier'}
        rowId={row.documentId}
        value={displayOf(row, column)}
        wrap={column.kind === 'longText' && !state.active}
      />
    );
  };

  const activeRow = active ? rowById.get(active.rowId) : undefined;
  const activeColumn = active ? columnByKey.get(active.columnId) : undefined;
  const activePending = activeRow && activeColumn ? pendingEditOf(changeSet, activeRow.documentId, activeColumn.field ?? activeColumn.key) : null;
  /* The rows a filter shows: those holding a conflict or an invalid cell, until the filter is pressed again. */
  const filterMarks = rowFilter === 'conflicts' ? changeSet.conflicts : rowFilter === 'invalid' ? changeSet.errors : undefined;
  // `changes=1` shows the changed rows while the view is the one the page opened (18-17).
  const filteredRowIds = filterMarks ? new Set(Object.keys(filterMarks)) : arrival && initialView && viewState === initialView.state ? arrival.changedRowIds(initialView.keep, changeSet) : null;
  const shownRows = filteredRowIds ? gridRows.filter((row) => filteredRowIds.has(row.documentId)) : gridRows;
  const toggleFilter = (kind: Exclude<SaveAlert, null>) => setRowFilter((current) => (current === kind ? null : kind));
  const unsaved = unsavedCount;
  // `{k} selected` counts the risks a range covers, once it is more than the active cell.
  const single = cellSelection.length === 1 && cellSelection[0]!.anchorRowId === cellSelection[0]!.focusRowId
    && cellSelection[0]!.anchorColumnId === cellSelection[0]!.focusColumnId;
  const visibleColumnIds = (columnOrder ?? offeredKeys).filter((key) => effectiveVisibility[key] !== false);
  const selected = cellSelection.length === 0 || single ? [] : selectionCells(cellSelection, shownRows.map((row) => row.documentId), visibleColumnIds);
  const selectedIds = selectedRowIds(selected);
  const selectedRows = selectedIds.length;

  /*
   * The selection group (§3.2): the saved rows selected, active ones to withdraw and withdrawn ones to reinstate, never
   * while a selected active row holds unsaved changes; the AI-proposed cells the analyst may confirm (G-1); one row to
   * duplicate. Strapi decides every act.
   */
  const selectedSaved = selectedIds.flatMap((rowId) => {
    const row = rowById.get(rowId);
    return row && !isNewRow(changeSet, rowId) ? [row] : [];
  });
  const selectedActive = selectedSaved.filter((row) => row.withdrawal === null);
  const selectedWithdrawn = selectedSaved.filter((row) => row.withdrawal !== null);
  const heldBack = rowsWithUnsavedChanges(changeSet, selectedActive.map((row) => row.documentId));
  const aiCells = mode.editable && aiReview?.mayConfirm
    ? aiProposedCells(selectedActive, selected.map((cell) => ({ rowId: cell.rowId, field: columnByKey.get(cell.columnId)?.field ?? cell.columnId })), changeSet)
    : [];
  /* §7.1: in a read-only mode the bar has no changes group, and its selection group keeps only `Clear selection`. */
  const barSelection = selectedRows > 0 ? {
    count: selectedRows,
    withdraw: servedMode.editable && heldBack.length === 0 && selectedActive.length > 0 ? selectedActive.length : null,
    reinstate: servedMode.editable && selectedWithdrawn.length > 0 ? selectedWithdrawn.length : null,
    unsavedLine: heldBack.length > 0 ? unsavedSelectionLine(heldBack.map((rowId) => rowById.get(rowId)?.riskNumber ?? rowId)) : null,
    confirmAi: aiCells.reduce((sum, cell) => sum + cell.fields.length, 0),
    duplicate: mode.editable && selectedRows === 1,
  } : null;

  const barRef = useRef<HTMLDivElement | null>(null);
  const [curation, setCuration] = useState<CurationOpen | null>(null);
  const bulkRisks = (list: readonly RiskTableRow[]): BulkRisk[] => list.map((row) => ({ documentId: row.documentId, riskNumber: row.riskNumber }));
  const openCuration = (act: CurationAct, list: readonly RiskTableRow[], opener: HTMLElement) => {
    void loadBulk();
    setCuration({ act, risks: bulkRisks(list), opener });
  };
  const openChangesOf = (risks: readonly BulkRisk[]): number | null => {
    const counts = aiReview?.openChanges;
    return counts ? risks.reduce((sum, risk) => sum + (counts[risk.documentId] ?? 0), 0) : null;
  };
  const unhide = (riskIds: readonly string[]) => setHiddenRows((current) => {
    const next = new Set(current);
    for (const riskId of riskIds) next.delete(riskId);
    return next;
  });

  /* Withdraw or reinstate with the typed reason (§3.7): applied at once, with Undo and no confirmation (16 §6.1, §6.2). */
  const submitCuration = (reason: string) => {
    const open = curation;
    if (!open) return;
    setCuration(null);
    const riskIds = open.risks.map((risk) => risk.documentId);
    if (open.act === 'withdraw') {
      // The rows leave at once; the active cell moves to the row that takes the first one's place.
      const remaining = shownRows.filter((row) => !riskIds.includes(row.documentId));
      const at = Math.min(shownRows.findIndex((row) => row.documentId === riskIds[0]), remaining.length - 1);
      const next = remaining[Math.max(0, at)];
      setHiddenRows((current) => new Set([...current, ...riskIds]));
      if (next && columns[0]) {
        setCellSelection(firstCellSelection([next], columns[0].key));
        setFocusTarget({ rowId: next.documentId, columnId: columns[0].key });
      }
    }
    void loadBulk().then((bulk) => bulk.runCuration({
      act: open.act,
      assessmentId: assessment.documentId,
      risks: open.risks,
      reason,
      draftOwnerKey,
      draftId: assessment.documentId,
      onRefused: (message, moved) => {
        unhide(riskIds);
        if (moved) {
          toast.error(message, { duration: Infinity });
          router.refresh();
          return;
        }
        setCuration({ ...open, reason, error: message });
      },
      onChanged: () => router.refresh(),
      onUndone: (undone) => {
        unhide(undone);
        router.refresh();
      },
    }), () => unhide(riskIds));
  };

  const confirmAi = () => {
    const cells = aiCells;
    void loadBulk().then((bulk) => bulk.confirmAiValues({
      assessmentId: assessment.documentId,
      cells,
      riskNumberOf: (riskId) => rowById.get(riskId)?.riskNumber ?? null,
      onChanged: () => router.refresh(),
    }), ignore);
  };

  /* `Add row` (§3.7): an empty row at the end, active on its statement; it saves with the batch. */
  const addRow = () => {
    const { set, key } = addNewRow(changeSet);
    recordChange(undoLabels.addRow(), changeSet, set);
    setFocusTarget({ rowId: key, columnId: 'riskStatement' });
  };

  /* `Duplicate` (§3.7): one row's fields into a new row, never its number, controls or AI provenance. */
  const duplicateSelected = () => {
    const row = selectedIds.length === 1 ? rowById.get(selectedIds[0]!) : undefined;
    if (!row) return;
    const fields = [...columns.flatMap((column) => (column.field && column.kind !== 'controls' ? [column.field] : [])), ...DUPLICATED_REASONS];
    const { set, key } = duplicateRow(changeSet, storedRow(row) as unknown as StoredRow, fields);
    recordChange(undoLabels.duplicate(row.riskNumber), changeSet, set);
    setFocusTarget({ rowId: key, columnId: 'riskStatement' });
  };

  /* `Remove new row`: an unsaved new row goes; the active cell moves to the row before it. */
  const removeRow = (key: string) => {
    const at = gridRows.findIndex((row) => row.documentId === key);
    const previous = gridRows[at - 1] ?? gridRows[at + 1];
    recordChange(undoLabels.removeRow(), changeSet, removeNewRow(changeSet, key));
    if (previous && active) setFocusTarget({ rowId: previous.documentId, columnId: active.columnId });
  };

  const clearRangeSelection = () => {
    if (!active) return;
    setCellSelection([{ anchorRowId: active.rowId, anchorColumnId: active.columnId, focusRowId: active.rowId, focusColumnId: active.columnId }]);
    apiRef.current?.focusActiveCell();
  };

  const activeField = activeColumn ? activeColumn.field ?? activeColumn.key : null;
  const activeConflict = activeRow && activeField ? changeSet.conflicts?.[activeRow.documentId]?.[activeField] ?? null : null;
  const activeError = activeRow && activeField ? changeSet.errors?.[activeRow.documentId]?.[activeField] ?? null : null;

  /* §3.5: `Yours: {your value} · Theirs: {current value}, saved by {name} {instant}`, in display values (X-3 instant). */
  const conflictLine = (row: RiskTableRow, column: RiskTableColumn, conflict: NonNullable<typeof activeConflict>): string => {
    const field = column.field ?? column.key;
    const theirs = column.display({ ...row, [field]: conflict.current } as RiskTableRow) ?? 'Not set';
    return saveMod ? saveMod.conflictCellLine({
      yours: displayOf(row, column) ?? 'Not set',
      theirs,
      changedBy: conflict.changedBy,
      at: formatInstant(conflict.changedAt, { zone: browserZone(), style: 'date-time' }),
    }) : '';
  };

  /* §2.4's error state: the cell's family X reason, with the stage's derived rating where the reason names it. */
  const errorLine = (row: RiskTableRow, column: RiskTableColumn, reason: NonNullable<typeof activeError>): string => {
    const field = column.field ?? column.key;
    const stage = STAGE_OF[field];
    const inputs = stage ? STAGE_INPUTS[stage.rating] : undefined;
    const valueOf = (name: string) => pendingEditOf(changeSet, row.documentId, name)?.value ?? storedValueOf(changeSet, row as unknown as StoredRow, name);
    const derived = inputs ? deriveStageRating(riskScale, valueOf(inputs[0]), valueOf(inputs[1])) : null;
    return saveMod?.riskCellReasonCopy(reason, { field, label: column.header, personName: displayOf(row, column), derived, riskNumber: row.riskNumber }).body ?? '';
  };

  /* §3.5: a rating whose stage has an edited input clears its stored override when saved (D-22), never silently. */
  const overrideLine = (row: RiskTableRow, field: string): string | null => {
    const stage = STAGE_OF[field];
    const inputs = stage ? STAGE_INPUTS[stage.rating] : undefined;
    if (!stage || !inputs || !inputs.some((input) => pendingEditOf(changeSet, row.documentId, input) !== null)) return null;
    const reason = textValue(storedValueOf(changeSet, row as unknown as StoredRow, stage.reason));
    return reason && reason.trim() !== '' ? saveMod?.overrideClearedLine(reason.trim()) ?? null : null;
  };

  /* §2.3: the cell line lists each mitigation control as `{control number} · {title} · {status}`, an added one as planned. */
  const activeControlLines = (row: RiskTableRow): string => [
    ...controlsOf(row).map(controlLine),
    ...pendingControlsOf(changeSet, row.documentId).map((control) => `${control.label} · Planned`),
  ].join('; ');

  const activeCell: ChangeCellRef | null = activeRow && activeField ? { rowId: activeRow.documentId, field: activeField } : null;
  const activeOverride = activeRow && activeField ? overrideLine(activeRow, activeField) : null;
  const activeReading = activeRow && activeColumn && STAGE_KINDS.has(activeColumn.kind) && !activeError ? scaleReadingOf(activeRow, activeColumn) : null;

  const cellLine = (
    <output
      id={lineId}
      aria-live="off"
      data-slot="risk-table-cell-line"
      className="block min-h-6 text-sm text-foreground"
    >
      {activeRow && activeColumn ? (
        <>
          <span className="line-clamp-3">
            <span id={referenceId} className="font-medium tabular-nums">{activeRow.riskNumber} · {activeColumn.header}</span>{' '}
            <span>{displayOf(activeRow, activeColumn) ?? (activeColumn.needed ? 'Needed to submit' : 'Not set')}</span>
            {activeColumn.kind === 'controls' ? <span> {activeControlLines(activeRow)}</span> : null}
            {activePending ? <span> Unsaved change. Was: {activeColumn.display(storedRow(activeRow)) ?? 'Not set'}.</span> : null}
            {activeError ? <span className="text-destructive"> {errorLine(activeRow, activeColumn, activeError)}</span> : null}
            {activeConflict ? <span> {conflictLine(activeRow, activeColumn, activeConflict)}</span> : null}
            {activeReading ? <span> {activeReading.line}</span> : null}
            {activeOverride ? <span> {activeOverride}</span> : null}
            {reasonShown ? <span> {mode.editable ? cannotEdit(activeColumn.header) : mode.reason}</span> : null}
          </span>
          {activeReading?.use && activeRow && activeColumn && mode.editable && activeColumn.editable(activeRow) ? (
            <span className="mt-1 flex flex-wrap gap-2">
              <Button
                className="rounded-full"
                onClick={() => useDerived(activeRow, activeColumn, activeReading.use!)}
                size="sm"
                type="button"
                variant="outline"
              >
                Use {activeReading.use}
              </Button>
            </span>
          ) : null}
          {activeConflict && activeCell ? (
            <span className="mt-1 flex flex-wrap gap-2">
              <Button
                className="rounded-full"
                onClick={() => settle(conflictUndoLabels.keep(activeColumn.header, activeRow.riskNumber), (set) => keepMine(set, activeCell))}
                size="sm"
                type="button"
                variant="outline"
              >
                Keep mine
              </Button>
              <Button
                className="rounded-full"
                onClick={() => settle(conflictUndoLabels.take(activeColumn.header, activeRow.riskNumber), (set) => takeTheirs(set, activeCell))}
                size="sm"
                type="button"
                variant="outline"
              >
                Take theirs
              </Button>
            </span>
          ) : null}
        </>
      ) : null}
    </output>
  );

  const conflictsLeft = conflictCount(changeSet);
  const errorsLeft = errorCount(changeSet);
  const alert = saveMod && saveAlert ? (
    <saveMod.SaveAlert
      conflicts={conflictsLeft}
      errors={errorsLeft}
      kind={saveAlert}
      onGoToFirst={() => goToFirst(markedCells(changeSet.errors))}
      onKeepAll={() => settle(conflictUndoLabels.keepAll(), keepAllMine)}
      onTakeAll={() => settle(conflictUndoLabels.takeAll(), takeAllTheirs)}
      onToggle={toggleFilter}
      rowFilter={rowFilter}
      titleRef={alertTitleRef}
    />
  ) : null;
  /* A change, a marked cell or an alert loads the save path, so its lines and Save are in before they are needed. */
  useEffect(() => {
    if (!saveMod && (unsaved > 0 || conflictsLeft > 0 || errorsLeft > 0)) void (saveModule ? Promise.resolve(saveModule) : loadSaveModule()).then(setSaveMod, ignore);
  }, [saveMod, unsaved, conflictsLeft, errorsLeft]);

  /* The cell menu on a right-click (§2.5): on the cell clicked, which becomes active unless it is in the range. */
  const onContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-grid-cell]');
    const { rowId, columnId } = cell?.dataset ?? {};
    if (!cell || !rowId || !columnId) return;
    event.preventDefault();
    if (cell.getAttribute('aria-selected') !== 'true') apiRef.current?.setFocusedCell(rowId, columnId);
    withClip((module) => module.openCellMenu(bridge, { rowId, columnId }, { x: event.clientX, y: event.clientY }));
  };
  /* The column menu and the filter open under their header, from its button or Alt+ArrowDown on a cell. */
  const [floating, setFloating] = useState<Floating | null>(null);
  /* The surface open now, or the one just asked for: a menu closing after `Filter` replaced it leaves the filter open. */
  const floatingNow = useRef(floating);
  floatingNow.current = floating;
  const [pop, setPop] = useState<PopModule | null>(popModule);
  const headerOf = (key: string) => rootRef.current?.querySelector<HTMLElement>(`th[data-header-id="${CSS.escape(key)}"]`) ?? null;
  function openFloating(kind: Floating['kind'], key: string, opener: HTMLElement | null) {
    // The surface opens under its header, anchored inside it, so it follows the grid as it scrolls.
    const host = headerOf(key);
    if (!host) return;
    host.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const next: Floating = { kind, key, opener, host };
    withView(() => (popModule ? (setPop(popModule), setFloating(next)) : void loadPopModule().then((module) => { setPop(module); setFloating(next); }, ignore)));
  }
  const closeFloating = (restore: boolean, opener: HTMLElement | null) => {
    setFloating((floatingNow.current = null));
    if (!restore) return;
    if (opener) opener.focus();
    else apiRef.current?.focusActiveCell();
  };
  const floatingColumn = floating ? columnByKey.get(floating.key) : undefined;
  let floatingUi: ReactNode = null;
  if (floating && floatingColumn && pop && viewMod && viewState) {
    const { key, opener } = floating;
    floatingUi = floating.kind === 'menu' ? (
      <pop.ColumnHeaderMenu
        at={null}
        canHide={key !== 'riskNumber'}
        header={floatingColumn.header}
        key={`menu-${key}`}
        onClose={(restore) => floatingNow.current?.kind === 'menu' && closeFloating(restore, opener)}
        onFilter={() => setFloating((floatingNow.current = { ...floating, kind: 'filter' }))}
        onHide={() => changeDefinition((definition, module) => module.hideColumn(definition, key))}
        onResize={() => { setFloating(null); window.setTimeout(() => headerOf(key)?.querySelector<HTMLElement>('[role="separator"]')?.focus(), 0); }}
        onSort={(direction, add) => changeDefinition((definition, module) => module.sortBy(definition, key, direction, add))}
      />
    ) : (
      <pop.ColumnFilterPopover
        at={null}
        columnKey={key}
        filter={viewState.definition.filters.find((filter) => filter.key === key) ?? null}
        header={floatingColumn.header}
        key={`filter-${key}`}
        kind={viewMod.filterKindOf(floatingColumn.kind)}
        onChange={(filter) => changeDefinition((definition, module) => module.withFilter(definition, key, filter))}
        onClose={() => closeFloating(true, opener)}
        options={viewMod.checklistOptions(viewRows ?? [], key, floatingColumn.options)}
      />
    );
  }

  /* The address follows every change (X-10), replacing the entry through the router; the last view used is remembered. */
  useEffect(() => {
    if (!viewTouched.current || !viewMod || !viewState || !viewBase) return;
    if (props.participant) return props.participant.keep(viewState.definition);
    // The sheet's `risk` is the one open now; an arrival's `cell` and `changes` end with the view it opened (18-17).
    const at = address.current();
    const risk = at.searchParams.get('risk');
    const query = viewMod.searchParamsFromView(viewState, viewBase.definition, risk ? [['risk', risk] as const] : []);
    address.replace(`${at.pathname}${query ? `?${query}` : ''}`);
    try {
      if (viewMemoryKey) window.localStorage.setItem(viewMemoryKey, viewState.view);
    } catch {
      // Storage refused: the view is still in the address.
    }
  }, [address, viewMod, viewState, viewBase, viewMemoryKey]);
  useEffect(() => {
    if (initialView?.missing) void loadSaveModule().then((module) => toast.error(module.savedViewRefusal({ case: 'not-found' }).body), ignore);
    if (!initialView || initialView.addressed || !viewMemoryKey) return;
    let kept: string | null = null;
    try {
      kept = window.localStorage.getItem(viewMemoryKey);
    } catch {
      kept = null;
    }
    if (!kept || kept === initialView.state.view) return;
    const id = kept;
    withView((module) => {
      const view = module.resolveView(id, props.views ?? [], offeredKeys);
      if (view) selectView(view);
    });
    // Once, on arrival: a remembered view never replaces an address.
  }, []);
  const searchTimer = useRef<number | null>(null);
  const onSearch = (text: string) => {
    setSearchText(text);
    if (searchTimer.current !== null) window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => changeView((state) => ({ ...state, search: text })), SEARCH_DELAY_MS);
  };
  const [menuUi, setMenuUi] = useState<{ module: MenuModule; open: boolean } | null>(null);
  const [chooserUi, setChooserUi] = useState<{ module: ChooserModule; open: boolean } | null>(null);
  /* A hover or focus only fetches the surface's code; a press mounts it open in place of the pill, once its code is in. */
  const openViewsMenu = (open: boolean) => withView(() => void loadViewsMenu().then((module) => (open ? setMenuUi((ui) => ui ?? { module, open }) : undefined), ignore));
  const openChooser = (open: boolean) => withView(() => void import('@/components/csrm/column-chooser').then((module) => (open ? setChooserUi((ui) => ui ?? { module, open }) : undefined), ignore));
  const viewModified = viewState && viewBase ? (viewMod ? viewMod.viewModified(viewState.definition, viewBase.definition) : initialView?.modified ?? false) : false;
  const chips = viewState ? (viewMod ? viewMod.filterChips(viewState.definition, columns) : initialView?.chips ?? []) : [];
  /*
   * 18-19 (§2.2, §9.2; §11): the record header's `Import` (editable mode) and `Export`, from 768px; on phones they are in
   * the toolbar's row and its `More`. Export sends the saved risks the view shows, never a new row (D-24).
   */
  // The button the press came from (the header's from 768px, the phone row's below) is the one that opens the dialog.
  type ExportPlace = 'header' | 'phone';
  const [exportUi, setExportUi] = useState<{ module: ExportModule; place: ExportPlace } | null>(null);
  const openExport = (place: ExportPlace) => (open: boolean) => void loadExportModule().then((module) => {
    if (open) setExportUi((ui) => (ui?.place === place ? ui : { module, place }));
  }, () => {
    if (open) toast.error('We couldn’t create the file.', { duration: Infinity, action: toastAction('Try again', () => openExport(place)(true)) });
  });
  const exportHeading = `${assessment.assessmentNumber} risks`;
  const importHref = servedMode.editable && props.headerActions ? `/app/review/assessments/${encodeURIComponent(assessment.documentId)}/risks/import` : null;
  const exportControl = (place: ExportPlace) => exportUi?.place === place && viewState && viewBase ? (
    <exportUi.module.RiskTableExportButton
      assessment={assessment}
      chips={chips.map((chip) => {
        const header = columnByKey.get(chip.key)?.header ?? chip.key;
        return chip.label.startsWith(`${header}: `) ? { label: header, value: chip.label.slice(header.length + 2) } : { label: chip.label, value: '' };
      })}
      columns={(columnOrder ?? offeredKeys).flatMap((key) => { const column = columnByKey.get(key); return column ? [{ key, label: column.header }] : []; })}
      modified={viewModified}
      openOnMount
      state={viewState}
      total={shownRows.filter((row) => !isNewRow(changeSet, row.documentId)).length}
      unsaved={unsavedCount}
      viewName={viewBase.name}
      visibleColumns={visibleColumnIds}
    />
  ) : exportPill(exportHeading, viewState ? openExport(place) : undefined);
  const importLink = importHref ? (
    <Button asChild variant="outline">
      <Link href={importHref}><Upload aria-hidden="true" className="size-4" />Import</Link>
    </Button>
  ) : null;
  const headerActions = props.headerActions ? (
    <RegisterRecordHeaderActions>
      <span className="flex flex-wrap items-center gap-2">
        {props.headerActions.history}
        <span className="contents max-md:hidden">{importLink}{exportControl('header')}</span>
      </span>
    </RegisterRecordHeaderActions>
  ) : null;
  const sortOf = (key: string) => {
    const sort = viewState?.definition.sort ?? [];
    const at = sort.findIndex((entry) => entry.key === key);
    return at < 0 ? null : { index: at + 1, direction: sort[at]!.direction, of: sort.length };
  };
  const viewsPill = viewBase && !props.participant ? (
    <span className="inline-flex items-center gap-2 max-md:hidden">
      <Button className="rounded-full" onClick={() => openViewsMenu(true)} onFocus={() => openViewsMenu(false)} onPointerEnter={() => openViewsMenu(false)} size="sm" type="button" variant="outline">
        View: {viewBase.name}
        <ChevronDown aria-hidden="true" />
      </Button>
      {viewModified ? <span className="inline-flex h-5 items-center rounded-md bg-secondary px-2 text-xs font-medium text-secondary-foreground" data-slot="risk-table-view-modified">Modified</span> : null}
    </span>
  ) : null;
  const viewsControl = menuUi && viewState && viewBase ? (
    <menuUi.module.ViewsMenu
      current={viewBase}
      defaultOpen={menuUi.open}
      definition={viewState.definition}
      modified={viewModified}
      offeredKeys={offeredKeys}
      onReset={() => changeView((state) => ({ ...state, definition: viewBase.definition }))}
      onSelect={selectView}
      onViewsChange={(update) => setSavedViews(update)}
      views={savedViews}
    />
  ) : viewsPill;
  const baseKeys = viewBase ? viewBase.definition.columns.map((column) => column.key) : [];
  const columnsControl = chooserUi && viewState && columnOrder ? (
    <chooserUi.module.ColumnChooser
      className="max-md:hidden"
      columns={columns.filter((column) => column.key !== 'status').map((column) => ({ id: column.key, header: column.header, fixed: column.key === 'riskNumber' }))}
      defaultOpen={chooserUi.open}
      defaultVisible={baseKeys}
      modified={viewKeys?.filter((key) => key !== 'status').join() !== baseKeys.join()}
      onChange={(choice) => changeDefinition((definition, module) => module.withColumns(definition, choice.order, choice.visible))}
      onReset={() => changeDefinition((definition) => ({ ...definition, columns: viewBase?.definition.columns ?? definition.columns }))}
      order={columnOrder.filter((key) => key !== 'status')}
      resetLabel="Reset to view"
      visible={visibleColumnIds.filter((key) => key !== 'status')}
    />
  ) : viewState ? (
    <Button className="max-md:hidden" onClick={() => openChooser(true)} onFocus={() => openChooser(false)} onPointerEnter={() => openChooser(false)} size="sm" type="button" variant="outline">
      <Columns3 aria-hidden="true" />
      Columns
    </Button>
  ) : null;
  /* `Show` (X-27): counts in its labels, so a segmented control that stacks below md (F-W19). */
  const withdrawnCount = rows.filter((row) => row.withdrawal !== null).length;
  const showControl = viewState && !props.participant ? (
    <SegmentedControl
      className="tabular-nums"
      label="Show"
      onValueChange={(show) => changeView((state) => ({ ...state, show }))}
      options={[
        { value: 'active', label: `Active (${countFormat.format(rows.length - withdrawnCount)})` },
        { value: 'withdrawn', label: `Withdrawn (${countFormat.format(withdrawnCount)})` },
      ]}
      stackBelowMd
      value={viewState.show}
    />
  ) : null;
  const narrowed = Boolean(viewState && (viewState.definition.filters.length > 0 || viewState.search.trim() !== ''));
  const clearFilters = () => {
    setSearchText('');
    changeView((state) => ({ ...state, search: '', definition: { ...state.definition, filters: [] } }));
  };
  /* §13's empty states: Withdrawn with none, a filter or search matching nothing, and first use (no action when read-only). */
  const emptyState = showWithdrawn && withdrawnCount === 0
    ? <EmptyState kind="cleared" noun="withdrawn risks" />
    : narrowed
      ? <EmptyState filtered noun="risks" onClearFilters={clearFilters} />
      : (
        <div className="grid justify-items-center gap-3">
          {/* §11.2: the empty draft a start without AI opened says what it is for; every other empty draft keeps 18's line. */}
          <EmptyState title="No risks yet" description={props.startedWithoutAi ? 'Add the risks this assessment covers.' : 'Add a row, paste from Excel or import a file.'} />
          {mode.editable ? <Button onClick={addRow} size="sm" type="button" variant="outline"><Plus aria-hidden="true" />Add row</Button> : null}
        </div>
      );
  const chipRow = chips.length > 0 ? (
    <div className="flex flex-wrap items-center gap-2" data-slot="risk-table-chips">
      {chips.map((chip) => (
        <span className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-surface-muted px-2 text-xs text-foreground" key={chip.key}>
          {chip.label}
          <Button aria-label={`Remove ${columnByKey.get(chip.key)?.header ?? chip.key} filter`} onClick={() => changeDefinition((definition, module) => module.withFilter(definition, chip.key, null))} size="icon-xs" type="button" variant="ghost">
            <X aria-hidden="true" />
          </Button>
        </span>
      ))}
      <Button onClick={() => changeDefinition((definition, module) => module.withoutFilters(definition))} size="sm" type="button" variant="link">Clear filters</Button>
    </div>
  ) : null;

  /* §6: the sheet's address is `?risk={risk number}`; closing it returns focus to the row's Risk number cell. */
  const addressRisk = (number: string | null) => {
    const url = address.current();
    if (number) url.searchParams.set('risk', number);
    else url.searchParams.delete('risk');
    address.replace(url.href);
  };
  const sheetSaved = useRef(false);
  const openSheet = (rowId: string): boolean => {
    const row = rowById.get(rowId);
    if (!props.sheet || !row || isNewRow(changeSet, rowId)) return false;
    setSheetRisk(rowId);
    addressRisk(row.riskNumber);
    return true;
  };
  const closeSheet = () => {
    const rowId = sheetRisk;
    setSheetRisk(null);
    addressRisk(null);
    // An address change drops a read still on its way, so the rows a sheet saved are read again once it closes.
    if (sheetSaved.current) router.refresh();
    sheetSaved.current = false;
    if (rowId) requestAnimationFrame(() => {
      apiRef.current?.setFocusedCell(rowId, 'riskNumber');
      apiRef.current?.focusActiveCell();
    });
  };

  bridge.current = {
    open: openSheet,
    props: { ...props, mode }, rows: shownRows, columns, visible: visibleColumnIds, api: apiRef.current, set: changeSet, stored: asStored(rowsRef.current),
    display: displayOf, writable: cellIsEditable, record: recordChange, announce: setLiveText, focus: setFocusTarget, show: setClipUi,
    clear: clearSelection, removeRow, refresh: router.refresh,
  };

  return (
    <div
      className="space-y-3"
      onClick={(event) => {
        if (event.shiftKey || event.metaKey || event.ctrlKey) return;
        const { rowId, columnId } = (event.target as HTMLElement).closest<HTMLElement>('[data-grid-cell]')?.dataset ?? {};
        if (rowId && columnId === 'riskNumber') openSheet(rowId);
      }}
      onContextMenu={onContextMenu}
      onFocusCapture={prefetchEditors}
      ref={rootRef}
    >
      {alert}
      <DataGrid
        apiRef={apiRef}
        ariaLabel="Risks"
        beforeGrid={<>{chipRow}{cellLine}</>}
        caption="Risks"
        captionId="risks-grid"
        cellSelection={cellSelection}
        columns={gridColumns}
        columnOrder={columnOrder}
        columnSizing={columnSizing}
        columnVisibility={effectiveVisibility}
        densityUserId={densityUserId}
        describedBy={lineId}
        editable={mode.editable}
        footer={(
          <>
            {/* The counts never speak for themselves (18-REVIEW WG-07): the acts' sentences and the debounced range say them. */}
            <output aria-live="off">{plural(gridRows.length, 'risk', 'risks')}</output>
            {selectedRows > 0 ? <output aria-live="off">{countFormat.format(selectedRows)} selected</output> : null}
            {unsaved > 0 ? <output aria-live="off">{plural(unsaved, 'unsaved change', 'unsaved changes')}</output> : null}
          </>
        )}
        getRowId={(row) => row.documentId}
        // 18-REVIEW WG-10: a cell no editor writes reads as read-only to assistive technology.
        isReadOnly={(row, id) => { const column = columnByKey.get(id)!; return !column.editable(row) || !EDITORS[column.kind]; }}
        onCellSelectionChange={onCellSelectionChange}
        onColumnVisibilityChange={setColumnVisibility}
        onGridKeyDown={onGridKeyDown}
        renderCell={renderCell}
        // §11 (D-26): below 768px the risks are cards; a card opens its detail sheet, full screen, the phone's one editor.
        mobileList={cardsMod ? <cardsMod.RiskCardList columns={columns} onOpen={openSheet} rows={shownRows} /> : undefined}
        renderMobileCard={(row) => (
          <div className="space-y-1">
            <button className="record-link font-mono text-sm" onClick={() => openSheet(row.documentId)} type="button">{row.riskNumber}</button>
            <p className="line-clamp-3 text-sm text-foreground">{row.riskStatement ?? 'Not set'}</p>
          </div>
        )}
        rows={shownRows}
        renderHeader={viewState ? (column) => (
          <RiskTableHeader
            columnKey={column.id}
            header={column.header}
            onMenu={(button) => openFloating('menu', column.id, button)}
            onResize={(width) => changeDefinition((definition, module) => module.withWidth(definition, column.id, width))}
            onSort={(add) => changeDefinition((definition, module) => module.toggleSort(definition, column.id, add))}
            sort={sortOf(column.id)}
            width={columnSizing[column.id]}
          />
        ) : undefined}
        sortOf={(key) => { const sort = sortOf(key); return sort ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined; }}
        toolbar={(density) => (
          <>
            {viewState ? (
              <span className="relative w-full md:mr-auto md:w-64">
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input aria-label="Search risks" className="pl-9" onChange={(event) => onSearch(event.target.value)} onFocus={() => withView(() => undefined)} type="search" value={searchText} />
              </span>
            ) : null}
            {props.toolbarFigure}
            {showControl}
            {viewsControl}
            {columnsControl}
            {density}
            <Button aria-keyshortcuts="?" className="max-md:hidden" onClick={(event) => openShortcuts(event.currentTarget)} size="sm" type="button" variant="ghost">
              <Keyboard aria-hidden="true" />
              Keyboard shortcuts
              <kbd aria-hidden="true" className="shortcut-key micro-label">?</kbd>
            </Button>
            {cardsMod && viewState && !props.participant ? (
              <cardsMod.RiskPhoneToolbar
                export={props.headerActions ? exportControl('phone') : null}
                importHref={importHref}
                onAdd={mode.editable && props.sheet ? () => openAddRisk(null) : null}
                onFilters={() => withView(() => setPhoneSheet('filters'))}
              />
            ) : null}
            {mode.editable ? (
              <Button className="max-md:hidden" onClick={addRow} size="sm" type="button" variant="outline">
                <Plus aria-hidden="true" />
                Add row
              </Button>
            ) : null}
            {mode.editable && props.sheet ? (actionsMenu ? <RiskTableActionsMenu context={props.sheet} defaultOpen /> : actionsPill(() => setActionsMenu(true))) : null}
          </>
        )}
        state={shownRows.length === 0 ? 'empty' : 'populated'}
        stateSlots={{
          empty: emptyState,
          error: null,
          permission: null,
        }}
      />
      {(servedMode.editable && (barWanted || unsaved > 0)) || barSelection !== null ? (
        <UnsavedChangesBar
          changes={{
            count: unsaved,
            risks: changedRowCount(changeSet),
            saving: inFlight !== null,
            canUndo: undoStack.past.length > 0,
            canRedo: undoStack.future.length > 0,
          }}
          onDiscard={discard}
          onFocusLost={() => apiRef.current?.focusActiveCell()}
          onRedo={redo}
          onSave={save}
          onUndo={undo}
          review={reviewLine}
          anchorRef={barRef}
          selection={barSelection}
          onWithdraw={(opener) => openCuration('withdraw', selectedActive, opener)}
          onReinstate={(opener) => openCuration('reinstate', selectedWithdrawn, opener)}
          onConfirmAi={confirmAi}
          onDuplicate={duplicateSelected}
          onClearSelection={clearRangeSelection}
        />
      ) : null}
      {curation ? (
        <BulkCurationPopover
          act={curation.act}
          anchor={barRef}
          draftId={assessment.documentId}
          draftOwnerKey={draftOwnerKey}
          error={curation.error ?? null}
          onKeep={() => setCuration(null)}
          onSubmit={submitCuration}
          openChanges={curation.act === 'withdraw' ? openChangesOf(curation.risks) : null}
          returnFocusTo={curation.opener}
          risks={curation.risks}
          {...(curation.reason === undefined ? {} : { initialReason: curation.reason })}
        />
      ) : null}
      {/* The served mode, not the view's: a Discard, Save or Undo under Withdrawn is kept too (18-REVIEW WG-02). */}
      {servedMode.editable && draftOwnerKey ? (
        <RiskTableSession
          assessmentId={assessment.documentId}
          changeSet={changeSet}
          onRestore={restoreKept}
          ownerKey={draftOwnerKey}
          rowIds={servedRows.map((row) => row.documentId)}
        />
      ) : null}
      {clipUi}
      {phoneSheet === 'filters' && cardsMod && viewMod && viewState && viewRows ? (
        <cardsMod.RiskFiltersSheet
          columns={columns}
          module={viewMod}
          onApply={(state, view) => {
            viewTouched.current = true;
            if (view) setViewBase(view);
            setViewState(state);
          }}
          onClose={() => setPhoneSheet(null)}
          roundOpen={initialView?.roundDefaults}
          rows={viewRows}
          state={viewState}
          views={savedViews}
          withdrawn={withdrawnCount}
        />
      ) : null}
      {phoneSheet === 'add' && cardsMod && props.sheet ? <cardsMod.RiskAddSheet context={props.sheet} draft={newRiskDraft} onClose={() => setPhoneSheet(null)} onCreated={() => router.refresh()} onReopen={openAddRisk} /> : null}
      {sheetRisk && props.sheet ? (
        <RiskDetailSheet
          changes={{ set: changeSet, save, replace: setChangeSet }}
          context={props.sheet}
          onChanged={(saved) => {
            // §6: the sheet's save shows in its row at once, until the page serves it itself.
            if (saved) showStored({ risks: [saved] } as unknown as SaveOutcome);
            sheetSaved.current = true;
            router.refresh();
          }}
          onClose={closeSheet}
          onNavigate={openSheet}
          order={shownRows.flatMap((row) => (isNewRow(changeSet, row.documentId) ? [] : [row.documentId]))}
          riskId={sheetRisk}
        />
      ) : null}
      {floatingUi && floating ? createPortal(floatingUi, floating.host) : null}
      {headerActions}
      {shortcuts ? (
        <shortcuts.module.KeyboardShortcutsDialog
          onOpenChange={(open) => setShortcuts((current) => (current ? { ...current, open } : current))}
          open={shortcuts.open}
          returnFocusTo={shortcutsOpener}
        />
      ) : null}
      <div data-slot="risk-table-announcer" role="status" aria-live="polite" className="sr-only"><span key={live[1]}>{live[0]}</span></div>
    </div>
  );
}
