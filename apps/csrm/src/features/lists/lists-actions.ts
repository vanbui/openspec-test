'use server';

import { revalidatePath } from 'next/cache';

import type { ConflictReason } from '../../lib/api/conflict-reasons';
import type { TransportResult } from '../../lib/api/transport/server-client';
import type { ListDivision } from './lists-domain';
import {
  asListDivision,
  createBusinessUnitInputSchema,
  createDivisionInputSchema,
  entryInputSchema,
  updateEntryInputSchema,
  type RequestListDivisionResponse,
} from './lists-schema';
import {
  createBusinessUnit,
  createDivision,
  reinstateBusinessUnit,
  reinstateDivision,
  retireBusinessUnit,
  retireDivision,
  updateBusinessUnit,
  updateDivision,
} from './lists-service';

/*
 * Phase 22 (22-21; D-19, D-25; 22-UI-SPEC §7.2): the Admin's list acts. Each checks its input as Strapi will, so a
 * malformed id or an empty label never leaves the server, calls its service function and, on success, revalidates the
 * page. A refusal answers only what crossed the transport (its status, closed reason and count); the editor words it in
 * family AA2 with the names it shows, and keeps what the Admin typed.
 */

export type ListActionResult =
  | { ok: true; data: ListDivision }
  | { ok: false; status?: number; reason?: ConflictReason; usedOn?: number };

const LIST_PATH = '/app/admin/divisions';

async function settle(result: Promise<TransportResult<RequestListDivisionResponse>>): Promise<ListActionResult> {
  const { data, error } = await result;
  if (error) {
    return {
      ok: false,
      ...(error.status !== undefined ? { status: error.status } : {}),
      ...(error.reason ? { reason: error.reason } : {}),
      ...(error.usedOn !== undefined ? { usedOn: error.usedOn } : {}),
    };
  }
  revalidatePath(LIST_PATH);
  return { ok: true, data: asListDivision(data.data) };
}

const refusedInput: ListActionResult = { ok: false, status: 400 };

export async function createDivisionAction(input: unknown): Promise<ListActionResult> {
  const parsed = createDivisionInputSchema.safeParse(input);
  return parsed.success ? settle(createDivision(parsed.data.label)) : refusedInput;
}

/** A rename (`label`) or a move (`position`) of a division. */
export async function updateDivisionAction(input: unknown): Promise<ListActionResult> {
  const parsed = updateEntryInputSchema.safeParse(input);
  if (!parsed.success) return refusedInput;
  const { id, ...update } = parsed.data;
  return settle(updateDivision(id, update));
}

export async function retireDivisionAction(input: unknown): Promise<ListActionResult> {
  const parsed = entryInputSchema.safeParse(input);
  return parsed.success ? settle(retireDivision(parsed.data.id)) : refusedInput;
}

export async function reinstateDivisionAction(input: unknown): Promise<ListActionResult> {
  const parsed = entryInputSchema.safeParse(input);
  return parsed.success ? settle(reinstateDivision(parsed.data.id)) : refusedInput;
}

export async function createBusinessUnitAction(input: unknown): Promise<ListActionResult> {
  const parsed = createBusinessUnitInputSchema.safeParse(input);
  return parsed.success ? settle(createBusinessUnit(parsed.data.divisionId, parsed.data.label)) : refusedInput;
}

/** A rename (`label`) or a move (`position`) of a business unit within its division. */
export async function updateBusinessUnitAction(input: unknown): Promise<ListActionResult> {
  const parsed = updateEntryInputSchema.safeParse(input);
  if (!parsed.success) return refusedInput;
  const { id, ...update } = parsed.data;
  return settle(updateBusinessUnit(id, update));
}

export async function retireBusinessUnitAction(input: unknown): Promise<ListActionResult> {
  const parsed = entryInputSchema.safeParse(input);
  return parsed.success ? settle(retireBusinessUnit(parsed.data.id)) : refusedInput;
}

export async function reinstateBusinessUnitAction(input: unknown): Promise<ListActionResult> {
  const parsed = entryInputSchema.safeParse(input);
  return parsed.success ? settle(reinstateBusinessUnit(parsed.data.id)) : refusedInput;
}
