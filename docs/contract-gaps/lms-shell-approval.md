# LMS shell whole-batch approval

Status: **APPROVED (amendment 17) 2026-11-12 by operator vanbui (whole batch, reviewed revision `f892e16b`, batch digest `cb39f101…01b2` confirmed).** Amendment 16 was APPROVED 2026-11-12 by operator vanbui (reviewed revision `f591b67f`, batch digest `d609cb37…b724`, recorded in `22b03119`). Amendment 15 was APPROVED 2026-11-12 by operator vanbui (reviewed revision `b98155b3`, batch digest `bc9e65ee…9b35`, recorded in `fc4de3a6`). Amendment 14 (`7a1a28e2`) was never approved; amendment 15 supersedes its Task 6. Amendment 13 was APPROVED 2026-11-12 by operator vanbui (reviewed revision `d7d790a2`, batch digest `234adcdd…dddb`, recorded in `84742932`). Earlier approvals: the original batch (`41a9dee7`, recorded in `7b976ce7`), amendment 1 (`fac080bb`, recorded in `6f312b68`), amendment 2 (`118b7ede`, recorded in `d5bf6b58`), amendment 3 (`99fa0f1e`, recorded in `51fb206e`), amendment 4 (`8bd9fed1`, recorded in `d3b26f56`), amendment 5 (`f1d67902`, recorded in `f9199198`), amendment 6 (`5997eefc`), amendment 7 (`16e1fdb0`, recorded in `bc2b7891`), amendment 8 (`a6c0d79d`), amendment 9 (`80b9ee4a`, recorded in `0cb2ad67`), amendment 10 (`28c9705e`, recorded in `15992df5`) amendment 11 (`289313f8`, recorded in `03a6dc31`) and amendment 12 (`5a6cb090`, recorded in `53694782`). Progress observations 1-26 and integrations 1 (PR #31) and 2 (`56080b2f`) are kept. The amendment sections below are kept as written.

## Amendment 17 (2026-11-12), approved

**Why:** recording the 05-07 gate rerun showed both OIDC E2E runs (EdBright and BProton) at 92 passed and 154 skipped. That is over the 150 skip ceiling set from the Windows run, because specs added since then skip without their fixtures. Amendment 16 should have raised these ceilings with the `lms-e2e` one.

**What changes (integration 4, ceiling commit `d92d47e9`, 1 file):** `scripts/lms/verify-phase5-evidence.mjs` allows 154 skips for `lms-e2e-oidc` and `lms-e2e-oidc-bproton`; the pass floors (90 and 89) are unchanged. Controls 65/65. With this change in place, a dry run of the rebuilt evidence (the batch re-check assumed) is accepted with no blockers.

No plan, record or batch control changes. The amendment binds `f591b67f` → `d609cb37…`. New batch digest: `cb39f10199c1b4aa00e936dc9000460755a5edbfd1314e829fc392f25f5901b2`.

## Amendment 16 (2026-11-12), approved

**Why:** the 05-07 gate rerun on this macOS host (revision `fc4de3a6`, 3 h 34 min) found:
- **backend:** one real failure, `the showcase renderer still emits only persona and service-account users`. PR #31 (`7fad2f20`, integration 1) made `renderRealm` require `LMS_AUTH_KEYCLOAK_SECRET`. The Windows gate's backend step tested `d7ad3723`, from before PR #31 landed, so it did not see this.
- **csrm-e2e:** 284 passed, 11 failed, 40 skipped. The failures are the nine decision-9 runs plus two timing flakes, `response-stage` "the editing pause holds" and `request-attachments` COLLAB02_UAT012; each passes 2/2 alone. The validator allowed only one rerun.
- **lms-e2e (default run):** 4 passed, 242 skipped. The specs added since the Windows run skip without fixtures, which is over the 236 skip ceiling.
- **lms-unit:** 198/198. The operator also asked for the Windows-only `development-adapter.test.ts` failures to be fixed.

**What changes (integration 3, fix commit `28f1a124`, 4 files):**
- `apps/backend/tests/lms-domain-development-people.integration.test.ts` supplies the LMS client secret. The targeted rerun passes 15/15 (3 PostgreSQL skips).
- `apps/lms/src/lib/auth/development-adapter.test.ts` sets `TEMP` and `TMP` as well as `TMPDIR`, and skips only the symbolic-link refusal case on Windows `EPERM`.
- `scripts/lms/verify-phase5-evidence.mjs` (+ test) accepts a `reruns` list. Each passing rerun explains one failure beyond an allow-list and counts toward the pass floor. The default `lms-e2e` skip ceiling becomes 242. Controls 65/65.

No plan, record or batch control changes. The amendment binds `b98155b3` → `bc9e65ee…`. New batch digest: `d609cb37c2f79364f40d85b94903000f95f782be9f4c8f68438047472f26b724`.

## Amendment 15 (2026-11-12), approved

**Why:** the 05-07 gate logs that `05-EVIDENCE.md` binds exist only on the Windows host, so the evidence cannot be accepted on this macOS host. The operator ruled on 2026-11-12 to rerun the 05-07 standing gate here. Amendment 14's Task 6 forbade product runs, and a committed pending amendment cannot be edited, so this amendment rewrites Task 6.

**What changes now:** 05-07 Task 6 reruns every 05-07 gate command at one revision on this host, re-records the 05-07 evidence entry from the new logs, and rebinds the evidence to the approved batch (26 observations, integrations 1 and 2). Its path is `05-EVIDENCE.md` only; the 05-07 summary is free text. No record, control or product file changes.

The amendment binds `7a1a28e2` → `f6553410…`. New batch digest: `bc9e65ee2b602e8196ad8ff2b3da2f4f1dc3dd0c361044844b69f9e9d4df9b35`.

## Amendment 14 (2026-11-12), superseded by amendment 15

**Why:** `05-EVIDENCE.md` binds the exact batch digest, the 05-07 plan digest and the recorded progress. Amendment 13 changed the batch digest and added integration 2, so `verify-phase5-evidence.mjs` refuses with "Stale batch digest". All five 05-07 tasks are complete, so no observation can update the evidence without a new task. Amendment 13 should have included one.

**What changes now:** 05-07 gains Task 6 on `05-EVIDENCE.md` only (already in the 05-07 inventory), and the manifest re-binds the 05-07 plan digest and coverage. No record, control or product file changes.

**What changes after approval (05-07 Task 6, observation 27):** `05-EVIDENCE.md` gets the approved batch digest and plan digests, progress 26 observations with integrations 2, and one dated line saying why. No recorded command, outcome, log or ruling changes. No product test runs, because `56080b2f` only renames packages and changes an environment default.

The amendment binds `d7d790a2` → `234adcdd…`. New batch digest: `f65534106347caa71edf900007cf0dad3fcd2315f027615b6e232dbf67e106de`.

## Amendment 13 (2026-11-12), approved

**Why:** operator commit `56080b2f` landed on `lms` after amendment 12 was approved. It renames `@csrm/strapi` to `@idambox/backend`, `@csrm/web` to `@idambox/csrm` and the root project to `idambox`; sets `LMS_DEV_IDENTITY=true` in `apps/lms/.env.example` (with the matching `scaffold.test.ts` assertion); and removes the unused `lmsAppIsEnabled` flag. 28 files changed. The batch binds every change since its baseline to a reviewed observation, so `--approved` now refuses ("Unlisted or unexplained working-tree drift: .claude/launch.json"), and `verify-phase5-evidence.mjs` refuses with it.

**What changes (manifest only; no plan, record, control or product file changes):**
- Integration 2 records `a664f910`..`56080b2f` (exactly the one commit) after observation 26, each of the 28 files bound by its before and after digest, the same way amendment 10 recorded PR #31. None of them is a protected or review input.
- The amendment names `05-07`, whose plan bytes are unchanged.

**Security note:** the new default does not open the development bridge outside development. `resolveRuntimeMode` (`apps/lms/src/lib/auth/runtime.ts`) still returns `unavailable` for a production build without runtime attestation, outside `LMS_ENVIRONMENT=development`, or with OIDC also enabled (`05-SECURITY.md`, T-05-07). `LMS_AUTH_OIDC_ENABLED` stays `false`.

**After approval:** record the approval (`--approved` exits 0), run `node scripts/lms/verify-phase5-evidence.mjs`, then close Phase 5.

The amendment binds `5a6cb090` → `1c1a19b5…`. New batch digest: `234adcddcfc841147f3136f08921f7b30bee26a2731fd93a4fe1090ce470dddb`.

## Amendment 12 (2026-11-12), approved

**Why:** `05-REVIEW.md` found one critical issue and seven warnings in files the batch covers, and the operator ruled to fix all eight.
- **CR-01:** the evidence validator accepted any ancestor commit as a gate revision.
- **WR-01:** a section Retry signed the user out once the access token expired.
- **WR-02:** the membership read ran without its grant and showed a permanent false notice.
- **WR-03 to WR-06:** the evidence validator accepted substring command matches, one free-text ruling for every failure, uncounted E2E skips, and an unverified APPROVED status.
- **WR-07:** the batch verifier guarded only uncommitted rewrites.

**What changes now (controls, in this commit):**
- `verify-phase5-contract-batch.mjs` walks every committed manifest version from the first approval. Each must keep its decision and frozen content and only append progress, except that a new amendment may re-bind the batch it names, and a pending batch may be approved. Checked against all 43 committed versions: no violation.
- Phase verification reports (`05-UAT.md`, `05-VERIFICATION.md`, `05-REVIEW.md`, `05-SECURITY.md`, `05-UI-REVIEW.md`) are no longer drift.
- The controls gain the matching cases: 86 tests, 84 passing. The two failures are the symbolic-link case on this Windows host and the real-manifest case, which needs this commit.

**What changes after approval (05-07 Task 5, 14 paths, all already on the baseline surface):**
- **WR-01:**
  - Inside a server action, an expired access token with a live refresh token reloads the referring shell page so the proxy refreshes it.
  - Concurrent requests with the same session share one refresh, never for a server action.
- **WR-02:** the membership read runs only with its grant; 401 is `expired`; the notice shows only when the read is unavailable.
- **CR-01 and WR-03 to WR-06** (in the validator):
  - ordered gate revisions;
  - whole-row summary matches;
  - logs for every completion-gate command;
  - Playwright counts and floors for logged E2E;
  - per-command, attributed, dated, digest-bound rulings;
  - stricter axe and contrast heuristics;
  - batch re-verification.
- The evidence carries per-command rulings and counts.

Trial results (set aside in `apps/lms/.tmp/amendment12/`, git-ignored):
- unit 172 + 17
- `shell.spec.ts` 67 passed
- the WR-01 E2E fails 6/6 without the fix and passes 10/10 with it
- evidence controls 64/64

The amendment binds `289313f8` → `c38dcfbd…`. New batch digest: `1c1a19b5467372b2d97af618c7bcc29a876d08ee91757d6c0dc5dc8431962721`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. After the recording commit, `--approved` and `--implementation 05-07` exit 0 with next task 5. Then apply Task 5 as observation 25 (code and tests) and observation 26 (evidence).

## Amendment 11 (2026-11-11), approved

**Why:** 05-07 Task 3 (observation 23) wrote `05-EVIDENCE.md`. The validator found it structurally valid and refused Phase 5 acceptance on three blockers. The operator ruled 2026-11-11 to close all three:
1. The 05-01 backend timing-only failure is closed by the passing backend run of the 05-07 gate.
2. The 05-04 gate's unrecorded full LMS unit, build and E2E runs are closed by the passing runs at the 05-05 gate.
3. The two Windows-only `development-adapter.test.ts` failures at the 05-07 gate are accepted as a host limitation under the Windows-host ruling for P5-21.

Recording these rulings changes the evidence and its validator, which observation 23 froze. The batch allows no observation after a plan's last task.

**What changes:**
- `05-07-PLAN.md` gains Task 4 ("Record operator rulings on Phase 5 acceptance blockers") on Task 3's three paths, and its estimate lists 4 tasks. Tasks 1-3 are unchanged.
- `lms-shell-membership.md` lists Task 4 and its block digest.
- After approval, Task 4 makes these changes:
  - The validator lets a closure cover a blocked command as well as a failed one.
  - It accepts a failed or blocked command that no later plan can rerun only when the command is marked `accepted: "operator-ruling"` and that plan's gate records the ruling.
  - New controls refuse an acceptance without a ruling, an acceptance of a passing command or of an unknown kind, and a closure of a passing command.
  - The evidence gains the three rulings, the closures and the acceptance, and an empty blocker list. Recorded commands, outcomes, logs and summaries are unchanged.
- Trial (scratch copies, nothing committed): the evidence controls pass 44/44, and the real evidence with the rulings applied is accepted with no blockers.
- The batch verifier, its controls and every other plan are unchanged. The amendment binds `28c9705e` → `0dcd9211…`.
- New batch digest: `c38dcfbd6d0c2d3d7ee6c8935e416b62aab24c2e147d02fbf01f9e2275afb3ee`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. After the recording commit, `--approved` and `--implementation 05-07` exit 0 with next task 4. Then apply Task 4 and record it as observation 24.

## Amendment 10 (2026-11-11), approved

**Why:** at 20:35, during the standing gate after 05-07, the operator fast-forwarded `lms` from `d7ad3723` to `77c968eb` (merge of PR #31). None of its 122 changed files has a reviewed observation, so `--approved` refuses with "Unlisted or unexplained working-tree drift". 4 of them are on the batch surface: `apps/lms/next.config.ts`, `apps/lms/src/app/api/auth/[...nextauth]/route.ts`, `apps/lms/src/lib/auth/auth.test.ts`, `apps/lms/src/lib/auth/configuration.ts`.

**What changes:**
- `scripts/lms/verify-phase5-contract-batch.mjs` gains `integrations`. Each one is an operator-merged commit range (`from`..`to`), and it must:
  - lie between the baseline and HEAD, with each integration following the one before it;
  - record exactly the files `git diff from to` changes, each with its before and after digest, bound by `filesSha256`;
  - name an attributed operator, a date, a reason, and the observation count it follows (`afterProgress`).
  Its surface files must start from the bytes the observations left; summaries and bookkeeping are exempt. Its after digests become the expected tree for later observations and for the drift check. An integration may not touch a protected path, a review input, a control, the manifest or a plan contract.
- `scripts/lms/verify-phase5-contract-batch.test.mjs` gains 14 controls. They cover acceptance; the digest binding; extra, omitted and stale files; protected paths and plan files; ancestry; a synthetic operator; a future position; a diff that ignores the observed tree; drift without the integration; and placement after earlier observations.
- `05-07-PLAN.md` gains an `<amendment>` note after its preconditions. No task block, path list or record changes.
- The batch records integration 1: `d7ad3723`..`77c968eb` after observation 22, 122 files, `filesSha256` `97bdc98c684f459d42a15afffadd2e929e8b07b9f3237e705d546b74a3c5445c`. The amendment binds `80b9ee4a` → `c97a7829…`.
- New batch digest: `0dcd921112bd642676cbc89d04a0fc8949f923b96a32b5679412a7a170b3ca32`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. After the recording commit, `--approved` and `--implementation 05-07` exit 0 with next task 3. Then record Task 3 (the evidence validator and `05-EVIDENCE.md`) as observation 23.

## Amendment 9 (2026-11-11), approved

**Why:** with the operator's local `apps/lms/.env` moved out, `node apps/lms/scripts/verify-theme-builds.mjs` stops on this Windows host with "Installed pnpm version unavailable" before any build. Its `spawnSync('pnpm', ['--version'])` cannot start the `pnpm.cmd` shim without a shell (pnpm 11.24.0 is installed and on PATH). The runner belongs to 05-05 and is outside every 05-07 path.

**What changes:** `05-07-PLAN.md` Task 2 lists `apps/lms/scripts/verify-theme-builds.mjs`, with an `<amendment>` note. On win32 only, the runner sends that one constant query through the shell (`spawnSync('pnpm --version', { shell: true })`). The command, the downloads-off environment, the builds, the server runs, the theme assertions and the evidence are unchanged. Trial (restored, nothing committed): with `shell` on win32 the runner exits 0. Both themes build separately and every server run passes, and `next-env.d.ts` is restored.

- `lms-shell-membership.md` lists the path under 05-07 Task 2 and refreshes its block digest. The path is already in the baseline surface (absent at `baselineHead`); its expected bytes are the 05-05 observation. The verifier, controls and every other plan are unchanged. The amendment binds `a6c0d79d` → `975225bc…`.
- New batch digest: `c97a7829f1c90c8eb2e2e4d231f2ef1baee437b0f484a7ce03e378bca1b6c3ae`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. After the recording commit, `--approved` and `--implementation 05-07` exit 0 with next task 2. Then apply the runner edit, run it, and record observation 22 (Task 2 completed) for the runner path.

## Amendment 8 (2026-11-11), approved

**Why:** 05-07 Task 2's new both-theme suites (`accessibility.spec.ts`, `responsive.spec.ts`, `states.spec.ts`) ran against both actual production builds, default EdBright and `IDAMBOX_LMS_THEME=bproton`, at 1440x900 and 375x812. Two failures are production defects in files of 05-06, outside every 05-07 path, and they fail in both themes:

1. At 1440x900 the header shows the mobile Menu trigger beside the persistent sidebar. UI-SPEC "Layout" puts Menu in the header only below 768px. `globals.css` hides `.lms-mobile-menu` from 768px, but the Button primitive's `inline-flex` utility outranks that component-layer rule.
2. With the account menu open, axe WCAG 2.2 AA reports `aria-hidden-focus` on `.lms-shell`. The modal Radix dropdown hides the rest of the page with `aria-hidden` but does not make it inert, so its links and buttons stay focusable.

A trial (stashed, nothing committed) adds `md:hidden` to the trigger in `mobile-navigation.tsx` and `modal={false}` to the dropdown in `account-menu.tsx`. With the trial, every LMS suite passes on EdBright: the Task 2 suites, the journey and isolation suites, `auth.spec.ts` (OIDC) 87 passed and 4 skipped, and `shell.spec.ts` (development) 63/63, including its keyboard test for the account menu's arrows, Escape and focus return.

**What changes:** `05-07-PLAN.md` Task 2 lists `apps/lms/src/components/shell/mobile-navigation.tsx` and `apps/lms/src/components/shell/account-menu.tsx`, with an `<amendment>` note. Only those two edits are made. No test threshold, axe rule or exclusion changes, and no other production file changes.

- `lms-shell-membership.md` lists the two paths under 05-07 Task 2 and refreshes its block digest. Both paths are already in the baseline surface (absent at `baselineHead`); their expected bytes are the 05-06 observations. The verifier, controls and every other plan are unchanged. The amendment binds `16e1fdb0` → `7e57fef9…`.
- New batch digest: `975225bccdfd274c0e0d4a6ca7bbf7f1c337027fca66fdab80b8381c4b7a2db5`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. After the recording commit, `--approved` and `--implementation 05-07` exit 0 with next task 2. Then `git stash pop` the stash `05-07 task 2 work and trial shell fixes pending amendment 8`, review, run the Task 2 suites in both themes, and record observation 21.

## Amendment 7 (2026-11-11), approved

**Why:** the 05-06 standing gate (`5f724a51`) failed one backend test, and only on time. `apps/backend/tests/iam-write-discipline.unit.test.ts` "production src writes IdamBox users only through the Document Service" took 60322 ms against its 60-second budget, and 61935 ms when rerun alone. The inventory found no violation. No backend file has changed since 05-04, and on this host the test took 58673 ms (05-03), 59064 ms (05-04) and 59790 ms (05-05). A CPU profile shows the TypeScript program and checker take about 3.6 s, and the interprocedural fact walk in `apps/backend/scripts/idambox-user-write-guard.ts` about 58 s. A trial that memoised binding signatures and visibility filtering per binding version saved under 1 s; it was restored and nothing was committed. The guard is outside every Phase 5 path.

**What changes:** `05-07-PLAN.md` Task 1 lists `apps/backend/scripts/idambox-user-write-guard.ts`, with an `<amendment>` note. Before the journey work, Task 1 makes the guard faster without changing what it reports: same rules, protected targets, depth limit and fail-closed behaviour, and an unchanged result for every existing negative control. The test file, its 60-second budget and its coverage floor do not change. Acceptance needs an orchestrator-run inventory well under the budget on this host, the unchanged `iam-write-discipline` suite passing, and the full backend suite plus `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts`, because this is shared backend code. 05-06 closes once the backend gate passes with the faster guard.

- `lms-shell-membership.md` lists the path under 05-07 Task 1 and refreshes its block digest. The guard is added to the baseline surface at its `baselineHead` digest; it is unchanged since then. The verifier, controls and every other plan are unchanged. The amendment binds `5997eefc` → `936539ab…`.
- New batch digest: `7e57fef9ec3c5a864e943c20674901022307a329eb1d8b894eb126a9d50d4b54`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. After the recording commit, `--approved` and `--implementation 05-07` exit 0.

## Amendment 6 (2026-11-11), approved

**Why:** 05-05 Task 3's actual-build proof (`node apps/lms/scripts/verify-theme-builds.mjs`) checks the real sign-in page against UI-SPEC and found three defects in files of completed plans. No remaining plan lists `button.tsx` or `sign-in/page.tsx`; 05-06 lists `globals.css` but not for this.

1. `apps/lms/src/app/globals.css`: `.lms-page-title` and `.lms-button` set no letter-spacing (computed `normal`). UI-SPEC requires page title -0.02em (-0.56px at 28px) and action -0.025em (-0.35px at 14px). Both themes already define `--text-heading-lg-tracking` (-0.02em) and `--text-button-tracking` (-0.025em).
2. `apps/lms/src/app/sign-in/page.tsx`: the card uses `rounded-card`, which no token defines. UI-SPEC requires the base/card radius `--radius-lg` (10.4px EdBright, 8px BProton), which `rounded-lg` supplies.
3. `apps/lms/src/components/ui/button.tsx`: `outline-none` suppresses the base `:focus-visible` rule (2px solid, offset 2px, `--ring`, which is `var(--focus-ring)` in both themes) and leaves only a box-shadow ring. UI-SPEC requires the solid outline and forbids relying on box-shadow alone.

**What changes:** `05-05-PLAN.md` Task 3 lists the three files, with an `<amendment>` note. Task 3 makes exactly these edits: two `letter-spacing` declarations using the existing tokens, `rounded-card` to `rounded-lg`, and removal of `outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`. No token, colour, CSRM or other LMS file changes.

- Trial (saved, restored; nothing committed): with these edits and the Task 3 spec's comparison fixes, the proof passes for both themes, each served as built and with the theme variable changed after the build: sign-in 2/2 at 1440x900 and 375x812, and the 8 dependent cells reported as pending. Without them, EdBright fails at the page-title letter-spacing.
- `lms-shell-membership.md` lists the three paths under 05-05 Task 3 and refreshes its block digest. The verifier, controls and every other plan are unchanged. The amendment binds `f1d67902` → `677bd59c…`.
- The executor's uncommitted Task 3 work stays in local stash `05-05 task 3 executor work pending amendment 6` until approval.
- New batch digest: `936539ab6fae4087c6bc8589d6766cd0993600afbda43dc2498ea3dd26c1a3f4`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. After the recording commit, `--approved` and `--implementation 05-05` exit 0; then restore the stash, apply the three edits, rerun the proof and record Task 3.

## Amendment 5 (2026-11-10), approved

**Why:** the operator fixed `apps/lms/next.config.ts` on the Windows host (`bc832596`, merged into `lms` in `494361a7`). There, `node:path` `normalize()` rewrote the default `.tmp/build` to `.tmp\build`, so the configuration rejected its own default `LMS_NEXT_DIST_DIR` and `pnpm dev` failed. After the merge, `--approved` refused with unexplained working-tree drift. The operator chose to keep the fix and bring it into the batch rather than revert it.

The verifier explains a changed implementation file only through a serial progress observation inside the current task's paths, and the cursor is at 05-04 Task 1. An amendment note on 05-02, where the file was created, cannot explain the change, and changing the verifier would need its own review.

**What changes:** `05-04-PLAN.md` Task 1 lists `apps/lms/next.config.ts`, with an `<amendment>` note.

- The listing exists only so the orchestrator can record the merged fix as a 05-04 Task 1 observation. Task 1 makes no further change to the file, and the fix is unrelated to membership.
- The fix compares against `posix.normalize()` and rejects both POSIX and win32 absolute paths. Only a directory directly inside `.tmp` is accepted, as before, so the check is the same or stricter on every platform.
- `lms-shell-membership.md` lists the path and refreshes the 05-04 Task 1 block digest. The verifier, controls and every other plan are unchanged. The amendment binds `8bd9fed1` → `55ce523f…`.
- The executor's uncommitted 05-04 work stays in the local stash until approval. Because pending mode accepts no new observation, the working tree holds the pre-fix `next.config.ts` bytes (uncommitted) while the amendment is pending; the committed fix is untouched.
- New batch digest: `677bd59cec4b5c4f6a7371bd3f6d24d956b4a4abcc254ccac633f5d4e66f9cb6`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. After the recording commit, restore the committed `next.config.ts`, record it as the next 05-04 Task 1 observation and commit; then `--approved` and `--implementation 05-04` exit 0.

## Amendment 4 (2026-11-10), approved

**Why:** `apps/backend/src/bootstrap/seed-lms-data.ts` validates the LMS catalogue before it seeds anything, and refuses any catalogue without exactly 2 Roles, 15 Functions and 43 FunctionAPIs. The approved catalogue now holds 44 FunctionAPIs (`function.profile.profile.api.03`), so the LMS seed would stop with `LMS_CATALOGUE_INVALID: counts` and write nothing. The executor found it while finishing 05-04 under amendment 3 and stopped without editing it. The orchestrator's amendment 3 search covered tests and scripts only; a repeat search of all backend, package, script and application source for hard-coded operation or FunctionAPI counts finds no other instance. The remaining `47` checks belong to the unchanged Phase 4 ledger.

**What changes:** `05-04-PLAN.md` Task 1 adds `seed-lms-data.ts`, with an `<amendment>` note.

- Only the FunctionAPI count changes from 43 to 44, together with the doc comment that states it. The role and function counts, every other validation rule, the `IDAMBOX_SEED_LMS` flag, the single transaction and the write behaviour stay unchanged.
- `lms-shell-membership.md` lists the path and refreshes the Task 1 block digest. The verifier, controls and every other plan are unchanged. The amendment binds `99fa0f1e` → `37498ea4…`; the new batch digest is `55ce523fa624e159e927f840024977e60853b4c527a87ebe2b87126f1c530878`.
- The executor's uncommitted 05-04 work is held in a local stash, unreviewed, until approval; nothing beyond observation 8 is recorded.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. Then `--approved` exits 0 after the recording commit, and `--implementation 05-04` resumes.

## Amendment 3 (2026-11-10), approved

**Why:** 05-04 adds `GET /api/v1/lms/me/membership` to the existing `lms-class` academic router. Three existing backend tests outside 05-04's paths would refuse that additive route, and the plan says to stop and amend in that case:

- `apps/backend/tests/helpers/lms-endpoint-runtime.ts`: `assertReviewedLmsRoute` admits an `lms-*` route only from the Phase 4 ledger (`lms-endpoint-contract.md`). `assertReviewedLmsApis` applies it to every mounted LMS route, so each of the 18 suites using the helper would fail with "Unreviewed LMS route".
- `apps/backend/tests/lms-endpoints-contract.integration.test.ts`: the content route table must equal exactly the 46 ledger operations.
- `apps/backend/tests/lms-domain-seeds.integration.test.ts`: asserts exactly 43 seeded FunctionAPIs, which becomes 44 with `function.profile.profile.api.03`.

The executor found the first two and stopped without editing them; the orchestrator found the third by searching every backend test and script for ledger-only checks and hard-coded counts. The matrix, concurrency and domain-model suites look up ledger rows by number or route file and are unaffected.

**What changes:** `05-04-PLAN.md` Task 2 adds the three files, with an `<amendment>` note.

- Each recognises only the approved membership operation from `lms-shell-membership.md`, as one exact addition with the same bearer, application, FunctionAPI and record-scope assertions. The content route table must equal the 46 ledger operations plus that one, and the seed counts become 44 FunctionAPIs with `api.03` under the existing profile Function for both roles.
- The historical Phase 4 ledger, the 47-row LMS matrix and every existing assertion stay unchanged; no check becomes broader than an exact allow-list.
- `lms-shell-membership.md` lists the three paths and refreshes the Task 2 block digest. The verifier, controls and every other plan are unchanged. The amendment binds `118b7ede` → `0d03e79c…`; the new batch digest is `37498ea49a2c6fa5f502f1debe6c82e58a673fdf3b857708e01b6c67a0c7b0d1`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. Then `--approved` exits 0 after the recording commit, and `--implementation 05-04` resumes at Task 1, finishing the partial work recorded in observation 8.

## Amendment 2 (2026-11-10), approved

**Why:** `apps/lms` uses a `src/app` layout, and Next loads `proxy.ts` only from `src/` in that layout. The planned root `apps/lms/proxy.ts` was never compiled: the build's middleware manifest was empty, so no CSP or security header, protected-route redirect or session refresh ran. The orchestrator found this when the isolated OIDC journeys failed. A trial copy at `apps/lms/src/proxy.ts` made all 10 OIDC journeys pass, the development journeys pass 4/4, and the CSP, `X-Frame-Options` and `Cache-Control` headers appear. The trial copy was removed.

**What changes:** `05-03-PLAN.md` Task 3 adds `apps/lms/src/proxy.ts` and `apps/lms/e2e/scaffold.spec.ts` to its files, with an `<amendment>` note.

- The proxy moves into `src/`, the root file is deleted, and `proxy-refresh.test.ts` imports the new location. Proxy behaviour does not change.
- The obsolete 05-02 scaffold smoke spec is deleted, along with its `testIgnore`. `/` now redirects to sign-in, and `auth.spec.ts`'s public sign-in test covers theme, reflow and no private content.
- `lms-shell-membership.md` cites both paths and refreshes the Task 1 and Task 3 block digests changed by amendments 1 and 2.
- The verifier, the controls and every other plan are unchanged. The amendment binds `fac080bb` → `664ac998…`.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests. Then `--approved` exits 0 after the recording commit, and `--implementation 05-03` resumes at Task 3.

## Amendment 1 (2026-11-10), approved

**Why:** 05-02 created `apps/lms/package.json` without the shell dependencies that the plan's research named (`05-RESEARCH.md`, "Next, React/DOM, next-auth, server-only" and "design-tokens, web-auth, strapi-client"). No later plan lists `apps/lms/package.json` or `pnpm-lock.yaml`, so the verifier would refuse 05-03's auth work, 05-06's shadcn primitives and 05-07's axe suite as out-of-scope changes.

**What changes:**

- `05-03-PLAN.md` Task 1 adds `apps/lms/package.json` and `pnpm-lock.yaml` to its files. A new `<dependencies>` note pins the versions `apps/csrm` already resolves:
  - dependencies: `@idambox/web-auth` (`workspace:*`), `next-auth` 5.0.0-beta.32, `zod` 4.4.3, `radix-ui` 1.6.7, `lucide-react` 1.30.0;
  - devDependencies: `@axe-core/playwright` 4.11.0, `@testing-library/user-event` 14.6.1.

  The orchestrator installs them offline. The lockfile change stays within the `apps/lms` importer, with no new resolution. No other plan, record, task behaviour or protected surface changes, and both records already cite both paths.
- The verifier gains an amendment path (an `amendments` list, which is part of the batch digest):
  - Each amendment binds the batch digest of the manifest at the revision the operator last reviewed (`41a9dee7` → `9cbb4c3d…`).
  - Only the plans an amendment names may differ from the baseline, and their current bytes must match the new plan digests.
  - A pending amendment must keep the committed observations exactly. Earlier observations keep the digest that was approved when they were recorded.
  - A renewed approval must review a revision after the amended one.
- The control suite gains 11 amendment tests. The real-manifest test now accepts either state: `--approved` fails while PENDING and passes once APPROVED.

**To approve:** record APPROVE with operator, date and a reviewed revision at or after the amendment commit. Confirm the new batch digest and the current record, control and plan digests, as in the original decision. Then `--approved` exits 0 after the recording commit, and `--implementation 05-03` resumes at Task 1.

## Reviewed baseline provenance

Current committed plan baseline HEAD: `a3ce8d2581d93d2c993fb9da5183785ea952624f`. Baseline tree: `16b96afd13be8bd50ae3d2e058fc615ebc91a27e`. Initial working tree: clean. These are immutable provenance, not an operator-reviewed implementation revision. The reviewedRevision field stays null while pending. Exact absent baseline paths are null; existing files carry SHA-256 values. No commit or shared implementation was performed.

## Exact review inputs

- `docs/contract-gaps/lms-shell-membership.md`: `abb8422f2e5164873e41ec16ab91b41368d00b795ee9ee04b71a2a19eb7e90fb`
- `docs/contract-gaps/lms-shell-edbright-contrast.md`: `db4a2f944161ee0b4887534bb4d7e7a0e9c9ab3fb21df8eabb65858ff8ff75dc`

Both controls, all seven committed plans and five authoritative phase references are bound below. Per-plan paths, task-block behavior digests, exact baseline files, one proposed operation, response/error schemas, both-role Function mapping, matrix cases and four token replacements are included in full. The records contain the reviewable compatibility, verification and rollback details.

Immutable batch digest for the current exact proposal: `9cbb4c3d00555f63b0d111b232eb2aa3a4317bfe7cf4400d08cae828e50faa53`. This value is review information only; batchDigestConfirmed remains null.

## Control and progress protocol

`--pending` verifies exact bindings and the unchanged implementation tree, accepts only this wholly unset decision/empty progress, and grants nothing. `--approved` requires APPROVE, a calendar date, attributable operator, wholeBatch true, reviewed commit in baseline/current ancestry, and exact record/control/plan agreement plus batchDigestConfirmed. The batch digest is SHA-256 of recursively key-sorted compact JSON, retaining array order, excluding only status, approval, reviewedRevision and progress. This binds every frozen field, including baseline, references, coverage and token proposal. It supports review of exact uncommitted preparation bytes without fabricating an implementation commit. The operator's reviewedRevision identifies repository ancestry, while explicit digest agreement identifies the uncommitted reviewed bytes. No commit is required to check observations.

`--implementation 05-NN` additionally requires the next numeric plan and task. Every earlier task must have an ordered completed observation; in-progress observations keep the same cursor until completed. An observation names sequence, owner orchestrator, plan/task/status, immutable baselineHead and batchDigest, exact files {before, after}, diffSha256 of canonical files JSON, and contractReview {operator, date, decision compatible, acceptedBehavior, diffSha256}. Before hashes chain from baseline/cumulative observations; after hashes must match the current restored tree. Any generated/untracked/deleted/unlisted or future-plan mutation without an observation fails. Earlier-plan checks reject later-plan progress. Observations never supply operator approval. No concurrent writers or manifest updates. A recorded HEAD decision/progress prefix cannot be rewritten. Before the first recording commit, the orchestrator must retain the prior observation prefix and remain the only writer; uncommitted bytes alone cannot authenticate who wrote a decision.

Only the five preparation files, exact 05-01..05-07 summaries and the orchestrator's workstream bookkeeping (`.planning/workstreams/lms/STATE.md`, `ROADMAP.md` and `REQUIREMENTS.md`, progress and status text only, never contract inputs) are bookkeeping exceptions. Configuration and every other planning file are not. Every other tracked/nonignored new path is compared against baseline or explicitly reviewed cumulative observations. Ignored runtime evidence is not a contract input and must remain contained. Symlink roots/ancestors/leaves, dangling links and path escapes are refused. Protected no-change paths are pinned below and cannot be progress targets. There is no silent merge, integration or digest rebase protocol; a material amendment returns to this checkpoint with renewed whole-batch agreement.

## Gate evidence and checkpoint

Only the two requested targeted socket-free checks belong to this preparation. The control suite invokes real `--approved` as a negative child check and requires a nonzero exit; approved success fixtures are injected in memory, never a real decision. Standing gates have NOT RUN here. The orchestrator must run the full 05-01 standing gate before accepting checkpoint evidence; commands are in the membership record and 05-01-PLAN.md. Future LMS/tooling/contrast/auth/browser proofs remain pending/BLOCKED, never passed or borrowed from Phase 4. No later plan may mutate the shared spec, catalogue, backend or tokens while this manifest is pending.

To resume, an actual operator must identify the whole exact reviewed batch, date and revision and confirm all record/control/plan digests and the immutable batch digest. Until then Task 3 awaits approval and execution stops. No default, automation, elapsed time, test or earlier approval substitutes for that decision. This document makes no such decision.

## Non-interactive resolutions

- Use current HEAD with committed plans as the clean baseline; leave reviewedRevision and operator fields null. Bind uncommitted bytes by exact digest agreement rather than inventing a review commit or approval.
- Preserve the finalized plan file inventories and task scopes; numeric serial order applies even for app-local preparation. Existing Phase 4 approval bytes and every other Phase 4 file remain untouched by this run.
- Propose the strict response schema name LmsMeMembershipResponse and academic.getMembership handler within the named owning files. Existing error envelope statuses stay compatible without inventing persistent membership conditions.
- Preserve the historical 47-row LMS matrix. Add a separate membership matrix in the already planned test paths, keeping original CSRM fixtures/assertions and inventory sets unchanged. Any helper change beyond those inventories requires an amendment.
- No long-lived stack/build runs occur, so idle-sleep prevention and live worker allocation are not needed for these short checks. Use Node's serial top-level test execution and repository-local ignored process temp roots; orchestrator owns host/pnpm/worker evidence for standing gates.

## Protected no-change surfaces

- `apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json`
- `apps/backend/src/api/application/content-types/application/schema.json`
- `apps/backend/src/api/role/content-types/role/schema.json`
- `apps/backend/src/api/function/content-types/function/schema.json`
- `apps/backend/src/api/function-api/content-types/function-api/schema.json`
- `apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json`
- `docs/references/idambox-csrm-role-function-api-catalogue.json`
- `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`
- `apps/backend/src/api/csrm-current-user/routes/access.ts`
- `packages/design-tokens/bproton.css`
- `packages/design-tokens/semantic.css`
- `docs/contract-gaps/lms-endpoints-approval.md`
- `scripts/lms/verify-phase4-contract-batch.mjs`
- `scripts/lms/verify-phase4-contract-batch.test.mjs`

## Manifest

```json
{
  "version": 1,
  "batch": "lms-phase5-05-01",
  "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
  "baselineTree": "16b96afd13be8bd50ae3d2e058fc615ebc91a27e",
  "initialWorkingTree": {},
  "status": "APPROVED",
  "reviewedRevision": "f892e16b5abe01d4d34b3e45d5bd9a93209d13f8",
  "records": {
    "docs/contract-gaps/lms-shell-membership.md": "2d4079bc2040b00130025cadbb72327aec854d2f934bca5694eed49952fc479a",
    "docs/contract-gaps/lms-shell-edbright-contrast.md": "db4a2f944161ee0b4887534bb4d7e7a0e9c9ab3fb21df8eabb65858ff8ff75dc"
  },
  "controlDigests": {
    "scripts/lms/verify-phase5-contract-batch.mjs": "bb0e18022d37b1b8869ce6ce5d309073dc9c8f818635e112bb529a57f3547c65",
    "scripts/lms/verify-phase5-contract-batch.test.mjs": "22265849e64d16e63fab7838b753f80c53dc2319e772e31cf30273271b44612c"
  },
  "referenceDigests": {
    ".planning/workstreams/lms/phases/05-apps-lms-shell/05-CONTEXT.md": "3e288de7f5d9e3f9c81a2a7aa859beeff99530a26234578640e8c6c768181f59",
    ".planning/workstreams/lms/phases/05-apps-lms-shell/05-UI-SPEC.md": "c54d88240f37498a83f79143b3cc4985231dd7970991ba6fe6472b60854b6128",
    ".planning/workstreams/lms/phases/05-apps-lms-shell/05-RESEARCH.md": "66ba2920b3c9f3c2d8fe10f06a0b9473c96082e24bc193535fea1ad74fa292c0",
    ".planning/workstreams/lms/phases/05-apps-lms-shell/05-PLAN-INDEX.md": "c52f3a7d56a3c215db34bd3481b2955f7d4c07ac2fee52d95ebf360bd1ee751d",
    ".planning/workstreams/lms/phases/05-apps-lms-shell/05-VALIDATION.md": "68e2f57b2201b4bb74f2714ae50926b97958810d4815834d8064f36d8babd2bf"
  },
  "planDigests": {
    "05-01": "67b2b3331f7607aa557fece1121e6a96f59fcbdd4609662f562910026d8d53a0",
    "05-02": "7a7fcd8ef3d860132c100a4da5da963e38ed37e787965e8305c3f05e59321846",
    "05-03": "69b7ed183300271d8360dae9aae0ef516586de8cc25eee312e3dc107a05284c1",
    "05-04": "25db5fccae9f214225abd782339d9c43c07ac39a9ca80dd659abe9ab3605e44f",
    "05-05": "965a19f93f1efc0fc8ad2a9f9cd328c3d90ddd8e6a9e379025ccb0af8a3b3163",
    "05-06": "6d0f02ce592a94d1d7093ad6285375d4cc33bb804146ee015a90d1e39f49fcb4",
    "05-07": "ad9f1c995ea188b5a5bfdff7abaded5a53d60e9f06f2b68550f8b230b68ab1bf"
  },
  "coverage": {
    "05-02": {
      "paths": {
        "apps/lms/package.json": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/tsconfig.json": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/tsconfig.e2e.json": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/next.config.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/next-env.d.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/eslint.config.mjs": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/postcss.config.mjs": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/components.json": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/.gitignore": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/.env.example": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/vitest.config.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/playwright.config.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/testing/setup.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/testing/scaffold.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/scaffold.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "pnpm-lock.yaml": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/src/app/layout.tsx": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/src/app/globals.css": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/src/lib/theme/build-theme.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/src/lib/theme/build-theme.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/src/lib/theme/fonts.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/src/app/page.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/button.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/utils.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/scripts/check-api-schema.mjs": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/scripts/check-api-schema.test.mjs": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/api/generated/schema.d.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/api/server-client.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/api/server-client.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ]
      },
      "tasks": [
        {
          "paths": [
            "apps/lms/package.json",
            "apps/lms/tsconfig.json",
            "apps/lms/tsconfig.e2e.json",
            "apps/lms/next.config.ts",
            "apps/lms/next-env.d.ts",
            "apps/lms/eslint.config.mjs",
            "apps/lms/postcss.config.mjs",
            "apps/lms/components.json",
            "apps/lms/.gitignore",
            "apps/lms/.env.example",
            "apps/lms/vitest.config.ts",
            "apps/lms/playwright.config.ts",
            "apps/lms/src/lib/testing/setup.ts",
            "apps/lms/src/lib/testing/scaffold.test.ts",
            "apps/lms/e2e/scaffold.spec.ts",
            "pnpm-lock.yaml"
          ],
          "behaviorSha256": "11a40f9e1162b288192cebb9d0d10c4e5f65683886203856210876c8cf05d405"
        },
        {
          "paths": [
            "apps/lms/src/app/layout.tsx",
            "apps/lms/src/app/globals.css",
            "apps/lms/src/lib/theme/build-theme.ts",
            "apps/lms/src/lib/theme/build-theme.test.ts",
            "apps/lms/src/lib/theme/fonts.ts",
            "apps/lms/src/app/page.tsx",
            "apps/lms/src/components/ui/button.tsx",
            "apps/lms/src/lib/utils.ts"
          ],
          "behaviorSha256": "5beddcfcbae3b7d0bdb963a0bc3eb33368ea9a3206103cf4d972384d1abdc4f0"
        },
        {
          "paths": [
            "apps/lms/scripts/check-api-schema.mjs",
            "apps/lms/scripts/check-api-schema.test.mjs",
            "apps/lms/src/lib/api/generated/schema.d.ts",
            "apps/lms/src/lib/api/server-client.ts",
            "apps/lms/src/lib/api/server-client.test.ts"
          ],
          "behaviorSha256": "7d7e34f7f96b1cc57da6b58d985925cef99977b056ead4a351dd9690c0bd85ad"
        }
      ]
    },
    "05-03": {
      "tasks": [
        {
          "paths": [
            "apps/lms/src/lib/auth/configuration.ts",
            "apps/lms/src/lib/auth/cookies.ts",
            "apps/lms/src/lib/auth/oidc.ts",
            "apps/lms/src/lib/auth/session-adapter.ts",
            "apps/lms/src/lib/auth/return-to.ts",
            "apps/lms/src/lib/auth/auth.test.ts",
            "apps/lms/src/app/api/auth/[...nextauth]/route.ts",
            "apps/lms/src/app/sign-in/page.tsx",
            "apps/lms/src/app/sign-in/actions.ts",
            "apps/lms/src/app/page.tsx",
            "apps/lms/package.json",
            "pnpm-lock.yaml"
          ],
          "behaviorSha256": "0b87934b301ee175c9176e2d519ad879de6429736397983038876bb3c1e7bc26"
        },
        {
          "paths": [
            "apps/lms/src/lib/auth/development-adapter.ts",
            "apps/lms/src/lib/auth/runtime.ts",
            "apps/lms/src/lib/auth/development-adapter.test.ts",
            "apps/lms/src/lib/testing/runtime-attestation.ts",
            "apps/lms/src/lib/testing/actors.ts",
            "apps/lms/src/lib/auth/actions.ts",
            "apps/lms/src/lib/api/server-client.ts",
            "apps/lms/src/app/sign-in/development-chooser.tsx"
          ],
          "behaviorSha256": "4f47202f1c97c41cd5024061d8a2722f437e7247057fdaf29940e657e5da0042"
        },
        {
          "paths": [
            "apps/lms/proxy.ts",
            "apps/lms/src/proxy.ts",
            "apps/lms/src/lib/auth/proxy-refresh.ts",
            "apps/lms/src/lib/auth/proxy-refresh.test.ts",
            "apps/lms/src/lib/security/csp.ts",
            "apps/lms/e2e/auth.spec.ts",
            "apps/lms/e2e/harness.ts",
            "apps/lms/e2e/scaffold.spec.ts",
            "apps/lms/playwright.config.ts",
            "apps/lms/.env.example"
          ],
          "behaviorSha256": "9ddb989b3f126a1c3e4dedf6941ba7ef42bf406d39bcc411ab7da82362f96711"
        }
      ],
      "paths": {
        "apps/lms/src/lib/auth/configuration.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/cookies.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/oidc.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/session-adapter.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/return-to.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/auth.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/api/auth/[...nextauth]/route.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/sign-in/page.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/sign-in/actions.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/page.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/development-adapter.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/runtime.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/development-adapter.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/testing/runtime-attestation.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/testing/actors.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/actions.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/api/server-client.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/sign-in/development-chooser.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/proxy.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/proxy.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/scaffold.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/proxy-refresh.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/proxy-refresh.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/security/csp.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/auth.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/harness.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/playwright.config.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/.env.example": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/package.json": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "pnpm-lock.yaml": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ]
      }
    },
    "05-04": {
      "tasks": [
        {
          "paths": [
            "docs/references/specification.json",
            "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json",
            "apps/backend/src/bootstrap/seed-lms-data.ts",
            "docs/references/served-operations.json",
            "apps/backend/src/lms/scope/operations.ts",
            "apps/backend/src/policies/lms-record-scope.ts",
            "apps/backend/src/lms/http/schemas.ts",
            "scripts/lms/check-phase4-contract.mjs",
            "scripts/lms/check-phase4-contract.test.mjs",
            "apps/lms/next.config.ts"
          ],
          "behaviorSha256": "f028b187a67fefaefd35758c2af88bbc2ccc7434809d6b27c173de0fa0cd5953"
        },
        {
          "paths": [
            "apps/backend/src/api/lms-class/routes/academic.ts",
            "apps/backend/src/api/lms-class/controllers/academic.ts",
            "apps/backend/src/lms/http/membership.ts",
            "apps/backend/tests/lms-membership.integration.test.ts",
            "apps/backend/tests/lms-record-scope.unit.test.ts",
            "apps/backend/tests/lms-domain-boot.integration.test.ts",
            "apps/backend/tests/served-operations.integration.test.ts",
            "apps/backend/tests/contract-catalogue.integration.test.ts",
            "apps/backend/tests/authorization-matrix.integration.test.ts",
            "apps/backend/tests/lms-transport-contract.unit.test.ts",
            "apps/backend/tests/helpers/lms-endpoint-runtime.ts",
            "apps/backend/tests/lms-endpoints-contract.integration.test.ts",
            "apps/backend/tests/lms-domain-seeds.integration.test.ts"
          ],
          "behaviorSha256": "6a6c3b018b3da450a40a61c3d7c5ea515c6e01f19159c12743ae779f31061c8a"
        },
        {
          "paths": [
            "apps/csrm/src/lib/api/generated/schema.d.ts",
            "apps/lms/src/lib/api/generated/schema.d.ts",
            "apps/lms/src/features/access/membership-schema.ts",
            "apps/lms/src/features/access/membership-service.ts",
            "apps/lms/src/features/access/membership-service.test.ts"
          ],
          "behaviorSha256": "9989779bbd3991a0adf8e3cd04b3a1962441845c69cfa330e5b57ec39025aa4f"
        }
      ],
      "paths": {
        "docs/references/specification.json": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/src/bootstrap/seed-lms-data.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "docs/references/served-operations.json": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/src/lms/scope/operations.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/src/policies/lms-record-scope.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/src/lms/http/schemas.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "scripts/lms/check-phase4-contract.mjs": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "scripts/lms/check-phase4-contract.test.mjs": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/src/api/lms-class/routes/academic.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/src/api/lms-class/controllers/academic.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/src/lms/http/membership.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/lms-membership.integration.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/lms-record-scope.unit.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/lms-domain-boot.integration.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/served-operations.integration.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/contract-catalogue.integration.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/authorization-matrix.integration.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/lms-transport-contract.unit.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/helpers/lms-endpoint-runtime.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/lms-endpoints-contract.integration.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/tests/lms-domain-seeds.integration.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/csrm/src/lib/api/generated/schema.d.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/api/generated/schema.d.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/membership-schema.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/membership-service.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/membership-service.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/next.config.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ]
      }
    },
    "05-05": {
      "tasks": [
        {
          "paths": [
            "scripts/lms/capture-phase5-csrm-visual.mjs",
            "scripts/lms/capture-phase5-csrm-visual.test.mjs",
            "apps/lms/e2e/csrm-token-regression.spec.ts"
          ],
          "behaviorSha256": "99ed47c055863c2175c8e7d7e273b7b3d015d7648097655c9ccc3bd081cddb99"
        },
        {
          "paths": [
            "packages/design-tokens/edbright.css",
            "packages/design-tokens/fixtures/theme.spec.ts",
            "packages/design-tokens/theme.test.mjs",
            "packages/design-tokens/README.md"
          ],
          "behaviorSha256": "59cc5f142e49051a3a24855c40f6a95c5b0f61a20de0ef46c352dab971e0bd91"
        },
        {
          "paths": [
            "apps/lms/e2e/themes.spec.ts",
            "apps/lms/scripts/verify-theme-builds.mjs",
            "apps/lms/scripts/verify-theme-builds.test.mjs",
            "apps/lms/src/app/globals.css",
            "apps/lms/src/components/ui/button.tsx",
            "apps/lms/src/app/sign-in/page.tsx"
          ],
          "behaviorSha256": "18169dc4268bf61d41e15b466c5f276ba55399733d4b800adc7c0617fdcc7213"
        }
      ],
      "paths": {
        "scripts/lms/capture-phase5-csrm-visual.mjs": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "scripts/lms/capture-phase5-csrm-visual.test.mjs": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/e2e/csrm-token-regression.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "packages/design-tokens/edbright.css": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "packages/design-tokens/fixtures/theme.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "packages/design-tokens/theme.test.mjs": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "packages/design-tokens/README.md": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/e2e/themes.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/scripts/verify-theme-builds.mjs": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/scripts/verify-theme-builds.test.mjs": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/src/app/globals.css": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/button.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/sign-in/page.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ]
      }
    },
    "05-06": {
      "paths": {
        "apps/lms/src/features/access/access-schema.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/access-service.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/route-registry.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/navigation.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/shell/app-shell.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/shell/mobile-navigation.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/shell/account-menu.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/sheet.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/dropdown-menu.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/separator.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/(protected)/layout.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/(protected)/loading.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/(protected)/error.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/globals.css": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/src/features/dashboard/dashboard-service.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/dashboard/dashboard-view.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/profile/profile-schema.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/profile/profile-service.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/profile/profile-view.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/profile/profile-service.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/shell/result.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/shell/result.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/shell/state-panel.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/alert.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/skeleton.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/card.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/(protected)/dashboard/page.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/(protected)/profile/page.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/classes/classes-schema.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/classes/classes-service.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/classes/classes-service.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/classes/classes-view.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/classes/class-detail-view.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/classes/class-card.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/breadcrumb.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/ui/pagination.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/(protected)/classes/page.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/(protected)/classes/[classId]/page.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/(protected)/classes/[classId]/not-found.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/shell.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ]
      },
      "tasks": [
        {
          "paths": [
            "apps/lms/src/features/access/access-schema.ts",
            "apps/lms/src/features/access/access-service.ts",
            "apps/lms/src/features/access/route-registry.ts",
            "apps/lms/src/features/access/navigation.test.ts",
            "apps/lms/src/components/shell/app-shell.tsx",
            "apps/lms/src/components/shell/mobile-navigation.tsx",
            "apps/lms/src/components/shell/account-menu.tsx",
            "apps/lms/src/components/ui/sheet.tsx",
            "apps/lms/src/components/ui/dropdown-menu.tsx",
            "apps/lms/src/components/ui/separator.tsx",
            "apps/lms/src/app/(protected)/layout.tsx",
            "apps/lms/src/app/(protected)/loading.tsx",
            "apps/lms/src/app/(protected)/error.tsx",
            "apps/lms/src/app/globals.css",
            "apps/lms/src/app/(protected)/profile/page.tsx",
            "apps/lms/e2e/shell.spec.ts"
          ],
          "behaviorSha256": "13dca3c16725a6d489d7bced08c47ecd61d566703c4a89a6860f7bf97ba39047"
        },
        {
          "paths": [
            "apps/lms/src/features/classes/classes-schema.ts",
            "apps/lms/src/features/classes/classes-service.ts",
            "apps/lms/src/features/classes/classes-service.test.ts",
            "apps/lms/src/features/dashboard/dashboard-service.ts",
            "apps/lms/src/features/dashboard/dashboard-view.tsx",
            "apps/lms/src/features/profile/profile-schema.ts",
            "apps/lms/src/features/profile/profile-service.ts",
            "apps/lms/src/features/profile/profile-view.tsx",
            "apps/lms/src/features/profile/profile-service.test.ts",
            "apps/lms/src/features/shell/result.ts",
            "apps/lms/src/features/shell/result.test.ts",
            "apps/lms/src/features/shell/state-panel.tsx",
            "apps/lms/src/components/ui/alert.tsx",
            "apps/lms/src/components/ui/skeleton.tsx",
            "apps/lms/src/components/ui/card.tsx",
            "apps/lms/src/app/(protected)/dashboard/page.tsx",
            "apps/lms/src/app/(protected)/profile/page.tsx"
          ],
          "behaviorSha256": "ffe66546cac7d671e726bc0a5966aebd692bf24f8f2d74ae5d930e1a41a346ed"
        },
        {
          "paths": [
            "apps/lms/src/features/classes/classes-schema.ts",
            "apps/lms/src/features/classes/classes-service.ts",
            "apps/lms/src/features/classes/classes-service.test.ts",
            "apps/lms/src/features/classes/classes-view.tsx",
            "apps/lms/src/features/classes/class-detail-view.tsx",
            "apps/lms/src/features/classes/class-card.tsx",
            "apps/lms/src/components/ui/breadcrumb.tsx",
            "apps/lms/src/components/ui/pagination.tsx",
            "apps/lms/src/app/(protected)/classes/page.tsx",
            "apps/lms/src/app/(protected)/classes/[classId]/page.tsx",
            "apps/lms/src/app/(protected)/classes/[classId]/not-found.tsx",
            "apps/lms/e2e/shell.spec.ts"
          ],
          "behaviorSha256": "645e91ea26c1f035bd69e3075f99d658530fb762bfbdfe28519c9c94f9626c00"
        }
      ]
    },
    "05-07": {
      "tasks": [
        {
          "paths": [
            "apps/lms/e2e/shell-journey.spec.ts",
            "apps/lms/e2e/scope-isolation.spec.ts",
            "apps/lms/e2e/fixtures.ts",
            "apps/lms/src/lib/testing/actors.ts",
            "apps/lms/e2e/harness.ts",
            "apps/backend/scripts/idambox-user-write-guard.ts"
          ],
          "behaviorSha256": "ccf2af21c7bba8df9abec0048668778c92f6080a8a297ec2b4d7d704bc87f154"
        },
        {
          "paths": [
            "apps/lms/e2e/accessibility.spec.ts",
            "apps/lms/e2e/responsive.spec.ts",
            "apps/lms/e2e/states.spec.ts",
            "apps/lms/e2e/themes.spec.ts",
            "apps/lms/playwright.config.ts",
            "apps/lms/src/components/shell/mobile-navigation.tsx",
            "apps/lms/src/components/shell/account-menu.tsx",
            "apps/lms/scripts/verify-theme-builds.mjs"
          ],
          "behaviorSha256": "be5a5ffa16d96b3ea3175dd91f467d6ef23a1916092bbf7cd4974a3cab216c3b"
        },
        {
          "paths": [
            "scripts/lms/verify-phase5-evidence.mjs",
            "scripts/lms/verify-phase5-evidence.test.mjs",
            ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md"
          ],
          "behaviorSha256": "63d622d6aae74e9d3955cc2e0b70155e649eecf57097e701096f2e95f5bf523a"
        },
        {
          "paths": [
            "scripts/lms/verify-phase5-evidence.mjs",
            "scripts/lms/verify-phase5-evidence.test.mjs",
            ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md"
          ],
          "behaviorSha256": "db1dcb83e3362da4c4cb549ed8e8349019c79cca6ecea68012d57e317061547e"
        },
        {
          "paths": [
            "apps/lms/e2e/shell.spec.ts",
            "apps/lms/e2e/states.spec.ts",
            "apps/lms/src/app/(protected)/layout.tsx",
            "apps/lms/src/features/access/access-service.ts",
            "apps/lms/src/features/access/membership-schema.ts",
            "apps/lms/src/features/access/membership-service.test.ts",
            "apps/lms/src/features/access/membership-service.ts",
            "apps/lms/src/lib/auth/auth.test.ts",
            "apps/lms/src/lib/auth/proxy-refresh.test.ts",
            "apps/lms/src/lib/auth/proxy-refresh.ts",
            "apps/lms/src/lib/auth/session-adapter.ts",
            "scripts/lms/verify-phase5-evidence.mjs",
            "scripts/lms/verify-phase5-evidence.test.mjs",
            ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md"
          ],
          "behaviorSha256": "b0b8aa67b98bffe37b574521419a32041d3672641ddbf6d78bcd120a41d2f1bc"
        },
        {
          "paths": [
            ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md"
          ],
          "behaviorSha256": "c94dc8e3f67ad24453d50de95a3a08f1ce0b3dc320b91f7c834b96abca751d66"
        }
      ],
      "paths": {
        "apps/lms/e2e/shell-journey.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/scope-isolation.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/fixtures.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/testing/actors.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/harness.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/backend/scripts/idambox-user-write-guard.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/accessibility.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/e2e/responsive.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/e2e/states.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/e2e/themes.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/playwright.config.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "scripts/lms/verify-phase5-evidence.mjs": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "scripts/lms/verify-phase5-evidence.test.mjs": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md": [
          "docs/contract-gaps/lms-shell-membership.md",
          "docs/contract-gaps/lms-shell-edbright-contrast.md"
        ],
        "apps/lms/src/components/shell/mobile-navigation.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/components/shell/account-menu.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/scripts/verify-theme-builds.mjs": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/e2e/shell.spec.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/app/(protected)/layout.tsx": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/access-service.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/membership-schema.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/membership-service.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/features/access/membership-service.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/auth.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/proxy-refresh.test.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/proxy-refresh.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ],
        "apps/lms/src/lib/auth/session-adapter.ts": [
          "docs/contract-gaps/lms-shell-membership.md"
        ]
      }
    }
  },
  "baselineFiles": {
    ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md": null,
    "apps/backend/scripts/idambox-user-write-guard.ts": "9df386531c0f332820eba207d64e5c654a1936c01c93c2dc04d8d53d90384151",
    "apps/backend/src/api/application/content-types/application/schema.json": "30c3fd19c05aa98be80c344811702bac714e55517d947ec45e28ae81106a372b",
    "apps/backend/src/api/csrm-current-user/routes/access.ts": "c433732341f51680a7d97a7c0a5f7de9748f2bb012bcc443b5278a56e74ee659",
    "apps/backend/src/api/function-api/content-types/function-api/schema.json": "323192a456e231f9b3a3946add9b623b15d328285ee75802b9f520146029c64e",
    "apps/backend/src/api/function/content-types/function/schema.json": "3db72a2692724ee164934a1acbe27c32b2d6d0742c72edf652aa29f4d0eda6c2",
    "apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json": "a9b7ee5a5112ac1c5f0f6a88b0db3aff2573dba350fe2267f370e58252b1dc7d",
    "apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json": "d7cc35d41272b1a6f70b4dd4dc3ab386db9c0e839992f751d2797e03c3b336d3",
    "apps/backend/src/api/lms-class/controllers/academic.ts": "6c0adc96401ba3c646bae9b93cfaa3cf2abbcee982d1fdf7dbb7164004c1dc6d",
    "apps/backend/src/api/lms-class/routes/academic.ts": "0ed94c9266fc3e70381889c836607a8d05a36a8f45dca804d4ea30470fe841a2",
    "apps/backend/src/api/role/content-types/role/schema.json": "94541d7d3a15a88afa90cbcb3d3fde7b6e203427795a7a7baeaecebfd3587f33",
    "apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json": "aa5bf1f4fbff165476b3149762dcc85500da96be8c2989208b943a11f5c406e7",
    "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json": "56c3cfb4f6c736054b13da668836261cada1db36cb4f2370f1fff41cd9dfd200",
    "apps/backend/src/bootstrap/seed-lms-data.ts": "831a86b426b9bfeaec32a29d73e434cea9aa25073909fbe4adad7a19a5d04d1c",
    "apps/backend/src/lms/http/membership.ts": null,
    "apps/backend/src/lms/http/schemas.ts": "f656ed4a7b3793a4a29a478104afd936b367ae6b36d0b7aadc72ddbc13f2acf3",
    "apps/backend/src/lms/scope/operations.ts": "eeb011e0ebee7a60ba93fca3b95725342c736dfc8be5b56fe8ae3babbac8a400",
    "apps/backend/src/policies/lms-record-scope.ts": "415c62f4d0f51550af2730eb1ad9afb559b171ffedc22758bf53645acf19ac75",
    "apps/backend/tests/authorization-matrix.integration.test.ts": "ebe4b102dabf92596fbbfd3a7f120007c6d6e6e3896d5531d2af82f085f99eb7",
    "apps/backend/tests/contract-catalogue.integration.test.ts": "57131af3514fb3fefff5ec122b59802f4b2f58c6ad2c6211d898cc6e1d070e1e",
    "apps/backend/tests/helpers/lms-endpoint-runtime.ts": "1a244fb0c5b28f2042a4278bd76398840c5987b41e5683c03de7433e5ac3a118",
    "apps/backend/tests/lms-domain-boot.integration.test.ts": "938021640cc157b2f0acc3330f0d92226386836b1c03de9ce4d4732f18a12e80",
    "apps/backend/tests/lms-domain-seeds.integration.test.ts": "54579dea50b198fd46422f1c7c3594b2148e6f50cbeb69ceda417dab7b488937",
    "apps/backend/tests/lms-endpoints-contract.integration.test.ts": "0a596afd8c9a429dd1bf8481c7f5946daefaf36e8869220c5e83295f1cad5b25",
    "apps/backend/tests/lms-membership.integration.test.ts": null,
    "apps/backend/tests/lms-record-scope.unit.test.ts": "0141ef86dd888af5c4cdfe8318573ba01eb131006d44233055486c551fd00518",
    "apps/backend/tests/lms-transport-contract.unit.test.ts": "a83001ece3e71b8e5771e540c8ae2d00ef50d988c2671d6dda673b955ea55877",
    "apps/backend/tests/served-operations.integration.test.ts": "be59067b1fb9f242afd77dd5c02b1183161c9a61b29559de816eec31ccf08e09",
    "apps/csrm/src/lib/api/generated/schema.d.ts": "60ab8951b40964c6e4a505391f3495c6480577e908974c71b6a5bff7c92542af",
    "apps/lms/.env.example": null,
    "apps/lms/.gitignore": null,
    "apps/lms/components.json": null,
    "apps/lms/e2e/accessibility.spec.ts": null,
    "apps/lms/e2e/auth.spec.ts": null,
    "apps/lms/e2e/csrm-token-regression.spec.ts": null,
    "apps/lms/e2e/fixtures.ts": null,
    "apps/lms/e2e/harness.ts": null,
    "apps/lms/e2e/responsive.spec.ts": null,
    "apps/lms/e2e/scaffold.spec.ts": null,
    "apps/lms/e2e/scope-isolation.spec.ts": null,
    "apps/lms/e2e/shell-journey.spec.ts": null,
    "apps/lms/e2e/shell.spec.ts": null,
    "apps/lms/e2e/states.spec.ts": null,
    "apps/lms/e2e/themes.spec.ts": null,
    "apps/lms/eslint.config.mjs": null,
    "apps/lms/next-env.d.ts": null,
    "apps/lms/next.config.ts": null,
    "apps/lms/package.json": null,
    "apps/lms/playwright.config.ts": null,
    "apps/lms/postcss.config.mjs": null,
    "apps/lms/proxy.ts": null,
    "apps/lms/scripts/check-api-schema.mjs": null,
    "apps/lms/scripts/check-api-schema.test.mjs": null,
    "apps/lms/scripts/verify-theme-builds.mjs": null,
    "apps/lms/scripts/verify-theme-builds.test.mjs": null,
    "apps/lms/src/app/(protected)/classes/[classId]/not-found.tsx": null,
    "apps/lms/src/app/(protected)/classes/[classId]/page.tsx": null,
    "apps/lms/src/app/(protected)/classes/page.tsx": null,
    "apps/lms/src/app/(protected)/dashboard/page.tsx": null,
    "apps/lms/src/app/(protected)/error.tsx": null,
    "apps/lms/src/app/(protected)/layout.tsx": null,
    "apps/lms/src/app/(protected)/loading.tsx": null,
    "apps/lms/src/app/(protected)/profile/page.tsx": null,
    "apps/lms/src/app/api/auth/[...nextauth]/route.ts": null,
    "apps/lms/src/app/globals.css": null,
    "apps/lms/src/app/layout.tsx": null,
    "apps/lms/src/app/page.tsx": null,
    "apps/lms/src/app/sign-in/actions.ts": null,
    "apps/lms/src/app/sign-in/development-chooser.tsx": null,
    "apps/lms/src/app/sign-in/page.tsx": null,
    "apps/lms/src/components/shell/account-menu.tsx": null,
    "apps/lms/src/components/shell/app-shell.tsx": null,
    "apps/lms/src/components/shell/mobile-navigation.tsx": null,
    "apps/lms/src/components/ui/alert.tsx": null,
    "apps/lms/src/components/ui/breadcrumb.tsx": null,
    "apps/lms/src/components/ui/button.tsx": null,
    "apps/lms/src/components/ui/card.tsx": null,
    "apps/lms/src/components/ui/dropdown-menu.tsx": null,
    "apps/lms/src/components/ui/pagination.tsx": null,
    "apps/lms/src/components/ui/separator.tsx": null,
    "apps/lms/src/components/ui/sheet.tsx": null,
    "apps/lms/src/components/ui/skeleton.tsx": null,
    "apps/lms/src/features/access/access-schema.ts": null,
    "apps/lms/src/features/access/access-service.ts": null,
    "apps/lms/src/features/access/membership-schema.ts": null,
    "apps/lms/src/features/access/membership-service.test.ts": null,
    "apps/lms/src/features/access/membership-service.ts": null,
    "apps/lms/src/features/access/navigation.test.ts": null,
    "apps/lms/src/features/access/route-registry.ts": null,
    "apps/lms/src/features/classes/class-card.tsx": null,
    "apps/lms/src/features/classes/class-detail-view.tsx": null,
    "apps/lms/src/features/classes/classes-schema.ts": null,
    "apps/lms/src/features/classes/classes-service.test.ts": null,
    "apps/lms/src/features/classes/classes-service.ts": null,
    "apps/lms/src/features/classes/classes-view.tsx": null,
    "apps/lms/src/features/dashboard/dashboard-service.ts": null,
    "apps/lms/src/features/dashboard/dashboard-view.tsx": null,
    "apps/lms/src/features/profile/profile-schema.ts": null,
    "apps/lms/src/features/profile/profile-service.test.ts": null,
    "apps/lms/src/features/profile/profile-service.ts": null,
    "apps/lms/src/features/profile/profile-view.tsx": null,
    "apps/lms/src/features/shell/result.test.ts": null,
    "apps/lms/src/features/shell/result.ts": null,
    "apps/lms/src/features/shell/state-panel.tsx": null,
    "apps/lms/src/lib/api/generated/schema.d.ts": null,
    "apps/lms/src/lib/api/server-client.test.ts": null,
    "apps/lms/src/lib/api/server-client.ts": null,
    "apps/lms/src/lib/auth/actions.ts": null,
    "apps/lms/src/lib/auth/auth.test.ts": null,
    "apps/lms/src/lib/auth/configuration.ts": null,
    "apps/lms/src/lib/auth/cookies.ts": null,
    "apps/lms/src/lib/auth/development-adapter.test.ts": null,
    "apps/lms/src/lib/auth/development-adapter.ts": null,
    "apps/lms/src/lib/auth/oidc.ts": null,
    "apps/lms/src/lib/auth/proxy-refresh.test.ts": null,
    "apps/lms/src/lib/auth/proxy-refresh.ts": null,
    "apps/lms/src/lib/auth/return-to.ts": null,
    "apps/lms/src/lib/auth/runtime.ts": null,
    "apps/lms/src/lib/auth/session-adapter.ts": null,
    "apps/lms/src/lib/security/csp.ts": null,
    "apps/lms/src/lib/testing/actors.ts": null,
    "apps/lms/src/lib/testing/runtime-attestation.ts": null,
    "apps/lms/src/lib/testing/scaffold.test.ts": null,
    "apps/lms/src/lib/testing/setup.ts": null,
    "apps/lms/src/lib/theme/build-theme.test.ts": null,
    "apps/lms/src/lib/theme/build-theme.ts": null,
    "apps/lms/src/lib/theme/fonts.ts": null,
    "apps/lms/src/lib/utils.ts": null,
    "apps/lms/src/proxy.ts": null,
    "apps/lms/tsconfig.e2e.json": null,
    "apps/lms/tsconfig.json": null,
    "apps/lms/vitest.config.ts": null,
    "docs/contract-gaps/lms-endpoints-approval.md": "cc816be62e62564988f21bfb2cbd293a411c3fb50fd3bc10838c476b13acb65d",
    "docs/references/idambox-csrm-role-function-api-catalogue.json": "aa5bf1f4fbff165476b3149762dcc85500da96be8c2989208b943a11f5c406e7",
    "docs/references/served-operations.json": "d24c34473f3251654b2667d865a71511f47ff933ece4ecc23066e49a5156ef6a",
    "docs/references/specification.json": "7276b02789e6cdf8b2d7bd12bd3dbe27daa12d67fe3e942ecc2610bf4802944e",
    "packages/design-tokens/bproton.css": "4363be7733c55aa946f16c324b7f5b1c99eb31f01fd3c994b30910f32df21212",
    "packages/design-tokens/edbright.css": "9dbe4b1cf5f7f0d07f7de218db5137e6a7a46fd7aec1c47f56f71bd6ca497363",
    "packages/design-tokens/fixtures/theme.spec.ts": "8ad2c66e7cff74cc3fcf9f8f6f57edffda32d3deb16455ad97e1f510f60e69c9",
    "packages/design-tokens/README.md": "fe9a2e0a8472384bdc9f93bfd1ea8edbd2998b49c3a0a4bd764f4eb721fba957",
    "packages/design-tokens/semantic.css": "16b0685f945ad5d7cebf15cdf20aecd2762daccdfd0849a9cae4238b9e227de1",
    "packages/design-tokens/theme.test.mjs": "1725730ad7f2b83032e277b713a47e758153963097312f46dd6120c2ae764c56",
    "pnpm-lock.yaml": "73b8afc208d64fcabc3b650569c33bcda6814f4a9648df647dc185dff4a4f543",
    "scripts/lms/capture-phase5-csrm-visual.mjs": null,
    "scripts/lms/capture-phase5-csrm-visual.test.mjs": null,
    "scripts/lms/check-phase4-contract.mjs": "16a571795ad5b362cbba3deeb2e6f46c32123109c14e5f16c379597ae47d0dd1",
    "scripts/lms/check-phase4-contract.test.mjs": "104a6ec2fe6d5245c73e722ee67685b5f37cce056d8ebb415f931a018a6fdbae",
    "scripts/lms/verify-phase4-contract-batch.mjs": "88f98d1e92c4e0c250f436dd0e97bb96b59abc735cb9d8f832040b461ccfdf7d",
    "scripts/lms/verify-phase4-contract-batch.test.mjs": "55a46697b96f67b91523d2684c2c38b65e9b99dbe12a98e90aaa2bcf92061c7f",
    "scripts/lms/verify-phase5-evidence.mjs": null,
    "scripts/lms/verify-phase5-evidence.test.mjs": null
  },
  "operationCoverage": {
    "operations": [
      {
        "ownerPlan": "05-04",
        "method": "GET",
        "path": "/v1/lms/me/membership",
        "wirePath": "/api/v1/lms/me/membership",
        "operationKey": "GET:/api/v1/lms/me/membership",
        "operationId": "getLmsMeMembership",
        "servers": [
          {
            "url": "/api"
          }
        ],
        "tags": [
          "lms"
        ],
        "security": [
          {
            "idamboxKeycloakBearer": []
          }
        ],
        "parameters": [],
        "query": {
          "type": "object",
          "additionalProperties": false,
          "maxProperties": 0
        },
        "requestBody": null,
        "responseSchemaName": "LmsMeMembershipResponse",
        "response": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "data"
          ],
          "properties": {
            "data": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "hasStudentEnrolment"
              ],
              "properties": {
                "hasStudentEnrolment": {
                  "type": "boolean"
                }
              }
            }
          }
        },
        "errors": {
          "400": {
            "schema": "#/components/schemas/LmsError",
            "meaning": "Unexpected query/body/selector or malformed input"
          },
          "401": {
            "schema": "#/components/schemas/LmsError",
            "meaning": "No presented credential"
          },
          "403": {
            "schema": "#/components/schemas/LmsError",
            "meaning": "Invalid/expired or cross-application credential, inactive/app-disabled user, missing grant/scope or service identity"
          },
          "404": {
            "schema": "#/components/schemas/LmsError",
            "meaning": "Existing generic unavailable error envelope; no target record lookup"
          },
          "409": {
            "schema": "#/components/schemas/LmsError",
            "meaning": "Existing conflict envelope; no new membership conflict condition"
          },
          "429": {
            "schema": "#/components/schemas/LmsError",
            "meaning": "Existing throttling; Retry-After integer >= 0"
          },
          "503": {
            "schema": "#/components/schemas/LmsError",
            "meaning": "Safe service unavailable; never a positive membership result"
          }
        },
        "functionAPI": {
          "id": "function.profile.profile.api.03",
          "name": "Read Own LMS Membership",
          "functionId": "function.profile.profile",
          "url": "GET:/api/v1/lms/me/membership",
          "roleIds": [
            "role.student",
            "role.tutor"
          ]
        },
        "scope": {
          "resource": "membership",
          "kind": "self",
          "params": [],
          "student": "self",
          "tutor": "self"
        },
        "projector": null,
        "authStrategy": "idambox-keycloak",
        "policies": [
          "global::idambox-app-enabled",
          "global::idambox-function-api",
          "global::lms-record-scope"
        ],
        "handler": "academic.getMembership",
        "computation": "resolveLmsMembership for admitted state.idamboxUser.documentId; studentClassIds.size > 0 only",
        "inventory": "Append to lms.served only; preserve served/specOnly/pluginRoutes CSRM semantics and all existing rows",
        "routeFiles": [
          "apps/backend/src/api/lms-class/routes/academic.ts",
          "apps/backend/src/api/lms-class/controllers/academic.ts",
          "apps/backend/src/lms/http/membership.ts"
        ],
        "matrixFiles": [
          "apps/backend/tests/lms-membership.integration.test.ts",
          "apps/backend/tests/authorization-matrix.integration.test.ts"
        ],
        "generatedClients": [
          "apps/csrm/src/lib/api/generated/schema.d.ts",
          "apps/lms/src/lib/api/generated/schema.d.ts"
        ],
        "matrix": [
          {
            "actor": "Student A",
            "status": 200,
            "hasStudentEnrolment": true
          },
          {
            "actor": "Student B in separate class",
            "status": 200,
            "hasStudentEnrolment": true
          },
          {
            "actor": "Tutor with linked classes only",
            "status": 200,
            "hasStudentEnrolment": false
          },
          {
            "actor": "enrolled Tutor",
            "status": 200,
            "hasStudentEnrolment": true
          },
          {
            "actor": "active no enrolment",
            "status": 200,
            "hasStudentEnrolment": false
          },
          {
            "actor": "dual-application caller admitted to lms",
            "status": 200,
            "hasStudentEnrolment": false
          },
          {
            "actor": "anonymous",
            "status": 401
          },
          {
            "actor": "inactive",
            "status": 403
          },
          {
            "actor": "app disabled",
            "status": 403
          },
          {
            "actor": "cross-application bearer",
            "status": 403
          },
          {
            "actor": "invalid signature",
            "status": 403
          },
          {
            "actor": "expired bearer",
            "status": 403
          },
          {
            "actor": "seed disabled / no grant",
            "status": 403
          },
          {
            "actor": "service identity",
            "status": 403
          },
          {
            "actor": "forged selector",
            "status": 400
          },
          {
            "actor": "membership service failure",
            "status": 503
          }
        ]
      }
    ],
    "existingOperationDisposition": "Preserve every existing operation, response, role grant and record-scope rule; one additive computed self read only."
  },
  "operationCoverageDigest": "5b76505e4d77b34bcb3494379cf47e63a310bbfce93d286c034b31f62c729147",
  "tokenProposal": {
    "ownerPlan": "05-05",
    "tokenFile": "packages/design-tokens/edbright.css",
    "baselineSha256": "9dbe4b1cf5f7f0d07f7de218db5137e6a7a46fd7aec1c47f56f71bd6ca497363",
    "replacements": {
      "--primary": {
        "before": "oklch(0.6442 0.1663 152.76)",
        "after": "oklch(0.52 0.15 152.76)"
      },
      "--focus-ring": {
        "before": "oklch(0.841 0.238 128.85)",
        "after": "oklch(0.52 0.15 152.76)"
      },
      "--success": {
        "before": "oklch(0.527 0.154 150.069)",
        "after": "oklch(0.43 0.11 150.069)"
      },
      "--destructive": {
        "before": "oklch(0.577 0.245 27.325)",
        "after": "oklch(0.52 0.20 27.325)"
      }
    },
    "preservedAliases": {
      "--line-ink-15": "var(--border)",
      "--line-ink-20": "var(--border)",
      "--grid-line": "var(--border)",
      "--selection": "var(--accent)",
      "--line-on-dark-button": "var(--line-on-dark-strong)",
      "--fill-on-dark-button": "var(--fill-on-dark)",
      "--surface": "var(--card)",
      "--surface-muted": "var(--muted)",
      "--surface-hover": "var(--accent)",
      "--surface-selected": "var(--accent)",
      "--foreground-secondary": "var(--muted-foreground)",
      "--text-link": "var(--primary)",
      "--text-link-decoration": "var(--primary)",
      "--border-strong": "var(--border)",
      "--primary-hover": "var(--primary)",
      "--primary-active": "var(--primary)",
      "--primary-subtle": "var(--muted)",
      "--sidebar-foreground": "var(--foreground)",
      "--sidebar-muted": "var(--muted-foreground)",
      "--sidebar-active": "var(--accent)",
      "--sidebar-focus-ring": "var(--focus-ring)",
      "--sidebar-border": "var(--border)",
      "--info-bg": "var(--muted)",
      "--info-border": "var(--border)",
      "--warning": "var(--destructive)",
      "--warning-bg": "var(--muted)",
      "--warning-border": "var(--border)",
      "--destructive-bg": "var(--muted)",
      "--destructive-border": "var(--border)",
      "--destructive-solid": "var(--destructive)",
      "--destructive-foreground": "var(--background)",
      "--risk-low": "var(--success)",
      "--risk-low-bg": "var(--success-bg)",
      "--risk-medium": "var(--warning)",
      "--risk-medium-bg": "var(--warning-bg)",
      "--risk-high": "var(--destructive)",
      "--risk-high-bg": "var(--destructive-bg)",
      "--risk-critical": "var(--destructive)",
      "--risk-critical-bg": "var(--destructive-bg)",
      "--risk-critical-solid": "var(--destructive)",
      "--radius-lg": "var(--radius)",
      "--shadow-overlay": "var(--shadow-button-hover)",
      "--card-foreground": "var(--foreground)",
      "--popover": "var(--card)",
      "--popover-foreground": "var(--foreground)",
      "--secondary": "var(--muted)",
      "--secondary-foreground": "var(--accent-foreground)",
      "--input": "var(--border)",
      "--ring": "var(--focus-ring)",
      "--chart-grid": "var(--border)"
    },
    "preservation": "Every other declaration, foreground, background, font, radius, geometry and motion value stays identical. Only the four listed definition values may change.",
    "immutableBproton": {
      "path": "packages/design-tokens/bproton.css",
      "sha256": "4363be7733c55aa946f16c324b7f5b1c99eb31f01fd3c994b30910f32df21212"
    },
    "knownConflicts": {
      "bproton": [],
      "edbright": []
    },
    "axe": "Remove related color-contrast conditional allowances; keep all samples and rules enabled.",
    "pairs": {
      "foreground": 4.5,
      "primary": 4.5,
      "info": 4.5,
      "success": 4.5,
      "warning": 4.5,
      "destructive": 4.5,
      "focus": 3
    },
    "evidence": "Stable double-captured CSRM before matrix must precede token edits; unchanged after matrix, both-theme fixture and separate actual LMS builds required."
  },
  "approval": {
    "operator": "vanbui",
    "date": "2026-11-12",
    "decision": "APPROVE",
    "wholeBatch": true,
    "batchDigestConfirmed": "cb39f10199c1b4aa00e936dc9000460755a5edbfd1314e829fc392f25f5901b2",
    "recordDigestsConfirmed": {
      "docs/contract-gaps/lms-shell-membership.md": "2d4079bc2040b00130025cadbb72327aec854d2f934bca5694eed49952fc479a",
      "docs/contract-gaps/lms-shell-edbright-contrast.md": "db4a2f944161ee0b4887534bb4d7e7a0e9c9ab3fb21df8eabb65858ff8ff75dc"
    },
    "controlDigestsConfirmed": {
      "scripts/lms/verify-phase5-contract-batch.mjs": "bb0e18022d37b1b8869ce6ce5d309073dc9c8f818635e112bb529a57f3547c65",
      "scripts/lms/verify-phase5-contract-batch.test.mjs": "22265849e64d16e63fab7838b753f80c53dc2319e772e31cf30273271b44612c"
    },
    "planDigestsConfirmed": {
      "05-01": "67b2b3331f7607aa557fece1121e6a96f59fcbdd4609662f562910026d8d53a0",
      "05-02": "7a7fcd8ef3d860132c100a4da5da963e38ed37e787965e8305c3f05e59321846",
      "05-03": "69b7ed183300271d8360dae9aae0ef516586de8cc25eee312e3dc107a05284c1",
      "05-04": "25db5fccae9f214225abd782339d9c43c07ac39a9ca80dd659abe9ab3605e44f",
      "05-05": "965a19f93f1efc0fc8ad2a9f9cd328c3d90ddd8e6a9e379025ccb0af8a3b3163",
      "05-06": "6d0f02ce592a94d1d7093ad6285375d4cc33bb804146ee015a90d1e39f49fcb4",
      "05-07": "ad9f1c995ea188b5a5bfdff7abaded5a53d60e9f06f2b68550f8b230b68ab1bf"
    }
  },
  "progress": [
    {
      "sequence": 1,
      "owner": "orchestrator",
      "plan": "05-02",
      "task": 1,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "9cbb4c3d00555f63b0d111b232eb2aa3a4317bfe7cf4400d08cae828e50faa53",
      "files": {
        "apps/lms/package.json": {
          "before": null,
          "after": "8ca22a230fba4ff62a4bacdc5f9beb75780d64811bc87007c91c1298f689163a"
        },
        "apps/lms/tsconfig.json": {
          "before": null,
          "after": "2c5d2e4cf2c296f89675b3896031a744ae1d5fb477b61c6d77b3506badadb664"
        },
        "apps/lms/tsconfig.e2e.json": {
          "before": null,
          "after": "237d2561957447a20fcc1a8881c886f0f07b317ff5a5fa002c12e4c18224e5d2"
        },
        "apps/lms/next.config.ts": {
          "before": null,
          "after": "7f40eab12eac4b919f817a7a0093e1988dc57ec649af046830ac313a7ec2c3c8"
        },
        "apps/lms/next-env.d.ts": {
          "before": null,
          "after": "aa57521f5dc86dbf3b0f74e903b875dadaed21ed91641c6e37b162238a8e7392"
        },
        "apps/lms/eslint.config.mjs": {
          "before": null,
          "after": "f140e1ecbfb18635e9d0a124e97798eee1187c1548bdb0698cd0daf54d2f51ef"
        },
        "apps/lms/postcss.config.mjs": {
          "before": null,
          "after": "f50058e0d309cdb3e7c25a1123337338641fb71e988572607d57f47209db1fd1"
        },
        "apps/lms/components.json": {
          "before": null,
          "after": "4b0a88efc61eb3b93585eaef3da001f7f30ba7f47b005218345e737813f848d3"
        },
        "apps/lms/.gitignore": {
          "before": null,
          "after": "39ffc90f6c24874868fdb0614a2674dedba6dce9e11578083ca1d27173ab5c4c"
        },
        "apps/lms/.env.example": {
          "before": null,
          "after": "ced8df9ec82ba7976fec9cca2920c6e65b385eae51ee49ff13e3eca4ae59749b"
        },
        "apps/lms/vitest.config.ts": {
          "before": null,
          "after": "efe4198cc396f781a2abeb15b1593c5f5cc56d45a43a108338fbd50799fe4e2d"
        },
        "apps/lms/playwright.config.ts": {
          "before": null,
          "after": "ad3652b4d49f825fdd0fd0f79a5762a4e906646dcfc17cadf700695cf95cde0b"
        },
        "apps/lms/src/lib/testing/setup.ts": {
          "before": null,
          "after": "268e7200d092daa3225eb06790ed72842e5d3234a53980c90ff463d7b81528d3"
        },
        "apps/lms/src/lib/testing/scaffold.test.ts": {
          "before": null,
          "after": "c1e1a6cb3bf20501b2c18536ee790b4153e89776a7040c0a496a8e31dd5c6ffb"
        },
        "apps/lms/e2e/scaffold.spec.ts": {
          "before": null,
          "after": "b78670611dab06fda7ebbe455035eb13be7284cf679e93b91bfc7cf093b1a1d3"
        },
        "pnpm-lock.yaml": {
          "before": "73b8afc208d64fcabc3b650569c33bcda6814f4a9648df647dc185dff4a4f543",
          "after": "a63da08698a76f369e443f37d53ccedd11d989bfc371b0cba1ce9c68179b7bef"
        }
      },
      "diffSha256": "36035001f8ed86dd51bfaf195a125b1339520fcb138b73b17117d99d69272336",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-09",
        "decision": "compatible",
        "acceptedBehavior": "Strict Next.js app @idambox/lms on port 3001 with a smoke route, unit and E2E scaffolding, and the additive apps/lms lockfile importer; no shared contract or token change.",
        "diffSha256": "36035001f8ed86dd51bfaf195a125b1339520fcb138b73b17117d99d69272336"
      }
    },
    {
      "sequence": 2,
      "owner": "orchestrator",
      "plan": "05-02",
      "task": 2,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "9cbb4c3d00555f63b0d111b232eb2aa3a4317bfe7cf4400d08cae828e50faa53",
      "files": {
        "apps/lms/src/app/layout.tsx": {
          "before": null,
          "after": "f7792031fb0e92e6d67b8d2566243e9981d2e4fe8d681ebbbe0752c3e1efee1a"
        },
        "apps/lms/src/app/globals.css": {
          "before": null,
          "after": "82220ec2f4edf2b79f597ac37fda73e91b9ba071d4ae296b6606991c247146e2"
        },
        "apps/lms/src/lib/theme/build-theme.ts": {
          "before": null,
          "after": "2bc7e67916e6f7bec354da773e5824c980577a9a9675e0044f14a85882ad38ec"
        },
        "apps/lms/src/lib/theme/build-theme.test.ts": {
          "before": null,
          "after": "6e75255b6094ceb81fb8a1895628d3dff8e56ee85d26d57e12d7dcd0fcba985b"
        },
        "apps/lms/src/lib/theme/fonts.ts": {
          "before": null,
          "after": "ad779588d67244aca1357d64425887e0da9c393a10d03abc9ec9428b08a319b5"
        },
        "apps/lms/src/app/page.tsx": {
          "before": null,
          "after": "f658787a61017906ba67eea54fb7ea09c4784d8e782384edec800178e1dadad9"
        },
        "apps/lms/src/components/ui/button.tsx": {
          "before": null,
          "after": "65d4cd2313b2ed6ce29a6d13d08150e8bffe0b9aaa48c187d29f1edcf20f6599"
        },
        "apps/lms/src/lib/utils.ts": {
          "before": null,
          "after": "9304a861c8673bee09e0f12de31773abbde503b02e59dfd74763ddec2e37cf05"
        }
      },
      "diffSha256": "8b6a0f7b87f8729b8748300b460136c125c1fb48fa7ee101488ce52f02763d6c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-09",
        "decision": "compatible",
        "acceptedBehavior": "Build-time theme selection through IDAMBOX_LMS_THEME using existing design-token CSS; EdBright system sans stack, BProton reuses the repository font files; token files unchanged.",
        "diffSha256": "8b6a0f7b87f8729b8748300b460136c125c1fb48fa7ee101488ce52f02763d6c"
      }
    },
    {
      "sequence": 3,
      "owner": "orchestrator",
      "plan": "05-02",
      "task": 3,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "9cbb4c3d00555f63b0d111b232eb2aa3a4317bfe7cf4400d08cae828e50faa53",
      "files": {
        "apps/lms/scripts/check-api-schema.mjs": {
          "before": null,
          "after": "28337a59ab14572c71e6e384c9317a0d4fcc3fd3d59512bb77b0b0bf9a7a4edb"
        },
        "apps/lms/scripts/check-api-schema.test.mjs": {
          "before": null,
          "after": "0bfed1a9c763d53bd5816e48bc8c68a4b11a77c1151cc903e7f879c063cce3e2"
        },
        "apps/lms/src/lib/api/generated/schema.d.ts": {
          "before": null,
          "after": "60ab8951b40964c6e4a505391f3495c6480577e908974c71b6a5bff7c92542af"
        },
        "apps/lms/src/lib/api/server-client.ts": {
          "before": null,
          "after": "83e70ff0b20dfad22bddea2438c9e2761b91f165cfe6cd4221d509fe395e4d1c"
        },
        "apps/lms/src/lib/api/server-client.test.ts": {
          "before": null,
          "after": "8d133452d07b5f340b809e28b63a1785877e52a5f1bc7eb2075e9511aedbd9b6"
        }
      },
      "diffSha256": "5818f43c4572c54e64e14e1e678eb4572ec3d1b300837b194db019384eeeef7f",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-09",
        "decision": "compatible",
        "acceptedBehavior": "Types generated from the current specification.json, api:check byte comparison, and a request-local server client requiring per-request bearer credentials on versioned paths.",
        "diffSha256": "5818f43c4572c54e64e14e1e678eb4572ec3d1b300837b194db019384eeeef7f"
      }
    },
    {
      "sequence": 4,
      "owner": "orchestrator",
      "plan": "05-03",
      "task": 1,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "664ac9988a0a589f6dbd117cf24c50dae2a2a0f5ede3233039f26795fbaa897c",
      "files": {
        "apps/lms/src/lib/auth/configuration.ts": {
          "before": null,
          "after": "566bad38954c27868bc388e8214dbbcb571fae01d0ddc926d814fac88be54332"
        },
        "apps/lms/src/lib/auth/cookies.ts": {
          "before": null,
          "after": "c2eb20fda2649d496621ad1b9c3ae2e76603f911ba4cd5a32a54c8df82a7d830"
        },
        "apps/lms/src/lib/auth/oidc.ts": {
          "before": null,
          "after": "cfff2609785dd7c3c7a3b11edea770164ebde6ed27c3105ebe95f43a389d9061"
        },
        "apps/lms/src/lib/auth/session-adapter.ts": {
          "before": null,
          "after": "590271292ae7a1df337d0f06eb123e49bce644cb7e11fbb8cc5dd216eba50969"
        },
        "apps/lms/src/lib/auth/return-to.ts": {
          "before": null,
          "after": "87b7f0114e6e178d5ad7f080960e025f1332dbcf03e13d0bb8c1e88fa1fae69d"
        },
        "apps/lms/src/lib/auth/auth.test.ts": {
          "before": null,
          "after": "4b735b922a8a55aa47aef292075736d6ab26d294dbad9671e7679ae3d8fca699"
        },
        "apps/lms/src/app/api/auth/[...nextauth]/route.ts": {
          "before": null,
          "after": "f9e0f24cdaa6a9869e8a8f5d2134ecbe758169a92262ee75fdb5a878cc9656be"
        },
        "apps/lms/src/app/sign-in/page.tsx": {
          "before": null,
          "after": "2f3c46b115d9efdfade404f02c623a9e3b169c0562486ba053e8647829b0101c"
        },
        "apps/lms/src/app/sign-in/actions.ts": {
          "before": null,
          "after": "6ac3560055a55e0417e189457a4ac7646ffe92d88fd8e853eb92d7405e151aba"
        },
        "apps/lms/src/app/page.tsx": {
          "before": "f658787a61017906ba67eea54fb7ea09c4784d8e782384edec800178e1dadad9",
          "after": "e3cb59076288e09ab4a49c0fe0a8e65faf866e61295ff30189a0f3ce15ff9a56"
        },
        "apps/lms/package.json": {
          "before": "8ca22a230fba4ff62a4bacdc5f9beb75780d64811bc87007c91c1298f689163a",
          "after": "2da61e7ffd6f017eec2743822c89318fdee1cffc1a5071fcf88c16e4c54712ce"
        },
        "pnpm-lock.yaml": {
          "before": "a63da08698a76f369e443f37d53ccedd11d989bfc371b0cba1ce9c68179b7bef",
          "after": "058c5d166a9a102bac38b9b0450ab9a875a31bb19fea9d53a6dc265484d96896"
        }
      },
      "diffSha256": "6c6822053f761b6d138072fb9095c70685d3832ec3ac108d0753aeca5b512eb7",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "LMS sign-in through the shared web-auth factory with LMS-prefixed Auth.js cookies, validated safe returns, and the amendment-1 dependencies at the versions apps/csrm resolves; CSRM and web-auth unchanged.",
        "diffSha256": "6c6822053f761b6d138072fb9095c70685d3832ec3ac108d0753aeca5b512eb7"
      }
    },
    {
      "sequence": 5,
      "owner": "orchestrator",
      "plan": "05-03",
      "task": 2,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "664ac9988a0a589f6dbd117cf24c50dae2a2a0f5ede3233039f26795fbaa897c",
      "files": {
        "apps/lms/src/lib/auth/development-adapter.ts": {
          "before": null,
          "after": "9e927b7c440649b599f78e9a1faaaa2056795b716f910c740304077177548e2c"
        },
        "apps/lms/src/lib/auth/runtime.ts": {
          "before": null,
          "after": "343885a83fdd64564deaae448c05875db36692fb7a45fd75f5834c806391a7b4"
        },
        "apps/lms/src/lib/auth/development-adapter.test.ts": {
          "before": null,
          "after": "8821f57e262127c80c59a997a545a7adda035b4b68ad9bc737fff430040cf0b1"
        },
        "apps/lms/src/lib/testing/runtime-attestation.ts": {
          "before": null,
          "after": "4d1d900d6c5493adeb5451c1f0f4aacc13316b166f7c0f26a621687a44ebdf7d"
        },
        "apps/lms/src/lib/testing/actors.ts": {
          "before": null,
          "after": "ae52107c096a2536e87758a773f1f6fd259eb6e5864295cbb94be9569e770dba"
        },
        "apps/lms/src/lib/auth/actions.ts": {
          "before": null,
          "after": "08d42c63df7704313cac4af23d80a12324b8e987ffdb7e70b11f4d761a01cd6c"
        },
        "apps/lms/src/lib/api/server-client.ts": {
          "before": "83e70ff0b20dfad22bddea2438c9e2761b91f165cfe6cd4221d509fe395e4d1c",
          "after": "012ad2428dc922f5a75cf051e84be10c4e69b70446d6b305c75b8e5a3f173dab"
        },
        "apps/lms/src/app/sign-in/development-chooser.tsx": {
          "before": null,
          "after": "ce4f70a287e3faf6d0b220697b51be8be9c83fb7d337f74c70889922a2747559"
        }
      },
      "diffSha256": "fbefc92f4f669e3c5bc877587de9ae8057217905244bd502f6a8f86943b194c5",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Fixed development actors behind explicit flags and a fresh repository-local attestation, refused in unattested production builds; server-only sign-out clears LMS cookies only.",
        "diffSha256": "fbefc92f4f669e3c5bc877587de9ae8057217905244bd502f6a8f86943b194c5"
      }
    },
    {
      "sequence": 6,
      "owner": "orchestrator",
      "plan": "05-03",
      "task": 3,
      "status": "in-progress",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "664ac9988a0a589f6dbd117cf24c50dae2a2a0f5ede3233039f26795fbaa897c",
      "files": {
        "apps/lms/proxy.ts": {
          "before": null,
          "after": "50801a1e57e183934d1d3ab0181206c75c88419ec23d88a322ea978786134c26"
        },
        "apps/lms/src/lib/auth/proxy-refresh.ts": {
          "before": null,
          "after": "3ab423f5ce10f42f29b635d7b92eccfc13a0cea26dd1a3a4346dc97b0b6ea059"
        },
        "apps/lms/src/lib/auth/proxy-refresh.test.ts": {
          "before": null,
          "after": "c3c6060ab945d72fd2bd30e94bd9e8e0ce42a20872d1f7ef595de65e77dfdac6"
        },
        "apps/lms/src/lib/security/csp.ts": {
          "before": null,
          "after": "dae4104bec86c97406b9ebf0a33e831bfbe2408770a12c5053352852b3a72642"
        },
        "apps/lms/e2e/auth.spec.ts": {
          "before": null,
          "after": "d4e44ee4f2ee337237fdaa89107eaff842685b717494c3bd4a6aa33d9562b247"
        },
        "apps/lms/e2e/harness.ts": {
          "before": null,
          "after": "c08f9457e8f09be46a4be7347cfff104d4c29903312f8b4294b3f4ef484361b8"
        },
        "apps/lms/playwright.config.ts": {
          "before": "ad3652b4d49f825fdd0fd0f79a5762a4e906646dcfc17cadf700695cf95cde0b",
          "after": "733d52778c63fd383536315ced0c889eabfddbfd7a3d2cc4c37222f4645e1a7c"
        },
        "apps/lms/.env.example": {
          "before": "ced8df9ec82ba7976fec9cca2920c6e65b385eae51ee49ff13e3eca4ae59749b",
          "after": "e566eeae946164475bf2c903cf1a0e6b6c4ed429ca9d3247fab27f5b56dc635e"
        }
      },
      "diffSha256": "eae5a71532486db7cc5bee256783e15d02e69d6d609b449028f9f226435aa851",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Proxy refresh, CSP and security headers with isolated auth journeys; the proxy file sits at the app root, which Next ignores under src/app, pending amendment 2 to move it into src.",
        "diffSha256": "eae5a71532486db7cc5bee256783e15d02e69d6d609b449028f9f226435aa851"
      }
    },
    {
      "sequence": 7,
      "owner": "orchestrator",
      "plan": "05-03",
      "task": 3,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "0d03e79c2eafc1bc08c7b2c6f1815d3d7b630db7a3474258621802c3e3fc0b93",
      "files": {
        "apps/lms/proxy.ts": {
          "before": "50801a1e57e183934d1d3ab0181206c75c88419ec23d88a322ea978786134c26",
          "after": null
        },
        "apps/lms/src/proxy.ts": {
          "before": null,
          "after": "50801a1e57e183934d1d3ab0181206c75c88419ec23d88a322ea978786134c26"
        },
        "apps/lms/src/lib/auth/proxy-refresh.test.ts": {
          "before": "c3c6060ab945d72fd2bd30e94bd9e8e0ce42a20872d1f7ef595de65e77dfdac6",
          "after": "007af23d36edc7c28db3d535a5456bfc12e4ed659db2c5fc6a9fe8d6d1f0be57"
        },
        "apps/lms/e2e/scaffold.spec.ts": {
          "before": "b78670611dab06fda7ebbe455035eb13be7284cf679e93b91bfc7cf093b1a1d3",
          "after": null
        },
        "apps/lms/playwright.config.ts": {
          "before": "733d52778c63fd383536315ced0c889eabfddbfd7a3d2cc4c37222f4645e1a7c",
          "after": "112434f77c65d76909714ac036b1016f6821e303a20b6cb4af977aee41b83ec7"
        }
      },
      "diffSha256": "1d71c354ede6e3d7cc8260afe52e1831927e9c137c5d442d7f12ecadc828f8d4",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Proxy moved to apps/lms/src/proxy.ts per amendment 2 so Next compiles it: CSP and security headers, protected-route redirects and session refresh now run; root proxy.ts and the superseded scaffold spec deleted.",
        "diffSha256": "1d71c354ede6e3d7cc8260afe52e1831927e9c137c5d442d7f12ecadc828f8d4"
      }
    },
    {
      "sequence": 8,
      "owner": "orchestrator",
      "plan": "05-04",
      "task": 1,
      "status": "in-progress",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "0d03e79c2eafc1bc08c7b2c6f1815d3d7b630db7a3474258621802c3e3fc0b93",
      "files": {
        "docs/references/specification.json": {
          "before": "7276b02789e6cdf8b2d7bd12bd3dbe27daa12d67fe3e942ecc2610bf4802944e",
          "after": "f5615439b4b89b0bddab65f8ddc65b0a12348b17c1a2d3fb3d7a5a88643c37f3"
        },
        "apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json": {
          "before": "56c3cfb4f6c736054b13da668836261cada1db36cb4f2370f1fff41cd9dfd200",
          "after": "cfbd0573c7d442196caed9a90fc84f161f8fd8ffed99523f1b24f8ec979baa03"
        },
        "docs/references/served-operations.json": {
          "before": "d24c34473f3251654b2667d865a71511f47ff933ece4ecc23066e49a5156ef6a",
          "after": "8d82e1baf2dd55d9d5d1b3f6df45ef60b153e5b279dcafef4c56d0ddfeb96654"
        },
        "apps/backend/src/lms/scope/operations.ts": {
          "before": "eeb011e0ebee7a60ba93fca3b95725342c736dfc8be5b56fe8ae3babbac8a400",
          "after": "1f4236040029181e37fd447f745ace83ebe88e937f3aec6417608f680380fa4c"
        },
        "apps/backend/src/policies/lms-record-scope.ts": {
          "before": "415c62f4d0f51550af2730eb1ad9afb559b171ffedc22758bf53645acf19ac75",
          "after": "386eb3f0c0c5057e8edd02f60a720e9bf9b1b333ac80c88ad3e7f1da77449c03"
        },
        "apps/backend/src/lms/http/schemas.ts": {
          "before": "f656ed4a7b3793a4a29a478104afd936b367ae6b36d0b7aadc72ddbc13f2acf3",
          "after": "0411efa87f8e8a3060cd7f5027f7ece174807f066d811fd07d1f10ae8c179878"
        },
        "scripts/lms/check-phase4-contract.mjs": {
          "before": "16a571795ad5b362cbba3deeb2e6f46c32123109c14e5f16c379597ae47d0dd1",
          "after": "c8c0cedb2966acf01d60634edc23008ee46e0e2813cfe01437cf8d5db42392f7"
        },
        "scripts/lms/check-phase4-contract.test.mjs": {
          "before": "104a6ec2fe6d5245c73e722ee67685b5f37cce056d8ebb415f931a018a6fdbae",
          "after": "ffee92321ccbae5725e333bab213723be644a36d830e06cfe882c8278c256c3f"
        }
      },
      "diffSha256": "18263859d1e428cd25549b983dbb5aba83e5c5cc70d785028725e0305a01ef5c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "05-04 Task 1 partial (stopped for amendment 3): additive getLmsMeMembership operation and strict LmsMeMembershipResponse, function.profile.profile.api.03 for Student and Tutor, one lms.served row, computed self membership descriptor with null projector, bodyless no-query input; checker test updates incomplete",
        "diffSha256": "18263859d1e428cd25549b983dbb5aba83e5c5cc70d785028725e0305a01ef5c"
      }
    },
    {
      "sequence": 9,
      "owner": "orchestrator",
      "plan": "05-04",
      "task": 1,
      "status": "in-progress",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "677bd59cec4b5c4f6a7371bd3f6d24d956b4a4abcc254ccac633f5d4e66f9cb6",
      "files": {
        "apps/lms/next.config.ts": {
          "before": "7f40eab12eac4b919f817a7a0093e1988dc57ec649af046830ac313a7ec2c3c8",
          "after": "28da4d3e0e47da931cd7d651a9f097e0d75c1d1691f9ebd39de474b84250d03e"
        }
      },
      "diffSha256": "2c1253685f34fdd081cdfe745de0c7c82c82e1f2ef1fbb716a84dca9eb0676c7",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Operator's merged Windows fix bc832596 to apps/lms/next.config.ts (amendment 5): posix.normalize() comparison and POSIX/win32 absolute-path rejection; the accepted dist dir is still only a directory directly inside .tmp",
        "diffSha256": "2c1253685f34fdd081cdfe745de0c7c82c82e1f2ef1fbb716a84dca9eb0676c7"
      }
    },
    {
      "sequence": 10,
      "owner": "orchestrator",
      "plan": "05-04",
      "task": 1,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "677bd59cec4b5c4f6a7371bd3f6d24d956b4a4abcc254ccac633f5d4e66f9cb6",
      "files": {
        "apps/backend/src/bootstrap/seed-lms-data.ts": {
          "before": "831a86b426b9bfeaec32a29d73e434cea9aa25073909fbe4adad7a19a5d04d1c",
          "after": "bf202482e1391a3003222b931e7334c83a20b9528b22207994bfc57495912c6e"
        },
        "docs/references/served-operations.json": {
          "before": "8d82e1baf2dd55d9d5d1b3f6df45ef60b153e5b279dcafef4c56d0ddfeb96654",
          "after": "351ab36b5d54b018a3464588bb89156a3948be8c6a1e248fc7d3a0b996b7a88a"
        },
        "apps/backend/src/policies/lms-record-scope.ts": {
          "before": "386eb3f0c0c5057e8edd02f60a720e9bf9b1b333ac80c88ad3e7f1da77449c03",
          "after": "26d6594d13ab2f1a7111123b9c3ebe63102bc1e0babdcb01152f411fd663fe63"
        },
        "scripts/lms/check-phase4-contract.mjs": {
          "before": "c8c0cedb2966acf01d60634edc23008ee46e0e2813cfe01437cf8d5db42392f7",
          "after": "9a91e90b257b6ce201874978dba0e0287be83542e7f68875aacb8e689501682d"
        },
        "scripts/lms/check-phase4-contract.test.mjs": {
          "before": "ffee92321ccbae5725e333bab213723be644a36d830e06cfe882c8278c256c3f",
          "after": "b5d3ca7130d905c14931190444141af5ef0cc534d742fe3da4406c86c9fa4234"
        }
      },
      "diffSha256": "a053eacc838713b20c282fabc98b9fda28d16560bbfabd42503f2452f147e3cc",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Membership operation active in the specification, LMS catalogue, served inventory and scope descriptor; the LMS seed grants exactly 44 FunctionAPIs; membership-resolution failure maps to 503 for the membership resource only; the Phase 4 checker keeps the exact pending-count assertion.",
        "diffSha256": "a053eacc838713b20c282fabc98b9fda28d16560bbfabd42503f2452f147e3cc"
      }
    },
    {
      "sequence": 11,
      "owner": "orchestrator",
      "plan": "05-04",
      "task": 2,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "677bd59cec4b5c4f6a7371bd3f6d24d956b4a4abcc254ccac633f5d4e66f9cb6",
      "files": {
        "apps/backend/src/api/lms-class/routes/academic.ts": {
          "before": "0ed94c9266fc3e70381889c836607a8d05a36a8f45dca804d4ea30470fe841a2",
          "after": "746a65873f2b1db3d46a8a45f286239979477b01fa1ef87c2a98b448b7f8a979"
        },
        "apps/backend/src/api/lms-class/controllers/academic.ts": {
          "before": "6c0adc96401ba3c646bae9b93cfaa3cf2abbcee982d1fdf7dbb7164004c1dc6d",
          "after": "53b43e52d1270018ea2a0e043e69097c1298bf638f947f8f19fab1b3089254f7"
        },
        "apps/backend/src/lms/http/membership.ts": {
          "before": null,
          "after": "15d6ad888bea073e6eacc8b1f90e3465cd9aa47c14d8b5f35d42c8b81c8df7f6"
        },
        "apps/backend/tests/lms-membership.integration.test.ts": {
          "before": null,
          "after": "60b6bbfdc4b24ad4f09ce4f5e876230780750b2b57244d235ac76ab20aa65eba"
        },
        "apps/backend/tests/lms-record-scope.unit.test.ts": {
          "before": "0141ef86dd888af5c4cdfe8318573ba01eb131006d44233055486c551fd00518",
          "after": "a7e0409317fd2e10fae518a3e02798b011b436fe5379919a863e2fb3049b8779"
        },
        "apps/backend/tests/lms-domain-boot.integration.test.ts": {
          "before": "938021640cc157b2f0acc3330f0d92226386836b1c03de9ce4d4732f18a12e80",
          "after": "d87b068f715dfaea0ce16b210b224339b228e2cf83aabab9267cbbde71461c74"
        },
        "apps/backend/tests/served-operations.integration.test.ts": {
          "before": "be59067b1fb9f242afd77dd5c02b1183161c9a61b29559de816eec31ccf08e09",
          "after": "5222ecf15249622d2dd4dc3d7963824ecfb9e740fed38f057bf24d963d908530"
        },
        "apps/backend/tests/contract-catalogue.integration.test.ts": {
          "before": "57131af3514fb3fefff5ec122b59802f4b2f58c6ad2c6211d898cc6e1d070e1e",
          "after": "a41fcd79615fb405166af519a99fa986ec45e06e4443081b12c9ac98073c5499"
        },
        "apps/backend/tests/authorization-matrix.integration.test.ts": {
          "before": "ebe4b102dabf92596fbbfd3a7f120007c6d6e6e3896d5531d2af82f085f99eb7",
          "after": "f0bb039e7db58efdb71f7ac6410a9ae7e9d2faf684a5cab5fed5c9a1fe2c887e"
        },
        "apps/backend/tests/lms-transport-contract.unit.test.ts": {
          "before": "a83001ece3e71b8e5771e540c8ae2d00ef50d988c2671d6dda673b955ea55877",
          "after": "6b9a2f342729ab2b977138d42e7c9d20daa60a518f173a38be0458e5aea2acff"
        },
        "apps/backend/tests/helpers/lms-endpoint-runtime.ts": {
          "before": "1a244fb0c5b28f2042a4278bd76398840c5987b41e5683c03de7433e5ac3a118",
          "after": "2398fec311f99a2014efbadb2814d9c9a7fc6c53c9edc36da0ebc5b68c0bf2d5"
        },
        "apps/backend/tests/lms-endpoints-contract.integration.test.ts": {
          "before": "0a596afd8c9a429dd1bf8481c7f5946daefaf36e8869220c5e83295f1cad5b25",
          "after": "08344f6f1e47d9e0f60b007181d2a2a1681da7560a30b56d492d55e8ec98e179"
        },
        "apps/backend/tests/lms-domain-seeds.integration.test.ts": {
          "before": "54579dea50b198fd46422f1c7c3594b2148e6f50cbeb69ceda417dab7b488937",
          "after": "1d0db83afab038f989fd866f3af9199b28fa8367251b398e126c131b9c512abb"
        }
      },
      "diffSha256": "fd94f970aadcf12c10935080a214c568ebece528e40e198d439019851512baaa",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "GET /v1/lms/me/membership serves only a private no-store boolean after Keycloak binding, app admission, function-api and lms-record-scope; no body, query or selector accepted; Student, Tutor, dual, cross-application, anonymous, inactive and app-disabled rows pass, with LMS matrix rows isolated in a child process and every CSRM row unchanged.",
        "diffSha256": "fd94f970aadcf12c10935080a214c568ebece528e40e198d439019851512baaa"
      }
    },
    {
      "sequence": 12,
      "owner": "orchestrator",
      "plan": "05-04",
      "task": 3,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "677bd59cec4b5c4f6a7371bd3f6d24d956b4a4abcc254ccac633f5d4e66f9cb6",
      "files": {
        "apps/csrm/src/lib/api/generated/schema.d.ts": {
          "before": "60ab8951b40964c6e4a505391f3495c6480577e908974c71b6a5bff7c92542af",
          "after": "caf6498f0988c1071d42d491f815d540dafef301d44a7e01ff2ff030c201b5bf"
        },
        "apps/lms/src/lib/api/generated/schema.d.ts": {
          "before": "60ab8951b40964c6e4a505391f3495c6480577e908974c71b6a5bff7c92542af",
          "after": "caf6498f0988c1071d42d491f815d540dafef301d44a7e01ff2ff030c201b5bf"
        },
        "apps/lms/src/features/access/membership-schema.ts": {
          "before": null,
          "after": "710e13af1b5450b2aac6a03f826a3af90d43aba75266a8ce6ba0c18a56b7159f"
        },
        "apps/lms/src/features/access/membership-service.ts": {
          "before": null,
          "after": "5d40d37c1d7c416825f80dd433ccea09bb5999182b8838ce330cf0b5695b6a0f"
        },
        "apps/lms/src/features/access/membership-service.test.ts": {
          "before": null,
          "after": "c8985755e15fd7cd348ccf32223d5a990abda703ef60f64859392f64c83f108e"
        }
      },
      "diffSha256": "74450e73b0313d96fae3c63a8c2d2e5f3e6214a7b99745155a06e44a5b609017",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Both generated clients carry the identical membership schema; the LMS membership service validates the boolean response and treats any refusal, failure or malformed body as unavailable without leaking details.",
        "diffSha256": "74450e73b0313d96fae3c63a8c2d2e5f3e6214a7b99745155a06e44a5b609017"
      }
    },
    {
      "sequence": 13,
      "owner": "orchestrator",
      "plan": "05-05",
      "task": 1,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "677bd59cec4b5c4f6a7371bd3f6d24d956b4a4abcc254ccac633f5d4e66f9cb6",
      "files": {
        "scripts/lms/capture-phase5-csrm-visual.mjs": {
          "before": null,
          "after": "b4a861213181438b87bf57af8d485a505352c119e99fc0788a51c8ffa999b730"
        },
        "scripts/lms/capture-phase5-csrm-visual.test.mjs": {
          "before": null,
          "after": "0ae0f49a2c67ba3dd694909d32c7823ae4d08107aba3002fd44797a16efb757c"
        },
        "apps/lms/e2e/csrm-token-regression.spec.ts": {
          "before": null,
          "after": "e34ca51095ecd6d23dc747ecf9510828b6e07e0563d379e61e20f1e69f960796"
        }
      },
      "diffSha256": "5e12a5124bfa89ae53aff47bc624b0c7a8e4c7cafc160195cf7e9abce34c052c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Deterministic CSRM visual runner and browser spec: 36 cells captured twice byte-identically at a pinned seed clock, pinned Chromium raster, local-only network and contained ignored evidence; token inputs equal HEAD; --after must match byte for byte; before matrix frozen at b1ffb9d7.",
        "diffSha256": "5e12a5124bfa89ae53aff47bc624b0c7a8e4c7cafc160195cf7e9abce34c052c"
      }
    },
    {
      "sequence": 14,
      "owner": "orchestrator",
      "plan": "05-05",
      "task": 2,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "677bd59cec4b5c4f6a7371bd3f6d24d956b4a4abcc254ccac633f5d4e66f9cb6",
      "files": {
        "packages/design-tokens/edbright.css": {
          "before": "9dbe4b1cf5f7f0d07f7de218db5137e6a7a46fd7aec1c47f56f71bd6ca497363",
          "after": "9939a3e2b8b2e3e1b51790267b7f9c9ca40aa85867ae22643820e795402b43bd"
        },
        "packages/design-tokens/fixtures/theme.spec.ts": {
          "before": "8ad2c66e7cff74cc3fcf9f8f6f57edffda32d3deb16455ad97e1f510f60e69c9",
          "after": "10681a824e9e8d818dc9fa407295fdbedc6106946ff84dfbf80b22d379da8a1f"
        },
        "packages/design-tokens/theme.test.mjs": {
          "before": "1725730ad7f2b83032e277b713a47e758153963097312f46dd6120c2ae764c56",
          "after": "4eefa6c27f40c74b0882f0c633ade1d905cc175a8a66b8b9773b31b0b04295be"
        },
        "packages/design-tokens/README.md": {
          "before": "fe9a2e0a8472384bdc9f93bfd1ea8edbd2998b49c3a0a4bd764f4eb721fba957",
          "after": "3a292fa276eace53678cf55ad91346d1a424aaee8784ddee654c68f36495191e"
        }
      },
      "diffSha256": "c92ee2d9db798e7af541451ae2d1651660381cbb25444a54512a12904251ad0f",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Four approved EdBright definitions applied with aliases unchanged; empty EdBright expected-failure list and no axe contrast allowance; both themes pass all seven pairs (EdBright primary 4.89, success 5.48, warning 5.54, destructive 5.54, focus 5.06); BProton and semantic CSS byte-identical; CSRM after matrix byte-identical to the frozen before matrix in all 36 cells.",
        "diffSha256": "c92ee2d9db798e7af541451ae2d1651660381cbb25444a54512a12904251ad0f"
      }
    },
    {
      "sequence": 15,
      "owner": "orchestrator",
      "plan": "05-05",
      "task": 3,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "936539ab6fae4087c6bc8589d6766cd0993600afbda43dc2498ea3dd26c1a3f4",
      "files": {
        "apps/lms/e2e/themes.spec.ts": {
          "before": null,
          "after": "341a6529e45dc3b5e1df30f2d79792890af67d1695db66120ab5f611ccea2542"
        },
        "apps/lms/scripts/verify-theme-builds.mjs": {
          "before": null,
          "after": "db7be7ac8cce0d2960226f9dfc06817d8d1a2b90bae824af48d031da4ec43a36"
        },
        "apps/lms/scripts/verify-theme-builds.test.mjs": {
          "before": null,
          "after": "807710c53d6292f95346cb9f5481091acacd0dbc31bf7fffcc24a26497fa83e7"
        },
        "apps/lms/src/app/globals.css": {
          "before": "82220ec2f4edf2b79f597ac37fda73e91b9ba071d4ae296b6606991c247146e2",
          "after": "097171a9d08db0c48b18ab904640cc6123049a4f20ac8b1c59057ff38dec926d"
        },
        "apps/lms/src/components/ui/button.tsx": {
          "before": "65d4cd2313b2ed6ce29a6d13d08150e8bffe0b9aaa48c187d29f1edcf20f6599",
          "after": "f5ce923038a410f3a5b91602a85cd76c96e82900acfbb4702ba553305dcda82c"
        },
        "apps/lms/src/app/sign-in/page.tsx": {
          "before": "2f3c46b115d9efdfade404f02c623a9e3b169c0562486ba053e8647829b0101c",
          "after": "f36c6385f3e1a3c24a698abe5099ccc7a1a8d513e6619842ce15429f177fec76"
        }
      },
      "diffSha256": "e277f9d17f2c5798f521bf7a57e9bc691f947f0aa7ff5dddfc5fce3039ac70b2",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Two-theme production build proof: separate EdBright and BProton builds with manifests, sign-in passes at 1440x900, 375x812 and 320px for each theme under its own and the opposite server theme; the approved amendment 6 fixes give title and button tracking, the large card radius and the solid 2px focus outline; dependent authenticated cells stay pending for 05-06 and 05-07.",
        "diffSha256": "e277f9d17f2c5798f521bf7a57e9bc691f947f0aa7ff5dddfc5fce3039ac70b2"
      }
    },
    {
      "sequence": 16,
      "owner": "orchestrator",
      "plan": "05-06",
      "task": 1,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "936539ab6fae4087c6bc8589d6766cd0993600afbda43dc2498ea3dd26c1a3f4",
      "files": {
        "apps/lms/src/features/access/access-schema.ts": {
          "before": null,
          "after": "1632109d01f1a242039be0ca5b449cbf8b9f532921e4fb9aea6421e3e04262de"
        },
        "apps/lms/src/features/access/access-service.ts": {
          "before": null,
          "after": "c5f666b5f86e800ded715bb9d9a8a8c6266bac2681682e0dae13691a1a6f82f6"
        },
        "apps/lms/src/features/access/route-registry.ts": {
          "before": null,
          "after": "068af26bf0f1fd6216f0acf5fd6bc0776cc04193709a1c4bbdafe847ea986842"
        },
        "apps/lms/src/features/access/navigation.test.ts": {
          "before": null,
          "after": "c07abbb06922e2da9e513d1a165c907f1437e89c04e6ddde17996a21dae6b4df"
        },
        "apps/lms/src/components/shell/app-shell.tsx": {
          "before": null,
          "after": "9ae6c0016e7c7548e4ae07d105602e613b2dae063d825fb3e7169244a095385a"
        },
        "apps/lms/src/components/shell/mobile-navigation.tsx": {
          "before": null,
          "after": "a17e69640f640a33a130f3d56006d8b2bdff6f7b5f12f51d0199d62650e7cc0c"
        },
        "apps/lms/src/components/shell/account-menu.tsx": {
          "before": null,
          "after": "c7fe3dc99602c9d47323cc9675e183381be9b2564849f4b976586141860a6b1b"
        },
        "apps/lms/src/components/ui/sheet.tsx": {
          "before": null,
          "after": "7cfc4966c342075cb8cd3072cce455c22d00f7df074c29b1b6bf2c582e7afa23"
        },
        "apps/lms/src/components/ui/dropdown-menu.tsx": {
          "before": null,
          "after": "57ef567a19798c26d0dc86c37d2f2f13273e5bf45d64c1a6801d7d63b5dae27f"
        },
        "apps/lms/src/components/ui/separator.tsx": {
          "before": null,
          "after": "3cb5051b975972a28d5a8b5c5fdaa5345c57b9de818a654c543516b4c7f5cd36"
        },
        "apps/lms/src/app/(protected)/layout.tsx": {
          "before": null,
          "after": "cb608d7ff0c6db8663a6ae984ae1f5439373cfc04ad4777860da5f3807558a8e"
        },
        "apps/lms/src/app/(protected)/loading.tsx": {
          "before": null,
          "after": "5e601027ead99b5a878efc621a49d331f6367e62b17fe28375033814a3734073"
        },
        "apps/lms/src/app/(protected)/error.tsx": {
          "before": null,
          "after": "291484b870319298f2c13ddc5b04660c4ba8efb2cb360aff2ec6b0622068c31d"
        },
        "apps/lms/src/app/globals.css": {
          "before": "097171a9d08db0c48b18ab904640cc6123049a4f20ac8b1c59057ff38dec926d",
          "after": "759602a2687c6790bcf34ff439ed585ab1f6edb752b0b7f81fb7ce63bb153b54"
        },
        "apps/lms/src/app/(protected)/profile/page.tsx": {
          "before": null,
          "after": "6a42fc63f59f98e199517f38564b85234fe4724512386dbbeb9e7c21f27e8546"
        },
        "apps/lms/e2e/shell.spec.ts": {
          "before": null,
          "after": "9a3e3739d233a2e5e7739ca99c39505bb56a8e16d78e5f77187b5aec44bb0346"
        }
      },
      "diffSha256": "2e32d592f3cfedd897e044dc7763624d212e9b03aa8e7013eac4c25c1ce09ce5",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Protected layout resolves session and LMS effective access server-side before any private body; allow-listed Dashboard, My Classes and Profile navigation by exact menuPath plus operation key; Tutor without enrolment keeps My Classes; desktop sidebar, mobile modal drawer with focus trap and return, account menu with sign-out, and the first read-only Profile identity route, proven in both themes.",
        "diffSha256": "2e32d592f3cfedd897e044dc7763624d212e9b03aa8e7013eac4c25c1ce09ce5"
      }
    },
    {
      "sequence": 17,
      "owner": "orchestrator",
      "plan": "05-06",
      "task": 2,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "936539ab6fae4087c6bc8589d6766cd0993600afbda43dc2498ea3dd26c1a3f4",
      "files": {
        "apps/lms/src/features/classes/classes-schema.ts": {
          "before": null,
          "after": "3823bf84caecdaacc5d01e3d403fcc024a11089e5bb06ca9cf91959bd43c2ee2"
        },
        "apps/lms/src/features/classes/classes-service.ts": {
          "before": null,
          "after": "067a6ce3cf7abbbd90064fb3e3c9a2000a261bacaa15c5199ec5b82d351e5aff"
        },
        "apps/lms/src/features/classes/classes-service.test.ts": {
          "before": null,
          "after": "ad645323f934936d93fce61be57c6631532eca5df6fb84b2cc200ae661be8352"
        },
        "apps/lms/src/features/dashboard/dashboard-service.ts": {
          "before": null,
          "after": "6c667ea80c991d64cd0aac9dfd987727c7bc446c96c541e0b0f0c4f88387fa5a"
        },
        "apps/lms/src/features/dashboard/dashboard-view.tsx": {
          "before": null,
          "after": "1fcf7fa5771961a750c6097dea2a6f82340024bf129587bd898558f2e5f6132b"
        },
        "apps/lms/src/features/profile/profile-schema.ts": {
          "before": null,
          "after": "879d183259a5fb92bf1749150ff5036eea910b751f20ad21d9580b5916c15c02"
        },
        "apps/lms/src/features/profile/profile-service.ts": {
          "before": null,
          "after": "3bc423f38c6f788598cbd8de6fe7f6c560febc8d42712208f72d7fa79185dba2"
        },
        "apps/lms/src/features/profile/profile-view.tsx": {
          "before": null,
          "after": "f42497510596c0e9a76f541afc6308bda34da6b3ed397f5d258aa28c1c4b3d4a"
        },
        "apps/lms/src/features/profile/profile-service.test.ts": {
          "before": null,
          "after": "4f59884c5584eef4ab5b9f331179e46b79976e8db4cd089fe14ee70501e76652"
        },
        "apps/lms/src/features/shell/result.ts": {
          "before": null,
          "after": "a1c25aa55a390735abf3d1551b31516be5d4fed3cdceb4ab123cb44ea5eaa613"
        },
        "apps/lms/src/features/shell/result.test.ts": {
          "before": null,
          "after": "e9fbb2127bd9a9a8fe303f70cb09bd94c0aad1f1e804633773edf46c717f98b9"
        },
        "apps/lms/src/features/shell/state-panel.tsx": {
          "before": null,
          "after": "bcf113740057b86407059f0fa60e4b51ba87ad2024683722c977e60b0491436a"
        },
        "apps/lms/src/components/ui/alert.tsx": {
          "before": null,
          "after": "9ef4de1a4d137f7a647f9f0834581ecd164806d30906390e60cf3a2527d2ee4a"
        },
        "apps/lms/src/components/ui/skeleton.tsx": {
          "before": null,
          "after": "9b1381bbc65fe6df1909c0d263c98dc36916c7fa5e0032d7d27ce1ac8856d31b"
        },
        "apps/lms/src/components/ui/card.tsx": {
          "before": null,
          "after": "b6bb302483587200582d0489dc8b2f3a6f67e3b9f4d182d9882c9d2bc759ad1d"
        },
        "apps/lms/src/app/(protected)/dashboard/page.tsx": {
          "before": null,
          "after": "9a72117f61479b70dcd4a41abffe0f6324784fe5b9174f6b785d9f42b50fb92b"
        },
        "apps/lms/src/app/(protected)/profile/page.tsx": {
          "before": "6a42fc63f59f98e199517f38564b85234fe4724512386dbbeb9e7c21f27e8546",
          "after": "35feeca45c0311e372aafe8c66f485b1ea7d7c2e9f99d27fc8fd86acaa09c406"
        }
      },
      "diffSha256": "42c0e1b449dabe0ef78f815284000a5ddc68cbac0f18fa47f8c208c000e346aa",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Typed server-only classes, dashboard and profile services with a shared result module that keeps expiry, refusal, not-found, rate limits, failures and absence distinct; the dashboard previews at most six scoped classes in API order; the read-only profile shows only the UI-SPEC learner fields and never guardian fields, documentId or enrolmentSource.",
        "diffSha256": "42c0e1b449dabe0ef78f815284000a5ddc68cbac0f18fa47f8c208c000e346aa"
      }
    },
    {
      "sequence": 18,
      "owner": "orchestrator",
      "plan": "05-06",
      "task": 3,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "936539ab6fae4087c6bc8589d6766cd0993600afbda43dc2498ea3dd26c1a3f4",
      "files": {
        "apps/lms/src/features/classes/classes-schema.ts": {
          "before": "3823bf84caecdaacc5d01e3d403fcc024a11089e5bb06ca9cf91959bd43c2ee2",
          "after": "6221d361c8fc13b0525058cd057a719fd801fe63dda4b338d726473608235ec1"
        },
        "apps/lms/src/features/classes/classes-service.ts": {
          "before": "067a6ce3cf7abbbd90064fb3e3c9a2000a261bacaa15c5199ec5b82d351e5aff",
          "after": "d9ee67bbc32c0131d1b1ba8f94efe33cbd94c01be472589949933fccc7ebee48"
        },
        "apps/lms/src/features/classes/classes-service.test.ts": {
          "before": "ad645323f934936d93fce61be57c6631532eca5df6fb84b2cc200ae661be8352",
          "after": "8e94fcdce8f71633fb93a2fa50569666a2f849fb3ff8db32d57aa6fe5734a397"
        },
        "apps/lms/src/features/classes/classes-view.tsx": {
          "before": null,
          "after": "607b76cbf521945930461902184fa6b27e3cc9c213a83269293542c9d601cf8b"
        },
        "apps/lms/src/features/classes/class-detail-view.tsx": {
          "before": null,
          "after": "8fbe33748564b1635af9f9e47d25996778e6c25d481017e82d3bab4c03894c36"
        },
        "apps/lms/src/features/classes/class-card.tsx": {
          "before": null,
          "after": "d02c2df2e827c3ba117118f1ec9a8109850ad550e9968cbb6a287ddcf9f6613d"
        },
        "apps/lms/src/components/ui/breadcrumb.tsx": {
          "before": null,
          "after": "547e8d895e0011709111764d1ce411b0de19e5afc498a1a81643737194fcf32e"
        },
        "apps/lms/src/components/ui/pagination.tsx": {
          "before": null,
          "after": "58d2a2969e4c1145ebf09923034c14000c1286130c4b94a74e17e65ad1a69069"
        },
        "apps/lms/src/app/(protected)/classes/page.tsx": {
          "before": null,
          "after": "14c817b87db9fe3ebf8ff89c04b918a9cdec70b3136fc609ffbed3efa7886187"
        },
        "apps/lms/src/app/(protected)/classes/[classId]/page.tsx": {
          "before": null,
          "after": "17c1f2506c5416dbbb8a2db07baf49fe1ef33c7b19a36963ebcab9e28c34dc8c"
        },
        "apps/lms/src/app/(protected)/classes/[classId]/not-found.tsx": {
          "before": null,
          "after": "04a9e806f6125b60e9247b1f150e0dfe0e922e055b0ad84e9b83206095a7b393"
        },
        "apps/lms/e2e/shell.spec.ts": {
          "before": "9a3e3739d233a2e5e7739ca99c39505bb56a8e16d78e5f77187b5aec44bb0346",
          "after": "f136d5ccf5da21e5edeb46f0d8a0418953a962ccbe0f390163d611b25b0c7297"
        }
      },
      "diffSha256": "488405a0811f2fe6c9e8d5a6f1af55277570929cf226ddde7c70d8f652e9ef15",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-10",
        "decision": "compatible",
        "acceptedBehavior": "Scoped My Classes list with server pagination and class detail through the shared typed classes service; malformed or foreign class identifiers reveal nothing; modules are summary-only and fail independently with the class header kept; meeting links appear only for safe credential-free HTTPS URLs opening in a new tab; journeys pass in both themes at desktop and mobile widths.",
        "diffSha256": "488405a0811f2fe6c9e8d5a6f1af55277570929cf226ddde7c70d8f652e9ef15"
      }
    },
    {
      "sequence": 19,
      "owner": "orchestrator",
      "plan": "05-07",
      "task": 1,
      "status": "in-progress",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "7e57fef9ec3c5a864e943c20674901022307a329eb1d8b894eb126a9d50d4b54",
      "files": {
        "apps/backend/scripts/idambox-user-write-guard.ts": {
          "before": "9df386531c0f332820eba207d64e5c654a1936c01c93c2dc04d8d53d90384151",
          "after": "e0aa07c2f526b783062b1b041a6342ffab7289db0b6c62be5db7f73c940987f1"
        }
      },
      "diffSha256": "ba83ad73c67664a295f844d82f3f42783aa86fc44c7897ae28499f21c6126c77",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-11",
        "decision": "compatible",
        "acceptedBehavior": "Amendment 7 part A: the IdamBox user write guard is faster with identical findings (production inventory 64.4 s to 34.2 s, all 43 snippets identical, test and 60-second budget unchanged); the Student/Tutor journey and isolation work of Task 1 remains.",
        "diffSha256": "ba83ad73c67664a295f844d82f3f42783aa86fc44c7897ae28499f21c6126c77"
      }
    },
    {
      "sequence": 20,
      "owner": "orchestrator",
      "plan": "05-07",
      "task": 1,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "7e57fef9ec3c5a864e943c20674901022307a329eb1d8b894eb126a9d50d4b54",
      "files": {
        "apps/lms/e2e/harness.ts": {
          "before": "c08f9457e8f09be46a4be7347cfff104d4c29903312f8b4294b3f4ef484361b8",
          "after": "aa14aa5e986d7d7a45088579605495496356d18d43d1f3230947ed2f8db1d151"
        },
        "apps/lms/e2e/fixtures.ts": {
          "before": null,
          "after": "da15b1a3b44351f1e1ce658506a8015c58147485b45b0771222adb222d12cb33"
        },
        "apps/lms/e2e/shell-journey.spec.ts": {
          "before": null,
          "after": "56552c5eb87916cac87afa0646d2a0d8807accd64ffd2c68d689165d827717dc"
        },
        "apps/lms/e2e/scope-isolation.spec.ts": {
          "before": null,
          "after": "c6bf05c4cd96a1bdd922ae27488fd6ca558e8c2384c805279640f9711c944908"
        }
      },
      "diffSha256": "74ff0b5ca3fd1d97f048b4d600adb2da0adbcad8293a6f8008ddacf8730d6160",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-11",
        "decision": "compatible",
        "acceptedBehavior": "05-07 Task 1 part B: production-build OIDC journeys for a Student (sign-in, refresh, dashboard, profile, classes, class and meeting), a Tutor without membership, a Tutor-and-Student union and a person without enrolment, plus the isolation suite (two Students, linked and dual-application Tutors, simultaneous sessions, another application's token, disabled person and application, forged development identity, sign-out and failed refresh), against isolated local protocol and API fixtures; no production code change.",
        "diffSha256": "74ff0b5ca3fd1d97f048b4d600adb2da0adbcad8293a6f8008ddacf8730d6160"
      }
    },
    {
      "sequence": 21,
      "owner": "orchestrator",
      "plan": "05-07",
      "task": 2,
      "status": "in-progress",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "7e57fef9ec3c5a864e943c20674901022307a329eb1d8b894eb126a9d50d4b54",
      "files": {
        "apps/lms/e2e/accessibility.spec.ts": {
          "before": null,
          "after": "2f0b076f159d8f2101472e7877e5af1d7fa3402d7b0ecb3676510d99368648c9"
        },
        "apps/lms/e2e/responsive.spec.ts": {
          "before": null,
          "after": "5b5f1df83b0ea73147e8e5629cd874e0d3075ba94885904a85311f670913608b"
        },
        "apps/lms/e2e/states.spec.ts": {
          "before": null,
          "after": "36ede5e488733c465623ccbdee28196c827ae0d865a2a041b60520b9962427e6"
        },
        "apps/lms/e2e/themes.spec.ts": {
          "before": "341a6529e45dc3b5e1df30f2d79792890af67d1695db66120ab5f611ccea2542",
          "after": "a8be9bfc7074a782ec504c01f929233b807cafd26d7817dfdf06826d1d7f814b"
        },
        "apps/lms/src/components/shell/mobile-navigation.tsx": {
          "before": "a17e69640f640a33a130f3d56006d8b2bdff6f7b5f12f51d0199d62650e7cc0c",
          "after": "e32ec4bf5b71e6299a8ae2b66e28655e56f6bf34fe0eef2077849dffba46a72c"
        },
        "apps/lms/src/components/shell/account-menu.tsx": {
          "before": "c7fe3dc99602c9d47323cc9675e183381be9b2564849f4b976586141860a6b1b",
          "after": "9d8deac1f460392973cba1f650f9c63471263f2837a050bdea30547b1b095270"
        }
      },
      "diffSha256": "de2ead02db7b8add1a964b3b663f617aefce0b656842ff2010dcb80262c918d9",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-11",
        "decision": "compatible",
        "acceptedBehavior": "05-07 Task 2 (amendment 8): both-theme accessibility, responsive and state suites pass 54/54 in each production build; the mobile Menu trigger is hidden from 768px (md:hidden) and the account dropdown is non-modal so the shell is never aria-hidden while focusable; the theme runner's pending cells name where authenticated coverage runs. The isolated theme-build runner remains.",
        "diffSha256": "de2ead02db7b8add1a964b3b663f617aefce0b656842ff2010dcb80262c918d9"
      }
    },
    {
      "sequence": 22,
      "owner": "orchestrator",
      "plan": "05-07",
      "task": 2,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "7e57fef9ec3c5a864e943c20674901022307a329eb1d8b894eb126a9d50d4b54",
      "files": {
        "apps/lms/scripts/verify-theme-builds.mjs": {
          "before": "db7be7ac8cce0d2960226f9dfc06817d8d1a2b90bae824af48d031da4ec43a36",
          "after": "ea66169a5b65f41fa57814ad4a3ea4559b184c4b7cfd9dad90cde7163cc06a40"
        }
      },
      "diffSha256": "543095d5b61931c109bddefc3cd9b734373021b49d269dc242d7b2760e87168c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-11",
        "decision": "compatible",
        "acceptedBehavior": "05-07 Task 2 (amendment 9): the theme-build runner queries pnpm through the shell on win32 only; the isolated EdBright and BProton builds and every server run pass, completing the both-theme matrix (Task 2 suites 54/54 in each build).",
        "diffSha256": "543095d5b61931c109bddefc3cd9b734373021b49d269dc242d7b2760e87168c"
      }
    },
    {
      "sequence": 23,
      "owner": "orchestrator",
      "plan": "05-07",
      "task": 3,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "0dcd921112bd642676cbc89d04a0fc8949f923b96a32b5679412a7a170b3ca32",
      "files": {
        ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md": {
          "before": null,
          "after": "797461c694b95e0524995230456ac5b375ea8370d1a6d33fb74774769c9b93a3"
        },
        "scripts/lms/verify-phase5-evidence.mjs": {
          "before": null,
          "after": "c94f0cb1f7e0e618a7c22ffe20e1039a56d7bea8863fb0408704bd0c1f750fc9"
        },
        "scripts/lms/verify-phase5-evidence.test.mjs": {
          "before": null,
          "after": "b067c2830cceb918671c21f2acf0bfb6676259c031809dde5ee071ef6fb1d066"
        }
      },
      "diffSha256": "406e6dce5c899748e107f4eee08acb1c32082553d8dfff0f0fb6cb2135ac4661",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-11",
        "decision": "compatible",
        "acceptedBehavior": "Task 3 adds the fail-closed Phase 5 evidence validator with its 39 controls and writes 05-EVIDENCE.md from the seven plan summaries and the 05-07 gate logs; the evidence is structurally valid and acceptance stays blocked by the recorded blockers.",
        "diffSha256": "406e6dce5c899748e107f4eee08acb1c32082553d8dfff0f0fb6cb2135ac4661"
      }
    },
    {
      "sequence": 24,
      "owner": "orchestrator",
      "plan": "05-07",
      "task": 4,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "c38dcfbd6d0c2d3d7ee6c8935e416b62aab24c2e147d02fbf01f9e2275afb3ee",
      "files": {
        ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md": {
          "before": "797461c694b95e0524995230456ac5b375ea8370d1a6d33fb74774769c9b93a3",
          "after": "fdb9dc8dcad57ceefce0784b0c711373fd066cd8a0786cdb76dbd2e6ea34e22c"
        },
        "scripts/lms/verify-phase5-evidence.mjs": {
          "before": "c94f0cb1f7e0e618a7c22ffe20e1039a56d7bea8863fb0408704bd0c1f750fc9",
          "after": "fd8a76cb4840968b837d2442bc8e5d521dc2c4bfe943e73bd870e0be82895bbf"
        },
        "scripts/lms/verify-phase5-evidence.test.mjs": {
          "before": "b067c2830cceb918671c21f2acf0bfb6676259c031809dde5ee071ef6fb1d066",
          "after": "917250e3fa89ad2327687939a2615dfe8d6133467b1e37b46d0c02436b7f55d4"
        }
      },
      "diffSha256": "8aef6f0a94fbc5b508fc2d5ce60bab6bbaa2f1621d66b7d24b1f66e75cbe8e7c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-11",
        "decision": "compatible",
        "acceptedBehavior": "Task 4 records the operator rulings of 2026-11-11 on the three Phase 5 acceptance blockers: two closures and one host-limitation acceptance in 05-EVIDENCE.md, and validator support with 44 controls; recorded commands, outcomes and logs are unchanged.",
        "diffSha256": "8aef6f0a94fbc5b508fc2d5ce60bab6bbaa2f1621d66b7d24b1f66e75cbe8e7c"
      }
    },
    {
      "sequence": 25,
      "owner": "orchestrator",
      "plan": "05-07",
      "task": 5,
      "status": "in-progress",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "1c1a19b5467372b2d97af618c7bcc29a876d08ee91757d6c0dc5dc8431962721",
      "files": {
        "apps/lms/e2e/shell.spec.ts": {
          "before": "f136d5ccf5da21e5edeb46f0d8a0418953a962ccbe0f390163d611b25b0c7297",
          "after": "b6edc15de01c1914d38f64efb79ff9a29682c30e8afdb4daed9ae2ef3bfc63d2"
        },
        "apps/lms/e2e/states.spec.ts": {
          "before": "36ede5e488733c465623ccbdee28196c827ae0d865a2a041b60520b9962427e6",
          "after": "1476a8aa643a22e738093d5d8b37f93233d6d17e48c5973d8eb4c3517718a21e"
        },
        "apps/lms/src/app/(protected)/layout.tsx": {
          "before": "cb608d7ff0c6db8663a6ae984ae1f5439373cfc04ad4777860da5f3807558a8e",
          "after": "6a8b1514a9725e001cf26b725828bf5ae7e80bab4a1cac8d4c8d78d6d402ad51"
        },
        "apps/lms/src/features/access/access-service.ts": {
          "before": "c5f666b5f86e800ded715bb9d9a8a8c6266bac2681682e0dae13691a1a6f82f6",
          "after": "35a8971c7a7104c6280c779fd2a675b3249d526861cd45b02c2e4bf63fdf99b6"
        },
        "apps/lms/src/features/access/membership-schema.ts": {
          "before": "710e13af1b5450b2aac6a03f826a3af90d43aba75266a8ce6ba0c18a56b7159f",
          "after": "489148e6c146e1b80c0de63e790c981114f050667b6a408e1f4f628d8411f2f0"
        },
        "apps/lms/src/features/access/membership-service.test.ts": {
          "before": "c8985755e15fd7cd348ccf32223d5a990abda703ef60f64859392f64c83f108e",
          "after": "0c1c18e7675eb53dda4925a17375b0132744721835d1a023f00f468cb8ffdf3e"
        },
        "apps/lms/src/features/access/membership-service.ts": {
          "before": "5d40d37c1d7c416825f80dd433ccea09bb5999182b8838ce330cf0b5695b6a0f",
          "after": "53fa5922bcd6dead8ab27fbf0facb7e0baffaac5d4baab1b6212aa4c43a90612"
        },
        "apps/lms/src/lib/auth/auth.test.ts": {
          "before": "6db9a6b9501349877ef935550961a7ff9daa9a61b927ddb7a61abe70e3a692b7",
          "after": "a33fd6beb868c1d89439f8bbc2b244dde51d3c35b8e41c9d3a9ad3a8016ae96e"
        },
        "apps/lms/src/lib/auth/proxy-refresh.test.ts": {
          "before": "007af23d36edc7c28db3d535a5456bfc12e4ed659db2c5fc6a9fe8d6d1f0be57",
          "after": "ae09e09aa47e26fccf9b018280b3ee6c8cf396895bb74d4ba07f2ff4a7eac10d"
        },
        "apps/lms/src/lib/auth/proxy-refresh.ts": {
          "before": "3ab423f5ce10f42f29b635d7b92eccfc13a0cea26dd1a3a4346dc97b0b6ea059",
          "after": "a8237bcc8648e46f6af589fcc9929a3f27d5441afab3b781ca326ce5130de568"
        },
        "apps/lms/src/lib/auth/session-adapter.ts": {
          "before": "590271292ae7a1df337d0f06eb123e49bce644cb7e11fbb8cc5dd216eba50969",
          "after": "367cbda2fd440ea3717de38d0c2a5b4581b1b81a1e2cf3bb8ea78cb2ee466a4a"
        },
        "scripts/lms/verify-phase5-evidence.mjs": {
          "before": "fd8a76cb4840968b837d2442bc8e5d521dc2c4bfe943e73bd870e0be82895bbf",
          "after": "01bd8a180c45138f83bc14dbbb62a0d60647bebebeca5891edcb81df1ae7854b"
        },
        "scripts/lms/verify-phase5-evidence.test.mjs": {
          "before": "917250e3fa89ad2327687939a2615dfe8d6133467b1e37b46d0c02436b7f55d4",
          "after": "0cb50ad56480978fe58973ed91e4322a6b03f1d05f9c9f537e847592b73a30c1"
        }
      },
      "diffSha256": "e7c098f294fe7afc3458025d9405b3ce962630f5da554f2fbd9e6ac799c7be6d",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-11",
        "decision": "compatible",
        "acceptedBehavior": "Task 5 code and tests: WR-01 server-action reload of a refreshable session plus single-flight refresh, WR-02 membership read only with its grant and 401 as expired, and the evidence validator's CR-01 and WR-03..WR-06 rules with 64 controls. LMS unit 185 (plus the two accepted Windows-only cases), OIDC E2E 92 per theme, shell 67.",
        "diffSha256": "e7c098f294fe7afc3458025d9405b3ce962630f5da554f2fbd9e6ac799c7be6d"
      }
    },
    {
      "sequence": 26,
      "owner": "orchestrator",
      "plan": "05-07",
      "task": 5,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "1c1a19b5467372b2d97af618c7bcc29a876d08ee91757d6c0dc5dc8431962721",
      "files": {
        ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md": {
          "before": "fdb9dc8dcad57ceefce0784b0c711373fd066cd8a0786cdb76dbd2e6ea34e22c",
          "after": "96f0e69415e3a47010b3287191faa74036a9ab056a713b597bd25a8a72ca2705"
        }
      },
      "diffSha256": "84cad7ae99302dc72766142ac3a5c8474ec9210a871075ed21608bca7ea8abff",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-11",
        "decision": "compatible",
        "acceptedBehavior": "Task 5 evidence: 05-EVIDENCE.md records per-command attributed rulings, Playwright counts for logged E2E commands and exact summary-row commands; the validator accepts it.",
        "diffSha256": "84cad7ae99302dc72766142ac3a5c8474ec9210a871075ed21608bca7ea8abff"
      }
    },
    {
      "sequence": 27,
      "owner": "orchestrator",
      "plan": "05-07",
      "task": 6,
      "status": "completed",
      "baselineHead": "a3ce8d2581d93d2c993fb9da5183785ea952624f",
      "batchDigest": "cb39f10199c1b4aa00e936dc9000460755a5edbfd1314e829fc392f25f5901b2",
      "files": {
        ".planning/workstreams/lms/phases/05-apps-lms-shell/05-EVIDENCE.md": {
          "before": "96f0e69415e3a47010b3287191faa74036a9ab056a713b597bd25a8a72ca2705",
          "after": "2e514ffff271e96dfa96011a4d5ef0065e10b2f83ea09920bcf93b36b42ba99d"
        }
      },
      "diffSha256": "47440f185c6512eec48def1d427180ca2214b975541849f58fed25802c75852c",
      "contractReview": {
        "operator": "lms orchestrator session",
        "date": "2026-11-12",
        "decision": "compatible",
        "acceptedBehavior": "Task 6 evidence: the 05-07 entry is re-recorded from the macOS gate rerun with logs for every command, reruns for the backend fix, the two CSRM timing flakes and the theme-build host setting, and the evidence binds the approved batch with integrations 1 to 4.",
        "diffSha256": "47440f185c6512eec48def1d427180ca2214b975541849f58fed25802c75852c"
      }
    }
  ],
  "amendments": [
    {
      "number": 1,
      "priorBatchDigest": "9cbb4c3d00555f63b0d111b232eb2aa3a4317bfe7cf4400d08cae828e50faa53",
      "priorReviewedRevision": "41a9dee7eeebe3d0250a26140c20bd645aed73eb",
      "plans": [
        "05-03"
      ],
      "reason": "05-02 left out the shell dependencies its research named, and no later plan listed apps/lms/package.json or pnpm-lock.yaml. 05-03 Task 1 now declares them once, at the exact versions apps/csrm already resolves, with an offline install. The verifier gains the amendment path this needs."
    },
    {
      "number": 2,
      "priorBatchDigest": "664ac9988a0a589f6dbd117cf24c50dae2a2a0f5ede3233039f26795fbaa897c",
      "priorReviewedRevision": "fac080bb6a9b4725ec7d8089c044ddee637c02ff",
      "plans": [
        "05-03"
      ],
      "reason": "Next loads proxy.ts only from src/ under the src/app layout, so the planned root apps/lms/proxy.ts never ran (no CSP, headers, protected-route redirect or refresh). 05-03 Task 3 moves it to apps/lms/src/proxy.ts and retires the superseded 05-02 scaffold smoke spec."
    },
    {
      "number": 3,
      "priorBatchDigest": "0d03e79c2eafc1bc08c7b2c6f1815d3d7b630db7a3474258621802c3e3fc0b93",
      "priorReviewedRevision": "118b7ede81411dc26586553da7f06f1f6fe7acd2",
      "plans": [
        "05-04"
      ],
      "reason": "Three existing backend tests outside 05-04 would refuse the additive membership route: the endpoint-runtime helper admits only Phase 4 ledger routes, the contract test requires exactly the 46 ledger content operations, and the seed test asserts exactly 43 FunctionAPIs. 05-04 Task 2 adds them so each recognises only the approved membership operation as an exact addition."
    },
    {
      "number": 4,
      "priorBatchDigest": "37498ea49a2c6fa5f502f1debe6c82e58a673fdf3b857708e01b6c67a0c7b0d1",
      "priorReviewedRevision": "99fa0f1e67024ee7fc9bf15dc9ebc1f99bfab494",
      "plans": [
        "05-04"
      ],
      "reason": "The LMS catalogue seed validator in apps/backend/src/bootstrap/seed-lms-data.ts requires exactly 43 FunctionAPIs, so the approved 44-entry catalogue would fail validation and nothing would seed. 05-04 Task 1 adds the file; only the FunctionAPI count and its doc comment change."
    },
    {
      "number": 5,
      "priorBatchDigest": "55ce523fa624e159e927f840024977e60853b4c527a87ebe2b87126f1c530878",
      "priorReviewedRevision": "8bd9fed16183cf5035817bae0889bc7396b7fd03",
      "plans": [
        "05-04"
      ],
      "reason": "The operator fixed apps/lms/next.config.ts on Windows (bc832596, merged in 494361a7): node:path normalize() rewrote the default .tmp/build to .tmp\\build, so the config rejected its own default and pnpm dev failed. The check now uses posix.normalize() and rejects POSIX and win32 absolute paths; only a directory directly inside .tmp is accepted, as before. 05-04 Task 1 lists the file only so the merged change can be recorded in serial order."
    },
    {
      "number": 6,
      "priorBatchDigest": "677bd59cec4b5c4f6a7371bd3f6d24d956b4a4abcc254ccac633f5d4e66f9cb6",
      "priorReviewedRevision": "f1d679025b21c97ea7790ea2da06df9ea9796279",
      "plans": [
        "05-05"
      ],
      "reason": "The 05-05 Task 3 actual-build proof found three UI-SPEC defects in the sign-in surface, in files of completed plans: globals.css sets no page-title (-0.02em) or action (-0.025em) letter-spacing; sign-in/page.tsx uses the undefined rounded-card radius instead of --radius-lg; components/ui/button.tsx suppresses the 2px focus-visible outline with outline-none and relies on a box-shadow ring. 05-05 Task 3 lists the three files and applies only those values through existing tokens."
    },
    {
      "number": 7,
      "priorBatchDigest": "936539ab6fae4087c6bc8589d6766cd0993600afbda43dc2498ea3dd26c1a3f4",
      "priorReviewedRevision": "5997eefc3a62b930189cb403da0bb5560f022f8c",
      "plans": [
        "05-07"
      ],
      "reason": "The 05-06 standing gate failed only on time: iam-write-discipline.unit.test.ts production src writes IdamBox users only through the Document Service took 60322 ms against its 60-second budget (61935 ms alone) and found no violation; no backend file changed since 05-04. The interprocedural fact walk takes about 58 s. 05-07 Task 1 lists apps/backend/scripts/idambox-user-write-guard.ts and makes it faster with identical findings; the test, its budget and its coverage floor are unchanged."
    },
    {
      "number": 8,
      "priorBatchDigest": "7e57fef9ec3c5a864e943c20674901022307a329eb1d8b894eb126a9d50d4b54",
      "priorReviewedRevision": "16e1fdb062887369f8e2d6d637c9949534e3c366",
      "plans": [
        "05-07"
      ],
      "reason": "The 05-07 Task 2 matrix found two UI-SPEC defects in 05-06 files, in both production themes: the mobile Menu trigger stays visible at 768px and wider because the Button inline-flex utility outranks the .lms-mobile-menu display:none rule, and the modal account dropdown sets aria-hidden on .lms-shell while its controls stay focusable (axe aria-hidden-focus). 05-07 Task 2 lists mobile-navigation.tsx (md:hidden on the trigger) and account-menu.tsx (modal={false}); no threshold, rule or exclusion changes."
    },
    {
      "number": 9,
      "priorBatchDigest": "975225bccdfd274c0e0d4a6ca7bbf7f1c337027fca66fdab80b8381c4b7a2db5",
      "priorReviewedRevision": "a6c0d79d2e816c1fe214fce4134172175c823c8f",
      "plans": [
        "05-07"
      ],
      "reason": "On the Windows host node apps/lms/scripts/verify-theme-builds.mjs stops with Installed pnpm version unavailable before any build: spawnSync(pnpm, [--version]) cannot start the pnpm.cmd shim without a shell. 05-07 Task 2 lists the runner, which runs that one constant version query through the shell on win32 only; builds, server runs, assertions and evidence are unchanged."
    },
    {
      "number": 10,
      "priorBatchDigest": "c97a7829f1c90c8eb2e2e4d231f2ef1baee437b0f484a7ce03e378bca1b6c3ae",
      "priorReviewedRevision": "80b9ee4afdf809ac548ef1ae2fa00e1338ad7aab",
      "plans": [
        "05-07"
      ],
      "reason": "PR #31 was merged into lms mid-gate (d7ad3723..77c968eb); the verifier gains integrations so those exact files are recorded as reviewed operator work after observation 22."
    },
    {
      "number": 11,
      "priorBatchDigest": "0dcd921112bd642676cbc89d04a0fc8949f923b96a32b5679412a7a170b3ca32",
      "priorReviewedRevision": "28c9705eeabdb0e11b3f52f11a43358c74611503",
      "plans": [
        "05-07"
      ],
      "reason": "The operator ruled on the three Phase 5 acceptance blockers Task 3 reported (two closures and one host-limitation acceptance); 05-07 gains Task 4 on Task 3's paths to record those rulings in the evidence and its validator."
    },
    {
      "number": 12,
      "priorBatchDigest": "c38dcfbd6d0c2d3d7ee6c8935e416b62aab24c2e147d02fbf01f9e2275afb3ee",
      "priorReviewedRevision": "289313f8a9f7653a927dfa4992c906c148e1ae06",
      "plans": [
        "05-07"
      ],
      "reason": "The operator ruled to fix all eight Phase 5 code review findings (CR-01, WR-01..WR-07): 05-07 gains Task 5 on already-covered Phase 5 paths, and the batch verifier gains the committed-history rule and the verification-report exemption."
    },
    {
      "number": 13,
      "priorBatchDigest": "1c1a19b5467372b2d97af618c7bcc29a876d08ee91757d6c0dc5dc8431962721",
      "priorReviewedRevision": "5a6cb09001dced339db3681f07789730acc40079",
      "plans": [
        "05-07"
      ],
      "reason": "The operator committed 56080b2f on lms after amendment 12 was approved (package renames to @idambox/*, LMS_DEV_IDENTITY=true in apps/lms/.env.example, lmsAppIsEnabled removed); integration 2 records that exact diff as reviewed operator work after observation 26."
    },
    {
      "number": 14,
      "priorBatchDigest": "234adcddcfc841147f3136f08921f7b30bee26a2731fd93a4fe1090ce470dddb",
      "priorReviewedRevision": "d7d790a2a1847b727bf7db24d6d1d1e212104eae",
      "plans": [
        "05-07"
      ],
      "reason": "Amendment 13 changed the batch digest that 05-EVIDENCE.md binds, and 05-07 had no open task to rebind it; Task 6 updates only the evidence binding fields for integration 2."
    },
    {
      "number": 15,
      "priorBatchDigest": "f65534106347caa71edf900007cf0dad3fcd2315f027615b6e232dbf67e106de",
      "priorReviewedRevision": "7a1a28e238ee23e0a72de4a411e8b2ada8ad5b28",
      "plans": [
        "05-07"
      ],
      "reason": "The operator ruled to rerun the 05-07 standing gate on the macOS host, because its logs exist only on the Windows host; Task 6 now reruns the gate and re-records the 05-07 evidence, instead of only rebinding it."
    },
    {
      "number": 16,
      "priorBatchDigest": "bc9e65ee2b602e8196ad8ff2b3da2f4f1dc3dd0c361044844b69f9e9d4df9b35",
      "priorReviewedRevision": "b98155b3bd9eed38943eee007cdafaee9bd0140b",
      "plans": [
        "05-07"
      ],
      "reason": "The macOS rerun of the 05-07 gate (amendment 15) exposed a backend test broken by PR #31, the Windows-only LMS unit test failures and validator limits; integration 3 records the fix commit 28f1a124 as reviewed work after observation 26."
    },
    {
      "number": 17,
      "priorBatchDigest": "d609cb37c2f79364f40d85b94903000f95f782be9f4c8f68438047472f26b724",
      "priorReviewedRevision": "f591b67f53ce4d0006fe32c845df2e1aaec2e033",
      "plans": [
        "05-07"
      ],
      "reason": "Recording the 05-07 gate rerun showed both OIDC E2E runs at 154 skips, over the 150 ceiling, because specs added since the Windows run skip without fixtures; integration 4 records the ceiling commit d92d47e9."
    }
  ],
  "integrations": [
    {
      "number": 1,
      "from": "d7ad37238aa2d77f32f15c8e2bba9119d3430763",
      "to": "77c968ebb89e5406a3fa07d485c011e9e337a76c",
      "afterProgress": 22,
      "operator": "vanbui",
      "date": "2026-11-11",
      "reason": "Operator fast-forwarded lms to the merge of PR #31 (LMS in the Docker showcase and AWS demo stacks, targeted validation scope, skills removal) during the standing gate after 05-07.",
      "files": {
        ".agents/skills/README.md": {
          "before": "95f0b467b7f3a2bb27421c6536f35392b6846f5ad26b44ab7df00380ed02edf0",
          "after": null
        },
        ".agents/skills/ask-matt/PHASE-BOUNDARIES.md": {
          "before": "a8aa20158609ef39e2b308b6ba0660c91066838d07a867202e63a7744a88a3ed",
          "after": null
        },
        ".agents/skills/ask-matt/SKILL.md": {
          "before": "b25d86fb36b1d294eeead5d7db529f86135f9671f2afcd607579a63bb2213769",
          "after": null
        },
        ".agents/skills/ask-matt/agents/openai.yaml": {
          "before": "bdffbc5a0a99ed1b6ef3253d251d755fd18162b9845972e380007f844b09b05c",
          "after": null
        },
        ".agents/skills/code-review/SKILL.md": {
          "before": "47f4e52c21694def9c7c11cbfbf891ca35eac7a93e395797515be3c8a409ae50",
          "after": null
        },
        ".agents/skills/code-review/agents/openai.yaml": {
          "before": "8229ca854e11dc8e6aef2131ee03f31fb1561cf905fab9ccc325180cf3331352",
          "after": null
        },
        ".agents/skills/codebase-design/DEEPENING.md": {
          "before": "f3dd099ce99289bd213914d8ee3e2429b78309c3957ca4583f7659551b1d53c1",
          "after": null
        },
        ".agents/skills/codebase-design/DESIGN-IT-TWICE.md": {
          "before": "8e740bf98446dbd4dfdc132ac4346d9a7eedaf93de6a495889171cf7f99f16bd",
          "after": null
        },
        ".agents/skills/codebase-design/SKILL.md": {
          "before": "2c20617f87ec8af6a434859f381b2f061a69b530444e74eb39e78bb016a6d1e2",
          "after": null
        },
        ".agents/skills/codebase-design/agents/openai.yaml": {
          "before": "edebc9e4fcfe102114012575eaa9600b9b5fd08c311664f389c36e7bc717740f",
          "after": null
        },
        ".agents/skills/diagnosing-bugs/SKILL.md": {
          "before": "77f3cf31bc99b2f49af943222526531fcc9fc41d047626d3640e875e85af3e84",
          "after": null
        },
        ".agents/skills/diagnosing-bugs/agents/openai.yaml": {
          "before": "3e430dbe4334a87597488c060cb3dc3786bb00c9182877d6f5ec41f62490e90b",
          "after": null
        },
        ".agents/skills/diagnosing-bugs/scripts/hitl-loop.template.sh": {
          "before": "35103539fc36873eea36074769ad454f9379d6fc8b2dc0e26ce987fd3bfe5503",
          "after": null
        },
        ".agents/skills/domain-modeling/ADR-FORMAT.md": {
          "before": "944c92aa790e8fbdc9199640b170979abb8a34ba8d0fe18c2a01a63bce140ca0",
          "after": null
        },
        ".agents/skills/domain-modeling/CONTEXT-FORMAT.md": {
          "before": "17ab16ce783e4d2801ee52fd9acdf550cbf44de65ae76797a93943bbedf22a13",
          "after": null
        },
        ".agents/skills/domain-modeling/SKILL.md": {
          "before": "327a2b50620e2fd70abc6893cd6965e76b20f8d0adb0dc2c8d5eb3845efb643e",
          "after": null
        },
        ".agents/skills/domain-modeling/agents/openai.yaml": {
          "before": "f6bf2aa996c6e6f53fdd0708e18a0d16a56aed8322cca59fedbe3c0d2c75f06b",
          "after": null
        },
        ".agents/skills/git-guardrails-claude-code/SKILL.md": {
          "before": "69b291d655626a01602b998a1836fcb93c058ede68dfafddfd71e87f17074764",
          "after": null
        },
        ".agents/skills/git-guardrails-claude-code/agents/openai.yaml": {
          "before": "d53cd783fc0ac208dec9a4c267989284384785aab6422dccdaed42f9e40243ec",
          "after": null
        },
        ".agents/skills/git-guardrails-claude-code/scripts/block-dangerous-git.sh": {
          "before": "234922b83c0a1737ee7300806c21ac0f389b07aaeb65c2d71ccedafbc5e1ea4b",
          "after": null
        },
        ".agents/skills/grill-me/SKILL.md": {
          "before": "caaf8b8de1684f96e26b28f3c29189db5c89cce4b73e1c93d86164f66ef88637",
          "after": null
        },
        ".agents/skills/grill-me/agents/openai.yaml": {
          "before": "c061e39c3e0f9d865fb1b97556d485704af2a8a58f4b8221a8917a5c2074a32b",
          "after": null
        },
        ".agents/skills/grill-with-docs/SKILL.md": {
          "before": "7de372c13488f1ee96cc11cd8907b56b6809cc93eef776eeddd37de6b6cbe3fe",
          "after": null
        },
        ".agents/skills/grill-with-docs/agents/openai.yaml": {
          "before": "94cd0ab161fb468a836349f5ed482ba58ce8e709a05c57ce533d739dbd35cca9",
          "after": null
        },
        ".agents/skills/grilling/SKILL.md": {
          "before": "10ff989e7498b23b5acb49d5048f11dcd906757d2f79c5cdf8a00001381296f2",
          "after": null
        },
        ".agents/skills/grilling/agents/openai.yaml": {
          "before": "1411d7df7d99b7e621a1ff8283c8133cc2464be63d064e52d8ce169c6800ee9b",
          "after": null
        },
        ".agents/skills/handoff/SKILL.md": {
          "before": "7c62de979fdc7ac32fb5ddb2146156c917f80ee070d30fadc9d40343c4b6ed25",
          "after": null
        },
        ".agents/skills/handoff/agents/openai.yaml": {
          "before": "5c479fd562c691851690e8b18c8501045bef0943c10743d636b2fae26add1d28",
          "after": null
        },
        ".agents/skills/implement/SKILL.md": {
          "before": "6d3fd9e83b8f36e5213854779db49b256a457a7ebb4a503e53fa7dcff696adc3",
          "after": null
        },
        ".agents/skills/implement/agents/openai.yaml": {
          "before": "8970a8596ade0c28ab427f41a4ea242d6bdf6186c59ebf55e1238dbecaab79dc",
          "after": null
        },
        ".agents/skills/improve-codebase-architecture/HTML-REPORT.md": {
          "before": "581e8bb5a521e46bbda8ca7e19b15948bed882187108092ebb90c62513b77528",
          "after": null
        },
        ".agents/skills/improve-codebase-architecture/SKILL.md": {
          "before": "d1ac25511a936ff4250a48dbcefda363837d6bb9321b3cba73df99fa37270a75",
          "after": null
        },
        ".agents/skills/improve-codebase-architecture/agents/openai.yaml": {
          "before": "c8cb20f68ebf0edb4e497bc11ae5fcaa196004e661cd189015b04f4109ced7f1",
          "after": null
        },
        ".agents/skills/migrate-to-shoehorn/SKILL.md": {
          "before": "de4da4c11d924fac79c924b2ee3d2db4a5cb98386eb490a599119463d036ae72",
          "after": null
        },
        ".agents/skills/migrate-to-shoehorn/agents/openai.yaml": {
          "before": "395c2db852e66a199f1cd07f7ed92d66cb6f0787460c5475926f1a5e778b699d",
          "after": null
        },
        ".agents/skills/prototype/LOGIC.md": {
          "before": "f61c7d249e786a79ef289018901c348271e1798dd0b0bc5607b5c6f4d4a01ab9",
          "after": null
        },
        ".agents/skills/prototype/SKILL.md": {
          "before": "714de632d116bb73f65cdb5a882db15b9369a6713b9a47c0fad827848f0bfbe3",
          "after": null
        },
        ".agents/skills/prototype/UI.md": {
          "before": "723211e878acbc7b6ff09755263f3295cde724ba902ff0064da41eed51d45ad3",
          "after": null
        },
        ".agents/skills/prototype/agents/openai.yaml": {
          "before": "5af65e43ab41a350436697b81e27b7f848d36782043b73c322bb2c9fa9cc55dc",
          "after": null
        },
        ".agents/skills/research/SKILL.md": {
          "before": "985569f15739c713d6784887c3d186d4ef9ac85bec5ad9c068d25bf0739928e4",
          "after": null
        },
        ".agents/skills/research/agents/openai.yaml": {
          "before": "9b4c470d63221c1f68f22df70b83e2f12401b317babe0d1b7b5f24a974474d0d",
          "after": null
        },
        ".agents/skills/resolving-merge-conflicts/SKILL.md": {
          "before": "9d8114f8ef0b31f535a265fc05c364bd8cf2e2895a830040e06c22acb11f54b0",
          "after": null
        },
        ".agents/skills/resolving-merge-conflicts/agents/openai.yaml": {
          "before": "a1f4f96838f2ed6282eb28abbbf99029cb8fadce552baf53da90a025b8bffddf",
          "after": null
        },
        ".agents/skills/scaffold-exercises/SKILL.md": {
          "before": "75f5c9d771606fb9762f16522efc954df11c324f87148d8ff069bce166257de9",
          "after": null
        },
        ".agents/skills/scaffold-exercises/agents/openai.yaml": {
          "before": "525b33913340bea7947ad2de17f2a7c5fb94be543345fe80ae753b9a44ba601d",
          "after": null
        },
        ".agents/skills/setup-matt-pocock-skills/SKILL.md": {
          "before": "2bcd89e97777cdb705914424e39c97d5db524c8eb4eafac8120778a07774f0ec",
          "after": null
        },
        ".agents/skills/setup-matt-pocock-skills/agents/openai.yaml": {
          "before": "9527de0110541c45712319025155aeab8dc7d77c6ed6e5e83271bab1851ab939",
          "after": null
        },
        ".agents/skills/setup-matt-pocock-skills/domain.md": {
          "before": "edc6d6131fdffc4b7135704f5262124fc43355c95f61b7399dc5a4db643e28ca",
          "after": null
        },
        ".agents/skills/setup-matt-pocock-skills/issue-tracker-github.md": {
          "before": "afd6852a80185217bd28aa5cbe456bef1e85be25be7bd1fba382d5b8ee428325",
          "after": null
        },
        ".agents/skills/setup-matt-pocock-skills/issue-tracker-gitlab.md": {
          "before": "ea175f73d193b3f55819c0ed9bbccf6ee0e70ad8f928e3d7607596c53380acd6",
          "after": null
        },
        ".agents/skills/setup-matt-pocock-skills/issue-tracker-local.md": {
          "before": "7dcda20a2eb4bdc89b95d1143423c0691309921cadae3132e6424f371030506e",
          "after": null
        },
        ".agents/skills/setup-matt-pocock-skills/triage-labels.md": {
          "before": "4f53c9b40ce2651e3611aa090eaedbd6dbc9b71ef8c5f7e65eac0d8263190d0d",
          "after": null
        },
        ".agents/skills/setup-pre-commit/SKILL.md": {
          "before": "c9819d7f1e3b198064edc1faa3154224ed67395e9f07f5d3cea4b67cf0a11a98",
          "after": null
        },
        ".agents/skills/setup-pre-commit/agents/openai.yaml": {
          "before": "acf41db398c5c43afe504008bb7d615a97b6498b0f1f6c5b2395254c0bfb57d1",
          "after": null
        },
        ".agents/skills/tdd/SKILL.md": {
          "before": "cb01f66bebfaa25fa1f88e6b7e769cd9fd9f35b1120b8563749820738814c927",
          "after": null
        },
        ".agents/skills/tdd/agents/openai.yaml": {
          "before": "ea6f01cf1b8c06a4b0f5b649d74b1b8ce8685e72af1b38d70d877693e092af0b",
          "after": null
        },
        ".agents/skills/tdd/mocking.md": {
          "before": "3ceb807fdf4a47d6a93d4d9a891e5ba6d362a6247bd08adc451feebfc17361ef",
          "after": null
        },
        ".agents/skills/tdd/tests.md": {
          "before": "859f9e592c188fda4fc7277dd180e4ce9c7a2e13f6efe1f6f29eccc9d28c106a",
          "after": null
        },
        ".agents/skills/teach/GLOSSARY-FORMAT.md": {
          "before": "9b99859ec28437668130d8f2ce5a342938970f8a1ed4fd38c3eab4f4b5fff210",
          "after": null
        },
        ".agents/skills/teach/LEARNING-RECORD-FORMAT.md": {
          "before": "701fa34b6748aa89e6c960ffb815257f481a7d77fb2900f9028f7edf3fdd6052",
          "after": null
        },
        ".agents/skills/teach/MISSION-FORMAT.md": {
          "before": "8cacbb3c0644d3ae0ea4965564797099401a6930a23f7cf462918576587f2418",
          "after": null
        },
        ".agents/skills/teach/RESOURCES-FORMAT.md": {
          "before": "e9cacf34026e11a8d1c8f9de88abe5bcbf654f4ebdb25cae8c0de0d5f48f44ec",
          "after": null
        },
        ".agents/skills/teach/SKILL.md": {
          "before": "a32df9dcdfc0c4fdc1c98e1ed3940c5f56b84c1aa90ff60346f32b8b53915b43",
          "after": null
        },
        ".agents/skills/teach/agents/openai.yaml": {
          "before": "5856f3ae8aec742f1499c640aecdd5f1d6af5fa210a7c6ec794de8263a6f733f",
          "after": null
        },
        ".agents/skills/to-questionnaire/SKILL.md": {
          "before": "b5eb929842ee0e93d867c5e906d183d350f2f2d149eaeaa86967d94d8eda1d3b",
          "after": null
        },
        ".agents/skills/to-questionnaire/agents/openai.yaml": {
          "before": "9e8a06c38c8842eea8d4922cb9d1ead8e3ace647bab259b943c994a1b4742bc2",
          "after": null
        },
        ".agents/skills/to-spec/SKILL.md": {
          "before": "43ad9cf318e5e7d3d1fa360253a37021796dc87a0c2e595ad262661a10f85088",
          "after": null
        },
        ".agents/skills/to-spec/agents/openai.yaml": {
          "before": "1c5b4d1e3d8e52287ef19cc2742fdbbfae1914ac75d33af3e4c8174f08cc55bb",
          "after": null
        },
        ".agents/skills/to-tickets/SKILL.md": {
          "before": "5c9fba69845c2519b9b35b9af42ae5142c21f8ca15ac2123dc2722002c8058ae",
          "after": null
        },
        ".agents/skills/to-tickets/agents/openai.yaml": {
          "before": "21bc6215fffcd7614e9f772bb1760e87cc5fc7dcc707e7d282bc9414267a6090",
          "after": null
        },
        ".agents/skills/triage/AGENT-BRIEF.md": {
          "before": "7f5f87fed3033df1b06e083c480f3e847b1fbb0647746b8a4c6a50f9f26ef44f",
          "after": null
        },
        ".agents/skills/triage/OUT-OF-SCOPE.md": {
          "before": "1fbf9b432130c6380aa65813b55553cfda150309b27c595e183f8e335b8a190d",
          "after": null
        },
        ".agents/skills/triage/SKILL.md": {
          "before": "623a2ed692bdc77d2090e2a3dea3b627dd722ad3bbaca0be83aada75292c8fc4",
          "after": null
        },
        ".agents/skills/triage/agents/openai.yaml": {
          "before": "2e683717720cf456d165d0bb1a68bb600d0b6a8ccb61841c172e50d26f95351c",
          "after": null
        },
        ".agents/skills/wait-what/SKILL.md": {
          "before": "e3f44e3ccbc0e7b62f20ba70b295fc9c9f4aa3f96c77168faee1c71bacbf4215",
          "after": null
        },
        ".agents/skills/wait-what/agents/openai.yaml": {
          "before": "b41faadf741d51e4ea184148b2d1854d93f947aaf754c7844f70a00f04194999",
          "after": null
        },
        ".agents/skills/wayfinder/SKILL.md": {
          "before": "fee6e1d0c50f0e736b4ef8a599060c959afae904c9a97d82c97f049fcc3aa0f1",
          "after": null
        },
        ".agents/skills/wayfinder/agents/openai.yaml": {
          "before": "88bc81a11a6d52ac67aeaa76b8b619e387020d47c5133a4dd4927fd15c4ad073",
          "after": null
        },
        ".agents/skills/wizard/SKILL.md": {
          "before": "bdf31d48211ea559878f95a4f344aeabf8d85897488ba564382bab0b000daac1",
          "after": null
        },
        ".agents/skills/wizard/agents/openai.yaml": {
          "before": "98f44d682d58e262f160dc59a8befc365e0aa65820dd0261864af26aa8e59d83",
          "after": null
        },
        ".agents/skills/wizard/template.sh": {
          "before": "33cbe9dfb1d0e9185b60248a52aabed14bc64785a00cac695e302e739dd6c153",
          "after": null
        },
        ".agents/skills/writing-for-agents/SKILL-MECHANICS.md": {
          "before": "c768e6307c7c10728c401c213f2c4ba71c542127eeb7ad2956aabd15a0fa0059",
          "after": null
        },
        ".agents/skills/writing-for-agents/SKILL.md": {
          "before": "551adca942227b44192edba88acd4e8db911f0121ce58ad16944ccf6a896a74a",
          "after": null
        },
        ".agents/skills/writing-for-agents/agents/openai.yaml": {
          "before": "eacb24b2a618cfb81dacb0416f4fdd75ddf3a8060f8ddb99aae1b1e301907e4b",
          "after": null
        },
        ".planning/PROJECT.md": {
          "before": "eb5cea75bda71827ec79a4a7f731780d49619beca0ca2dc650062427c9032b91",
          "after": "4e71b7fdceffed9a8878dc725d403968ebed77e6c1c7eeddd4bc6b9da6410b80"
        },
        ".planning/workstreams/demo/ROADMAP.md": {
          "before": "a96d7d68a3d3cb8d8213a65ff4966d3d8234dec7650306e0e2f36ce277888871",
          "after": "4420b9e578b22653e3740e835ec996e29e31886e703733c0a1230208eb52c605"
        },
        ".planning/workstreams/iam/PROJECT.md": {
          "before": "f4f89e964e00d8160d4f3c5ac27c27fc386af70e22c8d1fff3cc5047cab849f5",
          "after": "a189d33c256e555cf3651baae8bdf3d02b4bf9894ae53d767b0f7705082e700a"
        },
        ".planning/workstreams/lms/PROJECT.md": {
          "before": "6787446b879374223e166658b29f0880399c8422bb19bb2ceb87014d1d8f5972",
          "after": "d72d6a5f2fcd834f9b5c27ee8c43a2879189d606f276ce7806801d5d5be54695"
        },
        ".planning/workstreams/lms/REQUIREMENTS.md": {
          "before": "0ea211386cca682bd65921a9aa734407ec90a714329055b58bf5a7f86c56adee",
          "after": "818587f1322dcb18ae0dea49d4ccd1709326c4dac50609957a5dc92e2ed8c23f"
        },
        ".planning/workstreams/lms/ROADMAP.md": {
          "before": "e69b2cde50a3f693730d252aeece1ff1cca5dcbc307209a4c90c2d00289e2026",
          "after": "240f8665be97445843443c0a6dd883472dbcdaa2f3c8a6275fd7858b1658c914"
        },
        "ClaudeCodexPrompt.CSRM.md": {
          "before": "70ec37586cb8973853618c25de9bdd06f412c6fd6146545d5a2435ed1d871fb6",
          "after": "85aabd7bf1e6d048853751eddfa55787c03d40f301f7242bdb453d9565b6757f"
        },
        "ClaudeCodexPrompt.IAM.md": {
          "before": "6341f89b322ecf48e965838f332977447288869ec810349b8d391266afdb9ea0",
          "after": "c5025b09216219fa078235918eef383993bd0a17b468d6572d9321098feefb53"
        },
        "ClaudeCodexPrompt.LMS.md": {
          "before": "e936e17f57517f42552fe82ef02f8f68408b4ceb47632137de55ec1d85e65b15",
          "after": "d46d5145ba62cea1836961810abe713a5dd469836d09a7739177169176be0b8e"
        },
        "SingleAgentPrompt.md": {
          "before": "3f485bc097aa0839c39b080103752ba36b20c1ef4c83a4a523cd23e8c01158ed",
          "after": "a292a9638238c8ddd800bc9b7c6ee892af2d7bbc47caa032a08223fc7721f7f7"
        },
        "apps/lms/next.config.ts": {
          "before": "28da4d3e0e47da931cd7d651a9f097e0d75c1d1691f9ebd39de474b84250d03e",
          "after": "631b87a8e9fc2b418e7ea1db69b09b53af5598526ab4f38f6eaf229e0963751c"
        },
        "apps/lms/src/app/api/auth/[...nextauth]/route.ts": {
          "before": "f9e0f24cdaa6a9869e8a8f5d2134ecbe758169a92262ee75fdb5a878cc9656be",
          "after": "61b5d1fe1497fbb0220b70c01204fc5f5679be632e44e3bdbf6e1df72839075e"
        },
        "apps/lms/src/lib/auth/auth.test.ts": {
          "before": "4b735b922a8a55aa47aef292075736d6ab26d294dbad9671e7679ae3d8fca699",
          "after": "6db9a6b9501349877ef935550961a7ff9daa9a61b927ddb7a61abe70e3a692b7"
        },
        "apps/lms/src/lib/auth/configuration.ts": {
          "before": "566bad38954c27868bc388e8214dbbcb571fae01d0ddc926d814fac88be54332",
          "after": "964da8273874de95a7c686355dda5a0289cfaa1e0f1e3918a3ec530c1d834290"
        },
        "docker/.env.example": {
          "before": "529b58f23d7e269c17f9fc1d93695be63b89ed045a79231c6dd9b5921ff33008",
          "after": "ad08c1247b4c3a152941bfd64a9ba3372c513ead21349f5d09bcd042986f67f5"
        },
        "docker/README.md": {
          "before": "710bddb2b5c4e93095c97651d3094e1145d2d3d26392af699979a7f7d66fd1cd",
          "after": "dc22a71283a49dde1185795bfbdf8e30a5df298ae27738e677676a86b6cb35b4"
        },
        "docker/docker-compose.demo.yaml": {
          "before": "96204898165587b74b9d4e39984acbeee002fb64f4bd897f9bbd3986eb1b3953",
          "after": "8452b9fdd412d4db7d2b41f3b18c6aceab24ab8dab034a45329a9ef75c61e7a1"
        },
        "docker/docker-compose.local.yaml": {
          "before": "46c6d3364961b50cbaece656e4a4947e9ce373056c56dd044163d6ae202b6410",
          "after": "6485250003905210d96f08038da593eb366daccfc78cae171f3b0c08296d35af"
        },
        "docker/docker-compose.yaml": {
          "before": "046e19d5485abc97e0c01ce34f3d9d97388f7e29fbe0c7ad2521c6e7c62432af",
          "after": "cfbec7f7c58f1c6ab4d467a2c4a6affad1368ca7bd4aed761a7f002963a74ef6"
        },
        "docker/idambox-lms/Dockerfile": {
          "before": null,
          "after": "5f4eafb955f4eb52d9efd6ae1bda8052585c5e4b16d858a24c4a02bb31755bc5"
        },
        "docker/showcase/Caddyfile": {
          "before": "0fcbf252051437969ea6f3f899109cb99a8f7c67ff281a9e1d0b97da56303c22",
          "after": "0c9e192bf5e009bd1c44a55d217a74227179829fc2bdba27ab7f782a2c66714c"
        },
        "docker/showcase/Caddyfile.demo": {
          "before": "8d0c9942095d442388e8419c7a19ed75d12cec01caaf46c9a8a09e4aa7225bdf",
          "after": "370ed53bc88302708e31f6608ea43d6a40f735890893c1d7e141fc1f34caedaf"
        },
        "docker/showcase/lib.mjs": {
          "before": "11c7db375db15a6e4d672a51779792d7a3dae485d8d983eddd244cd3bc13bd14",
          "after": "1f4df5f29521b07631b34df9f5034ee039130325b1beb2d2c792ebf184614c89"
        },
        "docker/showcase/showcase.env.example": {
          "before": "70cd333f6df094ed2fbee8988495401d8a4a6777a9bf9940468d17b0929b86a4",
          "after": "c83abf03bbf0c1c2f1c960537cec9213055ed60ee4f833e19bc8f368980c729e"
        },
        "docker/showcase/showcase.mjs": {
          "before": "8bb3f4014e44171abd5438b38f73bd3e17bcaca7d4f622ad12a175d973cc25ab",
          "after": "9548e3ba68d9ab47be0d6167b1d7695396a32d3d169c6f11ad519faf496ffa8b"
        },
        "docker/showcase/tests/lib.test.mjs": {
          "before": "25b765ddff967af6d81f245f6d7339e315372b24af8a535e4d5779baef4edef7",
          "after": "e55282b768ea5d624a51103d04dc98f1163cc26d2755db67fe82ba51815d3e32"
        },
        "docker/showcase/verify.mjs": {
          "before": "e1e2e5ea934f5c5d71da53e1caadcfca7eb7ac1d059b5e29072a0edbdddef292",
          "after": "4e270199ddb590c94baec18504f4e7af42b49aafd6588e967e1a325df0c25c90"
        },
        "docker/tests/images.test.mjs": {
          "before": "9cb8d5b8326c94901e262b124eb347f932c2ad1b04072e9f4c7266d211decb3f",
          "after": "cbbd0998b071848691e8878d59cbb4070d48473eb8ae59a07d078f6b9eecfee9"
        },
        "docs/migration/lms/MIGRATION-BRIEF.md": {
          "before": "f0c5cd988380dafc68f018115f5a63eca0f0f1686ca86bc8c4d1815df677cd2c",
          "after": "6fb8f8fd41e53e6a14ff280afdc98ba534de6e18be94678055935d3390fa0926"
        },
        "docs/migration/lms/PHASES.md": {
          "before": "093c30f6934dfa5978739ee73f31d77169e0d8508a3c59efcbbc3a0ac810d03c",
          "after": "a02ca06278bb866f2ee37ff80a76dd19dd6343e060e7bf0a9f6bb79cf4fc1ef1"
        },
        "docs/migration/lms/RUNBOOK.md": {
          "before": "be2fd5db25f65a3a9c8ec3e60be6f170f2e8cacff158682527fb82cb93fd7557",
          "after": "bb52ccc08b01e0fddd7833ef0bed0c8067f6905b103db4bb1e662d7e08ab9a0d"
        },
        "infra/demo/README.md": {
          "before": "34a52be9fe6cf81c7a7f004167e05f9da09916ad5c3ab211854e89f4eba0e0e4",
          "after": "3e4a94a6a2edeb47a3755db5fadc9061ba14daa82d9e8c6dedbca8fe9a7a72e4"
        },
        "infra/demo/ecr.tf": {
          "before": "ca2e1393fc57236a10e56e1260e728e98eca1c90c91f895cf301db4456584962",
          "after": "928372263db6861f26caa93e7db14867848cbebc0d3c9ce23224ad705167ba3d"
        },
        "infra/demo/lib.mjs": {
          "before": "29da290cdc5dca93640fc5b22a49adb45b960c16be249a8debeae28ca85522a4",
          "after": "aee4e20cfa40fc387fcd471b78264e0fc0d5458405915dc3e5d94400d564abc1"
        },
        "infra/demo/outputs.tf": {
          "before": "cddc8d597b5b4aaed49ce21790baa29263cf3a8267e5c492efe9d06e4b5e9f7d",
          "after": "786e136b3849012353c13fae921fa63e4450e3762d4766567d05e18131b98687"
        },
        "infra/demo/tests/environment.test.mjs": {
          "before": "7cbd6fb39f75963a51ea361e4d47a087a794f925146faa542bafd75179ceaea6",
          "after": "d5bf570fb6087639936f61c74ef7e3f467b6237b0f7d700ac97212ad8dd39ccb"
        },
        "prompt.SAST.md": {
          "before": null,
          "after": "387404625f460bd8592e246a01a47f007b9e25dfa2ed9c5f4ac27dac12edb3d0"
        },
        "prompt.SCA.md": {
          "before": null,
          "after": "585a2b87bb9b3a4e9ffbee41f2b24255de77a9b650998e0c9497f1578ab80ae2"
        }
      },
      "filesSha256": "97bdc98c684f459d42a15afffadd2e929e8b07b9f3237e705d546b74a3c5445c"
    },
    {
      "number": 2,
      "from": "a664f91076ee99bff96caf2e00206a0c4bbe591e",
      "to": "56080b2fa3f0d111615f60b1beca9e1c8a766c10",
      "afterProgress": 26,
      "operator": "vanbui",
      "date": "2026-11-12",
      "reason": "Operator commit 56080b2f (rename the backend, CSRM and root packages to idambox names; default LMS_DEV_IDENTITY to true in the LMS env example; remove the unused lmsAppIsEnabled flag) landed after amendment 12 was approved.",
      "files": {
        ".claude/launch.json": {
          "before": "6f06d8dfdd6581c1e207a47e65524132b0bb05fc25c36d66870c83fa5d5ba39b",
          "after": "b05dc0417004b8905b1e3f744417dd8c1bfa7bd521bbf5e7449fdbb20b432145"
        },
        ".github/workflows/ci.yml": {
          "before": "80febbda122b531a02e96f6c2fb219d272824ac80fb0cc895f125ea59c3ff8d4",
          "after": "1ad274376432ad820b8b6d3c520dd73d8061fd1f8def96229d7e3dc28bdee236"
        },
        ".planning/workstreams/lms/.verification-ledger.json": {
          "before": "d2cedcc94c33232dff1082f6d4712f3c696cef17e21ee5c4e36dbf7febce3d8f",
          "after": "4970729d907f9b02ccc35d88a40611bdc090ddb6838508b55b6dfe91dbb949d1"
        },
        "apps/backend/README.md": {
          "before": "a05fe94b5caba15e837a99fdd5f31ff5183f114cd279da862181413f1110ed3a",
          "after": "776d9872c66b027321e57fefa549b6628d3c9c60df83661a1412f0a959bc91c7"
        },
        "apps/backend/package.json": {
          "before": "a1421f6756bc2dc7a19ca4cbfc844fa2155249c104cab51eed16c156de846d45",
          "after": "c5a5b4a5ccf051117fbcadb15a169077870a3bb455f499a2fa8798141d1d5942"
        },
        "apps/backend/scripts/lms-benchmark/cli.mjs": {
          "before": "8ceca53d7769f5455dfbc473fbe69b354ad1ba81d1c2858f80b9fd5ccf37b47f",
          "after": "b2e4821fac094fca8ecca7da0af5318712ef9094c027da79e80ba568c6190559"
        },
        "apps/backend/scripts/lms-benchmark/report.mjs": {
          "before": "c180765036df04baacb71e3b38150904325bc77aeae58ed6018e292159f96ecc",
          "after": "eb496539a091eb0fd12c6a5e5eb5f2b641c010b291c6d980029d1b3fd706c338"
        },
        "apps/backend/scripts/refuse-maintenance-switches.mjs": {
          "before": "d69fc689ba41bd0493f67cdf2b0434d33c1a3269c44249927f25ee28c0e64de0",
          "after": "bddf836c4e118878462790c20d565fd6fe4c33d878545756343ea3e3c97f8556"
        },
        "apps/backend/tests/authorization-matrix.integration.test.ts": {
          "before": "f0bb039e7db58efdb71f7ac6410a9ae7e9d2faf684a5cab5fed5c9a1fe2c887e",
          "after": "76bc2973b249a3b45b1338cf2186856b398e194617ea38bb38fd0cc108805136"
        },
        "apps/backend/tests/served-operations.integration.test.ts": {
          "before": "5222ecf15249622d2dd4dc3d7963824ecfb9e740fed38f057bf24d963d908530",
          "after": "731cf38c047db144f34d986656928dbee984a545daf2609ed25d8d73895bb390"
        },
        "apps/csrm/README.md": {
          "before": "cdd5fea8be02f38a15524981307383be70cd9aeb1721ead70ca080a9cae7999c",
          "after": "4a56b33551068a3ed1e1e663ad233454474ddd968d8640be32f6067dca6af37a"
        },
        "apps/csrm/package.json": {
          "before": "0071af74d888622564ae13acaae3b7a94537ad4c1144b1f0865e1d0ddf5921d2",
          "after": "067e636ee0b47c470fd6f19d19f1d3ba0b3fd35c95d73e11ade3780da80ce2a9"
        },
        "apps/csrm/src/features/contract-operation-chain.test.ts": {
          "before": "f8bea6388082f6cc724e875bfd4b91007a3df6ba55a78d82a129780682e83aa8",
          "after": "d6a96a41958ad331d0f74d881401ed989102c09f82b68ed92fe927fb8635de8c"
        },
        "apps/lms/.env.example": {
          "before": "e566eeae946164475bf2c903cf1a0e6b6c4ed429ca9d3247fab27f5b56dc635e",
          "after": "26d937767778cb73811592eff1162c2ed8dd1f17558b05794501b9635f4563e1"
        },
        "apps/lms/playwright.config.ts": {
          "before": "112434f77c65d76909714ac036b1016f6821e303a20b6cb4af977aee41b83ec7",
          "after": "8d722bba4baed6615227b424f2cfdfc2f47efe69f4a0190218e065ed75eea805"
        },
        "apps/lms/scripts/verify-theme-builds.mjs": {
          "before": "ea66169a5b65f41fa57814ad4a3ea4559b184c4b7cfd9dad90cde7163cc06a40",
          "after": "ebfe59198fb87c033205f12efd2607c8a6cf62bc46ef73cbacee9a39fb3b2bef"
        },
        "apps/lms/src/lib/testing/scaffold.test.ts": {
          "before": "c1e1a6cb3bf20501b2c18536ee790b4153e89776a7040c0a496a8e31dd5c6ffb",
          "after": "a3ed5b93e52a6fc2dc3ab6bf50f3246e0c3c825854c57550dc08581e9a404add"
        },
        "apps/lms/vitest.config.ts": {
          "before": "efe4198cc396f781a2abeb15b1593c5f5cc56d45a43a108338fbd50799fe4e2d",
          "after": "a57f37c97ff77fd78c13d2c16a986842ca7f7ce79cebe2185e1b7a3323200905"
        },
        "docker/README.md": {
          "before": "dc22a71283a49dde1185795bfbdf8e30a5df298ae27738e677676a86b6cb35b4",
          "after": "dc760c6d714712c0463ea5bf3e352adbbeb3977e2ae5ba1ffae9f54b2cca43f7"
        },
        "docker/idambox-backend/Dockerfile": {
          "before": "b4d940b0265019a1c3a4b896d3d2d5e259701048f007d15c61fe7bceb264a37f",
          "after": "0c1509d32dbf91c1d6300103e94d135101bd89026c26eaf0081f1ec8447dcda4"
        },
        "docker/idambox-csrm/Dockerfile": {
          "before": "edfc8a5f53947db4335ca53f17a7ad689dc7165b964e5df3e4edca63e82e208b",
          "after": "ff9fcad1d5f809a2b097e8d602d16dac3d26838df4aa8835b0b9d055fbbe7cc8"
        },
        "docs/contract-gaps/phase-06.4-release-readiness-projection.md": {
          "before": "b213c7ca1fcfeaf0f6fa4ed0b3de0830c31881131d03e5946b78286f7851064a",
          "after": "ee84cc43084677317e9337407512f6fb62a183a0c6c5a370915da7f1dacfea0e"
        },
        "docs/contract-gaps/phase-06.4-request-relationship-projection.md": {
          "before": "0e0709389f72d26fa09bdfb90130921256dade36a75f363f4c5fbd2d4b207d27",
          "after": "a09400971b8edf6718196be093cd74b67ca4b14c655d00046acbb0258ed623f7"
        },
        "docs/guides/development.md": {
          "before": "58c2675ab5abcd98ab8fa7f35b55c282e7100902db77039f99c23eb37673e202",
          "after": "14d3a80592d12a58a4f30c7510adbbf875154f60353a6bc4f875b71f9b3ffaef"
        },
        "docs/guides/testing.md": {
          "before": "8b234a79e97fcca6059fe7bc9ddc87f760cb277bc3dd49673afcbde270ee4e0b",
          "after": "8b2afc87d7fe79dd74dc378294984c0b7ef66e5cae293100f089165fd4ad51f4"
        },
        "docs/performance/lms-go-no-go.md": {
          "before": "a5bcc07b06fd33a0da2563db7ca877109fa7ca2c5979ad0642c8f99009aa07f8",
          "after": "1346f36fbfe2ff926c3fa21a98680e3291ab26df4b3c6b382f884d1c6a635d53"
        },
        "package.json": {
          "before": "e2f489abe3f3297252fa8388797c1d8d053872989a10c3ded1e4b11edea12345",
          "after": "623d2e26802ede7e253140f90cdb142f32b54fe1685b97a0a98e0f67debd4283"
        },
        "scripts/lms/check-package-boundaries.test.mjs": {
          "before": "14b7a5a90124db8fcc53279723cc81d1a75b38473d28df11874069c08cb6052a",
          "after": "957b7f8c8fd08670b8f65b6b460bfab8429651f41c99df00f68804776d96159b"
        }
      },
      "filesSha256": "95663f1a89c9c8a6ec37fd6cfc32b81016d154ba7462714b4ab69a098b8085a3"
    },
    {
      "number": 3,
      "from": "fc4de3a6cf123cdf26ce65a1f4ac67e13dd2a640",
      "to": "28f1a12495a66aba11198a7c5f8632ba11995b0c",
      "afterProgress": 26,
      "operator": "vanbui",
      "date": "2026-11-12",
      "reason": "Fix commit 28f1a124 from the 05-07 gate rerun: the development-people test supplies the LMS client secret, development-adapter.test.ts sets TEMP and TMP and tolerates EPERM symlinks on Windows, and the evidence validator accepts several passing reruns.",
      "files": {
        "apps/backend/tests/lms-domain-development-people.integration.test.ts": {
          "before": "aaa7c8f821e437e87232e2f91ec345947504913293a9c33411a969f46b89e7e9",
          "after": "a583339d0ae88b211231995cf384323edb3119c6a5ace14af78b451bd71391e2"
        },
        "apps/lms/src/lib/auth/development-adapter.test.ts": {
          "before": "8821f57e262127c80c59a997a545a7adda035b4b68ad9bc737fff430040cf0b1",
          "after": "e889ba7f27cb29e65bc4359a7bf71828649e1dea52b3a719afa06be4877216b7"
        },
        "scripts/lms/verify-phase5-evidence.mjs": {
          "before": "01bd8a180c45138f83bc14dbbb62a0d60647bebebeca5891edcb81df1ae7854b",
          "after": "c5f1e8a8921a17d545eaf33be425007f3459086c6cc444e339931c00af090a10"
        },
        "scripts/lms/verify-phase5-evidence.test.mjs": {
          "before": "0cb50ad56480978fe58973ed91e4322a6b03f1d05f9c9f537e847592b73a30c1",
          "after": "40e2b93a9baff11d6eebf05af0cfa92b8a0fcb7f4a2572c3ea98f3413148a6f1"
        }
      },
      "filesSha256": "7d97fbf194fc71c9028b74a13eeb020e2dadd5a7f273e0484c7b381a2a926fb3"
    },
    {
      "number": 4,
      "from": "22b031197d24bba11ac31f6c6d1b078646ceb7ef",
      "to": "d92d47e95158716ce29e6e17ebe5785e5f4fb3db",
      "afterProgress": 26,
      "operator": "vanbui",
      "date": "2026-11-12",
      "reason": "Ceiling commit d92d47e9: the evidence validator allows 154 skipped specs for the two OIDC E2E runs, with their pass floors unchanged.",
      "files": {
        "scripts/lms/verify-phase5-evidence.mjs": {
          "before": "c5f1e8a8921a17d545eaf33be425007f3459086c6cc444e339931c00af090a10",
          "after": "767bd974c223e47e6b465b1066a200d6da978c44204e8b5ebf690a51e5d8d871"
        }
      },
      "filesSha256": "8b1820ccf2bdd0d7a97899f51115a4d6d641396b396d0ca7975aee5fba18a68b"
    }
  ]
}
```
