/*
 * Canonical Application slugs (docs/contract-gaps/lms-application-slugs.md, record 8). These are Application row
 * slugs, never OIDC client ids: the `idambox-csrm` Keycloak client keeps its name.
 */
export const APPLICATION_SLUGS = Object.freeze({
  CSRM: "csrm",
  IAM: "iam",
  LMS: "lms",
} as const);

/** The persisted slugs before record 8, with the name each row must carry. Order: IAM first (01-05e). */
export const LEGACY_APPLICATION_SLUG_MAPPINGS = Object.freeze([
  Object.freeze({ name: "IdamBox IAM", legacy: "idambox-iam", canonical: APPLICATION_SLUGS.IAM }),
  Object.freeze({ name: "IdamBox CSRM", legacy: "idambox-csrm", canonical: APPLICATION_SLUGS.CSRM }),
  Object.freeze({ name: "IdamBox LMS", legacy: "idambox-lms", canonical: APPLICATION_SLUGS.LMS }),
] as const);

export type ApplicationSlugMapping = (typeof LEGACY_APPLICATION_SLUG_MAPPINGS)[number];
