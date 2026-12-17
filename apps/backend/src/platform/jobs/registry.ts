import { isKnownApplication, type ApplicationSlug } from "../application-config";
import { JOB_PAYLOAD_VERSION, parseJobPayload } from "./payload";
import type { JobClaimScope, StoredJob } from "./store";

export type JobHandlerContext = Readonly<{
  job: Readonly<StoredJob>;
  /** Aborted at the deadline, and when this process stops. */
  signal: AbortSignal;
  deadline: number;
  /** Aborted only when this process stops: the job keeps its lease and runs again elsewhere. */
  shutdown?: AbortSignal;
}>;
export type JobHandler<T> = Readonly<{
  application: ApplicationSlug;
  type: string;
  payloadVersion: number;
  schema: { parse: (payload: unknown) => T };
  attemptMs: number;
  /** The lane whose workers claim this type. A type without one runs on the instance's shared worker. */
  lane?: string;
  eligible: () => boolean;
  /** At-least-once: remote effects must be idempotent and obey signal/deadline before every step. */
  handle: (payload: T, context: JobHandlerContext) => Promise<void>;
}>;
export type RegisteredJobHandler = Readonly<{
  application: ApplicationSlug; type: string; payloadVersion: number; attemptMs: number; lane?: string;
  eligible: () => boolean;
  prepare: (payload: unknown, version: number) => (context: JobHandlerContext) => Promise<void>;
}>;

/** Erase the payload type only after binding its schema to its typed handler. */
export function defineJobHandler<T>(definition: JobHandler<T>): RegisteredJobHandler {
  if (!isKnownApplication(definition.application) || typeof definition.type !== "string" || !definition.type.length
    || definition.type.length > 120 || definition.payloadVersion !== JOB_PAYLOAD_VERSION
    || !Number.isSafeInteger(definition.attemptMs) || definition.attemptMs < 100 || definition.attemptMs > 300000
    || (definition.lane !== undefined && !/^[a-z][a-z-]{0,31}$/.test(definition.lane))
    || typeof definition.schema?.parse !== "function" || typeof definition.eligible !== "function"
    || typeof definition.handle !== "function") throw new Error("JOB_REGISTRY_INVALID");
  const { application, type, payloadVersion, attemptMs, lane, eligible, handle } = definition;
  const parse = definition.schema.parse.bind(definition.schema);
  return Object.freeze({ application, type, payloadVersion, attemptMs, eligible, ...(lane === undefined ? {} : { lane }),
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
  const laneTypes = (lane: string) => [...entries.values()].filter((handler) => handler.lane === lane).map((handler) => handler.type);
  return Object.freeze({ size: entries.size,
    /** What a lane's workers claim. Without a lane: every type no lane owns, unknown types included. */
    claims: (lane?: string): JobClaimScope => lane === undefined
      ? { except: [...entries.values()].filter((handler) => handler.lane !== undefined).map((handler) => handler.type) }
      : { only: laneTypes(lane) },
    resolve: (application: ApplicationSlug, type: string): RegisteredJobHandler | undefined => {
      const handler = entries.get(type);
      return handler?.application === application ? handler : undefined;
    },
  });
}
export type JobRegistry = ReturnType<typeof createJobRegistry>;

// Identity registration moves with its storage and dispatch authority in the subsequent plan.
export const productionJobRegistry = createJobRegistry();
