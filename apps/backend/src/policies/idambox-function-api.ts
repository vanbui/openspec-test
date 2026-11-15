import type { Core } from '@strapi/strapi';

import type { GrantReader } from '../platform/effective-grants';
import { evaluateFunctionApiGate, type GateConfig, type GateState } from '../platform/function-api-gate';

type PolicyContext = { state: GateState; forbidden?: (message: string) => unknown };

/*
 * The generic grant gate for a non-CSRM route (record 10): `{ application, operation }`, fixed in the route config;
 * no query or header chooses the application. Unknown applications are refused at registration
 * (assertApplicationRoutePolicies) and here. The shared evaluator also refuses a verified client bound to another
 * application, independently of the grants held by that user (record 7).
 */
export default async (policyContext: PolicyContext, config: GateConfig, { strapi }: { strapi: Core.Strapi }) => {
  const outcome = await evaluateFunctionApiGate(strapi as unknown as GrantReader, policyContext.state, config ?? {});
  if (outcome.ok) return true;
  return policyContext.forbidden ? policyContext.forbidden(outcome.message) : false;
};
