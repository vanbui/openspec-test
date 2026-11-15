import type { Core } from "@strapi/strapi";

import type { AccessTokenVerifier, ApplicationAccessTokenVerifier } from "../keycloak/access-token-verifier";

type KeycloakIdentity = {
  accountStatus?: string;
  documentId: string;
};

type KeycloakIdentityContext = {
  get: (name: string) => string;
  state: Record<string, unknown>;
};

type KeycloakIdentityService = {
  findMany: (input: {
    filters: { externalSubject: { $eq: string }; accountStatus: { $eq: "active" } };
    limit: number;
  }) => Promise<KeycloakIdentity[]>;
};

type Middleware = (context: KeycloakIdentityContext, next: () => Promise<unknown>) => Promise<void>;

/*
 * A verified token's `sub` is matched to exactly one active IdamBox User by
 * `externalSubject` (ADR 0002 writes it back on provisioning). Anything else —
 * no bearer, a rejected token, an unknown subject, an inactive account or a
 * failed lookup — leaves `idamboxUser` unset, so csrm-authorization answers the
 * same 403 it gives an absent identity today. The reason is logged by name only,
 * never with the token.
 */
export function createKeycloakIdentityMiddleware(strapi: Core.Strapi, verify: AccessTokenVerifier | ApplicationAccessTokenVerifier): Middleware {
  return async (context, next) => {
    delete context.state.idamboxUser;
    delete context.state.idamboxClient;
    const authorization = context.get("authorization");
    const token = /^Bearer ([A-Za-z0-9._~+\/-]+=*)$/i.exec(authorization)?.[1];

    if (token) {
      try {
        const verified = await verify(token);
        const subject = typeof verified === "string" ? verified : verified.subject;
        const identityService = strapi.documents(
          "api::idambox-user.idambox-user",
        ) as unknown as KeycloakIdentityService;
        // ADR 0004: the subject must match exactly one active IdamBox User; an ambiguous match binds nobody.
        const identities = await identityService.findMany({
          filters: { externalSubject: { $eq: subject }, accountStatus: { $eq: "active" } },
          limit: 2,
        });

        const [identity] = identities;
        if (identities.length === 1 && identity?.accountStatus === "active") {
          context.state.idamboxUser = { documentId: identity.documentId };
          // Only a token bound to its issuing client names an application; a bare subject binds
          // none, so the route strategy refuses it rather than assuming one.
          if (typeof verified !== "string") {
            context.state.idamboxClient = { clientId: verified.clientId, application: verified.application };
          }
        }
      } catch (error) {
        const name = error instanceof Error ? error.name : "UnknownError";
        strapi.log.warn(`CSRM Keycloak identity failed closed (${name}).`);
      }
    }

    await next();
  };
}

/** Identity resolution belongs to the route authentication strategy, after global middleware. */
export default function csrmKeycloakIdentity(_config: unknown, _host: { strapi: Core.Strapi }): Middleware {
  return async (_context, next) => { await next(); };
}
