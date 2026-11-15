import type { Core } from '@strapi/strapi';

import { APPLICATION_SLUGS } from '../platform/application-slugs';
import { admitEffectiveGrants, type GrantReader } from '../platform/effective-grants';
import { applyCsrmRecordScope } from './csrm-authorization';

type RecordScopeArguments = Parameters<typeof applyCsrmRecordScope>;

/*
 * CSRM record scope on its own (record 10), for a route that lists `global::idambox-function-api` with
 * `{ application: "csrm" }` before it. The grants come from the same request's admission (record 5 still reads the
 * account), and refusal sentences and `state.csrmAuthorization` are exactly the composite's.
 */
export default async (policyContext: RecordScopeArguments[0], config: RecordScopeArguments[1], { strapi }: { strapi: Core.Strapi }) => {
  const identity = policyContext.state.idamboxUser;
  const grants = identity
    ? await admitEffectiveGrants(strapi as unknown as GrantReader, identity, APPLICATION_SLUGS.CSRM, policyContext.state)
    : null;
  if (!grants) {
    policyContext.forbidden?.('CSRM FunctionAPI access is denied.');
    return false;
  }
  return applyCsrmRecordScope(policyContext, config, { strapi }, grants);
};
