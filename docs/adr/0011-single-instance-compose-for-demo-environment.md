# ADR 0011: Single-instance Docker Compose for the Demo environment

- **Status:** Accepted (2026-11-02, operator vanbui)
- **Date:** 2026-11-02
- **Brief:** `.planning/workstreams/demo/DEMO-ENVIRONMENT-BRIEF.md`

## Context

IdamBox needs a live Demo environment for guided demos and invited prospects, and a local stack that runs the same Showcase scenarios. It holds synthetic data only. The stack is idambox-backend, the IdamBox applications, Keycloak, midPoint with its own PostgreSQL, ClamAV, Mailpit and a PostgreSQL for the backend. It is used occasionally, so most of the month it should cost next to nothing. Our workloads already run on AWS in ap-southeast-2.

## Decision

Run the Demo environment on one EC2 instance of about 16 GB (such as `t3.xlarge`) in its own VPC, using the same Docker Compose definition as the local stack, with a thin overlay for each. All state, PostgreSQL included, is in containers on EBS. Caddy on the instance terminates TLS. The instance starts on command and stops itself every night.

The memory size and all costs below are estimates, to be checked once the full stack runs.

## Alternatives considered

| Option | Rough monthly cost | Why not |
|---|---|---|
| One EC2 with Compose (chosen) | US$55–60 at 50 hours a week, about US$160 always on | |
| ECS Fargate, RDS and a load balancer | US$250+ | Very different from local, and midPoint's shared home volume and init step would need EFS and extra work |
| EKS | US$350+ | Far more than a demo needs |
| Lightsail | About US$80, billed even when stopped | Cannot stop to save money, and sits apart from our usual AWS tooling |
| GCP | Not costed | Nothing in the repository needs it, and our account, region and ECR are on AWS |

## Consequences

- One Compose definition serves both local and demo, so a scenario proven locally is a fair test of the demo.
- There is no high availability. If the instance fails, the demo is down until it is recreated.
- There are no backups. Recovery is a Demo reset, which is acceptable only because the data is synthetic.
- midPoint takes a few minutes to start, so a presenter starts the demo ahead of time.
- Shared Demo persona and console passwords are acceptable only with invited audiences.

## When to revisit

Reopen this decision if the environment is to hold any real customer or prospect data, must be always on or open to self-service, or is proposed as the basis for production. This is not a production deployment pattern.
