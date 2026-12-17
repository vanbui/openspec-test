/* Reads what the LMS contract checks compare: the register, the specification, the catalogue and the backend's source. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const ts = createRequire(resolve(ROOT, 'apps/backend/package.json'))('typescript');

const REGISTER = 'scripts/contract/lms-register.json';
const CATALOGUE = 'apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json';
const DESCRIPTORS = 'apps/backend/src/lms/scope/operations.ts';
const MATRIX = 'apps/backend/tests/lms-authorization-matrix.integration.test.ts';
const EXAM_TOKEN_POLICY = 'apps/backend/src/policies/lms-exam-token.ts';
/** Where a retired operation could come back: the startup, the admin panel's menu and its route list. */
export const RETIREMENT_SOURCES = ['apps/backend/src/index.ts', 'apps/backend/src/admin/app.tsx', 'apps/backend/src/lms/admin/extensions.ts'];

const canonical = (value) => JSON.stringify(value, (_key, entry) => entry && typeof entry === 'object' && !Array.isArray(entry)
  ? Object.fromEntries(Object.keys(entry).sort().map((key) => [key, entry[key]])) : entry);
export const same = (left, right) => canonical(left) === canonical(right);
export const digest = (value) => createHash('sha256').update(canonical(value) ?? '').digest('hex').slice(0, 16);

export const openApiPath = (path) => path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
export const keyOf = (operation) => `${operation.method}:${operation.path}`;
/** The operation as the specification has it. The specification leaves out the /api prefix. */
export const published = (specification, operation) => specification.paths[operation.path.replace(/^\/api/, '')]?.[operation.method.toLowerCase()];

const parse = (text) => ts.createSourceFile('source.ts', text, ts.ScriptTarget.Latest, true);

/** Reads a literal without running the module. Names in `constants` are replaced; any other name is refused. */
function read(node, constants) {
  if (ts.isAsExpression(node)) return read(node.expression, constants);
  if (ts.isCallExpression(node) && node.expression.getText() === 'Object.freeze') return read(node.arguments[0], constants);
  if (ts.isStringLiteralLike(node)) return node.text;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isArrayLiteralExpression(node)) return node.elements.map((element) => read(element, constants));
  if (ts.isIdentifier(node) && Object.hasOwn(constants, node.text)) return constants[node.text];
  // The shared access route names its operation through a constant.
  if (ts.isPropertyAccessExpression(node)) return { reference: node.getText() };
  if (!ts.isObjectLiteralExpression(node)) throw new Error(`Not a literal: ${node.getText()}`);
  const entries = node.properties.map((property) => {
    if (!ts.isPropertyAssignment(property)) throw new Error(`Not a literal: ${property.getText()}`);
    return [property.name.text ?? property.name.getText(), read(property.initializer, constants)];
  });
  if (new Set(entries.map(([key]) => key)).size !== entries.length) throw new Error('A key is there twice');
  return Object.fromEntries(entries);
}

/** The initialisers of a file's top-level constants, by name. */
function declarationsOf(text) {
  return new Map(parse(text).statements.filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations]).map((declaration) => [declaration.name.getText(), declaration.initializer]));
}

/** A route's configuration as data. */
export const configurationOf = (source) => read(parse(`const value = ${source};`).statements[0].declarationList.declarations[0].initializer, {});

/** The record scope of each operation, from LMS_SCOPE_OPERATIONS. */
export function descriptorsOf(text) {
  const declarations = declarationsOf(text);
  const constants = {};
  for (const [name, value] of declarations) if (/^[A-Z][A-Z_]*$/.test(name) && name !== 'LMS_SCOPE_OPERATIONS') constants[name] = read(value, {});
  const entries = declarations.get('LMS_SCOPE_OPERATIONS').arguments[0].properties.map((property) => [property.name.text, read(property.initializer.arguments[0], constants)]);
  if (new Set(entries.map(([key]) => key)).size !== entries.length) throw new Error('An operation has two record scopes');
  return Object.fromEntries(entries);
}

/** The rows of the authorization matrix that are written as one literal. */
export function matrixRows(text) {
  const rows = declarationsOf(text).get('LMS_MATRIX_ROWS');
  if (!rows) throw new Error('The authorization matrix is not there');
  return read(rows, {});
}

/** The routes a route file declares. */
export function routesOf(text) {
  const file = parse(text);
  const routes = [];
  const visit = (node) => {
    if (ts.isObjectLiteralExpression(node)) {
      const properties = Object.fromEntries(node.properties.filter(ts.isPropertyAssignment)
        .map((property) => [property.name.text ?? property.name.getText(file), property.initializer]));
      if (properties.method && properties.path) {
        const text = (key) => properties[key] && ts.isStringLiteral(properties[key]) ? properties[key].text : null;
        if (!text('method') || !text('path') || !text('handler')) throw new Error('A route needs a literal method, path and handler');
        routes.push({ method: text('method'), path: text('path'), handler: text('handler'), config: properties.config?.getText(file) ?? '' });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return routes;
}

function routeFiles(root) {
  const api = resolve(root, 'apps/backend/src/api');
  return readdirSync(api, { recursive: true, encoding: 'utf8' }).map((file) => file.split('\\').join('/'))
    .filter((file) => file.includes('/routes/') && file.endsWith('.ts')).map((file) => `apps/backend/src/api/${file}`);
}

/** Everything the checks read, as data, so a test can change any of it. */
export function readSources(root = ROOT) {
  const readText = (path) => readFileSync(join(root, path), 'utf8');
  const readIfThere = (path) => existsSync(join(root, path)) ? readText(path) : null;
  const register = JSON.parse(readText(REGISTER));
  const registered = new Set(register.operations.map((operation) => operation.routeFile));
  const routes = {};
  for (const file of routeFiles(root)) {
    const text = readText(file);
    // Another product's route file matters only when it names an LMS path.
    if (file.includes('/lms-') || registered.has(file) || /["']\/(?:api\/)?(?:v1\/)?lms(?:[/-]|["'])/.test(text)) routes[file] = routesOf(text);
  }
  const retiredFiles = register.retired.flatMap((entry) => [...entry.files, ...entry.sources, ...Object.keys(entry.forbidden)]);
  return {
    register,
    specification: JSON.parse(readText('docs/references/specification.json')),
    served: JSON.parse(readText('docs/references/served-operations.json')).lms,
    contract: JSON.parse(readText('apps/backend/src/lms/http/contract.generated.json')),
    catalogue: JSON.parse(readText(CATALOGUE)),
    descriptors: readText(DESCRIPTORS),
    matrix: readText(MATRIX),
    examTokenPolicy: readText(EXAM_TOKEN_POLICY),
    routes,
    records: Object.fromEntries(Object.keys(register.approvals).map((file) => [file, readIfThere(file)])),
    sources: Object.fromEntries([...new Set([...RETIREMENT_SOURCES, ...retiredFiles])].map((file) => [file, readIfThere(file)])),
  };
}
