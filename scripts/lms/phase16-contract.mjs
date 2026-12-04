/*
 * lms-phase-16-student-clarity (v2.0 Phase 16, roadmap decision 3): six approved items, active only with the record's
 * single `Operator approval:` line. Items 3 and 6 change behaviour only. Items 1, 2, 4 and 5 compose response, request,
 * query and (item 2) one new operation onto the frozen ledgers. Each item activates on its own; an item whose surfaces
 * are only partly present fails, and nothing outside these deltas may change.
 */
export const PHASE16_RECORD = 'docs/contract-gaps/lms-phase-16-student-clarity.md';
const ID = { type: 'string', pattern: '^[a-z0-9]{24}$' };
const ref = name => ({ $ref: `#/components/schemas/${name}` });
const clone = value => JSON.parse(JSON.stringify(value));
const PAGINATION = { type: 'object', additionalProperties: false, required: ['pagination'], properties: { pagination: {
  type: 'object', additionalProperties: false, required: ['page', 'pageSize', 'pageCount', 'total'], properties: {
    page: { type: 'integer', minimum: 1 }, pageSize: { type: 'integer', minimum: 1, maximum: 100 },
    pageCount: { type: 'integer', minimum: 0 }, total: { type: 'integer', minimum: 0 } } } } };

/* Item 1: the caller's own attempt state on each test-list row. */
export const OWN_TEST_STATE = { oneOf: [
  { type: 'object', additionalProperties: false, required: ['state'], properties: { state: { enum: ['NOT_STARTED', 'MISSED'] } } },
  { type: 'object', additionalProperties: false, required: ['state', 'attemptId'], properties: { state: { const: 'IN_PROGRESS' }, attemptId: ID } },
  { type: 'object', additionalProperties: false, required: ['state', 'attemptId', 'score', 'submittedAt'], properties: {
    state: { const: 'SUBMITTED' }, attemptId: ID, score: { type: ['number', 'null'], minimum: 0, maximum: 100 },
    submittedAt: { type: ['string', 'null'], format: 'date-time' } } },
] };
const withOwnAttempt = schema => {
  const next = clone(schema);
  const items = next.properties.data.items;
  items.properties.ownAttempt = ref('LmsOwnTestState');
  items.required = [...(items.required ?? []), 'ownAttempt'];
  return next;
};

/* Item 2: topic catalogue (new operation), explicit bank selection and practice narrowing. */
export const PRACTICE_TOPICS = {
  row: 'practice-topics', method: 'GET', path: '/api/v1/lms/practice/{subjectId}/topics',
  specPath: '/v1/lms/practice/{subjectId}/topics', operationId: 'lms/list-practice-topics',
  handler: 'practice.listPracticeTopics', functionAPI: 'functionApi.practice.listPracticeTopics',
  functionId: 'function.practice.practice', role: ['Student'], ownerPlan: '16-02',
  routeFiles: ['apps/backend/src/api/lms-question-set/routes/practice.ts'],
  controllerFile: 'apps/backend/src/api/lms-question-set/controllers/practice.ts',
  parameters: { subjectId: ID },
  query: { type: 'object', additionalProperties: false, properties: { levelId: ID,
    page: { type: 'integer', minimum: 1, default: 1 }, pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 25 } } },
  request: null,
  scope: { resource: 'question-set', kind: 'collection', student: 'enrolled-practice-topics' },
  projection: 'practice-topic', response: { name: 'LmsListPracticeTopicsResponse' },
  errors: [400, 401, 403, 429, 503],
  description: 'Enrolled subject-level topics with the count of eligible closed MODULE bank questions (lms-phase-16-student-clarity item 2). Ordered by title then documentId before pagination; no question, answer key or history.',
};
export const PRACTICE_TOPICS_RESPONSE = { type: 'object', additionalProperties: false, required: ['data', 'meta'], properties: {
  data: { type: 'array', items: { type: 'object', additionalProperties: false,
    required: ['knowledgePointId', 'title', 'code', 'subjectLevel', 'questionCount'], properties: {
      knowledgePointId: ID, title: { type: 'string' }, code: { type: ['string', 'null'] },
      subjectLevel: ref('LmsSubjectLevelSafe'), questionCount: { type: 'integer', minimum: 0 } } } },
  meta: PAGINATION } };
export const PRACTICE_QUERY = { knowledgePointId: ID, levelId: ID, review: { type: 'string', enum: ['due', 'all'], default: 'due' } };
export const MATERIALIZE_DATA = { oneOf: [
  { type: 'object', additionalProperties: false, required: ['attemptId'], properties: { attemptId: ID } },
  { type: 'object', additionalProperties: false, required: ['subjectLevelId'], properties: { subjectLevelId: ID, knowledgePointId: ID } },
] };
const withMaterializeSelection = schema => ({ ...clone(schema), properties: { ...clone(schema.properties), data: clone(MATERIALIZE_DATA) } });

/* Item 4: named test points. */
export const TREND_TEST = { type: 'object', additionalProperties: false, required: ['documentId', 'title'],
  properties: { documentId: ID, title: { type: 'string' } } };
const withNamedPoints = schema => {
  const next = clone(schema);
  const items = next.properties.data.items;
  items.properties.test = clone(TREND_TEST);
  items.properties.subjectLevel = ref('LmsSubjectLevelSafe');
  items.required = [...(items.required ?? []), 'test', 'subjectLevel'];
  return next;
};

/* Item 5: a self-contained result and the validated submission origin. */
export const SUBMISSION_ORIGIN = { type: 'string', enum: ['EXPLICIT', 'TIMER_EXPIRED', 'UNKNOWN'] };
export const SUBMIT_ORIGIN = { type: 'string', enum: ['EXPLICIT', 'TIMER_EXPIRED'], default: 'EXPLICIT' };
const resultDefinition = schemas => ({ ...clone(schemas.LmsOnlineTestSafe), required: ['documentId', 'title', 'questions'] });
const withResult = (schema, schemas) => {
  const data = clone(schemas.LmsOnlineTestAttemptSubmittedSafe);
  data.properties.definition = ref('LmsOnlineTestResultDefinition');
  data.properties.subjectLevel = ref('LmsSubjectLevelSafe');
  data.properties.submissionOrigin = clone(SUBMISSION_ORIGIN);
  data.required = [...(data.required ?? []), 'definition', 'subjectLevel', 'submissionOrigin'];
  return { ...clone(schema), properties: { ...clone(schema.properties), data } };
};
const withSubmitOrigin = schema => {
  const next = clone(schema);
  next.properties.data.properties.submissionOrigin = clone(SUBMIT_ORIGIN);
  return next;
};

/**
 * Each item: `schemas` compose existing schemas, `added` are new schema names, `inputs` compose ledger rows by
 * operationId, `specPaths` compose existing spec path objects, `operation` is a new ledger row, and `active` reads
 * whether any of the item's surfaces is installed in one of the three places it lives.
 */
export const PHASE16_ITEMS = {
  1: { operations: ['lms/list-online-tests'],
    schemas: { LmsListOnlineTestsResponse: withOwnAttempt }, added: { LmsOwnTestState: () => clone(OWN_TEST_STATE) },
    markers: s => [
      'ownAttempt' in (s.spec.components.schemas.LmsListOnlineTestsResponse?.properties?.data?.items?.properties ?? {}),
      'ownAttempt' in (s.schemas.LmsListOnlineTestsResponse?.properties?.data?.items?.properties ?? {}),
      Boolean(s.spec.components.schemas.LmsOwnTestState), Boolean(s.schemas.LmsOwnTestState)] },
  2: { operations: ['lms/list-practice-topics', 'lms/materialize-question-set', 'lms/get-practice'],
    schemas: { LmsMaterializeQuestionSetRequest: withMaterializeSelection },
    added: { [PRACTICE_TOPICS.response.name]: () => clone(PRACTICE_TOPICS_RESPONSE) },
    inputs: {
      'lms/get-practice': row => ({ ...row, query: { ...row.query, properties: { ...row.query.properties, ...clone(PRACTICE_QUERY) } } }),
      'lms/materialize-question-set': row => ({ ...row, request: { ...row.request, schema: withMaterializeSelection(row.request.schema) } }),
    },
    specPaths: { '/v1/lms/practice/{subjectId}': methods => ({ ...methods, get: { ...methods.get, parameters: [...methods.get.parameters,
      ...Object.entries(PRACTICE_QUERY).map(([name, schema]) => ({ name, in: 'query', required: false, schema: clone(schema) }))] } }) },
    operation: PRACTICE_TOPICS,
    markers: s => [
      Boolean(s.spec.components.schemas.LmsMaterializeQuestionSetRequest?.properties?.data?.oneOf),
      Boolean(s.schemas.LmsMaterializeQuestionSetRequest?.properties?.data?.oneOf),
      Boolean(s.inputs['lms/materialize-question-set']?.request?.schema?.properties?.data?.oneOf),
      Boolean(s.inputs['lms/get-practice']?.query?.properties?.review),
      Boolean(s.spec.paths['/v1/lms/practice/{subjectId}']?.get?.parameters?.some(p => p?.name === 'review'))] },
  4: { operations: ['lms/get-score-trend'], schemas: { LmsGetScoreTrendResponse: withNamedPoints },
    markers: s => [
      'test' in (s.spec.components.schemas.LmsGetScoreTrendResponse?.properties?.data?.items?.properties ?? {}),
      'test' in (s.schemas.LmsGetScoreTrendResponse?.properties?.data?.items?.properties ?? {})] },
  5: { operations: ['lms/get-online-test-result', 'lms/submit-online-test-attempt'],
    schemas: { LmsGetOnlineTestResultResponse: withResult, LmsSubmitOnlineTestAttemptRequest: withSubmitOrigin },
    added: { LmsOnlineTestResultDefinition: resultDefinition },
    inputs: { 'lms/submit-online-test-attempt': row => ({ ...row, request: { ...row.request, schema: withSubmitOrigin(row.request.schema) } }) },
    markers: s => [
      'submissionOrigin' in (s.spec.components.schemas.LmsGetOnlineTestResultResponse?.properties?.data?.properties ?? {}),
      'submissionOrigin' in (s.schemas.LmsGetOnlineTestResultResponse?.properties?.data?.properties ?? {}),
      'submissionOrigin' in (s.spec.components.schemas.LmsSubmitOnlineTestAttemptRequest?.properties?.data?.properties ?? {}),
      'submissionOrigin' in (s.inputs['lms/submit-online-test-attempt']?.request?.schema?.properties?.data?.properties ?? {}),
      Boolean(s.spec.components.schemas.LmsOnlineTestResultDefinition), Boolean(s.schemas.LmsOnlineTestResultDefinition)] },
};
/* Every operation the record names, including the behaviour-only items 3 and 6. */
export const PHASE16_RECORD_OPERATIONS = ['lms/list-online-tests', 'lms/list-practice-topics', 'lms/materialize-question-set',
  'lms/get-practice', 'lms/get-mastery', 'lms/get-score-trend', 'lms/get-online-test-result', 'lms/submit-online-test-attempt'];

/** Validates the approval once; returns the set of active item numbers (empty when nothing is installed). */
export function phase16Items(snapshot, need) {
  const active = [];
  for (const [item, definition] of Object.entries(PHASE16_ITEMS)) {
    const markers = definition.markers(snapshot);
    if (definition.operation) markers.push(...operationSurfaces(snapshot, definition.operation).map(Boolean));
    if (!markers.some(Boolean)) continue;
    need(markers.every(Boolean), `Partial Phase 16 item ${item} activation`);
    active.push(Number(item));
  }
  if (!active.length) return active;
  const record = snapshot.phase16Approval;
  const lines = typeof record === 'string' ? record.split('\n').filter(line => line.startsWith('Operator approval:')) : [];
  need(lines.length === 1 && /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — as written$/.test(lines[0]), 'Phase 16 approval missing or malformed');
  for (const id of PHASE16_RECORD_OPERATIONS) need(record.includes('`' + id + '`'), `Phase 16 record drift: ${id}`);
  for (const text of ['GET /api/v1/lms/practice/{subjectId}/topics', '"submissionOrigin"', 'ownAttempt']) {
    need(record.includes(text), `Phase 16 record drift: ${text}`);
  }
  return active;
}

/** The surfaces a new operation installs; the checker requires all or none. */
export function operationSurfaces(snapshot, row) {
  const key = `${row.method}:${row.path}`;
  return [
    Object.values(snapshot.routes).flat().some(route => route.method === row.method
      && route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}') === row.specPath),
    snapshot.spec.paths[row.specPath]?.[row.method.toLowerCase()],
    snapshot.spec.components.schemas[row.response.name], snapshot.schemas[row.response.name], snapshot.inputs[row.operationId],
    snapshot.catalogue.functionApis.some(api => api.id === row.functionAPI || api.url === key),
    snapshot.inventory.lms.served.some(entry => entry.catalogueUrl === key),
    snapshot.registry.includes(`"${key}"`),
  ];
}

/**
 * The exact inverse of every installed Phase 16 surface, for fixtures that need the pre-Phase-16 repository state.
 * Mutates and returns the snapshot.
 */
export function withoutPhase16(s) {
  const drop = (list, value) => { const next = (list ?? []).filter(entry => entry !== value); return next; };
  const unrequire = (schema, names) => {
    const required = names.reduce(drop, schema.required);
    if (required.length) schema.required = required; else delete schema.required;
  };
  for (const schemas of [s.spec.components.schemas, s.schemas]) {
    const list = schemas.LmsListOnlineTestsResponse.properties.data.items;
    delete list.properties.ownAttempt; unrequire(list, ['ownAttempt']);
    const trend = schemas.LmsGetScoreTrendResponse.properties.data.items;
    delete trend.properties.test; delete trend.properties.subjectLevel; unrequire(trend, ['test', 'subjectLevel']);
    schemas.LmsGetOnlineTestResultResponse.properties.data = ref('LmsOnlineTestAttemptSubmittedSafe');
    delete schemas.LmsSubmitOnlineTestAttemptRequest.properties.data.properties.submissionOrigin;
    schemas.LmsMaterializeQuestionSetRequest.properties.data = clone(MATERIALIZE_DATA.oneOf[0]);
    for (const name of ['LmsOwnTestState', 'LmsOnlineTestResultDefinition', PRACTICE_TOPICS.response.name]) delete schemas[name];
  }
  delete s.inputs['lms/submit-online-test-attempt'].request.schema.properties.data.properties.submissionOrigin;
  s.inputs['lms/materialize-question-set'].request.schema.properties.data = clone(MATERIALIZE_DATA.oneOf[0]);
  for (const name of Object.keys(PRACTICE_QUERY)) delete s.inputs['lms/get-practice'].query.properties[name];
  const practice = s.spec.paths['/v1/lms/practice/{subjectId}'].get;
  practice.parameters = practice.parameters.filter(p => !(p.in === 'query' && p.name in PRACTICE_QUERY));
  const key = `${PRACTICE_TOPICS.method}:${PRACTICE_TOPICS.path}`;
  delete s.spec.paths[PRACTICE_TOPICS.specPath]; delete s.inputs[PRACTICE_TOPICS.operationId];
  for (const file of PRACTICE_TOPICS.routeFiles) if (s.routes[file]) s.routes[file] = s.routes[file].filter(route => route.handler !== PRACTICE_TOPICS.handler);
  s.catalogue.functionApis = s.catalogue.functionApis.filter(api => api.id !== PRACTICE_TOPICS.functionAPI);
  for (const fn of s.catalogue.functions) fn.functionApiIds = fn.functionApiIds.filter(id => id !== PRACTICE_TOPICS.functionAPI);
  s.inventory.lms.served = s.inventory.lms.served.filter(row => row.catalogueUrl !== key);
  s.registry = s.registry.split('\n').filter(line => !line.includes(`"${key}"`)).join('\n');
  if (typeof s.matrixSource === 'string') s.matrixSource = s.matrixSource.split('\n').filter(line => !line.includes(`"row": "${PRACTICE_TOPICS.row}"`)).join('\n');
  return s;
}

/** Applies the active items to the composed ledger; every shape stays exactly as approved. */
export function phase16Operations(active, operations) {
  const items = active.map(item => PHASE16_ITEMS[item]);
  const rows = operations.map(row => items.reduce((next, item) => item.inputs?.[next.operationId] ? item.inputs[next.operationId](next) : next, row));
  return [...rows, ...items.filter(item => item.operation).map(item => clone(item.operation))];
}
export function phase16Compose(active, { operations, schemas }) {
  const items = active.map(item => PHASE16_ITEMS[item]);
  const rows = phase16Operations(active, operations);
  const next = { ...schemas };
  for (const item of items) {
    for (const [name, compose] of Object.entries(item.schemas ?? {})) next[name] = compose(schemas[name], schemas);
    for (const [name, build] of Object.entries(item.added ?? {})) next[name] = build(schemas);
  }
  return { operations: rows, schemas: next };
}
/** The composed form of an existing baseline schema or spec path. */
export function phase16Baseline(active, name, definition, schemas) {
  return active.reduce((value, item) => PHASE16_ITEMS[item].schemas?.[name] ? PHASE16_ITEMS[item].schemas[name](value, schemas) : value, definition);
}
export function phase16SpecPath(active, path, methods) {
  return active.reduce((value, item) => PHASE16_ITEMS[item].specPaths?.[path] ? PHASE16_ITEMS[item].specPaths[path](value) : value, methods);
}
