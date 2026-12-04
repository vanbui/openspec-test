import { z } from 'zod';

/*
 * The saved views' schemas (18-10; docs/contract-gaps/phase-18-saved-views.md; the contract's SavedView, SavedViewListResponse,
 * SavedViewResponse, SavedViewCreateRequest and SavedViewUpdateRequest). They parse what Strapi serves and bound what the
 * Server Actions send. The definition is held as an object here and read fail safe by the risk table's own module
 * (risk-table-view.ts's parseViewDefinition), which the export reads too, so a view never grants data (T-18-40, T-18-41).
 * Server-side only: client modules stay zod-free.
 */

// Phase 20 (20-10; D-23): the Risk register's views.
export const SAVED_VIEW_KEYS = ['assessment-risks', 'risk-register'] as const;
export const SAVED_VIEW_VISIBILITIES = ['personal', 'analysts'] as const;
export const SAVED_VIEW_NAME_MAX_LENGTH = 80;
/** 18-10's bound: a person keeps at most 50 views of a table. */
export const SAVED_VIEWS_PER_OWNER = 50;

const documentIdSchema = z.string().min(1).max(255);
/** The envelope only; its entries are read fail safe against the offered columns where the view is applied. */
const definitionSchema = z.object({ schemaVersion: z.literal(1) }).passthrough();

export const savedViewSchema = z.object({
  id: documentIdSchema,
  viewKey: z.enum(SAVED_VIEW_KEYS),
  name: z.string().min(1).max(SAVED_VIEW_NAME_MAX_LENGTH),
  visibility: z.enum(SAVED_VIEW_VISIBILITIES),
  owner: z.object({ documentId: documentIdSchema, displayName: z.string().max(255) }).strict(),
  mine: z.boolean(),
  definition: definitionSchema.nullable(),
  updatedAt: z.string().min(1).max(64),
}).strict();
export type SavedView = z.infer<typeof savedViewSchema>;

export const savedViewListResponseSchema = z.object({ data: z.array(savedViewSchema).max(1_050) }).strict();
export const savedViewResponseSchema = z.object({ data: savedViewSchema }).strict();

/** The name as Strapi stores it: trimmed, 1 to 80 characters. */
const nameSchema = z.string().trim().min(1).max(SAVED_VIEW_NAME_MAX_LENGTH);
/** A definition the web wrote with the table's canonical serialiser, bounded as the record bounds it (16,384 bytes). */
const sentDefinitionSchema = definitionSchema.refine((value) => new TextEncoder().encode(JSON.stringify(value)).length <= 16_384);

export const savedViewCreateRequestSchema = z.object({
  viewKey: z.enum(SAVED_VIEW_KEYS),
  name: nameSchema,
  visibility: z.enum(SAVED_VIEW_VISIBILITIES).optional(),
  definition: sentDefinitionSchema,
}).strict();
export type SavedViewCreateRequest = z.infer<typeof savedViewCreateRequestSchema>;

export const savedViewUpdateRequestSchema = z.object({
  name: nameSchema.optional(),
  visibility: z.enum(SAVED_VIEW_VISIBILITIES).optional(),
  definition: sentDefinitionSchema.optional(),
}).strict().refine((value) => Object.keys(value).length > 0);
export type SavedViewUpdateRequest = z.infer<typeof savedViewUpdateRequestSchema>;

export const savedViewIdSchema = documentIdSchema;
export const savedViewKeySchema = z.enum(SAVED_VIEW_KEYS);
