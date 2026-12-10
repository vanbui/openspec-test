import {
  RequestListError,
  createBusinessUnit,
  createDivision,
  listRequestLists,
  reinstateBusinessUnit,
  reinstateDivision,
  retireBusinessUnit,
  retireDivision,
  updateBusinessUnit,
  updateDivision,
  requestFormLists,
  requestFormMetadata,
  type RequestListActor,
  type RequestListsStrapi,
} from "../services/request-lists";

/*
 * Phase 22 (22-10; D-02, D-03 group 2, D-19; docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md): the
 * division and business unit lists and the request form's metadata. For a list operation the policy has checked
 * function.configuration.request_lists_api against the resolved IdamBox User under the Admin scope and refused every
 * other caller, the service identity included, before this handler runs; a caller the policy did not admit under the
 * Admin scope is refused again here. The actor is that user (`ctx.state.idamboxUser`), never a query or body value and
 * never the auth mode. Every refusal is a safe message, with its closed reason and details.
 */

type RecordValue = Record<string, unknown>;
type Responder = (message: string, details?: unknown) => unknown;

const ACCESS_DENIED = "CSRM administration requires the Admin role.";
const FORM_ACCESS_DENIED = "CSRM FunctionAPI access is denied.";

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeError(ctx: RecordValue, status: number, message: string, reason?: string | null, extra: RecordValue = {}): unknown {
  const details = reason ? { reason, ...extra } : undefined;
  const responder = (status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : status === 409 ? ctx.conflict : undefined) as Responder | undefined;
  if (typeof responder === "function") return details ? responder.call(ctx, message, details) : responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details ? { details } : {}) } };
}

function identityOf(ctx: RecordValue): string | null {
  const state = isRecord(ctx.state) ? ctx.state : {};
  const identity = isRecord(state.idamboxUser) ? state.idamboxUser : null;
  return identity && typeof identity.documentId === "string" && identity.documentId.length > 0 ? identity.documentId : null;
}

/** The resolved IdamBox User, when the policy admitted them under the Admin scope; otherwise null. */
function actorOf(ctx: RecordValue): RequestListActor | null {
  const documentId = identityOf(ctx);
  const state = isRecord(ctx.state) ? ctx.state : {};
  const facts = isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  if (documentId === null || facts.administrationAccess !== "manage") return null;
  return { documentId };
}

function strapiInstance(): RequestListsStrapi {
  return globalThis.strapi as unknown as RequestListsStrapi;
}

function bodyOf(ctx: RecordValue): unknown {
  return isRecord(ctx.request) ? ctx.request.body : undefined;
}

function paramOf(ctx: RecordValue, name: string): unknown {
  return isRecord(ctx.params) ? ctx.params[name] : undefined;
}

function handleError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof RequestListError) return safeError(ctx, error.status, error.message, error.reason, error.details);
  throw error;
}

/** An Admin act answering 200 with the division it changed (a unit act, the unit's division). */
async function act(ctx: RecordValue, run: (actor: RequestListActor) => Promise<unknown>): Promise<unknown> {
  const actor = actorOf(ctx);
  if (actor === null) return safeError(ctx, 403, ACCESS_DENIED);
  try {
    return { data: await run(actor) };
  } catch (error) {
    return handleError(ctx, error);
  }
}

const requestListsController = {
  /** GET /api/v1/divisions: every division with its units, retired ones included, with their use counts; never writes. */
  async list(ctx: RecordValue) {
    if (actorOf(ctx) === null) return safeError(ctx, 403, ACCESS_DENIED);
    return { data: await listRequestLists(strapiInstance()) };
  },

  /** POST /api/v1/divisions: the Admin adds a division. */
  async createDivision(ctx: RecordValue) {
    const actor = actorOf(ctx);
    if (actor === null) return safeError(ctx, 403, ACCESS_DENIED);
    try {
      const data = await createDivision(strapiInstance(), { body: bodyOf(ctx), actor });
      ctx.status = 201;
      return { data };
    } catch (error) {
      return handleError(ctx, error);
    }
  },

  /** POST /api/v1/divisions/{divisionId}/business_units: the Admin adds a business unit to a division. */
  async createBusinessUnit(ctx: RecordValue) {
    const actor = actorOf(ctx);
    if (actor === null) return safeError(ctx, 403, ACCESS_DENIED);
    try {
      const data = await createBusinessUnit(strapiInstance(), { divisionId: paramOf(ctx, "divisionId"), body: bodyOf(ctx), actor });
      ctx.status = 201;
      return { data };
    } catch (error) {
      return handleError(ctx, error);
    }
  },

  /** PATCH /api/v1/divisions/{divisionId}: rename or move a division. */
  async updateDivision(ctx: RecordValue) {
    return act(ctx, (actor) => updateDivision(strapiInstance(), { divisionId: paramOf(ctx, "divisionId"), body: bodyOf(ctx), actor }));
  },

  /** POST /api/v1/divisions/{divisionId}/retire: retire a division and its active units. */
  async retireDivision(ctx: RecordValue) {
    return act(ctx, (actor) => retireDivision(strapiInstance(), { divisionId: paramOf(ctx, "divisionId"), body: bodyOf(ctx), actor }));
  },

  /** POST /api/v1/divisions/{divisionId}/reinstate: reinstate a division and the units retired with it. */
  async reinstateDivision(ctx: RecordValue) {
    return act(ctx, (actor) => reinstateDivision(strapiInstance(), { divisionId: paramOf(ctx, "divisionId"), body: bodyOf(ctx), actor }));
  },

  /** PATCH /api/v1/business_units/{businessUnitId}: rename or move a unit within its division. */
  async updateBusinessUnit(ctx: RecordValue) {
    return act(ctx, (actor) => updateBusinessUnit(strapiInstance(), { businessUnitId: paramOf(ctx, "businessUnitId"), body: bodyOf(ctx), actor }));
  },

  /** POST /api/v1/business_units/{businessUnitId}/retire: retire one unit. */
  async retireBusinessUnit(ctx: RecordValue) {
    return act(ctx, (actor) => retireBusinessUnit(strapiInstance(), { businessUnitId: paramOf(ctx, "businessUnitId"), body: bodyOf(ctx), actor }));
  },

  /** POST /api/v1/business_units/{businessUnitId}/reinstate: reinstate one unit. */
  async reinstateBusinessUnit(ctx: RecordValue) {
    return act(ctx, (actor) => reinstateBusinessUnit(strapiInstance(), { businessUnitId: paramOf(ctx, "businessUnitId"), body: bodyOf(ctx), actor }));
  },

  /** GET /api/v1/assessment_requests/form_metadata: the lists every active user chooses from; never writes. */
  async formMetadata(ctx: RecordValue) {
    if (identityOf(ctx) === null) return safeError(ctx, 403, FORM_ACCESS_DENIED);
    return { data: requestFormMetadata(await requestFormLists(strapiInstance())) };
  },
};

export default requestListsController;
