/*
 * Phase 17 response drafts (D-31, D-33 to D-35; docs/contract-gaps/phase-17-response-rounds.md "Responses" and the
 * envelopes "draft v1" and "item v1"). Pure: it imports nothing from Strapi and reads nothing.
 *
 * - `parseResponseDraft` is the closed draft v1 envelope a save carries, checked for shape and bounds only: an
 *   incomplete control is kept (an autosave never loses input, G-4), but any key outside the envelope, a wrong type, an
 *   over-long text, more than 10 controls on a Risk, a duplicate control key or Risk, or more than the item or byte
 *   bound is refused (null; the save answers 400). Text is trimmed plain text; an optional text left empty is absent.
 * - `responseCompletenessIssues` is what a submission still needs (409 RESPONSE_INCOMPLETE), in draft order.
 * - `responseDraftToItems` maps a complete draft to its item inputs (item v1), in Risk then entry order.
 * - `carryForwardDraft` seeds the next round from a not-submitted draft (D-34).
 */

type RecordValue = Record<string, unknown>;

/** The bounds (research §B; the record's "Bounds" table). */
export const RESPONSE_CONTROLS_PER_RISK_MAX = 10;
export const RESPONSE_TITLE_MAX_LENGTH = 200;
export const RESPONSE_TEXT_MAX_LENGTH = 2000;
export const RESPONSE_REASON_MAX_LENGTH = 500;
export const RESPONSE_ITEMS_MAX = 500;
export const RESPONSE_DRAFT_MAX_BYTES = 262144;
export const PLANNED_DUE_DATE_MAX_YEARS = 5;
/** A control's client-chosen key, unique per Risk. */
export const RESPONSE_CONTROL_KEY_MAX_LENGTH = 64;
/** A documentId's bound, as every relation id the API takes. */
const ID_MAX_LENGTH = 255;

export const RESPONSE_CONTROL_STATUSES = ["Existing", "Planned"] as const;
export type ResponseControlStatus = (typeof RESPONSE_CONTROL_STATUSES)[number];

export type ResponseDraftControl = {
  key: string;
  title?: string;
  description?: string;
  status: ResponseControlStatus;
  ownerId?: string;
  dueDate?: string;
  evidence?: string;
};

export type ResponseDraftRisk = {
  riskId: string;
  controls: ResponseDraftControl[];
  proposedOwner?: { ownerId: string; reason?: string };
  comment?: string;
};

export type ResponseDraft = { schemaVersion: 1; nothingToAdd: boolean; risks: ResponseDraftRisk[] };

/** One thing a submission still needs (ResponseIncompleteErrorResponse's issue). */
export type ResponseIssueField = "title" | "ownerId" | "dueDate" | "evidence" | "reason" | "nothingToAdd";
export type ResponseCompletenessIssue = { riskId: string | null; key?: string; field: ResponseIssueField };

export const RESPONSE_ITEM_KINDS = ["proposed-control", "proposed-owner", "comment"] as const;
export type ResponseItemKind = (typeof RESPONSE_ITEM_KINDS)[number];

/** One item a submission creates: its Risk, its position in the response, its kind and its item v1 proposal. */
export type ResponseItemInput = { riskId: string; position: number; kind: ResponseItemKind; proposal: RecordValue };

/* Plain text: no control character but a tab, line feed or carriage return (the round message's rule). */
const DISALLOWED_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;
/* A single line: a title, a key or an id holds no line break or tab either. */
const LINE_BREAK = /[\t\n\r]/u;
const KEY_PATTERN = /^[A-Za-z0-9_-]+$/u;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/u;

const DRAFT_KEYS: ReadonlySet<string> = new Set(["schemaVersion", "nothingToAdd", "risks"]);
const RISK_KEYS: ReadonlySet<string> = new Set(["riskId", "controls", "proposedOwner", "comment"]);
const CONTROL_KEYS: ReadonlySet<string> = new Set(["key", "title", "description", "status", "ownerId", "dueDate", "evidence"]);
const OWNER_KEYS: ReadonlySet<string> = new Set(["ownerId", "reason"]);

/** Thrown inside the parser and caught at its edge: the envelope is refused as a whole. */
class DraftRefused extends Error {}

function refuse(): never {
  throw new DraftRefused();
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function closed(value: unknown, keys: ReadonlySet<string>): RecordValue {
  if (!isRecord(value) || Object.keys(value).some((key) => !keys.has(key))) refuse();
  return value;
}

/**
 * An optional text: absent, null or empty after trimming is absent; otherwise trimmed plain text of at most `max`
 * characters (a single line when `singleLine`).
 */
function optionalText(value: unknown, max: number, singleLine = false): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") refuse();
  const text = value.trim();
  if (text.length === 0) return undefined;
  if (text.length > max || DISALLOWED_CONTROL.test(text) || (singleLine && LINE_BREAK.test(text))) refuse();
  return text;
}

/** Whether `text` is plain text as a response holds it: no control character but a tab, line feed or carriage return. */
export function isPlainResponseText(text: string): boolean {
  return !DISALLOWED_CONTROL.test(text);
}

/** A required id: a non-empty single-line string of at most 255 characters, as given. */
function requiredId(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > ID_MAX_LENGTH || value.trim() !== value
    || DISALLOWED_CONTROL.test(value) || LINE_BREAK.test(value)) refuse();
  return value;
}

/** An optional id: absent, null or empty is absent; otherwise a required id. */
function optionalId(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return requiredId(value);
}

/** A real calendar date `YYYY-MM-DD` (never a date-time); its range is checked only at submission. */
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function optionalDate(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (!isCalendarDate(value)) refuse();
  return value;
}

function parseControl(value: unknown): ResponseDraftControl {
  const input = closed(value, CONTROL_KEYS);
  if (typeof input.key !== "string" || input.key.length === 0 || input.key.length > RESPONSE_CONTROL_KEY_MAX_LENGTH || !KEY_PATTERN.test(input.key)) refuse();
  if (typeof input.status !== "string" || !(RESPONSE_CONTROL_STATUSES as readonly string[]).includes(input.status)) refuse();
  const control: ResponseDraftControl = { key: input.key, status: input.status as ResponseControlStatus };
  const title = optionalText(input.title, RESPONSE_TITLE_MAX_LENGTH, true);
  const description = optionalText(input.description, RESPONSE_TEXT_MAX_LENGTH);
  const ownerId = optionalId(input.ownerId);
  const dueDate = optionalDate(input.dueDate);
  const evidence = optionalText(input.evidence, RESPONSE_TEXT_MAX_LENGTH);
  if (title !== undefined) control.title = title;
  if (description !== undefined) control.description = description;
  if (ownerId !== undefined) control.ownerId = ownerId;
  if (dueDate !== undefined) control.dueDate = dueDate;
  if (evidence !== undefined) control.evidence = evidence;
  return control;
}

function parseRisk(value: unknown): ResponseDraftRisk {
  const input = closed(value, RISK_KEYS);
  const riskId = requiredId(input.riskId);
  if (!Array.isArray(input.controls) || input.controls.length > RESPONSE_CONTROLS_PER_RISK_MAX) refuse();
  const controls = input.controls.map(parseControl);
  if (new Set(controls.map((control) => control.key)).size !== controls.length) refuse();
  const risk: ResponseDraftRisk = { riskId, controls };
  if (input.proposedOwner !== undefined && input.proposedOwner !== null) {
    const owner = closed(input.proposedOwner, OWNER_KEYS);
    const proposedOwner: { ownerId: string; reason?: string } = { ownerId: requiredId(owner.ownerId) };
    const reason = optionalText(owner.reason, RESPONSE_REASON_MAX_LENGTH);
    if (reason !== undefined) proposedOwner.reason = reason;
    risk.proposedOwner = proposedOwner;
  }
  const comment = optionalText(input.comment, RESPONSE_TEXT_MAX_LENGTH);
  if (comment !== undefined) risk.comment = comment;
  return risk;
}

/** The number of items a draft would create: its controls, proposed owners and comments. */
export function responseDraftItemCount(draft: ResponseDraft): number {
  return draft.risks.reduce((count, risk) => count + risk.controls.length + (risk.proposedOwner ? 1 : 0) + (risk.comment === undefined ? 0 : 1), 0);
}

/**
 * The closed draft v1 envelope, normalised (text trimmed, empty optional text absent), or null when anything is
 * outside it or its bounds. Completeness is not checked here.
 */
export function parseResponseDraft(value: unknown): ResponseDraft | null {
  try {
    const input = closed(value, DRAFT_KEYS);
    if (input.schemaVersion !== 1 || typeof input.nothingToAdd !== "boolean" || !Array.isArray(input.risks)) refuse();
    if (input.risks.length > RESPONSE_ITEMS_MAX) refuse();
    const risks = input.risks.map(parseRisk);
    if (new Set(risks.map((risk) => risk.riskId)).size !== risks.length) refuse();
    const draft: ResponseDraft = { schemaVersion: 1, nothingToAdd: input.nothingToAdd, risks };
    if (responseDraftItemCount(draft) > RESPONSE_ITEMS_MAX) refuse();
    if (Buffer.byteLength(JSON.stringify(draft), "utf8") > RESPONSE_DRAFT_MAX_BYTES) refuse();
    return draft;
  } catch (error) {
    if (error instanceof DraftRefused) return null;
    throw error;
  }
}

/** A draft with nothing in it, which submits only once Nothing to add is chosen (D-35). */
export function emptyResponseDraft(): ResponseDraft {
  return { schemaVersion: 1, nothingToAdd: false, risks: [] };
}

/** The server's UTC calendar date of `now`, `YYYY-MM-DD`. */
export function utcCalendarDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** The last due date a Planned control may take: five years after `todayUtc` (a 29 February rolls to 1 March). */
export function latestPlannedDueDate(todayUtc: string): string {
  const match = DATE_PATTERN.exec(todayUtc);
  if (!match) throw new Error("CSRM response date is invalid.");
  return new Date(Date.UTC(Number(match[1]) + PLANNED_DUE_DATE_MAX_YEARS, Number(match[2]) - 1, Number(match[3]))).toISOString().slice(0, 10);
}

/**
 * What a submission of `draft` still needs (D-31, D-35), in draft order: per control its title, its owner, then a due
 * date when Planned (from `todayUtc` to five years ahead) or evidence when Existing; per proposed owner its reason; and,
 * when the draft holds no item on a permitted Risk, Nothing to add unless chosen. Risks outside `permittedRiskIds` are
 * refused before completeness, so they are not read here.
 */
export function responseCompletenessIssues(draft: ResponseDraft, input: { permittedRiskIds: readonly string[]; todayUtc: string }): ResponseCompletenessIssue[] {
  const latest = latestPlannedDueDate(input.todayUtc);
  const issues: ResponseCompletenessIssue[] = [];
  let items = 0;
  for (const risk of draft.risks) {
    if (!input.permittedRiskIds.includes(risk.riskId)) continue;
    for (const control of risk.controls) {
      items += 1;
      const issue = (field: ResponseIssueField) => issues.push({ riskId: risk.riskId, key: control.key, field });
      if (control.title === undefined) issue("title");
      if (control.ownerId === undefined) issue("ownerId");
      if (control.status === "Planned" && (control.dueDate === undefined || control.dueDate < input.todayUtc || control.dueDate > latest)) issue("dueDate");
      if (control.status === "Existing" && control.evidence === undefined) issue("evidence");
    }
    if (risk.proposedOwner) {
      items += 1;
      if (risk.proposedOwner.reason === undefined) issues.push({ riskId: risk.riskId, field: "reason" });
    }
    if (risk.comment !== undefined) items += 1;
  }
  if (items === 0 && !draft.nothingToAdd) issues.push({ riskId: null, field: "nothingToAdd" });
  return issues;
}

/**
 * The items a complete `draft` creates at submission (item v1), numbered from 1 in Risk then entry order: each Risk's
 * proposed controls, then its proposed owner, then its comment.
 */
export function responseDraftToItems(draft: ResponseDraft): ResponseItemInput[] {
  const items: ResponseItemInput[] = [];
  const push = (riskId: string, kind: ResponseItemKind, proposal: RecordValue) => items.push({ riskId, position: items.length + 1, kind, proposal });
  for (const risk of draft.risks) {
    for (const control of risk.controls) {
      push(risk.riskId, "proposed-control", {
        schemaVersion: 1,
        key: control.key,
        title: control.title ?? null,
        description: control.description ?? null,
        status: control.status,
        ownerId: control.ownerId ?? null,
        dueDate: control.dueDate ?? null,
        evidence: control.evidence ?? null,
      });
    }
    if (risk.proposedOwner) push(risk.riskId, "proposed-owner", { schemaVersion: 1, ownerId: risk.proposedOwner.ownerId, reason: risk.proposedOwner.reason ?? null });
    if (risk.comment !== undefined) push(risk.riskId, "comment", { schemaVersion: 1, text: risk.comment });
  }
  return items;
}

/** The owner ids a draft names: its controls' owners and its proposed owners. */
export function responseDraftOwnerIds(draft: ResponseDraft): { controlOwnerIds: string[]; proposedOwnerIds: string[] } {
  const controlOwnerIds = new Set<string>();
  const proposedOwnerIds = new Set<string>();
  for (const risk of draft.risks) {
    for (const control of risk.controls) if (control.ownerId !== undefined) controlOwnerIds.add(control.ownerId);
    if (risk.proposedOwner) proposedOwnerIds.add(risk.proposedOwner.ownerId);
  }
  return { controlOwnerIds: [...controlOwnerIds], proposedOwnerIds: [...proposedOwnerIds] };
}

/**
 * The next round's starting draft from `previous`, a person's not-submitted draft (D-34): only the Risks they may still
 * respond on, a control owner who is no longer eligible cleared, a proposed owner who is no longer eligible (or is now
 * the request's assigned analyst) dropped, and Nothing to add reset, because a new round asks again. Null when
 * `previous` is not a draft or nothing of it carries.
 */
export function carryForwardDraft(previous: unknown, input: {
  permittedRiskIds: readonly string[];
  eligibleOwnerIds: ReadonlySet<string>;
  assignedAnalystId?: string | null;
}): ResponseDraft | null {
  const draft = parseResponseDraft(previous);
  if (!draft) return null;
  const risks: ResponseDraftRisk[] = [];
  for (const risk of draft.risks) {
    if (!input.permittedRiskIds.includes(risk.riskId)) continue;
    const controls = risk.controls.map((control) => {
      if (control.ownerId === undefined || input.eligibleOwnerIds.has(control.ownerId)) return control;
      const { ownerId: _ineligible, ...kept } = control;
      return kept;
    });
    const carried: ResponseDraftRisk = { riskId: risk.riskId, controls };
    const owner = risk.proposedOwner;
    if (owner && input.eligibleOwnerIds.has(owner.ownerId) && owner.ownerId !== (input.assignedAnalystId ?? null)) carried.proposedOwner = owner;
    if (risk.comment !== undefined) carried.comment = risk.comment;
    // 17-REVIEW BR-03: an entry left with no control, no proposed owner and no comment carries nothing.
    if (carried.controls.length === 0 && carried.proposedOwner === undefined && carried.comment === undefined) continue;
    risks.push(carried);
  }
  return risks.length === 0 ? null : { schemaVersion: 1, nothingToAdd: false, risks };
}
