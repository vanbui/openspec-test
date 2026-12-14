import { CSRM_ASSESSMENT_OPERATIONS } from "../csrm-assessment/operations";
import { CSRM_ASSESSMENT_REQUEST_OPERATIONS } from "../csrm-assessment-request/operations";
import { CSRM_QUESTIONNAIRE_OPERATIONS } from "../csrm-questionnaire/operations";
import { CSRM_REQUEST_NOTE_OPERATIONS } from "../csrm-request-note/operations";
import { CSRM_RISK_OPERATIONS } from "../csrm-risk/operations";

/*
 * Phase 19.1 (D-08, D-11, D-12; docs/contract-gaps/phase-19.1-notifications.md "Kinds, Parts and Later Phases"): the one
 * registry of notification kinds and parts. Both `kind` and `recipientPart` are strings in the schema and closed
 * vocabularies here: a later phase adds a kind or a part by adding a row, never by a schema change, and a kind is never
 * removed once a notification of it exists.
 */

/** The approved content type (D-01). */
export const NOTIFICATION_UID = "api::csrm-notification.csrm-notification" as const;

/**
 * The parts a recipient is told in (D-08): the values of Phase 13's `authorPart`, never the recipient's actor class, and
 * Phase 17's participant part `risk-owner` (D-57): a current owner of a non-withdrawn Risk of the assessment, and
 * Phase 17.1's `executive-approver` (D-54): the person named to approve or decide a risk whose residual rating the risk
 * appetite gives an executive approver.
 */
export const NOTIFICATION_PARTS = ["requestor", "security-analyst", "risk-owner", "executive-approver", "treatment-owner"] as const;

/** What happened (D-11). */
export const NOTIFICATION_KINDS = [
  "request-assigned",
  "questionnaire-released",
  "questionnaire-submitted",
  "assessment-released",
  "note-added",
  /* Phase 17 (D-57): a response round opens and asks each participant; a participant submits their response. */
  "response-requested",
  "response-submitted",
  /*
   * Phase 17.1 (D-54; docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md "Notifications"): an acceptance
   * round asks its deciders, voids acts, asks an executive approver, records decisions and is recalled; and the review's
   * peer approval is asked and given. Release and close reuses `assessment-released` with its closed lead.
   */
  "acceptance-requested",
  "decision-voided",
  "executive-approval-requested",
  "decision-recorded",
  "acceptance-round-recalled",
  "peer-approval-requested",
  "peer-approval-given",
  /*
   * Phase 17.2 (D-17; docs/contract-gaps/phase-17.2-contest-points.md "Notifications"): a participant raises a contest
   * point, an analyst answers it (every time), anyone in its thread replies, and an owner or approver sends the
   * assessment back.
   */
  "contest-point-raised",
  "contest-point-answered",
  "contest-point-replied",
  "assessment-returned",
  /*
   * Phase 20 (D-25; docs/contract-gaps/phase-19.1-notifications.md "Phase 20 amendment"): the six periodic reminders the
   * system sends (actor "system", no person acted), and the two acts' notifications: a treatment assigned at release or
   * by a change, and a decision review not confirmed.
   */
  "treatment-due-soon",
  "treatment-overdue",
  "treatment-overdue-escalated",
  "decision-waiting",
  "decision-review-due",
  "assessment-review-due",
  "treatment-assigned",
  "decision-review-not-confirmed",
] as const;

export type NotificationKind = typeof NOTIFICATION_KINDS[number];
export type NotificationPart = typeof NOTIFICATION_PARTS[number];

/** The record a notification is about, which names it and which its destination opens. */
export type NotificationSubject = "request" | "questionnaire" | "assessment" | "risk";
/** The subjects an acting or reversal read reads by: never a risk, which no read names (Phase 20 adds none). */
export type NotificationReadSubject = Exclude<NotificationSubject, "risk">;

/**
 * Who the notification service tells (19.1-03 implements each rule). Phase 17 (D-57): `response-participants` is each
 * participant the round asks, as its workflow names them from the participation module; `release-participants` is the
 * Requestor and, once the gate is open, each current owner of a non-withdrawn Risk, read from the participation module.
 * Phase 17.1 (D-54): `acceptance-participants` is each participant with an act to make in the acceptance round (or,
 * for a recall, every participant), as its workflow names them; `voided-deciders` each decider whose acts a new round
 * voided; `executive-approver` the risk's named executive approver; `peer-approver` the colleague asked. The plan
 * that first emits a kind wires its rule in the notification service. Phase 17.2 (D-17; F-W2): `contest-raiser` is the
 * point's raiser, in the first of their current parts (risk-owner, executive-approver, requestor), as the contest act
 * names them; `contest-thread` that raiser, the assigned analyst and every analyst who answered the point; and
 * `returned-participants` the assigned analyst and every participant, as the send back names them.
 */
export type NotificationRecipientRule =
  | "new-assignee" | "requestor" | "assigned-analyst" | "note-other-part" | "response-participants" | "release-participants"
  | "acceptance-participants" | "voided-deciders" | "executive-approver" | "peer-approver"
  | "contest-raiser" | "contest-thread" | "returned-participants"
  /* Phase 20 (D-25): the event names each recipient and their part itself, as `[{ userDocumentId, part }]`. */
  | "explicit";

export type NotificationKindSpec = {
  readonly kind: NotificationKind;
  /** The parts a recipient of this kind is told in. */
  readonly parts: readonly NotificationPart[];
  readonly subject: NotificationSubject;
  readonly recipients: NotificationRecipientRule;
  /**
   * D-13: the operation whose grant through the human Security Analyst role makes a `security-analyst`-part
   * notification of this kind readable; null for a kind told in the `requestor` part only.
   */
  readonly analystReadOperation: string | null;
  /**
   * Whether the sentence names the actor in this part, because the recipient's own read already shows them (D-16). A
   * part a kind is never told in may be left out (Phase 20 added the treatment-owner part).
   */
  readonly namesActor: Readonly<Partial<Record<NotificationPart, boolean>>>;
  /** Whether the destination opens at the note the envelope names (D-17). */
  readonly usesNoteAnchor: boolean;
  /** Phase 20 (D-25): "system" for a kind no person acts in (its facts' actor is null); absent, a person acted. */
  readonly actor?: "person" | "system";
  /** Phase 20 (D-28): whether the reminder run may also send this kind by email; absent, never. */
  readonly email?: boolean;
};

/* Phase 20 (D-25): the analyst read that makes an analyst-part risk notification readable: the register's risk detail. */
const RISK_DETAIL_READ = CSRM_RISK_OPERATIONS.getDetail;
const NAMES_NOBODY = Object.freeze({});

const KIND_SPECS = {
  "request-assigned": {
    kind: "request-assigned",
    parts: ["security-analyst"],
    subject: "request",
    recipients: "new-assignee",
    analystReadOperation: CSRM_ASSESSMENT_REQUEST_OPERATIONS.findOne,
    namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /* A release never names the analyst: the Requestor's read of a questionnaire does not show who released it (UI-D6). */
  "questionnaire-released": {
    kind: "questionnaire-released",
    parts: ["requestor"],
    subject: "questionnaire",
    recipients: "requestor",
    analystReadOperation: null,
    namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  "questionnaire-submitted": {
    kind: "questionnaire-submitted",
    parts: ["security-analyst"],
    subject: "questionnaire",
    recipients: "assigned-analyst",
    analystReadOperation: CSRM_QUESTIONNAIRE_OPERATIONS.findOne,
    namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /*
   * Phase 17 (D-57; 19.1 D-12): the Requestor, and every current owner once the gate is open, in the risk-owner part.
   * A legacy assessment, never shared, tells the Requestor alone. Phase 17.1 (D-54): release and close also tells each
   * named executive approver, in the executive-approver part.
   */
  "assessment-released": {
    kind: "assessment-released",
    parts: ["requestor", "risk-owner", "executive-approver"],
    subject: "assessment",
    recipients: "release-participants",
    analystReadOperation: null,
    namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /* A note's author is shown on the note in both parts, so both parts name them (D-16). */
  "note-added": {
    kind: "note-added",
    parts: ["requestor", "security-analyst"],
    subject: "request",
    recipients: "note-other-part",
    analystReadOperation: CSRM_REQUEST_NOTE_OPERATIONS.list,
    namesActor: { requestor: true, "security-analyst": true, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: true,
  },
  /*
   * Phase 17 (D-57; 17-UI-SPEC §12, UI-D21): each participant asked, in the part they take: the Requestor in `requestor`
   * (once, when they also own a Risk), a current owner in `risk-owner`. It never names the analyst who released it.
   */
  "response-requested": {
    kind: "response-requested",
    parts: ["requestor", "risk-owner"],
    subject: "assessment",
    recipients: "response-participants",
    analystReadOperation: null,
    namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /* The assigned analyst, who reads the responder on the assessment's responses, so the sentence names them (D-16). */
  "response-submitted": {
    kind: "response-submitted",
    parts: ["security-analyst"],
    subject: "assessment",
    recipients: "assigned-analyst",
    analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
    namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /*
   * Phase 17.1 (D-54; 17.1-UI-SPEC §10): each participant with an act to make, in their part (`executive-approver` when
   * only an approval waits). The deciders' sentences never name the analyst (UI-D20).
   */
  "acceptance-requested": {
    kind: "acceptance-requested",
    parts: ["requestor", "risk-owner", "executive-approver"],
    subject: "assessment",
    recipients: "acceptance-participants",
    analystReadOperation: null,
    namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /* Each decider whose acts a new round voided, in their part; it replaces acceptance-requested for them in that event. */
  "decision-voided": {
    kind: "decision-voided",
    parts: ["requestor", "risk-owner", "executive-approver"],
    subject: "assessment",
    recipients: "voided-deciders",
    analystReadOperation: null,
    namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /* The named executive approver, who reads the risk's owner on the assessment, so the sentence names them (D-16). */
  "executive-approval-requested": {
    kind: "executive-approval-requested",
    parts: ["executive-approver"],
    subject: "assessment",
    recipients: "executive-approver",
    analystReadOperation: null,
    namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": true },
    usesNoteAnchor: false,
  },
  /* The assigned analyst, one per batch (none while unassigned), naming the decider the analyst page shows. */
  "decision-recorded": {
    kind: "decision-recorded",
    parts: ["security-analyst"],
    subject: "assessment",
    recipients: "assigned-analyst",
    analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
    namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /* Every participant, in their part; it never names the analyst who recalled. */
  "acceptance-round-recalled": {
    kind: "acceptance-round-recalled",
    parts: ["requestor", "risk-owner", "executive-approver"],
    subject: "assessment",
    recipients: "acceptance-participants",
    analystReadOperation: null,
    namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /* The colleague asked, who reads the assignee on the request, so the sentence names them. */
  "peer-approval-requested": {
    kind: "peer-approval-requested",
    parts: ["security-analyst"],
    subject: "assessment",
    recipients: "peer-approver",
    analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
    namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /* The assigned analyst, told that the colleague approved the review. */
  "peer-approval-given": {
    kind: "peer-approval-given",
    parts: ["security-analyst"],
    subject: "assessment",
    recipients: "assigned-analyst",
    analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
    namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /*
   * Phase 17.2 (D-17; 17.2-UI-SPEC §10): the assigned analyst, who reads the raiser on the point, so the sentence names
   * them (D-16); none while the request is unassigned.
   */
  "contest-point-raised": {
    kind: "contest-point-raised",
    parts: ["security-analyst"],
    subject: "assessment",
    recipients: "assigned-analyst",
    analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
    namesActor: { requestor: false, "security-analyst": true, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /* The raiser, every time a point is answered, in their part; it never names the analyst who answered (19.1 UI-D6). */
  "contest-point-answered": {
    kind: "contest-point-answered",
    parts: ["requestor", "risk-owner", "executive-approver"],
    subject: "assessment",
    recipients: "contest-raiser",
    analystReadOperation: null,
    namesActor: { requestor: false, "security-analyst": false, "risk-owner": false, "executive-approver": false },
    usesNoteAnchor: false,
  },
  /*
   * The raiser in their part, the assigned analyst and every analyst who answered the point, never the author. Each
   * part reads the author on the thread, so the sentence names them, except that an analyst author is never named to a
   * participant: the participant parts' named form reads only a participant author (notification-projection.ts).
   */
  "contest-point-replied": {
    kind: "contest-point-replied",
    parts: ["requestor", "security-analyst", "risk-owner", "executive-approver"],
    subject: "assessment",
    recipients: "contest-thread",
    analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
    namesActor: { requestor: true, "security-analyst": true, "risk-owner": true, "executive-approver": true },
    usesNoteAnchor: false,
  },
  /*
   * The assigned analyst and every participant other than the sender, each in their part. The sender is a participant,
   * whom every part already reads on the returned round (17.1 UI-D20), so the sentence names them.
   */
  "assessment-returned": {
    kind: "assessment-returned",
    parts: ["requestor", "security-analyst", "risk-owner", "executive-approver"],
    subject: "assessment",
    recipients: "returned-participants",
    analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne,
    namesActor: { requestor: true, "security-analyst": true, "risk-owner": true, "executive-approver": true },
    usesNoteAnchor: false,
  },
  /* Phase 20 (D-25; 20-UI-SPEC §13): the system's reminders, each to the people the reminder run names. */
  "treatment-due-soon": {
    kind: "treatment-due-soon", parts: ["treatment-owner"], subject: "risk", recipients: "explicit", analystReadOperation: null,
    namesActor: NAMES_NOBODY, usesNoteAnchor: false, actor: "system", email: true,
  },
  "treatment-overdue": {
    kind: "treatment-overdue", parts: ["treatment-owner"], subject: "risk", recipients: "explicit", analystReadOperation: null,
    namesActor: NAMES_NOBODY, usesNoteAnchor: false, actor: "system", email: true,
  },
  /* The analyst's sentence names the treatment owner (facts), whom the register's risk detail shows them. */
  "treatment-overdue-escalated": {
    kind: "treatment-overdue-escalated", parts: ["security-analyst", "risk-owner"], subject: "risk", recipients: "explicit",
    analystReadOperation: RISK_DETAIL_READ, namesActor: { "security-analyst": true }, usesNoteAnchor: false, actor: "system", email: true,
  },
  "decision-waiting": {
    kind: "decision-waiting", parts: ["risk-owner", "executive-approver"], subject: "assessment", recipients: "explicit", analystReadOperation: null,
    namesActor: NAMES_NOBODY, usesNoteAnchor: false, actor: "system", email: true,
  },
  "decision-review-due": {
    kind: "decision-review-due", parts: ["risk-owner", "executive-approver"], subject: "risk", recipients: "explicit", analystReadOperation: null,
    namesActor: NAMES_NOBODY, usesNoteAnchor: false, actor: "system", email: true,
  },
  "assessment-review-due": {
    kind: "assessment-review-due", parts: ["security-analyst"], subject: "assessment", recipients: "explicit",
    analystReadOperation: CSRM_ASSESSMENT_OPERATIONS.findOne, namesActor: NAMES_NOBODY, usesNoteAnchor: false, actor: "system", email: true,
  },
  /* Phase 20 (D-12, D-17): the acts' notifications; the release or the change names the new treatment owner. */
  "treatment-assigned": {
    kind: "treatment-assigned", parts: ["treatment-owner"], subject: "risk", recipients: "explicit", analystReadOperation: null,
    namesActor: NAMES_NOBODY, usesNoteAnchor: false,
  },
  /* The reviewer is shown on the register's risk detail, so the analyst's sentence names them. */
  "decision-review-not-confirmed": {
    kind: "decision-review-not-confirmed", parts: ["security-analyst"], subject: "risk", recipients: "explicit",
    analystReadOperation: RISK_DETAIL_READ, namesActor: { "security-analyst": true }, usesNoteAnchor: false,
  },
} as const satisfies Record<NotificationKind, NotificationKindSpec>;

function freezeSpec(spec: NotificationKindSpec): NotificationKindSpec {
  return Object.freeze({ ...spec, parts: Object.freeze([...spec.parts]), namesActor: Object.freeze({ ...spec.namesActor }) });
}

/* A Map, not an object lookup, so a stored value such as "constructor" or "toString" can never match a key (T-19.1-04). */
const SPECS: ReadonlyMap<string, NotificationKindSpec> = new Map(
  Object.entries(KIND_SPECS).map(([kind, spec]) => [kind, freezeSpec(spec)]),
);
const KINDS: ReadonlySet<string> = new Set(NOTIFICATION_KINDS);
const PARTS: ReadonlySet<string> = new Set(NOTIFICATION_PARTS);

export function isNotificationKind(value: unknown): value is NotificationKind {
  return typeof value === "string" && KINDS.has(value);
}

export function isNotificationPart(value: unknown): value is NotificationPart {
  return typeof value === "string" && PARTS.has(value);
}

/** The registry row of a stored kind, or null for any value the registry does not hold. */
export function notificationKindSpec(value: unknown): NotificationKindSpec | null {
  return typeof value === "string" ? SPECS.get(value) ?? null : null;
}

/** The acts that read the actor's own notifications (D-20). */
export type NotificationAct =
  | "submit-questionnaire" | "persist-assessment-draft" | "submit-response"
  | "record-risk-decisions" | "approve-as-peer" | "release-and-close";

export type NotificationActingRead = {
  /** The kinds the act reads. */
  readonly kinds: readonly NotificationKind[];
  /** The record they are read about: the notifications whose relation of this name is the act's record. */
  readonly subject: NotificationReadSubject;
  /** Acting reads only the actor's own notifications; a colleague's act never reads someone else's (D-20). */
  readonly recipient: "actor";
};

/*
 * D-20: acting on the work reads the actor's own unread notifications of that kind about that record, in the act's
 * transaction. 19.1-03's repository applies them; a later phase adds its acts here.
 */
export const NOTIFICATION_ACTING_READS = {
  /* The Requestor submits a questionnaire: its `questionnaire-released` no longer waits for them. */
  "submit-questionnaire": { kinds: ["questionnaire-released"], subject: "questionnaire", recipient: "actor" },
  /* The analyst starts the assessment draft from a questionnaire: its `questionnaire-submitted` no longer waits. */
  "persist-assessment-draft": { kinds: ["questionnaire-submitted"], subject: "questionnaire", recipient: "actor" },
  /*
   * Phase 17 (W17): a participant submits their response: their response request no longer waits. Every unread one on
   * the assessment is the open round's, because opening and closing a round read the earlier ones.
   */
  "submit-response": { kinds: ["response-requested"], subject: "assessment", recipient: "actor" },
  /*
   * Phase 17.1 (D-55): recording one's acts reads one's requests in the round, the round's only unread ones because
   * opening and recalling a round read the earlier ones; approving as peer reads the colleague's ask; release and close
   * reads the assigned analyst's decisions recorded for the round.
   */
  "record-risk-decisions": { kinds: ["acceptance-requested", "decision-voided", "executive-approval-requested"], subject: "assessment", recipient: "actor" },
  "approve-as-peer": { kinds: ["peer-approval-requested"], subject: "assessment", recipient: "actor" },
  "release-and-close": { kinds: ["decision-recorded"], subject: "assessment", recipient: "actor" },
} as const satisfies Record<NotificationAct, NotificationActingRead>;

/** The reversals that read a recipient's notifications because the work no longer waits for them (D-21). */
export type NotificationReversal =
  | "change-assignee" | "return-questionnaire-to-review" | "revert-answers-to-draft" | "open-response-round" | "close-response-round"
  | "recall-acceptance-round" | "replace-peer-approver" | "review-withdrawn" | "revise-high-decision" | "submit-final-assessment";

export type NotificationReversalRead = {
  /** The part read, or null for every part the kinds are told in. */
  readonly part: NotificationPart | null;
  /** The kinds the reversal reads. */
  readonly kinds: readonly NotificationKind[];
  /** The record they are read about: the notifications whose relation of this name is the reversed record. */
  readonly subject: NotificationReadSubject;
  /**
   * Whose notifications: the assignee the change took the request from, the one person the reversing act names (Phase
   * 17.1: the former colleague asked, or the risk's executive approver), or anyone told.
   */
  readonly recipient: "former-assignee" | "named" | "any";
};

/*
 * D-21: reversing the event reads the recipient's unread notification about it, in the reversing transaction. The
 * notification stays in the person's history as read, so a later event's new notification never revives it.
 */
export const NOTIFICATION_REVERSAL_READS = {
  /*
   * A reassignment, an unassignment or the Undo of an assignment: every analyst-part notification the former assignee
   * holds on that request, not only the assignment (Orchestrator Confirmation on reassignment). A later analyst-part
   * kind joins this list in the plan that adds it: Phase 17's `response-submitted` (B10), and Phase 17.1's three.
   * The list is every analyst-part kind, by rule (notification-kinds.unit.test.ts pins it). `peer-approval-requested`
   * is told only to the named colleague, who is never the assignee (D-13), so for a former assignee it reads no row;
   * it stays so that the rule holds and a later change to who may be asked cannot leave an ask unread (code review BA-05).
   * Phase 17.2 adds its three analyst-part kinds (D-17): a raise, a reply and a return waited on the former assignee.
   */
  "change-assignee": {
    part: "security-analyst",
    kinds: [
      "request-assigned", "questionnaire-submitted", "note-added", "response-submitted", "decision-recorded", "peer-approval-requested", "peer-approval-given",
      "contest-point-raised", "contest-point-replied", "assessment-returned",
      /* Phase 20 (D-25): the three analyst-part kinds, told to the assigned analyst of the risk's request. */
      "treatment-overdue-escalated", "assessment-review-due", "decision-review-not-confirmed",
    ],
    subject: "request",
    recipient: "former-assignee",
  },
  /* The questionnaire returned to analyst review: the Requestor's release and, if answered, the analyst's submission. */
  "return-questionnaire-to-review": {
    part: null,
    kinds: ["questionnaire-released", "questionnaire-submitted"],
    subject: "questionnaire",
    recipient: "any",
  },
  /* The answers returned to draft, by either party: the assigned analyst's submission no longer waits. */
  "revert-answers-to-draft": {
    part: null,
    kinds: ["questionnaire-submitted"],
    subject: "questionnaire",
    recipient: "any",
  },
  /*
   * Phase 17 (W17): opening round n reads every earlier round's unread response request on the assessment. It runs
   * before round n's notifications are written, so it never reads them, and no round filter is needed.
   */
  "open-response-round": {
    part: null,
    kinds: ["response-requested"],
    subject: "assessment",
    recipient: "any",
  },
  /*
   * Phase 17 (W17): closing the open round reads the outstanding participants' requests and the assignee's unread
   * submissions on the assessment: the work no longer waits for them, and the round's are the only unread ones.
   */
  "close-response-round": {
    part: null,
    kinds: ["response-requested", "response-submitted"],
    subject: "assessment",
    recipient: "any",
  },
  /*
   * Phase 17.1 (D-55): recalling the open acceptance round reads every participant's requests and the analyst's
   * decisions recorded on the assessment, the round's only unread ones (the reopening path Phase 17.2's send-back shares).
   */
  "recall-acceptance-round": {
    part: null,
    kinds: ["acceptance-requested", "decision-voided", "executive-approval-requested", "decision-recorded"],
    subject: "assessment",
    recipient: "any",
  },
  /* Asking another colleague (or nobody) reads the former colleague's unread ask. */
  "replace-peer-approver": {
    part: "security-analyst",
    kinds: ["peer-approval-requested"],
    subject: "assessment",
    recipient: "named",
  },
  /* An edit that withdraws the review reads the named colleague's unread ask: the review they were asked about is gone. */
  "review-withdrawn": {
    part: "security-analyst",
    kinds: ["peer-approval-requested"],
    subject: "assessment",
    recipient: "named",
  },
  /*
   * An owner's revision of a High decision or Critical proposal reads the approver's earlier unread request on the
   * assessment, and the revision writes a new one (17.1-08).
   */
  "revise-high-decision": {
    part: "executive-approver",
    kinds: ["executive-approval-requested"],
    subject: "assessment",
    recipient: "named",
  },
  /*
   * Phase 17.2 (D-18; the contest record's "Notifications"): the next submission reads every unread return on the
   * assessment in one read: the assigned analyst's, whose rework it was (the acting read), and the participants', whom
   * round n+1's opening asks again (the reversal read). Every recipient's, because the participants' are not the
   * submitter's own, which an acting read cannot reach.
   */
  "submit-final-assessment": {
    part: null,
    kinds: ["assessment-returned"],
    subject: "assessment",
    recipient: "any",
  },
} as const satisfies Record<NotificationReversal, NotificationReversalRead>;
