# ADR 0013: The backend imports in one direction

- **Status:** Accepted (2026-12-17, platform Phase 4 discussion, D-12 to D-14)
- **Date:** 2026-12-17
- **Decisions:** D-12, D-13 and D-14 in `.planning/workstreams/platform/phases/04-architecture/04-CONTEXT.md`

## Context

`apps/backend` serves CSRM, LMS and identity provisioning. Code was shared by importing it from wherever it was first written. So LMS imported CSRM's spreadsheet and AI modules, `platform/` imported identity and CSRM code, and identity imported LMS. A change in one product could break another, and nothing showed it until a test did.

## Decision

| Layer | Folders in `apps/backend/src` | May import |
|---|---|---|
| Base | `utils/` | nothing else in the backend |
| Platform | `platform/` | base |
| Identity | `iam/`, `keycloak/` | base and platform |
| Products | `csrm/`, `lms/` | base, platform and identity, never each other |

- `utils/` holds small helpers with no domain, such as `cors-allowed-origins` and `selector-query`. Every layer may import it, and it imports nothing else from the backend. Van decided this on 2026-12-17 (E5 in `04-CANDIDATES.md`).
- `iam/` and `keycloak/` are one layer. They import each other, and that is accepted.
- `csrm/` does not import `api/`. A content type's folder holds Strapi's controllers, routes and thin services, and calls into the product folder. `lms/` already works this way.
- When a lower layer needs something from a higher one, the higher one registers it at startup. A hook that nothing has registered refuses the operation.
- `pnpm boundaries` and CI enforce this. A new violation fails. Violations from before this decision are in a committed list that may only get shorter.

## Alternatives

- **Split `iam/` from `keycloak/`.** Rejected: user provisioning and Keycloak provisioning are one workflow (ADR 0002), so a split adds an interface with one user on each side.
- **Only keep the products apart.** Rejected: shared code would still depend on a product, which is how the problem began.
- **Start the rules as warnings.** Rejected: nobody reads a warning that has always been there.

## Consequences

- Code that two products need moves to `platform/` or a package before the second one uses it.
- Most of CSRM's workflow code is still under `api/csrm-*`. It leaves step by step, guided by the list.
