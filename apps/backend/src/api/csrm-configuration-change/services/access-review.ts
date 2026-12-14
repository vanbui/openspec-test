import {
  CHANGE_AREAS,
  CHANGE_SUBJECT_TYPES,
  readChangeRow,
  type ChangeAction,
  type ChangeArea,
  type ChangedBy,
  type ChangeField,
  type ChangeRowProblem,
  type ChangeSubjectType,
  type ChangeSystemSource,
  type ChangeValue,
  type ConfigurationChangeEntry,
} from "../../../csrm/configuration/change-entry";
import { ExportForbiddenError, ExportQueryError } from "../../../csrm/exports/export-errors";
import type { ExportCellValue, ListExportView } from "../../../csrm/exports/export-views";
import { exportViewMeta } from "../../../csrm/exports/export-vocabulary";
import { ROLE_HOLDER_KEYS, roleReviewNotes, type RoleHolderRoleName, type RoleReviewNote } from "../../../csrm/configuration/role-assignments";
import { APPLICATION_SLUGS } from "../../../platform/application-slugs";
import { CONFIGURATION_CHANGE_UID } from "./change-log";

/*
 * Phase 22 (22-12; D-07, D-09, D-12; ruling 19, confirmed by the pilot's ruling P22-E1 item 3;
 * docs/contract-gaps/phase-22-admin-role-and-access-review.md "Role Holders and Their Export"): the access review's reads.
 * They only read: nothing here assigns, removes or changes a role or an account (08 D-36).
 *
 * Role holders cover CSRM roles only. One selection (`roleHolderPopulation`) decides who is in the review, and every read,
 * count and export uses it: a person holding an explicit CSRM role (Admin, Security Analyst, Security Analyst Agent),
 * whatever their status, and an active person whose explicit roles are none or only CSRM's Requestor (the birthright,
 * held implicitly: `Requestor only`). A person holding another Application's role and no explicit CSRM role (lms's
 * Parent, Student or Tutor; iam's service roles) is never listed, counted or exported, because lms holds children's
 * records under consent rules; a person holding both shows only the CSRM roles.
 */

type RecordValue = Record<string, unknown>;

const USER_UID = "api::idambox-user.idambox-user";
const ROLE_UID = "api::role.role";
const REQUESTOR_ROLE_NAME = "Requestor";
/** How many identity records one read of the population takes at a time. */
const POPULATION_BATCH = 500;

export const ACCESS_REVIEW_PAGE_SIZES = Object.freeze([10, 25, 50, 100] as const);
export type AccessReviewPageSize = (typeof ACCESS_REVIEW_PAGE_SIZES)[number];
const DEFAULT_PAGE_SIZE: AccessReviewPageSize = 25;
/** The highest page a read takes (the specification's maximum). */
const ACCESS_REVIEW_PAGE_MAX = 1_000_000;

export const ROLE_HOLDER_ROLE_FILTERS = Object.freeze(["any-explicit", "admin", "security-analyst", "security-analyst-agent", "requestor-only", "all"] as const);
export type RoleHolderRoleFilter = (typeof ROLE_HOLDER_ROLE_FILTERS)[number];
export const ROLE_HOLDER_STATUS_FILTERS = Object.freeze(["any", "active", "inactive"] as const);
export type RoleHolderStatusFilter = (typeof ROLE_HOLDER_STATUS_FILTERS)[number];
export const ROLE_HOLDER_NOTES_FILTERS = Object.freeze(["any", "none"] as const);
export type RoleHolderNotesFilter = (typeof ROLE_HOLDER_NOTES_FILTERS)[number];

/** The explicit CSRM role names in the order the read lists them (D-07). */
const EXPLICIT_ROLE_NAMES = Object.freeze(Object.keys(ROLE_HOLDER_KEYS) as RoleHolderRoleName[]);
export type RoleHolderKey = (typeof ROLE_HOLDER_KEYS)[RoleHolderRoleName];
export const REQUESTOR_ONLY_KEY = "requestor-only";
export const REQUESTOR_ONLY_NAME = "Requestor only";

/** A refused access review query: 400 with a safe message and no reason. */
export class AccessReviewQueryError extends Error {
  readonly status = 400;

  constructor(message: string) {
    super(message);
    this.name = "AccessReviewQueryError";
  }
}

export type AccessReviewStrapi = {
  db: { query: (uid: string) => unknown; connection?: unknown };
  log?: { warn?: (message: string) => void };
};

type QueryRows = {
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  count: (query: RecordValue) => Promise<number>;
};

function rows(strapi: AccessReviewStrapi, uid: string): QueryRows {
  return strapi.db.query(uid) as QueryRows;
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/* ---- The closed query ---- */

function closedQuery(query: unknown, allowed: readonly string[], message: string): RecordValue {
  if (query === undefined || query === null) return {};
  if (!isRecord(query)) throw new AccessReviewQueryError(message);
  for (const key of Object.keys(query)) if (!allowed.includes(key)) throw new AccessReviewQueryError(message);
  return query;
}

function singleText(value: unknown, message: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") throw new AccessReviewQueryError(message);
  return value;
}

function member<T extends string>(values: readonly T[], value: string | undefined, fallback: T | undefined, message: string): T | undefined {
  if (value === undefined) return fallback;
  if (!(values as readonly string[]).includes(value)) throw new AccessReviewQueryError(message);
  return value as T;
}

/** `page` a positive whole number (default 1); `pageSize` 10, 25, 50 or 100 (default 25). */
function pageOf(query: RecordValue, message: string): { page: number; pageSize: AccessReviewPageSize } {
  const page = singleText(query.page, message);
  const pageSize = singleText(query.pageSize, message);
  const pageNumber = page === undefined ? 1 : Number(page);
  if (!/^[1-9][0-9]{0,6}$/.test(page ?? "1") || pageNumber > ACCESS_REVIEW_PAGE_MAX) throw new AccessReviewQueryError(message);
  const size = pageSize === undefined ? DEFAULT_PAGE_SIZE : Number(pageSize);
  if (!(ACCESS_REVIEW_PAGE_SIZES as readonly number[]).includes(size) || (pageSize !== undefined && String(size) !== pageSize)) {
    throw new AccessReviewQueryError(message);
  }
  return { page: pageNumber, pageSize: size as AccessReviewPageSize };
}

export type AccessReviewPagination = { page: number; pageSize: AccessReviewPageSize; pageCount: number; total: number };

function paginationOf(page: number, pageSize: AccessReviewPageSize, total: number): AccessReviewPagination {
  return { page, pageSize, pageCount: Math.ceil(total / pageSize), total };
}

/* ---- Role holders ---- */

const ROLE_HOLDERS_QUERY_INVALID = "CSRM role holders query is invalid.";

export type RoleHolderFilters = { role: RoleHolderRoleFilter; status: RoleHolderStatusFilter; notes?: RoleHolderNotesFilter; person?: string };
export type RoleHoldersQuery = RoleHolderFilters & { page: number; pageSize: AccessReviewPageSize };

/**
 * One IdamBox User's documentId (22 verification gap 7): the change log's user subject, the shape its `changedBy` takes.
 * A reference to nobody, or to someone outside the review, selects no one rather than a refusal, so the read never says
 * who exists outside the review (ruling 19).
 */
const ROLE_HOLDER_PERSON = /^[A-Za-z0-9_-]{1,64}$/;

/** The role holders filters alone (the export's query): `role`, `status`, `notes` and `person`; anything else is refused. */
export function parseRoleHolderFilters(query: unknown, allowed: readonly string[] = ["role", "status", "notes", "person"]): RoleHolderFilters {
  const value = closedQuery(query, allowed, ROLE_HOLDERS_QUERY_INVALID);
  const role = member(ROLE_HOLDER_ROLE_FILTERS, singleText(value.role, ROLE_HOLDERS_QUERY_INVALID), "any-explicit", ROLE_HOLDERS_QUERY_INVALID)!;
  const status = member(ROLE_HOLDER_STATUS_FILTERS, singleText(value.status, ROLE_HOLDERS_QUERY_INVALID), "any", ROLE_HOLDERS_QUERY_INVALID)!;
  const notes = member(ROLE_HOLDER_NOTES_FILTERS, singleText(value.notes, ROLE_HOLDERS_QUERY_INVALID), undefined, ROLE_HOLDERS_QUERY_INVALID);
  const person = singleText(value.person, ROLE_HOLDERS_QUERY_INVALID);
  if (person !== undefined && !ROLE_HOLDER_PERSON.test(person)) throw new AccessReviewQueryError(ROLE_HOLDERS_QUERY_INVALID);
  return { role, status, ...(notes === undefined ? {} : { notes }), ...(person === undefined ? {} : { person }) };
}

/** The role holders read's closed query: the filters, `page` and `pageSize`; any other parameter or value is 400. */
export function parseRoleHoldersQuery(query: unknown): RoleHoldersQuery {
  const value = closedQuery(query, ["role", "status", "notes", "person", "page", "pageSize"], ROLE_HOLDERS_QUERY_INVALID);
  const { page: _page, pageSize: _pageSize, ...filters } = value;
  return { ...parseRoleHolderFilters(filters), ...pageOf(value, ROLE_HOLDERS_QUERY_INVALID) };
}

export type RoleHolderRole = { key: RoleHolderKey; name: RoleHolderRoleName; since: string | null; sinceBefore: string | null };
export type RoleHolderPerson = {
  documentId: string;
  displayName: string;
  username: string;
  email: string;
  accountStatus: "active" | "inactive";
  roles: RoleHolderRole[];
  identityLinked: boolean;
  reviewNotes: RoleReviewNote[];
};
export type RoleHolderRoleSummary = { key: RoleHolderKey | typeof REQUESTOR_ONLY_KEY; name: string; description: string; holders: number };
export type RoleHoldersRead = {
  data: { roles: RoleHolderRoleSummary[]; people: RoleHolderPerson[]; recordingStartedAt: string };
  meta: { pagination: AccessReviewPagination };
};

/** One person in the review, before since-when is read: their explicit CSRM roles, or none (Requestor only). */
export type ReviewedPerson = {
  documentId: string;
  displayName: string;
  username: string;
  email: string;
  accountStatus: "active" | "inactive";
  explicit: RoleHolderRoleName[];
  identityLinked: boolean;
  reviewNotes: RoleReviewNote[];
};

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Who a stored identity record is in the review, or null when they are outside it (ruling 19): their explicit CSRM roles
 * by name, in the read's order. A CSRM role is one whose Application's slug is `csrm`; the Requestor birthright is never
 * explicit. A person with no explicit CSRM role is in the review only while active and holding no other role.
 */
function reviewedPerson(user: RecordValue): ReviewedPerson | null {
  const held = Array.isArray(user.roles) ? (user.roles as unknown[]).filter(isRecord) : [];
  const explicit = new Set<RoleHolderRoleName>();
  let other = false;
  for (const role of held) {
    const application = isRecord(role.application) ? role.application : null;
    const csrm = application?.slug === APPLICATION_SLUGS.CSRM;
    const name = text(role.name);
    if (csrm && (EXPLICIT_ROLE_NAMES as readonly string[]).includes(name)) explicit.add(name as RoleHolderRoleName);
    else if (!(csrm && name === REQUESTOR_ROLE_NAME)) other = true;
  }
  const accountStatus = user.accountStatus === "inactive" ? "inactive" : "active";
  if (explicit.size === 0 && (other || accountStatus !== "active")) return null;
  const names = EXPLICIT_ROLE_NAMES.filter((name) => explicit.has(name));
  return {
    documentId: text(user.documentId),
    displayName: text(user.displayName),
    username: text(user.username),
    email: text(user.email),
    accountStatus,
    explicit: names,
    identityLinked: typeof user.externalSubject === "string" && user.externalSubject !== "",
    reviewNotes: roleReviewNotes({ accountStatus, roleNames: names }),
  };
}

function byDisplayName(left: ReviewedPerson, right: ReviewedPerson): number {
  return left.displayName.localeCompare(right.displayName, "en", { sensitivity: "base" })
    || left.username.localeCompare(right.username, "en")
    || (left.documentId < right.documentId ? -1 : left.documentId > right.documentId ? 1 : 0);
}

/**
 * The one selection every role holders read, count and export uses (ruling 19): every identity record read in batches
 * with its roles and their Application, kept only when it is in the review, sorted by display name.
 */
export async function roleHolderPopulation(strapi: AccessReviewStrapi): Promise<ReviewedPerson[]> {
  const people: ReviewedPerson[] = [];
  for (let offset = 0; ; offset += POPULATION_BATCH) {
    const batch = await rows(strapi, USER_UID).findMany({
      select: ["id", "documentId", "displayName", "username", "email", "accountStatus", "externalSubject"],
      populate: { roles: { select: ["name"], populate: { application: { select: ["slug"] } } } },
      orderBy: [{ id: "asc" }],
      offset,
      limit: POPULATION_BATCH,
    });
    for (const user of batch) {
      const reviewed = reviewedPerson(user);
      if (reviewed !== null && reviewed.documentId !== "") people.push(reviewed);
    }
    if (batch.length < POPULATION_BATCH) break;
  }
  return people.sort(byDisplayName);
}

function roleKeyOf(name: RoleHolderRoleName): RoleHolderKey {
  return ROLE_HOLDER_KEYS[name];
}

/** Whether a person in the review is selected by the filters. */
export function selectedBy(person: ReviewedPerson, filters: RoleHolderFilters): boolean {
  switch (filters.role) {
    case "any-explicit":
      if (person.explicit.length === 0) return false;
      break;
    case "requestor-only":
      if (person.explicit.length !== 0) return false;
      break;
    case "all":
      break;
    default:
      if (!person.explicit.some((name) => roleKeyOf(name) === filters.role)) return false;
  }
  if (filters.status !== "any" && person.accountStatus !== filters.status) return false;
  if (filters.notes === "any" && person.reviewNotes.length === 0) return false;
  if (filters.notes === "none" && person.reviewNotes.length !== 0) return false;
  if (filters.person !== undefined && person.documentId !== filters.person) return false;
  return true;
}

/** The selected people of the review, in display-name order. */
export async function selectRoleHolders(strapi: AccessReviewStrapi, filters: RoleHolderFilters): Promise<ReviewedPerson[]> {
  return (await roleHolderPopulation(strapi)).filter((person) => selectedBy(person, filters));
}

/** The first recorded role assignment's instant, else null: recording starts at deployment (21 D-08's posture). */
async function firstRecordedAssignment(strapi: AccessReviewStrapi): Promise<string | null> {
  const [first] = await rows(strapi, CONFIGURATION_CHANGE_UID).findMany({
    where: { area: "role-assignment" },
    select: ["createdAt"],
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    limit: 1,
  });
  const instant = first === undefined ? null : new Date(first.createdAt as string);
  return instant === null || Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

/**
 * When each listed person's roles were granted: the newest readable `role-assignment` row for that person whose `roles`
 * field gains the role's name, by person and name.
 */
async function recordedGrants(strapi: AccessReviewStrapi, documentIds: readonly string[]): Promise<Map<string, Map<string, string>>> {
  const grants = new Map<string, Map<string, string>>();
  if (documentIds.length === 0) return grants;
  const recorded = await rows(strapi, CONFIGURATION_CHANGE_UID).findMany({
    where: { area: "role-assignment", subjectType: "user", subjectRef: { $in: [...documentIds] } },
    populate: { actor: { select: ["documentId", "displayName"] } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  for (const row of recorded) {
    const read = readChangeRow(row);
    if (!read.readable) continue;
    const field = read.entry.fields.find((entry) => entry.field === "roles");
    if (field === undefined || !Array.isArray(field.after)) continue;
    const before = Array.isArray(field.before) ? field.before : [];
    const byName = grants.get(read.entry.subjectRef) ?? new Map<string, string>();
    for (const name of field.after) if (!before.includes(name)) byName.set(name, read.entry.createdAt);
    grants.set(read.entry.subjectRef, byName);
  }
  return grants;
}

/** The roles' descriptions as the identity records hold them (reconciled from the catalogue), by name. */
async function roleDescriptions(strapi: AccessReviewStrapi): Promise<Map<string, string>> {
  const roles = await rows(strapi, ROLE_UID).findMany({
    where: { application: { slug: APPLICATION_SLUGS.CSRM } },
    select: ["name", "description"],
  });
  return new Map(roles.map((role) => [text(role.name), text(role.description)] as const));
}

/** The per-role summary over the whole review: each explicit role's holders, whatever their status, then Requestor only. */
function roleSummary(population: readonly ReviewedPerson[], descriptions: Map<string, string>): RoleHolderRoleSummary[] {
  return [
    ...EXPLICIT_ROLE_NAMES.map((name) => ({
      key: roleKeyOf(name),
      name,
      description: descriptions.get(name) ?? "",
      holders: population.filter((person) => person.explicit.includes(name)).length,
    })),
    {
      key: REQUESTOR_ONLY_KEY,
      name: REQUESTOR_ONLY_NAME,
      description: descriptions.get(REQUESTOR_ROLE_NAME) ?? "",
      holders: population.filter((person) => person.explicit.length === 0).length,
    },
  ];
}

/** People with each role's since-when: the recorded grant, else `sinceBefore` the instant recording started. */
export async function withHeldSince(
  strapi: AccessReviewStrapi,
  people: readonly ReviewedPerson[],
  recordingStartedAt: string,
): Promise<RoleHolderPerson[]> {
  const grants = await recordedGrants(strapi, people.map((person) => person.documentId));
  return people.map((person) => ({
    documentId: person.documentId,
    displayName: person.displayName,
    username: person.username,
    email: person.email,
    accountStatus: person.accountStatus,
    roles: person.explicit.map((name) => {
      const since = grants.get(person.documentId)?.get(name) ?? null;
      return { key: roleKeyOf(name), name, since, sinceBefore: since === null ? recordingStartedAt : null };
    }),
    identityLinked: person.identityLinked,
    reviewNotes: person.reviewNotes,
  }));
}

/** Where recording started: the first recorded role assignment, else the read's own instant. */
export async function recordingStartedAt(strapi: AccessReviewStrapi, now: Date): Promise<string> {
  return (await firstRecordedAssignment(strapi)) ?? now.toISOString();
}

/**
 * GET /api/v1/role_holders (D-07): the per-role summary over the whole review, and one page of the people the filters
 * select, sorted by display name, each with their explicit CSRM roles and since when, the Keycloak link and the review
 * notes; `meta.pagination.total` is the selected people's count.
 */
export async function listRoleHolders(strapi: AccessReviewStrapi, query: unknown, now: Date = new Date()): Promise<RoleHoldersRead> {
  const parsed = parseRoleHoldersQuery(query);
  const population = await roleHolderPopulation(strapi);
  const selected = population.filter((person) => selectedBy(person, parsed));
  const start = (parsed.page - 1) * parsed.pageSize;
  const startedAt = await recordingStartedAt(strapi, now);
  const people = await withHeldSince(strapi, selected.slice(start, start + parsed.pageSize), startedAt);
  return {
    data: { roles: roleSummary(population, await roleDescriptions(strapi)), people, recordingStartedAt: startedAt },
    meta: { pagination: paginationOf(parsed.page, parsed.pageSize, selected.length) },
  };
}

/* ---- The change log ---- */

const CHANGE_LOG_QUERY_INVALID = "CSRM change log query is invalid.";
const CHANGE_LOG_FILTER_KEYS = Object.freeze(["area", "subject", "subjectType", "subjectRef", "changedBy", "from", "to", "batch"] as const);
/** The longest `subject` search (a label holds at most 255 characters; the search is a fragment of one). */
const CHANGE_LOG_SUBJECT_MAX = 100;
/** The longest `subjectRef` the store holds. */
const CHANGE_LOG_SUBJECT_REF_MAX = 80;
const CHANGE_LOG_TOKEN = /^[A-Za-z0-9_-]{1,64}$/;
const CHANGE_LOG_DAY = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const DAY_MS = 86_400_000;

/** Which subject types name a stored record whose existence the read checks, by content type (a setting always exists). */
const CHANGE_SUBJECT_UIDS: Readonly<Partial<Record<ChangeSubjectType, string>>> = Object.freeze({
  division: "api::csrm-division.csrm-division",
  "business-unit": "api::csrm-business-unit.csrm-business-unit",
  "risk-type": "api::csrm-risk-type.csrm-risk-type",
  control: "api::csrm-control.csrm-control",
  "information-system": "api::csrm-information-system.csrm-information-system",
  "information-asset": "api::csrm-information-asset.csrm-information-asset",
  "shared-view": "api::csrm-saved-view.csrm-saved-view",
  user: USER_UID,
});

export type ChangeLogChangedByFilter = { kind: "person"; documentId: string } | { kind: "identity-platform" } | { kind: "system" };
export type ChangeLogFilters = {
  areas?: ChangeArea[];
  subject?: string;
  subjectType?: ChangeSubjectType;
  subjectRef?: string;
  changedBy?: ChangeLogChangedByFilter;
  from?: string;
  to?: string;
  batch?: string;
};
export type ChangeLogQuery = ChangeLogFilters & { page: number; pageSize: AccessReviewPageSize };

/** A calendar day `YYYY-MM-DD` as its UTC midnight in milliseconds, or the query is refused. */
function dayStart(value: string): number {
  const match = CHANGE_LOG_DAY.exec(value);
  if (match === null) throw new AccessReviewQueryError(CHANGE_LOG_QUERY_INVALID);
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const instant = Date.UTC(year, month - 1, day);
  const date = new Date(instant);
  if (year < 1970 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new AccessReviewQueryError(CHANGE_LOG_QUERY_INVALID);
  }
  return instant;
}

/** `area` once or repeated, each a change area; listed once each, in the vocabulary's order. */
function areasOf(value: unknown): ChangeArea[] | undefined {
  if (value === undefined) return undefined;
  const values = Array.isArray(value) ? value : [value];
  if (values.length === 0 || values.some((entry) => typeof entry !== "string" || !(CHANGE_AREAS as readonly string[]).includes(entry))) {
    throw new AccessReviewQueryError(CHANGE_LOG_QUERY_INVALID);
  }
  return CHANGE_AREAS.filter((area) => values.includes(area));
}

/**
 * The change log filters alone (the export's query), each optional: `area` (repeatable), `subject` (a fragment of the
 * label, any case, 1 to 100 characters), `subjectType` with `subjectRef` (both or neither), `changedBy` (a person's
 * documentId, `identity-platform` or `system`), `from` and `to` (calendar days, UTC, inclusive, `from` not after `to`)
 * and `batch` (an import's batch id). Anything else is refused.
 */
export function parseChangeLogFilters(query: unknown, allowed: readonly string[] = CHANGE_LOG_FILTER_KEYS): ChangeLogFilters {
  const value = closedQuery(query, allowed, CHANGE_LOG_QUERY_INVALID);
  const filters: ChangeLogFilters = {};
  const areas = areasOf(value.area);
  if (areas !== undefined) filters.areas = areas;
  const subject = singleText(value.subject, CHANGE_LOG_QUERY_INVALID);
  if (subject !== undefined) {
    const trimmed = subject.trim();
    if (trimmed === "" || trimmed.length > CHANGE_LOG_SUBJECT_MAX) throw new AccessReviewQueryError(CHANGE_LOG_QUERY_INVALID);
    filters.subject = trimmed;
  }
  const subjectType = member(CHANGE_SUBJECT_TYPES, singleText(value.subjectType, CHANGE_LOG_QUERY_INVALID), undefined, CHANGE_LOG_QUERY_INVALID);
  const subjectRef = singleText(value.subjectRef, CHANGE_LOG_QUERY_INVALID);
  if ((subjectType === undefined) !== (subjectRef === undefined)) throw new AccessReviewQueryError(CHANGE_LOG_QUERY_INVALID);
  if (subjectType !== undefined && subjectRef !== undefined) {
    if (subjectRef === "" || subjectRef.length > CHANGE_LOG_SUBJECT_REF_MAX) throw new AccessReviewQueryError(CHANGE_LOG_QUERY_INVALID);
    filters.subjectType = subjectType;
    filters.subjectRef = subjectRef;
  }
  const changedBy = singleText(value.changedBy, CHANGE_LOG_QUERY_INVALID);
  if (changedBy !== undefined) {
    if (changedBy === "identity-platform" || changedBy === "system") filters.changedBy = { kind: changedBy };
    else if (CHANGE_LOG_TOKEN.test(changedBy)) filters.changedBy = { kind: "person", documentId: changedBy };
    else throw new AccessReviewQueryError(CHANGE_LOG_QUERY_INVALID);
  }
  const from = singleText(value.from, CHANGE_LOG_QUERY_INVALID);
  const to = singleText(value.to, CHANGE_LOG_QUERY_INVALID);
  if (from !== undefined) dayStart(from);
  if (to !== undefined) dayStart(to);
  if (from !== undefined && to !== undefined && dayStart(from) > dayStart(to)) throw new AccessReviewQueryError(CHANGE_LOG_QUERY_INVALID);
  if (from !== undefined) filters.from = from;
  if (to !== undefined) filters.to = to;
  const batch = singleText(value.batch, CHANGE_LOG_QUERY_INVALID);
  if (batch !== undefined) {
    if (!CHANGE_LOG_TOKEN.test(batch)) throw new AccessReviewQueryError(CHANGE_LOG_QUERY_INVALID);
    filters.batch = batch;
  }
  return filters;
}

/** The change log read's closed query: the filters, `page` and `pageSize`; any other parameter or value is 400. */
export function parseConfigurationChangesQuery(query: unknown): ChangeLogQuery {
  const value = closedQuery(query, [...CHANGE_LOG_FILTER_KEYS, "page", "pageSize"], CHANGE_LOG_QUERY_INVALID);
  const { page: _page, pageSize: _pageSize, ...filters } = value;
  return { ...parseChangeLogFilters(filters), ...pageOf(value, CHANGE_LOG_QUERY_INVALID) };
}

/** The change log's table, which the subject filter's literal match reads (the content type's collectionName). */
const CONFIGURATION_CHANGE_TABLE = "csrm_configuration_changes";

type SubjectSubquery = { select: (column: string) => { whereRaw: (sql: string, bindings: readonly string[]) => unknown } };

/**
 * The ids of the rows whose label contains `subject` as typed, in any case (22 review IN-03): Strapi's `$containsi`
 * writes `LIKE` with no escape, so a `%` or `_` in the search would match any characters. This matches them literally
 * under `ESCAPE '!'`, as the other CSRM searches do (`literalContains`), as a subquery the predicate reads with `$in`.
 */
function subjectContains(strapi: AccessReviewStrapi, subject: string): unknown {
  const connection = strapi.db.connection as ((table: string) => SubjectSubquery) | undefined;
  if (typeof connection !== "function") throw new Error("CSRM change log subject filter is unavailable.");
  const pattern = `%${subject.replace(/[!%_]/g, "!$&")}%`;
  return connection(CONFIGURATION_CHANGE_TABLE).select("id").whereRaw("LOWER(subject_label) LIKE LOWER(?) ESCAPE '!'", [pattern]);
}

/**
 * The stored rows the filters select, as one database predicate. Who changed it reads the row's origin: a person's
 * changes are the `csrm` rows still linked to them (a departed person's rows keep only the name recorded with them, so
 * no person filter finds them); `identity-platform` and `system` are those origins. Days bound `createdAt` in UTC. The
 * subject is a fragment of the label matched as typed, `%` and `_` included (`subjectContains`).
 */
export function changeLogWhere(strapi: AccessReviewStrapi, filters: ChangeLogFilters): RecordValue {
  const clauses: RecordValue[] = [];
  if (filters.areas !== undefined) clauses.push({ area: { $in: [...filters.areas] } });
  if (filters.subject !== undefined) clauses.push({ id: { $in: subjectContains(strapi, filters.subject) } });
  if (filters.subjectType !== undefined && filters.subjectRef !== undefined) clauses.push({ subjectType: filters.subjectType, subjectRef: filters.subjectRef });
  if (filters.changedBy !== undefined) {
    clauses.push(filters.changedBy.kind === "person"
      ? { origin: "csrm", actor: { documentId: filters.changedBy.documentId } }
      : { origin: filters.changedBy.kind });
  }
  if (filters.from !== undefined) clauses.push({ createdAt: { $gte: new Date(dayStart(filters.from)) } });
  if (filters.to !== undefined) clauses.push({ createdAt: { $lt: new Date(dayStart(filters.to) + DAY_MS) } });
  if (filters.batch !== undefined) clauses.push({ batchId: filters.batch });
  return clauses.length === 0 ? {} : { $and: clauses };
}

export type ChangeLogEntry = ConfigurationChangeEntry & { subjectExists: boolean };
export type ChangeLogUnreadable = { id: string | null; createdAt: string | null; unreadable: true; problems: ChangeRowProblem[] };
export type ChangeLogItem = ChangeLogEntry | ChangeLogUnreadable;
export type ChangeLogRead = { data: ChangeLogItem[]; meta: { pagination: AccessReviewPagination; unreadable: number } };

/** The change log's order: newest first, then the row's own id (a stable order for rows written in the same instant). */
const CHANGE_LOG_ORDER: RecordValue[] = [{ createdAt: "desc" }, { id: "desc" }];

/** The count of the stored rows the filters select (readable or not: the log hides no row). */
export async function countChangeLog(strapi: AccessReviewStrapi, filters: ChangeLogFilters): Promise<number> {
  return rows(strapi, CONFIGURATION_CHANGE_UID).count({ where: changeLogWhere(strapi, filters) });
}

/** Which of the readable entries' subjects still exist: one read per subject type; a setting always exists. */
async function existingSubjects(strapi: AccessReviewStrapi, entries: readonly ConfigurationChangeEntry[]): Promise<Set<string>> {
  const existing = new Set<string>();
  const byType = new Map<ChangeSubjectType, Set<string>>();
  for (const entry of entries) {
    if (entry.subjectType === "setting") continue;
    const refs = byType.get(entry.subjectType) ?? new Set<string>();
    refs.add(entry.subjectRef);
    byType.set(entry.subjectType, refs);
  }
  for (const [subjectType, refs] of byType) {
    const uid = CHANGE_SUBJECT_UIDS[subjectType];
    if (uid === undefined) continue;
    const found = await rows(strapi, uid).findMany({ where: { documentId: { $in: [...refs] } }, select: ["documentId"] });
    for (const row of found) existing.add(`${subjectType}:${text(row.documentId)}`);
  }
  return existing;
}

/**
 * The stored rows of one slice of the selection, newest first (`createdAt`, then the row's id), each read closed by
 * 22-02's `readChangeRow`: a readable row as its entry with whether its subject still exists, an unreadable one in its
 * place with its problems, logged once (P22-E1 item 2), never dropped.
 */
export async function readChangeLogSlice(strapi: AccessReviewStrapi, filters: ChangeLogFilters, offset: number, limit: number): Promise<ChangeLogItem[]> {
  const stored = await rows(strapi, CONFIGURATION_CHANGE_UID).findMany({
    where: changeLogWhere(strapi, filters),
    populate: { actor: { select: ["documentId", "displayName"] } },
    orderBy: CHANGE_LOG_ORDER,
    offset,
    limit,
  });
  return readChangeLogRows(strapi, stored);
}

/** Stored rows read closed, in their order: each readable one with whether its subject exists, each unreadable one in place. */
async function readChangeLogRows(strapi: AccessReviewStrapi, stored: readonly RecordValue[]): Promise<ChangeLogItem[]> {
  const reads = stored.map((row) => readChangeRow(row));
  const entries = reads.flatMap((read) => (read.readable ? [read.entry] : []));
  const existing = await existingSubjects(strapi, entries);
  return reads.map((read): ChangeLogItem => {
    if (read.readable) {
      const entry = read.entry;
      return { ...entry, subjectExists: entry.subjectType === "setting" || existing.has(`${entry.subjectType}:${entry.subjectRef}`) };
    }
    strapi.log?.warn?.(`CSRM change log row ${read.id ?? "(no id)"} could not be read: ${read.problems.join(", ")}.`);
    return { id: read.id, createdAt: read.createdAt, unreadable: true, problems: read.problems };
  });
}

/**
 * GET /api/v1/configuration_changes (D-12; P22-E1 item 2): one page of every recorded change the filters select, newest
 * first, with who made it, the subject and whether it still exists, the action, each field's before and after and the
 * reason. `meta.pagination.total` counts every selected row, readable or not, so the pages show exactly the total;
 * `meta.unreadable` counts the page's unreadable rows.
 */
export async function listConfigurationChanges(strapi: AccessReviewStrapi, query: unknown): Promise<ChangeLogRead> {
  const parsed = parseConfigurationChangesQuery(query);
  const { page, pageSize, ...filters } = parsed;
  const total = await countChangeLog(strapi, filters);
  const items = await readChangeLogSlice(strapi, filters, (page - 1) * pageSize, pageSize);
  return {
    data: items,
    meta: { pagination: paginationOf(page, pageSize, total), unreadable: items.filter((item) => "unreadable" in item).length },
  };
}

/* ---- The access review exports (decision 12; Phase 19's pipeline and log) ---- */

const NOT_RECORDED = "Not recorded";
const NOT_SET = "Not set";
const COULD_NOT_BE_READ = "Couldn’t be read";
const DELETED_USER_SUFFIX = " (deleted user)";

/** The access review exports' scope: the resolved IdamBox User the policy admitted under the Admin scope. */
function assertAccessReviewScope(state: unknown): void {
  const facts = isRecord(state) && isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  const identity = isRecord(state) && isRecord(state.idamboxUser) ? state.idamboxUser : null;
  if (identity === null || typeof identity.documentId !== "string" || identity.documentId === "" || facts.administrationAccess !== "manage") {
    throw new ExportForbiddenError();
  }
}

/** A refused export query, as the export pipeline logs and answers it (400, `INVALID_QUERY`). */
function exportQuery<T>(parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    if (error instanceof AccessReviewQueryError) throw new ExportQueryError();
    throw error;
  }
}

type ExportRows = readonly Record<string, unknown>[];

/* Role holders: the review notes and filters in the page's words (22-UI-SPEC §9, X-79). */

function reviewNoteText(note: RoleReviewNote): string {
  switch (note.code) {
    case "admin-and-security-analyst":
      return "Holds Admin and Security Analyst";
    case "holds-agent-role":
      return "Holds the Security Analyst Agent role, which CSRM doesn’t use";
    case "inactive-with-role":
      return `Inactive, still holds ${(note.roles ?? []).join(", ")}`;
  }
}

/** A role's since-when as a UTC calendar day: `{role}: since {date}`, or `since before` where the grant predates recording. */
function heldSinceText(role: RoleHolderRole): string {
  return role.since !== null ? `${role.name}: since ${role.since.slice(0, 10)}` : `${role.name}: since before ${(role.sinceBefore ?? "").slice(0, 10)}`;
}

function lines(values: readonly string[]): string | null {
  return values.length === 0 ? null : values.join("\n");
}

export const ROLE_HOLDERS_EXTRACTORS: Readonly<Record<string, (row: RoleHolderPerson) => ExportCellValue>> = Object.freeze({
  name: (row) => row.displayName,
  username: (row) => row.username,
  email: (row) => row.email,
  status: (row) => (row.accountStatus === "active" ? "Active" : "Inactive"),
  roles: (row) => (row.roles.length === 0 ? REQUESTOR_ONLY_NAME : row.roles.map((role) => role.name).join(", ")),
  heldSince: (row) => lines(row.roles.map(heldSinceText)),
  identityLink: (row) => (row.identityLinked ? "Linked" : "Not linked"),
  reviewNotes: (row) => lines(row.reviewNotes.map(reviewNoteText)),
});

const ROLE_FILTER_LABELS: Readonly<Record<RoleHolderRoleFilter, string>> = Object.freeze({
  "any-explicit": "Any explicit role",
  admin: "Admin",
  "security-analyst": "Security Analyst",
  "security-analyst-agent": "Security Analyst Agent",
  "requestor-only": "Requestor only",
  all: "Everyone in the review",
});

/**
 * The role holders export (D-07; decision 12; ruling 19): exactly the people the read's filters select, through the
 * same one selection, in display-name order, under Phase 19's cap; never a person outside the review.
 */
export function roleHoldersExportView(strapi: AccessReviewStrapi): ListExportView<RoleHolderFilters, RoleHolderPerson> {
  const meta = exportViewMeta("role-holders");
  let selected: Map<string, ReviewedPerson> | null = null;
  let startedAt: string | null = null;
  const load = async (filters: RoleHolderFilters) => {
    selected ??= new Map((await selectRoleHolders(strapi, filters)).map((person) => [person.documentId, person] as const));
    return selected;
  };
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope: assertAccessReviewScope,
    parseExportQuery: (query) => exportQuery(() => parseRoleHolderFilters(query)),
    auditQuery: (filters) => ({
      filters: {
        role: filters.role,
        status: filters.status,
        ...(filters.notes === undefined ? {} : { notes: filters.notes }),
        ...(filters.person === undefined ? {} : { person: filters.person }),
      },
      search: null,
      sort: null,
    }),
    async describe(filters) {
      return {
        search: null,
        filters: [
          { label: "Role", value: ROLE_FILTER_LABELS[filters.role] },
          ...(filters.status === "any" ? [] : [{ label: "Status", value: filters.status === "active" ? "Active" : "Inactive" }]),
          ...(filters.notes === undefined ? [] : [{ label: "Review notes", value: filters.notes === "any" ? "Any" : "None" }]),
          // The person by name when the filters select them, else as referenced: no name outside the review (ruling 19).
          ...(filters.person === undefined ? [] : [{ label: "Person", value: (await load(filters)).get(filters.person)?.displayName ?? filters.person }]),
        ],
        sort: null,
      };
    },
    count: async (filters) => (await load(filters)).size,
    selectIds: async (filters, limit) => [...(await load(filters)).keys()].slice(0, limit),
    async hydrate(ids) {
      const people = ids.flatMap((id) => {
        const person = selected?.get(id);
        return person === undefined ? [] : [person];
      });
      startedAt ??= await recordingStartedAt(strapi, new Date());
      return (await withHeldSince(strapi, people, startedAt)) as unknown as ExportRows;
    },
    project: (document) => document as unknown as RoleHolderPerson,
    extractors: ROLE_HOLDERS_EXTRACTORS,
  };
}

/* The change log: areas, actions and origins in the page's words (22-UI-SPEC §10, X-78, the pilot amendment 10). */

const CHANGE_AREA_LABELS: Readonly<Record<ChangeArea, string>> = Object.freeze({
  configuration: "Configuration",
  "request-lists": "Divisions and business units",
  "risk-types": "Risk Types",
  controls: "Controls",
  "information-systems": "Information Systems",
  "information-assets": "Information Assets",
  "shared-views": "Shared views",
  "role-assignment": "Roles",
});

const CHANGE_ACTION_LABELS: Readonly<Record<ChangeAction, string>> = Object.freeze({
  created: "Created",
  updated: "Updated",
  renamed: "Renamed",
  moved: "Moved",
  retired: "Retired",
  reinstated: "Reinstated",
  imported: "Imported",
  shared: "Shared",
  unshared: "Unshared",
  "sharing-restored": "Sharing restored",
  transferred: "Transferred",
  "roles-changed": "Roles changed",
  deleted: "Deleted",
});

const CHANGE_SOURCE_LABELS: Readonly<Record<ChangeSystemSource, string>> = Object.freeze({ seed: "Seed data", unattributed: "Unattributed" });

/** Who made a change: the person (marked a deleted user when gone), `Identity platform · {operator}` or `CSRM · {source}`. */
export function changedByText(changedBy: ChangedBy): string {
  switch (changedBy.kind) {
    case "person":
      return changedBy.documentId === null ? `${changedBy.displayName}${DELETED_USER_SUFFIX}` : changedBy.displayName;
    case "identity-platform":
      return `Identity platform · ${changedBy.operator.name}`;
    case "system":
      return `CSRM · ${CHANGE_SOURCE_LABELS[changedBy.source]}`;
  }
}

function changeValueText(value: ChangeValue): string {
  if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) return NOT_SET;
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

/**
 * One line per field, `{field}: {value}`, every value whole. The field is its raw stored path (`bands.High.reviewIntervalMonths`),
 * not the page's field name: the file is the record as stored, by design (P22-E9).
 */
function fieldLines(fields: readonly ChangeField[], side: "before" | "after"): string | null {
  return lines(fields.map((field) => `${field.field}: ${changeValueText(field[side])}`));
}

function readable(row: ChangeLogItem): ChangeLogEntry | null {
  return "unreadable" in row ? null : row;
}

/**
 * The change log export's cells (P22-E1 item 2): a readable change as the page shows it; an unreadable row in its place
 * with `When` its instant (else `Not recorded`), `Change` `Couldn’t be read` and every other cell `Not recorded`.
 */
export const CHANGE_LOG_EXTRACTORS: Readonly<Record<string, (row: ChangeLogItem) => ExportCellValue>> = Object.freeze({
  when: (row) => row.createdAt ?? NOT_RECORDED,
  changedBy: (row) => {
    const entry = readable(row);
    return entry === null ? NOT_RECORDED : changedByText(entry.changedBy);
  },
  area: (row) => {
    const entry = readable(row);
    return entry === null ? NOT_RECORDED : CHANGE_AREA_LABELS[entry.area];
  },
  subject: (row) => readable(row)?.subjectLabel ?? NOT_RECORDED,
  change: (row) => {
    const entry = readable(row);
    return entry === null ? COULD_NOT_BE_READ : CHANGE_ACTION_LABELS[entry.action];
  },
  before: (row) => {
    const entry = readable(row);
    return entry === null ? NOT_RECORDED : fieldLines(entry.fields, "before");
  },
  after: (row) => {
    const entry = readable(row);
    return entry === null ? NOT_RECORDED : fieldLines(entry.fields, "after");
  },
  reason: (row) => {
    const entry = readable(row);
    return entry === null ? NOT_RECORDED : entry.reason;
  },
  importBatch: (row) => {
    const entry = readable(row);
    return entry === null ? NOT_RECORDED : entry.batchId;
  },
});

/** The change log filters as the log records them: the closed, parsed values; the subject search as the search. */
function changeLogAudit(filters: ChangeLogFilters): { filters: Record<string, string | readonly string[]>; search: string | null; sort: string } {
  const audit: Record<string, string | readonly string[]> = {};
  if (filters.areas !== undefined) audit.area = [...filters.areas];
  if (filters.subjectType !== undefined && filters.subjectRef !== undefined) {
    audit.subjectType = filters.subjectType;
    audit.subjectRef = filters.subjectRef;
  }
  if (filters.changedBy !== undefined) audit.changedBy = filters.changedBy.kind === "person" ? filters.changedBy.documentId : filters.changedBy.kind;
  if (filters.from !== undefined) audit.from = filters.from;
  if (filters.to !== undefined) audit.to = filters.to;
  if (filters.batch !== undefined) audit.batch = filters.batch;
  return { filters: audit, search: filters.subject ?? null, sort: "createdAt:desc" };
}

/** The stored rows of `ids` (the rows' own ids), in the order of `ids`, read as the list reads them. */
async function changeLogRowsById(strapi: AccessReviewStrapi, ids: readonly string[]): Promise<ChangeLogItem[]> {
  if (ids.length === 0) return [];
  const stored = await rows(strapi, CONFIGURATION_CHANGE_UID).findMany({
    where: { id: { $in: ids.map(Number) } },
    populate: { actor: { select: ["documentId", "displayName"] } },
  });
  const byId = new Map(stored.map((row) => [String(row.id), row] as const));
  return readChangeLogRows(strapi, ids.flatMap((id) => {
    const row = byId.get(id);
    return row === undefined ? [] : [row];
  }));
}

/**
 * The change log export (D-12; decision 12; P22-E1 item 2): every stored row the list's filters select, newest first,
 * under Phase 19's cap. Rows are selected by their own id, so an unreadable row (even one without a documentId) is
 * written in its place and counted, and `X-CSRM-Row-Count` equals the list's `meta.pagination.total`.
 */
export function configurationChangesExportView(strapi: AccessReviewStrapi): ListExportView<ChangeLogFilters, ChangeLogItem> {
  const meta = exportViewMeta("change-log");
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope: assertAccessReviewScope,
    parseExportQuery: (query) => exportQuery(() => parseChangeLogFilters(query)),
    auditQuery: (filters) => changeLogAudit(filters),
    async describe(filters) {
      // 22-REVIEW-BACKEND LW-02: the person by name only when they are in the review, else as referenced (ruling 19).
      let person: string | undefined;
      if (filters.changedBy?.kind === "person") {
        const [found] = await rows(strapi, USER_UID).findMany({
          where: { documentId: filters.changedBy.documentId },
          select: ["documentId", "displayName", "username", "email", "accountStatus", "externalSubject"],
          populate: { roles: { select: ["name"], populate: { application: { select: ["slug"] } } } },
          limit: 1,
        });
        const reviewed = found === undefined ? null : reviewedPerson(found);
        person = reviewed?.displayName || filters.changedBy.documentId;
      }
      const changedBy = filters.changedBy === undefined ? undefined
        : filters.changedBy.kind === "person" ? person
          : filters.changedBy.kind === "identity-platform" ? "Identity platform" : "CSRM";
      const chips: Array<readonly [string, string | undefined]> = [
        ["Area", filters.areas?.map((area) => CHANGE_AREA_LABELS[area]).join(", ")],
        ["Subject record", filters.subjectType === undefined ? undefined : `${filters.subjectType} ${filters.subjectRef ?? ""}`],
        ["Changed by", changedBy],
        ["From", filters.from],
        ["To", filters.to],
        ["Import batch", filters.batch],
      ];
      return {
        search: filters.subject ?? null,
        filters: chips.filter((chip): chip is readonly [string, string] => chip[1] !== undefined).map(([label, value]) => ({ label, value })),
        sort: { label: "When", direction: "descending" },
      };
    },
    count: (filters) => countChangeLog(strapi, filters),
    async selectIds(filters, limit) {
      const selected = await rows(strapi, CONFIGURATION_CHANGE_UID).findMany({
        where: changeLogWhere(strapi, filters),
        select: ["id"],
        orderBy: CHANGE_LOG_ORDER,
        limit,
      });
      return selected.map((row) => String(row.id));
    },
    hydrate: async (ids) => (await changeLogRowsById(strapi, ids)) as unknown as ExportRows,
    project: (document) => document as unknown as ChangeLogItem,
    extractors: CHANGE_LOG_EXTRACTORS,
  };
}
