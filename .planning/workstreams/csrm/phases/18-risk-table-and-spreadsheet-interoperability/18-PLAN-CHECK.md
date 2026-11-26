# Phase 18 Plan Check

## Iteration 1

**Phase:** 18 Risk table and spreadsheet interoperability
**Plans checked:** 19 (18-01 to 18-19)
**Issues:** 0 blockers, 2 warnings, 1 info

### Probes
- `verify-command-paths 18`: not_applicable over 57 commands (no unresolved targets).
- `verify-failure-directions 18`: ok over 57 commands (every `<automated>` has a stated failing direction).

### Coverage
| Requirement | Plans | Status |
|---|---|---|
| ASSESS-15 | 01-05, 10, 14-19 | Covered |
| ASSESS-16 | 01-04, 06, 07, 11-13, 15, 19 | Covered |
| ASSESS-17 | 01, 03, 05, 12, 13, 16, 18, 19 | Covered |
| ASSESS-18 | 01, 02, 04, 06-08, 12, 15, 19 | Covered |
| ASSESS-19 | 01, 02, 08, 09, 19 | Covered |

### Phase 18 specifics
- Records first: 18-01 Task 1 writes the three phase-18 records and five dated amendments (Phase 16 history, 19 import, 19 exports, 17 participant read, 17.1 rounds) awaiting approval; Task 2 is a `checkpoint:decision` stop; Task 3 writes the approvals; schema work (18-04) depends on 18-01. PASS.
- Grid spike: 18-05 Task 3 is decision 7's `checkpoint:decision` (pass / virtualise / exception), with the conditional dependency verification and virtualisation tasks. PASS.
- Bulk save: 18-07 one transaction through `withMutableAssessmentMutation`, guard once in 17.1 D-23 order, accepted-edit transition once (review withdrawn, 17.1 D-07), changed risks voided by fingerprint at resubmission and untouched kept (ASSESS-24, 17.1 D-38/D-40), all refusals decided before any write. PASS.
- Per-cell conflicts (18-02, 18-07 `RISK_CHANGES_CONFLICT`); bulk withdrawal through Phase 16's batch operation (18-12 Task 4). PASS.
- Copied cells neutralised (18-13, 18-08); `jsonLimit: '1mb'` pinned with a 413 proof (18-04). PASS.
- Phase 19 export module (`runFixedTableExport`) and Phase 14/19 reader and import modules reused (18-08). PASS.
- Released, paused and participant modes read-only but copyable, Maya refused (18-18). PASS.
- Grants and refusals: seven matrix rows per new operation incl. empty-body pre-parse check (18-07, 18-09, 18-10). PASS.
- Playwright: 150 risks at 1440px (18-05), phone card list (18-18), `git status --short` clean-tree checks in every e2e plan. PASS.
- No pre-rename app paths in any phase file. PASS.
- 17.1 citations checked against 17.1's written plans: `ACCEPTANCE_ROUND_OPEN`/`ACTOR_IS_EXECUTIVE_APPROVER` (17.1-01/06/07), `acceptance/readiness.ts` and `decision-fingerprint.ts` with `fingerprintVersion` (17.1-01/02), void cause `risk-changed` (17.1-01/07), "will be decided again" (17.1-09), "Mark reviewed" (17.1-01 onward). No mismatch found.

### Warnings

**1. [scope_sanity] Plans above 15 files carry a scope note**
- Plans: 18-04 (16), 18-06 (17), 18-07 (16), 18-11 (16), 18-15 (16), 18-17 (16)
- Evidence: none of these plans contains a scope note justifying the file count.
- Example fix (non-binding): add a one-line scope note per plan (most extra files are spec/schema/catalogue/parity companions of one change).

**2. [scope_sanity] Each plan stays at 3 or fewer executable tasks**
- Plan: 18-12 (4 auto tasks plus tracer counted within: Tasks 1-4)
- Evidence: four executable tasks over 15 files.
- Example fix (non-binding): record a note in 18-12 explaining why the four editor/row tasks share one plan (section 3a: note, not re-split).

### Advisories

**1. [scope_sanity] Conditional tasks are clearly gated**
- Plan: 18-05 has 5 tasks, but Tasks 4 and 5 run only on the "virtualise" choice and two are checkpoints; acceptable.

### Structured Issues
```yaml
issues:
  - plan: "18-04, 18-06, 18-07, 18-11, 18-15, 18-17"
    dimension: scope_sanity
    severity: warning
    required_property: "Plans above 15 files carry a scope note"
    description: "Six plans list 16-17 files_modified with no scope note"
    fix_hint: "Add a recorded scope note to each plan"
  - plan: "18-12"
    dimension: scope_sanity
    severity: warning
    required_property: "Plans with 4+ executable tasks record why they are not split"
    description: "18-12 has four executable tasks"
    fix_hint: "Add a recorded note per stage2-rules 3a"
  - plan: "18-05"
    dimension: scope_sanity
    severity: info
    required_property: "Conditional tasks are explicitly gated"
    description: "5 tasks, of which 2 conditional on the spike decision; gating is explicit"
    fix_hint: "None needed"
```

### Recommendation
0 blockers, 2 warnings: address with recorded notes in the plans (stage2-rules 3a); no re-planning needed.

---

## Orchestrator disposition (2026-10-02)

Both warnings are settled the way this report prescribes. Scope notes are recorded at the top of the objectives of 18-04, 18-06, 18-07, 18-11, 18-15 and 18-17 (16 to 17 files each), and of 18-12 (four tasks). The info item needs nothing. Under the pilot's economy rule, no re-check runs. **Verdict: PASSED, iteration 1, with the warnings settled by recorded notes.**

---

## Iteration 2

Fresh pre-execution check, 2026-11-17, against `48fd2a42`. The worker's probes, scripts and extracted commands (`probes.md`, `scripts/`, `probe/`) stay in the worker's scratchpad. The lane reports that this verdict cites as `18-PLAN-CHECK-lane-A.md` to `-lane-D.md` are recorded in this directory as `18-PLAN-CHECK-iter2-lane-A.md` to `-D.md`, verbatim. The canonical forms the report proposed are recorded below, after the pilot's rulings, as "Canonical forms (18)".

### Why a fresh check, and the tree

The 19 plans were written ahead on 2026-10-01 against `a61194c` and the *planned* outputs of Phases 10 to 17.2, 19 and 19.1. Iteration 1 passed them on 2026-10-02 with 0 blockers, 2 warnings and 1 info, and they were never checked against built code. Since then:
- **Phases 13 to 17.1, 19 and 19.1 are built**, and the branch absorbed the lms, iam and demo merges (`b80e3ee0`, `3c544605`).
- **Phase 17.2 is mid-execution in this checkout.** 17.2-01 to 17.2-10 are complete. 17.2-11 is paused inside its tasks (`dd722938`, at the weekly ceiling). 17.2-12 to 17.2-15 have not run. `PHASE_17_2_BASE=cd9362e4…`.
- **17.1 and 17.2 adopted execution conventions** (17.2-PLAN-CHECK "Canonical forms (17.2)", forms 1 to 16) that every later plan must carry. None of them reached Phase 18's plans.
- **A no-op PR merge, `8554e884`** (`Merge pull request #47 from vanbui/csrm`, 2026-11-17), sits after `PHASE_17_2_BASE`. Its tree equals its csrm parent `dd722938`'s, and HEAD `48fd2a42` follows it.

Tree: HEAD `48fd2a42` on `csrm`. No suite, build, server or Playwright run. The 17.2 executor needs a clean tree, so the repository was not written: `git status --short` was empty before and after, and no lane wrote there either.

### Method

- The worker ran the deterministic probes below (`probes.md`; the scripts are in `scripts/`, the extracted commands in `probe/`).
- Four parallel, read-only `gsd-plan-checker` lanes (`--ws csrm`) then checked the plans against `48fd2a42`. All four worked from one common brief (`lane-brief-common.md`): the tree, the read-only rules verbatim, 17.2's forms 1 to 16 and rulings 1 to 28, and the severity rules.
  - **A, contract and backend:** the records and amendments as 18-01 defines them; the specification, catalogue, `served-operations`, the authorization matrix and the delta mechanism; lms's and iam's pins; generated types; record-level authorisation; 17.1, 17.2, 16 and 19 as built.
  - **B, web:** the grid, the detail sheet, route budgets and ruling 30, `next/dynamic` and the loading-boundary rule (rulings 22 and 26), the `(record)` route group, the UI-SPEC and design direction, 375 and 1440, web seams as built.
  - **C, tests and gates:** every `<automated>` command against forms 1 to 6, 12, 14 and 16; the base and segments; the gate; the e2e specs Phase 18 changes or breaks; lms fixed inputs; VALIDATION.
  - **D, plan integrity:** dependencies, waves and ownership; `files_modified`; form 9; the carried items; the seams to 20, 21 and 22; iteration 1's claims.
- Their reports are `18-PLAN-CHECK-lane-A.md` to `-lane-D.md`, verbatim, with repository-relative paths.
- The worker re-checked 18 of the lanes' key claims against the code (below). 16 hold. One (B-W5) is refuted, and one (C-B8) is refuted in part and downgraded.
- This unit revises no plan.

### Probes (worker)

- **Structure.** `verify plan-structure --ws csrm`: all 19 plans valid, with 0 errors and 0 warnings. There are 60 tasks: 18-05 has 5 (a checkpoint and two conditional tasks), 18-12 has 4, and the rest have 3 each.
  - Waves 1 to 17. Wave 1 holds 01 and 02; wave 2 holds 03 and 04, both on 01. After that there is one plan per wave, and the graph is acyclic.
- **Commands.** 57 `<automated>` commands, each with a `<fails_when>`; all 57 pass `/bin/bash -n` (bash 3.2.57). Extracted copies: `probe/cmd-<plan>-<n>.sh`.
- **Portability.**
  - 55 of the 57 commands open with the Windows-only `pnpm()` preamble, and `cmd-01-1` and `cmd-01-2` check no Node at all. None carries form 1.
  - The hard rules say "Git Bash" in all 19 plans, and 18 plans use `netstat`. `cmd-01-2` uses `! grep`.
  - No command runs `grading:build` before its 15 test compiles, and none runs `check-semantic-styles.mjs` after its 15 typechecks.
- **Long commands.** Foreground verifies run the full Strapi suite in `cmd-04-3`, `06-3`, `07-3`, `08-3`, `09-3`, `10-3` and `19-3`, Strapi test files in 15 commands, and Playwright in 26. `served-operations:write` runs from the actions of 07, 09, 10, 11, 14 and 19. No verify reads `EXIT=0`.
- **The gate swallows its failures.** `cmd-19-3` reads `… && pnpm --dir apps/csrm test:e2e && git update-index --refresh -- …schema.d.ts >/dev/null 2>&1; GS="$(git status --short)" && test -z …`. The `;` ends the `&&` chain, so only the clean-tree check decides the exit. No other command has a top-level `;`.
- **Clean tree.** 13 checks use `grep -v -E '^( M apps/backend/types/generated/|\?\? example-risk-assessment-questions/)'`. That filter lacks form 4's ledger line and tolerates any change under `types/generated/`.
- **The base.** It is derived from `git log --grep='(18-0[12])'` (18-01 :142). The literal word `PHASE_18_BASE` reaches git in 18-01 :177, :180 and :207, 18-04 :34 and :147, 18-08 :201, and 18-19 :36 and :185.
  - The merge `8554e884` has parents `8d660f5f` (an ancestor of `cd9362e4`) and `dd722938`, and `git diff --quiet dd722938 8554e884` holds. It brings no change, but it fails 17.2's strict `segments` check. That check appears in `17.2-gate-static.sh` :12 and in the verifies of 17.2-11 to 17.2-15.
- **Paths.** 182 distinct `files_modified` paths: 87 exist and 95 do not. Of the 95, 94 are created by the first Phase 18 plan that lists them. The exception is `apps/csrm/e2e/contest-points.spec.ts` (18-16), which 17.2-15 creates.
  - No plan lists `lms-transport-identity.unit.test.ts`, `authorization-matrix.integration.test.ts`, `types/generated/contentTypes.d.ts` or a Phase 18 before-image fixture.
- **lms fixed inputs.** Hashed at HEAD:
  - Two `fixed` inputs drift without a current exception: `apps/csrm/playwright.config.ts` (`a23a3387…`) and `apps/backend/src/bootstrap/seed-questionnaire-workflow.ts` (`5fa693f9…`). Three `token` inputs drift too: `global-error.tsx`, `globals.css` and `layout.tsx`.
  - 18-05 changes `playwright.config.ts` (:17, :151).
- **Contract pins today.**
  - In `contract-catalogue.integration.test.ts`: the deltas for 19.1, 17, 17.1 and 17.2 sit at notes 14 to 17; `PHASE17_2_NOTE_17_IS_LAST` (:3600) pins 18 notes; the bearer count is 129 (:4210); the digests are at :4221 and :4232.
  - In `lms-transport-identity.unit.test.ts`: settings 133 (:187) and served 161 (:192).
  - In `authorization-matrix.integration.test.ts` :351: `55 + insightOperations.size`.
  - No Phase 18 plan names any of these.
- **Identifiers.** The plans use 497 code identifiers. 222 exist in today's code; 275 do not, and almost all of those are names Phase 18 creates. TanStack Table 9.2.4's feature names exist in its `dist`.

### Lanes

| Lane | Scope | Blockers | Warnings | Info |
| --- | --- | --- | --- | --- |
| A | contract and backend: 01, 02, 04, 06 to 10, backend parts of 11, 14, 15, 19 | 9 | 9 | 4 |
| B | web: 03, 05, 11 to 19, web parts of 04, 06 | 9 | 9 | 6 |
| C | tests and gates: every `<automated>`, 16, 17's e2e, 19's gate, VALIDATION | 11 | 10 | 4 |
| D | plan integrity: all 19, CONTEXT, RESEARCH, PATTERNS, carried items, seams | 10 | 7 | 6 |
| **All lanes** | | **39** | **35** | **20** |

### Verdict and merged findings (iteration 2)

**Verdict: ISSUES FOUND.** Merged, that is **24 blockers, 23 warnings and 9 info**. All of them are in plan text, UI-SPEC text, VALIDATION or the records' planned text.

**The phase's design holds against the built code.** The guard order, the lock, `withMutableAssessmentMutation`, decision voiding by fingerprint, the eligibility and readiness modules, `runFixedTableExport`, Phase 19's converters, readers and tokens, the history's `batchId` seam and TanStack Table 9.2.4 all exist where the plans expect them (F-I1 to F-I4).

**What fails falls into three groups:**
- None of 17.1's or 17.2's execution conventions reached these plans: F-B1 to F-B11.
- Five seams of 17.1 and 17.2 as built differ from what the plans assumed: F-B12 to F-B14, F-B19 and F-B21.
- Phase 18 has defects of its own: the carried items it does not own (F-B15 to F-B17) and its route, spec and link fallout (F-B18, F-B20, F-B22 to F-B24).

**Merge rules** (17.2's):
- One defect seen from several lanes is one finding, and the lane ids lead to the evidence.
- A carried item is a blocker until a plan owns it or the pilot re-defers it.
- A long command in a foreground verify is a blocker. A whole Strapi suite mid-phase is a warning (ruling 28).
- A file a plan must change but does not list is a blocker when it crosses a guarded boundary (the contract delta, lms's or iam's pins, the generated types, an lms fixed input) or when the plan's own verify cannot pass. Otherwise it is a warning.

| Id | Severity | Plans | Finding | Proposed plan-text fix | Lane ids |
| --- | --- | --- | --- | --- | --- |
| F-B1 | blocker | all 19 | 55 of 57 verifies open with the Windows `pnpm()` preamble and fail on this host before testing anything; `cmd-01-1`/`-2` check no Node; every plan's hard rules say "Git Bash" and 18 use `netstat` (vacuous on macOS); `cmd-01-2` uses `! grep`. | Forms 1, 2 and 3 below, byte for byte: form 1 opens every `<automated>`; each plan's `## Hard rules (every Phase 18 plan)` opens with form 2's five bullets; form 3's probe follows form 1 in every verify that runs a Strapi test, `served-operations:write` or Playwright. | C-B11, C-B3, B-B9, probes |
| F-B2 | blocker | 02, 04, 06 to 19; actions of 07, 09, 10, 11, 14, 19 | Long runs in foreground verifies: the full Strapi suite in `cmd-04-3`, `06-3`, `07-3`, `08-3`, `09-3`, `10-3`, `19-3`; Strapi files in 15 commands; Playwright in 26; `served-operations:write` in six plans' actions; no verify passes on a recorded `EXIT=0`. | Form 6: commit first, run the whole verify in the background per form 2's third bullet, pass only on a log ending `EXIT=0`, and open each `<fails_when>` with it. | C-B3, A-B9 |
| F-B3 | blocker | 05, 06, 11 to 19 (13 checks) | The clean-tree filter lacks ` M .planning/workstreams/csrm/.verification-ledger.json` (the ledger is committed today, but every verification run rewrites it) and tolerates any change under `types/generated/`, which would hide F-B10's stale types. | Form 4 exactly; the hard rules' "the three operator items" become form 4's list. | C-B11, A-B5 |
| F-B4 | blocker | 01, 04, 08, 19, VALIDATION | The base: 18-01 :142 derives it from `git log --grep='(18-0[12])'`; the literal word reaches git at 18-01 :177, :180, :207, 18-04 :34, :147, 18-08 :201, 18-19 :36, :185; the gate's read (18-19 :181) has no `test -n`, `cat-file` or segments check; nothing anchors it after 17.2's close; the PR flow's no-op merges (`8554e884`) would fail a strict segments check. | Decision 1 (a): form 5 below, one segment from a pilot-recorded base after 17.2's close, tolerant only of merges that bring no change. | C-B5, C-W10, A (re-check 5) |
| F-B5 | blocker | 01, 04, 19 | Approvals: 18-01 Task 3 (:216 to :237) has the executor write `Approved by the pilot on {date} (G-6). Recorded by the 18-01 executor …` (17.1's ruling 44 refuses it); the case-sensitive whole-file grep in `cmd-01-2`, 18-04's precondition (:130) and `cmd-19-3` never matches the pilot's real form (`Status: **approved by the pilot on 2026-11-16** (G-6).`, `phase-17.2-contest-points.md` :459); `! grep`; the amendments are never checked at 18-04 or the gate; the three records have no `## Affected Workstreams` before `## Approval` and the amendments no `### Affected Workstreams` (`.planning/PROJECT.md`, "The shared backend"). | Form 11 below for the three records and every amendment (five, or seven with decisions 7 and 11), in 18-01 Task 3 (verify only), 18-04's precondition and the gate. The pilot writes the approval lines. | A-B1, C-B6 |
| F-B6 | blocker | 19, VALIDATION | The gate: `cmd-19-3`'s `;` makes it pass on a clean tree alone, so its `<fails_when>` ("any gate command exits non-zero") is false; its static checks (the freeze, "exactly the two schema files") are prose only (18-19 :185, :194); no group checks the generated types, dependencies, contract pins, closed deltas, lms's fixed inputs and pins, protected paths, the showcase or an allow-list. | Decision 2 (a): a frozen `18-gate-static.sh` with the groups under "The gate, recommended", committed before the base with the empty allow-list, and 17.2-15 Task 3's wrapper adapted as 18-19 Task 3's `<automated>`, in the background. | C-B1, C-B2, probes |
| F-B7 | blocker | 04, 06, 07, 09, 10, 19 | No Phase 18 contract delta (form 7). 18-04's new components move the specification digest (:4221) and fail 18-04's own verify; the ten new operations enter `servedHuman` (:4191 to :4193) and move `USER_BEARER_OPERATION_COUNT` off 129 (:4210); their Functions move the catalogue digest (:4232); 18-07's design note 18 breaks eight earlier pins: `PHASE17_1_CATALOGUE_REMOVAL_NOTES` (:3396), `PHASE17_2_NOTE_17_IS_LAST` (:3600), `PHASE17_2_CATALOGUE_REMOVAL_NOTES` (:3607) and Phase 17's five length pins (:3794, :3843, :3916, :3959, :4014). One key needs a before-image: `AssessmentRiskListItem`, which 18-06's released projection widens and no fixture restores (only its parent, :3631). | Form 7 below: 18-04 creates `PHASE18_CONTRACT_DELTA` (note 18, prefix `Phase 18 `), its presence check, both strips (innermost), `phase18Operations` out of `servedHuman` and `phase18-contract-before.json`; 06, 07, 09 and 10 extend it in the commit that changes the contract; 18-07 changes the eight pins to read through the 18 strip; 129 and both digests never re-pinned. | A-B2, D-W3 |
| F-B8 | blocker | 07, 09, 10 (11, 14, 19: +0) | lms's served pin (`lms-transport-identity.unit.test.ts` :192, 161) moves to 162, 167 and 171 (saveRiskChanges +1; the import, template, error report and export +5; saved views +4). `settings` (:187, 133) holds: lms counts the 20 route files its `02-07-PLAN.md` lists (:178 to :186), and Phase 18's routes go in the new `csrm-assessment/routes/risk-table.ts` and `csrm-saved-view/routes/csrm-saved-view.ts`. The unbound check (:189 to :191) needs every new route to name `strategies: ["idambox-keycloak"]`. No plan lists the file, raises it, runs it, or states X6's commit-first order (`lms-transport-contract.unit.test.ts`). | Form 8 below in 07 (+0, +1), 09 (+0, +5) and 10 (+0, +4), each with its exact-raise check; the new routes name the strategy; X6's order; 11, 14 and 19 say "settings +0, served +0"; the raises disclosed in record 3's Affected Workstreams; the gate checks 133 and 171. | A-B3, D-B9, A-W8 |
| F-B9 | blocker | 07, 09, 10 | `authorization-matrix.integration.test.ts` :351 pins `HUMAN_ANALYST_ONLY_OPERATIONS.length` at `55 + insightOperations.size`; 07, 09 and 10 add 1, 5 and 4 literals but do not list the file, and `cmd-07-2` runs it, so 18-07 fails its own verify. | List the file in 07, 09 and 10; raise :351 to 56, 61 and 65 with the comment's sentence (:346 to :350's form) in the commit that adds the literals. | A-B4, D-B8 |
| F-B10 | blocker | 04 (01's and every plan's hard rules) | 18-04 changes two content types but its hard rule (:114; 18-01 :131) says the generated types are "never staged"; `contentTypes.d.ts` is not listed. 17.1-03 (`aad90b5e`) and 17.2-03 (`2e26fdc7`) committed it with their schema change. | Form 10 below. | A-B5, D-B10, C-B11 |
| F-B11 | blocker | 02, 04, 06 to 10, VALIDATION | `tsc -p tests/tsconfig.json` runs without `grading:build` in all 15 test compiles and in VALIDATION's quick run, so each fails on a fresh checkout (17.1's R3-B4; 17.2's F-B10). | Form 6's targeted run (`grading:build` first). | C-B4, A-B9 |
| F-B12 | blocker | 01, 06 | 17.2's snapshot seams as built. 18-06 (:112, :113) adds both override reasons to `projectParticipantRisk` and bumps the decision fingerprint. (a) `contest-targets.unit.test.ts` :183 to :196 pins the contest vocabulary to the participant projection and `DECISION_SCOPE_V1` exactly. (b) `snapshot-comparison.ts` :38 `FINGERPRINT_TO_FIELD_SET = { 1: 1 }`, `FIELD_SETS` holds version 1 only, `CONTEST_FIELD_SET_VERSION = 1` (`contest-snapshot.ts` :23), and `snapshot-comparison.unit.test.ts` :104 to :105 pins them. (c) `decisionSnapshot` refuses any version but the current one (`decision-fingerprint.ts` :144, :153) and `currentDecisionFingerprintOf` returns "" for it (:169), so a naive bump to 2 voids every stored version-1 decision (against 17.1 D-37). No plan lists these files; no record amends 17.2's. | Decision 7 (a): a sixth amendment, to `phase-17.2-contest-points.md`; 18-06 Task 3 lists and changes `decision-fingerprint.ts` (scope v2 beside v1, both computable), `snapshot-comparison.ts` (`FIELD_SETS[2]`, `{ 1: 1, 2: 2 }`), `contest-snapshot.ts`, `contest-targets.ts` and their three tests, proving a v1 decision and a v1 point still compare under field set 1. Re-check at 17.2's close. | A-B6 |
| F-B13 | blocker | 01, 04 | iam's pin: `iam-scim-boundary.unit.test.ts` :81 deep-equals `strapi::body`'s config as `{ formLimit: "6mb", formidable: {…} }` in a test titled "…without changing CSRM limits" (:70). 18-04's `jsonLimit: '1mb'` (:104; 18-CONTEXT :534) fails it; not listed or disclosed. Today `config/middlewares.ts` :22 to :31 has no `jsonLimit`, so koa-body's 1 MiB default holds. | Decision 6. | A-B7 |
| F-B14 | blocker | 06, 07, 09 | `withMutableAssessmentMutation` has no `appliesEdit` (`git grep appliesEdit -- apps`: none). Its `transition` is a value or a function of the result, and `editDescriptor` is required by the type whenever the transition can be `accepted-edit` ("a batch names its first Risk"; `assessment-workflow.ts` :725 to :766). 18-07 :102's call does not typecheck, and its constant `transition: "accepted-edit"` would withdraw the review on a no-op batch, against 18-07 :37 and :200. The descriptor's kinds are closed (`REVIEW_EDIT_RISK_KINDS`, `review-currency.ts` :23 to :26; record `phase-17.1-review-and-peer-approval.md`). | `transition: (r) => r.changed ? "accepted-edit" : "none"` and an `editDescriptor` by decision 11; 18-06 :92 and 18-07 :88 drop `appliesEdit`; 18-09's import passes through the same core. | D-B1, A-W1 |
| F-B15 | blocker (carried; made live by 18-07) | 07, 15 | BE1-04 (Phase 16 `deferred-items.md` :41; `16-REVIEW-DISPOSITION.md` :21; 18-CONTEXT :542) is owned by no plan, and 18-07 makes it bite: it adds `table` and `import` to the Strapi `RISK_HISTORY_SOURCES` (18-07 :103) only, while the spec closes `RiskHistoryEvent.sourceKind` to five values, the web mirrors them (`risk-curation-domain.ts` :41) and parses strictly (`risk-curation-schema.ts` :69, `z.enum`). From 18-07 on, every risk saved by the table or an import fails its whole history sheet: what the pilot ruled must never hide audit rows. | Decision 8 (c): 18-07 widens the spec enum, regenerates, and lists and changes `risk-curation-domain.ts`, `risk-curation-schema.ts` and their tests in the same plan (a changed read shape and its parser change together, 18-04 :112), with the server mapping any off-contract stored value to a closed fallback and the web parsing per row; 18-15 gives `table` and `import` their labels in the sheet. | A-B8, D-B2 |
| F-B16 | blocker (carried) | 01, 03, 05, 07, 15 | Carried items no plan owns: BE1-08 (Security Analyst Agent edits recorded as `analyst`; Phase 16 `deferred-items.md` :42); BE1-01's display (`created` rows' starting values; :43); Phase 12's Tab focus scroll into a tall table region (`12-…/deferred-items.md` :6; `12-19-SUMMARY.md` :116); Phase 11's `Not provided` and D-36 exceptions (`11-18-SUMMARY.md` :213, :340). | Decisions 9, 10, 12 and 13. | A-B8, D-B3, D-B4, D-B6, D-B7 |
| F-B17 | blocker (carried) | 03, 05, 19 | 17.2 ruling 26: the guard's remaining exceptions are "fixed in the phase that next owns each route". 18-03 changes `assessment-list.tsx` and `questionnaire-review-list.tsx`, the client modules of `review/assigned/loading.tsx` (:23), `review/questionnaires/loading.tsx` (:24) and `review/requests/loading.tsx` (:26) in `route-boundary-client-imports.test.ts`; `review/assessments/loading.tsx` (:22) and `[documentId]/loading.tsx` (:21) are 17.2-12's. No plan names the guard. Its scan reads only `src/features/` (`clientFeatureImports`, :67 to :73), so 18-05's and 18-19's new skeletons imported from `components/csrm/data-grid.tsx` would pass it while duplicating the chunk group. | Decision 14 (a): 18-03 fixes its three in ruling 22's form and removes them from `knownBoundaryImports`; 18-05 and 18-19 render their skeletons from a server module; the guard's scan also covers `src/components/`. Re-check the list at 17.2's close. | B-B5, D-B5 |
| F-B18 | blocker | 05 (16, 18 rely on it) | 18-05 lists `apps/csrm/playwright.config.ts` (:17) and requires `grep -c "risk-table.spec.ts"` ≥ 1 in it (:151), for the mobile `testMatch`. The file is an lms `fixed` input (manifest; already drifted, probes) and form 15 freezes it. | Decision 15 (a): drop it from `files_modified` and the acceptance; the phone describes of `risk-table.spec.ts` (18-05, 18-18) run in the desktop project with `page.setViewportSize({ width: 375, height: 812 })`, as `analyst-insights.spec.ts` :274 to :279 and the journey do. | B-B6, C-B7 |
| F-B19 | blocker | 15 (17) | The detail sheet would carry only the form. 18-15 makes the body "`RiskEditor` with the same props the Overview passes" (key_link pattern `RiskEditor`, :51), but `RiskEditor` holds the markers, owner picker and approver field only. Every other per-risk surface lives in the `riskCard` closure of `PopulatedAssessmentEditor` (`assessment-editor.tsx` :1195 to :1330) and `withdrawnRiskCard` (:1333 on): review marker, residual badge, proposals badge, changes link, card actions (history, withdraw), decision outlook, withdraw form, rewrite and residual sections, residual reassessment, mitigation controls with AI suggestions, released details, exemption facts, decision group, `DecisionArea`, `ResponseItems`, `ResponseForm`, the withdrawn card and the history dialog, with 17.2-12's `ContestMarker` and `Contest` control to come. ROADMAP :852 requires every per-risk surface "up to the contest points". | 18-15 Task 1 first extracts the card into `features/assessments/risk-card.tsx` (`RiskCard`, `WithdrawnRiskCard`) with explicit props for the state it reads; the Overview renders it unchanged until 18-17 and the sheet renders it; key_link `RiskCard`; one test per surface in the sheet, including read-only mode with a round open (`DecisionArea`, `ResponseForm`). Decision 21 on 18-15's scope. Re-check the contest pieces at 17.2's close. | B-B1, B-W8 |
| F-B20 | blocker | 03, 05, 11, 15, 17, 18 | Route budgets: no web plan carries form 14 or form 15. 18-03 puts the column chooser into `data-table.tsx`, which the participant (296,561 after ruling 25) and requests (297,431, ruling 28) routes import; 18-11 adds family X to `refusal-copy.ts`, imported by seven client modules; 18-15 puts the matrix picker into `risk-editor.tsx`, statically imported by the editor (`assessment-editor.tsx` :46; ceiling 455,000); 18-17's run checks only the 460,000 override; 18-18 adds the grid to `/app/assessments/{documentId}` (about 3.4 KB of headroom) and a client `RouteSkipLinks` to `app-shell.tsx` (every route). The new Risks route has no `KEY_ROUTES` entry or budget. | Forms 14 and 15 below in the last task of 03, 05, 11, 15, 17 and 18 (background); the chooser and matrix through `next/dynamic`, family X in `lib/api/risk-table-refusal-copy.ts`, the grid's features only in `data-grid.tsx`; decisions 16 and 17. Re-check every figure at 17.2's close. | B-B2, B-B3, B-B9, C-W9 |
| F-B21 | blocker (re-check at 17.2's close) | 05, 17 | `[documentId]/loading.tsx` imports `AssessmentEditorSkeleton` from the `'use client'` `assessment-editor.tsx` (guard exception :21), and a segment's `loading` wraps its nested layouts and pages (Next `loading.md` :86), so `(record)/risks` would carry the editor's chunk group and show the editor's skeleton. 17.2-12's first step (ruling 26) fixes it but has not run; 18-05 neither states nor asserts the precondition. | 18-05 Task 1's first check: the guard no longer lists `[documentId]/loading.tsx` (else stop); 18-17 makes `[documentId]/loading.tsx` a record-neutral server skeleton, since it then fronts Overview, Risks, Import and History. | B-B4 |
| F-B22 | blocker | 05 | The spike's failure path is unreachable: Task 2's action says "A threshold miss is not fixed here: it is the checkpoint's evidence" (:166), but its `<fails_when>` fails on "a threshold breach or a budget breach" (:170), so the only trigger for `virtualise` stops the plan before the checkpoint. | Task 2 passes when the measurements are complete and recorded (breaches written to the JSON); the threshold assertions run after Task 3, in Task 5 for `virtualise`, otherwise in a gating step for `pass` (an `exception` per decision 17). | B-B7 |
| F-B23 | blocker (partly re-check at 17.2's close) | 17 (15) | 18-17 removes the Overview's cards and `?risks=` lists, but links still target them: `ai-provenance-domain.ts` :63 (`#risk-…`), `risk-details.tsx` :179 (`?risks=withdrawn#risk-…`), `riskCardHref` (`ai-proposals-section-client.tsx` :187, :228), `review-panel.tsx` :120, the editor's hash landing (`assessment-editor.tsx` :907 to :914) and `RISK_FILTER_PARAM` (:245); 17.2-12's markers and points add more. Only readiness rows are re-pointed. | Decision 18 (a): one `riskSheetHref` helper replaces every producer, a test greps that no `#risk-` producer remains outside the sheet, and the Overview redirects `?risks=awaiting` and `?risks=withdrawn` to the Risks filter. | B-B8 |
| F-B24 | blocker | 16, 17 | Specs and helpers that drive the Overview's `Identified Risks` cards and `Save risk`, which no Phase 18 plan updates: `exports-and-imports.spec.ts` :93 to :105 (mobile-matched), `notification-centre.spec.ts` :622, `helpers/response-journey.ts` :206 to :259 (used by `response-stage`, `review-and-acceptance` and `risk-owner-journey`), and `showcase/02-assessment.spec.ts` :125 (`testIgnore`d, so it breaks silently). `cmd-17-3`'s full run fails on them. | 18-16 adds `exports-and-imports.spec.ts`, `notification-centre.spec.ts` and `helpers/response-journey.ts`, through `openRiskSheet`, with the assertion counts recorded; the gate's `e2e-helpers` group allows exactly those helpers; decision 19 for the showcase. | C-B9 |
| F-W1 | warning | 04, 06 to 10, VALIDATION | Whole Strapi suites end 04 and 06 to 10 (ruling 28); VALIDATION's sampling prescribes them. | Decision 5 (a): form 6's targeted lists below. | C-W1 |
| F-W2 | warning | 03, 05, 06, 15 to 18 | Full Playwright runs (16-3, 17-3, 19-3) carry no allow-list comparison or route check; the plans that change shared web surfaces (03's lists, 05's route and spike, 06's readiness row reaching every release spec through `helpers/assessment-release.ts`, 15's sheet, 17's Overview, 18's participant page and shell) meet the full suite late or never before the gate. | Decision 4 (a): form 12 with an empty `18-playwright-allow-list.json` and full background runs at the end of those plans. | C-B10, C-W5 |
| F-W3 | warning | 04 | `assessmentEditability` against the built guard: it is `assertEditableSteps(input, { responseRound, acceptanceRound })` (:261) behind three wrappers (:294, :303, :314); the analyst detail controller loads the record without the round facts (`controllers/csrm-assessment.ts` :516), and the guard throws a plain error when they are absent (:213 to :217, :236 to :239), so `riskTableMode` would 500. | Implement over `assertEditableSteps`' step set; attach both round facts first as `risk-proposals-read.ts` :398 does; list that loader. | A-W2, D-W1 |
| F-W4 | warning | 01, 07 | `risk-history.ts` :147 refuses `batchId` on any source but `nomination`; 18-07 lists neither it nor `risk-history-changes.unit.test.ts` (:35 pins the five sources); the writer rule is approved text (`phase-16-risk-withdrawal-and-history.md` :351). | List both; 18-01's Phase 16 amendment restates the rule for `table` and `import` (batchId required). | A-W3 |
| F-W5 | warning | 02 | Phase 19's converter seam: `spreadsheet-headers-values.unit.test.ts` :188 to :190 pins `VALUE_CONVERTERS` to `["enum","flag","text"]` (not listed); `ConvertedCell.value` is `string \| boolean` (`value-convert.ts` :35 to :39) and `ImportValueIssueCode` closed (:33); `ImportCell` has no `Date` (`import-file.ts` :54) and XLSX dates arrive as `YYYY-MM-DD` text, so 18-02's `Date` case never reaches `convertCell`. | List the Phase 19 test and change its pin with a comment naming D-29; widen the two types deliberately with Phase 19's callers proven unchanged (`csv-import.ts` :277); drop the `Date` case. | A-W4 |
| F-W6 | warning | 06 | The readiness item: per-risk destinations are `riskDestination(documentId)` → `risk-{id}` (`readiness.ts` :152 to :155), not `risks?cell=…`; `ratingsFollowScale` must also join `SUBMISSION_RISK_KEYS` (:41), the spec enum (stripped whole by 17.1: no before-image) and the web readiness parser, none listed. | Keep `riskDestination` (a cell focus rides a separate field if 18-12 needs it); list the spec, client, web parser and parity test. Re-check the key order at 17.2's close. | A-W5 |
| F-W7 | warning | 07, 09, 10 | Matrix actor names: `MatrixActor` is `owner`, `other`, `riskOwner`, `analyst`, `serviceAgent`, `noIdentity`, `noToken` (`fixtures/authorization-matrix.ts` :32, :308 to :321); 18-07 :106 writes `otherRequestor`, `serviceAnalystAgent`, `anonymous`, `secondAnalyst` (a user, :2310). | Use the fixture's keys; prove the second analyst in the integration files. | A-W6, D-W2 |
| F-W8 | warning | 08 | The `contestPoints`, `responsesAwaitingDecision` and `aiValuesToConfirm` export columns (:91) have no per-risk source in `AnalystRiskDetail` (contest points are assessment-level); `readNamedSheet` is new, but `readWorkbookSheets` (`xlsx-reader.ts` :132) already returns every sheet. | Name each column's source; build the named read on `readWorkbookSheets`. Re-check the contest source at 17.2's close. | A-W7 |
| F-W9 | warning | 06 | `REVIEW_SCOPE_V1.risk` will not hold the two reasons, so a reason-only edit does not read as "changed since review". | Add them to a review scope v2 with decision 7's decision scope v2, or record why not. | A-W9 |
| F-W10 | warning | 03 to 06, 11 to 19 | Form 16 absent: no `check-semantic-styles.mjs` after any of the 15 typechecks; `api:check` not in form 16's shape. | Form 16. | C-W6, C-W7, B-B9 |
| F-W11 | warning | all 19 | Form 9's header is missing: every plan keeps "**Written ahead.** Written against `a61194c` … Stage 3 re-runs the plan check"; 18-01 :91 lists existing records as future work; 18-16 :67 says 17.2 "is not yet planned". | Form 9 below, then each plan's built reliance list. | D-W6, D-W7 |
| F-W12 | warning | 16 | 18-16's truths (:26, :51, :150, :173) say each of its seven specs passes "on both projects"; only `ai-context-provenance` and `risk-curation` are mobile-matched (`playwright.config.ts` :221 to :241). No verify runs `--project mobile`, so no command fails, but the wording invites an edit of an lms fixed input. | State per spec: the two mobile-matched specs on both projects, the others in the desktop project, the journey at 1440 and 375 in the desktop project; no `testMatch` change. | C-B8 (downgraded) |
| F-W13 | warning | 17 | `analyst-route-gate.test.tsx` :375, :377 pin `Risk Assessment Review \| IdamBox CSRM`, which 18-17 changes (:97); only `record-route-titles.test.ts` is listed, so `cmd-17-3`'s web suite fails. `src/lib/performance/approved-copy/10-UI-SPEC.md` :692 holds the same title as approved copy. | List the test; amend the approved title in the 18-UI-SPEC and the guard's copy in the same commit. | C-W2, worker |
| F-W14 | warning | 05 | `cmd-05-3` passes vacuously when Task 3 chose `virtualise` but nothing was installed (`else echo "virtualisation not selected"`). | Task 3 records `SPIKE_DECISION=pass\|exception\|virtualise` in `18-05-SUMMARY.md`; the verify branches on it and, unless `virtualise`, proves `@tanstack/react-virtual` absent. | C-W4 |
| F-W15 | warning | 05 | The spike offers "a budget override by the 1.5 × median rule" (:197), which D-24's triage (overrides for inherent costs only; ruling 22) and the gate's frozen `ROUTE_BUDGET_OVERRIDES` refuse. | Decision 17. | C-W3 |
| F-W16 | warning | VALIDATION | `18-VALIDATION.md` is stale: the Windows preamble and old filter; no `grading:build`; runtimes 15–20 and 25–35 min (latest 51.8 and 36.8); NVDA or Narrator on a macOS host (VoiceOver); full Strapi per plan; full Playwright only after 16 and 17; `nyquist_compliant: true` on commands that cannot fail correctly. | Rewrite after the revision against the corrected commands and form 9's baselines; `nyquist_compliant: false` until then; add 18-01 Task 3's form 11 row. | C-W8 |
| F-W17 | warning | 03, 05, 15, 17, 18 | Web seam drift: `table-core` is not hoisted (18-03's `read_first` path); 18-05's `harness-urls.ts` is `e2e/harness-urls.ts`, not under `helpers/`; Risks' `loading.tsx` cannot read the `localStorage` density, and `KeyRouteEntry.resolve` (`performance.spec.ts` :82 to :90) cannot "append /risks"; `loadRiskSheetAction`'s reads are per assessment (`readResponseRoundsAction`, `response-actions.ts` :170) and must be filtered to the risk; `(record)/layout.tsx` must run `canViewerReviewAssessments()` before its read and share one `cache()` with the page (`page.tsx` :55, :62 to :66); the participant rows' `#risk-{number}` target has no id (reuse `riskCardId`, `assessment-editor.tsx` :1203, with `useHashLanding`). | Name the real seams in each plan. | B-W1, B-W3, B-W4, B-W8, B-W9, D-I2 |
| F-W18 | warning | 03, UI-SPEC §5.4 :411 | The Requests queue's `Assigned to` column is "unchecked by default" in 18-03 and the UI-SPEC, but shows today (`assessment-list.tsx` :316 to :319; 13-UI-SPEC §2.2), and 18-03 also says the defaults equal today's visible columns. | Decision 20. | B-W2 |
| F-W19 | warning | 13, 14, 15, 17, 19 | 375 coverage arrives only in 18-18: the paste preview, views menu, filter popover and sheet, chooser sheet, full-screen sheet, Overview figures and import flow get no `expectNoHorizontalOverflow` at 375 in their own plan; `Show` and the preview filter use `SegmentedControl` with no `stackBelowMd` choice (WL-10). | Each plan adds a 375 step (desktop project, `setViewportSize`) with the overflow guard, and states `stackBelowMd` for every group whose labels carry counts. | B-W6 |
| F-W20 | warning | 15 | With F-B19's extraction, 18-15 holds the card extraction, the sheet, its reads, the matrix in the form, bases on two forms, the held state, the toolbar and two spec rewrites (16+ files, `estimate.tokens` 120,000). | Decision 21. | B-W7 |
| F-W21 | warning | 17, 18 | Phase 12's UI-02 (phone layout at 375) and UI-03 (18,376 px, 457 Tab stops at 1440) are delivered in substance (18-17's split, 18-18's cards), but no plan measures them or closes the deferred rows (`12-…/deferred-items.md` :8, :9). | 18-17 measures the Overview's height and Tab stops at 1440, 18-18 the form column at 375; each records the closure in its summary for Phase 12's rows. | D-W4 |
| F-W22 | warning | RESEARCH, PATTERNS | Every line anchor predates 17.1 and 17.2 (PATTERNS :52, :55; RESEARCH `assessment-workflow.ts:561-585`, `middlewares.ts:22-31`); PATTERNS models one guard function and `appliesEdit`. | Annotate both: "anchors at `a61194c`; locate by identifier"; add the HEAD signatures of `withMutableAssessmentMutation` and the guard. | D-W5 |
| F-W23 | warning | 11, 13, 14, 15, 18, 19 | The interface copy guard (`src/lib/performance/interface-copy-guard.test.ts`, `guardedFiles` :165; its approved copies in `src/lib/performance/approved-copy/`) has every phase since 13 add its shipped modules; no Phase 18 plan adds `features/risk-table/*`, `features/saved-views/*` or the new `lib/spreadsheets/*`, and Phase 18's export and import copy is admitted only through a checked-in approved contract. | The last web plan to add modules (or each, as 16-14 and 17-15 did) adds them to `guardedFiles`, and the plan that first ships Phase 18 export or import copy checks in `approved-copy/18-UI-SPEC.md` with the README row, in the commit that ships the copy. | worker |
| F-I1 | info | 02, 04, 06 to 10 | Backend seams confirmed: the guard's order is 17.1 D-23's (`assessment-workflow.ts` :259 to :292); 17.2 adds no guard step (an open point locks nothing; a returned round reopens editing), so bulk saves, imports and the PATCH need no 17.2 refusal, and `contestPointsAnswered` still gates resubmission; `createWithRiskNumber` retries only a validator conflict; every reused cell reason but `VALUE_NOT_ALLOWED` exists; `runFixedTableExport` takes caller tables (`run-export.ts` :435 to :448); `IMPORT_PREVIEW_CHANGED`, `IMPORT_REVIEW_EXPIRED`, `import.committed` exist; `MAX_ASSESSMENT_RISKS` 1,000; `rework-risks-changed` reads by window, not source. | — | A-I1, A-I2, D-I3 |
| F-I2 | info | 01 | All five records 18-01 amends exist with approved status lines; `phase-16-…` :60 and :302 reserve `batchId` and S-9 for Phase 18; Phase 19's records hand over the converters and the unreleased export; no 19.1 or `phase-17.1-release-and-close.md` amendment is needed. 17.2-11 to 17.2-15 list no backend, reference or record file, so 17.2's contract pins are final unless a defect fix lands. | — | A-I3, A-I4 |
| F-I3 | info | 03, 05, 17, 18 | Web seams confirmed: TanStack 9.2.4's APIs; `data-grid.tsx` keeps grid features off list routes; `git mv` of the Overview into `(record)` leaves one page per path (`route-groups.md` :31), and `(record)/risks` coexists with the ungrouped Overview from 18-05 to 18-16; `stackBelowMd`, `session-drafts.ts`, `use-hash-landing.ts`, `parser-free-modules.ts` (a parity list), `zod-client-boundary.test.ts`, `RISK_FIELD_LABELS`, `risk-history-sheet.tsx` and the named forms exist; the participant page's boundaries are already fixed (guard :94 to :100). | — | B-I1 to B-I4 |
| F-I4 | info | all | Integrity holds: the waves' pairs share no file; every multi-plan file is created first and passes down the chain; every task's `<files>` equals its `files_modified`; 18-05 :91's reliance claims hold (`cache(getAnalystAssessment)`, `recordRouteMetadata`, `notFound()`, `strapiRequest`, `Second Security Analyst`, `median`, axe 4.11.0). Iteration 1's claims hold except `appliesEdit` (F-B14). Phase 11's column chooser, Phase 13's assignee columns and Phase 19's converters are owned by 18-03 and 18-02. | — | D-I1, D-I2, D-I3, D-I5, D-I6 |
| F-I5 | info | 02, 03, 08, 10, 12, 14 | The seams to Phases 20, 21 and 22 hold by name (`RISK_TABLE_VIEW_KEYS`, `saved-views.ts`, `savedViewSharePolicy`, `views-menu.tsx`, `column-chooser.tsx`, `matrix-picker.tsx`, `compare-and-set.ts`, `riskTableRowFromProjection`, `readScaleValue`, `publishedRiskScale`, the `table`/`import` sources). Phase 20's 20-10 :132 attributes `saved-views.ts` to 18-04; it is 18-10's. | Correct 20-10 when Phase 20 is checked. | D-I4 |
| F-I6 | info | 16, 19 | `cmd-19-3`'s migrations check compares numerically (safe); `cmd-01-1`'s glossary greps match `CONTEXT.md`'s form; `-g` with `--project=desktop` is valid in Playwright 1.58; the three pinned specs touch the Overview only through the kept h1 and region, so 18-17 leaves them unchanged. | Keep the migrations check as a gate group; the `pinned-specs` group holds the three. | C-I1 to C-I4 |
| F-I7 | info | 05, UI-SPEC §6 | UI-SPEC §6 :423 still says `Discard` where amendment 3 (:812) requires `Discard changes` (18-15 is right). The lockfile already resolves `@tanstack/react-virtual@3.14.10` for React 18 in another workspace (`pnpm-lock.yaml` :4117); a conditional 3.14.13 adds a second resolution to disclose. | Optionally correct §6; disclose the resolution if `virtualise`. | B-I5, B-I6 |
| F-I8 | info (for the pilot, 17.2) | — | The no-op merge `8554e884` fails 17.2's strict `segments` check now: `17.2-gate-static.sh` :12 and the verifies of 17.2-11 to 17.2-15. Nothing records it. | "For the pilot", item 1. | worker, C (re-check 7) |
| F-I9 | info (for the operator) | — | lms fixed inputs drift at HEAD with no current exception: `apps/csrm/playwright.config.ts` (`a23a3387…`, last `91d6d89c`) and `seed-questionnaire-workflow.ts`; three token inputs (`global-error.tsx`, `globals.css`, `layout.tsx`). csrm's runs are unaffected (`phase2-visual.spec.ts` skips without `PHASE2_VISUAL_MODE`). | Carry to the operator. | worker |

### Worker re-checks of the lanes' key claims

| Claim | Result | Evidence |
| --- | --- | --- |
| C-B1 / probes: the gate's `;` swallows failures | holds | `probe/cmd-19-3.sh`: `… >/dev/null 2>&1; GS="$(git status --short)" && …`; the only top-level `;` in 57 commands |
| A-B6: a fingerprint bump voids v1 decisions; the contest vocabulary is pinned to the projection | holds | `decision-fingerprint.ts` :24, :144, :153, :161, :169; `snapshot-comparison.ts` :26, :38; `contest-snapshot.ts` :23; `contest-targets.unit.test.ts` :183 to :196; `snapshot-comparison.unit.test.ts` :104 to :105 |
| A-B7: iam pins the body parser | holds | `iam-scim-boundary.unit.test.ts` :70, :81; `config/middlewares.ts` :23 to :29 (no `jsonLimit`) |
| A-B3 / D-B9: settings counts a fixed list of 20 files; served 161 | holds | `lms-transport-identity.unit.test.ts` :177 to :192 (the list from lms `02-07-PLAN.md`'s `<files>`) |
| A-B4 / D-B8: the human-only count | holds | `authorization-matrix.integration.test.ts` :346 to :351 |
| A-B2: `AssessmentRiskListItem` has no before-image | holds | the three `phase17*-contract-before.json` pointer lists; test :3631 names only `AssessmentRiskListResponse` |
| A-B8 / D-B2: the web history parser is strict and the spec closed | holds | `risk-curation-domain.ts` :41; `risk-curation-schema.ts` :69; `RiskHistoryEvent.sourceKind` enum in the specification; `risk-history-changes.ts` :39 |
| D-B1 / A-W1: no `appliesEdit`; `editDescriptor` required | holds | `assessment-workflow.ts` :725 to :766 (doc comment and signature); `git grep appliesEdit -- apps/backend/src`: none |
| B-B1: the per-risk surfaces live in the card closure | holds | `assessment-editor.tsx` :1195 to :1336; 18-15 :51 key_link `RiskEditor` |
| B-B4: the editor's loading boundary imports a client module | holds, anchor corrected | `[documentId]/loading.tsx` :1; `assessment-editor.tsx` :1 `'use client'`; the guard's exception is :21, not :22 |
| B-B5 / D-B5: the list boundaries 18-03 inherits | holds, refined | guard :16 to :29: four boundaries import 18-03's two modules today (:22, :23, :24, :26); 17.2-12 fixes :21 and :22 (ruling 26), so three remain for 18-03 (B's count; D's four includes 17.2-12's) |
| B-B5: the guard scans only `src/features/` | holds | `route-boundary-client-imports.test.ts` :67 to :73 |
| B-B7: the spike's failure path is unreachable | holds | 18-05 :166 against :170 |
| B-B8: links into the cards | holds | `ai-provenance-domain.ts` :63; `risk-details.tsx` :179; `assessment-editor.tsx` :240 to :245 |
| C-B9: specs drive the Overview's cards | holds, and wider | `exports-and-imports.spec.ts` :93 to :105; `notification-centre.spec.ts` :622 to :626; `helpers/response-journey.ts` :206 to :259 imported by three specs; `showcase/02-assessment.spec.ts` :125; also `accessibility.spec.ts` (18-17 lists it) |
| C-W2: a unit test pins the old title | holds, and wider | `analyst-route-gate.test.tsx` :375, :377; the approved copy `approved-copy/10-UI-SPEC.md` :692 (F-W13) |
| C-B8: "both projects" makes a verify fail | **refuted in part** | no Phase 18 verify passes `--project mobile` (`cmd-16-1` to `-3`); the full suite simply skips desktop-only specs on mobile; the truth's wording is false, kept as F-W12 |
| B-W5: 18-11's new reasons are missing from `conflict-reasons.ts` | **refuted** | 18-04 lists both `conflict-reasons.ts` files (:13 to :16) and appends 18-01's reasons to both lists (:105, :163) |
| C-D1: the tolerant segments read | holds | dry run, read-only: `SEGMENTS_OK` from `cd9362e4` and from `48fd2a42`; `SEGMENT_MERGE 3c544605…`, exit 1, from `b80e3ee0`; the full form 5 fails closed with no marker (`test -n`), with `48fd2a42` (no `17.2-15-SUMMARY.md` at the base, exit 128) and with `cd9362e4` (not after `48fd2a42`) |

### Carried items: dispositions (recommended; each is a decision below unless owned)

| # | Item | Source | Owned by a Phase 18 plan today | Recommended disposition | Decision |
| --- | --- | --- | --- | --- | --- |
| 1 | BE1-04: history values served unchecked; strict web parse | Phase 16 `deferred-items.md` :41; `16-REVIEW-DISPOSITION.md` :21; 18-CONTEXT :542 | no, and 18-07 makes it live (F-B15) | Route into 18-07 (spec, server and web parser together) and 18-15 (labels) | 8 |
| 2 | BE1-08: Security Analyst Agent edits recorded as `analyst` | :42; :25; CONTEXT :543 | no | Route into 18-01 (the Phase 16 amendment: a closed source value) and 18-07 (written at write time) | 9 |
| 3 | BE1-01's display: `created` rows' starting values | :43; :18; CONTEXT :544 | no | Route into 18-15 (the sheet's history group, test-first) | 10 |
| 4 | Phase 12: Tab focus scroll into a tall table region | `12-…/deferred-items.md` :6; `12-19-SUMMARY.md` :116 | no | Route into 18-03 (a top scroll margin on DataTable and DataGrid regions equal to the app header) with a focus check at 1024 in 18-05's spec | 12 |
| 5 | Phase 12 UI-02: phone editing layout at 375 | :8; `12-UI-REVIEW-DISPOSITION.md` :16 | in substance (18-18's cards) | Keep in 18-18; measure the form column at 375 and record the closure | F-W21 |
| 6 | Phase 12 UI-03: editor 18,376 px and 457 Tab stops | :9; :17 | in substance (18-17's split) | Keep in 18-17; measure at 1440 and record the closure | F-W21 |
| 7 | Phase 11: `Not provided` and D-36 exceptions | `11-18-SUMMARY.md` :213, :340 | no | Re-defer to Phase 20 (20-10, the register's control filter): the figures are cross-assessment report rows, and Phase 18's table is per assessment | 13 |
| 8 | 17.2 ruling 26: the guard's remaining boundary exceptions | 17.2-PLAN-CHECK :1538 to :1541 | no | 18-03 fixes `review/assigned`, `review/requests` and `review/questionnaires` (ruling 22's form); 18-05 and 18-19 add none | 14 |
| 9 | 17.2: the detail sheet carries every per-risk surface | ROADMAP :852; 17.2-PLAN-CHECK :939 | 18-15, insufficiently (F-B19) | 18-15's card extraction | F-B19, 21 |
| 10 | Phase 19: `VALUE_CONVERTERS` frozen for Phase 18 | `19-03-SUMMARY.md` :63, :106, :163 | 18-02 | Keep, with F-W5's corrections | — |
| 11 | Phase 11 D-33 (column chooser) and Phase 13's assignee columns | 11-DISCUSSION-LOG :95; 13-DISCUSSION-LOG :341 | 18-03 | Keep, with decision 20 on the default | 20 |
| 12 | 17.2's WL-04 | 17.2 ruling 9 (:251) | not a Phase 18 item | None: ruling 9 sends it to 17.2-13 or the operator's backlog, "no later plan check takes it again" | — |

### The base, recommended

**One segment, recorded after 17.2's close, and tolerant only of merges that bring no change.**

- **Who records it.** The pilot records `PHASE_18_BASE=<full sha>` as the only line starting with that name, under "The base" at the end of `18-PLAN-CHECK.md`.
- **Which commit.** The HEAD after the revision's last commit, which also commits `18-gate-static.sh` and the empty `18-playwright-allow-list.json`.
- **Three conditions on it.**
  - It descends from `48fd2a42`.
  - It contains `17.2-15-SUMMARY.md`, which proves 17.2 closed at the base.
  - It comes before any 18 commit.
- **The marker commit** lands after the base, under `.planning/` only, as in 17.1's round 3.
- **Who reads it from where.** 18-01 and 18-02 (wave 1) read it from `18-PLAN-CHECK.md`, because `18-01-SUMMARY.md` does not exist yet. 18-01's summary copies the line bare. 18-03 to 18-19, the gate script and its wrapper read it from that summary. Form 5 below gives both reads.
- **The `segments` check.** A merge after the base passes only when one of its parents descends from the base and the merge's tree equals that parent's. So the GitHub PR flow's no-op merges (`8554e884` and its kind) pass. A merge that brings content still fails, and then needs another re-check and 17.1's form 13 before the next 18 plan (`.planning/PROJECT.md`, "The shared backend").
- **Diff-based groups only.** Gate groups compare trees (`git diff "$BASE" HEAD` or `"$BASE"..HEAD`) and never walk commits. A tolerated merge's other parent can bring foreign commits into a walk, and `--first-parent` from such a merge follows main's line, not csrm's.
- **Baselines.** 17.2-15's final gate supplies the base's figures:
  - web;
  - Strapi tests: passed, failed, skipped;
  - Playwright: passed, failed, flaky, skipped, did not run;
  - the route bytes, including the editor and the participant and history routes.

  The pilot appends them under the marker, and VALIDATION and form 9 cite them.
- **Refused:**
  - a base before 17.2's close: every 17.2-dependent finding would still be open, and 17.2's own files would fall inside Phase 18's diffs;
  - a base derived from `git log` (form 5);
  - the strict check while the operator keeps merging through GitHub PRs: it fails closed on every no-op merge and needs a ruling each time.

### The gate, recommended (decision 2; F-B6)

- **`18-gate-static.sh`** follows `17.2-gate-static.sh`. It is written in the revision and committed before the base with the empty allow-list. Its groups, in order:
  - `node`, `base`, `segments` (form 5);
  - `records`, `amendments` (form 11), and the residual-risk line in `docs/security/phase-08-residual-risks.md` that 18-01 adds;
  - `glossary` (the three entries), `direction` (X-53 to X-61, `Apply paste`), `coverage` (`COVERAGE.md`);
  - `freeze` (exactly `csrm-risk` and `csrm-saved-view` schemas since the base), `generated-types` (only `contentTypes.d.ts`, none uncommitted), `catalogue` (`cmp` of both copies), `migrations` (none);
  - `keycloak-paths`, `keycloak-flags`, `development-identity`;
  - `dependencies`: the root, workspace and package manifests unchanged. `apps/csrm/package.json` and `pnpm-lock.yaml` are unchanged unless `18-05-SUMMARY.md` holds `SPIKE_DECISION=virtualise`. In that case the manifest's diff is exactly the one added `"@tanstack/react-virtual": "3.14.13",` line, and the lockfile's change names only `@tanstack/react-virtual` and `@tanstack/virtual-core`;
  - `route-budgets` (`PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` as at the base; `KEY_ROUTES` gains only the Risks and import entries), `contract-pins` (129 and both digests);
  - `closed-deltas` (19.1's, 17's, 17.1's and 17.2's deltas and their fixtures as at the base; Phase 18's delta at note 18 with its fixture), `before-images`;
  - `lms-fixed-inputs` (every `fixed` and `token` input, the manifest and the exceptions unchanged), `owned-tests` (exactly `lms-transport-identity.unit.test.ts`, plus `iam-scim-boundary.unit.test.ts` only with decision 6 (a)), `lms-count-scope` (form 8, exactly +0 and +10: 133 and 171);
  - `iam-paths`, `protected-paths` (17.2's list, plus `apps/csrm/e2e/showcase` with decision 19 (a)), `showcase`, `pinned-specs` (`request-pick-up`, `analyst-insights`, `design-system-conformance`);
  - `e2e-helpers` (exactly `assessment-release.ts`, `response-journey.ts`, and the new `risk-table-fixtures.ts` and `clipboard.ts`; `journey-guards.ts` and `strapi-api.ts` unchanged);
  - `boundaries` (no `loading.tsx` or `error.tsx` imports a client module outside the guard's list, which is no longer than at the base minus 18-03's three);
  - `allow-list` (empty), `new-css`, `strapi-helper`.
- **The wrapper** is 18-19 Task 3's `<automated>`, which is 17.2-15 Task 3's wrapper with Phase 18's paths. It runs in the background with `EXIT=0`, in this order:
  - forms 1, 3 and 5;
  - the integrity check of the script and the list against the base;
  - `bash -c` of the script;
  - `api:check` (form 16), then typecheck, `check-semantic-styles`, lint and the web suite;
  - the full Strapi suite;
  - form 12's full run, with `risk-table-performance.spec.ts` at 150 risks included;
  - form 14's last list;
  - form 4.
- **The tail.** The `;` goes: `… && { git update-index --refresh -- apps/csrm/src/lib/api/generated/schema.d.ts >/dev/null || true; } && ST="$(git status --short)" && test -z "$(… form 4 …)"`.
- **Dry runs** in a `git clone --shared` under the scratchpad, as 17.2's were: a simulated correct end state prints `GATE_STATIC_PASSED`, and each defect fails only its own group.

### Decisions for the pilot (iteration 2)

1. **The base and segments (F-B4).**
   - **Recommendation (a):** one segment, recorded after 17.2's close, with form 5's tolerant segments check: a merge after the base passes only when its tree equals a parent that descends from the base. Gate groups are diff-based.
     - Why: the control exists to prove nothing entered the segment unreviewed, and tree equality proves exactly that, verifiably.
     - The operator's PR flow keeps producing such merges (#45 to #47, `8554e884`). Under the strict form, each one fails closed and needs a ruling, and security gains nothing.
   - (b) 17.2's strict form. Every no-op PR merge then stops Phase 18.
   - (c) 18-01's `git log` derivation. Refused (form 5; the literal word reaches git).
2. **The gate (F-B6).**
   - **Recommendation (a):** a frozen `18-gate-static.sh` in 17.2's form, with the groups above and 17.2-15 Task 3's wrapper in 18-19 Task 3, both committed before the base. Why: the inline gate passes on a clean tree alone, and a gate the phase's executors can edit is no gate.
   - (b) Fix `cmd-19-3` in place. Weaker: still mutable during execution.
3. **The revision method and timing.**
   - **Recommendation (a):** revise in place, as 17.1's and 17.2's iteration 2 did.
     - One unit writes the canonical forms above into `18-PLAN-CHECK.md` and writes the gate script.
     - Four sequential chunks then revise the plans along the lane lines. A: 01, 02, 04, 06 to 10. B: 03, 05, 11 to 15 and the UI-SPEC amendments. C: 16 to 19, VALIDATION and the wrapper. D: integrity, CONTEXT, RESEARCH, PATTERNS.
     - No re-slice beyond decision 21.
     - It runs now, during 17.2's execution, with the 17.2-dependent items (listed below) left marked.
     - A fresh read-only lane re-checks the revision after 17.2 closes. It closes those items against 17.2's final code, and only then does the pilot record `PHASE_18_BASE`.
     - Why: most of the work (forms, contract, records, specs) does not depend on 17.2's last plans. The re-check is where 17.2's final code is read anyway.
   - (b) Wait for 17.2's close and revise once. Simpler, but it idles the pilot's planning capacity.
   - (c) Re-plan with `/gsd-plan-phase 18 --ws csrm`. Not recommended: the design holds (F-I1 to F-I5).
4. **Mid-phase Playwright (F-W2).**
   - **Recommendation (a):** form 12 with an empty allow-list. Full background runs at the end of 18-03, 18-05, 18-06, 18-15, 18-16, 18-17 and 18-18: the plans that change shared lists, the editor route, release readiness, the sheet, the specs, the Overview and the participant page and shell. That is about 37 minutes each; the gate requires the list empty.
     - Why: 17.1's and 17.2's mid-phase runs caught budget and 375 px regressions while they were cheap.
   - (b) Only at the end of 18-16, 18-17 and 18-18. Cheaper, and later detection.
5. **Mid-phase Strapi suites (F-W1).**
   - **Recommendation (a):** form 6's targeted lists written into the verifies, with `grading:build` first. Only the gate runs the full suite. Why: a verify should say what it proves, and ruling 5 already set this form for 17.2.
   - (b) Leave the full suites and let executors substitute per ruling 28.
6. **The JSON body limit against iam's pin (F-B13).**
   - **Recommendation (b):** do not pin `jsonLimit`. koa-body's 1 MiB default stands. Record 3 states it, and 18-04's integration test proves the bound: a body over 1,000,000 bytes to `risk_changes` returns 413, and a body just under it parses.
     - Why: the effective control is identical, and csrm's own test makes it explicit and fails if a Strapi upgrade moves the default.
     - iam's assertion ("without changing CSRM limits") stays true, and another workstream's test is not edited mid-phase (the principle behind 17.2's ruling 3).
   - (a) Pin `'1mb'` as the Orchestrator Confirmation (18-CONTEXT :534) says, and change iam's :81 literal with disclosure in record 3's Affected Workstreams. This has precedent (17.1-17 re-pinned iam's digest pin under disclosure) and is acceptable if the pilot prefers the configured value.
   - (c) A per-route limit for `risk_changes`. It adds a second parser path.
7. **The override reasons in 17.2's participant field set (F-B12).**
   - **Recommendation (a):** the reasons join the inherent and residual rating targets' `covers`, under field set 2 and decision scope 2, with versions 1 and 2 both computable. This goes through a sixth amendment, to `phase-17.2-contest-points.md`, and adds F-W9's review scope v2 in the same change.
     - Why: a decider must see why a rating departs from the matrix (ISO/IEC 27005 risk communication), and D-22 publishes the reason.
     - A stored v1 decision or point must keep comparing under its own version (17.1 D-37).
   - (b) Keep the reasons analyst-only. Contradicts D-22.
   - (c) Make each reason its own contest target. Adds targets nobody asked for.
8. **BE1-04, off-contract history values (F-B15).**
   - **Recommendation (c):** both.
     - Strapi serves only closed values: an off-contract stored `kind` or `sourceKind` maps to a closed fallback, logged, so the read never fails.
     - The web parses each row tolerantly, and an unrecognised row reads "Change recorded".
     - This lands in 18-07 with the `table` and `import` sources, and the labels land in 18-15.
     - Why: the pilot ruled audit rows are never hidden. A strict contract plus a per-row fallback shows every row, and says when one is unrecognised.
   - (a) Server only.
   - (b) Web only.
9. **BE1-08, the Security Analyst Agent's edits.**
   - **Recommendation (a):** a new closed `sourceKind` value for the agent, recorded at write time. It goes through the Phase 16 amendment, in 18-01 and 18-07, and the web label goes with decision 8's.
     - Why: telling automated edits from people's is a core audit-trail property for a second line. Audit facts are fixed when written, since an identity's role can change later.
     - Phase 18 already reopens this vocabulary under G-6, so a later phase would reopen it a second time.
   - (b) Derive it at read time from the actor. Rewrites history by inference.
   - (c) Re-defer to Phase 22's role review, with a ruling.
10. **BE1-01's display.**
    - **Recommendation (a):** into 18-15's history group: an `entryBase` `values` comparison for `created` rows, test-first. Why: the values are already recorded for audit, and 18-15 rebuilds the sheet that shows them.
    - (b) Re-defer to the operator's backlog.
11. **What the review log names when a bulk save or import withdraws a review (F-B14).**
    - **Recommendation (b):** two closed kinds, `table-saved` and `import-committed`, added to `REVIEW_EDIT_RISK_KINDS`. The descriptor names the first changed risk with that kind. This goes through a seventh amendment, to `phase-17.1-review-and-peer-approval.md` ("The reviewLog envelope v1"), with the server and web parsers.
      - Why: an attestation log that says "RSK-x fields" for a 40-row import misdescribes what withdrew the review, and G-4 asks for the truthful record. The envelope's shape is unchanged.
    - (a) The as-built precedent: the first changed risk with `fields` or `created` ("a batch names its first Risk"). No contract or parser change, but a less truthful log.
12. **Phase 12's Tab focus scroll.**
    - **Recommendation (a):** into 18-03: a top scroll margin on DataTable and DataGrid regions equal to the application header, with a focus check at 1024 in 18-05's spec.
      - Why: 18-03 owns the DataTable for every list and 18-05 creates the tallest region. The premium bar should not leave the header row hidden, even when WCAG 2.4.11 is met.
    - (b) Re-defer to the operator's backlog as AA-compliant.
13. **Phase 11's `Not provided` and D-36 exceptions.**
    - **Recommendation (a):** re-defer to Phase 20 (20-10, the register's control filter), with the reason recorded in 18-CONTEXT's carried section. Why: they are cross-assessment report rows, and Phase 18's table is per assessment.
    - (b) Phase 18 builds a cross-assessment list it does not otherwise need.
14. **17.2 ruling 26's boundaries (F-B17).**
    - **Recommendation (a):** 18-03 fixes `review/assigned`, `review/requests` and `review/questionnaires` in ruling 22's form, and removes them from the exception list. 18-05 and 18-19 render their skeletons from server modules, and the guard's scan covers `src/components/`.
      - Why: ruling 26 assigns them to the phase that next owns each route, and 18-03 grows exactly those routes.
    - (b) Leave them, recording the growth.
15. **The risk table at 375 (F-B18).**
    - **Recommendation (a):** the desktop project, with in-test 375 describes; `playwright.config.ts` stays unchanged. Why: it keeps lms's fixed input frozen, with evidence at both widths and no change outside csrm's ownership.
    - (b) Add it to the mobile `testMatch` with an lms exception. Refused under 17.1's ruling 37.
    - (c) No 375 coverage. Fails "all pages must work at mobile".
16. **The participant page's grid (F-B20).**
    - **Recommendation (a):** keep the page's 300,000 budget. `ParticipantRiskTable` loads through `next/dynamic` behind a `Show as table` control, and the cards stay the first view. This needs an 18-UI-SPEC amendment.
      - Why: the participant's first-line task is to read and respond, and the cards are the approved primary surface. The grid is a convenience whose cost belongs on demand.
      - The route has about 3.4 KB of headroom.
    - (b) Render it from 768 px as the UI-SPEC says, with a D-24 override. Refused: overrides are for inherent costs.
    - (c) Leave it out of Phase 18.
17. **The Risks route's budget and the spike's exception (F-B20, F-W15).**
    - **Recommendation (a):** the default 300,000, measured from 18-05, with no override. A breach means a D-24 triage that fixes the cause (ruling 22) or splits the route, with a re-slice as the escalation. Separately, 18-17 records the Overview's new figure, and the pilot sets its tighter line.
      - Why: D-04 decides on measurement, and the gate freezes the overrides.
      - The spike's `exception` option stays only for criteria other than the budget (with its reason).
    - (b) An override by 1.5 × the median (18-05 :197). It needs the gate weakened.
18. **Links into risks after the split (F-B23).**
    - **Recommendation (a):** one `riskSheetHref` helper replaces every producer, and the Overview redirects the old `?risks=` addresses.
      - Why: one destination per risk (the sheet) avoids two sources of truth for per-risk acts.
      - The redirect keeps notifications and bookmarks working, which matters for audit trails that cite links.
    - (b) Keep a collapsed card list on the Overview for deep links.
19. **The showcase spec 18-17 breaks (F-B24).**
    - **Recommendation (a):** leave `showcase/02-assessment.spec.ts` frozen and disclose the breakage to the demo workstream in record 3's Affected Workstreams. Why: the showcase is demo's, and disclosure keeps ownership clean (Three Lines).
    - (b) Update it in 18-16 and release the freeze for that file.
    - (c) Ignore it.
20. **The Requests queue's `Assigned to` default (F-W18).**
    - **Recommendation (a):** checked by default on Requests (today's state), absent on Assigned to me, with UI-SPEC §5.4 amended.
      - Why: hiding a column the triage queue relies on is a regression in a second-line oversight view. The chooser adds choice; it does not take away.
    - (b) Unchecked, as UI-SPEC §5.4 says.
21. **18-15's scope after the card extraction (F-B19, F-W20).**
    - **Recommendation (a):** keep one plan. The card extraction becomes its first task (four tasks, with a scope note as 18-12 has), and each task has its own verify.
      - Why: splitting renumbers 18-16 to 18-19 and every cross-reference, wave and gate group that names them.
      - The extraction's risk is managed by its own verify, which proves every surface in the sheet.
    - (b) Split into two plans and renumber.

### Findings that depend on 17.2's final code (re-check at 17.2's close)

The re-check lane (decision 3) reads these at 17.2's final commit, before the base is recorded:

1. **17.2-12's first step (ruling 26).** `[documentId]/loading.tsx` (:21) and `review/assessments/loading.tsx` (:22) are off the guard's list, and `AssessmentEditorSkeleton` lives in a server module (F-B21's precondition).
2. **The guard's final exception list.** Which of 18-03's three remain (F-B17).
3. **The editor's final bytes** after 17.2-12 and 17.2-13, and WL-04's fate: the editor's line and headroom in forms 14 and 15 (F-B20).
4. **The final bytes of `/app/assessments/{documentId}` and `/app/requests/{documentId}`**, and 17.2-14's `/app/assessments/{documentId}/history` entry and actor in `KEY_ROUTES` (form 14; F-B20, decision 16).
5. **`ContestMarker`, `RaiseContestPoint` and the card's `Contest` control:** where they render in `riskCard`, and their final props. The extracted card must carry them (F-B19), the links must reach them (F-B23), and 18-12's `Contest points` column and 18-08's export column need a per-risk count source (F-W8).
6. **17.2-14's analyst `review/assessments/[documentId]/history/` route:** that it sits outside `(record)`, with a server-module `loading.tsx`.
7. **`contest-points.spec.ts` and the journey's third slice** (17.2-15): their per-risk steps on the Overview, whether they are mobile-matched, and whether they import `response-journey.ts`. These are 18-16's targets (F-B24, F-W12).
8. **The participant page as 17.2-11 to 17.2-13 leave it:** `released-assessment.tsx`'s `Show` options and contest markers, before 18-18 adds the grid (decision 16).
9. **17.2's final contract and pins** (expected final, F-I2): `PHASE17_2_CONTRACT_DELTA` and its fixture closed at note 17; lms's 133 and 161; :351's 55; 129 and both digests (F-B7 to F-B9).
10. **17.2's snapshot seams unchanged:** `snapshot-comparison.ts`, `contest-snapshot.ts`, `contest-targets.ts` and their tests (F-B12).
11. **The submission readiness key order and the web readiness parser** after 17.2-13 (F-W6).
12. **17.2's final `17.2-gate-static.sh`, wrapper and allow-list:** the source of Phase 18's script (decision 2).
13. **How the pilot resolves 17.2's own `segments` failure on `8554e884`.** Phase 18's form 5 should match it ("For the pilot", item 1).
14. **The baselines** from 17.2-15's gate, for form 9 and the base.

### For the pilot to carry (no Phase 18 ruling)

1. **Urgent, for 17.2.** The no-op merge `8554e884` (PR #47; its tree equals `dd722938`'s) sits after `PHASE_17_2_BASE`.
   - **What fails.** 17.2's strict `segments` check (`17.2-gate-static.sh` :12; the verifies of 17.2-11 to 17.2-15) now fails closed at HEAD. The executor's next verify in 17.2-11 will stop on it.
   - **What the worker suggests.** A ruling in the form of rulings 25, 27 and 28: at run time, the executor substitutes the tolerant check of form 5 above for 17.2's strict `test -z "$MR"`, in 17.2's remaining verifies and in a copy of the gate script run by the wrapper.
     - It proves with a diff that only that check changed, and records the diff in the summary.
     - The frozen script itself stays untouched.
   - **Evidence.** Read-only dry run: the tolerant check prints `SEGMENTS_OK` from `cd9362e4` and refuses `3c544605`.
2. **For the operator.** The lms fixed inputs drift at HEAD with no current exception (F-I9). tw-animate-css stays with the operator (17.2's ruling 11).
3. **For lms, iam and demo after Phase 18:**
   - lms: the served pin's new value, 171, with settings unchanged at 133 (F-B8);
   - iam: decision 6's outcome;
   - demo: the showcase spec (decision 19).
4. **For Phase 20's check.** 20-10 :132 attributes `saved-views.ts` to 18-04; it is 18-10's (F-I5).

Status: iteration 2 complete. 24 blockers, 23 warnings and 9 info, all in plan, UI-SPEC, VALIDATION or planned record text. Decisions 1 to 21 await the pilot's ruling. The plans are not revised. Once the pilot rules, the revision runs (decision 3), a fresh lane re-checks it at 17.2's close, and the pilot records `PHASE_18_BASE` and the base's baselines before `/gsd-execute-phase 18 --ws csrm`.

### The pilot's rulings on iteration 2 (2026-11-17)

The pilot reviewed the merged findings, the worker's eighteen re-checks and the lane reports, and rules on the 21 decisions as follows. Every finding F-B1 to F-B24 and F-W1 to F-W23 is to be closed in plan text by the revision. F-I5 (20-10's attribution of `saved-views.ts`) is carried to Phase 20's fresh plan check. F-I9 (lms fixed-input drift) is carried to the operator's milestone report.

1. **The base and segments: (a).** One segment, recorded by the pilot after 17.2's close, with form 5's tolerant segments check: a merge after the base passes only when one of its parents descends from the base and the merge's tree equals that parent's. This is the same check as 17.2's ruling 29, which applied it to `8554e884` at run time.
2. **The gate: (a).** A frozen `18-gate-static.sh` in 17.2's form, with the groups under "The gate, recommended", and 17.2-15 Task 3's wrapper adapted as 18-19 Task 3's `<automated>`. Both are committed before the base, with the empty allow-list. 18-19's `;` tail goes.
3. **The revision: (a), revise in place now, in four sequential chunks, with no re-slice beyond decision 21.**
   - **Where it is written while 17.2 executes:** in a detached worktree of the working branch under the pilot's scratchpad. The revision commits nothing there. 17.2's executors require a clean tree in the main checkout, so no revision file may appear there until the pilot copies it.
   - The revision touches only `.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/`. The pilot copies that directory's changed and new files into the working branch at a quiet boundary and commits them by explicit path.
   - **After 17.2 closes,** one fresh read-only lane re-checks the revised text against 17.2's final code, closing the 14 items under "Findings that depend on 17.2's final code". Only then does the pilot record `PHASE_18_BASE`.
4. **Mid-phase Playwright: (a).** Form 12, with an empty `18-playwright-allow-list.json`. Full background runs at the end of 18-03, 18-05, 18-06, 18-15, 18-16, 18-17 and 18-18. The gate requires the list to be empty.
5. **Mid-phase Strapi: (a).** Form 6's targeted lists are written into each verify, with `grading:build` first. Only the gate runs the full suite.
6. **The JSON body limit: (b).** Don't pin `jsonLimit`. koa-body's 1 MiB default stands. Record 3 states it, and 18-04's integration test proves the bound both ways: over 1,000,000 bytes to `risk_changes` returns 413, and a body just under it parses.
   - **Why:** the effective control is identical, and csrm's own test makes it explicit and fails if an upgrade moves the default.
   - iam's assertion ("without changing CSRM limits") stays true, and no other workstream's test is edited.
   - 18-CONTEXT's Orchestrator Confirmation of `'1mb'` is superseded by this ruling and annotated as such.
7. **The override reasons in 17.2's participant field set: (a).**
   - The reasons join the inherent and residual rating targets' `covers` under field set 2 and decision scope 2, and versions 1 and 2 both stay computable.
   - This goes through a sixth amendment, to `phase-17.2-contest-points.md`, with F-W9's review scope v2 in the same change.
   - A stored v1 decision or point keeps comparing under its own version (17.1 D-37). 18-06 proves it test-first.
8. **BE1-04: (c), both.**
   - Strapi serves only closed values: an off-contract stored `kind` or `sourceKind` maps to a closed fallback and is logged, so the read never fails.
   - The web parses each row tolerantly, and an unrecognised row reads "Change recorded". This copy goes in the 18-UI-SPEC amendment.
   - It lands in 18-07 with the `table` and `import` sources (spec, server and web parser together), and the labels land in 18-15. No audit row is ever hidden.
9. **BE1-08: (a).** A new closed `sourceKind` value for the Security Analyst Agent, recorded at write time, through the Phase 16 amendment (18-01) and 18-07. Its web label goes with decision 8's. Audit facts are fixed when written, never inferred later.
10. **BE1-01's display: (a).** It goes into 18-15's history group: the `created` rows' starting values shown as an `entryBase` comparison, test-first.
11. **The review log after a bulk save or import: (b).**
    - Two closed kinds, `table-saved` and `import-committed`, join `REVIEW_EDIT_RISK_KINDS`, through a seventh amendment to `phase-17.1-review-and-peer-approval.md`, with the server and web parsers.
    - The descriptor names the first changed risk with that kind, and the envelope's shape is unchanged.
    - **Why:** an attestation log must say truthfully what withdrew the review.
12. **Phase 12's Tab focus scroll: (a).** It goes into 18-03: a top scroll margin on DataTable and DataGrid regions equal to the application header, with a focus check at 1024 in 18-05's spec.
13. **Phase 11's `Not provided` and D-36 exceptions: (a).** Re-deferred to Phase 20 (20-10), with the reason recorded in 18-CONTEXT's carried section. The pilot carries it to Phase 20's fresh plan check.
14. **17.2 ruling 26's boundaries: (a).** 18-03 fixes `review/assigned`, `review/requests` and `review/questionnaires` in ruling 22's form and removes them from the exception list. 18-05 and 18-19 render their skeletons from server modules, and the guard's scan also covers `src/components/`. The final list is re-checked at 17.2's close.
15. **The risk table at 375: (a).** It runs in the desktop project, with in-test 375 describes. `playwright.config.ts` stays unchanged.
16. **The participant page's grid: (a).** The page keeps its 300,000 budget.
    - `ParticipantRiskTable` loads through `next/dynamic` behind a `Show as table` control, and the cards stay the first view.
    - The 18-UI-SPEC amendment carries the control's copy and states in the design direction's terms. The pilot approves that amendment at the re-check.
17. **The Risks route's budget: (a).** The default 300,000, measured from 18-05, with no override.
    - A breach means a D-24 triage that fixes the cause (ruling 22) or splits the route, with a re-slice as the escalation.
    - 18-17 records the Overview's new figure, and the pilot then sets its tighter line.
    - The spike's `exception` option stays only for criteria other than the budget, with its reason.
18. **Links into risks: (a).**
    - One `riskSheetHref` helper replaces every producer, and a test proves no `#risk-` producer remains outside the sheet.
    - The Overview redirects the old `?risks=awaiting` and `?risks=withdrawn` addresses to the Risks filter.
19. **The showcase spec: (a).** `showcase/02-assessment.spec.ts` stays frozen. Its breakage is disclosed to the demo workstream in record 3's Affected Workstreams, and the pilot carries it to the operator's report.
20. **The Requests queue's `Assigned to` default: (a).** Checked by default on Requests (today's state) and absent on Assigned to me, with UI-SPEC §5.4 amended.
21. **18-15's scope: (a).** One plan. The card extraction becomes its first task (four tasks, with a scope note), and each task has its own verify, which proves every per-risk surface in the sheet.

**Every new user-facing string** the revision introduces (decisions 8, 9, 11, 16 and 20, F-W13's title) goes into one dated 18-UI-SPEC pilot amendment, in the design direction's voice, and the pilot approves it at the re-check before the base. No plan may ship copy outside an approved UI-SPEC.

### Canonical forms (18)

Every chunk of the revision copies these byte for byte. They adapt 17.2's forms 1 to 16 (17.2-PLAN-CHECK :275 to :406). Forms 1, 3, 4 and 16 are 17.2's, byte for byte. Forms 2, 6, 10, 12 and 15 change only the phase's own name, paths and figures. Forms 5, 7, 8, 11 and 14 are written for Phase 18. Every command below passed `/bin/bash -n` (bash 3.2.57); the copies are in `probe/forms/`. Where a decision is still open, the form carries the recommended option, and the revision drops the parts the pilot refuses.

1. **The verify preamble** (17.2 form 1; F-B1). Every `<automated>` command opens with it, 18-01's included:
   `node -e "const [major, minor] = process.versions.node.split('.').map(Number); if (major !== 24 || minor < 19) process.exit(1)" && pnpm --version >/dev/null && …`

2. **The hard rules** (17.2 form 2; F-B1). Each plan's `## Hard rules (every Phase 18 plan)` opens with these five bullets, then keeps its own plan-specific bullets (forms 7, 8, 10 and 15 where they apply). They replace every "Git Bash" instruction, `netstat` check and "the three operator items" in the plans:
   - Run every command from the repository root in a POSIX shell (Git Bash on Windows; bash 3.2 with BSD tools on macOS), after `source "$S/node24.sh"` (POST-DEMO-BRIEF §4: it puts a Node `>=24.19 <25` and its pnpm first on `PATH`). Run each task's automated verify command under bash, byte for byte (Phase 17's ruling 19, which binds every Phase 18 executor as it bound 17.1's and 17.2's: 17.1-PLAN-CHECK decision 13; 17.2-PLAN-CHECK ruling 12): write it with the Write tool to a file in `$S` and run `bash "$S/<file>"`, because the Bash tool runs the login shell, which on macOS is zsh (no word splitting of `$VAR`, `==` refused in `test`, `grep` a wrapper function). Each `<verify>` command checks Node 24.19+ (major 24) and pnpm in its fresh shell. Commands use no bash-4-only syntax (`declare -A`, `mapfile`, `${v,,}`, `|&`, globstar), no GNU-only flag (`sed -i` without a suffix, `grep -P`, `find -printf`, `stat -c`, `date -d`, `head -n -N`, `timeout`) and no Windows-only path or tool, and never compare `wc -l` output as a string (BSD pads it); `.planning/workstreams/csrm/prompts/phase-executor-rules.md` "Shell" holds the full rule.
   - Never combine `grep -F` with `-i` (grep 3.0 crashes on the pair), and never write a check as `! grep`: write `test -z "$(grep …)"`, after a `test -f` or `test -d` on the path it reads. Capture every git output a check tests into a variable first, so a failing git ends the `&&` chain. Never end an `&&` chain with `;` before a later check: the command's exit would then be the last check's alone.
   - **Long commands.** A verify that runs the Strapi suite (`pnpm --dir apps/backend test`, about 52 minutes), any Strapi test file, any Playwright run (`test:e2e`: 5 to 15 minutes targeted, about 37 in full) or `served-operations:write` runs in the background per `.planning/workstreams/csrm/prompts/phase-executor-rules.md` "Long commands": the whole verify, written to its file in `$S` as the first rule says, runs as `source "$S/node24.sh" && bash "$S/<file>" > "$S/<log>" 2>&1; echo "EXIT=$?" >> "$S/<log>"`, and the executor waits in foreground polls of at most 9 minutes. The task commits first, so the run checks the committed tree, and the verify passes only on its recorded exit, the log's last line `EXIT=0`. The Strapi suite and Playwright never run at the same time.
   - Strapi tests, `served-operations:write` and Playwright need the orchestrator's dev servers stopped: first this portable probe prints nothing and exits 0 (it prints `LISTENING <port>` and exits 1 while 1337 or 3000 is in use; it replaces the Windows-only listener check, which on macOS prints only an error and so passes vacuously): `node -e 'const net=require("net");const ports=(process.argv[1]||"1337,3000").split(",").map(Number);const hosts=["127.0.0.1","::1"];let pending=ports.length*hosts.length;const busy=new Set();for(const port of ports)for(const host of hosts){const s=net.connect({port,host});let settled=false;const done=(open)=>{if(settled)return;settled=true;if(open)busy.add(port);s.destroy();if(--pending===0&&busy.size){console.log("LISTENING "+[...busy].sort().join(" "));process.exitCode=1}};s.setTimeout(2000,()=>done(false));s.once("connect",()=>done(true));s.once("error",()=>done(false))}'`. If something listens, stop and report it; never kill it. The executor never starts, stops or restarts them. A Playwright run leaves the tree clean by design (G-6, Phase 8 D-12): a changed file is a harness defect to record, never revert or stage.
   - Keycloak stays off and its four flags never change; never read or edit a `.env` file. Stage explicit paths only; never `git add -A` or `git add .`; never stage `.env*`, `example-risk-assessment-questions/`, `apps/backend/.tmp/`, `.planning/workstreams/csrm/debug/` or `.planning/workstreams/csrm/.verification-ledger.json`, and stage `apps/backend/types/generated/*.d.ts` only as form 10 says. After each commit `git status --short` shows nothing but ` M .planning/workstreams/csrm/.verification-ledger.json` (never staged), `?? example-risk-assessment-questions/` and, on a host with `core.autocrlf=true`, a line-ending-only ` M` of a generated types file (never staged); every check of it uses the clean-tree filter (form 4). No new dependency, except `@tanstack/react-virtual` 3.14.13 if and only if 18-05's checkpoint records `virtualise`.

3. **The portable listener probe** (17.2 form 3): the `node -e` probe in the fourth hard rule. Every verify that runs a Strapi test file, `served-operations:write` or Playwright runs it right after the preamble, and so does the gate wrapper.

4. **The clean-tree filter** (17.2 form 4; F-B3). The one form of every clean-tree check:
   `ST="$(git status --short)" && test -z "$(printf '%s\n' "$ST" | grep -v -E '^( M apps/backend/types/generated/(components|contentTypes)\.d\.ts|\?\? example-risk-assessment-questions/| M \.planning/workstreams/csrm/\.verification-ledger\.json)$')"`
   It tolerates the generated types only as a line-ending artefact, so 18-04 also proves, after the commit that carries them, that they are committed: `git update-index -q --refresh && git diff --quiet -- apps/backend/types/generated/` (form 10). Every plan's hard rules name the allowed items in place of "the three operator items", and 18-19's checks take this form.

5. **The base read: one segment, tolerant of no-op merges** (decision 1; F-B4). Wave 1 (18-01, 18-02) reads the plan check:
   `BASE=$(grep -oE '^PHASE_18_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1) && test -n "$BASE" && git cat-file -e "$BASE^{commit}" && git merge-base --is-ancestor 48fd2a42aee28f495b83cc0bcb71da6086beff27 "$BASE" && git cat-file -e "$BASE:.planning/workstreams/csrm/phases/17.2-contest-points-and-rework-rounds/17.2-15-SUMMARY.md" && git merge-base --is-ancestor "$BASE" HEAD && MR="$(git rev-list --merges "$BASE"..HEAD)" && ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P" && git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )`
   18-03 to 18-19, the gate script and its wrapper read it from the summary:
   `BASE=$(grep -oE '^PHASE_18_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-01-SUMMARY.md | cut -d= -f2 | head -n 1) && test -n "$BASE" && git cat-file -e "$BASE^{commit}" && git merge-base --is-ancestor 48fd2a42aee28f495b83cc0bcb71da6086beff27 "$BASE" && git cat-file -e "$BASE:.planning/workstreams/csrm/phases/17.2-contest-points-and-rework-rounds/17.2-15-SUMMARY.md" && git merge-base --is-ancestor "$BASE" HEAD && MR="$(git rev-list --merges "$BASE"..HEAD)" && ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P" && git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )`
   - Every later command uses `"$BASE"`. None passes the word `PHASE_18_BASE` to git, none derives the base from `git log` (18-01 :142 goes), and no plan reads a base from a summary its own wave has not written. Until the pilot records the line, the read finds no sha, so every check fails closed at `test -n`.
   - The checks from `git merge-base --is-ancestor "$BASE" HEAD` on are the `segments` check. With decision 1 (b), its tail is 17.2's strict `MR="$(git rev-list --merges "$BASE"..HEAD)" && test -z "$MR"` instead.
   - Gate groups and plan checks compare trees from `"$BASE"`, never walk commits.

6. **The long-command pattern** (17.2 form 6; F-B2, F-B11, decision 5).
   - No verify runs the full Strapi suite, `served-operations:write`, any Playwright run or any Strapi test file in the foreground. The whole verify is the third hard rule's background run, and the task's `<fails_when>` opens with "the background run's recorded exit (the log's last line) is not `EXIT=0`", then names its own causes. The task commits before the run (X6, form 8). The summary records the log's counts and duration.
   - A `served-operations:write` in a task's action runs the same way, with its own log ending `EXIT=0`, after form 3's probe and before the commit that carries the inventory.
   - **The targeted Strapi run.** Where a verify ran the whole Strapi suite mid-phase (`04-3`, `06-3`, `07-3`, `08-3`, `09-3`, `10-3`), it runs instead the backend test files its change set reaches, in this one form:
     `pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && (cd apps/backend && node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/<file>.test.js …)`
     - 18-02: `risk-scale-derivation.unit`, `risk-changes-body.unit`, `risk-table-view.unit`, `risk-value-convert.unit`, `spreadsheet-headers-values.unit`.
     - 18-04: `risk-table-schema.integration`, `conflict-reasons.unit`, `participant-read.integration`, `contract-catalogue.integration` (and `iam-scim-boundary.unit` only with decision 6 (a)).
     - 18-06: `risk-scale-rules.integration`, `decision-fingerprint.unit`, `assessment-workflow.integration`, `contest-targets.unit`, `snapshot-comparison.unit`, `acceptance-readiness.unit`, `participant-read.integration`, `contract-catalogue.integration`.
     - 18-07: `risk-changes.integration`, `risk-history-changes.unit`, `served-operations.integration`, `authorization-matrix.integration`, `contract-catalogue.integration`, `lms-transport-identity.unit`, `lms-transport-contract.unit`.
     - 18-08: `risk-import.unit`, `risk-table-export.unit`, `spreadsheet-reading.unit`, `spreadsheet-headers-values.unit`, `export-vocabulary.unit`.
     - 18-09: `risk-import.integration`, `risk-table-export.integration`, `served-operations.integration`, `authorization-matrix.integration`, `contract-catalogue.integration`, `lms-transport-identity.unit`, `lms-transport-contract.unit`.
     - 18-10: `saved-views.integration`, `served-operations.integration`, `authorization-matrix.integration`, `contract-catalogue.integration`, `lms-transport-identity.unit`, `lms-transport-contract.unit`.
     - `grading:build` comes first in every targeted backend compile, VALIDATION's quick run included. Only 18-19's gate runs the full Strapi suite.

7. **The contract-delta pattern** (17.2 form 7 for `PHASE18_CONTRACT_DELTA`; F-B7). In `apps/backend/tests/contract-catalogue.integration.test.ts`, beside and in the form of `PHASE17_2_CONTRACT_DELTA` (:3425):
   - **The delta.** `PHASE18_CONTRACT_DELTA` (`as const`) holds the closed lists of what Phase 18 adds: `paths`, `schemas`, `parameters`, `responses`, `functionIds`, `functionApiIds`, `roleGrants` (`{ "role.security_analyst": [...] }`; Phase 18 grants nothing to `role.requestor` or the agent), `designNoteIndex: 18` and `designNotePrefix: "Phase 18 "`.
   - **Who writes it.** 18-04 creates it, in the commit that first changes `docs/references/specification.json`, with its own keys (`RiskCellReason`, `RiskCellConflict`, `RiskChangesConflictErrorResponse`, `RiskChangesInvalidErrorResponse`, `RiskTableMode`), `phase18DeltaMissing`, the fixture and both strips, and runs `contract-catalogue.integration.test.js` by file. 18-06, 18-07, 18-09 and 18-10 each extend it with exactly their keys in the same commit as their change. Each lists the test in `files_modified` and its task's `<files>`. 18-11, 18-14 and 18-19 change no contract key and say so.
   - **Presence.** `phase18DeltaMissing(specification, catalogue)` is asserted `[]` as `PHASE18_CONTRACT_DELTA_PRESENT`, right after 17.2's (:4080). Once `functionIds` is non-empty, it also checks `designNotes[18]` starting with `Phase 18 ` and `PHASE18_NOTE_18_IS_LAST`.
   - **The before-image.** `apps/backend/tests/fixtures/phase18-contract-before.json`, in `phase17-2-contract-before.json`'s shape, holds exactly the keys that exist at `PHASE_18_BASE`, that Phase 18 modifies or removes, and that no earlier delta restores or strips whole. The known candidate is `/components/schemas/AssessmentRiskListItem` (18-06's released projection); its `after` sibling is the key before it at the base.
     - These need no entry: the keys `phase17-contract-before.json` restores (`AssessmentWorkflowErrorResponse`, `RiskHistoryEvent`, `AssessmentRiskListResponse`, `AnalystAssessmentDetail` and the rest of its list); the keys `phase17-1-contract-before.json` restores (`RiskMutationRequest`, `/v1/risks/{riskId}`, `/v1/risk_assessments/{assessmentId}/risks`, `AnalystRiskDetail`, the release path, `ReleaseReadinessRiskRequirement`, `/v1/risk_assessments`, `/v1/risk_assessments/export`, `RiskDetail`); `ReleaseReadinessAssessmentRequirement` (`phase17-2-contract-before.json`); and the schemas Phase 17, 17.1 or 19.1 strip whole (among them the participant read's schemas and `AcceptanceReadinessOutstandingItem`).
     - Each `before` is copied from `git show "$BASE":<file>` by a one-off script under `$S`, never by hand, and checked (`BEFORE_DRIFT`, `AFTER_DRIFT`). The summary records the decision for every candidate key.
   - **The strips and their order.** `withoutPhase18Specification(legacy)` and `withoutPhase18Catalogue(preserved)` take 17.2's form. Phase 18's runs innermost:
     - `withoutPhase17Specification(withoutPhase19_1Specification(withoutPhase17_1Specification(withoutPhase17_2Specification(withoutPhase18Specification({ …the lms strip… })))))` (:4174);
     - `withoutPhase17Catalogue(withoutPhase19_1Catalogue(withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(preserved0)))))` (:4231).
   - **Bearer.** Each operation of the delta's paths is asserted to carry `security: [{ idamboxKeycloakBearer: [] }]` (`PHASE18_USER_BEARER_${method}_${key}`), and its operationId goes into `phase18Operations`, which `servedHuman` (:4191 to :4193) leaves out as it does 19.1's, 17's, 17.1's and 17.2's.
   - **The design-note pins.** 18-07 adds note 18 with the first Phase 18 Function and changes eight earlier-phase lines in the same commit, each to read through the 18 strip, with its expected value unchanged:
     - Phase 17's five length pins (:3794, :3843, :3916, :3959, :4014): `withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(catalogue))).designNotes.length`, still 16.
     - `PHASE17_1_CATALOGUE_REMOVAL_NOTES` (:3396): `withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(catalogue))).designNotes` against `catalogue.designNotes.slice(0, PHASE17_1_CONTRACT_DELTA.designNoteIndex)`.
     - `PHASE17_2_NOTE_17_IS_LAST` (:3600): `withoutPhase18Catalogue(catalogue).designNotes.length` against `PHASE17_2_CONTRACT_DELTA.designNoteIndex + 1`.
     - `PHASE17_2_CATALOGUE_REMOVAL_NOTES` (:3607): `withoutPhase17_2Catalogue(withoutPhase18Catalogue(catalogue)).designNotes` against `catalogue.designNotes.slice(0, PHASE17_2_CONTRACT_DELTA.designNoteIndex)`. The `strippedCatalogue` at :3606, which the Functions and FunctionApis checks read, stays as it is.
     - Any other earlier-phase assertion that a Phase 18 addition breaks reads through the 18 strip the same way, and the summary lists it.
   - **Never re-pinned.** `USER_BEARER_OPERATION_COUNT` 129 (:4210) and both digests (`e8435422…` :4221, `e3545476…` :4232) stay byte-identical. `PHASE19_1_CONTRACT_DELTA`, `PHASE17_CONTRACT_DELTA`, `PHASE17_1_CONTRACT_DELTA` and `PHASE17_2_CONTRACT_DELTA`, their fixtures and their strip functions are never edited. The eight pins are the only earlier-phase lines a Phase 18 plan changes. Record 3's `## Affected Workstreams` discloses this (form 11), and the gate proves it.

8. **The lms count-raise pattern** (17.2 form 8 with Phase 18's raises; F-B8).
   - **The pins.** `assert.equal(settings, 133);` (:187) counts the `strategies: ["idambox-keycloak"]` literals in the 20 route files lms's `02-07-PLAN.md` lists; Phase 18 edits none of them. The non-SCIM served count, 161 (:192), is read from `docs/references/served-operations.json`. The unbound check (:189 to :191) needs every served human route to name the strategy.
   - **Phase 18's raises.** Each comes in the task that regenerates `served-operations.json`, starts from the value the file holds before that task, and changes no other line:
     - 18-07: settings +0, served +1 (161 → 162), for `saveRiskChanges` in the new `routes/risk-table.ts`.
     - 18-09: settings +0, served +5 (167), for the import preview, commit, template, error report and the export.
     - 18-10: settings +0, served +4 (171), for the four saved-view operations in the new `csrm-saved-view/routes/csrm-saved-view.ts`.
     - Each route names `strategies: ["idambox-keycloak"]`. 18-11, 18-14 and 18-19 regenerate the inventory for web callers only, and each says "settings +0, served +0".
   - **The check.** Each raising task's verify runs both lms transport files by file (form 6), and its acceptance holds this scope check, with `NS` and `NV` the raises since the base (0 and 1 after 18-07; 0 and 6 after 18-09; 0 and 10 after 18-10 and at the gate):
     `BASE=$(grep -oE '^PHASE_18_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-01-SUMMARY.md | cut -d= -f2 | head -n 1) && test -n "$BASE" && git cat-file -e "$BASE^{commit}" && git merge-base --is-ancestor 48fd2a42aee28f495b83cc0bcb71da6086beff27 "$BASE" && git cat-file -e "$BASE:.planning/workstreams/csrm/phases/17.2-contest-points-and-rework-rounds/17.2-15-SUMMARY.md" && git merge-base --is-ancestor "$BASE" HEAD && MR="$(git rev-list --merges "$BASE"..HEAD)" && ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P" && git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done ) && test -f apps/backend/tests/lms-transport-identity.unit.test.ts && D="$(git diff "$BASE"..HEAD -- apps/backend/tests/lms-transport-identity.unit.test.ts)" && test -n "$D" && test -z "$(printf '%s\n' "$D" | tr -d '\r' | grep -E '^[-+]' | grep -v -E '^(\+\+\+|---) ' | grep -v -E '^[-+] {4}assert\.equal\((settings|inventory\.served\.length - inventory\.served\.filter\(route => route\.path\.startsWith\("/scim/"\)\)\.length), [0-9]+\);$')" && OF="$(git show "$BASE":apps/backend/tests/lms-transport-identity.unit.test.ts)" && ( for k in 'assert.equal(settings, ' 'startsWith("/scim/")).length, '; do a=$(printf '%s\n' "$OF" | tr -d '\r' | grep -F -- "$k" | grep -oE '[0-9]+\);$' | tr -d ');'); b=$(tr -d '\r' < apps/backend/tests/lms-transport-identity.unit.test.ts | grep -F -- "$k" | grep -oE '[0-9]+\);$' | tr -d ');'); test -n "$a" && test -n "$b" && test "$b" -ge "$a" || exit 1; done ) && S0=$(printf '%s\n' "$OF" | tr -d '\r' | grep -F -- 'assert.equal(settings, ' | grep -oE '[0-9]+\);$' | tr -d ');') && S1=$(tr -d '\r' < apps/backend/tests/lms-transport-identity.unit.test.ts | grep -F -- 'assert.equal(settings, ' | grep -oE '[0-9]+\);$' | tr -d ');') && V0=$(printf '%s\n' "$OF" | tr -d '\r' | grep -F -- 'startsWith("/scim/")).length, ' | grep -oE '[0-9]+\);$' | tr -d ');') && V1=$(tr -d '\r' < apps/backend/tests/lms-transport-identity.unit.test.ts | grep -F -- 'startsWith("/scim/")).length, ' | grep -oE '[0-9]+\);$' | tr -d ');') && test -n "$S0" && test -n "$S1" && test -n "$V0" && test -n "$V1" && test "$S1" -eq "$((S0 + NS))" && test "$V1" -eq "$((V0 + NV))"`
     The settings line is unchanged in the diff, so the check's line filter passes on the served line alone.
   - **X6's order.** A task that adds a specification path commits that change before any Strapi test runs, and its verify runs on the committed tree: `lms-transport-contract.unit.test.ts` compares the working tree's `Object.keys(paths)` with `git show HEAD:docs/references/specification.json`'s, and that file is never edited.
   - **The human-analyst-only count** (F-B9) moves the same way in the same tasks: `authorization-matrix.integration.test.ts` :351's `55` becomes 56 (18-07), 61 (18-09) and 65 (18-10), each with its sentence in :346 to :350's comment.
   - **Disclosure.** Record 3's `## Affected Workstreams` discloses the raises. Each raising plan's summary records both new values for the pilot to carry to lms, and the gate checks the final scope (133 and 171).

9. **The "Written ahead" header** (17.2 form 9 for Phase 18; F-W11). Each plan's header replaces its "**Written ahead.**" paragraph with this text, then names what the plan relies on, built and from earlier Phase 18 plans. "Stage 3 re-runs the plan check" goes.
   "**Written ahead; checked against HEAD.** Written on 2026-10-01, ahead of Phases 10 to 17.2, and re-checked (18-PLAN-CHECK iteration 2, 2026-11-17) against `48fd2a42`: Phases 13 to 17.1, 19 and 19.1 as built, Phase 17.2 through 17.2-10 with 17.2-11 in progress, and the operator's merges of `origin/csrm` up to the no-op pull-request merge `8554e884`. The items that check marked "re-check at 17.2's close" were re-read at `PHASE_18_BASE`. Baselines at `PHASE_18_BASE`: the pilot's figures recorded with the base under "The base" at the end of `18-PLAN-CHECK.md`. For reference, the last recorded full gate (17.2's base, `3c544605`, 2026-11-16) read web 7,916 passed; Strapi 6,367 tests (6,312 passed, 0 failed, 55 skipped, 51.8 min); Playwright 343 (303 passed, 0 failed, 0 flaky, 40 skipped, 36.8 min); route bytes `/app` 233,054, `/app/requests/{documentId}` 292,893, `/app/risks/{documentId}` 269,608 and the editor 450,052. This plan relies on, at that code:"
   As 17.1's ruling 25 says, the baselines are recorded in the summaries and never compared by a check.

10. **The generated Strapi types** (17.2 form 10; F-B10). Only 18-04 changes content-type schemas: `csrm-risk`'s `inherentRatingOverrideReason` and `residualRatingOverrideReason`, and the new `csrm-saved-view`.
    - It regenerates `apps/backend/types/generated/*.d.ts` with `pnpm --dir apps/backend exec strapi ts:generate-types`, or lets its boot do it.
    - It checks that the diff names only `apps/backend/types/generated/contentTypes.d.ts` and shows exactly the approved change, then commits the file with that change and lists it in `files_modified` and its task's `<files>`.
    - It proves the file committed (form 4's note).
    - Every other plan restores a regeneration and never stages it, and an empty or line-ending-only diff is never staged. No Phase 18 plan says "never stage" of these files any more (18-01 :131 and 18-04 :114 go).
    - The gate's `generated-types` group proves that only `contentTypes.d.ts` changed since the base and that none is left uncommitted.

11. **The approval check** (17.2 form 11 for Phase 18's records and amendments; F-B5). The executor never writes an approval line (17.1's ruling 44).
    - **The three records** (`phase-18-risk-scales-and-rating-override.md`, `phase-18-saved-views.md`, `phase-18-bulk-risk-changes-and-import.md`) each gain `## Affected Workstreams` before `## Approval` (`.planning/PROJECT.md`, "The shared backend").
      - It names csrm, lms, iam and demo and what each reads.
      - It lists the shared files Phase 18 changes: `config/middlewares.ts` (decision 6), `csrm-authorization.ts`, both catalogue copies, the specification, `served-operations.json`, the harness, `authorization-matrix.integration.test.ts`, `contract-catalogue.integration.test.ts` and `lms-transport-identity.unit.test.ts`.
      - It gives lms's raise (settings 133 unchanged, served 161 → 171; form 8), the delta (form 7), and that `USER_BEARER_OPERATION_COUNT` 129 and both digests stay unchanged. It states the iam effect (decision 6) and the demo effect (the showcase spec, decision 19).
      - Its `## Approval` holds "The pilot writes the approval line; the executor never does." and ends with `Status: awaiting the pilot's approval (G-6).`. At 18-01's checkpoint (Task 2) the pilot replaces that line with `Status: **approved by the pilot on YYYY-MM-DD** (G-6). …`.
    - **The amendments.** Each file gets exactly one `## Phase 18 amendment (DATE): {title}` section, appended after its last section. It holds its own `### Affected Workstreams` and ends with `Phase 18 amendment status: awaiting the pilot's approval (G-6).`, which the pilot replaces with `Phase 18 amendment status: **approved by the pilot on YYYY-MM-DD** (G-6). …`:
      - `phase-16-risk-withdrawal-and-history.md`: the `table` and `import` sources with the reserved `batchId` and the writer rule (F-W4); the agent's source value (decision 9); the off-contract read rule (decision 8); the override reasons in change lists; dated `2026-10-01`, with the decisions' parts dated the day the pilot rules.
      - `phase-19-import-tolerance.md` and `phase-19-exports-and-export-log.md`: as 18-01 plans them; `2026-10-01`.
      - `phase-17-participant-read.md`: the reasons in the participant read; `2026-10-01`.
      - `phase-17.1-acceptance-rounds-and-decisions.md`: `ratingsFollowScale` and decision scope v2; `2026-10-01`.
      - With decision 7 (a): `phase-17.2-contest-points.md`, the reasons in the participant field set (field set 2, both versions readable).
      - With decision 11 (b): `phase-17.1-review-and-peer-approval.md`, the two review-edit kinds.
    - **The check.** It reads every line inside its own section (a record's `## Approval` up to the next `## ` heading; an amendment from its `## Phase 18 amendment (` heading up to the next `## ` heading). It strips the bold markers, matches case-insensitively and date-agnostically, and refuses any awaiting line left in that section. 18-01 Task 3 runs it after the pilot writes the lines, 18-04 runs it as its precondition, and the gate runs it:
      - the records: `( for R in docs/contract-gaps/phase-18-risk-scales-and-rating-override.md docs/contract-gaps/phase-18-saved-views.md docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md; do test -f "$R" || exit 1; A=$(grep -n '^## Affected Workstreams' "$R" | head -n 1 | cut -d: -f1); P=$(grep -n '^## Approval' "$R" | head -n 1 | cut -d: -f1); test -n "$A" && test -n "$P" && test "$A" -lt "$P" || exit 1; SEC="$(awk 'index($0,"## Approval")==1{s=1;print;next} s&&index($0,"## ")==1{s=0} s' "$R")"; test -n "$SEC" || exit 1; printf '%s\n' "$SEC" | tr -d '*' | grep -Eiq '^Status: approved by the pilot on [0-9]{4}-[0-9]{2}-[0-9]{2} [(]G-6[)]' || exit 1; test -z "$(printf '%s\n' "$SEC" | grep -i 'awaiting the pilot')" || exit 1; done )`
      - the amendments (seven with decisions 7 (a) and 11 (b); drop a file the pilot refuses): `( for f in docs/contract-gaps/phase-16-risk-withdrawal-and-history.md docs/contract-gaps/phase-19-import-tolerance.md docs/contract-gaps/phase-19-exports-and-export-log.md docs/contract-gaps/phase-17-participant-read.md docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md docs/contract-gaps/phase-17.1-review-and-peer-approval.md docs/contract-gaps/phase-17.2-contest-points.md; do test -f "$f" || exit 1; test "$(grep -c '^## Phase 18 amendment [(]' "$f")" -eq 1 || exit 1; SEC="$(awk 'index($0,"## Phase 18 amendment (")==1{s=1;print;next} s&&index($0,"## ")==1{s=0} s' "$f")"; test -n "$SEC" || exit 1; printf '%s\n' "$SEC" | head -n 1 | grep -Eq '^## Phase 18 amendment [(][0-9]{4}-[0-9]{2}-[0-9]{2}[)]: ' || exit 1; printf '%s\n' "$SEC" | grep -q '^### Affected Workstreams' || exit 1; printf '%s\n' "$SEC" | tr -d '*' | grep -Eiq '^Phase 18 amendment status: approved by the pilot on [0-9]{4}-[0-9]{2}-[0-9]{2} [(]G-6[)]' || exit 1; test -z "$(printf '%s\n' "$SEC" | grep -i 'awaiting the pilot')" || exit 1; done )`
    - 18-01 Task 1's verify keeps its checks for the awaiting lines before approval, written as form 2's second bullet requires. Task 3 is this check and nothing else: the pilot writes, the executor verifies.

12. **The interim Playwright allow-list** (17.2 form 12; decision 4).
    - **The list.** `.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-playwright-allow-list.json`, in 17.2's shape (`schemaVersion: 1`, `entries: []`, `skippedWhileListed: []`), is committed empty by this revision, before `PHASE_18_BASE`. With F-B18, F-B24 and decision 19, no entry is predicted. The list only shrinks, so it stays empty: any failure in a full run stops the plan that caused it.
    - **The runs.** 18-03, 18-05, 18-06, 18-15, 18-16, 18-17 and 18-18 run the full suite at their end, inside their last task's background verify (form 6), after their own checks and before the clean tree. `BASE` is read by form 5 earlier in the same verify, the dev servers are stopped (form 3), and `T0` is taken right before the run (form 14):
      `R="$(mktemp -d)" && { PLAYWRIGHT_JSON_OUTPUT_FILE="$R/e2e.json" FORCE_COLOR=0 pnpm --dir apps/csrm test:e2e --reporter=list,json; true; } && test -s "$R/e2e.json" && node -e 'const fs=require("fs");const cp=require("child_process");const [lp,rp,base]=process.argv.slice(1);const read=(t)=>JSON.parse(t);const list=read(fs.readFileSync(lp,"utf8"));const rep=read(fs.readFileSync(rp,"utf8"));const key=(p,f,t)=>p+" | "+f+" | "+t.join(" > ");const norm=(f)=>{const s=String(f||"").split(String.fromCharCode(92)).join("/");return s.startsWith("e2e/")?s.slice(4):s};const keys=(l)=>{const s=new Set();for(const e of l.entries||[])for(const p of e.projects||[])s.add(key(p,e.file,e.titlePath));return s};let bad=list.schemaVersion!==1||!Array.isArray(list.entries);if(bad)console.log("ALLOW_LIST_MALFORMED");const allowed=keys(list);const atBase=keys(read(cp.execFileSync("git",["show",base+":"+lp]).toString()));for(const k of allowed)if(!atBase.has(k)){console.log("ALLOW_LIST_GREW "+k);bad=true}const found=new Set();const failed=[];const walk=(s,t)=>{for(const sp of s.specs||[])for(const x of sp.tests||[]){const k=key(x.projectName,norm(sp.file||s.file),t.concat(sp.title));found.add(k);if(x.status==="unexpected")failed.push(k)}for(const c of s.suites||[])walk(c,t.concat(c.title))};for(const s of rep.suites||[])walk(s,[]);for(const k of failed)if(!allowed.has(k)){console.log("NOT_ALLOWED "+k);bad=true}for(const k of allowed)if(!found.has(k)){console.log("ALLOW_LIST_STALE "+k);bad=true}if((rep.errors||[]).length){console.log("RUN_ERRORS "+rep.errors.length);bad=true}const st=rep.stats||{};if(!(st.expected>0)){console.log("NO_TEST_PASSED");bad=true}console.log("E2E expected="+st.expected+" unexpected="+st.unexpected+" flaky="+st.flaky+" skipped="+st.skipped+" allowed="+failed.filter((k)=>allowed.has(k)).length+" listed="+allowed.size);process.exit(bad?1:0)' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-playwright-allow-list.json "$R/e2e.json" "$BASE"`
    - The comparison, not the run's own exit, is the verdict; its output lines (`NOT_ALLOWED`, `ALLOW_LIST_STALE`, `ALLOW_LIST_GREW`, `RUN_ERRORS`, `NO_TEST_PASSED`, `E2E expected=…`) are 17.2's, and the task's `<fails_when>` names them. A plan that makes a listed test pass removes its entry in the same commit; no plan adds one.
    - **The gate.** 18-19's gate requires the list empty:
      `node -e 'const l=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const n=(Array.isArray(l.entries)?l.entries.length:-1)+(Array.isArray(l.skippedWhileListed)?l.skippedWhileListed.length:0);if(l.schemaVersion!==1||n!==0){console.log("ALLOW_LIST_NOT_EMPTY "+n);process.exit(1)}' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-playwright-allow-list.json`

13. **Form 13 (two segments): not used.** Form 5 takes one segment and tolerates only merges that bring nothing. A merge that brings content fails `segments`, and it then needs another re-check and 17.1's form 13 before the next Phase 18 plan runs.

14. **The route measurement** (17.2 form 14 for Phase 18; F-B20, decisions 16 and 17).
    - **The check.** Every full run of form 12 takes `T0="$(node -p 'Date.now()')"` right before the run and, after the comparison, runs this check. It prints one `ROUTE_BYTES` line per route, with `HEADROOM_FAIL` beside a route over its limit or not measured since `T0`. Until 18-05:
      `node -e 'const r=require("./apps/csrm/.tmp/performance/baseline-desktop.json");const t0=Number(process.argv[1]);let bad=0;for(const [route,actor,limit] of [["/app/risks/{documentId}","Security Analyst",295000],["/app/requests/{documentId}","Requestor",300000],["/app","Requestor",300000],["/app/review/assessments/{documentId}","Security Analyst",455000],["/app/assessments/{documentId}","Requestor",300000],["/app/assessments/{documentId}/history","Requestor",300000]]){const x=r.find((e)=>e.route===route&&e.actor===actor);const ok=Boolean(x)&&Date.parse(x.measuredAt)>=t0&&x.deliveredJsBytes<=limit;console.log("ROUTE_BYTES "+route+" as the "+actor+": "+(x?x.deliveredJsBytes:"missing")+(ok?"":" HEADROOM_FAIL"));if(!ok)bad=1}process.exit(bad)' "$T0"`
      From 18-05's run on, the list also holds `["/app/review/assessments/{documentId}/risks","Security Analyst",300000]`, and from 18-19's run on, also `["/app/review/assessments/{documentId}/risks/import","Security Analyst",300000]`. The two longer forms are `probe/forms/f14-b.sh` and `f14-c.sh`.
    - **The figures.** The requests route's 300,000 is ruling 28's. The history route's line and actor are those of 17.2-14's `KEY_ROUTES` entry: re-check at 17.2's close.
    - **The editor and the Overview.** The editor's limit is ruling 30's ceiling, 455,000, not `performance.spec.ts`'s 460,000 override (:79). The override stays as it is: no Phase 18 plan raises it, and the gate proves `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` unchanged. 18-17 removes the cards, so its measurement records the Overview's new figure for the pilot to set a tighter line (decision 17).
    - **The new routes.** The Risks route joins `KEY_ROUTES` at the default 300,000 in 18-05. 18-05 commits the entry alone first (with the `resolve` extension, F-W17), then measures. If the route measures above 300,000, the executor stops for the D-24 triage (decision 17), and no override is written in plan text. The import route joins in 18-19 the same way.
    - **The participant route.** 18-18 measures `/app/assessments/{documentId}` before its page change and stops above 300,000 (decision 16).
    - A `HEADROOM_FAIL` on any route stops the plan.

15. **The plan-specific hard-rule bullets for the web plans** (18-03, 18-05, 18-11 to 18-19, and the web tasks of 18-04 and 18-06). They follow form 2's five bullets where they apply:
    - **The editor's budget** (17.1's ruling 30). The editor (`/app/review/assessments/{documentId}`; the Overview from 18-17) stood at the figure recorded with the base, against the 455,000 ceiling. No Phase 18 plan adds a static import to `assessment-editor.tsx` or `risk-editor.tsx`: the matrix picker, the column chooser and the risk detail sheet load through `next/dynamic`, and the extracted risk card (F-B19) enters the Risks route only inside the sheet. Plans 18-03, 18-15 and 18-17 measure (form 14) and stop above 455,000. No Phase 18 plan raises the 460,000 override.
    - **Shared modules on measured routes.** `components/csrm/data-table.tsx`, `lib/api/refusal-copy.ts` and `components/shell/app-shell.tsx` are on measured routes. The grid's features stay in `components/csrm/data-grid.tsx`; Phase 18's refusal copy goes in `lib/api/risk-table-refusal-copy.ts`; the column chooser loads through `next/dynamic`, and only when `columnChoice` is passed; the skip link adds no client module to the shell.
    - **Loading boundaries** (17.2 rulings 22 and 26; F-B17, F-B21). No `loading.tsx` or `error.tsx` imports a `'use client'` module from `src/features/` or `src/components/`. Each new boundary renders a skeleton from a server module, and `route-boundary-client-imports.test.ts` proves it. 18-03 removes the three list exceptions it inherits.
    - **No animation dependency** (17.2's ruling 11). tw-animate-css is not installed, so no Phase 18 test depends on an animation class (`animate-in`, `fade-in`, `slide-in-*`).
    - **lms's fixed inputs** (17.1's ruling 37; F-B18). `apps/csrm/playwright.config.ts`, `apps/csrm/e2e/design-system-conformance.spec.ts`, `apps/csrm/e2e/helpers/navigation.ts` and every other `fixed` or `token` input of `apps/csrm/e2e/phase2-visual.manifest.json` stay unchanged, and no exception is planned. Phone checks run in the desktop project at 375 × 812 through `page.setViewportSize`.

16. **The web checks after every typecheck** (17.2 form 16) and the `api:check` step.
    - `node scripts/lms/check-semantic-styles.mjs` runs right after every `pnpm --dir apps/csrm typecheck` in a verify, as the gate wrapper runs it.
    - `api:check` takes 17.1's one form: `pnpm --dir apps/csrm api:check && { git update-index --refresh -- apps/csrm/src/lib/api/generated/schema.d.ts >/dev/null || true; } &&`. Here `|| true` hides nothing: `update-index --refresh` exits 1 only when `schema.d.ts` really differs from the index, and form 4's clean-tree check at the end of the same verify then refuses it.

### Form notes after the rulings (worker, 2026-11-17)

The forms above are copied byte for byte from the merged report. The pilot accepted every recommendation, so each form's recommended option stands. Where a form names an option, this is how it resolves:

- **Ruling 1 (a).** Form 5's tolerant `segments` tail stands; 17.2's strict tail is not used. It is the same check as 17.2's ruling 29.
- **Ruling 6 (b).** Phase 18 does not change `apps/backend/config/middlewares.ts`. Form 11's shared-file list drops "`config/middlewares.ts` (decision 6)"; record 3 states instead that koa-body's 1 MiB JSON default is the control, and 18-04's integration test proves it both ways (a body over 1,000,000 bytes to `risk_changes` returns 413; one just under it parses). Form 6's 18-04 list carries no iam file. The gate's `owned-tests` group allows only lms's file, and its `development-identity` group, which holds `config/middlewares.ts` unchanged, proves the ruling.
- **Rulings 7 (a) and 11 (b).** Form 11's amendment loop holds all seven files.
- **Ruling 19 (a).** The showcase stays frozen (the gate's `showcase` group), and record 3's `## Affected Workstreams` disclose its breakage to demo.
- **The 18-UI-SPEC pilot amendments** (the rulings' closing paragraph). They are one section, `## Pilot amendments (2026-11-17, plan check iteration 2)`, at the end of `18-UI-SPEC.md`, ending with `Pilot amendments status: awaiting the pilot's approval at the re-check (G-6).`. The pilot replaces that line with `Pilot amendments status: **approved by the pilot on YYYY-MM-DD** (G-6). …` at the re-check, before the base. The gate's `ui-spec-amendments` group checks it.
- **The gate's groups.** "The gate, recommended" lists them. The script adds three, written below: `ui-spec-amendments`, `residual-risk` (the R-08-37 `SAVEPOINT` line) and `boundaries`.
- **Form 14's history-route line** (`/app/assessments/{documentId}/history`) and its actor come from 17.2-14's `KEY_ROUTES` entry: re-check at 17.2's close.

### The gate script and the allow-list (worker; rulings 2 and 4, F-B6)

- **`18-gate-static.sh`** follows `17.2-gate-static.sh`. It has 73 lines, no carriage return, and passes `/bin/bash -n`. Its 34 groups run in this order:
  - `node`, `base`, `segments` (form 5, with ruling 1's tolerant tail);
  - `records`, `amendments` (form 11: the three records and the seven amendments);
  - `ui-spec-amendments` (one `## Pilot amendments (` section in `18-UI-SPEC.md`, approved, with no awaiting line), `residual-risk` (R-08-37's `SAVEPOINT` line);
  - `glossary` (the three entries), `direction` (X-53 to X-61 and `Apply paste`), `coverage`;
  - `freeze` (exactly the `csrm-risk` and `csrm-saved-view` schemas), `generated-types` (only `contentTypes.d.ts`, none uncommitted), `catalogue`, `migrations`;
  - `keycloak-paths`, `keycloak-flags`, `development-identity` (which holds `config/middlewares.ts` unchanged, and so ruling 6);
  - `dependencies` (no manifest, lockfile or workspace change, unless `18-05-SUMMARY.md` records `SPIKE_DECISION=virtualise`; then exactly the one added `"@tanstack/react-virtual": "3.14.13",` line, and no lockfile package key other than `@tanstack/react-virtual` and `@tanstack/virtual-core`);
  - `route-budgets` (`PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` as at the base), `contract-pins` (129 and both digests);
  - `closed-deltas` (19.1's, 17's, 17.1's and 17.2's deltas and their three fixtures as at the base; Phase 18's delta at note 18 with its fixture), `before-images`;
  - `lms-fixed-inputs`, `owned-tests` (exactly lms's transport identity file), `lms-count-scope` (+0 and +10: 133 and 171);
  - `iam-paths`, `protected-paths`, `showcase`, `pinned-specs`;
  - `e2e-helpers` (exactly `assessment-release.ts`, `clipboard.ts`, `response-journey.ts` and `risk-table-fixtures.ts`);
  - `boundaries` (the guard's known exceptions only shrink since the base, and 18-03's three are gone);
  - `allow-list` (empty), `new-css`, `strapi-helper`.
- **`18-playwright-allow-list.json`** is empty, in 17.2's shape (`schemaVersion: 1`, `entries: []`, `skippedWhileListed: []`), with its description.
- **Dry runs.** They ran in a `git clone --shared` of the repository under the worker's scratchpad (`phase18-check/gate-dry/`), never in the repository or the worktree.
  - **The setup.** The clone sits at `48fd2a42`. Its base commit adds a stand-in `17.2-15-SUMMARY.md`, the script and the list; a marker commit writes `PHASE_18_BASE=` into `18-01-SUMMARY.md`.
  - **The simulated end state** is one commit. It holds:
    - the three records and seven amendments approved;
    - the UI-SPEC section approved, and the `SAVEPOINT` line;
    - the glossary entries and the direction labels, and `COVERAGE.md`;
    - the two schemas and `contentTypes.d.ts`;
    - a `PHASE18_CONTRACT_DELTA` block at note 18, and a fixture holding `AssessmentRiskListItem`'s base value with its `after` sibling `RiskResponse`;
    - lms's served pin at 171;
    - the four helpers;
    - the guard without 18-03's three pairs.

    The script printed `GATE_STATIC_PASSED`. A pnpm shim answered `pnpm --version`, so the run started no package-manager download.
  - **Variations.** A no-op merge after the base (tree equal to the end state, parents `8d660f5f` and the end state, as PR #47) passed. So did the `virtualise` case (`SPIKE_DECISION=virtualise`, the one manifest line, one `@tanstack/react-virtual` lockfile key).
  - **Defect cases.** Each of the 48 defects failed only its own group:
    - no marker; a base before `48fd2a42`; a base without `17.2-15-SUMMARY.md`; a merge that brings content;
    - an awaiting record line; Approval before Affected Workstreams; a missing amendment; an awaiting amendment line; an awaiting UI-SPEC line;
    - no `SAVEPOINT`; a missing glossary entry; a missing direction label; no `COVERAGE.md`;
    - a third schema; `components.d.ts` changed; an uncommitted `contentTypes.d.ts`;
    - the catalogue copies differing; a migration;
    - a keycloak-named file; a Keycloak flag in an `.env*.example`; a `jsonLimit` pin in `config/middlewares.ts`;
    - a dependency without the spike's decision; `virtualise` with another lockfile package; `virtualise` with a second manifest line;
    - the editor override raised; the bearer count re-pinned;
    - 17.2's delta touched; Phase 18's delta absent; 17.1's fixture touched; a drifted before-image; a wrong `after` sibling;
    - `playwright.config.ts` changed; `helpers/navigation.ts` changed;
    - iam's test changed; lms's served pin off by one; lms's settings raised; another line of lms's test changed;
    - a `docker/midpoint` file; an `apps/lms` file;
    - a showcase spec; a pinned spec;
    - `journey-guards.ts` changed; `response-journey.ts` left unchanged;
    - a boundary exception added; one of 18-03's three left;
    - an allow-list entry; a new CSS file; `strapi-api` named in `src`.

    With the end state and the two passing variations, that is 51 cases, all as expected (`gate-dry/defects.log`).
  - **Carriage returns.** A copy with carriage returns added, stripped and run with `bash -c`, still passed.

### Revision (iteration 2): the chunks (2026-11-17)

The revision ran as ruling 3 says, in a detached worktree of the working branch, committing nothing. 17.2's executors were running in the main checkout, and nothing was written there. Four sequential `gsd-planner` chunks ran (`--ws csrm`), one launch per chunk, never two on one file:

| Chunk | Files | Dispositions |
| --- | --- | --- |
| A | 18-01, 18-02, 18-04, 18-06, 18-07, 18-08, 18-09, 18-10 | `18-PLAN-CHECK-iter2-chunk-A.md` |
| B | 18-03, 18-05, 18-11 to 18-15, the 18-UI-SPEC pilot amendments | `18-PLAN-CHECK-iter2-chunk-B.md` |
| C | 18-16 to 18-19, 18-VALIDATION.md (the 18-19 gate wrapper included) | `18-PLAN-CHECK-iter2-chunk-C.md` |
| D | 18-CONTEXT, 18-RESEARCH, 18-PATTERNS; the integrity sweep over all 19 plans; five minimal fixes | `18-PLAN-CHECK-iter2-chunk-D.md` |

- **Interruption.** Chunk C was cut off by the 5-hour usage limit after it had written 18-16 and 18-17. The worker checked both on disk: each passed chunk C's form checker with 0 issues and `verify plan-structure` was valid. Chunk C was then resumed, with its context, to write 18-18, 18-19, VALIDATION and its dispositions.
- **The worker's own edits after chunk D.** VALIDATION's 18-05-01 row gains `zod-client-boundary.test.ts` and the Risks route's zod-guard entry, to match 18-05 Task 1's verify (chunk D's fix 1).
- **The wrapper's static prefix.** This is 18-19 Task 3's `<automated>` from form 1 to `bash -c "$GS"`, without the listener probe. It was extracted from the final plan text and run in the dry-run clone:
  - at the simulated end state it printed `GATE_STATIC_PASSED`;
  - it failed when the working tree's copy of the script was edited, when an edited copy was committed, when the allow-list was edited, and when `COVERAGE.md` was absent at HEAD;
  - it still passed with carriage returns in the working tree's copy (`gate-dry/wrapper-dry.log` in the worker's scratchpad).
- **The final checks** (chunk D's sweep, all read-only):
  - all 19 plans are valid under `verify plan-structure --ws csrm`, with task counts unchanged except 18-15 (four);
  - `wave`, `depends_on` and `requirements` are identical to the unrevised text;
  - every task's `<files>` equals its plan's `files_modified`, and no two plans in a wave share a file;
  - all 58 `<automated>` commands pass `/bin/bash -n`, and the merged form checker finds 0 issues;
  - every cited pilot amendment item (1 to 11) exists;
  - no `PHASE_18_BASE` is recorded.

### Resolution of iteration 2's findings

Lines are in `D`'s plans after the revision. "Checker" means `chunk-D/check.js` (0 issues over 58 commands).

| Id | Closed in (plan and section or task) | Evidence (the plan line you can point to) | Status |
| --- | --- | --- | --- |
| F-B1 | all 19: hard rules (form 2), every `<automated>` (form 1), form 3 in every long run | Hard rules at 01 :162, 05 :153, 17 :207 and so on; checker: form 1 opens all 58, form 3 follows it in every Strapi, served-operations or Playwright run, no `netstat`, Git Bash, `! grep` or `pnpm()` | closed |
| F-B2 | all 19: form 6 background runs; the hard rules' "Long commands" bullet | every long run's `<fails_when>` opens with the `EXIT=0` clause (for example 04 T3 :251, 07 T3 :292, 16 T3 :220); 11 and 14's `served-operations:write` runs in its own background log | closed |
| F-B3 | all 19: form 4 | checker: form 4 exact in, and ending, all 58 commands; hard rules name form 4's list | closed |
| F-B4 | 18-01 (the base copied bare), every plan (form 5) | 18-01 :181 (`PHASE_18_BASE=` copied from the plan check); wave 1 reads `18-PLAN-CHECK.md` (01 T1 :228, 02 T3 :247), later plans read `18-01-SUMMARY.md` (for example 05 T1 :204); checker: no literal reaches git; the reads fail closed until the pilot records the line | closed |
| F-B5 | 18-01 T1 to T3, 18-04 T1 precondition, 18-19 gate | 18-01 T3 :289 (form 11's two checks); 18-04 :163 (precondition, verbatim); 18-01's records get `## Affected Workstreams` before `## Approval` and 7 amendments (objective :35); the gate's `records` and `amendments` groups (18-19 T3 :241) | closed |
| F-B6 | 18-19 Task 3 | :241: the wrapper (forms 1, 3 and 5, the integrity of the script and list, `bash -c`, `api:check`, typecheck, lint, web, Strapi, form 12, list c, form 4; no `;` tail); checker order check OK | closed, re-check at 17.2's close (17.2-15's final wrapper; 19 :109) |
| F-B7 | 18-04 T2 (create), 06 T2, 07 T1 and T3, 09 T1 and T3, 10 T1 | 04 T2 :208 (`PHASE18_CONTRACT_DELTA`); 06 T2 :232 (`phase18BeforeImages`, before-image); 07 T1 :215 (`PHASE18_NOTE_18_IS_LAST`, the eight pins through the 18 strip) | closed, re-check at 17.2's close (07 :130) |
| F-B8 | 18-07 T1 and T3, 18-09 T1 and T3, 18-10 T1 and T3 (form 8) | NV=1 (07 :215, :292), 5 and 6 (09 :169, :234), 10 (10 :155, :212), NS=0 in each; `strategies: ["idambox-keycloak"]` at 07 T1 :220 | closed, re-check at 17.2's close (07 :130, 09 :96, 10 :89) |
| F-B9 | 18-07 T1, 18-09 T1 and T3, 18-10 T1 | `56 + insightOperations.size` (07 :215), 60 and 61 (09 :234), 65 (10 :155) | closed, re-check at 17.2's close |
| F-B10 | 18-04 T1 (form 10); every plan's hard rules | 04 :164 (`contentTypes.d.ts` regenerated and committed), :182 (`git update-index -q --refresh && git diff --quiet -- apps/backend/types/generated/`); checker: no "never staged" outside form 2 | closed |
| F-B11 | 02, 04, 06 to 10 (form 6's compile) | checker: every `tsc -p tests/tsconfig.json` is preceded by `grading:build` (for example 02 T1 :177) | closed |
| F-B12 | 18-06 T2 (ruling 7), 18-01's 17.2 amendment | 06 T2 :230 (`FIELD_SETS[1]` frozen), :256 (`{ 1: 1, 2: 2 }`), :250 (review scope v2) | closed, re-check at 17.2's close (06 :247) |
| F-B13 | 18-04 T1 (no pin), 18-07 T2 (the 413 proof), 18-01 record 3 `## Bounds` | 04 T1 :179 (`middlewares.ts` unchanged since the base); 07 T2 :242 (1,048,577 refused; 1,000,000 and 1,048,576 parse); 18-CONTEXT :541 (superseded) | closed (the true bound awaits the pilot's confirmation of chunk A's decision 1) |
| F-B14 | 18-07 T1; 18-06 and 18-09 | 07 T1 :219 (`transition: (r) => r.changed ? "accepted-edit" : "none"`, `editDescriptor` with `table-saved`/`import-committed`); 09 T1 :158 (`import-committed`) | closed |
| F-B15 | 18-07 T1 and T3 (spec, server, web parser); 18-15 (labels) | 07 T3 :282 (`unrecognised`, per-row parse); 15 :146 (`historySourceLine`, amendment items 1 and 2) | closed |
| F-B16 | BE1-08: 18-01 and 07 T3; BE1-01: 15; Tab scroll: 03 and 05; Phase 11: re-deferred | 01 :35 (`analyst-agent`); 07 T3 :281; 15 :146 (`compare: 'values'`); 03 T3 :290 (`scroll-mt-header-h-sm`); 05 :146 (the phase spec's focus check at 1024); 18-CONTEXT :579 (ruling 13, Phase 20) | closed |
| F-B17 | 18-03 T3 (ruling 14); 18-05 T1, 18-19 (server skeletons); the guard's scan | 03 T3 :274 (`knownBoundaryImports` loses three), `clientModuleRoots` (:169); 05 T1 :188; 19 :41 (`RiskTableSkeleton`) | closed, re-check at 17.2's close (03 :141) |
| F-B18 | 18-05 (ruling 15) | 05 T1 :204 (`git diff --quiet "$BASE" HEAD -- apps/csrm/playwright.config.ts`); not in `files_modified` | closed |
| F-B19 | 18-15 Task 1 (ruling 21) and Task 2 | 15 T1 :184 (the extraction, one case per surface); key_link `RiskCard` | closed, re-check at 17.2's close (15 :118) |
| F-B20 | forms 14 and 15 in 03, 05, 11 to 19; chooser, family X, matrix, grid, skip link | last tasks run form 14: 03 :305 (list a), 05 :296, 11 :242, 12 :260, 13 :227, 14 :227, 15 :301, 17 :310, 18 :234, 19 :241 (list c); chooser `next/dynamic` (03 T3 :300); family X (11 T2 :190); matrix (15 T3 :254; 12 T2 :197); 18-18 pre-measure at 300,000 (T1 :172) | closed, re-check at 17.2's close (figures: 03 :141, 05 :121, 11 :108 and so on) |
| F-B21 | 18-05 T1 precondition; 18-17 T1 | 05 :188 (precondition), :204 (region-scoped check); 17 T1 :256 (`AssessmentRecordSkeleton`) | closed, re-check at 17.2's close (05 :121) |
| F-B22 | 18-05 T2 (measure mode), T5 (the threshold gate) | 05 T2 :229 (`RISK_TABLE_LAG_MODE=measure`); T5 :296 | closed |
| F-B23 | 18-17 T2 and T3 (ruling 18) | 17 T2 :276 (`riskSheetHref` replaces every producer); T3 :298 (`risk-sheet-links.test.ts`); the forwards (:195) | closed, re-check at 17.2's close (17 :154, :193) |
| F-B24 | 18-16 T1 to T3 | 16 T1 :159 (`response-journey.ts`), :172 (`ASSERTION_COUNT_DROPPED`); T2 :186 (`exports-and-imports.spec.ts`); T3 :209 (`notification-centre.spec.ts`, `contest-points.spec.ts`) | closed, re-check at 17.2's close (16 :97, :124) |
| F-W1 | 04, 06 to 10 (form 6's lists) | 04 T3 :251, 06 T3 :285, 07 T3 :292, 08 T3 :235, 09 T3 :234, 10 T3 :212: named files, no full suite | closed |
| F-W2 | 03, 05, 06, 15, 16, 17, 18 (form 12, ruling 4) | full runs: 03 :305, 05 :296, 06 :285, 15 :301, 16 :220, 17 :310, 18 :234; checker: form 12 exact, `T0` right before | closed |
| F-W3 | 18-04 T3 | :242 (`assessmentEditability` over `assertEditableSteps`' steps; round facts attached, :106) | closed |
| F-W4 | 18-07 T1; 18-01's Phase 16 amendment | 07 T1 :191 (`risk-history.ts`, its test); 01 :139 (`table` takes `bulk`'s place) | closed |
| F-W5 | 18-02 (and 18-08's split) | 02 :17 (`spreadsheet-headers-values.unit.test.ts` listed), :92 (`ImportValueColumn` widening); 08 T1 :162 (`riskImportColumns`) | closed |
| F-W6 | 18-06 T3; 18-12 | 06 T3 :274 (`ratingsFollowScale` after `residualRating`); 12 :37 (`firstScaleCell`) | closed, re-check at 17.2's close (06 :282) |
| F-W7 | 07, 09, 10 | 07 :125 (`MatrixExpectation` keys; the second analyst proven by `provenBy`) | closed |
| F-W8 | 18-08 T1; 18-09 T3 | 08 T1 :152 (`readWorkbookSheets`), :107 (each column's source); 09 T3 :231 (`loadUndecidedResponseCountsByRisk`) | closed, re-check at 17.2's close (08 :94, :117) |
| F-W9 | 18-06 T2 | :250 (`REVIEW_SCOPE_V2`, `reviewFingerprintsMatching`) | closed, re-check at 17.2's close |
| F-W10 | 03 to 06, 11 to 19 (form 16) | checker: every typecheck is followed by `check-semantic-styles.mjs`; `api:check` in form 16's shape (07, 09, 10, 19) | closed |
| F-W11 | all 19 (form 9) | header lines 01 :98, 02 :90, 03 :127, 04 :103, 05 :110, 06 :118, 07 :118, 08 :87, 09 :90, 10 :84, 11 :100, 12 :93, 13 :96, 14 :94, 15 :105, 16 :80, 17 :141, 18 :89, 19 :99; no "Stage 3 re-runs" or "not yet planned" | closed |
| F-W12 | 18-16 | :30 (each spec's project stated: the mobile-matched specs in both projects, the rest desktop) | closed |
| F-W13 | 18-17 T1; 18-05 T1 (the first title) | 17 T1 :239 (`analyst-route-gate.test.tsx` listed), :244 (copy guard); approved copy re-copied; pilot amendment 7 | closed |
| F-W14 | 18-05 T3 and T5 | T3 :267 (`SPIKE_DECISION=` line), T5 :296 (branches on it; proves the package absent unless `virtualise`) | closed |
| F-W15 | 18-05 T2 (ruling 17) | T2 :221 (`ROUTE_BUDGET_OVERRIDES` names no `/risks`); the 1.5 × median text is gone; 18-RESEARCH and 18-PATTERNS marked superseded | closed |
| F-W16 | 18-VALIDATION (chunk C) | VALIDATION :7 `nyquist_compliant: false` with its reason; rows rebuilt from the plans (61 task ids). 18-05-01's vitest list and the zod guard's Risks entry added by the worker after chunk D | closed, re-check at 17.2's close (the baselines and `nyquist_compliant`) |
| F-W17 | 03, 05, 15, 17, 18 | 03 T1 :209 (the table-core path); 05 :116 (`e2e/harness-urls.ts`), :145 (`resolve.suffix`); 15 :142 (the sheet's inputs narrowed to the risk); 17 :168 ("Layout": gate before read, one cached read); 18 :115 ("The card's anchor": `riskCardId` on the released card with `useHashLanding`) | closed |
| F-W18 | 18-03 (ruling 20; pilot amendment 6) | 03 :166 ("Requests' assignee column"), T3 :285 | closed |
| F-W19 | 13, 14, 15, 17, 19 | 375 steps: 13 T1 :169, 14 T3 :209, 15 T2 :232, 17 T3 :307, 19 T1 :183; `stackBelowMd` (13 :36, 14 :40) | closed |
| F-W20 | 18-15 (ruling 21) | :82 (scope note: four tasks, 21 files, one verify each) | closed |
| F-W21 | 18-17 T3 (UI-03), 18-18 T3 (UI-02) | 17 T3 :307 (height and Tab stops at 1440); 18 T3 :231 (form column at 375); 18-CONTEXT :577, :578 | closed |
| F-W22 | 18-RESEARCH, 18-PATTERNS (this chunk) | RESEARCH :7 and PATTERNS :8 (dated note with today's signatures and lines), plus inline markers | closed |
| F-W23 | 03, 05, 11, 13, 14, 15, 17, 19 | 03 T3 :280 (`guardedDirectories`); 05 T1 :187 (`approved-copy/18-UI-SPEC.md`, README row); 11 T2 :194; 13 T2 :205; 14 T2 :199; 15 T1 :189; 17 T1 :244; 19 :134 (`phase18Contract`) | closed |

**Notes on the info items:**
- **F-I5:** carried to Phase 20's fresh plan check.
- **F-I7:** §6 :423 is optional and left for the pilot. The disclosure is in 18-05.
- **F-I9:** carried to the operator's milestone report.

All 47 findings are closed in plan text. 14 of them depend on 17.2's final code and are closed but marked "re-check at 17.2's close": F-B6, F-B7, F-B8, F-B9, F-B12, F-B17, F-B19, F-B20, F-B21, F-B23, F-B24, F-W6, F-W8 and F-W9, plus F-W16's baselines.

### New decisions for the pilot (revision; to confirm at the re-check)

Each chunk decided these within the rulings and wrote them into the plans. They await the pilot's confirmation at the re-check, with the 18-UI-SPEC pilot amendments.

1. **Ruling 6's figures** (chunk A, decision 1). koa-body's 1 MiB default is 1,048,576 bytes, so "over 1,000,000 bytes returns 413" does not hold. The plans keep ruling 6's control (no pin) and prove its true bound in 18-07 Task 2: 1,048,577 bytes is refused with 413, and 1,000,000 and 1,048,576 bytes parse. **Recommended: confirm.**
2. **18-03's Export seam** (chunk B, decision 1). The stored column choice lives in a zod-free `column-choice-storage.ts` that the DataTable and `ExportButton` both read, so the Export dialog opens with the visible columns as UI-SPEC §5.4 says. It adds 8 files; 18-03 is 30 files with a scope note. **Recommended: confirm.**
3. **The spike's `exception` scope** (chunk B, decision 2). Only `screen-reader`, `lag-150` or `lag-1000`, with the lag figure and reason written into the harness. **Recommended: confirm.**
4. **The record header's actions** (chunk C, decision 1). A client slot, `record-header-actions.tsx`, carries Risks' `Import` and `Export` in the shared header. **Recommended: confirm.**
5. **The released header's control count** (chunk C, decision 2). It sums 18-06's per-risk control summary (D-27). **Recommended: confirm.**
6. **The participant page's skip link** (chunk C, decision 3). It targets the `Identified risks` heading. **Recommended: confirm.**
7. **18-17's size** (chunk C, decision 4). It is 56 files in three tasks, with a scope note. **Recommended: keep one plan** (ruling 21's reasoning; a split renumbers 18-18, 18-19 and the gate's references).

Pilot amendment items 9 (the Risks route's read error) and 11 (the route skeleton renders at once) change visible behaviour. They are approved with the section.

### Left for the re-check at 17.2's close

A fresh read-only lane re-reads the revised text against 17.2's final code (ruling 3), closing:
- the 14 items under "Findings that depend on 17.2's final code";
- the plan markers listed in `18-PLAN-CHECK-iter2-chunk-D.md` section 3;
- F-B6, F-B7, F-B8, F-B9, F-B12, F-B17, F-B19, F-B20, F-B21, F-B23, F-B24, F-W6, F-W8 and F-W9, marked above;
- F-W16's baselines and `nyquist_compliant`.

Chunk D also recorded two one-line anchor drifts for that lane (18-03's and 18-05's ":80" for the editor's 460,000 override, which is at :79).

Then the pilot approves the 18-UI-SPEC pilot amendments and the decisions above, and records `PHASE_18_BASE` with the base's baselines under "The base", after the commit that brings this revision in.

Status: revision complete in the worktree, uncommitted. Nothing is recorded as the base.

### The pilot's review of the revision (2026-11-17)

The pilot reviewed:
- the revision's return;
- the resolution table;
- the seven new decisions;
- the 18-UI-SPEC pilot amendments;
- the gate's dry runs.

The revision is accepted as the plan text that the re-check reads.

- **Decisions 1 to 7 are confirmed.**
  - **Decision 1 corrects ruling 6's figures.** The control is still koa-body's 1 MiB default, with no `jsonLimit` pin. Its bound is 1,048,576 bytes. 18-07 Task 2 proves that 1,048,577 bytes is refused with 413, and that 1,000,000 and 1,048,576 bytes parse. From here on, ruling 6 reads with these figures.
  - **Decision 7: 18-17 stays one plan.** If its executor's context runs short, it stops at a task boundary with a checkpoint. It never splits the plan itself.
- **F-I7 is closed by pilot amendment 12.** §6's leave choice reads `Discard changes` and `Keep editing`, as 18-15 already does.
- **The 18-UI-SPEC pilot amendments 1 to 12 stand as written.** The pilot writes their approval line at the re-check, once the lane confirms that nothing in 17.2's final code changes them (ruling 3).
- **How the revision lands:**
  - The commit that brings it in touches only this directory, and no group of `17.2-gate-static.sh` reads this directory.
  - It lands while 17.2-12's Task 4 Playwright run is in flight, with the tree otherwise clean.
- **What is still open:**
  - `PHASE_18_BASE` is not recorded. It follows the re-check at 17.2's close.
  - F-I5 is carried to Phase 20's fresh plan check, and F-I9 to the operator's milestone report.

### The re-check at 17.2's close (lane RC, 2026-11-19)

One fresh read-only lane re-read the revised plan text at `3ec4ff13`. That commit is Phase 17.2's close (`4e87b168`) followed by the operator's merge of lms Phases 8 and 9, which changes no csrm file. The lane's full report is `18-PLAN-CHECK-recheck.md` in this directory.

**Counts:** 11 blockers, 10 warnings and 12 info.
- The pilot ruled on the lane's 14 decisions, all (a), below.
- 18 findings are closed in plan text, and 3 are re-deferred by ruling.
- None is left open.

| Id | Verdict |
| --- | --- |
| RC-B1 | **Closed by ruling 1.** The guard keeps its `src/features/` root. 18-03 adds `PHASE18_SERVER_BOUNDARIES`, and 18-03's verify greps it in place of `clientModuleRoots` and `'src/components'`. 18-05, 18-17 and 18-19 add their boundaries and check them. Ruling 14's wider root is superseded. |
| RC-B2 | **Closed by ruling 2.** Covered by 18-01's 17.2 amendment (`reviewEditKind`), 18-07 Task 3 (history, specification, parser, sentences and their tests) and 18-UI-SPEC pilot amendment 13. |
| RC-B3 | **Closed by the lane's fixes.** 18-17 re-points 17.2-14's analyst history links and keeps the participant's through a participant-card helper; 18-18's grid links use that helper. |
| RC-B4 | **Closed by ruling 3.** TE-06 goes to 18-16 Task 1 (a seed row, a static guard and TE-06's proof). 18-05 holds the constraint. |
| RC-B5 | **Re-deferred by ruling 4.** R14 goes to Phase 20 (20-23); the reasons are in 18-CONTEXT item 14. |
| RC-B6 | **Re-deferred by ruling 5.** N2 goes to Phase 20's fresh plan check (20-18). |
| RC-B7 | **Closed by ruling 6.** 18-01's 17.2 amendment carries the bullet, and 18-06 Task 2 rewrites the description with `api:check`. |
| RC-B8 | **Closed by ruling 7.** 18-17 Task 3 fixes `useHashLanding` after `preventDefault`, test-first. |
| RC-B9 | **Closed by ruling 8.** The grid's Risk number cell carries the roll-up marker (18-18; 18-UI-SPEC pilot amendment 14). |
| RC-B10 | **Re-deferred by ruling 9.** `treatmentResolveDate` goes to Phase 20 (20-09). |
| RC-B11 | **Closed by ruling 10.** The in-round ownership rows go to 18-15 Task 1 (18-UI-SPEC pilot amendment 15). |
| RC-W1 | **Closed by the lane's fixes.** 18-15's card carries 17.2's later surfaces and amendment 11's rows. |
| RC-W2 | **Closed by the lane's fixes.** 18-17's shared header keeps 17.2-14's `History` link. |
| RC-W3 | **Closed by the lane's fixes.** 18-03 measures the requests route before each `data-table.tsx` GREEN. |
| RC-W4 | **Closed by the lane's fixes.** `resolve.suffix` is credited to 17.2-14 in 18-05 and 18-19. |
| RC-W5 | **Closed by the lane's fixes.** 18-01 places the 17.2 amendment after that record's two later amendments. |
| RC-W6 | **Closed by the lane's fixes.** Anchors re-read at `3ec4ff13`. |
| RC-W7 | **Closed by ruling 11.** `Contest points` is offered last, checked by default and hideable. |
| RC-W8 | **Closed by the lane's fixes and ruling 13.** VALIDATION's source and reference are updated; `nyquist_compliant` stays `false`. |
| RC-W9 | **Closed by the lane's fixes.** 18-18 keeps the participant card's existing id. |
| RC-W10 | **Closed by ruling 14.** Amendment 8's labels move to 18-06 Task 2. |
| RC-I1 to RC-I12 | **Recorded.** The merge touches nothing Phase 18 relies on, and every pin and digest holds. |

`PHASE_18_BASE` is not recorded. The pilot records it after its gate on `3ec4ff13` (ruling 12).

### The pilot's rulings on the re-check at 17.2's close (2026-11-19)

The pilot reviewed lane RC's report (`18-PLAN-CHECK-recheck.md`), its worktree diff and its fourteen decisions, at HEAD `3ec4ff13`, the pilot's merge of `origin/csrm` (lms Phases 8 and 9) into `csrm` after 17.2's close. The merge touches nothing Phase 18 relies on (RC-I1): the two lms body middlewares wrap an unchanged `strapi::body` and act only on lms authoring saves, so the corrected ruling 6 (1,048,576 bytes) stands. Every pin and digest holds (RC-I2). RC-B3 and eight warnings are closed by the worktree's fixes, which are accepted as plan text.

1. **D-1, the boundary guard's scan (RC-B1): (a).** `clientFeatureImports` keeps its root on `src/features/`, with 17.2's transitive walk. 18-03 adds a `PHASE18_SERVER_BOUNDARIES` case: every loading or error boundary Phase 18 adds or changes reaches no `'use client'` module at all. 18-05, 18-17 and 18-19 add their boundaries to it. 18-03's verify greps the case, not a root list. The frozen gate's `boundaries` group is unchanged, and the list still only shrinks.
   - **Why:** this holds ruling 14's purpose more strictly than a wider root, with no new exception. A second-line control stays precise rather than growing a register of accepted defects.
   - Ruling 14's "the scan also covers `src/components/`" is superseded by this ruling. WD-07's chains through `app-shell.tsx` and `local-time.tsx` stay in the operator's report (ruling 42).
2. **D-2, the analyst history after a table save or an import (RC-B2): (a).**
   - Strapi serves the review log's edit kind on the history event (`reviewEditKind`, closed values, through 18-01's amendment to the 17.2 record). 18-07 Task 3 carries `assessment-history.ts`, the spec, `history-schema.ts`, `history-domain.ts` and their tests, test-first.
   - The two kinds read with 18-UI-SPEC amendment 13: amendment 4's approved sentences without `{at}`.
   - **Why:** ruling 11's reason binds every reader of the log. An attestation trail never says one risk changed when forty did.
3. **D-3, TE-06 (RC-B4): (a).** 18-16 Task 1 owns it, test-first.
   - The fix is a Jane draft that no spec consumes, in a csrm seed that is not an lms fixed input, with a static test that no spec names it.
   - The proof is `questionnaire-workflow.spec.ts`, then `performance.spec.ts`, in one invocation.
   - 18-05 gains the constraint that no Phase 18 spec consumes Jane's seeded work.
4. **D-4, R14 (RC-B5): (a).** Re-deferred to Phase 20's 20-23, with the lane's reasons recorded in 18-CONTEXT. The pilot carries it to Phase 20's fresh plan check.
5. **D-5, N2 (RC-B6): (a).** Re-deferred to Phase 20's fresh plan check (20-18): one question for all three chip-only Home filters. Carried by the pilot.
6. **D-6, `HistoryWindowView.between` and `toRoundNumber` (RC-B7): (a).** 18-01's amendment to the 17.2 record gains the bullet. 18-06 Task 2 rewrites the description in its contract commit, with `api:check`. The published contract never contradicts the approved record.
7. **D-7, `useHashLanding` (RC-B8): (a).** 18-17 Task 3, test-first: a click whose default was prevented never lands (+2 files under its scope note). 18-17 stays one plan (decision 7).
8. **D-8, `Show as table` (RC-B9): (a).**
   - The grid's Risk number cell carries the risk's roll-up marker, from the grid's dynamic chunk, with no new words. This is 18-UI-SPEC amendment 14; 18-18 owns it.
   - The person asked to accept is never shown a view that hides open points.
9. **D-9, `treatmentResolveDate` on the released participant risk (RC-B10): (a).** Re-deferred to Phase 20 (20-09, the governed post-release date). It is recorded in 18-CONTEXT and carried by the pilot.
10. **D-10, the analyst's in-round ownership rows (RC-B11): (a).** 18-15 Task 1, test-first after the extraction.
    - `Executive approver` and `Treatment resolve date` show whenever the risk is read-only, an open acceptance round included, under 17.2's amendment 11's gate and labels, with no new words. This is 18-UI-SPEC amendment 15.
11. **D-11, the `Contest points` column (RC-W7): (a).** It is offered last, checked by default and hideable, and `Reset to default` restores it. Ruling 36 forbids columns that change with the page's contents; a person's own choice is not that.
12. **D-12, the base and the approvals: as recommended.**
    - These rulings, the worktree's fixes and the 18-UI-SPEC approval land in one commit that touches only Phase 18's directory.
    - The pilot approves pilot amendments 1 to 15 inside the existing `## Pilot amendments (` section.
    - `PHASE_18_BASE` is that commit, proven by `git diff --quiet 3ec4ff13 <base> -- apps docs`, so the post-merge gate's figures at `3ec4ff13` are the base's baselines.
    - A following `.planning/` commit records the line and the baselines under "The base" and in `18-VALIDATION.md`.
13. **D-13: (a).** `nyquist_compliant` stays `false` until validate-phase runs after execution.
14. **D-14, amendment 8's labels (RC-W10): (a).** 18-06's web task adds the two `RISK_FIELD_LABELS` entries test-first. 18-15 keeps the history lines.

**Carried by the pilot:**
- To Phase 20's fresh plan check: R14, N2 and `treatmentResolveDate` (with F-I5 and Phase 11's re-deferrals).
- To the operator's report: WD-07's six pairs and the 16 transitive chains RC-B1 found.

**The pilot's note on the post-merge gate (2026-11-19).**
- The full gate at `3ec4ff13` passed everything before Strapi: `api:check`, typecheck, the style check, lint, and web at 8,500. Strapi then failed 3 of 6,615: two shared tests, plus the suite that holds one of them. Playwright did not run.
- Both tests still pinned lms's approve response from before lms-enrolment-approval-amendment-2 (question 2, A: optional `passwordSetup`, absent on an idempotent replay), which the merge brought:
  - `LMS_PHASE4_SCHEMA_LmsAdminApproveEnrolmentResponse` in `contract-catalogue.integration`;
  - the three concurrent approvals in `lms-endpoints-concurrency.integration`.
- The fix, `99b92721`, is test-only. The catalogue pin composes the field through the lms checker's own approval check, and the concurrency case asserts that exactly one committing result carries it. No lms source, record or checker changed, and the change is disclosed to lms through the operator's report.
- D-12's proof therefore reads `99b92721` for `3ec4ff13`: `git diff --quiet 99b92721 <base> -- apps docs`. The full gate at the base supplies the base's baselines.

**The pilot's note on the second upstream merge (2026-11-19).**
- `origin/csrm` moved again, to `40c08647`: PRs #54 to #56 brought lms's Phase 9 gate record and lms quick task 261119-cxl, the admin video upload to Vimeo. `csrm` was only behind, so it fast-forwarded. The pilot stopped the gate run at `03035435` first, unscored.
- **What it brought:**
  - lms's own alignment of the same two tests with amendment 2 (`3698700d`). The merge kept lms's version, which is equivalent to `99b92721`, so lms owns both tests again.
  - A route-scoped body parser, `global::lms-video-upload-body`, placed before `strapi::body`. It acts only on `POST /upload` with LMS on and a declared length above the 52,428,800-byte file limit. `strapi::body` and its limits are unchanged, so the corrected ruling 6 (1,048,576 bytes) and 18-04's and 18-07's reliance on `middlewares.ts` hold. The plans' `middlewares.ts` anchors are stated at `3ec4ff13`; at the base `strapi::body` sits at :27 to :36.
  - Additive platform file changes (`openPrivateLocalStream`, `signedReadUrl`) and two LMS job handlers in `src/index.ts`.

  No Phase 18 plan cites a changed line. lms's pins still read 133 and 161, and the contract, the generated types and the catalogue are unchanged.
- **The full gate at `40c08647`:** web 8,500 passed; Strapi 6,641 tests, 6,580 passed, 2 failed, 59 skipped. Both failures were `keycloak-provisioning.unit`'s register cases, `3 !== 2`: `registerVideoUploadTrigger` is a third always-on document middleware.
- **The ruling: one reviewed exception before the base.** `919ddfb4` changes only the two expected counts and their comments, test-only. No Keycloak source, configuration or flag changes, and the cases still prove that disabled or incomplete provisioning registers nothing of Keycloak's and makes no network call. It lands before `PHASE_18_BASE`, so the gate's `keycloak-paths` group (no exception in Phase 18) reads nothing from it. Any later Phase 18 change to a path naming Keycloak needs a new ruling.
- **The base and its baselines.** The base is this note's commit. Its baselines come from the full gate run at that same commit, so D-12's diff proof is not needed.

### The base

Recorded by the pilot on 2026-11-19, after the re-check at 17.2's close, its rulings, the 18-UI-SPEC approval and the two upstream merges. The base descends from `48fd2a42`, holds `17.2-15-SUMMARY.md`, and comes before any 18 plan's commit.

PHASE_18_BASE=b33e46cbeb01503035b4131b8be6169cb908099d

**Baselines at the base** (form 9). They come from the pilot's full gate at the base itself: the wrapper of 17.2-15 Task 3 without 17.2's frozen static script, in dev mode, from 2026-11-19T01:10Z to 02:55Z, `EXIT=0`.
- `api:check`, typecheck, the semantic-style check and lint: passed.
- Web: 289 files, 8,500 passed.
- Strapi, in full: 6,641 tests; 6,582 passed, 0 failed, 0 cancelled, 59 skipped; 61.2 min.
- Playwright, both projects, allow-list empty: 355 tests; 315 passed, 0 failed, 0 flaky, 40 skipped, 0 did not run; 42.9 min.
- Route bytes:
  - `/app/risks/{documentId}`: 271,326;
  - `/app/requests/{documentId}`: 297,943 (2,057 below its 300,000);
  - `/app`: 234,619;
  - the editor `/app/review/assessments/{documentId}`: 393,969;
  - `/app/assessments/{documentId}`: 280,505;
  - `/app/assessments/{documentId}/history`: 241,662.
- lms's transport counts: settings 133, non-SCIM served 161.
- Contract: `USER_BEARER_OPERATION_COUNT` 129, both digests byte-identical to 17.2's close.
- Clean tree: empty.

### The pilot's G-6 ruling at 18-01 Task 2 (2026-11-19)

The pilot approves all ten as written: the three Phase 18 records and the seven amendments (`5a7eced3`), with the direction's X-53 to X-61 and the glossary (`bbc81b1d`). The approval lines are in the pilot's own commit.
- **Executor decisions 1 and 5 to 14 are confirmed.**
- **Decision 2:** the routes number ten, not eleven. lms's non-SCIM served count goes from 161 to 171 (18-07 adds 1, 18-09 adds 5, 18-10 adds 4), and 55 goes to 65. Where a plan's text says eleven, the approved record wins.
- **Decision 3:** `IMPORT_PREVIEW_CHANGED` keeps Phase 19's executed 409 (`administration-workflow.ts`). The approved record binds 18-08, whose text at :110 says 400. A shared-backend refusal never changes status under an existing caller.
- **Decision 4, D-22's open item, is placed in Phase 20.** The override reasons go into the released-assessment export's `Risks` sheet and the A4 report.
  - The pilot carries it to Phase 20's fresh plan check, with R14, N2, `treatmentResolveDate`, F-I5 and Phase 11's re-deferrals.
  - Phase 20 rebuilds the released record's post-release reads, and the milestone is not released before Phase 20, so no released record ships an override without its reason.
  - Meanwhile, Phase 18 shows the reasons beside their ratings to analysts and participants, and in the released record's read (18-06).
- **lms's grep A rose to 148:** not a stop. All 20 added files are lms's own records from the merges before the base, grep B finds nothing, and no other workstream calls a Phase 18 path.

### The pilot's rulings during execution (2026-11-19)

**E-1. 18-05's D-24 triage: `/app/requests/{documentId}` at 306,593 bytes against 300,000. T-b first, then T-a.**
- **The cause.** 18-05's `data-grid.tsx` names five TanStack features on `@tanstack/react-table`'s barrel. The bundler keeps those re-exports app-wide, so the shared TanStack chunk grew by 7,207 bytes gzip on every `DataTable` route. T-b removes the cost where it arises.
- **T-b's conditions:**
  - The local module composes the grid's five features only from the packages' public, documented entry points: the `exports` map stays the boundary, and there is no deep or internal path. It makes no manifest, dependency, lockfile or `next.config.ts` change.
  - It is small, and its comment says why it exists (this ruling), as AGENTS.md's maintainability rule asks.
  - A parity test pins the installed 9.2.4. It fails on any upgrade, and on any divergence from the library's own definitions, naming the module to re-sync.
  - Measure it in a scratch build before its commit. It passes only if the shared TanStack chunk returns to its 18-03 size (15,694 bytes gzip, within 1%) and every route in form 14's list is within its limit.
- **T-a, if T-b does not measure clean:** the requests page's Files `DataTable` loads through `next/dynamic` behind its loading state, test-first, measured the same way. The executor records why T-b failed.
- **Refused:**
  - T-c: a build-tool change that moves every route's figure;
  - T-d: a re-slice, while a fix inside the plan exists;
  - raising any budget, or adding an override.
- After the fix, Task 2's verify must rerun to `EXIT=0` before Task 3's summary commit.
- **For every later plan:** `/app/requests/{documentId}`, `/app/risks` and the Risks route are measured before each GREEN that touches a module they share.

**E-2. The spike (decision 7, D-04): `pass`.**
- Every measured criterion passes with a wide margin:
  - axe: 0 serious or critical in both modes;
  - the APG walk: one tab stop after every key;
  - the 1024 overflow and the focus checks;
  - lag at 150 risks: p75 16 ms, max 32 ms;
  - lag at 1,000 risks: p75 80 ms, max 112 ms;
  - tokens only.
- **The screen-reader criterion's VoiceOver pass** in both modes is a manual check that this session cannot run. It joins 18-VALIDATION's Manual-Only checks for the operator's UAT, with the executor's steps:
  - the grid's name `Risks`;
  - the column and row headers;
  - the cell line through `aria-describedby`;
  - the range and fill announcements;
  - the read-only line.

  A defect it finds is a UAT finding, fixed in the grid. It reopens the spike as `exception: screen-reader` (decision 3) only if the grid cannot be fixed.
- `SPIKE_DECISION=pass`. Task 4 does not run, and nothing is installed.

**E-3. 18-02's decision 1, `RECORD_NOT_FOUND`'s messages.** Replaced, through 18-UI-SPEC pilot amendment 16: a linked record is named by what the column links, never as "record". The first plan that defines a `recordKind` column or surfaces the message (18-08, 18-09 or 18-13) changes `value-convert.ts`'s two messages to that form, test-first.

**E-4. The executors' other decisions.**
- **Confirmed:**
  - 18-01's decisions 1 to 14 (the G-6 ruling);
  - 18-02's decisions 2 to 10;
  - 18-03's decisions 1 to 12, including the undo step names, which sit inside UI-SPEC :298's naming rule;
  - 18-04's decisions 1 to 10;
  - 18-05's decisions 1 to 13. Decision 5 holds: the gate runs before any read, and a real id and a missing one read the same.
- **Accepted deviations:**
  - 18-02 deviation 1: duplicates are `RISK_CHANGES_INVALID`, and the approved record binds 18-07 over its :248;
  - 18-05's off-by-one fix: `assessment-server-schema.ts` now bounds the release-for-response requirements at the contract's 4,008.

### The base (two segments): execution ruling E-5 (2026-11-19)

The operator moved `origin/csrm` a third time during 18-05 (PR #57: lms's v1.0 audit and archive, and `28fd56c6`, the video upload's admin-session check before the 500 MiB parse). The branch was 41 ahead and 7 behind, and pushing (the pilot prompt's "at every pause") needs the merge. The pilot merged it as `8d4b00c4`, a merge commit whose first parent is Phase 18's last commit.
- **What it brings:** 21 files, all lms's own. That is 19 under `.planning/workstreams/lms/`, plus `apps/backend/src/middlewares/lms-video-upload-body.ts` and its unit test. No file overlaps a Phase 18 file, and `config/middlewares.ts`, the contract, the catalogue, the generated types and every csrm path are unchanged.
- **The form: 17.1's form 13, for Phase 18.** Form 5's last sentence says a merge that brings content needs another re-check and form 13. The re-check is this ruling's scan, which found that no remaining plan's verify reads a path the merge touched; only the `segments` check and the gate's groups do.
  - Segment 1 is `BASE..PAUSE` (18-01 to 18-05 Task 2, immutable).
  - The merge segment is `PAUSE..RESUME`, other workstreams' reviewed work, which no Phase 18 check rules on.
  - Segment 2 is `RESUME..HEAD`.
  - This marker commit lands in segment 2, where it touches only `.planning/workstreams/csrm/`.

PHASE_18_PAUSE=d93bd11896c39c10f39502eef9b3ab0096478ab4
PHASE_18_RESUME_BASE=8d4b00c482ba3853d5264760d396afa859d2f743

- **The substitution in every `<automated>` verify from here on** (the form of 17.2's rulings 28 and 29). The executor replaces the tolerant `segments` check after form 5's base read, byte for byte (the old text is form 5's, quoted in the plans), with this text. The base read is unchanged. The executor proves with a diff, split on ` && `, that only this check changed, and records the diff in the SUMMARY. The plans and `18-gate-static.sh` are never edited.
  `PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1) && test -n "$PAUSE" && git cat-file -e "$PAUSE^{commit}" && RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1) && test -n "$RESUME" && git cat-file -e "$RESUME^{commit}" && git merge-base --is-ancestor "$BASE" "$PAUSE" && test -z "$(git rev-list --merges "$BASE".."$PAUSE")" && test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")" && test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')" && git merge-base --is-ancestor "$RESUME" HEAD && MR="$(git rev-list --merges "$RESUME"..HEAD)" && ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P" && git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )`
  - It fails closed until both lines exist.
  - It refuses a merge in segment 1, a merge segment whose first parent is not the pause, and a merge segment that names any path outside lms's 21.
  - After the resume base, it tolerates only no-op merges, as ruling 1 does.
- **The gate (18-19 Task 3).** The wrapper runs a ruled copy of `18-gate-static.sh`, which 18-19's executor writes in the scratchpad. The copy differs only in three places:
  - `segments` takes the substitution above;
  - `owned-tests` and `protected-paths` read the union of segment 1 (`"$BASE".."$PAUSE"`) and segment 2 (`"$RESUME"..HEAD`) wherever they read `"$BASE"..HEAD`.

  Every other group reads the whole span from `"$BASE"`, because the merge segment touches none of its paths. The executor proves the copy with a diff that shows only those groups changed. The wrapper first proves, as written, that the frozen script is the base's copy, unchanged.
- **A further content-bringing upstream merge** during Phase 18 fails this check closed and needs a new ruling here before the next 18 plan.

**E-6. 18-05's close (2026-11-19).**
- 18-05's decisions 14 to 18 are confirmed.
- T-b was measured and failed: 9.2.4's core row and header modules import the per-feature utils, so they stay in the shared chunk whatever entry the grid uses. T-a is therefore E-1's fix. The requests route reads 282,552 bytes, the shared TanStack chunk 22,405 gzip off its first load, and `/app/risks` has 5,120 bytes left.
- E-1's measuring rule binds every later web plan: before each GREEN that touches a module they share, measure the requests route, `/app/risks` and the Risks route.

**E-7. The rebase of 18-06 onto `origin/csrm` (2026-11-21).**
- `origin/csrm` gained `e60eb20c` (PR #58, "Completed 18-05 now"): a merge whose parents are `666157e8` (main, already an ancestor) and `2344afc5`, the last pushed Phase 18 commit. Its tree is byte-identical to `2344afc5`'s, so it brings no content.
- The branch had diverged: 9 unpushed 18-06 commits against that one merge. On the operator's instruction ("Rebase onto upstream"), the pilot rebased the 9 onto `e60eb20c`. It was conflict-free, and each rebased commit's tree is byte-identical to its original (`git diff` empty for every pair), so 18-06's verifies and their counts stand unchanged.
- The SHA map, original → rebased: `95c41dce`→`1172bbd8`, `caff158a`→`bf0f151b`, `b83c29b1`→`197ecec0`, `9d234d0f`→`c408473b`, `703b4643`→`6c67364c`, `fa921c4b`→`48ad435f`, `06be591f`→`3d9223ce`, `9267efd7`→`206fa5ac`, `56f1fc58`→`0f371c9b`. 18-06's SUMMARY cites the rebased SHAs and this map.
- E-5's `segments` check passes as written: `e60eb20c` is the only merge after the resume base, and it is a no-op against `2344afc5`. No new ruling under E-5's last bullet is needed.

**E-8. 18-06 to 18-08's close, and 18-08's file copy (2026-11-21).**
- **The copy stop (18-08's decision 7): approved as written, as 18-UI-SPEC pilot amendment 17.** The pilot checked each string against 19-UI-SPEC §3.4's template rules (`{singular}` is the JDL record noun, and the blank-cell sentences take that form), §9.1's hints, X-11's marker name and the date converter's approved message. No new voice or vocabulary is introduced, so no rework is needed before 18-09 serves the files. The interface copy guard's approved copy takes these strings in the plan that first serves them (18-09), as amendment 7's rule says.
- **18-06's decisions 1 to 14 are confirmed.** Its deviations 1 to 6 are accepted. The missing `risk-editor.test.tsx` RED and GREEN logs are noted: run 2's 321 passes cover the fix.
- **18-07's decisions 1 to 14 are confirmed.**
  - Decision 4's API sentence, "CSRM risk table changes require a human Security Analyst.", is API text in the established human-only form, not UI copy.
  - Decision 13 keeps the bulk save human-only. The agent role is refused, which suits "AI output is advisory".
  - Deviation 1 is accepted with a note. E-1 was not measured before T1's GREEN; the measurement before T3's GREEN, on a tree that held T1, was within every limit. The rule stands for every later plan, and 18-08 kept it.
- **18-08's decisions 1 to 6 and 8 to 18 are confirmed.**
  - Decision 4: `executiveApprover` is importable. That names the approver; it doesn't approve. Acceptance stays with the owner's and approver's own acts in 17.1.
  - Deviations 1 to 6 are accepted. Deviation 2: Phase 19's ISO CSV dates win over the plan's text, as amendment 17 records. Deviation 3: the 409 is G-6 decision 3.
- Resume: 18-09.

**E-9. 18-09 to 18-11's close, and 18-12 Task 4's copy stop (2026-11-21).**
- **The copy stop: option (a), approved as 18-UI-SPEC pilot amendment 18.** §3.2 already approves the bulk acts, so the pilot gives them their plural words, mirroring Phase 16 §6.1 and §6.2 sentence for sentence. One selected risk keeps the single-risk copy unchanged.
  - Phase 12 has no result copy for a multi-cell confirm, so amendment 18 adds the toast. Its refusals reuse the existing field-decision copy.
  - Task 4 loads the popover and the restore code through `next/dynamic`, measured in a scratch build before its GREEN under E-1. The Risks route had 6,070 bytes left and `/app/risks` 4,900; either at its limit is a D-24 stop, not a budget change.
- **The export filter's bound (18-10's out-of-scope finding):** a contract-conformance defect in 18-09, not a design question. `parseRiskTableExportBody` must refuse a `oneOf` filter value longer than the contract's 200, with the same 400 as the other invalid bodies.
  - 18-12's continuation executor fixes it test-first, after Task 4 and before the SUMMARY, as its own RED and GREEN commits (`fix(18-09): …`), with form 6's targeted Strapi list.
  - It changes no contract, content type or route.
- **18-09's decisions 1 to 14 are confirmed.** Decision 2: exact display-name matching for eligible people, with the owner and approver rules applied again at commit. Decision 7: the human-only refusal sentences. Its deviations 1 to 5 are accepted.
- **18-10's decisions 1 to 12 are confirmed.** Decision 5: views are personal by default, and a later policy change unshares nothing; Phase 22 owns that policy. Its deviations 1 and 2 are accepted. The E-1 run that the executor's own edits disturbed was correctly left unscored and rerun.
- **18-11's decisions 1 to 8 (its SUMMARY's 1 to 16) are confirmed.** Decision 1's contract gap, that 18-07's whole-save `RISK_WITHDRAWN` names no risk, goes to Phase 18's verifier as a known limitation: the fallback copy is approved and true, and naming the risk would be a contract change. Its deviations 1 to 6 are accepted.
- **18-12's decisions 1 to 13 are confirmed.** Its deviations 1 to 8 are accepted. Deviation 5: SC1 uses the seeded `Jane Doe`.
- Resume: 18-12 Task 4, then the export-bound fix, then 18-12's SUMMARY and STATE, then 18-13.

**E-10. Phase 18's execution close (2026-11-22).** All 19 plans have SUMMARYs. 18-19's phase gate passed on attempt 2, `EXIT=0`:
- web 9,379;
- Strapi 6,861 passed, 0 failed, 59 skipped;
- Playwright 357 passed, 0 failed, 0 flaky, 40 skipped;
- the ruled static copy `GATE_STATIC_PASSED`, with its diff only in E-5's three groups.

It was pushed at `6a5b9f1f`. The pilot rules on what the worker returned:
- **The gate's guard-test edits** (`a6066863`, `34bc0fd1`, `ba588b72`, `4163b5af`) stand for now. The code review's Strapi-test lane checks each one: every exempt reader's reason and site count, and every "locked in its own suite" claim against a test that exists.
- **18-10's owner lock is not accepted in its gate-fix form.** A `SELECT … FOR UPDATE` on `idambox_users` locks a row that iam's workstream owns. Under PostgreSQL it also blocks any concurrent foreign-key check on that user (the `FOR KEY SHARE` that inserts referencing it take) for the transaction's length.
  - The shared-backend rule asks for the least reach into another workstream's table. The lock becomes a transaction-scoped advisory lock keyed on the owner, for example `SELECT pg_advisory_xact_lock(hashtextextended('csrm.saved-view-owner:' || ?, 0))`, on PostgreSQL only, with the in-process queue unchanged.
  - It touches no table, so iam's write guard has nothing to read. The fix is test-first, in the post-execution pass's backend group.
- **W-1 to W-5 are confirmed.** The review checks W-4's retired cases against their named covers.
- **The copy:**
  - 18-13's sentence is confirmed, as G-6 record 3's approved text, and is entered as amendment 19;
  - 18-14's decision 3, the X4 reuse, is confirmed;
  - §9.2's singular takes amendment 19's form, test-first, in the post-execution pass.
- **The product gaps go into the code review as findings to dispose of.** Two are defects against the UI-SPEC and are fixed:
  - the Standard view drops `Decision` while a round is open (§12, :442: "the `Decision` column is in the default columns");
  - `?risks=withdrawn#risk-{id}` lands on Withdrawn without opening the sheet.

  The views `Owners and dates` and `Acceptance` (:400 and :401) name `Executive approver`, so the missing column is a gap to close too. If closing it needs the analyst read to serve a field it doesn't serve today, that is a contract change: a dated amendment to the G-6 record, stopping at the pilot's approval. The sheet's missing `Show in AI proposals` link and the phones' assessment-wide AI acts are disposed of against the UI-SPEC in the review's disposition, with a recommendation.
- **Process, binding from Phase 20:** every plan's pre-commit Strapi run includes the repository-wide static guards that form 6's targeted lists missed (`active-risk-readers`, `acceptance-rounds`' route classification, `assessment-workflow`'s pins, `contest-points-static` and iam's `iam-write-discipline`), so no gap waits for the phase gate. Each phase's plan check carries it.
- **The budget:** the Risks route has 793 bytes left. Any post-execution fix that grows it must load its code on demand first. At the limit it is a D-24 stop, never a budget change.
- **The remaining executor decisions** in 18-12 to 18-19's SUMMARYs are confirmed at the phase's close, except any that the code review disputes. Those go into the disposition.

**E-11. Phase 18's code review disposition (2026-11-22).** The review is `18-REVIEW.md` (`7ca30886`): 110 findings (2 Critical, 49 Warning, 59 Info) from eight lanes. The worker re-checked 28 claims and refuted none. The pilot approves the worker's disposition proposal and its six fix groups (B, S, W1, W2, W3, E), run one at a time in that order. On the findings that needed a ruling:
- **R1 to R5 are contract changes, approved in principle as the worker recommends.**
  - The B group writes each one first as a dated amendment to its `docs/contract-gaps/` record, naming the workstreams that read the type. It then stops at one G-6 checkpoint for the pilot's approval of the exact text, before any of them is built.
  - **R1 (BS-03):** the Security Analyst Agent can't set or change a rating override or its reason. The PATCH and the create return 403. An override is a human judgement, and AI output stays advisory.
  - **R2 (BB-02):** 255 on the two category fields, and 65,535 for long text on `risk_changes`.
  - **R3 (BI-02):** additive `oldText` and `newText` on the import preview's changes, so the maker-checker review reads names, not ids.
  - **R4 (TS-01):** a 409 `ASSESSMENT_RISK_LIMIT` on the single create and on the AI accept, which counts risks as the bulk paths do. X1's approved line covers the copy.
  - **R5 (TS-06):** the cell and conflict lists are served up to their first 5,000.
  - Each stays backward compatible for every caller that exists today. These endpoints have only csrm callers; the records confirm it.
- **R6 to R8: 18-UI-SPEC pilot amendment 20,** with the pilot's own text.
- **R9:** add the sheet's `Show in AI proposals`, loaded on demand, with no new words.
- **R10:** no assessment-wide AI acts on phones (§11 is explicit, and the Overview offers them). Fix the trigger's `max-md:hidden`.
- **R11:** TE-05's e2e probes of Phase 18's writes are deferred to Phase 20 (the helper is frozen). The pilot carries them to Phase 20's plan check.
- **R12:** a dated line in record 3 naming the showcase's lines 138 to 151.
- **R13:** the static-guard list is computed by grep and carried to Phase 20's plan check, with E-10's process rule.
- **R14, the Risks route's 793 bytes:**
  - every fix that touches the first load tries on-demand loading first;
  - first-load growth is allowed only in the order E-10's items, then accessibility, then state defects;
  - there is a 150-byte floor, below which it is a D-24 stop;
  - WG-17 is built only if 300 bytes or more remain.
- **R15:** the 12 disputed executor decisions are reversed as the review recommends. Every other executor decision in 18-12 to 18-19 is confirmed.
- **The two Criticals:**
  - BS-01: trim before the not-sent compare, and store the trimmed value;
  - WR-01: the sheet keeps each field's base from the read the analyst edited.

  Both are fixed test-first in B and W3, and each RED reproduces the silent overwrite.
- **Then,** after E: `verify:post` (SECURITY, VALIDATION and UI-REVIEW, as 17.2 ran them), the verifier, and the final full gate in dev mode through the ruled gate copy.

**E-12. The G-6 approval of R1 to R5 (2026-11-22).** The pilot approves, as written, the five code-review amendments that group B wrote in `5099c7eb`:
- R1, in `phase-18-risk-scales-and-rating-override.md`;
- R2 to R5, in `phase-18-bulk-risk-changes-and-import.md`.

The approval lines are in the records, in the pilot's commit. The executor's four decisions are confirmed:
1. **R1's one refusal after the lock:** a departing rating with no reason, resolved against a person's stored reason. Without it the agent could move a person's override, and the analyst scope is role-wide, so the order reveals nothing.
2. **R3's web parser** is widened in B's commit that serves `oldText` and `newText`. W1 builds the Review display.
3. **BS-02's downstream readers** (`acceptance-rounds.ts`, `risk-decisions.ts`, `acceptance-projection.ts`, `readiness.ts`) move to `scaleLabel` in B part 2, so every check agrees.
4. **The four smaller choices,** as written: BI-06's 64 MiB, BB-05's 10-page cap, BI-01's constant reads, and BI-03's `CLEAR_REQUIRED`.

Known limitation, recorded for the verifier: the single update's and the create's text fields keep their pre-Phase 18 checks (R2's "a separate decision"). A category over 255 characters there remains a PostgreSQL 500, as it was before Phase 18.


**E-13. Phase 18's close (2026-11-23).** The post-execution pass is complete. The final full gate passed on attempt 1 at `03e7edcf` (`$S/18-post/final-gate-1.log`, `EXIT=0`):
- `GATE_STATIC_PASSED`;
- web 9,526;
- Strapi 6,915 passed, 0 failed, 59 skipped;
- Playwright 359 passed, 0 failed, 0 flaky, 40 skipped;
- the Risks route at 299,398, 452 bytes above R14's floor.

`18-VERIFICATION.md` reads `passed` (162/164). `18-SECURITY.md` has 76 of 76 closed, `18-VALIDATION.md` is Nyquist-compliant, and `18-REVIEW-DISPOSITION.md` has 110 findings with 0 open. The pilot rules on what the worker returned:
- **U-04:** recorded as the contract (amendment 21), at no cost.
- **U-05:** `Column options for {header}` is approved (amendment 21). Building it costs about 15 first-load bytes on a route 452 bytes above its floor, and it would need another full gate. So it is carried, with W3's decision 6 (the WR-18 skip link shown where its target is absent), to the first later unit that touches the grid's header or the skip link. If no Phase 20 to 22 plan does, it becomes a quick task before the milestone's final gate. Each is measured under E-1, test-first.
- **AR-18-05:** W1's decision 3 is confirmed. One paste resolve makes at most 2,000 read-only lookups. They are bounded, Security-Analyst-only and inside a human act, and `18-SECURITY.md` records it as an accepted risk.
- **The flagged executor decisions are confirmed:**
  - B2's deviation 4 and its decisions 2, 4 and 5;
  - W1's decision 8 and deviation 1;
  - W2's decision 9;
  - W3's decision 6, carried as above;
  - E's decision 1 and group F's +32 bytes. They were outside R14's list, but each fixed a real defect within the floor;
  - group U's decisions 1 and 3 to 8.
- **The missed lms-fixed-input stop** (W2's `globals.css`, E's `helpers/focus.ts`): the worker caught it at `verify:post`, and group U restored both files byte for byte, so lms's inputs and digests are unchanged. The lesson binds Phases 20 to 22: every group and plan runs the ruled static gate's `lms-fixed-inputs` and `e2e-helpers` checks before its last commit.
- **Known limitations,** recorded in VERIFICATION.md and carried to the operator's report:
  - E-12's single-update and create text bounds;
  - R-08-37's PostgreSQL-only lock, which no suite runs;
  - V-02, the bulk popover's loading state, which has no test;
  - WG-05's bar half, which has only a unit proof;
  - the two browser checks for the operator's UAT: the 4,000-character statement, and pasting from desktop Excel and SharePoint.
- **Carried to Phase 20's fresh plan check:**
  - R11's probes, E's note in the disposition, with `journey-guards.ts` unfrozen in that plan's scope;
  - R13's guard grep, widened to every `"src/` join form;
  - E-10's process rule;
  - the items under "Carried to Phase 20's fresh plan check" in STATE (R14 at 20-23, N2 at 20-18, `treatmentResolveDate` at 20-09, F-I5, and Phase 11's re-deferrals);
  - 18-01's decision 4: the override reasons in the released export's `Risks` sheet and the A4 report.

Phase 18 is complete.
