import assert from "node:assert/strict";
import test, { after } from "node:test";

import { runWithChangeSource } from "../src/csrm/configuration/change-source";
import { captureSecurityEvents, readExportCsv, readExportWorkbook, type CapturedSecurityEvent } from "./helpers/export-files";
import { startAuthorizationHttpHarness, type AuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 22 (22-12; D-12, D-08, D-02; SC3; ADMIN-07 criterion 4; the pilot's ruling P22-E1 item 2;
 * docs/contract-gaps/phase-22-configuration-and-change-log.md "The Change Log"): the Admin reads every recorded change,
 * newest first, with who made it (a person, the identity platform's operator, or CSRM itself), when, the subject with its
 * label then and whether it still exists, the action, each field's before and after and the reason, filtered by area,
 * subject, who changed it, date and import batch. The change log never hides a row: a departed person's change reads the
 * name recorded with it, and a row that fails the closed vocabulary is served in its place as unreadable and counted, so
 * the total equals the rows the pages show. Only the Admin reads it.
 */
const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

type Json = Record<string, unknown>;
type Harness = AuthorizationHttpHarness;
type Reply = { status: number; body: Json; text: string };
type Rows = {
  findOne: (query: Json) => Promise<Json | null>;
  findMany: (query: Json) => Promise<Json[]>;
  create: (query: Json) => Promise<Json>;
  delete: (query: Json) => Promise<Json | null>;
};
type Documents = { create: (input: Json) => Promise<Json>; update: (input: Json) => Promise<Json>; delete: (input: Json) => Promise<Json> };
type Backend = {
  db: { query: (uid: string) => Rows };
  documents: (uid: string) => Documents;
  requestContext: { run: <T>(context: unknown, work: () => T) => T };
};

const CHANGES = "/api/v1/configuration_changes";
const USER_UID = "api::idambox-user.idambox-user";
const ROLE_UID = "api::role.role";
const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";
const REASON = "Risk Committee 2026-10-01, minute 4.2";
const OPERATOR = Object.freeze({ id: 7, firstname: "Ida", lastname: "Ops", email: "ida.ops@example.test" });
const ADMIN_SESSION = Object.freeze({ state: { auth: { strategy: { name: "admin" } }, user: OPERATOR } });

let sequence = 0;
function tag(): string {
  sequence += 1;
  return `${process.pid}-${sequence}`;
}

async function send(h: Harness, identity: string | undefined, requestPath: string, init?: RequestInit): Promise<Reply> {
  const response = await h.request({ path: requestPath, ...(identity === undefined ? {} : { identity }), ...(init === undefined ? {} : { init }) });
  const text = await response.text();
  let body: Json = {};
  try { body = text ? JSON.parse(text) as Json : {}; } catch { body = { unparsed: text }; }
  return { status: response.status, body, text };
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function backendOf(h: Harness): Promise<Backend> {
  return h.withBackendFixture(async (backend) => backend as unknown as Backend);
}

type Item = Json & { id: string | null; createdAt: string | null };
type Listed = { items: Item[]; total: number; unreadable: number; pageCount: number };

/** One page of the change log as the Admin. */
async function page(h: Harness, query: string): Promise<Listed> {
  const reply = await send(h, h.identities.admin, `${CHANGES}${query === "" ? "" : `?${query}`}`);
  assert.equal(reply.status, 200, `CHANGE_LOG_${query}: ${reply.text.slice(0, 300)}`);
  const meta = reply.body.meta as Json;
  const pagination = meta.pagination as Json;
  return { items: reply.body.data as Item[], total: Number(pagination.total), unreadable: Number(meta.unreadable), pageCount: Number(pagination.pageCount) };
}

/** Every row the filters select, page by page; the rows shown equal the total. */
async function everything(h: Harness, filters = ""): Promise<Listed> {
  const join = filters === "" ? "" : `${filters}&`;
  const first = await page(h, `${join}pageSize=100&page=1`);
  const items = [...first.items];
  let unreadable = first.unreadable;
  for (let next = 2; next <= first.pageCount; next += 1) {
    const listed = await page(h, `${join}pageSize=100&page=${next}`);
    items.push(...listed.items);
    unreadable += listed.unreadable;
  }
  assert.equal(items.length, first.total, `CHANGE_LOG_PAGES_SHOW_THE_TOTAL_${filters}`);
  return { items, total: first.total, unreadable, pageCount: first.pageCount };
}

const idsOf = (listed: Listed) => listed.items.map((item) => item.id);

/** The stored rows the predicate selects, newest first (createdAt, then id), by documentId. */
async function storedIds(backend: Backend, where: Json): Promise<string[]> {
  const rows = await backend.db.query(CHANGE_UID).findMany({ where, select: ["documentId"], orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  return rows.map((row) => String(row.documentId));
}

type Scenario = {
  appetiteRow: string;
  riskTypeId: string;
  riskTypeRows: string[];
  importRows: string[];
  batchId: string;
  seedRow: string;
  panelUser: string;
  panelRows: string[];
};

let scenario: Promise<Scenario> | null = null;

/**
 * The scenario every test reads, run once: the Admin changes the appetite's High review interval from 6 to 3 months with a
 * reason, creates and retires a Risk Type, and imports two controls; the seed grants a person a role (origin system,
 * source seed, as the bootstrap's seed block writes it); then an operator grants a role in the Strapi admin panel.
 */
function setUp(h: Harness): Promise<Scenario> {
  scenario ??= (async () => {
    const backend = await backendOf(h);
    const suffix = tag();
    const appetite = await send(h, h.identities.admin, "/api/v1/configuration_settings/risk-appetite");
    assert.equal(appetite.status, 200, appetite.text.slice(0, 300));
    const current = appetite.body.data as Json;
    const value = current.value as Json;
    const bands = value.bands as Record<string, Json>;
    assert.equal(bands.High!.reviewIntervalMonths, 6, "THE_DEFAULT_HIGH_INTERVAL");
    const changed = await send(h, h.identities.admin, "/api/v1/configuration_settings/risk-appetite", json("PUT", {
      value: { ...value, bands: { ...bands, High: { ...bands.High, reviewIntervalMonths: 3 } } }, expectedVersion: current.version, reason: REASON,
    }));
    assert.equal(changed.status, 200, changed.text.slice(0, 300));
    const [appetiteRow] = await storedIds(backend, { subjectType: "setting", subjectRef: "risk-appetite" });

    const fixtures = await h.seedAdministrationFixtures();
    const created = await send(h, h.identities.admin, "/api/v1/risk_types",
      json("POST", { name: `Change log Risk Type ${suffix}`, description: "A Risk Type the change log records", applicableControls: [fixtures.controls.unchanged] }));
    assert.equal(created.status, 201, created.text.slice(0, 300));
    const riskTypeId = String((created.body.data as Json).documentId);
    const retired = await send(h, h.identities.admin, `/api/v1/risk_types/${riskTypeId}/retire`, json("POST", {}));
    assert.equal(retired.status, 200, retired.text.slice(0, 300));
    const riskTypeRows = await storedIds(backend, { subjectType: "risk-type", subjectRef: riskTypeId });
    assert.equal(riskTypeRows.length, 2, "CREATED_AND_RETIRED");

    const bytes = Buffer.from(`controlNumber,name,framework,description\r\nLOG-${suffix}-A,Logged A,CSRM acceptance,First\r\nLOG-${suffix}-B,Logged B,CSRM acceptance,\r\n`);
    const preview = await h.request({ path: "/api/v1/controls/import/preview", identity: h.identities.admin,
      init: { method: "POST", body: h.createCsvMultipart({ filename: "controls.csv", bytes }) } });
    const previewText = await preview.text();
    assert.equal(preview.status, 200, previewText.slice(0, 300));
    const digest = (JSON.parse(previewText) as { data: { previewDigest: string } }).data.previewDigest;
    const applied = await h.request({ path: "/api/v1/controls/import", identity: h.identities.admin,
      init: { method: "POST", body: h.createCsvMultipart({ filename: "controls.csv", bytes, digest, confirmed: true }) } });
    const appliedText = await applied.text();
    assert.equal(applied.status, 200, appliedText.slice(0, 300));
    const importRows = await storedIds(backend, { action: "imported", subjectLabel: { $startsWith: `LOG-${suffix}-` } });
    assert.equal(importRows.length, 2, "TWO_IMPORTED_ROWS");
    const [imported] = await backend.db.query(CHANGE_UID).findMany({ where: { documentId: importRows[0] }, select: ["batchId"] });
    const batchId = String(imported!.batchId);

    const analyst = await backend.db.query(ROLE_UID).findOne({ where: { name: "Security Analyst", application: { slug: "csrm" } }, select: ["documentId"] });
    const seededPerson = await backend.documents(USER_UID).create({ data: {
      username: `change-log-seeded-${suffix}`, email: `change-log-seeded-${suffix}@example.test`, firstName: "Sid", lastName: `Seeded ${suffix}`,
      displayName: `Sid Seeded ${suffix}`, accountStatus: "active", protected: false, grantsGeneration: 0, roles: [],
    } });
    await runWithChangeSource("seed", () => backend.documents(USER_UID).update({ documentId: seededPerson.documentId, data: { roles: [analyst!.documentId] } }));
    const [seedRow] = await storedIds(backend, { origin: "system", subjectRef: String(seededPerson.documentId) });
    assert.ok(seedRow, "ONE_SEED_ROW");
    const user = await backend.documents(USER_UID).create({ data: {
      username: `change-log-${suffix}`, email: `change-log-${suffix}@example.test`, firstName: "Lena", lastName: `Log ${suffix}`, displayName: `Lena Log ${suffix}`,
      accountStatus: "active", protected: false, grantsGeneration: 0, roles: [],
    } });
    await backend.requestContext.run(ADMIN_SESSION, () => backend.documents(USER_UID).update({ documentId: user.documentId, data: { roles: [analyst!.documentId] } }));
    const panelRows = await storedIds(backend, { origin: "identity-platform", subjectRef: String(user.documentId) });
    assert.equal(panelRows.length, 1, "ONE_PANEL_ROW");
    return { appetiteRow: appetiteRow!, riskTypeId, riskTypeRows, importRows, batchId, seedRow: seedRow!, panelUser: String(user.documentId), panelRows };
  })();
  return scenario;
}

test("the Admin reads every change newest first, with who made it as written: the Admin, the identity platform's operator and CSRM's seed (D-12; SC3)", async () => {
  const h = await harnessPromise;
  const s = await setUp(h);
  const listed = await everything(h);
  const ids = idsOf(listed);
  // Newest first: the panel grant, the seed's grant, the two imports, the retirement, the Risk Type's creation, then the appetite.
  const mine = [...s.panelRows, s.seedRow, ...s.importRows, ...s.riskTypeRows, s.appetiteRow];
  assert.deepEqual(ids.filter((id) => id !== null && mine.includes(id)), mine, "MY_ROWS_NEWEST_FIRST");
  const instants = listed.items.map((item) => Date.parse(String(item.createdAt)));
  for (let index = 1; index < instants.length; index += 1) assert.ok(instants[index - 1]! >= instants[index]!, `NEWEST_FIRST_${index}`);
  const appetite = listed.items.find((item) => item.id === s.appetiteRow)!;
  assert.deepEqual({ ...appetite, createdAt: null }, {
    id: s.appetiteRow, createdAt: null, area: "configuration", subjectType: "setting", subjectRef: "risk-appetite", subjectLabel: "Risk appetite",
    subjectExists: true, action: "updated", fields: [{ field: "bands.High.reviewIntervalMonths", before: 6, after: 3 }], reason: REASON,
    changedBy: { kind: "person", documentId: h.users.admin, displayName: "Admin" }, batchId: null,
  }, "THE_APPETITE_ROW");
  const panel = listed.items.find((item) => item.id === s.panelRows[0])!;
  assert.deepEqual(panel.changedBy, { kind: "identity-platform", operator: { id: 7, name: "Ida Ops", email: "ida.ops@example.test" } }, "THE_OPERATOR");
  assert.equal(panel.area, "role-assignment", "THE_PANEL_ROW_AREA");
  assert.equal(panel.subjectExists, true, "THE_PANEL_SUBJECT_EXISTS");
  const seeded = listed.items.find((item) => item.id === s.seedRow)!;
  assert.deepEqual([seeded.area, seeded.action, seeded.changedBy], ["role-assignment", "roles-changed", { kind: "system", source: "seed" }], "THE_SEED_ROW");
  const retired = listed.items.find((item) => item.id === s.riskTypeRows[0])!;
  assert.equal(retired.action, "retired", "THE_RETIREMENT");
  assert.equal(retired.subjectExists, true, "A_RETIRED_RISK_TYPE_STILL_EXISTS");
  assert.equal(listed.unreadable, 0, "NO_UNREADABLE_ROW_YET");
});

test("each filter selects exactly its rows, with the total: area, subject, subject type and ref, who changed it and the batch (D-12)", async () => {
  const h = await harnessPromise;
  const s = await setUp(h);
  const backend = await backendOf(h);
  const exact = async (filters: string, expected: string[], label: string) => {
    const listed = await everything(h, filters);
    assert.deepEqual(idsOf(listed), expected, `${label}_IDS`);
    assert.equal(listed.total, expected.length, `${label}_TOTAL`);
  };
  await exact("area=configuration", [s.appetiteRow], "AREA_CONFIGURATION");
  await exact("subject=appetite", [s.appetiteRow], "SUBJECT_CONTAINS");
  await exact("subject=APPETITE", [s.appetiteRow], "SUBJECT_CASE_INSENSITIVE");
  await exact("subjectType=setting&subjectRef=risk-appetite", [s.appetiteRow], "SUBJECT_TYPE_AND_REF");
  await exact(`subjectType=risk-type&subjectRef=${s.riskTypeId}`, s.riskTypeRows, "RISK_TYPE_SUBJECT");
  await exact("changedBy=identity-platform", await storedIds(backend, { origin: "identity-platform" }), "CHANGED_BY_IDENTITY_PLATFORM");
  assert.ok((await everything(h, "changedBy=identity-platform")).items.some((item) => item.id === s.panelRows[0]), "THE_PANEL_ROW_IS_THE_PLATFORMS");
  await exact(`changedBy=${h.users.admin}`, await storedIds(backend, { origin: "csrm", actor: { documentId: h.users.admin } }), "CHANGED_BY_THE_ADMIN");
  assert.deepEqual((await everything(h, `changedBy=${h.users.admin}`)).items.map((item) => item.id).filter((id) => [s.appetiteRow, ...s.riskTypeRows, ...s.importRows].includes(String(id))).length, 5, "THE_ADMINS_FIVE");
  await exact("changedBy=system", await storedIds(backend, { origin: "system" }), "CHANGED_BY_SYSTEM");
  await exact(`batch=${s.batchId}`, s.importRows, "THE_BATCH");
  const repeated = await storedIds(backend, { area: { $in: ["configuration", "risk-types"] } });
  assert.ok([...s.riskTypeRows, s.appetiteRow].every((id) => repeated.includes(id)), "MY_ROWS_IN_TWO_AREAS");
  await exact("area=configuration&area=risk-types", repeated, "AREA_REPEATED");
  await exact("area=controls&changedBy=identity-platform", await storedIds(backend, { area: "controls", origin: "identity-platform" }), "TWO_FILTERS_TOGETHER");
  await exact(`batch=${s.batchId}&subject=nothing-has-this-label`, [], "NOTHING_MATCHES");
});

test("from and to bound by UTC day, inclusive (D-12)", async () => {
  const h = await harnessPromise;
  await setUp(h);
  const backend = await backendOf(h);
  const suffix = tag();
  const write = (createdAt: string, subjectRef: string) => backend.db.query(CHANGE_UID).create({ data: {
    area: "controls", subjectType: "control", subjectRef,
    subjectLabel: `Dated ${suffix}`, action: "updated", changes: { schemaVersion: 1, fields: [{ field: "name", before: "A", after: "B" }] },
    reason: null, actorLabel: "Seed data", origin: "system", originDetail: { source: "seed" }, batchId: null, createdAt, updatedAt: createdAt,
  } });
  const early = await write("2026-01-15T00:00:00.000Z", `dated-early-${suffix}`);
  const late = await write("2026-01-15T23:59:59.999Z", `dated-late-${suffix}`);
  const next = await write("2026-01-16T00:00:00.000Z", `dated-next-${suffix}`);
  const exact = async (filters: string, expected: Json[], label: string) => {
    const listed = await everything(h, `${filters}&subject=Dated%20${suffix}`);
    assert.deepEqual(idsOf(listed), expected.map((row) => String(row.documentId)), label);
  };
  await exact("from=2026-01-15&to=2026-01-15", [late, early], "ONE_DAY_INCLUSIVE");
  await exact("from=2026-01-16", [next], "FROM_ONLY");
  await exact("to=2026-01-15", [late, early], "TO_ONLY");
  await exact("from=2026-01-14&to=2026-01-16", [next, late, early], "THREE_DAYS");
  await exact("from=2026-01-17", [], "AFTER_EVERY_ROW");
});

test("P22-E1 item 2: an unreadable row is served in its place and counted; a departed actor reads the name recorded with the change; a deleted subject reads as gone", async () => {
  const h = await harnessPromise;
  await setUp(h);
  const backend = await backendOf(h);
  const suffix = tag();
  // A row written straight to the store with an area outside the vocabulary.
  const broken = await backend.db.query(CHANGE_UID).create({ data: {
    area: "not-an-area", subjectType: "control", subjectRef: `broken-${suffix}`,
    subjectLabel: `Broken ${suffix}`, action: "updated", changes: { schemaVersion: 1, fields: [] }, reason: null,
    actorLabel: "Seed data", origin: "system", originDetail: { source: "seed" }, batchId: null,
    createdAt: new Date(Date.now() + 60_000), updatedAt: new Date(),
  } });
  const scoped = await page(h, `subjectType=control&subjectRef=broken-${suffix}`);
  assert.deepEqual(scoped.items, [{ id: String(broken.documentId), createdAt: new Date(String(broken.createdAt)).toISOString(), unreadable: true, problems: ["area"] }], "THE_UNREADABLE_ROW_IN_PLACE");
  assert.equal(scoped.unreadable, 1, "META_UNREADABLE_ON_ITS_PAGE");
  assert.equal(scoped.total, 1, "THE_TOTAL_COUNTS_IT");
  const whole = await everything(h);
  assert.equal(whole.unreadable, 1, "ONE_UNREADABLE_ROW_ACROSS_THE_PAGES");
  assert.ok(idsOf(whole).includes(String(broken.documentId)), "NEVER_DROPPED");
  // Every page's unreadable count is its own: the first page of ten newest holds it (it is the newest row).
  const newest = await page(h, "pageSize=10");
  assert.equal(newest.items[0]!.id, String(broken.documentId), "THE_NEWEST_ROW");
  assert.equal(newest.unreadable, 1, "META_UNREADABLE_FIRST_PAGE");
  assert.equal((await page(h, "pageSize=10&page=2")).unreadable, 0, "META_UNREADABLE_SECOND_PAGE");

  // A departed Admin: her row stays, under the name recorded with it.
  const departed = await backend.db.query(USER_UID).create({ data: {
    documentId: `changelogdeparted${process.pid}x${sequence}`, username: `departed-${suffix}`, email: `departed-${suffix}@example.test`,
    firstName: "Ana", lastName: `Departed ${suffix}`, displayName: `Ana Departed ${suffix}`, accountStatus: "active", protected: false, grantsGeneration: 0,
  } });
  const departedRow = await backend.db.query(CHANGE_UID).create({ data: {
    area: "controls", subjectType: "control", subjectRef: `left-${suffix}`,
    subjectLabel: `Left ${suffix}`, action: "updated", changes: { schemaVersion: 1, fields: [{ field: "name", before: "Old", after: "New" }] },
    reason: "Before leaving", actor: departed.id, actorLabel: `Ana Departed ${suffix}`, origin: "csrm", originDetail: null, batchId: null,
    createdAt: new Date(), updatedAt: new Date(),
  } });
  const before = await everything(h, `changedBy=${String(departed.documentId)}`);
  assert.deepEqual(idsOf(before), [String(departedRow.documentId)], "FOUND_BY_HER_WHILE_SHE_EXISTS");
  await backend.db.query(USER_UID).delete({ where: { id: departed.id } });
  const left = await page(h, `subjectType=control&subjectRef=left-${suffix}`);
  assert.deepEqual(left.items.map((item) => item.changedBy), [{ kind: "person", documentId: null, displayName: `Ana Departed ${suffix}` }], "THE_DEPARTED_ACTOR");
  assert.equal((await everything(h, `changedBy=${String(departed.documentId)}`)).total, 0, "NO_LONGER_FOUND_BY_HER");
  assert.ok(idsOf(await everything(h)).includes(String(departedRow.documentId)), "STILL_IN_THE_UNFILTERED_LIST");

  // A deleted user's role change: the subject reads as gone, with the label recorded then.
  const analyst = await backend.db.query(ROLE_UID).findOne({ where: { name: "Security Analyst", application: { slug: "csrm" } }, select: ["documentId"] });
  const gone = await backend.documents(USER_UID).create({ data: {
    username: `gone-${suffix}`, email: `gone-${suffix}@example.test`, firstName: "Gwen", lastName: `Gone ${suffix}`, displayName: `Gwen Gone ${suffix}`,
    accountStatus: "active", protected: false, grantsGeneration: 0, roles: [analyst!.documentId],
  } });
  await backend.documents(USER_UID).delete({ documentId: gone.documentId });
  const goneRows = await everything(h, `subjectType=user&subjectRef=${String(gone.documentId)}`);
  assert.equal(goneRows.total, 2, "GRANTED_THEN_DELETED");
  for (const item of goneRows.items) {
    assert.equal(item.subjectExists, false, "THE_SUBJECT_IS_GONE");
    assert.equal(item.subjectLabel, `Gwen Gone ${suffix}`, "THE_LABEL_THEN");
  }
});

test("the read is paginated and closed: 25 by default, newest first; any other parameter or value is 400", async () => {
  const h = await harnessPromise;
  await setUp(h);
  const reply = await send(h, h.identities.admin, CHANGES);
  assert.equal(reply.status, 200, reply.text.slice(0, 300));
  const pagination = (reply.body.meta as Json).pagination as Json;
  assert.deepEqual([pagination.page, pagination.pageSize], [1, 25], "DEFAULT_PAGE");
  assert.equal(pagination.pageCount, Math.ceil(Number(pagination.total) / 25), "PAGE_COUNT");
  assert.ok((reply.body.data as unknown[]).length <= 25, "AT_MOST_25");
  for (const query of [
    "pageSize=7", "page=0", "area=bogus", "area=configuration&area=bogus", "subjectType=setting", "subjectRef=risk-appetite", "subjectType=bogus&subjectRef=x",
    "from=2026-13-01", "from=2026-02-30", "to=yesterday", "from=2026-02-02&to=2026-02-01", "changedBy=not%20a%20person", "changedBy=",
    `subject=${"a".repeat(101)}`, "subject=", `batch=${"b".repeat(65)}`, "search=x", "subject=a&subject=b",
  ]) {
    const refused = await send(h, h.identities.admin, `${CHANGES}?${query}`);
    assert.equal(refused.status, 400, `CHANGE_LOG_QUERY_REFUSED_${query}: ${refused.status}`);
  }
});

test("every caller but the Admin is refused 403 before anything is read: Bob, Jane, Maya and the service agent (D-02, D-12)", async () => {
  const h = await harnessPromise;
  await setUp(h);
  for (const identity of [h.identities.analyst, h.identities.owner, h.identities.riskOwner, h.identities.otherRequestor, h.identities.serviceAnalystAgent]) {
    const refused = await send(h, identity, CHANGES);
    assert.equal(refused.status, 403, `CHANGE_LOG_REFUSED_${identity}: ${refused.status}`);
    assert.equal(refused.text.includes(REASON), false, `CHANGE_LOG_REFUSAL_DISCLOSES_${identity}`);
    assert.equal(refused.text.includes("subjectLabel"), false, `CHANGE_LOG_REFUSAL_DISCLOSES_SHAPE_${identity}`);
  }
});

/* ---- 22-12 Task 3 (D-12; decision 12; P22-E1 item 2): the change log export ---- */

const CHANGE_COLUMNS = ["When", "Changed by", "Area", "Subject", "Change", "Before", "After", "Reason", "Import batch"];

async function exportedLog(h: Harness, query: string): Promise<{ response: Response; bytes: Buffer; events: CapturedSecurityEvent[] }> {
  const capture = await h.withBackendFixture(async (backend) => captureSecurityEvents(backend));
  try {
    const response = await h.request({ path: `${CHANGES}/export?${query}`, identity: h.identities.admin });
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(response.status, 200, `CHANGE_LOG_EXPORT_${query}: ${bytes.toString("utf8").slice(0, 300)}`);
    return { response, bytes, events: capture.events().filter(({ event }) => String(event.event ?? "").startsWith("export.")) };
  } finally {
    capture.restore();
  }
}

test("the Admin exports the appetite change with its before, after and reason, as the list selects it, logged once naming change-log (D-12; decision 12)", async () => {
  const h = await harnessPromise;
  const s = await setUp(h);
  const listed = await everything(h, "area=configuration");
  const exported = await exportedLog(h, "format=csv&area=configuration");
  assert.equal(exported.response.headers.get("content-type"), "text/csv; charset=utf-8", "CHANGE_LOG_CSV_TYPE");
  assert.equal(exported.response.headers.get("x-csrm-row-count"), String(listed.total), "CHANGE_LOG_CSV_ROW_COUNT");
  assert.ok((exported.response.headers.get("content-disposition") ?? "").includes("filename*=UTF-8''change-log-"), "CHANGE_LOG_FILE_NAME");
  const records = readExportCsv(exported.bytes);
  assert.deepEqual(records[0], CHANGE_COLUMNS, "CHANGE_LOG_CSV_HEADER");
  assert.equal(records.length, listed.total + 1, "ONE_ROW_PER_CHANGE");
  const appetite = listed.items.find((item) => item.id === s.appetiteRow)!;
  const row = records.find((record) => record[3] === "Risk appetite" && record[0] === appetite.createdAt);
  assert.deepEqual(row, [String(appetite.createdAt), "Admin", "Configuration", "Risk appetite", "Updated",
    "bands.High.reviewIntervalMonths: 6", "bands.High.reviewIntervalMonths: 3", REASON, ""], "THE_APPETITE_ROW_EXPORTED");
  assert.equal(exported.events.length, 1, `CHANGE_LOG_EVENTS: ${JSON.stringify(exported.events)}`);
  const [{ level, event }] = exported.events;
  assert.equal(level, "info");
  assert.equal(event.event, "export.completed");
  assert.equal(event.view, "change-log");
  assert.equal(event.format, "csv");
  assert.equal(event.rowCount, listed.total);
  assert.deepEqual(event.filters, { area: ["configuration"] }, "CHANGE_LOG_LOGGED_FILTERS");

  // The import batch, the operator and the seed, as the list names them, in a workbook with the About sheet.
  const batch = await everything(h, `batch=${s.batchId}`);
  const workbook = await exportedLog(h, `format=xlsx&batch=${s.batchId}`);
  assert.equal(workbook.response.headers.get("x-csrm-row-count"), String(batch.total), "BATCH_ROW_COUNT");
  const sheets = await readExportWorkbook(workbook.bytes);
  assert.deepEqual(sheets.map((sheet) => sheet.name), ["Change log", "About this export"], "CHANGE_LOG_SHEETS");
  assert.deepEqual(sheets[0]!.rows[0], CHANGE_COLUMNS, "CHANGE_LOG_XLSX_HEADER");
  assert.deepEqual(sheets[0]!.rows.slice(1).map((cells) => [cells[1], cells[2], cells[4], cells[8]]), batch.items.map(() => ["Admin", "Controls", "Imported", s.batchId]), "THE_BATCH_ROWS");
  const others = readExportCsv((await exportedLog(h, `format=csv&subjectType=user&subjectRef=${s.panelUser}`)).bytes);
  assert.deepEqual(others.slice(1).map((cells) => [cells[1], cells[2], cells[4], cells[5], cells[6]]),
    [["Identity platform · Ida Ops", "Roles", "Roles changed", "roles: Not set", "roles: Security Analyst"]], "THE_OPERATORS_ROW");
  const seed = readExportCsv((await exportedLog(h, "format=csv&changedBy=system")).bytes);
  assert.ok(seed.slice(1).some((cells) => cells[1] === "CSRM · Seed data"), "A_SEED_ROW_EXPORTED");
});

test("P22-E1 item 2: the export writes a departed person's change under the recorded name marked deleted user, and an unreadable row in its place; its row count is the list's total", async () => {
  const h = await harnessPromise;
  await setUp(h);
  const backend = await backendOf(h);
  const suffix = tag();
  const broken = await backend.db.query(CHANGE_UID).create({ data: {
    area: "controls", subjectType: "control", subjectRef: `export-broken-${suffix}`, subjectLabel: `Export broken ${suffix}`, action: "not-an-action",
    changes: { schemaVersion: 1, fields: [] }, reason: "Never shown", actorLabel: "Seed data", origin: "system", originDetail: { source: "seed" }, batchId: null,
    createdAt: new Date(), updatedAt: new Date(),
  } });
  const departed = await backend.db.query(USER_UID).create({ data: {
    documentId: `changelogexportleaver${process.pid}x${sequence}`, username: `export-departed-${suffix}`, email: `export-departed-${suffix}@example.test`,
    firstName: "Dee", lastName: `Parted ${suffix}`, displayName: `Dee Parted ${suffix}`, accountStatus: "active", protected: false, grantsGeneration: 0,
  } });
  await backend.db.query(CHANGE_UID).create({ data: {
    area: "controls", subjectType: "control", subjectRef: `export-left-${suffix}`, subjectLabel: `Export left ${suffix}`, action: "updated",
    changes: { schemaVersion: 1, fields: [{ field: "name", before: "Old", after: null }, { field: "framework", before: ["A", "B"], after: true }] },
    reason: "Before leaving", actor: departed.id, actorLabel: `Dee Parted ${suffix}`, origin: "csrm", originDetail: null, batchId: null,
    createdAt: new Date(), updatedAt: new Date(),
  } });
  await backend.db.query(USER_UID).delete({ where: { id: departed.id } });

  const listed = await everything(h);
  const exported = await exportedLog(h, "format=csv");
  assert.equal(exported.response.headers.get("x-csrm-row-count"), String(listed.total), "THE_ROW_COUNT_IS_THE_LISTS_TOTAL");
  const records = readExportCsv(exported.bytes);
  assert.equal(records.length, listed.total + 1, "EVERY_ROW_WRITTEN");
  const left = records.find((cells) => cells[3] === `Export left ${suffix}`)!;
  assert.deepEqual(left.slice(1), [`Dee Parted ${suffix} (deleted user)`, "Controls", `Export left ${suffix}`, "Updated",
    "name: Old\nframework: A, B", "name: Not set\nframework: Yes", "Before leaving", ""], "THE_DEPARTED_PERSONS_ROW");
  const when = new Date(String(broken.createdAt)).toISOString();
  const unreadable = records.filter((cells) => cells[4] === "Couldn’t be read" && cells[0] === when);
  assert.deepEqual(unreadable, [[when, "Not recorded", "Not recorded", "Not recorded", "Couldn’t be read", "Not recorded", "Not recorded", "Not recorded", "Not recorded"]], "THE_UNREADABLE_ROW_IN_PLACE");
  assert.equal(JSON.stringify(records).includes("Never shown"), false, "NOTHING_OF_THE_UNREADABLE_ROW_IS_WRITTEN");
  assert.equal(exported.events[0]!.event.rowCount, listed.total, "THE_LOGGED_ROW_COUNT");
  // The export takes the list's filters and the list's refusals.
  for (const query of ["format=csv&page=2", "format=csv&subjectType=setting", "format=csv&from=2026-02-02&to=2026-02-01", "format=csv&area=bogus"]) {
    const refused = await send(h, h.identities.admin, `${CHANGES}/export?${query}`);
    assert.equal(refused.status, 400, `CHANGE_LOG_EXPORT_REFUSED_${query}: ${refused.status}`);
  }
});

test("every caller but the Admin is refused 403 at the change log export: Bob, Jane, Maya and the service agent (D-02, D-12)", async () => {
  const h = await harnessPromise;
  await setUp(h);
  for (const identity of [h.identities.analyst, h.identities.owner, h.identities.riskOwner, h.identities.otherRequestor, h.identities.serviceAnalystAgent]) {
    const refused = await send(h, identity, `${CHANGES}/export?format=csv`);
    assert.equal(refused.status, 403, `CHANGE_LOG_EXPORT_REFUSED_${identity}: ${refused.status}`);
    assert.equal(refused.text.includes(REASON), false, `CHANGE_LOG_EXPORT_REFUSAL_DISCLOSES_${identity}`);
  }
});

/*
 * Phase 22 review (22-REVIEW-BACKEND LW-02): the export's About sheet names the person a `changedBy` filter references
 * only when that person is in the review (ruling 19), as role holders' Person chip does; anyone else is written as the
 * reference the filter gave, so the export never confirms who exists outside the review or reads their name.
 */
test("the change log export names a changed-by person only within the review: the Admin by name, someone outside the review by the reference given (22 review LW-02; ruling 19)", async () => {
  const h = await harnessPromise;
  await setUp(h);
  const backend = await backendOf(h);
  const suffix = tag();
  // Inactive and holding no CSRM role, so outside the review (ruling 19), as an lms-only learner is.
  const outsider = await backend.db.query(USER_UID).create({ data: {
    documentId: `changelogoutsider${process.pid}x${sequence}`, username: `outside-review-${suffix}`, email: `outside-review-${suffix}@example.test`,
    firstName: "Otto", lastName: `Side ${suffix}`, displayName: `Otto Side ${suffix}`, accountStatus: "inactive", protected: false, grantsGeneration: 0,
  } });
  const filtersOf = async (changedBy: string): Promise<string> => {
    const exported = await exportedLog(h, `format=xlsx&changedBy=${encodeURIComponent(changedBy)}`);
    assert.equal(exported.response.status, 200, `EXPORT_CHANGED_BY_${changedBy}`);
    const about = (await readExportWorkbook(exported.bytes)).find((sheet) => sheet.name === "About this export");
    assert.ok(about, "ABOUT_SHEET");
    return String(new Map(about.rows.map((row) => [String(row[0]), row[1]])).get("Filters"));
  };
  const adminName = String((await backend.db.query(USER_UID).findOne({ where: { documentId: h.users.admin }, select: ["displayName"] }))?.displayName);
  assert.ok((await filtersOf(h.users.admin)).includes(`Changed by: ${adminName}`), "THE_ADMIN_IS_NAMED");
  const outside = await filtersOf(String(outsider.documentId));
  assert.ok(outside.includes(`Changed by: ${String(outsider.documentId)}`), `THE_REFERENCE_AS_GIVEN: ${outside}`);
  assert.equal(outside.includes("Otto Side"), false, "A_NAME_OUTSIDE_THE_REVIEW_WAS_WRITTEN");
  await backend.db.query(USER_UID).delete({ where: { id: outsider.id } });
});

test("the subject filter matches `%` and `_` as the characters typed, in the list and its export count (22 review IN-03)", async () => {
  const h = await harnessPromise;
  await setUp(h);
  const backend = await backendOf(h);
  const suffix = tag();
  const write = (subjectLabel: string) => backend.db.query(CHANGE_UID).create({ data: {
    area: "controls", subjectType: "control", subjectRef: `literal-${subjectLabel}`, subjectLabel, action: "updated",
    changes: { schemaVersion: 1, fields: [{ field: "name", before: "A", after: "B" }] },
    reason: null, actorLabel: "Seed data", origin: "system", originDetail: { source: "seed" }, batchId: null,
  } });
  const percent = await write(`Literal ${suffix} 50% rated`);
  await write(`Literal ${suffix} 50x rated`);
  await write(`Literal ${suffix} 500 rated`);
  const underscore = await write(`Literal ${suffix} a_b`);
  await write(`Literal ${suffix} aXb`);
  const bang = await write(`Literal ${suffix} hi! there`);
  await write(`Literal ${suffix} hi there`);
  const exact = async (subject: string, expected: Json[], label: string) => {
    const listed = await everything(h, `subject=${encodeURIComponent(subject)}`);
    assert.deepEqual(idsOf(listed), expected.map((row) => String(row.documentId)), `${label}_IDS`);
    assert.equal(listed.total, expected.length, `${label}_TOTAL`);
  };
  await exact(`${suffix} 50%`, [percent], "A_LITERAL_PERCENT");
  await exact(`${suffix} A_B`, [underscore], "A_LITERAL_UNDERSCORE_ANY_CASE");
  await exact(`${suffix} hi!`, [bang], "A_LITERAL_ESCAPE_CHARACTER");
  const exported = await exportedLog(h, `format=csv&subject=${encodeURIComponent(`${suffix} 50%`)}`);
  assert.equal(exported.response.headers.get("x-csrm-row-count"), "1", "THE_EXPORT_COUNTS_THE_LITERAL_MATCH");
  assert.deepEqual(readExportCsv(exported.bytes).slice(1).map((cells) => cells[3]), [`Literal ${suffix} 50% rated`], "THE_EXPORT_WRITES_THE_LITERAL_MATCH");
});
