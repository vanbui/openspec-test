import type { Core } from "@strapi/strapi";

import { isKeycloakTokenVerificationEnabled } from "../keycloak/token-verification-config";
import { APPLICATION_SLUGS } from "../platform/application-slugs";
import { developmentIdentityEnabled } from "../utils/development-identity-enabled";

type DevelopmentIdentity = {
  accountStatus?: string;
  documentId: string;
};

type DevelopmentIdentityContext = {
  get: (name: string) => string;
  state: Record<string, unknown>;
};

type DevelopmentIdentityService = {
  findMany: (input: {
    filters: { email: { $eq: string } };
    limit: number;
  }) => Promise<DevelopmentIdentity[]>;
};

/*
 * One development header per application web (docs/contract-gaps/lms-development-bridge.md). The header a caller
 * presents stands in for the Keycloak client its token would name: the server maps it to that application, so a
 * CSRM bridge caller is still refused on LMS routes and the reverse (P1-22).
 */
const DEVELOPMENT_IDENTITY_HEADERS = [
  ["x-csrm-dev-identity", APPLICATION_SLUGS.CSRM],
  ["x-lms-dev-identity", APPLICATION_SLUGS.LMS],
] as const;

/** True when the request carries any development identity header, whether or not the bridge will accept it. */
export function presentsDevelopmentIdentity(context: Pick<DevelopmentIdentityContext, "get">): boolean {
  return DEVELOPMENT_IDENTITY_HEADERS.some(([header]) => Boolean(context.get(header)));
}

/*
 * The development headers and Keycloak token verification never both resolve an
 * identity (docs/adr/0004): with IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true the
 * headers are ignored, whatever CSRM_DEV_IDENTITY says.
 */
export default function csrmDevelopmentIdentity(
  _config: unknown,
  { strapi }: { strapi: Core.Strapi },
) {
  return async (
    context: DevelopmentIdentityContext,
    next: () => Promise<unknown>,
  ): Promise<void> => {
    if (developmentIdentityEnabled() && !isKeycloakTokenVerificationEnabled()) {
      const presented = DEVELOPMENT_IDENTITY_HEADERS
        .map(([header, application]) => ({ email: context.get(header), application }))
        .filter(({ email }) => Boolean(email));

      // Two headers name two applications: ambiguous, so neither binds.
      if (presented.length === 1) {
        const [{ email, application }] = presented;
        try {
          const identityService = strapi.documents(
            "api::idambox-user.idambox-user",
          ) as unknown as DevelopmentIdentityService;
          const [identity] = await identityService.findMany({
            filters: { email: { $eq: email } },
            limit: 1,
          });

          if (identity?.accountStatus === "active") {
            context.state.idamboxUser = { documentId: identity.documentId };
            context.state.idamboxClient = { clientId: null, application };
          }
        } catch {
          strapi.log.warn("CSRM development identity lookup failed closed.");
        }
      }
    }

    await next();
  };
}
