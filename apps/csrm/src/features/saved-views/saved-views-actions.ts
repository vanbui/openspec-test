'use server';

import { z } from 'zod';

import { savedViewRefusal } from '../../lib/api/risk-table-refusal-copy';
import type { TransportError } from '../../lib/api/transport/server-client';
import { SAVED_VIEW_KEYS, SAVED_VIEW_VISIBILITIES, type SavedView } from './saved-views-schema';
import { createSavedView, deleteSavedView, listSavedViews, updateSavedView } from './saved-views-service';

/*
 * The saved views' Server Actions (18-UI-SPEC §5.2, §12 X4; D-09): one per operation. Each validates its input, calls the
 * one typed service function, and returns the data or the refusal's status, closed reason and X4 sentence, never the
 * served message. Strapi decides who reads and changes a view (18-10); the context (the owner's name, the typed name) only
 * fills the sentence. Nothing here is authorisation.
 *
 * X4 names four rows. `SAVED_VIEW_LIMIT` (a 51st view) and `SAVED_VIEW_INVALID` have none (18-11's family X4 left them to
 * this plan): the views menu stops offering `Save as new view` at 50 views, so the limit is met only in a race, and the web
 * writes Strapi's own canonical definition, so an invalid one is a defect. Both read X4's retryable row, as any other
 * failure does (executor decision, pending the pilot's confirmation; no new words).
 */
export type SavedViewActionFailure = { ok: false; status?: number; reason?: TransportError['reason']; message: string };
export type SavedViewActionResult<T> = { ok: true; data: T } | SavedViewActionFailure;

const nameSchema = z.string().trim().min(1).max(80);
const definitionSchema = z.object({ schemaVersion: z.literal(1) }).passthrough();
const idSchema = z.string().trim().min(1).max(255);
const contextSchema = z.object({ ownerName: z.string().max(255).optional() }).strict().optional();

const listInput = z.object({ viewKey: z.enum(SAVED_VIEW_KEYS) }).strict();
const createInput = z.object({
  viewKey: z.enum(SAVED_VIEW_KEYS),
  name: nameSchema,
  visibility: z.enum(SAVED_VIEW_VISIBILITIES).optional(),
  definition: definitionSchema,
}).strict();
const updateInput = z.object({
  viewId: idSchema,
  changes: z.object({ name: nameSchema.optional(), visibility: z.enum(SAVED_VIEW_VISIBILITIES).optional(), definition: definitionSchema.optional() }).strict(),
  context: contextSchema,
}).strict();
const deleteInput = z.object({ viewId: idSchema, context: contextSchema }).strict();

function failure(error: Pick<TransportError, 'status' | 'reason'>, context: { name?: string; ownerName?: string }): SavedViewActionFailure {
  const { status, reason } = error;
  const copy = reason === 'SAVED_VIEW_NAME_TAKEN' && context.name
    ? savedViewRefusal({ case: 'name-taken', name: context.name })
    : reason === 'NOT_VIEW_OWNER' && context.ownerName
      ? savedViewRefusal({ case: 'not-view-owner', owner: context.ownerName })
      : status === 404
        ? savedViewRefusal({ case: 'not-found' })
        : savedViewRefusal({ case: 'network' });
  return { ok: false, ...(status === undefined ? {} : { status }), ...(reason === undefined ? {} : { reason }), message: copy.body };
}

const invalidInput = (): SavedViewActionFailure => ({ ok: false, status: 400, message: savedViewRefusal({ case: 'network' }).body });

export async function listSavedViewsAction(input: unknown): Promise<SavedViewActionResult<SavedView[]>> {
  const parsed = listInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  const result = await listSavedViews(parsed.data.viewKey);
  return result.error ? failure(result.error, {}) : { ok: true, data: result.data };
}

export async function createSavedViewAction(input: unknown): Promise<SavedViewActionResult<SavedView>> {
  const parsed = createInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  const result = await createSavedView(parsed.data);
  return result.error ? failure(result.error, { name: parsed.data.name }) : { ok: true, data: result.data };
}

export async function updateSavedViewAction(input: unknown): Promise<SavedViewActionResult<SavedView>> {
  const parsed = updateInput.safeParse(input);
  if (!parsed.success || Object.keys(parsed.data.changes).length === 0) return invalidInput();
  const result = await updateSavedView(parsed.data.viewId, parsed.data.changes);
  const ownerName = parsed.data.context?.ownerName;
  return result.error
    ? failure(result.error, { ...(parsed.data.changes.name ? { name: parsed.data.changes.name } : {}), ...(ownerName ? { ownerName } : {}) })
    : { ok: true, data: result.data };
}

export async function deleteSavedViewAction(input: unknown): Promise<SavedViewActionResult<null>> {
  const parsed = deleteInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  const result = await deleteSavedView(parsed.data.viewId);
  const ownerName = parsed.data.context?.ownerName;
  return result.error ? failure(result.error, ownerName ? { ownerName } : {}) : { ok: true, data: null };
}
