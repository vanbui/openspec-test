import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { needsNeutraliser, NEUTRALISER_MARK, sanitizeSpreadsheetCell, stripNeutraliserMark } from './neutralise';

/*
 * 18-13 (the Orchestrator Confirmation; T-18-38): the web's neutraliser is Phase 19's own module, byte for byte, so a copy
 * from the risk table neutralises exactly as an export does, and a paste strips exactly what an import strips.
 */

describe('the web neutraliser is Strapi’s, byte for byte', () => {
  it('equals apps/backend/src/platform/spreadsheets/neutralise.ts', () => {
    const web = readFileSync(resolve(process.cwd(), 'src/lib/spreadsheets/neutralise.ts'));
    const strapi = readFileSync(resolve(process.cwd(), '../backend/src/platform/spreadsheets/neutralise.ts'));
    expect(web.equals(strapi)).toBe(true);
  });

  it('marks a formula and round-trips it', () => {
    expect(NEUTRALISER_MARK).toBe("'");
    expect(sanitizeSpreadsheetCell('=1+1')).toBe("'=1+1");
    expect(stripNeutraliserMark(sanitizeSpreadsheetCell('=1+1'))).toBe('=1+1');
    for (const value of ['=SUM(A1)', '+1', '-2', '@x', '\t=x', ' =x', "'=x", '＝1', 'plain', "'quoted", '']) {
      expect(stripNeutraliserMark(sanitizeSpreadsheetCell(value)), value).toBe(value);
    }
  });

  it('leaves plain text unmarked', () => {
    expect(needsNeutraliser('Payroll files')).toBe(false);
    expect(sanitizeSpreadsheetCell('Payroll files')).toBe('Payroll files');
    expect(stripNeutraliserMark("'plain")).toBe("'plain");
  });
});
