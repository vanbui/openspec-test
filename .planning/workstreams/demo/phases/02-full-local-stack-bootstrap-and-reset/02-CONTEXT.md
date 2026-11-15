# Phase 2 context: Full local stack, bootstrap and reset

Workstream `demo`. Requirements: STACK-01, STACK-02, STACK-03, STACK-05, BOOT-01, BOOT-02, BOOT-03, BOOT-04, BOOT-05, EXT-03.

## Findings

- The production image cannot reach any of today's identity seeds. `seedIamData` needs `NODE_ENV=development`, and the workflow fixtures need the development identity. `seedCoreData` and `seedCsrmData` do run in production behind `IDAMBOX_SEED_CORE` and `IDAMBOX_SEED_CSRM`, and they create the Role catalogue, Jane, Bob and the Requestor's sample system and asset.
- With `IDAMBOX_KEYCLOAK_PROVISIONING=true`, an IdamBox User write finds the Keycloak account by email and adopts it, writing back `externalSubject`. A person created in Keycloak first keeps their password and has no required action.
- `scim:token` works in production as long as `--write-dev-env` is not used. It boots without seeds or workers (`markAdministrationBoot`), and with no action it issues or rotates as needed.
- `docker/midpoint/render.sh` knows only `@@MIDPOINT_SCIM_TOKEN@@`, and `110-resource-idambox-scim.xml` hard-codes `host.docker.internal`.
- `reload.sh`, `hr-publish.sh` and the journey address the container by the fixed name `midpoint`.
- Strapi fetches the JWKS from `KEYCLOAK_ISSUER`, and the web discovers the provider from `AUTH_KEYCLOAK_ISSUER`. Both must reach the browser's issuer, over https, from inside their containers.
- `KEYCLOAK_BASE_URL` has no https rule, so the admin API can stay on the internal network.
- Outside development, attachments need `IDAMBOX_PRIVATE_STORAGE` and `CSRM_ATTACHMENT_SCANNER`, and AI generation is refused until `CSRM_AI_DATA_CLASSIFICATION_CEILING` is set.
- This host's Docker Desktop has 15.5 GiB and 12 CPUs, so the raised memory limit in the roadmap note is already in place. The C: drive has about 20 GB free.

## Decisions

- **D-01 The local stack serves https.** Supersedes "plain HTTP" in the brief's `local` overlay, the option Phase 1's handoff left open. Caddy, the proxy the demo uses, fronts every service on `127.0.0.1:443` with its internal CA. No guard is weakened, and `local` differs from `demo` only in where its certificate comes from.
- **D-02 One domain variable.** Hosts are `csrm`, `auth`, `api`, `midpoint` and `mail` under `IDAMBOX_DOMAIN`, which is `idambox.localhost` locally. Browsers resolve `*.localhost` to loopback by themselves, so no hosts-file change is needed. Inside the Compose network, the same names are aliases of the proxy, so there is one issuer for the browser and the servers.
- **D-03 Trust.** A one-shot service copies only the root certificate, never the key, from the proxy into a volume that the Node containers read through `NODE_EXTRA_CA_CERTS`. Presenters trust the exported root once. The steps are documented; the scripts do not touch the operating system's trust store.
- **D-04 Keycloak production mode locally.** The overlay runs `start`, as Phase 5 will, with an explicit hostname and proxy headers. It keeps Keycloak's file database, since the data is disposable and another PostgreSQL costs memory. Recorded for review in Phase 5.
- **D-05 Rendered realm.** The realm is rendered from `docker/keycloak/import/idambox-realm.json` plus `docker/showcase/personas.json` into a git-ignored directory. Secrets and redirect URIs are replaced, and the LMS client is dropped until `idambox-lms` joins the stack. Rendering stops if a `*-local-secret` value or an `http://` URI remains. Phase 5 reuses it for EDGE-05.
- **D-06 Persona linkage.** Demo personas exist in the rendered realm first. The server's seeds and a new administration command write the IdamBox Users, and provisioning adopts each account by email. No code path writes `externalSubject` directly.
- **D-07 One small backend addition.** `demo:bootstrap`, a command beside `scim:token`, registers the Identity Source `midPoint (demo)`, creates the personas the seeds do not, and checks that every persona is linked. It refuses to run unless `IDAMBOX_STACK` is `local` or `demo`, and it never runs in development. No content type, route or grant changes, so no contract-gap record is due.
- **D-08 Separate project.** The showcase runs as Compose project `idambox-showcase`, so its volumes never touch the `iam` project's development data. Container names stay fixed so `reload.sh` and `hr-publish.sh` work unchanged. The showcase and the development infrastructure therefore cannot run at once, and `up` says so.
- **D-09 Flags stay off in committed files.** The overlay reads the Keycloak flags through the base file's `${…:-false}` defaults. Only the git-ignored `docker/.env.showcase` written by `secrets` turns them on.
- **D-10 Second render placeholder.** `render.sh` gains `@@IDAMBOX_SCIM_URL@@`, defaulting to today's `host.docker.internal` URL, so development and the journey are unchanged. The overlay sets it to `http://idambox-backend:1337/scim/v2` and drops the `extra_hosts` entry.
- **D-11 Node for the scripts.** `docker/showcase/showcase.mjs` works the same on Windows, macOS and Linux, with no dependency. Its pure logic lives in `lib.mjs` and is tested with `node --test`. Phase 5 installs Node on the instance through user-data.
- **D-12 Reset guard.** Reset needs all of: project `idambox-showcase`, `IDAMBOX_STACK` of `local` or `demo` with the domain that stack must have, no `DOCKER_HOST`, a local Docker context, and containers carrying the `io.idambox.stack` label that agrees with the env file. `local` runs now. `demo` passes the guard but stops until Phase 5 adds clearing S3.
- **D-13 What reset deletes.** Keycloak, midPoint and backend data, and attachments. It keeps `clamav-db`, because signatures are not data, and the proxy's data, so a trusted root stays valid.
- **D-14 Local attachments.** `IDAMBOX_PRIVATE_STORAGE=local` on a named volume, scanned by the `clamav` service. S3 stays in Phase 5.
- **D-15 AI.** No provider setting is required, so the backend's `deterministic` default applies. The overlay sets the ceiling to `Internal`, as the demo does. A presenter who supplies a key sets the existing `CSRM_AI_*` values in `docker/.env.showcase`, which the overlay passes through.
- **D-16 HR data.** `midpoint_init` already seeds `reference.csv`. Bootstrap applies the objects, runs HR reconciliation once and waits for a sourced user over SCIM, proving STACK-03 from inside the `midpoint` container.

## Handoff to Phase 5

- Strapi's `/admin` behind the proxy: checked for page load only. A login may need Strapi's proxy setting. The console gate belongs to Phase 5, so sort this out there.
- `apps/backend/README.md` asks for clamd limits above 25 MiB and `AlertExceedsMax yes`. The stock `clamav` configuration does not set them. Phase 5 (INFRA-03) must.
