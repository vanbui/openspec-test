# Phase 17 plan check, iteration 2, re-check round 2: lane D

**Lane:** D (17-15 to 17-19 and the gate)
**HEAD:** `ee08dc69` (code at `861b3010`). **Date:** 2026-10-26. **Mode:** read-only. No suite, build or server was run. Dry runs used only the throwaway clone in `$S/gate-sim`.
**Verdict:** ISSUES FOUND, advisory only. **0 BLOCKERs, 0 WARNINGs, 4 INFO.** RD-B1, RD-W1 to RD-W5, RD-I3 and RD-I4 are RESOLVED. RD-I1 and RD-I2 are worker notes for decisions 8 and 13, not plan defects. They are still open: neither is yet in `17-PLAN-CHECK.md`. No round-2 edit broke a verify.

## 1. Probes (all with `--ws csrm`)

- `verify plan-structure`: 17-15 to 17-19 are valid, with 0 errors, 0 warnings and 3 tasks each.
- `frontmatter validate --schema plan`: all five are valid, with nothing missing.
- `check verify-failure-directions 17`: ok. `check verify-command-paths 17`: not_applicable.
- Re-extraction to `$S/17-auto-R2D/` gave 57 commands. `bash -n` passes on all 15 of my lane's commands.
- Against the round-1 extraction (`$S/17-auto-RD/`), 11 commands are byte-identical. These are 17-15 to 17-17 (whose plans round 2 did not touch), 17-18-1 and 17-18-3. Only four commands changed:
  - 17-18-2 adds `list-export-placement.test.tsx`;
  - 17-19-1 and 17-19-2 add the value-7 line;
  - 17-19-3 is the new gate.

## 2. Resolution

| Finding | Status | Evidence |
| --- | --- | --- |
| RD-B1, Home's line 2 | RESOLVED | See section 3.2. |
| RD-W1, the Keycloak scope | RESOLVED | Mutation dry run: the four round-1 misses now fail with `KEYCLOAK_EXCEPTION_SCOPE`. These are the guard removed, a temporary password, Riley disabled, and a password other than `riley`. |
| RD-W2, the conformance scope | RESOLVED | The alert replaced by a comment now fails with `CONFORMANCE_EXCEPTION_SCOPE`. The gate's two pairs equal 17-10:134's two edits and today's `design-system-conformance.spec.ts:207`, `:209`. |
| RD-W3, skipped tests | RESOLVED (see R2D-I3) | Section 3.4. |
| RD-W4, the parity entry | RESOLVED (see R2D-I2) | Section 3.3. |
| RD-W5, scope | RESOLVED; the 32 files are still a decision item | Task 1's `<files>` (17-18:213) has 18 files and no `assessment-list.tsx`. Task 2's (:267) has 13 files with `assessment-list.tsx` and its test. Task 1's vitest still runs `src/features/assessments` and `src/features/exports`, and the existing analyst-list tests are unaffected there. The pilot rules on the 32 files beside decision 11. |
| RD-I3, background run | RESOLVED | 17-18:201 runs Task 1's verify and its Strapi RED run in the background; :230 and :236 say the same. VALIDATION 17-18-01 is `(bg)`. |
| RD-I4, the identity gate | RESOLVED | The gate now runs `git diff --quiet "$BASE"..HEAD -- apps/backend/src/utils/development-identity-enabled.ts apps/csrm/src/lib/auth/development-runtime.ts`. The round-1 mutation now fails. See R2D-I1 for what remains unwatched. |
| RD-I1, RD-I2 | OPEN (worker notes) | Not lane D's to fix. Neither is in `17-PLAN-CHECK.md` yet, for decisions 8 and 13. |

## 3. The six points

1. **The gate.**
   - `cmp "$S/17-auto-R2D/17-19-3.sh" "$S/17-19-gate.sh"` is silent (`GATE_CMP_OK`).
   - `17-gate-sim.cjs`, run under Node 24.19.0:
     - the base tree FAILs, as expected;
     - the simulated end PASSes;
     - `SUMMARY positive=PASS mutations=22 unexpected-passes=0`.
     - This is the round-1 file (09:15), not the 28-mutation simulation the addendum mentions; no newer simulation is in `$S`. Its 22 mutations plus my 6 below make 28.
   - `17-recheck-D-mut.cjs`: the good state PASSes and all 6 round-1 misses FAIL.
   - My new mutations (`$S/r2D-mut2.cjs`):
     - These FAIL, correctly: Riley given `requiredActions: ["UPDATE_PASSWORD"]`; Riley given `emailVerified: false`; Riley given an added `realmRoles`.
     - These PASS: `apps/backend/src/middlewares/csrm-development-identity.ts` changed; `apps/backend/config/middlewares.ts` changed; a file in `apps/csrm/src/lib/auth/` changed. The last is legitimate: 17-02 edits `development-session-adapter.ts`, so the directory cannot be frozen. The first two are R2D-I1.
   - VALIDATION's "Phase gate" row (:40) names the same checks: `KEYCLOAK_EXCEPTION_SCOPE` field by field, the fixture text, the two development-identity modules after the env flags, and `CONFORMANCE_EXCEPTION_SCOPE` with both pairs. Row 17-19-03 (:190) matches.
   - In the plan, `KEYCLOAK_EXCEPTION_SCOPE` and `CONFORMANCE_EXCEPTION_SCOPE` appear 6 times each, and `development-identity-enabled` 4 times, across `fails_when`, acceptance, `<verification>`, the gate decision, the truth and T-17-55.
   - Cross-plan: the textual compares match what 17-02 and 17-10 say to write.
     - 17-02:171 has the comment edit `the two local fixture people` to `the local fixture people`, which is today's `development-fixture-subjects.ts:6`. Its new entry follows Bob's line (:16). Its realm user copies Jane's block, which has `emailVerified` and `requiredActions: []`.
     - 17-10:134 has the two UI-D14 edits.
2. **RD-B1.**
   - 17-08 defines both fields on `MyRiskAssessmentSummary`:
     - in its truth (:41) and contract (:115): `roundOpenedAt` is a nullable date-time and `yourResponseDraft` a boolean;
     - its repository serves them (:185), checked by its acceptance (:194, `ROUND_PAIR_FAIL`, and a grep of the repository);
     - its parser accepts them (:178);
     - a mounted case pins both values (:175).
   - 17-18 reads the same three names:
     - the truth :54, the interfaces :180, the Home decision :170, and Task 2 :270, :279, :284, :286 and :294;
     - `{n}` is `roundNumber`; `{date}` is `roundOpenedAt` as `LocalInstant style="date"` (today's `requestor-home.tsx:109`, `:216`);
     - ` · Draft saved` is added only when `yourResponseDraft` is true.
   - The carriers:
     - The Home service reads `listMyRiskAssessments` with `awaiting: 'me'` (:169). Task 2's acceptance requires `requestor-home-service.ts` or `requestor-home.tsx` to read both fields (:294).
     - The My list's mapper `myRiskAssessmentListItem` leaves them out on purpose (:151, D-23), because the list does not render them. That is consistent: Home reads the parsed service item, not the list item.
3. **RD-W4.** 17-08:178 has the full schema holding only the contract's bounds, so it accepts empty and very long unbounded strings, while the grandfathered `listMyReleasedAssessments` still rejects a boundary payload. 17-18:145-149 has:
   - an entry with no `narrowedPaths`;
   - a failure fixed only on the schema's own fields;
   - never `assessmentSummarySchema` or `documentIdSchema` touched;
   - `STALE_GRANDFATHER` (:1289-1297) as the guard.

   The two agree. The `:211` assertion is named at :157, :216, :225, :231 and :248, and the text exists today (`released-assessment.test.tsx:211`). R2D-I2 adds a precision.
4. **RD-W3 against Playwright 1.58.2** (`node_modules/.pnpm/playwright@1.58.2/.../lib/reporters/base.js:187-212`).
   - `generateSummaryMessage` prints `  N flaky`, `  N skipped` and `  N did not run`, each on its own line, with a two-space indent. So `^ *[0-9]+ (skipped|flaky|did not run)` matches them.
   - Per-test lines (`  -  2 [desktop] …`, `  ok 1 …`) do not match.
   - `interrupted` and `failed` make the exit non-zero, so they are covered.
   - Colours are on only with `FORCE_COLOR` or `DEBUG_COLORS` (base.js:87-92). Neither is set in this shell, and the captured output is not a TTY. See R2D-I3.
   - The local config uses the list reporter (`playwright.config.ts:151`, `CI` unset), and both verifies pass `--reporter=list`.
5. **RD-W5 and RD-I3.** RESOLVED, as in the table.
6. **Regressions.** None. 17-18-1 and 17-18-3 are byte-unchanged. The 17-19-1 and 17-19-2 additions sit after the title greps and before the clean tree. The gate still passes the simulated end. VALIDATION rows 17-18-01 to 17-19-03 (:185-190) match the commands.

## 4. New findings (INFO only)

**R2D-I1 (17-19 gate). The development-identity middleware and the middleware config are unwatched.**
- **Required property:** no Phase 17 change weakens the development identity.
- **Evidence:** changes to `apps/backend/src/middlewares/csrm-development-identity.ts`, the resolver, and to `apps/backend/config/middlewares.ts` pass the gate (dry run). No Phase 17 plan lists either file. The Strapi suite's identity tests cover the behaviour, so this is advisory.
- **Example:** add both paths to the gate's `git diff --quiet` line. If the gate changes, re-paste it into Task 3 and re-run `cmp`.

**R2D-I2 (17-08 and 17-18). The client-only bounds the My parser must drop are not listed.**
- **Required property:** the executor knows which bounds the boundary modes reject.
- **Evidence:**
  - The contract leaves `AssessmentSummary.documentId`, `assessmentNumber`, `summary` and `ActiveUserSummary`'s two strings unbounded.
  - Today's parsers bound them: `documentIdSchema` (:12), the `assessmentNumber` min/max, `boundedString` at max 65,535 while `boundary-long` serves 70,000 characters, and `activeUserSchema` (:35-38). The grandfather reason at `contract-response-parity.test.ts:129` lists exactly these.
  - `generatedBy` is served as the object branch in the boundary modes, because the parity test picks a union's first branch (:355-366).
  - So the My parser needs its own unbounded forms of all five. Neither plan says so.
  - 17-18:148 names only `assessmentSummarySchema` and `documentIdSchema` as never-loosen. `activeUserSchema` and `boundedString` are also shared, and the general rule there ("a schema another parser reads") covers them. The verify's `STALE_GRANDFATHER` check catches a wrong loosening, so this is self-correcting.
- **Example:** name the five fields in 17-08:178 or 17-18:146.

**R2D-I3 (17-19 Tasks 1 and 2). The value-7 check passes vacuously with colours on.**
- **Required property:** the no-skip check cannot pass on a skipped run.
- **Evidence:** with `FORCE_COLOR` set, the summary line is `ESC[33m  1 skipped ESC[39m`, and the `^ *[0-9]+` anchor misses it (dry run: `VACUOUS PASS`). Today `FORCE_COLOR` is unset here and the output is not a TTY, so the check works.
- **Example:** run the command with `FORCE_COLOR=0`, or strip ANSI codes before the grep.

**R2D-I4 (the gate on this host). The Git Bash default `node` fails the gate's first check.**
- **Required property:** the gate's environment is the one it checks for.
- **Evidence:** in this shell, `node` resolves to `/c/nvm4w/nodejs/node`, v22.19.0. The gate's first check requires 24.19 or later, and so does the simulation. `/c/Program Files/nodejs/node` is v24.19.0. The check fails closed, at once.
- **Example:** the executor puts Node 24.19 first on `PATH`, as the worker's runs did.

```yaml
issues:
  - {plan: "17-19", dimension: verification_derivation, severity: info, required_property: "No Phase 17 change weakens the development identity", description: "csrm-development-identity.ts and config/middlewares.ts changes pass the gate (dry run)", fix_hint: "Add both to the gate's git diff --quiet line, then re-paste and cmp"}
  - {plan: "17-08, 17-18", dimension: cross_plan_data_contracts, severity: info, required_property: "The executor knows which client-only bounds the boundary modes reject", description: "documentId, assessmentNumber, summary (65,535 vs 70,000) and generatedBy's two strings are contract-unbounded; activeUserSchema and boundedString are shared but 17-18:148 does not name them; STALE_GRANDFATHER catches a wrong loosening", fix_hint: "Name the five fields"}
  - {plan: "17-19", dimension: verification_derivation, severity: info, required_property: "The no-skip check cannot pass on a skipped run", description: "With FORCE_COLOR set, the coloured summary line evades ^ *[0-9]+ (dry run)", fix_hint: "FORCE_COLOR=0, or strip ANSI codes"}
  - {plan: "17-19", dimension: task_completeness, severity: info, required_property: "The gate runs under the Node it requires", description: "The Git Bash default node is v22.19; the gate needs 24.19", fix_hint: "Put Program Files nodejs (24.19) first on PATH"}
```

## 5. Dry runs

| Run | Result |
| --- | --- |
| `cmp` of 17-19 Task 3 with `$S/17-19-gate.sh` | identical |
| `17-gate-sim.cjs`, Node 24.19 | positive PASS; 22 of 22 mutations FAIL |
| `17-recheck-D-mut.cjs` | good state PASS; 6 of 6 FAIL; the `.env.example` case makes no change |
| `$S/r2D-mut2.cjs`, 6 new mutations | 3 FAIL (Riley's fields); 3 PASS (two are R2D-I1; the `lib/auth` one is legitimate) |
| The value-7 regex, on plain and coloured summaries | plain caught; coloured missed (R2D-I3) |
| `git status` of the repository | clean |

## 6. What holds

- Waves, `depends_on`, requirements, commit subjects and `files_modified` are unchanged. 17-18 still has 32 files and 17-19 has 6.
- 17-15 to 17-17 are byte-unchanged since round 1.
- The names Phase 17.1 cites are unchanged.
- VALIDATION's Phase gate row and rows 17-18-01 to 17-19-03 equal the plans' commands and behaviours.
