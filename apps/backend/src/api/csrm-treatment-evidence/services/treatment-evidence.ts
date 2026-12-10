import { readFile } from "node:fs/promises";

import { logSecurityEvent, type SecurityEventActor } from "../../../csrm/audit/security-event-log";
import { attachmentConfigOf } from "../../../csrm/files/attachment-config";
import { ATTACHMENT_DETECTION_PATTERN, ATTACHMENT_LIMITS, ATTACHMENT_MEDIA_TYPES, ATTACHMENT_TYPES, type AttachmentType } from "../../../csrm/files/attachment-policy";
import { ExtractionBusyError } from "../../../csrm/files/extraction";
import { createRescanScheduler, type RescanOutcome, type RescanScheduler } from "../../../csrm/files/rescan-scheduler";
import { selectMalwareScanner, type MalwareScanner, type ScanVerdict } from "../../../csrm/files/scanner";
import { readVerifiedStoredFile } from "../../../csrm/files/send-stored-file";
import { screenAttachment, type ScreenResult } from "../../../csrm/files/screen-attachment";
import { AttachmentStorageError, createAttachmentStorage, type AttachmentStorageStrapi } from "../../../csrm/files/storage-port";
import type { ActorPart } from "../../../csrm/risk-history-changes";
import { withReleasedRiskMutation } from "../../../csrm/treatment/release-baseline";
import { decideRiskAct, RISK_PARTS, riskPartsOf, type RiskPart } from "../../../csrm/treatment/risk-people";
import { canReadRisk, loadRiskPeople, viewerFromState, type LoadedRiskPeople, type RiskViewer } from "../../../csrm/treatment/risk-people-repository";
import { isTreatmentApplicable, isTreatmentTracked } from "../../../csrm/treatment/treatment-facts";
import { recordRiskHistory } from "../../csrm-risk-history-event/services/risk-history";
import { withRequestLock } from "../../csrm-assessment-request/services/request-lock";
import { ATTACHMENT_EVENT_LOG_SCHEMA_VERSION, appendAttachmentEvent, recordAttachmentWithdrawal, type AttachmentEventLog } from "../../csrm-request-attachment/services/attachment-event-log";

/*
 * Treatment evidence (Phase 20 D-18; record 1, "Evidence"): files on a released risk's treatment, as Phase 14's pipeline's
 * second holder. Every file goes through Phase 14's content check, allow-list and limits (25 MB, 20 active and 60 stored
 * per risk), storage port, scanner and quarantine, file-transfer modules and security event log, unchanged; evidence
 * never reaches the AI and holds no AI fact.
 *
 *   readers   anyone holding a part on the risk, and human Security Analysts; a participant without a part 403
 *             NOT_RISK_PERSON; anyone else, a missing risk or a file that is not on the risk, 404
 *   upload    the add-evidence act (treatment owner, risk owner, human analyst) on a released, open, tracked risk
 *             (decideRiskAct: RISK_NOT_RELEASED, TREATMENT_NOT_TRACKED, ATTACHMENTS_CLOSED after closure,
 *             TREATMENT_ACT_NOT_PERMITTED for a control owner or executive approver)
 *   removal   soft, by the uploader or a human analyst; restore by the remover; ATTACHMENTS_CLOSED after closure
 *
 * Upload and removal write through withReleasedRiskMutation (the locks and the one release baseline) with their
 * history rows (evidence-added, evidence-removed, evidence-restored). The slow work, reading, screening and storing the
 * bytes, runs before the locks; a refusal under them deletes the stored bytes. Retention is Phase 14's one configuration
 * point, attachmentRetentionYears() years after the risk's closureDate (Phase 22 D-17: the Admin's records retention).
 */

const EVIDENCE_UID = "api::csrm-treatment-evidence.csrm-treatment-evidence";
const USER_UID = "api::idambox-user.idambox-user";
const RISK_UID = "api::csrm-risk.csrm-risk";
const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function idOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

type EvidenceDocuments = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findFirst: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  count: (query: RecordValue) => Promise<number>;
  create: (query: RecordValue) => Promise<RecordValue>;
  update: (query: { documentId: string; data: RecordValue } & RecordValue) => Promise<RecordValue>;
};

export type EvidenceStrapi = AttachmentStorageStrapi & {
  documents: (uid: string) => unknown;
  config: { get: (key: string) => unknown };
  log: { error: (message: string) => void; warn: (message: string) => void; info: (message: string) => void };
};

function documents(strapi: unknown, uid: string): EvidenceDocuments {
  return (strapi as { documents: (uid: string) => EvidenceDocuments }).documents(uid);
}

/** A refusal with its status, closed reason and (for malware) detection. */
export class TreatmentEvidenceError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 413 | 415 | 422 | 503,
    readonly reason?: string,
    readonly details?: { detection?: string },
    message = "CSRM treatment evidence refusal.",
  ) {
    super(message);
    this.name = "TreatmentEvidenceError";
  }
}

const READ = {
  fields: ["documentId", "fileName", "fileType", "byteSize", "sha256", "uploaderPart", "uploadedAt", "scanStatus", "removedAt"],
  populate: {
    uploadedBy: { fields: ["documentId", "displayName"] },
    removedBy: { fields: ["documentId", "displayName"] },
    progressNote: { fields: ["documentId"] },
    file: { fields: ["id"] },
  },
} as const;

/** TreatmentEvidence as the list and the upload answer it. */
export type TreatmentEvidence = Readonly<{
  id: string;
  fileName: string;
  fileType: string;
  byteSize: number;
  uploadedBy: { documentId: string; displayName: string | null } | null;
  uploaderPart: string;
  uploadedAt: string;
  scanStatus: string;
  removedAt: string | null;
  removedBy: { documentId: string; displayName: string | null } | null;
  progressNoteId: string | null;
  canRemove: boolean;
  canRestore: boolean;
}>;

function personOf(value: unknown) {
  const documentId = idOf(value);
  return documentId ? { documentId, displayName: isRecord(value) && typeof value.displayName === "string" ? value.displayName : null } : null;
}

function instant(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== "string" || value === "") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

type Admitted = Readonly<{ viewer: RiskViewer; loaded: LoadedRiskPeople; parts: RiskPart[]; risk: RecordValue }>;

function projectEvidence(record: RecordValue, admitted: Admitted): TreatmentEvidence {
  const removedAt = instant(record.removedAt);
  const uploader = idOf(record.uploadedBy);
  const remover = idOf(record.removedBy);
  const open = !isClosed(admitted.risk);
  const viewer = admitted.viewer.documentId;
  return {
    id: String(record.documentId),
    fileName: typeof record.fileName === "string" ? record.fileName : "",
    fileType: String(record.fileType),
    byteSize: typeof record.byteSize === "number" ? record.byteSize : 0,
    uploadedBy: personOf(record.uploadedBy),
    uploaderPart: String(record.uploaderPart),
    uploadedAt: instant(record.uploadedAt) ?? "",
    scanStatus: String(record.scanStatus),
    removedAt,
    removedBy: personOf(record.removedBy),
    progressNoteId: idOf(record.progressNote),
    // BA-11 (X-62): offered exactly when the removal's own permission step allows it.
    canRemove: open && removedAt === null && removalPermission(admitted, { uploader, remover }, true) === null,
    canRestore: open && removedAt !== null && removalPermission(admitted, { uploader, remover }, false) === null,
  };
}

/**
 * The removal's 403 step (D-18; record 1's order 404, 403, 400, 409): the service identity never; a reader who may not
 * work the treatment (D-13's act table: a human analyst, the treatment owner or the risk owner) is refused; a removal is
 * the uploader's or an analyst's, a restore the remover's. With the body unknown (`removed` null, an invalid body) a
 * reader is refused only when neither could be theirs, so a 400 never tells someone without the right that the act was open.
 */
function removalPermission(current: Admitted, file: Readonly<{ uploader: string | null; remover: string | null }>, removed: boolean | null): TreatmentEvidenceError | null {
  const viewer = current.viewer.documentId;
  if (current.viewer.isServiceIdentity) return new TreatmentEvidenceError(403);
  const worker = current.viewer.isHumanAnalyst || current.parts.includes("treatment-owner") || current.parts.includes("risk-owner");
  if (!worker) return new TreatmentEvidenceError(403, "TREATMENT_ACT_NOT_PERMITTED");
  const mayRemove = current.viewer.isHumanAnalyst || (viewer !== null && viewer === file.uploader);
  const mayRestore = viewer !== null && viewer === file.remover;
  if (removed === true) return mayRemove ? null : new TreatmentEvidenceError(403, "TREATMENT_ACT_NOT_PERMITTED");
  if (removed === false) return mayRestore ? null : new TreatmentEvidenceError(403, "NOT_REMOVER");
  return mayRemove || mayRestore ? null : new TreatmentEvidenceError(403, "TREATMENT_ACT_NOT_PERMITTED");
}

function isClosed(risk: RecordValue): boolean {
  return risk.closureDate !== null && risk.closureDate !== undefined && risk.closureDate !== "";
}

/** Readers: a part on the risk or a human analyst; a reader without either is 403 NOT_RISK_PERSON; anyone else 404. */
async function admitReader(strapi: unknown, state: unknown, riskDocumentId: string): Promise<Admitted> {
  const viewer = viewerFromState(state);
  const loaded = await loadRiskPeople(strapi, riskDocumentId);
  if (!loaded || !canReadRisk(viewer, loaded)) throw new TreatmentEvidenceError(404);
  const parts = riskPartsOf(viewer.documentId, loaded.people);
  if (parts.length === 0 && !viewer.isHumanAnalyst) throw new TreatmentEvidenceError(403, "NOT_RISK_PERSON");
  const risk = await documents(strapi, RISK_UID).findOne({ documentId: riskDocumentId, fields: ["documentId", "closureDate", "treatmentAction", "withdrawnAt"] });
  if (!risk) throw new TreatmentEvidenceError(404);
  return { viewer, loaded, parts, risk };
}

function onRisk(riskDocumentId: string): RecordValue {
  return { risk: { documentId: { $eq: riskDocumentId } } };
}

async function countsOf(strapi: unknown, riskDocumentId: string): Promise<{ active: number; stored: number }> {
  const evidence = documents(strapi, EVIDENCE_UID);
  const stored = await evidence.count({ filters: onRisk(riskDocumentId) });
  const active = await evidence.count({ filters: { ...onRisk(riskDocumentId), removedAt: { $null: true } } });
  return { active, stored };
}

const scannersByConfiguration = new WeakMap<object, MalwareScanner>();

function configuredScanner(strapi: EvidenceStrapi): { configured: boolean; scanner: MalwareScanner | null } {
  const config = attachmentConfigOf(strapi);
  if (!config.available || config.scanner === null) return { configured: false, scanner: null };
  let scanner = scannersByConfiguration.get(config.scanner as object) ?? null;
  if (scanner === null) {
    scanner = selectMalwareScanner(config.scanner);
    if (scanner !== null) scannersByConfiguration.set(config.scanner as object, scanner);
  }
  return { configured: scanner !== null, scanner };
}

async function actorOf(strapi: unknown, documentId: string): Promise<SecurityEventActor> {
  const user = await documents(strapi, USER_UID).findOne({ documentId, fields: ["documentId", "displayName"] });
  return { documentId, displayName: typeof user?.displayName === "string" ? user.displayName : "" };
}

/** One attachment.refused line, as Phase 14 writes it, naming the risk's request and the file when known. */
async function refused(strapi: EvidenceStrapi, admitted: Admitted, error: TreatmentEvidenceError, file?: { type?: AttachmentType; byteSize?: number; sha256?: string }, evidenceId?: string): Promise<TreatmentEvidenceError> {
  if (admitted.viewer.documentId) {
    logSecurityEvent(strapi.log, {
      name: "attachment.refused",
      actor: await actorOf(strapi, admitted.viewer.documentId),
      requestId: admitted.loaded.requestDocumentId,
      ...(evidenceId ? { attachmentId: evidenceId } : {}),
      ...(file?.type ? { fileType: file.type } : {}),
      ...(file?.byteSize !== undefined ? { byteSize: file.byteSize } : {}),
      ...(file?.sha256 ? { sha256: file.sha256 } : {}),
      outcome: "refused",
      ...(error.reason ? { reason: error.reason } : {}),
      ...(error.details?.detection ? { detection: error.details.detection } : {}),
    });
  }
  return error;
}

/** GET …/evidence: every file of the risk, newest first, with the limits and what the viewer may do. */
export async function listTreatmentEvidence(input: Readonly<{ strapi: EvidenceStrapi; state: unknown; riskDocumentId: string }>): Promise<{ data: TreatmentEvidence[]; limits: { maxBytes: number; maxActive: number; active: number } }> {
  const admitted = await admitReader(input.strapi, input.state, input.riskDocumentId);
  const records = await documents(input.strapi, EVIDENCE_UID).findMany({
    filters: onRisk(input.riskDocumentId), ...READ, sort: ["uploadedAt:desc", "id:desc"], limit: ATTACHMENT_LIMITS.maxStoredPerRisk,
  });
  const counts = await countsOf(input.strapi, input.riskDocumentId);
  return {
    data: records.map((record) => projectEvidence(record, admitted)),
    limits: { maxBytes: ATTACHMENT_LIMITS.maxBytes, maxActive: ATTACHMENT_LIMITS.maxActivePerRisk, active: counts.active },
  };
}

function screeningError(screen: Extract<ScreenResult, { outcome: "refused" }>): TreatmentEvidenceError {
  switch (screen.reason) {
    case "ATTACHMENT_EMPTY":
      return new TreatmentEvidenceError(400, screen.reason);
    case "ATTACHMENT_TOO_LARGE":
      return new TreatmentEvidenceError(413, screen.reason);
    case "ATTACHMENT_MALWARE_FOUND":
      return new TreatmentEvidenceError(422, screen.reason, screen.detection && ATTACHMENT_DETECTION_PATTERN.test(screen.detection) ? { detection: screen.detection } : undefined);
    default:
      return new TreatmentEvidenceError(415, screen.reason);
  }
}

function partOf(parts: readonly RiskPart[], viewer: RiskViewer): "treatment-owner" | "risk-owner" | "security-analyst" {
  const first = RISK_PARTS.find((part) => parts.includes(part) && (part === "treatment-owner" || part === "risk-owner"));
  return (first as "treatment-owner" | "risk-owner" | undefined) ?? (viewer.isHumanAnalyst ? "security-analyst" : "treatment-owner");
}

/** The add-evidence decision over the risk's current facts (decideRiskAct's order: 404, 403, 400, 409). */
function decideUpload(admitted: Admitted, bodyRefusal: string | null): { ok: true } | { ok: false; status: 400 | 403 | 404 | 409; reason?: string } {
  const { loaded, risk, viewer } = admitted;
  const facts = { released: loaded.released, treatmentAction: typeof risk.treatmentAction === "string" ? risk.treatmentAction : null, withdrawnAt: typeof risk.withdrawnAt === "string" ? risk.withdrawnAt : null, closureDate: isClosed(risk) ? String(risk.closureDate) : null };
  const decision = decideRiskAct({
    act: "add-evidence",
    canRead: true,
    isServiceIdentity: viewer.isServiceIdentity,
    isHumanAnalyst: viewer.isHumanAnalyst,
    raisedRequest: viewer.documentId !== null && viewer.documentId === loaded.requestorDocumentId,
    parts: admitted.parts,
    bodyRefusal,
    factsMatch: true,
    state: {
      released: loaded.released, withdrawn: loaded.withdrawn, applicable: isTreatmentApplicable(facts), tracked: isTreatmentTracked(facts), closed: facts.closureDate !== null,
      complete: false, completedByViewerWithinUndo: false, reviewable: false, viewerIsReviewer: false, reviewApplicable: false, reviewerMissing: false,
    },
  });
  return decision.ok ? { ok: true } : decision;
}

/** A progress note the upload names: a progress-noted row on this risk, else 400. */
async function noteOnRisk(strapi: unknown, riskDocumentId: string, noteId: string | undefined): Promise<string | null | false> {
  if (noteId === undefined) return null;
  const row = await documents(strapi, HISTORY_UID).findFirst({ filters: { documentId: { $eq: noteId }, kind: { $eq: "progress-noted" }, ...onRisk(riskDocumentId) }, fields: ["documentId"] });
  return row ? noteId : false;
}

export type EvidenceUpload = { filepath: string; originalFilename: string; size: number };

const uploadersScreening = new Set<string>();
const evidenceRescans = new WeakMap<object, RescanScheduler>();

/** POST …/evidence: one file, through Phase 14's pipeline, recorded as an evidence-added row (D-18, D-19). */
export async function uploadTreatmentEvidence(input: Readonly<{ strapi: EvidenceStrapi; state: unknown; riskDocumentId: string; upload: EvidenceUpload; noteId?: string; now?: () => Date }>): Promise<TreatmentEvidence> {
  const { strapi, upload } = input;
  const now = input.now ?? (() => new Date());
  const admitted = await admitReader(strapi, input.state, input.riskDocumentId);
  const decided = decideUpload(admitted, null);
  if (!decided.ok) throw await refused(strapi, admitted, new TreatmentEvidenceError(decided.status, decided.reason));
  // BA-03 (record 1's order 404, 403, 400, 409): the body's 400s before the configuration's and the limits' 409s.
  const note = await noteOnRisk(strapi, input.riskDocumentId, input.noteId);
  if (note === false) throw await refused(strapi, admitted, new TreatmentEvidenceError(400));
  if (upload.size === 0) throw await refused(strapi, admitted, new TreatmentEvidenceError(400, "ATTACHMENT_EMPTY"), { byteSize: 0 });
  const { configured, scanner } = configuredScanner(strapi);
  if (!configured) throw await refused(strapi, admitted, new TreatmentEvidenceError(409, "ATTACHMENTS_NOT_CONFIGURED"));
  const before = await countsOf(strapi, input.riskDocumentId);
  if (before.stored >= ATTACHMENT_LIMITS.maxStoredPerRisk) throw await refused(strapi, admitted, new TreatmentEvidenceError(409, "ATTACHMENT_LIFETIME_LIMIT_REACHED"));
  if (before.active >= ATTACHMENT_LIMITS.maxActivePerRisk) throw await refused(strapi, admitted, new TreatmentEvidenceError(409, "ATTACHMENT_LIMIT_REACHED"));
  if (upload.size > ATTACHMENT_LIMITS.maxBytes) throw await refused(strapi, admitted, new TreatmentEvidenceError(413, "ATTACHMENT_TOO_LARGE"), { byteSize: upload.size });

  const viewerId = admitted.viewer.documentId as string;
  if (uploadersScreening.has(viewerId)) throw await refused(strapi, admitted, new TreatmentEvidenceError(503, "ATTACHMENT_BUSY"));
  uploadersScreening.add(viewerId);
  let bytes: Buffer;
  let screen: ScreenResult;
  try {
    bytes = await readFile(upload.filepath);
    screen = await screenAttachment({ fileName: upload.originalFilename, bytes }, { scanner: scanner! });
  } catch (error) {
    if (error instanceof ExtractionBusyError) throw await refused(strapi, admitted, new TreatmentEvidenceError(503, "ATTACHMENT_BUSY"));
    throw error;
  } finally {
    uploadersScreening.delete(viewerId);
  }
  if (screen.outcome === "refused") throw await refused(strapi, admitted, screeningError(screen), screen);
  const actor = await actorOf(strapi, viewerId);
  const screened = { type: screen.type, byteSize: screen.byteSize, sha256: screen.sha256 };
  const storage = createAttachmentStorage(strapi);
  const stored = await storage.put(bytes, { type: screen.type });
  const pending = screen.outcome === "not-scanned";
  const at = now();

  let created: RecordValue;
  try {
    created = await withReleasedRiskMutation({
      strapi,
      riskDocumentId: input.riskDocumentId,
      actor: { documentId: viewerId },
      source: "post-release",
      now: at,
      mutate: async () => {
        // Under the locks: the readers, the act and the counts again.
        const current = await admitReader(strapi, input.state, input.riskDocumentId);
        const late = decideUpload(current, null);
        if (!late.ok) throw new TreatmentEvidenceError(late.status, late.reason);
        const counts = await countsOf(strapi, input.riskDocumentId);
        if (counts.stored >= ATTACHMENT_LIMITS.maxStoredPerRisk) throw new TreatmentEvidenceError(409, "ATTACHMENT_LIFETIME_LIMIT_REACHED");
        if (counts.active >= ATTACHMENT_LIMITS.maxActivePerRisk) throw new TreatmentEvidenceError(409, "ATTACHMENT_LIMIT_REACHED");
        const iso = at.toISOString();
        let eventLog: AttachmentEventLog = appendAttachmentEvent(null, { schemaVersion: ATTACHMENT_EVENT_LOG_SCHEMA_VERSION, type: "uploaded", by: viewerId, at: iso, engine: screen.engine, verdict: pending ? "not-scanned" : "clean" });
        if (pending) eventLog = appendAttachmentEvent(eventLog, { schemaVersion: ATTACHMENT_EVENT_LOG_SCHEMA_VERSION, type: "quarantined", by: viewerId, at: iso, engine: screen.engine, verdict: "not-scanned" });
        const part = partOf(current.parts, current.viewer);
        const record = await documents(strapi, EVIDENCE_UID).create({
          data: {
            risk: input.riskDocumentId, assessment: current.loaded.assessmentDocumentId, progressNote: note, file: stored.fileId,
            fileName: screen.name, fileType: screen.type, byteSize: screen.byteSize, sha256: screen.sha256,
            uploadedBy: viewerId, uploaderPart: part, uploadedAt: iso,
            scanStatus: pending ? "pending" : "clean", scanCheckedAt: pending ? null : iso, scanEngine: screen.engine.slice(0, 255), scanAttempts: pending ? 1 : 0, eventLog,
          },
          ...READ,
        });
        await recordRiskHistory(strapi, {
          kind: "evidence-added", riskDocumentId: input.riskDocumentId, assessmentDocumentId: current.loaded.assessmentDocumentId, actorDocumentId: viewerId,
          sourceKind: "post-release", occurredAt: at,
          changes: { fields: [{ field: "evidence", from: null, to: { documentId: String(record.documentId), label: screen.name } }], actorPart: part as ActorPart },
        });
        return record;
      },
    });
  } catch (error) {
    await storage.remove(stored.fileId).catch(() => undefined);
    if (error instanceof TreatmentEvidenceError && error.status !== 404) throw await refused(strapi, admitted, error, screened);
    throw error;
  }

  const evidenceId = String(created.documentId);
  const facts = { actor, requestId: admitted.loaded.requestDocumentId, attachmentId: evidenceId, fileType: screen.type, byteSize: screen.byteSize, sha256: screen.sha256 };
  if (pending) {
    try {
      evidenceRescans.get(strapi)?.schedule(evidenceId, 1);
    } catch {
      strapi.log.error(`csrm.evidence_rescan: the re-scan of quarantined evidence ${evidenceId} could not be scheduled; it is re-scanned at the next start.`);
    }
  }
  logSecurityEvent(strapi.log, { name: "attachment.uploaded", ...facts, outcome: pending ? "pending" : "clean" });
  if (screen.outcome === "not-scanned") logSecurityEvent(strapi.log, { name: "attachment.quarantined", ...facts, outcome: screen.cause });
  return projectEvidence(created, admitted);
}

const DOWNLOADABLE: ReadonlySet<string> = new Set(ATTACHMENT_TYPES);

/** GET …/evidence/{id}/content: the verified bytes for a reader, or the refusal Phase 14's download gives. */
export async function readTreatmentEvidenceContent(input: Readonly<{ strapi: EvidenceStrapi; state: unknown; riskDocumentId: string; evidenceId: string }>): Promise<{ fileName: string; mediaType: string; bytes: Buffer }> {
  const { strapi } = input;
  const admitted = await admitReader(strapi, input.state, input.riskDocumentId);
  if (input.evidenceId.length < 1 || input.evidenceId.length > 255) throw new TreatmentEvidenceError(404);
  const record = await documents(strapi, EVIDENCE_UID).findFirst({ filters: { documentId: { $eq: input.evidenceId }, ...onRisk(input.riskDocumentId) }, ...READ });
  if (!record) throw new TreatmentEvidenceError(404);
  const file = isRecord(record.file) ? record.file : null;
  const refusal = record.removedAt ? "ATTACHMENT_REMOVED" : record.scanStatus === "blocked" ? "ATTACHMENT_BLOCKED" : record.scanStatus === "pending" ? "ATTACHMENT_QUARANTINED" : !file ? "ATTACHMENT_UNAVAILABLE" : null;
  if (refusal) throw await refused(strapi, admitted, new TreatmentEvidenceError(409, refusal), undefined, input.evidenceId);
  const fileType = typeof record.fileType === "string" && DOWNLOADABLE.has(record.fileType) ? record.fileType as AttachmentType : null;
  if (!fileType) throw await refused(strapi, admitted, new TreatmentEvidenceError(409, "ATTACHMENT_UNAVAILABLE"), undefined, input.evidenceId);
  const verified = await readVerifiedStoredFile(strapi, { fileId: typeof file?.id === "number" ? file.id : null, sha256: record.sha256 });
  const actor = await actorOf(strapi, admitted.viewer.documentId as string);
  const facts = { actor, requestId: admitted.loaded.requestDocumentId, attachmentId: input.evidenceId, fileType };
  if ("failure" in verified) {
    if (verified.failure === "missing") throw await refused(strapi, admitted, new TreatmentEvidenceError(409, "ATTACHMENT_UNAVAILABLE"), undefined, input.evidenceId);
    logSecurityEvent(strapi.log, { name: "attachment.integrity_failed", ...facts, ...(typeof record.sha256 === "string" ? { sha256: record.sha256 } : {}), outcome: "refused", reason: "ATTACHMENT_INTEGRITY_FAILED" });
    throw new TreatmentEvidenceError(409, "ATTACHMENT_INTEGRITY_FAILED");
  }
  logSecurityEvent(strapi.log, { name: "attachment.downloaded", ...facts, byteSize: verified.bytes.length, sha256: String(record.sha256), outcome: "downloaded" });
  return { fileName: typeof record.fileName === "string" ? record.fileName : "", mediaType: ATTACHMENT_MEDIA_TYPES[fileType], bytes: verified.bytes };
}

/** PUT …/evidence/{id}/removal: soft removal by the uploader or a human analyst, restore by the remover (D-18). */
export async function setTreatmentEvidenceRemoval(input: Readonly<{ strapi: EvidenceStrapi; state: unknown; riskDocumentId: string; evidenceId: string; removed: boolean; now?: () => Date }>): Promise<TreatmentEvidence> {
  const { strapi } = input;
  const at = (input.now ?? (() => new Date()))();
  const admitted = await admitReader(strapi, input.state, input.riskDocumentId);
  const decide = async (current: Admitted): Promise<RecordValue> => {
    const record = await documents(strapi, EVIDENCE_UID).findFirst({ filters: { documentId: { $eq: input.evidenceId }, ...onRisk(input.riskDocumentId) }, ...READ, populate: { ...READ.populate } });
    if (!record) throw new TreatmentEvidenceError(404);
    const permission = removalPermission(current, { uploader: idOf(record.uploadedBy), remover: idOf(record.removedBy) }, input.removed);
    if (permission) throw permission;
    if (!current.loaded.released) throw new TreatmentEvidenceError(409, "RISK_NOT_RELEASED");
    if (isClosed(current.risk)) throw new TreatmentEvidenceError(409, "ATTACHMENTS_CLOSED");
    return record;
  };
  try {
    const record = await decide(admitted);
    // Nothing to do: removing a removed file or restoring an active one answers the file as it is.
    if (Boolean(record.removedAt) === input.removed) return projectEvidence(record, admitted);
  } catch (error) {
    if (error instanceof TreatmentEvidenceError && error.status !== 404) throw await refused(strapi, admitted, error, undefined, input.evidenceId);
    throw error;
  }
  const updated = await withReleasedRiskMutation({
    strapi,
    riskDocumentId: input.riskDocumentId,
    actor: { documentId: admitted.viewer.documentId as string },
    source: "post-release",
    now: at,
    mutate: async () => {
      const current = await admitReader(strapi, input.state, input.riskDocumentId);
      const record = await decide(current);
      if (Boolean(record.removedAt) === input.removed) return record;
      if (!input.removed) {
        const counts = await countsOf(strapi, input.riskDocumentId);
        if (counts.active >= ATTACHMENT_LIMITS.maxActivePerRisk) throw new TreatmentEvidenceError(409, "ATTACHMENT_LIMIT_REACHED");
      }
      const iso = at.toISOString();
      const viewer = current.viewer.documentId as string;
      const stored = (await documents(strapi, EVIDENCE_UID).findOne({ documentId: input.evidenceId, fields: ["eventLog"] }))?.eventLog ?? null;
      // A removal is a withdrawing event, never refused by a full log (WR-101); a restore adds one, and a log that cannot
      // take it refuses the restore, as Phase 14's does.
      let history: { recorded: boolean; eventLog?: AttachmentEventLog };
      if (input.removed) {
        history = recordAttachmentWithdrawal(stored, [{ schemaVersion: ATTACHMENT_EVENT_LOG_SCHEMA_VERSION, type: "removed", by: viewer, at: iso }] as never);
      } else {
        try {
          history = { recorded: true, eventLog: appendAttachmentEvent(stored, { schemaVersion: ATTACHMENT_EVENT_LOG_SCHEMA_VERSION, type: "restored", by: viewer, at: iso } as never) };
        } catch {
          throw new TreatmentEvidenceError(409, "HISTORY_UNAVAILABLE");
        }
      }
      const saved = await documents(strapi, EVIDENCE_UID).update({
        documentId: input.evidenceId,
        data: { removedAt: input.removed ? iso : null, removedBy: input.removed ? viewer : null, ...(history.recorded ? { eventLog: history.eventLog } : {}) },
        ...READ,
      });
      const label = typeof record.fileName === "string" ? record.fileName : null;
      const file = { documentId: input.evidenceId, label };
      await recordRiskHistory(strapi, {
        kind: input.removed ? "evidence-removed" : "evidence-restored", riskDocumentId: input.riskDocumentId, assessmentDocumentId: current.loaded.assessmentDocumentId,
        actorDocumentId: viewer, sourceKind: "post-release", occurredAt: at,
        changes: { fields: [{ field: "evidence", from: input.removed ? file : null, to: input.removed ? null : file }], actorPart: partOf(current.parts, current.viewer) as ActorPart },
      });
      return saved;
    },
  }).catch(async (error: unknown) => {
    if (error instanceof TreatmentEvidenceError && error.status !== 404) throw await refused(strapi, admitted, error, undefined, input.evidenceId);
    throw error;
  });
  const actor = await actorOf(strapi, admitted.viewer.documentId as string);
  logSecurityEvent(strapi.log, { name: input.removed ? "attachment.removed" : "attachment.restored", actor, requestId: admitted.loaded.requestDocumentId, attachmentId: input.evidenceId, outcome: input.removed ? "removed" : "restored" });
  return projectEvidence(updated, admitted);
}

/* ---- Re-scans: their own instance of Phase 14's generic scheduler (D-13), started beside the attachments' ---- */

const RESCAN_ACTOR = { system: "rescan" } as const;

async function rescanEvidence(input: { strapi: EvidenceStrapi; evidenceId: string; scanner: MalwareScanner | null; signal?: AbortSignal }): Promise<{ outcome: RescanOutcome; attempts: number }> {
  const { strapi, evidenceId } = input;
  const record = await documents(strapi, EVIDENCE_UID).findOne({ documentId: evidenceId, fields: ["documentId", "fileType", "byteSize", "sha256", "scanStatus", "scanAttempts"], populate: { file: { fields: ["id"] }, risk: { fields: ["documentId"] } } });
  if (!record || record.scanStatus !== "pending") return { outcome: "gone", attempts: 0 };
  const riskId = idOf(record.risk);
  const loaded = riskId ? await loadRiskPeople(strapi, riskId) : null;
  if (!loaded) return { outcome: "gone", attempts: 0 };
  const fileId = isRecord(record.file) && typeof record.file.id === "number" ? record.file.id : null;
  let verdict: ScanVerdict;
  if (input.scanner === null) verdict = { kind: "not-scanned", engine: "", cause: "unavailable" };
  else {
    let bytes: Buffer | null = null;
    try {
      bytes = fileId === null ? null : await createAttachmentStorage(strapi).read(fileId);
    } catch (error) {
      if (!(error instanceof AttachmentStorageError)) throw error;
    }
    try {
      verdict = bytes === null ? { kind: "not-scanned", engine: input.scanner.name, cause: "error" } : await input.scanner.scan(bytes, input.signal);
    } catch {
      verdict = { kind: "not-scanned", engine: input.scanner.name, cause: "error" };
    }
  }
  if (input.signal?.aborted) return { outcome: "still-pending", attempts: typeof record.scanAttempts === "number" ? record.scanAttempts : 0 };
  const at = new Date().toISOString();
  const outcome = await withRequestLock(strapi as never, loaded.requestDocumentId, async (): Promise<{ outcome: RescanOutcome; attempts: number }> => {
    const current = await documents(strapi, EVIDENCE_UID).findOne({ documentId: evidenceId, fields: ["documentId", "scanStatus", "scanAttempts", "eventLog"] });
    if (!current || current.scanStatus !== "pending") return { outcome: "gone", attempts: 0 };
    const attempts = typeof current.scanAttempts === "number" ? current.scanAttempts : 0;
    if (verdict.kind === "clean" || verdict.kind === "infected") {
      const detection = verdict.kind === "infected" && ATTACHMENT_DETECTION_PATTERN.test(verdict.detection) ? verdict.detection : null;
      const history = recordAttachmentWithdrawal(current.eventLog, [verdict.kind === "clean"
        ? { schemaVersion: ATTACHMENT_EVENT_LOG_SCHEMA_VERSION, type: "scan-verdict", by: null, at, engine: verdict.engine, verdict: "clean" }
        : { schemaVersion: ATTACHMENT_EVENT_LOG_SCHEMA_VERSION, type: "blocked", by: null, at, engine: verdict.engine, verdict: "infected", ...(detection ? { detection } : {}) }]);
      await documents(strapi, EVIDENCE_UID).update({
        documentId: evidenceId,
        data: { scanStatus: verdict.kind === "clean" ? "clean" : "blocked", scanCheckedAt: at, scanEngine: verdict.engine.slice(0, 255),
          ...(verdict.kind === "infected" ? { scanDetection: detection, file: null } : {}), ...(history.recorded ? { eventLog: history.eventLog } : {}) },
      });
      return { outcome: verdict.kind === "clean" ? "released" : "blocked", attempts };
    }
    await documents(strapi, EVIDENCE_UID).update({ documentId: evidenceId, data: { scanAttempts: attempts + 1 } });
    return { outcome: "still-pending", attempts: attempts + 1 };
  });
  const facts = { requestId: loaded.requestDocumentId, attachmentId: evidenceId };
  if (outcome.outcome === "released") logSecurityEvent(strapi.log, { name: "attachment.scan_verdict", actor: RESCAN_ACTOR, ...facts, outcome: "clean" });
  if (outcome.outcome === "blocked") {
    if (fileId !== null) await createAttachmentStorage(strapi).remove(fileId).catch(() => strapi.log.error(`csrm.evidence_rescan: the stored bytes of blocked evidence ${evidenceId} could not be deleted; delete plugin file record ${fileId} and its object.`));
    logSecurityEvent(strapi.log, { name: "attachment.blocked", actor: RESCAN_ACTOR, ...facts, outcome: "blocked", reason: "ATTACHMENT_MALWARE_FOUND", ...(verdict.kind === "infected" ? { detection: verdict.detection } : {}) });
  }
  return outcome;
}

/** Re-scans one quarantined evidence file now (tests and the scheduler). */
export async function rescanPendingTreatmentEvidence(input: { strapi: EvidenceStrapi; evidenceId: string; scanner?: MalwareScanner; signal?: AbortSignal }): Promise<RescanOutcome> {
  return (await rescanEvidence({ ...input, scanner: input.scanner ?? configuredScanner(input.strapi).scanner })).outcome;
}

async function listPendingEvidence(strapi: EvidenceStrapi): Promise<Array<{ id: string; attempts: number }>> {
  const records = await documents(strapi, EVIDENCE_UID).findMany({ filters: { scanStatus: { $eq: "pending" } }, fields: ["documentId", "scanAttempts"], sort: ["id:asc"], limit: 10_000 });
  return records.map((record) => ({ id: String(record.documentId), attempts: typeof record.scanAttempts === "number" ? record.scanAttempts : 1 }));
}

/** Starts the evidence re-scans for this Strapi, beside the attachments' (index.ts); a no-op when files are not configured. */
export async function startTreatmentEvidenceRescans(strapi: EvidenceStrapi): Promise<void> {
  const { configured, scanner } = configuredScanner(strapi);
  if (!configured || scanner === null || evidenceRescans.has(strapi)) return;
  const scheduler = createRescanScheduler({
    listPending: () => listPendingEvidence(strapi),
    rescan: (id, signal) => rescanEvidence({ strapi, evidenceId: id, scanner, signal }),
    logger: { error: (message) => strapi.log.error(message) },
  });
  evidenceRescans.set(strapi, scheduler);
  try {
    await scheduler.start();
  } catch {
    strapi.log.error("csrm.evidence_rescan: the start's re-scan of quarantined evidence failed; each is re-scanned at the next start.");
  }
}

/** Stops this Strapi's evidence re-scans: every timer cleared, a scan in flight aborted. */
export async function stopTreatmentEvidenceRescans(strapi: EvidenceStrapi): Promise<void> {
  const scheduler = evidenceRescans.get(strapi);
  evidenceRescans.delete(strapi);
  await scheduler?.stop();
}

/**
 * BA-03 (record 1's order 404, 403, 400, 409): an upload whose body is invalid answers the readers' 404 and the act's
 * 403 first, so a 400 never tells a reader without the right that the act was open to them. Returns when the caller's
 * 400 is next; throws the earlier refusal otherwise.
 */
export async function refuseBeforeInvalidUpload(input: Readonly<{ strapi: EvidenceStrapi; state: unknown; riskDocumentId: string }>): Promise<void> {
  const admitted = await admitReader(input.strapi, input.state, input.riskDocumentId);
  const decided = decideUpload(admitted, "BODY_INVALID");
  if (!decided.ok && decided.status !== 400) throw await refused(input.strapi, admitted, new TreatmentEvidenceError(decided.status, decided.reason));
}

/** BA-03: the same for a removal or restore whose body is invalid: the readers' 404, the file's 404, then the 403 step. */
export async function refuseBeforeInvalidRemoval(input: Readonly<{ strapi: EvidenceStrapi; state: unknown; riskDocumentId: string; evidenceId: string }>): Promise<void> {
  const admitted = await admitReader(input.strapi, input.state, input.riskDocumentId);
  const record = await documents(input.strapi, EVIDENCE_UID).findFirst({ filters: { documentId: { $eq: input.evidenceId }, ...onRisk(input.riskDocumentId) }, ...READ });
  if (!record) throw new TreatmentEvidenceError(404);
  const permission = removalPermission(admitted, { uploader: idOf(record.uploadedBy), remover: idOf(record.removedBy) }, null);
  if (permission) throw await refused(input.strapi, admitted, permission, undefined, input.evidenceId);
}
