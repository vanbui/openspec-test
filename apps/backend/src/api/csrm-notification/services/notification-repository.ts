import type { Knex } from "knex";

import { whereAssessmentReadable, whereReleasedAssessmentReadable } from "../../csrm-assessment/services/released-assessment-read";
import { parseNotificationFacts } from "../notification-facts";
import { activeRiskSql } from "../../../csrm/active-risk";
import {
  NOTIFICATION_ACTING_READS,
  NOTIFICATION_REVERSAL_READS,
  notificationKindSpec,
  type NotificationAct,
  type NotificationActingRead,
  type NotificationKind,
  type NotificationPart,
  type NotificationReversal,
  type NotificationReversalRead,
  type NotificationReadSubject,
} from "../notification-kinds";
import type { NotificationRow } from "./notification-projection";

/*
 * Phase 19.1 (D-13, D-14, D-15; docs/contract-gaps/phase-19.1-notifications.md "Readability"): the notification
 * repository. One SQL readability predicate, built by `readableQuery` alone, feeds the list page, its total, the unread
 * count and "Mark all as read": the caller as recipient, the request present (an inner join, so a deleted request's
 * notifications leave every list, D-34), `notified_at` no later than the read's `asOf`, then one branch per part and
 * kind composing the record reads' own rules. A part or kind no branch names matches nothing, so it fails closed.
 *
 * Every public function takes documentIds (the recipient, the request, the subject, the notifications), never a numeric
 * row id. The numeric ids the joins use are resolved in one private helper, `resolveRowIds`, inside the caller's
 * transaction when there is one; a documentId that resolves to nothing matches no row, so existence is never revealed.
 *
 * `db` is `strapi.db.connection` for a read outside a transaction, and the caller's `trx` for everything inside one:
 * every raw query built here is then bound with `.transacting(trx)`, because SQLite pools one connection and an unbound
 * query would wait for the one the transaction holds (19.1-RESEARCH Pitfall 1). Every time is bound as a `Date`, never
 * an ISO string: Strapi stores SQLite datetimes as epoch milliseconds (Pitfall 3). Every column comes from a constant
 * and every value is a bound parameter.
 */

type Db = Knex | Knex.Transaction;
type QueryBuilder = Knex.QueryBuilder;
type RecordValue = Record<string, unknown>;

/** Whose notifications are read, which analyst kinds the policy found they hold, and the instant the read is taken at. */
export type NotificationReadScope = {
  /** The recipient's IdamBox User documentId, as the policy resolved the caller. */
  recipientDocumentId: string;
  /** The kinds whose analyst read the caller holds through the human Security Analyst role; empty matches nothing. */
  analystKinds: readonly NotificationKind[];
  /** Every read and write is bounded by `notified_at <= asOf`. */
  asOf: Date;
};

export type NotificationListView = "all" | "unread";

export type NotificationPageRequest = { view: NotificationListView; page: number; pageSize: number };

export type NotificationCounts = { total: number; unread: number };

export type NotificationPage = NotificationCounts & { rows: NotificationRow[]; pageCount: number };

export class NotificationRepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotificationRepositoryError";
  }
}

/** The most rows one page may hold. */
const PAGE_SIZE_MAX = 100;

/** The bounds of a documentId, as the facts envelope stores them. */
const DOCUMENT_ID_MAX_LENGTH = 255;

/*
 * How many note notifications the note read reads at most: every note a request can hold, NOTES_PER_REQUEST_MAX in
 * request-notes-policy.ts (a unit test keeps the two equal). It is not imported: request-notes-policy reads
 * collection-scope, which reads the assessment workflow, which reads this repository (Phase 19.1's workflow hooks), so
 * the import would close a module cycle in which the notes window's status set can be read before it is defined. The
 * context loader keeps its own copy of the cap for the same reason.
 */
export const NOTE_NOTIFICATIONS_READ_LIMIT = 500;

/* The tables `resolveRowIds` reads, each through its `document_id` column. */
const ROW_ID_TABLES = {
  users: "idambox_users",
  requests: "csrm_assessment_requests",
  questionnaires: "csrm_questionnaires",
  assessments: "csrm_assessments",
} as const;

type RowIdTable = keyof typeof ROW_ID_TABLES;
type RowIds = Readonly<Record<RowIdTable, ReadonlyMap<string, number>>>;

/* What a listed row reads: the notification and the records it names, aliased as NotificationRow's fields. */
const ROW_COLUMNS = Object.freeze([
  "n.document_id as documentId",
  "n.kind as kind",
  "n.recipient_part as recipientPart",
  "n.facts as facts",
  "n.notified_at as notifiedAt",
  "n.read_at as readAt",
  "r.document_id as requestDocumentId",
  "r.request_number as requestNumber",
  "r.title as requestTitle",
  "r.request_status as requestStatus",
  "q.document_id as questionnaireDocumentId",
  "q.questionnaire_number as questionnaireNumber",
  "q.title as questionnaireTitle",
  "a.document_id as assessmentDocumentId",
  "a.assessment_number as assessmentNumber",
  /* Phase 20 (D-25): the risk a risk-subject kind names. */
  "rk.document_id as riskDocumentId",
  "rk.risk_number as riskNumber",
]);

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDocumentId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= DOCUMENT_ID_MAX_LENGTH;
}

function isTransaction(db: Db): db is Knex.Transaction {
  return db.isTransaction === true;
}

/** Binds `query` to the caller's transaction when `db` is one, so it never waits for the connection the transaction holds. */
function bound<T extends QueryBuilder>(db: Db, query: T): T {
  if (isTransaction(db)) query.transacting(db);
  return query;
}

/**
 * Copied from request-status-summary.ts's module-private `wholeCount` (not exported there, and not changed): PostgreSQL
 * returns COUNT and SUM as strings or bigints, so each count is read through Number() and must be a whole count.
 */
function wholeCount(value: unknown): number {
  const parsed = typeof value === "number" ? value
    : typeof value === "bigint" ? Number(value)
    : typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value)
    : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new RangeError("A notification count must be a whole count.");
  return parsed;
}

/** A stored row id; null for anything that is not a positive safe integer. */
function rowIdOf(value: unknown): number | null {
  const parsed = typeof value === "number" ? value
    : typeof value === "bigint" ? Number(value)
    : typeof value === "string" && /^\d+$/.test(value) ? Number(value)
    : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * The one place numeric row ids are resolved (the pilot's ruling on lane B W3): one `SELECT id, document_id … WHERE
 * document_id IN (…)` per table given, inside the caller's transaction when `db` is one. A documentId that names no row
 * is absent from the result, so whatever uses it matches nothing.
 */
async function resolveRowIds(db: Db, input: Partial<Record<RowIdTable, readonly string[]>>): Promise<RowIds> {
  const resolved: Record<RowIdTable, Map<string, number>> = {
    users: new Map(),
    requests: new Map(),
    questionnaires: new Map(),
    assessments: new Map(),
  };
  for (const table of Object.keys(ROW_ID_TABLES) as RowIdTable[]) {
    const documentIds = [...new Set((input[table] ?? []).filter(isDocumentId))];
    if (documentIds.length === 0) continue;
    // `where(column, "in", values)` is knex's `whereIn`, written with the read methods the IdamBox User write guard
    // (scripts/idambox-user-write-guard.ts) knows, since this read names the user table.
    const rows = await bound(db, db.queryBuilder())
      .from(ROW_ID_TABLES[table])
      .where("document_id", "in", documentIds)
      .select("id", "document_id") as RecordValue[];
    for (const row of rows) {
      const id = rowIdOf(row.id);
      if (id !== null && typeof row.document_id === "string") resolved[table].set(row.document_id, id);
    }
  }
  return resolved;
}

/** The recipient's numeric row id, or null when the documentId names nobody. */
async function recipientRowIdOf(db: Db, recipientDocumentId: string): Promise<number | null> {
  return (await resolveRowIds(db, { users: [recipientDocumentId] })).users.get(recipientDocumentId) ?? null;
}

function assertScope(scope: NotificationReadScope): void {
  if (!isRecord(scope) || !isDocumentId(scope.recipientDocumentId)) throw new NotificationRepositoryError("CSRM notification recipient is invalid.");
  if (!Array.isArray(scope.analystKinds)) throw new NotificationRepositoryError("CSRM notification analyst kinds are invalid.");
  if (!(scope.asOf instanceof Date) || Number.isNaN(scope.asOf.getTime())) throw new NotificationRepositoryError("CSRM notification read time is invalid.");
}

/** EXISTS: the request row `r`'s requestor link names `userRowId` (the request read's ownership rule). */
function requestorLinkNames(userRowId: number) {
  return (query: QueryBuilder) => {
    query.from("csrm_assessment_requests_requestor_lnk as rqo")
      .whereRaw("rqo.csrm_assessment_request_id = r.id")
      .where("rqo.idambox_user_id", userRowId)
      .select("rqo.id");
  };
}

/** EXISTS: the questionnaire row `q` is the request row `r`'s own. */
function questionnaireOfRequest(query: QueryBuilder): void {
  query.from("csrm_questionnaires_assessment_request_lnk as qrl")
    .whereRaw("qrl.csrm_questionnaire_id = q.id")
    .whereRaw("qrl.csrm_assessment_request_id = r.id")
    .select("qrl.id");
}

/** EXISTS: the assessment row `a` is the request row `r`'s own. */
function assessmentOfRequest(query: QueryBuilder): void {
  query.from("csrm_assessments_assessment_request_lnk as arl")
    .whereRaw("arl.csrm_assessment_id = a.id")
    .whereRaw("arl.csrm_assessment_request_id = r.id")
    .select("arl.id");
}

/*
 * The `requestor` part: the request's requestor link names the caller, whatever role they hold (D-08), and per kind:
 * - `questionnaire-released` while the request's questionnaire exists and carries its release fact (`released_at`,
 *   06.8), as requireQuestionnaireReleasedForRequestor gates the read;
 * - `assessment-released` while Phase 19's one released-assessment rule admits the caller, in its SQL form beside
 *   RELEASED_ASSESSMENT_FILTERS (a missing assessment, or one with a release fact missing, is hidden, so the
 *   notification never opens a page that answers 404);
 * - `note-added` on the request alone: the requestor always passes the notes predicate canUseRequestNotes;
 * - Phase 17's `response-requested`, and Phase 17.1's acceptance kinds told to a participant, while the request's own
 *   assessment (TE-03) is readable now by the caller, through the readable-now half of the one record-read check
 *   (whereAssessmentReadable), never the released half, so a participant reads it before release (research Pitfall 2).
 * Any other kind told in this part matches nothing.
 */
function whereRequestorPartReadable(query: QueryBuilder, callerRowId: number): void {
  query.where("n.recipient_part", "requestor")
    .whereExists(requestorLinkNames(callerRowId))
    .where((kinds) => {
      kinds.where((released) => {
        released.where("n.kind", "questionnaire-released")
          .whereNotNull("q.released_at")
          .whereExists(questionnaireOfRequest);
      }).orWhere((assessment) => {
        assessment.where("n.kind", "assessment-released");
        whereReleasedAssessmentReadable(assessment, { assessmentAlias: "a", requestAlias: "r", viewerId: callerRowId });
      }).orWhere("n.kind", "note-added")
        .orWhere((response) => whereResponseRequestReadable(response, callerRowId));
    });
}

/*
 * The participant kinds read before release (Phase 17's `response-requested`; Phase 17.1's acceptance requests, voids,
 * executive approval requests and recalls, D-55; Phase 17.2's answers, replies and returns told to a participant, D-18):
 * readable through the readable-now half alone, never the released half, so a former participant's contest
 * notifications leave their list and count with their read.
 */
const READ_NOW_PARTICIPANT_KINDS: readonly NotificationKind[] = Object.freeze([
  "response-requested", "acceptance-requested", "decision-voided", "executive-approval-requested", "acceptance-round-recalled",
  "contest-point-answered", "contest-point-replied", "assessment-returned",
  /* Phase 20 (D-25): a decision still waiting on the recipient, readable only while they can read the assessment. */
  "decision-waiting",
]);

/*
 * Phase 20 (D-25; the authorisation table): the risk row `rk` a risk-subject notification names is released (its
 * assessment approved, with an approval date and an approver) and active, and the recipient holds `part` on it now,
 * through that part's link table. A risk the recipient no longer holds that part on, or may no longer read, is never
 * listed or counted.
 */
const RISK_PART_LINKS = {
  "treatment-owner": "csrm_risks_treatment_owner_lnk",
  "risk-owner": "csrm_risks_risk_owner_lnk",
  "executive-approver": "csrm_risks_executive_approver_lnk",
} as const;
const RELEASED_ACTIVE_RISK_SQL = `(${activeRiskSql("rk")} AND EXISTS (SELECT 1 FROM csrm_risks_assessment_lnk AS nrk_assessment`
  + " JOIN csrm_assessments AS nrk_parent ON nrk_parent.id = nrk_assessment.csrm_assessment_id"
  + " WHERE nrk_assessment.csrm_risk_id = rk.id AND nrk_parent.assessment_status = 'approved' AND nrk_parent.approval_date IS NOT NULL"
  + " AND EXISTS (SELECT 1 FROM csrm_assessments_approved_by_lnk AS nrk_approver WHERE nrk_approver.csrm_assessment_id = nrk_parent.id)))";

function whereRiskPartHeld(query: QueryBuilder, part: keyof typeof RISK_PART_LINKS, callerRowId: number): void {
  query.whereNotNull("rk.id")
    .whereRaw(RELEASED_ACTIVE_RISK_SQL)
    .whereRaw(`EXISTS (SELECT 1 FROM ${RISK_PART_LINKS[part]} AS nrk_part WHERE nrk_part.csrm_risk_id = rk.id AND nrk_part.idambox_user_id = ?)`, [callerRowId]);
}

/* Phase 20 (D-25): the risk kinds told in each part held on a risk. */
const RISK_PART_KINDS = {
  "treatment-owner": ["treatment-due-soon", "treatment-overdue", "treatment-assigned"],
  "risk-owner": ["treatment-overdue-escalated", "decision-review-due"],
  "executive-approver": ["decision-review-due"],
} as const satisfies Record<keyof typeof RISK_PART_LINKS, readonly NotificationKind[]>;

function whereRiskKindReadable(query: QueryBuilder, part: keyof typeof RISK_PART_LINKS, callerRowId: number): void {
  query.whereIn("n.kind", [...RISK_PART_KINDS[part]]);
  whereRiskPartHeld(query, part, callerRowId);
}

/*
 * Phase 17 (D-22, D-24, D-57) and Phase 17.1 (D-55): a participant kind read before release while the assessment it
 * names is the request's own (TE-03, through assessmentOfRequest, because the readable-now half takes no request alias)
 * and the caller may read it now (whereAssessmentReadable). A former owner's or a cleared approver's notification
 * disappears with their read.
 */
function whereResponseRequestReadable(query: QueryBuilder, callerRowId: number): void {
  query.whereIn("n.kind", [...READ_NOW_PARTICIPANT_KINDS]).whereExists(assessmentOfRequest);
  whereAssessmentReadable(query, { assessmentAlias: "a", viewerId: callerRowId });
}

/*
 * Phase 17's `risk-owner` part (D-57; the participant read's "Exports and Print"): a third top-level branch beside the
 * requestor and analyst parts, because it cannot sit inside the requestor branch, which first requires the requestor
 * link. Per kind:
 * - `response-requested` and Phase 17.1's participant kinds through the readable-now half (whereResponseRequestReadable);
 * - `assessment-released` while the request's own assessment (TE-03) is released and readable now by the caller,
 *   through both halves (whereReleasedAssessmentReadable), as the participant export reads it.
 * Any other kind told in this part matches nothing. Phase 17.1's `executive-approver` part (D-55) is read by the same
 * rules, so a cleared approver's notifications leave the list with their read.
 */
function whereRiskOwnerPartReadable(query: QueryBuilder, callerRowId: number, part: "risk-owner" | "executive-approver" = "risk-owner"): void {
  query.where("n.recipient_part", part)
    .where((kinds) => {
      kinds.where((response) => whereResponseRequestReadable(response, callerRowId))
        .orWhere((released) => {
          released.where("n.kind", "assessment-released").whereExists(assessmentOfRequest);
          whereReleasedAssessmentReadable(released, { assessmentAlias: "a", requestAlias: "r", viewerId: callerRowId });
        })
        // Phase 20 (D-25): a risk kind while the recipient still holds this part on the released risk.
        .orWhere((risk) => whereRiskKindReadable(risk, part, callerRowId));
    });
}

/**
 * The scope's analyst kinds the registry tells in the `security-analyst` part with an analyst read, deduplicated: a
 * caller-supplied value the registry does not hold, or a kind it never tells analysts, can never widen the read.
 */
function analystKindsOf(scope: NotificationReadScope): NotificationKind[] {
  const kinds = new Set<NotificationKind>();
  for (const kind of scope.analystKinds) {
    const spec = notificationKindSpec(kind);
    if (spec !== null && spec.analystReadOperation !== null && spec.parts.includes("security-analyst")) kinds.add(spec.kind);
  }
  return [...kinds];
}

/*
 * The `security-analyst` part: the kind is one whose analyst read the caller holds through the human Security Analyst
 * role (the policy's `analystKinds`, computed from current grants), and the kind's subject row exists and is the
 * request's own, as in the requestor part: the questionnaire for a questionnaire kind, the assessment for an assessment
 * kind (the request otherwise, already an inner join).
 */
function whereAnalystPartReadable(query: QueryBuilder, kinds: readonly NotificationKind[]): void {
  query.where("n.recipient_part", "security-analyst").where((byKind) => {
    for (const kind of kinds) {
      const spec = notificationKindSpec(kind);
      byKind.orWhere((told) => {
        told.where("n.kind", kind);
        if (spec?.subject === "questionnaire") told.whereExists(questionnaireOfRequest);
        if (spec?.subject === "assessment") told.whereExists(assessmentOfRequest);
        // Phase 20 (D-25): a risk kind needs its risk, active; the policy's analystKinds held the register's risk read.
        if (spec?.subject === "risk") told.whereNotNull("rk.id").whereRaw(activeRiskSql("rk"));
      });
    }
  });
}

/**
 * The one readability predicate (D-13, D-14) over the caller's own notifications, with the records each names joined:
 * `n` the notification, `r` its request (inner), `q` and `a` its questionnaire and assessment (left). Nothing selected.
 */
function readableQuery(db: Db, recipientRowId: number, scope: NotificationReadScope): QueryBuilder {
  const analystKinds = analystKindsOf(scope);
  return bound(db, db.queryBuilder())
    .from("csrm_notifications as n")
    .join("csrm_notifications_recipient_lnk as nrc", "nrc.csrm_notification_id", "n.id")
    .where("nrc.idambox_user_id", recipientRowId)
    .join("csrm_notifications_assessment_request_lnk as nrq", "nrq.csrm_notification_id", "n.id")
    .join("csrm_assessment_requests as r", "r.id", "nrq.csrm_assessment_request_id")
    .leftJoin("csrm_notifications_questionnaire_lnk as nq", "nq.csrm_notification_id", "n.id")
    .leftJoin("csrm_questionnaires as q", "q.id", "nq.csrm_questionnaire_id")
    .leftJoin("csrm_notifications_assessment_lnk as na", "na.csrm_notification_id", "n.id")
    .leftJoin("csrm_assessments as a", "a.id", "na.csrm_assessment_id")
    // Phase 20 (D-25): the risk a risk-subject kind names; each branch that reads it applies the active-risk rule.
    .leftJoin("csrm_notifications_risk_lnk as nrk", "nrk.csrm_notification_id", "n.id")
    // Joined only while active (activeRiskSql), so a withdrawn risk's notification reads as one without its risk.
    .leftJoin("csrm_risks as rk", (join) => { join.on("rk.id", "=", "nrk.csrm_risk_id").andOn(db.raw(activeRiskSql("rk"))); })
    .where("n.notified_at", "<=", scope.asOf)
    .where((readable) => {
      readable.where((requestorPart) => whereRequestorPartReadable(requestorPart, recipientRowId))
        .orWhere((riskOwnerPart) => whereRiskOwnerPartReadable(riskOwnerPart, recipientRowId))
        .orWhere((executivePart) => whereRiskOwnerPartReadable(executivePart, recipientRowId, "executive-approver"))
        // Phase 20 (D-25): the treatment owner's part, only while they still own the released risk's treatment.
        .orWhere((treatmentPart) => {
          treatmentPart.where("n.recipient_part", "treatment-owner");
          whereRiskKindReadable(treatmentPart, "treatment-owner", recipientRowId);
        });
      // An empty analyst list adds no branch, so the analyst part matches nothing.
      if (analystKinds.length > 0) readable.orWhere((analystPart) => whereAnalystPartReadable(analystPart, analystKinds));
    });
}

/** The total and the unread figure of the readable rows, from one aggregate statement, so they share a snapshot. */
async function readCounts(db: Db, recipientRowId: number, scope: NotificationReadScope): Promise<NotificationCounts> {
  const rows = await readableQuery(db, recipientRowId, scope).select(
    db.raw("COUNT(*) as total"),
    db.raw("COALESCE(SUM(CASE WHEN n.read_at IS NULL THEN 1 ELSE 0 END), 0) as unread"),
  ) as RecordValue[];
  const [row] = rows;
  return { total: wholeCount(row?.total ?? 0), unread: wholeCount(row?.unread ?? 0) };
}

/** A stored time as a Date: SQLite returns epoch milliseconds (a number, or its text), PostgreSQL a Date. */
function storedTime(value: unknown): Date {
  const time = value instanceof Date ? new Date(value.getTime())
    : typeof value === "number" ? new Date(value)
    : typeof value === "bigint" ? new Date(Number(value))
    : typeof value === "string" ? new Date(/^\d+$/.test(value) ? Number(value) : value)
    : new Date(Number.NaN);
  if (Number.isNaN(time.getTime())) throw new NotificationRepositoryError("CSRM notification time is invalid.");
  return time;
}

/**
 * The stored envelope as a value: SQLite's json column reads back as text, so it is parsed here; text that does not
 * parse is an unreadable envelope (null), which the projection words at the record level (fails safe).
 */
function storedFacts(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function text(value: unknown): string {
  return typeof value === "string" ? value : value === null || value === undefined ? "" : String(value);
}

function toNotificationRow(row: RecordValue): NotificationRow {
  return {
    documentId: text(row.documentId),
    kind: text(row.kind),
    recipientPart: text(row.recipientPart),
    facts: storedFacts(row.facts),
    notifiedAt: storedTime(row.notifiedAt),
    readAt: row.readAt === null || row.readAt === undefined ? null : storedTime(row.readAt),
    request: {
      documentId: text(row.requestDocumentId),
      requestNumber: text(row.requestNumber),
      title: text(row.requestTitle),
      requestStatus: text(row.requestStatus),
    },
    questionnaire: row.questionnaireDocumentId === null || row.questionnaireDocumentId === undefined ? null : {
      documentId: text(row.questionnaireDocumentId),
      questionnaireNumber: text(row.questionnaireNumber),
      title: text(row.questionnaireTitle),
    },
    assessment: row.assessmentDocumentId === null || row.assessmentDocumentId === undefined ? null : {
      documentId: text(row.assessmentDocumentId),
      assessmentNumber: text(row.assessmentNumber),
    },
    risk: row.riskDocumentId === null || row.riskDocumentId === undefined ? null : {
      documentId: text(row.riskDocumentId),
      riskNumber: text(row.riskNumber),
    },
  };
}

function newestFirst(query: QueryBuilder): QueryBuilder {
  return query.orderBy("n.notified_at", "desc").orderBy("n.id", "desc");
}

/** The documentIds of every notification the caller may read now, newest first (the oracle compares them). */
export async function readableNotifications(db: Db, scope: NotificationReadScope): Promise<string[]> {
  assertScope(scope);
  const recipientRowId = await recipientRowIdOf(db, scope.recipientDocumentId);
  if (recipientRowId === null) return [];
  const rows = await newestFirst(readableQuery(db, recipientRowId, scope).select("n.document_id as documentId")) as RecordValue[];
  return rows.map((row) => text(row.documentId));
}

/**
 * Whether the caller may read the one notification `notificationDocumentId` now, by the same predicate as
 * readableNotifications, as one bounded existence read (20-review BT-12: the email sender's send-time check).
 */
export async function isNotificationReadable(db: Db, scope: NotificationReadScope, notificationDocumentId: string): Promise<boolean> {
  assertScope(scope);
  if (typeof notificationDocumentId !== "string" || notificationDocumentId.length === 0) return false;
  const recipientRowId = await recipientRowIdOf(db, scope.recipientDocumentId);
  if (recipientRowId === null) return false;
  const row = await readableQuery(db, recipientRowId, scope).where("n.document_id", notificationDocumentId).select("n.id as id").first() as RecordValue | undefined;
  return row !== undefined && row !== null;
}

/** The caller's readable total and unread figure, from the one aggregate statement. */
export async function countNotifications(db: Db, scope: NotificationReadScope): Promise<NotificationCounts> {
  assertScope(scope);
  const recipientRowId = await recipientRowIdOf(db, scope.recipientDocumentId);
  if (recipientRowId === null) return { total: 0, unread: 0 };
  return readCounts(db, recipientRowId, scope);
}

/**
 * One page of the caller's readable notifications, newest first (`notified_at`, then the row id, descending), with the
 * total of the view and the unread figure. In the `unread` view the total is the unread figure.
 */
export async function listNotificationsPage(db: Db, scope: NotificationReadScope, request: NotificationPageRequest): Promise<NotificationPage> {
  assertScope(scope);
  const { view, page, pageSize } = request;
  if (view !== "all" && view !== "unread") throw new NotificationRepositoryError("CSRM notification view is invalid.");
  if (!Number.isSafeInteger(page) || page < 1) throw new NotificationRepositoryError("CSRM notification page is invalid.");
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > PAGE_SIZE_MAX) {
    throw new NotificationRepositoryError("CSRM notification page size is invalid.");
  }
  const recipientRowId = await recipientRowIdOf(db, scope.recipientDocumentId);
  if (recipientRowId === null) return { rows: [], total: 0, unread: 0, pageCount: 0 };
  const counts = await readCounts(db, recipientRowId, scope);
  const total = view === "unread" ? counts.unread : counts.total;
  const query = readableQuery(db, recipientRowId, scope).select(...ROW_COLUMNS);
  if (view === "unread") query.whereNull("n.read_at");
  const rows = await newestFirst(query).limit(pageSize).offset((page - 1) * pageSize) as RecordValue[];
  return { rows: rows.map(toNotificationRow), total, unread: counts.unread, pageCount: Math.ceil(total / pageSize) };
}

/*
 * The named paths of `read_at` (D-18 to D-22; the record's "Read State" and "Write Discipline"). Each runs inside the
 * caller's transaction, binds every raw query to it, binds every time as a Date, and changes `read_at` and nothing else.
 * Each bulk write is one `UPDATE csrm_notifications … WHERE id IN (…)` statement, built from the readability predicate
 * where it reads the caller's own rows: Strapi 5.51.0's Query Engine bulk update with a relation in its filter
 * (`strapi.db.query(uid).updateMany`) builds an UPDATE without its data and throws, a defect fixed upstream after 5.51.0
 * (strapi/strapi#26909), so none is used here.
 */

/** A notification its recipient cannot read now is, for them, missing (D-15): the whole mark is refused. */
export class NotificationNotVisibleError extends Error {
  constructor() {
    super("CSRM notification was not found.");
    this.name = "NotificationNotVisibleError";
  }
}

/** The most notifications one mark by id may name (the record's mark call limit). */
const MARK_BY_ID_MAX = 50;

/* Each subject's link from the notification, as `n`'s relation of that name stores it. */
const SUBJECT_LINKS = {
  request: { table: "csrm_notifications_assessment_request_lnk", column: "csrm_assessment_request_id", rows: "requests" },
  questionnaire: { table: "csrm_notifications_questionnaire_lnk", column: "csrm_questionnaire_id", rows: "questionnaires" },
  assessment: { table: "csrm_notifications_assessment_lnk", column: "csrm_assessment_id", rows: "assessments" },
} as const satisfies Record<NotificationReadSubject, { table: string; column: string; rows: RowIdTable }>;

/* Maps, not object lookups, so a caller's value such as "constructor" never names a read. */
const ACTING_READS: ReadonlyMap<string, NotificationActingRead> = new Map(Object.entries(NOTIFICATION_ACTING_READS));
const REVERSAL_READS: ReadonlyMap<string, NotificationReversalRead> = new Map(Object.entries(NOTIFICATION_REVERSAL_READS));

function assertTransaction(trx: Db): asserts trx is Knex.Transaction {
  if (!isTransaction(trx)) throw new NotificationRepositoryError("A notification's read time is written only inside a transaction.");
}

function assertTime(value: unknown, label: string): asserts value is Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) throw new NotificationRepositoryError(`CSRM notification ${label} is invalid.`);
}

/** `UPDATE csrm_notifications SET read_at = :at … WHERE id IN (:ids)`, bound to the transaction. */
function notificationRows(trx: Knex.Transaction): QueryBuilder {
  return bound(trx, trx("csrm_notifications"));
}

/** Sets `read_at` to `now` on the unread rows among `rowIds` and returns how many changed. */
async function readRows(trx: Knex.Transaction, rowIds: readonly number[], now: Date): Promise<number> {
  if (rowIds.length === 0) return 0;
  return await notificationRows(trx).whereIn("id", [...rowIds]).whereNull("read_at").update({ read_at: now }) as number;
}

function rowIdsOf(rows: readonly RecordValue[]): number[] {
  return [...new Set(rows.map((row) => rowIdOf(row.id)).filter((id): id is number => id !== null))];
}

/**
 * The unread notifications about one subject row: `n` joined to the subject's link, of `kinds`, optionally told to one
 * recipient row, in one part and notified no later than `notifiedThrough`. Nothing selected. Used by the acting,
 * reversal and note reads, which read by subject.
 */
function unreadAbout(trx: Knex.Transaction, input: {
  subject: NotificationReadSubject;
  subjectRowId: number;
  kinds: readonly NotificationKind[];
  recipientRowId?: number;
  part?: NotificationPart | null;
  notifiedThrough?: Date;
}): QueryBuilder {
  const link = SUBJECT_LINKS[input.subject];
  const query = bound(trx, trx.queryBuilder())
    .from("csrm_notifications as n")
    .join(`${link.table} as ns`, "ns.csrm_notification_id", "n.id")
    .where(`ns.${link.column}`, input.subjectRowId)
    .whereIn("n.kind", [...input.kinds])
    .whereNull("n.read_at");
  if (input.recipientRowId !== undefined) {
    query.join("csrm_notifications_recipient_lnk as nrc", "nrc.csrm_notification_id", "n.id").where("nrc.idambox_user_id", input.recipientRowId);
  }
  if (input.part !== undefined && input.part !== null) query.where("n.recipient_part", input.part);
  if (input.notifiedThrough !== undefined) query.where("n.notified_at", "<=", input.notifiedThrough);
  return query;
}

/** The subject row id of `subjectDocumentId`, resolved with `users` in one `resolveRowIds` call. */
async function resolveSubjectAndUser(trx: Knex.Transaction, subject: NotificationReadSubject, subjectDocumentId: string, userDocumentId?: string) {
  const rows = SUBJECT_LINKS[subject].rows;
  const resolved = await resolveRowIds(trx, { [rows]: [subjectDocumentId], ...(userDocumentId === undefined ? {} : { users: [userDocumentId] }) });
  return {
    subjectRowId: resolved[rows].get(subjectDocumentId) ?? null,
    userRowId: userDocumentId === undefined ? null : resolved.users.get(userDocumentId) ?? null,
  };
}

/**
 * Marks the caller's notifications `notificationDocumentIds` read (keeping the first read time, D-18) or unread, and
 * returns how many changed. The ids are selected through the readability predicate first, inside the transaction: if
 * any is another person's, hidden now or unknown, the whole call throws NotificationNotVisibleError before any write.
 */
export async function markNotificationsById(
  trx: Knex.Transaction,
  scope: NotificationReadScope,
  notificationDocumentIds: readonly string[],
  read: boolean,
  now: Date,
): Promise<number> {
  assertTransaction(trx);
  assertScope(scope);
  assertTime(now, "read time");
  if (typeof read !== "boolean") throw new NotificationRepositoryError("CSRM notification mark is invalid.");
  if (!Array.isArray(notificationDocumentIds) || notificationDocumentIds.length === 0 || notificationDocumentIds.length > MARK_BY_ID_MAX
    || !notificationDocumentIds.every(isDocumentId)) {
    throw new NotificationRepositoryError("CSRM notification ids are invalid.");
  }
  const wanted = [...new Set(notificationDocumentIds)];
  const recipientRowId = await recipientRowIdOf(trx, scope.recipientDocumentId);
  if (recipientRowId === null) throw new NotificationNotVisibleError();
  const visible = rowIdsOf(await readableQuery(trx, recipientRowId, scope).whereIn("n.document_id", wanted).select("n.id as id") as RecordValue[]);
  if (visible.length !== wanted.length) throw new NotificationNotVisibleError();
  if (read) return readRows(trx, visible, now);
  return await notificationRows(trx).whereIn("id", visible).whereNotNull("read_at").update({ read_at: null }) as number;
}

/**
 * "Mark all as read" (D-19): one statement sets `read_at = markedAt` on exactly the caller's readable unread rows
 * notified at or before `scope.asOf`, the view the person saw, so a notification that arrived later stays unread. It
 * writes one read time and returns it with the count, for Undo.
 */
export async function markAllNotificationsRead(
  trx: Knex.Transaction,
  scope: NotificationReadScope,
  markedAt: Date,
): Promise<{ markedAt: Date; changed: number }> {
  assertTransaction(trx);
  assertScope(scope);
  assertTime(markedAt, "read time");
  const recipientRowId = await recipientRowIdOf(trx, scope.recipientDocumentId);
  if (recipientRowId === null) return { markedAt, changed: 0 };
  const changed = await notificationRows(trx)
    .whereIn("id", readableQuery(trx, recipientRowId, scope).whereNull("n.read_at").select("n.id"))
    .update({ read_at: markedAt })
    .returning("id") as unknown[];
  return { markedAt, changed: changed.length };
}

/**
 * Undo of "Mark all as read" (Orchestrator Confirmation): clears `read_at` on exactly the caller's readable rows whose
 * read time is that call's `markedAt`; a row read since by another path keeps its own time. Returns how many changed.
 */
export async function undoMarkAllNotifications(trx: Knex.Transaction, scope: NotificationReadScope, markedAt: Date): Promise<number> {
  assertTransaction(trx);
  assertScope(scope);
  assertTime(markedAt, "read time");
  const recipientRowId = await recipientRowIdOf(trx, scope.recipientDocumentId);
  if (recipientRowId === null) return 0;
  return await notificationRows(trx)
    .whereIn("id", readableQuery(trx, recipientRowId, scope).where("n.read_at", markedAt).select("n.id"))
    .update({ read_at: null }) as number;
}

/**
 * An acting read (D-20): the actor's own unread notifications of the kinds `act` names, about its subject record, read
 * in the act's transaction. A colleague's act never reads someone else's notification. An act whose work was taken
 * earlier than its transaction (the persisted draft, built from the answers its context read) passes `notifiedThrough`,
 * that earlier instant, so a notification of work that arrived since stays unread. Returns how many changed.
 */
export async function readNotificationsOnActing(trx: Knex.Transaction, input: {
  act: NotificationAct;
  recipientDocumentId: string;
  subjectDocumentId: string;
  now: Date;
  notifiedThrough?: Date;
}): Promise<number> {
  assertTransaction(trx);
  const read = ACTING_READS.get(input.act);
  if (read === undefined) throw new NotificationRepositoryError("CSRM notification act is unknown.");
  assertTime(input.now, "read time");
  if (input.notifiedThrough !== undefined) assertTime(input.notifiedThrough, "read time");
  if (!isDocumentId(input.recipientDocumentId) || !isDocumentId(input.subjectDocumentId)) return 0;
  const { subjectRowId, userRowId } = await resolveSubjectAndUser(trx, read.subject, input.subjectDocumentId, input.recipientDocumentId);
  if (subjectRowId === null || userRowId === null) return 0;
  const rows = await unreadAbout(trx, {
    subject: read.subject,
    subjectRowId,
    kinds: read.kinds,
    recipientRowId: userRowId,
    ...(input.notifiedThrough === undefined ? {} : { notifiedThrough: input.notifiedThrough }),
  }).select("n.id as id") as RecordValue[];
  return readRows(trx, rowIdsOf(rows), input.now);
}

/**
 * A reversal read (D-21): the unread notifications of the kinds `reversal` names about its subject, read in the
 * reversing transaction because the work no longer waits for their recipient. A change of assignee reads every
 * analyst-part notification its former assignee holds on the request (Orchestrator Confirmation); a Phase 17.1 read
 * whose recipient is `named` reads only the one person the reversing act names (`recipientDocumentId`: the former
 * colleague asked, or the risk's executive approver), and refuses to run without them, so it never reads anyone else's;
 * the others read any recipient's. Returns how many changed.
 */
export async function readNotificationsOnReversal(trx: Knex.Transaction, input: {
  reversal: NotificationReversal;
  subjectDocumentId: string;
  formerAssigneeDocumentId?: string;
  recipientDocumentId?: string;
  /**
   * Phase 17.1 (17.1-08): `revise-high-decision` reads only the requests whose envelope names one of these decision
   * rows, the revised risk's own, so an approver's request about another risk stays unread; it refuses to run without.
   */
  decisionIds?: readonly string[];
  now: Date;
}): Promise<number> {
  assertTransaction(trx);
  const read = REVERSAL_READS.get(input.reversal);
  if (read === undefined) throw new NotificationRepositoryError("CSRM notification reversal is unknown.");
  assertTime(input.now, "read time");
  const byFormerAssignee = read.recipient === "former-assignee";
  const byNamed = read.recipient === "named";
  if (byFormerAssignee && input.formerAssigneeDocumentId === undefined) {
    throw new NotificationRepositoryError("CSRM notification former assignee is missing.");
  }
  if (byNamed && input.recipientDocumentId === undefined) {
    throw new NotificationRepositoryError("CSRM notification recipient is missing.");
  }
  const byDecision = input.reversal === "revise-high-decision";
  if (byDecision && (!Array.isArray(input.decisionIds) || !input.decisionIds.every(isDocumentId))) {
    throw new NotificationRepositoryError("CSRM notification decisions are missing.");
  }
  const personDocumentId = byFormerAssignee ? input.formerAssigneeDocumentId : byNamed ? input.recipientDocumentId : undefined;
  const byPerson = byFormerAssignee || byNamed;
  if (!isDocumentId(input.subjectDocumentId) || (byPerson && !isDocumentId(personDocumentId))) return 0;
  const { subjectRowId, userRowId } = await resolveSubjectAndUser(trx, read.subject, input.subjectDocumentId, byPerson ? personDocumentId : undefined);
  if (subjectRowId === null || (byPerson && userRowId === null)) return 0;
  const rows = await unreadAbout(trx, {
    subject: read.subject,
    subjectRowId,
    kinds: read.kinds,
    ...(byPerson && userRowId !== null ? { recipientRowId: userRowId } : {}),
    part: read.part,
  }).select("n.id as id", "n.facts as facts") as RecordValue[];
  if (!byDecision) return readRows(trx, rowIdsOf(rows), input.now);
  // Parsed here, not in SQL, so the read is dialect-neutral (SQLite text against PostgreSQL json), as the note read is.
  const named = new Set(input.decisionIds);
  const about = rows.filter((row) => {
    const facts = storedFacts(row.facts);
    return isRecord(facts) && typeof facts.decisionId === "string" && named.has(facts.decisionId);
  });
  return readRows(trx, rowIdsOf(about), input.now);
}

/**
 * The note read (D-22): when the reader's note read state passes note `throughSequence` on the request, their unread
 * `note-added` notifications for that request whose note sequence is at most it are read, in the note read's
 * transaction. The candidates are bounded by the notes a request may hold, and each envelope is parsed here, not in
 * SQL, so the read is dialect-neutral (SQLite text against PostgreSQL json). A row whose envelope cannot be parsed is
 * read too (19.1-RESEARCH Open Question 5): its note is unknown, and leaving it unread would keep it unread forever.
 * Returns how many changed.
 */
export async function readNoteNotificationsThrough(trx: Knex.Transaction, input: {
  readerDocumentId: string;
  requestDocumentId: string;
  throughSequence: number;
  now: Date;
}): Promise<number> {
  assertTransaction(trx);
  assertTime(input.now, "read time");
  if (!Number.isSafeInteger(input.throughSequence) || input.throughSequence < 0) {
    throw new NotificationRepositoryError("CSRM notification note sequence is invalid.");
  }
  if (!isDocumentId(input.readerDocumentId) || !isDocumentId(input.requestDocumentId)) return 0;
  const { subjectRowId, userRowId } = await resolveSubjectAndUser(trx, "request", input.requestDocumentId, input.readerDocumentId);
  if (subjectRowId === null || userRowId === null) return 0;
  const candidates = await unreadAbout(trx, { subject: "request", subjectRowId, kinds: ["note-added"], recipientRowId: userRowId })
    .select("n.id as id", "n.facts as facts")
    .orderBy("n.id", "asc")
    .limit(NOTE_NOTIFICATIONS_READ_LIMIT) as RecordValue[];
  const through = candidates.filter((row) => {
    const facts = parseNotificationFacts("note-added", storedFacts(row.facts));
    return facts === null || facts.noteSequence <= input.throughSequence;
  });
  return readRows(trx, rowIdsOf(through), input.now);
}

/* Phase 17.2 (D-18): the kinds a point-scoped read may name, each envelope carrying the point's number. */
const CONTEST_POINT_KINDS: ReadonlySet<NotificationKind> = new Set<NotificationKind>(["contest-point-raised", "contest-point-answered", "contest-point-replied"]);

/**
 * Phase 17.2's point-scoped read (D-18; docs/contract-gaps/phase-17.2-contest-points.md "Notifications"), in the form of
 * the note read: the unread notifications of `kinds` about the assessment, told to `recipientDocumentIds` (or, when
 * null, to anyone told in `part`), whose envelope names contest point `pointNumber`, are read in the contest act's
 * transaction. The candidates are selected by subject, kind, recipient and part, and each envelope is parsed here, not
 * in SQL, so the read is dialect-neutral (research Pitfall 6). Unlike the note read, a row whose envelope cannot be
 * parsed stays unread: it cannot be matched to a point, and reading it could read another point's notification.
 * Refuses a kind that names no point, and a read of anyone's rows without a part. Returns how many changed.
 */
export async function readContestPointNotifications(trx: Knex.Transaction, input: {
  assessmentDocumentId: string;
  pointNumber: number;
  kinds: readonly NotificationKind[];
  recipientDocumentIds: readonly string[] | null;
  part?: NotificationPart | null;
  now: Date;
}): Promise<number> {
  assertTransaction(trx);
  assertTime(input.now, "read time");
  if (!Number.isSafeInteger(input.pointNumber) || input.pointNumber < 1) throw new NotificationRepositoryError("CSRM notification contest point is invalid.");
  if (!Array.isArray(input.kinds) || input.kinds.length === 0 || !input.kinds.every((kind) => CONTEST_POINT_KINDS.has(kind))) {
    throw new NotificationRepositoryError("CSRM notification contest kinds are invalid.");
  }
  if (input.recipientDocumentIds === null && (input.part === undefined || input.part === null)) {
    throw new NotificationRepositoryError("CSRM notification recipient is missing.");
  }
  if (!isDocumentId(input.assessmentDocumentId)) return 0;
  const recipients = input.recipientDocumentIds === null ? null : [...new Set(input.recipientDocumentIds.filter(isDocumentId))];
  if (recipients !== null && recipients.length === 0) return 0;
  const resolved = await resolveRowIds(trx, { assessments: [input.assessmentDocumentId], ...(recipients === null ? {} : { users: recipients }) });
  const subjectRowId = resolved.assessments.get(input.assessmentDocumentId) ?? null;
  if (subjectRowId === null) return 0;
  const query = unreadAbout(trx, { subject: "assessment", subjectRowId, kinds: input.kinds, part: input.part ?? null });
  if (recipients !== null) {
    const recipientRowIds = recipients.map((documentId) => resolved.users.get(documentId)).filter((id): id is number => id !== undefined);
    if (recipientRowIds.length === 0) return 0;
    query.join("csrm_notifications_recipient_lnk as nrc", "nrc.csrm_notification_id", "n.id").whereIn("nrc.idambox_user_id", recipientRowIds);
  }
  const candidates = await query.select("n.id as id", "n.kind as kind", "n.facts as facts") as RecordValue[];
  const about = candidates.filter((row) => {
    const kind = text(row.kind);
    if (!CONTEST_POINT_KINDS.has(kind as NotificationKind)) return false;
    const facts = parseNotificationFacts(kind as NotificationKind, storedFacts(row.facts));
    return facts !== null && "pointNumber" in facts && facts.pointNumber === input.pointNumber;
  });
  return readRows(trx, rowIdsOf(about), input.now);
}
