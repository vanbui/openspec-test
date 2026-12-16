# Phase 2: Security review - Context

**Gathered:** 2026-12-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Review the code that remains after cleanup and write down its security weaknesses, each with code evidence, a severity and the change that would fix it. The phase reports. It fixes nothing: Phase 3 (Hardening) does that from this phase's list.

</domain>

<decisions>
## Implementation Decisions

The session ran unattended, so each open question took the option that best fits the repository's own documents.

### Scope
- **D-01:** The review follows `prompt.SAST.md` (code) and `prompt.SCA.md` (dependencies and images). They were added to the repository for this purpose.
- **D-02:** `docker/`, `infra/demo`, `.github/` and `scripts/` are reviewed too, because `prompt.SAST.md` lists them. `demo` and `iam` own the first two, so their findings name the owner.
- **D-03:** No product code, configuration, dependency or test changes in this phase. A critical finding is put first in the final message, but it is still fixed in Phase 3 or by the operator's order.

### Evidence
- **D-04:** A finding needs a traced path from entry point to sink. One whose reachability can't be confirmed says so and is rated one level lower.
- **D-05:** Every Critical, High and Medium finding is re-read from the code a second time, looking for the control that would disprove it, before the list is final. A finding may be confirmed with a throwaway probe outside the repository or against the local stack. Probes are not committed.
- **D-06:** What was reviewed is recorded by area, with the method (read in full, searched by pattern, or sampled). Code that was only searched or sampled is named as such. About 500,000 lines can't all be read line by line, so the trust boundaries are read and the rest is searched.

### Records
- **D-07:** Code findings go in `SECURITY_TASK.md` at the repository root, in the prompt's format. Dependency findings go in `docs/security/dependency-audit-platform-phase-02.md`, beside the Phase 8 audit.
- **D-08:** The accepted-risk records (`docs/security/`, ADRs 0003, 0004, 0005 and 0007) are checked against the code. An accepted risk is not reported again as new, but one whose control no longer holds is a finding that cites its id.
- **D-09:** Advisory ids, scores and fixed versions come only from tool output or an advisory read in this phase.

### Claude's Discretion
- How the review is split into plans, and which scripted inventories support it.

</decisions>

<canonical_refs>
## Canonical References

- `prompt.SAST.md`, `prompt.SCA.md` — Method, severity scale and output formats
- `AGENTS.md`, `CONTEXT.md` — Security model and terms
- `docs/security/phase-08-residual-risks.md`, `docs/security/strapi-http-hardening.md`, `docs/security/web-headers.md`, `docs/security/dependency-audit-phase-08.md` — Accepted risks
- `docs/adr/0003-production-only-keycloak-oidc-sign-in.md`, `0004-strapi-verifies-keycloak-access-tokens.md`, `0005-midpoint-identity-engine-and-strapi-scim.md`, `0007-app-scoped-grants-and-grant-cache.md`
- `.planning/workstreams/platform/phases/01-codebase-cleanup/01-CANDIDATES.md`, "For Phase 2 (security review)" — The lead that cleanup wrote down
- `SingleAgentPrompt.md`, "Validation scope" — Documents only, so no test run

</canonical_refs>

<code_context>
## Existing Code Insights

- **Entry points:** `apps/backend/src/api/*/routes`, programmatic admin routes (`src/lms/omr/routes.ts`, `src/lms/authoring/routes.ts`), global middlewares in `config/middlewares.ts`, Server Actions and route handlers in both web apps, `proxy.ts` in both web apps.
- **Guards:** `src/policies/` (8 policies), `src/platform/function-api-gate.ts`, `effective-grants.ts`, `grant-cache.ts`, `src/keycloak/`, `src/platform/keycloak-auth-strategy.ts`, `src/iam/scim/`.
- **Existing guard tests:** the authorization matrix and served-operations tests hold each route to its grants, which the review can rely on but must not assume is complete.
- **Tools:** no SAST, secret or image scanner is installed, and none may be installed globally. `pnpm audit` is available.

</code_context>

<deferred>
## Deferred Ideas

- Every fix: Phase 3.
- An audit step or scanner in CI: proposed to Phase 3 in the dependency record.

</deferred>

---

*Phase: 2-Security review*
*Context gathered: 2026-12-16*
