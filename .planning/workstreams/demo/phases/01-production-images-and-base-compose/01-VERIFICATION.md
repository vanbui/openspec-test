---
phase: 01-production-images-and-base-compose
status: passed
verified: 2026-11-02
---

# Phase 1 verification

Status: **passed**, on 2026-11-02, with one failing test outside this phase (see below). All checks ran on `amd64`, the only supported architecture since the operator narrowed IMG-03.

## Success criteria

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Production images build from the repository root and each starts as a container | Pass | Final images: `idambox-backend:local` 803 MB, `idambox-csrm:local` 281 MB. Both healthy through Compose |
| 2 | Image builds succeed on `amd64` | Pass | Built on this host |
| 3 | A short documented step adds an application | Pass | Walkthrough below |
| 4 | `pnpm dev` and infrastructure-only Compose still work | Pass | Below |

## Final boot, on the images after the review fixes

- Backend on PostgreSQL with seeds on: `/_health` 204, `/admin` 200, 2,646 rows in `csrm_controls`. The seed reads `src/bootstrap/controls`, so this proves those files are in the image.
- Web: `/sign-in` 200, and it reached the backend. Anonymous API reads were refused with 401 in the earlier boot.
- Both containers run as user `node`.
- No `.env`, `*.db` or `*.sqlite` file in the top levels of the backend image, and `public/uploads` is empty.
- Memory, idle after boot: backend about 680 MiB, web about 120 MiB, PostgreSQL about 65 MiB. This is not the STACK-05 figure, which needs the full stack.

## Fail-closed secrets (review WR-01)

| Run | `ENCRYPTION_KEY` and `TRANSFER_TOKEN_SALT` missing |
| --- | --- |
| Before the fix | Backend came up healthy |
| After the fix | Container exits 1: `idambox-backend: TRANSFER_TOKEN_SALT must be set` |

## Existing ways of working (STACK-04)

- `docker compose config --services` lists the same six services as before the change. The `apps` profile adds only the three new ones.
- `apps/csrm/next.config.ts` has not changed since these checks. `next build` then `next start` without the switch: no standalone output, `/sign-in` 200.
- `pnpm dev`: both up together after 254 seconds, with `/_health` 204 and `/sign-in` 200, in development on SQLite. Two shorter runs were cut off before Strapi finished starting, which takes about three minutes on this host.

## Add-an-application walkthrough (IMG-04)

`apps/lms` is on neither this branch nor the `lms` branch, so this used the hypothetical `idambox-lms`. Applying README step 2 left no `csrm` or `3000` in the copied Dockerfile. Applying step 3 left only the three `CSRM_*` environment lines, which the step says to replace. Compose accepted the result as an overlay, listing `idambox-lms` beside the other services. The copied image was not built, since there is no application to build. The test now finds new services and images by itself, so step 4 needs no edit to it.

## Automated checks

| Check | Result |
| --- | --- |
| `node --test docker/tests/images.test.mjs` (now also in CI's `static` job) | Pass, 10 of 10 |
| `docker/midpoint/tests/new-env.test.sh` | Pass |
| CSRM typecheck | Pass |
| CSRM unit tests | 6776 of 6777, see below |

## Failing, not caused by this phase

`apps/csrm/src/components/shell/notification-trigger.test.tsx`, "renders at once and opens its panel while the count is still pending (C-W3)", fails every time, including alone and with this phase's `next.config.ts` change reverted. One further test failed only in a run alongside an `arm64` build, and passed on the quiet rerun. The failing test belongs to the `csrm` workstream.

## Not run

`pnpm --dir apps/backend test`: `apps/backend` is unchanged by this phase, so the gate does not apply, and the suite takes more than two hours. The CSRM E2E suite was not run: the only change in `apps/csrm` is inert without `CSRM_NEXT_OUTPUT`.

## Code review

`01-REVIEW.md`: no critical findings. WR-01 to WR-06 are fixed. IN-01, IN-03 and IN-04 are fixed. IN-02 stands, since the brief chooses the `stub` provider. IN-05 stands: the turbo version is pinned in the Dockerfiles as well as the root `package.json`, so a turbo upgrade must change all three.
