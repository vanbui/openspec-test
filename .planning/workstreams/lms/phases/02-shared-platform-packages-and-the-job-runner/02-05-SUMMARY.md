---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "05"
status: complete
completed: 2026-10-23
---

# 02-05 Summary — CSRM signs in through `@idambox/web-auth`

## Changed paths

- Task 1 (progress observation 7): `packages/web-auth/src/proxy-refresh.ts` and its test; `apps/csrm/src/lib/auth/oidc-session-refresh.ts` wraps `createProxySessionRefresh` with CSRM's lazy `getToken`/`auth` readers; `apps/csrm/package.json` adds `@idambox/web-auth: workspace:*`. `apps/csrm/proxy.ts` is unchanged (CSP, nonce, body limit and matcher stay local; refresh still loads only through its dynamic import).
- Preceding observation 6 (02-04 Task 2 follow-up): one root re-export of the proxy refresh helpers in `packages/web-auth/src/index.ts`. The commit before 02-05 Task 1 does not typecheck on its own; the next commit completes it.
- Task 2 (observation 8): `apps/csrm/src/lib/auth/oidc-auth-options.ts` is a thin wrapper over `@idambox/web-auth/oidc` (application `csrm`, `/sign-in` routes, CSRM's token transport, same exports and signature); `pnpm-lock.yaml` adds only the four new workspace importers and CSRM's link, at versions already installed (0 downloaded).
- Off-surface companion commit (no observation needed): `apps/csrm/src/lib/api/transport/keycloak-token-client.ts` is now `keycloakTokenTransport`, still CSRM's only `fetch` call outside the Strapi client (ADR 0004); its refresh parsing lives in the package. `oidc-auth-options.test.ts`, `oidc-session-refresh.test.ts` and `keycloak-token-client.test.ts` mock that seam, keeping every assertion (request shape, failure cleanup, `[csrm-auth] KeycloakRefreshError` log line).

## Deviations

- `apps/csrm/src/lib/auth/return-to.ts` and `oidc-configuration.ts` are unchanged. The development session adapter and development runtime import them statically, and the package root loads server-only Auth.js code, which ADR 0003 keeps off the development path. A pure `./return-to` subpath export (listed in the approved web-packages record) needs `packages/web-auth/package.json`, which only 02-04 Task 1 covers, and the verifier's serial order no longer admits a Task 1 observation. **Pending operator amendment:** admit `packages/web-auth/package.json` to a later plan's coverage for the `./return-to` and `./proxy-refresh` subpath exports the record already names; CSRM's `return-to.ts` then becomes a wrapper. Until then it duplicates the package implementation, which the 02-04 differential check proved identical under CSRM's policy.
- `oidc-auth.ts` needed no change.

## Results

- `pnpm --dir packages/web-auth test`: 3 files, 104 / 104.
- `pnpm --dir apps/csrm typecheck`: clean. `pnpm --dir apps/csrm test --maxWorkers=6`: 248 files, 6,468 / 6,468 (7 new).
- `--implementation 02-06` passes after observation 8.

## Standing gate (covers 02-03..02-05)

- Backend: `git diff 8f53cfdb HEAD -- apps/backend` is empty, so the Phase 1 gate's green backend suite at `8f53cfdb` stands; the next full backend run is with 02-10.
- CSRM E2E at `514b16dc`: `pnpm --dir apps/csrm test:e2e` → **268 passed, 0 failed, 40 skipped** in 44.0 min (2026-10-23 11:00–11:44 AEDT, quiet host, idle sleep blocked). Step 0 attempt 4 was 268 passed / 4 skipped; the 36 extra skips are the 02-02 visual-capture cells, which skip outside capture mode by design.
- Phase 8 performance (same run, desktop, five samples each, unchanged spec and budgets): 11 / 11 pass. Samples: `evidence/02-05-perf-desktop-514b16dc.json`. Delivered JS differs from the Phase 1 gate (`01-09-GATE.md`) by +23 to +38 bytes per route.

| Route | Actor | JS bytes (median / budget) | TTFB ms | LCP ms |
|---|---|---|---|---|
| /app | Requestor | 230297 / 300000 | 14 | 464 |
| /app/requests | Requestor | 261789 / 300000 | 12 | 160 |
| /app/requests/{documentId} | Requestor | 289455 / 300000 | 12 | 456 |
| /app/questionnaires/{documentId} | Requestor | 363679 / 500000 | 15 | 444 |
| /app | Security Analyst | 230297 / 300000 | 18 | 464 |
| /app/review/assessments/{documentId} | Security Analyst | 412206 / 460000 | 18 | 472 |
| /app/risks | Security Analyst | 278691 / 300000 | 22 | 208 |
| /app/risks/{documentId} | Security Analyst | 262478 / 300000 | 16 | 444 |
| /app/reports/risk-exposure | Security Analyst | 257265 / 300000 | 18 | 472 |
| /app/admin/controls | Security Analyst | 251998 / 300000 | 15 | 452 |
