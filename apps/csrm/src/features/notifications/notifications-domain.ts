/*
 * Phase 19.1 (D-03, D-11, D-16, D-17; docs/contract-gaps/phase-19.1-notifications.md "Operations, Function and Grants"):
 * the web's notification vocabulary, with no schema library, so client components may import it. Strapi words every
 * notification and builds its destination; the web shows the sentence as given and never composes wording.
 */

/** What happened (D-11; Phase 17 D-57; Phase 17.1 D-54; Phase 17.2 D-17): the contract's closed NotificationKind. */
export const NOTIFICATION_KINDS = [
  'request-assigned',
  'questionnaire-released',
  'questionnaire-submitted',
  'assessment-released',
  'note-added',
  'response-requested',
  'response-submitted',
  'acceptance-requested',
  'decision-voided',
  'executive-approval-requested',
  'decision-recorded',
  'acceptance-round-recalled',
  'peer-approval-requested',
  'peer-approval-given',
  'contest-point-raised',
  'contest-point-answered',
  'contest-point-replied',
  'assessment-returned',
  // Phase 20 (D-25; 20-UI-SPEC §13): the reminders and the two acts' notifications.
  'treatment-due-soon',
  'treatment-overdue',
  'treatment-overdue-escalated',
  'decision-waiting',
  'decision-review-due',
  'assessment-review-due',
  'treatment-assigned',
  'decision-review-not-confirmed',
] as const;

/** The list's two views (D-03). */
export const NOTIFICATION_VIEWS = ['all', 'unread'] as const;

/** The list's closed page sizes (D-03). */
export const NOTIFICATION_PAGE_SIZES = [10, 25, 50] as const;

/** The most notifications one mark by id may name (D-03). */
export const NOTIFICATION_MARK_IDS_MAX = 50;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export type NotificationView = (typeof NOTIFICATION_VIEWS)[number];
export type NotificationPageSize = (typeof NOTIFICATION_PAGE_SIZES)[number];

/** One of the caller's own notifications, worded and linked by Strapi (D-16, D-17). */
export type NotificationItem = {
  documentId: string;
  kind: NotificationKind;
  notifiedAt: string;
  readAt: string | null;
  sentence: string;
  recordNumber: string;
  recordTitle: string;
  destination: string;
};

export type NotificationPagination = { page: number; pageSize: NotificationPageSize; pageCount: number; total: number };

/** One page of the list, with the caller's exact unread count and the server's time of the read. */
export type NotificationListPage = {
  items: NotificationItem[];
  pagination: NotificationPagination;
  unread: number;
  asOf: string;
};

export type NotificationListQuery = { view: NotificationView; page: number; pageSize: NotificationPageSize };

/** The caller's own unread count, exact as Strapi counts it, at the server's time of the read. */
export type NotificationSummary = { unread: number; asOf: string };

/** The three body forms of a mark (D-19): by ids, all up to the view's asOf, or the Undo of that by its markedAt. */
export type NotificationMarkInput =
  | { ids: readonly string[]; read: boolean }
  | { all: true; asOf: string }
  | { undo: true; markedAt: string };

/** What a mark changed: `markedAt` is the single read time a Mark all as read wrote, and null otherwise. */
export type NotificationMarkResult = { changed: number; markedAt: string | null; unread: number; asOf: string };

/* An id is 1 to 255 ASCII letters and digits: a Strapi documentId, never a separator, an escape or a scheme. */
const ID = '[A-Za-z0-9]{1,255}';
const REQUEST_PAGE = new RegExp(`^/app/(?:review/)?requests/${ID}(?:#note-${ID})?$`);
const QUESTIONNAIRE_PAGE = new RegExp(`^/app/(?:review/)?questionnaires/${ID}$`);
/* Phase 20 (D-25; 20-UI-SPEC §13): a risk's owner page or the register's risk detail, at its treatment or review section. */
const RISK_PAGE = new RegExp(`^/app/(?:my-risks|risks)/${ID}#(?:treatment|decision-review)$`);
/*
 * Phase 17 (17-UI-SPEC §12; decision 10), Phase 17.1 (17.1-UI-SPEC §10; decision 11; B2) and Phase 17.2 (17.2-UI-SPEC
 * §10; D-18): an assessment page of either part, at one closed anchor at most: the response, the participants, the
 * caller's decisions, the acceptance round, the peer approval, review and submit, or a contest point by its number, a
 * whole number from 1 with no leading zero and at most nine digits.
 */
const ASSESSMENT_PAGE = new RegExp(
  `^/app/(?:review/)?assessments/${ID}(?:#(?:your-response|participants|your-decisions|acceptance-round|peer-approval|review-and-submit|point-[1-9][0-9]{0,8}))?$`,
);

/**
 * Whether `value` is an in-app page a notification may open (D-17): a request, questionnaire or assessment page of
 * either part, a note anchor on a request page, and on an assessment page exactly one of `#your-response`,
 * `#participants`, `#your-decisions`, `#acceptance-round`, `#peer-approval`, `#review-and-submit` or `#point-{k}`; and
 * (Phase 20, D-25) a risk's owner page or the register's risk detail at exactly `#treatment` or `#decision-review`.
 * Anything else (an outside, protocol-relative or script link, an unknown path, any other anchor on an assessment page,
 * an empty anchor, two anchors, an anchor elsewhere) is refused, so a server fault can never produce an outside link
 * (T-19.1-15; T-17-33).
 */
export function isInAppNotificationDestination(value: unknown): value is string {
  return typeof value === 'string'
    && (REQUEST_PAGE.test(value) || QUESTIONNAIRE_PAGE.test(value) || ASSESSMENT_PAGE.test(value) || RISK_PAGE.test(value));
}
