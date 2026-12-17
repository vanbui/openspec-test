import type { Core } from "@strapi/strapi";
import { isApplicationEnabled } from "../application-config";
import { createJobRegistry, type JobRegistry, type RegisteredJobHandler } from "./registry";

export type ProductionJobs = Readonly<{ registry: JobRegistry; eligible: boolean; laneEligible: (lane: string) => boolean }>;

const composed = new WeakMap<object, ProductionJobs>();

/** Failures close: a throwing eligibility check is ineligible, and never disables another handler. */
function handlerEligible(handler: RegisteredJobHandler, environment: Record<string, string | undefined>): boolean {
  try { return isApplicationEnabled(handler.application, environment) && handler.eligible() === true; }
  catch { return false; }
}

/**
 * One registry for every application's known handlers, built once per instance at startup. Every handler stays
 * registered while ineligible, so persisted work never becomes an unknown job type. The registry exposes no
 * enumeration, so eligibility is computed here from the exact handler list rather than discovered.
 */
export function composeProductionJobs(strapi: Core.Strapi, handlers: readonly RegisteredJobHandler[],
  environment: Record<string, string | undefined> = process.env): ProductionJobs {
  const jobs: ProductionJobs = Object.freeze({
    registry: createJobRegistry(handlers),
    // The shared worker's own work; a lane starts its workers by its own answer.
    eligible: handlers.some(handler => handler.lane === undefined && handlerEligible(handler, environment)),
    laneEligible: (lane) => handlers.some(handler => handler.lane === lane && handlerEligible(handler, environment)),
  });
  composed.set(strapi, jobs);
  return jobs;
}

/** The registry this instance's worker dispatches with, so request readiness and dispatch never disagree. */
export function productionJobsFor(strapi: Core.Strapi): ProductionJobs | undefined {
  return composed.get(strapi);
}
