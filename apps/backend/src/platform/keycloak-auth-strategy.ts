import type { Core } from '@strapi/strapi';
import { createApplicationAccessTokenVerifier, type ApplicationAccessTokenVerifier } from '../keycloak/access-token-verifier';
import { readKeycloakTokenVerificationConfig } from '../keycloak/token-verification-config';
import { createKeycloakIdentityMiddleware } from '../middlewares/csrm-keycloak-identity';
import csrmDevelopmentIdentity, { presentsDevelopmentIdentity } from '../middlewares/csrm-development-identity';
import { denialMessage } from './function-api-gate';

type RoutePolicy = string | { name?: unknown; config?: { application?: unknown } };
export type IdentityContext = {
  get: (name: string) => string;
  state: Record<string, unknown> & { route?: { config?: { policies?: RoutePolicy[] } } };
};

/** The application a route's policies name; routes that name none, or `requested`, are CSRM's. */
function routeApplication(context: IdentityContext): string {
  for (const policy of context.state.route?.config?.policies ?? []) {
    const application = typeof policy === 'object' ? policy.config?.application : undefined;
    if (application === 'lms') return application;
  }
  return 'csrm';
}

function forbidden(context: IdentityContext): Error {
  return Object.assign(new Error(denialMessage(routeApplication(context))), { status: 403, name: 'ForbiddenError', expose: true });
}

/**
 * The route owns authentication; neither upstream state nor application hints are credentials.
 * No credential is unauthenticated (401). Any presented credential that does not resolve to one
 * active, application-bound IdamBox User is refused here with the policies' own 403, which says
 * nothing about why (docs/adr/0004), so no route depends on its policies to catch it.
 */
export function createKeycloakAuthStrategy(strapi: Core.Strapi, verify?: ApplicationAccessTokenVerifier) {
  const resolve = verify ? createKeycloakIdentityMiddleware(strapi, verify) : undefined;
  const development = csrmDevelopmentIdentity(undefined, { strapi });
  return {
    name: 'idambox-keycloak',
    async authenticate(context: IdentityContext) {
      delete context.state.idamboxUser;
      delete context.state.idamboxClient;
      if (context.get('authorization')) {
        if (resolve) await resolve(context, async () => undefined);
      } else if (presentsDevelopmentIdentity(context)) {
        // Re-resolve the guarded bridge; never trust a pre-set identity from another middleware.
        await development(context, async () => undefined);
      } else {
        return { authenticated: false };
      }
      if (!context.state.idamboxUser || !context.state.idamboxClient) throw forbidden(context);
      return { authenticated: true, credentials: {
        idamboxUser: context.state.idamboxUser, idamboxClient: context.state.idamboxClient,
      } };
    },
  };
}

export function registerKeycloakAuthStrategy(strapi: Core.Strapi) {
  const config = readKeycloakTokenVerificationConfig(process.env, message => strapi.log.warn(message));
  strapi.get('auth').register('content-api', createKeycloakAuthStrategy(strapi,
    config ? createApplicationAccessTokenVerifier(config) : undefined));
}
