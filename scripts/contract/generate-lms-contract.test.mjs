import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lmsContract } from './generate-lms-contract.mjs';

const ID = { type: 'string', pattern: '^[a-z0-9]{24}$' };
const BODY = { type: 'object', additionalProperties: false, required: ['data'], properties: { data: { type: 'object' } } };
const APPROVAL = {
  operationId: 'lms/admin-approve-enrolment',
  parameters: [{ name: 'enrolmentId', in: 'path', required: true, schema: ID }],
  requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/LmsPortalApproval' } } } },
};

function specification(paths = {}) {
  return {
    paths: { '/v1/lms/admin/enrolments/{enrolmentId}/approve': { post: APPROVAL }, ...paths },
    components: {
      parameters: { Page: { name: 'page', in: 'query', required: false, schema: { type: 'integer' } } },
      schemas: {
        LmsPortalApproval: { ...BODY, description: 'portal' },
        LmsAdminApproveEnrolmentRequest: { ...BODY, description: 'admin panel' },
        LmsUpload: BODY,
        Risk: { type: 'object' },
      },
    },
  };
}
const inputOf = (operation, pathItem = {}) =>
  lmsContract(specification({ '/v1/lms/things': { ...pathItem, get: { operationId: 'lms/things', ...operation } } })).inputs['lms/things'];

test('only LMS schemas and LMS operations are taken', () => {
  const contract = lmsContract(specification({ '/v1/csrm/risks': { get: { operationId: 'csrm/risks' } }, '/v1/lmsx': { get: { operationId: 'other' } } }));
  assert.deepEqual(Object.keys(contract.schemas), ['LmsPortalApproval', 'LmsAdminApproveEnrolmentRequest', 'LmsUpload']);
  assert.deepEqual(Object.keys(contract.inputs), ['lms/admin-approve-enrolment', 'lms/legacy-admin-approve-enrolment']);
});

test('path and query parameters are read from the path, the operation and references', () => {
  const input = inputOf(
    { parameters: [{ $ref: '#/components/parameters/Page' }, { name: 'term', in: 'query', required: true, schema: ID }] },
    { parameters: [{ name: 'classId', in: 'path', required: true, schema: ID }, { name: 'x-token', in: 'header', schema: ID }] },
  );
  assert.deepEqual(input, {
    parameters: { classId: ID },
    query: { type: 'object', additionalProperties: false, required: ['term'], properties: { page: { type: 'integer' }, term: ID } },
    request: null,
  });
});

test('an upload is validated as its named schema, without the file', () => {
  const upload = { ...BODY, required: ['file', 'data'], properties: { file: { type: 'string', format: 'binary' }, ...BODY.properties } };
  const requestBody = { content: { 'multipart/form-data': { schema: upload } } };
  assert.deepEqual(inputOf({ requestBody }).request, { name: 'LmsUpload', schema: BODY });
  const changed = { ...upload, properties: { ...upload.properties, data: { type: 'array' } } };
  assert.throws(() => inputOf({ requestBody: { content: { 'multipart/form-data': { schema: changed } } } }), /must match a named schema/);
});

test("the admin panel's approval keeps its own body", () => {
  const { inputs } = lmsContract(specification());
  assert.equal(inputs['lms/admin-approve-enrolment'].request.name, 'LmsPortalApproval');
  assert.equal(inputs['lms/legacy-admin-approve-enrolment'].request.name, 'LmsAdminApproveEnrolmentRequest');
  assert.deepEqual(inputs['lms/legacy-admin-approve-enrolment'].parameters, { enrolmentId: ID });
});

test('an operation without its own operationId is refused', () => {
  assert.throws(() => lmsContract(specification({ '/v1/lms/things': { get: {} } })), /needs its own operationId/);
  assert.throws(() => lmsContract(specification({ '/v1/lms/things': { get: { operationId: APPROVAL.operationId } } })), /needs its own operationId/);
});
