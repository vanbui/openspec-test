/*
 * Every LMS operation that was approved (lms-register.json) against what is published and installed: the specification, the
 * route with its policies, the record scope, the inventory of served operations and the authorization matrix. An
 * operation that is on one of them and not in the register fails, and so does one that came back after it was retired.
 */
import { configurationOf, descriptorsOf, digest, keyOf, matrixRows, openApiPath, published, readSources, RETIREMENT_SOURCES, same } from './lms-sources.mjs';

const LMS_PATH = /^\/v1\/lms(?:\/|$)/;
const LMS_ROUTE = /(?:^|\/)(?:v1\/)?lms(?:[/-]|$)/;
const SIGNED = /^(?:Operator approval:|Operator decision:|Approved by:)/;
const EXAM_HEADER = { name: 'x-lms-exam-token', in: 'header', required: true, schema: { type: 'string' } };
/** The exact rule that lets an exam token read one file. */
const EXAM_FILE_RULE = String.raw`export function examFilePath(path: unknown): boolean {
  const match = /^\/api\/v1\/lms\/exam\/files\/([^/]+)\/?$/i.exec(String(path ?? ""));
  return !!match && /^[a-z0-9]{24}$/.test(match[1]);
}`;

const application = (name) => ({ name: 'global::idambox-app-enabled', config: { application: name } });
/** What each kind of access installs on its route, in this order. */
const INSTALLED = {
  public: () => ({ auth: false, policies: [application('lms')] }),
  exam: () => ({ auth: false, policies: [application('lms'), 'global::lms-exam-token'] }),
  grant: (operation) => ({ auth: { strategies: ['idambox-keycloak'] }, policies: [application('lms'),
    { name: 'global::idambox-function-api', config: { application: 'lms', operation: keyOf(operation) } },
    { name: 'global::lms-record-scope', config: { operation: keyOf(operation) } }] }),
  platform: () => ({ auth: { strategies: ['idambox-keycloak'] }, policies: [application('requested'),
    { name: 'global::csrm-authorization', config: { operation: { reference: 'CSRM_CURRENT_USER_OPERATIONS.getAccess' }, application: 'requested' } }] }),
};
const unsigned = (operation) => operation.access === 'public' || operation.access === 'exam';
/** Keys of a published scope that only describe its filters. */
const PROSE = ['queue', 'filters'];
const scopeOf = (operation, contract) => operation.scope
  ?? Object.fromEntries(Object.entries(contract['x-lms-scope'] ?? {}).filter(([key]) => !PROSE.includes(key)));
/** The branches of a scope. A contract may name a branch that isn't there as null. */
const branchesOf = ({ params: _params, writable: _writable, ...scope }) => Object.fromEntries(Object.entries(scope).filter(([, rule]) => rule !== null));
const projectionOf = (operation, contract) => operation.projection ?? contract['x-lms-projection'];

function checkApprovals({ register, records }, fail) {
  for (const [file, { signed, names }] of Object.entries(register.approvals)) {
    const record = records[file];
    if (typeof record !== 'string') { fail(`${file} is missing`); continue; }
    const lines = record.split('\n');
    for (const line of signed) if (lines.filter((candidate) => candidate === line).length !== 1) fail(`${file} no longer has the approval "${line.slice(0, 80)}"`);
    for (const line of lines) if (SIGNED.test(line) && !signed.includes(line)) fail(`${file} has an approval that the register doesn't have: "${line.slice(0, 80)}"`);
    for (const name of names) if (!record.includes(name)) fail(`${file} no longer names ${name.slice(0, 80)}`);
  }
}

function checkPublished({ register, specification }, fail) {
  const ids = Object.values(specification.paths).flatMap((methods) => Object.values(methods).map((operation) => operation?.operationId).filter(Boolean));
  for (const id of new Set(ids.filter((id, index) => ids.indexOf(id) !== index))) fail(`operationId ${id} is there twice`);
  const approved = new Set(register.operations.map(keyOf));
  for (const [path, methods] of Object.entries(specification.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      if (!LMS_PATH.test(path) && !String(operation?.operationId ?? '').startsWith('lms/')) continue;
      if (!approved.has(`${method.toUpperCase()}:/api${path}`)) fail(`${method.toUpperCase()} ${path} is published but not approved`);
    }
  }
  for (const operation of register.operations) {
    const contract = published(specification, operation);
    if (contract?.operationId !== operation.operationId) { fail(`${operation.operationId} is not published at ${keyOf(operation)}`); continue; }
    if (digest(contract) !== operation.contract) fail(`${operation.operationId} differs from its approved contract`);
    if (operation.access === 'platform') continue;
    const responses = contract.responses ?? {};
    if (!same(contract.servers, [{ url: '/api' }])) fail(`${operation.operationId} must have the server /api`);
    if (!same(contract.security, unsigned(operation) ? [] : [{ idamboxKeycloakBearer: [] }])) fail(`${operation.operationId} has the wrong security`);
    if (operation.access === 'exam' && !(contract.parameters ?? []).some((parameter) => same(parameter, EXAM_HEADER))) fail(`${operation.operationId} must take the exam token header`);
    if (contract['x-lms-scope'] === undefined) fail(`${operation.operationId} must have its record scope`);
    for (const [status, response] of Object.entries(responses)) {
      if (Number(status) < 400) continue;
      if (!same(response.content?.['application/json']?.schema, { $ref: '#/components/schemas/LmsError' })) fail(`${operation.operationId} must answer ${status} with LmsError`);
      // The administrator's operations were approved without the header.
      if (status === '429' && !operation.roles.includes('LMS Administrator') && response.headers?.['Retry-After']?.schema?.type !== 'integer') fail(`${operation.operationId} must answer 429 with Retry-After`);
    }
  }
  // The LMS uses one route of the shared access API. The rest of the specification belongs to other contexts.
  const resolve = (pointer) => pointer.slice(2).split('/').reduce((value, key) => value?.[key.replaceAll('~1', '/').replaceAll('~0', '~')], specification);
  for (const [pointer, expected] of Object.entries(register.sharedWithCsrm)) if (digest(resolve(pointer)) !== expected) fail(`The shared contract changed: ${pointer}`);
}

function checkInstalled({ register, specification, routes, descriptors, examTokenPolicy }, fail) {
  const scopes = descriptorsOf(descriptors);
  const granted = new Set(register.operations.filter((operation) => operation.functionAPI).map(keyOf));
  for (const key of Object.keys(scopes)) if (!granted.has(key)) fail(`${key} has a record scope but is not approved`);
  const approved = new Map(register.operations.map((operation) => [`${operation.routeFile} ${keyOf(operation)}`, operation]));
  const installed = new Map();
  for (const [file, rows] of Object.entries(routes)) for (const route of rows) {
    const key = `${file} ${route.method}:/api${openApiPath(route.path)}`;
    if (!approved.has(key)) {
      if (file.includes('/lms-') || LMS_ROUTE.test(route.path)) fail(`${file} installs ${route.method} ${route.path}, which is not approved`);
      continue;
    }
    if (installed.has(key)) fail(`${key} is installed twice`);
    installed.set(key, route);
  }
  for (const [key, operation] of approved) {
    const route = installed.get(key);
    if (!route) { fail(`${operation.operationId} is not installed in ${operation.routeFile}`); continue; }
    if (route.handler !== operation.handler) fail(`${operation.operationId} has the handler ${route.handler}`);
    let configuration = null;
    try { configuration = configurationOf(route.config); } catch { /* Reported below. */ }
    if (!same(configuration, INSTALLED[operation.access](operation))) fail(`${operation.operationId} must install exactly the ${operation.access} policies, in order`);
    if (operation.access !== 'grant') continue;
    const contract = published(specification, operation);
    if (!contract || !scopes[keyOf(operation)]) { fail(`${operation.operationId} has no record scope`); continue; }
    const { params, writable } = scopes[keyOf(operation)];
    const { params: publishedParams, writable: publishedWritable } = scopeOf(operation, contract);
    if (!same(params, [...operation.path.matchAll(/\{(\w+)\}/g)].map(([, name]) => name))) fail(`${operation.operationId} must scope by its path parameters`);
    if (!same(branchesOf(scopes[keyOf(operation)]), branchesOf(scopeOf(operation, contract)))) fail(`${operation.operationId} has another record scope than its contract`);
    if (publishedParams && !(same(publishedParams, params) && same(publishedWritable, writable))) fail(`${operation.operationId} has other writable fields than its contract`);
  }
  if (!examTokenPolicy.includes(EXAM_FILE_RULE)) fail('The exam token policy must match an exam file by its exact path');
}

function checkServed({ register, served, catalogue }, fail) {
  const expected = register.operations.filter((operation) => operation.access !== 'platform');
  const roleIds = new Map(catalogue.roles.map((role) => [role.name, role.id]));
  if (!same(served.served.map((row) => row.catalogueUrl).sort(), expected.map(keyOf).sort())) fail('The served operations differ from the approved ones');
  if ((served.specOnly ?? []).length > 0) fail('An approved operation is published but not served');
  for (const operation of expected) {
    const row = served.served.find((candidate) => candidate.catalogueUrl === keyOf(operation));
    if (!row) continue;
    const roles = unsigned(operation) ? [] : [...operation.roles, ...(operation.alsoServes ?? [])].map((name) => roleIds.get(name));
    const api = operation.routeFile.split('/').at(-3);
    if (row.specOperationId !== operation.operationId || openApiPath(row.path) !== operation.path || row.handler !== `api::${api}.${operation.handler}`
      || !same(row.functionApiIds, operation.functionAPI ? [operation.functionAPI, ...register.secondGrants.filter((grant) => grant.url === keyOf(operation)).map((grant) => grant.id)] : [])
      || !same([...row.roleIds].sort(), roles.sort())) fail(`${operation.operationId} is served differently from its approval`);
  }
}

/** The matrix must have every approved operation once, with the contract's scope and projection. */
export function checkMatrix({ register, specification, matrix }, fail) {
  const rows = matrixRows(matrix);
  const admin = (operation) => operation.roles.includes('LMS Administrator');
  // The administrator's rows are added to the matrix one by one in the test, which compares them with the register itself.
  const expected = [...register.operations.filter((operation) => operation.access !== 'exam' && operation.row !== 'membership' && !admin(operation))
    .map((operation) => {
      const contract = published(specification, operation) ?? {};
      return { row: operation.row, method: operation.method, path: operation.path, functionAPI: operation.functionAPI ?? null,
        security: unsigned(operation) ? 'public' : 'bearer+grant', scope: scopeOf(operation, contract), projection: projectionOf(operation, contract) };
    })];
  if (!same(rows.map((row) => row.row).sort(), expected.map((row) => row.row).sort())) fail('The authorization matrix must have each approved operation once');
  for (const row of expected) {
    const { actors, ...proof } = rows.find((candidate) => candidate.row === row.row) ?? {};
    if (!same(proof, row)) fail(`The authorization matrix differs from the contract in row ${row.row}`);
  }
}

function checkRetired({ register, routes, sources }, fail) {
  const installed = new Set(Object.values(routes).flat().map((route) => `${route.method}:${openApiPath(route.path)}`));
  for (const retired of register.retired) {
    for (const file of retired.files) if (sources[file] !== null) fail(`${file} was retired and is back`);
    const searched = [...RETIREMENT_SOURCES, ...retired.sources];
    for (const file of [...searched, ...Object.keys(retired.forbidden)]) if (typeof sources[file] !== 'string') fail(`${file} is missing, so retired operations can't be looked for in it`);
    const text = (file) => sources[file] ?? '';
    for (const key of retired.routes) {
      if (installed.has(key)) fail(`${key} was retired and is installed again`);
      const path = key.slice(key.indexOf(':') + 1).replace(/^\/lms/, '').replace(/\{(\w+)\}/g, ':$1');
      for (const file of searched) if (['"', "'", '`'].some((quote) => text(file).includes(`${quote}${path}${quote}`))) fail(`${file} has the retired route ${key}`);
    }
    for (const action of retired.actions) for (const file of searched) if (text(file).includes(action.replace(/^admin::/, ''))) fail(`${file} has the retired action ${action}`);
    for (const name of retired.startup) if (text(RETIREMENT_SOURCES[0]).includes(name)) fail(`${RETIREMENT_SOURCES[0]} starts the retired ${name}`);
    for (const [file, words] of Object.entries(retired.forbidden)) for (const word of words) if (text(file).includes(word)) fail(`${file} shows the retired ${word}`);
  }
}

/** What is wrong with the LMS operations, one sentence each. `served` is left out while the inventory is being written. */
export function operationProblems(sources, { served = true } = {}) {
  const problems = [];
  const fail = (problem) => { problems.push(problem); };
  checkApprovals(sources, fail);
  checkPublished(sources, fail);
  checkInstalled(sources, fail);
  if (served) checkServed(sources, fail);
  checkMatrix(sources, fail);
  checkRetired(sources, fail);
  return problems;
}

/** The approved operations with their contract, for the backend's tests. */
export function lmsOperations({ register, specification, contract } = readSources()) {
  return register.operations.map(({ contract: _digest, ...operation }) => {
    const item = published(specification, operation);
    const input = contract.inputs[operation.operationId] ?? { parameters: {}, query: { type: 'object', additionalProperties: false, properties: {} }, request: null };
    const body = Object.entries(item.responses).find(([status]) => Number(status) < 300)?.[1].content;
    const schema = body && Object.values(body)[0].schema;
    return { ...operation, functionAPI: operation.functionAPI ?? null, specPath: operation.path.replace(/^\/api/, ''), ...input,
      scope: scopeOf(operation, item), projection: projectionOf(operation, item),
      response: schema?.$ref ? { name: schema.$ref.split('/').at(-1) } : null,
      errors: Object.keys(item.responses).map(Number).filter((status) => status >= 400).sort((left, right) => left - right) };
  });
}
