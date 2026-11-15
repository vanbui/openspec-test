import { isKnownApplication, type ApplicationSlug } from "../application-config";
import { readKeycloakSyncConfig } from "../../iam/keycloak-sync/config";
import { JOB_PAYLOAD_VERSION, parseJobPayload } from "./payload";
import type { StoredJob } from "./store";

export type JobHandlerContext = Readonly<{ job: Readonly<StoredJob>; signal: AbortSignal; deadline: number }>;
export type JobHandler<T> = Readonly<{
  application: ApplicationSlug;
  type: string;
  payloadVersion: number;
  schema: { parse: (payload: unknown) => T };
  attemptMs: number;
  eligible: () => boolean;
  /** At-least-once: remote effects must be idempotent and obey signal/deadline before every step. */
  handle: (payload: T, context: JobHandlerContext) => Promise<void>;
}>;
export type RegisteredJobHandler = Readonly<{
  application: ApplicationSlug; type: string; payloadVersion: number; attemptMs: number;
  eligible: () => boolean;
  prepare: (payload: unknown, version: number) => (context: JobHandlerContext) => Promise<void>;
}>;

/** Erase the payload type only after binding its schema to its typed handler. */
export function defineJobHandler<T>(definition: JobHandler<T>): RegisteredJobHandler {
  if (!isKnownApplication(definition.application) || typeof definition.type !== "string" || !definition.type.length
    || definition.type.length > 120 || definition.payloadVersion !== JOB_PAYLOAD_VERSION
    || !Number.isSafeInteger(definition.attemptMs) || definition.attemptMs < 100 || definition.attemptMs > 300000
    || typeof definition.schema?.parse !== "function" || typeof definition.eligible !== "function"
    || typeof definition.handle !== "function") throw new Error("JOB_REGISTRY_INVALID");
  const { application, type, payloadVersion, attemptMs, eligible, handle } = definition;
  const parse = definition.schema.parse.bind(definition.schema);
  return Object.freeze({ application, type, payloadVersion, attemptMs, eligible,
    prepare: (payload: unknown, version: number) => {
      if (version !== payloadVersion) throw new Error("JOB_PAYLOAD_VERSION_UNSUPPORTED");
      const parsed = parseJobPayload(payload, version, parse);
      return (context: JobHandlerContext) => handle(parsed, context);
    },
  });
}

export function createJobRegistry(handlers: readonly RegisteredJobHandler[] = []) {
  const entries = new Map<string, RegisteredJobHandler>();
  for (const handler of handlers) {
    if (!Object.isFrozen(handler) || !isKnownApplication(handler.application) || entries.has(handler.type)) {
      throw new Error("JOB_REGISTRY_INVALID");
    }
    entries.set(handler.type, handler);
  }
  return Object.freeze({ size: entries.size,
    resolve: (application: ApplicationSlug, type: string): RegisteredJobHandler | undefined => {
      const handler = entries.get(type);
      return handler?.application === application ? handler : undefined;
    },
  });
}
export type JobRegistry = ReturnType<typeof createJobRegistry>;

/** Shared identity work uses IAM's existing provisioning configuration, independently of application flags. */
export function keycloakJobEligible(environment: Record<string, string | undefined> = process.env): boolean {
  return readKeycloakSyncConfig(environment) !== null;
}

// Identity registration moves with its storage and dispatch authority in the subsequent plan.
export const productionJobRegistry = createJobRegistry();
