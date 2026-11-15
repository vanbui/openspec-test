# IdamBox platform target runtime

Open [the interactive diagram](target-runtime-architecture.html). Its editable source is [target-runtime.architecture.json](target-runtime.architecture.json).

Updated 2026-11-06 against `037a87f34c67c8faa85dc237237e4c5f5f3595ba`, comparing changes since the original diagram commit `10917a06` (2026-10-15). This is the intended platform architecture, grounded in the repository and accepted IAM and shared-platform decisions. CSRM is shown as the first Generally Available product as requested; IdamBox LMS and IdamBox Compliance are planned products. This diagram does not certify release readiness or claim that the target integrations are all deployed.

## Component responsibilities

| Component | Core capabilities and responsibility |
|---|---|
| IdamBox product runtimes | Each product owns its user experience and uses the shared backend through a typed server API client. CSRM supplies risk requests, questionnaires, assessments, controls, analyst release, notifications and exports. CSRM now consumes `@idambox/web-auth`, `@idambox/strapi-client` and `@idambox/design-tokens`. LMS has its backend domain model and record-scope foundations; its endpoints and application UI remain planned. Compliance remains planned. |
| Strapi backend | Shared IdamBox Users, Applications, application-owned Roles and birthright Roles, Functions and FunctionAPI grants; identity/source ownership checks; product domain APIs; record access; validation and workflow enforcement. Strapi remains the production API boundary for every product. |
| Strapi SCIM interface | Implemented RFC 7643/7644 `/scim/v2/Users` operations and discovery endpoints. A source-specific service identity and bearer token permit only that source's identity operations. Groups cannot grant IdamBox roles; the implemented contract returns an empty Group list and rejects Group writes. |
| Keycloak | Reference Access Management (AM): OIDC sign-in, SSO, MFA capability, token issuance and session management. Strapi owns the IdamBox authorization decision. |
| midPoint | Reference Identity Management / Governance (IGA): source correlation, attribute mappings, joiner/mover/leaver decisions, synchronization, reconciliation, retry and audit. Its reference deployment has its own PostgreSQL repository and audit data, separate from the platform database. |
| ConnId connectors | Common open source connector SPI and protocol adapters, including CSV, LDAP and DatabaseTable source connectors and the selected SCIM2 target connector. These execute within the reference midPoint runtime; the separate diagram box expresses their responsibility, not an additional network service. |
| Platform job runner | An in-process Strapi worker dispatches durable `idambox-job` work using dedupe, atomic leases, fenced transitions, retry/backoff and dead-letter states. The current production handler is IAM Keycloak deactivation/session revocation. LMS writing feedback is a future handler. There is no separate queue service or public jobs API. |
| Private platform database | Shared identity, application/grant and product records, including internal `idambox-job` records. The former Keycloak-sync outbox content type has been removed. Products and identity engines access these records through Strapi. |

Private file storage, malware scanning and AI assistance are product workflow capabilities supported by the backend. Existing CSRM adapters support private local or S3 storage, ClamAV scanning and deterministic or OpenAI-compatible draft providers. They are summarized in the cards rather than promoted into universal dependencies of every future product. Storage URLs remain private; external AI processing is controlled by the configured data policy. Human review governs CSRM assessment release.

## Changes since the original diagram

- **IAM delivered:** the IAM v1.0 roadmap records SCIM, midPoint resource configuration and the end-to-end sign-in journey as shipped on 2026-10-19. The SCIM box now links to implemented routes rather than the provisioning brief.
- **Application isolation:** ADR 0007 adds route application enablement, per-application token-audience checks, application-owned Roles and birthrights, and a cache keyed by user/application. Fresh account status and `grantsGeneration` checks preserve immediate refusal after deactivation. CSRM Requestor is its birthright; LMS Student is its birthright and Tutor is explicit.
- **Shared web foundations:** auth, typed Strapi transport and swappable design tokens are shared library packages consumed by CSRM. They run inside the product runtime rather than as additional services.
- **Durable work:** ADR 0008 replaces the Keycloak-sync outbox with platform jobs. The diagram follows the asynchronous deactivation/revocation path. User creation and profile synchronization still use the synchronous provisioning adapter; they have not all moved onto jobs. Runner persistence uses the same private platform database shown for Strapi.
- **LMS foundations delivered:** Phase 3 registers 30 `lms-*` types, one learner profile per IdamBox User, Student/Tutor record scope and allowlist projections withholding unreleased marks, feedback and answer keys. No LMS content routes exist yet. Phase 4 endpoints, Phase 5 UI, Phase 7 AI feedback/Tutor publish and Phase 8 enrolment/exam-token journeys remain planned (ADR 0010).
- **Product services:** private storage is now a shared platform facility. CSRM notifications, export and advisory AI remain backend workflow capabilities. Password-setup email dispatch is separate from the durable revocation worker. These supporting capabilities stay summarized rather than becoming mandatory dependencies for all products.

[ADR 0011](../adr/0011-single-instance-compose-for-demo-environment.md) separately accepts a synthetic-data Demo environment on one EC2 instance using Docker Compose and Caddy. It explicitly excludes production use; it does not redefine this logical platform target diagram as an EC2 production topology.

## Customer IAM replacement contracts

**Replace midPoint:** a customer's IGA can use its own native source connectors and push identities through the same Strapi SCIM contract. ConnId is part of the reference midPoint implementation; replacement products do not have to implement ConnId. Source identity attributes and active status remain separate from IdamBox-owned roles. The IGA never writes the platform database or provisions the reference Keycloak directly.

**Replace Keycloak:** a customer's AM must supply compatible OIDC authentication, issuer/JWKS verification, audience and claim rules, stable subject mapping, logout/session handling and an identity synchronization/revocation adapter. Strapi must retain immediate refusal of inactive users and durable downstream revocation. This is a target integration seam: today's authentication configuration, verification claims, endpoint paths and Admin API client contain Keycloak-specific behavior. Provider replacement therefore requires adapter work and conformance checks; it is not currently a provider-name setting. Keycloak identity brokering to an existing IdP is another deployment option.

The security boundaries in the diagram are logical authority boundaries, not claims about a particular customer's networks, hosting provider, clusters or tenancy model. Identity sources and IAM assertions are external input; Strapi authenticates, validates and authorizes every request. Product session secrets and platform credentials stay on the server. SCIM sources cannot access another source's restricted identities, modify protected users or grant product roles.

## Standards and connector support

OIDC and SCIM are the open interoperability standards at the IdamBox integration boundaries. ConnId provides an open source common Java SPI; individual connector bundles have independent maintainers and support arrangements. Prefer maintained bundles with an explicit vendor or partner support path where the deployment requires support. [Evolveum's ConnId documentation](https://docs.evolveum.com/connectors/connid/) describes this separation.

The pinned reference SCIM2 connector, Provision IAM `V1.2.9`, is community-supported and has no Evolveum support guarantee. Its discovery compatibility was proved by the repository's spike; that result is narrower than full provisioning conformance. This qualification follows [ADR 0006](../adr/0006-midpoint-lts-and-community-scim2-connector.md) and [Evolveum's SCIM2 catalogue entry](https://docs.evolveum.com/connectors/connectors/com.exclamationlabs.connid.base.scim2.Scim2Connector/). Open source availability and a common SPI do not imply a support guarantee for every connector.

## Repository evidence and target status

The diagram pins source evidence to the revision in its JSON specification. Architecture acceptance and execution status come from different records:

- [Platform project guide](../../.planning/PROJECT.md): one shared backend with independently developed product applications.
- [ADR 0005](../adr/0005-midpoint-identity-engine-and-strapi-scim.md): identity engine, SCIM boundary, field ownership and sole reference Keycloak writer.
- [IAM roadmap](../../.planning/workstreams/iam/ROADMAP.md): SCIM service, midPoint configuration and end-to-end journey shipped in v1.0.
- [LMS roadmap](../../.planning/workstreams/lms/ROADMAP.md): shared platform and domain foundations complete through Phase 3; endpoints and web journeys remain planned.
- [ADR 0007](../adr/0007-app-scoped-grants-and-grant-cache.md), [ADR 0008](../adr/0008-platform-job-runner-instead-of-pg-boss.md), [ADR 0009](../adr/0009-swappable-design-tokens.md) and [ADR 0010](../adr/0010-lms-identity-on-idambox-user-and-keycloak.md): accepted platform and LMS decisions.
- [Backend runtime](../../apps/backend/src/index.ts), [Application model](../../apps/backend/src/api/application/content-types/application/schema.json) and [identity service](../../apps/backend/src/iam/identity/identity-service.ts): shared backend and source-ownership foundations.
- [OIDC verification](../../apps/backend/src/keycloak/access-token-verifier.ts) and [AM revocation job handler](../../apps/backend/src/iam/keycloak-sync/job-handler.ts): current Keycloak coupling and local deactivation with downstream retry.

Rebuild with Archify `deliver architecture`, passing this specification, the HTML path, `--repo-root` for the matching checkout, and `--quality showcase`. The [delivery receipt](target-runtime-architecture.delivery.json) binds the exact specification and HTML bytes; the [browser receipt](target-runtime-architecture.visual-check.json) records viewport evidence separately.
