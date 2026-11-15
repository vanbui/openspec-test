# Writing feedback validation dependency (backend `zod`)

Plan 07-10 gives `apps/backend` its own direct, exact `zod` dependency so the writing-feedback schemas (`apps/backend/src/lms/writing/feedback-schemas.ts`) validate structured feedback without importing frontend code. This record is the host provenance check that the plan requires before the install.

## Identity

| Item | Result | Source |
|---|---|---|
| Package | `zod` | Official documentation at <https://zod.dev> names the npm package `zod` |
| Version | `4.4.3`, exact (`--save-exact`) | Plan 07-10, 07-RESEARCH "Package Legitimacy Audit" |
| Repository | `git+https://github.com/colinhacks/zod.git` (gitHead `f3c9ec03ba7a28ae72d25cc295f38674bee0f559`) | `npm view zod@4.4.3 repository.url gitHead` |
| Maintainer | `colinhacks` (the project's author) | `npm view zod@4.4.3 maintainers` |
| Integrity | `sha512-ytENFjIJFl2UwYglde2jchW2Hwm4GJFLDiSXWdTrJQBIN9Fcyp7n4DhxJEiWNAJMV1/BqWfW/kkg71UDcHJyTQ==` | `npm view zod@4.4.3 dist.integrity`; identical to the existing `zod@4.4.3` entry in `pnpm-lock.yaml` |

## Age, use and install behaviour

| Signal | Result |
|---|---|
| Package first published | 2020-03-07 |
| `4.4.3` published | 2026-05-04 (about six months before this check) |
| Weekly downloads | 453,368,999 (2026-11-06 to 2026-11-12, npm downloads API) |
| Install scripts | None. The published `scripts` hold only `test`, `build`, `clean`, `postbuild`, `test:watch` and `prepublishOnly`, none of which run on install. No `preinstall`, `install` or `postinstall`. |
| Tarball | `https://registry.npmjs.org/zod/-/zod-4.4.3.tgz`, 718 files, 4,558,122 bytes unpacked |
| Already in this repository | `apps/lms` pins `4.4.3`; `apps/csrm` uses `^4.4.3`, which resolves to the same locked `4.4.3` |

## Disposition

**OK.** The identity, author, repository, age, use and integrity all match, there are no install-time scripts, and the exact version is already locked and in use by two applications in this repository. No operator review checkpoint is needed (that applies only to ASSUMED or SUS results). The installed GSD runtime offers no `package-legitimacy` query on this host, so the checks above were run directly against the npm registry and the official documentation.

Checked on the macOS host on 2026-11-14.

## Install

From the repository root, with the pinned workspace package manager:

```bash
pnpm --dir apps/backend add zod@4.4.3 --save-exact
pnpm install --frozen-lockfile
```

The backend lists `"zod": "4.4.3"` under `dependencies`, and `pnpm-lock.yaml` gains only the backend importer's entry for the version already locked. No SDK, framework or converter is added, and no shared provider configuration changes.
