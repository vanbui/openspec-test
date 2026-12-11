// Independently approved capability addition; never an Admin row or FunctionAPI.
export { EXAM_MEDIA_ID as PHASE21_EXAM_MEDIA_OPERATION } from './exam-media-contract.mjs';
/** Closed additive register approved in lms-phase-21-admin-operations, sections 1–13. */
import { ROLL_REQUEST, ROLL_RESPONSE, SESSION_ROW } from './phase19-contract.mjs';
export const PHASE21_RECORD = 'docs/contract-gaps/lms-phase-21-admin-operations.md';
export const LEGACY_APPROVAL = 'lms/legacy-admin-approve-enrolment';
/** Exact shipping retirement delta; older ledgers and the private legacy service contract remain immutable. */
export const PHASE21_RETIREMENTS = Object.freeze([Object.freeze({
  plan: '21-08', row: '47', operationId: LEGACY_APPROVAL,
  action: 'admin::lms.enrolment.approve',
  routes: ['POST:/lms/enrolments/{enrolmentId}/approve', 'POST:/lms/enrolments/{enrolmentId}/password-setup'],
  files: ['apps/backend/src/lms/enrolment/admin-routes.ts', 'apps/backend/src/lms/enrolment/password-setup-route.ts', 'apps/backend/src/admin/lms/approval-panel.tsx'],
}), Object.freeze({
  plan: '21-10', action: 'admin::lms.families.manage',
  routes: ['GET:/lms/learners', 'GET:/lms/learners/{studentId}/family', 'POST:/lms/learners/{studentId}/guardians',
    'POST:/lms/guardian-links/{linkId}/revoke', 'POST:/lms/learners/{studentId}/consents'],
  files: [], sourceFiles: ['apps/backend/src/lms/family/admin.ts'],
  startup: ['startLmsFamilyActions', 'registerLmsFamilyRoutes'],
}), Object.freeze({
  plan: '21-14', action: 'admin::lms.sessions.generate', additionalActions: ['admin::lms.sessions.change'],
  routes: ['POST:/lms/classes/{classId}/sessions/generate', 'POST:/lms/sessions/{sessionId}/cancel',
    'POST:/lms/sessions/{sessionId}/move', 'POST:/lms/sessions/{sessionId}/make-up'],
  files: ['apps/backend/src/lms/timetable/admin.ts', 'apps/backend/src/admin/lms/timetable/page.tsx',
    'apps/backend/src/admin/lms/timetable/session-panel.tsx', 'apps/backend/src/admin/lms/timetable/state.ts'],
  sourceFiles: ['apps/backend/src/admin/lms/pages.tsx', 'apps/backend/src/lms/timetable/writes.ts'],
  startup: ['startLmsTimetableActions', 'registerLmsTimetableRoutes'],
  forbiddenSources: {
    'apps/backend/src/admin/app.tsx': ['SessionPanel', 'session-panel', './lms/timetable', '/plugins/lms/timetable', 'LMS timetable'],
    'apps/backend/src/admin/lms/pages.tsx': ['Timetable', './timetable/'],
  },
}), Object.freeze({
  plan: '21-16', action: 'admin::lms.exam-link.send', additionalActions: [],
  routes: ['GET:/lms/test-assignments', 'POST:/lms/test-assignments',
    'POST:/lms/test-assignments/{assignmentId}/exam-link', 'POST:/lms/test-assignments/{assignmentId}/revoke'],
  files: ['apps/backend/src/admin/lms/test-assignments/page.tsx'],
  sourceFiles: ['apps/backend/src/lms/admin/exam-links.ts', 'apps/backend/src/lms/admin/assignments/routes.ts'],
  forbiddenSources: {
    'apps/backend/src/admin/app.tsx': ['Assignments', 'assignment-panel', 'test-assignments', 'injectComponent'],
    'apps/backend/src/admin/lms/pages.tsx': ['Assignments', 'test-assignments'],
    'apps/backend/src/admin/lms/authoring/page.tsx': ['value="entrance"', 'Subject level'],
  },
}), Object.freeze({
  plan: '21-23', action: 'admin::lms.learner-history.read',
  routes: ['GET:/lms/learners/{studentId}/history'],
  files: [], sourceFiles: ['apps/backend/src/lms/family/admin.ts'],
  startup: ['startLmsHistoryAction', 'registerLmsHistoryRoute'],
})]);
const clone = value => structuredClone(value);
const text = maxLength => ({ type: 'string', ...(maxLength ? { maxLength } : {}) });
const enumeration = (...values) => ({ type: 'string', enum: values });
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, required, properties });
const array = (items, extra = {}) => ({ type: 'array', items, ...extra });
const nullable = schema => ({ oneOf: [schema, { type: 'null' }] });
const ref = name => ({ $ref: `#/components/schemas/${name}` });
const ID = { type: 'string', pattern: '^[a-z0-9]{24}$' };
const INSTANT = { type: 'string', format: 'date-time', pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?Z$' };
const DAY = { type: 'string', format: 'date' };
const UUID = { type: 'string', format: 'uuid', pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' };
const DIGEST = { type: 'string', pattern: '^[a-f0-9]{64}$' };
const REASON = { type: 'string', minLength: 1, maxLength: 500, pattern: '^\\S(?:[\\s\\S]*\\S)?$' };
const HTTPS = { type: 'string', maxLength: 2048, pattern: '^https://[^\\s]+$' };
const BOOL = { type: 'boolean' };
const COUNT = { type: 'integer', minimum: 0 };
const PAGE = { page: { type: 'integer', minimum: 1, maximum: 100000, default: 1 }, pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 25 } };
const PAGINATION = object({ page: PAGE.page, pageSize: PAGE.pageSize, total: COUNT, hasMore: BOOL });
const W = { expectedUpdatedAt: INSTANT, requestId: UUID };
const REF = object({ documentId: ID, name: text() });
const SHORT_PERSON = object({ documentId: ID, displayName: text() });
const STATUS = enumeration('PENDING', 'APPROVED', 'REJECTED');
export const LIFECYCLE = enumeration('APPLICANT', 'WAITLIST', 'TRIAL', 'PLACEMENT', 'ENROLLED', 'WITHDRAWN', 'TRANSFERRED', 'REJECTED');
const OUTCOME = enumeration('ATTENDED', 'NO_SHOW', 'CANCELLED');
const CONSENT_KIND = enumeration('AI_MARKING', 'MEDIA', 'COMMUNICATION');
const IMPORT_KIND = enumeration('STUDENTS', 'FAMILIES', 'CLASSES');
const RELATIONSHIP = enumeration('PARENT', 'GUARDIAN', 'CARER');
const one = data => object({ data });
const page = items => object({ data: array(items), pagination: PAGINATION });
const optionalObject = properties => object(properties, []);
const PROFILE = optionalObject({ contactPhone: text(40), guardianName: text(120), guardianEmail: { ...text(254), format: 'email' }, guardianPhone: text(40),
  gender: enumeration('MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'), dateOfBirth: DAY, homeAddress: text(500), daySchool: text(120), daySchoolLevel: enumeration(...Array.from({ length: 12 }, (_, i) => `Y${i + 1}`)), campusId: ID });
PROFILE.minProperties = 1;
const CLASS_INPUT = { className: text(120), subjectLevelId: ID, academicPeriodId: ID, campusId: ID,
  description: text(500), startDate: DAY, endDate: DAY, classDayTime: text(120), zoomLink: HTTPS };
const ENROLMENT = object({ documentId: ID, firstName: text(), lastName: text(), campus: nullable(REF), enrolmentStatus: STATUS,
  lifecycleStatus: nullable(LIFECYCLE), academicPeriod: nullable(REF), subjectLevel: nullable(REF), lmsClass: nullable(REF),
  provisionedUser: nullable(SHORT_PERSON), lifecycleChangedAt: nullable(INSTANT), updatedAt: INSTANT, contactPending: BOOL });
const CONTACT = object({ decisionEventId: ID, action: text(), createdAt: INSTANT, summary: text(), reason: text(500),
  recipient: object({ name: text(), phone: nullable(text(40)), email: nullable({ ...text(254), format: 'email' }) }) });
const DETAIL = object({ ...ENROLMENT.properties, contactEmail: text(254), contactPhone: nullable(text(40)), guardianName: nullable(text(120)),
  guardianEmail: nullable(text(254)), guardianPhone: nullable(text(40)), familyEnrolmentId: nullable(ID), dateOfBirth: nullable(DAY), yearLevel: nullable(text()),
  daySchool: nullable(text(120)), requestedConsents: nullable(object(Object.fromEntries(CONSENT_KIND.enum.map(kind => [kind, BOOL])))),
  childHasOwnEmail: nullable(BOOL), predecessorId: nullable(ID), trial: nullable(object({ sessionId: ID, outcome: nullable(OUTCOME) })),
  placement: nullable(object({ assignmentId: ID, attemptStatus: enumeration('NONE', 'IN_PROGRESS', 'SUBMITTED') })), pendingContacts: array(CONTACT, { maxItems: 50 }) });
const PERSON = object({ documentId: ID, displayName: text(), email: { ...text(254), format: 'email' }, accountStatus: enumeration('active', 'inactive'), lmsRoles: array(text()), updatedAt: INSTANT });
const FAMILY = object({ student: PERSON, links: array(object({ documentId: ID, guardian: PERSON, relationship: RELATIONSHIP, status: enumeration('ACTIVE', 'REVOKED'),
  source: text(), linkedAt: INSTANT, revokedAt: nullable(INSTANT), updatedAt: INSTANT })), consents: array(object({ kind: CONSENT_KIND,
    status: enumeration('GIVEN', 'WITHDRAWN', 'NOT_GIVEN'), recordedAt: nullable(INSTANT), recordedVia: nullable(enumeration('PARENT', 'ENROLMENT', 'CENTRE')) })) });
const CLASS = object({ documentId: ID, className: text(120), description: nullable(text(500)), startDate: nullable(DAY), endDate: nullable(DAY),
  academicPeriod: REF, subjectLevel: REF, campus: REF, classDayTime: nullable(text(120)), zoomLink: nullable(HTTPS), tutors: array(PERSON), studentCount: COUNT, updatedAt: INSTANT });
const AUDIT_ACTIONS = ['ENROLMENT_APPROVED', 'ENROLMENT_REJECTED', 'ENROLMENT_PLACED', 'ENROLMENT_TRIAL_BOOKED', 'ENROLMENT_TRIAL_COMPLETED', 'ENROLMENT_WITHDRAWN',
  'ENROLMENT_REENROLMENT_CREATED', 'ENROLMENT_TRANSFERRED', 'ENROLMENT_TRANSFER_RECEIVED', 'FAMILY_CONTACT_RECORDED', 'FAMILY_CONTACT_CANCELLED', 'PASSWORD_SETUP_REQUESTED',
  'LEARNER_PROFILE_UPDATED', 'GUARDIAN_LINKED', 'GUARDIAN_UNLINKED', 'CONSENT_RECORDED', 'TUTOR_ROLE_GRANTED', 'TUTOR_ROLE_REVOKED', 'CLASS_CREATED', 'CLASS_UPDATED', 'CLASS_TUTORS_CHANGED',
  'SESSIONS_GENERATED', 'SESSION_CANCELLED', 'SESSION_MOVED', 'SESSION_MAKE_UP', 'ATTENDANCE_CORRECTED', 'PLACEMENT_ASSIGNED', 'PLACEMENT_LINK_REQUESTED', 'PLACEMENT_LINK_SENT',
  'PLACEMENT_LINK_FAILED', 'PLACEMENT_REVOKED', 'PLACEMENT_COMPLETED', 'IMPORT_PREVIEWED', 'IMPORT_COMMITTED', 'DATA_EXPORTED', 'LEARNER_RECORD_OPENED'];
const TARGET_TYPES = ['enrolment', 'learner-profile', 'class', 'session', 'placement', 'import-preview', 'export', 'event-log'];
const AUDIT = object({ documentId: ID, occurredAt: INSTANT, actor: object({ documentId: nullable(ID), displayName: text(), role: text() }), action: text(),
  target: object({ type: enumeration(...TARGET_TYPES), documentId: ID, label: text(200) }), student: nullable(SHORT_PERSON), reason: nullable(text(500)), summary: text(),
  changes: array(object({ field: text(), before: nullable(text()), after: nullable(text()) })), correlationId: nullable(UUID) });
const PLACEMENT = object({ documentId: ID, enrolmentId: nullable(ID), student: SHORT_PERSON, test: object({ documentId: ID, title: text(), subjectLevel: REF }),
  purpose: enumeration('ENTRANCE', 'PLACEMENT'), assignedAt: INSTANT, sentAt: nullable(INSTANT), sendCount: COUNT, revokedAt: nullable(INSTANT),
  attempt: enumeration('NONE', 'IN_PROGRESS', 'SUBMITTED'), updatedAt: INSTANT,
  result: { oneOf: [{ type: 'null' }, object({ score: { type: 'integer', minimum: 0, maximum: 100 },
    maxScore: { type: 'integer', enum: [100] }, submittedAt: { type: 'string', format: 'date-time' } })] } });
const PREVIEW_METADATA = { documentId: ID, kind: IMPORT_KIND, digest: DIGEST, status: enumeration('READY', 'INVALID', 'COMMITTED', 'EXPIRED'), expiresAt: INSTANT, updatedAt: INSTANT,
  counts: object({ rows: COUNT, creates: COUNT, errors: COUNT }) };
// Services enforce nonempty partial updates, minItems/minProperties and cross-field/relational cardinality.
export const PHASE21_SERVICE_OBLIGATIONS = Object.freeze([
  'Nonempty profile and partial ClassInput; nonempty import file and 1–6 family children; 500 import rows, 1000 characters per cell and 2 MiB file.',
  'Approve CLASS requires classId only; WAITLIST requires subjectLevelId and academicPeriodId only; validate references in the transaction.',
  'Distinct Tutor set at most 20; whole-roll duplicate/member/reason checks; generation at most 200; sessions range 42 days; audit range 366 days.',
  'Roll.expectedUpdatedAt is null before first attendance and max(recordedAt) thereafter; never Session.updatedAt.',
  'Replay before concurrency; self-target refusal, contact backlog 50, import staleness and export cap 10000 before writes or bytes.',
]);
const rowValues = object({
  studentKey: text(64), firstName: text(120), lastName: text(120), email: text(254), campusId: ID, dateOfBirth: DAY, yearLevel: enumeration(...Array.from({ length: 12 }, (_, i) => `Y${i + 1}`)),
  daySchool: text(120), contactPhone: text(40), guardianName: text(120), guardianEmail: text(254), guardianPhone: text(40), subjectIds: array(ID, { maxItems: 10 }),
  familyKey: text(64), childKey: text(64), guardianFirstName: text(120), guardianLastName: text(120), relationship: RELATIONSHIP, privacyNoticeVersion: text(40),
  childFirstName: text(120), childLastName: text(120), childEmail: text(254), AI_MARKING: BOOL, MEDIA: BOOL, COMMUNICATION: BOOL,
  classKey: text(64), ...CLASS_INPUT, tutorIds: array(ID, { maxItems: 20, uniqueItems: true }),
}, []);
const PREVIEW_ROWS = array(object({ rowNumber: { type: 'integer', minimum: 1 }, key: text(64), action: enumeration('CREATE', 'ERROR'), values: rowValues,
  errors: array(object({ column: text(), code: text(), message: text() })) }), { maxItems: 100 });
export const PHASE21_SCHEMAS = {
  LmsAdminEnrolment: ENROLMENT, LmsAdminEnrolmentDetail: DETAIL, LmsAdminPerson: PERSON,
  LmsAdminPersonDetail: object({ ...PERSON.properties, learnerProfile: nullable(object({ ...PROFILE.properties, updatedAt: INSTANT }, ['updatedAt'])) }),
  LmsAdminFamily: FAMILY, LmsAdminClass: CLASS, LmsAdminAuditEvent: AUDIT, LmsAdminPlacementAssignment: PLACEMENT,
  LmsAdminEnrolmentAction: object({ enrolment: ref('LmsAdminEnrolmentDetail'), successor: nullable(ref('LmsAdminEnrolmentDetail')), eventIds: array(ID), passwordSetup: enumeration('sent', 'failed', 'not-configured') }, ['enrolment', 'successor', 'eventIds']),
  LmsAdminRosterRow: object({ studentId: ID, displayName: text(), enrolmentId: nullable(ID), lifecycleStatus: nullable(LIFECYCLE), yearLevel: nullable(text()), campus: REF, period: REF }),
  LmsAdminImportPreview: object({ ...PREVIEW_METADATA, rows: PREVIEW_ROWS }),
  LmsAdminImportPreviewPage: object({ ...PREVIEW_METADATA, rows: PREVIEW_ROWS, pagination: PAGINATION }),
  LmsAdminImportCommit: object({ previewId: ID, kind: IMPORT_KIND, created: COUNT, documentIds: array(ID), eventId: ID }),
  LmsAdminSession: object({ ...SESSION_ROW.properties, updatedAt: { type: 'string', format: 'date-time' } }),
};
const query = (properties = {}, required = []) => object(properties, required);
const paged = properties => query({ ...properties, ...PAGE });
const schemas = PHASE21_SCHEMAS;
const groups = {
  enrolments: ['enrolment', 'admin-enrolments', 'Admin:Enrolments'], people: ['learner-profile', 'admin-people', 'Admin:People'],
  classes: ['class', 'admin-classes', 'Admin:Classes'], timetable: ['session', 'admin-timetable', 'Admin:Timetable'],
  placement: ['placement', 'admin-placement', 'Admin:Placement'], import: ['import-preview', 'admin-import', 'Admin:Data:Import'],
  export: ['export', 'admin-export', 'Admin:Data:Export'], audit: ['event-log', 'admin-audit', 'Admin:Audit'],
};
export const PHASE21_ROLE = { id: 'role.lms_administrator', name: 'LMS Administrator', birthright: false, application: 'lms' };
export const PHASE21_FUNCTIONS = Object.fromEntries(Object.entries(groups).map(([name, [, , menuPath]]) => [`function.admin.${name}`, {
  name: name[0].toUpperCase() + name.slice(1), menuPath, roleIds: [PHASE21_ROLE.id],
}]));
export const PHASE21_STATUS = {
  'lms/admin-list-enrolments': 'served',
};
export const PHASE21_ROWS = [];
function compactResponse(value) {
  if (!value || typeof value !== 'object') return value;
  for (const [name, shape] of Object.entries(PHASE21_SCHEMAS).slice(0, 14)) if (JSON.stringify(value) === JSON.stringify(shape)) return ref(name);
  if (JSON.stringify(value) === JSON.stringify(SESSION_ROW)) return ref('LmsSessionRow');
  if (JSON.stringify(value) === JSON.stringify(ROLL_RESPONSE)) return ref('LmsSessionRollResponse');
  if (Array.isArray(value)) return value.map(compactResponse);
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, compactResponse(child)]));
}
function add(group, method, path, name, suffix, kind, input, required, response, options = {}) {
  const [resource, admin] = groups[group];
  const stem = `LmsAdminPortal${suffix[0].toUpperCase() + suffix.slice(1)}`;
  const request = method === 'GET' ? null : { name: `${stem}Request`, schema: one(object(input, required)) };
  if (request) schemas[request.name] = request.schema;
  if (response) schemas[`${stem}Response`] = compactResponse(response);
  const parameters = Object.fromEntries([...path.matchAll(/\{(\w+)\}/g)].map(([, key]) => [key, clone(ID)]));
  const scope = { resource, kind, params: Object.keys(parameters), admin, writable: request ? Object.keys(input) : [] };
  const ownerPlan = options.ownerPlan ?? ({ enrolments: '21-04', people: '21-09', classes: '21-11', timetable: '21-13', placement: '21-15', import: '21-17', export: '21-21', audit: '21-03' })[group];
  const api = group === 'enrolments' ? 'lms-enrolment' : ({ people: 'lms-learner-profile', classes: 'lms-class', timetable: 'lms-session', placement: 'lms-online-test-assignment', import: 'lms-import-preview', export: 'lms-class', audit: 'lms-event-log' })[group];
  PHASE21_ROWS.push({ row: `admin-${name}`, operationId: `lms/admin-${name}`, method, path: `/api/v1/lms/admin${path}`, specPath: `/v1/lms/admin${path}`,
    functionAPI: `functionApi.admin.${suffix}`, functionId: `function.admin.${group}`, role: ['LMS Administrator'], parameters,
    query: method === 'GET' ? input : query(), request, scope, projection: `admin-${resource}`, response: response ? { name: `${stem}Response` } : null,
    success: kind === 'create' && group !== 'export' ? 201 : 200, mime: options.mime ?? 'application/json', ownerPlan,
    routeFiles: [`apps/backend/src/api/${api}/routes/admin.ts`], controllerFile: `apps/backend/src/api/${api}/controllers/admin.ts`, handler: `admin.${suffix}`,
    ...(options.versionSource ? { versionSource: options.versionSource } : {}),
  });
  PHASE21_STATUS[`lms/admin-${name}`] = ['export-roster', 'export-gradebook', 'export-results', 'commit-import', 'preview-import', 'get-import-preview', 'revoke-placement', 'complete-placement', 'send-exam-link', 'list-placement-tests', 'list-placement-assignments', 'assign-placement', 'get-session-roll', 'correct-session-roll', 'cancel-session', 'move-session', 'book-make-up', 'generate-sessions', 'set-class-tutors', 'create-class', 'update-class', 'get-class', 'get-roster', 'grant-tutor', 'revoke-tutor', 'get-family', 'link-guardian', 'revoke-guardian', 'record-consent', 'list-people', 'get-person', 'update-learner-profile', 'list-enrolments', 'get-learner-history', 'list-audit-events', 'list-classes', 'get-references', 'approve-enrolment', 'get-enrolment', 'reject-enrolment', 'record-family-contact', 'resend-password-setup', 'place-enrolment', 'book-trial', 'complete-trial', 'list-sessions', 'withdraw-enrolment', 'reenrol-enrolment', 'transfer-enrolment'].includes(name) ? 'served' : 'pending';
}
const actionResponse = one(ref('LmsAdminEnrolmentAction'));
const action = (path, name, suffix, extra = {}, optional = [], options = {}) => add('enrolments', 'POST', `/enrolments/{enrolmentId}/${path}`, name, suffix, 'action',
  { ...W, ...extra }, [...Object.keys(W), ...Object.keys(extra).filter(key => !optional.includes(key))], actionResponse, options);
add('enrolments', 'GET', '/enrolments', 'list-enrolments', 'listEnrolments', 'collection', paged({ status: STATUS, lifecycleStatus: LIFECYCLE, campusId: ID, classId: ID, academicPeriodId: ID, contactPending: BOOL, q: text(120) }), [], page(ref('LmsAdminEnrolment')), { ownerPlan: '21-01' });
add('enrolments', 'GET', '/enrolments/{enrolmentId}', 'get-enrolment', 'getEnrolment', 'entity', query(), [], one(ref('LmsAdminEnrolmentDetail')));
action('approve', 'approve-enrolment', 'approveEnrolment', { destination: enumeration('CLASS', 'WAITLIST'), classId: ID, subjectLevelId: ID, academicPeriodId: ID, reason: REASON }, ['classId', 'subjectLevelId', 'academicPeriodId']);
action('reject', 'reject-enrolment', 'rejectEnrolment', { reason: REASON });
action('place', 'place-enrolment', 'placeEnrolment', { classId: ID, reason: REASON }, [], { ownerPlan: '21-05' });
action('trial', 'book-trial', 'bookTrial', { sessionId: ID, reason: REASON }, [], { ownerPlan: '21-05' });
action('trial_outcome', 'complete-trial', 'completeTrial', { outcome: OUTCOME, reason: REASON }, [], { ownerPlan: '21-05' });
action('withdraw', 'withdraw-enrolment', 'withdrawEnrolment', { reason: REASON }, [], { ownerPlan: '21-05' });
action('reenrol', 'reenrol-enrolment', 'reenrolEnrolment', { targetClassId: ID, reason: REASON }, [], { ownerPlan: '21-06' });
action('transfer', 'transfer-enrolment', 'transferEnrolment', { targetClassId: ID, reason: REASON }, [], { ownerPlan: '21-06' });
action('family_contact', 'record-family-contact', 'recordFamilyContact', { decisionEventId: ID, channel: enumeration('PHONE', 'IN_PERSON', 'EMAIL'), contactedAt: INSTANT, outcome: text(200), sendReference: text(120) }, ['sendReference']);
add('enrolments', 'POST', '/enrolments/{enrolmentId}/password_setup', 'resend-password-setup', 'resendPasswordSetup', 'action', W, Object.keys(W), one(object({ passwordSetup: enumeration('sent', 'failed', 'not-configured') })));
add('people', 'GET', '/people', 'list-people', 'listPeople', 'collection', paged({ q: text(120), role: enumeration('Student', 'Tutor', 'Parent', 'LMS Administrator'), campusId: ID }), [], page(PERSON));
add('people', 'GET', '/people/{personId}', 'get-person', 'getPerson', 'entity', query(), [], one(ref('LmsAdminPersonDetail')));
add('people', 'PUT', '/people/{personId}/learner_profile', 'update-learner-profile', 'updateLearnerProfile', 'action', { ...W, profile: PROFILE }, [...Object.keys(W), 'profile'], one(ref('LmsAdminPersonDetail')));
add('people', 'GET', '/people/{personId}/family', 'get-family', 'getFamily', 'entity', query(), [], one(FAMILY));
add('people', 'POST', '/people/{personId}/guardians', 'link-guardian', 'linkGuardian', 'action', { ...W, guardianEmail: { ...text(254), format: 'email' }, relationship: RELATIONSHIP, reason: REASON }, [...Object.keys(W), 'guardianEmail', 'relationship', 'reason'], one(FAMILY));
for (const [path, name, suffix, extra, response] of [
  ['/guardian_links/{linkId}/revoke', 'revoke-guardian', 'revokeGuardian', {}, FAMILY],
  ['/people/{personId}/consents', 'record-consent', 'recordConsent', { kind: CONSENT_KIND, status: enumeration('GIVEN', 'WITHDRAWN') }, FAMILY],
  ['/people/{personId}/tutor_role', 'grant-tutor', 'grantTutor', {}, PERSON],
  ['/people/{personId}/tutor_role/revoke', 'revoke-tutor', 'revokeTutor', {}, PERSON],
]) { const data = { ...W, ...extra, reason: REASON }; add('people', 'POST', path, name, suffix, 'action', data, Object.keys(data), one(response)); }
add('people', 'GET', '/people/{personId}/history', 'get-learner-history', 'getLearnerHistory', 'entity', paged({ eventType: enumeration(...AUDIT_ACTIONS), from: INSTANT, to: INSTANT }), [], page(AUDIT), { ownerPlan: '21-03' });
add('classes', 'GET', '/classes', 'list-classes', 'listClasses', 'collection', paged({ campusId: ID, academicPeriodId: ID, subjectLevelId: ID, q: text(120) }), [], page(CLASS), { ownerPlan: '21-04' });
add('classes', 'GET', '/classes/{classId}', 'get-class', 'getClass', 'entity', query(), [], one(CLASS));
add('classes', 'POST', '/classes', 'create-class', 'createClass', 'create', { requestId: UUID, ...CLASS_INPUT }, ['requestId', 'className', 'subjectLevelId', 'academicPeriodId', 'campusId'], one(CLASS));
add('classes', 'PUT', '/classes/{classId}', 'update-class', 'updateClass', 'action', { ...W, ...CLASS_INPUT }, Object.keys(W), one(CLASS));
add('classes', 'PUT', '/classes/{classId}/tutors', 'set-class-tutors', 'setClassTutors', 'action', { ...W, tutorIds: array(ID, { maxItems: 20, uniqueItems: true }), reason: REASON }, [...Object.keys(W), 'tutorIds', 'reason'], one(CLASS));
add('classes', 'GET', '/classes/{classId}/roster', 'get-roster', 'getRoster', 'entity', paged({}), [], page(ref('LmsAdminRosterRow')));
add('classes', 'GET', '/references', 'get-references', 'getReferences', 'collection', object({ kind: enumeration('campuses', 'academicPeriods', 'subjectLevels', 'tutors'), q: text(120), ...PAGE }, ['kind']), [], page(object({ ...REF.properties, startDate: nullable({ type: 'string', format: 'date-time' }), endDate: nullable({ type: 'string', format: 'date-time' }) }, ['documentId', 'name'])), { ownerPlan: '21-04' });
add('timetable', 'GET', '/sessions', 'list-sessions', 'listSessions', 'collection', query({ from: DAY, to: DAY, classId: ID, campusId: ID }, ['from', 'to']), [], one(object({ sessions: array(ref('LmsAdminSession')) })), { ownerPlan: '21-05' });
add('timetable', 'POST', '/classes/{classId}/sessions/generate', 'generate-sessions', 'generateSessions', 'action', { ...W, weekday: { type: 'integer', minimum: 1, maximum: 7 }, startTime: { type: 'string', pattern: '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$' }, durationMinutes: { type: 'integer', minimum: 1, maximum: 480 }, campusId: ID, room: text(100), onlineLink: HTTPS, reason: REASON }, [...Object.keys(W), 'weekday', 'startTime', 'durationMinutes', 'reason'], one(object({ createdIds: array(ID, { maxItems: 200 }), skipped: COUNT })));
for (const [path, name, suffix] of [['cancel', 'cancel-session', 'cancelSession'], ['move', 'move-session', 'moveSession'], ['make_up', 'book-make-up', 'bookMakeUp']]) {
  const extra = path === 'cancel' ? {} : { startsAt: INSTANT, endsAt: INSTANT, campusId: ID, room: text(100), onlineLink: HTTPS };
  const data = { ...W, ...extra, changeNote: text(200), reason: REASON };
  add('timetable', 'POST', `/sessions/{sessionId}/${path}`, name, suffix, 'action', data, [...Object.keys(W), ...(path === 'cancel' ? [] : ['startsAt', 'endsAt']), 'changeNote', 'reason'], one(ref('LmsAdminSession')));
}
add('timetable', 'GET', '/sessions/{sessionId}/roll', 'get-session-roll', 'getSessionRoll', 'entity', query(), [], ROLL_RESPONSE);
add('timetable', 'PUT', '/sessions/{sessionId}/roll', 'correct-session-roll', 'correctSessionRoll', 'action', { ...W, expectedUpdatedAt: { ...INSTANT, type: ['string', 'null'] }, entries: ROLL_REQUEST.properties.data.properties.entries, reason: REASON }, [...Object.keys(W), 'entries', 'reason'], ROLL_RESPONSE, { versionSource: 'Roll.updatedAt: null before first recording; max(recordedAt) thereafter' });
add('placement', 'GET', '/placement_tests', 'list-placement-tests', 'listPlacementTests', 'collection', paged({ subjectLevelId: ID }), [], page(object({ documentId: ID, title: text(), subjectLevel: REF })));
add('placement', 'GET', '/placement_assignments', 'list-placement-assignments', 'listPlacementAssignments', 'collection', paged({ enrolmentId: ID, testId: ID }), [], page(PLACEMENT));
for (const [path, name, suffix, extra, response] of [
  ['/enrolments/{enrolmentId}/placement_assignments', 'assign-placement', 'assignPlacement', { testId: ID, reason: REASON }, PLACEMENT],
  ['/placement_assignments/{assignmentId}/exam_link', 'send-exam-link', 'sendExamLink', {}, object({ assignmentId: ID, delivery: enumeration('sent', 'failed', 'not-configured') })],
  ['/placement_assignments/{assignmentId}/revoke', 'revoke-placement', 'revokePlacement', { reason: REASON }, PLACEMENT],
  ['/enrolments/{enrolmentId}/placement_complete', 'complete-placement', 'completePlacement', { assignmentId: ID, reason: REASON }, ref('LmsAdminEnrolmentAction')],
]) { const data = { ...W, ...extra }; add('placement', 'POST', path, name, suffix, 'action', data, Object.keys(data), one(response)); }
add('import', 'POST', '/imports/preview', 'preview-import', 'previewImport', 'create', { requestId: UUID, kind: IMPORT_KIND }, ['requestId', 'kind'], one(ref('LmsAdminImportPreview')), { mime: 'multipart/form-data' });
add('import', 'GET', '/imports/{previewId}', 'get-import-preview', 'getImportPreview', 'entity', paged({}), [], one(ref('LmsAdminImportPreviewPage')));
add('import', 'POST', '/imports/{previewId}/commit', 'commit-import', 'commitImport', 'action', { ...W, digest: DIGEST }, [...Object.keys(W), 'digest'], one(ref('LmsAdminImportCommit')), { ownerPlan: '21-18' });
for (const [name, suffix] of [['roster', 'Roster'], ['gradebook', 'Gradebook'], ['results', 'Results']]) {
  const data = { requestId: UUID, classId: ID, ...(name === 'results' ? { academicPeriodId: ID } : {}), format: enumeration('CSV', 'XLSX') };
  add('export', 'POST', `/exports/${name}`, `export-${name}`, `export${suffix}`, 'create', data, Object.keys(data), null);
}
add('audit', 'GET', '/audit_events', 'list-audit-events', 'listAuditEvents', 'collection', paged({ actorId: ID, action: enumeration(...AUDIT_ACTIONS), targetType: enumeration(...TARGET_TYPES), targetId: ID, studentId: ID, from: INSTANT, to: INSTANT }), [], page(AUDIT));
export const PHASE21_ERRORS = Object.freeze(['SELF_ADMINISTRATION_REFUSED', 'CONTACT_BACKLOG_FULL', 'REQUEST_ID_REUSED', 'STALE_STATE', 'IMPORT_PREVIEW_STALE', 'EXPORT_TOO_LARGE']);
export const PHASE21_CSV = 'text/csv; charset=utf-8';
export const PHASE21_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export function phase21Policies(row) { const operation = `${row.method}:${row.path}`; return {
  auth: { strategies: ['idambox-keycloak'] }, policies: [
    { name: 'global::idambox-app-enabled', config: { application: 'lms' } },
    { name: 'global::idambox-function-api', config: { application: 'lms', operation } },
    { name: 'global::lms-record-scope', config: { operation } },
  ],
}; }
export function phase21Spec(row) {
  const headers = { 'Cache-Control': { schema: { type: 'string', const: 'private, no-store' } } };
  const errorCodes = [400, 401, 403, 404, 409, 429, 503, ...(row.scope.resource === 'export' || row.mime === 'multipart/form-data' ? [413] : [])];
  const binary = { schema: { type: 'string', format: 'binary' } };
  const responses = Object.fromEntries(errorCodes.map(code => [code, { description: 'Safe refusal', headers, content: { 'application/json': { schema: ref('LmsError') } } }]));
  responses[row.success] = { description: 'Success', headers: { ...headers, ...(!row.response ? { 'Content-Disposition': { schema: text() } } : {}) },
    content: row.response ? { 'application/json': { schema: ref(row.response.name) } } : { [PHASE21_CSV]: binary, [PHASE21_XLSX]: binary } };
  return { operationId: row.operationId, servers: [{ url: '/api' }], security: [{ idamboxKeycloakBearer: [] }],
    parameters: [...Object.entries(row.parameters).map(([name, schema]) => ({ name, in: 'path', required: true, schema })),
      ...Object.entries(row.query.properties).map(([name, schema]) => ({ name, in: 'query', required: row.query.required.includes(name), schema }))],
    ...(row.request ? { requestBody: { required: true, content: { [row.mime]: row.mime === 'multipart/form-data'
      ? { schema: object({ file: { type: 'string', format: 'binary' }, data: row.request.schema.properties.data }), encoding: { data: { contentType: 'application/json' } } }
      : { schema: ref(row.request.name) } } } } : {}), responses,
    'x-lms-scope': row.scope, 'x-lms-projection': row.projection, 'x-lms-error-codes': PHASE21_ERRORS,
    ...(row.versionSource ? { 'x-lms-version-source': row.versionSource } : {}),
  };
}
export const phase21Active = s => Object.values(s.spec.paths).some(path => Object.values(path).some(op => op?.operationId === 'lms/admin-list-enrolments'));
/** Exact inverse: legacy ledgers and both catalogue histories remain independent and unchanged. */
// The Administrator holds the whole existing Profile Function (approved record section 1), so its three self reads list the Role.
const PHASE21_SELF_URLS = ['GET:/api/v1/lms/me/profile', 'PUT:/api/v1/lms/me/profile', 'GET:/api/v1/lms/me/membership'];
export function withoutPhase21(snapshot) {
  const s = clone(snapshot);
  if (!phase21Active(s)) return s;
  for (const row of PHASE21_ROWS) {
    if (s.spec.paths[row.specPath]) { delete s.spec.paths[row.specPath][row.method.toLowerCase()]; if (!Object.keys(s.spec.paths[row.specPath]).length) delete s.spec.paths[row.specPath]; }
    delete s.inputs[row.operationId];
    for (const file of row.routeFiles) if (s.routes[file]) s.routes[file] = s.routes[file].filter(route => !(route.method === row.method && route.path.replace(/:(\w+)/g, '{$1}') === row.specPath));
    s.registry = s.registry.split('\n').filter(line => !line.includes(`"${row.method}:${row.path}"`)).join('\n');
    s.inventory.lms.served = s.inventory.lms.served.filter(entry => entry.catalogueUrl !== `${row.method}:${row.path}`);
  }
  // Reconstruct only retired row 47 for historical validation, after checking the live snapshot for absence.
  // This never mounts a route or changes a source ledger/schema/inventory.
  const old = s.ledger.operations.find(row => row.row === '47');
  s.routes[old.routeFiles[0]] = [{ method: old.method, prefix: '/lms', path: old.path.slice('/lms'.length).replace(/\{(\w+)\}/g, ':$1'), handler: old.handler,
    config: `{ auth: { scope: ['admin::lms.enrolment.approve'] }, policies: [
      { name: 'global::idambox-app-enabled', config: { application: 'lms' } }, 'admin::isAuthenticatedAdmin',
      { name: 'admin::hasPermissions', config: { actions: ['admin::lms.enrolment.approve'] } }] }` }];
  if (s.inputs[LEGACY_APPROVAL]) { s.inputs['lms/admin-approve-enrolment'] = s.inputs[LEGACY_APPROVAL]; delete s.inputs[LEGACY_APPROVAL]; }
  for (const path of Object.values(s.spec.paths)) for (const op of Object.values(path)) if (op?.operationId === LEGACY_APPROVAL) op.operationId = 'lms/admin-approve-enrolment';
  for (const entry of s.inventory.lms.served) if (entry.specOperationId === LEGACY_APPROVAL) entry.specOperationId = 'lms/admin-approve-enrolment';
  for (const entry of s.inventory.lms.served) if (PHASE21_SELF_URLS.includes(entry.catalogueUrl)) entry.roleIds = entry.roleIds.filter(id => id !== PHASE21_ROLE.id);
  s.inventory.lms.specOnly = (s.inventory.lms.specOnly ?? []).filter(entry => !PHASE21_ROWS.some(row => entry.operationId === row.operationId));
  for (const name of Object.keys(PHASE21_SCHEMAS)) { delete s.schemas[name]; delete s.spec.components.schemas[name]; }
  s.catalogue = withoutPhase21Catalogue(s.catalogue);
  return s;
}
export function withoutPhase21Catalogue(catalogue) {
  const s = clone(catalogue);
  s.roles = s.roles.filter(role => role.id !== PHASE21_ROLE.id);
  s.functions = s.functions.filter(fn => !Object.hasOwn(PHASE21_FUNCTIONS, fn.id));
  s.functionApis = s.functionApis.filter(api => !PHASE21_ROWS.some(row => row.functionAPI === api.id));
  for (const fn of s.functions) fn.roleIds = fn.roleIds.filter(id => id !== PHASE21_ROLE.id);
  s.designNotes = s.designNotes.filter(note => !note.startsWith('Phase 21:'));
  return s;
}
/** No route may claim a pending row, and no served row may omit any installed surface. */
export function checkPhase21(s, { complete, same, need, installedConfig, servesOperation, inventoryRequired = true }) {
  for (const retired of PHASE21_RETIREMENTS) {
    for (const route of Object.values(s.routes).flat()) {
      const key = `${route.method}:${(route.prefix ? route.prefix + route.path : route.path).replace(/:(\w+)/g, '{$1}')}`;
      need(!retired.routes.includes(key), `Phase 21 retired route restored ${key}`);
    }
    for (const file of retired.files) need(s.retirementSources?.[file] === null, `Phase 21 retired surface restored ${file}`);
    need(!s.retirementSources?.['apps/backend/src/index.ts']?.includes('startLmsEnrolmentApprovalAction')
      && !s.retirementSources?.['apps/backend/src/index.ts']?.includes('registerLmsEnrolmentApprovalRoute'), 'Phase 21 retired startup restored');
    need(!s.retirementSources?.['apps/backend/src/admin/app.tsx']?.includes('approval-panel'), 'Phase 21 retired panel injection restored');
    for (const file of ['apps/backend/src/lms/admin/extensions.ts', 'apps/backend/src/admin/app.tsx', ...(retired.sourceFiles ?? [])]) {
      const source = s.retirementSources?.[file];
      need(typeof source === 'string', `Phase 21 retirement source missing ${file}`);
      for (const action of [retired.action, ...(retired.additionalActions ?? [])]) {
        need(!source.includes(action) && !source.includes(action.slice('admin::'.length)), `Phase 21 retired action restored ${file} ${action}`);
      }
      for (const route of retired.routes) {
        const routePath = route.slice(route.indexOf(':') + 1).slice('/lms'.length).replace(/\{(\w+)\}/g, ':$1');
        need(!source.includes(`"${routePath}"`) && !source.includes(`'${routePath}'`) && !source.includes(`\`${routePath}\``), `Phase 21 retired route restored in source ${file} ${route}`);
      }
    }
    for (const [file, tokens] of Object.entries(retired.forbiddenSources ?? {})) {
      need(typeof s.retirementSources?.[file] === 'string', `Phase 21 retirement source missing ${file}`);
      for (const token of tokens) need(!s.retirementSources[file].includes(token), `Phase 21 retired UI restored ${file} ${token}`);
    }
    for (const name of retired.startup ?? []) need(!s.retirementSources?.['apps/backend/src/index.ts']?.includes(name), `Phase 21 retired startup restored ${name}`);
  }
  need(PHASE21_ROWS.length === 49 && new Set(PHASE21_ROWS.map(row => row.operationId)).size === 49, 'Phase 21 closed register drift');
  for (const url of PHASE21_SELF_URLS) need(s.inventory.lms.served.filter(entry => entry.catalogueUrl === url && entry.roleIds.includes(PHASE21_ROLE.id)).length === 1, `Phase 21 self inventory drift ${url}`);
  need(/^Operator decision: approved as written — .+ — 2026-12-06 — sections 1 to 13,/m.test(s.phase21Approval ?? ''), 'Phase 21 approval missing');
  const registered = s.phase21Approval.split('\n').filter(line => /^\| (?:GET|POST|PUT) `/.test(line));
  need(registered.length === 49 && PHASE21_ROWS.every(row => registered.some(line => line.includes(`| ${row.method} \`${row.specPath.slice('/v1/lms/admin'.length)}\``) && line.includes(`${row.operationId.slice('lms/admin-'.length)} / ${row.functionAPI.slice('functionApi.admin.'.length)}`))), 'Phase 21 approved register drift');
  const pending = [];
  need(same(Object.keys(s.phase21Status).sort(), PHASE21_ROWS.map(row => row.operationId).sort()), 'Phase 21 implementation ledger drift');
  for (const row of PHASE21_ROWS) {
    need(same(s.spec.paths[row.specPath]?.[row.method.toLowerCase()], phase21Spec(row)), `Phase 21 operation drift ${row.row}`);
    need(same(s.inputs[row.operationId], { parameters: row.parameters, query: row.query, request: row.request }), `Phase 21 input drift ${row.row}`);
    const installed = Object.values(s.routes).flat().filter(route => servesOperation(row, route));
    const inventory = s.inventory.lms.served.filter(entry => entry.catalogueUrl === `${row.method}:${row.path}`);
    const specOnly = (s.inventory.lms.specOnly ?? []).filter(entry => entry.operationId === row.operationId);
    const status = s.phase21Status[row.operationId];
    need(['pending', 'served'].includes(status), `Phase 21 status drift ${row.row}`);
    if (status === 'pending') {
      need(installed.length === 0 && inventory.length === 0, `Phase 21 pending row falsely served ${row.row}`);
      need(specOnly.length === 1 && same(specOnly[0], { method: row.method, path: row.path, operationId: row.operationId, reason: `approved Phase 21 LMS operation (ledger row ${row.row}), pending implementation by plan ${row.ownerPlan}` }), `Phase 21 pending inventory drift ${row.row}`);
      pending.push({ row: row.row, operationId: row.operationId, ownerPlan: row.ownerPlan, status: 'pending implementation' });
    } else {
      if (inventoryRequired) need(specOnly.length === 0, `Phase 21 served row still pending ${row.row}`);
      need(installed.length === 1 && installed[0].handler === row.handler && row.routeFiles.some(file => s.routes[file]?.includes(installed[0])), `Phase 21 served route missing ${row.row}`);
      need(same(installedConfig(installed[0].config), phase21Policies(row)), `Phase 21 policy order drift ${row.row}`);
      if (inventoryRequired) need(inventory.length === 1 && inventory[0].specOperationId === row.operationId && same(inventory[0].functionApiIds, [row.functionAPI]) && same(inventory[0].roleIds, [PHASE21_ROLE.id]), `Phase 21 inventory drift ${row.row}`);
    }
  }
  for (const [name, schema] of Object.entries(PHASE21_SCHEMAS)) need(same(s.schemas[name], schema) && same(s.spec.components.schemas[name], schema), `Phase 21 schema drift ${name}`);
  const catalogue = s.catalogue.roles.some(role => role.id === PHASE21_ROLE.id);
  if (catalogue) {
    const role = s.catalogue.roles.find(role => role.id === PHASE21_ROLE.id);
    need(Object.entries(PHASE21_ROLE).every(([key, value]) => role[key] === value) && same([...role.functionIds].sort(), [...Object.keys(PHASE21_FUNCTIONS), 'function.dashboard.dashboard', 'function.profile.profile'].sort()), 'Phase 21 Administrator Role drift');
    for (const [id, definition] of Object.entries(PHASE21_FUNCTIONS)) {
      const fn = s.catalogue.functions.find(fn => fn.id === id);
      need(fn && Object.entries(definition).every(([key, value]) => same(fn[key], value)) && same(fn.functionApiIds, PHASE21_ROWS.filter(row => row.functionId === id).map(row => row.functionAPI)), `Phase 21 Function drift ${id}`);
    }
    for (const row of PHASE21_ROWS) {
      const apis = s.catalogue.functionApis.filter(api => api.id === row.functionAPI || api.url === `${row.method}:${row.path}`);
      need(apis.length === 1 && apis[0].id === row.functionAPI && apis[0].functionId === row.functionId && apis[0].url === `${row.method}:${row.path}`, `Phase 21 FunctionAPI drift ${row.row}`);
      const line = s.registry.split('\n').filter(line => line.includes(`"${row.method}:${row.path}"`));
      const match = line.length === 1 && line[0].match(/: d\((.+)\),?$/);
      need(match && same(installedConfig(match[1]), row.scope), `Phase 21 descriptor drift ${row.row}`);
    }
    need(s.catalogue.roles.filter(role => role.id !== PHASE21_ROLE.id).every(role => !role.functionIds.some(id => Object.hasOwn(PHASE21_FUNCTIONS, id))), 'Phase 21 Admin grant leakage');
  } else need(!PHASE21_ROWS.some(row => s.catalogue.functionApis.some(api => api.id === row.functionAPI) || s.registry.includes(`"${row.method}:${row.path}"`)) && pending.length === 49, 'Phase 21 partial catalogue activation');
  if (complete) need(!pending.length && catalogue, `Pending implementation: ${pending.length}`);
  return pending;
}
