# Phase 2: Shared platform packages and the job runner — Pattern Map

Mapped: 2026-10-22. Inputs: `02-CONTEXT.md` and `02-RESEARCH.md` in this phase directory. Paths below are existing tracked source unless explicitly marked proposed. Source mail reference was also verified tracked in `$LMS_SOURCE`; it remains read-only. Proposed directories describe ownership, not approved persistent contracts.

## File Classification

| New/modified file or bounded family | Role | Data flow | Closest analog | Match |
|---|---|---|---|---|
| `pnpm-workspace.yaml`, proposed package manifests/configs | config | transform | `pnpm-workspace.yaml`, `apps/csrm/tsconfig.json` | role |
| `packages/web-auth/src/*`, existing CSRM auth adapters | service/provider | request-response | `apps/csrm/src/lib/auth/oidc-auth-options.ts` | exact extraction |
| `packages/strapi-client/src/*`, CSRM transport adapter | service | request-response | `apps/csrm/src/lib/api/transport/server-client.ts` | exact extraction |
| `packages/design-tokens/*`, CSRM CSS/layout integration | config | transform | `apps/csrm/app/globals.css` | exact extraction |
| Proposed baseline manifest/spec and token fixture | test | batch | `apps/csrm/e2e/design-system-conformance.spec.ts` | role |
| Proposed semantic-style lint rule and positive/negative fixtures | utility/test | transform | No direct analog established | new |
| `apps/backend/src/platform/jobs/*`, proposed `idambox-job` schema | service/model | event-driven | `apps/backend/src/iam/keycloak-sync/outbox.ts` | partial: durable leases |
| Identity migration, lock/invariant/write guards and bootstrap integration | migration/middleware | batch/CRUD | `apps/backend/src/iam/identity/user-lock.ts` | partial: transaction coordination |
| Existing identity worker tests and proposed runner/migration tests | test | event-driven/batch | `apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts` | role |
| `apps/backend/src/platform/mailer/*` and injected-provider tests | service/test | request-response | `$LMS_SOURCE/apps/backend/src/services/email/transport.ts` | exact contract seam |
| Proposed platform private-file port/config/provider registration; CSRM compatibility adapters | service/config | file-I/O | `apps/backend/src/csrm/files/storage-port.ts`, `apps/backend/src/csrm/files/register-attachment-storage.ts` | exact extraction |
| `docs/contract-gaps/lms-*.md`, Phase 2 approval manifest | config | batch | `docs/contract-gaps/lms-platform-authorization-approval.md` | approval precedent |
| Approved JDL/specification delta; ADR acceptance evidence | model/config | transform | Existing authoritative references named in context | approval-dependent |

Family rows include associated package exports, validation/configuration helpers and tests. Exact filenames remain planning choices. No LMS shell, domain endpoints or future marking handler belongs here.

## Pattern Assignments

### Auth: preserve server boundary, inject consumer configuration

`apps/csrm/src/lib/auth/oidc-auth-options.ts:1–8` uses a server-only module, typed configuration, a token transport and local error vocabulary:

```ts
import 'server-only';
import type { NextAuthConfig } from 'next-auth';
import type { JWT } from 'next-auth/jwt';
import Keycloak from 'next-auth/providers/keycloak';
```

Its factory signature at line 82 is `oidcAuthOptions(config: OidcConfiguration, now: () => number = Date.now): NextAuthConfig`. Preserve the 60-second refresh margin (line 17), eight-hour JWT session, cookie semantics and failure cleanup. Lines 35–37 remove credentials on failure:

```ts
const { accessToken: _access, refreshToken: _refresh, accessTokenExpiresAt: _expiry, ...rest } = token;
return { ...rest, error: REFRESH_TOKEN_ERROR };
```

Lines 127–135 return only expiry, display name/email and a closed refresh error to browser sessions. Parameterize consumer routes and application identity; package code must not import CSRM aliases. Keep development attestation, app CSP/body/nonce gates and literal proxy matcher at the consumer boundary. Retain existing auth/return/refresh/proxy tests, adding a second consumer configuration proof.

### Transport: extract the generic constructor, retain domain decoding

`apps/csrm/src/lib/api/transport/server-client.ts:1–11` imports `server-only`, `openapi-fetch`, and consumer-generated `paths`. The package receives the schema type rather than importing that generated module. Lines 137–143 establish the compatibility adapter:

```ts
export async function createStrapiClient(): Promise<StrapiClient> {
  const baseUrl = parseStrapiRestBase(process.env.CSRM_API_BASE_URL);
  const token = apiTokenHeader(developmentIdentityBridgeEnabled() || oidcIdentityEnabled());
  const identity = (await developmentIdentityHeader()) ?? (await oidcIdentityHeader());
  const headers = identity || token ? { ...token, ...identity } : undefined;
  return createClient<paths>({ baseUrl, ...(headers ? { headers } : {}) });
}
```

Copy validation intent from lines 53–80: HTTP(S), no URL credentials/query/fragment, normalized REST `/api` base. Preserve CSRM's outer bearer credential and separate identity headers. Lines 178 onward decode CSRM conflict/import/export/attachment vocabulary and stay local. A generic injected user-token callback does not itself settle the LMS outer gate; approve that contract in the first batch.

### Tokens and baseline: preserve complete computed output

`apps/csrm/app/globals.css:12–41` defines semantic primitives and aliases; lines 119–125 define radii. Lines 186–210 map them to Tailwind v4 and preserve ordered locale font fallbacks:

```css
@theme inline {
  /* Existing font declarations precede the colour mapping. */
  --color-background: var(--background);
  --color-overlay: var(--overlay-background);
  --color-foreground: var(--foreground);
}
```

This excerpt abbreviates the block: preserve its full font mapping, typography, geometry and cascade. CSRM currently declares `color-scheme: light`; test both OS preferences without inventing a new dark appearance. Scoped theme definitions may contain raw values; feature code consumes semantic names.

`apps/csrm/e2e/design-system-conformance.spec.ts:16,45–46` supplies routes, refusal/data states and widths:

```ts
const states = ['populated', 'loading', 'empty', 'error', 'permission'] as const;
const viewports = [375, 1440] as const;
```

Extend the existing harness with a frozen route/actor/state manifest, 375×812 and 1440×900, font/data readiness and declared masks. Capture before any token package or CSS/font/theme input edit. The later token plan depends on completed baseline evidence and must produce an unchanged after set before completion; never rebaseline to hide differences. Browser capture and contrast/accessibility verification are orchestrator-run.

### Jobs: copy ownership fencing, generalize persistence only after approval

`apps/backend/src/iam/keycloak-sync/outbox.ts:90–115` treats candidate reads as hints and grants ownership by conditional update. Its `claimDueDeactivation(strapi, leaseMs, bounds)` commits separately from identity mutation. Lines 119–123 fence every later transition:

```ts
return { c, query: query().where(c("id"), claim.id).where(c("generation"), claim.generation)
  .where(c("leaseOwner"), claim.leaseOwner).where(c("syncStatus"), "processing")
  .where(c("leaseExpiresAt"), ">", databaseNow(strapi, trx)) };
```

`renewClaim` (127–129), `completeClaim` (140–142), `cancelClaim` (143–145) and `retryClaim` (151–154) reuse that fence. Preserve database time, exact owner/generation checks and bounded retry arithmetic. Add approved scoped uniqueness, payload validation, application eligibility and dead-letter semantics; the old outbox is not already a generic runner.

### Migration: preserve identity-first locks and whole-transaction retries

`apps/backend/src/iam/identity/user-lock.ts:35–47` provides the transaction seam:

```ts
return await strapi.db.transaction(async ({ trx }) => {
  await boundCoordination(strapi, trx, coordination);
  await lockIdentityUser(strapi, documentId, trx);
  checkCoordination(coordination?.signal);
  const result = await work(trx);
  checkCoordination(coordination?.signal);
  return result;
});
```

Lines 25–31 reserve SQLite writes using the existing outbox anchor, or lock the PostgreSQL user row. Lines 49–54 retry the entire outer transaction for bounded SQLite busy/locked failures. An anchor/invariant/deletion-guard change is an approval-batch delta. Keep old collection/schema/data, coordinate migration before dispatch, and prevent old/new dispatchers from owning the same durable intent. There is no established generic idempotent transfer/rollback protocol to copy; specify and test it explicitly.

`apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts:13–33` injects a stalled `claim`, awaits deterministic arrival, verifies bounded teardown and denies a second worker. Preserve these assertions and their lifecycle scenarios. Lines 50–67 assert transaction-local timeouts, abort rollback and escaped database failures. Extend with runner contention/restart/migration fixtures; both-engine integration remains orchestrator-run.

### Mail: reuse the source transport contract without source identity flows

`$LMS_SOURCE/apps/backend/src/services/email/transport.ts:45–61`:

```ts
export interface EmailResult {
  ok: boolean;
  provider: string;
  errorName?: string;
  statusCode?: number;
}
export interface EmailTransport {
  readonly name: string;
  send(message: EmailMessage): Promise<EmailResult>;
}
```

`EmailMessage` (16–22) carries `to`, `subject`, `html`, `text` and optional `from`. Resolve configurable sender before transport invocation. Provider failures resolve to bounded sanitized results. Curate this seam rather than importing source defaults, identity operations or alerts. Missing configuration must fail delivery without making boot fatal. Tests inject a stub/transport; no real delivery.

### Storage: one private provider, app checks before opening bytes

`apps/backend/src/csrm/files/storage-port.ts:36–43` has the reusable put/read/remove shape; CSRM attachment limits and scan policy stay consumer-owned. Its closed `AttachmentStorageError` (45–60) avoids leaking paths/URLs. Bounded reads at 139–158 include:

```ts
response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(STORAGE_READ_TIMEOUT_MS) });
// In the response stream loop:
if (total > STORAGE_READ_MAX_BYTES) throw new AttachmentStorageError("STORAGE_READ_FAILED");
```

Preserve HTTPS/signed-URL checks and bounds; inject transport for tests. `apps/backend/src/csrm/files/register-attachment-storage.ts:35–53` extends the single plugin provider and empties `contentApi.routes`, failing closed when that is impossible. Lines 80–100 configure private S3 options/encryption; retain these protections and existing `csrm/attachments` roots/legacy keys. Introduce approved platform configuration precedence and expected-app ownership checks; storage access never replaces record authorization. Local storage and provider doubles only.

## Shared Patterns

- Use explicit strict package exports and workspace dependencies. Existing web `@/` aliases are consumer-local, not package imports.
- Configuration and untrusted data require bounded validation. New durable representation, JDL, specification, wire or shared configuration changes require digest-bound operator approval before implementation.
- Reuse closed error codes and sanitized diagnostics; never expose tokens, job payloads, provider bodies or private object URLs.
- Every plan names the standing gate in `docs/migration/lms/PHASES.md`. Targeted checks run per task; full backend suite runs once per plan, CSRM units use `--maxWorkers=6`, and full CSRM E2E runs once per shared-code plan. Shared-backend changes also require the Phase 8 performance evidence. Docker, Strapi, browsers and benchmarks are orchestrator-run; static preparation is not runtime evidence.
- Keep tracked Keycloak flags false. Approval-only verification remains pending where implementation or operator evidence is required. Session outputs remain uncommitted.

## No Analog Found

| File/responsibility | Role/data flow | Required treatment |
|---|---|---|
| Complete generic job schema/registry/dead-letter and scoped uniqueness | model/service, event-driven | Use approved ADR 0008 contract; outbox supplies concurrency patterns only |
| Idempotent durable-intent migration/rollback marker protocol | migration, batch | Specify approved restart/partial-transfer invariants and both-engine fixtures |
| Invoked semantic-style lint guard | utility/test, transform | Build explicit positive/negative fixtures and narrow token-definition exclusions |
| Cross-app expected-owner private-file contract | service, file-I/O | Preserve legacy reads and prove cross-app denial before byte access |

## Metadata

Bounded mapping inspected existing web auth/transport/CSS/browser harness and backend outbox/identity/storage/test seams, plus the source mail interface. Tracked-source checks passed for named analogs. No application implementation, service startup, provider calls, browser capture or benchmark was performed.
