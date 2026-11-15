# Shared design tokens

Import `@idambox/design-tokens/bproton.css` and/or `edbright.css` and set
`data-theme="bproton"` or `data-theme="edbright"` on `<html>`. Theme values are
scoped to that selector. `@idambox/design-tokens/semantic.css` contains Tailwind
v4 `@theme inline` mappings: utilities require an application build with Tailwind.
A browser cannot consume that mapping file directly. The isolated fixture loads
the two package theme files and uses their custom properties through plain CSS
`var()` references; it contains no copied theme values.

`@idambox/design-tokens/bproton-brand.css` is the opt-in BProton brand layer
from the brand pack's `09-Tailwind` folder. It contains the `text-brand-*` type
scale, the `type-*`, `bp-*` and `btn*` components, the brand animations,
and `max-w-content`/`max-w-grid`. Import it after `bproton.css`
and `semantic.css`, and only for brand surfaces. Product screens follow
`docs/design/csrm-design-direction.md` §3.10–3.11 instead (see §3.15).

The `./theme` export validates the build-time `IDAMBOX_LMS_THEME` selection,
defaulting to EdBright and accepting exactly `edbright` or `bproton`. The consumer
sets the document attribute at build time. There is no runtime theme picker.

EdBright's sans and display inputs resolve to
`ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.
Its mono inputs use the system monospace stack. No source font asset is copied,
referenced or manifested. Source colours and their documented semantic aliases
remain in `edbright.css`.

BProton's production families and fallback order remain in `semantic.css`, with
the font inputs supplied by CSRM's `next/font/local` build. The static fixture has
no font loader and deliberately uses system sans for its BProton samples. It
asserts typography size/line-height tokens and geometry that do not depend on
that loader, and asserts that those font inputs remain undefined. BProton's
rendered brand fonts are proven by CSRM's own
`apps/csrm/e2e/design-system-conformance.spec.ts`, not this fixture.

## Isolated conformance fixture

From the repository root:

```sh
node --check packages/design-tokens/fixtures/serve.mjs
pnpm_config_verify_deps_before_run=false pnpm --dir packages/design-tokens exec playwright test --config fixtures/playwright.config.ts --list
```

The list must contain exactly four tests: both themes at 375×812 and 1440×900.
The orchestrator runs the actual browser checks with:

```sh
pnpm_config_verify_deps_before_run=false pnpm --dir packages/design-tokens exec playwright test --config fixtures/playwright.config.ts
```

Each configuration load creates an isolated `test-results/themes-*` directory in
this package, covered by the existing repository `test-results/` ignore rule.
It holds the JSON results, per-test evidence attachments, and failure captures
and traces. Evidence records CSS SHA-256 digests, browser version, viewport,
computed tokens/typography, all seven semantic contrast pairs, request failures
and the full axe result (including incomplete checks). Preserve the run directory
with its revision/tree information when recording orchestrator evidence.

The server binds only `127.0.0.1:3419`. It accepts GET requests for exactly
`/themes.html`, `/bproton.css` and `/edbright.css`; every other raw target or method
receives 404. It does not decode/normalize paths, walk directories or serve the
Tailwind mapping, source checkout, fonts or dependency files. Tests abort and fail
requests outside that same allowlist, fail every font request and require all
three expected files to load successfully. No source scripts run.

The browser checks await `document.fonts.ready`, check token completeness,
computed system stacks, typography sizes, radii, control height, responsive
overflow and visible keyboard focus. Contrast uses an sRGB canvas to resolve
browser colours (including OKLCH), then WCAG relative luminance: 4.5:1 for ordinary
text and 3:1 for the focus ring against its surface. The canvas quantizes colours
to 8-bit sRGB; unrounded measured ratios are attached. Axe runs WCAG 2 A/AA,
2.1 A/AA and 2.2 AA checks without disabling contrast.

## Approved EdBright contrast correction

The four approved definitions resolve the five EdBright contrast exceptions; see
[the approved contrast record](../../docs/contract-gaps/lms-shell-edbright-contrast.md).
Both themes pass all seven measured pairs with no axe contrast exclusion. The
browser run on 2026-11-11 (Chromium, 375x812 and 1440x900) measured these
EdBright ratios, and axe reported no violation in either theme:

| Pair | Measured ratio | Required |
| --- | ---: | ---: |
| Primary foreground / primary | 4.89:1 | 4.5:1 |
| Success / success background | 5.48:1 | 4.5:1 |
| Warning / warning background | 5.54:1 | 4.5:1 |
| Destructive / destructive background | 5.54:1 | 4.5:1 |
| Focus ring / surface | 5.06:1 | 3:1 |

BProton is unchanged. The CSRM visual matrix captured before and after the
change (36 cells, byte for byte) is identical.

Raw colour exemptions are limited to the two theme-definition CSS files (see
`packages/eslint-config/semantic-styles.mjs`). The fixture adds no feature-code
exemption. It neither changes token inputs nor substitutes for the frozen CSRM
visual gate: before any future token input change, preserve the frozen before
screenshots, then obtain unchanged after captures/diffs before a token commit.
Accessibility, computed rendering, CSRM conformance and the plan's standing
regression gates require orchestrator evidence; static discovery alone does not
complete those gates.
