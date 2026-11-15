import { readFile, writeFile, mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString, COMMENT_HEADER } from 'openapi-typescript';

const repository = fileURLToPath(new URL('../../../', import.meta.url));
const app = resolve(repository, 'apps/lms');

async function contained(path) {
  const actual = await realpath(path);
  const rel = relative(repository, actual);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error('Schema check paths must remain inside the repository.');
  }
  return actual;
}

function localReferences(value) {
  if (!value || typeof value !== 'object') return;
  if ('$ref' in value && (typeof value.$ref !== 'string' || !value.$ref.startsWith('#/'))) {
    throw new Error('Only document-local schema references are supported.');
  }
  for (const child of Object.values(value)) localReferences(child);
}

/** Compare bytes from a disposable generated file; never overwrite the owned declarations. */
export async function checkApiSchema({
  specification = resolve(repository, 'docs/references/specification.json'),
  output = resolve(app, 'src/lib/api/generated/schema.d.ts'),
  temporaryRoot = resolve(app, '.tmp'),
} = {}) {
  const sourcePath = await contained(specification);
  const outputPath = await contained(output);
  // The parent exists in this application; validate it before creating a directory.
  await contained(resolve(temporaryRoot, '..'));
  await mkdir(temporaryRoot, { recursive: true });
  const root = await contained(temporaryRoot);
  const temporary = await mkdtemp(resolve(root, 'api-check-'));
  try {
    const schema = JSON.parse(await readFile(sourcePath, 'utf8'));
    localReferences(schema);
    const generated = COMMENT_HEADER + astToString(await openapiTS(schema));
    const candidate = resolve(temporary, 'schema.d.ts');
    await writeFile(candidate, generated);
    const [expected, actual] = await Promise.all([readFile(candidate), readFile(outputPath)]);
    if (!expected.equals(actual)) throw new Error('LMS API declarations are stale. Run pnpm --dir apps/lms api:generate.');
    return { status: 'current' };
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) throw new Error('Usage: node scripts/check-api-schema.mjs');
  try {
    await checkApiSchema();
    process.stdout.write('LMS API declarations match the local specification.\n');
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
