import { factories } from "@strapi/strapi";

import { conflictDetails, type ConflictReason } from "../../../csrm/conflict-reasons";
import {
  assertAnalystAssessmentScope,
  assertClosedAssessmentQuery,
  AssessmentScopeError,
  parsePeopleSearchQuery,
  peopleSearchLogTerm,
  projectActiveUserSummary,
  projectControlSummary,
  projectRiskSummary,
  projectRiskTypeSummary,
} from "../../csrm-assessment/services/assessment-scope";
import { AssessmentWorkflowError } from "../../csrm-assessment/services/assessment-workflow";
import { executiveApproverRefusalDetails } from "../../csrm-assessment/services/executive-approvers";
import {
  createAssessmentRisk,
  listControlDocuments,
  listRiskTypeDocuments,
  RiskWorkflowError,
  searchActiveUserDocuments,
  riskTypeRetiredDetails,
  updateRisk,
} from "../services/risk-workflow";
import { RiskRegisterQueryError } from "../services/risk-register-query";
import { CSRM_RISK_OPERATIONS } from "../operations";
import { isHumanSecurityAnalyst } from "../../../policies/csrm-authorization";
import { AdministrationValidationError } from "../../csrm-administration/services/administration-query";
import { AdministrationWorkflowError } from "../../csrm-administration/services/administration-workflow";
import {
  assertRiskRegisterScope,
  createStrapiRiskRegisterRepository,
  getRiskRegisterDetail,
  listRiskRegister,
  RiskRegisterError,
  riskHeatMap,
} from "../services/risk-register";
import { utcToday } from "../../../csrm/insights/utc-date";
import { riskRegisterExportView } from "../../../csrm/exports/export-views";
import { runListExport } from "../../../csrm/exports/run-export";
import { resolveExportActor, sendExportError, sendExportFile } from "../../../csrm/exports/send-export";
import { recordPeopleSearch, type SecurityEventLogger } from "../../../csrm/audit/security-event-log";

const UID = "api::csrm-risk.csrm-risk" as const;
type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Phase 18 (D-20, D-22): the rating rule's 400s name their closed reason, so the editor shows the cell's message. */
const RATING_BAD_REQUEST_REASONS: ReadonlySet<ConflictReason> = new Set<ConflictReason>(["SCALE_VALUE_INVALID", "RATING_SCALE_VALUES_REQUIRED", "RATING_OVERRIDE_REASON_REQUIRED"]);
/** Phase 21 (D-03 item 7; ruling 13; F-B13): the one reason every list query refusal names. */
const LIST_BAD_REQUEST_REASONS: ReadonlySet<ConflictReason> = new Set<ConflictReason>(["LIST_FILTER_INVALID"]);

function safeError(ctx: RecordValue, status: 400 | 403 | 404 | 409, message: string, reason?: ConflictReason): unknown {
  const responder = status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : ctx.conflict;
  // D-22: a workflow conflict names its closed reason, as the assessment controller's do (WR-103).
  const details = conflictDetails(status === 409
    || (status === 400 && reason !== undefined && (RATING_BAD_REQUEST_REASONS.has(reason) || LIST_BAD_REQUEST_REASONS.has(reason))) ? reason : undefined);
  if (typeof responder === "function") return details ? responder.call(ctx, message, details) : responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details ? { details } : {}) } };
}

function routeId(ctx: RecordValue, name: "assessmentId" | "riskId"): string | null {
  const params = isRecord(ctx.params) ? ctx.params : null;
  return params && typeof params[name] === "string" && params[name].length > 0 ? params[name] as string : null;
}

function analystDocumentId(ctx: RecordValue): string | null {
  const state = isRecord(ctx.state) ? ctx.state : null;
  const identity = state && isRecord(state.idamboxUser) ? state.idamboxUser : null;
  return identity && typeof identity.documentId === "string" ? identity.documentId : null;
}

/**
 * The people search's actor for its log line (D-54): the resolved IdamBox User from ctx.state, which the identity
 * middlewares set, with the display name read from persistence; never from the query. Null when it cannot be read.
 */
async function peopleSearchActor(strapi: unknown, ctx: RecordValue): Promise<{ documentId: string; displayName: string } | null> {
  const documentId = analystDocumentId(ctx);
  if (!documentId || !isRecord(strapi) || typeof strapi.documents !== "function") return null;
  const users = (strapi.documents as (uid: string) => { findOne: (query: RecordValue) => Promise<RecordValue | null> })("api::idambox-user.idambox-user");
  const user = await users.findOne({ documentId, fields: ["displayName"] });
  return user && typeof user.displayName === "string" ? { documentId, displayName: user.displayName } : null;
}

function mutationBody(ctx: RecordValue): unknown {
  return isRecord(ctx.request) ? ctx.request.body : undefined;
}

function isEmptyQuery(value: unknown): boolean {
  return isRecord(value) && Object.keys(value).length === 0;
}

function assertCanonicalAdministrationQuery(value: unknown, kind: "risk-types" | "controls"): void {
  if (!isRecord(value)) throw new RiskRegisterQueryError();
  const keys = Object.keys(value);
  const required = ["page", "pageSize", "q", "sort"];
  // Phase 22 (22-09; D-18): the Risk Type list takes the optional status filter beside the canonical four.
  const allowed = new Set(kind === "controls" ? [...required, "framework", "controlType"] : [...required, "status"]);
  if (!required.every((key) => keys.includes(key)) || keys.some((key) => !allowed.has(key))) {
    throw new RiskRegisterQueryError();
  }
}

async function listAdministrationCollection(
  strapi: unknown,
  kind: "risk-types" | "controls",
  ctx: RecordValue,
): Promise<unknown> {
  assertCanonicalAdministrationQuery(ctx.query, kind);
  const state = isRecord(ctx.state) ? ctx.state : null;
  const authorization = state && isRecord(state.csrmAuthorization) ? state.csrmAuthorization : null;
  if (authorization?.administrationCollectionScope !== "all") {
    return safeError(ctx, 403, "CSRM Administration access is denied.");
  }
  const serviceFactory = (strapi as { service?: (uid: string) => unknown }).service;
  const service = typeof serviceFactory === "function"
    ? serviceFactory.call(strapi, "api::csrm-administration.administration-workflow")
    : null;
  if (!isRecord(service) || typeof service.list !== "function") {
    return safeError(ctx, 400, "CSRM Administration query is not available.");
  }
  return service.list({ kind, state: ctx.state, query: ctx.query });
}

function handleError(ctx: RecordValue, error: unknown): unknown {
  // Phase 17.1 (D-16): EXECUTIVE_APPROVER_NOT_ELIGIBLE names the Risk and why (ExecutiveApproverRefusalErrorResponse).
  const approverRefusal = executiveApproverRefusalDetails(error);
  if (approverRefusal && error instanceof AssessmentWorkflowError) {
    if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, error.message, approverRefusal);
    ctx.status = 409;
    return { data: null, error: { status: 409, name: "ConflictError", message: error.message, details: approverRefusal } };
  }
  // Phase 22 (22-09; D-18): RISK_TYPE_RETIRED names the retired type the write newly chose.
  const retired = riskTypeRetiredDetails(error);
  if (retired) {
    if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, (error as Error).message, retired);
    ctx.status = 409;
    return { data: null, error: { status: 409, name: "ConflictError", message: (error as Error).message, details: retired } };
  }
  // Phase 18 (D-14): RISK_CHANGES_CONFLICT names every stale cell (RiskChangesConflictErrorResponse).
  if (error instanceof AssessmentWorkflowError && error.reason === "RISK_CHANGES_CONFLICT" && error.conflicts && error.conflicts.length > 0) {
    const details = { reason: error.reason, conflicts: error.conflicts };
    if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, error.message, details);
    ctx.status = 409;
    return { data: null, error: { status: 409, name: "ConflictError", message: error.message, details } };
  }
  if (error instanceof AdministrationValidationError || error instanceof AdministrationWorkflowError) {
    return safeError(ctx, 400, "CSRM Administration query is invalid.");
  }
  if (error instanceof RiskRegisterQueryError) return safeError(ctx, 400, error.message, error.reason);
  if (error instanceof RiskRegisterError) return safeError(ctx, error.status, error.message);
  if (error instanceof AssessmentScopeError || error instanceof AssessmentWorkflowError || error instanceof RiskWorkflowError) {
    return safeError(ctx, error.status, error.message, error instanceof AssessmentWorkflowError ? error.reason : undefined);
  }
  throw error;
}

export function riskControllerExtension({ strapi }: { strapi: unknown }) {
  const workflowStrapi = strapi as never;
  return {
    async listRiskRegister(ctx: RecordValue) {
      try {
        return await listRiskRegister({
          repository: createStrapiRiskRegisterRepository(strapi),
          state: ctx.state,
          query: ctx.query,
          // The one clock read: every row's treatment due state is evaluated on this UTC day.
          today: utcToday(new Date()),
        });
      } catch (error) {
        return handleError(ctx, error);
      }
    },
    /*
     * Phase 21 (21-12; D-03 item 4, D-15; ruling 5): the register's heat map. The policy admitted a human Security Analyst
     * holding the read and the register list; every query refusal is the register's reasoned 400.
     */
    async heatMap(ctx: RecordValue) {
      try {
        return { data: await riskHeatMap({
          repository: createStrapiRiskRegisterRepository(strapi),
          state: ctx.state,
          query: ctx.query,
          today: utcToday(new Date()),
        }) };
      } catch (error) {
        return handleError(ctx, error);
      }
    },
    /*
     * Phase 19 (D-03 group 1, D-05): the register, whole, as a file. The policy admitted a human Security Analyst holding
     * the export and the register read; the pipeline runs the register's own scope, parser, repository and projection.
     */
    async exportRiskRegister(ctx: RecordValue) {
      try {
        assertRiskRegisterScope(ctx.state);
        const file = await runListExport({
          view: riskRegisterExportView(createStrapiRiskRegisterRepository(strapi)),
          query: ctx.query,
          state: ctx.state,
          actor: await resolveExportActor(strapi, ctx.state),
          now: new Date(),
          log: (strapi as { log: SecurityEventLogger }).log,
        });
        sendExportFile(ctx as unknown as Parameters<typeof sendExportFile>[0], file);
        return undefined;
      } catch (error) {
        if (sendExportError(ctx as unknown as Parameters<typeof sendExportError>[0], error)) return undefined;
        return handleError(ctx, error);
      }
    },
    async getRiskRegisterDetail(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const riskId = routeId(ctx, "riskId");
        if (!riskId) return safeError(ctx, 404, "CSRM Risk is not available.");
        return { data: await getRiskRegisterDetail({
          repository: createStrapiRiskRegisterRepository(strapi),
          state: ctx.state,
          riskDocumentId: riskId,
        }) };
      } catch (error) {
        return handleError(ctx, error);
      }
    },
    async createAssessmentRisk(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const assessmentId = routeId(ctx, "assessmentId");
        const analystId = analystDocumentId(ctx);
        if (!assessmentId || !analystId) return safeError(ctx, 400, "CSRM Risk mutation data is invalid.");
        const state = isRecord(ctx.state) ? ctx.state : null;
        const document = await createAssessmentRisk({
          strapi: workflowStrapi,
          assessmentDocumentId: assessmentId,
          analystDocumentId: analystId,
          // BA-01: only a human Security Analyst's create names an executive approver.
          humanAnalyst: await isHumanSecurityAnalyst(strapi as never, state?.idamboxUser, CSRM_RISK_OPERATIONS.create),
          body: mutationBody(ctx),
        });
        ctx.status = 201;
        return { data: projectRiskSummary(document) };
      } catch (error) {
        return handleError(ctx, error);
      }
    },
    async updateRisk(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const riskId = routeId(ctx, "riskId");
        const analystId = analystDocumentId(ctx);
        if (!riskId || !analystId) return safeError(ctx, 400, "CSRM Risk mutation data is invalid.");
        const state = isRecord(ctx.state) ? ctx.state : null;
        const document = await updateRisk({
          strapi: workflowStrapi,
          riskDocumentId: riskId,
          analystDocumentId: analystId,
          // Verifier W-3: only a human Security Analyst's edit moves an AI field out of proposed; BA-01: and names an
          // executive approver.
          humanAnalyst: await isHumanSecurityAnalyst(strapi as never, state?.idamboxUser, CSRM_RISK_OPERATIONS.update),
          body: mutationBody(ctx),
        });
        // Phase 18 (D-22 step 6): each override the update cleared because it changed an input (RiskUpdateResponse).
        const overridesCleared = Array.isArray(document.overridesCleared) ? document.overridesCleared : [];
        return { data: projectRiskSummary(document), overridesCleared };
      } catch (error) {
        return handleError(ctx, error);
      }
    },
    async listRiskTypes(ctx: RecordValue) {
      try {
        if (!isEmptyQuery(ctx.query)) return await listAdministrationCollection(strapi, "risk-types", ctx);
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        return { data: (await listRiskTypeDocuments(workflowStrapi)).map(projectRiskTypeSummary) };
      } catch (error) {
        return handleError(ctx, error);
      }
    },
    async listControls(ctx: RecordValue) {
      try {
        if (!isEmptyQuery(ctx.query)) return await listAdministrationCollection(strapi, "controls", ctx);
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        return { data: (await listControlDocuments(workflowStrapi)).map(projectControlSummary) };
      } catch (error) {
        return handleError(ctx, error);
      }
    },
    /*
     * Phase 17 (D-52 to D-54): the hardened people search. The policy has refused the service identity; every search
     * handled here writes one people.search line, then answers: 400 for a refused query, else at most 20 eligible
     * people as documentId and displayName.
     */
    async searchActiveUsers(ctx: RecordValue) {
      try {
        const actor = await peopleSearchActor(strapi, ctx);
        if (!actor) return safeError(ctx, 403, "CSRM FunctionAPI access is denied.");
        const log = (strapi as { log: SecurityEventLogger }).log;
        const parsed = parsePeopleSearchQuery(ctx.query);
        if (!parsed.ok) {
          recordPeopleSearch(log, { actor, term: peopleSearchLogTerm(ctx.query, parsed), resultCount: 0, outcome: "refused", reason: parsed.reason });
          return safeError(ctx, 400, "CSRM people search is invalid.");
        }
        const people = await searchActiveUserDocuments(workflowStrapi, parsed.term);
        recordPeopleSearch(log, { actor, term: parsed.term, resultCount: people.length, outcome: "searched" });
        return { data: people.map(projectActiveUserSummary) };
      } catch (error) {
        return handleError(ctx, error);
      }
    },
  };
}

export default factories.createCoreController(UID, riskControllerExtension as never);
