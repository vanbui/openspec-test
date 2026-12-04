import 'server-only';

import { z } from 'zod';

import {
  createStrapiClient,
  normalizeTransportError,
  type TransportError,
  type TransportResult,
} from '../../lib/api/transport/server-client';
import { ATTACHMENT_RESPONSE_CONTENT_TYPES, validateAttachmentFileResponse, type FileResponseFailure } from '../../lib/files/file-response';
import type { ContractResponseParser } from '../assessments/assessment-service';

/*
 * Phase 20 (20-17; D-18; 20-UI-SPEC §3.5): a released risk's treatment evidence, through the typed server client only:
 * the list with its limits, one file's upload (multipart, with an optional progress note), its download (checked by
 * Phase 14's shared file validator before a byte leaves the server) and its soft removal or restore. Strapi decides
 * who may do each and scans every file; evidence never reaches the AI, so it holds no AI fact.
 */
const personSchema = z.object({ documentId: z.string().min(1).max(255), displayName: z.string().nullable() }).strict();

export const treatmentEvidenceSchema = z.object({
  id: z.string().min(1).max(255),
  fileName: z.string().min(1).max(255),
  fileType: z.enum(['pdf', 'docx', 'xlsx', 'pptx', 'csv', 'txt', 'png', 'jpeg']),
  byteSize: z.number().int().min(1).max(26_214_400),
  uploadedBy: personSchema.nullable(),
  uploaderPart: z.enum(['treatment-owner', 'risk-owner', 'security-analyst']),
  uploadedAt: z.string(),
  scanStatus: z.enum(['pending', 'clean', 'blocked']),
  removedAt: z.string().nullable(),
  removedBy: personSchema.nullable(),
  progressNoteId: z.string().max(255).nullable(),
  canRemove: z.boolean(),
  canRestore: z.boolean(),
}).strict();
export const treatmentEvidenceListResponseSchema = z.object({
  data: z.array(treatmentEvidenceSchema).max(60),
  meta: z.object({ limits: z.object({ maxBytes: z.number().int(), maxActive: z.number().int(), active: z.number().int().min(0) }).strict() }).strict(),
}).strict();
export const treatmentEvidenceResponseSchema = z.object({ data: treatmentEvidenceSchema }).strict();

export type TreatmentEvidence = z.infer<typeof treatmentEvidenceSchema>;
export type TreatmentEvidenceList = z.infer<typeof treatmentEvidenceListResponseSchema>;

export const responseParserModule = {
  modulePath: 'features/treatment/evidence-service.ts',
  mode: 'parsers' as const,
  parsers: [
    { label: 'evidence.listEvidence', component: 'TreatmentEvidenceListResponse', parser: treatmentEvidenceListResponseSchema },
    { label: 'evidence.uploadEvidence', component: 'TreatmentEvidenceUploadResponse', parser: treatmentEvidenceResponseSchema },
    { label: 'evidence.setEvidenceRemoval', component: 'TreatmentEvidenceUploadResponse', parser: treatmentEvidenceResponseSchema },
  ] as const satisfies readonly ContractResponseParser[],
  fileResponses: [
    { label: 'evidence.downloadEvidence', path: '/v1/risks/{riskId}/evidence/{evidenceId}/content', method: 'get' as const, contentTypes: ATTACHMENT_RESPONSE_CONTENT_TYPES },
  ],
};

type ClientResponse = { data?: unknown; error?: unknown; response: { status: number; headers: Headers } };
const multipartBodySerializer = (body: unknown) => body as FormData;

type StrapiClient = Awaited<ReturnType<typeof createStrapiClient>>;

/* WT-23: the client is made inside the try, so a session that can't make it is a normalized failure, as any transport one. */
async function call<T>(invoke: (client: StrapiClient) => Promise<ClientResponse>, parse: (payload: unknown) => T): Promise<TransportResult<T>> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await invoke(client);
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    return { data: parse(data), error: null };
  } catch (error) {
    return normalizeTransportError(error);
  }
}

export async function listEvidence(riskId: string): Promise<TransportResult<TreatmentEvidenceList>> {
  return call((client) => client.GET('/v1/risks/{riskId}/evidence', { params: { path: { riskId } } }) as Promise<ClientResponse>, (payload) => treatmentEvidenceListResponseSchema.parse(payload));
}

export async function uploadEvidence(riskId: string, file: File, noteId?: string): Promise<TransportResult<TreatmentEvidence>> {
  const form = new FormData();
  form.set('file', file, file.name);
  if (noteId !== undefined) form.set('noteId', noteId);
  return call(
    (client) => client.POST('/v1/risks/{riskId}/evidence', { params: { path: { riskId } }, body: form as never, bodySerializer: multipartBodySerializer }) as Promise<ClientResponse>,
    (payload) => treatmentEvidenceResponseSchema.parse(payload).data,
  );
}

export async function setEvidenceRemoval(riskId: string, evidenceId: string, removed: boolean): Promise<TransportResult<TreatmentEvidence>> {
  return call(
    (client) => client.PUT('/v1/risks/{riskId}/evidence/{evidenceId}/removal', { params: { path: { riskId, evidenceId } }, body: { data: { removed } } }) as Promise<ClientResponse>,
    (payload) => treatmentEvidenceResponseSchema.parse(payload).data,
  );
}

export type EvidenceDownloadResult =
  | { data: { fileName: string; contentType: string; bytes: Uint8Array }; error: null }
  | { data: null; error: TransportError | { kind: 'file-check'; failure: FileResponseFailure } };

export async function downloadEvidence(riskId: string, evidenceId: string): Promise<EvidenceDownloadResult> {
  try {
    const client = await createStrapiClient();
    const { data, error, response } = await client.GET('/v1/risks/{riskId}/evidence/{evidenceId}/content', { params: { path: { riskId, evidenceId } }, parseAs: 'arrayBuffer' });
    if (error !== undefined || data === undefined) return normalizeTransportError(error, response.status);
    const checked = validateAttachmentFileResponse({ contentType: response.headers.get('content-type'), contentDisposition: response.headers.get('content-disposition'), bytes: new Uint8Array(data as ArrayBuffer) });
    if (!checked.ok) return { data: null, error: { kind: 'file-check', failure: checked.failure } };
    return { data: { fileName: checked.fileName, contentType: checked.contentType, bytes: checked.bytes }, error: null };
  } catch (error) {
    return normalizeTransportError(error);
  }
}
