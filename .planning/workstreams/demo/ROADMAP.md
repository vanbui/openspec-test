# Roadmap: IdamBox Demo Environment

## Milestones

- 🚧 **v1.0 Demo Environment** - Phases 1-6 (in progress)

## Overview

This milestone takes IdamBox from supporting services on a developer's machine to one Compose definition that runs the whole stack locally and on AWS, with the same Showcase scenarios passing against both. The first three phases need no AWS spend: production images, the full local stack with bootstrap and Demo reset, then the Showcase scenarios proven locally. The last three create the AWS foundation, bring up the live Demo environment, and add image publishing and manual deployment.

The phases follow the delivery order in `.planning/workstreams/demo/DEMO-ENVIRONMENT-BRIEF.md`, with one split: "Terraform and the AWS demo" becomes Phases 4 and 5. It carries 16 of the 40 requirements, and the manual Squarespace A records fall in the middle of it. The Elastic IP must exist before the records can be added, and the records must resolve before Caddy requests certificates, so the foundation and the running stack are separate delivery boundaries. Cost controls also land with the first AWS spend, before the stack runs there.

Any phase that touches `apps/backend` follows the shared-backend rules in `.planning/PROJECT.md`: pull in the latest backend changes from the other workstreams, re-run the plan check against them, and include in the gate the backend tests the change reaches (`SingleAgentPrompt.md`, "Validation scope"). Changes to shared code stay small.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Production images and base Compose** - Production images for the backend and CSRM, and a base Compose file that keeps today's ways of working
- [x] **Phase 2: Full local stack, bootstrap and reset** - One command starts the whole stack locally, and one command each bootstraps it and resets it
- [x] **Phase 3: Showcase scenarios on the local stack** - The five Showcase scenarios run locally, automatically or as a headed walkthrough
- [x] **Phase 4: AWS foundation and cost controls** - Terraform creates the instance and its network, with start, stop, nightly shutdown, budget alert and the DNS instructions
- [x] **Phase 5: Live Demo environment** - The stack runs on AWS behind TLS and the console gate, and the Showcase scenarios pass against it
- [ ] **Phase 6: CI/CD and post-deploy smoke test** - GitHub Actions publishes images through OIDC, and an operator deploys a chosen SHA with an automatic smoke test

## Phase Details

### Phase 1: Production images and base Compose
**Goal**: A developer can build production images of the deployables from one base Compose definition, while the existing development setup keeps working unchanged
**Depends on**: Nothing (first phase)
**Requirements**: IMG-01, IMG-02, IMG-03, IMG-04, STACK-04
**Success Criteria** (what must be TRUE):
  1. A developer can build production `idambox-backend` and `idambox-csrm` images from the repository root and start each one as a container.
  2. The image builds succeed on an `amd64` machine, the only supported architecture.
  3. A developer can add another application by following a short documented step, checked by walking through it for a hypothetical `idambox-lms`, since `apps/lms` is not required to exist.
  4. A developer can still run `pnpm dev` with the development identity bridge and SQLite, and can still start the infrastructure-only services for host-run apps through a Compose profile.
**Plans**: 1 plan (`01-01`)
**Notes**:
- The expected shared-code change is the Next `standalone` setting. Anything larger needs a stated reason.
- Host note: `docker` must be on the developer's `PATH`. It was missing from the shell used when the brief was written.

### Phase 2: Full local stack, bootstrap and reset
**Goal**: A presenter can start the whole stack locally with production builds, bootstrap it into a known-good state with one command, and return to that state with one command
**Depends on**: Phase 1
**Requirements**: STACK-01, STACK-02, STACK-03, STACK-05, BOOT-01, BOOT-02, BOOT-03, BOOT-04, BOOT-05, EXT-03
**Success Criteria** (what must be TRUE):
  1. A presenter can generate local secrets with a script into a git-ignored file and start every component with one command using production builds, and AI proposals use the deterministic provider unless a key is supplied.
  2. An operator can bootstrap an empty stack with one command, and running it a second time does no harm. A Demo persona can then sign in through Keycloak, with Strapi verifying the token and the development identity bridge off, and see the capabilities of their part.
  3. midPoint can provision an IdamBox User over SCIM across the Compose network, without `host.docker.internal`.
  4. An operator can run a Demo reset with one command that returns the stack to its known starting data, including attachments, and the command refuses to run against anything but a Demo environment or local stack.
  5. A presenter can read in the documentation how much memory the full stack needs, as measured on a running stack.
**Plans**: 1 plan (`02-01`)
**Notes**:
- Prerequisite: raise Docker Desktop's memory limit before the full stack can run. It was about 3.8 GB on the original host. The measurement from STACK-05 also decides whether the estimated 16 GB instance in Phase 4 is right.
- Keycloak production mode and the realm template may be needed locally as well as in the demo. The local stack must have one issuer that both the browser and Strapi's token verification accept, and today's realm allows localhost redirect URIs only. If this phase needs either one, build it here and let Phase 5 reuse it. EDGE-05 stays in Phase 5, because it is about what reaches the demo realm.
- This phase is not split, because its requirements cannot be checked apart: sign-in (STACK-02) and SCIM provisioning (STACK-03) both depend on what bootstrap imports and issues (BOOT-01).

### Phase 3: Showcase scenarios on the local stack
**Goal**: A presenter can run all five Showcase scenarios against the local stack, automatically or as a headed live walkthrough, with real sign-in and real authorisation
**Depends on**: Phase 2
**Requirements**: SCEN-01, SCEN-02, SCEN-03, SCEN-04, SCEN-05, SCEN-06
**Success Criteria** (what must be TRUE):
  1. A presenter can run the Joiner scenario from HR record to IdamBox User, then the Keycloak set-password email in Mailpit, then first sign-in.
  2. A presenter can run the Mover scenario, seeing an HR change reach the IdamBox User, and the Leaver scenario, after which the person is disabled and can no longer sign in.
  3. A presenter can run the Assessment scenario as far as merged CSRM workflow allows, with AI proposals confirmed by a Security Analyst and never releasing anything by themselves. Any step not yet merged is recorded as not covered, not simulated.
  4. A presenter can run the Access refused scenario, showing that a Requestor cannot reach another Requestor's restricted record or the admin area, even by direct URL.
  5. A presenter can choose the target by URL set and run the suite headed, and scenarios that change data run on a freshly reset stack or use personas created for that run.
**Plans**: 1 plan (`03-01`)
**Notes**:
- SCEN-04 is written against merged CSRM workflow because CSRM Phase 17 is paused, and it is extended later. This workstream does not take on CSRM work to complete the scenario.
- `journey.mjs` and the existing Playwright suites stay as they are. The new suite lives in `apps/csrm/e2e/showcase/`.
- This phase can only exercise the local target. Phase 5 proves the Demo target.

### Phase 4: AWS foundation and cost controls
**Goal**: An operator can create the AWS demo infrastructure from one Terraform stack, control what it costs, and has what they need to add the DNS records
**Depends on**: Phase 3 (everything is proven locally before AWS spend) and the measured memory figure from Phase 2
**Requirements**: INFRA-01, INFRA-02, COST-01, COST-02, COST-03, COST-04, EDGE-06
**Success Criteria** (what must be TRUE):
  1. An operator can create the infrastructure from one Terraform stack with S3 state, in a new VPC that shares nothing with existing workloads.
  2. An operator can open a session on the instance through SSM Session Manager, and only ports 80 and 443 are open.
  3. An operator can start and stop the instance with one command each, and it stops itself at 7pm Sydney time.
  4. An operator receives an alert when account spend passes US$100 in a month, and can see demo spend separately through resource tags.
  5. An operator can follow a documented list of the Squarespace A records and the CAA check, after which each demo hostname resolves to the Elastic IP.
**Plans**: 1 plan (`04-01`). Applied and verified on 2026-11-03 (`04-VERIFICATION.md`); the first scheduled 7pm stop is checked in Phase 5
**Notes**:
- Squarespace A records are a manual operator step that needs the Elastic IP from this phase, so it is a checkpoint for the operator, not something Terraform does. Check for a CAA record on `bproton.com` that would block Let's Encrypt at the same time.
- The instance size comes from the measured figure in Phase 2, not from the estimate in ADR 0011.

### Phase 5: Live Demo environment
**Goal**: A presenter can walk invited prospects through the same Showcase scenarios on a secured Demo environment on AWS
**Depends on**: Phase 4, including the operator's A records resolving to the Elastic IP
**Requirements**: INFRA-03, INFRA-04, EDGE-01, EDGE-02, EDGE-03, EDGE-04, EDGE-05, EXT-01, EXT-02
**Success Criteria** (what must be TRUE):
  1. A visitor can reach `csrm`, `auth` and `api` under `demo.bproton.com` over HTTPS with valid certificates. Without the shared password they cannot reach the midPoint console, Strapi's `/admin` path or Mailpit, and midPoint's SCIM traffic stays on the internal network.
  2. Demo secrets come from SSM Parameter Store at deploy time, and the rendered demo realm contains no committed local secrets and no localhost redirect URIs.
  3. An uploaded attachment is scanned by ClamAV and stored in a private, KMS-encrypted S3 bucket, and email sent in the Demo environment stays in Mailpit and reaches no real recipient.
  4. The Showcase scenarios pass against the Demo target, with AI proposals from a real provider using a dedicated key under a spending limit and the classification ceiling set to Internal.
  5. Data survives stopping and starting the instance, and a Demo reset returns the environment to its known starting data, including clearing attachments in S3.
**Plans**: 1 plan (`05-01`). Operator gate passed on 2026-11-04: the Showcase scenarios pass 14/14 against the Demo target (`05-VERIFICATION.md`)
**Notes**:
- CI/CD arrives in Phase 6, so this phase deploys `linux/amd64` images pushed to ECR by the operator, over SSM.
- Real-provider AI output varies from run to run, so the Assessment scenario cannot rely on the exact wording that the deterministic provider gives locally.
- Running the Joiner scenario here means the suite has to pass the console gate to read Mailpit.

### Phase 6: CI/CD and post-deploy smoke test
**Goal**: An operator can deploy a chosen SHA to the Demo environment with a manual workflow run and know straight away whether it works
**Depends on**: Phase 5
**Requirements**: CICD-01, CICD-02, CICD-03
**Success Criteria** (what must be TRUE):
  1. GitHub Actions can publish SHA-tagged images to ECR through OIDC, with no stored AWS keys.
  2. An operator can deploy a chosen SHA with a manual workflow run, without waiting for the long CI run, and the Demo environment does not change until they do.
  3. A deployment runs a post-deploy smoke test using only scenarios that are safe to repeat, and a failure is reported in the workflow run.
**Plans**: TBD
**Notes**:
- The OIDC trust must follow the repository's real GitHub location. The brief records a mismatch between `AGENTS.md` and `origin`, so confirm it before creating the trust.
- The GitHub OIDC provider and role are added to the Terraform stack from Phase 4.
- The published images include `idambox-midpoint`, as well as `idambox-backend` and `idambox-csrm`.

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Production images and base Compose | 1/1 | Complete | 2026-11-02 |
| 2. Full local stack, bootstrap and reset | 1/1 | Complete | 2026-11-02 |
| 3. Showcase scenarios on the local stack | 1/1 | Complete | 2026-11-02 |
| 4. AWS foundation and cost controls | 1/1 | Complete | 2026-11-03 |
| 5. Live Demo environment | 1/1 | Complete | 2026-11-04 |
| 6. CI/CD and post-deploy smoke test | 0/TBD | Not started | - |
