/*
 * Per-invocation attribution of executed Knex driver queries. The counter listens to the "query" event of the
 * knex instance Strapi uses (strapi.db.connection), which fires once for every statement dispatched to the
 * driver, nested population and transaction control (BEGIN/COMMIT/ROLLBACK/SAVEPOINT) included. Each
 * measured call runs in its own AsyncLocalStorage context with a unique call id, so overlapping calls are
 * attributed independently. Only a query id and two booleans are kept per statement: never SQL text,
 * bindings or tokens. Document-service method invocations are never counted.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const attached = new WeakSet();
const TRANSACTION_CONTROL = /^\s*(?:BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|END)\b/i;

export const QUERY_RULE = Object.freeze({
  source: 'knex "query" event on strapi.db.connection: one event per statement dispatched to the driver',
  includes: 'nested population, source-service reads, generation reads and transaction-control statements (flagged transactionControl)',
  excludes: 'statements outside a measured context (seeding, setup) and statements of nested measured contexts',
  retained: 'query id (knex __knexQueryUid, or a generated id when knex supplies none), transactionControl, inTransaction',
  late: 'statements issued in a measured context after its call settled are counted in "late", never in roundTrips',
});

export function attachQueryCounter(connection) {
  if (!connection || typeof connection.on !== 'function') throw new Error('A knex connection is required');
  if (attached.has(connection)) throw new Error('Counter already attached to this connection');
  attached.add(connection);
  const context = new AsyncLocalStorage();
  const active = new Set();
  const stats = { observed: 0, attributed: 0, unattributed: 0, late: 0 };
  let closed = false;
  const onQuery = (query) => {
    stats.observed += 1;
    const call = context.getStore();
    if (!call) { stats.unattributed += 1; return; }
    if (!active.has(call)) { call.late += 1; stats.late += 1; return; }
    stats.attributed += 1;
    call.queries.push({
      queryId: typeof query?.__knexQueryUid === 'string' ? query.__knexQueryUid : `generated-${randomUUID()}`,
      transactionControl: TRANSACTION_CONTROL.test(typeof query?.sql === 'string' ? query.sql : ''),
      inTransaction: query?.__knexTxId != null,
    });
  };
  connection.on('query', onQuery);
  return {
    /**
     * Runs work in a fresh attribution context. work receives escape(fn), which runs fn in the context that
     * was active when this measurement started, so a wrapper (an identity middleware) can count only its own
     * statements and hand downstream work back to its caller's context.
     */
    async measure(work, label = 'loader') {
      if (closed) throw new Error('Counter closed');
      const parent = context.getStore();
      const call = { callId: randomUUID(), label, queries: [], late: 0, ms: null, roundTrips: null };
      // Awaited inside the parent context, so a lazy thenable (a knex builder) also executes there.
      const escape = (fn) => (parent ? context.run(parent, async () => await fn()) : context.exit(async () => await fn()));
      active.add(call);
      const start = performance.now();
      try {
        // Lazy query builders are awaited inside the context rather than returned from it as thenables.
        const value = await context.run(call, async () => await work(escape));
        call.ms = performance.now() - start;
        call.roundTrips = call.queries.length;
        return { value, sample: call };
      } finally {
        call.ms ??= performance.now() - start;
        call.roundTrips ??= call.queries.length;
        active.delete(call);
      }
    },
    stats: () => ({ ...stats }),
    close() {
      if (closed) return;
      connection.removeListener('query', onQuery);
      active.clear();
      context.disable();
      attached.delete(connection);
      closed = true;
    },
  };
}

const SEAM = Symbol.for('idambox.lms-benchmark.loader-seam');
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const sameFile = (left, right) => {
  const normal = (value) => path.resolve(value);
  return process.platform === 'win32' ? normal(left).toLowerCase() === normal(right).toLowerCase() : normal(left) === normal(right);
};

/** Appended to the one compiled module: rebinds the module-local function so internal callers use the seam too. */
export function seamTrailer(name) {
  if (!IDENTIFIER.test(name)) throw new Error('Invalid seam export name');
  return `\n;(function () { var seam = globalThis[Symbol.for('idambox.lms-benchmark.loader-seam')];`
    + ` if (typeof seam !== 'function' || typeof ${name} !== 'function') throw new Error('LMS benchmark loader seam unavailable for ${name}');`
    + ` ${name} = seam(${name}); exports.${name} = ${name}; })();\n`;
}

/**
 * Instruments one compiled CommonJS module in the disposable runtime, without changing source. A compiled
 * module calls its own exported function through the local binding, so replacing exports alone would miss
 * those calls (for example the CSRM policy's own loader calls) and misattribute their statements. The
 * wrapper is a pass-through unless a hook is set; wrapped.original is the unmodified compiled function.
 */
export function installLoaderSeam(Module, filename, name) {
  if (globalThis[SEAM]) throw new Error('Loader seam already installed');
  let hook = null;
  let applied = 0;
  globalThis[SEAM] = (original) => {
    const wrapped = async function (...args) {
      const current = hook;
      return current ? current(original, this, args) : original.apply(this, args);
    };
    Object.defineProperty(wrapped, 'length', { value: original.length });
    Object.defineProperty(wrapped, 'original', { value: original });
    applied += 1;
    return wrapped;
  };
  const compile = Module.prototype._compile;
  Module.prototype._compile = function (content, file) {
    return compile.call(this, sameFile(file, filename) ? `${content}${seamTrailer(name)}` : content, file);
  };
  return {
    setHook(fn) { hook = fn; },
    clearHook() { hook = null; },
    get applied() { return applied; },
    uninstall() {
      Module.prototype._compile = compile;
      delete globalThis[SEAM];
      hook = null;
    },
  };
}
