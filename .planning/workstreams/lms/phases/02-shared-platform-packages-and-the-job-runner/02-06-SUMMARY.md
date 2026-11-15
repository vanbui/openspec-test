---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "06"
status: complete
completed: 2026-10-23
---

# 02-06 Summary — `@idambox/strapi-client`

## Changed paths

- Task 1 (progress observation 9): `packages/strapi-client/{package.json,tsconfig.json,vitest.config.ts}`, `src/client.ts`, `src/client.test.ts`. `createStrapiClient<Paths>` validates the REST base and resolves request headers from an injected async callback on every request (openapi-fetch middleware), so no credential lives in shared client state; callback errors are replaced by a fixed message so header values never leak. 36 tests, including parallel users and header encoding.
- Task 2 (observation 10): `packages/strapi-client/src/schema-fixture.test-d.ts` (compile-only; three `@ts-expect-error` lines that the package typecheck proves are real errors), `apps/csrm/src/lib/api/transport/server-client.ts`, `apps/csrm/package.json` (`@idambox/strapi-client: workspace:*`), `pnpm-lock.yaml` (workspace importer and link only).

## Deviation

CSRM delegates REST-base validation to the package (keeping its own error message) but still constructs its openapi-fetch client with the current header seam. CSRM's transport tests mock `openapi-fetch` and inspect the construction options; those tests are 02-07's files, so changing construction here would have required changing them outside scope. 02-07, which owns the bearer cutover and those tests, moves construction onto `createStrapiClient`. The package's base check is slightly stricter than CSRM's old one (it also refuses a whitespace-only value and a literal `?`/`#` with an empty query or fragment); no valid configuration is affected.

Task 2 was implemented by the orchestrator directly: the delegated run for it was not permitted in this session.

## Results

- `pnpm --dir packages/strapi-client test`: 36 / 36; typecheck (including the fixture) and boundary lint clean.
- `pnpm --dir apps/csrm typecheck` clean; `pnpm --dir apps/csrm test src/lib/api/transport`: 103 / 103; full CSRM unit suite 6,468 / 6,468, no test changed.
- `--implementation 02-07` passes after observation 10.

## Standing gate

Shared-code plan. Backend unchanged. CSRM's runtime transport differs from the 02-05 gate only in where the base URL is validated, and the full unit suite is green; the full CSRM E2E and Phase 8 run is taken with 02-07, which changes the transport's credentials, covering 02-06 and 02-07 together.
