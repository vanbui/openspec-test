# Phase 17 plan check, iteration 2, re-check round 1: lane A (17-01 to 17-05)

- **Lane:** A (re-check), read-only `gsd-plan-checker`, `--ws csrm`
- **Plans:** 17-01, 17-02, 17-03, 17-04, 17-05
- **HEAD:** `8efb6ac8` (code at `861b3010`; the commits since change only `.planning/`)
- **Date:** 2026-10-26
- **Verdict: ISSUES FOUND: 1 blocker, 2 warnings, 3 info.**
  - The blocker is a pilot decision. 17-05 Task 2's own verify fails on a correct implementation, because iam's test names the request's assigned analyst as risk owner.
  - Every iteration-2 finding against these plans is resolved, apart from one row of 17-VALIDATION.md (RA-W2).
  - The contract digest mechanism (X1) reproduces both pins and the bearer count 129 in a simulation of Phase 17.

## 1. Probes (`--ws csrm`, today's HEAD)

- `verify plan-structure`: 17-01 to 17-05 are valid, with 0 errors and 0 warnings (task counts 3, 2, 3, 3, 3).
- `frontmatter validate --schema plan`: all five are valid, with nothing missing.
- `check verify-failure-directions 17`: ok, including all 15 entries of lane A. `check verify-command-paths 17`: not_applicable.
- `bash -n` passes on all 13 `<automated>` commands of 17-01 to 17-05. They were re-extracted with `17-extract-automated.cjs` to `$S/recheckA/auto/`, and 17-01-2 was compared byte for byte with the plan.
- Hygiene, inside every `<automated>` command:
  - no `! grep`, no `grep -F` combined with `-i`, and no `ProgramData` or `NODE24_DIR`;
  - 17-02-2, the only command that runs Playwright, ends with the canonical ledger-accepting clean-tree check;
  - every command that runs the Strapi suite or Playwright (17-02-2, 17-03-3, 17-04-2, 17-05-3) is covered by the Long-commands hard rule, and its action says it runs in the background.
- Markers, per plan: `ProgramData`, `e7d0620`, `Written ahead`, `idp/` and `csrm.people.search` all 0.
  - Each plan has exactly one `Checked against HEAD` paragraph naming `861b3010`.
  - All five files are CRLF.
  - The six bare `GET:/api/v1/users` occurrences in 17-04 are the intended matrix-row key (the inventory key with the query stripped).
- lms's fixed visual inputs: none of the 13 `kind: fixed` inputs in `apps/csrm/e2e/phase2-visual.manifest.json` is in any lane-A `files_modified`, and no lane-A plan adds a CSS file.

## 2. Resolution of the iteration-2 findings

| Finding (merged / lane) | Status | Evidence at HEAD |
| --- | --- | --- |
| B1 / A-B1 (17-02 `idp/` paths) | RESOLVED | 0 occurrences of `idp/`. The plan names `docker/keycloak/import/idambox-realm.json` and `docker/README.md` (both exist; `ls docker/keycloak/import`). |
| X4 / A-B2 (navigation.ts) | RESOLVED | `navigation.ts` is absent from 17-02 `files_modified`. The new `persona-sign-in.ts` is not a manifest input. Task 2's verify runs `git diff --quiet "$BASE"..HEAD -- apps/csrm/e2e/helpers/navigation.ts`, which my dry run shows failing on an edit (section 4.2). |
| X2 / A-B3 (foreground long commands) | RESOLVED | The Long-commands hard rule is verbatim in all five plans. The actions of 17-02 T2, 17-03 T3, 17-04 T2 and 17-05 T3 say "in the background". |
| B2 / A-B4 (Keycloak exception) | RESOLVED | The exception in 17-02:112 is byte-identical to brief 2.7 (1,702 characters each, compared by script). The `KC=` string is in Task 1's acceptance and Task 2's verify, and it is dry-run in section 4.2. |
| X3a / A-B5 (approval lines) | RESOLVED | Task 2 is the pilot's checkpoint. Task 3 only checks, with brief 2.5's loops (17-01:298), and passes and fails as it should on CRLF records (section 4.1). The artifacts' `contains:` values are `## Affected Workstreams`. |
| X3b / A-B6 (the base) | RESOLVED (see RA-I1) | Tasks 1 and 3 read `^PHASE_17_BASE=` from `17-PLAN-CHECK.md` and run the surface check. 17-03 to 17-05 read it from `17-01-SUMMARY.md`. No literal word is passed to git and no `git log --grep` is used. The line does not exist yet in `17-PLAN-CHECK.md`. |
| X1 / A-B7 (digest test) | RESOLVED for lane A's keys (see RA-W1) | Simulated in section 4.3: both digests and the count 129 reproduce exactly, and five mutations each break a pin. |
| B3 / A-B8 (refused literal) | RESOLVED | 17-04 uses `GET:/api/v1/users?search={query}` throughout; it equals `csrm-risk/operations.ts:9` and `served-operations.json:1946` `policyOperation`. The matrix row stays keyed `GET:/api/v1/users` (`authorization-matrix.ts:1941`), which the mirror tests look up with the query stripped (`authorization-matrix.integration.test.ts:322-328`). |
| B4 / A-B9 (registered-service exclusion) | RESOLVED | One `$notIn` covers the union with `registeredSourceServiceUserDocumentIds` (`source-principal.ts:33`, paged, every bound source including inactive ones). This keeps iam's search assertions (`iam-human-selectors.integration.test.ts:72-80`, `:155-172`) green: 20 rows; the service is absent; the protected person (who holds the Security Analyst role, not the agent role) is present; the last row is `Selector 20 Human`. The plan keeps protected people. The 199 agent-role holders of iam's `:94` test are below the 1,000 fail-closed cap. |
| B5 / A-B12 (pickers) | RESOLVED | The two-letter rule covers only `activeUserSearchInputSchema` and the owners branch. The register's owners filter and its test are in Task 3. |
| B6 / A-B10 (400 vs 409) | RESOLVED as scoped | The registered-service 400 and today's messages come first on every path (`risk-workflow.ts:76`, `control-implementation-workflow.ts:122`). A different iam break remains: RA-B1. |
| X5 / A-B11 (route auth) | RESOLVED | `auth: { strategies: ["idambox-keycloak"] }` plus `policies(...)`, with bearer security in the spec. The acceptance grep `content-api-token` finds nothing in `apps/backend/src` today. |
| M1 / A-W1 | RESOLVED | The canonical preamble opens every node or pnpm command. 17-01's two commands run git and grep only. |
| M3 / A-W2 | RESOLVED | The headers are restated at `861b3010`. The cited anchors I checked hold (section 5). |
| M2 / A-W3 | RESOLVED | The canonical filter is in 17-02-2. The hard rules are verbatim. |
| A-W4 | RESOLVED | No negated grep (an exclamation mark before `grep`) in any command. |
| M7 / A-W5 | RESOLVED | The style check follows `typecheck` in 17-02-1, 17-02-2, 17-03-3, 17-04-3 and 17-05-3. |
| W2 / A-W6 | RESOLVED | The closing assertions to replace exist (`conflict-reasons.unit.test.ts:225-228`; web `conflict-reasons.test.ts:137-140`). Both schemas hold a reason enum (both contain `ASSESSMENT_NOT_RELEASED`). |
| W3 / A-W7, A-W12 | RESOLVED | The `PEOPLE_SEARCH_OPERATIONS` branch ahead of the export fallback (`csrm-authorization.ts:221-224`) and the nomination branch in `humanAnalystDenialMessage` (:239) are planned. The `serviceIdentityRefusal` oracle (`authorization-policy.unit.test.ts:854`) is mapped. |
| W4 / A-W8 | RESOLVED | `people.search` with its union member and level. `csrm.people.search` is absent. |
| W1 / A-W9 | RESOLVED | The seed follows Jane's block (`seed-csrm-data.ts:1126-1155`), point for point. |
| W5 / A-W10 | RESOLVED | The writer rule is as brief 2.11 states it (17-05 "History sources"). |
| W6 / A-W11 | RESOLVED | The grant is on both sides. The catalogue test file is in Task 3. |
| W27 / A-W13 | PARTIAL | The rows match the commands, but the 17-05-02 behaviour is overstated (RA-W2). |
| A-I1 | RESOLVED | The renames are listed in `17-rev-A-return.md` section 3. |
| A-I2 | No change needed | The lane-A web additions are negligible. |
| A-I3 | RESOLVED | The freeze string equals `LC_ALL=C sort` of the four paths (checked). |
| A-I4 | RESOLVED | `?application=csrm`. |

## 3. New findings

### Blockers

**RA-B1 (17-05 Task 2; 17-01 Task 1 record text, participant-read position (2)): the assigned-analyst refusal on the single path breaks iam's `iam-human-selectors.integration.test.ts`, so 17-05 Task 2's verify fails on a correct implementation.**

- **Required property:** each shared-backend change keeps every other workstream's test green, or every affected workstream's plan includes the change (`.planning/PROJECT.md` "The shared backend"). A verify passes on a correct implementation.
- **Evidence:**
  - iam's test is sequential within its file.
  - `:91`: test 2 assigns `protectedId`, which holds the Security Analyst role, as the analyst of `requestId` (expects 200).
  - `:116-125`: test 4 then PATCHes `/api/v1/risks/${riskId}` with `riskOwner: protectedId` and expects 200. `riskId` lies on `assessmentId`, whose `assessmentRequest` is `requestId` (`:46-50`).
  - 17-05 "Single path" (17-05:119) has `riskOwner` use `assertEligibleRiskOwner` with "the request's assigned analyst". That answers 409 `OWNER_IS_ASSIGNED_ANALYST` here: D-20 ("except the request's assigned analyst", `17-CONTEXT.md:146`) applied exactly as locked.
  - 17-05 Task 2's verify runs that iam file (17-05:224), and the hard rule says "if it fails, stop and report to the pilot".
  - 17-01's participant-read position (2) (17-01:144) asserts "under (1) and (2) iam's `iam-human-selectors.integration.test.ts` stays green unchanged". That statement is false, and the pilot would approve the record on it.
  - `treatmentOwner` and `controlOwner` (`:125`, `:135`) are unaffected: they get no assigned-analyst check.
- **Pilot decision.** D-20 is locked, and csrm may not edit iam's test. My recommendation:
  - keep D-20 on both paths;
  - restate position (2) in 17-01 as a compatibility change that iam's plan must take up: iam's test 4 names a person who is not the request's assigned analyst, or names `protectedId` before test 2 assigns it;
  - the pilot carries this to iam (decision 13) before 17-05 executes;
  - 17-05 Task 2 keeps running iam's file. Its hard rule then says the iam change is a precondition, not a stop.

  The alternative is to scope the assigned-analyst check to the nomination batch only. That narrows D-20 and needs the pilot's amendment.
- **Minimal fix (plan text only):**
  - 17-01:144 position (2) and Task 1's participant-read `## Affected Workstreams` bullet name the break and the iam change.
  - 17-05 gets a precondition on Task 2 (iam's test no longer names the assigned analyst as risk owner, or the pilot's ruling).

### Warnings

**RA-W1 (17-03 "The contract digest delta"; every later contract plan): the delta's closed key families omit `components.parameters`, an existing component family of the specification.**

- **Required property:** every key family a Phase 17 plan can add to the specification is strippable by the delta.
- **Evidence:**
  - At HEAD, `components` holds `securitySchemes`, `schemas`, `parameters` and `responses`.
  - `components.parameters` holds `AssessmentRequestId`, `QuestionId`, `QuestionnaireId`, `AssessmentDraftJobId`, `AssessmentId`, `RiskId` and `ControlImplementationId`.
  - `PHASE17_CONTRACT_DELTA` lists only `paths`, `schemas` and `responses` (17-03:122), and `withoutPhase17Specification` strips only those (17-03:125).
  - A plan that adds a shared parameter fails both the digest and the plan's own verify, with no remedy in the plans. The likeliest is a `RoundNumber` for 17-09's `…/response_rounds/{roundNumber}/close`.
  - Lane A's own operations need none: they can reuse `AssessmentId`.
- **Minimal fix:** in 17-03's decision, add a `parameters` list (component keys, stripped by key like `schemas`), or a rule that Phase 17 path parameters are inline or reuse existing components. Lanes B and C should match.

**RA-W2 (17-VALIDATION.md row 17-05-02): the behaviour cell says "the assigned analyst refused on every person relation".**

- **Required property:** the rows state the plans' behaviours.
- **Evidence:**
  - 17-05:45 and :119 give the assigned-analyst refusal to `riskOwner` only: the batch and the single path's `riskOwner`.
  - `treatmentOwner` and `controlOwner` pass `isEligiblePerson` only.
- **Minimal fix:** "the assigned analyst refused as risk owner on both paths".

### Info

- **RA-I1 (17-01 Tasks 1 and 3, 17-02 Task 2; the worker).** `17-PLAN-CHECK.md` holds no `PHASE_17_BASE=` line yet (grep: none).
  - Both 17-01 verifies and 17-02 Task 2's verify exit non-zero until it exists (dry run: "no base line" gives exit 1).
  - Record it once, after the last plan-check commit, this re-check's included.
  - No earlier line of the file may begin `PHASE_17_BASE=<hex>`, because the reads take `head -n 1`.
- **RA-I2 (17-01 Task 3).** Brief 2.5's loop, used verbatim, accepts an amendment dated 2026-10-01 (dry run: exit 0). Only Task 1 refuses that date, and Task 1 runs first on the same files. No change needed. It is noted so that no later plan relies on Task 3 alone for the date rule.
- **RA-I3 (17-03 drift check).** The fixture check compares `before` with the base, but never checks `after` against the base's predecessor key.
  - A wrong `after` on a removed key (17-07's `RequestorReleasedAssessmentDetail`, whose base predecessor is `AnalystAssessmentDetail`) shows up only as a changed digest, with no named diagnostic.
  - Optional: have the drift check also compare `after` with the base's preceding key.

```yaml
issues:
  - {plan: "17-05,17-01", dimension: cross_workstream, severity: blocker, required_property: "Shared-backend changes keep other workstreams' tests green, or the affected workstream's plan includes them; a verify passes on a correct implementation", description: "iam-human-selectors.integration.test.ts assigns protectedId as the request's analyst (:91), then PATCHes riskOwner=protectedId expecting 200 (:125); 17-05's single path refuses the assigned analyst with 409 (D-20), so 17-05 Task 2's verify fails, and 17-01 position (2) wrongly says iam's test stays green", fix_hint: "Pilot decision: keep D-20, record the break in 17-01's participant-read Affected Workstreams, and have iam change its test before 17-05 (or the pilot narrows D-20 to the batch)"}
  - {plan: "17-03", dimension: data_contracts, severity: warning, required_property: "Every specification key family a Phase 17 plan can add is strippable by PHASE17_CONTRACT_DELTA", description: "components.parameters exists at HEAD, but the delta strips only paths, schemas and responses", fix_hint: "Add a parameters list, or a rule that Phase 17 path parameters are inline or reuse existing components"}
  - {plan: "17-VALIDATION", dimension: nyquist_compliance, severity: warning, required_property: "Rows state the plans' behaviours", description: "Row 17-05-02 says the assigned analyst is refused on every person relation; the plan refuses it as risk owner only", fix_hint: "Restate the cell"}
  - {plan: "17-01,17-02", dimension: dependency_correctness, severity: info, required_property: "The base line exists before wave 1", description: "17-PLAN-CHECK.md has no PHASE_17_BASE= line yet", fix_hint: "Worker records it after the last plan-check commit"}
  - {plan: "17-01", dimension: verify_command_sanity, severity: info, required_property: "The amendment date rule is enforced", description: "Task 3's loop accepts 2026-10-01; Task 1 refuses it first", fix_hint: "None"}
  - {plan: "17-03", dimension: verify_command_sanity, severity: info, required_property: "A wrong before-image placement is diagnosed by name", description: "The drift check never checks after against the base predecessor", fix_hint: "Optionally compare after with the base's preceding key"}
```

## 4. Dry runs (all in `$S/recheckA/`; the repository is untouched)

### 4.1 17-01's verifies on CRLF records

**Setup.**
- A `git clone --shared --no-checkout` of the repository, sparse to `docs/`, `CONTEXT.md`, the phase directory, `docker/`, `apps/backend/src/keycloak/`, `apps/backend/src/bootstrap/` and `apps/csrm/e2e/helpers/`, with `core.autocrlf=true`.
- A stand-in base: today's HEAD, recorded as `PHASE_17_BASE=<sha>` in the clone's `17-PLAN-CHECK.md`.
- `gen.cjs` writes CRLF records and amendments (`file`: "with CRLF line terminators").
- Each case is a commit, then the extracted command.

**Task 1 (17-01-1):**
- Passes the correct form.
- Fails each of these:
  - an amendment dated 2026-10-01;
  - an amendment with no date;
  - a record with no `## Affected Workstreams`;
  - `## Approval` before `## Affected Workstreams`;
  - an amendment with no `### Affected Workstreams`;
  - the old event name `` `csrm.people.search` ``;
  - `registeredSourceServiceUserDocumentIds` missing from the participant-read Affected Workstreams;
  - `actor-round` missing from the 19.1 amendment;
  - a bad base (exit 128);
  - no base line (exit 1).
- Passes on a bare `GET:/api/v1/users` elsewhere in the body, because the full literal is still present. This is a substring check by design, not a defect.

**Task 3 (17-01-2):**
- Passes with the pilot's bold, dated lines.
- Fails each of these:
  - before the pilot writes anything;
  - the old executor form `Approved by the pilot on … (G-6). Recorded by the 17-01 executor.` on the records;
  - the old amendment form `Phase 17 amendment approved by the pilot on …`, alone or with approved records;
  - one amendment still awaiting;
  - a leftover awaiting line after an approved one in the Phase 19 section;
  - a record with no `## Affected Workstreams`;
  - an undated amendment.
- Passes an amendment dated 2026-10-01 (RA-I2).

**Pre-approval surface check, with today's HEAD as the base:**
- With a 17-02 stand-in committed first (both Keycloak-path files changed), Task 1 passes.
- With the Strapi catalogue copy also changed, it fails.

### 4.2 17-02's Keycloak and navigation checks

I ran the prefix of 17-02-2 (base read, the `navigation.ts` diff, the `KC=` check) in the same clone:
- With both exception files changed, it passes.
- It fails with neither, with the realm only, with `config.ts` added, and with `navigation.ts` edited.

The other checks:
- **The persona helper and `signInAs`.** The plan's `signInAsPersona` steps match `signInAs` (`navigation.ts:12-25`): `goto` and the OK check with `AUTH_FIXTURE_SIGN_IN_UNAVAILABLE`, `mouse.move(0, 0)`, the exact `Continue as ${label}` click, the Home heading and the banner text. The forms satisfy the guard `e2e-sign-in-assertions.test.ts` (`HOME_HEADING` and `BANNER_ROLE`, applied in the function that owns the click).
- **The seed.** The seed decision matches `seed-csrm-data.ts:1126-1155`: the `$or` lookup with `limit: 2`, the conflict throw, the create with `protected: false` and `grantsGeneration: 0`, and the guarded update.
- **Fixture subjects.** `keycloak-identity.unit.test.ts:304-313` loops every `DEVELOPMENT_FIXTURE_SUBJECTS` entry. `iam-identity.integration.test.ts` reads only the Jane and Bob keys (:119, :122), so the new entry leaves it unaffected.

### 4.3 X1: the contract digest mechanism (`$S/recheckA/x1-sim.cjs`)

The script reads today's specification, catalogue and served inventory. It reimplements the test body of `contract-catalogue.integration.test.ts:3058-3132`; the `/me/access` replacement strings are read from the test source at run time.

**Phase 17, simulated on copies:**
- 17-03:
  - three schemas added, one inserted mid-object;
  - the reason enums of `AssessmentWorkflowErrorResponse` and `QuestionnaireWorkflowErrorResponse` modified in place.
- 17-04:
  - `/v1/users` `search.minLength` set to 2;
  - the two search FunctionApi descriptions modified.
- 17-05:
  - a new path with a bearer operation, inserted mid-paths;
  - three schemas;
  - `RiskHistoryEvent.sourceKind` widened;
  - a Function and its FunctionApi;
  - the role-side grant inserted mid-list;
  - design note 15 appended;
  - a served row.
- A lane-B cross-check:
  - `RequestorReleasedAssessmentDetail` removed.

**The strip, applied as 17-03 specifies it.** Fixture pointers carry `~1` escaping. The strip:
- removes by key;
- restores each before-image in place, or after its base predecessor;
- finds note 15 by its prefix after 19.1's index-14 filter;
- excludes the Phase 17 operations from `servedHuman` after asserting their bearer.

**Results:**

| Run | Spec digest | Catalogue digest | Bearer count | Other assertions |
| --- | --- | --- | --- | --- |
| Base | `e8435422…` | `e35454762…` | 129 | — |
| Phase 17 | `e8435422…` | `e35454762…` | 129 | none fail |
| Phase 17 with the removal | `e8435422…` | `e35454762…` | 129 | none fail |

After 19.1's strip, note 15 sits at index 14, which confirms why the plan finds it by its prefix.

**Mutations, each of which breaks a pin as it must:**

| Mutation | Result |
| --- | --- |
| The `RiskHistoryEvent` before-image left out | spec digest changed |
| Note 15 found by index 15 | catalogue digest changed |
| The Phase 17 operation left in `servedHuman` | `USER_BEARER_OPERATIONS` fails |
| The FunctionApi before-images not restored | catalogue digest changed |
| The role-side grants not stripped | catalogue digest changed |

**Other checks:**
- No spec path has a non-method key, so the bearer step's `Object.entries` loop is safe.
- The spec has no top-level `tags`, so 17-05's new tag adds no key.
- RA-W1 is the one gap found.

### 4.4 17-04 and 17-05 against iam

- **17-04's search.** The search's exclusion union keeps every search assertion in iam's file (section 2, B4). The refused literal equals the policy operation.
- **17-05's owner writes.** The 400-first order keeps `:116-140` for the registered service. `HUMAN_ANALYST_ONLY_COUNT` goes from `41 + insightOperations.size` (`authorization-matrix.integration.test.ts:287`) to 42 in 17-05 Task 3, the task that also serves the operation and adds the mirror literal (the test needs both, :288-299).
- **The policy literal.** `HUMAN_ANALYST_GUARD_LITERAL_MISSING` requires the nomination literal to be written as a string in `csrm-authorization.ts`, not only as a constant reference. Task 1's acceptance names the literal, so this holds.
- **The break.** The assigned-analyst check on the single path does break iam's test 4 (RA-B1).

## 5. What holds at HEAD

- Every cited anchor I checked holds, for 17-01 to 17-05:
  - `operations.ts:9`, `source-principal.ts:33`, `risk-workflow.ts:76` and `:386`, `control-implementation-workflow.ts:122`;
  - `csrm-authorization.ts:147`, `:177`, `:221` and `:239`;
  - `authorization-policy.unit.test.ts:854`, `authorization-matrix.ts:83`, `:323`, `:327` and `:1941`, `served-operations.json:1946`;
  - `active-risk.ts:20`, `released-assessment-read.ts:109`, `:160` and `:176`, `request-assignment-policy.ts:111` and `:113`;
  - `development-fixture-subjects.ts:14-17` (comment :5-6), `navigation.ts:4-25`, `keycloak-identity.unit.test.ts:304-313`;
  - the catalogue's 15 design notes (note 14 is Phase 19.1's), the four roles, and `/v1/users` preceded by `/v1/controls`;
  - the spec predecessors `AiProposalDecisionResponse`, `AssessmentRatingSummaryResponse`, `RiskHistoryChanges` and `AnalystAssessmentDetail`.
- 17-03's freeze string is in exact `LC_ALL=C` order.
- 17-01 Task 3's loops and 17-03's precondition are brief 2.5's; 17-02's exception and `KC=` string are brief 2.7's. Each was compared.
- The revision changes no locked decision. Lane A edits no lms fixed input. 17-01 to 17-05 add no CSS file.
