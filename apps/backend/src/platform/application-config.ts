/*
 * Which IdamBox applications this backend serves (docs/contract-gaps/lms-application-flags.md, P1-16, P1-17).
 *
 * One parser for every application flag. `IDAMBOX_APP_<APP>_ENABLED` accepts exactly `true` or `false`; anything else
 * present stops the boot, so a typo never enables an application. CSRM and LMS default off. `iam` is known and always
 * enabled: it has no flag in Phase 1.
 *
 * `IDAMBOX_APP_CSRM_ENABLED` replaces the retired `csrmAppIsEnabled`. The old name is no longer read; if it is still
 * set, the boot stops naming the new variable, so an environment that only set the old name cannot silently turn
 * CSRM off.
 *
 * Flags gate behaviour (routes, seeds, workers, grant loading), never content-type registration (D-02).
 */

import { APPLICATION_SLUGS } from "./application-slugs";

export const KNOWN_APPLICATIONS = [APPLICATION_SLUGS.CSRM, APPLICATION_SLUGS.LMS, APPLICATION_SLUGS.IAM] as const;
export type ApplicationSlug = (typeof KNOWN_APPLICATIONS)[number];

export const CSRM_APP_ENABLED_VARIABLE = "IDAMBOX_APP_CSRM_ENABLED";
export const LMS_APP_ENABLED_VARIABLE = "IDAMBOX_APP_LMS_ENABLED";
/** Retired name of `IDAMBOX_APP_CSRM_ENABLED`; its presence is a configuration error. */
export const CSRM_RETIRED_VARIABLE = "csrmAppIsEnabled";

export class ApplicationConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApplicationConfigError";
  }
}

export type ApplicationEnablement = {
  enabled: Readonly<Record<ApplicationSlug, boolean>>;
  /** Variable names only, never their values. */
  warnings: readonly string[];
};

type Environment = Readonly<Record<string, string | undefined>>;

export function isKnownApplication(value: unknown): value is ApplicationSlug {
  return typeof value === "string" && (KNOWN_APPLICATIONS as readonly string[]).includes(value);
}

/** An explicit flag: absent is `undefined`; present must be exactly `true` or `false`. */
function readExplicitFlag(environment: Environment, variable: string): boolean | undefined {
  const value = environment[variable];
  if (value === undefined) return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new ApplicationConfigError(`${variable} must be exactly "true" or "false" when set.`);
}

export function readApplicationEnablement(environment: Environment = process.env): ApplicationEnablement {
  const warnings: string[] = [];
  if (environment[CSRM_RETIRED_VARIABLE] !== undefined) {
    throw new ApplicationConfigError(
      `${CSRM_RETIRED_VARIABLE} was renamed to ${CSRM_APP_ENABLED_VARIABLE}; set ${CSRM_APP_ENABLED_VARIABLE} to "true" or "false" and remove ${CSRM_RETIRED_VARIABLE}.`,
    );
  }
  const explicitCsrm = readExplicitFlag(environment, CSRM_APP_ENABLED_VARIABLE);
  const explicitLms = readExplicitFlag(environment, LMS_APP_ENABLED_VARIABLE);

  return {
    enabled: Object.freeze({
      csrm: explicitCsrm ?? false,
      lms: explicitLms ?? false,
      iam: true,
    }),
    warnings: Object.freeze(warnings),
  };
}

/** Unknown applications are never enabled. Reads the environment on every call, as the CSRM gate always has. */
export function isApplicationEnabled(application: unknown, environment: Environment = process.env): boolean {
  if (!isKnownApplication(application)) return false;
  return readApplicationEnablement(environment).enabled[application];
}

/**
 * Usable for grant loading: enabled here and its Application row is active (P1-18). The caller supplies the persisted
 * status; a missing row is `undefined` and is unusable.
 */
export function isApplicationUsable(
  application: unknown,
  persistedStatus: string | null | undefined,
  environment: Environment = process.env,
): boolean {
  return isApplicationEnabled(application, environment) && persistedStatus === "active";
}

export const APP_ENABLED_POLICY = "global::idambox-app-enabled";
export const FUNCTION_API_POLICY = "global::idambox-function-api";
/** Reserved for the platform access route, which checks the application its validated query selects (01-10). */
export const REQUESTED_APPLICATION = "requested";
const REQUESTED_APPLICATION_ROUTES = new Set(["GET /v1/me/access"]);

type RoutePolicy = string | { name?: string; config?: { application?: unknown } } | ((...args: never[]) => unknown);
type RouteDefinition = { method?: string; path?: string; config?: { policies?: readonly RoutePolicy[] } };

/**
 * Registration-time check of every `global::idambox-app-enabled` use: the config must name a known application, or
 * `requested` on the platform access route only. A bad config stops the boot instead of failing at request time.
 */
export function assertApplicationRoutePolicies(routes: Iterable<RouteDefinition>): void {
  for (const route of routes) {
    for (const policy of route.config?.policies ?? []) {
      if (typeof policy === "string") {
        if (policy === APP_ENABLED_POLICY || policy === FUNCTION_API_POLICY) {
          throw new ApplicationConfigError(`${route.method ?? "?"} ${route.path ?? "?"}: ${APP_ENABLED_POLICY} needs { application }.`);
        }
        continue;
      }
      if (typeof policy === "object" && policy !== null && policy.name === FUNCTION_API_POLICY) {
        const config = policy.config as { application?: unknown; operation?: unknown } | undefined;
        if (!isKnownApplication(config?.application) || typeof config?.operation !== "string" || !config.operation) {
          throw new ApplicationConfigError(`${(route.method ?? "").toUpperCase()} ${route.path ?? ""}: ${FUNCTION_API_POLICY} needs a known application and an operation.`);
        }
        continue;
      }
      if (typeof policy !== "object" || policy === null || policy.name !== APP_ENABLED_POLICY) continue;
      const application = policy.config?.application;
      const routeKey = `${(route.method ?? "").toUpperCase()} ${route.path ?? ""}`;
      if (application === REQUESTED_APPLICATION) {
        if (!REQUESTED_APPLICATION_ROUTES.has(routeKey)) {
          throw new ApplicationConfigError(`${routeKey}: application "${REQUESTED_APPLICATION}" is reserved for the platform access route.`);
        }
        continue;
      }
      if (!isKnownApplication(application)) {
        throw new ApplicationConfigError(`${routeKey}: ${APP_ENABLED_POLICY} names an unknown application.`);
      }
    }
  }
}

type RouterModule = { routes?: readonly RouteDefinition[] } | readonly RouteDefinition[];
type ApiModules = Record<string, { routes?: Record<string, RouterModule> }>;

/** Every route the content APIs declare, as loaded before `register()`. */
export function collectApiRoutes(apis: ApiModules | undefined): RouteDefinition[] {
  const routes: RouteDefinition[] = [];
  for (const api of Object.values(apis ?? {})) {
    for (const router of Object.values(api.routes ?? {})) {
      routes.push(...(Array.isArray(router) ? router : ((router as { routes?: readonly RouteDefinition[] }).routes ?? [])));
    }
  }
  return routes;
}
