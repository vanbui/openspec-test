import { isEligiblePerson } from "../../../csrm/people/eligible-person";
import { isRegisteredSourceServiceUser } from "../../../iam/identity/source-principal";
import { participantsOf, participationFactsFrom } from "../../csrm-assessment/services/assessment-participation";
import { isReleasedAssessment, withParticipationFacts } from "../../csrm-assessment/services/released-assessment-read";
import { buildNotificationFacts, NotificationFactsError } from "../notification-facts";
import {
  NOTIFICATION_UID,
  isNotificationPart,
  notificationKindSpec,
  type NotificationKind,
  type NotificationKindSpec,
  type NotificationPart,
} from "../notification-kinds";

/*
 * Phase 19.1 (D-05 to D-08, G-1; docs/contract-gaps/phase-19.1-notifications.md "Recipients and Exclusions"): the one
 * writer of notifications. The workflow that performs an event calls `notify` inside that event's own transaction, so
 * the notification exists exactly when its event does: the write goes through the Document Service, which joins the
 * open transaction, and a failure here fails the event.
 *
 * It tells each eligible recipient once, in the part the kind's recipient rule names (the first part given, when an event
 * names a person twice), and nobody else: never the person
 * who acted, never an inactive user, never the Security Analyst Agent or any registered source service identity (the
 * existing `isEligiblePerson`, unchanged, with `registeredSourceService` loaded per candidate), and nobody for "the
 * assigned analyst" while the request is unassigned. It never takes `withRequestLock`: it runs inside whichever lock
 * the event already holds. AI runs and jobs never call it (D-06).
 *
 * It takes documentIds only; numeric row ids never cross this module's boundary.
 */

const REQUEST_UID = "api::csrm-assessment-request.csrm-assessment-request";
const ASSESSMENT_UID = "api::csrm-assessment.csrm-assessment";
const USER_UID = "api::idambox-user.idambox-user";

/** The bounds of every documentId an event carries, as the facts envelope stores them. */
const DOCUMENT_ID_MAX_LENGTH = 255;

type RecordValue = Record<string, unknown>;

type NotifyDocuments = {
  findOne: (params: unknown) => Promise<unknown>;
  findMany: (params: unknown) => Promise<unknown[]>;
  create: (params: unknown) => Promise<unknown>;
};

/** The parts of Strapi `notify` uses: the Document Service and the database's transaction context. */
export type NotifyStrapi = {
  documents: (uid: string) => NotifyDocuments;
  db: {
    inTransaction: () => boolean;
    transaction: <T>(work: (context: { trx: unknown }) => Promise<T>) => Promise<T>;
    queryBuilder: (uid: string) => {
      select: (columns: string[]) => unknown;
      where: (where: RecordValue) => unknown;
      forUpdate: () => unknown;
      transacting: (transaction: unknown) => unknown;
      execute: <T>() => Promise<T>;
    };
  };
};

/** The parts a response round asks a participant in (Phase 17 D-57): the participation module's parts. */
export type NotificationParticipantPart = Extract<NotificationPart, "requestor" | "risk-owner">;

/** Phase 17.1 (D-54): the parts an acceptance round tells a decider or participant in. */
export type NotificationAcceptancePart = Extract<NotificationPart, "requestor" | "risk-owner" | "executive-approver">;

/** What happened, as the event's workflow knows it: every record by its documentId. */
export type NotificationEvent = {
  kind: NotificationKind;
  /** The IdamBox User who acted; never told. Phase 20 (D-25): null for a system kind, and only for one. */
  actorDocumentId: string | null;
  requestDocumentId: string;
  /** Phase 20 (D-25): the risk, for a kind whose subject is a risk. */
  riskDocumentId?: string;
  /** Phase 20 (D-25): for an `explicit` kind, each recipient and the part they are told in. */
  recipients?: ReadonlyArray<{ userDocumentId: string; part: NotificationPart }>;
  /** Phase 20 (D-25): the system and act kinds' values, each for the kind whose envelope holds it. */
  phase20?: {
    dueDate?: string; treatmentOwnerDocumentId?: string | null; daysWaiting?: number; reviewDate?: string;
    stage?: "lead" | "due" | "overdue"; subjectKind?: "acceptance" | "exception"; reviewerPart?: "risk-owner" | "executive-approver";
  };
  /** The questionnaire, for a kind whose subject is the questionnaire. */
  questionnaireDocumentId?: string;
  /** The assessment, for a kind whose subject is the assessment. */
  assessmentDocumentId?: string;
  /** The new assignee, for `request-assigned`. */
  assigneeDocumentId?: string;
  /** The note, for `note-added`: its documentId, its sequence on the request and the part its author wrote in. */
  note?: { documentId: string; sequence: number; authorPart: NotificationPart };
  /** Phase 17: the response round's number, for the response kinds (the `actor-round` envelope). */
  roundNumber?: number;
  /**
   * Phase 17 (D-57): each participant a response round asks, with the part they take, for `response-participants`. The
   * round's workflow names them from the participation module (participantsOf), never from a compare of its own.
   */
  participants?: ReadonlyArray<{ documentId: string; part: NotificationParticipantPart | NotificationAcceptancePart }>;
  /**
   * Phase 17.1 (D-12, D-54): the colleague the assigned analyst asked to approve the review, for
   * `peer-approval-requested` (the `peer-approver` rule). The asking workflow names them; nobody else is told.
   */
  peerApproverDocumentId?: string;
  /**
   * Phase 17.1 (D-54; 17.1-07): the risk's named executive approver, for `executive-approval-requested` (the
   * `executive-approver` rule). The round's workflow names them; nobody else is told.
   */
  executiveApproverDocumentId?: string;
  /**
   * Phase 17.1 (D-54): the acceptance kinds' values, each for the kind whose envelope holds it: the recipient's risk
   * count, voided and new counts, the decision the approver acts on, or (17.1-08) a batch's act count and whether every
   * risk is now decided. Each event names one recipient, so the counts are theirs.
   */
  acceptance?: { riskCount?: number; voidedCount?: number; newCount?: number; decisionId?: string; actCount?: number; allDecided?: boolean };
  /**
   * Phase 17.2 (D-17, D-18): the contest kinds' values, each for the kind whose envelope holds it: the point's number on
   * the assessment, the entry's sequence on the point, and an answer's outcome.
   */
  contest?: { pointNumber?: number; entrySequence?: number; answerOutcome?: "changed" | "kept" };
  /**
   * Phase 17.2 (D-17; F-W2): the point's raiser, in the first of their current parts in the order `risk-owner`,
   * `executive-approver`, `requestor`, for `contest-raiser` and `contest-thread`; null when the raiser no longer takes
   * part, so nobody is told in their place. The contest act reads it under its lock from the participation module.
   */
  contestRaiser?: { documentId: string; part: NotificationAcceptancePart } | null;
  /** Phase 17.2 (D-17): every analyst who answered the point, for `contest-thread`, each told in the analyst part. */
  contestAnswererDocumentIds?: readonly string[];
  /** When the event happened; stored as `notifiedAt`. */
  at: Date;
};

export class NotificationServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotificationServiceError";
  }
}

/** One person to tell, and the part to tell them in. */
type Candidate = { documentId: string; part: NotificationPart };

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDocumentId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= DOCUMENT_ID_MAX_LENGTH;
}

const PARTICIPANT_PARTS: ReadonlySet<string> = new Set<NotificationParticipantPart>(["requestor", "risk-owner"]);
/* Phase 17.1 (D-54): the acceptance rules' parts. */
const ACCEPTANCE_PARTS: ReadonlySet<string> = new Set<NotificationAcceptancePart>(["requestor", "risk-owner", "executive-approver"]);

function relationDocumentId(value: unknown): string | null {
  return isRecord(value) && isDocumentId(value.documentId) ? value.documentId : null;
}

/** Refuses an event that lacks a relation its kind needs, so a notification never points at nothing. */
function assertEvent(spec: NotificationKindSpec, event: NotificationEvent): void {
  // Phase 20 (D-25): a system kind has no actor; every other kind names who acted.
  if (spec.actor === "system" ? event.actorDocumentId !== null : !isDocumentId(event.actorDocumentId)) {
    throw new NotificationServiceError("CSRM notification actor is invalid.");
  }
  if (spec.subject === "risk" && !isDocumentId(event.riskDocumentId)) throw new NotificationServiceError("CSRM notification risk is missing.");
  if (spec.recipients === "explicit") {
    const recipients = event.recipients;
    if (!Array.isArray(recipients) || !recipients.every((entry) => isRecord(entry) && isDocumentId(entry.userDocumentId) && isNotificationPart(entry.part))) {
      throw new NotificationServiceError("CSRM notification recipients are invalid.");
    }
  }
  if (!isDocumentId(event.requestDocumentId)) throw new NotificationServiceError("CSRM notification request is invalid.");
  if (!(event.at instanceof Date) || Number.isNaN(event.at.getTime())) throw new NotificationServiceError("CSRM notification time is invalid.");
  for (const value of [event.questionnaireDocumentId, event.assessmentDocumentId, event.assigneeDocumentId, event.peerApproverDocumentId, event.executiveApproverDocumentId]) {
    if (value !== undefined && !isDocumentId(value)) throw new NotificationServiceError("CSRM notification record is invalid.");
  }
  if (spec.subject === "questionnaire" && event.questionnaireDocumentId === undefined) {
    throw new NotificationServiceError("CSRM notification questionnaire is missing.");
  }
  if (spec.subject === "assessment" && event.assessmentDocumentId === undefined) {
    throw new NotificationServiceError("CSRM notification assessment is missing.");
  }
  if (spec.recipients === "new-assignee" && event.assigneeDocumentId === undefined) {
    throw new NotificationServiceError("CSRM notification assignee is missing.");
  }
  if (spec.recipients === "peer-approver" && event.peerApproverDocumentId === undefined) {
    throw new NotificationServiceError("CSRM notification peer approver is missing.");
  }
  if (spec.recipients === "executive-approver" && event.executiveApproverDocumentId === undefined) {
    throw new NotificationServiceError("CSRM notification executive approver is missing.");
  }
  if (spec.recipients === "note-other-part" && (!isRecord(event.note) || !isNotificationPart(event.note.authorPart))) {
    throw new NotificationServiceError("CSRM notification note is missing.");
  }
  // Phase 17.2 (D-17; F-W2): the raiser, named or explicitly nobody, and the analysts who answered the point.
  if (spec.recipients === "contest-raiser" || spec.recipients === "contest-thread") {
    const raiser = event.contestRaiser;
    if (raiser === undefined) throw new NotificationServiceError("CSRM notification contest raiser is missing.");
    if (raiser !== null && (!isRecord(raiser) || !isDocumentId(raiser.documentId) || typeof raiser.part !== "string" || !ACCEPTANCE_PARTS.has(raiser.part))) {
      throw new NotificationServiceError("CSRM notification contest raiser is invalid.");
    }
  }
  if (spec.recipients === "contest-thread") {
    const answerers = event.contestAnswererDocumentIds;
    if (!Array.isArray(answerers) || !answerers.every(isDocumentId)) throw new NotificationServiceError("CSRM notification contest answerers are missing.");
  }
  // Phase 17 (D-57): the round's participants; Phase 17.1 (D-54): the acceptance round's, with the executive approver part;
  // Phase 17.2 (D-17): the participants a send back tells.
  const parts = spec.recipients === "response-participants" ? PARTICIPANT_PARTS
    : spec.recipients === "acceptance-participants" || spec.recipients === "voided-deciders" || spec.recipients === "returned-participants" ? ACCEPTANCE_PARTS : null;
  if (parts !== null) {
    const participants = event.participants;
    if (!Array.isArray(participants)) throw new NotificationServiceError("CSRM notification participants are missing.");
    for (const participant of participants) {
      if (!isRecord(participant) || !isDocumentId(participant.documentId) || typeof participant.part !== "string" || !parts.has(participant.part)) {
        throw new NotificationServiceError("CSRM notification participant is invalid.");
      }
    }
  }
}

function factsOf(spec: NotificationKindSpec, event: NotificationEvent) {
  try {
    return buildNotificationFacts(spec.kind, {
      actorDocumentId: event.actorDocumentId,
      ...(event.note === undefined ? {} : { note: { documentId: event.note.documentId, sequence: event.note.sequence } }),
      ...(event.roundNumber === undefined ? {} : { roundNumber: event.roundNumber }),
      ...(event.acceptance ?? {}),
      ...(event.contest ?? {}),
      ...(event.phase20 ?? {}),
    });
  } catch (error) {
    if (error instanceof NotificationFactsError) throw new NotificationServiceError(error.message);
    throw error;
  }
}

/** The request the event is about, with the relations the recipient rules read; the event fails without it. */
async function loadRequest(strapi: NotifyStrapi, requestDocumentId: string): Promise<RecordValue> {
  const request = await strapi.documents(REQUEST_UID).findOne({
    documentId: requestDocumentId,
    fields: ["documentId"],
    populate: { requestor: { fields: ["documentId"] } },
  });
  if (!isRecord(request)) throw new NotificationServiceError("CSRM notification request was not found.");
  return request;
}

/** D-08: the request's requestor, told in the `requestor` part even when that person is a Security Analyst. */
async function requestorOf(strapi: NotifyStrapi, event: NotificationEvent): Promise<Candidate[]> {
  const requestor = relationDocumentId((await loadRequest(strapi, event.requestDocumentId)).requestor);
  return requestor === null ? [] : [{ documentId: requestor, part: "requestor" }];
}

/**
 * Takes the request row lock in the event's transaction (the `lockAssessmentRequest` shape). On PostgreSQL a concurrent
 * reassignment then either committed before this read or waits for this event, so a submit never tells an assignee
 * that reassignment has just replaced (19.1-RESEARCH Pattern 2). Lock order: the runner already holds the request row,
 * then the questionnaire row (CR-101); this re-lock of the held request row is a no-op on PostgreSQL and orders nothing
 * new. Knex skips FOR UPDATE on SQLite, whose one connection serialises every transaction.
 */
async function lockRequestRow(strapi: NotifyStrapi, requestDocumentId: string): Promise<void> {
  // Inside notify's transaction this reuses it: Strapi nests a transaction call into the open one.
  await strapi.db.transaction(async ({ trx }) => {
    const query = strapi.db.queryBuilder(REQUEST_UID);
    query.select(["id"]);
    query.where({ documentId: requestDocumentId });
    query.forUpdate();
    query.transacting(trx);
    await query.execute<unknown>();
  });
}

/** The request's assigned analyst, read after the request row lock; null while the request is unassigned. */
async function assignedAnalystOf(strapi: NotifyStrapi, requestDocumentId: string): Promise<string | null> {
  await lockRequestRow(strapi, requestDocumentId);
  const request = await strapi.documents(REQUEST_UID).findOne({
    documentId: requestDocumentId,
    fields: ["documentId"],
    populate: { assignedAnalyst: { fields: ["documentId"] } },
  });
  if (!isRecord(request)) throw new NotificationServiceError("CSRM notification request was not found.");
  return relationDocumentId(request.assignedAnalyst);
}

/** D-08: the assigned analyst, told in the `security-analyst` part; nobody while unassigned (no fan-out, D-06). */
async function assignedAnalystCandidates(strapi: NotifyStrapi, event: NotificationEvent): Promise<Candidate[]> {
  const assignee = await assignedAnalystOf(strapi, event.requestDocumentId);
  return assignee === null ? [] : [{ documentId: assignee, part: "security-analyst" }];
}

/**
 * Phase 17 (D-57; 19.1 D-12): the release's recipients. Once the gate is open, every current participant, as the
 * participation module enumerates them (participantsOf: the Requestor first, then each current owner of a non-withdrawn
 * Risk), each told once: in the requestor part when they are the Requestor, in the risk-owner part otherwise. An
 * assessment never shared (legacy) tells the request's Requestor alone, as Phase 19.1 did. The assessment is read with
 * the record read's participation facts and no fields list, because the gate is a private attribute.
 */
async function releaseParticipantsOf(strapi: NotifyStrapi, event: NotificationEvent): Promise<Candidate[]> {
  const assessment = await strapi.documents(ASSESSMENT_UID).findOne({
    documentId: event.assessmentDocumentId,
    populate: withParticipationFacts(),
  });
  if (!isRecord(assessment)) throw new NotificationServiceError("CSRM notification assessment was not found.");
  const facts = participationFactsFrom(assessment, isReleasedAssessment);
  if (facts === null) throw new NotificationServiceError("CSRM notification assessment is invalid.");
  if (facts.sharedWithParticipantsAt === null) return requestorOf(strapi, event);
  // Phase 17.1 (D-18; 17.1-08): an executive approver who is neither is told in their own part.
  return participantsOf(facts).map((participant) => ({
    documentId: participant.personId,
    part: participant.parts.includes("requestor") ? "requestor" : participant.parts.includes("risk-owner") ? "risk-owner" : "executive-approver",
  }));
}

/** The people the kind's recipient rule names for this event, each with their part. */
async function recipientsOf(strapi: NotifyStrapi, spec: NotificationKindSpec, event: NotificationEvent): Promise<Candidate[]> {
  switch (spec.recipients) {
    case "new-assignee":
      // assertEvent has checked the assignee; the new assignee is told in the analyst part.
      return [{ documentId: event.assigneeDocumentId as string, part: "security-analyst" }];
    case "requestor":
      return requestorOf(strapi, event);
    case "assigned-analyst":
      return assignedAnalystCandidates(strapi, event);
    case "note-other-part":
      // D-11: the part opposite the note's author part.
      return event.note?.authorPart === "security-analyst" ? requestorOf(strapi, event) : assignedAnalystCandidates(strapi, event);
    case "response-participants":
    case "acceptance-participants":
    case "voided-deciders":
      // Phase 17 (D-57): the participants the round asks, in its order; Phase 17.1 (D-54): the acceptance round's deciders
      // and participants, as its workflow names them. assertEvent has checked each one.
      return (event.participants ?? []).map(({ documentId, part }) => ({ documentId, part }));
    case "executive-approver":
      // Phase 17.1 (D-54): the risk's named executive approver, in their part; assertEvent has checked them.
      return [{ documentId: event.executiveApproverDocumentId as string, part: "executive-approver" }];
    case "release-participants":
      return releaseParticipantsOf(strapi, event);
    case "peer-approver":
      // Phase 17.1 (D-54): the colleague asked, told in the analyst part; assertEvent has checked them.
      return [{ documentId: event.peerApproverDocumentId as string, part: "security-analyst" }];
    case "contest-raiser":
      // Phase 17.2 (D-17): the point's raiser in their part, or nobody when they no longer take part; assertEvent has checked them.
      return event.contestRaiser ? [{ documentId: event.contestRaiser.documentId, part: event.contestRaiser.part }] : [];
    case "contest-thread": {
      // Phase 17.2 (D-17): the raiser in their part, then the assigned analyst and every analyst who answered the point,
      // in the analyst part; notify drops the author and tells each person once.
      const raiser: Candidate[] = event.contestRaiser ? [{ documentId: event.contestRaiser.documentId, part: event.contestRaiser.part }] : [];
      const answerers: Candidate[] = (event.contestAnswererDocumentIds ?? []).map((documentId) => ({ documentId, part: "security-analyst" }));
      return [...raiser, ...await assignedAnalystCandidates(strapi, event), ...answerers];
    }
    case "explicit":
      // Phase 20 (D-25): the event names each recipient and their part; assertEvent has checked them.
      return (event.recipients ?? []).map(({ userDocumentId, part }) => ({ documentId: userDocumentId, part }));
    case "returned-participants":
      // Phase 17.2 (D-17): the assigned analyst in the analyst part, then every participant the send back names, in their
      // part; notify drops the sender. assertEvent has checked each participant.
      return [...await assignedAnalystCandidates(strapi, event), ...(event.participants ?? []).map(({ documentId, part }) => ({ documentId, part }))];
    default:
      throw new NotificationServiceError("CSRM notification recipient rule is unknown.");
  }
}

/**
 * D-07 and G-1: the existing eligible-person predicate, read now, in the event's transaction: an active IdamBox User who
 * holds no Security Analyst Agent role and is not a registered source service. `registeredSourceService` is loaded as
 * `loadEligibilityUser` loads it, because the predicate refuses a source service only when that flag is true.
 */
async function isEligibleRecipient(strapi: NotifyStrapi, documentId: string): Promise<boolean> {
  const registeredSourceService = await isRegisteredSourceServiceUser(strapi, documentId);
  const user = await strapi.documents(USER_UID).findOne({
    documentId,
    fields: ["documentId", "accountStatus"],
    populate: { roles: { fields: ["name"] } },
  });
  if (!isRecord(user) || user.documentId !== documentId) return false;
  return isEligiblePerson({
    registeredSourceService,
    accountStatus: user.accountStatus,
    roles: Array.isArray(user.roles) ? user.roles as ReadonlyArray<{ name?: unknown }> : null,
  });
}

/** Phase 20 (D-25): one created notification, by its recipient. */
export type NotifiedRecipient = { recipientDocumentId: string; notificationId: string };

/**
 * Writes one notification per eligible recipient of `event` inside the caller's transaction and returns each one it
 * wrote, by recipient (Phase 20 D-25; a caller that only counts reads `.length`). Throws NotificationServiceError outside a transaction, for an unknown kind, and for an event missing a
 * relation its kind needs; any write failure propagates, so the event's transaction fails with it.
 */
export async function notify(strapi: NotifyStrapi, event: NotificationEvent): Promise<NotifiedRecipient[]> {
  if (!strapi.db.inTransaction()) {
    throw new NotificationServiceError("A notification is written only inside its event's transaction.");
  }
  const spec = notificationKindSpec(event?.kind);
  if (spec === null) throw new NotificationServiceError("CSRM notification kind is unknown.");
  assertEvent(spec, event);
  const facts = factsOf(spec, event);
  const candidates = await recipientsOf(strapi, spec, event);
  const told = new Set<string>();
  const written: NotifiedRecipient[] = [];
  for (const candidate of candidates) {
    // Never the person who acted, and one notification per person per event.
    if (candidate.documentId === event.actorDocumentId || told.has(candidate.documentId)) continue;
    if (!spec.parts.includes(candidate.part)) throw new NotificationServiceError("CSRM notification part is not told for this kind.");
    told.add(candidate.documentId);
    if (!(await isEligibleRecipient(strapi, candidate.documentId))) continue;
    const created = await strapi.documents(NOTIFICATION_UID).create({
      data: {
        recipient: candidate.documentId,
        recipientPart: candidate.part,
        kind: spec.kind,
        assessmentRequest: event.requestDocumentId,
        ...(event.questionnaireDocumentId === undefined ? {} : { questionnaire: event.questionnaireDocumentId }),
        ...(event.assessmentDocumentId === undefined ? {} : { assessment: event.assessmentDocumentId }),
        ...(event.riskDocumentId === undefined ? {} : { risk: event.riskDocumentId }),
        facts,
        notifiedAt: event.at.toISOString(),
      },
    });
    written.push({ recipientDocumentId: candidate.documentId, notificationId: relationDocumentId(created) ?? "" });
  }
  return written;
}
