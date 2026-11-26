import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  createSavedView,
  deleteSavedView,
  updateSavedView,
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
type Entry = { kind: "transaction" } | { kind: "raw"; sql: string; bindings: readonly unknown[] } | { kind: "document"; op: string };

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

function stubStrapi(client: "postgres" | "sqlite"): { strapi: SavedViewStrapi; log: Entry[] } {
  const log: Entry[] = [];
  const documents = () => ({
    findMany: async () => { log.push({ kind: "document", op: "findMany" }); return []; },
    findOne: async () => { log.push({ kind: "document", op: "findOne" }); return storedRow(); },
    create: async (query: Json) => { log.push({ kind: "document", op: "create" }); return storedRow(query.data as Json); },
    update: async (query: Json) => { log.push({ kind: "document", op: "update" }); return storedRow(query.data as Json); },
    delete: async () => { log.push({ kind: "document", op: "delete" }); return storedRow(); },
  });
  const strapi: SavedViewStrapi = {
    documents,
    db: {
      dialect: { client },
      transaction: async (work) => {
        log.push({ kind: "transaction" });
        return work({ trx: { raw: async (sql, bindings) => { log.push({ kind: "raw", sql, bindings }); return { rows: [] }; } } });
      },
    },
  };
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
