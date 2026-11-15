const returnToBase = new URL('http://return-to.invalid');
/** A control character or a backslash, literal or percent-encoded. */
const unsafeCharacter = /[\u0000-\u001F\u007F\\]|%(?:[01][0-9A-F]|7F|5C)/i;
/** A second slash or backslash straight after the first. */
const protocolRelative = /^\/(?:[/\\]|%2F|%5C)/i;

export interface ReturnToConfiguration {
  readonly fallback: string;
  /** Path prefixes matched at segment boundaries; '/' preserves unrestricted same-origin returns. */
  readonly allowedRoutes: readonly string[];
  /** Optional sign-in/error route prefixes that must never be return destinations. */
  readonly excludedRoutes?: readonly string[];
}

function parsedReturnTo(value: unknown): URL | undefined {
  if (typeof value !== 'string' || !value.startsWith('/')) return;
  if (protocolRelative.test(value) || unsafeCharacter.test(value)) return;
  try {
    const parsed = new URL(value, returnToBase);
    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    // URL parsing resolves dot segments, which can produce a second leading slash.
    if (parsed.origin === returnToBase.origin && !protocolRelative.test(path)) return parsed;
  } catch {
    return;
  }
}

function matchesRoute(path: string, route: string): boolean {
  return route === '/' || path === route || path.startsWith(`${route}/`);
}

/** Creates an isolated consumer policy without reading environment or identity state. */
export function createReturnToValidator(configuration: ReturnToConfiguration) {
  const invalidConfiguration = () => new Error('Invalid return path configuration.');
  if (!configuration || typeof configuration !== 'object') throw invalidConfiguration();
  const { fallback, allowedRoutes, excludedRoutes = [] } = configuration;
  const isRoute = (route: unknown): route is string => {
    const parsed = parsedReturnTo(route);
    return typeof route === 'string' && parsed?.pathname === route
      && !/[?#%\s]/.test(route) && (route === '/' || !route.endsWith('/'));
  };
  if (!Array.isArray(allowedRoutes) || allowedRoutes.length === 0
    || !allowedRoutes.every(isRoute) || !Array.isArray(excludedRoutes)
    || !excludedRoutes.every(isRoute)) throw invalidConfiguration();

  // Snapshot arrays so a consumer cannot later mutate another request's policy.
  const allowed = [...allowedRoutes];
  const excluded = [...excludedRoutes];
  const unrestricted = allowed.includes('/') && excluded.length === 0;
  function accepts(parsed: URL): boolean {
    if (unrestricted) return true;
    let path: string;
    try {
      path = decodeURIComponent(parsed.pathname);
    } catch {
      return false;
    }
    // Restricted routes reject ambiguous further decoding as well as encoded route bypasses.
    if (/[?#%]/.test(path)) return false;
    const decoded = parsedReturnTo(path);
    if (!decoded) return false;
    path = decoded.pathname;
    return allowed.some((route) => matchesRoute(path, route))
      && !excluded.some((route) => matchesRoute(path, route));
  }
  const parsedFallback = parsedReturnTo(fallback);
  if (!parsedFallback || !accepts(parsedFallback)
    || `${parsedFallback.pathname}${parsedFallback.search}${parsedFallback.hash}` !== fallback) {
    throw invalidConfiguration();
  }

  return (returnTo: string | null | undefined): string => {
    const parsed = parsedReturnTo(returnTo);
    return parsed && accepts(parsed) ? `${parsed.pathname}${parsed.search}${parsed.hash}` : fallback;
  };
}
