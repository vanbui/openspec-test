---
phase: 05-apps-lms-shell
reviewed: 2026-11-11T12:35:05Z
depth: standard
files_reviewed: 122
files_reviewed_list:
  - apps/backend/scripts/idambox-user-write-guard.ts
  - apps/backend/src/api/lms-class/controllers/academic.ts
  - apps/backend/src/api/lms-class/routes/academic.ts
  - apps/backend/src/bootstrap/seed-lms-data.ts
  - apps/backend/src/lms/http/membership.ts
  - apps/backend/src/lms/http/schemas.ts
  - apps/backend/src/lms/scope/operations.ts
  - apps/backend/src/policies/lms-record-scope.ts
  - apps/backend/tests/authorization-matrix.integration.test.ts
  - apps/backend/tests/contract-catalogue.integration.test.ts
  - apps/backend/tests/helpers/lms-endpoint-runtime.ts
  - apps/backend/tests/lms-domain-boot.integration.test.ts
  - apps/backend/tests/lms-domain-seeds.integration.test.ts
  - apps/backend/tests/lms-endpoints-contract.integration.test.ts
  - apps/backend/tests/lms-membership.integration.test.ts
  - apps/backend/tests/lms-record-scope.unit.test.ts
  - apps/backend/tests/lms-transport-contract.unit.test.ts
  - apps/backend/tests/served-operations.integration.test.ts
  - apps/lms/e2e/accessibility.spec.ts
  - apps/lms/e2e/auth.spec.ts
  - apps/lms/e2e/csrm-token-regression.spec.ts
  - apps/lms/e2e/fixtures.ts
  - apps/lms/e2e/harness.ts
  - apps/lms/e2e/responsive.spec.ts
  - apps/lms/e2e/scope-isolation.spec.ts
  - apps/lms/e2e/shell-journey.spec.ts
  - apps/lms/e2e/shell.spec.ts
  - apps/lms/e2e/states.spec.ts
  - apps/lms/e2e/themes.spec.ts
  - apps/lms/eslint.config.mjs
  - apps/lms/next.config.ts
  - apps/lms/playwright.config.ts
  - apps/lms/postcss.config.mjs
  - apps/lms/scripts/check-api-schema.mjs
  - apps/lms/scripts/check-api-schema.test.mjs
  - apps/lms/scripts/verify-theme-builds.mjs
  - apps/lms/scripts/verify-theme-builds.test.mjs
  - apps/lms/src/app/(protected)/classes/[classId]/not-found.tsx
  - apps/lms/src/app/(protected)/classes/[classId]/page.tsx
  - apps/lms/src/app/(protected)/classes/page.tsx
  - apps/lms/src/app/(protected)/dashboard/page.tsx
  - apps/lms/src/app/(protected)/error.tsx
  - apps/lms/src/app/(protected)/layout.tsx
  - apps/lms/src/app/(protected)/loading.tsx
  - apps/lms/src/app/(protected)/profile/page.tsx
  - apps/lms/src/app/api/auth/[...nextauth]/route.ts
  - apps/lms/src/app/globals.css
  - apps/lms/src/app/layout.tsx
  - apps/lms/src/app/page.tsx
  - apps/lms/src/app/sign-in/actions.ts
  - apps/lms/src/app/sign-in/development-chooser.tsx
  - apps/lms/src/app/sign-in/page.tsx
  - apps/lms/src/components/shell/account-menu.tsx
  - apps/lms/src/components/shell/app-shell.tsx
  - apps/lms/src/components/shell/mobile-navigation.tsx
  - apps/lms/src/components/ui/alert.tsx
  - apps/lms/src/components/ui/breadcrumb.tsx
  - apps/lms/src/components/ui/button.tsx
  - apps/lms/src/components/ui/card.tsx
  - apps/lms/src/components/ui/dropdown-menu.tsx
  - apps/lms/src/components/ui/pagination.tsx
  - apps/lms/src/components/ui/separator.tsx
  - apps/lms/src/components/ui/sheet.tsx
  - apps/lms/src/components/ui/skeleton.tsx
  - apps/lms/src/features/access/access-schema.ts
  - apps/lms/src/features/access/access-service.ts
  - apps/lms/src/features/access/membership-schema.ts
  - apps/lms/src/features/access/membership-service.test.ts
  - apps/lms/src/features/access/membership-service.ts
  - apps/lms/src/features/access/navigation.test.ts
  - apps/lms/src/features/access/route-registry.ts
  - apps/lms/src/features/classes/class-card.tsx
  - apps/lms/src/features/classes/class-detail-view.tsx
  - apps/lms/src/features/classes/classes-schema.ts
  - apps/lms/src/features/classes/classes-service.test.ts
  - apps/lms/src/features/classes/classes-service.ts
  - apps/lms/src/features/classes/classes-view.tsx
  - apps/lms/src/features/dashboard/dashboard-service.ts
  - apps/lms/src/features/dashboard/dashboard-view.tsx
  - apps/lms/src/features/profile/profile-schema.ts
  - apps/lms/src/features/profile/profile-service.test.ts
  - apps/lms/src/features/profile/profile-service.ts
  - apps/lms/src/features/profile/profile-view.tsx
  - apps/lms/src/features/shell/result.test.ts
  - apps/lms/src/features/shell/result.ts
  - apps/lms/src/features/shell/state-panel.tsx
  - apps/lms/src/lib/api/server-client.test.ts
  - apps/lms/src/lib/api/server-client.ts
  - apps/lms/src/lib/auth/actions.ts
  - apps/lms/src/lib/auth/auth.test.ts
  - apps/lms/src/lib/auth/configuration.ts
  - apps/lms/src/lib/auth/cookies.ts
  - apps/lms/src/lib/auth/development-adapter.test.ts
  - apps/lms/src/lib/auth/development-adapter.ts
  - apps/lms/src/lib/auth/oidc.ts
  - apps/lms/src/lib/auth/proxy-refresh.test.ts
  - apps/lms/src/lib/auth/proxy-refresh.ts
  - apps/lms/src/lib/auth/return-to.ts
  - apps/lms/src/lib/auth/runtime.ts
  - apps/lms/src/lib/auth/session-adapter.ts
  - apps/lms/src/lib/security/csp.ts
  - apps/lms/src/lib/testing/actors.ts
  - apps/lms/src/lib/testing/runtime-attestation.ts
  - apps/lms/src/lib/testing/scaffold.test.ts
  - apps/lms/src/lib/testing/setup.ts
  - apps/lms/src/lib/theme/build-theme.test.ts
  - apps/lms/src/lib/theme/build-theme.ts
  - apps/lms/src/lib/theme/fonts.ts
  - apps/lms/src/lib/utils.ts
  - apps/lms/src/proxy.ts
  - apps/lms/vitest.config.ts
  - packages/design-tokens/edbright.css
  - packages/design-tokens/fixtures/theme.spec.ts
  - packages/design-tokens/theme.test.mjs
  - scripts/lms/capture-phase5-csrm-visual.mjs
  - scripts/lms/capture-phase5-csrm-visual.test.mjs
  - scripts/lms/check-phase4-contract.mjs
  - scripts/lms/check-phase4-contract.test.mjs
  - scripts/lms/verify-phase5-contract-batch.mjs
  - scripts/lms/verify-phase5-contract-batch.test.mjs
  - scripts/lms/verify-phase5-evidence.mjs
  - scripts/lms/verify-phase5-evidence.test.mjs
findings:
  critical: 1
  warning: 7
  info: 10
  total: 18
status: issues_found
---

# Phase 05: Code Review Report

**Reviewed:** 2026-11-11T12:35:05Z
**Depth:** standard
**Files Reviewed:** 122
**Status:** issues_found

## Summary

The review covered the new `apps/lms` shell (Auth.js/Keycloak wiring, the development identity bridge, the proxy, CSP, typed Strapi transport, feature services and views), the shared-backend membership endpoint, and the Phase 5 governance verifiers.

The runtime security core holds up under adversarial tracing:
- `resolveRuntimeMode` fails closed on mixed flags, on a compile/runtime `NODE_ENV` mismatch and outside development without attestation.
- Return-path validation (shared validator plus the shell-route allow-list) rejects protocol-relative, encoded and backslash variants.
- The Auth.js redirect callback pins every destination to `LMS_AUTH_URL`.
- The route handler holds the forwarded origin to the configured origin.
- `server-client` refuses mixed or forged credential headers.
- Feature services validate API payloads with strict schemas.
- The committed `.env.example` keeps `LMS_AUTH_OIDC_ENABLED`, `LMS_DEV_IDENTITY` and `lmsAppIsEnabled` false.
- No hard-coded colours or secrets were found in the LMS source.

The defects are concentrated in two areas:

1. **Session continuity in server actions.** The proxy deliberately skips session refresh for every `next-action` request. Every section retry action therefore reads an unrefreshed cookie, and once the access token has expired it signs the user out even though the refresh token is still valid.
2. **Governance verifier loopholes.** `verify-phase5-evidence.mjs` accepts any ancestor commit, including commits from before the implementation, as a plan's "standing gate". It accepts log-free proof by a bare substring match. It lets one free-text ruling waive any number of failed commands. It never re-runs the batch verifier. The batch verifier's append-only guarantee is only enforced against `HEAD`, so a committed rewrite cannot be detected.

## Critical Issues

### CR-01: Evidence verifier accepts stale or pre-implementation commits as a plan's standing gate

**File:** `scripts/lms/verify-phase5-evidence.mjs:74-77`
**Issue:** The only revision checks are that `gate.revision` is an ancestor of `HEAD` (`io.isAncestor`), that its tree matches, and that no two plans share a revision. Nothing ties a gate to the code it claims to prove:
- There is no lower bound, such as "descendant of `batch.baselineHead`", "descendant of the plan's own completion commit" or "descendant of the previous plan's gate".
- There is no ordering between plans.

As a result, the 05-07 completion sweep (`FINAL`, including `lms-e2e-oidc`, `lms-build-bproton` and `batch-approved`) can be bound to the baseline commit or any earlier history, before the LMS code under test existed. The error text ("stale or unknown gate revision") promises a staleness check that the code does not perform. This is a fail-closed acceptance gate that fails open on its central property.

**Fix:** Bind each gate to the implementation it certifies and enforce ordering:
```js
need(COMMIT.test(gate.revision ?? '') && io.isAncestor(gate.revision)
  && io.isAncestorOf(batch.baselineHead, gate.revision), `${plan}: gate predates the approved baseline`);
if (previousRevision) need(io.isAncestorOf(previousRevision, gate.revision), `${plan}: gate precedes an earlier plan's gate`);
// and, ideally, require gate.revision to contain the plan's last recorded progress observation
// (e.g. the commit that introduced the SUMMARY bytes bound by summarySha256).
previousRevision = gate.revision;
```
`io.isAncestorOf(a, b)` would be a two-argument `git merge-base --is-ancestor a b`, mirroring the batch verifier's `ancestor`.

## Warnings

### WR-01: Section retry server actions sign the user out once the access token expires

**File:** `apps/lms/src/proxy.ts:12`, `apps/lms/src/lib/auth/session-adapter.ts:22-29`, `apps/lms/src/app/(protected)/dashboard/page.tsx:7-13`, `apps/lms/src/app/(protected)/classes/[classId]/page.tsx:9-20`, `apps/lms/src/app/(protected)/classes/page.tsx:6-9`, `apps/lms/src/app/(protected)/profile/page.tsx:9-17`
**Issue:** The proxy skips `refreshedRequest` for every request that carries `next-action`. The shared `createProxySessionRefresh` also returns `[]` for those requests. The skip exists so that sign-out cannot race a refresh, but it applies to all server actions. The retry actions (`retryClasses`, `retryClass`, `retryModules`, `retryLearnerDetails`) call `getShellAccess` → `currentSession` → `readPrivateToken`, which only decodes the cookie. They never refresh. `privateAccessToken` returns `null` once `accessTokenExpiresAt` has passed, so `getShellAccess` redirects to `/sign-in?reason=session-ended`.

The retry buttons are exactly what a user presses after leaving an error or rate-limit panel open for a while. Keycloak access tokens typically last about 5 minutes and `retryAt` can be minutes away. In that case a valid 8-hour session is reported as ended.

**Fix:** Limit the refresh bypass to the sign-out action instead of all actions. Two options:
- Mark sign-out with a dedicated header or route and refresh on other action POSTs, applying the `set-cookie` headers to the action response.
- Inside retry actions, refresh through Auth.js (`await auth()` from `oidc.ts`), which can persist rotated cookies in a server action, before reading the token.

### WR-02: Membership read on every protected render produces a permanent false "couldn't check your enrolment" notice

**File:** `apps/lms/src/features/access/access-service.ts:43-44`, `apps/lms/src/app/(protected)/layout.tsx:13`, `apps/lms/src/features/access/membership-service.ts:13`, `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json` (`function.profile.profile.api.03`)
**Issue:**
- `GET /v1/lms/me/membership` is granted through the **Profile** Function. `getShellAccess` calls it unconditionally, without checking `access.operations.includes('GET:/api/v1/lms/me/membership')`.
- A user whose roles grant Dashboard and Classes but not Profile gets a 403. That maps to `refused`, and the layout renders `<MembershipNotice/>` ("We couldn't check your enrolment… Retry enrolment check") on every page. The retry can never succeed.
- `membership-service.ts:13` also maps 401 to `refused` instead of `expired`, so an expired session shows the notice instead of the sign-in redirect.
- The membership result has no current consumer: `studentCapabilityEligible` and `futureCapabilities` are referenced only by tests. Every protected render pays a backend round-trip whose only visible effect is this false notice.

**Fix:** Call the membership endpoint only when the effective access includes its operation. Treat `refused` as "not applicable" rather than "unavailable" in the layout. Map 401 to an `expired` state that redirects:
```ts
const membership = result.access.operations.includes('GET:/api/v1/lms/me/membership')
  ? await getMembership() : { status: 'refused' as const };
// layout: notice only when membership.status === 'unavailable'
```

### WR-03: Log-free gate proof is a bare substring match, and skips working-tree binding

**File:** `scripts/lms/verify-phase5-evidence.mjs:87-102,127-131`
**Issue:** When a command has no `log`, the only evidence check is `text.includes(entry.command)` against the plan summary. `command.command` only needs `length > 0` (line 100), so a value such as `"p"`, `"pnpm"` or `" "` is contained in any summary and passes. The verifier never confirms that the outcome or result text appears in the summary next to that command.

If no command in a gate has a log, `logged` stays `false` and the working-tree digest requirement (lines 127-131) is skipped entirely. A gate can therefore be satisfied entirely from free text that was never produced by running anything.

**Fix:** Require an exact, structured match. For example, require each command to appear in the summary as a full line or fenced block together with its outcome and result, matched with an anchored, escaped regular expression rather than `includes`. Alternatively, require logs for every gate recorded on the current host. Reject commands shorter than a sensible minimum and require `workingTree` whenever the gate revision is reachable in this checkout.

### WR-04: One unattributed gate-level "ruling" string waives any number of failed commands

**File:** `scripts/lms/verify-phase5-evidence.mjs:109-122`
**Issue:** Both `closedBy` and `accepted: 'operator-ruling'` are validated only by `typeof gate.ruling === 'string' && gate.ruling.length >= 20`. The ruling is:
- one string per plan gate, not per command;
- not bound to command ids;
- not attributed, with no operator check through an `attributed()`-style guard;
- not dated, and not bound to a digest.

Any 20 characters therefore turn every `fail` or `blocked` command in that plan into an accepted one, and those commands are excluded from `blockers` through `continue`. `accepted` also has no constraint on which command ids qualify; the code comment mentions a "host limitation".

**Fix:** Make rulings structured, per command and attributable:
```js
const ruling = gate.rulings?.[command.id];
need(ruling && attributed(ruling.operator) && date(ruling.date) && ruling.reason?.trim().length >= 20
  && ruling.commandSha256 === sha256(canonical(command)), `${plan}/${command.id}: ruling missing or unbound`);
```

### WR-05: "pass" evidence for E2E gates cannot detect self-skipped suites, and the text heuristics are bypassable

**File:** `scripts/lms/verify-phase5-evidence.mjs:134-138`; `apps/lms/e2e/accessibility.spec.ts:34`, `apps/lms/e2e/states.spec.ts:77`, `apps/lms/e2e/scope-isolation.spec.ts:8`, `apps/lms/e2e/shell-journey.spec.ts:8`, `apps/lms/e2e/responsive.spec.ts:12`
**Issue:**
- Every authenticated E2E suite calls `test.skip(!journeyEnabled, …)`. A Playwright run without `LMS_E2E_AUTH_MODE=oidc` and `LMS_E2E_JOURNEY_FIXTURE=1` exits 0 with the authorisation, isolation and accessibility cases skipped. The evidence verifier accepts `outcome: 'pass'` for `lms-e2e`, `lms-e2e-oidc` and the other E2E gates without checking expected, skipped or unexpected counts. Compare `verify-theme-builds.mjs:144`, which does check them.
- The anti-hiding heuristics only grep source text:
  - The fixture check (`/test\.fail\(|expectedFailures?|\.fixme\(/`) does not reject `test.skip(` or `.only(`.
  - The axe check does not reject `.options({ rules: … })` or `runOnly`, which disable or narrow rules as effectively as `disableRules`.

**Fix:** Require a JSON reporter artifact for each E2E command, bound by digest, and assert `stats.unexpected === 0`, `stats.flaky === 0` and an expected minimum `stats.expected` / maximum `stats.skipped` per command id. Extend the heuristics to include `test\.skip\(|\.only\(|\.options\(|runOnly`.

### WR-06: Evidence verifier trusts the manifest's `status` string instead of re-verifying the approved batch

**File:** `scripts/lms/verify-phase5-evidence.mjs:55-61`
**Issue:** The batch checks are limited to:
- `batch.status === 'APPROVED'`;
- `evidence.batchDigest === batchDigest(batch)`;
- `evidence.approved` equalling digests copied from the same manifest.

These comparisons are internal to the manifest and prove nothing about the approval itself. The verifier does not check the approval record (operator, date, whole-batch digest agreement, `reviewedRevision` ancestry), nor whether the recorded digests still match the files. A manifest edited to `"status": "APPROVED"` with pending approval fields passes. The `batch-approved` entry in `FINAL` is just another recorded command claim, subject to WR-03.

**Fix:** Import `verify` and `repositoryIO` from `verify-phase5-contract-batch.mjs` and call `verify(batch, batchIO, 'approved')` inside `verifyEvidence`, or at least repeat its approval-record checks (lines 153-160 of the batch verifier).

### WR-07: Batch verifier's append-only and immutability guarantee is enforced only against `HEAD`

**File:** `scripts/lms/verify-phase5-contract-batch.mjs:146-167`
**Issue:** `recorded = io.readAt(io.head, MANIFEST)` is the only prior state consulted. The checks that the approval, `reviewedRevision`, the frozen batch and the progress prefix are unchanged only stop rewrites that are still uncommitted.

Once a rewritten manifest is committed, for example with earlier progress observations edited, the approval replaced with one confirming a new batch digest, or an integration retroactively added, `HEAD` equals the working tree and every check passes. The comment "Once recorded at HEAD, decision and frozen content cannot be rewritten" therefore does not hold across commits.

**Fix:** Walk the manifest's history from `reviewedRevision` (or the first APPROVED commit) to `HEAD`, for example with `git log --format=%H --reverse <reviewedRevision>..HEAD -- MANIFEST`. Require each successive version to keep `immutable()`, `approval` and `reviewedRevision` identical and to extend `progress` only by appending, except where a numbered amendment binds the prior digest.

## Info

### IN-01: Render-path session redirects drop `returnTo`

**File:** `apps/lms/src/features/access/access-service.ts:39,41`, `apps/lms/src/features/classes/classes-service.ts:151`, `apps/lms/src/features/dashboard/dashboard-service.ts:23`, `apps/lms/src/features/profile/profile-service.ts:55`
**Issue:** These redirect to the literal `/sign-in?reason=session-ended`, unlike the proxy path (`endedSessionResponse`), which preserves a validated `returnTo`. A user whose session ends mid-render lands on `/dashboard` after signing in instead of the page they were on.
**Fix:** Pass the current path, for example through a header the proxy sets, into `validatedReturnTo`, and append `&returnTo=…`.

### IN-02: Comment overstates the origin check for server-action sign-in and sign-out

**File:** `apps/lms/src/lib/auth/oidc.ts:12-13`
**Issue:** "Request origin is checked against the configured application origin before handlers run" is true only for `/api/auth/*` (`route.ts:9`). `beginSignIn` and `endSession` call `signIn` and `signOut` from server actions with `trustHost: true`, so Auth.js derives URLs from `x-forwarded-host` without that check. This is not exploitable cross-site: Next's action origin check applies and Keycloak validates `redirect_uri`. However, a misconfigured edge would produce wrong `redirect_uri` values instead of a clean 400.
**Fix:** Apply `requestOrigin(await headers(), …) === new URL(config.authUrl).origin` at the top of both actions, or correct the comment.

### IN-03: `next-action` header bypasses the proxy protected-path gate on any method

**File:** `apps/lms/src/proxy.ts:12,27`
**Issue:** A plain GET to `/dashboard` carrying a `next-action` header skips both proxy gates. The `(protected)` layout still enforces the session (`getShellAccess`), so this is only a defence-in-depth gap.
**Fix:** Only treat `next-action` as an action when `request.method === 'POST'`.

### IN-04: Duplicate, divergent Retry-After parsing

**File:** `apps/lms/src/features/access/access-service.ts:18-23`
**Issue:** This re-implements Retry-After parsing and ignores the HTTP-date form that `features/shell/result.ts:parseRetryAfter` supports, so the shell and the sections disagree for the same header.
**Fix:** Use `responseFailure` and `parseRetryAfter`.

### IN-05: Dead or duplicated code

**File:** `apps/lms/src/features/access/route-registry.ts:12-32`, `apps/lms/src/features/dashboard/dashboard-view.tsx:23-25`, `apps/lms/src/lib/auth/actions.ts:23`
**Issue:**
- `futureCapabilities` and `studentCapabilityEligible` have no production caller.
- `dashboard-view.tsx` re-declares `ClassMetadata`, which already exists in `class-card.tsx`.
- `actions.ts` hard-codes `'lms-development-actor'` instead of importing `DEVELOPMENT_COOKIE`.
**Fix:** Remove the unused exports or mark them as documented seams, reuse `ClassMetadata`, and import the constant.

### IN-06: `eslint.config.mjs` configures no rules

**File:** `apps/lms/eslint.config.mjs:1-2`
**Issue:** The config only declares ignores, and `pnpm lint` never runs ESLint (`tsc --noEmit && check-semantic-styles`). The file implies lint coverage that does not exist, including no React hooks rules for the client components.
**Fix:** Either wire the shared `@idambox/eslint-config` with Next and React hooks rules into `lint`, or delete the file.

### IN-07: Attestation tests are not portable to Windows hosts (accepted host limitation)

**File:** `apps/lms/src/lib/auth/development-adapter.test.ts:28-29,61`
**Issue:** The tests stub only `TMPDIR`, but `os.tmpdir()` reads `TEMP`/`TMP` on Windows, and `symlinkSync` requires elevated privilege there. The operator has accepted the two resulting failures as a host limitation.
**Fix:** Also stub `TEMP` and `TMP`. Skip the symlink case when `symlinkSync` throws `EPERM`, and use a `junction` for directory cases.

### IN-08: `safePath` `.git` segment guard can be sidestepped on Windows

**File:** `scripts/lms/verify-phase5-contract-batch.mjs:33-36`
**Issue:** `p.toLowerCase() === '.git'` does not reject `.git.`, `.git ` (Windows strips trailing dots and spaces) or the 8.3 alias `GIT~1`. The impact is limited to read-only access.
**Fix:** Normalise segments with `p.replace(/[. ]+$/, '').toLowerCase()` and reject names matching `/^git~\d+$/i`.

### IN-09: Theme-proof gate uses magic counts and placeholder skipped tests

**File:** `apps/lms/scripts/verify-theme-builds.mjs:144`, `apps/lms/e2e/themes.spec.ts:170-177`
**Issue:** `expected !== 2 || skipped !== 8` hard-codes the current shape of `themes.spec.ts`, including four `test.skip(true, …)` placeholder cells per project. Adding or removing a cell silently breaks or weakens the gate.
**Fix:** Derive the expected counts from a named list shared with the spec, and drop the placeholder tests in favour of the `pendingCells` record.

### IN-10: Positional, non-descriptive membership lookups

**File:** `scripts/lms/check-phase4-contract.mjs` (checkContract, `snapshot.shell.operations[0]`), `apps/backend/src/lms/http/membership.ts:39` with `apps/backend/src/policies/lms-record-scope.ts:73`
**Issue:**
- The contract check assumes the membership row is the first ledger operation and throws a bare `TypeError` if the ledger is empty or reordered.
- The backend resolves `resolveLmsMembership` twice per request, once in the policy and again in the handler.
**Fix:** Find the row by `operationKey` with a `need()` message. Expose the policy's resolved membership on `ctx.state` and reuse it in `serveMembership`.

---

_Reviewed: 2026-11-11T12:35:05Z_
_Reviewer: gsd-code-reviewer_
_Depth: standard_

## Resolution (2026-11-12)

All eight findings, CR-01 and WR-01 to WR-07, are fixed under operator-approved amendment 12:
- the controls in `5a6cb090` (the WR-07 history rule and the verification-report exemption);
- 05-07 Task 5 in `bc9b7573` (observations 25-26).

See `05-07-SUMMARY.md`, "Task 5: code review fixes". Info findings IN-01 to IN-10 are not addressed in Phase 5.
