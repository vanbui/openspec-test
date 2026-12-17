# Shared platform

The platform is what every IdamBox application uses: the one Strapi backend, its access model, the job runner, private files, and the shared web packages. Code: `apps/backend/src/platform/` and `packages/`. It knows no product (ADR 0013).

## Access

**Application**:
A product that IdamBox serves, named by its slug: `csrm`, `lms` or `iam`. A Role and a Function each belong to one application.
_Avoid_: App id, Client (a Keycloak client signs people in to an application)

**Role, Function, FunctionAPI**:
The access model. A person holds Roles, a Role holds Functions, and a Function lists the operations it allows (`FunctionApi.url`). Strapi checks it on every call.
_Avoid_: Permission, Scope (for a grant)

**Birthright Role**:
The one Role per application that every active IdamBox User holds without a grant: Requestor in CSRM and Student in LMS. Every other Role is explicit.
_Avoid_: Default role

**Effective grants**:
What one person may do in one application now: their explicit Roles in it plus its birthright Role. A disabled application gives none.
_Avoid_: Permissions, Capabilities (a web application's reading of them, for display)

**Record scope**:
The rule that decides which records a person may reach once a FunctionAPI allows the operation. It is checked in Strapi and is separate from the grant.
_Avoid_: Row-level security, Filter

**Development identity bridge**:
The header that lets a local web application act as a fixture person without Keycloak. It fails closed outside development.
_Avoid_: Test login, Impersonation

## Work and files

**Job**:
One piece of background work stored as an `idambox-job` row, with a type, a key that prevents duplicates, and a lease held by the process that runs it (ADR 0008).
_Avoid_: Task, Queue message

**Dead letter**:
A job that used all its attempts. Nothing runs it again by itself.
_Avoid_: Failed job (in CSRM, an AI job that an analyst can retry)

**Private storage**:
Where uploaded files that need a permission check are kept: a local directory in development, S3 otherwise. Strapi sends the bytes; no public address exists.
_Avoid_: Media Library (Strapi's own admin page)

**Contract gap record**:
A file in `docs/contract-gaps/` that proposes a change to a content type, a grant or the API contract, names every workstream that reads it, and needs approval first.
_Avoid_: RFC, ADR (a lasting design decision)

## Deployment

**idambox-backend**:
The deployable name of the one backend all IdamBox applications share. Each application's deployable carries the same prefix, such as `idambox-csrm`.
_Avoid_: csrm-backend, csrm-strapi

**Demo environment**:
A running IdamBox, with its identity engine and supporting components, that holds only synthetic data and exists to show the product's capabilities. It is not production and holds no customer data.
_Avoid_: Staging, Sandbox, Production

**Demo persona**:
A synthetic person who can sign in to a Demo environment through the real identity provider, to show what a part such as Requestor or Security Analyst can do.
_Avoid_: Fixture identity (the development bridge's identities), Test user, Demo account

**Demo reset**:
Returning a Demo environment to its known starting data, discarding everything done in it since.
_Avoid_: Restore (nothing is backed up), Reseed

**Showcase scenario**:
A named end-to-end story, such as a joiner reaching first sign-in, that can be walked through live or run automatically against any Demo environment or local stack.
_Avoid_: Journey (the identity journey is a separate phase gate), Demo script, Test case
