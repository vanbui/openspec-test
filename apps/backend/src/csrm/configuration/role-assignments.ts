import { APPLICATION_SLUGS } from "../../platform/application-slugs";

/*
 * Phase 22 (D-07, D-08; ruling 19, option a; docs/contract-gaps/phase-22-admin-role-and-access-review.md): what counts
 * as a role change and which access review notes a role holder carries, over csrm roles only. The diff filters by the
 * role's application itself, so lms's and iam's roles are never recorded even when a caller passes every role (22-11
 * reads each role's `application.slug` into `applicationSlug`). Roles compare by `documentId`, so a renamed role is no
 * change. No Strapi import.
 */

export type AssignmentRole = { documentId: string; name: string; applicationSlug: string | null };
export type AssignmentAccountStatus = "active" | "inactive" | "deleted";
export type AssignmentState = {
  userDocumentId: string;
  displayName: string;
  roles: AssignmentRole[];
  accountStatus: AssignmentAccountStatus;
};

export type RoleAssignmentField =
  | { field: "roles"; before: string[]; after: string[] }
  | { field: "accountStatus"; before: string; after: string };

export type RoleAssignmentChange = {
  userDocumentId: string;
  displayName: string;
  action: "roles-changed" | "deleted";
  fields: RoleAssignmentField[];
};

/** A user's status before they existed, as the change row records it. */
const NO_STATUS = "none";

function csrmRoles(state: AssignmentState | undefined): Map<string, string> {
  const roles = new Map<string, string>();
  for (const role of state?.roles ?? []) {
    if (role.applicationSlug === APPLICATION_SLUGS.CSRM) roles.set(role.documentId, role.name);
  }
  return roles;
}

function sortedNames(roles: Map<string, string>): string[] {
  return [...new Set(roles.values())].sort();
}

function sameRoleSet(left: Map<string, string>, right: Map<string, string>): boolean {
  if (left.size !== right.size) return false;
  for (const documentId of left.keys()) if (!right.has(documentId)) return false;
  return true;
}

/**
 * One change per user whose set of csrm roles changed, or whose status changed while they held a csrm role before or
 * after, in the order the users were read (before, then users only after). A user missing after is `deleted` (roles
 * to `[]`, status to `deleted`); a user missing before is new (roles from `[]`, status from `none`). Each field is
 * listed only when it changed; `roles` lists csrm role names, sorted.
 */
export function diffRoleAssignments(before: readonly AssignmentState[], after: readonly AssignmentState[]): RoleAssignmentChange[] {
  const beforeById = new Map(before.map((state) => [state.userDocumentId, state] as const));
  const afterById = new Map(after.map((state) => [state.userDocumentId, state] as const));
  const userIds = [...new Set([...beforeById.keys(), ...afterById.keys()])];
  const changes: RoleAssignmentChange[] = [];
  for (const userDocumentId of userIds) {
    const previous = beforeById.get(userDocumentId);
    const next = afterById.get(userDocumentId);
    const rolesBefore = csrmRoles(previous);
    const rolesAfter = csrmRoles(next);
    const statusBefore: string = previous?.accountStatus ?? NO_STATUS;
    const statusAfter: string = next?.accountStatus ?? "deleted";
    const heldCsrmRole = rolesBefore.size > 0 || rolesAfter.size > 0;
    const fields: RoleAssignmentField[] = [];
    if (!sameRoleSet(rolesBefore, rolesAfter)) fields.push({ field: "roles", before: sortedNames(rolesBefore), after: sortedNames(rolesAfter) });
    if (heldCsrmRole && statusBefore !== statusAfter) fields.push({ field: "accountStatus", before: statusBefore, after: statusAfter });
    if (fields.length === 0) continue;
    changes.push({
      userDocumentId,
      displayName: (next ?? previous)?.displayName ?? "",
      action: next === undefined ? "deleted" : "roles-changed",
      fields,
    });
  }
  return changes;
}

/** The explicit csrm roles the role holders read keys (D-07); the Requestor birthright is implicit. */
export const ROLE_HOLDER_KEYS = Object.freeze({
  Admin: "admin",
  "Security Analyst": "security-analyst",
  "Security Analyst Agent": "security-analyst-agent",
} as const);
export type RoleHolderRoleName = keyof typeof ROLE_HOLDER_KEYS;

export const ROLE_REVIEW_NOTE_CODES = Object.freeze(["admin-and-security-analyst", "holds-agent-role", "inactive-with-role"] as const);
export type RoleReviewNoteCode = (typeof ROLE_REVIEW_NOTE_CODES)[number];
export type RoleReviewNote = { code: RoleReviewNoteCode; roles?: string[] };

function isExplicitRole(name: string): name is RoleHolderRoleName {
  return Object.prototype.hasOwnProperty.call(ROLE_HOLDER_KEYS, name);
}

/**
 * The access review notes (D-07), which inform and block nothing, over a user's csrm role names: an active holder of
 * both Admin and Security Analyst (D-05); any holder of the Security Analyst Agent role (D-09); a user not active who
 * still holds an explicit role, with those roles sorted.
 */
export function roleReviewNotes(input: { accountStatus: string; roleNames: readonly string[] }): RoleReviewNote[] {
  const explicit = [...new Set(input.roleNames.filter(isExplicitRole))].sort();
  const active = input.accountStatus === "active";
  const notes: RoleReviewNote[] = [];
  if (active && explicit.includes("Admin") && explicit.includes("Security Analyst")) notes.push({ code: "admin-and-security-analyst" });
  if (explicit.includes("Security Analyst Agent")) notes.push({ code: "holds-agent-role" });
  if (!active && explicit.length > 0) notes.push({ code: "inactive-with-role", roles: explicit });
  return notes;
}
