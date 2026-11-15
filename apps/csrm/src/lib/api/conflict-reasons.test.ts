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
   * after Phase 17's and close the list.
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
  it('keeps the Phase 19 refusals, in their recorded order, directly before the Phase 17 refusals, with no parallel not-released code', () => {
    const end = CONFLICT_REASONS.length - phase17_1Reasons.length - phase17Reasons.length;
    expect(CONFLICT_REASONS.slice(end - phase19Reasons.length, end)).toEqual(phase19Reasons);
    expect(isConflictReason('EXPORT_NOT_RELEASED')).toBe(false);
  });
  it('keeps the Phase 17 refusals, in their recorded order, directly before the Phase 17.1 refusals, which close the list', () => {
    expect(phase17Reasons).toHaveLength(19);
    expect(phase17_1Reasons).toHaveLength(24);
    const end = CONFLICT_REASONS.length - phase17_1Reasons.length;
    expect(CONFLICT_REASONS.slice(end - phase17Reasons.length, end)).toEqual(phase17Reasons);
    expect(CONFLICT_REASONS.slice(-phase17_1Reasons.length)).toEqual(phase17_1Reasons);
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
