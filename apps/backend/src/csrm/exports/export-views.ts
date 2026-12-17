import {
  assertRiskRegisterScope,
  projectRiskRegisterItem,
  type RiskRegisterHydrateRelation,
  type RiskRegisterItem,
  type RiskRegisterRepository,
  type RiskRegisterRowFacts,
} from "../../api/csrm-risk/services/risk-register";
import {
  parseRiskRegisterExportQuery,
  RiskRegisterQueryError,
  type RiskRegisterExportQuery,
  type RiskRegisterFilters,
} from "../../api/csrm-risk/services/risk-register-query";
import {
  AssessmentRequestQueryError,
  parseAnalystReviewExportQuery,
  projectAnalystReviewRequest,
  type AnalystReviewExportQuery,
  type ReviewQueueSort,
} from "../../api/csrm-assessment-request/services/collection-scope";
import type { AssignmentAssessmentFacts } from "../../api/csrm-assessment-request/services/request-assignment-policy";
import {
  applyMyRequestsOrder,
  myRequestsReader,
  MyRequestsQueryError,
  ownRequestorId,
  parseMyRequestsExportQuery,
  projectMyRequest,
  type MyRequestsQuery,
  type MyRequestsReader,
} from "../../api/csrm-assessment-request/services/my-requests";
import { loadLifecycleRoundFacts, roundFactsOf, type LifecycleRoundFacts } from "../../api/csrm-assessment-request/services/request-lifecycle";
import { createReviewQueueRepository, MAX_REVIEW_QUEUE_HYDRATION } from "../../api/csrm-assessment-request/services/review-queue-repository";
import {
  buildQuestionnaireExportQuery,
  projectQuestionnaire,
  projectQuestionnaireCollection,
  QUESTIONNAIRE_SUMMARY_PAGE_SIZE,
  QuestionnaireQueryError,
  type QuestionnaireExportQuery,
} from "../../api/csrm-questionnaire/services/questionnaire-scope";
import { AlertQueryError, parseAlertExportQuery, type AlertExportQuery } from "../../api/csrm-analyst-insight/services/alert-query";
import { createAlertRepository, projectAlertRow, type AlertItem } from "../../api/csrm-analyst-insight/services/alert-repository";
import { AnalystInsightError, assertAnalystInsightScope } from "../../api/csrm-analyst-insight/services/insight-scope";
import { ALERT_KINDS } from "../insights/alert-rules";
import { ALERT_PAGE_SIZES } from "../insights/insight-constants";
import { activeQuestionnaireGenerationRequestIds } from "../../api/csrm-questionnaire/services/questionnaire-generation-workflow";
import {
  AssessmentScopeError,
  assertAnalystAssessmentScope,
  buildAssessmentExportQuery,
  projectAssessmentSummary,
  requestInScope,
  walkScopedAssessmentIds,
  type AssessmentExportQuery,
  type AssessmentRiskSummary,
  type ScopeSpellings,
} from "../../api/csrm-assessment/services/assessment-scope";
import {
  assessmentStagesFor,
  countMyRiskAssessments,
  listMyRiskAssessments,
  myRiskAssessmentViewer,
  parseMyRiskAssessmentFilters,
  readyToReleaseAndCloseIds,
  riskSummariesFor,
  selectMyRiskAssessmentIds,
  type MyRiskAssessmentQuery,
  type MyRiskAssessmentViewer,
} from "../../api/csrm-assessment/services/assessment-participation-repository";
import type { AssessmentStage, ParticipantPart } from "../assessment-participation";
import { isActiveRisk } from "../active-risk";
import type { AdministrationKind } from "../../api/csrm-administration/services/administration-config";
import {
  AdministrationValidationError,
  parseAdministrationExportQuery,
  projectAdministrationRecord,
  type AdministrationExportQuery,
  type AdministrationQuery,
} from "../../api/csrm-administration/services/administration-query";
import { createStrapiAdministrationRepository } from "../../api/csrm-administration/services/administration-repository";
import { assertAdministrationScope } from "../../api/csrm-administration/services/administration-workflow";
import { ExportForbiddenError, ExportQueryError } from "./export-errors";
import { exportLabel, exportViewColumns, exportViewMeta, type ExportColumn } from "./export-vocabulary";
import { EXPORT_ROW_CAP } from "./run-export";
import { listMyRisks, parseMyRisksQuery, type MyRisksQuery } from "../treatment/my-risks-repository";
import { CHANGE_LOG_EXTRACTORS, ROLE_HOLDERS_EXTRACTORS } from "../../api/csrm-configuration-change/services/access-review";

/*
 * The export view registry (19-04; D-05, D-36). A view is a thin adapter over its list: the list's own scope check,
 * export parser, repository and projection. The pipeline (run-export.ts) never reads a record itself, so an export
 * holds exactly the rows the list would page through, and a later phase adds a view here rather than a new pipeline.
 */

/** One cell's value before the vocabulary types it: text, a number, a flag, or null for an empty cell. */
export type ExportCellValue = string | number | boolean | null;

/** What the About sheet says about the query (19-UI-SPEC §3.3): the list's own chip labels. */
export type ExportQueryDescription = {
  readonly search: string | null;
  readonly filters: readonly { readonly label: string; readonly value: string }[];
  readonly sort: { readonly label: string; readonly direction: "ascending" | "descending" } | null;
};

/** What the log records about the query (D-18): the closed, parsed values, never the raw query string. */
export type ExportAuditQuery = {
  readonly filters: Readonly<Record<string, string | readonly string[]>>;
  readonly search: string | null;
  readonly sort: string | null;
};

type Document = Record<string, unknown>;

/**
 * A list view an export can run. `P` is the list's parsed export query; `R` the projected row the extractors read.
 * Every method that reaches the list's repository takes the pipeline's one UTC `today` (G-16).
 */
export type ListExportView<P, R> = {
  readonly key: string;
  readonly slug: string;
  readonly heading: string;
  /** The list's own scope check; its refusal (403) is a policy denial, never an export event. */
  assertScope(state: unknown): void;
  /** The list's export parser: its filters and sort, never a page. A refusal is an ExportQueryError. */
  parseExportQuery(query: Readonly<Record<string, unknown>>, state: unknown): P;
  auditQuery(parsed: P): ExportAuditQuery;
  describe(parsed: P): Promise<ExportQueryDescription>;
  count(parsed: P, today: string): Promise<number>;
  selectIds(parsed: P, limit: number, today: string): Promise<readonly string[]>;
  /**
   * The documents of `ids`, in the order of `ids`, with only the relations the chosen columns read, as at the pipeline's
   * one `today` (a view whose hydration reads the date, as the review queue's time in stage does, counts to it; LW-05).
   */
  hydrate(ids: readonly string[], columns: readonly ExportColumn[], today?: string): Promise<readonly Document[]>;
  project(document: Document, today: string): R;
  readonly extractors: Readonly<Record<string, (row: R) => ExportCellValue>>;
  /**
   * A cap below EXPORT_ROW_CAP that this view counts against (BE1-09's questionnaire view, lowered only by its test
   * bounds). The pipeline takes the lower of the two, so a view can never raise the cap.
   */
  readonly rowCap?: number;
};

/** A register row: the list's own projection, and the hydrated document for the columns the list does not show. */
export type RiskRegisterExportRow = { readonly item: RiskRegisterItem; readonly document: Document };

function isRecord(value: unknown): value is Document {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The hydrated documents in the order of `ids` (BE1-10, Phase 19 code review): every view's one rule for a row that
 * disappears between selecting the ids and hydrating them. As the lists show it ("a record removed between the two
 * reads is not shown"), the row is left out, and the file, its row count and its log line count what was written.
 */
export function inIdOrder<T extends { readonly documentId?: unknown }>(ids: readonly string[], documents: readonly T[]): T[] {
  const byId = new Map(documents.map((document) => [document.documentId, document]));
  return ids.flatMap((id) => {
    const document = byId.get(id);
    return document ? [document] : [];
  });
}

function textOf(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function relationText(value: unknown, field: string): string | null {
  return isRecord(value) ? textOf(value[field]) : null;
}

/** The register's State column (Phase 16 D-08): withdrawn when the Risk is not active, else closed by its closure date. */
function riskStateOf(document: Document): "open" | "closed" | "withdrawn" {
  if (!isActiveRisk(document)) return "withdrawn";
  return document.closureDate ? "closed" : "open";
}

function requestOf(document: Document): Document | null {
  const assessment = document.assessment;
  return isRecord(assessment) && isRecord(assessment.assessmentRequest) ? assessment.assessmentRequest : null;
}

/** The register's extractors, one per vocabulary column. The due state is the projection's, never recomputed (G-16). */
const RISK_REGISTER_EXTRACTORS: Readonly<Record<string, (row: RiskRegisterExportRow) => ExportCellValue>> = Object.freeze({
  riskNumber: ({ item }) => item.riskNumber,
  riskStatement: ({ item }) => item.riskStatement,
  inherentRating: ({ item }) => item.inherentRating,
  residualRating: ({ item }) => item.residualRating,
  treatmentStatus: ({ item }) => item.treatmentStatus,
  treatmentOwner: ({ item }) => item.treatmentOwner?.displayName ?? null,
  targetDate: ({ item }) => item.targetDate,
  assessment: ({ item }) => item.assessment.assessmentNumber,
  stage: ({ item }) => item.stage,
  accepted: ({ item }) => item.accepted,
  treatmentDueState: ({ item }) => item.treatmentDueState,
  requestTitle: ({ item }) => item.assessment.title,
  assessmentType: ({ document }) => textOf(requestOf(document)?.assessmentType),
  riskOwner: ({ document }) => relationText(document.riskOwner, "displayName"),
  riskType: ({ document }) => relationText(document.riskType, "name"),
  treatmentAction: ({ item }) => item.treatmentAction,
  treatmentPlan: ({ document }) => textOf(document.treatmentPlan),
  informationSystem: ({ document }) => relationText(document.informationSystemImpacted, "name"),
  informationAsset: ({ document }) => relationText(document.informationAssetImpacted, "name"),
  treatmentResolveDate: ({ document }) => textOf(document.treatmentResolveDate),
  riskState: ({ document }) => riskStateOf(document),
  // Phase 20 (20-10; F-B8; 20-UI-SPEC §6.1): hidden by default; each reads the register row.
  division: ({ item }) => item.division,
  businessUnit: ({ item }) => item.businessUnit,
  treatmentProgress: ({ item }) => item.treatmentProgress,
  resolveDate: ({ item }) => item.resolveDate,
  reviewBy: ({ item }) => item.decisionReview?.date ?? null,
  closedOn: ({ item }) => item.closedOn,
  decidedBy: ({ item }) => item.decision?.decidedBy.displayName ?? null,
  // Phase 20 (20-16; pilot amendment 10): the standing decision's authority, and the review states §1 words; a confirmed
  // review, one not yet due and a risk with no standing decision write an empty cell.
  authority: ({ item }) => item.decision?.authority ?? null,
  decisionReview: ({ item }) => {
    const state = item.decisionReview?.state;
    return state !== undefined && DECISION_REVIEW_EXPORT_STATES.has(state) ? state : null;
  },
});

/** The decision review states the export words (pilot amendment 10); every other state writes an empty cell. */
const DECISION_REVIEW_EXPORT_STATES: ReadonlySet<string> = new Set(["due-soon", "due", "overdue", "not-confirmed", "reviewer-missing"]);

/** The columns that read the page's decision facts (RiskRegisterRowFacts), hydrated only when one is chosen. */
const RISK_REGISTER_ROW_FACT_COLUMNS: ReadonlySet<string> = new Set(["reviewBy", "decidedBy", "authority", "decisionReview"]);
/** Where hydrate leaves a document's decision facts for project; never a stored field. */
const ROW_FACTS = Symbol("riskRegisterRowFacts");

/** The relation each column reads beyond the list's own hydrate. */
const RISK_REGISTER_COLUMN_RELATIONS: Readonly<Record<string, RiskRegisterHydrateRelation>> = Object.freeze({
  riskOwner: "riskOwner",
  riskType: "riskType",
  informationSystem: "informationSystemImpacted",
  informationAsset: "informationAssetImpacted",
});

/** The register's filter chip words (features/risks/risk-register.tsx), for the values no label family holds. */
const RATING_NONE = "Not rated";
const NOT_PROVIDED = "Not provided";
/** The empty assessment type's word on the page's chips and the export's filter line (20-UI-SPEC §6.1; BT-17). */
const NOT_SET = "Not set";
const MITIGATION_STATUS_LABELS: Readonly<Record<string, string>> = Object.freeze({
  none: "No mitigation controls",
  any: "Any mitigation control",
  "not-provided": NOT_PROVIDED,
});
/** Phase 20 (D-17, D-23): the decision review filter's words. */
const DECISION_REVIEW_FILTER_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "due-soon": "Due soon",
  overdue: "Overdue",
  "not-confirmed": "Not confirmed",
  "reviewer-missing": "Reviewer missing",
  // Phase 21 (21-12; ruling 17; 21-UI-SPEC pilot amendment item 1): the acceptances that stand.
  confirmed: "Confirmed",
});

/** Phase 21 (21-12): a position filter's chip value: the served label, or Not on the scale. */
function positionLabel(value: string | undefined): string | undefined {
  return value === undefined ? undefined : value === "not-on-scale" ? "Not on the scale" : value;
}

function ratingLabel(value: string): string {
  return value === "none" ? RATING_NONE : value;
}

/** The register's chips, in the order the list shows them (search apart). */
function registerFilters(filters: RiskRegisterFilters, selected: Record<string, { documentId: string; label: string }>): ExportQueryDescription["filters"] {
  const named = (key: "riskOwner" | "treatmentOwner" | "assessment" | "system" | "asset") => {
    const value = filters[key];
    return value === undefined ? undefined : selected[key]?.documentId === value ? selected[key].label : value;
  };
  const chips: Array<[string, string | undefined]> = [
    ["Treatment status", filters.treatmentStatus === undefined ? undefined : filters.treatmentStatus === "none" ? NOT_PROVIDED : exportLabel("treatmentStatus", filters.treatmentStatus)],
    ["Inherent rating", filters.inherentRating && ratingLabel(filters.inherentRating)],
    ["Residual rating", filters.residualRating && ratingLabel(filters.residualRating)],
    // Phase 21 (21-12; ruling 12): the positions, a served label or Not on the scale, and the recorded exemption.
    ["Inherent likelihood", positionLabel(filters.inherentLikelihood)],
    ["Inherent consequence", positionLabel(filters.inherentConsequence)],
    ["Residual likelihood", positionLabel(filters.residualLikelihood)],
    ["Residual consequence", positionLabel(filters.residualConsequence)],
    ["Exception", filters.exception && "With an exception"],
    ["Risk owner", named("riskOwner")],
    ["Treatment owner", named("treatmentOwner")],
    ["Related assessment", named("assessment")],
    ["Impacted system", named("system")],
    ["Impacted system", filters.impactedSystem && "None"],
    ["Impacted asset", named("asset")],
    ["Mitigation-control status", filters.mitigationStatus && (MITIGATION_STATUS_LABELS[filters.mitigationStatus] ?? filters.mitigationStatus)],
    ["Risk state", filters.state && exportLabel("riskState", filters.state)],
    ["Stage", filters.stage && exportLabel("riskStage", filters.stage)],
    ["Treatment action", filters.treatmentAction === "none" ? "None" : filters.treatmentAction],
    // 20-review BT-17, WA-06 (20-UI-SPEC §6.1, §6.2, §10): an unset type reads as the page's chip, "Not set".
    ["Assessment type", filters.assessmentType === "none" ? NOT_SET : filters.assessmentType],
    ["Division", filters.division],
    ["Business unit", filters.businessUnit],
    ["Control", filters.control],
    ["Risk Type", filters.riskType],
    ["Progress", filters.progress],
    ["Decision review", filters.decisionReview && DECISION_REVIEW_FILTER_LABELS[filters.decisionReview]],
    ["Due state", filters.dueState && exportLabel("treatmentDueState", filters.dueState)],
    ["Mitigation-control effectiveness", filters.mitigationEffectiveness && (filters.mitigationEffectiveness === "none" ? NOT_PROVIDED : filters.mitigationEffectiveness)],
    ["Target date from", filters.targetDateFrom],
    ["Target date to", filters.targetDateTo],
  ];
  return chips.filter((chip): chip is [string, string] => chip[1] !== undefined).map(([label, value]) => ({ label, value }));
}

/**
 * The Risk register's export view (D-05; Phase 16 D-08, D-13, D-14). It reads Risks only through the register's own
 * repository, so the export runs the register's one ruled base query: active Risks by default, and the withdrawn
 * Risks alone for the explicit `state=withdrawn`. No module here queries the Risk table itself.
 */
export function riskRegisterExportView(repository: RiskRegisterRepository): ListExportView<RiskRegisterExportQuery, RiskRegisterExportRow> {
  const meta = exportViewMeta("risk-register");
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope: (state) => assertRiskRegisterScope(state),
    parseExportQuery(query, state) {
      assertRiskRegisterScope(state);
      try {
        return parseRiskRegisterExportQuery(query);
      } catch (error) {
        if (error instanceof RiskRegisterQueryError) throw new ExportQueryError();
        throw error;
      }
    },
    auditQuery({ filters, sort }) {
      const { q, ...rest } = filters;
      const audited: Record<string, string> = {};
      for (const [key, value] of Object.entries(rest)) if (typeof value === "string") audited[key] = value;
      return { filters: audited, search: q ?? null, sort: `${sort.field}:${sort.direction}` };
    },
    async describe({ filters, sort }) {
      const selected = (await repository.selectedLabels?.(filters)) ?? {};
      const sortColumn = meta.columns.find((column) => column.key === sort.field);
      return {
        search: filters.q ?? null,
        filters: registerFilters(filters, selected),
        sort: sortColumn ? { label: sortColumn.label, direction: sort.direction === "asc" ? "ascending" : "descending" } : null,
      };
    },
    count: ({ filters }, today) => repository.count(filters, today),
    selectIds: ({ filters, sort }, limit, today) => repository.selectPage({ filters, sort, offset: 0, limit, today }),
    async hydrate(ids, columns) {
      const relations = columns.flatMap((column) => {
        const relation = RISK_REGISTER_COLUMN_RELATIONS[column.key];
        return relation ? [relation] : [];
      });
      const documents = inIdOrder(ids, await repository.hydrate(ids, { relations }));
      if (repository.rowFacts && columns.some((column) => RISK_REGISTER_ROW_FACT_COLUMNS.has(column.key))) {
        const facts = await repository.rowFacts(ids);
        for (const document of documents) (document as Record<PropertyKey, unknown>)[ROW_FACTS] = facts.get(document.documentId as string);
      }
      return documents;
    },
    project: (document, today) => ({
      item: projectRiskRegisterItem(document, today, (document as Record<PropertyKey, unknown>)[ROW_FACTS] as RiskRegisterRowFacts | undefined),
      document,
    }),
    extractors: RISK_REGISTER_EXTRACTORS,
  };
}

/** A text value, or null for an absent or empty one. */
function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

type SortKey = { readonly field: string; readonly direction: "asc" | "desc" };

/** The sort the log records: each closed `field:direction`, joined in order. */
function sortText(sort: readonly SortKey[]): string {
  return sort.map(({ field, direction }) => `${field}:${direction}`).join(",");
}

/** The About sheet's Sorted by: the first sort key's column label. */
function sortDescription(sort: SortKey | undefined, labels: Readonly<Record<string, string>>): ExportQueryDescription["sort"] {
  const label = sort ? labels[sort.field] : undefined;
  return sort && label ? { label, direction: sort.direction === "asc" ? "ascending" : "descending" } : null;
}

/** Chips in the list's order, the absent ones dropped. */
function chipsOf(chips: ReadonlyArray<readonly [string, string | undefined]>): ExportQueryDescription["filters"] {
  return chips.filter((chip): chip is readonly [string, string] => chip[1] !== undefined).map(([label, value]) => ({ label, value }));
}

/** A queue or My requests item: the list's own projection, as the extractors read it. */
export type RequestListExportRow = Readonly<Record<string, unknown>>;

/** The display name of a projected person (`{ documentId, displayName }`), or null for nobody. */
function personName(value: unknown): string | null {
  return isRecord(value) ? textOrNull(value.displayName) : null;
}

/** The Requests extractors, one per vocabulary column, each from the queue's own projection (D-05, D-07). */
const REQUESTS_EXTRACTORS: Readonly<Record<string, (row: RequestListExportRow) => ExportCellValue>> = Object.freeze({
  requestNumber: (row) => textOrNull(row.requestNumber),
  title: (row) => textOrNull(row.title),
  requestor: (row) => textOrNull(row.requestorName),
  assessmentType: (row) => textOrNull(row.assessmentType),
  businessCriticality: (row) => textOrNull(row.businessCriticality),
  status: (row) => textOrNull(row.requestStatus),
  // Phase 13 (D-13): who holds the request, by display name; an unassigned request is an empty cell.
  assignee: (row) => personName(row.assignee),
  dueDate: (row) => textOrNull(row.dueDate),
  ageDays: (row) => (typeof row.daysSinceSubmission === "number" ? row.daysSinceSubmission : null),
  submittedAt: (row) => textOrNull(row.submittedDate),
});

/** The queue's chip words (features/assessments/assessment-list.tsx), for the About sheet. */
const REVIEW_QUEUE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "requires-attention": "Requires attention",
  // Phase 17 D-08 (UI-D15): the queue now holds requests waiting on risk owners too.
  "awaiting-requestor": "Awaiting the business",
  "generation-in-progress": "Generation in progress",
  open: "All open",
  released: "Released",
  all: "All requests",
});
const REVIEW_ASSIGNEE_LABELS: Readonly<Record<string, string>> = Object.freeze({ me: "Me", unassigned: "Not picked up" });
/** The queue's sort fields as the Requests columns name them. */
const REQUESTS_SORT_LABELS: Readonly<Record<ReviewQueueSort["field"], string>> = Object.freeze({
  dueDate: "Due date",
  submittedDate: "Submitted",
  requestNumber: "Request",
  title: "Title",
  requestStatus: "Status",
  updatedAt: "Updated",
  // Phase 21 (21-07; D-12): the queue's In stage column's header.
  inStage: "In stage",
});

/** No export column reads unread notes or the pick-up offer, so the queue's projection is given neither. */
const NO_UNREAD_NOTES: ReadonlyMap<string, number> = new Map();
/* The export offers no assignment action (NO_VIEWER), so it reads no assessment ownership facts. */
const NO_OWNERSHIP_FACTS: ReadonlyMap<string, AssignmentAssessmentFacts> = new Map();
const NO_VIEWER = Object.freeze({ documentId: "", humanAnalyst: false, eligibleHumanAnalyst: false });

/**
 * The analyst review queue's export view (19-07; D-04, D-05, D-07). It runs the queue's own parser (the export variant,
 * which refuses a page), the queue's one database definition (review-queue-repository.ts) and its projection, so the
 * file holds exactly the rows the queue pages through, in its order, Phase 13's assignee and notes filters included.
 * The active questionnaire generation snapshot is read once per export, so the count and the ids agree. It reads no
 * Risk, and a request's notes are never a column.
 */
export function requestsExportView(strapi: unknown): ListExportView<AnalystReviewExportQuery, RequestListExportRow> {
  const meta = exportViewMeta("requests");
  const repository = createReviewQueueRepository(strapi);
  let activeSnapshot: Promise<readonly string[]> | null = null;
  // As the list reads it: only the two queues that read active questionnaire generation take the active jobs' snapshot.
  const activeIds = async (bucket: string): Promise<readonly string[]> => {
    if (bucket !== "generation-in-progress" && bucket !== "requires-attention") return [];
    activeSnapshot ??= activeQuestionnaireGenerationRequestIds(strapi as never);
    return activeSnapshot;
  };
  const assertScope = (state: unknown): void => {
    const facts = isRecord(state) && isRecord(state.csrmAuthorization) ? state.csrmAuthorization : null;
    if (facts?.assessmentReviewCollectionScope !== "all") throw new ExportForbiddenError();
  };
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope,
    parseExportQuery(query, state) {
      assertScope(state);
      try {
        return parseAnalystReviewExportQuery(query, state);
      } catch (error) {
        if (error instanceof AssessmentRequestQueryError) throw new ExportQueryError();
        throw error;
      }
    },
    auditQuery({ filters, sort }) {
      const { q, bucket, ...rest } = filters;
      const audited: Record<string, string> = { queue: bucket };
      for (const [key, value] of Object.entries(rest)) if (typeof value === "string") audited[key] = value;
      return { filters: audited, search: q ?? null, sort: sortText(sort) };
    },
    async describe({ filters, sort }) {
      return {
        search: filters.q ?? null,
        filters: chipsOf([
          ["Queue", REVIEW_QUEUE_LABELS[filters.bucket] ?? filters.bucket],
          ["Status", filters.requestStatus && exportLabel("requestStatus", filters.requestStatus)],
          ["Assigned to", filters.assignee && REVIEW_ASSIGNEE_LABELS[filters.assignee]],
          ["Notes", filters.notes && "New notes"],
          // Phase 21 (21-07; ruling 12; F-W8): the list's Stage and Time in stage chips, by the vocabulary's words.
          ["Stage", filters.stage && exportLabel("requestStage", filters.stage)],
          ["Time in stage", filters.ageBand && exportLabel("ageBand", filters.ageBand)],
          ["Title", filters.title],
          ["Request", filters.requestNumber],
          ["Due date", filters.dueDate],
          ["Assessment type", filters.assessmentType === "none" ? NOT_SET : filters.assessmentType],
          ["Division", filters.division],
          ["Business unit", filters.businessUnit],
          ["Information system", filters.informationSystem],
          ["Information asset", filters.informationAsset],
        ]),
        sort: sortDescription(sort[0], REQUESTS_SORT_LABELS),
      };
    },
    // Phase 21 (21-07; D-12): the stage and age band filters and the inStage order count to the pipeline's one today.
    async count({ read }, today) {
      return read.kind === "outside-queue" ? 0 : repository.count(read, await activeIds(read.bucket), today);
    },
    async selectIds({ read }, limit, today) {
      if (read.kind === "outside-queue") return [];
      return repository.selectPage({ ...read, pagination: { page: 1, pageSize: limit } }, await activeIds(read.bucket), today);
    },
    async hydrate(ids, _columns, today) {
      // The queue's own hydration (people as a documentId and a display name alone), in the batches it allows, each row's
      // time in stage counted to the pipeline's one today (LW-05).
      const documents: Document[] = [];
      for (let start = 0; start < ids.length; start += MAX_REVIEW_QUEUE_HYDRATION) {
        documents.push(...await repository.hydrate(ids.slice(start, start + MAX_REVIEW_QUEUE_HYDRATION), today));
      }
      return documents;
    },
    project: (document, today) => projectAnalystReviewRequest(document, today, NO_VIEWER, NO_UNREAD_NOTES, NO_OWNERSHIP_FACTS),
    extractors: REQUESTS_EXTRACTORS,
  };
}

/** The My requests extractors, one per vocabulary column, each from the list's own projection (D-05, D-06, D-07). */
const MY_REQUESTS_EXTRACTORS: Readonly<Record<string, (row: RequestListExportRow) => ExportCellValue>> = Object.freeze({
  requestNumber: (row) => textOrNull(row.requestNumber),
  title: (row) => textOrNull(row.title),
  status: (row) => textOrNull(row.requestStatus),
  // The Security Analyst who holds the request, by display name alone (D-17); nobody is an empty cell.
  assignee: (row) => personName(row.assignee),
  // The server's own next-step sentence for the Requestor, never recomputed.
  nextStep: (row) => (isRecord(row.nextAction) ? textOrNull(row.nextAction.summary) : null),
  dueDate: (row) => textOrNull(row.dueDate),
  updatedAt: (row) => textOrNull(row.updatedAt),
  // D-20: who holds the request, worded by the requestHolder family.
  holder: (row) => textOrNull(row.holder),
});

/** My requests' sort fields as its columns name them. */
const MY_REQUESTS_SORT_LABELS: Readonly<Record<string, string>> = Object.freeze({
  updatedAt: "Updated",
  dueDate: "Due date",
  requestNumber: "Request ID",
  title: "Title",
});

/**
 * My requests' parsed export query, the owner the policy decided (never a query value; T-19-23) and the list's own
 * owner-bound reader for that query.
 */
export type MyRequestsExportQuery = { readonly query: MyRequestsQuery; readonly requestorId: number; readonly reader: MyRequestsReader };

/**
 * The My requests export view (19-07; D-04, D-06, D-16). Every person, a Security Analyst included, exports only the
 * requests they raised: the owner is the numeric user id the policy resolved (`requireRequestCollectionScope`), and
 * the rows come through the list's own parser, owner-bound reader, order and projection, read from the Requestor's
 * side. It reads no Risk, and a request's notes are never a column.
 */
export function myRequestsExportView(strapi: unknown): ListExportView<MyRequestsExportQuery, RequestListExportRow> {
  const meta = exportViewMeta("my-requests");
  const owner = (state: unknown): number => {
    const requestorId = ownRequestorId(state);
    if (requestorId === null) throw new ExportForbiddenError();
    return requestorId;
  };
  // The pipeline parses once, before it counts, reads ids or hydrates; hydration reads through the same owner-bound reader.
  let parsedReader: MyRequestsReader | null = null;
  // Each hydrated batch's response rounds, read beside it (Phase 17 D-07, D-08), so the holder and next step follow the round.
  const roundFacts = new Map<string, LifecycleRoundFacts>();
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope: (state) => { owner(state); },
    parseExportQuery(query, state) {
      const requestorId = owner(state);
      let parsed: MyRequestsQuery;
      try {
        parsed = parseMyRequestsExportQuery(query);
      } catch (error) {
        if (error instanceof MyRequestsQueryError) throw new ExportQueryError();
        throw error;
      }
      parsedReader = myRequestsReader(strapi, requestorId, parsed);
      return { query: parsed, requestorId, reader: parsedReader };
    },
    auditQuery({ query }) {
      const filters: Record<string, string> = {};
      if (query.status !== undefined) filters.status = query.status;
      if (query.holder !== undefined) filters.holder = query.holder;
      if (query.notes !== undefined) filters.notes = query.notes;
      return { filters, search: query.q ?? null, sort: sortText([query.sort]) };
    },
    async describe({ query }) {
      return {
        search: query.q ?? null,
        filters: chipsOf([
          ["Status", query.status && exportLabel("requestStatus", query.status)],
          ["Show", query.holder && exportLabel("requestHolder", query.holder)],
          ["Notes", query.notes && "New notes"],
        ]),
        sort: sortDescription(query.sort, MY_REQUESTS_SORT_LABELS),
      };
    },
    async count({ reader }) {
      const row = await reader.selected().countDistinct({ total: "r.id" }).first() as Document | undefined;
      // PostgreSQL returns COUNT as a string.
      return Number(row?.total ?? 0);
    },
    async selectIds({ reader, query }, limit) {
      const ids = reader.selected().select("r.document_id");
      applyMyRequestsOrder(ids, query.sort);
      const rows = await ids.limit(limit) as Document[];
      return rows.map((row) => row.document_id).filter((documentId): documentId is string => typeof documentId === "string");
    },
    async hydrate(ids) {
      if (!parsedReader) throw new TypeError("CSRM My requests export hydrated before its query was parsed.");
      const documents = await parsedReader.hydrate(ids);
      for (const [requestId, facts] of await loadLifecycleRoundFacts(strapi, ids)) roundFacts.set(requestId, facts);
      return documents;
    },
    project: (document, today) => projectMyRequest(document, today, roundFactsOf(roundFacts, document.documentId)),
    extractors: MY_REQUESTS_EXTRACTORS,
  };
}

/** A questionnaire list item: the list's own projection (projectQuestionnaire), as the extractors read it. */
export type QuestionnaireListExportRow = Readonly<Record<string, unknown>>;

/** The questionnaire's Status as every surface shows it: Analyst review until it is released, then its served state. */
function questionnaireStatus(row: QuestionnaireListExportRow): string | null {
  if (row.release === null) return "analyst-review";
  return textOrNull(row.state);
}

/** The Questionnaires extractors, one per vocabulary column, each from the list's own projection (D-05, D-07). */
const QUESTIONNAIRES_EXTRACTORS: Readonly<Record<string, (row: QuestionnaireListExportRow) => ExportCellValue>> = Object.freeze({
  questionnaireNumber: (row) => textOrNull(row.questionnaireNumber),
  title: (row) => textOrNull(row.title),
  // The related request by its number; a questionnaire without one is an empty cell.
  assessmentRequest: (row) => (isRecord(row.assessmentRequest) && row.assessmentRequest.availability === "available" ? textOrNull(row.assessmentRequest.requestNumber) : null),
  status: (row) => questionnaireStatus(row),
});

/** The My questionnaires extractors: the Questionnaires columns plus Progress, as the list writes it. */
const MY_QUESTIONNAIRES_EXTRACTORS: Readonly<Record<string, (row: QuestionnaireListExportRow) => ExportCellValue>> = Object.freeze({
  ...QUESTIONNAIRES_EXTRACTORS,
  progress: (row) => {
    const progress = isRecord(row.progress) ? row.progress : null;
    return progress && typeof progress.answered === "number" && typeof progress.total === "number" ? `${progress.answered} of ${progress.total} answered` : null;
  },
});

/** The questionnaire lists' sort fields as their columns name them. */
const QUESTIONNAIRE_SORT_LABELS: Readonly<Record<string, string>> = Object.freeze({
  updatedAt: "Updated",
  questionnaireNumber: "Questionnaire ID",
  title: "Title",
  state: "Status",
});

const QUESTIONNAIRE_UID = "api::csrm-questionnaire.csrm-questionnaire";

type QuestionnaireDocuments = {
  count: (query: Document) => Promise<number>;
  findMany: (query: Document) => Promise<Document[]>;
};

/** The parsed `field:direction` sort entries as sort keys. */
function questionnaireSortKeys(sort: readonly string[]): SortKey[] {
  return sort.map((entry) => {
    const [field, direction] = entry.split(":");
    return { field, direction: direction === "desc" ? "desc" : "asc" };
  });
}

/**
 * The questionnaire export views' bounds (BE1-09): the cap the status count keeps to, and the page it reads the scope
 * in. Production uses EXPORT_ROW_CAP and QUESTIONNAIRE_SUMMARY_PAGE_SIZE; a test may only lower them, and may observe
 * how many documents the view holds as it reads each page.
 */
export type QuestionnaireExportBounds = {
  readonly rowCap?: number;
  readonly pageSize?: number;
  /** Called once per page read with the documents held while it is filtered: the matches kept so far and the page. */
  readonly observeHeld?: (held: number) => void;
};

function lowered(value: number | undefined, ceiling: number): number {
  return value !== undefined && Number.isInteger(value) && value >= 1 && value <= ceiling ? value : ceiling;
}

/**
 * A questionnaire list's export view (19-08; D-04, D-05, D-07). The list reads its whole scope (the policy's decision:
 * the analyst review scope, or the caller's own questionnaires) and derives each questionnaire's state in memory, so
 * its status filter and its sort run on the projection (projectQuestionnaireCollection). The export reads that scope
 * the same way, through the list's own page read (the same findMany, page size and `documentId:asc`), and so holds
 * exactly the list's rows in its order. Without a status filter the scope's count is read first, so a scope above the
 * cap is refused before it is loaded. With one (BE1-09; 22-12), each page is filtered by the projection as it is read:
 * every match is counted exactly, and at most the cap of them is kept, so at most the cap plus one page is ever held
 * and a status export over the cap is refused before anything is hydrated. No answer, question or description is ever
 * a column, and no Risk is read.
 */
function questionnaireListExportView(
  strapi: unknown,
  viewKey: "questionnaires" | "my-questionnaires",
  assertScope: (state: unknown) => void,
  extractors: Readonly<Record<string, (row: QuestionnaireListExportRow) => ExportCellValue>>,
  bounds: QuestionnaireExportBounds = {},
): ListExportView<QuestionnaireExportQuery, QuestionnaireListExportRow> {
  const meta = exportViewMeta(viewKey);
  const rowCap = lowered(bounds.rowCap, EXPORT_ROW_CAP);
  const pageSize = lowered(bounds.pageSize, QUESTIONNAIRE_SUMMARY_PAGE_SIZE);
  const documents = () => (strapi as { documents: (uid: string) => unknown }).documents(QUESTIONNAIRE_UID) as QuestionnaireDocuments;
  // The pipeline parses once and then counts, reads ids and hydrates the same query: the scope is read once.
  let matched: Promise<{ readonly total: number; readonly kept: readonly Document[] }> | null = null;
  const read = (parsed: QuestionnaireExportQuery) => {
    matched ??= (async () => {
      let total = 0;
      const kept: Document[] = [];
      // With a status the count is this read's, so the cap is kept. Without one the count was the database's, read
      // before; the cap plus one is kept, so a scope that grew past the cap meanwhile is refused, never cut.
      const keep = parsed.status === undefined ? rowCap + 1 : rowCap;
      for (let start = 0; ; start += pageSize) {
        const page = await documents().findMany({ ...parsed.dataQuery, sort: ["documentId:asc"], start, limit: pageSize });
        bounds.observeHeld?.(kept.length + page.length);
        // The list's own status filter, the projection's, applied to the page alone.
        const matching = new Set(projectQuestionnaireCollection(page, parsed.status, parsed.sort).map((row) => String(row.documentId)));
        const matches = page.filter((document) => matching.has(String(document.documentId)));
        total += matches.length;
        for (const document of matches) if (kept.length < keep) kept.push(document);
        if (page.length < pageSize) return { total, kept };
      }
    })();
    return matched;
  };
  let hydrated: ReadonlyMap<string, Document> | null = null;
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope,
    parseExportQuery(query, state) {
      assertScope(state);
      try {
        return buildQuestionnaireExportQuery(query, state);
      } catch (error) {
        if (error instanceof QuestionnaireQueryError) throw new ExportQueryError();
        throw error;
      }
    },
    auditQuery({ q, status, sort }) {
      const filters: Record<string, string> = {};
      if (status !== undefined) filters.status = status;
      return { filters, search: q ?? null, sort: sort.join(",") };
    },
    async describe({ q, status, sort }) {
      return {
        search: q ?? null,
        filters: chipsOf([["Status", status && exportLabel("questionnaireStatus", status)]]),
        sort: sortDescription(questionnaireSortKeys(sort)[0], QUESTIONNAIRE_SORT_LABELS),
      };
    },
    async count(parsed) {
      if (parsed.status === undefined) return documents().count(parsed.countQuery);
      return (await read(parsed)).total;
    },
    async selectIds(parsed, limit) {
      const { kept } = await read(parsed);
      const byId = new Map(kept.map((document) => [String(document.documentId), document]));
      const ordered = projectQuestionnaireCollection(kept, parsed.status, parsed.sort).flatMap((row) => {
        const document = byId.get(String(row.documentId));
        return document ? [document] : [];
      });
      hydrated = new Map(ordered.map((document) => [String(document.documentId), document]));
      return ordered.slice(0, limit).map((document) => String(document.documentId));
    },
    async hydrate(ids) {
      if (!hydrated) throw new TypeError(`CSRM ${viewKey} export hydrated before its ids were read.`);
      const byId = hydrated;
      return ids.flatMap((id) => {
        const document = byId.get(id);
        return document ? [document] : [];
      });
    },
    // The list's own projection, as projectQuestionnaireCollection writes each row.
    project: (document) => projectQuestionnaire(document),
    extractors,
    ...(rowCap < EXPORT_ROW_CAP ? { rowCap } : {}),
  };
}

/** The analyst review scope the policy grants on the review routes (allowAnalystQuestionnaireReviewScope). */
function assertQuestionnaireReviewScope(state: unknown): void {
  const facts = isRecord(state) && isRecord(state.csrmAuthorization) ? state.csrmAuthorization : null;
  if (facts?.questionnaireActor !== "analyst" || facts.questionnaireCollectionScope !== "all") throw new ExportForbiddenError();
}

/**
 * The analyst questionnaire review list's export view (19-08; D-04, D-05, D-13): Bob's whole review list, every
 * questionnaire in the analyst review scope, released or not, through the list's own parser, read and projection.
 */
export function questionnairesExportView(strapi: unknown, bounds?: QuestionnaireExportBounds): ListExportView<QuestionnaireExportQuery, QuestionnaireListExportRow> {
  return questionnaireListExportView(strapi, "questionnaires", assertQuestionnaireReviewScope, QUESTIONNAIRES_EXTRACTORS, bounds);
}

/** The owner scope the policy sets on every My list route: the caller's own numeric user id (T-19-26). */
function assertOwnQuestionnaireScope(state: unknown): void {
  const facts = isRecord(state) && isRecord(state.csrmAuthorization) ? state.csrmAuthorization : null;
  if (facts?.questionnaireCollectionScope !== "own" || !Number.isInteger(facts.questionnaireRequestorId)) throw new ExportForbiddenError();
}

/**
 * The My questionnaires export view (19-08; D-04, D-13, D-16). Every person, a Security Analyst included, exports only
 * the questionnaires of requests they raised, through the owner scope the policy resolved (never a query value) and the
 * list's own parser, read and projection; a Requestor's list holds only released questionnaires, and so does the file.
 */
export function myQuestionnairesExportView(strapi: unknown, bounds?: QuestionnaireExportBounds): ListExportView<QuestionnaireExportQuery, QuestionnaireListExportRow> {
  return questionnaireListExportView(strapi, "my-questionnaires", assertOwnQuestionnaireScope, MY_QUESTIONNAIRES_EXTRACTORS, bounds);
}

/** The Alerts extractors, one per vocabulary column, each from the alert list's own projection (projectAlertRow). */
const ALERTS_EXTRACTORS: Readonly<Record<string, (row: AlertItem) => ExportCellValue>> = Object.freeze({
  urgency: (row) => row.urgency,
  // D-11: the (parent) Risk's residual rating, carried apart from the urgency; a request or assessment has none.
  residualRating: (row) => row.residualRating,
  condition: (row) => row.kind,
  record: (row) => textOrNull(row.source.identifier),
  // The governing date the list derived; an undated alert is an empty cell.
  governingDate: (row) => row.governingDate,
});

/** The largest page the alert repository reads. */
const ALERT_EXPORT_PAGE_SIZE = Math.max(...ALERT_PAGE_SIZES);

/**
 * The alert list's export view (19-08; D-04, D-07, D-13; G-16). Alerts are derived on read, so the view runs the alert
 * list's own derivation for the parsed filters: the alert repository's count, and its pages in the list's order, read
 * at the repository's largest page size. The ids are the alerts' stable keys (`kind:sourceDocumentId`, as the list
 * serves them), and hydration returns those derived rows; each row is projected by the list's projectAlertRow with the
 * pipeline's one `today`, so the urgency, the condition and the dates are the list's own and nothing here derives a due
 * state. Risks are read only through the repository, whose branches apply the active-risk rule (applyActiveRisk), so a
 * withdrawn Risk raises no row.
 */
export function alertsExportView(strapi: unknown): ListExportView<AlertExportQuery, AlertItem> {
  const meta = exportViewMeta("alerts");
  const repository = createAlertRepository(strapi);
  const assertScope = (state: unknown): void => {
    try {
      assertAnalystInsightScope(state);
    } catch (error) {
      if (error instanceof AnalystInsightError) throw new ExportForbiddenError();
      throw error;
    }
  };
  const derived = new Map<string, Document>();
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope,
    parseExportQuery(query, state) {
      assertScope(state);
      try {
        return parseAlertExportQuery(query);
      } catch (error) {
        if (error instanceof AlertQueryError) throw new ExportQueryError();
        throw error;
      }
    },
    auditQuery({ kinds, urgency }) {
      const filters: Record<string, string | readonly string[]> = {};
      if (kinds.length < ALERT_KINDS.length) filters.kind = [...kinds];
      if (urgency !== undefined) filters.urgency = urgency;
      return { filters, search: null, sort: null };
    },
    async describe({ kinds, urgency }) {
      return {
        search: null,
        filters: chipsOf([
          ["Alert type", kinds.length < ALERT_KINDS.length ? kinds.map((kind) => exportLabel("alertKind", kind)).join(", ") : undefined],
          ["Urgency", urgency && exportLabel("alertUrgency", urgency)],
        ]),
        // The server owns the alert order (D-12): no column sorts.
        sort: null,
      };
    },
    count: ({ kinds, urgency }, today) => repository.count({ kinds, urgency, today }),
    async selectIds({ kinds, urgency }, limit, today) {
      const ids: string[] = [];
      for (let page = 1; ids.length < limit; page += 1) {
        const rows = await repository.listPage({ kinds, urgency, page, pageSize: ALERT_EXPORT_PAGE_SIZE, today });
        for (const row of rows) {
          const id = projectAlertRow(row, today).id;
          derived.set(id, row);
          ids.push(id);
        }
        if (rows.length < ALERT_EXPORT_PAGE_SIZE) break;
      }
      return ids.slice(0, limit);
    },
    async hydrate(ids) {
      return ids.flatMap((id) => {
        const row = derived.get(id);
        return row ? [row] : [];
      });
    },
    project: (row, today) => projectAlertRow(row, today),
    extractors: ALERTS_EXTRACTORS,
  };
}

/** An assessment list item: the list's own projection (projectAssessmentSummary, or My risk assessments' own item). */
export type AssessmentListExportRow = Readonly<Record<string, unknown>>;

/** The analyst Risk assessments extractors, one per vocabulary column, each from the list's own projection. */
const RISK_ASSESSMENTS_EXTRACTORS: Readonly<Record<string, (row: AssessmentListExportRow) => ExportCellValue>> = Object.freeze({
  assessmentNumber: (row) => textOrNull(row.assessmentNumber),
  requestTitle: (row) => textOrNull(row.requestTitle),
  // The status family words approved as Released, as the list shows it.
  status: (row) => textOrNull(row.assessmentStatus),
  // Phase 17 (D-06): the derived stage, in the stage family's words (hidden by default).
  stage: (row) => textOrNull(row.stage),
  // Phase 16 D-13: both figures are the list's own, from riskSummariesFor, which counts and rates active Risks only.
  riskCount: (row) => (typeof row.riskCount === "number" ? row.riskCount : null),
  highestResidualRating: (row) => textOrNull(row.highestResidualRating),
  draftInitiatedBy: (row) => personName(row.generatedBy),
  releasedAt: (row) => instantText(row.approvalDate),
  // 20-23 (the operator's ruling carried from 20-21; 20-UI-SPEC §10): the request's type, division and business unit,
  // from the list's own projection, so the list's columns export as they show.
  assessmentType: (row) => textOrNull(row.assessmentType),
  division: (row) => textOrNull(row.division),
  businessUnit: (row) => textOrNull(row.businessUnit),
});

/** The My risk assessments extractors: the list's own items, which never name who generated a draft (D-23). */
const MY_RISK_ASSESSMENTS_EXTRACTORS: Readonly<Record<string, (row: AssessmentListExportRow) => ExportCellValue>> = Object.freeze({
  assessmentNumber: (row) => textOrNull(row.assessmentNumber),
  requestTitle: (row) => textOrNull(row.requestTitle),
  // Phase 17 (D-06, D-28): the stage and the viewer's part.
  stage: (row) => textOrNull(row.stage),
  yourPart: (row) => yourPartText(row),
  // 17-UI-SPEC §14.1 (open item 5c): a rating and a release date only once released, as the list shows them; the
  // export never writes a rating the list shows as `Not released`.
  overallRating: (row) => (row.stage === "released" ? textOrNull(row.overallRating) : null),
  releasedAt: (row) => (row.stage === "released" ? instantText(row.approvalDate) : null),
});

/*
 * The viewer's parts as the list writes them (17-UI-SPEC "Parts"; 17.1-UI-SPEC §11.1; 17.2 ruling 7): `Requestor`, `Risk
 * owner · {k} {risk|risks}` and `Executive approver · {k} {risk|risks}`, joined by the middle dot.
 */
function yourPartText(row: AssessmentListExportRow): string | null {
  if (!Array.isArray(row.parts) || row.parts.length === 0) return null;
  const counted = (label: string, value: unknown) => {
    const count = typeof value === "number" ? value : 0;
    return `${label} · ${count} ${count === 1 ? "risk" : "risks"}`;
  };
  const texts: Readonly<Record<ParticipantPart, () => string>> = {
    requestor: () => "Requestor",
    "risk-owner": () => counted("Risk owner", row.ownRiskCount),
    "executive-approver": () => counted("Executive approver", row.executiveApproverRiskCount),
  };
  return (row.parts as readonly ParticipantPart[]).map((part) => texts[part]()).join(" · ");
}

/** An instant as ISO text, whether the store returned a string or a Date. */
function instantText(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return textOrNull(value);
}

/** The assessment lists' sort fields as their columns name them (generatedDate has no column, so it names none). */
const ASSESSMENT_SORT_LABELS: Readonly<Record<string, string>> = Object.freeze({
  approvalDate: "Released",
  assessmentNumber: "Assessment",
  assessmentStatus: "Status",
});

/** The lists' released-date chips name the UTC calendar date, as the list's chips do (assessment-list.tsx). */
const RELEASED_DATE_CHIP = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function releasedDateChip(value: string | undefined): string | undefined {
  return value === undefined ? undefined : RELEASED_DATE_CHIP.format(new Date(`${value}T00:00:00.000Z`));
}

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";

type AssessmentDocuments = {
  count: (query: Document) => Promise<number>;
  findMany: (query: Document) => Promise<Document[]>;
};

/**
 * The analyst Risk assessments export view (19-10; D-04, D-05, D-13; Phase 16 D-13): every assessment in the analyst
 * assessment scope the list's filters select, whole, in the list's order. Human Security Analyst only (the policy's
 * refusal sets). It runs the list's own parser (the export variant, which refuses a page), scope, count, order and
 * populate, and projects each assessment exactly as the list does: its Risks and Highest residual rating come from
 * riskSummariesFor, the lists' one active-risk-ruled aggregate, and its stage (Phase 17 D-06) from assessmentStagesFor,
 * each read once per hydrated batch. No Risk is read here otherwise.
 */
export function riskAssessmentsExportView(
  strapi: unknown,
  options: { peerAskedIds?: readonly string[]; openPointAssessmentIds?: readonly string[]; scopeSpellings?: ScopeSpellings } = {},
): ListExportView<AssessmentExportQuery, AssessmentListExportRow> {
  const meta = exportViewMeta("risk-assessments");
  const documents = () => (strapi as { documents: (uid: string) => unknown }).documents(ASSESSMENT_UID) as AssessmentDocuments;
  const connection = () => (strapi as { db: { connection: Parameters<typeof riskSummariesFor>[0] } }).db.connection;
  // The Risk summaries and stages of the batch hydration last read, by the assessment's numeric id.
  let summaries: ReadonlyMap<number, AssessmentRiskSummary> = new Map();
  let stages: ReadonlyMap<number, AssessmentStage> = new Map();
  let ready: ReadonlySet<number> = new Set();
  let populate: Document | null = null;
  // The parsed scope, for the hydrate's second read (BE1-06): the list's own filters.
  let scopeFilters: Document | null = null;
  // Ruling D-2 on S2-U-2: beyond 200 spellings, the requests the division and business unit match, kept in memory.
  let scopeRequestIds: ReadonlySet<string> | undefined;
  const assertScope = (state: unknown): void => {
    try {
      assertAnalystAssessmentScope(state);
    } catch (error) {
      if (error instanceof AssessmentScopeError) throw new ExportForbiddenError();
      throw error;
    }
  };
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope,
    parseExportQuery(query, state) {
      assertScope(state);
      try {
        // Phase 17.1 (UI-D14): filters[peer]=me matches the assessments the controller resolved (peerApprovalsAskedOf);
        // Phase 17.2 (ruling 21): filters[contestPoints]=open and filters[assigned]=me through the list's own parser.
        const parsed = buildAssessmentExportQuery(query, state, options.peerAskedIds, options.openPointAssessmentIds, options.scopeSpellings);
        populate = parsed.populate;
        scopeFilters = isRecord(parsed.countQuery.filters) ? parsed.countQuery.filters : null;
        scopeRequestIds = parsed.scopeRequestIds;
        return parsed;
      } catch (error) {
        if (error instanceof AssessmentScopeError && error.status === 400) throw new ExportQueryError();
        if (error instanceof AssessmentScopeError) throw new ExportForbiddenError();
        throw error;
      }
    },
    auditQuery({ q, status, overallRating, approvedFrom, approvedTo, peer, assigned, contestPoints, assessmentType, division, businessUnit, sort }) {
      const filters: Record<string, string> = {};
      if (assessmentType !== undefined) filters.assessmentType = assessmentType;
      if (division !== undefined) filters.division = division;
      if (businessUnit !== undefined) filters.businessUnit = businessUnit;
      if (status !== undefined) filters.status = status;
      if (overallRating !== undefined) filters.overallRating = overallRating;
      if (approvedFrom !== undefined) filters.approvedFrom = approvedFrom;
      if (approvedTo !== undefined) filters.approvedTo = approvedTo;
      if (peer !== undefined) filters.peer = peer;
      if (assigned !== undefined) filters.assigned = assigned;
      if (contestPoints !== undefined) filters.contestPoints = contestPoints;
      return { filters, search: q ?? null, sort: sort.join(",") };
    },
    async describe({ q, status, overallRating, approvedFrom, approvedTo, peer, assigned, contestPoints, assessmentType, division, businessUnit, sort }) {
      const [field, direction] = (sort[0] ?? "").split(":");
      return {
        search: q ?? null,
        filters: chipsOf([
          // Phase 17.1 (17.1-UI-SPEC §11.3): the chip "Peer approval: Asked of you".
          ["Peer approval", peer && "Asked of you"],
          // Phase 17.2 (ruling 21; 17.2-UI-SPEC pilot amendment 4 and §11): the list's chip words.
          ["Assigned to", assigned && "Me"],
          ["Contest points", contestPoints && "Open"],
          ["Status", status && exportLabel("assessmentStatus", status)],
          ["Overall rating", overallRating],
          ["Released from (UTC)", releasedDateChip(approvedFrom)],
          ["Released to (UTC)", releasedDateChip(approvedTo)],
          ["Assessment type", assessmentType === "none" ? NOT_SET : assessmentType],
          ["Division", division],
          ["Business unit", businessUnit],
        ]),
        sort: sortDescription({ field, direction: direction === "desc" ? "desc" : "asc" }, ASSESSMENT_SORT_LABELS),
      };
    },
    // Ruling D-2: beyond 200 spellings, the count and the ids are the list's own walk (walkScopedAssessmentIds).
    count: async ({ countQuery, sort, scopeRequestIds: requestIds }) => (requestIds === undefined
      ? documents().count(countQuery)
      : (await walkScopedAssessmentIds(documents(), { filters: countQuery.filters as Document, sort, requestIds, start: 0, limit: 0 })).total),
    async selectIds({ countQuery, sort, scopeRequestIds: requestIds }, limit) {
      if (requestIds !== undefined) {
        return (await walkScopedAssessmentIds(documents(), { filters: countQuery.filters as Document, sort, requestIds, start: 0, limit })).ids;
      }
      const rows = await documents().findMany({
        ...countQuery,
        // The sorted fields are read with the id, so every database orders by selected columns.
        fields: ["documentId", "generatedDate", "approvalDate", "assessmentNumber", "assessmentStatus"],
        sort: [...sort],
        start: 0,
        limit,
      });
      return rows.map((row) => row.documentId).filter((documentId): documentId is string => typeof documentId === "string");
    },
    async hydrate(ids) {
      if (!populate || !scopeFilters) throw new TypeError("CSRM risk-assessments export hydrated before its query was parsed.");
      // BE1-06: the ids are re-read within the list's own scope and filters, so a record that left the scope between the
      // two reads is not written.
      const read = await documents().findMany({
        filters: { $and: [structuredClone(scopeFilters), { documentId: { $in: [...ids] } }] },
        populate: structuredClone(populate),
        limit: ids.length,
      });
      // Ruling D-2: beyond 200 spellings, the division and business unit are matched here, as the walk matched them.
      const requestIds = scopeRequestIds;
      const found = requestIds === undefined ? read : read.filter((document) => requestInScope(document, requestIds));
      // As the list does (listDocuments): one grouped aggregate and one round read over the batch's assessments.
      summaries = await riskSummariesFor(connection(), found.map((document) => document.id));
      stages = await assessmentStagesFor(strapi, found);
      ready = await readyToReleaseAndCloseIds(strapi, found);
      return inIdOrder(ids, found);
    },
    // BR-05: no column of this export extracts the open contest points (RISK_ASSESSMENTS_EXTRACTORS), so they are not read.
    project: (document) => projectAssessmentSummary(
      document, summaries.get(Number(document.id)), stages.get(Number(document.id)) ?? "not-shared", ready.has(Number(document.id)), 0,
    ),
    extractors: RISK_ASSESSMENTS_EXTRACTORS,
  };
}

/** My risk assessments' part filter as its chip names it (17-UI-SPEC §11, `Part: Risk owner`). */
const PART_CHIP_LABELS: Readonly<Record<string, string>> = Object.freeze({ requestor: "Requestor", "risk-owner": "Risk owner", "executive-approver": "Executive approver" });

/*
 * My risk assessments' awaiting filter as the list's chips name it (17.1-UI-SPEC §11.1: `Waiting for you`, with
 * `Awaiting your response` and `Awaiting your decision`; code review BA-03). `any`, the sidebar figure's filter (the
 * web's awaiting=me), is both chips, as the web's myRiskAssessmentFilterChips shows it.
 */
const AWAITING_CHIP_LABEL = "Waiting for you";
const AWAITING_CHIP_VALUES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  me: ["Awaiting your response"], decision: ["Awaiting your decision"], any: ["Awaiting your response", "Awaiting your decision"],
});

function awaitingChips(awaiting: string | undefined): Array<readonly [string, string | undefined]> {
  return (awaiting === undefined ? [] : AWAITING_CHIP_VALUES[awaiting] ?? []).map((value) => [AWAITING_CHIP_LABEL, value] as const);
}

/**
 * The My risk assessments export view (19-10; D-04, D-13; Phase 17 D-28, D-29; 19 D-05): every person, a Security
 * Analyst included, exports exactly the rows of their own My risk assessments list, through its own repository
 * (assessment-participation-repository.ts): its closed parser (refusing page and pageSize), the participant predicate
 * for the viewer the policy resolved (never a query value), its count, its order and its items, which never name who
 * generated a draft. The hydrate re-reads each batch's ids under the same scope and filters and checks each again in
 * memory (BE1-06).
 */
export function myRiskAssessmentsExportView(strapi: unknown): ListExportView<MyRiskAssessmentQuery, AssessmentListExportRow> {
  const meta = exportViewMeta("my-risk-assessments");
  // The parsed read and its viewer, for the hydrate's second read.
  let parsedQuery: MyRiskAssessmentQuery | null = null;
  let viewer: MyRiskAssessmentViewer | null = null;
  const resolveViewer = (state: unknown): MyRiskAssessmentViewer => {
    try {
      return myRiskAssessmentViewer(state);
    } catch (error) {
      if (error instanceof AssessmentScopeError) throw new ExportForbiddenError();
      throw error;
    }
  };
  const scoped = (): { viewer: MyRiskAssessmentViewer; query: MyRiskAssessmentQuery } => {
    if (!viewer || !parsedQuery) throw new TypeError("CSRM my-risk-assessments export read before its query was parsed.");
    return { viewer, query: parsedQuery };
  };
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope: (state) => {
      resolveViewer(state);
    },
    parseExportQuery(query, state) {
      viewer = resolveViewer(state);
      try {
        parsedQuery = parseMyRiskAssessmentFilters(query, { paged: false });
        return parsedQuery;
      } catch (error) {
        if (error instanceof AssessmentScopeError && error.status === 400) throw new ExportQueryError();
        if (error instanceof AssessmentScopeError) throw new ExportForbiddenError();
        throw error;
      }
    },
    auditQuery({ filters: { q, status, overallRating, approvedFrom, approvedTo, part, stage, awaiting }, sort }) {
      const filters: Record<string, string> = {};
      if (status !== undefined) filters.status = status;
      if (overallRating !== undefined) filters.overallRating = overallRating;
      if (approvedFrom !== undefined) filters.approvedFrom = approvedFrom;
      if (approvedTo !== undefined) filters.approvedTo = approvedTo;
      if (part !== undefined) filters.part = part;
      if (stage !== undefined) filters.stage = stage;
      if (awaiting !== undefined) filters.awaiting = awaiting;
      return { filters, search: q ?? null, sort: sort.join(",") };
    },
    async describe({ filters: { q, status, overallRating, approvedFrom, approvedTo, part, stage, awaiting }, sort }) {
      const [field, direction] = (sort[0] ?? "").split(":");
      return {
        search: q ?? null,
        filters: chipsOf([
          ["Part", part && PART_CHIP_LABELS[part]],
          ["Stage", stage && exportLabel("stage", stage)],
          ...awaitingChips(awaiting),
          ["Status", status && exportLabel("assessmentStatus", status)],
          ["Overall rating", overallRating],
          ["Released from (UTC)", releasedDateChip(approvedFrom)],
          ["Released to (UTC)", releasedDateChip(approvedTo)],
        ]),
        sort: sortDescription({ field, direction: direction === "desc" ? "desc" : "asc" }, ASSESSMENT_SORT_LABELS),
      };
    },
    count: ({ filters }) => countMyRiskAssessments(strapi, { viewer: scoped().viewer, filters }),
    selectIds: ({ filters, sort }, limit) => selectMyRiskAssessmentIds(strapi, { viewer: scoped().viewer, filters, sort, start: 0, limit }),
    async hydrate(ids) {
      const { viewer: reader, query } = scoped();
      // BE1-06: the batch is re-read through listMyRiskAssessments under the list's own scope and filters.
      const items = await listMyRiskAssessments(strapi, { viewer: reader, filters: query.filters, sort: query.sort, documentIds: ids, start: 0, limit: ids.length });
      return inIdOrder(ids, items);
    },
    project: (item) => item,
    extractors: MY_RISK_ASSESSMENTS_EXTRACTORS,
  };
}

/** A reference-list row: the Administration record as the admin list projects it. */
export type ReferenceListExportRow = Readonly<Record<string, unknown>>;

/**
 * A reference list's extractors (19-14; D-33), one per vocabulary column: the import columns read the stored values as
 * the import writes them (flags as booleans, which the cell types write as Yes and No), then the read-only columns, an
 * Information System's owner by display name and a Risk Type's applicable controls as a count.
 */
function referenceListExtractors(kind: AdministrationKind): Readonly<Record<string, (row: ReferenceListExportRow) => ExportCellValue>> {
  const extractors: Record<string, (row: ReferenceListExportRow) => ExportCellValue> = {};
  for (const column of exportViewColumns(kind)) {
    // An Information System serves its owner's name; an Information Asset serves its owner as an object (22-08; D-21).
    if (column.key === "owner") {
      extractors.owner = kind === "information-assets"
        ? (row) => textOrNull(typeof row.owner === "object" && row.owner !== null ? (row.owner as { displayName?: unknown }).displayName : null)
        : (row) => textOrNull(row.ownerName);
    }
    else if (column.key === "applicableControls") extractors.applicableControls = (row) => (Array.isArray(row.applicableControls) ? row.applicableControls.length : 0);
    else {
      const key = column.key;
      extractors[key] = (row) => {
        const value = row[key];
        return typeof value === "string" || typeof value === "boolean" || typeof value === "number" ? value : null;
      };
    }
  }
  return Object.freeze(extractors);
}

const REFERENCE_LIST_KINDS: readonly AdministrationKind[] = ["risk-types", "controls", "information-systems", "information-assets"];

/** The admin lists' filter chips as the About sheet names them: the column's label, flags as Yes and No. */
const REFERENCE_FILTER_LABELS: Readonly<Record<string, string>> = Object.freeze({
  framework: "Framework",
  controlType: "Type",
  environment: "Environment",
  deploymentModel: "Deployment model",
  lifecycleState: "Lifecycle",
  internetFacing: "Internet-facing",
  dataClassification: "Classification",
  containsPersonalData: "Contains personal data",
  containsLegalData: "Contains legal data",
  containsCreditCardData: "Contains credit card data",
  // 22 review R MD-01: the Risk Types list's Show filter, as the page names it.
  status: "Show",
});

/* The Risk Types status filter's words, as the page's Show control names them (22 review R MD-01). */
const REFERENCE_STATUS_WORDS: Readonly<Record<string, string>> = Object.freeze({ active: "Active", retired: "Retired" });

function referenceFilters(query: AdministrationExportQuery): Array<readonly [string, string | boolean]> {
  return Object.keys(REFERENCE_FILTER_LABELS).flatMap((key) => {
    const value = (query as Readonly<Record<string, unknown>>)[key];
    return typeof value === "string" || typeof value === "boolean" ? [[key, value] as const] : [];
  });
}

/**
 * A reference list's export view (19-14; D-04, D-05, D-13, D-33): the admin list's own scope, closed parser (its export
 * twin, which refuses a page), repository count, order and hydration, and projection. The file holds the import columns
 * under the template's labels, then the read-only columns, so an exported list imports back by natural key. Human
 * Security Analyst only (the policy's refusal sets and the Administration scope).
 */
export function referenceListExportView(strapi: unknown, kind: AdministrationKind): ListExportView<AdministrationExportQuery, ReferenceListExportRow> {
  const meta = exportViewMeta(kind);
  const repository = createStrapiAdministrationRepository(strapi, kind);
  // The repository pages by page and pageSize; the export reads one page of the whole list from the first record.
  const fromStart = (query: AdministrationExportQuery, limit: number): AdministrationQuery => ({ ...query, page: 1, pageSize: limit as AdministrationQuery["pageSize"] });
  const sortLabel = (field: string) => (field === "updatedAt" ? "Updated" : meta.columns.find((column) => column.key === field)?.label);
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope: (state) => assertAdministrationScope(state),
    parseExportQuery(query, state) {
      assertAdministrationScope(state);
      try {
        return parseAdministrationExportQuery(kind, query);
      } catch (error) {
        if (error instanceof AdministrationValidationError) throw new ExportQueryError();
        throw error;
      }
    },
    auditQuery(query) {
      const filters: Record<string, string> = {};
      for (const [key, value] of referenceFilters(query)) filters[key] = String(value);
      return { filters, search: query.q === "" ? null : query.q, sort: query.sort };
    },
    async describe(query) {
      const [field, direction] = query.sort.split(":");
      const label = sortLabel(field ?? "");
      return {
        search: query.q === "" ? null : query.q,
        filters: referenceFilters(query).map(([key, value]) => ({
          label: REFERENCE_FILTER_LABELS[key]!,
          value: typeof value === "boolean" ? (value ? "Yes" : "No") : key === "status" ? REFERENCE_STATUS_WORDS[value] ?? value : value,
        })),
        sort: label ? { label, direction: direction === "desc" ? "descending" : "ascending" } : null,
      };
    },
    count: (query) => repository.count(fromStart(query, 1)),
    selectIds: (query, limit) => repository.selectPage(fromStart(query, limit)),
    async hydrate(ids) {
      return inIdOrder(ids, await repository.hydrate(ids));
    },
    project: (document) => projectAdministrationRecord(kind, document),
    extractors: referenceListExtractors(kind),
  };
}

/* ---- Phase 20 (20-09; ruling 17; 20-UI-SPEC pilot amendment 5): "My risks and treatments" ---- */

const MY_RISKS_PART_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "risk-owner": "Risk owner", "executive-approver": "Executive approver", "treatment-owner": "Treatment owner", "control-owner": "Control owner",
});
const MY_RISKS_NEXT_STEPS: Readonly<Record<string, string>> = Object.freeze({
  decide: "Decide", approve: "Approve", "decide-again": "Decide again", "update-treatment": "Update the treatment",
  "review-acceptance": "Review acceptance", "renew-exception": "Renew exception",
});

type MyRiskExportRow = Record<string, unknown>;

const MY_RISKS_EXTRACTORS: Readonly<Record<string, (row: MyRiskExportRow) => ExportCellValue>> = Object.freeze({
  riskNumber: (row) => (typeof row.riskNumber === "string" ? row.riskNumber : null),
  riskStatement: (row) => (typeof row.riskStatement === "string" ? row.riskStatement : null),
  yourPart: (row) => (Array.isArray(row.parts) ? (row.parts as string[]).map((part) => MY_RISKS_PART_LABELS[part] ?? part).join(" · ") : null),
  residualRating: (row) => (typeof row.residualRating === "string" ? row.residualRating : null),
  treatment: (row) => {
    const tracking = isRecord(row.tracking) ? row.tracking : null;
    if (row.stage !== "released") return "Not tracked yet";
    if (!tracking || tracking.applicable !== true) return "Accepted";
    return typeof tracking.status === "string" ? exportLabel("treatmentStatus", tracking.status) : null;
  },
  treatmentOwner: (row) => (isRecord(row.treatmentOwner) && typeof row.treatmentOwner.displayName === "string" ? row.treatmentOwner.displayName : null),
  reviewBy: (row) => (isRecord(row.decisionReview) && typeof row.decisionReview.date === "string" ? row.decisionReview.date : null),
  nextStep: (row) => (typeof row.nextStep === "string" ? MY_RISKS_NEXT_STEPS[row.nextStep] ?? "Nothing now" : "Nothing now"),
  assessment: (row) => (isRecord(row.assessment) && typeof row.assessment.assessmentNumber === "string" ? row.assessment.assessmentNumber : null),
});

/**
 * The owner list's export (ruling 17): exactly what listMyRisks returns to the viewer, every page under Phase 19's cap,
 * in the list's words. It reads only listMyRisks, so no file holds a risk the viewer holds no part on.
 */
export function myRisksExportView(strapi: unknown): ListExportView<MyRisksQuery & { readonly raw: Readonly<Record<string, unknown>> }, MyRiskExportRow> {
  const meta = exportViewMeta("my-risks");
  let state: unknown = null;
  let rows: Map<string, MyRiskExportRow> | null = null;
  const load = async (parsed: { raw: Readonly<Record<string, unknown>> }) => {
    if (!rows) {
      const { format: _format, timeZone: _zone, ...query } = parsed.raw;
      const listed = await listMyRisks({ strapi, state, query, paged: false });
      rows = new Map(listed.items.map((item) => [String(item.id), item]));
    }
    return rows;
  };
  return {
    key: meta.key,
    slug: meta.slug,
    heading: meta.heading,
    assertScope: (viewerState) => {
      const identity = isRecord(viewerState) && isRecord(viewerState.idamboxUser) ? viewerState.idamboxUser : null;
      if (!identity) throw new ExportForbiddenError();
    },
    parseExportQuery(query, viewerState) {
      state = viewerState;
      try {
        return { ...parseMyRisksQuery(query, { paged: false }), raw: query };
      } catch {
        throw new ExportQueryError();
      }
    },
    auditQuery(parsed) {
      const filters: Record<string, string> = { show: parsed.show };
      for (const key of ["part", "status", "dueState", "stage", "assessment"] as const) if (parsed[key] !== undefined) filters[key] = String(parsed[key]);
      return { filters, search: parsed.q ?? null, sort: `${parsed.sort}:${parsed.direction}` };
    },
    async describe(parsed) {
      return {
        search: parsed.q ?? null,
        filters: chipsOf([["Your part", parsed.part && MY_RISKS_PART_LABELS[parsed.part]], ["Treatment", parsed.status]]),
        sort: null,
      };
    },
    count: async (parsed) => (await load(parsed)).size,
    selectIds: async (parsed, limit) => [...(await load(parsed)).keys()].slice(0, limit),
    hydrate: async (ids) => ids.map((id) => rows?.get(id)).filter((row): row is MyRiskExportRow => row !== undefined) as unknown as readonly Document[],
    project: (document) => document as unknown as MyRiskExportRow,
    extractors: MY_RISKS_EXTRACTORS,
  };
}

/** Every registered view's key and extractors, for the vocabulary's closure test (D-36: Phases 18, 20 and 22 add theirs). */
export function registeredExportViews(): readonly { readonly key: string; readonly extractors: readonly string[] }[] {
  return [
    { key: "risk-register", extractors: Object.keys(RISK_REGISTER_EXTRACTORS) },
    { key: "requests", extractors: Object.keys(REQUESTS_EXTRACTORS) },
    { key: "my-requests", extractors: Object.keys(MY_REQUESTS_EXTRACTORS) },
    { key: "questionnaires", extractors: Object.keys(QUESTIONNAIRES_EXTRACTORS) },
    { key: "my-questionnaires", extractors: Object.keys(MY_QUESTIONNAIRES_EXTRACTORS) },
    { key: "alerts", extractors: Object.keys(ALERTS_EXTRACTORS) },
    { key: "risk-assessments", extractors: Object.keys(RISK_ASSESSMENTS_EXTRACTORS) },
    { key: "my-risk-assessments", extractors: Object.keys(MY_RISK_ASSESSMENTS_EXTRACTORS) },
    // 20-09 (ruling 17): the owner list.
    { key: "my-risks", extractors: Object.keys(MY_RISKS_EXTRACTORS) },
    // 19-14: the four reference lists.
    ...REFERENCE_LIST_KINDS.map((kind) => ({ key: kind, extractors: Object.keys(referenceListExtractors(kind)) })),
    // 22-12 (D-07, D-12; decision 12): the access review exports.
    { key: "role-holders", extractors: Object.keys(ROLE_HOLDERS_EXTRACTORS) },
    { key: "change-log", extractors: Object.keys(CHANGE_LOG_EXTRACTORS) },
  ];
}
