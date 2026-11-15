import { LmsDomainError } from "./rules";

// Pure: no Strapi import. Resolves a Document Service relation input against the persisted set.

function invalid(): never {
  throw new LmsDomainError("LMS_RELATION_INPUT_INVALID", "Use document identifiers for relations.");
}

// Strapi 5 accepts a `position` hint next to a connected document; it orders, never identifies.
const REFERENCE_KEYS = new Set(["documentId", "position"]);

function referenceId(value: unknown): string {
  if (typeof value === "string" && value.length > 0 && !/^\d+$/.test(value)) return value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const ref = value as Record<string, unknown>;
    if (typeof ref.documentId === "string" && Object.keys(ref).every((key) => REFERENCE_KEYS.has(key))) return referenceId(ref.documentId);
  }
  return invalid();
}

function referenceIds(value: unknown): string[] {
  return (Array.isArray(value) ? value : [value]).map(referenceId);
}

/** Document ids of a populated relation value (one row, many rows or none). */
export function persistedRelationIds(value: unknown): string[] {
  if (value == null) return [];
  return (Array.isArray(value) ? value : [value]).map((row) => {
    const documentId = row && typeof row === "object" ? (row as { documentId?: unknown }).documentId : undefined;
    if (typeof documentId !== "string") return invalid();
    return documentId;
  });
}

/**
 * The final persisted documentId set after applying `input` to `current`:
 * omitted keeps it; null or [] empties it; ids or { documentId } objects replace it;
 * { set } replaces; { connect, disconnect } applies both (repeats and absent ids are no-ops).
 */
export function effectiveRelationIds(current: readonly string[], input: unknown): string[] {
  if (input === undefined) return [...new Set(current)];
  if (input === null) return [];
  if (typeof input === "string" || Array.isArray(input)) return [...new Set(referenceIds(input))];
  if (typeof input !== "object") return invalid();
  const delta = input as Record<string, unknown>;
  if ("documentId" in delta) return referenceIds(delta);
  const keys = Object.keys(delta);
  if (!keys.length || keys.some((key) => !["set", "connect", "disconnect"].includes(key))
    || ("set" in delta && keys.length > 1)) return invalid();
  if ("set" in delta) return [...new Set(referenceIds(delta.set ?? []))];
  const result = new Set(current);
  if (delta.disconnect !== undefined) for (const id of referenceIds(delta.disconnect)) result.delete(id);
  if (delta.connect !== undefined) for (const id of referenceIds(delta.connect)) result.add(id);
  return [...result];
}
