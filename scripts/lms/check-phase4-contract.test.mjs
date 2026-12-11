import { EXAM_MEDIA_PATH, EXAM_MEDIA_SPEC, EXAM_MEDIA_INPUT, EXAM_MEDIA_ID, EXAM_MEDIA_ROUTE, EXAM_MEDIA_MATCHER, withoutExamMedia, checkExamMedia } from './exam-media-contract.mjs';
import { withoutPhase20, PHASE20_ITEMS } from './phase20-contract.mjs';
import { withoutPhase21 } from './phase21-contract.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { checkContract, repositorySnapshot as currentRepositorySnapshot, routeMetadata, servesOperation, TEST_DETAIL, TEST_DETAIL_RESPONSE, QUEUE_ADDITION } from './check-phase4-contract.mjs';
import { EXAM_ROWS, EXAM_SCHEMAS } from './exam-contract.mjs';
import { PRACTICE_TOPICS, withoutPhase16 } from './phase16-contract.mjs';
import { withoutPhase17, PHASE17_ITEMS } from './phase17-contract.mjs';
import { withoutPhase19, PHASE19_ITEMS } from './phase19-contract.mjs';

const repositorySnapshot = () => withoutExamMedia(withoutPhase21(currentRepositorySnapshot()));

function inactiveSnapshot() {
  const s = withoutPhase16(withoutPhase17(withoutPhase19(withoutPhase20(repositorySnapshot())), QUEUE_ADDITION));
  for (const row of EXAM_ROWS) {
    delete s.spec.paths[row.specPath]; delete s.inputs[row.operationId];
    for (const file of row.routeFiles) delete s.routes[file];
  }
  for (const name of Object.keys(EXAM_SCHEMAS)) { delete s.schemas[name]; delete s.spec.components.schemas[name]; }
  s.inventory.lms.served = s.inventory.lms.served.filter(row => !EXAM_ROWS.some(exam => row.catalogueUrl === `${exam.method}:${exam.path}`));
  const key = `${TEST_DETAIL.method}:${TEST_DETAIL.path}`;
  s.routes[TEST_DETAIL.routeFiles[0]] = s.routes[TEST_DETAIL.routeFiles[0]].filter(route => !servesOperation(TEST_DETAIL, route));
  delete s.spec.paths[TEST_DETAIL.specPath];
  delete s.spec.components.schemas[TEST_DETAIL.response.name];
  delete s.schemas[TEST_DETAIL.response.name]; delete s.inputs[TEST_DETAIL.operationId];
  s.catalogue.functionApis = s.catalogue.functionApis.filter(api => api.id !== TEST_DETAIL.functionAPI);
  for (const fn of s.catalogue.functions) fn.functionApiIds = fn.functionApiIds.filter(id => id !== TEST_DETAIL.functionAPI);
  s.inventory.lms.served = s.inventory.lms.served.filter(row => row.catalogueUrl !== key);
  s.registry = s.registry.split('\n').filter(line => !line.includes(`"${key}"`)).join('\n');
  s.matrixSource = s.matrixSource.split('\n').filter(line => !line.includes('"row": "test-detail"')).join('\n');
  return s;
}
const snapshot = inactiveSnapshot();
const require = createRequire(new URL('../../apps/backend/package.json', import.meta.url));
const ts = require('typescript');
const source = readFileSync(new URL('../../apps/backend/src/lms/http/schemas.ts', import.meta.url), 'utf8');
const module = { exports: {} };
vm.runInThisContext(`(function(exports, module) { ${ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText}\n})`)(module.exports, module);
const { validateLmsInput, validateLmsValue, LMS_SCHEMAS, lmsStableOrder } = module.exports;
const id = 'a'.repeat(24);
const sample = schema => {
  if (Object.hasOwn(schema, 'const')) return schema.const;
  if (schema.enum) return schema.enum[0];
  if (schema.type === 'object') return Object.fromEntries((schema.required ?? []).map(key => [key, sample(schema.properties[key])]));
  if (schema.type === 'array') return [];
  if (schema.type === 'integer' || schema.type === 'number') return schema.minimum ?? 0;
  if (schema.format === 'date-time') return '2026-11-06T01:01:01.000Z';
  if (schema.format === 'email') return 'learner@example.test';
  if (schema.format === 'date') return '2026-11-06';
  return schema.pattern === '^[a-z0-9]{24}$' ? id : 'example';
};

test('additive contract preserves every existing operation/schema and reports scheduled endpoints', () => {
  const result = checkContract(snapshot);
  assert.equal(result.operations, 48);
  assert.equal(result.schemas, 94);
  const membership = snapshot.shell.operations[0];
  const operations = [...snapshot.ledger.operations, { row: 'membership', operationId: membership.operationId,
    ownerPlan: membership.ownerPlan, routeFiles: membership.routeFiles, method: membership.method,
    specPath: membership.path, path: membership.wirePath }];
  const unserved = operations.filter(o => !o.routeFiles.some(path =>
    (snapshot.routes[path] ?? []).some(route => servesOperation(o, route))));
  assert.deepEqual(result.pending, unserved.map(o => ({ row: o.row, operationId: o.operationId,
    ownerPlan: o.ownerPlan, status: 'pending implementation' })));
  assert.ok(result.pending.every(item => item.row && !/catalogue|registry/.test(item.status)));
  // Complete mode refuses while any ledger row is unserved and passes once every row is installed.
  if (result.pending.length) assert.throws(() => checkContract(snapshot, { complete: true }), /Pending implementation/);
  else assert.equal(checkContract(snapshot, { complete: true }).pending.length, 0);
  const partial = structuredClone(snapshot);
  partial.routes['apps/backend/src/lms/enrolment/admin-routes.ts'] = [];
  assert.throws(() => checkContract(partial, { complete: true }), /Pending implementation: 1\b/);
});

const mutations = {
  'operation deletion': s => { delete s.spec.paths['/v1/lms/me/profile'].get; },
  'grant deletion': s => { s.catalogue.functionApis.pop(); },
  'registry deletion': s => { s.registry = s.registry.replace('"GET:/api/v1/lms/me/profile"', '"GET:/removed"'); },
  'security deletion': s => { delete s.spec.paths['/v1/lms/me/profile'].get.security; },
  'public security inheritance': s => { delete s.spec.paths['/v1/lms/public/campuses'].get.security; },
  'parameter deletion': s => { s.spec.paths['/v1/lms/classes/{classId}'].get.parameters = []; },
  'projection deletion': s => { delete s.spec.components.schemas.LmsClassSafe.properties.documentId; },
  'scope deletion': s => { delete s.spec.paths['/v1/lms/me/profile'].get['x-lms-scope']; },
  'shared validator deletion': s => { delete s.inputs['lms/update-profile']; },
  'existing route deletion': s => { s.routes['apps/backend/src/api/csrm-current-user/routes/access.ts'] = []; },
  'installed authentication deletion': s => { s.routes['apps/backend/src/api/csrm-current-user/routes/access.ts'][0].config = ''; },
  'unapproved route': s => { s.routes['apps/backend/src/api/lms-class/routes/custom.ts'] = [{ method: 'GET', path: '/v1/lms/secret', handler: 'custom.get' }]; },
  'unapproved contract operation': s => { s.spec.paths['/v1/lms/secret'] = { get: { operationId: 'lms/secret' } }; },
  'existing platform semantics': s => { s.spec.paths['/v1/me/access'].get.security = []; },
  'error deletion': s => { delete s.spec.paths['/v1/lms/me/profile'].get.responses['403']; },
  'duplicate prefix': s => { s.spec.paths['/v1/lms/me/profile'].get.servers = [{ url: '/api/api' }]; },
};
for (const [name, mutate] of Object.entries(mutations)) test(`drift refuses ${name}`, () => {
  const copy = structuredClone(snapshot); mutate(copy);
  assert.throws(() => checkContract(copy));
});

// The platform route's shared dependencies stay frozen at the baseline; the rest of the shared specification does not.
const sharedMutations = {
  'a component the platform route references': s => { s.spec.components.responses.CurrentUserAccessForbidden.description = 'changed'; },
  'the bearer scheme': s => { s.spec.components.securitySchemes.idamboxKeycloakBearer.bearerFormat = 'opaque'; },
};
for (const [name, mutate] of Object.entries(sharedMutations)) test(`drift refuses a change to ${name}`, () => {
  const copy = structuredClone(snapshot); mutate(copy);
  assert.throws(() => checkContract(copy), /Shared platform contract changed/);
});

test('another workstream may change, add and remove its own operations and schemas', () => {
  const copy = structuredClone(snapshot);
  const csrm = Object.keys(copy.spec.paths).find(path => !path.startsWith('/v1/lms') && path !== '/v1/me/access');
  copy.spec.paths[csrm] = { get: { operationId: 'csrm/changed' } };
  copy.spec.paths['/v1/csrm-added'] = { post: { operationId: 'csrm/added' } };
  const schema = Object.keys(copy.spec.components.schemas).find(name => !name.startsWith('Lms') && name !== 'CurrentUserAccessResponse');
  delete copy.spec.components.schemas[schema];
  copy.spec.components.schemas.CsrmAdded = { type: 'object' };
  assert.doesNotThrow(() => checkContract(copy));
});

test('literal installed routes are inspected without executing modules', () => {
  const routes = routeMetadata('export default { routes: [{ method: "GET", path: "/v1/lms/classes/:classId", handler: "academic.getClass", config: { auth: false } }] };');
  assert.equal(routes[0].path, '/v1/lms/classes/:classId');
  assert.throws(() => routeMetadata('const x = { method: METHOD, path: "/route", handler: "x" };'));
});

test('all 46 operation inputs have strict shared validators, including separate admin input', () => {
  for (const o of snapshot.ledger.operations.slice(1)) {
    const params = Object.fromEntries(Object.keys(o.parameters).map(key => [key, id]));
    const valid = { params, query: sample(o.query), body: o.request ? sample(o.request.schema) : undefined };
    assert.doesNotThrow(() => validateLmsInput(o.row === "47" ? "lms/legacy-admin-approve-enrolment" : o.operationId, valid), o.operationId);
    assert.throws(() => validateLmsInput(o.row === "47" ? "lms/legacy-admin-approve-enrolment" : o.operationId, { params: { ...params, forged: id }, body: o.request ? { data: {} } : undefined }));
    assert.throws(() => validateLmsInput(o.row === "47" ? "lms/legacy-admin-approve-enrolment" : o.operationId, { params, query: { populate: '*' } }));
    for (const key of Object.keys(o.parameters)) assert.throws(() => validateLmsInput(o.row === "47" ? "lms/legacy-admin-approve-enrolment" : o.operationId, { params: { ...params, [key]: '123' } }));
    if (o.request) {
      assert.throws(() => validateLmsInput(o.row === "47" ? "lms/legacy-admin-approve-enrolment" : o.operationId, { params, body: { data: { owner: id } } }));
      assert.throws(() => validateLmsInput(o.row === "47" ? "lms/legacy-admin-approve-enrolment" : o.operationId, { params, body: { data: {}, owner: id } }));
    }
  }
});

test('pagination defaults, bounds, repeated keys and deterministic tie ordering', () => {
  const input = { query: { pageSize: '100' }, querystring: 'pageSize=100' };
  const result = validateLmsInput('lms/list-classes', input);
  assert.deepEqual(result.query, { page: 1, pageSize: 100 });
  assert.deepEqual(input.query, { pageSize: '100' });
  for (const value of ['0', '-1', '101', '1.2', ['25'], Infinity]) assert.throws(() => validateLmsInput('lms/list-classes', { query: { pageSize: value } }));
  assert.throws(() => validateLmsInput('lms/list-classes', { query: { page: '1' }, querystring: 'page=1&page=2' }));
  assert.throws(() => validateLmsInput('lms/list-classes', { query: { page: '1' }, querystring: 'page=2' }));
  assert.deepEqual(lmsStableOrder([{ updatedAt: 'desc' }, { documentId: 'desc' }]), [{ updatedAt: 'desc' }, { documentId: 'asc' }]);
});

test('refused inputs reach no downstream record, audit, provider or byte action', () => {
  const effects = { records: 0, audit: 0, provider: 0, bytes: 0 };
  const handle = input => {
    validateLmsInput('lms/update-writing-submission', input);
    for (const key of Object.keys(effects)) effects[key]++;
  };
  for (const data of [{ submissionText: 'ok', status: 'PUBLISHED' }, { owner: id }, { submissionText: 'x'.repeat(100001) }]) {
    assert.throws(() => handle({ params: { submissionId: id }, body: { data } }));
  }
  assert.deepEqual(effects, { records: 0, audit: 0, provider: 0, bytes: 0 });
});

test('bounded nested answers, unique indices, empty actions and timestamp input', () => {
  const params = { testId: id, attemptId: id };
  const save = answers => validateLmsInput('lms/save-online-test-attempt', { params, body: { data: { answers } } });
  assert.doesNotThrow(() => save([{ questionId: id, selectedOptionIndices: [0, 2] }]));
  for (const answers of [[{ questionId: id, selectedOptionIndices: [0, 0] }], [{ questionId: id, selectedOptionIndices: [-1] }],
    [{ questionId: id, selectedOptionIndices: [0], correct: true }], Array(1001).fill({ questionId: id, selectedOptionIndices: [] })]) assert.throws(() => save(answers));
  assert.doesNotThrow(() => validateLmsInput('lms/submit-writing-submission', { params: { submissionId: id }, body: { data: {} } }));
  assert.throws(() => validateLmsInput('lms/submit-writing-submission', { params: { submissionId: id } }));
  for (const expectedUpdatedAt of ['bad', '2026-11-06', '2026-11-06T01:01:01', '2026-02-31T01:01:01Z', 'x'.repeat(100)]) assert.throws(() =>
    validateLmsInput('lms/publish-writing-mark', { params: { submissionId: id }, body: { data: { expectedUpdatedAt } } }));
  assert.doesNotThrow(() => validateLmsInput('lms/publish-writing-mark', { params: { submissionId: id }, body: { data: { expectedUpdatedAt: '2026-11-06T01:01:01.000Z' } } }));
});

test('recursive projections reject secrets and malformed nested documentIds', () => {
  assert.doesNotThrow(() => validateLmsValue(LMS_SCHEMAS.LmsGetClassResponse, { data: { documentId: id, modules: [{ documentId: id }] } }));
  for (const module of [{ documentId: '123' }, { documentId: id, providerToken: 'private' }]) assert.throws(() =>
    validateLmsValue(LMS_SCHEMAS.LmsGetClassResponse, { data: { documentId: id, modules: [module] } }));
});

const completeMutations = {
  'served route removal': copy => { copy.routes['apps/backend/src/api/lms-class/routes/academic.ts'].shift(); },
  'FunctionAPI removal': copy => { copy.catalogue.functionApis.shift(); },
  'FunctionAPI rename': copy => { copy.catalogue.functionApis[0].id = 'removed.function.api'; },
  'bearer strategy removal': copy => {
    const route = copy.routes['apps/backend/src/api/lms-class/routes/academic.ts'][0];
    assert.match(route.config, /idambox-keycloak/);
    route.config = route.config.replace('idambox-keycloak', 'removed-strategy');
  },
  'public declaration removal': copy => {
    const route = copy.routes['apps/backend/src/api/lms-campus/routes/public-selection.ts'][0];
    assert.match(route.config, /auth: false/);
    route.config = route.config.replace('auth: false', '');
  },
  'matrix row removal': copy => {
    assert.match(copy.matrixSource, /.*"row": "01"[^\n]*\n/);
    copy.matrixSource = copy.matrixSource.replace(/.*"row": "01"[^\n]*\n/, '');
  },
  'matrix projection removal': copy => {
    assert.match(copy.matrixSource, /"projection": "learner-profile", /);
    copy.matrixSource = copy.matrixSource.replace('"projection": "learner-profile", ', '');
  },
};
for (const [name, mutate] of Object.entries(completeMutations)) test(`complete mode refuses ${name}`, () => {
  const copy = inactiveSnapshot();
  assert.doesNotThrow(() => checkContract(copy, { complete: true }));
  mutate(copy);
  assert.throws(() => checkContract(copy, { complete: true }));
});


test('approved membership is a strict boolean under both existing profile roles', () => {
  const copy = inactiveSnapshot();
  assert.equal(copy.spec.paths['/v1/lms/me/membership']?.get.operationId, 'getLmsMeMembership');
  assert.equal(checkContract(copy).schemas, 94);
  assert.doesNotThrow(() => validateLmsInput('getLmsMeMembership', {}));
  for (const input of [{ params: { userId: id } }, { query: { user: id } }, { body: {} }, { querystring: 'user='+id }]) {
    assert.throws(() => validateLmsInput('getLmsMeMembership', input));
  }
  for (const value of [true, false]) assert.doesNotThrow(() =>
    validateLmsValue(LMS_SCHEMAS.LmsMeMembershipResponse, { data: { hasStudentEnrolment: value } }));
  for (const data of [{}, { hasStudentEnrolment: 'true' }, { hasStudentEnrolment: true, studentClassIds: [id] }]) {
    assert.throws(() => validateLmsValue(LMS_SCHEMAS.LmsMeMembershipResponse, { data }));
  }
});

for (const [name, mutate] of Object.entries({
  'membership role mapping': s => { s.catalogue.roles.find(r => r.id === 'role.tutor').functionIds = []; },
  'membership response': s => { s.spec.components.schemas.LmsMeMembershipResponse.properties.data.properties.hasStudentEnrolment.type = 'string'; },
  'membership scope': s => { s.registry = s.registry.replace('"GET:/api/v1/lms/me/membership"', '"GET:/removed-membership"'); },
  'membership inventory': s => { s.inventory.lms.served = s.inventory.lms.served.filter(r => r.catalogueUrl !== 'GET:/api/v1/lms/me/membership'); },
})) test(`drift refuses ${name}`, () => {
  const copy = inactiveSnapshot();
  assert.doesNotThrow(() => checkContract(copy));
  mutate(copy);
  assert.throws(() => checkContract(copy));
});


test('membership exact admission policies refuse reordering and foreign application binding', () => {
  for (const mutate of [
    route => { route.config = route.config.replace('application: "lms"', 'application: "csrm"'); },
    route => { route.config = route.config.replace('global::idambox-function-api', 'global::lms-record-scope'); },
    route => { route.config = route.config.replace('idambox-keycloak', 'other-auth'); },
  ]) {
    const copy = inactiveSnapshot();
    const route = copy.routes['apps/backend/src/api/lms-class/routes/academic.ts'].find(r => r.path === '/v1/lms/me/membership');
    assert.ok(route);
    mutate(route);
    assert.throws(() => checkContract(copy), /Membership admission order drift/);
  }
});

// Synthetic activation never writes a route, grant, contract or approval record.
const detailKey = 'GET:/api/v1/lms/online_tests/{testId}';
const detailFile = 'apps/backend/src/api/lms-online-test/routes/attempts.ts';
const detailConfig = {
  auth: { strategies: ['idambox-keycloak'] }, policies: [
    { name: 'global::idambox-app-enabled', config: { application: 'lms' } },
    { name: 'global::idambox-function-api', config: { application: 'lms', operation: detailKey } },
    { name: 'global::lms-record-scope', config: { operation: detailKey } },
  ],
};
const activation = {
  route: s => s.routes[detailFile].push({ method: 'GET', path: '/v1/lms/online_tests/:testId',
    handler: 'attempts.getOnlineTest', config: JSON.stringify(detailConfig) }),
  specification: s => {
    const op = structuredClone(s.spec.paths['/v1/lms/online_tests/{testId}/preview'].get);
    Object.assign(op, { operationId: 'lms/get-online-test', 'x-lms-scope': TEST_DETAIL.scope });
    op.responses['200'].content['application/json'].schema.$ref = '#/components/schemas/LmsGetOnlineTestResponse';
    delete op.responses['404']; delete op.responses['409'];
    s.spec.paths['/v1/lms/online_tests/{testId}'] = { get: op };
  },
  'specification envelope': s => { s.spec.components.schemas.LmsGetOnlineTestResponse = structuredClone(TEST_DETAIL_RESPONSE); },
  'runtime envelope': s => { s.schemas.LmsGetOnlineTestResponse = structuredClone(TEST_DETAIL_RESPONSE); },
  input: s => { s.inputs['lms/get-online-test'] = { parameters: structuredClone(TEST_DETAIL.parameters), query: structuredClone(TEST_DETAIL.query), request: null }; },
  grant: s => s.catalogue.functionApis.push({ id: 'functionApi.tests.getOnlineTest', url: detailKey, functionId: 'function.tests.tests' }),
  'function relation': s => s.catalogue.functions.find(f => f.id === 'function.tests.tests').functionApiIds.push('functionApi.tests.getOnlineTest'),
  descriptor: s => { s.registry += '\n  "GET:/api/v1/lms/online_tests/{testId}": d({ resource: "online-test", kind: "entity", params: ["testId"], student: "student-test" }),'; },
  inventory: s => s.inventory.lms.served.push({ method: 'GET', path: '/api/v1/lms/online_tests/:testId', catalogueUrl: detailKey,
    apiName: 'lms-online-test', routerFile: 'lms-online-test/routes/attempts.ts', handler: 'api::lms-online-test.attempts.getOnlineTest',
    authStrategies: ['idambox-keycloak'], policyOperation: null, policyConfig: null,
    functionApiIds: ['functionApi.tests.getOnlineTest'], roleIds: ['role.student'], specOperationId: 'lms/get-online-test' }),
};
const activated = () => {
  const copy = structuredClone(snapshot);
  for (const add of Object.values(activation)) add(copy);
  const detailRow = repositorySnapshot().matrixSource.split('\n').find(line => line.includes('"row": "test-detail"'));
  assert.ok(detailRow);
  copy.matrixSource = copy.matrixSource.replace('\n];', `\n${detailRow}\n];`);
  return copy;
};
test('only the complete approved test-detail addition composes with the unchanged ledger', () => {
  const copy = activated();
  const legacy = structuredClone(copy.ledger);
  const shell = structuredClone(copy.shell);
  const result = checkContract(copy, { complete: true });
  assert.equal(result.operations, 49);
  assert.equal(result.schemas, 95);
  assert.equal(result.testDetail.operationId, 'lms/get-online-test');
  assert.deepEqual(copy.ledger, legacy);
  assert.deepEqual(copy.shell, shell);
  assert.equal(checkContract(snapshot, { complete: true }).testDetail, null);
});
for (const name of Object.keys(activation)) {
  test(`test-detail refuses isolated ${name} activation`, () => {
    const copy = structuredClone(snapshot); activation[name](copy);
    assert.throws(() => checkContract(copy), /Partial test-detail activation/);
  });
  test(`test-detail refuses complete activation missing ${name}`, () => {
    const copy = structuredClone(snapshot);
    for (const [key, add] of Object.entries(activation)) if (key !== name) add(copy);
    assert.throws(() => checkContract(copy), /Partial test-detail activation/);
  });
}
for (const [name, change] of Object.entries({
  pending: text => text.replace('Operator approval: approved', 'Operator approval: pending'),
  missing: () => null,
  'missing operator': text => text.replace(/^Approved by:.*$/m, ''),
  'missing date': text => text.replace('2026-11-12, in session', 'in session'),
  'invalid date': text => text.replace('2026-11-12, in session', '2026-02-30, in session'),
  'duplicate operator': text => text + '\nApproved by: other (operator), 2026-11-12, in session\n',
  'duplicate approval': text => text + '\nOperator approval: pending\n',
  'unrelated path': text => text.replaceAll('GET /api/v1/lms/online_tests/{testId}', 'GET /api/v1/lms/unrelated'),
  'unrelated operation': text => text.replaceAll('lms/get-online-test`', 'lms/unrelated`'),
  'unrelated grant': text => text.replaceAll('functionApi.tests.getOnlineTest', 'functionApi.tests.unrelated'),
})) test(`test-detail refuses ${name} approval`, () => {
  for (const copy of [structuredClone(snapshot), activated()]) {
    copy.testDetailApproval = change(copy.testDetailApproval);
    assert.throws(() => checkContract(copy), /Test-detail approval/);
  }
});
for (const [name, change] of Object.entries({
  handler: s => { s.routes[detailFile].at(-1).handler = 'attempts.previewOnlineTest'; },
  'foreign application': s => { s.routes[detailFile].at(-1).config = JSON.stringify(detailConfig).replaceAll('"lms"', '"csrm"'); },
  'reordered policies': s => { const c = structuredClone(detailConfig); c.policies.reverse(); s.routes[detailFile].at(-1).config = JSON.stringify(c); },
  'missing identity': s => { const c = structuredClone(detailConfig); c.auth = false; s.routes[detailFile].at(-1).config = JSON.stringify(c); },
  'extra policy': s => { const c = structuredClone(detailConfig); c.policies.push(c.policies[0]); s.routes[detailFile].at(-1).config = JSON.stringify(c); },
  'extra method': s => { s.spec.paths[TEST_DETAIL.specPath].post = structuredClone(s.spec.paths[TEST_DETAIL.specPath].get); },
  'wrong operation': s => { s.spec.paths[TEST_DETAIL.specPath].get.operationId = 'lms/unrelated'; },
  'query input': s => { s.inputs[TEST_DETAIL.operationId].query.properties.populate = { type: 'string' }; },
  'body input': s => { s.spec.paths[TEST_DETAIL.specPath].get.requestBody = {}; },
  'unsafe envelope': s => { s.schemas.LmsGetOnlineTestResponse.properties.data.$ref = '#/components/schemas/LmsOnlineTestTutorPreviewSafe'; },
  'old schema change': s => { s.schemas.LmsOnlineTestSafe.properties.explanation = { type: 'string' }; },
  'tutor grant': s => { s.catalogue.functions.find(f => f.id === TEST_DETAIL.functionId).roleIds.push('role.tutor'); },
  'foreign function': s => { s.catalogue.functionApis.at(-1).functionId = 'function.tests.tutor_insights'; },
  'duplicate grant': s => { s.catalogue.functionApis.push(structuredClone(s.catalogue.functionApis.at(-1))); },
  'tutor scope': s => { s.registry = s.registry.replace('student: "student-test"', 'student: "student-test", tutor: "tutored-module-test"'); },
  'wrong scope parameter': s => { s.registry = s.registry.replace('params: ["testId"], student: "student-test"', 'params: [], student: "student-test"'); },
  'wrong inventory': s => { s.inventory.lms.served.at(-1).roleIds.push('role.tutor'); },
  'arbitrary operation beside addition': s => { s.spec.paths['/v1/lms/unrelated'] = { get: { operationId: 'lms/unrelated' } }; },
  'historical approval projection drift': s => { s.shell.operations[0].response.properties.data.properties.hasStudentEnrolment.type = 'string'; },
})) test(`activated test-detail refuses ${name}`, () => {
  const copy = activated(); change(copy);
  assert.throws(() => checkContract(copy));
});

for (const [name, mutate] of Object.entries({
  'arbitrary registry operation': s => { s.registry += '\n"GET:/api/v1/lms/unrelated": d({ resource: "online-test", kind: "entity", params: [] }),'; },
  'arbitrary inventory operation': s => { s.inventory.lms.served.push({ catalogueUrl: 'GET:/api/v1/lms/unrelated' }); },
  'arbitrary grant': s => { s.catalogue.functionApis.push({ id: 'unrelated', url: 'GET:/api/v1/lms/unrelated' }); },
  'missing historical inventory': s => { s.inventory.lms.served.pop(); },
})) test(`legacy and composed ledgers refuse ${name}`, () => {
  for (const copy of [structuredClone(snapshot), activated()]) {
    mutate(copy); assert.throws(() => checkContract(copy));
  }
});

// Load only test-helper declarations; no database, token service or socket is started.
const runtimeSource = readFileSync(new URL('../../apps/backend/tests/helpers/lms-endpoint-runtime.ts', import.meta.url), 'utf8');
const loadRouteReader = contract => {
  const compiled = ts.transpileModule(runtimeSource, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  const module = { exports: {} };
  const helperRequire = name => {
    if (name === 'node:child_process') return { execFileSync: () => JSON.stringify(checkContract(contract)) };
    if (name.startsWith('node:')) return require(name);
    return {};
  };
  const dirname = fileURLToPath(new URL('../../apps/backend/.tmp/tests-dist/tests/helpers/', import.meta.url));
  vm.runInThisContext(`(function(exports, module, require, __dirname) { ${compiled}\n})`)(module.exports, module, helperRequire, dirname);
  return module.exports;
};

test('runtime route reader admits exactly the historical private/public and shell routes while inactive', () => {
  const reader = loadRouteReader(snapshot);
  assert.equal(reader.readApprovedTestDetailOperation(), null);
  for (const [file, rows] of Object.entries(snapshot.routes)) {
    const parts = file.match(/api\/(lms-[^/]+)\/routes\/([^/]+)\.ts$/);
    if (!parts) continue;
    for (const route of rows) {
      const config = vm.runInThisContext(`(${route.config})`);
      assert.doesNotThrow(() => reader.assertReviewedLmsRoute(parts[1], parts[2], { ...route, config }));
    }
  }
  assert.throws(() => reader.assertReviewedLmsRoute('lms-online-test', 'attempts', {
    method: 'GET', path: '/v1/lms/online_tests/:testId', handler: 'attempts.getOnlineTest', config: detailConfig,
  }), /Unreviewed LMS route/);
});

test('runtime route reader admits approved activation and refuses policy, handler and application drift', () => {
  const reader = loadRouteReader(activated());
  const route = { method: 'GET', path: '/v1/lms/online_tests/:testId', handler: 'attempts.getOnlineTest', config: detailConfig };
  assert.doesNotThrow(() => reader.assertReviewedLmsRoute('lms-online-test', 'attempts', route));
  const mounted = structuredClone(route);
  mounted.config.auth.scope = ['api::lms-online-test.attempts.getOnlineTest'];
  assert.doesNotThrow(() => reader.assertReviewedLmsRoute('lms-online-test', 'attempts', mounted, true));
  for (const change of [
    r => { r.handler = 'attempts.previewOnlineTest'; },
    r => { r.path = '/v1/lms/unrelated'; },
    r => { r.config.policies.reverse(); },
    r => { r.config.auth.strategies = ['other']; },
    r => { r.config.policies[0].config.application = 'csrm'; },
    r => { r.config.policies[1].config.operation = 'GET:/api/v1/lms/unrelated'; },
  ]) {
    const copy = structuredClone(route); change(copy);
    assert.throws(() => reader.assertReviewedLmsRoute('lms-online-test', 'attempts', copy));
  }
  const partial = structuredClone(snapshot); activation.route(partial);
  assert.throws(() => loadRouteReader(partial), /Partial test-detail activation/);
});

test('test-detail descriptor accepts the existing TEST constant only with the exact reviewed value', () => {
  const copy = activated();
  copy.registry = copy.registry.replace('params: ["testId"], student: "student-test"', 'params: TEST, student: "student-test"');
  assert.doesNotThrow(() => checkContract(copy));
  copy.registry = copy.registry.replace('const TEST = ["testId"]', 'const TEST = ["attemptId"]');
  assert.throws(() => checkContract(copy), /Test-detail descriptor drift/);
});


test('installed test-detail activation verifies all contract and matrix surfaces', () => {
  const result = checkContract(repositorySnapshot(), { complete: true });
  assert.equal(result.status, 'contract verified');
  assert.deepEqual(result.testDetail, TEST_DETAIL);
  // Phase 16 adds one operation and three schemas (LmsOwnTestState, LmsOnlineTestResultDefinition, the topic response).
  // Phase 17 adds each active item's new operation and schemas.
  const p17 = result.phase17.map(item => PHASE17_ITEMS[item]);
  // Phase 19 adds four operations and six schemas.
  const p19 = result.phase19.map(item => PHASE19_ITEMS[item]);
  assert.equal(result.operations, 49 + EXAM_ROWS.length + 1 + p17.filter(item => item.operation).length + p19.length + result.phase20Operations.length);
  assert.equal(result.schemas, 95 + Object.keys(EXAM_SCHEMAS).length + 3 + p17.reduce((n, item) => n + Object.keys(item.added ?? {}).length, 0)
    + p19.reduce((n, item) => n + Object.keys(item.added).length, 0) + result.phase20.reduce((n, key) => n + Object.keys(PHASE20_ITEMS[key].added ?? {}).length, 0));
});

test('Phase 17: installed items compose only with their record approval lines, and the inverse restores the inactive state', () => {
  const live = () => repositorySnapshot();
  const result = checkContract(live(), { complete: true });
  assert.ok(result.phase17.length > 0, 'at least one Phase 17 item is installed');
  const inactive = withoutPhase17(live(), QUEUE_ADDITION);
  inactive.phase17Approval = null; inactive.phase17AmendApproval = null;
  assert.deepEqual(checkContract(inactive, { complete: true }).phase17, [], 'nothing installed needs no approval');
  const workspace = result.phase17.some(item => PHASE17_ITEMS[item].record === 'workspace');
  const key = workspace ? 'phase17Approval' : 'phase17AmendApproval';
  const message = workspace ? /Phase 17 workspace approval missing or malformed/ : /Phase 17 amend approval missing or malformed/;
  for (const approval of [null, 'Operator approval: pending',
    text => text.replace(/^Operator approval: .*$/m, 'Operator approval: rejected — vanbui — 2026-11-27 — as written'),
    text => text.replace(/^Operator approval: .*$/m, 'Operator approval: approved — vanbui — 27/11/2026 — as written'),
    text => `${text}\nOperator approval: approved — vanbui — 2026-11-27 — as written\n`]) {
    const copy = live();
    copy[key] = typeof approval === 'function' ? approval(copy[key]) : approval;
    assert.throws(() => checkContract(copy), message);
  }
  if (result.phase17.includes('3')) {
    const partial = live();
    delete partial.inputs['lms/list-writing-submissions'].query.properties.sort;
    assert.throws(() => checkContract(partial), /Partial Phase 17 item 3 activation|Input validator drift/);
    const widened = live();
    widened.spec.components.schemas.LmsWritingSubmissionTutorListRow.properties.extra = { type: 'string' };
    widened.schemas.LmsWritingSubmissionTutorListRow.properties.extra = { type: 'string' };
    assert.throws(() => checkContract(widened), /drift/);
  }
});

test('Phase 16: the six approved items compose only with the single approval line of the record', () => {
  const live = () => repositorySnapshot();
  const result = checkContract(live(), { complete: true });
  assert.deepEqual(result.phase16, [1, 2, 4, 5]);
  assert.deepEqual(result.phase16Operations.map(row => row.operationId), [PRACTICE_TOPICS.operationId]);
  const inactive = withoutPhase16(withoutPhase20(live()));
  inactive.phase16Approval = null;
  assert.deepEqual(checkContract(inactive).phase16, [], 'nothing installed needs no approval');
  for (const approval of [null, 'Operator approval: pending',
    s => s.replace(/^Operator approval: .*$/m, 'Operator approval: rejected — vanbui — 2026-11-27 — as written'),
    s => s.replace(/^Operator approval: .*$/m, 'Operator approval: approved — vanbui — 2026-11-27 — with amendments'),
    s => s.replace(/^Operator approval: .*$/m, 'Operator approval: approved — vanbui — 27/11/2026 — as written'),
    s => `${s}
Operator approval: approved — vanbui — 2026-11-27 — as written
`]) {
    const copy = live();
    copy.phase16Approval = typeof approval === 'function' ? approval(copy.phase16Approval) : approval;
    assert.throws(() => checkContract(copy), /Phase 16 approval missing or malformed/);
  }
  const heading = live(); heading.phase16Approval = heading.phase16Approval.replace(/^Operator approval: .*$/m, '');
  assert.throws(() => checkContract(heading), /Phase 16 approval missing or malformed/, 'an Approved heading alone is not approval');
  const drift = live(); drift.phase16Approval = drift.phase16Approval.replaceAll('`lms/list-practice-topics`', '`lms/other`');
  assert.throws(() => checkContract(drift), /Phase 16 record drift/);
});

for (const [name, mutate] of Object.entries({
  'item 1 runtime only': s => { delete s.schemas.LmsOwnTestState; },
  'item 1 response only': s => { delete s.spec.components.schemas.LmsListOnlineTestsResponse.properties.data.items.properties.ownAttempt; },
  'item 2 route only': s => { for (const file of PRACTICE_TOPICS.routeFiles) s.routes[file] = s.routes[file].filter(r => r.handler !== PRACTICE_TOPICS.handler); },
  'item 2 grant only': s => { s.catalogue.functionApis = s.catalogue.functionApis.filter(api => api.id !== PRACTICE_TOPICS.functionAPI); },
  'item 2 practice filter only': s => { delete s.inputs['lms/get-practice'].query.properties.review; },
  'item 4 runtime only': s => { delete s.schemas.LmsGetScoreTrendResponse.properties.data.items.properties.test; },
  'item 5 submit input only': s => { delete s.inputs['lms/submit-online-test-attempt'].request.schema.properties.data.properties.submissionOrigin; },
})) test(`Phase 16 refuses partial activation: ${name}`, () => {
  const copy = repositorySnapshot(); mutate(copy);
  assert.throws(() => checkContract(copy), /Partial Phase 16 item \d activation/);
});

for (const [name, mutate] of Object.entries({
  'a widened own state': s => { for (const schemas of [s.spec.components.schemas, s.schemas]) schemas.LmsOwnTestState.oneOf[0].properties.state.enum.push('EXPIRED'); },
  'an extra own-state field': s => { for (const schemas of [s.spec.components.schemas, s.schemas]) schemas.LmsOwnTestState.oneOf[2].properties.answers = { type: 'array' }; },
  'a widened submission origin': s => { s.inputs['lms/submit-online-test-attempt'].request.schema.properties.data.properties.submissionOrigin.enum.push('FORCED'); },
  'a seventh practice filter': s => { s.inputs['lms/get-practice'].query.properties.studentId = { type: 'string' }; },
  'a seventh schema': s => { s.spec.components.schemas.LmsPhase16Extra = { type: 'object' }; s.schemas.LmsPhase16Extra = { type: 'object' }; },
  'an unbounded topic page': s => { for (const schemas of [s.spec.components.schemas, s.schemas]) delete schemas.LmsListPracticeTopicsResponse.properties.meta.properties.pagination.properties.pageSize.maximum; },
  'a Tutor topic grant': s => { s.catalogue.functions.find(fn => fn.id === 'function.practice.practice').roleIds.push('role.tutor'); },
  'a topic inventory handler': s => { s.inventory.lms.served.find(row => row.specOperationId === PRACTICE_TOPICS.operationId).handler = 'api::lms-question-set.practice.getPractice'; },
  'a topic scope descriptor': s => { s.registry = s.registry.replace('student: "enrolled-practice-topics"', 'student: "own-practice-sets"'); },
})) test(`Phase 16 refuses ${name}`, () => {
  const copy = repositorySnapshot(); mutate(copy);
  assert.throws(() => checkContract(copy, { complete: true }));
});

test('exam activation requires approval and exactly four header-only operations and two response schemas', () => {
  const live = () => repositorySnapshot();
  assert.equal(checkContract(live(), { complete: true }).exams.length, 4);
  for (const mutate of [
    s => { s.examApproval = 'Operator approval: pending'; },
    s => { delete s.spec.paths['/v1/lms/exam/session']; },
    s => { delete s.inputs['lms/save-exam-attempt']; },
    s => { s.spec.paths['/v1/lms/exam/attempt'].post.security = [{ idamboxKeycloakBearer: [] }]; },
    s => { s.spec.paths['/v1/lms/exam/session'].get.parameters[0].in = 'query'; },
    s => { s.spec.components.schemas.LmsExamSubmitResponse.properties.data.properties.score = { type: 'number' }; },
    s => { s.routes[EXAM_ROWS[0].routeFiles[0]][0].config = '{ auth: false, policies: [] }'; },
  ]) {
    const s = live(); mutate(s); assert.throws(() => checkContract(s));
  }
});

test('the approved queue input composes only with its approved record and refuses partial or altered activation', () => {
  const live = () => repositorySnapshot();
  assert.equal(checkContract(live()).status, 'contract verified');
  const unapproved = live();
  unapproved.queueApproval = unapproved.queueApproval.replace(/^Operator approval: .*$/m, 'Operator approval: pending');
  assert.throws(() => checkContract(unapproved), /Queue approval missing or malformed/);
  const missing = live(); missing.queueApproval = null;
  assert.throws(() => checkContract(missing), /Queue approval missing or malformed/);
  const partial = live(); delete partial.inputs['lms/list-writing-submissions'].query.properties.queue;
  assert.throws(() => checkContract(partial), /Partial queue activation/);
  const widened = live(); widened.inputs['lms/list-writing-submissions'].query.properties.queue.enum.push('all');
  assert.throws(() => checkContract(widened), /Input validator drift/);
  const other = live(); other.spec.paths['/v1/lms/writing_submissions'].get.parameters.push({ name: 'status', in: 'query', required: false, schema: { type: 'string' } });
  assert.throws(() => checkContract(other), /Existing operation changed|Parameter drift/);
});

test('the approved feedback request contract composes only with its approved record and refuses partial or altered activation', () => {
  const live = () => repositorySnapshot();
  assert.deepEqual(Object.keys(checkContract(live()).feedback.schemas).sort(),
    ['LmsGetLatestWritingFeedbackResponse', 'LmsRequestWritingFeedbackRequest', 'LmsRequestWritingFeedbackResponse']);
  const unapproved = live();
  unapproved.feedbackApproval = unapproved.feedbackApproval.replace(/^Operator approval: .*$/m, 'Operator approval: pending');
  assert.throws(() => checkContract(unapproved), /Feedback approval missing or malformed/);
  const missing = live(); missing.feedbackApproval = null;
  assert.throws(() => checkContract(missing), /Feedback approval missing or malformed/);
  const drifted = live(); drifted.feedbackApproval = drifted.feedbackApproval.replace('"dead-letter"', '"failed"');
  assert.throws(() => checkContract(drifted), /Feedback approval contract drift/);
  const partial = live(); delete partial.spec.paths['/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs'].post.responses['202'];
  assert.throws(() => checkContract(partial), /Partial feedback request activation/);
  const widened = live();
  widened.inputs['lms/request-writing-feedback'].request.schema.properties.data.oneOf[1].properties.force = { type: 'boolean' };
  assert.throws(() => checkContract(widened), /Input validator drift/);
  const status = live(); status.spec.components.schemas.LmsRequestWritingFeedbackResponse.properties.data.properties.status.enum.push('failed');
  assert.throws(() => checkContract(status), /Schema\/projection drift|Shared schema drift/);
  const latest = live(); latest.spec.components.schemas.LmsGetLatestWritingFeedbackResponse.properties.data.anyOf[0].properties.status = { type: 'string', enum: ['pending'] };
  assert.throws(() => checkContract(latest), /Schema\/projection drift/);
  const projection = live(); projection.spec.paths['/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs'].post['x-lms-projection'] = 'job';
  assert.throws(() => checkContract(projection), /Projection\/scope drift/);
  const conflict = live(); delete conflict.spec.paths['/v1/lms/writing_submissions/{submissionId}/ai_feedback_jobs'].post.responses['409'];
  assert.throws(() => checkContract(conflict), /Error drift 32\/409/);
});

test('the approve response passwordSetup field is accepted only with amendment 2 question 2 approved', () => {
  const snapshot = repositorySnapshot();
  assert.equal(checkContract(snapshot).status, 'contract verified');
  for (const approval of [null, snapshot.passwordSetupApproval.replace(/^Operator approval: .*$/m, 'Operator approval: pending'),
    snapshot.passwordSetupApproval.replace('question 2: A', 'question 2: B')]) {
    assert.throws(() => checkContract({ ...snapshot, passwordSetupApproval: approval }), /Password-setup response approval/);
  }
  const without = structuredClone(snapshot);
  delete without.spec.components.schemas.LmsAdminApproveEnrolmentResponse.properties.data.properties.passwordSetup;
  assert.throws(() => checkContract(without), /drift|changed/);
});

test('Phase 19: the four items compose only with both approval lines, refuse partial activation, and the inverse restores the inactive state', () => {
  const live = () => repositorySnapshot();
  const result = checkContract(live(), { complete: true });
  assert.deepEqual(result.phase19, ['3', '4', '5', '6']);
  assert.deepEqual(result.phase19Operations.map(row => row.operationId), Object.values(PHASE19_ITEMS).map(item => item.operation.operationId));
  const inactive = withoutPhase19(live());
  inactive.phase19Approval = null; inactive.phase19MaintenanceApproval = null;
  assert.deepEqual(checkContract(inactive, { complete: true }).phase19, [], 'nothing installed needs no approval');
  for (const [key, line] of [['phase19Approval', /Phase 19 timetable approval missing or malformed/], ['phase19MaintenanceApproval', /Phase 19 maintenance approval missing or malformed/]]) {
    const unapproved = live();
    unapproved[key] = unapproved[key].replace(/^Operator approval: .*$/m, 'Operator approval: pending');
    assert.throws(() => checkContract(unapproved), line);
  }
  const partial = live();
  delete partial.inputs['lms/list-own-attendance'];
  assert.throws(() => checkContract(partial), /Partial Phase 19 item 6 activation/);
  const widened = live();
  const tutor = widened.catalogue.roles.find(role => role.id === 'role.tutor');
  tutor.functionIds.push('function.attendance.own');
  widened.catalogue.functions.find(fn => fn.id === 'function.attendance.own').roleIds.push('role.tutor');
  assert.throws(() => checkContract(widened), /Phase 19 (?:Function|function)/);
});

// A synthetic unmounted row keeps pending-work refusal covered after the last operation mounts.
function pendingExportSnapshot() {
  const s = currentRepositorySnapshot();
  const id = 'lms/admin-export-results';
  s.phase21Status[id] = 'pending';
  s.routes['apps/backend/src/api/lms-class/routes/admin.ts'] = s.routes['apps/backend/src/api/lms-class/routes/admin.ts'].filter(route => route.handler !== 'admin.exportResults');
  s.inventory.lms.served = s.inventory.lms.served.filter(row => row.specOperationId !== id);
  if (!s.inventory.lms.specOnly.some(row => row.operationId === id)) s.inventory.lms.specOnly.push({ method: 'POST', path: '/api/v1/lms/admin/exports/results', operationId: id,
    reason: 'approved Phase 21 LMS operation (ledger row admin-export-results), pending implementation by plan 21-21' });
  return s;
}

// Register mode is deliberate here: the host regenerates the served inventory after HTTP proof.
// Inventory enforcement remains independently covered in phase21-register.test.mjs.
test('Phase 21: closed approved register stages 49 rows and complete parity refuses pending work', () => {
  const s = currentRepositorySnapshot();
  const result = checkContract(s, { inventoryRequired: false });
  assert.equal(result.phase21Operations.length, 49);
  assert.equal(new Set(result.phase21Operations.map(row => row.functionAPI)).size, 49);
  assert.equal(result.pending.length, 49 - result.phase21ServedOperations.length);
  assert.throws(() => checkContract(pendingExportSnapshot(), { complete: true, inventoryRequired: false }), /Pending implementation/);
});

const phase21Mutations = {
  'operation removed': s => { delete s.spec.paths['/v1/lms/admin/people'].get; },
  'operation added': s => { s.spec.paths['/v1/lms/admin/secret'] = { get: { operationId: 'lms/admin-secret' } }; },
  'duplicate public id': s => { s.spec.paths['/v1/lms/admin/people'].get.operationId = 'lms/admin-list-enrolments'; },
  'wrong parameter': s => { s.spec.paths['/v1/lms/admin/people/{personId}'].get.parameters[0].schema.type = 'integer'; },
  'wrong branch': s => { s.spec.paths['/v1/lms/admin/people'].get['x-lms-scope'].student = 'self'; },
  'wrong field': s => { s.inputs['lms/admin-reject-enrolment'].request.schema.properties.data.properties.actor = { type: 'string' }; },
  'create 200': s => { const op = s.spec.paths['/v1/lms/admin/classes'].post; op.responses['200'] = op.responses['201']; delete op.responses['201']; },
  'wrong export MIME': s => { delete s.spec.paths['/v1/lms/admin/exports/roster'].post.responses['200'].content['text/csv; charset=utf-8']; },
  'multipart JSON': s => { const op = s.spec.paths['/v1/lms/admin/imports/preview'].post; op.requestBody.content = { 'application/json': {} }; },
  'served route removed': s => { s.routes['apps/backend/src/api/lms-enrolment/routes/admin.ts'] = []; },
  'pending inventory removed': s => { s.inventory.lms.specOnly = s.inventory.lms.specOnly.filter(row => row.operationId !== 'lms/admin-export-results'); },
  'served row marked pending': s => { s.phase21Status['lms/admin-list-enrolments'] = 'pending'; },
  'pending falsely served': s => { s.phase21Status['lms/admin-export-results'] = 'served'; },
  'roll session version substitution': s => { s.spec.paths['/v1/lms/admin/sessions/{sessionId}/roll'].put['x-lms-version-source'] = 'Session.updatedAt'; },
  'broader nullable W': s => { s.inputs['lms/admin-reject-enrolment'].request.schema.properties.data.properties.expectedUpdatedAt.type = ['string', 'null']; },
  'roll null removed': s => { s.inputs['lms/admin-correct-session-roll'].request.schema.properties.data.properties.expectedUpdatedAt.type = 'string'; },
  'no-store missing': s => { delete s.spec.paths['/v1/lms/admin/people'].get.responses['200'].headers['Cache-Control']; },
};
for (const [name, mutate] of Object.entries(phase21Mutations)) test(`Phase 21 drift refuses ${name}`, () => {
  const s = name.startsWith('pending ') ? pendingExportSnapshot() : currentRepositorySnapshot(); mutate(s); assert.throws(() => checkContract(s, { inventoryRequired: false }));
});

test('Phase 21 input validation keeps strict envelopes, UTC instants, UUIDs, nullable roll-only version and legacy approval', () => {
  const body = { data: { expectedUpdatedAt: '2026-12-06T00:00:00.000Z', requestId: '12345678-1234-1234-1234-123456789abc', reason: 'Reviewed' } };
  const params = { enrolmentId: id };
  assert.doesNotThrow(() => validateLmsInput('lms/admin-reject-enrolment', { params, body }));
  for (const data of [{ ...body.data, actor: id }, { ...body.data, requestId: 'bad' }, { ...body.data, expectedUpdatedAt: null },
    { ...body.data, expectedUpdatedAt: '2026-12-06T01:00:00+01:00' }, { ...body.data, reason: ' ' }]) {
    assert.throws(() => validateLmsInput('lms/admin-reject-enrolment', { params, body: { data } }));
  }
  assert.doesNotThrow(() => validateLmsInput('lms/admin-correct-session-roll', { params: { sessionId: id }, body: { data: { ...body.data, expectedUpdatedAt: null, entries: [] } } }));
  assert.doesNotThrow(() => validateLmsInput('lms/legacy-admin-approve-enrolment', { params, body: { data: {} } }));
});

for (const [name, mutate] of Object.entries({
  'Function owner': s => { s.catalogue.functionApis.find(api => api.id === 'functionApi.admin.listPeople').functionId = 'function.profile.profile'; },
  'descriptor branch': s => { s.registry = s.registry.replace('"admin":"admin-people"', '"student":"self"'); },
  'descriptor parameter': s => { s.registry = s.registry.replace('"params":["enrolmentId"]', '"params":["personId"]'); },
  'birthright Role': s => { s.catalogue.roles.find(role => role.id === 'role.lms_administrator').birthright = true; },
})) test(`Phase 21 closed catalogue refuses ${name}`, () => { const s = name.startsWith('pending ') ? pendingExportSnapshot() : currentRepositorySnapshot(); mutate(s); assert.throws(() => checkContract(s, { inventoryRequired: false })); });

test('Phase 21: subtracting the closed delta preserves both distinct catalogue histories byte-for-byte canonically', async () => {
  const { withoutPhase21Catalogue } = await import('./phase21-contract.mjs');
  const { canonical } = await import('./verify-phase4-contract-batch.mjs');
  const { createHash } = await import('node:crypto');
  const files = [
    ['apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json', [4, 30, 113], '06db98af9659f06e47c28178e608d8b26c612c02cafa1f79fd2eb97fc2156745'],
    ['docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json', [3, 23, 87], 'c1d095b065f143ed8860dd5d714654c479f060ca4007fd11b07c063056f898d2'],
  ];
  for (const [file, counts, digest] of files) {
    const current = JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'));
    assert.deepEqual([current.roles.length, current.functions.length, current.functionApis.length], counts);
    assert.equal(createHash('sha256').update(canonical(withoutPhase21Catalogue(current))).digest('hex'), digest);
  }
});

test('Phase 21 complete parity refuses a second installed registration for each early owner', () => {
  const live = currentRepositorySnapshot();
  const result = checkContract(live, { complete: true });
  const owners = {
    'list-classes': '21-04', 'get-references': '21-04', 'list-sessions': '21-05',
    'list-audit-events': '21-03', 'get-learner-history': '21-03',
  };
  for (const [name, owner] of Object.entries(owners)) {
    const row = result.phase21Operations.find(row => row.operationId === `lms/admin-${name}`);
    assert.equal(row.ownerPlan, owner);
    const s = structuredClone(live);
    const route = s.routes[row.routeFiles[0]].find(route => servesOperation(row, route));
    assert.ok(route);
    s.routes['duplicate-admin-registration.ts'] = [structuredClone(route)];
    assert.throws(() => checkContract(s, { complete: true }), /Phase 21 served route missing/);
  }
});

test('Phase 21 complete parity refuses an Admin Function granted to another Role', () => {
  const s = currentRepositorySnapshot();
  assert.doesNotThrow(() => checkContract(s, { complete: true }));
  s.catalogue.roles.find(role => role.id === 'role.student').functionIds.push('function.admin.people');
  assert.throws(() => checkContract(s, { complete: true }), /Phase 21 Admin grant leakage/);
});

function mediaSnapshot() {
  const s = currentRepositorySnapshot();
  s.spec.paths[EXAM_MEDIA_PATH] = structuredClone(EXAM_MEDIA_SPEC);
  s.inputs[EXAM_MEDIA_ID] = structuredClone(EXAM_MEDIA_INPUT);
  s.examTokenPolicy = EXAM_MEDIA_MATCHER;
  s.routes[EXAM_MEDIA_ROUTE] = s.routes[EXAM_MEDIA_ROUTE].filter(r => r.path !== '/v1/lms/exam/files/:fileId');
  s.routes[EXAM_MEDIA_ROUTE].push({ method: 'GET', path: '/v1/lms/exam/files/:fileId', handler: 'exam.file', config: `{ auth: false, policies: [
    { name: 'global::idambox-app-enabled', config: { application: 'lms' } }, 'global::lms-exam-token' ] }` });
  return s;
}
test('exam media is one independently approved non-Admin addition', () => {
  const s = mediaSnapshot(), result = checkContract(s, { inventoryRequired: false });
  assert.deepEqual(result.examMediaOperations.map(row => row.operationId), [EXAM_MEDIA_ID]);
  assert.equal(result.phase21Operations.length, 49);
  assert.equal(result.phase21ServedOperations.length, 49);
});
const mediaMutations = {
  'missing approval': s => { s.examMediaApproval = null; },
  'unapproved record': s => { s.examMediaApproval = s.examMediaApproval.replaceAll('approved as written', 'pending'); },
  'second media path': s => { s.spec.paths['/v1/lms/exam/images/{fileId}'] = structuredClone(EXAM_MEDIA_SPEC); },
  'wrong path': s => { s.spec.paths['/v1/lms/exam/file/{fileId}'] = s.spec.paths[EXAM_MEDIA_PATH]; delete s.spec.paths[EXAM_MEDIA_PATH]; },
  'extra method': s => { s.spec.paths[EXAM_MEDIA_PATH].post = s.spec.paths[EXAM_MEDIA_PATH].get; },
  'query token': s => { s.spec.paths[EXAM_MEDIA_PATH].get.parameters.push({ name: 'token', in: 'query', schema: { type: 'string' } }); },
  'body': s => { s.spec.paths[EXAM_MEDIA_PATH].get.requestBody = { required: false }; },
  'login': s => { s.spec.paths[EXAM_MEDIA_PATH].get.security = [{ idamboxKeycloakBearer: [] }]; },
  'FunctionAPI': s => { s.catalogue.functionApis.push({ id: 'functionapi.lms.exam-file', url: 'GET:/api' + EXAM_MEDIA_PATH }); },
  'Admin row': s => { s.phase21Status[EXAM_MEDIA_ID] = 'served'; s.spec.paths[EXAM_MEDIA_PATH].get.operationId = 'lms/admin-get-exam-file'; },
  'broad matcher': s => { s.examTokenPolicy = s.examTokenPolicy.replace('{24}', '+'); },
  'policy order': s => { s.routes[EXAM_MEDIA_ROUTE].at(-1).config = '{ auth: true, policies: [] }'; },
  'wrong handler': s => { s.routes[EXAM_MEDIA_ROUTE].at(-1).handler = 'exam.session'; },
  'wrong binding': s => { s.spec.paths[EXAM_MEDIA_PATH].get['x-lms-scope'].binding = 'student'; },
  'SVG': s => { s.spec.paths[EXAM_MEDIA_PATH].get.responses['200'].content['image/svg+xml'] = { schema: { type: 'string' } }; },
  'missing no-store': s => { delete s.spec.paths[EXAM_MEDIA_PATH].get.responses['200'].headers['Cache-Control']; },
  'missing nosniff': s => { delete s.spec.paths[EXAM_MEDIA_PATH].get.responses['200'].headers['X-Content-Type-Options']; },
  'missing retry': s => { delete s.spec.paths[EXAM_MEDIA_PATH].get.responses['429'].headers; },
  'original envelope': s => { s.spec.paths['/v1/lms/exam/session'].get.parameters.push({ name: 'fileId', in: 'query' }); },
};
for (const [label, mutate] of Object.entries(mediaMutations)) test('exam media refuses ' + label, () => {
  const s = mediaSnapshot(); mutate(s); assert.throws(() => checkContract(s, { inventoryRequired: false }));
});
for (const key of ['operationId', 'tags', 'servers', 'security', 'parameters', 'x-lms-row', 'x-lms-scope', 'x-lms-projection', 'responses'])
  test('exam media refuses missing ' + key, () => {
    const s = mediaSnapshot(); delete s.spec.paths[EXAM_MEDIA_PATH].get[key];
    assert.throws(() => checkContract(s, { inventoryRequired: false }));
  });

const mediaDetailMutations = {
  'fileId pattern': op => { op.parameters[0].schema.pattern = '.*'; },
  'optional fileId': op => { op.parameters[0].required = false; },
  'numeric id': op => { op.parameters[0].schema.type = 'integer'; },
  'optional header': op => { op.parameters[1].required = false; },
  'header rename': op => { op.parameters[1].name = 'authorization'; },
  'binary schema': op => { op.responses['200'].content['image/png'].schema.format = 'uri'; },
  'no-store value': op => { op.responses['200'].headers['Cache-Control'].schema.const = 'public'; },
  'nosniff value': op => { op.responses['200'].headers['X-Content-Type-Options'].schema.const = 'sniff'; },
  'retry minimum': op => { op.responses['429'].headers['Retry-After'].schema.minimum = -1; },
};
for (const mime of ['image/png', 'image/jpeg', 'image/gif', 'image/webp']) mediaDetailMutations['missing ' + mime] = op => { delete op.responses['200'].content[mime]; };
for (const code of ['400', '404', '429', '503']) mediaDetailMutations['error ' + code] = op => { op.responses[code].content['application/json'].schema.$ref = '#/components/schemas/LmsExamSessionResponse'; };
for (const [name, mutate] of Object.entries(mediaDetailMutations)) test('exam media refuses ' + name, () => {
  const s = mediaSnapshot(); mutate(s.spec.paths[EXAM_MEDIA_PATH].get);
  assert.throws(() => checkContract(s, { inventoryRequired: false }));
});
