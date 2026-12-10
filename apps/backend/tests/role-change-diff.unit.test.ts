import assert from "node:assert/strict";
import test from "node:test";

import {
  CHANGE_ACTIONS,
  CHANGE_AREAS,
  CHANGE_ORIGINS,
  CHANGE_ROW_PROBLEMS,
  CHANGE_SUBJECT_TYPES,
  CHANGE_SYSTEM_SOURCES,
  CHANGE_VALUE_MAX_LENGTH,
  boundChangeValue,
  buildChangesEnvelope,
  parseChangeRow,
  projectChangedBy,
  readChangeRow,
  type ChangeRowProblem,
} from "../src/csrm/configuration/change-entry";
import {
  ROLE_HOLDER_KEYS,
  ROLE_REVIEW_NOTE_CODES,
  diffRoleAssignments,
  roleReviewNotes,
  type AssignmentRole,
  type AssignmentState,
} from "../src/csrm/configuration/role-assignments";
import { APPLICATION_SLUGS } from "../src/platform/application-slugs";

/*
 * Phase 22 (D-07, D-08, D-12; ruling 19): the role-change diff over csrm roles only, the access review notes and the
 * change log's vocabularies, bounds and closed row parser, proven as pure modules before any schema exists (22-02).
 */

const ADMIN: AssignmentRole = { documentId: "role-admin", name: "Admin", applicationSlug: APPLICATION_SLUGS.CSRM };
const ANALYST: AssignmentRole = { documentId: "role-analyst", name: "Security Analyst", applicationSlug: APPLICATION_SLUGS.CSRM };
const AGENT: AssignmentRole = { documentId: "role-agent", name: "Security Analyst Agent", applicationSlug: APPLICATION_SLUGS.CSRM };
const TUTOR: AssignmentRole = { documentId: "role-tutor", name: "Tutor", applicationSlug: APPLICATION_SLUGS.LMS };
const PROVISIONING: AssignmentRole = { documentId: "role-provisioning", name: "Identity Provisioning", applicationSlug: APPLICATION_SLUGS.IAM };
const UNLINKED: AssignmentRole = { documentId: "role-unlinked", name: "Orphan", applicationSlug: null };

const bob = (roles: AssignmentRole[], accountStatus: AssignmentState["accountStatus"] = "active"): AssignmentState => ({ userDocumentId: "user-bob", displayName: "Bob Analyst", roles, accountStatus });

test("a csrm role gained lists the sorted csrm role names before and after, and no status", () => {
  assert.deepEqual(diffRoleAssignments([bob([ANALYST])], [bob([ADMIN, ANALYST])]), [
    { userDocumentId: "user-bob", displayName: "Bob Analyst", action: "roles-changed", fields: [{ field: "roles", before: ["Security Analyst"], after: ["Admin", "Security Analyst"] }] },
  ]);
  assert.deepEqual(diffRoleAssignments([bob([ADMIN, ANALYST])], [bob([ANALYST])]), [
    { userDocumentId: "user-bob", displayName: "Bob Analyst", action: "roles-changed", fields: [{ field: "roles", before: ["Admin", "Security Analyst"], after: ["Security Analyst"] }] },
  ]);
});

test("the same csrm roles in another order, or a renamed role, is no change", () => {
  assert.deepEqual(diffRoleAssignments([bob([ANALYST, ADMIN])], [bob([ADMIN, ANALYST])]), []);
  assert.deepEqual(diffRoleAssignments([bob([ADMIN])], [bob([{ ...ADMIN, name: "Administrator" }])]), [], "roles compare by documentId");
  assert.deepEqual(diffRoleAssignments([], []), []);
});

test("a status change while holding a csrm role lists only the status", () => {
  assert.deepEqual(diffRoleAssignments([bob([ANALYST], "active")], [bob([ANALYST], "inactive")]), [
    { userDocumentId: "user-bob", displayName: "Bob Analyst", action: "roles-changed", fields: [{ field: "accountStatus", before: "active", after: "inactive" }] },
  ]);
  assert.deepEqual(diffRoleAssignments([bob([ANALYST], "inactive")], [bob([], "active")]), [
    { userDocumentId: "user-bob", displayName: "Bob Analyst", action: "roles-changed", fields: [
      { field: "roles", before: ["Security Analyst"], after: [] },
      { field: "accountStatus", before: "inactive", after: "active" },
    ] },
  ], "a status change counts while the user held a csrm role before");
});

test("a user only before is deleted; a user only after is new", () => {
  assert.deepEqual(diffRoleAssignments([bob([ADMIN, TUTOR])], []), [
    { userDocumentId: "user-bob", displayName: "Bob Analyst", action: "deleted", fields: [
      { field: "roles", before: ["Admin"], after: [] },
      { field: "accountStatus", before: "active", after: "deleted" },
    ] },
  ]);
  assert.deepEqual(diffRoleAssignments([], [bob([AGENT])]), [
    { userDocumentId: "user-bob", displayName: "Bob Analyst", action: "roles-changed", fields: [
      { field: "roles", before: [], after: ["Security Analyst Agent"] },
      { field: "accountStatus", before: "none", after: "active" },
    ] },
  ]);
  assert.deepEqual(diffRoleAssignments([bob([TUTOR])], []), [], "a deleted user with no csrm role records nothing");
  assert.deepEqual(diffRoleAssignments([], [bob([])]), [], "a new user with no csrm role records nothing");
});

test("ruling 19: lms and iam roles never count, and a mixed change records only the csrm names", () => {
  assert.deepEqual(diffRoleAssignments([bob([ANALYST])], [bob([ANALYST, TUTOR])]), [], "an lms role gained");
  assert.deepEqual(diffRoleAssignments([bob([ANALYST, TUTOR])], [bob([ANALYST])]), [], "an lms role lost");
  assert.deepEqual(diffRoleAssignments([bob([ANALYST])], [bob([ANALYST, PROVISIONING])]), [], "the iam role gained");
  assert.deepEqual(diffRoleAssignments([bob([ANALYST, PROVISIONING])], [bob([ANALYST])]), [], "the iam role lost");
  assert.deepEqual(diffRoleAssignments([bob([ANALYST])], [bob([ANALYST, UNLINKED])]), [], "a role with no application");
  assert.deepEqual(diffRoleAssignments([bob([TUTOR], "active")], [bob([TUTOR], "inactive")]), [], "a status change without a csrm role");
  assert.deepEqual(diffRoleAssignments([bob([], "active")], [bob([PROVISIONING], "inactive")]), [], "an iam role and a status change without a csrm role");
  assert.deepEqual(diffRoleAssignments([bob([TUTOR])], [bob([TUTOR, PROVISIONING, ADMIN])]), [
    { userDocumentId: "user-bob", displayName: "Bob Analyst", action: "roles-changed", fields: [{ field: "roles", before: [], after: ["Admin"] }] },
  ], "a change listing lms, iam and csrm roles records only the csrm name");
});

test("several users: one change per changed user, in the order read", () => {
  const ana = (roles: AssignmentRole[]): AssignmentState => ({ userDocumentId: "user-ana", displayName: "Ana Admin", roles, accountStatus: "active" });
  const cam = (roles: AssignmentRole[]): AssignmentState => ({ userDocumentId: "user-cam", displayName: "Cam Tutor", roles, accountStatus: "active" });
  const changes = diffRoleAssignments([ana([ADMIN]), bob([ANALYST]), cam([TUTOR])], [bob([]), ana([ADMIN]), cam([]) ]);
  assert.deepEqual(changes.map((change) => change.userDocumentId), ["user-bob"]);
});

test("the role holder keys and the review notes", () => {
  assert.deepEqual(ROLE_HOLDER_KEYS, { Admin: "admin", "Security Analyst": "security-analyst", "Security Analyst Agent": "security-analyst-agent" });
  assert.deepEqual([...ROLE_REVIEW_NOTE_CODES], ["admin-and-security-analyst", "holds-agent-role", "inactive-with-role"]);
  assert.deepEqual(roleReviewNotes({ accountStatus: "active", roleNames: ["Security Analyst", "Admin"] }), [{ code: "admin-and-security-analyst" }]);
  assert.deepEqual(roleReviewNotes({ accountStatus: "active", roleNames: ["Security Analyst Agent"] }), [{ code: "holds-agent-role" }]);
  assert.deepEqual(roleReviewNotes({ accountStatus: "inactive", roleNames: ["Security Analyst Agent"] }), [
    { code: "holds-agent-role" },
    { code: "inactive-with-role", roles: ["Security Analyst Agent"] },
  ]);
  assert.deepEqual(roleReviewNotes({ accountStatus: "inactive", roleNames: ["Security Analyst", "Admin", "Requestor"] }), [
    { code: "inactive-with-role", roles: ["Admin", "Security Analyst"] },
  ], "an inactive holder of both is noted inactive, not as an active holder of both");
  assert.deepEqual(roleReviewNotes({ accountStatus: "active", roleNames: ["Admin"] }), []);
  assert.deepEqual(roleReviewNotes({ accountStatus: "active", roleNames: [] }), []);
  assert.deepEqual(roleReviewNotes({ accountStatus: "inactive", roleNames: ["Requestor"] }), [], "the implicit Requestor is no explicit role");
});

test("the change log vocabularies are 22-01's", () => {
  assert.deepEqual([...CHANGE_AREAS], ["configuration", "request-lists", "risk-types", "controls", "information-systems", "information-assets", "shared-views", "role-assignment"]);
  assert.deepEqual([...CHANGE_SUBJECT_TYPES], ["setting", "division", "business-unit", "risk-type", "control", "information-system", "information-asset", "shared-view", "user"]);
  assert.deepEqual([...CHANGE_ACTIONS], ["created", "updated", "renamed", "moved", "retired", "reinstated", "imported", "shared", "unshared", "sharing-restored", "transferred", "roles-changed", "deleted"]);
  assert.deepEqual([...CHANGE_ORIGINS], ["csrm", "identity-platform", "system"]);
  assert.deepEqual([...CHANGE_SYSTEM_SOURCES], ["seed", "unattributed"]);
  assert.equal(CHANGE_VALUE_MAX_LENGTH, 1000);
});

test("change values are bounded to 1,000 characters", () => {
  const long = boundChangeValue("x".repeat(1200));
  assert.equal(long.truncated, true);
  assert.equal(typeof long.value, "string");
  assert.equal((long.value as string).length, 1000);
  assert.ok((long.value as string).endsWith("…"));
  assert.deepEqual(boundChangeValue("x".repeat(1000)), { value: "x".repeat(1000), truncated: false });
  for (const value of [7, true, false, null, "short", ["Admin", "Security Analyst"]]) assert.deepEqual(boundChangeValue(value), { value, truncated: false }, JSON.stringify(value));
  const many = Array.from({ length: 300 }, (_, index) => `Role number ${index}`);
  const bounded = boundChangeValue(many);
  assert.equal(bounded.truncated, true);
  assert.ok(Array.isArray(bounded.value));
  const joined = (bounded.value as string[]).join(", ");
  assert.ok(joined.length <= 1000, `joined ${joined.length}`);
  assert.ok(joined.endsWith("…"));
  assert.deepEqual((bounded.value as string[]).slice(0, 3), many.slice(0, 3));
  const emoji = boundChangeValue(`${"x".repeat(998)}😀😀`);
  assert.equal(emoji.truncated, true);
  assert.ok(!/[\uD800-\uDBFF]…$/.test(emoji.value as string), "never ends on half a surrogate pair");
  assert.deepEqual(buildChangesEnvelope([
    { field: "label", before: "Ops", after: "Operations" },
    { field: "description", before: null, after: "y".repeat(1001) },
  ]), {
    schemaVersion: 1,
    fields: [
      { field: "label", before: "Ops", after: "Operations" },
      { field: "description", before: null, after: `${"y".repeat(999)}…`, truncated: true },
    ],
  });
});

const row = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 12,
  documentId: "change-1",
  createdAt: "2026-12-06T10:15:00.000Z",
  area: "configuration",
  subjectType: "setting",
  subjectRef: "risk-appetite",
  subjectLabel: "Risk appetite",
  action: "updated",
  changes: { schemaVersion: 1, fields: [{ field: "bands.High.reviewIntervalMonths", before: 6, after: 3 }] },
  reason: "The board shortened High reviews.",
  actor: { documentId: "user-ana", displayName: "Ana Admin" },
  actorLabel: "Ana Admin",
  origin: "csrm",
  originDetail: null,
  batchId: null,
  ...overrides,
});

test("a change row parses closed and projects who changed it", () => {
  assert.deepEqual(parseChangeRow(row()), {
    id: "change-1",
    createdAt: "2026-12-06T10:15:00.000Z",
    area: "configuration",
    subjectType: "setting",
    subjectRef: "risk-appetite",
    subjectLabel: "Risk appetite",
    action: "updated",
    fields: [{ field: "bands.High.reviewIntervalMonths", before: 6, after: 3 }],
    reason: "The board shortened High reviews.",
    changedBy: { kind: "person", documentId: "user-ana", displayName: "Ana Admin" },
    batchId: null,
  });
  assert.equal(parseChangeRow(row({ createdAt: new Date("2026-12-06T10:15:00.000Z") }))?.createdAt, "2026-12-06T10:15:00.000Z");
  assert.deepEqual(parseChangeRow(row({ reason: undefined, batchId: "9b2f3c1e-0d4a-4a55-9c1e-1f2a3b4c5d6e" }))?.batchId, "9b2f3c1e-0d4a-4a55-9c1e-1f2a3b4c5d6e");
  assert.equal(parseChangeRow(row({ reason: undefined }))?.reason, null);
  assert.deepEqual(parseChangeRow(row({ changes: { schemaVersion: 1, fields: [{ field: "roles", before: ["Admin"], after: [], truncated: true }] } }))?.fields, [{ field: "roles", before: ["Admin"], after: [], truncated: true }]);

  assert.deepEqual(projectChangedBy(row({ origin: "identity-platform", actor: null, originDetail: { operator: { id: 1, name: "Ida Ops", email: "ida@example.test" } } })), {
    kind: "identity-platform", operator: { id: 1, name: "Ida Ops", email: "ida@example.test" },
  });
  assert.deepEqual(projectChangedBy(row({ origin: "system", actor: null, originDetail: { source: "seed" } })), { kind: "system", source: "seed" });
  assert.deepEqual(projectChangedBy(row({ origin: "system", actor: null, originDetail: { source: "unattributed" } })), { kind: "system", source: "unattributed" });
  assert.deepEqual(projectChangedBy(row()), { kind: "person", documentId: "user-ana", displayName: "Ana Admin" });
  assert.equal(projectChangedBy(row({ origin: "system", actor: null, originDetail: { source: "import" } })), null);
  assert.equal(projectChangedBy(row({ origin: "identity-platform", actor: null, originDetail: null })), null);
  assert.equal(projectChangedBy(row({ actor: null, actorLabel: undefined })), null);
});

test("P22-E1 item 2: a departed actor's change stays readable under the actor label", () => {
  const departed = { kind: "person", documentId: null, displayName: "Ana Admin" };
  assert.deepEqual(projectChangedBy(row({ actor: null })), departed, "the actor link is gone, the label remains");
  assert.deepEqual(projectChangedBy(row({ actor: undefined })), departed, "an unpopulated actor reads as gone");
  assert.deepEqual(
    projectChangedBy(row({ actor: { documentId: "user-ana", displayName: "Ana Renamed" } })),
    { kind: "person", documentId: "user-ana", displayName: "Ana Renamed" },
    "a live actor keeps its live display name over the snapshot",
  );
  for (const actorLabel of [undefined, null, "", "   ", 7]) {
    assert.equal(projectChangedBy(row({ actor: null, actorLabel })), null, `no usable label: ${JSON.stringify(actorLabel)}`);
  }
  assert.deepEqual(parseChangeRow(row({ actor: null }))?.changedBy, departed, "parseChangeRow never drops a departed actor's row");
  const read = readChangeRow(row({ actor: null }));
  assert.equal(read.readable, true);
  assert.deepEqual(read.readable ? read.entry.changedBy : null, departed);
});

test("readChangeRow reads a valid row whole", () => {
  assert.deepEqual(readChangeRow(row()), { readable: true, entry: parseChangeRow(row()) });
  assert.deepEqual(CHANGE_ROW_PROBLEMS, ["id", "createdAt", "area", "subjectType", "action", "origin", "subject", "reason", "batchId", "changes", "changedBy"]);
});

const UNREADABLE: Array<[string, Record<string, unknown>, ChangeRowProblem[]]> = [
  ["an unknown area", row({ area: "billing" }), ["area"]],
  ["an unknown subject type", row({ subjectType: "invoice" }), ["subjectType"]],
  ["an unknown action", row({ action: "archived" }), ["action"]],
  ["an unknown origin", row({ origin: "panel" }), ["origin"]],
  ["a subject reference that is no text", row({ subjectRef: 5 }), ["subject"]],
  ["a subject label that is no text", row({ subjectLabel: null }), ["subject"]],
  ["a reason that is no text", row({ reason: 5 }), ["reason"]],
  ["a batch id that is no text", row({ batchId: 5 }), ["batchId"]],
  ["schemaVersion 2", row({ changes: { schemaVersion: 2, fields: [] } }), ["changes"]],
  ["an extra envelope key", row({ changes: { schemaVersion: 1, fields: [], note: "x" } }), ["changes"]],
  ["fields that are no list", row({ changes: { schemaVersion: 1, fields: {} } }), ["changes"]],
  ["a field with an object value", row({ changes: { schemaVersion: 1, fields: [{ field: "x", before: { a: 1 }, after: null }] } }), ["changes"]],
  ["a field with an extra key", row({ changes: { schemaVersion: 1, fields: [{ field: "x", before: 1, after: 2, note: "y" }] } }), ["changes"]],
  ["a field without a name", row({ changes: { schemaVersion: 1, fields: [{ before: 1, after: 2 }] } }), ["changes"]],
  ["a csrm row with neither its actor nor its actor label", row({ actor: null, actorLabel: undefined }), ["changedBy"]],
  ["no created instant", row({ createdAt: "soon" }), ["createdAt"]],
  ["no document id", row({ documentId: undefined }), ["id"]],
  ["a system row with an unknown source", row({ origin: "system", actor: null, originDetail: { source: "cron" } }), ["changedBy"]],
];

test("P22-E1 item 2: an unreadable row is reported with every problem, never thrown or dropped silently", () => {
  for (const [name, candidate, problems] of UNREADABLE) {
    const read = readChangeRow(candidate);
    assert.equal(read.readable, false, name);
    if (read.readable) continue;
    assert.deepEqual(read.problems, problems, name);
    assert.ok(read.problems.every((problem) => CHANGE_ROW_PROBLEMS.includes(problem)), `${name}: closed problems`);
    assert.equal(read.createdAt, name === "no created instant" ? null : "2026-12-06T10:15:00.000Z", `${name}: createdAt`);
    assert.equal(read.id, name === "no document id" ? null : "change-1", `${name}: id`);
  }
  assert.deepEqual(
    readChangeRow(row({ area: "billing", action: "archived", reason: 5, changes: null, createdAt: new Date("2026-12-06T10:15:00.000Z") })),
    { readable: false, id: "change-1", createdAt: "2026-12-06T10:15:00.000Z", problems: ["area", "action", "reason", "changes"] },
    "every problem is collected, in the closed vocabulary's order",
  );
  for (const candidate of [null, undefined, "row", 42, [], [row()]]) {
    assert.doesNotThrow(() => readChangeRow(candidate), JSON.stringify(candidate));
    const read = readChangeRow(candidate);
    assert.equal(read.readable, false, JSON.stringify(candidate));
    if (!read.readable) {
      assert.equal(read.id, null);
      assert.equal(read.createdAt, null);
      assert.ok(read.problems.length > 0);
      assert.ok(read.problems.every((problem) => CHANGE_ROW_PROBLEMS.includes(problem)));
    }
  }
});

test("parseChangeRow stays a thin wrapper: the entry when readable, null otherwise", () => {
  for (const [name, candidate] of UNREADABLE) assert.equal(parseChangeRow(candidate), null, name);
  assert.equal(parseChangeRow(null), null);
  assert.equal(parseChangeRow("row"), null);
  for (const candidate of [row(), row({ actor: null }), row({ origin: "system", actor: null, originDetail: { source: "seed" } })]) {
    const read = readChangeRow(candidate);
    assert.deepEqual(parseChangeRow(candidate), read.readable ? read.entry : null);
  }
});
