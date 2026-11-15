/*
 * Measurement protocol, percentile math, frozen-read validation and the loader workload adapter.
 * Pure functions only; the disposable runtime (runtime.mjs) supplies Strapi, the counter and the loader.
 */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { QUERY_RULE } from './query-counter.mjs';

export const PROTOCOL_VERSION = 1;

export const protocol = Object.freeze({
  version: PROTOCOL_VERSION,
  full: Object.freeze({ repetitions: 5, warmups: 20, samples: 200, build: true }),
  smoke: Object.freeze({ repetitions: 1, warmups: 2, samples: 5, build: false }),
  units: 'latency and wall time in milliseconds (performance.now, monotonic); memory in MiB (1 MiB = 1048576 bytes)',
  percentile: 'nearest rank: sorted ascending, p-th value is sorted[ceil(p * n) - 1]; p50 and p95',
  compile: 'compileMs: TypeScript server compilation of the fresh runtime copy (compileStrapi) in its own child process, reported separately',
  boot: 'bootMs: in a fresh process booting the compiled dist (as strapi start does): createStrapi -> register -> bootstrap -> loopback listen -> first successful GET /_health; administration boot mode (no automatic seeds or workers); fixture seeding excluded',
  build: 'buildMs: clean admin build (strapi build) of the fresh runtime copy, wall time of the build command',
  memory: 'backend child process RSS via process.memoryUsage.rss() sampled every 50 ms from createStrapi; excludes descendant processes; includes the in-process HTTP client; steadyRssMiB = median of samples taken after the first warm-up phase finished; peakRssMiB = maximum sample (seeding included); bootPeakRssMiB = maximum up to and including a sample taken at health; the measuring process never runs the TypeScript compiler',
  buildMemory: 'peak RSS of the admin build root process only (descendants excluded), sampled every 50 ms by a preload; null when unavailable (reported INCOMPLETE)',
  loader: 'direct calls of the compiled loadEffectiveGrants exported by the disposable backend, with SQL counted per invocation',
  loaderPaths: 'cold/miss (cache reset before each call), warm/hit (cache primed by a previous request) and repeated-in-one-request (primed earlier in the same request); the baseline has no cache so the three are labelled uncached-*',
  http: 'client wall time from fetch start to fully read body over loopback (validation outside the timed interval); per request: each loader invocation counted separately, identity resolution counted separately, and all other statements as outside-loader',
  queryRule: QUERY_RULE,
});

export function percentile(samples, p) {
  if (!Array.isArray(samples) || samples.length === 0 || samples.some((s) => typeof s !== 'number' || !Number.isFinite(s) || s < 0)
    || typeof p !== 'number' || !(p > 0 && p <= 1)) throw new Error('Invalid percentile input');
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.ceil(p * sorted.length) - 1];
}

export function summary(samples) {
  return { n: samples.length, p50: percentile(samples, 0.5), p95: percentile(samples, 0.95) };
}

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Asserts a frozen read returned an authorized, populated, successful response. Called outside the timed interval. */
export function validateResponse(read, status, body, fixtures) {
  assert.equal(status, 200, `${read.operation}: a successful 200 response is required (got ${status})`);
  assert.ok(isRecord(body) && !('error' in body && body.error), `${read.operation}: error response`);
  if (read.assertion === 'access') {
    const access = body.data;
    assert.ok(isRecord(access), 'Access projection missing');
    assert.equal(access.displayName, read.displayName, 'Access projection names another person');
    assert.ok(Array.isArray(access.operations) && access.operations.length > 0, 'Populated operations required');
    assert.ok(access.operations.includes(read.requiredOperation), 'Expected operation missing');
    assert.deepEqual(access.operations, [...access.operations].sort(), 'Operations ordering changed');
    assert.ok(Array.isArray(access.functions) && access.functions.length > 0, 'Populated functions required');
    assert.deepEqual(access.functions.map((f) => f.menuPath), access.functions.map((f) => f.menuPath).sort((a, b) => a.localeCompare(b)), 'Functions ordering changed');
    return;
  }
  assert.ok(Array.isArray(body.data) && body.data.length > 0, `${read.operation}: populated list required`);
  if (read.assertion === 'own-requests') {
    assert.ok(body.data.some((row) => row.requestNumber === read.fixtureKey), 'Frozen own-request fixture missing');
    for (const row of body.data) assert.ok(fixtures.ownedRequestIds.includes(row.documentId), 'Another requestor\'s record returned');
    return;
  }
  if (read.assertion === 'risks') {
    const risk = body.data.find((row) => row.riskNumber === read.fixtureKey);
    assert.ok(risk, 'Frozen Risk fixture missing');
    assert.ok(typeof risk.documentId === 'string' && typeof risk.riskStatement === 'string' && risk.riskStatement
      && isRecord(risk.assessment), 'Populated Risk required');
    return;
  }
  throw new Error(`Unknown read assertion ${read.assertion}`);
}

/**
 * The loader workload seam. The current loader takes (strapi, identity) and has no cache: its three paths are
 * the same uncached workload, labelled honestly. A later (strapi, identity, application) loader requires an
 * explicit adapter that clears the cache (resetCache) and establishes the production request context
 * (withRequest); admit(strapi, identity), when present, is the outside-loader identity/revocation check and is
 * counted separately. No silent fallback is allowed.
 */
export function loaderAdapter({ load, strapi, application = 'csrm', adapter }) {
  if (typeof load !== 'function') throw new Error('A loader function is required');
  // A cache comes with an adapter (01-07); an app-scoped loader (01-06) takes the application whether cached or not.
  const scoped = Boolean(adapter);
  const takesApplication = load.length >= 3;
  if (scoped && (typeof adapter?.resetCache !== 'function' || typeof adapter?.withRequest !== 'function')) {
    throw new Error('A scoped loader requires an adapter exporting resetCache(strapi) and withRequest(strapi, work)');
  }
  return {
    scoped,
    labels: scoped ? ['cold-miss', 'warm-hit', 'repeated-in-request'] : ['uncached-fresh', 'uncached-warm', 'uncached-repeated-in-request'],
    reset: async () => { if (scoped) await adapter.resetCache(strapi); },
    request: (work) => (scoped ? adapter.withRequest(strapi, work) : work()),
    admit: scoped && typeof adapter.admit === 'function' ? (identity) => adapter.admit(strapi, identity) : null,
    load: (identity) => (takesApplication ? load(strapi, identity, application) : load(strapi, identity)),
  };
}

/** Measures the three loader paths for one actor; priming calls are never measured or reclassified. */
export async function measureSeries({ counter, adapter, identity, warmups, samples, afterWarmup = () => {} }) {
  const series = {};
  for (let pathIndex = 0; pathIndex < adapter.labels.length; pathIndex += 1) {
    const label = adapter.labels[pathIndex];
    const once = async () => {
      if (pathIndex === 0) await adapter.reset();
      if (pathIndex === 1) await adapter.request(() => adapter.load(identity));
      return adapter.request(async () => {
        if (pathIndex === 2) await adapter.load(identity);
        const admission = adapter.admit ? (await counter.measure(() => adapter.admit(identity), 'admission')).sample : null;
        const { sample, value } = await counter.measure(() => adapter.load(identity), 'loader');
        assert.ok(value && typeof value.requestorId === 'number', 'Active populated grants required');
        return { ...sample, admission };
      });
    };
    for (let i = 0; i < warmups; i += 1) await once();
    afterWarmup(label);
    series[label] = [];
    for (let i = 0; i < samples; i += 1) series[label].push(await once());
  }
  return series;
}

export async function time(work) {
  const start = performance.now();
  const value = await work();
  return { ms: performance.now() - start, value };
}
