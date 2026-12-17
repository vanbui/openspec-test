import type { SecurityEventLogger } from "../../../csrm/audit/security-event-log";
import { ExportQueryError } from "../../../csrm/exports/export-errors";
import { exportViewColumns } from "../../../csrm/exports/export-vocabulary";
import { logRefusedFixedTableRequest, type ExportActor, type ExportFile } from "../../../csrm/exports/run-export";
import {
  buildRiskTableExport,
  parseRiskTableExportBody,
  RISK_TABLE_EXPORT_VIEW,
  type RiskTableExportBody,
  type RiskTableExportMarkers,
  type RiskTableProjection,
} from "../../../csrm/risk-table/risk-table-export";
import { contestFactPointsOf, loadContestPointsForAssessment } from "../../csrm-contest-point/services/contest-points";
import { loadAnalystAssessmentOwnerLabels, loadAnalystAssessmentRiskDetails } from "../../csrm-risk/services/risk-workflow";
import { loadAnalystAcceptanceDetail } from "./acceptance-rounds";
import { loadOpenAcceptanceRound } from "./acceptance-round-fact";
import { loadAiProvenanceLookups } from "../../../csrm/ai/ai-provenance";
import { ASSESSMENT_DETAIL_QUERY, projectAnalystAssessmentDetail, projectContestFacts } from "./assessment-scope";
import { assessmentEditability } from "./assessment-workflow";
import { loadAnalystResponseStage, loadOpenResponseRound, loadUndecidedResponseCountsByRisk } from "./response-rounds";

/*
 * Phase 18 (18-09; D-24, D-25; F-W8; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md "The Risk Table Export"):
 * the risk table's current view as a file. The rows are the analyst assessment read's own risks, read through the same
 * loaders and projection as `GET /api/v1/risk_assessments/{assessmentId}` (so the file never holds what the analyst
 * cannot read there, T-18-27), and each marker column is loaded from its named source beside it:
 * - `contestPoints`: the risk's `byRisk` entry of projectContestFacts over the assessment's contest points, as the
 *   analyst detail counts them;
 * - `responsesAwaitingDecision`: loadUndecidedResponseCountsByRisk, loadResponseDecisionFacts's filter grouped by risk;
 * - `aiValuesToConfirm`: each risk's `aiProvenance.outstanding` in the analyst read;
 * - the people's and linked records' names from the risks the read loaded.
 * Then 18-08's buildRiskTableExport writes it through Phase 19's pipeline unchanged.
 */

type RecordValue = Record<string, unknown>;
type DocumentService = { findOne: (query: RecordValue) => Promise<RecordValue | null> };

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/* A populated relation's name: a person's displayName, a record's name. */
function namedRelation(value: unknown, nameField: "displayName" | "name"): [string, string] | null {
  if (!isRecord(value) || typeof value.documentId !== "string") return null;
  const name = value[nameField];
  return typeof name === "string" && name.trim() !== "" ? [value.documentId, name] : null;
}

/** The names the risks' people and linked records carry, from the risks the analyst read loaded (populated relations). */
function namesOf(risks: readonly RecordValue[]): Pick<RiskTableExportMarkers, "people" | "records"> {
  const people: Record<string, string> = {};
  const records: Record<string, string> = {};
  for (const risk of risks) {
    for (const field of ["riskOwner", "treatmentOwner", "executiveApprover"]) {
      const named = namedRelation(risk[field], "displayName");
      if (named) people[named[0]] = named[1];
    }
    for (const field of ["riskType", "informationSystemImpacted", "informationAssetImpacted"]) {
      const named = namedRelation(risk[field], "name");
      if (named) records[named[0]] = named[1];
    }
  }
  return { people, records };
}

/** The view's body, closed (18-08's parser); a refusal is logged once as export.refused, then answered 400. */
export function parseExportRequest(input: { body: unknown; assessmentDocumentId: string; actor: ExportActor; now: Date; log: SecurityEventLogger }): RiskTableExportBody {
  try {
    return parseRiskTableExportBody(input.body, { offeredKeys: exportViewColumns(RISK_TABLE_EXPORT_VIEW).map((column) => column.key) });
  } catch (error) {
    if (!(error instanceof ExportQueryError)) throw error;
    logRefusedFixedTableRequest({
      viewKey: RISK_TABLE_EXPORT_VIEW,
      actor: input.actor,
      format: isRecord(input.body) ? input.body.format : undefined,
      now: input.now,
      log: input.log,
      subject: { kind: "risk-assessment", documentId: input.assessmentDocumentId },
    });
    throw error;
  }
}

/**
 * POST /api/v1/risk_assessments/{assessmentId}/risks/export: the analyst read of the path's assessment (null, which the
 * caller answers 404, when it is not one the analyst may read), its markers, then the file (see the module comment).
 * Analysts export at any stage.
 */
export async function exportRiskTableView(strapi: unknown, input: {
  assessmentDocumentId: string;
  viewer: { documentId: string; humanAnalyst: boolean; eligibleHumanAnalyst: boolean };
  body: RiskTableExportBody;
  actor: ExportActor;
  now: Date;
  log: SecurityEventLogger;
}): Promise<ExportFile | null> {
  const reader = strapi as never;
  const documentId = input.assessmentDocumentId;
  const document = await (strapi as { documents: (uid: string) => DocumentService }).documents(ASSESSMENT_UID).findOne({ documentId, ...ASSESSMENT_DETAIL_QUERY });
  // Not one the analyst may read: the caller answers 404, and nothing is read or logged as exported.
  if (!document) return null;
  // The analyst read, as getAssessment builds it (csrm-assessment.ts): the same loaders, the same projection.
  const loaded = await loadAnalystAssessmentRiskDetails(reader, documentId);
  const ownerLabels = await loadAnalystAssessmentOwnerLabels(reader, loaded);
  const aiLookups = await loadAiProvenanceLookups(reader, { assessment: document, risks: loaded });
  const acceptance = await loadAnalystAcceptanceDetail(reader, { assessmentDocumentId: documentId, viewerId: input.viewer.documentId, humanAnalyst: input.viewer.humanAnalyst });
  const points = contestFactPointsOf(await loadContestPointsForAssessment(reader, documentId));
  const detail = projectAnalystAssessmentDetail({
    riskTableMode: assessmentEditability({
      assessment: { ...document, risks: loaded, openResponseRound: await loadOpenResponseRound(reader, documentId), openAcceptanceRound: await loadOpenAcceptanceRound(reader, documentId) },
      actor: { documentId: input.viewer.documentId },
    }),
    assessment: document,
    risks: loaded,
    ownerLabels,
    aiLookups,
    releaseReadiness: acceptance.releaseReadiness,
    responseStage: await loadAnalystResponseStage(reader, { assessmentDocumentId: documentId, viewerId: input.viewer.documentId, eligibleHumanAnalyst: input.viewer.eligibleHumanAnalyst }),
    acceptance,
    contest: { points, humanAnalyst: input.viewer.humanAnalyst },
  });
  const risks = (Array.isArray(detail.risks) ? detail.risks : []) as RiskTableProjection[];
  const contest = projectContestFacts({ points, riskIds: risks.map((risk) => risk.documentId) });
  const markers: RiskTableExportMarkers = {
    contestByRisk: Object.fromEntries(contest.byRisk.map((entry) => [entry.riskId, { open: entry.open, answered: entry.answered }])),
    undecidedResponsesByRisk: await loadUndecidedResponseCountsByRisk(reader, documentId),
    ...namesOf(loaded),
  };
  return buildRiskTableExport({
    assessment: { documentId, assessmentNumber: typeof document.assessmentNumber === "string" ? document.assessmentNumber : documentId },
    risks,
    markers,
    body: input.body,
    actor: input.actor,
    now: input.now,
    log: input.log,
  });
}
