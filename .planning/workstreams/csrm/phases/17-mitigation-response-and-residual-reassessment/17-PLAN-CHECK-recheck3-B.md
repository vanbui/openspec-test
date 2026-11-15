# Phase 17 plan check, iteration 2, re-check round 3: lane B (17-06 to 17-10)

- **Lane:** B (re-check round 3), read-only `gsd-plan-checker`, `--ws csrm`
- **Plans:** 17-06, 17-07, 17-08, 17-09, 17-10
- **HEAD:** `22b87a55` (code at `a3695eb9` plus quick task 261106-j9v's spec edit `4fcf5a6d`)
- **Date:** 2026-11-06
- **Verdict: ISSUES FOUND.** 1 blocker (17-09), 1 warning (17-10), 2 info. Every round-2 finding (R2B-B1, R2B-B2, R2B-W1, R2B-W2, R2B-I1) is resolved against the code at HEAD.

## Probes

- `verify plan-structure --ws csrm`: valid, 0 errors and 0 warnings for all five (tasks 3/3/3/3/4). `frontmatter validate --schema plan`: valid for all five.
- `extract-automated.cjs` to `$S/rc3B/auto`: 16 commands. `/bin/bash -n`: 16 of 16 pass.
- `portability-probe.sh`: bash-4-only 0, GNU-only 0, Windows-only 0. One `wc -l` (17-10 Task 4) compared with `-eq`, which is portable. `HITS=$(grep -rn … || test $? -eq 1)` in 17-10 Task 4 behaves the same under GNU and BSD grep. The acceptance commands (17-10 Task 1's `node -e` stage-key check, the `git grep` greps) are portable.
- Every hard-rules block in the five plans carries the round-3 shell rule, the portable listener probe, M1, M2 and M7.

## Resolution of the round-2 findings

| Finding | Status | Evidence at HEAD |
| --- | --- | --- |
| R2B-B1 | RESOLVED | All the pins hold at the cited lines. `contract-catalogue.integration.test.ts` has `:1004-1008` (`["completed","current","future"]`), `:1281`, `:1282` (loop), `:1285`, `:1337` and `:1367`. The web parity test has `:1034`, `:1252` and `:1258-1262` (the eight literal keys). All are named in "The pins of the widened vocabulary", in Task 1's `<files>` and `files_modified`, and in the vitest (`src/features/contract-response-parity.test.ts`). **Dry run** (`$S/rc3B/widen.cjs`): I applied the Contract decision's widening to an in-memory copy of the spec and evaluated the restated pins (step states with `skipped` last; keys, shape, required and open for the four-holder counts; both holder parameters; item and next-action holders; 9 stage keys). 9 of 9 PASS. The verify's gates fit HEAD. `grep -cF` of the four-holder list: the restated file has 5 occurrences (`-ge 4` holds). The three-holder literal occurs in that file only at the five pins, so `test -z` holds once they are restated. In the parity file the three-holder literal is only at `:1034` and `:1252`. |
| R2B-B2 | RESOLVED | `request-schema.ts:280` (strict, three keys) and `:317` (mapping) are named and gated (`participants: statusCountSchema`). `analyst-home.tsx:20`, `own-requests-panel.tsx:9`, `requestor-home-presentation.ts:323`, `own-requests-panel.test.tsx:26/32/47/54`, `request-service.test.ts:178/199/213`, `figure-link-audit.test.ts:156/315` and `navigation-counts.test.ts:31` all hold at HEAD and are in Task 1's files. A parser case (`:199`) plus a three-key malformed case are planned. |
| R2B-W1 | RESOLVED | `request-schema.ts:134` `.length(8)` becomes `.length(requestLifecycleStepKeys.length)`. The verify refuses `length(8)`, which occurs only at `:134`. |
| R2B-W2 | RESOLVED | 17-07 :135 defines `participantsOf` as the one enumeration. 17-09 Task 1 GREEN (rounds) and Task 3 GREEN (analyst detail) both derive from it and name the ban on a requestor compare. `released-read-ownership-scan.unit.test.js` is in 17-09-1 and 17-09-3 (and 17-07-1/2, 17-08-1/2). |
| R2B-I1 | RESOLVED | 17-07 :134 has `/[!=]==\s*[\w$?.]*\.requestorId\b/u`. **Dry run** (`$S/rc3B/scan.cjs`, the three existing predicates plus the new two and the link): `p === input.facts.requestorId`, `x !== facts?.requestorId` and `facts.requestorId === personId` match, while `requestorId === null` and `row.requestorId;` do not. Over HEAD's scanned directories the only hits are in `released-assessment-read.ts` (`:119` link, `:139`, `:167`), so the widened scan has no offender today. |

## Delta check (`861b3010..HEAD`), plan by plan

- **All five:** "Checked against HEAD" restated at `a3695eb9`, with the lms Phase 3 and demo facts. No plan cites a moved line of `helpers/requests.ts`, `development-fixture-subjects.ts`, the realm, `index.ts` or `docker/README.md`. No verify reads `playwright.config.ts` or `next.config.ts`. 17-10 Task 4's only base diff is the conformance spec.
- **17-06:** `seed-risk-register-workflow.ts` and `seed-analyst-insights.ts` are unchanged since `861b3010`. No lms, iam or demo test reads them. The iam owner tests (`iam-scim-*`, `iam-human-selectors`) write owners through the Document Service, not the analyst guard. The showcase's owner is Jane (`helpers/assessment-release.ts:4-5`), never the assigned Bob, so the G-11 rule leaves `02-assessment.spec.ts` working.
- **17-07 / 17-08:** `strapi-http-harness.ts`, `matrix-provenance.ts`, `fixtures/authorization-matrix.ts` and `export-views.ts` are unchanged since `861b3010`. The only new helper is `lms-domain-runtime.ts`. `seedParticipantFixtures` is additive. The iam/lms harness users (`iam-human-selectors`, `lms-effective-access`, `lms-transport-identity`) pin no count it changes. No lms or demo test reads either export vocabulary.
- **17-09:** `lms-transport-identity.unit.test.ts` at HEAD has `:153` 20 routes, `:160` 114 and `:165` 132, as cited, and decision 15 is applied correctly. **But** `lms-transport-contract.unit.test.ts` (lms 02-07, `42db2505`) also binds 17-09: see R3B-B1. Readiness's two new keys are vacuously met with no round, so the showcase's `All release requirements are met` and `Release assessment` still hold.
- **17-10:**
  - Every line in the round-3 sweep holds at HEAD: `request-lifecycle.ts:57` and `:119`; `my-requests.ts:48`, `:91`, `:160-164`, `:218`, `:239`, `:282` and `:301-302`; `request-status-summary.ts:20` and `:78`; `controllers/…:298`; `collection-scope.ts:422` and `:433-434`; `request-status-summary.integration.test.ts:24`, `:34`, `:107`, `:113`, `:136` and `:172-174`; `request-status-summary.unit.test.ts:44`; `my-requests.integration.test.ts:228`, `:232` and `:242`; `request-workflow.integration.test.ts:388`; `request-lifecycle.unit.test.ts:8`, `:28`, `:32-34`, `:123`, `:139-145` and `:183`; `request-table.test.tsx:241-246`; stepper test `:67` and `:100`; `request-service.ts:244-249`.
  - **Fresh sweep** (`$S/rc3B/sweep.txt`, 251 hits over `apps/backend/{tests,src}`, `apps/csrm/{src,e2e,app}`, `packages` and `scripts`, including `e2e/showcase/**` and `tests/lms-*`). Every hit in a file the plan does not name is a request *status* (`risk-assessment-drafted`) or an unrelated `toHaveLength(8)`. There is no unnamed holder list, three-key count, step-state list or eight-step array. The showcase has no holder, step or Home-section assertion. `tsconfig.json` includes `**/*.ts`, so typecheck covers e2e, and the showcase imports nothing 17-10 changes. Every spec description naming the holders lies inside the six before-imaged keys.
  - **Task 4 against `4fcf5a6d`:** the quick task's hunks start at `:290` and `:304`. `:217-258`, `:229` (region), `:231` (headings) and `:250-257` (`viewAllOf` and the totals) hold, so there is no collision. `UX08_ANALYST_OWN_REQUESTS` (`:264-288`) addresses rows by name, so the new `With other participants` row does not break it. The conformance diff (`:207`, `:209`) gives exactly 4 changed lines, each matching the case-insensitive `with (the security analyst|others)`.

## New findings

### Blocker

**R3B-B1. 17-09 Task 3 runs the full Strapi suite before committing the two new paths, and lms's `lms-transport-contract.unit.test.ts` fails on the uncommitted spec (the same defect lane C found for 17-11, 17-13 and 17-15 in R3C-B1 to B3).**

- **Required property:** a verify passes on a correct implementation, on either host.
- **Evidence:**
  - `lms-transport-contract.unit.test.ts:15` loads `git show HEAD:docs/references/specification.json`, and its third test asserts `Object.keys(specification.paths)` deep-equals the HEAD copy.
  - 17-09 Task 3 GREEN (:275) publishes `/v1/risk_assessments/{assessmentId}/response_rounds` and `…/{roundNumber}/close`, then runs "the full Strapi suite", then "Commit as `feat(17-09)…`".
  - 17-09-3's `<automated>` ends with `pnpm --dir apps/backend test` and has no clean-tree step, so it runs on the uncommitted tree.
  - No Phase 17 plan names `lms-transport-contract` (0 hits in 17-06 to 17-10).
- **Dry run** (`$S/rc3B/sim`, a shared clone; `$S/rc3B/keys.cjs` is the test's check): with one round path inserted after `/v1/risk_assessments/{assessmentId}`, the uncommitted tree gives `KEYS_DIFFER`. After the commit it gives `KEYS_EQUAL`.
- **Minimal fix (17-09 Task 3):**
  - Commit the contract change before the verify runs the full suite, and run the verify on the committed tree (only the ledger dirty, M2), as lane C prescribes.
  - Add one sentence to the sweep's pins: `lms-transport-contract.unit.test.ts` compares path keys with `HEAD` and is green only after the commit, so it stays unedited.
  - Update row 17-09-03. 17-06, 17-07, 17-08 and 17-10 add no path, so they are unaffected.

### Warning

**R3B-W1. The export's About sheet keeps `Awaiting Requestor` after 17-10 renames the queue (17-10 Task 3; UI-D15).**

- **Evidence:** `apps/backend/src/csrm/exports/export-views.ts:327-334` is `REVIEW_QUEUE_LABELS`, commented "The queue's chip words (features/assessments/assessment-list.tsx), for the About sheet", with `"awaiting-requestor": "Awaiting Requestor"`. It is printed as the `Queue` row at `:396`. 17-10 changes `assessment-list.tsx:227` and the dashboard, and its acceptance greps only `apps/csrm/src`. No Phase 17 plan names `REVIEW_QUEUE_LABELS`. No test pins the word, so nothing fails, but an exported queue's About sheet contradicts the screen it mirrors.
- **Fix:** in 17-10 Task 2 (a Strapi task), set `export-views.ts:330` to `Awaiting the business` and add the file to `files_modified`. Widen Task 3's acceptance to `git grep -n "Awaiting Requestor" -- apps/csrm/src apps/backend/src` prints nothing.

### Info

- **R3B-I1 (17-10).** "`navigation-counts.test.ts:31`'s helper takes and returns the four-key parsed shape (its cases are unchanged)" cannot both hold under typecheck, which covers tests: the cases at `:57-161` pass three keys. Say instead that the helper takes the three keys it is given and returns them with `participants: 0`.
- **R3B-I2 (17-07/17-09).** `participantsOf` orders other owners by their first owned risk's number (17-07 :135), while 17-09's analyst detail sorts them by display name. That is consistent, since 17-09 re-sorts, but state in 17-09 that the re-sort is deliberate.

```yaml
issues:
  - plan: "17-09"
    dimension: verification_derivation
    severity: blocker
    required_property: "A verify passes on a correct implementation on either host"
    description: "Task 3 publishes two new paths and runs the full Strapi suite before its feat commit; lms-transport-contract.unit.test.ts:15 compares Object.keys(spec.paths) with git show HEAD's, so the suite fails pre-commit (dry run: KEYS_DIFFER, then KEYS_EQUAL after commit); no plan names the test"
    fix_hint: "Commit the contract change before the full-suite verify and run it on the committed tree (M2); name lms-transport-contract in the sweep as green only after the commit; update row 17-09-03"
  - plan: "17-10"
    dimension: task_completeness
    severity: warning
    required_property: "Every surface that prints the renamed queue word follows UI-D15"
    description: "export-views.ts:330 REVIEW_QUEUE_LABELS keeps 'Awaiting Requestor' (printed on the About sheet at :396) while assessment-list.tsx and the dashboard become 'Awaiting the business'; the acceptance greps only apps/csrm/src"
    fix_hint: "Change export-views.ts:330 in Task 2, add it to files_modified, widen the Awaiting Requestor grep to apps/backend/src"
  - plan: "17-10"
    dimension: task_completeness
    severity: info
    required_property: "Each named fixture edit is satisfiable under typecheck"
    description: "navigation-counts.test.ts:31 helper 'takes the four-key shape' while its three-key cases stay unchanged"
    fix_hint: "The helper takes three keys and returns them with participants: 0"
  - plan: "17-09"
    dimension: key_links_planned
    severity: info
    required_property: "Participant ordering is stated once"
    description: "participantsOf orders owners by first risk number; the analyst detail re-sorts by display name"
    fix_hint: "Say the re-sort is deliberate"
```
