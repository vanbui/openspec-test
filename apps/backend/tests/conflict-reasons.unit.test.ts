import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { NOT_ASSIGNED_ANALYST, REQUEST_UNASSIGNED } from "../src/api/csrm-assessment-request/services/request-assignment-policy";
import { CONFLICT_REASONS } from "../src/csrm/conflict-reasons";
import { ATTACHMENT_DETECTION_PATTERN } from "../src/csrm/files/attachment-policy";
import { RISK_CELL_REASONS } from "../src/csrm/risk-table/risk-changes-body";

// Tests compile into `.tmp/tests-dist/tests`; five parents resolve the repository root.
const repositoryDir = path.resolve(__dirname, "..", "..", "..", "..", "..");
const specification = JSON.parse(readFileSync(path.join(repositoryDir, "docs", "references", "specification.json"), "utf8")) as {
  components?: { schemas?: Record<string, { properties?: Record<string, any> }> };
};

function publishedReasons(schemaName: string): string[] {
  const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
  assert.equal(reason?.type, "string", `CONFLICT_REASON_NOT_A_STRING_IN_${schemaName}`);
  assert.ok(Array.isArray(reason?.enum), `CONFLICT_REASON_NOT_A_CLOSED_LIST_IN_${schemaName}`);
  return [...reason.enum as string[]].sort();
}

/** Phase 14's 24 refusal codes (14-05; the approved record's "Content, Limits and Refusals" and "Operations and Functions"). */
const PHASE_14_ATTACHMENT_REASONS = [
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
  "REQUEST_HAS_ATTACHMENTS",
  "ATTACHMENT_TOO_LARGE",
  "ATTACHMENT_EMPTY",
  "ATTACHMENT_TYPE_NOT_ALLOWED",
  "ATTACHMENT_CONTENT_MISMATCH",
  "ATTACHMENT_MACRO_ENABLED",
  "ATTACHMENT_ENCRYPTED",
  "ATTACHMENT_LEGACY_OFFICE",
  "ATTACHMENT_MALWARE_FOUND",
  "NOT_UPLOADER",
  "NOT_REMOVER",
] as const;

/*
 * WR-501 and IN-704 (contract item 4 of the stage B amendment, 2026-10-11): one detection pattern everywhere, with the
 * underscore real ClamAV names use (Win.Test.EICAR_HDB-1, a detection name, not the antivirus test string). A listed
 * file's detection is held to the same pattern as the 422's, and is null when the stored name does not match it.
 */
const DETECTION_PATTERN = "^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$";

/*
 * Orchestrator Confirmations (14-RESEARCH Settled 8): a malware refusal is a 422 with the closed reason
 * ATTACHMENT_MALWARE_FOUND and a bounded detection name. The assessment error schema stays closed, so `detection` is a
 * declared property with its pattern; the questionnaire schema's details stay open.
 */
test("the assessment error schema publishes the malware detection as a bounded string beside the reason", () => {
  const details = specification.components?.schemas?.AssessmentWorkflowErrorResponse?.properties?.error?.properties?.details;
  assert.equal(details?.additionalProperties, false, "ASSESSMENT_ERROR_DETAILS_NOT_CLOSED");
  assert.deepEqual(details?.properties?.detection, {
    type: "string",
    pattern: DETECTION_PATTERN,
    description: details?.properties?.detection?.description,
  }, "DETECTION_NOT_PUBLISHED");
  assert.match(String(details?.properties?.detection?.description), /ATTACHMENT_MALWARE_FOUND/, "DETECTION_NOT_TIED_TO_MALWARE");
  const pattern = new RegExp(details.properties.detection.pattern);
  assert.ok(pattern.test("Csrm.Test.Signature"));
  assert.ok(!pattern.test("Csrm Test"), "DETECTION_ACCEPTS_A_SPACE");
  assert.ok(!pattern.test(`A${"b".repeat(128)}`), "DETECTION_ACCEPTS_129_CHARACTERS");
  assert.ok(pattern.test(`A${"b".repeat(127)}`));
});

test("one detection pattern, admitting the underscore of real ClamAV names, binds the 422's and the listed file's detection (WR-501, IN-704)", () => {
  const schemas = specification.components?.schemas ?? {};
  const malware = schemas.AssessmentWorkflowErrorResponse?.properties?.error?.properties?.details?.properties?.detection;
  assert.equal(malware?.pattern, DETECTION_PATTERN, "THE_422_DETECTION_PATTERN_IS_NOT_THE_ONE_PATTERN");
  const listed = schemas.RequestAttachment?.properties?.detection;
  assert.deepEqual([listed?.type, listed?.maxLength, listed?.pattern], [["string", "null"], 128, DETECTION_PATTERN], "THE_LISTED_DETECTION_IS_NOT_HELD_TO_THE_PATTERN");
  // Strapi serves and logs a detection under this one pattern (the 422, the list and the security event line).
  assert.equal(ATTACHMENT_DETECTION_PATTERN.source, DETECTION_PATTERN, "STRAPI_HOLDS_ANOTHER_DETECTION_PATTERN");
  const pattern = new RegExp(DETECTION_PATTERN);
  assert.ok(pattern.test("Win.Test.EICAR_HDB-1"), "THE_CLAMAV_NAME_IS_REFUSED");
  for (const outside of ["Win Test", "<b>Win</b>", "_Win", "Win\"x", `A${"b".repeat(128)}`]) assert.ok(!pattern.test(outside), `ACCEPTS_${outside}`);
});

/*
 * The stage B amendment (2026-10-11, contract item 5; 14-PILOT-RULINGS.md): three new closed reasons. A ZIP whose
 * structure CSRM will not read (an archive comment, a bound, ZIP64 or an unusual method) is 415
 * ATTACHMENT_UNSUPPORTED_STRUCTURE (IN-202); Office active content beyond macros is 415 ATTACHMENT_ACTIVE_CONTENT
 * (WR-205); a full screening or extraction queue is 503 ATTACHMENT_BUSY, retryable (WR-204).
 */
const STAGE_B_ATTACHMENT_REASONS = ["ATTACHMENT_UNSUPPORTED_STRUCTURE", "ATTACHMENT_ACTIVE_CONTENT", "ATTACHMENT_BUSY"] as const;

test("the stage B attachment reasons join the one closed list (IN-202, WR-204, WR-205)", () => {
  for (const reason of STAGE_B_ATTACHMENT_REASONS) {
    assert.ok((CONFLICT_REASONS as readonly string[]).includes(reason), `${reason}_MISSING`);
  }
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const code of STAGE_B_ATTACHMENT_REASONS) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
      assert.ok(String(reason?.description).includes(code), `${code}_NOT_DESCRIBED_IN_${schemaName}`);
    }
  }
});

/*
 * Phase 15 (D-03 item 9; the run record's Phase 15 amendment, "Closed reasons"; orchestrator decision Q-1): twelve
 * reasons join the list in one contract change. Eleven are new; QUESTIONNAIRE_ANSWERED, until now a generation job
 * failure code only, is refused at enqueue too. The three instruction reasons are 400s, the others 409s. A proposal no
 * longer open keeps Phase 12's AI_PROPOSAL_ALREADY_DECIDED: there is no parallel code.
 */
const PHASE_15_REASONS = [
  "AI_PROPOSALS_OPEN",
  "AI_PROPOSAL_STALE",
  "QUESTIONNAIRE_HAS_ANALYST_CHANGES",
  "QUESTION_ANSWERED",
  "ASSESSMENT_DRAFT_IN_PROGRESS",
  "AI_PROPOSAL_RUN_LIMIT",
  "AI_PROPOSAL_UNDO_UNAVAILABLE",
  "ANSWERED_QUESTION_AFFECTED",
  "INSTRUCTION_TOO_LONG",
  "INSTRUCTION_CHARACTERS_NOT_ALLOWED",
  "INSTRUCTION_REPEATS_REQUESTOR_TEXT",
  "QUESTIONNAIRE_ANSWERED",
] as const;

test("the Phase 15 AI proposal, gate and instruction reasons join the one closed list (D-03 item 9, Q-1)", () => {
  for (const reason of PHASE_15_REASONS) {
    assert.ok((CONFLICT_REASONS as readonly string[]).includes(reason), `${reason}_MISSING`);
  }
  assert.equal((CONFLICT_REASONS as readonly string[]).includes("AI_PROPOSAL_NOT_OPEN"), false, "A_PARALLEL_NOT_OPEN_CODE_EXISTS");
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const code of PHASE_15_REASONS) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
    }
    // The 400s are named with their status, as Phase 14's are; every other new code is a 409.
    for (const code of ["INSTRUCTION_TOO_LONG", "INSTRUCTION_CHARACTERS_NOT_ALLOWED", "INSTRUCTION_REPEATS_REQUESTOR_TEXT"]) {
      assert.ok(String(reason?.description).includes(code), `${code}_NOT_DESCRIBED_IN_${schemaName}`);
    }
  }
});

/*
 * Phase 16 (D-03 item 10; the approved record "Operations, Functions and Reasons"; the Phase 12 record's Phase 16
 * amendment, "Closed reasons"): four 409s join the list in one contract change, ahead of the plans that throw them. A
 * mutation of a withdrawn Risk, a reinstatement of only active Risks, an AI-proposed Accept the residual rating forbids,
 * and the delete of a request that holds an assessment. A proposal no longer open keeps AI_PROPOSAL_ALREADY_DECIDED.
 */
const PHASE_16_REASONS = ["RISK_WITHDRAWN", "RISK_NOT_WITHDRAWN", "AI_ACCEPT_NOT_PERMITTED", "REQUEST_HAS_ASSESSMENT"] as const;

test("the Phase 16 risk curation reasons join the one closed list (D-03 item 10)", () => {
  for (const reason of PHASE_16_REASONS) {
    assert.ok((CONFLICT_REASONS as readonly string[]).includes(reason), `${reason}_MISSING`);
  }
  assert.equal((CONFLICT_REASONS as readonly string[]).includes("AI_PROPOSAL_NOT_OPEN"), false, "A_PARALLEL_NOT_OPEN_CODE_EXISTS");
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const code of PHASE_16_REASONS) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
      assert.ok(String(reason?.description).includes(code), `${code}_NOT_DESCRIBED_IN_${schemaName}`);
    }
  }
});

/*
 * Phase 19 (D-03 group 4, D-16, D-17; the approved record "Exports and the Export Log"): an export over the row cap is
 * refused 422 EXPORT_ROW_LIMIT with the rows it would hold and the cap beside it, as closed, non-negative integers in the
 * assessment error schema's closed details.
 */
test("the Phase 19 export row limit joins the one closed list with its row count and cap (D-16, D-17)", () => {
  assert.ok((CONFLICT_REASONS as readonly string[]).includes("EXPORT_ROW_LIMIT"), "EXPORT_ROW_LIMIT_MISSING");
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    assert.ok((reason?.enum as string[] | undefined)?.includes("EXPORT_ROW_LIMIT"), `EXPORT_ROW_LIMIT_NOT_PUBLISHED_IN_${schemaName}`);
    assert.ok(String(reason?.description).includes("EXPORT_ROW_LIMIT"), `EXPORT_ROW_LIMIT_NOT_DESCRIBED_IN_${schemaName}`);
  }
  const details = specification.components?.schemas?.AssessmentWorkflowErrorResponse?.properties?.error?.properties?.details;
  assert.equal(details?.additionalProperties, false, "ASSESSMENT_ERROR_DETAILS_NOT_CLOSED");
  const { rowCount, rowCap } = details?.properties ?? {};
  assert.deepEqual([rowCount?.type, rowCount?.minimum], ["integer", 0], "ROW_COUNT_NOT_PUBLISHED");
  assert.deepEqual([rowCap?.type, rowCap?.minimum], ["integer", 1], "ROW_CAP_NOT_PUBLISHED");
  for (const [name, property] of [["rowCount", rowCount], ["rowCap", rowCap]] as const) {
    assert.match(String(property?.description), /EXPORT_ROW_LIMIT/, `${name.toUpperCase()}_NOT_TIED_TO_THE_ROW_LIMIT`);
  }
});

/*
 * Phase 19 (D-03 group 4, D-15, D-25 to D-27, D-30; the two approved Phase 19 records): the 19 export and import
 * refusals, appended in this order after the codes Phases 10 to 16 added, in one contract change ahead of the plans that
 * throw them. ASSESSMENT_NOT_RELEASED is shared with Phase 17 D-29 (stop A ruling 1: no EXPORT_NOT_RELEASED).
 */
const PHASE_19_REASONS = [
  "EXPORT_ROW_LIMIT",
  "ASSESSMENT_NOT_RELEASED",
  // The Phase 19 review amendment (2026-10-17, G-6): an xlsx cell longer than Excel allows, after ASSESSMENT_NOT_RELEASED.
  "EXPORT_CELL_TOO_LONG",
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
  "IMPORT_DECISION_MISSING",
  "IMPORT_REVIEW_EXPIRED",
  // The import record's Phase 19 execution amendment (2026-10-17, G-6): a CSV the parser cannot read.
  "IMPORT_CSV_MALFORMED",
] as const;

/*
 * Phase 17 (D-03 item 11; docs/contract-gaps/phase-17-response-rounds.md "Operations, Functions, Reasons and Bounds"):
 * the response round, participant and residual reassessment refusals, in the approved record's order (409 unless
 * stated; NOT_A_PARTICIPANT and RESPONSE_NOT_PERMITTED are 403s), then Phase 13's two assigned-analyst refusals, which
 * Phase 17 publishes because its release for response returns them first (409 REQUEST_UNASSIGNED, 403
 * NOT_ASSIGNED_ANALYST). They are appended after Phase 19's, in one contract change ahead of the plans that throw them,
 * and close the list.
 */
const PHASE_17_REASONS = [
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
  "REQUEST_UNASSIGNED",
  "NOT_ASSIGNED_ANALYST",
] as const;

/*
 * Phase 17.1 (D-03 item 11; the three approved Phase 17.1 records, "Operations, Functions, Reasons and Bounds", and
 * 17.1-01's "Reasons" and "Assessment-side reasons"): the review, peer approval, acceptance round, executive approver,
 * decision and release-and-close refusals in 17.1-01's recorded order (409 unless stated; NOT_PEER_APPROVER, the pilot's
 * G-6 ruling 1, and DECISION_NOT_PERMITTED are 403s), then the five assessment-side reasons of W-1 and BE2-11, all 409s.
 * They are appended after Phase 17's, in one contract change ahead of the plans that throw them; Phase 17.2's follow them.
 */
const PHASE_17_1_REASONS = [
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
  "ASSESSMENT_CHANGED",
  "ASSESSMENT_RECORD_UNAVAILABLE",
  "AI_PROPOSAL_NOT_APPLICABLE",
  "RISK_LIMIT_REACHED",
  "RELEASE_NOT_CONFIRMED",
] as const;

/*
 * Phase 17.2 (D-02 item 10; docs/contract-gaps/phase-17.2-contest-points.md, "Operations, Functions, Reasons and Bounds"):
 * the contest point, send back and undo refusals in 17.2-01's recorded order (409 unless stated; CONTEST_POINT_NOT_RAISER
 * and SEND_BACK_NOT_PERMITTED are 403s). CONTEST_POINT_LIMIT is served with its closed limit in
 * ContestPointLimitErrorResponse. They are appended after Phase 17.1's, in one contract change ahead of the plans that
 * throw them, and close the list.
 */
const PHASE_17_2_REASONS = [
  "CONTEST_POINT_NOT_RAISER",
  "CONTEST_POINT_CLOSED",
  "CONTEST_POINT_NOT_ANSWERED",
  "CONTEST_POINT_CHANGED",
  "CONTEST_POINT_LIMIT",
  "SEND_BACK_NOT_PERMITTED",
  "SEND_BACK_NEEDS_OPEN_POINT",
  "UNDO_NOT_AVAILABLE",
] as const;

/*
 * Phase 18 (D-03 item 8; docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md, "Functions, Grants and Reasons"):
 * the risk table, rating, import and saved view refusals in 18-01's recorded order, each with its status. They are
 * appended after Phase 17.2's, in one contract change ahead of the plans that throw them, and close the list.
 * RISK_CHANGES_CONFLICT is served in RiskChangesConflictErrorResponse and RISK_CHANGES_INVALID in
 * RiskChangesInvalidErrorResponse; a duplicate riskId or key in the bulk body is RISK_CHANGES_INVALID, not
 * RISK_CHANGES_TOO_LARGE (the record's "Bounds" table).
 */
const PHASE_18_REASONS = [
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
] as const;

/** Each Phase 18 reason's status, as the approved record's reason table states it. */
const PHASE_18_REASON_STATUSES: Readonly<Record<(typeof PHASE_18_REASONS)[number], 400 | 403 | 409>> = {
  RISK_CHANGES_CONFLICT: 409,
  RISK_CHANGES_INVALID: 400,
  RISK_CHANGES_TOO_LARGE: 400,
  ASSESSMENT_RISK_LIMIT: 409,
  SCALE_VALUE_INVALID: 400,
  RATING_SCALE_VALUES_REQUIRED: 400,
  RATING_OVERRIDE_REASON_REQUIRED: 400,
  RISK_IMPORT_DRIFTED: 409,
  NOT_VIEW_OWNER: 403,
  SAVED_VIEW_NAME_TAKEN: 409,
  SAVED_VIEW_LIMIT: 409,
  SAVED_VIEW_INVALID: 400,
};

/*
 * Phase 20 (D-03 item 10; docs/contract-gaps/phase-20-treatment-tracking.md, "Operations, Functions, Reasons and Bounds"):
 * the post-release refusals in the record's order, each with its status, appended after Phase 18's in one contract
 * change ahead of the plans that throw them, closing the list. TREATMENT_CHANGED is served in TreatmentConflictResponse.
 */
const PHASE_20_REASON_STATUSES = [
  ["TREATMENT_EVIDENCE_REQUIRED", 400],
  ["NOT_RISK_PERSON", 403],
  ["TREATMENT_FIELD_NOT_PERMITTED", 403],
  ["TREATMENT_ACT_NOT_PERMITTED", 403],
  ["RISK_NOT_RELEASED", 409],
  ["TREATMENT_NOT_TRACKED", 409],
  ["RISK_CLOSED", 409],
  ["RISK_NOT_CLOSED", 409],
  ["TREATMENT_CHANGED", 409],
  ["TREATMENT_COMPLETE", 409],
  ["TREATMENT_NOT_COMPLETE", 409],
  ["COMPLETION_UNDO_UNAVAILABLE", 409],
  ["ACTOR_IS_TREATMENT_OWNER", 409],
  ["REVIEW_NOT_APPLICABLE", 409],
  ["REVIEW_NOT_DUE", 409],
  ["REVIEW_AUTHORITY_MISSING", 409],
  ["CONTROL_DELIVERY_NOT_ALLOWED", 409],
] as const;
const PHASE_20_REASONS = PHASE_20_REASON_STATUSES.map(([code]) => code);

/*
 * Phase 21 (D-03 item 7; 21-PLAN-CHECK ruling 13; docs/contract-gaps/phase-21-stage-history.md, "Report Keys,
 * Drill-downs, Filters and Reasons"): the three management metrics refusals in the record's order, each with its status,
 * appended after Phase 20's in one contract change ahead of the plans that throw them, closing the list.
 */
const PHASE_21_REASON_STATUSES = [
  ["REQUEST_HAS_STAGE_HISTORY", 409],
  ["REPORT_RECORDS_QUERY_INVALID", 400],
  ["LIST_FILTER_INVALID", 400],
] as const;
const PHASE_21_REASONS = PHASE_21_REASON_STATUSES.map(([code]) => code);

/*
 * Phase 22 (D-03 item 9; docs/contract-gaps/phase-22-configuration-and-change-log.md, phase-22-lists-risk-types-and-asset-owner.md
 * and phase-22-manual-start.md, "Operations, Functions, Reasons and Bounds"): the Admin configuration, list, Risk Type,
 * shared-view and manual-start refusals in 22-01's order, each with its status, appended after Phase 21's in one contract
 * change ahead of the plans that throw them, closing the list.
 */
const PHASE_22_REASON_STATUSES = [
  ["CONFIGURATION_CHANGED", 409],
  ["CONFIGURATION_INVALID", 400],
  ["DIVISION_NOT_ON_LIST", 400],
  ["BUSINESS_UNIT_NOT_ON_LIST", 400],
  ["LIST_LABEL_IN_USE", 409],
  ["LIST_LABEL_TAKEN", 409],
  ["RISK_TYPE_RETIRED", 409],
  ["VIEW_OWNER_NOT_ELIGIBLE", 409],
  ["SHARED_VIEW_CHANGED", 409],
  ["MANUAL_START_NOT_AVAILABLE", 409],
] as const;
const PHASE_22_REASONS = PHASE_22_REASON_STATUSES.map(([code]) => code);
/* Where Phase 22's tail starts: every earlier phase's order pin measures from here, not from the list's end. */
const PHASE_22_START = CONFLICT_REASONS.length - PHASE_22_REASONS.length;

test("the 10 Phase 22 reasons close the one list, in 22-01's order, directly after Phase 21's, each described with its status (D-03 item 9)", () => {
  assert.equal(PHASE_22_REASONS.length, 10);
  assert.deepEqual(CONFLICT_REASONS.slice(-PHASE_22_REASONS.length), [...PHASE_22_REASONS], "PHASE_22_REASONS_NOT_APPENDED_IN_ORDER");
  assert.equal(CONFLICT_REASONS.indexOf("LIST_FILTER_INVALID"), PHASE_22_START - 1, "PHASE_22_REASONS_NOT_AFTER_PHASE_21");
  // Reused, never restated (22-01's records): one code per rule, the Phase 13, 17.1 and generation codes the Admin's and
  // the manual start's operations return.
  for (const reused of ["OWN_REQUEST", "REQUEST_UNASSIGNED", "NOT_ASSIGNED_ANALYST", "REQUEST_NOT_ELIGIBLE", "ASSIGNEE_NOT_ELIGIBLE",
    "PEER_APPROVER_NOT_ELIGIBLE", ...PHASE_22_REASONS]) {
    assert.equal(CONFLICT_REASONS.filter((code: string) => code === reused).length, 1, `${reused}_NOT_ONCE`);
  }
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    assert.deepEqual((reason?.enum as string[] | undefined)?.slice(-PHASE_22_REASONS.length), [...PHASE_22_REASONS], `PHASE_22_REASONS_NOT_THE_TAIL_IN_${schemaName}`);
    for (const [code, status] of PHASE_22_REASON_STATUSES) {
      assert.ok(String(reason?.description).includes(`${status} ${code} (`), `${code}_NOT_DESCRIBED_WITH_ITS_STATUS_IN_${schemaName}`);
    }
  }
});

test("the 3 Phase 21 reasons sit, in the record's order, directly after Phase 20's and directly before Phase 22's, each described with its status, and no insight reason (D-03 item 7; ruling 13)", () => {
  assert.equal(PHASE_21_REASONS.length, 3);
  // Phase 22 (D-03 item 9): measured from the start of Phase 22's tail, which now closes the list.
  assert.deepEqual(CONFLICT_REASONS.slice(PHASE_22_START - PHASE_21_REASONS.length, PHASE_22_START), [...PHASE_21_REASONS], "PHASE_21_REASONS_NOT_APPENDED_IN_ORDER");
  assert.equal(CONFLICT_REASONS.indexOf("CONTROL_DELIVERY_NOT_ALLOWED"), PHASE_22_START - PHASE_21_REASONS.length - 1, "PHASE_21_REASONS_NOT_AFTER_PHASE_20");
  for (const code of PHASE_21_REASONS) assert.equal(CONFLICT_REASONS.filter((reason: string) => reason === code).length, 1, `${code}_NOT_ONCE`);
  // Ruling 13: the insight denial keeps its message-only 403, so no insight-scope reason is listed or published.
  assert.equal(CONFLICT_REASONS.some((code) => code.startsWith("INSIGHT_")), false, "INSIGHT_REASON_LISTED");
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const [code, status] of PHASE_21_REASON_STATUSES) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
      assert.ok(String(reason?.description).includes(`${status} ${code} (`), `${code}_NOT_DESCRIBED_WITH_ITS_STATUS_IN_${schemaName}`);
    }
    assert.equal((reason?.enum as string[]).some((code) => code.startsWith("INSIGHT_")), false, `INSIGHT_REASON_PUBLISHED_IN_${schemaName}`);
  }
});

test("the 17 Phase 20 reasons sit, in the record's order, directly after Phase 18's and directly before Phase 21's, each described with its status (D-03 item 10)", () => {
  assert.equal(PHASE_20_REASONS.length, 17);
  const phase20End = PHASE_22_START - PHASE_21_REASONS.length;
  assert.deepEqual(CONFLICT_REASONS.slice(phase20End - PHASE_20_REASONS.length, phase20End), [...PHASE_20_REASONS], "PHASE_20_REASONS_NOT_APPENDED_IN_ORDER");
  assert.equal(CONFLICT_REASONS.indexOf("SAVED_VIEW_INVALID"), PHASE_22_START - PHASE_21_REASONS.length - PHASE_20_REASONS.length - 1, "PHASE_20_REASONS_NOT_AFTER_PHASE_18");
  // Reused, never restated (the approved record): one code per rule.
  for (const reused of ["OWN_REQUEST", "ASSESSMENT_NOT_MUTABLE", "ASSESSMENT_CHANGED", "OWNER_NOT_ELIGIBLE", "ACTOR_IS_RISK_OWNER", "ACTOR_IS_EXECUTIVE_APPROVER",
    "DECISION_NOT_PERMITTED", "ATTACHMENTS_CLOSED", "SCALE_VALUE_INVALID", "RATING_SCALE_VALUES_REQUIRED", "RATING_OVERRIDE_REASON_REQUIRED", ...PHASE_20_REASONS]) {
    assert.equal(CONFLICT_REASONS.filter((code) => code === reused).length, 1, `${reused}_NOT_ONCE`);
  }
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const [code, status] of PHASE_20_REASON_STATUSES) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
      assert.ok(String(reason?.description).includes(`${status} ${code} (`), `${code}_NOT_DESCRIBED_WITH_ITS_STATUS_IN_${schemaName}`);
    }
  }
});

/** The Phase 19 reasons as they sit in the list: directly before Phase 17's, then Phase 17.1's, then Phase 17.2's. */
function phase19Slice(): string[] {
  const end = PHASE_22_START - PHASE_21_REASONS.length - PHASE_20_REASONS.length - PHASE_18_REASONS.length - PHASE_17_2_REASONS.length - PHASE_17_1_REASONS.length - PHASE_17_REASONS.length;
  return CONFLICT_REASONS.slice(end - PHASE_19_REASONS.length, end);
}

test("the 21 Phase 19 export and import reasons sit, in their recorded order, directly before Phase 17's (D-03 group 4)", () => {
  assert.equal(PHASE_19_REASONS.length, 21);
  assert.deepEqual(phase19Slice(), [...PHASE_19_REASONS], "PHASE_19_REASONS_NOT_APPENDED_IN_ORDER");
  assert.equal(CONFLICT_REASONS.indexOf("RISK_CURATION_UNDO_UNAVAILABLE"), PHASE_22_START - PHASE_21_REASONS.length - PHASE_20_REASONS.length - PHASE_18_REASONS.length - PHASE_17_2_REASONS.length - PHASE_17_1_REASONS.length - PHASE_17_REASONS.length - PHASE_19_REASONS.length - 1, "PHASE_19_REASONS_NOT_AFTER_PHASE_16");
  assert.equal((CONFLICT_REASONS as readonly string[]).includes("EXPORT_NOT_RELEASED"), false, "A_PARALLEL_NOT_RELEASED_CODE_EXISTS");
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const code of PHASE_19_REASONS) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
      assert.ok(String(reason?.description).includes(code), `${code}_NOT_DESCRIBED_IN_${schemaName}`);
    }
  }
});

test("the 19 Phase 17 reasons sit, in the approved record's order, after Phase 19's and directly before Phase 17.1's (D-03 item 11)", () => {
  assert.equal(PHASE_17_REASONS.length, 19);
  const end = PHASE_22_START - PHASE_21_REASONS.length - PHASE_20_REASONS.length - PHASE_18_REASONS.length - PHASE_17_2_REASONS.length - PHASE_17_1_REASONS.length;
  assert.deepEqual(CONFLICT_REASONS.slice(end - PHASE_17_REASONS.length, end), [...PHASE_17_REASONS], "PHASE_17_REASONS_NOT_APPENDED_IN_ORDER");
  assert.equal(CONFLICT_REASONS.indexOf("IMPORT_CSV_MALFORMED"), end - PHASE_17_REASONS.length - 1, "PHASE_17_REASONS_NOT_AFTER_PHASE_19");
  // Phase 13's assigned-analyst refusals are the policy module's own constants, published once here.
  assert.deepEqual([REQUEST_UNASSIGNED, NOT_ASSIGNED_ANALYST], ["REQUEST_UNASSIGNED", "NOT_ASSIGNED_ANALYST"]);
  for (const code of [REQUEST_UNASSIGNED, NOT_ASSIGNED_ANALYST]) {
    assert.ok((CONFLICT_REASONS as readonly string[]).includes(code), `${code}_NOT_PUBLISHED`);
  }
  // Reused, never restated (the approved record): one code per rule.
  for (const reused of ["ASSESSMENT_NOT_MUTABLE", "RISK_WITHDRAWN", "ASSESSMENT_NOT_RELEASED", "ASSIGNMENT_REQUIRED", "ASSIGNEE_NOT_ELIGIBLE"]) {
    assert.equal(CONFLICT_REASONS.filter((code) => code === reused).length, 1, `${reused}_NOT_ONCE`);
  }
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const code of PHASE_17_REASONS) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
      assert.ok(new RegExp(`\\b${code}\\b`).test(String(reason?.description)), `${code}_NOT_DESCRIBED_IN_${schemaName}`);
    }
  }
});

test("the 24 Phase 17.1 reasons sit, in 17.1-01's recorded order, directly after Phase 17's and directly before Phase 17.2's (D-03 item 11)", () => {
  assert.equal(PHASE_17_1_REASONS.length, 24);
  const end = PHASE_22_START - PHASE_21_REASONS.length - PHASE_20_REASONS.length - PHASE_18_REASONS.length - PHASE_17_2_REASONS.length;
  assert.deepEqual(CONFLICT_REASONS.slice(end - PHASE_17_1_REASONS.length, end), [...PHASE_17_1_REASONS], "PHASE_17_1_REASONS_NOT_APPENDED_IN_ORDER");
  assert.equal(CONFLICT_REASONS.indexOf("NOT_ASSIGNED_ANALYST"), end - PHASE_17_1_REASONS.length - 1, "PHASE_17_1_REASONS_NOT_AFTER_PHASE_17");
  // Reused, never restated (the approved records): one code per rule, the Phase 13, 16 and 17 codes the operations return.
  for (const reused of ["ASSESSMENT_NOT_MUTABLE", "RISK_WITHDRAWN", "RESPONSE_ROUND_OPEN", "ACTOR_IS_RISK_OWNER", "OWNER_NOT_ELIGIBLE",
    "NOT_A_PARTICIPANT", "REQUEST_UNASSIGNED", "NOT_ASSIGNED_ANALYST", "OWN_REQUEST", "HISTORY_UNAVAILABLE"]) {
    assert.equal(CONFLICT_REASONS.filter((code) => code === reused).length, 1, `${reused}_NOT_ONCE`);
  }
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const code of PHASE_17_1_REASONS) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
      assert.ok(new RegExp(`\\b${code}\\b`).test(String(reason?.description)), `${code}_NOT_DESCRIBED_IN_${schemaName}`);
    }
  }
});

test("the 8 Phase 17.2 reasons sit, in 17.2-01's recorded order, directly after Phase 17.1's and directly before Phase 18's (D-02 item 10)", () => {
  assert.equal(PHASE_17_2_REASONS.length, 8);
  const end = PHASE_22_START - PHASE_21_REASONS.length - PHASE_20_REASONS.length - PHASE_18_REASONS.length;
  assert.deepEqual(CONFLICT_REASONS.slice(end - PHASE_17_2_REASONS.length, end), [...PHASE_17_2_REASONS], "PHASE_17_2_REASONS_NOT_APPENDED_IN_ORDER");
  assert.equal(CONFLICT_REASONS.indexOf("RELEASE_NOT_CONFIRMED"), PHASE_22_START - PHASE_21_REASONS.length - PHASE_20_REASONS.length - PHASE_18_REASONS.length - PHASE_17_2_REASONS.length - 1, "PHASE_17_2_REASONS_NOT_AFTER_PHASE_17_1");
  // Reused, never restated (the approved record): one code per rule, the Phase 13, 16, 17 and 17.1 codes the operations return.
  for (const reused of ["ACCEPTANCE_ROUND_OPEN", "ACCEPTANCE_ROUND_NOT_OPEN", "ACCEPTANCE_ROUND_CHANGED", "ACTOR_IS_EXECUTIVE_APPROVER",
    "SUBMISSION_NOT_READY", "REVIEW_NOT_READY", "RELEASE_NOT_READY", "NOT_A_PARTICIPANT", "ACTOR_IS_RISK_OWNER", "OWN_REQUEST",
    "ASSESSMENT_NOT_MUTABLE", "RISK_WITHDRAWN", ...PHASE_17_2_REASONS]) {
    assert.equal(CONFLICT_REASONS.filter((code) => code === reused).length, 1, `${reused}_NOT_ONCE`);
  }
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const code of PHASE_17_2_REASONS) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
      assert.ok(new RegExp(`\\b${code}\\b`).test(String(reason?.description)), `${code}_NOT_DESCRIBED_IN_${schemaName}`);
    }
    // The two identity-relative refusals are described as the 403s they are.
    for (const code of ["CONTEST_POINT_NOT_RAISER", "SEND_BACK_NOT_PERMITTED"]) {
      assert.ok(String(reason?.description).includes(`403 ${code}`), `${code}_NOT_DESCRIBED_AS_403_IN_${schemaName}`);
    }
  }
});

test("the 12 Phase 18 reasons sit, in 18-01's recorded order, directly after Phase 17.2's and directly before Phase 20's, each described with its status (D-03 item 8)", () => {
  assert.equal(PHASE_18_REASONS.length, 12);
  const phase18End = PHASE_22_START - PHASE_21_REASONS.length - PHASE_20_REASONS.length;
  assert.deepEqual(CONFLICT_REASONS.slice(phase18End - PHASE_18_REASONS.length, phase18End), [...PHASE_18_REASONS], "PHASE_18_REASONS_NOT_APPENDED_IN_ORDER");
  assert.equal(CONFLICT_REASONS.indexOf("UNDO_NOT_AVAILABLE"), PHASE_22_START - PHASE_21_REASONS.length - PHASE_20_REASONS.length - PHASE_18_REASONS.length - 1, "PHASE_18_REASONS_NOT_AFTER_PHASE_17_2");
  // Reused, never restated (the approved record): the guard's five codes, the withdrawn risk and Phase 19's import
  // refusals keep their one code, and so do the cell reasons that are already conflict reasons.
  for (const reused of ["ASSESSMENT_NOT_MUTABLE", "RESPONSE_ROUND_OPEN", "ACCEPTANCE_ROUND_OPEN", "ACTOR_IS_RISK_OWNER", "ACTOR_IS_EXECUTIVE_APPROVER",
    "RISK_WITHDRAWN", "IMPORT_REVIEW_EXPIRED", "OWNER_NOT_ELIGIBLE", "OWNER_IS_ASSIGNED_ANALYST", "EXECUTIVE_APPROVER_NOT_ELIGIBLE",
    "EXECUTIVE_APPROVER_NOT_NEEDED", "DECISION_FIELD_NOT_WRITABLE", "CONTROL_ALREADY_ON_RISK", ...PHASE_18_REASONS]) {
    assert.equal(CONFLICT_REASONS.filter((code) => code === reused).length, 1, `${reused}_NOT_ONCE`);
  }
  // The cell-only reasons are a cell's facts inside RISK_CHANGES_INVALID, never a response's reason.
  for (const cellOnly of ["DATE_INVALID", "VALUE_REQUIRED", "VALUE_TOO_LONG", "VALUE_NOT_ALLOWED", "RECORD_NOT_FOUND"]) {
    assert.equal((CONFLICT_REASONS as readonly string[]).includes(cellOnly), false, `${cellOnly}_IS_A_RESPONSE_REASON`);
  }
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    const reason = specification.components?.schemas?.[schemaName]?.properties?.error?.properties?.details?.properties?.reason;
    for (const code of PHASE_18_REASONS) {
      assert.ok((reason?.enum as string[] | undefined)?.includes(code), `${code}_NOT_PUBLISHED_IN_${schemaName}`);
      assert.ok(String(reason?.description).includes(`${PHASE_18_REASON_STATUSES[code]} ${code} (`), `${code}_NOT_DESCRIBED_WITH_ITS_STATUS_IN_${schemaName}`);
    }
    // The two reasons with their own error schemas name them.
    for (const [code, served] of [["RISK_CHANGES_CONFLICT", "RiskChangesConflictErrorResponse"], ["RISK_CHANGES_INVALID", "RiskChangesInvalidErrorResponse"]] as const) {
      assert.ok(String(reason?.description).includes(`served in ${served}`), `${code}_NOT_DESCRIBED_WITH_${served}_IN_${schemaName}`);
    }
  }
});

/*
 * Phase 18 (D-03 item 8, D-14; record 3, "Per-Cell Compare-and-Set" and "Functions, Grants and Reasons"): the two bulk
 * refusals that carry more than a reason have their own closed error schemas, because AssessmentWorkflowErrorResponse's
 * details are closed. RISK_CHANGES_CONFLICT lists every stale cell with its base, its current value and who changed it
 * when (or null); RISK_CHANGES_INVALID lists every invalid cell with its closed cell reason, the 14 of RISK_CELL_REASONS.
 * No operation references them yet: 18-07 does.
 */
test("RiskCellReason, RiskCellConflict and the two Phase 18 error schemas are closed and publish their details (D-03 item 8)", () => {
  const schemas = (specification.components?.schemas ?? {}) as Record<string, any>;
  const cellReason = schemas.RiskCellReason;
  assert.equal(cellReason?.type, "string", "RISK_CELL_REASON_NOT_A_STRING");
  assert.deepEqual(cellReason?.enum, [...RISK_CELL_REASONS], "RISK_CELL_REASON_NOT_THE_PARSER_LIST");
  assert.equal(cellReason.enum.length, 14, "RISK_CELL_REASON_NOT_14");

  const conflict = schemas.RiskCellConflict;
  assert.equal(conflict?.type, "object");
  assert.equal(conflict?.additionalProperties, false, "RISK_CELL_CONFLICT_OPEN");
  assert.deepEqual(conflict?.required, ["riskId", "field", "base", "current", "changedBy", "changedAt"]);
  assert.deepEqual(Object.keys(conflict?.properties ?? {}), ["riskId", "field", "base", "current", "changedBy", "changedAt"]);
  for (const key of ["base", "current"]) {
    assert.deepEqual(conflict.properties[key].type, ["string", "number", "boolean", "null"], `RISK_CELL_CONFLICT_${key}_NOT_A_STORED_VALUE`);
  }
  const changedBy = conflict.properties.changedBy;
  assert.deepEqual([changedBy?.type, changedBy?.additionalProperties, changedBy?.required], [["object", "null"], false, ["documentId", "displayName"]], "RISK_CELL_CONFLICT_CHANGED_BY");
  assert.deepEqual(Object.keys(changedBy?.properties ?? {}), ["documentId", "displayName"]);
  assert.deepEqual([conflict.properties.changedAt?.type, conflict.properties.changedAt?.format], [["string", "null"], "date-time"], "RISK_CELL_CONFLICT_CHANGED_AT");

  for (const [name, status, reason, listKey, item] of [
    ["RiskChangesConflictErrorResponse", 409, "RISK_CHANGES_CONFLICT", "conflicts", { $ref: "#/components/schemas/RiskCellConflict" }],
    ["RiskChangesInvalidErrorResponse", 400, "RISK_CHANGES_INVALID", "cells", null],
  ] as const) {
    const schema = schemas[name];
    assert.equal(schema?.additionalProperties, false, `${name}_OPEN`);
    assert.deepEqual(schema?.required, ["error"]);
    const error = schema?.properties?.error;
    assert.equal(error?.additionalProperties, false, `${name}_ERROR_OPEN`);
    assert.equal(error?.properties?.status?.const, status, `${name}_STATUS`);
    assert.deepEqual(error?.required, ["status", "name", "message", "details"]);
    const details = error?.properties?.details;
    assert.equal(details?.additionalProperties, false, `${name}_DETAILS_OPEN`);
    assert.deepEqual(details?.required, ["reason", listKey]);
    assert.deepEqual(Object.keys(details?.properties ?? {}), ["reason", listKey]);
    assert.equal(details?.properties?.reason?.const, reason, `${name}_REASON`);
    const list = details?.properties?.[listKey];
    assert.deepEqual([list?.type, list?.minItems, list?.maxItems], ["array", 1, 5000], `${name}_LIST_NOT_1_TO_5000`);
    if (item) assert.deepEqual(list?.items, item, `${name}_ITEM`);
  }
  const cell = schemas.RiskChangesInvalidErrorResponse?.properties?.error?.properties?.details?.properties?.cells?.items;
  assert.equal(cell?.additionalProperties, false, "RISK_CHANGES_INVALID_CELL_OPEN");
  assert.deepEqual(cell?.required, ["field", "reason"]);
  assert.deepEqual(Object.keys(cell?.properties ?? {}), ["riskId", "newRowKey", "field", "reason"]);
  assert.deepEqual(cell?.properties?.reason, { $ref: "#/components/schemas/RiskCellReason" }, "RISK_CHANGES_INVALID_CELL_REASON");
  for (const key of ["riskId", "newRowKey"]) {
    assert.deepEqual([cell.properties[key].type, cell.properties[key].minLength, cell.properties[key].maxLength], ["string", 1, 64], `RISK_CHANGES_INVALID_CELL_${key}`);
  }
});

/*
 * Phase 17.2 (D-02 item 10; the approved record and its amendment to phase-17.1-release-and-close.md): CONTEST_POINT_LIMIT
 * carries which limit refused the act in its own closed error schema, and RELEASE_NOT_READY's details gain the open
 * points by number, optional so 17.1's shape still conforms. No operation references the new schema yet: 17.2-04 does.
 */
test("ContestPointLimitErrorResponse is closed with its three limits, and RELEASE_NOT_READY may name the open points (D-02 item 10)", () => {
  const schemas = (specification.components?.schemas ?? {}) as Record<string, any>;
  const limit = schemas.ContestPointLimitErrorResponse;
  assert.equal(limit?.additionalProperties, false, "CONTEST_POINT_LIMIT_RESPONSE_OPEN");
  assert.deepEqual(limit?.required, ["error"]);
  const error = limit?.properties?.error;
  assert.equal(error?.additionalProperties, false, "CONTEST_POINT_LIMIT_ERROR_OPEN");
  assert.equal(error?.properties?.status?.const, 409, "CONTEST_POINT_LIMIT_STATUS");
  assert.deepEqual(error?.required, ["status", "name", "message", "details"]);
  const details = error?.properties?.details;
  assert.equal(details?.additionalProperties, false, "CONTEST_POINT_LIMIT_DETAILS_OPEN");
  assert.deepEqual(details?.required, ["reason", "limit"]);
  assert.deepEqual(Object.keys(details?.properties ?? {}), ["reason", "limit"]);
  assert.equal(details?.properties?.reason?.const, "CONTEST_POINT_LIMIT");
  assert.deepEqual([details?.properties?.limit?.type, details?.properties?.limit?.enum], ["string", ["per-person", "per-round", "replies"]], "CONTEST_POINT_LIMIT_NOT_THE_THREE");

  const release = schemas.ReleaseNotReadyErrorResponse?.properties?.error?.properties?.details;
  assert.deepEqual(release?.required, ["reason", "outstanding", "risks"], "CONTEST_POINTS_REQUIRED_ON_RELEASE");
  assert.deepEqual(Object.keys(release?.properties ?? {}), ["reason", "outstanding", "risks", "contestPoints"]);
  const points = release?.properties?.contestPoints;
  assert.deepEqual([points?.type, points?.uniqueItems, typeof points?.maxItems], ["array", true, "number"], "CONTEST_POINTS_NOT_A_BOUNDED_LIST");
  const point = points?.items;
  assert.equal(point?.additionalProperties, false, "CONTEST_POINT_ITEM_OPEN");
  assert.deepEqual(point?.required, ["number"]);
  assert.deepEqual(Object.keys(point?.properties ?? {}), ["number"]);
  assert.deepEqual([point?.properties?.number?.type, point?.properties?.number?.minimum], ["integer", 1], "CONTEST_POINT_NUMBER_NOT_POSITIVE");
});

/*
 * Phase 17.1 (D-03 item 11; records 1 to 3): the three refusals that carry more than a reason have their own closed
 * error schemas, because AssessmentWorkflowErrorResponse's details are closed. REVIEW_NOT_READY and SUBMISSION_NOT_READY
 * name their outstanding readiness items, EXECUTIVE_APPROVER_NOT_ELIGIBLE the risk and why, and RELEASE_NOT_READY the
 * risks still waiting. No operation references them yet: the plans that throw them do.
 */
test("the three Phase 17.1 error schemas are closed and publish their details (D-03 item 11)", () => {
  const schemas = (specification.components?.schemas ?? {}) as Record<string, any>;
  const errorOf = (name: string) => {
    const schema = schemas[name];
    assert.equal(schema?.additionalProperties, false, `${name}_OPEN`);
    assert.deepEqual(schema?.required, ["error"], `${name}_REQUIRED`);
    const error = schema?.properties?.error;
    assert.equal(error?.additionalProperties, false, `${name}_ERROR_OPEN`);
    assert.equal(error?.properties?.status?.const, 409, `${name}_STATUS`);
    assert.deepEqual(error?.required, ["status", "name", "message", "details"], `${name}_ERROR_REQUIRED`);
    const details = error?.properties?.details;
    assert.equal(details?.additionalProperties, false, `${name}_DETAILS_OPEN`);
    return details;
  };

  const readiness = errorOf("AcceptanceReadinessErrorResponse");
  assert.deepEqual(readiness.required, ["reason", "outstanding"]);
  assert.deepEqual(readiness.properties.reason.enum, ["REVIEW_NOT_READY", "SUBMISSION_NOT_READY"]);
  const outstanding = readiness.properties.outstanding;
  assert.deepEqual([outstanding.type, outstanding.minItems, outstanding.uniqueItems, outstanding.items?.$ref],
    ["array", 1, true, "#/components/schemas/AcceptanceReadinessOutstandingItem"], "ACCEPTANCE_OUTSTANDING_NOT_THE_CLOSED_ITEMS");
  const item = schemas.AcceptanceReadinessOutstandingItem;
  assert.equal(item?.additionalProperties, false, "ACCEPTANCE_OUTSTANDING_ITEM_OPEN");
  assert.deepEqual(item?.required, ["scope", "key"]);
  // Phase 17.2 (17.2-06): the contest item names its open points.
  assert.deepEqual(Object.keys(item?.properties ?? {}), ["scope", "key", "riskNumber", "contestPoints"]);
  assert.deepEqual(item?.properties?.scope?.enum, ["assessment", "risk"]);
  assert.deepEqual(item?.properties?.key?.enum, [
    "assignedAnalyst", "assessmentEditable", "noResponseRoundOpen", "noAcceptanceRoundOpen", "noAiJobRunning", "summary", "overallRating",
    "overallRiskRationale", "risks", "aiProposalsReviewed", "aiProposalsDecided", "responsesDecided", "contestPointsAnswered", "reviewCurrent", "peerApproval",
    // Phase 18 (18-06 Task 3; F-W6): ratingsFollowScale after residualRating.
    "riskStatement", "inherentRating", "residualRating", "ratingsFollowScale", "riskOwner", "recommendation", "executiveApprover",
    // Phase 22 (22-07; D-11; 22-UI-SPEC §6.7): an approver the current risk appetite no longer needs, last.
    "executiveApproverNotNeeded",
  ], "ACCEPTANCE_OUTSTANDING_KEY_NOT_THE_READINESS_KEYS");

  const release = errorOf("ReleaseNotReadyErrorResponse");
  assert.deepEqual(release.required, ["reason", "outstanding", "risks"]);
  assert.equal(release.properties.reason.const, "RELEASE_NOT_READY");
  // Phase 17.2 (17.2-06; record 3's amendment): noContestPointOpen joins the closed list.
  assert.deepEqual(release.properties.outstanding.items?.enum, ["acceptanceRoundOpen", "noResponseRoundOpen", "responsesDecided", "noContestPointOpen"], "RELEASE_OUTSTANDING_NOT_CLOSED");
  const risk = release.properties.risks.items;
  assert.equal(risk?.additionalProperties, false, "RELEASE_RISK_OPEN");
  assert.deepEqual(risk?.required, ["riskId", "riskNumber", "waitingOn"]);
  assert.deepEqual(Object.keys(risk?.properties ?? {}), ["riskId", "riskNumber", "waitingOn"]);
  assert.equal(risk?.properties?.waitingOn?.type, "array", "RELEASE_WAITING_ON_NOT_A_LIST");

  const executive = errorOf("ExecutiveApproverRefusalErrorResponse");
  assert.deepEqual(executive.required, ["reason", "riskId", "eligibility"]);
  assert.equal(executive.properties.reason.const, "EXECUTIVE_APPROVER_NOT_ELIGIBLE");
  assert.deepEqual(executive.properties.eligibility.enum, [
    "is-risk-owner", "is-assigned-analyst", "is-reviewer", "is-peer-approver", "inactive", "service-identity", "not-found",
  ], "EXECUTIVE_APPROVER_ELIGIBILITY_NOT_THE_RECORD_LIST");
});

/*
 * Phase 17 (D-10; the approved record "Release-for-Response Readiness and the Editable Guard" and "Responses"): the two
 * refusals that carry more than a reason have their own closed error schemas, because AssessmentWorkflowErrorResponse's
 * details are closed. RELEASE_FOR_RESPONSE_NOT_READY names its outstanding readiness keys; RESPONSE_INCOMPLETE its issues.
 */
const RELEASE_FOR_RESPONSE_REQUIREMENT_KEYS = [
  "activeRisk",
  "riskStatement",
  "inherentRating",
  "residualRating",
  "eligibleOwner",
  "aiValuesConfirmed",
  "aiProposalsDecided",
  "noAiJobRunning",
  "noRoundOpen",
  // Phase 17.1 (D-22; 17.1-07): no acceptance round open either.
  "noAcceptanceRoundOpen",
  "assessmentEditable",
  "requestAssigned",
] as const;

test("the two Phase 17 error schemas publish the outstanding readiness keys and the closed issue list (D-10, D-31)", () => {
  const schemas = (specification.components?.schemas ?? {}) as Record<string, any>;
  assert.deepEqual(schemas.ReleaseForResponseRequirementKey, {
    type: "string",
    description: schemas.ReleaseForResponseRequirementKey?.description,
    enum: [...RELEASE_FOR_RESPONSE_REQUIREMENT_KEYS],
  }, "RELEASE_FOR_RESPONSE_REQUIREMENT_KEY_NOT_THE_TWELVE");

  const notReady = schemas.ReleaseForResponseNotReadyErrorResponse;
  assert.equal(notReady?.additionalProperties, false, "NOT_READY_RESPONSE_OPEN");
  const notReadyError = notReady?.properties?.error;
  assert.equal(notReadyError?.additionalProperties, false, "NOT_READY_ERROR_OPEN");
  assert.equal(notReadyError?.properties?.status?.const, 409, "NOT_READY_STATUS");
  const notReadyDetails = notReadyError?.properties?.details;
  assert.equal(notReadyDetails?.additionalProperties, false, "NOT_READY_DETAILS_OPEN");
  assert.deepEqual(notReadyDetails?.required, ["reason", "outstanding"]);
  assert.equal(notReadyDetails?.properties?.reason?.const, "RELEASE_FOR_RESPONSE_NOT_READY");
  const outstanding = notReadyDetails?.properties?.outstanding;
  assert.deepEqual([outstanding?.type, outstanding?.minItems, outstanding?.maxItems, outstanding?.uniqueItems, outstanding?.items?.$ref],
    ["array", 1, 12, true, "#/components/schemas/ReleaseForResponseRequirementKey"], "OUTSTANDING_NOT_THE_CLOSED_KEYS");

  const incomplete = schemas.ResponseIncompleteErrorResponse;
  assert.equal(incomplete?.additionalProperties, false, "INCOMPLETE_RESPONSE_OPEN");
  const incompleteError = incomplete?.properties?.error;
  assert.equal(incompleteError?.additionalProperties, false, "INCOMPLETE_ERROR_OPEN");
  assert.equal(incompleteError?.properties?.status?.const, 409, "INCOMPLETE_STATUS");
  const incompleteDetails = incompleteError?.properties?.details;
  assert.equal(incompleteDetails?.additionalProperties, false, "INCOMPLETE_DETAILS_OPEN");
  assert.deepEqual(incompleteDetails?.required, ["reason", "issues"]);
  assert.equal(incompleteDetails?.properties?.reason?.const, "RESPONSE_INCOMPLETE");
  const issues = incompleteDetails?.properties?.issues;
  assert.deepEqual([issues?.type, issues?.minItems, issues?.maxItems], ["array", 1, 500], "ISSUES_NOT_BOUNDED");
  const issue = issues?.items;
  assert.equal(issue?.additionalProperties, false, "ISSUE_OPEN");
  assert.deepEqual(issue?.required, ["riskId", "field"]);
  assert.deepEqual(Object.keys(issue?.properties ?? {}), ["riskId", "key", "field"]);
  assert.deepEqual(issue?.properties?.field?.enum, ["title", "ownerId", "dueDate", "evidence", "reason", "nothingToAdd"], "ISSUE_FIELD_NOT_CLOSED");
});

/*
 * The Phase 19 review amendment (2026-10-17, G-6; BE1-02): EXPORT_CELL_TOO_LONG is served with the closed column key and
 * the cell limit beside it, each tied to that reason, in the assessment error schema's closed details.
 */
test("the assessment error schema publishes EXPORT_CELL_TOO_LONG's column and cellLimit (BE1-02)", () => {
  const details = specification.components?.schemas?.AssessmentWorkflowErrorResponse?.properties?.error?.properties?.details;
  assert.equal(details?.additionalProperties, false, "ASSESSMENT_ERROR_DETAILS_NOT_CLOSED");
  const { column, cellLimit } = details?.properties ?? {};
  assert.deepEqual([column?.type, column?.pattern], ["string", "^[a-zA-Z][a-zA-Z0-9]{0,63}$"], "COLUMN_NOT_PUBLISHED");
  assert.deepEqual([cellLimit?.type, cellLimit?.const], ["integer", 32_767], "CELL_LIMIT_NOT_PUBLISHED");
  for (const [name, property] of [["column", column], ["cellLimit", cellLimit]] as const) {
    assert.match(String(property?.description), /EXPORT_CELL_TOO_LONG/, `${name.toUpperCase()}_NOT_TIED_TO_ITS_REASON`);
  }
});

/*
 * D-26, D-27 (the approved import record, "File Refusals"; T-19-03, T-19-04): a file refusal names what it found in a
 * closed, bounded object: the uploader's own headers and the display labels (at most 20 strings of at most 200
 * characters), the delimiter (semicolon or tab), and the rows or bytes counted. No cell value is ever in it.
 */
test("the assessment error schema publishes a file refusal's found details as a closed, bounded object (D-26, D-27)", () => {
  const details = specification.components?.schemas?.AssessmentWorkflowErrorResponse?.properties?.error?.properties?.details;
  assert.equal(details?.additionalProperties, false, "ASSESSMENT_ERROR_DETAILS_NOT_CLOSED");
  const found = details?.properties?.found;
  assert.equal(found?.type, "object", "FOUND_NOT_AN_OBJECT");
  assert.equal(found?.additionalProperties, false, "FOUND_NOT_CLOSED");
  assert.match(String(found?.description), /IMPORT_/, "FOUND_NOT_TIED_TO_AN_IMPORT_REASON");
  assert.deepEqual(Object.keys(found?.properties ?? {}).sort(), ["bytes", "delimiter", "headers", "labels", "line", "rows"], "FOUND_KEYS_DIFFER");
  for (const name of ["headers", "labels"]) {
    const list = found.properties[name];
    assert.deepEqual([list.type, list.maxItems, list.items?.type, list.items?.maxLength], ["array", 20, "string", 200], `FOUND_${name.toUpperCase()}_NOT_BOUNDED`);
  }
  assert.deepEqual(found.properties.delimiter.enum, ["semicolon", "tab"], "FOUND_DELIMITER_NOT_CLOSED");
  for (const name of ["rows", "bytes"]) {
    assert.deepEqual([found.properties[name].type, found.properties[name].minimum], ["integer", 0], `FOUND_${name.toUpperCase()}_NOT_A_COUNT`);
  }
  // The 2026-10-17 amendment: a positive line number, tied to IMPORT_CSV_MALFORMED alone and never the line's content.
  assert.deepEqual([found.properties.line.type, found.properties.line.minimum], ["integer", 1], "FOUND_LINE_NOT_A_POSITIVE_INTEGER");
  assert.match(String(found.properties.line.description), /IMPORT_CSV_MALFORMED/, "FOUND_LINE_NOT_TIED_TO_ITS_REASON");
});

/*
 * D-22: the reason a 409 names is one closed list. Strapi raises it, both conflict response schemas
 * publish it, and the web keeps only what it accepts; a code added in one place and not the others
 * would be dropped by the client or rejected by the contract.
 */
test("the conflict reason list Strapi raises is the list both conflict response schemas publish", () => {
  assert.ok(CONFLICT_REASONS.includes("AI_CLASSIFICATION_ABOVE_CEILING"));
  assert.ok(CONFLICT_REASONS.includes("AI_POLICY_NOT_CONFIGURED"));
  // WR-103: a decision or AI field edit whose run history cannot take its record is refused with its own reason.
  for (const reason of ["ASSESSMENT_NOT_MUTABLE", "AI_PROPOSAL_ALREADY_DECIDED", "AI_SUGGESTION_CONTROL_CHANGED", "AI_ACCEPT_WITH_PLANNED_CONTROL", "AI_RUN_RECORD_UNAVAILABLE"]) {
    assert.ok((CONFLICT_REASONS as readonly string[]).includes(reason), `${reason}_MISSING`);
  }
  // Phase 13 (D-05 to D-08, G-1): the request assignment refusals; OWN_REQUEST is a 403 identity refusal on the same list.
  for (const reason of ["OWN_REQUEST", "ASSIGNMENT_CHANGED", "ASSIGNEE_NOT_ELIGIBLE", "ASSIGNMENT_REQUIRED"]) {
    assert.ok((CONFLICT_REASONS as readonly string[]).includes(reason), `${reason}_MISSING`);
  }
  // Phase 13 (D-21, D-22): the request notes refusals; D-21 and D-20: a request with notes is kept, and only its
  // requestor submits it (NOT_REQUEST_REQUESTOR is a 403 identity refusal on the same list).
  for (const reason of ["NOTES_CLOSED", "NOTES_LIMIT_REACHED", "REQUEST_HAS_NOTES", "NOT_REQUEST_REQUESTOR"]) {
    assert.ok((CONFLICT_REASONS as readonly string[]).includes(reason), `${reason}_MISSING`);
  }
  // Phase 14 (D-04 item 10, D-11): the request attachment refusals, one closed vocabulary with the statuses the list's
  // module comment records (400, 403, 409, 413, 415 and the malware 422).
  for (const reason of PHASE_14_ATTACHMENT_REASONS) {
    assert.ok((CONFLICT_REASONS as readonly string[]).includes(reason), `${reason}_MISSING`);
  }
  const raised = [...CONFLICT_REASONS].sort();
  assert.equal(new Set(raised).size, raised.length, "CONFLICT_REASON_LISTED_TWICE");
  assert.ok(Object.isFrozen(CONFLICT_REASONS), "CONFLICT_REASONS_NOT_FROZEN");
  for (const schemaName of ["AssessmentWorkflowErrorResponse", "QuestionnaireWorkflowErrorResponse"]) {
    assert.deepEqual(publishedReasons(schemaName), raised, `CONFLICT_REASONS_DIVERGE_FROM_${schemaName}`);
  }
});
