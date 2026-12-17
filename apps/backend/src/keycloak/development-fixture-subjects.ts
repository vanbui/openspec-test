import { isKeycloakProvisioningEnabled } from "./config";
import { developmentIdentityEnabled } from "../platform/development-identity-enabled";

/*
 * The fixed Keycloak user ids that docker/keycloak/import/idambox-realm.json gives
 * the local fixture people (Jane, Bob, Riley and Morgan for CSRM, four LMS people for D-27, five Phase 20 personas and two Phase 21 Administrators), so a local Keycloak sign-in resolves to the
 * seeded IdamBox User through externalSubject (docs/adr/0004). The two files
 * must change together.
 *
 * Only the local development seed writes them, and never while provisioning is
 * on: provisioning owns externalSubject then, and writes back the id Keycloak
 * actually assigned (ADR 0002).
 */
export const DEVELOPMENT_FIXTURE_SUBJECTS = Object.freeze({
  "jane.doe@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e01",
  "bob.doe@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e02",
  "riley.chen@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e03",
  "morgan.lee@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e04",
  "avery.quinn@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e05",
  "lms.student.one@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e11",
  "lms.student.two@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e12",
  "lms.tutor@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e13",
  "lms.tutor.analyst@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e14",
  // lms-phase-20-personas (decision 8, option A).
  "lms.student.year2@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e15",
  "lms.student.year11@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e16",
  "lms.tutor.two@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e17",
  "lms.parent@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e18",
  "lms.student.new@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e19",
  // lms Phase 21 (21-07): the two development Administrators.
  "lms.admin.one@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e1a",
  "lms.admin.two@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e1b",
} as const);

export function developmentFixtureSubject(email: keyof typeof DEVELOPMENT_FIXTURE_SUBJECTS): { externalSubject?: string } {
  if (!developmentIdentityEnabled() || isKeycloakProvisioningEnabled()) return {};
  return { externalSubject: DEVELOPMENT_FIXTURE_SUBJECTS[email] };
}
