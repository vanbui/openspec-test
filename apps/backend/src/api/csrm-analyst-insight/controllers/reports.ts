import { AnalystInsightError, assertAnalystInsightScope } from "../services/insight-scope";
import { REPORT_DEFINITIONS } from "../services/report-definitions";
import {
  ReportNotFoundError,
  ReportQueryError,
  ReportRecordsQueryError,
  assertEmptyReportQuery,
  parseReportExportBody,
  parseReportRecordsRequest,
  parseReportRequest,
  type ReportExportBody,
  type ReportRequest,
} from "../services/report-query";
import { readReportRecords } from "../services/report-records";
import { createReportRepository, cycleTimesReportFigures } from "../services/report-repository";
import { createCycleTimesRepository } from "../services/cycle-times-repository";
import { createRiskTrendRepository, riskTrendReportFigures } from "../services/risk-trend-repository";
import { aiAssistanceReportFigures, createAiAssistanceRepository } from "../services/ai-assistance-repository";
import { AssessmentRequestQueryError, reviewQueueViewer } from "../../csrm-assessment-request/services/collection-scope";
import { utcToday } from "../../../csrm/insights/utc-date";
import { conflictDetails } from "../../../csrm/conflict-reasons";
import type { SecurityEventLogger } from "../../../csrm/audit/security-event-log";
import { reportExportAbout, reportExportTables, reportExportView, type ComputedReport } from "../../../csrm/exports/report-tables";
import { ExportQueryError, logRefusedFixedTableRequest, runFixedTableExport } from "../../../csrm/exports/run-export";
import { resolveExportActor, sendExportError, sendExportFile } from "../../../csrm/exports/send-export";

/*
 * GET /api/v1/reports and GET /api/v1/reports/{reportKey} (D-05, D-13). The
 * route policy grants the analyst insight scope only to a human Security
 * Analyst; each handler asserts it before the key or the query is read, so a
 * caller without it learns nothing about which report keys exist. The clock is
 * read once per report, and the report carries that UTC date as `today`.
 */

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeError(ctx: RecordValue, status: 400 | 403 | 404, message: string, details?: Record<string, unknown>): unknown {
  const responder = status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : ctx.notFound;
  if (typeof responder === "function") return details === undefined ? responder.call(ctx, message) : responder.call(ctx, message, details);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details === undefined ? {} : { details }) } };
}

function handleError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof ReportQueryError) return safeError(ctx, 400, error.message);
  // Phase 21 (21-09; D-03 item 7): a drill-down query outside its closed set names its reason.
  if (error instanceof ReportRecordsQueryError) return safeError(ctx, 400, error.message, conflictDetails(error.reason));
  if (error instanceof ReportNotFoundError) return safeError(ctx, 404, error.message);
  if (error instanceof AnalystInsightError) return safeError(ctx, error.status, error.message);
  // Phase 21 (21-08; F-B21): a state with no resolved IdamBox User, read after the insight scope, is the insight 403.
  if (error instanceof AssessmentRequestQueryError) return safeError(ctx, 403, "CSRM analyst insight access is denied.");
  throw error;
}

/** The reading Security Analyst, as the review queue's policy resolved them: Yours in queue ageing is their numeric id. */
type ReportViewer = ReturnType<typeof reviewQueueViewer>;

/**
 * One report, chosen from the closed switch by its parsed key. The read and the export both compute it here, with the
 * clock read once by the caller and the viewer from the policy's state (Phase 21 F-B21), never from the query.
 */
async function computeReport(request: ReportRequest, today: string, viewer: ReportViewer): Promise<ComputedReport> {
  const repository = createReportRepository(globalThis.strapi);
  switch (request.key) {
    case "risk-exposure":
      return { key: request.key, today, ...(await repository.riskExposure(today, request.scope)) };
    case "control-effectiveness":
      return { key: request.key, today, ...(await repository.controlEffectiveness()) };
    case "treatment-performance":
      return { key: request.key, today, ...(await repository.treatmentPerformance(today)) };
    case "assessment-throughput":
      return { key: request.key, today, ...(await repository.assessmentThroughput(today, request.period, request.scope)) };
    case "cycle-times": {
      // Phase 21 (21-08; D-03, D-09 to D-12, D-18): 21-06's computation, Yours being the viewer's own queue.
      const figures = await createCycleTimesRepository(globalThis.strapi).cycleTimes({ today, period: request.period, scope: request.scope, viewerId: viewer.id });
      return { key: request.key, today, ...cycleTimesReportFigures(figures, request.period, request.scope) };
    }
    case "risk-trend": {
      // Phase 21 (21-11; D-03, D-13, D-14): 21-06's month-end trend, its current month the register's live count; over its
      // caps or on unreadable history the whole trend is Not available, never a partial total.
      const trend = await createRiskTrendRepository(globalThis.strapi).riskTrend({ today, period: request.period, scope: request.scope });
      return { key: request.key, today, ...riskTrendReportFigures(trend, request.period) };
    }
    case "ai-assistance": {
      // Phase 21 (21-14; D-03, D-21 to D-23, D-25): 21-06's failed runs of the last seven days and AI health over the
      // period, in the analyst's review scope; the policy required Phase 12's run read for this key (D-02). No run's
      // instruction, context summary, proposal or decisions is read into the figures (G-3).
      const figures = await createAiAssistanceRepository(globalThis.strapi).aiAssistance({ today, period: request.period });
      return { key: request.key, today, ...aiAssistanceReportFigures(figures, request.period) };
    }
    default: {
      const unreachable: never = request;
      throw new Error(`Unknown report request: ${JSON.stringify(unreachable)}`);
    }
  }
}

const reportsController = {
  async list(ctx: RecordValue) {
    try {
      assertAnalystInsightScope(ctx.state);
      assertEmptyReportQuery(ctx.query);
      /*
       * Phase 21 code review LW-07 (D-02): ai-assistance is listed only when the policy's granted state records Phase 12's
       * run read, which its read requires, so an analyst without it is never sent to a report that refuses them.
       */
      const runRead = isRecord(ctx.state) && isRecord(ctx.state.csrmAuthorization) && ctx.state.csrmAuthorization.analystInsightRunRead === true;
      return { data: REPORT_DEFINITIONS.filter((definition) => runRead || definition.key !== "ai-assistance").map((definition) => ({ ...definition })) };
    } catch (error) {
      return handleError(ctx, error);
    }
  },

  async get(ctx: RecordValue) {
    try {
      assertAnalystInsightScope(ctx.state);
      const reportKey = isRecord(ctx.params) ? ctx.params.reportKey : undefined;
      const viewer = reviewQueueViewer(ctx.state);
      const request = parseReportRequest(reportKey, ctx.query);
      const today = utcToday(new Date());
      return { data: await computeReport(request, today, viewer) };
    } catch (error) {
      return handleError(ctx, error);
    }
  },

  /*
   * Phase 21 (21-09; D-03 items 2 and 7, D-26): GET /api/v1/reports/{reportKey}/records. The insight scope is asserted
   * first; the key and the closed query are parsed; the figure and the page of its records are read once with the
   * clock, so the list's total is the figure.
   */
  async records(ctx: RecordValue) {
    try {
      assertAnalystInsightScope(ctx.state);
      const reportKey = isRecord(ctx.params) ? ctx.params.reportKey : undefined;
      const request = parseReportRecordsRequest(reportKey, ctx.query);
      const { kind, figure, rows, pagination, scope } = await readReportRecords(globalThis.strapi, request, utcToday(new Date()));
      return { data: { kind, figure, rows }, meta: { pagination, scope } };
    } catch (error) {
      return handleError(ctx, error);
    }
  },

  /*
   * Phase 19 (D-03, D-13, D-16 to D-18, D-22; UI-D5): POST /api/v1/reports/{reportKey}/export. The insight scope is
   * asserted first; the body's query goes to the report's own parser, the report is computed exactly as `get` computes
   * it, and its figures are shaped as the page's tables for the fixed-table pipeline (one file, one log line). A body
   * the report export does not take is a 400 with one export.refused line; an unknown report key is the read's 404.
   */
  async export(ctx: RecordValue) {
    const strapi = globalThis.strapi;
    const now = new Date();
    try {
      assertAnalystInsightScope(ctx.state);
      const viewer = reviewQueueViewer(ctx.state);
      const actor = await resolveExportActor(strapi, ctx.state);
      const log = (strapi as unknown as { log: SecurityEventLogger }).log;
      const reportKey = isRecord(ctx.params) ? ctx.params.reportKey : undefined;
      const rawBody = isRecord(ctx.request) ? ctx.request.body : undefined;
      let body: ReportExportBody;
      try {
        body = parseReportExportBody(reportKey, rawBody);
      } catch (error) {
        if (!(error instanceof ReportQueryError)) throw error;
        // The key named a report (an unknown key is the 404 above), so the refusal names its view.
        logRefusedFixedTableRequest({ viewKey: `report:${String(reportKey)}`, actor, format: isRecord(rawBody) ? rawBody.format : undefined, now, log });
        throw new ExportQueryError();
      }
      const report = await computeReport(body.request, utcToday(now), viewer);
      const view = reportExportView(body.request.key);
      const file = await runFixedTableExport({
        viewKey: view.viewKey,
        slug: view.slug,
        heading: view.heading,
        tables: reportExportTables(report),
        format: body.format,
        table: body.table,
        timeZone: body.timeZone,
        actor,
        now,
        log,
        about: reportExportAbout(report),
      });
      sendExportFile(ctx as unknown as Parameters<typeof sendExportFile>[0], file);
      return undefined;
    } catch (error) {
      if (sendExportError(ctx as unknown as Parameters<typeof sendExportError>[0], error)) return undefined;
      return handleError(ctx, error);
    }
  },
};

export default reportsController;
