/**
 * The closed vocabulary of refusal reasons CSRM names in `error.details.reason`: a workflow conflict (409), an
 * identity-relative refusal (403, Phase 13's OWN_REQUEST), since Phase 14 the request attachment refusals, and since
 * the stage B amendment one retryable 503 (ATTACHMENT_BUSY).
 *
 * Each code names the one rule that refused the operation, and no more than the relationship state
 * the caller is already served: `REQUEST_WORK_STARTED` says that work has started, never which work,
 * because a Requestor sees an unreleased questionnaire or an assessment only as `unavailable`.
 *
 * Phase 14's statuses (D-04 item 10, D-11; 14-RESEARCH Settled 8):
 * - 400 `ATTACHMENT_EMPTY`;
 * - 403 `NOT_UPLOADER`, `NOT_REMOVER`;
 * - 409 `ATTACHMENTS_NOT_CONFIGURED`, `ATTACHMENTS_CLOSED`, `ATTACHMENT_NOTE_REQUIRED`, `ATTACHMENT_NOTE_INVALID`,
 *   `ATTACHMENT_LIMIT_REACHED`, `ATTACHMENT_LIFETIME_LIMIT_REACHED`, `ATTACHMENT_QUARANTINED`, `ATTACHMENT_BLOCKED`,
 *   `ATTACHMENT_REMOVED`, `ATTACHMENT_UNAVAILABLE`, `ATTACHMENT_INTEGRITY_FAILED`, `ATTACHMENT_TEXT_UNAVAILABLE`,
 *   `ATTACHMENT_NOT_TEXT_BEARING`, `REQUEST_HAS_ATTACHMENTS`;
 * - 413 `ATTACHMENT_TOO_LARGE`;
 * - 415 `ATTACHMENT_TYPE_NOT_ALLOWED`, `ATTACHMENT_CONTENT_MISMATCH`, `ATTACHMENT_MACRO_ENABLED`, `ATTACHMENT_ENCRYPTED`,
 *   `ATTACHMENT_LEGACY_OFFICE`, and since the stage B amendment (2026-10-11) `ATTACHMENT_UNSUPPORTED_STRUCTURE` (a ZIP
 *   structure CSRM will not read: an archive comment, a bound, ZIP64 or an unusual method; IN-202) and
 *   `ATTACHMENT_ACTIVE_CONTENT` (Office active content beyond macros; WR-205);
 * - 422 `ATTACHMENT_MALWARE_FOUND`, the only reason served with a `detection` name beside it;
 * - 503 `ATTACHMENT_BUSY` (the stage B amendment; WR-204): the screening or extraction queue is full, so the upload or
 *   the AI inclusion is refused at once and may be retried. It is the only reason a 5xx carries.
 *
 * Phase 15's statuses: 400 `INSTRUCTION_TOO_LONG`, `INSTRUCTION_CHARACTERS_NOT_ALLOWED`, `INSTRUCTION_REPEATS_REQUESTOR_TEXT`;
 * 409 for its other nine.
 *
 * Phase 16's statuses (D-03 item 10): 409 for all four, `RISK_WITHDRAWN`, `RISK_NOT_WITHDRAWN`, `AI_ACCEPT_NOT_PERMITTED`
 * and `REQUEST_HAS_ASSESSMENT`, and 409 for the code review amendment's `RISK_CURATION_UNDO_UNAVAILABLE`.
 *
 * Phase 19's statuses (D-03 group 4): 422 `EXPORT_ROW_LIMIT`, the only reason served with `rowCount` and `rowCap` beside
 * it; 422 `EXPORT_CELL_TOO_LONG` (the review amendment, 2026-10-17), the only one served with `column` and `cellLimit`;
 * 409 `ASSESSMENT_NOT_RELEASED`, `IMPORT_DECISION_MISSING` and `IMPORT_REVIEW_EXPIRED`; 415 `IMPORT_FILE_TYPE`;
 * 413 `IMPORT_FILE_TOO_LARGE`; 422 for the other thirteen import file refusals, and 422 `IMPORT_CSV_MALFORMED` (the
 * import record's Phase 19 execution amendment, 2026-10-17). Only an `IMPORT_` reason is served with the closed `found`
 * details beside it, and `found.line` only beside `IMPORT_CSV_MALFORMED`.
 *
 * Phase 17's statuses (D-03 item 11): 403 `NOT_A_PARTICIPANT`, `RESPONSE_NOT_PERMITTED` and Phase 13's
 * `NOT_ASSIGNED_ANALYST`; 409 for the other sixteen, Phase 13's `REQUEST_UNASSIGNED` among them.
 *
 * Phase 17.1's statuses (D-03 item 11): 403 `NOT_PEER_APPROVER` and `DECISION_NOT_PERMITTED`; 409 for the other
 * twenty-two, the five assessment-side reasons among them.
 *
 * Phase 17.2's statuses (D-02 item 10): 403 `CONTEST_POINT_NOT_RAISER` and `SEND_BACK_NOT_PERMITTED`; 409 for the other
 * six, `CONTEST_POINT_LIMIT` the only one served with its `limit` beside it.
 *
 * The same list is declared in both conflict response schemas of `docs/references/specification.json`
 * and in the web's `apps/csrm/src/lib/api/conflict-reasons.ts`; `tests/conflict-reasons.unit.test.ts`
 * proves the three are one list. Adding, renaming or removing a code is a contract change in all three.
 */
export const CONFLICT_REASONS = Object.freeze([
  "REQUEST_NOT_SUBMITTED",
  "REQUEST_WORK_STARTED",
  "REQUEST_NOT_ELIGIBLE",
  "ASSESSMENT_STARTED",
  "ASSESSMENT_NOT_MUTABLE",
  "QUESTIONNAIRE_NOT_SUBMITTED",
  "QUESTIONNAIRE_NOT_ANSWERABLE",
  "QUESTIONNAIRE_ALREADY_SUBMITTED",
  "QUESTIONNAIRE_INCOMPLETE",
  "QUESTIONNAIRE_HAS_NO_QUESTIONS",
  "QUESTIONNAIRE_RELEASED",
  "ALREADY_IN_ANALYST_REVIEW",
  "DEFINITION_INVALID",
  "DEFINITION_CONFLICT",
  "HISTORY_UNAVAILABLE",
  "QUESTION_REMOVED",
  "QUESTION_HAS_DEPENDENTS",
  "LAST_ACTIVE_QUESTION",
  "ANSWER_DATA_INVALID",
  "AI_CLASSIFICATION_ABOVE_CEILING",
  "AI_POLICY_NOT_CONFIGURED",
  "AI_PROPOSAL_ALREADY_DECIDED",
  "AI_SUGGESTION_CONTROL_CHANGED",
  "AI_ACCEPT_WITH_PLANNED_CONTROL",
  // WR-103: the run's decision history can't take the record of a decision or an AI field edit, so it is refused.
  "AI_RUN_RECORD_UNAVAILABLE",
  /*
   * Phase 13 (D-05 to D-08, G-1): the request assignment refusals. The list also covers 403 identity refusals
   * (2026-10-01 confirmation): OWN_REQUEST refuses an analyst every assignment action on a request they raised,
   * which no reload or state change resolves, so it stays a 403.
   */
  "OWN_REQUEST",
  "ASSIGNMENT_CHANGED",
  "ASSIGNEE_NOT_ELIGIBLE",
  "ASSIGNMENT_REQUIRED",
  // Phase 13 (D-21, D-22): a request that takes no new note now, and a request at its 500-note limit.
  "NOTES_CLOSED",
  "NOTES_LIMIT_REACHED",
  // Phase 13 (D-21): a request that holds a note is never deleted, so no note is orphaned.
  "REQUEST_HAS_NOTES",
  /*
   * Phase 13 (D-20, O-5): only a request's own requestor submits it. An analyst may amend another person's draft but
   * never attest it; like OWN_REQUEST this is an identity-relative refusal that no reload resolves, so it is a 403.
   */
  "NOT_REQUEST_REQUESTOR",
  // Phase 14 (D-04 item 10, D-11): the request attachment refusals, with the statuses listed in the module comment.
  "ATTACHMENTS_NOT_CONFIGURED",
  "ATTACHMENTS_CLOSED",
  "ATTACHMENT_NOTE_REQUIRED",
  "ATTACHMENT_NOTE_INVALID",
  "ATTACHMENT_LIMIT_REACHED",
  "ATTACHMENT_LIFETIME_LIMIT_REACHED",
  "ATTACHMENT_QUARANTINED",
  "ATTACHMENT_BLOCKED",
  "ATTACHMENT_REMOVED",
  "ATTACHMENT_UNAVAILABLE",
  "ATTACHMENT_INTEGRITY_FAILED",
  "ATTACHMENT_TEXT_UNAVAILABLE",
  "ATTACHMENT_NOT_TEXT_BEARING",
  // A request that holds any file, removed and blocked ones included, is never deleted (beside REQUEST_HAS_NOTES).
  "REQUEST_HAS_ATTACHMENTS",
  "ATTACHMENT_TOO_LARGE",
  "ATTACHMENT_EMPTY",
  "ATTACHMENT_TYPE_NOT_ALLOWED",
  "ATTACHMENT_CONTENT_MISMATCH",
  "ATTACHMENT_MACRO_ENABLED",
  "ATTACHMENT_ENCRYPTED",
  "ATTACHMENT_LEGACY_OFFICE",
  "ATTACHMENT_MALWARE_FOUND",
  // Identity-relative 403s like OWN_REQUEST: only the uploader (or an analyst) removes, only the remover restores.
  "NOT_UPLOADER",
  "NOT_REMOVER",
  // The stage B amendment (2026-10-11; 14-PILOT-RULINGS.md, contract item 5): two 415s and the retryable 503.
  "ATTACHMENT_UNSUPPORTED_STRUCTURE",
  "ATTACHMENT_ACTIVE_CONTENT",
  "ATTACHMENT_BUSY",
  /*
   * Phase 15 (D-03 item 9; the run record's Phase 15 amendment, "Closed reasons"): the AI proposal and gate refusals
   * (409) and, after QUESTIONNAIRE_ANSWERED, the instruction refusals (400). QUESTIONNAIRE_ANSWERED was a generation job
   * failure code only; a replacement of an answered questionnaire is now refused at enqueue too (Q-1).
   */
  "AI_PROPOSALS_OPEN",
  "AI_PROPOSAL_STALE",
  "QUESTIONNAIRE_HAS_ANALYST_CHANGES",
  "QUESTION_ANSWERED",
  "ASSESSMENT_DRAFT_IN_PROGRESS",
  "AI_PROPOSAL_RUN_LIMIT",
  "AI_PROPOSAL_UNDO_UNAVAILABLE",
  "ANSWERED_QUESTION_AFFECTED",
  "QUESTIONNAIRE_ANSWERED",
  "INSTRUCTION_TOO_LONG",
  "INSTRUCTION_CHARACTERS_NOT_ALLOWED",
  "INSTRUCTION_REPEATS_REQUESTOR_TEXT",
  /*
   * Phase 16 (D-03 item 10; the approved record "Operations, Functions and Reasons" and the Phase 12 record's Phase 16
   * amendment): the risk curation refusals, all 409s, added in one contract change ahead of the plans that throw them.
   * A mutation, decision or rewrite that targets a withdrawn Risk; a reinstatement whose Risks are all active; an
   * AI-proposed Accept that would leave the residual rating High or Critical (D-38); the delete of a request that holds a
   * Risk Assessment (checked before REQUEST_HAS_NOTES and REQUEST_HAS_ATTACHMENTS).
   */
  "RISK_WITHDRAWN",
  "RISK_NOT_WITHDRAWN",
  "AI_ACCEPT_NOT_PERMITTED",
  "REQUEST_HAS_ASSESSMENT",
  /*
   * The Phase 16 code review amendment (2026-10-16; 16-REVIEW BE1-03), a 409: a withdrawal or reinstatement Undo of a
   * Risk whose latest act is not the acting analyst's own withdrawal or reinstatement refuses the whole batch.
   */
  "RISK_CURATION_UNDO_UNAVAILABLE",
  /*
   * Phase 19 (D-03 group 4; the approved records "Exports and the Export Log" and "Import Tolerance"): the export and
   * import refusals, added in one contract change ahead of the plans that throw them. An export over the row cap is a
   * 422 served with `rowCount` and `rowCap` beside it (D-16, D-17). An unreleased assessment the analyst can read is
   * a 409, one code Phase 17 D-29 reuses for a participant's export before release (D-15).
   */
  "EXPORT_ROW_LIMIT",
  "ASSESSMENT_NOT_RELEASED",
  /*
   * The Phase 19 review amendment (2026-10-17, G-6; BE1-02): an xlsx export whose text cell, as written, is longer than
   * Excel's 32,767-character limit is a 422 served with `column` (the column key) and `cellLimit` beside it. CSV is
   * written whole.
   */
  "EXPORT_CELL_TOO_LONG",
  /*
   * The import file refusals (D-25 to D-27; the import record's "File Refusals"): one code per file CSRM will not read,
   * each served with the closed `found` details where the record names them, and worded as fix-it copy by the web.
   */
  "IMPORT_FILE_TYPE",
  "IMPORT_FILE_TOO_LARGE",
  "IMPORT_TOO_MANY_ROWS",
  "IMPORT_ENCODING_WINDOWS_1252",
  "IMPORT_ENCODING_UTF16",
  "IMPORT_ENCODING_UNKNOWN",
  "IMPORT_DELIMITER",
  "IMPORT_LEGACY_XLS",
  "IMPORT_MACRO_WORKBOOK",
  "IMPORT_ENCRYPTED_WORKBOOK",
  "IMPORT_WORKBOOK_TOO_LARGE",
  "IMPORT_NO_HEADER",
  "IMPORT_NO_ROWS",
  "IMPORT_DUPLICATE_HEADER",
  "IMPORT_MISSING_COLUMN",
  /* The import commit's refusals (D-30): a `similar` row without a decision, and an expired or unknown review. */
  "IMPORT_DECISION_MISSING",
  "IMPORT_REVIEW_EXPIRED",
  /*
   * The import record's Phase 19 execution amendment (2026-10-17, G-6): a `.csv` whose UTF-8 text the CSV parser
   * refuses (an unclosed quote, an invalid closing quote, a record whose field count differs from the header's) is a
   * 422 served with `found.line`, the 1-based source line, when the parser reports one.
   */
  "IMPORT_CSV_MALFORMED",
  /*
   * Phase 17 (D-03 item 11; docs/contract-gaps/phase-17-response-rounds.md "Operations, Functions, Reasons and Bounds"):
   * the response round, participant and residual reassessment refusals, in the approved record's order, added in one
   * contract change ahead of the plans that throw them. All are 409s except the two identity-relative 403s,
   * NOT_A_PARTICIPANT and RESPONSE_NOT_PERMITTED. RELEASE_FOR_RESPONSE_NOT_READY is served with its outstanding
   * readiness keys and RESPONSE_INCOMPLETE with its closed issue list, each in its own error schema
   * (ReleaseForResponseNotReadyErrorResponse, ResponseIncompleteErrorResponse).
   */
  "RESPONSE_ROUND_OPEN",
  "RESPONSE_ROUND_NOT_OPEN",
  "RELEASE_FOR_RESPONSE_NOT_READY",
  "OWNER_NOT_ELIGIBLE",
  "OWNER_IS_ASSIGNED_ANALYST",
  "ACTOR_IS_RISK_OWNER",
  "RESPONSE_ALREADY_SUBMITTED",
  "CONTROL_ALREADY_ON_RISK",
  "RESPONSES_UNDECIDED",
  "RESPONSE_CHANGED",
  "RESPONSE_INCOMPLETE",
  "RESPONSE_ITEM_DECIDED",
  "RESPONSE_DECISION_UNDO_UNAVAILABLE",
  "RESPONSE_ROUND_LIMIT",
  "RESIDUAL_REASSESSMENT_NOT_ELIGIBLE",
  "NOT_A_PARTICIPANT",
  "RESPONSE_NOT_PERMITTED",
  /*
   * Phase 13's assigned-analyst refusals (D-10), published by Phase 17 because its release for response returns them
   * first: 409 REQUEST_UNASSIGNED (nobody holds the request) and 403 NOT_ASSIGNED_ANALYST (someone else holds it).
   */
  "REQUEST_UNASSIGNED",
  "NOT_ASSIGNED_ANALYST",
  /*
   * Phase 17.1 (D-03 item 11; the approved records docs/contract-gaps/phase-17.1-review-and-peer-approval.md,
   * phase-17.1-acceptance-rounds-and-decisions.md and phase-17.1-release-and-close.md, "Operations, Functions, Reasons and
   * Bounds"): the review, peer approval, acceptance round, executive approver, decision and release-and-close refusals,
   * in 17.1-01's recorded order, added in one contract change ahead of the plans that throw them. All are 409s except the
   * identity-relative 403s NOT_PEER_APPROVER (the pilot's G-6 ruling 1) and DECISION_NOT_PERMITTED. REVIEW_NOT_READY and
   * SUBMISSION_NOT_READY are served with their outstanding readiness items (AcceptanceReadinessErrorResponse),
   * EXECUTIVE_APPROVER_NOT_ELIGIBLE with the risk and the eligibility detail (ExecutiveApproverRefusalErrorResponse) and
   * RELEASE_NOT_READY with the risks still waiting (ReleaseNotReadyErrorResponse).
   */
  "REVIEW_NOT_READY",
  "SUBMISSION_NOT_READY",
  "REVIEW_NOT_CURRENT",
  "PEER_APPROVAL_REQUIRED",
  "PEER_APPROVER_NOT_ELIGIBLE",
  "NOT_PEER_APPROVER",
  "ACCEPTANCE_ROUND_OPEN",
  "ACCEPTANCE_ROUND_NOT_OPEN",
  "ACCEPTANCE_ROUND_CHANGED",
  "ACCEPTANCE_ROUND_LIMIT",
  "EXECUTIVE_APPROVER_NOT_ELIGIBLE",
  "EXECUTIVE_APPROVER_NOT_NEEDED",
  "ACTOR_IS_EXECUTIVE_APPROVER",
  "DECISION_NOT_AVAILABLE",
  "DECISION_CHANGED",
  "ACCEPT_NOT_AVAILABLE",
  "DECISION_FIELD_NOT_WRITABLE",
  "RELEASE_NOT_READY",
  "DECISION_NOT_PERMITTED",
  /*
   * The assessment-side reasons (Phase 10's W-1 and Phase 16's BE2-11; 17.1-PLAN-CHECK decision 6 and new decision 15,
   * approved at G-6), all 409s: every bare 409 of the assessment save, the Risk create and save and the AI decision
   * carries one from 17.1-04, and release and close's unconfirmed re-read from 17.1-10. Registered here only.
   */
  "ASSESSMENT_CHANGED",
  "ASSESSMENT_RECORD_UNAVAILABLE",
  "AI_PROPOSAL_NOT_APPLICABLE",
  "RISK_LIMIT_REACHED",
  "RELEASE_NOT_CONFIRMED",
  /*
   * Phase 17.2 (D-02 item 10; the approved record docs/contract-gaps/phase-17.2-contest-points.md, "Operations,
   * Functions, Reasons and Bounds"): the contest point, send back and undo refusals, in 17.2-01's recorded order, added in
   * one contract change ahead of the plans that throw them. All are 409s except the identity-relative 403s
   * CONTEST_POINT_NOT_RAISER (a participant acting on a point someone else raised) and SEND_BACK_NOT_PERMITTED (a
   * Requestor who owns and approves no risk). CONTEST_POINT_LIMIT is served with its closed limit
   * (ContestPointLimitErrorResponse).
   */
  "CONTEST_POINT_NOT_RAISER",
  "CONTEST_POINT_CLOSED",
  "CONTEST_POINT_NOT_ANSWERED",
  "CONTEST_POINT_CHANGED",
  "CONTEST_POINT_LIMIT",
  "SEND_BACK_NOT_PERMITTED",
  "SEND_BACK_NEEDS_OPEN_POINT",
  "UNDO_NOT_AVAILABLE",
  /*
   * Phase 18 (D-03 item 8; the approved record docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md, "Functions,
   * Grants and Reasons", with records 1 and 2): the risk table, rating, import and saved view refusals, in 18-01's recorded
   * order, added in one contract change ahead of the plans that throw them. 409 RISK_CHANGES_CONFLICT (served with every
   * stale cell, RiskChangesConflictErrorResponse), 400 RISK_CHANGES_INVALID (served with every invalid cell and its closed
   * cell reason, RiskChangesInvalidErrorResponse; a duplicate riskId or key in the bulk body is this reason), 400
   * RISK_CHANGES_TOO_LARGE, 409 ASSESSMENT_RISK_LIMIT, 400 SCALE_VALUE_INVALID, 400 RATING_SCALE_VALUES_REQUIRED, 400
   * RATING_OVERRIDE_REASON_REQUIRED, 409 RISK_IMPORT_DRIFTED, the identity-relative 403 NOT_VIEW_OWNER, 409
   * SAVED_VIEW_NAME_TAKEN, 409 SAVED_VIEW_LIMIT and 400 SAVED_VIEW_INVALID.
   */
  "RISK_CHANGES_CONFLICT",
  "RISK_CHANGES_INVALID",
  "RISK_CHANGES_TOO_LARGE",
  "ASSESSMENT_RISK_LIMIT",
  "SCALE_VALUE_INVALID",
  "RATING_SCALE_VALUES_REQUIRED",
  "RATING_OVERRIDE_REASON_REQUIRED",
  "RISK_IMPORT_DRIFTED",
  "NOT_VIEW_OWNER",
  "SAVED_VIEW_NAME_TAKEN",
  "SAVED_VIEW_LIMIT",
  "SAVED_VIEW_INVALID",
  /*
   * Phase 20 (D-03 item 10; the approved record docs/contract-gaps/phase-20-treatment-tracking.md, "Operations, Functions,
   * Reasons and Bounds"): the post-release refusals, in the record's order, added in one contract change ahead of the plans
   * that throw them. 400 TREATMENT_EVIDENCE_REQUIRED; the identity-relative 403s NOT_RISK_PERSON,
   * TREATMENT_FIELD_NOT_PERMITTED and TREATMENT_ACT_NOT_PERMITTED; 409 otherwise. TREATMENT_CHANGED is served with the
   * current tracking facts (TreatmentConflictResponse).
   */
  "TREATMENT_EVIDENCE_REQUIRED",
  "NOT_RISK_PERSON",
  "TREATMENT_FIELD_NOT_PERMITTED",
  "TREATMENT_ACT_NOT_PERMITTED",
  "RISK_NOT_RELEASED",
  "TREATMENT_NOT_TRACKED",
  "RISK_CLOSED",
  "RISK_NOT_CLOSED",
  "TREATMENT_CHANGED",
  "TREATMENT_COMPLETE",
  "TREATMENT_NOT_COMPLETE",
  "COMPLETION_UNDO_UNAVAILABLE",
  "ACTOR_IS_TREATMENT_OWNER",
  "REVIEW_NOT_APPLICABLE",
  "REVIEW_NOT_DUE",
  "REVIEW_AUTHORITY_MISSING",
  "CONTROL_DELIVERY_NOT_ALLOWED",
  /*
   * Phase 21 (D-03 item 7; 21-PLAN-CHECK ruling 13; the approved record docs/contract-gaps/phase-21-stage-history.md,
   * "Report Keys, Drill-downs, Filters and Reasons"): the management metrics refusals, added in one contract change ahead
   * of the plans that throw them, closing the list. 409 REQUEST_HAS_STAGE_HISTORY (a request with recorded stage history
   * is never deleted), 400 REPORT_RECORDS_QUERY_INVALID (a report drill-down's query its report key does not take) and
   * 400 LIST_FILTER_INVALID (every Risk Register and review queue query refusal). The insight denial names no reason.
   */
  "REQUEST_HAS_STAGE_HISTORY",
  "REPORT_RECORDS_QUERY_INVALID",
  "LIST_FILTER_INVALID",
  /*
   * Phase 22 (D-03 item 9; the approved records docs/contract-gaps/phase-22-configuration-and-change-log.md,
   * phase-22-lists-risk-types-and-asset-owner.md and phase-22-manual-start.md, "Operations, Functions, Reasons and
   * Bounds"): the Admin configuration, list, Risk Type, shared-view and manual-start refusals, added in one contract change
   * ahead of the plans that throw them, closing the list. 409 CONFIGURATION_CHANGED, 400 CONFIGURATION_INVALID,
   * 400 DIVISION_NOT_ON_LIST, 400 BUSINESS_UNIT_NOT_ON_LIST, 409 LIST_LABEL_IN_USE, 409 LIST_LABEL_TAKEN,
   * 409 RISK_TYPE_RETIRED, 409 VIEW_OWNER_NOT_ELIGIBLE, 409 SHARED_VIEW_CHANGED and 409 MANUAL_START_NOT_AVAILABLE.
   */
  "CONFIGURATION_CHANGED",
  "CONFIGURATION_INVALID",
  "DIVISION_NOT_ON_LIST",
  "BUSINESS_UNIT_NOT_ON_LIST",
  "LIST_LABEL_IN_USE",
  "LIST_LABEL_TAKEN",
  "RISK_TYPE_RETIRED",
  "VIEW_OWNER_NOT_ELIGIBLE",
  "SHARED_VIEW_CHANGED",
  "MANUAL_START_NOT_AVAILABLE",
] as const);

/** Phase 13 (D-10): nobody holds the request, a record-state refusal (409); request-assignment-policy.ts re-exports it. */
export const REQUEST_UNASSIGNED = "REQUEST_UNASSIGNED" satisfies (typeof CONFLICT_REASONS)[number];
/** Phase 13 (D-10): someone else holds the request, an identity-relative refusal (403); re-exported there too. */
export const NOT_ASSIGNED_ANALYST = "NOT_ASSIGNED_ANALYST" satisfies (typeof CONFLICT_REASONS)[number];

export type ConflictReason = (typeof CONFLICT_REASONS)[number];

/** The `details` argument of a conflict response: the reason when one is known, nothing otherwise. */
export function conflictDetails(reason: ConflictReason | undefined): { reason: ConflictReason } | undefined {
  return reason ? { reason } : undefined;
}
