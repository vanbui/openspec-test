---
phase: "05"
slug: "apps-lms-shell"
workstream: lms
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
block_on: high
register_authored_at_plan_time: true
created: "2026-11-12"
---

# Phase 5 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

The register is the union of the `<threat_model>` blocks in 05-01..05-07 (T-05-SC appears in every plan and is listed once). Every threat has the disposition `mitigate`. ASVS level 1 with the register authored at plan time, so each mitigation was verified at file and test level against HEAD `56080b2f`. No new threats were scanned for. The goal verification (`05-VERIFICATION.md`), UAT (`05-UAT.md`) and code review (`05-REVIEW.md`, all eight findings fixed in `bc9b7573`) cover the behaviour around them.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Browser → `apps/lms` server | Session cookies, return paths and route parameters arrive from the browser; pages render as Server Components | Auth.js session cookie (encrypted, private), class identifiers |
| `apps/lms` server → Keycloak | OIDC sign-in, refresh and logout for client `idambox-lms` | Authorization code, access, refresh and ID tokens (server only) |
| `apps/lms` server → Strapi (`/api/v1/lms/*`) | Typed client with the caller's bearer token; Strapi enforces Function API grants and `lms-record-scope` | Per-user access token; private class, module and membership data |
| Development identity bridge | Local development sign-in as a D-27 person, without Keycloak | Attested development identity (development builds only) |
| Phase evidence and approval records | Batch manifest, evidence validator and capture artefacts that decide whether the phase is accepted | Digests, approvals, test counts |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation (evidence) | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-05-01 | Elevation | Approval state | high | mitigate | `scripts/lms/verify-phase5-contract-batch.mjs` requires an attributable `APPROVE`, `wholeBatch: true` and confirmed batch, record, control and plan digests before `--approved` passes; approval recorded at HEAD cannot be rewritten | closed |
| T-05-02 | Tampering | Review drift | high | mitigate | Same verifier binds baseline files, plan task behaviour digests and every working-tree change to an observation or integration ("Unlisted or unexplained working-tree drift"); negative controls in `verify-phase5-contract-batch.test.mjs` | closed |
| T-05-SC | Tampering | Dependencies | high | mitigate | `apps/lms` consumes workspace packages (`@idambox/web-auth`, `@idambox/design-tokens`, `@idambox/strapi-client`); `scripts/lms/check-package-boundaries.test.mjs` guards the boundaries; no new registry dependency in the phase | closed |
| T-05-04 | Information disclosure | Typed transport | high | mitigate | `apps/lms/src/lib/api/server-client.ts` is `server-only`, sets `Cache-Control: private, no-store` and `cache: 'no-store'` per request; two-user isolation in `e2e/scope-isolation.spec.ts` ("simultaneous people never share a cached page…") | closed |
| T-05-05 | Tampering | Theme/build inputs | medium | mitigate | `packages/design-tokens/theme.mjs` `resolveLmsTheme` accepts only `edbright`/`bproton` and throws otherwise; `next.config.ts` freezes it at build; `scripts/verify-theme-builds.mjs` proves a changed runtime value does not alter a build | closed |
| T-05-07 | Spoofing | Session/development mode | high | mitigate | `apps/lms/src/lib/auth/runtime.ts`: OIDC and development flags are mutually exclusive, the compiled `NODE_ENV` must match the runtime, development needs `LMS_ENVIRONMENT=development` and a production build needs runtime attestation; E2E "a forged development identity is ignored by the production build" | closed |
| T-05-08 | Information disclosure | Session cookies and logout | high | mitigate | `apps/lms/src/lib/auth/cookies.ts` namespaces the whole Auth.js cookie family under `lms.` with `__Secure-`/`__Host-` prefixes; tokens stay server side; E2E "sign-out removes the private session and body without a redirect loop" | closed |
| T-05-09 | Elevation | Return paths and refresh | high | mitigate | `apps/lms/src/lib/auth/return-to.ts` allowlists shell routes plus one opaque class id; `proxy-refresh.ts` single-flight refresh fails closed; E2E "a failed refresh ends the session once…" and the WR-01 retry case | closed |
| T-05-10 | Elevation | Self-membership handler | high | mitigate | `apps/backend/src/lms/http/membership.ts` requires the admitted LMS grant for the exact operation, a membership scope decision with no params or projection, a non-service caller and no body or selector; route carries `idambox-app-enabled`, `idambox-function-api` and `lms-record-scope` | closed |
| T-05-11 | Information disclosure | Membership response/cache | high | mitigate | Response is `{ hasStudentEnrolment: boolean }` only, with `private, no-store` and `Pragma: no-cache`; strict schema validation via `validateLmsInput`; LMS client parses with `membership-schema.ts` | closed |
| T-05-12 | Tampering | Contract drift | high | mitigate | Batch verifier binds the operation coverage digest to `lms-shell-membership.md` and keeps `NO_CHANGE` paths (CSRM catalogue, core content types) frozen; spec/catalogue/matrix tests ran in the 05-04 and 05-07 gates (`05-EVIDENCE.md`) | closed |
| T-05-13 | Tampering | Visual evidence | high | mitigate | `scripts/lms/capture-phase5-csrm-visual.mjs` pins seed, clock, browser, fonts and viewports and requires two stable captures per cell (controls in its test file) | closed |
| T-05-14 | Information disclosure | Capture artifacts | medium | mitigate | Captures use fixed non-secret test actors and write under git-ignored `apps/lms/.tmp/` (`apps/lms/.gitignore`) | closed |
| T-05-15 | Tampering | Contrast assertions | high | mitigate | `packages/design-tokens/fixtures/theme.spec.ts` measures both themes "with no contrast exceptions" and asserts `axe.violations` empty; BProton tokens are in the batch's frozen `NO_CHANGE` set | closed |
| T-05-16 | Elevation | Navigation/direct record requests | high | mitigate | Navigation is UX only; Strapi `lms-record-scope` stays authoritative; E2E "two Students in different classes cannot read each other's class or modules" opens foreign class URLs directly | closed |
| T-05-17 | Information disclosure | RSC models/cache | high | mitigate | Feature services (`features/classes/classes-service.ts` etc.) map to allowlisted presentation models; request-local private fetches (T-05-04) | closed |
| T-05-18 | Tampering | Meeting links and returned content | high | mitigate | `safeMeetingUrl` in `classes-service.ts` accepts only `https:` URLs with a host and no credentials or whitespace; descriptions render as escaped text (no `dangerouslySetInnerHTML` in `apps/lms/src`) | closed |
| T-05-19 | Elevation | Cross-user/application journey | high | mitigate | `e2e/scope-isolation.spec.ts`: independent contexts, Tutor link scope, foreign-application token refused without private content, disabled person and disabled application refused on every route; `e2e/csrm-token-regression.spec.ts` | closed |
| T-05-20 | Tampering | Acceptance evidence | high | mitigate | `scripts/lms/verify-phase5-evidence.mjs` re-runs the batch verifier and refuses borrowed or missing evidence (controls in its test file) | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

### Observations from this audit (non-blocking)

1. **The evidence controls are refusing at HEAD, as designed (T-05-02, T-05-20).** The operator commit `56080b2f` (package renames, `LMS_DEV_IDENTITY=true` in `apps/lms/.env.example`, 28 files) postdates the approved batch. `verify-phase5-contract-batch.mjs --approved` refuses with "Unlisted or unexplained working-tree drift: .claude/launch.json", and `verify-phase5-evidence.mjs` refuses because the batch does not verify. This is the fail-closed behaviour T-05-02 asks for, not a missing mitigation. Phase 5 cannot be accepted until the commit is recorded as a batch integration (as PR #31 was in amendment 10), which needs the operator's whole-batch approval.
2. **`LMS_DEV_IDENTITY=true` is now the committed default (operator decision, `56080b2f`).** T-05-07 still holds: `resolveRuntimeMode` returns `unavailable` for a production build without runtime attestation, when `LMS_ENVIRONMENT` is not `development`, or when OIDC is also enabled. Copying `.env.example` to a deployed environment therefore cannot enable the bridge. The Keycloak flag (`LMS_AUTH_OIDC_ENABLED`) stays `false`.

---

## Accepted Risks Log

No accepted risks.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-11-12 | 19 | 19 | 0 | lms pilot (secure-phase, ASVS L1, block on high) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-11-12
