import type { Knex } from "knex";

import { resolvePeople, type RequestPeopleStrapi } from "../../csrm-assessment-request/services/request-people";
import { parseNotificationFacts } from "../notification-facts";
import { isNotificationKind, type NotificationKind } from "../notification-kinds";
import { withContestContext, withDecisionContext } from "../services/notification-decision-context";
import { projectNotification, type NotificationView } from "../services/notification-projection";
import {
  countNotifications,
  listNotificationsPage,
  markAllNotificationsRead,
  markNotificationsById,
  NotificationNotVisibleError,
  NotificationRepositoryError,
  undoMarkAllNotifications,
  type NotificationListView,
  type NotificationReadScope,
} from "../services/notification-repository";

/*
 * Phase 19.1 (D-03, D-15 to D-19, D-23, D-36; docs/contract-gaps/phase-19.1-notifications.md "Operations, Function and
 * Grants"): the notification operations. The policy (`requireNotificationScope`) has checked the grant against the
 * resolved IdamBox User, refused the service identity, and recorded the caller's scope on `ctx.state.csrmAuthorization`.
 * The recipient is read from there alone, never from a query or body value, and every read and write goes through the
 * repository with that scope. A missing scope is 403. Every query and body is closed: an unknown key (one naming a
 * recipient included), a value outside a closed set or an instant later than the server's time is 400 before anything is
 * read or written. Every refusal is actor-neutral and carries no reason code.
 */

type RecordValue = Record<string, unknown>;

const QUERY_INVALID = "CSRM notification query is invalid.";
const REQUEST_INVALID = "CSRM notification request is invalid.";
const ACCESS_DENIED = "CSRM notification access is denied.";
const NOT_FOUND = "CSRM notification was not found.";

/** The list's closed query (D-03). */
const LIST_QUERY_KEYS: readonly string[] = ["view", "page", "pageSize"];
const VIEWS: readonly NotificationListView[] = ["all", "unread"];
const PAGE_SIZES: ReadonlyMap<string, number> = new Map([["10", 10], ["25", 25], ["50", 50]]);
const DEFAULT_PAGE_SIZE = 25;
const PAGE_MAX = 10_000;
const PAGE = /^[1-9]\d{0,4}$/;

/** A mark by id names 1 to 50 unique notification documentIds of 1 to 255 characters (D-03). */
const MARK_IDS_MAX = 50;
const DOCUMENT_ID_MAX_LENGTH = 255;

/** An ISO 8601 instant with its offset, as the contract's date-time. */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

type MarkForm =
  | { form: "ids"; ids: string[]; read: boolean }
  | { form: "all"; asOf: Date }
  | { form: "undo"; markedAt: Date };

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeError(ctx: RecordValue, status: 400 | 403 | 404, message: string): unknown {
  const responder = status === 400 ? ctx.badRequest : status === 403 ? ctx.forbidden : ctx.notFound;
  if (typeof responder === "function") return responder.call(ctx, message);
  ctx.status = status;
  return { data: null, error: { status, message } };
}

/** The caller's scope as the policy recorded it, read at `asOf`, or null when the policy recorded none. */
function readScope(ctx: RecordValue, asOf: Date): NotificationReadScope | null {
  const state = isRecord(ctx.state) ? ctx.state : {};
  const facts = isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  const recipient = facts.notificationRecipientId;
  const kinds = facts.notificationAnalystKinds;
  if (typeof recipient !== "string" || recipient.length === 0 || !Array.isArray(kinds)) return null;
  const analystKinds = kinds.filter((kind): kind is NotificationKind => isNotificationKind(kind));
  return { recipientDocumentId: recipient, analystKinds, asOf };
}

/**
 * Phase 17 (decision 10): whether the policy admitted the caller to this route through the human Security Analyst role
 * (`humanAnalyst`, computed from current grants for the route's own operation). Only the analyst-participant destination
 * reads it; anything but `true` is false.
 */
function recipientIsHumanAnalyst(ctx: RecordValue): boolean {
  const state = isRecord(ctx.state) ? ctx.state : {};
  const facts = isRecord(state.csrmAuthorization) ? state.csrmAuthorization : {};
  return facts.humanAnalyst === true;
}

type StrapiHandle = {
  db: { connection: Knex; transaction: <T>(work: (context: { trx: Knex.Transaction }) => Promise<T>) => Promise<T> };
} & RequestPeopleStrapi;

function strapiInstance(): StrapiHandle {
  return globalThis.strapi as unknown as StrapiHandle;
}

/** The list query, or null when any key, repeat or value is outside the closed sets. */
function parseListQuery(query: unknown): { view: NotificationListView; page: number; pageSize: number } | null {
  if (query === undefined || query === null) return { view: "all", page: 1, pageSize: DEFAULT_PAGE_SIZE };
  if (!isRecord(query) || Object.keys(query).some((key) => !LIST_QUERY_KEYS.includes(key))) return null;
  const { view, page, pageSize } = query;
  if (view !== undefined && (typeof view !== "string" || !(VIEWS as readonly string[]).includes(view))) return null;
  if (page !== undefined && (typeof page !== "string" || !PAGE.test(page) || Number(page) > PAGE_MAX)) return null;
  if (pageSize !== undefined && (typeof pageSize !== "string" || !PAGE_SIZES.has(pageSize))) return null;
  return {
    view: (view as NotificationListView | undefined) ?? "all",
    page: page === undefined ? 1 : Number(page),
    pageSize: pageSize === undefined ? DEFAULT_PAGE_SIZE : PAGE_SIZES.get(pageSize) as number,
  };
}

/** An instant no later than `now`, or null for anything else. */
function pastInstant(value: unknown, now: Date): Date | null {
  if (typeof value !== "string" || !ISO_INSTANT.test(value)) return null;
  const instant = new Date(value);
  return Number.isNaN(instant.getTime()) || instant.getTime() > now.getTime() ? null : instant;
}

function hasExactly(value: RecordValue, keys: readonly string[]): boolean {
  const present = Object.keys(value);
  return present.length === keys.length && keys.every((key) => present.includes(key));
}

/** The mark body `{ data }` in exactly one of its three closed forms, or null (D-03). */
function parseMarkBody(body: unknown, now: Date): MarkForm | null {
  if (!isRecord(body) || !hasExactly(body, ["data"]) || !isRecord(body.data)) return null;
  const data = body.data;
  if (hasExactly(data, ["ids", "read"])) {
    const { ids, read } = data;
    if (typeof read !== "boolean" || !Array.isArray(ids) || ids.length === 0 || ids.length > MARK_IDS_MAX) return null;
    if (!ids.every((id) => typeof id === "string" && id.length > 0 && id.length <= DOCUMENT_ID_MAX_LENGTH)) return null;
    if (new Set(ids).size !== ids.length) return null;
    return { form: "ids", ids: ids as string[], read };
  }
  if (hasExactly(data, ["all", "asOf"])) {
    const asOf = data.all === true ? pastInstant(data.asOf, now) : null;
    return asOf === null ? null : { form: "all", asOf };
  }
  if (hasExactly(data, ["undo", "markedAt"])) {
    const markedAt = data.undo === true ? pastInstant(data.markedAt, now) : null;
    return markedAt === null ? null : { form: "undo", markedAt };
  }
  return null;
}

/** The people the page's envelopes name as actors, resolved in one bounded read for the sentences (D-16). */
async function actorsOf(rows: ReadonlyArray<{ kind: string; facts: unknown }>) {
  const ids = new Set<string>();
  for (const row of rows) {
    if (!isNotificationKind(row.kind)) continue;
    const facts = parseNotificationFacts(row.kind, row.facts);
    // Phase 20 (D-25): a system kind names no actor; the escalation names the treatment owner from its facts.
    if (facts !== null && typeof facts.actorDocumentId === "string") ids.add(facts.actorDocumentId);
    if (facts !== null && "treatmentOwnerDocumentId" in facts && typeof facts.treatmentOwnerDocumentId === "string") ids.add(facts.treatmentOwnerDocumentId);
  }
  return resolvePeople(strapiInstance(), ids);
}

const notificationsController = {
  /** GET /api/v1/notifications: one page of the caller's own notifications, worded and linked; never writes (D-23). */
  async list(ctx: RecordValue) {
    const request = parseListQuery(ctx.query);
    if (request === null) return safeError(ctx, 400, QUERY_INVALID);
    const scope = readScope(ctx, new Date());
    if (scope === null) return safeError(ctx, 403, ACCESS_DENIED);
    const page = await listNotificationsPage(strapiInstance().db.connection, scope, request);
    const people = await actorsOf(page.rows);
    const options = { recipientIsHumanAnalyst: recipientIsHumanAnalyst(ctx) };
    // Phase 17.1 (17.1-UI-SPEC §10): the two acceptance kinds read their decision rows for their wording; Phase 17.2
    // (17.2-UI-SPEC §10): three contest kinds read their point, entry or round.
    const rows = await withContestContext(strapiInstance() as never, await withDecisionContext(strapiInstance() as never, page.rows));
    const data = rows
      .map((row) => projectNotification(row, people, options))
      .filter((view): view is NotificationView => view !== null);
    return {
      data,
      meta: {
        pagination: { page: request.page, pageSize: request.pageSize, pageCount: page.pageCount, total: page.total },
        unread: page.unread,
        asOf: scope.asOf.toISOString(),
      },
    };
  },

  /** GET /api/v1/notifications/summary: the caller's exact unread count; no query key; never writes (D-23). */
  async summary(ctx: RecordValue) {
    if (!isRecord(ctx.query) || Object.keys(ctx.query).length > 0) return safeError(ctx, 400, QUERY_INVALID);
    const scope = readScope(ctx, new Date());
    if (scope === null) return safeError(ctx, 403, ACCESS_DENIED);
    const { unread } = await countNotifications(strapiInstance().db.connection, scope);
    return { data: { unread, asOf: scope.asOf.toISOString() } };
  },

  /**
   * POST /api/v1/notifications/read: marks the caller's own notifications by id, all of them up to the view they saw, or
   * undoes that, in one transaction. Any id that is not the caller's, or that they cannot read now, refuses the whole
   * call as not found with nothing changed (D-15).
   */
  async mark(ctx: RecordValue) {
    const now = new Date();
    const request = isRecord(ctx.request) ? ctx.request : {};
    const form = parseMarkBody(request.body, now);
    if (form === null) return safeError(ctx, 400, REQUEST_INVALID);
    const callerScope = readScope(ctx, now);
    if (callerScope === null) return safeError(ctx, 403, ACCESS_DENIED);
    const strapi = strapiInstance();
    try {
      const outcome = await strapi.db.transaction(async ({ trx }) => {
        let changed: number;
        let markedAt: Date | null = null;
        if (form.form === "ids") {
          changed = await markNotificationsById(trx, callerScope, form.ids, form.read, now);
        } else if (form.form === "all") {
          const marked = await markAllNotificationsRead(trx, { ...callerScope, asOf: form.asOf }, now);
          changed = marked.changed;
          markedAt = marked.markedAt;
        } else {
          changed = await undoMarkAllNotifications(trx, callerScope, form.markedAt);
        }
        const asOf = new Date();
        const { unread } = await countNotifications(trx, { ...callerScope, asOf });
        return { changed, markedAt: markedAt === null ? null : markedAt.toISOString(), unread, asOf: asOf.toISOString() };
      });
      return { data: outcome };
    } catch (error) {
      if (error instanceof NotificationNotVisibleError) return safeError(ctx, 404, NOT_FOUND);
      if (error instanceof NotificationRepositoryError) return safeError(ctx, 400, REQUEST_INVALID);
      throw error;
    }
  },
};

export default notificationsController;
