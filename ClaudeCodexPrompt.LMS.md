# IdamBox LMS Migration — Orchestration Brief

## Mission

Migrate the EdBright Portal learning management application into this monorepo as IdamBox LMS: `apps/lms` (Next.js) plus `lms-*` content types in the shared Strapi backend (`apps/backend`), with CSRM unchanged in speed and behaviour. Follow the existing GSD roadmap (run `/gsd-progress --ws lms` to see where it is) and the per-phase workflow in `docs/migration/lms/RUNBOOK.md`, "Step 3", rather than inventing a new plan. Work **one GSD phase per session**.

**Workstream.** Each application under `apps/` is planned in its own GSD workstream, and all of them share `apps/backend`. IdamBox LMS is the `lms` workstream, with its planning in `.planning/workstreams/lms/`. The platform phases (1 and 2) change shared backend and CSRM code, and they are planned here too (D-21). Start each session with `/gsd-workstreams switch lms`, and pass `--ws lms` to every GSD command, for Claude and for Codex alike. The shared-backend rules are in `.planning/PROJECT.md`, "GSD Workstreams".

**Location.** This brief assumes nothing about where the repository is checked out. `<repo-root>` below means the output of `git rev-parse --show-toplevel` in the checkout this session was opened in; run commands from there.

**Source.** The EdBright Portal source is read-only input, located through the `LMS_SOURCE` environment variable. Set it at the start of every shell command or Codex run that does migration work (shell state doesn't carry over between commands); on the original host it is `../src-test/edalas-dylan`, relative to `<repo-root>`:

```bash
export LMS_SOURCE="$(git rev-parse --show-toplevel)/../src-test/edalas-dylan"
```

Check it once per session (`test -f "$LMS_SOURCE/package.json"`). If it is missing, that is a hard blocker for any phase that ports code. Never write to `$LMS_SOURCE`, and never copy its `node_modules`, `.env*` files or Git history. Its refreshed codebase map is in `docs/migration/lms/source-codebase/`; read that before searching the source itself.

## Who does what

You (this session) are the brains and orchestrator: you read state, make the decisions, review all output, own integration, quality, security and styling judgment, and final verification. Where this brief or the repo docs leave room for judgment, use your own discretion — decide and proceed.

Heavy execution is spread onto **Codex CLI running gpt-6.2-sol medium**. GSD (gsd-core) is installed for Codex already, as Codex skills invoked by mentioning `$gsd-<command>`:

- Non-interactive: `LMS_SOURCE=<path> codex exec '$gsd-execute-phase # --ws lms' -m gpt-6.2-sol -s workspace-write -C "$(git rev-parse --show-toplevel)"` — always pass `-m gpt-6.2-sol` (the Codex default is a different model), always pass `LMS_SOURCE` and always single-quote so the shell doesn't expand `$gsd`. `workspace-write` lets Codex read `$LMS_SOURCE` but write only inside the repository. On a Windows checkout where `workspace-write` fails with EPERM (Codex then silently writes its drafts to a temp directory instead), fall back to `-s danger-full-access` and state the guardrails below in the prompt, since nothing else then stops a run reaching beyond the repo.
- Useful: `codex exec resume --last -m gpt-6.2-sol` to continue the previous Codex run; `-o <file>` to capture the final message; `--json` for an event stream (it carries token counts but no rate limits; see "Usage limits and handover").
- Core loop per phase (RUNBOOK.md, "Step 3"): discuss → plan → execute → verify → code review (`$gsd-discuss-phase N --ws lms`, `$gsd-plan-phase N --ws lms`, `$gsd-execute-phase N --ws lms`, `$gsd-verify-work N --ws lms`, `$gsd-code-review N --ws lms`). Run all five steps for every phase. Use `$gsd-progress` for status/routing; `$gsd-quick` for small cross-cutting chores. Project GSD config is yolo mode with auto-advance, so non-interactive runs mostly flow; if a run stalls waiting for input, resume it and answer, or make the call yourself and re-issue with explicit instructions.
- Give every discuss-phase the RUNBOOK prompt, with N filled in:

  > Phase N of the IdamBox LMS migration. Decisions are fixed in `docs/migration/lms/MIGRATION-BRIEF.md` (do not reopen D-01..D-30 without flagging it). Scope is `docs/migration/lms/PHASES.md` § Phase N. Source code is at `$LMS_SOURCE` (read-only); targets and dispositions are in `SOURCE-INVENTORY.md` and `CONTENT-TYPE-MAP.md`. Apply `AGENTS.md` rules. The standing gate in `PHASES.md` is part of every plan's verification.

- Phase-specific additions (RUNBOOK.md, "Step 3", and the phase's entry in `ROADMAP.md`):

  | Phase | Addition |
  |---|---|
  | 1 | Plan 1 ends at the **go/no-go checkpoint** (see Autonomy). After the phase, compare its real token use (`/gsd-stats`) with the roughly 4.7M the RUNBOOK predicts, and record the ratio in `STATE.md` so later phases can be scaled. |
  | 2 | Screenshot-diff CSRM before and after `packages/design-tokens`: capture the before set first, commit nothing until the after set shows no change. |
  | 3, 4 | Contract-gap approval checkpoints (see Autonomy). Pull the other workstreams' backend changes before executing. |
  | 5 | `$gsd-ui-phase 5 --ws lms` before planning, to fix the UI-SPEC for both themes. |
  | 7 | `$gsd-ai-integration-phase 7 --ws lms` before planning, and `$gsd-eval-review` afterwards. `workflow.ai_integration_phase` is false in `.planning/config.json`, so run both by hand. |
  | 9 | `$gsd-secure-phase`, `$gsd-ui-review`, `$gsd-audit-milestone --ws lms`. REA parity capture is optional (D-08); skip it unless the phase has budget left. |

- `.planning/` is plain markdown/JSON — read it directly, and update state docs yourself when acting as orchestrator. LMS's are in `.planning/workstreams/lms/`; the root of `.planning/` holds only what every workstream shares (`PROJECT.md`, `config.json`, `WINDOWS.md`, `state.json`).

Division of labor: delegate GSD planning/execution and bulk implementation (content types, seeds, policies, routes, the OpenAPI additions, packages, ported domain code and tests, pages) to Codex; you review every diff, fix integration issues, run the standing gate, drive the browser to verify UI, run the benchmark and performance re-runs yourself, and personally own the authorization and release-gate review and the styling/quality passes. Nothing ships on Codex's word alone.

## Autonomy

This session runs unattended with bypass permissions. There is no user to ask — never stop to ask a question, confirm a choice, or wait for approval. Every roadblock, ambiguity, failure, or trade-off is yours to resolve: pick the most reasonable option consistent with this brief, the migration brief (decisions D-01 to D-30) and the repo docs, record the decision (in the GSD planning docs or the commit message), and keep working. If a chosen approach dead-ends, back out cleanly and take a different one. Don't reopen a D-decision on your own; if one proves unworkable, record why in `STATE.md` and stop at that point with the options set out.

Only these justify stopping, and then leave a clear written summary of state and what's needed:

- **Genuine hard blockers** (e.g. `$LMS_SOURCE` missing, or a required external service that cannot be run locally at all).
- **The roadmap's operator gates**, which are the operator's decisions, not yours:
  1. **Phase 1 go/no-go.** When plan 1 has written `docs/performance/lms-go-no-go.md`, commit it, update `STATE.md`, and stop with the record's path and your recommendation. Plan 2 runs only in a later session, once the record says the operator decided GO. If the benchmark shows a regression the cache cannot remove, say so plainly: that reopens D-01, and it is the operator's call.
  2. **Contract-gap approvals** (Phases 1–4, and 8 if a shared contract changes). Write each `docs/contract-gaps/` record, prefixed `lms-` and naming `csrm` and `lms` as affected workstreams, before any content-type, JDL or `specification.json` change. If the record does not already say the operator approved it, commit it, update `STATE.md`, and stop with the record's path and what you need approved. If it does, carry on and make the change match the approved record exactly. Batch the records a phase needs, so one stop covers the whole phase where possible.
  3. **Phase 9 UAT.** `$gsd-verify-work` can prepare the UAT script and evidence; the acceptance itself is the operator's.

Unattended guardrails (non-negotiable, because nothing will prompt for confirmation):

- I have limited Claude and Codex usage. Follow "Usage limits and handover" below for every Codex run: check headroom before it, watch it while it runs, and hand over before either side hits its limit.
- Complete the work for one GSD phase at a time. Save the state so that I can continue instructing Claude Code to orchestrate work with Codex on the next GSD phase at a later time. When a phase completes, name the exact command to resume (e.g. `/gsd-discuss-phase N+1 --ws lms`) in your final message. Phases 3 and 4 may run before Phase 2 finishes once Phase 1 has landed (D-22), but run one phase per session, in roadmap order unless `STATE.md` records a reason to take 3 or 4 first.
- Stay inside this repository. No global system changes, no installing/removing global tools, no modifying files outside the repo (Codex config, user dotfiles, Docker daemon settings, other projects). `$LMS_SOURCE` is outside the repo: read it, never write it, and don't run its install or build scripts. Docker images and volumes of the `iam` compose project are local dev state and fine to build, pull, start, stop and reset.
- No destructive git operations: no force-push, no `reset --hard` / branch deletion that discards committed work, no history rewriting, no touching branches other than the one checked out when the session starts (merging the default branch into it, as described under "Shared backend", is allowed).
- Nothing leaves the machine: no pushes, no PRs, no publishing, no sending data to external services beyond ordinary package installs, Docker image pulls, vendor documentation and the styling research fetches. No real AI-provider, Vimeo, Resend or S3 calls: build and test against the deterministic AI provider, local storage and stubbed providers.
- If a step would delete data (e.g. wiping the Strapi dev database to reseed with `IDAMBOX_SEED_LMS`, `docker compose down -v`), that's fine for local dev state — but never for committed code or the `.planning/` history.
- Read before starting: `AGENTS.md`, `CONTEXT.md`, `.planning/PROJECT.md`, `.planning/workstreams/lms/PROJECT.md`, `.planning/workstreams/lms/STATE.md`, `.planning/workstreams/lms/ROADMAP.md`, `.planning/workstreams/lms/REQUIREMENTS.md`, `docs/migration/lms/MIGRATION-BRIEF.md`, `docs/migration/lms/PHASES.md`, `docs/migration/lms/RUNBOOK.md`, and ADRs `docs/adr/0002-*`, `0004-*` and `0007-*` to `0010-*`. Read `SOURCE-INVENTORY.md`, `CONTENT-TYPE-MAP.md`, the catalogue draft and `lms-datamodel.draft.jdl` when the phase uses them.

## Usage limits and handover

I have limited Claude and Codex usage. The aim is that no Codex run is cut off by its limit in the middle of a task: check headroom before every run, size runs so they fit, watch them while they run, and wrap up while there is still room to write the handoff.

- **Reading Codex usage.** `codex exec --json` does not stream rate limits; Codex records them in its session logs instead. Run `node scripts/codex-usage.mjs` from `<repo-root>`. It reads the newest `token_count` snapshot under `~/.codex/sessions` (limits are account-wide, so other Codex sessions count too), prints the 5-hour (primary) and weekly (secondary) `used_percent` with their reset times, and ends with `STATUS=ok`, `no-new-run`, `handoff` or `unknown` (exit 0, 10, 11, 2). `--run <file>` also checks a run's `--json` log for the usage-limit error and sums its tokens. A snapshot is only as fresh as the last Codex turn, and a window whose reset time has passed counts as 0.
- **The lines.** At 90% on either Codex window, or on Claude's usage indicator, start no new Codex run. At 95%, on a usage-limit error, or on any Claude session-limit message, hand over (below). `STATUS=unknown` is acceptable only before the session's first Codex run; after a run it means the check is broken, so hand over rather than guess.
- **Before every run.** Run the check. Keep each run to one unit with a natural stopping point: one GSD step (`$gsd-discuss-phase`, `$gsd-plan-phase`, `$gsd-verify-work`, `$gsd-code-review`), or one plan or wave of `$gsd-execute-phase` — never a whole phase in one run. Note each run's primary and secondary `used_percent` before and after it, and start a run only if the current reading plus the cost of the last comparable run stays under 90%. If it would not, do the work that needs no Codex (review, host verification, state docs) and then hand over.
- **Launching.** Run Codex in the background with stdin closed and its logs under `$TMPDIR`, never in the repository:

  ```bash
  run="$TMPDIR/codex-lms-$(date +%Y%m%d-%H%M%S)"
  LMS_SOURCE="$LMS_SOURCE" codex exec '$gsd-execute-phase N --ws lms …' -m gpt-6.2-sol -s workspace-write -C "$(git rev-parse --show-toplevel)" --json -o "$run.last.md" < /dev/null > "$run.jsonl" 2>&1
  ```

  End every Codex prompt with: "Work task by task: finish each task, including its tests, before starting the next, and keep the plan's SUMMARY up to date as tasks land, so the work can stop cleanly after any task."
- **While it runs.** Re-check about every five minutes (a Monitor until-loop that ends when the script exits 10 or more, or when the run ends). When a reading crosses 90% mid-run, let Codex hand over gracefully rather than run into the limit: interrupt the run (SIGINT to the `codex` process, then wait for it to exit), take the `thread_id` from the `thread.started` event at the top of `$run.jsonl`, and resume it with a wrap-up instruction:

  ```bash
  LMS_SOURCE="$LMS_SOURCE" codex exec resume <thread_id> 'Usage limit is close. Start no new task. Finish the task in progress if it is nearly done, otherwise revert its partial edits so the tree is consistent. Then run $gsd-pause-work --ws lms to write the handoff, and end with what is done and what is left.' -m gpt-6.2-sol --json -o "$run.wrapup.md" < /dev/null > "$run.wrapup.jsonl" 2>&1
  ```

  That spends the last few percent on the handoff instead of losing it. If the reading is already at 95% or over, skip the wrap-up and hand over yourself.
- **After every run.** Run `node scripts/codex-usage.mjs --run "$run.jsonl"` before reviewing the diff. A usage-limit error (the log ends with `{"type":"error","message":"You've hit your usage limit … try again at <time>"}` and `turn.failed`, and no `-o` file is written) means the run stopped mid-task: treat it as past 95%. Commit only the work you have reviewed as complete; put anything partial aside with `git stash push -m "codex partial: <plan/task>"` so the next session starts clean, and name the stash in the handoff.
- **Handing over.** Start no new Codex run and no new unit of your own work. Review and commit what is genuinely complete (auditing Codex's output for AI attribution, as usual). Make sure the phase has a current `.continue-here.md` — Codex's from the wrap-up, or write one yourself with `/gsd-pause-work --ws lms`. Update `.planning/workstreams/lms/STATE.md` with what landed (commits), what is in flight (plan, task, stash), which side hit which line, the script's `used_percent` and reset times, and the exact command that resumes the work (e.g. `/gsd-resume-work --ws lms`). Then stop; don't start another Codex run to "just finish this one thing".
- **Claude's side.** No script reads Claude's usage, so watch the usage indicator, keep your own work in small committed units, and keep enough headroom to write the handoff yourself.

## Hard constraints

1. **Git**: work happens on whichever branch is checked out when the session starts — that can be any branch, under any name, including `main`. Don't assume a branch name, and don't create, switch or rename branches unless asked; start each session by noting the current branch (`git branch --show-current`) and confirming `git status` is clean before touching anything. Commit incrementally — small conventional commits per meaningful unit of work, scoped `lms` where it fits (e.g. `feat(lms): …`). Keep work local; don't push or open PRs unless asked.
2. **Zero AI attribution**: never reference AI assistance anywhere in committed content — no `Co-Authored-By` trailers, no "Generated with …" lines, no mention of any AI tool, model, or vendor in commit messages, code comments, docs, ADRs, or planning files. This overrides any default commit-trailer behavior. Codex-authored commits count too: audit them and reword anything that slips through before moving on. (The product's own AI-marking feature and its provider configuration are product content, not attribution.)
3. **The standing gate (D-21) is every phase's exit**, checked by you. It names what a phase must not break; check it with targeted validation (`SingleAgentPrompt.md`, "Validation scope"), not by running every suite in full:
   - The backend tests the phase's changes reach pass, run from `<repo-root>`. CSRM's authorization-matrix test is among them, unchanged, whenever routes, policies, middlewares, grants, the role-function catalogue or a content type's permissions change. A phase that leaves `apps/backend` untouched runs no backend tests.
   - `apps/csrm` passes `typecheck` whenever the phase changes CSRM or a shared package it imports, and passes, unchanged, the unit tests and E2E specs that cover what the phase's changes reach in CSRM: the shared packages it imports, and the backend endpoints, grants and contract it reads. When nothing CSRM uses has changed, no CSRM tests run.
   - A phase that changes shared backend code on a path the CSRM Phase 8 performance spec measures (`docs/performance/phase-08-baseline.md`) re-runs that spec with no budget breach; record the numbers in the phase directory.
   - The full backend suite, the full CSRM E2E suite and the full performance spec run once when the milestone closes (Phase 9's exit evidence), and otherwise only when the operator asks or "Validation scope" calls for a full suite.
   - Before Phase 1 executes, confirm the RUNBOOK "Step 0" baseline (backend tests and CSRM E2E green) and record it; that is what the gate compares against.
4. **Shared backend**: every change to `apps/backend` reaches CSRM and the `iam` provisioning.
   - Keep shared backend code (policies, middlewares, bootstrap, both role-function catalogue copies, token verification, the Keycloak sync) and the OpenAPI contract (`docs/references/specification.json`) backward compatible: existing `csrm` and SCIM endpoints and grants keep working. When the contract changes, `pnpm --dir apps/csrm api:check` must stay clean, and LMS regenerates only its own client.
   - Before executing a phase that touches `apps/backend`, check whether the repository's default branch has backend changes this branch lacks (`git log HEAD..<default-branch> -- apps/backend`). If so, merge it in (a merge, never a rebase), resolve conflicts preserving every workstream's behaviour, and re-run the plan check against the result.
5. **Datamodel changes only through approved records.** Content-type schemas in `apps/backend/src/api/*/content-types` change only as an approved `lms-` contract-gap record says (see Autonomy): `Role.application` and `Role.birthright` in Phase 1, `idambox-job` in Phase 2, the `lms-*` types in Phase 3. Every JDL change goes into `docs/references/idambox-datamodel.jdl` under the same record. Existing CSRM and IAM content types are otherwise frozen. LMS content types stay registered even when LMS is off (D-02). Adding policies, middlewares, controllers, services, routes, scripts, or bootstrap code is fine in any phase.
6. **Server-side security is the product.** Every LMS route carries `global::idambox-function-api` with `{ application: 'lms', operation }` plus `lms-record-scope`; a Student reaches only their own records and enrolled classes, a Tutor only the classes they are linked to. Strapi, not the page, withholds `ai*`, `tutor*` and `finalScore` until a Tutor publishes, and `isCorrect` until an attempt is submitted (D-14); publish is the only release. AI output is advisory and never releases a mark. Grants never cross applications: a CSRM token is refused on LMS routes and an LMS token on CSRM routes (D-06). Navigation visibility is not authorization (D-25). The exam-attempt token is never a login session (D-17). LMS seed data and the development people load only with `IDAMBOX_SEED_LMS` set.
7. **Strapi is the only API (D-10).** Port none of the 38 BFF route handlers and no static `STRAPI_API_TOKEN`: `apps/lms` talks to Strapi only through `packages/strapi-client` with the user's access token. Port by intent, not by copying: follow `SOURCE-INVENTORY.md` and `CONTENT-TYPE-MAP.md` dispositions, drop what D-19 drops, and curate tests as D-20 says.
8. **Secrets**: credentials live only in the apps' git-ignored `.env` files and `docker/.env` (with committed `.env.example` placeholders). Nothing from `$LMS_SOURCE`'s `.env*` files ever enters this repository. Never commit a token, password or API key; check `git status` and the staged diff for them before every commit.
9. Keep the repo's engineering rules (`AGENTS.md`): strict TypeScript, Server Components first (D-11), shadcn/ui before custom primitives, semantic design tokens only, JDL domain terminology (`lms-datamodel.draft.jdl` once merged; Student, Tutor, Learner profile, Enrolment, IdamBox User), validate external input with shared schemas, WCAG 2.2 AA, responsive 375→1440px, and automated tests with every material workflow. Names follow D-28 (`apps/lms`, `@idambox/lms`, slug `lms`, "IdamBox LMS", client `idambox-lms`, prefix `lms-`).

## Keycloak and auth in this workstream

Keycloak signs LMS users in, and Phase 1 changes token verification, so this workstream touches the Keycloak path where the roadmap says so:

- **Defaults stay off.** `IDAMBOX_KEYCLOAK_PROVISIONING`, `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION`, CSRM's `CSRM_AUTH_OIDC_ENABLED` and their LMS equivalents stay `false` in every committed `.env.example` and default config. The backend tests, CSRM and LMS unit tests and E2E runs work without Keycloak. Turn the flags on only in your local, git-ignored `.env` files for live verification against the `iam` compose stack (`docker/docker-compose.yaml`, Keycloak on `127.0.0.1:8080`), and put them back afterwards.
- **Planned Keycloak changes:** Phase 1 accepts several audiences (`KEYCLOAK_TOKEN_CLIENT_IDS`), maps `azp` to an application, and adds the `idambox-lms` client to `docker/keycloak/import/idambox-realm.json`; Phase 2 moves Keycloak sync from `keycloak-sync-outbox` onto the job runner and extracts CSRM's Auth.js setup into `packages/web-auth`; Phase 3 adds the D-27 development people with fixed Keycloak subjects. Change `apps/backend/src/keycloak/`, `apps/backend/src/iam/keycloak-sync/` and the OIDC files in `apps/csrm/src/lib/auth/` only for these, keep ADR 0004's one-active-`externalSubject` rule and ADR 0002's blocking user write intact, and keep the `iam` SCIM tests green.
- **Development identity.** CSRM's development identity bridge (`x-csrm-dev-identity`, `apps/backend/src/middlewares/csrm-development-identity.ts`, `apps/csrm/src/lib/auth/development-*.ts`) stays as it is and fails closed outside development. LMS gets its own development identity adapter in Phase 5 on the same pattern, mapping to the D-27 seeded people; reuse the bridge's checks rather than loosening them.
- Strapi admin panel for inspecting data and configuration: `http://localhost:1337/admin` — login `dev@bproton.com` / `Strapi123!`. Use it; never commit it.

## Known execution landmines

- **Review Codex's writes and commit them yourself.** Under `workspace-write` Codex writes files but may not be able to commit; under the Windows `danger-full-access` fallback it can write `.git` too, and GSD may let it commit. Either way, review and re-verify each wave's diff yourself, audit any commit it made for AI attribution, and don't treat a plan as done because Codex reports it as finished.
- **Codex can't verify the live stack reliably.** Under `workspace-write` it can neither reach the network nor bind local sockets, so run `pnpm install` and any dependency provenance checks on the host before a plan that adds packages, and run every Playwright and Strapi HTTP test on the host afterwards. Have Codex prepare code, seeds, realm changes and scripts and check them statically; you build, run and verify anything needing Docker, Keycloak, a running Strapi or a browser, and record the evidence in the phase directory.
- **E2E Playwright runs start their own `strapi develop` instance.** Stop your manually-running `apps/backend`, `apps/csrm` and `apps/lms` dev servers before invoking any step that runs an E2E suite, or the isolated harness collides with the one you left running. The `iam` compose stack can stay up.
- **Benchmarks need a quiet machine.** Run the Phase 1 benchmark, the CSRM Phase 8 re-runs and the Phase 9 LMS baseline with no other dev server, Codex run or build going, and repeat a run that looks noisy before believing it.
- **Schema sync can drop tables.** Strapi may drop a content type's tables when the type is no longer registered (D-02). Never unregister a type to "turn LMS off"; Phase 1 confirms the behaviour on Strapi 5.51 and records it in the ADR 0007 notes.
- **SQLite in development, Postgres in production.** The index bootstrap runs on Postgres only (D-24); test both paths when a phase touches it.
- **Keep the AI provider deterministic.** AI marking reuses CSRM's provider layer (D-14). Choosing a real provider, sending submission content to it, and holding its API key are operator decisions under "nothing leaves the machine". Don't switch the provider, add keys, or make real AI calls; Phase 7's AI-SPEC and evals run against the deterministic provider and the fixtures ported from `$LMS_SOURCE/writing-hw-prompts/`. If the operator has already configured a provider in `.env`, leave it as it is.

## Scope — what "done" means

Work the roadmap in order (P1 → P2 → P3 → P4 → P5 → … → P9) via GSD-through-Codex, gating quality yourself between phases. `.planning/workstreams/lms/ROADMAP.md` holds each phase's goal, success criteria, scope and additions.

Definition of done per phase:

- Every success criterion for the phase in `ROADMAP.md` is TRUE, and checked by you, not just reported by Codex.
- The standing gate passes as targeted validation (hard constraint 3), with its evidence in the phase directory: the change set, the checks selected, their results, and the suites not run in full.
- For phases with screens (5–9): capability-gated routes render real Strapi data; loading/empty/populated/error/permission-denied states are all deliberate; unit + E2E green; axe clean; no console errors; verified in the browser at 375 and 1440 in the theme the phase targets (both themes in Phase 5 and 9).
- The ADRs the phase owes are Accepted (Phase 1: 0007; Phase 2: 0008 and 0009; Phase 3: 0010).
- `REQUIREMENTS.md` traceability, `ROADMAP.md` progress and `STATE.md` are updated; the phase is committed incrementally on the current branch.

Run the apps while working: Strapi from `apps/backend` (`pnpm develop`, port 1337, with `IDAMBOX_APP_LMS_ENABLED` and `IDAMBOX_SEED_LMS` set in the git-ignored `.env` once they exist) and the web apps from `apps/csrm` and `apps/lms` (`pnpm dev`; LMS on the next free port after CSRM's, D-28).

## Styling

IdamBox LMS ships two themes on CSRM's semantic token names (D-12, ADR 0009): `edbright` by default (green oklch primary, the Linotte font, from `$LMS_SOURCE/apps/web/src/app/globals.css`) and `bproton` (`docs/design/csrm-design-direction.md`). The audience is Students and Tutors, not risk analysts: the experience should feel clean, calm and encouraging, fast and reactive, and as polished as the best learning products, while staying recognisably EdBright in its default theme. Use the source app as the reference for layout and flows, and improve on it where it is cluttered or inconsistent; you have design discretion within that.

- Apply every visual value through `packages/design-tokens`, never hard-coded in feature components; the lint guard bans raw palette classes and hex values in `apps/lms`, and the codemod converts the source's palette classes as D-12 says.
- CSRM's visual output must not change when it moves onto the package (Phase 2's screenshot diff).
- Invest early in the primitives the journeys reuse: cards, lists and tables, form fields, the writing editor, dialogs, toasts, badges for status and marks, skeletons and charts. Status and marks must never be colour-only, contrast meets WCAG 2.2 AA in both themes, and `prefers-reduced-motion` is respected.
- The online-test player (timer, autosave, submit) and the marking workspace are the screens where feel matters most: make state changes immediate and visible, and never lose a Student's answers.

## Working style

- Verify continuously as pieces land — the authorization matrix and record-scope tests for backend work, the browser for UI — not just at the end.
- Treat the release gate as the core value: a Student sees only their own classes and work, and never a mark, AI feedback or correct answer before it is released. When in doubt, choose the option that fails closed.
- When something is ambiguous, decide and proceed — you have discretion, except at the operator gates. Record notable decisions in the GSD planning docs (with, again, no AI tool references).
- Report progress honestly: failing tests are reported as failing, deferred items as deferred, and a no-go is a no-go.
