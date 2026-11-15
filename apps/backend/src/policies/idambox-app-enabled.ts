import { requestedAccessApplication, type AccessQueryContext } from "../api/csrm-current-user/routes/access";
import { EXAM_OPERATIONS } from "./lms-exam-token";
import { examFailure } from "../lms/exam/token-service";
import { isApplicationEnabled, isKnownApplication, REQUESTED_APPLICATION } from '../platform/application-config';

type PolicyContext = AccessQueryContext & {
  forbidden?: (message: string) => unknown;
};

type PolicyConfig = { application?: unknown } | undefined;

/*
 * The generic application gate (docs/contract-gaps/lms-application-flags.md): `{ application }` names the route's
 * application. Registration already refused unknown names (assertApplicationRoutePolicies); this still fails closed.
 * `requested` is reserved at registration for the access route and uses its validated selection.
 */
export default (policyContext: PolicyContext, config: PolicyConfig) => {
  const requested = config?.application === REQUESTED_APPLICATION;
  // A requested selection needs a real route request; a bare policy invocation cannot select an application.
  if (requested && !policyContext.request) {
    policyContext.forbidden?.("CSRM FunctionAPI access is denied.");
    return false;
  }
  const application = requested ? requestedAccessApplication(policyContext) : config?.application;
  let enabled = false;
  try {
    enabled = application !== REQUESTED_APPLICATION && isKnownApplication(application) && isApplicationEnabled(application);
  } catch {
    enabled = false;
  }
  if (enabled) {
    return true;
  }
  const request = policyContext.request as { method?: string; path?: string } | undefined;
  if (application === "lms" && EXAM_OPERATIONS[`${request?.method}:${request?.path}`]) return examFailure(404);

  if (requested) {
    throw Object.assign(new Error("CSRM FunctionAPI access is denied."), { status: 403, name: "ForbiddenError", expose: true });
  }
  const name = isKnownApplication(application) ? application.toUpperCase() : 'This';
  return policyContext.forbidden
    ? policyContext.forbidden(`${name} application behavior is disabled.`)
    : false;
};
