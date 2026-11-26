import {
  CONTEST_ANSWER_MAX_LENGTH,
  CONTEST_POINTS_PAGE_DEFAULT,
  CONTEST_POINTS_PAGE_MAX,
  CONTEST_REASON_MAX_LENGTH,
  CONTEST_REPLY_MAX_LENGTH,
  CONTEST_THREAD_PAGE_DEFAULT,
  CONTEST_THREAD_PAGE_MAX,
  parseContestText,
} from "../../../csrm/contest-rules";
import { parseContestTarget } from "../../../csrm/contest-targets";
import { AssessmentWorkflowError } from "../../csrm-assessment/services/assessment-workflow";
import {
  answerContestPoint,
  ContestPointError,
  getContestPoint,
  listContestPoints,
  raiseContestPoint,
  replyToContestPoint,
  resolveContestPoint,
  undoContestPointAct,
  withdrawContestPoint,
  type AnswerContestPointInput,
  type ClosingActInput,
  type ContestCaller,
  type ContestListQuery,
  type ContestStrapi,
  type ContestThreadQuery,
  type RaiseContestPointInput,
  type ReplyContestPointInput,
  type UndoContestPointInput,
} from "../services/contest-points";

/*
 * Phase 17.2 (D-02 items 1 to 5, D-19; docs/contract-gaps/phase-17.2-contest-points.md "Operations, Functions, Reasons
 * and Bounds"): the contest point handlers. The policy has checked the grant against the resolved IdamBox User and
 * refused the service identity; the caller is read from `ctx.state.idamboxUser` alone, never from a query or body
 * value. Every query and body is closed: an unknown key, a repeated or malformed value is 400 before any record is
 * read (17.2-02's confirmed order: after the policy's 403, before the 404). Each refusal is the safe message with its
 * closed reason; CONTEST_POINT_LIMIT also names its limit (ContestPointLimitErrorResponse).
 */

type RecordValue = Record<string, unknown>;

const INVALID = "CSRM contest point data is invalid.";
const QUERY_INVALID = "CSRM contest point query is invalid.";
const ACCESS_DENIED = "CSRM FunctionAPI access is denied.";
const ID_MAX_LENGTH = 255;
const POSITIVE_INTEGER = /^[1-9]\d{0,8}$/;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A 400 thrown by a parser: the handler answers it before any record is read. */
class ContestRequestError extends Error {}

function invalid(message = INVALID): never {
  throw new ContestRequestError(message);
}

function strapiInstance(): ContestStrapi {
  return globalThis.strapi as unknown as ContestStrapi;
}

function callerOf(ctx: RecordValue): ContestCaller | null {
  const state = isRecord(ctx.state) ? ctx.state : null;
  const identity = state && isRecord(state.idamboxUser) ? state.idamboxUser : null;
  return identity && typeof identity.documentId === "string" && identity.documentId.length > 0
    ? { documentId: identity.documentId, identity }
    : null;
}

function assessmentIdOf(ctx: RecordValue): string {
  const params = isRecord(ctx.params) ? ctx.params : {};
  const value = params.assessmentId;
  if (typeof value !== "string" || value.length === 0 || value.length > ID_MAX_LENGTH) invalid();
  return value;
}

/** A query the operation takes no key of. */
function assertNoQuery(query: unknown): void {
  if (query !== undefined && query !== null && (!isRecord(query) || Object.keys(query).length > 0)) invalid(QUERY_INVALID);
}

/* A body holding only `keys` (an absent or null optional key counts as absent). */
function closedBody(body: unknown, keys: readonly string[]): RecordValue {
  if (!isRecord(body)) invalid();
  for (const key of Object.keys(body)) if (!keys.includes(key)) invalid();
  return body;
}

/* A whole number from `minimum` as JSON gives it. */
function wholeNumber(value: unknown, minimum: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) invalid();
  return value;
}

/** The raise body: `{ roundNumber, target, reason, followsUpPointNumber? }`, closed at every level. */
export function parseRaiseContestPoint(body: unknown): RaiseContestPointInput {
  const value = closedBody(body, ["roundNumber", "target", "reason", "followsUpPointNumber"]);
  const roundNumber = wholeNumber(value.roundNumber, 1);
  const target = parseContestTarget(value.target);
  if (!target.ok) invalid();
  const reason = parseContestText(value.reason, CONTEST_REASON_MAX_LENGTH);
  if (!reason.ok) invalid();
  const followsUpPointNumber = value.followsUpPointNumber === undefined || value.followsUpPointNumber === null ? null : wholeNumber(value.followsUpPointNumber, 1);
  return { roundNumber, target: target.target, reason: reason.text, followsUpPointNumber };
}

/* A query read closed: only `keys`, each once, each a string (a repeated key arrives as an array and is refused). */
function closedQuery(query: unknown, keys: readonly string[]): Record<string, string> {
  if (query === undefined || query === null) return {};
  if (!isRecord(query)) invalid(QUERY_INVALID);
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (!keys.includes(key) || typeof value !== "string") invalid(QUERY_INVALID);
    out[key] = value;
  }
  return out;
}

/* A query's whole number from 1 up to `maximum`, or `fallback` when absent. */
function queryNumber(value: string | undefined, maximum: number, fallback: number): number {
  if (value === undefined) return fallback;
  if (!POSITIVE_INTEGER.test(value) || Number(value) > maximum) invalid(QUERY_INVALID);
  return Number(value);
}

/* A query's id or key of 1 to `maximum` characters, or null when absent. */
function queryText(value: string | undefined, maximum: number): string | null {
  if (value === undefined) return null;
  if (value.length === 0 || value.length > maximum) invalid(QUERY_INVALID);
  return value;
}

const LIST_STATUSES: readonly ContestListQuery["status"][] = ["open", "answered", "closed", "all"];
/* A target key names its kind and up to two ids and a field: 600 characters bound every key the vocabulary can form. */
const TARGET_KEY_MAX_LENGTH = 600;
const PAGE_MAX = 10_000;

/** The list's closed query: status, round, riskId, target, mine (true), page and pageSize (1 to 100, 25 by default). */
export function parseContestListQuery(query: unknown): ContestListQuery {
  const value = closedQuery(query, ["status", "round", "riskId", "target", "mine", "page", "pageSize"]);
  const status = value.status ?? "all";
  if (!(LIST_STATUSES as readonly string[]).includes(status)) invalid(QUERY_INVALID);
  if (value.mine !== undefined && value.mine !== "true") invalid(QUERY_INVALID);
  return {
    status: status as ContestListQuery["status"],
    round: value.round === undefined ? null : queryNumber(value.round, Number.MAX_SAFE_INTEGER, 1),
    riskId: queryText(value.riskId, ID_MAX_LENGTH),
    target: queryText(value.target, TARGET_KEY_MAX_LENGTH),
    mine: value.mine === "true",
    page: queryNumber(value.page, PAGE_MAX, 1),
    pageSize: queryNumber(value.pageSize, CONTEST_POINTS_PAGE_MAX, CONTEST_POINTS_PAGE_DEFAULT),
  };
}

/** One point's closed query: entriesBefore (a sequence from 1) and entriesPageSize (1 to 50, 20 by default). */
export function parseContestThreadQuery(query: unknown): ContestThreadQuery {
  const value = closedQuery(query, ["entriesBefore", "entriesPageSize"]);
  return {
    entriesBefore: value.entriesBefore === undefined ? null : queryNumber(value.entriesBefore, Number.MAX_SAFE_INTEGER, 1),
    entriesPageSize: queryNumber(value.entriesPageSize, CONTEST_THREAD_PAGE_MAX, CONTEST_THREAD_PAGE_DEFAULT),
  };
}

/** The reply body: `{ body, expectedSequence }`. */
export function parseContestReply(body: unknown): ReplyContestPointInput {
  const value = closedBody(body, ["body", "expectedSequence"]);
  const text = parseContestText(value.body, CONTEST_REPLY_MAX_LENGTH);
  if (!text.ok) invalid();
  return { body: text.text, expectedSequence: wholeNumber(value.expectedSequence, 0) };
}

/** The answer body: `{ outcome: "changed" | "kept", body, expectedSequence }`. */
export function parseContestAnswer(body: unknown): AnswerContestPointInput {
  const value = closedBody(body, ["outcome", "body", "expectedSequence"]);
  if (value.outcome !== "changed" && value.outcome !== "kept") invalid();
  const text = parseContestText(value.body, CONTEST_ANSWER_MAX_LENGTH);
  if (!text.ok) invalid();
  return { outcome: value.outcome, body: text.text, expectedSequence: wholeNumber(value.expectedSequence, 0) };
}

/** The resolve body: `{ expectedSequence }` (the raise's Undo is a withdrawal, so `viaUndo` is refused here). */
export function parseContestResolve(body: unknown): UndoContestPointInput {
  const value = closedBody(body, ["expectedSequence"]);
  return { expectedSequence: wholeNumber(value.expectedSequence, 0) };
}

/** The withdraw body: `{ expectedSequence, viaUndo? }`. */
export function parseContestWithdraw(body: unknown): ClosingActInput {
  const value = closedBody(body, ["expectedSequence", "viaUndo"]);
  if (value.viaUndo !== undefined && typeof value.viaUndo !== "boolean") invalid();
  return { expectedSequence: wholeNumber(value.expectedSequence, 0), viaUndo: value.viaUndo === true };
}

/** The undo body: `{ expectedSequence }`, the sequence of the act undone. */
export function parseContestUndo(body: unknown): UndoContestPointInput {
  const value = closedBody(body, ["expectedSequence"]);
  return { expectedSequence: wholeNumber(value.expectedSequence, 1) };
}

/** A path's point number: a whole number from 1. */
export function parsePointNumber(ctx: RecordValue): number {
  const params = isRecord(ctx.params) ? ctx.params : {};
  const value = params.pointNumber;
  if (typeof value !== "string" || !POSITIVE_INTEGER.test(value)) invalid();
  return Number(value);
}

function respond(ctx: RecordValue, status: 400 | 403 | 404 | 409, message: string, details?: RecordValue): unknown {
  const responder = status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : status === 404 ? ctx.notFound : ctx.conflict;
  if (typeof responder === "function") return (responder as (message: string, details?: unknown) => unknown).call(ctx, message, details);
  ctx.status = status;
  return { data: null, error: { status, message, ...(details ? { details } : {}) } };
}

/** A contest refusal as served: a 403 or 409 with its closed reason (and CONTEST_POINT_LIMIT's limit). */
function contestError(ctx: RecordValue, error: unknown): unknown {
  if (error instanceof ContestRequestError) return respond(ctx, 400, error.message);
  if (error instanceof ContestPointError) {
    const details = error.reason === null ? undefined : { reason: error.reason, ...(error.details ? { limit: error.details.limit } : {}) };
    return respond(ctx, error.status, error.message, details);
  }
  if (error instanceof AssessmentWorkflowError) {
    return respond(ctx, error.status, error.message, (error.status === 409 || error.status === 403) && error.reason ? { reason: error.reason } : undefined);
  }
  throw error;
}

function bodyOf(ctx: RecordValue): unknown {
  return isRecord(ctx.request) ? ctx.request.body : undefined;
}

type RaiserInput = { strapi: ContestStrapi; assessmentDocumentId: string; pointNumber: number; caller: ContestCaller };

/* One of the raiser's acts: the closed query and body, then the act; 200 with the point. */
async function raiserHandler<T>(ctx: RecordValue, parse: (body: unknown) => T, run: (input: RaiserInput, body: T) => Promise<unknown>): Promise<unknown> {
  try {
    assertNoQuery(ctx.query);
    const assessmentDocumentId = assessmentIdOf(ctx);
    const pointNumber = parsePointNumber(ctx);
    const caller = callerOf(ctx);
    if (!caller) return respond(ctx, 403, ACCESS_DENIED);
    const body = parse(bodyOf(ctx));
    return { data: await run({ strapi: strapiInstance(), assessmentDocumentId, pointNumber, caller }, body) };
  } catch (error) {
    return contestError(ctx, error);
  }
}

const contestPointController = {
  /** GET /api/v1/risk_assessments/{assessmentId}/contest_points: a page of the points with the counts by status. */
  async list(ctx: RecordValue) {
    try {
      const query = parseContestListQuery(ctx.query);
      const assessmentDocumentId = assessmentIdOf(ctx);
      const caller = callerOf(ctx);
      if (!caller) return respond(ctx, 403, ACCESS_DENIED);
      return await listContestPoints({ strapi: strapiInstance(), assessmentDocumentId, caller, query });
    } catch (error) {
      return contestError(ctx, error);
    }
  },
  /** GET /api/v1/risk_assessments/{assessmentId}/contest_points/{pointNumber}: one point with a page of its thread. */
  async findOne(ctx: RecordValue) {
    try {
      const query = parseContestThreadQuery(ctx.query);
      const assessmentDocumentId = assessmentIdOf(ctx);
      const pointNumber = parsePointNumber(ctx);
      const caller = callerOf(ctx);
      if (!caller) return respond(ctx, 403, ACCESS_DENIED);
      return { data: await getContestPoint({ strapi: strapiInstance(), assessmentDocumentId, pointNumber, caller, query }) };
    } catch (error) {
      return contestError(ctx, error);
    }
  },
  /** POST …/contest_points/{pointNumber}/replies: a reply on an open or answered point (201). */
  async reply(ctx: RecordValue) {
    try {
      assertNoQuery(ctx.query);
      const assessmentDocumentId = assessmentIdOf(ctx);
      const pointNumber = parsePointNumber(ctx);
      const caller = callerOf(ctx);
      if (!caller) return respond(ctx, 403, ACCESS_DENIED);
      const body = parseContestReply(bodyOf(ctx));
      const data = await replyToContestPoint({ strapi: strapiInstance(), assessmentDocumentId, pointNumber, caller, body });
      ctx.status = 201;
      return { data };
    } catch (error) {
      return contestError(ctx, error);
    }
  },
  /** POST …/contest_points/{pointNumber}/answers: a human Security Analyst's answer, changed or kept (201). */
  async answer(ctx: RecordValue) {
    try {
      assertNoQuery(ctx.query);
      const assessmentDocumentId = assessmentIdOf(ctx);
      const pointNumber = parsePointNumber(ctx);
      const caller = callerOf(ctx);
      if (!caller) return respond(ctx, 403, ACCESS_DENIED);
      const body = parseContestAnswer(bodyOf(ctx));
      const data = await answerContestPoint({ strapi: strapiInstance(), assessmentDocumentId, pointNumber, caller, body });
      ctx.status = 201;
      return { data };
    } catch (error) {
      return contestError(ctx, error);
    }
  },
  /** POST …/contest_points/{pointNumber}/resolve: the raiser resolves an answered point. */
  async resolve(ctx: RecordValue) {
    return raiserHandler(ctx, parseContestResolve, (input, body) => resolveContestPoint({ ...input, body }));
  },
  /** POST …/contest_points/{pointNumber}/withdraw: the raiser withdraws a point, or undoes the raise (viaUndo). */
  async withdraw(ctx: RecordValue) {
    return raiserHandler(ctx, parseContestWithdraw, (input, body) => withdrawContestPoint({ ...input, body }));
  },
  /** POST …/contest_points/{pointNumber}/undo: the raiser undoes their last resolution or withdrawal. */
  async undo(ctx: RecordValue) {
    return raiserHandler(ctx, parseContestUndo, (input, body) => undoContestPointAct({ ...input, body }));
  },
  /** POST /api/v1/risk_assessments/{assessmentId}/contest_points: raise a point in the open acceptance round (201). */
  async raise(ctx: RecordValue) {
    try {
      assertNoQuery(ctx.query);
      const assessmentDocumentId = assessmentIdOf(ctx);
      const caller = callerOf(ctx);
      if (!caller) return respond(ctx, 403, ACCESS_DENIED);
      const body = parseRaiseContestPoint(bodyOf(ctx));
      const data = await raiseContestPoint({ strapi: strapiInstance(), assessmentDocumentId, caller, body });
      ctx.status = 201;
      return { data };
    } catch (error) {
      return contestError(ctx, error);
    }
  },
};

export default contestPointController;
