# Post-demo brief: reconcile, plan and build the risk-owner acceptance flow

**Status:** the active brief for the post-demo work, from 2026-10-01. It is the Resume File STATE.md names. It replaces "the operator's local v2.0 orchestration brief (git-excluded)", which does not exist in this repository.
**Workstream:** `csrm`. Its planning lives in `.planning/workstreams/csrm/`; select it with `/gsd-workstreams switch csrm` or pass `--ws csrm` (section 7, 2026-10-04).
**Location and branch:** none assumed. Work in whichever checkout the session opens, from its root (`git rev-parse --show-toplevel`), on the branch checked out when the session starts (the working branch, `git branch --show-current`). Commit only there. Push only the working branch to its upstream, fast-forward, as section 7 records; never open a PR or merge. The work began on a branch named `post-demo`, created from `csrm-20260928` at `ece1a25`; that name is history, not an instruction.
**Roles:** the pilot (the operator's main session) owns the result and every gate. A worker subagent runs the GSD planning and execution units, and the pilot accepts its work only with evidence.
**Sections:** 1 overrides, 2 dev-mode rules, 3 baseline, 4 host notes, 5 gate commands, 6 the operator's prompt (verbatim), 7 the operator's later updates.
**Resume prompt for later sessions:** `.planning/workstreams/csrm/prompts/post-demo-build.md`.

## 1. Overrides to stale planning facts

These win over anything older in `.planning/`, including section 6.

| Stale fact | Where | Override |
|---|---|---|
| Work happens on branch `v2.0`, resuming from the operator's local v2.0 orchestration brief | STATE.md | Neither exists here: `v2.0` and `uat-trial` are upstream branch names. Work happens on `post-demo`, and this file is the brief. |
| The apps are `apps/strapi` and `apps/web` | Phase 10–12 artifacts (about 2,064 occurrences), PROJECT.md, STATE.md | They are `apps/backend` (Strapi) and `apps/csrm` (Next.js), renamed in `d161fce`. Fixed in Stage 0: every Phase 10–12 artifact, PROJECT.md and STATE.md. Historical records (v1 phase folders, `milestones/`, `quick/`, `debug/`, `uat/`, `research/`, `STATE-ARCHIVE.md`) keep the paths that were true when they were written. |
| INT-02 (Keycloak) is deferred | REQUIREMENTS.md, STATE.md, ROADMAP.md, NEXT-WAVE-DECISIONS.md | Implemented, flag-gated and off in development. OIDC sign-in is ADR 0003 (quick tasks 260929-u0w and 260930-iei), and Strapi access-token verification is ADR 0004 (`b6000d0`). Updated in Stage 0. |
| `model_profile: balanced`, `workflow.auto_advance: true` | `.planning/config.json` | `inherit` (GSD agents use the session model) and `false` (the pilot drives every transition, and planning never rolls into execution). Set in Stage 0. |
| CSRM planning lives at the root of `.planning/` (`.planning/STATE.md`, `.planning/phases/...`) | Section 6, older plans and records | It lives in the `csrm` workstream, `.planning/workstreams/csrm/` (2026-10-04). The root keeps only what every workstream shares: `PROJECT.md`, `config.json`, `WINDOWS.md` and `state.json`. Live documents (this brief, the resume prompt, STATE, ROADMAP, REQUIREMENTS, PROJECT, NEXT-WAVE-DECISIONS and Phases 11–22) now use the full workstream paths. Historical records (v1 and Phase 10 folders, `milestones/`, `quick/`, `debug/`, `uat/`, `research/`, `STATE-ARCHIVE.md`) keep the `.planning/...` paths true when written; read them as relative to `.planning/workstreams/csrm/`. |
| Work happens on branch `post-demo`, in the operator's checkout, pushed to a named `origin` URL | Header, sections 6 and 7, STATE.md | No branch name, checkout folder or remote URL is assumed (2026-10-04). Work on the working branch in whatever checkout the session opens, and push it to its configured upstream. Section 6's `post-demo` and section 7's URL describe what happened, not what to do. |

## 2. Dev-mode rules

- The web keeps `CSRM_AUTH_OIDC_ENABLED=false` and `CSRM_DEV_IDENTITY=true`. Strapi keeps `IDAMBOX_KEYCLOAK_PROVISIONING=false` and `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false`. Nobody starts Keycloak or flips these flags.
- The unit and Playwright harnesses pin `CSRM_AUTH_OIDC_ENABLED=false` themselves (ADR 0003, Harness pins). Playwright starts its own Strapi with `CSRM_DEV_IDENTITY=true`.
- Every new authorisation rule is enforced in Strapi against the resolved IdamBox User (`ctx.state` after the identity middlewares). The development identity bridge and a Keycloak-verified user then behave identically. Authorisation never branches on the auth mode, and the existing OIDC tests stay green.
- Never read or print `.env` files: a secret-read guard blocks it. Read the `.example` templates for variable names, and put new settings in them with safe defaults.
- Working tree: `example-risk-assessment-questions/` is the operator's untracked reference material. Leave it alone and never stage it. Stage by explicit path only: never `git add -A` or `git add .`.
- Generated Strapi types (`apps/backend/types/generated/*.d.ts`; updated 2026-11-08 on the operator's delegation):
  - They are committed in step with the content-type schemas. A plan whose approved content-type change regenerates them commits them with that change or straight after it. Regenerate them with `pnpm --dir apps/backend exec strapi ts:generate-types`, or let a Strapi boot do it, and their diff must show exactly that change.
  - A diff that is empty or only line endings (seen on the Windows hosts, where `git update-index --refresh` clears it) is never staged. A regeneration on a plan with no schema change is restored, not staged.
  - Until 2026-11-08 they were never staged, so they lagged Phase 17's schema; they were brought up to date on that date.

## 3. Baseline gates (2026-10-01, `ece1a25`, dev mode)

Recorded before any change on `post-demo`. A failure here is baseline, not a regression of this work.

| Gate | Command (section 5) | Result | v1.0 final gate (2026-09-26) |
|---|---|---|---|
| `api:check` | `pnpm --dir apps/csrm api:check` | clean | clean |
| Typecheck | `pnpm --dir apps/csrm typecheck` | clean | clean |
| Lint | `pnpm --dir apps/csrm lint` (the web's lint is `next typegen && tsc --noEmit`; there is no ESLint) | clean | — |
| Web unit (Vitest) | `pnpm --dir apps/csrm test` | **2,046 / 2,048**: 2 baseline failures, below | 1,892 / 1,892 |
| Strapi (node:test) | `pnpm --dir apps/backend test` | **578 / 578** (10 min 45 s) | 526 / 526 |
| Playwright (desktop and mobile, production build) | `pnpm --dir apps/csrm test:e2e` | **84 / 84** (11.1 min); the tree was clean afterwards | 84 / 84 |

Baseline failures:

1. `apps/csrm/src/components/csrm/feedback-composites.test.tsx` ("communicates status and confirmation feedback accessibly") reads `../strapi/src/api/csrm-assessment-request/...`.
2. `apps/csrm/src/features/administration/administration-service.test.ts` ("keeps exact human-only grants byte-identical...") reads `../strapi/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`.

Both are leftovers of the `d161fce` rename: the files exist under `../backend/`. They are fixed in their own commit straight after Stage 0, so every later gate can be green.

## 4. Host notes (Windows 11 build hosts)

These notes come from the operator's Windows 11 build host. Machine-specific values are variables: set them for your own machine. The original host's values are shown as examples only.

- **Node.** The workspace needs Node `>=24.19.0 <25`. Check `node --version` first: if the default `node` already satisfies that range, use it as it is and skip this note. If the default `node` on PATH is another version (on the original host it was 22.19.0), set `NODE24_DIR` to your Node 24.19 install directory, in Git Bash form (on the original host, nvm-windows put it at `/c/ProgramData/nvm/v24.19.0`). Never change the machine-wide default Node, for example with `nvm use`. Put that directory first on PATH for the gate commands only. If its pnpm is Corepack's `pnpm.js`, a shim is needed, because a global `pnpm` shim pins the default Node:
  ```bash
  # Git Bash: once per shell
  NODE24_DIR="/c/ProgramData/nvm/v24.19.0"   # example: your Node 24.19 directory
  export PATH="$NODE24_DIR:$PATH"
  pnpm() { "$NODE24_DIR/node" "$NODE24_DIR/node_modules/corepack/dist/pnpm.js" "$@"; }
  ```
  Child processes that resolve `pnpm` from PATH need a `pnpm` and a `pnpm.cmd` file shim on PATH. That covers Turbo, and package scripts that call `pnpm` themselves, such as `api:check`. Playwright does not need one: it runs its servers with `process.execPath` and the `pnpm.js` beside it, so it inherits Node 24 when started under Node 24.

  The full recipe, once per session, with `S` set to that session's scratchpad directory and `NODE24_DIR` set as above:
  ```bash
  S="<this session's scratchpad directory>"
  NODE24_DIR="/c/ProgramData/nvm/v24.19.0"   # example: your Node 24.19 directory
  NODE24_WIN="$(cygpath -w "$NODE24_DIR")"
  mkdir -p "$S/bin"
  printf '#!/bin/sh\nexec "%s/node" "%s/node_modules/corepack/dist/pnpm.js" "$@"\n' "$NODE24_DIR" "$NODE24_DIR" > "$S/bin/pnpm"
  chmod +x "$S/bin/pnpm"
  printf '@"%s" "%s" %%*\r\n' "$NODE24_WIN\\node.exe" "$NODE24_WIN\\node_modules\\corepack\\dist\\pnpm.js" > "$S/bin/pnpm.cmd"
  printf 'export PATH="%s/bin:%s:$PATH"\n' "$S" "$NODE24_DIR" > "$S/node24.sh"
  ```
  The lines carry no heredocs, so they work when copied with this list's indentation. Then start every Bash command that runs node or pnpm with `source "$S/node24.sh"`, and check it with `node --version` (v24.19.x) and `cmd //c "pnpm.cmd --version"` (11.24.0 on the original host). The original recipe, with that host's path written in, was tested there on 2026-10-02. This parameterised form was tested on 2026-10-04 on a second host, with `NODE24_DIR="/c/Program Files/nodejs"` (a path with a space).
- **`api:check` and line endings.** `core.autocrlf` is `true`. `api:check` rewrites `apps/csrm/src/lib/api/generated/schema.d.ts` with LF, so `git status` may list it as modified with an empty diff. Run `git update-index --refresh -- apps/csrm/src/lib/api/generated/schema.d.ts` afterwards. It is non-destructive and only refreshes the stat cache. Never stage the file unless the contract really changed.
- **Playwright.** Stop any Strapi dev server first: `strapi develop` shares `apps/backend/dist` with the harness (see the header of `apps/csrm/playwright.config.ts`). The run uses its own ports, SQLite file and Next build directory, and must leave the tree clean (Phase 8 D-12; G-6).
- **A stale `apps/backend/dist` after a fast-forward (2026-10-25).** Neither the Strapi suite's incremental `tsc` nor Strapi's `compileStrapi` cleans `apps/backend/dist`, so a content type that a merge deleted from `apps/backend/src` stays registered at every test boot until a Playwright run (whose Strapi cleans `dist`) or a `strapi build` removes it. On 2026-10-25 this failed lms's `platform-job-replacement.integration.test.ts` after the lms Phase 2 merge deleted `keycloak-sync-outbox`. After a fast-forward that deletes backend source, delete `apps/backend/dist` (a build output) before the Strapi suite, with no dev server running.
- **A stale `apps/backend/.tmp/tests-dist` (2026-11-14).** The backend `test` script runs every `.tmp/tests-dist/tests/*.test.js`, and `tsc -p tests/tsconfig.json` never deletes a compiled test whose source is gone. On 2026-11-14, after discarded local 17.1-12 commits and a fast-forward, the full Strapi suite ran their stale `released-predicate.integration.test.js` and failed 4 tests that no source held. Whenever backend tests or sources disappear from the tree (a discarded commit, a reset, or a fast-forward that deletes them), delete `apps/backend/.tmp/tests-dist` (a build output) before the Strapi suite.
- **`apps/csrm/AGENTS.md` and `CLAUDE.md` (2026-11-14).** `next dev` writes them when it detects an AI coding agent and they are missing. Since their removal in `26fbe0c0`, the Playwright harness's dev server recreates them on every run, so they are git-ignored (`cd33502a`).
- **Agents.** `.claude/agents/csrm-worker.md` does not exist in this repository, so the worker runs as a `general-purpose` agent with `model: "opus"`.
- **macOS hosts (2026-11-06).** Recorded on a second build host, macOS on Apple silicon:
  - Node: the default `node` was v24.22.2, which satisfies the range, so no shim is needed. `$S/node24.sh` only puts that Node's `bin` first on `PATH`, so the "source it first" rule still holds.
  - Playwright: install the pinned browser once per host with `pnpm --dir apps/csrm exec playwright install chromium`. Both projects use Desktop Chrome. Without it, `global-setup.ts` fails before any test runs.
  - Userland: `/bin/bash` is 3.2 and the tools are BSD (`grep`, `sed`, `awk`). There is no `timeout`. `netstat -ano` prints only an error, so a `netstat … LISTENING` check passes vacuously. Check for listeners with `lsof -nP -iTCP:1337 -iTCP:3000 -sTCP:LISTEN`, or with a portable Node probe. Plan commands must avoid bash-4-only features and GNU-only flags.
  - Line endings: `core.autocrlf` was `input`, so the empty-diff line-ending artefacts above do not appear.

## 5. Gate commands (dev mode, from the repository root, with section 4's PATH)

```bash
pnpm --dir apps/csrm api:check && git update-index --refresh -- apps/csrm/src/lib/api/generated/schema.d.ts
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm lint
pnpm --dir apps/csrm test
pnpm --dir apps/backend test
pnpm --dir apps/csrm test:e2e
git status --short   # only the three operator items in section 2 may show
```

A phase gate is green when every command passes and the Playwright run covers the phase's flows.

## 6. The operator's prompt (verbatim, 2026-10-01)

# CSRM post-demo: reconcile, plan and build the risk-owner acceptance flow

You are the **pilot**. Do the baseline yourself, then run a worker subagent for the heavy GSD planning and execution. Supervise it at every gate, and own the result. Work autonomously from start to finish. Don't ask me questions: when something is ambiguous, decide, record the decision, and keep going. Stop only under "Stop only if".

## Ground truth (checked 2026-10-01; verify, don't assume)

- **Binding rules:** `AGENTS.md`, the root `CONTEXT.md` glossary, and the references AGENTS.md lists (brief, `specification.json`, `idambox-datamodel.jdl`, role-function catalogue, design direction).
- **GSD state:**
  - Milestone v2.0 "Assessment Lifecycle and Oversight" covers Phases 10–22 and 17.1, in plan-all-first mode.
  - Execution order: 10, 11, 12, 13, 14, 15, 16, 19, 17, 17.1, 18, 20, 21, 22.
  - Phase 10 is planned (23 plans). Phase 11 has its UI-SPEC. Phase 12 is discussed and researched. Phases 13–22 and 17.1 are unplanned.
  - Read `.planning/STATE.md`, `ROADMAP.md`, `REQUIREMENTS.md`, `NEXT-WAVE-DECISIONS.md` and `config.json`.
- **Stale planning facts. These overrides win:**
  - STATE.md says to work on branch `v2.0` and to resume from "the operator's local v2.0 orchestration brief (git-excluded)". Neither exists in this repo; `v2.0` and `uat-trial` are upstream branch names. This prompt is the brief.
  - The apps are now `apps/backend` (Strapi) and `apps/csrm` (Next.js), renamed in d161fce. The Phase 10–12 artifacts still say `apps/strapi` and `apps/web` about 2,000 times. Fix them before any executor uses them.
  - INT-02 says Keycloak is deferred. Since then, OIDC sign-in and Strapi access-token verification have shipped behind flags (ADRs 0003 and 0004, quick tasks 260929-u0w and 260930-iei). Update INT-02 and STATE.md's risk entry: implemented, flag-gated, and off in development.
- **Dev mode only:**
  - Keep the web's `CSRM_AUTH_OIDC_ENABLED=false` and `CSRM_DEV_IDENTITY=true`.
  - Keep Strapi's `IDAMBOX_KEYCLOAK_PROVISIONING=false` and `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false`.
  - Never start Keycloak or flip those flags.
  - Enforce every new authorisation rule in Strapi against the resolved IdamBox user, so the dev identity bridge and Keycloak-verified users behave identically. Never branch authorisation on the auth mode, and keep the existing OIDC tests green.
- **Working tree:** the generated Strapi types show as modified with an empty `git diff` (line endings), and `example-risk-assessment-questions/` is my untracked reference material. Leave both alone, and never stage them.

## The asks (from the product demo; my words, lightly edited)

> The nominated risk owner and the requestor need to be able to view the risk assessment. After the analyst submits the final assessment, it requires risk acceptance from the risk owner to formally close the ticket. In this stage, the risk owner can contest anything written down, and the analyst should be able to edit everything again.
> Risk acceptance or Treatment Plan.
> Treatment plans need to be tracked, etc.

## Stage 0: baseline and setup (you)

1. Read the files above, ADRs 0002–0004, and decision notes 3, 8, 9 and 17, G-1, G-2 and G-6.
2. `git switch -c post-demo` from `csrm-20260928` (HEAD `ece1a25`).
3. Run every gate in dev mode (typecheck, lint, web unit, Strapi, `api:check`, Playwright) and record the counts. The v1.0 final gate was Playwright 84/84, Strapi 526/526 and web 1,892/1,892. Anything already failing is baseline, not your regression.
4. In `.planning/config.json`:
   - set `model_profile` to `inherit`, so GSD agents use the session model;
   - set `workflow.auto_advance` to `false`. You drive every transition, and planning must never roll into execution.
5. Write `.planning/POST-DEMO-BRIEF.md`: this prompt, the baseline and the overrides. Point STATE.md's Resume File at it, and commit.
6. Launch the worker for Stage 1 (see "Piloting the worker").

## Stage 1: reconcile the asks (worker drafts, you approve)

Most of this is already planned. Amend it; don't build a parallel flow.

| Ask | Already planned | Gap to settle |
|---|---|---|
| The Requestor and the nominated risk owner view the assessment | 17: "Released for response" (the Requestor and named risk owners read the initial risks). 20: owner-scoped risk reads. 19: Requestor exports | A risk owner who isn't the Requestor reading the *whole* assessment, at which stages. How an owner is nominated: the JDL has per-risk `CsrmRisk.riskOwner`, and the request has only `requestor` and `sponsor` |
| Owner acceptance after the final assessment closes the request | 17.1, G-2 and decision 8: the owner approves the treatment plan and accepts residual risk before release; High and Critical add an executive approver; release is blocked until then | Map "submit final assessment" to 17.1's request for acceptance, and "formally close" to release plus request status `CLOSED`. Settle exactly when the request closes |
| The owner contests anything, and the analyst can edit everything again | G-2: a per-risk decline returns that risk to the analyst. "Mark reviewed" is withdrawn by any later edit | Assessment-level contest points on any content, each with a reason and a reply thread. The whole assessment reopens in numbered rounds. Decide what happens to acceptances already given when their risk changes. Full history throughout |
| Acceptance *or* a treatment plan | JDL `CsrmTreatmentAction` {`ACCEPT`, `TREAT`}, `treatmentPlan`, `treatmentOwner`, `treatmentResolveDate`. Decision 8 says when treatment is mandatory | An explicit per-risk choice in the owner's acceptance UI and API |
| Treatment plans are tracked | 20: post-release updates, the owner view, reminders and closure. 18: bulk edits. Decision 9 | Confirm that 20 covers a "my treatments" view, `CsrmTreatmentStatus` including `OVERDUE`, evidence and escalation, and fill any gap there |

Rules:
- **Default design:** acceptance stays *before* release (G-2; ISO/IEC 27001:2022, 6.1.3 f). Contest and rework then happen while the assessment is still editable, and decision 9's immutable released record holds. If you depart from this, record why.
- **Placement:** fold the changes into 17, 17.1 and 20. Insert a decimal phase with `/gsd-phase` only for work that doesn't fit. The likely candidate is the contest-and-rework loop, as 17.2, if it would push 17.1 past size L.
- **Access:**
  - Risk owners are first-line users holding the Requestor birthright role. Add no new IdamBox Role unless it's unavoidable.
  - Record-level grants are enforced in Strapi.
  - An unrelated Requestor sees nothing at any stage.
  - An analyst never accepts on the owner's behalf.
  - AI never accepts, closes or releases.
- **Data:**
  - Use JDL names; "ticket" means `CsrmAssessmentRequest`.
  - Every content-type change starts with a `docs/contract-gaps/` record, then the approval checkpoint. Under G-6 you approve it after review, and the approval is recorded in the record.
- **Traceability:** continue the requirement IDs (ASSESS-21+, RISK-06+, NOTIFY-04+, COLLAB-04+). Each new requirement gets a phase, success criteria (at least one of them a negative authorisation case) and a ROADMAP coverage entry.
- **Decisions:** add a "Post-demo decisions" section to `NEXT-WAVE-DECISIONS.md`, numbered from G-11. Each entry records:
  - the ask;
  - the options;
  - the choice, with its real-world basis;
  - the phases it affects;
  - any earlier decision it reverses, named explicitly.

  Give each a one-line entry in STATE.md's Decisions.

## Stage 2: finish planning (worker)

Plan every remaining phase, including any you insert, in execution order. Use STATE.md's "Next wave planning method": auto-mode discussion, then a UI-SPEC for UI phases, then research, plans and the plan check.
- UI-SPEC values come only from `docs/design/csrm-design-direction.md`. Extensions continue the X-n sequence, and every UI-SPEC meets the G-4 bar.
- Read-only units can run in parallel once their dependencies have a CONTEXT.md.

**Planning gate (you), before any code:**
- every phase has plans and a passing check;
- every ask traces to a requirement, a phase and a success criterion;
- nothing references `apps/strapi` or `apps/web`;
- `/gsd-health` is clean.

Then commit.

## Stage 3: build (worker, one phase at a time)

1. First, the G-10 self-hosted fonts quick task.
2. Then each phase in execution order:
   1. a fresh plan check;
   2. `/gsd-execute-phase`;
   3. the GSD verifier;
   4. every gate green in dev mode, with Playwright covering the phase's flows;
   5. atomic commits, and STATE.md updated.
3. Don't pull the risk-owner work ahead of its dependencies.
4. Once it lands, Playwright must cover this whole path:
   - a Requestor raises a request;
   - the analyst assesses it and releases it for response;
   - the Requestor and a *different* nominated risk owner view it and respond;
   - the analyst submits the final assessment;
   - the owner contests two points, and the analyst edits and resubmits;
   - the owner accepts one risk and sends another to treatment (plan, treatment owner, due date);
   - the request closes;
   - the treatment is tracked to `COMPLETE`.

   Negative cases: an unrelated Requestor is refused at every step, in the UI and the API, and the analyst cannot accept.

## Piloting the worker

- Spawn it as `csrm-worker` (`.claude/agents/csrm-worker.md`: `model: opus`, `effort: max`). If that type isn't available, use `general-purpose` with `model: "opus"`.
- First have it confirm that it can spawn GSD's own agents. If it can't, run the GSD skills yourself and hand it single units.
- Use one launch per stage, or per phase in Stage 3. Continue with SendMessage, or relaunch from the brief when its context is spent. Spend your own context on review, not on doing the work.
- Accept "done" only with evidence: test output, VERIFICATION.md and commit SHAs. Send work back when it falls short.

## Rules

- **Discretion:** choose what a mature cyber-governance function would do (Three Lines; ISO/IEC 27005), at the G-4 premium UX bar. Record the choice and continue.
- **Git:**
  - commit only on `post-demo`, staging by explicit path, never `git add -A` or `git add .`;
  - never push, open a PR or merge;
  - never commit secrets or `.env` files; new settings go in the `.example` files with safe defaults.
- **Tests:** add tests with every material workflow. A Playwright run leaves the tree clean (Phase 8 D-12).
- **Usage:** check usage at each gate if a tool exposes it. Pause at a clean boundary before about 95% of the weekly limit, with a clean tree and STATE.md's Session Continuity naming the exact next step.

## Stop only if

- an ask can't be met without breaking an AGENTS.md non-negotiable;
- the work needs Keycloak enabled, real credentials, an external account, a push or merge, or a destructive git operation;
- the same gate fails after three genuine fix attempts;
- the usage ceiling is reached.

## Final report

- the branch and commit range;
- the baseline gates against the final gates;
- each ask mapped to requirement, phase and status;
- the decisions, one line each, with reversals flagged;
- the phases planned and built;
- open questions for me, most important first.

---

## 7. The operator's later updates

These come after the verbatim prompt in section 6 and amend it where they say so.

**2026-10-02: push the branch, and a resume prompt for later sessions.** The operator: "Once all the planning is done, push and commit. Make sure that the branch is on git. Then, create the prompt for future Claude Code sessions to autonomously build out through all the phases."

- **Pushing.** `post-demo` is pushed to `origin` (`https://github.com/vanbui/idambox.git`), first at `25bfc73` once the planning gate passed. From now on it is pushed after each phase lands and at every pause, fast-forward only. This replaces section 6's "never push" for `post-demo` alone. Never force-push or push another branch, and never merge, rebase or open a pull request.
- **Resume prompt.** `.planning/prompts/post-demo-build.md` holds the prompt the operator pastes into each later session. It resumes from STATE.md and builds the remaining phases in execution order until the milestone is built or the usage ceiling is near.
- **The base branch moved.** After `post-demo` branched from `ece1a25`, `origin/csrm-20260928` gained `326eb3a` ("Move the example questions to docs/references", the operator's housekeeping: `csrm-questions.seed.json` moved into `docs/references`, the overlay script changed, and `yarn.lock` removed). `post-demo` does not include it, and the files do not overlap. Integrating the two branches is the operator's call.

**2026-10-04: the branches are integrated.**
- The operator merged `post-demo` (as of `0d16f0d`) into `main` through PR #2 (`c89587f`). The message of that merge says a new branch off `post-demo` will introduce GSD workstreams.
- The operator then asked the pilot to "git push everything". The pilot merged `origin/post-demo` into `post-demo` and pushed. The merge was conflict-free and touched five files: `326eb3a`'s housekeeping and `383b44e`'s identity lifecycle brief and research.
- This replaces "`post-demo` does not include it" above.

**2026-10-04: use the weekly limit up to 99%.** The operator: "do not worry about usage limit, do not stop when usage hits 90% or even 95%. When it hits 99%, wrap up nicely so that a session after the usage reset can pick up properly."

- This replaces the 93% and 95% thresholds in section 6 ("Usage") and in the resume prompt (now updated).
- The figure that counts is "Weekly · all models". A model-specific weekly figure does not apply, because this work runs on Opus.
- Start a unit only if it can finish below 99%. A plan cost about 1.1% of the weekly limit on 2026-10-03.
- Wrapping up means:
  1. the unit in hand is finished, with its SUMMARY committed and the tree clean;
  2. STATE.md's Session Continuity names the exact next step;
  3. everything is committed and pushed, and the operator gets a short report.

**2026-10-04: GSD workstreams, and briefs that suit any developer.** The operator moved planning to GSD workstreams (commit `5a3c94b`; rollback tags `gsd-before-csrm-workstream-20261004-141736` and `-152434`) and asked for:
1. each application under `apps/` to be developed in its own GSD workstream, with every application sharing `apps/backend`;
2. the briefs and prompts to assume nothing about where the repository is checked out;
3. the briefs and prompts to assume nothing about what the working branch is called.

What changed:
- **Workstream.** CSRM is the `csrm` workstream, with its planning in `.planning/workstreams/csrm/`. Select it with `/gsd-workstreams switch csrm`, or pass `--ws csrm` to every GSD command and to every worker. The conventions every workstream follows are in `.planning/PROJECT.md`, "GSD Workstreams": what lives where, how to select a workstream, the shared-backend rules and the portability rules. AGENTS.md points to them.
- **The shared backend.** A content-type change's `docs/contract-gaps/` record names every workstream whose application reads that content type. Shared backend changes keep existing endpoints and grants backward compatible, and the Strapi suite stays in every workstream's gate. Before a phase that touches `apps/backend` is executed, its plan check is re-run against the other workstreams' latest backend changes.
- **Paths.** The live documents now use the full workstream paths (section 1). `apps/csrm/scripts/verify-design-spec-authority.mjs` and its test now read the UI-SPECs from the workstream; its three tests pass. The ADRs and the Phase 8 residual-risk record point to the new locations too.
- **Checkout and branch.** No checkout folder, branch name or remote URL is assumed (section 1 and the header). The resume prompt finds the root with `git rev-parse --show-toplevel` and the branch with `git branch --show-current`. It pushes the working branch to its configured upstream, or commits locally if the branch has none, and never creates, switches or renames a branch.
- **Host notes.** Section 4's Node recipe takes the developer's own `NODE24_DIR`. The original host's directory is shown only as an example.
- **Health.** `gsd-tools validate health --ws csrm` is healthy on 2026-10-04: no errors and no warnings. The three W019 warnings STATE.md recorded are gone, because the root `.planning/` no longer holds CSRM files.
