/** Registered for its name only: identity resolution belongs to the route authentication strategy (keycloak/auth-strategy.ts). */
export default function csrmKeycloakIdentity() {
  return async (_context: unknown, next: () => Promise<unknown>): Promise<void> => { await next(); };
}
