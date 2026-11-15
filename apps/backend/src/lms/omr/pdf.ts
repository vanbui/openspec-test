/* Ported by intent from the EdBright Portal source (apps/backend/src/services/offline-exam-omr/pdf-stream.ts); retargeted to the lms-* model (Phase 8, D-20). */
import { getDocumentProxy } from "unpdf";
import { OmrError } from "./types";

/** Upload limits from lms-admin-authoring-extensions.md (T-08-18). */
export const MAX_OMR_PDF_BYTES = 50 * 1024 * 1024;
export const MAX_OMR_PDF_PAGES = 200;
/** The approved confirm grammar takes one to ten sheets, so one batch is at most ten pages. */
export const MAX_OMR_BATCH_SHEETS = 10;

/**
 * Parse an uploaded answer-sheet PDF only far enough to count its pages. The parser runs with font loading
 * disabled and stops at the first error, and no page is rendered: recognition never needs pixels here
 * (see recognize.ts), so the upload is never executed or rasterised.
 */
export async function readOmrPdf(bytes: Uint8Array): Promise<{ pageCount: number }> {
  if (bytes.byteLength === 0) throw new OmrError("pdf-empty", "The uploaded PDF is empty.");
  if (bytes.byteLength > MAX_OMR_PDF_BYTES) throw new OmrError("pdf-too-large", "The PDF exceeds 50 MiB.", 413);
  if (Buffer.from(bytes.subarray(0, 5)).toString("latin1") !== "%PDF-") {
    throw new OmrError("pdf-invalid", "The file could not be read as a PDF.");
  }
  let document: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    // pdf.js may detach the buffer it is given, so it parses a copy.
    document = await getDocumentProxy(new Uint8Array(bytes), { disableFontFace: true, stopAtErrors: true });
  } catch {
    throw new OmrError("pdf-invalid", "The file could not be read as a PDF.");
  }
  try {
    const pageCount = document.numPages;
    if (!Number.isInteger(pageCount) || pageCount < 1) throw new OmrError("pdf-empty", "The uploaded PDF has no pages.");
    if (pageCount > MAX_OMR_PDF_PAGES) throw new OmrError("pdf-too-many-pages", "The PDF exceeds 200 pages.");
    if (pageCount > MAX_OMR_BATCH_SHEETS) {
      throw new OmrError("batch-too-large", "Upload at most ten answer sheets per batch.");
    }
    return { pageCount };
  } finally {
    await document.loadingTask.destroy();
  }
}
