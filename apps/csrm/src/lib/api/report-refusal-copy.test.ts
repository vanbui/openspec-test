import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LIST_FILTER_NOT_RECOGNISED, listFilterRefusal, reportRecordsRefusal, staleLinkRefusal } from './report-refusal-copy';

/* 21-UI-SPEC §11, family Z1 (pilot amendment 8), verbatim. */
describe('family Z (21-UI-SPEC §11; pilot amendment 8)', () => {
  it('reads a refused queue or register filter value as the filtered error, blocked', () => {
    expect(LIST_FILTER_NOT_RECOGNISED).toBe('One of these filters isn’t recognised.');
    expect(listFilterRefusal(400, 'LIST_FILTER_INVALID')).toEqual({ kind: 'blocked', message: 'One of these filters isn’t recognised.' });
    expect(listFilterRefusal(400)).toEqual({ kind: 'blocked', message: 'One of these filters isn’t recognised.' });
  });

  it('keeps the list’s own retryable error for anything else', () => {
    for (const status of [undefined, 500, 502, 503, 504]) expect(listFilterRefusal(status), String(status)).toEqual({ kind: 'retryable' });
    expect(listFilterRefusal(400, 'REPORT_RECORDS_QUERY_INVALID')).toEqual({ kind: 'retryable' });
  });

  it('lives outside the shared first-load refusal module and imports no value from it (form 15)', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/lib/api/report-refusal-copy.ts'), 'utf8');
    expect(source).not.toMatch(/from '\.\/refusal-copy'/);
    expect(source).not.toMatch(/^['"]use (client|server)['"]/m);
    expect(source).not.toMatch(/from 'zod'/);
    const shared = readFileSync(resolve(process.cwd(), 'src/lib/api/refusal-copy.ts'), 'utf8');
    expect(shared).not.toContain('One of these filters isn’t recognised.');
  });
});

/* 21-10 (Z1; ruling 13; pilot amendments 8 and 9): the drill-down's refusal beside the list filter's. */
describe('family Z’s drill-down refusal (21-10)', () => {
  const staleLink = 'This link doesn’t match a figure any more. Go back to Cycle times and choose the figure again.';

  it('reads a refused drill-down parameter as the stale link, blocked, with the way back to its report', () => {
    for (const reason of ['REPORT_RECORDS_QUERY_INVALID', undefined, null] as const) {
      expect(reportRecordsRefusal(400, reason, 'Cycle times'), String(reason)).toEqual({ kind: 'blocked', state: 'stale-link', message: staleLink, action: 'Back to Cycle times' });
    }
    expect(staleLinkRefusal('Risk trend')).toEqual({
      kind: 'blocked',
      state: 'stale-link',
      message: 'This link doesn’t match a figure any more. Go back to Risk trend and choose the figure again.',
      action: 'Back to Risk trend',
    });
  });

  it('reads any 403 as the Reports permission state, whatever its body says (ruling 13)', () => {
    for (const reason of [undefined, null, 'REPORT_RECORDS_QUERY_INVALID'] as const) {
      expect(reportRecordsRefusal(403, reason, 'Cycle times'), String(reason)).toEqual({ kind: 'blocked', state: 'permission', message: 'You don’t have access to reports' });
    }
  });

  it('keeps the retryable state for anything else', () => {
    for (const status of [undefined, 500, 502, 503, 504]) expect(reportRecordsRefusal(status, undefined, 'Cycle times'), String(status)).toEqual({ kind: 'retryable' });
    expect(reportRecordsRefusal(400, 'LIST_FILTER_INVALID', 'Cycle times')).toEqual({ kind: 'retryable' });
    // The list filter's refusal is unchanged beside it.
    expect(listFilterRefusal(400)).toEqual({ kind: 'blocked', message: 'One of these filters isn’t recognised.' });
  });

  it('keeps the drill-down’s words out of the shared first-load refusal module (form 15)', () => {
    const shared = readFileSync(resolve(process.cwd(), 'src/lib/api/refusal-copy.ts'), 'utf8');
    expect(shared).not.toContain('This link doesn’t match a figure any more.');
  });
});
