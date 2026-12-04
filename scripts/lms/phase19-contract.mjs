/*
 * lms-phase-19 (v2.0 Phase 19). Two approved records:
 * - docs/contract-gaps/lms-phase-19-timetable-attendance.md, items 3 to 7 (items 1 and 2 are the content types, item 8
 *   the Strapi admin surface, neither in the shared contract);
 * - docs/contract-gaps/lms-phase-19-schedule-maintenance.md (roadmap decision 2, Phase 19 part), option A.
 * Each item activates only when one of its surfaces is installed, then requires all of them and both records' single
 * `Operator approval:` line. Nothing outside these deltas may change.
 */
export const PHASE19_RECORD = 'docs/contract-gaps/lms-phase-19-timetable-attendance.md';
export const PHASE19_MAINTENANCE_RECORD = 'docs/contract-gaps/lms-phase-19-schedule-maintenance.md';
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
const STATUS = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'];
const REASONS = ['SICK', 'FAMILY', 'APPOINTMENT', 'TRAVEL', 'OTHER'];
const ROUTES = ['apps/backend/src/api/lms-session/routes/timetable.ts'];
const CONTROLLER = 'apps/backend/src/api/lms-session/controllers/timetable.ts';

/* Item 3: the week view row and list. */
export const SESSION_ROW = { type: 'object', additionalProperties: false,
  required: ['documentId', 'class', 'startsAt', 'endsAt', 'status', 'kind', 'campus', 'room', 'onlineLink', 'makeUpForStartsAt', 'originalStartsAt', 'changeNote'],
  properties: {
    documentId: ID,
    class: { type: 'object', additionalProperties: false, required: ['documentId', 'name', 'subjectLevelName'],
      properties: { documentId: ID, name: { type: 'string' }, subjectLevelName: { type: ['string', 'null'] } } },
    startsAt: DATE_TIME, endsAt: DATE_TIME,
    status: { type: 'string', enum: ['SCHEDULED', 'CANCELLED'] }, kind: { type: 'string', enum: ['REGULAR', 'MAKE_UP'] },
    campus: { oneOf: [{ type: 'null' }, clone(NAMED)] },
    room: { type: ['string', 'null'] },
    onlineLink: { type: ['string', 'null'], description: 'Only on SCHEDULED sessions; null on CANCELLED' },
    makeUpForStartsAt: NULLABLE_DATE, originalStartsAt: NULLABLE_DATE, changeNote: { type: ['string', 'null'] } } };
export const LIST_SESSIONS_RESPONSE = { type: 'object', additionalProperties: false, required: ['data'],
  properties: { data: { type: 'array', items: ref('LmsSessionRow') } } };
export const LIST_SESSIONS = {
  row: 'timetable-sessions', method: 'GET', path: '/api/v1/lms/sessions', specPath: '/v1/lms/sessions',
  operationId: 'lms/list-sessions', handler: 'timetable.listSessions', functionAPI: 'functionApi.timetable.listSessions',
  functionId: 'function.timetable.sessions', role: ['Student', 'Tutor'], ownerPlan: '19-03', routeFiles: ROUTES, controllerFile: CONTROLLER,
  parameters: {}, query: { type: 'object', additionalProperties: false, required: ['from', 'to'],
    properties: { from: { type: 'string', format: 'date' }, to: { type: 'string', format: 'date' }, classId: ID } },
  request: null, scope: { resource: 'session', kind: 'collection', student: 'student-sessions', tutor: 'tutor-sessions' },
  projection: 'timetable-sessions', response: { name: 'LmsListSessionsResponse' }, errors: READ_ERRORS,
  description: 'Sessions of the caller\'s current classes (Student) or tutored classes (Tutor) between two centre calendar days, at most 42 days apart (lms-phase-19-timetable-attendance item 3), ordered by start then documentId. The online link only on SCHEDULED sessions. No attendance, Student list or Tutor note.',
};

/* Items 4 and 5: the roll. */
export const ROLL_ENTRY = { type: 'object', additionalProperties: false, required: ['student', 'attendance'], properties: {
  student: ref('LmsPersonSafe'),
  attendance: { oneOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['status', 'absenceReason', 'note', 'recordedAt'], properties: {
    status: { type: 'string', enum: [...STATUS] }, absenceReason: { enum: [...REASONS, null] }, note: { type: ['string', 'null'] }, recordedAt: DATE_TIME } }] } } };
export const ROLL_RESPONSE = { type: 'object', additionalProperties: false, required: ['data'], properties: {
  data: { type: 'object', additionalProperties: false, required: ['session', 'rollOpen', 'updatedAt', 'entries'], properties: {
    session: ref('LmsSessionRow'), rollOpen: { type: 'boolean' }, updatedAt: NULLABLE_DATE,
    entries: { type: 'array', items: ref('LmsSessionRollEntry') } } } } };
export const ROLL_REQUEST = { type: 'object', additionalProperties: false, required: ['data'], properties: {
  data: { type: 'object', additionalProperties: false, required: ['expectedUpdatedAt', 'entries'], properties: {
    expectedUpdatedAt: NULLABLE_DATE,
    entries: { type: 'array', maxItems: 200, items: { type: 'object', additionalProperties: false, required: ['studentId', 'status'], properties: {
      studentId: ID, status: { type: 'string', enum: [...STATUS] }, absenceReason: { enum: [...REASONS, null] },
      note: { type: ['string', 'null'], maxLength: 200 } } } } } } } };
export const GET_ROLL = {
  row: 'session-roll', method: 'GET', path: '/api/v1/lms/sessions/{sessionId}/roll', specPath: '/v1/lms/sessions/{sessionId}/roll',
  operationId: 'lms/get-session-roll', handler: 'timetable.getSessionRoll', functionAPI: 'functionApi.attendance.getSessionRoll',
  functionId: 'function.attendance.roll', role: ['Tutor'], ownerPlan: '19-03', routeFiles: ROUTES, controllerFile: CONTROLLER,
  parameters: { sessionId: ID }, query: { type: 'object', additionalProperties: false, properties: {} },
  request: null, scope: { resource: 'session', kind: 'entity', tutor: 'tutor-session' },
  projection: 'session-roll', response: { name: 'LmsSessionRollResponse' }, errors: READ_ERRORS,
  description: 'The roll of one session for a Tutor of its class (lms-phase-19-timetable-attendance item 4): the session, whether the roll is open (SCHEDULED, from 30 minutes before the start to 14 days after the end), the latest recordedAt, and the class\'s current Students by display name then documentId with any recorded attendance.',
};
export const RECORD_ROLL = {
  row: 'record-session-roll', method: 'PUT', path: '/api/v1/lms/sessions/{sessionId}/roll', specPath: '/v1/lms/sessions/{sessionId}/roll',
  operationId: 'lms/record-session-roll', handler: 'timetable.recordSessionRoll', functionAPI: 'functionApi.attendance.recordSessionRoll',
  functionId: 'function.attendance.roll', role: ['Tutor'], ownerPlan: '19-03', routeFiles: ROUTES, controllerFile: CONTROLLER,
  parameters: { sessionId: ID }, query: { type: 'object', additionalProperties: false, properties: {} },
  request: { name: 'LmsRecordSessionRollRequest' }, scope: { resource: 'session', kind: 'action', tutor: 'tutor-session' },
  projection: 'session-roll', response: { name: 'LmsSessionRollResponse' }, errors: [400, 401, 403, 404, 409, 422, 429, 503],
  description: 'Save the roll of one session in one transaction (lms-phase-19-timetable-attendance item 5): 1 to 200 entries for current Students of the class, each at most once, with the roll\'s expected updatedAt. 409 when the roll is closed or changed since; 422 for a Student outside the class. Entries not sent stay as they are. Returns the roll.',
};

/* Item 6: the Student's own attendance. */
export const OWN_ATTENDANCE_RESPONSE = { type: 'object', additionalProperties: false, required: ['data', 'meta'], properties: {
  data: { type: 'array', items: { type: 'object', additionalProperties: false,
    required: ['sessionId', 'startsAt', 'endsAt', 'class', 'status', 'absenceReason'], properties: {
      sessionId: ID, startsAt: DATE_TIME, endsAt: DATE_TIME, class: clone(NAMED),
      status: { type: 'string', enum: [...STATUS] }, absenceReason: { enum: [...REASONS, null] } } } },
  meta: { type: 'object', additionalProperties: false, required: ['pagination', 'counts'], properties: {
    pagination: clone(PAGINATION),
    counts: { type: 'object', additionalProperties: false, required: ['present', 'late', 'absent', 'excused', 'notRecorded'], properties: Object.fromEntries(
      ['present', 'late', 'absent', 'excused', 'notRecorded'].map(name => [name, { type: 'integer', minimum: 0 }])) } } } } };
export const OWN_ATTENDANCE = {
  row: 'own-attendance', method: 'GET', path: '/api/v1/lms/attendance', specPath: '/v1/lms/attendance',
  operationId: 'lms/list-own-attendance', handler: 'timetable.listOwnAttendance', functionAPI: 'functionApi.attendance.listOwnAttendance',
  functionId: 'function.attendance.own', role: ['Student'], ownerPlan: '19-03', routeFiles: ROUTES, controllerFile: CONTROLLER,
  parameters: {}, query: { type: 'object', additionalProperties: false, properties: { ...clone(PAGE), classId: ID } },
  request: null, scope: { resource: 'attendance', kind: 'collection', student: 'own-attendance' },
  projection: 'own-attendance', response: { name: 'LmsListOwnAttendanceResponse' }, errors: READ_ERRORS,
  description: 'The caller\'s own attendance, newest session first (lms-phase-19-timetable-attendance item 6): session times, class, status and absence reason; never the Tutor note or who recorded it. Counts per status for the filtered set, and notRecorded for ended SCHEDULED sessions of the caller\'s classes with no record.',
};

export const PHASE19_ITEMS = {
  3: { operation: LIST_SESSIONS, added: { LmsSessionRow: () => clone(SESSION_ROW), LmsListSessionsResponse: () => clone(LIST_SESSIONS_RESPONSE) } },
  4: { operation: GET_ROLL, requires: [3], added: { LmsSessionRollEntry: () => clone(ROLL_ENTRY), LmsSessionRollResponse: () => clone(ROLL_RESPONSE) } },
  5: { operation: RECORD_ROLL, requires: [4], added: { LmsRecordSessionRollRequest: () => clone(ROLL_REQUEST) } },
  6: { operation: OWN_ATTENDANCE, added: { LmsListOwnAttendanceResponse: () => clone(OWN_ATTENDANCE_RESPONSE) } },
};
const ORDER = ['3', '4', '5', '6'];
/* Item 7: the three LMS functions, each with one role set. */
export const PHASE19_NEW_FUNCTIONS = {
  'function.timetable.sessions': { name: 'My Week', menuPath: 'Timetable:My Week', roleIds: ['role.student', 'role.tutor'], items: ['3'] },
  'function.attendance.roll': { name: 'Roll', menuPath: 'Timetable:Roll', roleIds: ['role.tutor'], items: ['4', '5'] },
  'function.attendance.own': { name: 'My Attendance', menuPath: 'Timetable:My Attendance', roleIds: ['role.student'], items: ['6'] },
};
export const PHASE19_ROLE_IDS = { Student: 'role.student', Tutor: 'role.tutor' };
const APPROVAL = {
  timetable: /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — as written$/,
  maintenance: /^Operator approval: approved — [^—]+ — \d{4}-\d{2}-\d{2} — option A$/,
};
const RECORD_TEXT = ['`lms/list-sessions`', '`lms/get-session-roll`', '`lms/record-session-roll`', '`lms/list-own-attendance`',
  'GET /api/v1/lms/sessions', 'GET /api/v1/lms/sessions/{sessionId}/roll', 'PUT /api/v1/lms/sessions/{sessionId}/roll', 'GET /api/v1/lms/attendance',
  '`function.timetable.sessions`', '`function.attendance.roll`', '`function.attendance.own`'];

/** The surfaces a new operation installs; the checker requires all or none. */
export function phase19OperationSurfaces(snapshot, row) {
  const key = `${row.method}:${row.path}`;
  return [
    Object.values(snapshot.routes).flat().some(route => route.method === row.method && route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}') === row.specPath),
    snapshot.spec.paths[row.specPath]?.[row.method.toLowerCase()],
    snapshot.spec.components.schemas[row.response.name], snapshot.schemas[row.response.name], snapshot.inputs[row.operationId],
    snapshot.catalogue.functionApis.some(api => api.id === row.functionAPI || api.url === key && api.functionId === row.functionId),
    snapshot.inventory.lms.served.some(entry => entry.catalogueUrl === key),
    snapshot.registry.includes(`"${key}"`),
  ];
}

/** Validates both records' approvals once; returns the active item keys in composition order. */
export function phase19Items(snapshot, need) {
  const active = [];
  for (const item of ORDER) {
    const markers = phase19OperationSurfaces(snapshot, PHASE19_ITEMS[item].operation).map(Boolean);
    if (!markers.some(Boolean)) continue;
    need(markers.every(Boolean), `Partial Phase 19 item ${item} activation`);
    active.push(item);
  }
  for (const item of active) for (const required of PHASE19_ITEMS[item].requires ?? []) need(active.includes(String(required)), `Phase 19 item ${item} needs item ${required}`);
  if (!active.length) return active;
  for (const [record, text] of [['timetable', snapshot.phase19Approval], ['maintenance', snapshot.phase19MaintenanceApproval]]) {
    const lines = typeof text === 'string' ? text.split('\n').filter(line => line.startsWith('Operator approval:')) : [];
    need(lines.length === 1 && APPROVAL[record].test(lines[0]), `Phase 19 ${record} approval missing or malformed`);
  }
  for (const value of RECORD_TEXT) need(snapshot.phase19Approval.includes(value), `Phase 19 record drift: ${value}`);
  return active;
}

export function phase19NewRows(active) {
  return active.map(item => clone(PHASE19_ITEMS[item].operation));
}
export function phase19Compose(active, { operations, schemas }) {
  const next = { ...schemas };
  for (const item of active) for (const [name, build] of Object.entries(PHASE19_ITEMS[item].added)) next[name] = build(next);
  const rows = phase19NewRows(active).map(row => row.request ? { ...row, request: { ...row.request, schema: clone(next[row.request.name]) } } : row);
  return { operations: [...operations, ...rows], schemas: next };
}

/** The exact inverse of every installed Phase 19 surface, for fixtures that need the pre-Phase-19 state. Mutates and returns the snapshot. */
export function withoutPhase19(s) {
  for (const item of [...ORDER].reverse()) {
    const row = PHASE19_ITEMS[item].operation;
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
    for (const name of Object.keys(PHASE19_ITEMS[item].added)) { delete s.spec.components.schemas[name]; delete s.schemas[name]; }
  }
  for (const id of Object.keys(PHASE19_NEW_FUNCTIONS)) {
    s.catalogue.functions = s.catalogue.functions.filter(fn => fn.id !== id);
    for (const role of s.catalogue.roles) role.functionIds = role.functionIds.filter(fn => fn !== id);
  }
  return s;
}
