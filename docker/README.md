# IdamBox Local Docker Services

This directory holds the local-only identity platform for IdamBox development, compose project `iam`:

| Service | Image | Address | Purpose |
| --- | --- | --- | --- |
| `keycloak` | `quay.io/keycloak/keycloak:26.8.3` | `http://127.0.0.1:8080` | Sign-in (OIDC) for IdamBox products |
| `clamav` | `clamav/clamav:1.5.5` | `127.0.0.1:3310` | Attachment scanning |
| `midpoint_server` (container `midpoint`) | `idambox/midpoint:4.8.14-scim2-1.2.9`, built from `midpoint/Dockerfile` | `http://127.0.0.1:8081/midpoint` | Identity engine ([ADR 0005](../docs/adr/0005-midpoint-identity-engine-and-strapi-scim.md), [ADR 0006](../docs/adr/0006-midpoint-lts-and-community-scim2-connector.md)) |
| `midpoint_data` | `postgres:16.16-alpine` | internal only | midPoint repository and audit |
| `midpoint_init` | same image as `midpoint_server` | one-shot | Prepares midPoint's home, repository schema and connector, then exits |
| `mailpit` | `axllent/mailpit:v1.35.1` | `http://127.0.0.1:8025` (SMTP `mailpit:1025` inside the network) | Catches local email |
| `scim_stub` | `nginx:1.28.0-alpine` | internal only, profile `scim-spike` | Static SCIM discovery stub for the connector check |

The committed Keycloak realm passwords and client secrets listed below are intentionally easy local development values and must not be reused outside local development. Every other credential lives in the git-ignored `docker/.env`.

Product authorization remains in Strapi through `IdamBoxUser -> Role -> Function -> Application`, with FunctionApi records supplying operation-level grants; do not add authorization Roles, Functions, FunctionApi grants, or groups in Keycloak or midPoint.

## Quickstart

Run the commands in this README from this `docker/` directory: Compose reads `docker/.env` from here.

1. Create `docker/.env` once. The script copies `.env.example` and replaces each `change-me` with a fresh random value, printing no secret:

   ```bash
   midpoint/new-env.sh
   ```

   Or copy `.env.example` to `.env` and fill in the values yourself. midPoint's default password policy allows at most 14 characters for `MIDPOINT_ADMIN_PASSWORD` and requires uppercase, lowercase and numeric characters. Do not use the `change-me` placeholder: midPoint rejects it during initialization, leaving the administrator account uncreated even though the server reports healthy. `midpoint/tests/new-env.test.sh` checks the generator, including a CRLF copy of the example.

2. Start the stack. The first start builds the midPoint image, which clones and compiles the SCIM2 connector, so it needs network access to GitHub and the Maven repositories:

   ```bash
   docker compose up -d
   docker compose ps
   ```

   midPoint takes one to two minutes to report healthy. `midpoint_init` shows `Exited (0)` once it has done its work.

3. Open the consoles:
   - Keycloak admin: `http://localhost:8080/admin`, with `KC_BOOTSTRAP_ADMIN_USERNAME` / `KC_BOOTSTRAP_ADMIN_PASSWORD` from `.env` (the local default is admin/admin).
   - midPoint: `http://127.0.0.1:8081/midpoint`, user `administrator`, password `MIDPOINT_ADMIN_PASSWORD` from `.env`.
   - Mailpit inbox: `http://127.0.0.1:8025`.

Stop the stack and keep its data:

```bash
docker compose stop
```

Start it again with `docker compose up -d`; this also re-runs `midpoint_init`, which is safe to repeat. After changing `midpoint/Dockerfile` or `midpoint/init.sh`, run `docker compose up -d --build`. `midpoint/render.sh` is mounted from the checkout, beside the objects it renders, so it needs no rebuild.

## Reset

Remove every container and volume, then start clean:

```bash
docker compose --profile scim-spike down -v
docker compose up -d
```

`down -v` deletes the Keycloak data (the realm is re-imported from `keycloak/import` on the next start), midPoint's repository and home, and the ClamAV signature database (downloaded again on the next start). Changing a value in `.env` does not rotate a credential already stored in a volume: reset to apply it (`midpoint/new-env.sh --force` regenerates `.env`).

To reset only midPoint, remove its containers and volumes and start again:

```bash
docker compose rm -sf midpoint_server midpoint_init midpoint_data
docker volume rm iam_midpoint_data iam_midpoint_home
docker compose up -d
```

### Moving an existing `idp` stack to `iam`

The compose project was renamed from `idp` to `iam`, so Compose now uses `iam_keycloak_data`, `iam_midpoint_data`, `iam_midpoint_home` and network `iam_default`. `clamav-db` is explicitly named and is reused as is. Images are unchanged, so no rebuild is needed. A fresh checkout with no old volumes skips this subsection (check with `docker volume ls --filter name=idp_`).

Do this once, from this `docker/` directory, before the first `docker compose up` under the new name. If the `iam` stack was already started, first run `docker compose down` and `docker volume rm iam_keycloak_data iam_midpoint_data iam_midpoint_home` (not `down -v`, which also deletes `clamav-db`).

```bash
docker compose -p idp --profile scim-spike --profile iam-pg-gate down
docker compose up --no-start
for v in keycloak_data midpoint_data midpoint_home; do
  MSYS_NO_PATHCONV=1 docker run --rm -v "idp_$v:/from:ro" -v "iam_$v:/to" --entrypoint cp postgres:16-alpine -a /from/. /to/
done
docker compose up -d
```

The first command removes the old containers, which hold the fixed container names, and the `idp_default` network, and keeps every volume. `docker compose up --no-start` creates the Compose-labelled `iam_*` volumes and containers without starting anything. The source is mounted read-only, so the old volumes are not modified; `cp -a` preserves ownership; `postgres:16-alpine` is the stack's own image; `MSYS_NO_PATHCONV=1` stops Git Bash rewriting the container paths and is harmless elsewhere.

```powershell
docker compose -p idp --profile scim-spike --profile iam-pg-gate down
docker compose up --no-start
foreach ($v in 'keycloak_data', 'midpoint_data', 'midpoint_home') {
  docker run --rm -v "idp_${v}:/from:ro" -v "iam_${v}:/to" --entrypoint cp postgres:16-alpine -a /from/. /to/
}
docker compose up -d
```

Once Keycloak (realm, users) and midPoint (users, resources) look right, remove the old data:

```bash
docker volume rm idp_keycloak_data idp_midpoint_data idp_midpoint_home
```

Until then the old volumes stay intact as a fallback.

## Application images

`docker-compose.yaml` is also the base file for the production images of the deployables. They sit behind the `apps` profile, so `docker compose up -d` stays infrastructure-only for apps run on the host, and `pnpm dev` is untouched.

| Service | Image | Dockerfile | Address |
| --- | --- | --- | --- |
| `idambox-backend` | `idambox-backend:local` | `idambox-backend/Dockerfile` | `http://127.0.0.1:1337` |
| `idambox-csrm` | `idambox-csrm:local` | `idambox-csrm/Dockerfile` | `http://127.0.0.1:3000` |
| `idambox-lms` | `idambox-lms:local` | `idambox-lms/Dockerfile` | `http://127.0.0.1:3001` |
| `backend_data` | `postgres:16.16-alpine` | none | internal only |

Stop any host-run app on those ports first. A `docker/.env` created before this section needs the values under "The production application images" in `.env.example`, each a fresh random value such as `openssl rand -hex 16`. A missing one stops the container, not the infrastructure.

Naming the service starts it and what it depends on, not the rest of the infrastructure. Leave the name off to start everything:

```bash
docker compose --profile apps up -d --build idambox-csrm
```

Add `--profile apps` to a reset too, or `backend_data` keeps its volume and the old password:

```bash
docker compose --profile apps down -v
```

Each Dockerfile builds from the repository root, so run these from there. `amd64` is the only supported architecture:

```bash
docker build -f docker/idambox-backend/Dockerfile -t idambox-backend:local .
docker build -f docker/idambox-csrm/Dockerfile -t idambox-csrm:local .
docker build -f docker/idambox-lms/Dockerfile -t idambox-lms:local .
```

Set `IDAMBOX_SEED_CORE=true` and `IDAMBOX_SEED_CSRM=true` in `.env` for sample records, `IDAMBOX_SEED_LMS=true` for the LMS capability catalogue, reference data and the example classes and learners, and `IDAMBOX_SEED_CSRM_UAT=true` and `IDAMBOX_SEED_LMS_UAT=true` for the UAT sample data; under this file's production images the backend loads UAT data only with `IDAMBOX_STACK` `local` or `demo`. The LMS image is built with the `edbright` theme: the theme is compiled in, and the BProton theme's fonts live in `apps/csrm`, outside the image's pruned workspace. Nobody can sign in with this file alone: the Keycloak flags stay off and the development identity bridge is refused.

`node --test docker/tests/images.test.mjs` checks these guardrails without Docker.

### Adding an application

`idambox-lms` was added this way. For another `apps/<app>` with the package name `@idambox/<app>`, deployed as `idambox-<app>`:

1. Add the same opt-in standalone setting to its `next.config.ts`, as in `apps/csrm/next.config.ts`.
2. Copy `idambox-csrm/Dockerfile` to `idambox-<app>/Dockerfile`. Replace `@idambox/csrm` with the package name, `apps/csrm` with `apps/<app>`, `idambox-csrm` with `idambox-<app>`, `CSRM_NEXT_OUTPUT` with the application's setting, and port `3000` with its assigned port. An application with its own build directory copies from there, as `idambox-lms/Dockerfile` does.
3. Copy the `idambox-csrm` service in `docker-compose.yaml` the same way, keeping `profiles: ["apps"]`, and set its own environment. In `idambox-backend`, set the application's `IDAMBOX_APP_<APP>_ENABLED` to `"true"`.
4. Run `node --test docker/tests/images.test.mjs`, which finds the new service and image by itself, then `docker compose --profile apps up -d --build idambox-<app>`.

To put it in the local showcase and the Demo environment as well:

5. In `docker-compose.local.yaml`, add the service with its https `AUTH_URL`, secrets and the edge's root certificate, add `<app>.${IDAMBOX_DOMAIN:-}` to the edge's aliases, and add its Keycloak client to the backend's `KEYCLOAK_TOKEN_CLIENT_IDS` and `KEYCLOAK_TOKEN_CLIENT_APPLICATIONS`. In `docker-compose.demo.yaml`, give it the restart policy and its ECR image.
6. Add an `<app>.{$IDAMBOX_DOMAIN}` site to `showcase/Caddyfile` and `showcase/Caddyfile.demo`.
7. Add its secrets and its sign-in flag to `showcase/showcase.env.example`, and in `showcase/lib.mjs` add the flag to `SIGN_IN_FLAGS` and its Keycloak client to `WEB_CLIENTS`, so the rendered realm carries the client with the stack's redirect URIs.
8. For the Demo environment, add the repository to `infra/demo/ecr.tf` and `REPOSITORIES` in `infra/demo/lib.mjs`, and the hostname to `HOSTNAMES` there and to `infra/demo/outputs.tf`. `infra/demo/README.md`, "Adding LMS to a running Demo environment", has the operator's steps.

## Local showcase

The whole product on one machine: production builds, real Keycloak sign-in with Strapi verifying the token, and midPoint provisioning over SCIM. The development identity bridge is off. It runs as Compose project `idambox-showcase`, from `docker-compose.yaml` with `docker-compose.local.yaml` over it, so it never touches the `iam` project's data. `pnpm dev` is not affected.

Run these from the repository root, after `docker compose down` in `docker/` if the development infrastructure has run here: the two share container names, and `down` keeps its data. `bootstrap` runs `midpoint/reload.sh`, so `bash` must be on your `PATH`, as Git's or your system's. Give Docker at least 8 GB of memory and several GB of disk ("Memory" below).

```bash
node docker/showcase/showcase.mjs secrets
```

```bash
node docker/showcase/showcase.mjs bootstrap
```

```bash
node docker/showcase/showcase.mjs verify
```

| Command | What it does |
| --- | --- |
| `secrets` | Writes the git-ignored `docker/.env.showcase` from `showcase/showcase.env.example`, with fresh secrets and sign-in on. An existing file keeps every value it has and gains only the settings the example has added since, such as LMS's. `--force` replaces the whole file, and a forced file needs a `reset`. A file from before `STRAPI_ADMIN_PASSWORD` was added needs `secrets` once before the next `up`. |
| `up` | Renders the realm and starts every component. |
| `bootstrap` | Does what `up` does, then creates the first Strapi administrator (`strapi-admin@idambox.test`, password `STRAPI_ADMIN_PASSWORD` in `docker/.env.showcase`) if there is none, registers the Identity Source, links the Demo personas, loads the CSRM Risk Types, issues midPoint's SCIM token, applies midPoint's objects and loads the HR reference data. It is safe to repeat: a working SCIM token is kept, and existing people are left alone. |
| `verify` | Signs each Demo persona in to CSRM through a browser (from `apps/csrm`) and checks they see their part, then checks the same Keycloak session opens LMS. |
| `scenarios` | Runs the Showcase scenarios against this stack ("Showcase scenarios" below). |
| `reset` | Demo reset: deletes the Keycloak, midPoint and backend data and the attachments, then runs `bootstrap`. It takes about five minutes. |
| `status` | Shows the services and their memory. |
| `trust` | Exports the edge's root certificate. |
| `down` | Stops the stack and keeps its data. |

`pnpm showcase <command>` does the same. Each command refuses settings that do not make sense, and none prints a secret.

| Address | What |
| --- | --- |
| `https://csrm.idambox.localhost` | CSRM |
| `https://lms.idambox.localhost` | LMS |
| `https://auth.idambox.localhost` | Keycloak |
| `https://api.idambox.localhost` | Strapi |
| `https://midpoint.idambox.localhost` | midPoint |
| `https://mail.idambox.localhost` | Mailpit |

Browsers resolve `*.localhost` to this machine without a hosts-file change. Only the edge is published, on `127.0.0.1:443`. Strapi runs with `IDAMBOX_TRUST_PROXY=true` behind it, so Koa trusts the edge's `X-Forwarded-Proto` and the `/admin` sign-in cookie is marked secure.

The Demo environment is the same stack with `docker-compose.demo.yaml` laid over this one: Let's Encrypt certificates and a console gate at the edge (`showcase/Caddyfile.demo`), images from ECR, attachments in S3 and a real AI provider. The same `showcase.mjs` runs it on its instance; see `infra/demo/README.md`.

### A showcase from before LMS

A stack created before `idambox-lms` joined lacks LMS's settings, and its Keycloak has no `idambox-lms` client, because Keycloak imports the realm only into an empty database. Add the settings, then reset:

```bash
node docker/showcase/showcase.mjs secrets
```

```bash
node docker/showcase/showcase.mjs reset
```

### Signing in

The Demo personas are in `showcase/personas.json`: Jane Doe and Sam Reyes are Requestors, and Bob Doe is a Security Analyst. In LMS each of them is a Student, the birthright Role there, and none is enrolled in a class. One Keycloak session signs a person in to both applications. Their username is the part of their email before the `@`. They share the password `DEMO_PERSONA_PASSWORD` in `docker/.env.showcase`. Each has a fixed Keycloak id: Jane and Bob keep the local realm's ids, and a demo-only persona such as Sam takes one from `…5e21` up, clear of CSRM's fixture people (from `…5e01`) and LMS's (from `…5e11`), so one id never names two people (`apps/backend/tests/fixed-keycloak-ids.unit.test.ts` checks it).

The stack also loads the UAT sample data `pnpm dev` loads with `apps/backend/.env.example`: `IDAMBOX_SEED_CSRM_UAT` adds the CSRM workflow fixtures (Jane's and Bob's requests, questionnaires, assessments, analyst insights and risk register records, and Riley Chen, Maya Requestor and Sam Analyst), `IDAMBOX_SEED_LMS` the LMS example classes and people, and `IDAMBOX_SEED_LMS_UAT` the LMS UAT scenario in Class A. The backend loads UAT data under `NODE_ENV=production` only with `IDAMBOX_STACK` `local` or `demo`, and logs each seed as `idambox.seed: <seed>: loading …` or `… skipped (<reason>)` at start. The seeded sample people in `samplePeople` of `showcase/personas.json` (Riley Chen and `lms.student.one`, `lms.student.two`, `lms.tutor` and `lms.tutor.analyst`) sign in with `DEMO_PERSONA_PASSWORD` too, under the local realm's ids; `lms.tutor` marks the Class A essay. Each is in the rendered realm only while its seed is on. Maya Requestor and Sam Analyst have no Keycloak password, as under `pnpm dev`, where the development identity names them. A stack from before these settings gains them with `secrets`, and its Keycloak gains the sample people only with `reset`, because Keycloak imports the realm only into an empty database.

### Why https, and trusting the certificate

Production builds refuse a non-https `AUTH_URL` or Keycloak issuer, so the local stack serves https like the demo does, with a certificate from Caddy's internal CA. The servers trust that CA through a copy of its root certificate, and the name `auth.idambox.localhost` reaches the edge from inside the Compose network too, so the browser and the servers share one issuer.

Your browser warns until you trust the root, once per machine. Export it with `trust`, then:

```powershell
certutil -user -addstore Root docker\showcase\.generated\idambox-showcase-root.crt
```

```bash
sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain docker/showcase/.generated/idambox-showcase-root.crt
```

On Linux, import it in the browser's certificate settings. A Demo reset keeps the root, so it stays trusted. `docker compose down -v` on this project would replace it.

### Showcase scenarios

The five Showcase scenarios run in a real browser against the running stack, with real sign-in and real authorisation. They live in `apps/csrm/e2e/showcase/` and run under `apps/csrm/playwright.showcase.config.ts`, never in the ordinary end-to-end suite.

```bash
node docker/showcase/showcase.mjs scenarios
```

```bash
node docker/showcase/showcase.mjs scenarios --headed --grep Joiner
```

Every argument goes to Playwright, so `--headed` makes the run a live walkthrough and `--grep` picks scenarios. A headed run waits 250 ms between actions; set `SHOWCASE_SLOW_MO` to change that. The runner hands Playwright the persona password from `docker/.env.showcase` and never prints it. A trace records what was typed, passwords included, so none is kept unless `SHOWCASE_TRACE=1` is set. The target is the stack in that file: `SHOWCASE_TARGET` is `local` or `demo`, each a set of URLs under its domain.

| File | Scenario | What it shows |
| --- | --- | --- |
| `01-joiner-mover-leaver.spec.ts` | Joiner | HR adds a person, midPoint provisions the IdamBox User, Keycloak's set-password email arrives in Mailpit, and the person sets a password and signs in as a Requestor. |
| | Mover | HR moves them to another department, the IdamBox User follows, and their session carries on. |
| | Leaver | HR marks them terminated, the IdamBox User is deactivated, their open session is refused and Keycloak refuses a new sign-in. |
| `02-assessment.spec.ts` | Assessment | Bob registers an asset classified Internal, Jane requests an assessment, Bob picks it up and releases the AI-generated questionnaire, Jane answers it, the AI drafts the assessment, release waits until Bob confirms every AI proposal, and Bob releases it for Jane to read. |
| `03-access-refused.spec.ts` | Access refused | Jane types the URL of Sam's draft request, the analyst queue and the admin area, and each is refused by the server. |

Each run creates its own data, so no reset is needed between runs: the Joiner is a new fictitious person in the HR snapshot, and the requests and asset carry the run's id in their names. A Demo reset clears them all.

What a browser cannot do, the scenarios ask of the stack's operator (`apps/csrm/e2e/showcase/lib/operator.ts`): publish the HR snapshot through `midpoint/hr-publish.sh`, run midPoint's HR live sync at once rather than within five minutes, and read the IdamBox User over SCIM from inside the `midpoint` container. Locally that is `docker exec`. Against the Demo environment the same actions run on its instance over SSM Run Command, in the `midpoint` container there, after checking its `io.idambox.stack` label is `demo`; run them with `node infra/demo/demo.mjs scenarios`, which also hands the browser the console gate's password for Mailpit (`infra/demo/README.md`).

Two things the scenarios report rather than simulate. The Assessment needs an asset at or below the AI's `Internal` classification ceiling, because CSRM refuses to send the seeded Restricted one to the AI, so Bob registers one in each run. A risk owner decision is not part of the merged CSRM workflow: Bob names each risk owner and treatment, and the run's report notes the decision as not covered.

### Demo reset and its guard

`reset` runs only when all of these hold: the project is `idambox-showcase`, `IDAMBOX_STACK` is `local` or `demo` with that stack's domain, `DOCKER_HOST` is unset, the Docker context is this machine's, and there is at least one container, and every container's `io.idambox.stack` label agrees. After `down`, run `up` before `reset`. On the Demo environment, reset also deletes the attachments under `csrm/attachments/` in its S3 bucket; their noncurrent versions expire 30 days later. The ClamAV signatures and the edge's root survive a reset.

### AI

The local stack uses the deterministic provider, with the classification ceiling at `Internal`. To try a real provider, set the `CSRM_AI_*` values from `apps/backend/.env.example` in `docker/.env.showcase`, then run `up` again.

### Memory

Measured on 2026-11-02 with `docker stats`, on a freshly reset stack with the HR reference data loaded, before `idambox-lms` joined the stack. On 2026-11-11 `idambox-lms` used 0.09 GiB with the three personas signed in, so the totals below hold to within that. The total stayed between 3.8 and 3.9 GiB while the three personas signed in.

| Service | Memory |
| --- | --- |
| `midpoint` | 1.40 GiB |
| `clamav` | 0.93 GiB |
| `keycloak` | 0.76 GiB |
| `idambox-backend` | 0.31 GiB |
| `idambox-csrm` | 0.13 GiB |
| `backend_data` and `midpoint_data` | 0.18 GiB |
| `edge` and `mailpit` | 0.04 GiB |
| **Total** | **3.8 GiB** |

This was a quiet stack, so leave room above it. midPoint's heap can grow to its 2 GiB limit (`MP_MEM_MAX`), and the JVM adds to that, so allow about 5 GiB for the containers. Give Docker at least 8 GB.

## midPoint

midPoint 4.8.14 LTS runs with its native PostgreSQL 16 repository. `midpoint_init` (`midpoint/init.sh`) runs before the server on every `up`:

1. creates `config.xml` in the home volume if it is absent;
2. checks the repository and audit tables with `psql`, creates whichever schema is absent (which also recovers a first run that stopped between the two), and stops with an error on a partial schema, a connection failure, or a failed midPoint repository check;
3. replaces the SCIM2 connector bundle in the home volume's `connid-connectors` with the one built into the image;
4. until it has once succeeded (marker `.idambox-objects-seeded` in the home volume), renders the numbered objects from `midpoint/objects/` into the home volume as post-initial objects, which midPoint imports in filename order when it starts; an object that cannot be rendered is skipped and must be applied later with reload;
5. seeds the reference HR CSV once into midPoint’s home at `var/hr/hr.csv`, only if absent; later changes are published with `midpoint/hr-publish.sh`;
6. installs the IdamBox schema extension into `var/schema`.

midPoint reaches Strapi on the host at `http://host.docker.internal:1337`. The local showcase sets `IDAMBOX_SCIM_URL` to reach it across the Compose network instead.

### Configuration as code and reload

midPoint configuration lives in numbered files in `midpoint/objects/` (`100-resource-hr-csv.xml`, `110-resource-idambox-scim.xml`, `140-object-template-hr-person.xml`, ...), each with a fixed `oid`. The folder is mounted read-only. midPoint renames loaded post-initial objects to `*.done` inside its home volume, never in the repository.

Post-initial objects load only once, when the repository is created. After editing an object, re-apply it to the running midPoint:

```bash
midpoint/reload.sh                                   # every numbered object, in order
midpoint/reload.sh 110-resource-idambox-scim.xml     # one object
```

```powershell
midpoint/reload.ps1
midpoint/reload.ps1 110-resource-idambox-scim.xml
```

Each object is `PUT` through midPoint's REST API (create, or overwrite by OID), so the change goes through midPoint's model and caches. Rendering and the REST call run inside the `midpoint` container, so the Identity Source token and administrator password never reach the host. An object that cannot be rendered is reported and never sent. Both scripts stop at the first failure with a non-zero exit code. `reload.ps1` works in PowerShell 7 and in Windows PowerShell 5.1. Forgetting to reload leaves midPoint on the old configuration. Reloading a task object replaces it, including its run state: afterwards the validity scan checks every HR person once and live sync starts from the CSV connector's last snapshot, so reload tasks only when their definition changed.

### Phase 4 operations

Issue or rotate the dev Identity Source token from the repository root. The command writes it directly into the ignored `docker/.env`:

```bash
pnpm --dir apps/backend scim:token "midPoint (dev)" rotate --write-dev-env
```

Then, from `docker/`, recreate both containers so they receive the new environment:

```bash
docker compose up -d --force-recreate midpoint_init midpoint_server
```

Once midPoint is healthy, apply the objects from the repository root:

```bash
docker/midpoint/reload.sh
```

On PowerShell, use `docker/midpoint/reload.ps1`. Changing `.env` alone does not update the running containers. The renderer refuses a missing or malformed token and unsupported placeholders. The initial setup skips an object that cannot be rendered, so reload after issuing the token is required.

The Phase 4 objects are:

| Prefix | Purpose | Schedule (UTC) |
| --- | --- | --- |
| `100` | HR CSV resource: the reference Identity Source, strong inbound identity attributes and activation; missing rows deactivate. | Read by HR tasks. |
| `110` (`resource-idambox-scim`) | IdamBox SCIM resource: provisions sourced users, repairs drift and opens manual-user correlation cases; delete is disabled. | Read by synchronization and reconciliation. |
| `140` | HR person template: preferred display name, then given/family names, then username. | Applied to HR Identities. |
| `150` | HR person archetype: assigns the IdamBox construction only to HR Identities. | Applied to HR Identities. |
| `300` | HR live sync: applies joiner, mover and leaver changes. | Every 5 minutes. |
| `310` | HR reconciliation: compares the complete snapshot and repairs drift. | Daily at 01:00 UTC. |
| `320` | IdamBox reconciliation: reads all visible IdamBox Users, repairs sourced-user drift and finds manual-user claim candidates. | Daily at 02:00 UTC. |
| `330` | Pending-operation refresh: refreshes pending provisioning operations where present. | Every 1 minute. |
| `340` | Validity scan: applies start/end date transitions even without CSV edits. | Every 5 minutes. |

All schedules use UTC. The separate `110-resource-scim-spike.xml` is the earlier discovery check, not the IdamBox provisioning resource. See [the HR reference guide](midpoint/hr/README.md) for the D19 columns, activation rules and snapshot publication.

The schema extension is `midpoint/schema/idambox-extension.xsd`. Reloading XML objects does not reload the schema: after editing it, rerun the init service to install it and restart the server with `docker compose up -d --force-recreate midpoint_init midpoint_server` from `docker/`.

To resolve a manual-user correlation case, open the midPoint console and go to **Cases / My work items**. Review the candidate and choose the existing **Identity** to claim the manual IdamBox User as a sourced user, or choose **none** if it does not belong to that Identity. Complete the work item to record the decision. A candidate match alone does not claim or change a manual user.

While Keycloak is down, Strapi rejects provisioning writes with HTTP 503 and `Retry-After: 30`. The connector reports this as a generic error and does not pass on `Retry-After`, so midPoint keeps no provisioning pending operation for that failure. The one-minute pending-operation refresh therefore does not recover these writes. Instead, the HR task's `retryLater` reaction puts a durable retry trigger on the person's HR row. midPoint's trigger scanner fires it after five minutes, then every fifteen minutes while retries are needed. The HR live sync, HR reconciliation and validity scan have this reaction. Nightly HR and IdamBox reconciliations repair anything missed. See [ADR 0006](../docs/adr/0006-midpoint-lts-and-community-scim2-connector.md) for the connector observations.

### SCIM2 connector

The Provision IAM SCIM2 connector `V1.2.9` is built from source in the first stage of `midpoint/Dockerfile` ([ADR 0006](../docs/adr/0006-midpoint-lts-and-community-scim2-connector.md)). The resolved dependency list is kept in the image at `/opt/midpoint/connector-bundle/runtime-classpath.txt`.

The connector check runs against a static discovery stub in the `scim-spike` profile:

```bash
docker compose --profile scim-spike up -d
midpoint/spike-test.sh
```

It prints `RESULT: GO` when midPoint lists exactly one SCIM2 connector 1.2.9, the spike resource passes its connection test, and the stub logged the connector's `GET /scim/v2/ResourceTypes`.

## Mailpit

Mailpit catches all mail sent to it. Services in the compose network send through SMTP at `mailpit:1025`; read the mail at `http://127.0.0.1:8025`. Keycloak's set-password email for new sourced users uses it from `iam` Phase 5.

## ClamAV

The compose file runs `clamav/clamav:1.5.5` as container `clamav`. Its scanner port is bound only to `127.0.0.1:3310`. The named Docker volume `clamav-db` stores the signature database at `/var/lib/clamav` and survives container recreation and `docker compose down` (but not `down -v`).

```bash
docker compose up -d clamav
docker compose logs -f clamav
```

Initial startup downloads signatures before the scanner is ready. The development stack keeps the image's own `clamd.conf`; the local showcase and the Demo environment mount `showcase/clamd.conf`, which sets the limits `apps/backend/README.md` asks for (`StreamMaxLength` and `MaxFileSize` 30M, `MaxScanSize` 256M, `AlertExceedsMax yes`). To re-import only the Keycloak realm while keeping signatures, remove only the Keycloak volume instead of running `down -v`.

The Compose project is `iam`, so the Keycloak and midPoint volumes are project-prefixed (`iam_*`). The ClamAV volume is explicitly named `clamav-db`, matching the standalone Docker command. To carry data over from an older stack, see [Moving an existing stack](#moving-an-existing-idp-stack-to-iam).

## Disposable backend PostgreSQL gate

The `iam_pg_gate` service is enabled only by the `iam-pg-gate` profile. Plain
`docker compose up` leaves it stopped. It uses PostgreSQL 16 on
`127.0.0.1:15432`, with disposable tmpfs data and no named volume. Set
`IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and `IAM_PG_GATE_DB` in your local
environment from the placeholders in `.env.example`.

From this directory, start only this service and wait for readiness:

```powershell
docker compose --profile iam-pg-gate up -d --wait iam_pg_gate
```

Stop and remove only the gate service (all its data is disposable):

```powershell
docker compose --profile iam-pg-gate stop iam_pg_gate
docker compose --profile iam-pg-gate rm -f iam_pg_gate
```

The standalone backend helper reads `IAM_PG_GATE_HOST=127.0.0.1`,
`IAM_PG_GATE_PORT=15432`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and
`IAM_PG_GATE_ADMIN_DB` (or `IAM_PG_GATE_DB`) from the invoking process environment.
Compose does not export `.env` variables into the invoking shell. The helper creates
and drops a unique `iam_gate_<random>` database for each run; the supplied user needs
database creation privileges. It rejects other endpoints, SQLite, database URL
overrides and midPoint repository names. Its timeout accepts 30–3600 seconds,
including a fifteen-second teardown reserve. Never use `midpoint_data` for this gate.

After compiling the test helpers, the orchestrator runs this from the repository root:

```powershell
pnpm --dir apps/backend exec node .tmp/tests-dist/tests/helpers/iam-postgres-gate.js --timeout-seconds 600
```

## Local-Only Credentials

| Purpose                        | Value                               |
| ------------------------------ | ----------------------------------- |
| Keycloak admin username        | `admin` (default in `.env.example`) |
| Keycloak admin password        | `admin` (default in `.env.example`) |
| Jane Doe username              | `jane.doe`                          |
| Jane Doe email                 | `jane.doe@idambox.com`              |
| Jane Doe password              | `jane`                              |
| Bob Doe username               | `bob.doe`                           |
| Bob Doe email                  | `bob.doe@idambox.com`               |
| Bob Doe password               | `bob`                               |
| Riley Chen username            | `riley.chen`                        |
| Riley Chen email               | `riley.chen@idambox.com`            |
| Riley Chen password            | `riley`                             |
| Morgan Lee username            | `morgan.lee`                        |
| Morgan Lee email               | `morgan.lee@idambox.com`            |
| Morgan Lee password            | `morgan`                            |
| Avery Quinn username           | `avery.quinn`                       |
| Avery Quinn email              | `avery.quinn@idambox.com`           |
| Avery Quinn password           | `avery`                             |
| CSRM OIDC client ID            | `idambox-csrm`                      |
| CSRM OIDC client secret        | `idambox-csrm-local-secret`         |
| Strapi admin API client ID     | `idambox-strapi-admin`              |
| Strapi admin API client secret | `idambox-strapi-admin-local-secret` |

## Realm Import

The import file is `keycloak/import/idambox-realm.json`. Docker Compose mounts it into `/opt/keycloak/data/import` and starts Keycloak with `start-dev --import-realm`.

| Setting                 | Value                                              |
| ----------------------- | -------------------------------------------------- |
| Realm                   | `idambox`                                          |
| Users                   | `jane.doe`, `bob.doe`, `riley.chen`, `morgan.lee`, `avery.quinn` |
| Emails                  | `jane.doe@idambox.com`, `bob.doe@idambox.com`, `riley.chen@idambox.com`, `morgan.lee@idambox.com`, `avery.quinn@idambox.com` |
| Required user actions   | None                                               |
| Client                  | `idambox-csrm`                                     |
| Client type             | Confidential OpenID Connect client                 |
| Callback URL            | `http://localhost:3000/api/auth/callback/keycloak` |
| Post-logout/home URL    | `http://localhost:3000`                            |
| Web origin              | `http://localhost:3000`                            |
| Strapi admin API client | `idambox-strapi-admin`                             |
| `idambox-csrm` scopes   | default scopes include `basic`, so the access token carries `sub` |
| `idambox-csrm` audience | an audience mapper adds `idambox-csrm` to the access token's `aud` |
| LMS client              | `idambox-lms`, confidential OpenID Connect, standard flow with S256 PKCE |
| LMS callback URL        | `http://localhost:3001/api/auth/callback/keycloak` |
| LMS post-logout/home URL | `http://localhost:3001` |
| LMS web origin          | `http://localhost:3001` |
| `idambox-lms` scopes     | default scopes include `basic`, so the access token carries `sub` |
| `idambox-lms` audience   | its own audience mapper adds `idambox-lms` to the access token's `aud` |
| Fixed user ids          | `jane.doe` `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e01`, `bob.doe` `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e02`, `riley.chen` `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e03`, `morgan.lee` `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e04`, `avery.quinn` `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e05` |

The scope, audience and fixed ids let Strapi verify the web's forwarded access token and map its `sub` to the seeded IdamBox User's `externalSubject` (`docs/adr/0004-strapi-verifies-keycloak-access-tokens.md`). The ids must stay in step with `apps/backend/src/keycloak/development-fixture-subjects.ts`.

The realm locks an account for a while after 10 failed sign-ins (one minute at first, 15 at most, never for good), and a password needs at least 12 characters and can't be the username or email. The fixtures' short passwords above are older than that rule, so the file holds their hashes: Keycloak checks the policy only when it is given a password. To change one, set it in a running Keycloak with the policy off, export the realm with `kc.sh export` and copy the user's `credentials`.

With provisioning on, a password set on an IdamBox User in Strapi must meet the same policy. Strapi itself accepts 6 characters, so a shorter one fails at Keycloak and the save rolls back.

From 26.8.2, Keycloak answers 401 to an admin API call unless the client has the `kc-admin-api` scope, so `idambox-strapi-admin` lists it. **A realm imported before 2026-12-16 lacks the scope, the lockout and the policy.** Import it again as described below, or provisioning stops.

Keycloak startup import skips a realm that already exists in the persisted `keycloak_data` Docker volume. Normal restarts keep admin changes. To apply changes from `keycloak/import/idambox-realm.json` as a clean import, run `docker compose down -v` from this directory before starting again.

## Strapi Provisioning Client

The realm import includes a local-only service-account client for Strapi user provisioning:

```env
KEYCLOAK_BASE_URL=http://localhost:8080
KEYCLOAK_REALM=idambox
KEYCLOAK_ADMIN_CLIENT_ID=idambox-strapi-admin
KEYCLOAK_ADMIN_CLIENT_SECRET=idambox-strapi-admin-local-secret
```

Strapi uses this dedicated client for Keycloak Admin API calls. Do not use the bootstrap `admin` / `admin` account for application provisioning. The client manages users in the existing `idambox` realm and does not add CSRM authorization roles or groups.

Provisioning is off unless Strapi runs with `IDAMBOX_KEYCLOAK_PROVISIONING=true`. For production setup, including a least-privilege service account with `manage-users` only, see `apps/backend/README.md` ("Keycloak user provisioning") and `docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md`.

For runtime provisioning verification, start Keycloak from this directory with `docker compose up -d`, run Strapi with `IDAMBOX_KEYCLOAK_PROVISIONING=true`, create or update an `IdamBox User`, and inspect the matching user in the `idambox` realm. If Keycloak has already imported the realm before client changes, run `docker compose down -v` and start it again so the checked-in realm JSON is re-imported.

## OIDC Values

| Setting              | Value                                                                   |
| -------------------- | ----------------------------------------------------------------------- |
| Admin console        | `http://localhost:8080/admin`                                           |
| Issuer               | `http://localhost:8080/realms/idambox`                                  |
| Discovery URL        | `http://localhost:8080/realms/idambox/.well-known/openid-configuration` |
| Client ID            | `idambox-csrm`                                                          |
| Client secret        | `idambox-csrm-local-secret`                                             |
| Callback URL         | `http://localhost:3000/api/auth/callback/keycloak`                      |
| Post-logout/home URL | `http://localhost:3000`                                                 |
| Web origin           | `http://localhost:3000`                                                 |

Example local environment values for a future app integration:

```env
KEYCLOAK_ISSUER=http://localhost:8080/realms/idambox
KEYCLOAK_CLIENT_ID=idambox-csrm
KEYCLOAK_CLIENT_SECRET=idambox-csrm-local-secret
AUTH_URL=http://localhost:3000
AUTH_KEYCLOAK_ID=idambox-csrm
AUTH_KEYCLOAK_SECRET=idambox-csrm-local-secret
AUTH_KEYCLOAK_ISSUER=http://localhost:8080/realms/idambox
```

The same realm includes `idambox-lms` beside `idambox-csrm`, with local-only secret `idambox-lms-local-secret`, following the existing `idambox-csrm-local-secret` convention. Neither committed value may be reused outside local development. Both clients use confidential standard flow, S256 PKCE, the `basic` default scope and their own audience mapper; implicit flow, direct access grants and service accounts are disabled.

LMS uses **3001**: CSRM is assigned 3000 (`apps/csrm/README.md` and the realm), and repository port assignments leave 3001 free, the next port under migration decision D-28. Its callback is `http://localhost:3001/api/auth/callback/keycloak`; its web origin and post-logout/home URL are `http://localhost:3001`. When the LMS web is available, use this origin for `AUTH_URL`, `idambox-lms` for `AUTH_KEYCLOAK_ID`, its local-only secret for `AUTH_KEYCLOAK_SECRET`, and the same realm issuer. This realm preparation does not start the LMS web or enable its backend routes.

For local backend verification of both clients, explicitly opt in in the ignored backend environment:

```env
IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=true
KEYCLOAK_ISSUER=http://localhost:8080/realms/idambox
KEYCLOAK_TOKEN_CLIENT_IDS=idambox-csrm,idambox-lms
KEYCLOAK_TOKEN_CLIENT_APPLICATIONS={"idambox-csrm":"csrm","idambox-lms":"lms"}
```

Committed environment examples keep verification off and the new settings commented out. A present list takes precedence, including an invalid empty list. Its entries must be trimmed, unique, nonempty ids of 1–255 characters from `[A-Za-z0-9._-]`; the JSON plain-object mapping must have exactly those keys and only `csrm`/`lms` string values (never `iam`). Several clients may map to one human application. A legacy `KEYCLOAK_TOKEN_CLIENT_ID` also present must belong to the list and produces a deprecation warning. With both new variables absent, the legacy id alone binds only to `csrm`; a mapping without a list fails. Invalid settings stop boot naming variables only; verification off reads none of these settings. Full validation and compatibility rules: [backend README](../apps/backend/README.md#keycloak-access-token-verification).

For both applications, forward only the caller's user access token in `Authorization: Bearer <token>`. Human routes select the `idambox-keycloak` strategy; no static API token is required. Strapi verifies the token, requires exactly one active `externalSubject` match and binds the verified `azp` to its configured application; it refuses an existing binding on another application's route. Verification on ignores the development identity header, whose guarded bridge remains bound to CSRM. For development without Keycloak, leave verification and web OIDC off and enable the development bridge in both applications; the backend requires `NODE_ENV=development`, `CSRM_ENVIRONMENT=development` and `CSRM_DEV_IDENTITY=true`. The web retains its development runtime guards and test-runtime attestation, without a static token. See the backend and CSRM READMEs for setup. Use the Realm Import instructions above for existing persisted volumes; ordinary restarts do not update an imported realm. This is static realm preparation; it does not establish live sign-in verification.

## Broker Boundary

Keycloak is the IdamBox OIDC provider. A later phase may configure it to broker authentication to customer identity providers such as Auth0, Ping Access Management, Okta, or Entra ID. The future CSRM app should continue to talk to the IdamBox Keycloak issuer and `idambox-csrm` client instead of binding directly to customer IdPs.

## Verification

Run the static project verifier from the repository root:

```powershell
yarn verify:keycloak-idp
yarn verify:keycloak-provisioning
```

When Docker is available, runtime verification is (after creating `docker/.env` as in the Quickstart):

```powershell
docker compose up -d
docker compose logs keycloak
curl -f http://localhost:8080/realms/idambox/.well-known/openid-configuration
docker compose down
```

If port `8080` is already in use, stop the conflicting local service or change the host port mapping in `docker-compose.yaml` for your local machine.

## SCIM request limits

Strapi validates these optional backend environment settings at startup. Explicit values
must be positive safe integers; malformed, empty, zero and negative values stop startup.

| Setting | Default | Window |
| --- | --- | --- |
| `IDAMBOX_SCIM_IP_LIMIT` | 1200 requests per client IP | 60 seconds |
| `IDAMBOX_SCIM_SOURCE_LIMIT` | 600 requests per verified Identity Source | 60 seconds |

Every `/scim/v2` request, including discovery and unknown routes, consumes the IP budget
before authentication, using `ctx.ip` under the existing trusted-proxy configuration.
Authenticated requests consume the source budget across all operations after source
activity is persisted. Live bucket capacity is 10,000 IPs and 1,000 sources. New keys
at capacity receive 429 without evicting active budgets. Expired windows free capacity;
`Retry-After` is the integer number of seconds until the relevant window resets.

These are per-process, single-instance limits with no persistent store. Before deploying
multiple Strapi instances, enforce the same aggregate limits at a shared ingress or store.
SCIM JSON bodies are limited to 1 MiB; existing CSRM JSON, form and upload limits retain
their current behavior. These settings do not enable provisioning or token verification.


## Phase 5 disposable identity journey

See the [journey operating contract](../.planning/workstreams/iam/phases/05-sign-in-and-end-to-end-journey/05-OPERATIONS.md)
and [offline regression gate](../.planning/workstreams/iam/phases/05-sign-in-and-end-to-end-journey/05-OFFLINE-GATE.md).
Repository-root `node docker/midpoint/e2e/journey.mjs --check` is inert.
`--probe-keycloak`, `--run` and `--verify-evidence` belong to the orchestrator's
live checkpoints; they require the private contract and exclusive disposable
`iam` ownership, including a fresh reset on every run. They must not target the
developer stack described above.

The local realm adds only Mailpit SMTP (`mailpit:1025`, fictitious sender);
existing clients, subjects, scopes and grants stay intact. Committed provisioning,
token-verification and web OIDC defaults remain false. The runner activates only
its isolated processes and disables the development identity bridge.

Use owner-only `IAM_JOURNEY_COMPOSE_ENV_FILE` for every journey compose call,
with `KC_BOOTSTRAP_ADMIN_USERNAME` / `KC_BOOTSTRAP_ADMIN_PASSWORD` and the
allowlisted midPoint keys documented in the operating contract. Do not export
the source token to developer `docker/.env`. The default evidence adapter stops
listeners and removes private run material **before** unfiltered regression
compilation; failures block publication. No live acceptance follows from these
instructions or an offline pass.
