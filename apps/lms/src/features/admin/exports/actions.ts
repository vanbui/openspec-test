'use server';
import { exportRequestSchema } from './schema';
import { createExportService, type ExportResult } from './service';

/** Return complete bounded bytes or a non-file outcome; upstream streams stay server-side. */
export async function prepareExport(raw: unknown): Promise<ExportResult> {
  const parsed = exportRequestSchema.safeParse(raw);
  if (!parsed.success) return { status: 'invalid' };
  return createExportService({ baseUrl: process.env.LMS_API_BASE_URL }).download(parsed.data.kind, parsed.data.input);
}
