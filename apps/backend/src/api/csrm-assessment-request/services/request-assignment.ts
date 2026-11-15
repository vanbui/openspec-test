import type { Knex } from "knex";

import { isActiveRisk } from "../../../csrm/active-risk";
import type { ConflictReason } from "../../../csrm/conflict-reasons";
import { isRegisteredSourceServiceUser, registeredSourceServiceUserDocumentIds } from "../../../iam/identity/source-principal";
import { readNotificationsOnReversal } from "../../csrm-notification/services/notification-repository";
import { notify, type NotifyStrapi } from "../../csrm-notification/services/notification-service";
import { HUMAN_SECURITY_ANALYST_ROLE_NAME, type RoleGrant } from "../../../policies/csrm-authorization";
import {
  ASSIGNMENT_REASON_MAX_LENGTH,
  ASSIGNMENT_LOG_SCHEMA_VERSION,
  appendAssignmentEvent,
  canAppendAssignmentEvent,
  readAssignmentHistory,
} from "./assignment-log";
import {
  allowedAssignmentActions,
  deriveAssignmentAction,
  isEligibleAssignee,
  namedParticipantDocumentIds,
  requiresAssignee,
  type AssignmentAssessmentFacts,
  type AssignmentLogAction,
  type AssignmentViewAction,
} from "./request-assignment-policy";
import { withRequestLock, type RequestLockStrapi } from "./request-lock";
import { projectPerson, resolvePeople, type Person, type RequestPeopleStrapi } from "./request-people";

/*
 * PUT /api/v1/assessment_requests/{requestId}/assignee (Phase 13 D-05, D-08, D-09): the only writer of a request's
 * four assignment facts. The caller names the new analyst (or null to unassign) and the assignee they last saw; the
 * server derives the action, and inside the one request lock (request-lock.ts) decides, in this order:
 *
 *   the caller is not an eligible human analyst     403, before anything is read (WR-101: the Agent role excluded)
 *   the request is missing                          404
 *   the caller raised the request (G-1)             403 OWN_REQUEST, before anything else is decided (Pitfall 5)
 *   the caller is a named risk owner (G-11)         409 ACTOR_IS_RISK_OWNER (Phase 17 D-18)
 *   the caller is a named executive approver        409 ACTOR_IS_EXECUTIVE_APPROVER (Phase 17.1 D-18, D-56)
 *   the request is a draft                          409 REQUEST_NOT_SUBMITTED
 *   the assignee is not the one the caller saw      409 ASSIGNMENT_CHANGED (compare-and-set)
 *   the target may not hold the request             409 ASSIGNEE_NOT_ELIGIBLE (a named risk owner included, Phase 17,
 *                                                   and a named executive approver, Phase 17.1)
 *   the target already holds it                     200, a no-op that writes no event, before the release rule (IN-101)
 *   unassigning a released request someone holds   409 ASSIGNMENT_REQUIRED
 *   unassigning once the assessment is shared       409 ASSIGNMENT_REQUIRED (Phase 17 D-15: the gate is set)
 *   the log cannot take the event                   409 HISTORY_UNAVAILABLE, nothing written
 *
 * and otherwise writes the facts and one log event in one `documents.update`, in the lock's transaction. Every read
 * that decides happens after the lock, and every one of them is a Document Service call, which joins the transaction.
 *
 * Phase 19.1 (D-05, D-06, D-11; docs/contract-gaps/phase-13-request-assignment.md "Phase 19.1 amendment"): a change that
 * names a new assignee tells them `request-assigned` through the one notification writer, in this same transaction, so
 * the change and its notification commit or fail together. The writer never tells the actor, so a pick-up tells nobody;
 * an unassignment and a no-op tell nobody either. A change that takes the request away from an analyst (a reassignment,
 * an unassignment or the Undo of an assignment) reads, in the same transaction, every unread security-analyst-part
 * notification that analyst holds on the request (D-21, Orchestrator Confirmation): the work no longer waits for them.
 * The response, refusals and log are unchanged.
 */

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const USER_UID = "api::idambox-user.idambox-user";
const MAX_ID_LENGTH = 255;
const BODY_KEYS = ["data"] as const;
const DATA_KEYS = ["analyst", "expectedAnalyst", "reason"] as const;
const INVALID = "CSRM request assignment data is invalid.";
const HUMAN_ANALYST_ONLY = "CSRM request assignment requires a human Security Analyst.";

type RecordValue = Record<string, unknown>;

type RequestDocuments = {
  findOne: (query: RecordValue) => Promise<RecordValue | null>;
  update: (query: RecordValue) => Promise<RecordValue>;
};

export type AssignmentStrapi = RequestLockStrapi & {
  documents: (uid: string) => RequestDocuments & ReturnType<RequestPeopleStrapi["documents"]>;
};

export type AssigneeChange = { analyst: string | null; expectedAnalyst: string | null; reason: string | null };

/**
 * The caller of an assignment read or change. `humanAnalyst` is the policy's `eligibleHumanAnalyst` fact (WR-101): the
 * caller holds the operation through the human Security Analyst role and is an eligible person, so a user who also holds
 * the Security Analyst Agent role is neither offered nor allowed an assignment action.
 */
export type AssignmentViewer = { documentId: string; humanAnalyst: boolean };

export type AssignmentEventView = {
  action: AssignmentLogAction;
  by: Person | null;
  at: string;
  from: Person | null;
  to: Person | null;
  reason: string | null;
};

export type RequestAssignmentView = {
  assignee: Person | null;
  assignedBy: Person | null;
  assignedAt: string | null;
  actions: AssignmentViewAction[];
  ownRequest: boolean;
  history: AssignmentEventView[] | null;
  /** The analyst reading the view (13-09): the person a pick-up or an "assign to me" names. */
  viewer: Person;
};

export class AssignmentError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409,
    readonly reason?: ConflictReason,
  ) {
    super(message);
    this.name = "AssignmentError";
  }
}

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function relationId(value: unknown): string | null {
  return isRecord(value) && typeof value.documentId === "string" && value.documentId.length > 0 ? value.documentId : null;
}

function exactKeys(value: RecordValue, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function userId(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_ID_LENGTH || value.trim() !== value) {
    throw new AssignmentError(INVALID, 400);
  }
  return value;
}

/* C0 control characters other than the newline: a reason is plain text on one or more lines. */
const DISALLOWED_CONTROL = /[\u0000-\u0009\u000b-\u001f]/;

/** The published body, exactly: `{ data: { analyst, expectedAnalyst, reason? } }`; anything else is 400. */
export function parseAssigneeChange(body: unknown): AssigneeChange {
  if (!isRecord(body) || !exactKeys(body, BODY_KEYS) || !isRecord(body.data) || !exactKeys(body.data, DATA_KEYS)) {
    throw new AssignmentError(INVALID, 400);
  }
  const { data } = body;
  if (!("analyst" in data) || !("expectedAnalyst" in data)) throw new AssignmentError(INVALID, 400);
  let reason: string | null = null;
  if (data.reason !== undefined) {
    if (typeof data.reason !== "string") throw new AssignmentError(INVALID, 400);
    const trimmed = data.reason.trim();
    if (trimmed.length === 0 || trimmed.length > ASSIGNMENT_REASON_MAX_LENGTH || DISALLOWED_CONTROL.test(trimmed)) {
      throw new AssignmentError(INVALID, 400);
    }
    reason = trimmed;
  }
  return { analyst: userId(data.analyst), expectedAnalyst: userId(data.expectedAnalyst), reason };
}

function instant(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number" && !(value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** The people a request's assignment and history name, and the viewing analyst, whom the view names too. */
export function assignmentPeopleIds(request: RecordValue, viewerDocumentId: string): string[] {
  const ids = [viewerDocumentId, relationId(request.assignedAnalyst), relationId(request.assignedBy)];
  for (const event of readAssignmentHistory(request.assignmentLog) ?? []) ids.push(event.by, event.from, event.to);
  return ids.filter((id): id is string => id !== null);
}

/**
 * What an analyst sees of a request's assignment: the assignee, who assigned them and when, what this viewer may do,
 * whether the viewer raised the request, the history newest first (null when the stored log is malformed:
 * "history unavailable", never a failed read) and the viewer themselves, whom a pick-up or an "assign to me" sends as
 * the analyst (13-09). People are documentId and display name only.
 */
export function projectAnalystAssignment(
  request: RecordValue,
  viewer: AssignmentViewer,
  people: ReadonlyMap<string, Person>,
  /** The request's assessment facts the operation checks (open item 1); null offers nothing. */
  assessment: AssignmentAssessmentFacts | null,
): RequestAssignmentView {
  const person = (id: string | null): Person | null => (id === null ? null : people.get(id) ?? null);
  const requestorDocumentId = relationId(request.requestor);
  const assigneeDocumentId = relationId(request.assignedAnalyst);
  const history = readAssignmentHistory(request.assignmentLog);
  return {
    assignee: person(assigneeDocumentId),
    assignedBy: person(relationId(request.assignedBy)),
    assignedAt: assigneeDocumentId === null ? null : instant(request.assignedAt),
    actions: allowedAssignmentActions({ requestStatus: request.requestStatus, requestorDocumentId, assigneeDocumentId, assessment }, viewer),
    ownRequest: requestorDocumentId !== null && requestorDocumentId === viewer.documentId,
    history: history === null ? null : history.map((event) => ({
      action: event.action,
      by: person(event.by),
      at: event.at,
      from: person(event.from),
      to: person(event.to),
      reason: event.reason,
    })),
    viewer: person(viewer.documentId) ?? { documentId: viewer.documentId, displayName: "" },
  };
}

const ASSIGNMENT_READ = {
  fields: ["requestStatus", "assignedAt", "assignmentLog"],
  populate: {
    requestor: { fields: ["documentId"] },
    assignedAnalyst: { fields: ["documentId"] },
    assignedBy: { fields: ["documentId"] },
  },
} as const;

type EligibilityRead = { documentId?: unknown; displayName?: unknown; accountStatus?: unknown; roles?: RoleGrant[] };

/* The grants eligibility reads: each role's functions and their FunctionApis (isEligibleAssignee). */
const ELIGIBILITY_ROLES_POPULATE = {
  roles: { fields: ["name"], populate: { functions: { fields: ["name"], populate: { functionApis: { fields: ["url"] } } } } },
} as const;

/* The reads of the request's assessment that the owner rules make: Document Service reads, which join a lock's trx. */
type OwnershipReader = { documents: unknown };
type OwnershipDocuments = { findMany: (query: RecordValue) => Promise<RecordValue[]> };

/* The request's assessment with its Risks' owners and, unsanitised, its private gate. */
const OWNERSHIP_POPULATE = {
  // No `fields` list here: the gate is a private attribute, which a query's `fields` refuses (ValidationError), and
  // the Document Service returns it unsanitised with the assessment's other scalars.
  assessment: {
    populate: { risks: { fields: ["documentId", "withdrawnAt"], populate: { riskOwner: { fields: ["documentId"] }, executiveApprover: { fields: ["documentId"] } } } },
  },
} as const;

/*
 * One read request's facts: the current owners and (Phase 17.1) named executive approvers of its assessment's
 * non-withdrawn Risks, and its gate.
 */
function ownershipOf(request: RecordValue | undefined): AssignmentAssessmentFacts {
  const assessment = isRecord(request?.assessment) ? request.assessment : null;
  const owners = new Set<string>();
  const approvers = new Set<string>();
  for (const risk of assessment && Array.isArray(assessment.risks) ? assessment.risks : []) {
    if (!isActiveRisk(risk)) continue;
    const ownerId = relationId((risk as RecordValue).riskOwner);
    const approverId = relationId((risk as RecordValue).executiveApprover);
    if (ownerId !== null) owners.add(ownerId);
    if (approverId !== null) approvers.add(approverId);
  }
  return {
    namedOwnerDocumentIds: owners,
    namedExecutiveApproverDocumentIds: approvers,
    sharedWithParticipants: assessment !== null && assessment.sharedWithParticipantsAt != null,
  };
}

/*
 * The requests' assessments as G-11 reads them (D-15, D-18), keyed by request documentId, from one bounded read: the
 * current owners of each assessment's non-withdrawn Risks (the one active-risk rule) and whether it carries the gate
 * (`sharedWithParticipantsAt`). A request with no assessment has no owners and no gate; a request not found is absent.
 * The assignment view and the review queue read it so they offer exactly what the operation takes (open item 1).
 */
export async function requestsAssessmentOwnership(strapi: OwnershipReader, requestDocumentIds: readonly string[]): Promise<Map<string, AssignmentAssessmentFacts>> {
  const ids = [...new Set(requestDocumentIds.filter((id) => typeof id === "string" && id.length > 0))];
  const facts = new Map<string, AssignmentAssessmentFacts>();
  if (ids.length === 0) return facts;
  const requests = await (strapi as { documents: (uid: string) => OwnershipDocuments }).documents(REQUEST_UID).findMany({
    filters: { documentId: { $in: ids } },
    fields: ["documentId"],
    populate: OWNERSHIP_POPULATE,
    limit: ids.length,
  });
  for (const request of requests) {
    if (typeof request.documentId === "string") facts.set(request.documentId, ownershipOf(request));
  }
  return facts;
}

/* One request's assessment as G-11 reads it; a request not found has no owners and no gate. */
export async function requestAssessmentOwnership(strapi: OwnershipReader, requestDocumentId: string): Promise<AssignmentAssessmentFacts> {
  return (await requestsAssessmentOwnership(strapi, [requestDocumentId])).get(requestDocumentId) ?? ownershipOf(undefined);
}

/**
 * The named risk owners of the request's assessment (G-11, D-18): the current owners of its non-withdrawn Risks, empty
 * when it has none. The assignment operation reads it inside its request lock, the eligible-analyst read before it
 * filters, and both note AI-input paths inside theirs, so every one of them decides on the same set.
 */
export async function namedOwnerDocumentIdsOf(strapi: OwnershipReader, requestDocumentId: string): Promise<ReadonlySet<string>> {
  return (await requestAssessmentOwnership(strapi, requestDocumentId)).namedOwnerDocumentIds;
}

async function loadEligibilityUser(strapi: AssignmentStrapi, documentId: string) {
  if (await isRegisteredSourceServiceUser(strapi, documentId)) return null;
  const user = await strapi.documents(USER_UID).findOne({
    documentId,
    fields: ["documentId", "accountStatus"],
    populate: ELIGIBILITY_ROLES_POPULATE,
  }) as EligibilityRead | null;
  if (!user || typeof user.documentId !== "string") return null;
  return { documentId: user.documentId, accountStatus: user.accountStatus, roles: Array.isArray(user.roles) ? user.roles : [] };
}

export async function changeRequestAssignee(input: {
  strapi: AssignmentStrapi;
  requestDocumentId: string;
  viewer: AssignmentViewer;
  body: unknown;
  now?: Date;
}): Promise<RequestAssignmentView> {
  // WR-101 (G-1, D-05): the acting analyst's own eligibility, before the body or the request is read.
  if (input.viewer.humanAnalyst !== true) throw new AssignmentError(HUMAN_ANALYST_ONLY, 403);
  const change = parseAssigneeChange(input.body);
  const actor = input.viewer.documentId;
  if (!input.requestDocumentId || !actor) throw new AssignmentError(INVALID, 400);
  return withRequestLock(input.strapi, input.requestDocumentId, async (trx) => {
    const requests = input.strapi.documents(REQUEST_UID);
    const request = await requests.findOne({ documentId: input.requestDocumentId, ...ASSIGNMENT_READ });
    if (!request) throw new AssignmentError("CSRM assessment request was not found.", 404);
    const requestorDocumentId = relationId(request.requestor);
    // G-1, checked first (Pitfall 5): on a request they raised, an analyst is its Requestor and takes no assignment action.
    if (requestorDocumentId === actor) {
      throw new AssignmentError("CSRM request assignment is denied.", 403, "OWN_REQUEST");
    }
    // G-11 (D-18), read under this lock, which every owner change takes first (research §G): choosing one's assessor
    // is the conflict, so a named owner takes no assignment action, whoever the target.
    const ownership = await requestAssessmentOwnership(input.strapi, input.requestDocumentId);
    if (ownership.namedOwnerDocumentIds.has(actor)) {
      throw new AssignmentError("CSRM request assignment is denied to an owner of one of its risks.", 409, "ACTOR_IS_RISK_OWNER");
    }
    // Phase 17.1 (G-11, D-18, D-56): nor does a named executive approver, who decides the risks the analyst assesses.
    if (ownership.namedExecutiveApproverDocumentIds.has(actor)) {
      throw new AssignmentError("CSRM request assignment is denied to an executive approver of one of its risks.", 409, "ACTOR_IS_EXECUTIVE_APPROVER");
    }
    if (request.requestStatus === "draft") {
      throw new AssignmentError("CSRM assessment request is not submitted.", 409, "REQUEST_NOT_SUBMITTED");
    }
    const current = relationId(request.assignedAnalyst);
    if (current !== change.expectedAnalyst) {
      throw new AssignmentError("CSRM request assignment has changed.", 409, "ASSIGNMENT_CHANGED");
    }
    if (change.analyst !== null) {
      const target = await loadEligibilityUser(input.strapi, change.analyst);
      if (!isEligibleAssignee(target, { requestorDocumentId, namedOwnerDocumentIds: namedParticipantDocumentIds(ownership) })) {
        throw new AssignmentError("CSRM request assignee is not eligible.", 409, "ASSIGNEE_NOT_ELIGIBLE");
      }
    } else if (current !== null && requiresAssignee(request.requestStatus)) {
      // IN-101: unassigning a request nobody holds changes nothing, so it is the no-op below, never this refusal.
      throw new AssignmentError("CSRM released request must keep an assigned analyst.", 409, "ASSIGNMENT_REQUIRED");
    } else if (current !== null && ownership.sharedWithParticipants) {
      // D-15: from the first release for response, participants wait on an accountable analyst, as after release.
      throw new AssignmentError("CSRM shared request must keep an assigned analyst.", 409, "ASSIGNMENT_REQUIRED");
    }

    const action = deriveAssignmentAction(current, change.analyst, actor);
    let result = request;
    if (action !== null) {
      if (!canAppendAssignmentEvent(request.assignmentLog)) {
        throw new AssignmentError("CSRM request assignment history is unavailable.", 409, "HISTORY_UNAVAILABLE");
      }
      const now = input.now ?? new Date();
      const at = now.toISOString();
      const assignmentLog = appendAssignmentEvent(request.assignmentLog, {
        schemaVersion: ASSIGNMENT_LOG_SCHEMA_VERSION,
        action,
        by: actor,
        at,
        from: current,
        to: change.analyst,
        reason: change.reason,
      });
      result = await requests.update({
        documentId: input.requestDocumentId,
        data: {
          assignedAnalyst: change.analyst,
          assignedAt: change.analyst === null ? null : at,
          assignedBy: change.analyst === null ? null : actor,
          assignmentLog,
        },
        ...ASSIGNMENT_READ,
      });
      if (current !== null) {
        // D-21: the former assignee's waiting analyst-part notifications on this request, read on the lock's own trx.
        await readNotificationsOnReversal(trx as Knex.Transaction, {
          reversal: "change-assignee",
          subjectDocumentId: input.requestDocumentId,
          formerAssigneeDocumentId: current,
          now,
        });
      }
      if (change.analyst !== null) {
        // D-11: the new assignee is told at the assignment's own instant; notify drops the actor (a pick-up, D-06).
        await notify(input.strapi as unknown as NotifyStrapi, {
          kind: "request-assigned",
          actorDocumentId: actor,
          requestDocumentId: input.requestDocumentId,
          assigneeDocumentId: change.analyst,
          at: now,
        });
      }
    }
    const people = await resolvePeople(input.strapi, assignmentPeopleIds(result, actor));
    return projectAnalystAssignment(result, input.viewer, people, ownership);
  });
}

/** The most people the eligible-analyst read returns (D-06): a picker shows a short list and is searched by name. */
export const ASSIGNABLE_ANALYSTS_LIMIT = 50;
/** The bound of the one candidate read the eligible list is filtered from. */
export const ASSIGNABLE_CANDIDATES_LIMIT = 200;

/**
 * GET /api/v1/assessment_requests/{requestId}/assignable_analysts (Phase 13 D-06, D-07): exactly the people
 * isEligibleAssignee admits for the request, so a picker never offers a person the assignment would refuse.
 *
 *   the caller is not an eligible human analyst     403, before anything is read (WR-101)
 *   the request is missing                          404
 *   the caller raised the request (G-1)             403 OWN_REQUEST: choosing one's own assessor is the conflict
 *   the request is a draft                          409 REQUEST_NOT_SUBMITTED
 *
 * Otherwise one bounded read of the active users holding the human Security Analyst role (by name, with `q`),
 * ordered by display name, filtered by isEligibleAssignee (with the named risk owners of the request's assessment, Phase
 * 17 G-11) and projected to documentId and display name. The current
 * assignee stays in the list (they are eligible); the web picker leaves them out. A read, so it takes no lock.
 */
export async function listAssignableAnalysts(input: {
  strapi: AssignmentStrapi;
  requestDocumentId: string;
  /** `humanAnalyst` is the policy's `eligibleHumanAnalyst` fact, as for AssignmentViewer. */
  caller: { documentId: string; humanAnalyst: boolean };
  q: string | null;
}): Promise<Person[]> {
  const { strapi, requestDocumentId, caller, q } = input;
  if (caller.humanAnalyst !== true) throw new AssignmentError(HUMAN_ANALYST_ONLY, 403);
  if (!requestDocumentId || !caller.documentId) throw new AssignmentError(INVALID, 400);
  const request = await strapi.documents(REQUEST_UID).findOne({
    documentId: requestDocumentId,
    fields: ["requestStatus"],
    populate: { requestor: { fields: ["documentId"] } },
  });
  if (!request) throw new AssignmentError("CSRM assessment request was not found.", 404);
  const requestorDocumentId = relationId(request.requestor);
  if (requestorDocumentId === caller.documentId) {
    throw new AssignmentError("CSRM request assignment is denied.", 403, "OWN_REQUEST");
  }
  if (request.requestStatus === "draft") {
    throw new AssignmentError("CSRM assessment request is not submitted.", 409, "REQUEST_NOT_SUBMITTED");
  }
  // G-11 (D-18; Phase 17.1 D-56): the named risk owners and executive approvers are left out exactly as the assignment refuses them.
  const namedOwnerDocumentIds = namedParticipantDocumentIds(await requestAssessmentOwnership(strapi, requestDocumentId));
  const serviceIds = await registeredSourceServiceUserDocumentIds(strapi);
  const candidates = await strapi.documents(USER_UID).findMany({
    filters: {
      ...(serviceIds.length === 0 ? {} : { documentId: { $notIn: serviceIds } }),
      accountStatus: { $eq: "active" },
      roles: { name: { $eq: HUMAN_SECURITY_ANALYST_ROLE_NAME } },
      ...(q === null ? {} : { displayName: { $containsi: q } }),
    },
    fields: ["documentId", "displayName", "accountStatus"],
    populate: ELIGIBILITY_ROLES_POPULATE,
    sort: ["displayName:asc", "id:asc"],
    limit: ASSIGNABLE_CANDIDATES_LIMIT,
  }) as EligibilityRead[];
  const people: Person[] = [];
  for (const candidate of candidates) {
    if (people.length >= ASSIGNABLE_ANALYSTS_LIMIT) break;
    if (typeof candidate.documentId !== "string") continue;
    const user = { documentId: candidate.documentId, accountStatus: candidate.accountStatus, roles: Array.isArray(candidate.roles) ? candidate.roles : [] };
    if (!isEligibleAssignee(user, { requestorDocumentId, namedOwnerDocumentIds })) continue;
    const person = projectPerson(candidate);
    if (person) people.push(person);
  }
  return people;
}
