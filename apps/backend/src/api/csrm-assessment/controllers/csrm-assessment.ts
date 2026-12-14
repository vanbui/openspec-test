import { contestFactPointsOf, loadContestPointsForAssessment } from "../../csrm-contest-point/services/contest-points";
import type { Database } from "@strapi/database";
import { factories } from "@strapi/strapi";
import type { ConflictReason } from "../../../csrm/conflict-reasons";
import { ACTIVE_RISK_FILTER, isActiveRisk } from "../../../csrm/active-risk";

import { AssessmentDraftRegistryError } from "../services/assessment-draft-registry";
import {
  AssessmentDraftWorkflowError,
  assessmentEditability,
  getAssessmentDraftJob,
  retryAssessmentDraftJob,
} from "../services/assessment-workflow";
import { loadOpenAcceptanceRound } from "../services/acceptance-round-fact";
import {
  loadAnalystAssessmentOwnerLabels,
  loadAnalystAssessmentRiskDetails,
  RiskWorkflowError,
  riskTypeRetiredDetails,
} from "../../csrm-risk/services/risk-workflow";
import {
  ASSESSMENT_DETAIL_QUERY,
  ASSESSMENT_RISK_LIST_POPULATE,
  assertAnalystAssessmentScope,
  assertClosedAssessmentQuery,
  assertRequestorAssessmentScope,
  AssessmentScopeError,
  type AssessmentRiskSummary,
  analystViewerDocumentId,
  buildAssessmentCollectionQuery,
  loadScopeSpellings,
  readAssessmentCollectionPage,
  type ScopeSpellings,
  parseAnalystPeerFilter,
  parseAnalystListFilters,
  projectAnalystAssessmentDetail,
  projectAssessmentDetail,
  projectReleasedAssessmentDetail,
  projectParticipantAssessmentDetail,
  projectParticipantRiskWithDecision,
  isRiskBeingPrepared,
  PARTICIPANT_DETAIL_POPULATE,
  projectAssessmentStatusSummary,
  projectAssessmentSummary,
  projectAssessmentRiskListItem,
  projectControlImplementationSummary,
  assessmentAiInputsChanged,
} from "../services/assessment-scope";
import {
  findReadableAssessment,
  findReadableReleasedAssessment,
  releasedControlImplementationsOf,
  releasedRisksOf,
  type AssessmentViewer,
} from "../services/released-assessment-read";
import {
  assessmentStagesFor,
  countMyRiskAssessments,
  listMyRiskAssessments,
  myRiskAssessmentRatingSummary,
  myRiskAssessmentViewer,
  parseMyRiskAssessmentFilters,
  readyToReleaseAndCloseIds,
  loadContestPointListCounts,
  loadOpenContestPointAssessmentIds,
  riskSummariesFor,
} from "../services/assessment-participation-repository";
import type { SecurityEventLogger } from "../../../csrm/audit/security-event-log";
import { EXPORT_ROW_CAP, ExportQueryError, ExportRefusalError, logRefusedFixedTableRequest, runFixedTableExport, runListExport } from "../../../csrm/exports/run-export";
import { myRiskAssessmentsExportView, riskAssessmentsExportView, type AssessmentListExportRow, type ListExportView } from "../../../csrm/exports/export-views";
import { RELEASED_ASSESSMENT_EXPORT_VIEW, releasedAssessmentExportTables } from "../../../csrm/exports/released-assessment-export";
import { releasedDecisionsByRisk } from "../../../csrm/acceptance/released-decision";
import { resolveExportActor, sendExportError, sendExportFile } from "../../../csrm/exports/send-export";
import { loadAnalystRequestSummaryFacts } from "../../csrm-assessment-request/services/request-summary-facts";
import type { NotesStrapi } from "../../csrm-request-note/services/request-notes";
import { loadAiProvenanceLookups } from "../services/ai-provenance";
import { CSRM_ASSESSMENT_OPERATIONS } from "../operations";
import { isHumanSecurityAnalyst } from "../../../policies/csrm-authorization";
import { decideAiProposals as decideAiProposalsWorkflow } from "../services/ai-proposal-decisions";
import { nominateRiskOwners as nominateRiskOwnersWorkflow, parseRiskOwnerNomination } from "../services/risk-owner-nomination";
import { executiveApproverRefusalDetails, parseExecutiveApproverBatch, setExecutiveApprovers as setExecutiveApproversWorkflow } from "../services/executive-approvers";
import { decideResponseItems as decideResponseItemsWorkflow, parseResponseDecisions } from "../services/response-decisions";
import { ControlImplementationWorkflowError } from "../../csrm-control-implementation/services/control-implementation-workflow";
import { openRiskProposalSummary } from "../../../csrm/ai/risk-proposals/risk-proposals-read";
import {
  closeResponseRound as closeResponseRoundWorkflow,
  loadAnalystResponseStage,
  loadOpenResponseRound,
  loadParticipantRoundSummary,
  openResponseRound as openResponseRoundWorkflow,
} from "../services/response-rounds";
import {
  getMyResponse as getMyResponseWorkflow,
  listResponseRounds as listResponseRoundsWorkflow,
  ResponseIncompleteError,
  saveMyResponse as saveMyResponseWorkflow,
  submitMyResponse as submitMyResponseWorkflow,
  type ResponseCaller,
} from "../services/round-responses";
import { recordRiskDecisions as recordRiskDecisionsWorkflow, riskDecisionRefusalDetails } from "../services/risk-decisions";
import {
  decisionRowFactsOf,
  listAcceptanceRounds as listAcceptanceRoundsWorkflow,
  loadAcceptanceReadFacts,
  loadDecisionRows,
  loadAnalystAcceptanceDetail,
  recallAcceptanceRound as recallAcceptanceRoundWorkflow,
  returnAcceptanceRound as returnAcceptanceRoundWorkflow,
  submitFinalAssessment as submitFinalAssessmentWorkflow,
} from "../services/acceptance-rounds";
import { getAssessmentHistory as getAssessmentHistoryWorkflow, HistoryReadError, parseHistoryQuery } from "../services/assessment-history";
import {
  AcceptanceReadinessError,
  approveAsPeer as approveAsPeerWorkflow,
  listPeerApprovers as listPeerApproversWorkflow,
  markReviewed as markReviewedWorkflow,
  parsePeerApproverQuery,
  peerApprovalsAskedOf,
  setPeerApprover as setPeerApproverWorkflow,
  undoReview as undoReviewWorkflow,
} from "../services/assessment-review";
import {
  AssessmentWorkflowError,
  releaseAssessment as releaseAssessmentWorkflow,
  ReleaseNotReadyError,
  updateAssessment as updateAssessmentWorkflow,
} from "../services/assessment-workflow";

const UID = "api::csrm-assessment.csrm-assessment" as const;
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round" as const;
/* UI-D5: the released export's query holds only these; columns, a page or any other key is a 400. */
const RELEASED_EXPORT_QUERY_KEYS: readonly string[] = ["format", "table", "timeZone"];

/** One page of a released read: the read endpoints serve the first page, the released export reads every page. */
type ReadPage = { readonly start: number; readonly limit: number };
const FIRST_READ_PAGE: ReadPage = Object.freeze({ start: 0, limit: 1_000 });
type RecordValue = Record<string, unknown>;
type Knex = Database["connection"];
type AssessmentDocuments = {
  count: (query: RecordValue) => Promise<number>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/*
 * D-18: whether the policy admitted the caller through the human Security Analyst role (13-03 sets
 * ctx.state.csrmAuthorization.humanAnalyst from the resolved IdamBox User). It opens every generation job to the
 * caller; it never comes from the request, and a missing fact is false.
 */
function humanAnalystFact(ctx: RecordValue): boolean {
  const state = isRecord(ctx.state) ? ctx.state : null;
  const authorization = state && isRecord(state.csrmAuthorization) ? state.csrmAuthorization : null;
  return authorization?.humanAnalyst === true;
}

/* WR-101: the human analyst fact held by an eligible person (never the Agent role), which alone is offered a pick-up. */
function eligibleHumanAnalystFact(ctx: RecordValue): boolean {
  const state = isRecord(ctx.state) ? ctx.state : null;
  const authorization = state && isRecord(state.csrmAuthorization) ? state.csrmAuthorization : null;
  return authorization?.eligibleHumanAnalyst === true;
}
function safeError(ctx: RecordValue, status: 400 | 403 | 404 | 409, message: string, reason?: ConflictReason): unknown {
  const responder = status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : ctx.conflict;
  // A conflict, or an identity-relative 403 such as Phase 16's OWN_REQUEST on a proposal decision, names its closed reason.
  const details = (status === 409 || status === 403) && reason ? { reason } : undefined;
  if (typeof responder === "function") return responder.call(ctx, message, details);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details ? { details } : {}) } };
}

/* Phase 17 (17-08): the lists' Risk summary aggregate moved to the participation repository with My risk assessments. */
export { riskSummariesFor };

function requestContext(ctx: RecordValue): { jobId: string; analystDocumentId: string; humanAnalyst: boolean } | null {
  const params = isRecord(ctx.params) ? ctx.params : null;
  const state = isRecord(ctx.state) ? ctx.state : null;
  const identity = state && isRecord(state.idamboxUser) ? state.idamboxUser : null;
  return params && typeof params.jobId === "string" && params.jobId.length > 0
    && identity && typeof identity.documentId === "string"
    // D-18: the policy's humanAnalyst fact (13-03) opens every draft job to the human Security Analyst.
    ? { jobId: params.jobId, analystDocumentId: identity.documentId, humanAnalyst: humanAnalystFact(ctx) }
    : null;
}

/*
 * Phase 17 (D-10): a round operation's refusal. RELEASE_FOR_RESPONSE_NOT_READY names its outstanding keys in its own
 * error schema; every other refusal is the safe message with its closed reason.
 */
function roundError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof AssessmentWorkflowError && error.reason === "RELEASE_FOR_RESPONSE_NOT_READY" && error.outstanding) {
    const details = { reason: error.reason, outstanding: [...error.outstanding] };
    if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, error.message, details);
    ctx.status = 409;
    return { data: null, error: { status: 409, name: "ConflictError", message: error.message, details } };
  }
  if (error instanceof AssessmentScopeError || error instanceof AssessmentWorkflowError) {
    return safeError(ctx, error.status, error.message, error instanceof AssessmentWorkflowError ? error.reason : undefined);
  }
  throw error;
}

/*
 * Phase 17.1 (D-05, D-11 to D-14): a review operation's refusal. REVIEW_NOT_READY names its outstanding requirements in
 * its own error schema (AcceptanceReadinessErrorResponse); every other refusal is a round operation's: the safe message
 * with its closed reason, for a 409 and for an identity-relative 403 (OWN_REQUEST, NOT_ASSIGNED_ANALYST,
 * NOT_PEER_APPROVER).
 */
function reviewError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof AcceptanceReadinessError) {
    const details = { reason: error.reason, outstanding: error.items.map((item) => ({ ...item })) };
    if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, error.message, details);
    ctx.status = 409;
    return { data: null, error: { status: 409, name: "ConflictError", message: error.message, details } };
  }
  return roundError(ctx, error);
}

/*
 * Phase 17 (D-31, D-35): a response operation's refusal. RESPONSE_INCOMPLETE names its closed issue list in its own
 * error schema (ResponseIncompleteErrorResponse); every other refusal is a round operation's.
 */
function responseError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof ResponseIncompleteError) {
    const details = { reason: "RESPONSE_INCOMPLETE", issues: error.issues.map((issue) => ({ ...issue })) };
    if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, error.message, details);
    ctx.status = 409;
    return { data: null, error: { status: 409, name: "ConflictError", message: error.message, details } };
  }
  return roundError(ctx, error);
}

/*
 * Phase 17 (D-32, D-37): the caller of a response operation, the IdamBox User the policy resolved, never a request
 * value. The service decides who they are in the assessment.
 */
function responseCaller(ctx: RecordValue): ResponseCaller | null {
  const state = isRecord(ctx.state) ? ctx.state : null;
  const identity = state && isRecord(state.idamboxUser) ? state.idamboxUser : null;
  return identity && typeof identity.documentId === "string" && identity.documentId.length > 0
    ? { documentId: identity.documentId, identity }
    : null;
}

export function assessmentControllerExtension({ strapi }: { strapi: unknown }) {
  const documents = () => (strapi as { documents: (uid: string) => AssessmentDocuments }).documents(UID);
  const connection = () => (strapi as { db: { connection: Knex } }).db.connection;
  const rounds = () => (strapi as { documents: (uid: string) => AssessmentDocuments }).documents(ROUND_UID);

  function assessmentId(ctx: RecordValue): string | null {
    const params = isRecord(ctx.params) ? ctx.params : null;
    return params && typeof params.assessmentId === "string" && params.assessmentId.length > 0
      ? params.assessmentId
      : null;
  }

  function routeId(ctx: RecordValue, name: "assessmentId" | "riskId"): string | null {
    const params = isRecord(ctx.params) ? ctx.params : null;
    return params && typeof params[name] === "string" && params[name].length > 0 ? params[name] as string : null;
  }

  function identityDocumentId(ctx: RecordValue): string | null {
    const state = isRecord(ctx.state) ? ctx.state : null;
    const identity = state && isRecord(state.idamboxUser) ? state.idamboxUser : null;
    return identity && typeof identity.documentId === "string" ? identity.documentId : null;
  }

  function actor(ctx: RecordValue): "analyst" | "requestor" | null {
    const state = isRecord(ctx.state) ? ctx.state : null;
    const authorization = state && isRecord(state.csrmAuthorization) ? state.csrmAuthorization : null;
    return authorization?.assessmentRequestActor === "analyst" || authorization?.assessmentRequestActor === "requestor"
      ? authorization.assessmentRequestActor
      : null;
  }

  /*
   * D-14, Phase 17 D-22: every non-analyst reader (the policy's requestor actor) as the one record-read check's
   * participant viewer, the IdamBox User the policy resolved.
   */
  function participantViewer(ctx: RecordValue): Extract<AssessmentViewer, { kind: "participant" }> {
    assertRequestorAssessmentScope(ctx.state);
    const viewerDocumentId = identityDocumentId(ctx);
    if (!viewerDocumentId) throw new AssessmentScopeError(403);
    return { kind: "participant", documentId: viewerDocumentId };
  }

  /*
   * The released risks read, shared by GET /v1/risk_assessments/{id}/risks and the released export. Phase 16 D-08,
   * D-13: it serves active Risks to both actors (ACTIVE_RISK_FILTER); the analyst sees a withdrawn Risk, marked, in the
   * assessment detail only. The documents come back unprojected, so a caller can check each against the rule again.
   */
  async function readAssessmentRisks(assessmentDocumentId: string, page: ReadPage = FIRST_READ_PAGE): Promise<RecordValue[]> {
    const risks = await (strapi as { documents: (uid: string) => AssessmentDocuments })
      .documents("api::csrm-risk.csrm-risk")
      .findMany({
        filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, ...ACTIVE_RISK_FILTER },
        populate: ASSESSMENT_RISK_LIST_POPULATE,
        // The risk number is unique, so every page of this order is stable.
        sort: ["riskNumber:asc"],
        start: page.start,
        limit: page.limit,
      });
    // Phase 20 (D-06): a released assessment's risks as released (a no-op before release, when no baseline exists).
    return releasedRisksOf(strapi, assessmentDocumentId, risks);
  }

  /** Phase 17 (D-26): the Risks of the assessment holding an open AI proposal item (Phase 15's fold). */
  async function openProposalRiskIds(assessmentDocumentId: string): Promise<ReadonlySet<string>> {
    const summary = await openRiskProposalSummary(strapi as never, assessmentDocumentId);
    return new Set(summary.openByRisk.map((entry) => entry.riskId));
  }

  /** One Risk's control implementations read, shared by GET /v1/risks/{id}/control_implementations and the released export. */
  async function readRiskControlImplementations(riskDocumentId: string, page: ReadPage = FIRST_READ_PAGE): Promise<RecordValue[]> {
    const implementations = await (strapi as { documents: (uid: string) => AssessmentDocuments })
      .documents("api::csrm-control-implementation.csrm-control-implementation")
      .findMany({
        filters: { risk: { documentId: { $eq: riskDocumentId } } },
        populate: { control: true, controlOwner: true },
        // A stable order, so the export's pages and the read return the implementations in one order.
        sort: ["id:asc"],
        start: page.start,
        limit: page.limit,
      });
    // Phase 20 (D-06, D-16): a released risk's delivery facts as released.
    return (await releasedControlImplementationsOf(strapi, riskDocumentId, implementations)).map(projectControlImplementationSummary);
  }

  /*
   * BE1-07 (Phase 19 code review): the export reads every page of a read, never its first 1,000 rows alone, so its
   * tables are never silently cut ("never a partial file", D-17). It stops once `ceiling` rows are read: the export's
   * row cap then refuses the file with EXPORT_ROW_LIMIT, so an over-cap assessment is never loaded whole.
   */
  async function readEveryPage(read: (page: ReadPage) => Promise<RecordValue[]>, ceiling: number): Promise<RecordValue[]> {
    const rows: RecordValue[] = [];
    for (let start = 0; rows.length <= ceiling; start += FIRST_READ_PAGE.limit) {
      const found = await read({ start, limit: FIRST_READ_PAGE.limit });
      rows.push(...found);
      if (found.length < FIRST_READ_PAGE.limit) break;
    }
    return rows;
  }

  /*
   * D-21: the released record's export, built from exactly what the three released reads return to its Requestor: the
   * released detail, the released risks read and the control-implementation read of each of those Risks. Phase 16 D-08:
   * a Requestor never reads a withdrawn Risk's implementations (isActiveRisk), so neither actor's file holds them.
   */
  async function releasedExportOf(record: RecordValue, documentId: string) {
    const risks = (await readEveryPage((page) => readAssessmentRisks(documentId, page), EXPORT_ROW_CAP)).filter((risk) => isActiveRisk(risk));
    const controlImplementations = new Map<string, RecordValue[]>();
    let rows = risks.length;
    for (const risk of risks) {
      if (rows > EXPORT_ROW_CAP) break;
      const implementations = await readEveryPage((page) => readRiskControlImplementations(String(risk.documentId), page), EXPORT_ROW_CAP - rows);
      controlImplementations.set(String(risk.documentId), implementations);
      rows += implementations.length;
    }
    // Phase 17.1 (D-51): each released Risk's decision, read from the assessment's own decision rows.
    const decisions = releasedDecisionsByRisk((await loadDecisionRows(strapi as never, documentId)).map(decisionRowFactsOf));
    return releasedAssessmentExportTables({
      detail: projectReleasedAssessmentDetail(record),
      risks: risks.map(projectAssessmentRiskListItem),
      controlImplementations,
      decisions,
    });
  }

  /*
   * Phase 17.1 (UI-D14): the assessments the analyst list's filters[peer]=me matches, read before the list or its export
   * reads its rows (peerApprovalsAskedOf); undefined when the query does not ask for them. A malformed filter is left to
   * the list's own parser, which refuses it.
   */
  async function peerAskedIdsFor(query: unknown, state: unknown): Promise<string[] | undefined> {
    let peer: "me" | undefined;
    try {
      peer = isRecord(query) ? parseAnalystPeerFilter(query) : undefined;
    } catch (error) {
      if (error instanceof AssessmentScopeError) return undefined;
      throw error;
    }
    if (peer !== "me") return undefined;
    return peerApprovalsAskedOf(strapi as never, analystViewerDocumentId(state));
  }

  /*
   * Phase 17.2 (D-16; X-10; 17.2-07): the assessments the analyst list's filters[contestPoints]=open matches, read before
   * the list or its export reads its rows, as peerAskedIdsFor reads peer's; undefined when the query does not ask for
   * them. A malformed filter is left to the list's own parser, which refuses it.
   */
  async function openPointAssessmentIdsFor(query: unknown): Promise<string[] | undefined> {
    let contestPoints: "open" | undefined;
    try {
      contestPoints = isRecord(query) ? parseAnalystListFilters(query).contestPoints : undefined;
    } catch (error) {
      if (error instanceof AssessmentScopeError) return undefined;
      throw error;
    }
    return contestPoints === "open" ? loadOpenContestPointAssessmentIds(strapi) : undefined;
  }

  /*
   * The analyst Risk assessments list (D-02 item 2), each item with its derived stage (Phase 17 D-06) and whether it is
   * ready to release and close (Phase 17.1 UI-D14).
   */
  async function listDocuments(ctx: RecordValue): Promise<{ data: RecordValue[]; meta: RecordValue } | unknown> {
    try {
      const peerAskedIds = await peerAskedIdsFor(ctx.query, ctx.state);
      const openPointAssessmentIds = await openPointAssessmentIdsFor(ctx.query);
      // 20-review BA-04: the division and business unit, matched after trim and case-fold, resolved before the list.
      const scopeSpellings = await loadScopeSpellings(connection(), ctx.query);
      const built = buildAssessmentCollectionQuery(ctx.query, ctx.state, peerAskedIds, openPointAssessmentIds, scopeSpellings);
      const { pagination } = built;
      // Ruling D-2 on S2-U-2: beyond 200 spellings, the list walks its own order instead of binding them.
      const { found, total } = await readAssessmentCollectionPage(documents(), built);
      const riskSummaries = await riskSummariesFor(connection(), found.map((document) => document.id));
      const stages = await assessmentStagesFor(strapi, found);
      const ready = await readyToReleaseAndCloseIds(strapi, found);
      // Phase 17.2 (D-16): each item's open contest points, one paged read for the page.
      const points = await loadContestPointListCounts(strapi, found.map((document) => String(document.documentId)), null);
      return {
        data: found.map((document) => projectAssessmentSummary(document, riskSummaries.get(Number(document.id)), stages.get(Number(document.id)) ?? "not-shared", ready.has(Number(document.id)), points.get(String(document.documentId))?.open ?? 0)),
        meta: { pagination: { ...pagination, pageCount: Math.ceil(total / pagination.pageSize), total } },
      };
    } catch (error) {
      if (error instanceof AssessmentScopeError) return safeError(ctx, error.status, error.message);
      throw error;
    }
  }

  /*
   * Phase 19 (D-04, D-05, D-13): one assessment list's export, whole, through the list's own parser, scope, order and
   * projection (the view), as one file and one log line. The view's scope refusal is a 403; the policy refuses the rest.
   */
  async function exportList<P>(ctx: RecordValue, view: ListExportView<P, AssessmentListExportRow>) {
    try {
      const file = await runListExport({
        view,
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
      if (error instanceof AssessmentScopeError) return safeError(ctx, error.status, error.message);
      throw error;
    }
  }

  async function handle(ctx: RecordValue, retry: boolean) {
    try {
      const input = requestContext(ctx);
      if (!input) return safeError(ctx, 400, "CSRM assessment draft job identifier is invalid.");
      const data = retry
        ? await retryAssessmentDraftJob({ strapi: strapi as never, ...input })
        : await getAssessmentDraftJob({ strapi: strapi as never, ...input });
      if (retry) ctx.status = 202;
      return { data };
    } catch (error) {
      if (error instanceof AssessmentDraftWorkflowError || error instanceof AssessmentDraftRegistryError) {
        // IN-104: a retry the AI data policy refuses names its closed reason, as the enqueue does (D-28); 22-14 (ruling
        // 17): so does a retry the registry refuses (ASSESSMENT_DRAFT_IN_PROGRESS, ASSESSMENT_STARTED).
        return safeError(ctx, error.status, error.message, error.reason);
      }
      throw error;
    }
  }
  return {
    async listAssessments(ctx: RecordValue) {
      return listDocuments(ctx);
    },
    /* GET /api/v1/risk_assessments/export: the analyst Risk assessments list, human Security Analyst only (D-13). */
    async exportAssessments(ctx: RecordValue) {
      let peerAskedIds: string[] | undefined;
      let openPointAssessmentIds: string[] | undefined;
      let scopeSpellings: ScopeSpellings | undefined;
      try {
        peerAskedIds = await peerAskedIdsFor(ctx.query, ctx.state);
        // Phase 17.2 (ruling 21): resolved as the list resolves it, so the export holds exactly the list's rows.
        openPointAssessmentIds = await openPointAssessmentIdsFor(ctx.query);
        // 20-review BA-04: likewise the division and business unit.
        scopeSpellings = await loadScopeSpellings(connection(), ctx.query);
      } catch (error) {
        // The export's own scope check refuses a caller outside the analyst scope, and logs it (D-13).
        if (!(error instanceof AssessmentScopeError)) throw error;
      }
      return exportList(ctx, riskAssessmentsExportView(strapi, { peerAskedIds, openPointAssessmentIds, scopeSpellings }));
    },
    /* GET /api/v1/my_risk_assessments/export: the assessments the caller takes part in, for every person (D-04; Phase 17 D-28). */
    async exportMyAssessments(ctx: RecordValue) {
      return exportList(ctx, myRiskAssessmentsExportView(strapi));
    },
    async statusSummary(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const output: RecordValue[] = [];
        const pageSize = 1_000;
        for (let start = 0;; start += pageSize) {
          const page = await documents().findMany({ populate: { generatedBy: true }, start, limit: pageSize });
          output.push(...page);
          if (page.length < pageSize) break;
        }
        return { data: projectAssessmentStatusSummary(output) };
      } catch (error) {
        if (error instanceof AssessmentScopeError) return safeError(ctx, error.status, error.message);
        throw error;
      }
    },
    async getAssessment(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const documentId = assessmentId(ctx);
        if (!documentId) return safeError(ctx, 400, "CSRM assessment identifier is invalid.");
        if (actor(ctx) === "requestor") {
          // Phase 17 (D-22 to D-25, D-27): the participant projection from the gate on; everyone else, the missing record.
          const viewer = participantViewer(ctx);
          const readable = await findReadableAssessment({ documents: documents(), rounds: rounds(), viewer, documentId, populate: structuredClone(PARTICIPANT_DETAIL_POPULATE), releasedValues: strapi });
          // Plan 17-09 (D-25, D-37): the open or latest round, with the viewer's own response status; 17.1-09 (D-47 as
          // amended): the acceptance round, the review disclosure and the viewer's pending acts.
          return readable
            ? { data: projectParticipantAssessmentDetail(readable, await loadParticipantRoundSummary(strapi as never, documentId, viewer.documentId), {
              facts: await loadAcceptanceReadFacts(strapi as never, documentId),
              viewerId: viewer.documentId,
            // 17.2-07 (D-16): every contest point of the assessment, counted and decided over in the projection.
            }, { points: contestFactPointsOf(await loadContestPointsForAssessment(strapi as never, documentId)) }) }
            : safeError(ctx, 404, "CSRM assessment was not found.");
        }
        assertAnalystAssessmentScope(ctx.state);
        const document = await documents().findOne({ documentId, ...ASSESSMENT_DETAIL_QUERY });
        if (!document) return safeError(ctx, 404, "CSRM assessment was not found.");
        const risks = await loadAnalystAssessmentRiskDetails(strapi as never, documentId);
        const ownerLabels = await loadAnalystAssessmentOwnerLabels(strapi as never, risks);
        const aiLookups = await loadAiProvenanceLookups(strapi as never, { assessment: document, risks });
        // D-29, D-16, D-25 (T-13-54): the AI-inputs signal and the request summary facts, for a human Security Analyst only.
        const humanAnalyst = humanAnalystFact(ctx);
        const requestId = isRecord(document.assessmentRequest) && typeof document.assessmentRequest.documentId === "string" ? document.assessmentRequest.documentId : null;
        const aiInputsChanged = humanAnalyst ? await assessmentAiInputsChanged(strapi as never, document) : null;
        const requestFacts = await loadAnalystRequestSummaryFacts(strapi as unknown as NotesStrapi, requestId, { documentId: identityDocumentId(ctx), humanAnalyst, eligibleHumanAnalyst: humanAnalyst && eligibleHumanAnalystFact(ctx) });
        // 17.1-09 (D-08, D-09, D-40, D-48): the review, both readinesses, the acceptance round and the viewer's allowed
        // actions, each from the operation's own rule; 17.1-10 (D-41; W6): release-and-close readiness, the checklist
        // release and close refuses from, with Phase 17's two round keys.
        const acceptance = await loadAnalystAcceptanceDetail(strapi as never, { assessmentDocumentId: documentId, viewerId: identityDocumentId(ctx), humanAnalyst });
        // Phase 18 (D-05; F-W3): the risk table's mode is the one guard's answer for this analyst. Both round facts and
        // the risks with the actor rules' facts (riskOwner, executiveApprover, withdrawnAt) are attached first, as every
        // loader of the guard attaches them (risk-proposals-read.ts), so the read never fails closed for want of a fact.
        const riskTableMode = assessmentEditability({
          assessment: {
            ...document,
            risks,
            openResponseRound: await loadOpenResponseRound(strapi as never, documentId),
            openAcceptanceRound: await loadOpenAcceptanceRound(strapi as never, documentId),
          },
          actor: { documentId: identityDocumentId(ctx) ?? "" },
        });
        return { data: projectAnalystAssessmentDetail({
          riskTableMode,
          assessment: document,
          risks,
          ownerLabels,
          aiLookups,
          releaseReadiness: acceptance.releaseReadiness,
          aiInputsChanged,
          requestFacts,
          // Plan 17-09 (D-06, D-10, D-13, D-37): the response stage, with who may release and close.
          responseStage: await loadAnalystResponseStage(strapi as never, {
            assessmentDocumentId: documentId,
            viewerId: identityDocumentId(ctx),
            eligibleHumanAnalyst: humanAnalyst && eligibleHumanAnalystFact(ctx),
          }),
          acceptance,
          // 17.2-07 (D-08, D-16, D-19; ruling 16): every contest point, counted and decided over in the projection.
          contest: { points: contestFactPointsOf(await loadContestPointsForAssessment(strapi as never, documentId)), humanAnalyst },
        }) };
      } catch (error) {
        if (error instanceof AssessmentScopeError || error instanceof AssessmentWorkflowError || error instanceof RiskWorkflowError) return safeError(ctx, error.status, error.message, error instanceof AssessmentWorkflowError ? error.reason : undefined);
        throw error;
      }
    },
    async updateAssessment(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = assessmentId(ctx);
        const state = isRecord(ctx.state) ? ctx.state : null;
        const identity = state && isRecord(state.idamboxUser) ? state.idamboxUser : null;
        const request = isRecord(ctx.request) ? ctx.request : null;
        if (!documentId || !identity || typeof identity.documentId !== "string" || !request) {
          return safeError(ctx, 400, "CSRM assessment mutation data is invalid.");
        }
        const document = await updateAssessmentWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          analystDocumentId: identity.documentId,
          // Verifier W-3: only a human Security Analyst's edit moves an AI field out of proposed.
          humanAnalyst: await isHumanSecurityAnalyst(strapi as never, identity, CSRM_ASSESSMENT_OPERATIONS.update),
          body: request.body,
        });
        return { data: projectAssessmentDetail(document) };
      } catch (error) {
        if (error instanceof AssessmentScopeError || error instanceof AssessmentWorkflowError) {
          return safeError(ctx, error.status, error.message, error instanceof AssessmentWorkflowError ? error.reason : undefined);
        }
        throw error;
      }
    },
    /*
     * Phase 17.1 (D-41 to D-44, D-46; 17.1-10): release and close, the existing release operation in place. The policy
     * has required the human-analyst-only grant; the service runs the requestor and assignee rules, its own record and
     * G-11 checks, the round and decision tokens of the body `{ roundNumber, lastDecisionId }` and release-and-close
     * readiness, and answers 200 with the released assessment. RELEASE_NOT_READY names its outstanding assessment keys
     * and waiting risks (ReleaseNotReadyErrorResponse); every other refusal is a review operation's, with its reason.
     */
    async releaseAssessment(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = assessmentId(ctx);
        const analystDocumentId = identityDocumentId(ctx);
        if (!documentId || !analystDocumentId) return safeError(ctx, 400, "CSRM assessment release data is invalid.");
        const released = await releaseAssessmentWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          caller: { documentId: analystDocumentId, humanAnalyst: humanAnalystFact(ctx) },
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        });
        return { data: projectAssessmentDetail(released) };
      } catch (error) {
        if (error instanceof ReleaseNotReadyError) {
          // Phase 17.2 (D-12; record 3's amendment): the open contest points, by number, only when one blocks.
          const details = { reason: error.reason, outstanding: [...error.outstandingKeys], risks: error.risks.map((risk) => ({ ...risk, waitingOn: [...risk.waitingOn] })),
            ...(error.contestPoints.length > 0 ? { contestPoints: error.contestPoints.map((point) => ({ number: point.number })) } : {}) };
          if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, error.message, details);
          ctx.status = 409;
          return { data: null, error: { status: 409, name: "ConflictError", message: error.message, details } };
        }
        return reviewError(ctx, error);
      }
    },
    async decideAiProposals(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const analystDocumentId = identityDocumentId(ctx);
        const request = isRecord(ctx.request) ? ctx.request : null;
        if (!documentId || !analystDocumentId || !request) return safeError(ctx, 400, "Proposal decision data is invalid.");
        return { data: await decideAiProposalsWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, analystDocumentId, humanAnalyst: humanAnalystFact(ctx), body: request.body }) };
      } catch (error) {
        // Phase 22 (22-09; D-18; ruling 12): RISK_TYPE_RETIRED names the retired type the accepted proposal names.
        const retired = riskTypeRetiredDetails(error);
        if (retired) {
          if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, (error as Error).message, retired);
          ctx.status = 409;
          return { data: null, error: { status: 409, name: "ConflictError", message: (error as Error).message, details: retired } };
        }
        if (error instanceof AssessmentScopeError || error instanceof AssessmentWorkflowError) {
          return safeError(ctx, error.status, error.message, error instanceof AssessmentWorkflowError ? error.reason : undefined);
        }
        throw error;
      }
    },
    /*
     * Phase 17 (D-17, D-64): the policy has required the human-analyst-only grant; the handler requires the analyst
     * assessment scope, takes the actor from the resolved IdamBox User and answers every refusal with a safe message and,
     * for a 409, its closed reason.
     */
    async nominateRiskOwners(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM risk owner nomination is invalid.");
        const owners = parseRiskOwnerNomination(isRecord(ctx.request) ? ctx.request.body : undefined);
        return { data: await nominateRiskOwnersWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, actor: { documentId: actorDocumentId }, owners }) };
      } catch (error) {
        // The inner Risk update may refuse with its own RiskWorkflowError (a moved Risk); it is answered the same way.
        if (error instanceof AssessmentScopeError || error instanceof AssessmentWorkflowError || error instanceof RiskWorkflowError) {
          return safeError(ctx, error.status, error.message, error instanceof AssessmentWorkflowError ? error.reason : undefined);
        }
        throw error;
      }
    },
    /*
     * Phase 17.1 (D-15 to D-17, D-59; 17.1-06): "Set one executive approver for every risk that needs one" (22-UI-SPEC
     * amendment 9: the risks the Admin's appetite gives one), one batch. The policy has required the human-analyst-only grant; the handler requires the analyst assessment scope and
     * takes the actor from the resolved IdamBox User; the service runs the request lock, the one editable guard and every
     * item rule. EXECUTIVE_APPROVER_NOT_ELIGIBLE names the Risk and why (ExecutiveApproverRefusalErrorResponse); every
     * other refusal is the safe message and, for a 409, its closed reason.
     */
    async setExecutiveApprovers(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM executive approver naming is invalid.");
        const items = parseExecutiveApproverBatch(isRecord(ctx.request) ? ctx.request.body : undefined);
        return { data: await setExecutiveApproversWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, actor: { documentId: actorDocumentId }, items }) };
      } catch (error) {
        const approverRefusal = executiveApproverRefusalDetails(error);
        if (approverRefusal && error instanceof AssessmentWorkflowError) {
          if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, error.message, approverRefusal);
          ctx.status = 409;
          return { data: null, error: { status: 409, name: "ConflictError", message: error.message, details: approverRefusal } };
        }
        // The inner Risk update may refuse with its own RiskWorkflowError (a moved Risk); it is answered the same way.
        if (error instanceof AssessmentScopeError || error instanceof AssessmentWorkflowError || error instanceof RiskWorkflowError) {
          return safeError(ctx, error.status, error.message, error instanceof AssessmentWorkflowError ? error.reason : undefined);
        }
        throw error;
      }
    },
    /*
     * Phase 17 (D-38 to D-43, D-64): the decisions on the submitted responses, one batch. The policy has required the
     * human-analyst-only grant; the handler requires the analyst assessment scope and takes the actor from the resolved
     * IdamBox User; the service runs the one editable guard and every item rule. Each refusal is a safe message and, for
     * a 409, its closed reason; the inner control implementation and Risk steps answer theirs the same way.
     */
    async decideResponseItems(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM response decision is invalid.");
        const decisions = parseResponseDecisions(isRecord(ctx.request) ? ctx.request.body : undefined);
        return { data: await decideResponseItemsWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, actor: { documentId: actorDocumentId }, decisions }) };
      } catch (error) {
        if (error instanceof AssessmentScopeError || error instanceof AssessmentWorkflowError || error instanceof RiskWorkflowError || error instanceof ControlImplementationWorkflowError) {
          return safeError(ctx, error.status, error.message, error instanceof AssessmentWorkflowError ? error.reason : undefined);
        }
        throw error;
      }
    },
    /*
     * Phase 17.1 (D-05, D-59): "Mark reviewed" and its Undo. The policy has required the human-analyst-only grant; the
     * handler requires the analyst assessment scope and takes the caller from the resolved IdamBox User and the policy's
     * human analyst fact; the service runs the requestor and assignee rules, the one editable guard and readiness.
     */
    async markReviewed(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM assessment review data is invalid.");
        return { data: await markReviewedWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          caller: { documentId: actorDocumentId, humanAnalyst: humanAnalystFact(ctx) },
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        }) };
      } catch (error) {
        return reviewError(ctx, error);
      }
    },
    async undoReview(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM assessment review data is invalid.");
        return { data: await undoReviewWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          caller: { documentId: actorDocumentId, humanAnalyst: humanAnalystFact(ctx) },
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        }) };
      } catch (error) {
        return reviewError(ctx, error);
      }
    },
    /*
     * Phase 17.1 (D-19 to D-22, D-59; 17.1-07): "Submit final assessment". The policy has required the human-analyst-only
     * grant; the service runs the requestor and assignee rules, the one editable guard and submission readiness, and
     * answers 201 with the acceptance round. SUBMISSION_NOT_READY names its outstanding items
     * (AcceptanceReadinessErrorResponse).
     */
    async submitFinalAssessment(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM acceptance round data is invalid.");
        const round = await submitFinalAssessmentWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          caller: { documentId: actorDocumentId, humanAnalyst: humanAnalystFact(ctx) },
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        });
        ctx.status = 201;
        return { data: round };
      } catch (error) {
        return reviewError(ctx, error);
      }
    },
    /*
     * Phase 17.1 (D-22, D-47 as amended, D-59; 17.1-07): the acceptance read, for human Security Analysts and the
     * assessment's participants; the service decides which the caller is, from the fixed analyst read and the record-read
     * check, never from the route's actor. The policy has refused the service identity.
     */
    /*
     * Phase 17.1 (D-26 to D-36, D-59; 17.1-08): "Record decisions", one batch, each item by the person named on its risk.
     * The policy has admitted the caller through the Requestor birthright and refused the service identity; the service
     * reads the caller through the record-read check and the named-person rule. A per-item 409 names its Risk, and for
     * DECISION_NOT_AVAILABLE why (RiskDecisionRefusalErrorResponse); every other refusal is a round operation's.
     */
    async recordRiskDecisions(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const caller = responseCaller(ctx);
        if (!documentId || !caller) return safeError(ctx, 400, "CSRM risk decision data is invalid.");
        const body = isRecord(ctx.request) ? ctx.request.body : undefined;
        return { data: await recordRiskDecisionsWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, caller, body }) };
      } catch (error) {
        const details = riskDecisionRefusalDetails(error);
        if (details && error instanceof Error) {
          if (typeof ctx.conflict === "function") return (ctx.conflict as (message: string, details: unknown) => unknown).call(ctx, error.message, details);
          ctx.status = 409;
          return { data: null, error: { status: 409, name: "ConflictError", message: error.message, details } };
        }
        return roundError(ctx, error);
      }
    },
    async listAcceptanceRounds(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const caller = responseCaller(ctx);
        if (!documentId || !caller) return safeError(ctx, 400, "CSRM acceptance round data is invalid.");
        return { data: await listAcceptanceRoundsWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, caller }) };
      } catch (error) {
        return roundError(ctx, error);
      }
    },
    /* Phase 17.1 (D-25, D-59; 17.1-07): "Recall round {n}", the assigned analyst's, with a reason; 200 with the round. */
    async recallAcceptanceRound(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        const params = isRecord(ctx.params) ? ctx.params : {};
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM acceptance round data is invalid.");
        return { data: await recallAcceptanceRoundWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          roundNumber: params.roundNumber,
          caller: { documentId: actorDocumentId, humanAnalyst: humanAnalystFact(ctx) },
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        }) };
      } catch (error) {
        return reviewError(ctx, error);
      }
    },
    /*
     * Phase 17.2 (D-11, D-19, D-20; 17.2-05): "Send back", a current risk owner's or executive approver's with an open
     * contest point of their own; 200 with the round. The policy has admitted the caller through the Requestor
     * birthright and refused the service identity; the service decides who the caller is in the assessment, from the
     * resolved IdamBox User, never from the route's actor.
     */
    async returnAcceptanceRound(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const caller = responseCaller(ctx);
        const params = isRecord(ctx.params) ? ctx.params : {};
        if (!documentId || !caller) return safeError(ctx, 400, "CSRM acceptance round data is invalid.");
        return { data: await returnAcceptanceRoundWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          roundNumber: params.roundNumber,
          caller,
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        }) };
      } catch (error) {
        return roundError(ctx, error);
      }
    },
    /*
     * Phase 17.2 (D-15, D-19, D-20; 17.2-08): the assessment history, round by round. The policy has admitted the caller
     * (the analyst role or the Requestor birthright) and refused the service identity; the closed query is parsed before
     * any record is read, and the service decides who the caller is in the assessment from the resolved IdamBox User.
     */
    async getHistory(ctx: RecordValue) {
      try {
        const query = parseHistoryQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const caller = responseCaller(ctx);
        if (!documentId || !caller) return safeError(ctx, 404, "CSRM assessment was not found.");
        return { data: await getAssessmentHistoryWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, caller, query }) };
      } catch (error) {
        if (error instanceof HistoryReadError) return safeError(ctx, error.status, error.message);
        throw error;
      }
    },
    /*
     * Phase 17.1 (D-13, D-59): the eligible-colleague read, `q` its only query key. The policy has required the
     * human-analyst-only grant; the read takes the eligible human analyst fact (Phase 13's WR-101: never the Agent role,
     * whatever else is held), as the assignable analysts read does.
     */
    async listPeerApprovers(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM assessment peer approval data is invalid.");
        return { data: await listPeerApproversWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          caller: { documentId: actorDocumentId, humanAnalyst: humanAnalystFact(ctx) && eligibleHumanAnalystFact(ctx) },
          q: parsePeerApproverQuery(ctx.query),
        }) };
      } catch (error) {
        return reviewError(ctx, error);
      }
    },
    /* Phase 17.1 (D-12, D-54, D-59): asking a named colleague, the assigned analyst's; the service runs every rule. */
    async setPeerApprover(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM assessment peer approval data is invalid.");
        return { data: await setPeerApproverWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          caller: { documentId: actorDocumentId, humanAnalyst: humanAnalystFact(ctx) },
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        }) };
      } catch (error) {
        return reviewError(ctx, error);
      }
    },
    /* Phase 17.1 (D-14, D-54, D-55, D-59): the named colleague's approval of the current review. */
    async approveAsPeer(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM assessment peer approval data is invalid.");
        return { data: await approveAsPeerWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          caller: { documentId: actorDocumentId, humanAnalyst: humanAnalystFact(ctx) },
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        }) };
      } catch (error) {
        return reviewError(ctx, error);
      }
    },
    /*
     * Phase 17 (D-09 to D-11, D-64): "Release for response". The policy has required the human-analyst-only grant; the
     * service requires the request's assigned analyst, the one editable guard and release-for-response readiness, and
     * answers 201 with the round. RELEASE_FOR_RESPONSE_NOT_READY carries its outstanding keys
     * (ReleaseForResponseNotReadyErrorResponse).
     */
    async openResponseRound(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM response round data is invalid.");
        const round = await openResponseRoundWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          actor: { documentId: actorDocumentId, humanAnalyst: humanAnalystFact(ctx) },
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        });
        ctx.status = 201;
        return { data: round };
      } catch (error) {
        return roundError(ctx, error);
      }
    },
    /* Phase 17 (D-12, D-64): "Close round {n}", the assigned analyst's, through the same checks; 200 with the round. */
    async closeResponseRound(ctx: RecordValue) {
      try {
        assertAnalystAssessmentScope(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const actorDocumentId = identityDocumentId(ctx);
        const params = isRecord(ctx.params) ? ctx.params : {};
        if (!documentId || !actorDocumentId) return safeError(ctx, 400, "CSRM response round data is invalid.");
        return { data: await closeResponseRoundWorkflow({
          strapi: strapi as never,
          assessmentDocumentId: documentId,
          roundNumber: params.roundNumber,
          actor: { documentId: actorDocumentId, humanAnalyst: humanAnalystFact(ctx) },
          body: isRecord(ctx.request) ? ctx.request.body : undefined,
        }) };
      } catch (error) {
        return roundError(ctx, error);
      }
    },
    /*
     * Phase 17 (D-31 to D-37): the caller's own response, read, saved and submitted. The policy has admitted the caller
     * through the Requestor birthright and refused the service identity; the service reads the caller through the one
     * record-read check and the participation rule, and answers every refusal with a safe message and its closed reason.
     */
    /*
     * Phase 17 (D-36): the rounds read, for human Security Analysts and participants; the service decides which the
     * caller is, from the fixed analyst read and the participation rule, never from the route's actor.
     */
    async listResponseRounds(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const caller = responseCaller(ctx);
        if (!documentId || !caller) return safeError(ctx, 400, "CSRM response data is invalid.");
        return { data: await listResponseRoundsWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, caller }) };
      } catch (error) {
        return responseError(ctx, error);
      }
    },
    async getMyResponse(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const caller = responseCaller(ctx);
        if (!documentId || !caller) return safeError(ctx, 400, "CSRM response data is invalid.");
        return { data: await getMyResponseWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, caller }) };
      } catch (error) {
        return responseError(ctx, error);
      }
    },
    async saveMyResponse(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const caller = responseCaller(ctx);
        if (!documentId || !caller) return safeError(ctx, 400, "CSRM response data is invalid.");
        return { data: await saveMyResponseWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, caller, body: isRecord(ctx.request) ? ctx.request.body : undefined }) };
      } catch (error) {
        return responseError(ctx, error);
      }
    },
    async submitMyResponse(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        const caller = responseCaller(ctx);
        if (!documentId || !caller) return safeError(ctx, 400, "CSRM response data is invalid.");
        return { data: await submitMyResponseWorkflow({ strapi: strapi as never, assessmentDocumentId: documentId, caller, body: isRecord(ctx.request) ? ctx.request.body : undefined }) };
      } catch (error) {
        return responseError(ctx, error);
      }
    },
    /*
     * GET /api/v1/my_risk_assessments (Phase 17 D-28; ASSESS-22 criterion 5): every assessment the viewer takes part in
     * and may read now, for every actor, through the participation repository: the rows and their total from the one
     * participant predicate, each item with the viewer's parts, stage and round.
     */
    async listMyReleasedAssessments(ctx: RecordValue) {
      try {
        const viewer = myRiskAssessmentViewer(ctx.state);
        const { filters, sort, pagination } = parseMyRiskAssessmentFilters(ctx.query, { paged: true });
        const { page, pageSize } = pagination ?? { page: 1, pageSize: 25 };
        const [data, total] = await Promise.all([
          listMyRiskAssessments(strapi, { viewer, filters, sort, start: (page - 1) * pageSize, limit: pageSize }),
          countMyRiskAssessments(strapi, { viewer, filters }),
        ]);
        return { data, meta: { pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total } } };
      } catch (error) {
        if (error instanceof AssessmentScopeError) return safeError(ctx, error.status, error.message);
        throw error;
      }
    },
    async myRatingSummary(ctx: RecordValue) {
      try {
        const viewer = myRiskAssessmentViewer(ctx.state);
        assertClosedAssessmentQuery(ctx.query);
        // Phase 17 (D-28): the viewer's released participations, through the participant predicate and the released half.
        return { data: await myRiskAssessmentRatingSummary(strapi, { viewer }) };
      } catch (error) {
        if (error instanceof AssessmentScopeError) return safeError(ctx, error.status, error.message);
        throw error;
      }
    },
    async listAssessmentRisks(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const documentId = routeId(ctx, "assessmentId");
        if (!documentId) return safeError(ctx, 400, "CSRM assessment identifier is invalid.");
        if (actor(ctx) === "requestor") {
          // Phase 17 (D-22 to D-26): a participant's active Risks from the gate on, each masked while it is being prepared;
          // 17.1-09 (D-26, D-36, D-47 as amended): each with the recommendation and its decision block for the viewer.
          const viewer = participantViewer(ctx);
          const readable = await findReadableAssessment({ documents: documents(), rounds: rounds(), viewer, documentId });
          if (!readable) return safeError(ctx, 404, "CSRM assessment was not found.");
          const preparing = await openProposalRiskIds(documentId);
          const acceptance = { facts: await loadAcceptanceReadFacts(strapi as never, documentId), viewerId: viewer.documentId };
          const released = readable.stage === "released";
          return { data: (await readAssessmentRisks(documentId)).filter((risk) => isActiveRisk(risk)).map((risk) => projectParticipantRiskWithDecision(risk, {
            beingPrepared: isRiskBeingPrepared(risk, preparing), released, acceptance,
          })) };
        }
        assertAnalystAssessmentScope(ctx.state);
        return { data: (await readAssessmentRisks(documentId)).map(projectAssessmentRiskListItem) };
      } catch (error) {
        if (error instanceof AssessmentScopeError) return safeError(ctx, error.status, error.message);
        throw error;
      }
    },
    async listRiskControlImplementations(ctx: RecordValue) {
      try {
        assertClosedAssessmentQuery(ctx.query);
        const riskId = routeId(ctx, "riskId");
        if (!riskId) return safeError(ctx, 400, "CSRM Risk identifier is invalid.");
        const riskDocuments = (strapi as { documents: (uid: string) => AssessmentDocuments }).documents("api::csrm-risk.csrm-risk");
        const risk = await riskDocuments.findOne({ documentId: riskId, populate: { assessment: true } });
        const parentId = risk && isRecord(risk.assessment) && typeof risk.assessment.documentId === "string"
          ? risk.assessment.documentId
          : null;
        if (!risk || !parentId) return safeError(ctx, 404, "CSRM Risk was not found.");
        if (actor(ctx) === "requestor") {
          // Phase 17 (D-22 to D-26): a participant reads an active Risk's controls on a readable assessment; a withdrawn Risk
          // (Phase 16 D-08) or an unreadable assessment is the unknown Risk's 404, and a Risk being prepared lists none.
          const readable = await findReadableAssessment({ documents: documents(), rounds: rounds(), viewer: participantViewer(ctx), documentId: parentId });
          if (!readable || !isActiveRisk(risk)) return safeError(ctx, 404, "CSRM Risk was not found.");
          if (isRiskBeingPrepared(risk, await openProposalRiskIds(parentId))) return { data: [] };
          return { data: await readRiskControlImplementations(riskId) };
        }
        // An analyst still reads a withdrawn Risk's control implementations (read-only history).
        assertAnalystAssessmentScope(ctx.state);
        return { data: await readRiskControlImplementations(riskId) };
      } catch (error) {
        if (error instanceof AssessmentScopeError) return safeError(ctx, error.status, error.message);
        throw error;
      }
    },
    /*
     * Phase 19 (D-03 group 2, D-14 to D-16, D-21; UI-D5): GET /api/v1/risk_assessments/{assessmentId}/export. The
     * released record, read through the one record-read check, as its Summary, Risks and Mitigation controls tables
     * (XLSX) or one of its two record tables (CSV), through the fixed-table pipeline: one file and one log line.
     * - Phase 17 (D-29; T-17-21): a participant reads through the split record-read check. One who may not read the
     *   assessment now (anyone who takes no part in it, or a participant before the gate) gets the missing record's 404,
     *   with no export event: a 404 stays in the request log (D-16, D-18). One who may read it but for whom it is not
     *   released yet is refused for what it is, 409 ASSESSMENT_NOT_RELEASED with one export.refused line; once released,
     *   every participant exports the same tables.
     * - The analyst exports through the analyst read: a missing assessment is its 404; one it can read but that is not
     *   released is 409 ASSESSMENT_NOT_RELEASED with one export.refused line (D-15); a released one is read through the
     *   same check with the analyst viewer, so every reader's file holds the same tables (D-21).
     * The query holds only format, table and timeZone: columns or any other key is a 400 (UI-D5).
     */
    async exportReleasedAssessment(ctx: RecordValue) {
      const now = new Date();
      try {
        const documentId = assessmentId(ctx);
        if (!documentId) return safeError(ctx, 400, "CSRM assessment identifier is invalid.");
        let record: RecordValue | null;
        if (actor(ctx) === "requestor") {
          const viewer = participantViewer(ctx);
          // Readable now, or the missing record's 404; readable and not released falls to ASSESSMENT_NOT_RELEASED below.
          if (!await findReadableAssessment({ documents: documents(), rounds: rounds(), viewer, documentId })) {
            return safeError(ctx, 404, "CSRM assessment was not found.");
          }
          record = await findReadableReleasedAssessment({ documents: documents(), viewer, documentId });
        } else {
          assertAnalystAssessmentScope(ctx.state);
          const viewer: AssessmentViewer = { kind: "analyst" };
          record = await findReadableReleasedAssessment({ documents: documents(), viewer, documentId });
          if (!record && !await documents().findOne({ documentId, fields: ["documentId"] })) {
            return safeError(ctx, 404, "CSRM assessment was not found.");
          }
        }
        const exporter = await resolveExportActor(strapi, ctx.state);
        const log = (strapi as { log: SecurityEventLogger }).log;
        const subject = { kind: "risk-assessment" as const, documentId };
        const query = isRecord(ctx.query) ? ctx.query : null;
        if (!query || Object.keys(query).some((key) => !RELEASED_EXPORT_QUERY_KEYS.includes(key))) {
          logRefusedFixedTableRequest({ viewKey: RELEASED_ASSESSMENT_EXPORT_VIEW, actor: exporter, format: query?.format, now, log, subject });
          throw new ExportQueryError();
        }
        if (!record) {
          logRefusedFixedTableRequest({ viewKey: RELEASED_ASSESSMENT_EXPORT_VIEW, actor: exporter, format: query.format, now, log, subject, reason: "ASSESSMENT_NOT_RELEASED" });
          throw new ExportRefusalError({ reason: "ASSESSMENT_NOT_RELEASED", status: 409, message: "CSRM assessment is not released, so it cannot be exported." });
        }
        const released = await releasedExportOf(record, documentId);
        const file = await runFixedTableExport({
          viewKey: RELEASED_ASSESSMENT_EXPORT_VIEW,
          slug: released.slug,
          heading: released.heading,
          tables: released.tables,
          format: query.format,
          table: query.table,
          timeZone: query.timeZone,
          actor: exporter,
          now,
          log,
          about: released.about,
          subject,
        });
        sendExportFile(ctx as unknown as Parameters<typeof sendExportFile>[0], file);
        return undefined;
      } catch (error) {
        if (sendExportError(ctx as unknown as Parameters<typeof sendExportError>[0], error)) return undefined;
        if (error instanceof AssessmentScopeError) return safeError(ctx, error.status, error.message);
        throw error;
      }
    },
    getDraftJob: (ctx: RecordValue) => handle(ctx, false),
    retryDraftJob: (ctx: RecordValue) => handle(ctx, true),
  };
}

export default factories.createCoreController(UID, assessmentControllerExtension as never);
