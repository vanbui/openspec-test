/** Shared validation at the server byte boundary and before browser Blob allocation. */
export const EXAM_IMAGE_MAX_BYTES = 26_214_400;
export const EXAM_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;
export type ExamImageBytes = { bytes: Uint8Array<ArrayBuffer>; mime: string };
export function validExamImage(data: ExamImageBytes): boolean {
  return (EXAM_IMAGE_MIMES as readonly string[]).includes(data.mime) && data.bytes instanceof Uint8Array
    && data.bytes.byteLength > 0 && data.bytes.byteLength <= EXAM_IMAGE_MAX_BYTES;
}
export async function boundedExamImage(response: Response): Promise<Response> {
  if (response.status !== 200) return response;
  const mime = response.headers.get('content-type')?.trim().toLowerCase() ?? '';
  const raw = response.headers.get('content-length');
  const length = raw === null ? undefined : /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!(EXAM_IMAGE_MIMES as readonly string[]).includes(mime) || (length !== undefined && (!Number.isSafeInteger(length) || length < 1 || length > EXAM_IMAGE_MAX_BYTES)) || !response.body) {
    void response.body?.cancel().catch(() => {}); throw new Error('Invalid image');
  }
  const reader = response.body.getReader(), chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const next = await reader.read(); if (next.done) break;
      total += next.value.byteLength;
      if (total > EXAM_IMAGE_MAX_BYTES) { void reader.cancel().catch(() => {}); throw new Error('Invalid image'); }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  if (!total || (length !== undefined && total !== length)) throw new Error('Invalid image');
  const bytes = new Uint8Array(total); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new Response(bytes, { headers: response.headers });
}
