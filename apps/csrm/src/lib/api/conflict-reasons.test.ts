import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ATTACHMENT_DETECTION_PATTERN, CONFLICT_REASONS, isConflictReason } from './conflict-reasons';

type Specification = {
  components: { schemas: Record<string, { properties: { error: { properties: { details: { properties?: { reason?: { type?: string; enum?: string[] } } } } } } }> };
};

const specification = JSON.parse(
  readFileSync(resolve(process.cwd(), '../../docs/references/specification.json'), 'utf8'),
) as Specification;

function publishedReasons(schemaName: string): string[] {
  const reason = specification.components.schemas[schemaName]?.properties.error.properties.details.properties?.reason;
  expect(reason?.type).toBe('string');
  return [...(reason?.enum ?? [])].sort();
}

describe('conflict reasons', () => {
  it('recognises both AI data policy refusals', () => {
    expect(isConflictReason('AI_CLASSIFICATION_ABOVE_CEILING')).toBe(true);
    expect(isConflictReason('AI_POLICY_NOT_CONFIGURED')).toBe(true);
  });
  /* WR-103: AI_RUN_RECORD_UNAVAILABLE refuses a decision or AI field edit whose run history cannot take its record. */
  it.each(['ASSESSMENT_NOT_MUTABLE', 'AI_PROPOSAL_ALREADY_DECIDED', 'AI_SUGGESTION_CONTROL_CHANGED', 'AI_ACCEPT_WITH_PLANNED_CONTROL', 'AI_RUN_RECORD_UNAVAILABLE'])(
    'recognises %s',
    (reason) => expect(isConflictReason(reason)).toBe(true),
  );
  /* Phase 13 (D-05 to D-08, G-1): the request assignment refusals; OWN_REQUEST is a 403 identity refusal on the same list. */
  it.each(['OWN_REQUEST', 'ASSIGNMENT_CHANGED', 'ASSIGNEE_NOT_ELIGIBLE', 'ASSIGNMENT_REQUIRED'])(
    'recognises the request assignment refusal %s',
    (reason) => expect(isConflictReason(reason)).toBe(true),
  );
  /* Phase 13 (D-21, D-22, D-20): the request notes refusals, the kept request with notes and the requestor-only submission. */
  it.each(['NOTES_CLOSED', 'NOTES_LIMIT_REACHED', 'REQUEST_HAS_NOTES', 'NOT_REQUEST_REQUESTOR'])(
    'recognises the request notes refusal %s',
    (reason) => expect(isConflictReason(reason)).toBe(true),
  );
  /* Phase 14 (D-04 item 10, D-11): the request attachment refusals, from the 400 empty file to the 422 malware refusal. */
  it.each([
    'ATTACHMENTS_NOT_CONFIGURED',
    'ATTACHMENTS_CLOSED',
    'ATTACHMENT_NOTE_REQUIRED',
    'ATTACHMENT_NOTE_INVALID',
    'ATTACHMENT_LIMIT_REACHED',
    'ATTACHMENT_LIFETIME_LIMIT_REACHED',
    'ATTACHMENT_QUARANTINED',
    'ATTACHMENT_BLOCKED',
    'ATTACHMENT_REMOVED',
    'ATTACHMENT_UNAVAILABLE',
    'ATTACHMENT_INTEGRITY_FAILED',
    'ATTACHMENT_TEXT_UNAVAILABLE',
    'ATTACHMENT_NOT_TEXT_BEARING',
    'REQUEST_HAS_ATTACHMENTS',
    'ATTACHMENT_TOO_LARGE',
    'ATTACHMENT_EMPTY',
    'ATTACHMENT_TYPE_NOT_ALLOWED',
    'ATTACHMENT_CONTENT_MISMATCH',
    'ATTACHMENT_MACRO_ENABLED',
    'ATTACHMENT_ENCRYPTED',
    'ATTACHMENT_LEGACY_OFFICE',
    'ATTACHMENT_MALWARE_FOUND',
    'NOT_UPLOADER',
    'NOT_REMOVER',
  ])('recognises the request attachment refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  /*
   * The stage B amendment (2026-10-11, contract item 5): a ZIP structure CSRM will not read (415, IN-202), Office active
   * content (415, WR-205) and a full screening or extraction queue (503, retryable, WR-204).
   */
  it.each(['ATTACHMENT_UNSUPPORTED_STRUCTURE', 'ATTACHMENT_ACTIVE_CONTENT', 'ATTACHMENT_BUSY'])(
    'recognises the stage B attachment refusal %s',
    (reason) => expect(isConflictReason(reason)).toBe(true),
  );
  /*
   * Phase 15 (D-03 item 9; orchestrator decision Q-1): the AI proposal, gate and instruction refusals in one contract
   * change, QUESTIONNAIRE_ANSWERED (until now a generation job failure code only) among them. A proposal no longer open
   * keeps Phase 12's one code, AI_PROPOSAL_ALREADY_DECIDED; there is no parallel "not open" code.
   */
  it.each([
    'AI_PROPOSALS_OPEN',
    'AI_PROPOSAL_STALE',
    'QUESTIONNAIRE_HAS_ANALYST_CHANGES',
    'QUESTION_ANSWERED',
    'ASSESSMENT_DRAFT_IN_PROGRESS',
    'AI_PROPOSAL_RUN_LIMIT',
    'AI_PROPOSAL_UNDO_UNAVAILABLE',
    'ANSWERED_QUESTION_AFFECTED',
    'INSTRUCTION_TOO_LONG',
    'INSTRUCTION_CHARACTERS_NOT_ALLOWED',
    'INSTRUCTION_REPEATS_REQUESTOR_TEXT',
    'QUESTIONNAIRE_ANSWERED',
  ])('recognises the Phase 15 refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  /*
   * Phase 16 (D-03 item 10): the risk curation refusals in one contract change, all 409s: a withdrawn Risk, a
   * reinstatement of only active Risks, an AI-proposed Accept the residual rating forbids, and a request that holds an
   * assessment.
   */
  it.each(['RISK_WITHDRAWN', 'RISK_NOT_WITHDRAWN', 'AI_ACCEPT_NOT_PERMITTED', 'REQUEST_HAS_ASSESSMENT'])(
    'recognises the Phase 16 refusal %s',
    (reason) => expect(isConflictReason(reason)).toBe(true),
  );
  /* Phase 19 (D-03 group 4, D-16, D-17): an export over the row cap, refused 422 with its row count and cap. */
  it('recognises the Phase 19 export row limit', () => {
    expect(isConflictReason('EXPORT_ROW_LIMIT')).toBe(true);
  });
  /*
   * Phase 19 (D-03 group 4, D-15, D-25 to D-27, D-30): the 19 export and import refusals, appended in their recorded
   * order after Phase 16's. ASSESSMENT_NOT_RELEASED is shared with Phase 17 D-29; there is no EXPORT_NOT_RELEASED.
   */
  const phase19Reasons = [
    'EXPORT_ROW_LIMIT',
    'ASSESSMENT_NOT_RELEASED',
    // The exports record's code review amendment (2026-10-17, 3b5c66fa): an xlsx text cell over Excel's cell limit.
    'EXPORT_CELL_TOO_LONG',
    'IMPORT_FILE_TYPE',
    'IMPORT_FILE_TOO_LARGE',
    'IMPORT_TOO_MANY_ROWS',
    'IMPORT_ENCODING_WINDOWS_1252',
    'IMPORT_ENCODING_UTF16',
    'IMPORT_ENCODING_UNKNOWN',
    'IMPORT_DELIMITER',
    'IMPORT_LEGACY_XLS',
    'IMPORT_MACRO_WORKBOOK',
    'IMPORT_ENCRYPTED_WORKBOOK',
    'IMPORT_WORKBOOK_TOO_LARGE',
    'IMPORT_NO_HEADER',
    'IMPORT_NO_ROWS',
    'IMPORT_DUPLICATE_HEADER',
    'IMPORT_MISSING_COLUMN',
    'IMPORT_DECISION_MISSING',
    'IMPORT_REVIEW_EXPIRED',
    // The import record's Phase 19 execution amendment (2026-10-17): a CSV the parser cannot read.
    'IMPORT_CSV_MALFORMED',
  ];
  it.each(phase19Reasons)('recognises the Phase 19 refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  /*
   * Phase 17 (D-03 item 11): the response round, participant and residual reassessment refusals in the approved record's
   * order, then Phase 13's two assigned-analyst refusals, which Phase 17 publishes because its release for response
   * returns them first. They are appended after Phase 19's and close the list.
   */
  const phase17Reasons = [
    'RESPONSE_ROUND_OPEN',
    'RESPONSE_ROUND_NOT_OPEN',
    'RELEASE_FOR_RESPONSE_NOT_READY',
    'OWNER_NOT_ELIGIBLE',
    'OWNER_IS_ASSIGNED_ANALYST',
    'ACTOR_IS_RISK_OWNER',
    'RESPONSE_ALREADY_SUBMITTED',
    'CONTROL_ALREADY_ON_RISK',
    'RESPONSES_UNDECIDED',
    'RESPONSE_CHANGED',
    'RESPONSE_INCOMPLETE',
    'RESPONSE_ITEM_DECIDED',
    'RESPONSE_DECISION_UNDO_UNAVAILABLE',
    'RESPONSE_ROUND_LIMIT',
    'RESIDUAL_REASSESSMENT_NOT_ELIGIBLE',
    'NOT_A_PARTICIPANT',
    'RESPONSE_NOT_PERMITTED',
    'REQUEST_UNASSIGNED',
    'NOT_ASSIGNED_ANALYST',
  ];
  it.each(phase17Reasons)('recognises the Phase 17 refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  /*
   * Phase 17.1 (D-03 item 11): the review, peer approval, acceptance round, executive approver, decision and release and
   * close refusals in 17.1-01's recorded order, then the five assessment-side reasons (W-1, BE2-11). They are appended
   * after Phase 17's; Phase 17.2's follow them.
   */
  const phase17_1Reasons = [
    'REVIEW_NOT_READY',
    'SUBMISSION_NOT_READY',
    'REVIEW_NOT_CURRENT',
    'PEER_APPROVAL_REQUIRED',
    'PEER_APPROVER_NOT_ELIGIBLE',
    'NOT_PEER_APPROVER',
    'ACCEPTANCE_ROUND_OPEN',
    'ACCEPTANCE_ROUND_NOT_OPEN',
    'ACCEPTANCE_ROUND_CHANGED',
    'ACCEPTANCE_ROUND_LIMIT',
    'EXECUTIVE_APPROVER_NOT_ELIGIBLE',
    'EXECUTIVE_APPROVER_NOT_NEEDED',
    'ACTOR_IS_EXECUTIVE_APPROVER',
    'DECISION_NOT_AVAILABLE',
    'DECISION_CHANGED',
    'ACCEPT_NOT_AVAILABLE',
    'DECISION_FIELD_NOT_WRITABLE',
    'RELEASE_NOT_READY',
    'DECISION_NOT_PERMITTED',
    'ASSESSMENT_CHANGED',
    'ASSESSMENT_RECORD_UNAVAILABLE',
    'AI_PROPOSAL_NOT_APPLICABLE',
    'RISK_LIMIT_REACHED',
    'RELEASE_NOT_CONFIRMED',
  ];
  it.each(phase17_1Reasons)('recognises the Phase 17.1 refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  /*
   * Phase 17.2 (D-02 item 10): the contest point, send back and undo refusals in 17.2-01's recorded order; 409 except the
   * 403s CONTEST_POINT_NOT_RAISER and SEND_BACK_NOT_PERMITTED. They are appended after Phase 17.1's and close the list.
   */
  const phase17_2Reasons = [
    'CONTEST_POINT_NOT_RAISER',
    'CONTEST_POINT_CLOSED',
    'CONTEST_POINT_NOT_ANSWERED',
    'CONTEST_POINT_CHANGED',
    'CONTEST_POINT_LIMIT',
    'SEND_BACK_NOT_PERMITTED',
    'SEND_BACK_NEEDS_OPEN_POINT',
    'UNDO_NOT_AVAILABLE',
  ];
  it.each(phase17_2Reasons)('recognises the Phase 17.2 refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  /*
   * Phase 18 (D-03 item 8): the risk table, rating, import and saved view refusals in 18-01's recorded order, each with
   * its status. They are appended after Phase 17.2's and close the list. A duplicate riskId or key in the bulk body is
   * RISK_CHANGES_INVALID, not RISK_CHANGES_TOO_LARGE (the approved record's "Bounds" table).
   */
  const phase18Statuses: ReadonlyArray<readonly [code: string, status: 400 | 403 | 409]> = [
    ['RISK_CHANGES_CONFLICT', 409],
    ['RISK_CHANGES_INVALID', 400],
    ['RISK_CHANGES_TOO_LARGE', 400],
    ['ASSESSMENT_RISK_LIMIT', 409],
    ['SCALE_VALUE_INVALID', 400],
    ['RATING_SCALE_VALUES_REQUIRED', 400],
    ['RATING_OVERRIDE_REASON_REQUIRED', 400],
    ['RISK_IMPORT_DRIFTED', 409],
    ['NOT_VIEW_OWNER', 403],
    ['SAVED_VIEW_NAME_TAKEN', 409],
    ['SAVED_VIEW_LIMIT', 409],
    ['SAVED_VIEW_INVALID', 400],
  ];
  const phase18Reasons = phase18Statuses.map(([code]) => code);
  /* Phase 20 (D-03 item 10): the post-release refusals, in the approved record's order, closing the list. */
  const phase20Statuses: ReadonlyArray<readonly [code: string, status: 400 | 403 | 409]> = [
    ['TREATMENT_EVIDENCE_REQUIRED', 400],
    ['NOT_RISK_PERSON', 403],
    ['TREATMENT_FIELD_NOT_PERMITTED', 403],
    ['TREATMENT_ACT_NOT_PERMITTED', 403],
    ['RISK_NOT_RELEASED', 409],
    ['TREATMENT_NOT_TRACKED', 409],
    ['RISK_CLOSED', 409],
    ['RISK_NOT_CLOSED', 409],
    ['TREATMENT_CHANGED', 409],
    ['TREATMENT_COMPLETE', 409],
    ['TREATMENT_NOT_COMPLETE', 409],
    ['COMPLETION_UNDO_UNAVAILABLE', 409],
    ['ACTOR_IS_TREATMENT_OWNER', 409],
    ['REVIEW_NOT_APPLICABLE', 409],
    ['REVIEW_NOT_DUE', 409],
    ['REVIEW_AUTHORITY_MISSING', 409],
    ['CONTROL_DELIVERY_NOT_ALLOWED', 409],
  ];
  const phase20Reasons = phase20Statuses.map(([code]) => code);
  /* Phase 21 (D-03 item 7, ruling 13): the management metrics refusals, in the approved record's order, closing the list. */
  const phase21Statuses: ReadonlyArray<readonly [code: string, status: 400 | 403 | 409]> = [
    ['REQUEST_HAS_STAGE_HISTORY', 409],
    ['REPORT_RECORDS_QUERY_INVALID', 400],
    ['LIST_FILTER_INVALID', 400],
  ];
  const phase21Reasons = phase21Statuses.map(([code]) => code);
  /* Phase 22 (D-03 item 9): the Admin configuration, list, Risk Type, shared-view and manual-start refusals, in 22-01’s order, closing the list. */
  const phase22Statuses: ReadonlyArray<readonly [code: string, status: 400 | 403 | 409]> = [
    ['CONFIGURATION_CHANGED', 409],
    ['CONFIGURATION_INVALID', 400],
    ['DIVISION_NOT_ON_LIST', 400],
    ['BUSINESS_UNIT_NOT_ON_LIST', 400],
    ['LIST_LABEL_IN_USE', 409],
    ['LIST_LABEL_TAKEN', 409],
    ['RISK_TYPE_RETIRED', 409],
    ['VIEW_OWNER_NOT_ELIGIBLE', 409],
    ['SHARED_VIEW_CHANGED', 409],
    ['MANUAL_START_NOT_AVAILABLE', 409],
  ];
  const phase22Reasons = phase22Statuses.map(([code]) => code);
  /* Where Phase 22's tail starts: every earlier phase's order pin measures from here, not from the list's end. */
  const phase22Start = CONFLICT_REASONS.length - phase22Reasons.length;
  it.each(phase22Reasons)('recognises the Phase 22 refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  it('keeps the Phase 22 refusals, in 22-01’s order, directly after the Phase 21 refusals, closing the list', () => {
    expect(phase22Reasons).toHaveLength(10);
    expect(CONFLICT_REASONS.slice(-phase22Reasons.length)).toEqual(phase22Reasons);
    expect(CONFLICT_REASONS.indexOf('LIST_FILTER_INVALID')).toBe(phase22Start - 1);
    expect(isConflictReason('RISK_TYPE_RETIRED')).toBe(true);
    expect(isConflictReason('MANUAL_START_NOT_AVAILABLE')).toBe(true);
  });
  it.each(['AssessmentWorkflowErrorResponse', 'QuestionnaireWorkflowErrorResponse'])(
    'name every Phase 22 refusal with its status in the reason description %s publishes',
    (schemaName) => {
      const reason = specification.components.schemas[schemaName]?.properties.error.properties.details.properties?.reason as
        | { description?: string }
        | undefined;
      for (const [code, status] of phase22Statuses) expect(String(reason?.description)).toContain(`${status} ${code} (`);
    },
  );
  it.each(phase21Reasons)('recognises the Phase 21 refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  it('keeps the Phase 21 refusals, in the record’s order, directly after the Phase 20 refusals and directly before Phase 22’s, with no insight reason', () => {
    expect(phase21Reasons).toHaveLength(3);
    expect(CONFLICT_REASONS.slice(phase22Start - phase21Reasons.length, phase22Start)).toEqual(phase21Reasons);
    expect(CONFLICT_REASONS.indexOf('CONTROL_DELIVERY_NOT_ALLOWED')).toBe(phase22Start - phase21Reasons.length - 1);
    expect(CONFLICT_REASONS.some((code) => code.startsWith('INSIGHT_'))).toBe(false);
  });
  it.each(['AssessmentWorkflowErrorResponse', 'QuestionnaireWorkflowErrorResponse'])(
    'name every Phase 21 refusal with its status in the reason description %s publishes',
    (schemaName) => {
      const reason = specification.components.schemas[schemaName]?.properties.error.properties.details.properties?.reason as
        | { description?: string }
        | undefined;
      for (const [code, status] of phase21Statuses) expect(String(reason?.description)).toContain(`${status} ${code} (`);
    },
  );
  it.each(phase20Reasons)('recognises the Phase 20 refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  it('keeps the Phase 20 refusals, in the record’s order, directly after the Phase 18 refusals and directly before Phase 21’s', () => {
    expect(phase20Reasons).toHaveLength(17);
    const phase20End = phase22Start - phase21Reasons.length;
    expect(CONFLICT_REASONS.slice(phase20End - phase20Reasons.length, phase20End)).toEqual(phase20Reasons);
    expect(CONFLICT_REASONS.indexOf('SAVED_VIEW_INVALID')).toBe(phase22Start - phase21Reasons.length - phase20Reasons.length - 1);
  });
  it.each(['AssessmentWorkflowErrorResponse', 'QuestionnaireWorkflowErrorResponse'])(
    'name every Phase 20 refusal with its status in the reason description %s publishes',
    (schemaName) => {
      const reason = specification.components.schemas[schemaName]?.properties.error.properties.details.properties?.reason as
        | { description?: string }
        | undefined;
      for (const [code, status] of phase20Statuses) expect(String(reason?.description)).toContain(`${status} ${code} (`);
    },
  );
  it.each(phase18Reasons)('recognises the Phase 18 refusal %s', (reason) => expect(isConflictReason(reason)).toBe(true));
  it('keeps the Phase 18 refusals, in 18-01’s recorded order, directly after the Phase 17.2 refusals and directly before Phase 20’s', () => {
    expect(phase18Reasons).toHaveLength(12);
    const phase18End = phase22Start - phase21Reasons.length - phase20Reasons.length;
    expect(CONFLICT_REASONS.slice(phase18End - phase18Reasons.length, phase18End)).toEqual(phase18Reasons);
    expect(CONFLICT_REASONS.indexOf('UNDO_NOT_AVAILABLE')).toBe(phase22Start - phase21Reasons.length - phase20Reasons.length - phase18Reasons.length - 1);
    // The cell-only reasons stay a cell's facts inside RISK_CHANGES_INVALID, never a response's reason.
    for (const cellOnly of ['DATE_INVALID', 'VALUE_REQUIRED', 'VALUE_TOO_LONG', 'VALUE_NOT_ALLOWED', 'RECORD_NOT_FOUND']) {
      expect(isConflictReason(cellOnly)).toBe(false);
    }
  });
  it.each(['AssessmentWorkflowErrorResponse', 'QuestionnaireWorkflowErrorResponse'])(
    'name every Phase 18 refusal with its status in the reason description %s publishes',
    (schemaName) => {
      const reason = specification.components.schemas[schemaName]?.properties.error.properties.details.properties?.reason as
        | { description?: string }
        | undefined;
      for (const [code, status] of phase18Statuses) expect(String(reason?.description)).toContain(`${status} ${code} (`);
    },
  );
  it('keeps the Phase 19 refusals, in their recorded order, directly before the Phase 17 refusals, with no parallel not-released code', () => {
    const end = phase22Start - phase21Reasons.length - phase20Reasons.length - phase18Reasons.length - phase17_2Reasons.length - phase17_1Reasons.length - phase17Reasons.length;
    expect(CONFLICT_REASONS.slice(end - phase19Reasons.length, end)).toEqual(phase19Reasons);
    expect(isConflictReason('EXPORT_NOT_RELEASED')).toBe(false);
  });
  it('keeps the Phase 17 refusals, in their recorded order, directly before the Phase 17.1 refusals, which sit directly before Phase 17.2’s', () => {
    expect(phase17Reasons).toHaveLength(19);
    expect(phase17_1Reasons).toHaveLength(24);
    const end = phase22Start - phase21Reasons.length - phase20Reasons.length - phase18Reasons.length - phase17_2Reasons.length - phase17_1Reasons.length;
    expect(CONFLICT_REASONS.slice(end - phase17Reasons.length, end)).toEqual(phase17Reasons);
    expect(CONFLICT_REASONS.slice(end, end + phase17_1Reasons.length)).toEqual(phase17_1Reasons);
  });
  it('keeps the Phase 17.2 refusals, in 17.2-01’s recorded order, directly after the Phase 17.1 refusals and directly before Phase 18’s', () => {
    expect(phase17_2Reasons).toHaveLength(8);
    const end = phase22Start - phase21Reasons.length - phase20Reasons.length - phase18Reasons.length;
    expect(CONFLICT_REASONS.slice(end - phase17_2Reasons.length, end)).toEqual(phase17_2Reasons);
    expect(CONFLICT_REASONS.indexOf('RELEASE_NOT_CONFIRMED')).toBe(phase22Start - phase21Reasons.length - phase20Reasons.length - phase18Reasons.length - phase17_2Reasons.length - 1);
  });
  it.each(['AssessmentWorkflowErrorResponse', 'QuestionnaireWorkflowErrorResponse'])(
    'name every Phase 17 refusal in the reason description %s publishes',
    (schemaName) => {
      const reason = specification.components.schemas[schemaName]?.properties.error.properties.details.properties?.reason as
        | { description?: string }
        | undefined;
      for (const code of phase17Reasons) expect(String(reason?.description)).toMatch(new RegExp(`\\b${code}\\b`));
    },
  );
  it.each(['AssessmentWorkflowErrorResponse', 'QuestionnaireWorkflowErrorResponse'])(
    'name every Phase 17.2 refusal in the reason description %s publishes, the two 403s as 403s',
    (schemaName) => {
      const reason = specification.components.schemas[schemaName]?.properties.error.properties.details.properties?.reason as
        | { description?: string }
        | undefined;
      for (const code of phase17_2Reasons) expect(String(reason?.description)).toMatch(new RegExp(`\\b${code}\\b`));
      for (const code of ['CONTEST_POINT_NOT_RAISER', 'SEND_BACK_NOT_PERMITTED']) expect(String(reason?.description)).toContain(`403 ${code}`);
    },
  );

  /*
   * Phase 17 (D-10, D-31): the two refusals that carry more than a reason, each in its own closed error schema. A small
   * structural reader over the published schema (type, const, enum, required, closed properties, bounded arrays, $ref)
   * accepts the served shape and refuses an unknown outstanding key, an unknown issue field and any extra property.
   */
  type SchemaNode = {
    $ref?: string;
    type?: string | string[];
    const?: unknown;
    enum?: unknown[];
    required?: string[];
    properties?: Record<string, SchemaNode>;
    additionalProperties?: boolean;
    items?: SchemaNode;
    minItems?: number;
    maxItems?: number;
    uniqueItems?: boolean;
    minLength?: number;
    maxLength?: number;
  };
  const schemaNodes = specification.components.schemas as unknown as Record<string, SchemaNode>;
  function conforms(node: SchemaNode | undefined, value: unknown): boolean {
    if (node === undefined) return false;
    if (node.$ref !== undefined) return conforms(schemaNodes[node.$ref.replace('#/components/schemas/', '')], value);
    if (node.const !== undefined && value !== node.const) return false;
    if (node.enum !== undefined && !node.enum.includes(value)) return false;
    const types = node.type === undefined ? [] : Array.isArray(node.type) ? node.type : [node.type];
    const typeOf = value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value;
    if (types.length > 0 && !types.includes(typeOf) && !(typeOf === 'integer' && types.includes('number'))) return false;
    if (typeof value === 'string') {
      if (node.minLength !== undefined && value.length < node.minLength) return false;
      if (node.maxLength !== undefined && value.length > node.maxLength) return false;
    }
    if (Array.isArray(value)) {
      if (node.minItems !== undefined && value.length < node.minItems) return false;
      if (node.maxItems !== undefined && value.length > node.maxItems) return false;
      if (node.uniqueItems && new Set(value.map((entry) => JSON.stringify(entry))).size !== value.length) return false;
      return value.every((entry) => conforms(node.items, entry));
    }
    if (typeOf === 'object') {
      const record = value as Record<string, unknown>;
      if ((node.required ?? []).some((key) => !(key in record))) return false;
      for (const [key, entry] of Object.entries(record)) {
        const property = node.properties?.[key];
        if (property === undefined) {
          if (node.additionalProperties === false) return false;
          continue;
        }
        if (!conforms(property, entry)) return false;
      }
    }
    return true;
  }
  const notReady = (outstanding: unknown, extra: Record<string, unknown> = {}) => ({
    error: { status: 409, name: 'ConflictError', message: 'CSRM assessment is not ready to release for response.', details: { reason: 'RELEASE_FOR_RESPONSE_NOT_READY', outstanding, ...extra } },
  });
  const incomplete = (issues: unknown, extra: Record<string, unknown> = {}) => ({
    error: { status: 409, name: 'ConflictError', message: 'CSRM response is incomplete.', details: { reason: 'RESPONSE_INCOMPLETE', issues, ...extra } },
  });
  it('publishes RELEASE_FOR_RESPONSE_NOT_READY with its outstanding readiness keys and refuses an unknown key', () => {
    const schema = schemaNodes.ReleaseForResponseNotReadyErrorResponse;
    expect(schema).toBeDefined();
    expect(schemaNodes.ReleaseForResponseRequirementKey?.enum).toEqual([
      'activeRisk', 'riskStatement', 'inherentRating', 'residualRating', 'eligibleOwner', 'aiValuesConfirmed',
      'aiProposalsDecided', 'noAiJobRunning', 'noRoundOpen', 'noAcceptanceRoundOpen', 'assessmentEditable', 'requestAssigned',
    ]);
    expect(conforms(schema, notReady(['eligibleOwner', 'noAiJobRunning']))).toBe(true);
    expect(conforms(schema, notReady(['eligibleOwner', 'releaseFields']))).toBe(false);
    expect(conforms(schema, notReady([]))).toBe(false);
    expect(conforms(schema, notReady(['noRoundOpen', 'noRoundOpen']))).toBe(false);
    expect(conforms(schema, notReady(['noRoundOpen'], { rowCount: 1 }))).toBe(false);
    expect(conforms(schema, { error: { status: 409, name: 'ConflictError', message: 'x', details: { reason: 'RESPONSE_ROUND_OPEN', outstanding: ['noRoundOpen'] } } })).toBe(false);
  });
  it('publishes RESPONSE_INCOMPLETE with its closed issue list and refuses an unknown field', () => {
    const schema = schemaNodes.ResponseIncompleteErrorResponse;
    expect(schema).toBeDefined();
    expect(conforms(schema, incomplete([
      { riskId: 'risk-1', key: 'control-1', field: 'title' },
      { riskId: 'risk-1', key: 'control-2', field: 'dueDate' },
      { riskId: 'risk-2', field: 'reason' },
      { riskId: null, field: 'nothingToAdd' },
    ]))).toBe(true);
    expect(conforms(schema, incomplete([{ riskId: 'risk-1', key: 'control-1', field: 'description' }]))).toBe(false);
    expect(conforms(schema, incomplete([{ riskId: 'risk-1', field: 'title', value: 'leaked' }]))).toBe(false);
    expect(conforms(schema, incomplete([{ key: 'control-1', field: 'title' }]))).toBe(false);
    expect(conforms(schema, incomplete([]))).toBe(false);
    expect(conforms(schema, incomplete(Array.from({ length: 501 }, () => ({ riskId: 'risk-1', field: 'title' }))))).toBe(false);
    expect(conforms(schema, incomplete([{ riskId: 'risk-1', field: 'title' }], { outstanding: ['noRoundOpen'] }))).toBe(false);
  });
  /*
   * Phase 17.2 (D-02 item 10): CONTEST_POINT_LIMIT names which limit refused the act in its own closed error schema, and
   * RELEASE_NOT_READY may name the open contest points by number, an optional detail so Phase 17.1's shape still conforms.
   */
  const limited = (limit: unknown, extra: Record<string, unknown> = {}) => ({
    error: { status: 409, name: 'ConflictError', message: 'CSRM contest point limit reached.', details: { reason: 'CONTEST_POINT_LIMIT', limit, ...extra } },
  });
  const releaseNotReady = (extra: Record<string, unknown> = {}) => ({
    error: { status: 409, name: 'ConflictError', message: 'CSRM assessment is not ready to release and close.', details: { reason: 'RELEASE_NOT_READY', outstanding: [], risks: [], ...extra } },
  });
  it('publishes CONTEST_POINT_LIMIT with its closed limit and refuses an unknown limit or an extra detail', () => {
    const schema = schemaNodes.ContestPointLimitErrorResponse;
    expect(schema).toBeDefined();
    for (const limit of ['per-person', 'per-round', 'replies']) expect(conforms(schema, limited(limit))).toBe(true);
    expect(conforms(schema, limited('daily'))).toBe(false);
    expect(conforms(schema, limited('per-round', { number: 3 }))).toBe(false);
    expect(conforms(schema, { error: { status: 409, name: 'ConflictError', message: 'x', details: { reason: 'CONTEST_POINT_LIMIT' } } })).toBe(false);
    expect(conforms(schema, { error: { status: 409, name: 'ConflictError', message: 'x', details: { reason: 'CONTEST_POINT_CLOSED', limit: 'per-round' } } })).toBe(false);
    expect(conforms(schema, { error: { status: 403, name: 'ForbiddenError', message: 'x', details: { reason: 'CONTEST_POINT_LIMIT', limit: 'per-round' } } })).toBe(false);
  });
  it('lets RELEASE_NOT_READY name the open contest points by number and still accepts Phase 17.1’s shape without them', () => {
    const schema = schemaNodes.ReleaseNotReadyErrorResponse;
    expect(schema).toBeDefined();
    expect(conforms(schema, releaseNotReady())).toBe(true);
    expect(conforms(schema, releaseNotReady({ contestPoints: [{ number: 2 }] }))).toBe(true);
    expect(conforms(schema, releaseNotReady({ contestPoints: [{ number: 2 }, { number: 5 }] }))).toBe(true);
    expect(conforms(schema, releaseNotReady({ contestPoints: [{ number: 2, target: 'risk' }] }))).toBe(false);
    expect(conforms(schema, releaseNotReady({ contestPoints: [{ number: 2 }, { number: 2 }] }))).toBe(false);
    expect(conforms(schema, releaseNotReady({ contestPoints: [{ number: '2' }] }))).toBe(false);
    expect(conforms(schema, releaseNotReady({ contestPoints: [{}] }))).toBe(false);
  });
  /*
   * Phase 18 (D-03 item 8, D-14): the two bulk refusals that carry more than a reason, each in its own closed error
   * schema. RISK_CHANGES_CONFLICT lists every stale cell with its base, current value and who changed it when (or null);
   * RISK_CHANGES_INVALID lists every invalid cell with one of the 14 closed cell reasons.
   */
  const staleCell = (extra: Record<string, unknown> = {}) => ({
    riskId: 'risk-doc-1', field: 'residualLikelihood', base: 'Possible', current: 'Likely',
    changedBy: { documentId: 'user-doc-2', displayName: 'Avery Chen' }, changedAt: '2026-11-19T04:00:00.000Z', ...extra,
  });
  const conflicted = (conflicts: unknown, extra: Record<string, unknown> = {}) => ({
    error: { status: 409, name: 'ConflictError', message: 'CSRM risk changes conflict.', details: { reason: 'RISK_CHANGES_CONFLICT', conflicts, ...extra } },
  });
  const invalid = (cells: unknown, extra: Record<string, unknown> = {}) => ({
    error: { status: 400, name: 'ValidationError', message: 'CSRM risk changes are invalid.', details: { reason: 'RISK_CHANGES_INVALID', cells, ...extra } },
  });
  it('publishes RiskCellReason as the 14 closed cell reasons', () => {
    expect((schemaNodes.RiskCellReason?.enum ?? []).length).toBe(14);
    for (const reason of ['SCALE_VALUE_INVALID', 'DATE_INVALID', 'VALUE_REQUIRED', 'RECORD_NOT_FOUND', 'CONTROL_ALREADY_ON_RISK']) {
      expect(conforms(schemaNodes.RiskCellReason, reason)).toBe(true);
    }
    expect(conforms(schemaNodes.RiskCellReason, 'RISK_CHANGES_INVALID')).toBe(false);
  });
  it('publishes RISK_CHANGES_CONFLICT with every stale cell and refuses an empty list, an unknown key or a wrong status', () => {
    const schema = schemaNodes.RiskChangesConflictErrorResponse;
    expect(schema).toBeDefined();
    expect(conforms(schema, conflicted([staleCell()]))).toBe(true);
    // Who changed the cell and when are a narrative read: null when the history names no change of that field.
    expect(conforms(schema, conflicted([staleCell({ changedBy: null, changedAt: null })]))).toBe(true);
    expect(conforms(schema, conflicted([staleCell({ base: null, current: true }), staleCell({ field: 'isExempted', base: false, current: true })]))).toBe(true);
    expect(conforms(schema, conflicted([]))).toBe(false);
    expect(conforms(schema, conflicted([staleCell({ merged: true })]))).toBe(false);
    expect(conforms(schema, conflicted([staleCell({ changedBy: { documentId: 'user-doc-2' } })]))).toBe(false);
    expect(conforms(schema, conflicted([staleCell({ base: ['Possible'] })]))).toBe(false);
    expect(conforms(schema, conflicted([staleCell()], { cells: [] }))).toBe(false);
    expect(conforms(schema, { error: { status: 400, name: 'ConflictError', message: 'x', details: { reason: 'RISK_CHANGES_CONFLICT', conflicts: [staleCell()] } } })).toBe(false);
  });
  it('publishes RISK_CHANGES_INVALID with every invalid cell and its closed reason, and refuses an unknown reason or key', () => {
    const schema = schemaNodes.RiskChangesInvalidErrorResponse;
    expect(schema).toBeDefined();
    expect(conforms(schema, invalid([{ riskId: 'risk-doc-1', field: 'inherentRating', reason: 'RATING_OVERRIDE_REASON_REQUIRED' }]))).toBe(true);
    expect(conforms(schema, invalid([{ newRowKey: 'new-1', field: 'riskStatement', reason: 'VALUE_REQUIRED' }, { riskId: 'risk-doc-2', field: 'targetDate', reason: 'DATE_INVALID' }]))).toBe(true);
    expect(conforms(schema, invalid([]))).toBe(false);
    expect(conforms(schema, invalid([{ riskId: 'risk-doc-1', field: 'inherentRating', reason: 'NOT_A_CELL_REASON' }]))).toBe(false);
    expect(conforms(schema, invalid([{ riskId: 'risk-doc-1', field: 'inherentRating', reason: 'VALUE_REQUIRED', value: 'x' }]))).toBe(false);
    expect(conforms(schema, invalid([{ riskId: 'risk-doc-1', reason: 'VALUE_REQUIRED' }]))).toBe(false);
    expect(conforms(schema, invalid([{ newRowKey: 'k'.repeat(65), field: 'riskStatement', reason: 'VALUE_REQUIRED' }]))).toBe(false);
    expect(conforms(schema, { error: { status: 409, name: 'ValidationError', message: 'x', details: { reason: 'RISK_CHANGES_INVALID', cells: [{ field: 'x', reason: 'VALUE_REQUIRED' }] } } })).toBe(false);
  });

  it('keeps one "no longer open" code for a proposal', () => {
    expect(isConflictReason('AI_PROPOSAL_NOT_OPEN')).toBe(false);
    expect(isConflictReason('AI_PROPOSAL_ALREADY_DECIDED')).toBe(true);
  });
  it.each(['AssessmentWorkflowErrorResponse', 'QuestionnaireWorkflowErrorResponse'])(
    'match the closed list %s publishes',
    (schemaName) => {
      expect(publishedReasons(schemaName)).toEqual([...CONFLICT_REASONS].sort());
    },
  );

  /*
   * The stage B amendment (2026-10-11, contract item 4; WR-501, IN-704): the transport and the attachments parser hold a
   * detection to the one pattern both the 422's details.detection and a listed file's detection publish.
   */
  it('hold a detection to the one pattern the contract publishes for the 422 and the listed file', () => {
    type Node = { pattern?: string; properties?: Record<string, Node> };
    const schemas = specification.components.schemas as unknown as Record<string, Node>;
    const malware = schemas.AssessmentWorkflowErrorResponse?.properties?.error?.properties?.details?.properties?.detection?.pattern;
    const listed = schemas.RequestAttachment?.properties?.detection?.pattern;
    expect([malware, listed]).toEqual([ATTACHMENT_DETECTION_PATTERN.source, ATTACHMENT_DETECTION_PATTERN.source]);
    expect(ATTACHMENT_DETECTION_PATTERN.test('Win.Test.EICAR_HDB-1')).toBe(true);
  });

  it('list each code once in a frozen list', () => {
    expect(new Set(CONFLICT_REASONS).size).toBe(CONFLICT_REASONS.length);
    expect(Object.isFrozen(CONFLICT_REASONS)).toBe(true);
  });

  it.each(CONFLICT_REASONS.map((reason) => [reason]))('accept %s', (reason) => {
    expect(isConflictReason(reason)).toBe(true);
  });

  it.each([
    ['an unknown code', 'OTHER'],
    ['an empty string', ''],
    ['a code in the wrong case', 'request_work_started'],
    ['a code with padding', ' REQUEST_WORK_STARTED'],
    ['null', null],
    ['undefined', undefined],
    ['a number', 409],
    ['an array holding a code', ['REQUEST_WORK_STARTED']],
    ['an object holding a code', { reason: 'REQUEST_WORK_STARTED' }],
  ])('reject %s', (_scenario, value) => {
    expect(isConflictReason(value)).toBe(false);
  });
});
