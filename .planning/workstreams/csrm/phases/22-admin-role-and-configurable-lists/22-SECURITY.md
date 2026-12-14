---
phase: "22"
slug: "admin-role-and-configurable-lists"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
threats_total: 119
# threats_closed counts every entry with a closing verdict: 109 mitigated, 8 accepted, 1 transferred (T-22-26, realised by 22-29).
threats_closed: 118
threats_accepted: 8
threats_transferred: 1
# threats_open_non_blocking = OPEN threats below block_on: T-22-32a (medium), its per-instance residual not recorded.
threats_open_non_blocking: 1
# .planning/workstreams/csrm/config.json sets neither asvs_level nor block_on, so the defaults apply: ASVS level 1 and block_on high.
# The authorisation, scope, ruling-19 and record-level threats were also checked at L2 depth (the check exists, at the right boundary, in the right order).
asvs_level: 1
block_on: high
created: "2026-12-13"
---

# Phase 22 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

**The register.**
- It comes from the `<threat_model>` blocks of plans 22-01 to 22-26, 22-29 and 22-30 (there are no 22-27 or 22-28 plans). It holds **119 unique entries**.
- **The plans hold 144 register rows.** One ID repeats: **T-22-SC**, the install entry, which is in 26 plans (26 rows, 25 removed). It is `accept` and low everywhere, and is recorded once. No other ID appears in two plans. **144 − 25 = 119.**
  - Some IDs look alike but are distinct entries: T-22-21 vs T-22-21-01..04, T-22-22 vs T-22-22-01..03, T-22-29 vs T-22-29-01..05, T-22-30 vs T-22-30-01..03, and T-22-06 vs T-22-06a..d.
  - Dispositions: 110 `mitigate`, 8 `accept` (T-22-SC, T-22-06, T-22-04-06, T-22-09b, T-22-10b, T-22-21-03, T-22-26b, T-22-29-05) and 1 `transfer` (T-22-26, to 22-29).
  - Severities: 30 high, 57 medium, 32 low.
- **The SUMMARYs' threat sections:** only 22-11 ("None"), 22-14 (T-22-36 to T-22-38a) and 22-26 ("None", T-22-26b) have one. Every ID they name is in the register. The new surface was also scanned directly: every new or changed route, operation, catalogue Function, middleware, parser, export view, web page and Server Action since the base. What does not map is under "Unregistered threats".

**How the audit ran.**
- **Auditor:** the GSD security auditor, one read-only lane over the 28 plans.
- **When:** 2026-12-13, at HEAD `635e71877` (branch `csrm`).
- **Base and gate:** the phase base is `de1b9bdc` (`PHASE_22_BASE`, PC:207). The gate pin is `7a0689169` (`PHASE_22_GATE`, PC:209). The recorded gate amendments are `1bad3b51d` (P22-E1), `c8fd6f5e3` (P22-E4) and `dfdb2d131` (P22-E6).
- **Configuration:** `.planning/workstreams/csrm/config.json` sets neither `asvs_level` nor `block_on`, so the defaults apply (ASVS L1, `block_on: high`).
- **Method:** git, grep and Read, with two recorded deviations:
  - a read-only `python3 -I` JSON walk of the two catalogue copies, to list each role's Functions;
  - one targeted run, allowed by the brief: `node --test` (Node 24.22.2) of six compiled unit files. They are `role-change-recording-guard.unit`, `configuration-change-writer.unit`, `round-criteria-guard.unit`, `role-change-diff.unit`, `configuration-settings.unit` and `ai-provider-call-limit.unit`: **38 tests, 38 passed, 0 failed.** The compiled files date from 2026-12-12 15:47. No source they import has changed since then, and the three guards read `src` at run time.
  - No full suite, Playwright run or server, and no `.env` read.
- **Pass status** otherwise comes from the recorded runs: 22-25's gate run 2 at `dd4f3c3d9`, EXIT 0 (22-25-SUMMARY.md:118), and 22-VERIFICATION.md's re-verification at `635e71877` (195/197, `human_needed`, gaps 1 to 8 closed by P22-E9).

Verdict: **SECURED.**
- 118 of 119 entries are closed: 109 mitigated, 8 accepted and 1 transferred. **No blocking threat is open.**
- One entry is open below the threshold: **T-22-32a** (medium). The export limits are in the code, but the declared per-instance residual is not recorded.
- Two unregistered items were raised (U-1, U-2). Both are low and informational, and neither blocks.
- The residuals R-1 to R-5 are logged below.

Short names:
- `B` is `apps/backend`, `BT` is `apps/backend/tests`, and `W` is `apps/csrm`.
- `PH` is this phase directory; `PC` is `PH/22-PLAN-CHECK.md`; `Gate` is `PH/22-gate-static.sh`.
- `Pol` is `B/src/policies/csrm-authorization.ts`, and `M` is `BT/fixtures/authorization-matrix.ts`.
- `Cat` is `docs/references/idambox-csrm-role-function-api-catalogue.json` (byte-identical to `B/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`).
- `CC` is `BT/contract-catalogue.integration.test.ts`, and `IMG` is `BT/fixtures/phase22-contract-before.json`.
- `CP` is `B/src/csrm/configuration/configuration-settings.ts` (the parsers).
- `CSS` and `CSC` are `B/src/api/csrm-configuration-setting/{services,controllers}/configuration-settings.ts`.
- `CL` is `B/src/api/csrm-configuration-change/services/change-log.ts`, and `AR` is `B/src/api/csrm-configuration-change/services/access-review.ts`.
- `RL` is `B/src/api/csrm-division/services/request-lists.ts`, and `SVG` is `B/src/api/csrm-saved-view/services/shared-view-governance.ts`.
- `MS` is `B/src/csrm/generation/manual-start.ts`, `DP` is `B/src/csrm/ai/data-policy.ts`, `RE` is `B/src/csrm/exports/run-export.ts`, and `AW` is `B/src/api/csrm-administration/services/administration-workflow.ts`.
- `RRC` is `B/src/csrm/configuration/register-role-change-recording.ts`, and `RFC` is `B/src/csrm/configuration/register-reference-change-recording.ts`.
- `R08` is `docs/security/phase-08-residual-risks.md`. The four records are `docs/contract-gaps/phase-22-{admin-role-and-access-review,configuration-and-change-log,lists-risk-types-and-asset-owner,manual-start}.md`.
- **Contract pins** means:
  - `PHASE22_CONTRACT_DELTA` (CC:4270), with its images in IMG listed in `PHASE22_CONTRACT_IMAGES`;
  - the strips `withoutPhase22Specification` and `withoutPhase22Catalogue`, innermost in every earlier pin (CC:3077, :3567, :3774, :4207, :4508);
  - the bearer count 129 (CC:6745) and both digests (CC:6756, :6769), with no diff line since the base.
- Test files are cited by name under `BT/` or `W/` unless given in full.

---

## Trust Boundaries

| Boundary | Description | Plan |
|----------|-------------|------|
| Plan → persisted schema and published contract | Four tables, three columns and the Admin re-grant reach every workstream; they must not land before the pilot's approval | 22-01, 22-03, 22-25 |
| csrm → the shared backend's other workstreams | lms, iam and demo read the contract, the catalogue, the realm and the served counts that Phase 22 moves | 22-01, 22-04, 22-05, 22-09, 22-10, 22-16 |
| Admin client → settings, lists, Risk Types, reference data, shared views | Admin-only writes with a recorded reason or change row; every other caller 403 | 22-04, 22-05, 22-08 to 22-10, 22-13 |
| Write transaction → append-only change log; panel and document middleware → change log | One writer inside the act's transaction; the admin panel's role and reference edits are recorded; CSRM roles only (ruling 19) | 22-05, 22-08, 22-11 |
| Admin client → role holders, change log, both exports | Admin-only reads over every identity; nobody outside the review is listed, counted or exported (ruling 19) | 22-12 |
| Configuration in force → AI provider, rating rules, open rounds | The Admin's AI ceiling governs every enqueue and run; open rounds keep their snapshot (D-11) | 22-06, 22-07 |
| Assigned analyst → manual start | Human Security Analyst assignee only; automation identities refused; no AI facts written | 22-14, 22-15, 22-24 |
| Service agent identity → analyst data | Every explicit grant withdrawn (D-09) | 22-16 |
| Development identity and fixtures → production | The Admin persona exists only behind the development runtime and UAT seed gates | 22-04, 22-17 |
| Browser → Admin pages and Server Actions | Capability checks before any read; zod at the action; Strapi authoritative | 22-18 to 22-24, 22-29, 22-30 |
| Executor → frozen gate | The gate changes only through recorded amendments and pin values | 22-04, 22-17, 22-18, 22-25, 22-29 |

---

## Threat Register

119 rows, one per unique entry (the plans' 144 rows, with T-22-SC deduplicated). Verdicts are at HEAD `635e71877`.

| Threat ID | Plan(s) | Category | Severity | Disposition | Verdict | Evidence |
|-----------|---------|----------|----------|-------------|---------|----------|
| T-22-01 | 22-01 | Tampering | high | mitigate | CLOSED | **Order:** the pilot's approval `5cf5c9193` (2026-12-06 02:46, P22-E2) comes before the only schema commit `1b76e6363` (02:55). **Freeze:** all seven CSRM `schema.json` changes since the base are in `1b76e6363`: the four new types, the Risk Type active flag, the asset owner and the round criteria. **Gate:** `Gate` is byte-identical to `PHASE_22_GATE`'s copy (`7a0689169`, PC:209) |
| T-22-02 | 22-01 | Repudiation | medium | mitigate | CLOSED | Each of the four records has its dated line "Status: approved by the pilot on 2026-12-06 (G-6). P22-E2" (manual-start:108, configuration-and-change-log:159, admin-role-and-access-review:225, lists-risk-types-and-asset-owner:128). Each line is blamed to `5cf5c9193` |
| T-22-A1 | 22-01 | Elevation of privilege | high | mitigate | CLOSED | `git blame` puts all four approval lines in `5cf5c9193` ("pilot approval P22-E2 at 22-01's G-6 checkpoint"), not in an executor commit |
| T-22-A2 | 22-01 | Information disclosure | medium | mitigate | CLOSED | `## Affected Workstreams` comes before `## Approval` in all four records (91<104, 142<155, 168<221, 111<124). The dated shared platform notices are in iam `STATE.md:33`, lms `:81` and demo `:30` |
| T-22-SC | 22-01 to 22-26, 22-30 | Tampering | low | accept | ACCEPTED | No `package.json`, lockfile or workspace manifest change since the base. See the Accepted Risks Log |
| T-22-03 | 22-02 | Tampering | high | mitigate | CLOSED | `readScaleBands` (CP:228-255): bands strictly increasing, Critical non-empty (`band-empty`). `readAppetiteBands` (CP:262-306): `authority-weakens`, `treatment-dropped`, `interval-lengthens`. The derived flags are never stored (CP:80-81). Writes go only through `parseUpdateBody` (400 `CONFIGURATION_INVALID`). `configuration-settings.unit` passed. The missing appetite floor is P22-E1 item 11's accepted design (R-3) |
| T-22-04 | 22-02 | Denial of service | low | mitigate | CLOSED | `descriptionMaxLength: 300` (CP:33); `LIST_LABEL_MAX_LENGTH = 100` (`B/src/csrm/configuration/request-lists.ts:9`); `CHANGE_VALUE_MAX_LENGTH = 1000`, cut with an ellipsis (`change-entry.ts:58`, `:126-135`) |
| T-22-04a | 22-02 | Information disclosure | medium | mitigate | CLOSED | `role-assignments.ts:37` keeps only roles whose `applicationSlug === APPLICATION_SLUGS.CSRM`. `role-change-diff.unit` "ruling 19: lms and iam roles never count" passed in this audit |
| T-22-05 | 22-03 | Tampering | high | mitigate | CLOSED | The four new types are `visible: false` to the Content Manager and Content-type Builder. `configuration-schema.integration.test.ts:164` asserts that no admin role can be granted create, update, delete or publish on them; `:186` asserts that no route serves them |
| T-22-06 | 22-03 | Information disclosure | low | accept | ACCEPTED | R-08-47 (R08:142). See the Accepted Risks Log |
| T-22-07 | 22-03 | Tampering | high | mitigate | CLOSED | Contract pins hold: the delta, the images, the innermost strips, bearer 129 and both digests unchanged since the base |
| T-22-04-01 | 22-04 | Elevation of privilege | high | mitigate | CLOSED | The 24 reference writes (Pol:364-397) are in `ADMIN_ONLY_OPERATIONS` (Pol:405-447). Every create, update, import, preview, template and error report route in `csrm-administration.ts` uses `requireAdminScope`, which admits only `hasAdminOperation` (Pol:931-935, :1138-1148). In Cat, the four `*_manage_api` Functions are held by `role.admin` only |
| T-22-04-02 | 22-04 | Elevation of privilege | high | mitigate | CLOSED | In Cat, `role.admin`'s 17 Functions overlap the analyst's only in the 8 reference reads. Every human-only row asserts `admin` 403 (`authorization-matrix.integration.test.ts:392-393`). `administration-admin-role.integration.test.ts:288` refuses every Phase 21 read; `:303` refuses assignment and peer approval (`ASSIGNEE_NOT_ELIGIBLE`, `PEER_APPROVER_NOT_ELIGIBLE`). U-1 notes the approved usage counts |
| T-22-04-03 | 22-04 | Elevation of privilege | high | mitigate | CLOSED | `ADMIN_ONLY_OPERATIONS` is spread into `SERVICE_IDENTITY_REFUSED_OPERATIONS` (Pol:562), with its own sentence (Pol:642-648). The matrix's service-identity test iterates every member, and the mirror test equals the policy's set |
| T-22-04-04 | 22-04 | Information disclosure | medium | mitigate | CLOSED | `effective-access.ts:54-63`: Admin-only operations are answered by `hasAdminOperation` alone, after the service refusal. `administration-admin-role.integration.test.ts:365` checks both people's lists |
| T-22-04-05 | 22-04 | Tampering | high | mitigate | CLOSED | Contract pins hold (the eight Administration Functions and their 24 old FunctionApis imaged, CC:4350-4352) |
| T-22-04-06 | 22-04 | Spoofing | low | accept | ACCEPTED | Premise re-checked; see the Accepted Risks Log |
| T-22-04-07 | 22-04 | Tampering | medium | mitigate | CLOSED | Since the base, the realm import changed only in `38eccd377` (22-04: adds `avery.quinn`, id `…5e05`) and lms's own `4c82f4e30` (lms 21-07). The disclosure is in record 1 and the notices |
| T-22-04-08 | 22-04 | Tampering | high | mitigate | CLOSED | `1bad3b51d` changes only `Gate` (4+/2−: `# P22-E1` lines and the `protected-paths` and `showcase` groups). Of the later gate commits, `c8fd6f5e3` (P22-E4) and `dfdb2d131` (P22-E6) are recorded rulings; `fc5bbafd4`, `db62318ae`, `9b7179f88`, `ac7eddc42` and `7a0689169` change pin values only (word-diff `=unchanged`→hash or hash→hash) |
| T-22-04-09 | 22-04 | Repudiation | medium | mitigate | CLOSED | Dated notices "Shared platform notice (2026-12-06, from the csrm pilot's ruling P22-E1)" in iam `STATE.md:33`, lms `:81` and demo `:30` |
| T-22-04-10 | 22-04 | Denial of service | medium | mitigate | CLOSED | The Admin persona is in `docker/showcase/personas.json:42-44`. `W/e2e/showcase/02-assessment.spec.ts:54-64` signs in as the Admin for the asset step; it is the only showcase spec changed (the `showcase` group) |
| T-22-05-01 | 22-05 | Elevation of privilege | high | mitigate | CLOSED | Three routes with `requireAdminScope`; the three literals are in `ADMIN_ONLY_OPERATIONS`. The rows (M:1320) cover all eight callers with persistence. `actorOf` requires `administrationAccess === "manage"` (CSC:43) |
| T-22-05-02 | 22-05 | Repudiation | high | mitigate | CLOSED | `writeSetting` writes its change row in the same transaction (CSS:326-367). `writeConfigurationChanges` refuses outside `strapi.db.inTransaction()` and checks the vocabularies and the actor. `configuration-change-writer.unit` (passed) refuses any other creator, update or delete. No core route exists (`configuration-schema.integration:186`) |
| T-22-05-03 | 22-05 | Tampering | medium | mitigate | CLOSED | The store is replaced only in `onCommit(() => replaceStoredSetting(stored))` (CSS:326-367). Proved by `configuration-store.integration`'s failing-writer case |
| T-22-05-04 | 22-05 | Tampering | medium | mitigate | CLOSED | `lockSettingRow` (`forUpdate`) then the `expectedVersion` compare, 409 `CONFIGURATION_CHANGED`. A unique-key violation also maps to 409 (CSS:279-288) |
| T-22-05-05 | 22-05 | Information disclosure | medium | mitigate | CLOSED | 403 before the key or body is read (CSC:43, then :71, :80). The matrix rows' `mustNotDisclose` covers every caller but the Admin (M:1320) |
| T-22-05-06 | 22-05 | Tampering | high | mitigate | CLOSED | `lms-transport-identity.unit.test.ts` served count 197 → 223 (+26, exactly Phase 22's 26 routes), changed only in the serving commits; settings 133 unchanged (:187). Contract pins hold |
| T-22-05-07 | 22-05 | Denial of service | low | mitigate | CLOSED | `loadConfigurationStore` parses every row and stops the boot with `CONFIGURATION_INVALID` (CSS:171-189) |
| T-22-14 | 22-06 | Information disclosure | high | mitigate | CLOSED | **One decision:** `readAiDataPolicyConfiguration` (DP:98): the Admin's stored setting governs whole, otherwise the bootstrap. **Fail closed:** `evaluateAiDataPolicy` (DP:60-68) refuses `AI_POLICY_NOT_CONFIGURED` outside the development runtime. **All eight callers use it:** assessment-context-loader:549, risk-proposal-workflow:145, manual-start:133, request-attachments:811, questionnaire-proposals-workflow:197, questionnaire-generation-workflow:211 and :293, assessment-workflow:1752. **Test:** `ai-data-policy-setting.integration.test.ts:145` (a queued job is refused after the Admin lowers the ceiling) |
| T-22-15 | 22-06 | Elevation of privilege | high | mitigate | CLOSED | `risk-scale.ts:197-201`: `acceptProposalAllowed` is false above Moderate and requires `risk-owner` authority with `treatmentExpected` false. Used in `field-units.ts:193` and the draft providers |
| T-22-16 | 22-06 | Tampering | medium | mitigate | CLOSED | `renderRatingScaleInstruction` (`prompt-sections.ts:71`) is in the system message after `UNTRUSTED_DATA_INSTRUCTION`, never in a data block. Test: `rating-scale-prompt.unit.test.ts` |
| T-22-06a | 22-06 | Denial of service | medium | mitigate | CLOSED | `withProviderCallSlot` (`provider-call-limit.ts:51`) wraps CSRM's six provider calls: default 4, override 1 to 16; lms's calls are unwrapped. `ai-provider-call-limit.unit` passed |
| T-22-06b | 22-06 | Tampering | medium | mitigate | CLOSED | `scale-change-effects.integration.test.ts`: a straddling proposal fails closed, and ratings re-derive under the current bands |
| T-22-06c | 22-06 | Tampering | low | mitigate | CLOSED | `treatment-acts.ts:351-354`: a null base matches only a risk with no stored completion; otherwise 409 |
| T-22-06d | 22-06 | Tampering | medium | mitigate | CLOSED | Contract pins hold (22-06's two existing schemas imaged, CC:4395-4399) |
| T-22-17 | 22-07 | Tampering | high | mitigate | CLOSED | `round-criteria.ts` takes the snapshot. `round-criteria-guard.unit` (passed: "the in-round modules read no configuration in force", plus its matcher cases). `round-criteria.integration` covers mid-round changes. Gap 1 is closed: no literal "Critical" remains in `analyst-acts.ts`, `request-lifecycle.ts`, `assessment-participation.ts` or `post-release-domain.ts` (tests :560-580) |
| T-22-18 | 22-07 | Repudiation | medium | mitigate | CLOSED | The round's `criteria` with setting versions (`AcceptanceRoundCriteria` in the delta); decision rows keep their stored authority and review date (`round-criteria.integration`) |
| T-22-07a | 22-07 | Elevation of privilege | medium | mitigate | CLOSED | Naming reads the open round's snapshot; naming during a round is refused `ACCEPTANCE_ROUND_OPEN` (`round-criteria.integration.test.ts:368`) |
| T-22-07b | 22-07 | Tampering | medium | mitigate | CLOSED | Contract pins hold |
| T-22-19 | 22-08 | Repudiation | medium | mitigate | CLOSED | `referenceChangeEntries` and `recordReferenceChanges` write one row per record, with the import's `batchId` (AW:232-235; called at :700, :708, :848, :881, :922), inside the write's transaction (AW:914) |
| T-22-20 | 22-08 | Tampering | medium | mitigate | CLOSED | `seed-assessment-workflow.ts:44`, `:92` use `createOnly: true` |
| T-22-21 | 22-08 | Elevation of privilege | low | mitigate | CLOSED | `isEligiblePerson` at the write (`administration-repository.ts:184`); otherwise 400 naming `owner` (AW:116) |
| T-22-08a | 22-08 | Tampering | medium | mitigate | CLOSED | `bootstrap-cli.ts` and `demo-reference-data.unit.test.ts` are unchanged since the base |
| T-22-08b | 22-08 | Tampering | medium | mitigate | CLOSED | Contract pins hold |
| T-22-22 | 22-09 | Tampering | medium | mitigate | CLOSED | `RISK_TYPE_RETIRED` is refused in risk-workflow, the csrm-risk and risk-table controllers, risk-changes, risk-import, risk-import-workflow and risk-proposal-decisions. Tests: `risk-type-retirement.integration.test.ts:127`, `:199`, `:302`, `:349`; `risk-proposal-decisions.integration` |
| T-22-23 | 22-09 | Elevation of privilege | medium | mitigate | CLOSED | `risk-type-retirement.ts` has two routes with `requireAdminScope`; retire and reinstate are in `ADMIN_ONLY_OPERATIONS` (Pol:413); rows at M:1384 |
| T-22-09a | 22-09 | Information disclosure | medium | mitigate | CLOSED | The allow-list in `owner-risk-read.ts:262-282` leaves out effectiveness, evidence and review date; `my-risks.integration.test.ts:477-487` asserts them absent |
| T-22-09b | 22-09 | Information disclosure | low | accept | ACCEPTED | See the Accepted Risks Log |
| T-22-09c | 22-09 | Tampering | medium | mitigate | CLOSED | The served count changed only in the serving commit `bd836ef77`, settings unchanged. Contract pins hold |
| T-22-24 | 22-10 | Tampering | medium | mitigate | CLOSED | `withRequestListValues` → `checkRequestListValues` (`request-workflow.ts:142-155`) runs in `prepareRequestorCreate` (:173), `prepareRequestorUpdate` (:195, :236) and `prepareAnalystUpdate`; the controller passes the lists (:357-404). With no lists read, a new value is refused |
| T-22-25 | 22-10 | Tampering | medium | mitigate | CLOSED | `LIST_LABEL_IN_USE` is counted inside the transaction under `lockDivisions` `forUpdate` (RL:504, :602). Requests store strings and are never rewritten |
| T-22-10a | 22-10 | Elevation of privilege | high | mitigate | CLOSED | `request-lists.ts` routes: 9 `adminPolicies` routes; `form_metadata` serves labels only through the birthright. Members of `ADMIN_ONLY_OPERATIONS`; rows from M:1615; `configuration-lists.integration.test.ts:216`, `:504` |
| T-22-10b | 22-10 | Tampering | low | accept | ACCEPTED | Premise re-checked: RL takes no request lock (no `withRequestLock`). See the Accepted Risks Log |
| T-22-10c | 22-10 | Tampering | medium | mitigate | CLOSED | The served count changed only in the serving commits `beb746a7b` and `e4641ca3c` (total +26 for the phase). Contract pins hold |
| T-22-26 | 22-10 | Information disclosure | low | transfer | CLOSED | Transferred to 22-29 and realised there. Cat: `function.risk_assessment_requests.field_suggestions_api` → `role.security_analyst` only. The matrix row is `humanAnalystOnly(200)` (M:2176). The service identity is refused (Pol:555, :634) |
| T-22-27 | 22-11 | Repudiation | high | mitigate | CLOSED | RRC is always on, covers both relation sides and uses the cheap filter `touchesRoleAssignments` (:65, :200). It reads through `strapi.db.query` (:79) inside the write's transaction, with the operator from `adminPanelOperator` (:137). It is registered at `B/src/index.ts:121`. Test: `role-change-recording.integration` |
| T-22-28 | 22-11 | Repudiation | medium | mitigate | CLOSED | `role-change-recording-guard.unit` (passed): "nothing in apps/backend/src writes IdamBox Users or Roles through the query layer or knex", plus its tamper cases. Console writes are R-08-49 |
| T-22-29 | 22-11 | Denial of service | low | mitigate | CLOSED | Reads through `strapi.db.query` (RRC:79, never documents); the cheap filter comes first (:200); registered innermost (index.ts:121, the reference recorder :124) |
| T-22-29a | 22-11 | Information disclosure | high | mitigate | CLOSED | CSRM roles only (`role-assignments.ts:37`); the Parent negative case in `role-change-recording.integration` |
| T-22-29b | 22-11 | Repudiation | high | mitigate | CLOSED | RFC acts on the four reference uids only when `adminPanelOperator` is non-null (RFC:76). It writes in the write's transaction through 22-08's entry builder. Test: `reference-change-recording.integration` |
| T-22-29c | 22-11 | Repudiation | medium | mitigate | CLOSED | `adminPanelOperator` admits only the `admin` and `admin-token` strategies with a user (`change-source.ts:56-60`), so `idambox-keycloak` operations record only their own row. An exactly-one-row case is in `reference-change-recording.integration` |
| T-22-30 | 22-12 | Information disclosure | high | mitigate | CLOSED | `access-review.ts` has four routes with `requireAdminScope`. The read and export operations are in `ADMIN_ONLY_OPERATIONS` and so in `SERVICE_IDENTITY_REFUSED_OPERATIONS` (Pol:562). Rows at M:1425. `role-holders.integration.test.ts:287`, `:403`: every caller but the Admin gets 403 |
| T-22-30a | 22-12 | Information disclosure | high | mitigate | CLOSED | **Selection:** `reviewedPerson` (AR:200-224) drops anyone with no explicit CSRM role who holds another Application's role or is inactive, and shows CSRM roles only. `roleHolderPopulation` (AR:233-251) is the one selection for the read, the count and the export. **Source service users** hold iam's Identity Provisioning role (`source-principal.ts:52-56`), so they are excluded. **Person filter:** goes through `selectedBy`, so an outsider or nobody gives no rows (P22-E9). **Tests:** the export case passes (`role-holders.integration.test.ts:331`); the read case (:186) is behaviour-unverified (R-1) |
| T-22-31 | 22-12 | Information disclosure | medium | mitigate | CLOSED | Both exports run through `runListExport` (access-review controller:62) → `buildListExport`, which logs one `export.completed` or `export.refused` line (RE:391-475). The logged filters are role, status, notes and person (AR:696-705), and area, subject, changedBy, from, to and batch (AR:831-843). Asserted at `role-holders.integration.test.ts:461` |
| T-22-32 | 22-12 | Tampering | high | mitigate | CLOSED | The routes are GET-only. CL is the only creator (`configuration-change-writer.unit` passed). No core route serves the type |
| T-22-32a | 22-12 | Denial of service | medium | mitigate | **OPEN (non-blocking)** | **Present in code:** `EXPORT_CONCURRENCY_PER_ACTOR = 2` (RE:39, :47-50) → 429 `EXPORT_BUSY` (RE:380-383); `EXPORT_FILE_BYTE_LIMIT = 67_108_864` (RE:42, :322-324) → 422; BE1-09's paged count (`export-views.ts:684-730`). **Absent:** the declared "per-instance residual recorded". 22-12-PLAN.md:138 and 22-12-SUMMARY item 24 say R-08-36 records it, but R-08-36 (R08:193) names only the job registries and the configuration store. **Fix:** add a dated 22-12 sentence to R-08-36 |
| T-22-33 | 22-13 | Elevation of privilege | medium | mitigate | CLOSED | `isEligibleViewOwner` (SVG:133-137): an active, eligible human Security Analyst. Otherwise `VIEW_OWNER_NOT_ELIGIBLE` (SVG:379). Undo only for this Admin's newest `transferred` row, naming that owner (SVG:327-331, :368-371) |
| T-22-34 | 22-13 | Tampering | medium | mitigate | CLOSED | `withOwnerLocks` over both owners (SVG:364), then the view row `forUpdate` (:276-281), re-read and `expectedUpdatedAt` (:372) → `SHARED_VIEW_CHANGED`. The name and 50-view checks run under the lock (:384-386) |
| T-22-35 | 22-13 | Information disclosure | low | mitigate | CLOSED | `SharedViewGovernanceItem` (SVG:72-80) carries id, key, name, owner, flags and instants only; the register is never read. The Admin holds no register grant (Cat) |
| T-22-36 | 22-14 | Elevation of privilege | high | mitigate | CLOSED | **Policy:** `MANUAL_START_OPERATIONS` (Pol:247-252) is in `HUMAN_ANALYST_ONLY_OPERATIONS` (Pol:310) and `SERVICE_IDENTITY_REFUSED_OPERATIONS` (Pol:564). **Handler:** takes the caller from `ctx.state` with the policy's `humanAnalyst` fact. **Assignee rule:** `OWN_REQUEST` first (MS `assertManualStartAssignee`), then `assertAssignedAnalyst` (`request-assignment-policy.ts:178-191`). **Tests:** `manual-start.integration.test.ts:431`, `:450` (Sam, unassigned, own request, the Admin, Jane and the service identity are refused, with nothing written) |
| T-22-37 | 22-14 | Repudiation | medium | mitigate | CLOSED | The record carries the `started-without-ai` governance entry (`questionnaire-generation-workflow.ts:393`); no run or AI fact is written. Tests `:110`, `:467`, `:597`, `:631` |
| T-22-38 | 22-14 | Tampering | medium | mitigate | CLOSED | Lock, then the assignee and `manualStartAvailability` checks inside the transaction (`questionnaire-generation-workflow.ts:385-391`; `assessment-workflow.ts:1835-1845`). A running job is refused `job-running` (tests `:198`, `:371`) |
| T-22-38a | 22-14 | Denial of service | medium | mitigate | CLOSED | The manual envelope parses (`ai-provenance.ts:78-87`). `aiReviewOf` returns `none` for it (`assessment-workflow.ts:576-582`) |
| T-22-39 | 22-15 | Information disclosure | low | mitigate | CLOSED | `manual-start.integration.test.ts:659`: Jane's reads carry neither `manualStart` nor `started-without-ai` |
| T-22-40 | 22-15 | Spoofing | low | mitigate | CLOSED | `manualStartStateFor` (MS) computes `viewerMayStart` and `blockedBy` on the server. The web reads `state.viewerMayStart` (`W/src/features/generation/manual-start.tsx:61`). The operation re-checks |
| T-22-40a | 22-15 | Repudiation | medium | mitigate | CLOSED | `W/src/features/ai-assistance/ai-provenance-domain.ts:34`: no AI header when `manualStart` is set and `generatedAt` is null. Domain test present |
| T-22-40b | 22-15 | Repudiation | medium | mitigate | CLOSED | `QUESTIONNAIRE_STARTED_STEP` (`request-lifecycle.ts:46`); `recent-activity.ts:24`, `:41`; web `request-domain.ts:34`, `analyst-dashboard-presentation.ts:636`. Test: `manual-start.integration.test.ts:695` |
| T-22-41 | 22-16 | Elevation of privilege | high | mitigate | CLOSED | Cat: `role.security_analyst_agent.functionIds` is `[]` and no Function lists it. The refused and human-only sets are kept; `serviceAgent` gets 403 on every such row (`authorization-matrix.integration.test.ts:388`). Test: `agent-role-withdrawal.integration`. R-08-42 is closed |
| T-22-42 | 22-16 | Elevation of privilege | medium | mitigate | CLOSED | The `holds-agent-role` note (`role-assignments.ts:93`, `:111`); `agent-role-withdrawal.integration.test.ts:100-107` |
| T-22-52 | 22-16 | Tampering | medium | mitigate | CLOSED | Contract pins hold: bearer 129 and both digests never re-pinned |
| T-22-43 | 22-17 | Spoofing | high | mitigate | CLOSED | **Web:** `W/src/lib/auth/development-runtime.ts` is unchanged since the base. The Admin is added only to `developmentRoles` and `developmentFixtureIdentityForRole`, behind `isDevelopmentRuntime()` (`development-session-adapter.ts:55`, `:74`, `:81`). `production-hardening.spec.ts:621` lists `avery.quinn`. **Strapi:** `developmentIdentityEnabled` is unchanged. The persona is seeded only behind `csrmUatFixturesEnabled()` (`seed-assessment-navigation-lifecycle.ts:165`, `:191`), and `developmentFixtureSubject` is gated |
| T-22-17-01 | 22-17 | Tampering | medium | mitigate | CLOSED | `9b7179f88` changes only `Gate`, in pin values only; `Gate` equals `PHASE_22_GATE`'s copy |
| T-22-45 | 22-18 | Elevation of privilege | medium | mitigate | CLOSED | `strapi-capabilities.ts:8-11` holds a capability only when every anchor is granted; `:37` and `:39` anchor `configuration:manage` and `access-review:read` to served operations. Strapi refuses every write (T-22-04-01, T-22-05-01, T-22-10a) |
| T-22-46 | 22-18 | Information disclosure | low | mitigate | CLOSED | Each Admin page checks its capability before its first read: change-log:29-33, role-holders:30-34, configuration:25-28, configuration/[settingKey]:35-38, divisions:38-41, shared-views:33-37, [collection]/[documentId]:66-67, new:26-32, import:31-45 |
| T-22-54 | 22-18 | Information disclosure | medium | mitigate | CLOSED | `admin-configuration.spec.ts:540-603` (SC4: every Phase 21 route in the browser and every read in Strapi); `administration-admin-role.integration.test.ts:288` |
| T-22-47 | 22-19 | Information disclosure | medium | mitigate | CLOSED | `access-review:read` is checked before the read on the change log (`change-log/page.tsx:30` → :33) and role holders (`role-holders/page.tsx:31` → :34). Strapi refuses as in T-22-30 |
| T-22-48 | 22-19 | Tampering | low | mitigate | CLOSED | No `dangerouslySetInnerHTML` in `W/src` or `W/app` outside tests |
| T-22-49 | 22-20 | Tampering | medium | mitigate | CLOSED | `configuration-actions.ts:30-36` parses with `settingUpdateInputSchema.safeParse`, then the key's value schema. Strapi's CP parsers are authoritative |
| T-22-50 | 22-20 | Repudiation | low | mitigate | CLOSED | `parseUpdateBody` requires `reason` (up to 500 characters), else 400 `CONFIGURATION_INVALID` (CSS:246-272) |
| T-22-51 | 22-20 | Information disclosure | low | mitigate | CLOSED | `configuration:manage` is checked before the read (`configuration/page.tsx:26`, `[settingKey]/page.tsx:36`) |
| T-22-21-01 | 22-21 | Elevation of privilege | high | mitigate | CLOSED | `divisions/page.tsx:39` checks before `listDivisions` (:41). Strapi as in T-22-10a |
| T-22-21-02 | 22-21 | Tampering | medium | mitigate | CLOSED | `lists-actions.ts:56-98`: every action is zod-parsed. Strapi's `parseLabelBody` and `normaliseListLabel` (RL:278-288) |
| T-22-21-03 | 22-21 | Information disclosure | low | accept | ACCEPTED | See the Accepted Risks Log |
| T-22-21-04 | 22-21 | Denial of service | low | mitigate | CLOSED | `list-editor.tsx:53-54`: a refused move rolls back whole; nothing is retried |
| T-22-22-01 | 22-22 | Elevation of privilege | medium | mitigate | CLOSED | The retire controls are drawn only with `canManage` (`administration-workspace.tsx:510`, `:561`). Strapi as in T-22-23 |
| T-22-22-02 | 22-22 | Tampering | low | mitigate | CLOSED | The editors offer the active picker list only. Strapi refuses `RISK_TYPE_RETIRED` (T-22-22) |
| T-22-22-03 | 22-22 | Information disclosure | medium | mitigate | CLOSED | `treatment-schema.ts:26-33`: `ownerMitigationControlSchema` is `.strict()` with no effectiveness, evidence or review date; `ownerRiskDetailSchema` is strict (:36-53) |
| T-22-23-01 | 22-23 | Elevation of privilege | low | mitigate | CLOSED | `eligibleOwnerIds` marks who is eligible (`shared-views.tsx:138-154`). Strapi refuses `VIEW_OWNER_NOT_ELIGIBLE` (T-22-33) |
| T-22-23-02 | 22-23 | Information disclosure | low | mitigate | CLOSED | `shared-views/page.tsx:34` checks before `listSharedViews` (:37) |
| T-22-23-03 | 22-23 | Information disclosure | low | mitigate | CLOSED | `shared-views.tsx` has no `/app/risks` link or href; definitions only |
| T-22-23-04 | 22-23 | Repudiation | low | mitigate | CLOSED | `cycle-times-repository.ts:533` logs "CSRM queue ageing does not add up" |
| T-22-24-01 | 22-24 | Elevation of privilege | medium | mitigate | CLOSED | The pill shows only when `state.viewerMayStart` (`manual-start.tsx:61`). Strapi's refusal order as in T-22-36 |
| T-22-24-02 | 22-24 | Repudiation | medium | mitigate | CLOSED | `ai-provenance-domain.ts:34`. The Requestor's view is unchanged (T-22-39) |
| T-22-24-03 | 22-24 | Spoofing | low | mitigate | CLOSED | `manualStartReasonSentence` (`ai-provenance-domain.ts:45`) names the Admin's AI data policy |
| T-22-25-01 | 22-25 | Tampering | medium | mitigate | CLOSED | `admin-configuration.spec.ts:20-22`, `:44-60` capture before and restore through Strapi in `finally` (:234-235, :441-443, :533-534). The `PHASE22_DEFAULTS_NOT_HELD` guard is at :65-88 |
| T-22-25-02 | 22-25 | Elevation of privilege | high | mitigate | CLOSED | `admin-configuration.spec.ts:603` (SC4); `administration-admin-role.integration.test.ts:288` |
| T-22-25-03 | 22-25 | Repudiation | high | mitigate | CLOSED | `Gate` is byte-identical to `PHASE_22_GATE`'s copy. The schema freeze holds (T-22-01). The amendments are recorded (P22-E1, E4, E6), and every other gate commit changes pin values only |
| T-22-26a | 22-26 | Spoofing | medium | mitigate | CLOSED | `decisionReviewActFacts` (`decision-review-act.ts:59`) serves the reviewer from the act's own facts and re-reads under the lock (:125, :135) |
| T-22-26b | 22-26 | Information disclosure | low | accept | ACCEPTED | See the Accepted Risks Log |
| T-22-26c | 22-26 | Tampering | medium | mitigate | CLOSED | Contract pins hold |
| T-22-26d | 22-26 | Elevation of privilege | low | mitigate | CLOSED | The editor follows the served list. 17.1's save-side approver checks (`executive-approvers.ts`, the batch and risk writes) still refuse an ineligible or unneeded approver |
| T-22-29-01 | 22-29 | Information disclosure | medium | mitigate | CLOSED | As T-22-26: the analyst-only grant, the `humanAnalystOnly(200)` row and the service refusal |
| T-22-29-02 | 22-29 | Tampering | medium | mitigate | CLOSED | `checkRequestListValues` gives 400 whatever the browser sends (T-22-24) |
| T-22-29-03 | 22-29 | Repudiation | low | mitigate | CLOSED | The images are in IMG; strips and digests as in the contract pins |
| T-22-29-04 | 22-29 | Tampering | high | mitigate | CLOSED | `7a0689169` changes only `Gate`, in pin values only (word-diff); `Gate` equals `PHASE_22_GATE` |
| T-22-29-05 | 22-29 | Elevation of privilege | low | accept | ACCEPTED | See the Accepted Risks Log |
| T-22-30-01 | 22-30 | Elevation of privilege | medium | mitigate | CLOSED | `ReferenceHistory` renders only when not `readOnly` (`administration-form.tsx:263`), and `readOnly = !can('reference-data:manage')` (`[documentId]/page.tsx:69`). Strapi refuses analysts' change reads (`ADMIN_ONLY_OPERATIONS`) |
| T-22-30-02 | 22-30 | Information disclosure | low | mitigate | CLOSED | The suggestions read is human-analyst-only (T-22-26) |
| T-22-30-03 | 22-30 | Tampering | low | mitigate | CLOSED | 17.1's round lock refuses approver changes in a round (`ACCEPTANCE_ROUND_OPEN`, `contest-rules.ts:242`, `acceptance-rounds.ts`) |

---

## Unregistered threats

New surface found by the direct scan that no register entry names. Neither item blocks.

| ID | Severity | Surface | Finding | Status |
|----|----------|---------|---------|--------|
| U-1 | low | The Admin's usage reads | `requireAdministrationReadScope` admits the Admin to the four usage reads (`routes/reference-usage.ts`). They return counts over the analysts' register for each reference record: open risks by residual rating, under assessment and requests naming it (`reference-usage.ts:61-120`). Counts only, no rows or links. | Informational. It is the approved design: 22-CONTEXT "Usage for the Admin: plain counts with no links" and the re-grant (D-06; Phase 20 D-24). T-22-04-02 and T-22-54 ("no metrics") hold for the Phase 21 reads, not for these per-record counts |
| U-2 | low | Role holders "Requestor only" | `reviewedPerson` keeps any active identity with no role in any application as Requestor only (AR:200-224). That is the birthright, but it also lists any identity another workstream created before giving it a role. | Informational; it is consistent with D-07 and ruling 19 (only holders of another Application's role are excluded) |

---

## Cross-cutting checks

| Check | Result | Evidence |
|-------|--------|----------|
| Admin role separate from the analysts', with no analyst grant | Pass | Cat walk: `role.admin` holds 17 Functions, overlapping `role.security_analyst` only in the 8 reference reads. The human-only rows assert `admin` 403 (`authorization-matrix.integration.test.ts:392-393`) |
| Service agent's grants withdrawn (D-09) | Pass | `functionIds: []`; no Function lists the agent; the refused and human-only sets are kept (T-22-41) |
| Every new Strapi route behind `csrm-authorization` | Pass | Six new route files (`risk-type-retirement`, `access-review`, `configuration-settings`, `request-lists`, `manual-start`, `shared-view-governance`), each with `idambox-keycloak`, `global::csrm-app-enabled` and `global::csrm-authorization`. The two changed route files move to `requireAdministrationReadScope` (reads) and `requireAdminScope` (writes) |
| Configuration writes Admin-only, with a reason, and recorded | Pass | `requireAdminScope` plus `actorOf`. A reason is required for settings. One change row in the act's transaction for settings, lists, Risk Types, reference data and shared views (the seven `writeConfigurationChanges` callers). Panel edits are recorded (RRC, RFC) |
| Change-log and role-holder reads, and the person filter, leak nobody outside the review (ruling 19) | Pass (one read case behaviour-unverified, R-1) | `reviewedPerson`, the one selection, the person filter through `selectedBy`, and closed parsers (`/^[A-Za-z0-9_-]{1,64}$/`, AR:402). An outsider gives no rows |
| AI data-policy ceiling enforced, with refusals | Pass | One `readAiDataPolicyConfiguration` decision, eight callers, fail closed in production (T-22-14) |
| Manual start refused to automation, human Security Analyst assignee only | Pass | Human-only and service-refused sets, `humanAnalyst` from the policy, and the assignee rule in the locked transaction (T-22-36, T-22-38) |
| Dev identity fixture unreachable with the dev flags off | Pass | Web `development-runtime.ts` unchanged; Strapi `developmentIdentityEnabled` unchanged; seed behind `csrmUatFixturesEnabled()`; fixture-email scan lists the Admin (T-22-43) |
| Exports log their filters | Pass | `auditQuery` / `changeLogAudit` (AR:696-705, :831-843); one line per attempt (RE:391-475); concurrency 429 and byte 422 (T-22-32a's residual open) |
| Record-level authorisation on every new read | Pass | The Admin reads are Admin-only with no record scope needed. `form_metadata` serves labels only. The owner read's new fields use the owner scope's allow-list (T-22-09a). The manual-start state is on analyst projections only (T-22-39). Usage reads are counts only (U-1) |
| Shared backend counts and pins | Pass | Served 197→223 (+26, exactly the phase's routes); settings 133; bearer 129; both digests unchanged; realm change limited to `avery.quinn` |
| Dependencies, gate | Pass | No manifest or lockfile change. `Gate` equals `PHASE_22_GATE`; every gate commit is a recorded amendment or changes pin values only |
| AI advisory | Pass | Phase 22 narrows the AI (the ceiling, the slot limit, Accept proposals capped at Moderate) and adds a start without AI; no AI path gains a write |

---

## Residuals

| ID | Residual | Owner |
|----|----------|-------|
| R-1 | `role-holders.integration`'s ruling-19 read case (:186) and its C-W7 `sinceBefore` case fail in setup with a 60 s `KnexTimeoutError`. P22-E6 rules them LMS-owned (22-25-SUMMARY.md:131). T-22-30a rests on the code at L2 and on the passing export case (:331), which uses the same `roleHolderPopulation` selection | LMS, then the pilot (re-run when LMS's guard is fixed) |
| R-2 | 22-VERIFICATION.md is `human_needed`: the admin-panel role change, the hidden Content Manager types, NVDA, the appetite confirmation and the draft started without AI in the browser. The P22-E9 gap closures landed after gate run 2 (`dd4f3c3d9`) | The pilot |
| R-3 | P22-E1 item 11 is accepted design: the appetite has no floor; peer approval can be turned off; the Admin's AI ceiling overrides the operator variable; the Admin may also be a risk owner or approver (segregation of duties is the operator's question) | The operator |
| R-4 | R-08-47 to R-08-50 stay open: panel reads, writes outside an admin-panel session, query-layer or console role writes, the in-process configuration store. R-08-37 carries P22-E3 (no physical unique index on the setting key or list labels) | Before a multi-process or PostgreSQL deployment |
| R-5 | Every commit has the same git author, so "the pilot's commit" (`5cf5c9193`) rests on its subject and the P22-E2 ruling, not on authorship | Informational |

---

## Accepted Risks Log

| Threat ID | Severity | Accepted by | Rationale | Premise re-checked |
|-----------|----------|-------------|-----------|--------------------|
| T-22-SC | low | 22-01 to 22-26, 22-30 `<threat_model>` | No Phase 22 plan adds a package | Yes: no `package.json`, lockfile or workspace manifest diff since `de1b9bdc` |
| T-22-06 | low | 22-03 `<threat_model>`; R-08-47 | Strapi administrators may read the configuration, change-log and list rows by a direct Content Manager URL; it is a privileged operator read outside CSRM's role model | Yes: R08:142 exists; the four types are `visible: false` and cannot be written (T-22-05) |
| T-22-04-06 | low | 22-04 `<threat_model>` | The development identity header and the realm user exist only in development and E2E | Yes: `developmentIdentityEnabled` unchanged; the persona seed is behind `csrmUatFixturesEnabled()`; no import of `e2e/helpers/strapi-api` from `W/src` or `W/app` |
| T-22-09b | low | 22-09 `<threat_model>`; amendment 3 | Earlier decision-review rationales are shown to the risk's own people, who already see the latest | Yes: the owner read is scoped to the risk's people (`owner-risk-read.ts`) |
| T-22-10b | low | 22-10 `<threat_model>` (lock order) | The list writes take only division locks | Yes: RL takes no request lock (no `withRequestLock`) |
| T-22-21-03 | low | 22-21 `<threat_model>` | The editor's use counts are figures the Admin's Function serves; no request content | Yes: served by the Admin-only list read |
| T-22-26b | low | 22-26 `<threat_model>` | Both reads already serve the risk owner's and the approver's names to the same readers | Yes: 22-26-SUMMARY.md:243; no new reader |
| T-22-29-05 | low | 22-29 `<threat_model>` | The e2e helpers are test code only | Yes: `strapi-api.ts` is not imported by `W/src` or `W/app` (the `strapi-helper` gate group) |

T-22-26 was `transfer` (22-10 → 22-29). The transfer is realised: 22-29 narrowed `field_suggestions_api` to `role.security_analyst` (Cat; M:2176).

---

## Notes

- **Open, non-blocking: T-22-32a.** **Fix:** add a dated Phase 22 (22-12) sentence to R-08-36 (R08:193). It should say that `EXPORT_CONCURRENCY_PER_ACTOR`'s slots are an in-process `Map` keyed by documentId (RE:39-50), so a multi-instance deployment bounds each person per instance. Optionally cross-reference it from R-08-50. The code bounds are in place.
- **Presentation gates.** The web capability gates only decide what renders. Every closing verdict above rests on Strapi's policy and catalogue, with the web gate as defence in depth.
- **Targeted run.** Six unit files, 38 tests, all passed (Node 24.22.2, compiled 2026-12-12 15:47; their imported sources are unchanged since, and the guards read `src` at run time).

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-13 | 119 | 118 (109 mitigated, 8 accepted, 1 transferred) | 1 non-blocking (T-22-32a, medium); 0 blocking | GSD security auditor at `635e71877`: read-only (git, grep and Read; one `python3 -I` catalogue walk; one targeted `node --test` of 6 unit files, 38/38 passed) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in the Accepted Risks Log
- [x] `threats_open: 0` confirmed (T-22-32a is open below `block_on: high`)
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-13. T-22-32a's residual sentence, and R-1 and R-2, are for the pilot.
