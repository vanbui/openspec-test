/*
 * Phase 22 (22-23; D-20, D-25; UI-D13; 22-UI-SPEC §1.2, §8): the shared views page's words, its address and the facts
 * its rows show, zod-free so the server page and the client island share them. Strapi decides every act (22-13); this
 * module only names what the page shows. No value here opens the register: the Admin governs definitions only.
 */

export const SHARED_VIEWS_HEADING = 'Shared views';
export const SHARED_VIEWS_DESCRIPTION = 'Risk register views Security Analysts share with each other. Rename, stop sharing or hand one to a new owner.';
export const SHARED_VIEWS_PATH = '/app/admin/shared-views';

export const SHARED_VIEW_PAGE_SIZES = [10, 25, 50, 100] as const;
export type SharedViewsPageSize = (typeof SHARED_VIEW_PAGE_SIZES)[number];

/** §8's one filter: the views whose owner is inactive or no longer a Security Analyst. */
export const OWNER_FILTER = { id: 'owner', label: 'Owner', value: 'needs a new owner' } as const;

export type SharedViewsQuery = {
  owner?: 'needs-replacing';
  page: number;
  pageSize: SharedViewsPageSize;
};

/** A shared view as the page holds it (SharedViewGovernanceItem): its metadata only, never its definition. */
export type SharedView = {
  id: string;
  viewKey: 'assessment-risks' | 'risk-register';
  name: string;
  owner: {
    documentId: string;
    displayName: string;
    accountStatus: 'active' | 'inactive';
    holdsSecurityAnalyst: boolean;
  };
  ownerNeedsReplacing: boolean;
  sharedAt: string | null;
  updatedAt: string;
};

export type SharedViewsPagination = { page: number; pageSize: number; pageCount: number; total: number };

/* The transfer dialog's words (§8). */
export const NEW_OWNER_LABEL = 'New owner';
export const NEW_OWNER_HINT = 'Only an active Security Analyst can own a shared view.';
export const NOT_AN_ACTIVE_SECURITY_ANALYST = 'Not an active Security Analyst';

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | readonly string[] | undefined): string | undefined {
  return typeof value === 'string' ? value : value?.[0];
}

/** The shared views address (`?owner=needs-replacing&page=&pageSize=`), each value dropped when the read does not take it. */
export function readSharedViewsQuery(params: SearchParams): SharedViewsQuery {
  const query: SharedViewsQuery = { page: 1, pageSize: 25 };
  if (first(params.owner) === 'needs-replacing') query.owner = 'needs-replacing';
  const page = Number(first(params.page));
  if (Number.isInteger(page) && page >= 1 && page <= 1_000_000) query.page = page;
  const pageSize = SHARED_VIEW_PAGE_SIZES.find((size) => String(size) === first(params.pageSize));
  if (pageSize) query.pageSize = pageSize;
  return query;
}

/** The canonical address: the filter when set, then the page and its size. */
export function sharedViewsSearch(query: SharedViewsQuery): string {
  const params = new URLSearchParams();
  if (query.owner) params.set('owner', query.owner);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return params.toString();
}

/** The read's query: Strapi takes `ownerNeedsReplacing` only when the filter is on. */
export function sharedViewsReadQuery(query: SharedViewsQuery): { ownerNeedsReplacing?: 'true'; page: number; pageSize: SharedViewsPageSize } {
  return { ...(query.owner ? { ownerNeedsReplacing: 'true' as const } : {}), page: query.page, pageSize: query.pageSize };
}

/** §8's owner note: `Inactive`, `No longer a Security Analyst`, or none for an active Security Analyst. */
export function ownerNote(owner: SharedView['owner']): 'Inactive' | 'No longer a Security Analyst' | null {
  if (owner.accountStatus === 'inactive') return 'Inactive';
  return owner.holdsSecurityAnalyst ? null : 'No longer a Security Analyst';
}

/* §8's Undo toasts. */
export function renamedMessage(name: string): string {
  return `Renamed the view to “${name}”.`;
}

export function stoppedSharingMessage(name: string, owner: string): string {
  return `Stopped sharing “${name}”. It’s ${owner}’s personal view again.`;
}

export function transferredMessage(name: string, newOwner: string): string {
  return `Transferred “${name}” to ${newOwner}.`;
}

/** The transfer dialog's title. */
export function transferTitle(name: string): string {
  return `Transfer “${name}”`;
}

/** The view with its owner replaced, as the row shows it while the transfer is sent. */
export function withOwner(view: SharedView, owner: { documentId: string; displayName: string }): SharedView {
  return {
    ...view,
    owner: { documentId: owner.documentId, displayName: owner.displayName, accountStatus: 'active', holdsSecurityAnalyst: true },
    ownerNeedsReplacing: false,
  };
}
