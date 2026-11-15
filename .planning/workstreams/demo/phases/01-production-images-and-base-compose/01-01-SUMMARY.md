---
phase: 01-production-images-and-base-compose
plan: 01
requirements_completed: [IMG-01, IMG-02, IMG-03, IMG-04, STACK-04]
---

# Plan 01-01 summary

Production images for `idambox-backend` and `idambox-csrm`, built with `turbo prune` from the repository root, running as non-root, and added to `docker/docker-compose.yaml` behind the `apps` profile. The only shared-code change is the opt-in standalone setting in `apps/csrm/next.config.ts`.

## Deviations from the plan

- IMG-03 narrowed to `amd64` by the operator on 2026-11-02 (D-10).
- `idambox-csrm` builds with `pnpm --filter`, not `turbo run`: turbo's strict environment dropped `CSRM_NEXT_OUTPUT`, and the first build produced no standalone output.
- `idambox-backend` gained an entrypoint that refuses empty secrets, since Strapi boots without `ENCRYPTION_KEY` and `TRANSFER_TOKEN_SALT`.
- `.github/workflows/ci.yml` gained the static image test, from the code review.

## Notes for later phases

- `idambox-backend` is ready for Phase 2 to set the Keycloak flags. Sign-in needs the https question in `01-CONTEXT.md` resolved first.
- Idle memory of the three application containers is about 870 MiB, on top of Keycloak, midPoint, ClamAV and Mailpit.
- Hard disk use matters on a laptop: these images, their build cache and Docker's disk file filled the original host's drive. Keep several GB free.
