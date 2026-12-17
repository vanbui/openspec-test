# IdamBox architecture

## System overview

IdamBox is two web applications on one backend:

- **CSRM** (`apps/csrm`): Requestors raise assessment requests, and Security Analysts assess and release them.
- **LMS** (`apps/lms`): Students, Tutors, Parents and LMS Administrators run a tutoring business.
- **Backend** (`apps/backend`): one Strapi instance that stores the data, authorises every call and runs the workflows for both.

Keycloak signs people in. midPoint reads the customer's workforce records and provisions IdamBox Users through Strapi's SCIM interface. AI output is reviewable help and never releases anything. `CONTEXT-MAP.md` lists the terms of each part.

## Component diagram

```mermaid
graph TD
  Browser[Browser] --> CSRM[CSRM: Next.js]
  Browser --> LMS[LMS: Next.js]
  Browser --> Keycloak[Keycloak sign-in]
  CSRM --> Client[Server-only typed client]
  LMS --> Client
  Client --> Strapi[Strapi routes and policies]
  Source[Identity Source] --> MidPoint[midPoint]
  MidPoint -->|SCIM| Strapi
  Strapi --> Workflows[Product workflows]
  Workflows --> Database[Database]
  Workflows --> AI[AI provider]
  Workflows --> Files[Private storage and scanner]
  Strapi --> Jobs[Platform job runner]
  Jobs --> Keycloak
  Jobs --> AI
```

Business requests pass through each application's server code. The NextAuth callback is an authentication route, not a frontend API facade. Strapi's admin panel is a separate operator surface.

## A request

1. A route or Server Action resolves the session and checks capabilities. Navigation visibility is not authorisation.
2. A feature service validates input and calls the application's typed client, which is built on `@idambox/strapi-client`.
3. The client sends the person's Keycloak access token, or the guarded development identity. Strapi's `idambox-keycloak` strategy verifies issuer, audience and authorized party, finds exactly one active user by `externalSubject`, and binds the application that the token was issued for.
4. Policies check the application, the FunctionAPI grant and the record scope. A token for one application is refused on the other's routes.
5. The workflow validates the current state and writes in a transaction. The web application validates the response before it renders.

Development uses `x-csrm-dev-identity` and `x-lms-dev-identity` behind runtime gates.

## Backend layers

Imports go in one direction ([ADR 0013](../adr/0013-backend-import-direction.md)). `pnpm boundaries` checks it.

| Layer | Folder in `apps/backend/src` | Holds |
|---|---|---|
| Platform | `platform/` | Applications and grants, job runner, private files, mail |
| Identity | `iam/`, `keycloak/` | Identity writes, SCIM, Keycloak provisioning and token verification |
| Products | `csrm/`, `lms/` | Each product's domain logic |
| Strapi entry points | `api/`, `policies/`, `middlewares/`, `bootstrap/`, `index.ts` | Content types, routes, controllers, seeds and startup |

## Web applications and packages

| Location | Purpose |
|---|---|
| `apps/csrm/app/`, `apps/lms/src/app/` | Routes, layouts, loading and error boundaries, actions |
| `apps/*/src/features/` | Feature services, schemas, domain logic and UI |
| `apps/*/src/components/` | Primitives, shell and state presentations |
| `apps/*/src/lib/` | Sessions, transport and infrastructure |
| `packages/strapi-client`, `packages/web-auth` | Typed transport and OIDC sign-in, used by both |
| `packages/design-tokens` | The BProton and EdBright themes |
| `packages/math-markdown`, `packages/online-test-grading` | Rules that the backend and LMS share |
| `packages/risk-table-view` | The risk table's filters, sort and view definition, which the CSRM grid and the backend export share |
| `packages/performance-metrics` | Medians and budgets for both applications' performance specs |
| `packages/eslint-config`, `packages/typescript-config` | Shared checks and compiler settings |

## Where to start reading

| Location | Responsibility |
|---|---|
| `apps/csrm/src/lib/api/transport/server-client.ts`, `apps/lms/src/lib/api/server-client.ts` | Each application's transport |
| `apps/csrm/src/lib/capabilities/server-guard.ts`, `apps/lms/src/features/access/access-service.ts` | Server-side route checks |
| `apps/backend/src/platform/effective-grants.ts` | Grants per application |
| `apps/backend/src/policies/csrm-authorization.ts`, `lms-record-scope.ts` | Record scope |
| `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts` | Assessment writes, readiness and release |
| `apps/backend/src/lms/writing/transitions.ts` | Marking and publishing |
| `apps/backend/src/platform/jobs/` | Background jobs |
| `apps/backend/src/iam/identity/` | Writes to IdamBox Users |

## Operational boundaries

Strapi runs as one process. Keycloak sync, LMS feedback and CSRM's AI jobs are stored jobs, safe across processes ([ADR 0014](../adr/0014-csrm-ai-jobs-on-the-platform-runner.md)). The attachment re-scan, the reminder run, the extraction queue and the configuration store still live in one process's memory. Read [Residual risks](../security/phase-08-residual-risks.md) before running more than one. Development and tests use SQLite, and the container stack uses PostgreSQL.

See [Configuration](../configuration/configuration.md), [Frontend components](../frontend/components.md) and [Backend services](../services/backend-services.md).
