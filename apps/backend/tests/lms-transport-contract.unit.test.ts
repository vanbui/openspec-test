import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { LMS_INPUTS, LMS_SCHEMAS, validateLmsInput } from '../src/lms/http/schemas';
import { approvedExamOperations, approvedExamMediaOperations, readApprovedPhase20Operations } from './helpers/lms-endpoint-runtime';

type Operation = { security?: Record<string, unknown[]>[]; parameters?: Array<{ name: string; in: string; required?: boolean }> };
type Specification = {
  paths: Record<string, Record<string, Operation>>;
  components: { securitySchemes: Record<string, unknown> };
};
const root = path.resolve(__dirname, '../../../../..');
const source = readFileSync(path.join(root, 'docs/references/specification.json'), 'utf8');
const specification: Specification = JSON.parse(source);
const baseline: Specification = JSON.parse(execFileSync('git', ['show', 'HEAD:docs/references/specification.json'], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
const ledger = JSON.parse(readFileSync(path.join(root, 'docs/contract-gaps/lms-endpoint-contract.md'), 'utf8')
  .match(/```json\n([\s\S]*?)\n```/)![1]) as { operations: Array<{ method: string; specPath: string | null; role: string[] }> };
const ledgerPublicOperations = ledger.operations.filter(row => row.role.includes('public')).map(row => `${row.method.toLowerCase()} ${row.specPath}`);
// The approved exam-link surface (08-05) admits the x-lms-exam-token header instead of the user bearer.
const examOperations = [...approvedExamOperations, ...approvedExamMediaOperations].map(row => `${row.method.toLowerCase()} ${row.specPath}`);
// lms-phase-20-families-consent item 4: the public family enrolment, read through the same checker.
const familyPublicOperations = (readApprovedPhase20Operations() as unknown as Array<{ method: string; specPath: string; role: string[] }>).filter(row => row.role.includes('public')).map(row => `${row.method.toLowerCase()} ${row.specPath}`);
const publicOperations = [...ledgerPublicOperations, ...examOperations, ...familyPublicOperations];
const methods = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']);
function humanPath(url: string): boolean {
  // The document's REST paths are relative to /api.
  return url.startsWith('/v1/') || /^\/csrm-assessment-requests(?:\/\{id\})?$/.test(url);
}

test('every human operation requires exactly the shared user bearer', () => {
  assert.deepEqual(specification.components.securitySchemes.idamboxKeycloakBearer, {
    type: 'http', scheme: 'bearer', bearerFormat: 'JWT',
    description: 'Keycloak user access token for human application operations.',
  });
  assert.deepEqual([...ledgerPublicOperations].sort(), [
    'get /v1/lms/public/campuses', 'get /v1/lms/public/classes', 'post /v1/lms/enrolments',
  ]);
  const observedPublic: string[] = [];
  let count = 0;
  let coreActions = 0;
  for (const [url, item] of Object.entries(specification.paths)) {
    if (!humanPath(url)) continue;
    for (const [method, operation] of Object.entries(item)) {
      if (!methods.has(method)) continue;
      count++;
      if (url.startsWith('/csrm-assessment-requests')) coreActions++;
      const key = `${method} ${url}`;
      if (publicOperations.includes(key)) {
        assert.deepEqual(operation.security, [], key);
        if (examOperations.includes(key)) {
          assert.deepEqual(operation.parameters?.filter(parameter => parameter.in === 'header').map(({ name, required }) => ({ name, required })),
            [{ name: 'x-lms-exam-token', required: true }], `${key} admits only the exam token`);
        }
        observedPublic.push(key);
      } else assert.deepEqual(operation.security, [{ idamboxKeycloakBearer: [] }], key);
    }
  }
  assert.deepEqual(observedPublic.sort(), [...publicOperations].sort());
  assert.ok(count > 88, `expected all human operations, found ${count}`);
  assert.equal(coreActions, 5);
});

test('obsolete identity header and static API credential have no public contract', () => {
  assert.doesNotMatch(source, /x-csrm-identity-token|static API.token/i);
  for (const item of Object.values(specification.paths)) {
    for (const [method, operation] of Object.entries(item)) {
      if (methods.has(method)) assert.doesNotMatch(JSON.stringify(operation), /x-csrm-identity-token/i);
    }
  }
});

test('SCIM scheme and complete operations stay identical to the committed contract', () => {
  assert.deepEqual(specification.components.securitySchemes.scimSourceBearer, baseline.components.securitySchemes.scimSourceBearer);
  const scim = (value: Specification) => Object.fromEntries(Object.entries(value.paths).filter(([url]) => url.startsWith('/scim/')));
  assert.ok(Object.keys(scim(baseline)).length > 0);
  assert.deepEqual(scim(specification), scim(baseline));
  const membershipPath = '/v1/lms/me/membership';
  assert.ok(specification.paths[membershipPath]);
  assert.deepEqual(Object.keys(specification.paths).filter(key => key !== membershipPath).sort(),
    [...new Set([...Object.keys(baseline.paths), ...approvedExamMediaOperations.map(row => row.specPath)])].filter(key => key !== membershipPath).sort());
});

test('attested development bridge is guarded and absent from the public contract', () => {
  assert.doesNotMatch(source, /x-csrm-dev-identity|development identity header/i);
  const bridge = readFileSync(path.join(root, 'apps/backend/src/middlewares/csrm-development-identity.ts'), 'utf8');
  assert.match(bridge, /development/);
  const guards = readFileSync(path.join(root, 'apps/backend/src/utils/development-identity-enabled.ts'), 'utf8');
  const runtime = readFileSync(path.join(root, 'apps/csrm/src/lib/auth/development-runtime.ts'), 'utf8');
  assert.match(runtime, /isAttestedE2eRuntime/);
  assert.match(guards, /NODE_ENV/);
  assert.match(guards, /CSRM_ENVIRONMENT/);
  assert.match(bridge, /IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION/);
});

const queuePath = '/v1/lms/writing_submissions';
const queueOperation = 'lms/list-writing-submissions';
// lms-phase-17-tutor-workspace item 3 widens the views and adds Tutor-only narrowing and ordering after the v1.0 queue.
const phase17QueueSchema = { type: 'string', enum: ['awaiting-marking', 'to-mark', 'ready-to-publish', 'published'] };
const phase17Query = { homeworkId: { type: 'string', pattern: '^[a-z0-9]{24}$' }, studentId: { type: 'string', pattern: '^[a-z0-9]{24}$' },
  sort: { type: 'string', enum: ['submitted-asc', 'submitted-desc', 'due-asc', 'due-desc'] } };
const fullSpecification = JSON.parse(source);
const queueGet = fullSpecification.paths[queuePath].get;

test('approved queue is the only additive list input; default schemas and operation identities remain intact', () => {
  const approval = readFileSync(path.join(root, 'docs/contract-gaps/lms-tutor-marking-queue.md'), 'utf8')
    .split(/\r?\n/).filter(line => line.startsWith('Operator approval:'));
  assert.equal(approval.length, 1);
  assert.match(approval[0], /^Operator approval: approved — \S.* — \d{4}-\d{2}-\d{2}$/);
  const endpointLedger = JSON.parse(readFileSync(path.join(root, 'docs/contract-gaps/lms-endpoint-contract.md'), 'utf8')
    .match(/```json\n([\s\S]*?)\n```/)![1]);
  const original = endpointLedger.operations.find((row: { operationId: string }) => row.operationId === queueOperation);
  assert.ok(original);
  assert.deepEqual(queueGet.parameters, [
    ...Object.entries(original.query.properties).map(([name, schema]) => ({ name, in: 'query', required: false, schema })),
    { name: 'queue', in: 'query', required: false, schema: phase17QueueSchema },
    ...Object.entries(phase17Query).map(([name, schema]) => ({ name, in: 'query', required: false, schema })),
  ]);
  assert.deepEqual(LMS_INPUTS[queueOperation], {
    parameters: original.parameters,
    query: { ...original.query, properties: { ...original.query.properties, queue: phase17QueueSchema, ...phase17Query } }, request: null,
  });
  assert.deepEqual(Object.keys(queueGet['x-lms-scope'].queue), phase17QueueSchema.enum);
  assert.equal(queueGet['x-lms-scope'].queue['awaiting-marking'],
    'Explicit LMS Tutor only; fresh tutored classes, SUBMITTED, unreleased, excluding own submissions before count and page.');
  assert.equal(typeof queueGet['x-lms-scope'].filters, 'string');
  assert.equal(queueGet['x-lms-projection'], original.projection);
  assert.equal(queueGet.operationId, original.operationId);
  assert.deepEqual(queueGet.responses['200'].content['application/json'].schema,
    { $ref: '#/components/schemas/LmsListWritingSubmissionsResponse' });
  assert.equal(queueGet.requestBody, undefined);
  assert.deepEqual(queueGet.security, [{ idamboxKeycloakBearer: [] }]);
  assert.deepEqual(queueGet.servers, [{ url: '/api' }]);
  // The response allowlists and every other operation stay unchanged.
  const committed = JSON.parse(execFileSync('git', ['show', 'HEAD:docs/references/specification.json'],
    { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
  assert.deepEqual(fullSpecification.components, committed.components);
  const withoutQueueAddition = (operation: Record<string, unknown>) => {
    const copy = JSON.parse(JSON.stringify(operation));
    copy.parameters = copy.parameters.filter((parameter: { name: string }) => parameter.name !== 'queue' && !(parameter.name in phase17Query));
    delete copy['x-lms-scope'].queue;
    delete copy['x-lms-scope'].filters;
    delete copy.description;
    return copy;
  };
  assert.deepEqual(withoutQueueAddition(queueGet), withoutQueueAddition(committed.paths[queuePath].get));
  for (const [url, item] of Object.entries(committed.paths)) {
    if (url !== queuePath) assert.deepEqual(fullSpecification.paths[url], item, url);
  }
  assert.deepEqual(fullSpecification.paths[queuePath].post, committed.paths[queuePath].post);
  for (const [name, definition] of Object.entries(LMS_SCHEMAS)) {
    assert.deepEqual(fullSpecification.components.schemas[name], definition, name);
  }
});

test('queue input is strict, singular, bodyless and leaves default paging unchanged', () => {
  const input = (query: Record<string, unknown>, querystring?: string, body?: unknown) =>
    validateLmsInput(queueOperation, { query, querystring, body });
  assert.deepEqual(input({}).query, { page: 1, pageSize: 25 });
  assert.deepEqual(input({ queue: 'awaiting-marking' }, 'queue=awaiting-marking').query,
    { page: 1, pageSize: 25, queue: 'awaiting-marking' });
  const classId = 'a'.repeat(24);
  assert.deepEqual(input({ queue: 'awaiting-marking', classId, page: '2', pageSize: '100' }).query,
    { queue: 'awaiting-marking', classId, page: 2, pageSize: 100 });
  for (const queue of ['', 'submitted', 'AWAITING-MARKING', null, true, ['awaiting-marking'], {}, 1]) {
    assert.throws(() => input({ queue }), { name: 'ValidationError', status: 400 });
  }
  for (const query of [{ queue: 'awaiting-marking', status: 'SUBMITTED' }, { pageSize: '101' }, { page: '0' },
    { classId: '1' }, { search: '' }, { sort: 'documentId' }, { homework: classId }, { release: 'false' }]) {
    assert.throws(() => input(query), { name: 'ValidationError', status: 400 });
  }
  for (const raw of ['queue=awaiting-marking&queue=awaiting-marking', 'queue[]=awaiting-marking',
    'queue=awaiting-marking&unknown=1', 'queue=', 'queue=other']) {
    assert.throws(() => input({ queue: 'awaiting-marking' }, raw), { name: 'ValidationError', status: 400 });
  }
  assert.throws(() => input({ queue: 'awaiting-marking' }, undefined, {}), { name: 'ValidationError', status: 400 });
});

test('queue composes only fresh Tutor scope before count/page and rechecks each detail', async t => {
  const policy = await import('../src/policies/lms-record-scope');
  const gate = await import('../src/platform/function-api-gate');
  const memberships = await import('../src/lms/scope/membership');
  const { serveWritingReads } = await import('../src/lms/writing/reads');
  const caller = 't'.repeat(24), classId = 'a'.repeat(24), otherClass = 'b'.repeat(24);
  const operation = 'GET:/api/v1/lms/writing_submissions';
  const membership = { userDocumentId: caller, studentClassIds: new Set([otherClass]),
    tutorClassIds: new Set([classId]), entranceTestIds: new Set<string>() };
  const admitted: NonNullable<ReturnType<typeof policy.lmsScopeDecision>> = {
    operation, resource: 'writing-submission', branches: ['student', 'tutor'], params: {},
    filter: { student: { documentId: caller } },
    projection: { resource: 'writing-submission', decision: { branches: ['student', 'tutor'], callerDocumentId: caller } },
  };
  const grants: NonNullable<ReturnType<typeof gate.admittedFunctionApiGrants>> = {
    registeredSourceService: false, displayName: 'Tutor', requestorId: 1, requestorRoles: [],
    explicitRoles: [{ name: 'Tutor', functions: [{ functionApis: [{ url: operation }] }] }],
  };
  t.mock.method(policy, 'lmsScopeDecision', () => admitted);
  t.mock.method(gate, 'admittedFunctionApiGrants', () => grants);
  let membershipReads = 0;
  t.mock.method(memberships, 'resolveLmsMembership', async () => { membershipReads++; return membership; });
  let rowClass = classId;
  const row = { id: 1, documentId: 's'.repeat(24), submissionStatus: 'SUBMITTED', published: false,
    tutorFeedback: 'Reviewed', student: { documentId: 'u'.repeat(24) },
    writingHomework: { documentId: 'h'.repeat(24), module: { documentId: 'm'.repeat(24), lmsClass: { documentId: classId, className: 'Class A' } } } };
  const detailReads: string[] = [];
  t.mock.method(memberships, 'strapiScopeReader', () => ({
    find: async (_uid: string, documentId: string) => {
      detailReads.push(documentId);
      return { ...row, writingHomework: { ...row.writingHomework, module: { ...row.writingHomework.module, lmsClass: { documentId: rowClass } } } };
    },
    findFirst: async () => null,
  }));
  const calls: Array<{ kind: string; where: unknown; offset?: number; limit?: number; orderBy?: unknown }> = [];
  let total = 26;
  const host = { db: { query: () => ({
    count: async ({ where }: { where: unknown }) => { calls.push({ kind: 'count', where }); return total; },
    findMany: async (options: { where: unknown; offset: number; limit: number; orderBy: unknown }) => {
      calls.push({ kind: 'page', where: options.where, offset: options.offset, limit: options.limit, orderBy: options.orderBy }); return [row];
    },
  }) } } as unknown as Parameters<typeof serveWritingReads>[0];
  const ctx = { state: {}, query: { queue: 'awaiting-marking', page: '2', pageSize: '25', classId } };
  const result = await serveWritingReads(host, ctx, 'list-writing-submissions');
  const where = { $and: [
    { writingHomework: { module: { lmsClass: { documentId: { $in: [classId] } } } } },
    { $and: [
      { writingHomework: { module: { lmsClass: { documentId: classId } } } },
      { submissionStatus: 'SUBMITTED' },
      { $or: [{ published: false }, { published: { $null: true } }, { releasedAt: { $null: true } }] },
      { student: { documentId: { $ne: caller } } },
    ] },
  ] };
  assert.deepEqual(calls, [{ kind: 'count', where }, { kind: 'page', where, offset: 25, limit: 25, orderBy: [{ documentId: 'asc' }] }]);
  assert.deepEqual(result.meta?.pagination, { page: 2, pageSize: 25, total: 26, pageCount: 2 });
  assert.equal((result.data as Record<string, unknown>[])[0].tutorFeedback, 'Reviewed');
  assert.deepEqual(detailReads, [row.documentId]);
  assert.equal(membershipReads, 1);

  calls.length = 0;
  // A row that lost its linked class cannot be projected through the Student union as a fallback.
  rowClass = otherClass;
  await assert.rejects(serveWritingReads(host, ctx, 'list-writing-submissions'), { status: 403 });
  rowClass = classId;
  calls.length = 0;
  total = 0;
  const empty = await serveWritingReads(host, ctx, 'list-writing-submissions');
  assert.deepEqual(empty.data, []);
  assert.equal(calls.length, 1);
  total = 26;
  calls.length = 0;
  await serveWritingReads(host, { ...ctx, query: { ...ctx.query, page: String(Number.MAX_SAFE_INTEGER), pageSize: '100' } }, 'list-writing-submissions');
  assert.equal(calls.length, 1, 'overflow does not reach the page query');

  for (const explicitRoles of [[], [{ name: 'Tutor', functions: [{ functionApis: [{ url: 'GET:/other' }] }] }],
    [{ name: 'Student', functions: [{ functionApis: [{ url: operation }] }] }]]) {
    grants.explicitRoles = explicitRoles;
    calls.length = 0;
    const before: number = membershipReads;
    await assert.rejects(serveWritingReads(host, ctx, 'list-writing-submissions'), { status: 403 });
    assert.deepEqual(calls, []);
    assert.equal(membershipReads, before, 'denied grants do not reach membership or count');
  }
});

test('queue leaves route, operation registry, inventory and catalogue identities byte-identical', () => {
  for (const file of [
    'apps/backend/src/api/lms-writing-submission/routes/student-writing.ts',
    'apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts',
    'apps/backend/src/lms/scope/operations.ts',
    'docs/references/served-operations.json',
    'apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json',
  ]) {
    assert.equal(readFileSync(path.join(root, file), 'utf8'), execFileSync('git', ['show', `HEAD:${file}`],
      { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }), file);
  }
});
