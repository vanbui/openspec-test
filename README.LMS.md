# IdamBox LMS

> **Placeholder.** IdamBox LMS is being migrated into this repository. This README will be completed when `apps/lms` lands.

IdamBox LMS is the learning management application of the IdamBox suite, migrated from the EdBright Portal. It will live in `apps/lms` (Next.js) and use `lms-*` content types in the shared Strapi backend (`apps/backend`). Keycloak signs people in; Strapi authorises every call through IdamBox Role → Function → FunctionAPI and record-level scope.

- **Student** is the birthright role: every authenticated, active IdamBox User holds it.
- **Tutor** is granted explicitly.

## Status

Planned and built in the `lms` GSD workstream (`.planning/workstreams/lms/`). Run `/gsd-progress --ws lms` to see where it is.

## Migration documents

- [Migration brief](docs/migration/lms/MIGRATION-BRIEF.md): goal, scope and decisions
- [Phases](docs/migration/lms/PHASES.md) and [Runbook](docs/migration/lms/RUNBOOK.md)
- [Source inventory](docs/migration/lms/SOURCE-INVENTORY.md) and [content-type map](docs/migration/lms/CONTENT-TYPE-MAP.md)
- ADRs [0007](docs/adr/0007-app-scoped-grants-and-grant-cache.md), [0008](docs/adr/0008-platform-job-runner-instead-of-pg-boss.md), [0009](docs/adr/0009-swappable-design-tokens.md) and [0010](docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md)

For the workspace as a whole, see the [IdamBox README](README.md).

<!-- TODO: installation, quick start, usage and development commands once apps/lms exists. -->
