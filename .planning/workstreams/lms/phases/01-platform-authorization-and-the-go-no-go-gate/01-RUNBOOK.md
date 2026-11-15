# Phase 1 execution and evidence contract

All paths below are repository-relative. Commands run at the repository root with the
repository's Node 24/pnpm prerequisites already satisfied. This file defines the CLI to
be implemented in 01-01; it does not claim those scripts or results already exist.

## Preflight and standing gate

Confirm shared-backend integration through the existing workflow, without branch
switching or nested-history merge. Rerun plan review against that revision and record
the initial baseline before implementation. Do not use this runbook to commit input
files reserved to the developer by D-30. Preserve the initial tree's unrelated changes.

Run sequentially, retaining exit status and measured revision for each:

```text
pnpm --dir apps/backend test
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm test
pnpm --dir apps/csrm test:e2e
```

The backend suite includes the authorization matrix; do not change its expectations.
The E2E harness owns its production build, development identities, disposable database,
attestation and ports. Keep runtime configuration and test suites unchanged. For
documentation-only plans, once-per-phase E2E evidence may be cited only if it still covers
the same application revision. All shared backend changes need fresh web performance
evidence before completion, scheduled sequentially on a quiet host.

## Executor: build and verify the harness only

```text
pnpm --dir apps/backend exec tsc --noEmit
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
node --test apps/backend/.tmp/tests-dist/tests/lms-benchmark.unit.test.js
node apps/backend/scripts/lms-benchmark/cli.mjs --help
node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=smoke --run-id=p1-smoke
node apps/backend/scripts/lms-benchmark/cli.mjs report --before=p1-smoke --output=docs/performance/lms-go-no-go.md
git check-ignore apps/backend/.tmp/lms-benchmark/p1-smoke/manifest.json
git diff --check
```

Smoke is one boot per condition, no full admin build, two warmups and five samples per
series. It proves wiring and successful populated responses; it cannot supply GO.
Report says `Decision: PENDING`. Stop at the orchestrator task; leave STATE at the
pending measurement checkpoint. The executor must not launch a full measurement job.

## Orchestrator: full baseline on a quiet machine

Stop competing dev servers, benchmarks, builds and test jobs first. Record host state,
runtime/database versions and revision. Choose a new run id if one already exists;
the CLI must refuse accidental overwrite. Commands below are exact for fresh ids.

```text
node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=full --run-id=p1-before
pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts
node apps/backend/scripts/lms-benchmark/cli.mjs capture-web --run-id=p1-before --input=apps/csrm/.tmp/performance/baseline-desktop.json
node apps/backend/scripts/lms-benchmark/cli.mjs report --before=p1-before --output=docs/performance/lms-go-no-go.md
```

The runner must finish/stop every backend child before starting the web spec. Use the
unchanged method in `docs/performance/phase-08-baseline.md`: five samples per route,
median delivered JS/TTFB/LCP budgets of 300000 bytes/500 ms/2500 ms. No competing jobs.
Keep the spec's route/asset completeness assertions and sample rules unchanged.
capture-web validates full-spec completeness and copies the output before later runs
can overwrite it. It records exact measured code and spec digest. Failure or interruption
creates incomplete evidence; neither missing output nor a previous JSON file counts.

Full benchmark mode runs both catalogue conditions on fresh isolated DBs. Run-id root:
`apps/backend/.tmp/lms-benchmark/p1-before/`. Required output contract:

- `manifest.json`: stage/mode/protocol, host and versions, commands/exit status,
  revision/tree digest, conditions/fixture digest, sample definitions, quiet-host state.
- `base/` and `synthetic/`: runtime/DB/build artifacts, boot/build repetitions,
  `loader-samples.json`, `http-samples.json`, `memory-samples.json`, query counts and logs.
- `web-baseline.json` plus command outcome/revision/digest in the manifest.
- No SQL values, identity tokens, real secrets or copied environment files in evidence.

Full runs use five fresh boot/build repetitions and 20 warmups/200 measured calls per
actor/operation/path. Loader cold/miss, warm/hit and repeated-within-request series are
separate; baseline analogous paths are labelled uncached. Memory captures steady backend
RSS after warmup and sampled peak RSS, MiB, with polling interval and child definition.
Before/after counter semantics include generation reads wherever executed. Outside-loader
identity checks have separate counts, never hidden in a headline cache-hit figure.

## Blocking approvals

The generated report leaves GO pending. Only an explicit operator entry `Decision: GO`,
with name/date/conditions and measured revision plus evidence digest, unlocks 01-02.
NO-GO, missing or ambiguous entries stop continuation. A passing budget is insufficient.
Changed measured code or protocol requires evidence/approval revalidation.

01-02 then writes the complete `lms-` batch and
`docs/contract-gaps/lms-platform-authorization-approval.md`. The latter records all record
paths, content digests and approving operator/date/scope. No schema/JDL/spec/shared config
change occurs in that plan. Plan 01-03 onward checks both approvals before every task;
changing a proposal invalidates its approval. Non-interactive planning approves neither.
Never bypass a pending checkpoint based on the surrounding workflow's autonomous mode.

## Step 10 orchestrator: repeat and compare

After standing tests pass and all competing jobs stop:

```text
node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=after --catalogue=both --mode=full --run-id=p1-after
pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts
node apps/backend/scripts/lms-benchmark/cli.mjs capture-web --run-id=p1-after --input=apps/csrm/.tmp/performance/baseline-desktop.json
node apps/backend/scripts/lms-benchmark/cli.mjs report --before=p1-before --after=p1-after --output=docs/performance/lms-go-no-go.md
```

Preserve baseline GO fields; append implementation acceptance independently. Require
matching protocol, logical fixtures, actors, operations and comparable host/database.
Report every equivalent path's counts/latency; warm comparisons cannot stand in for
cold improvements. A generation read is real cost. Lower equivalent SQL round trips,
unchanged web budgets and the full standing gate are hard exits. No startup/memory
ceiling is invented. Missing or incomparable evidence blocks acceptance. Only then
does 01-11 change ADR 0007 from Proposed to Accepted.

## Report structure to implement

`docs/performance/lms-go-no-go.md` contains decision/attribution/evidence binding,
completeness status, frozen read/fixture definitions, host/runtime/DB/flags/protocol,
before base/synthetic tables, after base/synthetic tables, separate loader paths and
identity costs, raw-sample pointers, web command/budgets/outcome, boot/build/memory
tradeoffs, deltas and implementation acceptance. Unmeasured values say PENDING or
INCOMPLETE, never zero. Its generator validates input and preserves decisions rather
than assigning GO or accepting ADR 0007.
