import { SavedViewError } from "../services/saved-views";
import {
  listSharedViews,
  renameSharedView,
  restoreSharedViewSharing,
  transferSharedView,
  unshareSharedView,
  type SharedViewActResult,
  type SharedViewGovernanceActor,
  type SharedViewGovernanceStrapi,
} from "../services/shared-view-governance";

/*
 * Phase 22 (22-13; D-20, D-02, D-12; docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md "Shared View
 * Governance"): the Admin's shared-view governance. The policy has checked function.saved_views.governance_api against
 * the resolved IdamBox User under the Admin scope and refused every other caller, the service identity included, before
 * this handler runs; a caller the policy did not admit under the Admin scope is refused again here. The actor is that user
 * (`ctx.state.idamboxUser`), never a query or body value and never the auth mode. Every refusal is a safe message, with
 * its closed reason.
 */

type RecordValue = Record<string, unknown>;
type Responder = (message: string, details?: unknown) => unknown;

const ACCESS_DENIED = "CSRM administration requires the Admin role.";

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

/** The resolved IdamBox User, when the policy admitted them under the Admin scope; otherwise null. */
function actorOf(ctx: RecordValue): SharedViewGovernanceActor | null {
  const state = isRecord(ctx.state) ? ctx.state : {};
  const identity = isRecord(state.idamboxUser) ? state.idamboxUser : null;
  const facts = isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  if (identity === null || typeof identity.documentId !== "string" || identity.documentId === "" || facts.administrationAccess !== "manage") return null;
  return { documentId: identity.documentId };
}

function strapiInstance(): SharedViewGovernanceStrapi {
  return globalThis.strapi as unknown as SharedViewGovernanceStrapi;
}

function bodyOf(ctx: RecordValue): unknown {
  return isRecord(ctx.request) ? ctx.request.body : undefined;
}

function viewIdOf(ctx: RecordValue): unknown {
  return isRecord(ctx.params) ? ctx.params.viewId : undefined;
}

function handleError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof SavedViewError) return safeError(ctx, error.status, error.message, error.reason);
  throw error;
}

/** An Admin act answering 200 with the view as it now stands and the change row's id (the Undo's `undoOf`). */
async function act(ctx: RecordValue, run: (actor: SharedViewGovernanceActor) => Promise<SharedViewActResult>): Promise<unknown> {
  const actor = actorOf(ctx);
  if (actor === null) return safeError(ctx, 403, ACCESS_DENIED);
  try {
    return await run(actor);
  } catch (error) {
    return handleError(ctx, error);
  }
}

const sharedViewGovernanceController = {
  /** GET /api/v1/shared_views: every shared view with its owner's status (D-20); never writes. */
  async list(ctx: RecordValue) {
    if (actorOf(ctx) === null) return safeError(ctx, 403, ACCESS_DENIED);
    try {
      return await listSharedViews(strapiInstance(), ctx.query);
    } catch (error) {
      return handleError(ctx, error);
    }
  },

  /** PATCH /api/v1/shared_views/{viewId}: rename a shared view; its definition and sharing are untouched. */
  async rename(ctx: RecordValue) {
    return act(ctx, (actor) => renameSharedView(strapiInstance(), { actor, viewId: viewIdOf(ctx), body: bodyOf(ctx) }));
  },

  /** POST /api/v1/shared_views/{viewId}/unshare: the view returns to its owner as a personal view. */
  async unshare(ctx: RecordValue) {
    return act(ctx, (actor) => unshareSharedView(strapiInstance(), { actor, viewId: viewIdOf(ctx), body: bodyOf(ctx) }));
  },

  /** POST /api/v1/shared_views/{viewId}/restore_sharing: the exact Undo of this Admin's unshare. */
  async restoreSharing(ctx: RecordValue) {
    return act(ctx, (actor) => restoreSharedViewSharing(strapiInstance(), { actor, viewId: viewIdOf(ctx), body: bodyOf(ctx) }));
  },

  /** POST /api/v1/shared_views/{viewId}/transfer: hand a shared view to an active Security Analyst, or back (the Undo). */
  async transfer(ctx: RecordValue) {
    return act(ctx, (actor) => transferSharedView(strapiInstance(), { actor, viewId: viewIdOf(ctx), body: bodyOf(ctx) }));
  },
};

export default sharedViewGovernanceController;
