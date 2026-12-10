import type { ConflictReason } from "../../../csrm/conflict-reasons";
import { ManualStartRefusal } from "../../../csrm/generation/manual-start";
import { QuestionnaireGenerationRegistryError, QuestionnaireGenerationWorkflowError, startQuestionnaireWithoutAi } from "../services/questionnaire-generation-workflow";
import { AssessmentDraftWorkflowError, startAssessmentWithoutAi } from "../../csrm-assessment/services/assessment-workflow";

/*
 * Phase 22 (22-14; G-20; D-22, D-23; docs/contract-gaps/phase-22-manual-start.md): the starts without AI. The policy has
 * checked function.generation.manual_start_api against the resolved IdamBox User and refused every other caller, the
 * service identity included, before this handler runs. The caller is that user (`ctx.state.idamboxUser`) with the
 * policy's human-analyst fact, never a body value and never the auth mode. The body is `{}`: the server records the
 * reason it found. Every refusal is a safe message with its closed reason, and MANUAL_START_NOT_AVAILABLE names what
 * blocks the start (`details.because`).
 */

type RecordValue = Record<string, unknown>;
type Responder = (message: string, details?: unknown) => unknown;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeError(ctx: RecordValue, status: number, message: string, details?: { reason?: ConflictReason; because?: string }): unknown {
  const shaped = details && details.reason ? { reason: details.reason, ...(details.because ? { because: details.because } : {}) } : status === 409 ? {} : undefined;
  const responder = (status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : status === 409 ? ctx.conflict : undefined) as Responder | undefined;
  if (typeof responder === "function") return shaped ? responder.call(ctx, message, shaped) : responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message, ...(shaped ? { details: shaped } : {}) } };
}

/** The resolved IdamBox User and whether the policy admitted them through the human Security Analyst role. */
function callerOf(ctx: RecordValue): { documentId: string; humanAnalyst: boolean } | null {
  const state = isRecord(ctx.state) ? ctx.state : {};
  const identity = isRecord(state.idamboxUser) ? state.idamboxUser : null;
  const facts = isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  if (identity === null || typeof identity.documentId !== "string" || identity.documentId === "") return null;
  return { documentId: identity.documentId, humanAnalyst: facts.humanAnalyst === true };
}

function paramOf(ctx: RecordValue, name: string): string | null {
  const params = isRecord(ctx.params) ? ctx.params : {};
  const value = params[name];
  return typeof value === "string" && value.length > 0 ? value : null;
}

/* The body is `{}` (or absent); anything else is refused before a record is read. */
function emptyBody(ctx: RecordValue): boolean {
  const request = isRecord(ctx.request) ? ctx.request : {};
  return request.body === undefined || (isRecord(request.body) && Object.keys(request.body).length === 0);
}

function strapiInstance(): never {
  return globalThis.strapi as never;
}

function handleError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof ManualStartRefusal) return safeError(ctx, error.status, error.message, { reason: error.reason, because: error.because });
  if (error instanceof QuestionnaireGenerationWorkflowError) return safeError(ctx, error.status, error.message, { reason: error.reason });
  if (error instanceof QuestionnaireGenerationRegistryError) return safeError(ctx, error.status, error.message);
  if (error instanceof AssessmentDraftWorkflowError) return safeError(ctx, error.status, error.message, { reason: error.reason });
  throw error;
}

const manualStartController = {
  /** POST /api/v1/assessment_requests/{requestId}/start_questionnaire_without_ai: an empty questionnaire, started by hand. */
  async startQuestionnaire(ctx: RecordValue) {
    const requestId = paramOf(ctx, "requestId");
    const caller = callerOf(ctx);
    if (!requestId || caller === null) return safeError(ctx, 403, "Starting without AI is denied.");
    if (!emptyBody(ctx)) return safeError(ctx, 400, "Starting without AI takes no data.");
    try {
      const data = await startQuestionnaireWithoutAi({ strapi: strapiInstance(), requestId, caller });
      ctx.status = 201;
      return { data };
    } catch (error) {
      return handleError(ctx, error);
    }
  },

  /** POST /api/v1/questionnaires/{questionnaireId}/start_assessment_without_ai: an empty assessment draft, started by hand. */
  async startAssessment(ctx: RecordValue) {
    const questionnaireId = paramOf(ctx, "questionnaireId");
    const caller = callerOf(ctx);
    if (!questionnaireId || caller === null) return safeError(ctx, 403, "Starting without AI is denied.");
    if (!emptyBody(ctx)) return safeError(ctx, 400, "Starting without AI takes no data.");
    try {
      const data = await startAssessmentWithoutAi({ strapi: strapiInstance(), questionnaireDocumentId: questionnaireId, caller });
      ctx.status = 201;
      return { data };
    } catch (error) {
      return handleError(ctx, error);
    }
  },
};

export default manualStartController;
