# Security tasks

Static security review of the IdamBox monorepo: the backend, both web applications, the shared packages, containers, the cloud demo, CI and scripts. Dependency findings are in `docs/security/dependency-audit-platform-phase-02.md`.

Task format: `- [ ] **[CWE-ID]** **[SEVERITY]** **[Vulnerability Type]** description: what is wrong, how it is exploited, the fix.`, then one indented `path:start-end` per location. A finding whose reachability is not confirmed is rated one level lower.

Scan 1, 2026-12-16, commit `7ba5c5139`.

## Critical

## High

- [x] **[CWE-288]** **[HIGH]** **[Authentication Bypass Using an Alternate Path]** Anyone can register the first Strapi administrator on the Demo environment while none exists. The edge puts `/admin` behind basic auth, but skips it for any request whose `Authorization` header starts with `Bearer `, and does not check the token. Strapi's `POST /admin/register-admin` needs no authentication and creates a super admin when the database has none. No bootstrap, deploy or reset step creates one and the runbook does not mention it, so the window opens at the first start and after every reset. A caller who sends `Authorization: Bearer x` gets every record, the role grants and the Media Library. The edge rule was confirmed with the committed file in a local Caddy container; the missing token check on the route was read in `@strapi/admin` 5.51.0. Rated High, not Critical, because whether the running Demo already has an administrator was not checked. Fix: have bootstrap create the administrator from a generated secret before the edge starts, and refuse `/admin/register-admin` at the edge. Until then, register one straight after each start. Owner: `demo`. **Fixed in `1db0ee92b`.** The Demo needs a deploy before it applies there, so until then check that the running Demo has an administrator.
  `docker/showcase/Caddyfile.demo:27-38`
  `docker/showcase/showcase.mjs:150-213`
  `infra/demo/README.md:166-216`

## Medium

- [x] **[CWE-400]** **[MEDIUM]** **[Uncontrolled Resource Consumption]** A signed-out caller can fill the backend's temporary disk. `strapi::body` parses multipart bodies before any route, strategy or policy runs, and accepts 50 MiB per file and 250 MiB per request on every path, unknown paths included. Cleanup runs only when the request ends, so a few slow parallel uploads hold gigabytes. `apps/backend/README.md` relies on "Strapi is never reached by browsers" and R-08-04 covers only the web's limits, but the Demo edge publishes `api.` with no body limit. Fix: give multipart its large limit only on the routes that take files, refuse other multipart bodies before parsing, and set a body limit at both edges. Owner: `platform`, with `demo` for the edge. **Fixed in `073ffd236`, `8fb543326` and `384589310`, with edge limits in `1db0ee92b`.** A signed-out caller can still send a file-taking route up to that route's own limit (27 MiB at most outside two LMS administration routes; R-08-04).
  `apps/backend/config/middlewares.ts:29-38`
  `docker/showcase/Caddyfile.demo:55-58`
  `docker/showcase/Caddyfile:1-36`
- [x] **[CWE-307]** **[MEDIUM]** **[Improper Restriction of Excessive Authentication Attempts]** The committed Keycloak realm sets neither `bruteForceProtected` nor `passwordPolicy`, and both default to off. The showcase and Demo realm is rendered from it, so both lack them too. People choose their own password through the setup email, so a one-character password is accepted and can be guessed without a lockout. Demo personas have long random passwords, which limits the effect there. Fix: set brute-force protection and a password policy in the committed realm, with the local fixtures exempted at render or import time. Owner: `iam`. **Fixed in `f1978f830`.** A realm imported earlier needs a fresh import.
  `docker/keycloak/import/idambox-realm.json:1-10`
  `docker/showcase/lib.mjs:167-195`

## Low

- [x] **[CWE-400]** **[LOW]** **[Uncontrolled Resource Consumption]** On PostgreSQL the LMS public limiter locks its whole bucket table (`SHARE ROW EXCLUSIVE`) for every claim, refused ones included. Public reads, enrolment forms and exam requests from all callers therefore run their claims one at a time, and each waiting claim holds one of the 10 pooled database connections both applications share. A signed-out caller who floods a public read can delay learners sitting an exam, and can starve other requests of connections. Rated Low because the effect under load was not measured. Fix: replace the table lock with an atomic insert-or-increment on the unique bucket key, and refuse repeat offenders before opening a transaction. Owner: `lms`. **Fixed in `b5e5dd939`.**
  `apps/backend/src/lms/public/limiter.ts:69-104`
  `apps/backend/config/database.ts:53-53`
- [x] **[CWE-668]** **[LOW]** **[Exposure of Resource to Wrong Sphere]** The Demo edge publishes management paths that its own comments say it does not. `/scim/v2` on `api.` passes ungated, although the header says SCIM never comes this way; a caller still needs a source's bearer token, but can now try tokens or use a leaked one from the internet. On `auth.`, every `/realms/master` path is public, and `/admin/*` passes with any `Bearer` header, so the bootstrap administrator's sign-in is open to password guessing without the shared console password. Both were confirmed with the committed file in a local Caddy container. Fix: refuse `/scim` at the edge, and put `/realms/master` behind the gate or an address allowlist. Owner: `demo`. **Fixed in `1db0ee92b`.** The Demo needs a deploy before it applies there.
  `docker/showcase/Caddyfile.demo:1-7`
  `docker/showcase/Caddyfile.demo:27-38`
  `docker/showcase/Caddyfile.demo:50-58`
- [x] **[CWE-250]** **[LOW]** **[Execution with Unnecessary Privileges]** Every container on the Demo host can take the instance's cloud credentials. The metadata hop limit of 2, set so the backend can reach S3, applies to all containers, and the role can read every `/idambox/demo` parameter, secrets included, as well as the attachments bucket. Code execution in any one container, such as a web application, therefore yields all the Demo's secrets. Fix: block the metadata address for every container except the backend, and move the parameter reads to a role that only the deploy step uses. Owner: `demo`. **Fixed in `1db0ee92b`: only the backend reaches the metadata address.** The separate role for parameter reads was not added. The Demo needs a deploy before it applies there.
  `infra/demo/instance.tf:83-94`
  `infra/demo/instance.tf:171-177`
- [x] **[CWE-829]** **[LOW]** **[Inclusion of Functionality from Untrusted Control Sphere]** CI runs third-party actions by movable major tag, and no workflow sets `permissions`, so the job token keeps the repository's default rights. A moved tag would run foreign code with that token. `clamav/clamav:stable` and `postgres:16-alpine` also move, and no image is pinned by digest. The repository's default token rights were not checked. Fix: pin actions by commit and images by digest, and set `permissions: contents: read`. Owner: `platform`, with `demo` and `iam` for the images. **Fixed in `f1978f830`.**
  `.github/actions/setup/action.yml:7-10`
  `.github/workflows/ci.yml:40-41`
  `.github/workflows/ci-full.yml:102-176`
  `docker/docker-compose.yaml:23-50`
