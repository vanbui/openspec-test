import type { SecurityEventLogger } from "../../../csrm/audit/security-event-log";
import type { ListExportView } from "../../../csrm/exports/export-views";
import { runListExport } from "../../../csrm/exports/run-export";
import { resolveExportActor, sendExportError, sendExportFile, type ExportErrorContext } from "../../../csrm/exports/send-export";
import type { DownloadContext } from "../../../platform/files/send-stored-file";
import {
  AccessReviewQueryError,
  configurationChangesExportView,
  listConfigurationChanges,
  listRoleHolders,
  roleHoldersExportView,
  type AccessReviewStrapi,
} from "../services/access-review";

/*
 * Phase 22 (22-12; D-02, D-07, D-12; docs/contract-gaps/phase-22-admin-role-and-access-review.md): the access review
 * reads. The policy has checked the operation's Admin-only Function against the resolved IdamBox User under the Admin
 * scope and refused every other caller, the service identity included, before this handler runs; a caller the policy did
 * not admit under the Admin scope is refused again here. The handlers only read. Every refusal is a safe message.
 */

type RecordValue = Record<string, unknown>;
type Responder = (message: string, details?: unknown) => unknown;

const ACCESS_DENIED = "CSRM administration requires the Admin role.";

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeError(ctx: RecordValue, status: 400 | 403, message: string): unknown {
  const responder = (status === 400 ? ctx.badRequest : ctx.forbidden) as Responder | undefined;
  if (typeof responder === "function") return responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message } };
}

/** Whether the policy admitted the resolved IdamBox User under the Admin scope. */
function admitted(ctx: RecordValue): boolean {
  const state = isRecord(ctx.state) ? ctx.state : {};
  const identity = isRecord(state.idamboxUser) ? state.idamboxUser : null;
  const facts = isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  return identity !== null && typeof identity.documentId === "string" && identity.documentId !== "" && facts.administrationAccess === "manage";
}

function strapiInstance(): AccessReviewStrapi {
  return globalThis.strapi as unknown as AccessReviewStrapi;
}

function answer(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof AccessReviewQueryError) return safeError(ctx, 400, error.message);
  throw error;
}

/**
 * One access review export (decision 12): Phase 19's pipeline over the view, as one file and one security event line;
 * its refusals answer in the export envelope (400, 403, 422), anything else is rethrown.
 */
async function exportWith<P, R>(ctx: RecordValue, view: ListExportView<P, R>): Promise<unknown> {
  const strapi = globalThis.strapi;
  try {
    const file = await runListExport({
      view,
      query: ctx.query,
      state: ctx.state,
      actor: await resolveExportActor(strapi, ctx.state),
      now: new Date(),
      log: (strapi as unknown as { log: SecurityEventLogger }).log,
    });
    sendExportFile(ctx as unknown as DownloadContext, file);
    return undefined;
  } catch (error) {
    if (sendExportError(ctx as unknown as ExportErrorContext, error)) return undefined;
    throw error;
  }
}

const accessReviewController = {
  /** GET /api/v1/role_holders: who holds each CSRM role, from the identity records (D-07); never writes. */
  async listRoleHolders(ctx: RecordValue) {
    if (!admitted(ctx)) return safeError(ctx, 403, ACCESS_DENIED);
    try {
      return await listRoleHolders(strapiInstance(), ctx.query);
    } catch (error) {
      return answer(ctx, error);
    }
  },

  /** GET /api/v1/configuration_changes: every recorded change, newest first, unreadable rows in place (D-12; P22-E1 item 2); never writes. */
  async listChanges(ctx: RecordValue) {
    if (!admitted(ctx)) return safeError(ctx, 403, ACCESS_DENIED);
    try {
      return await listConfigurationChanges(strapiInstance(), ctx.query);
    } catch (error) {
      return answer(ctx, error);
    }
  },

  /** GET /api/v1/role_holders/export: the people the read's filters select, as a file, logged (D-07; decision 12). */
  async exportRoleHolders(ctx: RecordValue) {
    if (!admitted(ctx)) return safeError(ctx, 403, ACCESS_DENIED);
    return exportWith(ctx, roleHoldersExportView(strapiInstance()));
  },

  /** GET /api/v1/configuration_changes/export: the changes the log's filters select, as a file, logged (D-12; decision 12). */
  async exportChanges(ctx: RecordValue) {
    if (!admitted(ctx)) return safeError(ctx, 403, ACCESS_DENIED);
    return exportWith(ctx, configurationChangesExportView(strapiInstance()));
  },
};

export default accessReviewController;
