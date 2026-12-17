import type { ConflictReason } from "../../../csrm/conflict-reasons";
import { ExportForbiddenError } from "../../../csrm/exports/export-errors";
import type { SecurityEventLogger } from "../../../csrm/audit/security-event-log";
import { EXPORT_MEDIA_TYPES, resolveExportActor, sendExportError, sendExportFile, type ExportErrorContext } from "../../../csrm/exports/send-export";
import { sendStoredFile, type DownloadContext } from "../../../platform/files/send-stored-file";
import { RiskChangesError, saveRiskChanges } from "../../../csrm/risk-table/risk-changes";
import { RiskChangesBodyError } from "../../../csrm/risk-table/risk-changes-body";
import { parseRiskImportTable, RiskImportError } from "../../../csrm/risk-table/risk-import";
import { ImportFileRefusal } from "../../../csrm/spreadsheets/import-file";
import { AdministrationWorkflowError } from "../../csrm-administration/services/administration-workflow";
import { ControlImplementationWorkflowError } from "../../csrm-control-implementation/services/control-implementation-workflow";
import { RiskWorkflowError, riskTypeRetiredDetails } from "../../csrm-risk/services/risk-workflow";
import { assertAnalystAssessmentScope, assertClosedAssessmentQuery, AssessmentScopeError } from "../services/assessment-scope";
import { AssessmentWorkflowError, type AssessmentMutationStrapi } from "../services/assessment-workflow";
import { executiveApproverRefusalDetails } from "../services/executive-approvers";
import {
  commitRiskImport,
  previewRiskImport,
  RiskImportConfirmationError,
  riskImportErrorReport,
  riskImportTemplate,
  type RiskImportStrapi,
} from "../services/risk-import-workflow";
import { exportRiskTableView, parseExportRequest } from "../services/risk-table-export-workflow";
import { CSRM_RISK_TABLE_OPERATIONS } from "../operations";
import { isHumanSecurityAnalyst } from "../../../policies/csrm-authorization";

/*
 * Phase 18 risk table handlers (D-13, D-14, D-25; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md). The route
 * policy has already required the operation's human-analyst-only grant; the handler requires the analyst assessment
 * scope, takes the actor from the resolved IdamBox User (`ctx.state.idamboxUser`, never from the auth mode or the body)
 * and answers every refusal with a safe message and its closed reason: a 409 always, a 400 when it has one, with every
 * invalid cell (RiskChangesInvalidErrorResponse) or every stale cell (RiskChangesConflictErrorResponse).
 */

type RecordValue = Record<string, unknown>;
type Responder = (message: string, details?: unknown) => unknown;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeError(ctx: RecordValue, status: number, message: string, details?: RecordValue): unknown {
  const responder = (status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : status === 409 ? ctx.conflict : undefined) as Responder | undefined;
  if (typeof responder === "function") return details ? responder.call(ctx, message, details) : responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details ? { details } : {}) } };
}

/* The closed reason's details, with the cells or conflicts it names; a 400 without a reason carries none. */
function reasonDetails(status: number, reason: ConflictReason | null | undefined, extra: RecordValue = {}): RecordValue | undefined {
  if (!reason) return undefined;
  return status === 409 || status === 400 ? { reason, ...extra } : undefined;
}

function routeId(ctx: RecordValue): string | null {
  const params = isRecord(ctx.params) ? ctx.params : null;
  return params && typeof params.assessmentId === "string" && params.assessmentId.length > 0 ? params.assessmentId : null;
}

function actorDocumentId(ctx: RecordValue): string | null {
  const state = isRecord(ctx.state) ? ctx.state : null;
  const identity = state && isRecord(state.idamboxUser) ? state.idamboxUser : null;
  return identity && typeof identity.documentId === "string" && identity.documentId.length > 0 ? identity.documentId : null;
}

function requestBody(ctx: RecordValue): unknown {
  return isRecord(ctx.request) ? ctx.request.body : undefined;
}

/* The multipart files Strapi's body parser read (koa-body's `ctx.request.files`). */
function requestFiles(ctx: RecordValue): unknown {
  const request = isRecord(ctx.request) ? ctx.request : {};
  return isRecord(request.files) ? request.files : {};
}

function tableSegment(ctx: RecordValue): unknown {
  return isRecord(ctx.params) ? ctx.params.table : undefined;
}

function handleError(ctx: RecordValue, error: unknown): unknown {
  // 18-09 (D-23): the import's refusals, each with its closed reason (and the drifted risk numbers, or a file's safe
  // found details), in the AssessmentWorkflowErrorResponse envelope; never a cell value.
  if (error instanceof RiskImportError) {
    return safeError(ctx, error.status, error.message, error.reason ? { reason: error.reason, ...(error.details ?? {}) } : undefined);
  }
  if (error instanceof ImportFileRefusal) {
    const found = error.found && Object.keys(error.found).length > 0 ? { found: error.found } : {};
    return safeError(ctx, error.status, "CSRM can’t read this import file.", { reason: error.reason, ...found });
  }
  if (error instanceof AdministrationWorkflowError) {
    // Phase 19's upload reader: a malformed multipart shape (400 INVALID_IMPORT_FILE) or a file it refused unread (413).
    return safeError(ctx, error.status, error.message, { reason: error.details?.reason ?? error.code, ...(error.details?.found ? { found: error.details.found } : {}) });
  }
  if (error instanceof RiskImportConfirmationError) return safeError(ctx, error.status, error.message, { reason: error.reason });
  if (error instanceof ExportForbiddenError) return safeError(ctx, 403, "CSRM FunctionAPI access is denied.");
  if (error instanceof RiskChangesBodyError) {
    return safeError(ctx, 400, error.message, reasonDetails(400, error.reason, error.cells.length > 0 ? { cells: error.cells } : {}));
  }
  if (error instanceof RiskChangesError) {
    const extra = error.cells.length > 0 ? { cells: error.cells } : error.conflicts.length > 0 ? { conflicts: error.conflicts } : {};
    return safeError(ctx, error.status, error.message, reasonDetails(error.status, error.reason, extra));
  }
  if (error instanceof AssessmentScopeError) return safeError(ctx, error.status, error.message);
  if (error instanceof AssessmentWorkflowError) {
    // Phase 17.1 (D-16): an approver refusal the inner functions decide names the Risk and why.
    const approverRefusal = executiveApproverRefusalDetails(error);
    if (approverRefusal) return safeError(ctx, 409, error.message, approverRefusal);
    // Phase 22 (22-09; D-18; ruling 12): RISK_TYPE_RETIRED names the retired type the act newly chose.
    const retired = riskTypeRetiredDetails(error);
    if (retired) return safeError(ctx, 409, error.message, retired);
    return safeError(ctx, error.status, error.message, reasonDetails(error.status, error.reason));
  }
  if (error instanceof RiskWorkflowError || error instanceof ControlImplementationWorkflowError) return safeError(ctx, error.status, error.message);
  throw error;
}

/*
 * 18-REVIEW BB-04 (defence in depth, as the saved views' controller does): the bulk save and the import commit re-read
 * the policy's fact and refuse, in the policy's own sentence, any caller it did not admit as a human analyst, before the
 * body is read. The core then takes the caller's isHumanSecurityAnalyst fact, which also excludes a registered source
 * service, as the single risk update does.
 */
const NOT_HUMAN = "CSRM risk table changes require a human Security Analyst.";

function admittedAsHuman(ctx: RecordValue): boolean {
  const state = isRecord(ctx.state) ? ctx.state : {};
  const facts = isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  return facts.humanAnalyst === true;
}

function humanFact(ctx: RecordValue, operation: string): Promise<boolean> {
  const state = isRecord(ctx.state) ? ctx.state : {};
  return isHumanSecurityAnalyst(globalThis.strapi as never, state.idamboxUser, operation);
}

const tableStrapi = (): AssessmentMutationStrapi => globalThis.strapi as unknown as AssessmentMutationStrapi;
const importStrapi = (): RiskImportStrapi => globalThis.strapi as unknown as RiskImportStrapi;

/* The analyst scope, the path's assessment and table, and the resolved IdamBox User, for every import operation. */
function importTarget(ctx: RecordValue): { assessmentId: string; actor: string; table: ReturnType<typeof parseRiskImportTable> } | null {
  assertAnalystAssessmentScope(ctx.state);
  const assessmentId = routeId(ctx);
  const actor = actorDocumentId(ctx);
  if (!assessmentId || !actor) return null;
  return { assessmentId, actor, table: parseRiskImportTable(tableSegment(ctx)) };
}

const riskTableController = {
  /* POST /api/v1/risk_assessments/{assessmentId}/risk_changes: every change of one save, all or nothing (saveRiskChanges). */
  async saveRiskChanges(ctx: RecordValue) {
    try {
      assertAnalystAssessmentScope(ctx.state);
      assertClosedAssessmentQuery(ctx.query);
      const assessmentId = routeId(ctx);
      const actor = actorDocumentId(ctx);
      if (!admittedAsHuman(ctx)) return safeError(ctx, 403, NOT_HUMAN);
      if (!assessmentId || !actor) return safeError(ctx, 400, "CSRM risk changes are invalid.");
      const humanAnalyst = await humanFact(ctx, CSRM_RISK_TABLE_OPERATIONS.saveRiskChanges);
      return { data: await saveRiskChanges(tableStrapi(), { assessmentDocumentId: assessmentId, actor, body: requestBody(ctx), source: { kind: "table" }, humanAnalyst }) };
    } catch (error) {
      return handleError(ctx, error);
    }
  },
  /* POST …/risk_imports/{table}/preview: the guard for the actor, then the file read and classified (previewRiskImport). */
  async previewRiskImport(ctx: RecordValue) {
    try {
      const target = importTarget(ctx);
      assertClosedAssessmentQuery(ctx.query);
      if (!target) return safeError(ctx, 400, "CSRM risk import is invalid.");
      return { data: await previewRiskImport(importStrapi(), { assessmentDocumentId: target.assessmentId, actor: target.actor, table: target.table, uploads: requestFiles(ctx) }) };
    } catch (error) {
      return handleError(ctx, error);
    }
  },
  /* POST …/risk_imports/{table}/commit: the reviewed rows all together through the bulk core (commitRiskImport). */
  async commitRiskImport(ctx: RecordValue) {
    try {
      const target = importTarget(ctx);
      assertClosedAssessmentQuery(ctx.query);
      if (!admittedAsHuman(ctx)) return safeError(ctx, 403, NOT_HUMAN);
      if (!target) return safeError(ctx, 400, "CSRM risk import is invalid.");
      const body = requestBody(ctx);
      const humanAnalyst = await humanFact(ctx, CSRM_RISK_TABLE_OPERATIONS.commitRiskImport);
      const fields = isRecord(body) ? body : {};
      // The import.committed line names the resolved IdamBox User (D-18), resolved before anything is written.
      const eventActor = await resolveExportActor(globalThis.strapi, ctx.state);
      return { data: await commitRiskImport(importStrapi(), {
        assessmentDocumentId: target.assessmentId,
        actor: target.actor,
        eventActor,
        humanAnalyst,
        table: target.table,
        uploads: requestFiles(ctx),
        previewDigest: fields.previewDigest,
        confirmed: fields.confirmed,
      }) };
    } catch (error) {
      return handleError(ctx, error);
    }
  },
  /* GET …/risk_imports/{table}/template?format=csv|xlsx: the table's template as a download; no event (D-23). */
  async downloadRiskImportTemplate(ctx: RecordValue) {
    try {
      const target = importTarget(ctx);
      if (!target) return safeError(ctx, 400, "CSRM risk import is invalid.");
      const file = await riskImportTemplate(importStrapi(), { assessmentDocumentId: target.assessmentId, table: target.table, query: ctx.query });
      sendStoredFile(ctx as unknown as DownloadContext, { fileName: file.fileName, mediaType: EXPORT_MEDIA_TYPES[file.format], bytes: file.bytes });
      return undefined;
    } catch (error) {
      return handleError(ctx, error);
    }
  },
  /*
   * POST …/risks/export (D-24): the table's current view as a file, for a human analyst at any stage, from the analyst
   * read of the path's assessment (404 when unreadable); one export.completed or export.refused line (Phase 19).
   */
  async exportRiskTable(ctx: RecordValue) {
    const now = new Date();
    try {
      assertAnalystAssessmentScope(ctx.state);
      assertClosedAssessmentQuery(ctx.query);
      const assessmentId = routeId(ctx);
      const viewer = actorDocumentId(ctx);
      if (!assessmentId || !viewer) return safeError(ctx, 400, "CSRM risk table export is invalid.");
      const actor = await resolveExportActor(globalThis.strapi, ctx.state);
      const log = (globalThis.strapi as unknown as { log: SecurityEventLogger }).log;
      const body = parseExportRequest({ body: requestBody(ctx), assessmentDocumentId: assessmentId, actor, now, log });
      const facts = isRecord(ctx.state) && isRecord(ctx.state.csrmAuthorization) ? ctx.state.csrmAuthorization : {};
      const file = await exportRiskTableView(globalThis.strapi, {
        assessmentDocumentId: assessmentId,
        viewer: { documentId: viewer, humanAnalyst: facts.humanAnalyst === true, eligibleHumanAnalyst: facts.eligibleHumanAnalyst === true },
        body,
        actor,
        now,
        log,
      });
      if (!file) return safeError(ctx, 404, "CSRM assessment was not found.");
      sendExportFile(ctx as unknown as DownloadContext, file);
      return undefined;
    } catch (error) {
      if (sendExportError(ctx as unknown as ExportErrorContext, error)) return undefined;
      return handleError(ctx, error);
    }
  },
  /* POST …/risk_imports/{table}/error_report: the rows not imported, from Strapi's own record; X-CSRM-Row-Count; no event. */
  async downloadRiskImportErrorReport(ctx: RecordValue) {
    try {
      const target = importTarget(ctx);
      assertClosedAssessmentQuery(ctx.query);
      if (!target) return safeError(ctx, 400, "CSRM risk import is invalid.");
      const file = await riskImportErrorReport(importStrapi(), { assessmentDocumentId: target.assessmentId, actor: target.actor, table: target.table, uploads: requestFiles(ctx), body: requestBody(ctx) });
      sendExportFile(ctx as unknown as DownloadContext, file);
      return undefined;
    } catch (error) {
      return handleError(ctx, error);
    }
  },
};

export default riskTableController;
