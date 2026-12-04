/*
 * lms-phase-17 (v2.0 Phase 17). Two approved records:
 * - docs/contract-gaps/lms-phase-17-tutor-workspace.md (roadmap decision 3, Phase 17 part), items 1 to 5;
 * - docs/contract-gaps/lms-phase-17-amend-published-mark.md (roadmap decision 4), item A: option (a), storage A1.
 * Each item activates only when one of its surfaces is installed, then requires all of them and its record's single
 * `Operator approval:` line. Nothing outside these deltas may change.
 */
export const PHASE17_RECORD = 'docs/contract-gaps/lms-phase-17-tutor-workspace.md';
export const PHASE17_AMEND_RECORD = 'docs/contract-gaps/lms-phase-17-amend-published-mark.md';
const ID = { type: 'string', pattern: '^[a-z0-9]{24}$' };
const ref = name => ({ $ref: `#/components/schemas/${name}` });
const clone = value => JSON.parse(JSON.stringify(value));
const NULLABLE_DATE = { type: ['string', 'null'], format: 'date-time' };
const PAGE = { page: { type: 'integer', minimum: 1, default: 1 }, pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 25 } };
const PAGINATION = { type: 'object', additionalProperties: false, required: ['pagination'], properties: { pagination: {
  type: 'object', additionalProperties: false, required: ['page', 'pageSize', 'pageCount', 'total'], properties: {
    page: { type: 'integer', minimum: 1 }, pageSize: { type: 'integer', minimum: 1, maximum: 100 },
    pageCount: { type: 'integer', minimum: 0 }, total: { type: 'integer', minimum: 0 } } } } };
const ERRORS = [400, 401, 403, 404, 409, 429, 503];
const NAMED = { type: 'object', additionalProperties: false, required: ['documentId', 'name'], properties: { documentId: ID, name: { type: 'string' } } };

/* Item 1: gradebook columns and cells (also reused by item 2). */
export const GRADEBOOK_COLUMN = { type: 'object', additionalProperties: false,
  required: ['columnId', 'kind', 'title', 'moduleId', 'dueAt', 'maxPoints'], properties: {
    columnId: ID, kind: { type: 'string', enum: ['WRITING_HOMEWORK', 'ONLINE_TEST', 'OFFLINE_TEST'] }, title: { type: 'string' },
    moduleId: ID, dueAt: NULLABLE_DATE, maxPoints: { type: ['integer', 'null'], minimum: 0 } } };
export const GRADEBOOK_CELL = { oneOf: [
  { type: 'object', additionalProperties: false, required: ['columnId', 'state'], properties: { columnId: ID,
    state: { type: 'string', enum: ['NOT_SUBMITTED', 'NOT_STARTED', 'IN_PROGRESS', 'MISSED', 'OFFLINE'] } } },
  { type: 'object', additionalProperties: false, required: ['columnId', 'state', 'submissionId', 'submittedAt'], properties: { columnId: ID,
    state: { type: 'string', enum: ['TO_MARK', 'READY_TO_PUBLISH'] }, submissionId: ID, submittedAt: NULLABLE_DATE } },
  { type: 'object', additionalProperties: false, required: ['columnId', 'state', 'submissionId', 'finalScore', 'releasedAt'], properties: { columnId: ID,
    state: { const: 'PUBLISHED' }, submissionId: ID, finalScore: { type: ['integer', 'null'], minimum: 0 }, releasedAt: NULLABLE_DATE } },
  { type: 'object', additionalProperties: false, required: ['columnId', 'state', 'score', 'submittedAt'], properties: { columnId: ID,
    state: { const: 'SUBMITTED' }, score: { type: ['number', 'null'], minimum: 0, maximum: 100 }, submittedAt: NULLABLE_DATE } },
] };
export const GRADEBOOK_RESPONSE = { type: 'object', additionalProperties: false, required: ['data', 'meta'], properties: {
  data: { type: 'object', additionalProperties: false, required: ['class', 'columns', 'rows'], properties: {
    class: clone(NAMED), columns: { type: 'array', items: ref('LmsGradebookColumn') },
    rows: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['student', 'cells'], properties: {
      student: ref('LmsPersonSafe'), cells: { type: 'array', items: ref('LmsGradebookCell') } } } } } },
  meta: PAGINATION } };
export const GRADEBOOK = {
  row: 'tutor-gradebook', method: 'GET', path: '/api/v1/lms/classes/{classId}/gradebook', specPath: '/v1/lms/classes/{classId}/gradebook',
  operationId: 'lms/get-class-gradebook', handler: 'tutor.getClassGradebook', functionAPI: 'functionApi.classes.getClassGradebook',
  functionId: 'function.classes.gradebook', role: ['Tutor'], ownerPlan: '17-03',
  routeFiles: ['apps/backend/src/api/lms-class/routes/tutor.ts'], controllerFile: 'apps/backend/src/api/lms-class/controllers/tutor.ts',
  parameters: { classId: ID },
  query: { type: 'object', additionalProperties: false, properties: { ...clone(PAGE), columnId: ID } },
  request: null, scope: { resource: 'class', kind: 'aggregate', tutor: 'tutored-class' }, projection: 'tutor-gradebook',
  response: { name: 'LmsGetClassGradebookResponse' }, errors: ERRORS,
  description: 'Class roster and gradebook for a Tutor of the class (lms-phase-17-tutor-workspace item 1): the class homework and MODULE test columns in module order, and current Students ordered by display name then documentId, one state per cell. Drafts read NOT_SUBMITTED; no submission text, answers or attempt identifiers.',
};

/* Item 2: the Tutor Student page. */
export const TUTORED_STUDENT_RESPONSE = { type: 'object', additionalProperties: false, required: ['data'], properties: {
  data: { type: 'object', additionalProperties: false, required: ['student', 'classes', 'testResults'], properties: {
    student: ref('LmsPersonSafe'),
    classes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['class', 'columns', 'cells'], properties: {
      class: { type: 'object', additionalProperties: false, required: ['documentId', 'name', 'subjectLevel'], properties: {
        documentId: ID, name: { type: 'string' }, subjectLevel: { anyOf: [ref('LmsSubjectLevelSafe'), { type: 'null' }] } } },
      columns: { type: 'array', items: ref('LmsGradebookColumn') }, cells: { type: 'array', items: ref('LmsGradebookCell') } } } },
    testResults: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['subjectLevel', 'results'], properties: {
      subjectLevel: { anyOf: [ref('LmsSubjectLevelSafe'), { type: 'null' }] },
      results: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['testId', 'title', 'score', 'submittedAt'], properties: {
        testId: ID, title: { type: 'string' }, score: { type: ['number', 'null'], minimum: 0, maximum: 100 }, submittedAt: NULLABLE_DATE } } } } } } } } } };
export const TUTORED_STUDENT = {
  row: 'tutor-student', method: 'GET', path: '/api/v1/lms/tutor/students/{studentId}', specPath: '/v1/lms/tutor/students/{studentId}',
  operationId: 'lms/get-tutored-student', handler: 'tutor.getTutoredStudent', functionAPI: 'functionApi.classes.getTutoredStudent',
  functionId: 'function.classes.gradebook', role: ['Tutor'], ownerPlan: '17-04',
  routeFiles: ['apps/backend/src/api/lms-class/routes/tutor.ts'], controllerFile: 'apps/backend/src/api/lms-class/controllers/tutor.ts',
  parameters: { studentId: ID }, query: { type: 'object', additionalProperties: false, properties: { classId: ID } },
  request: null, scope: { resource: 'class', kind: 'aggregate', tutor: 'tutored-student' }, projection: 'tutor-student',
  response: { name: 'LmsGetTutoredStudentResponse' }, errors: [400, 401, 403, 404, 409, 422, 429, 503],
  description: 'One Student across the classes they share with the calling Tutor (lms-phase-17-tutor-workspace item 2): each shared class with its columns and this Student\'s cells, and submitted MODULE test results per subject-level in submitted order. No other class, practice, mastery, profile, enrolment or family data. 422 above 500 cells.',
};

/* Item 3: queue sort and filters; class on Tutor rows. */
export const QUEUE_VALUES = ['awaiting-marking', 'to-mark', 'ready-to-publish', 'published'];
export const QUEUE_SORT = { type: 'string', enum: ['submitted-asc', 'submitted-desc', 'due-asc', 'due-desc'] };
export const QUEUE_QUERY = { homeworkId: ID, studentId: ID, sort: QUEUE_SORT };
export const QUEUE_SCOPE = {
  'to-mark': 'Explicit LMS Tutor only; fresh tutored classes, SUBMITTED, unreleased, no saved marking, excluding own submissions before count and page.',
  'ready-to-publish': 'Explicit LMS Tutor only; fresh tutored classes, SUBMITTED, unreleased, saved marking, excluding own submissions before count and page.',
  published: 'Explicit LMS Tutor only; fresh tutored classes, SUBMITTED, published with releasedAt, excluding own submissions before count and page.',
};
export const QUEUE_FILTER_SCOPE = 'Explicit LMS Tutor only. homeworkId and studentId must lie in the caller\'s tutored classes (and in classId when given), else 404; sort orders by submittedAt or the homework dueDate with documentId ties, and its absence keeps documentId ascending.';
export const QUEUE_DESCRIPTION = 'Own or linked-class records; owner-first projection. Without queue, the Student/Tutor union and default list behavior are unchanged. queue requires an admitted explicit LMS Tutor grant and fresh tutored-class membership: awaiting-marking is SUBMITTED unreleased non-own work; to-mark and ready-to-publish split it on saved marking; published is SUBMITTED released non-own work. Unreleased means published is false or null, or releasedAt is null. homeworkId, studentId and sort are Tutor-only narrowing and ordering (lms-phase-17-tutor-workspace item 3); a Student caller is refused. Tutor rows carry their class. Collections use scoped pagination; unlinked class filters return an empty page.';
const TUTOR_LIST_ROW = schemas => {
  const row = clone(schemas.LmsWritingSubmissionTutorSafe);
  row.properties.lmsClass = clone(NAMED);
  row.required = [...(row.required ?? []), 'lmsClass'];
  return row;
};
const withTutorRows = schema => {
  const next = clone(schema);
  next.properties.data.items.anyOf = next.properties.data.items.anyOf.map(entry =>
    entry.$ref === '#/components/schemas/LmsWritingSubmissionTutorSafe' ? ref('LmsWritingSubmissionTutorListRow') : entry);
  return next;
};
const withQueueInput = row => ({ ...row,
  scope: { ...row.scope, queue: { ...row.scope.queue, ...clone(QUEUE_SCOPE) }, filters: QUEUE_FILTER_SCOPE },
  query: { ...row.query, properties: { ...row.query.properties, queue: { type: 'string', enum: [...QUEUE_VALUES] }, ...clone(QUEUE_QUERY) } } });
const withQueuePath = methods => {
  const get = clone(methods.get);
  get.description = QUEUE_DESCRIPTION;
  get['x-lms-scope'] = { ...get['x-lms-scope'], queue: { ...get['x-lms-scope'].queue, ...clone(QUEUE_SCOPE) }, filters: QUEUE_FILTER_SCOPE };
  get.parameters = get.parameters.map(p => p.name === 'queue' ? { ...p, schema: { type: 'string', enum: [...QUEUE_VALUES] } } : p)
    .concat(Object.entries(QUEUE_QUERY).map(([name, schema]) => ({ name, in: 'query', required: false, schema: clone(schema) })));
  return { ...methods, get };
};

/* Item 4: test insights. */
export const INSIGHTS_RESPONSE = { type: 'object', additionalProperties: false, required: ['data'], properties: {
  data: { type: 'object', additionalProperties: false, required: ['test', 'summary', 'distribution', 'students', 'questions'], properties: {
    test: { type: 'object', additionalProperties: false, required: ['documentId', 'title', 'class', 'questionCount', 'maxPoints'], properties: {
      documentId: ID, title: { type: 'string' }, class: clone(NAMED), questionCount: { type: 'integer', minimum: 0 },
      maxPoints: { type: ['number', 'null'], minimum: 0 } } },
    summary: { type: 'object', additionalProperties: false, required: ['submitted', 'notSubmitted', 'meanScore', 'medianScore'], properties: {
      submitted: { type: 'integer', minimum: 0 }, notSubmitted: { type: 'integer', minimum: 0 },
      meanScore: { type: ['number', 'null'], minimum: 0, maximum: 100 }, medianScore: { type: ['number', 'null'], minimum: 0, maximum: 100 } } },
    distribution: { type: 'array', minItems: 10, maxItems: 10, items: { type: 'object', additionalProperties: false, required: ['from', 'to', 'count'], properties: {
      from: { type: 'integer', minimum: 0, maximum: 90 }, to: { type: 'integer', minimum: 10, maximum: 100 }, count: { type: 'integer', minimum: 0 } } } },
    students: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['student', 'state', 'score', 'submittedAt'], properties: {
      student: ref('LmsPersonSafe'), state: { type: 'string', enum: ['NOT_STARTED', 'IN_PROGRESS', 'MISSED', 'SUBMITTED'] },
      score: { type: ['number', 'null'], minimum: 0, maximum: 100 }, submittedAt: NULLABLE_DATE } } },
    questions: { type: 'array', items: { type: 'object', additionalProperties: false,
      required: ['questionId', 'order', 'stem', 'knowledgePoints', 'correct', 'incorrect', 'unanswered'], properties: {
        questionId: ID, order: { type: 'integer', minimum: 1 }, stem: { type: 'string', maxLength: 200 },
        knowledgePoints: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'code'], properties: {
          title: { type: 'string' }, code: { type: ['string', 'null'] } } } },
        correct: { type: 'integer', minimum: 0 }, incorrect: { type: 'integer', minimum: 0 }, unanswered: { type: 'integer', minimum: 0 } } } } } } } };
export const INSIGHTS = {
  row: 'tutor-test-insights', method: 'GET', path: '/api/v1/lms/online_tests/{testId}/insights', specPath: '/v1/lms/online_tests/{testId}/insights',
  operationId: 'lms/get-test-insights', handler: 'attempts.getTestInsights', functionAPI: 'functionApi.tests.getTestInsights',
  functionId: 'function.tests.tutor_insights', role: ['Tutor'], ownerPlan: '17-05',
  routeFiles: ['apps/backend/src/api/lms-online-test/routes/attempts.ts'], controllerFile: 'apps/backend/src/api/lms-online-test/controllers/attempts.ts',
  parameters: { testId: ID }, query: { type: 'object', additionalProperties: false, properties: { classId: ID } },
  request: null, scope: { resource: 'online-test', kind: 'aggregate', tutor: 'tutored-module-test' }, projection: 'tutor-test-insights',
  response: { name: 'LmsGetTestInsightsResponse' }, errors: [400, 401, 403, 404, 409, 422, 429, 503],
  description: 'Named insights for a MODULE test in one of the calling Tutor\'s classes (lms-phase-17-tutor-workspace item 4): title and class, submitted and not-submitted counts, mean and median, ten percentage bins, per-Student state and score lowest first, and per-question correct, incorrect and unanswered counts with a 200-character plain-text stem. Counts only; no answers or answer keys. 422 when the test sits in several of the caller\'s classes and classId is absent.',
};

/* Item 5: Tutor branches on the homework reads, granted through their own Tutor function. */
export const HOMEWORK_TUTOR = { 'lms/list-writing-homeworks': 'tutor-homeworks', 'lms/get-writing-homework': 'tutor-homework' };
export const HOMEWORK_PATHS = { 'lms/list-writing-homeworks': '/v1/lms/writing_homeworks', 'lms/get-writing-homework': '/v1/lms/writing_homeworks/{homeworkId}' };
export const HOMEWORK_GRANTS = [
  { id: 'functionApi.homework.tutorListWritingHomeworks', name: 'List Writing Homeworks (Tutor)', url: 'GET:/api/v1/lms/writing_homeworks', functionId: 'function.homework.tutor_read' },
  { id: 'functionApi.homework.tutorGetWritingHomework', name: 'Get Writing Homework (Tutor)', url: 'GET:/api/v1/lms/writing_homeworks/{homeworkId}', functionId: 'function.homework.tutor_read' },
];
const withTutorHomework = operationId => row => ({ ...row, role: ['Student', 'Tutor'], scope: { ...row.scope, tutor: HOMEWORK_TUTOR[operationId] } });
const withTutorHomeworkPath = operationId => methods => ({ ...methods, get: { ...clone(methods.get),
  'x-lms-scope': { ...methods.get['x-lms-scope'], tutor: HOMEWORK_TUTOR[operationId] } } });

/* Item A: amending a published mark, with the stored version (A1). */
export const VERSION_FIELDS = { markVersion: { type: ['integer', 'null'], minimum: 1 }, amendedAt: NULLABLE_DATE, amendmentNote: { type: ['string', 'null'] } };
const withVersion = schema => ({ ...clone(schema), properties: { ...clone(schema.properties), ...clone(VERSION_FIELDS) } });
export const AMEND_REQUEST = schemas => {
  const marking = clone(schemas.LmsUpdateWritingMarkingRequest.properties.data.properties);
  return { type: 'object', additionalProperties: false, required: ['data'], properties: { data: { type: 'object', additionalProperties: false,
    required: ['expectedUpdatedAt', 'tutorFeedback', 'tutorCorrection', 'tutorRubric', 'finalScore', 'amendmentNote'],
    properties: { ...marking, finalScore: { type: 'integer', minimum: 0 }, amendmentNote: { type: 'string', minLength: 1, maxLength: 500 } } } } };
};
export const AMEND = {
  row: 'amend-writing-mark', method: 'POST', path: '/api/v1/lms/writing_submissions/{submissionId}/amend',
  specPath: '/v1/lms/writing_submissions/{submissionId}/amend', operationId: 'lms/amend-writing-mark',
  handler: 'tutor-writing.amendWritingMark', functionAPI: 'functionApi.marking.amendWritingMark', functionId: 'function.marking.publish_api',
  role: ['Tutor'], ownerPlan: '17-06',
  routeFiles: ['apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts'],
  controllerFile: 'apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts',
  parameters: { submissionId: ID }, query: { type: 'object', additionalProperties: false, properties: {} },
  request: { name: 'LmsAmendWritingMarkRequest' }, scope: { resource: 'writing-submission', kind: 'action', tutor: 'tutor-submission' },
  projection: 'writing-submission', response: { name: 'LmsAmendWritingMarkResponse' }, errors: ERRORS,
  description: 'Replace a published writing mark in one Tutor transition (lms-phase-17-amend-published-mark, option (a)): the complete new marking validated as publish validates it, a required note, and the expected revision. The mark stays published, markVersion increases and an AMENDED audit event keeps the previous values. Refused on unpublished work and on identical values.',
};

export const PHASE17_ITEMS = {
  1: { record: 'workspace', operation: GRADEBOOK, grantFunction: 'function.classes.gradebook',
    added: { LmsGradebookColumn: () => clone(GRADEBOOK_COLUMN), LmsGradebookCell: () => clone(GRADEBOOK_CELL), LmsGetClassGradebookResponse: () => clone(GRADEBOOK_RESPONSE) },
    markers: s => [Boolean(s.spec.components.schemas.LmsGradebookCell), Boolean(s.schemas.LmsGradebookCell)] },
  2: { record: 'workspace', operation: TUTORED_STUDENT, grantFunction: 'function.classes.gradebook', requires: [1],
    added: { LmsGetTutoredStudentResponse: () => clone(TUTORED_STUDENT_RESPONSE) }, markers: () => [] },
  3: { record: 'workspace', operations: ['lms/list-writing-submissions'],
    schemas: { LmsListWritingSubmissionsResponse: withTutorRows }, added: { LmsWritingSubmissionTutorListRow: TUTOR_LIST_ROW },
    inputs: { 'lms/list-writing-submissions': withQueueInput }, specPaths: { '/v1/lms/writing_submissions': withQueuePath },
    markers: s => [
      Boolean(s.spec.components.schemas.LmsWritingSubmissionTutorListRow), Boolean(s.schemas.LmsWritingSubmissionTutorListRow),
      Boolean(s.inputs['lms/list-writing-submissions']?.query?.properties?.sort),
      Boolean(s.spec.paths['/v1/lms/writing_submissions']?.get?.parameters?.some(p => p?.name === 'sort'))] },
  4: { record: 'workspace', operation: INSIGHTS, added: { LmsGetTestInsightsResponse: () => clone(INSIGHTS_RESPONSE) }, markers: () => [] },
  5: { record: 'workspace', grants: HOMEWORK_GRANTS, matrix: true,
    inputs: Object.fromEntries(Object.keys(HOMEWORK_TUTOR).map(id => [id, withTutorHomework(id)])),
    specPaths: Object.fromEntries(Object.entries(HOMEWORK_PATHS).map(([id, path]) => [path, withTutorHomeworkPath(id)])),
    markers: s => [
      ...Object.values(HOMEWORK_PATHS).map(path => Boolean(s.spec.paths[path]?.get?.['x-lms-scope']?.tutor)),
      ...HOMEWORK_GRANTS.map(grant => s.catalogue.functionApis.some(api => api.id === grant.id)),
      s.catalogue.functions.some(fn => fn.id === 'function.homework.tutor_read')] },
  A: { record: 'amend', operation: AMEND,
    schemas: { LmsWritingSubmissionReleasedSafe: withVersion, LmsWritingSubmissionTutorSafe: withVersion },
    added: { LmsAmendWritingMarkRequest: AMEND_REQUEST, LmsAmendWritingMarkResponse: schemas => clone(schemas.LmsPublishWritingMarkResponse) },
    markers: s => [
      'markVersion' in (s.spec.components.schemas.LmsWritingSubmissionReleasedSafe?.properties ?? {}),
      'markVersion' in (s.schemas.LmsWritingSubmissionReleasedSafe?.properties ?? {}),
      Boolean(s.spec.components.schemas.LmsAmendWritingMarkRequest), Boolean(s.schemas.LmsAmendWritingMarkRequest)] },
};
// A first: item 3's Tutor list row clones the Tutor projection after the released version joins it.
const ORDER = ['A', '3', '5', '1', '2', '4'];
export const PHASE17_NEW_FUNCTIONS = {
  'function.classes.gradebook': { name: 'Class gradebook', menuPath: 'Classes:Gradebook', items: ['1', '2'] },
  'function.homework.tutor_read': { name: 'Tutor homework', items: ['5'] },
};
const APPROVAL = {
  workspace: /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — as written$/,
  amend: /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — option \(a\), A1, note required$/,
};
const RECORD_TEXT = {
  workspace: ['`lms/get-class-gradebook`', '`lms/get-tutored-student`', '`lms/list-writing-submissions`', '`lms/get-test-insights`',
    'GET /api/v1/lms/classes/{classId}/gradebook', 'GET /api/v1/lms/tutor/students/{studentId}', '`function.homework.tutor_read`', '`function.classes.gradebook`'],
  amend: ['`lms/amend-writing-mark`', 'POST /api/v1/lms/writing_submissions/{submissionId}/amend', '`markVersion`', '`amendedAt`', '`amendmentNote`'],
};

/** The surfaces a new operation installs; the checker requires all or none. */
export function phase17OperationSurfaces(snapshot, row) {
  const key = `${row.method}:${row.path}`;
  return [
    Object.values(snapshot.routes).flat().some(route => route.method === row.method
      && route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}') === row.specPath),
    snapshot.spec.paths[row.specPath]?.[row.method.toLowerCase()],
    snapshot.spec.components.schemas[row.response.name], snapshot.schemas[row.response.name], snapshot.inputs[row.operationId],
    snapshot.catalogue.functionApis.some(api => api.id === row.functionAPI || api.url === key && api.functionId === row.functionId),
    snapshot.inventory.lms.served.some(entry => entry.catalogueUrl === key),
    snapshot.registry.includes(`"${key}"`),
  ];
}

/** Validates each record's approval once; returns the active item keys in composition order. */
export function phase17Items(snapshot, need) {
  const active = [];
  for (const item of ORDER) {
    const definition = PHASE17_ITEMS[item];
    const markers = definition.markers(snapshot);
    if (definition.operation) markers.push(...phase17OperationSurfaces(snapshot, definition.operation).map(Boolean));
    if (!markers.some(Boolean)) continue;
    need(markers.every(Boolean), `Partial Phase 17 item ${item} activation`);
    active.push(item);
  }
  for (const item of active) for (const required of PHASE17_ITEMS[item].requires ?? []) need(active.includes(String(required)), `Phase 17 item ${item} needs item ${required}`);
  for (const record of ['workspace', 'amend']) {
    if (!active.some(item => PHASE17_ITEMS[item].record === record)) continue;
    const text = record === 'workspace' ? snapshot.phase17Approval : snapshot.phase17AmendApproval;
    const lines = typeof text === 'string' ? text.split('\n').filter(line => line.startsWith('Operator approval:')) : [];
    need(lines.length === 1 && APPROVAL[record].test(lines[0]), `Phase 17 ${record} approval missing or malformed`);
    for (const value of RECORD_TEXT[record]) need(text.includes(value), `Phase 17 ${record} record drift: ${value}`);
  }
  return active;
}

/** Applies the active items to the composed ledger rows; returns the rows plus the new operations. */
export function phase17Operations(active, operations) {
  const items = active.map(item => PHASE17_ITEMS[item]);
  const rows = operations.map(row => items.reduce((next, item) => item.inputs?.[next.operationId] ? item.inputs[next.operationId](next) : next, row));
  return [...rows, ...items.filter(item => item.operation).map(item => clone(item.operation))];
}
export function phase17Compose(active, { operations, schemas }) {
  const items = active.map(item => PHASE17_ITEMS[item]);
  const next = { ...schemas };
  for (const item of items) {
    for (const [name, compose] of Object.entries(item.schemas ?? {})) next[name] = compose(next[name], next);
    for (const [name, build] of Object.entries(item.added ?? {})) next[name] = build(next);
  }
  const rows = phase17Operations(active, operations).map(row => row.request && !row.request.schema && next[row.request.name]
    ? { ...row, request: { ...row.request, schema: clone(next[row.request.name]) } } : row);
  return { operations: rows, schemas: next };
}
/**
 * The authorization-matrix view: existing ledger rows composed only by items whose change reaches the matrix (item 5's
 * Tutor homework scope; item 3's queue is a query mode, as the v1.0 queue was), plus the new rows.
 */
export function phase17MatrixOperations(active, operations) {
  const items = active.map(item => PHASE17_ITEMS[item]);
  const rows = operations.map(row => items.filter(item => item.matrix).reduce((next, item) => item.inputs?.[next.operationId] ? item.inputs[next.operationId](next) : next, row));
  return [...rows, ...items.filter(item => item.operation).map(item => clone(item.operation))];
}
/** The composed form of an existing baseline schema or spec path. */
export function phase17Baseline(active, name, definition, schemas) {
  return active.reduce((value, item) => PHASE17_ITEMS[item].schemas?.[name] ? PHASE17_ITEMS[item].schemas[name](value, schemas) : value, definition);
}
export function phase17SpecPath(active, path, methods) {
  return active.reduce((value, item) => PHASE17_ITEMS[item].specPaths?.[path] ? PHASE17_ITEMS[item].specPaths[path](value) : value, methods);
}
/** FunctionAPIs an active item adds for operations that already exist. */
export function phase17Grants(active) {
  return active.flatMap(item => PHASE17_ITEMS[item].grants ?? []);
}
/** The Phase 17 Tutor-only rows, for catalogue, inventory and descriptor checks. */
export function phase17NewRows(active) {
  return active.map(item => PHASE17_ITEMS[item].operation).filter(Boolean).map(clone);
}

/**
 * The exact inverse of every installed Phase 17 surface, for fixtures that need the pre-Phase-17 repository state.
 * `queue` is the checker's QUEUE_ADDITION (the approved v1.0 queue the item 3 composition builds on). Mutates and
 * returns the snapshot.
 */
export function withoutPhase17(s, queue) {
  const unrequire = (schema, names) => {
    const required = (schema.required ?? []).filter(name => !names.includes(name));
    if (required.length) schema.required = required; else delete schema.required;
  };
  const dropOperation = row => {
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
    s.catalogue.functionApis = s.catalogue.functionApis.filter(api => api.id !== row.functionAPI);
    for (const fn of s.catalogue.functions) fn.functionApiIds = fn.functionApiIds.filter(id => id !== row.functionAPI);
    s.inventory.lms.served = s.inventory.lms.served.filter(entry => entry.catalogueUrl !== key);
    s.registry = s.registry.split('\n').filter(line => !line.includes(`"${key}"`)).join('\n');
    if (typeof s.matrixSource === 'string') s.matrixSource = s.matrixSource.split('\n').filter(line => !line.includes(`"row": "${row.row}"`)).join('\n');
  };
  for (const item of [...ORDER].reverse()) {
    const definition = PHASE17_ITEMS[item];
    if (definition.operation) dropOperation(definition.operation);
    for (const name of Object.keys(definition.added ?? {})) { delete s.spec.components.schemas[name]; delete s.schemas[name]; }
    for (const grant of definition.grants ?? []) {
      s.catalogue.functionApis = s.catalogue.functionApis.filter(api => api.id !== grant.id);
      for (const fn of s.catalogue.functions) fn.functionApiIds = fn.functionApiIds.filter(id => id !== grant.id);
    }
  }
  for (const id of Object.keys(PHASE17_NEW_FUNCTIONS)) {
    s.catalogue.functions = s.catalogue.functions.filter(fn => fn.id !== id);
    for (const role of s.catalogue.roles) role.functionIds = role.functionIds.filter(fn => fn !== id);
  }
  for (const schemas of [s.spec.components.schemas, s.schemas]) {
    const items = schemas.LmsListWritingSubmissionsResponse?.properties?.data?.items;
    if (items?.anyOf) items.anyOf = items.anyOf.map(entry => entry.$ref === '#/components/schemas/LmsWritingSubmissionTutorListRow'
      ? ref('LmsWritingSubmissionTutorSafe') : entry);
    for (const name of ['LmsWritingSubmissionReleasedSafe', 'LmsWritingSubmissionTutorSafe']) {
      if (!schemas[name]?.properties) continue;
      for (const field of Object.keys(VERSION_FIELDS)) delete schemas[name].properties[field];
      unrequire(schemas[name], Object.keys(VERSION_FIELDS));
    }
  }
  const input = s.inputs['lms/list-writing-submissions'];
  if (input?.query?.properties?.queue) {
    input.query.properties.queue = clone(queue.property);
    for (const name of Object.keys(QUEUE_QUERY)) delete input.query.properties[name];
  }
  const list = s.spec.paths['/v1/lms/writing_submissions']?.get;
  if (list?.['x-lms-scope']?.queue) {
    list.description = queue.description;
    list['x-lms-scope'].queue = clone(queue.scope);
    delete list['x-lms-scope'].filters;
    list.parameters = list.parameters.filter(p => !(p.in === 'query' && p.name in QUEUE_QUERY))
      .map(p => p.name === 'queue' ? { ...p, schema: clone(queue.property) } : p);
  }
  for (const path of Object.values(HOMEWORK_PATHS)) if (s.spec.paths[path]?.get?.['x-lms-scope']) delete s.spec.paths[path].get['x-lms-scope'].tutor;
  if (typeof s.matrixSource === 'string') for (const scope of Object.values(HOMEWORK_TUTOR)) s.matrixSource = s.matrixSource.replaceAll(`, "tutor": "${scope}"}`, '}');
  return s;
}
