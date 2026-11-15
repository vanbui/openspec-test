---
phase: 01-production-images-and-base-compose
reviewed: 2026-11-02T00:00:00Z
depth: deep
files_reviewed: 9
files_reviewed_list:
  - .dockerignore
  - .gitattributes
  - apps/csrm/next.config.ts
  - docker/idambox-backend/Dockerfile
  - docker/idambox-csrm/Dockerfile
  - docker/docker-compose.yaml
  - docker/.env.example
  - docker/README.md
  - docker/tests/images.test.mjs
findings:
  critical: 0
  warning: 6
  info: 5
  total: 11
status: issues_found
---

# Phase 1: Code Review Report

**Reviewed:** 2026-11-02
**Depth:** deep (diff `24ed1587..HEAD`, cross-checked against `apps/backend`, `apps/csrm` and the installed Strapi sources)
**Files Reviewed:** 9
**Status:** issues_found

## Summary

No critical defects. The guardrails the brief cares most about hold:

- The development identity bridge is unreachable in both images. The backend gate needs `NODE_ENV=development` (`apps/backend/src/utils/development-identity-enabled.ts:2`), and the image sets `production`. The web gate needs `CSRM_ENVIRONMENT=development` plus an attested E2E run (`apps/csrm/src/lib/auth/development-runtime.ts:48-51`), and the web service sets neither.
- The Keycloak flags default to `false` and cannot be turned on by the image itself.
- The new services sit behind a profile and use `${VAR:-}` only, so plain `docker compose up` and `pnpm dev` are unchanged.
- `output: 'standalone'` is opt-in.
- Both final stages run as `node`.
- The `COPY --chown` targets give the non-root user write access to the paths the code writes (`.tmp`, `public/uploads`, `.next`). `/app` itself stays root-owned. That is harmless because Strapi's one write there (`.strapi-updater.json`, `@strapi/core` `update-notifier`) is wrapped in a `try` that silences a write failure.

The defects are in the claims made about fail-closed behaviour, in reset and start documentation that leaves a stale database volume or starts far more than the reader expects, in an outbound-telemetry default, in `.dockerignore` coverage, and in a test file that does not scale to the next application and is never run by CI.

## Warnings

### WR-01: "An empty secret stops the boot" is false for two of the six secrets

**File:** `docker/docker-compose.yaml:173-179` (also D-06 in `01-CONTEXT.md`, and the verification row "A missing secret stops the backend")
**Issue:** The comment at line 173 and decision D-06 say an empty value fails closed because Strapi refuses empty keys. Only `APP_KEYS` was exercised. In the installed `@strapi/admin` 5.51.0:

- `ENCRYPTION_KEY` empty: `services/encryption.js` (`getHashedKey`) logs a warning and returns `null`. The backend boots and the admin panel's encrypted values are not encrypted.
- `TRANSFER_TOKEN_SALT` empty: only `process.emitWarning("Missing transfer.token.salt: Data transfer features have been disabled")`. The backend boots.

Concrete failure: a `docker/.env` that predates this change gets `BACKEND_DB_PASSWORD`, `APP_KEYS`, `API_TOKEN_SALT`, `ADMIN_JWT_SECRET` and `JWT_SECRET` added but misses the last two. The stack starts and reports healthy. The operator believes the missing-value guard protected them. `API_TOKEN_SALT` and `ADMIN_JWT_SECRET` do throw; `ENCRYPTION_KEY` and `TRANSFER_TOKEN_SALT` do not.
**Fix:** Do not use `${VAR:?}` (it breaks plain `up`, per the context file). Make the container refuse instead. Add an entrypoint check to `docker/idambox-backend/Dockerfile`:

```dockerfile
CMD ["sh", "-c", "for v in APP_KEYS API_TOKEN_SALT ADMIN_JWT_SECRET TRANSFER_TOKEN_SALT JWT_SECRET ENCRYPTION_KEY DATABASE_PASSWORD; do eval \"[ -n \\\"\\${$v}\\\" ]\" || { echo \"$v is empty\" >&2; exit 1; }; done; exec node node_modules/@strapi/strapi/bin/strapi.js start"]
```

Or put the check in a small `docker/idambox-backend/entrypoint.sh` copied into the image. Reword the comment at line 173 so it names what is actually enforced, and extend the verification to each secret.

### WR-02: A `--profile apps` stack is not reset by the README's documented reset, and a regenerated `.env` locks the backend out of its own database

**File:** `docker/README.md:58,62,328,345` (existing reset text) and `docker/docker-compose.yaml:141-155,233`; the new section at `docker/README.md:106-141` adds no reset step
**Issue:** The README says to reset with `docker compose down -v`, and says `midpoint/new-env.sh --force` regenerates `.env` and the stack must then be reset (`docker/midpoint/new-env.sh:4-5`). Profiled services are not part of a plain `down`. With `idambox-backend`, `idambox-csrm` and `backend_data` running, plain `docker compose down -v`:

1. Leaves the three containers running, and the `iam_default` network stays in use, so the network removal fails.
2. Never removes the `iam_backend_data` volume.

Concrete failure: run `new-env.sh --force`, then `docker compose down -v`, then `docker compose --profile apps up -d`. `BACKEND_DB_PASSWORD` is now new, but the volume still holds the old one (the postgres image only reads it on first initialisation). The backend loops on `password authentication failed`, and `depends_on` keeps the web container from starting.
**Fix:** Add to the new README section, and to the `.env.example` header comment: "If you started the `apps` profile, reset with `docker compose --profile apps down -v`." Keep the existing text for infrastructure-only use.

### WR-03: The backend image sends telemetry and update checks by default

**File:** `docker/idambox-backend/Dockerfile:32` (runtime stage env); `docker/docker-compose.yaml:166-186`
**Issue:** `NEXT_TELEMETRY_DISABLED=1` is set for the web image, but nothing disables Strapi's. In `@strapi/core` `services/metrics/index.js:19-20`, telemetry is off only when `STRAPI_TELEMETRY_DISABLED` is truthy, `packageJsonStrapi.telemetryDisabled` is set, or the uuid is missing. `apps/backend/package.json` carries a `strapi.uuid`, so the production image posts usage events to Strapi's analytics service. The admin panel's NPS and promotion flags (`apps/backend/config/admin.ts:20-24`, default `true`) also contact the vendor. For an identity and risk product, a demo or customer image should not call out by default, and the inconsistency with the web image shows it was an oversight.
**Fix:** In the runtime stage of `docker/idambox-backend/Dockerfile`:

```dockerfile
ENV NODE_ENV=production \
    STRAPI_TELEMETRY_DISABLED=true \
    FLAG_NPS=false \
    FLAG_PROMOTE_EE=false
```

### WR-04: `.dockerignore` leaves local runtime state in the build context

**File:** `.dockerignore:9-11`
**Issue:** The file's own header says it keeps "secrets, dependencies and build output" out, but several kinds of local state still get in:

- `*.sqlite` and `*.sqlite3` have no `**/` prefix. `.dockerignore` patterns are matched from the context root, not like `.gitignore`, so these only match files in the repository root. Nested copies such as `apps/backend/*.sqlite3` are sent.
- `apps/backend/public/uploads/*` (developer-uploaded media, git-ignored at `apps/backend/.gitignore`) is not excluded.
- `apps/backend/.strapi` (the stale dev admin build cache) and `apps/backend/.strapi-updater.json` are not excluded.
- `*.db`, `.npmrc`, `*.pem` and `*.key` are not listed.

`COPY . .` in the `prune` stage takes all of it into the build. The final backend image is saved only by the downstream `pnpm deploy` honouring `apps/backend/.gitignore`, which the Dockerfile comment (line 21) shows is real but is a second line of defence nobody tests. The test at `docker/tests/images.test.mjs:66` asserts only five entries.
**Fix:**

```
**/*.sqlite
**/*.sqlite3
**/*.db
**/.strapi
**/.strapi-updater.json
apps/backend/public/uploads/*
!apps/backend/public/uploads/.gitkeep
**/.npmrc
**/*.pem
**/*.key
```

Add `**/.tmp`, `apps/backend/public/uploads/*` and `**/.strapi` to the entries asserted in the test.

### WR-05: The guardrail test hard-codes the service list, and the README's add-an-application step does not mention it

**File:** `docker/tests/images.test.mjs:16,20,26`; `docker/README.md:140`
**Issue:** `appServices` is a literal array. Every guard that matters (profile `apps`, no `:?`, flags off in the backend and web blocks) is applied only to those three names. README step 4 says "Add the new image to the loop in `tests/images.test.mjs`". That is the Dockerfile loop at line 48, not `appServices`, and it names no other edit. Concrete failure: following the README for `idambox-lms`, the new service is added without `profiles: ["apps"]`. Plain `docker compose up -d` now builds and starts it, and `${LMS_...:?}` would stop every developer's infrastructure. The test passes, because `idambox-lms` is not in the list. The test's second title, "every service in the compose file today keeps working", also claims more than it checks (only the three new services).
**Fix:** Derive the application services from the compose file: any service with a `build:` whose `dockerfile:` is under `docker/idambox-`, plus `backend_data`. For example, parse top-level keys and select those whose block matches `/dockerfile: docker\/idambox-/`. Keep a separate explicit assertion that the three known names are among them. Change README step 4 to "the test finds the new service itself; run it".

### WR-06: The new test is not run by CI or by any package script

**File:** `docker/tests/images.test.mjs:1-2`; `.github/workflows/ci.yml`; root `package.json`
**Issue:** `docker/` is not a workspace, so `turbo run test` skips it. `.github/workflows/ci.yml` has no step that runs `node --test`. The only trigger is a person following the README. A change that moves `USER node`, drops `profiles`, or flips a Keycloak default merges with green CI. A test that can never run on a pull request does not protect the guardrails.
**Fix:** Add a CI job step (no Docker needed):

```yaml
      - run: node --test docker/tests/images.test.mjs
```

in the `static` job after the setup step, or add a root script `"test:docker": "node --test docker/tests/images.test.mjs"` and call it from CI.

## Info

### IN-01: `USER node` and `NODE_ENV=production` are asserted anywhere in the file, not in the final stage

**File:** `docker/tests/images.test.mjs:54-55`
**Issue:** `/^USER node$/m` and `/^ENV NODE_ENV=production$/m` pass if the line is in the `build` stage and missing from the runtime stage. The images are correct today (`docker/idambox-backend/Dockerfile:32,35`, `docker/idambox-csrm/Dockerfile:30,38`); the test would not catch a regression to root in the shipped image, or to the development bridge's `NODE_ENV` gate.
**Fix:** Take the text after the last `^FROM ` and assert both lines in that segment only:

```js
const finalStage = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '));
assert.match(finalStage, /^USER node$/m);
assert.match(finalStage, /^ENV NODE_ENV=production$/m);
```

### IN-02: The hard-coded `IDAMBOX_MAIL_PROVIDER: stub` reports simulated delivery as success

**File:** `docker/docker-compose.yaml:184`
**Issue:** `apps/backend/src/platform/mailer/service.ts:6` makes the stub transport return `{ ok: true }` for every send. In a `NODE_ENV=production` image, password-setup and notification mail is reported delivered and never leaves. Leaving it unset would give an explicit `MAIL_NOT_CONFIGURED` (`config.ts:11-17`). The literal also cannot be overridden from `docker/.env`, unlike the sibling flags. Not a defect if intended for the demo, but nothing in the README says mail is simulated.
**Fix:** `IDAMBOX_MAIL_PROVIDER: ${IDAMBOX_MAIL_PROVIDER:-stub}` and one sentence in the README, or point it at the `mailpit` service in Phase 2.

### IN-03: `docker compose --profile apps up -d --build` starts the whole infrastructure stack too

**File:** `docker/README.md:119`
**Issue:** The `apps` profile adds services to the default set; it does not select them. The command starts Keycloak, ClamAV, midPoint (init, server, data) and Mailpit as well as the apps, and fails if `docker/.env` lacks `MIDPOINT_*` and `KC_*` values (the `:?` checks on those services). A reader wanting only the application images will not expect that.
**Fix:** State it, and give the narrow form: `docker compose --profile apps up -d --build idambox-csrm` (starts the backend and database it depends on).

### IN-04: README commands do not say where to run them, and an existing `.env` has no way to get the new values

**File:** `docker/README.md:116,119-127`
**Issue:** The `docker build ... .` lines need the repository root as the working directory (`-f docker/idambox-backend/Dockerfile` and context `.`). The compose command above them is run from `docker/` elsewhere in this README. Run from `docker/`, the build fails with a missing Dockerfile. Separately, line 116 tells people with an older `.env` to add the values, but `new-env.sh` leaves an existing `.env` alone (`new-env.sh:12-15`), and copying `change-me` gives guessable `APP_KEYS`, salts and database password. `IDAMBOX_SEED_CORE` and `IDAMBOX_SEED_CSRM` (line 129) are also absent from `.env.example`.
**Fix:** Label the build block "from the repository root". Give a one-line generator for the new keys, for example `printf 'APP_KEYS=%s\n' "$(openssl rand -base64 24)"` per key, or a `new-env.sh --append-missing` option. Add `IDAMBOX_SEED_CORE=false` and `IDAMBOX_SEED_CSRM=false` to `.env.example`.

### IN-05: The turbo version is pinned twice

**File:** `docker/idambox-backend/Dockerfile:15,23`, `docker/idambox-csrm/Dockerfile:15`
**Issue:** `pnpm dlx turbo@2.11.3 prune` repeats the version in root `package.json` (`"turbo": "2.11.3"`), and the backend also runs `pnpm turbo run build` from the workspace. A Renovate or manual bump of the root pin leaves the `prune` step on the old version, whose lockfile pruning can differ.
**Fix:** Pass the version in through a build argument and have the test compare it to the root `package.json` pin, or read the pin in the test and assert both Dockerfiles contain it.

---

_Reviewed: 2026-11-02_
_Depth: deep_
