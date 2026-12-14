import assert from "node:assert/strict";
import test, { after } from "node:test";

import { captureSecurityEvents, readExportCsv, readExportWorkbook, type CapturedSecurityEvent } from "./helpers/export-files";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-12; D-07, D-09, D-02; ruling 19, confirmed by the pilot's ruling P22-E1 item 3; ADMIN-08 criterion 1;
 * docs/contract-gaps/phase-22-admin-role-and-access-review.md "Role Holders and Their Export"): the Admin reads who holds
 * each CSRM role, from the identity records, with since when each role is held and the access review notes, which inform
 * and block nothing. Only CSRM roles count: a user who holds only another Application's roles (lms's Parent, iam's
 * service roles) is never listed, counted or exported, and a mixed holder shows only the CSRM roles. Everyone but the
 * Admin is refused. Nothing here assigns or removes a role.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Reply = { status: number; body: Json; text: string; headers: Headers };
type Rows = {
  findOne: (query: Json) => Promise<Json | null>;
  findMany: (query: Json) => Promise<Json[]>;
  create: (query: Json) => Promise<Json>;
};
type Documents = { create: (input: Json) => Promise<Json>; update: (input: Json) => Promise<Json> };
type Backend = { db: { query: (uid: string) => Rows }; documents: (uid: string) => Documents };

const ROLE_HOLDERS = "/api/v1/role_holders";
const USER_UID = "api::idambox-user.idambox-user";
const ROLE_UID = "api::role.role";
const APPLICATION_UID = "api::application.application";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";

let sequence = 0;
function tag(): string {
  sequence += 1;
  return `${process.pid}-${sequence}`;
}

async function send(h: Harness, identity: string | undefined, requestPath: string): Promise<Reply> {
  const response = await h.request({ path: requestPath, ...(identity === undefined ? {} : { identity }) });
  const text = await response.text();
  let body: Json = {};
  try { body = text ? JSON.parse(text) as Json : {}; } catch { body = { unparsed: text }; }
  return { status: response.status, body, text, headers: response.headers };
}

function backendOf(h: Harness): Promise<Backend> {
  return h.withBackendFixture(async (backend) => backend as unknown as Backend);
}

type Person = {
  documentId: string;
  displayName: string;
  username: string;
  email: string;
  accountStatus: string;
  roles: Array<{ key: string; name: string; since: string | null; sinceBefore: string | null }>;
  identityLinked: boolean;
  reviewNotes: Array<{ code: string; roles?: string[] }>;
};
type Summary = { key: string; name: string; description: string; holders: number };
type Page = { roles: Summary[]; people: Person[]; recordingStartedAt: string; total: number };

/** One page of the read as the Admin. */
async function readPage(h: Harness, query: string): Promise<Page> {
  const reply = await send(h, h.identities.admin, `${ROLE_HOLDERS}${query === "" ? "" : `?${query}`}`);
  assert.equal(reply.status, 200, `ROLE_HOLDERS_${query}: ${reply.text.slice(0, 300)}`);
  const data = reply.body.data as Json;
  const pagination = (reply.body.meta as Json).pagination as Json;
  return { roles: data.roles as Summary[], people: data.people as Person[], recordingStartedAt: String(data.recordingStartedAt), total: Number(pagination.total) };
}

/** Every person the read selects for `filters`, page by page, with the summary and the total of the first page. */
async function everyone(h: Harness, filters = ""): Promise<Page> {
  const first = await readPage(h, `${filters === "" ? "" : `${filters}&`}pageSize=100&page=1`);
  const people = [...first.people];
  for (let page = 2; people.length < first.total; page += 1) {
    const next = await readPage(h, `${filters === "" ? "" : `${filters}&`}pageSize=100&page=${page}`);
    assert.ok(next.people.length > 0, "ROLE_HOLDERS_PAGES_END_BEFORE_THE_TOTAL");
    people.push(...next.people);
  }
  assert.equal(people.length, first.total, `ROLE_HOLDERS_TOTAL_EQUALS_THE_ROWS_${filters}`);
  return { ...first, people };
}

const idsOf = (page: Page) => page.people.map((person) => person.documentId);
const personIn = (page: Page, documentId: string) => page.people.find((person) => person.documentId === documentId);

async function roleId(backend: Backend, name: string, slug: string): Promise<{ id: number; documentId: string }> {
  const role = await backend.db.query(ROLE_UID).findOne({ where: { name, application: { slug } }, select: ["id", "documentId"] });
  assert.ok(role, `ROLE_MISSING_${name}`);
  return { id: Number(role.id), documentId: String(role.documentId) };
}

/** Another Application's role, made here when the harness's catalogue has none (the harness seeds CSRM only). */
async function otherApplicationRole(backend: Backend, slug: string, applicationName: string, roleName: string): Promise<string> {
  const existing = await backend.db.query(ROLE_UID).findOne({ where: { name: roleName, application: { slug } }, select: ["documentId"] });
  if (existing) return String(existing.documentId);
  let application = await backend.db.query(APPLICATION_UID).findOne({ where: { slug }, select: ["documentId"] });
  if (!application) application = await backend.documents(APPLICATION_UID).create({ data: { name: applicationName, slug, applicationStatus: "active" } });
  const role = await backend.documents(ROLE_UID).create({ data: { name: roleName, application: application.documentId, birthright: false } });
  return String(role.documentId);
}

/** A person of this test's own, holding the given roles, through the Document Service (so the grant is recorded). */
async function person(backend: Backend, label: string, roles: string[], accountStatus = "active"): Promise<Json> {
  const suffix = tag();
  return backend.documents(USER_UID).create({ data: {
    username: `holders-${label}-${suffix}`, email: `holders-${label}-${suffix}@example.test`,
    displayName: `Holder ${label} ${suffix}`, accountStatus, protected: false, grantsGeneration: 0, roles,
  } });
}

test("by default the Admin reads every holder of an explicit CSRM role with since when, the notes and the summary (D-07, D-09)", async () => {
  const h = await harnessPromise;
  const page = await everyone(h);
  const ids = idsOf(page);
  for (const documentId of [h.users.analyst, h.users.secondAnalyst, h.users.serviceAnalystAgent, h.users.inactiveAnalyst, h.users.admin]) {
    assert.ok(ids.includes(documentId), `DEFAULT_LISTS_${documentId}`);
  }
  for (const documentId of [h.users.owner, h.users.otherRequestor, h.users.riskOwner, h.users.executiveApprover]) {
    assert.equal(ids.includes(documentId), false, `DEFAULT_OMITS_THE_REQUESTOR_${documentId}`);
  }
  // Every listed person holds at least one explicit CSRM role, each with exactly one of since and sinceBefore.
  for (const entry of page.people) {
    assert.ok(entry.roles.length > 0, `DEFAULT_PERSON_WITHOUT_A_ROLE_${entry.documentId}`);
    for (const role of entry.roles) {
      assert.ok((role.since === null) !== (role.sinceBefore === null), `ONE_OF_SINCE_${entry.documentId}_${role.key}`);
      assert.ok(["admin", "security-analyst", "security-analyst-agent"].includes(role.key), `EXPLICIT_KEY_${role.key}`);
    }
  }
  const bob = personIn(page, h.users.analyst)!;
  assert.deepEqual(bob.roles.map((role) => [role.key, role.name]), [["security-analyst", "Security Analyst"]], "BOB_HOLDS_SECURITY_ANALYST");
  assert.equal(bob.email, h.developmentEmails.bob, "BOB_EMAIL");
  assert.equal(bob.accountStatus, "active", "BOB_STATUS");
  assert.equal(bob.identityLinked, true, "BOB_LINKED");
  assert.deepEqual(bob.reviewNotes, [], "BOB_NO_NOTE");
  const agent = personIn(page, h.users.serviceAnalystAgent)!;
  assert.deepEqual(agent.roles.map((role) => role.name), ["Security Analyst Agent"], "AGENT_ROLE");
  assert.deepEqual(agent.reviewNotes, [{ code: "holds-agent-role" }], "AGENT_NOTE");
  const inactive = personIn(page, h.users.inactiveAnalyst)!;
  assert.equal(inactive.accountStatus, "inactive", "INACTIVE_STATUS");
  assert.deepEqual(inactive.reviewNotes, [{ code: "inactive-with-role", roles: ["Security Analyst"] }], "INACTIVE_NOTE");
  const admin = personIn(page, h.users.admin)!;
  assert.deepEqual(admin.roles.map((role) => [role.key, role.name]), [["admin", "Admin"]], "ADMIN_ROLE");
  // Sorted by display name.
  const names = page.people.map((entry) => entry.displayName);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })), "SORTED_BY_DISPLAY_NAME");
  // The summary: the three explicit roles with their catalogue descriptions, then Requestor only; each count is the total
  // of the read filtered to that role.
  assert.deepEqual(page.roles.map((role) => [role.key, role.name]), [
    ["admin", "Admin"], ["security-analyst", "Security Analyst"], ["security-analyst-agent", "Security Analyst Agent"], ["requestor-only", "Requestor only"],
  ], "SUMMARY_ROWS");
  for (const role of page.roles) {
    assert.ok(typeof role.description === "string", `SUMMARY_DESCRIPTION_${role.key}`);
    const filtered = await readPage(h, `role=${role.key}&pageSize=10`);
    assert.equal(role.holders, filtered.total, `SUMMARY_COUNT_EQUALS_THE_FILTERED_TOTAL_${role.key}`);
  }
  assert.ok(page.roles[0]!.description.startsWith("Owns CSRM's reference data and configuration"), "ADMIN_DESCRIPTION_FROM_THE_CATALOGUE");
});

test("Requestor only lists the active users with no explicit role, Jane and Other among them, with no role and no note", async () => {
  const h = await harnessPromise;
  const page = await everyone(h, "role=requestor-only");
  const ids = idsOf(page);
  for (const documentId of [h.users.owner, h.users.otherRequestor, h.users.riskOwner]) assert.ok(ids.includes(documentId), `REQUESTOR_ONLY_LISTS_${documentId}`);
  for (const documentId of [h.users.analyst, h.users.admin, h.users.inactiveAnalyst, h.users.serviceAnalystAgent]) {
    assert.equal(ids.includes(documentId), false, `REQUESTOR_ONLY_OMITS_${documentId}`);
  }
  for (const entry of page.people) {
    assert.deepEqual(entry.roles, [], `REQUESTOR_ONLY_HAS_NO_EXPLICIT_ROLE_${entry.documentId}`);
    assert.equal(entry.accountStatus, "active", `REQUESTOR_ONLY_IS_ACTIVE_${entry.documentId}`);
    assert.deepEqual(entry.reviewNotes, [], `REQUESTOR_ONLY_HAS_NO_NOTE_${entry.documentId}`);
  }
  // Status filters narrow; an explicit role filter lists only that role's holders.
  const inactive = await everyone(h, "status=inactive");
  assert.ok(idsOf(inactive).includes(h.users.inactiveAnalyst), "STATUS_INACTIVE_LISTS_THE_INACTIVE_ANALYST");
  assert.ok(inactive.people.every((entry) => entry.accountStatus === "inactive"), "STATUS_INACTIVE_ONLY");
  const agents = await everyone(h, "role=security-analyst-agent");
  assert.ok(agents.people.every((entry) => entry.roles.some((role) => role.key === "security-analyst-agent")), "AGENT_FILTER_ONLY_AGENTS");
  assert.ok(idsOf(agents).includes(h.users.serviceAnalystAgent), "AGENT_FILTER_LISTS_THE_SERVICE_AGENT");
});

test("ruling 19 (P22-E1 item 3): a user holding only lms's Parent or iam's role is in no list, filter or count; a mixed holder shows only CSRM roles", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const before = await everyone(h, "role=all");
  const parent = await otherApplicationRole(backend, "lms", "IdamBox LMS", "Parent");
  const provisioning = await otherApplicationRole(backend, "iam", "IdamBox IAM", "Identity Provisioning");
  const analystRole = await roleId(backend, "Security Analyst", "csrm");
  const requestorRole = await roleId(backend, "Requestor", "csrm");
  const parentOnly = await person(backend, "parent-only", [parent]);
  // iam guards its service roles at the Document Service (only a registered source may hold one), so this holder is
  // written through the query layer, as iam's provisioning leaves it.
  const provisioningRole = await roleId(backend, "Identity Provisioning", "iam");
  assert.equal(provisioningRole.documentId, provisioning, "THE_IAM_ROLE");
  const iamSuffix = tag();
  const iamOnly = await backend.db.query(USER_UID).create({ data: {
    documentId: `holdersiam${process.pid}x${sequence}`, username: `holders-iam-only-${iamSuffix}`, email: `holders-iam-only-${iamSuffix}@example.test`,
    displayName: `Holder iam-only ${iamSuffix}`, accountStatus: "active", protected: false, grantsGeneration: 0, roles: [provisioningRole.id],
  } });
  const requestorAndParent = await person(backend, "requestor-parent", [requestorRole.documentId, parent]);
  const mixed = await person(backend, "mixed", [analystRole.documentId, parent]);

  for (const filters of ["", "role=all", "role=requestor-only", "role=any-explicit", "role=security-analyst", "status=active", "notes=none"]) {
    const page = await everyone(h, filters);
    for (const outsider of [parentOnly, iamOnly, requestorAndParent]) {
      assert.equal(idsOf(page).includes(String(outsider.documentId)), false, `OTHER_APPLICATION_USER_LISTED_${filters}_${outsider.username}`);
    }
  }
  const after = await everyone(h, "role=all");
  // Only the mixed holder joins the whole population, and only Security Analyst's count moves.
  assert.deepEqual(idsOf(after).filter((id) => !idsOf(before).includes(id)), [String(mixed.documentId)], "ONLY_THE_MIXED_HOLDER_JOINS");
  const count = (page: Page, key: string) => page.roles.find((role) => role.key === key)!.holders;
  assert.equal(count(after, "security-analyst"), count(before, "security-analyst") + 1, "SECURITY_ANALYST_COUNT_MOVES_BY_ONE");
  for (const key of ["admin", "security-analyst-agent", "requestor-only"]) assert.equal(count(after, key), count(before, key), `COUNT_UNMOVED_${key}`);
  const shown = personIn(after, String(mixed.documentId))!;
  assert.deepEqual(shown.roles.map((role) => role.name), ["Security Analyst"], "MIXED_HOLDER_SHOWS_ONLY_CSRM_ROLES");
  assert.equal(JSON.stringify(after).includes("Parent"), false, "NO_LMS_ROLE_NAME_IN_THE_READ");
  assert.equal(JSON.stringify(after).includes("Identity Provisioning"), false, "NO_IAM_ROLE_NAME_IN_THE_READ");
});

test("a person given Admin and Security Analyst carries admin-and-security-analyst; the notes filter selects by notes (D-05, D-07)", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const adminRole = await roleId(backend, "Admin", "csrm");
  const analystRole = await roleId(backend, "Security Analyst", "csrm");
  const dual = await person(backend, "dual", [adminRole.documentId, analystRole.documentId]);
  const page = await everyone(h, "role=admin");
  const shown = personIn(page, String(dual.documentId))!;
  assert.ok(shown, "THE_DUAL_HOLDER_IS_AN_ADMIN_HOLDER");
  assert.deepEqual(shown.roles.map((role) => role.key), ["admin", "security-analyst"], "DUAL_ROLES_IN_ORDER");
  assert.deepEqual(shown.reviewNotes, [{ code: "admin-and-security-analyst" }], "DUAL_NOTE");
  // Each role granted through the identity records reads since the row that recorded the grant.
  const rows = await backend.db.query(CHANGE_UID).findMany({ where: { area: "role-assignment", subjectRef: String(dual.documentId) }, orderBy: [{ id: "asc" }] });
  assert.equal(rows.length, 1, "ONE_RECORDED_GRANT");
  const recorded = new Date(String(rows[0]!.createdAt)).toISOString();
  assert.deepEqual(shown.roles.map((role) => [role.since, role.sinceBefore]), [[recorded, null], [recorded, null]], "SINCE_FROM_THE_RECORDED_GRANT");
  const noted = await everyone(h, "notes=any");
  assert.ok(idsOf(noted).includes(String(dual.documentId)), "NOTES_ANY_LISTS_THE_DUAL_HOLDER");
  assert.ok(noted.people.every((entry) => entry.reviewNotes.length > 0), "NOTES_ANY_ONLY_NOTED");
  const quiet = await everyone(h, "notes=none");
  assert.equal(idsOf(quiet).includes(String(dual.documentId)), false, "NOTES_NONE_OMITS_THE_DUAL_HOLDER");
  assert.ok(quiet.people.every((entry) => entry.reviewNotes.length === 0), "NOTES_NONE_ONLY_QUIET");
});

test("a role granted before recording (no role-assignment row) reads sinceBefore, the earliest recorded grant's instant (C-W7)", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const analystRole = await roleId(backend, "Security Analyst", "csrm");
  const suffix = tag();
  // Written through the query layer, as a deployment's existing holder was: no document middleware runs, so no row.
  const seeded = await backend.db.query(USER_UID).create({ data: {
    documentId: `holdersseeded${process.pid}x${sequence}`,
    username: `holders-seeded-${suffix}`, email: `holders-seeded-${suffix}@example.test`, displayName: `Holder seeded ${suffix}`,
    accountStatus: "active", protected: false, grantsGeneration: 0, roles: [analystRole.id],
  } });
  const rows = await backend.db.query(CHANGE_UID).findMany({ where: { area: "role-assignment", subjectRef: String(seeded.documentId) } });
  assert.equal(rows.length, 0, "NO_ROW_FOR_THE_SEEDED_GRANT");
  const [earliest] = await backend.db.query(CHANGE_UID).findMany({ where: { area: "role-assignment" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], limit: 1 });
  assert.ok(earliest, "RECORDING_HAS_STARTED");
  const page = await everyone(h, "role=security-analyst");
  assert.equal(page.recordingStartedAt, new Date(String(earliest.createdAt)).toISOString(), "RECORDING_STARTED_AT_IS_THE_EARLIEST_ROW");
  const shown = personIn(page, String(seeded.documentId))!;
  assert.ok(shown, "THE_SEEDED_HOLDER_IS_LISTED");
  assert.deepEqual(shown.roles, [{ key: "security-analyst", name: "Security Analyst", since: null, sinceBefore: page.recordingStartedAt }], "SINCE_BEFORE_RECORDING");
});

test("the read is paginated and closed: 25 by default, the sizes 10, 25, 50 and 100, and any other parameter or value is 400", async () => {
  const h = await harnessPromise;
  const reply = await send(h, h.identities.admin, ROLE_HOLDERS);
  assert.equal(reply.status, 200, reply.text.slice(0, 300));
  const pagination = (reply.body.meta as Json).pagination as Json;
  assert.equal(pagination.page, 1, "DEFAULT_PAGE");
  assert.equal(pagination.pageSize, 25, "DEFAULT_PAGE_SIZE");
  assert.equal(pagination.pageCount, Math.ceil(Number(pagination.total) / 25), "PAGE_COUNT");
  const ten = await readPage(h, "pageSize=10&page=1");
  assert.ok(ten.people.length <= 10, "PAGE_SIZE_10");
  for (const query of ["pageSize=7", "page=0", "page=x", "role=owner", "status=deleted", "notes=all", "search=bob", "role=admin&role=admin"]) {
    const refused = await send(h, h.identities.admin, `${ROLE_HOLDERS}?${query}`);
    assert.equal(refused.status, 400, `ROLE_HOLDERS_QUERY_REFUSED_${query}: ${refused.status}`);
  }
});

test("every caller but the Admin is refused 403 before anything is read: Bob, Jane, Other, the risk owner and the service agent (D-02, D-07)", async () => {
  const h = await harnessPromise;
  for (const identity of [h.identities.analyst, h.identities.owner, h.identities.otherRequestor, h.identities.riskOwner, h.identities.serviceAnalystAgent, h.identities.secondAnalyst]) {
    const refused = await send(h, identity, ROLE_HOLDERS);
    assert.equal(refused.status, 403, `ROLE_HOLDERS_REFUSED_${identity}: ${refused.status}`);
    assert.equal(refused.text.includes(h.developmentEmails.bob), false, `ROLE_HOLDERS_REFUSAL_DISCLOSES_${identity}`);
    assert.equal(refused.text.includes("recordingStartedAt"), false, `ROLE_HOLDERS_REFUSAL_DISCLOSES_SHAPE_${identity}`);
  }
});

/* ---- 22-12 Task 3 (D-07; decision 12; ruling 19): the role holders export ---- */

const HOLDER_COLUMNS = ["Name", "Username", "Email", "Status", "Roles", "Held since", "Identity link", "Review notes"];
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function exportedWith(h: Harness, query: string): Promise<{ response: Response; bytes: Buffer; events: CapturedSecurityEvent[] }> {
  const capture = await h.withBackendFixture(async (backend) => captureSecurityEvents(backend));
  try {
    const response = await h.request({ path: `${ROLE_HOLDERS}/export?${query}`, identity: h.identities.admin });
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(response.status, 200, `ROLE_HOLDERS_EXPORT_${query}: ${bytes.toString("utf8").slice(0, 300)}`);
    return { response, bytes, events: capture.events().filter(({ event }) => String(event.event ?? "").startsWith("export.")) };
  } finally {
    capture.restore();
  }
}

/** The cells the export writes for a person, as the read serves them. */
function holderRow(person: Person): string[] {
  const day = (instant: string | null) => (instant === null ? "" : instant.slice(0, 10));
  const notes: Record<string, (roles?: string[]) => string> = {
    "admin-and-security-analyst": () => "Holds Admin and Security Analyst",
    "holds-agent-role": () => "Holds the Security Analyst Agent role, which CSRM doesn’t use",
    "inactive-with-role": (roles) => `Inactive, still holds ${(roles ?? []).join(", ")}`,
  };
  return [
    person.displayName, person.username, person.email, person.accountStatus === "active" ? "Active" : "Inactive",
    person.roles.length === 0 ? "Requestor only" : person.roles.map((role) => role.name).join(", "),
    person.roles.map((role) => (role.since !== null ? `${role.name}: since ${day(role.since)}` : `${role.name}: since before ${day(role.sinceBefore)}`)).join("\n"),
    person.identityLinked ? "Linked" : "Not linked",
    person.reviewNotes.map((note) => notes[note.code]!(note.roles)).join("\n"),
  ];
}

test("the Admin exports the people the filters select as a workbook with the About sheet and as a BOM-led CSV, each logged once, never an lms-only user (D-07; decision 12; ruling 19)", async () => {
  const h = await harnessPromise;
  const backend = await backendOf(h);
  const parent = await otherApplicationRole(backend, "lms", "IdamBox LMS", "Parent");
  const parentOnly = await person(backend, "export-parent-only", [parent]);
  const analystRole = await roleId(backend, "Security Analyst", "csrm");
  const adminRole = await roleId(backend, "Admin", "csrm");
  const dual = await person(backend, "export-dual", [adminRole.documentId, analystRole.documentId]);

  const listed = await everyone(h, "role=all");
  const workbook = await exportedWith(h, "format=xlsx&role=all");
  assert.equal(workbook.response.headers.get("content-type"), XLSX_TYPE, "ROLE_HOLDERS_XLSX_TYPE");
  assert.equal(workbook.response.headers.get("x-csrm-row-count"), String(listed.total), "ROLE_HOLDERS_XLSX_ROW_COUNT");
  assert.ok((workbook.response.headers.get("content-disposition") ?? "").includes("filename*=UTF-8''role-holders-"), "ROLE_HOLDERS_FILE_NAME");
  const sheets = await readExportWorkbook(workbook.bytes);
  assert.deepEqual(sheets.map((sheet) => sheet.name), ["Role holders", "About this export"], "ROLE_HOLDERS_SHEETS");
  const [people] = sheets;
  assert.deepEqual(people!.rows[0], HOLDER_COLUMNS, "ROLE_HOLDERS_XLSX_HEADER");
  assert.equal(people!.rows.length, listed.total + 1, "ONE_ROW_PER_PERSON");
  assert.deepEqual(people!.rows.slice(1).map((row) => row.map((cell) => (cell === null ? "" : String(cell)))), listed.people.map(holderRow), "ROLE_HOLDERS_XLSX_ROWS");
  const dualRow = people!.rows.find((row) => row[1] === dual.username)!;
  assert.equal(dualRow[4], "Admin, Security Analyst", "THE_DUAL_HOLDERS_ROLES");
  assert.equal(dualRow[7], "Holds Admin and Security Analyst", "THE_DUAL_HOLDERS_NOTE");
  assert.match(String(dualRow[5]), /^Admin: since \d{4}-\d{2}-\d{2}\nSecurity Analyst: since \d{4}-\d{2}-\d{2}$/, "THE_DUAL_HOLDERS_SINCE");
  assert.equal(JSON.stringify(people!.rows).includes(String(parentOnly.username)), false, "NO_LMS_ONLY_USER_IN_THE_FILE");
  assert.equal(JSON.stringify(people!.rows).includes("Parent"), false, "NO_LMS_ROLE_IN_THE_FILE");
  assert.equal(workbook.events.length, 1, `ROLE_HOLDERS_XLSX_EVENTS: ${JSON.stringify(workbook.events)}`);
  const [{ level, event }] = workbook.events;
  assert.equal(level, "info");
  assert.equal(event.event, "export.completed");
  assert.equal(event.view, "role-holders");
  assert.equal(event.format, "xlsx");
  assert.equal(event.rowCount, listed.total);
  assert.deepEqual(event.actor, { documentId: h.users.admin, displayName: "Admin" });
  assert.deepEqual(event.filters, { role: "all", status: "any" }, "ROLE_HOLDERS_LOGGED_FILTERS");

  // The default (any explicit role) as CSV: the BOM, the header, the same rows as the read under the same filters.
  const defaults = await everyone(h);
  const csv = await exportedWith(h, "format=csv");
  assert.equal(csv.response.headers.get("x-csrm-row-count"), String(defaults.total), "ROLE_HOLDERS_CSV_ROW_COUNT");
  const records = readExportCsv(csv.bytes);
  assert.deepEqual(records[0], HOLDER_COLUMNS, "ROLE_HOLDERS_CSV_HEADER");
  assert.deepEqual(records.slice(1), defaults.people.map(holderRow), "ROLE_HOLDERS_CSV_ROWS");
  assert.equal(csv.events.length, 1, "ROLE_HOLDERS_CSV_EVENTS");
  assert.equal(csv.events[0]!.event.view, "role-holders");
  assert.equal(csv.events[0]!.event.format, "csv");
  assert.deepEqual(csv.events[0]!.event.filters, { role: "any-explicit", status: "any" }, "ROLE_HOLDERS_DEFAULT_FILTERS_LOGGED");

  // Requestor only: the CSRM roles column reads Requestor only, and the notes filter is honoured.
  const requestorOnly = await everyone(h, "role=requestor-only");
  const onlyFile = readExportCsv((await exportedWith(h, "format=csv&role=requestor-only")).bytes);
  assert.deepEqual(onlyFile.slice(1).map((row) => row[0]), requestorOnly.people.map((entry) => entry.displayName), "REQUESTOR_ONLY_PEOPLE");
  assert.ok(onlyFile.slice(1).every((row) => row[4] === "Requestor only" && row[5] === ""), "REQUESTOR_ONLY_CELLS");
  const noted = await everyone(h, "notes=any");
  assert.equal((await exportedWith(h, "format=csv&notes=any")).response.headers.get("x-csrm-row-count"), String(noted.total), "NOTES_FILTER_ROW_COUNT");
});

test("the role holders export refuses a query the read does not take (a page, a bad filter) with 400 and logs the refusal", async () => {
  const h = await harnessPromise;
  for (const query of ["format=csv&page=2", "format=csv&role=parent", "format=pdf", "format=csv&pageSize=25"]) {
    const capture = await h.withBackendFixture(async (backend) => captureSecurityEvents(backend));
    try {
      const refused = await send(h, h.identities.admin, `${ROLE_HOLDERS}/export?${query}`);
      assert.equal(refused.status, 400, `ROLE_HOLDERS_EXPORT_REFUSED_${query}: ${refused.status}`);
      const events = capture.events().filter(({ event }) => String(event.event ?? "").startsWith("export."));
      assert.deepEqual(events.map(({ event }) => [event.event, event.view, event.reason]), [["export.refused", "role-holders", "INVALID_QUERY"]], `ROLE_HOLDERS_EXPORT_REFUSAL_LOGGED_${query}`);
    } finally {
      capture.restore();
    }
  }
});

test("every caller but the Admin is refused 403 at the role holders export before anything is read or logged (D-02, D-07)", async () => {
  const h = await harnessPromise;
  for (const identity of [h.identities.analyst, h.identities.owner, h.identities.otherRequestor, h.identities.riskOwner, h.identities.serviceAnalystAgent]) {
    const capture = await h.withBackendFixture(async (backend) => captureSecurityEvents(backend));
    try {
      const refused = await send(h, identity, `${ROLE_HOLDERS}/export?format=csv`);
      assert.equal(refused.status, 403, `ROLE_HOLDERS_EXPORT_REFUSED_${identity}: ${refused.status}`);
      assert.equal(refused.text.includes("@"), false, `ROLE_HOLDERS_EXPORT_REFUSAL_DISCLOSES_${identity}`);
      assert.deepEqual(capture.events().filter(({ event }) => String(event.event ?? "").startsWith("export.")), [], `ROLE_HOLDERS_EXPORT_REFUSAL_NOT_AN_EXPORT_EVENT_${identity}`);
    } finally {
      capture.restore();
    }
  }
});

/*
 * 22 verification gap 7 (P22-E8; 22-19 truth 2; 22-UI-SPEC §10): a person's role change in the change log leads to that
 * person. The read and its export take a closed `person` filter, one IdamBox User's documentId: the person, when they
 * are in the review and the other filters select them, with the total equal to the rows; nobody otherwise. A reference
 * to no one, or to someone outside the review, reads no row rather than a refusal, so the read never says who exists
 * outside it (ruling 19). Anything but one reference is refused 400, and the read stays the Admin's alone.
 */
test("the person filter reads one person in the review with the total equal to the rows, refuses anything but one reference, and the export takes it too", async () => {
  const h = await harnessPromise;
  const bob = h.users.analyst;
  const jane = h.users.owner;
  const whole = await everyone(h, "role=all");

  const onlyBob = await everyone(h, `role=all&person=${encodeURIComponent(bob)}`);
  assert.deepEqual(idsOf(onlyBob), [bob], "PERSON_READS_THE_PERSON");
  assert.equal(onlyBob.total, 1, "PERSON_TOTAL_EQUALS_THE_ROWS");
  assert.deepEqual(onlyBob.people[0], personIn(whole, bob), "PERSON_ROW_AS_THE_WHOLE_REVIEW_READS_IT");
  assert.deepEqual(onlyBob.roles, whole.roles, "PERSON_LEAVES_THE_SUMMARY_WHOLE");

  // With the other filters: Jane is Requestor only, so she is read among everyone in the review, not under the default.
  assert.deepEqual(idsOf(await everyone(h, `role=all&person=${encodeURIComponent(jane)}`)), [jane], "PERSON_REQUESTOR_ONLY_UNDER_ALL");
  const janeByDefault = await everyone(h, `person=${encodeURIComponent(jane)}`);
  assert.equal(janeByDefault.total, 0, "PERSON_AND_THE_DEFAULT_ROLE_FILTER_COMBINE");
  assert.equal((await everyone(h, `role=all&status=inactive&person=${encodeURIComponent(bob)}`)).total, 0, "PERSON_AND_STATUS_COMBINE");

  // A well-formed reference to nobody reads no row, as a person outside the review does.
  const nobody = await everyone(h, "role=all&person=nobody00000000000000000000");
  assert.deepEqual([nobody.total, nobody.people.length], [0, 0], "PERSON_NOBODY_READS_NO_ROW");

  for (const query of ["person=", "person=bob%20doe", `person=${"a".repeat(65)}`, `person=${bob}&person=${jane}`, "person=bob%2Fdoe", "person[$ne]=x", "person=b%C3%B6b"]) {
    const refused = await send(h, h.identities.admin, `${ROLE_HOLDERS}?role=all&${query}`);
    assert.equal(refused.status, 400, `ROLE_HOLDERS_PERSON_REFUSED_${query}: ${refused.status}`);
    assert.equal((refused.body.error as Json | undefined)?.message, "CSRM role holders query is invalid.", `ROLE_HOLDERS_PERSON_REFUSAL_SHAPE_${query}`);
  }
  for (const identity of [h.identities.analyst, h.identities.owner, h.identities.serviceAnalystAgent]) {
    const refused = await send(h, identity, `${ROLE_HOLDERS}?role=all&person=${encodeURIComponent(bob)}`);
    assert.equal(refused.status, 403, `ROLE_HOLDERS_PERSON_STILL_THE_ADMINS_${identity}: ${refused.status}`);
  }

  // The export: the same one person, the filter logged, and the same refusal.
  const file = await exportedWith(h, `format=csv&role=all&person=${encodeURIComponent(bob)}`);
  assert.equal(file.response.headers.get("x-csrm-row-count"), "1", "PERSON_EXPORT_ROW_COUNT");
  assert.deepEqual(readExportCsv(file.bytes).slice(1), onlyBob.people.map(holderRow), "PERSON_EXPORT_ROWS");
  assert.deepEqual(file.events[0]!.event.filters, { role: "all", status: "any", person: bob }, "PERSON_EXPORT_LOGGED_FILTERS");
  const refusedExport = await send(h, h.identities.admin, `${ROLE_HOLDERS}/export?format=csv&person=bob%20doe`);
  assert.equal(refusedExport.status, 400, "PERSON_EXPORT_REFUSED");
});
