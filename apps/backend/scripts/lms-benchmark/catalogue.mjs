/*
 * Disposable state for the LMS go/no-go benchmark: run roots, the isolated backend runtime copy and the
 * synthetic catalogue. Every generated file lives under apps/backend/.tmp/lms-benchmark/{run-id}, which git
 * ignores. Nothing here writes to committed content types, the development database or environment files.
 */
import { cp, lstat, mkdir, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const repositoryRoot = path.resolve(backendRoot, '../..');
export const runsRoot = path.join(backendRoot, '.tmp', 'lms-benchmark');

export const digest = (value) => createHash('sha256')
  .update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value))
  .digest('hex');

const comparable = (value) => (process.platform === 'win32' ? value.toLowerCase() : value);

const RUN_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;

export function runPath(id) {
  if (typeof id !== 'string' || !RUN_ID.test(id)) throw new Error('Invalid run id: use 1-80 letters, digits, "-" or "_"');
  return path.join(runsRoot, id);
}

/**
 * Refuses a target that is not strictly inside root, lexically or through a symlink, junction or other
 * filesystem redirection between root and the target. Only existing path components can be checked.
 */
export async function assertInside(root, target) {
  const base = path.resolve(root);
  const full = path.resolve(target);
  const relative = path.relative(base, full);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Disposable path required inside ${base}`);
  }
  for (let current = full; comparable(current) !== comparable(base); current = path.dirname(current)) {
    let stat;
    try { stat = await lstat(current); } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    if (stat.isSymbolicLink()) throw new Error('Symlink or junction in disposable path refused');
    if (comparable(await realpath(current)) !== comparable(current)) throw new Error('Redirected disposable path refused');
  }
}

/** Creates a fresh run root. An existing run id is refused, so earlier evidence is never overwritten. */
export async function createRun(id) {
  const root = runPath(id);
  await assertInside(backendRoot, root);
  const manifestPath = path.relative(repositoryRoot, path.join(root, 'manifest.json')).replaceAll('\\', '/');
  try {
    execFileSync('git', ['check-ignore', '--quiet', manifestPath], { cwd: repositoryRoot, stdio: 'ignore' });
  } catch {
    throw new Error(`Refusing a run root that git does not ignore: ${manifestPath}`);
  }
  await mkdir(runsRoot, { recursive: true });
  try {
    await mkdir(root);
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Run ${id} already exists; choose a new --run-id (existing evidence is never overwritten)`);
    throw error;
  }
  await assertInside(runsRoot, root);
  return root;
}

/** The only backend entries copied into a disposable runtime. Everything else stays behind. */
export const RUNTIME_ALLOWLIST = Object.freeze(['src', 'config', 'types', 'database', 'public', 'favicon.png', 'package.json', 'tsconfig.json']);

/** Names never copied at any depth: environment files, dependencies, history, build output and databases. */
export function isExcludedEntry(name) {
  return /^\.env(?:\..*)?$/i.test(name)
    || ['node_modules', '.git', '.tmp', 'dist', 'build', '.strapi', '.cache'].includes(name)
    || /\.(?:sqlite3?|db)$/i.test(name);
}

/** Copies the allowlist from sourceRoot into runtime, refusing symlinks and skipping excluded or upload content. */
export async function copyAllowlist(sourceRoot, runtime, entries = RUNTIME_ALLOWLIST) {
  const uploads = path.join(sourceRoot, 'public', 'uploads');
  const copied = [];
  for (const entry of entries) {
    const source = path.join(sourceRoot, entry);
    try { await lstat(source); } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    await cp(source, path.join(runtime, entry), {
      recursive: true,
      errorOnExist: true,
      force: false,
      filter: async (candidate) => {
        if ((await lstat(candidate)).isSymbolicLink()) throw new Error(`Source symlink refused: ${path.relative(sourceRoot, candidate)}`);
        if (isExcludedEntry(path.basename(candidate))) return false;
        // Upload content is user data; only the directory itself is recreated.
        const fromUploads = path.relative(uploads, candidate);
        if (fromUploads && !fromUploads.startsWith('..') && !path.isAbsolute(fromUploads)) return false;
        return true;
      },
    });
    copied.push(entry);
  }
  return copied;
}

export async function prepareRuntime(root, condition, repetition, { sourceRoot = backendRoot } = {}) {
  if (!['base', 'synthetic'].includes(condition) || !Number.isInteger(repetition) || repetition < 0) throw new Error('Invalid runtime');
  const runtime = path.join(root, condition, `runtime-${repetition}`);
  await assertInside(runsRoot, runtime);
  await mkdir(path.dirname(runtime), { recursive: true });
  await mkdir(runtime);
  const copied = await copyAllowlist(sourceRoot, runtime);
  await mkdir(path.join(runtime, 'public', 'uploads'), { recursive: true });
  if (condition === 'synthetic') {
    for (const { name, schema } of syntheticSchemas()) {
      const directory = path.join(runtime, 'src', 'api', name, 'content-types', name);
      await assertInside(runtime, directory);
      await mkdir(directory, { recursive: true });
      await writeFile(path.join(directory, 'schema.json'), `${JSON.stringify(schema, null, 2)}\n`, { flag: 'wx' });
    }
  }
  return { runtime, copied };
}

export const SYNTHETIC = Object.freeze({
  contentTypes: 50,
  functions: 50,
  functionApisPerFunction: 10,
  functionApis: 500,
  application: Object.freeze({ name: 'LMS benchmark second application', slug: 'lms-benchmark-second-application' }),
  roleName: 'LMS benchmark second application role',
  crossApplicationUser: Object.freeze({
    email: 'cross.application@example.test',
    username: 'lms-benchmark.cross-application',
    displayName: 'Benchmark Cross Application',
  }),
  /** Bob keeps his CSRM roles and also receives the second-application role in this condition only. */
  secondRoleHolders: Object.freeze(['bob.doe@idambox.com', 'cross.application@example.test']),
});

const syntheticTypeName = (index) => `lms-bench-${String(index + 1).padStart(3, '0')}`;

export function syntheticSchemas() {
  return Array.from({ length: SYNTHETIC.contentTypes }, (_, index) => {
    const name = syntheticTypeName(index);
    return {
      name,
      schema: {
        kind: 'collectionType',
        collectionName: name.replaceAll('-', '_'),
        info: { singularName: name, pluralName: `${name}s`, displayName: name },
        options: { draftAndPublish: false },
        attributes: { fixtureKey: { type: 'string', required: true } },
      },
    };
  });
}

/** Stable logical keys of the synthetic catalogue; generated ids are never part of the digest. */
export function syntheticLogicalFixtures() {
  return {
    contentTypes: syntheticSchemas().map(({ name }) => name),
    application: SYNTHETIC.application.slug,
    functions: Array.from({ length: SYNTHETIC.functions }, (_, f) => ({
      name: `LMS benchmark function ${String(f + 1).padStart(3, '0')}`,
      functionApis: Array.from({ length: SYNTHETIC.functionApisPerFunction }, (_, a) => `GET:/api/lms-benchmark/${f + 1}/${a + 1}`),
    })),
    role: SYNTHETIC.roleName,
    secondRoleHolders: [...SYNTHETIC.secondRoleHolders],
  };
}

/**
 * Seeds the synthetic catalogue through Role.functions and Function.application. Once Role ownership is registered the
 * synthetic Role is owned by the synthetic application, never a birthright. Runs once, after the shared CSRM seeds.
 */
export async function seedSynthetic(strapi) {
  const documents = (uid) => strapi.documents(uid);
  const logical = syntheticLogicalFixtures();
  const application = await documents('api::application.application').create({
    data: { name: SYNTHETIC.application.name, slug: SYNTHETIC.application.slug, applicationStatus: 'active' },
  });
  const functionIds = [];
  for (const definition of logical.functions) {
    const apiIds = [];
    for (const url of definition.functionApis) {
      apiIds.push((await documents('api::function-api.function-api').create({ data: { name: url, url } })).documentId);
    }
    functionIds.push((await documents('api::function.function').create({
      data: { name: definition.name, application: application.documentId, functionApis: apiIds },
    })).documentId);
  }
  // Owned by the synthetic application once Role ownership is registered (LMS records 1 and 2); legacy runtimes ignore it.
  const owned = 'application' in (strapi.contentTypes?.['api::role.role']?.attributes ?? {});
  const role = await documents('api::role.role').create({ data: { name: SYNTHETIC.roleName, functions: functionIds,
    ...(owned ? { application: application.documentId, birthright: false } : {}) } });
  const users = documents('api::idambox-user.idambox-user');
  const [bob] = await users.findMany({ filters: { email: { $eq: 'bob.doe@idambox.com' } }, populate: ['roles'], limit: 1 });
  if (!bob?.documentId || !Array.isArray(bob.roles) || bob.roles.length === 0) throw new Error('Synthetic fixture requires seeded Bob with his CSRM roles');
  const bobCsrmRoles = bob.roles.map((existing) => existing.documentId);
  await users.update({ documentId: bob.documentId, data: { roles: [...bobCsrmRoles, role.documentId] } });
  await users.create({
    data: { ...SYNTHETIC.crossApplicationUser, accountStatus: 'active', protected: false, roles: [...bobCsrmRoles, role.documentId] },
  });
  return {
    contentTypes: SYNTHETIC.contentTypes,
    functions: functionIds.length,
    functionApis: logical.functions.reduce((total, f) => total + f.functionApis.length, 0),
    crossApplicationUsers: SYNTHETIC.secondRoleHolders.length,
    logicalDigest: digest(logical),
  };
}
