# IdamBox Demo Environment

## What This Is

The `demo` workstream gives the IdamBox product suite one DevOps setup that runs the whole stack as a local showcase and as a live Demo environment on AWS, for guided demos and invited prospects. It covers idambox-backend, the `idambox-*` applications, Keycloak, midPoint and the supporting components.

`demo` is a platform workstream with no `apps/` folder: it plans container images, Compose, Terraform and CI/CD, under the shared-backend rules in `.planning/PROJECT.md`.

## Core Value

A presenter can bring up a known-good IdamBox, locally or on AWS, and walk through the same Showcase scenarios with real sign-in and real authorisation.

## Current Milestone: v1.0 Demo Environment

**Goal:** One Compose definition runs the full stack locally and on AWS, and the five Showcase scenarios pass against both.

Decisions and starting point: `.planning/workstreams/demo/DEMO-ENVIRONMENT-BRIEF.md`. Hosting trade-offs: `docs/adr/0011-single-instance-compose-for-demo-environment.md`.

## Requirements

### Validated

- IMG-01, IMG-02, IMG-03 (`amd64`), IMG-04, STACK-04: Phase 1
- STACK-01, STACK-02, STACK-03, STACK-05, BOOT-01 to BOOT-05, EXT-03: Phase 2
- SCEN-01 to SCEN-06: Phase 3 (local target)
- INFRA-02, COST-01 to COST-04, EDGE-06: Phase 4. INFRA-01's foundation also landed in Phase 4; it is complete when Phase 6 adds GitHub OIDC to the same stack
- INFRA-03, INFRA-04, EDGE-01 to EDGE-05, EXT-01, EXT-02: Phase 5

### Active

See `.planning/workstreams/demo/REQUIREMENTS.md`.

### Out of Scope

- Production deployment: ADR 0011 rules this pattern out for production.
- High availability and backups: the data is synthetic, and recovery is a Demo reset.
- Open self-service access: it would need abuse controls and more capacity.
- Real customer or prospect data: it would reopen ADR 0011.
- Renaming folders and packages to `idambox-*`: the prefix applies to deployables only.

## Constraints

- **Cost**: about US$55–60 a month at 50 hours a week (estimate), with a nightly stop and a US$100 budget alert.
- **Platform**: AWS account `622632429688`, ap-southeast-2, in a new VPC that shares nothing with `vpc-5659543f`.
- **Shared code**: changes outside deployment files stay small, so the `csrm`, `iam` and `lms` work is not disrupted. `pnpm dev` keeps working unchanged.
- **Security**: production builds with Keycloak sign-in only, never the development identity bridge, and no committed local secrets in the demo.
- **Order**: everything is proven locally before any AWS spend.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| One EC2 instance with Compose | Cheapest option, and it matches local (ADR 0011) | Running since Phase 5 on `t3.large`: 4.2 GiB used of 7.8 GiB during the scenarios, no swap |
| Manual A records at Squarespace, no Route 53 | The Elastic IP is stable, so it is a one-time step | Done in Phase 4 |
| Caddy for TLS and the console gate | Avoids a load balancer | Locally, Caddy serves https under `idambox.localhost` with its own root (Phase 2). In the Demo environment it serves Let's Encrypt certificates and the console gate, which also covers Keycloak's `/admin` (Phase 5) |
| https and Keycloak production mode locally as well | Production builds refuse a plain-http sign-in, and the demo then reuses the same overlay | Decided in Phase 2 (`02-CONTEXT.md`) |
| Manual deployment of a chosen SHA | A presenter's demo must not change underneath them | — Pending |
| No milestone-wide research | Decisions are made, and each phase researches its own unknowns | — Pending |
| Showcase operator actions behind one seam | A browser cannot publish HR data or run midPoint tasks; locally `docker exec`, the demo's arrives in Phase 5 | Decided in Phase 3 (`03-CONTEXT.md`) |
| `amd64` only, no `arm64` images | Developer laptops, published images, the demo instance and CI are all `amd64`, and an emulated one-off build would go stale | Decided 2026-11-02 by the operator |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-11-04 after Phase 5*
