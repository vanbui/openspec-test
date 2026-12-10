import { EXAM_MEDIA_RECORD, EXAM_MEDIA_ROW, mediaActive, withoutExamMedia, checkExamMedia } from './exam-media-contract.mjs';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { canonical, parseManifest, MANIFEST } from './verify-phase4-contract-batch.mjs';
import { EXAM_RECORD, EXAM_SCHEMAS, EXAM_HEADER, EXAM_ROWS, examAddition } from './exam-contract.mjs';
import { PHASE16_RECORD, phase16Items, phase16Compose, phase16Operations, phase16Baseline, phase16SpecPath } from './phase16-contract.mjs';
import { PHASE19_RECORD, PHASE19_MAINTENANCE_RECORD, PHASE19_NEW_FUNCTIONS, PHASE19_ROLE_IDS, phase19Items, phase19Compose, phase19NewRows } from './phase19-contract.mjs';
import { PHASE21_RETIREMENTS, PHASE21_RECORD, PHASE21_ROWS, PHASE21_STATUS, phase21Active, withoutPhase21, checkPhase21 } from './phase21-contract.mjs';
import { PHASE20_RECORD, PHASE20_DECISION_RECORDS, PHASE20_NEW_FUNCTIONS, PHASE20_NEW_ROLE, PHASE20_ROLE_IDS, phase20Items, phase20Compose, phase20NewRows, phase20Baseline } from './phase20-contract.mjs';
import { PHASE17_RECORD, PHASE17_AMEND_RECORD, PHASE17_NEW_FUNCTIONS, phase17Items, phase17Compose, phase17Operations, phase17Baseline, phase17SpecPath, phase17Grants, phase17NewRows, phase17MatrixOperations } from './phase17-contract.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const CATALOGUE = 'apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json';
const REGISTRY = 'apps/backend/src/lms/scope/operations.ts';
const MATRIX = 'apps/backend/tests/lms-authorization-matrix.integration.test.ts';
const SCHEMAS = 'apps/backend/src/lms/http/schemas.ts';
const require = createRequire(resolve(ROOT, 'apps/backend/package.json'));
const ts = require('typescript');
const need = (condition, message) => { if (!condition) throw new Error(message); };
const same = (a, b) => canonical(a) === canonical(b);
const reference = name => ({ $ref: `#/components/schemas/${name}` });
export const readLedger = text => JSON.parse(text.match(/```json\n([\s\S]*?)\n```/)[1]);
/* The LMS-owned part of the shared specification: its paths and its schemas. */
const LMS_PATH = /^\/v1\/lms(?:\/|$)/;
const LMS_SCHEMA = /^Lms/;
const resolvePointer = (document, pointer) => pointer.slice(2).split('/')
  .map(part => part.replaceAll('~1', '/').replaceAll('~0', '~')).reduce((value, key) => value?.[key], document);

/**
 * The row 01 path, the components it references directly and the bearer scheme, keyed by JSON pointer. References
 * are followed one level only: the references inside those components stay frozen, but what they point at (CSRM's
 * shared workflow error schema, whose codes grow with each CSRM phase) is CSRM's contract, not the LMS's.
 */
export function sharedDependencies(spec, platformPath) {
  const path = `#/paths/${platformPath.replaceAll('~', '~0').replaceAll('/', '~1')}`;
  const found = new Map([[path, resolvePointer(spec, path)]]);
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.$ref === 'string' && node.$ref.startsWith('#/')) found.set(node.$ref, resolvePointer(spec, node.$ref));
    for (const child of Object.values(node)) walk(child);
  };
  walk(found.get(path));
  found.set('#/components/securitySchemes/idamboxKeycloakBearer', resolvePointer(spec, '#/components/securitySchemes/idamboxKeycloakBearer'));
  return found;
}

/** Read literal metadata without evaluating route modules or booting the application. */
export function declarations(text, name) {
  const file = ts.createSourceFile('metadata.ts', text, ts.ScriptTarget.Latest, true);
  let result;
  const visit = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === name) {
      let value = node.initializer;
      while (ts.isAsExpression(value)) value = value.expression;
      result = value.getText(file);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  need(result, `Missing declaration ${name}`);
  return JSON.parse(result);
}

/** Whether an installed route serves a ledger row; an admin route is compared with its router prefix. */
export const servesOperation = (o, route) => route.method === o.method
  && (route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}') === o.specPath || route.path === o.path
    || (typeof route.prefix === 'string' && `${route.prefix}${route.path}`.replace(/:([A-Za-z0-9_]+)/g, '{$1}') === o.path));

export function routeMetadata(text) {
  const file = ts.createSourceFile('routes.ts', text, ts.ScriptTarget.Latest, true);
  const routes = [];
  const visit = (node, prefix) => {
    if (ts.isObjectLiteralExpression(node)) {
      const properties = Object.fromEntries(node.properties.filter(ts.isPropertyAssignment)
        .map(property => [property.name.getText(file).replaceAll('"', ''), property.initializer]));
      const literal = key => properties[key] && ts.isStringLiteral(properties[key]) ? properties[key].text : null;
      if (properties.routes && literal('prefix') !== null) prefix = literal('prefix');
      if (properties.method && properties.path) {
        // A direct admin handler is a named function reference; its name is compared with the ledger handler.
        const handler = literal('handler') ?? (properties.handler && ts.isIdentifier(properties.handler) ? properties.handler.text : null);
        need(literal('method') && literal('path') && handler, 'Nonliteral route metadata requires explicit verification');
        routes.push({ method: literal('method'), path: literal('path'), handler, config: properties.config?.getText(file) ?? '',
          ...(prefix === undefined ? {} : { prefix }) });
      }
    }
    ts.forEachChild(node, child => visit(child, prefix));
  };
  visit(file, undefined);
  return routes;
}

// This plain approval composes one optional operation; historical ledgers remain untouched.
export const TEST_DETAIL = {
  row: 'test-detail', method: 'GET', path: '/api/v1/lms/online_tests/{testId}',
  specPath: '/v1/lms/online_tests/{testId}', operationId: 'lms/get-online-test',
  handler: 'attempts.getOnlineTest', functionAPI: 'functionApi.tests.getOnlineTest',
  functionId: 'function.tests.tests', role: ['Student'], ownerPlan: '06-11',
  routeFiles: ['apps/backend/src/api/lms-online-test/routes/attempts.ts'],
  controllerFile: 'apps/backend/src/api/lms-online-test/controllers/attempts.ts',
  parameters: { testId: { type: 'string', pattern: '^[a-z0-9]{24}$' } },
  query: { type: 'object', additionalProperties: false, properties: {} }, request: null,
  scope: { resource: 'online-test', kind: 'entity', student: 'student-test' },
  projection: 'online-test', response: { name: 'LmsGetOnlineTestResponse' },
  errors: [400, 401, 403, 429, 503],
};
export const TEST_DETAIL_RESPONSE = { type: 'object', additionalProperties: false, required: ['data'],
  properties: { data: reference('LmsOnlineTestSafe') } };

// lms-enrolment-approval-amendment-2, question 2 (A): the admin approve response gains one optional field.
export const PASSWORD_SETUP_RECORD = 'docs/contract-gaps/lms-enrolment-approval-amendment-2.md';
export const PASSWORD_SETUP_SCHEMA = 'LmsAdminApproveEnrolmentResponse';
export const PASSWORD_SETUP_PROPERTY = { type: 'string', enum: ['sent', 'failed', 'not-configured'],
  description: "lms-enrolment-approval-amendment-2: what the approval did about the learner's password-setup email; absent on an idempotent replay." };
export function withPasswordSetup(schema) {
  return { ...schema, properties: { ...schema.properties, data: { ...schema.properties.data,
    properties: { ...schema.properties.data.properties, passwordSetup: PASSWORD_SETUP_PROPERTY } } } };
}
/** True when the approved addition is active; the field without the approval fails. */
export function passwordSetupAddition(snapshot) {
  const present = [snapshot.spec.components.schemas[PASSWORD_SETUP_SCHEMA], snapshot.schemas[PASSWORD_SETUP_SCHEMA]]
    .some(schema => schema?.properties?.data?.properties && 'passwordSetup' in schema.properties.data.properties);
  if (!present) return false;
  const record = snapshot.passwordSetupApproval;
  const lines = typeof record === 'string' ? record.split('\n').filter(line => line.startsWith('Operator approval:')) : [];
  need(lines.length === 1 && /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — .*question 2: A\b/.test(lines[0]), 'Password-setup response approval missing or malformed');
  need(record.includes('`passwordSetup`') && record.includes('`' + PASSWORD_SETUP_SCHEMA + '`'), 'Password-setup response approval contract drift');
  return true;
}

// lms-phase-15-response-shapes (v2.0 Phase 15): four additive response changes, active only with the approval line.
export const PHASE15_RECORD = 'docs/contract-gaps/lms-phase-15-response-shapes.md';
export const PHASE15_KNOWLEDGE_POINT = { type: 'object', additionalProperties: false, required: ['title', 'code', 'subject'],
  properties: { title: { type: 'string' }, code: { type: ['string', 'null'] },
    subject: { type: ['object', 'null'], additionalProperties: false, required: ['documentId', 'name'],
      properties: { documentId: { type: 'string', pattern: '^[a-z0-9]{24}$' }, name: { type: 'string' } } } } };
const withItemKnowledgePoint = schema => ({ ...schema, properties: { ...schema.properties, data: { ...schema.properties.data,
  items: { ...schema.properties.data.items, required: ['knowledgePoint'],
    properties: { ...schema.properties.data.items.properties, knowledgePoint: PHASE15_KNOWLEDGE_POINT } } } } });
const withDataProperties = extra => schema => ({ ...schema, properties: { ...schema.properties, data: { ...schema.properties.data,
  properties: { ...schema.properties.data.properties, ...extra } } } });
export const PHASE15_SCHEMAS = {
  LmsGetMasteryResponse: withItemKnowledgePoint,
  LmsGetTestKpCohortResponse: withItemKnowledgePoint,
  LmsCreatePracticeAttemptResponse: withDataProperties({ explanation: { type: ['string', 'null'] } }),
  LmsGetWritingSubmissionCountsResponse: schema => {
    const next = withDataProperties({ toMark: { type: 'integer', minimum: 0 }, readyToPublish: { type: 'integer', minimum: 0 } })(schema);
    return { ...next, properties: { ...next.properties, data: { ...next.properties.data,
      required: [...(schema.properties.data.required ?? []), 'toMark', 'readyToPublish'] } } };
  },
};
/** True when the approved Phase 15 shapes are active; the shapes without the approval line fail. */
export function phase15Addition(snapshot) {
  const record = snapshot.phase15Approval;
  const lines = typeof record === 'string' ? record.split('\n').filter(line => line.startsWith('Operator approval:')) : [];
  if (lines.length === 0) return false;
  need(lines.length === 1 && /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — as written$/.test(lines[0]), 'Phase 15 response-shape approval malformed');
  for (const id of ['lms/get-mastery', 'lms/get-test-kp-cohort', 'lms/create-practice-attempt', 'lms/get-writing-submission-counts']) {
    need(record.includes('`' + id + '`'), 'Phase 15 record drift');
  }
  return true;
}

export function testDetailAddition(snapshot) {
  const record = snapshot.testDetailApproval;
  need(typeof record === 'string' && record.split('\n').filter(line => line.startsWith('Operator approval:')).length === 1
    && /^Operator approval: approved$/m.test(record), 'Test-detail approval missing or malformed');
  const approvals = record.split('\n').filter(line => line.startsWith('Approved by:'));
  const approval = approvals.length === 1 && approvals[0].match(/^Approved by: [^\n,]+ \(operator\), (\d{4}-\d{2}-\d{2}), .+$/);
  const date = approval && new Date(`${approval[1]}T00:00:00Z`);
  need(date && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === approval[1], 'Test-detail approval operator/date malformed');
  for (const text of [`GET ${TEST_DETAIL.path}`, TEST_DETAIL.operationId, TEST_DETAIL.functionAPI,
    TEST_DETAIL.functionId, 'LmsGetOnlineTestResponse']) {
    need(record.includes('`' + text + '`'), `Test-detail approval contract drift: ${text}`);
  }
  need(record.includes('`{ data: LmsOnlineTestSafe }`'), 'Test-detail approval projection drift');
  const key = `${TEST_DETAIL.method}:${TEST_DETAIL.path}`;
  const routes = Object.entries(snapshot.routes).flatMap(([file, rows]) => rows
    .filter(route => servesOperation(TEST_DETAIL, route)).map(route => ({ file, route })));
  const grants = snapshot.catalogue.functionApis.filter(api => api.id === TEST_DETAIL.functionAPI || api.url === key);
  const functions = snapshot.catalogue.functions.filter(fn => fn.functionApiIds.includes(TEST_DETAIL.functionAPI));
  const inventory = snapshot.inventory.lms.served.filter(row => row.catalogueUrl === key || row.specOperationId === TEST_DETAIL.operationId);
  const descriptor = snapshot.registry.split('\n').filter(line => line.includes(`"${key}"`));
  const surfaces = [routes.length, snapshot.spec.paths[TEST_DETAIL.specPath],
    snapshot.spec.components.schemas[TEST_DETAIL.response.name], snapshot.schemas[TEST_DETAIL.response.name],
    snapshot.inputs[TEST_DETAIL.operationId], grants.length, functions.length, inventory.length, descriptor.length];
  if (!surfaces.some(Boolean)) return null;
  need(surfaces.every(Boolean), 'Partial test-detail activation');
  need(routes.length === 1 && routes[0].file === TEST_DETAIL.routeFiles[0]
    && routes[0].route.handler === TEST_DETAIL.handler, 'Test-detail route drift');
  need(same(installedConfig(routes[0].route.config), { auth: { strategies: ['idambox-keycloak'] }, policies: [
    { name: 'global::idambox-app-enabled', config: { application: 'lms' } },
    { name: 'global::idambox-function-api', config: { application: 'lms', operation: key } },
    { name: 'global::lms-record-scope', config: { operation: key } },
  ] }), 'Test-detail admission order drift');
  need(same(Object.keys(snapshot.spec.paths[TEST_DETAIL.specPath]), ['get']), 'Test-detail method drift');
  need(same(Object.keys(snapshot.spec.paths[TEST_DETAIL.specPath].get.responses ?? {}).sort(), ['200', ...TEST_DETAIL.errors.map(String)].sort()), 'Test-detail response status drift');
  need(same(snapshot.spec.components.schemas[TEST_DETAIL.response.name], TEST_DETAIL_RESPONSE)
    && same(snapshot.schemas[TEST_DETAIL.response.name], TEST_DETAIL_RESPONSE), 'Test-detail envelope drift');
  need(grants.length === 1 && grants[0].id === TEST_DETAIL.functionAPI && grants[0].url === key
    && grants[0].functionId === TEST_DETAIL.functionId, 'Test-detail FunctionAPI drift');
  const fn = functions[0];
  need(functions.length === 1 && fn.id === TEST_DETAIL.functionId && same(fn.roleIds, ['role.student'])
    && fn.functionApiIds.filter(id => id === TEST_DETAIL.functionAPI).length === 1, 'Test-detail Function drift');
  need(snapshot.catalogue.roles.filter(role => role.functionIds.includes(fn.id)).every(role => role.id === 'role.student')
    && snapshot.catalogue.roles.find(role => role.id === 'role.student')?.functionIds.includes(fn.id), 'Test-detail birthright drift');
  const match = descriptor.length === 1 && descriptor[0].match(/: d\((.+)\),?$/);
  const { params, ...scope } = match ? installedConfig(match[1], { TEST: declarations(snapshot.registry, 'TEST') }) : {};
  need(same(params, ['testId']) && same(scope, TEST_DETAIL.scope), 'Test-detail descriptor drift');
  need(inventory.length === 1 && same(inventory[0], {
    method: 'GET', path: '/api/v1/lms/online_tests/:testId', catalogueUrl: key, apiName: 'lms-online-test',
    routerFile: 'lms-online-test/routes/attempts.ts', handler: `api::lms-online-test.${TEST_DETAIL.handler}`,
    authStrategies: ['idambox-keycloak'], policyOperation: null, policyConfig: null,
    functionApiIds: [TEST_DETAIL.functionAPI], roleIds: ['role.student'], specOperationId: TEST_DETAIL.operationId,
  }), 'Test-detail inventory drift');
  return TEST_DETAIL;
}

// The approved Phase 7 queue record (lms-tutor-marking-queue.md) adds one optional literal query input to the
// existing list operation. Compose exactly that delta; every other operation and the default contract stay frozen.
export const QUEUE_RECORD = 'docs/contract-gaps/lms-tutor-marking-queue.md';
export const QUEUE_ADDITION = {
  operationId: 'lms/list-writing-submissions', specPath: '/v1/lms/writing_submissions',
  property: { type: 'string', enum: ['awaiting-marking'] },
  scope: { 'awaiting-marking': 'Explicit LMS Tutor only; fresh tutored classes, SUBMITTED, unreleased, excluding own submissions before count and page.' },
  description: 'Own or linked-class records; owner-first projection. Without queue, the Student/Tutor union and default list behavior are unchanged. queue=awaiting-marking requires an admitted explicit LMS Tutor grant and fresh tutored-class membership; only SUBMITTED unreleased non-own work is counted and paged. Unreleased means published is false or null, or releasedAt is null. Collections use scoped pagination and documentId ascending ordering; unlinked class filters return an empty page. Responses and the separate counts operation are unchanged.',
};
export function queueAddition(snapshot) {
  const op = snapshot.spec.paths[QUEUE_ADDITION.specPath]?.get;
  const surfaces = [op?.parameters?.some(p => p?.name === 'queue'), op?.['x-lms-scope']?.queue,
    snapshot.inputs[QUEUE_ADDITION.operationId]?.query?.properties?.queue];
  if (!surfaces.some(Boolean)) return false;
  need(surfaces.every(Boolean), 'Partial queue activation');
  const record = snapshot.queueApproval;
  const lines = typeof record === 'string' ? record.split('\n').filter(line => line.startsWith('Operator approval:')) : [];
  need(lines.length === 1 && /^Operator approval: approved — \S.* — \d{4}-\d{2}-\d{2}$/.test(lines[0]), 'Queue approval missing or malformed');
  need(record.includes('{"name":"queue","in":"query","required":false,"schema":{"type":"string","enum":["awaiting-marking"]}}'), 'Queue approval contract drift');
  return true;
}
function withQueue(operation) {
  return { ...operation, scope: { ...operation.scope, queue: QUEUE_ADDITION.scope },
    query: { ...operation.query, properties: { ...operation.query.properties, queue: QUEUE_ADDITION.property } } };
}
function withQueueSpec(methods) {
  const get = methods.get;
  return { ...methods, get: { ...get, description: QUEUE_ADDITION.description,
    'x-lms-scope': { ...get['x-lms-scope'], queue: QUEUE_ADDITION.scope },
    parameters: [...get.parameters, { name: 'queue', in: 'query', required: false, schema: QUEUE_ADDITION.property }] } };
}

// The approved Phase 7 request record (lms-writing-feedback-request.md) turns the deliberate unavailable request into
// its reviewed success contract: a strict empty-or-retry body, a safe four-field summary on 202 (new intent) and 200
// (reconciled), an added 409, and a null-tolerant latest completedAt. Compose exactly that delta; nothing else moves.
export const FEEDBACK_RECORD = 'docs/contract-gaps/lms-writing-feedback-request.md';
export const FEEDBACK_ADDITION = {
  operationId: 'lms/request-writing-feedback', specPath: '/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs',
  request: {"type": "object", "additionalProperties": false, "required": ["data"], "properties": {"data": {"oneOf": [{"type": "object", "additionalProperties": false, "properties": {}, "required": []}, {"type": "object", "additionalProperties": false, "required": ["retryOfJobId"], "properties": {"retryOfJobId": {"type": "string", "pattern": "^[a-z0-9]{24}$"}}}]}}},
  response: {"type": "object", "additionalProperties": false, "required": ["data"], "properties": {"data": {"type": "object", "additionalProperties": false, "required": ["documentId", "status", "createdAt", "completedAt"], "properties": {"documentId": {"type": "string", "pattern": "^[a-z0-9]{24}$"}, "status": {"type": "string", "enum": ["pending", "processing", "completed", "cancelled", "dead-letter"]}, "createdAt": {"type": "string", "format": "date-time"}, "completedAt": {"type": ["string", "null"], "format": "date-time"}}}}},
  projection: "safe job summary (documentId, status, createdAt, completedAt) after admission/scope; 202 new committed intent, 200 reconciled current intent",
  errors: [400, 401, 403, 404, 409, 503],
};
export function feedbackAddition(snapshot) {
  const op = snapshot.spec.paths[FEEDBACK_ADDITION.specPath]?.post;
  const surfaces = [Boolean(op?.responses?.['202']), !snapshot.spec.components.schemas.LmsRequestWritingFeedbackResponse?.$ref,
    !snapshot.schemas.LmsRequestWritingFeedbackResponse?.$ref,
    Boolean(snapshot.inputs[FEEDBACK_ADDITION.operationId]?.request?.schema?.properties?.data?.oneOf)];
  if (!surfaces.some(Boolean)) return false;
  need(surfaces.every(Boolean), 'Partial feedback request activation');
  const record = snapshot.feedbackApproval;
  const lines = typeof record === 'string' ? record.split('\n').filter(line => line.startsWith('Operator approval:')) : [];
  need(lines.length === 1 && /^Operator approval: approved — \S.* — \d{4}-\d{2}-\d{2}$/.test(lines[0]), 'Feedback approval missing or malformed');
  const compact = record.replace(/\s+/g, '');
  need(compact.includes('"retryOfJobId":{"type":"string","pattern":"^[a-z0-9]{24}$"}')
    && compact.includes('"enum":["pending","processing","completed","cancelled","dead-letter"]')
    && compact.includes('"completedAt":{"type":["string","null"],"format":"date-time"}'), 'Feedback approval contract drift');
  return true;
}
function withFeedback(operation) {
  return { ...operation, projection: FEEDBACK_ADDITION.projection, errors: FEEDBACK_ADDITION.errors,
    request: { ...operation.request, schema: FEEDBACK_ADDITION.request },
    response: { ...operation.response, projection: FEEDBACK_ADDITION.projection } };
}
function withFeedbackSchemas(schemas) {
  const latest = JSON.parse(JSON.stringify(schemas.LmsGetLatestWritingFeedbackResponse));
  latest.properties.data.anyOf[0].properties.completedAt = { type: ['string', 'null'] };
  return { ...schemas, LmsRequestWritingFeedbackRequest: FEEDBACK_ADDITION.request,
    LmsRequestWritingFeedbackResponse: FEEDBACK_ADDITION.response, LmsGetLatestWritingFeedbackResponse: latest };
}
export function repositorySnapshot(root = ROOT) {
  const read = path => readFileSync(resolve(root, path), 'utf8');
  const batch = parseManifest(read(MANIFEST));
  const baseline = path => execFileSync('git', ['show', `${batch.baselineHead}:${path}`], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const ledger = readLedger(read('docs/contract-gaps/lms-endpoint-contract.md'));
  const routes = {};
  const otherRouteSources = {};
  const scan = directory => {
    if (!existsSync(directory)) return;
    for (const item of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, item.name);
      if (item.isDirectory()) scan(path);
      else if (path.includes('/routes/') && item.name.endsWith('.ts')) {
        const relative = path.slice(root.length + 1);
        if (!relative.includes('/lms-') && !ledger.operations.some(o => o.routeFiles.includes(relative))) {
          otherRouteSources[relative] = read(relative);
          continue;
        }
        routes[relative] = routeMetadata(read(relative));
      }
    }
  };
  scan(resolve(root, 'apps/backend/src/api'));
  for (const operation of [...ledger.operations, ...EXAM_ROWS]) for (const path of operation.routeFiles) {
    if (!(path in routes) && existsSync(resolve(root, path))) routes[path] = routeMetadata(read(path));
  }
  return { ledger, examMediaApproval: existsSync(resolve(root, EXAM_MEDIA_RECORD)) ? read(EXAM_MEDIA_RECORD) : null,
    examTokenPolicy: read('apps/backend/src/policies/lms-exam-token.ts'), retirementSources: Object.fromEntries([...PHASE21_RETIREMENTS.flatMap(row => [...row.files, ...(row.sourceFiles ?? []), ...Object.keys(row.forbiddenSources ?? {})]),
      'apps/backend/src/index.ts', 'apps/backend/src/admin/app.tsx', 'apps/backend/src/lms/admin/extensions.ts'].map(file =>
      [file, existsSync(resolve(root, file)) ? read(file) : null])), phase21Approval: existsSync(resolve(root, PHASE21_RECORD)) ? read(PHASE21_RECORD) : null, phase21Status: structuredClone(PHASE21_STATUS), examApproval: existsSync(resolve(root, EXAM_RECORD)) ? read(EXAM_RECORD) : null,
    queueApproval: existsSync(resolve(root, QUEUE_RECORD)) ? read(QUEUE_RECORD) : null,
    feedbackApproval: existsSync(resolve(root, FEEDBACK_RECORD)) ? read(FEEDBACK_RECORD) : null, testDetailApproval: existsSync(resolve(root, 'docs/contract-gaps/lms-student-test-detail.md'))
    ? read('docs/contract-gaps/lms-student-test-detail.md') : null,
    passwordSetupApproval: existsSync(resolve(root, PASSWORD_SETUP_RECORD)) ? read(PASSWORD_SETUP_RECORD) : null,
    phase15Approval: existsSync(resolve(root, PHASE15_RECORD)) ? read(PHASE15_RECORD) : null,
    phase16Approval: existsSync(resolve(root, PHASE16_RECORD)) ? read(PHASE16_RECORD) : null,
    phase17Approval: existsSync(resolve(root, PHASE17_RECORD)) ? read(PHASE17_RECORD) : null,
    phase17AmendApproval: existsSync(resolve(root, PHASE17_AMEND_RECORD)) ? read(PHASE17_AMEND_RECORD) : null,
    phase19Approval: existsSync(resolve(root, PHASE19_RECORD)) ? read(PHASE19_RECORD) : null,
    phase19MaintenanceApproval: existsSync(resolve(root, PHASE19_MAINTENANCE_RECORD)) ? read(PHASE19_MAINTENANCE_RECORD) : null,
    phase20Approval: existsSync(resolve(root, PHASE20_RECORD)) ? read(PHASE20_RECORD) : null,
    phase20Decisions: Object.fromEntries(Object.entries(PHASE20_DECISION_RECORDS).map(([name, path]) => [name, existsSync(resolve(root, path)) ? read(path) : null])),
    spec: JSON.parse(read('docs/references/specification.json')),
    baselineSpec: JSON.parse(baseline('docs/references/specification.json')),
    schemas: declarations(read(SCHEMAS), 'LMS_SCHEMAS'), inputs: declarations(read(SCHEMAS), 'LMS_INPUTS'),
    catalogue: JSON.parse(read(CATALOGUE)), baselineCatalogue: JSON.parse(baseline(CATALOGUE)),
    registry: read(REGISTRY), baselineRegistry: baseline(REGISTRY), routes, otherRouteSources,
    shell: readLedger(read('docs/contract-gaps/lms-shell-membership.md')),
    inventory: JSON.parse(read('docs/references/served-operations.json')),
    matrixSource: existsSync(resolve(root, MATRIX)) ? read(MATRIX) : null };
}

export function checkContract(snapshot, { complete = false, inventoryRequired = true } = {}) {
  if (phase21Active(snapshot)) {
    const pending = checkPhase21(snapshot, { complete, same, need, installedConfig, servesOperation, inventoryRequired });
    const historical = checkContract(withoutPhase21(snapshot), { complete, inventoryRequired });
    return { ...historical, ...(!inventoryRequired ? { status: 'operation register loaded; served inventory not verified' } : {}), phase21Operations: PHASE21_ROWS, phase21ServedOperations: PHASE21_ROWS.filter(row => snapshot.phase21Status[row.operationId] === 'served'),
      operations: historical.operations + PHASE21_ROWS.length, schemas: Object.keys(snapshot.schemas).length, pending: [...historical.pending, ...pending] };
  }
  if (mediaActive(snapshot)) {
    checkExamMedia(snapshot, { same, need, installedConfig, inventoryRequired });
    const historical = checkContract(withoutExamMedia(snapshot), { complete, inventoryRequired });
    return { ...historical, examMediaOperations: [EXAM_MEDIA_ROW], operations: historical.operations + 1 };
  }
  const { spec, baselineSpec, schemas, inputs, catalogue, baselineCatalogue, registry, baselineRegistry, routes } = snapshot;
  need(snapshot.ledger.operations.length === 47, 'Missing ledger operation');
  const detail = testDetailAddition(snapshot);
  const queue = queueAddition(snapshot);
  const feedback = feedbackAddition(snapshot);
  const exams = examAddition(snapshot, same, need);
  const membership = snapshot.shell.operations[0];
  const membershipRow = { row: 'membership', specPath: membership.path, path: membership.wirePath,
    method: membership.method, operationId: membership.operationId, role: membership.functionAPI.roleIds,
    parameters: {}, query: membership.query, request: null, scope: membership.scope, projection: null,
    response: { name: membership.responseSchemaName }, errors: Object.keys(membership.errors).map(Number),
    functionAPI: membership.functionAPI.id, routeFiles: membership.routeFiles, handler: membership.handler, ownerPlan: '05-04' };
  const composed = o => queue && o.operationId === QUEUE_ADDITION.operationId ? withQueue(o)
    : feedback && o.operationId === FEEDBACK_ADDITION.operationId ? withFeedback(o) : o;
  const baseSchemas = { ...snapshot.ledger.schemas, [membership.responseSchemaName]: membership.response, ...(detail ? { [detail.response.name]: TEST_DETAIL_RESPONSE } : {}) };
  const passwordSetup = passwordSetupAddition(snapshot);
  if (passwordSetup) baseSchemas[PASSWORD_SETUP_SCHEMA] = withPasswordSetup(baseSchemas[PASSWORD_SETUP_SCHEMA]);
  const phase15 = phase15Addition(snapshot);
  if (phase15) for (const [name, compose] of Object.entries(PHASE15_SCHEMAS)) baseSchemas[name] = compose(baseSchemas[name]);
  const phase16 = phase16Items(snapshot, need);
  const phase17 = phase17Items(snapshot, need);
  const phase19 = phase19Items(snapshot, need);
  const phase20 = phase20Items(snapshot, need);
  const baselineSchema = (name, definition) => {
    const withSetup = passwordSetup && name === PASSWORD_SETUP_SCHEMA ? withPasswordSetup(definition) : definition;
    const withPhase15 = phase15 && name in PHASE15_SCHEMAS ? PHASE15_SCHEMAS[name](withSetup) : withSetup;
    return phase20Baseline(phase20, name, phase17Baseline(phase17, name, phase16Baseline(phase16, name, withPhase15, baseSchemas), baseSchemas), baseSchemas);
  };
  const ledger = phase20Compose(phase20, phase19Compose(phase19, phase17Compose(phase17, phase16Compose(phase16, { operations: [...snapshot.ledger.operations.map(composed), membershipRow, ...(detail ? [detail] : []), ...exams],
    schemas: { ...(feedback ? withFeedbackSchemas(baseSchemas) : baseSchemas), ...(exams.length ? EXAM_SCHEMAS : {}) } }))));
  // lms-phase-17: every new row is LMS Tutor-only, through the function its record names.
  for (const row of phase17NewRows(phase17)) {
    const fn = catalogue.functions.filter(f => f.functionApiIds.includes(row.functionAPI));
    need(fn.length === 1 && fn[0].id === row.functionId && same(fn[0].roleIds, ['role.tutor'])
      && catalogue.roles.filter(role => role.functionIds.includes(fn[0].id)).every(role => role.id === 'role.tutor'), `Phase 17 Function drift ${row.row}`);
    const api = catalogue.functionApis.filter(a => a.id === row.functionAPI || a.url === `${row.method}:${row.path}`);
    need(api.length === 1 && api[0].functionId === row.functionId, `Phase 17 FunctionAPI drift ${row.row}`);
    const inventory = snapshot.inventory.lms.served.filter(entry => entry.catalogueUrl === `${row.method}:${row.path}`);
    need(inventory.length === 1 && inventory[0].specOperationId === row.operationId && same(inventory[0].functionApiIds, [row.functionAPI])
      && same(inventory[0].roleIds, ['role.tutor']), `Phase 17 inventory drift ${row.row}`);
    const descriptor = registry.split('\n').filter(line => line.includes(`"${row.method}:${row.path}"`));
    const match = descriptor.length === 1 && descriptor[0].match(/: d\((.+)\),?$/);
    const { params, ...scope } = match ? installedConfig(match[1]) : {};
    need(same(params, Object.keys(row.parameters)) && same(scope, row.scope), `Phase 17 descriptor drift ${row.row}`);
  }
  for (const [id, definition] of Object.entries(PHASE17_NEW_FUNCTIONS)) {
    const used = definition.items.some(item => phase17.includes(item));
    const fn = catalogue.functions.filter(f => f.id === id);
    need(used ? fn.length === 1 && fn[0].name === definition.name && fn[0].menuPath === definition.menuPath && same(fn[0].roleIds, ['role.tutor'])
      && catalogue.roles.find(role => role.id === 'role.tutor')?.functionIds.includes(id)
      && !catalogue.roles.find(role => role.id === 'role.student')?.functionIds.includes(id) : fn.length === 0, `Phase 17 function ${id} drift`);
  }
  for (const grant of phase17Grants(phase17)) {
    const api = catalogue.functionApis.filter(a => a.id === grant.id);
    need(api.length === 1 && api[0].url === grant.url && api[0].functionId === grant.functionId && api[0].name === grant.name
      && catalogue.functions.find(f => f.id === grant.functionId)?.functionApiIds.includes(grant.id), `Phase 17 grant drift ${grant.id}`);
  }
  // lms-phase-19: each new row is LMS-only, through the function its record names, with that function's role set.
  for (const row of phase19NewRows(phase19)) {
    const roles = row.role.map(name => PHASE19_ROLE_IDS[name]).sort();
    const fn = catalogue.functions.filter(f => f.functionApiIds.includes(row.functionAPI));
    need(fn.length === 1 && fn[0].id === row.functionId && same([...fn[0].roleIds].sort(), roles)
      && same(catalogue.roles.filter(role => role.functionIds.includes(fn[0].id)).map(role => role.id).sort(), roles), `Phase 19 Function drift ${row.row}`);
    const api = catalogue.functionApis.filter(a => a.id === row.functionAPI || a.url === `${row.method}:${row.path}`);
    need(api.length === 1 && api[0].functionId === row.functionId, `Phase 19 FunctionAPI drift ${row.row}`);
    const inventory = snapshot.inventory.lms.served.filter(entry => entry.catalogueUrl === `${row.method}:${row.path}`);
    need(inventory.length === 1 && inventory[0].specOperationId === row.operationId && same(inventory[0].functionApiIds, [row.functionAPI])
      && same([...inventory[0].roleIds].sort(), roles) && inventory[0].handler === `api::lms-session.${row.handler}`, `Phase 19 inventory drift ${row.row}`);
    const descriptor = registry.split('\n').filter(line => line.includes(`"${row.method}:${row.path}"`));
    const match = descriptor.length === 1 && descriptor[0].match(/: d\((.+)\),?$/);
    const { params, ...scope } = match ? installedConfig(match[1]) : {};
    need(same(params, Object.keys(row.parameters)) && same(scope, row.scope), `Phase 19 descriptor drift ${row.row}`);
  }
  for (const [id, definition] of Object.entries(PHASE19_NEW_FUNCTIONS)) {
    const used = definition.items.some(item => phase19.includes(item));
    const fn = catalogue.functions.filter(f => f.id === id);
    need(used ? fn.length === 1 && fn[0].name === definition.name && fn[0].menuPath === definition.menuPath && same([...fn[0].roleIds].sort(), definition.roleIds)
      && catalogue.roles.every(role => role.functionIds.includes(id) === definition.roleIds.includes(role.id)) : fn.length === 0, `Phase 19 function ${id} drift`);
  }
  // lms-phase-20: each Parent row through the function its record names, granted to the Parent role only; the public row has no grant.
  for (const row of phase20NewRows(phase20)) {
    const key = `${row.method}:${row.path}`;
    const inventory = snapshot.inventory.lms.served.filter(entry => entry.catalogueUrl === key);
    if (!row.functionAPI) {
      need(!catalogue.functionApis.some(api => api.url === key) && !registry.includes(`"${key}"`), `Phase 20 public grant drift ${row.row}`);
      need(inventory.length === 1 && inventory[0].specOperationId === row.operationId && same(inventory[0].functionApiIds, []) && same(inventory[0].roleIds, [])
        && inventory[0].handler === `api::lms-enrolment.${row.handler}`, `Phase 20 inventory drift ${row.row}`);
      continue;
    }
    const roles = row.role.map(name => PHASE20_ROLE_IDS[name]).sort();
    const fn = catalogue.functions.filter(f => f.functionApiIds.includes(row.functionAPI));
    need(fn.length === 1 && fn[0].id === row.functionId && same([...fn[0].roleIds].sort(), roles)
      && same(catalogue.roles.filter(role => role.functionIds.includes(fn[0].id)).map(role => role.id).sort(), roles), `Phase 20 Function drift ${row.row}`);
    const api = catalogue.functionApis.filter(a => a.id === row.functionAPI || a.url === key);
    need(api.length === 1 && api[0].functionId === row.functionId, `Phase 20 FunctionAPI drift ${row.row}`);
    need(inventory.length === 1 && inventory[0].specOperationId === row.operationId && same(inventory[0].functionApiIds, [row.functionAPI])
      && same([...inventory[0].roleIds].sort(), roles) && inventory[0].handler === `api::lms-guardian-link.${row.handler}`, `Phase 20 inventory drift ${row.row}`);
    const descriptor = registry.split('\n').filter(line => line.includes(`"${key}"`));
    const match = descriptor.length === 1 && descriptor[0].match(/: d\((.+)\),?$/);
    const { params, ...scope } = match ? installedConfig(match[1]) : {};
    need(same(params, Object.keys(row.parameters)) && same(scope, row.scope), `Phase 20 descriptor drift ${row.row}`);
  }
  for (const [id, definition] of Object.entries(PHASE20_NEW_FUNCTIONS)) {
    const used = definition.items.some(item => phase20.includes(item));
    const fn = catalogue.functions.filter(f => f.id === id);
    need(used ? fn.length === 1 && fn[0].name === definition.name && fn[0].menuPath === definition.menuPath && same([...fn[0].roleIds].sort(), definition.roleIds)
      && catalogue.roles.every(role => role.functionIds.includes(id) === definition.roleIds.includes(role.id)) : fn.length === 0, `Phase 20 function ${id} drift`);
  }
  {
    const used = Object.values(PHASE20_NEW_FUNCTIONS).some(definition => definition.items.some(item => phase20.includes(item)));
    const role = catalogue.roles.filter(r => r.id === PHASE20_NEW_ROLE.id || r.name === PHASE20_NEW_ROLE.name);
    need(used ? role.length === 1 && role[0].id === PHASE20_NEW_ROLE.id && role[0].name === PHASE20_NEW_ROLE.name && role[0].birthright === false
      && role[0].application === PHASE20_NEW_ROLE.application && same([...role[0].functionIds].sort(), Object.keys(PHASE20_NEW_FUNCTIONS).sort()) : role.length === 0, 'Phase 20 Parent role drift');
  }
  for (const row of ledger.operations.filter(o => o.ownerPlan?.startsWith('16-'))) {
    const fn = catalogue.functions.filter(f => f.functionApiIds.includes(row.functionAPI));
    need(fn.length === 1 && fn[0].id === row.functionId && same(fn[0].roleIds, ['role.student'])
      && catalogue.roles.filter(role => role.functionIds.includes(fn[0].id)).every(role => role.id === 'role.student'), `Phase 16 Function drift ${row.row}`);
    const api = catalogue.functionApis.filter(a => a.id === row.functionAPI || a.url === `${row.method}:${row.path}`);
    need(api.length === 1 && api[0].functionId === row.functionId, `Phase 16 FunctionAPI drift ${row.row}`);
    const inventory = snapshot.inventory.lms.served.filter(entry => entry.catalogueUrl === `${row.method}:${row.path}`);
    need(inventory.length === 1 && inventory[0].specOperationId === row.operationId && same(inventory[0].functionApiIds, [row.functionAPI])
      && same(inventory[0].roleIds, ['role.student']) && inventory[0].handler === `api::lms-question-set.${row.handler}`, `Phase 16 inventory drift ${row.row}`);
    const descriptor = registry.split('\n').filter(line => line.includes(`"${row.method}:${row.path}"`));
    const match = descriptor.length === 1 && descriptor[0].match(/: d\((.+)\),?$/);
    const { params, ...scope } = match ? installedConfig(match[1]) : {};
    need(same(params, Object.keys(row.parameters)) && same(scope, row.scope), `Phase 16 descriptor drift ${row.row}`);
  }
  const fn = catalogue.functions.find(f => f.id === membership.functionAPI.functionId);
  need(fn && same(fn.roleIds, membership.functionAPI.roleIds) && fn.functionApiIds.includes(membership.functionAPI.id), 'Membership Function drift');
  for (const id of membership.functionAPI.roleIds) need(catalogue.roles.find(r => r.id === id)?.functionIds.includes(fn.id), 'Membership role drift');
  const api = catalogue.functionApis.filter(a => a.id === membership.functionAPI.id || a.url === membership.operationKey);
  need(api.length === 1 && api[0].id === membership.functionAPI.id && api[0].url === membership.operationKey
    && api[0].name === membership.functionAPI.name && api[0].functionId === fn.id, 'Membership FunctionAPI drift');
  const descriptor = registry.match(/"GET:\/api\/v1\/lms\/me\/membership": d\(([^\n]+)\),/);
  need(descriptor && same(installedConfig(descriptor[1]), membership.scope), 'Membership descriptor drift');
  const inventoryRows = snapshot.inventory.lms.served.filter(r => r.catalogueUrl === membership.operationKey);
  need(inventoryRows.length === 1 && inventoryRows[0].specOperationId === membership.operationId
    && inventoryRows[0].path === membership.wirePath && same(inventoryRows[0].functionApiIds, [membership.functionAPI.id])
    && same(inventoryRows[0].roleIds, membership.functionAPI.roleIds), 'Membership inventory drift');
  const allowedKeys = new Set(ledger.operations.map(o => `${o.method}:${o.path}`));
  for (const match of registry.matchAll(/"((?:GET|POST|PUT|PATCH|DELETE):\/api\/v1\/lms[^"\n]*)"\s*:/g)) {
    need(allowedKeys.has(match[1]), `Unapproved registry operation ${match[1]}`);
  }
  const inventoryKeys = snapshot.inventory.lms.served.map(row => row.catalogueUrl);
  const expectedInventoryKeys = ledger.operations.filter(o => o.path.startsWith('/api/v1/lms/')).map(o => `${o.method}:${o.path}`);
  need(same([...inventoryKeys].sort(), expectedInventoryKeys.sort()), 'LMS inventory operation drift');
  need(same(schemas, ledger.schemas), 'Shared schema drift');
  // The baseline protects only the shared contract the LMS relies on: the reviewed platform route (row 01), every
  // component it references and the bearer scheme. The rest of the shared specification belongs to other workstreams,
  // whose own contract checks guard it; freezing it here failed every change they made after the lms merge.
  for (const [pointer, current] of sharedDependencies(spec, ledger.operations[0].specPath)) {
    need(same(current, resolvePointer(baselineSpec, pointer)), `Shared platform contract changed: ${pointer}`);
  }
  const ids = new Set();
  const allIds = Object.values(spec.paths).flatMap(path => Object.values(path).map(operation => operation?.operationId).filter(Boolean));
  need(new Set(allIds).size === allIds.length, 'Duplicate OpenAPI operationId');
  for (const [path, methods] of Object.entries(baselineSpec.paths)) if (LMS_PATH.test(path)) need(same(spec.paths[path], phase17SpecPath(phase17, path, phase16SpecPath(phase16, path, queue && path === QUEUE_ADDITION.specPath ? withQueueSpec(methods) : methods))), `Existing operation changed: ${path}`);
  for (const [name, definition] of Object.entries(baselineSpec.components.schemas)) if (LMS_SCHEMA.test(name)) need(same(spec.components.schemas[name], baselineSchema(name, definition)), `Existing schema changed: ${name}`);
  for (const [name, definition] of Object.entries(ledger.schemas)) need(same(spec.components.schemas[name], definition), `Schema/projection drift: ${name}`);
  const expectedInputs = Object.fromEntries(ledger.operations.slice(1).map(o => [o.operationId, { parameters: o.parameters, query: o.query, request: o.request }]));
  need(same(inputs, expectedInputs), 'Input validator drift');
  const pending = [];
  const expectedRoutes = new Set();
  for (const o of ledger.operations) {
    need(!ids.has(o.operationId), 'Duplicate operationId'); ids.add(o.operationId);
    if (o.specPath && o.row !== '01') {
      const op = spec.paths[o.specPath]?.[o.method.toLowerCase()];
      need(op?.operationId === o.operationId, `Missing operation ${o.row}`);
      need(same(op.servers, [{ url: '/api' }]), `Server prefix drift ${o.row}`);
      need(same(op.security, o.role.includes('public') ? [] : [{ idamboxKeycloakBearer: [] }]), `Security drift ${o.row}`);
      const parameters = Object.entries(o.parameters).map(([name, schema]) => ({ name, in: 'path', required: true, schema }))
        .concat(Object.entries(o.query.properties ?? {}).map(([name, schema]) => ({ name, in: 'query', required: (o.query.required ?? []).includes(name), schema })));
      need(same(op.parameters, o.scope.resource === 'exam' ? [EXAM_HEADER] : parameters), `Parameter drift ${o.row}`);
      need(same(op['x-lms-scope'], o.scope) && op['x-lms-projection'] === o.projection, `Projection/scope drift ${o.row}`);
      need(same(op.requestBody, o.request ? { required: true, content: { 'application/json': { schema: reference(o.request.name) } } } : undefined), `Request drift ${o.row}`);
      const mime = o.row === '10' ? 'application/octet-stream' : 'application/json';
      need(same(op.responses?.['200']?.content?.[mime]?.schema, o.row === '10' ? { type: 'string', format: 'binary' } : reference(o.response.name)), `Response drift ${o.row}`);
      for (const code of o.errors) need(same(op.responses?.[code]?.content?.['application/json']?.schema, reference('LmsError')), `Error drift ${o.row}/${code}`);
      if (feedback && o.operationId === FEEDBACK_ADDITION.operationId) need(same(op.responses?.['202']?.content?.['application/json']?.schema, reference(o.response.name)), `Response drift ${o.row}/202`);
      if (o.errors.includes(429)) need(op.responses['429']?.headers?.['Retry-After']?.schema?.type === 'integer', `Retry header drift ${o.row}`);
    }
    const matches = o.routeFiles.flatMap(path => (routes[path] ?? []).filter(route => servesOperation(o, route))
      .map(route => ({ path, route })));
    need(matches.length <= 1, `Duplicate installed route ${o.row}`);
    if (!matches.length) {
      need(o.row !== '01', 'Existing platform route deleted');
      pending.push({ row: o.row, operationId: o.operationId, ownerPlan: o.ownerPlan, status: 'pending implementation' });
    } else {
      const { path, route } = matches[0]; expectedRoutes.add(`${path}:${route.method}:${route.path}`);
      if (o.row === 'membership') need(same(installedConfig(route.config), {
        auth: { strategies: [membership.authStrategy] }, policies: [
          { name: 'global::idambox-app-enabled', config: { application: 'lms' } },
          { name: 'global::idambox-function-api', config: { application: 'lms', operation: membership.operationKey } },
          { name: 'global::lms-record-scope', config: { operation: membership.operationKey } },
        ],
      }), 'Membership admission order drift');
      need(route.handler === o.handler, `Handler drift ${o.row}`);
      need(route.config.includes('idambox-app-enabled'), `Missing application gate ${o.row}`);
      if (o.scope.resource === 'exam') need(same(installedConfig(route.config), { auth: false, policies: [
        { name: 'global::idambox-app-enabled', config: { application: 'lms' } }, 'global::lms-exam-token',
      ] }), `Exam admission drift ${o.row}`);
      if (o.functionAPI) need(route.config.includes('idambox-keycloak')
        && route.config.includes(o.row === '01' ? 'csrm-authorization' : 'idambox-function-api'), `Installed security drift ${o.row}`);
      if (o.row !== '01' && o.functionAPI) need(route.config.includes('lms-record-scope'), `Installed scope drift ${o.row}`);
    }
  }
  for (const [path, methods] of Object.entries(spec.paths)) for (const [method, operation] of Object.entries(methods)) {
    if (baselineSpec.paths[path]?.[method]) continue;
    if (!LMS_PATH.test(path) && !String(operation?.operationId ?? '').startsWith('lms/')) continue;
    need(ledger.operations.some(o => o.specPath === path && o.method.toLowerCase() === method && o.operationId === operation.operationId), `Unapproved operation ${path}`);
  }
  for (const name of Object.keys(spec.components.schemas)) if (LMS_SCHEMA.test(name)) need(name in baselineSpec.components.schemas || name in ledger.schemas, `Unapproved schema ${name}`);
  // Task 3 owns the atomic catalogue/registry transition. Until then their exact baseline remains required.
  const baselineStage = same(catalogue, baselineCatalogue) && registry === baselineRegistry;
  if (!baselineStage) {
    const grants = ledger.operations.filter(o => o.functionAPI);
    need(catalogue.functionApis.length === grants.length + phase17Grants(phase17).length, 'Grant count drift');
    for (const o of grants) need(catalogue.functionApis.some(api => api.id === o.functionAPI && api.url === `${o.method}:${o.path}`), `Grant drift ${o.row}`);
    for (const o of grants) need(registry.includes(`"${o.method}:${o.path}"`), `Registry drift ${o.row}`);
  }
  for (const [path, installed] of Object.entries(routes)) {
    if (!path.includes('/lms-') && !ledger.operations.some(o => o.routeFiles.includes(path))) continue;
    for (const route of installed) need(expectedRoutes.has(`${path}:${route.method}:${route.path}`), `Unapproved installed route ${path}:${route.path}`);
  }
  if (baselineStage) pending.push({ status: 'pending catalogue/registry reconciliation', ownerPlan: '04-02 Task 3' });
  if (complete) {
    need(pending.length === 0, `Pending implementation: ${pending.length}`);
    checkMatrix(snapshot);
  }
  // An approved feedback activation reports the exact schemas it composed, so compatibility readers need no copy.
  const feedbackSchemas = feedback ? Object.fromEntries(['LmsRequestWritingFeedbackRequest', 'LmsRequestWritingFeedbackResponse',
    'LmsGetLatestWritingFeedbackResponse'].map(name => [name, ledger.schemas[name]])) : null;
  return { status: 'contract verified', testDetail: detail, exams, phase16, phase16Operations: ledger.operations.filter(o => o.ownerPlan?.startsWith('16-')), phase17, phase17Operations: ledger.operations.filter(o => o.ownerPlan?.startsWith('17-')), phase19, phase19Operations: ledger.operations.filter(o => o.ownerPlan?.startsWith('19-')), phase20, phase20Operations: ledger.operations.filter(o => o.ownerPlan?.startsWith('20-')),
    // The existing rows Phase 17 composes for the authorization matrix (item 5), with their new role and scope.
    // FunctionAPIs Phase 17 adds for existing operations (item 5), keyed by catalogue URL.
    phase17Grants: phase17Grants(phase17).map(grant => ({ id: grant.id, url: grant.url })),
    phase17MatrixRows: phase17MatrixOperations(phase17, snapshot.ledger.operations).filter((o, index) => index < snapshot.ledger.operations.length && !same(o, snapshot.ledger.operations[index])).map(o => ({ row: o.row, role: o.role, scope: o.scope })), feedback: feedback ? { schemas: feedbackSchemas } : false, operations: ledger.operations.length, schemas: Object.keys(schemas).length, pending };
}

/** Parse the literal proof inventory with the compiler; never import or evaluate a test. */
export function matrixMetadata(source) {
  need(typeof source === 'string', 'Missing LMS matrix source');
  const matrix = declarations(source, 'LMS_MATRIX_ROWS');
  need(Array.isArray(matrix), 'Matrix must be a literal array');
  return matrix;
}

function installedConfig(source, constants = {}) {
  const file = ts.createSourceFile('config.ts', `const config = ${source};`, ts.ScriptTarget.Latest, true);
  const literal = node => {
    if (ts.isStringLiteral(node)) return node.text;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
    if (ts.isObjectLiteralExpression(node)) {
      const entries = node.properties.map(property => {
        need(ts.isPropertyAssignment(property), 'Nonliteral installed security');
        return [property.name.text ?? property.name.getText(file), literal(property.initializer)];
      });
      need(new Set(entries.map(([key]) => key)).size === entries.length, 'Duplicate installed security key');
      return Object.fromEntries(entries);
    }
    if (ts.isIdentifier(node) && Object.hasOwn(constants, node.text)) return constants[node.text];
    // The existing platform route intentionally refers to its fixed operation constant.
    if (ts.isPropertyAccessExpression(node)) return { reference: node.getText(file) };
    throw new Error('Nonliteral installed security');
  };
  return literal(file.statements[0].declarationList.declarations[0].initializer);
}

export function checkMatrix(snapshot) {
  if (phase21Active(snapshot)) {
    checkPhase21(snapshot, { complete: false, same, need, installedConfig, servesOperation, inventoryRequired: false });
    return checkMatrix(withoutPhase21(snapshot));
  }
  const matrix = matrixMetadata(snapshot.matrixSource);
  const detail = testDetailAddition(snapshot);
  const phase16 = phase16Operations(phase16Items(snapshot, need), []);
  // Phase 17 composes existing rows (item 5's Tutor homework scope) and appends its new rows.
  const operations = [...phase17MatrixOperations(phase17Items(snapshot, need), snapshot.ledger.operations), ...(detail ? [detail] : []), ...phase16,
    ...phase19NewRows(phase19Items(snapshot, need)), ...phase20NewRows(phase20Items(snapshot, need))];
  need(matrix.length === operations.length, 'Matrix row count drift');
  const seen = new Set();
  for (const [file, source] of Object.entries(snapshot.otherRouteSources ?? {})) {
    if (!/[\"\']\/(?:api\/)?(?:v1\/)?lms(?:[\/-]|[\"\'])/.test(source)) continue;
    for (const route of routeMetadata(source)) {
      need(!/(?:^|\/)(?:v1\/)?lms(?:[\/-]|$)/.test(route.path), `Unapproved installed LMS route ${file}:${route.path}`);
    }
  }
  for (const entry of matrix) {
    need(!seen.has(entry.row), `Duplicate matrix row ${entry.row}`); seen.add(entry.row);
    const operation = operations.find(o => o.row === entry.row);
    need(operation, `Unapproved matrix row ${entry.row}`);
    const security = operation.row === '47' ? 'admin' : operation.functionAPI ? 'bearer+grant' : 'public';
    for (const key of ['method', 'path', 'functionAPI', 'scope', 'projection']) {
      need(same(entry[key], operation[key]), `Matrix ${key} drift ${entry.row}`);
    }
    need(entry.security === security, `Matrix security drift ${entry.row}`);
    const matches = operation.routeFiles.flatMap(path => (snapshot.routes[path] ?? []).filter(route => servesOperation(operation, route)));
    need(matches.length === 1, `Matrix installed route drift ${entry.row}`);
    const actual = installedConfig(matches[0].config);
    const app = { name: 'global::idambox-app-enabled', config: { application: 'lms' } };
    let expected;
    if (security === 'public') expected = { auth: false, policies: [app] };
    else if (security === 'admin') expected = { auth: { scope: ['admin::lms.enrolment.approve'] }, policies: [app,
      'admin::isAuthenticatedAdmin', { name: 'admin::hasPermissions', config: { actions: ['admin::lms.enrolment.approve'] } }] };
    else if (entry.row === '01') expected = { auth: { strategies: ['idambox-keycloak'] }, policies: [
      { name: 'global::idambox-app-enabled', config: { application: 'requested' } },
      { name: 'global::csrm-authorization', config: { operation: { reference: 'CSRM_CURRENT_USER_OPERATIONS.getAccess' }, application: 'requested' } }] };
    else expected = { auth: { strategies: ['idambox-keycloak'] }, policies: [app,
      { name: 'global::idambox-function-api', config: { application: 'lms', operation: `${entry.method}:${entry.path}` } },
      { name: 'global::lms-record-scope', config: { operation: `${entry.method}:${entry.path}` } }] };
    need(same(actual, expected), `Installed matrix security/grant/scope drift ${entry.row}`);
  }
  for (const operation of operations) need(seen.has(operation.row), `Missing matrix row ${operation.row}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    need(process.argv.slice(2).length === 1 && ['--contract', '--complete', '--register'].includes(process.argv[2]), 'Use --contract, --complete or --register');
    // Test fixtures and the inventory writer need operation metadata before regeneration can verify inventory drift.
    console.log(JSON.stringify(checkContract(repositorySnapshot(), { complete: process.argv[2] === '--complete', inventoryRequired: process.argv[2] !== '--register' })));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
