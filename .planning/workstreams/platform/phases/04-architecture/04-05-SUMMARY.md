---
phase: 04-architecture
plan: 05
status: complete
completed: 2026-12-17
requirements: [ARCH-02]
---

# Plan 04-05 summary: Backend import direction

**Platform imports no product, and the identity layer imports no product. One identity import is left for Van to decide.**

- The source service lookup, the Keycloak job eligibility and the authentication strategy moved to the layer that owns them. Registered `global::` names are unchanged.

## Deviations

- `iam/scim/handlers.ts` still imports a type from `middlewares/scim-boundary.ts` (E4). Moving it changes a module that Van owns, so it waits for Van's answer. It is the only platform or identity entry left in `scripts/boundaries/known-violations.json`.
- Of E5, only `development-identity-enabled` moved. `cors-allowed-origins` and `selector-query` stay in `utils/`.

## Checks

- Identity, SCIM, Keycloak strategy, both matrices, served operations and endpoint tests, with 04-04: 2,235 unit tests pass, and the full backend run after 04-01 covered the rest.
- `pnpm boundaries`: the platform and identity layers import no product, apart from E4.
- The showcase check for the four personas is in `04-VALIDATION.md`.

The full backend, CSRM E2E and LMS E2E suites on the final commit are in `04-VALIDATION.md`.
