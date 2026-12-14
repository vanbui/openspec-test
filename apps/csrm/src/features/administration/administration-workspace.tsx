'use client';

import type { SortingState } from '@tanstack/react-table';
import { ArchiveRestore } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { toast } from 'sonner';

import { DataTable, type DataTableColumn } from '@/components/csrm/data-table';
import { nativeSelectClassName } from '@/components/csrm/native-select';
import { PageHeader } from '@/components/csrm/page-header';
import { RecordLink } from '@/components/csrm/record-link';
import { SegmentedControl } from '@/components/csrm/segmented-control';
import { StatusBadge } from '@/components/csrm/status-badge';
import { EmptyState, ErrorState, PermissionDeniedState } from '@/components/states/states';
import { Button, buttonVariants } from '@/components/ui/button';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Input } from '@/components/ui/input';
import { successToast } from '@/components/ui/success-toast';
import { toastAction } from '@/components/ui/toast-action';
import { ChangeHistorySheet } from '@/features/access-review/change-history-sheet';
import type { ChangeSubjectType } from '@/features/access-review/access-review-domain';
import { controlLabel, controlTitle } from '@/features/assessments/control-label';
import { referenceRefusal } from '@/lib/api/refusal-copy';
import { reinstateRiskTypeAction, retireRiskTypeAction, type RiskTypeStatusActionResult } from './administration-actions';
import { administrationSearchDelayMs, getAdministrationConfig, type AdministrationKind } from './administration-config';
import {
  administrationFilterChips,
  administrationPageSizes,
  controlTypeValues,
  dataClassificationValues,
  deploymentModelValues,
  lifecycleStateValues,
  systemEnvironmentValues,
} from './administration-domain';
import type {
  AdministrationQuery,
  ControlAdministrationRecord,
  InformationAssetAdministrationRecord,
  InformationSystemAdministrationRecord,
  RiskTypeAdministrationRecord,
} from './administration-schema';

/*
 * The Administration collection lists, their headers, breadcrumbs and denials. The create and edit
 * form, which validates with zod in the browser, lives in administration-form.tsx, so a list page
 * never downloads the validation library (plan 08-13, D-24).
 */

export type AdministrationWorkspaceState = 'ready' | 'loading' | 'empty' | 'error' | 'permission';
type Pagination = { page: number; pageSize: number; pageCount: number; total: number };
type AdministrationWorkspaceRecord = Pick<RiskTypeAdministrationRecord, 'documentId' | 'name' | 'description'> & Partial<
  Omit<RiskTypeAdministrationRecord, 'documentId' | 'name' | 'description'>
  & Omit<ControlAdministrationRecord, 'documentId' | 'name' | 'description'>
  & Omit<InformationSystemAdministrationRecord, 'documentId' | 'name' | 'description' | 'owner'>
  & Omit<InformationAssetAdministrationRecord, 'documentId' | 'name' | 'description' | 'owner'>
> & {
  /** The system's owner is a documentId (D-37); the asset's is the person (22-08; D-21), shown by name (22-30). */
  owner?: InformationSystemAdministrationRecord['owner'] | InformationAssetAdministrationRecord['owner'];
  /** 20-21 (20-12; D-24): the list read's usage counts, on the administration list only. */
  usage?: { requests?: number; openRisks: number } | null;
};

export type AdministrationWorkspaceProps = {
  kind: AdministrationKind;
  state: AdministrationWorkspaceState;
  items: readonly AdministrationWorkspaceRecord[];
  query: AdministrationQuery;
  pagination: Pagination;
  densityUserId?: string;
  onSearch?: (value: string) => void;
  /**
   * The list's Export (19-15; the Export placement pattern): rendered last in the header's actions, and passed only when
   * the read succeeded and the session holds this collection's export capability. Presentation only: Strapi refuses
   * every export the viewer may not make (D-16).
   */
  exportButton?: ReactNode;
  /**
   * Phase 22 (22-18; D-06, D-24): whether the viewer holds `reference-data:manage`. Without it no Create or Import is
   * drawn and the description says who maintains the list (22-UI-SPEC §4.1). Presentation only: Strapi refuses every
   * reference write but the Admin's (22-04).
   */
  canManage?: boolean;
  /**
   * Phase 22 (22-22; D-18; 22-UI-SPEC §4.2; X-77): the Risk Types list's `Show`, Active or Retired, kept in the address as
   * `?show=retired`, and the served counts of each (`meta.statusCounts`). Only the Risk Types list carries them.
   */
  show?: RiskTypeShow;
  statusCounts?: RiskTypeStatusCounts;
};

export type RiskTypeShow = 'active' | 'retired';
type RiskTypeStatusCounts = { active: number; retired: number };

function queryString(query: AdministrationQuery, show: RiskTypeShow = 'active'): string {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.framework) params.set('framework', query.framework);
  if (query.controlType) params.set('controlType', query.controlType);
  for (const key of ['environment', 'deploymentModel', 'lifecycleState', 'internetFacing', 'dataClassification', 'containsPersonalData', 'containsLegalData', 'containsCreditCardData'] as const) {
    if (query[key]) params.set(key, query[key]);
  }
  params.set('sort', query.sort);
  if (query.page > 1) params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  if (show === 'retired') params.set('show', 'retired');
  return params.toString();
}

/* 22-UI-SPEC §4.2: each act's confirmation, and the confirmation its Undo gives. */
function riskTypeStatusToast(name: string, isActive: boolean, undo: boolean): string {
  if (undo) return isActive ? `Reinstated “${name}”.` : `Retired “${name}”.`;
  return isActive ? `Reinstated “${name}”. It’s offered for new risks again.` : `Retired “${name}”. It’s no longer offered for new risks.`;
}

/*
 * The table and the phone cards both carry a row's act, one of them shown at a width; focus goes to the one on screen
 * (the table's when neither has a box, as in a test document).
 */
function focusRiskTypeStatusAction(target: string): boolean {
  if (target === 'administration-search') {
    const search = document.getElementById(target);
    search?.focus();
    return search !== null;
  }
  const acts = [...document.querySelectorAll<HTMLElement>(`[data-risk-type-status="${CSS.escape(target)}"]`)];
  const shown = acts.find((act) => act.getClientRects().length > 0) ?? acts.find((act) => act.closest('table')) ?? acts[0];
  shown?.focus();
  return shown !== undefined;
}

/** A refused retire or reinstate, in family AA3, with Try again where trying again can help. */
function riskTypeStatusRefused(outcome: Extract<RiskTypeStatusActionResult, { ok: false }>, isActive: boolean, name: string, retry: () => void) {
  const refusal = referenceRefusal(outcome, { act: isActive ? 'reinstate' : 'retire', name });
  toast.error(refusal.message, { duration: Infinity, ...(refusal.kind === 'retryable' ? { action: toastAction('Try again', retry) } : {}) });
}

/*
 * Phase 22 (22-22; D-18; 22-UI-SPEC §4.1, §4.2): the Admin's Retire Risk Type or Reinstate Risk Type on the type's detail,
 * beside the Retired badge a retired type carries. Each applies at once and confirms with Undo, which calls the inverse
 * act; the page then reads the type again. Presentation only: Strapi's Admin-only Function decides (22-09).
 */
export function RiskTypeStatusAction({ documentId, isActive, name }: { documentId: string; isActive: boolean; name: string }) {
  const router = useRouter();
  const [active, setActive] = useState(isActive);
  const [pending, setPending] = useState(false);
  useEffect(() => setActive(isActive), [isActive]);

  async function change(nextActive: boolean, undo = false) {
    setPending(true);
    setActive(nextActive);
    const outcome = await (nextActive ? reinstateRiskTypeAction : retireRiskTypeAction)({ documentId });
    setPending(false);
    if (!outcome.ok) {
      setActive(!nextActive);
      riskTypeStatusRefused(outcome, nextActive, name, () => void change(nextActive, undo));
      return;
    }
    router.refresh();
    if (undo) successToast(riskTypeStatusToast(name, nextActive, true));
    else successToast(riskTypeStatusToast(name, nextActive, false), { action: toastAction('Undo', () => void change(!nextActive, true)) });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {active ? null : <StatusBadge family="referenceEntry" value="retired" />}
      {active
        ? <Button disabled={pending} onClick={() => void change(false)} type="button" variant="outline">Retire Risk Type</Button>
        : <Button disabled={pending} onClick={() => void change(true)} type="button" variant="outline"><ArchiveRestore aria-hidden="true" />Reinstate Risk Type</Button>}
    </div>
  );
}

function sortingFor(sort: AdministrationQuery['sort']): SortingState {
  const [id, direction] = sort.split(':') as [string, 'asc' | 'desc'];
  return [{ id, desc: direction === 'desc' }];
}

function emptyState(filtered: boolean, config: ReturnType<typeof getAdministrationConfig>, onClear: () => void, canManage: boolean) {
  return <EmptyState action={canManage ? { label: `Create ${config.label}`, href: config.newPath } : undefined} filtered={filtered} noun={config.pluralLabel} onClearFilters={onClear} />;
}

/* 22-UI-SPEC §4.1: the list description a reader sees, after the collection's own. */
const readOnlyDescriptionSuffix = ' Maintained by the Admin. You can read and export it.';

const yesNo = (value: unknown) => value === true ? 'Yes' : 'No';

/*
 * The Information System owner and business criticality as the systems list and its mobile card read
 * them (D-37, UI-SPEC §16.4): the owner's served name, `Name not available` for an owner without one,
 * and `Not provided` when there is no owner or no criticality. The owner id is never shown.
 */
function systemOwnerLabel(record: AdministrationWorkspaceRecord): string {
  if (typeof record.owner !== 'string' || !record.owner) return 'Not provided';
  return record.ownerName?.trim() || 'Name not available';
}

/*
 * Phase 22 (22-30; D-21; 22-UI-SPEC §4.3): the Information Asset owner as the assets list and its phone card read it: the
 * served name (`Name not available` without one), `{name} (inactive)` for an inactive person, and `Not provided` when
 * there is no owner. The person's id is never shown.
 */
export function assetOwnerLabel(owner: unknown): string {
  if (!owner || typeof owner !== 'object') return 'Not provided';
  const person = owner as { displayName?: string | null; accountStatus?: string };
  const name = person.displayName?.trim() || 'Name not available';
  return person.accountStatus === 'inactive' ? `${name} (inactive)` : name;
}

function systemCriticalityLabel(record: AdministrationWorkspaceRecord): string {
  return record.businessCriticality?.trim() || 'Not provided';
}

/*
 * A name or a short label whose stored text may still be long (a Reference or Location of up to 500 characters; a
 * Name, Owner or Business criticality of up to 255). It is capped at the long-text maximum (28rem, direction §4
 * DataTable) and clamps to two lines with the full text in the DOM, so one long value cannot push the other columns
 * out of view (WR-309). It takes no 14rem minimum: that belongs to statement and title columns (the `wrap` option),
 * and a short value here keeps a compact, one-line column (10-23 fix 7).
 */
const boundedTextClassName = 'line-clamp-2 max-w-md whitespace-normal break-words';

/*
 * A control's name as the controls list reads it: the title part, or `Not provided` for an untitled control,
 * so the number shows once in its row. The mobile card has no number column, so it uses the full control
 * label (D-36, UI-SPEC §16.2).
 */
function controlNameCell(record: AdministrationWorkspaceRecord): string {
  return controlTitle({ controlNumber: record.controlNumber ?? '', name: record.name }) ?? 'Not provided';
}

/*
 * 20-UI-SPEC §11.1 (20-21; X-65): a reference list's usage figures, right-aligned and tabular; each non-zero figure opens
 * the list it counts (11 §8.1 rule 3): the queue's requests naming the record, or its released open Risks.
 * Phase 22 (review UI 1 / F MD-03; 22-UI-SPEC §4.1, UI-D12): `plain` is the Admin's view. Those lists are the Security
 * Analysts' work, so every figure is plain text, as in the detail page's UsagePanel.
 */
const usageFilters: Readonly<Record<AdministrationKind, { risks: string; requests?: string }>> = {
  'information-systems': { risks: 'system', requests: 'informationSystem' },
  'information-assets': { risks: 'asset', requests: 'informationAsset' },
  controls: { risks: 'control' },
  'risk-types': { risks: 'riskType' },
};
const countedNoun = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function usageColumns(kind: AdministrationKind, plain: boolean): DataTableColumn<AdministrationWorkspaceRecord>[] {
  const filters = usageFilters[kind];
  const requests: DataTableColumn<AdministrationWorkspaceRecord> = {
    id: 'requests', accessorKey: 'usage', header: 'Requests', numeric: 'magnitude',
    cell: (_value, record) => {
      const count = record.usage?.requests ?? 0;
      return count > 0 && filters.requests && !plain
        ? <Link aria-label={`${countedNoun(count, 'request', 'requests')}: ${mobileCardTitle(record)}`} className="text-primary underline-offset-4 hover:underline" href={`/app/review/requests?queue=all&${filters.requests}=${encodeURIComponent(record.documentId)}`}>{count}</Link>
        : count;
    },
  };
  const openRisks: DataTableColumn<AdministrationWorkspaceRecord> = {
    id: 'openRisks', accessorKey: 'usage', header: 'Open risks', numeric: 'magnitude',
    cell: (_value, record) => {
      const count = record.usage?.openRisks ?? 0;
      return count > 0 && !plain
        ? <Link aria-label={`${countedNoun(count, 'Risk', 'Risks')}: ${mobileCardTitle(record)}, released and open`} className="text-primary underline-offset-4 hover:underline" href={`/app/risks?state=open&stage=released&${filters.risks}=${encodeURIComponent(record.documentId)}`}>{count}</Link>
        : count;
    },
  };
  return filters.requests ? [requests, openRisks] : [openRisks];
}

function mobileCardTitle(record: AdministrationWorkspaceRecord): string {
  return typeof record.controlNumber === 'string'
    ? controlLabel({ controlNumber: record.controlNumber, name: record.name, framework: record.framework })
    : record.name;
}

/* Each collection's purpose, under its heading on the list and on its denial alike. */
const collectionDescriptions: Record<AdministrationKind, string> = {
  'risk-types': 'Manage the Risk Types used to identify Risks in assessments.',
  controls: 'Manage the control library used for mitigation controls on Risks.',
  'information-systems': 'Manage the organisational Information Systems available to assessment workflows.',
  'information-assets': 'Manage the organisational Information Assets available to assessment workflows.',
};

/*
 * A refused Administration page still says which page it is: the collection's page header (the
 * page's one level-one heading) above the shared permission state, like every other denial. Without
 * a known collection the heading is Administration. Neither names a record.
 *
 * Phase 22 (22-18; 22-UI-SPEC §2): `view` is a first-line person at a reference list or detail; `change` is a reader
 * (a Security Analyst) at a new, import or edit route, who may go back to the list they can read.
 */
/* The change log's subject for each reference collection (22-19; X-78). */
const referenceSubjectTypes: Readonly<Record<AdministrationKind, ChangeSubjectType>> = {
  'risk-types': 'risk-type',
  controls: 'control',
  'information-systems': 'information-system',
  'information-assets': 'information-asset',
};

/*
 * Phase 22 (22-30; D-06, D-12; 22-UI-SPEC §4.1; X-29): the Admin's History on a reference record, the change log's entries
 * for it in 22-19's ChangeHistorySheet. Change rows are the Admin's (D-12), so a reader is never given it; Strapi refuses
 * their change read anyway (22-19).
 */
export function ReferenceHistory({ documentId, kind, name }: { documentId: string; kind: AdministrationKind; name: string }) {
  return <ChangeHistorySheet subjectRef={documentId} subjectType={referenceSubjectTypes[kind]} title={name} />;
}

/*
 * 22 review R LW-05: since D-06 the Admin maintains reference data, so a page without a known collection says so in
 * AA3's Admin sentence. A refusal to change draws no "Manage…" description above it (as P22-E7's reader detail does).
 */
const REFERENCE_MAINTAINED_BY_ADMIN = 'Reference data is maintained by the Admin.';

export function AdministrationAccessDenied({ kind, reason = 'view' }: { kind?: AdministrationKind; reason?: 'view' | 'change' } = {}) {
  const config = kind ? getAdministrationConfig(kind) : undefined;
  return (
    <>
      <PageHeader
        description={kind ? (reason === 'change' ? undefined : collectionDescriptions[kind]) : REFERENCE_MAINTAINED_BY_ADMIN}
        title={config ? config.pluralLabel : 'Administration'}
      />
      {reason === 'change' && config
        ? <PermissionDeniedState
            action={{ label: `Back to ${config.pluralLabel}`, href: config.listPath }}
            description={`${config.pluralLabel} are maintained by the Admin. You can read and export them.`}
            title={`You don’t have permission to change ${config.pluralLabel}`}
          />
        : <PermissionDeniedState
            description="Reference data is for Security Analysts and the Admin. Your workspace shows the work you can open."
            title="You don’t have permission to view reference data"
          />}
    </>
  );
}

export function AdministrationUnavailableState({ error = false, kind = 'risk-types' }: { error?: boolean; kind?: AdministrationKind }) {
  const config = getAdministrationConfig(kind);
  return (
    <section className="space-y-3 rounded-lg border border-border bg-surface p-6 text-center" role="alert">
      <h1 className="text-heading-lg font-display text-foreground">
        {error ? `We couldn’t load this ${config.label}.` : `This ${config.label} is not available.`}
      </h1>
      <p className="text-sm text-muted-foreground">{error ? 'Check your connection and try again.' : `Return to ${config.pluralLabel} to continue.`}</p>
      <Link className={buttonVariants({ variant: 'outline' })} href={config.listPath}>Return to {config.pluralLabel}</Link>
    </section>
  );
}

export function AdministrationBreadcrumbs({ kind, current }: { kind: AdministrationKind; current?: string }) {
  const config = getAdministrationConfig(kind);
  return <Breadcrumb><BreadcrumbList>
    <BreadcrumbItem><BreadcrumbLink asChild><Link href="/app/admin/risk-types">Administration</Link></BreadcrumbLink></BreadcrumbItem>
    <BreadcrumbSeparator />
    <BreadcrumbItem>{current ? <BreadcrumbLink asChild><Link href={config.listPath}>{config.pluralLabel}</Link></BreadcrumbLink> : <BreadcrumbPage>{config.pluralLabel}</BreadcrumbPage>}</BreadcrumbItem>
    {current ? <><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>{current}</BreadcrumbPage></BreadcrumbItem></> : null}
  </BreadcrumbList></Breadcrumb>;
}

export function AdministrationWorkspace({ canManage = false, densityUserId = 'security-analyst', exportButton, items, kind, onSearch, pagination, query, show = 'active', state, statusCounts }: AdministrationWorkspaceProps) {
  const config = getAdministrationConfig(kind);
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState(query.q);
  const [framework, setFramework] = useState(query.framework ?? '');
  const submittedSearch = useRef(query.q);
  const submittedFramework = useRef(query.framework ?? '');
  const searchTimerRef = useRef<number | null>(null);
  /*
   * 22-22 (§4.2): the Risk Types shown and their counts, held here so retire and reinstate apply at once and roll back
   * whole on a refusal (direction §5 Optimistic UI); a new read from the server replaces them.
   */
  const riskTypeStatus = kind === 'risk-types' && statusCounts !== undefined;
  const [rows, setRows] = useState<readonly AdministrationWorkspaceRecord[]>(items);
  const [counts, setCounts] = useState<RiskTypeStatusCounts | undefined>(statusCounts);
  const [total, setTotal] = useState(pagination.total);
  const pendingFocus = useRef<string | null>(null);
  /*
   * An Undo or Try again runs after later renders, so each act reads the rows, and the view they are shown in, as they
   * stand, not as they were when its toast was raised (22 review F LW-06: Show may have changed since).
   */
  const latest = useRef({ rows, counts, total, show });
  useEffect(() => {
    latest.current = { rows, counts, total, show };
  });

  useEffect(() => setSearch(query.q), [query.q]);
  useEffect(() => setFramework(query.framework ?? ''), [query.framework]);
  useEffect(() => setRows(items), [items]);
  useEffect(() => setCounts(statusCounts), [statusCounts]);
  useEffect(() => setTotal(pagination.total), [pagination.total]);
  useEffect(() => {
    if (pendingFocus.current && focusRiskTypeStatusAction(pendingFocus.current)) pendingFocus.current = null;
  });
  useEffect(() => {
    if (search === submittedSearch.current) return;
    const timer = window.setTimeout(() => {
      searchTimerRef.current = null;
      submittedSearch.current = search;
      if (onSearch) onSearch(search);
      else startTransition(() => router.replace(`${pathname}?${queryString({ ...query, q: search, page: 1 }, show)}`, { scroll: false }));
    }, administrationSearchDelayMs);
    searchTimerRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (searchTimerRef.current === timer) searchTimerRef.current = null;
    };
  }, [onSearch, pathname, query, router, search, show]);
  useEffect(() => {
    if (kind !== 'controls' || framework === submittedFramework.current) return;
    const timer = window.setTimeout(() => {
      submittedFramework.current = framework;
      startTransition(() => router.replace(`${pathname}?${queryString({ ...query, framework: framework || undefined, page: 1 }, show)}`, { scroll: false }));
    }, administrationSearchDelayMs);
    return () => window.clearTimeout(timer);
  }, [framework, kind, pathname, query, router, show]);

  // The denial brings its own page header, so it returns before the collection's header renders.
  if (state === 'permission') return <AdministrationAccessDenied kind={kind} />;

  const navigate = (changes: Partial<AdministrationQuery>, nextShow: RiskTypeShow = show) => {
    startTransition(() => router.replace(`${pathname}?${queryString({ ...query, ...changes }, nextShow)}`, { scroll: false }));
  };
  /* §4.2: the other view opens on its first page. */
  const changeShow = (nextShow: RiskTypeShow) => navigate({ page: 1 }, nextShow);

  /*
   * §4.2 (X-77; X-14): retire or reinstate at once. The row leaves the view it was in, the counts move, and focus goes to
   * the next row's act (else the one before, else the search); a refusal puts everything back. The confirmation's Undo
   * calls the inverse act and brings the row back where it was.
   */
  async function setRiskTypeActive(record: AdministrationWorkspaceRecord, isActive: boolean, undo = false, restoreAt?: number) {
    const before = latest.current;
    const { rows, counts, total, show: shown } = before;
    const index = rows.findIndex((row) => row.documentId === record.documentId);
    const leaves = index >= 0 && (shown === 'active') !== isActive;
    const next = leaves
      ? rows.filter((row) => row.documentId !== record.documentId)
      : index >= 0 ? rows.map((row) => (row.documentId === record.documentId ? { ...row, isActive } : row)) : undo && (shown === 'active') === isActive ? [...rows.slice(0, restoreAt ?? rows.length), { ...record, isActive }, ...rows.slice(restoreAt ?? rows.length)] : rows;
    const arrives = index < 0 && next !== rows;
    if (leaves && !undo) {
      const neighbour = rows[index + 1] ?? rows[index - 1];
      pendingFocus.current = neighbour ? neighbour.documentId : 'administration-search';
    }
    const nextCounts = counts && (isActive ? { active: counts.active + 1, retired: Math.max(0, counts.retired - 1) } : { active: Math.max(0, counts.active - 1), retired: counts.retired + 1 });
    const nextTotal = total + (arrives ? 1 : leaves ? -1 : 0);
    latest.current = { rows: next, counts: nextCounts, total: nextTotal, show: shown };
    setRows(next);
    setTotal(nextTotal);
    setCounts(nextCounts);

    const outcome = await (isActive ? reinstateRiskTypeAction : retireRiskTypeAction)({ documentId: record.documentId });
    if (!outcome.ok) {
      latest.current = before;
      setRows(before.rows);
      setCounts(before.counts);
      setTotal(before.total);
      riskTypeStatusRefused(outcome, isActive, record.name, () => void setRiskTypeActive(record, isActive, undo, restoreAt));
      return;
    }
    if (undo) successToast(riskTypeStatusToast(record.name, isActive, true));
    else successToast(riskTypeStatusToast(record.name, isActive, false), { action: toastAction('Undo', () => void setRiskTypeActive(record, !isActive, true, index)) });
  }
  const submitSearch = () => {
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    submittedSearch.current = search;
    if (onSearch) onSearch(search);
    else navigate({ q: search, page: 1 });
  };
  /* X-77: a retired type carries the shared Retired badge; the Admin's act ends its row (§4.2). */
  const retiredBadge = (record: AdministrationWorkspaceRecord) => (record.isActive === false ? <StatusBadge family="referenceEntry" value="retired" /> : null);
  const riskTypeStatusColumn: DataTableColumn<AdministrationWorkspaceRecord> = {
    id: 'status-action', accessorKey: 'documentId', header: 'Actions', headerHidden: true,
    cell: (_value, record) => (record.isActive === false
      ? <Button className="rounded-full" data-risk-type-status={record.documentId} aria-label={`Reinstate ${record.name}`} onClick={() => void setRiskTypeActive(record, true)} size="sm" type="button" variant="outline"><ArchiveRestore aria-hidden="true" />Reinstate</Button>
      : <Button className="rounded-full" data-risk-type-status={record.documentId} aria-label={`Retire ${record.name}`} onClick={() => void setRiskTypeActive(record, false)} size="sm" type="button" variant="ghost">Retire</Button>),
  };
  const riskTypeColumns: DataTableColumn<AdministrationWorkspaceRecord>[] = [
    {
      accessorKey: 'name', header: 'Name', enableSorting: true,
      cell: (_value, record) => <span className="inline-flex flex-wrap items-center gap-2"><RecordLink className={boundedTextClassName} href={config.detailPath(record.documentId)}>{record.name}</RecordLink>{retiredBadge(record)}</span>,
    },
    // Long text (direction §4 DataTable, X-3): wraps within the column bounds and clamps to two lines.
    { accessorKey: 'description', header: 'Description', wrap: true, cell: (value) => <span className="line-clamp-2">{String(value ?? 'Not provided')}</span> },
    { accessorKey: 'applicableControls', header: 'Applicable controls', numeric: 'magnitude', cell: (value) => Array.isArray(value) ? value.length : 0 },
  ];
  const controlColumns: DataTableColumn<AdministrationWorkspaceRecord>[] = [
    { accessorKey: 'controlNumber', header: 'Control number', enableSorting: true, cell: (_value, record) => <RecordLink href={config.detailPath(record.documentId)}>{'controlNumber' in record ? record.controlNumber : ''}</RecordLink> },
    // The number has its own column, so Name carries the title part only (D-36, UI-SPEC §16.2). Titles and
    // framework names are long text (direction §4 DataTable, X-3): they wrap within the column bounds and clamp
    // to two lines, so a long title never pushes Type and Reference out of view at 1440 (B3).
    { accessorKey: 'name', header: 'Name', enableSorting: true, wrap: true, cell: (_value, record) => <span className="line-clamp-2">{controlNameCell(record)}</span> },
    { accessorKey: 'framework', header: 'Framework', wrap: true, cell: (value) => <span className="line-clamp-2">{String(value)}</span> },
    { accessorKey: 'controlType', header: 'Type', cell: (value) => String(value ?? 'Not provided') },
    { accessorKey: 'controlReference', header: 'Reference', cell: (value) => <span className={boundedTextClassName}>{String(value ?? 'Not provided')}</span> },
  ];
  const systemColumns: DataTableColumn<AdministrationWorkspaceRecord>[] = [
    { accessorKey: 'name', header: 'Name', enableSorting: true, cell: (value, record) => <RecordLink className={boundedTextClassName} href={config.detailPath(record.documentId)}>{String(value)}</RecordLink> },
    // Owner and Business criticality follow Name so the oversight columns stay in view; neither sorts (UI-D23).
    { accessorKey: 'ownerName', header: 'Owner', cell: (_value, record) => <span className={boundedTextClassName}>{systemOwnerLabel(record)}</span> },
    { accessorKey: 'businessCriticality', header: 'Business criticality', cell: (_value, record) => <span className={boundedTextClassName}>{systemCriticalityLabel(record)}</span> },
    { accessorKey: 'systemType', header: 'Type', enableSorting: true, cell: (value) => String(value ?? 'Not provided') },
    { accessorKey: 'environment', header: 'Environment', enableSorting: true, cell: (value) => String(value ?? 'Not provided') },
    { accessorKey: 'deploymentModel', header: 'Deployment model', cell: (value) => String(value ?? 'Not provided') },
    { accessorKey: 'lifecycleState', header: 'Lifecycle', enableSorting: true, cell: (value) => String(value ?? 'Not provided') },
    { accessorKey: 'internetFacing', header: 'Internet-facing', cell: (value) => yesNo(value) },
  ];
  const assetColumns: DataTableColumn<AdministrationWorkspaceRecord>[] = [
    { accessorKey: 'name', header: 'Name', enableSorting: true, cell: (value, record) => <RecordLink className={boundedTextClassName} href={config.detailPath(record.documentId)}>{String(value)}</RecordLink> },
    // 22-30 (§4.3): Owner and Classification follow Name; the owner does not sort, as the system's does not (UI-D23).
    { accessorKey: 'owner', header: 'Owner', cell: (_value, record) => <span className={boundedTextClassName}>{assetOwnerLabel(record.owner)}</span> },
    { accessorKey: 'dataClassification', header: 'Classification', enableSorting: true, cell: (value) => String(value ?? 'Not provided') },
    { accessorKey: 'type', header: 'Type', enableSorting: true, cell: (value) => String(value ?? 'Not provided') },
    { accessorKey: 'location', header: 'Location', cell: (value) => <span className={boundedTextClassName}>{String(value ?? 'Not provided')}</span> },
    { accessorKey: 'containsPersonalData', header: 'Sensitive-data flags', cell: (_value, record) => 'containsPersonalData' in record ? `Personal: ${yesNo(record.containsPersonalData)} · Legal: ${yesNo(record.containsLegalData)} · Credit card: ${yesNo(record.containsCreditCardData)}` : 'Not provided' },
  ];
  const columns = [...(kind === 'controls' ? controlColumns : kind === 'information-systems' ? systemColumns : kind === 'information-assets' ? assetColumns : riskTypeColumns), ...usageColumns(kind, canManage), ...(kind === 'risk-types' && canManage && riskTypeStatus ? [riskTypeStatusColumn] : [])];
  const resolvedState = state === 'ready' && rows.length === 0 ? 'empty' : state === 'ready' ? 'populated' : state;
  const sorting = sortingFor(query.sort);
  const frameworkSuggestions = kind === 'controls'
    ? [...new Set(items.flatMap((record) => record.framework ? [record.framework] : []))]
    : [];
  const sortableFields = kind === 'controls' ? ['controlNumber', 'name'] : kind === 'information-systems' ? ['name', 'systemType', 'environment', 'lifecycleState'] : kind === 'information-assets' ? ['name', 'type', 'dataClassification'] : ['name'];

  return (
    <div className="space-y-6">
      <PageHeader
        description={canManage ? collectionDescriptions[kind] : `${collectionDescriptions[kind]}${readOnlyDescriptionSuffix}`}
        title={config.pluralLabel}
        action={<div className="flex w-full flex-col gap-2 md:w-auto md:flex-row-reverse">{canManage ? <><Link className={buttonVariants()} href={config.newPath}>Create {config.label}</Link><Link className={buttonVariants({ variant: 'outline' })} href={`${config.listPath}/import`}>Import</Link></> : null}{exportButton}</div>}
      />
      <form role="search" className="grid max-w-3xl gap-4 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); submitSearch(); }}>
        <fieldset className="contents" disabled={isPending}>
        <label className="grid gap-1.5 text-sm font-medium text-foreground" htmlFor="administration-search">Search {config.pluralLabel}<Input id="administration-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); submitSearch(); } }} /></label>
        {kind === 'controls' ? <><label className="grid gap-1.5 text-sm font-medium text-foreground" htmlFor="control-framework">Framework<Input id="control-framework" list="control-framework-suggestions" value={framework} onChange={(event) => setFramework(event.target.value)} /><datalist id="control-framework-suggestions">{frameworkSuggestions.map((value) => <option key={value} value={value} />)}</datalist></label><label className="grid gap-1.5 text-sm font-medium text-foreground" htmlFor="control-type">Control type<select className={`${nativeSelectClassName} block w-full`} id="control-type" value={query.controlType ?? ''} onChange={(event) => navigate({ controlType: event.target.value as AdministrationQuery['controlType'] || undefined, page: 1 })}><option value="">All types</option>{controlTypeValues.map((value) => <option key={value} value={value}>{value}</option>)}</select></label></> : null}
        {kind === 'information-systems' ? <><label className="grid gap-1.5 text-sm font-medium text-foreground" htmlFor="system-environment-filter">Environment<select className={`${nativeSelectClassName} block w-full`} id="system-environment-filter" value={query.environment ?? ''} onChange={(event) => navigate({ environment: event.target.value as AdministrationQuery['environment'] || undefined, page: 1 })}><option value="">All environments</option>{systemEnvironmentValues.map((value) => <option key={value}>{value}</option>)}</select></label><label className="grid gap-1.5 text-sm font-medium text-foreground" htmlFor="system-deployment-filter">Deployment model<select className={`${nativeSelectClassName} block w-full`} id="system-deployment-filter" value={query.deploymentModel ?? ''} onChange={(event) => navigate({ deploymentModel: event.target.value as AdministrationQuery['deploymentModel'] || undefined, page: 1 })}><option value="">All deployment models</option>{deploymentModelValues.map((value) => <option key={value}>{value}</option>)}</select></label><label className="grid gap-1.5 text-sm font-medium text-foreground" htmlFor="system-lifecycle-filter">Lifecycle state<select className={`${nativeSelectClassName} block w-full`} id="system-lifecycle-filter" value={query.lifecycleState ?? ''} onChange={(event) => navigate({ lifecycleState: event.target.value as AdministrationQuery['lifecycleState'] || undefined, page: 1 })}><option value="">All lifecycle states</option>{lifecycleStateValues.map((value) => <option key={value}>{value}</option>)}</select></label><label className="grid gap-1.5 text-sm font-medium text-foreground" htmlFor="system-internet-filter">Internet-facing<select className={`${nativeSelectClassName} block w-full`} id="system-internet-filter" value={query.internetFacing ?? ''} onChange={(event) => navigate({ internetFacing: event.target.value as AdministrationQuery['internetFacing'] || undefined, page: 1 })}><option value="">Any exposure</option><option value="true">Yes</option><option value="false">No</option></select></label></> : null}
        {kind === 'information-assets' ? <><label className="grid gap-1.5 text-sm font-medium text-foreground" htmlFor="asset-classification-filter">Data classification<select className={`${nativeSelectClassName} block w-full`} id="asset-classification-filter" value={query.dataClassification ?? ''} onChange={(event) => navigate({ dataClassification: event.target.value as AdministrationQuery['dataClassification'] || undefined, page: 1 })}><option value="">All classifications</option>{dataClassificationValues.map((value) => <option key={value}>{value}</option>)}</select></label>{([['containsPersonalData', 'Personal data'], ['containsLegalData', 'Legal data'], ['containsCreditCardData', 'Credit-card data']] as const).map(([field, label]) => <label className="grid gap-1.5 text-sm font-medium text-foreground" htmlFor={`asset-${field}-filter`} key={field}>{label}<select className={`${nativeSelectClassName} block w-full`} id={`asset-${field}-filter`} value={query[field] ?? ''} onChange={(event) => navigate({ [field]: event.target.value as 'true' | 'false' || undefined, page: 1 })}><option value="">Either</option><option value="true">Yes</option><option value="false">No</option></select></label>)}</> : null}
        </fieldset>
      </form>
      {riskTypeStatus && counts ? (
        <SegmentedControl
          label="Show"
          onValueChange={changeShow}
          options={[
            { value: 'active', label: `Active (${counts.active.toLocaleString('en-AU')})` },
            { value: 'retired', label: `Retired (${counts.retired.toLocaleString('en-AU')})` },
          ]}
          readOnly={isPending}
          value={show}
        />
      ) : null}
      <DataTable
        ariaLabel={`${config.pluralLabel} results`}
        columns={columns}
        data={[...rows]}
        densityUserId={densityUserId}
        filters={administrationFilterChips(query)}
        getRowId={(record) => record.documentId}
        loadingLabel={`Loading ${config.pluralLabel}`}
        onClearFilter={(id) => navigate({ [id]: '', page: 1 })}
        onClearFilters={() => navigate({ q: '', framework: undefined, controlType: undefined, environment: undefined, deploymentModel: undefined, lifecycleState: undefined, internetFacing: undefined, dataClassification: undefined, containsPersonalData: undefined, containsLegalData: undefined, containsCreditCardData: undefined, page: 1 })}
        onPageChange={(page) => navigate({ page })}
        onPageSizeChange={(pageSize) => navigate({ page: 1, pageSize: pageSize as AdministrationQuery['pageSize'] })}
        onSortingChange={(next) => { const first = next[0]; const fallback = config.defaultSort; const sort = (first && sortableFields.includes(first.id) ? `${first.id}:${first.desc ? 'desc' : 'asc'}` : fallback) as AdministrationQuery['sort']; navigate({ page: 1, sort }); }}
        page={pagination.page}
        pageSize={pagination.pageSize}
        pageSizeOptions={administrationPageSizes}
        renderMobileCard={(record) => <article className="space-y-2"><span className="flex flex-wrap items-center gap-2"><RecordLink className="inline-flex min-h-11 items-center" href={config.detailPath(record.documentId)}>{mobileCardTitle(record)}</RecordLink>{retiredBadge(record)}</span><p className="line-clamp-3 text-sm">{record.description ?? 'Not provided'}</p><p className="text-sm text-muted-foreground">{'framework' in record ? `${record.framework} · ${record.controlType ?? 'Type not provided'}` : 'systemType' in record ? `${record.systemType ?? 'Type not provided'} · ${record.environment ?? 'Environment not provided'} · Internet-facing: ${yesNo(record.internetFacing)}` : 'dataClassification' in record ? `${record.type ?? 'Type not provided'} · ${record.dataClassification ?? 'Classification not provided'} · Personal: ${yesNo(record.containsPersonalData)}` : `${record.applicableControls?.length ?? 0} applicable controls`}</p>{kind === 'information-systems' ? <p className="text-sm text-muted-foreground">{`Owner: ${systemOwnerLabel(record)} · Business criticality: ${systemCriticalityLabel(record)}`}</p> : null}{kind === 'information-assets' ? <p className="text-sm text-muted-foreground">{`Owner: ${assetOwnerLabel(record.owner)} · Classification: ${record.dataClassification ?? 'Not provided'}`}</p> : null}{kind === 'risk-types' && canManage && riskTypeStatus ? riskTypeStatusColumn.cell?.(record.documentId, record) : null}</article>}
        sorting={sorting}
        state={isPending ? 'loading' : resolvedState}
        stateSlots={{
          empty: emptyState(Boolean(query.q || query.framework || query.controlType || query.environment || query.deploymentModel || query.lifecycleState || query.internetFacing || query.dataClassification || query.containsPersonalData || query.containsLegalData || query.containsCreditCardData), config, () => navigate({ q: '', framework: undefined, controlType: undefined, environment: undefined, deploymentModel: undefined, lifecycleState: undefined, internetFacing: undefined, dataClassification: undefined, containsPersonalData: undefined, containsLegalData: undefined, containsCreditCardData: undefined, page: 1 }), canManage),
          error: <ErrorState noun={config.pluralLabel} retry={() => router.refresh()} />,
          // Unreached: a permission state returns the headed denial above, before this table renders.
          permission: <AdministrationAccessDenied kind={kind} />,
        }}
        totalCount={total}
      />
    </div>
  );
}
