# Phase 8 Exit Evidence

Phase 8 (Enrolment, exam links and admin authoring) of the `lms` workstream. Validation is targeted (`SingleAgentPrompt.md`, "Validation scope"; D-21 as amended). **This is a targeted pass, not a full gate.** Phase start: `734a6ad3` (planning commit). Final code commit checked: see "Phase union".

## Success criteria

| # | Criterion (ROADMAP Phase 8) | Evidence | Status |
|---|---|---|---|
| 1 | A visitor who is not signed in submits an enrolment on the public enrolment page, choosing from the public campuses and classes. | 08-02: `e2e/enrol.spec.ts` 10/10 per theme (EdBright and BProton, 1440 and 375) on the loopback fixture; enrolment feature unit 8/8; related unit 223/223. 08-03 and 08-07: public campus and class reads and the create route in the LMS matrix and `lms-endpoints-approval`. | True (automated). |
| 2 | An administrator approves a pending enrolment, and the person becomes an IdamBox User who reaches Keycloak through ADR 0002 and holds the Student birthright. | 08-07: the approval panel (pending lead only, axe 0), `lms-endpoints-approval` integration in the phase union below: one linked IdamBox User with exact initial identity values and no explicit roles (the Student birthright is implicit), the ADR 0002 provisioning seam (stubbed) rolling back on failure, audit rollback, and admission refusals. | True: server path automated, live journey (P8-06) run on 2026-11-17 against a local Keycloak; see "Live approval journey" for two findings about the learner's first sign-in. |
| 3 | The holder of an exam link sits one test through `exam/[token]` with a Strapi-issued, single-test, short-lived exam-attempt token, and that token opens no other test and no signed-in page. | 08-04/08-05: token unit, `lms-exam-links` and `lms-exam-redemption` integration on SQLite and PostgreSQL (678/678 at 08-05), second test unreachable, uniform 404 for every unusable token, no bearer and no session. 08-06: `e2e/exam-link.spec.ts` 88/88 per theme on fixtures and 2/2 per theme against real Strapi with a backend-issued link. 08-10: admin assign, send, resend and revoke live. | True (automated, plus the live admin half). |
| 4 | With LMS enabled, Strapi admin offers online-test authoring, DOCX import, OMR import, test assignments and the `math-markdown` custom field, with their LLM calls through the CSRM provider layer and settings from config; with LMS disabled, none is registered. | 08-07 (`math-markdown`, panel, menu links by action), 08-08 (authoring, DOCX), 08-09 (OMR), 08-10 (assignments), each with an LMS-off 404 test and a live browser check. DOCX enrichment calls the shared compatible client under `LMS_AI_DOCX_*`. OMR settings `LMS_AI_OMR_*` go through the same parser; recognition is unavailable on every setting because the shared client is text-only, and manual entry works (08-09 decision 1). | True, with the OMR note. |

## Live approval journey

**Run on 2026-11-17 at `cf4fccc7`** (the Phase 8 product code is unchanged since `094a4774`; HEAD adds other workstreams' merges). The protected local env files were not read or changed. Instead, Strapi and `apps/lms` ran from a launch script outside the repository that set every value in the process environment: throwaway random app keys and secrets, `IDAMBOX_APP_LMS_ENABLED=true`, `IDAMBOX_SEED_LMS=true`, `IDAMBOX_SEED_LMS_UAT=true`, `IDAMBOX_KEYCLOAK_PROVISIONING=true`, `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true`, `KEYCLOAK_TOKEN_CLIENT_IDS=idambox-csrm,idambox-lms` with the application map, the stub mailer, and on the web side `LMS_AUTH_OIDC_ENABLED=true` and `LMS_DEV_IDENTITY=false`, with the committed local client secrets from `docker/keycloak/import/idambox-realm.json`. Strapi used a copy of the SQLite development database. Keycloak 26.6.1 (`start-dev --import-realm` on the committed realm) and Mailpit ran as throwaway containers on their own network, because the `iam` project's fixed container names were held by the operator's stopped showcase stack, which was left untouched. Everything was stopped and removed afterwards; no flag was turned on in any file, and no `.env.example` changed.

Strapi logged "Keycloak user provisioning is enabled" and "Keycloak access-token verification is enabled ... the development identity header is ignored".

| Step | Result |
|---|---|
| 1. Submit an enrolment on `/enrol` (not signed in), North Learning Centre | Confirmation shown; `POST /api/v1/lms/enrolments` 200. |
| 2. Approve it in Strapi admin (Content Manager, LMS Enrolment, approval panel, confirmation dialog) | `POST /lms/enrolments/{id}/approve` 200, 95 ms; status APPROVED; toast "Enrolment approved. The learner can sign in with their Student access." |
| 3. Keycloak account (ADR 0002) | One Keycloak user, username and email equal to the contact email, enabled, required action `UPDATE_PASSWORD`; its id is the IdamBox User's `externalSubject`; the IdamBox User is active with no explicit roles. |
| 4. Password setup | **No product flow reached the learner (finding F1).** A test password set on the IdamBox User in admin reached Keycloak through the ADR 0002 mirrored write (credential `password`, required actions cleared). |
| 5. Sign in to `apps/lms` | Keycloak login for client `idambox-lms`, then a `VERIFY_PROFILE` step asking for first and last name (**finding F2**), then `/dashboard`. |
| 6. Student pages through the birthright | Dashboard "Welcome back, Avery Live" with Student navigation only (Dashboard, My Classes, Profile) and the empty classes state; My Classes empty state; Profile shows the Keycloak-managed identity and the Learner profile with campus North Learning Centre; `/marking` shows "Marking unavailable". Every Strapi call under token verification returned 200: `me/access?application=lms`, `lms/me/membership`, `lms/classes`, `lms/me/profile`. |

The optional exam-link step was not repeated live: 08-06 ran it against real Strapi with a backend-issued link (2/2 per theme), and 08-10 checked send, resend and revoke live.

**Findings for the operator** (they do not falsify criterion 2 or ENR-02, but the learner's first sign-in does not yet work without an administrator):
- **F1, no password setup for an approved learner.** `/enrol` tells the visitor the centre "sends sign-in details by email", but approval creates the Keycloak account with `UPDATE_PASSWORD` and sends nothing. The existing password-setup email (`apps/backend/src/iam/password-setup/`) serves only IdamBox Users from an identity source, and the realm has `resetPasswordAllowed: false`, so the learner cannot set a password on their own. P8-05 said "no backend change to the approval itself", so this is recorded here rather than changed in an evidence plan.
- **F2, names not mirrored.** Approval writes `displayName` but not `firstName` and `lastName` (`apps/backend/src/lms/enrolment/approve.ts`), so Keycloak asks the learner for both on first sign-in.

## Phase union

**Change set** (`git diff --name-only 734a6ad3..HEAD`): 94 files in `apps/backend/src`, 43 in `apps/backend/tests`, 25 in `apps/lms/src` and 3 in `apps/lms/e2e`; `docs/references/specification.json` and `served-operations.json`; the generated CSRM client type (`apps/csrm/src/lib/api/generated/schema.d.ts`, contract regeneration in 08-05); both apps' Playwright configs; the Phase 4 contract checker; the three `lms-` contract-gap records; and `pnpm-lock.yaml`. `docker/` and `docs/iam-self-service-early-research/` came from other workstreams' merges.

**Backend union, once at `094a4774`** (the final product code; `e007ca3e` after it changes one test file only) (build steps kept, `--test-concurrency=1`). This was every backend test file Phase 8 added or changed, plus the CSRM `authorization-matrix` and `lms-endpoints-approval` integration files: 39 files. The result was 2324 tests: **2317 pass, 1 fail, 6 skipped**, in 15 min 8 s.
- **The failure** was `lms-endpoints-contract` "mounted LMS routes equal the ledger". Its expected route tables predated the 08-05 exam operations and the 08-08/08-09/08-10 admin routes, and the file was in neither the 08-05 nor the 08-08 selection. Its `/admin` alias probe also failed whenever an admin build existed, because Strapi then serves its admin shell for unknown `/admin/*` GETs. That was proven by re-running with the git-ignored `dist/build` moved aside: 83/83. Fixed in `e007ca3e` (expected tables taken from the approved records and the contract checker; the probe accepts only the HTML admin shell). The whole file was re-run with the admin build present: **84/84**.
- **The six skips are all PostgreSQL cases** (approval ×3, exam link lifecycle, public exam redemption, UAT Tutor journey): "Disposable PostgreSQL gate is not configured". Their credentials live in the protected docker env file. A skip is not a pass, so they were not run on 2026-11-16.
- **PostgreSQL re-run, 2026-11-17 at `cf4fccc7`:** the disposable `iam_pg_gate` service (tmpfs) was started with throwaway credentials set in the shell (no env file read), with `LMS_PG_GATE_REQUIRED=true`. Files: `lms-endpoints-approval`, `lms-exam-links`, `lms-exam-redemption`, `lms-uat-scenario`, `lms-domain-development-people`, `lms-domain-model` (unit), `lms-omr-routes`, `lms-assignments-admin`. Result: **143 tests, 143 pass, 0 fail, 0 skipped** in 21 min 53 s, including all six cases skipped above (approval local transaction, create-only remote identity, production identity boundary; exam link lifecycle; public exam redemption; UAT Tutor journey) plus the development-people and practice-retry PostgreSQL cases. The gate was stopped afterwards.

Earlier per-plan selections whose files did not change after they passed were not repeated: LMS web unit and E2E (08-02, 08-06; `apps/lms` untouched since), and both `api:check`s (08-05; contract unchanged since).

## CSRM Phase 8 performance re-run

`pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` at `e007ca3e`, 2026-11-16 00:26–00:29. The machine was quiet: no dev server, test run or build in progress (checked ports 1337/3000/3001 and processes first). Result: **12 passed (3.1 min), no budget breach.** It ran once, because nothing looked noisy. Medians of five samples, from `apps/csrm/.tmp/performance/baseline-desktop.json` (git-ignored):

| Route | Actor | Delivered JS / budget (bytes) | TTFB (ms, budget 500) | LCP (ms, budget 2,500) |
|---|---|---|---|---|
| `/app` | Requestor | 232,651 / 300,000 | 20.8 | 460 |
| `/app/requests` | Requestor | 265,222 / 300,000 | 17.8 | 172 |
| `/app/requests/{documentId}` | Requestor | 292,497 / 300,000 | 15.4 | 468 |
| `/app/questionnaires/{documentId}` | Requestor | 367,304 / 500,000 | 15.8 | 452 |
| `/app/notifications` | Requestor | 243,216 / 300,000 | 16.2 | 140 |
| `/app` | Security Analyst | 232,651 / 300,000 | 18.3 | 468 |
| `/app/review/assessments/{documentId}` | Security Analyst | 438,164 / 460,000 | 19.5 | 476 |
| `/app/risks` | Security Analyst | 273,925 / 300,000 | 21.3 | 180 |
| `/app/risks/{documentId}` | Security Analyst | 265,943 / 300,000 | 15.9 | 444 |
| `/app/reports/risk-exposure` | Security Analyst | 259,782 / 300,000 | 18.3 | 468 |
| `/app/admin/controls` | Security Analyst | 254,673 / 300,000 | 16.2 | 464 |

Phase 8's shared-backend request-path additions are three anchored path tests per request: the 08-05 exam paths in `idambox-app-enabled`, the 08-08 authoring boundary, and the 08-09/08-10 admin path boundary. Every TTFB median stays under 22 ms, under 5% of its budget. Delivered JavaScript is a CSRM build property that Phase 8 did not change; the closest to its budget is `/app/requests/{documentId}` at 97.5%, and CSRM owns that watch item.

## Not run in full

## Re-check at HEAD after other workstreams' merges

Between `e007ca3e` and `cf4fccc7` the CSRM workstream merged its Phase 17.x work: CSRM services and routes, `policies/csrm-authorization.ts`, the shared HTTP harness, `lms-endpoint-runtime.ts`, LMS transport and domain tests, and large additive changes to `specification.json`. No LMS source file changed. On 2026-11-17:
- `pnpm --dir apps/lms api:check` first failed (LMS declarations stale after the CSRM contract additions). LMS regenerated only its own client; the delta is CSRM-only, no LMS operation changed. Then LMS `api:check` clean, LMS `typecheck` passes, CSRM `api:check` clean.
- Backend selection at HEAD: `lms-authorization-matrix`, `lms-endpoints-contract`, `lms-transport-contract` (unit), `lms-transport-identity` (unit and integration), `keycloak-provisioning` (unit): **782 tests, 782 pass, 0 fail, 0 skipped** in 4 min 28 s. The PostgreSQL files above also ran at HEAD.

The CSRM Phase 8 performance spec was not re-run: Phase 8 changed no shared request path since its 2026-11-16 run, and the later shared changes belong to the CSRM workstream's own gate.

## Not run in full

Full backend suite, full CSRM E2E, full LMS E2E (by design; Phase 9 closes the milestone with them). LMS web unit and E2E were not re-run (no `apps/lms` source change since 08-06 passed, apart from the regenerated declarations, which the typecheck covers).

## Gap closure (08-12..08-19)

Run 2026-11-18 on branch `lms` (single-agent session). Plans 08-12 to 08-19 each recorded their own targeted validation in their summaries; this section is 08-20's exit for the whole round.

**Change set.** The plan's `GAP_BASE` (`91451240`, the commit that added the gap plans) precedes `a51b05f6`, the merge of the default branch, so `git diff --name-only $GAP_BASE..HEAD` also lists other workstreams' merged work (68 CSRM files). The gap round's own change set is `git diff --name-only 45a36bac..HEAD` (from this session's start): 51 files under `apps/backend`, 28 under `apps/lms`, 1 under `apps/csrm` (the regenerated `src/lib/api/generated/schema.d.ts`, amendment 2), `docker/.env.example`, `docker/docker-compose.yaml`, `docker/keycloak/import/idambox-realm.json`, `docs/references/specification.json`, `docs/references/idambox-datamodel.jdl`, the contract-gap record `lms-enrolment-approval-amendment-2.md` (plus planning files) and `scripts/lms/check-phase4-contract.mjs` with its test. `git log HEAD..main -- apps/backend` and `HEAD..origin/main` were empty, so nothing was merged.

### Backend union (Task 1)

The plan's 34 files plus `lms-transport-contract.unit`, `lms-token-binding.unit` and `http-hardening.integration` (reached by amendment 2 and 08-19), run once at `2cc21984` with the disposable PostgreSQL gate (throwaway shell credentials, `LMS_PG_GATE_REQUIRED=true`). TAP in `apps/backend/.tmp/gap-union.tap` (git-ignored).

| Result | Value |
|---|---|
| Tests | 2,039: 2,036 pass, 3 fail, 0 skipped |
| Duration | 3,200 s |
| Failure | `lms-endpoints-enrolment.integration`, two limiter cases (and their parents), PostgreSQL only |

The failure was in the test, not the product: node-pg reads PostgreSQL `timestamp` columns as host-local time (this host is AEDT), and the cases compared bucket `expiresAt` with exact UTC instants. The file's runtime uses PostgreSQL whenever the gate is configured and had never run on it before. It passed 29/29 with `TZ=UTC`. The fix (`f3aeb01c`) converts the read back to UTC wall time on PostgreSQL. The file then passed 29/29 on PostgreSQL with the host time zone and 29/29 on SQLite. The limiter writes UTC strings and compares them in SQL, so it is unaffected. Neither the file nor the limiter changed in the gap round.

PostgreSQL cases in the union (19 distinct both-engine tests plus the whole `lms-endpoints-enrolment` file): development people (three), approval create-only remote identity, approval local transaction, approval password-setup email, approval production identity boundary, exam link amendment 1, exam link lifecycle, both limiter suites, people model (LMS on and off), practice retry storage, public buckets, public classes with campus, public exam redemption, the UAT scenario, the whole LMS model on a real boot, and no class linked without the UAT seed. The two authorization matrices have no PostgreSQL variant.

Contracts and types: `pnpm --dir apps/csrm api:check` and `pnpm --dir apps/lms api:check` clean; LMS typecheck passes; CSRM typecheck passes (its generated client changed); `node scripts/lms/check-phase4-contract.mjs --contract` "contract verified"; its own tests 99/99.

### LMS web and CSRM performance (Task 2)

| Check | Result |
|---|---|
| `apps/lms` lint (semantic-style guard) | 0 violations |
| LMS unit | `vitest related` could not resolve the change list (it reported "No test files found" for the parenthesised route-group paths), so the whole LMS unit suite ran instead: 71 files, 1,310 passed |
| `e2e/enrol.spec.ts` (loopback fixture), EdBright / BProton, 375 and 1440 | 12/12, 12/12 |
| `e2e/exam-link.spec.ts` + `e2e/online-test-player.spec.ts` (journey fixture) | 100/100, 100/100 |
| real-backend `e2e/exam-link.spec.ts` (`LMS_E2E_REAL_BACKEND=1`) | 2/2, 2/2 |
| CSRM `e2e/performance.spec.ts` (`performance.spec.ts`), quiet machine | 14/14, no budget breach |

The performance spec ran because 08-19 adds `global::lms-authoring-body` and its restore step to the shared middleware chain (a method, path, media-type and header test on every request), and 08-15's resend route registers at boot. Medians from `apps/csrm/.tmp/performance/baseline-desktop.json`:

| Route | Actor | Delivered JS (budget) | TTFB ms (budget) | LCP ms (budget) |
|---|---|---|---|---|
| `/app` | Requestor | 234621 (300000) | 23 (500) | 464 (2500) |
| `/app/requests` | Requestor | 267461 (300000) | 17.199999928474426 (500) | 164 (2500) |
| `/app/requests/{documentId}` | Requestor | 297947 (300000) | 14.5 (500) | 460 (2500) |
| `/app/questionnaires/{documentId}` | Requestor | 368842 (500000) | 16.699999928474426 (500) | 464 (2500) |
| `/app` | Security Analyst | 234621 (300000) | 19.09999990463257 (500) | 480 (2500) |
| `/app/review/assessments/{documentId}` | Security Analyst | 393517 (460000) | 19.399999976158142 (500) | 468 (2500) |
| `/app/assessments/{documentId}` | Requestor | 280506 (300000) | 19.299999952316284 (500) | 456 (2500) |
| `/app/assessments/{documentId}/history` | Requestor | 241662 (300000) | 16.200000047683716 (500) | 436 (2500) |
| `/app/risks` | Security Analyst | 285569 (300000) | 22.899999976158142 (500) | 200 (2500) |
| `/app/risks/{documentId}` | Security Analyst | 271326 (300000) | 15.600000023841858 (500) | 448 (2500) |
| `/app/reports/risk-exposure` | Security Analyst | 261862 (300000) | 18.5 (500) | 480 (2500) |
| `/app/admin/controls` | Security Analyst | 256410 (300000) | 16.700000047683716 (500) | 452 (2500) |
| `/app/notifications` | Requestor | 245578 (300000) | 14.200000047683716 (500) | 144 (2500) |

Every TTFB median is under 24 ms against a 500 ms budget; delivered JavaScript is unchanged by this round (a CSRM build property).

## Gap-closure live journey

Run 2026-11-18 at `2cc21984` (product code), as on 2026-11-17 and never through an env file. Strapi (`pnpm develop`) and `apps/lms` (`next dev`) ran from launch scripts in the session scratchpad with every value in the process environment: throwaway random app keys and secrets, LMS on with the LMS and UAT seeds, Keycloak provisioning and token verification on (`KEYCLOAK_TOKEN_CLIENT_IDS=idambox-csrm,idambox-lms` and its application map), the stub mailer, `LMS_PUBLIC_URL=http://localhost:3001`, `LMS_PUBLIC_TRUSTED_PEERS` for loopback, a copy of the SQLite development database under `apps/backend/.tmp/`, and on the web side OIDC on, the development identity off, and the committed local client values from the realm file. Keycloak 26.6.1 (`start-dev --import-realm` on the committed realm, which now includes the amendment 2 redirect URI) and Mailpit ran as throwaway containers (`gap-keycloak`, `gap-mailpit`) on a private network `gap-live`, apart from the operator's stopped stacks. Two temporary `.claude/launch.json` entries started the servers and were reverted. Everything was removed afterwards (containers, network, database copy); no `AGENTS.md` or `CLAUDE.md` was left in `apps/lms`.

| Step | Result |
|---|---|
| 1. `/enrol` signed out, choose North Learning Centre | Its class list shows "LMS Development Class A" (08-16); submit gives "Thank you, your enrolment has been received"; public reads and `POST /api/v1/lms/enrolments` 200. |
| 2. Approve in Strapi admin (double-click on "Confirm approval") | Exactly one `POST /lms/enrolments/{id}/approve`, 200 (08-14); status APPROVED. Log: `lms.enrolment.password_setup_email`, trigger approval, outcome `sent`, document ids only. The toast was not captured before it closed; the outcome is in the response (`passwordSetup`) and the log. |
| 3. Keycloak's email | Mailpit holds "Update Your Account" to the contact address. Its action token names `azp` idambox-lms, the `/sign-in` return URI and a 72-hour lifetime. |
| 4. Set the password from the link | "Update Password", then "Account updated"; "Back to Application" links to `http://localhost:3001/sign-in`. |
| 5. Sign in | Keycloak login for `idambox-lms`, then straight to `/dashboard`, with no "Update Account Information" step. The Keycloak user has first name and last name, no required actions, email verified. |
| 6. Student pages | Dashboard, My Classes and Profile render with Student navigation only (Dashboard, My Classes, Profile); Profile shows the name from Keycloak and campus North Learning Centre; no console errors. Every Strapi call 200: `me/access?application=lms`, `lms/me/membership`, `lms/classes`, `lms/me/profile`. |
| 7. Resend from the panel | Found that the side-panel wrapper (`src/admin/app.tsx`) mounted the panel for PENDING only, so the 08-15 resend never showed. Fixed (`ab2cd56a`; admin build passes): an APPROVED entry gets a "Password setup" panel. Then "Resend password email" sent a second email (`POST .../password-setup` 200, "A password setup email was sent."), and an immediate second resend showed "A password setup email was sent less than a minute ago. Try again shortly." Mailpit then held two emails. |

### Criteria after the gap round

| # | What the gap round changed and proved |
|---|---|
| 1 | Classes link to campuses, so `/enrol` lists a campus's classes (08-16; live step 1); visitors get their own rate-limit budgets behind a trusted peer, and refusals are calm (08-12). |
| 2 | An approved learner gets the lead's names and Keycloak's password-setup email after commit, sets their own password and signs in straight to the dashboard (08-15, amendments 1 and 2; live steps 2 to 7); admin pages read Strapi's real error status, and one confirmation sends one approval (08-14). |
| 3 | Exam links are delivered through the Resend transport outside the stub (08-13); a resend kills every live link and a send after submit is refused (08-17); untimed links count down to their end with exam wording (08-18); real-backend exam link 2/2 per theme. |
| 4 | Authoring saves up to 4 MiB on their own route; DOCX enrichment sends only order and body (08-19); with LMS off the admin extensions stay unregistered (existing cases in the union). |

### Not run in full (gap round)

Full backend suite, full CSRM E2E, full LMS E2E and CSRM unit tests. CSRM had no source or shared-package change; its regenerated client is covered by its typecheck and `api:check`. Phase 9 runs these in full when the milestone closes.

### Review findings not planned (deferred to Phase 9)

Warnings:
- A-WR-02: with LMS off, non-canonical exam paths answer 403.
- A-WR-03: `createMany` bypasses the delivery-field guard.
- A-WR-04: no send before the test window opens; the refusal is an opaque 404.
- B-WR-02: DOCX import drops option image references.
- B-WR-03: no delivery-mode or order controls; offline tests become unsaveable after edits.
- B-WR-04: deleting a test orphans its assignments and tokens.
- B-WR-06: the offline exam date defaults to the UTC date.
- B-WR-07: MathInput echoes external changes into onChange and undo.
- B-WR-08: the assignment candidate lookup swallows every error.
- B-WR-10: impossible-state guard in `parseConfirmBody`.
- C-WR-06: exam-link tests with images cannot be answered, and there is no warning before start.

Infos: A-IN-01, A-IN-02, A-IN-04, A-IN-05 (CSRM-side, also for the CSRM workstream), A-IN-06, B-IN-01 to B-IN-15 (B-IN-01, B-IN-02, B-IN-03, B-IN-04, B-IN-05, B-IN-06, B-IN-07, B-IN-08, B-IN-09, B-IN-10, B-IN-11, B-IN-12, B-IN-13, B-IN-14, B-IN-15), C-IN-01, the confirmation-link half of C-IN-02 ("Go to sign in" after submission), C-IN-03, C-IN-04, C-IN-05, C-IN-06 (the extra session read per exam save that C-CR-01's note mentions) and C-IN-07.

Suggestions not taken, because the approved records decide otherwise: A-CR-01's pre-transaction mail check (the Issue rule keeps mail after commit) and A-WR-05's broader non-online refusal (amendment 1 refuses only SUBMITTED).

Handoffs: to `csrm`, its regenerated client gains one optional LMS field (`LmsAdminApproveEnrolmentResponse.data.passwordSetup`, amendment 2); to `demo`, the showcase realm renderer (`docker/showcase/lib.mjs`) should add `${LMS_PUBLIC_URL}/sign-in` to the `idambox-lms` client's redirect URIs (amendment 2, question 1).
