---
phase: 17-mitigation-response-and-residual-reassessment
plan: 02
subsystem: development-identity
tags: [persona, development-seed, keycloak-fixture, adr-0004, harness, e2e-sign-in, shared-backend]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-01's persona names (D-67) and PHASE_17_BASE, recorded by the pilot in 17-PLAN-CHECK.md"
  - phase: 13-request-pick-up-and-notes
    provides: "13-07's second-analyst seed shape and the development identity header for a seeded persona"
provides:
  - "Riley Chen (riley.chen@idambox.com), seeded beside Maya and Sam behind IDAMBOX_SEED_CSRM and the development identity, with Jane's claimed-fixture logic; RISK_OWNER_PERSONA_EMAIL exported"
  - "the persona's fixed Keycloak subject 5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e03 in DEVELOPMENT_FIXTURE_SUBJECTS and the matching realm user riley.chen (the pilot's reviewed exception, ruling 2)"
  - "the web's Payroll Manager development role: fixture identity, the Requestor's grants, role-switcher option and the Continue as Payroll Manager sign-in button"
  - "signInAsPersona(page, 'Payroll Manager') in apps/csrm/e2e/helpers/persona-sign-in.ts, outside lms's fixed navigation.ts"
  - "the harness identity risk-owner (risk.owner@example.test, Requestor role only): identities.riskOwner and users.riskOwner, for every later Phase 17 integration test and the matrix's seventh caller"
  - "the production build's fixture-email scan names riley.chen@idambox.com"
affects: [17-03, 17-04, 17-05, 17-06, 17-07, 17-08, 17-09, 17-10, 17-11, 17-12, 17-13, 17-14, 17-15, 17-16, 17-17, 17-18, 17-19]

actuals:
  tokens: 11200  # chars/4 over the realised diff a3db4c41..a6db9739 (44,842 bytes of git diff)
  tasks: 2
  commits: 5  # two RED, two GREEN and one fix; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A claimed fixture persona: one $or lookup on email, username and the fixed subject, a conflict on two matches, no update while an identity source claims the user"
    - "A persona E2E sign-in in its own helper module, so lms's fixed navigation.ts never changes"

key-files:
  created:
    - apps/backend/tests/risk-owner-persona-seed.integration.test.ts
    - apps/csrm/e2e/helpers/persona-sign-in.ts
  modified:
    - apps/backend/src/keycloak/development-fixture-subjects.ts
    - docker/keycloak/import/idambox-realm.json
    - docker/README.md
    - apps/backend/tests/lms-domain-development-people.integration.test.ts
    - apps/backend/src/bootstrap/seed-assessment-navigation-lifecycle.ts
    - apps/backend/tests/helpers/strapi-http-harness.ts
    - apps/backend/tests/request-notes.integration.test.ts
    - apps/csrm/src/lib/auth/session-adapter.ts
    - apps/csrm/src/lib/auth/development-session-adapter.ts
    - apps/csrm/src/lib/auth/development-session-adapter.test.ts
    - apps/csrm/src/lib/capabilities/development-capabilities.ts
    - apps/csrm/src/components/shell/role-switcher.tsx
    - apps/csrm/src/components/shell/role-switcher.test.tsx
    - apps/csrm/app/sign-in/page.tsx
    - apps/csrm/src/lib/auth/sign-in-page.test.tsx
    - apps/csrm/e2e/production-hardening.spec.ts

key-decisions:
  - "17-02: Riley Chen is seeded with Jane's claimed-fixture logic (never Maya's plain reconcile), so an HR source that claims Riley keeps its values on every reseed"
  - "17-02: the Payroll Manager development role holds exactly the Requestor's grants; it is a development fixture label, not an IdamBox Role"
  - "17-02: the harness risk-owner identity is the one Phase 17 risk owner for integration tests; request-notes' participant case now calls as it instead of creating a colliding user"

requirements-completed: []

duration: 78min
completed: 2026-11-06
---

# Phase 17 Plan 02: The risk owner persona Summary

**Riley Chen, a seeded first-line risk owner who is not the Requestor. Riley has a fixed Keycloak subject that matches a realm user (the pilot's reviewed exception), signs in for development as `Payroll Manager` with the Requestor's capabilities, and has an E2E helper of its own. The harness gains a matching `risk-owner` identity.**

## Performance

- **Duration:** about 78 min (06:49Z to 08:07Z, 2026-11-06)
- **Tasks:** 2 of 2, both test-first
- **Files:** 18 changed (2 created, 16 modified), 469 insertions and 21 deletions since `a3db4c41`

## PHASE_17_BASE

Read from `17-PLAN-CHECK.md` ("The base"): `PHASE_17_BASE=8a284be969f8505790bb71857417561aab00dfcd`.

## Accomplishments

- **Seed (D-67).** `seedAssessmentNavigationLifecycle` seeds Riley Chen beside Maya and Sam, behind the same `IDAMBOX_SEED_CSRM` and `developmentIdentityEnabled()` gate. It uses Jane's claimed-fixture logic:
  - one `findMany` with `$or` on email, username and `externalSubject`, with `limit: 2`;
  - two matches throw `CSRM_FIXTURE_IDENTITY_CONFLICT`;
  - with no match, the user is created with `...developmentFixtureSubject("riley.chen@idambox.com")`, `protected: false`, `grantsGeneration: 0` and `roles: []`;
  - with one match, the user is updated only while it has no `identitySource`.

  `RISK_OWNER_PERSONA_EMAIL` is exported.
- **Keycloak fixture (ruling 2).** One subject entry and one realm user were added, plus the comment wording. The exact diff is below.
- **README.** `docker/README.md` gains Riley's username, email and password rows, and adds `riley.chen` to the realm table's Users, Emails and "Fixed user ids" rows. The existing volume note is unchanged.
- **Web.** The web side gains:
  - `Payroll Manager` as the fifth and last `developmentRoles` member;
  - `riley.chen@idambox.com` in `DevelopmentFixtureIdentity`, returned by `developmentFixtureIdentityForRole('Payroll Manager')`;
  - the `requestorGrants` list (`notification:read` included) for the role;
  - `<option>Payroll Manager</option>` as the role switcher's last option;
  - `Continue as Payroll Manager` after the second analyst's button, with the outline variant and class of the Secondary Requestor button.
- **E2E.** `apps/csrm/e2e/helpers/persona-sign-in.ts` exports `signInAsPersona(page, 'Payroll Manager')`, which repeats `signInAs`'s steps:
  - open `/sign-in?returnTo=/app`, and throw `AUTH_FIXTURE_SIGN_IN_UNAVAILABLE:{status}` unless the response is OK;
  - park the pointer at 0,0, then click `Continue as Payroll Manager` (exact match);
  - expect the level-one `Home` heading, and the label in the banner.

  `navigation.ts` is unchanged since the base. `fixtureEmails` gains `riley.chen@idambox.com`.
- **Harness (D-68, D-75).** The harness gains user `risk.owner@example.test`:
  - username `risk-owner`, display name `Risk Owner`, active, holding the Requestor role only;
  - the link pair `[riskOwner.documentId, 'harness-risk-owner']`;
  - `testIdentities.set("risk-owner", …)`;
  - `identities.riskOwner = "risk-owner"` and `users.riskOwner` (both types and both returned maps).

## Task Commits

1. **Task 1: the persona end to end** (tracer, TDD)
   - RED `3a940dd1` `test(17-02): expect a seeded first-line risk owner persona`
   - GREEN `a6ab04e2` `feat(17-02): add the Payroll Manager risk owner persona with its Keycloak fixture`
2. **Task 2: the harness identity, the E2E sign-in and the fixture-email scan** (TDD)
   - RED `f6c0e91c` `test(17-02): expect a risk-owner harness identity`
   - GREEN `d1435e62` `feat(17-02): add the risk-owner harness identity and the persona's E2E sign-in`
   - Fix `a6db9739` `fix(17-02): reuse the harness risk-owner identity in the notes participant test`

## The reviewed Keycloak-path exception (ruling 2): `git diff "$BASE"..HEAD`

The files changed since `PHASE_17_BASE` whose paths name keycloak are exactly `apps/backend/src/keycloak/development-fixture-subjects.ts` and `docker/keycloak/import/idambox-realm.json` (`KC_OK`). The realm's numstat is `17	0`: additions only, after Bob's user. No `.env` path changed. No flag, client, scope, mapper or role changed, and Keycloak was never started.

```diff
diff --git a/apps/backend/src/keycloak/development-fixture-subjects.ts b/apps/backend/src/keycloak/development-fixture-subjects.ts
index 9beec903..7cf5f1ef 100644
--- a/apps/backend/src/keycloak/development-fixture-subjects.ts
+++ b/apps/backend/src/keycloak/development-fixture-subjects.ts
@@ -3,7 +3,7 @@ import { developmentIdentityEnabled } from "../utils/development-identity-enable
 
 /*
  * The fixed Keycloak user ids that docker/keycloak/import/idambox-realm.json gives
- * the local fixture people (Jane and Bob for CSRM, four LMS people for D-27), so a local Keycloak sign-in resolves to the
+ * the local fixture people (Jane, Bob and Riley for CSRM, four LMS people for D-27), so a local Keycloak sign-in resolves to the
  * seeded IdamBox User through externalSubject (docs/adr/0004). The two files
  * must change together.
  *
@@ -14,6 +14,7 @@ import { developmentIdentityEnabled } from "../utils/development-identity-enable
 export const DEVELOPMENT_FIXTURE_SUBJECTS = Object.freeze({
   "jane.doe@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e01",
   "bob.doe@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e02",
+  "riley.chen@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e03",
   "lms.student.one@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e11",
   "lms.student.two@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e12",
   "lms.tutor@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e13",
diff --git a/docker/keycloak/import/idambox-realm.json b/docker/keycloak/import/idambox-realm.json
index ad001846..f3a3f23f 100644
--- a/docker/keycloak/import/idambox-realm.json
+++ b/docker/keycloak/import/idambox-realm.json
@@ -51,6 +51,23 @@
         }
       ]
     },
+    {
+      "id": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e03",
+      "username": "riley.chen",
+      "email": "riley.chen@idambox.com",
+      "emailVerified": true,
+      "enabled": true,
+      "firstName": "Riley",
+      "lastName": "Chen",
+      "requiredActions": [],
+      "credentials": [
+        {
+          "type": "password",
+          "value": "riley",
+          "temporary": false
+        }
+      ]
+    },
     {
       "id": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e11",
       "username": "lms.student.one",
```

## lms's realm count pin (decision 18, as approved): `git diff "$BASE"..HEAD`

`LMS_SCOPE_OK` passed: exactly one line was removed and one added.

```diff
diff --git a/apps/backend/tests/lms-domain-development-people.integration.test.ts b/apps/backend/tests/lms-domain-development-people.integration.test.ts
index 870b5f5e..948057b5 100644
--- a/apps/backend/tests/lms-domain-development-people.integration.test.ts
+++ b/apps/backend/tests/lms-domain-development-people.integration.test.ts
@@ -58,7 +58,7 @@ test("the realm import holds the four LMS people with ids equal to their subject
   const realm = JSON.parse(readFileSync(path.join(repoRoot, "docker", "keycloak", "import", "idambox-realm.json"), "utf8")) as {
     users: Array<{ id?: string; email?: string; username?: string }>;
   };
-  assert.equal(realm.users.length, 7);
+  assert.equal(realm.users.length, 8);
   for (const entry of development().LMS_DEVELOPMENT_PEOPLE) {
     const user = realm.users.find((candidate) => candidate.email === entry.email);
     assert.deepEqual([user?.id, user?.username], [DEVELOPMENT_FIXTURE_SUBJECTS[entry.email], entry.username], entry.email);
```

## Verification

| Check | Result |
| --- | --- |
| Task 1 RED (`$S/17-02-T1-red.sh`) | Seed file: 1 passed, 4 failed (`RISK_OWNER_PERSONA_EMAIL_NOT_EXPORTED`, `RISK_OWNER_NOT_EXACTLY_ONE`, `RISK_OWNER_NOT_SEEDED` ×2). Web: 7 failed and 206 passed in 3 of 12 files. Every failure was for the missing persona. |
| Task 1 `<verify>` (`$S/17-02-T1-verify.sh`) | **exit 0** on the second run. The first run failed on this plan's own test (see Deviations). Node files: 52 tests, 49 passed, 0 failed, 3 skipped (lms's three PostgreSQL cases: "Disposable PostgreSQL gate is not configured"), 82.4 s. This includes "the fixture ids match the local realm import", iam's "development reseed preserves a claimed fixture's HR values…" and lms's "the realm import holds the four LMS people…". Web vitest (`src/lib/auth`, `src/lib/capabilities`, role switcher): 213 of 213 in 12 files. `typecheck` passed; the style check found 0 violations in 490 files. |
| Task 1 acceptance (`$S/17-02-T1-accept.sh`) | All passed: `KC_OK`, `ENV_OK`, realm numstat `17 0`, `LMS_SCOPE_OK`, `IDS_OK`, all six seed strings present, `ROLES_OK`. |
| Task 2 RED (`$S/17-02-T2-red.sh`) | 5 passed, 1 failed (`RISK_OWNER_IDENTITY_LABEL`), because the harness had no risk-owner identity yet. |
| Task 2 `<verify>` (`$S/17-02-T2-verify.sh`), run 1 | **exit 1** in the Strapi suite: 3,719 tests, 3,682 passed, 1 failed, 36 skipped, 1,802 s. The failure was `request-notes` ("a participant-shaped caller…"): a ValidationError, because that test creates its own `risk.owner@example.test` / `risk-owner` user, which now collides with the harness identity. Fixed in `a6db9739` (see Deviations). |
| Task 2 `<verify>`, run 2 (on the committed tree, `a6db9739`) | **exit 0**, 07:34:29Z to 08:06:32Z (32.0 min). The base, `navigation.ts` unchanged, the Keycloak paths, `signInAsPersona`, `typecheck`, the style check (0 violations), the sign-in guard (4 of 4), the Strapi suite, `production-hardening.spec.ts` and git status all passed. |
| Full Strapi suite (run 2) | **3,719 tests: 3,683 passed, 0 failed, 36 skipped**, 1,832 s (30.5 min). The baseline is 3,677 passed, 0 failed, 36 skipped of 3,713; the +6 are this plan's new tests in `risk-owner-persona-seed.integration.test.ts`. |
| Playwright `e2e/production-hardening.spec.ts` | **10 passed, 0 failed, 0 skipped, 0 flaky** (1.3 min of tests after the build). It scanned 151 client chunk files for 17 server-only names and values, the four fixture emails included. The tree stayed clean. |
| Full web suite / full Playwright | Not run: the plan does not require them. The web baseline is 6,777 of 6,777; the Playwright baseline is 291 passed, 40 skipped. |
| Route bytes | None: this plan does not measure route bytes. |
| `git status --short` | ` M .planning/workstreams/csrm/.verification-ledger.json` only |

## Decisions Made

- **Worker decision, pending the pilot's confirmation:** the persona's copy, meaning `Continue as Payroll Manager`, the role switcher's `Payroll Manager` option and the banner label. These are development-identity fixture labels, rendered only with `CSRM_DEV_IDENTITY=true` and kept out of production builds by the fixture-email scan. They follow the existing `Continue as {persona}` and role-switcher patterns. The plan's "Recorded planning decisions" fix them verbatim (D-67; decision 3a, approved on 2026-11-06). They are not in 17-UI-SPEC.md, and the worker ruled this is not a stop under item 3 of the rules.
- **Executor decision, pending the pilot's confirmation:** Task 1 is `type="tracer"`, and the workstream's auto mode is off (`workflow.auto_advance` and `_auto_chain_active` are both false). The GSD tracer gate would therefore stop for a human-verify checkpoint after the tracer. The worker's launch prompt asks for both tasks through the STATE commit, and the binding rules list no such stop, so I took the gate's autonomous form instead: the tracer's `<verify>` ran end to end and exited 0, and expansion continued.
- **Executor decision, pending the pilot's confirmation:** Task 2's `<verify>` ends by requiring a clean `git status`, so it can pass only on a committed tree. I committed Task 2's GREEN first and then ran the verify, as the hard rules do for a committed contract path. The suite then found the `request-notes` defect, which a following commit fixed. The verify was rerun in full on the fixed tree and exited 0.
- **Executor decision, pending the pilot's confirmation:** the plan describes the harness behaviour as "through the development identity header". The test proves both forms against `GET /api/v1/me/access?application=csrm`, comparing the result with `otherRequestor`'s operations:
  - the harness bearer label `harness.risk-owner`, which is how every harness identity is used;
  - `x-csrm-dev-identity: risk.owner@example.test`.

  Both return 200 with exactly the Requestor's operations, and neither includes `GET:/api/v1/risks`.
- The claimed-persona test sets up its identity source the way iam's test does: `registerIdentitySource`, `resolveSourcePrincipal` and `runSourceMutation` from the compiled `dist`, so the write authority is the instance Strapi loaded. The source moves Riley's email and username, and the fixed subject still finds the same person, which proves the `$or` lookup. The identity source's "Identity Provisioning" role came from `seedCsrmData`'s catalogue; no extra fixture was needed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] This plan's own seed test compared `publishedAt` across a reseed**
- **Found during:** Task 1 GREEN, first `<verify>` run.
- **Issue:** Strapi re-stamps `publishedAt` on every update, so the reseed comparison failed (`RISK_OWNER_RESEED_CHANGED_VALUES`) although no stored value changed.
- **Fix:** `stable()` drops `publishedAt` as well as `updatedAt`. The fix landed in the GREEN commit `a6ab04e2`, with the other Task 1 changes.
- **Files modified:** `apps/backend/tests/risk-owner-persona-seed.integration.test.ts`

**2. [Rule 1 - Bug] `request-notes.integration.test.ts` created a user that collides with the harness identity**
- **Found during:** Task 2 `<verify>`, run 1 (full Strapi suite).
- **Issue:** "a participant-shaped caller who is not the requestor gets 404 on every notes route…" (Phase 19.1, csrm-owned) created its own `risk.owner@example.test` / `risk-owner` user, which now fails Strapi's uniqueness check with a ValidationError. Its comment said that user "stands for the first-line risk owner Phase 17 will nominate".
- **Fix:** the case now calls as `harness.identities.riskOwner`, and its three 404 assertions and its no-write assertion are unchanged. The file ran alone with 20 of 20 passing, and then the full suite passed.
- **Files modified:** `apps/backend/tests/request-notes.integration.test.ts`. This file is not in the plan's `files_modified`, but it is not lms-, iam- or demo-owned, and it is not an lms visual fixed input.
- **Commit:** `a6db9739`

### Tooling deviations
These are recorded with the STATE commit when they occur: the `current_plan` frontmatter and ROADMAP blank-line defects, if seen.

## Identifiers and lines that differed from the plan's citations

- `seed-csrm-data.ts`: Jane's and Bob's claimed-fixture blocks sit at :1126-1185, as cited (Bob's ends at :1185, not :1190).
- `seed-assessment-navigation-lifecycle.ts`: Maya's and Sam's blocks were at :65-82, with the gate at :61, inside the cited range.
- The harness lines matched the citations: types :334 and :336, `other` :1047-1054, links :1084-1090, `testIdentities` :1091-1097, returned maps :1298-1304.
- `docker/README.md`: the rows matched the citations (credentials :414-419, Users and Emails :432-433, "Fixed user ids" :449).
- `production-hardening.spec.ts`: `fixtureEmails` was at :600, as cited.
- Not cited in the plan: `request-notes.integration.test.ts:348` made its own `risk.owner@example.test` user (deviation 2).

## Notes for the pilot to carry to the operator

- **iam:** `docker/keycloak/import/idambox-realm.json` gained Riley's user, so iam's realm digest pin in `docker/midpoint/e2e/journey-seed.test.mjs:54` (current at the base since lms `cf6af1c5`) is now stale. iam re-pins it (decision 13). No CSRM gate runs it.
- **lms:** the one changed line of `apps/backend/tests/lms-domain-development-people.integration.test.ts` (decision 18), pasted above: `-  assert.equal(realm.users.length, 7);` became `+  assert.equal(realm.users.length, 8);`. Ruling 18 also recommends that lms count only the users it owns. lms's `lms-token-binding.unit.test.ts` reads clients only and is unaffected.
- The `docker/showcase` renderer emits only persona and service-account users, so Riley's realm user does not reach the showcase realm. lms's "the showcase renderer still emits only persona and service-account users" stays green.

## Known Stubs

None.

## Threat Flags

None. T-17-03 and T-17-04 are mitigated as planned:
- `externalSubject` is written only through `developmentFixtureSubject`;
- the seed is gated, and the gates are proved by six environment variants;
- the build scan refuses the email;
- the two Keycloak files changed together, and their agreement was proved by the unit test;
- `navigation.ts` is unchanged.

## Self-Check: PASSED

- FOUND: apps/backend/tests/risk-owner-persona-seed.integration.test.ts
- FOUND: apps/csrm/e2e/helpers/persona-sign-in.ts
- FOUND commits: 3a940dd1, a6ab04e2, f6c0e91c, d1435e62, a6db9739
