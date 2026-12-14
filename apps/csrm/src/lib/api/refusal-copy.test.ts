import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { closeResponseRoundRefusal, myResponseRefusal, responseDecisionRefusal, riskOwnerRefusal } from '@/features/responses/response-refusal-copy';
import { CONFLICT_REASONS, type ConflictReason } from './conflict-reasons';
import { assessmentDraftRefusalRefreshes, manualStartRefusal, requestListFieldRefusal } from './refusal-copy';
import { aiDecisionRefusalCopy, aiPolicyRefusalCopy, contestRefusal, type ContestRefusalContext, answerSaveRefusal, assessmentDraftJobFailureCopy, questionnaireJobFailureCopy, attachmentAddRefusal, attachmentAiRefusal, attachmentFileRefusal, assessmentEditRefusalMessage, releaseAndCloseRefusal, releaseAndCloseRefusalMessage, executiveApproverRefusal, decisionRefusal, downloadCheckFailedMessage, downloadFailureTitle, assignmentRefusal, noteAiInputRefusal, noteRefusal, refusalMessage, requestConflictMessage, reviewRefusal, type RefusalFamily } from './refusal-copy';

const modulePath = resolve(process.cwd(), 'src/lib/api/refusal-copy.ts');

/*
 * UI-SPEC §10.2 and §10.3, verbatim. Each family maps the served reason to its sentence; any other
 * reason, or none, reads the family's fallback, which never asks for a reload (D-22).
 */
const families: Record<RefusalFamily, { rows: Partial<Record<ConflictReason, string>>; fallback: string }> = {
  requestRevert: {
    rows: {
      REQUEST_NOT_SUBMITTED: 'Only a submitted request can return to draft, and this one is no longer submitted. Refresh the page to see where it is.',
      REQUEST_WORK_STARTED: 'Work on this request has started, so it can no longer return to draft.',
    },
    fallback: 'This request can’t return to draft in its current state.',
  },
  questionnaireRevert: {
    rows: {
      ASSESSMENT_STARTED: 'Assessment work has started, so this questionnaire can no longer return to draft.',
      REQUEST_NOT_ELIGIBLE: 'The request has moved on, so this questionnaire can no longer return to draft.',
      QUESTIONNAIRE_NOT_SUBMITTED: 'Only a submitted questionnaire can return to draft, and this one isn’t submitted. Refresh the page to see where it is.',
    },
    fallback: 'This questionnaire can’t return to draft in its current state.',
  },
  questionnaireSubmit: {
    rows: {
      QUESTIONNAIRE_INCOMPLETE: 'Some required questions are unanswered. Answer them, then submit again.',
      QUESTIONNAIRE_ALREADY_SUBMITTED: 'This questionnaire has already been submitted.',
      /* 15-UI-SPEC §11.2 (UI-D25): the analyst took it back to update it. */
      QUESTIONNAIRE_NOT_ANSWERABLE: 'A Security Analyst has taken this questionnaire back to update it, so it can’t be submitted now. Your answers are kept, and you can submit when it’s sent back to you.',
      QUESTIONNAIRE_HAS_NO_QUESTIONS: 'This questionnaire has no questions to answer.',
    },
    fallback: 'This questionnaire can’t be submitted in its current state.',
  },
  questionnaireRelease: {
    rows: {
      QUESTIONNAIRE_RELEASED: 'This questionnaire has already been released.',
      REQUEST_NOT_ELIGIBLE: 'The request has moved on, so this questionnaire can’t be released.',
      ASSESSMENT_STARTED: 'An assessment already exists for this request, so the questionnaire can’t be released.',
      QUESTIONNAIRE_HAS_NO_QUESTIONS: 'Add at least one question before you release this questionnaire.',
      DEFINITION_INVALID: 'Some questions in this questionnaire are inconsistent, so it can’t be released. Contact your administrator.',
      HISTORY_UNAVAILABLE: 'This questionnaire’s change history can’t record more changes, so it can’t be released. Contact your administrator.',
      /* 15-UI-SPEC §13, family E's addition. */
      AI_PROPOSALS_OPEN: 'This questionnaire has open AI proposals. Decide them before you release it.',
    },
    fallback: 'This questionnaire can’t be released in its current state.',
  },
  returnToReview: {
    rows: {
      ALREADY_IN_ANALYST_REVIEW: 'This questionnaire is already in analyst review. Refresh the page to see it.',
      ASSESSMENT_STARTED: 'An assessment already exists for this request, so the questionnaire can no longer return to analyst review.',
      REQUEST_NOT_ELIGIBLE: 'The request has moved on, so this questionnaire can no longer return to analyst review.',
      HISTORY_UNAVAILABLE: 'This questionnaire’s change history can’t record more changes, so it can’t return to analyst review. Contact your administrator.',
    },
    fallback: 'This questionnaire can’t return to analyst review in its current state.',
  },
  questionChange: {
    rows: {
      DEFINITION_CONFLICT: 'Another change reached this questionnaire first, so this question couldn’t be saved where you placed it. Reload the questions, then save again.',
      QUESTIONNAIRE_RELEASED: 'This questionnaire has been released. Return it to analyst review before changing its questions.',
      ASSESSMENT_STARTED: 'An assessment already exists for this request, so its questions can no longer change.',
      REQUEST_NOT_ELIGIBLE: 'The request has moved on, so this questionnaire’s questions can no longer change.',
      QUESTION_REMOVED: 'This question has been removed. Reload the questions to see the current list.',
      HISTORY_UNAVAILABLE: 'This questionnaire’s change history can’t record more changes. Contact your administrator.',
      ANSWER_DATA_INVALID: 'A stored answer to this question is invalid, so the change can’t be saved. Contact your administrator.',
    },
    fallback: 'This question can’t be saved in the questionnaire’s current state.',
  },
  questionDelete: {
    rows: {
      QUESTION_HAS_DEPENDENTS: 'Another question is shown only after this one is answered. Change or remove that question first.',
      LAST_ACTIVE_QUESTION: 'A questionnaire needs at least one question, so its last question can’t be removed.',
      QUESTION_REMOVED: 'This question has already been removed. Reload the page to see the current list.',
      /* §10.2 H: these five read as in G. */
      QUESTIONNAIRE_RELEASED: 'This questionnaire has been released. Return it to analyst review before changing its questions.',
      ASSESSMENT_STARTED: 'An assessment already exists for this request, so its questions can no longer change.',
      REQUEST_NOT_ELIGIBLE: 'The request has moved on, so this questionnaire’s questions can no longer change.',
      HISTORY_UNAVAILABLE: 'This questionnaire’s change history can’t record more changes. Contact your administrator.',
      ANSWER_DATA_INVALID: 'A stored answer to this question is invalid, so the change can’t be saved. Contact your administrator.',
    },
    fallback: 'This question can’t be removed in the questionnaire’s current state.',
  },
  questionnaireGeneration: {
    rows: {
      AI_CLASSIFICATION_ABOVE_CEILING: 'This request’s information is classified above the limit the AI provider is approved for, so it can’t be sent to the AI. The Admin sets this limit in the AI data policy.',
      AI_POLICY_NOT_CONFIGURED: 'The AI provider hasn’t been approved for any information classification yet, so nothing can be sent to it. The Admin sets this limit in the AI data policy.',
      REQUEST_NOT_ELIGIBLE: 'A questionnaire can be generated only while the request is submitted, and this request has moved on.',
      QUESTIONNAIRE_RELEASED: 'This questionnaire has been released to the Requestor, so it can’t be replaced. Return it to analyst review first.',
      /* 15-UI-SPEC §13, family I's additions (§8.3's lines). */
      AI_PROPOSALS_OPEN: 'This questionnaire has open AI proposals, so it can’t be replaced. Decide them first.',
      QUESTIONNAIRE_HAS_ANALYST_CHANGES: 'Analysts have changed this questionnaire since it was generated, so replacing it would discard their work. Use AI proposals to change it instead.',
      QUESTIONNAIRE_ANSWERED: 'The Requestor has answered this questionnaire, so it can’t be replaced. Ask the AI for follow-up questions instead.',
      OWN_REQUEST: 'A Security Analyst can’t give the AI an instruction on a request they raised. Generate without one, or ask another Security Analyst.',
    },
    fallback: 'A questionnaire can’t be generated for this request in its current state.',
  },
  /*
   * WR-205: generating an assessment draft (start or retry). Not a UI-SPEC §10.2 family: its refusals read the
   * card's own precondition (§12.2) and the §10.2 E and F wording for an assessment that already exists, and the
   * fallback follows §10.2's pattern, so a draft refusal never says the assessment changed (D-22).
   */
  assessmentDraft: {
    rows: {
      AI_CLASSIFICATION_ABOVE_CEILING: 'This request’s information is classified above the limit the AI provider is approved for, so it can’t be sent to the AI. The Admin sets this limit in the AI data policy.',
      AI_POLICY_NOT_CONFIGURED: 'The AI provider hasn’t been approved for any information classification yet, so nothing can be sent to it. The Admin sets this limit in the AI data policy.',
      QUESTIONNAIRE_NOT_SUBMITTED: 'Draft generation can begin only after the linked questionnaire is submitted.',
      ASSESSMENT_STARTED: 'An assessment already exists for this request, so a draft can’t be generated.',
      /* 22-UI-SPEC pilot amendment 4 (rulings 17, 27): the two reasons 22-14 adds to generate assessment's and retry's 409s. */
      REQUEST_NOT_ELIGIBLE: 'An assessment draft can’t be generated for this questionnaire in its current state. Refresh the page to see where it is.',
      ASSESSMENT_DRAFT_IN_PROGRESS: 'A generation is running for this request. Wait for it to finish or fail.',
      /* 15-UI-SPEC §13, the draft card's addition. */
      AI_PROPOSALS_OPEN: 'The questionnaire has open AI proposals. Decide them before you generate the draft.',
    },
    fallback: 'An assessment draft can’t be generated for this questionnaire in its current state.',
  },
  /* K. Request assignment (13-UI-SPEC §7.4): the sentences that name nobody; assignmentRefusal fills the names. */
  requestAssignment: {
    rows: {
      OWN_REQUEST: 'A Security Analyst can’t pick up or assign a request they raised. Another Security Analyst picks it up.',
      REQUEST_NOT_SUBMITTED: 'This request is a draft now, so its assignment can’t change. Refresh the page to see where it is.',
      ASSIGNMENT_REQUIRED: 'A released request keeps an assigned Security Analyst. Reassign it instead.',
    },
    fallback: 'This request’s assignment can’t change in its current state.',
  },
  /* L. Add a note (13-UI-SPEC §9.5): the two refusals that name a rule; noteRefusal adds the status sentences. */
  requestNotes: {
    rows: {
      NOTES_CLOSED: 'Notes are closed on this request now, so your note wasn’t added. Your text is kept below.',
      NOTES_LIMIT_REACHED: 'This request has reached its limit of 500 notes, so your note wasn’t added.',
    },
    fallback: 'You can’t add notes to this request.',
  },
  /* M. Mark a note as changing the AI inputs (13-UI-SPEC §10.4): OWN_REQUEST names its rule; every 409 reads the fallback. */
  noteAiInput: {
    rows: {
      OWN_REQUEST: 'A Security Analyst can’t change the AI inputs of a request they raised.',
    },
    fallback: 'This note’s mark can’t change now. Refresh the page.',
  },
};

const familyNames = Object.keys(families) as RefusalFamily[];

describe('AI data policy refusal copy', () => {
  it('names the request classification and approved limit when served', () => {
    expect(aiPolicyRefusalCopy('AI_CLASSIFICATION_ABOVE_CEILING', { requestClassification: 'Restricted', ceiling: 'Public' }))
      .toBe('This request’s information is classified Restricted, above the Public limit the AI provider is approved for, so it can’t be sent to the AI. The Admin sets this limit in the AI data policy.');
  });
  /*
   * WR-408, IN-303 (12-UI-SPEC §11.3, D-28): a refusal at enqueue reads §11.1's description, never the §11.2 sentence
   * of a job that ran ("now classified", "nothing was sent"). Without the policy's details it keeps §11.1's words,
   * and the cards supply the details from the policy as it stands (see the card tests).
   */
  it('uses §11.1’s fixed refusal, never the job failure sentence, when policy details are absent', () => {
    expect(aiPolicyRefusalCopy('AI_CLASSIFICATION_ABOVE_CEILING')).toBe('This request’s information is classified above the limit the AI provider is approved for, so it can’t be sent to the AI. The Admin sets this limit in the AI data policy.');
    expect(aiPolicyRefusalCopy('AI_CLASSIFICATION_ABOVE_CEILING', { requestClassification: 'Restricted', ceiling: null })).toBe(aiPolicyRefusalCopy('AI_CLASSIFICATION_ABOVE_CEILING'));
    expect(aiPolicyRefusalCopy('AI_CLASSIFICATION_ABOVE_CEILING')).not.toMatch(/now classified|nothing was sent/);
    for (const family of ['questionnaireGeneration', 'assessmentDraft'] as const) {
      expect(refusalMessage(family, 'AI_CLASSIFICATION_ABOVE_CEILING')).toBe(aiPolicyRefusalCopy('AI_CLASSIFICATION_ABOVE_CEILING'));
      expect(refusalMessage(family, 'AI_POLICY_NOT_CONFIGURED')).toBe(aiPolicyRefusalCopy('AI_POLICY_NOT_CONFIGURED'));
    }
    expect(aiPolicyRefusalCopy('AI_POLICY_NOT_CONFIGURED')).toBe(families.assessmentDraft.rows.AI_POLICY_NOT_CONFIGURED);
  });
});

describe('refusal copy by action and reason (UI-SPEC §10.2)', () => {
  for (const family of familyNames) {
    const { rows, fallback } = families[family];

    it.each(Object.entries(rows) as [ConflictReason, string][])(`${family}: %s reads its §10.2 sentence`, (reason, copy) => {
      expect(refusalMessage(family, reason)).toBe(copy);
    });

    it(`${family}: no reason, or a reason the family does not list, reads the fallback`, () => {
      expect(refusalMessage(family)).toBe(fallback);
      expect(refusalMessage(family, undefined)).toBe(fallback);
      for (const reason of CONFLICT_REASONS.filter((code) => !(code in rows))) {
        expect(refusalMessage(family, reason), `${family} ${reason}`).toBe(fallback);
      }
    });
  }

  it('reads the request revert sentences the tracer names', () => {
    expect(refusalMessage('requestRevert', 'REQUEST_WORK_STARTED')).toBe('Work on this request has started, so it can no longer return to draft.');
    expect(refusalMessage('requestRevert')).toBe('This request can’t return to draft in its current state.');
  });

  it('gives a request conflict outside the D-22 families the §10.3 sentence', () => {
    expect(requestConflictMessage).toBe('This request can’t be saved in its current state.');
  });
});

describe('answer save refusal (UI-SPEC §10.2 C and §6.1)', () => {
  it.each([
    ['QUESTIONNAIRE_NOT_ANSWERABLE', 'A Security Analyst has taken this questionnaire back to update it, so your latest answers weren’t saved. They’re kept on this page, and you can carry on when it’s sent back to you.'],
    ['QUESTIONNAIRE_ALREADY_SUBMITTED', 'This questionnaire has already been submitted, so your latest answers weren’t saved. Refresh the page to see the submitted answers.'],
    ['QUESTIONNAIRE_HAS_NO_QUESTIONS', 'This questionnaire has no questions to answer.'],
  ] as const)('a 409 %s is blocked with its sentence', (reason, message) => {
    expect(answerSaveRefusal(409, reason)).toEqual({ message, failure: 'blocked' });
  });

  it('a 409 with no reason, or one the save does not list, is blocked with the fallback', () => {
    const fallback = { message: 'Your answers can’t be saved in this questionnaire’s current state.', failure: 'blocked' };
    expect(answerSaveRefusal(409)).toEqual(fallback);
    expect(answerSaveRefusal(409, 'QUESTION_REMOVED')).toEqual(fallback);
  });

  it('a 403 is blocked and asks for a refresh, not a permission', () => {
    expect(answerSaveRefusal(403)).toEqual({
      message: 'You can’t save answers to this questionnaire right now. Refresh the page to see its current state.',
      failure: 'blocked',
    });
  });

  it('a 400 is retryable: the answers need attention', () => {
    expect(answerSaveRefusal(400)).toEqual({ message: 'Some answers need attention before they can be saved.', failure: 'retryable' });
  });

  it('a 404 is blocked: the questionnaire is gone, so retrying cannot help', () => {
    expect(answerSaveRefusal(404)).toEqual({ message: 'This questionnaire is no longer available.', failure: 'blocked' });
  });

  it.each([500, 502, 503, 504, undefined])('a %s or a transport failure is retryable', (status) => {
    expect(answerSaveRefusal(status)).toEqual({ message: 'The questionnaire service is unavailable. Please try again later.', failure: 'retryable' });
  });
});

describe('refusal copy module (UI-SPEC §10.3)', () => {
  const source = () => readFileSync(modulePath, 'utf8');

  it('never asks for a reload in the old words', () => {
    /*
     * Phase 17.1 (record 1 "The assessment-side reasons", approved): ASSESSMENT_CHANGED serves Phase 10's own sentence,
     * once, for the assessment and Risk saves alone; no family and no other sentence asks for a reload.
     */
    const assessmentChanged = 'This assessment changed. Reload and try again.';
    expect(source().split(assessmentChanged).length - 1).toBe(1);
    expect(source().split(assessmentChanged).join('')).not.toMatch(/Reload and try again/);
    expect(source()).not.toMatch(/changed while you were editing/);
  });

  it('is zod-free, has no directive and imports only the reason type', () => {
    const text = source();
    expect(text).not.toMatch(/['"]use (server|client)['"]/);
    expect(text).not.toMatch(/from ['"]zod['"]/);
    const imports = text.match(/^import .*$/gm) ?? [];
    expect(imports).toEqual([expect.stringMatching(/^import type \{ ConflictReason \} from '\.\/conflict-reasons';$/)]);
  });

  it('uses the typographic apostrophe in every sentence', () => {
    const sentences = familyNames.flatMap((family) => [refusalMessage(family), ...CONFLICT_REASONS.map((reason) => refusalMessage(family, reason))]);
    for (const sentence of sentences) expect(sentence).not.toContain("'");
  });
});

/* 12-UI-SPEC §6.3 family J, UI-D12 and the G-14 addition, verbatim. */
describe('aiDecisionRefusalCopy', () => {
  it.each([
    [{ status: 409, reason: 'ASSESSMENT_NOT_MUTABLE' }, 'This assessment can no longer be changed, so your review wasn’t recorded. Refresh the page to see its current state.', 'blocked'],
    /* 15-UI-SPEC §13 (UI-D29): family J reads Q2's neutral sentence. */
    [{ status: 409, reason: 'AI_PROPOSAL_ALREADY_DECIDED' }, 'This proposal is no longer open. Refresh the page to see where it stands.', 'blocked'],
    [{ status: 409, reason: 'AI_SUGGESTION_CONTROL_CHANGED' }, 'The planned control has changed since it was added, so it stays. Remove it from the risk if it should go.', 'blocked'],
    [{ status: 409, reason: 'AI_ACCEPT_WITH_PLANNED_CONTROL' }, 'This Risk has a planned control, so the AI’s proposed Accept can’t be confirmed. Change the treatment action to Treat, or remove the planned control.', 'blocked'],
    /* WR-103: the review history can't take the decision, so it is refused; retrying can't help. */
    [{ status: 409, reason: 'AI_RUN_RECORD_UNAVAILABLE' }, 'The review history of this assessment’s AI proposals can’t record more changes, so your review wasn’t recorded. Contact your administrator.', 'blocked'],
    /* Phase 17.1 (BE2-11; record 1 "The assessment-side reasons"): a proposal whose values fail the risk's validation, or past a limit, is not stale. */
    [{ status: 409, reason: 'AI_PROPOSAL_NOT_APPLICABLE' }, 'This AI proposal’s values can’t be applied to the risk as they are, so nothing was recorded. Change the risk yourself instead.', 'blocked'],
    [{ status: 409, reason: 'RISK_LIMIT_REACHED' }, 'This assessment holds as many risks as it can, so nothing was added.', 'blocked'],
    [{ status: 400 }, 'This proposal is no longer on the assessment. Refresh the page to see the current proposals.', 'blocked'],
    [{ status: 403 }, 'You can’t review AI proposals on this assessment.', 'blocked'],
    [{ status: 404 }, 'This assessment is no longer available.', 'blocked'],
    [{ status: 409 }, 'Your review can’t be recorded in this assessment’s current state.', 'blocked'],
    [{ status: 409, reason: 'REQUEST_WORK_STARTED' }, 'Your review can’t be recorded in this assessment’s current state.', 'blocked'],
    [{}, 'We couldn’t record your review. Try again.', 'retryable'],
    [{ status: 503 }, 'We couldn’t record your review. Try again.', 'retryable'],
  ] as const)('maps %j to its sentence and kind', (failure, text, kind) => {
    expect(aiDecisionRefusalCopy(failure)).toEqual({ text, kind });
  });
});

/*
 * WR-103: an edit of an AI-proposed field is recorded in the review history of the assessment's AI proposals, so a
 * history that can't take the record refuses the save. The analyst is told why and whom to contact, never that the
 * assessment changed; any other conflict keeps the save's own sentence.
 */
/* 15-UI-SPEC §13: the additions to 10 §12.4 (the questionnaire job) and the draft job's failure. */
describe('generation job failure additions', () => {
  it('reads the questionnaire job’s two Phase 15 codes', () => {
    expect(questionnaireJobFailureCopy('AI_PROPOSALS_OPEN')).toBe('AI proposals were opened before the replacement finished, so the questionnaire wasn’t replaced.');
    expect(questionnaireJobFailureCopy('QUESTIONNAIRE_HAS_ANALYST_CHANGES')).toBe('An analyst changed the questionnaire before the replacement finished, so it wasn’t replaced.');
    expect(questionnaireJobFailureCopy('QUESTIONNAIRE_ANSWERED')).toBeNull();
    expect(questionnaireJobFailureCopy(null)).toBeNull();
  });

  it('reads the draft job’s Phase 15 code', () => {
    expect(assessmentDraftJobFailureCopy('AI_PROPOSALS_OPEN')).toBe('AI proposals were opened on the questionnaire before the draft finished, so no draft was made. Decide them, then generate the draft again.');
    expect(assessmentDraftJobFailureCopy('constructor')).toBeNull();
  });

  it('never imports the Phase 15 module, so families Q1 to Q3 stay off the Requestor’s request page (B-1)', () => {
    expect(readFileSync(modulePath, 'utf8')).not.toMatch(/questionnaire-ai/);
  });

  it('never imports or repeats Phase 16’s family R, so the Requestor’s request page does not grow (B-1)', () => {
    const source = readFileSync(modulePath, 'utf8');
    expect(source).not.toMatch(/risk-curation/);
    expect(source).not.toContain('This risk has been withdrawn');
  });

  it('keeps Phase 17’s families U1 and U2 in the response stage’s own module, so the Requestor’s request page does not grow (B-1; 17-15)', () => {
    /*
     * Phase 17.1 (record 1, approved decision 18): the Risk save's OWNER_IS_ASSIGNED_ANALYST reads U1's sentence without
     * its name, once, through assessmentEditRefusalMessage alone; family U1 itself stays out of this module.
     */
    const ownerIsAssignedAnalyst = 'That person is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.';
    expect(readFileSync(modulePath, 'utf8').split(ownerIsAssignedAnalyst).length - 1).toBe(1);
    const source = readFileSync(modulePath, 'utf8').split(ownerIsAssignedAnalyst).join('');
    expect(source).not.toMatch(/features\/responses/);
    for (const sentence of ['is the Security Analyst assigned to this request, so they can’t own its risks', 'release it for response', 'Round ']) expect(source).not.toContain(sentence);
  });

  it('keeps Phase 17’s family U4 in the response stage’s own module too (B-1; 17-16)', () => {
    const source = readFileSync(modulePath, 'utf8');
    for (const sentence of ['decide responses on this assessment', 'so this can’t be undone here', 'proposals closed without a decision', 'This proposal has already been decided']) expect(source).not.toContain(sentence);
  });
});

describe('assessmentEditRefusalMessage', () => {
  it('names the review history and whom to contact for AI_RUN_RECORD_UNAVAILABLE', () => {
    expect(assessmentEditRefusalMessage('AI_RUN_RECORD_UNAVAILABLE'))
      .toBe('The review history of this assessment’s AI proposals can’t record more changes, so your changes weren’t saved. Contact your administrator.');
  });

  /* Phase 17.1 (carried W-1; record 1 "The assessment-side reasons" and "The sentences the existing reasons read on the save paths"), verbatim. */
  const saveReasons: Partial<Record<ConflictReason, string>> = {
    ASSESSMENT_CHANGED: 'This assessment changed. Reload and try again.',
    ASSESSMENT_RECORD_UNAVAILABLE: 'This assessment’s record can’t take changes, so your change wasn’t saved. An administrator needs to repair it.',
    ASSESSMENT_NOT_MUTABLE: 'This assessment can no longer be changed, so your change wasn’t saved. Refresh the page to see its current state.',
    RESPONSE_ROUND_OPEN: 'A response round is open, so the assessment can’t change until it’s closed.',
    ACTOR_IS_RISK_OWNER: 'You’re a risk owner on this assessment, so another Security Analyst makes this change.',
    OWNER_NOT_ELIGIBLE: 'That person can’t be named here. Choose someone else.',
    OWNER_IS_ASSIGNED_ANALYST: 'That person is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.',
    /* Phase 17.1 (17.1-06; 17.1-UI-SPEC §12 V2; decision 15): the guard's executive approver rule, on every content save. */
    ACTOR_IS_EXECUTIVE_APPROVER: 'You’re an executive approver on this assessment, so another Security Analyst makes this change.',
    /* Phase 17.1 (17.1-07; record 1's save-path sentence, new decision 18): the acceptance-round lock, on every content save. */
    ACCEPTANCE_ROUND_OPEN: 'An acceptance round is open, so the assessment can’t change until you recall it.',
    /* Phase 17.1 (17.1-10; 17.1-UI-SPEC §12 V6; new decision 18): the exemption fields, which only release and close writes. */
    DECISION_FIELD_NOT_WRITABLE: 'The exemption is recorded from the executive approver’s decision at release, so it can’t be set here.',
    // 22-22 (§12 AA3): the field names the type (riskTypeRetiredMessage); without a name, its second sentence.
    RISK_TYPE_RETIRED: 'Choose an active Risk Type.',
  };

  it.each(Object.entries(saveReasons))('reads %s’s own sentence on a save', (reason, sentence) => {
    expect(assessmentEditRefusalMessage(reason as ConflictReason)).toBe(sentence);
  });

  /*
   * Phase 17.1 (17.1-06): EXECUTIVE_APPROVER_NOT_ELIGIBLE and EXECUTIVE_APPROVER_NOT_NEEDED word the person, the risk number
   * and the served reason (V2), which the save does not hold; 17.1-14 words them from its form, so none here.
   */
  it('leaves the executive approver naming refusals to the plan that holds their values', () => {
    expect(assessmentEditRefusalMessage('EXECUTIVE_APPROVER_NOT_ELIGIBLE')).toBeUndefined();
    expect(assessmentEditRefusalMessage('EXECUTIVE_APPROVER_NOT_NEEDED')).toBeUndefined();
  });

  it('leaves every other conflict, or none, to the save’s own sentence', () => {
    expect(assessmentEditRefusalMessage()).toBeUndefined();
    for (const reason of CONFLICT_REASONS.filter((code) => code !== 'AI_RUN_RECORD_UNAVAILABLE' && !(code in saveReasons))) {
      expect(assessmentEditRefusalMessage(reason), reason).toBeUndefined();
    }
  });
});

/*
 * Phase 17.1 (17.1-10; carried W-1's release share; record 3's table; the pilot's ruling (g)): release and close's own
 * sentences, verbatim. RELEASE_NOT_CONFIRMED is record 3's approved copy; ASSESSMENT_NOT_MUTABLE reads Phase 10's
 * locked-assessment sentence on the release route, never the save path's; the readiness and token refusals are 17.1-14's.
 */
describe('releaseAndCloseRefusalMessage', () => {
  const releaseReasons: Partial<Record<ConflictReason, string>> = {
    RELEASE_NOT_CONFIRMED: 'We couldn’t confirm the release and close. Refresh the page to see where the request stands.',
    ASSESSMENT_CHANGED: 'This assessment changed. Reload and try again.',
    ASSESSMENT_RECORD_UNAVAILABLE: 'This assessment’s record can’t take changes, so your change wasn’t saved. An administrator needs to repair it.',
    ASSESSMENT_NOT_MUTABLE: 'This assessment can no longer be changed in its current state.',
  };

  it.each(Object.entries(releaseReasons))('reads %s’s own sentence on release and close', (reason, sentence) => {
    expect(releaseAndCloseRefusalMessage(reason as ConflictReason)).toBe(sentence);
  });

  it('shares the save path’s sentences for the request changed or lost, and not its locked one', () => {
    expect(releaseAndCloseRefusalMessage('ASSESSMENT_CHANGED')).toBe(assessmentEditRefusalMessage('ASSESSMENT_CHANGED'));
    expect(releaseAndCloseRefusalMessage('ASSESSMENT_RECORD_UNAVAILABLE')).toBe(assessmentEditRefusalMessage('ASSESSMENT_RECORD_UNAVAILABLE'));
    expect(releaseAndCloseRefusalMessage('ASSESSMENT_NOT_MUTABLE')).not.toBe(assessmentEditRefusalMessage('ASSESSMENT_NOT_MUTABLE'));
  });

  it('leaves every other reason, or none, to the release’s own sentence', () => {
    expect(releaseAndCloseRefusalMessage()).toBeUndefined();
    for (const reason of CONFLICT_REASONS.filter((code) => !(code in releaseReasons))) {
      expect(releaseAndCloseRefusalMessage(reason), reason).toBeUndefined();
    }
  });
});

/* 13-UI-SPEC §7.4, family K, verbatim: each sentence with its kind. */
describe('assignmentRefusal (family K)', () => {
  const blocked = (message: string) => ({ message, kind: 'blocked' });

  it('names who holds the request now when the assignment changed, or says it went back to the queue', () => {
    expect(assignmentRefusal('ASSIGNMENT_CHANGED', { holderName: 'Second Analyst' }, 409))
      .toEqual(blocked('Second Analyst now holds this request, so your change wasn’t made.'));
    expect(assignmentRefusal('ASSIGNMENT_CHANGED', { holderName: null }, 409))
      .toEqual(blocked('This request was returned to the queue, so your change wasn’t made.'));
  });

  it('names the analyst who can’t be assigned', () => {
    expect(assignmentRefusal('ASSIGNEE_NOT_ELIGIBLE', { targetName: 'Inactive Analyst' }, 409))
      .toEqual(blocked('Inactive Analyst can’t be assigned this request. Choose another Security Analyst.'));
  });

  it.each([
    ['OWN_REQUEST', 403, 'A Security Analyst can’t pick up or assign a request they raised. Another Security Analyst picks it up.'],
    ['REQUEST_NOT_SUBMITTED', 409, 'This request is a draft now, so its assignment can’t change. Refresh the page to see where it is.'],
    ['ASSIGNMENT_REQUIRED', 409, 'A released request keeps an assigned Security Analyst. Reassign it instead.'],
  ] as const)('reads %s’s sentence', (reason, status, message) => {
    expect(assignmentRefusal(reason, {}, status)).toEqual(blocked(message));
  });

  it('reads the status sentences when no assignment reason was served', () => {
    expect(assignmentRefusal(undefined, {}, 403)).toEqual(blocked('You can’t change who this request is assigned to.'));
    expect(assignmentRefusal(undefined, {}, 404)).toEqual(blocked('This request is no longer available.'));
    expect(assignmentRefusal(undefined, {}, 409)).toEqual(blocked('This request’s assignment can’t change in its current state.'));
    expect(assignmentRefusal('QUESTION_REMOVED', {}, 409)).toEqual(blocked('This request’s assignment can’t change in its current state.'));
    for (const status of [undefined, 500, 502, 503]) {
      expect(assignmentRefusal(undefined, {}, status)).toEqual({ message: 'We couldn’t change the assignment. Try again.', kind: 'retryable' });
    }
  });

  it('never speaks of accepting or releasing an assessment, and uses the typographic apostrophe', () => {
    const sentences = [
      ...CONFLICT_REASONS.map((reason) => assignmentRefusal(reason, { holderName: 'Bob Doe', targetName: 'Bob Doe' }, 409).message),
      ...CONFLICT_REASONS.map((reason) => assignmentRefusal(reason, { holderName: null }, 403).message),
      ...[undefined, 403, 404, 409, 500].map((status) => assignmentRefusal(undefined, {}, status).message),
    ];
    /*
     * IN-503: any case and any form (accept, accepted, Release, released, Releasing), less the one sanctioned phrase
     * (13-UI-SPEC §7.4, ASSIGNMENT_REQUIRED), which names a released request rather than releasing anything.
     */
    const sanctioned = 'A released request keeps an assigned Security Analyst';
    expect(sentences).toContain('A released request keeps an assigned Security Analyst. Reassign it instead.');
    for (const sentence of sentences) {
      expect(sentence.split(sanctioned).join(' ')).not.toMatch(/accept|releas/i);
      expect(sentence).not.toContain("'");
    }
  });
});

/* 13-UI-SPEC §9.5, family L, verbatim: each sentence with its kind. */
describe('noteRefusal (family L)', () => {
  it('reads the closed-window sentence, which keeps the text below, and the limit sentence', () => {
    expect(noteRefusal('NOTES_CLOSED', 409)).toEqual({ kind: 'blocked', message: 'Notes are closed on this request now, so your note wasn’t added. Your text is kept below.' });
    expect(noteRefusal('NOTES_LIMIT_REACHED', 409)).toEqual({ kind: 'blocked', message: 'This request has reached its limit of 500 notes, so your note wasn’t added.' });
  });

  /*
   * IN-401 (13-UI-SPEC §9.5): a 400 is about the note's text, so it reads as a field error under the composer, which the
   * person can fix, never as the 403 permission sentence.
   */
  it('reads a 400 as a field error about the note’s text, not the permission sentence (IN-401)', () => {
    expect(noteRefusal(undefined, 400)).toEqual({
      kind: 'field', message: 'This note can’t be added as written. Check its length and remove any hidden formatting characters.',
    });
  });

  it('reads the status sentences when no notes reason was served', () => {
    expect(noteRefusal(undefined, 403)).toEqual({ kind: 'blocked', message: 'You can’t add notes to this request.' });
    expect(noteRefusal('OWN_REQUEST', 403)).toEqual({ kind: 'blocked', message: 'You can’t add notes to this request.' });
    expect(noteRefusal(undefined, 404)).toEqual({ kind: 'not-found', message: 'This request is no longer available.' });
    expect(noteRefusal(undefined, 409)).toEqual({ kind: 'blocked', message: 'You can’t add notes to this request.' });
    expect(noteRefusal('QUESTION_REMOVED', 409)).toEqual({ kind: 'blocked', message: 'You can’t add notes to this request.' });
    for (const status of [undefined, 500, 502, 503]) {
      expect(noteRefusal(undefined, status)).toEqual({ kind: 'retryable', message: 'We couldn’t add your note. Try again.' });
    }
  });

  it('uses the typographic apostrophe', () => {
    for (const status of [undefined, 400, 403, 404, 409, 500]) {
      for (const reason of [undefined, ...CONFLICT_REASONS]) expect(noteRefusal(reason, status).message).not.toContain("'");
    }
  });
});

/* 13-UI-SPEC §10.4, family M, verbatim: each sentence with its kind. */
describe('noteAiInputRefusal (family M)', () => {
  it('reads the requesting analyst’s sentence for OWN_REQUEST', () => {
    expect(noteAiInputRefusal('OWN_REQUEST', 403)).toEqual({ kind: 'blocked', message: 'A Security Analyst can’t change the AI inputs of a request they raised.' });
  });

  it('reads the status sentences, with every 409 the blocked sentence', () => {
    expect(noteAiInputRefusal(undefined, 403)).toEqual({ kind: 'blocked', message: 'You can’t change the AI inputs on this request.' });
    expect(noteAiInputRefusal(undefined, 404)).toEqual({ kind: 'blocked', message: 'This note is no longer available. Refresh the page.' });
    for (const reason of ['NOTES_CLOSED', 'HISTORY_UNAVAILABLE', 'QUESTION_REMOVED', undefined] as const) {
      expect(noteAiInputRefusal(reason, 409)).toEqual({ kind: 'blocked', message: 'This note’s mark can’t change now. Refresh the page.' });
    }
    for (const status of [undefined, 500, 502, 503]) {
      expect(noteAiInputRefusal(undefined, status)).toEqual({ kind: 'retryable', message: 'We couldn’t change the mark. Try again.' });
    }
  });

  it('uses the typographic apostrophe', () => {
    for (const status of [undefined, 400, 403, 404, 409, 500]) {
      for (const reason of [undefined, ...CONFLICT_REASONS]) expect(noteAiInputRefusal(reason, status).message).not.toContain("'");
    }
  });
});

/*
 * 14-UI-SPEC §8.1, family N: a refused file names what is wrong and what to do next. The malware row carries the
 * detection name the transport kept from the 422 (Orchestrator Confirmations).
 */
describe('attachmentAddRefusal (family N)', () => {
  it('names the malware a 422 found, verbatim, as a refusal', () => {
    expect(attachmentAddRefusal({ status: 422, reason: 'ATTACHMENT_MALWARE_FOUND', detection: 'Csrm.Test.Signature' })).toEqual({
      message: 'This file contains malware (Csrm.Test.Signature) and wasn’t added. Don’t open it again, and contact your IT service desk, because your device may be affected.',
      kind: 'refused',
      offerNewNote: false,
    });
  });
});

/* 14-UI-SPEC §1.2's lines, which family N reads for the lifetime bound and an unconfigured file store. */
const lifetimeLimitLine = 'This request has reached the most files it can keep, counting removed ones, so no more can be added.';
const notConfiguredLine = 'Files can’t be added right now because file storage isn’t set up. Contact your administrator.';

/* 14-UI-SPEC §8.1, family N, every row verbatim. */
describe('attachmentAddRefusal (family N, every row)', () => {
  const tooLarge = 'Files can be up to 25 MB, and this one is 30.0 MB. Make it smaller or split it, then add it again.';

  it.each([
    [415, 'ATTACHMENT_TYPE_NOT_ALLOWED', 'This type of file can’t be added. Add a PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), CSV, text (.txt), PNG or JPEG file.'],
    [415, 'ATTACHMENT_CONTENT_MISMATCH', 'This file’s content doesn’t match its name. Check it’s the file you meant, save it in its real format and add it again.'],
    [415, 'ATTACHMENT_MACRO_ENABLED', 'This file contains macros, so it can’t be added. Save it as .docx, .xlsx or .pptx and add it again.'],
    [415, 'ATTACHMENT_ENCRYPTED', 'This file is password-protected, so it can’t be checked for malware. Remove the password and add it again.'],
    [415, 'ATTACHMENT_LEGACY_OFFICE', 'This is an older Office format. Save it as .docx, .xlsx or .pptx and add it again.'],
    [413, 'ATTACHMENT_TOO_LARGE', tooLarge],
    [400, 'ATTACHMENT_EMPTY', 'This file is empty. Check it’s the file you meant and choose it again.'],
    [409, 'ATTACHMENT_LIMIT_REACHED', 'This request already has 20 files. Remove a file to add another.'],
    [409, 'ATTACHMENT_LIFETIME_LIMIT_REACHED', lifetimeLimitLine],
    [409, 'ATTACHMENTS_NOT_CONFIGURED', notConfiguredLine],
    [409, 'ATTACHMENTS_CLOSED', 'Files closed when the assessment was released, so this file wasn’t added.'],
    [409, 'REQUEST_NOT_SUBMITTED', 'This request is a draft now, so files can’t be added. Refresh the page to see where it is.'],
  ] as const)('a %s %s reads its sentence as a refusal', (status, reason, message) => {
    expect(attachmentAddRefusal({ status, reason, sizeLabel: '30.0 MB' })).toEqual({ message, kind: 'refused', offerNewNote: false });
  });

  it.each([
    ['ATTACHMENT_NOTE_REQUIRED', 'This request has been submitted, so files are added with a note. Add the file from the note box.'],
    ['ATTACHMENT_NOTE_INVALID', 'This note can no longer take files. Add the file with a new note.'],
  ] as const)('%s offers Add with a new note', (reason, message) => {
    expect(attachmentAddRefusal({ status: 409, reason })).toEqual({ message, kind: 'refused', offerNewNote: true });
  });

  it('reads an unreasoned 413 as the too-large sentence (14-RESEARCH Pitfall 9)', () => {
    expect(attachmentAddRefusal({ status: 413, sizeLabel: '30.0 MB' })).toEqual({ message: tooLarge, kind: 'refused', offerNewNote: false });
  });

  it('keeps the too-large and malware words when the size or the detection is unknown', () => {
    expect(attachmentAddRefusal({ status: 413 }).message).toBe('Files can be up to 25 MB. Make it smaller or split it, then add it again.');
    expect(attachmentAddRefusal({ status: 422, reason: 'ATTACHMENT_MALWARE_FOUND' }).message).toBe(
      'This file contains malware and wasn’t added. Don’t open it again, and contact your IT service desk, because your device may be affected.',
    );
  });

  it('reads the 400, 403 and 404 rows by status', () => {
    expect(attachmentAddRefusal({ status: 400 })).toEqual({ message: 'This file couldn’t be added. Choose it again.', kind: 'refused', offerNewNote: false });
    expect(attachmentAddRefusal({ status: 403 })).toEqual({ message: 'You can’t add files to this request.', kind: 'refused', offerNewNote: false });
    expect(attachmentAddRefusal({ status: 403, reason: 'OWN_REQUEST' })).toEqual({ message: 'You can’t add files to this request.', kind: 'refused', offerNewNote: false });
    /* The request is gone: the page shows its not-found state on refresh. */
    expect(attachmentAddRefusal({ status: 404 })).toEqual({ message: 'This request is no longer available.', kind: 'blocked', offerNewNote: false });
  });

  it('reads an unlisted 409 as the 403 sentence and any other unreasoned 4xx as the 400 sentence', () => {
    expect(attachmentAddRefusal({ status: 409 }).message).toBe('You can’t add files to this request.');
    expect(attachmentAddRefusal({ status: 409, reason: 'NOTES_CLOSED' }).message).toBe('You can’t add files to this request.');
    expect(attachmentAddRefusal({ status: 415 }).message).toBe('This file couldn’t be added. Choose it again.');
    expect(attachmentAddRefusal({ status: 422 }).message).toBe('This file couldn’t be added. Choose it again.');
  });

  it.each([undefined, 500, 502, 503, 504])('a %s or a transport failure is retryable', (status) => {
    expect(attachmentAddRefusal({ status })).toEqual({ message: 'We couldn’t add this file. Try again.', kind: 'retryable', offerNewNote: false });
  });

  /* The stage B amendment (2026-10-11; 14-UI-SPEC §8.1's dated rows): two refusals with a next step, and a busy queue to retry. */
  it.each([
    ['ATTACHMENT_UNSUPPORTED_STRUCTURE', 'This file is packaged in a way CSRM can’t check. Open it, save a fresh copy, then add the new copy.'],
    ['ATTACHMENT_ACTIVE_CONTENT', 'This file contains active content, such as linked objects or ActiveX controls, so it can’t be added. Remove it, save the file and add it again.'],
  ] as const)('a 415 %s reads its sentence as a refusal', (reason, message) => {
    expect(attachmentAddRefusal({ status: 415, reason })).toEqual({ message, kind: 'refused', offerNewNote: false });
  });

  it('reads a 503 ATTACHMENT_BUSY as the busy sentence, retryable with Retry', () => {
    expect(attachmentAddRefusal({ status: 503, reason: 'ATTACHMENT_BUSY' })).toEqual({ message: 'CSRM is busy checking other files. Try again in a moment.', kind: 'retryable', offerNewNote: false });
  });
});

/*
 * 14-UI-SPEC §8.2, family O, every row verbatim, pinned per action (IN-606): a refused download, removal or restore reads
 * a sentence that answers the action taken (WR-503; amended on 2026-10-11 in stage B). Each action's rows are the reasons
 * Strapi serves for it (request-attachments.ts): the download 409 ATTACHMENT_QUARANTINED, ATTACHMENT_BLOCKED,
 * ATTACHMENT_REMOVED, ATTACHMENT_INTEGRITY_FAILED and ATTACHMENT_UNAVAILABLE; the removal 403 NOT_UPLOADER and 409
 * ATTACHMENTS_CLOSED and REQUEST_NOT_SUBMITTED; the restore 403 NOT_REMOVER and 409 ATTACHMENTS_CLOSED,
 * REQUEST_NOT_SUBMITTED, ATTACHMENT_BLOCKED, ATTACHMENT_LIMIT_REACHED and HISTORY_UNAVAILABLE; and for each a reasonless
 * 403 from the policy, a 404, and a 400 for a malformed call.
 */
describe('attachmentFileRefusal (family O)', () => {
  const statuses = [undefined, 400, 403, 404, 409, 413, 415, 422, 500, 503];
  const everySentence = (action: 'download' | 'remove' | 'restore') =>
    statuses.flatMap((status) => [undefined, ...CONFLICT_REASONS].map((reason) => attachmentFileRefusal(action, { status, reason }).message));

  describe('a refused download', () => {
    it.each([
      ['ATTACHMENT_QUARANTINED', 'This file is still waiting for its malware check. Try again later.'],
      ['ATTACHMENT_BLOCKED', 'Malware was found in this file, so it can’t be downloaded.'],
      ['ATTACHMENT_REMOVED', 'This file was removed, so it can’t be downloaded. Refresh the page.'],
      ['ATTACHMENT_INTEGRITY_FAILED', 'This file doesn’t match the one that was added, so CSRM won’t download it. Contact your administrator.'],
      /* 14-UI-SPEC §3.4's unavailable line: the stored bytes are gone. */
      ['ATTACHMENT_UNAVAILABLE', 'This file can’t be downloaded. Contact your administrator.'],
    ] as const)('a 409 %s reads its sentence, blocked', (reason, message) => {
      expect(attachmentFileRefusal('download', { status: 409, reason })).toEqual({ message, kind: 'blocked' });
    });

    it('reads a 403 as a download the person may not make, never as a change (WR-503, IN-606)', () => {
      expect(attachmentFileRefusal('download', { status: 403 })).toEqual({ message: 'You can’t download this request’s files.', kind: 'blocked' });
    });

    it('reads a 404 as a file that is gone', () => {
      expect(attachmentFileRefusal('download', { status: 404 })).toEqual({ message: 'This file is no longer available. Refresh the page.', kind: 'blocked' });
    });

    it('reads a malformed call, or a 409 it does not list, as a download to try again after a refresh, never as a permission (WR-503)', () => {
      for (const failure of [{ status: 400 }, { status: 409 }, { status: 409, reason: 'NOT_UPLOADER' as const }, { status: 413 }]) {
        expect(attachmentFileRefusal('download', failure), JSON.stringify(failure)).toEqual({ message: 'We couldn’t download the file. Refresh the page, then try again.', kind: 'blocked' });
      }
    });

    it('never speaks of changing, removing or restoring the file, whatever it is refused with', () => {
      for (const sentence of everySentence('download')) expect(sentence).not.toMatch(/\bchange|can’t (be )?remov|restor/i);
    });
  });

  describe('a refused removal', () => {
    it.each([
      [403, 'NOT_UPLOADER', 'Only the person who added this file, or a Security Analyst, can remove it.'],
      [409, 'ATTACHMENTS_CLOSED', 'Files closed when the assessment was released, so this file can’t change.'],
      [409, 'REQUEST_NOT_SUBMITTED', 'This request is a draft now, so its files can’t change. Refresh the page to see where it is.'],
      /* Added to §8.2 on 2026-10-01 during planning (plan 14-05); since WR-101 Strapi never refuses a removal by its history. */
      [409, 'HISTORY_UNAVAILABLE', 'This file’s history is full, so it can’t change any more. Contact your administrator.'],
      /* Strapi answers a removal already made as it is (200); were one refused this way, the sentence answers the removal. */
      [409, 'ATTACHMENT_REMOVED', 'This file was already removed. Refresh the page.'],
    ] as const)('a %s %s reads its sentence, blocked', (status, reason, message) => {
      expect(attachmentFileRefusal('remove', { status, reason })).toEqual({ message, kind: 'blocked' });
    });

    it('reads a 403 and a 404 by status', () => {
      expect(attachmentFileRefusal('remove', { status: 403 })).toEqual({ message: 'You can’t change this request’s files.', kind: 'blocked' });
      expect(attachmentFileRefusal('remove', { status: 404 })).toEqual({ message: 'This file is no longer available. Refresh the page.', kind: 'blocked' });
    });

    it('reads a malformed call, or a 409 it does not list, as a removal to try again after a refresh, never as a permission (WR-503)', () => {
      for (const failure of [{ status: 400 }, { status: 409 }, { status: 409, reason: 'ATTACHMENT_LIMIT_REACHED' as const }]) {
        expect(attachmentFileRefusal('remove', failure), JSON.stringify(failure)).toEqual({ message: 'We couldn’t remove the file. Refresh the page, then try again.', kind: 'blocked' });
      }
    });

    it('never says the file can’t be downloaded or restored, whatever it is refused with', () => {
      for (const sentence of everySentence('remove')) expect(sentence).not.toMatch(/download|restor/i);
    });
  });

  describe('a refused restore', () => {
    it.each([
      [403, 'NOT_REMOVER', 'Only the person who removed this file can restore it.'],
      [409, 'ATTACHMENTS_CLOSED', 'Files closed when the assessment was released, so this file can’t change.'],
      [409, 'REQUEST_NOT_SUBMITTED', 'This request is a draft now, so its files can’t change. Refresh the page to see where it is.'],
      [409, 'ATTACHMENT_LIMIT_REACHED', 'This request already has 20 files. Remove another file before restoring this one.'],
      /* WR-503: a re-scan blocked the file after it was removed, for example between Remove and the toast’s Undo. */
      [409, 'ATTACHMENT_BLOCKED', 'Malware was found in this file, so it can’t be restored.'],
      /* WR-101: a restore adds to the file’s history, so a history within its reserve refuses it. */
      [409, 'HISTORY_UNAVAILABLE', 'This file’s history is full, so it can’t be restored. Contact your administrator.'],
    ] as const)('a %s %s reads its sentence, blocked', (status, reason, message) => {
      expect(attachmentFileRefusal('restore', { status, reason })).toEqual({ message, kind: 'blocked' });
    });

    it('reads a 403 and a 404 by status', () => {
      expect(attachmentFileRefusal('restore', { status: 403 })).toEqual({ message: 'You can’t change this request’s files.', kind: 'blocked' });
      expect(attachmentFileRefusal('restore', { status: 404 })).toEqual({ message: 'This file is no longer available. Refresh the page.', kind: 'blocked' });
    });

    it('reads a malformed call, or a 409 it does not list, as a restore to try again after a refresh, never as a permission (WR-503)', () => {
      for (const failure of [{ status: 400 }, { status: 409 }, { status: 409, reason: 'ATTACHMENT_QUARANTINED' as const }]) {
        expect(attachmentFileRefusal('restore', failure), JSON.stringify(failure)).toEqual({ message: 'We couldn’t restore the file. Refresh the page, then try again.', kind: 'blocked' });
      }
    });

    it('never says the file can’t be downloaded, whatever it is refused with', () => {
      for (const sentence of everySentence('restore')) expect(sentence).not.toMatch(/download/i);
    });
  });

  it.each([undefined, 500, 503])('a %s or a transport failure reads each action’s own retry sentence', (status) => {
    expect(attachmentFileRefusal('download', { status })).toEqual({ message: 'We couldn’t download the file. Try again.', kind: 'retryable' });
    expect(attachmentFileRefusal('remove', { status })).toEqual({ message: 'We couldn’t remove the file. Try again.', kind: 'retryable' });
    expect(attachmentFileRefusal('restore', { status })).toEqual({ message: 'We couldn’t restore the file. Try again.', kind: 'retryable' });
  });

  it('words the web’s own download check and the download toast’s title', () => {
    expect(downloadCheckFailedMessage).toBe('This download didn’t look right, so CSRM stopped it. Try again, or contact your administrator.');
    expect(downloadFailureTitle).toBe('File not downloaded');
  });
});

/* 14-UI-SPEC §8.3, family P, every row verbatim. */
describe('attachmentAiRefusal (family P)', () => {
  it.each([
    [403, 'OWN_REQUEST', 'A Security Analyst can’t change the AI inputs of a request they raised.'],
    [409, 'ATTACHMENT_TEXT_UNAVAILABLE', 'CSRM couldn’t find text in this file, so it can’t be included. A scanned document needs a text layer.'],
    [409, 'ATTACHMENT_NOT_TEXT_BEARING', 'Images can’t be included, because the AI reads text only.'],
    [409, 'ATTACHMENT_QUARANTINED', 'It can be included once it passes the malware check.'],
    [409, 'ATTACHMENT_BLOCKED', 'This file can’t be included any more. Refresh the page.'],
    [409, 'ATTACHMENT_REMOVED', 'This file can’t be included any more. Refresh the page.'],
    [409, 'AI_POLICY_NOT_CONFIGURED', 'Files can’t be included in the AI inputs, because the AI provider hasn’t been approved for any information classification yet. The Admin sets this limit in the AI data policy.'],
    [409, 'ATTACHMENTS_CLOSED', 'The assessment has been released, so what the AI uses can’t change.'],
    [409, 'REQUEST_NOT_SUBMITTED', 'This request is a draft now, so its AI inputs can’t change.'],
    /*
     * Added to §8.3 on 2026-10-11 in stage B (WR-502): an inclusion adds to the file’s history, so a history within its
     * reserve refuses it (WR-101); its stored bytes no longer match their digest (the warning-level integrity event); or
     * the stored bytes are gone, which no refresh can help.
     */
    [409, 'HISTORY_UNAVAILABLE', 'This file’s history is full, so it can’t be included any more. Contact your administrator.'],
    [409, 'ATTACHMENT_INTEGRITY_FAILED', 'This file doesn’t match the one that was added, so CSRM won’t read it. Contact your administrator.'],
    [409, 'ATTACHMENT_UNAVAILABLE', 'This file can’t be read. Contact your administrator.'],
  ] as const)('a %s %s reads its sentence, blocked', (status, reason, message) => {
    expect(attachmentAiRefusal({ status, reason })).toEqual({ message, kind: 'blocked' });
  });

  it('names the classification and the approved limit', () => {
    expect(attachmentAiRefusal({ status: 409, reason: 'AI_CLASSIFICATION_ABOVE_CEILING', classification: 'Confidential', ceiling: 'Official' })).toEqual({
      message: 'Files can’t be included in the AI inputs: this request’s information is classified Confidential, above the Official limit the AI provider is approved for. The Admin sets this limit in the AI data policy.',
      kind: 'blocked',
    });
  });

  it('keeps the classification sentence’s words when the values are unknown', () => {
    for (const values of [{}, { classification: 'Confidential' }, { classification: 'Confidential', ceiling: null }]) {
      expect(attachmentAiRefusal({ status: 409, reason: 'AI_CLASSIFICATION_ABOVE_CEILING', ...values }).message).toBe(
        'Files can’t be included in the AI inputs: this request’s information is classified above the limit the AI provider is approved for. The Admin sets this limit in the AI data policy.',
      );
    }
  });

  it('reads the 403 row and a 404 as family O’s', () => {
    expect(attachmentAiRefusal({ status: 403 })).toEqual({ message: 'You can’t change the AI inputs on this request.', kind: 'blocked' });
    expect(attachmentAiRefusal({ status: 404 })).toEqual({ message: 'This file is no longer available. Refresh the page.', kind: 'blocked' });
  });

  /* WR-502: a malformed call, or a 409 the family does not list, is not a permission refusal. */
  it('reads a malformed call, or a 409 it does not list, as a change to try again after a refresh', () => {
    for (const failure of [{ status: 400 }, { status: 409 }, { status: 409, reason: 'NOT_REMOVER' as const }, { status: 413 }]) {
      expect(attachmentAiRefusal(failure), JSON.stringify(failure)).toEqual({ message: 'We couldn’t change whether this file is included. Refresh the page, then try again.', kind: 'blocked' });
    }
  });

  /*
   * WR-502: every reason Strapi serves for the AI inclusion and the preview (request-attachments.ts, attachment-rules.ts):
   * none reads the permission sentence, which only a reasonless 403 (the policy's) reads.
   */
  it.each([
    [403, 'OWN_REQUEST'], [409, 'REQUEST_NOT_SUBMITTED'], [409, 'ATTACHMENTS_CLOSED'], [409, 'ATTACHMENT_REMOVED'], [409, 'ATTACHMENT_BLOCKED'],
    [409, 'ATTACHMENT_QUARANTINED'], [409, 'ATTACHMENT_UNAVAILABLE'], [409, 'ATTACHMENT_NOT_TEXT_BEARING'], [409, 'AI_CLASSIFICATION_ABOVE_CEILING'],
    [409, 'AI_POLICY_NOT_CONFIGURED'], [409, 'HISTORY_UNAVAILABLE'], [409, 'ATTACHMENT_INTEGRITY_FAILED'], [409, 'ATTACHMENT_TEXT_UNAVAILABLE'],
    [503, 'ATTACHMENT_BUSY'], [400, undefined], [404, undefined],
  ] as const)('a %s %s served for the AI inclusion or the preview never reads the permission sentence', (status, reason) => {
    expect(attachmentAiRefusal({ status, ...(reason ? { reason } : {}) }).message).not.toBe('You can’t change the AI inputs on this request.');
  });

  it('reads the permission sentence for a reasonless 403 alone, whatever else is refused', () => {
    for (const status of [undefined, 400, 404, 409, 413, 415, 422, 500, 503]) {
      for (const reason of [undefined, ...CONFLICT_REASONS]) {
        expect(attachmentAiRefusal({ status, reason }).message, `${status} ${reason}`).not.toBe('You can’t change the AI inputs on this request.');
      }
    }
  });

  it.each([undefined, 500, 503])('a %s or a transport failure is retryable', (status) => {
    expect(attachmentAiRefusal({ status })).toEqual({ message: 'We couldn’t change whether this file is included. Try again.', kind: 'retryable' });
  });

  /* The stage B amendment (2026-10-11; 14-UI-SPEC §8.3's dated row): a busy extraction queue, retryable with Try again. */
  it('reads a 503 ATTACHMENT_BUSY as the busy sentence, retryable', () => {
    expect(attachmentAiRefusal({ status: 503, reason: 'ATTACHMENT_BUSY' })).toEqual({ message: 'CSRM is busy reading other files. Try again in a moment.', kind: 'retryable' });
  });
});

/* UI-D33 and the shared copy rules: no file refusal says Accept, and every sentence uses the typographic apostrophe. */
describe('file refusals (families N, O and P)', () => {
  const statuses = [undefined, 400, 403, 404, 409, 413, 415, 422, 500, 503];
  const reasons = [undefined, ...CONFLICT_REASONS];
  const sentences = () => statuses.flatMap((status) => reasons.flatMap((reason) => [
    attachmentAddRefusal({ status, reason, sizeLabel: '2.4 MB', detection: 'Csrm.Test.Signature' }).message,
    attachmentAddRefusal({ status, reason }).message,
    ...(['download', 'remove', 'restore'] as const).map((action) => attachmentFileRefusal(action, { status, reason }).message),
    attachmentAiRefusal({ status, reason, classification: 'Confidential', ceiling: 'Official' }).message,
    attachmentAiRefusal({ status, reason }).message,
  ])).concat(downloadCheckFailedMessage, downloadFailureTitle);

  it('never says Accept', () => {
    for (const sentence of sentences()) expect(sentence).not.toMatch(/accept/i);
  });

  it('never uses a straight apostrophe or the words the copy rules forbid', () => {
    for (const sentence of sentences()) {
      expect(sentence).not.toContain("'");
      expect(sentence).not.toMatch(/attachment|upload|quarantine|scan(?!ned)|extracted text/i);
    }
  });
});

/* 17-UI-SPEC §13 U1 (D-17, D-19, D-20; D-66): a refused nomination, from the sheet, the risk form or a decided proposal. */
describe('riskOwnerRefusal (family U1)', () => {
  const facts = { ownerName: 'Bob Doe', roundNumber: 2 };
  it.each([
    ['OWNER_NOT_ELIGIBLE', 'Bob Doe can’t be named here. Choose someone else.', 'field'],
    ['OWNER_IS_ASSIGNED_ANALYST', 'Bob Doe is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.', 'field'],
    ['RESPONSE_ROUND_OPEN', 'Round 2 is open for responses, so risk owners can’t change until it’s closed.', 'blocked'],
    ['ACTOR_IS_RISK_OWNER', 'You’re a risk owner on this assessment, so another Security Analyst makes this change.', 'blocked'],
    ['ASSESSMENT_NOT_MUTABLE', 'This assessment can no longer be changed, so its risk owners stay as they are.', 'blocked'],
    ['RISK_WITHDRAWN', 'This risk has been withdrawn, so it can’t be changed. Reinstate it to change it.', 'blocked'],
  ] as const)('reads %s as U1’s sentence', (reason, message, kind) => {
    expect(riskOwnerRefusal({ status: 409, reason }, facts)).toEqual({ message, kind });
  });

  it('reads the status rows, the transport failure last', () => {
    expect(riskOwnerRefusal({ status: 403 }, facts)).toEqual({ message: 'You can’t set risk owners on this assessment.', kind: 'blocked' });
    expect(riskOwnerRefusal({ status: 404 }, facts)).toEqual({ message: 'These risks are no longer on this assessment. Refresh the page.', kind: 'blocked' });
    expect(riskOwnerRefusal({ status: 409 }, facts)).toEqual({ message: 'Risk owners can’t change in this assessment’s current state.', kind: 'blocked' });
    expect(riskOwnerRefusal({ status: 409, reason: 'ASSIGNMENT_CHANGED' }, facts)).toEqual({ message: 'Risk owners can’t change in this assessment’s current state.', kind: 'blocked' });
    expect(riskOwnerRefusal({}, facts)).toEqual({ message: 'We couldn’t set the risk owner. Try again.', kind: 'retryable' });
    expect(riskOwnerRefusal({ status: 503 }, facts)).toEqual({ message: 'We couldn’t set the risk owner. Try again.', kind: 'retryable' });
  });

  it('names nobody when the person is unknown', () => {
    expect(riskOwnerRefusal({ status: 409, reason: 'OWNER_NOT_ELIGIBLE' }, {}).message).toBe('This person can’t be named here. Choose someone else.');
  });
});

/* §13 U6 (D-15, D-20): family K's additions once the assessment is shared, and for a named owner. */
describe('assignmentRefusal (family U6 additions)', () => {
  it('says a shared assessment keeps its assigned analyst, and keeps the released sentence for a released request', () => {
    expect(assignmentRefusal('ASSIGNMENT_REQUIRED', { assessmentShared: true }, 409)).toEqual({ message: 'Participants are reading this assessment, so the request keeps an assigned Security Analyst. Reassign it instead.', kind: 'blocked' });
    expect(assignmentRefusal('ASSIGNMENT_REQUIRED', {}, 409)).toEqual({ message: 'A released request keeps an assigned Security Analyst. Reassign it instead.', kind: 'blocked' });
  });

  it('names a target who owns a risk, and reads ACTOR_IS_RISK_OWNER as U1’s sentence', () => {
    expect(assignmentRefusal('ASSIGNEE_NOT_ELIGIBLE', { targetName: 'Riley Chen', targetOwnsRisk: true }, 409)).toEqual({ message: 'Riley Chen owns a risk on this assessment, so they can’t be assigned this request. Choose another Security Analyst.', kind: 'blocked' });
    expect(assignmentRefusal('ASSIGNEE_NOT_ELIGIBLE', { targetName: 'Riley Chen' }, 409)).toEqual({ message: 'Riley Chen can’t be assigned this request. Choose another Security Analyst.', kind: 'blocked' });
    expect(assignmentRefusal('ACTOR_IS_RISK_OWNER', {}, 409)).toEqual({ message: 'You’re a risk owner on this assessment, so another Security Analyst makes this change.', kind: 'blocked' });
  });
});

/* §13 U2 (D-12): a refused close names the round and who closes it. */
describe('closeResponseRoundRefusal (family U2, close)', () => {
  it('names the round, the assigned analyst, and the retry', () => {
    expect(closeResponseRoundRefusal({ status: 409, reason: 'RESPONSE_ROUND_NOT_OPEN' }, { roundNumber: 2 })).toEqual({ message: 'Round 2 is already closed. Refresh the page to see where it stands.', kind: 'blocked' });
    expect(closeResponseRoundRefusal({ status: 403, reason: 'NOT_ASSIGNED_ANALYST' }, { assignedAnalystName: 'Bob Doe' })).toEqual({ message: 'Only Bob Doe, the Security Analyst assigned to this request, can close the round.', kind: 'blocked' });
    expect(closeResponseRoundRefusal({}, {})).toEqual({ message: 'We couldn’t close the round. Try again.', kind: 'retryable' });
  });
});

/* 17-UI-SPEC §13 U4, verbatim: a refused decision on a response (§9). */
describe('responseDecisionRefusal (family U4)', () => {
  const blocked = (message: string) => ({ message, kind: 'blocked' });

  it('names the open round, a decided proposal and a withdrawn risk', () => {
    expect(responseDecisionRefusal({ status: 409, reason: 'RESPONSE_ROUND_OPEN' }, { roundNumber: 2 })).toEqual(blocked('Round 2 is still open. Close it to decide the responses.'));
    expect(responseDecisionRefusal({ status: 409, reason: 'RESPONSE_ITEM_DECIDED' })).toEqual(blocked('This proposal has already been decided. Refresh the page to see the decision.'));
    expect(responseDecisionRefusal({ status: 409, reason: 'RISK_WITHDRAWN' }, { riskNumber: 'RSK-0042' })).toEqual(blocked('RSK-0042 has been withdrawn, so its proposals closed without a decision.'));
  });

  it('says why an Undo can no longer be made, for a control, an owner and otherwise', () => {
    expect(responseDecisionRefusal({ status: 409, reason: 'RESPONSE_DECISION_UNDO_UNAVAILABLE' }, { undo: 'control', controlLabel: 'APP-11 · Web application firewall' }))
      .toEqual(blocked('APP-11 · Web application firewall has changed since it was added, so this can’t be undone here. Change it on the risk instead.'));
    expect(responseDecisionRefusal({ status: 409, reason: 'RESPONSE_DECISION_UNDO_UNAVAILABLE' }, { undo: 'owner', riskNumber: 'RSK-0042' }))
      .toEqual(blocked('RSK-0042’s risk owner has changed since, so this can’t be undone here.'));
    expect(responseDecisionRefusal({ status: 409, reason: 'RESPONSE_DECISION_UNDO_UNAVAILABLE' }, { undo: 'rejection' }))
      .toEqual(blocked('This decision can no longer be undone, because the assessment has moved on.'));
  });

  it('names a control already on the risk under Control, as a field error', () => {
    expect(responseDecisionRefusal({ status: 409, reason: 'CONTROL_ALREADY_ON_RISK' }, { controlLabel: 'APP-11 · Web application firewall', riskNumber: 'RSK-0042' }))
      .toEqual({ message: 'APP-11 · Web application firewall is already on RSK-0042.', kind: 'field' });
  });

  it('reads U1’s sentences for the owner’s and the actor’s reasons, and family J’s for an assessment that can no longer change', () => {
    expect(responseDecisionRefusal({ status: 409, reason: 'OWNER_NOT_ELIGIBLE' }, { ownerName: 'Riley Chen' })).toEqual({ message: 'Riley Chen can’t be named here. Choose someone else.', kind: 'field' });
    expect(responseDecisionRefusal({ status: 409, reason: 'OWNER_IS_ASSIGNED_ANALYST' }, { ownerName: 'Bob Doe' }))
      .toEqual({ message: 'Bob Doe is the Security Analyst assigned to this request, so they can’t own its risks. Choose someone else.', kind: 'field' });
    expect(responseDecisionRefusal({ status: 409, reason: 'ACTOR_IS_RISK_OWNER' })).toEqual(blocked('You’re a risk owner on this assessment, so another Security Analyst makes this change.'));
    expect(responseDecisionRefusal({ status: 409, reason: 'ASSESSMENT_NOT_MUTABLE' }))
      .toEqual(blocked('This assessment can no longer be changed, so your review wasn’t recorded. Refresh the page to see its current state.'));
  });

  it('reads the status rows, and §9.1’s and §9.2’s field errors for a 400', () => {
    expect(responseDecisionRefusal({ status: 400 }, { act: 'reject' })).toEqual({ message: 'Give a reason for rejecting this proposal.', kind: 'field' });
    expect(responseDecisionRefusal({ status: 400 }, { act: 'add' })).toEqual({ message: 'Say why you changed the proposal.', kind: 'field' });
    expect(responseDecisionRefusal({ status: 403 })).toEqual(blocked('You can’t decide responses on this assessment.'));
    expect(responseDecisionRefusal({ status: 404 })).toEqual(blocked('These proposals couldn’t be found. Refresh the page.'));
    expect(responseDecisionRefusal({ status: 409 })).toEqual(blocked('Your decision can’t be recorded in this assessment’s current state.'));
    expect(responseDecisionRefusal({})).toEqual({ message: 'We couldn’t record your decision. Try again.', kind: 'retryable' });
  });
});

/* 17-UI-SPEC §13 U3, verbatim: a refused save or submission of the participant's own response (§6.4, §7.4). */
describe('myResponseRefusal (family U3)', () => {
  const blocked = (message: string) => ({ message, kind: 'blocked' });

  it('names the closed round for a save and a submission, and the round already submitted', () => {
    expect(myResponseRefusal({ status: 409, reason: 'RESPONSE_ROUND_NOT_OPEN' }, { act: 'save', roundNumber: 2 }))
      .toEqual(blocked('Round 2 has closed, so your response can’t be saved. Your draft is kept and comes back if another round opens.'));
    expect(myResponseRefusal({ status: 409, reason: 'RESPONSE_ROUND_NOT_OPEN' }, { act: 'submit', roundNumber: 2 }))
      .toEqual(blocked('Round 2 has closed, so your response can’t be submitted. Your draft is kept and comes back if another round opens.'));
    expect(myResponseRefusal({ status: 409, reason: 'RESPONSE_ALREADY_SUBMITTED' }, { act: 'submit', roundNumber: 1 }))
      .toEqual(blocked('You’ve already submitted your response to round 1. Refresh the page to see it.'));
  });

  it('reads RESPONSE_CHANGED, RESPONSE_NOT_PERMITTED and NOT_A_PARTICIPANT, each blocked', () => {
    expect(myResponseRefusal({ status: 409, reason: 'RESPONSE_CHANGED' }, { act: 'save', roundNumber: 1 }))
      .toEqual(blocked('Your response changed in another tab, so this change wasn’t saved. Refresh the page to continue from the latest version.'));
    expect(myResponseRefusal({ status: 403, reason: 'RESPONSE_NOT_PERMITTED' }, { act: 'save', roundNumber: 1 }))
      .toEqual(blocked('You can respond only on the risks you own. Refresh the page to see them.'));
    expect(myResponseRefusal({ status: 403, reason: 'NOT_A_PARTICIPANT' }, { act: 'submit', roundNumber: 1 }))
      .toEqual(blocked('Only the Requestor and the risk owners respond to this assessment.'));
  });

  it('reads RESPONSE_INCOMPLETE as §6.4’s error summary, OWNER_NOT_ELIGIBLE as U1’s, and the status rows', () => {
    expect(myResponseRefusal({ status: 409, reason: 'RESPONSE_INCOMPLETE' }, { act: 'submit', roundNumber: 1, issueCount: 2 }))
      .toEqual({ message: '2 items need attention before you submit', kind: 'field' });
    expect(myResponseRefusal({ status: 409, reason: 'OWNER_NOT_ELIGIBLE' }, { act: 'save', roundNumber: 1 }))
      .toEqual({ message: 'This person can’t be named here. Choose someone else.', kind: 'field' });
    expect(myResponseRefusal({ status: 404 }, { act: 'save', roundNumber: 1 })).toEqual(blocked('This risk assessment is no longer available to you.'));
    expect(myResponseRefusal({}, { act: 'save', roundNumber: 1 }))
      .toEqual({ message: 'We couldn’t save your response. Your changes are kept here. Try again.', kind: 'retryable' });
    expect(myResponseRefusal({ status: 502 }, { act: 'submit', roundNumber: 1 })).toEqual({ message: 'We couldn’t submit your response. Try again.', kind: 'retryable' });
  });

  it('keeps family U3 in the response stage’s own module, so the Requestor’s request page does not grow (B-1; 17-17)', () => {
    const source = readFileSync(modulePath, 'utf8');
    for (const sentence of ['your response can’t be', 'Your response changed in another tab', 'You can respond only on the risks you own', 'Only the Requestor and the risk owners respond']) expect(source).not.toContain(sentence);
  });
});

/*
 * Phase 17.1 (17.1-UI-SPEC §12 V1; D-05 to D-14): the review and peer approval refusals, each reason with its sentence
 * and its kind (10 §10.2: field, blocked, retryable).
 */
describe('family V1: review and peer approval (17.1-13)', () => {
  const facts = { assignedAnalystName: 'Bob Doe', approverName: 'Riley Chen', outstandingLabels: ['Summary', 'Eligible risk owner'], roundNumber: 2 };
  const rows: Array<[Parameters<typeof reviewRefusal>[0], number | undefined, ConflictReason | undefined, string, 'field' | 'blocked' | 'retryable']> = [
    ['mark-reviewed', 409, 'REVIEW_NOT_READY', 'This assessment can’t be marked reviewed yet: Summary and Eligible risk owner. The checklist shows what’s outstanding.', 'blocked'],
    ['approve', 409, 'REVIEW_NOT_CURRENT', 'The review has changed since this page loaded. Refresh the page to see where it stands.', 'blocked'],
    ['ask-peer', 409, 'PEER_APPROVER_NOT_ELIGIBLE', 'Riley Chen can’t approve this assessment. Choose another Security Analyst.', 'field'],
    ['approve', 403, 'NOT_PEER_APPROVER', 'Only Riley Chen, the Security Analyst asked to approve, can approve this review.', 'blocked'],
    ['mark-reviewed', 403, 'OWN_REQUEST', 'You raised this request, so another Security Analyst reviews its assessment.', 'blocked'],
    ['approve', 403, 'OWN_REQUEST', 'You raised this request, so another Security Analyst approves its assessment.', 'blocked'],
    ['ask-peer', 403, 'NOT_ASSIGNED_ANALYST', 'Only Bob Doe, the Security Analyst assigned to this request, can ask for peer approval.', 'blocked'],
    ['ask-peer', 409, 'REQUEST_UNASSIGNED', 'This request isn’t picked up. Pick it up, then ask for peer approval.', 'blocked'],
    ['mark-reviewed', 409, 'ACCEPTANCE_ROUND_OPEN', 'Acceptance round 2 is open. Recall it to change the review.', 'blocked'],
    ['mark-reviewed', undefined, undefined, 'We couldn’t mark it reviewed. Try again.', 'retryable'],
    ['ask-peer', 503, undefined, 'We couldn’t ask Riley Chen. Try again.', 'retryable'],
    ['approve', undefined, undefined, 'We couldn’t record your approval. Try again.', 'retryable'],
  ];

  it.each(rows)('%s %s %s reads its V1 sentence', (act, status, reason, message, kind) => {
    expect(reviewRefusal(act, { ...(status === undefined ? {} : { status }), ...(reason === undefined ? {} : { reason }) }, facts)).toEqual({ message, kind });
  });

  /*
   * 17.1-UI-SPEC §12 V1 holds only the `{name}` forms of these two rows; without a name each reads 10 §10.2's
   * assessment-family fallback, keeping its kind (the worker's review of 17.1-13).
   */
  it('reads the approved fallback for the two named rows when no name is known, keeping each kind', () => {
    const fallback = 'This can’t be done in the assessment’s current state.';
    expect(reviewRefusal('ask-peer', { status: 409, reason: 'PEER_APPROVER_NOT_ELIGIBLE' })).toEqual({ message: fallback, kind: 'field' });
    expect(reviewRefusal('approve', { status: 403, reason: 'NOT_PEER_APPROVER' })).toEqual({ message: fallback, kind: 'blocked' });
  });

  it('holds no unapproved no-name sentence anywhere in the web source', () => {
    const sources = (directory: string): string[] => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const full = resolve(directory, entry.name);
      return entry.isDirectory() ? sources(full) : /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
    });
    for (const file of sources(resolve(process.cwd(), 'src'))) {
      const text = readFileSync(file, 'utf8');
      for (const sentence of ['That person can’t approve this assessment', 'Only the Security Analyst asked to approve can approve this review']) {
        expect(text.includes(sentence), `${file}: ${sentence}`).toBe(false);
      }
    }
  });

  it('holds a sentence for every V1 reason in the module', () => {
    const source = readFileSync(modulePath, 'utf8');
    for (const reason of ['REVIEW_NOT_READY', 'REVIEW_NOT_CURRENT', 'PEER_APPROVER_NOT_ELIGIBLE', 'NOT_PEER_APPROVER', 'OWN_REQUEST', 'NOT_ASSIGNED_ANALYST', 'REQUEST_UNASSIGNED', 'ACCEPTANCE_ROUND_OPEN']) {
      expect(source).toContain(`case '${reason}'`);
    }
  });
});

/* Phase 17.1 (17.1-UI-SPEC §12 V3; D-21): the submission's refusals, each with its sentence and kind. */
describe('family V3: submit (17.1-13)', () => {
  const facts = { assignedAnalystName: 'Bob Doe', outstandingLabels: ['Marked reviewed', 'Eligible risk owner'], roundNumber: 2 };
  const rows: Array<[number | undefined, ConflictReason | undefined, string, 'field' | 'blocked' | 'retryable']> = [
    [409, 'SUBMISSION_NOT_READY', 'This assessment isn’t ready to submit: Marked reviewed and Eligible risk owner. The checklist shows what’s outstanding.', 'blocked'],
    [409, 'PEER_APPROVAL_REQUIRED', 'A second Security Analyst must approve this review before you submit.', 'blocked'],
    [409, 'ACCEPTANCE_ROUND_OPEN', 'Acceptance round 2 is already open. Refresh the page to see it.', 'blocked'],
    [403, 'NOT_ASSIGNED_ANALYST', 'Only Bob Doe, the Security Analyst assigned to this request, can submit the final assessment.', 'blocked'],
    [403, 'OWN_REQUEST', 'You raised this request, so another Security Analyst submits its assessment.', 'blocked'],
    [400, undefined, 'Keep the message to 2,000 characters or fewer.', 'field'],
    [undefined, undefined, 'We couldn’t submit the final assessment. Try again.', 'retryable'],
    [502, undefined, 'We couldn’t submit the final assessment. Try again.', 'retryable'],
  ];

  it.each(rows)('submit %s %s reads its V3 sentence', (status, reason, message, kind) => {
    expect(reviewRefusal('submit', { ...(status === undefined ? {} : { status }), ...(reason === undefined ? {} : { reason }) }, facts)).toEqual({ message, kind });
  });

  it('holds a sentence for the submit reasons in the module', () => {
    const source = readFileSync(modulePath, 'utf8');
    for (const reason of ['SUBMISSION_NOT_READY', 'PEER_APPROVAL_REQUIRED']) expect(source).toContain(`case '${reason}'`);
  });
});

/* 17.1-UI-SPEC §12 V5 and V6 (17.1-14): release and close from the round panel, each row with the values the page or the refusal holds. */
describe("family V5: release and close (17.1-14)", () => {
  const facts = {
    assignedAnalystName: "Bob Doe",
    roundNumber: 1,
    waitingRisks: [
      { riskId: "r-2", riskNumber: "R-2", waitingOn: ["Riley Chen"] },
      { riskId: "r-3", riskNumber: "R-3", waitingOn: ["Riley Chen", "Jane Doe"] },
    ],
  };
  const rows: Array<[number | undefined, ConflictReason | undefined, string, "blocked" | "retryable"]> = [
    [409, "RELEASE_NOT_READY", "Not every risk has a valid decision yet: R-2 waits on Riley Chen; R-3 waits on Riley Chen and Jane Doe. Refresh the page to see the latest.", "blocked"],
    [409, "ACCEPTANCE_ROUND_CHANGED", "A decision changed since this page loaded. Refresh the page and check it before releasing.", "blocked"],
    [409, "DECISION_CHANGED", "A decision changed since this page loaded. Refresh the page and check it before releasing.", "blocked"],
    [403, "NOT_ASSIGNED_ANALYST", "Only Bob Doe, the Security Analyst assigned to this request, can release and close.", "blocked"],
    [403, "OWN_REQUEST", "You raised this request, so another Security Analyst releases its assessment.", "blocked"],
    [409, "ACCEPTANCE_ROUND_OPEN", "Acceptance round 1 is open, so the assessment can’t change until you recall it.", "blocked"],
    [409, "RELEASE_NOT_CONFIRMED", "We couldn’t confirm the release and close. Refresh the page to see where the request stands.", "blocked"],
    [404, undefined, "This assessment is no longer available.", "blocked"],
    [undefined, undefined, "We couldn’t release and close. Nothing changed. Try again.", "retryable"],
    [503, undefined, "We couldn’t release and close. Nothing changed. Try again.", "retryable"],
  ];

  it.each(rows)("release %s %s reads its V5 sentence", (status, reason, message, kind) => {
    expect(releaseAndCloseRefusal({ ...(status === undefined ? {} : { status }), ...(reason === undefined ? {} : { reason }) }, facts)).toEqual({ message, kind });
  });

  it("reads approved fallbacks when the refusal or the page holds no value", () => {
    /* The release action keeps 17.1-10's sentence for these, which this module never holds (it asks for no reload). */
    expect(releaseAndCloseRefusal({ status: 409, reason: "RELEASE_NOT_READY" }, {})).toBeNull();
    expect(releaseAndCloseRefusal({ status: 409 }, facts)).toBeNull();
    expect(releaseAndCloseRefusal({ status: 403, reason: "NOT_ASSIGNED_ANALYST" }, {})?.message).toBe("Only the Security Analyst assigned to this request can release and close.");
    expect(releaseAndCloseRefusal({ status: 409, reason: "ACCEPTANCE_ROUND_OPEN" }, {})?.message).toBe("An acceptance round is open, so the assessment can’t change until you recall it.");
  });

  it("holds V5’s sentences in the module", () => {
    const source = readFileSync(modulePath, "utf8");
    expect(source).toContain("Not every risk has a valid decision yet:");
    expect(source).toContain("A decision changed since this page loaded. Refresh the page and check it before releasing.");
  });
});

/* 17.1-UI-SPEC §12 V3, the recall rows (17.1-14 Task 2). */
describe('family V3: recall (17.1-14)', () => {
  const facts = { assignedAnalystName: 'Bob Doe', roundNumber: 1 };
  const rows: Array<[number | undefined, ConflictReason | undefined, string, 'field' | 'blocked' | 'retryable']> = [
    [409, 'ACCEPTANCE_ROUND_NOT_OPEN', 'Acceptance round 1 has already ended. Refresh the page to see where it stands.', 'blocked'],
    [403, 'NOT_ASSIGNED_ANALYST', 'Only Bob Doe, the Security Analyst assigned to this request, can recall the round.', 'blocked'],
    [400, undefined, 'Give a reason for recalling the round.', 'field'],
    [undefined, undefined, 'We couldn’t recall the round. Try again.', 'retryable'],
    [502, undefined, 'We couldn’t recall the round. Try again.', 'retryable'],
  ];

  it.each(rows)('recall %s %s reads its V3 sentence', (status, reason, message, kind) => {
    expect(reviewRefusal('recall', { ...(status === undefined ? {} : { status }), ...(reason === undefined ? {} : { reason }) }, facts)).toEqual({ message, kind });
  });

  it('reads 10 §10.2’s fallback for an ended round the page cannot number', () => {
    expect(reviewRefusal('recall', { status: 409, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' })).toEqual({ message: 'This can’t be done in the assessment’s current state.', kind: 'blocked' });
  });
});

/* 17.1-UI-SPEC §12 V2 (17.1-14 Task 3; new decision 18): each sentence worded with the values the form or the sheet holds. */
describe('family V2: executive approvers (17.1-14)', () => {
  const facts = { approverName: 'Sam Reyes', riskNumber: 'R-2' };
  const rows: Array<[number | undefined, ConflictReason | undefined, string | undefined, string, 'field' | 'blocked' | 'retryable']> = [
    [409, 'EXECUTIVE_APPROVER_NOT_ELIGIBLE', 'is-risk-owner', 'Sam Reyes can’t approve R-2: risk owner of this risk. Choose someone else.', 'field'],
    [409, 'EXECUTIVE_APPROVER_NOT_ELIGIBLE', 'is-assigned-analyst', 'Sam Reyes can’t approve R-2: assigned Security Analyst. Choose someone else.', 'field'],
    [409, 'EXECUTIVE_APPROVER_NOT_ELIGIBLE', 'is-reviewer', 'Sam Reyes can’t approve R-2: reviewed this assessment. Choose someone else.', 'field'],
    [409, 'EXECUTIVE_APPROVER_NOT_ELIGIBLE', 'is-peer-approver', 'Sam Reyes can’t approve R-2: peer approver. Choose someone else.', 'field'],
    [409, 'EXECUTIVE_APPROVER_NOT_NEEDED', undefined, 'R-2 is no longer High or Critical, so it doesn’t need an executive approver. Refresh the page.', 'blocked'],
    [409, 'ACTOR_IS_EXECUTIVE_APPROVER', undefined, 'You’re an executive approver on this assessment, so another Security Analyst makes this change.', 'blocked'],
    [409, 'ACCEPTANCE_ROUND_OPEN', undefined, 'An acceptance round is open, so the assessment can’t change until you recall it.', 'blocked'],
    [409, 'RESPONSE_ROUND_OPEN', undefined, 'A response round is open, so the assessment can’t change until it’s closed.', 'blocked'],
    [undefined, undefined, undefined, 'We couldn’t set the executive approver. Try again.', 'retryable'],
    [503, undefined, undefined, 'We couldn’t set the executive approver. Try again.', 'retryable'],
  ];

  it.each(rows)('%s %s (%s) reads its V2 sentence, every value filled', (status, reason, eligibility, message, kind) => {
    const refusal = executiveApproverRefusal({ ...(status === undefined ? {} : { status }), ...(reason === undefined ? {} : { reason }), ...(eligibility === undefined ? {} : { eligibility: eligibility as 'is-reviewer' }) }, facts);
    expect(refusal).toEqual({ message, kind });
    expect(refusal.message).not.toContain('{');
  });

  it('reads approved fallbacks where the refusal or the page holds no value', () => {
    expect(executiveApproverRefusal({ status: 409, reason: 'EXECUTIVE_APPROVER_NOT_ELIGIBLE', eligibility: 'inactive' }, facts)).toEqual({ message: 'That person can’t be named here. Choose someone else.', kind: 'field' });
    expect(executiveApproverRefusal({ status: 409, reason: 'EXECUTIVE_APPROVER_NOT_ELIGIBLE', eligibility: 'is-reviewer' }, {})).toEqual({ message: 'That person can’t be named here. Choose someone else.', kind: 'field' });
    expect(executiveApproverRefusal({ status: 409, reason: 'EXECUTIVE_APPROVER_NOT_NEEDED' }, {})).toEqual({ message: 'This can’t be done in the assessment’s current state.', kind: 'blocked' });
  });
});

/*
 * 17.1-15 (17.1-UI-SPEC §12 V4; decision 18; new decision 23): a refused decision batch. Every sentence reads with its
 * values filled from the refusal (the item it names, why) or the page (the batch's round, the item's risk number and
 * prepared treatment owner), and none keeps a placeholder.
 */
describe('family V4: decisions', () => {
  const facts = { roundNumber: 1, riskNumber: 'RSK-0042', treatmentOwnerName: 'Jane Doe' };
  const cases: [string, { status?: number; reason?: ConflictReason; because?: 'owner-has-not-decided' | 'executive-has-decided' | 'owner-proposal-missing' | 'not-this-rating' | 'revision-limit' }, string, string][] = [
    ['DECISION_NOT_PERMITTED', { status: 403, reason: 'DECISION_NOT_PERMITTED' }, 'You can decide only the risks you’re named on. Refresh the page to see them.', 'blocked'],
    ['NOT_A_PARTICIPANT', { status: 403, reason: 'NOT_A_PARTICIPANT' }, 'Only the people named on this assessment’s risks decide them.', 'blocked'],
    ['a 403 naming no reason', { status: 403 }, 'You can’t record decisions on this assessment.', 'blocked'],
    ['ACCEPT_NOT_AVAILABLE', { status: 409, reason: 'ACCEPT_NOT_AVAILABLE' }, 'Accept isn’t available for RSK-0042, because a planned control counts in its residual rating. Choose Treat.', 'field'],
    ['DECISION_NOT_AVAILABLE', { status: 409, reason: 'DECISION_NOT_AVAILABLE', because: 'owner-has-not-decided' }, 'RSK-0042 can’t take this decision now: its risk owner hasn’t decided yet. Refresh the page.', 'blocked'],
    ['DECISION_CHANGED', { status: 409, reason: 'DECISION_CHANGED' }, 'RSK-0042’s decision changed while you were preparing yours. Refresh the page; your prepared decisions are kept.', 'blocked'],
    ['ACCEPTANCE_ROUND_CHANGED', { status: 409, reason: 'ACCEPTANCE_ROUND_CHANGED' }, 'Acceptance round 1 has ended, so nothing was recorded. Your prepared decisions are kept for when you’re asked again.', 'blocked'],
    ['ACCEPTANCE_ROUND_NOT_OPEN', { status: 409, reason: 'ACCEPTANCE_ROUND_NOT_OPEN' }, 'Acceptance round 1 has ended, so nothing was recorded. Your prepared decisions are kept for when you’re asked again.', 'blocked'],
    ['RISK_WITHDRAWN', { status: 409, reason: 'RISK_WITHDRAWN' }, 'RSK-0042 is no longer on this assessment, so it takes no decision.', 'blocked'],
    ['OWNER_NOT_ELIGIBLE', { status: 409, reason: 'OWNER_NOT_ELIGIBLE' }, 'Jane Doe can’t be the treatment owner. Choose someone else.', 'field'],
    ['a 404', { status: 404 }, 'This risk assessment is no longer available to you.', 'blocked'],
    ['a network failure', {}, 'We couldn’t record your decisions. They’re kept here. Try again.', 'retryable'],
  ];

  it.each(cases)('words %s with its values filled and no placeholder left', (_label, failure, message, kind) => {
    const refusal = decisionRefusal(failure, facts);
    expect(refusal).toEqual({ message, kind });
    expect(refusal.message).not.toContain('{');
  });

  it('reads the words new decision 23 gives each because code', () => {
    const words = {
      'owner-has-not-decided': 'its risk owner hasn’t decided yet',
      'executive-has-decided': 'its executive approver has already decided it',
      'owner-proposal-missing': 'its risk owner hasn’t proposed a decision yet',
      'not-this-rating': 'its rating doesn’t take this decision',
      'revision-limit': 'it has had as many revisions as a round allows',
    } as const;
    for (const [because, phrase] of Object.entries(words)) {
      expect(decisionRefusal({ status: 409, reason: 'DECISION_NOT_AVAILABLE', because: because as keyof typeof words }, facts).message).toBe(`RSK-0042 can’t take this decision now: ${phrase}. Refresh the page.`);
    }
  });

  it('reads an approved fallback, never a placeholder, where the page holds no value', () => {
    for (const reason of ['ACCEPT_NOT_AVAILABLE', 'DECISION_NOT_AVAILABLE', 'DECISION_CHANGED', 'RISK_WITHDRAWN', 'OWNER_NOT_ELIGIBLE', 'ACCEPTANCE_ROUND_CHANGED'] as const) {
      const refusal = decisionRefusal({ status: 409, reason }, {});
      expect(refusal.message, reason).not.toContain('{');
      expect(refusal.message, reason).not.toContain('undefined');
      expect(refusal.message, reason).not.toContain('null');
    }
  });
});

/*
 * Phase 17.2 (17.2-10; 17.2-UI-SPEC §12 W1; D-05, D-19): raising a contest point. Each refusal reads its sentence and
 * kind with the round, the target and the point from the page, keeps the typed text, and never leaves a placeholder.
 */
describe('family W1: raising a contest point (17.2-10)', () => {
  const raise: ContestRefusalContext = { act: 'raise', roundNumber: 2, targetLabel: 'R-002 · Treatment plan' };
  const rows: Array<[number | undefined, ConflictReason | undefined, string, 'field' | 'blocked' | 'retryable']> = [
    [409, 'ACCEPTANCE_ROUND_NOT_OPEN', 'Acceptance round 2 has ended, so your point wasn’t raised. Your text is kept.', 'blocked'],
    [409, 'ACCEPTANCE_ROUND_CHANGED', 'Acceptance round 2 has ended, so your point wasn’t raised. Your text is kept.', 'blocked'],
    [403, 'NOT_A_PARTICIPANT', 'Only the people taking part in this assessment raise contest points.', 'blocked'],
    [400, undefined, 'That can’t be contested. Choose another target.', 'field'],
    [404, undefined, 'R-002 · Treatment plan is no longer part of this assessment. Refresh the page.', 'blocked'],
    [409, 'ASSESSMENT_NOT_MUTABLE', 'The assessment is released, so contest points are closed.', 'blocked'],
    [undefined, undefined, 'We couldn’t raise your contest point. Your text is kept. Try again.', 'retryable'],
    [503, undefined, 'We couldn’t raise your contest point. Your text is kept. Try again.', 'retryable'],
  ];

  it.each(rows)('reads %s %s as its W1 sentence', (status, reason, message, kind) => {
    expect(contestRefusal(reason, status, raise)).toEqual({ message, kind });
  });

  it('reads 17.1 V4’s 404 copy when the page names no target, and the fallback when it names no round', () => {
    expect(contestRefusal(undefined, 404, { act: 'raise' })).toEqual({ message: 'This risk assessment is no longer available to you.', kind: 'blocked' });
    expect(contestRefusal('ACCEPTANCE_ROUND_NOT_OPEN', 409, { act: 'raise' })).toEqual({ message: 'This can’t be done in the assessment’s current state.', kind: 'blocked' });
  });

  /* 17.2-UI-SPEC pilot amendment 5 (17.2-PLAN-CHECK ruling 24): the limit rows read by the served details.limit. */
  it('reads the point limits by the served limit, keeping the text, and drops a number the page does not hold', () => {
    expect(contestRefusal('CONTEST_POINT_LIMIT', 409, { ...raise, limit: 'per-person' })).toEqual({
      message: 'You’ve raised the most contest points one person can in acceptance round 2 (20). Your text is kept. Add it as a reply to one of your points.',
      kind: 'blocked',
    });
    expect(contestRefusal('CONTEST_POINT_LIMIT', 409, { ...raise, limit: 'per-round' })).toEqual({
      message: 'Acceptance round 2 already has the most contest points it can hold (100). Your text is kept. Add it as a reply to an existing point.',
      kind: 'blocked',
    });
    expect(contestRefusal('CONTEST_POINT_LIMIT', 409, { act: 'raise', limit: 'per-person' })).toEqual({
      message: 'You’ve raised the most contest points one person can in this acceptance round (20). Your text is kept. Add it as a reply to one of your points.',
      kind: 'blocked',
    });
    expect(contestRefusal('CONTEST_POINT_LIMIT', 409, { act: 'raise', limit: 'per-round' })).toEqual({
      message: 'This acceptance round already has the most contest points it can hold (100). Your text is kept. Add it as a reply to an existing point.',
      kind: 'blocked',
    });
  });

  it('reads the approved fallback for a point limit the page cannot name, keeping the text', () => {
    expect(contestRefusal('CONTEST_POINT_LIMIT', 409, raise)).toEqual({ message: 'This can’t be done in the assessment’s current state.', kind: 'blocked' });
    expect(contestRefusal('CONTEST_POINT_LIMIT', 409, { ...raise, limit: 'replies' })).toEqual({ message: 'This can’t be done in the assessment’s current state.', kind: 'blocked' });
  });

  it('numbers a round in the en-AU form and leaves no placeholder in any W1 sentence', () => {
    for (const [status, reason] of rows) {
      const { message } = contestRefusal(reason, status, raise);
      expect(message).not.toMatch(/[{}]|undefined|null/);
      expect(message).not.toContain("'");
    }
  });
});

/* Phase 17.2 (17.2-10; 17.2-UI-SPEC §12 W2; pilot amendment 3): the thread, answers, resolve, withdraw and undo. */
describe('family W2: the thread, answers and the raiser’s acts (17.2-10)', () => {
  const point = { pointNumber: 2, roundNumber: 2 };
  const rows: Array<[ContestRefusalContext, number | undefined, ConflictReason | undefined, string, 'field' | 'blocked' | 'retryable']> = [
    [{ act: 'reply', ...point, pointStatus: 'resolved' }, 409, 'CONTEST_POINT_CLOSED', 'Point 2 is resolved, so nothing was added. Your text is kept below.', 'blocked'],
    [{ act: 'answer', ...point, pointStatus: 'withdrawn' }, 409, 'CONTEST_POINT_CLOSED', 'Point 2 is withdrawn, so nothing was added. Your text is kept below.', 'blocked'],
    [{ act: 'reply', ...point }, 409, 'CONTEST_POINT_CHANGED', 'Point 2 changed while you were writing. Refresh the page; your text is kept.', 'blocked'],
    [{ act: 'resolve', ...point }, 409, 'CONTEST_POINT_NOT_ANSWERED', 'Point 2 hasn’t been answered yet, so it can’t be resolved. You can withdraw it.', 'blocked'],
    [{ act: 'resolve', ...point, raiserName: 'Riley Chen' }, 403, 'CONTEST_POINT_NOT_RAISER', 'Only Riley Chen, who raised Point 2, can resolve or withdraw it.', 'blocked'],
    [{ act: 'withdraw', ...point, raiserName: ' ' }, 403, 'CONTEST_POINT_NOT_RAISER', 'Only the person who raised Point 2 can resolve or withdraw it.', 'blocked'],
    [{ act: 'undo', ...point, undoneKind: 'resolved' }, 409, 'UNDO_NOT_AVAILABLE', 'It’s too late to undo that. Point 2 stays resolved.', 'blocked'],
    [{ act: 'undo', ...point, undoneKind: 'withdrawn' }, 409, 'UNDO_NOT_AVAILABLE', 'It’s too late to undo that. Point 2 stays withdrawn.', 'blocked'],
    [{ act: 'answer', ...point }, 409, 'ACCEPTANCE_ROUND_OPEN', 'Acceptance round 2 is open, so the assessment can’t change yet. Answer Kept, or answer once the round is returned or recalled.', 'field'],
    [{ act: 'answer', ...point }, 403, 'OWN_REQUEST', 'You raised this request, so another Security Analyst answers its contest points.', 'blocked'],
    [{ act: 'answer', ...point }, 409, 'ACTOR_IS_RISK_OWNER', 'You’re a risk owner on this assessment, so another Security Analyst answers its contest points.', 'blocked'],
    [{ act: 'answer', ...point }, 409, 'ACTOR_IS_EXECUTIVE_APPROVER', 'You’re an executive approver on this assessment, so another Security Analyst answers its contest points.', 'blocked'],
    [{ act: 'reply', ...point }, 409, 'ASSESSMENT_NOT_MUTABLE', 'The assessment is released, so contest points are closed.', 'blocked'],
    [{ act: 'answer', ...point }, 403, undefined, 'You can’t answer contest points on this assessment.', 'blocked'],
    [{ act: 'reply', ...point }, 403, undefined, 'You can’t reply to contest points on this assessment.', 'blocked'],
    [{ act: 'reply', ...point }, undefined, undefined, 'We couldn’t post your reply. Your text is kept. Try again.', 'retryable'],
    [{ act: 'answer', ...point }, 500, undefined, 'We couldn’t post your answer. Your text is kept. Try again.', 'retryable'],
    [{ act: 'resolve', ...point }, undefined, undefined, 'We couldn’t resolve Point 2. Try again.', 'retryable'],
    [{ act: 'withdraw', ...point }, 504, undefined, 'We couldn’t withdraw Point 2. Try again.', 'retryable'],
  ];

  it.each(rows)('reads %o %s %s as its W2 sentence', (context, status, reason, message, kind) => {
    expect(contestRefusal(reason, status, context)).toEqual({ message, kind });
  });

  it('reads an approved sentence, never a placeholder or an empty name, where the page holds no value', () => {
    for (const reason of ['CONTEST_POINT_CLOSED', 'CONTEST_POINT_CHANGED', 'CONTEST_POINT_NOT_ANSWERED', 'CONTEST_POINT_NOT_RAISER', 'UNDO_NOT_AVAILABLE', 'ACCEPTANCE_ROUND_OPEN', 'CONTEST_POINT_LIMIT'] as const) {
      for (const act of ['reply', 'answer', 'resolve', 'withdraw', 'undo'] as const) {
        const { message } = contestRefusal(reason, 409, { act });
        expect(message, `${act} ${reason}`).not.toMatch(/[{}]|undefined|null|Only ,|Point  /);
      }
    }
    expect(contestRefusal('UNDO_NOT_AVAILABLE', 409, { act: 'withdraw', pointNumber: 2, viaUndo: true }).message).toBe('This can’t be done in the assessment’s current state.');
  });

  /* 17.2-UI-SPEC pilot amendment 5 (17.2-PLAN-CHECK ruling 24): a reply refused by the point's reply limit. */
  it('reads the reply limit by the served limit, keeping the text, and drops the point number the page does not hold', () => {
    expect(contestRefusal('CONTEST_POINT_LIMIT', 409, { act: 'reply', ...point, limit: 'replies' })).toEqual({
      message: 'Point 2 already has the most replies it can hold (100). Your text is kept. Raise a follow-up point instead.',
      kind: 'blocked',
    });
    expect(contestRefusal('CONTEST_POINT_LIMIT', 409, { act: 'reply', limit: 'replies' })).toEqual({
      message: 'This point already has the most replies it can hold (100). Your text is kept. Raise a follow-up point instead.',
      kind: 'blocked',
    });
    for (const limit of ['per-person', 'per-round'] as const) {
      expect(contestRefusal('CONTEST_POINT_LIMIT', 409, { act: 'reply', ...point, limit }).message).toBe('This can’t be done in the assessment’s current state.');
    }
    expect(contestRefusal('CONTEST_POINT_LIMIT', 409, { act: 'answer', ...point, limit: 'replies' }).message).toBe('This can’t be done in the assessment’s current state.');
  });
});

/* Phase 17.2 (17.2-10; 17.2-UI-SPEC §12 W3; D-11): sending the assessment back. */
describe('family W3: send back (17.2-10)', () => {
  const context: ContestRefusalContext = { act: 'send-back', roundNumber: 1 };
  const rows: Array<[number | undefined, ConflictReason | undefined, string, 'field' | 'blocked' | 'retryable']> = [
    [409, 'SEND_BACK_NEEDS_OPEN_POINT', 'Raise a contest point first. You can send the assessment back once you have an open point in this round.', 'blocked'],
    [403, 'SEND_BACK_NOT_PERMITTED', 'Only risk owners and executive approvers can send the assessment back.', 'blocked'],
    [403, 'NOT_A_PARTICIPANT', 'Only risk owners and executive approvers can send the assessment back.', 'blocked'],
    [409, 'ACCEPTANCE_ROUND_NOT_OPEN', 'Acceptance round 1 has already ended. Refresh the page to see where it stands.', 'blocked'],
    [409, 'ACCEPTANCE_ROUND_CHANGED', 'Acceptance round 1 has already ended. Refresh the page to see where it stands.', 'blocked'],
    [400, undefined, 'Keep the message to 2,000 characters or fewer.', 'field'],
    [undefined, undefined, 'We couldn’t send the assessment back. Nothing changed. Try again.', 'retryable'],
    [502, undefined, 'We couldn’t send the assessment back. Nothing changed. Try again.', 'retryable'],
  ];

  it.each(rows)('reads %s %s as its W3 sentence', (status, reason, message, kind) => {
    expect(contestRefusal(reason, status, context)).toEqual({ message, kind });
  });
});

/* Phase 17.2 (17.2-10; 17.2-UI-SPEC §12 W4; D-12): the additions to family V. */
describe('family W4: the contest items in V3 and V5 (17.2-10)', () => {
  it('lists Every contest point answered among V3’s outstanding labels, unchanged in form', () => {
    expect(reviewRefusal('submit', { status: 409, reason: 'SUBMISSION_NOT_READY' }, { outstandingLabels: ['Every contest point answered', 'Marked reviewed'] })).toEqual({
      message: 'This assessment isn’t ready to submit: Every contest point answered and Marked reviewed. The checklist shows what’s outstanding.',
      kind: 'blocked',
    });
  });

  it('appends the open contest points to V5’s RELEASE_NOT_READY, in the singular and the plural', () => {
    const waitingRisks = [{ riskId: 'r-1', riskNumber: 'R-001', waitingOn: ['Riley Chen'] }];
    expect(releaseAndCloseRefusal({ status: 409, reason: 'RELEASE_NOT_READY' }, { waitingRisks, contestPoints: [4, 3] })).toEqual({
      message: 'Not every risk has a valid decision yet: R-001 waits on Riley Chen; 2 contest points are open: Point 3, Point 4. Refresh the page to see the latest.',
      kind: 'blocked',
    });
    expect(releaseAndCloseRefusal({ status: 409, reason: 'RELEASE_NOT_READY' }, { waitingRisks, contestPoints: [3] })?.message).toBe(
      'Not every risk has a valid decision yet: R-001 waits on Riley Chen; 1 contest point is open: Point 3. Refresh the page to see the latest.',
    );
    expect(releaseAndCloseRefusal({ status: 409, reason: 'RELEASE_NOT_READY' }, { waitingRisks })?.message).toBe(
      'Not every risk has a valid decision yet: R-001 waits on Riley Chen. Refresh the page to see the latest.',
    );
  });

  it('keeps the release action’s own sentence when only contest points are open, as for a refusal naming no risk', () => {
    expect(releaseAndCloseRefusal({ status: 409, reason: 'RELEASE_NOT_READY' }, { waitingRisks: [], contestPoints: [3] })).toBeNull();
  });
});

/*
 * Phase 22 (22-22; 22-UI-SPEC §12 family AA3; D-06, D-18): a refused reference write. A 403 says who maintains reference
 * data; RISK_TYPE_RETIRED names the retired type at the field; anything else on a retire or reinstate is put back with
 * Try again.
 */
describe('family AA3: reference data (22-22)', () => {
  it('words the reference write 403 and RISK_TYPE_RETIRED verbatim', async () => {
    const { referenceRefusal, riskTypeRetiredMessage } = await import('./refusal-copy');
    expect(referenceRefusal({ status: 403 }, { act: 'retire', name: 'Legacy' })).toEqual({ message: 'Reference data is maintained by the Admin. You can read and export it.', kind: 'blocked' });
    expect(riskTypeRetiredMessage('Legacy')).toBe('“Legacy” is retired. Choose an active Risk Type.');
    expect(riskTypeRetiredMessage(null)).toBe('Choose an active Risk Type.');
    expect(referenceRefusal({ status: 409, reason: 'RISK_TYPE_RETIRED' }, { act: 'retire', name: 'Legacy' })).toEqual({ message: '“Legacy” is retired. Choose an active Risk Type.', kind: 'field' });
  });

  it('puts a failed retire or reinstate back, with Try again', async () => {
    const { referenceRefusal } = await import('./refusal-copy');
    expect(referenceRefusal({ status: 503 }, { act: 'retire', name: 'Legacy' })).toEqual({ message: 'We couldn’t retire “Legacy”. It’s back where it was.', kind: 'retryable' });
    expect(referenceRefusal({}, { act: 'reinstate', name: 'Legacy' })).toEqual({ message: 'We couldn’t reinstate “Legacy”. It’s back where it was.', kind: 'retryable' });
  });

  it('reads the Risk save’s RISK_TYPE_RETIRED without a reload', async () => {
    const { assessmentEditRefusalMessage } = await import('./refusal-copy');
    expect(assessmentEditRefusalMessage('RISK_TYPE_RETIRED')).toBe('Choose an active Risk Type.');
  });
});

/* 22-UI-SPEC pilot amendment 4 (rulings 17, 27; RC-Y2-W1): the draft card's refusals that ask for a refresh. */
describe('the assessment draft’s refusals with Refresh page', () => {
  it('offers Refresh page with exactly the four reasons 22-14 serves on generate assessment and retry', () => {
    for (const reason of ['QUESTIONNAIRE_NOT_SUBMITTED', 'ASSESSMENT_STARTED', 'REQUEST_NOT_ELIGIBLE', 'ASSESSMENT_DRAFT_IN_PROGRESS'] as const) {
      expect(assessmentDraftRefusalRefreshes(reason), reason).toBe(true);
    }
    for (const reason of [undefined, 'AI_CLASSIFICATION_ABOVE_CEILING', 'AI_POLICY_NOT_CONFIGURED', 'AI_PROPOSALS_OPEN'] as const) {
      expect(assessmentDraftRefusalRefreshes(reason), String(reason)).toBe(false);
    }
  });
});

/* 22-UI-SPEC §12 AA4 (G-20; D-22): a refused start without AI. */
describe('manualStartRefusal (family AA4)', () => {
  const blocked = (message: string, refresh: boolean) => ({ message, kind: 'blocked', refresh });

  it('reads MANUAL_START_NOT_AVAILABLE by why it is not available, with Refresh page', () => {
    const notAvailable = (because?: 'generation-allowed' | 'job-running' | 'record-exists') => ({ status: 409, reason: 'MANUAL_START_NOT_AVAILABLE' as const, ...(because ? { because } : {}) });
    expect(manualStartRefusal('questionnaire', notAvailable('generation-allowed'))).toEqual(blocked('AI generation is available for this request, so start it with Generate questionnaire.', true));
    expect(manualStartRefusal('assessmentDraft', notAvailable('generation-allowed'))).toEqual(blocked('AI generation is available for this request, so start it with Generate assessment draft.', true));
    expect(manualStartRefusal('assessmentDraft', notAvailable('job-running'))).toEqual(blocked('A generation is running for this request. Wait for it to finish or fail.', true));
    expect(manualStartRefusal('questionnaire', notAvailable('record-exists'))).toEqual(blocked('A questionnaire already exists for this request. Refresh the page to open it.', true));
    expect(manualStartRefusal('assessmentDraft', notAvailable('record-exists'))).toEqual(blocked('A draft already exists for this request. Refresh the page to open it.', true));
    expect(manualStartRefusal('questionnaire', notAvailable())).toEqual(blocked('This can’t be started without AI in the request’s current state. Refresh the page to see where it is.', true));
  });

  it('reads 13’s assignee rule in AA4’s words', () => {
    expect(manualStartRefusal('questionnaire', { status: 403, reason: 'NOT_ASSIGNED_ANALYST' }, { assigneeName: 'Bob Doe' })).toEqual(blocked('Only Bob Doe, the assigned Security Analyst, can start this without AI.', false));
    expect(manualStartRefusal('questionnaire', { status: 403, reason: 'NOT_ASSIGNED_ANALYST' })).toEqual(blocked('Only the assigned Security Analyst can start this without AI.', false));
    expect(manualStartRefusal('assessmentDraft', { status: 409, reason: 'REQUEST_UNASSIGNED' })).toEqual(blocked('Pick up this request first, then start it without AI.', false));
    expect(manualStartRefusal('assessmentDraft', { status: 403, reason: 'OWN_REQUEST' })).toEqual(blocked('You raised this request, so another Security Analyst starts it.', false));
  });

  it('reads generation’s own lifecycle refusals in the generation families’ words, with Refresh page', () => {
    expect(manualStartRefusal('assessmentDraft', { status: 409, reason: 'QUESTIONNAIRE_NOT_SUBMITTED' })).toEqual(blocked('Draft generation can begin only after the linked questionnaire is submitted.', true));
    expect(manualStartRefusal('assessmentDraft', { status: 409, reason: 'ASSESSMENT_STARTED' })).toEqual(blocked('An assessment already exists for this request, so a draft can’t be generated.', true));
    expect(manualStartRefusal('questionnaire', { status: 409, reason: 'REQUEST_NOT_ELIGIBLE' })).toEqual(blocked('A questionnaire can be generated only while the request is submitted, and this request has moved on.', true));
  });

  it('reads a refused permission, a missing record and anything else by status', () => {
    // 22 review UI 8: a 403 says who can, never a dead end.
    expect(manualStartRefusal('questionnaire', { status: 403 })).toEqual(blocked('Only the assigned Security Analyst can start this without AI.', false));
    expect(manualStartRefusal('questionnaire', { status: 404 })).toEqual(blocked('This request is no longer available.', false));
    expect(manualStartRefusal('assessmentDraft', { status: 404 })).toEqual(blocked('This questionnaire is no longer available.', false));
    expect(manualStartRefusal('questionnaire', { status: 500 })).toEqual({ message: 'We couldn’t start it without AI. Try again.', kind: 'retryable', refresh: false });
    expect(manualStartRefusal('questionnaire', {})).toEqual({ message: 'We couldn’t start it without AI. Try again.', kind: 'retryable', refresh: false });
  });
});

/* 22 review LW-06: a division cleared while the unit is kept is refused at businessUnit, worded as the unit's next step. */
describe('requestListFieldRefusal (family AA2; 22 review LW-06)', () => {
  it('words a unit refused with no division sent at the unit field, asking for a division first', () => {
    expect(requestListFieldRefusal('BUSINESS_UNIT_NOT_ON_LIST', { division: '', businessUnit: 'Security Operations' })).toEqual({ field: 'businessUnit', message: 'Choose a division first.' });
    expect(requestListFieldRefusal('BUSINESS_UNIT_NOT_ON_LIST', { division: 'Technology' })).toEqual({ field: 'businessUnit', message: 'Choose a business unit in Technology.' });
  });
});
