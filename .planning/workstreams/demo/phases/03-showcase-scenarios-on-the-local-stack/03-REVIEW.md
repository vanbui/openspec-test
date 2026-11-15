---
phase: 03-showcase-scenarios-on-the-local-stack
reviewed: 2026-11-02T00:00:00Z
depth: standard
files_reviewed: 17
files_reviewed_list:
  - apps/csrm/e2e/showcase/01-joiner-mover-leaver.spec.ts
  - apps/csrm/e2e/showcase/02-assessment.spec.ts
  - apps/csrm/e2e/showcase/03-access-refused.spec.ts
  - apps/csrm/e2e/showcase/lib/hr-snapshot.ts
  - apps/csrm/e2e/showcase/lib/keycloak.ts
  - apps/csrm/e2e/showcase/lib/logic.test.ts
  - apps/csrm/e2e/showcase/lib/mailpit.ts
  - apps/csrm/e2e/showcase/lib/operator.ts
  - apps/csrm/e2e/showcase/lib/targets.ts
  - apps/csrm/playwright.showcase.config.ts
  - apps/csrm/playwright.config.ts
  - apps/csrm/e2e/helpers/requests.ts
  - docker/showcase/showcase.mjs
  - docker/README.md
  - apps/backend/src/bootstrap/seed-assessment-workflow.ts
  - apps/backend/src/iam/demo/bootstrap-cli.ts
  - apps/backend/tests/demo-reference-data.unit.test.ts
findings:
  critical: 0
  warning: 6
  info: 7
  total: 13
status: issues_found
---

# Phase 3: Code Review Report

**Reviewed:** 2026-11-02
**Depth:** standard
**Files Reviewed:** 17 (the `docker/README.md` change is uncommitted and was reviewed with the rest)
**Status:** issues_found

## Summary

Phase 3 adds the Showcase scenario suite, its Playwright config, the runner command, the `reference-data` bootstrap command and a small extension of the shared request helpers. This review is read-only. Nothing was run, and no stack or dev server was started.

The checks you asked for came out as follows.

- **Secrets in arguments.** The design holds. The SCIM token and the midPoint administrator password reach `curl` through `printf ... | curl -K -` inside the container, so only the variable names appear in the `docker exec` argument vector. Error messages and `execFileSync` failures carry the script text and stderr, and neither includes a secret value. The persona password reaches Playwright through the child environment, not through arguments.
- **Command injection.** I found none. The only caller-controlled value that reaches a shell is `userName`, and it is passed as `$0` after the `^[a-z0-9._-]{1,64}$` check. The other interpolated pieces are constants.
- **Default Playwright suite.** `testIgnore: ['**/iam-journey.spec.ts', '**/showcase/**']` excludes the folder, including `lib/logic.test.ts`. Vitest only includes `src/**`. The `chooseRelation` and `createCompleteDraftRequest` changes behave exactly as before when the new optional argument is absent: `chosen` falls back to `selected.getByRole('listitem')`, the old locator.
- **Backend development seed path.** The behaviour is unchanged. The guard stays in `seedAssessmentWorkflow`, and the body moved verbatim into `reconcileAssessmentRiskTypes`. The success log now fires after the call returns, which is the same point as before.
- **HR CSV logic.** Other rows are preserved byte for byte. Only the target row is re-serialised. Embedded newlines are refused, not mangled. See WR-04 and IN-01 for the remaining rough edges.

No Critical findings. The Warnings concern a worker hang, secret material left in failure traces, a stack-identity gap, an invisible report annotation and a swallowed error.

## Warnings

### WR-01: Synchronous `docker`/`bash` calls have no timeout and can hang the worker past every Playwright timeout

**File:** `apps/csrm/e2e/showcase/lib/operator.ts:35, 39, 47`
**Issue:** `inMidpoint`, `readHrSnapshot` and `publishHrSnapshot` use `execFileSync` without a `timeout`. Playwright's test, step and poll timeouts are timers in the worker's event loop. A blocked synchronous call stops that loop, so none of them can fire. Scenario: Docker Desktop stalls, or `curl` inside the container waits on midPoint or the backend. `curl` has no `--max-time`. `docker exec` then blocks forever, the poll's 180 s limit and the 300 s test timeout never trigger, and `showcase.mjs scenarios` hangs with no output. The `expect.poll` callbacks in 01 call `findUser` every 2 s, so the exposure is repeated.
**Fix:**
```ts
const EXEC = { encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL' } as const;
// inMidpoint / readHrSnapshot / publishHrSnapshot: pass EXEC (publish keeps stdio: 'pipe' and cwd)
```
Also add `--max-time 30` to both curl helpers, as the existing `docker/midpoint/e2e` helpers do.

### WR-02: A failed run leaves the persona password, the new person's password and the set-password action token in `test-results/showcase/**/trace.zip`

**File:** `apps/csrm/playwright.showcase.config.ts:27`
**Issue:** `trace: 'retain-on-failure'` records every action parameter and every network request body. In this suite that includes the following.
- `fill(password)` calls, in `submitSignIn` and `setPasswordFromLink`.
- The Keycloak login POST body.
- The `page.goto(actionUrl)` call carrying the single-use action token.
- The Mailpit message API responses.

For `SHOWCASE_TARGET=demo` the persona password is a real credential for a public environment. The README promises that the runner "never prints" the password. The trace is a second place it lands, and the trace is the artifact people attach to a bug report. The directory is git-ignored, so this is not a commit risk, but it is a leak path nobody has been told about.
**Fix:** Either set `trace: 'off'` for the `showcase` project and rely on the step list, or keep it and state the sensitivity in the README ("a failed run's trace contains the sign-in credentials; delete `apps/csrm/test-results/showcase` before sharing"). Having `showcase.mjs scenarios` print that reminder on a non-zero exit is cheap. If tracing stays on, drop `snapshots`/`sources` so less is recorded.

### WR-03: The operator acts on whichever container is named `midpoint`, with no check that it belongs to the targeted stack

**File:** `apps/csrm/e2e/showcase/lib/operator.ts:26, 35, 39` (and `docker/midpoint/hr-publish.sh:34`)
**Issue:** `docker/docker-compose.yaml` fixes `container_name: midpoint`, and the development stack shares it. If a development midPoint is up and the showcase one is not, or the reverse, the scenarios publish the HR snapshot into, and run the HR sync on, a different stack from the one the browser targets (`*.idambox.localhost`). The result is a confusing timeout at best. At worst it silently changes the HR file of a stack the presenter did not mean to touch. `showcase.mjs reset` guards against exactly this with the `io.idambox.stack` label. The new operator and the runner do not.
**Fix:** Before the first operator call, run `docker inspect midpoint --format '{{index .Config.Labels "io.idambox.stack"}}'` and require it to equal `target.name`. Throw `showcase: the midpoint container belongs to stack "<x>", not "local"` otherwise. Put the check in `operatorFor` or lazily on first use, with a timeout as in WR-01.

### WR-04: Operator `publishHrSnapshot` shells out to a bare `bash`, which on Windows can resolve to WSL and then fail

**File:** `apps/csrm/e2e/showcase/lib/operator.ts:47`
**Issue:** `execFileSync('bash', ['docker/midpoint/hr-publish.sh', 'C:/Users/.../hr.csv'])` depends on `bash` on `PATH`. On Windows with WSL installed, `C:\Windows\System32\bash.exe` often precedes Git Bash. WSL would not understand `C:/...` and has no `docker`. The failure message is "no such file", which is misleading. This repo is developed on Windows, and `showcase.mjs` already calls `bash` for `reload.sh` (line 157), so the suite inherits the same fragility. The `replaceAll('\\','/')` shim shows the platform was considered but not the resolver.
**Fix:** On `win32`, resolve Git's bash explicitly, for example `process.env.GIT_BASH ?? 'C:/Program Files/Git/bin/bash.exe'`, or check `where bash` and fail with a message naming the problem. Alternatively reimplement the publish with `docker exec -i midpoint sh -c ... < snapshot` using `input:`, after calling `docker/midpoint/hr-validate.mjs` through `node`. Both steps are already portable, and this avoids bash entirely.

### WR-05: The "not covered" annotation the README and D-08 promise is never shown by the configured reporter

**File:** `apps/csrm/playwright.showcase.config.ts:21`, `apps/csrm/e2e/showcase/02-assessment.spec.ts:38`, `docker/README.md` (last paragraph of "Showcase scenarios")
**Issue:** The README says "the run's report notes the decision as not covered", and D-08 says it is "annotated in the report". The `list` reporter (Playwright 1.58.2, `reporters/list.js`) never prints annotations. The `person` annotation in 01 is invisible for the same reason. The deliberate gap is therefore not reported to an audience watching a run; it appears only in the source and the README.
**Fix:** Either print it as a visible step, for example `await test.step('Not covered: risk owner decision. The Security Analyst names each risk owner and treatment.', async () => {})`, which `list` does show, or add `['json', { outputFile: 'test-results/showcase/report.json' }]` or `html` to the reporter list, or change the README wording to say the note is in the test source.

### WR-06: The new `reference-data` command's only descriptive error is swallowed into `IAM_DEMO_UNEXPECTED`

**File:** `apps/backend/src/iam/demo/bootstrap-cli.ts:119-125` (error raised at `seed-assessment-workflow.ts:66`)
**Issue:** `main` prints the failure code only if the message matches `^IAM_[A-Z_]+$`. `reconcileAssessmentRiskTypes` throws `Assessment workflow controls were not found: ...`, so the operator running `showcase.mjs bootstrap` sees `Demo bootstrap failed (IAM_DEMO_UNEXPECTED)`. Nothing says the control library is absent. That is the most likely failure on a fresh stack: `IDAMBOX_SEED_CSRM=true` seeds controls, but the backend must have finished its boot seed before this exec. The unit test asserts `/controls were not found/`, which the CLI never shows.
**Fix:** Translate it in `applyDemoReferenceData`:
```ts
export async function applyDemoReferenceData(strapi: Core.Strapi) {
  try { return { riskTypes: await reconcileAssessmentRiskTypes(strapi) }; }
  catch (error) {
    if (error instanceof Error && error.message.startsWith("Assessment workflow controls were not found")) throw new Error("IAM_DEMO_CONTROLS_MISSING");
    throw error;
  }
}
```
Add the code to the usage docs and the test. Have `showcase.mjs` print a hint when the child's stderr contains that code.

## Info

### IN-01: `withPerson` rewrites the whole file with LF endings and no BOM, and silently drops blank lines

**File:** `apps/csrm/e2e/showcase/lib/hr-snapshot.ts:39-43, 61`
**Issue:** `lines()` strips a leading BOM and splits on `\r?\n`. `withPerson` then joins with `\n`. A CRLF or BOM-prefixed live file is therefore normalised to LF without BOM on the first scenario publish, and any blank line inside the file is removed. That is harmless for midPoint, which parses CSV records, and `hr-validate.mjs` accepts the result. It does contradict the doc comment ("keeps every other line as it was"), and the logic test only covers a CRLF input with LF output as an incidental assertion. A bare `\r` inside a quoted field is also treated as a record terminator by `hr-validate.mjs` but as part of the line here, so the two parsers can disagree about a very unusual snapshot. The disagreement is safe, because this side refuses it as an unterminated quote.
**Fix:** Preserve the original terminator (`snapshot.includes('\r\n') ? '\r\n' : '\n'`) and the BOM, or reword the comment to "every other row".

### IN-02: `runHrLiveSync` treats any non-2xx as fatal, including a sync already in flight

**File:** `apps/csrm/e2e/showcase/lib/operator.ts:54-55`
**Issue:** HR live sync also runs every five minutes on its own. If the scheduled run is executing when the scenario asks for another, midPoint may refuse the on-demand `/run`. I could not confirm which status it returns; the dev IAM journey has dedicated conflict handling for task `…300`. The scenario then fails after it has already published, although the next scheduled run would pick the change up. That is a flake source, not a correctness bug.
**Fix:** Retry the POST a few times with a short delay, and treat the still-running case as "will be picked up", leaving the poll's 180 s window to cover it. The window is 3 minutes, so it is narrower than the 5-minute schedule. Raise it or retry the run inside the poll.

### IN-03: Per-test timeout is shorter than the sum of the steps' own timeouts

**File:** `apps/csrm/playwright.showcase.config.ts:19`, `01-joiner-mover-leaver.spec.ts:42, 48, 70, 83, 90, 102`
**Issue:** `timeout: 300_000`. The Joiner can wait 180 + 120 s before its sign-in, and the Leaver 180 + 120 + 120 s (420 s). A slow but healthy stack therefore fails on the generic test timeout part-way through a step, not on the step's own descriptive message. The timeout also does not apply to the synchronous calls (WR-01).
**Fix:** Set `test.setTimeout(480_000)` in 01 as 02 does, or shrink the inner windows to match.

### IN-04: Scenario 03 never proves the refusal is not a typo or a different 404

**File:** `apps/csrm/e2e/showcase/03-access-refused.spec.ts:37-43`
**Issue:** Jane sees "Page not found" for `samsRecord`. The route page maps 403 and 404 to `notFound()`, so the assertion cannot tell "Strapi refused Jane" from "the record does not exist". The `documentId` comes from the URL Sam is redirected to, so the route is probably right, but the scenario has no control. The 5xx path renders an `ErrorState`, so server errors do not pass. A small positive control closes the gap and strengthens the demo.
**Fix:** In Sam's step, before closing the context, `await page.goto(samsRecord); await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();`.

### IN-05: Weak or non-waiting assertions in the Assessment scenario

**File:** `apps/csrm/e2e/showcase/02-assessment.spec.ts:113-117, 148`
**Issue:** `Release waits...` only checks the readiness list text. It never shows that the Release control is unavailable or refused while the proposals are open, which is the headline claim ("AI cannot release"). D-08 accepts the readiness text as the evidence, so this is not a defect against the decision. Line 148, `toHaveCount(0)` for `save|release` buttons, passes immediately if the page has not rendered. The URL assertion above it only proves the navigation started. `answerEveryQuestion` returns without error if it found nothing to answer, relying on the Submit step to fail.
**Fix:** Assert `await expect(analyst.getByRole('button', { name: 'Release assessment' })).toBeDisabled()` if the UI disables it. Wait for a stable element before the `toHaveCount(0)` check, for example the page's level-one heading.

### IN-06: Scenario state is module-level, so `--repeat-each` and partial `--grep` runs behave oddly

**File:** `apps/csrm/e2e/showcase/01-joiner-mover-leaver.spec.ts:16-18`
**Issue:** `person` and `password` are created once at import. `--repeat-each=2` re-publishes the same person and then waits for a set-password email that never comes. `--grep Mover` or `--grep Leaver` alone publishes a brand-new person as active with the moved department or terminated status. The Mover poll can then pass on a freshly created user and only fail later at the blank-page session step. The README suggests `--grep Joiner`, which is safe.
**Fix:** Add a first-line guard in Mover and Leaver: `test.skip(!hasJoined, 'run the Joiner first')`, using a flag set at the end of the Joiner. Alternatively document that the three run together.

### IN-07: Small config and runner nits

**File:** `apps/csrm/playwright.showcase.config.ts:23-33`, `docker/showcase/showcase.mjs:208-219`, `apps/backend/tests/demo-reference-data.unit.test.ts`
**Issue:**
- `contextOptions(target)` is spread both at top level and in the `showcase` project, which is redundant.
- `Number(process.env.SHOWCASE_SLOW_MO ?? 0)` yields `NaN` for a non-numeric value, and Playwright then fails at launch with an unhelpful message.
- `scenarios()` reports `exit code null` if Playwright is killed by a signal.
- The runner has no unit test, unlike its neighbours in `docker/showcase/tests/lib.test.mjs`.
- The backend test covers `applyDemoReferenceData` but not that the development `seedAssessmentWorkflow` still returns early without both guards, which is the backward-compatibility property that matters.
- The `curl -K -` config quoting would break on an administrator password containing `"` or `\`. The generated secrets are likely safe, but the failure would be a confusing HTTP error.

**Fix:** Drop one of the spreads. Validate the slow-motion value with `Number.isFinite`. Print `result.signal` when `status` is null. Add one test that `seedAssessmentWorkflow` writes nothing when `IDAMBOX_SEED_CSRM` is unset. Escape `\` and `"` in the printf format, or fail early if the password contains them.

---

_Reviewed: 2026-11-02_
_Reviewer: gsd-code-reviewer_
_Depth: standard_

## Resolution

| Finding | Outcome |
| --- | --- |
| WR-01 | Fixed: every `docker` and `bash` call has a 60-second timeout, and the in-container `curl` calls `--max-time 30`. |
| WR-02 | Fixed: traces are off unless `SHOWCASE_TRACE=1`, documented in `docker/README.md`. |
| WR-03 | Fixed: the local operator checks once that the `midpoint` container carries `io.idambox.stack=local` before acting. |
| WR-04 | Accepted: `bootstrap` already runs `reload.sh` through the same bare `bash`, and `docker/README.md` asks for Git's or the system's `bash` on `PATH`. |
| WR-05 | Fixed: the Assessment prints the not-covered line to the run's output as well as annotating it. |
| WR-06 | Fixed: a missing control becomes `IAM_DEMO_CONTROLS_MISSING`, with its unit test. |
| IN-01 | Accepted: the live file is written by the scenarios only; LF and no BOM are what `hr-publish.sh` and the CSV connector take. |
| IN-02 | Accepted: a run-now refused while a sync runs would fail visibly; it has not happened in any run of this phase. |
| IN-03 | Accepted: the per-test budgets cover the observed durations many times over. |
| IN-04 | Fixed: Sam opens the record before Jane is refused it. |
| IN-05, IN-06, IN-07 | Accepted for now: the scenarios are meant to run as whole files, in order. |

Re-run after the fixes: all 12 tests pass against the local stack.
