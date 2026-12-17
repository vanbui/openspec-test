import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accepted, contractProblems, serialiseRegister } from './check-lms-contract.mjs';
import { lmsOperations, operationProblems } from './lms-operations.mjs';
import { configurationOf, readSources, routesOf } from './lms-sources.mjs';

const sources = readSources();
const operation = (id) => sources.register.operations.find((entry) => entry.operationId === id);
const path = (copy, id) => copy.specification.paths[operation(id).path.slice('/api'.length)];
const published = (copy, id) => path(copy, id)[operation(id).method.toLowerCase()];
const route = (copy, id) => copy.routes[operation(id).routeFile].find((entry) => entry.handler === operation(id).handler);
const servedRow = (copy, id) => copy.served.served.find((row) => row.specOperationId === id);
const role = (copy, name) => copy.catalogue.roles.find((entry) => entry.name === name);
const ENROLMENT_RECORD = 'docs/contract-gaps/lms-student-test-detail.md';
const STARTUP = 'apps/backend/src/index.ts';

test('the repository keeps its LMS contract', () => {
  assert.deepEqual(contractProblems(sources), []);
});

/** Each change must be refused, and named by the problem that the pattern matches. */
const CHANGES = {
  // The specification
  'an operation is removed': [(copy) => { delete path(copy, 'lms/get-profile').get; }, /lms\/get-profile is not published/],
  'an operation is added': [(copy) => { copy.specification.paths['/v1/lms/secret'] = { get: { operationId: 'lms/secret' } }; }, /GET \/v1\/lms\/secret is published but not approved/],
  'an LMS operation is added on another path': [(copy) => { copy.specification.paths['/v1/secret'] = { get: { operationId: 'lms/secret' } }; }, /GET \/v1\/secret is published but not approved/],
  'a method is added to an approved path': [(copy) => { path(copy, 'lms/get-online-test').post = structuredClone(published(copy, 'lms/get-online-test')); }, /POST .* is published but not approved/],
  'two operations share an id': [(copy) => { published(copy, 'lms/get-profile').operationId = 'lms/update-profile'; }, /lms\/update-profile is there twice/],
  'security is removed': [(copy) => { delete published(copy, 'lms/get-profile').security; }, /lms\/get-profile has the wrong security/],
  'a public operation inherits security': [(copy) => { delete published(copy, 'lms/list-public-campuses').security; }, /lms\/list-public-campuses has the wrong security/],
  'a parameter is removed': [(copy) => { published(copy, 'lms/get-class').parameters = []; }, /lms\/get-class differs from its approved contract/],
  'a query value is added': [(copy) => { published(copy, 'lms/get-online-test').parameters.push({ name: 'populate', in: 'query', schema: { type: 'string' } }); }, /lms\/get-online-test differs/],
  'a body is added to a read': [(copy) => { published(copy, 'lms/get-online-test').requestBody = {}; }, /lms\/get-online-test differs/],
  'the exam token header is removed': [(copy) => { published(copy, 'lms/get-exam-session').parameters = []; }, /lms\/get-exam-session must take the exam token header/],
  'a scope is removed': [(copy) => { delete published(copy, 'lms/get-profile')['x-lms-scope']; }, /lms\/get-profile must have its record scope/],
  'a projection changes': [(copy) => { published(copy, 'lms/get-profile')['x-lms-projection'] = 'private'; }, /lms\/get-profile differs/],
  'an error is removed': [(copy) => { delete published(copy, 'lms/get-profile').responses['403']; }, /lms\/get-profile differs/],
  'an error has another shape': [(copy) => { published(copy, 'lms/get-profile').responses['403'] = { description: 'x' }; }, /must answer 403 with LmsError/],
  'a limit answers without Retry-After': [(copy) => { delete published(copy, 'lms/get-profile').responses['429'].headers; }, /must answer 429 with Retry-After/],
  'the server prefix is doubled': [(copy) => { published(copy, 'lms/get-profile').servers = [{ url: '/api/api' }]; }, /must have the server \/api/],
  'the shared access route changes': [(copy) => { copy.specification.paths['/v1/me/access'].get.security = []; }, /The shared contract changed: #\/paths/],
  'a response of the shared access route changes': [(copy) => { copy.specification.components.responses.CurrentUserAccessForbidden.description = 'changed'; }, /The shared contract changed/],
  'the bearer scheme changes': [(copy) => { copy.specification.components.securitySchemes.idamboxKeycloakBearer.bearerFormat = 'opaque'; }, /The shared contract changed/],
  // The schemas
  'a schema loses a property': [(copy) => { delete copy.specification.components.schemas.LmsClassSafe.properties.documentId; }, /LmsClassSafe differs/],
  'a schema gains a property': [(copy) => { copy.specification.components.schemas.LmsOnlineTestSafe.properties.explanation = { type: 'string' }; }, /LmsOnlineTestSafe differs/],
  'a schema is added': [(copy) => { copy.specification.components.schemas.LmsSecret = { type: 'object' }; }, /LmsSecret is published but not approved/],
  'a schema is removed': [(copy) => { delete copy.specification.components.schemas.LmsMeMembershipResponse; }, /LmsMeMembershipResponse is approved but not published/],
  'an input is removed from the validation data': [(copy) => { delete copy.contract.inputs['lms/update-profile']; }, /contract\.generated\.json is out of date/],
  'a schema changes in the validation data': [(copy) => { copy.contract.schemas.LmsGetOnlineTestResponse.properties.data.$ref = '#/components/schemas/LmsOnlineTestTutorPreviewSafe'; }, /contract\.generated\.json is out of date/],
  "an administrator's operation is open to a Student": [(copy) => { published(copy, 'lms/admin-list-people')['x-lms-scope'].student = 'self'; }, /lms\/admin-list-people/],
  'a parameter has another type': [(copy) => { published(copy, 'lms/admin-get-person').parameters[0].schema.type = 'integer'; }, /lms\/admin-get-person differs/],
  'a create answers 200': [(copy) => {
    const { responses } = published(copy, 'lms/admin-create-class');
    responses['200'] = responses['201']; delete responses['201'];
  }, /lms\/admin-create-class differs/],
  'an export has another media type': [(copy) => { delete published(copy, 'lms/admin-export-roster').responses['200'].content['text/csv; charset=utf-8']; }, /lms\/admin-export-roster differs/],
  'an upload takes JSON': [(copy) => { published(copy, 'lms/admin-preview-import').requestBody.content = { 'application/json': {} }; }, /lms\/admin-preview-import differs/],
  'a version comes from another record': [(copy) => { published(copy, 'lms/admin-correct-session-roll')['x-lms-version-source'] = 'Session.updatedAt'; }, /lms\/admin-correct-session-roll differs/],
  'an answer may be stored by a cache': [(copy) => { delete published(copy, 'lms/admin-list-people').responses['200'].headers['Cache-Control']; }, /lms\/admin-list-people differs/],
  'an input takes another field': [(copy) => { copy.contract.inputs['lms/admin-reject-enrolment'].request.schema.properties.data.properties.actor = { type: 'string' }; }, /contract\.generated\.json is out of date/],
  'an input may have no version': [(copy) => { copy.contract.inputs['lms/admin-reject-enrolment'].request.schema.properties.data.properties.expectedUpdatedAt.type = ['string', 'null']; }, /contract\.generated\.json is out of date/],
  // The routes
  'a route is removed': [(copy) => { copy.routes[operation('lms/get-class').routeFile] = copy.routes[operation('lms/get-class').routeFile].filter((entry) => entry !== route(copy, 'lms/get-class')); }, /lms\/get-class is not installed/],
  'the shared access route is removed': [(copy) => { copy.routes[operation('current-user/get-access').routeFile] = []; }, /current-user\/get-access is not installed/],
  'a route is added': [(copy) => { copy.routes['apps/backend/src/api/lms-class/routes/custom.ts'] = [{ method: 'GET', path: '/v1/lms/secret', handler: 'custom.get', config: '{}' }]; }, /GET \/v1\/lms\/secret, which is not approved/],
  "an LMS route is added to another product's file": [(copy) => { copy.routes['apps/backend/src/api/csrm-risk/routes/custom.ts'] = [{ method: 'GET', path: '/v1/lms/secret', handler: 'custom.get', config: '{}' }]; }, /csrm-risk.* which is not approved/],
  'a route is installed twice': [(copy) => { copy.routes[operation('lms/get-class').routeFile].push(route(copy, 'lms/get-class')); }, /is installed twice/],
  'a route has another handler': [(copy) => { route(copy, 'lms/get-online-test').handler = 'attempts.previewOnlineTest'; }, /lms\/get-online-test has the handler/],
  'a route has no policies': [(copy) => { route(copy, 'lms/get-profile').config = ''; }, /lms\/get-profile must install exactly the grant policies/],
  'a route has another authentication': [(copy) => { route(copy, 'getLmsMeMembership').config = route(copy, 'getLmsMeMembership').config.replace('idambox-keycloak', 'other'); }, /getLmsMeMembership must install exactly/],
  'a route is for another application': [(copy) => { route(copy, 'getLmsMeMembership').config = route(copy, 'getLmsMeMembership').config.replace('application: "lms"', 'application: "csrm"'); }, /getLmsMeMembership must install exactly/],
  'the policies are in another order': [(copy) => {
    const entry = route(copy, 'lms/get-online-test'); const value = configurationOf(entry.config);
    value.policies.reverse(); entry.config = JSON.stringify(value);
  }, /lms\/get-online-test must install exactly/],
  'a policy is there twice': [(copy) => {
    const entry = route(copy, 'lms/get-online-test'); const value = configurationOf(entry.config);
    value.policies.push(value.policies[0]); entry.config = JSON.stringify(value);
  }, /lms\/get-online-test must install exactly/],
  'a policy checks another operation': [(copy) => { route(copy, 'lms/get-profile').config = route(copy, 'lms/get-profile').config.replaceAll('/me/profile', '/secret'); }, /lms\/get-profile must install exactly/],
  'a public route is no longer declared public': [(copy) => { route(copy, 'lms/list-public-campuses').config = route(copy, 'lms/list-public-campuses').config.replace('auth: false', 'auth: true'); }, /lms\/list-public-campuses must install exactly the public policies/],
  'an exam route loses its token check': [(copy) => { route(copy, 'lms/get-exam-file').config = route(copy, 'lms/get-exam-file').config.replace('global::lms-exam-token', 'global::other'); }, /lms\/get-exam-file must install exactly the exam policies/],
  'the exam file rule is loosened': [(copy) => { copy.examTokenPolicy = copy.examTokenPolicy.replace('([^/]+)', '(.+)'); }, /exact path/],
  // The record scopes
  'a record scope is removed': [(copy) => { copy.descriptors = copy.descriptors.replace('"GET:/api/v1/lms/me/membership"', '"GET:/removed"'); }, /getLmsMeMembership has no record scope/],
  'a record scope is added': [(copy) => { copy.descriptors = copy.descriptors.replace('Object.freeze({\n', 'Object.freeze({\n  "GET:/api/v1/lms/secret": d({ resource: "class", kind: "entity", params: [] }),\n'); }, /GET:\/api\/v1\/lms\/secret has a record scope but is not approved/],
  'a record scope gains a branch': [(copy) => { copy.descriptors = copy.descriptors.replace('student: "student-test" }', 'student: "student-test", tutor: "tutored-module-test" }'); }, /lms\/get-online-test has another record scope/],
  'a record scope loses its parameter': [(copy) => { copy.descriptors = copy.descriptors.replace('params: TEST, student: "student-test"', 'params: [], student: "student-test"'); }, /lms\/get-online-test must scope by its path parameters/],
  'an administrator may write another field': [(copy) => { copy.descriptors = copy.descriptors.replace('"writable":["expectedUpdatedAt"', '"writable":["status","expectedUpdatedAt"'); }, /has other writable fields/],
  // The inventory
  'a served operation is missing': [(copy) => { copy.served.served.pop(); }, /The served operations differ/],
  'a served operation is added': [(copy) => { copy.served.served.push({ catalogueUrl: 'GET:/api/v1/lms/secret' }); }, /The served operations differ/],
  'an operation is served to another Role': [(copy) => { servedRow(copy, 'lms/get-online-test').roleIds.push('role.tutor'); }, /lms\/get-online-test is served differently/],
  'an operation is served by another handler': [(copy) => { servedRow(copy, 'lms/list-children').handler = 'api::lms-class.family.other'; }, /lms\/list-children is served differently/],
  'an operation is published but not served': [(copy) => { copy.served.specOnly = [{ operationId: 'lms/get-profile' }]; }, /published but not served/],
  // The catalogue
  'a FunctionAPI is removed': [(copy) => { copy.catalogue.functionApis.pop(); }, /must have the FunctionAPI|second grant/],
  'a FunctionAPI is renamed': [(copy) => { copy.catalogue.functionApis[0].id = 'removed'; }, /must have the FunctionAPI/],
  'a FunctionAPI is added': [(copy) => { copy.catalogue.functionApis.push({ id: 'other', url: 'GET:/api/v1/lms/secret' }); }, /a FunctionAPI that is not approved/],
  'a FunctionAPI is there twice': [(copy) => { copy.catalogue.functionApis.push(structuredClone(copy.catalogue.functionApis[0])); }, /an id twice in functionApis/],
  'a FunctionAPI is under another Function': [(copy) => { copy.catalogue.functionApis.find((api) => api.id === operation('lms/get-online-test').functionAPI).functionId = 'function.tests.tutor_insights'; }, /lms\/get-online-test must have the FunctionAPI/],
  'a public operation gets a FunctionAPI': [(copy) => { copy.catalogue.functionApis[0].url = 'GET:/api/v1/lms/public/campuses'; }, /lms\/list-public-campuses is public/],
  'a Role loses its Functions': [(copy) => { role(copy, 'Tutor').functionIds = []; }, /don't name each other/],
  'a Function is given to another Role': [(copy) => { copy.catalogue.functions.find((entry) => entry.id === operation('lms/get-online-test').functionId).roleIds.push('role.tutor'); }, /lms\/get-online-test is granted to other Roles/],
  "the administrator's Function is given to a Tutor": [(copy) => { role(copy, 'Tutor').functionIds.push('function.admin.enrolments'); }, /function\.admin\.enrolments and its Roles/],
  'the Parent Role becomes a birthright': [(copy) => { role(copy, 'Parent').birthright = true; }, /role\.parent differs/],
  'a Role is added': [(copy) => { copy.catalogue.roles.push({ id: 'role.other', name: 'Other', functionIds: [] }); }, /roles are not the approved ones/],
  'a Function has another menu path': [(copy) => { copy.catalogue.functions[0].menuPath = 'Other'; }, /differs from its approval/],
  // The authorization matrix
  'the matrix is missing': [(copy) => { copy.matrix = copy.matrix.replace('LMS_MATRIX_ROWS', 'OTHER_ROWS'); }, null],
  'a matrix row is removed': [(copy) => { copy.matrix = copy.matrix.replace(/.*"row": "01"[^\n]*\n/, ''); }, /must have each approved operation once/],
  'a matrix row has another name': [(copy) => { copy.matrix = copy.matrix.replace('"row": "01"', '"row": "99"'); }, /must have each approved operation once/],
  'a matrix row has another projection': [(copy) => { copy.matrix = copy.matrix.replace('"projection": "learner-profile"', '"projection": "private"'); }, /matrix differs from the contract in row 02/],
  'a matrix row has no projection': [(copy) => { copy.matrix = copy.matrix.replace('"projection": "learner-profile", ', ''); }, /matrix differs from the contract in row 02/],
  'a matrix row has another scope': [(copy) => { copy.matrix = copy.matrix.replace('"kind": "self"', '"kind": "entity"'); }, /matrix differs from the contract in row 01/],
  'a matrix row has no FunctionAPI': [(copy) => { copy.matrix = copy.matrix.replace('"functionAPI": "function.dashboard.dashboard.api.01"', '"functionAPI": null'); }, /matrix differs from the contract in row 01/],
  'a matrix row has another security': [(copy) => { copy.matrix = copy.matrix.replace('"security": "bearer+grant"', '"security": "public"'); }, /matrix differs from the contract in row 01/],
  // The approvals
  'an approval record is missing': [(copy) => { copy.records[ENROLMENT_RECORD] = null; }, /lms-student-test-detail\.md is missing/],
  'an approval is pending again': [(copy) => { copy.records[ENROLMENT_RECORD] = copy.records[ENROLMENT_RECORD].replace('Operator approval: approved', 'Operator approval: pending'); }, /no longer has the approval/],
  'an approval has no operator': [(copy) => { copy.records[ENROLMENT_RECORD] = copy.records[ENROLMENT_RECORD].replace(/^Approved by:.*$/m, ''); }, /no longer has the approval/],
  'an approval has another date': [(copy) => { copy.records[ENROLMENT_RECORD] = copy.records[ENROLMENT_RECORD].replace('2026-11-12, in session', '2026-02-30, in session'); }, /no longer has the approval/],
  'a record has a second approval': [(copy) => { copy.records[ENROLMENT_RECORD] += '\nOperator approval: pending\n'; }, /an approval that the register doesn't have/],
  'a record is for another operation': [(copy) => { copy.records[ENROLMENT_RECORD] = copy.records[ENROLMENT_RECORD].replaceAll('lms/get-online-test`', 'lms/other`'); }, /no longer names/],
  // What was retired
  'a retired file is back': [(copy) => { copy.sources['apps/backend/src/lms/enrolment/admin-routes.ts'] = 'export {}'; }, /admin-routes\.ts was retired and is back/],
  'a retired route is installed': [(copy) => { copy.routes['apps/backend/src/api/lms-class/routes/custom.ts'] = [{ method: 'GET', path: '/lms/learners', handler: 'x.y', config: '' }]; }, /GET:\/lms\/learners was retired and is installed again/],
  'a retired route is in the source': [(copy) => { copy.sources['apps/backend/src/lms/admin/extensions.ts'] += '\n"/learners"'; }, /has the retired route GET:\/lms\/learners/],
  'a retired action is back': [(copy) => { copy.sources['apps/backend/src/admin/app.tsx'] += '\nlms.families.manage'; }, /has the retired action admin::lms\.families\.manage/],
  'a retired startup call is back': [(copy) => { copy.sources[STARTUP] += '\nstartLmsFamilyActions(strapi);'; }, /starts the retired startLmsFamilyActions/],
  'the retired approval panel is back': [(copy) => { copy.sources['apps/backend/src/admin/app.tsx'] += '\nimport "./lms/approval-panel";'; }, /shows the retired approval-panel/],
  'a file that is searched is missing': [(copy) => { copy.sources[STARTUP] = null; }, /can't be looked for/],
};
for (const [name, [change, problem]] of Object.entries(CHANGES)) test(`refused: ${name}`, () => {
  const copy = structuredClone(sources);
  change(copy);
  assert.notDeepEqual(copy, sources, 'the change changed nothing');
  if (!problem) { assert.throws(() => contractProblems(copy)); return; }
  assert.ok(contractProblems(copy).some((found) => problem.test(found)), contractProblems(copy).join('\n') || 'nothing was refused');
});

test('each part of a retirement is looked for', () => {
  for (const retired of sources.register.retired) {
    for (const action of retired.actions) {
      const copy = structuredClone(sources);
      copy.sources['apps/backend/src/lms/admin/extensions.ts'] += `\n"${action}"`;
      assert.ok(operationProblems(copy).some((found) => found.includes(`retired action ${action}`)), action);
    }
    for (const [file, words] of Object.entries(retired.forbidden)) for (const word of words) {
      const copy = structuredClone(sources);
      copy.sources[file] += `\n${word}`;
      assert.ok(operationProblems(copy).some((found) => found.includes(`${file} shows the retired ${word}`)), word);
    }
  }
});

test('other contexts may change their own operations and schemas', () => {
  const copy = structuredClone(sources);
  const other = Object.keys(copy.specification.paths).find((entry) => !entry.startsWith('/v1/lms') && entry !== '/v1/me/access');
  copy.specification.paths[other] = { get: { operationId: 'csrm/changed' } };
  copy.specification.paths['/v1/csrm-added'] = { post: { operationId: 'csrm/added' } };
  copy.specification.components.schemas.CsrmAdded = { type: 'object' };
  assert.deepEqual(contractProblems(copy), []);
});

test('the inventory can be left out while it is written again', () => {
  const copy = structuredClone(sources);
  copy.served.served = [];
  assert.deepEqual(operationProblems(copy, { served: false }), []);
  route(copy, 'lms/get-profile').config = '';
  assert.equal(operationProblems(copy, { served: false }).length, 1);
});

test('accepting a change writes its digests and nothing else', () => {
  assert.deepEqual(accepted(sources), sources.register);
  assert.deepEqual(JSON.parse(serialiseRegister(sources.register)), sources.register);
  const copy = structuredClone(sources);
  copy.specification.components.schemas.LmsClassSafe.description = 'changed';
  const { schemas, ...rest } = accepted(copy);
  const { schemas: before, ...unchanged } = sources.register;
  assert.deepEqual(rest, unchanged);
  assert.deepEqual(Object.keys(schemas).filter((name) => schemas[name] !== before[name]), ['LmsClassSafe']);
});

test('routes and their configuration are read without running the module', () => {
  const [found] = routesOf('export default { routes: [{ method: "GET", path: "/v1/lms/classes/:classId", handler: "academic.getClass", config: { auth: false } }] };');
  assert.deepEqual(found, { method: 'GET', path: '/v1/lms/classes/:classId', handler: 'academic.getClass', config: '{ auth: false }' });
  assert.throws(() => routesOf('const x = { method: METHOD, path: "/route", handler: "x" };'), /literal/);
  assert.throws(() => configurationOf('{ auth: false, auth: true }'), /twice/);
  assert.throws(() => configurationOf('{ auth: readAuth() }'), /Not a literal/);
});

test('the backend tests get each operation with its contract', () => {
  const operations = lmsOperations(sources);
  assert.equal(operations.length, sources.register.operations.length);
  const { row, specPath, roles, response, errors, scope, request } = operations.find((entry) => entry.operationId === 'lms/get-online-test');
  assert.deepEqual({ row, specPath, roles, response, errors, scope, request }, { row: 'test-detail', specPath: '/v1/lms/online_tests/{testId}', roles: ['Student'],
    response: { name: 'LmsGetOnlineTestResponse' }, errors: [400, 401, 403, 429, 503], scope: { resource: 'online-test', kind: 'entity', student: 'student-test' }, request: null });
});
