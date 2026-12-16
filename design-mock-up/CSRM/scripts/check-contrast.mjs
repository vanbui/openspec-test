// Reads the light and dark tokens from src/app/globals.css and checks every
// text/background pairing the app uses against WCAG 2.2 AA:
// 4.5:1 for text, 3:1 for non-text (borders of fields, focus ring, chart marks).
// Run: pnpm contrast
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(fileURLToPath(new URL('../src/app/globals.css', import.meta.url)), 'utf8');

function block(selector) {
  const start = css.indexOf(`${selector} {`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const out = {};
  for (const m of css.slice(open + 1, close).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)) out[m[1]] = m[2];
  return out;
}

const themes = { light: block("[data-theme='light']"), dark: block("[data-theme='dark']") };

const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(1 + i, 3 + i), 16) / 255);
const lum = (h) => {
  const [r, g, b] = rgb(h).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// [foreground, background, minimum, where it is used]
const text = 4.5;
const ui = 3;
const pairs = [
  ['ink', 'paper', text, 'body text'],
  ['ink', 'card', text, 'text on cards'],
  ['ink-2', 'paper', text, 'secondary text'],
  ['ink-2', 'card', text, 'secondary text on cards'],
  ['ink-2', 'inset', text, 'text on inset panels'],
  ['muted', 'paper', text, 'labels, meta'],
  ['muted', 'card', text, 'labels on cards'],
  ['accent', 'paper', text, 'links'],
  ['accent', 'card', text, 'links on cards'],
  ['accent', 'accent-soft', text, 'next-step card text'],
  ['ink', 'accent-soft', text, 'next-step heading'],
  ['ink-2', 'accent-soft', text, 'next-step body'],
  // muted is never placed on accent-soft or inset: those use ink-2 (see NextStep, RadioCards)
  ['accent-ink', 'accent', text, 'primary button'],
  ['white', 'danger-solid', text, 'danger button'],
  ['selection-ink', 'selection-bg', text, 'text selection'],
  ['field', 'card', ui, 'field borders'],
  ['field', 'paper', ui, 'field borders on paper'],
  ['accent', 'card', ui, 'focus ring'],
  ['accent', 'paper', ui, 'focus ring on paper'],
  ...['info', 'success', 'warning', 'danger', 'neutral'].flatMap((t) => [
    [`${t}-fg`, `${t}-bg`, text, `${t} badge`],
    [`${t}-fg`, 'card', text, `${t} text on cards`],
    [`${t}-fg`, 'paper', text, `${t} text on paper`],
  ]),
  ...['low', 'moderate', 'high', 'critical'].flatMap((r) => [
    [`risk-${r}-fg`, `risk-${r}-bg`, text, `${r} rating badge and matrix cell`],
    [`risk-${r}-fg`, 'card', text, `${r} rating text on cards`],
  ]),
];

let failures = 0;
for (const [name, t] of Object.entries(themes)) {
  t.white = '#ffffff';
  console.log(`\n${name}`);
  for (const [fg, bg, min, use] of pairs) {
    if (!t[fg] || !t[bg]) {
      console.log(`  ?    ${fg} on ${bg}: token missing`);
      failures++;
      continue;
    }
    const r = ratio(t[fg], t[bg]);
    const ok = r >= min;
    if (!ok) failures++;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${r.toFixed(2).padStart(5)} ≥ ${min}  ${fg} on ${bg}  (${use})`);
  }
}
console.log(failures ? `\n${failures} pairing(s) below the minimum.` : '\nEvery pairing meets WCAG 2.2 AA.');
process.exit(failures ? 1 : 0);
