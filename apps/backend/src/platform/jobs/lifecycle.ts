import type { Core } from "@strapi/strapi";
import { readJobRunnerConfig } from "./config";
import { productionJobRegistry, type JobRegistry } from "./registry";
import { createJobRunner, type JobRunnerSeams } from "./runner";

type Worker = {
  timer?: ReturnType<typeof setTimeout>;
  inFlight?: Promise<void>;
  stopping?: Promise<void>;
  stopped: boolean;
  controller: AbortController;
  leaseMs: number;
};
const workers = new WeakMap<object, Worker>();
export type JobWorkerDependencies = {
  registry?: JobRegistry;
  seams?: JobRunnerSeams;
  /** Internal lifecycle test seam; production uses the durable single-poll runner. */
  runner?: Pick<ReturnType<typeof createJobRunner>, "runOne">;
};

function warn(strapi: Core.Strapi, code: "JOB_RUNNER_FAILED" | "JOB_SHUTDOWN_TIMEOUT"): void {
  // Logger failures must not turn a handled worker failure into an unhandled rejection.
  try { strapi.log.warn(code); } catch { /* Durable work remains recoverable. */ }
}

/** Boot wiring must call this only after invariants and outside administration mode.
 * Every result waits pollMs after settlement, bounding database load without overlapping attempts.
 * Returns false while an existing worker (including a stopped, stalled one) is registered.
 */
export function startJobWorker(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env,
  dependencies: JobWorkerDependencies = {}): boolean {
  if (workers.has(strapi)) return false;
  const config = readJobRunnerConfig(environment);
  const runner = dependencies.runner ?? createJobRunner(strapi, config, dependencies.registry ?? productionJobRegistry, dependencies.seams);
  const worker: Worker = { stopped: false, controller: new AbortController(), leaseMs: config.leaseMs };
  workers.set(strapi, worker);
  const schedule = () => {
    worker.timer = setTimeout(tick, config.pollMs);
    worker.timer.unref();
  };
  const tick = () => {
    worker.timer = undefined;
    if (worker.stopped) return;
    worker.inFlight = Promise.resolve().then(async () => {
      try { await runner.runOne(worker.controller.signal); }
      catch { warn(strapi, "JOB_RUNNER_FAILED"); }
      finally {
        worker.inFlight = undefined;
        if (worker.stopped) {
          if (workers.get(strapi) === worker) workers.delete(strapi);
        } else schedule();
      }
    });
  };
  schedule();
  return true;
}

/** Abort new remote steps, retain durable leases, and drain for at most one lease interval.
 * A timeout never removes a stalled worker; only its eventual settlement permits restart.
 */
export async function stopJobWorker(strapi: Core.Strapi): Promise<void> {
  const worker = workers.get(strapi);
  if (!worker) return;
  if (worker.stopping) return worker.stopping;
  worker.stopped = true;
  clearTimeout(worker.timer);
  worker.controller.abort();
  if (!worker.inFlight) { workers.delete(strapi); return; }
  const inFlight = worker.inFlight;
  worker.stopping = (async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([inFlight, new Promise<void>((resolve) => {
        timer = setTimeout(() => { warn(strapi, "JOB_SHUTDOWN_TIMEOUT"); resolve(); }, worker.leaseMs);
        timer.unref();
      })]);
    } finally { clearTimeout(timer); }
  })();
  return worker.stopping;
}
