# Phase 17 plan check, iteration 2, re-check round 2: lane B (17-06 to 17-10)

- **Lane:** B (re-check, round 2), read-only `gsd-plan-checker`, `--ws csrm`
- **Plans:** 17-06, 17-07, 17-08, 17-09, 17-10 (round 2 changed 17-07 to 17-10)
- **HEAD:** `ee08dc69` (code at `861b3010`)
- **Date:** 2026-10-26
- **Verdict: ISSUES FOUND.** 2 blockers, 2 warnings and 1 info, all new and all on 17-10, except W2 on 17-09. Every round-1 finding against these plans is resolved (RB-B1 to RB-B3, RB-W1 to RB-W3, RB-I1, RB-I2), and so are the 17-08 sides of RD-B1 and RD-W4, value 5 and the sequential pass's two restated texts. Both blockers have been in 17-10 since before round 2. Round 1 missed them, and RB-B3's fix widened the same contract without catching them.

## Probes

- **`verify plan-structure --ws csrm`:** valid, with 0 errors and 0 warnings, for all five plans (tasks 3/3/3/3/4).
- **`frontmatter validate --schema plan --ws csrm`:** valid for all five.
- **`bash -n`:** passes on all 16 `<automated>` commands, re-extracted with `17-extract-automated.cjs` to `$S/rc2B/auto`.
- **Phase checks:** `check verify-failure-directions 17` is ok, and `check verify-command-paths 17` is not_applicable.
- **Markers:** none of the five plans has `ProgramData`, `e7d0620`, "Written ahead", a literal `PHASE_17_BASE` passed to git, `grep -F` with `-i`, or `! grep` in a command.
- **`17-VALIDATION.md` rows 17-06-01 to 17-10-04 (:147-162)** match the plans' commands and behaviours, including the round-2 quick runs:
  - the ownership scan in 17-07-01, 17-07-02, 17-08-01 and 17-08-02;
  - the two guard unit files in 17-09-01;
  - the `api:check` and contract run in 17-08-02.
- **No round-2 edit broke a verify that passed in round 1.** Every file a changed verify adds exists when that task runs:
  - `assessment-guard.unit.test.js` comes from 17-06;
  - the scan comes from Phase 19;
  - 17-08 Task 2's contract run is backed by the fixture entry the same task adds.

## Resolution of the round-1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| RB-B1 (the guard's unit tests) | RESOLVED | `grep` over `apps/backend/tests/*.unit.test.ts` for the guard, `withAssessmentLock` and `withMutableAssessmentMutation` finds one file, `assessment-workflow.unit.test.ts`. The other hits are false positives: `ai-proposal-decisions.unit.test.ts:5` imports only `AssessmentWorkflowError`, and the rest import risk-proposal modules that do not reach the guard. That file has the guard case (`:664-688`) and two mocked-lock cases, `:581` (call `:622`) and `:690` (call `:710`). Both mocks give `findOne` and `update` only, so the plan's "give their mocked Strapi the read `loadOpenResponseRound` makes" is needed and is stated. 17-09 lists both files in `files_modified` (:27-28) and Task 1 `<files>`, gives every literal `openResponseRound: null` plus one absent-fact case each (:117), runs both by file (:191), and greps both (:200). No 17-01 to 17-08 plan adds another unit test that reaches the guard. 17-05's nomination reaches it through the lock and is covered by the `withAssessmentLock` fact. |
| RB-B2 (the ownership scan) | RESOLVED (W2 is a follow-on) | 17-07 :133 rewrites `THE_ONE_MODULE` (`:16`) as `RULE_MODULES`, with the five pure forms and the SQL link. Dry run below. 17-07 Tasks 1 and 2 and 17-08 Tasks 1 and 2 run it by file. |
| RB-B3 (the stage key) | RESOLVED for the key | 17-10 :129 widens `MyRequestItem.stage.key` and `requestLifecycleStepKeys` (`request-domain.ts:17-20`), so `request-schema.ts:129`, `:132` and `:241` follow. Acceptance :201 checks 9 keys in order. Task 2 checks served values against the spec. No other closed step-key list is missed in `src`: `request-hub.test.tsx` and `request-lifecycle-stepper.test.tsx` derive from the constant, and `collection-scope.ts:434` and `request-lifecycle.ts:31`, `:59` are in 17-10's files. **But** the same widening (holder, `skipped`, the ninth step) breaks pinned tests and one more closed web parser: R2B-B1, R2B-B2, R2B-W1. |
| RB-W1 | RESOLVED | `assessment-service.test.ts` holds `:787-789` and `:799` at HEAD as cited. It is in 17-08's files, and the acceptance (:195) greps both new forms. |
| RB-W2 / value 5 | RESOLVED | At HEAD the two old sentences are in the description verbatim, and the 409 text is `ASSESSMENT_NOT_RELEASED: the analyst can read the assessment, but it is not released, so it cannot be exported`. The predecessor key is `/v1/risk_assessments/export`, which matches the fixture's `after` (17-08 :122). The acceptance (:235) carries `EXPORT_TEXT_FAIL`, and Task 2 now runs `api:check` and the contract file. |
| RB-W3 | RESOLVED | The four `-e` write forms (17-09 :199) match `sharedWithParticipantsBy: actor.documentId` and none of the read forms (`true`, `{ fields`, `{ documentId: { $eq`). |
| RB-I1 | RESOLVED | `actor` stays `requestor`, `analyst` and `none` (17-10 :129), and the acceptance checks it. HEAD's `actor` enum is `["requestor","analyst","none"]`. |
| RB-I2 | RESOLVED | HEAD has `41 + insightOperations.size` at `authorization-matrix.integration.test.ts:287` and the history comment at `:286`. 17-09 :268 greps `44 + …` and `17-09 to 44`. |
| RD-B1 (17-08 side) | RESOLVED | `roundOpenedAt` (`["string","null"]`, `date-time`; the spec is OpenAPI 3.1 and `AssessmentSummary.approvalDate` uses the same form) and `yourResponseDraft` sit in the new schema. The repository, the mounted cases (:175) and `ROUND_PAIR_FAIL` (:194) cover them. |
| RD-W4 (17-08 side) | RESOLVED | The two parsers are kept apart (:115). The anchors exist: `contract-response-parity.test.ts:129` (grandfathered), `:180`, `:301-303` (the five modes) and `:1289-1297` (`STALE_GRANDFATHER`). |
| X-return item 1 (the My texts, the sixth FunctionApi) | RESOLVED | The texts (:116-121) match HEAD's before-texts. `function.my_exports.list_export_api.api.03` is at catalogue `:2691` in both copies. Phase 19's pin is at `contract-catalogue.integration.test.ts:2761-2771` (description `:2770`), asserted by deep-equal at `:2810-2814`, and Task 3 restates both in one commit. `git grep` finds the old description nowhere else outside planning files. `MY_EXPORT_API_FAIL` reads `fx.catalogue[].functionApiId` and `before`, which is the fixture shape 17-03 :125 defines. |

## New findings

### Blockers

**R2B-B1. 17-10 widens five values that csrm's own contract tests pin closed, and names none of the pins (17-10 Task 1; the web parity test leaks to 17-11).**

- **Required property:** every test that pins a value this plan widens is updated in the commit that widens it, and run by that plan.
- **Evidence (Strapi):** `apps/backend/tests/contract-catalogue.integration.test.ts` reads the raw `docs/references/specification.json` (`:1133`) and asserts:
  - `:1004-1008` `PHASE68_LIFECYCLE_STEP_STATES` equals `["completed","current","future"]`. 17-10 adds `skipped`.
  - `:1281` `PHASE11_HOLDER_COUNTS_KEYS` and `:1285` `PHASE11_HOLDER_COUNTS_REQUIRED` each equal `["requestor","analyst","none"]`. 17-10 adds `participants`.
  - `:1337` `PHASE11_MY_REQUESTS_HOLDER_VALUES` (the `/v1/my_requests` holder parameter) and `:1367` `PHASE11_MY_REQUESTS_ITEM_HOLDER` pin the same three values.

  Task 1's verify runs this file by file, so it fails on a correct implementation. These are csrm-owned Phase 6.8 and Phase 11 pins, not the iam- and lms-owned digests, so updating them is in scope; the plan just never says so.
- **Evidence (web):** `apps/csrm/src/features/contract-response-parity.test.ts`:
  - `:1034` pins `MyRequestItem.holder.enum`, and `:1252` pins `AssessmentRequestLifecycleNextAction.holder.enum`, both to the three values.
  - `:1258-1262` builds an eight-step lifecycle and parses it with `request.getRequest`'s parser. Once that parser takes nine steps (R2B-W1), the parse fails.

  The file is not in 17-10's `files_modified`, and no 17-10 vitest runs it: Task 1 runs `src/features/requests src/features/exports`, and Task 3 runs neither it nor `src/features`. The break first shows in 17-11, the next plan that runs it.
- **Dry run:** I applied 17-10's widening to a copy of the spec in memory and evaluated each assertion. All five Strapi pins and the web holder pin FAIL.
- **Minimal fix:** in 17-10 Task 1, name these pins and restate them for the widened values: `skipped` last, `participants` in the order of `requestHolders`, and a nine-key fixture at `:1258` built from `requestLifecycleStepKeys`. Add `contract-response-parity.test.ts` to `files_modified` and Task 1's `<files>`, add `src/features/contract-response-parity.test.ts` to Task 1's vitest, and update row 17-10-01.

**R2B-B2. The web status-summary parser keeps a closed three-key `byHolder`, so it refuses every summary once Task 2 serves `participants` (17-10 Tasks 1 to 3).**

- **Required property:** every web parser of a value the server serves admits it (RB-B3's property, for the holder counts).
- **Evidence:**
  - `apps/csrm/src/features/requests/request-schema.ts:280` is `byHolder: z.object({ requestor, analyst, none }).strict()`, and its mapping at `:317` copies three keys.
  - 17-10 makes `MyRequestHolderCounts.participants` required (:129) and serves `byHolder.participants` (:126, Task 2).
  - With the strict parser, `parseMyRequestStatusSummaryPayload` throws for every Requestor, which breaks the Requestor Home, the analyst's "Your own requests" and the shell's counts (`navigation-counts.ts`).
  - The plan's web list (:129) names `requestHolders`, the step keys, `actor`, the step state and the presentation, but not this parser.
  - Task 3 needs the count ("With other participants {n}"), but its files leave out `analyst-home.tsx` (`:20`, the literal `{ requestor: 0, analyst: 0, none: 0 }`). They also leave out the fixtures typed on the three keys: `request-service.test.ts:178`, `:199`, `:213`; `navigation-counts.test.ts:31`; `figure-link-audit.test.ts:156`, `:315`.
  - No 17-10 vitest exercises a served summary carrying `participants`. The parity test (R2B-B1) would, but 17-10 does not run it.
- **Minimal fix:** in 17-10 Task 1, `request-schema.ts`'s `byHolder` and its mapping gain `participants`, and `OwnRequestHolderCounts` follows. List `analyst-home.tsx` and the typed fixtures, or say they are fixed as typecheck names them and recorded as deviations. Add a parser case: a summary with `byHolder.participants` parses.

### Warnings

**R2B-W1. The lifecycle parser's fixed step count is not named (17-10 Task 1).**

- **Evidence:** `request-schema.ts:134` is `steps: z.array(requestLifecycleStepSchema).length(8)`. 17-10's behaviour ("the lifecycle parser accepts the nine steps") forces the change, but the decision (:129) lists only `:129`, `:132` and `:241`.
- **Fix:** name `:134` (`.length(9)`, or `.length(requestLifecycleStepKeys.length)`) in "Contract" beside the three lines.

**R2B-W2. The widened scan refuses the requestor compare that 17-09's participant enumeration naturally writes, and 17-09 neither says so nor runs the scan (17-09 Tasks 1 and 3).**

- **Required property:** a plan whose code lives under `src/api/csrm-assessment` keeps Phase 19's scan green, and learns early if it does not.
- **Evidence:**
  - 17-07's new forms match a member compare with `.requestorId` (17-07 :133).
  - 17-09 writes, under the scanned directory, "one requested response per participant (the Requestor and each current owner …, one row per person)" in `response-rounds.ts` (:115), and the analyst detail's `participants`, "the Requestor first" (:119), in `assessment-scope.ts`. The obvious code, for example `ownerId === facts.requestorId`, is an offender.
  - **Dry run:** that line in a scratch `response-rounds.ts` is reported as an offender.
  - 17-09 never names the scan. Its Task 1 and Task 3 quick runs do not run it, so the failure first shows in Task 3's 50-minute suite.
  - The same holds for any later plan with code under `src/api/csrm-assessment` (lane C's 17-11 and 17-13).
- **Fix:** 17-09's decision says the participant set and the Requestor-first order come from the participation module, for example `participationOf` per person or a participants helper exported there, never from a hand-written requestor compare. Add `released-read-ownership-scan.unit.test.js` to Task 1's and Task 3's quick runs, and tell lane C the same.

### Info

- **R2B-I1 (17-07).** The new forms catch `p === facts.requestorId` and `facts?.requestorId`. They miss a deeper member on the right (`p === input.facts.requestorId`, because the right-hand prefix class stops at the first dot) and a destructured local. 17-07 :133 already handles the destructured case by instruction. Allowing dots in the right-hand prefix would close the first gap. Advisory.

```yaml
issues:
  - plan: "17-10"
    dimension: verification_derivation
    severity: blocker
    required_property: "Every test that pins a value the plan widens is updated in the same commit and run by the plan"
    description: "contract-catalogue.integration.test.ts :1004-1008 (step states), :1281, :1285 (holder count keys and required), :1337 (my_requests holder parameter) and :1367 (item holder) pin the old values against the raw spec, so Task 1's run fails on a correct implementation; contract-response-parity.test.ts :1034, :1252 (holder enums) and :1258-1262 (an eight-step lifecycle) also fail, are not in files_modified and are not run by 17-10, so they leak to 17-11"
    fix_hint: "Name and restate the pins in Task 1; list the parity test and add it to Task 1's vitest; update row 17-10-01"
  - plan: "17-10"
    dimension: key_links_planned
    severity: blocker
    required_property: "Every web parser of a served value admits it"
    description: "request-schema.ts:280 byHolder is strict with three keys (mapping :317), so the status summary is refused once Task 2 serves participants; analyst-home.tsx:20 and fixtures typed on three keys are not in the plan"
    fix_hint: "Widen byHolder and its mapping in Task 1, list analyst-home.tsx and the fixtures (or name them as deviations), and add a parser case"
  - plan: "17-10"
    dimension: task_completeness
    severity: warning
    required_property: "Every closed web parser the widening reaches is named"
    description: "request-schema.ts:134 steps .length(8) is not in the Contract decision's line list"
    fix_hint: "Name :134 beside :129, :132, :241"
  - plan: "17-09"
    dimension: verification_derivation
    severity: warning
    required_property: "Plans with code under src/api/csrm-assessment keep the widened ownership scan green and run it early"
    description: "The participant enumeration and Requestor-first order invite a .requestorId compare that the scan refuses (dry run confirms); 17-09 neither names the scan nor runs it before Task 3's suite"
    fix_hint: "Derive participants through the participation module; add the scan to Tasks 1 and 3 quick runs; tell lane C the same"
  - plan: "17-07"
    dimension: verification_derivation
    severity: info
    required_property: "The scan's predicates catch a member compare at any depth"
    description: "The right-hand .requestorId form misses input.facts.requestorId"
    fix_hint: "Allow dots in the right-hand prefix"
```

## Dry runs (in `$S/rc2B`, on copies only)

1. **The ownership scan** (`rbb2-scan-sim.cjs`, whose predicates equal 17-07 :133):
   - **HEAD:** 2 pure lines (`:139`, `:167`) and 1 SQL line (`:119`), no offenders. `assessment-participation.ts` is absent today, and 17-03 creates it before 17-07.
   - **Simulated end of 17-08** (filter and in-memory lines deleted, the link only as a constant in the participation module, `participationOf` comparing `facts.requestorId`): 1 pure line and 1 SQL line, so the first test holds; no offenders.
   - **A stray compare in `response-rounds.ts`:**
     - `p === facts.requestorId` is caught.
     - `p === input.facts.requestorId` and a destructured local are not caught (R2B-I1).
2. **17-10's widening against the pins:** the in-memory spec mutation and assertions are in R2B-B1. 6 of 6 fail.
3. **Spec facts:**
   - The released export's before-text and 409 text are verbatim, and its predecessor is `/v1/risk_assessments/export`.
   - The My export's description and its `200` opening are verbatim, and the `200` continues with `every assessment the list would show`, as `MY_TEXT_FAIL` requires.
   - `MyRequestItem.stage.key` has the eight values, and `NextAction.actor` is `["requestor","analyst","none"]`.

## What holds

- **Waves and names:** each plan keeps its wave, scope and the names 17.1 cites. The only rename is `THE_ONE_MODULE` to `RULE_MODULES`, a test constant.
- **RB-B1:** 17-09's coverage of the guard's unit tests is complete at HEAD.
- **17-08's contract:**
  - the `parameters`, delta and fixture entries;
  - the five FunctionApis plus the sixth, with its Phase 19 table pin;
  - the round pair;
  - the two parsers.
- **17-09:** value 2 matches the rule (`AssessmentId` reused, `roundNumber` inline).
- **17-10:** the stage-key widening, its digest-safe fixture (`MyRequestItem` is already a before-image), and the unchanged `actor`.
