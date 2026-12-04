/*
 * Division and business-unit suggestions (Phase 20 D-22): at most eight distinct values in use, trimmed and matched
 * case-insensitively, the oldest request's casing kept for each folded value, alphabetical. A human Security Analyst reads the
 * values on every request in review scope and on their own drafts; anyone else reads only the requests they raised, so no
 * Requestor learns of another's request. The service identity is refused by the policy before this runs.
 */
type RecordValue = Record<string, unknown>;
type Docs = { findMany: (query: RecordValue) => Promise<RecordValue[]> };

export const REQUEST_FIELD_SUGGESTIONS_MAX = 8;
/** The most requests one suggestion read scans; a larger match set keeps its newest requests (20-review BA-12). */
const REQUEST_FIELD_SUGGESTIONS_SCAN = 2_000;
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const FIELDS = ["division", "businessUnit"] as const;

export type RequestFieldSuggestionsQuery = Readonly<{ field: typeof FIELDS[number]; q: string }>;

export class RequestFieldSuggestionsError extends Error {
  constructor(public readonly status: 400 | 403, message: string) {
    super(message);
    this.name = "RequestFieldSuggestionsError";
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Exactly `field` (division or businessUnit) and `q` (1 to 100 characters after trim), once each; else 400. */
export function parseRequestFieldSuggestionsQuery(value: unknown): RequestFieldSuggestionsQuery {
  const invalid = () => new RequestFieldSuggestionsError(400, "CSRM request field suggestions query is invalid.");
  if (!isRecord(value)) throw invalid();
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes("field") || !keys.includes("q")) throw invalid();
  const { field, q } = value;
  if (typeof field !== "string" || !(FIELDS as readonly string[]).includes(field)) throw invalid();
  if (typeof q !== "string" || q.trim().length < 1 || q.trim().length > 100) throw invalid();
  return { field: field as RequestFieldSuggestionsQuery["field"], q: q.trim() };
}

/** GET /v1/request_field_suggestions: the caller's suggestions, by the record rule above. */
export async function listRequestFieldSuggestions(strapi: unknown, state: unknown, query: RequestFieldSuggestionsQuery): Promise<string[]> {
  const record = isRecord(state) ? state : {};
  const viewer = isRecord(record.idamboxUser) && typeof record.idamboxUser.documentId === "string" ? record.idamboxUser.documentId : null;
  if (!viewer) throw new RequestFieldSuggestionsError(403, "CSRM FunctionAPI access is denied.");
  const facts = isRecord(record.csrmAuthorization) ? record.csrmAuthorization : {};
  const own = { requestor: { documentId: { $eq: viewer } } };
  // A human analyst reads every request but another person's draft; anyone else reads only their own requests.
  const scope = facts.humanAnalyst === true ? { $or: [{ requestStatus: { $ne: "draft" } }, own] } : own;
  const rows = await (strapi as { documents: (uid: string) => Docs }).documents(REQUEST_UID).findMany({
    filters: { $and: [scope, { [query.field]: { $containsi: query.q } }] },
    fields: ["documentId", query.field],
    // The newest matches, so a value just brought into use is suggested past the scan bound (BA-12); read back oldest
    // first below, so the casing kept for a folded value is the oldest scanned request's, whatever the ids.
    sort: ["id:desc"],
    limit: REQUEST_FIELD_SUGGESTIONS_SCAN,
  });
  const needle = query.q.toLowerCase();
  const seen = new Map<string, string>();
  for (const row of [...rows].reverse()) {
    const value = row[query.field];
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    const folded = trimmed.toLowerCase();
    if (trimmed.length === 0 || !folded.includes(needle) || seen.has(folded)) continue;
    seen.set(folded, trimmed);
  }
  return [...seen.entries()].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .slice(0, REQUEST_FIELD_SUGGESTIONS_MAX)
    .map(([, value]) => value);
}
