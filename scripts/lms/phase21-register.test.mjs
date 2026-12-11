import assert from 'node:assert/strict';
import test from 'node:test';
import { PHASE21_RETIREMENTS } from './phase21-contract.mjs';
import { checkContract, repositorySnapshot } from './check-phase4-contract.mjs';

test('operation register can feed inventory regeneration without claiming inventory acceptance', () => {
  const snapshot = repositorySnapshot();
  const result = checkContract(snapshot, { inventoryRequired: false });
  assert.equal(result.status, 'operation register loaded; served inventory not verified');
  assert.equal(result.phase21ServedOperations.length, 49);
  assert.equal(result.pending.filter(row => row.operationId?.startsWith('lms/admin-')).length, 0);
  // Strict validation continues to reject a missing served row, even after the real inventory is regenerated.
  const row = result.phase21ServedOperations.find(row => row.row === 'admin-list-audit-events');
  snapshot.inventory.lms.served = snapshot.inventory.lms.served.filter(entry => entry.specOperationId !== row.operationId);
  assert.throws(() => checkContract(snapshot), /Phase 21 (?:served row still pending|inventory drift)/);
});

test('register mode still refuses changed route security and schemas', () => {
  const snapshot = repositorySnapshot();
  const file = 'apps/backend/src/api/lms-event-log/routes/admin.ts';
  const route = snapshot.routes[file][0];
  route.config = '{}';
  assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 policy order drift/);
  const schema = repositorySnapshot();
  delete schema.schemas.LmsAdminAuditEvent.properties.actor;
  assert.throws(() => checkContract(schema, { inventoryRequired: false }), /Phase 21 schema drift/);
});

test('retirement is exact: restored routes, panel, startup and advertised permission fail in register mode too', () => {
  const mutations = [
    s => { s.routes['restored.ts'] = [{ method: 'POST', prefix: '/lms', path: '/enrolments/:enrolmentId/approve', handler: 'restored', config: '{}' }]; },
    s => { s.routes['restored.ts'] = [{ method: 'POST', prefix: '/lms', path: '/enrolments/:enrolmentId/password-setup', handler: 'restored', config: '{}' }]; },
    s => { s.retirementSources['apps/backend/src/admin/lms/approval-panel.tsx'] = 'restored panel'; },
    s => { s.retirementSources['apps/backend/src/index.ts'] += '\nstartLmsEnrolmentApprovalAction(strapi);'; },
    s => { s.retirementSources['apps/backend/src/admin/app.tsx'] += '\nimport("./lms/approval-panel");'; },
    s => { s.retirementSources['apps/backend/src/lms/admin/extensions.ts'] += '\n"admin::lms.enrolment.approve"'; },
  ];
  for (const mutate of mutations) {
    const snapshot = repositorySnapshot(); mutate(snapshot);
    assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 retired/);
    assert.throws(() => checkContract(snapshot), /Phase 21 retired/);
  }
});

test('People Task 1 mounts only its three new exact-policy operations', () => {
  const snapshot = repositorySnapshot();
  const result = checkContract(snapshot, { inventoryRequired: false });
  const people = result.phase21ServedOperations.filter(row => ['admin-list-people', 'admin-get-person', 'admin-update-learner-profile'].includes(row.row));
  assert.equal(people.length, 3);
  for (const row of people) {
    const mutated = repositorySnapshot();
    const route = mutated.routes[row.routeFiles[0]].find(route => route.handler === row.handler);
    route.config = '{}';
    assert.throws(() => checkContract(mutated, { inventoryRequired: false }), /Phase 21 policy order drift/);
  }
  for (const name of ['export-results']) {
    assert.ok(result.phase21ServedOperations.some(row => row.operationId === `lms/admin-${name}`), `${name} is mounted`);
  }
});

test('Family Task 2 mounts four exact-policy operations', () => {
  const result = checkContract(repositorySnapshot(), { inventoryRequired: false });
  const rows = result.phase21ServedOperations.filter(row => ['admin-get-family', 'admin-link-guardian', 'admin-revoke-guardian', 'admin-record-consent'].includes(row.row));
  assert.equal(rows.length, 4);
  for (const row of rows) {
    const snapshot = repositorySnapshot();
    snapshot.routes[row.routeFiles[0]].find(route => route.handler === row.handler).config = '{}';
    assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 policy order drift/);
  }
});


test('Tutor Task 3 mounts only its two exact-policy operations', () => {
  const result = checkContract(repositorySnapshot(), { inventoryRequired: false });
  const rows = result.phase21ServedOperations.filter(row => ['admin-grant-tutor', 'admin-revoke-tutor'].includes(row.row));
  assert.equal(rows.length, 2);
  for (const row of rows) {
    const snapshot = repositorySnapshot();
    snapshot.routes[row.routeFiles[0]].find(route => route.handler === row.handler).config = '{}';
    assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 policy order drift/);
  }
});

test('family retirement refuses every restored route, permission, startup and UI advertisement while preserving historical evidence', () => {
  const retirement = PHASE21_RETIREMENTS.find(row => row.plan === '21-10');
  assert.equal(retirement.routes.length, 5);
  const mutations = [
    ...retirement.routes.map(key => s => {
      const [method, path] = key.split(':');
      s.routes['restored-family.ts'] = [{ method, prefix: '', path, handler: 'restored', config: '{}' }];
    }),
    ...retirement.routes.map(key => s => {
      const [method, path] = key.split(':');
      s.retirementSources['apps/backend/src/lms/family/admin.ts'] += `\nroute("${method}", "${path.slice('/lms'.length).replace(/\{(\w+)\}/g, ':$1')}", restored)`;
    }),
    s => { s.retirementSources['apps/backend/src/lms/family/admin.ts'] += '\n{ uid: "lms.families.manage" }'; },
    s => { s.retirementSources['apps/backend/src/lms/admin/extensions.ts'] += '\n"admin::lms.families.manage"'; },
    s => { s.retirementSources['apps/backend/src/admin/app.tsx'] += '\n"admin::lms.families.manage"'; },
    ...retirement.startup.map(name => s => { s.retirementSources['apps/backend/src/index.ts'] += `\n${name}(strapi);`; }),
  ];
  for (const mutate of mutations) {
    const snapshot = repositorySnapshot(); mutate(snapshot);
    assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 retired/);
    assert.throws(() => checkContract(snapshot), /Phase 21 retired/);
  }
  const snapshot = repositorySnapshot();
  assert.equal(snapshot.retirementSources['apps/backend/src/lms/family/admin.ts'].includes('admin::lms.learner-history.read'), false);
  assert.equal(snapshot.retirementSources['apps/backend/src/index.ts'].includes('registerLearnerRecordReadHook(strapi)'), false);
  assert.doesNotThrow(() => checkContract(snapshot, { inventoryRequired: false }));
});


test('generation mounts once with exact policies', () => {
  const snapshot = repositorySnapshot();
  const result = checkContract(snapshot, { inventoryRequired: false });
  const row = result.phase21ServedOperations.find(row => row.row === 'admin-generate-sessions');
  assert.ok(row);
  assert.equal(snapshot.routes[row.routeFiles[0]].filter(route => route.handler === row.handler).length, 1);
  for (const name of ['get-session-roll', 'correct-session-roll']) {
    assert.ok(result.phase21ServedOperations.some(row => row.operationId === `lms/admin-${name}`));
  }
  snapshot.routes[row.routeFiles[0]].find(route => route.handler === row.handler).config = '{}';
  assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 policy order drift/);
});


test('Task 2 and Task 3 operations mount once under exact policies', () => {
  for (const name of ['cancel-session', 'move-session', 'book-make-up', 'get-session-roll', 'correct-session-roll']) {
    const snapshot = repositorySnapshot();
    const result = checkContract(snapshot, { inventoryRequired: false });
    const row = result.phase21ServedOperations.find(row => row.operationId === `lms/admin-${name}`);
    assert.ok(row);
    const routes = snapshot.routes[row.routeFiles[0]].filter(route => route.handler === row.handler);
    assert.equal(routes.length, 1);
    routes[0].config = '{}';
    assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 policy order drift/);
  }
});

test('approved Admin session/reference amendment preserves ordinary timetable schemas', () => {
  const snapshot = repositorySnapshot();
  const schemas = snapshot.spec.components.schemas;
  const { updatedAt, ...properties } = schemas.LmsAdminSession.properties;
  assert.deepEqual(properties, schemas.LmsSessionRow.properties);
  assert.deepEqual(updatedAt, { type: 'string', format: 'date-time' });
  assert.deepEqual(schemas.LmsAdminSession.required, [...schemas.LmsSessionRow.required, 'updatedAt']);
  assert.equal(schemas.LmsAdminSession.additionalProperties, false);
  assert.equal('updatedAt' in schemas.LmsSessionRow.properties, false);
  for (const name of ['CancelSession', 'MoveSession', 'BookMakeUp']) {
    assert.deepEqual(schemas[`LmsAdminPortal${name}Response`].properties.data, { $ref: '#/components/schemas/LmsAdminSession' });
  }
  assert.deepEqual(schemas.LmsAdminPortalListSessionsResponse.properties.data.properties.sessions.items, { $ref: '#/components/schemas/LmsAdminSession' });
  const reference = schemas.LmsAdminPortalGetReferencesResponse.properties.data.items;
  assert.deepEqual(reference.required, ['documentId', 'name']);
  for (const key of ['startDate', 'endDate']) assert.deepEqual(reference.properties[key], { oneOf: [{ type: 'string', format: 'date-time' }, { type: 'null' }] });
  delete snapshot.schemas.LmsAdminSession.properties.updatedAt;
  assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 schema drift LmsAdminSession/);
});

test('timetable retirement refuses each restored file, action, route, startup and UI surface', () => {
  const retired = PHASE21_RETIREMENTS.find(row => row.plan === '21-14');
  assert.equal(retired.routes.length, 4);
  const mutations = [
    ...retired.files.map(file => s => { s.retirementSources[file] = 'restored'; }),
    ...retired.routes.flatMap(key => {
      const [method, path] = key.split(':');
      return [s => { s.routes['restored-timetable.ts'] = [{ method, prefix: '', path, handler: 'restored', config: '{}' }]; },
        s => { s.retirementSources[retired.sourceFiles[1]] += `\nroute("${method}", "${path.slice('/lms'.length).replace(/\{(\w+)\}/g, ':$1')}", restored)`; }];
    }),
    ...[retired.action, ...retired.additionalActions].flatMap(action =>
      ['apps/backend/src/admin/app.tsx', 'apps/backend/src/lms/admin/extensions.ts', ...retired.sourceFiles].map(file => s => {
        s.retirementSources[file] += `\n"${action}"`;
      })),
    ...retired.additionalActions.concat(retired.action).map(action => s => {
      s.retirementSources[retired.sourceFiles[1]] += `\n{ uid: "${action.slice('admin::'.length)}" }`;
    }),
    ...retired.startup.map(name => s => { s.retirementSources['apps/backend/src/index.ts'] += `\n${name}(strapi);`; }),
    ...Object.entries(retired.forbiddenSources).flatMap(([file, tokens]) => tokens.map(token => s => { s.retirementSources[file] += `\n${token}`; })),
  ];
  for (const mutate of mutations) {
    const snapshot = repositorySnapshot(); mutate(snapshot);
    assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 retired/);
    assert.throws(() => checkContract(snapshot), /Phase 21 retired/);
  }
  assert.doesNotThrow(() => checkContract(repositorySnapshot(), { inventoryRequired: false }));
});


test('placement Tasks 1–3 serve six operations with unchanged contracts', () => {
  const snapshot = repositorySnapshot();
  const result = checkContract(snapshot, { inventoryRequired: false });
  assert.deepEqual(result.phase21ServedOperations.filter(row => row.ownerPlan === '21-15').map(row => row.row),
    ['admin-list-placement-tests', 'admin-list-placement-assignments', 'admin-assign-placement', 'admin-send-exam-link', 'admin-revoke-placement', 'admin-complete-placement']);
  for (const name of ['revoke-placement', 'complete-placement']) assert.equal(snapshot.phase21Status[`lms/admin-${name}`], 'served');
  const file = 'apps/backend/src/api/lms-online-test-assignment/routes/admin.ts';
  for (const operation of result.phase21ServedOperations.filter(row => row.ownerPlan === '21-15')) {
    const changed = repositorySnapshot();
    changed.routes[file].find(route => route.handler === operation.handler).config = '{}';
    assert.throws(() => checkContract(changed, { inventoryRequired: false }), /Phase 21 policy order drift/);
  }
});

test('Task 2b adds one capability media read separately from all 49 Admin rows', () => {
  const result = checkContract(repositorySnapshot(), { inventoryRequired: false });
  assert.equal(result.phase21Operations.length, 49);
  assert.equal(result.phase21ServedOperations.length, 49);
  assert.deepEqual(result.examMediaOperations.map(row => row.operationId), ['lms/get-exam-file']);
  assert.equal(result.examMediaOperations[0].functionAPI, null);
  assert.equal(result.exams.length, 4);
});

test('placement retirement refuses restored assignment panels, routes and shared send action', () => {
  const row = PHASE21_RETIREMENTS.find(row => row.plan === '21-16');
  assert.equal(row.action, 'admin::lms.exam-link.send');
  const mutations = [
    ...row.files.map(file => s => { s.retirementSources[file] = 'restored'; }),
    ...row.routes.map(key => s => {
      const [method, path] = key.split(':');
      s.routes['restored-assignment.ts'] = [{ method, path, handler: 'restored', config: '{}' }];
    }),
    ...['apps/backend/src/lms/admin/extensions.ts', ...row.sourceFiles].map(file => s => { s.retirementSources[file] += `\n'${row.action}'`; }),
    ...Object.entries(row.forbiddenSources).flatMap(([file, tokens]) => tokens.map(token => s => { s.retirementSources[file] += `\n${token}`; })),
  ];
  for (const mutate of mutations) {
    const snapshot = repositorySnapshot(); mutate(snapshot);
    assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 retired/);
    assert.throws(() => checkContract(snapshot), /Phase 21 retired/);
  }
});

test('import routes mount their three exact-policy operations before inventory verification', () => {
  const result = checkContract(repositorySnapshot(), { inventoryRequired: false });
  const rows = result.phase21ServedOperations.filter(row => row.functionId === 'function.admin.import');
  assert.deepEqual(rows.map(row => row.operationId).sort(), ['lms/admin-commit-import', 'lms/admin-get-import-preview', 'lms/admin-preview-import']);
  assert.ok(!result.pending.some(row => row.operationId === 'lms/admin-commit-import'));
  for (const row of rows) {
    const changed = repositorySnapshot();
    changed.routes[row.routeFiles[0]].find(route => route.handler === row.handler).config = '{}';
    assert.throws(() => checkContract(changed, { inventoryRequired: false }), /Phase 21 policy order drift/);
  }
});


test('export routes mount exactly three approved operations with exact ordered policies', () => {
  const result = checkContract(repositorySnapshot(), { inventoryRequired: false });
  const rows = result.phase21ServedOperations.filter(row => row.functionId === 'function.admin.export');
  assert.deepEqual(rows.map(row => row.operationId).sort(), ['lms/admin-export-gradebook', 'lms/admin-export-results', 'lms/admin-export-roster']);
  for (const row of rows) {
    const changed = repositorySnapshot();
    changed.routes[row.routeFiles[0]].find(route => route.handler === row.handler).config = '{}';
    assert.throws(() => checkContract(changed, { inventoryRequired: false }), /Phase 21 policy order drift/);
  }
});


test('history retirement refuses restored route, action and startup', () => {
  const mutations = [
    s => { s.routes['restored-history.ts'] = [{ method: 'GET', prefix: '/lms', path: '/learners/:studentId/history', handler: 'restored', config: '{}' }]; },
    s => { s.retirementSources['apps/backend/src/lms/family/admin.ts'] += '\n{ uid: "lms.learner-history.read" }'; },
    s => { s.retirementSources['apps/backend/src/lms/admin/extensions.ts'] += '\n"admin::lms.learner-history.read"'; },
    ...['startLmsHistoryAction', 'registerLmsHistoryRoute'].map(name => s => { s.retirementSources['apps/backend/src/index.ts'] += `\n${name}(strapi);`; }),
  ];
  for (const mutate of mutations) {
    const snapshot = repositorySnapshot(); mutate(snapshot);
    assert.throws(() => checkContract(snapshot, { inventoryRequired: false }), /Phase 21 retired/);
    assert.throws(() => checkContract(snapshot), /Phase 21 retired/);
  }
});
