'use server';

import { revalidatePath } from 'next/cache';

import type { ConflictReason } from '../../lib/api/conflict-reasons';
import type { TransportResult } from '../../lib/api/transport/server-client';
import { SHARED_VIEWS_PATH, type SharedView } from './shared-views-domain';
import {
  asSharedView,
  renameSharedViewInputSchema,
  restoreSharedViewSharingInputSchema,
  transferSharedViewInputSchema,
  unshareSharedViewInputSchema,
  type SharedViewResponse,
} from './shared-views-schema';
import { renameSharedView, restoreSharedViewSharing, transferSharedView, unshareSharedView } from './shared-views-service';

/*
 * Phase 22 (22-23; D-20, D-25; 22-UI-SPEC §8): the Admin's shared-view acts. Each checks its input as Strapi will, calls
 * its service function and, on success, revalidates the page and answers the view with `changeId`, which the act's Undo
 * sends back as `undoOf`. A refusal answers only what crossed the transport (its status and closed reason); the page
 * words it in family AA3 with the names it shows.
 */

export type SharedViewActionResult =
  | { ok: true; data: SharedView; changeId: string | null }
  | { ok: false; status?: number; reason?: ConflictReason };

async function settle(result: Promise<TransportResult<SharedViewResponse>>): Promise<SharedViewActionResult> {
  const { data, error } = await result;
  if (error) {
    return {
      ok: false,
      ...(error.status !== undefined ? { status: error.status } : {}),
      ...(error.reason ? { reason: error.reason } : {}),
    };
  }
  revalidatePath(SHARED_VIEWS_PATH);
  return { ok: true, data: asSharedView(data.data), changeId: data.meta.changeId };
}

const refusedInput: SharedViewActionResult = { ok: false, status: 400 };

/** A transfer to an active Security Analyst (`expectedUpdatedAt`), or its Undo back to the previous owner (`undoOf`). */
export async function transferSharedViewAction(input: unknown): Promise<SharedViewActionResult> {
  const parsed = transferSharedViewInputSchema.safeParse(input);
  if (!parsed.success) return refusedInput;
  const { id, ...body } = parsed.data;
  return settle(transferSharedView(id, body));
}

/** A rename, or its Undo (the previous name, from the version the rename answered). */
export async function renameSharedViewAction(input: unknown): Promise<SharedViewActionResult> {
  const parsed = renameSharedViewInputSchema.safeParse(input);
  if (!parsed.success) return refusedInput;
  const { id, ...body } = parsed.data;
  return settle(renameSharedView(id, body));
}

/** Stops sharing a view: it is its owner's personal view again. */
export async function unshareSharedViewAction(input: unknown): Promise<SharedViewActionResult> {
  const parsed = unshareSharedViewInputSchema.safeParse(input);
  if (!parsed.success) return refusedInput;
  const { id, ...body } = parsed.data;
  return settle(unshareSharedView(id, body));
}

/** The Undo of Stop sharing: `undoOf` is the unshare's change. */
export async function restoreSharedViewSharingAction(input: unknown): Promise<SharedViewActionResult> {
  const parsed = restoreSharedViewSharingInputSchema.safeParse(input);
  if (!parsed.success) return refusedInput;
  const { id, ...body } = parsed.data;
  return settle(restoreSharedViewSharing(id, body));
}
