# Phase 5 local implementation research

Date: 2026-11-09. Method: repository inspection only; no network, source checkout writes, implementation or gate execution. Locked CONTEXT and approved UI-SPEC govern. Existing workspace integrations supply the needed patterns; no new integration research is required.

## Findings

| ID | Evidence | Planning consequence |
| --- | --- | --- |
| R5-01 | `packages/web-auth/src/oidc.ts`, `proxy-refresh.ts`, `return-to.ts` | Consume configuration factory, eight-hour sessions, 60-second refresh margin, browser-safe session and proxy cookie forwarding. LMS owns adapters. |
| R5-02 | Factory currently leaves cookie defaults to the consumer; CSRM uses default names; browser cookies are not isolated by port | Override the full LMS Auth.js cookie family in the app, including session, CSRF, callback, state, nonce and PKCE cookies, with LMS names; preserve security attributes, chunking/deletion and matching cookieName/salt on server token reads. Test both apps simultaneously. No package/realm contract change is planned. |
| R5-03 | `packages/strapi-client/src/client.ts` accepts generated paths and per-request headers; REST base must end in /api | Generate LMS-owned declarations from current local specification before the approved addition, then regenerate both affected clients after it. Services use /v1 operation paths and server-only transport; no page fetch or facade. |
| R5-04 | `apps/backend/src/lms/scope/membership.ts` returns distinct studentClassIds/tutorClassIds; existing class union and profile do not expose enrolment | Propose only self membership boolean. Extend existing Profile Function shared by Student/Tutor; no content type, persistent field or identity contract change. |
| R5-05 | Catalogue `function.profile.profile` is granted to both roles; existing `api.01` read and `api.02` update; academic router/controller live under lms-class | Reserve `function.profile.profile.api.03` for Read Own LMS Membership and stable OpenAPI operationId `getLmsMeMembership`. Exact attributes and response/error schemas belong to the review batch. |
| R5-06 | `packages/design-tokens/theme.mjs` exports resolveLmsTheme; current fixture knownConflicts.edbright contains five entries | Resolve IDAMBOX_LMS_THEME during config/build and freeze a literal into output. Four approved definitions and empty conflict list/remove axe allowances land together after deterministic before evidence. |
| R5-07 | `apps/csrm/package.json`, test configs, local primitives and fonts | Pin Next 16.3.6, React/DOM 19.2.4 and existing tool versions. Reuse local primitive patterns, not CSRM feature modules. EdBright uses the amended system stack; BProton uses repository fonts. |
| R5-08 | Existing ignored `.planning/tmp/`, `apps/backend/.tmp/`, `apps/csrm/.tmp/`; CSRM harness has OS-temporary consumers | Set TMPDIR/TMP/TEMP and browser artifact roots to a run-specific repository-owned ignored directory; use LMS app-local ignored build roots. Test containment, including symlinks and process temp/profile paths. Do not mutate CSRM harness or use external temp defaults. |
| R5-09 | Root packageManager pnpm 11.24.0, Node >=24.19.0 <25; macOS i7-8750H/16 GiB gate host in current state | Set pnpm_config_verify_deps_before_run=false; serialize backend dist consumers, retain unchanged budgets and record workers/host. No downloads, registry install or external OIDC service access. |
| R5-10 | Current schema supplies own profile, paginated classes/modules and effective access | Keep read-only shell bounded: preview six, page 25/max100, explicit classId module filter, text descriptions, HTTPS meeting validation. Failures/refusals are not empty results. |

## Responsibility map

Strapi owns admission, grants, self/record scope and membership computation. Shared packages own auth protocol/refresh, typed transport mechanics and semantic token definitions. LMS owns validated configuration, cookie namespace, development attestation adapter, generated declarations, response/query parsers, request-local feature services, route registry, presentation mapping and RSC. Small client components own modal navigation, pending account actions and retry only.

## Package legitimacy audit

No new package name or new remote registry source is required. Names/versions are established by tracked workspace manifests and lockfile; availability is a separate local prerequisite.

| Package group | Evidence | Disposition |
| --- | --- | --- |
| Next, React/DOM, next-auth, server-only | apps/csrm/package.json, packages/web-auth/package.json, pnpm-lock.yaml | Existing workspace dependencies; reuse exact resolved versions |
| design-tokens, web-auth, strapi-client, shared TypeScript/eslint configs | packages/*/package.json | Local workspace packages |
| Radix primitives, Lucide, class utilities, zod | apps/csrm/package.json, pnpm-lock.yaml | Copy only shell-required manifest entries with concrete purpose |
| TypeScript, Tailwind/PostCSS, Vitest/testing libraries, Playwright/axe, openapi-typescript | apps/csrm/package.json, pnpm-lock.yaml | Existing development toolchain; no download or executable registry setup |

Any missing local package/browser/runtime is BLOCKED under the network guardrail. Offline workspace linking/lockfile update may occur only within the reviewed paths. No `npx` installation or browser download is authorized.

## Out of scope

Learning journeys, roster management, learner editing, viewers, marking, public enrolment UI, source-data migration and deployment retain their later-phase dispositions. No source executable, secret, dependency tree or history is copied.

