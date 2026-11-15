// Exact additive surface approved in docs/contract-gaps/lms-exam-link-contract.md.
const ref = name => ({ $ref: `#/components/schemas/${name}` });
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, required, properties });
const timestamp = { type: 'string', format: 'date-time' };
export const EXAM_RECORD = 'docs/contract-gaps/lms-exam-link-contract.md';
export const EXAM_SCHEMAS = {
  LmsExamSessionResponse: object({ data: object({
    test: ref('LmsOnlineTestSafe'),
    attempt: { anyOf: [{ type: 'null' }, object({ documentId: { type: 'string', pattern: '^[a-z0-9]{24}$' },
      attemptStatus: { type: 'string', enum: ['IN_PROGRESS'] }, startedAt: timestamp,
      elapsedSeconds: { type: 'integer' }, answers: { type: 'array', items: ref('LmsOnlineTestAnswerSafe') } })] },
    expiresAt: timestamp,
  }) }),
  LmsExamSubmitResponse: object({ data: object({ attemptStatus: { type: 'string', enum: ['SUBMITTED'] }, submittedAt: timestamp }) }),
};
export const EXAM_HEADER = { name: 'x-lms-exam-token', in: 'header', required: true, schema: { type: 'string' } };
export const EXAM_ROWS = [
  ['GET', '/session', 'get-exam-session', 'session', null, 'LmsExamSessionResponse'],
  ['POST', '/attempt', 'start-exam-attempt', 'start', 'LmsStartOnlineTestAttemptRequest', 'LmsStartOnlineTestAttemptResponse'],
  ['PUT', '/attempt', 'save-exam-attempt', 'save', 'LmsSaveOnlineTestAttemptRequest', 'LmsSaveOnlineTestAttemptResponse'],
  ['POST', '/attempt/submit', 'submit-exam-attempt', 'submit', 'LmsStartOnlineTestAttemptRequest', 'LmsExamSubmitResponse'],
].map(([method, suffix, action, handler, request, response]) => ({
  row: action, method, specPath: `/v1/lms/exam${suffix}`, path: `/api/v1/lms/exam${suffix}`, operationId: `lms/${action}`,
  handler: `exam.${handler}`, role: ['public'], functionAPI: null, parameters: {},
  query: { type: 'object', additionalProperties: false, properties: {} }, requestName: request,
  response: { name: response }, errors: [400, 404, ...(method === 'PUT' ? [409] : []), 429, 503],
  scope: { resource: 'exam', kind: 'action', binding: 'token-assignment-student-test' },
  projection: action === 'submit-exam-attempt' ? 'attemptStatus and submittedAt only' : 'Student-safe test and attempt; no results',
  routeFiles: ['apps/backend/src/api/lms-online-test-attempt/routes/exam.ts'],
  controllerFile: 'apps/backend/src/api/lms-online-test-attempt/controllers/exam.ts', ownerPlan: '08-05',
}));
export function examRows(schemas) {
  return EXAM_ROWS.map(({ requestName, ...row }) => ({ ...row,
    request: requestName ? { name: requestName, schema: schemas[requestName] } : null }));
}
export function examSpec(row) {
  const response = schema => ({ description: 'Projected response', content: { 'application/json': { schema: ref(schema) } } });
  return {
    operationId: row.operationId, tags: ['lms'], servers: [{ url: '/api' }], security: [], parameters: [EXAM_HEADER],
    'x-lms-row': row.row, 'x-lms-scope': row.scope, 'x-lms-projection': row.projection,
    ...(row.request ? { requestBody: { required: true, content: { 'application/json': { schema: ref(row.request.name) } } } } : {}),
    responses: { 200: response(row.response.name), ...Object.fromEntries(row.errors.map(code => [code, {
      ...response('LmsError'), description: 'Request refused', ...(code === 429 ? { headers: { 'Retry-After': { schema: { type: 'integer', minimum: 0 } } } } : {}),
    }])) },
  };
}

export function examAddition(snapshot, same, need) {
  const active = EXAM_ROWS.some(row => snapshot.spec.paths[row.specPath]?.[row.method.toLowerCase()])
    || Object.keys(EXAM_SCHEMAS).some(name => name in snapshot.schemas);
  if (!active) return [];
  const approvals = (snapshot.examApproval ?? '').split('\n').filter(line => line.startsWith('Operator approval:'));
  need(approvals.length === 1 && /^Operator approval: approved — \S.* — \d{4}-\d{2}-\d{2}$/.test(approvals[0]), 'Exam contract approval required');
  for (const [name, schema] of Object.entries(EXAM_SCHEMAS)) {
    need(same(snapshot.schemas[name], schema) && same(snapshot.spec.components.schemas[name], schema), `Exam schema drift ${name}`);
  }
  const rows = examRows(snapshot.schemas);
  for (const row of rows) need(same(snapshot.spec.paths[row.specPath]?.[row.method.toLowerCase()], examSpec(row)), `Exam operation drift ${row.operationId}`);
  return rows;
}
