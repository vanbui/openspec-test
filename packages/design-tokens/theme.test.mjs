import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// Compile with the consumer's installed toolchain without adding dependencies.
const consumerRequire = createRequire(new URL('../../apps/csrm/package.json', import.meta.url));
const tailwindRequire = createRequire(consumerRequire.resolve('@tailwindcss/postcss'));
const postcss = tailwindRequire('postcss');
const tailwind = consumerRequire('@tailwindcss/postcss');
const sans = 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const mono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
const fontVariables = {
  '--font-jakarta-latin-ext': sans,
  '--font-jakarta-vietnamese': sans,
  '--font-jakarta': sans,
  '--font-instrument-latin-ext': sans,
  '--font-instrument': sans,
  '--font-plex-mono-latin-ext': mono,
  '--font-plex-mono-vietnamese': mono,
  '--font-plex-mono': mono,
};

function readTheme(name) {
  const css = readFileSync(new URL(`./${name}.css`, import.meta.url), 'utf8');
  return { css, root: postcss.parse(css) };
}

function properties(root) {
  const values = new Map();
  root.walkDecls(/^--/, declaration => {
    assert.ok(!values.has(declaration.prop), `Duplicate ${declaration.prop}`);
    values.set(declaration.prop, declaration.value);
  });
  return values;
}

test('LMS build selection defaults only when unset and accepts exact supported names', async () => {
  const { resolveLmsTheme } = await import('./theme.mjs');
  for (const [input, expected] of [
    [undefined, 'edbright'],
    ['edbright', 'edbright'],
    ['bproton', 'bproton'],
  ]) {
    assert.equal(resolveLmsTheme(input), expected);
  }
});

test('invalid LMS build selections fail with allowed names and no input disclosure', async () => {
  const { resolveLmsTheme } = await import('./theme.mjs');
  for (const input of [
    '', ' ', '\t\n', 'EdBright', 'BPROTON', ' edbright', 'bproton ', 'unknown',
    'private-value'.repeat(1000), null, false, 0, {}, [],
    { toString() { throw new Error('must not coerce configuration'); } },
  ]) {
    assert.throws(() => resolveLmsTheme(input), error => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /IDAMBOX_LMS_THEME/);
      assert.match(error.message, /edbright/);
      assert.match(error.message, /bproton/);
      assert.ok(error.message.length < 100);
      if (typeof input === 'string' && input.trim() && !['bproton ', ' edbright'].includes(input)) {
        assert.ok(!error.message.includes(input));
      }
      return true;
    });
  }
});

test('theme names expose the existing package CSS exports', async () => {
  const { LMS_THEME_NAMES, LMS_THEME_CSS_PATHS } = await import('./theme.mjs');
  assert.deepEqual(LMS_THEME_NAMES, ['edbright', 'bproton']);
  assert.deepEqual(LMS_THEME_CSS_PATHS, {
    edbright: '@idambox/design-tokens/edbright.css',
    bproton: '@idambox/design-tokens/bproton.css',
  });
  const { exports } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  for (const name of LMS_THEME_NAMES) {
    assert.equal(exports[`./${name}.css`], `./${name}.css`);
  }
  assert.equal(exports['./theme'], './theme.mjs');
});

test('each theme is scoped to its html selector and EdBright adds only the eight font inputs', () => {
  const bproton = readTheme('bproton');
  const edbright = readTheme('edbright');
  for (const [name, { root }] of [['bproton', bproton], ['edbright', edbright]]) {
    const rules = root.nodes.filter(node => node.type !== 'comment');
    assert.equal(rules.length, 1);
    assert.equal(rules[0].type, 'rule');
    assert.equal(rules[0].selector, `html[data-theme="${name}"]`);
    assert.ok(rules[0].nodes.every(node => ['decl', 'comment'].includes(node.type)));
    assert.equal(rules[0].nodes.find(node => node.prop === 'color-scheme')?.value, 'light');
  }
  const expected = [...properties(bproton.root).keys(), ...Object.keys(fontVariables)].sort();
  assert.deepEqual([...properties(edbright.root).keys()].sort(), expected);
});

test('EdBright supplies system font families without font loading or source asset references', () => {
  const { css, root } = readTheme('edbright');
  const values = properties(root);
  for (const [name, stack] of Object.entries(fontVariables)) assert.equal(values.get(name), stack);
  assert.doesNotMatch(css, /url\s*\(|@font-face|linotte|edalas-dylan|\$LMS_SOURCE|assets\/fonts|\.(?:woff2?|ttf|otf)\b/i);
});

test('EdBright preserves approved palette, radius calculations and defined motion values', () => {
  const values = properties(readTheme('edbright').root);
  // Fixed approved-theme observations; tests need no source checkout at execution.
  for (const [name, expected] of Object.entries({
    '--background': 'oklch(1 0 0)',
    '--foreground': 'oklch(0.141 0.005 285.823)',
    '--primary': 'oklch(0.52 0.15 152.76)',
    '--primary-foreground': 'oklch(0.986 0.031 120.757)',
    '--muted': 'oklch(0.967 0.001 286.375)',
    '--muted-foreground': 'oklch(0.552 0.016 285.938)',
    '--border': 'oklch(0.92 0.004 286.32)',
    '--accent-foreground': 'oklch(0.21 0.006 285.885)',
    '--destructive': 'oklch(0.52 0.20 27.325)',
    '--focus-ring': 'oklch(0.52 0.15 152.76)',
    '--sidebar': 'oklch(0.985 0 0)',
    '--chart-1': 'oklch(0.871 0.15 154.449)',
    '--chart-2': 'oklch(0.723 0.219 149.579)',
    '--radius': '0.65rem',
    '--radius-sm': 'calc(var(--radius) - 4px)',
    '--radius-md': 'calc(var(--radius) - 2px)',
    '--radius-lg': 'var(--radius)',
    '--duration-base': '300ms',
    '--duration-slow': '500ms',
    '--duration-slower': '600ms',
    '--ease-standard': 'cubic-bezier(0.4, 0, 0.2, 1)',
  })) assert.equal(values.get(name), expected, name);
  // All semantic aliases must resolve within EdBright, with no missing inputs or cycles.
  function checkAliases(name, seen = new Set()) {
    assert.ok(values.has(name), `Missing alias ${name}`);
    assert.ok(!seen.has(name), `Cyclic alias ${name}`);
    for (const [, target] of values.get(name).matchAll(/var\((--[\w-]+)\)/g)) {
      checkAliases(target, new Set([...seen, name]));
    }
  }
  for (const name of values.keys()) checkAliases(name);
});

test('approved contrast definitions preserve aliases, other CSS bytes and empty exceptions', () => {
  const replacements = {
    '--primary': 'oklch(0.52 0.15 152.76)',
    '--focus-ring': 'oklch(0.52 0.15 152.76)',
    '--success': 'oklch(0.43 0.11 150.069)',
    '--destructive': 'oklch(0.52 0.20 27.325)',
  };
  const repository = fileURLToPath(new URL('../../', import.meta.url));
  const atHead = name => execFileSync('git', ['show', `HEAD:packages/design-tokens/${name}`], {
    cwd: repository, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const { css, root } = readTheme('edbright');
  const values = properties(root);
  let expectedCss = atHead('edbright.css').toString('utf8');
  const baseline = properties(postcss.parse(expectedCss));
  for (const [name, expected] of Object.entries(replacements)) {
    assert.equal(values.get(name), expected, name);
    const definition = `${name}: ${baseline.get(name)};`;
    assert.equal(expectedCss.split(definition).length, 2, `Unique definition ${name}`);
    expectedCss = expectedCss.replace(definition, `${name}: ${expected};`);
  }
  assert.equal(css, expectedCss, 'Only the four approved definition values may change');

  function resolve(name, seen = new Set()) {
    assert.ok(values.has(name), `Missing token ${name}`);
    assert.ok(!seen.has(name), `Cyclic alias ${name}`);
    return values.get(name).replace(/var\((--[\w-]+)\)/g, (_, source) =>
      resolve(source, new Set([...seen, name])));
  }
  for (const [name, original] of baseline) {
    if (!original.includes('var(')) continue;
    assert.equal(values.get(name), original, `Unchanged alias ${name}`);
    const source = original.match(/^var\((--[\w-]+)\)$/)?.[1];
    if (source) assert.equal(resolve(name), resolve(source), `Resolved alias ${name}`);
  }
  for (const name of ['bproton.css', 'semantic.css']) {
    assert.deepEqual(readFileSync(new URL(`./${name}`, import.meta.url)), atHead(name),
      `${name} must remain byte-identical to HEAD`);
  }
  const fixture = readFileSync(new URL('./fixtures/theme.spec.ts', import.meta.url), 'utf8');
  const conflicts = fixture.match(/const knownConflicts = \{([^}]+)\};/)?.[1];
  assert.ok(conflicts, 'Expected the fixture conflict lists');
  assert.match(conflicts, /\bedbright:\s*\[\s*\]/, 'EdBright has no contrast exceptions');
});

test('compiled EdBright font utilities and preflight resolve first to system families', async () => {
  // Resolve Tailwind's import explicitly from the existing consumer installation;
  // the two theme imports stay relative to this in-memory package entry.
  const tailwindCss = consumerRequire.resolve('tailwindcss/index.css').replaceAll('\\', '/');
  const entry = `@import "${tailwindCss}" source(none);
    @import "./edbright.css";
    @import "./semantic.css";
    @source inline("font-sans font-display font-mono");`;
  const result = await postcss([tailwind({ optimize: false })]).process(entry, {
    from: fileURLToPath(new URL('./font-check.css', import.meta.url)),
  });
  const themeValues = properties(readTheme('edbright').root);
  const defaults = new Map();
  result.root.walkDecls(/^--/, declaration => {
    if (!themeValues.has(declaration.prop)) defaults.set(declaration.prop, declaration.value);
  });
  const values = new Map([...defaults, ...themeValues]);
  function substitute(value, seen = new Set()) {
    return value.replace(/var\((--[\w-]+)(?:,\s*[^()]*)?\)/g, (_, name) => {
      assert.ok(values.has(name), `Unresolved font input ${name}`);
      assert.ok(!seen.has(name), `Cyclic font input ${name}`);
      return substitute(values.get(name), new Set([...seen, name]));
    }).replace(/\s+/g, ' ').trim();
  }
  for (const [selector, stack] of [['.font-sans', sans], ['.font-display', sans], ['.font-mono', mono]]) {
    const declarations = [];
    result.root.walkRules(selector, rule => {
      rule.walkDecls('font-family', declaration => declarations.push(declaration.value));
    });
    assert.equal(declarations.length, 1, `Expected compiled ${selector}`);
    assert.ok(substitute(declarations[0]).startsWith(stack), selector);
  }
  const preflight = [];
  const preflightMono = [];
  result.root.walkRules(rule => {
    if (rule.selector.includes('html') || /\b(?:code|kbd|samp|pre)\b/.test(rule.selector)) {
      rule.walkDecls('font-family', declaration => {
        (rule.selector.includes('html') ? preflight : preflightMono).push(declaration.value);
      });
    }
  });
  assert.equal(preflight.length, 1, 'Expected preflight html font');
  assert.equal(preflightMono.length, 1, 'Expected preflight code font');
  assert.ok(substitute(preflight[0]).startsWith(sans));
  assert.ok(substitute(preflightMono[0]).startsWith(mono));
});
