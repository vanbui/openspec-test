/*
 * Phase 17.1 (17-REVIEW-DISPOSITION BR-10, carried; 17.1-PLAN-CHECK iteration 2, W1 and decision 8): the response
 * stage's shared helpers, written once. Phase 17's response-rounds.ts, round-responses.ts and response-decisions.ts and
 * Phase 17.1's acceptance-rounds.ts and acceptance-projection.ts import them and keep no copy, so a relation, an instant
 * and a person read alike everywhere on the stage. assessment-participation.ts keeps its own tri-state relationId
 * (`undefined` for a malformed relation), which is a different function. Pure: nothing here reads Strapi.
 */

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 255;
}

/** A relation's documentId, given as the id itself or as a populated record; null for anything else. */
export function relationId(value: unknown): string | null {
  if (isId(value)) return value;
  return isRecord(value) && isId(value.documentId) ? value.documentId : null;
}

/** A stored instant as an ISO string; null when absent or not a time. */
export function instant(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const time = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

/** A person as the stage publishes them (ActiveUserSummary). */
export type StagePerson = { documentId: string; displayName: string };

/**
 * A populated person as `{ documentId, displayName }`. By default a record without a string `displayName` is no person
 * (null), as the rounds' openedBy and closedBy read; with `{ blankName: true }` it is the person with a blank name, as
 * the rounds read's responders and owners read. Anything without a documentId is null in both forms.
 */
export function personOf(value: unknown, options: { blankName?: boolean } = {}): StagePerson | null {
  if (!isRecord(value) || !isId(value.documentId)) return null;
  if (typeof value.displayName === "string") return { documentId: value.documentId, displayName: value.displayName };
  return options.blankName === true ? { documentId: value.documentId, displayName: "" } : null;
}

/** The statuses a response passes through (Phase 17 D-31). */
export const RESPONSE_STATUSES = ["requested", "draft", "submitted", "not-submitted"] as const;
export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];
