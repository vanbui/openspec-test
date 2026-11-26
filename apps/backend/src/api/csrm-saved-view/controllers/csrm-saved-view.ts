import {
  createSavedView,
  deleteSavedView,
  isSavedViewKey,
  listSavedViews,
  SavedViewError,
  updateSavedView,
  type SavedViewActor,
  type SavedViewStrapi,
} from "../services/saved-views";

/*
 * Phase 18 (D-09, D-25; docs/contract-gaps/phase-18-saved-views.md "Operations, Grants and Ownership"): the saved-view
 * operations. The policy has checked function.saved_views.manage_api against the resolved IdamBox User and refused
 * every caller who is not a human Security Analyst (HUMAN_ANALYST_ONLY_OPERATIONS). The actor is that user
 * (`ctx.state.idamboxUser`), never a query or body value and never the auth mode; a caller the policy did not admit as a
 * human analyst is refused again here. Every refusal is a safe message, with its closed reason where it has one.
 */

type RecordValue = Record<string, unknown>;
type Responder = (message: string, details?: unknown) => unknown;

const QUERY_INVALID = "CSRM saved view query is invalid.";
const ACCESS_DENIED = "CSRM saved view access is denied.";

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeError(ctx: RecordValue, status: number, message: string, reason?: string | null): unknown {
  const details = reason ? { reason } : undefined;
  const responder = (status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : status === 409 ? ctx.conflict : undefined) as Responder | undefined;
  if (typeof responder === "function") return details ? responder.call(ctx, message, details) : responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details ? { details } : {}) } };
}

/** The resolved IdamBox User, when the policy admitted them as a human Security Analyst; otherwise null. */
function actorOf(ctx: RecordValue): SavedViewActor | null {
  const state = isRecord(ctx.state) ? ctx.state : {};
  const identity = isRecord(state.idamboxUser) ? state.idamboxUser : null;
  const facts = isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  if (!identity || typeof identity.documentId !== "string" || identity.documentId.length === 0) return null;
  if (facts.humanAnalyst !== true) return null;
  return { documentId: identity.documentId, humanAnalyst: true };
}

function strapiInstance(): SavedViewStrapi {
  return globalThis.strapi as unknown as SavedViewStrapi;
}

function requestBody(ctx: RecordValue): unknown {
  return isRecord(ctx.request) ? ctx.request.body : undefined;
}

function viewIdParam(ctx: RecordValue): unknown {
  return isRecord(ctx.params) ? ctx.params.viewId : undefined;
}

function handleError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof SavedViewError) return safeError(ctx, error.status, error.message, error.reason);
  throw error;
}

const savedViewsController = {
  /** GET /api/v1/saved_views?viewKey=: the caller's views of the table, then the analysts' shared views; never writes. */
  async list(ctx: RecordValue) {
    const query = isRecord(ctx.query) ? ctx.query : {};
    if (Object.keys(query).some((key) => key !== "viewKey") || !isSavedViewKey(query.viewKey)) return safeError(ctx, 400, QUERY_INVALID);
    const actor = actorOf(ctx);
    if (actor === null) return safeError(ctx, 403, ACCESS_DENIED);
    return { data: await listSavedViews(strapiInstance(), { actor, viewKey: query.viewKey }) };
  },

  /** POST /api/v1/saved_views: a new view of the caller's own; 201 with the view. */
  async create(ctx: RecordValue) {
    const actor = actorOf(ctx);
    if (actor === null) return safeError(ctx, 403, ACCESS_DENIED);
    try {
      const view = await createSavedView(strapiInstance(), { actor, body: requestBody(ctx) });
      ctx.status = 201;
      return { data: view };
    } catch (error) {
      return handleError(ctx, error);
    }
  },

  /** PATCH /api/v1/saved_views/{viewId}: the owner renames, shares, unshares or changes the view; 200 with the view. */
  async update(ctx: RecordValue) {
    const actor = actorOf(ctx);
    if (actor === null) return safeError(ctx, 403, ACCESS_DENIED);
    try {
      return { data: await updateSavedView(strapiInstance(), { actor, viewId: viewIdParam(ctx), body: requestBody(ctx) }) };
    } catch (error) {
      return handleError(ctx, error);
    }
  },

  /** DELETE /api/v1/saved_views/{viewId}: the owner deletes the view; 204. */
  async delete(ctx: RecordValue) {
    const actor = actorOf(ctx);
    if (actor === null) return safeError(ctx, 403, ACCESS_DENIED);
    try {
      await deleteSavedView(strapiInstance(), { actor, viewId: viewIdParam(ctx) });
      ctx.status = 204;
      return undefined;
    } catch (error) {
      return handleError(ctx, error);
    }
  },
};

export default savedViewsController;
