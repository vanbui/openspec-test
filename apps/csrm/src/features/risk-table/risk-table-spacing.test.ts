import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/*
 * 18-UI-REVIEW U-10 (18-UI-SPEC Spacing Scale, the direction's §3.9): the risk table's surfaces space on the scale's 4px
 * and 8px steps, never 6px. Icon to text is xs (gap-1); a label to its field is sm (gap-2).
 */
describe('the risk table’s surfaces use the spacing scale (U-10)', () => {
  it('has no 6px gap in any of its UI modules', () => {
    const offScale = readdirSync(__dirname)
      .filter((name) => name.endsWith('.tsx') && !name.endsWith('.test.tsx'))
      .flatMap((name) => readFileSync(resolve(__dirname, name), 'utf8').split('\n').map((line, index) => ({ name, line, index })))
      .filter(({ line }) => /(^|[\s'"`])gap-1\.5($|[\s'"`])/.test(line))
      .map(({ name, index }) => `${name}:${index + 1}`);
    expect(offScale, 'gap-1.5 sites').toEqual([]);
  });
});
