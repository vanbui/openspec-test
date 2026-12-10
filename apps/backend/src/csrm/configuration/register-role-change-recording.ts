import type { Core } from "@strapi/strapi";

import { writeConfigurationChanges, type ConfigurationChangeInput } from "../../api/csrm-configuration-change/services/change-log";
import { APPLICATION_SLUGS } from "../../platform/application-slugs";
import { adminPanelOperator, currentChangeSource } from "./change-source";
import { diffRoleAssignments, type AssignmentRole, type AssignmentState, type RoleAssignmentChange } from "./role-assignments";

/*
 * Phase 22 (22-11; D-08; ADMIN-08; ruling 19; 22-RESEARCH §1; docs/contract-gaps/phase-22-admin-role-and-access-review.md
 * "Role Changes Recorded"): every change to who holds a CSRM role is recorded where the identity records are written.
 * CSRM itself assigns no role (decision 1; 08 D-36): the identity platform does, in the Strapi admin panel, through the
 * seeds, provisioning or SCIM. This always-on document middleware is registered after every other `register()`
 * middleware, so it is the innermost: it runs inside registerIdentityWrites' `withIdentityUserLock` transaction and after
 * its input guards, and its own `strapi.db.transaction` joins that one. Around each write that can change who holds a
 * role it reads the affected users through `strapi.db.query` (never `strapi.documents`, which would re-enter this chain;
 * Pitfall 1), lets the write run, reads them again, and writes one `role-assignment` change row per user whose CSRM roles
 * or status changed, through the change log's one writer, in the same transaction: a rolled-back write leaves no row.
 *
 * - Both sides of the relation: a user's `roles` and a role's `idamboxUsers` (and a role's delete, clone or move to
 *   another Application). The database is diffed, never the relation payload (Pitfall 2), so a full-form update that
 *   changes nothing writes nothing.
 * - CSRM roles only (ruling 19; P22-E1 item 3): roles whose Application slug is `csrm`. lms's and iam's roles, and the
 *   status of a user holding no explicit CSRM role, are never recorded.
 * - The origin: an admin-panel session's operator (`identity-platform`), else `system` with the seed scope's source or
 *   `unattributed` (SCIM, provisioning, scripts and the boot migrations included).
 * - A new user's record names the roles they were created with; the status a new account starts in is not a change of
 *   a role holder's status.
 */

const USER = "api::idambox-user.idambox-user";
const ROLE = "api::role.role";
const SUBJECT_LABEL_MAX_LENGTH = 255;

type DocumentMiddleware = Parameters<Core.Strapi["documents"]["use"]>[0];
type MiddlewareContext = Parameters<DocumentMiddleware>[0];
type Next = Parameters<DocumentMiddleware>[1];
type WriteResult = Awaited<ReturnType<Next>>;
type Row = Record<string, unknown>;
type QueryLayer = {
  findOne: (query: Row) => Promise<Row | null>;
  findMany: (query: Row) => Promise<Row[]>;
};
type WriteParams = { documentId?: unknown; data?: unknown };

const USER_SELECT = ["documentId", "firstName", "lastName", "displayName", "username", "email", "accountStatus"];
const ROLES_POPULATE = { roles: { select: ["documentId", "name"], populate: { application: { select: ["slug"] } } } };

function isRecord(value: unknown): value is Row {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function paramsOf(context: MiddlewareContext): WriteParams {
  return isRecord(context.params) ? context.params as WriteParams : {};
}

function names(data: unknown, keys: readonly string[]): boolean {
  return isRecord(data) && keys.some((key) => key in data);
}

/**
 * The cheap filter in front: a user create or delete, a user update naming `roles` or `accountStatus`, a role delete
 * or clone, a role create or update naming `idamboxUsers` or `application`. Everything else passes through untouched
 * (a rename, `birthright`, the seed's description reconciliation, the `grantsGeneration` backfill).
 */
export function touchesRoleAssignments(context: { uid: string; action: string; params?: unknown }): boolean {
  const data = isRecord(context.params) ? context.params.data : undefined;
  if (context.uid === USER) {
    if (context.action === "create" || context.action === "delete") return true;
    return context.action === "update" && names(data, ["roles", "accountStatus"]);
  }
  if (context.uid === ROLE) {
    if (context.action === "delete" || context.action === "clone") return true;
    return (context.action === "create" || context.action === "update") && names(data, ["idamboxUsers", "application"]);
  }
  return false;
}

function query(strapi: Core.Strapi, uid: string): QueryLayer {
  return (strapi.db.query as unknown as (uid: string) => QueryLayer)(uid);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** The subject's display name: the trimmed first and last name, else the display name, else the username, else the email. */
function displayNameOf(user: Row): string {
  const name = [text(user.firstName), text(user.lastName)].filter((part) => part !== "").join(" ")
    || text(user.displayName) || text(user.username) || text(user.email);
  return name.slice(0, SUBJECT_LABEL_MAX_LENGTH);
}

/** A stored user as 22-02's diff reads it: the CSRM roles only, compared by documentId. */
function assignmentState(user: Row): AssignmentState {
  const roles: AssignmentRole[] = [];
  for (const role of Array.isArray(user.roles) ? user.roles as unknown[] : []) {
    if (!isRecord(role) || typeof role.documentId !== "string") continue;
    const applicationSlug = isRecord(role.application) && typeof role.application.slug === "string" ? role.application.slug : null;
    if (applicationSlug !== APPLICATION_SLUGS.CSRM) continue;
    roles.push({ documentId: role.documentId, name: typeof role.name === "string" ? role.name : "", applicationSlug });
  }
  return {
    userDocumentId: String(user.documentId),
    displayName: displayNameOf(user),
    roles,
    accountStatus: user.accountStatus === "inactive" ? "inactive" : "active",
  };
}

async function readStates(strapi: Core.Strapi, documentIds: readonly string[]): Promise<Map<string, AssignmentState>> {
  const ids = [...new Set(documentIds.filter((id) => typeof id === "string" && id !== ""))];
  if (ids.length === 0) return new Map();
  const users = await query(strapi, USER).findMany({ where: { documentId: { $in: ids } }, select: USER_SELECT, populate: ROLES_POPULATE });
  const states = new Map<string, AssignmentState>();
  for (const user of users) {
    if (typeof user.documentId === "string") states.set(user.documentId, assignmentState(user));
  }
  return states;
}

async function holdersOf(strapi: Core.Strapi, roleDocumentId: string): Promise<string[]> {
  const role = await query(strapi, ROLE).findOne({
    where: { documentId: roleDocumentId },
    select: ["documentId"],
    populate: { idamboxUsers: { select: ["documentId"] } },
  });
  const holders = isRecord(role) && Array.isArray(role.idamboxUsers) ? role.idamboxUsers as unknown[] : [];
  return holders.flatMap((holder) => (isRecord(holder) && typeof holder.documentId === "string" ? [holder.documentId] : []));
}

function documentIdOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId !== "" ? value.documentId : null;
}

/** Who made the change: the admin-panel operator, else the system with its source. */
function changeOrigin(strapi: Core.Strapi): Pick<ConfigurationChangeInput, "origin" | "originDetail"> {
  const operator = adminPanelOperator(strapi);
  if (operator !== null) return { origin: "identity-platform", originDetail: { operator } };
  return { origin: "system", originDetail: { source: currentChangeSource() ?? "unattributed" } };
}

async function recordChanges(strapi: Core.Strapi, changes: readonly RoleAssignmentChange[]): Promise<void> {
  if (changes.length === 0) return;
  const origin = changeOrigin(strapi);
  await writeConfigurationChanges(strapi as never, changes.map((change): ConfigurationChangeInput => ({
    area: "role-assignment",
    subjectType: "user",
    subjectRef: change.userDocumentId,
    subjectLabel: change.displayName,
    action: change.action,
    fields: change.fields,
    ...origin,
  })));
}

/** A user write: the one user before and after; a create starts from no role, a delete ends with none. */
async function recordUserWrite(strapi: Core.Strapi, context: MiddlewareContext, next: Next): Promise<WriteResult> {
  const params = paramsOf(context);
  const documentId = typeof params.documentId === "string" ? params.documentId : null;
  const before = context.action === "create" || documentId === null ? new Map<string, AssignmentState>() : await readStates(strapi, [documentId]);
  const result = await next();
  const subject = context.action === "create" ? documentIdOf(result) : documentId;
  const after = context.action === "delete" || subject === null ? new Map<string, AssignmentState>() : await readStates(strapi, [subject]);
  const previous = context.action === "create"
    ? [...after.values()].map((state) => ({ ...state, roles: [] }))
    : [...before.values()];
  await recordChanges(strapi, diffRoleAssignments(previous, [...after.values()]));
  return result;
}

/**
 * A role write: the role's holders before, the write, then the holders of the role (and of a created or cloned role)
 * after. Only that role's memberships change, so a user who did not hold it before held everything else they hold now.
 */
async function recordRoleWrite(strapi: Core.Strapi, context: MiddlewareContext, next: Next): Promise<WriteResult> {
  const params = paramsOf(context);
  const source = context.action !== "create" && typeof params.documentId === "string" ? params.documentId : null;
  const before = await readStates(strapi, source === null ? [] : await holdersOf(strapi, source));
  const result = await next();
  const targets = new Set<string>();
  if (context.action !== "delete") {
    if (source !== null) targets.add(source);
    const created = context.action === "create" || context.action === "clone" ? documentIdOf(result) : null;
    if (created !== null) targets.add(created);
  }
  const holders: string[] = [...before.keys()];
  for (const target of targets) holders.push(...await holdersOf(strapi, target));
  const after = await readStates(strapi, holders);
  const previous: AssignmentState[] = [...before.values()];
  for (const state of after.values()) {
    if (!before.has(state.userDocumentId)) previous.push({ ...state, roles: state.roles.filter((role) => !targets.has(role.documentId)) });
  }
  await recordChanges(strapi, diffRoleAssignments(previous, [...after.values()]));
  return result;
}

/** D-08: always on, from deployment; registered last in `register()` so it is the innermost document middleware. */
export function registerRoleChangeRecording(strapi: Core.Strapi): void {
  strapi.documents.use(async (context, next) => {
    if (!touchesRoleAssignments(context)) return next();
    return strapi.db.transaction(async () => (context.uid === USER
      ? recordUserWrite(strapi, context, next)
      : recordRoleWrite(strapi, context, next)));
  });
}
