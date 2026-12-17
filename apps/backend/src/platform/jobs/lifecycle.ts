import { AsyncLocalStorage } from "node:async_hooks";
import type { Core } from "@strapi/strapi";
import { readJobRunnerConfig } from "./config";
import { productionJobRegistry, type JobRegistry } from "./registry";
import { createJobRunner, type JobRunnerSeams, type JobRunResult } from "./runner";

type Worker = {
  timer?: ReturnType<typeof setTimeout>;
  inFlight?: Promise<void>;
  stopping?: Promise<void>;
  stopped: boolean;
  controller: AbortController;
  leaseMs: number;
  lane?: string;
  /** Polls at once, or as soon as the attempt in flight ends. */
  wake: () => void;
};
/** The shared worker and each lane's workers, by name, per Strapi instance. */
const workers = new WeakMap<object, Map<string, Worker>>();
const SHARED_WORKER = "";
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

function register(strapi: Core.Strapi, name: string, lane: string | undefined,
  environment: Record<string, string | undefined>, dependencies: JobWorkerDependencies): boolean {
  const registered = workers.get(strapi) ?? new Map<string, Worker>();
  if (registered.has(name)) return false;
  const config = readJobRunnerConfig(environment);
  const runner = dependencies.runner ?? createJobRunner(strapi, config, dependencies.registry ?? productionJobRegistry,
    { ...dependencies.seams, ...(lane === undefined ? {} : { lane }) });
  // A wake-up comes from a request; its request and transaction context must not reach the job.
  const outsideCaller = AsyncLocalStorage.snapshot();
  let again = false;
  const schedule = (delayMs: number) => {
    worker.timer = setTimeout(tick, delayMs);
    worker.timer.unref();
  };
  const tick = () => {
    worker.timer = undefined;
    if (worker.stopped) return;
    again = false;
    worker.inFlight = Promise.resolve().then(async () => {
      let result: JobRunResult | undefined;
      try { result = await runner.runOne(worker.controller.signal); }
      catch { warn(strapi, "JOB_RUNNER_FAILED"); }
      finally {
        worker.inFlight = undefined;
        if (worker.stopped) {
          if (registered.get(name) === worker) registered.delete(name);
        } else {
          // A lane takes its next job at once; the shared worker always waits, which bounds its database load.
          const worked = lane !== undefined && result !== undefined && result.status !== "idle" && result.status !== "deferred";
          schedule(again || worked ? 0 : config.pollMs);
        }
      }
    });
  };
  const worker: Worker = { stopped: false, controller: new AbortController(), leaseMs: config.leaseMs, lane,
    wake: () => outsideCaller(() => {
      if (worker.stopped) return;
      if (worker.inFlight) { again = true; return; }
      clearTimeout(worker.timer);
      schedule(0);
    }) };
  registered.set(name, worker);
  workers.set(strapi, registered);
  schedule(config.pollMs);
  return true;
}

/** Boot wiring must call this only after invariants and outside administration mode.
 * Every result waits pollMs after settlement, bounding database load without overlapping attempts.
 * Returns false while an existing worker (including a stopped, stalled one) is registered.
 */
export function startJobWorker(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env,
  dependencies: JobWorkerDependencies = {}): boolean {
  return register(strapi, SHARED_WORKER, undefined, environment, dependencies);
}

/** Starts a lane's own workers, so its long jobs neither hold up the shared worker nor wait for it. */
export function startJobLane(strapi: Core.Strapi, lane: string, concurrency: number,
  environment: Record<string, string | undefined> = process.env, dependencies: JobWorkerDependencies = {}): boolean {
  if (!lane || !Number.isSafeInteger(concurrency) || concurrency < 1) throw new Error("JOB_CONFIG_INVALID");
  let started = false;
  for (let index = 1; index <= concurrency; index++) started = register(strapi, `${lane}:${index}`, lane, environment, dependencies) || started;
  return started;
}

/** Tells a lane that work was committed, so it starts now. Polling still finds work whose wake-up was lost. */
export function wakeJobLane(strapi: object, lane: string): void {
  for (const worker of workers.get(strapi)?.values() ?? []) if (worker.lane === lane) worker.wake();
}

/** Abort new remote steps, retain durable leases, and drain for at most one lease interval.
 * A timeout never removes a stalled worker; only its eventual settlement permits restart.
 */
export async function stopJobWorker(strapi: Core.Strapi): Promise<void> {
  const registered = workers.get(strapi);
  if (!registered) return;
  await Promise.all([...registered].map(([name, worker]) => stop(strapi, registered, name, worker)));
}

async function stop(strapi: Core.Strapi, registered: Map<string, Worker>, name: string, worker: Worker): Promise<void> {
  if (worker.stopping) return worker.stopping;
  worker.stopped = true;
  clearTimeout(worker.timer);
  worker.controller.abort();
  if (!worker.inFlight) { registered.delete(name); return; }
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
