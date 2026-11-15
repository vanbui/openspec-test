# LMS admin authoring dependencies

Checked 2026-11-15 against npm registry metadata as part of the approved dependency installation. Exact pins are used; lifecycle scripts are disabled during installation. All selected releases are more than fourteen days old.

| Package | Version | Published (UTC) | Maintainer | Licence | Repository | Install scripts |
|---|---|---|---|---|---|---|
| `@codemirror/commands` | `6.11.1` | 2026-09-15 | `marijn` | MIT | `code.haverbeke.berlin/codemirror/commands` | None; development `prepare` only |
| `@codemirror/lang-markdown` | `6.5.2` | 2026-08-04 | `marijn` | MIT | `code.haverbeke.berlin/codemirror/lang-markdown` | None; development `prepare` only |
| `@codemirror/language` | `6.13.1` | 2026-10-07 | `marijn` | MIT | `code.haverbeke.berlin/codemirror/language` | None; development `prepare` only |
| `@codemirror/state` | `6.7.6` | 2026-09-22 | `marijn` | MIT | `code.haverbeke.berlin/codemirror/state` | None; development `prepare` only |
| `@codemirror/view` | `6.43.15` | 2026-10-19 | `marijn` | MIT | `code.haverbeke.berlin/codemirror/view` | None; development `prepare` only |
| `mathlive` | `0.111.4` | 2026-10-31 | `arnog` | MIT | `github.com/arnog/mathlive` | None |

Registry evidence: `pnpm view <package> version time maintainers license scripts repository dist --json`. The five CodeMirror packages share the established CodeMirror maintainer and source host. MathLive's published repository and maintainer agree. Published tarballs use `registry.npmjs.org`; lockfile integrity records bind installed bytes to registry metadata.

Purpose: CodeMirror provides accessible Markdown text editing, history, keyboard bindings and syntax support; MathLive provides local equation entry. Preview reuses the existing `@idambox/math-markdown` workspace package. No editor service or external asset request is needed.

Install: `pnpm --dir apps/backend add -E --ignore-scripts @codemirror/commands@6.11.1 @codemirror/lang-markdown@6.5.2 @codemirror/language@6.13.1 @codemirror/state@6.7.6 @codemirror/view@6.43.15 mathlive@0.111.4`.

Dependency resolution aligned the new editor graph on the exact versions above after strict compilation exposed duplicate nominal CodeMirror types. No global override was introduced. `@idambox/math-markdown` is linked with `workspace:*` to reuse the existing safe renderer.

## Amendment 1: Strapi's design system (approved 2026-11-15)

Record: `docs/contract-gaps/lms-admin-authoring-extensions-amendment-1.md`. Checked 2026-11-15 against npm registry metadata.

| Package | Version | Published (UTC) | Maintainers | Licence | Repository | Install scripts |
|---|---|---|---|---|---|---|
| `@strapi/design-system` | `2.2.3` | 2026-07-13 | `pierreburgy`, `aurelsicoko`, `alexandrebodin`, `convly` (Strapi) | MIT | `github.com/strapi/design-system` | None (build, lint and test scripts only) |
| `@strapi/icons` | `2.2.3` | 2026-07-13 | the same Strapi maintainers | MIT | `github.com/strapi/design-system` | None (build and icon-generation scripts only) |

Both are the exact versions `@strapi/admin@5.51.0` pins and were already in the lockfile, so the admin bundle keeps one copy. After install the lockfile resolves a single version of each. Install: `pnpm --dir apps/backend add -E --ignore-scripts @strapi/design-system@2.2.3 @strapi/icons@2.2.3`. **Keep in step with Strapi:** a Strapi upgrade moves these pins to the versions the new `@strapi/admin` pins.

## DOCX import (08-08)

Checked 2026-11-15 against npm registry metadata before installation. Exact pins; lifecycle scripts disabled during installation. All selected releases are more than fourteen days old, and each matches the major version the EdBright Portal backend uses for the same import (`saxon-js ^2.7.0`, `fast-xml-parser ^4.5.7`, `mathml-to-latex ^1.8.0`).

| Package | Version | Published (UTC) | Maintainers | Licence | Repository | Install scripts |
|---|---|---|---|---|---|---|
| `saxon-js` | `2.7.0` | 2024-10-17 | `saxonica-owner`, `ndw`, `ond1` (Saxonica) | Saxonica SaxonJS licence 1.0 (see below) | `saxonica.com` (binary distribution, no public repository) | None |
| `fast-xml-parser` | `4.5.7` | 2026-07-02 | `amitgupta` | MIT | `github.com/NaturalIntelligence/fast-xml-parser` | None (lint, test, bundle only) |
| `mathml-to-latex` | `1.8.0` | 2026-06-10 | `asnunes` | MIT | `github.com/asnunes/mathml-to-latex` | None (build, lint, test only) |

New transitive packages: `@xmldom/xmldom@0.9.12` (MIT, 2026-08-21, `github.com/xmldom/xmldom`) for `mathml-to-latex`, and `strnum@1.1.2` (MIT, 2025-02-26, `github.com/NaturalIntelligence/strnum`) for `fast-xml-parser`. `saxon-js` depends on `axios`, which resolves to the `axios@1.18.1` already in the lockfile for `@strapi/admin`; no new HTTP client enters the graph. `fast-xml-parser` 5.x (5.12.1, published 2026-11-13) was not taken: it is under fourteen days old and a major version ahead of the ported code.

Purpose: `saxon-js` runs the precompiled OMML-to-MathML stylesheet (`omml2mml.sef.json`) ported with the import, `fast-xml-parser` reads WordprocessingML parts, and `mathml-to-latex` turns the MathML into the LaTeX the math-markdown renderer shows.

**Operator note, SaxonJS licence.** SaxonJS is free of charge but not open source. Its licence allows copying for execution and redistribution in binary form as part of an application, provided the copyright notice and disclaimer are reproduced in the distribution's documentation, and it forbids reverse engineering, decompilation and disassembly. The EdBright Portal already ships it for the same purpose. A distribution of IdamBox that includes the backend must carry the Saxonica notice (`node_modules/saxon-js/LICENSE.txt`) in its third-party notices.

**Network.** The import must run the stylesheet with no external resource resolution (threat T-08-16): no `fetch`, `document()` or `xsl:include` of a remote URI. The backend tests' process-wide fetch trap refuses any such call.

Install: `pnpm --dir apps/backend add -E --ignore-scripts saxon-js@2.7.0 fast-xml-parser@4.5.7 mathml-to-latex@1.8.0`.
