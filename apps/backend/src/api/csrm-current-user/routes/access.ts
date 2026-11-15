import type { Core } from "@strapi/strapi";

import { CSRM_CURRENT_USER_OPERATIONS } from "../operations";

/*
 * The signed-in IdamBox User's own effective access (docs/adr/0004). It is
 * granted to every Role, so the Requestor birthright is enough; the policy still
 * requires a resolved, active identity like every other CSRM operation.
 */
const config: Core.RouterConfig = {
  type: "content-api",
  routes: [
    {
      method: "GET",
      path: "/v1/me/access",
      handler: "api::csrm-current-user.access.get",
      config: {
        auth: { strategies: ["idambox-keycloak"] },
        policies: [
          { name: "global::idambox-app-enabled", config: { application: "requested" } },
          { name: "global::csrm-authorization", config: { operation: CSRM_CURRENT_USER_OPERATIONS.getAccess, application: "requested" } },
        ],
      },
    },
  ],
};

export default config;

/** One validated selection shared by the policies and handler for this request. */
export type AccessQueryContext = {
  state?: object;
  query?: unknown;
  querystring?: string;
  request?: { query?: unknown; querystring?: string };
};
const selections = new WeakMap<object, string>();
export function requestedAccessApplication(context: AccessQueryContext): string {
  const request = context.state ?? context;
  const cached = selections.get(request);
  if (cached !== undefined) return cached;
  const query = context.query !== undefined ? context.query : context.request?.query ?? {};
  const invalid = () => Object.assign(new Error("CSRM access query is invalid."), { status: 400, name: "BadRequestError", expose: true });
  if (typeof query !== "object" || query === null || Array.isArray(query)) throw invalid();
  const entries = Object.entries(query);
  if (entries.some(([key]) => key !== "application") || entries.length > 1) throw invalid();
  const raw = context.querystring ?? context.request?.querystring;
  if (raw !== undefined) {
    const params = new URLSearchParams(raw);
    if ([...params.keys()].some(key => key !== "application") || params.getAll("application").length > 1) throw invalid();
  }
  const application = entries.length === 0 ? "csrm" : entries[0][1];
  if (typeof application !== "string" || application.length > 32 || !/^[a-z][a-z0-9-]*$/.test(application)) throw invalid();
  selections.set(request, application);
  return application;
}
