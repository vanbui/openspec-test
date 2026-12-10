/*
 * The treatment acts on a released risk (Phase 20 D-08, D-10 to D-13, D-19, D-21; record 1, "Treatment Tracking").
 *
 * The treatment owner, the risk owner and a human Security Analyst set progress, add notes, complete on an evidence
 * statement and reopen (the completer undoes a completion within COMPLETION_UNDO_SECONDS without a reason); the risk
 * owner and an analyst change the resolve date, plan or treatment owner with a reason. Each act:
 *
 *   1. reads the viewer from `ctx.state` and the risk's people (risk-people-repository.ts) and tracking facts;
 *   2. asks decideRiskAct for its first refusal, in the order 404, 403, 400, 409 (risk-people.ts), before any lock;
 *   3. writes inside withReleasedRiskMutation (BB-03's locks, the one release baseline), deciding again on the facts
 *      read under the risk's lock, so a change between the two reads refuses with TREATMENT_CHANGED and the current
 *      facts, and a refusal there rolls back the baseline with everything else;
 *   4. records its history row (kind, actor, part, old and new values, text in `reason`) and re-derives the stored
 *      status (deriveTreatmentStatus at the rule's today), writing it and a `status-derived` row when it changes.
 *
 * Only RELEASE_TRACKED_RISK_FIELDS are written. Nothing here reads the auth mode.
 */
import { recordRiskHistory, type RiskHistoryEntry } from "../../api/csrm-risk-history-event/services/risk-history";
import { addUtcMonths, isUtcDate, utcToday } from "../insights/utc-date";
import { deriveTreatmentDueState, type TreatmentDueState } from "../insights/treatment-due-state";
import { isEligiblePerson } from "../people/eligible-person";
import { isRegisteredSourceServiceUser } from "../../iam/identity/source-principal";
import type { ActorPart, RiskHistoryFieldChange, HistoryValue } from "../risk-history-changes";
import { writeReleasedRiskFields } from "./release-baseline-overlay";
import { withReleasedRiskMutation } from "./release-baseline";
import { notify, type NotifyStrapi } from "../../api/csrm-notification/services/notification-service";
import { evaluateRiskReminders } from "../reminders/reminder-run";
import { decideRiskAct, RISK_PARTS, riskPartsOf, type RiskAct, type RiskActState, type RiskPart } from "./risk-people";
import { loadRiskPeople, viewerFromState, canReadRisk, type LoadedRiskPeople, type RiskViewer } from "./risk-people-repository";
import { deriveTreatmentStatus, effectiveTreatmentProgress, governingTreatmentDate, isTreatmentApplicable, isTreatmentTracked, type TreatmentProgress } from "./treatment-facts";

const RISK_UID = "api::csrm-risk.csrm-risk";
const HISTORY_UID = "api::csrm-risk-history-event.csrm-risk-history-event";
const USER_UID = "api::idambox-user.idambox-user";

/** D-10: the completer's Undo window, from `treatmentCompletedAt`. */
export const COMPLETION_UNDO_SECONDS = 120;
/** Bounds (record 1, "Bounds"). */
export const PROGRESS_NOTE_MAX_LENGTH = 2000;
export const EVIDENCE_STATEMENT_MAX_LENGTH = 2000;
export const TREATMENT_REASON_MAX_LENGTH = 500;
/** The plan's bound, the Treat decision's (17.1 D-20). */
export const TREATMENT_PLAN_MAX_LENGTH = 2000;
/** 17.1 D-28's horizon: a new resolve date is within this many months of the rule's today. */
export const TREATMENT_RESOLVE_DATE_HORIZON_MONTHS = 60;

const SETTABLE_PROGRESS = Object.freeze(["Not Started", "In Progress"] as const);
const CHANGE_FIELDS = Object.freeze(["treatmentResolveDate", "treatmentPlan", "treatmentOwner"] as const);
type ChangeField = typeof CHANGE_FIELDS[number];

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function idOf(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function instant(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : null;
  if (typeof value !== "string" || value === "") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

function dateOnly(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

/** A typed refusal the controller answers with its status and reason; `current` rides with TREATMENT_CHANGED. */
export class TreatmentActError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    message: string,
    readonly reason?: string,
    readonly current?: TreatmentTracking,
  ) {
    super(message);
    this.name = "TreatmentActError";
  }
}

/* ---- Bodies (closed parsers; an unknown key is a 400) ---- */

export type TreatmentActKind = "set-progress" | "add-note" | "complete" | "reopen" | "change";

export type ParsedTreatmentAct =
  | Readonly<{ act: "set-progress"; progress: TreatmentProgress; base: { progress: string } }>
  | Readonly<{ act: "add-note"; text: string }>
  | Readonly<{ act: "complete"; evidenceStatement: string; base: { progress: string } }>
  | Readonly<{ act: "reopen"; undo: boolean; reason: string | null; base: { completedAt: string | null } }>
  | Readonly<{ act: "change"; field: ChangeField; value: string | null; reason: string; base: { value: string | null } }>;

/** The 400 a body gets: TREATMENT_EVIDENCE_REQUIRED for a completion's statement, a plain 400 otherwise. */
export type BodyRefusal = "TREATMENT_EVIDENCE_REQUIRED" | "BODY_INVALID";

const BODY_INVALID: BodyRefusal = "BODY_INVALID";

function hasOnly(value: RecordValue, allowed: readonly string[], required: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.every((key) => allowed.includes(key)) && required.every((key) => keys.includes(key));
}

function trimmedWithin(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= max ? trimmed : null;
}

/** The act's body, or its 400. `today` decides a new resolve date (after today, within the horizon). */
export function parseTreatmentActBody(act: TreatmentActKind, body: unknown, today: string): { ok: ParsedTreatmentAct } | { refusal: BodyRefusal } {
  if (!isRecord(body)) return { refusal: act === "complete" ? "TREATMENT_EVIDENCE_REQUIRED" : BODY_INVALID };
  const base = isRecord(body.base) ? body.base : null;
  switch (act) {
    case "set-progress": {
      if (!hasOnly(body, ["progress", "base"], ["progress", "base"]) || !base || !hasOnly(base, ["progress"], ["progress"])) return { refusal: BODY_INVALID };
      if (!(SETTABLE_PROGRESS as readonly unknown[]).includes(body.progress) || typeof base.progress !== "string") return { refusal: BODY_INVALID };
      return { ok: { act, progress: body.progress as TreatmentProgress, base: { progress: base.progress } } };
    }
    case "add-note": {
      if (!hasOnly(body, ["text"], ["text"])) return { refusal: BODY_INVALID };
      const note = trimmedWithin(body.text, PROGRESS_NOTE_MAX_LENGTH);
      return note === null ? { refusal: BODY_INVALID } : { ok: { act, text: note } };
    }
    case "complete": {
      if (!hasOnly(body, ["evidenceStatement", "base"], ["base"]) || !base || !hasOnly(base, ["progress"], ["progress"]) || typeof base.progress !== "string") {
        return { refusal: BODY_INVALID };
      }
      const statement = trimmedWithin(body.evidenceStatement, EVIDENCE_STATEMENT_MAX_LENGTH);
      return statement === null ? { refusal: "TREATMENT_EVIDENCE_REQUIRED" } : { ok: { act, evidenceStatement: statement, base: { progress: base.progress } } };
    }
    case "reopen": {
      if (!hasOnly(body, ["reason", "undo", "base"], ["base"]) || !base || !hasOnly(base, ["completedAt"], ["completedAt"])) return { refusal: BODY_INVALID };
      // Phase 22 (ruling 13; follow-up item 3): a caller that read no completion sends null, never a fixed instant.
      const completedAt = base.completedAt === null ? null : instant(base.completedAt);
      if (base.completedAt !== null && completedAt === null) return { refusal: BODY_INVALID };
      if (body.undo !== undefined && body.undo !== true) return { refusal: BODY_INVALID };
      const undo = body.undo === true;
      if (body.reason === undefined || body.reason === null) {
        return undo ? { ok: { act, undo, reason: null, base: { completedAt } } } : { refusal: BODY_INVALID };
      }
      const reason = trimmedWithin(body.reason, TREATMENT_REASON_MAX_LENGTH);
      return reason === null ? { refusal: BODY_INVALID } : { ok: { act, undo, reason, base: { completedAt } } };
    }
    case "change": {
      if (!hasOnly(body, ["field", "value", "reason", "base"], ["field", "value", "reason", "base"]) || !base || !hasOnly(base, ["value"], ["value"])) {
        return { refusal: BODY_INVALID };
      }
      if (!(CHANGE_FIELDS as readonly unknown[]).includes(body.field)) return { refusal: BODY_INVALID };
      const field = body.field as ChangeField;
      const reason = trimmedWithin(body.reason, TREATMENT_REASON_MAX_LENGTH);
      if (reason === null) return { refusal: BODY_INVALID };
      if (base.value !== null && typeof base.value !== "string") return { refusal: BODY_INVALID };
      let value: string | null;
      if (field === "treatmentResolveDate") {
        if (!isUtcDate(body.value) || body.value <= today || body.value > addUtcMonths(today, TREATMENT_RESOLVE_DATE_HORIZON_MONTHS)) return { refusal: BODY_INVALID };
        value = body.value;
      } else if (field === "treatmentPlan") {
        value = trimmedWithin(body.value, TREATMENT_PLAN_MAX_LENGTH);
        if (value === null) return { refusal: BODY_INVALID };
      } else {
        value = typeof body.value === "string" && body.value.length >= 1 && body.value.length <= 255 ? body.value : null;
        if (value === null) return { refusal: BODY_INVALID };
      }
      if (value === base.value) return { refusal: BODY_INVALID };
      return { ok: { act, field, value, reason, base: { value: base.value as string | null } } };
    }
  }
}

/* ---- The tracking facts and their projection ---- */

/** The risk's fields the acts read and write, with the tracked people populated. */
const TRACKING_POPULATE = Object.freeze({
  treatmentOwner: { fields: ["documentId", "displayName"] },
  treatmentCompletedBy: { fields: ["documentId", "displayName"] },
});

type TrackingRisk = RecordValue;

type ActStrapi = {
  documents: (uid: string) => {
    findOne: (query: RecordValue) => Promise<RecordValue | null>;
    findFirst: (query: RecordValue) => Promise<RecordValue | null>;
    update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
  };
};

function documents(strapi: unknown, uid: string) {
  return (strapi as ActStrapi).documents(uid);
}

async function loadTrackingRisk(strapi: unknown, riskDocumentId: string): Promise<TrackingRisk | null> {
  return documents(strapi, RISK_UID).findOne({ documentId: riskDocumentId, populate: TRACKING_POPULATE });
}

function trackingFacts(loaded: Pick<LoadedRiskPeople, "released">, risk: TrackingRisk) {
  return {
    released: loaded.released,
    treatmentAction: text(risk.treatmentAction),
    withdrawnAt: risk.withdrawnAt instanceof Date ? risk.withdrawnAt : text(risk.withdrawnAt),
    closureDate: dateOnly(risk.closureDate),
    treatmentProgress: text(risk.treatmentProgress),
    treatmentStatus: text(risk.treatmentStatus),
    treatmentResolveDate: dateOnly(risk.treatmentResolveDate),
    targetDate: dateOnly(risk.targetDate),
  };
}

type Person = Readonly<{ documentId: string; displayName: string | null }>;

function personOf(value: unknown): Person | null {
  const documentId = idOf(value);
  if (!documentId) return null;
  return { documentId, displayName: isRecord(value) ? text(value.displayName) : null };
}

/** TreatmentTracking: the facts every act answers with, and TREATMENT_CHANGED carries as `current`. */
export type TreatmentTracking = Readonly<{
  riskId: string;
  applicable: boolean;
  tracked: boolean;
  closed: boolean;
  progress: TreatmentProgress;
  progressRecordedInCsrm: boolean;
  status: string | null;
  dueState: TreatmentDueState;
  resolveDate: string | null;
  plan: string | null;
  treatmentOwner: Person | null;
  completion: Readonly<{ at: string; by: Person | null; part: ActorPart | null; statement: string | null }> | null;
  lastProgressUpdate: Readonly<{ at: string; by: Person | null }> | null;
}>;

const PROGRESS_KINDS = ["progress-set", "progress-noted", "treatment-completed", "treatment-reopened"];

async function latestRow(strapi: unknown, riskDocumentId: string, kinds: readonly string[]): Promise<RecordValue | null> {
  return documents(strapi, HISTORY_UID).findFirst({
    filters: { risk: { documentId: { $eq: riskDocumentId } }, kind: { $in: [...kinds] } },
    sort: ["occurredAt:desc", "id:desc"],
    populate: { actor: { fields: ["documentId", "displayName"] } },
  });
}

function partOfRow(row: RecordValue | null): ActorPart | null {
  const changes = row && isRecord(row.changes) ? row.changes : null;
  const part = changes?.actorPart;
  return typeof part === "string" ? part as ActorPart : null;
}

/** The tracking facts of `risk` at `today`, read as the owner page and every act's answer show them. */
/**
 * The tracking facts `risk` holds by itself at `today`, with no history read: what a list of many risks projects in
 * memory (my-risks-repository), and the part of projectTreatmentTracking that is not its rows.
 */
export function treatmentTrackingStateOf(loaded: Pick<LoadedRiskPeople, "released">, risk: TrackingRisk, today: string) {
  const facts = trackingFacts(loaded, risk);
  return {
    applicable: isTreatmentApplicable(facts),
    tracked: isTreatmentTracked(facts),
    closed: facts.closureDate !== null,
    progress: effectiveTreatmentProgress(facts),
    progressRecordedInCsrm: facts.treatmentProgress !== null,
    status: deriveTreatmentStatus(facts, today),
    dueState: deriveTreatmentDueState(facts, today),
    resolveDate: governingTreatmentDate(facts),
  };
}

export async function projectTreatmentTracking(strapi: unknown, input: Readonly<{ loaded: LoadedRiskPeople; risk: TrackingRisk; today: string }>): Promise<TreatmentTracking> {
  const completedAt = instant(input.risk.treatmentCompletedAt);
  const completionRow = completedAt ? await latestRow(strapi, input.loaded.riskDocumentId, ["treatment-completed"]) : null;
  const progressRow = await latestRow(strapi, input.loaded.riskDocumentId, PROGRESS_KINDS);
  const progressAt = progressRow ? instant(progressRow.occurredAt) : null;
  return {
    riskId: input.loaded.riskDocumentId,
    ...treatmentTrackingStateOf(input.loaded, input.risk, input.today),
    plan: text(input.risk.treatmentPlan),
    treatmentOwner: personOf(input.risk.treatmentOwner),
    completion: completedAt
      ? { at: completedAt, by: personOf(input.risk.treatmentCompletedBy), part: partOfRow(completionRow), statement: text(input.risk.treatmentEvidence) }
      : null,
    lastProgressUpdate: progressRow && progressAt ? { at: progressAt, by: personOf(progressRow.actor) } : null,
  };
}

/* ---- Deciding ---- */

const ACT_OF: Readonly<Record<TreatmentActKind, RiskAct>> = Object.freeze({
  "set-progress": "set-progress",
  "add-note": "add-note",
  complete: "complete",
  reopen: "reopen-treatment",
  change: "change-resolve-date",
});

function riskAct(parsed: ParsedTreatmentAct | null, act: TreatmentActKind): RiskAct {
  if (parsed?.act === "reopen" && parsed.undo) return "undo-completion";
  if (parsed?.act === "change") return parsed.field === "treatmentPlan" ? "change-plan" : parsed.field === "treatmentOwner" ? "change-treatment-owner" : "change-resolve-date";
  return ACT_OF[act];
}

function stateOf(loaded: LoadedRiskPeople, risk: TrackingRisk, viewer: RiskViewer, now: Date): RiskActState {
  const facts = trackingFacts(loaded, risk);
  const completedAt = instant(risk.treatmentCompletedAt);
  const completedByViewer = completedAt !== null && viewer.documentId !== null && idOf(risk.treatmentCompletedBy) === viewer.documentId;
  const withinUndo = completedAt !== null && now.getTime() - Date.parse(completedAt) <= COMPLETION_UNDO_SECONDS * 1000;
  return {
    released: loaded.released,
    withdrawn: loaded.withdrawn,
    applicable: isTreatmentApplicable(facts),
    tracked: isTreatmentTracked(facts),
    closed: facts.closureDate !== null,
    complete: effectiveTreatmentProgress(facts) === "Complete",
    completedByViewerWithinUndo: completedByViewer && withinUndo,
    reviewable: false,
    viewerIsReviewer: false,
    reviewApplicable: false,
    reviewerMissing: false,
  };
}

/**
 * The value a change act's base and its history row's `from` name. For the resolve date that is the governing date the
 * tracking facts serve (G-16: `treatmentResolveDate`, else `targetDate`; BT-01), so a treatment whose only date is its
 * target date can be moved, and a stale base still refuses.
 */
function currentValue(risk: TrackingRisk, field: ChangeField): string | null {
  if (field === "treatmentOwner") return idOf(risk.treatmentOwner);
  if (field === "treatmentResolveDate") return governingTreatmentDate({ treatmentResolveDate: dateOnly(risk.treatmentResolveDate), targetDate: dateOnly(risk.targetDate) });
  return text(risk.treatmentPlan);
}

function baseMatches(parsed: ParsedTreatmentAct | null, loaded: LoadedRiskPeople, risk: TrackingRisk): boolean {
  if (!parsed) return true;
  const facts = trackingFacts(loaded, risk);
  switch (parsed.act) {
    case "set-progress":
    case "complete":
      return parsed.base.progress === effectiveTreatmentProgress(facts);
    case "reopen": {
      // BT-03 (D-07, D-10): an earlier release stored Complete holds no completion to be stale against, so its reopening
      // is decided on its state alone (TREATMENT_NOT_COMPLETE once someone has reopened it); record 1 lets the
      // treatment owner, the risk owner and an analyst reopen it while the risk is open. Phase 22 (ruling 13): a null
      // base names no completion, so it matches only a risk with none stored; with one stored it is stale (409).
      const completedAt = instant(risk.treatmentCompletedAt);
      return completedAt === null || parsed.base.completedAt === completedAt;
    }
    case "change":
      return parsed.base.value === currentValue(risk, parsed.field);
    case "add-note":
      return true;
  }
}

type Decided = Readonly<{ ok: true; parts: RiskPart[] }> | Readonly<{ ok: false; status: 400 | 403 | 404 | 409; reason?: string }>;

function decide(input: Readonly<{
  act: TreatmentActKind;
  parsed: ParsedTreatmentAct | null;
  bodyRefusal: BodyRefusal | null;
  viewer: RiskViewer;
  loaded: LoadedRiskPeople | null;
  risk: TrackingRisk | null;
  now: Date;
}>): Decided {
  const { loaded, risk, viewer } = input;
  if (!loaded || !risk) return { ok: false, status: 404 };
  const parts = riskPartsOf(viewer.documentId, loaded.people);
  const decision = decideRiskAct({
    act: riskAct(input.parsed, input.act),
    canRead: canReadRisk(viewer, loaded),
    isServiceIdentity: viewer.isServiceIdentity,
    isHumanAnalyst: viewer.isHumanAnalyst,
    raisedRequest: viewer.documentId !== null && viewer.documentId === loaded.requestorDocumentId,
    parts,
    bodyRefusal: input.bodyRefusal,
    factsMatch: baseMatches(input.parsed, loaded, risk),
    state: stateOf(loaded, risk, viewer, input.now),
  });
  return decision.ok ? { ok: true, parts } : decision;
}

/** The parts D-13's act table lets work a treatment, in RISK_PARTS order. */
const ACTING_PARTS = Object.freeze(RISK_PARTS.filter((part): part is "risk-owner" | "treatment-owner" => part === "risk-owner" || part === "treatment-owner"));

/**
 * The part an act is recorded in (D-13, D-19; BT-04): the first part the act table lets act that the viewer holds (the
 * risk owner, then the treatment owner), never the executive approver or a control owner, who take no treatment act.
 * A human analyst who holds neither acts as the Security Analyst; decideRiskAct refuses anyone else first.
 */
function actorPartOf(parts: readonly RiskPart[]): ActorPart {
  return ACTING_PARTS.find((part) => parts.includes(part)) ?? "security-analyst";
}

async function refusal(strapi: unknown, decided: Extract<Decided, { ok: false }>, loaded: LoadedRiskPeople | null, risk: TrackingRisk | null, today: string): Promise<TreatmentActError> {
  if (decided.status === 404) return new TreatmentActError(404, "Not Found");
  if (decided.reason === "TREATMENT_CHANGED" && loaded && risk) {
    return new TreatmentActError(409, "CSRM treatment changed since it was read.", "TREATMENT_CHANGED", await projectTreatmentTracking(strapi, { loaded, risk, today }));
  }
  const reason = decided.reason === BODY_INVALID ? undefined : decided.reason;
  const message = decided.status === 400 ? "CSRM treatment act is invalid." : decided.status === 403 ? "CSRM treatment act is not permitted." : "CSRM treatment act is not available.";
  return new TreatmentActError(decided.status, message, reason);
}

/* ---- Writing ---- */

async function eligibleOwner(strapi: unknown, documentId: string): Promise<{ eligible: boolean; displayName: string | null }> {
  if (await isRegisteredSourceServiceUser(strapi as never, documentId)) return { eligible: false, displayName: null };
  const user = await documents(strapi, USER_UID).findOne({ documentId, fields: ["documentId", "accountStatus", "displayName"], populate: { roles: { fields: ["name"] } } });
  if (!user) return { eligible: false, displayName: null };
  return { eligible: isEligiblePerson({ accountStatus: user.accountStatus, roles: Array.isArray(user.roles) ? user.roles as { name?: unknown }[] : null }), displayName: text(user.displayName) };
}

function relation(person: Person | null): HistoryValue {
  return person ? { documentId: person.documentId, label: person.displayName } : null;
}

function change(field: string, from: HistoryValue, to: HistoryValue): RiskHistoryFieldChange {
  return { field, from, to };
}

type ActContext = Readonly<{
  strapi: unknown;
  loaded: LoadedRiskPeople;
  risk: TrackingRisk;
  viewer: RiskViewer;
  part: ActorPart;
  now: Date;
  today: string;
}>;

async function history(ctx: ActContext, entry: Omit<RiskHistoryEntry, "riskDocumentId" | "assessmentDocumentId" | "actorDocumentId" | "sourceKind" | "occurredAt" | "changes"> & { fields: readonly RiskHistoryFieldChange[] }): Promise<string> {
  const { fields, ...rest } = entry;
  return recordRiskHistory(ctx.strapi, {
    ...rest,
    riskDocumentId: ctx.loaded.riskDocumentId,
    assessmentDocumentId: ctx.loaded.assessmentDocumentId,
    actorDocumentId: ctx.viewer.documentId,
    sourceKind: "post-release",
    occurredAt: ctx.now,
    changes: { fields, actorPart: ctx.part },
  });
}

/** Writes only tracked fields, through every post-release writer's one allowlisted writer (D-06). */
async function writeRisk(ctx: ActContext, data: RecordValue): Promise<void> {
  await writeReleasedRiskFields(ctx.strapi, ctx.loaded.riskDocumentId, data);
}

/** D-08: re-derive the stored status from the risk as written, with a status-derived row when it changes. */
async function rederiveStatus(ctx: ActContext): Promise<void> {
  const written = await loadTrackingRisk(ctx.strapi, ctx.loaded.riskDocumentId);
  if (!written) return;
  const facts = trackingFacts(ctx.loaded, written);
  const derived = deriveTreatmentStatus(facts, ctx.today);
  if (derived === facts.treatmentStatus) return;
  await writeRisk(ctx, { treatmentStatus: derived });
  // P20-E1 F3: the row stores the governing date, so "Became overdue" can name it.
  const governing = governingTreatmentDate(facts);
  await history(ctx, { kind: "status-derived", fields: [change("treatmentStatus", facts.treatmentStatus, derived), change("governingDate", governing, governing)] });
}

async function applyAct(ctx: ActContext, parsed: ParsedTreatmentAct): Promise<"tracking" | { noteId: string }> {
  const facts = trackingFacts(ctx.loaded, ctx.risk);
  const progress = effectiveTreatmentProgress(facts);
  switch (parsed.act) {
    case "set-progress":
      await writeRisk(ctx, { treatmentProgress: parsed.progress });
      await history(ctx, { kind: "progress-set", fields: [change("treatmentProgress", progress, parsed.progress)] });
      break;
    case "add-note":
      return { noteId: await history(ctx, { kind: "progress-noted", reason: parsed.text, fields: [] }) };
    case "complete": {
      const at = ctx.now.toISOString();
      const completer: Person = { documentId: ctx.viewer.documentId as string, displayName: null };
      await writeRisk(ctx, { treatmentProgress: "Complete", treatmentCompletedAt: at, treatmentCompletedBy: completer.documentId, treatmentEvidence: parsed.evidenceStatement });
      await history(ctx, {
        kind: "treatment-completed",
        fields: [change("treatmentProgress", progress, "Complete"), change("treatmentCompletedAt", null, at), change("treatmentCompletedBy", null, relation(completer)), change("treatmentEvidence", null, parsed.evidenceStatement)],
      });
      break;
    }
    case "reopen": {
      // An Undo restores the progress the completion replaced; a reopening returns to In Progress.
      const completion = parsed.undo ? await latestRow(ctx.strapi, ctx.loaded.riskDocumentId, ["treatment-completed"]) : null;
      const before = completion && isRecord(completion.changes) && Array.isArray(completion.changes.fields)
        ? (completion.changes.fields as RiskHistoryFieldChange[]).find((entry) => entry.field === "treatmentProgress")?.from
        : null;
      const restored: TreatmentProgress = before === "Not Started" || before === "In Progress" ? before : "In Progress";
      const completedAt = instant(ctx.risk.treatmentCompletedAt);
      await writeRisk(ctx, { treatmentProgress: restored, treatmentCompletedAt: null, treatmentCompletedBy: null, treatmentEvidence: null });
      await history(ctx, {
        kind: "treatment-reopened",
        undo: parsed.undo,
        ...(parsed.reason === null ? {} : { reason: parsed.reason }),
        fields: [change("treatmentProgress", "Complete", restored), change("treatmentCompletedAt", completedAt, null),
          change("treatmentCompletedBy", relation(personOf(ctx.risk.treatmentCompletedBy)), null), change("treatmentEvidence", text(ctx.risk.treatmentEvidence), null)],
      });
      break;
    }
    case "change": {
      let to: HistoryValue = parsed.value;
      let from: HistoryValue = currentValue(ctx.risk, parsed.field);
      if (parsed.field === "treatmentOwner") {
        const owner = await eligibleOwner(ctx.strapi, parsed.value as string);
        if (!owner.eligible) throw new TreatmentActError(409, "CSRM treatment owner is not eligible.", "OWNER_NOT_ELIGIBLE");
        to = relation({ documentId: parsed.value as string, displayName: owner.displayName });
        from = relation(personOf(ctx.risk.treatmentOwner));
      }
      await writeRisk(ctx, { [parsed.field]: parsed.value });
      await history(ctx, { kind: "treatment-changed", reason: parsed.reason, fields: [change(parsed.field, from, to)] });
      // Phase 20 (D-12, D-25): the new treatment owner is told, in the act's transaction, in the app only.
      if (parsed.field === "treatmentOwner" && ctx.viewer.documentId) {
        await notify(ctx.strapi as NotifyStrapi, {
          kind: "treatment-assigned",
          actorDocumentId: ctx.viewer.documentId,
          requestDocumentId: ctx.loaded.requestDocumentId,
          riskDocumentId: ctx.loaded.riskDocumentId,
          recipients: [{ userDocumentId: parsed.value as string, part: "treatment-owner" }],
          at: ctx.now,
        });
      }
      break;
    }
  }
  await rederiveStatus(ctx);
  // Phase 20 (D-26): this risk's reminders, re-read inside the act's transaction, so a date moved into the lead reminds at once.
  await evaluateRiskReminders(ctx.strapi, { riskDocumentId: ctx.loaded.riskDocumentId, now: ctx.now });
  return "tracking";
}

/** A progress note as the notes read serves it. */
export type ProgressNote = Readonly<{ id: string; text: string; author: Person | null; authorPart: ActorPart; notedAt: string }>;

export type TreatmentActResult = Readonly<{ kind: "tracking"; data: TreatmentTracking }> | Readonly<{ kind: "note"; data: ProgressNote }>;

/**
 * One treatment act, decided and written as the header says. `now` is the act's clock (the Undo window and the rule's
 * today). Throws TreatmentActError for every refusal.
 */
export async function takeTreatmentAct(input: Readonly<{
  strapi: unknown;
  state: unknown;
  riskDocumentId: string;
  act: TreatmentActKind;
  body: unknown;
  now?: Date;
}>): Promise<TreatmentActResult> {
  const now = input.now ?? new Date();
  const today = utcToday(now);
  const viewer = viewerFromState(input.state);
  const parsedBody = parseTreatmentActBody(input.act, input.body, today);
  const parsed = "ok" in parsedBody ? parsedBody.ok : null;
  const bodyRefusal = "refusal" in parsedBody ? parsedBody.refusal : null;
  const loaded = await loadRiskPeople(input.strapi, input.riskDocumentId);
  const risk = loaded ? await loadTrackingRisk(input.strapi, input.riskDocumentId) : null;
  const before = decide({ act: input.act, parsed, bodyRefusal, viewer, loaded, risk, now });
  if (!before.ok) throw await refusal(input.strapi, before, loaded, risk, today);
  if (!parsed || !loaded || !viewer.documentId) throw new TreatmentActError(400, "CSRM treatment act is invalid.");

  return withReleasedRiskMutation({
    strapi: input.strapi,
    riskDocumentId: input.riskDocumentId,
    actor: { documentId: viewer.documentId },
    source: "post-release",
    now,
    mutate: async () => {
      // Decided again on the facts under the risk's lock: a change since the first read refuses, and rolls back.
      const lockedPeople = await loadRiskPeople(input.strapi, input.riskDocumentId);
      const lockedRisk = lockedPeople ? await loadTrackingRisk(input.strapi, input.riskDocumentId) : null;
      const locked = decide({ act: input.act, parsed, bodyRefusal: null, viewer, loaded: lockedPeople, risk: lockedRisk, now });
      if (!locked.ok) throw await refusal(input.strapi, locked, lockedPeople, lockedRisk, today);
      const ctx: ActContext = { strapi: input.strapi, loaded: lockedPeople as LoadedRiskPeople, risk: lockedRisk as TrackingRisk, viewer, part: actorPartOf(locked.parts), now, today };
      const applied = await applyAct(ctx, parsed);
      if (applied !== "tracking") {
        const author = await documents(input.strapi, USER_UID).findOne({ documentId: viewer.documentId as string, fields: ["documentId", "displayName"] });
        return { kind: "note" as const, data: { id: applied.noteId, text: (parsed as { text: string }).text, author: personOf(author), authorPart: ctx.part, notedAt: now.toISOString() } };
      }
      const written = await loadTrackingRisk(input.strapi, input.riskDocumentId);
      return { kind: "tracking" as const, data: await projectTreatmentTracking(input.strapi, { loaded: ctx.loaded, risk: written as TrackingRisk, today }) };
    },
  }).catch((error: unknown) => {
    if (error instanceof Error && error.name === "ReleasedRiskMutationError") throw new TreatmentActError(409, "CSRM Risk is not released.", "RISK_NOT_RELEASED");
    throw error;
  });
}

type ActInput = Omit<Parameters<typeof takeTreatmentAct>[0], "act">;

/** PUT …/treatment/progress: Not Started or In Progress (D-08). */
export const setTreatmentProgress = (input: ActInput) => takeTreatmentAct({ ...input, act: "set-progress" });
/** POST …/treatment/notes: a progress note (D-11). */
export const addProgressNote = (input: ActInput) => takeTreatmentAct({ ...input, act: "add-note" });
/** POST …/treatment/completion: Complete on an evidence statement (D-10). */
export const completeTreatment = (input: ActInput) => takeTreatmentAct({ ...input, act: "complete" });
/** POST …/treatment/reopening: the completer's Undo, or a reopening with a reason (D-10). */
export const reopenTreatment = (input: ActInput) => takeTreatmentAct({ ...input, act: "reopen" });
/** PATCH …/treatment: the resolve date, plan or treatment owner, with a reason (D-12). */
export const changeTreatment = (input: ActInput) => takeTreatmentAct({ ...input, act: "change" });
