/*
 * lms-phase-20 (v2.0 Phase 20). Four records, all decided by the operator:
 * - docs/contract-gaps/lms-phase-20-families-consent.md, items 4 and 6 to 10 and 13 in the shared contract (items 1 to 3
 *   are the content types, 5 the approval service, 11 and 12 the event log and Strapi admin, 14 the seeds);
 * - docs/contract-gaps/lms-phase-20-parent-role.md (decision 1), lms-phase-20-ai-consent.md (decision 5) and
 *   lms-phase-20-personas.md (decision 8), each option A.
 * Each item activates only when one of its surfaces is installed, then requires all of them and every record's single
 * decision line. Nothing outside these deltas may change.
 */
export const PHASE20_RECORD = 'docs/contract-gaps/lms-phase-20-families-consent.md';
export const PHASE20_DECISION_RECORDS = {
  parentRole: 'docs/contract-gaps/lms-phase-20-parent-role.md',
  consent: 'docs/contract-gaps/lms-phase-20-ai-consent.md',
  personas: 'docs/contract-gaps/lms-phase-20-personas.md',
};
const ID = { type: 'string', pattern: '^[a-z0-9]{24}$' };
const ref = name => ({ $ref: `#/components/schemas/${name}` });
const clone = value => JSON.parse(JSON.stringify(value));
const DATE_TIME = { type: 'string', format: 'date-time' };
const NULLABLE_DATE = { type: ['string', 'null'], format: 'date-time' };
const PAGE = { page: { type: 'integer', minimum: 1, default: 1 }, pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 25 } };
const PAGINATION = { type: 'object', additionalProperties: false, required: ['page', 'pageSize', 'pageCount', 'total'], properties: {
  page: { type: 'integer', minimum: 1 }, pageSize: { type: 'integer', minimum: 1, maximum: 100 },
  pageCount: { type: 'integer', minimum: 0 }, total: { type: 'integer', minimum: 0 } } };
const READ_ERRORS = [400, 401, 403, 404, 429, 503];
const NAMED = { type: 'object', additionalProperties: false, required: ['documentId', 'name'], properties: { documentId: ID, name: { type: 'string' } } };
const EMPTY_QUERY = { type: 'object', additionalProperties: false, properties: {} };
const KINDS = ['AI_MARKING', 'MEDIA', 'COMMUNICATION'];
const YEARS = ['Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7', 'Y8', 'Y9', 'Y10', 'Y11', 'Y12'];
const ROUTES = ['apps/backend/src/api/lms-guardian-link/routes/family.ts'];
const CONTROLLER = 'apps/backend/src/api/lms-guardian-link/controllers/family.ts';
const CHILD = { studentId: ID };

/* Item 4: the public family enrolment. */
export const FAMILY_ENROLMENT_REQUEST = { type: 'object', additionalProperties: false, required: ['data'], properties: { data: {
  type: 'object', additionalProperties: false, required: ['guardian', 'campus', 'children', 'privacyNoticeVersion'], properties: {
    guardian: { type: 'object', additionalProperties: false, required: ['firstName', 'lastName', 'email', 'relationship'], properties: {
      firstName: { type: 'string', maxLength: 120 }, lastName: { type: 'string', maxLength: 120 },
      email: { type: 'string', format: 'email', maxLength: 254 }, phone: { type: 'string', maxLength: 40 },
      relationship: { type: 'string', enum: ['PARENT', 'GUARDIAN', 'CARER'] } } },
    campus: clone(ID),
    privacyNoticeVersion: { type: 'string', maxLength: 40 },
    children: { type: 'array', minItems: 1, maxItems: 6, items: { type: 'object', additionalProperties: false,
      required: ['firstName', 'lastName', 'dateOfBirth', 'yearLevel', 'consents'], properties: {
        firstName: { type: 'string', maxLength: 120 }, lastName: { type: 'string', maxLength: 120 },
        email: { type: 'string', format: 'email', maxLength: 254 }, dateOfBirth: { type: 'string', format: 'date' },
        yearLevel: { type: 'string', enum: [...YEARS] }, daySchool: { type: 'string', maxLength: 120 },
        subjects: { type: 'array', maxItems: 10, items: clone(ID) },
        consents: { type: 'object', additionalProperties: false, required: [...KINDS],
          properties: Object.fromEntries(KINDS.map(kind => [kind, { type: 'boolean' }])) } } } } } } } };
export const FAMILY_ENROLMENT = {
  row: 'family-enrolment', method: 'POST', path: '/api/v1/lms/family_enrolments', specPath: '/v1/lms/family_enrolments',
  operationId: 'lms/create-family-enrolment', handler: 'public-enrolment.createFamilyEnrolment', functionAPI: null, functionId: null,
  role: ['public'], ownerPlan: '20-04', routeFiles: ['apps/backend/src/api/lms-enrolment/routes/public-enrolment.ts'],
  controllerFile: 'apps/backend/src/api/lms-enrolment/controllers/public-enrolment.ts',
  parameters: {}, query: clone(EMPTY_QUERY), request: { name: 'LmsCreateFamilyEnrolmentRequest' },
  scope: { resource: 'enrolment', kind: 'create' }, projection: 'generic identical accepted/duplicate acknowledgment',
  response: { name: 'LmsCreateEnrolmentResponse' }, errors: [400, 401, 403, 404, 409, 429, 503],
  description: 'A family enrols one to six children in one request (lms-phase-20-families-consent item 4): the guardian as the required contact, the campus, the accepted privacy notice version and each child\'s date of birth, year level, school, subjects and consents. Each child becomes its own PENDING enrolment; an exact repeat of a pending child (name and date of birth per campus) adds nothing. The acknowledgment is the same whatever was stored; shared limiter.',
};

/* Item 7: the caller's linked children. */
export const CHILD_ROW = { type: 'object', additionalProperties: false, required: ['documentId', 'firstName', 'lastName', 'yearLevel', 'classes'], properties: {
  documentId: clone(ID), firstName: { type: 'string' }, lastName: { type: 'string' }, yearLevel: { type: ['string', 'null'] },
  classes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['documentId', 'name', 'subjectLevelName'],
    properties: { documentId: clone(ID), name: { type: 'string' }, subjectLevelName: { type: ['string', 'null'] } } } } } };
export const LIST_CHILDREN_RESPONSE = { type: 'object', additionalProperties: false, required: ['data'], properties: { data: { type: 'array', items: ref('LmsChildRow') } } };
const parentRead = (row, extra) => ({ role: ['Parent'], ownerPlan: '20-03', routeFiles: ROUTES, controllerFile: CONTROLLER,
  functionId: 'function.family.children', request: null, errors: READ_ERRORS, row, ...extra });
export const LIST_CHILDREN = parentRead('children', {
  method: 'GET', path: '/api/v1/lms/me/children', specPath: '/v1/lms/me/children', operationId: 'lms/list-children',
  handler: 'family.listChildren', functionAPI: 'functionApi.family.listChildren', parameters: {}, query: clone(EMPTY_QUERY),
  scope: { resource: 'child', kind: 'self', parent: 'self' }, projection: 'children', response: { name: 'LmsListChildrenResponse' },
  description: 'The caller\'s children through ACTIVE guardian links (lms-phase-20-families-consent item 7), by first name then documentId: name, year level and current classes. No email, date of birth, address, school or guardian field of the child.',
});

/* Item 8: the five child reads. */
const childEntity = { resource: 'child', kind: 'entity', parent: 'linked-child' };
export const CHILD_WORK_RESPONSE = { type: 'object', additionalProperties: false, required: ['data'], properties: { data: { type: 'array', items: {
  type: 'object', additionalProperties: false, required: ['kind', 'documentId', 'title', 'class', 'dueAt', 'state'], properties: {
    kind: { type: 'string', enum: ['HOMEWORK', 'TEST'] }, documentId: clone(ID), title: { type: 'string' }, class: clone(NAMED),
    dueAt: NULLABLE_DATE, state: { type: 'string', enum: ['NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED', 'MARKED'] } } } } } };
export const CHILD_RESULTS_RESPONSE = { type: 'object', additionalProperties: false, required: ['data', 'meta'], properties: {
  data: { type: 'array', items: { type: 'object', additionalProperties: false,
    required: ['kind', 'documentId', 'title', 'class', 'score', 'maxScore', 'feedback', 'markVersion', 'at'], properties: {
      kind: { type: 'string', enum: ['WRITING', 'TEST'] }, documentId: clone(ID), title: { type: 'string' }, class: clone(NAMED),
      score: { type: ['integer', 'null'], minimum: 0 }, maxScore: { type: ['integer', 'null'], minimum: 0 },
      feedback: { type: ['string', 'null'], description: 'Published Tutor feedback on writing only; never AI text' },
      markVersion: { type: ['integer', 'null'], minimum: 1 }, at: clone(DATE_TIME) } } },
  meta: { type: 'object', additionalProperties: false, required: ['pagination'], properties: { pagination: clone(PAGINATION) } } } };
const progressResponse = schemas => ({ type: 'object', additionalProperties: false, required: ['data'], properties: { data: {
  type: 'object', additionalProperties: false, required: ['mastery', 'scoreTrend'], properties: {
    mastery: clone(schemas.LmsGetMasteryResponse.properties.data), scoreTrend: clone(schemas.LmsGetScoreTrendResponse.properties.data) } } } });
export const CHILD_SESSIONS = parentRead('child-sessions', {
  method: 'GET', path: '/api/v1/lms/children/{studentId}/sessions', specPath: '/v1/lms/children/{studentId}/sessions', operationId: 'lms/list-child-sessions',
  handler: 'family.listChildSessions', functionAPI: 'functionApi.family.listChildSessions', parameters: clone(CHILD),
  query: { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: { type: 'string', format: 'date' }, to: { type: 'string', format: 'date' } } },
  scope: clone(childEntity), projection: 'child-sessions', response: { name: 'LmsListSessionsResponse' },
  description: 'A linked child\'s sessions between two centre calendar days, at most 42 days apart (lms-phase-20-families-consent item 8), in the lms/list-sessions row shape; onlineLink is always null for a parent.',
});
export const CHILD_WORK = parentRead('child-work', {
  method: 'GET', path: '/api/v1/lms/children/{studentId}/work', specPath: '/v1/lms/children/{studentId}/work', operationId: 'lms/get-child-work',
  handler: 'family.getChildWork', functionAPI: 'functionApi.family.getChildWork', parameters: clone(CHILD), query: clone(EMPTY_QUERY),
  scope: clone(childEntity), projection: 'child-work', response: { name: 'LmsChildWorkResponse' },
  description: 'A linked child\'s homework and online tests with the child\'s own state and due date (lms-phase-20-families-consent item 8). No submission text, answers or attempt detail.',
});
export const CHILD_RESULTS = parentRead('child-results', {
  method: 'GET', path: '/api/v1/lms/children/{studentId}/results', specPath: '/v1/lms/children/{studentId}/results', operationId: 'lms/list-child-results',
  handler: 'family.listChildResults', functionAPI: 'functionApi.family.listChildResults', parameters: clone(CHILD),
  query: { type: 'object', additionalProperties: false, properties: clone(PAGE) },
  scope: clone(childEntity), projection: 'child-results', response: { name: 'LmsChildResultsResponse' },
  description: 'A linked child\'s published writing marks with published Tutor feedback, and submitted online test scores, newest first (lms-phase-20-families-consent item 8). Never ai fields, unpublished tutor fields or finalScore, or per-question correctness (D-14).',
});
export const CHILD_ATTENDANCE = parentRead('child-attendance', {
  method: 'GET', path: '/api/v1/lms/children/{studentId}/attendance', specPath: '/v1/lms/children/{studentId}/attendance', operationId: 'lms/list-child-attendance',
  handler: 'family.listChildAttendance', functionAPI: 'functionApi.family.listChildAttendance', parameters: clone(CHILD),
  query: { type: 'object', additionalProperties: false, properties: { ...clone(PAGE), classId: clone(ID) } },
  scope: clone(childEntity), projection: 'child-attendance', response: { name: 'LmsListOwnAttendanceResponse' },
  description: 'A linked child\'s attendance in the lms/list-own-attendance shape (lms-phase-20-families-consent item 8); never the Tutor note or who recorded it.',
});
export const CHILD_PROGRESS = parentRead('child-progress', {
  method: 'GET', path: '/api/v1/lms/children/{studentId}/progress', specPath: '/v1/lms/children/{studentId}/progress', operationId: 'lms/get-child-progress',
  handler: 'family.getChildProgress', functionAPI: 'functionApi.family.getChildProgress', parameters: clone(CHILD), query: clone(EMPTY_QUERY),
  scope: clone(childEntity), projection: 'child-progress', response: { name: 'LmsChildProgressResponse' },
  description: 'A linked child\'s mastery and score trend, as the child sees them (lms-phase-20-families-consent item 8).',
});

/* Item 9: consents. */
export const CHILD_CONSENTS_RESPONSE = { type: 'object', additionalProperties: false, required: ['data'], properties: { data: { type: 'array', items: {
  type: 'object', additionalProperties: false, required: ['kind', 'status', 'recordedAt', 'recordedVia', 'updatedAt'], properties: {
    kind: { type: 'string', enum: [...KINDS] }, status: { type: 'string', enum: ['GIVEN', 'WITHDRAWN', 'NOT_RECORDED'] },
    recordedAt: clone(NULLABLE_DATE), recordedVia: { enum: ['PARENT', 'ENROLMENT', 'CENTRE', null] }, updatedAt: clone(NULLABLE_DATE) } } } } };
export const RECORD_CONSENTS_REQUEST = { type: 'object', additionalProperties: false, required: ['data'], properties: { data: {
  type: 'object', additionalProperties: false, minProperties: 1, properties: Object.fromEntries(KINDS.map(kind => [kind, {
    type: 'object', additionalProperties: false, required: ['status', 'expectedUpdatedAt'], properties: {
      status: { type: 'string', enum: ['GIVEN', 'WITHDRAWN'] }, expectedUpdatedAt: clone(NULLABLE_DATE) } }])) } } };
export const GET_CONSENTS = parentRead('child-consents', {
  functionId: 'function.family.consents',
  method: 'GET', path: '/api/v1/lms/children/{studentId}/consents', specPath: '/v1/lms/children/{studentId}/consents', operationId: 'lms/get-child-consents',
  handler: 'family.getChildConsents', functionAPI: 'functionApi.family.getChildConsents', parameters: clone(CHILD), query: clone(EMPTY_QUERY),
  scope: clone(childEntity), projection: 'child-consents', response: { name: 'LmsChildConsentsResponse' },
  description: 'A linked child\'s three guardian consents (lms-phase-20-families-consent item 9): status GIVEN, WITHDRAWN or NOT_RECORDED, with when and how each was recorded and its revision.',
});
export const RECORD_CONSENTS = parentRead('record-child-consents', {
  functionId: 'function.family.consents',
  method: 'PUT', path: '/api/v1/lms/children/{studentId}/consents', specPath: '/v1/lms/children/{studentId}/consents', operationId: 'lms/record-child-consents',
  handler: 'family.recordChildConsents', functionAPI: 'functionApi.family.recordChildConsents', parameters: clone(CHILD), query: clone(EMPTY_QUERY),
  request: { name: 'LmsRecordChildConsentsRequest' }, scope: { resource: 'child', kind: 'action', parent: 'linked-child' },
  projection: 'child-consents', response: { name: 'LmsChildConsentsResponse' }, errors: [400, 401, 403, 404, 409, 429, 503],
  description: 'Record one or more of a linked child\'s consents (lms-phase-20-families-consent item 9), each with its expected revision; 409 when another guardian or the centre changed it since. Any ACTIVE guardian may change any kind; every change is kept in the learner\'s history.',
});

/* Item 10: the Tutor submission read gains aiConsent (the AI request already declares 409). */
export const AI_CONSENT_FIELD = { type: 'string', enum: ['GIVEN', 'NOT_GIVEN'] };
export const withAiConsent = schema => {
  if (!schema?.properties) return schema;
  const next = clone(schema);
  // Optional: the Tutor's submission read always sends it; marking, reset, publish and amend reuse the projection without it.
  next.properties.aiConsent = clone(AI_CONSENT_FIELD);
  if (Array.isArray(next.required)) next.required = next.required.filter(name => name !== 'aiConsent');
  return next;
};

export const PHASE20_ITEMS = {
  10: { schemas: { LmsWritingSubmissionTutorSafe: withAiConsent },
    markers: s => ['aiConsent' in (s.spec.components.schemas.LmsWritingSubmissionTutorSafe?.properties ?? {}),
      'aiConsent' in (s.schemas.LmsWritingSubmissionTutorSafe?.properties ?? {})] },
  4: { operation: FAMILY_ENROLMENT, added: { LmsCreateFamilyEnrolmentRequest: () => clone(FAMILY_ENROLMENT_REQUEST) } },
  7: { operation: LIST_CHILDREN, added: { LmsChildRow: () => clone(CHILD_ROW), LmsListChildrenResponse: () => clone(LIST_CHILDREN_RESPONSE) } },
  '8a': { operation: CHILD_SESSIONS, requires: [7] },
  '8b': { operation: CHILD_WORK, requires: [7], added: { LmsChildWorkResponse: () => clone(CHILD_WORK_RESPONSE) } },
  '8c': { operation: CHILD_RESULTS, requires: [7], added: { LmsChildResultsResponse: () => clone(CHILD_RESULTS_RESPONSE) } },
  '8d': { operation: CHILD_ATTENDANCE, requires: [7] },
  '8e': { operation: CHILD_PROGRESS, requires: [7], added: { LmsChildProgressResponse: progressResponse } },
  '9a': { operation: GET_CONSENTS, requires: [7], added: { LmsChildConsentsResponse: () => clone(CHILD_CONSENTS_RESPONSE) } },
  '9b': { operation: RECORD_CONSENTS, requires: ['9a'], added: { LmsRecordChildConsentsRequest: () => clone(RECORD_CONSENTS_REQUEST) } },
};
const ORDER = ['10', '4', '7', '8a', '8b', '8c', '8d', '8e', '9a', '9b'];
/* Item 13: Role Parent and its two functions. */
export const PHASE20_NEW_ROLE = { id: 'role.parent', name: 'Parent', birthright: false, application: 'lms' };
export const PHASE20_NEW_FUNCTIONS = {
  'function.family.children': { name: 'My Children', menuPath: 'Family:My Children', roleIds: ['role.parent'], items: ['7', '8a', '8b', '8c', '8d', '8e'] },
  'function.family.consents': { name: 'Consents', menuPath: 'Family:Consents', roleIds: ['role.parent'], items: ['9a', '9b'] },
};
export const PHASE20_ROLE_IDS = { Parent: 'role.parent' };
const APPROVAL = /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — as written$/;
const DECISION = /^Operator decision: option A — [^—]+ — \d{4}-\d{2}-\d{2} — .+$/;
const RECORD_TEXT = ['`lms/create-family-enrolment`', '`lms/list-children`', '`lms/list-child-sessions`', '`lms/get-child-work`', '`lms/list-child-results`',
  '`lms/list-child-attendance`', '`lms/get-child-progress`', '`lms/get-child-consents`', '`lms/record-child-consents`',
  'POST /api/v1/lms/family_enrolments', 'GET /api/v1/lms/me/children', '`aiConsent`', '`function.family.children`', '`function.family.consents`', 'Role `Parent`'];

/** The surfaces a new operation installs; the checker requires all or none. A public row has no grant or descriptor. */
export function phase20OperationSurfaces(snapshot, row) {
  const key = `${row.method}:${row.path}`;
  const surfaces = [
    Object.values(snapshot.routes).flat().some(route => route.method === row.method && route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}') === row.specPath),
    snapshot.spec.paths[row.specPath]?.[row.method.toLowerCase()], snapshot.inputs[row.operationId],
    snapshot.inventory.lms.served.some(entry => entry.catalogueUrl === key),
  ];
  if (!row.functionAPI) return surfaces;
  return [...surfaces,
    snapshot.catalogue.functionApis.some(api => api.id === row.functionAPI || api.url === key && api.functionId === row.functionId),
    snapshot.registry.includes(`"${key}"`)];
}

/** Validates every record's decision line once; returns the active item keys in composition order. */
export function phase20Items(snapshot, need) {
  const active = [];
  for (const item of ORDER) {
    const definition = PHASE20_ITEMS[item];
    const markers = [...(definition.markers?.(snapshot) ?? []), ...(definition.operation ? phase20OperationSurfaces(snapshot, definition.operation) : [])].map(Boolean);
    if (!markers.some(Boolean)) continue;
    need(markers.every(Boolean), `Partial Phase 20 item ${item} activation`);
    active.push(item);
  }
  for (const item of active) for (const required of PHASE20_ITEMS[item].requires ?? []) need(active.includes(String(required)), `Phase 20 item ${item} needs item ${required}`);
  if (!active.length) return active;
  const lines = (text, prefix) => typeof text === 'string' ? text.split('\n').filter(line => line.startsWith(prefix)) : [];
  const approval = lines(snapshot.phase20Approval, 'Operator approval:');
  need(approval.length === 1 && APPROVAL.test(approval[0]), 'Phase 20 families approval missing or malformed');
  for (const name of Object.keys(PHASE20_DECISION_RECORDS)) {
    const decision = lines(snapshot.phase20Decisions?.[name], 'Operator decision:');
    need(decision.length === 1 && DECISION.test(decision[0]), `Phase 20 ${name} decision missing or malformed`);
  }
  for (const value of RECORD_TEXT) need(snapshot.phase20Approval.includes(value), `Phase 20 record drift: ${value}`);
  return active;
}

export function phase20NewRows(active) {
  return active.map(item => PHASE20_ITEMS[item].operation).filter(Boolean).map(clone);
}
export function phase20Compose(active, { operations, schemas }) {
  const next = { ...schemas };
  for (const item of active) {
    for (const [name, compose] of Object.entries(PHASE20_ITEMS[item].schemas ?? {})) next[name] = compose(next[name], next);
    for (const [name, build] of Object.entries(PHASE20_ITEMS[item].added ?? {})) next[name] = build(next);
  }
  const rows = phase20NewRows(active).map(row => row.request ? { ...row, request: { ...row.request, schema: clone(next[row.request.name]) } } : row);
  return { operations: [...operations, ...rows], schemas: next };
}
/** The composed form of an existing baseline schema. */
export function phase20Baseline(active, name, definition, schemas) {
  return active.reduce((value, item) => PHASE20_ITEMS[item].schemas?.[name] ? PHASE20_ITEMS[item].schemas[name](value, schemas) : value, definition);
}

/** The exact inverse of every installed Phase 20 surface, for fixtures that need the pre-Phase-20 state. Mutates and returns the snapshot. */
export function withoutPhase20(s) {
  for (const item of [...ORDER].reverse()) {
    const definition = PHASE20_ITEMS[item];
    const row = definition.operation;
    if (row) {
      const key = `${row.method}:${row.path}`;
      if (s.spec.paths[row.specPath]) {
        delete s.spec.paths[row.specPath][row.method.toLowerCase()];
        if (!Object.keys(s.spec.paths[row.specPath]).length) delete s.spec.paths[row.specPath];
      }
      delete s.inputs[row.operationId];
      for (const file of row.routeFiles) if (s.routes[file]) {
        s.routes[file] = s.routes[file].filter(route => route.handler !== row.handler);
        if (!s.routes[file].length) delete s.routes[file];
      }
      if (row.functionAPI) {
        s.catalogue.functionApis = s.catalogue.functionApis.filter(api => api.id !== row.functionAPI);
        for (const fn of s.catalogue.functions) fn.functionApiIds = fn.functionApiIds.filter(id => id !== row.functionAPI);
      }
      s.inventory.lms.served = s.inventory.lms.served.filter(entry => entry.catalogueUrl !== key);
      s.registry = s.registry.split('\n').filter(line => !line.includes(`"${key}"`)).join('\n');
      if (typeof s.matrixSource === 'string') s.matrixSource = s.matrixSource.split('\n').filter(line => !line.includes(`"row": "${row.row}"`)).join('\n');
    }
    for (const name of Object.keys(definition.added ?? {})) { delete s.spec.components.schemas[name]; delete s.schemas[name]; }
  }
  for (const schemas of [s.spec.components.schemas, s.schemas]) {
    const tutor = schemas.LmsWritingSubmissionTutorSafe;
    if (tutor?.properties) delete tutor.properties.aiConsent;
  }
  for (const id of Object.keys(PHASE20_NEW_FUNCTIONS)) {
    s.catalogue.functions = s.catalogue.functions.filter(fn => fn.id !== id);
    for (const role of s.catalogue.roles) role.functionIds = role.functionIds.filter(fn => fn !== id);
  }
  s.catalogue.roles = s.catalogue.roles.filter(role => role.id !== PHASE20_NEW_ROLE.id);
  return s;
}
