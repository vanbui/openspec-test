/*
 * Writes the data that apps/backend/src/lms/http/schemas.ts validates with, from docs/references/specification.json:
 * every Lms* schema, and the path, query and body rules of every LMS operation. `--check` writes nothing and fails when
 * the committed file differs, so the served validation and the published contract can't drift apart.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const specificationFile = new URL('../../docs/references/specification.json', import.meta.url);
const contractFile = new URL('../../apps/backend/src/lms/http/contract.generated.json', import.meta.url);

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const LMS_PATH = /^\/v1\/lms(?:\/|$)/;

/** Strapi admin's approval is outside the published paths. It takes the portal approval's parameters and its own body. */
const ADMIN_PANEL_OPERATIONS = {
  'lms/legacy-admin-approve-enrolment': { parametersOf: 'lms/admin-approve-enrolment', request: 'LmsAdminApproveEnrolmentRequest' },
};

function resolve(specification, node) {
  if (!node?.$ref) return node;
  return node.$ref.slice(2).split('/').reduce((value, key) => value?.[key.replaceAll('~1', '/').replaceAll('~0', '~')], specification);
}

/** A request schema without its file parts, which the upload middleware takes out before validation. */
function withoutFiles(schema) {
  const files = Object.keys(schema.properties ?? {}).filter((key) => schema.properties[key].format === 'binary');
  if (files.length === 0) return schema;
  return {
    ...schema,
    required: schema.required.filter((key) => !files.includes(key)),
    properties: Object.fromEntries(Object.entries(schema.properties).filter(([key]) => !files.includes(key))),
  };
}

/** A body rule under its schema's name. An upload's inline schema must match a named one once its files are taken out. */
function requestOf(specification, schema) {
  if (schema.$ref) return { name: schema.$ref.split('/').at(-1), schema: resolve(specification, schema) };
  const body = withoutFiles(schema);
  const named = Object.entries(specification.components.schemas).find(([, candidate]) => isDeepStrictEqual(candidate, body));
  if (!named) throw new Error('An inline request schema must match a named schema, apart from its files');
  return { name: named[0], schema: named[1] };
}

function inputOf(specification, pathItem, operation) {
  const parameters = [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])].map((parameter) => resolve(specification, parameter));
  const named = (location) => parameters.filter((parameter) => parameter.in === location);
  const query = named('query');
  const required = query.filter((parameter) => parameter.required).map((parameter) => parameter.name);
  const body = resolve(specification, operation.requestBody)?.content;
  if (body && Object.keys(body).length !== 1) throw new Error(`${operation.operationId} has more than one request media type`);
  const schema = body && Object.values(body)[0].schema;
  return {
    parameters: Object.fromEntries(named('path').map((parameter) => [parameter.name, parameter.schema])),
    query: {
      type: 'object',
      additionalProperties: false,
      ...(required.length > 0 ? { required } : {}),
      properties: Object.fromEntries(query.map((parameter) => [parameter.name, parameter.schema])),
    },
    request: schema ? requestOf(specification, schema) : null,
  };
}

/** The schemas and inputs of the LMS operations in `specification`. */
export function lmsContract(specification) {
  const schemas = Object.fromEntries(Object.entries(specification.components.schemas).filter(([name]) => name.startsWith('Lms')));
  const inputs = {};
  for (const [path, pathItem] of Object.entries(specification.paths)) {
    for (const method of METHODS) {
      const operation = pathItem[method];
      if (!operation || !LMS_PATH.test(path)) continue;
      if (!operation.operationId || inputs[operation.operationId]) throw new Error(`${method} ${path} needs its own operationId`);
      inputs[operation.operationId] = inputOf(specification, pathItem, operation);
    }
  }
  for (const [name, { parametersOf, request }] of Object.entries(ADMIN_PANEL_OPERATIONS)) {
    inputs[name] = { ...inputs[parametersOf], request: requestOf(specification, { $ref: `#/components/schemas/${request}` }) };
  }
  return { schemas, inputs };
}

export const serialise = (contract) => `${JSON.stringify(contract, null, 2)}\n`;

function run(args) {
  if (args.some((argument) => argument !== '--check')) throw new Error('Usage: node scripts/contract/generate-lms-contract.mjs [--check]');
  const next = serialise(lmsContract(JSON.parse(readFileSync(specificationFile, 'utf8'))));
  if (!args.includes('--check')) {
    writeFileSync(contractFile, next);
    return;
  }
  if (readFileSync(contractFile, 'utf8') === next) return;
  console.error('apps/backend/src/lms/http/contract.generated.json is out of date. Run `node scripts/contract/generate-lms-contract.mjs` and commit it.');
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run(process.argv.slice(2));
