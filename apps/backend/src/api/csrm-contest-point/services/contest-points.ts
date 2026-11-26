/*
 * Phase 17.2 contest points (D-04 to D-10, D-14, D-16, D-19; docs/contract-gaps/phase-17.2-contest-points.md "Targets
 * and Snapshots", "Statuses, the Thread and Undo", "Raising, Replies, Answers, Resolving and Withdrawing", "What
 * Participants and Analysts Read" and "Write Discipline").
 *
 * - Who the caller is (`contestViewerOf`) is decided from the resolved IdamBox User against the loaded assessment: a
 *   current participant (Phase 17 D-22 with 17.1 D-18) in their parts, and a human Security Analyst (the human
 *   analyst read, decided as the human-analyst-only guard decides it). The service identity never reaches here: the
 *   policy refuses it every contest operation (SERVICE_IDENTITY_REFUSED_OPERATIONS, HUMAN_ANALYST_ONLY_OPERATIONS).
 * - Every permission and refusal is 17.2-02's pure decision for the act (contest-rules.ts), and the viewer's allowed
 *   acts on a read call the same functions, so a read never offers what the write refuses. Nothing here restates a rule.
 * - Every write runs in withAssessmentLock (16-04's serialisation, transaction and row lock), never the mutable-
 *   assessment wrapper: an act on a point is not a content edit, so it neither meets the round lock nor withdraws the
 *   review. The open acceptance round is read from the lock's own load (`assessment.openAcceptanceRound`); numbers and
 *   sequences are computed under the lock; a refusal throws before anything is written, so persistence stays as it was.
 * - Points are created only by raising. Entries are appended only by their acts and never updated. A point's cached
 *   `status` is written only by writeCachedContestStatus, from deriveContestPointStatus over its entries, in the
 *   transaction of the entry that changes it. Nothing is ever deleted.
 * - The snapshot is cut from the raiser's participant projection, never from rows, so it never holds more than the
 *   projection disclosed. "No longer part of this assessment" is derived at read time; a withdrawn risk's reason and
 *   actor are never read here, and its time only for the active-risk rule (never served).
 */
import type { Knex } from "knex";

import { ACTIVE_RISK_FILTER, isActiveRisk } from "../../../csrm/active-risk";
import type { ReadinessContestPointFacts } from "../../../csrm/acceptance/readiness";
import { parseReviewLog } from "../../../csrm/acceptance/review-currency";
import { openRiskProposalSummary } from "../../../csrm/ai/risk-proposals/risk-proposals-read";
import { deriveContestPointStatus, lastContestEntry, type ContestEntryKind, type ContestPointStatus, CONTEST_ENTRY_KINDS, CONTEST_POINT_STATUSES } from "../../../csrm/contest-point-status";
import {
  answerDecision,
  closingActDecision,
  CONTEST_PARTS,
  CONTEST_THREAD_PAGE_DEFAULT,
  CONTEST_UNDO_WINDOW_MS,
  raiseDecision,
  replyDecision,
  undoDecision,
  type ContestDecision,
  type ContestInstant,
  type ContestMovedOnFacts,
  type ContestPart,
  type ContestPointLimit,
  type ContestRefusalReason,
} from "../../../csrm/contest-rules";
import { cutContestSnapshot, parseContestSnapshot, type ContestSnapshot, type ParticipantContestProjection } from "../../../csrm/contest-snapshot";
import { contestTargetKey, coveredKeys, type ContestTarget } from "../../../csrm/contest-targets";
import { compareSnapshot, type SnapshotComparison } from "../../../csrm/snapshot-comparison";
import { isHumanSecurityAnalyst } from "../../../policies/csrm-authorization";
import { loadAcceptanceReadFacts } from "../../csrm-assessment/services/acceptance-rounds";
import type { OpenAcceptanceRound } from "../../csrm-assessment/services/acceptance-round-fact";
import { participationFactsFrom, participationOf, PARTICIPANT_PARTS, type ParticipantPart } from "../../csrm-assessment/services/assessment-participation";
import {
  ASSESSMENT_RISK_LIST_POPULATE,
  type ContestFactPoint,
  isRiskBeingPrepared,
  PARTICIPANT_DETAIL_POPULATE,
  projectControlImplementationSummary,
  projectParticipantAssessmentDetail,
  projectParticipantRiskWithDecision,
} from "../../csrm-assessment/services/assessment-scope";
import { isMutableAssessment, withAssessmentLock, type AssessmentMutationStrapi } from "../../csrm-assessment/services/assessment-workflow";
import { findReadableAssessment, isReleasedAssessment } from "../../csrm-assessment/services/released-assessment-read";
import { CSRM_ASSESSMENT_OPERATIONS } from "../../csrm-assessment/operations";
import type { NotificationKind } from "../../csrm-notification/notification-kinds";
import { readContestPointNotifications } from "../../csrm-notification/services/notification-repository";
import { notify, type NotificationAcceptancePart, type NotificationEvent, type NotifyStrapi } from "../../csrm-notification/services/notification-service";

type RecordValue = Record<string, unknown>;

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RISK_UID = "api::csrm-risk.csrm-risk";
const CONTROL_IMPLEMENTATION_UID = "api::csrm-control-implementation.csrm-control-implementation";
const POINT_UID = "api::csrm-contest-point.csrm-contest-point";
const ENTRY_UID = "api::csrm-contest-point.csrm-contest-entry";

/** A page of the store's reads: every read of points, entries or risks pages through at this size. */
const READ_PAGE = 1_000;
const ID_MAX_LENGTH = 255;

type Documents = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  count: (query: RecordValue) => Promise<number>;
  create: (query: { data: RecordValue }) => Promise<RecordValue>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
};

/** What the contest operations need of Strapi: the Document Service and the assessment lock's transaction. */
export type ContestStrapi = AssessmentMutationStrapi;

const documentsOf = (strapi: ContestStrapi, uid: string): Documents => strapi.documents(uid) as unknown as Documents;
const pointDocuments = (strapi: ContestStrapi): Documents => documentsOf(strapi, POINT_UID);
const entryDocuments = (strapi: ContestStrapi): Documents => documentsOf(strapi, ENTRY_UID);

/** The caller: the resolved IdamBox User's documentId and the identity the policy resolved. */
export type ContestCaller = { documentId: string; identity: unknown };

/** The service's clock seam: the server clock by default; a test passes its own. */
export type ContestClock = { now?: () => Date };

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= ID_MAX_LENGTH;
}

function relationId(value: unknown): string | null {
  return isRecord(value) && isId(value.documentId) ? value.documentId : null;
}

function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const at = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Refusals
 * ------------------------------------------------------------------------------------------------------------------- */

const REFUSAL_MESSAGES: Readonly<Record<ContestRefusalReason, string>> = Object.freeze({
  NOT_A_PARTICIPANT: "CSRM contest points are limited to the assessment's participants.",
  SEND_BACK_NOT_PERMITTED: "CSRM assessment can be sent back only by a risk owner or executive approver.",
  OWN_REQUEST: "CSRM contest points on your own request cannot be answered by you.",
  CONTEST_POINT_NOT_RAISER: "CSRM contest point can be resolved, withdrawn or undone only by its raiser.",
  ASSESSMENT_NOT_MUTABLE: "CSRM assessment is not mutable.",
  ACTOR_IS_RISK_OWNER: "CSRM contest point cannot be answered by an owner of one of the assessment's risks.",
  ACTOR_IS_EXECUTIVE_APPROVER: "CSRM contest point cannot be answered by an executive approver of one of the assessment's risks.",
  ACCEPTANCE_ROUND_NOT_OPEN: "CSRM assessment has no acceptance round open.",
  ACCEPTANCE_ROUND_CHANGED: "CSRM acceptance round has changed since it was read.",
  ACCEPTANCE_ROUND_OPEN: "CSRM contest point cannot be answered changed while an acceptance round is open.",
  CONTEST_POINT_CLOSED: "CSRM contest point is resolved or withdrawn.",
  CONTEST_POINT_CHANGED: "CSRM contest point has changed since it was read.",
  CONTEST_POINT_NOT_ANSWERED: "CSRM contest point has not been answered.",
  CONTEST_POINT_LIMIT: "CSRM contest point limit is reached.",
  SEND_BACK_NEEDS_OPEN_POINT: "CSRM assessment can be sent back only with an open contest point of yours in the round.",
  UNDO_NOT_AVAILABLE: "CSRM contest point act can no longer be undone.",
});

const NOT_FOUND_MESSAGE = "CSRM contest point was not found.";
const ASSESSMENT_NOT_FOUND_MESSAGE = "CSRM assessment was not found.";
const INVALID_MESSAGE = "CSRM contest point data is invalid.";
const ACCESS_DENIED_MESSAGE = "CSRM FunctionAPI access is denied.";

/** A contest act's refusal: its status, safe message, closed reason (null for a 400, a 404 or a no-grant 403) and limit. */
export class ContestPointError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409,
    message: string,
    public readonly reason: ContestRefusalReason | null = null,
    public readonly details?: Readonly<{ limit: ContestPointLimit }>,
  ) {
    super(message);
    this.name = "ContestPointError";
  }
}

function notFound(message = NOT_FOUND_MESSAGE): never {
  throw new ContestPointError(404, message);
}

/** Throws a decision's refusal (nothing has been written), or returns when it allows the act. */
function enforce(decision: ContestDecision): void {
  if (decision.allowed) return;
  if (decision.reason !== null) throw new ContestPointError(decision.status, REFUSAL_MESSAGES[decision.reason], decision.reason, decision.details);
  if (decision.status === 404) notFound();
  if (decision.status === 400) throw new ContestPointError(400, INVALID_MESSAGE);
  throw new ContestPointError(decision.status, ACCESS_DENIED_MESSAGE);
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The viewer
 * ------------------------------------------------------------------------------------------------------------------- */

/** Who the caller is in one assessment, as every contest decision reads it. */
export type ContestViewerFacts = Readonly<{
  callerId: string;
  /** Holds the assessment read through the human Security Analyst role (never the Agent role). */
  isHumanAnalyst: boolean;
  /** A current participant who may read the assessment now. */
  isParticipant: boolean;
  /** A current participant, or a human Security Analyst (the analyst read). */
  mayRead: boolean;
  /** The participant parts held now, in their order. */
  participantParts: readonly ParticipantPart[];
  /**
   * The parts the caller acts in: a participant's parts (a requesting analyst acts in the requestor part, 19.1 D-08), or
   * the Security Analyst's for an analyst who takes no part.
   */
  actingParts: readonly ContestPart[];
  isRequestorOfRequest: boolean;
  isRiskOwnerOnAssessment: boolean;
  isExecutiveApproverOnAssessment: boolean;
}>;

/** Whether the caller acts on `operation`'s assessments as a human Security Analyst (the analyst read). */
async function isHumanAnalystCaller(strapi: ContestStrapi, caller: ContestCaller): Promise<boolean> {
  return isHumanSecurityAnalyst(strapi as never, caller.identity, CSRM_ASSESSMENT_OPERATIONS.findOne);
}

/* A caller who may not read the assessment: every act refuses them with the missing assessment's 404 first. */
function unreadableViewer(callerId: string): ContestViewerFacts {
  return {
    callerId, isHumanAnalyst: false, isParticipant: false, mayRead: false, participantParts: [], actingParts: [],
    isRequestorOfRequest: false, isRiskOwnerOnAssessment: false, isExecutiveApproverOnAssessment: false,
  };
}

/**
 * The caller's facts over one loaded assessment, which must carry the participation facts (PARTICIPATION_POPULATE or
 * assessmentReleasePopulate). Participation is current: today's requestor, owners and approvers. BC-04: when the facts
 * do not parse (an assessment without its request, which only stored data reaches), nobody can be a participant, so a
 * caller who is not a human Security Analyst may not read it and reads the missing assessment's 404 before anything
 * else, as the participant read answers it; for a human Security Analyst it stays a malformed record.
 */
export function contestViewerOf(document: RecordValue, callerId: string, isHumanAnalyst: boolean): ContestViewerFacts {
  const facts = participationFactsFrom(document, isReleasedAssessment);
  if (!facts && !isHumanAnalyst) return unreadableViewer(callerId);
  if (!facts) throw new Error("CSRM assessment participation facts are malformed.");
  const participation = participationOf(callerId, facts);
  const isParticipant = participation.parts.length > 0 && participation.mayReadNow;
  const participantParts = PARTICIPANT_PARTS.filter((part) => participation.parts.includes(part));
  return {
    callerId,
    isHumanAnalyst,
    isParticipant,
    mayRead: isParticipant || isHumanAnalyst,
    participantParts: isParticipant ? participantParts : [],
    actingParts: isParticipant ? [...participantParts] : isHumanAnalyst ? ["security-analyst"] : [],
    isRequestorOfRequest: facts.requestorId === callerId,
    isRiskOwnerOnAssessment: participation.ownRiskIds.length > 0,
    isExecutiveApproverOnAssessment: participation.approverRiskIds.length > 0,
  };
}

/** The decision functions' viewer: the service identity never reaches the service (the policy refuses it). */
function decisionViewer(viewer: ContestViewerFacts) {
  return { isServiceIdentity: false, mayRead: viewer.mayRead, isParticipant: viewer.isParticipant, isHumanAnalyst: viewer.isHumanAnalyst };
}

/**
 * The reads' viewer: a human Security Analyst reads through the analyst read; anyone else through 17-07's record-read
 * check as a participant, so Maya, a former participant and a participant before the gate get the missing record's 404.
 */
export async function loadContestViewer(strapi: ContestStrapi, assessmentDocumentId: string, caller: ContestCaller): Promise<{ viewer: ContestViewerFacts; document: RecordValue }> {
  if (!isId(assessmentDocumentId) || !isId(caller.documentId)) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
  const isHumanAnalyst = await isHumanAnalystCaller(strapi, caller);
  const readable = await findReadableAssessment({
    documents: documentsOf(strapi, ASSESSMENT_UID),
    rounds: documentsOf(strapi, ROUND_UID),
    viewer: isHumanAnalyst ? { kind: "analyst" } : { kind: "participant", documentId: caller.documentId },
    documentId: assessmentDocumentId,
  });
  if (!readable) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
  const viewer = contestViewerOf(readable.document, caller.documentId, isHumanAnalyst);
  if (!viewer.mayRead) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
  return { viewer, document: readable.document };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The participant-visible content now (17-07's projector)
 * ------------------------------------------------------------------------------------------------------------------- */

/**
 * The assessment as its participants read it now, through the participant reads' own projections: the participant
 * detail, the active Risks with their decision blocks (a Risk being prepared masked) and each readable Risk's control
 * implementations. Every viewer's snapshot and comparison is built from this one projection; inside a lock its reads
 * join the lock's transaction.
 */
export async function loadParticipantProjection(
  strapi: ContestStrapi,
  assessmentDocumentId: string,
  viewerId: string,
  options: { includeWithdrawnRisks?: boolean } = {},
): Promise<ParticipantContestProjection | null> {
  const readable = await findReadableAssessment({
    documents: documentsOf(strapi, ASSESSMENT_UID),
    rounds: documentsOf(strapi, ROUND_UID),
    viewer: { kind: "analyst" },
    documentId: assessmentDocumentId,
    populate: structuredClone(PARTICIPANT_DETAIL_POPULATE) as RecordValue,
  });
  if (!readable) return null;
  const facts = await loadAcceptanceReadFacts(strapi as never, assessmentDocumentId);
  const acceptance = { facts, viewerId };
  const assessment = projectParticipantAssessmentDetail(readable, null, acceptance);
  const preparing = new Set((await openRiskProposalSummary(strapi as never, assessmentDocumentId)).openByRisk.map((entry) => entry.riskId));
  const released = readable.stage === "released";
  const riskDocuments: RecordValue[] = [];
  for (let start = 0; ; start += READ_PAGE) {
    const page = await documentsOf(strapi, RISK_UID).findMany({
      // 17.2-07 (D-14): the analyst's acceptance read compares a withdrawal's void too, so it reads the withdrawn Risks
      // through the same projections; participants never read them (17.1 D-39).
      filters: options.includeWithdrawnRisks === true
        ? { assessment: { documentId: { $eq: assessmentDocumentId } } }
        : { assessment: { documentId: { $eq: assessmentDocumentId } }, ...ACTIVE_RISK_FILTER },
      populate: ASSESSMENT_RISK_LIST_POPULATE,
      sort: ["riskNumber:asc"],
      start,
      limit: READ_PAGE,
    });
    riskDocuments.push(...page);
    if (page.length < READ_PAGE) break;
  }
  const risks: RecordValue[] = [];
  const readableRiskIds: string[] = [];
  for (const risk of riskDocuments.filter((candidate) => options.includeWithdrawnRisks === true || isActiveRisk(candidate))) {
    const beingPrepared = isRiskBeingPrepared(risk, preparing);
    risks.push(projectParticipantRiskWithDecision(risk, { beingPrepared, released, acceptance }));
    if (!beingPrepared && isId(risk.documentId)) readableRiskIds.push(risk.documentId);
  }
  const controlImplementationsByRisk: Record<string, RecordValue[]> = {};
  if (readableRiskIds.length > 0) {
    for (let start = 0; ; start += READ_PAGE) {
      const page = await documentsOf(strapi, CONTROL_IMPLEMENTATION_UID).findMany({
        filters: { risk: { documentId: { $in: readableRiskIds } } },
        populate: { control: true, controlOwner: true, risk: { fields: ["documentId"] } },
        sort: ["id:asc"],
        start,
        limit: READ_PAGE,
      });
      for (const implementation of page) {
        const riskId = relationId(implementation.risk);
        if (riskId === null) continue;
        (controlImplementationsByRisk[riskId] ??= []).push(projectControlImplementationSummary(implementation));
      }
      if (page.length < READ_PAGE) break;
    }
  }
  return { assessment, risks, controlImplementationsByRisk };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The stored points and entries
 * ------------------------------------------------------------------------------------------------------------------- */

/** One stored point as the projections read it. A withdrawn risk's reason and actor are never loaded (its time only for the active-risk rule). */
export type StoredContestPoint = Readonly<{
  documentId: string;
  number: number;
  status: ContestPointStatus;
  roundNumber: number | null;
  raisedById: string | null;
  raisedByName: string | null;
  raiserParts: readonly ContestPart[];
  raisedAt: string;
  targetKind: string;
  targetField: string | null;
  riskId: string | null;
  riskWithdrawn: boolean;
  controlImplementationId: string | null;
  snapshot: ContestSnapshot | null;
  reason: string;
  followsUpNumber: number | null;
}>;

/** One stored entry as the projections read it. */
export type StoredContestEntry = Readonly<{
  pointDocumentId: string;
  sequence: number;
  kind: ContestEntryKind;
  authorId: string | null;
  authorName: string | null;
  authorParts: readonly ContestPart[];
  body: string | null;
  answerOutcome: "changed" | "kept" | null;
  viaUndo: boolean;
  postedAt: string;
}>;

const POINT_POPULATE = {
  round: { fields: ["number"] },
  raisedBy: { fields: ["documentId", "displayName"] },
  // Only the active-risk rule's fact: the withdrawal's reason and actor are never read for a point (D-10).
  risk: { fields: ["documentId", "withdrawnAt"] },
  controlImplementation: { fields: ["documentId"] },
  followsUp: { fields: ["number"] },
} as const;

const ENTRY_POPULATE = {
  point: { fields: ["documentId"] },
  author: { fields: ["documentId", "displayName"] },
} as const;

function malformed(): never {
  throw new Error("CSRM contest point state is malformed.");
}

function partsOf(value: unknown): ContestPart[] {
  if (!Array.isArray(value)) return [];
  return CONTEST_PARTS.filter((part) => value.includes(part));
}

function storedPointOf(row: RecordValue): StoredContestPoint {
  const status = row.status;
  if (!isId(row.documentId) || !Number.isSafeInteger(row.number) || !(CONTEST_POINT_STATUSES as readonly unknown[]).includes(status)) malformed();
  const raisedAt = iso(row.raisedAt);
  if (raisedAt === null || typeof row.targetKind !== "string" || typeof row.reason !== "string") malformed();
  const risk = isRecord(row.risk) ? row.risk : null;
  const round = isRecord(row.round) ? row.round : null;
  const followsUp = isRecord(row.followsUp) ? row.followsUp : null;
  return {
    documentId: row.documentId,
    number: row.number as number,
    status: status as ContestPointStatus,
    roundNumber: round && Number.isSafeInteger(round.number) ? round.number as number : null,
    raisedById: relationId(row.raisedBy),
    raisedByName: isRecord(row.raisedBy) && typeof row.raisedBy.displayName === "string" ? row.raisedBy.displayName : null,
    raiserParts: partsOf(row.raiserParts),
    raisedAt,
    targetKind: row.targetKind,
    targetField: typeof row.targetField === "string" ? row.targetField : null,
    riskId: relationId(risk),
    riskWithdrawn: risk !== null && !isActiveRisk(risk),
    controlImplementationId: relationId(row.controlImplementation),
    snapshot: parseContestSnapshot(row.targetSnapshot),
    reason: row.reason,
    followsUpNumber: followsUp && Number.isSafeInteger(followsUp.number) ? followsUp.number as number : null,
  };
}

function storedEntryOf(row: RecordValue): StoredContestEntry {
  const pointDocumentId = relationId(row.point);
  const postedAt = iso(row.postedAt);
  if (pointDocumentId === null || postedAt === null || !Number.isSafeInteger(row.sequence) || !(CONTEST_ENTRY_KINDS as readonly unknown[]).includes(row.kind)) malformed();
  return {
    pointDocumentId,
    sequence: row.sequence as number,
    kind: row.kind as ContestEntryKind,
    authorId: relationId(row.author),
    authorName: isRecord(row.author) && typeof row.author.displayName === "string" ? row.author.displayName : null,
    authorParts: partsOf(row.authorParts),
    body: typeof row.body === "string" ? row.body : null,
    answerOutcome: row.answerOutcome === "changed" || row.answerOutcome === "kept" ? row.answerOutcome : null,
    viaUndo: row.viaUndo === true,
    postedAt,
  };
}

async function everyPage(read: (start: number) => Promise<RecordValue[]>): Promise<RecordValue[]> {
  const rows: RecordValue[] = [];
  for (let start = 0; ; start += READ_PAGE) {
    const page = await read(start);
    rows.push(...page);
    if (page.length < READ_PAGE) break;
  }
  return rows;
}

/**
 * Every point of the assessment, by number, with every entry of each in sequence order. Points are listed by the
 * assessment and resolved from their snapshot ids, never filtered through the control implementation relation
 * (research Pitfall 3), so a point on a removed implementation is never lost.
 */
export async function loadContestPointsForAssessment(strapi: ContestStrapi, assessmentDocumentId: string): Promise<Array<{ point: StoredContestPoint; entries: StoredContestEntry[] }>> {
  const points = (await everyPage((start) => pointDocuments(strapi).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
    populate: POINT_POPULATE,
    sort: ["number:asc"],
    start,
    limit: READ_PAGE,
  }))).map(storedPointOf);
  const entries = (await everyPage((start) => entryDocuments(strapi).findMany({
    filters: { point: { assessment: { documentId: { $eq: assessmentDocumentId } } } },
    populate: ENTRY_POPULATE,
    sort: ["sequence:asc", "id:asc"],
    start,
    limit: READ_PAGE,
  }))).map(storedEntryOf);
  const byPoint = new Map<string, StoredContestEntry[]>();
  for (const entry of entries) {
    const list = byPoint.get(entry.pointDocumentId) ?? [];
    list.push(entry);
    byPoint.set(entry.pointDocumentId, list);
  }
  return points.map((point) => ({ point, entries: (byPoint.get(point.documentId) ?? []).sort((left, right) => left.sequence - right.sequence) }));
}

/**
 * Phase 17.2 (D-12; 17.2-06): the points as both readiness projections read them: number, cached status and the target
 * label the stored snapshot holds, null when the snapshot fails the closed parser (17.2-02 decision 12).
 */
export function readinessContestPointsOf(points: ReadonlyArray<{ point: StoredContestPoint }>): ReadinessContestPointFacts[] {
  return points.map(({ point }) => ({ number: point.number, status: point.status, targetLabel: point.snapshot?.target.label ?? null }));
}

/**
 * Phase 17.2 (D-10, D-16; 17.2-07): the points as the detail reads count them (assessment-scope.ts's projectContestFacts):
 * the cached status, the target key and risk, whether the target left the assessment, the round and the raiser.
 */
export function contestFactPointsOf(points: ReadonlyArray<{ point: StoredContestPoint }>): ContestFactPoint[] {
  return points.map(({ point }) => {
    const target = projectTarget(point);
    return {
      status: point.status,
      key: target.key,
      riskId: target.riskId,
      leftAssessment: leftAssessmentOf(point),
      roundNumber: point.roundNumber,
      raisedById: point.raisedById,
    };
  });
}

/** One point of the assessment by number, with its entries, or null. */
async function loadContestPoint(strapi: ContestStrapi, assessmentDocumentId: string, pointNumber: number): Promise<{ point: StoredContestPoint; entries: StoredContestEntry[] } | null> {
  const rows = await pointDocuments(strapi).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, number: { $eq: pointNumber } },
    populate: POINT_POPULATE,
    limit: 1,
  });
  if (rows.length === 0) return null;
  const point = storedPointOf(rows[0]);
  const entries = (await everyPage((start) => entryDocuments(strapi).findMany({
    filters: { point: { documentId: { $eq: point.documentId } } },
    populate: ENTRY_POPULATE,
    sort: ["sequence:asc"],
    start,
    limit: READ_PAGE,
  }))).map(storedEntryOf);
  return { point, entries };
}

/**
 * The only update of a point in the code base (Write Discipline): its cached status, from the one fold over its
 * entries, in the transaction of the entry that changed them. Nothing else of a point is ever written after creation.
 */
async function writeCachedContestStatus(strapi: ContestStrapi, pointDocumentId: string, entries: readonly StoredContestEntry[]): Promise<ContestPointStatus> {
  const status = deriveContestPointStatus(entries);
  await pointDocuments(strapi).update({ documentId: pointDocumentId, data: { status } });
  return status;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Projections
 * ------------------------------------------------------------------------------------------------------------------- */

export type ContestTargetView = {
  kind: string;
  field: string | null;
  key: string | null;
  label: string | null;
  riskId: string | null;
  riskNumber: string | null;
  controlImplementationId: string | null;
  controlName: string | null;
};

export type ContestEntryView = {
  sequence: number;
  kind: ContestEntryKind;
  authorName: string | null;
  authorParts: ContestPart[];
  body: string | null;
  answerOutcome: "changed" | "kept" | null;
  viaUndo: boolean;
  postedAt: string;
  replacedAt: string | null;
};

export type ContestPointSummaryView = {
  number: number;
  status: ContestPointStatus;
  target: ContestTargetView;
  leftAssessment: boolean;
  reason: string;
  raisedBy: { name: string | null };
  raiserParts: ContestPart[];
  roundNumber: number | null;
  raisedAt: string;
  latestAnswer: { outcome: "changed" | "kept"; byName: string | null; at: string } | null;
  replyCount: number;
  followsUpNumber: number | null;
};

type ActVerdict = { allowed: boolean; reason?: ContestRefusalReason };

export type ContestViewerActs = {
  reply: ActVerdict;
  answer: ActVerdict & { outcomes: Array<"changed" | "kept"> };
  resolve: ActVerdict;
  withdraw: ActVerdict;
  undo: ActVerdict & { until?: string };
};

export type ContestSnapshotView = {
  fields: Array<{ key: string; value: unknown }>;
  controlImplementations: Array<{ id: string; controlNumber: string | null; controlName: string | null; fields: Array<{ key: string; value: unknown }> }>;
};

export type ContestPointDetailView = ContestPointSummaryView & {
  snapshot: ContestSnapshotView | null;
  comparison: SnapshotComparison | null;
  thread: { entries: ContestEntryView[]; earlierCount: number };
  viewerActs: ContestViewerActs;
};

/** The stored target as the request named it, from the snapshot (which keeps every id) or, failing that, the point. */
function targetOf(point: StoredContestPoint): ContestTarget | null {
  const snapshotTarget = point.snapshot?.target;
  const kind = snapshotTarget?.kind ?? point.targetKind;
  const field = snapshotTarget ? snapshotTarget.field : point.targetField;
  const riskId = snapshotTarget ? snapshotTarget.riskId : point.riskId;
  const controlImplementationId = snapshotTarget ? snapshotTarget.controlImplementationId : point.controlImplementationId;
  if (kind === "assessment-field" && field) return { kind, field };
  if (kind === "risk" && riskId) return { kind, riskId };
  if (kind === "risk-field" && riskId && field) return { kind, riskId, field };
  if (kind === "control-implementation" && riskId && controlImplementationId) return { kind, riskId, controlImplementationId };
  return null;
}

function projectTarget(point: StoredContestPoint): ContestTargetView {
  const target = targetOf(point);
  const stored = point.snapshot?.target;
  return {
    kind: stored?.kind ?? point.targetKind,
    field: stored ? stored.field : point.targetField,
    key: target === null ? null : contestTargetKey(target),
    // A label is null only when the stored snapshot fails the closed parser (it fails safe, never a guess).
    label: stored?.label ?? null,
    riskId: stored ? stored.riskId : point.riskId,
    riskNumber: stored?.riskNumber ?? null,
    controlImplementationId: stored ? stored.controlImplementationId : point.controlImplementationId,
    controlName: stored?.controlName ?? null,
  };
}

/** "No longer part of this assessment" (D-10), derived at read time: a removed implementation, or a withdrawn risk. */
function leftAssessmentOf(point: StoredContestPoint): boolean {
  return (point.targetKind === "control-implementation" && point.controlImplementationId === null) || point.riskWithdrawn;
}

/** Each entry as served; an answer a later answer supersedes carries the later one's time (D-08). */
export function projectContestEntry(entry: StoredContestEntry, entries: readonly StoredContestEntry[]): ContestEntryView {
  const later = entry.kind === "answer"
    ? entries.filter((candidate) => candidate.kind === "answer" && candidate.sequence > entry.sequence).sort((left, right) => left.sequence - right.sequence)[0]
    : undefined;
  return {
    sequence: entry.sequence,
    kind: entry.kind,
    authorName: entry.authorName,
    authorParts: [...entry.authorParts],
    body: entry.body,
    answerOutcome: entry.answerOutcome,
    viaUndo: entry.viaUndo,
    postedAt: entry.postedAt,
    replacedAt: later?.postedAt ?? null,
  };
}

export function projectContestPointSummary(point: StoredContestPoint, entries: readonly StoredContestEntry[]): ContestPointSummaryView {
  const answers = entries.filter((entry) => entry.kind === "answer");
  const latest = lastContestEntry(answers);
  return {
    number: point.number,
    status: point.status,
    target: projectTarget(point),
    leftAssessment: leftAssessmentOf(point),
    reason: point.reason,
    raisedBy: { name: point.raisedByName },
    raiserParts: [...point.raiserParts],
    roundNumber: point.roundNumber,
    raisedAt: point.raisedAt,
    latestAnswer: latest && latest.answerOutcome ? { outcome: latest.answerOutcome, byName: latest.authorName, at: latest.postedAt } : null,
    replyCount: entries.filter((entry) => entry.kind === "reply").length,
    followsUpNumber: point.followsUpNumber,
  };
}

function verdict(decision: ContestDecision): ActVerdict {
  return decision.allowed ? { allowed: true } : decision.reason === null ? { allowed: false } : { allowed: false, reason: decision.reason };
}

/** What the writes' decisions read of the assessment now. */
type LockedActContext = Readonly<{ released: boolean; openRound: OpenAcceptanceRound | null; now: Date }>;

/** What every act's decision reads of the assessment now, with what its review and rounds recorded (undo's R1 facts). */
type ActContext = LockedActContext & Readonly<{ movedOn: ContestMovedOnFacts }>;

/* One acceptance round as the contexts read it: its number, opening and close. */
type AcceptanceRoundRow = Readonly<{ documentId: string | null; number: number | null; openedAt: ContestInstant | null; closedAt: ContestInstant | null }>;

function instantOrNull(value: unknown): ContestInstant | null {
  return typeof value === "string" || typeof value === "number" || value instanceof Date ? value : null;
}

/*
 * Every acceptance round of the assessment, in one paged read (inside a lock it joins the lock's transaction). A round
 * with no readable opening keeps a null `openedAt`, which undo's rule reads as moved on (fails closed).
 */
async function loadAcceptanceRoundRows(strapi: ContestStrapi, assessmentDocumentId: string): Promise<AcceptanceRoundRow[]> {
  const rows = await everyPage((start) => documentsOf(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: "acceptance" } },
    fields: ["documentId", "number", "openedAt", "closedAt"],
    sort: ["number:asc"],
    start,
    limit: READ_PAGE,
  }));
  return rows.map((row) => ({
    documentId: isId(row.documentId) ? row.documentId : null,
    number: Number.isSafeInteger(row.number) ? row.number as number : null,
    openedAt: instantOrNull(row.openedAt),
    closedAt: row.closedAt === null || row.closedAt === undefined ? null : instantOrNull(row.closedAt) ?? "",
  }));
}

/*
 * R1 (17.2-PLAN-CHECK ruling 41; the record's amendment of 2026-11-18): the facts undo reads, from the assessment as
 * loaded (its 17.1 review log, null when it does not parse) and its acceptance rounds. One read per source, never one
 * per point.
 */
function movedOnFactsOf(assessment: RecordValue, rounds: readonly AcceptanceRoundRow[]): ContestMovedOnFacts {
  const log = parseReviewLog(assessment.reviewLog);
  return {
    reviewLog: log.readable ? log.entries.map((entry) => ({ action: entry.action, at: entry.at })) : null,
    acceptanceRounds: rounds.map((round) => ({ openedAt: round.openedAt, closedAt: round.closedAt })),
  };
}

function lastSequenceOf(entries: readonly StoredContestEntry[]): number {
  return lastContestEntry(entries)?.sequence ?? 0;
}

function addWindow(at: string): string {
  return new Date(Date.parse(at) + CONTEST_UNDO_WINDOW_MS).toISOString();
}

/* The point's last entry as undo reads it, or null. */
function undoLastEntry(entries: readonly StoredContestEntry[]) {
  const last = lastContestEntry(entries);
  return last === null ? null : { sequence: last.sequence, kind: last.kind, authorId: last.authorId ?? "", postedAt: last.postedAt, viaUndo: last.viaUndo };
}

/*
 * The undo the viewer may take now, built as the write builds it (BC-05): the closing acts' refusals before every state
 * check first (beforeStateChecks over the withdrawal's decision), then undoDecision with R1's facts: the raise's Undo
 * while the point has no entry, else the last entry's.
 */
function undoOf(viewer: ContestViewerFacts, point: StoredContestPoint, entries: readonly StoredContestEntry[], context: ActContext): ContestDecision {
  const lastSequence = lastSequenceOf(entries);
  const before = beforeStateChecks(closingActDecision({
    act: "withdraw",
    viewer: { ...decisionViewer(viewer), isRaiser: point.raisedById === viewer.callerId },
    released: context.released,
    status: point.status,
    expectedSequence: lastSequence,
    lastSequence,
  }));
  if (!before.allowed) return before;
  const last = undoLastEntry(entries);
  return undoDecision({
    now: context.now,
    viewer: decisionViewer(viewer),
    released: context.released,
    lastEntry: last,
    callerId: viewer.callerId,
    expectedSequence: last?.sequence ?? 0,
    movedOn: context.movedOn,
    ...(last === null ? { viaUndoRaise: { raisedAt: point.raisedAt, raisedById: point.raisedById ?? "", entryCount: entries.length } } : {}),
  });
}

/** The viewer's allowed acts on the point now, from the same decisions the writes call (D-16). */
function viewerActsOf(viewer: ContestViewerFacts, point: StoredContestPoint, entries: readonly StoredContestEntry[], context: ActContext): ContestViewerActs {
  const lastSequence = lastSequenceOf(entries);
  const base = { released: context.released, status: point.status, expectedSequence: lastSequence, lastSequence };
  const closingViewer = { ...decisionViewer(viewer), isRaiser: point.raisedById === viewer.callerId };
  const answerViewer = {
    ...decisionViewer(viewer),
    isRequestorOfRequest: viewer.isRequestorOfRequest,
    isRiskOwnerOnAssessment: viewer.isRiskOwnerOnAssessment,
    isExecutiveApproverOnAssessment: viewer.isExecutiveApproverOnAssessment,
  };
  const answers = (["changed", "kept"] as const).map((outcome) => ({
    outcome,
    decision: answerDecision({ ...base, viewer: answerViewer, outcome, roundOpen: context.openRound !== null }),
  }));
  const outcomes = answers.filter((answer) => answer.decision.allowed).map((answer) => answer.outcome);
  const kept = answers[1].decision;
  const undo = undoOf(viewer, point, entries, context);
  const last = lastContestEntry(entries);
  return {
    reply: verdict(replyDecision({ ...base, viewer: decisionViewer(viewer), replyCount: entries.filter((entry) => entry.kind === "reply").length })),
    answer: { ...(outcomes.length > 0 ? { allowed: true } : verdict(kept)), outcomes },
    resolve: verdict(closingActDecision({ ...base, act: "resolve", viewer: closingViewer })),
    withdraw: verdict(closingActDecision({ ...base, act: "withdraw", viewer: closingViewer })),
    undo: undo.allowed ? { allowed: true, until: addWindow(last === null ? point.raisedAt : last.postedAt) } : verdict(undo),
  };
}

function snapshotViewOf(snapshot: ContestSnapshot): ContestSnapshotView {
  // A field the current participant field set no longer holds is never re-disclosed (research A3).
  const scope = snapshot.target.kind === "assessment-field" ? "assessment" : snapshot.target.kind === "control-implementation" ? "control-implementation" : "risk";
  const current = new Set(coveredKeys(scope));
  const implementationKeys = new Set(coveredKeys("control-implementation"));
  return {
    fields: snapshot.fields.filter((field) => current.has(field.key)).map((field) => ({ key: field.key, value: field.value })),
    controlImplementations: (snapshot.controlImplementations ?? []).map((implementation) => ({
      id: implementation.id,
      controlNumber: implementation.controlNumber,
      controlName: implementation.controlName,
      fields: implementation.fields.filter((field) => implementationKeys.has(field.key)).map((field) => ({ key: field.key, value: field.value })),
    })),
  };
}

/* The stored snapshot against the same target cut now from the participant projection; null when it cannot be cut. */
function comparisonOf(point: StoredContestPoint, projection: ParticipantContestProjection | null): SnapshotComparison | null {
  if (leftAssessmentOf(point) || point.snapshot === null || projection === null) return null;
  const target = targetOf(point);
  if (target === null) return null;
  const now = cutContestSnapshot({ target, projection });
  return now.ok ? compareSnapshot({ before: point.snapshot, now: now.snapshot }) : null;
}

/** The thread page: entries before `entriesBefore` (all when null), the newest `pageSize` of them, oldest first. */
function threadOf(entries: readonly StoredContestEntry[], page: { entriesBefore: number | null; entriesPageSize: number }): { entries: ContestEntryView[]; earlierCount: number } {
  const before = entries.filter((entry) => page.entriesBefore === null || entry.sequence < page.entriesBefore);
  const shown = before.slice(Math.max(0, before.length - page.entriesPageSize));
  return { entries: shown.map((entry) => projectContestEntry(entry, entries)), earlierCount: before.length - shown.length };
}

export function projectContestPointDetail(input: {
  viewer: ContestViewerFacts;
  point: StoredContestPoint;
  entries: readonly StoredContestEntry[];
  projection: ParticipantContestProjection | null;
  context: ActContext;
  page?: { entriesBefore: number | null; entriesPageSize: number };
}): ContestPointDetailView {
  const { viewer, point, entries, projection, context } = input;
  return {
    ...projectContestPointSummary(point, entries),
    snapshot: point.snapshot === null ? null : snapshotViewOf(point.snapshot),
    comparison: comparisonOf(point, projection),
    thread: threadOf(entries, input.page ?? { entriesBefore: null, entriesPageSize: CONTEST_THREAD_PAGE_DEFAULT }),
    viewerActs: viewerActsOf(viewer, point, entries, context),
  };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Raise (D-04, D-06)
 * ------------------------------------------------------------------------------------------------------------------- */

export type RaiseContestPointInput = Readonly<{ roundNumber: number; target: ContestTarget; reason: string; followsUpPointNumber: number | null }>;

/* The lock's facts every write reads: who the caller is, whether the assessment is released and the open round. */
function lockedContext(assessment: RecordValue, caller: ContestCaller, isHumanAnalyst: boolean, now: Date): { viewer: ContestViewerFacts; context: LockedActContext } {
  return {
    viewer: contestViewerOf(assessment, caller.documentId, isHumanAnalyst),
    context: { released: !isMutableAssessment(assessment), openRound: (assessment.openAcceptanceRound ?? null) as OpenAcceptanceRound | null, now },
  };
}

/*
 * A write's context with undo's R1 facts, read under the act's lock and in its transaction: the review log from the
 * locked assessment and the assessment's acceptance rounds in one read. Only the acts that decide or serve an undo
 * read them (raise, resolve, withdraw and undo).
 */
async function withMovedOnFacts(strapi: ContestStrapi, assessmentDocumentId: string, assessment: RecordValue, context: LockedActContext): Promise<ActContext> {
  return { ...context, movedOn: movedOnFactsOf(assessment, await loadAcceptanceRoundRows(strapi, assessmentDocumentId)) };
}

/*
 * Phase 17.2 (D-17, D-18; docs/contract-gaps/phase-17.2-contest-points.md "Notifications"): the contest acts tell
 * through Phase 19.1's service, inside their own withAssessmentLock transaction (notify refuses to run outside one), so
 * a notification exists exactly when its act does. The request is read from the locked assessment, before anything is
 * written: an assessment without its request is refused as missing. A caller who is not a human Security Analyst never
 * reaches here on one (contestViewerOf reads them as unable to read it, BC-04).
 */
function requestOfLocked(assessment: RecordValue): string {
  const requestDocumentId = isRecord(assessment.assessmentRequest) ? relationId(assessment.assessmentRequest) : null;
  if (requestDocumentId === null) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
  return requestDocumentId;
}

/** One contest notification about the locked assessment, by `actor`, at `now`, in the act's transaction. */
async function tellContest(strapi: ContestStrapi, event: NotificationEvent): Promise<void> {
  await notify(strapi as unknown as NotifyStrapi, event);
}

/* The order a raiser's part is chosen in for the notifications told to them (the record's "Notifications"). */
const RAISER_PART_ORDER: readonly NotificationAcceptancePart[] = ["risk-owner", "executive-approver", "requestor"];

/**
 * The point's raiser as the contest kinds tell them: in the first of their current parts in RAISER_PART_ORDER, read
 * from the locked assessment's participation facts; null when they no longer take part (G-12), so nobody is told.
 */
function raiserRecipientOf(assessment: RecordValue, point: StoredContestPoint): NotificationEvent["contestRaiser"] {
  if (point.raisedById === null) return null;
  const facts = participationFactsFrom(assessment, isReleasedAssessment);
  if (!facts) return null;
  const participation = participationOf(point.raisedById, facts);
  if (!participation.mayReadNow) return null;
  const part = RAISER_PART_ORDER.find((candidate) => participation.parts.includes(candidate));
  return part === undefined ? null : { documentId: point.raisedById, part };
}

/** Every analyst who answered the point, once each, in the order of their first answer. */
function answerersOf(entries: readonly StoredContestEntry[]): string[] {
  return [...new Set(entries.filter((entry) => entry.kind === "answer" && entry.authorId !== null).map((entry) => entry.authorId as string))];
}

/** The point-scoped read (D-18): the reader's own unread notifications of `kinds` about this point, in the act's transaction. */
async function readOwnAboutPoint(trx: unknown, input: { assessmentDocumentId: string; pointNumber: number; readerId: string; kinds: readonly NotificationKind[]; now: Date }): Promise<void> {
  await readContestPointNotifications(trx as Knex.Transaction, {
    assessmentDocumentId: input.assessmentDocumentId, pointNumber: input.pointNumber, kinds: input.kinds, recipientDocumentIds: [input.readerId], now: input.now,
  });
}

/**
 * Raises a point (POST /api/v1/risk_assessments/{assessmentId}/contest_points): a current participant, in any part, on
 * anything their projection shows, while an acceptance round is open and on the round they saw. In one transaction
 * under the lock: the point numbered max + 1 for the assessment, its status `open`, the raiser's parts and the target's
 * snapshot cut from the raiser's projection. The refusals run in raiseDecision's one order.
 */
export async function raiseContestPoint(input: {
  strapi: ContestStrapi;
  assessmentDocumentId: string;
  caller: ContestCaller;
  body: RaiseContestPointInput;
} & ContestClock): Promise<ContestPointDetailView> {
  const { strapi, assessmentDocumentId, caller, body } = input;
  if (!isId(assessmentDocumentId) || !isId(caller.documentId)) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
  const isHumanAnalyst = await isHumanAnalystCaller(strapi, caller);
  return withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment }) => {
    const now = (input.now ?? (() => new Date()))();
    const { viewer, context } = lockedContext(assessment, caller, isHumanAnalyst, now);
    const facts = { viewer: decisionViewer(viewer), openRoundNumber: context.openRound?.number ?? null, roundNumberSeen: body.roundNumber, released: context.released };
    // TE-11: a caller who may not read the assessment reads exactly the missing assessment's 404, as lockedPoint answers.
    if (!viewer.mayRead) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
    // Participation, mutability and the round first: nothing of the target is read for a caller they refuse.
    enforce(raiseDecision({ ...facts, raisedByViewerThisRound: 0, raisedThisRound: 0 }));
    const requestDocumentId = requestOfLocked(assessment);
    const open = context.openRound as OpenAcceptanceRound;
    const projection = await loadParticipantProjection(strapi, assessmentDocumentId, caller.documentId);
    if (projection === null) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
    const cut = cutContestSnapshot({ target: body.target, projection });
    const targetRefusal = cut.ok ? null : { status: cut.reason === "no-executive-approver" ? 400 as const : 404 as const };
    let followsUpId: string | null = null;
    if (body.followsUpPointNumber !== null) {
      const followed = await pointDocuments(strapi).findMany({
        filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, number: { $eq: body.followsUpPointNumber } },
        fields: ["documentId"],
        limit: 1,
      });
      followsUpId = isId(followed[0]?.documentId) ? followed[0].documentId as string : null;
    }
    const inRound = { assessment: { documentId: { $eq: assessmentDocumentId } }, round: { documentId: { $eq: open.documentId } } };
    const raisedThisRound = await pointDocuments(strapi).count({ filters: inRound });
    const raisedByViewerThisRound = await pointDocuments(strapi).count({ filters: { ...inRound, raisedBy: { documentId: { $eq: caller.documentId } } } });
    enforce(raiseDecision({
      ...facts,
      targetRefusal,
      followsUpMissing: body.followsUpPointNumber !== null && followsUpId === null,
      raisedByViewerThisRound,
      raisedThisRound,
    }));
    if (!cut.ok) malformed();
    const highest = await pointDocuments(strapi).findMany({
      filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
      fields: ["number"],
      sort: ["number:desc"],
      limit: 1,
    });
    const number = (Number.isSafeInteger(highest[0]?.number) ? highest[0].number as number : 0) + 1;
    const target = body.target;
    await pointDocuments(strapi).create({ data: {
      assessment: assessmentDocumentId,
      round: open.documentId,
      number,
      raisedBy: caller.documentId,
      raiserParts: [...viewer.participantParts],
      raisedAt: now.toISOString(),
      targetKind: target.kind,
      targetField: target.kind === "assessment-field" || target.kind === "risk-field" ? target.field : null,
      risk: target.kind === "assessment-field" ? null : target.riskId,
      controlImplementation: target.kind === "control-implementation" ? target.controlImplementationId : null,
      targetSnapshot: cut.snapshot,
      reason: body.reason,
      followsUp: followsUpId,
      status: deriveContestPointStatus([]),
    } });
    const created = await loadContestPoint(strapi, assessmentDocumentId, number);
    if (created === null) malformed();
    // D-17: the assigned analyst is told, in the raise's transaction; nobody while the request is unassigned.
    await tellContest(strapi, {
      kind: "contest-point-raised", actorDocumentId: caller.documentId, requestDocumentId, assessmentDocumentId,
      roundNumber: open.number, contest: { pointNumber: number }, at: now,
    });
    const detailContext = await withMovedOnFacts(strapi, assessmentDocumentId, assessment, context);
    return projectContestPointDetail({ viewer, point: created.point, entries: created.entries, projection, context: detailContext });
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Reads (D-05, D-14, D-16)
 * ------------------------------------------------------------------------------------------------------------------- */

export type ContestListQuery = Readonly<{
  status: "open" | "answered" | "closed" | "all";
  round: number | null;
  riskId: string | null;
  target: string | null;
  mine: boolean;
  page: number;
  pageSize: number;
}>;

export type ContestPointList = {
  data: ContestPointSummaryView[];
  meta: { pagination: { page: number; pageSize: number; pageCount: number; total: number }; counts: { open: number; answered: number; closed: number } };
};

/* Open first, then answered, then resolved or withdrawn, each by number. */
const STATUS_RANK: Readonly<Record<ContestPointStatus, number>> = Object.freeze({ open: 0, answered: 1, resolved: 2, withdrawn: 2 });

function statusGroup(status: ContestPointStatus): "open" | "answered" | "closed" {
  return status === "open" ? "open" : status === "answered" ? "answered" : "closed";
}

/**
 * The read's acts context: released from the read's document, and from one read of the assessment's acceptance rounds
 * the open one (the newest without a close) and, with the document's review log, undo's R1 facts.
 */
async function readContext(strapi: ContestStrapi, assessmentDocumentId: string, document: RecordValue, now: Date): Promise<ActContext> {
  const rounds = await loadAcceptanceRoundRows(strapi, assessmentDocumentId);
  const open = rounds.filter((round) => round.closedAt === null).at(-1);
  return {
    released: !isMutableAssessment(document),
    openRound: open && open.documentId !== null && open.number !== null ? { documentId: open.documentId, number: open.number } : null,
    now,
    movedOn: movedOnFactsOf(document, rounds),
  };
}

/**
 * Lists the assessment's points (GET /api/v1/risk_assessments/{assessmentId}/contest_points) for its participants and
 * human Security Analysts: every point, the viewer's own or not, a point on a withdrawn risk or a removed control
 * implementation included. The filters narrow the list; the counts by status cover every filter but status.
 */
export async function listContestPoints(input: { strapi: ContestStrapi; assessmentDocumentId: string; caller: ContestCaller; query: ContestListQuery }): Promise<ContestPointList> {
  const { strapi, assessmentDocumentId, caller, query } = input;
  const { viewer } = await loadContestViewer(strapi, assessmentDocumentId, caller);
  const points = await loadContestPointsForAssessment(strapi, assessmentDocumentId);
  const filtered = points.filter(({ point }) => {
    const target = projectTarget(point);
    return (query.round === null || point.roundNumber === query.round)
      && (query.riskId === null || target.riskId === query.riskId)
      && (query.target === null || target.key === query.target)
      && (!query.mine || point.raisedById === viewer.callerId);
  });
  const counts = { open: 0, answered: 0, closed: 0 };
  for (const { point } of filtered) counts[statusGroup(point.status)] += 1;
  const selected = filtered
    .filter(({ point }) => query.status === "all" || statusGroup(point.status) === query.status)
    .sort((left, right) => STATUS_RANK[left.point.status] - STATUS_RANK[right.point.status] || left.point.number - right.point.number);
  const total = selected.length;
  const start = (query.page - 1) * query.pageSize;
  return {
    data: selected.slice(start, start + query.pageSize).map(({ point, entries }) => projectContestPointSummary(point, entries)),
    meta: { pagination: { page: query.page, pageSize: query.pageSize, pageCount: Math.ceil(total / query.pageSize), total }, counts },
  };
}

export type ContestThreadQuery = Readonly<{ entriesBefore: number | null; entriesPageSize: number }>;

/**
 * Reads one point (GET /api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}) with its snapshot, its
 * comparison against the participant-visible content now, a page of its thread and the viewer's allowed acts.
 */
export async function getContestPoint(input: {
  strapi: ContestStrapi;
  assessmentDocumentId: string;
  pointNumber: number;
  caller: ContestCaller;
  query: ContestThreadQuery;
} & ContestClock): Promise<ContestPointDetailView> {
  const { strapi, assessmentDocumentId, caller } = input;
  const { viewer, document } = await loadContestViewer(strapi, assessmentDocumentId, caller);
  const found = await loadContestPoint(strapi, assessmentDocumentId, input.pointNumber);
  if (found === null) notFound();
  const context = await readContext(strapi, assessmentDocumentId, document, (input.now ?? (() => new Date()))());
  const projection = await loadParticipantProjection(strapi, assessmentDocumentId, caller.documentId);
  return projectContestPointDetail({ viewer, point: found.point, entries: found.entries, projection, context, page: input.query });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Appending an entry (Write Discipline)
 * ------------------------------------------------------------------------------------------------------------------- */

type NewEntry = Readonly<{ kind: ContestEntryKind; body: string | null; answerOutcome: "changed" | "kept" | null; viaUndo: boolean; parts: readonly ContestPart[] }>;

/**
 * Appends one entry to a point under the caller's lock: sequence last + 1, the author, their parts and the server's time,
 * then the point's cached status from the fold over its entries read back. Returns the point and its entries as stored.
 */
async function appendContestEntry(strapi: ContestStrapi, input: {
  assessmentDocumentId: string;
  point: StoredContestPoint;
  entries: readonly StoredContestEntry[];
  authorId: string;
  entry: NewEntry;
  now: Date;
}): Promise<{ point: StoredContestPoint; entries: StoredContestEntry[] }> {
  await entryDocuments(strapi).create({ data: {
    point: input.point.documentId,
    sequence: lastSequenceOf(input.entries) + 1,
    kind: input.entry.kind,
    author: input.authorId,
    authorParts: [...input.entry.parts],
    body: input.entry.body,
    answerOutcome: input.entry.answerOutcome,
    viaUndo: input.entry.viaUndo,
    postedAt: input.now.toISOString(),
  } });
  const stored = await loadContestPoint(strapi, input.assessmentDocumentId, input.point.number);
  if (stored === null) malformed();
  const status = await writeCachedContestStatus(strapi, stored.point.documentId, stored.entries);
  return { point: { ...stored.point, status }, entries: stored.entries };
}

/** The point the path names, read under the lock, for a caller who may read the assessment (404 otherwise). */
async function lockedPoint(strapi: ContestStrapi, assessmentDocumentId: string, pointNumber: number, viewer: ContestViewerFacts): Promise<{ point: StoredContestPoint; entries: StoredContestEntry[] }> {
  if (!viewer.mayRead) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
  const found = await loadContestPoint(strapi, assessmentDocumentId, pointNumber);
  if (found === null) notFound();
  return found;
}

/**
 * Send back's count (D-11; acceptance-rounds.ts): the open points `callerId` raised in one round of the assessment,
 * read through the contest service, which alone names the contest types (D-05's guard).
 */
export async function countOwnOpenPointsInRound(strapi: ContestStrapi, input: { assessmentDocumentId: string; roundDocumentId: string; callerId: string }): Promise<number> {
  return pointDocuments(strapi).count({ filters: {
    assessment: { documentId: { $eq: input.assessmentDocumentId } },
    round: { documentId: { $eq: input.roundDocumentId } },
    raisedBy: { documentId: { $eq: input.callerId } },
    status: { $eq: "open" },
  } });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Reply (D-07)
 * ------------------------------------------------------------------------------------------------------------------- */

export type ReplyContestPointInput = Readonly<{ body: string; expectedSequence: number }>;

/**
 * Replies on a point (POST …/contest_points/{pointNumber}/replies): participants and human Security Analysts, while the
 * point is open or answered and the assessment unreleased, whether or not a round is open, in the caller's parts (a
 * requesting analyst in the requestor part). The status does not change.
 */
export async function replyToContestPoint(input: {
  strapi: ContestStrapi;
  assessmentDocumentId: string;
  pointNumber: number;
  caller: ContestCaller;
  body: ReplyContestPointInput;
} & ContestClock): Promise<ContestEntryView> {
  const { strapi, assessmentDocumentId, caller, body } = input;
  if (!isId(assessmentDocumentId) || !isId(caller.documentId)) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
  const isHumanAnalyst = await isHumanAnalystCaller(strapi, caller);
  return withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment, trx }) => {
    const now = (input.now ?? (() => new Date()))();
    const { viewer, context } = lockedContext(assessment, caller, isHumanAnalyst, now);
    const { point, entries } = await lockedPoint(strapi, assessmentDocumentId, input.pointNumber, viewer);
    enforce(replyDecision({
      viewer: decisionViewer(viewer),
      released: context.released,
      status: point.status,
      expectedSequence: body.expectedSequence,
      lastSequence: lastSequenceOf(entries),
      replyCount: entries.filter((entry) => entry.kind === "reply").length,
    }));
    const requestDocumentId = requestOfLocked(assessment);
    const stored = await appendContestEntry(strapi, {
      assessmentDocumentId, point, entries, authorId: caller.documentId, now,
      entry: { kind: "reply", body: body.body, answerOutcome: null, viaUndo: false, parts: viewer.actingParts },
    });
    const posted = stored.entries[stored.entries.length - 1];
    // D-17: the raiser, the assigned analyst and every analyst who answered the point, never the author.
    await tellContest(strapi, {
      kind: "contest-point-replied", actorDocumentId: caller.documentId, requestDocumentId, assessmentDocumentId,
      contest: { pointNumber: point.number, entrySequence: posted.sequence },
      contestRaiser: raiserRecipientOf(assessment, point), contestAnswererDocumentIds: answerersOf(stored.entries), at: now,
    });
    // D-18: the raiser's reply reads their answers and replies for the point; anyone else's reads their own replies.
    const kinds: NotificationKind[] = point.raisedById === caller.documentId ? ["contest-point-answered", "contest-point-replied"] : ["contest-point-replied"];
    await readOwnAboutPoint(trx, { assessmentDocumentId, pointNumber: point.number, readerId: caller.documentId, kinds, now });
    return projectContestEntry(posted, stored.entries);
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Answer (D-08)
 * ------------------------------------------------------------------------------------------------------------------- */

export type AnswerContestPointInput = Readonly<{ outcome: "changed" | "kept"; body: string; expectedSequence: number }>;

/**
 * Answers a point (POST …/contest_points/{pointNumber}/answers): any human Security Analyst who may act on the assessment,
 * never the request's requestor (403 OWN_REQUEST) and never a named risk owner or executive approver of it (409);
 * `changed` only while no acceptance round is open, `kept` at any time before release. Only the entry and the point's
 * cached status are written: an answer is not a content edit, so no review fact, risk history or status changes.
 */
export async function answerContestPoint(input: {
  strapi: ContestStrapi;
  assessmentDocumentId: string;
  pointNumber: number;
  caller: ContestCaller;
  body: AnswerContestPointInput;
} & ContestClock): Promise<ContestEntryView> {
  const { strapi, assessmentDocumentId, caller, body } = input;
  if (!isId(assessmentDocumentId) || !isId(caller.documentId)) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
  const isHumanAnalyst = await isHumanAnalystCaller(strapi, caller);
  return withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment, trx }) => {
    const now = (input.now ?? (() => new Date()))();
    const { viewer, context } = lockedContext(assessment, caller, isHumanAnalyst, now);
    const { point, entries } = await lockedPoint(strapi, assessmentDocumentId, input.pointNumber, viewer);
    enforce(answerDecision({
      viewer: {
        ...decisionViewer(viewer),
        isRequestorOfRequest: viewer.isRequestorOfRequest,
        isRiskOwnerOnAssessment: viewer.isRiskOwnerOnAssessment,
        isExecutiveApproverOnAssessment: viewer.isExecutiveApproverOnAssessment,
      },
      released: context.released,
      status: point.status,
      outcome: body.outcome,
      roundOpen: context.openRound !== null,
      expectedSequence: body.expectedSequence,
      lastSequence: lastSequenceOf(entries),
    }));
    const requestDocumentId = requestOfLocked(assessment);
    const stored = await appendContestEntry(strapi, {
      assessmentDocumentId, point, entries, authorId: caller.documentId, now,
      entry: { kind: "answer", body: body.body, answerOutcome: body.outcome, viaUndo: false, parts: ["security-analyst"] },
    });
    const posted = stored.entries[stored.entries.length - 1];
    // D-17: the raiser is told every time a point is answered.
    await tellContest(strapi, {
      kind: "contest-point-answered", actorDocumentId: caller.documentId, requestDocumentId, assessmentDocumentId,
      contest: { pointNumber: point.number, entrySequence: posted.sequence, answerOutcome: body.outcome },
      contestRaiser: raiserRecipientOf(assessment, point), at: now,
    });
    // D-18: the answer reads the answerer's own raise and replies for the point.
    await readOwnAboutPoint(trx, {
      assessmentDocumentId, pointNumber: point.number, readerId: caller.documentId, kinds: ["contest-point-raised", "contest-point-replied"], now,
    });
    return projectContestEntry(posted, stored.entries);
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * Resolve, withdraw and undo (D-06, D-09)
 * ------------------------------------------------------------------------------------------------------------------- */

export type ClosingActInput = Readonly<{ expectedSequence: number; viaUndo: boolean }>;
export type UndoContestPointInput = Readonly<{ expectedSequence: number }>;

/*
 * The closing acts' refusals that come before every state check: the unreadable caller's 404, the participation
 * refusals and mutability (ruling 17). An undo and the raise's Undo take these from closingActDecision, then their own
 * window from undoDecision, so a participant who did not raise the point is told so on every act of the raiser's.
 */
function beforeStateChecks(decision: ContestDecision): ContestDecision {
  if (decision.allowed || decision.reason === null) return decision;
  return decision.reason === "NOT_A_PARTICIPANT" || decision.reason === "CONTEST_POINT_NOT_RAISER" || decision.reason === "ASSESSMENT_NOT_MUTABLE"
    ? decision
    : { allowed: true };
}

type ClosingAct = "resolve" | "withdraw" | "undo";

/* One act of the raiser's, under the lock: the decisions in their order, the entry, the cached status, then the point. */
async function raiserAct(input: {
  strapi: ContestStrapi;
  assessmentDocumentId: string;
  pointNumber: number;
  caller: ContestCaller;
  act: ClosingAct;
  expectedSequence: number;
  viaUndo: boolean;
} & ContestClock): Promise<ContestPointDetailView> {
  const { strapi, assessmentDocumentId, caller } = input;
  if (!isId(assessmentDocumentId) || !isId(caller.documentId)) notFound(ASSESSMENT_NOT_FOUND_MESSAGE);
  const isHumanAnalyst = await isHumanAnalystCaller(strapi, caller);
  return withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment, trx }) => {
    const now = (input.now ?? (() => new Date()))();
    const locked = lockedContext(assessment, caller, isHumanAnalyst, now);
    const { viewer } = locked;
    const { point, entries } = await lockedPoint(strapi, assessmentDocumentId, input.pointNumber, viewer);
    // R1: what the review log and the acceptance rounds recorded, under this lock and in its transaction.
    const context = await withMovedOnFacts(strapi, assessmentDocumentId, assessment, locked.context);
    const lastSequence = lastSequenceOf(entries);
    const closing = (act: "resolve" | "withdraw") => closingActDecision({
      act,
      viewer: { ...decisionViewer(viewer), isRaiser: point.raisedById === caller.documentId },
      released: context.released,
      status: point.status,
      expectedSequence: input.expectedSequence,
      lastSequence,
    });
    const undo = () => undoDecision({
      now,
      viewer: decisionViewer(viewer),
      released: context.released,
      lastEntry: undoLastEntry(entries),
      callerId: caller.documentId,
      expectedSequence: input.expectedSequence,
      movedOn: context.movedOn,
      ...(input.viaUndo ? { viaUndoRaise: { raisedAt: point.raisedAt, raisedById: point.raisedById ?? "", entryCount: entries.length } } : {}),
    });
    let kind: ContestEntryKind;
    if (input.act === "undo") {
      enforce(beforeStateChecks(closing("withdraw")));
      enforce(undo());
      kind = "undo";
    } else if (input.act === "withdraw" && input.viaUndo) {
      // The raise's Undo (D-06): the closing act's participation, then its own window and R1's facts; nothing else.
      enforce(beforeStateChecks(closing("withdraw")));
      enforce(undo());
      kind = "withdrawn";
    } else {
      enforce(closing(input.act));
      kind = input.act === "resolve" ? "resolved" : "withdrawn";
    }
    const stored = await appendContestEntry(strapi, {
      assessmentDocumentId, point, entries, authorId: caller.documentId, now,
      entry: { kind, body: null, answerOutcome: null, viaUndo: input.act === "withdraw" && input.viaUndo, parts: viewer.actingParts },
    });
    if (input.act !== "undo") {
      // D-18: the raiser's resolution or withdrawal reads their own answers and replies for the point.
      await readOwnAboutPoint(trx, {
        assessmentDocumentId, pointNumber: point.number, readerId: caller.documentId, kinds: ["contest-point-answered", "contest-point-replied"], now,
      });
    }
    if (input.act === "withdraw") {
      // D-18, the reversal: a withdrawal, the raise's Undo included, reads every analyst-part raise of the point, not
      // only today's assignee's: no analyst is waited on for a withdrawn point.
      await readContestPointNotifications(trx as Knex.Transaction, {
        assessmentDocumentId, pointNumber: point.number, kinds: ["contest-point-raised"], recipientDocumentIds: null, part: "security-analyst", now,
      });
    }
    const projection = await loadParticipantProjection(strapi, assessmentDocumentId, caller.documentId);
    return projectContestPointDetail({ viewer, point: stored.point, entries: stored.entries, projection, context });
  });
}

/** Resolves an answered point (POST …/{pointNumber}/resolve): its raiser alone, before release, round open or not. */
export async function resolveContestPoint(input: {
  strapi: ContestStrapi;
  assessmentDocumentId: string;
  pointNumber: number;
  caller: ContestCaller;
  body: UndoContestPointInput;
} & ContestClock): Promise<ContestPointDetailView> {
  return raiserAct({ ...input, act: "resolve", expectedSequence: input.body.expectedSequence, viaUndo: false });
}

/**
 * Withdraws an open or answered point (POST …/{pointNumber}/withdraw): its raiser alone, before release. With `viaUndo`
 * it is the raise's Undo: accepted only with expectedSequence 0 on a point with no entry, inside the window after
 * raising (CONTEST_UNDO_WINDOW_MS on the clock), and written as a withdrawal with `viaUndo`; otherwise UNDO_NOT_AVAILABLE.
 */
export async function withdrawContestPoint(input: {
  strapi: ContestStrapi;
  assessmentDocumentId: string;
  pointNumber: number;
  caller: ContestCaller;
  body: ClosingActInput;
} & ContestClock): Promise<ContestPointDetailView> {
  return raiserAct({ ...input, act: "withdraw", expectedSequence: input.body.expectedSequence, viaUndo: input.body.viaUndo });
}

/**
 * Undoes the raiser's own last resolution or withdrawal (POST …/{pointNumber}/undo) inside the window, restoring the
 * status before it; an undo is never itself undone. Otherwise UNDO_NOT_AVAILABLE.
 */
export async function undoContestPointAct(input: {
  strapi: ContestStrapi;
  assessmentDocumentId: string;
  pointNumber: number;
  caller: ContestCaller;
  body: UndoContestPointInput;
} & ContestClock): Promise<ContestPointDetailView> {
  return raiserAct({ ...input, act: "undo", expectedSequence: input.body.expectedSequence, viaUndo: false });
}
