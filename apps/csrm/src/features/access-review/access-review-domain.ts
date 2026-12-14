import { NOT_SET, fieldLabel, fieldValueText, isSettingFieldPath, isSettingKey, type SettingKey } from '../configuration/setting-field-words';
import type { ConfigurationChange, ConfigurationChangeItem, ConfigurationChangeUnreadable } from './access-review-schema';

/*
 * Phase 22 (22-19; D-07, D-12; X-78, X-79; 22-UI-SPEC §9, §10 and pilot amendment 10): the access review's words and
 * address, free of any validation library so the client tables, cards and sheets can read them. The labels match the
 * ones Strapi writes into the change log and role holders exports, so the page and the file read alike.
 */

export const CHANGE_AREAS = ['configuration', 'request-lists', 'risk-types', 'controls', 'information-systems', 'information-assets', 'shared-views', 'role-assignment'] as const;
export const CHANGE_SUBJECT_TYPES = ['setting', 'division', 'business-unit', 'risk-type', 'control', 'information-system', 'information-asset', 'shared-view', 'user'] as const;
export const CHANGE_ACTIONS = ['created', 'updated', 'renamed', 'moved', 'retired', 'reinstated', 'imported', 'shared', 'unshared', 'sharing-restored', 'transferred', 'roles-changed', 'deleted'] as const;
/** 22-02's CHANGE_ROW_PROBLEMS: why a stored change could not be read. */
export const CHANGE_ROW_PROBLEMS = ['id', 'createdAt', 'area', 'subjectType', 'action', 'origin', 'subject', 'reason', 'batchId', 'changes', 'changedBy'] as const;

export type ChangeArea = (typeof CHANGE_AREAS)[number];
export type ChangeSubjectType = (typeof CHANGE_SUBJECT_TYPES)[number];
export type ChangeAction = (typeof CHANGE_ACTIONS)[number];
export type ChangedBy = ConfigurationChange['changedBy'];
export type ChangeField = ConfigurationChange['fields'][number];

export const NOT_RECORDED = 'Not recorded';
export { NOT_SET };
export const COULD_NOT_BE_READ = 'Couldn’t be read';
export const UNREADABLE_SHEET_LINE = 'This change couldn’t be read, so its details aren’t shown.';

export const changeAreaLabels: Readonly<Record<ChangeArea, string>> = {
  configuration: 'Configuration',
  'request-lists': 'Divisions and business units',
  'risk-types': 'Risk Types',
  controls: 'Controls',
  'information-systems': 'Information Systems',
  'information-assets': 'Information Assets',
  'shared-views': 'Shared views',
  'role-assignment': 'Roles',
};

const changeActionLabels: Readonly<Record<ChangeAction, string>> = {
  created: 'Created',
  updated: 'Updated',
  renamed: 'Renamed',
  moved: 'Moved',
  retired: 'Retired',
  reinstated: 'Reinstated',
  imported: 'Imported',
  shared: 'Shared',
  unshared: 'Unshared',
  'sharing-restored': 'Sharing restored',
  transferred: 'Transferred',
  'roles-changed': 'Roles changed',
  deleted: 'Deleted',
};

const systemSourceLabels = { seed: 'Seed data', unattributed: 'Unattributed' } as const;

export function changeAreaLabel(area: ChangeArea): string {
  return changeAreaLabels[area];
}

export function changeActionLabel(action: ChangeAction): string {
  return changeActionLabels[action];
}

/**
 * Who made a change (X-78): the person; `{name} (deleted user)` when their IdamBox User is gone (P22-E1 item 2), always
 * as text; `Identity platform · {operator}`; or `CSRM · {source}`.
 */
export function changedByLabel(changedBy: ChangedBy): string {
  switch (changedBy.kind) {
    case 'person':
      return changedBy.documentId === null ? `${changedBy.displayName} (deleted user)` : changedBy.displayName;
    case 'identity-platform':
      return `Identity platform · ${changedBy.operator.name}`;
    case 'system':
      return `CSRM · ${systemSourceLabels[changedBy.source]}`;
  }
}

/** A row Strapi served in place of a change it could not read (P22-E1 item 2). */
export function isUnreadableChange(item: ConfigurationChangeItem): item is ConfigurationChangeUnreadable {
  return 'unreadable' in item;
}

/** An unreadable change's cells (pilot amendment 10): `When` its instant, `Change` `Couldn’t be read`, every other `Not recorded`. */
export function unreadableChangeCells(item: ConfigurationChangeUnreadable) {
  return {
    when: item.createdAt,
    changedBy: NOT_RECORDED,
    area: NOT_RECORDED,
    subject: NOT_RECORDED,
    change: COULD_NOT_BE_READ,
    before: NOT_RECORDED,
    after: NOT_RECORDED,
    reason: NOT_RECORDED,
  } as const;
}

/** The page note above the table (pilot amendment 10), or null when every change on the page was read. */
export function unreadablePageNote(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? '1 change on this page couldn’t be read and is shown without details.'
    : `${count} changes on this page couldn’t be read and are shown without details.`;
}

/** One value as the log writes it: `Not set` for none, a list joined, `Yes` or `No`. */
export function changeValueText(value: ChangeField['before']): string {
  if (value === null || value === '' || (Array.isArray(value) && value.length === 0)) return NOT_SET;
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

/** Whose fields a change records: a setting's read in the confirmation's words. */
export type ChangeSubject = Pick<ConfigurationChange, 'subjectType' | 'subjectRef'>;

/** The setting whose field this is, when the change is a setting's and the path names one of its fields. */
function settingFieldOf(field: string, subject: ChangeSubject | undefined): SettingKey | null {
  if (subject?.subjectType !== 'setting' || !isSettingKey(subject.subjectRef)) return null;
  return isSettingFieldPath(subject.subjectRef, field) ? subject.subjectRef : null;
}

/**
 * A field's name (22 verification gap 6; SC3; 22-UI-SPEC §6, §14): a setting's field as its confirmation names it
 * (`High: review within`), with the one formatter the confirmation uses; any other field as recorded.
 */
export function changeFieldLabel(field: string, subject?: ChangeSubject): string {
  const key = settingFieldOf(field, subject);
  return key === null ? field : fieldLabel(key, field);
}

/** A field's value on one side: a setting's as its confirmation shows it (`6 months`), any other as the log writes it. */
export function changeFieldValue(field: ChangeField, side: 'before' | 'after', subject?: ChangeSubject): string {
  const key = settingFieldOf(field.field, subject);
  const value = field[side];
  return key === null || Array.isArray(value) ? changeValueText(value) : fieldValueText(key, field.field, value);
}

const CELL_FIELD_LIMIT = 3;

/**
 * A `Before` or `After` cell (X-78): `{field}: {value}` per field up to three, then `and {k} more`; no field reads
 * `Not set`. A setting's fields read in its confirmation's words when the change's subject is given.
 */
export function changeCellLines(fields: readonly ChangeField[], side: 'before' | 'after', subject?: ChangeSubject): string[] {
  if (fields.length === 0) return [NOT_SET];
  const shown = fields.slice(0, CELL_FIELD_LIMIT).map((field) => `${changeFieldLabel(field.field, subject)}: ${changeFieldValue(field, side, subject)}`);
  const more = fields.length - CELL_FIELD_LIMIT;
  return more > 0 ? [...shown, `and ${more} more`] : shown;
}

/** The phone card's count line: `{k} {field|fields} changed`. */
export function fieldCountLine(count: number): string {
  return `${count} ${count === 1 ? 'field' : 'fields'} changed`;
}

const referenceRoutes: Partial<Record<ChangeSubjectType, string>> = {
  'risk-type': 'risk-types',
  control: 'controls',
  'information-system': 'information-systems',
  'information-asset': 'information-assets',
};

/**
 * Where a change's subject lives while it still exists (X-78; 22-UI-SPEC §10): the setting page, the reference record,
 * the divisions page, shared views, or role holders filtered to the person among everyone in the review (22 verification
 * gap 7). Null once the subject is gone, so it reads as text.
 */
export function subjectHref(change: Pick<ConfigurationChange, 'subjectType' | 'subjectRef' | 'subjectExists'>): string | null {
  if (!change.subjectExists) return null;
  switch (change.subjectType) {
    case 'setting':
      return `/app/admin/configuration/${encodeURIComponent(change.subjectRef)}`;
    case 'division':
    case 'business-unit':
      return '/app/admin/divisions';
    case 'shared-view':
      return '/app/admin/shared-views';
    case 'user':
      return `/app/admin/role-holders?${roleHoldersSearch({ role: 'all', status: 'any', person: change.subjectRef, page: 1, pageSize: 25 })}`;
    default:
      return `/app/admin/${referenceRoutes[change.subjectType]}/${encodeURIComponent(change.subjectRef)}`;
  }
}

/* The change log's address (22-UI-SPEC §10: the filters are kept in it). */

export const CHANGE_LOG_PAGE_SIZES = [10, 25, 50, 100] as const;
type ChangeLogPageSize = (typeof CHANGE_LOG_PAGE_SIZES)[number];

export type ChangeLogQuery = {
  area?: ChangeArea;
  subject?: string;
  subjectType?: ChangeSubjectType;
  subjectRef?: string;
  changedBy?: string;
  from?: string;
  to?: string;
  batch?: string;
  page: number;
  pageSize: ChangeLogPageSize;
};

const TOKEN = /^[A-Za-z0-9_-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SUBJECT_MAX = 100;
const SUBJECT_REF_MAX = 80;

type SearchParams = Readonly<Record<string, string | readonly string[] | undefined>>;

function first(value: string | readonly string[] | undefined): string | undefined {
  return typeof value === 'string' ? value : value?.[0];
}

function member<T extends string>(values: readonly T[], value: string | undefined): T | undefined {
  return values.find((candidate) => candidate === value);
}

function validDay(value: string | undefined): string | undefined {
  if (value === undefined || !DAY.test(value)) return undefined;
  return Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? undefined : value;
}

/** The address's filters, each dropped when it is not one the read takes, so a hand-edited address never fails the page. */
export function readChangeLogQuery(params: SearchParams): ChangeLogQuery {
  const query: ChangeLogQuery = { page: 1, pageSize: 25 };
  const area = member(CHANGE_AREAS, first(params.area));
  if (area) query.area = area;
  const subject = first(params.subject)?.trim();
  if (subject && subject.length <= SUBJECT_MAX) query.subject = subject;
  const subjectType = member(CHANGE_SUBJECT_TYPES, first(params.subjectType));
  const subjectRef = first(params.subjectRef);
  if (subjectType && subjectRef && subjectRef.length <= SUBJECT_REF_MAX) {
    query.subjectType = subjectType;
    query.subjectRef = subjectRef;
  }
  const changedBy = first(params.changedBy);
  if (changedBy && TOKEN.test(changedBy)) query.changedBy = changedBy;
  const from = validDay(first(params.from));
  const to = validDay(first(params.to));
  if (from) query.from = from;
  if (to && !(from && from > to)) query.to = to;
  const batch = first(params.batch);
  if (batch && TOKEN.test(batch)) query.batch = batch;
  const page = Number(first(params.page));
  if (Number.isInteger(page) && page >= 1 && page <= 1_000_000) query.page = page;
  const pageSize = member(CHANGE_LOG_PAGE_SIZES.map(String), first(params.pageSize));
  if (pageSize) query.pageSize = Number(pageSize) as ChangeLogPageSize;
  return query;
}

const filterKeys = ['area', 'subject', 'subjectType', 'subjectRef', 'changedBy', 'from', 'to', 'batch'] as const;

/** The query's filters alone: what an export or a cleared address keeps. */
export function changeLogFilters(query: ChangeLogQuery): Omit<ChangeLogQuery, 'page' | 'pageSize'> {
  return Object.fromEntries(filterKeys.flatMap((key) => (query[key] === undefined ? [] : [[key, query[key]]])));
}

export function hasChangeLogFilters(query: ChangeLogQuery): boolean {
  return Object.keys(changeLogFilters(query)).length > 0;
}

/** The canonical change log address: the filters in a fixed order, then the page and its size. */
export function changeLogSearch(query: ChangeLogQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(changeLogFilters(query))) params.set(key, String(value));
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return params.toString();
}

/** `Changed by`'s two origins, as the filter offers them beside the person picker. */
export const CHANGED_BY_ORIGINS = [
  { value: 'identity-platform', label: 'Identity platform' },
  { value: 'system', label: 'CSRM' },
] as const;

/** The filter chips, the person and the subject record named from the page's rows when it holds them. */
/**
 * The names the change log's chips say, read from the rows shown (22 review R LW-02): the person filtered by and the
 * subject record, each where a readable row names them. The page and its export dialog both use it, so their chips agree.
 */
export function changeLogChipNames(changes: readonly ConfigurationChangeItem[], query: Pick<ChangeLogQuery, 'changedBy' | 'subjectType' | 'subjectRef'>): { person?: string; subject?: string } {
  const readableChanges = changes.flatMap((item) => (isUnreadableChange(item) ? [] : [item]));
  const person = readableChanges.find((item) => item.changedBy.kind === 'person' && item.changedBy.documentId === query.changedBy)?.changedBy;
  const subject = readableChanges.find((item) => item.subjectType === query.subjectType && item.subjectRef === query.subjectRef)?.subjectLabel;
  return { ...(person?.kind === 'person' ? { person: person.displayName } : {}), ...(subject ? { subject } : {}) };
}

export function changeLogChips(query: ChangeLogQuery, names: { person?: string; subject?: string } = {}): { id: string; label: string; value: string }[] {
  const chips: { id: string; label: string; value: string }[] = [];
  if (query.area) chips.push({ id: 'area', label: 'Area', value: changeAreaLabel(query.area) });
  if (query.subject) chips.push({ id: 'subject', label: 'Subject', value: query.subject });
  if (query.subjectType && query.subjectRef) chips.push({ id: 'subjectRef', label: 'Subject', value: names.subject ?? query.subjectRef });
  if (query.changedBy) {
    const origin = CHANGED_BY_ORIGINS.find((entry) => entry.value === query.changedBy);
    chips.push({ id: 'changedBy', label: 'Changed by', value: origin?.label ?? names.person ?? query.changedBy });
  }
  if (query.from) chips.push({ id: 'from', label: 'From', value: query.from });
  if (query.to) chips.push({ id: 'to', label: 'To', value: query.to });
  if (query.batch) chips.push({ id: 'batch', label: 'Import batch', value: query.batch });
  return chips;
}

/** The query without one chip's filter (the subject record's chip clears both of its keys), back on page 1. */
export function withoutChangeLogFilter(query: ChangeLogQuery, id: string): ChangeLogQuery {
  const next: ChangeLogQuery = { ...query, page: 1 };
  if (id === 'subjectRef') {
    delete next.subjectType;
    delete next.subjectRef;
  } else delete next[id as (typeof filterKeys)[number]];
  return next;
}

/* The two pages' headings and descriptions (22-UI-SPEC §1.2). */
export const CHANGE_LOG_HEADING = 'Change log';
export const CHANGE_LOG_DESCRIPTION = 'Every change to configuration, lists, reference data, shared views and roles: who made it, when, and the values before and after.';
export const ROLE_HOLDERS_HEADING = 'Role holders';
export const ROLE_HOLDERS_DESCRIPTION = 'Who holds each CSRM role, from the identity records. Roles are assigned in the identity platform, not in CSRM.';

/* Role holders (22-UI-SPEC §9; X-79): the filters, the address, the held-since lines and the review notes. */

/* `all` (22 verification gap 7): everyone in the review, as Strapi's read takes it, so a person's link finds them. */
export const ROLE_FILTERS = ['any-explicit', 'admin', 'security-analyst', 'security-analyst-agent', 'requestor-only', 'all'] as const;
export type RoleFilter = (typeof ROLE_FILTERS)[number];
export const roleFilterLabels: Readonly<Record<RoleFilter, string>> = {
  'any-explicit': 'Any explicit role',
  admin: 'Admin',
  'security-analyst': 'Security Analyst',
  'security-analyst-agent': 'Security Analyst Agent',
  'requestor-only': 'Requestor only',
  all: 'Everyone in the review',
};
export const STATUS_FILTERS = ['any', 'active', 'inactive'] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];
export const statusFilterLabels: Readonly<Record<StatusFilter, string>> = { any: 'Any status', active: 'Active', inactive: 'Inactive' };

export const ROLE_HOLDERS_NOTICE_TITLE = 'Roles are assigned in the identity platform';
export const ROLE_HOLDERS_NOTICE = 'CSRM shows who holds each role and records every change, but can’t assign or remove one. Every active user also holds the Requestor role.';
export const REQUESTOR_ONLY = 'Requestor only';

export type RoleHoldersQuery = {
  role: RoleFilter;
  status: StatusFilter;
  notes?: 'any';
  /** One IdamBox User's documentId (22 verification gap 7): only that person, as Strapi's closed person filter takes it. */
  person?: string;
  page: number;
  pageSize: ChangeLogPageSize;
};

/** The person filter's shape, Strapi's: one documentId. */
const PERSON_REFERENCE = /^[A-Za-z0-9_-]{1,64}$/;

/** The role holders address, each value dropped when the read does not take it. */
export function readRoleHoldersQuery(params: SearchParams): RoleHoldersQuery {
  const query: RoleHoldersQuery = {
    role: member(ROLE_FILTERS, first(params.role)) ?? 'any-explicit',
    status: member(STATUS_FILTERS, first(params.status)) ?? 'any',
    page: 1,
    pageSize: 25,
  };
  if (first(params.notes) === 'any') query.notes = 'any';
  const person = first(params.person);
  if (person !== undefined && PERSON_REFERENCE.test(person)) query.person = person;
  const page = Number(first(params.page));
  if (Number.isInteger(page) && page >= 1 && page <= 1_000_000) query.page = page;
  const pageSize = member(CHANGE_LOG_PAGE_SIZES.map(String), first(params.pageSize));
  if (pageSize) query.pageSize = Number(pageSize) as ChangeLogPageSize;
  return query;
}

/** The query's filters alone, defaults left out: what an export sends. */
export function roleHoldersFilters(query: RoleHoldersQuery): { role?: RoleFilter; status?: StatusFilter; notes?: 'any'; person?: string } {
  return {
    ...(query.role === 'any-explicit' ? {} : { role: query.role }),
    ...(query.status === 'any' ? {} : { status: query.status }),
    ...(query.notes ? { notes: query.notes } : {}),
    ...(query.person ? { person: query.person } : {}),
  };
}

/** The canonical role holders address: the filters that differ from the defaults, then the page and its size. */
export function roleHoldersSearch(query: RoleHoldersQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(roleHoldersFilters(query))) params.set(key, value);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return params.toString();
}

export function hasRoleHoldersFilters(query: RoleHoldersQuery): boolean {
  return Object.keys(roleHoldersFilters(query)).length > 0;
}

/**
 * The filter chips. The person's reads their display name when the read lists them, else the reference as addressed, so
 * a person outside the review is never named (ruling 19).
 */
export function roleHoldersChips(query: RoleHoldersQuery, people: readonly { documentId: string; displayName: string }[] = []): { id: string; label: string; value: string }[] {
  const person = query.person;
  return [
    ...(query.role === 'any-explicit' ? [] : [{ id: 'role', label: 'Role', value: roleFilterLabels[query.role] }]),
    ...(query.status === 'any' ? [] : [{ id: 'status', label: 'Status', value: statusFilterLabels[query.status] }]),
    ...(query.notes ? [{ id: 'notes', label: 'Review notes', value: 'Any' }] : []),
    ...(person ? [{ id: 'person', label: 'Person', value: people.find((entry) => entry.documentId === person)?.displayName ?? person }] : []),
  ];
}

/** `{role}: since {date}`, or `{role}: since before {date}` where the assignment predates recording (X-79). */
export function heldSinceLine(role: { name: string; since: string | null; sinceBefore: string | null }, formatDate: (value: string) => string | null): string {
  return role.since !== null
    ? `${role.name}: since ${formatDate(role.since) ?? role.since}`
    : `${role.name}: since before ${formatDate(role.sinceBefore ?? '') ?? role.sinceBefore ?? ''}`;
}

/** X-79's three review notes. */
export function reviewNoteText(note: { code: 'admin-and-security-analyst' | 'holds-agent-role' | 'inactive-with-role'; roles?: readonly string[] | undefined }): string {
  switch (note.code) {
    case 'admin-and-security-analyst':
      return 'Holds Admin and Security Analyst';
    case 'holds-agent-role':
      return 'Holds the Security Analyst Agent role, which CSRM doesn’t use';
    case 'inactive-with-role':
      return `Inactive, still holds ${listOf(note.roles ?? [])}`;
  }
}

/** `A`, `A and B`, `A, B and C`. */
function listOf(values: readonly string[]): string {
  if (values.length <= 1) return values.join('');
  return `${values.slice(0, -1).join(', ')} and ${values[values.length - 1]}`;
}

/** A role summary's figure link: the people holding that role (X-10). */
export function roleHoldersHref(role: RoleFilter): string {
  return `/app/admin/role-holders?${roleHoldersSearch({ role, status: 'any', page: 1, pageSize: 25 })}`;
}
