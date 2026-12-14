import type { RequestStatus } from "../../csrm-assessment-request/services/collection-scope";
import type { Person } from "../../csrm-assessment-request/services/request-people";
import { parseNotificationFacts, type NotificationFacts } from "../notification-facts";
import { notificationKindSpec, type NotificationKind, type NotificationKindSpec, type NotificationPart } from "../notification-kinds";

/*
 * Phase 19.1 (D-16, D-17; docs/contract-gaps/phase-19.1-notifications.md "Wording and Destinations"): a stored
 * notification worded and linked for its recipient at read time. Nothing here is stored: titles are joined from the
 * record, a person is resolved from the envelope's id, and the destination is built from the part. The sentences are
 * 19.1-UI-SPEC §3.2's, 17-UI-SPEC §12's, 17.1-UI-SPEC §10's and 17.2-UI-SPEC §10's, verbatim, and the web shows them as
 * given.
 */

/** One stored notification with the records it names, as 19.1-03's repository reads it for its recipient. */
export type NotificationRow = {
  documentId: string;
  kind: string;
  recipientPart: string;
  facts: unknown;
  notifiedAt: Date;
  readAt: Date | null;
  request: { documentId: string; requestNumber: string; title: string; requestStatus: string };
  questionnaire: { documentId: string; questionnaireNumber: string; title: string } | null;
  assessment: { documentId: string; assessmentNumber: string } | null;
  /** Phase 20 (D-25): the risk a risk-subject kind names, by its documentId and number; null for every other kind. */
  risk?: { documentId: string; riskNumber: string } | null;
  /**
   * Phase 17.1 (17.1-UI-SPEC §10): what the decision rows tell the wording of two acceptance kinds, joined by the
   * repository from the decision row the envelope names, never stored: for `executive-approval-requested` whether the
   * owner's act waits on an approval (a High decide) or a decision (a Critical propose), and for `decision-recorded` the
   * part the decider recorded in. Absent or null, those forms read at the record level, never a guessed act or part.
   */
  decision?: {
    requested: "approval" | "decision" | null;
    deciderPart: "risk-owner" | "executive-approver" | null;
  } | null;
  /**
   * Phase 17.2 (17.2-UI-SPEC §10): what the contest records tell the wording of three contest kinds, joined at read
   * time from the point, the entry or the round the envelope names, never stored: for `contest-point-raised` the point's
   * target as its snapshot labels it; for `contest-point-replied` whether the reply's author wrote as a participant or
   * as a Security Analyst; for `assessment-returned` the part the sender sent it back in. Absent or null, a form that
   * needs one reads the next form down, so a target, an author's part or a sender's part is never guessed.
   */
  contest?: {
    targetLabel: string | null;
    authorPart: "participant" | "security-analyst" | null;
    senderPart: "risk-owner" | "executive-approver" | null;
  } | null;
};

/** What the recipient reads: never the envelope, never a person's id. */
export type NotificationView = {
  documentId: string;
  kind: NotificationKind;
  notifiedAt: string;
  readAt: string | null;
  sentence: string;
  recordNumber: string;
  recordTitle: string;
  destination: string;
};

/** The record a sentence names: `{identifier} · {name}` (X-4). */
type NotificationRecord = { identifier: string; name: string };

/** The lead clauses of an `assessment-released` sentence, in its part-named and record-level forms. */
export type AssessmentReleasedLead = { partNamed: string; recordLevel: string };

const RELEASE_LEAD: AssessmentReleasedLead = Object.freeze({
  partNamed: "A Security Analyst released a risk assessment",
  recordLevel: "Risk assessment released",
});

/* Phase 17.1 (17.1-UI-SPEC §10; 19.1's proposal, confirmed): release and close's lead, for a request closed by it. */
const RELEASE_AND_CLOSE_LEAD: AssessmentReleasedLead = Object.freeze({
  partNamed: "A Security Analyst released a risk assessment and closed its request",
  recordLevel: "Risk assessment released and request closed",
});

/*
 * Orchestrator Confirmation: `assessment-released` stays one kind, and its lead clause is chosen from the request's
 * status when the notification is read. A request released before Phase 17.1 stays `approved` and reads the release
 * lead; release and close leaves it `closed`, terminal, so its lead never changes after it is read.
 */
const LEADS_BY_STATUS = {
  approved: RELEASE_LEAD,
  closed: RELEASE_AND_CLOSE_LEAD,
} as const satisfies Partial<Record<RequestStatus, AssessmentReleasedLead>>;

const LEADS: ReadonlyMap<string, AssessmentReleasedLead> = new Map(Object.entries(LEADS_BY_STATUS));

/** The lead an `assessment-released` notification reads with for `requestStatus`: the closed lead, else the release lead. */
export function assessmentReleasedLead(requestStatus: unknown): AssessmentReleasedLead {
  return (typeof requestStatus === "string" ? LEADS.get(requestStatus) : undefined) ?? RELEASE_LEAD;
}

/**
 * The three forms of a sentence (D-16): `named` where the recipient's own read shows the actor and the envelope
 * resolves them (null where the kind never names them), `partNamed` naming the actor's part otherwise, and
 * `recordLevel` when the envelope cannot be read. The two forms read from a parsed envelope receive it, so a response
 * kind words its round from it (Phase 17); the other kinds ignore it.
 */
type DecisionContext = NonNullable<NotificationRow["decision"]> | null;
type ContestContext = NonNullable<NotificationRow["contest"]> | null;
type SentenceForms = {
  /** Null from a form that cannot be worded from what it was given: the sentence then reads the part-named form. */
  named: ((actor: string, record: string, facts: NotificationFacts, decision: DecisionContext, contest: ContestContext) => string | null) | null;
  /** Null from a form that cannot be worded from what it was given: the sentence then reads at the record level. */
  partNamed: (record: string, requestStatus: string, facts: NotificationFacts, decision: DecisionContext, contest: ContestContext) => string | null;
  recordLevel: (record: string, requestStatus: string) => string;
};

/** The round a parsed response envelope names (its parser has required a positive safe integer). */
function roundOf(facts: NotificationFacts): string {
  return "roundNumber" in facts ? String(facts.roundNumber) : "";
}

/** A parsed acceptance envelope's whole number, or 0 when the kind's envelope does not hold it (never read then). */
function countOf(facts: NotificationFacts, key: "riskCount" | "voidedCount" | "actCount"): number {
  const value = (facts as Partial<Record<typeof key, unknown>>)[key];
  return typeof value === "number" ? value : 0;
}

/** `{k} risk` or `{k} risks`, and `{k} decision` or `{k} decisions` (17.1-UI-SPEC §10). */
function counted(count: number, singular: string): string {
  return `${count} ${count === 1 ? singular : `${singular}s`}`;
}

/** `decision-recorded`'s optional closing clause, when the batch left every risk decided. */
function allDecidedClause(facts: NotificationFacts): string {
  return (facts as { allDecided?: unknown }).allDecided === true ? ", and every risk is now decided" : "";
}

/* Phase 17.1 (17.1-UI-SPEC §10; UI-D20): the deciders' sentences, the same in every part a decider is asked in. */
const ACCEPTANCE_REQUESTED_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: (record: string, _requestStatus: string, facts: NotificationFacts) =>
    `A Security Analyst asked you to decide ${counted(countOf(facts, "riskCount"), "risk")}: ${record}`,
  recordLevel: (record: string) => `Decision requested: ${record}`,
});
const DECISION_VOIDED_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: (record: string, _requestStatus: string, facts: NotificationFacts) =>
    `A change in round ${roundOf(facts)} means you need to decide ${counted(countOf(facts, "voidedCount"), "risk")} again: ${record}`,
  recordLevel: (record: string) => `Decision needed again: ${record}`,
});
const ROUND_RECALLED_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: (record: string, _requestStatus: string, facts: NotificationFacts) => `A Security Analyst recalled acceptance round ${roundOf(facts)}: ${record}`,
  recordLevel: (record: string) => `Acceptance round recalled: ${record}`,
});

/** The contest point a parsed contest envelope names (its parser has required a positive safe integer). */
function pointOf(facts: NotificationFacts): string {
  return "pointNumber" in facts ? String(facts.pointNumber) : "";
}

/* Phase 17.2 (17.2-UI-SPEC §10): the contest kinds. A participant's line never names the analyst (19.1 UI-D6). */
const CONTEST_ANSWERED_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: (record: string, _requestStatus: string, facts: NotificationFacts) =>
    `A Security Analyst answered your contest point ${pointOf(facts)} (${(facts as { answerOutcome?: unknown }).answerOutcome === "changed" ? "Changed" : "Kept"}): ${record}`,
  recordLevel: (record: string) => `Contest point answered: ${record}`,
});

/** `A participant` or `A Security Analyst`, from the reply's author part, or null when it is not known. */
function replyAuthorOf(contest: ContestContext): string | null {
  if (contest?.authorPart === "participant") return "A participant";
  if (contest?.authorPart === "security-analyst") return "A Security Analyst";
  return null;
}

const replyPartNamed = (record: string, _requestStatus: string, facts: NotificationFacts, _decision: DecisionContext, contest: ContestContext) => {
  const author = replyAuthorOf(contest);
  return author === null ? null : `${author} replied to contest point ${pointOf(facts)}: ${record}`;
};
const replyRecordLevel = (record: string) => `New reply on a contest point: ${record}`;

/* An analyst reads every author's name on the thread. */
const CONTEST_REPLIED_ANALYST_SENTENCES: SentenceForms = Object.freeze({
  named: (actor: string, record: string, facts: NotificationFacts) => `${actor} replied to contest point ${pointOf(facts)}: ${record}`,
  partNamed: replyPartNamed,
  recordLevel: replyRecordLevel,
});
/* A participant reads a participant author's name only: an analyst author, or an author whose part is unknown, is not named. */
const CONTEST_REPLIED_PARTICIPANT_SENTENCES: SentenceForms = Object.freeze({
  named: (actor: string, record: string, facts: NotificationFacts, _decision: DecisionContext, contest: ContestContext) =>
    (contest?.authorPart === "participant" ? `${actor} replied to contest point ${pointOf(facts)}: ${record}` : null),
  partNamed: replyPartNamed,
  recordLevel: replyRecordLevel,
});

/* Every part reads the sender, a participant, on the returned round. */
const ASSESSMENT_RETURNED_SENTENCES: SentenceForms = Object.freeze({
  named: (actor: string, record: string, facts: NotificationFacts) => `${actor} sent the assessment back in acceptance round ${roundOf(facts)}: ${record}`,
  partNamed: (record: string, _requestStatus: string, _facts: NotificationFacts, _decision: DecisionContext, contest: ContestContext) => {
    const sender = contest?.senderPart === "risk-owner" ? "A risk owner" : contest?.senderPart === "executive-approver" ? "An executive approver" : null;
    return sender === null ? null : `${sender} sent the assessment back: ${record}`;
  },
  recordLevel: (record: string) => `Assessment sent back: ${record}`,
});

/* The release sentences, one set for every part a release is told in; the lead is chosen at read time. */
const RELEASE_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: (record: string, requestStatus: string) => `${assessmentReleasedLead(requestStatus).partNamed}: ${record}`,
  recordLevel: (record: string, requestStatus: string) => `${assessmentReleasedLead(requestStatus).recordLevel}: ${record}`,
});

/* Phase 20 (20-UI-SPEC §13; X-3): a calendar date as `12 Mar 2027`, read at UTC midnight so it never slips a day. */
const CALENDAR_DATE = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
function calendarDateOf(facts: NotificationFacts, key: "dueDate" | "reviewDate"): string | null {
  const value = key in facts ? (facts as Record<string, unknown>)[key] : null;
  return typeof value === "string" ? CALENDAR_DATE.format(new Date(`${value}T00:00:00.000Z`)) : null;
}
const dated = (key: "dueDate" | "reviewDate", sentence: (date: string, record: string) => string) =>
  (record: string, _status: string, facts: NotificationFacts) => {
    const date = calendarDateOf(facts, key);
    return date === null ? null : sentence(date, record);
  };

const TREATMENT_DUE_SOON_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: dated("dueDate", (date, record) => `A treatment you own is due on ${date}: ${record}`),
  recordLevel: (record: string) => `Treatment due soon: ${record}`,
});
const TREATMENT_OVERDUE_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: dated("dueDate", (date, record) => `A treatment you own was due on ${date} and isn’t complete: ${record}`),
  recordLevel: (record: string) => `Treatment overdue: ${record}`,
});
/* The escalation's named form names the treatment owner, whom the analyst's register detail shows (20-UI-SPEC §13). */
const ESCALATED_SENTENCES: SentenceForms = Object.freeze({
  named: (owner: string, record: string, facts: NotificationFacts) => {
    const date = calendarDateOf(facts, "dueDate");
    return date === null ? null : `${owner}’s treatment was due on ${date} and isn’t complete: ${record}`;
  },
  partNamed: dated("dueDate", (date, record) => `A treatment was due on ${date} and isn’t complete: ${record}`),
  recordLevel: (record: string) => `Treatment overdue: ${record}`,
});
const DECISION_WAITING_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: (record: string, _status: string, facts: NotificationFacts) => {
    const days = "daysWaiting" in facts && typeof facts.daysWaiting === "number" ? facts.daysWaiting : null;
    return days === null ? null : `A decision has waited for you for ${days} ${days === 1 ? "day" : "days"}: ${record}`;
  },
  recordLevel: (record: string) => `Decision waiting: ${record}`,
});
const DECISION_REVIEW_DUE_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: (record: string, _status: string, facts: NotificationFacts) => {
    const date = calendarDateOf(facts, "reviewDate");
    if (date === null || !("stage" in facts) || !("subjectKind" in facts)) return null;
    if (facts.subjectKind === "exception") return `A time-limited exception is due for your review on ${date}: ${record}`;
    return facts.stage === "overdue"
      ? `An accepted risk was due for your review on ${date}: ${record}`
      : `An accepted risk is due for your review on ${date}: ${record}`;
  },
  recordLevel: (record: string) => `Acceptance review due: ${record}`,
});
const ASSESSMENT_REVIEW_DUE_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: dated("reviewDate", (date, record) => `A risk assessment assigned to you is due for review on ${date}: ${record}`),
  recordLevel: (record: string) => `Assessment review due: ${record}`,
});
const TREATMENT_ASSIGNED_SENTENCES: SentenceForms = Object.freeze({
  named: null,
  partNamed: (record: string) => `You’re now the treatment owner for a risk: ${record}`,
  recordLevel: (record: string) => `Treatment assigned to you: ${record}`,
});
const NOT_CONFIRMED_SENTENCES: SentenceForms = Object.freeze({
  named: (actor: string, record: string) => `${actor} didn’t confirm the acceptance of a risk: ${record}`,
  partNamed: (record: string, _status: string, facts: NotificationFacts) => {
    const part = "reviewerPart" in facts ? facts.reviewerPart : null;
    return part === "risk-owner" || part === "executive-approver"
      ? `A ${part === "risk-owner" ? "risk owner" : "executive approver"} didn’t confirm the acceptance of a risk: ${record}`
      : null;
  },
  recordLevel: (record: string) => `Acceptance not confirmed: ${record}`,
});

/* One table keyed by kind and part; `satisfies` keeps every kind worded. */
const SENTENCES = {
  "request-assigned": {
    "security-analyst": {
      named: (actor: string, record: string) => `${actor} assigned you a request: ${record}`,
      partNamed: (record: string) => `A Security Analyst assigned you a request: ${record}`,
      recordLevel: (record: string) => `Request assigned to you: ${record}`,
    },
  },
  "questionnaire-released": {
    requestor: {
      named: null,
      partNamed: (record: string) => `A Security Analyst released a questionnaire for you to answer: ${record}`,
      recordLevel: (record: string) => `Questionnaire ready for you to answer: ${record}`,
    },
  },
  "questionnaire-submitted": {
    "security-analyst": {
      named: (actor: string, record: string) => `${actor} submitted answers to a questionnaire: ${record}`,
      partNamed: (record: string) => `The Requestor submitted answers to a questionnaire: ${record}`,
      recordLevel: (record: string) => `Questionnaire answers submitted: ${record}`,
    },
  },
  "assessment-released": {
    requestor: RELEASE_SENTENCES,
    /* Phase 17 (D-57): a risk owner told of the release reads the release sentences, never the actor. */
    "risk-owner": RELEASE_SENTENCES,
    /* Phase 17.1 (D-54): so does a named executive approver. */
    "executive-approver": RELEASE_SENTENCES,
  },
  "note-added": {
    requestor: {
      named: (actor: string, record: string) => `${actor} added a note to a request: ${record}`,
      partNamed: (record: string) => `A Security Analyst added a note to a request: ${record}`,
      recordLevel: (record: string) => `New note on a request: ${record}`,
    },
    "security-analyst": {
      named: (actor: string, record: string) => `${actor} added a note to a request: ${record}`,
      partNamed: (record: string) => `The Requestor added a note to a request: ${record}`,
      recordLevel: (record: string) => `New note on a request: ${record}`,
    },
  },
  /* Phase 17 (17-UI-SPEC §12, UI-D21): a response request names the part asked, never the analyst who released it. */
  "response-requested": {
    requestor: {
      named: null,
      partNamed: (record: string) => `A Security Analyst released a risk assessment for your response: ${record}`,
      recordLevel: (record: string) => `Response requested: ${record}`,
    },
    "risk-owner": {
      named: null,
      partNamed: (record: string) => `A Security Analyst asked for your response as a risk owner: ${record}`,
      recordLevel: (record: string) => `Response requested: ${record}`,
    },
  },
  "response-submitted": {
    "security-analyst": {
      named: (actor: string, record: string, facts: NotificationFacts) => `${actor} submitted a response to round ${roundOf(facts)}: ${record}`,
      partNamed: (record: string, _requestStatus: string, facts: NotificationFacts) => `A participant submitted a response to round ${roundOf(facts)}: ${record}`,
      recordLevel: (record: string) => `Response submitted: ${record}`,
    },
  },
  /* Phase 17.1 (17.1-UI-SPEC §10): the acceptance kinds. A decider's sentence never names the analyst (UI-D20). */
  "acceptance-requested": {
    requestor: ACCEPTANCE_REQUESTED_SENTENCES,
    "risk-owner": ACCEPTANCE_REQUESTED_SENTENCES,
    "executive-approver": ACCEPTANCE_REQUESTED_SENTENCES,
  },
  "decision-voided": {
    requestor: DECISION_VOIDED_SENTENCES,
    "risk-owner": DECISION_VOIDED_SENTENCES,
    "executive-approver": DECISION_VOIDED_SENTENCES,
  },
  /* The owner who acted, and whether their act waits on an approval (High) or a decision (Critical). */
  "executive-approval-requested": {
    "executive-approver": {
      named: (actor: string, record: string, _facts: NotificationFacts, decision: DecisionContext) => {
        if (decision?.requested === "approval") return `${actor} recorded a decision for your approval: ${record}`;
        if (decision?.requested === "decision") return `${actor} proposed a decision for you to decide: ${record}`;
        return null;
      },
      partNamed: (record: string, _requestStatus: string, _facts: NotificationFacts, decision: DecisionContext) => (decision?.requested === "approval" || decision?.requested === "decision"
        ? `A risk owner asked for your ${decision.requested} as executive approver: ${record}`
        : null),
      recordLevel: (record: string) => `Executive approval requested: ${record}`,
    },
  },
  "decision-recorded": {
    "security-analyst": {
      named: (actor: string, record: string, facts: NotificationFacts) =>
        `${actor} recorded ${counted(countOf(facts, "actCount"), "decision")}${allDecidedClause(facts)}: ${record}`,
      partNamed: (record: string, _requestStatus: string, facts: NotificationFacts, decision: DecisionContext) => {
        const decider = decision?.deciderPart === "risk-owner" ? "A risk owner" : decision?.deciderPart === "executive-approver" ? "An executive approver" : null;
        return decider === null ? null : `${decider} recorded ${counted(countOf(facts, "actCount"), "decision")}${allDecidedClause(facts)}: ${record}`;
      },
      recordLevel: (record: string) => `Decisions recorded: ${record}`,
    },
  },
  "acceptance-round-recalled": {
    requestor: ROUND_RECALLED_SENTENCES,
    "risk-owner": ROUND_RECALLED_SENTENCES,
    "executive-approver": ROUND_RECALLED_SENTENCES,
  },
  "peer-approval-requested": {
    "security-analyst": {
      named: (actor: string, record: string) => `${actor} asked you to approve a risk assessment: ${record}`,
      partNamed: (record: string) => `A Security Analyst asked you to approve a risk assessment: ${record}`,
      recordLevel: (record: string) => `Peer approval requested: ${record}`,
    },
  },
  "peer-approval-given": {
    "security-analyst": {
      named: (actor: string, record: string) => `${actor} approved a risk assessment as the second Security Analyst: ${record}`,
      partNamed: (record: string) => `A second Security Analyst approved a risk assessment: ${record}`,
      recordLevel: (record: string) => `Peer approval given: ${record}`,
    },
  },
  /* Phase 17.2 (17.2-UI-SPEC §10): the named raise needs the point's target, so without it the part-named form reads. */
  "contest-point-raised": {
    "security-analyst": {
      named: (actor: string, record: string, facts: NotificationFacts, _decision: DecisionContext, contest: ContestContext) =>
        (contest?.targetLabel ? `${actor} raised contest point ${pointOf(facts)} on ${contest.targetLabel}: ${record}` : null),
      partNamed: (record: string) => `A participant raised a contest point: ${record}`,
      recordLevel: (record: string) => `Contest point raised: ${record}`,
    },
  },
  "contest-point-answered": {
    requestor: CONTEST_ANSWERED_SENTENCES,
    "risk-owner": CONTEST_ANSWERED_SENTENCES,
    "executive-approver": CONTEST_ANSWERED_SENTENCES,
  },
  "contest-point-replied": {
    requestor: CONTEST_REPLIED_PARTICIPANT_SENTENCES,
    "security-analyst": CONTEST_REPLIED_ANALYST_SENTENCES,
    "risk-owner": CONTEST_REPLIED_PARTICIPANT_SENTENCES,
    "executive-approver": CONTEST_REPLIED_PARTICIPANT_SENTENCES,
  },
  "assessment-returned": {
    requestor: ASSESSMENT_RETURNED_SENTENCES,
    "security-analyst": ASSESSMENT_RETURNED_SENTENCES,
    "risk-owner": ASSESSMENT_RETURNED_SENTENCES,
    "executive-approver": ASSESSMENT_RETURNED_SENTENCES,
  },
  /* Phase 20 (20-UI-SPEC §13). */
  "treatment-due-soon": { "treatment-owner": TREATMENT_DUE_SOON_SENTENCES },
  "treatment-overdue": { "treatment-owner": TREATMENT_OVERDUE_SENTENCES },
  "treatment-overdue-escalated": { "security-analyst": ESCALATED_SENTENCES, "risk-owner": ESCALATED_SENTENCES },
  "decision-waiting": { "risk-owner": DECISION_WAITING_SENTENCES, "executive-approver": DECISION_WAITING_SENTENCES },
  "decision-review-due": { "risk-owner": DECISION_REVIEW_DUE_SENTENCES, "executive-approver": DECISION_REVIEW_DUE_SENTENCES },
  "assessment-review-due": { "security-analyst": ASSESSMENT_REVIEW_DUE_SENTENCES },
  "treatment-assigned": { "treatment-owner": TREATMENT_ASSIGNED_SENTENCES },
  "decision-review-not-confirmed": { "security-analyst": NOT_CONFIRMED_SENTENCES },
} as const satisfies Record<NotificationKind, Partial<Record<NotificationPart, SentenceForms>>>;

type DestinationIds = {
  requestId: string;
  /** Phase 20 (D-25): the risk a risk-subject kind names, or null. */
  riskId: string | null;
  questionnaireId: string | null;
  assessmentId: string | null;
  noteDocumentId: string | null;
  /** Phase 17.2: the contest point a contest kind's envelope names, or null when the envelope cannot be read. */
  pointNumber: number | null;
  /** Whether the recipient holds the notification list through the human Security Analyst role (decision 10). */
  recipientIsHumanAnalyst: boolean;
};
type DestinationBuilder = (ids: DestinationIds) => string;

/** What the reader knows of the recipient beyond the row: only the analyst-participant exception reads it. */
export type NotificationProjectionOptions = { recipientIsHumanAnalyst?: boolean };

const encode = encodeURIComponent;

/* The record's page for each part; a subject the row does not carry falls back to its request's page (fail safe). */
const requestorRequestPage = ({ requestId }: DestinationIds) => `/app/requests/${encode(requestId)}`;
const analystRequestPage = ({ requestId }: DestinationIds) => `/app/review/requests/${encode(requestId)}`;
const atNote = (path: string, { noteDocumentId }: DestinationIds) => (noteDocumentId === null ? path : `${path}#note-${encode(noteDocumentId)}`);

/* The released assessment's participant page, read by the Requestor and every current owner alike. */
const participantAssessmentPage = (ids: DestinationIds) => (ids.assessmentId === null ? requestorRequestPage(ids) : `/app/assessments/${encode(ids.assessmentId)}`);

/*
 * Phase 17 (17-UI-SPEC §12): a response request opens the participant page at the response. The one recorded
 * exception to D-08 and D-17 (decision 10, docs/contract-gaps/phase-19.1-notifications.md "Phase 17 amendment"): for a
 * recipient who is a human Security Analyst it opens the analyst page there, because an analyst who takes part responds
 * from it (Phase 17 D-27, D-37). A row without its assessment falls back to the request page that recipient reads.
 */
/** An assessment page at `anchor`, the analyst page for a human Security Analyst (decisions 10 and 11). */
const participantAnchor = (anchor: "your-response" | "your-decisions") => (ids: DestinationIds) => {
  if (ids.assessmentId === null) return ids.recipientIsHumanAnalyst ? analystRequestPage(ids) : requestorRequestPage(ids);
  const page = ids.recipientIsHumanAnalyst ? "/app/review/assessments" : "/app/assessments";
  return `${page}/${encode(ids.assessmentId)}#${anchor}`;
};
const yourResponse = participantAnchor("your-response");

/*
 * Phase 17.1 (17.1-UI-SPEC §10): a decider's request opens the participant page at their decisions. The second recorded
 * exception to D-08 and D-17 (decision 11, the Phase 19.1 record's Phase 17.1 amendment, extending decision 10): for a
 * recipient who is a human Security Analyst it opens the analyst page there, the analyst-participant panel (17.1-15).
 */
const yourDecisions = participantAnchor("your-decisions");

/* The analyst page at one of its acceptance anchors; a row without its assessment opens the analyst's request page. */
const analystAssessmentAt = (anchor: "acceptance-round" | "peer-approval" | "review-and-submit") => (ids: DestinationIds) =>
  (ids.assessmentId === null ? analystRequestPage(ids) : `/app/review/assessments/${encode(ids.assessmentId)}#${anchor}`);

/*
 * Phase 17.2 (17.2-UI-SPEC §10; D-18): a contest point on the participant or the analyst page (`#point-{k}`), or the
 * page itself when the envelope cannot be read; a row without its assessment opens the part's request page.
 */
const pointOn = (page: "participant" | "analyst") => (ids: DestinationIds) => {
  if (ids.assessmentId === null) return page === "analyst" ? analystRequestPage(ids) : requestorRequestPage(ids);
  const path = `${page === "analyst" ? "/app/review/assessments" : "/app/assessments"}/${encode(ids.assessmentId)}`;
  return ids.pointNumber === null ? path : `${path}#point-${ids.pointNumber}`;
};
const analystPoint = pointOn("analyst");

/*
 * The third recorded exception to D-08 and D-17 (2026-12-14, extending decisions 10 and 11): these kinds are told before
 * release, when the participant page reads as missing to a human Security Analyst, who takes part on the analyst page.
 */
const asTakingPart = (participant: DestinationBuilder, analyst: DestinationBuilder): DestinationBuilder =>
  (ids) => (ids.recipientIsHumanAnalyst ? analyst : participant)(ids);
const participantPoint = asTakingPart(pointOn("participant"), analystPoint);

/*
 * Phase 20 (D-25; 20-UI-SPEC §13): a part holder's risk opens their owner page, an analyst's the register's risk detail,
 * each at the section the kind is about; a row without its risk opens the part's request page.
 */
const ownerRiskAt = (anchor: "treatment" | "decision-review") => (ids: DestinationIds) =>
  (ids.riskId === null ? requestorRequestPage(ids) : `/app/my-risks/${encode(ids.riskId)}#${anchor}`);
const registerRiskAt = (anchor: "treatment" | "decision-review") => (ids: DestinationIds) =>
  (ids.riskId === null ? analystRequestPage(ids) : `/app/risks/${encode(ids.riskId)}#${anchor}`);
const analystAssessmentPage = (ids: DestinationIds) =>
  (ids.assessmentId === null ? analystRequestPage(ids) : `/app/review/assessments/${encode(ids.assessmentId)}`);

/* Phase 17.2: a returned assessment opens the participant page at the acceptance round. */
const participantAcceptanceRound = asTakingPart(
  (ids) => (ids.assessmentId === null ? requestorRequestPage(ids) : `/app/assessments/${encode(ids.assessmentId)}#acceptance-round`),
  analystAssessmentAt("acceptance-round"),
);
/* Phase 17.1: a recalled round opens the assessment itself. */
const recalledAssessment = asTakingPart(participantAssessmentPage, analystAssessmentPage);

/* D-17: the page the recipient's part opens, per kind; `satisfies` keeps every kind linked. */
const DESTINATIONS = {
  "request-assigned": {
    "security-analyst": analystRequestPage,
  },
  "questionnaire-released": {
    requestor: (ids: DestinationIds) => (ids.questionnaireId === null ? requestorRequestPage(ids) : `/app/questionnaires/${encode(ids.questionnaireId)}`),
  },
  "questionnaire-submitted": {
    "security-analyst": (ids: DestinationIds) => (ids.questionnaireId === null ? analystRequestPage(ids) : `/app/review/questionnaires/${encode(ids.questionnaireId)}`),
  },
  "assessment-released": {
    requestor: participantAssessmentPage,
    /* Phase 17 (D-57): the same participant page as the Requestor's. */
    "risk-owner": participantAssessmentPage,
    /* Phase 17.1 (D-54): and as a named executive approver's. */
    "executive-approver": participantAssessmentPage,
  },
  "note-added": {
    requestor: (ids: DestinationIds) => atNote(requestorRequestPage(ids), ids),
    "security-analyst": (ids: DestinationIds) => atNote(analystRequestPage(ids), ids),
  },
  "response-requested": {
    requestor: yourResponse,
    "risk-owner": yourResponse,
  },
  /* The analyst page's participants, where the submitted responses are read (`#participants`, the analyst anchor). */
  "response-submitted": {
    "security-analyst": (ids: DestinationIds) => (ids.assessmentId === null ? analystRequestPage(ids) : `/app/review/assessments/${encode(ids.assessmentId)}#participants`),
  },
  /* Phase 17.1 (17.1-UI-SPEC §10): the decider kinds open the decisions; the recall the participant page itself. */
  "acceptance-requested": { requestor: yourDecisions, "risk-owner": yourDecisions, "executive-approver": yourDecisions },
  "decision-voided": { requestor: yourDecisions, "risk-owner": yourDecisions, "executive-approver": yourDecisions },
  "executive-approval-requested": { "executive-approver": yourDecisions },
  "decision-recorded": { "security-analyst": analystAssessmentAt("acceptance-round") },
  "acceptance-round-recalled": {
    requestor: recalledAssessment, "risk-owner": recalledAssessment, "executive-approver": recalledAssessment,
  },
  "peer-approval-requested": { "security-analyst": analystAssessmentAt("peer-approval") },
  "peer-approval-given": { "security-analyst": analystAssessmentAt("review-and-submit") },
  /* Phase 17.2 (17.2-UI-SPEC §10): the point on the part's page; a return the analyst's review or the participant's round. */
  "contest-point-raised": { "security-analyst": analystPoint },
  "contest-point-answered": { requestor: participantPoint, "risk-owner": participantPoint, "executive-approver": participantPoint },
  "contest-point-replied": {
    requestor: participantPoint, "security-analyst": analystPoint, "risk-owner": participantPoint, "executive-approver": participantPoint,
  },
  "assessment-returned": {
    requestor: participantAcceptanceRound,
    "security-analyst": analystAssessmentAt("review-and-submit"),
    "risk-owner": participantAcceptanceRound,
    "executive-approver": participantAcceptanceRound,
  },
  /* Phase 20 (D-25; 20-UI-SPEC §13). A decision waiting opens 17.1's decisions, as an acceptance request does. */
  "treatment-due-soon": { "treatment-owner": ownerRiskAt("treatment") },
  "treatment-overdue": { "treatment-owner": ownerRiskAt("treatment") },
  "treatment-overdue-escalated": { "security-analyst": registerRiskAt("treatment"), "risk-owner": ownerRiskAt("treatment") },
  "decision-waiting": { "risk-owner": yourDecisions, "executive-approver": yourDecisions },
  "decision-review-due": { "risk-owner": ownerRiskAt("decision-review"), "executive-approver": ownerRiskAt("decision-review") },
  "assessment-review-due": { "security-analyst": analystAssessmentPage },
  "treatment-assigned": { "treatment-owner": ownerRiskAt("treatment") },
  "decision-review-not-confirmed": { "security-analyst": registerRiskAt("decision-review") },
} as const satisfies Record<NotificationKind, Partial<Record<NotificationPart, DestinationBuilder>>>;

const SENTENCE_TABLE: ReadonlyMap<string, Partial<Record<NotificationPart, SentenceForms>>> = new Map(Object.entries(SENTENCES));
const DESTINATION_TABLE: ReadonlyMap<string, Partial<Record<NotificationPart, DestinationBuilder>>> = new Map(Object.entries(DESTINATIONS));

/** The kind's spec and the row's part when the registry holds both and the kind is told in that part; null otherwise. */
function resolveKindAndPart(row: Pick<NotificationRow, "kind" | "recipientPart">): { spec: NotificationKindSpec; part: NotificationPart } | null {
  const spec = notificationKindSpec(row.kind);
  if (spec === null) return null;
  const part = spec.parts.find((candidate) => candidate === row.recipientPart);
  return part === undefined ? null : { spec, part };
}

/**
 * The record the kind names: the questionnaire by its number and title, the assessment by its number and its request's
 * title, otherwise the request by its number and title. A subject the row does not carry falls back to the request.
 */
function notificationRecord(spec: NotificationKindSpec, row: NotificationRow): NotificationRecord {
  if (spec.subject === "questionnaire" && row.questionnaire !== null) {
    return { identifier: row.questionnaire.questionnaireNumber, name: row.questionnaire.title };
  }
  if (spec.subject === "assessment" && row.assessment !== null) {
    return { identifier: row.assessment.assessmentNumber, name: row.request.title };
  }
  // Phase 20 (20-UI-SPEC §13): a risk by its number and its request's title.
  if (spec.subject === "risk" && row.risk) {
    return { identifier: row.risk.riskNumber, name: row.request.title };
  }
  return { identifier: row.request.requestNumber, name: row.request.title };
}

function recordText(record: NotificationRecord): string {
  return `${record.identifier} · ${record.name}`;
}

function actorName(people: ReadonlyMap<string, Person>, facts: NotificationFacts): string | null {
  // Phase 20 (D-25): the escalation names the treatment owner its facts hold; a system kind otherwise names nobody.
  const named = "treatmentOwnerDocumentId" in facts ? facts.treatmentOwnerDocumentId : facts.actorDocumentId;
  if (typeof named !== "string") return null;
  const name = people.get(named)?.displayName.trim();
  return name ? name : null;
}

/**
 * The sentence the recipient reads, or null for a kind or part the registry does not hold. A person is named only
 * where the kind names the actor in the recipient's part and `people` resolves them; a failed envelope reads at the
 * record level.
 */
export function notificationSentence(row: NotificationRow, people: ReadonlyMap<string, Person>): string | null {
  const resolved = resolveKindAndPart(row);
  if (resolved === null) return null;
  const { spec, part } = resolved;
  const forms = SENTENCE_TABLE.get(spec.kind)?.[part];
  if (forms === undefined) return null;
  const record = recordText(notificationRecord(spec, row));
  const status = row.request.requestStatus;
  const facts = parseNotificationFacts(spec.kind, row.facts);
  if (facts === null) return forms.recordLevel(record, status);
  const decision = row.decision ?? null;
  const contest = row.contest ?? null;
  const name = spec.namesActor[part] && forms.named !== null ? actorName(people, facts) : null;
  const named = name !== null && forms.named !== null ? forms.named(name, record, facts, decision, contest) : null;
  return named ?? forms.partNamed(record, status, facts, decision, contest) ?? forms.recordLevel(record, status);
}

/**
 * The in-app path the recipient's part opens (D-17), with every id URI-encoded, or null for a kind or part the
 * registry does not hold. A note kind opens at the note `facts` names, and at the request when `facts` is null; a
 * contest point kind at the point `facts` names, and at the assessment page when `facts` is null (Phase 17.2). Only a
 * response request (decision 10), the three decider kinds (decision 11), and a recall, a contest point's answer or
 * reply and a return (2026-12-14) read `options.recipientIsHumanAnalyst`; absent, it is false.
 */
export function notificationDestination(row: NotificationRow, facts: NotificationFacts | null, options: NotificationProjectionOptions = {}): string | null {
  const resolved = resolveKindAndPart(row);
  if (resolved === null) return null;
  const { spec, part } = resolved;
  const build = DESTINATION_TABLE.get(spec.kind)?.[part];
  if (build === undefined) return null;
  const noteDocumentId = spec.usesNoteAnchor && facts !== null && "noteDocumentId" in facts ? facts.noteDocumentId : null;
  const pointNumber = facts !== null && "pointNumber" in facts ? facts.pointNumber : null;
  return build({
    requestId: row.request.documentId,
    riskId: row.risk?.documentId ?? null,
    questionnaireId: row.questionnaire?.documentId ?? null,
    assessmentId: row.assessment?.documentId ?? null,
    noteDocumentId,
    pointNumber,
    recipientIsHumanAnalyst: options.recipientIsHumanAnalyst === true,
  });
}

/** The notification as its recipient reads it, or null for a kind or part the registry does not hold. */
export function projectNotification(row: NotificationRow, people: ReadonlyMap<string, Person>, options: NotificationProjectionOptions = {}): NotificationView | null {
  const resolved = resolveKindAndPart(row);
  if (resolved === null) return null;
  const { spec } = resolved;
  const facts = parseNotificationFacts(spec.kind, row.facts);
  const sentence = notificationSentence(row, people);
  const destination = notificationDestination(row, facts, options);
  if (sentence === null || destination === null) return null;
  const record = notificationRecord(spec, row);
  return {
    documentId: row.documentId,
    kind: spec.kind,
    notifiedAt: row.notifiedAt.toISOString(),
    readAt: row.readAt === null ? null : row.readAt.toISOString(),
    sentence,
    recordNumber: record.identifier,
    recordTitle: record.name,
    destination,
  };
}
