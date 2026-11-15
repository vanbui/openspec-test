---
phase: 05-apps-lms-shell
plan: "07"
status: in-progress
tasks_completed: 0
---

## Task 1 part A (executor): guard speed-up

Executed only amendment 7's guard optimisation. Task 1's journey/isolation work, Tasks 2–3, and plan acceptance remain pending. The only production source change is `apps/backend/scripts/idambox-user-write-guard.ts`. The existing test file, 60-second budget, coverage floor, manifest and approval records are unchanged. Nothing was staged, committed, stashed, deleted from tracked files, or pushed; no branch change was made.

### Changes and exactness

- Preserve a bindings map when lexical visibility filtering removes nothing; copy only when a binding must actually be removed. Previously every recursive `facts()` call received a fresh equivalent map, preventing its descendants from sharing the map's projection/context caches. This removes repeated map construction within the recursive walk without dropping any binding that the original filter retained.
- Cache visibility projections by the bindings object and nearest enclosing function. Two nodes with the same nearest function have exactly the same enclosing-function chain. The declaring symbol's nearest function is exactly the original `scopes(decl)` first element, so the visibility predicate is unchanged, including retention of symbols without a declaring function. Preserve binding and fact iteration order.
- Cache the existing full, sorted binding signature by bindings object. After every assignment in `inspect()`, explicitly invalidate both the signature and visibility-projection caches. Parameter binding constructs a fresh map; function inspection still uses a fresh mutable copy; object/function closures still capture copies. Fact sets are never mutated after construction. No extra equivalence between different environments is introduced.
- Cache resolved symbols (including absent symbols and alias resolution) and identifier types by node within this fixed TypeScript program. These checker results depend on the program/node, not the interprocedural bindings or depth.
- Build unions by ordered insertion directly into a new set. This has exactly the original flattened iteration order and duplicate elimination, without intermediate arrays.

The rules, protected targets, mutation set, `maxDepth = 24`, fact-cache depth keys, recursion/inspection guards, reporting, and source/call-target traversal are unchanged. No file or call target is skipped. A trial sharing equivalent bound environments was removed to retain each original environment's iteration order. A trial interning fact-set contents did not improve runtime and was also removed.

### Timings and equivalence

Final comparison, one production inventory at a time, Node v24.20.0 / pnpm 11.24.0; timings include program construction and checking:

| Input | Original from HEAD | Revised guard | Equivalence |
| --- | --- | --- | --- |
| Real `apps/backend/src`, 457 files each | 63131.859 ms | 33541.084 ms | Exact ordered violation lists: `[]` each |
| All 43 inline inventory invocations in the unchanged test file | 59.932 ms total | 14.042 ms total | Every complete ordered violation list deep-equal |

The production comparison improves elapsed time by about 47% (1.88×), leaving about 26 seconds below the unchanged budget. The aspirational under-20-second target was not reached. The final unchanged unit suite independently covered 457 production files in 35402 ms and passed all 43 tests, with zero failures, skips or cancellations (36159.725 ms total suite time).

An earlier comparison of the first candidate also passed all 43 inline invocations and production lists (original 64444.892 ms, candidate 36005.167 ms). Intermediate unit-suite runs all passed; their production timings were 33985 ms, 36341 ms and 33986 ms. These intermediate revisions are not the final implementation.

The throwaway harness is `apps/backend/.tmp/guard-comparison.cjs`; its artifacts are under `apps/backend/.tmp/guard-speedup/`. `git check-ignore` confirmed these paths are ignored. It obtains the original source using `git show HEAD:apps/backend/scripts/idambox-user-write-guard.ts`, emits both guards using the same compiler options parsed from `tests/tsconfig.json`, and asserts that the revised JavaScript is byte-identical to the normal test compiler output. It executes every non-production test callback from the unchanged test source with an intercepted inventory entry point, comparing both full lists for every call (including the extra module fixture, recursive helper and generated depth-limit chain). The test assertions also execute. Each snippet uses the same program for both guards, original first, so snippet timings include a warmer checker for the revised guard; production runs construct separate programs. The harness then runs both production inventories, asserts equal coverage and exact ordered lists, and writes `comparison-results.json` with timings and input hashes. No findings are normalised or filtered.

Final input hashes:

- Original guard: `9df386531c0f332820eba207d64e5c654a1936c01c93c2dc04d8d53d90384151`
- Revised guard: `e0aa07c2f526b783062b1b041a6342ffab7289db0b6c62be5db7f73c940987f1`
- Unchanged test: `04f242ec2e2340ce0712c078e81b2b3188c033707412d91113d5233568d083ae`

### Commands and outcomes

Commands are shown from the repository root unless a working directory is stated. Final compiler/test children used repository-local `TMPDIR`, `TMP` and `TEMP` under `apps/backend/.tmp/guard-speedup`. Inventories ran serially; no full suite, server, browser, container or dependency installation ran.

| Command | Outcome |
| --- | --- |
| `node scripts/lms/verify-phase5-contract-batch.mjs --implementation 05-07` | Run exactly once, before the first edit; exit 0, `nextPlan: "05-07"`, `nextTask: 1`, digest agreement and observed working tree verified. Not rerun after drift. |
| `git check-ignore apps/backend/.tmp/guard-comparison.cjs apps/backend/.tmp/guard-speedup/original.ts` | Exit 0; both ignored. The results JSON was separately confirmed ignored. |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | Exit 0 on each development build and the final source. |
| `node --test --test-timeout=600000 .tmp/tests-dist/tests/iam-write-discipline.unit.test.js` (cwd `apps/backend`) | Exit 0 on every run; final result 43/43 passing, production coverage 457, 35402 ms. This cwd-relative path is the requested compiled test path. |
| `pnpm --dir apps/backend exec tsc --noEmit --pretty false` | Exit 0, including the final source. |
| `node apps/backend/.tmp/guard-comparison.cjs` | Exit 0 for both comparison runs; final exact results and timings above. Final revised emission matches the normal test build byte for byte. |
| `git diff --exit-code -- apps/backend/tests/iam-write-discipline.unit.test.ts docs/contract-gaps/lms-shell-approval.md` | Exit 0; neither changed. |
| `git diff --check` | Exit 0. |
| `node --version`; `pnpm --version` | v24.20.0; 11.24.0. |

Required source/plan/approval/test reads and read-only Git inspection completed. An optional read-only process-list probe (`ps -o pid,etime,%cpu,rss,command -A`) was refused by the sandbox; no process data was obtained, and verification did not depend on it.

### Pending orchestrator commands

The orchestrator must review this partial Task 1 change and record its observed guard digest/diff through the existing progress mechanism before re-verifying the working tree. The executor did not edit the manifest or any approval record. Task 1 stays incomplete; no acceptance or continuation is claimed.

After the observation is recorded:

```sh
node scripts/lms/verify-phase5-contract-batch.mjs --approved
node scripts/lms/verify-phase5-contract-batch.mjs --implementation 05-07
```

Amendment 7 explicitly requires the orchestrator's own inventory/unchanged-suite evidence, the full backend gate (also needed to close 05-06), and the performance specification with unchanged budgets:

```sh
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
(cd apps/backend && node --test --test-timeout=600000 .tmp/tests-dist/tests/iam-write-discipline.unit.test.js)
pnpm --dir apps/backend test
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

The rest of 05-07's standing gate remains pending and cannot be replaced by these targeted checks:

```sh
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm test --maxWorkers=6
pnpm --dir apps/csrm test:e2e
pnpm --dir apps/csrm api:check
pnpm --dir packages/web-auth typecheck
pnpm --dir packages/web-auth test
pnpm --dir packages/web-auth lint
pnpm --dir packages/strapi-client typecheck
pnpm --dir packages/strapi-client test
pnpm --dir packages/strapi-client lint
pnpm --dir packages/design-tokens test
pnpm --dir packages/design-tokens lint
pnpm --dir packages/design-tokens test:themes
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms test --maxWorkers=6
pnpm --dir apps/lms api:check
pnpm --dir apps/lms build
IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms build
pnpm --dir apps/lms test:e2e
```

The orchestrator owns isolated live-stack/browser/build execution, both-theme proofs and remaining plan verification. The remaining journey/isolation, accessibility/responsive/state/theme suites and evidence-validator work in Tasks 1–3 are outside this part A execution. Their plan-specific commands remain pending until that work is prepared; no historical result substitutes for them.

## Orchestrator review and proof for Task 1 part A

Review: the diff touches only `apps/backend/scripts/idambox-user-write-guard.ts`. Rules, protected targets, the mutation set, `maxDepth` and the fail-closed reports are unchanged. Each optimisation is exact:

- `union` builds the same set without intermediate arrays.
- `context()` caches the signature number per bindings map. `relevant()` caches its filtered result per bindings map and nearest enclosing function, and returns the input map unchanged when nothing is filtered out. Bindings change in only two places. `bind()` fills a fresh local map before it can be cached. The assignment in `inspect()` clears both caches for that map. `inspect()` only ever receives a fresh copy (`new Map(env)` or `new Map()`) or its own map, so a cached result is never mutated.
- `scope()` replaces the per-node ancestor sets with the nearest enclosing function. Visibility is the same chain of enclosing functions as before.
- Symbol and type lookups are cached per node. They are fixed within one program.

| Command | Outcome |
| --- | --- |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false`; `tsc --noEmit` | PASS |
| `node apps/backend/.tmp/guard-comparison.cjs` (original guard from HEAD against the new one, compiled the same way) | Identical violation lists on all 43 inline snippets and on the 457 production files. Production: original 64372 ms, new 34222 ms. |
| `node --test --test-timeout=600000 .tmp/tests-dist/tests/iam-write-discipline.unit.test.js` (from `apps/backend`, test file unchanged) | PASS: 43/43; production inventory 457 files in 36553 ms against the unchanged 60-second budget |

**Operator ruling (2026-11-11):** for the speed-up, run only the targeted checks above. The full standing gate runs once after 05-07 is complete: the full backend suite (including this test), the performance spec required by amendment 7, and the CSRM, package and LMS checks. That gate also closes 05-06, whose backend rerun was blocked on this budget.

## Task 1 part B (orchestrator): journeys and isolation

Pre-task: on this Windows host the git-ignored `apps/lms/next-env.d.ts` held a development-server copy (`.tmp/build/dev`, CRLF), which the verifier refused as drift. The recorded digest `aa57521f…` is the copy that the E2E production build writes (`.tmp/e2e-build`, LF); restoring that copy made `--approved` and `--implementation 05-07` exit 0. No tracked file changed.

Files (observation 20, status completed): `apps/lms/e2e/harness.ts` (two additive protocol-fixture controls: `/control/introspect` resolves only access tokens the fixture issued to the LMS client; `/control/foreign-token` signs a token for the `idambox-csrm` client that is never registered as an LMS token), new `apps/lms/e2e/fixtures.ts` (the isolated API stand-in keyed on the introspected bearer, never on a browser header; fixed seed of two classes and per-person enrolments and Tutor links), new `apps/lms/e2e/shell-journey.spec.ts` and new `apps/lms/e2e/scope-isolation.spec.ts`. `apps/lms/src/lib/testing/actors.ts` is unchanged: its unit test pins six actors, and inactive or app-disabled states are fixture switches on existing people. No production code changed.

Decisions: the seed clock is fixed in `fixtures.ts` (`2026-01-05T09:00:00Z`), though no shell read in Phase 5 returns dated data. Inactive person and disabled application are refused by the API stand-in with 403 (ADR 0004); the backend's own refusal of these and of cross-application tokens is proven by the Phase 1 and Phase 4 backend suites. The E2E proves that the shell renders those refusals without leaking records.

Coverage: Student sign-in through the authorization-code fixture, server-side refresh with every later read on the new bearer, dashboard, profile, navigation, classes, class detail with module summary and safe meeting link; Tutor without Student membership; Tutor-and-Student union with no role switch; no-enrolment dashboard, identity and no-classes state. Isolation: two Students with foreign and unknown class URLs read identically and make no module request; simultaneous sessions never share a page, bearer or session (`Cache-Control: no-store`); linked Tutor and dual-application Tutor/Analyst (CSRM cookie on its own origin untouched); another application's signed token refused on every route; disabled person and disabled application refused on every route; forged development cookie and header ignored by the production build (no bridge header reached the API); sign-out and failed refresh remove the session and private body and settle without further navigation.

| Command | Outcome |
| --- | --- |
| `pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --noEmit` | PASS |
| `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts` | First run 10 passed, 16 failed: test defects (fixture class rows carried fields the strict response schema rejects; the chooser helper raced its redirect; the loop check counted ordinary redirects). After the fixes: PASS 26/26 (desktop 1440x900 and mobile 375x812, EdBright production build) |
| `node scripts/lms/verify-phase5-contract-batch.mjs --approved` / `--implementation 05-07` | exit 0, `nextTask: 2` |

## Task 2 (orchestrator): stopped for amendment 8

The new suites `apps/lms/e2e/accessibility.spec.ts` (axe WCAG 2.2 AA on sign-in, dashboard, profile, classes, class detail, class unavailable, open account menu and drawer, with no rule or contrast exclusion and a check that the contrast rule ran; skip link, focus-visible, current page; the seven measured pairs plus focus against the page and sidebar), `apps/lms/e2e/responsive.spec.ts` (every page at the project viewport, 320 px reflow with the drawer, 200% zoom and text resize, desktop resize cleanup, reduced motion, forced colours) and `apps/lms/e2e/states.spec.ts` (zero, one and many classes, stale page, long names at 1440/375/320, loading region, 429 with valid and invalid Retry-After, malformed membership against access failure, partial profile and module failures, malformed classes response, unknown and malformed class identifiers, scroll restoration) ran against both production builds at 1440x900 and 375x812.

| Command | Outcome |
| --- | --- |
| `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/accessibility.spec.ts e2e/responsive.spec.ts e2e/states.spec.ts` | EdBright: 49 passed, 5 failed, 2 skipped. BProton (`IDAMBOX_LMS_THEME=bproton`): 49 passed, 5 failed, 2 skipped. Same failures in both |

Findings, the same in both themes:

1. Production defect: at 1440x900 the header shows the mobile Menu trigger beside the persistent sidebar (UI-SPEC: Menu only below 768px). The Button primitive's `inline-flex` utility outranks `.lms-mobile-menu { display: none }` in `globals.css`.
2. Production defect: with the account menu open, axe reports `aria-hidden-focus` on `.lms-shell`. The modal dropdown hides the page with `aria-hidden`, but its links and buttons stay focusable.
3. Test defects, fixed in the stashed suites: scroll restoration needed its own history entry and a detail page for the clicked row; the forced-colours check now reaches the link by keyboard so that `:focus-visible` applies; the axe audit now waits for entry animations to finish, because a mid-slide drawer has reduced opacity and therefore lower measured contrast.

Both fixes are in `apps/lms/src/components/shell/mobile-navigation.tsx` and `account-menu.tsx`, files of 05-06 and outside 05-07's paths, so amendment 8 lists them under Task 2 and the batch is back to PENDING. Trial (stashed, nothing committed): `md:hidden` on the trigger and `modal={false}` on the dropdown. With the trial on EdBright, the OIDC suites (Task 2, journey, isolation, `auth.spec.ts`) gave 87 passed and 4 skipped, and `shell.spec.ts` (development fixture) gave 63/63, including the account menu's arrows, Escape and focus return.

Not yet done: the `themes.spec.ts` skip-message update (its runner pins 2 run and 8 skipped cells, so the authenticated both-theme cells stay in the new suites), the BProton rerun with the fixes, and Task 3.

Controls: `node --test scripts/lms/verify-phase5-contract-batch.test.mjs` gave 68/69. The failing test, "repository reader refuses leaf, ancestor and dangling symbolic paths", cannot create a symbolic link on this Windows host (`EPERM` from `symlinkSync`). The host does not allow it, and the failure has nothing to do with the amendment. `--pending` exits 0.

## Task 2 after amendment 8 (observation 21, in progress)

Amendment 8 was APPROVED 2026-11-11 by operator vanbui (reviewed revision `a6c0d79d`, batch digest `975225bc…2db5`). The stashed work was restored and the two approved edits applied: `md:hidden` on the Menu trigger, and `modal={false}` on the account dropdown. `themes.spec.ts`'s four pending cells now say that their authenticated coverage runs in the accessibility, responsive and states suites (the runner still pins 2 run and 8 skipped cells).

| Command | Outcome |
| --- | --- |
| `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/accessibility.spec.ts e2e/responsive.spec.ts e2e/states.spec.ts` | EdBright production build: PASS 54/54 |
| same with `IDAMBOX_LMS_THEME=bproton` | BProton production build: PASS 54/54 |
| `node apps/lms/scripts/verify-theme-builds.mjs` | BLOCKED: the runner refuses while `apps/lms/.env` exists ("Local environment files refused for reproducible isolated builds"). That file is the operator's git-ignored local configuration. This session's secret-file guard does not allow commands that touch it, so it was left in place |

Task 2 stays in progress until the theme-build runner passes.

## Task 2 complete (observation 22)

Amendment 9 was APPROVED 2026-11-11 by operator vanbui (reviewed revision `80b9ee4a`, batch digest `c97a7829…c3ae`). On win32, `apps/lms/scripts/verify-theme-builds.mjs` now sends its constant pnpm version query through the shell. Every other platform keeps the argument-array call.

| Command | Outcome |
| --- | --- |
| `node apps/lms/scripts/verify-theme-builds.mjs` (operator's `apps/lms/.env` moved out for the run) | PASS, exit 0: both themes built separately and every server run passed. Evidence: `apps/lms/.tmp/theme-proof-ed83337e-60fc-49dc-8aeb-5618e62be401`. `next-env.d.ts` restored |
| `node --test apps/lms/scripts/verify-theme-builds.test.mjs` | 9/11. The two symbolic-link refusal tests fail with `EPERM` because this Windows host cannot create symbolic links; they fail the same way without the fix |

## Full standing gate after 05-07 (closes 05-06 by operator ruling)

Run by the orchestrator on 2026-11-11, 16:06 to 22:42, one command at a time: `bash apps/lms/.tmp/gate/run-gate.sh`. Host: Windows 11 Pro 10.0.26200, Node v24.21.0, pnpm 11.24.0, unit workers 6, `pnpm_config_verify_deps_before_run=false`. Operator ruling 2026-11-11: gate evidence from this Windows host is accepted for P5-21, in place of the macOS host that `05-CONTEXT.md` names. `05-CONTEXT.md` is left unchanged because the batch digest covers it.

Revision: the gate started at `d7ad3723`. At 20:35 the operator fast-forwarded `lms` to `77c968eb` (merge of PR #31) while the gate was running. The backend step had compiled and was testing `d7ad3723`, and PR #31 changes nothing under `apps/backend`. Every later step ran on `77c968eb`, which includes PR #31's `apps/lms` changes (`next.config.ts`, the Auth.js route, `src/lib/auth/configuration.ts` and `auth.test.ts`).

Logs are under `apps/lms/.tmp/gate/logs/` (git-ignored); results are in `apps/lms/.tmp/gate/results.tsv`.

| Command | Outcome |
| --- | --- |
| `pnpm --dir apps/backend test` | PASS, exit 0 (4 h 34 min), 0 failures. The PostgreSQL concurrency test skipped: no `IAM_PG_GATE_*` settings or service on this host |
| `pnpm --dir apps/csrm typecheck` | PASS |
| `pnpm --dir apps/csrm test --maxWorkers=6` | PASS |
| `pnpm --dir apps/csrm test:e2e` | 285 passed, 10 failed, 40 skipped, 2 did not run (1.4 h). Nine failures are the decision-9 allow-list (17.1-04 summary). The tenth, `response-stage` "the editing pause holds while a round is open…", is the timing flake 05-04 recorded. Rerun alone, `pnpm --dir apps/csrm exec playwright test e2e/response-stage.spec.ts -g "the editing pause holds" --project=desktop --repeat-each=2`: 2/2 passed |
| `pnpm --dir apps/csrm api:check` | PASS |
| `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` | PASS |
| web-auth and strapi-client: `typecheck`, `test` and `lint` each | PASS |
| design-tokens: `test`, `lint` and `test:themes` | PASS |
| `pnpm --dir apps/lms typecheck`, `lint`, `api:check` | PASS |
| `pnpm --dir apps/lms test --maxWorkers=6` | 192/194. Both failures in `src/lib/auth/development-adapter.test.ts` are host-specific. On Windows, `os.tmpdir()` reads TEMP/TMP rather than the TMPDIR the test stubs, so the attestation parent falls outside `.tmp`. Rerun with TEMP, TMP and TMPDIR pointed at `apps/lms/.tmp/unit-tmp`, 6/7 passed; the remaining failure is the symbolic-link `EPERM`, the same limitation as the other symlink controls |
| `pnpm --dir apps/lms build`, and the same with `IDAMBOX_LMS_THEME=bproton` | PASS |
| `pnpm --dir apps/lms test:e2e` | PASS |
| `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test` | PASS (EdBright) |
| same with `IDAMBOX_LMS_THEME=bproton` | 89 passed, 1 failed, 150 skipped. The Student journey timed out waiting for the Profile heading after the refresh. Rerun alone, `... IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/shell-journey.spec.ts --repeat-each=2`: 16/16 passed; recorded as a timing flake |
| `LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts` | PASS |
| `node apps/lms/scripts/verify-theme-builds.mjs` | PASS |
| `node apps/lms/scripts/check-api-schema.test.mjs` | PASS |
| `node scripts/lms/verify-phase5-contract-batch.mjs --approved` | **REFUSED:** "Unlisted or unexplained working-tree drift: .agents/skills/README.md". The batch binds every change since its baseline to a reviewed progress observation, and the 122 files changed by PR #31 (`d7ad3723..77c968eb`) have none |

Task 3 (the evidence validator, its control tests and `05-EVIDENCE.md`) is drafted and its controls pass 25/25, but it is not committed. Its files are inside the batch's task scope, so they need `--implementation 05-07`, which refuses until the PR #31 drift is accounted for. This is an operator gate: see `STATE.md`.

## Task 3: evidence validator and 05-EVIDENCE.md (observation 23)

Amendment 10 was APPROVED 2026-11-11 by operator vanbui (reviewed revision `28c9705e`, batch digest `0dcd9211…ca32`, recorded in `15992df5`). `--approved` and `--implementation 05-07` exit 0 with next task 3. Rerun of the batch check against the committed tree, with the new Task 3 files moved aside: PASS, logged as `apps/lms/.tmp/gate/logs/rerun-batch-approved.log`.

`scripts/lms/verify-phase5-evidence.mjs` reads the single JSON block in `05-EVIDENCE.md`. It refuses acceptance unless:
- the batch is APPROVED and its digest is current;
- the evidence carries the approved record, control and plan digests, and binds the recorded progress observations and integrations (only the observation recording the evidence may follow it, and only on Task 3's files);
- every plan from 05-01 to 05-07 has its own orchestrator-run gate, with a unique ancestor revision whose tree matches, plus its host, toolchain and workers;
- each gate comes from the plan's own summary, which must be unchanged;
- each command is backed by a repository-contained log with matching bytes, or appears verbatim in that summary;
- a gate that has logs also binds the working tree it left;
- every required command is present:
  - the core gate on every plan;
  - the performance spec for 05-04 and 05-07;
  - the LMS checks from 05-02 on;
  - the double CSRM capture for 05-05;
  - the final checks for 05-07: both builds, the OIDC runs in both themes and the shell run, the theme runner, the stale-schema control and the batch check.

Outcomes:
- An allow-listed failure needs the exact CSRM decision-9 allow-list text.
- A `rerun-pass` needs a recorded passing rerun.
- A closure needs a later plan's passing run and a recorded operator ruling.
- Any `fail` or `blocked` command, and any recorded phase blocker, keeps the record but refuses acceptance.

The validator also refuses an axe suite that narrows rules or omits WCAG 2.2 AA, and a contrast fixture with an expected-failure list.

| Command | Outcome |
| --- | --- |
| `node --test scripts/lms/verify-phase5-evidence.test.mjs` | PASS: 39/39 |
| `node scripts/lms/verify-phase5-evidence.mjs` | Exit 1, by design: evidence structurally valid, acceptance BLOCKED by the blockers listed in `05-EVIDENCE.md` |

Phase 5 acceptance blockers, for the operator:
1. 05-01 `pnpm --dir apps/backend test` failed on time only (an operator item still open, with no recorded closure ruling). Every later backend run passed except 05-06's, which is closed by ruling.
2. The 05-04 gate recorded no full LMS unit, build or E2E run. Only `lms typecheck`, `lint`, `api:check` and the membership-service Vitest file ran.
3. 05-07 `pnpm --dir apps/lms test --maxWorkers=6`: 192/194. The two `development-adapter.test.ts` failures happen only on Windows (TEMP/TMP rather than TMPDIR, then symbolic-link `EPERM`); the test file is outside every 05-07 path.

## Task 4: operator rulings on the acceptance blockers (observation 24)

Amendment 11 was APPROVED 2026-11-11 by operator vanbui (reviewed revision `289313f8`, batch digest `c38dcfbd…b3ee`, recorded in `03a6dc31`). The operator ruled on 2026-11-11 to close all three blockers that Task 3 reported:
1. The 05-01 backend timing-only failure is closed by the passing backend run of the 05-07 gate (`closedBy: "05-07"`).
2. The full LMS unit, build and E2E runs that the 05-04 gate did not record are closed by the passing runs at the 05-05 gate (`closedBy: "05-05"`).
3. The two Windows-only `development-adapter.test.ts` failures at the 05-07 gate are accepted as a host limitation under the Windows-host ruling (`accepted: "operator-ruling"`).

Validator changes:
- A closure can now cover a blocked command as well as a failed one.
- A failed or blocked command that no later plan reruns is accepted only when it is marked `accepted: "operator-ruling"` and its plan's gate records the ruling.

New controls refuse an acceptance without a ruling, an acceptance of a passing command or of an unknown kind, and a closure of a passing command. `05-EVIDENCE.md` now records each ruling on its plan's gate and has an empty blocker list. No recorded command, outcome, log or other summary changed.

| Command | Outcome |
| --- | --- |
| `node --test scripts/lms/verify-phase5-evidence.test.mjs` | PASS: 44/44 |
| `node scripts/lms/verify-phase5-evidence.mjs` | PASS, exit 0: `{"accepted": true, "blockers": []}` |

## Task 5: code review fixes (observations 25 and 26)

Amendment 12 was APPROVED 2026-11-12 by operator vanbui (reviewed revision `5a6cb090`, batch digest `1c1a19b5…2721`, recorded in `53694782`). It fixes all eight findings of `05-REVIEW.md`, as the operator ruled.

**Product fixes:**
- **WR-01:** inside a server action, an expired access token with a live refresh token now reloads the same-origin referring shell page (`actionReloadPath`), so the proxy refreshes the session instead of ending it. Requests that carry the same session share one refresh, so a provider that revokes reused refresh tokens sees each token only once.
- **WR-02:** the membership read runs only when access grants `GET:/api/v1/lms/me/membership`. A 401 is `expired`, and the enrolment notice shows only when the read is unavailable.

**Evidence and batch verifiers:**
- **CR-01:** gate revisions must follow the baseline and each other.
- **WR-03:** log-free commands must be their own summary row, and the completion gate needs a log for every command.
- **WR-04:** rulings are per command, attributed, dated and bound to the command's digest.
- **WR-05:** logged E2E commands record Playwright counts against per-command floors, and the axe and contrast heuristics are stricter.
- **WR-06:** the approved batch is re-verified.
- **WR-07:** the batch verifier walks committed manifest history. This change is a control, committed with the amendment.

| Command | Outcome |
| --- | --- |
| `pnpm --dir apps/lms typecheck`, `lint` and the E2E tsconfig check | PASS; 0 style violations |
| `pnpm --dir apps/lms exec vitest run src/features src/lib/auth` | 185 passed; the two accepted Windows-only `development-adapter.test.ts` cases fail as before |
| `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test`, EdBright and BProton | PASS: 92 passed, 154 skipped in each theme |
| `LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 LMS_API_BASE_URL=http://127.0.0.1:3902/api pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts` | PASS: 67 passed, 1 skipped |
| WR-01 E2E alone, `--repeat-each` | Without the fix 0/6; with it 10/10 |
| `node --test scripts/lms/verify-phase5-evidence.test.mjs` | PASS: 64/64 |
| `node --test scripts/lms/verify-phase5-contract-batch.test.mjs` | 85/86; the symbolic-link case cannot run on this Windows host |
| `node scripts/lms/verify-phase5-evidence.mjs` | PASS: accepted, no blockers |

Targeted scope: the change set is `apps/lms` auth, access and shell code, its tests, and the Phase 5 verifiers. The selection is LMS typecheck and lint, the related unit tests, and the OIDC and shell E2E suites in both themes. Not run in full: the backend suite and the CSRM suites, because nothing they cover changed.

## Task 6: 05-07 gate rerun on the macOS host (observation 27)

Amendments 15 and 16, both APPROVED 2026-11-12 by operator vanbui. The Windows logs that the earlier 05-07 entry bound are not on this host, so the operator ruled to rerun the whole gate here.

**Run:** one background script, 2026-11-12 08:05 to 11:39 local time, every command at `fc4de3a6`. Host: macOS 15.7.9, Node v24.20.0, pnpm 11.24.0, unit workers 6. No dev server or Docker stack was running. Logs are in `apps/lms/.tmp/gate/logs/` (git-ignored) and results in `apps/lms/.tmp/gate/results.tsv`; `git status --porcelain` was empty afterwards.

| Command | Result |
|---|---|
| backend (`pnpm --dir apps/backend test`) | First run at `fc4de3a6`: 1 failed, the showcase renderer test. PR #31 made `renderRealm` require `LMS_AUTH_KEYCLOAK_SECRET`; the Windows gate's backend step tested `d7ad3723`, before PR #31, so it did not see this. Fixed in `28f1a124` (integration 3). Full suite rerun at `22b03119`: 5,103 tests, 5,058 passed, 0 failed, 45 skipped (PostgreSQL variants, no disposable PostgreSQL configured). |
| csrm typecheck, unit, api:check, performance | PASS (performance 12/12) |
| csrm-e2e | 284 passed, 11 failed, 40 skipped, 2 did not run: the nine decision-9 runs, plus `response-stage` "the editing pause holds" and `request-attachments` COLLAB02_UAT012. Each extra failure passes 2/2 when rerun alone on desktop, so both are timing flakes. |
| web-auth, strapi-client, design-tokens (typecheck/test/lint/themes) | PASS |
| lms typecheck, lint, api:check, both builds, stale-schema | PASS |
| lms unit | 198/198. The two Windows-only `development-adapter.test.ts` failures are fixed in `28f1a124`: TEMP and TMP are now set as well, and only the symlink case skips on Windows `EPERM`. That fix is not verified on Windows from this host. |
| lms-e2e (default) | 4 passed, 242 skipped (without fixtures; the ceiling becomes 242 in `28f1a124`) |
| lms-e2e OIDC (EdBright, BProton) | 92 passed, 154 skipped, each |
| lms-e2e shell | 67 passed, 1 skipped |
| lms-theme-builds | Refused at start, because a local env file was present in `apps/lms` (host setup). PASS when rerun with the operator's file moved aside. |
| batch-approved | PASS |

Fix commit `28f1a124` also lets the evidence validator accept several passing reruns (controls 65/65). The targeted backend rerun of the fixed test passed 15/15 (3 PostgreSQL skips) before the full rerun. This was the full standing gate, not a targeted pass.
