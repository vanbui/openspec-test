import { exportMetadata, exportRequestSchema, type ExportRequest } from './schema';
import type { ExportResult } from './service';

/** Bounded byte action: only complete server-validated bytes can become a browser Blob. */
export async function receiveExport(result: Extract<ExportResult, { status: 'available' }>, request: ExportRequest, signal?: AbortSignal): Promise<Blob> {
  if (signal?.aborted) throw new Error('Export download cancelled.');
  const headers = new Headers({ 'Content-Type': result.metadata.mime, 'Content-Disposition': `attachment; filename="${result.metadata.filename}"`, 'Cache-Control': 'private, no-store' });
  if (result.metadata.contentLength !== undefined) headers.set('Content-Length', String(result.metadata.contentLength));
  const metadata = exportMetadata(headers, request.kind, request.input);
  if (!metadata || !(result.bytes instanceof Uint8Array) || result.bytes.byteLength === 0
    || (metadata.contentLength !== undefined && result.bytes.byteLength !== metadata.contentLength)) throw new Error('Export download interrupted.');
  return new Blob([new Uint8Array(result.bytes)], { type: metadata.mime });
}

export function offerExport(blob: Blob, filename: string): () => void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  let released = false;
  const release = () => { if (!released) { released = true; URL.revokeObjectURL(url); anchor.remove(); } };
  try {
    anchor.href = url; anchor.download = filename; anchor.hidden = true;
    document.body.append(anchor); anchor.click();
    // Give the browser a task to begin handling the download before releasing its URL.
    setTimeout(release, 0);
    return release;
  } catch { release(); throw new Error('Export download interrupted.'); }
}

const pendingKey = 'lms:pending-export';
export function readPendingExport(): ExportRequest | undefined {
  try { const parsed = exportRequestSchema.safeParse(JSON.parse(sessionStorage.getItem(pendingKey) ?? 'null')); return parsed.success ? parsed.data : undefined; }
  catch { return undefined; }
}
export function savePendingExport(request: ExportRequest): boolean {
  try {
    const prior = readPendingExport();
    if (prior && JSON.stringify(prior) !== JSON.stringify(request)) return false;
    sessionStorage.setItem(pendingKey, JSON.stringify(exportRequestSchema.parse(request))); return true;
  } catch { return false; }
}
export function clearPendingExport(requestId: string) {
  try { if (readPendingExport()?.input.requestId === requestId) sessionStorage.removeItem(pendingKey); } catch { /* Keep the in-memory recovery. */ }
}

export function exportOutcomeMessage(status: ExportResult['status'] | 'unknown' | 'prepared'): string {
  switch (status) {
    case 'prepared': return 'Download prepared. Your browser will handle saving the file.';
    case 'too-large': return 'This export has too many rows. Choose a smaller class or academic period and try again.';
    case 'unknown': case 'unavailable': case 'cancelled': return "We couldn't confirm the download completed. Retry the download.";
    case 'refused': return 'Your account no longer has access to this export.';
    case 'expired': return 'Your session has ended. Sign in again to review the export.';
    case 'not-found': return 'This class or academic period is no longer available. Review your selection.';
    case 'conflict': return 'This request identity was already used with different details. Review the export in Audit before trying again.';
    case 'rate-limited': return 'Please wait before trying again.';
    default: return "We couldn't prepare this download. Check your selection and try again.";
  }
}
