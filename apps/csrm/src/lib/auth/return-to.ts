import { createReturnToValidator } from '@idambox/web-auth/return-to';

export function validatedReturnTo(returnTo: string | null | undefined, fallback = '/app'): string {
  return createReturnToValidator({ fallback, allowedRoutes: ['/'] })(returnTo);
}
