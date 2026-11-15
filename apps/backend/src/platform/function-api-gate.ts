import { APPLICATION_SLUGS } from "./application-slugs";
import { isKnownApplication } from "./application-config";
import { admitEffectiveGrants, type EffectiveGrants, type GrantReader, type IdamBoxIdentity, type RoleGrant } from "./effective-grants";

/*
 * The generic grant gate (ADR 0007, P1-21, record 10): `global::idambox-function-api` with `{ application, operation }`,
 * and the first layer of the CSRM composite. The caller is resolved, bound to the route's application, admitted
 * (record 5's account check on every call) and holds the operation through a Role of that application.
 *
 * Client binding (P1-22): `state.idamboxClient.application` names the application the verified client belongs to; a
 * different application is refused. Until 01-09 binds Keycloak tokens, a request without a binding is accepted for
 * `csrm` only, where every existing identity path lands; any other application requires the binding.
 */

export type ClientBinding = { clientId: string | null; application: string };
// Symbol-keyed server state cannot be supplied through parsed request input.
const admittedGrantSlot: unique symbol = Symbol("idambox.admittedFunctionApiGrants");
type AdmittedGrant = {
  application: string; operation: string; documentId: string; bindingApplication: string | undefined;
  grants: EffectiveGrants;
};
export type GateState = {
  idamboxUser?: unknown; idamboxClient?: ClientBinding; [admittedGrantSlot]?: AdmittedGrant;
};

/** Reuse only the policy admission for this identity, application, operation and client binding. */
export function admittedFunctionApiGrants(state: GateState, application: string, operation: string): EffectiveGrants | null {
  const admitted = state[admittedGrantSlot];
  if (!admitted || !isIdentity(state.idamboxUser) || admitted.documentId !== state.idamboxUser.documentId
    || admitted.application !== application || admitted.operation !== operation
    || admitted.bindingApplication !== state.idamboxClient?.application) return null;
  return admitted.grants;
}
export type GateConfig = { application?: unknown; operation?: unknown };
export type GateOutcome = { ok: true; grants: EffectiveGrants } | { ok: false; message: string };

function holds(roles: RoleGrant[], operation: string): boolean {
  return roles.some((role) => role.functions?.some((fn) => fn.functionApis?.some((api) => api.url === operation)));
}

function isIdentity(value: unknown): value is IdamBoxIdentity {
  return typeof value === "object" && value !== null && typeof (value as { documentId?: unknown }).documentId === "string";
}

export function denialMessage(application: unknown): string {
  return `${isKnownApplication(application) ? application.toUpperCase() : "IdamBox"} FunctionAPI access is denied.`;
}

export async function evaluateFunctionApiGate(strapi: GrantReader, state: GateState, config: GateConfig): Promise<GateOutcome> {
  delete state[admittedGrantSlot];
  const { application, operation } = config;
  const refused: GateOutcome = { ok: false, message: denialMessage(application) };
  if (!isKnownApplication(application) || typeof operation !== "string" || !operation || !isIdentity(state.idamboxUser)) return refused;
  const binding = state.idamboxClient;
  if (binding ? binding.application !== application : application !== APPLICATION_SLUGS.CSRM) return refused;
  const grants = await admitEffectiveGrants(strapi, state.idamboxUser, application, state);
  // A registered source service acts only through IAM's own SCIM boundary, never a FunctionAPI route.
  if (!grants || grants.registeredSourceService) return refused;
  if (!holds([...grants.explicitRoles, ...grants.requestorRoles], operation)) return refused;
  state[admittedGrantSlot] = {
    application, operation, documentId: state.idamboxUser.documentId, bindingApplication: binding?.application, grants,
  };
  return { ok: true, grants };
}
