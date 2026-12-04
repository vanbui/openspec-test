import { CONFLICT_REASONS, type ConflictReason } from "../../../csrm/conflict-reasons";
import { AssessmentWorkflowError } from "../../csrm-assessment/services/assessment-workflow";
import { takeTreatmentAct, TreatmentActError, type TreatmentActKind } from "../../../csrm/treatment/treatment-acts";
import { takeAnalystAct, type AnalystActKind } from "../../../csrm/treatment/analyst-acts";
import { reviewDecision } from "../../../csrm/treatment/decision-review-act";

/*
 * Phase 20 treatment act handlers (D-03 item 2, D-21). The route policy has required function.risk_register.treatment_api;
 * the service decides every record rule from the resolved IdamBox User (`ctx.state`, never the auth mode or the body).
 * A refusal answers with a safe message and, for a 400, 403 or 409, its closed reason; TREATMENT_CHANGED carries the
 * current tracking facts. Anyone who cannot read the risk gets the missing record's 404, with no reason.
 */

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function refuse(ctx: RecordValue, status: 400 | 403 | 404 | 409, message: string, details?: RecordValue): unknown {
  const responder = status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : ctx.conflict;
  if (typeof responder === "function") return details ? responder.call(ctx, message, details) : responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details ? { details } : {}) } };
}

function riskId(ctx: RecordValue): string | null {
  const params = isRecord(ctx.params) ? ctx.params : null;
  return params && typeof params.riskId === "string" && params.riskId.length > 0 && params.riskId.length <= 255 ? params.riskId : null;
}

function closedQuery(ctx: RecordValue): boolean {
  return !isRecord(ctx.query) || Object.keys(ctx.query).length === 0;
}

function reasonDetails(reason: string | undefined, current?: unknown): RecordValue | undefined {
  if (reason === undefined || !(CONFLICT_REASONS as readonly string[]).includes(reason)) return undefined;
  return current === undefined ? { reason: reason as ConflictReason } : { reason: reason as ConflictReason, current };
}

/* The answer of every act: the result as data, or the refusal; a 404 never carries a reason. */
async function answer(ctx: RecordValue, run: (id: string, body: unknown) => Promise<unknown>): Promise<unknown> {
  const id = riskId(ctx);
  if (!id) return refuse(ctx, 404, "Not Found");
  if (!closedQuery(ctx)) return refuse(ctx, 400, "CSRM risk review is invalid.");
  try {
    return { data: await run(id, isRecord(ctx.request) ? ctx.request.body : undefined) };
  } catch (error) {
    if (error instanceof TreatmentActError || error instanceof AssessmentWorkflowError) {
      if (error.status === 404) return refuse(ctx, 404, "Not Found");
      return refuse(ctx, error.status, error.message, reasonDetails(error.reason));
    }
    throw error;
  }
}

function analystAct(ctx: RecordValue, kind: AnalystActKind): Promise<unknown> {
  const params = isRecord(ctx.params) ? ctx.params : {};
  const controlImplementationId = typeof params.controlImplementationId === "string" ? params.controlImplementationId : undefined;
  return answer(ctx, (id, body) => takeAnalystAct({ strapi: globalThis.strapi, state: ctx.state, riskDocumentId: id, act: kind, body, ...(controlImplementationId ? { controlImplementationId } : {}) }));
}

async function act(ctx: RecordValue, kind: TreatmentActKind): Promise<unknown> {
  const id = riskId(ctx);
  if (!id) return refuse(ctx, 404, "Not Found");
  if (!closedQuery(ctx)) return refuse(ctx, 400, "CSRM treatment act is invalid.");
  try {
    const result = await takeTreatmentAct({
      strapi: globalThis.strapi,
      state: ctx.state,
      riskDocumentId: id,
      act: kind,
      body: isRecord(ctx.request) ? ctx.request.body : undefined,
    });
    if (result.kind === "note") ctx.status = 201;
    return { data: result.data };
  } catch (error) {
    if (error instanceof TreatmentActError) {
      if (error.status === 404) return refuse(ctx, 404, "Not Found");
      return refuse(ctx, error.status, error.message, reasonDetails(error.reason, error.current));
    }
    if (error instanceof AssessmentWorkflowError) {
      if (error.status === 404) return refuse(ctx, 404, "Not Found");
      return refuse(ctx, error.status, error.message, reasonDetails(error.reason));
    }
    throw error;
  }
}

const riskTrackingController = {
  setProgress: (ctx: RecordValue) => act(ctx, "set-progress"),
  addNote: (ctx: RecordValue) => act(ctx, "add-note"),
  complete: (ctx: RecordValue) => act(ctx, "complete"),
  reopen: (ctx: RecordValue) => act(ctx, "reopen"),
  change: (ctx: RecordValue) => act(ctx, "change"),
  close: (ctx: RecordValue) => analystAct(ctx, "close"),
  reopenRisk: (ctx: RecordValue) => analystAct(ctx, "reopen"),
  recordResidualReview: (ctx: RecordValue) => analystAct(ctx, "residual-review"),
  recordControlDelivery: (ctx: RecordValue) => analystAct(ctx, "control-delivery"),
  reviewDecision: (ctx: RecordValue) => answer(ctx, (id, body) => reviewDecision({ strapi: globalThis.strapi, state: ctx.state, riskDocumentId: id, body })),
};

export default riskTrackingController;
