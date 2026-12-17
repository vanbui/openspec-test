import { sendStoredFile, type DownloadContext } from "../../../platform/files/send-stored-file";
import { AssessmentWorkflowError } from "../../csrm-assessment/services/assessment-workflow";
import {
  listTreatmentEvidence,
  readTreatmentEvidenceContent,
  refuseBeforeInvalidRemoval,
  refuseBeforeInvalidUpload,
  setTreatmentEvidenceRemoval,
  TreatmentEvidenceError,
  uploadTreatmentEvidence,
  type EvidenceStrapi,
  type EvidenceUpload,
} from "../services/treatment-evidence";

/*
 * Phase 20 treatment evidence handlers (D-03 item 3, D-18, D-21), in Phase 14's controller form: the published closed
 * error envelope, one `file` part and an optional `noteId`, the removal body `{ data: { removed } }`, and the download
 * through Phase 14's file-transfer module with its hardening headers. Anyone who cannot read the risk, or names a file
 * that is not on it, gets the missing record's 404.
 */

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const ERROR_NAMES = {
  400: "BadRequestError",
  403: "ForbiddenError",
  404: "NotFoundError",
  409: "ConflictError",
  413: "PayloadTooLargeError",
  415: "UnsupportedMediaTypeError",
  422: "UnprocessableEntityError",
  503: "ServiceUnavailableError",
} as const;

function refuse(ctx: RecordValue, status: keyof typeof ERROR_NAMES, message: string, reason?: string, detection?: string): unknown {
  ctx.status = status;
  const details = reason ? { reason, ...(detection ? { detection } : {}) } : undefined;
  return { error: { status, name: ERROR_NAMES[status], message, ...(details ? { details } : {}) } };
}

function strapiInstance(): EvidenceStrapi {
  return globalThis.strapi as unknown as EvidenceStrapi;
}

function param(ctx: RecordValue, name: "riskId" | "evidenceId"): string {
  const params = isRecord(ctx.params) ? ctx.params : {};
  return typeof params[name] === "string" ? params[name] as string : "";
}

function uploadPart(request: RecordValue): EvidenceUpload | null {
  const files = isRecord(request.files) ? request.files : {};
  const file = files.file;
  if (Object.keys(files).length !== 1 || !isRecord(file)) return null;
  const filepath = typeof file.filepath === "string" ? file.filepath : typeof file.path === "string" ? file.path : null;
  const originalFilename = typeof file.originalFilename === "string" ? file.originalFilename : typeof file.name === "string" ? file.name : null;
  const size = typeof file.size === "number" && Number.isSafeInteger(file.size) && file.size >= 0 ? file.size : null;
  return filepath === null || originalFilename === null || size === null ? null : { filepath, originalFilename, size };
}

/** The optional `noteId`, once, 1 to 255 characters; any other field makes the body invalid (null). */
function noteIdPart(request: RecordValue): string | undefined | null {
  const body = request.body === undefined || request.body === null ? {} : request.body;
  if (!isRecord(body) || Object.keys(body).some((key) => key !== "noteId")) return null;
  if (!("noteId" in body)) return undefined;
  return typeof body.noteId === "string" && body.noteId.length >= 1 && body.noteId.length <= 255 ? body.noteId : null;
}

function removalBody(request: RecordValue): boolean | null {
  const body = request.body;
  if (!isRecord(body) || Object.keys(body).length !== 1 || !isRecord(body.data)) return null;
  const data = body.data;
  return Object.keys(data).length === 1 && typeof data.removed === "boolean" ? data.removed : null;
}

function answer(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof TreatmentEvidenceError) {
    if (error.status === 404) return refuse(ctx, 404, "Not Found");
    return refuse(ctx, error.status, error.message, error.reason, error.details?.detection);
  }
  if (error instanceof AssessmentWorkflowError) {
    if (error.status === 404) return refuse(ctx, 404, "Not Found");
    return refuse(ctx, error.status, error.message, error.reason);
  }
  throw error;
}

const treatmentEvidenceController = {
  async list(ctx: RecordValue) {
    try {
      const { data, limits } = await listTreatmentEvidence({ strapi: strapiInstance(), state: ctx.state, riskDocumentId: param(ctx, "riskId") });
      return { data, meta: { limits } };
    } catch (error) {
      return answer(ctx, error);
    }
  },
  async upload(ctx: RecordValue) {
    try {
      const incoming = isRecord(ctx.request) ? ctx.request : {};
      const upload = uploadPart(incoming);
      const noteId = noteIdPart(incoming);
      if (upload === null || noteId === null) {
        // Record 1's order (BA-03): the readers' 404 and the act's 403 first, never the 400 to someone without the right.
        await refuseBeforeInvalidUpload({ strapi: strapiInstance(), state: ctx.state, riskDocumentId: param(ctx, "riskId") });
        return refuse(ctx, 400, "CSRM treatment evidence upload is invalid.");
      }
      const data = await uploadTreatmentEvidence({ strapi: strapiInstance(), state: ctx.state, riskDocumentId: param(ctx, "riskId"), upload, ...(noteId === undefined ? {} : { noteId }) });
      ctx.status = 201;
      return { data };
    } catch (error) {
      return answer(ctx, error);
    }
  },
  async download(ctx: RecordValue) {
    try {
      const content = await readTreatmentEvidenceContent({ strapi: strapiInstance(), state: ctx.state, riskDocumentId: param(ctx, "riskId"), evidenceId: param(ctx, "evidenceId") });
      ctx.status = 200;
      sendStoredFile(ctx as unknown as DownloadContext, content);
      return undefined;
    } catch (error) {
      return answer(ctx, error);
    }
  },
  async setRemoval(ctx: RecordValue) {
    try {
      const removed = removalBody(isRecord(ctx.request) ? ctx.request : {});
      if (removed === null) {
        await refuseBeforeInvalidRemoval({ strapi: strapiInstance(), state: ctx.state, riskDocumentId: param(ctx, "riskId"), evidenceId: param(ctx, "evidenceId") });
        return refuse(ctx, 400, "CSRM treatment evidence removal is invalid.");
      }
      const data = await setTreatmentEvidenceRemoval({ strapi: strapiInstance(), state: ctx.state, riskDocumentId: param(ctx, "riskId"), evidenceId: param(ctx, "evidenceId"), removed });
      return { data };
    } catch (error) {
      return answer(ctx, error);
    }
  },
};

export default treatmentEvidenceController;
