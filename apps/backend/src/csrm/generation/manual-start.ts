/*
 * Phase 22 (22-14; G-20; D-22, D-23; docs/contract-gaps/phase-22-manual-start.md "When It Is Available"): starting a
 * questionnaire or an assessment draft without AI.
 *
 * The request's assigned analyst may start the record by hand only at generation's own lifecycle point, and only when
 * generation is refused or unavailable: the Admin's AI data policy refuses it, the context exceeded its bound, or the
 * latest run failed or was interrupted. Otherwise the start is refused with MANUAL_START_NOT_AVAILABLE and the one fact
 * that blocks it (`because`): the record exists, a generation job is running, or generation is allowed. There is no
 * start by choice.
 *
 * `manualStartAvailability` decides, in this order: `record-exists`; `job-running` (the process's job registry, or the
 * latest run still running); then `available` with the first reason that holds: the policy's refusal code, a context
 * over its bound (CONTEXT_TOO_LARGE), a failed or interrupted latest run (GENERATION_FAILED, GENERATION_INTERRUPTED);
 * else `generation-allowed`. The context is never built on a check. The workflows run it inside their locked
 * transaction, after the assignee rule and generation's own eligibility.
 *
 * The reason list lives in the leaf `manual-start-reasons`, which the provenance and governance parsers read, so that
 * AI modules never reach this module's workflows (D-21, TS-02). The workflows' registries and the assignee rule are
 * read at call time.
 */
import { evaluateAiDataPolicy, readAiDataPolicyConfiguration } from "../ai/data-policy";
import { AI_FAILED_STATUSES } from "../insights/ai-run-groups";
import type { ConflictReason } from "../conflict-reasons";
import type { ManualStartReason, ManualStartUnavailableBecause } from "./manual-start-reasons";

type RecordValue = Record<string, unknown>;

export { MANUAL_START_REASONS, MANUAL_START_UNAVAILABLE_BECAUSE, isManualStartReason } from "./manual-start-reasons";
export type { ManualStartReason, ManualStartUnavailableBecause } from "./manual-start-reasons";

export type ManualStartKind = "questionnaire" | "assessment-draft";

export type ManualStartAvailability =
  | { available: true; reason: ManualStartReason; because: null }
  | { available: false; reason: null; because: ManualStartUnavailableBecause };

/** The run operation whose latest run a start reads. */
const RUN_OPERATION: Readonly<Record<ManualStartKind, "questionnaire-generation" | "assessment-draft">> = Object.freeze({
  questionnaire: "questionnaire-generation",
  "assessment-draft": "assessment-draft",
});

/** The title a questionnaire started without AI is given on the server (record 4, "Bodies"). */
export function manualQuestionnaireTitle(requestNumber: string): string {
  return `Security questionnaire for ${requestNumber}`;
}

/** A refusal of a start: the assignee rule (403 or 409 with its reason) or MANUAL_START_NOT_AVAILABLE with `because`. */
export class ManualStartRefusal extends Error {
  constructor(
    public readonly status: 403 | 404 | 409,
    message: string,
    public readonly reason?: ConflictReason,
    public readonly because?: ManualStartUnavailableBecause,
  ) {
    super(message);
    this.name = "ManualStartRefusal";
  }
}

export const MANUAL_START_NOT_AVAILABLE_MESSAGE = "Starting without AI is available only when generation is refused or unavailable.";

/** Throws MANUAL_START_NOT_AVAILABLE with its `because` when the start is not available. */
export function assertManualStartAvailable(availability: ManualStartAvailability): ManualStartReason {
  if (!availability.available) throw new ManualStartRefusal(409, MANUAL_START_NOT_AVAILABLE_MESSAGE, "MANUAL_START_NOT_AVAILABLE", availability.because);
  return availability.reason;
}

type RunDocuments = { findMany: (query: RecordValue) => Promise<RecordValue[]> };
export type ManualStartStrapi = {
  documents: (uid: string) => unknown;
  config: { get: (key: string) => unknown };
};

export type LatestAiRun = { documentId: string; status: string; failureCode: string | null };

/** The request's latest run of `operation`, latest by startedAt then id (descending), or null when it has none. */
export async function latestAiRunFor(strapi: ManualStartStrapi, requestDocumentId: string, operation: string): Promise<LatestAiRun | null> {
  const [run] = await (strapi.documents("api::csrm-ai-run.csrm-ai-run") as RunDocuments).findMany({
    filters: { assessmentRequest: { documentId: { $eq: requestDocumentId } }, operation: { $eq: operation } },
    fields: ["documentId", "status", "failureCode", "startedAt"],
    sort: ["startedAt:desc", "id:desc"],
    limit: 1,
  });
  if (!run || typeof run.documentId !== "string" || typeof run.status !== "string") return null;
  return { documentId: run.documentId, status: run.status, failureCode: typeof run.failureCode === "string" ? run.failureCode : null };
}

function relationId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) return value;
  return typeof value === "object" && value !== null && typeof (value as RecordValue).documentId === "string" && ((value as RecordValue).documentId as string).length > 0
    ? (value as RecordValue).documentId as string
    : null;
}

/** The process's generation registries for the start's record, read at call time (each workflow imports this module). */
async function registryFacts(strapi: ManualStartStrapi, kind: ManualStartKind, requestDocumentId: string, questionnaireDocumentId: string | null): Promise<{ active: boolean; failureCode: string | null }> {
  if (kind === "questionnaire") {
    const workflow = await import("../../api/csrm-questionnaire/services/questionnaire-generation-workflow");
    return {
      active: workflow.activeQuestionnaireGenerationRequestIds(strapi as never).includes(requestDocumentId),
      failureCode: workflow.latestQuestionnaireGenerationFailureCode(strapi as never, requestDocumentId),
    };
  }
  if (questionnaireDocumentId === null) return { active: false, failureCode: null };
  const workflow = await import("../../api/csrm-assessment/services/assessment-workflow");
  return {
    active: workflow.assessmentDraftJobActive(strapi as never, questionnaireDocumentId),
    failureCode: workflow.latestAssessmentDraftFailureCode(strapi as never, questionnaireDocumentId),
  };
}

/**
 * Whether the start of `kind` is available for `request` (populated with its `informationAssets`, and its
 * `questionnaire` or `assessment` relation), and its reason or what blocks it. `questionnaire` names the draft's
 * questionnaire. Reads the process's job registry, the request's latest run and the AI data policy; writes nothing.
 */
export async function manualStartAvailability(
  strapi: ManualStartStrapi,
  input: { kind: ManualStartKind; request: RecordValue; questionnaire?: RecordValue | null },
): Promise<ManualStartAvailability> {
  const requestDocumentId = relationId(input.request.documentId);
  if (requestDocumentId === null) throw new Error("CSRM manual start needs the request.");
  const recordExists = relationId(input.kind === "questionnaire" ? input.request.questionnaire : input.request.assessment) !== null;
  if (recordExists) return { available: false, reason: null, because: "record-exists" };
  const questionnaireDocumentId = input.questionnaire ? relationId(input.questionnaire.documentId) : null;
  const registry = await registryFacts(strapi, input.kind, requestDocumentId, questionnaireDocumentId);
  const run = await latestAiRunFor(strapi, requestDocumentId, RUN_OPERATION[input.kind]);
  if (registry.active || run?.status === "running") return { available: false, reason: null, because: "job-running" };
  const assets = Array.isArray(input.request.informationAssets)
    ? input.request.informationAssets.filter((asset): asset is RecordValue => typeof asset === "object" && asset !== null)
    : [];
  const policy = evaluateAiDataPolicy({ assets, ...readAiDataPolicyConfiguration(strapi) });
  if (policy.status === "refused") {
    const reason = policy.reason === "AI_CLASSIFICATION_ABOVE_CEILING" ? "AI_CLASSIFICATION_ABOVE_CEILING" : "AI_POLICY_NOT_CONFIGURED";
    return { available: true, reason, because: null };
  }
  if (registry.failureCode === "CONTEXT_TOO_LARGE" || (run !== null && run.status === "failed" && run.failureCode === "CONTEXT_TOO_LARGE")) {
    return { available: true, reason: "CONTEXT_TOO_LARGE", because: null };
  }
  if (run !== null && (AI_FAILED_STATUSES as readonly string[]).includes(run.status)) {
    return { available: true, reason: run.status === "interrupted" ? "GENERATION_INTERRUPTED" : "GENERATION_FAILED", because: null };
  }
  return { available: false, reason: null, because: "generation-allowed" };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The assignee rule (13 D-10; G-1): OWN_REQUEST, then REQUEST_UNASSIGNED, then NOT_ASSIGNED_ANALYST.
 * ------------------------------------------------------------------------------------------------------------------- */

type FindOne = { findOne: (query: RecordValue) => Promise<RecordValue | null> };
const USER_UID = "api::idambox-user.idambox-user";

/* The grants eligibility reads (isEligibleAssignee): each role's functions and their FunctionApis. */
const ELIGIBILITY_ROLES_POPULATE = {
  roles: { fields: ["name"], populate: { functions: { fields: ["name"], populate: { functionApis: { fields: ["url"] } } } } },
} as const;

export type ManualStartCaller = { documentId: string; humanAnalyst: boolean };

/**
 * The request's assigned analyst, re-evaluated at use (13 D-10), and never the analyst who raised the request (G-1):
 * OWN_REQUEST (403), REQUEST_UNASSIGNED (409), NOT_ASSIGNED_ANALYST (403). `request` holds its `requestor` and
 * `assignedAnalyst` relations; `namedParticipantDocumentIds` the named participants of its assessment, if any (G-11).
 */
export async function assertManualStartAssignee(
  strapi: ManualStartStrapi,
  input: { request: RecordValue; caller: ManualStartCaller; namedParticipantDocumentIds?: ReadonlySet<string> },
): Promise<void> {
  const requestorDocumentId = relationId(input.request.requestor);
  if (requestorDocumentId !== null && requestorDocumentId === input.caller.documentId) {
    throw new ManualStartRefusal(403, "Starting without AI is refused on a request you raised.", "OWN_REQUEST");
  }
  const [{ assertAssignedAnalyst, AssignedAnalystRefusal }, { isRegisteredSourceServiceUser }] = await Promise.all([
    import("../../api/csrm-assessment-request/services/request-assignment-policy"),
    import("../../iam/identity/source-principal"),
  ]);
  let callerUser: { documentId: string; accountStatus?: unknown; roles: never[] } | null = null;
  if (!(await isRegisteredSourceServiceUser(strapi as never, input.caller.documentId))) {
    const user = await (strapi.documents(USER_UID) as FindOne).findOne({ documentId: input.caller.documentId, fields: ["documentId", "accountStatus"], populate: ELIGIBILITY_ROLES_POPULATE });
    if (user && user.documentId === input.caller.documentId) {
      callerUser = { documentId: input.caller.documentId, accountStatus: user.accountStatus, roles: (Array.isArray(user.roles) ? user.roles : []) as never[] };
    }
  }
  try {
    assertAssignedAnalyst({
      request: {
        requestorDocumentId,
        assigneeDocumentId: relationId(input.request.assignedAnalyst),
        namedOwnerDocumentIds: input.namedParticipantDocumentIds ?? new Set<string>(),
      },
      caller: input.caller,
      callerUser,
    });
  } catch (error) {
    if (error instanceof AssignedAnalystRefusal) throw new ManualStartRefusal(error.status, error.message, error.reason);
    throw error;
  }
}

/* ---------------------------------------------------------------------------------------------------------------------
 * 22-15 (D-03 item 8; D-22; 22-UI-SPEC §11.1; X-80): the per-viewer state the jobs read serves, so the cards derive
 * nothing (17.1 D-58). Whether the start is available and why are manualStartAvailability's answer; what blocks this
 * viewer is 13's assignee rule in its order; who the assignee is lets every other analyst see who can start it.
 * ------------------------------------------------------------------------------------------------------------------- */

/** What blocks a viewer from a start that is available: 13's assignee rule, in its order (D-10; G-1). */
export const MANUAL_START_BLOCKERS = Object.freeze(["OWN_REQUEST", "REQUEST_UNASSIGNED", "NOT_ASSIGNED_ANALYST"] as const);
export type ManualStartBlockedBy = (typeof MANUAL_START_BLOCKERS)[number];

/** One card's state (ManualStartState): `reason` is null exactly when the start is not available. */
export type ManualStartState = {
  available: boolean;
  reason: ManualStartReason | null;
  viewerMayStart: boolean;
  blockedBy: ManualStartBlockedBy | null;
  assignee: { documentId: string; displayName: string } | null;
};

/** Both cards' states (ManualStartStates); each is null while its card is not at its lifecycle point. */
export type ManualStartStates = { questionnaire: ManualStartState | null; assessmentDraft: ManualStartState | null };

const isBlocker = (value: unknown): value is ManualStartBlockedBy => typeof value === "string" && (MANUAL_START_BLOCKERS as readonly string[]).includes(value);

/** The assigned analyst as the state names them, or null when nobody is assigned. */
function assigneeOf(request: RecordValue): ManualStartState["assignee"] {
  const documentId = relationId(request.assignedAnalyst);
  if (documentId === null) return null;
  const relation = request.assignedAnalyst;
  const displayName = typeof relation === "object" && relation !== null && typeof (relation as RecordValue).displayName === "string"
    ? ((relation as RecordValue).displayName as string).trim()
    : "";
  return { documentId, displayName };
}

/**
 * The start of `kind` as `viewer` reads it (22-01's ManualStartState). `request` is populated as manualStartAvailability
 * reads it, with its `requestor` and its `assignedAnalyst` (documentId and displayName); `questionnaire` names the
 * draft's questionnaire. A start that is not available reads `available: false` and `reason: null`, whatever blocks it.
 * `blockedBy` is the assignee rule's refusal for this viewer, or null; `viewerMayStart` holds only when the start is
 * available and nothing blocks the viewer. The caller decides the lifecycle point. Reads only: it never builds a context.
 */
export async function manualStartStateFor(
  strapi: ManualStartStrapi,
  input: { kind: ManualStartKind; request: RecordValue; questionnaire?: RecordValue | null; viewer: ManualStartCaller },
): Promise<ManualStartState> {
  const availability = await manualStartAvailability(strapi, { kind: input.kind, request: input.request, questionnaire: input.questionnaire ?? null });
  let blockedBy: ManualStartBlockedBy | null = null;
  try {
    await assertManualStartAssignee(strapi, { request: input.request, caller: input.viewer });
  } catch (error) {
    if (!(error instanceof ManualStartRefusal) || !isBlocker(error.reason)) throw error;
    blockedBy = error.reason;
  }
  return {
    available: availability.available,
    reason: availability.available ? availability.reason : null,
    viewerMayStart: availability.available && blockedBy === null,
    blockedBy,
    assignee: assigneeOf(input.request),
  };
}
