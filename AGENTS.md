# IdamBox Project Guide

## Project

IdamBox is a Turborepo of two Next.js App Router applications, `apps/csrm` (Cyber Risk Manager) and `apps/lms` (LMS), that share one Strapi backend, `apps/backend`, and the packages in `packages/`. `CONTEXT-MAP.md` lists the contexts, with the terms and code of each.

These rules hold for the whole repository. Read the guide of the application you change as well:

- CSRM: `docs/agents/csrm.md`
- LMS: `docs/agents/lms.md`

## Authoritative References

1. `docs/references/specification.json` for API operations and schemas
2. `docs/references/idambox-datamodel.jdl` for domain terminology
3. `docs/adr/` for lasting decisions
4. `docs/architecture/overview.md` for how the parts fit

## Engineering Rules

### Web applications

- Use Next.js App Router. Prefer Server Components; use Client Components only when required.
- Use shadcn/ui before creating custom primitives.
- All styling must use semantic theme tokens.
- All pages must work at mobile and desktop widths.
- Business/domain logic must not live in JSX.
- Never call APIs directly from arbitrary UI components; use the typed API layer. Don't add a frontend API facade or raw fetch calls in page components.

### Everywhere

- TypeScript strict mode is mandatory.
- Validate external input with shared schemas.
- Add automated tests with every material workflow.
- Do not introduce a dependency without a concrete reason.
- Prefer maintainability and clarity over clever abstractions.
- Before writing a helper, search the app's shared modules and `packages/*` for one that does the job.
- Before removing a backend operation, or a web call to one, check the other side: both web apps, the backend tests, `docs/references/served-operations.json` and midPoint's SCIM calls. `pnpm unused` finds unused files, exports, types and dependencies; it can't see an operation that nothing calls.

## Non-Negotiables

- Keep Strapi as the production API boundary.
- Keycloak authenticates; Strapi enforces IdamBox Role → Function → FunctionAPI and record-level authorisation. Navigation visibility is not authorization.
- AI output is reviewable assistance only. It can't release an assessment or publish a mark.
- The supplied JDL terminology is the domain source of truth. Document contract/model gaps rather than inventing competing entities.
- Backend code imports in one direction: `utils/`, then platform, then identity (`iam`, `keycloak`), then products. CSRM and LMS never import each other (`docs/adr/0013-backend-import-direction.md`). `pnpm boundaries` checks every import in the apps and packages.
- Never commit secrets, move `node_modules`, or silently merge the Strapi nested Git history during the workspace migration.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `bproton-dev/csrm`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), unchanged. See `docs/agents/triage-labels.md`.

### GSD workstreams

Each application under `apps/` is planned and built in its own GSD workstream, and all of them share `apps/backend`. Select one with `/gsd-workstreams switch <name>` or pass `--ws <name>`. The shared-backend rules, and the rules that keep briefs and prompts free of checkout paths and branch names, are in `.planning/PROJECT.md` ("GSD Workstreams").

### Domain docs

Four contexts, listed in `CONTEXT-MAP.md`, with the ADRs of all of them in `docs/adr/`. See `docs/agents/domain.md`.
