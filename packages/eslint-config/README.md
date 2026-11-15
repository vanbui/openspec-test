# Shared package lint configuration

`@idambox/eslint-config` is private and exports only `.` (`index.mjs`). Its default
export is the frozen boundary configuration consumed by
`scripts/lms/check-package-boundaries.mjs`. This is an invoked Node standard-library
checker, not an ESLint flat config or an installed ESLint runtime. It adds no
external dependencies. CSRM's existing `lint` command remains
`next typegen && tsc --noEmit`.

Run from the repository root:

```sh
node scripts/lms/check-package-boundaries.mjs
node scripts/lms/check-package-boundaries.mjs --package packages/eslint-config
node --test scripts/lms/check-package-boundaries.test.mjs
pnpm --dir packages/eslint-config lint
```

The checker finds direct `packages/*` manifests, then scans package JavaScript and
TypeScript (including tests and declaration files) and JSON (including package
manifests and shared compiler configuration). `--package` selects one repository-relative package regardless
of the current working directory. Successful output is JSON with package, file
and violation counts. Violations and invalid/unreadable input exit with status 1;
success exits with status 0. Empty discovery fails. Diagnostics identify relative
file, line and rule without printing source or imported values.

The shared rules reject:

- Imports of application paths or application package names, including type-only
  imports, re-exports, side effects, `import()`, `require()` and `require.resolve()`.
- Consumer aliases (`@/`, `~/`, `src/`, `#`), generated schema imports and explicit
  dependency-tree paths. Relative imports must stay within their owning package;
  other shared packages use their explicit package exports.
- Computed, interpolated or escaped module specifiers, which cannot be checked
  reliably without a parser. Use literal module specifiers.
- Application dependencies through manifest dependency fields, local links,
  export/import targets, TypeScript inheritance, project references and path
  mappings. Configuration JSON must be strict JSON.

Comments and ordinary quoted/template text are ignored; template expressions are
scanned. Hidden files/directories, `node_modules`, `.git`, `.next`, `dist` and
`coverage` are excluded. Symlinks in scanned package inputs are refused rather
than followed. The checker reads source bytes without executing packages. It is
a static architectural guard, not a full language parser, compiler, dependency
resolver or security sandbox. Indirect runtime loading through aliased loader
functions is outside its analysis; package code must use direct literal loads.
Each consumer supplies its own generated schema as a type parameter rather than
having a shared package import it.

## Package command contracts

Root Turbo tasks already order `build`, `typecheck`, `lint` and `test` across
workspace dependencies. Owning plans add the corresponding scripts to each new
package and workspace dependencies when introducing its consumers. Every script
must run a real scoped check, and unit test discovery must find tests.

| Package / owner | Build | Typecheck | Lint | Test |
| --- | --- | --- | --- | --- |
| `eslint-config` / 02-03 Task 2 | `node --check index.mjs` | `node --check index.mjs` (JavaScript syntax only) | `node ../../scripts/lms/check-package-boundaries.mjs --package packages/eslint-config` | `node --test ../../scripts/lms/check-package-boundaries.test.mjs` |
| `typescript-config` / 02-03 Task 1 | JSON exports, no emitted build | Real compiler fixtures in the existing workspace test | Root boundary checker includes its JSON | `node --test scripts/lms/workspace-packages.test.mjs` from root |
| `web-auth` / 02-04, 02-05 | Validate source exports with `tsc --noEmit` | `tsc --noEmit` using strict shared config | Boundary checker with `--package packages/web-auth` | Package-local `vitest run`, discovering `src` tests |
| `strapi-client` / 02-06 | Validate source exports with `tsc --noEmit` | `tsc --noEmit`, including second-schema fixtures | Boundary checker with `--package packages/strapi-client` | Package-local `vitest run`, discovering `src` tests |
| `design-tokens` / 02-08, 02-09 | Validate theme/CSS exports and mappings | Validate JavaScript syntax and theme contracts | Boundary checker with `--package packages/design-tokens`; add semantic-style check in 02-09 | Node theme tests; separate Playwright theme/width fixture with browser runs reserved for the orchestrator |

The last three rows specify commands/checks to be wired by their owning plans;
they are not claims that those packages or checks already exist. Configuration
packages do not emit application build artifacts, and syntax checks do not claim
TypeScript semantic checking. New parsers or an ESLint runtime require a separate
direct-dependency provenance review before installation.

Plan 02-09 owns semantic-style enforcement and the `./semantic-styles` export.
That subpath is deliberately unregistered until its implementation exists; this
task creates no placeholder rule and makes no semantic-style enforcement claim.
Package checks do not replace the plan's pending orchestrator-run regression,
build, browser or visual evidence.
