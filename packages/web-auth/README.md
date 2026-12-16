# @idambox/web-auth

Private, strict TypeScript authentication core configured independently by each consumer.

The existing `@idambox/web-auth/oidc` entry is server-only. It exports
`createOidcAuthOptions`, `accessTokenNeedsRefresh`, `REFRESH_TOKEN_ERROR`, the
refresh/session constants and `OidcConfiguration`, `OidcFactoryOptions` and
`OidcDisplayIdentity` types. The root entry re-exports only `createOidcAuthOptions`
and `REFRESH_TOKEN_ERROR` from it, and adds `createReturnToValidator`, the proxy
refresh helpers and the closed `OidcSessionError` type. Root imports also load the server-only authentication
module; keep them on the server and use a dynamic import where the consumer's
authentication initialization requires it. There is no separate return-path
subpath export in this task. The underlying return-path module accesses no
credentials or environment state.

## Consumer configuration

`createOidcAuthOptions` returns a lazy configuration function. Supply the
application slug, `readConfiguration`, sign-in/error routes, optional auth base
path and token HTTP transport. Configuration contains the auth URL, session
secret, client ID, client secret and issuer. The consumer owns validation and
environment variable names; configuration is read only when the returned
function runs. Inject a millisecond clock for deterministic refresh tests and
an optional identity adapter for display name/email. Domain identity and
development attestation remain in the application.

Sessions retain the existing eight-hour encrypted JWT lifetime and library-owned
cookie naming, security defaults, chunking and deletion. Refresh starts at
60 seconds before expiry, including equality. Refresh failure removes the
access token, refresh token and access-token expiry and exposes only
`RefreshTokenError`. The retained ID token supports server-side logout.
Browser sessions contain expiry, display name/email and optionally that closed
error. There is no global credential-bearing client or browser access-token API.

## Return paths

```ts
import { createReturnToValidator } from '@idambox/web-auth';

const validateReturn = createReturnToValidator({
  fallback: '/learning/home',
  allowedRoutes: ['/learning'],
  excludedRoutes: ['/learning/login', '/learning/error'],
});
```

Routes match complete path segments, including descendants. Validation resolves
dot segments and preserves serialized query/hash data. Protocol-relative paths,
foreign origins, controls and backslashes (including their encoded forms) fall
back. Restricted policies also check decoded path segments and refuse ambiguous
further encoding, foreign route prefixes and configured sign-in/error loops.
Each factory snapshots its route arrays. Missing, blank, unsafe or inconsistent
route configuration throws a fixed message containing no supplied values; the
fallback must be a canonical accepted path.

For exact existing CSRM behavior, inject `{ fallback: '/app', allowedRoutes:
['/'] }` with no exclusions. This deliberately retains every safe same-origin
path accepted by its current validator, including `/sign-in`, other route
prefixes and otherwise harmless percent encoding. Use a different explicit
fallback for callers that previously supplied one. Adding sign-in exclusions
or narrowing that route list would change CSRM behavior and is not part of
this extraction. These helpers do not authorize access; Strapi retains that
responsibility.

## Checks and integration

Export `pnpm_config_verify_deps_before_run=false`, then run:

```sh
pnpm --dir packages/web-auth test --maxWorkers=6
pnpm --dir packages/web-auth typecheck
pnpm --dir packages/web-auth lint
```

Package-local tests discover all `src/**/*.test.ts`, isolate the server-only
boundary and use injected transports without a live identity provider. They
cover two independent consumers, hostile returns, configuration refusal,
refresh margin/expiry equality and browser-safe sessions. Consumer integration
and proxy refresh belong to plan 02-05; the CSRM adapter, production build and
full runtime standing gate still require their separate evidence. No operational
enablement flags are changed here.
