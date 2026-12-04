import assert from "node:assert/strict";
import test, { after } from "node:test";

import type { Core } from "@strapi/strapi";

import { readRiskHistory, recordRiskHistory, type RiskHistoryEntry } from "../src/api/csrm-risk-history-event/services/risk-history";
import { startAuthorizationHttpHarness } from "./helpers/strapi-http-harness";

/*
 * Phase 20 (D-01, D-06, D-07; docs/contract-gaps/phase-20-treatment-tracking.md, "Approved Compatibility Extension"
 * and "Migration"): the approved stored shapes for a released risk's treatment, mounted. A fresh boot creates the
 * eight optional CsrmRisk facts (six columns and two unidirectional link tables) with no migration; a risk released
 * before any fact was written reads all eight as null; and neither the analyst's risk detail nor the released
 * assessment read projects them, so an earlier release reads exactly as before whatever the facts hold.
 *
 * Phase 20 (D-01, D-18, D-27; record 1 "CsrmTreatmentEvidence"; record 2 "CsrmReminderDelivery"; research §R3): the
 * evidence and delivery tables with their link tables, a real unique index on reminder_key, and the delivery claim,
 * `INSERT … ON CONFLICT (reminder_key) DO NOTHING RETURNING id`, which claims a key once and never aborts the
 * transaction it runs in. Neither type mounts a content-API route.
 *
 * Phase 20 (D-19; the Phase 16 record's Phase 20 amendment; research §R10): the history writes and reads the post-release
 * rows inside the caller's transaction. A scheduled-run status change names no person and reads back as itself, not as
 * unrecognised; a progress note keeps its text in `reason`; every earlier kind writes as before; and a stored kind off
 * the contract still reads as unrecognised.
 */

const harnessPromise = startAuthorizationHttpHarness();
after(async () => (await harnessPromise).close());

const RISK_UID = "api::csrm-risk.csrm-risk";

type Json = Record<string, unknown>;

/** Record 1's six scalar columns on csrm_risks, as a fresh boot names them. */
const RISK_FACT_COLUMNS = [
  "treatment_progress",
  "treatment_completed_at",
  "treatment_evidence",
  "closure_reason",
  "decision_review_date",
  "decision_review_outcome",
] as const;

/** Record 1's eight attributes, in the schema's order. */
const RISK_FACTS = [
  "treatmentProgress",
  "treatmentCompletedAt",
  "treatmentCompletedBy",
  "treatmentEvidence",
  "closedBy",
  "closureReason",
  "decisionReviewDate",
  "decisionReviewOutcome",
] as const;

/** The two relations' link tables (record 1), read from the mapped metadata. */
const RISK_FACT_LINKS = {
  treatmentCompletedBy: "csrm_risks_treatment_completed_by_lnk",
  closedBy: "csrm_risks_closed_by_lnk",
} as const;

type MetadataAttribute = { type?: string; relation?: string; target?: string; inversedBy?: string; mappedBy?: string; joinTable?: { name?: string } };

async function metadataAttributes(uid: string): Promise<Record<string, MetadataAttribute>> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend: Core.Strapi) => {
    const metadata = (backend.db as unknown as { metadata: { get: (name: string) => { attributes: Record<string, MetadataAttribute> } | undefined } }).metadata.get(uid);
    assert.ok(metadata, `METADATA_MISSING_${uid}`);
    return metadata.attributes;
  });
}

async function readRiskFacts(documentId: string): Promise<Json | null> {
  const harness = await harnessPromise;
  return harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(RISK_UID).findOne({
      documentId,
      fields: ["riskNumber", "treatmentProgress", "treatmentCompletedAt", "treatmentEvidence", "closureReason", "decisionReviewDate", "decisionReviewOutcome"],
      populate: { treatmentCompletedBy: { fields: ["documentId"] }, closedBy: { fields: ["documentId"] } },
    } as never) as Promise<Json | null>
  ));
}

/** The body of a read, parsed, after asserting its status. */
async function readJson(path: string, identity: string, label: string): Promise<Json> {
  const harness = await harnessPromise;
  const response = await harness.request({ path, identity });
  const text = await response.text();
  assert.equal(response.status, 200, `${label}_FAILED_${response.status}_${text.slice(0, 200)}`);
  return JSON.parse(text) as Json;
}

/** Every key the payload carries, at any depth. */
function keysOf(value: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) for (const item of value) keysOf(item, into);
  else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      into.add(key);
      keysOf(item, into);
    }
  }
  return into;
}

test("a fresh boot creates csrm_risks' six fact columns and the two unidirectional link tables, with no migration (D-01, record 1)", async () => {
  const harness = await harnessPromise;
  // listTableColumns reads `PRAGMA table_info(<table>)`.
  const riskColumns = await harness.listTableColumns("csrm_risks");
  for (const column of RISK_FACT_COLUMNS) assert.ok(riskColumns.includes(column), `RISK_FACT_COLUMN_MISSING_${column}`);
  // The JDL's closureDate and treatmentStatus already exist and keep their columns.
  for (const column of ["closure_date", "treatment_status", "acceptance_state"]) assert.ok(riskColumns.includes(column), `RISK_EXISTING_COLUMN_MISSING_${column}`);

  const attributes = await metadataAttributes(RISK_UID);
  for (const name of RISK_FACTS) assert.ok(attributes[name], `RISK_FACT_ATTRIBUTE_MISSING_${name}`);
  for (const [name, table] of Object.entries(RISK_FACT_LINKS)) {
    const attribute = attributes[name];
    assert.equal(attribute.relation, "manyToOne", `RISK_FACT_RELATION_${name}`);
    assert.equal(attribute.target, "api::idambox-user.idambox-user", `RISK_FACT_TARGET_${name}`);
    assert.equal(attribute.inversedBy ?? null, null, `RISK_FACT_NOT_UNIDIRECTIONAL_${name}`);
    assert.equal(attribute.joinTable?.name, table, `RISK_FACT_LINK_TABLE_${name}`);
    const linkColumns = await harness.listTableColumns(table);
    assert.ok(linkColumns.includes("csrm_risk_id"), `RISK_FACT_LINK_OWNER_COLUMN_MISSING_${table}`);
    assert.ok(linkColumns.includes("idambox_user_id"), `RISK_FACT_LINK_TARGET_COLUMN_MISSING_${table}`);
  }
  // Both relations are unidirectional: idambox_users gains no column and the user type no attribute.
  const userColumns = await harness.listTableColumns("idambox_users");
  assert.ok(userColumns.length > 0, "TABLE_MISSING_idambox_users");
  assert.equal(userColumns.some((column) => /treatment|closed/.test(column)), false, "UNEXPECTED_RISK_FACT_COLUMN_ON_idambox_users");
  const userAttributes = await metadataAttributes("api::idambox-user.idambox-user");
  for (const attribute of Object.values(userAttributes)) {
    assert.equal(attribute.target === RISK_UID && attribute.mappedBy !== undefined && /treatmentCompletedBy|closedBy/.test(attribute.mappedBy), false, "USER_GAINED_A_RISK_FACT_INVERSE");
  }
});

test("legacy: a released risk written before any fact reads all eight as null, and its analyst detail and released assessment read exactly as before (D-06, D-07)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const risk = fixtures.aggregate.risk;
  const assessment = fixtures.releaseFacts.complete;

  const stored = await readRiskFacts(risk);
  assert.ok(stored, "LEGACY_RISK_MISSING");
  for (const name of RISK_FACTS) assert.equal(stored[name] ?? null, null, `LEGACY_RISK_FACT_NOT_NULL_${name}`);

  const detailPath = `/api/v1/risks/${encodeURIComponent(risk)}`;
  const releasedPath = `/api/v1/risk_assessments/${encodeURIComponent(assessment)}`;
  const detailBefore = await readJson(detailPath, harness.identities.analyst, "ANALYST_RISK_DETAIL");
  const releasedBefore = await readJson(releasedPath, harness.identities.owner, "RELEASED_ASSESSMENT");
  for (const [label, payload] of [["ANALYST_RISK_DETAIL", detailBefore], ["RELEASED_ASSESSMENT", releasedBefore]] as const) {
    const keys = keysOf(payload);
    for (const name of RISK_FACTS) assert.equal(keys.has(name), false, `${label}_PROJECTS_${name}`);
  }

  // Every fact written: neither read changes, because no projection adds them.
  await harness.updateFixtureDocument(RISK_UID, risk, {
    treatmentProgress: "In Progress",
    treatmentCompletedAt: "2026-11-20T09:00:00.000Z",
    treatmentCompletedBy: harness.users.riskOwner,
    treatmentEvidence: "Patched every host; the scan report is attached.",
    closedBy: harness.users.analyst,
    closureReason: "Treatment verified and the residual risk accepted.",
    decisionReviewDate: "2027-05-20",
    decisionReviewOutcome: "confirmed",
  });
  const written = await readRiskFacts(risk);
  assert.ok(written, "WRITTEN_RISK_MISSING");
  assert.equal(written.treatmentProgress, "In Progress", "TREATMENT_PROGRESS_NOT_STORED");
  assert.equal(written.decisionReviewOutcome, "confirmed", "DECISION_REVIEW_OUTCOME_NOT_STORED");
  assert.equal(written.decisionReviewDate, "2027-05-20", "DECISION_REVIEW_DATE_NOT_STORED");
  assert.equal((written.treatmentCompletedBy as Json | null)?.documentId, harness.users.riskOwner, "TREATMENT_COMPLETED_BY_NOT_LINKED");
  assert.equal((written.closedBy as Json | null)?.documentId, harness.users.analyst, "CLOSED_BY_NOT_LINKED");
  /*
   * Phase 20 (20-10): the analyst detail of a released risk carries the tracking group, which reads the progress and
   * completion facts by design. Every other part of the detail reads exactly as before.
   */
  const withoutTracking = (payload: Json) => {
    const { tracking: _tracking, ...rest } = payload.data as Json;
    return { ...payload, data: rest };
  };
  const detailAfter = await readJson(detailPath, harness.identities.analyst, "ANALYST_RISK_DETAIL");
  assert.deepEqual(withoutTracking(detailAfter), withoutTracking(detailBefore), "ANALYST_RISK_DETAIL_CHANGED");
  const trackingAfter = (detailAfter.data as Json).tracking as Json;
  assert.equal(trackingAfter.progressRecordedInCsrm, true, "TRACKING_PROGRESS_NOT_READ");
  assert.deepEqual(trackingAfter.completion, {
    at: "2026-11-20T09:00:00.000Z",
    by: { displayName: "Risk Owner", documentId: harness.users.riskOwner },
    part: null,
    statement: "Patched every host; the scan report is attached.",
  }, "TRACKING_COMPLETION_NOT_READ");
  assert.deepEqual(await readJson(releasedPath, harness.identities.owner, "RELEASED_ASSESSMENT"), releasedBefore, "RELEASED_ASSESSMENT_CHANGED");

  // Cleared again, so later cases in this file read the seeded risk as seeded.
  await harness.updateFixtureDocument(RISK_UID, risk, Object.fromEntries(RISK_FACTS.map((name) => [name, null])));
  const cleared = await readRiskFacts(risk);
  assert.ok(cleared, "CLEARED_RISK_MISSING");
  for (const name of RISK_FACTS) assert.equal(cleared[name] ?? null, null, `CLEARED_RISK_FACT_NOT_NULL_${name}`);
});

test("the Document Service refuses a value outside either enumeration and writes nothing (D-08, D-17)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const risk = fixtures.aggregate.risk;
  const before = await readRiskFacts(risk);
  assert.ok(before, "ENUM_RISK_MISSING");
  await assert.rejects(harness.updateFixtureDocument(RISK_UID, risk, { treatmentProgress: "Overdue" }), "TREATMENT_PROGRESS_OVERDUE_ACCEPTED");
  await assert.rejects(harness.updateFixtureDocument(RISK_UID, risk, { decisionReviewOutcome: "pending" }), "DECISION_REVIEW_OUTCOME_PENDING_ACCEPTED");
  assert.deepEqual(await readRiskFacts(risk), before, "REFUSED_ENUMERATION_CHANGED_THE_RISK");
  // Each enumeration's own values are accepted.
  for (const value of ["Not Started", "In Progress", "Complete"]) {
    await harness.updateFixtureDocument(RISK_UID, risk, { treatmentProgress: value });
    assert.equal((await readRiskFacts(risk))?.treatmentProgress, value, `TREATMENT_PROGRESS_${value}_NOT_STORED`);
  }
  for (const value of ["confirmed", "not-confirmed"]) {
    await harness.updateFixtureDocument(RISK_UID, risk, { decisionReviewOutcome: value });
    assert.equal((await readRiskFacts(risk))?.decisionReviewOutcome, value, `DECISION_REVIEW_OUTCOME_${value}_NOT_STORED`);
  }
  await harness.updateFixtureDocument(RISK_UID, risk, { treatmentProgress: null, decisionReviewOutcome: null });
});

const EVIDENCE_UID = "api::csrm-treatment-evidence.csrm-treatment-evidence";
const DELIVERY_UID = "api::csrm-reminder-delivery.csrm-reminder-delivery";

/** Record 1's evidence link tables and record 2's delivery link tables, by relation, as a fresh boot names them. */
const EVIDENCE_LINKS = {
  risk: ["csrm_treatment_evidence_risk_lnk", "csrm_risk_id"],
  assessment: ["csrm_treatment_evidence_assessment_lnk", "csrm_assessment_id"],
  progressNote: ["csrm_treatment_evidence_progress_note_lnk", "csrm_risk_history_event_id"],
  uploadedBy: ["csrm_treatment_evidence_uploaded_by_lnk", "idambox_user_id"],
  removedBy: ["csrm_treatment_evidence_removed_by_lnk", "idambox_user_id"],
} as const;
const DELIVERY_LINKS = {
  recipient: ["csrm_reminder_deliveries_recipient_lnk", "idambox_user_id"],
  notification: ["csrm_reminder_deliveries_notification_lnk", "csrm_notification_id"],
  risk: ["csrm_reminder_deliveries_risk_lnk", "csrm_risk_id"],
  assessment: ["csrm_reminder_deliveries_assessment_lnk", "csrm_assessment_id"],
} as const;

/** The scalar columns the delivery claim's raw insert sets, by attribute (research §R3). */
const CLAIM_COLUMNS = {
  documentId: "document_id",
  reminderKey: "reminder_key",
  kind: "kind",
  emailStatus: "email_status",
  emailAttempts: "email_attempts",
  createdAt: "created_at",
  updatedAt: "updated_at",
  publishedAt: "published_at",
} as const;

type PragmaRows = Array<Record<string, unknown>>;

async function pragma(sql: string): Promise<PragmaRows> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend: Core.Strapi) => (
    (backend.db as unknown as { connection: { raw: (statement: string) => Promise<PragmaRows> } }).connection.raw(sql)
  ));
}

type Knex = {
  (table: string): KnexQuery;
};
type KnexQuery = {
  insert: (row: Json) => KnexQuery;
  onConflict: (column: string) => { ignore: () => KnexQuery };
  returning: (column: string) => KnexQuery;
  transacting: (trx: unknown) => KnexQuery;
  where: (column: string, value: unknown) => KnexQuery;
  count: (spec: Json) => KnexQuery;
  del: () => KnexQuery;
  then: Promise<unknown>["then"];
};

async function countDeliveries(key: string): Promise<number> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend: Core.Strapi) => {
    const knex = (backend.db as unknown as { connection: Knex }).connection;
    const [row] = await (knex("csrm_reminder_deliveries").where("reminder_key", key).count({ total: "*" }) as unknown as Promise<Array<{ total: unknown }>>);
    return Number(row?.total ?? Number.NaN);
  });
}

test("a fresh boot creates csrm_treatment_evidence and csrm_reminder_deliveries with their unidirectional link tables and a real unique index on reminder_key (D-01, D-18, D-27)", async () => {
  const harness = await harnessPromise;
  for (const [uid, table, links] of [[EVIDENCE_UID, "csrm_treatment_evidence", EVIDENCE_LINKS], [DELIVERY_UID, "csrm_reminder_deliveries", DELIVERY_LINKS]] as const) {
    const columns = await harness.listTableColumns(table);
    assert.ok(columns.includes("document_id"), `TABLE_MISSING_${table}`);
    const attributes = await metadataAttributes(uid);
    for (const [name, [linkTable, targetColumn]] of Object.entries(links)) {
      const attribute = attributes[name];
      assert.ok(attribute, `${table}_RELATION_MISSING_${name}`);
      assert.equal(attribute.relation, "manyToOne", `${table}_RELATION_${name}`);
      assert.equal(attribute.inversedBy ?? null, null, `${table}_RELATION_NOT_UNIDIRECTIONAL_${name}`);
      assert.equal(attribute.joinTable?.name, linkTable, `${table}_LINK_TABLE_${name}`);
      const linkColumns = await harness.listTableColumns(linkTable);
      assert.ok(linkColumns.includes(targetColumn), `${linkTable}_TARGET_COLUMN_MISSING_${targetColumn}`);
    }
  }
  // Evidence holds Phase 14's file, scan, removal and event facts and no AI fact (D-18).
  const evidenceColumns = await harness.listTableColumns("csrm_treatment_evidence");
  for (const column of ["file_name", "file_type", "byte_size", "sha_256", "uploader_part", "uploaded_at", "scan_status", "scan_checked_at", "scan_engine", "scan_detection", "scan_attempts", "removed_at", "event_log"]) {
    assert.ok(evidenceColumns.includes(column), `EVIDENCE_COLUMN_MISSING_${column}`);
  }
  assert.equal(evidenceColumns.some((column) => /^ai_/.test(column)), false, "EVIDENCE_HAS_AN_AI_COLUMN");
  const deliveryColumns = await harness.listTableColumns("csrm_reminder_deliveries");
  for (const column of ["reminder_key", "kind", "period_key", "email_status", "email_skip_reason", "email_attempts", "email_last_attempt_at", "email_sent_at", "email_error_code"]) {
    assert.ok(deliveryColumns.includes(column), `DELIVERY_COLUMN_MISSING_${column}`);
  }
  // The unique index is real: index_list names a unique index whose only column is reminder_key.
  const indexes = await pragma("PRAGMA index_list(csrm_reminder_deliveries)");
  const keyIndexes: string[] = [];
  for (const index of indexes) {
    if (Number(index.unique) !== 1) continue;
    const name = String(index.name);
    assert.ok(/^[A-Za-z0-9_]+$/.test(name), `INDEX_NAME_UNEXPECTED_${name}`);
    const indexColumns = (await pragma(`PRAGMA index_info(${name})`)).map((row) => String(row.name));
    if (indexColumns.length === 1 && indexColumns[0] === "reminder_key") keyIndexes.push(name);
  }
  assert.equal(keyIndexes.length, 1, `REMINDER_KEY_UNIQUE_INDEX_${JSON.stringify(indexes)}`);
  // Every relation is unidirectional: none of the targets gains an attribute for either type.
  for (const target of ["api::idambox-user.idambox-user", RISK_UID, "api::csrm-assessment.csrm-assessment", "api::csrm-notification.csrm-notification", "api::csrm-risk-history-event.csrm-risk-history-event"]) {
    const attributes = await metadataAttributes(target);
    for (const [name, attribute] of Object.entries(attributes)) {
      assert.equal(attribute.target === EVIDENCE_UID || attribute.target === DELIVERY_UID, false, `TARGET_GAINED_AN_INVERSE_${target}_${name}`);
    }
  }
});

test("the delivery claim's raw insert names only mapped columns, so a renamed column fails here (17-RESEARCH Pitfall 5)", async () => {
  const attributes = await metadataAttributes(DELIVERY_UID) as Record<string, MetadataAttribute & { columnName?: string }>;
  for (const [name, column] of Object.entries(CLAIM_COLUMNS)) {
    assert.ok(attributes[name], `DELIVERY_ATTRIBUTE_MISSING_${name}`);
    assert.equal(attributes[name].columnName, column, `DELIVERY_COLUMN_NAME_${name}`);
  }
});

test("inside one transaction, the claim returns one id for a new key, none for the same key again, and the transaction goes on; one row commits (D-27; research §R3)", async () => {
  const harness = await harnessPromise;
  const key = "tds:r:u:2026-10-08";
  assert.equal(await countDeliveries(key), 0, "CLAIM_KEY_ALREADY_PRESENT");
  const outcome = await harness.withBackendFixture(async (backend: Core.Strapi) => {
    const knex = (backend.db as unknown as { connection: Knex }).connection;
    return (backend.db as unknown as { transaction: <T>(action: (context: { trx: unknown }) => Promise<T>) => Promise<T> }).transaction(async ({ trx }) => {
      const claim = (documentId: string) => {
        const now = new Date();
        return knex("csrm_reminder_deliveries")
          .insert({ document_id: documentId, reminder_key: key, kind: "treatment-due-soon", email_status: "pending", email_attempts: 0, created_at: now, updated_at: now, published_at: now })
          .onConflict("reminder_key").ignore()
          .returning("id")
          .transacting(trx) as unknown as Promise<Array<{ id: unknown } | number>>;
      };
      const first = await claim("claim-test-first");
      const second = await claim("claim-test-second");
      // A later statement in the same transaction still runs: nothing aborted it.
      const [row] = await (knex("csrm_reminder_deliveries").where("reminder_key", key).count({ total: "*" }).transacting(trx) as unknown as Promise<Array<{ total: unknown }>>);
      return { first, second, inside: Number(row?.total ?? Number.NaN) };
    });
  });
  assert.equal(outcome.first.length, 1, `FIRST_CLAIM_RETURNED_${JSON.stringify(outcome.first)}`);
  assert.equal(outcome.second.length, 0, `SECOND_CLAIM_RETURNED_${JSON.stringify(outcome.second)}`);
  assert.equal(outcome.inside, 1, "CLAIM_COUNT_INSIDE_THE_TRANSACTION");
  assert.equal(await countDeliveries(key), 1, "CLAIM_COUNT_AFTER_COMMIT");
  // The row reads through the Document Service as the claim wrote it.
  const stored = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(DELIVERY_UID as never).findMany({ filters: { reminderKey: { $eq: key } }, fields: ["reminderKey", "kind", "emailStatus", "emailAttempts"] } as never) as unknown as Promise<Json[]>
  ));
  assert.deepEqual(stored.map((row) => [row.reminderKey, row.kind, row.emailStatus, row.emailAttempts]), [[key, "treatment-due-soon", "pending", 0]], "CLAIMED_ROW_READ");
  await harness.withBackendFixture(async (backend: Core.Strapi) => {
    await ((backend.db as unknown as { connection: Knex }).connection("csrm_reminder_deliveries").where("reminder_key", key).del() as unknown as Promise<unknown>);
  });
});

test("neither type mounts a content-API route: no harness identity reaches one (D-01)", async () => {
  const harness = await harnessPromise;
  const identities = Object.values(harness.identities);
  assert.ok(identities.length > 1, "PROBE_HAS_NO_IDENTITIES");
  for (const identity of identities) {
    for (const probePath of ["/api/csrm-treatment-evidences", "/api/csrm-reminder-deliveries", "/api/csrm-treatment-evidences/any-document-id", "/api/csrm-reminder-deliveries/any-document-id"]) {
      const response = await harness.request({ path: probePath, identity });
      await response.arrayBuffer();
      assert.equal(response.status, 404, `CORE_ROUTE_ANSWERED_${probePath}_${identity}_${response.status}`);
    }
  }
  const mounted = harness.listMountedContentApiRoutes();
  for (const route of [...mounted.applicationRoutes, ...mounted.rootRoutes]) {
    assert.equal(route.path.startsWith("/api/csrm-treatment-evidence") || route.path.startsWith("/api/csrm-reminder-deliver"), false, `CORE_ROUTE_MOUNTED_${route.path}`);
  }
});

const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";

type HistoryRead = Awaited<ReturnType<typeof readRiskHistory>>;

/** Writes each entry in one transaction, as an act does, and returns the rows' documentIds. */
async function recordInTransaction(entries: readonly Json[]): Promise<string[]> {
  const harness = await harnessPromise;
  return harness.withBackendFixture(async (backend: Core.Strapi) => (
    (backend.db as unknown as { transaction: <T>(action: () => Promise<T>) => Promise<T> }).transaction(async () => {
      const ids: string[] = [];
      for (const entry of entries) ids.push(await recordRiskHistory(backend, entry as unknown as RiskHistoryEntry));
      return ids;
    })
  ));
}

async function readHistory(riskDocumentId: string): Promise<HistoryRead> {
  const harness = await harnessPromise;
  return harness.withBackendFixture((backend: Core.Strapi) => readRiskHistory(backend, { riskDocumentId, pageSize: 100 }));
}

test("post-release history: a scheduled-run status change with no actor and a progress note write in one transaction and read back by name (D-19)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const risk = fixtures.aggregate.risk;
  const assessment = fixtures.releaseFacts.complete;
  const base = { riskDocumentId: risk, assessmentDocumentId: assessment };
  const [statusRow, noteRow] = await recordInTransaction([
    { ...base, kind: "status-derived", sourceKind: "scheduled-run", actorDocumentId: null, changes: { fields: [{ field: "treatmentStatus", from: "In Progress", to: "Overdue" }] } },
    { ...base, kind: "progress-noted", sourceKind: "post-release", actorDocumentId: harness.users.riskOwner, reason: "Two hosts left to patch.", changes: { fields: [], actorPart: "treatment-owner" } },
  ]);
  const page = await readHistory(risk);
  const status = page.events.find((event) => event.id === statusRow);
  assert.ok(status, "SCHEDULED_ROW_NOT_READ");
  assert.deepEqual(
    { kind: status.kind, sourceKind: status.sourceKind, actor: status.actor, reason: status.reason, changes: status.changes },
    { kind: "status-derived", sourceKind: "scheduled-run", actor: null, reason: null, changes: { schemaVersion: 1, fields: [{ field: "treatmentStatus", from: "In Progress", to: "Overdue" }] } },
    "SCHEDULED_ROW_READ",
  );
  const note = page.events.find((event) => event.id === noteRow);
  assert.ok(note, "NOTE_ROW_NOT_READ");
  assert.equal(note.kind, "progress-noted", "NOTE_KIND");
  assert.equal(note.sourceKind, "post-release", "NOTE_SOURCE");
  assert.equal(note.reason, "Two hosts left to patch.", "NOTE_TEXT_NOT_IN_REASON");
  assert.equal(note.actor?.documentId, harness.users.riskOwner, "NOTE_ACTOR");
  // The served envelope is the contract's RiskHistoryChanges: the stored part stays in the row.
  assert.deepEqual(note.changes, { schemaVersion: 1, fields: [] }, "NOTE_CHANGES_SERVED_BEYOND_THE_CONTRACT");
  const stored = await harness.withBackendFixture((backend: Core.Strapi) => (
    backend.documents(HISTORY_UID as never).findOne({ documentId: noteRow, fields: ["changes"] } as never) as unknown as Promise<Json | null>
  ));
  assert.deepEqual(stored?.changes, { schemaVersion: 1, fields: [], actorPart: "treatment-owner" }, "NOTE_PART_NOT_STORED");
  // A refused entry rolls back the whole act: a person on a scheduled-run row writes nothing, the valid row before it neither.
  const before = page.pagination.total;
  await assert.rejects(recordInTransaction([
    { ...base, kind: "status-derived", sourceKind: "scheduled-run", actorDocumentId: null, changes: { fields: [{ field: "treatmentStatus", from: "Overdue", to: "In Progress" }] } },
    { ...base, kind: "status-derived", sourceKind: "scheduled-run", actorDocumentId: harness.users.analyst, changes: { fields: [{ field: "treatmentStatus", from: "Overdue", to: "In Progress" }] } },
  ]), { name: "RiskHistoryError" }, "PERSON_ON_SCHEDULED_RUN_ACCEPTED");
  assert.equal((await readHistory(risk)).pagination.total, before, "REFUSED_ACT_WROTE_A_ROW");
});

test("post-release history: every earlier kind still writes and reads as before, and a stored kind off the contract still reads unrecognised (Phase 18 ruling 8)", async () => {
  const harness = await harnessPromise;
  const fixtures = await harness.seedAssessmentWorkflowFixtures();
  const risk = fixtures.aggregate.risk;
  const base = { riskDocumentId: risk, assessmentDocumentId: fixtures.releaseFacts.complete, actorDocumentId: harness.users.analyst, sourceKind: "analyst" };
  const control = { documentId: fixtures.aggregate.controlImplementation, controlNumber: "CTL-AGG", name: "Aggregate control" };
  const earlier: Json[] = [
    { ...base, kind: "created", changes: { fields: [{ field: "riskStatement", from: null, to: "Aggregate risk" }] } },
    { ...base, kind: "updated", changes: { fields: [{ field: "riskStatement", from: "Aggregate risk", to: "Aggregate risk, restated" }] } },
    { ...base, kind: "withdrawn", reason: "Duplicate of another risk", changes: { fields: [] } },
    { ...base, kind: "reinstated", reason: "Not a duplicate after all", changes: { fields: [] } },
    { ...base, kind: "control-implementation-added", changes: { fields: [{ field: "controlStatus", from: null, to: "Planned" }], control } },
    { ...base, kind: "control-implementation-updated", changes: { fields: [{ field: "controlStatus", from: "Planned", to: "Existing" }], control } },
    { ...base, kind: "control-implementation-removed", changes: { fields: [{ field: "controlStatus", from: "Existing", to: null }], control } },
  ];
  const ids = await recordInTransaction(earlier);
  const page = await readHistory(risk);
  for (const [index, id] of ids.entries()) {
    const read = page.events.find((event) => event.id === id);
    assert.ok(read, `EARLIER_ROW_NOT_READ_${String(earlier[index].kind)}`);
    assert.equal(read.kind, earlier[index].kind, `EARLIER_KIND_${String(earlier[index].kind)}`);
    assert.equal(read.sourceKind, "analyst", `EARLIER_SOURCE_${String(earlier[index].kind)}`);
    assert.equal(read.actor?.documentId, harness.users.analyst, `EARLIER_ACTOR_${String(earlier[index].kind)}`);
    assert.ok(read.changes, `EARLIER_CHANGES_${String(earlier[index].kind)}`);
  }
  // A stored kind and source the contract does not hold, written past the writer, read as unrecognised; never hidden.
  const offContract = await harness.withBackendFixture(async (backend: Core.Strapi) => {
    const created = await (backend.documents(HISTORY_UID as never) as unknown as { create: (input: { data: Json }) => Promise<{ documentId: string }> }).create({
      data: { kind: "reassessed", sourceKind: "nightly", occurredAt: new Date().toISOString(), risk, assessment: fixtures.releaseFacts.complete, undo: false, changes: { schemaVersion: 1, fields: [] } },
    });
    return created.documentId;
  });
  const offRead = (await readHistory(risk)).events.find((event) => event.id === offContract);
  assert.ok(offRead, "OFF_CONTRACT_ROW_HIDDEN");
  assert.deepEqual([offRead.kind, offRead.sourceKind, offRead.actor], ["unrecognised", "unrecognised", null], "OFF_CONTRACT_ROW_READ");
});
