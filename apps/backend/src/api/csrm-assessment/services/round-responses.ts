/*
 * Phase 17 responses (D-24, D-31 to D-37; docs/contract-gaps/phase-17-response-rounds.md "Responses" and "Write
 * Discipline"). In an open round each participant reads, saves and submits their own response, and nobody else's.
 *
 * - The caller is the IdamBox User the policy resolved, read through the one record-read check as a participant
 *   (findReadableAssessment); who they are in the assessment, and on which Risks they may respond, is the participation
 *   module's rule (participationOf, mayRespondOn), never a compare of this module's own. A human Security Analyst who
 *   takes no part is refused for what they are, 403 NOT_A_PARTICIPANT (D-37), decided from the fixed analyst read
 *   CSRM_ASSESSMENT_OPERATIONS.findOne, because the my_response routes admit every person through the Requestor
 *   birthright; anyone else gets the missing record's 404 (D-24). The service identity never reaches here: the policy
 *   refuses it every response operation in the responses' own sentence.
 * - The rounds read (D-36) shows every round with its submitted responses, attributed, to human Security Analysts and to
 *   the participants who may read the assessment now; a draft is never in it, and a participant never receives an item
 *   on a withdrawn Risk. A person who no longer takes part is marked former.
 * - A save rewrites the whole draft (the closed draft v1 envelope of response-drafts.ts) and never fails for being
 *   incomplete (G-4: no lost input). It is a compare-and-set of `savedAt`, the ASSIGNMENT_CHANGED pattern: the stored
 *   value is compared with the one the caller saw, inside the lock, before any write (RESPONSE_CHANGED). Every Risk it
 *   names must be an active Risk of the assessment (else 404 for the whole save) on which the caller may respond (else
 *   403 RESPONSE_NOT_PERMITTED), and every owner it names an eligible person (409 OWNER_NOT_ELIGIBLE; a proposed risk
 *   owner never the request's assigned analyst, 409 OWNER_IS_ASSIGNED_ANALYST).
 * - A submission re-checks the same, then completeness (409 RESPONSE_INCOMPLETE with the closed issue list), then
 *   creates one CsrmResponseItem per item input and freezes the response: `submitted`, `submittedAt`, its draft kept.
 *   Items exist only from submission, and a submitted response is never written again (RESPONSE_ALREADY_SUBMITTED).
 * - Saves and submissions run under Phase 13's request lock, then the assessment serialisation (withAssessmentLock), in
 *   one transaction, the lock order of every response-stage write (research §G), so they serialise with the round's
 *   opening and closing. With no round open they are refused with 409 RESPONSE_ROUND_NOT_OPEN.
 * - Plan 17-12 (D-57; G-18): a submission tells the request's assigned analyst (`response-submitted`) through Phase
 *   19.1's `notify` and reads the submitter's own `response-requested`, both in the submission's transaction.
 * - The execution amendment of 2026-11-07 (items 1 and 2): MyResponse names the people its draft names (`people`, each
 *   distinct eligible person in first-mention order, resolved at each read and never stored) and the request's assigned
 *   analyst (`assignedAnalystId`), so the participant's page can name its own draft's people and mark the analyst.
 */
import type { Knex } from "knex";

import { isActiveRisk } from "../../../csrm/active-risk";
import { isEligiblePerson } from "../../../csrm/people/eligible-person";
import { registeredSourceServiceUserDocumentIds } from "../../../iam/identity/source-principal";
import { isHumanSecurityAnalyst } from "../../../policies/csrm-authorization";
import { withRequestLock, type RequestLockStrapi } from "../../csrm-assessment-request/services/request-lock";
import { resolvePeople, type Person, type RequestPeopleStrapi } from "../../csrm-assessment-request/services/request-people";
import { readNotificationsOnActing } from "../../csrm-notification/services/notification-repository";
import { notify, type NotifyStrapi } from "../../csrm-notification/services/notification-service";
import { CSRM_ASSESSMENT_OPERATIONS } from "../operations";
import {
  mayRespondOn,
  PARTICIPANT_PARTS,
  participationFactsFrom,
  participationOf,
  type ParticipantPart,
  type ParticipationFacts,
} from "./assessment-participation";
import { findReadableAssessment, isReleasedAssessment, type ReadableAssessment } from "./released-assessment-read";
import { assertEligiblePersonOwner, assertEligibleRiskOwner } from "./risk-owner-nomination";
import { projectResponseRound, type OpenResponseRound } from "./response-rounds";
import { instant, personOf, relationId, RESPONSE_STATUSES, type ResponseStatus } from "./response-stage-helpers";
import {
  emptyResponseDraft,
  parseResponseDraft,
  responseCompletenessIssues,
  responseDraftOwnerIds,
  responseDraftToItems,
  utcCalendarDate,
  type ResponseCompletenessIssue,
  type ResponseDraft,
} from "./response-drafts";
import { AssessmentWorkflowError, withAssessmentLock, type AssessmentMutationStrapi } from "./assessment-workflow";

type RecordValue = Record<string, unknown>;

const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ROUND_UID = "api::csrm-assessment-round.csrm-assessment-round";
const RESPONSE_UID = "api::csrm-round-response.csrm-round-response";
const ITEM_UID = "api::csrm-response-item.csrm-response-item";
const CONTROL_UID = "api::csrm-control.csrm-control";
const USER_UID = "api::idambox-user.idambox-user";
const ROUND_KIND = "response";
/* The most rounds an assessment holds (response-rounds.ts RESPONSE_ROUND_MAX), the bound of every round read here. */
const ROUNDS_READ_LIMIT = 20;
/* ResponseIncompleteErrorResponse publishes at most 500 issues. */
const ISSUES_MAX = 500;

const ASSESSMENT_NOT_FOUND = "CSRM assessment was not found.";
const RESPONSE_NOT_FOUND = "CSRM response was not found.";
const RISK_NOT_FOUND = "CSRM Risk was not found.";
const RESPONSE_INVALID = "CSRM response data is invalid.";
const RESPONSE_MALFORMED = "CSRM response state is malformed.";

/** The statuses a response passes through (D-31), from the response stage's shared helpers (BR-10). */
export { RESPONSE_STATUSES, type ResponseStatus };

type Documents = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  findMany: (query: RecordValue) => Promise<RecordValue[]>;
  create: (query: { data: RecordValue }) => Promise<RecordValue>;
  update: (query: { documentId: string; data: RecordValue }) => Promise<RecordValue>;
  count: (query: RecordValue) => Promise<number>;
};
type DocumentReader = { documents: (uid: string) => unknown };
const documents = (strapi: DocumentReader, uid: string): Documents => strapi.documents(uid) as Documents;

/** What the response operations need of Strapi: the Document Service, the request lock and the assessment lock. */
export type RoundResponseStrapi = AssessmentMutationStrapi & RequestLockStrapi;

/** The caller: the resolved IdamBox User's documentId, and the identity the policy resolved (ctx.state.idamboxUser). */
export type ResponseCaller = { documentId: string; identity: unknown };

/** 409 RESPONSE_INCOMPLETE with its closed issue list (ResponseIncompleteErrorResponse). */
export class ResponseIncompleteError extends AssessmentWorkflowError {
  constructor(public readonly issues: readonly ResponseCompletenessIssue[]) {
    super(409, "CSRM response is not complete.", "RESPONSE_INCOMPLETE");
    this.name = "ResponseIncompleteError";
  }
}

/** The caller's own response as MyResponse publishes it. */
export type MyResponseView = {
  round: { number: number; openedAt: string | null; closedAt: string | null } | null;
  status: ResponseStatus | null;
  savedAt: string | null;
  submittedAt: string | null;
  nothingToAdd: boolean;
  carriedFromRound: number | null;
  draft: ResponseDraft;
  permittedRiskIds: string[];
  /** Amendment item 1: each distinct eligible person the draft names, in first-mention order; display only. */
  people: Person[];
  /** Amendment item 2: the request's assigned Security Analyst, or null when nobody holds the request. */
  assignedAnalystId: string | null;
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 255;
}

function invalid(): never {
  throw new AssessmentWorkflowError(400, RESPONSE_INVALID);
}

function notFound(message = ASSESSMENT_NOT_FOUND): never {
  throw new AssessmentWorkflowError(404, message);
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The bodies
 * ------------------------------------------------------------------------------------------------------------------- */

/** `expectedSavedAt`: the `savedAt` the caller last read, an instant, or null before the first save. */
function parseExpectedSavedAt(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.length === 0 || value.length > 64) invalid();
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) invalid();
  return time.toISOString();
}

/** The highest round number (RESPONSE_ROUND_MAX), the bound of a body's optional `roundNumber`. */
const ROUND_NUMBER_MAX = 20;

/** The optional `roundNumber` (amendment item 4): the round the caller's page shows, an integer from 1 to 20. */
function parseRoundNumber(body: RecordValue): number | null {
  if (!("roundNumber" in body)) return null;
  const value = body.roundNumber;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > ROUND_NUMBER_MAX) invalid();
  return value;
}

/** Whether `body` holds exactly the `required` keys and, at most, an optional `roundNumber`. */
function hasBodyKeys(body: RecordValue, required: readonly string[]): boolean {
  const keys = Object.keys(body);
  return required.every((key) => key in body) && keys.every((key) => required.includes(key) || key === "roundNumber");
}

/**
 * The closed save body (MyResponseSaveRequest): `{ expectedSavedAt, draft, roundNumber? }`, the draft the closed draft
 * v1 envelope.
 */
export function parseMyResponseSave(body: unknown): { expectedSavedAt: string | null; draft: ResponseDraft; roundNumber: number | null } {
  if (!isRecord(body) || !hasBodyKeys(body, ["expectedSavedAt", "draft"])) invalid();
  const roundNumber = parseRoundNumber(body);
  const expectedSavedAt = parseExpectedSavedAt(body.expectedSavedAt);
  const draft = parseResponseDraft(body.draft);
  if (!draft) invalid();
  return { expectedSavedAt, draft, roundNumber };
}

/** The closed submit body (MyResponseSubmitRequest): `{ expectedSavedAt, roundNumber? }`. */
export function parseMyResponseSubmit(body: unknown): { expectedSavedAt: string | null; roundNumber: number | null } {
  if (!isRecord(body) || !hasBodyKeys(body, ["expectedSavedAt"])) invalid();
  const roundNumber = parseRoundNumber(body);
  return { expectedSavedAt: parseExpectedSavedAt(body.expectedSavedAt), roundNumber };
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The caller and their Risks
 * ------------------------------------------------------------------------------------------------------------------- */

/**
 * Whether `caller` is a human Security Analyst, from the fixed analyst read (the assessment detail's operation held
 * through the human Security Analyst role by a person), never from the route's own operation: the my_response routes
 * are granted to the Requestor birthright only, so the policy's per-route fact is false there for every analyst.
 */
function isHumanAnalystCaller(strapi: DocumentReader, caller: ResponseCaller): Promise<boolean> {
  return isHumanSecurityAnalyst(strapi as never, caller.identity, CSRM_ASSESSMENT_OPERATIONS.findOne);
}

/**
 * The assessment as `caller` may read it now as a participant (D-22 to D-24). A participant is the Requestor or a
 * current owner of a non-withdrawn Risk, from the gate on (participationOf). Anyone else is refused: a human Security
 * Analyst with 403 NOT_A_PARTICIPANT when the assessment exists and `analystRefusal` is asked for (D-37), everyone
 * else with the missing record's 404.
 */
export async function readableParticipant(strapi: DocumentReader, assessmentDocumentId: string, caller: ResponseCaller, analystRefusal = true): Promise<ReadableAssessment> {
  if (!isId(assessmentDocumentId) || !isId(caller.documentId)) notFound();
  const readable = await findReadableAssessment({
    documents: documents(strapi, ASSESSMENT_UID),
    rounds: documents(strapi, ROUND_UID),
    viewer: { kind: "participant", documentId: caller.documentId },
    documentId: assessmentDocumentId,
  });
  if (readable && readable.participation.parts.length > 0) return readable;
  if (analystRefusal && await isHumanAnalystCaller(strapi, caller)
    && await documents(strapi, ASSESSMENT_UID).findOne({ documentId: assessmentDocumentId, fields: ["documentId"] })) {
    throw new AssessmentWorkflowError(403, "CSRM responses are limited to the assessment's participants.", "NOT_A_PARTICIPANT");
  }
  return notFound();
}

/** The facts of a loaded assessment, or a malformed-state error (never a guess). */
function factsOf(document: unknown): ParticipationFacts {
  const facts = participationFactsFrom(document, isReleasedAssessment);
  if (!facts) throw new Error("CSRM assessment participation facts are malformed.");
  return facts;
}

/** The active Risks `viewerId` may respond on (D-32), in the facts' order. */
export function permittedRiskIdsOf(facts: ParticipationFacts, viewerId: string): string[] {
  const participation = participationOf(viewerId, facts);
  const active = facts.risks.filter((risk) => risk.active).map((risk) => risk.documentId);
  return active.filter((riskId) => mayRespondOn(participation, riskId, active));
}

/**
 * Every Risk `draft` names is an active Risk of the assessment (else 404 for the whole draft) on which `viewerId` may
 * respond (else 403 RESPONSE_NOT_PERMITTED); every control owner is an eligible person and every proposed risk owner an
 * eligible person who is not the request's assigned analyst (409). Returns the Risks the viewer may respond on.
 */
async function assertDraftAllowed(strapi: DocumentReader, draft: ResponseDraft, input: {
  facts: ParticipationFacts;
  viewerId: string;
  assignedAnalystId: string | null;
}): Promise<string[]> {
  const risks = new Map(input.facts.risks.map((risk) => [risk.documentId, risk]));
  for (const risk of draft.risks) if (risks.get(risk.riskId)?.active !== true) notFound(RISK_NOT_FOUND);
  const permitted = permittedRiskIdsOf(input.facts, input.viewerId);
  for (const risk of draft.risks) {
    if (!permitted.includes(risk.riskId)) throw new AssessmentWorkflowError(403, "CSRM response is not permitted on this Risk.", "RESPONSE_NOT_PERMITTED");
  }
  const owners = responseDraftOwnerIds(draft);
  const reader = strapi as Parameters<typeof assertEligiblePersonOwner>[0]["strapi"];
  for (const ownerDocumentId of owners.controlOwnerIds) {
    await assertEligiblePersonOwner({ strapi: reader, ownerDocumentId, invalidMessage: RESPONSE_INVALID });
  }
  for (const ownerDocumentId of owners.proposedOwnerIds) {
    await assertEligibleRiskOwner({ strapi: reader, ownerDocumentId, assignedAnalystDocumentId: input.assignedAnalystId, invalidMessage: RESPONSE_INVALID });
  }
  return permitted;
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The caller's own response
 * ------------------------------------------------------------------------------------------------------------------- */

function responseStatusOf(value: unknown): ResponseStatus {
  if (typeof value === "string" && (RESPONSE_STATUSES as readonly string[]).includes(value)) return value as ResponseStatus;
  throw new Error(RESPONSE_MALFORMED);
}

/** A stored draft: none yet is the empty draft; a stored one must parse (fail closed, never a guess). */
function storedDraft(value: unknown): ResponseDraft {
  if (value === null || value === undefined) return emptyResponseDraft();
  const draft = parseResponseDraft(value);
  if (!draft) throw new Error(RESPONSE_MALFORMED);
  return draft;
}

/** The response `responderId` was asked for in the round, or null; two would be malformed. */
async function responseIn(strapi: DocumentReader, roundDocumentId: string, responderId: string): Promise<RecordValue | null> {
  const rows = await documents(strapi, RESPONSE_UID).findMany({
    filters: { round: { documentId: { $eq: roundDocumentId } }, responder: { documentId: { $eq: responderId } } },
    limit: 2,
  });
  if (rows.length > 1) throw new Error(RESPONSE_MALFORMED);
  return rows[0] ?? null;
}

const ROUND_FIELDS = ["documentId", "number", "openedAt", "closedAt"] as const;

/** MyResponse's `people` bound: the draft's own 500-item bound. */
const MY_RESPONSE_PEOPLE_MAX = 500;

/** What MyResponse adds to the stored response, read at each read and never stored (amendment items 1 and 2). */
export type MyResponseNames = { people: readonly Person[]; assignedAnalystId: string | null };

/** The people `draft` names, each once, in first-mention order: per Risk, its controls' owners, then its proposed owner. */
export function draftPersonIds(draft: ResponseDraft): string[] {
  const ids = new Set<string>();
  for (const risk of draft.risks) {
    for (const control of risk.controls) if (control.ownerId !== undefined) ids.add(control.ownerId);
    if (risk.proposedOwner) ids.add(risk.proposedOwner.ownerId);
  }
  return [...ids];
}

/**
 * The eligible people among `ids` (isEligiblePerson: active, not the Security Analyst Agent, not a registered source
 * service), as `{ documentId, displayName }` in `ids`' order, from one bounded user read. Anyone else is left out.
 */
async function eligiblePeopleIn(strapi: DocumentReader, ids: readonly string[]): Promise<Person[]> {
  const wanted = ids.filter(isId).slice(0, MY_RESPONSE_PEOPLE_MAX);
  if (wanted.length === 0) return [];
  const users = await documents(strapi, USER_UID).findMany({
    filters: { documentId: { $in: wanted } },
    fields: ["documentId", "displayName", "accountStatus"],
    populate: { roles: { fields: ["name"] } },
    limit: wanted.length,
  });
  const services = new Set(await registeredSourceServiceUserDocumentIds(strapi as never));
  const eligible = new Map<string, Person>();
  for (const user of users) {
    if (!isId(user.documentId) || typeof user.displayName !== "string") continue;
    const roles = Array.isArray(user.roles) ? user.roles as Array<{ name?: unknown }> : null;
    if (isEligiblePerson({ registeredSourceService: services.has(user.documentId), accountStatus: user.accountStatus, roles })) {
      eligible.set(user.documentId, { documentId: user.documentId, displayName: user.displayName });
    }
  }
  return wanted.flatMap((id) => eligible.get(id) ?? []);
}

/** The request's assigned Security Analyst's documentId, or null when nobody holds it. */
async function assignedAnalystIdOf(strapi: DocumentReader, requestDocumentId: string | null): Promise<string | null> {
  if (!requestDocumentId) return null;
  const request = await documents(strapi, REQUEST_UID).findOne({
    documentId: requestDocumentId, fields: ["documentId"], populate: { assignedAnalyst: { fields: ["documentId"] } },
  });
  return request ? relationId(request.assignedAnalyst) : null;
}

/** MyResponse: the round, the response's facts and draft, the Risks the caller may respond on, and its names. */
export function projectMyResponse(round: RecordValue | null, response: RecordValue | null, permittedRiskIds: readonly string[], names: MyResponseNames = { people: [], assignedAnalystId: null }): MyResponseView {
  const extra = { people: names.people.slice(0, MY_RESPONSE_PEOPLE_MAX).map((person) => ({ ...person })), assignedAnalystId: names.assignedAnalystId };
  if (!round || !response) {
    return { round: null, status: null, savedAt: null, submittedAt: null, nothingToAdd: false, carriedFromRound: null, draft: emptyResponseDraft(), permittedRiskIds: [...permittedRiskIds], people: [], assignedAnalystId: extra.assignedAnalystId };
  }
  const carried = response.carriedFromRound;
  return {
    round: { number: Number(round.number), openedAt: instant(round.openedAt), closedAt: instant(round.closedAt) },
    status: responseStatusOf(response.status),
    savedAt: instant(response.savedAt),
    submittedAt: instant(response.submittedAt),
    nothingToAdd: response.nothingToAdd === true,
    carriedFromRound: Number.isSafeInteger(carried) && (carried as number) >= 1 ? carried as number : null,
    draft: storedDraft(response.draft),
    permittedRiskIds: [...permittedRiskIds],
    ...extra,
  };
}

/** MyResponse's names for `response` (its stored draft's eligible people) and the request's assigned analyst. */
async function myResponseNames(strapi: DocumentReader, response: RecordValue | null, assignedAnalystId: string | null): Promise<MyResponseNames> {
  const draft = response ? storedDraft(response.draft) : emptyResponseDraft();
  return { people: await eligiblePeopleIn(strapi, draftPersonIds(draft)), assignedAnalystId };
}

/**
 * GET …/my_response (D-31): the caller's own response in the open round, or else in the latest round; with no response
 * of theirs there, `round` is null. Any participant who may read the assessment reads it; everyone else is refused.
 */
export async function getMyResponse(input: { strapi: RoundResponseStrapi; assessmentDocumentId: string; caller: ResponseCaller }): Promise<MyResponseView> {
  const { strapi, assessmentDocumentId, caller } = input;
  const readable = await readableParticipant(strapi, assessmentDocumentId, caller);
  const permitted = permittedRiskIdsOf(factsOf(readable.document), caller.documentId);
  const rounds = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ROUND_KIND } },
    fields: [...ROUND_FIELDS],
    sort: ["number:desc"],
    limit: ROUNDS_READ_LIMIT,
  });
  const focus = rounds.find((round) => round.closedAt === null || round.closedAt === undefined) ?? rounds[0] ?? null;
  const response = focus && isId(focus.documentId) ? await responseIn(strapi, focus.documentId, caller.documentId) : null;
  const assignedAnalystId = await assignedAnalystIdOf(strapi, relationId(readable.document.assessmentRequest));
  return projectMyResponse(focus, response, permitted, await myResponseNames(strapi, response, assignedAnalystId));
}

type OwnResponseContext = {
  facts: ParticipationFacts;
  open: OpenResponseRound;
  response: RecordValue & { documentId: string };
  assignedAnalystId: string | null;
  requestDocumentId: string;
  /** The locks' one transaction, which every raw notification read binds to. */
  trx: unknown;
};

/**
 * The caller's own response in the open round, under the request lock then the assessment serialisation, in one
 * transaction (D-31): the caller must still take part (404), a round must be open (409 RESPONSE_ROUND_NOT_OPEN) and, when
 * the body names a round, be that round (409 RESPONSE_ROUND_NOT_OPEN, amendment item 4), they must have been asked in it
 * (404), it must not be submitted (409 RESPONSE_ALREADY_SUBMITTED), and its `savedAt` must be the one the caller saw
 * (409 RESPONSE_CHANGED). Every read is a Document Service call, which joins the transaction.
 */
async function withOwnResponse<T>(input: {
  strapi: RoundResponseStrapi;
  readable: ReadableAssessment;
  assessmentDocumentId: string;
  caller: ResponseCaller;
  expectedSavedAt: string | null;
  /** The round the caller's page shows, or null when the body names none. */
  roundNumber: number | null;
  work: (context: OwnResponseContext) => Promise<T>;
}): Promise<T> {
  const { strapi, assessmentDocumentId, caller } = input;
  const requestDocumentId = relationId(input.readable.document.assessmentRequest);
  if (!requestDocumentId) notFound();
  return withRequestLock(strapi, requestDocumentId, () => withAssessmentLock(strapi, assessmentDocumentId, async ({ assessment, trx }) => {
    // Phase 17.1 (decision 17): the assessment moved to another request between the readable read and this one.
    if (relationId(assessment.assessmentRequest) !== requestDocumentId) throw new AssessmentWorkflowError(409, "CSRM assessment edit transition is invalid.", "ASSESSMENT_CHANGED");
    const facts = factsOf(assessment);
    if (participationOf(caller.documentId, facts).parts.length === 0) notFound();
    const open = assessment.openResponseRound as OpenResponseRound | null;
    if (!open) throw new AssessmentWorkflowError(409, "CSRM assessment has no response round open.", "RESPONSE_ROUND_NOT_OPEN");
    if (input.roundNumber !== null && input.roundNumber !== open.number) {
      throw new AssessmentWorkflowError(409, "CSRM response round is not the open round.", "RESPONSE_ROUND_NOT_OPEN");
    }
    const response = await responseIn(strapi, open.documentId, caller.documentId);
    if (!response || !isId(response.documentId)) notFound(RESPONSE_NOT_FOUND);
    const status = responseStatusOf(response.status);
    if (status === "submitted") throw new AssessmentWorkflowError(409, "CSRM response has already been submitted.", "RESPONSE_ALREADY_SUBMITTED");
    if (status === "not-submitted") throw new Error(RESPONSE_MALFORMED);
    if (instant(response.savedAt) !== input.expectedSavedAt) {
      throw new AssessmentWorkflowError(409, "CSRM response has changed since it was read.", "RESPONSE_CHANGED");
    }
    const request = await documents(strapi, REQUEST_UID).findOne({
      documentId: requestDocumentId, fields: ["documentId"], populate: { assignedAnalyst: { fields: ["documentId"] } },
    });
    if (!request) notFound();
    return input.work({
      facts, open, response: response as RecordValue & { documentId: string }, assignedAnalystId: relationId(request.assignedAnalyst), requestDocumentId, trx,
    });
  }));
}

/** The caller's response as written, with the round it belongs to and the Risks in the record-read order. */
async function writtenResponse(strapi: DocumentReader, readable: ReadableAssessment, caller: ResponseCaller, context: OwnResponseContext): Promise<MyResponseView> {
  const round = await documents(strapi, ROUND_UID).findOne({ documentId: context.open.documentId, fields: [...ROUND_FIELDS] });
  const response = await documents(strapi, RESPONSE_UID).findOne({ documentId: context.response.documentId });
  const permitted = new Set(permittedRiskIdsOf(context.facts, caller.documentId));
  const ordered = permittedRiskIdsOf(factsOf(readable.document), caller.documentId).filter((riskId) => permitted.has(riskId));
  return projectMyResponse(round, response, ordered, await myResponseNames(strapi, response, context.assignedAnalystId));
}

/**
 * PUT …/my_response (D-31, D-33): autosave of the caller's whole draft. Refusals, in order: the caller (404), the body
 * (400), then under the locks the round, the response and its savedAt (withOwnResponse), the Risks (404, 403
 * RESPONSE_NOT_PERMITTED) and the owners (409). It never refuses an incomplete draft and never creates an item.
 */
export async function saveMyResponse(input: {
  strapi: RoundResponseStrapi;
  assessmentDocumentId: string;
  caller: ResponseCaller;
  body: unknown;
  now?: () => Date;
}): Promise<MyResponseView> {
  const { strapi, assessmentDocumentId, caller } = input;
  const readable = await readableParticipant(strapi, assessmentDocumentId, caller);
  const { expectedSavedAt, draft, roundNumber } = parseMyResponseSave(input.body);
  return withOwnResponse({
    strapi, readable, assessmentDocumentId, caller, expectedSavedAt, roundNumber,
    work: async (context) => {
      await assertDraftAllowed(strapi, draft, { facts: context.facts, viewerId: caller.documentId, assignedAnalystId: context.assignedAnalystId });
      const savedAt = (input.now ?? (() => new Date()))().toISOString();
      await documents(strapi, RESPONSE_UID).update({ documentId: context.response.documentId, data: { draft, status: "draft", savedAt } });
      return writtenResponse(strapi, readable, caller, context);
    },
  });
}

/**
 * POST …/my_response/submit (D-31, D-35): submits the caller's saved draft once. The same refusals as a save, then
 * completeness (409 RESPONSE_INCOMPLETE with the issue list); then one item per proposal, created only here, and the
 * response frozen as submitted with its draft kept. Nothing to add is recorded when the response holds no item.
 */
export async function submitMyResponse(input: {
  strapi: RoundResponseStrapi;
  assessmentDocumentId: string;
  caller: ResponseCaller;
  body: unknown;
  now?: () => Date;
}): Promise<MyResponseView> {
  const { strapi, assessmentDocumentId, caller } = input;
  const readable = await readableParticipant(strapi, assessmentDocumentId, caller);
  const { expectedSavedAt, roundNumber } = parseMyResponseSubmit(input.body);
  return withOwnResponse({
    strapi, readable, assessmentDocumentId, caller, expectedSavedAt, roundNumber,
    work: async (context) => {
      const draft = storedDraft(context.response.draft);
      const permitted = await assertDraftAllowed(strapi, draft, { facts: context.facts, viewerId: caller.documentId, assignedAnalystId: context.assignedAnalystId });
      const now = (input.now ?? (() => new Date()))();
      const issues = responseCompletenessIssues(draft, { permittedRiskIds: permitted, todayUtc: utcCalendarDate(now) });
      if (issues.length > 0) throw new ResponseIncompleteError(issues.slice(0, ISSUES_MAX));
      const items = responseDraftToItems(draft);
      for (const item of items) {
        await documents(strapi, ITEM_UID).create({ data: {
          response: context.response.documentId,
          round: context.open.documentId,
          assessment: assessmentDocumentId,
          risk: item.riskId,
          position: item.position,
          kind: item.kind,
          proposal: item.proposal,
        } });
      }
      await documents(strapi, RESPONSE_UID).update({
        documentId: context.response.documentId,
        data: { status: "submitted", submittedAt: now.toISOString(), nothingToAdd: items.length === 0 },
      });
      // D-57 (G-18): the assigned analyst is told, at the submission's own instant; nobody while unassigned (D-06).
      await notify(strapi as unknown as NotifyStrapi, {
        kind: "response-submitted",
        actorDocumentId: caller.documentId,
        requestDocumentId: context.requestDocumentId,
        assessmentDocumentId,
        roundNumber: context.open.number,
        at: now,
      });
      // D-20 (W17): the submitter's own request no longer waits; every unread one on the assessment is this round's.
      await readNotificationsOnActing(context.trx as Knex.Transaction, {
        act: "submit-response",
        recipientDocumentId: caller.documentId,
        subjectDocumentId: assessmentDocumentId,
        now,
      });
      return writtenResponse(strapi, readable, caller, context);
    },
  });
}

/* ---------------------------------------------------------------------------------------------------------------------
 * The rounds read (D-36)
 * ------------------------------------------------------------------------------------------------------------------- */

/** Who reads the rounds: a human Security Analyst, or a participant who may read the assessment now. */
export type RoundsViewer = "analyst" | "participant";

/**
 * A decided item's decision (ResponseItemDecisionView; 17-13, D-38 to D-40): the decision with its reason and who made
 * it, the proposed values the analyst changed while accepting, and for an accepted control the implementation it
 * created and the library control's number and name.
 */
export type ResponseItemDecisionView = {
  decision: "accepted" | "rejected" | "lapsed";
  reason: string | null;
  decidedBy: Person | null;
  decidedAt: string | null;
  changed: string[];
  controlImplementationId: string | null;
  controlLabel: string | null;
  /** Amendment item 3: for an accepted proposed owner, the owner it replaced while still an active user; else null. */
  previousOwner: Person | null;
};

/** A library control as an accepted control's label names it: its number, then its name. */
export type DecisionControl = { controlNumber: string; name: string };

const DECISION_CHANGEABLE_FIELDS: readonly string[] = ["controlStatus", "ownerId", "dueDate", "evidence"];

/** One item of a submitted response (ResponseItemView): its proposal, flat, with the owner it names by name. */
export type ResponseItemView = {
  documentId: string;
  riskId: string;
  position: number;
  kind: "proposed-control" | "proposed-owner" | "comment";
  controlKey: string | null;
  title: string | null;
  description: string | null;
  controlStatus: "Existing" | "Planned" | null;
  owner: Person | null;
  dueDate: string | null;
  evidence: string | null;
  reason: string | null;
  text: string | null;
  decision: ResponseItemDecisionView | null;
};

/** One submitted response (SubmittedResponse), attributed with the responder, their parts at opening and `former`. */
export type SubmittedResponseView = {
  documentId: string;
  responder: Person;
  parts: ParticipantPart[];
  former: boolean;
  submittedAt: string;
  nothingToAdd: boolean;
  items: ResponseItemView[];
};

export type ResponseRoundsView = { rounds: Array<{ round: RecordValue; responses: SubmittedResponseView[] }> };

/** What the projection reads: the rounds newest first, every response and every submitted response's item. */
export type ResponseRoundsFacts = {
  rounds: readonly RecordValue[];
  responses: readonly RecordValue[];
  items: readonly RecordValue[];
  /** The people the items name (owners) and the deciding analysts, by documentId. */
  people: ReadonlyMap<string, Person>;
  /** The library controls accepted controls name, by documentId (17-13). */
  controls?: ReadonlyMap<string, DecisionControl>;
  /** The owners accepted proposed owners replaced who are still active users, by documentId (amendment item 3). */
  previousOwners?: ReadonlyMap<string, Person>;
  /** The assessment's current participation facts, for `former`. */
  facts: ParticipationFacts;
  viewer: RoundsViewer;
};

function textOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/* The rounds read names a person with a blank name when the populated record holds none (BR-10's second form). */
const BLANK_NAME = { blankName: true } as const;

function partsOf(partsAtOpening: unknown): ParticipantPart[] {
  const parts = isRecord(partsAtOpening) && Array.isArray(partsAtOpening.parts) ? partsAtOpening.parts : [];
  return PARTICIPANT_PARTS.filter((part) => parts.includes(part));
}

/* An item's stored proposal (item v1), server-written at submission; anything else fails closed. */
function proposalOf(item: RecordValue): RecordValue {
  if (!isRecord(item.proposal) || item.proposal.schemaVersion !== 1) throw new Error(RESPONSE_MALFORMED);
  return item.proposal;
}

function controlLabelOf(control: DecisionControl | undefined): string | null {
  if (!control) return null;
  const number = control.controlNumber.trim();
  const name = control.name.trim();
  return name.length > 0 && name !== number ? `${number} · ${name}` : number;
}

/* The owner an accepted proposed owner replaced (`decidedValues.previousOwnerId`), or null for any other decision. */
function previousOwnerIdOf(item: RecordValue): string | null {
  if (item.kind !== "proposed-owner" || item.decision !== "accepted" || !isRecord(item.decidedValues)) return null;
  return isId(item.decidedValues.previousOwnerId) ? item.decidedValues.previousOwnerId : null;
}

/* The decision facts of a decided item; anything but a known decision fails closed (never a guess). */
function projectDecision(item: RecordValue, controls: ReadonlyMap<string, DecisionControl>, previousOwners: ReadonlyMap<string, Person>): ResponseItemDecisionView {
  const decision = item.decision;
  if (decision !== "accepted" && decision !== "rejected" && decision !== "lapsed") throw new Error(RESPONSE_MALFORMED);
  const values = isRecord(item.decidedValues) ? item.decidedValues : null;
  const changed = values && Array.isArray(values.changed) ? DECISION_CHANGEABLE_FIELDS.filter((field) => (values.changed as unknown[]).includes(field)) : [];
  const controlId = decision === "accepted" && values && isId(values.controlId) ? values.controlId : null;
  const previousOwnerId = previousOwnerIdOf(item);
  return {
    decision,
    reason: textOrNull(item.decisionReason),
    decidedBy: personOf(item.decidedBy, BLANK_NAME),
    decidedAt: instant(item.decidedAt),
    changed,
    controlImplementationId: decision === "accepted" ? relationId(item.controlImplementation) : null,
    controlLabel: controlId === null ? null : controlLabelOf(controls.get(controlId)),
    previousOwner: previousOwnerId === null ? null : previousOwners.get(previousOwnerId) ?? null,
  };
}

function projectItem(item: RecordValue, people: ReadonlyMap<string, Person>, controls: ReadonlyMap<string, DecisionControl>, previousOwners: ReadonlyMap<string, Person>): ResponseItemView {
  const kind = item.kind;
  if (kind !== "proposed-control" && kind !== "proposed-owner" && kind !== "comment") throw new Error(RESPONSE_MALFORMED);
  const riskId = relationId(item.risk);
  if (!isId(item.documentId) || riskId === null || !Number.isSafeInteger(item.position)) throw new Error(RESPONSE_MALFORMED);
  const proposal = proposalOf(item);
  const control = kind === "proposed-control";
  const ownerId = kind === "comment" ? null : textOrNull(proposal.ownerId);
  const status = proposal.status === "Existing" || proposal.status === "Planned" ? proposal.status : null;
  const decided = typeof item.decision === "string" && item.decision.length > 0;
  return {
    documentId: item.documentId,
    riskId,
    position: item.position as number,
    kind,
    controlKey: control ? textOrNull(proposal.key) : null,
    title: control ? textOrNull(proposal.title) : null,
    description: control ? textOrNull(proposal.description) : null,
    controlStatus: control ? status : null,
    owner: ownerId === null ? null : people.get(ownerId) ?? null,
    dueDate: control ? textOrNull(proposal.dueDate) : null,
    evidence: control ? textOrNull(proposal.evidence) : null,
    reason: kind === "proposed-owner" ? textOrNull(proposal.reason) : null,
    text: kind === "comment" ? textOrNull(proposal.text) : null,
    decision: decided ? projectDecision(item, controls, previousOwners) : null,
  };
}

/**
 * ResponseRoundsView (D-36), pure: every round newest first, with its counts and its submitted responses in the order
 * they were submitted, each attributed (the responder's name, their parts at opening, `former` when they take no part
 * now) with its items in position order. Drafts are never read here. A participant never receives an item on a
 * withdrawn Risk, nor a lapsed one; an analyst receives every item.
 */
export function projectResponseRoundsView(input: ResponseRoundsFacts): ResponseRoundsView {
  const responsesByRound = new Map<string, RecordValue[]>();
  for (const response of input.responses) {
    const roundId = relationId(response.round);
    if (roundId !== null) responsesByRound.set(roundId, [...(responsesByRound.get(roundId) ?? []), response]);
  }
  const itemsByResponse = new Map<string, RecordValue[]>();
  for (const item of input.items) {
    const responseId = relationId(item.response);
    if (responseId === null) continue;
    if (input.viewer === "participant" && (!isActiveRisk(item.risk) || item.decision === "lapsed")) continue;
    itemsByResponse.set(responseId, [...(itemsByResponse.get(responseId) ?? []), item]);
  }
  return {
    rounds: input.rounds.map((round) => {
      const asked = responsesByRound.get(String(round.documentId)) ?? [];
      const submitted = asked
        .filter((response) => response.status === "submitted")
        .sort((left, right) => String(instant(left.submittedAt)).localeCompare(String(instant(right.submittedAt))) || String(left.documentId).localeCompare(String(right.documentId)));
      return {
        round: projectResponseRound(round, { askedCount: asked.length, submittedCount: submitted.length }),
        responses: submitted.map((response) => {
          const responder = personOf(response.responder, BLANK_NAME);
          const submittedAt = instant(response.submittedAt);
          if (!isId(response.documentId) || responder === null || submittedAt === null) throw new Error(RESPONSE_MALFORMED);
          return {
            documentId: response.documentId,
            responder,
            parts: partsOf(response.partsAtOpening),
            former: participationOf(responder.documentId, input.facts).parts.length === 0,
            submittedAt,
            nothingToAdd: response.nothingToAdd === true,
            items: [...(itemsByResponse.get(response.documentId) ?? [])]
              .sort((left, right) => Number(left.position) - Number(right.position))
              .map((item) => projectItem(item, input.people, input.controls ?? new Map(), input.previousOwners ?? new Map())),
          };
        }),
      };
    }),
  };
}

/**
 * GET …/response_rounds (D-36): the rounds read. A human Security Analyst (the fixed analyst read) reads every
 * assessment's rounds; a participant reads them once they may read the assessment; everyone else gets 404.
 */
export async function listResponseRounds(input: { strapi: RoundResponseStrapi; assessmentDocumentId: string; caller: ResponseCaller }): Promise<ResponseRoundsView> {
  const { strapi, assessmentDocumentId, caller } = input;
  if (!isId(assessmentDocumentId) || !isId(caller.documentId)) notFound();
  let viewer: RoundsViewer = "participant";
  let readable: ReadableAssessment | null;
  if (await isHumanAnalystCaller(strapi, caller)) {
    viewer = "analyst";
    readable = await findReadableAssessment({
      documents: documents(strapi, ASSESSMENT_UID), rounds: documents(strapi, ROUND_UID), viewer: { kind: "analyst" }, documentId: assessmentDocumentId,
    });
    if (!readable) notFound();
  } else {
    readable = await readableParticipant(strapi, assessmentDocumentId, caller, false);
  }
  const facts = factsOf(readable.document);
  const rounds = await documents(strapi, ROUND_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, kind: { $eq: ROUND_KIND } },
    populate: { openedBy: { fields: ["documentId", "displayName"] }, closedBy: { fields: ["documentId", "displayName"] } },
    sort: ["number:desc"],
    limit: ROUNDS_READ_LIMIT,
  });
  // Never the draft: the responses' facts and their responder only.
  const responses = await documents(strapi, RESPONSE_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } } },
    fields: ["documentId", "status", "partsAtOpening", "submittedAt", "nothingToAdd"],
    populate: { round: { fields: ["documentId"] }, responder: { fields: ["documentId", "displayName"] } },
  });
  const items = await documents(strapi, ITEM_UID).findMany({
    filters: { assessment: { documentId: { $eq: assessmentDocumentId } }, response: { status: { $eq: "submitted" } } },
    fields: ["documentId", "position", "kind", "proposal", "decision", "decisionReason", "decidedAt", "decidedValues"],
    populate: {
      response: { fields: ["documentId"] },
      risk: { fields: ["documentId", "withdrawnAt"] },
      decidedBy: { fields: ["documentId", "displayName"] },
      controlImplementation: { fields: ["documentId"] },
    },
    sort: ["position:asc"],
  });
  const ownerIds = new Set<string>();
  for (const item of items) {
    const ownerId = isRecord(item.proposal) ? item.proposal.ownerId : null;
    if (isId(ownerId)) ownerIds.add(ownerId);
  }
  const people = await resolvePeople(strapi as unknown as RequestPeopleStrapi, ownerIds);
  // 17-13: the library controls the accepted controls name, for their labels.
  const controlIds = new Set<string>();
  for (const item of items) {
    const controlId = item.decision === "accepted" && isRecord(item.decidedValues) ? item.decidedValues.controlId : null;
    if (isId(controlId)) controlIds.add(controlId);
  }
  const controls = new Map<string, DecisionControl>();
  if (controlIds.size > 0) {
    const rows = await documents(strapi, CONTROL_UID).findMany({
      filters: { documentId: { $in: [...controlIds] } }, fields: ["documentId", "controlNumber", "name"], limit: controlIds.size,
    });
    for (const row of rows) {
      if (isId(row.documentId)) controls.set(row.documentId, { controlNumber: String(row.controlNumber ?? ""), name: String(row.name ?? "") });
    }
  }
  // Amendment item 3: the owners accepted proposed owners replaced, resolved now, while they are still active users.
  const previousOwnerIds = new Set(items.map(previousOwnerIdOf).filter((id): id is string => id !== null));
  const previousOwners = new Map<string, Person>();
  if (previousOwnerIds.size > 0) {
    const rows = await documents(strapi, USER_UID).findMany({
      filters: { documentId: { $in: [...previousOwnerIds] }, accountStatus: { $eq: "active" } }, fields: ["documentId", "displayName"], limit: previousOwnerIds.size,
    });
    for (const row of rows) {
      const person = personOf(row, BLANK_NAME);
      if (person) previousOwners.set(person.documentId, person);
    }
  }
  return projectResponseRoundsView({ rounds, responses, items, people, controls, previousOwners, facts, viewer });
}
