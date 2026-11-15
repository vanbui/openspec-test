#!/usr/bin/env node
/**
 * Disposable schema-sync observation, never a benchmark or a production migration.
 * SQLite needs no settings. PostgreSQL uses IAM_PG_GATE_USER, IAM_PG_GATE_PASSWORD,
 * IAM_PG_GATE_DB and LMS_SCHEMA_SYNC_DISPOSABLE_DATABASE (must equal IAM_PG_GATE_DB).
 * The iam_pg_gate service must already be running on 127.0.0.1:15432. A fresh,
 * exclusively owned schema is created and removed; no other schema is modified.
 * Exit codes: 0 observed, 1 failure/refusal, 2 PENDING (PostgreSQL unavailable).
 */
import { fork, execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertInside, backendRoot, createRun, prepareRuntime, repositoryRoot, runsRoot } from './catalogue.mjs';
import { runtimeEnvironment, strapiCliPath } from './cli.mjs';

const require = createRequire(import.meta.url);
const script = fileURLToPath(import.meta.url);
const relative = (file) => path.relative(repositoryRoot, file).replaceAll('\\', '/');
export const PENDING = 2;
export const TYPE = 'lms-schema-sync-probe';
export const TABLE = 'lms_schema_sync_probes';
export const MARKER = 'disposable-schema-sync-marker';

export function parseArgs(args) {
  const options = {};
  for (const argument of args) {
    const match = /^--(database|run-id)=(.+)$/.exec(argument);
    if (!match || options[match[1]]) throw new Error('Use --database=sqlite|postgres --run-id=<fresh-id>');
    options[match[1]] = match[2];
  }
  if (!['sqlite', 'postgres'].includes(options.database) || !options['run-id']) throw new Error('Database and run-id are required');
  return { database: options.database, runId: options['run-id'] };
}

export function postgresTarget(env) {
  const database = env.IAM_PG_GATE_DB;
  if (!database || !env.IAM_PG_GATE_USER || !env.IAM_PG_GATE_PASSWORD) return null;
  if (!/^iam_pg_gate(?:_[a-z0-9_]+)?$/.test(database) || env.LMS_SCHEMA_SYNC_DISPOSABLE_DATABASE !== database) {
    throw new Error('Explicitly disposable iam_pg_gate database confirmation required');
  }
  return { host: '127.0.0.1', port: 15432, database, user: env.IAM_PG_GATE_USER, password: env.IAM_PG_GATE_PASSWORD, connectionTimeoutMillis: 5000 };
}

export async function assertDatabase(runtime, config, expected) {
  await assertInside(backendRoot, runsRoot);
  await assertInside(runsRoot, runtime);
  const connection = config?.connection;
  if (expected.database === 'sqlite') {
    if (config?.client !== 'sqlite' || connection?.filename !== path.join(runtime, 'schema-sync.sqlite')) throw new Error('Disposable SQLite filename required');
    await assertInside(runtime, connection.filename);
  } else {
    const target = postgresTarget(expected.env);
    if (!target || config?.client !== 'postgres' || !/^lms_schema_sync_[a-f0-9]{24}$/.test(expected.schema ?? '')
      || connection?.schema !== expected.schema || connection.connectionString
      || connection.host !== target.host || connection.port !== target.port || connection.database !== target.database
      || connection.user !== target.user || connection.password !== target.password || connection.ssl) {
      throw new Error('Disposable PostgreSQL connection and owned schema required');
    }
  }
}

export async function generateRegistration(runtime) {
  await assertInside(backendRoot, runsRoot);
  await assertInside(runsRoot, runtime);
  const directory = path.join(runtime, 'src', 'api', TYPE, 'content-types', TYPE);
  await assertInside(runtime, directory);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, 'schema.json'), `${JSON.stringify({
    kind: 'collectionType', collectionName: TABLE,
    info: { singularName: TYPE, pluralName: `${TYPE}s`, displayName: 'Disposable schema-sync probe' },
    options: { draftAndPublish: false }, attributes: { marker: { type: 'string', required: true } },
  }, null, 2)}\n`, { flag: 'wx' });
}

export async function removeRegistration(runtime) {
  await assertInside(backendRoot, runsRoot);
  await assertInside(runsRoot, runtime);
  // Both source and compiled registrations must disappear, without another compile.
  for (const prefix of ['src', 'dist/src']) {
    const directory = path.join(runtime, prefix, 'api', TYPE);
    await assertInside(runtime, directory);
    await rm(directory, { recursive: true, force: true });
  }
}

export function unavailable(error) {
  const codes = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'ECONNRESET']);
  return codes.has(error?.code) || (error instanceof AggregateError && error.errors.length > 0 && error.errors.every(unavailable));
}

async function boot(step, runtime, resultFile) {
  await assertInside(backendRoot, runsRoot);
  await assertInside(runsRoot, runtime);
  await assertInside(runtime, resultFile);
  const database = process.env.DATABASE_CLIENT;
  const expected = { database, env: process.env, schema: process.env.DATABASE_SCHEMA };
  const { createStrapi } = require('@strapi/strapi');
  const distDir = path.join(runtime, 'dist');
  await assertInside(runtime, distDir);
  require(path.join(distDir, 'src/bootstrap/boot-mode.js')).markAdministrationBoot();
  const instance = createStrapi({ appDir: runtime, distDir });
  let guarded = false;
  try {
    await assertDatabase(runtime, instance.config.get('database.connection'), expected);
    guarded = true;
    console.log(`${step}: disposable connection verified`);
    await instance.register();
    await instance.bootstrap();
    console.log(`${step}: Strapi booted`);
    instance.cron?.destroy?.();
    const uid = `api::${TYPE}.${TYPE}`;
    if (Boolean(instance.contentTypes[uid]) !== (step === 'registered')) throw new Error('Unexpected content-type registry');
    if (step === 'registered') await instance.documents(uid).create({ data: { marker: MARKER } });
    const db = instance.db.connection;
    const tableExists = await db.schema.hasTable(TABLE);
    const markerPresent = tableExists && Boolean(await db(TABLE).where({ marker: MARKER }).first());
    console.log(`${step}: tableExists=${tableExists}; markerPresent=${markerPresent}`);
    if (step === 'registered' && (!tableExists || !markerPresent)) throw new Error('Marker setup failed');
    const tables = database === 'sqlite'
      ? (await db('sqlite_master').where({ type: 'table' }).select('name')).map((row) => row.name)
      : (await db('information_schema.tables').where({ table_schema: expected.schema }).select('table_name')).map((row) => row.table_name);
    const databaseVersion = database === 'sqlite'
      ? (await db.raw('select sqlite_version() as version'))[0].version
      : (await db.raw('show server_version')).rows[0].server_version;
    await writeFile(resultFile, `${JSON.stringify({ step, tableExists, markerPresent, tables: tables.sort(),
      databaseVersion, schemaSync: instance.db.config.settings,
    }, null, 2)}\n`, { flag: 'wx' });
  } finally {
    // A rejected config must never reach database initialization via destroy().
    if (guarded) await instance.destroy();
  }
}

async function childRun(entry, args, runtime, env, logFile) {
  await assertInside(runtime, logFile);
  const child = fork(entry, args, { cwd: runtime, env, execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const chunks = [];
  child.stdout.on('data', (chunk) => chunks.push(chunk));
  child.stderr.on('data', (chunk) => chunks.push(chunk));
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, 900_000);
  const abort = () => child.kill('SIGKILL');
  process.once('SIGINT', abort);
  process.once('SIGTERM', abort);
  try {
    const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
    let logs = Buffer.concat(chunks).toString();
    for (const [key, value] of Object.entries(env)) {
      if (value && /PASSWORD|SECRET|SALT|APP_KEYS|ENCRYPTION_KEY/.test(key)) logs = logs.replaceAll(value, '[redacted]');
    }
    await writeFile(logFile, logs, { flag: 'wx' });
    if (timedOut || code !== 0) throw new Error(`Disposable child failed; exit ${code}; log ${relative(logFile)}`);
  } finally {
    clearTimeout(timer);
    process.removeListener('SIGINT', abort);
    process.removeListener('SIGTERM', abort);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }
}

export async function runProbe({ database, runId }) {
  if (!['sqlite', 'postgres'].includes(database)) throw new Error('Unsupported database');
  // Validate explicit disposal before creating artifacts or opening any connection.
  const target = database === 'postgres' ? postgresTarget(process.env) : null;
  const root = await createRun(runId);
  const resultFile = path.join(root, 'schema-sync-result.json');
  const evidence = { status: 'INCOMPLETE', database, revision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).trim(),
    strapiVersion: JSON.parse(await readFile(path.join(path.dirname(strapiCliPath()), '..', 'package.json'), 'utf8')).version,
    command: `node apps/backend/scripts/lms-benchmark/schema-sync-probe.mjs --database=${database} --run-id=${runId}`,
    logs: [], postgresSchemaCleanup: database === 'postgres' ? 'not created' : 'not applicable' };
  let client;
  let schema;
  let schemaCreated = false;
  try {
    if (database === 'postgres') {
      if (!target) {
        evidence.status = 'PENDING'; evidence.reason = 'PostgreSQL gate settings are absent'; return PENDING;
      }
      const { Client } = require('pg');
      client = new Client(target);
      try { await client.connect(); } catch (error) {
        if (!unavailable(error)) throw error;
        evidence.status = 'PENDING'; evidence.reason = 'PostgreSQL gate is unreachable'; return PENDING;
      }
      schema = `lms_schema_sync_${randomBytes(12).toString('hex')}`;
      await client.query(`CREATE SCHEMA "${schema}"`);
      schemaCreated = true;
      evidence.postgresSchema = schema;
    }
    const { runtime } = await prepareRuntime(root, 'base', 0);
    await mkdir(path.join(runtime, 'tmp'));
    await generateRegistration(runtime);
    const env = runtimeEnvironment(runtime);
    Object.assign(env, { DATABASE_CLIENT: database, DATABASE_FILENAME: 'schema-sync.sqlite', DATABASE_POOL_MIN: '0', DATABASE_POOL_MAX: '2' });
    if (target) Object.assign(env, {
      IAM_PG_GATE_DB: target.database, IAM_PG_GATE_USER: target.user, IAM_PG_GATE_PASSWORD: target.password,
      LMS_SCHEMA_SYNC_DISPOSABLE_DATABASE: target.database,
      DATABASE_HOST: target.host, DATABASE_PORT: String(target.port), DATABASE_NAME: target.database,
      DATABASE_USERNAME: target.user, DATABASE_PASSWORD: target.password, DATABASE_SCHEMA: schema, DATABASE_SSL: 'false',
    });
    await assertDatabase(runtime, { client: database, connection: database === 'sqlite'
      ? { filename: path.join(runtime, 'schema-sync.sqlite') } : { ...target, schema, ssl: false } }, { database, env, schema });
    const compileResult = path.join(runtime, 'compile-result.json');
    evidence.logs.push(relative(path.join(runtime, 'compile.log')));
    await childRun(path.join(path.dirname(script), 'runtime.mjs'), ['compile', runtime, 'base', 'smoke', compileResult], runtime, env, path.join(runtime, 'compile.log'));
    for (const step of ['registered', 'unregistered']) {
      if (step === 'unregistered') await removeRegistration(runtime);
      const output = path.join(runtime, `${step}-result.json`);
      const log = path.join(runtime, `${step}.log`);
      evidence.logs.push(relative(log));
      await childRun(script, ['--internal-step', step, runtime, output], runtime, env, log);
      evidence[step] = JSON.parse(await readFile(output, 'utf8'));
    }
    evidence.removedTables = evidence.registered.tables.filter((table) => !evidence.unregistered.tables.includes(table));
    evidence.status = 'OBSERVED';
    return 0;
  } catch (error) {
    evidence.status = 'FAILED';
    // Raw database errors can include SQL or connection credentials.
    evidence.reason = 'Probe failed; inspect redacted runtime logs';
    throw error;
  } finally {
    try {
      if (schemaCreated) {
        await client.query(`DROP SCHEMA "${schema}" CASCADE`);
        evidence.postgresSchemaCleanup = 'removed';
      }
    } catch {
      evidence.status = 'FAILED'; evidence.postgresSchemaCleanup = 'FAILED: operator cleanup required';
      throw new Error('Disposable PostgreSQL schema cleanup failed');
    } finally {
      await client?.end();
      await writeFile(resultFile, `${JSON.stringify(evidence, null, 2)}\n`, { flag: 'wx' });
      console.log(`${evidence.status}: ${relative(resultFile)}`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === script) {
  try {
    if (process.argv[2] === '--internal-step') {
      const [, step, runtime, output] = process.argv.slice(2);
      if (!['registered', 'unregistered'].includes(step) || process.cwd() !== runtime) throw new Error('Invalid disposable child');
      await boot(step, runtime, output);
      process.exit(0);
    } else process.exitCode = await runProbe(parseArgs(process.argv.slice(2)));
  } catch (error) {
    if (process.argv[2] === '--internal-step') console.error(`Child error kind: ${error?.name ?? 'unknown'}; code: ${error?.code ?? 'none'}`);
    console.error('Schema-sync probe failed or refused unsafe configuration; inspect disposable evidence when available.');
    if (process.argv[2] === '--internal-step') process.exit(1);
    process.exitCode = 1;
  }
}
