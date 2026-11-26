import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { checkSemanticStyles } from '@idambox/eslint-config/semantic-styles';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const file = 'apps/csrm/src/features/style-fixture.tsx';
function scan(files) {
  const result = spawnSync(process.execPath, ['scripts/lms/check-semantic-styles.mjs', '--stdin'], {
    cwd: repository, input: JSON.stringify(files), encoding: 'utf8',
  });
  return { ...result, summary: result.stdout.trim() ? JSON.parse(result.stdout) : null };
}

test('CLI rejects a forbidden feature utility through the shared rule', () => {
  const result = scan({ [file]: 'export const view = <div className="hover:bg-red-500" />;' });
  assert.equal(result.status, 1);
  assert.equal(result.summary.violations, 1);
  assert.match(result.stderr, /style-fixture.tsx:1:.*bg-red-500/);
});

const negative = {
  'responsive and state variants': '<div className="md:focus-visible:text-blue-700/80" />',
  'white and black palette': '<div className="bg-white text-black" />',
  'clsx conditional branch': 'clsx("p-4", active && "border-green-500")',
  'cn object key': 'cn({ "hover:ring-rose-600": active })',
  'cva variants': 'cva("p-4", { variants: { tone: { bad: "bg-amber-100" } } })',
  'arbitrary hex': '<div className="bg-[#abcdef]" />',
  'arbitrary named colour': '<div className="text-[rebeccapurple]" />',
  'arbitrary rgb': '<div className="bg-[rgb(12_34_56)]" />',
  'arbitrary oklch': '<div className="text-[oklch(0.6_0.2_150)]" />',
  'arbitrary property': '<div className="[color:red]" />',
  'arbitrary property background': '<div className="[background-color:navy]" />',
  'inline hex': 'const style = { color: "#aBcD" };',
  'inline rgb': 'const style = { backgroundColor: "rgb(1, 2, 3)" };',
  'inline named colour': 'const style = { color: "rebeccapurple" };',
  'hex concatenation': 'const colour = "#" + "abcdef";',
  'utility concatenation': 'const style = "bg-" + "red-500";',
  'aliased concatenation': 'const prefix = "bg-"; const tone = "red-500"; const style = prefix + tone;',
  'template constant': 'const tone = "blue"; const style = `bg-${tone}-500`;',
  'template dynamic colour helper': 'function paint(tone) { return `bg-${tone}-500`; }',
  'concatenating colour helper': 'function paint(tone) { return "bg-" + tone; }',
  'nested helper branch': 'const paint = tone => cn(tone ? "bg-red-500" : "bg-primary");',
  'array join bypass': 'const style = ["bg", "red", "500"].join("-");',
  'aliased array join bypass': 'const parts = ["bg", "red", "500"]; const style = parts.join("-");',
  'concat helper bypass': 'const style = "bg-".concat("red-500");',
  'semantic gradient with raw colour': '<div className="bg-[linear-gradient(red,var(--surface))]" />',
  'raw named token fallback': '<div className="bg-[var(--surface,red)]" />',
  'escaped utility': 'const style = "bg-\\u0072ed-500";',
  'escaped hex': 'const style = "\\x23abcdef";',
  'css hex': '.card {\n color: #123456;\n}',
  'css named colour': '.card { color: rebeccapurple; }',
  'css colour function': '.card { background: hsl(120 50% 50%); }',
  'CSS raw custom property': '.card { --local-colour: #123; }',
  'css apply utility': '.card { @apply bg-red-500; }',
  'html class': '<main class="bg-red-500"></main>',
  'html inline colour': '<main style="color: red"></main>',
};
for (const [name, source] of Object.entries(negative)) {
  test(`negative fixture rejected: ${name}`, () => {
    const fixture = name.startsWith('css') || name.startsWith('CSS') ? file.replace('.tsx', '.css')
      : name.startsWith('html') ? file.replace('.tsx', '.html') : file;
    const result = scan({ [fixture]: source });
    assert.equal(result.status, 1, result.stdout);
    assert.ok(result.summary?.violations > 0, result.stderr);
    assert.match(result.stderr, /style-fixture\.(?:tsx|css|html):\d+: semantic-styles:/);
  });
}

const positive = {
  'semantic utilities and variants': '<div className="bg-background text-foreground hover:bg-muted border-border ring-ring fill-primary" />',
  'semantic clsx cn cva branches': 'cva(cn(clsx("bg-primary", active && "text-primary-foreground")), { variants: { tone: { quiet: "border-border" } } })',
  'arbitrary non-colour layout': '<div className="grid-cols-[1fr_2fr] w-[calc(100%-2rem)] text-[length:12px] border-[1px] ring-[3px]" />',
  'arbitrary semantic colour': '<div className="bg-[var(--background)] text-[color:var(--foreground)] ring-(--focus-ring)" />',
  'arbitrary semantic property': '<div className="[color:var(--foreground)] [background:var(--surface)]" />',
  'semantic colour wrapper': 'const style = { color: "hsl(var(--foreground))" };',
  'comments do not style features': '// bg-red-500 #abcdef\nconst style = "bg-primary";',
  'semantic alias concatenation': 'const tone = "primary"; const style = "bg-" + tone;',
  'non-colour dynamic helper': 'const width = size => `w-[${size}px]`;',
  'semantic CSS': '.card { color: var(--foreground); background: var(--surface); border: 1px solid var(--border); }',
  'semantic gradient': '<div className="bg-[linear-gradient(var(--surface),var(--background))]" />',
  'semantic colour-name token': '<div className="bg-[var(--status-red)]" />',
};
for (const [name, source] of Object.entries(positive)) {
  test(`positive fixture allowed: ${name}`, () => {
    const fixture = name === 'semantic CSS' ? file.replace('.tsx', '.css') : file;
    const result = scan({ [fixture]: source });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.summary.scanned, 1);
    assert.equal(result.summary.violations, 0);
  });
}

test('empty input cannot hide scanning zero CSRM features', () => {
  for (const files of [{}, { 'apps/lms/app/page.tsx': '<div className="bg-primary" />' },
    { 'apps/csrm/src/view.test.tsx': 'const value = "bg-red-500"' }]) {
    const result = scan(files);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No CSRM feature files scanned/);
  }
});

test('future LMS features are checked alongside required CSRM features', () => {
  const result = scan({ [file]: 'const style = "bg-primary";', 'apps/lms/app/page.tsx': '<div className="bg-red-500" />' });
  assert.equal(result.status, 1);
  assert.deepEqual(result.summary.applications, { csrm: 1, lms: 1 });
  assert.match(result.stderr, /apps\/lms\/app\/page.tsx:1:.*bg-red-500/);
});

test('only four exact theme definitions carry documented exemptions', () => {
  const definitions = ['bproton.css', 'semantic.css', 'edbright.css', 'theme.mjs'];
  const files = Object.fromEntries(definitions.map(name => [`packages/design-tokens/${name}`, 'const colour = "#123456"']));
  const result = scan({ [file]: 'const style = "bg-primary";', ...files });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.summary.exemptions.length, 4);
  assert.ok(result.summary.exemptions.every(item => item.reason.length > 0));
  const feature = scan({ [file]: 'const style = "#123456";', 'apps/csrm/app/globals.css': '.x { color: #abcdef; }' });
  assert.equal(feature.status, 1);
  assert.equal(feature.summary.violations, 2);
  assert.equal(feature.summary.exemptions.length, 0);
  assert.match(feature.stderr, /apps\/csrm\/app\/globals.css:1:.*#abcdef/);
});

test('diagnostics identify the literal line and invalid input fails closed', () => {
  const result = scan({ [file]: '\n\nconst style = "bg-red-500";' });
  assert.match(result.stderr, /style-fixture.tsx:3:.*bg-red-500/);
  const css = scan({ [file.replace('.tsx', '.css')]: '.card {\n color: #123456;\n}' });
  assert.match(css.stderr, /style-fixture.css:2:.*#123456/);
  for (const files of [{ '../outside.tsx': '' }, { [file]: null }, { [file]: 'const broken = <' }]) {
    assert.equal(scan(files).status, 1);
  }
});

test('the shared rule is available through the declared package subpath', () => {
  assert.equal(typeof checkSemanticStyles, 'function');
});

// LMS design contract (UIX-17): each check fails on a sample violation in apps/lms/src, passes on clean input,
// and never applies to CSRM.
const lmsFile = 'apps/lms/src/features/contract-fixture.tsx';
const lmsCss = 'apps/lms/src/app/contract-fixture.css';
const contractViolations = {
  'lms-font-weight utility': [lmsFile, 'export const view = <p className="font-semibold">Title</p>;', 'lms-font-weight'],
  'lms-font-weight arbitrary': [lmsFile, 'export const view = <p className="font-[650]">Title</p>;', 'lms-font-weight'],
  'lms-text-size utility': [lmsFile, 'export const view = <p className="md:text-sm">Note</p>;', 'lms-text-size'],
  'lms-text-size arbitrary': [lmsFile, 'export const view = <p className="text-[15px]">Note</p>;', 'lms-text-size'],
  'lms-arbitrary-px': [lmsFile, 'export const view = <div className="min-h-[44px]" />;', 'lms-arbitrary-px'],
  'lms-css-font-size': [lmsCss, '.note { font-size: 12px; }', 'lms-css-font-size'],
  'lms-css-font-weight literal': [lmsCss, '.note { font-weight: 500; }', 'lms-css-font-weight'],
  'lms-css-font-weight heavy token-free': [lmsCss, '.note { font-weight: bold; }', 'lms-font-weight'],
  'lms-h1-owner': [lmsFile, 'export const view = <h1 className="lms-page-title">Classes</h1>;', 'lms-h1-owner'],
  'lms-state-owner literal': [lmsFile, 'export const view = <p role="alert">Failed.</p>;', 'lms-state-owner'],
  'lms-state-owner expression': [lmsFile, 'export const view = (busy: boolean) => <p role={busy ? "status" : "alert"}>Saving…</p>;', 'lms-state-owner'],
};
for (const [name, [path, source, rule]] of Object.entries(contractViolations)) {
  test(`LMS contract rejects ${name}`, () => {
    const result = scan({ [file]: 'export const ok = "bg-primary";', [path]: source });
    assert.equal(result.status, 1, `${name} passed`);
    assert.equal(result.summary.violations, 1);
    assert.match(result.stderr, new RegExp(`${path.replace(/[.]/g, '\.')}:1: ${rule}:`));
  });
}

test('LMS contract passes clean input and the named owners', () => {
  const result = scan({
    [file]: 'export const ok = "bg-primary";',
    [lmsFile]: 'export const view = <section><h2 className="lms-section-title font-medium">Classes</h2><p role="note" className="lms-metadata min-h-[var(--lms-control-height)]">Text</p></section>;',
    [lmsCss]: '.note { font-size: var(--lms-metadata-size); font-weight: var(--lms-weight-medium); } :root { --lms-weight-medium: 500; }',
    'apps/lms/src/components/page/page-header.tsx': 'export const view = <h1 className="lms-page-title">Title</h1>;',
    'apps/lms/src/features/shell/states.tsx': 'export const view = <p role="status">Loading classes…</p>;',
    'apps/lms/src/components/ui/alert.tsx': 'export const view = <section role="alert" />;',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.summary.violations, 0);
});

test('LMS contract checks never apply to CSRM files', () => {
  const result = scan({
    [file]: 'export const view = <h1 role="alert" className="font-semibold text-sm min-h-[44px]">Title</h1>;',
    'apps/csrm/src/app/fixture.css': '.title { font-size: 12px; font-weight: 700; }',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.summary.violations, 0);
});
