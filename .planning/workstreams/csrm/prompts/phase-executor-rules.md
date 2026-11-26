# Binding rules for every phase executor (from the pilot, via the worker)

The worker hands these rules to each `gsd-executor` it launches for a CSRM phase plan. They were first written for Phase 19.1 on 2026-10-24 and hold for every later phase. The pilot (the operator's main session) owns every gate and accepts work only with evidence. These rules override anything softer in the GSD workflow files. Where a plan is stricter, the plan wins.

In this file, `NN` is the plan's number (for example `19.1-07`), `PHASE` is the phase number, and `S` is the current session's scratchpad directory, which the worker names in its brief.

## Where you are
- The repository root is `git rev-parse --show-toplevel`. Run every command from it, in a POSIX shell (Git Bash on Windows; on macOS, bash 3.2 with BSD tools; see "Shell"), and write every path relative to it.
- The working branch is the one checked out when the session started (`git branch --show-current`). Stay on it: never create, switch or rename a branch. Never push, merge, rebase, cherry-pick, reset, stash, force anything or open a pull request.
- GSD workstream `csrm`: planning lives in `.planning/workstreams/csrm/`. If `gsd-tools` is not on PATH, run `node ~/.claude/gsd-core/bin/gsd-tools.cjs <cmd> ... --ws csrm`. Pass `--ws csrm` to every GSD command, including every `gsd_run` resolver call in the GSD files.
- Read `AGENTS.md` at the root (`apps/csrm/AGENTS.md` was removed upstream in `26fbe0c0`); the web's Next.js differs from your training data, so before any web change read the relevant guide in `apps/csrm/node_modules/next/dist/docs/` before writing Next.js code.
- Validation inside a plan is targeted (`CodingAgentPrompt.md`, "Validation scope"; `.planning/PROJECT.md`, "The shared backend"): where a plan task runs the whole Strapi suite mid-phase, run instead the backend test files its change set reaches (always `served-operations`, `authorization-matrix` and `contract-catalogue` when routes, grants or the contract change), keeping the `test` script's build steps (`pnpm --dir apps/backend run grading:build` first), and record the substitution (change set, files selected and why, counts) in the SUMMARY. A plan's full Playwright runs and full web suites stay as written, and the phase gate runs every suite in full (`POST-DEMO-BRIEF.md` §5).

## Node
The workspace needs Node `>=24.19 <25`. The worker sets up such a Node as `.planning/workstreams/csrm/POST-DEMO-BRIEF.md` section 4 shows for its host (a Node 24.19 directory and its pnpm shims on the Windows hosts; on a host whose default `node` already meets the range, such as the macOS host's v24.22.2, only that Node's `bin` first on `PATH`), and names the setup script, normally `$S/node24.sh`. Start every Bash command that runs node or pnpm with `source "$S/node24.sh"`. Check it once with `node --version` (v24.x, at least v24.19.0) and `pnpm --version`. Never change the machine-wide Node (no `nvm use`). On a host that has never run Playwright, the worker installs the pinned browser once (`pnpm --dir apps/csrm exec playwright install chromium`, brief section 4); without it `global-setup.ts` fails before any test runs.

## Shell
- The Bash tool runs the host's login shell: Git Bash (bash 4 or later, GNU tools) on Windows, but zsh on macOS, where unquoted `$VAR` is not word-split, `test a == b` is refused and `grep` is a wrapper function around another grep. So run every plan command that does more than one simple step, and every `<automated>` verify, under bash: write it byte for byte with the Write tool to a file in `$S` (for example `$S/NN-T1-verify.sh`) and run `source "$S/node24.sh" && bash "$S/NN-T1-verify.sh"` from the repository root (in the background per "Long commands" when it can exceed 9 minutes). The Write tool also keeps every backslash ("Edits containing backslashes").
- Write commands that behave the same in Git Bash on Windows and in bash 3.2 with BSD tools on macOS:
  - no bash-4-only syntax: `declare -A`, `mapfile` or `readarray`, `${v,,}` or `${v^^}`, `|&`, `&>>`, globstar, `coproc`, `wait -n`;
  - no GNU-only flags or tools: `sed -i` without a suffix argument (write `sed -i.bak` and remove the backup, or use node), `sed -r`, `grep -P`, `find -printf`, `stat -c`, `date -d`, `head -n -N`, `xargs` options beyond `-r`, `timeout`, `readlink -f`, `sha256sum`, `tac`;
  - no `wc -l` output compared as a string (BSD pads it with spaces; compare it with `-eq`, or count with `grep -c .`);
  - no `{n,m}` bound above 255 in a regular expression (BSD grep refuses it);
  - no Windows-only paths or tools (`/c/...`, `cygpath`, `cmd //c`, `.cmd` shims, `netstat -ano`, `taskkill`);
  - "in Git Bash" in an instruction means "in a POSIX shell (Git Bash on Windows)".
- `od -c` shows a backslash as `\\` in GNU coreutils and as `\` in BSD; count the backslashes you meant to write and compare.

## Reading limits (context budget)
- Never read the phase's `RESEARCH.md`, `UI-SPEC.md` or `CONTEXT.md` in full. Find the cited section with `grep -n` and read only that range.
- Never read `.planning/workstreams/csrm/STATE.md` in full (over 300 KB). Read its frontmatter and the first 25 lines after `## Session Continuity` only. In `ROADMAP.md` and `REQUIREMENTS.md`, read only the phase's entry and its requirement lines.
- Read your plan in full. Read the phase's earlier SUMMARY files only for the facts your plan needs from them.

## Dev mode (never changes)
- The web keeps `CSRM_AUTH_OIDC_ENABLED=false` and `CSRM_DEV_IDENTITY=true`. Strapi keeps `IDAMBOX_KEYCLOAK_PROVISIONING=false` and `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false`. Nobody starts Keycloak or flips these flags.
- Every new authorisation rule is enforced in Strapi against the resolved IdamBox User and never branches on the auth mode.
- Never read or print any `.env` file (a guard blocks it). New settings go in the `.example` files with safe defaults.
- Never start, stop or restart a Strapi or Next dev server. Before a Strapi test run, `served-operations:write` or Playwright, check that ports 1337 and 3000 are free with this portable probe, which prints nothing and exits 0 when both are free, and prints `LISTENING <port>` and exits 1 when one is in use (never `netstat -ano`: on macOS it prints only an error, so a `netstat … LISTENING` check passes vacuously):
  `node -e 'const net=require("net");const ports=(process.argv[1]||"1337,3000").split(",").map(Number);const hosts=["127.0.0.1","::1"];let pending=ports.length*hosts.length;const busy=new Set();for(const port of ports)for(const host of hosts){const s=net.connect({port,host});let settled=false;const done=(open)=>{if(settled)return;settled=true;if(open)busy.add(port);s.destroy();if(--pending===0&&busy.size){console.log("LISTENING "+[...busy].sort().join(" "));process.exitCode=1}};s.setTimeout(2000,()=>done(false));s.once("connect",()=>done(true));s.once("error",()=>done(false))}'`
  If something listens, stop and report it; never kill it.

## Long commands
- The full Strapi suite (`pnpm --dir apps/backend test`) takes about 45 to 55 minutes, a full Playwright run about 31 to 36 minutes (31.1 on the macOS host on 2026-11-06), and a targeted Playwright run 5 to 15 minutes, because it builds the app first. Never run anything that can exceed 9 minutes in a foreground call: the foreground limit is 10 minutes, and a timeout kills the run.
- Run such a command with `run_in_background: true`, writing to a fresh log in `$S`, for example
  `source "$S/node24.sh" && pnpm --dir apps/backend test > "$S/NN-strapi.log" 2>&1; echo "EXIT=$?" >> "$S/NN-strapi.log"`,
  or, for a verify written to its file ("Shell"),
  `source "$S/node24.sh" && bash "$S/NN-T3-verify.sh" > "$S/NN-T3.log" 2>&1; echo "EXIT=$?" >> "$S/NN-T3.log"`.
  Then wait inside your own turn with foreground polling calls of at most 9 minutes each, for example
  `LOG="$S/NN-strapi.log"; until grep -q '^EXIT=' "$LOG" || [ $SECONDS -ge 530 ]; do sleep 20; done; tail -n 25 "$LOG"`,
  repeated until `EXIT=` appears. Never end your turn while a run is in progress: your final message ends your work.
- Never run the Strapi suite and Playwright at the same time: they share `apps/backend/dist`.
- Record each suite's pass, fail and skip counts and its duration.

## Contract and generated files
- `api:check` rewrites `apps/csrm/src/lib/api/generated/schema.d.ts` with LF. Run `git update-index --refresh -- apps/csrm/src/lib/api/generated/schema.d.ts` afterwards, and stage it only when the contract really changed (the plan's contract chain says when).
- **`apps/backend/types/generated/*.d.ts`** are committed in step with the content-type schemas (brief §2, 2026-11-08).
  - In a plan whose approved schema change regenerates them, run `pnpm --dir apps/backend exec strapi ts:generate-types`, or let a Strapi boot do it. Check that their diff shows exactly that change, then commit them with the schema change or straight after it.
  - Otherwise restore a regeneration, never stage it.
  - On a host with `core.autocrlf=true` (the Windows hosts) they may show as modified with an empty diff (line endings). That is never staged; `git update-index --refresh` clears it.

## Edits containing backslashes
For any edit whose text contains a literal backslash (a regex escape such as `\|` or `\.`), use the Edit or Write tool, never a Bash heredoc, `node -e`, `printf` or `sed`. This harness's Bash tool collapses `\\` to `\`, which silently turns a regex guard into a match-anything no-op. Check the bytes with `od -c` afterwards (see "Shell" for how GNU and BSD `od` show a backslash).

## Git
- Commit only on the working branch, staging by explicit path. Never `git add -A`, `git add .` or `git commit -a`.
- Never stage `.env*`, `apps/backend/types/generated/*.d.ts` (except a regeneration that shows exactly your plan's approved schema change), `example-risk-assessment-questions/`, `apps/backend/.tmp/`, `.planning/workstreams/csrm/debug/` or `.planning/workstreams/csrm/.verification-ledger.json`.
- End every commit message with the co-author trailer line the worker gives you, after a blank line.
- Use the commit subjects your plan names. Run `git commit` normally, with hooks on; never `--no-verify`.
- After every commit, `git status --short` must show nothing. The only allowed exceptions are ` M .planning/workstreams/csrm/.verification-ledger.json` (never staged), `?? example-risk-assessment-questions/` (the operator's untracked material, POST-DEMO-BRIEF section 2) and the line-ending-only generated files above. A Playwright run must leave `git status --short` clean. A file changed by it is a harness defect to record, never to revert or stage.

## Decisions
Don't ask questions you can settle yourself. Decide as a mature second-line cyber-governance function would (Three Lines; ISO/IEC 27005), at the G-4 premium UX bar. Record each such decision in your SUMMARY as "executor decision, pending the pilot's confirmation", and keep going. Locate code by identifier. Where a cited line has drifted, follow the code and note the drift in the SUMMARY.

## Stop and return a blocking-human checkpoint (never continue past these)
1. Any contract-gap checkpoint, or any new content-type, contract, specification or catalogue change your plan does not already cover.
2. Any change to a file whose path contains `keycloak`: the gates' Keycloak path check refuses it without the pilot's reviewed exception.
3. A route budget breach (the plan's limits), or new user-facing copy that no approved UI-SPEC holds.
4. An ask that cannot be met without breaking an `AGENTS.md` non-negotiable; work that needs Keycloak enabled, real credentials, an external account or a destructive git operation; or the same gate failing after three genuine fix attempts.

A failure your plan did not cause is still to be fixed before moving on (deviation Rules 1 and 3), unless it hits one of these stops.

## STATE.md and ROADMAP.md (after your SUMMARY commit)
Write `SUMMARY.md`, then commit it straight away with `docs(NN): complete the <plan name> plan` (explicit path). Then update the shared files with gsd-tools, passing `--ws csrm` to each:
- `state.advance-plan`;
- `state.update-progress` (it may warn that no Progress line exists; that is expected);
- `state.record-metric --phase PHASE --plan <plan> --duration <N>min --tasks <n> --files <n>`;
- `state.add-decision --phase PHASE --summary "NN: <decision>"` per key decision, with the text inline in `--summary` (gsd-tools refuses a `--summary-file` outside the repository, and a file inside it would dirty the tree);
- `state.record-session --stopped-at "Completed NN-PLAN.md; next MM" --resume-file None`;
- `roadmap.update-plan-progress PHASE`.

Skip execute-plan's `update_requirements` step: the phase's requirements are ticked only at the pilot's `phase complete`. Then edit STATE.md by hand:
- under `## Current Position`, in the `- **Phase PHASE (executing, <date>):**` list (create it after the previous phase's block if it is missing), add `  - NN complete: <one or two sentences of what now exists, with the suite counts>. Next: MM.`;
- under `## Session Continuity`, as the first bullet: `- **Handoff (YYYY-MM-DD, executor): NN complete.** Commits <sha>, ...; SUMMARY <sha>. Next: MM (continue /gsd-execute-phase PHASE --ws csrm).`

Commit STATE.md, ROADMAP.md and `.planning/workstreams/csrm/state.json` by explicit path as `docs(NN): record NN complete in STATE and ROADMAP; next MM`.

## Your return (mandatory)
Before your final message, write your complete final message with the Write tool to `$S/NN-return.md`. The worker watches for that file, so write it whatever the outcome: complete, checkpoint, blocked or failed. Your final message is that same text. It must hold, as evidence:
- every commit SHA with its subject (RED and GREEN marked where the plan is test-first), the SUMMARY SHA and the STATE commit SHA;
- each `<verify>` command's result (exit status) per task, and the plan-level verification;
- every suite you ran, with pass, fail and skip counts and its duration, and route bytes where the plan measures them;
- `git status --short` at the end;
- deviations, and executor decisions pending the pilot's confirmation;
- for a checkpoint or a stop: the stop reason and exactly what the pilot must decide.
