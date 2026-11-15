/*
 * Child process started by cli.mjs, in two steps. "compile" compiles one disposable backend copy and exits,
 * so the TypeScript compiler's memory never inflates the measured backend. "measure" boots that copy from its
 * compiled dist, seeds the frozen fixtures, measures the loader directly and the three frozen reads over
 * loopback, writes raw samples to the given result file and destroys the backend. It runs with a constructed
 * environment only and never against a normal backend directory.
 */
import { createRequire } from 'node:module';
import Module from 'node:module';
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { attachQueryCounter, installLoaderSeam } from './query-counter.mjs';
import { assertInside, runsRoot, seedSynthetic, digest } from './catalogue.mjs';
import { protocol, loaderAdapter, measureSeries, validateResponse, time } from './measure.mjs';

const require = createRequire(import.meta.url);
const [step, runtime, condition, mode, resultFile, adapterUrl] = process.argv.slice(2);
const MiB = 1048576;
const SAMPLE_HEADER = 'x-lms-benchmark-sample';

let instance;
let counter;
let seam;
let memoryTimer;
let closing;
const close = () => {
  closing ??= (async () => {
    clearInterval(memoryTimer);
    seam?.clearHook();
    counter?.close();
    await instance?.destroy();
    seam?.uninstall();
  })();
  return closing;
};
const fail = (error) => {
  // Diagnostics name the failure only: never SQL text, bindings or credentials.
  console.error(error instanceof Error ? `${error.name}: ${error.message}` : 'Disposable runtime failed');
};

async function compile() {
  const { compileStrapi } = require('@strapi/strapi');
  const start = performance.now();
  const compiled = await compileStrapi({ appDir: runtime });
  const compileMs = performance.now() - start;
  await assertInside(runtime, compiled.distDir);
  if (path.resolve(compiled.distDir) !== path.join(runtime, 'dist')) throw new Error('Unexpected compiled output directory');
  await writeFile(resultFile, `${JSON.stringify({ compileMs, distDir: 'dist' })}
`, { flag: 'wx' });
  return {};
}

async function main() {
  await assertInside(runsRoot, runtime);
  await assertInside(runsRoot, resultFile);
  if (!['compile', 'measure'].includes(step) || !['base', 'synthetic'].includes(condition) || !protocol[mode]) throw new Error('Invalid child arguments');
  if (process.cwd() !== runtime) process.chdir(runtime);
  if (step === 'compile') return compile();
  const settings = protocol[mode];
  const reads = JSON.parse(await readFile(new URL('./reads.json', import.meta.url), 'utf8'));
  const adapterModule = adapterUrl ? await import(adapterUrl) : undefined;

  // Boot from the compiled output only, as `strapi start` does; nothing is compiled in this process.
  const { createStrapi } = require('@strapi/strapi');
  const compiled = { appDir: runtime, distDir: path.join(runtime, 'dist') };
  const dist = compiled.distDir;
  await assertInside(runtime, dist);

  // Instrument the compiled loader module before Strapi requires it (see installLoaderSeam).
  const seamModule = adapterModule?.seamModule ?? 'src/policies/csrm-authorization.js';
  const seamExport = adapterModule?.seamExport ?? 'loadEffectiveGrants';
  const seamFile = path.join(dist, seamModule);
  await assertInside(dist, seamFile);
  seam = installLoaderSeam(Module, seamFile, seamExport);
  // The existing administration boot mode: no automatic seeds and no background workers (src/bootstrap/boot-mode.ts).
  require(path.join(dist, 'src/bootstrap/boot-mode.js')).markAdministrationBoot();

  const memory = [];
  const sampleMemory = (phase) => memory.push({ elapsedMs: performance.now() - bootStart, phase: phase.value, rssMiB: process.memoryUsage.rss() / MiB });
  const phase = { value: 'boot' };
  const bootStart = performance.now();
  memoryTimer = setInterval(() => sampleMemory(phase), 50);
  instance = createStrapi(compiled);

  // Refuse any database that is not this runtime's own disposable SQLite file, before it is opened.
  const database = instance.config.get('database.connection');
  const filename = database?.connection?.filename;
  if (database?.client !== 'sqlite' || typeof filename !== 'string') throw new Error('Disposable SQLite database required');
  await assertInside(runtime, filename);

  // Count route-strategy identity resolution apart from the grant loader.
  let identityHook = null;
  const auth = instance.get('auth');
  const registerAuth = auth.register.bind(auth);
  auth.register = (type, strategy) => {
    if (type === 'content-api' && strategy.name === 'idambox-keycloak') {
      const authenticate = strategy.authenticate.bind(strategy);
      strategy.authenticate = ctx => identityHook ? identityHook(authenticate, ctx) : authenticate(ctx);
    }
    return registerAuth(type, strategy);
  };
  await instance.register();
  await instance.bootstrap();
  instance.cron?.destroy?.();
  if (seam.applied !== 1) throw new Error(`Loader seam not applied to ${seamModule}`);

  counter = attachQueryCounter(instance.db.connection);
  // The server handles a request in its listener's async context, not the client's, so a per-sample header
  // correlates the request with its sample record; the server-side context is then established here.
  const httpContext = new AsyncLocalStorage();
  const pending = new Map();
  // Koa composes app.middleware on the first request, so this must precede the health check.
  instance.server.app.middleware.unshift(async (ctx, next) => {
    const request = pending.get(ctx.get(SAMPLE_HEADER));
    if (!request) return next();
    pending.delete(ctx.get(SAMPLE_HEADER));
    await httpContext.run(request, async () => {
      const { sample } = await counter.measure(() => next(), 'http-outside-loader');
      request.outside = sample;
    });
  });

  await new Promise((resolve, reject) => {
    const server = instance.server.httpServer;
    server.once('error', reject);
    server.once('listening', resolve);
    instance.server.listen(0, '127.0.0.1');
  });
  const address = instance.server.httpServer.address();
  if (!address || typeof address === 'string' || address.address !== '127.0.0.1') throw new Error('Loopback listener required');
  const origin = `http://127.0.0.1:${address.port}`;
  const health = await fetch(`${origin}/_health`, { redirect: 'manual' });
  await health.arrayBuffer();
  if (health.status !== 204 && health.status !== 200) throw new Error(`Health check failed (${health.status})`);
  const bootMs = performance.now() - bootStart;
  sampleMemory(phase);
  const bootPeakRssMiB = Math.max(...memory.map((m) => m.rssMiB));

  // Frozen fixtures: the shared CSRM seeds, run manually and identically in both conditions.
  phase.value = 'seed';
  const unattributedBeforeSeed = counter.stats().unattributed;
  process.env.IDAMBOX_SEED_CSRM = 'true';
  const seedModule = (name) => require(path.join(dist, 'src/bootstrap', `${name}.js`));
  // The order of src/index.ts. seed-assessment-workflow supplies only the RiskType reference data the Risk
  // Register fixture requires.
  const seeds = ['seed-csrm-data', 'seed-assessment-workflow', 'seed-assessment-navigation-lifecycle', 'seed-risk-register-workflow'];
  await seedModule('seed-csrm-data').seedCsrmData(instance);
  await seedModule('seed-assessment-workflow').seedAssessmentWorkflow(instance);
  await seedModule('seed-assessment-navigation-lifecycle').seedAssessmentNavigationLifecycle(instance);
  await seedModule('seed-risk-register-workflow').seedRiskRegisterWorkflow(instance);
  process.env.IDAMBOX_SEED_CSRM = 'false';
  const synthetic = condition === 'synthetic'
    ? await seedSynthetic(instance)
    : { contentTypes: 0, functions: 0, functionApis: 0, crossApplicationUsers: 0, logicalDigest: null };
  const setupQueries = counter.stats().unattributed - unattributedBeforeSeed;

  const userService = instance.documents('api::idambox-user.idambox-user');
  const users = {};
  for (const read of reads.reads) {
    if (users[read.actor]) continue;
    const [user] = await userService.findMany({ filters: { email: { $eq: read.actor } }, populate: ['roles'], limit: 1 });
    if (!user?.documentId || user.accountStatus !== 'active') throw new Error(`Frozen actor ${read.actor} missing or inactive`);
    users[read.actor] = { documentId: user.documentId, roles: (user.roles ?? []).map((role) => role.name).sort() };
  }
  const jane = users['jane.doe@idambox.com'];
  const bob = users['bob.doe@idambox.com'];
  if (!jane || !bob) throw new Error('Frozen actors missing');
  const owned = await instance.documents('api::csrm-assessment-request.csrm-assessment-request').findMany({
    filters: { requestor: { documentId: { $eq: jane.documentId } } }, populate: ['requestor'], limit: 1000,
  });
  const ownerRead = reads.reads.find((read) => read.assertion === 'own-requests');
  if (!owned.some((r) => r.requestNumber === ownerRead.fixtureKey && r.requestor?.documentId === jane.documentId)) {
    throw new Error(`${ownerRead.fixtureKey} is not Jane's own request`);
  }
  const riskRead = reads.reads.find((read) => read.assertion === 'risks');
  const [risk] = await instance.documents('api::csrm-risk.csrm-risk').findMany({
    filters: { riskNumber: { $eq: riskRead.fixtureKey } }, populate: ['assessment'], limit: 1,
  });
  if (!risk?.documentId || !risk.riskStatement || !risk.assessment?.documentId) throw new Error(`${riskRead.fixtureKey} is not a populated Risk`);
  const fixtures = { ownedRequestIds: owned.map((r) => r.documentId) };
  // Stable logical keys only; generated documentIds stay in raw evidence and are resolved per run.
  const logicalFixtures = {
    reads,
    seeds,
    ownRequestKeys: owned.map((r) => r.requestNumber).sort(),
    riskKey: risk.riskNumber,
    actorCsrmRoles: Object.fromEntries(Object.entries(users).map(([email, user]) => [email, user.roles.filter((name) => !name.startsWith('LMS benchmark'))])),
  };

  // Direct loader series: the unmodified compiled function (seam.original), never the HTTP wrapper.
  phase.value = 'loader';
  const policy = require(seamFile);
  const original = policy[seamExport]?.original;
  if (typeof original !== 'function') throw new Error('Compiled loader not found');
  const adapter = loaderAdapter({ load: original, strapi: instance, application: 'csrm', adapter: adapterModule });
  const afterWarmup = [];
  let warmed = false;
  const markWarm = (entry) => {
    afterWarmup.push({ ...entry, rssMiB: process.memoryUsage.rss() / MiB, elapsedMs: performance.now() - bootStart });
    warmed = true;
  };
  const loader = {};
  for (const [actor, user] of [['jane.doe@idambox.com', jane], ['bob.doe@idambox.com', bob]]) {
    loader[actor] = await measureSeries({
      counter, adapter, identity: { documentId: user.documentId }, ...settings,
      afterWarmup: (workload) => markWarm({ actor, workload }),
    });
  }

  // HTTP series: every loader invocation inside a request is measured separately through the seam.
  phase.value = 'http';
  seam.setHook(async (fn, self, args) => {
    const request = httpContext.getStore();
    if (!request) return fn.apply(self, args);
    const { sample, value } = await counter.measure(() => fn.apply(self, args), 'http-loader');
    request.loaderCalls.push(sample);
    return value;
  });
  identityHook = async (authenticate, ctx) => {
    const request = httpContext.getStore();
    if (!request) return authenticate(ctx);
    const { sample, value } = await counter.measure(() => authenticate(ctx), 'http-identity');
    request.identity = { callId: sample.callId, roundTrips: sample.roundTrips, queries: sample.queries, late: sample.late };
    return value;
  };
  const http = {};
  for (const read of reads.reads) {
    if (read.query !== null) throw new Error('Frozen reads carry no query');
    http[read.operation] = [];
    const invoke = async () => {
      const request = { loaderCalls: [], identity: null, outside: null };
      const sampleId = randomUUID();
      pending.set(sampleId, request);
      const measured = await time(async () => {
        const response = await fetch(`${origin}${read.path}`, {
          redirect: 'manual',
          headers: {
            'x-csrm-dev-identity': read.actor, accept: 'application/json', [SAMPLE_HEADER]: sampleId,
          },
        });
        return { status: response.status, text: await response.text() };
      });
      pending.delete(sampleId);
      let body;
      try { body = JSON.parse(measured.value.text); } catch { body = null; }
      validateResponse(read, measured.value.status, body, fixtures);
      if (!request.outside || !request.identity) throw new Error('HTTP SQL attribution missing');
      if (request.loaderCalls.length === 0) throw new Error('No loader invocation observed for a protected read');
      const loaderRoundTrips = request.loaderCalls.reduce((total, call) => total + call.roundTrips, 0);
      return {
        ms: measured.ms,
        status: measured.value.status,
        loaderCalls: request.loaderCalls,
        identity: request.identity,
        outsideLoader: { callId: request.outside.callId, roundTrips: request.outside.roundTrips, queries: request.outside.queries, late: request.outside.late },
        totalRoundTrips: loaderRoundTrips + request.identity.roundTrips + request.outside.roundTrips,
      };
    };
    for (let i = 0; i < settings.warmups; i += 1) await invoke();
    markWarm({ operation: read.operation });
    for (let i = 0; i < settings.samples; i += 1) http[read.operation].push(await invoke());
  }
  seam.clearHook();
  identityHook = null;
  phase.value = 'done';
  sampleMemory(phase);
  clearInterval(memoryTimer);

  const measuredSamples = memory.filter((m) => m.phase === 'loader' || m.phase === 'http' || m.phase === 'done');
  const steadySamples = warmed ? measuredSamples.filter((m) => m.elapsedMs >= afterWarmup[0].elapsedMs).map((m) => m.rssMiB) : [];
  const sortedSteady = [...steadySamples].sort((a, b) => a - b);
  const counts = counter.stats();
  const result = {
    version: 1,
    condition,
    mode,
    bootMs,
    bootDefinition: protocol.boot,
    databaseVersion: (await instance.db.connection.raw('select sqlite_version() as version'))[0].version,
    fixtureDigest: digest(logicalFixtures),
    logicalFixtures,
    synthetic,
    resolvedIdentifiers: { users, ownedRequestIds: fixtures.ownedRequestIds, riskDocumentId: risk.documentId },
    loaderPathLabels: adapter.labels,
    loaderScoped: adapter.scoped,
    admission: adapter.admit ? 'measured per loader sample' : 'not applicable: the baseline loader performs its account-status check inside the loader',
    loader,
    http,
    counter: { ...counts, setupQueriesExcluded: setupQueries },
    memory: {
      definition: protocol.memory,
      intervalMs: 50,
      includesDescendants: false,
      samples: memory,
      afterWarmup,
      steadyRssMiB: sortedSteady.length ? sortedSteady[Math.ceil(0.5 * sortedSteady.length) - 1] : null,
      peakRssMiB: memory.length ? Math.max(...memory.map((m) => m.rssMiB)) : null,
      bootPeakRssMiB,
    },
  };
  await writeFile(resultFile, `${JSON.stringify(result)}\n`, { flag: 'wx' });
  await close();
  return { fixtureDigest: result.fixtureDigest };
}

process.on('SIGTERM', () => { void close().finally(() => process.exit(1)); });
process.on('disconnect', () => { void close().finally(() => process.exit(1)); });

try {
  const outcome = await main();
  await new Promise((resolve) => (process.send ? process.send({ ok: true, ...outcome }, resolve) : resolve()));
  process.exit(0);
} catch (error) {
  fail(error);
  try { await close(); } catch (closeError) { fail(closeError); }
  process.exit(1);
}
