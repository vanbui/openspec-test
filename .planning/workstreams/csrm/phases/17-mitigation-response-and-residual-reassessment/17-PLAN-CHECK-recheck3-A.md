# Phase 17 plan check, iteration 2, re-check round 3: lane A (17-01 to 17-05)

- **Lane:** A (re-check round 3), read-only `gsd-plan-checker`, `--ws csrm`
- **Plans:** 17-01, 17-02, 17-03, 17-04, 17-05
- **HEAD:** `22b87a55` (code at `a3695eb9` plus quick task 261106-j9v's spec edit)
- **Date:** 2026-11-06
- **Verdict: ISSUES FOUND: 0 blockers, 1 warning, 3 info.** No lane-A verify fails on a correct implementation, on either host. Every check that reads the base fails closed today. Decision 18 cannot run without the pilot's line. The one warning is a scope proof of lms's test that exists only in prose until the phase gate.

## 1. Probes

- `verify plan-structure`: all five plans are valid, with 0 errors and 0 warnings (tasks 3, 2, 3, 3, 3). `frontmatter validate --schema plan`: all five are valid.
- I extracted the commands with `extract-automated.cjs` to `$S/rc3A/auto/`. All 13 lane-A `<automated>` commands pass `/bin/bash -n` (bash 3.2).
- `portability-probe.sh` over the 13 commands: 0 in every class (bash-4-only, GNU-only, Windows-only, `wc -l`, netstat).
- The same probe over the five plan files: 50 hits. All of them fall on the shared hard-rule line (17-01:151, 17-02:129, 17-03:143, 17-04:140, 17-05:143), which names the forbidden constructs, and on the listener-probe line (one per plan), which names `netstat` as forbidden. No acceptance command uses a forbidden construct.
- Constructs a grep cannot see, all checked:
  - `cut -d= -f2 | head -n 1`, `sed -n '/^## Approval/,$p'`, `grep -oE`, `LC_ALL=C sort | tr`, `git diff --minimal --numstat | cut -f2` and `tr -d ');'` behave the same with BSD and GNU tools.
  - Every compare of git output reads a variable captured first.
  - The curly apostrophe term in 17-01-1 is a plain byte match under `grep -F`.
  - CRLF records pass, because the checks match prefixes or substrings, never the end of a line.
- Run now under `/bin/bash` with BSD tools, 17-01-1, 17-01-2 and 17-02-2 exit 1: `17-PLAN-CHECK.md` has no `^PHASE_17_BASE=` line, so they fail closed. 17-02-1's decision-18 check exits 1 on today's file. A simulated pilot line, `- **Decision 18:** approved by the pilot on 2026-11-07 …`, exits 0.

## 2. Round-2 findings

| Finding | Status |
| --- | --- |
| R2A-I1 (no base line) | Still open, and now the pilot's task (ruling 1). Every check fails closed (section 1). |
| R2A-I2 (decision 14 not listed) | The plans cite ruling 14 as approved on 2026-11-06. `17-PLAN-CHECK.md`'s list still ends at 13 (see R3A-I3). |
| R2A-I3 (static tokens) | No change needed; unchanged. |

## 3. Delta check, plan by plan

### 17-01

- **Position (10) (17-01:144)** is consistent with ruling 2:
  - the entry after Bob's;
  - "Jane, Bob and Riley for CSRM";
  - Riley's realm user in Jane's shape, after Bob's;
  - no flag, `.env` or realm-setting change.
- **iam's realm pin** is current at HEAD. I recomputed the test's canonical digest of the realm without `smtpServer` and got `218dcc4f…`, which equals `journey-seed.test.mjs:54`. lms `cf6af1c5` was the last to re-pin it.
- **lms's two readers** are named: `lms-token-binding.unit.test.ts` reads clients only, and `lms-domain-development-people.integration.test.ts` has its count at `:61`. Decision 18 is "open … as the pilot records it".
- **Ruling 13 (corrected)** is respected: decision 18's edit stays conditional and gate-checked. Rulings 14 and 15 are stated as approved, in positions (2) and (8).
- **Task 1's R2 term list** now includes `lms-domain-development-people.integration.test.ts`.
- **The greps**, re-run under `/bin/bash` with BSD grep at HEAD (`$S/rc3A/greps.sh`):
  - grep A: 42 files over iam and 51 over lms;
  - grep B: nothing over either (exit 1);
  - direct callers: 4 files, exactly those the plan names.
  - iam's call sites `:73`, `:79`, `:162`, `:171`, `:67-70` and `:116-140` hold.
- **The base** is read anchored with `test -n` and `cat-file` (M6), and the plan never derives it from `git log`.
- **The checkpoint (17-01:253)** lists decisions 1 to 15 as ruled on 2026-11-06 and 16 to 20 "as the pilot has ruled it or still pending", with 18 named.
- **Line anchors** hold: `released-assessment-read.ts:109`, `:160`, `:176`; `request-assignment-policy.ts:111`, `:113`; `active-risk.ts:20`.

### 17-02

- **Facts, checked at HEAD:**
  - fixture `:14-21`, with lms `:17-20`, the comment at `:6`;
  - realm users: Jane `:20-36`, Bob `:37-53`, lms `:54-121`, service account `:122`, seven in all;
  - README rows `:414-419`, `:432-433`, `:449`, `:453`;
  - `keycloak-identity.unit.test.ts:304-313` (the loop at `:311`);
  - `seed-assessment-navigation-lifecycle.ts:60-86` (gated at `:61`);
  - `seed-csrm-data.ts:1126-1157` (Jane's `$or`, the conflict, the guarded update);
  - `production-hardening.spec.ts:600`.
- **The exception text (17-02:113)** is ruling 2 word for word: the entry, the comment edit, Jane's shape, the password `riley`, "nothing else in either", no flag, `.env` or realm change, Keycloak never started.
- **Decision 18 fails safe:**
  - The `<precondition>` (:153) and the verify's first check grep `^- Decision 18: approved by the pilot on <date>` after `tr -d '*'`, case-insensitively.
  - The RED commit is also behind the precondition ("change nothing").
  - The alternative rulings are planning revisions.
  - The hard rule (:139) limits the edit to the one count line.
- **The recommendation (`:61` from 7 to 8, nothing else) is complete.** I read the lms file in full (183 lines):
  - `:57-66`: `realm.users.length` is the only count. The id loop covers lms's four people only, so Riley leaves it green.
  - `:68-78`: the showcase `renderRealm` keeps only personas and service accounts (`docker/showcase/lib.mjs:137-142`), so Riley never appears.
  - `:80-133` ("with CSRM seeded and development identity on"): it boots with `IDAMBOX_SEED_CSRM` and the development identity on, so Riley's seed runs (`index.ts:111`, before the lms seeds at `:113-115`). Nothing there counts users or roles:
    - roles are read per person;
    - `janeAndBob` filters by the two emails;
    - the repeat-seed compare reruns only lms's development seed;
    - the dual-person test looks up `Security Analyst Agent`.
  - lms's `$or` lookup (`seed-lms-development-data.ts:74`) uses lms's own emails, usernames and subjects, disjoint from Riley's `…e03`.
  - `:135-183`: CSRM seeds off, or Jane and Bob by email only, so Riley is not involved.
- **No other iam- or lms-owned test pins the realm user count, the fixture map or the harness identities.** I grepped for `realm.users`, `DEVELOPMENT_FIXTURE_SUBJECTS`, user counts and identity enumeration over `lms-*`, `iam-*`, `demo-*` and `keycloak-*`. `docker/midpoint/e2e/journey.mjs` reads only `realm.realm`.
- **Running the lms file last is sound.** The harness compiles Strapi to `apps/backend/dist` (`strapi-http-harness.ts:935`) before any earlier file in that run reads it. The file's synchronous `:47` and `:57` tests require the dist seeder, so they need a dist built before them, and the order provides it. The full suite's `tsc` builds dist first anyway.
- **Acceptance:** the Keycloak path check and the `numstat` additions-only check are portable. For the lms file, the scope proof is prose only (R3A-W1).

### 17-03 to 17-05

- **New content types:**
  - `iam-database-invariants.integration.test.ts:93-100`'s legacy app removes `identity-source`, `idambox-job` and `lms-*`, and keeps every `csrm-*` API. The three new types relate only to `csrm-assessment`, `idambox-user`, `csrm-risk` and `csrm-control-implementation`, so it still boots.
  - The relations are unidirectional, so `lms-domain-class` "IdamBox User schema is unchanged" (`:152-158`), `lms-domain-people:123-126` and `lms-domain-model:104-107` hold.
  - `lms-domain-model` and `lms-domain-boot` enumerate `lms-` APIs only.
  - The lms boot steps (`ensureLmsDatabaseInvariants`, `ensureLmsIndexes`, `registerLmsModel`) list only lms UIDs.
- **Catalogue:**
  - lms's Function and FunctionApi counts (15 and 38, and 26 URLs) are scoped to the lms application.
  - `lms-role-migration` uses `withoutNewFunctions`.
  - `demo-reference-data.unit.test.ts` pins risk types only.
- **Contract facts:**
  - `AssessmentWorkflowErrorResponse` follows `AiProposalDecisionResponse`; `QuestionnaireWorkflowErrorResponse` follows `AssessmentRatingSummaryResponse`; `RiskHistoryEvent` follows `RiskHistoryChanges`; `/v1/users` follows `/v1/controls`.
  - The catalogue has 15 design notes, and both copies are byte-identical.
  - `.api.04` and `.api.11` are `GET:/api/v1/users?search={query}`.
  - The digest-test anchors `:2951` to `:3132` hold.
- **lms's pins at HEAD:** `lms-transport-identity.unit.test.ts:160` is 114 and `:165` is 132. `routes/csrm-assessment.ts` holds 15 double-quoted literals, so 17-05's route raises both counts by one.
- **17-05's lms-count acceptance**, dry-run in a scratch repository (`$S/rc3A/lt`): the correct edit to 115 and 133 exits 0; a lower count exits 1; an extra changed line exits 1.
- **Not new:** `lms-transport-contract.unit.test.ts:56` compares the working-tree paths with HEAD's. It predates `861b3010` and holds after each commit.

## 4. New findings

**R3A-W1 (17-02 Task 1, WARNING).**
- **Property:** ruling 13 and decision 18 require that the lms file's one edit is proved to its scope by the commit that makes it.
- **Evidence:** 17-02:188 states the scope in prose ("holds exactly one removed line … and one added line") with no command. The verify only runs the file, and a wider edit can also pass a test run. `LMS_PEOPLE_COUNT_SCOPE` catches a wider edit only at 17-19. The parallel decision-15 proof (17-05:271) is a command.
- **Fix:** put this command in the acceptance (dry-run in `$S/rc3A/lp`: the correct edit exits 0; a count of 9, an extra changed line or an unchanged file each exit 1; the check lives in `$S/rc3A/lp-acc.sh`):
  - read `BASE` from `17-PLAN-CHECK.md` as in the other acceptance;
  - `F=apps/backend/tests/lms-domain-development-people.integration.test.ts && test -f "$F" && LD="$(git diff "$BASE"..HEAD -- "$F")" && test -n "$LD"`;
  - then take the `^[-+]` lines of `$LD` without the `+++`/`---` headers, after `tr -d '\r'`, and test them equal to exactly two lines: `-  assert.equal(realm.users.length, 7);` and `+  assert.equal(realm.users.length, 8);` (two-space indent).

**R3A-I1 (17-01, info).** 17-01:96 says the base is "the line the worker records", and Task 1's precondition (:176) says "the worker's `PHASE_17_BASE=` line". Ruling 1, 17-01:120 and 17-02:95 say the pilot records it. The checks read the same line either way. **Fix:** say "the pilot" in both places.

**R3A-I2 (17-02, info).** The scope note (17-02:73) says "still 16 files", but `files_modified` lists 17, because the lms test was added this round. **Fix:** restate it as 17 files.

**R3A-I3 (the pilot's records, info).** `17-PLAN-CHECK.md` still holds the pre-ruling decision list:
- decision 2 says "the two local fixture people" becomes "the local fixture people", with the pin at `:52` and "already stale";
- decision 13 says "No csrm unit edits an iam or lms … test";
- there are no decisions 14 to 20, no "The pilot's rulings" section and no base line.

The plans follow the rulings in the brief. The pilot should record the rulings, including the corrected 2 and 13, before the base. This is not a plan defect.

```yaml
issues:
  - {plan: "17-02", dimension: verification_derivation, severity: warning, required_property: "Decision 18's edit to lms's test is proved to its one line by the plan that makes it (ruling 13)", description: "17-02:188 states the lms file's diff scope in prose only; the verify runs the file but cannot see a wider edit; only 17-19's LMS_PEOPLE_COUNT_SCOPE catches it", fix_hint: "Add the dry-run-proven acceptance command: git diff BASE..HEAD of the lms file, its +/- lines without headers equal exactly the -7 and +8 count lines (two-space indent)"}
  - {plan: "17-01", dimension: context_compliance, severity: info, required_property: "Every plan names the pilot as the writer of the PHASE_17_BASE line (ruling 1)", description: "17-01:96 and the Task 1 precondition (:176) say the worker records it; :120 and 17-02 say the pilot", fix_hint: "Replace 'worker' with 'pilot' in both places"}
  - {plan: "17-02", dimension: scope_sanity, severity: info, required_property: "The scope note matches files_modified", description: "The scope note says 16 files; files_modified lists 17 (lms's test added)", fix_hint: "Restate it as 17 files"}
  - {plan: "17-01,17-02,17-05", dimension: context_compliance, severity: info, required_property: "Every ruling a plan cites is recorded in 17-PLAN-CHECK.md", description: "17-PLAN-CHECK.md holds the pre-ruling decision list (old decisions 2 and 13, no 14 to 20, no rulings section, no base line)", fix_hint: "The pilot records rulings 1 to 15 (2 and 13 as corrected), decisions 16 to 20 and PHASE_17_BASE before the base"}
```
