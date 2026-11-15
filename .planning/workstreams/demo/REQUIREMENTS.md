# Requirements: IdamBox Demo Environment

**Defined:** 2026-11-02
**Core Value:** A presenter can bring up a known-good IdamBox, locally or on AWS, and walk through the same Showcase scenarios with real sign-in and real authorisation.

## v1 Requirements

### Images

- [x] **IMG-01**: A developer can build a production `idambox-backend` image from the repository root.
- [x] **IMG-02**: A developer can build a production `idambox-csrm` image from the repository root.
- [x] **IMG-03**: A developer can build the images on an `amd64` machine, the only supported architecture.
- [x] **IMG-04**: A developer can add another application, such as `idambox-lms`, by following a short documented step.

### Local stack

- [x] **STACK-01**: A presenter can start every component locally from one Compose definition with one command, using production builds.
- [x] **STACK-02**: A person can sign in locally through Keycloak, with Strapi verifying the token and the development identity bridge off.
- [x] **STACK-03**: midPoint can provision IdamBox Users over SCIM across the Compose network, without `host.docker.internal`.
- [x] **STACK-04**: A developer can still run `pnpm dev`, and run the infrastructure-only services for host-run apps, as they do today.
- [x] **STACK-05**: A presenter can read in the documentation how much memory the full stack needs, as measured.

### Bootstrap and reset

- [x] **BOOT-01**: An operator can bootstrap an empty stack with one idempotent command that imports the realm, seeds the backend, links Demo personas, issues midPoint's SCIM token and loads the HR reference data.
- [x] **BOOT-02**: A Demo persona can sign in immediately after bootstrap and see the capabilities of their part.
- [x] **BOOT-03**: An operator can run a Demo reset with one command that returns the stack to its known starting data, including attachments.
- [x] **BOOT-04**: A Demo reset refuses to run against anything but a Demo environment or local stack.
- [x] **BOOT-05**: A developer can generate local secrets with a script into a git-ignored file.

### Showcase scenarios

- [x] **SCEN-01**: A presenter can run the Joiner scenario: HR record to IdamBox User, Keycloak set-password email in Mailpit, then first sign-in.
- [x] **SCEN-02**: A presenter can run the Mover scenario: an HR change flows through to the IdamBox User.
- [x] **SCEN-03**: A presenter can run the Leaver scenario: the person is disabled and can no longer sign in.
- [x] **SCEN-04**: A presenter can run the Assessment scenario as far as merged CSRM workflow allows: Requestor request, questionnaire, AI proposals confirmed by a Security Analyst, risk owner decision, release.
- [x] **SCEN-05**: A presenter can run the Access refused scenario: a Requestor cannot reach another Requestor's restricted record or the admin area, even by direct URL.
- [x] **SCEN-06**: A presenter can point the suite at the local stack or the Demo environment by target, and run it headed as a live walkthrough.

### AWS infrastructure

- [ ] **INFRA-01**: An operator can create the whole AWS demo from one Terraform stack with S3 state, in a new VPC that shares nothing with existing workloads.
- [x] **INFRA-02**: An operator can reach the instance through SSM Session Manager, with only ports 80 and 443 open.
- [x] **INFRA-03**: Attachments in the Demo environment are stored in a private S3 bucket with KMS encryption and scanned by ClamAV.
- [x] **INFRA-04**: Data survives stopping and starting the instance.

### Access and secrets

- [x] **EDGE-01**: A visitor can reach `csrm`, `auth` and `api` under `demo.bproton.com` over HTTPS with valid certificates.
- [x] **EDGE-02**: A visitor without the shared password cannot reach the midPoint console, Strapi's `/admin` path or Mailpit.
- [x] **EDGE-03**: midPoint's SCIM traffic stays on the internal network.
- [x] **EDGE-04**: Demo secrets come from SSM Parameter Store at deploy time and are never committed.
- [x] **EDGE-05**: The demo realm is rendered from a template, so committed local secrets and localhost redirect URIs never reach it.
- [x] **EDGE-06**: An operator can follow a documented list of the Squarespace A records and the CAA check.

### External services

- [x] **EXT-01**: All email in the Demo environment stays in Mailpit, and none reaches a real recipient.
- [x] **EXT-02**: AI proposals in the Demo environment come from a real provider, with a dedicated key under a spending limit and the classification ceiling set to Internal.
- [x] **EXT-03**: The local stack uses the deterministic AI provider unless a key is supplied.

### Cost control

- [x] **COST-01**: An operator can start and stop the Demo environment with one command each.
- [x] **COST-02**: The instance stops itself every night at 7pm Sydney time.
- [x] **COST-03**: An operator receives an alert when account spend passes US$100 in a month.
- [x] **COST-04**: An operator can see demo spend separately through resource tags.

### CI/CD

- [ ] **CICD-01**: GitHub Actions can publish the SHA-tagged images to ECR through OIDC, with no stored AWS keys.
- [ ] **CICD-02**: An operator can deploy a chosen SHA to the Demo environment with a manual workflow run, without waiting for the long CI run.
- [ ] **CICD-03**: A deployment runs a post-deploy smoke test and reports a failure, using only scenarios that are safe to repeat.

## Future Requirements

- **`arm64` images**: removed from IMG-03 on 2026-11-02, because developer laptops, published images, the demo instance and CI are all `amd64`. Add it only when an `arm64` developer or Graviton host exists, with CI that builds it. `clamav/clamav:stable` publishes no `arm64` image, so that work must also resolve ClamAV, and `better-sqlite3`'s prebuilt binary is unchecked.
- **Keycloak SSO for the consoles**: replaces basic auth, and needs an auth proxy for midPoint and Mailpit.
- **`idambox-lms` in the stack**: added through IMG-04 once `apps/lms` is merged.
- **DNS managed from Terraform**: delegate `demo` to Route 53 or use a wildcard record, if adding records by hand becomes a burden.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Production deployment | ADR 0011 rules this pattern out for production |
| High availability and backups | Synthetic data, and recovery is a Demo reset |
| ECS, EKS and RDS | Rejected on cost and distance from local (ADR 0011) |
| Open self-service access | Would need abuse controls and more capacity |
| Real outbound email | Deliverability and accidental-send risk |
| Reusing `journey.mjs` for the showcase | Its exclusive ownership and evidence gate do not suit a demo, and it stays as it is |
| Renaming folders and packages | The `idambox-*` prefix applies to deployables only |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| IMG-01 | Phase 1 | Complete |
| IMG-02 | Phase 1 | Complete |
| IMG-03 | Phase 1 | Complete |
| IMG-04 | Phase 1 | Complete |
| STACK-01 | Phase 2 | Complete |
| STACK-02 | Phase 2 | Complete |
| STACK-03 | Phase 2 | Complete |
| STACK-04 | Phase 1 | Complete |
| STACK-05 | Phase 2 | Complete |
| BOOT-01 | Phase 2 | Complete |
| BOOT-02 | Phase 2 | Complete |
| BOOT-03 | Phase 2 | Complete |
| BOOT-04 | Phase 2 | Complete |
| BOOT-05 | Phase 2 | Complete |
| SCEN-01 | Phase 3 | Complete |
| SCEN-02 | Phase 3 | Complete |
| SCEN-03 | Phase 3 | Complete |
| SCEN-04 | Phase 3 | Complete |
| SCEN-05 | Phase 3 | Complete |
| SCEN-06 | Phase 3 | Complete |
| INFRA-01 | Phase 4 | Foundation complete; Phase 5 resources added (ECR, buckets, key, parameters); Phase 6 adds OIDC |
| INFRA-02 | Phase 4 | Complete |
| INFRA-03 | Phase 5 | Complete |
| INFRA-04 | Phase 5 | Complete |
| EDGE-01 | Phase 5 | Complete |
| EDGE-02 | Phase 5 | Complete |
| EDGE-03 | Phase 5 | Complete |
| EDGE-04 | Phase 5 | Complete |
| EDGE-05 | Phase 5 | Complete |
| EDGE-06 | Phase 4 | Complete |
| EXT-01 | Phase 5 | Complete |
| EXT-02 | Phase 5 | Complete |
| EXT-03 | Phase 2 | Complete |
| COST-01 | Phase 4 | Complete |
| COST-02 | Phase 4 | Complete |
| COST-03 | Phase 4 | Complete |
| COST-04 | Phase 4 | Complete |
| CICD-01 | Phase 6 | Pending |
| CICD-02 | Phase 6 | Pending |
| CICD-03 | Phase 6 | Pending |

**Coverage:**
- v1 requirements: 40 total
- Mapped to phases: 40
- Unmapped: 0

---
*Requirements defined: 2026-11-02*
*Last updated: 2026-11-04 after Phase 5 completed*
