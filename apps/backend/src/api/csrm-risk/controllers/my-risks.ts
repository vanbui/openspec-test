import type { SecurityEventLogger } from "../../../csrm/audit/security-event-log";
import { CONFLICT_REASONS, type ConflictReason } from "../../../csrm/conflict-reasons";
import { myRisksExportView } from "../../../csrm/exports/export-views";
import { runListExport } from "../../../csrm/exports/run-export";
import { resolveExportActor, sendExportError, sendExportFile } from "../../../csrm/exports/send-export";
import { listMyRisks, summariseMyRisks } from "../../../csrm/treatment/my-risks-repository";
import { readOwnerRisk, readOwnerRiskHistory } from "../../../csrm/treatment/owner-risk-read";
import { TreatmentActError } from "../../../csrm/treatment/treatment-acts";
import { RiskHistoryError } from "../../csrm-risk-history-event/services/risk-history";

/*
 * Phase 20 owner read handlers (D-19 to D-21). The route policy has required function.risk_register.my_risks_api; the
 * services scope every row to the resolved IdamBox User's parts. Anyone who cannot read a risk gets the missing record's
 * 404; a refusal names its closed reason.
 */

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function refuse(ctx: RecordValue, status: 400 | 403 | 404 | 409, message: string, reason?: string): unknown {
  const responder = status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : ctx.conflict;
  const details = reason && (CONFLICT_REASONS as readonly string[]).includes(reason) ? { reason: reason as ConflictReason } : undefined;
  if (typeof responder === "function") return details ? responder.call(ctx, message, details) : responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details ? { details } : {}) } };
}

function riskId(ctx: RecordValue): string {
  const params = isRecord(ctx.params) ? ctx.params : {};
  return typeof params.riskId === "string" ? params.riskId : "";
}

function answer(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof TreatmentActError) return error.status === 404 ? refuse(ctx, 404, "Not Found") : refuse(ctx, error.status, error.message, error.reason);
  if (error instanceof RiskHistoryError && error.code === "RISK_HISTORY_PAGE_INVALID") return refuse(ctx, 400, "CSRM risk history query is invalid.");
  throw error;
}

function pageOf(query: unknown): { page?: number; pageSize?: number } {
  const value = isRecord(query) ? query : {};
  if (Object.keys(value).some((key) => key !== "page" && key !== "pageSize")) throw new TreatmentActError(400, "CSRM risk history query is invalid.");
  const number = (raw: unknown) => {
    if (raw === undefined) return undefined;
    const parsed = Number(raw);
    if (!Number.isSafeInteger(parsed) || String(parsed) !== String(raw)) throw new TreatmentActError(400, "CSRM risk history query is invalid.");
    return parsed;
  };
  const page = number(value.page);
  const pageSize = number(value.pageSize);
  return { ...(page === undefined ? {} : { page }), ...(pageSize === undefined ? {} : { pageSize }) };
}

const myRisksController = {
  async list(ctx: RecordValue) {
    try {
      const { items, pagination } = await listMyRisks({ strapi: globalThis.strapi, state: ctx.state, query: ctx.query });
      return { data: items, meta: { pagination } };
    } catch (error) {
      return answer(ctx, error);
    }
  },
  async summary(ctx: RecordValue) {
    try {
      return { data: await summariseMyRisks({ strapi: globalThis.strapi, state: ctx.state, query: ctx.query }) };
    } catch (error) {
      return answer(ctx, error);
    }
  },
  async export(ctx: RecordValue) {
    try {
      const strapi = globalThis.strapi;
      const file = await runListExport({
        view: myRisksExportView(strapi) as never,
        query: ctx.query as never,
        state: ctx.state,
        actor: await resolveExportActor(strapi, ctx.state),
        now: new Date(),
        log: (strapi as unknown as { log: SecurityEventLogger }).log,
      });
      sendExportFile(ctx as unknown as Parameters<typeof sendExportFile>[0], file);
      return undefined;
    } catch (error) {
      if (sendExportError(ctx as unknown as Parameters<typeof sendExportError>[0], error)) return undefined;
      return answer(ctx, error);
    }
  },
  async findOne(ctx: RecordValue) {
    try {
      if (isRecord(ctx.query) && Object.keys(ctx.query).length > 0) return refuse(ctx, 400, "CSRM risk read query is invalid.");
      return { data: await readOwnerRisk({ strapi: globalThis.strapi, state: ctx.state, riskDocumentId: riskId(ctx) }) };
    } catch (error) {
      return answer(ctx, error);
    }
  },
  async history(ctx: RecordValue) {
    try {
      const page = await readOwnerRiskHistory({ strapi: globalThis.strapi, state: ctx.state, riskDocumentId: riskId(ctx), ...pageOf(ctx.query) });
      return { data: page.events, meta: { pagination: page.pagination, recordedFrom: page.recordedFrom } };
    } catch (error) {
      return answer(ctx, error);
    }
  },
};

export default myRisksController;
