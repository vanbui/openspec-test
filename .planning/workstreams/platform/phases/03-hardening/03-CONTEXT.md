# Phase 3: Hardening - Context

**Gathered:** 2026-12-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix, or knowingly accept, every weakness that Phase 2 recorded in `SECURITY_TASK.md` and `docs/security/dependency-audit-platform-phase-02.md`. It also finishes parts C2 and C3 of `docs/agents/test-suite-review-prompt.md`. No product feature, screen, content type, grant or API operation changes.

</domain>

<decisions>
## Implementation Decisions

The session ran unattended, so each open question took the option that best fits the repository's own documents.

### Scope and ownership
- **D-01:** The phase fixes the `demo` and `iam` findings as well, because the roadmap starts it from a list that includes them. Both workstreams have no phase executing. Each gets a Shared platform notice.
- **D-02:** Nothing is applied to AWS and the running Demo is not contacted. Fixes are committed, checked locally, and listed as operator steps in `infra/demo/README.md`.
- **D-03:** Order follows `02-VERIFICATION.md`, "For Phase 3, in order".

### The Demo
- **D-04:** Bootstrap creates the first Strapi administrator from a generated secret, and the edge refuses `/admin/register-admin` always, so no window is open even before bootstrap runs.
- **D-05:** The edge refuses `/scim` on `api.`, and puts Keycloak's `master` realm behind the console gate. A `Bearer` header no longer opens the gate for a path that has no need of it.
- **D-06:** Containers other than the backend are refused the instance metadata address. Moving the parameter reads to a second role needs an AWS change that can't be tested here; it is recorded for `demo` if the block alone isn't enough.

### Dependencies
- **D-07:** `next` goes to 16.4.6 (16.5.2 was a day old, inside the package manager's release-age guard, and 16.4.5 already clears every advisory) and `sharp` to 0.35.6, Node images to 24.24.0, Keycloak to 26.8.3, Caddy to 2.11.9, Mailpit to 1.35.1, all `@strapi/*` to 5.66.0. Exact versions, no ranges.
- **D-08:** An override stays only while the tree still resolves a vulnerable version without it.
- **D-09:** `fast-xml-parser` stays on 4.x. The white-space limit removes the reachable hang; the major upgrade is recorded, not done.
- **D-10:** Anything left in `pnpm audit` is accepted by name with its exposure, never silently.

### Backend
- **D-11:** Multipart bodies are refused before parsing on every path that takes no file, and each route that takes files gets a limit close to its own documented maximum.
- **D-12:** The LMS limiter drops the table lock and keeps its budgets, window and answers unchanged.

### Identity
- **D-13:** The committed realm turns on brute-force protection and a password policy. Local fixtures keep working without weakening what the showcase and Demo render.

### CI
- **D-14:** Actions are pinned by commit, images by digest, and workflows get `permissions: contents: read`. The audit step fails only on advisories that are not on the accepted list. CI itself can't be proven until GitHub runs jobs again.

### Test suites
- **D-15:** C2 is already in the code (line endings, the capture tool's path, the Windows skips and the attestation refresh). No Windows machine is available, so "0 failures on Windows" stays unproven.
- **D-16:** C3 is done only if its own preconditions hold when its plan starts, and is otherwise deferred with the reason.

### Validation
- **D-17:** The `next` and Strapi upgrades pass under every test of their suites, so "Validation scope" rule 6 calls for the full backend, CSRM E2E and LMS E2E suites. Each runs once, on the final code commit. Plans run targeted tests until then.

### Implementer's discretion
- File layout, names and test placement.

</decisions>

<canonical_refs>
## Canonical References

- `SECURITY_TASK.md`, `docs/security/dependency-audit-platform-phase-02.md` - the findings
- `.planning/workstreams/platform/phases/02-security-review/02-VERIFICATION.md`, `02-COVERAGE.md` - order and accepted risks
- `docs/security/phase-08-residual-risks.md`, `web-headers.md`, `strapi-http-hardening.md` - accepted risks to rewrite
- `docs/agents/test-suite-review-prompt.md`, C2 and C3
- `infra/demo/README.md`, `docker/README.md`, `apps/backend/README.md`
- `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md`, `0005-midpoint-identity-engine-and-strapi-scim.md`
- `SingleAgentPrompt.md`, "Validation scope"

</canonical_refs>

<code_context>
## Existing Code Insights

- `apps/backend/config/middlewares.ts` orders the body middlewares; `lms-import-body.ts` is the pattern for a per-route multipart limit.
- `docker/showcase/lib.mjs` holds the showcase's pure logic with tests in `docker/showcase/tests/lib.test.mjs`; `renderRealm` is the one route into a non-developer realm.
- `apps/backend/src/iam/demo/bootstrap-cli.ts` runs inside the backend container for bootstrap steps.
- `docker/midpoint/e2e/journey-*.mjs` pins the Keycloak version in contracts and evidence.

</code_context>

<deferred>
## Deferred Ideas

- `fast-xml-parser` 5.x, and a separate AWS role for parameter reads.
- Image scanning and SBOMs in CI: no scanner is installed and CI isn't running.

</deferred>

---

*Phase: 3-Hardening*
*Context gathered: 2026-12-16*
