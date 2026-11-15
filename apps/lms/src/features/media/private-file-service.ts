import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { getShellAccess } from '@/features/access/access-service';
import { hasCapability, previewCapability } from '@/features/access/route-registry';
import { hasStudentNavigation } from '@/features/access/membership-schema';
import { readPrivateToken } from '@/lib/auth/session-adapter';
import { createLmsServerClient, type LmsServerClientOptions } from '@/lib/api/server-client';
import { responseFailure, type Result } from '@/features/shell/result';
export const FILE_BYTE_CAP = 26214400;
class InvalidPrivateFile extends Error {}
function fileHeaders(response: Response, allowedMime: readonly string[]) {
  const mime = response.headers.get('Content-Type')?.trim().toLowerCase();
  const raw = response.headers.get('Content-Length');
  const length = raw !== null && /^\d+$/.test(raw) ? Number(raw) : undefined;
  if (!mime || !allowedMime.includes(mime) || (raw !== null && (length === undefined || !Number.isSafeInteger(length) || length < 1 || length > FILE_BYTE_CAP))) throw new InvalidPrivateFile();
  return { mime, length };
}
/** Bound the response stream before the typed client's arrayBuffer parser allocates its result. */
async function boundedResponse(response: Response, allowedMime: readonly string[]) {
  if (response.status !== 200) return response;
  let length: number | undefined;
  // Cancellation is not awaited: a teed body settles only when every branch is cancelled, which would hang the refusal.
  try { ({ length } = fileHeaders(response, allowedMime)); } catch (error) { void response.body?.cancel().catch(() => {}); throw error; }
  if (!response.body) throw new InvalidPrivateFile();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > FILE_BYTE_CAP) { void reader.cancel().catch(() => {}); throw new InvalidPrivateFile(); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  if (total === 0 || (length !== undefined && length !== total)) throw new InvalidPrivateFile();
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new Response(bytes, { status: 200, headers: response.headers });
}
export const privateFileInputSchema = z.strictObject({ fileId: z.string().regex(/^[a-z0-9]{24}$/), scope: z.string().regex(/^[a-f0-9]{64}$/) });
export type PrivateFileInput = z.infer<typeof privateFileInputSchema>;
export type PrivateBytes = { bytes: Uint8Array<ArrayBuffer>; mime: string };
export type PrivateIdentity = { scope: string; operations: readonly string[] };
export async function privateFileIdentity(): Promise<PrivateIdentity | undefined> {
  const shell = await getShellAccess();
  if (shell.status !== 'available' || (!hasStudentNavigation(shell.membership) && !hasCapability(shell.access, previewCapability))) return undefined;
  const token = await readPrivateToken();
  const binding = token && typeof token.sub === 'string' && typeof token.jti === 'string' ? [token.sub, token.jti] : !token && shell.session.email ? [shell.session.email, shell.session.expires] : undefined;
  return binding ? { scope: createHash('sha256').update(JSON.stringify(binding)).digest('hex'), operations: shell.access.operations } : undefined;
}
/** No memoization: authorization and bytes are resolved for the current caller on every read. */
export function createPrivateFileService(options: LmsServerClientOptions, identity: () => Promise<PrivateIdentity | undefined> = privateFileIdentity, allowedMime: readonly string[] = ['image/png', 'image/jpeg', 'image/webp']) {
  return async (raw: unknown): Promise<Result<PrivateBytes>> => {
    const input = privateFileInputSchema.safeParse(raw);
    if (!input.success) return { status: 'refused' };
    const actor = await identity();
    if (!actor || actor.scope !== input.data.scope || !actor.operations.includes('GET:/api/v1/lms/files/{fileId}')) return { status: 'refused' };
    try {
      const client = createLmsServerClient(options);
      client.use({ onResponse: ({ response }) => boundedResponse(response, allowedMime) });
      const { data, response } = await client.GET('/v1/lms/files/{fileId}', { params: { path: { fileId: input.data.fileId } }, parseAs: 'arrayBuffer' });
      const failure = responseFailure(response);
      if (failure) return failure;
      const { mime } = fileHeaders(response, allowedMime);
      if (!(data instanceof ArrayBuffer) || data.byteLength < 1 || data.byteLength > FILE_BYTE_CAP) return { status: 'unavailable', reason: 'malformed' };
      const current = await identity();
      if (!current || current.scope !== actor.scope || !current.operations.includes('GET:/api/v1/lms/files/{fileId}')) return { status: 'refused' };
      return { status: 'available', data: { bytes: new Uint8Array(data), mime } };
    } catch (error) { return { status: 'unavailable', reason: error instanceof InvalidPrivateFile ? 'malformed' : 'network' }; }
  };
}
