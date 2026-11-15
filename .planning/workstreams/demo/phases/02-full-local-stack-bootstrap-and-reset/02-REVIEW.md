---
phase: 02-full-local-stack-bootstrap-and-reset
reviewed: 2026-11-02T04:39:15Z
depth: deep
files_reviewed: 14
files_reviewed_list:
  - apps/backend/src/iam/demo/bootstrap-cli.ts
  - apps/backend/tests/iam-demo-bootstrap.unit.test.ts
  - docker/docker-compose.local.yaml
  - docker/docker-compose.yaml
  - docker/midpoint/render.sh
  - docker/midpoint/objects/110-resource-idambox-scim.xml
  - docker/idambox-backend/Dockerfile
  - docker/showcase/lib.mjs
  - docker/showcase/showcase.mjs
  - docker/showcase/verify.mjs
  - docker/showcase/Caddyfile
  - docker/showcase/personas.json
  - docker/showcase/showcase.env.example
  - docker/showcase/tests/lib.test.mjs
findings:
  critical: 3
  warning: 5
  info: 5
  total: 13
status: resolved
---

# Phase 2: Code Review Report

**Reviewed:** 2026-11-02T04:39:15Z
**Depth:** deep
**Files Reviewed:** 14
**Status:** issues_found

## Summary

Review covered the changes since `f15dec7c`, and traced calls into `reload.sh`, `init.sh`, the token and source services, the provisioning middleware, the seeds and the journey runtime. Decisions in `02-CONTEXT.md` were not reopened.

| Guardrail | Result |
| --- | --- |
| Development identity bridge stays off | Holds. `CSRM_DEV_IDENTITY` is a literal `"false"` on both services, and the overlay does not set it. |
| Keycloak flags stay off in every committed file | Holds. The base file defaults to `false`, the example holds `false`, and the overlay does not name them. |
| No secret printed | Holds. |
| No secret on a command line | **Fails.** See CR-02. |
| Reset guard fails closed | **Fails.** See CR-01. |
| Reset cannot delete outside the showcase project | Holds. `compose down` is pinned by `-p`, and `docker volume rm` names fixed `idambox-showcase_*` volumes. |
| Root key never reaches the Node containers | Holds. Node containers mount only `edge_trust`, which holds `root.crt`. |
| `pnpm dev`, the `iam` stack and the journey keep working | **Fails on any host with an already built midPoint image.** See CR-03. A default render on a rebuilt image does give the old URL. |

Tests run: `docker/showcase/tests/lib.test.mjs` passes 12 of 12. `docker/midpoint/tests/render.test.sh` has 53 passes and the two "unreadable file" failures `02-VERIFICATION.md` already records for this Windows host. Docker was not run, so findings that depend on runtime behaviour rest on the code and on documented Docker semantics.

## Narrative Findings

No structural pre-pass was supplied, so every finding below comes from direct review.

## Critical Issues

### CR-01: The reset guard passes when no container carries the stack label

**File:** `docker/showcase/showcase.mjs:153`, `docker/showcase/lib.mjs:104`, `docker/showcase/tests/lib.test.mjs:94`
**Issue:** D-12 requires containers carrying an `io.idambox.stack` label that agrees with the env file. Two gaps make the check pass with no such evidence:

1. `.filter(Boolean)` on line 153 removes the empty line an unlabelled container prints, before the labels reach `assertResettable`. The test at `lib.test.mjs:99` proves `['local', '']` is refused, but the caller can never pass that value, so the test gives false assurance.
2. `assertResettable` accepts an empty list. The first call at line 152 needs that, and the second call at line 154 inherits it, so a stack with no containers passes. `lib.test.mjs:94` locks this in.

Running the guard with the caller's exact parsing gives `local` for all three inputs: every container unlabelled, one labelled and one unlabelled, and no containers.

**Failure scenario:** On an instance holding a `demo` stack, an operator runs `secrets --force`, which regenerates the file from the example with `IDAMBOX_STACK=local`. Its own message then says to run `reset`. If the stack was stopped with `down` first, `compose ps -a` is empty, the guard returns `local`, and lines 157 and 158 delete the Keycloak, midPoint and backend volumes. The `local`-only stop on line 155 does not help, because the env file now says `local`. The same bypass applies to containers created without the label.

**Fix:** Keep every line Docker prints, and make the second check require evidence.

```js
// showcase.mjs
const output = compose(['ps', '-a', '--format', '{{.Label "io.idambox.stack"}}'], { capture: true }).stdout;
const labels = output.replace(/\r?\n$/, '').split(/\r?\n/);          // keeps an empty label
const stack = assertResettable({ ...target, containerStacks: output.trim() === '' ? [] : labels, requireContainers: true });

// lib.mjs
if (requireContainers && containerStacks.length === 0) {
  throw new Error('showcase: refusing to reset with no containers to confirm the stack; run up first');
}
```

Add a test for `requireContainers` with an empty list, and one that goes through the real output parsing.

### CR-02: The SCIM token and the midPoint administrator password are passed on curl's command line

**File:** `docker/showcase/showcase.mjs:95`, `docker/showcase/showcase.mjs:101`, `docker/showcase/showcase.mjs:136`
**Issue:** The variables are not expanded on the host, but `sh` expands them inside the container, so the plaintext becomes part of `curl`'s argv. Line 95 and line 101 use `-H "Authorization: Bearer $MIDPOINT_SCIM_TOKEN"`, and line 136 uses `-u "administrator:$MP_SET_midpoint_administrator_initialPassword"`. The comment on line 93 says the token is "never on a command line", which is wrong.

**Failure scenario:** While curl runs, the values are readable through `docker top`, through `/proc/<pid>/cmdline` in the container, and through `ps` for any user on a native Linux Docker host. `hrPersonProvisioned` polls every 5 seconds for up to 5 minutes, so the token is exposed repeatedly.

**Fix:** Give curl its credentials through a config read from stdin. `printf` is a shell builtin, so it creates no argv.

```js
const scimCurl = args => `printf 'header = "Authorization: Bearer %s"\\n' "$MIDPOINT_SCIM_TOKEN" | curl -K - ${args}`;
const adminCurl = args => `printf 'user = "administrator:%s"\\n' "$MP_SET_midpoint_administrator_initialPassword" | curl -K - ${args}`;
```

Correct the comment on line 93. `docker/midpoint/reload.sh:68` and `reload.ps1` have the same `-u` pattern. They predate this phase and are outside the file list, but `bootstrap` runs `reload.sh`, so the guardrail needs them changed too.

### CR-03: A host with an existing midPoint image can no longer render the IdamBox SCIM resource

**File:** `docker/midpoint/objects/110-resource-idambox-scim.xml:51`, `docker/midpoint/render.sh:24`, `docker/docker-compose.yaml:70`, `docker/docker-compose.yaml:98`
**Issue:** The object is bind-mounted from the working tree (`docker-compose.yaml:93`, `:130`), but `render.sh` is copied into the image (`docker/midpoint/Dockerfile:42`). This phase changes both and keeps the tag `idambox/midpoint:4.8.14-scim2-1.2.9`, so `docker compose up -d` reuses the old image. Rendering the new object with the old `render.sh` from `f15dec7c` fails: `render: 110-resource-idambox-scim.xml: unsupported placeholder @@IDAMBOX_SCIM_URL@@`, exit 1.

**Failure scenario:** A developer pulls this branch and runs the documented `docker compose up -d`. On a fresh home volume, `init.sh:108` skips the resource with a warning. After that, `reload.sh` refuses with "could not be rendered". The journey fails the same way: its `render` stage at `journey-runtime.mjs:718` does not build, and the check at `journey-runtime.mjs:733` compares only the tag, so a stale image passes it. `docker/README.md:51` lists only `midpoint/Dockerfile` and `midpoint/init.sh` as reasons to rebuild. The showcase hid this on the verification host, because its `up --build` replaced the shared tag, and `02-VERIFICATION.md:63` records that a plain `docker compose up` was not rerun.

**Fix:** Mount the renderer next to the objects it must match, on both `midpoint_init` and `midpoint_server`, so a checkout cannot split them.

```yaml
volumes:
  - ./midpoint/render.sh:/opt/midpoint/bin/idambox-render.sh:ro
```

The alternative is to bump the tag. It is pinned in `docker-compose.yaml`, `journey-runtime.mjs:733`, `journey.mjs:83`, `journey.test.mjs:448`, `capture-lifecycle.mjs:112`, `capture-scim.mjs:243` and the e2e README. Either way, add `midpoint/render.sh` to `docker/README.md:51`, then rerun a plain `docker compose up -d` and `reload.sh` on a host with the old image.

## Warnings

### WR-01: A failed or interrupted bootstrap never re-applies midPoint's objects

**File:** `docker/showcase/showcase.mjs:125-131`
**Issue:** `scimStatus()` proves that the token in the container's environment works, not that midPoint's stored resource holds it. The reload runs only when that status is not 200.

**Failure scenario:** On a first run, `init.sh` skips the SCIM resource because there is no token. Line 126 writes the token, then `reload.sh` fails or the operator presses Ctrl-C. On the next `bootstrap`, Compose recreates `midpoint_server` with the new value, so `scimStatus()` returns 200 and the reload is skipped. The resource is still missing, or after a reset still holds the old token. HR people never arrive, `waitFor` times out after 300 seconds, and every repeat does the same until `reset`. The header and README both call `bootstrap` safe to repeat.

**Fix:** Tie the reload to the outcome. The PUTs are idempotent, so reload whenever the token was replaced or the HR check fails.

```js
const replaced = scimStatus() !== '200';
if (replaced) { issueScimToken(); compose([...]); }
if (replaced || !hrPersonProvisioned()) { run('bash', ['docker/midpoint/reload.sh'], { name: 'reload.sh' }); }
```

### WR-02: Any status other than 200 rotates a working token

**File:** `docker/showcase/showcase.mjs:124-127`
**Issue:** The comment says a new token is issued only on 401, but the code tests `!== '200'`. `allowFailure` also turns a failed `compose exec` into an empty string, and curl reports `000` when it cannot connect.

**Failure scenario:** A brief 500 from the backend, a 429 or a connection failure on a repeated `bootstrap` rotates a valid token, recreates midPoint and reloads every object during a demo. If a later step then fails, WR-01 applies.

**Fix:** The SCIM endpoint answers 401 for a missing or unknown bearer, so branch on it.

```js
const code = scimStatus();
if (code === '401') { /* issue, recreate, reload */ }
else if (code !== '200') throw new Error(`showcase: SCIM check returned ${code || 'nothing'}`);
```

### WR-03: The development stack check misses stopped containers, and its advice cannot work

**File:** `docker/showcase/showcase.mjs:70-73`, `docker/showcase/showcase.mjs:158`
**Issue:** `docker ps` lists only running containers, but a stopped container keeps its fixed name. `midpoint_init` is always in that state, because it exits after every run. The error tells the operator to run `docker compose stop`, which leaves all of those names in use. `docker/README.md:154` says the same ("stopped").

**Failure scenario:** On any machine that has run the `iam` stack, the check passes or the advice is followed, then `compose up` fails with a name conflict on `/midpoint_init`, after the images have built. `reset` is worse: the check runs only inside `up` (line 77), so a `reset` deletes the volumes on line 158 and then stops, leaving no stack.

**Fix:** Use `docker ps -a` with `--filter label=com.docker.compose.project=iam`, tell the operator to run `docker compose down` (which keeps the volumes), and call the check in `reset` before line 157.

### WR-04: The rendered realm can be unreadable by Keycloak on native Linux

**File:** `docker/showcase/showcase.mjs:50-56`, `docker/showcase/showcase.mjs:67`, `docker/docker-compose.local.yaml:66`
**Issue:** `writePrivate` forces mode 0600, and the file is bind-mounted into a container that runs as UID 1000. Docker Desktop hides this on Windows and macOS. On native Linux, Keycloak can read the file only if the host owner happens to be UID 1000.

**Failure scenario:** A host user with another UID, or the root user-data run planned for Phase 5, writes the file. Keycloak then cannot read it, so the `idambox` realm is not imported, and the backend's provisioning calls fail. D-11 and D-05 expect this code to work on Linux and to be reused in Phase 5.

**Fix:** Protect the parent instead of the file. Bind-mounted content is reached through the mount, so the host parent's mode does not block the container.

```js
mkdirSync(GENERATED, { recursive: true, mode: 0o700 }); chmodSync(GENERATED, 0o700);
mkdirSync(realmDir, { recursive: true, mode: 0o755 });
// then write idambox-realm.json with mode 0o644
```

### WR-05: The HR reconciliation request's result is thrown away

**File:** `docker/showcase/showcase.mjs:136-138`
**Issue:** `curl -sS` exits 0 on any HTTP response, and `-w "%{http_code}"` prints a status that the code never reads.

**Failure scenario:** A 401 from a changed administrator password, or a 404 from a missing task, looks like success. The operator waits 300 seconds and gets `timed out waiting for HR people to reach IdamBox`, which points away from the cause.

**Fix:** Check the status.

```js
const code = compose(['exec', '-T', 'midpoint_server', 'sh', '-c', task], { capture: true, name: 'HR reconciliation' }).stdout.trim();
if (!/^2\d\d$/.test(code)) throw new Error(`showcase: midPoint refused the HR reconciliation with ${code || 'no status'}`);
```

## Info

### IN-01: A linked persona counts as known-good without further checks

**File:** `apps/backend/src/iam/demo/bootstrap-cli.ts:73-75`
**Issue:** Any `externalSubject` skips the persona, whatever its `accountStatus` or Roles. Sam Reyes has no seed to restore him, so if he is deactivated during a demo, `bootstrap` still reports success.
**Fix:** Refuse, or repair, a linked persona whose `accountStatus` is not `active` or whose Roles differ from the manifest.

### IN-02: `bash` can resolve to the WSL launcher on Windows

**File:** `docker/showcase/showcase.mjs:129`
**Issue:** On this host Git's `usr\bin\bash.exe` comes first, but a default Git for Windows install does not put that directory on `PATH`, so `bash` becomes `C:\Windows\System32\bash.exe`. WSL may have no distribution or no Docker integration, which breaks D-11's "works the same on Windows". The journey shares this assumption.
**Fix:** Run `reload.ps1` on `win32`, or find Git's bash explicitly and name it in the error.

### IN-03: Exported shell variables override the validated env file

**File:** `docker/showcase/showcase.mjs:33`, `docker/showcase/lib.mjs:64-67`
**Issue:** `assertSettings` validates `docker/.env.showcase`, but Compose prefers the inherited shell environment. An exported `MIDPOINT_SCIM_TOKEN` defeats the token just issued, and an exported `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false` starts a stack the validation did not describe.
**Fix:** Pass Compose a copy of `process.env` with every key from the env file removed.

### IN-04: `verify` checks link text, not access

**File:** `docker/showcase/verify.mjs:6-10`, `docker/showcase/verify.mjs:35-36`
**Issue:** The file says it checks "what their part may reach", but it asserts only navigation links, and `AGENTS.md` says navigation visibility is not authorization. Jane and Sam are also checked alike, so the second Requestor's reason for existing, records Jane must not reach, is not exercised.
**Fix:** Reword the comment, or add a server-side refusal check for a Requestor reading another Requestor's record.

### IN-05: The Windows trust command lost its path separators

**File:** `docker/README.md:202`
**Issue:** The command reads `dockershowcase.generatedidambox-showcase-root.crt`, so copying it fails. This file is outside the reviewed list, but D-03 relies on these steps.
**Fix:** Use `docker\showcase\.generated\idambox-showcase-root.crt`.

## Resolution

Fixed in `fix(demo): apply the code review of the local showcase`, then checked on a live stack.

| Finding | Outcome | Evidence |
| --- | --- | --- |
| CR-01 | Fixed | `parseStackLabels` keeps empty labels, and `requireContainers` refuses an empty list. Tests go through the real parsing. Live: with no containers, `reset` exits 1 with `refusing to reset with no containers to confirm the stack; run up first` |
| CR-02 | Fixed in the showcase, residual in `reload.sh` | `scimCurl` and `adminCurl` give curl its credentials through `-K -`. `docker/midpoint/reload.sh` and `reload.ps1` still pass `-u administrator:…` inside the container. They belong to the IAM workstream and are recorded as a follow-up, not changed here |
| CR-03 | Fixed | `render.sh` is mounted on both midPoint services and is executable. Live: a plain `docker compose up -d` mounts it, and `reload.sh` reaches the render step. Without a development SCIM token the render refuses with its documented message. A full reload with a token was not rerun |
| WR-01 | Fixed | Reload when the token was replaced or the HR person is missing. Live: a repeat `bootstrap` reloaded nothing and still passed |
| WR-02 | Fixed | Only 401 replaces the token, and other statuses throw. Live: `reset` replaced the token, and the repeat `bootstrap` kept it |
| WR-03 | Fixed | `docker ps -a` with the `iam` project label, advice is `docker compose down`, and `reset` runs the check |
| WR-04 | Fixed | The realm is 0644 inside a 0700 `.generated` directory |
| WR-05 | Fixed | The reconciliation status must be 2xx |
| IN-01 | Fixed | An inactive persona is refused with `IAM_DEMO_PERSONA_INACTIVE`. Unit tests pass 5 of 5 |
| IN-02 | Documented | `docker/README.md` says Git's `bash` must be on `PATH` |
| IN-03 | Fixed | `composeEnvironment()` removes the env file's keys from the inherited environment |
| IN-04 | Fixed | The comment now says it checks navigation. The server-side refusal is Phase 3's |
| IN-05 | Fixed | Path separators restored |

---

_Reviewed: 2026-11-02T04:39:15Z_
_Depth: deep_
