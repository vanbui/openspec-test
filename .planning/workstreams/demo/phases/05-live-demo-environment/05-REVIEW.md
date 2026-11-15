# Phase 5 code review: Live Demo environment

Scope: `6e579de6..HEAD` on `demo`: `infra/demo/` (Terraform, `demo.mjs`, `instance.mjs`, `lib.mjs`, tests), `docker/docker-compose.demo.yaml`, `docker/docker-compose.local.yaml`, `docker/showcase/` (`Caddyfile.demo`, `clamd.conf`, `lib.mjs`, `showcase.mjs`), `apps/backend/config/server.ts`, `apps/csrm/e2e/showcase/lib/`. Reviewed for correctness, security and fit with the backend's storage and scanning guidance.

## Critical

- **CR-01 The console gate broke the admin consoles after sign-in. Fixed (`18020d7a`).** Strapi's admin panel sends its own `Authorization: Bearer` header on every API call under `/admin`. A browser never adds cached basic credentials to a request that already carries `Authorization`, so with basic auth over all of `/admin`, every call after sign-in would have been refused with 401. Under `/admin`, a request carrying a Bearer token now passes to the console, which checks the token; everything else there, the sign-in page included, needs the gate. Probed on a throwaway Caddy with the demo Caddyfile: no credentials or a wrong password gives 401, the right password and an admin Bearer call reach the upstream, and a Bearer header does not open `mail.`.

## Warnings

- **WR-01 Run Command has no `HOME`. Fixed (`18020d7a`).** The SSM agent runs scripts with a bare environment, and `docker login` keeps its credentials under `$HOME/.docker`. Both instance scripts export `HOME=/root`.
- **WR-02 The stack would not come back after the nightly stop. Fixed (`beb16557`, before commit).** No service had a restart policy, so after 7pm and a morning `start` the instance would run with every container stopped. The demo overlay gives the long-running services `restart: unless-stopped`; the one-shots stay without one. INFRA-04 depends on it.
- **WR-03 The gate's credentials reached the consoles. Fixed (`18020d7a`).** An upstream that understands Basic auth (midPoint's REST API does) could read the gate's user and password as a login attempt, and every upstream would log a header holding them. The gate's `Authorization` header is removed before a request is proxied to midPoint, Mailpit or an admin console.
- **WR-04 `destroy` would stop at non-empty repositories. Fixed (before commit).** `force_delete = true` on the ECR repositories, as `force_destroy` is on the buckets: the images and files are synthetic.

## Info (accepted)

- **IN-01 Keycloak's admin console was public.** The brief lists midPoint, Mailpit and Strapi's `/admin` for the gate. Keycloak's `/admin` is now behind it too, because it fails closed and nothing but a person uses it: Strapi reaches Keycloak's admin API at `keycloak:8080` on the Compose network (D-05).
- **IN-02 Every container can reach the instance role.** Hop limit 2 is needed for the backend's S3 credentials (D-08). The role reaches this demo's three repositories, its two buckets' prefixes, its key and `/idambox/demo/*`, which the containers already receive in their environment. It cannot write images or parameters, or read or delete object versions.
- **IN-03 One addition to the README's least privilege.** `s3:ListBucket`, limited to the `csrm/attachments/` prefix and the account, so the Demo reset can clear the attachments from the instance (D-07). Deletes leave noncurrent versions for the lifecycle rule's 30 days.
- **IN-04 A Bearer header passes the gate under `/admin`.** Any value reaches Strapi or Keycloak, which refuse a token they did not issue. The gate's purpose, keeping strangers away from the sign-in pages, holds; the consoles' own authentication is unchanged.
- **IN-05 Node on the instance is AL2023's `nodejs` package.** The scripts need nothing newer than Node 18. It is installed by the first deployment, because changing `user_data` would stop and start the instance without running it again.
- **IN-06 ECR's login token is kept in `/root/.docker/config.json` for its 12 hours.** It is root's, on an instance reached only through Session Manager.
- **IN-07 The rendered realm, which holds the clients' secrets and the personas' password, is written under the release, in `docker/showcase/.generated/` (0700) inside `/opt/idambox` (0750, root).** It is the same file the local showcase writes.
- **IN-08 No secret is on a command line.** `demo.mjs` writes parameters and Run Command parameters through owner-only temporary files; the AI key arrives on standard input; the console gate's password is hashed by `caddy hash-password` from standard input; `instance.mjs` hands the ECR password to `docker login --password-stdin`. The HR snapshot travels in Run Command's parameters: it is synthetic.
