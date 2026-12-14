import type { ConflictReason } from './conflict-reasons';

export type AiPolicyRefusalDetails = { requestClassification: string; ceiling: string | null };

/*
 * 12-UI-SPEC §11.1 and §11.3 (D-28, G-20): a generation the AI data policy refuses names the request's classification,
 * the approved limit and who sets it: 22-UI-SPEC §11.1 (UI-D16; ruling 27) points to the Admin's AI data policy in place
 * of 12's contact sentence. Without the policy's details the sentence keeps §11.1's words and leaves the values out
 * (WR-408, IN-303); it never borrows §11.2's sentence for a job that ran ("now classified", "nothing was sent"), which
 * is aiJobFailureCopy's.
 */
export function aiPolicyRefusalCopy(reason: ConflictReason, policy?: AiPolicyRefusalDetails): string | undefined {
  if (reason === 'AI_POLICY_NOT_CONFIGURED') return 'The AI provider hasn’t been approved for any information classification yet, so nothing can be sent to it. The Admin sets this limit in the AI data policy.';
  if (reason === 'AI_CLASSIFICATION_ABOVE_CEILING') return policy?.ceiling
    ? `This request’s information is classified ${policy.requestClassification}, above the ${policy.ceiling} limit the AI provider is approved for, so it can’t be sent to the AI. The Admin sets this limit in the AI data policy.`
    : 'This request’s information is classified above the limit the AI provider is approved for, so it can’t be sent to the AI. The Admin sets this limit in the AI data policy.';
  return undefined;
}

/*
 * What a refused workflow action tells the person who tried it (UI-SPEC §10.2 and §10.3, D-22).
 *
 * Each Server Action knows its operation, so it names its family and passes the served conflict reason;
 * one code can read differently per action. A reason the family does not list, or none, reads the
 * family's fallback, which says the action can't happen in the record's current state and never asks
 * for a reload. Only a real change by someone else asks the person to refresh the page or reload the
 * questions. The Requestor's families (A to D) say no more than the relationship state she is served.
 *
 * Plain and zod-free, so Server Actions and client components can share it.
 */

export type RefusalFamily =
  | 'requestRevert'
  | 'questionnaireRevert'
  | 'questionnaireSubmit'
  | 'questionnaireRelease'
  | 'returnToReview'
  | 'questionChange'
  | 'questionDelete'
  | 'questionnaireGeneration'
  | 'assessmentDraft'
  | 'requestAssignment'
  | 'requestNotes'
  | 'noteAiInput';

type FamilyCopy = {
  readonly reasons: Readonly<Partial<Record<ConflictReason, string>>>;
  readonly fallback: string;
};

/** §10.2 G; H reads the same sentences for the five codes the two families share. */
const questionChangeReasons = {
  DEFINITION_CONFLICT: 'Another change reached this questionnaire first, so this question couldn’t be saved where you placed it. Reload the questions, then save again.',
  QUESTIONNAIRE_RELEASED: 'This questionnaire has been released. Return it to analyst review before changing its questions.',
  ASSESSMENT_STARTED: 'An assessment already exists for this request, so its questions can no longer change.',
  REQUEST_NOT_ELIGIBLE: 'The request has moved on, so this questionnaire’s questions can no longer change.',
  QUESTION_REMOVED: 'This question has been removed. Reload the questions to see the current list.',
  HISTORY_UNAVAILABLE: 'This questionnaire’s change history can’t record more changes. Contact your administrator.',
  ANSWER_DATA_INVALID: 'A stored answer to this question is invalid, so the change can’t be saved. Contact your administrator.',
} as const satisfies Partial<Record<ConflictReason, string>>;

const refusalCopy: Readonly<Record<RefusalFamily, FamilyCopy>> = {
  /* A. Return request to draft (both actors). */
  requestRevert: {
    reasons: {
      REQUEST_NOT_SUBMITTED: 'Only a submitted request can return to draft, and this one is no longer submitted. Refresh the page to see where it is.',
      REQUEST_WORK_STARTED: 'Work on this request has started, so it can no longer return to draft.',
    },
    fallback: 'This request can’t return to draft in its current state.',
  },
  /* B. Return questionnaire to draft (both actors). */
  questionnaireRevert: {
    reasons: {
      ASSESSMENT_STARTED: 'Assessment work has started, so this questionnaire can no longer return to draft.',
      REQUEST_NOT_ELIGIBLE: 'The request has moved on, so this questionnaire can no longer return to draft.',
      QUESTIONNAIRE_NOT_SUBMITTED: 'Only a submitted questionnaire can return to draft, and this one isn’t submitted. Refresh the page to see where it is.',
    },
    fallback: 'This questionnaire can’t return to draft in its current state.',
  },
  /* D. Submit questionnaire (Requestor). */
  questionnaireSubmit: {
    reasons: {
      QUESTIONNAIRE_INCOMPLETE: 'Some required questions are unanswered. Answer them, then submit again.',
      QUESTIONNAIRE_ALREADY_SUBMITTED: 'This questionnaire has already been submitted.',
      /* 15-UI-SPEC §11.2 (UI-D25): a Security Analyst took the questionnaire back to update it; the answers are kept. */
      QUESTIONNAIRE_NOT_ANSWERABLE: 'A Security Analyst has taken this questionnaire back to update it, so it can’t be submitted now. Your answers are kept, and you can submit when it’s sent back to you.',
      QUESTIONNAIRE_HAS_NO_QUESTIONS: 'This questionnaire has no questions to answer.',
    },
    fallback: 'This questionnaire can’t be submitted in its current state.',
  },
  /* E. Release questionnaire (Security Analyst). */
  questionnaireRelease: {
    reasons: {
      QUESTIONNAIRE_RELEASED: 'This questionnaire has already been released.',
      REQUEST_NOT_ELIGIBLE: 'The request has moved on, so this questionnaire can’t be released.',
      ASSESSMENT_STARTED: 'An assessment already exists for this request, so the questionnaire can’t be released.',
      QUESTIONNAIRE_HAS_NO_QUESTIONS: 'Add at least one question before you release this questionnaire.',
      DEFINITION_INVALID: 'Some questions in this questionnaire are inconsistent, so it can’t be released. Contact your administrator.',
      HISTORY_UNAVAILABLE: 'This questionnaire’s change history can’t record more changes, so it can’t be released. Contact your administrator.',
      /* 15-UI-SPEC §13: a release that raced an open AI proposal; the dialog adds `Go to AI proposals`. */
      AI_PROPOSALS_OPEN: 'This questionnaire has open AI proposals. Decide them before you release it.',
    },
    fallback: 'This questionnaire can’t be released in its current state.',
  },
  /* F. Return to analyst review (Security Analyst). */
  returnToReview: {
    reasons: {
      ALREADY_IN_ANALYST_REVIEW: 'This questionnaire is already in analyst review. Refresh the page to see it.',
      ASSESSMENT_STARTED: 'An assessment already exists for this request, so the questionnaire can no longer return to analyst review.',
      REQUEST_NOT_ELIGIBLE: 'The request has moved on, so this questionnaire can no longer return to analyst review.',
      HISTORY_UNAVAILABLE: 'This questionnaire’s change history can’t record more changes, so it can’t return to analyst review. Contact your administrator.',
    },
    fallback: 'This questionnaire can’t return to analyst review in its current state.',
  },
  /* G. Add or edit a question (Security Analyst). */
  questionChange: {
    reasons: questionChangeReasons,
    fallback: 'This question can’t be saved in the questionnaire’s current state.',
  },
  /* H. Delete a question (Security Analyst). */
  questionDelete: {
    reasons: {
      QUESTION_HAS_DEPENDENTS: 'Another question is shown only after this one is answered. Change or remove that question first.',
      LAST_ACTIVE_QUESTION: 'A questionnaire needs at least one question, so its last question can’t be removed.',
      QUESTION_REMOVED: 'This question has already been removed. Reload the page to see the current list.',
      QUESTIONNAIRE_RELEASED: questionChangeReasons.QUESTIONNAIRE_RELEASED,
      ASSESSMENT_STARTED: questionChangeReasons.ASSESSMENT_STARTED,
      REQUEST_NOT_ELIGIBLE: questionChangeReasons.REQUEST_NOT_ELIGIBLE,
      HISTORY_UNAVAILABLE: questionChangeReasons.HISTORY_UNAVAILABLE,
      ANSWER_DATA_INVALID: questionChangeReasons.ANSWER_DATA_INVALID,
    },
    fallback: 'This question can’t be removed in the questionnaire’s current state.',
  },
  /* I. Generate or replace a questionnaire (Security Analyst). */
  questionnaireGeneration: {
    reasons: {
      AI_CLASSIFICATION_ABOVE_CEILING: aiPolicyRefusalCopy('AI_CLASSIFICATION_ABOVE_CEILING'),
      AI_POLICY_NOT_CONFIGURED: aiPolicyRefusalCopy('AI_POLICY_NOT_CONFIGURED'),
      REQUEST_NOT_ELIGIBLE: 'A questionnaire can be generated only while the request is submitted, and this request has moved on.',
      QUESTIONNAIRE_RELEASED: 'This questionnaire has been released to the Requestor, so it can’t be replaced. Return it to analyst review first.',
      /* 15-UI-SPEC §13 and §8.3 (D-09, D-12): the narrowed Replace, and an instruction on a request the analyst raised. */
      AI_PROPOSALS_OPEN: 'This questionnaire has open AI proposals, so it can’t be replaced. Decide them first.',
      QUESTIONNAIRE_HAS_ANALYST_CHANGES: 'Analysts have changed this questionnaire since it was generated, so replacing it would discard their work. Use AI proposals to change it instead.',
      QUESTIONNAIRE_ANSWERED: 'The Requestor has answered this questionnaire, so it can’t be replaced. Ask the AI for follow-up questions instead.',
      OWN_REQUEST: 'A Security Analyst can’t give the AI an instruction on a request they raised. Generate without one, or ask another Security Analyst.',
    },
    fallback: 'A questionnaire can’t be generated for this request in its current state.',
  },
  /*
   * Generate an assessment draft (Security Analyst; the draft card's error alert). Not a §10.2 family (WR-205): its
   * sentences are the card's own precondition (§12.2) and §10.2 E and F's wording for an assessment that already
   * exists, and its fallback follows §10.2's pattern; it never says the assessment changed (D-22). Beside the policy and
   * proposal reasons, 22-14 serves four closed reasons on generate assessment's and retry's 409s (10 W-1's remainder;
   * 22-UI-SPEC pilot amendment 4): QUESTIONNAIRE_NOT_SUBMITTED, ASSESSMENT_STARTED, REQUEST_NOT_ELIGIBLE and
   * ASSESSMENT_DRAFT_IN_PROGRESS, each read with Refresh page (assessmentDraftRefusalRefreshes). A refusal with none reads
   * the fallback.
   */
  assessmentDraft: {
    reasons: {
      AI_CLASSIFICATION_ABOVE_CEILING: aiPolicyRefusalCopy('AI_CLASSIFICATION_ABOVE_CEILING'),
      AI_POLICY_NOT_CONFIGURED: aiPolicyRefusalCopy('AI_POLICY_NOT_CONFIGURED'),
      QUESTIONNAIRE_NOT_SUBMITTED: 'Draft generation can begin only after the linked questionnaire is submitted.',
      ASSESSMENT_STARTED: 'An assessment already exists for this request, so a draft can’t be generated.',
      /* The family's fallback, then 13 K's refresh sentence (pilot amendment 4). */
      REQUEST_NOT_ELIGIBLE: 'An assessment draft can’t be generated for this questionnaire in its current state. Refresh the page to see where it is.',
      /* AA4's running sentence (pilot amendment 4). */
      ASSESSMENT_DRAFT_IN_PROGRESS: 'A generation is running for this request. Wait for it to finish or fail.',
      /* 15-UI-SPEC §13 and §8.2 (D-08): the card adds the link to the open proposals. */
      AI_PROPOSALS_OPEN: 'The questionnaire has open AI proposals. Decide them before you generate the draft.',
    },
    fallback: 'An assessment draft can’t be generated for this questionnaire in its current state.',
  },
  /*
   * K. Change who holds a request (Security Analyst; 13-UI-SPEC §7.4). The sentences that name nobody; the two that
   * name someone (ASSIGNMENT_CHANGED, ASSIGNEE_NOT_ELIGIBLE) are assignmentRefusal's, below.
   */
  requestAssignment: {
    reasons: {
      OWN_REQUEST: 'A Security Analyst can’t pick up or assign a request they raised. Another Security Analyst picks it up.',
      REQUEST_NOT_SUBMITTED: 'This request is a draft now, so its assignment can’t change. Refresh the page to see where it is.',
      ASSIGNMENT_REQUIRED: 'A released request keeps an assigned Security Analyst. Reassign it instead.',
    },
    fallback: 'This request’s assignment can’t change in its current state.',
  },
  /*
   * L. Add a note (Requestor and Security Analyst; 13-UI-SPEC §9.5). NOTES_CLOSED keeps the unsent text below the
   * closed-window line (§9.4); NOTES_LIMIT_REACHED is a field error that keeps the text in the composer. Any other
   * refusal reads §9.5's 403 sentence; noteRefusal adds the status sentences.
   */
  requestNotes: {
    reasons: {
      NOTES_CLOSED: 'Notes are closed on this request now, so your note wasn’t added. Your text is kept below.',
      NOTES_LIMIT_REACHED: 'This request has reached its limit of 500 notes, so your note wasn’t added.',
    },
    fallback: 'You can’t add notes to this request.',
  },
  /*
   * M. Mark a note as changing the AI inputs (Security Analyst; 13-UI-SPEC §10.4). OWN_REQUEST names its rule; every
   * other 409 (NOTES_CLOSED, HISTORY_UNAVAILABLE or one the family does not list) reads the blocked fallback, and
   * noteAiInputRefusal adds the status sentences.
   */
  noteAiInput: {
    reasons: {
      OWN_REQUEST: 'A Security Analyst can’t change the AI inputs of a request they raised.',
    },
    fallback: 'This note’s mark can’t change now. Refresh the page.',
  },
};

/** The family's sentence for a served reason, or the family's fallback for none or one it does not list. */
export function refusalMessage(family: RefusalFamily, reason?: ConflictReason): string {
  const copy = refusalCopy[family];
  return (reason === undefined ? undefined : copy.reasons[reason]) ?? copy.fallback;
}

/* 22-UI-SPEC pilot amendment 4: the draft card's refusals that offer Refresh page, exactly the four 22-14 serves. */
const assessmentDraftRefreshReasons: ReadonlySet<ConflictReason> = new Set(['QUESTIONNAIRE_NOT_SUBMITTED', 'ASSESSMENT_STARTED', 'REQUEST_NOT_ELIGIBLE', 'ASSESSMENT_DRAFT_IN_PROGRESS']);

/** Whether a refused draft generation or retry offers Refresh page beside its sentence. */
export function assessmentDraftRefusalRefreshes(reason?: ConflictReason): boolean {
  return reason !== undefined && assessmentDraftRefreshReasons.has(reason);
}

/*
 * 22-UI-SPEC §12 AA4 (G-20; D-22): a refused start without AI, read from its served reason and status. Blocked refusals
 * close the confirmation and stay in the card, with Refresh page where AA4 offers it; a retryable one stays in the
 * confirmation. MANUAL_START_NOT_AVAILABLE reads by why (the served `because`); generation's own lifecycle refusals read
 * the generation families' sentences, with Refresh page. REQUEST_UNASSIGNED's Pick up is 13's control on the page.
 */
export type ManualStartRecordKind = 'questionnaire' | 'assessmentDraft';
export type ManualStartUnavailableBecause = 'record-exists' | 'job-running' | 'generation-allowed';
export type ManualStartRefusal = { message: string; kind: 'blocked' | 'retryable'; refresh: boolean };

const manualStartWords: Readonly<Record<ManualStartRecordKind, { generate: string; record: string; family: RefusalFamily; missing: string }>> = {
  questionnaire: { generate: 'Generate questionnaire', record: 'questionnaire', family: 'questionnaireGeneration', missing: 'This request is no longer available.' },
  assessmentDraft: { generate: 'Generate assessment draft', record: 'draft', family: 'assessmentDraft', missing: 'This questionnaire is no longer available.' },
};
const manualStartLifecycleReasons: ReadonlySet<ConflictReason> = new Set(['QUESTIONNAIRE_NOT_SUBMITTED', 'ASSESSMENT_STARTED', 'REQUEST_NOT_ELIGIBLE']);

export function manualStartRefusal(
  record: ManualStartRecordKind,
  failure: { status?: number; reason?: ConflictReason; because?: ManualStartUnavailableBecause },
  facts: { assigneeName?: string | null } = {},
): ManualStartRefusal {
  const words = manualStartWords[record];
  const blocked = (message: string, refresh = false): ManualStartRefusal => ({ message, kind: 'blocked', refresh });
  const { status, reason, because } = failure;
  if (reason === 'MANUAL_START_NOT_AVAILABLE') {
    if (because === 'generation-allowed') return blocked(`AI generation is available for this request, so start it with ${words.generate}.`, true);
    if (because === 'job-running') return blocked('A generation is running for this request. Wait for it to finish or fail.', true);
    if (because === 'record-exists') return blocked(`A ${words.record} already exists for this request. Refresh the page to open it.`, true);
    return blocked('This can’t be started without AI in the request’s current state. Refresh the page to see where it is.', true);
  }
  if (reason === 'NOT_ASSIGNED_ANALYST') {
    const name = facts.assigneeName?.trim();
    return blocked(name ? `Only ${name}, the assigned Security Analyst, can start this without AI.` : 'Only the assigned Security Analyst can start this without AI.');
  }
  if (reason === 'REQUEST_UNASSIGNED') return blocked('Pick up this request first, then start it without AI.');
  if (reason === 'OWN_REQUEST') return blocked('You raised this request, so another Security Analyst starts it.');
  if (reason !== undefined && manualStartLifecycleReasons.has(reason)) return blocked(refusalMessage(words.family, reason), true);
  if (status === 403) return blocked('Only the assigned Security Analyst can start this without AI.');
  if (status === 404) return blocked(words.missing);
  if (status === 400 || status === 409) return blocked('This can’t be started without AI in the request’s current state. Refresh the page to see where it is.', true);
  return { message: 'We couldn’t start it without AI. Try again.', kind: 'retryable', refresh: false };
}

/** §10.3: a conflict on creating, editing or submitting a request, which is not a D-22 family. */
export const requestConflictMessage = 'This request can’t be saved in its current state.';

/*
 * 15-UI-SPEC §13: the Phase 15 additions to 10 §12.4 (a questionnaire job's failure) and to the draft job's failure, by
 * code; null leaves the card's own copy. Maps, so a served code can never reach an inherited property.
 */
const questionnaireJobFailures = new Map<string, string>([
  ['AI_PROPOSALS_OPEN', 'AI proposals were opened before the replacement finished, so the questionnaire wasn’t replaced.'],
  ['QUESTIONNAIRE_HAS_ANALYST_CHANGES', 'An analyst changed the questionnaire before the replacement finished, so it wasn’t replaced.'],
]);
const assessmentDraftJobFailures = new Map<string, string>([
  ['AI_PROPOSALS_OPEN', 'AI proposals were opened on the questionnaire before the draft finished, so no draft was made. Decide them, then generate the draft again.'],
]);

export function questionnaireJobFailureCopy(code: string | null | undefined): string | null {
  return code ? questionnaireJobFailures.get(code) ?? null : null;
}

export function assessmentDraftJobFailureCopy(code: string | null | undefined): string | null {
  return code ? assessmentDraftJobFailures.get(code) ?? null : null;
}

/**
 * Whether a failed answer save can succeed by trying again (§6.1). A blocked save stops autosave until the
 * page is refreshed; a retryable one tries again on the next change or on Retry save.
 */
export type AnswerSaveFailure = 'blocked' | 'retryable';

export type AnswerSaveRefusal = { message: string; failure: AnswerSaveFailure };

/** §10.2 C: some answers fail validation; the attention list (§5.3) names them. */
export const answerSaveAttentionMessage = 'Some answers need attention before they can be saved.';

/** §10.2 C. */
const answerSaveReasons: Readonly<Partial<Record<ConflictReason, string>>> = {
  /* 15-UI-SPEC §11.2 (UI-D25): the answers are kept on the page and in the session draft store (15-13). */
  QUESTIONNAIRE_NOT_ANSWERABLE: 'A Security Analyst has taken this questionnaire back to update it, so your latest answers weren’t saved. They’re kept on this page, and you can carry on when it’s sent back to you.',
  QUESTIONNAIRE_ALREADY_SUBMITTED: 'This questionnaire has already been submitted, so your latest answers weren’t saved. Refresh the page to see the submitted answers.',
  QUESTIONNAIRE_HAS_NO_QUESTIONS: 'This questionnaire has no questions to answer.',
};

/** The sentence and failure kind of a refused answer save, from its status and served reason (§10.2 C). */
export function answerSaveRefusal(status?: number, reason?: ConflictReason): AnswerSaveRefusal {
  if (status === 409) {
    return {
      message: (reason === undefined ? undefined : answerSaveReasons[reason]) ?? 'Your answers can’t be saved in this questionnaire’s current state.',
      failure: 'blocked',
    };
  }
  if (status === 403) {
    return { message: 'You can’t save answers to this questionnaire right now. Refresh the page to see its current state.', failure: 'blocked' };
  }
  if (status === 400) return { message: answerSaveAttentionMessage, failure: 'retryable' };
  /* The questionnaire is gone: trying the same save again cannot help (§10.3 keeps the sentence). */
  if (status === 404) return { message: 'This questionnaire is no longer available.', failure: 'blocked' };
  /* A network failure, a timeout or a 5xx: the next change or Retry save may succeed. */
  return { message: 'The questionnaire service is unavailable. Please try again later.', failure: 'retryable' };
}

/**
 * Whether a refused review decision can succeed by trying again (12-UI-SPEC §6.3): a blocked one offers
 * Refresh page, a retryable one Try again.
 */
export type AiDecisionRefusal = { text: string; kind: 'blocked' | 'retryable' };

/*
 * WR-103: every decision on an AI proposal, and every edit of an AI-proposed or confirmed field, is recorded in the
 * review history of the assessment's AI proposals in the same change. When that history can't take the record, the
 * change is refused and nothing is saved, so the sentence says what didn't happen and whom to contact.
 */
function aiReviewHistoryUnavailable(outcome: string): string {
  return `The review history of this assessment’s AI proposals can’t record more changes, so ${outcome}. Contact your administrator.`;
}

/*
 * Phase 17.1 (carried W-1; docs/contract-gaps/phase-17.1-review-and-peer-approval.md "The assessment-side reasons" and
 * "The sentences the existing reasons read on the save paths", approved): each closed reason the assessment save, Risk
 * create and Risk save serve reads its own sentence, verbatim. None holds a placeholder: the save passes the status and
 * the reason only. A later plan that first serves another save-path reason adds its sentence here.
 */
const assessmentEditReasons: Readonly<Partial<Record<ConflictReason, string>>> = {
  ASSESSMENT_CHANGED: 'This assessment changed. Reload and try again.',
  ASSESSMENT_RECORD_UNAVAILABLE: 'This assessment’s record can’t take changes, so your change wasn’t saved. An administrator needs to repair it.',
  ASSESSMENT_NOT_MUTABLE: 'This assessment can no longer be changed, so your change wasn’t saved. Refresh the page to see its current state.',
  RESPONSE_ROUND_OPEN: 'A response round is open, so the assessment can’t change until it’s closed.',
  /*
   * 17.1-07 (record 1's save-path sentence; new decision 18): the acceptance-round lock, first served on every content
   * save. The save carries no round number, so this is 17.1-UI-SPEC §12 V6's sentence without it.
   */
  ACCEPTANCE_ROUND_OPEN: 'An acceptance round is open, so the assessment can’t change until you recall it.',
  ACTOR_IS_RISK_OWNER: 'You’re a risk owner on this assessment, so another Security Analyst makes this change.',
  /* 17.1-06 (17.1-UI-SPEC §12 V2; decision 15): the guard's executive approver rule, first served on every content save. */
  ACTOR_IS_EXECUTIVE_APPROVER: 'You’re an executive approver on this assessment, so another Security Analyst makes this change.',
  OWNER_NOT_ELIGIBLE: 'That person can’t be named here. Choose someone else.',
  OWNER_IS_ASSIGNED_ANALYST: 'That person is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.',
  /* WR-103: the AI review history can't take the edit's record. */
  AI_RUN_RECORD_UNAVAILABLE: aiReviewHistoryUnavailable('your changes weren’t saved'),
  /*
   * 17.1-10 (17.1-UI-SPEC §12 V6; record 3, "The exception fields are the executive's"; new decision 18): the Risk
   * save's refusal of the exemption fields, which only release and close writes from the executive approver's decision.
   */
  DECISION_FIELD_NOT_WRITABLE: 'The exemption is recorded from the executive approver’s decision at release, so it can’t be set here.',
  /* 22-22 (§12 AA3): a Risk Type retired since the form loaded; the editor names it at the field (riskTypeRetiredMessage). */
  RISK_TYPE_RETIRED: 'Choose an active Risk Type.',
};

/**
 * The sentence for a refused assessment or Risk save, when the served reason has one of its own (WR-103; Phase 17.1
 * W-1); otherwise undefined, and the save keeps its own conflict sentence, which only a conflict naming no reason reads.
 */
export function assessmentEditRefusalMessage(reason?: ConflictReason): string | undefined {
  return reason === undefined ? undefined : assessmentEditReasons[reason];
}

/*
 * Phase 17.1 (17.1-10; carried W-1's release share; record 3's table; the pilot's ruling (g)): the release and close
 * refusals that read a sentence of their own, verbatim. RELEASE_NOT_CONFIRMED is record 3's approved new copy; the
 * request changed or lost reads record 1's save-path sentences; an assessment that can no longer change reads Phase
 * 10's locked-assessment sentence (10-UI-SPEC, the editor's read-only alert), not the save path's "your change wasn't
 * saved", which does not fit a release. RELEASE_NOT_READY, ACCEPTANCE_ROUND_CHANGED and DECISION_CHANGED read their V5
 * sentences once 17.1-14's round panel adds them; until then, as a conflict naming no reason, the release's own one.
 */
const releaseAndCloseReasons: Readonly<Partial<Record<ConflictReason, string>>> = {
  RELEASE_NOT_CONFIRMED: 'We couldn’t confirm the release and close. Refresh the page to see where the request stands.',
  ASSESSMENT_CHANGED: assessmentEditReasons.ASSESSMENT_CHANGED,
  ASSESSMENT_RECORD_UNAVAILABLE: assessmentEditReasons.ASSESSMENT_RECORD_UNAVAILABLE,
  ASSESSMENT_NOT_MUTABLE: 'This assessment can no longer be changed in its current state.',
};

/** The sentence for a refused release and close, when the served reason has one of its own; otherwise undefined. */
export function releaseAndCloseRefusalMessage(reason?: ConflictReason): string | undefined {
  return reason === undefined ? undefined : releaseAndCloseReasons[reason];
}

/** One active risk a RELEASE_NOT_READY refusal names (details.risks): its number and who its decision waits on. */
export type ReleaseWaitingRisk = { readonly riskId: string; readonly riskNumber: string; readonly waitingOn: readonly string[] };

export type ReleaseAndCloseFacts = {
  /** The request's assigned Security Analyst, by display name, as the page knows it. */
  assignedAnalystName?: string | null;
  /** The open acceptance round's number, as the page knows it. */
  roundNumber?: number | null;
  /** The risks the refusal names, as the typed layer passed them through. */
  waitingRisks?: readonly ReleaseWaitingRisk[];
  /** Phase 17.2 (W4; D-12): the open contest points the refusal names (details.contestPoints), by number. */
  contestPoints?: readonly number[];
};

/*
 * 17.2-UI-SPEC §12 W4 (17.2-10): V5's addition, `; {o} contest {point is|points are} open: Point {k}, …`, each point
 * once and ascending; empty when no contest point is named.
 */
function openContestPointsClause(points: readonly number[] = []): string {
  const numbers = [...new Set(points)].filter((point) => Number.isSafeInteger(point) && point > 0).sort((left, right) => left - right);
  if (numbers.length === 0) return '';
  const count = numbers.length.toLocaleString('en-AU');
  const listed = numbers.map((point) => `Point ${point.toLocaleString('en-AU')}`).join(', ');
  return `; ${count} contest ${numbers.length === 1 ? 'point is' : 'points are'} open: ${listed}`;
}

/**
 * 17.1-UI-SPEC §12 V5 (17.1-14), with V6's numbered ACCEPTANCE_ROUND_OPEN: the release and close refusals from the round
 * panel, each worded with the values the refusal (details.risks) or the page (the assigned analyst, the round) holds.
 * Where neither holds the value a sentence names, the release's own sentence or the save path's number-free one reads
 * instead (new decision 18). It returns null where the release action keeps its own sentence: a refusal that names no
 * reason, or a RELEASE_NOT_READY that names no risk anyone waits on (17.1-10 "Web caller"; this module asks for no reload).
 */
export function releaseAndCloseRefusal(failure: { status?: number; reason?: ConflictReason }, facts: ReleaseAndCloseFacts = {}): ReviewRefusal | null {
  const { status, reason } = failure;
  const blocked = (message: string): ReviewRefusal => ({ message, kind: 'blocked' });
  switch (reason) {
    case 'RELEASE_NOT_READY': {
      const named = (facts.waitingRisks ?? []).filter((risk) => risk.waitingOn.length > 0);
      if (named.length === 0) return null;
      return blocked(`Not every risk has a valid decision yet: ${named.map((risk) => `${risk.riskNumber} waits on ${outstandingList(risk.waitingOn)}`).join('; ')}${openContestPointsClause(facts.contestPoints)}. Refresh the page to see the latest.`);
    }
    case 'ACCEPTANCE_ROUND_CHANGED':
    case 'DECISION_CHANGED':
      return blocked('A decision changed since this page loaded. Refresh the page and check it before releasing.');
    case 'NOT_ASSIGNED_ANALYST':
      return blocked(facts.assignedAnalystName
        ? `Only ${facts.assignedAnalystName}, the Security Analyst assigned to this request, can release and close.`
        : 'Only the Security Analyst assigned to this request can release and close.');
    case 'OWN_REQUEST':
      return blocked('You raised this request, so another Security Analyst releases its assessment.');
    case 'REQUEST_UNASSIGNED':
      return blocked('This request isn’t picked up. Pick it up, then release and close.');
    case 'ACCEPTANCE_ROUND_OPEN':
      return blocked(acceptanceRoundOpenMessage(facts.roundNumber));
    default: {
      const own = reason === undefined ? undefined : releaseAndCloseReasons[reason] ?? assessmentEditReasons[reason];
      if (own) return blocked(own);
      break;
    }
  }
  if (status === 404) return blocked(reviewAssessmentGone);
  if (status === 409 || status === 400 || status === 403) return null;
  /* A network failure, a timeout or a 5xx. */
  return { message: 'We couldn’t release and close. Nothing changed. Try again.', kind: 'retryable' };
}

/** Why a person can't be a risk's executive approver (ExecutiveApproverRefusalErrorResponse details.eligibility). */
export type ApproverEligibility = 'is-risk-owner' | 'is-assigned-analyst' | 'is-reviewer' | 'is-peer-approver' | 'inactive' | 'service-identity' | 'not-found';

/*
 * V2's `{served reason}`: 17.1-UI-SPEC §2.6's approved not-eligible captions, without their "can't approve" tail, for the
 * four rules a caption names (executor decision, pending the pilot's confirmation). The other three have no approved
 * words, so they read the save path's approved OWNER_NOT_ELIGIBLE sentence.
 */
const approverEligibilityWords: Readonly<Partial<Record<ApproverEligibility, string>>> = {
  'is-risk-owner': 'risk owner of this risk',
  'is-assigned-analyst': 'assigned Security Analyst',
  'is-reviewer': 'reviewed this assessment',
  'is-peer-approver': 'peer approver',
};

export type ExecutiveApproverRefusalFacts = {
  /** The person the form or the sheet named, by display name. */
  approverName?: string | null;
  /** The number of the risk the refusal names (the sheet's batch) or the form saves. */
  riskNumber?: string | null;
};

/**
 * 17.1-UI-SPEC §12 V2 (17.1-14; new decision 18): an executive approver named on the Risk form or by the sheet, refused.
 * The person and the risk come from the form or the sheet, the reason from the refusal's closed eligibility; where one
 * is missing, an approved fallback reads instead, so no sentence holds an unfilled value. The batch's round refusals carry
 * no round number, so they read the save path's number-free sentences (record 1).
 */
export function executiveApproverRefusal(failure: { status?: number; reason?: ConflictReason; eligibility?: ApproverEligibility }, facts: ExecutiveApproverRefusalFacts = {}): ReviewRefusal {
  const { eligibility, reason, status } = failure;
  switch (reason) {
    case 'EXECUTIVE_APPROVER_NOT_ELIGIBLE': {
      const words = eligibility ? approverEligibilityWords[eligibility] : undefined;
      return {
        message: words && facts.approverName && facts.riskNumber
          ? `${facts.approverName} can’t approve ${facts.riskNumber}: ${words}. Choose someone else.`
          : assessmentEditReasons.OWNER_NOT_ELIGIBLE ?? 'This can’t be done in the assessment’s current state.',
        kind: 'field',
      };
    }
    case 'EXECUTIVE_APPROVER_NOT_NEEDED':
      return {
        message: facts.riskNumber
          ? `${facts.riskNumber} is no longer High or Critical, so it doesn’t need an executive approver. Refresh the page.`
          : 'This can’t be done in the assessment’s current state.',
        kind: 'blocked',
      };
    default: {
      const edit = reason === undefined ? undefined : assessmentEditReasons[reason];
      if (edit) return { message: edit, kind: 'blocked' };
      break;
    }
  }
  if (status === 404) return { message: 'This assessment is no longer available.', kind: 'blocked' };
  if (status === 400 || status === 403 || status === 409) return { message: 'This can’t be done in the assessment’s current state.', kind: 'blocked' };
  return { message: 'We couldn’t set the executive approver. Try again.', kind: 'retryable' };
}

/** RiskDecisionRefusalErrorResponse's because (new decision 23). */
export type DecisionRefusalBecause = 'owner-has-not-decided' | 'executive-has-decided' | 'owner-proposal-missing' | 'not-this-rating' | 'revision-limit';

/* V4's `{served reason}`: the words new decision 23 gives each because code (record 2, approved on 2026-11-08). */
const decisionBecauseWords: Readonly<Record<DecisionRefusalBecause, string>> = {
  'owner-has-not-decided': 'its risk owner hasn’t decided yet',
  'executive-has-decided': 'its executive approver has already decided it',
  'owner-proposal-missing': 'its risk owner hasn’t proposed a decision yet',
  'not-this-rating': 'its rating doesn’t take this decision',
  'revision-limit': 'it has had as many revisions as a round allows',
};

export type DecisionRefusalFacts = {
  /** The acceptance round the batch carried. */
  roundNumber?: number | null;
  /** The number of the risk the refusal names (details.riskId), from the page. */
  riskNumber?: string | null;
  /** The treatment owner the refused item's form prepared, by display name. */
  treatmentOwnerName?: string | null;
};

/**
 * 17.1-UI-SPEC §12 V4 (17.1-15; decision 18; new decision 23): a refused decision batch. The round number is the one the
 * batch carried; the risk number and treatment owner are the page's, for the item the refusal names; the served reason
 * reads its because words. Where the page holds no value a sentence names, 10 §10.2's fallback reads instead, so no
 * sentence keeps a placeholder. A `field` refusal attaches to that item's form; the prepared input always stays.
 */
export function decisionRefusal(failure: { status?: number; reason?: ConflictReason; because?: DecisionRefusalBecause }, facts: DecisionRefusalFacts = {}): ReviewRefusal {
  const { because, reason, status } = failure;
  const { riskNumber, roundNumber, treatmentOwnerName } = facts;
  const blocked = (message: string): ReviewRefusal => ({ message, kind: 'blocked' });
  switch (reason) {
    case 'DECISION_NOT_PERMITTED':
      return blocked('You can decide only the risks you’re named on. Refresh the page to see them.');
    case 'NOT_A_PARTICIPANT':
      return blocked('Only the people named on this assessment’s risks decide them.');
    case 'ACCEPT_NOT_AVAILABLE':
      return riskNumber
        ? { message: `Accept isn’t available for ${riskNumber}, because a planned control counts in its residual rating. Choose Treat.`, kind: 'field' }
        : blocked(reviewFallback);
    case 'DECISION_NOT_AVAILABLE':
      return blocked(riskNumber && because ? `${riskNumber} can’t take this decision now: ${decisionBecauseWords[because]}. Refresh the page.` : reviewFallback);
    case 'DECISION_CHANGED':
      return blocked(riskNumber ? `${riskNumber}’s decision changed while you were preparing yours. Refresh the page; your prepared decisions are kept.` : reviewFallback);
    case 'ACCEPTANCE_ROUND_CHANGED':
    case 'ACCEPTANCE_ROUND_NOT_OPEN':
      return blocked(roundNumber
        ? `Acceptance round ${roundNumber.toLocaleString('en-AU')} has ended, so nothing was recorded. Your prepared decisions are kept for when you’re asked again.`
        : reviewFallback);
    case 'RISK_WITHDRAWN':
      return blocked(riskNumber ? `${riskNumber} is no longer on this assessment, so it takes no decision.` : reviewFallback);
    case 'OWNER_NOT_ELIGIBLE':
      return treatmentOwnerName
        ? { message: `${treatmentOwnerName} can’t be the treatment owner. Choose someone else.`, kind: 'field' }
        : { message: assessmentEditReasons.OWNER_NOT_ELIGIBLE ?? reviewFallback, kind: 'field' };
    case 'ASSESSMENT_NOT_MUTABLE':
      return blocked(releaseAndCloseReasons.ASSESSMENT_NOT_MUTABLE ?? reviewFallback);
    default:
      break;
  }
  if (status === 403) return blocked('You can’t record decisions on this assessment.');
  if (status === 404) return blocked('This risk assessment is no longer available to you.');
  if (status === 400 || status === 409) return blocked(reviewFallback);
  /* A network failure, a timeout or a 5xx. */
  return { message: 'We couldn’t record your decisions. They’re kept here. Try again.', kind: 'retryable' };
}

/** V6: every analyst mutation during a round, numbered when the page knows the round; else the save path's sentence. */
export function acceptanceRoundOpenMessage(roundNumber?: number | null): string {
  return roundNumber
    ? `Acceptance round ${roundNumber.toLocaleString('en-AU')} is open, so the assessment can’t change until you recall it.`
    : assessmentEditReasons.ACCEPTANCE_ROUND_OPEN ?? 'This can’t be done in the assessment’s current state.';
}

/** 12-UI-SPEC §6.3, family J: a refused decision on AI proposals (confirm, restore, add or dismiss a suggestion). */
const aiDecisionReasons: Readonly<Partial<Record<ConflictReason, string>>> = {
  ASSESSMENT_NOT_MUTABLE: 'This assessment can no longer be changed, so your review wasn’t recorded. Refresh the page to see its current state.',
  /* 15-UI-SPEC §13 (UI-D29): reworded neutrally; the proposal may also have closed without anyone deciding it. */
  AI_PROPOSAL_ALREADY_DECIDED: 'This proposal is no longer open. Refresh the page to see where it stands.',
  /* 12-UI-SPEC UI-D12: the guarded Undo of a suggested control. */
  AI_SUGGESTION_CONTROL_CHANGED: 'The planned control has changed since it was added, so it stays. Remove it from the risk if it should go.',
  /* G-14 addition, not in 12-UI-SPEC §6.3 (2026-10-01 confirmation). "Accept" names the treatment action value. */
  AI_ACCEPT_WITH_PLANNED_CONTROL: 'This Risk has a planned control, so the AI’s proposed Accept can’t be confirmed. Change the treatment action to Treat, or remove the planned control.',
  /* WR-103 addition: the review history can't take the decision, so it was refused; only an administrator can repair it. */
  AI_RUN_RECORD_UNAVAILABLE: aiReviewHistoryUnavailable('your review wasn’t recorded'),
  /* Phase 17.1 (carried BE2-11; record 1 "The assessment-side reasons", approved): values the risk can't take, and a limit. */
  AI_PROPOSAL_NOT_APPLICABLE: 'This AI proposal’s values can’t be applied to the risk as they are, so nothing was recorded. Change the risk yourself instead.',
  RISK_LIMIT_REACHED: 'This assessment holds as many risks as it can, so nothing was added.',
};

/** The sentence and kind of a refused review decision, from its status and served reason (family J). */
export function aiDecisionRefusalCopy(failure: { status?: number; reason?: ConflictReason }): AiDecisionRefusal {
  const { status, reason } = failure;
  if (status === 409) {
    return {
      text: (reason === undefined ? undefined : aiDecisionReasons[reason]) ?? 'Your review can’t be recorded in this assessment’s current state.',
      kind: 'blocked',
    };
  }
  if (status === 400) return { text: 'This proposal is no longer on the assessment. Refresh the page to see the current proposals.', kind: 'blocked' };
  if (status === 403) return { text: 'You can’t review AI proposals on this assessment.', kind: 'blocked' };
  /* Phase 10's locked assessment refusal. */
  if (status === 404) return { text: 'This assessment is no longer available.', kind: 'blocked' };
  /* A network failure, a timeout or a 5xx. */
  return { text: 'We couldn’t record your review. Try again.', kind: 'retryable' };
}

/*
 * 13-UI-SPEC §7.4, family K: a refused change to who holds a request, read from its served reason and status. The
 * sentences that name someone take the name the caller knows: who holds the request now (the Server Action re-reads
 * it on ASSIGNMENT_CHANGED; null when nobody does) and the analyst the change named. A blocked refusal offers
 * Refresh page, a retryable one Try again (§7.2).
 */
export type AssignmentRefusal = { message: string; kind: 'blocked' | 'retryable' };

export type AssignmentRefusalNames = {
  /** Who holds the request now, by display name; null when nobody does; absent when unknown. */
  holderName?: string | null;
  /** The analyst the refused change named, by display name. */
  targetName?: string | null;
  /** Phase 17 (U6; D-15): the request's assessment has been released for response and is not yet released. */
  assessmentShared?: boolean;
  /** Phase 17 (U6; D-20): the analyst the refused change named owns a risk of the request's assessment. */
  targetOwnsRisk?: boolean;
};

const assignmentFallback = refusalCopy.requestAssignment.fallback;

/** The sentence and kind of a refused assignment change or eligible-analyst read (family K). */
export function assignmentRefusal(reason: ConflictReason | undefined, names: AssignmentRefusalNames, status?: number): AssignmentRefusal {
  const blocked = (message: string): AssignmentRefusal => ({ message, kind: 'blocked' });
  if (reason === 'ASSIGNMENT_CHANGED') {
    if (typeof names.holderName === 'string' && names.holderName.length > 0) return blocked(`${names.holderName} now holds this request, so your change wasn’t made.`);
    if (names.holderName === null) return blocked('This request was returned to the queue, so your change wasn’t made.');
    return blocked(assignmentFallback);
  }
  if (reason === 'ASSIGNEE_NOT_ELIGIBLE') {
    const name = typeof names.targetName === 'string' && names.targetName.length > 0 ? names.targetName : 'This Security Analyst';
    /* 17-UI-SPEC §13 U6 (D-20): a named risk owner can't hold the request. */
    if (names.targetOwnsRisk) return blocked(`${name} owns a risk on this assessment, so they can’t be assigned this request. Choose another Security Analyst.`);
    return blocked(`${name} can’t be assigned this request. Choose another Security Analyst.`);
  }
  /* U6 (D-15): once released for response, the request keeps an assigned analyst; a released request keeps K's sentence. */
  if (reason === 'ASSIGNMENT_REQUIRED' && names.assessmentShared) return blocked('Participants are reading this assessment, so the request keeps an assigned Security Analyst. Reassign it instead.');
  /* U6: an analyst who owns a risk of the assessment reads U1's sentence. */
  if (reason === 'ACTOR_IS_RISK_OWNER') return blocked(ACTOR_IS_RISK_OWNER_COPY);
  const listed = reason === undefined ? undefined : refusalCopy.requestAssignment.reasons[reason];
  if (listed) return blocked(listed);
  if (status === 403) return blocked('You can’t change who this request is assigned to.');
  /* Phase 10's locked request refusal. */
  if (status === 404) return blocked('This request is no longer available.');
  if (status === 400 || status === 409) return blocked(assignmentFallback);
  /* A network failure, a timeout or a 5xx. */
  return { message: 'We couldn’t change the assignment. Try again.', kind: 'retryable' };
}

/*
 * 13-UI-SPEC §9.5, family L: a refused note, read from its served reason and status. `not-found` sends the page to its
 * own not-found state on refresh; `retryable` offers Try again beside Add note (§9.1). A 400 is the composer's own
 * validation (§8.3), which the Server Action reads before it calls Strapi.
 */
export type NoteRefusal = { message: string; kind: 'field' | 'blocked' | 'retryable' | 'not-found' };

/** The sentence and kind of a refused note (family L). */
export function noteRefusal(reason?: ConflictReason, status?: number): NoteRefusal {
  const listed = reason === undefined ? undefined : refusalCopy.requestNotes.reasons[reason];
  if (listed) return { message: listed, kind: 'blocked' };
  /* Phase 10's locked request refusal; the page shows its not-found state on refresh. */
  if (status === 404) return { message: 'This request is no longer available.', kind: 'not-found' };
  /*
   * §9.5: a 400 is about the note's text, so it is a field error the person can fix. The composer checks Strapi's rules
   * first (validateNoteDraft), so this names every rule rather than guess which one (IN-401; copy recorded in §9.5).
   */
  if (status === 400) return { message: 'This note can’t be added as written. Check its length and remove any hidden formatting characters.', kind: 'field' };
  if (status === 403 || status === 409) return { message: refusalCopy.requestNotes.fallback, kind: 'blocked' };
  /* A network failure, a timeout or a 5xx. */
  return { message: 'We couldn’t add your note. Try again.', kind: 'retryable' };
}

/*
 * 13-UI-SPEC §10.4, family M: a refused change of a note's AI-input mark, read from its served reason and status. The
 * switch rolls back; a blocked refusal offers Refresh page, a retryable one Try again.
 */
export type NoteAiInputRefusal = { message: string; kind: 'blocked' | 'retryable' };

/** The sentence and kind of a refused AI-input mark change (family M). */
export function noteAiInputRefusal(reason?: ConflictReason, status?: number): NoteAiInputRefusal {
  const listed = reason === undefined ? undefined : refusalCopy.noteAiInput.reasons[reason];
  if (listed) return { message: listed, kind: 'blocked' };
  if (status === 403) return { message: 'You can’t change the AI inputs on this request.', kind: 'blocked' };
  if (status === 404) return { message: 'This note is no longer available. Refresh the page.', kind: 'blocked' };
  if (status === 400 || status === 409) return { message: refusalCopy.noteAiInput.fallback, kind: 'blocked' };
  /* A network failure, a timeout or a 5xx. */
  return { message: 'We couldn’t change the mark. Try again.', kind: 'retryable' };
}

/*
 * 14-UI-SPEC §8, families N, O and P: a refused file action, read from its served reason and status. A `refused` file
 * row offers Choose another file, a `blocked` refusal is resolved only by a change elsewhere (a refresh, an
 * administrator), and a `retryable` one offers Retry or Try again. No sentence echoes a file name, a URL or a served
 * message (Phase 10 D-22, T-14-18); the detection name is data the transport validated against the contract.
 *
 * A reason the family does not list reads its status row. Family N reads a 403 or 409 without a listed reason as its 403
 * sentence (family L's pattern) and any other unreasoned 4xx as its 400 row. Families O and P keep the permission
 * sentence for a 403 alone, and read a 400, or a 409 without a listed reason, as the action to try again after a refresh
 * (WR-502, WR-503). A network failure, a timeout or a 5xx is retryable.
 */
export type AttachmentRefusalKind = 'refused' | 'retryable' | 'blocked';

export type AttachmentAddRefusal = { message: string; kind: AttachmentRefusalKind; offerNewNote: boolean };

export type AttachmentAddFailure = {
  status?: number;
  reason?: ConflictReason;
  /** The file's size in X-23's 1,024-byte units (`30.0 MB`), formatted by the caller. */
  sizeLabel?: string;
  /** The scanner's name for the malware, which the transport keeps only beside ATTACHMENT_MALWARE_FOUND. */
  detection?: string;
};

function isRetryableStatus(status?: number): boolean {
  return status === undefined || status < 400 || status >= 500;
}

/** §8.1: the size limit, naming the file's size when the caller knows it. */
function tooLargeMessage(sizeLabel?: string): string {
  return sizeLabel
    ? `Files can be up to 25 MB, and this one is ${sizeLabel}. Make it smaller or split it, then add it again.`
    : 'Files can be up to 25 MB. Make it smaller or split it, then add it again.';
}

/** §8.1: the malware a 422 found, named as data when the detection is known. */
function malwareFoundMessage(detection?: string): string {
  const named = detection ? ` (${detection})` : '';
  return `This file contains malware${named} and wasn’t added. Don’t open it again, and contact your IT service desk, because your device may be affected.`;
}

/** §8.1, the rows whose sentence takes no value. ATTACHMENT_LIFETIME_LIMIT_REACHED and ATTACHMENTS_NOT_CONFIGURED read §1.2's lines. */
const attachmentAddReasons: Readonly<Partial<Record<ConflictReason, string>>> = {
  ATTACHMENT_TYPE_NOT_ALLOWED: 'This type of file can’t be added. Add a PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), CSV, text (.txt), PNG or JPEG file.',
  ATTACHMENT_CONTENT_MISMATCH: 'This file’s content doesn’t match its name. Check it’s the file you meant, save it in its real format and add it again.',
  ATTACHMENT_MACRO_ENABLED: 'This file contains macros, so it can’t be added. Save it as .docx, .xlsx or .pptx and add it again.',
  ATTACHMENT_ENCRYPTED: 'This file is password-protected, so it can’t be checked for malware. Remove the password and add it again.',
  ATTACHMENT_LEGACY_OFFICE: 'This is an older Office format. Save it as .docx, .xlsx or .pptx and add it again.',
  /* Added to §8.1 on 2026-10-11 in stage B (the amendment's contract item 5; IN-202 and WR-205). */
  ATTACHMENT_UNSUPPORTED_STRUCTURE: 'This file is packaged in a way CSRM can’t check. Open it, save a fresh copy, then add the new copy.',
  ATTACHMENT_ACTIVE_CONTENT: 'This file contains active content, such as linked objects or ActiveX controls, so it can’t be added. Remove it, save the file and add it again.',
  ATTACHMENT_EMPTY: 'This file is empty. Check it’s the file you meant and choose it again.',
  ATTACHMENT_LIMIT_REACHED: 'This request already has 20 files. Remove a file to add another.',
  ATTACHMENT_LIFETIME_LIMIT_REACHED: 'This request has reached the most files it can keep, counting removed ones, so no more can be added.',
  ATTACHMENTS_NOT_CONFIGURED: 'Files can’t be added right now because file storage isn’t set up. Contact your administrator.',
  ATTACHMENTS_CLOSED: 'Files closed when the assessment was released, so this file wasn’t added.',
  REQUEST_NOT_SUBMITTED: 'This request is a draft now, so files can’t be added. Refresh the page to see where it is.',
  ATTACHMENT_NOTE_REQUIRED: 'This request has been submitted, so files are added with a note. Add the file from the note box.',
  ATTACHMENT_NOTE_INVALID: 'This note can no longer take files. Add the file with a new note.',
};

/** The two refusals that offer `Add with a new note`. */
const newNoteReasons: ReadonlySet<ConflictReason> = new Set(['ATTACHMENT_NOTE_REQUIRED', 'ATTACHMENT_NOTE_INVALID']);

/* Added to §8.1 and §8.3 on 2026-10-11 in stage B (WR-204): a full queue is refused at once, so the person may retry. */
const attachmentAddBusy = 'CSRM is busy checking other files. Try again in a moment.';
const attachmentAiBusy = 'CSRM is busy reading other files. Try again in a moment.';

/** The sentence and kind of a refused file add (family N, 14-UI-SPEC §8.1). */
export function attachmentAddRefusal(failure: AttachmentAddFailure): AttachmentAddRefusal {
  const { status, reason, sizeLabel, detection } = failure;
  const refused = (message: string, offerNewNote = false): AttachmentAddRefusal => ({ message, kind: 'refused', offerNewNote });
  if (reason === 'ATTACHMENT_BUSY') return { message: attachmentAddBusy, kind: 'retryable', offerNewNote: false };
  if (reason === 'ATTACHMENT_MALWARE_FOUND') return refused(malwareFoundMessage(detection));
  /* 14-RESEARCH Pitfall 9: the upload parser's own 413 carries no CSRM reason, so a reasonless 413 is the size limit too. */
  if (reason === 'ATTACHMENT_TOO_LARGE' || (reason === undefined && status === 413)) return refused(tooLargeMessage(sizeLabel));
  const listed = reason === undefined ? undefined : attachmentAddReasons[reason];
  if (listed) return refused(listed, reason !== undefined && newNoteReasons.has(reason));
  if (isRetryableStatus(status)) return { message: 'We couldn’t add this file. Try again.', kind: 'retryable', offerNewNote: false };
  /* Phase 10's locked request refusal; the request page shows its not-found state on refresh. */
  if (status === 404) return { message: 'This request is no longer available.', kind: 'blocked', offerNewNote: false };
  if (status === 403 || status === 409) return refused('You can’t add files to this request.');
  return refused('This file couldn’t be added. Choose it again.');
}

/** The three file actions family O words; each has its own retry sentence. */
export type AttachmentFileAction = 'download' | 'remove' | 'restore';

export type AttachmentFileRefusal = { message: string; kind: AttachmentRefusalKind };

/** §8.2: download refusals show as a danger toast with this title. */
export const downloadFailureTitle = 'File not downloaded';

/** §8.2: the downloaded bytes fail the web's own check (D-24); trying again may succeed. */
export const downloadCheckFailedMessage = 'This download didn’t look right, so CSRM stopped it. Try again, or contact your administrator.';

/*
 * §8.2, keyed per action (amended on 2026-10-11 in stage B, WR-503): each action reads only the reasons Strapi serves for
 * it, in words that answer that action, so a refused restore never says "downloaded" and a refused download never says
 * "change". The sentences a removal and a restore share name no single action, and live once, here.
 */
const attachmentChangeReasons: Readonly<Partial<Record<ConflictReason, string>>> = {
  ATTACHMENTS_CLOSED: 'Files closed when the assessment was released, so this file can’t change.',
  REQUEST_NOT_SUBMITTED: 'This request is a draft now, so its files can’t change. Refresh the page to see where it is.',
  /* Added to §8.2 on 2026-10-01 during planning (plan 14-05): the file's change history can take no more entries. */
  HISTORY_UNAVAILABLE: 'This file’s history is full, so it can’t change any more. Contact your administrator.',
};

const attachmentFileReasons: Readonly<Record<AttachmentFileAction, Readonly<Partial<Record<ConflictReason, string>>>>> = {
  download: {
    ATTACHMENT_QUARANTINED: 'This file is still waiting for its malware check. Try again later.',
    ATTACHMENT_BLOCKED: 'Malware was found in this file, so it can’t be downloaded.',
    ATTACHMENT_REMOVED: 'This file was removed, so it can’t be downloaded. Refresh the page.',
    ATTACHMENT_INTEGRITY_FAILED: 'This file doesn’t match the one that was added, so CSRM won’t download it. Contact your administrator.',
    /* §8.2 lists no row for the stored bytes being gone, so it reads §3.4's unavailable line. */
    ATTACHMENT_UNAVAILABLE: 'This file can’t be downloaded. Contact your administrator.',
  },
  remove: {
    ...attachmentChangeReasons,
    NOT_UPLOADER: 'Only the person who added this file, or a Security Analyst, can remove it.',
    /* Strapi answers a removal already made as it is; were one refused this way, the sentence answers the removal. */
    ATTACHMENT_REMOVED: 'This file was already removed. Refresh the page.',
  },
  restore: {
    ...attachmentChangeReasons,
    NOT_REMOVER: 'Only the person who removed this file can restore it.',
    ATTACHMENT_LIMIT_REACHED: 'This request already has 20 files. Remove another file before restoring this one.',
    /* A re-scan blocked the file after it was removed, for example between Remove and the toast's Undo. */
    ATTACHMENT_BLOCKED: 'Malware was found in this file, so it can’t be restored.',
    /* WR-101: a restore adds to the file's history, so a history within its reserve refuses it. */
    HISTORY_UNAVAILABLE: 'This file’s history is full, so it can’t be restored. Contact your administrator.',
  },
};

/** The policy's reasonless 403: the person may not take this action on the request's files. */
const attachmentFileForbidden: Readonly<Record<AttachmentFileAction, string>> = {
  download: 'You can’t download this request’s files.',
  remove: 'You can’t change this request’s files.',
  restore: 'You can’t change this request’s files.',
};

const attachmentFileRetry: Readonly<Record<AttachmentFileAction, string>> = {
  download: 'We couldn’t download the file. Try again.',
  remove: 'We couldn’t remove the file. Try again.',
  restore: 'We couldn’t restore the file. Try again.',
};

/** A malformed call (400), or a 409 the action does not list: the page is out of date, so a refresh comes first. */
const attachmentFileRefresh: Readonly<Record<AttachmentFileAction, string>> = {
  download: 'We couldn’t download the file. Refresh the page, then try again.',
  remove: 'We couldn’t remove the file. Refresh the page, then try again.',
  restore: 'We couldn’t restore the file. Refresh the page, then try again.',
};

const fileNoLongerAvailable = 'This file is no longer available. Refresh the page.';

/** The sentence and kind of a refused download, remove or restore (family O, 14-UI-SPEC §8.2). */
export function attachmentFileRefusal(action: AttachmentFileAction, failure: { status?: number; reason?: ConflictReason }): AttachmentFileRefusal {
  const { status, reason } = failure;
  const blocked = (message: string): AttachmentFileRefusal => ({ message, kind: 'blocked' });
  const listed = reason === undefined ? undefined : attachmentFileReasons[action][reason];
  if (listed) return blocked(listed);
  if (isRetryableStatus(status)) return { message: attachmentFileRetry[action], kind: 'retryable' };
  if (status === 404) return blocked(fileNoLongerAvailable);
  if (status === 403) return blocked(attachmentFileForbidden[action]);
  return blocked(attachmentFileRefresh[action]);
}

export type AttachmentAiFailure = {
  status?: number;
  reason?: ConflictReason;
  /** The request's information classification, from the served `aiPolicy`. */
  classification?: string;
  /** The highest classification the AI provider is approved for; null when none is. */
  ceiling?: string | null;
};

/** §5.1's section-level line for a classification above the approved limit, without the values when they are unknown; 22-UI-SPEC §11.1 adds who sets it. */
function aiCeilingMessage(classification?: string, ceiling?: string | null): string {
  return classification && ceiling
    ? `Files can’t be included in the AI inputs: this request’s information is classified ${classification}, above the ${ceiling} limit the AI provider is approved for. The Admin sets this limit in the AI data policy.`
    : 'Files can’t be included in the AI inputs: this request’s information is classified above the limit the AI provider is approved for. The Admin sets this limit in the AI data policy.';
}

const notIncludedAnyMore = 'This file can’t be included any more. Refresh the page.';

/** §8.3, the rows whose sentence takes no value. */
const attachmentAiReasons: Readonly<Partial<Record<ConflictReason, string>>> = {
  /* Family M's words. */
  OWN_REQUEST: refusalCopy.noteAiInput.reasons.OWN_REQUEST,
  ATTACHMENT_TEXT_UNAVAILABLE: 'CSRM couldn’t find text in this file, so it can’t be included. A scanned document needs a text layer.',
  /* §5.1's image line and pending line. */
  ATTACHMENT_NOT_TEXT_BEARING: 'Images can’t be included, because the AI reads text only.',
  ATTACHMENT_QUARANTINED: 'It can be included once it passes the malware check.',
  ATTACHMENT_BLOCKED: notIncludedAnyMore,
  ATTACHMENT_REMOVED: notIncludedAnyMore,
  /* §5.1's section-level line. */
  AI_POLICY_NOT_CONFIGURED: 'Files can’t be included in the AI inputs, because the AI provider hasn’t been approved for any information classification yet. The Admin sets this limit in the AI data policy.',
  ATTACHMENTS_CLOSED: 'The assessment has been released, so what the AI uses can’t change.',
  REQUEST_NOT_SUBMITTED: 'This request is a draft now, so its AI inputs can’t change.',
  /*
   * Added to §8.3 on 2026-10-11 in stage B (WR-502), the reasons an inclusion meets after the rule: a history within its
   * reserve (WR-101), stored bytes that no longer match their digest (tamper evidence, D-23), and stored bytes that are
   * gone, which no refresh can help.
   */
  HISTORY_UNAVAILABLE: 'This file’s history is full, so it can’t be included any more. Contact your administrator.',
  ATTACHMENT_INTEGRITY_FAILED: 'This file doesn’t match the one that was added, so CSRM won’t read it. Contact your administrator.',
  ATTACHMENT_UNAVAILABLE: 'This file can’t be read. Contact your administrator.',
};

/** The sentence and kind of a refused AI inclusion or text preview (family P, 14-UI-SPEC §8.3). */
export function attachmentAiRefusal(failure: AttachmentAiFailure): AttachmentFileRefusal {
  const { status, reason, classification, ceiling } = failure;
  const blocked = (message: string): AttachmentFileRefusal => ({ message, kind: 'blocked' });
  if (reason === 'ATTACHMENT_BUSY') return { message: attachmentAiBusy, kind: 'retryable' };
  if (reason === 'AI_CLASSIFICATION_ABOVE_CEILING') return blocked(aiCeilingMessage(classification, ceiling));
  const listed = reason === undefined ? undefined : attachmentAiReasons[reason];
  if (listed) return blocked(listed);
  if (isRetryableStatus(status)) return { message: 'We couldn’t change whether this file is included. Try again.', kind: 'retryable' };
  /* Family O's 404 row: the file is gone. */
  if (status === 404) return blocked(fileNoLongerAvailable);
  /* Only the policy's reasonless 403 is a permission refusal (WR-502). */
  if (status === 403) return blocked('You can’t change the AI inputs on this request.');
  /* A malformed call (400), or a 409 the family does not list: the page is out of date, so a refresh comes first. */
  return blocked('We couldn’t change whether this file is included. Refresh the page, then try again.');
}

/*
 * Phase 17 (17-UI-SPEC §13 U6; D-18, D-20): U1's sentence for an analyst who owns a risk of the assessment, which family K
 * reads for ACTOR_IS_RISK_OWNER. Families U1 and U2 live in the response stage feature's own refusal copy, which only the
 * response stage's Server Actions load, so the Requestor's request page, which loads this module, does not grow (B-1).
 */
export const ACTOR_IS_RISK_OWNER_COPY = 'You’re a risk owner on this assessment, so another Security Analyst makes this change.';

/*
 * Phase 17.1 (17.1-UI-SPEC §12, family V; D-05 to D-14, D-21): the review, peer approval and submission refusals, read
 * from the served reason and status. Each Server Action names its act and passes the names and numbers the sentence
 * needs, which the page already knows (the assigned analyst, the colleague asked, the round), and for a review or a
 * submission that is not ready the outstanding readiness labels it reads again. Kinds as 10 §10.2: a `field` refusal is
 * the person's input to fix, a `blocked` one is resolved by a change elsewhere or a refresh, a `retryable` one offers
 * Try again. The review module's Server Actions call it, and so does the acceptance module's recall action
 * (`acceptance-actions.ts`); no client component imports it. Client components import this module for other families,
 * so the module ships in their chunks, but the production build leaves `reviewRefusal` out of them: no client route
 * carries these sentences.
 */
export type ReviewAct = 'mark-reviewed' | 'undo-review' | 'ask-peer' | 'undo-ask' | 'approve' | 'submit' | 'recall';

export type ReviewRefusal = { message: string; kind: 'field' | 'blocked' | 'retryable' };

export type ReviewRefusalFacts = {
  /** The request's assigned Security Analyst, by display name; null when nobody holds the request. */
  assignedAnalystName?: string | null;
  /** The readiness requirements still outstanding, by label, each once, when the action could read them. */
  outstandingLabels?: readonly string[];
  /** The open acceptance round's number, when the page knows it. */
  roundNumber?: number | null;
  /** The colleague an ask names, or the one asked to approve, by display name. */
  approverName?: string | null;
};

/* V1's and U2's `{mark it reviewed|ask for peer approval}`, and V3's `{submit the final assessment}`. */
const reviewActPhrase: Readonly<Record<ReviewAct, string>> = {
  'mark-reviewed': 'mark it reviewed',
  'undo-review': 'mark it reviewed',
  'ask-peer': 'ask for peer approval',
  'undo-ask': 'ask for peer approval',
  approve: 'approve this review',
  submit: 'submit the final assessment',
  /* 17.1-14: V3's `{recall the round}`. */
  recall: 'recall the round',
};

/* V1's OWN_REQUEST `{reviews|approves|submits|releases}`. */
const ownRequestVerb: Readonly<Record<ReviewAct, string>> = {
  'mark-reviewed': 'reviews',
  'undo-review': 'reviews',
  'ask-peer': 'reviews',
  'undo-ask': 'reviews',
  approve: 'approves',
  submit: 'submits',
  /* 17.1-14: a recall reopens the submission, so V1's submit verb (executor decision, pending the pilot's confirmation). */
  recall: 'submits',
};

/*
 * V1's and V3's `{outstanding labels}` as an English list (`A`, `A and B`, `A, B and C`), lib/copy/english.ts's form,
 * written here because this module imports only the reason type (its own guard, refusal-copy.test.ts).
 */
function outstandingList(items: readonly string[]): string {
  return items.length <= 1 ? items[0] ?? '' : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/* 10 §10.2's fallback, which the response stage's family U also reads, and Phase 10's locked assessment refusal. */
const reviewFallback = 'This can’t be done in the assessment’s current state.';
const reviewAssessmentGone = 'This assessment is no longer available.';
const reviewUnavailable = 'The assessment service is unavailable. Please try again later.';

/* V1's retryable row: `We couldn’t {mark it reviewed|ask {name}|record your approval}. Try again.` */
function reviewRetry(act: ReviewAct, approverName?: string | null): string | undefined {
  if (act === 'mark-reviewed') return 'We couldn’t mark it reviewed. Try again.';
  if (act === 'ask-peer' && approverName) return `We couldn’t ask ${approverName}. Try again.`;
  if (act === 'approve') return 'We couldn’t record your approval. Try again.';
  if (act === 'submit') return 'We couldn’t submit the final assessment. Try again.';
  if (act === 'recall') return 'We couldn’t recall the round. Try again.';
  return undefined;
}

/** The sentence and kind of a refused review, peer approval or submission act (family V). */
export function reviewRefusal(act: ReviewAct, failure: { status?: number; reason?: ConflictReason }, facts: ReviewRefusalFacts = {}): ReviewRefusal {
  const { status, reason } = failure;
  const blocked = (message: string): ReviewRefusal => ({ message, kind: 'blocked' });
  const phrase = reviewActPhrase[act];
  switch (reason) {
    case 'REVIEW_NOT_READY':
      return blocked(facts.outstandingLabels && facts.outstandingLabels.length > 0
        ? `This assessment can’t be marked reviewed yet: ${outstandingList(facts.outstandingLabels)}. The checklist shows what’s outstanding.`
        : reviewFallback);
    /* V3 (§2.4): the submission's own rows. */
    case 'SUBMISSION_NOT_READY':
      return blocked(facts.outstandingLabels && facts.outstandingLabels.length > 0
        ? `This assessment isn’t ready to submit: ${outstandingList(facts.outstandingLabels)}. The checklist shows what’s outstanding.`
        : reviewFallback);
    case 'PEER_APPROVAL_REQUIRED':
      return blocked('A second Security Analyst must approve this review before you submit.');
    case 'REVIEW_NOT_CURRENT':
      return blocked('The review has changed since this page loaded. Refresh the page to see where it stands.');
    /* V1 holds only the named forms; without a name each reads 10 §10.2's fallback, keeping its kind. */
    case 'PEER_APPROVER_NOT_ELIGIBLE':
      return { message: facts.approverName ? `${facts.approverName} can’t approve this assessment. Choose another Security Analyst.` : reviewFallback, kind: 'field' };
    case 'NOT_PEER_APPROVER':
      return blocked(facts.approverName ? `Only ${facts.approverName}, the Security Analyst asked to approve, can approve this review.` : reviewFallback);
    case 'OWN_REQUEST':
      return blocked(`You raised this request, so another Security Analyst ${ownRequestVerb[act]} its assessment.`);
    case 'NOT_ASSIGNED_ANALYST':
      return blocked(facts.assignedAnalystName
        ? `Only ${facts.assignedAnalystName}, the Security Analyst assigned to this request, can ${phrase}.`
        : `Only the Security Analyst assigned to this request can ${phrase}.`);
    case 'REQUEST_UNASSIGNED':
      return blocked(`This request isn’t picked up. Pick it up, then ${phrase}.`);
    /* V3 (§5.3): the recall's round ended before it was recalled. */
    case 'ACCEPTANCE_ROUND_NOT_OPEN':
      if (act === 'recall') {
        return blocked(facts.roundNumber
          ? `Acceptance round ${facts.roundNumber.toLocaleString('en-AU')} has already ended. Refresh the page to see where it stands.`
          : reviewFallback);
      }
      break;
    case 'ACCEPTANCE_ROUND_OPEN':
      if (act === 'submit') {
        return blocked(facts.roundNumber
          ? `Acceptance round ${facts.roundNumber.toLocaleString('en-AU')} is already open. Refresh the page to see it.`
          : assessmentEditReasons.ACCEPTANCE_ROUND_OPEN ?? reviewFallback);
      }
      return blocked(facts.roundNumber
        ? `Acceptance round ${facts.roundNumber.toLocaleString('en-AU')} is open. Recall it to change the review.`
        : assessmentEditReasons.ACCEPTANCE_ROUND_OPEN ?? reviewFallback);
    default: {
      /* The guard's reasons read the save path's sentences (record 1, approved). */
      const edit = reason === undefined ? undefined : assessmentEditReasons[reason];
      if (edit) return blocked(edit);
      break;
    }
  }
  if (status === 404) return blocked(reviewAssessmentGone);
  /* V3's 400 row: the message the server refused, which the action checks first. */
  if (status === 400 && act === 'submit') return { message: 'Keep the message to 2,000 characters or fewer.', kind: 'field' };
  /* V3's 400 row for the recall: §5.3's reason error, which the action checks first. */
  if (status === 400 && act === 'recall') return { message: 'Give a reason for recalling the round.', kind: 'field' };
  if (status === 400 || status === 403 || status === 409) return blocked(reviewFallback);
  /* A network failure, a timeout or a 5xx. */
  return { message: reviewRetry(act, facts.approverName) ?? reviewUnavailable, kind: 'retryable' };
}

/*
 * Phase 17.2 (17.2-10; 17.2-UI-SPEC §12, family W; D-05, D-19): the contest point and send back refusals, read from the
 * served reason and status. Each Server Action names its act and passes the values a sentence needs, which the page
 * already holds (the round it showed, the point's number, the target's label, the raiser's name). Kinds as 10 §10.2: a
 * `field` refusal is the person's input to fix, a `blocked` one is resolved by a change elsewhere or a refresh, a
 * `retryable` one offers Try again. Every refusal keeps the typed text (D-05); the component keeps it, and the sentence
 * says so where W words it. Where the page holds no value a sentence names, 10 §10.2's fallback reads instead, so no
 * sentence keeps a placeholder. The contest Server Actions call it, and so do the client components `raise-contest-point.tsx`,
 * `answer-form.tsx` and `contest-point-sheet.tsx`, for a failure to reach the action, so this module ships in their chunks.
 */
export type ContestAct = 'raise' | 'reply' | 'answer' | 'resolve' | 'withdraw' | 'undo' | 'send-back';

export type ContestRefusal = { message: string; kind: 'field' | 'blocked' | 'retryable' };

export type ContestRefusalContext = {
  act: ContestAct;
  /** The acceptance round the page showed, which the act carried. */
  roundNumber?: number | null;
  /** The point the act names. */
  pointNumber?: number | null;
  /** The target as the raise form named it, from the served vocabulary. */
  targetLabel?: string | null;
  /** The raiser's display name, as the page shows it; empty after trimming reads the nameless form (pilot amendment 3). */
  raiserName?: string | null;
  /** CONTEST_POINT_CLOSED: how the point closed, as the action read it again. */
  pointStatus?: 'resolved' | 'withdrawn' | null;
  /** UNDO_NOT_AVAILABLE: the resolution or withdrawal the raiser tried to undo. */
  undoneKind?: 'resolved' | 'withdrawn' | null;
  /** A withdrawal that is the raise's Undo. */
  viaUndo?: boolean;
  /** CONTEST_POINT_LIMIT: which bound refused the act, as served (details.limit; pilot amendment 5). */
  limit?: 'per-person' | 'per-round' | 'replies' | null;
};

const contestFallback = reviewFallback;

/* W1's and W3's `{n}`, and W2's `{k}`, in the en-AU form. */
const contestNumber = (value: number): string => value.toLocaleString('en-AU');

/* The acts of W2 that carry text the person wrote: the sentences that say the text is kept belong to these. */
const textActs: ReadonlySet<ContestAct> = new Set(['reply', 'answer']);

/* W2's `Only {name}, who raised Point {k}, …` and its nameless form (pilot amendment 3); the fallback without a point. */
function onlyTheRaiser(pointNumber: number | null | undefined, raiserName: string | null | undefined): string {
  if (!pointNumber) return contestFallback;
  const name = raiserName?.trim();
  return name
    ? `Only ${name}, who raised Point ${contestNumber(pointNumber)}, can resolve or withdraw it.`
    : `Only the person who raised Point ${contestNumber(pointNumber)} can resolve or withdraw it.`;
}

/* W1's, W2's and W3's retryable rows: `We couldn’t {…}. {Your text is kept. }Try again.`; undo has none, so 10 §10.2's. */
function contestRetry(act: ContestAct, pointNumber: number | null | undefined): string {
  const point = pointNumber ? contestNumber(pointNumber) : null;
  switch (act) {
    case 'raise': return 'We couldn’t raise your contest point. Your text is kept. Try again.';
    case 'reply': return 'We couldn’t post your reply. Your text is kept. Try again.';
    case 'answer': return 'We couldn’t post your answer. Your text is kept. Try again.';
    case 'resolve': return point ? `We couldn’t resolve Point ${point}. Try again.` : reviewUnavailable;
    case 'withdraw': return point ? `We couldn’t withdraw Point ${point}. Try again.` : reviewUnavailable;
    case 'send-back': return 'We couldn’t send the assessment back. Nothing changed. Try again.';
    default: return reviewUnavailable;
  }
}

/*
 * 17.2-UI-SPEC pilot amendment 5 (17.2-PLAN-CHECK ruling 24): the contest limits' rows, read by the served limit. A raise
 * meets the per-person or per-round bound, a reply the point's reply bound; the numbers are the record's fixed bounds.
 * Each keeps the text, as W1 does; where the page can't number the round or the point, the sentence drops the number.
 * Any other pairing, or no served limit, reads 10 §10.2's fallback.
 */
function contestLimitSentence(context: ContestRefusalContext): string {
  const { act, limit, pointNumber, roundNumber } = context;
  const round = roundNumber ? contestNumber(roundNumber) : null;
  if (act === 'raise' && limit === 'per-person') {
    return `You’ve raised the most contest points one person can in ${round ? `acceptance round ${round}` : 'this acceptance round'} (20). Your text is kept. Add it as a reply to one of your points.`;
  }
  if (act === 'raise' && limit === 'per-round') {
    return `${round ? `Acceptance round ${round}` : 'This acceptance round'} already has the most contest points it can hold (100). Your text is kept. Add it as a reply to an existing point.`;
  }
  if (act === 'reply' && limit === 'replies') {
    return `${pointNumber ? `Point ${contestNumber(pointNumber)}` : 'This point'} already has the most replies it can hold (100). Your text is kept. Raise a follow-up point instead.`;
  }
  return contestFallback;
}

/** The sentence and kind of a refused contest act or send back (family W). */
export function contestRefusal(reason: ConflictReason | undefined, status: number | undefined, context: ContestRefusalContext): ContestRefusal {
  const { act, pointNumber, raiserName, roundNumber, targetLabel } = context;
  const blocked = (message: string): ContestRefusal => ({ message, kind: 'blocked' });
  const point = pointNumber ? contestNumber(pointNumber) : null;
  const closingAct = act === 'resolve' || act === 'withdraw' || act === 'undo';
  switch (reason) {
    case 'ACCEPTANCE_ROUND_NOT_OPEN':
    case 'ACCEPTANCE_ROUND_CHANGED':
      if (!roundNumber) return blocked(contestFallback);
      if (act === 'send-back') return blocked(`Acceptance round ${contestNumber(roundNumber)} has already ended. Refresh the page to see where it stands.`);
      return blocked(act === 'raise' ? `Acceptance round ${contestNumber(roundNumber)} has ended, so your point wasn’t raised. Your text is kept.` : contestFallback);
    case 'NOT_A_PARTICIPANT':
      if (act === 'send-back') return blocked('Only risk owners and executive approvers can send the assessment back.');
      if (closingAct) return blocked(onlyTheRaiser(pointNumber, raiserName));
      return blocked(act === 'raise' ? 'Only the people taking part in this assessment raise contest points.' : contestFallback);
    case 'ASSESSMENT_NOT_MUTABLE':
      return blocked(act === 'send-back' ? releaseAndCloseReasons.ASSESSMENT_NOT_MUTABLE ?? contestFallback : 'The assessment is released, so contest points are closed.');
    /*
     * W2's CLOSED and CHANGED rows say the text is kept, which fits only reply and answer, so resolve, withdraw and undo
     * keep 10 §10.2's fallback on these reasons; the panel's re-read shows the point's new state (R5; WD-05).
     */
    case 'CONTEST_POINT_CLOSED':
      return blocked(point && context.pointStatus && textActs.has(act)
        ? `Point ${point} is ${context.pointStatus}, so nothing was added. Your text is kept below.`
        : contestFallback);
    case 'CONTEST_POINT_CHANGED':
      return blocked(point && textActs.has(act) ? `Point ${point} changed while you were writing. Refresh the page; your text is kept.` : contestFallback);
    case 'CONTEST_POINT_NOT_ANSWERED':
      return blocked(point ? `Point ${point} hasn’t been answered yet, so it can’t be resolved. You can withdraw it.` : contestFallback);
    case 'CONTEST_POINT_NOT_RAISER':
      return blocked(onlyTheRaiser(pointNumber, raiserName));
    case 'UNDO_NOT_AVAILABLE':
      return blocked(point && act === 'undo' && context.undoneKind && !context.viaUndo
        ? `It’s too late to undo that. Point ${point} stays ${context.undoneKind}.`
        : contestFallback);
    case 'ACCEPTANCE_ROUND_OPEN':
      return {
        message: roundNumber && act === 'answer'
          ? `Acceptance round ${contestNumber(roundNumber)} is open, so the assessment can’t change yet. Answer Kept, or answer once the round is returned or recalled.`
          : contestFallback,
        kind: 'field',
      };
    case 'OWN_REQUEST':
      return blocked('You raised this request, so another Security Analyst answers its contest points.');
    case 'ACTOR_IS_RISK_OWNER':
      return blocked('You’re a risk owner on this assessment, so another Security Analyst answers its contest points.');
    case 'ACTOR_IS_EXECUTIVE_APPROVER':
      return blocked('You’re an executive approver on this assessment, so another Security Analyst answers its contest points.');
    case 'SEND_BACK_NEEDS_OPEN_POINT':
      return blocked('Raise a contest point first. You can send the assessment back once you have an open point in this round.');
    case 'SEND_BACK_NOT_PERMITTED':
      return blocked('Only risk owners and executive approvers can send the assessment back.');
    case 'CONTEST_POINT_LIMIT':
      return blocked(contestLimitSentence(context));
    default:
      break;
  }
  /* A closed reason W words no sentence for: 10 §10.2's fallback, the text kept. */
  if (reason !== undefined) return blocked(contestFallback);
  /*
   * The raise's 404 always reads W1's target row when the form named a target: Strapi serves one 404 for an unreadable
   * assessment, an unknown target and a missing followed-up point, so that the raise can't confirm the assessment exists
   * (ruling 39 decision 1). The single sentence is the cost of that parity, and a refresh shows the truth (R5; WD-05).
   */
  if (status === 404) {
    return blocked(act === 'raise' && targetLabel ? `${targetLabel} is no longer part of this assessment. Refresh the page.` : 'This risk assessment is no longer available to you.');
  }
  if (status === 400) {
    if (act === 'raise') return { message: 'That can’t be contested. Choose another target.', kind: 'field' };
    if (act === 'send-back') return { message: 'Keep the message to 2,000 characters or fewer.', kind: 'field' };
    return blocked(contestFallback);
  }
  if (status === 403) {
    if (act === 'raise') return blocked('Only the people taking part in this assessment raise contest points.');
    if (act === 'reply') return blocked('You can’t reply to contest points on this assessment.');
    if (act === 'answer') return blocked('You can’t answer contest points on this assessment.');
    if (act === 'send-back') return blocked('Only risk owners and executive approvers can send the assessment back.');
    return blocked(onlyTheRaiser(pointNumber, raiserName));
  }
  if (status === 409) return blocked(contestFallback);
  /* A network failure, a timeout or a 5xx. */
  return { message: contestRetry(act, pointNumber), kind: 'retryable' };
}

/*
 * Phase 22 (22-20; 22-UI-SPEC §12, family AA1; D-10): a refused configuration change. A stale version is a conflict the
 * setting page words with the newer setting (§6.1's stale-version alert), and refused values are field errors it words at
 * each field; each falls back to the retry sentence when its details did not cross. Every refusal keeps the Admin's edits.
 */
export type ConfigurationRefusal = { message: string; kind: 'conflict' | 'field' | 'blocked' | 'retryable' };

const configurationRetry = 'We couldn’t apply that. Your changes are kept. Try again.';

/** The sentence and kind of a refused configuration change (family AA1). */
export function configurationRefusal(status?: number, reason?: ConflictReason): ConfigurationRefusal {
  if (reason === 'CONFIGURATION_CHANGED') return { message: configurationRetry, kind: 'conflict' };
  if (reason === 'CONFIGURATION_INVALID') return { message: configurationRetry, kind: 'field' };
  if (status === 403) return { message: 'CSRM’s configuration is maintained by the Admin.', kind: 'blocked' };
  return { message: configurationRetry, kind: 'retryable' };
}

/*
 * Phase 22 (22-21; 22-UI-SPEC §12, family AA2; D-19): a refused add or rename on the division and business unit lists.
 * A name a request holds is blocked with Refresh page, because the count the page showed was out of date; a name another
 * entry holds is a field error; anything else is the retry sentence. Every refusal keeps what the Admin typed. The
 * request form's rows (DIVISION_NOT_ON_LIST, BUSINESS_UNIT_NOT_ON_LIST) are requestListFieldRefusal's, below.
 */
export type ListRefusal = { message: string; kind: 'field' | 'blocked' | 'retryable'; refresh?: true };

/** The names a list refusal says: the typed name, the entry's current name for a rename, and a unit's division. */
export type ListRefusalFacts =
  | { entry: 'division'; name: string; currentName?: string }
  | { entry: 'unit'; name: string; currentName?: string; divisionName: string };

const listRetry = 'We couldn’t save that. Your input is kept. Try again.';

/** The sentence and kind of a refused list add or rename (family AA2). */
export function listRefusal(failure: { status?: number; reason?: ConflictReason; usedOn?: number }, facts: ListRefusalFacts): ListRefusal {
  if (failure.reason === 'LIST_LABEL_IN_USE') {
    const used = failure.usedOn === undefined ? 'requests' : `${failure.usedOn.toLocaleString('en-AU')} ${failure.usedOn === 1 ? 'request' : 'requests'}`;
    return { message: `“${facts.currentName ?? facts.name}” is used on ${used}, so it can’t be renamed. Retire it and add the new name.`, kind: 'blocked', refresh: true };
  }
  if (failure.reason === 'LIST_LABEL_TAKEN') {
    return {
      message: facts.entry === 'division' ? `“${facts.name}” is already a division.` : `“${facts.name}” is already a business unit in ${facts.divisionName}.`,
      kind: 'field',
    };
  }
  if (failure.status === 403) return { message: 'CSRM’s configuration is maintained by the Admin.', kind: 'blocked' };
  return { message: listRetry, kind: 'retryable' };
}

/*
 * Phase 22 (22-29; 22-UI-SPEC §12, family AA2; D-19): a request save Strapi refused because its division or business
 * unit is not on the Admin's lists, worded at that field with the value sent. The form keeps every value it holds.
 */
export type RequestListFieldRefusal = { field: 'division' | 'businessUnit'; message: string };

/** The field and sentence of a request save refused for a list value (family AA2's request form rows), or null. */
export function requestListFieldRefusal(reason: ConflictReason | undefined, sent: { division?: string; businessUnit?: string }): RequestListFieldRefusal | null {
  const division = sent.division?.trim() ?? '';
  if (reason === 'DIVISION_NOT_ON_LIST') {
    return { field: 'division', message: division ? `“${division}” isn’t on the division list any more. Choose another division.` : 'Choose another division.' };
  }
  if (reason === 'BUSINESS_UNIT_NOT_ON_LIST') {
    /* A unit sent without a division names none; the form's own §7.3 hint says what to do. */
    return { field: 'businessUnit', message: division ? `Choose a business unit in ${division}.` : 'Choose a division first.' };
  }
  return null;
}

/*
 * Phase 22 (22-22; 22-UI-SPEC §12, family AA3; D-06, D-18): a refused reference write. Reference data is the Admin's, so a
 * 403 says who maintains it; a Risk Type retired since the page loaded is named at the field with the input kept; a
 * retire or reinstate that fails otherwise is put back with Try again (22-21's words for its list entries).
 */
export type ReferenceRefusal = { message: string; kind: 'field' | 'blocked' | 'retryable' };

/** §12 AA3's reference write 403. */
export const REFERENCE_WRITE_FORBIDDEN = 'Reference data is maintained by the Admin. You can read and export it.';

/** §12 AA3's RISK_TYPE_RETIRED, naming the type; without a name, its second sentence alone. */
export function riskTypeRetiredMessage(name: string | null | undefined): string {
  const named = name?.trim();
  return named ? `“${named}” is retired. Choose an active Risk Type.` : 'Choose an active Risk Type.';
}

/** The sentence and kind of a refused retire or reinstate of a reference entry (family AA3). */
export function referenceRefusal(failure: { status?: number; reason?: ConflictReason }, facts: { act: 'retire' | 'reinstate'; name: string }): ReferenceRefusal {
  if (failure.status === 403) return { message: REFERENCE_WRITE_FORBIDDEN, kind: 'blocked' };
  if (failure.reason === 'RISK_TYPE_RETIRED') return { message: riskTypeRetiredMessage(facts.name), kind: 'field' };
  return { message: `We couldn’t ${facts.act} “${facts.name}”. It’s back where it was.`, kind: 'retryable' };
}

/*
 * Phase 22 (22-23; 22-UI-SPEC §12, family AA3; D-20): a refused shared-view act. A view no longer shared, changed since
 * the page loaded (SHARED_VIEW_CHANGED) or gone (404) is blocked with Refresh page; a new owner who isn't an active
 * Security Analyst (VIEW_OWNER_NOT_ELIGIBLE), a name the owner already uses (SAVED_VIEW_NAME_TAKEN) or a new owner at
 * the view limit (SAVED_VIEW_LIMIT) is a field error the dialog shows with the input kept; anything else puts the row
 * back with Try again.
 */
export type SharedViewAct = 'rename' | 'stop-sharing' | 'transfer' | 'undo';

export type SharedViewRefusal = { message: string; kind: 'field' | 'blocked' | 'retryable'; refresh?: true };

/** The names a shared-view refusal says: the view's name as the page showed it, the typed name, and the people. */
export type SharedViewRefusalFacts = { act: SharedViewAct; name: string; typedName?: string; ownerName?: string; newOwnerName?: string };

/** §12 AA3's stale or gone view. */
export function sharedViewChangedMessage(name: string): string {
  return `“${name}” changed since this page loaded. Refresh the page to see it now.`;
}

const sharedViewRetry: Readonly<Record<SharedViewAct, (name: string) => string>> = {
  rename: (name) => `We couldn’t rename “${name}”. It’s back where it was.`,
  'stop-sharing': (name) => `We couldn’t stop sharing “${name}”. It’s back where it was.`,
  transfer: (name) => `We couldn’t transfer “${name}”. It’s back where it was.`,
  undo: (name) => `We couldn’t undo the change to “${name}”. Try again.`,
};

/** The sentence and kind of a refused shared-view act (family AA3). */
export function sharedViewRefusal(failure: { status?: number; reason?: ConflictReason }, facts: SharedViewRefusalFacts): SharedViewRefusal {
  if (failure.reason === 'SHARED_VIEW_CHANGED' || failure.status === 404) return { message: sharedViewChangedMessage(facts.name), kind: 'blocked', refresh: true };
  if (failure.reason === 'VIEW_OWNER_NOT_ELIGIBLE') {
    const person = facts.newOwnerName ?? 'This person';
    return { message: `${person} isn’t an active Security Analyst, so they can’t own a shared view. Choose someone else.`, kind: 'field' };
  }
  if (failure.reason === 'SAVED_VIEW_NAME_TAKEN') {
    const holder = facts.act === 'transfer' ? facts.newOwnerName : facts.ownerName;
    const taken = facts.act === 'transfer' ? facts.name : facts.typedName ?? facts.name;
    return { message: `${holder ?? 'The owner'} already has a view called “${taken}”.`, kind: 'field' };
  }
  if (failure.reason === 'SAVED_VIEW_LIMIT') {
    return { message: `${facts.newOwnerName ?? 'This person'} already has 50 views of this table. Choose someone else.`, kind: 'field' };
  }
  if (failure.status === 403) return { message: 'CSRM’s configuration is maintained by the Admin.', kind: 'blocked' };
  return { message: sharedViewRetry[facts.act](facts.name), kind: 'retryable' };
}
