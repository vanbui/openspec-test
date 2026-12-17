import { logSecurityEvent, type SecurityEventLogger } from "../../../csrm/audit/security-event-log";
import { isActiveRisk } from "../../../csrm/active-risk";
import { findEligiblePeopleNamed, selectedRows } from "../../../csrm/people/eligible-person";
import { RiskChangesError, saveRiskChanges, type RiskChangesResult } from "../../../csrm/risk-table/risk-changes";
import {
  assertNoRiskImportDrift,
  buildRiskImportErrorReport,
  buildRiskImportTemplate,
  issueRiskImportPreview,
  issueRiskImportResult,
  readRiskImportFile,
  RISK_IMPORT_VOCABULARY_KINDS,
  RiskImportError,
  riskImportChangesBody,
  riskImportPreviewForCommit,
  riskImportSpec,
  type RiskImportAssessment,
  type RiskImportFile,
  type RiskImportOutcome,
  type RiskImportRecord,
  type RiskImportRiskState,
  type RiskImportRowState,
  type RiskImportTable,
} from "../../../csrm/risk-table/risk-import";
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, type ImportCell, type ImportFile, type ImportFileFormat } from "../../../csrm/spreadsheets/import-file";
import { stripNeutraliserMark } from "../../../platform/spreadsheets/neutralise";
import type { ConvertLookups, LookupResult } from "../../../csrm/spreadsheets/value-convert";
import { readImportUpload } from "../../csrm-administration/services/administration-workflow";
import { loadOpenAcceptanceRound } from "./acceptance-round-fact";
import { MAX_ASSESSMENT_RISKS } from "./assessment-scope";
import { assertAssessmentEditable, type AssessmentMutationStrapi } from "./assessment-workflow";
import { loadOpenResponseRound } from "./response-rounds";

/*
 * Phase 18 (18-09; D-23, D-25; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "Import of an Assessment's
 * Risks and Mitigation Controls"; phase-19-import-tolerance.md, its Phase 18 amendment): the risk import's four
 * operations over 18-08's pure services. This module loads what they classify against and writes through 18-07's one
 * bulk core; the controller maps the refusals.
 *
 * - **Preview.** The assessment (404), the one guard for the actor (409 with its reason), then Phase 19's upload reader
 *   and bounds, the table's headers, the lookups the file's cells name, and the rows classified; the preview record is
 *   kept, bound to the actor, the assessment and the table, with the file's digest.
 * - **Commit.** The confirmation, the record (409 IMPORT_REVIEW_EXPIRED), the file's digest (409 IMPORT_PREVIEW_CHANGED,
 *   the G-6 ruling's status), then saveRiskChanges with source `import`, the record's changes as the body and the drift
 *   check under the lock (409 RISK_IMPORT_DRIFTED), one `import.committed` line and the result record.
 * - **Template and error report.** 18-08's files; neither writes an event.
 */

type RecordValue = Record<string, unknown>;
type DocumentService = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
};
export type RiskImportStrapi = AssessmentMutationStrapi & { log: SecurityEventLogger };

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const RISK_UID = "api::csrm-risk.csrm-risk";
const RISK_TYPE_UID = "api::csrm-risk-type.csrm-risk-type";
/* The Administration list's bound on Risk Types (ADMINISTRATION_MAX_RECORDS), so every retired type is read. */
const RETIRED_RISK_TYPES_READ_LIMIT = 65_536;
/*
 * 18-REVIEW BI-01: each record kind the risk columns link (the vocabulary's `recordKind`, by its `name`) and the control
 * library (by its control number), read exactly, one constant SELECT of csrm's own table
 * (draft and publish off, so every row is the document): the name or control number equal to the cell, both sides
 * lower-cased, by equality. Strapi's `$eqi` is `LOWER(col) LIKE LOWER(?)` with no escape, so `%` and `_` were wildcards
 * and a trailing backslash failed on PostgreSQL. Two rows mean "more than one".
 */
const RECORD_BY_NAME_SQL: Readonly<Record<string, string>> = Object.freeze({
  "risk-type": "SELECT document_id, name FROM csrm_risk_types WHERE LOWER(name) = LOWER(?) ORDER BY document_id ASC LIMIT 2",
  "information-system": "SELECT document_id, name FROM csrm_information_systems WHERE LOWER(name) = LOWER(?) ORDER BY document_id ASC LIMIT 2",
  "information-asset": "SELECT document_id, name FROM csrm_information_assets WHERE LOWER(name) = LOWER(?) ORDER BY document_id ASC LIMIT 2",
});
const CONTROL_BY_NUMBER_SQL = "SELECT document_id, control_number, name FROM csrm_controls WHERE LOWER(control_number) = LOWER(?) ORDER BY document_id ASC LIMIT 2";

function exactRows(strapi: RiskImportStrapi, sql: string, value: string): Promise<Array<Record<string, unknown>>> {
  return Promise.resolve((strapi as unknown as { db: { connection: { raw: (sql: string, bindings: readonly unknown[]) => PromiseLike<unknown> } } })
    .db.connection.raw(sql, [value])).then(selectedRows);
}

/** The longest name or number a lookup reads; a longer cell names nothing. */
const LOOKUP_MAX_LENGTH = 255;
const RECORD_TOKEN = /^sha256:[a-f0-9]{64}$/;

/** The URL segment of each table, as the operations serve it. */
export const RISK_IMPORT_TABLE_SEGMENTS: Readonly<Record<RiskImportTable, string>> = Object.freeze({ risks: "risks", "mitigation-controls": "mitigation_controls" });

/** A refusal of the confirmation, in Phase 19's words and reason (19-13). */
export class RiskImportConfirmationError extends Error {
  readonly status = 400;
  readonly reason = "INVALID_IMPORT_CONFIRMATION";
  constructor() {
    super("Review and confirm the import before applying it.");
    this.name = "RiskImportConfirmationError";
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documents(strapi: unknown, uid: string): DocumentService {
  return (strapi as { documents: (uid: string) => DocumentService }).documents(uid);
}

function relationId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

/* A stored instant as one comparable text, whichever form the document service returns it in. */
function instant(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** The relations a risk row names, by documentId, and its control implementations with theirs. */
/*
 * The Phase 18 code review amendment R3 (BI-02): each relation's name beside its documentId (a person's displayName, a
 * record's name), so the preview names the stored side of a change (oldText). The drift check and the commit read the
 * documentId alone (normaliseBaseValue), so neither changes.
 */
const IMPORT_RISK_POPULATE = {
  riskType: { fields: ["documentId", "name"] },
  riskOwner: { fields: ["documentId", "displayName"] },
  informationSystemImpacted: { fields: ["documentId", "name"] },
  informationAssetImpacted: { fields: ["documentId", "name"] },
  treatmentOwner: { fields: ["documentId", "displayName"] },
  executiveApprover: { fields: ["documentId", "displayName"] },
  controlImplementations: { populate: { control: { fields: ["documentId"] }, controlOwner: { fields: ["documentId", "displayName"] } } },
} as const;

/**
 * One stored risk as the import classifies it and the drift check compares it: its number, whether it is withdrawn, its
 * `updatedAt`, its values (relations by documentId) and each control implementation's. The preview and the commit's
 * check read through this one function, so both sides compare the same form.
 */
export function riskImportStateOf(risk: RecordValue): RiskImportRiskState {
  const implementations = Array.isArray(risk.controlImplementations) ? risk.controlImplementations.filter(isRecord) : [];
  return {
    documentId: String(risk.documentId),
    riskNumber: typeof risk.riskNumber === "string" ? risk.riskNumber : null,
    withdrawn: !isActiveRisk(risk),
    updatedAt: instant(risk.updatedAt),
    values: risk,
    controls: implementations.flatMap((implementation) => {
      const controlId = relationId(implementation.control);
      return controlId ? [{ controlId, implementationId: String(implementation.documentId), updatedAt: instant(implementation.updatedAt), values: implementation }] : [];
    }),
  };
}

type ImportContext = { assessment: RecordValue; risks: RecordValue[]; importAssessment: RiskImportAssessment };

/** The assessment and every one of its risks, or 404. */
async function loadImportContext(strapi: RiskImportStrapi, assessmentDocumentId: string): Promise<ImportContext> {
  const assessment = await documents(strapi, ASSESSMENT_UID).findOne({ documentId: assessmentDocumentId, populate: { assessmentRequest: { fields: ["documentId"] } } });
  if (!assessment) throw new RiskImportError(404, "CSRM assessment was not found.");
  const risks = await documents(strapi, RISK_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
    sort: ["riskNumber:asc"],
    populate: IMPORT_RISK_POPULATE,
    limit: MAX_ASSESSMENT_RISKS + 1,
  });
  if (risks.length > MAX_ASSESSMENT_RISKS) throw new RiskImportError(409, "CSRM assessment Risk limit is exceeded.", "ASSESSMENT_RISK_LIMIT");
  return {
    assessment,
    risks,
    importAssessment: {
      assessmentNumber: typeof assessment.assessmentNumber === "string" ? assessment.assessmentNumber : String(assessment.documentId),
      riskCount: risks.length,
      risks: risks.map(riskImportStateOf),
      retiredRiskTypeIds: await loadRetiredRiskTypeIds(strapi),
    },
  };
}

/*
 * Phase 22 (22-09; D-18; ruling 12): the retired Risk Types, so a row that newly chooses one is rejected with
 * RISK_TYPE_RETIRED and never applied. The commit applies only the preview's valid rows, through the bulk core, which
 * reads the types again under the request lock, so a type retired between the preview and the commit refuses the commit.
 */
async function loadRetiredRiskTypeIds(strapi: RiskImportStrapi): Promise<ReadonlySet<string>> {
  const retired = await documents(strapi, RISK_TYPE_UID).findMany({ filters: { isActive: { $eq: false } }, fields: ["documentId"], limit: RETIRED_RISK_TYPES_READ_LIMIT });
  return new Set(retired.flatMap((type) => (typeof type.documentId === "string" ? [type.documentId] : [])));
}

/* The one guard for the actor, with both round facts and the risks' actor facts attached, as every loader of it does. */
async function assertImportEditable(strapi: RiskImportStrapi, context: ImportContext, assessmentDocumentId: string, actor: string): Promise<void> {
  assertAssessmentEditable({
    assessment: {
      ...context.assessment,
      risks: context.risks,
      openResponseRound: await loadOpenResponseRound(strapi as never, assessmentDocumentId),
      openAcceptanceRound: await loadOpenAcceptanceRound(strapi as never, assessmentDocumentId),
    },
    actor: { documentId: actor },
  });
}

function cellText(cell: ImportCell | undefined): string {
  if (cell === null || cell === undefined) return "";
  return typeof cell === "boolean" ? (cell ? "TRUE" : "FALSE") : String(cell);
}

/* A typed name or number as the lookups key it: the neutraliser's mark stripped, trimmed, lower case. */
function lookupKey(text: string): string {
  return stripNeutraliserMark(text).trim().toLocaleLowerCase("en-AU");
}

function lookupResult(matches: ReadonlyArray<{ id: string; label: string }> | undefined): LookupResult {
  if (!matches || matches.length === 0) return { kind: "none" };
  return matches.length === 1 ? { kind: "match", id: matches[0].id, label: matches[0].label } : { kind: "many" };
}

/*
 * The lookups the file's cells name (D-19), read before the rows are classified, so the classification stays pure: each
 * distinct person (eligible people only, exactly by display name), linked record (by name, per record kind) and control
 * (by control number), compared case-insensitively. Two matches are "more than one", never guessed between.
 */
async function loadLookups(strapi: RiskImportStrapi, table: RiskImportTable, file: ImportFile, mapping: readonly (string | null)[]): Promise<ConvertLookups> {
  const spec = riskImportSpec(table);
  const columns = new Map(spec.columns.map((column) => [column.field, column]));
  const people = new Set<string>();
  const records = new Map<string, Set<string>>();
  const controls = new Set<string>();
  mapping.forEach((field, index) => {
    const column = field === null ? undefined : columns.get(field);
    if (!column) return;
    for (const row of file.rows) {
      const text = stripNeutraliserMark(cellText(row.cells[index])).trim();
      if (text === "" || text.length > LOOKUP_MAX_LENGTH) continue;
      if (column.kind === "person") people.add(text);
      else if (column.kind === "record" && typeof column.recordKind === "string") records.set(column.recordKind, (records.get(column.recordKind) ?? new Set()).add(text));
      else if (table === "mitigation-controls" && column.field === "controlNumber") controls.add(text);
    }
  });

  const peopleFound = await findEligiblePeopleNamed(strapi as never, [...people]);
  const recordsFound = new Map<string, Map<string, Array<{ id: string; label: string }>>>();
  for (const [kind, names] of records) {
    const sql = RECORD_BY_NAME_SQL[kind];
    if (!sql) continue;
    const found = new Map<string, Array<{ id: string; label: string }>>();
    for (const name of names) {
      const rows = await exactRows(strapi, sql, name);
      found.set(lookupKey(name), rows.map((row) => ({ id: String(row.document_id), label: String(row.name) })));
    }
    recordsFound.set(kind, found);
  }
  const controlsFound = new Map<string, Array<{ id: string; label: string }>>();
  for (const number of controls) {
    const rows = await exactRows(strapi, CONTROL_BY_NUMBER_SQL, number);
    controlsFound.set(lookupKey(number), rows.map((row) => ({ id: String(row.document_id), label: [row.control_number, row.name].filter((part) => typeof part === "string" && part !== "").join(" · ") })));
  }
  return {
    person: (name) => lookupResult(peopleFound.get(lookupKey(name))?.map((person) => ({ id: person.documentId, label: person.displayName }))),
    record: (kind, name) => lookupResult(recordsFound.get(kind)?.get(lookupKey(name))),
    control: (number) => lookupResult(controlsFound.get(lookupKey(number))),
  };
}

export type RiskImportPreviewData = {
  previewDigest: string;
  fileName: string;
  table: string;
  summary: Record<RiskImportRowState, number>;
  rows: RecordValue[];
  warnings: readonly string[];
  notes: readonly string[];
  limits: { maxBytes: number; maxRows: number };
};

/** POST …/risk_imports/{table}/preview (see the module comment). */
export async function previewRiskImport(strapi: RiskImportStrapi, input: { assessmentDocumentId: string; actor: string; table: RiskImportTable; uploads: unknown }): Promise<RiskImportPreviewData> {
  const context = await loadImportContext(strapi, input.assessmentDocumentId);
  await assertImportEditable(strapi, context, input.assessmentDocumentId, input.actor);
  const upload = await readImportUpload(input.uploads);
  // 18-REVIEW BI-07: the one exported reader (risk-import.ts), with the lookups loaded once the header match is known.
  const preview = await readRiskImportFile({
    table: input.table, bytes: upload.bytes, fileName: upload.fileName, mimeType: upload.mimeType || null, assessment: context.importAssessment,
    lookups: (file, mapping) => loadLookups(strapi, input.table, file, mapping),
  });
  const previewDigest = issueRiskImportPreview({
    actorDocumentId: input.actor,
    assessmentDocumentId: input.assessmentDocumentId,
    table: input.table,
    fileDigest: upload.digest,
    format: preview.format,
    rows: preview.rows,
  });
  return {
    previewDigest,
    fileName: upload.fileName,
    table: RISK_IMPORT_TABLE_SEGMENTS[input.table],
    summary: { ...preview.counts },
    // The record's facts (each target's updatedAt and the implementation it names) stay in Strapi.
    rows: preview.rows.map((row) => ({
      rowNumber: row.rowNumber,
      state: row.state,
      riskId: row.riskId,
      riskNumber: row.riskNumber,
      controlNumber: row.controlNumber,
      changes: row.changes,
      issues: row.issues,
    })),
    warnings: preview.warnings,
    notes: preview.notes,
    limits: { maxBytes: IMPORT_MAX_BYTES, maxRows: IMPORT_MAX_ROWS },
  };
}

const OUTCOMES: Readonly<Record<RiskImportRowState, RiskImportOutcome>> = Object.freeze({ create: "created", update: "updated", unchanged: "unchanged", rejected: "rejected" });

export type RiskImportCommitData = {
  resultToken: string;
  batchId: string;
  counts: Record<RiskImportOutcome, number>;
};

/* The risk numbers a refused act names: drift's own list, or the stale cells' risks as the record names them. */
function driftedFromConflict(record: RiskImportRecord, error: RiskChangesError): RiskImportError {
  const numbers = new Map(record.rows.flatMap((row) => (row.riskId !== null && row.riskNumber !== null ? [[row.riskId, row.riskNumber] as const] : [])));
  // R5: every stale risk, not only those of the first 5,000 conflicts the bulk refusal serves.
  const drifted = [...new Set(error.staleRiskIds.map((riskId) => numbers.get(riskId) ?? riskId))].sort();
  return new RiskImportError(409, "CSRM risk import targets changed after its preview.", "RISK_IMPORT_DRIFTED", { driftedRiskNumbers: drifted });
}

/** POST …/risk_imports/{table}/commit (see the module comment). `eventActor` is resolved before anything is written. */
export async function commitRiskImport(strapi: RiskImportStrapi, input: {
  assessmentDocumentId: string;
  actor: string;
  eventActor: { documentId: string; displayName: string };
  /** 18-REVIEW BB-04: the caller's isHumanSecurityAnalyst fact, for the bulk core. */
  humanAnalyst: boolean;
  table: RiskImportTable;
  uploads: unknown;
  previewDigest: unknown;
  confirmed: unknown;
}): Promise<RiskImportCommitData> {
  if (input.confirmed !== "true" || typeof input.previewDigest !== "string" || !RECORD_TOKEN.test(input.previewDigest)) throw new RiskImportConfirmationError();
  // 18-REVIEW BI-09: the specification's 404 for an assessment that does not exist, before the upload is read, in the
  // preview's own words (loadImportContext). Every analyst reads every assessment, so it reveals nothing.
  if (!await documents(strapi, ASSESSMENT_UID).findOne({ documentId: input.assessmentDocumentId, fields: ["documentId"] })) {
    throw new RiskImportError(404, "CSRM assessment was not found.");
  }
  const upload = await readImportUpload(input.uploads);
  const record = riskImportPreviewForCommit(input.previewDigest, input.actor, input.assessmentDocumentId, input.table, upload.digest);
  let result: RiskChangesResult;
  try {
    result = await saveRiskChanges(strapi, {
      assessmentDocumentId: input.assessmentDocumentId,
      actor: input.actor,
      body: riskImportChangesBody(record),
      source: { kind: "import" },
      humanAnalyst: input.humanAnalyst,
      // Drift is decided under the assessment's lock, on the risks the act names, before any write (D-23; T-18-25).
      assertBeforeWrite: (loaded) => assertNoRiskImportDrift(record, { risks: loaded.map(riskImportStateOf) }),
    });
  } catch (error) {
    // A cell another analyst changed since the preview is drift too: the record's bases no longer describe the data.
    if (error instanceof RiskChangesError && error.reason === "RISK_CHANGES_CONFLICT") throw driftedFromConflict(record, error);
    throw error;
  }
  const counts: Record<RiskImportOutcome, number> = { created: 0, updated: 0, unchanged: 0, rejected: 0 };
  for (const row of record.rows) counts[OUTCOMES[row.state]] += 1;
  // 18-REVIEW BI-08: the format the reader decided at the preview, kept in its record (the digest proves the same bytes).
  const format = record.format;
  const resultToken = issueRiskImportResult({
    actorDocumentId: input.actor,
    assessmentDocumentId: input.assessmentDocumentId,
    table: input.table,
    fileDigest: upload.digest,
    fileName: upload.fileName,
    format,
    rows: record.rows.map((row) => ({ rowNumber: row.rowNumber, outcome: OUTCOMES[row.state], issues: row.issues })),
  });
  // One import.committed line after the commit (D-18; the Phase 18 amendment's "The commit event"): never a cell value.
  logSecurityEvent(strapi.log, {
    name: "import.committed",
    actor: input.eventActor,
    collection: RISK_IMPORT_VOCABULARY_KINDS[input.table],
    fileName: upload.fileName,
    sha256: upload.digest,
    format,
    counts: { ...counts, ambiguous: 0, skipped: 0 },
    subject: { kind: "risk-assessment", documentId: input.assessmentDocumentId },
    outcome: "committed",
  });
  return { resultToken, batchId: result.batchId, counts };
}

/** The template's one query parameter, `format`, and nothing else. */
export function parseRiskImportTemplateQuery(query: unknown): ImportFileFormat {
  if (!isRecord(query) || Object.keys(query).length !== 1 || (query.format !== "csv" && query.format !== "xlsx")) {
    throw new RiskImportError(400, "CSRM risk import template query is invalid.");
  }
  return query.format;
}

/** GET …/risk_imports/{table}/template: the assessment must exist; the file names no record and writes no event. */
export async function riskImportTemplate(strapi: RiskImportStrapi, input: { assessmentDocumentId: string; table: RiskImportTable; query: unknown }): Promise<RiskImportFile> {
  const format = parseRiskImportTemplateQuery(input.query);
  const assessment = await documents(strapi, ASSESSMENT_UID).findOne({ documentId: input.assessmentDocumentId, fields: ["documentId"] });
  if (!assessment) throw new RiskImportError(404, "CSRM assessment was not found.");
  return buildRiskImportTemplate(input.table, format);
}

const ERROR_REPORT_FIELDS: ReadonlySet<string> = new Set(["previewDigest", "resultToken", "timeZone"]);

/** POST …/risk_imports/{table}/error_report: rebuilt from the upload and Strapi's own record of it; no event. */
export async function riskImportErrorReport(strapi: RiskImportStrapi, input: { assessmentDocumentId: string; actor: string; table: RiskImportTable; uploads: unknown; body: unknown }): Promise<RiskImportFile & { rowCount: number }> {
  // Issues come only from Strapi's own records (19 D-32): any field but these three is refused.
  const body = input.body === undefined ? {} : input.body;
  if (!isRecord(body) || Object.keys(body).some((key) => !ERROR_REPORT_FIELDS.has(key))) {
    throw new RiskImportError(400, "Choose the reviewed file again, with its review or its result.", "INVALID_IMPORT_ERROR_REPORT");
  }
  const assessment = await documents(strapi, ASSESSMENT_UID).findOne({ documentId: input.assessmentDocumentId, fields: ["documentId", "assessmentNumber"] });
  if (!assessment) throw new RiskImportError(404, "CSRM assessment was not found.");
  const upload = await readImportUpload(input.uploads);
  return buildRiskImportErrorReport({
    table: input.table,
    actorDocumentId: input.actor,
    assessmentDocumentId: input.assessmentDocumentId,
    assessmentNumber: typeof assessment.assessmentNumber === "string" ? assessment.assessmentNumber : String(assessment.documentId),
    upload: { bytes: upload.bytes, fileName: upload.fileName, mimeType: upload.mimeType || null },
    ...(body.previewDigest !== undefined ? { previewDigest: body.previewDigest } : {}),
    ...(body.resultToken !== undefined ? { resultToken: body.resultToken } : {}),
    ...(body.timeZone !== undefined ? { timeZone: body.timeZone } : {}),
  });
}
