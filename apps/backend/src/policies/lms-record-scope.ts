import type { Core } from '@strapi/strapi';
import { validateLmsInput } from '../lms/http/schemas';

import { admittedFunctionApiGrants, type GateState } from '../platform/function-api-gate';
import type { RoleGrant } from '../platform/effective-grants';
import { resolveLmsMembership, strapiScopeReader } from '../lms/scope/membership';
import { lmsOperationDescriptor, type LmsOperationDescriptor } from '../lms/scope/operations';
import { decideLmsScope, type LmsBranch } from '../lms/scope/predicates';
import type { LmsProjectionDecision } from '../lms/scope/projection';

type PolicyContext = {
  state: GateState & { [decisionSlot]?: LmsScopeDecision }; params?: Record<string, unknown>; request?: { body?: unknown };
  forbidden?: (message: string) => unknown;
};
export type LmsScopeDecision = {
  operation: string; resource: LmsOperationDescriptor['resource']; branches: LmsBranch[]; params: Readonly<Record<string, string>>;
  /** The server collection filter, composed with any caller filter by the controller before pagination. */
  filter?: Readonly<Record<string, unknown>>;
  /** The projector and decision the controller must apply to every record it returns (record 03-14); null for self and aggregates. */
  projection: { resource: string; decision: LmsProjectionDecision } | null;
};

// The response projector of each scope resource; access and progress responses are computed, not records.
const PROJECTION_RESOURCES: Readonly<Record<LmsOperationDescriptor['resource'] | 'module' | 'class-recording' | 'homework-video', string | null>> = Object.freeze({
  membership: null, access: null, progress: null, 'learner-profile': 'learner-profile', class: 'class', announcement: 'announcement', material: 'material', file: 'file',
  'writing-homework': 'writing-homework', 'writing-submission': 'writing-submission', 'online-test': 'online-test', attempt: 'online-test-attempt',
  'question-set': 'question-set', 'practice-attempt': 'question-attempt', job: 'job',
  module: 'module', 'class-recording': 'class-recording', 'homework-video': 'homework-video',
  // lms-phase-19-timetable-attendance: computed responses; each service picks its fields explicitly.
  session: null, attendance: null,
  // lms-phase-20-families-consent: computed responses through the child's own projections.
  child: null, enrolment: null, placement: null, "import-preview": null, export: null, "event-log": null,
});

const DENIED = 'LMS record access is denied.';
// The framework's documentId form; numeric ids and anything else never reach a predicate.
const DOCUMENT_ID = /^[a-z0-9]{24}$/;
const HISTORY_OPERATION = 'GET:/api/v1/lms/admin/people/{personId}/history';
const historyNotFound = (): never => { throw Object.assign(new Error('LMS record was not found.'), { status: 404, name: 'NotFoundError', expose: true }); };
// Module-private: request input cannot reach a symbol-keyed slot.
const decisionSlot: unique symbol = Symbol('idambox.lmsScopeDecision');

const holds = (roles: RoleGrant[], operation: string) =>
  roles.some((role) => role.functions?.some((fn) => fn.functionApis?.some((api) => api.url === operation)));
/** An explicit LMS Role of this name holds the operation (lms-phase-20-families-consent item 6: branches are bound to Roles). */
const roleHolds = (roles: RoleGrant[], name: string, operation: string) => holds(roles.filter((role) => role.name === name), operation);

/** The scope decision this policy stored for the current request, for the future controller. */
export function lmsScopeDecision(state: PolicyContext['state']): LmsScopeDecision | null {
  return state[decisionSlot] ?? null;
}

/**
 * `global::lms-record-scope` with `{ operation }` (record 03-13), listed after `global::idambox-function-api` with
 * `{ application: "lms", operation }`. It reuses only that admission, takes the Student branch from the birthright,
 * the Tutor branch from the explicit Tutor Role and the Parent branch from the explicit Parent Role, and admits when
 * any applicable branch's rule holds.
 */
export default async (policyContext: PolicyContext, config: { operation?: unknown } | undefined, { strapi }: { strapi: Core.Strapi }) => {
  const deny = () => (policyContext.forbidden ? policyContext.forbidden(DENIED) : false);
  delete policyContext.state[decisionSlot];
  const operation = config?.operation;
  if (typeof operation !== 'string') return deny();
  const grants = admittedFunctionApiGrants(policyContext.state, 'lms', operation);
  const descriptor = lmsOperationDescriptor(operation);
  const identity = policyContext.state.idamboxUser as { documentId?: unknown } | undefined;
  if (!grants || grants.registeredSourceService || !descriptor || typeof identity?.documentId !== 'string') return deny();

  // The additive detail contract reports malformed documentIds before record lookup.
  if (operation === 'GET:/api/v1/lms/online_tests/{testId}') {
    validateLmsInput('lms/get-online-test', { params: { testId: policyContext.params?.testId } });
  }
  const params: Record<string, string> = {};
  for (const name of descriptor.params) {
    const value = policyContext.params?.[name];
    if (typeof value !== 'string' || !DOCUMENT_ID.test(value)) {
      // Grant negatives retain their ordinary refusal; admitted administrative targets have uniform 404 semantics.
      if ((operation === HISTORY_OPERATION || !!descriptor.admin) && roleHolds(grants.explicitRoles.filter(role => role.birthright === false), 'LMS Administrator', operation)) return historyNotFound();
      return deny();
    }
    params[name] = value;
  }
  const applicable: LmsBranch[] = [];
  if (descriptor.student && holds(grants.requestorRoles, operation)) applicable.push('student');
  if (descriptor.tutor && roleHolds(grants.explicitRoles, 'Tutor', operation)) applicable.push('tutor');
  if (descriptor.parent && roleHolds(grants.explicitRoles, 'Parent', operation)) applicable.push('parent');
  if (descriptor.admin && holds(grants.explicitRoles.filter(role => role.name === 'LMS Administrator' && role.birthright === false), operation)) applicable.push('admin');
  if (!applicable.length) return deny();

  // The body is read as data only (Strapi's { data } envelope); rules never take an owner, class or student from it.
  const raw = policyContext.request?.body as { data?: unknown } | undefined;
  const body = raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data as Record<string, unknown> : null;
  const membership = await resolveLmsMembership(strapi, { documentId: identity.documentId }, { children: applicable.includes('parent'), adminOnly: applicable.length === 1 && applicable[0] === 'admin' }).catch(error => {
    if (descriptor.resource !== 'membership') throw error;
    throw Object.assign(new Error('LMS membership is unavailable.'), { status: 503, name: 'ServiceUnavailableError', expose: true });
  });
  const outcome = await decideLmsScope(descriptor, applicable, { operation, membership, params, body, now: new Date(), reader: strapiScopeReader(strapi) });
  if (!outcome?.branches.length) {
    if ((operation === HISTORY_OPERATION || !!descriptor.admin) && applicable.includes('admin')) return historyNotFound();
    return deny();
  }
  const projector = outcome.branches.includes('admin') ? null : PROJECTION_RESOURCES[descriptor.resource];
  const projection = projector ? Object.freeze({ resource: projector,
    decision: Object.freeze({ branches: Object.freeze([...outcome.branches]), callerDocumentId: identity.documentId }) }) : null;
  policyContext.state[decisionSlot] = Object.freeze({ operation, resource: descriptor.resource, branches: outcome.branches, params: Object.freeze(params),
    ...(outcome.filter ? { filter: Object.freeze(outcome.filter) } : {}), projection });
  return true;
};
