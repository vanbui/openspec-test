import type { Core } from "@strapi/strapi";
import { readJobRunnerConfig } from "../../platform/jobs/config";
import { startJobWorker, stopJobWorker } from "../../platform/jobs/lifecycle";
import { createJobRunner } from "../../platform/jobs/runner";
import { keycloakJobEligible } from "../../platform/jobs/registry";
import { createIamJobRegistry, type KeycloakHandlerDependencies } from "./job-handler";
import { readKeycloakSyncConfig, type KeycloakSyncConfig } from "./config";
import type { claimDueDeactivation, DeactivationClaim } from "./outbox";

/** Existing identity proof seams; scheduling and ownership belong to the generic worker only. */
export type WorkerDependencies = KeycloakHandlerDependencies & {
  claim?: typeof claimDueDeactivation;
  afterClaim?: (claim: DeactivationClaim) => Promise<void>;
};
export function workerCoordinationMs(config: KeycloakSyncConfig): number {
  return Math.max(1, Math.min(1000, Math.floor((config.leaseMs - config.attemptMs) / 16)));
}
/** @public Backend tests load it by its compiled path. */
export function workerShutdownMs(config: KeycloakSyncConfig): number { return config.leaseMs; }

export async function runOneDeactivation(strapi: Core.Strapi, config: KeycloakSyncConfig,
  dependencies: WorkerDependencies = {}, signal?: AbortSignal): Promise<boolean> {
  const runner = createJobRunner(strapi, readJobRunnerConfig(), createIamJobRegistry(strapi, process.env, { ...dependencies, config }), {
    random: dependencies.random,
    afterClaim: async (job) => {
      if (job.leaseOwner && job.userDocumentId) await dependencies.afterClaim?.({ id: job.id, generation: job.generation,
        leaseOwner: job.leaseOwner, userDocumentId: job.userDocumentId, attempts: job.attempts });
    },
  });
  return (await runner.runOne(signal)).status !== "idle";
}

export function startKeycloakSyncWorker(strapi: Core.Strapi, environment: Record<string, string | undefined> = process.env,
  dependencies: WorkerDependencies = {}): void {
  // Off mode has no worker and no claim/refund/defer churn; the handler remains registered whenever a worker starts.
  if (!keycloakJobEligible(environment)) return;
  const registry = createIamJobRegistry(strapi, environment, dependencies);
  const config = readKeycloakSyncConfig(environment)!;
  startJobWorker(strapi, environment, { registry,
    // Existing lifecycle tests can stall the claim boundary without constructing a database or provider.
    ...(dependencies.claim ? { runner: { runOne: async (signal?: AbortSignal) => {
      await dependencies.claim!(strapi, readJobRunnerConfig(environment).leaseMs, { signal, timeoutMs: workerCoordinationMs(config) });
      return { status: "idle" as const };
    } } } : {}),
  });
}
export const stopKeycloakSyncWorker = stopJobWorker;
