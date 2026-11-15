import { isApplicationEnabled } from "../platform/application-config";

/** `IDAMBOX_APP_CSRM_ENABLED=true`; a malformed flag or the retired `csrmAppIsEnabled` reads as off (application-config.ts). */
export function isCsrmAppEnabled() {
  try {
    return isApplicationEnabled("csrm");
  } catch {
    return false;
  }
}
