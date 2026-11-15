/* Ported by intent from the EdBright Portal source (apps/backend/src/api/offline-exam-import/controller.ts); retargeted to the lms-* model (Phase 8, D-20). */
import type { Core } from "@strapi/strapi";
import { readFile, stat } from "node:fs/promises";
import { isApplicationEnabled } from "../../platform/application-config";
import { parseOmrConfig } from "../ai/authoring-config";
import { parseConfirmBody, parseRecognizeBody } from "./contract";
import { confirmOfflineExam } from "./materialize";
import { MAX_OMR_PDF_BYTES, readOmrPdf } from "./pdf";
import { buildRecognitionBatch, omrAvailability } from "./recognize";
import { recognitionRunCodec } from "./run-proof";
import { assignmentState, resolveOfflineExamTarget } from "./target";
import { OmrError } from "./types";

const IMPORT = "admin::lms.offline-exam.import";

export type OmrContext = {
  state: { session?: { id: string }; userAbility?: { can: (action: string) => boolean } };
  query?: Record<string, unknown>; request: { body?: unknown; files?: Record<string, unknown> };
  status?: number; body?: unknown;
};

function refuse(ctx: OmrContext, status: number, message: string, code: string): void {
  ctx.status = status;
  ctx.body = { data: null, error: { status, name: status === 409 ? "ConflictError" : status === 403 ? "ForbiddenError" : status === 404 ? "NotFoundError" : "ValidationError",
    message, details: { code } } };
}

function onlyQuery(ctx: OmrContext, allowed: readonly string[]): void {
  if (Object.keys(ctx.query ?? {}).some(key => !allowed.includes(key))) throw new OmrError("request-shape", "Invalid query.", 400);
}

async function uploadedPdf(file: unknown): Promise<Uint8Array> {
  const upload = file && typeof file === "object" && !Array.isArray(file) ? file as Record<string, unknown> : null;
  if (!upload || typeof upload.filepath !== "string" || typeof upload.originalFilename !== "string" || !/\.pdf$/i.test(upload.originalFilename)) {
    throw new OmrError("pdf-required", "Select one PDF of scanned answer sheets.", 400);
  }
  const info = await stat(upload.filepath);
  if (!info.isFile() || info.size === 0) throw new OmrError("pdf-empty", "The uploaded PDF is empty.", 400);
  if (info.size > MAX_OMR_PDF_BYTES) throw new OmrError("pdf-too-large", "The PDF exceeds 50 MiB.", 413);
  return new Uint8Array(await readFile(upload.filepath));
}

/** Registered only when LMS is enabled; every handler rechecks the flag, the session and the exact action. */
export function registerOmrRoutes(host: Core.Strapi): void {
  if (!isApplicationEnabled("lms")) return;
  const route = (method: string, path: string, operation: (ctx: OmrContext) => Promise<unknown>) => ({ method, path,
    handler: async (ctx: OmrContext) => {
      if (!isApplicationEnabled("lms")) return refuse(ctx, 404, "Not found.", "not-found");
      if (!ctx.state.session?.id) return refuse(ctx, 401, "An authenticated admin session is required.", "unauthenticated");
      if (!ctx.state.userAbility?.can(IMPORT)) return refuse(ctx, 403, "Forbidden.", "forbidden");
      try { ctx.body = { data: await operation(ctx) }; }
      catch (error) {
        if (error instanceof OmrError) return refuse(ctx, error.status, error.message, error.code);
        throw error;
      }
    }, config: { policies: [{ name: "global::idambox-app-enabled", config: { application: "lms" } }, "admin::isAuthenticatedAdmin",
      { name: "admin::hasPermissions", config: { actions: [IMPORT] } }], auth: { scope: [IMPORT] } } });
  host.server.routes({ type: "admin", prefix: "/lms", routes: [
    route("GET", "/offline-exams/assignment-state", async ctx => {
      onlyQuery(ctx, ["testDocumentId"]);
      const { testDocumentId } = parseRecognizeBody({ testDocumentId: ctx.query?.testDocumentId });
      return assignmentState(host, await resolveOfflineExamTarget(host, testDocumentId));
    }),
    route("POST", "/offline-exams/recognize", async ctx => {
      onlyQuery(ctx, []);
      const files = ctx.request.files ?? {};
      if (Object.keys(files).length !== 1 || !files.file) throw new OmrError("pdf-required", "Select one PDF of scanned answer sheets.", 400);
      const { testDocumentId } = parseRecognizeBody(ctx.request.body);
      const target = await resolveOfflineExamTarget(host, testDocumentId);
      const { pageCount } = await readOmrPdf(await uploadedPdf(files.file));
      const state = await assignmentState(host, target);
      return buildRecognitionBatch({ target, pageCount, availability: omrAvailability(parseOmrConfig(host.config.get("ai.omr"))),
        codec: recognitionRunCodec(host), existingSubmissionCount: state.target.existingSubmissionCount });
    }),
    route("POST", "/offline-exams/confirm", async ctx => {
      onlyQuery(ctx, []);
      if (ctx.request.files && Object.keys(ctx.request.files).length) throw new OmrError("request-shape", "Confirm takes no files.", 400);
      const input = parseConfirmBody(ctx.request.body);
      return confirmOfflineExam(host, input, recognitionRunCodec(host).decode(input.recognitionRunProof));
    }),
  ] } as unknown as Parameters<Core.Strapi["server"]["routes"]>[0]);
}
