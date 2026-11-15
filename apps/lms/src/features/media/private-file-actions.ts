'use server';
import { createPrivateFileService } from './private-file-service';
export async function loadPrivateFile(raw: unknown) {
  return createPrivateFileService({ baseUrl: process.env.LMS_API_BASE_URL })(raw);
}

/** Only the document reader admits PDF; image readers retain the raster-only policy. */
export async function loadPrivatePdf(raw: unknown) {
  return createPrivateFileService({ baseUrl: process.env.LMS_API_BASE_URL }, undefined, ['application/pdf'])(raw);
}
