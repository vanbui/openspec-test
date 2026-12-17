import type { Knex } from "knex";

import { isReleased } from "./assessment-workflow";
import {
  loadReleaseBaselineOfRisk,
  overlayReleaseBaselineControls,
  overlayReleaseBaselines,
} from "../../../csrm/treatment/release-baseline-overlay";
import {
  deriveAssessmentStage,
  participationFactsFrom,
  participationOf,
  whereViewerMayReadAssessment,
  type AssessmentStage,
  type Participation,
} from "../../../csrm/assessment-participation";

/*
 * The one assessment record-read check (Phase 19 D-14; docs/contract-gaps/phase-19-exports-and-export-log.md, "The
 * Released-Assessment Record-Read Check"; Phase 17 D-22, D-23, D-29, D-30, docs/contract-gaps/phase-17-participant-read.md
 * "Participants and the Gate"). It decides who may read an assessment, and nothing else in Strapi does: the participant
 * detail, risks and control-implementation reads, My risk assessments, its rating summary and its export (through
 * assessment-participation-repository.ts, which reads the SQL twin below), the analyst detail's `released` flag and the
 * released-assessment export all call it, so the print report and every export follow it with no
 * change of their own.
 *
 * Phase 17 splits it, in place, into two halves:
 * - readable now (findReadableAssessment): the participant rule of assessment-participation.ts, asked of the facts this
 *   module loads (PARTICIPATION_POPULATE). From the gate fact on, the Requestor and every current owner of a
 *   non-withdrawn Risk read; with no gate (legacy), only the Requestor, once released. An analyst reads every assessment.
 * - released (isReleasedAssessment, RELEASED_ASSESSMENT_FILTERS): the assessment is approved with its complete release
 *   facts (approval date, assessment date and approver, written by the release transition in one update), and its
 *   owning request is approved. findReadableReleasedAssessment is both halves.
 *
 * Later phases change these rules here and nowhere else:
 * - Phase 17.1 widens "released" to an owning request that is `approved` or `closed` (G-13, D-45:
 *   RELEASED_OWNING_REQUEST_STATUSES, read by all three forms together), and "readable" to the named executive approvers
 *   (the participation module's `executive-approver` part);
 * - the SQL twin is widened with them: whereAssessmentReleased here, and whereAssessmentReadable through the
 *   participation module's whereViewerMayReadAssessment (whereReleasedAssessmentReadable composes both for Phase 19.1's
 *   notification readability).
 *
 * Each released read applies the released half twice, as Document Service filters and again in memory on the record it
 * gets back, so a filter is never trusted alone; the participant half is decided in memory over the loaded facts.
 */

type RecordValue = Record<string, unknown>;

/** Who is reading: a participant (any non-analyst reader), as the IdamBox User the policy resolved, or an analyst. */
export type AssessmentViewer = { kind: "participant"; documentId: string } | { kind: "analyst" };

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function deepFreeze<T>(value: T): T {
  if (isRecord(value)) {
    for (const entry of Object.values(value)) deepFreeze(entry);
    Object.freeze(value);
  }
  return value;
}

/*
 * Phase 17.1 (D-45; G-13): the owning request's statuses that hold a released assessment. Release and close closes the
 * request in the same transaction that releases the assessment, and a request released before that flow stays
 * approved, so both read as released on every route. The same list as the request collection's released bucket
 * (collection-scope.ts RELEASED_REQUEST_STATUSES, held equal by tests/released-assessment-read.unit.test.ts); it is
 * written here, not imported, because collection-scope.ts reaches the request operations, which read this module.
 */
export const RELEASED_OWNING_REQUEST_STATUSES = Object.freeze(["approved", "closed"] as const);

/** True when `requestStatus` is an owning request status that holds a released assessment (D-45). */
export function isReleasedOwningRequestStatus(requestStatus: unknown): boolean {
  return typeof requestStatus === "string" && (RELEASED_OWNING_REQUEST_STATUSES as readonly string[]).includes(requestStatus);
}

/*
 * The released rule as Document Service filters. The release transition writes assessmentStatus, approvalDate,
 * assessmentDate and approvedBy in one update, so filtering the dates keeps a partially written legacy row out entirely:
 * a Requestor gets an honest "not found" instead of a 200 the client cannot parse.
 */
export const RELEASED_ASSESSMENT_FILTERS = deepFreeze({
  assessmentStatus: { $eq: "approved" },
  approvalDate: { $notNull: true },
  assessmentDate: { $notNull: true },
  approvedBy: { documentId: { $notNull: true } },
  assessmentRequest: { requestStatus: { $in: RELEASED_OWNING_REQUEST_STATUSES } },
} as const);

/** The aliases a caller's query gives the assessment row and the request row it is read through; server constants. */
type ReleasedSqlAliases = { assessment: string; request: string };

type ReleasedSqlFact = (query: Knex.QueryBuilder, aliases: ReleasedSqlAliases) => void;

/*
 * Phase 19.1 (docs/contract-gaps/phase-19.1-notifications.md "Readability"): the same released rule as SQL, one entry
 * per release fact and keyed by RELEASED_ASSESSMENT_FILTERS' own keys, so a fact added to the filters without its SQL
 * form here fails tsc. Each entry is the filter of the same name: the assessment approved, its approval date and its
 * assessment date set (the date that keeps a partially written legacy row out), an approver link present (the shape the
 * analyst queue's `assessmentReleased` uses), and the owning request, which must be the request row the caller reads
 * the assessment through, approved or (Phase 17.1, D-45) closed.
 */
const RELEASED_ASSESSMENT_SQL = Object.freeze({
  assessmentStatus: (query, { assessment }) => {
    query.where(`${assessment}.assessment_status`, "approved");
  },
  approvalDate: (query, { assessment }) => {
    query.whereNotNull(`${assessment}.approval_date`);
  },
  assessmentDate: (query, { assessment }) => {
    query.whereNotNull(`${assessment}.assessment_date`);
  },
  approvedBy: (query, { assessment }) => {
    query.whereExists((approver) => {
      approver.from("csrm_assessments_approved_by_lnk as released_approver")
        .whereRaw("released_approver.csrm_assessment_id = ??", [`${assessment}.id`])
        .select("released_approver.id");
    });
  },
  assessmentRequest: (query, { assessment, request }) => {
    query.whereExists((owning) => {
      owning.from("csrm_assessments_assessment_request_lnk as released_owner")
        .whereRaw("released_owner.csrm_assessment_id = ??", [`${assessment}.id`])
        .whereRaw("released_owner.csrm_assessment_request_id = ??", [`${request}.id`])
        .select("released_owner.id");
    }).whereIn(`${request}.request_status`, [...RELEASED_OWNING_REQUEST_STATUSES]);
  },
} satisfies Record<keyof typeof RELEASED_ASSESSMENT_FILTERS, ReleasedSqlFact>);

const SQL_ALIAS = /^[a-z][a-z0-9_]*$/;

/**
 * The released half as SQL (Phase 19.1-03's released conditions): `builder` keeps only the assessment rows
 * (`assessmentAlias`) that are released, read through their owning request row (`requestAlias`). The twin of
 * RELEASED_ASSESSMENT_FILTERS and isReleasedAssessment; Phase 17.1 widens all three together, here.
 */
export function whereAssessmentReleased(builder: Knex.QueryBuilder, input: { assessmentAlias: string; requestAlias: string }): Knex.QueryBuilder {
  const { assessmentAlias, requestAlias } = input;
  if (!SQL_ALIAS.test(assessmentAlias) || !SQL_ALIAS.test(requestAlias)) throw new Error("Released assessment SQL alias is invalid.");
  const aliases: ReleasedSqlAliases = { assessment: assessmentAlias, request: requestAlias };
  for (const fact of Object.values(RELEASED_ASSESSMENT_SQL)) fact(builder, aliases);
  return builder;
}

/**
 * The readable-now half as SQL (Phase 17 D-22, D-23): `builder` keeps only the assessment rows (`assessmentAlias`) the
 * IdamBox User whose numeric `idambox_users` row id is `viewerId` may read now. It delegates to the participation
 * module's SQL twin (whereViewerMayReadAssessment), with this module's released half for the legacy rule.
 */
export function whereAssessmentReadable(builder: Knex.QueryBuilder, input: { assessmentAlias: string; viewerId: number }): Knex.QueryBuilder {
  if (!SQL_ALIAS.test(input.assessmentAlias)) throw new Error("Released assessment SQL alias is invalid.");
  return whereViewerMayReadAssessment(builder, {
    viewerId: input.viewerId,
    assessmentIdColumn: `${input.assessmentAlias}.id`,
    released: (query, aliases) => {
      whereAssessmentReleased(query, { assessmentAlias: aliases.assessment, requestAlias: aliases.request });
    },
  });
}

/**
 * Both halves as SQL (Phase 19.1's notification readability): released, read through the owning request row
 * (`requestAlias`), and readable now by the viewer whose numeric `idambox_users` row id is `viewerId`. It is the twin of
 * findReadableReleasedAssessment. The parity test in tests/notification-readability.integration.test.ts ("parity:
 * whereReleasedAssessmentReadable …") holds it equal to the Document Service filters over every release fact, and the
 * oracle in tests/assessment-participation.integration.test.ts holds its readable half equal to participationOf. The
 * aliases are the caller's constants and the viewer's id is bound.
 */
export function whereReleasedAssessmentReadable(
  builder: Knex.QueryBuilder,
  input: { assessmentAlias: string; requestAlias: string; viewerId: number },
): Knex.QueryBuilder {
  const { assessmentAlias, requestAlias, viewerId } = input;
  if (!Number.isSafeInteger(viewerId) || viewerId < 1) throw new Error("Released assessment viewer is invalid.");
  whereAssessmentReleased(builder, { assessmentAlias, requestAlias });
  return whereAssessmentReadable(builder, { assessmentAlias, viewerId });
}


/**
 * What a released read loads: the request with its requestor, and who reviewed and released the assessment. Never the
 * generating analyst, which no released read serves (D-23, WR-304). Every read merges PARTICIPATION_POPULATE into it.
 */
export const RELEASED_ASSESSMENT_POPULATE = deepFreeze({
  assessmentRequest: { populate: { requestor: true } },
  reviewedBy: true,
  approvedBy: true,
} as const);

/**
 * Phase 17 (D-22, D-23): the facts both halves are decided from: the request's requestor, every Risk with its current
 * owner and its withdrawal fact (each Risk's scalars, `withdrawnAt` among them), and the approver (a release fact). The
 * gate's `sharedWithParticipantsAt` and the release dates are the assessment's own scalars, which every read returns: no
 * `fields` list is used, because the gate is a private attribute, which a query's `fields` refuses. The gate's
 * `sharedWithParticipantsBy` is audit only and decides nothing, so it is not loaded.
 */
export const PARTICIPATION_POPULATE = deepFreeze({
  assessmentRequest: { populate: { requestor: true } },
  // In risk-number order, so ownRiskIds and participantsOf follow the assessment's order.
  // Phase 17.1 (D-18): and its named executive approver, a participant from the gate on.
  risks: { sort: ["riskNumber:asc"], populate: { riskOwner: true, executiveApprover: true } },
  approvedBy: true,
} as const);

/*
 * Two populate trees merged key by key, so a caller's populate keeps its own relations and gains the facts. A relation
 * loaded whole (`true`) beside a nested populate becomes that nested populate without any `fields` narrowing, so
 * merging never drops a field either side loads.
 */
function mergePopulate(left: unknown, right: unknown): unknown {
  if (!isRecord(left) && !isRecord(right)) return left === true || right === true ? true : structuredClone(right ?? left);
  if (!isRecord(left) || !isRecord(right)) {
    const nested = isRecord(left) ? left : (right as RecordValue);
    const other = isRecord(left) ? right : left;
    if (other !== true) return structuredClone(nested);
    const { fields: _narrowing, ...whole } = nested;
    return structuredClone(whole);
  }
  const merged: RecordValue = {};
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    if (key === "fields") {
      const both = Array.isArray(left.fields) && Array.isArray(right.fields);
      if (both) merged.fields = [...new Set([...(left.fields as unknown[]), ...(right.fields as unknown[])])];
      continue;
    }
    merged[key] = key in left && key in right ? mergePopulate(left[key], right[key]) : structuredClone(key in left ? left[key] : right[key]);
  }
  return merged;
}

/** The caller's populate with the participation facts merged in, as a fresh copy (the store never gets a frozen constant). */
export function withParticipationFacts(populate: RecordValue = {}): RecordValue {
  return mergePopulate(structuredClone(populate), PARTICIPATION_POPULATE) as RecordValue;
}

/**
 * Filters merged into one conjunction object, nested objects merged key by key, so both rules constrain the same
 * relation (the owning request) in one join, exactly as one hand-written filter would. A later value replaces an
 * earlier one only where both are not objects.
 */
export function composeAssessmentFilters(...filters: readonly RecordValue[]): RecordValue {
  const merged: RecordValue = {};
  for (const filter of filters) {
    for (const [key, value] of Object.entries(filter)) {
      const existing = merged[key];
      merged[key] = isRecord(existing) && isRecord(value) ? composeAssessmentFilters(existing, value) : isRecord(value) ? composeAssessmentFilters(value) : value;
    }
  }
  return merged;
}

/**
 * The released half, in memory (the twin of RELEASED_ASSESSMENT_FILTERS): approved with its complete release facts, on
 * an owning request that is approved or (Phase 17.1, D-45) closed.
 */
export function isReleasedAssessment(document: unknown): document is RecordValue {
  if (!isRecord(document) || !isReleased(document)) return false;
  if (document.assessmentDate === null || document.assessmentDate === undefined) return false;
  const request = isRecord(document.assessmentRequest) ? document.assessmentRequest : null;
  return isReleasedOwningRequestStatus(request?.requestStatus);
}

/** `viewer`'s participation in the loaded assessment, or null when its facts were not loaded or are malformed. */
function participationIn(document: RecordValue, viewer: { documentId: string }): Participation | null {
  const facts = participationFactsFrom(document, isReleasedAssessment);
  return facts ? participationOf(viewer.documentId, facts) : null;
}

/**
 * True when `document` is a released assessment `viewer` may read now: the released half, and for a participant the
 * participant rule over its loaded facts (facts the read did not load refuse).
 */
export function isReadableReleasedAssessment(document: unknown, viewer: AssessmentViewer): document is RecordValue {
  if (!isReleasedAssessment(document)) return false;
  if (viewer.kind === "analyst") return true;
  return participationIn(document, viewer)?.mayReadNow === true;
}

type AssessmentDocuments = { findOne: (query: RecordValue) => Promise<RecordValue | null> };

/*
 * Phase 20 (D-06; research §R9; F-B11): the released record kept as released. A released assessment's risks are read
 * through their release baselines before any projection, so a post-release change to a risk never reaches a released
 * read: the participant and analyst released views, the risks and control-implementation reads behind them, Phase 19's
 * released export and the A4 report. Each step is a no-op on an assessment under review, which has no baseline.
 */

/** `risks` of the assessment `assessmentDocumentId` as released (overlayReleaseBaseline per risk, one baseline query). */
export function releasedRisksOf(strapi: unknown, assessmentDocumentId: string, risks: readonly RecordValue[]): Promise<RecordValue[]> {
  return overlayReleaseBaselines(strapi, assessmentDocumentId, risks);
}

/** One risk's control implementations as released: their delivery facts from the risk's baseline when it has one. */
export async function releasedControlImplementationsOf(strapi: unknown, riskDocumentId: string, implementations: readonly RecordValue[]): Promise<RecordValue[]> {
  if (implementations.length === 0) return [...implementations];
  return overlayReleaseBaselineControls(implementations, await loadReleaseBaselineOfRisk(strapi, riskDocumentId));
}

/* A loaded released assessment's risks, when the read loaded them, replaced by their released values in place. */
async function overlayLoadedRisks(strapi: unknown, document: RecordValue, documentId: string): Promise<void> {
  if (!isReleasedAssessment(document) || !Array.isArray(document.risks)) return;
  document.risks = await releasedRisksOf(strapi, documentId, document.risks.filter(isRecord));
}
type RoundDocuments = { count: (query: RecordValue) => Promise<number> };

/** One readable assessment: the document as loaded, the viewer's participation and the derived stage (D-06). */
export type ReadableAssessment = { document: RecordValue; participation: Participation; stage: AssessmentStage };

/**
 * The assessment `documentId` as `viewer` may read it now, or null (D-22 to D-24): one read with the participation facts
 * merged into `populate`, then, for a participant, the participant rule over what came back; an analyst gets the
 * document with an empty participation. The stage asks `rounds` whether a response or (Phase 17.1) an acceptance round is open.
 */
export async function findReadableAssessment(input: {
  documents: AssessmentDocuments;
  rounds: RoundDocuments;
  viewer: AssessmentViewer;
  documentId: string;
  populate?: RecordValue;
  /** Phase 20 (D-06): when given, a released document's loaded risks are read as released (the baselines' store). */
  releasedValues?: unknown;
}): Promise<ReadableAssessment | null> {
  const document = await input.documents.findOne({ documentId: input.documentId, populate: withParticipationFacts(input.populate) });
  if (!isRecord(document)) return null;
  const facts = participationFactsFrom(document, isReleasedAssessment);
  let participation: Participation;
  if (input.viewer.kind === "participant") {
    if (!facts) return null;
    participation = participationOf(input.viewer.documentId, facts);
    if (!participation.mayReadNow) return null;
  } else {
    participation = { parts: [], ownRiskIds: [], approverRiskIds: [], mayReadNow: false, legacy: (facts?.sharedWithParticipantsAt ?? null) === null };
  }
  const openRounds = await input.rounds.count({
    filters: { assessment: { documentId: { $eq: input.documentId } }, kind: { $eq: "response" }, closedAt: { $null: true } },
  });
  // Phase 17.1 (D-47): the open acceptance round, for the stage awaiting-acceptance.
  const openAcceptanceRounds = await input.rounds.count({
    filters: { assessment: { documentId: { $eq: input.documentId } }, kind: { $eq: "acceptance" }, closedAt: { $null: true } },
  });
  const stage = deriveAssessmentStage({
    released: isReleasedAssessment(document),
    responseRoundOpen: openRounds > 0,
    acceptanceRoundOpen: openAcceptanceRounds > 0,
    sharedWithParticipantsAt: facts?.sharedWithParticipantsAt ?? null,
  });
  if (input.releasedValues !== undefined) await overlayLoadedRisks(input.releasedValues, document, input.documentId);
  return { document, participation, stage };
}

/**
 * The released assessment `documentId` as `viewer` may read it, or null: readable now and released. One read with the
 * released filters and the participation facts, then both halves in memory on the record it gets back.
 */
export async function findReadableReleasedAssessment(input: {
  documents: AssessmentDocuments;
  viewer: AssessmentViewer;
  documentId: string;
  populate?: RecordValue;
  /** Phase 20 (D-06): when given, the document's loaded risks are read as released (the baselines' store). */
  releasedValues?: unknown;
}): Promise<RecordValue | null> {
  const document = await input.documents.findOne({
    documentId: input.documentId,
    filters: composeAssessmentFilters(RELEASED_ASSESSMENT_FILTERS),
    populate: withParticipationFacts(input.populate ?? RELEASED_ASSESSMENT_POPULATE),
  });
  if (!isReadableReleasedAssessment(document, input.viewer)) return null;
  if (input.releasedValues !== undefined) await overlayLoadedRisks(input.releasedValues, document, input.documentId);
  return document;
}
