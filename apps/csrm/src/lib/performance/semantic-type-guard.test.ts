import { readFileSync, readdirSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * The semantic type guard (Phase 22 review F MD-02; Phase 18 WR-13). The theme's @theme block
 * (packages/design-tokens/semantic.css) defines only these type utilities: text-button, text-heading-sm,
 * text-heading-md, text-heading-lg, text-wordmark and text-display. `--text-caption` and `--text-body` are CSS
 * variables, not utilities, so Tailwind emits nothing for `text-caption`, `text-body` or `text-heading-2`, and the
 * text renders at the inherited size. Captions use `text-xs`, body text `text-sm`, and section headings
 * `text-heading-sm`. No module under app/ or src/ may write one of the undefined classes. Tests and declarations
 * are not read.
 */

const webRoot = process.cwd();
/** A class word naming a type role the theme defines no utility for (not a `--text-…` variable or `text-brand-…`). */
const UNDEFINED_TYPE_UTILITY = /(?<![\w-])text-(?:caption|body|heading-\d)(?![\w-])/;

function walk(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = resolve(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const sourceModules = [resolve(webRoot, 'app'), resolve(webRoot, 'src')]
  .flatMap((root) => walk(root))
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.endsWith('.d.ts'));

describe('semantic type guard', () => {
  it('reads the web source', () => {
    expect(sourceModules.length).toBeGreaterThan(100);
  });

  it('writes no type utility the theme does not define in any module of app/ or src/', () => {
    const violations = sourceModules.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .flatMap((line, index) => (UNDEFINED_TYPE_UTILITY.test(line) ? [`${relative(webRoot, file).split(sep).join('/')}:${index + 1}`] : [])),
    );
    expect(violations).toEqual([]);
  });

  it('recognises the classes it refuses, and not a variable or a defined utility', () => {
    for (const undefinedClass of ['className="text-caption text-foreground"', "'text-body font-medium'", 'text-heading-2']) {
      expect(UNDEFINED_TYPE_UTILITY.test(undefinedClass), undefinedClass).toBe(true);
    }
    for (const defined of ['text-xs', 'text-sm', 'text-heading-sm', 'var(--text-caption)', '--text-body', 'text-brand-caption', 'text-body-secondary']) {
      expect(UNDEFINED_TYPE_UTILITY.test(defined), defined).toBe(false);
    }
  });
});
