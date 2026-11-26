import { registeredSourceServiceUserDocumentIds } from "../../iam/identity/source-principal";

/**
 * The automation identity's analyst-shaped role (G-1: never assignable, never a human analyst). Defined here, so the
 * authorisation policy can apply this predicate without a module cycle (this module imports only iam's source-principal
 * read, which imports no CSRM module); csrm-authorization re-exports it.
 */
export const SECURITY_ANALYST_AGENT_ROLE_NAME = "Security Analyst Agent";

/*
 * The one shared "eligible person" predicate (Phase 19.1 CONTEXT D-07, built early in Phase 13): an active IdamBox
 * User who does not hold the Security Analyst Agent role. It is the part every people decision shares, whatever it
 * then adds: Phase 13's `isEligibleAssignee` adds the human Security Analyst role and its grants and "did not raise
 * the request"; Phase 19.1's notification recipients compose it the same way.
 *
 * It reads only the user's own account status and role names, never the auth mode, and fails closed: a user whose
 * status or roles are missing or malformed is not eligible.
 */

export type EligiblePersonUser = {
  /** Server-derived persisted IdentitySource binding, independent of protection and role names. */
  registeredSourceService?: boolean;
  accountStatus?: unknown;
  roles?: ReadonlyArray<{ name?: unknown }> | null;
};

export function isEligiblePerson(user: EligiblePersonUser | null | undefined): boolean {
  if (!user || user.registeredSourceService === true || user.accountStatus !== "active" || !Array.isArray(user.roles)) return false;
  return !user.roles.some((role) => role?.name === SECURITY_ANALYST_AGENT_ROLE_NAME);
}

type EligiblePeopleReader = {
  documents(uid: string): {
    findOne(params: unknown): Promise<unknown>;
    findMany(params: unknown): Promise<unknown[]>;
  };
  /* The one call the literal name match makes on the knex connection (17-REVIEW BA-03). */
  db: { connection: { raw(sql: string, bindings: readonly unknown[]): PromiseLike<unknown> } };
};

const USER = "api::idambox-user.idambox-user";

/*
 * The people search's one read of the IdamBox User table (`idambox_users`, its schema's collectionName; draft and
 * publish off, so every row is the document), as one constant SELECT (17-REVIEW BA-03). The name is matched literally
 * under `ESCAPE '!'` with both sides lower-cased, as `$containsi` does. It is a statement, not a builder chain, because
 * iam's user write guard (`scripts/idambox-user-write-guard.ts`, run by `iam-write-discipline.unit.test.ts`) reads a
 * literal SELECT of that table as a read, and refuses any builder method beyond `select`, `where` and `whereRaw` on it.
 * Its bindings: the account status, the literal pattern and the row bound.
 */
const PEOPLE_BY_NAME_SQL = "SELECT document_id, display_name FROM idambox_users WHERE account_status = ? AND LOWER(display_name) LIKE LOWER(?) ESCAPE '!' ORDER BY display_name ASC LIMIT ?";

/*
 * 18-REVIEW BI-01: the exact-name read of the same table, for a spreadsheet's person cells: the display name equal to
 * the cell, both sides lower-cased, by equality, never a LIKE pattern, so `%`, `_` and a trailing backslash are literal
 * characters on every dialect. One constant SELECT, in the form iam's write guard reads as a read. Its bindings: the
 * account status, the name and the row bound.
 */
const PEOPLE_NAMED_SQL = "SELECT document_id, display_name FROM idambox_users WHERE account_status = ? AND LOWER(display_name) = LOWER(?) ORDER BY display_name ASC LIMIT ?";

/** The rows a raw SELECT answers: an array on SQLite (better-sqlite3), `{ rows }` on PostgreSQL; anything else, none. */
export function selectedRows(result: unknown): Array<Record<string, unknown>> {
  const rows: unknown = Array.isArray(result) ? result
    : typeof result === "object" && result !== null ? (result as { rows?: unknown }).rows : undefined;
  return Array.isArray(rows)
    ? rows.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null && !Array.isArray(row))
    : [];
}

/** The agent-role read's cap: reaching it fails the search closed, so an unread holder can never be returned. */
const AGENT_ROLE_HOLDERS_CAP = 1000;
/** The people search returns at most this many people (D-52); assessment-scope re-exports it beside its parser. */
export const PEOPLE_SEARCH_LIMIT = 20;

export type EligiblePersonSummary = { documentId: string; displayName: string };

/**
 * A contains pattern that matches `term` literally under `ESCAPE '!'`: `!`, `%` and `_` are escaped with `!`, as the
 * review queue's literalContains does (17-REVIEW BA-03), so a wildcard can never widen the search.
 */
export function literalNamePattern(term: string): string {
  return `%${term.replace(/[!%_]/g, "!$&")}%`;
}

/*
 * Phase 17 (D-16, D-52; 17-PLAN-CHECK decision 7, iam's position (1)): the set-level form of isEligiblePerson for the
 * people search. A positive id set and one exclusion, never `$not` over roles, which Strapi applies to joined rows
 * (research Pitfall 4): first the holders of the agent role and iam's registered source services, then the active
 * people whose display name contains the term, without them, by display name, at most 20, as documentId and
 * displayName only. Protected people stay searchable. The name is matched literally (17-REVIEW BA-03): Strapi's
 * `$containsi` binds the term as a LIKE pattern with no escape, so `%` and `_` would be wildcards and `__` would list
 * everyone; the match is PEOPLE_BY_NAME_SQL. The statement over-fetches by the excluded count and the exclusion is
 * applied here, in its display-name order, so 20 eligible people still come back when excluded people match first.
 */
export async function findEligiblePeopleByName(strapi: EligiblePeopleReader, term: string): Promise<EligiblePersonSummary[]> {
  const excluded = await ineligibleActiveIds(strapi);
  const result = await strapi.db.connection.raw(PEOPLE_BY_NAME_SQL, ["active", literalNamePattern(term), PEOPLE_SEARCH_LIMIT + excluded.size]);
  return selectedRows(result)
    .filter((row) => typeof row.document_id === "string" && typeof row.display_name === "string" && !excluded.has(row.document_id))
    .slice(0, PEOPLE_SEARCH_LIMIT)
    .map((row) => ({ documentId: row.document_id as string, displayName: row.display_name as string }));
}

/*
 * The set-level exclusion both reads share: the holders of the agent role and iam's registered source services. The
 * agent-role read fails closed at its cap, so an unread holder can never be returned.
 */
async function ineligibleActiveIds(strapi: EligiblePeopleReader): Promise<Set<string>> {
  const agentHolders = await strapi.documents(USER).findMany({
    filters: { roles: { name: { $eq: SECURITY_ANALYST_AGENT_ROLE_NAME } } },
    fields: ["documentId"],
    limit: AGENT_ROLE_HOLDERS_CAP,
  }) as Array<{ documentId?: unknown }>;
  if (agentHolders.length >= AGENT_ROLE_HOLDERS_CAP) throw new Error("PEOPLE_SEARCH_AGENT_ROLE_CAP");
  const excluded = new Set<string>();
  for (const holder of agentHolders) if (typeof holder.documentId === "string") excluded.add(holder.documentId);
  for (const id of await registeredSourceServiceUserDocumentIds(strapi)) excluded.add(id);
  return excluded;
}

/** The longest display name the exact-name read looks up; a longer cell names no one. */
const EXACT_NAME_MAX_LENGTH = 255;

/*
 * Phase 18 (18-09; D-19, D-23): the eligible people whose display name is exactly each of `names` (trimmed, compared
 * case-insensitively), for a spreadsheet's person cells, as isEligiblePerson admits them: active, without the agent
 * role, never a registered source service. Each name answers at most two people (two means "more than one", which an
 * import never guesses between), keyed by the name lower-cased. The match is PEOPLE_NAMED_SQL's equality (18-REVIEW
 * BI-01: Strapi's `$eqi` is `LOWER(col) LIKE LOWER(?)` with no escape, so it treated `%` and `_` as wildcards), one
 * bounded read per distinct name. It over-fetches by the excluded count and applies the exclusion here, as the people
 * search does, then keeps at most two.
 */
export async function findEligiblePeopleNamed(strapi: EligiblePeopleReader, names: readonly string[]): Promise<Map<string, EligiblePersonSummary[]>> {
  const found = new Map<string, EligiblePersonSummary[]>();
  const wanted = [...new Set(names.map((name) => name.trim()).filter((name) => name !== "" && name.length <= EXACT_NAME_MAX_LENGTH))];
  if (wanted.length === 0) return found;
  const excluded = await ineligibleActiveIds(strapi);
  for (const name of wanted) {
    const key = name.toLocaleLowerCase("en-AU");
    if (found.has(key)) continue;
    const result = await strapi.db.connection.raw(PEOPLE_NAMED_SQL, ["active", name, 2 + excluded.size]);
    found.set(key, selectedRows(result)
      .filter((row) => typeof row.document_id === "string" && typeof row.display_name === "string" && !excluded.has(row.document_id))
      .slice(0, 2)
      .map((row) => ({ documentId: row.document_id as string, displayName: row.display_name as string })));
  }
  return found;
}
