# IdamBox

IdamBox is BProton's platform for identity, compliance, automation, cyber security and cryptography. This private pnpm/Turborepo monorepo holds the IdamBox applications, the one Strapi backend they all share, and the identity platform and deployment tooling around them.

## Applications

| Application | Location | Status | README |
|---|---|---|---|
| IdamBox Cyber Risk Manager (CSRM) | `apps/csrm` (Next.js App Router) | In development | [README.CSRM.md](README.CSRM.md) |
| IdamBox LMS | `apps/lms` (Next.js, planned) | Migration in progress | [README.LMS.md](README.LMS.md) |

New applications get their own folder under `apps/`, their own `README.<APP>.md` at the repository root, and their own GSD workstream.

## Stack

| Layer | Location | Role |
|---|---|---|
| Shared backend | `apps/backend` | Strapi API for every application. Owns persistence, workflow transitions and authorisation: IdamBox Role → Function → FunctionAPI grants and record-level access. See [Backend README](apps/backend/README.md). |
| Authentication | `docker/keycloak` | Keycloak signs people in over OIDC. It does not hold authorisation roles. |
| Identity provisioning | `docker/midpoint` | midPoint provisions IdamBox Users from a customer's Identity Source into Strapi over SCIM 2.0 ([ADR 0005](docs/adr/0005-midpoint-identity-engine-and-strapi-scim.md)). |
| Shared packages | `packages/` | `design-tokens`, `web-auth`, `strapi-client`, `eslint-config`, `typescript-config`, `math-markdown`, `online-test-grading`, `risk-table-view` and `performance-metrics`. |
| Local services | `docker/` | Keycloak, midPoint, ClamAV and Mailpit for local development. See [Local Docker services](docker/README.md). |
| Demo environment | `infra/demo`, `docker/` | Single-instance Compose deployment on AWS, managed with Terraform ([ADR 0011](docs/adr/0011-single-instance-compose-for-demo-environment.md)). See [Demo environment](infra/demo/README.md). |

Navigation visibility in any application is not security: Strapi enforces every grant on the server.

## Installation

Use Node.js `>=24.19.0 <25` and pnpm `11.24.0`. From the repository root:

```bash
pnpm install
cp apps/backend/.env.example apps/backend/.env
```

Each application has its own environment file as well; see its README. Keep real credentials in ignored environment files or a deployment secret store.

## Development commands

| Root command | Purpose |
|---|---|
| `pnpm dev` | Start workspace development servers |
| `pnpm build` | Build workspace applications |
| `pnpm lint` | Run workspace lint tasks |
| `pnpm typecheck` | Check types and the generated API contract |
| `pnpm test` | Run workspace tests through Turbo |
| `pnpm test:e2e` | Run browser tests |

The backend test suite (`pnpm --dir apps/backend test`) is part of every application's gate, because a backend change reaches every application. See [Development](docs/guides/development.md) and [Testing](docs/guides/testing.md).

## Planning and contributing

- Engineering rules for people and coding agents are in [AGENTS.md](AGENTS.md).
- Work is planned in GSD workstreams, one per application plus the `iam` and `demo` platform workstreams, under `.planning/workstreams/`. The shared-backend rules are in `.planning/PROJECT.md`, "GSD Workstreams".
- Architecture decisions are recorded in [docs/adr/](docs/adr/). Domain terminology is listed in [CONTEXT-MAP.md](CONTEXT-MAP.md).
- Issues are tracked in GitHub Issues on `bproton-dev/csrm`.

## License

Proprietary. Copyright (c) 2025-2026 BProton Pty Ltd. All rights reserved. See [LICENSE](LICENSE).
