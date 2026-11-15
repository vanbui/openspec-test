import { isCsrmAppEnabled } from '../csrm/config';

type PolicyContext = {
  forbidden?: (message: string) => unknown;
};

/*
 * Compatibility wrapper, equivalent to `global::idambox-app-enabled` with `{ application: "csrm" }`, keeping CSRM's
 * refusal message unchanged (docs/contract-gaps/lms-application-flags.md).
 */
export default (policyContext: PolicyContext) => {
  if (isCsrmAppEnabled()) {
    return true;
  }

  return policyContext.forbidden
    ? policyContext.forbidden('CSRM application behavior is disabled. Set IDAMBOX_APP_CSRM_ENABLED=true to enable CSRM routes.')
    : false;
};
