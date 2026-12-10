import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  createSavedView,
  deleteSavedView,
  updateSavedView,
  withOwnerLocks,
  type SavedViewActor,
  type SavedViewStrapi,
} from "../src/api/csrm-saved-view/services/saved-views";

/*
 * 18-REVIEW BB-01 (E-10, E-11): the saved-view owner lock is a transaction-scoped PostgreSQL advisory lock keyed on the
 * owner, never a row lock on iam's idambox_users. On a stub Strapi whose dialect is PostgreSQL, each of the three view
 * writes opens one transaction whose first statement is exactly the advisory lock with the owner's documentId, before
 * any document call; no statement names idambox_users or takes a row lock; and on SQLite no raw statement runs at all.
 * The SQLite harness cannot fail on either lock (saved-views.integration proves the outcome only), so this is the proof.
 */

const OWNER_LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtextextended('csrm.saved-view-owner:' || ?, 0))";
const ROW_LOCK_OR_IAM_TABLE = /idambox_users|for\s+(no\s+key\s+)?update|for\s+(key\s+)?share/i;

type Json = Record<string, unknown>;
type Entry = { kind: "transaction" } | { kind: "raw"; sql: string; bindings: readonly unknown[] } | { kind: "document"; op: string } | { kind: "change"; action: unknown; inTransaction: boolean };

const CHANGE_UID = "api::csrm-configuration-change.csrm-configuration-change";

const ACTOR: SavedViewActor = { documentId: "owner-document-id", humanAnalyst: true };
const VIEW_ID = "view-document-id";
const DEFINITION: Json = {
  schemaVersion: 1,
  columns: [{ key: "riskNumber" }, { key: "riskOwner" }, { key: "targetDate" }],
  sort: [{ key: "targetDate", direction: "asc" }],
  filters: [],
};

function storedRow(data: Json = {}): Json {
  return {
    documentId: VIEW_ID, viewKey: "assessment-risks", name: "Owners", visibility: "personal", definition: DEFINITION,
    updatedAt: "2026-11-22T00:00:00.000Z", ...data,
    // A write names its owner by documentId; Strapi reads it back populated.
    owner: { documentId: ACTOR.documentId, displayName: "Bob Analyst" },
  };
}

function stubStrapi(client: "postgres" | "sqlite", stored: Json = {}): { strapi: SavedViewStrapi; log: Entry[] } {
  const log: Entry[] = [];
  let inTransaction = false;
  // Phase 22 (22-13): the change log's writer, which records an owner's share, unshare and delete of a shared view.
  const changes = {
    create: async (query: Json) => {
      log.push({ kind: "change", action: (query.data as Json).action, inTransaction });
      return { documentId: "change-document-id", ...(query.data as Json) };
    },
  };
  const documents = (uid: string) => (uid === CHANGE_UID ? changes : {
    findMany: async () => { log.push({ kind: "document", op: "findMany" }); return []; },
    findOne: async () => { log.push({ kind: "document", op: "findOne" }); return storedRow(stored); },
    create: async (query: Json) => { log.push({ kind: "document", op: "create" }); return storedRow(query.data as Json); },
    update: async (query: Json) => { log.push({ kind: "document", op: "update" }); return storedRow(query.data as Json); },
    delete: async () => { log.push({ kind: "document", op: "delete" }); return storedRow(stored); },
  });
  const transaction: SavedViewStrapi["db"]["transaction"] = async (work) => {
    log.push({ kind: "transaction" });
    inTransaction = true;
    try {
      return await work({ trx: { raw: async (sql, bindings) => { log.push({ kind: "raw", sql, bindings }); return { rows: [] }; } } });
    } finally {
      inTransaction = false;
    }
  };
  const db = {
    dialect: { client },
    transaction,
    inTransaction: () => inTransaction,
    // The writer reads the actor's display name for the row's actorLabel.
    query: () => ({ findOne: async () => ({ documentId: ACTOR.documentId, displayName: "Bob Analyst", username: "bob" }) }),
  };
  const strapi: SavedViewStrapi = { documents, db };
  return { strapi, log };
}

const WRITES: ReadonlyArray<readonly [string, (strapi: SavedViewStrapi) => Promise<unknown>]> = [
  ["create", (strapi) => createSavedView(strapi, { actor: ACTOR, body: { viewKey: "assessment-risks", name: "Owners", visibility: "personal", definition: DEFINITION } })],
  ["update", (strapi) => updateSavedView(strapi, { actor: ACTOR, viewId: VIEW_ID, body: { name: "Owners and dates" } })],
  ["delete", (strapi) => deleteSavedView(strapi, { actor: ACTOR, viewId: VIEW_ID })],
];

test("on PostgreSQL every view write's transaction starts with the owner's advisory lock, before any document call (BB-01; E-10)", async () => {
  for (const [label, write] of WRITES) {
    const { strapi, log } = stubStrapi("postgres");
    await write(strapi);
    const start = log.findIndex((entry) => entry.kind === "transaction");
    assert.ok(start >= 0, `${label}_NO_TRANSACTION`);
    const inside = log.slice(start + 1);
    assert.deepEqual(inside[0], { kind: "raw", sql: OWNER_LOCK_SQL, bindings: [ACTOR.documentId] }, `${label}_FIRST_STATEMENT_IS_NOT_THE_ADVISORY_LOCK`);
    assert.ok(inside.slice(1).some((entry) => entry.kind === "document"), `${label}_NO_DOCUMENT_CALL_AFTER_THE_LOCK`);
    assert.equal(log.slice(0, start).some((entry) => entry.kind === "document"), false, `${label}_A_DOCUMENT_CALL_RAN_BEFORE_THE_LOCK`);
    for (const entry of log) {
      if (entry.kind === "raw") assert.doesNotMatch(entry.sql, ROW_LOCK_OR_IAM_TABLE, `${label}_ROW_LOCK_OR_IAM_TABLE`);
    }
    assert.equal(log.filter((entry) => entry.kind === "raw").length, 1, `${label}_MORE_THAN_ONE_STATEMENT`);
  }
});

test("on SQLite a view write issues no raw statement: SQLite runs one write transaction at a time (BB-01)", async () => {
  for (const [label, write] of WRITES) {
    const { strapi, log } = stubStrapi("sqlite");
    await write(strapi);
    assert.equal(log.some((entry) => entry.kind === "raw"), false, `${label}_RAW_ON_SQLITE`);
    assert.ok(log.some((entry) => entry.kind === "document"), `${label}_NO_DOCUMENT_CALL`);
  }
});

test("the saved views service names no idambox_users table and takes no row lock, so iam's write guard has nothing to read (BB-01; E-10)", () => {
  const source = readFileSync(path.join(__dirname, "..", "..", "..", "src", "api", "csrm-saved-view", "services", "saved-views.ts"), "utf8");
  assert.equal(/idambox_users/i.test(source), false, "SAVED_VIEWS_NAMES_IAM_TABLE");
  assert.equal(/FOR\s+(NO\s+KEY\s+)?UPDATE|FOR\s+(KEY\s+)?SHARE|forUpdate\(|forShare\(/.test(source), false, "SAVED_VIEWS_TAKES_A_ROW_LOCK");
});

/*
 * Phase 22 (22-13; ruling 20; C-B5; 18 BB-01): a shared-view governance act touches up to two owners, the view's owner
 * and, for a transfer, the new owner. `withOwnerLocks` takes every touched owner's lock in one fixed order, ascending by
 * documentId, so two acts over the same owners can never wait on each other in a cycle: the in-process queue slots in
 * that order, then one transaction whose first statements are each owner's advisory lock in that order. With one owner
 * it is exactly 18's lock.
 */
test("withOwnerLocks takes every owner's advisory lock in ascending documentId order as the transaction's first statements, once per owner (ruling 20; C-B5)", async () => {
  const { strapi, log } = stubStrapi("postgres");
  let sawTransaction = false;
  await withOwnerLocks(strapi, ["owner-b", "owner-a", "owner-b"], async ({ trx }) => {
    sawTransaction = typeof trx.raw === "function";
    log.push({ kind: "document", op: "work" });
  });
  assert.equal(sawTransaction, true, "WORK_DID_NOT_RECEIVE_THE_TRANSACTION");
  assert.deepEqual(log, [
    { kind: "transaction" },
    { kind: "raw", sql: OWNER_LOCK_SQL, bindings: ["owner-a"] },
    { kind: "raw", sql: OWNER_LOCK_SQL, bindings: ["owner-b"] },
    { kind: "document", op: "work" },
  ], "LOCK_ORDER");

  const single = stubStrapi("postgres");
  await withOwnerLocks(single.strapi, ["owner-only"], async () => { single.log.push({ kind: "document", op: "work" }); });
  assert.deepEqual(single.log, [{ kind: "transaction" }, { kind: "raw", sql: OWNER_LOCK_SQL, bindings: ["owner-only"] }, { kind: "document", op: "work" }], "ONE_OWNER_IS_18S_LOCK");

  const sqlite = stubStrapi("sqlite");
  await withOwnerLocks(sqlite.strapi, ["owner-b", "owner-a"], async () => { sqlite.log.push({ kind: "document", op: "work" }); });
  assert.deepEqual(sqlite.log, [{ kind: "transaction" }, { kind: "document", op: "work" }], "RAW_ON_SQLITE");
});

test("two acts naming the same owners in opposite orders run one after the other in this process and never deadlock (ruling 20)", async () => {
  const { strapi } = stubStrapi("sqlite");
  const events: string[] = [];
  let releaseFirst: (() => void) | undefined;
  const firstHeld = new Promise<void>((resolve) => { releaseFirst = resolve; });
  const first = withOwnerLocks(strapi, ["owner-a", "owner-b"], async () => { events.push("first:start"); await firstHeld; events.push("first:end"); });
  const second = withOwnerLocks(strapi, ["owner-b", "owner-a"], async () => { events.push("second:start"); });
  const other = withOwnerLocks(strapi, ["owner-c"], async () => { events.push("other"); });
  await other;
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual([...events].sort(), ["first:start", "other"], "SECOND_DID_NOT_WAIT_OR_OTHER_WAITED");
  releaseFirst?.();
  await Promise.all([first, second]);
  assert.deepEqual(events.filter((event) => event !== "other"), ["first:start", "first:end", "second:start"], "SERIALISED");
});

/*
 * Phase 22 (22-13; D-12, D-20; 18 D-09): the owner's share, unshare and delete of a shared view each write one change row
 * through the change log's writer, inside the owner's lock transaction, after the advisory lock; a personal view's
 * writes record nothing. The first statement stays the owner's advisory lock.
 */
const SHARING_WRITES: ReadonlyArray<readonly [string, Json, (strapi: SavedViewStrapi) => Promise<unknown>, string | null]> = [
  ["create shared", {}, (strapi) => createSavedView(strapi, { actor: ACTOR, body: { viewKey: "assessment-risks", name: "Owners", visibility: "analysts", definition: DEFINITION } }), "shared"],
  ["share", {}, (strapi) => updateSavedView(strapi, { actor: ACTOR, viewId: VIEW_ID, body: { visibility: "analysts" } }), "shared"],
  ["unshare", { visibility: "analysts" }, (strapi) => updateSavedView(strapi, { actor: ACTOR, viewId: VIEW_ID, body: { visibility: "personal" } }), "unshared"],
  ["delete shared", { visibility: "analysts" }, (strapi) => deleteSavedView(strapi, { actor: ACTOR, viewId: VIEW_ID }), "deleted"],
  ["rename shared", { visibility: "analysts" }, (strapi) => updateSavedView(strapi, { actor: ACTOR, viewId: VIEW_ID, body: { name: "Owners renamed" } }), null],
  ["create personal", {}, (strapi) => createSavedView(strapi, { actor: ACTOR, body: { viewKey: "assessment-risks", name: "Owners", visibility: "personal", definition: DEFINITION } }), null],
  ["delete personal", {}, (strapi) => deleteSavedView(strapi, { actor: ACTOR, viewId: VIEW_ID }), null],
];

test("the owner's share, unshare and delete of a shared view write one change row inside the owner's lock transaction, after the advisory lock; a personal view's writes record nothing (22-13; D-12)", async () => {
  for (const [label, stored, write, action] of SHARING_WRITES) {
    const { strapi, log } = stubStrapi("postgres", stored);
    await write(strapi);
    assert.deepEqual(log.slice(0, 2), [{ kind: "transaction" }, { kind: "raw", sql: OWNER_LOCK_SQL, bindings: [ACTOR.documentId] }], `${label}_FIRST_STATEMENT_IS_NOT_THE_ADVISORY_LOCK`);
    const changes = log.filter((entry) => entry.kind === "change");
    assert.deepEqual(changes, action === null ? [] : [{ kind: "change", action, inTransaction: true }], `${label}_CHANGE_ROWS`);
    if (action !== null) {
      const at = log.findIndex((entry) => entry.kind === "change");
      assert.ok(log.slice(2, at).some((entry) => entry.kind === "document" && entry.op !== "findMany" && entry.op !== "findOne"), `${label}_ROW_BEFORE_THE_VIEW_WRITE`);
    }
  }
});
