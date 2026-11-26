import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, it } from 'vitest';

/** Terms the voice guide (docs/guides/lms-voice-guide.md) keeps out of Student and Tutor copy (P14-04). */
// Keycloak is matched case-sensitively: the lowercase provider id 'keycloak' is an identifier, not copy.
const banned = [/Keycloak/, /best[ -]effort/i, /authori[sz]ation service/i, /saved state/i, /session name/i, /first 25\b/i];
const root = join(__dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'generated' || name === 'auth' && dir.endsWith('lib') ? [] : sources(path);
    return /\.(tsx|ts)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Rendered copy: string literals and JSX text, with comments removed. */
function copyOf(text: string): string[] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const literals = [...code.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map(match => match[1] ?? match[2] ?? match[3] ?? '');
  const jsxText = [...code.matchAll(/>([^<>{}]+)</g)].map(match => match[1]);
  return [...literals, ...jsxText];
}

it('keeps system and implementation terms out of rendered copy', () => {
  const hits = sources(root).flatMap(file => copyOf(readFileSync(file, 'utf8'))
    .filter(copy => banned.some(term => term.test(copy)))
    .map(copy => `${relative(root, file)}: ${copy.trim()}`));
  expect(hits).toEqual([]);
});
