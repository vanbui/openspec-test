# Context map

IdamBox has four contexts in one repository. Read the one you are working in, and the platform's when your change reaches shared code. ADRs for all of them are in `docs/adr/`.

| Context | Terms | Rules | Code | Planning |
|---|---|---|---|---|
| CSRM: assess, decide and treat cyber risks | [`CONTEXT.md`](CONTEXT.md) | [`docs/agents/csrm.md`](docs/agents/csrm.md) | `apps/csrm`, `apps/backend/src/csrm`, `api/csrm-*` | `csrm` |
| LMS: run a tutoring business | [`docs/context/lms.md`](docs/context/lms.md) | [`docs/agents/lms.md`](docs/agents/lms.md) | `apps/lms`, `apps/backend/src/lms`, `api/lms-*` | `lms` |
| IAM: bring people in and remove their access | [`docs/context/iam.md`](docs/context/iam.md) | `AGENTS.md` | `apps/backend/src/{iam,keycloak}`, `docker/midpoint` | `iam` |
| Platform: access model, jobs, files, shared packages, the Demo | [`docs/context/platform.md`](docs/context/platform.md) | `AGENTS.md` | `apps/backend/src/platform`, `packages/*` | `platform`, `demo` |

## How they relate

- IAM creates and deactivates IdamBox Users. CSRM and LMS read them and never grant an identity by themselves, except that an approved LMS enrolment creates a Student's user through IAM's write path.
- The platform decides grants for every application. Each product adds its own record scope.
- CSRM and LMS do not use each other's code or records. What both need belongs to the platform.

## Same word, different meaning

| Word | CSRM | LMS |
|---|---|---|
| Release | An analyst releases an assessment | Not used; a Tutor publishes a mark |
| Admin | Owns reference data and configuration | LMS Administrator runs the centre |
| Assignment | The analyst accountable for a request | A test given to a Student |
| Session | Sign-in only | A dated class meeting |
| Attempt | One try of an AI job | A Student's try at a test |
