/* Ported by intent from the EdBright Portal source (apps/backend/src/api/online-test-authoring/target.ts); retargeted to the lms-* model (Phase 8, D-20). */
/**
 * The discriminated authoring target for the Online Test composite authoring
 * flow (issue #857, S5 of #852).
 *
 * Every online test hangs off EXACTLY ONE target (the #853 XOR invariant):
 *
 *   - `module`   → the test belongs to a module; its KP scope is derived
 *                  server-side through module → class → subjectLevel.
 *   - `entrance` → the test is an entrance test targeted directly at a subject
 *                  level; KP scope IS the selected subject level.
 *
 * This module owns the PURE rules for parsing, normalizing, and comparing
 * targets so every later layer — the authoring controller, the DOCX
 * enrichment pipeline, and the admin authoring UI — receives ONE canonical
 * target shape and can never accidentally use a module id for an entrance test
 * or a subject-level id for a module test.
 *
 * Side-effect-free: no Strapi runtime, no DB access.
 */


import { AuthoringValidationError as ValidationError } from './errors';

/** The canonical, server-validated authoring target. */
export type AuthoringTarget =
  | { type: 'module'; moduleDocumentId: string }
  | { type: 'entrance'; subjectLevelDocumentId: string };

export type AuthoringTargetType = AuthoringTarget['type'];

/** The legal enum values; an explicit value outside this set is rejected. */
export const AUTHORING_TARGET_TYPES: readonly AuthoringTargetType[] = ['module', 'entrance'] as const;

function isNonBlankString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** A "blank" target slot: undefined, null, or a whitespace-only string. */
function isBlank(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

/**
 * Parse and validate a raw authoring target from an incoming payload.
 *
 * Rules (the exact truth table):
 *
 *   - missing `type` means `module` (legacy callers) — but an EXPLICIT value
 *     outside `module | entrance` is rejected;
 *   - `module` requires a non-blank `moduleDocumentId` and NO non-blank
 *     `subjectLevelDocumentId`;
 *   - `entrance` requires a non-blank `subjectLevelDocumentId` and NO non-blank
 *     `moduleDocumentId`;
 *   - both targets, neither target, and a non-blank irrelevant target are
 *     rejected;
 *   - whitespace is trimmed ONLY for validation/normalization — the trimmed id
 *     is what callers persist, never the raw string.
 *
 * Throws a single ValidationError naming the problem; returns the normalized
 * discriminated target when valid.
 */
export function parseAuthoringTarget(input: {
  type?: unknown;
  moduleDocumentId?: unknown;
  subjectLevelDocumentId?: unknown;
}): AuthoringTarget {
  const rawType: unknown = input.type;
  const type: AuthoringTargetType = rawType === undefined ? 'module' : (rawType as AuthoringTargetType);

  if (!AUTHORING_TARGET_TYPES.includes(type)) {
    throw new ValidationError(
      `Invalid authoring type: expected "module" or "entrance", received ${JSON.stringify(rawType)}.`,
    );
  }

  if (type === 'module') {
    if (!isNonBlankString(input.moduleDocumentId)) {
      throw new ValidationError('A module test requires a moduleDocumentId.');
    }
    if (!isBlank(input.subjectLevelDocumentId)) {
      throw new ValidationError(
        'A module test must not carry a subjectLevelDocumentId; choose either a module or a subject level, not both.',
      );
    }
    return { type: 'module', moduleDocumentId: input.moduleDocumentId.trim() };
  }

  // type === 'entrance'
  if (!isNonBlankString(input.subjectLevelDocumentId)) {
    throw new ValidationError('An entrance test requires a subjectLevelDocumentId.');
  }
  if (!isBlank(input.moduleDocumentId)) {
    throw new ValidationError(
      'An entrance test must not carry a moduleDocumentId; choose either a module or a subject level, not both.',
    );
  }
  return { type: 'entrance', subjectLevelDocumentId: input.subjectLevelDocumentId.trim() };
}

/**
 * Map a normalized target to the persistence shape: `type` plus the two
 * relation ids with the INACTIVE relation explicitly `null`, so an update can
 * never leave both links populated (#853 XOR).
 */
export function authoringTargetRelationData(target: AuthoringTarget): {
  type: AuthoringTargetType;
  moduleDocumentId: string | null;
  subjectLevelDocumentId: string | null;
} {
  if (target.type === 'module') {
    return { type: 'module', moduleDocumentId: target.moduleDocumentId, subjectLevelDocumentId: null };
  }
  return { type: 'entrance', moduleDocumentId: null, subjectLevelDocumentId: target.subjectLevelDocumentId };
}

/**
 * A stable string identity for a target — used by the structural-change
 * comparison and by the import race guard so a module-to-entrance change or a
 * target switch within either type is always detected.
 */
export function authoringTargetIdentity(target: AuthoringTarget): string {
  return target.type === 'module' ? `module:${target.moduleDocumentId}` : `entrance:${target.subjectLevelDocumentId}`;
}

/**
 * The active target's relation id — the one that scopes KP validation and
 * enrichment. `null` when the loaded row is missing/orphaned (never derived
 * from the untrusted other slot).
 */
export function authoringTargetId(target: AuthoringTarget): string {
  return target.type === 'module' ? target.moduleDocumentId : target.subjectLevelDocumentId;
}

/**
 * Normalize the schedule metadata for a target. Entrance tests are
 * assignment-controlled rather than time-window-controlled (design §9), so an
 * entrance target canonicalizes `startDate`, `endDate`, and `dueDate` to null.
 * Module targets keep the caller's values.
 */
export function normalizeAuthoringSchedule(
  target: AuthoringTarget,
  dates: { startDate?: string | null; endDate?: string | null; dueDate?: string | null },
): { startDate: string | null; endDate: string | null; dueDate: string | null } {
  if (target.type === 'entrance') {
    return { startDate: null, endDate: null, dueDate: null };
  }
  return {
    startDate: dates.startDate ?? null,
    endDate: dates.endDate ?? null,
    dueDate: dates.dueDate ?? null,
  };
}
