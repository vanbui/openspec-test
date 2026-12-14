import { z } from 'zod';

import { CHANGE_ACTIONS, CHANGE_AREAS, CHANGE_ROW_PROBLEMS, CHANGE_SUBJECT_TYPES, ROLE_FILTERS, STATUS_FILTERS } from './access-review-domain';

/*
 * Phase 22 (22-19; D-07, D-12): closed parsers for the access review's two reads, GET /v1/configuration_changes and
 * GET /v1/role_holders, each bound exactly as the contract declares it (ConfigurationChangeListResponse,
 * RoleHoldersResponse), so contract-response-parity.test.ts proves them. The change log never hides a row (the pilot's
 * ruling P22-E1 item 2): an item is a change, whose person `changedBy.documentId` is null once that person's IdamBox
 * User is gone, or a row Strapi could not read, served in its place as `{ id, createdAt, unreadable, problems }`. The
 * two are told apart by `unreadable`; 22-20 parses a setting's `recentChanges` with the same union.
 */

const pagination = z.object({
  page: z.number().int().min(1),
  pageSize: z.union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)]),
  pageCount: z.number().int().min(0),
  total: z.number().int().min(0),
}).strict();

const changeValue = z.union([
  z.string().max(1_000),
  z.number(),
  z.boolean(),
  z.null(),
  z.array(z.string().max(1_000)).max(1_000),
]);

const changeField = z.object({
  field: z.string().min(1).max(200),
  before: changeValue,
  after: changeValue,
  truncated: z.literal(true).optional(),
}).strict();

const changedBy = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('person'), documentId: z.string().min(1).max(255).nullable(), displayName: z.string().max(255) }).strict(),
  z.object({
    kind: z.literal('identity-platform'),
    operator: z.object({ id: z.union([z.number().int(), z.string().min(1)]), name: z.string(), email: z.string().nullable() }).strict(),
  }).strict(),
  z.object({ kind: z.literal('system'), source: z.enum(['seed', 'unattributed']) }).strict(),
]);

export const configurationChangeSchema = z.object({
  id: z.string().min(1).max(255),
  createdAt: z.string(),
  area: z.enum(CHANGE_AREAS),
  subjectType: z.enum(CHANGE_SUBJECT_TYPES),
  subjectRef: z.string().max(80),
  subjectLabel: z.string().max(255),
  subjectExists: z.boolean(),
  action: z.enum(CHANGE_ACTIONS),
  fields: z.array(changeField).max(500),
  reason: z.string().max(500).nullable(),
  changedBy,
  batchId: z.string().max(64).nullable(),
}).strict();

export const configurationChangeUnreadableSchema = z.object({
  id: z.string().nullable(),
  createdAt: z.string().nullable(),
  unreadable: z.literal(true),
  problems: z.array(z.enum(CHANGE_ROW_PROBLEMS)).min(1).max(CHANGE_ROW_PROBLEMS.length),
}).strict();

/** One change-log item: a change, or a row Strapi could not read, served in its place (P22-E1 item 2). */
export const configurationChangeItemSchema = z.union([configurationChangeUnreadableSchema, configurationChangeSchema]);

export const configurationChangeListResponseSchema = z.object({
  data: z.array(configurationChangeItemSchema).max(100),
  meta: z.object({ pagination, unreadable: z.number().int().min(0) }).strict(),
}).strict();

export type ConfigurationChange = z.infer<typeof configurationChangeSchema>;
export type ConfigurationChangeUnreadable = z.infer<typeof configurationChangeUnreadableSchema>;
export type ConfigurationChangeItem = z.infer<typeof configurationChangeItemSchema>;
export type ConfigurationChangeList = z.infer<typeof configurationChangeListResponseSchema>;
export type AccessReviewPagination = z.infer<typeof pagination>;

/* Role holders (D-07, D-09; X-79): the four role summaries, one page of people, and when recording started. */

const roleName = z.enum(['Admin', 'Security Analyst', 'Security Analyst Agent']);

const roleHolderRole = z.object({
  key: z.enum(['admin', 'security-analyst', 'security-analyst-agent']),
  name: roleName,
  since: z.string().nullable(),
  sinceBefore: z.string().nullable(),
}).strict();

const roleHolderReviewNote = z.object({
  code: z.enum(['admin-and-security-analyst', 'holds-agent-role', 'inactive-with-role']),
  roles: z.array(roleName).min(1).max(3).optional(),
}).strict();

const roleHolderPerson = z.object({
  documentId: z.string().min(1).max(255),
  displayName: z.string().max(255),
  username: z.string().max(255),
  email: z.string().max(255),
  accountStatus: z.enum(['active', 'inactive']),
  roles: z.array(roleHolderRole).max(3),
  identityLinked: z.boolean(),
  reviewNotes: z.array(roleHolderReviewNote).max(3),
}).strict();

const roleHolderRoleSummary = z.object({
  key: z.enum(['admin', 'security-analyst', 'security-analyst-agent', 'requestor-only']),
  name: z.enum(['Admin', 'Security Analyst', 'Security Analyst Agent', 'Requestor only']),
  description: z.string().max(2_000),
  holders: z.number().int().min(0),
}).strict();

export const roleHoldersResponseSchema = z.object({
  data: z.object({
    // The contract serves all four; like RiskScale's bands, only the upper bound is checked, as the parity payload holds one.
    roles: z.array(roleHolderRoleSummary).max(4),
    people: z.array(roleHolderPerson).max(100),
    recordingStartedAt: z.string(),
  }).strict(),
  meta: z.object({ pagination }).strict(),
}).strict();

export type RoleHolders = z.infer<typeof roleHoldersResponseSchema>;
export type RoleHolderPerson = z.infer<typeof roleHolderPerson>;
export type RoleHolderRole = z.infer<typeof roleHolderRole>;
export type RoleHolderReviewNote = z.infer<typeof roleHolderReviewNote>;
export type RoleHolderRoleSummary = z.infer<typeof roleHolderRoleSummary>;

/*
 * The two exports' filters (22-19; decision 12): what each list's address holds, minus the page, refused rather than
 * dropped when a value is one the read does not take, so the file holds exactly the list's rows (17-18).
 */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const token = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const roleHoldersExportQuerySchema = z.object({
  role: z.enum(ROLE_FILTERS).optional(),
  status: z.enum(STATUS_FILTERS).optional(),
  notes: z.literal('any').optional(),
  person: token.optional(),
}).strict();

export const changeLogExportQuerySchema = z.object({
  area: z.enum(CHANGE_AREAS).optional(),
  subject: z.string().trim().min(1).max(100).optional(),
  subjectType: z.enum(CHANGE_SUBJECT_TYPES).optional(),
  subjectRef: z.string().min(1).max(80).optional(),
  changedBy: token.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  batch: token.optional(),
}).strict()
  .refine((query) => (query.subjectType === undefined) === (query.subjectRef === undefined))
  .refine((query) => !query.from || !query.to || query.from <= query.to);

export type RoleHoldersExportQuery = z.infer<typeof roleHoldersExportQuerySchema>;
export type ChangeLogExportQuery = z.infer<typeof changeLogExportQuerySchema>;
