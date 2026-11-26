import { describe, expect, it, vi } from 'vitest';

import { excelSerial, headerKey, mapPaste, readClipboardTable, writeClipboardRange, type PasteGridColumn, type PasteGridRow } from './risk-table-clipboard';

/*
 * 18-13 (18-UI-SPEC §3.6, §12 X2; D-18, D-19; research Answer 5; T-18-37, T-18-38): the clipboard's exact formats, the
 * inert reading of pasted HTML, and the paste's placement by position, by header and by risk number.
 */

describe('excelSerial (research Answer 5)', () => {
  it('is Office’s serial of the calendar date, never a local Date', () => {
    expect(excelSerial('2026-11-30')).toBe(46356);
    expect(excelSerial('1900-03-01')).toBe(61);
    expect(excelSerial('2028-02-29')).toBe(46812);
  });
});

describe('writeClipboardRange (D-18)', () => {
  const headers = ['Risk number', 'Risk statement', 'Target date', 'Risk owner'];
  const rows = [
    [{ text: 'RSK-2026-AAAAAA' }, { text: 'Files\tcould be "altered"' }, { date: '2026-11-30' }, { text: 'Jane Doe' }],
    [{ text: 'RSK-2026-BBBBBB' }, { text: '=SUM(A1)' }, null, { text: 'Bob Doe' }],
  ];

  it('writes Excel’s tab-separated text: quoted fields, doubled quotes, CRLF row ends, dd/mm/yyyy dates', () => {
    const { text } = writeClipboardRange({ headers, rows, includeHeader: false });
    expect(text).toBe('RSK-2026-AAAAAA\t"Files\tcould be ""altered"""\t30/11/2026\tJane Doe\r\nRSK-2026-BBBBBB\t\'=SUM(A1)\t\tBob Doe\r\n');
  });

  it('writes the header row only for whole columns', () => {
    expect(writeClipboardRange({ headers, rows, includeHeader: true }).text.split('\r\n')[0]).toBe('Risk number\tRisk statement\tTarget date\tRisk owner');
    const { html } = writeClipboardRange({ headers, rows, includeHeader: true });
    expect(html).toContain('<tr><th style="mso-number-format:\'\\@\'">Risk number</th>');
    expect(writeClipboardRange({ headers, rows, includeHeader: false }).html).not.toContain('<th');
  });

  it('writes an Office HTML table: dates with x:num and dd/mm/yyyy, text as \\@, escaped and neutralised', () => {
    const { html } = writeClipboardRange({ headers, rows, includeHeader: false });
    expect(html.startsWith('<html xmlns:x="urn:schemas-microsoft-com:office:excel"><body><table><tr>')).toBe(true);
    expect(html).toContain('<td x:num="46356" style="mso-number-format:\'dd\\/mm\\/yyyy\'">30/11/2026</td>');
    expect(html).toContain('<td style="mso-number-format:\'\\@\'">Files\tcould be &quot;altered&quot;</td>');
    expect(html).toContain('<td style="mso-number-format:\'\\@\'">&#39;=SUM(A1)</td>');
    expect(html).toContain('<td style="mso-number-format:\'\\@\'"></td>');
    expect(html.endsWith('</table></body></html>')).toBe(true);
  });

  it('neutralises a formula in both flavours (T-18-38)', () => {
    const { text, html } = writeClipboardRange({ headers: ['Risk statement'], rows: [[{ text: '=SUM(A1)' }], [{ text: '+1' }], [{ text: '@x' }]], includeHeader: false });
    expect(text).toBe("'=SUM(A1)\r\n'+1\r\n'@x\r\n");
    expect(html).not.toMatch(/>=SUM/);
    expect(html).toContain('&#39;=SUM(A1)');
  });

  it('escapes markup so a copied value can never become HTML', () => {
    const { html } = writeClipboardRange({ headers: ['Risk statement'], rows: [[{ text: '<img src=x onerror=alert(1)> & co' }]], includeHeader: false });
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; co');
    expect(html).not.toContain('<img');
  });
});

describe('readClipboardTable (research Answer 5; T-18-37)', () => {
  it('reads Excel’s tab-separated text first, with quoted tabs, line breaks and doubled quotes', () => {
    const text = 'a\t"b\tc"\t"line one\r\nline two"\r\n"say ""hi"""\t\t3\r\n';
    expect(readClipboardTable({ text, html: '<table><tr><td>ignored</td></tr></table>' })).toEqual([
      ['a', 'b\tc', 'line one\r\nline two'],
      ['say "hi"', '', '3'],
    ]);
  });

  it('pads ragged rows into a rectangle', () => {
    expect(readClipboardTable({ text: 'a\tb\nc' })).toEqual([['a', 'b'], ['c', '']]);
  });

  it('reads only cell text from HTML when no text flavour is present, and runs nothing in it', () => {
    const ran = vi.fn();
    (globalThis as unknown as { __pasteRan: () => void }).__pasteRan = ran;
    const html = '<html><body><script>window.__pasteRan()</script><table><tr><th>Risk statement</th><td onclick="window.__pasteRan()">x</td></tr>'
      + '<tr><td><img src="x" onerror="window.__pasteRan()">Files <b>altered</b></td><td><svg onload="window.__pasteRan()"></svg>B</td></tr></table></body></html>';
    const table = readClipboardTable({ text: '', html });
    expect(table).toEqual([['Risk statement', 'x'], ['Files altered', 'B']]);
    expect(ran).not.toHaveBeenCalled();
    expect(document.body.innerHTML).not.toContain('onerror');
  });

  it('is null when the clipboard holds no cells (X2)', () => {
    expect(readClipboardTable({ text: '', html: '' })).toBeNull();
    expect(readClipboardTable({ text: '\r\n\t\r\n' })).toBeNull();
    expect(readClipboardTable({ html: '<p>no table</p>' })).toBeNull();
    expect(readClipboardTable({})).toBeNull();
  });
});

describe('mapPaste (D-19)', () => {
  const editable = () => true;
  const columns: PasteGridColumn[] = [
    { key: 'riskNumber', header: 'Risk number', names: [], identifier: true, writable: () => false },
    { key: 'riskStatement', header: 'Risk statement', names: ['riskStatement', 'Risk statement', 'Statement'], identifier: false, writable: editable },
    { key: 'decision', header: 'Decision', names: [], identifier: false, writable: () => false },
    { key: 'inherentRating', header: 'Inherent rating', names: ['inherentRating', 'Inherent rating'], identifier: false, writable: editable },
    { key: 'treatmentOwner', header: 'Suggested treatment owner', names: ['treatmentOwner', 'Treatment owner', 'Suggested treatment owner'], identifier: false, writable: (rowId) => rowId !== 'r2' },
  ];
  const rows: PasteGridRow[] = [{ id: 'r1', riskNumber: 'RSK-1' }, { id: 'r2', riskNumber: 'RSK-2' }];

  /*
   * 18-REVIEW WD-04: a paste keyed by risk number resolves against every active risk the read served, so a risk the view's
   * filter, search or `changes=1` hides still takes its cells; only a number no active risk holds reads X2's unknown line.
   */
  it('places a risk number the view hides but the read serves, and names only a number no active risk holds (WD-04)', () => {
    const numbered: PasteGridRow[] = [...rows, { id: 'r3', riskNumber: 'RSK-3' }];
    const mapping = mapPaste({
      table: [['Risk number', 'Risk statement'], ['RSK-3', 'Hidden but real'], ['RSK-9', 'Not a risk']],
      activeCell: { rowId: 'r1', columnKey: 'riskStatement' },
      columns,
      rows,
      numbered,
    });
    expect(mapping.mode).toBe('riskNumber');
    expect(mapping.placements).toEqual([{ target: { rowId: 'r3' }, columnKey: 'riskStatement', raw: 'Hidden but real' }]);
    expect(mapping.unknownRiskNumbers).toEqual(['RSK-9']);
  });

  it('places by position from the active cell, skipping and listing read-only cells, rows past the end as new risks', () => {
    const mapping = mapPaste({ table: [['A', 'x', 'high'], ['B', 'y', 'low'], ['C', 'z', '']], activeCell: { rowId: 'r1', columnKey: 'riskStatement' }, columns, rows });
    expect(mapping.mode).toBe('position');
    expect([mapping.rows, mapping.columns]).toEqual([3, 3]);
    expect(mapping.placements).toEqual([
      { target: { rowId: 'r1' }, columnKey: 'riskStatement', raw: 'A' },
      { target: { rowId: 'r1' }, columnKey: 'inherentRating', raw: 'high' },
      { target: { rowId: 'r2' }, columnKey: 'riskStatement', raw: 'B' },
      { target: { rowId: 'r2' }, columnKey: 'inherentRating', raw: 'low' },
      { target: { newIndex: 1 }, columnKey: 'riskStatement', raw: 'C' },
      { target: { newIndex: 1 }, columnKey: 'inherentRating', raw: '' },
    ]);
    expect(mapping.skippedHeaders).toEqual(['Decision']);
    expect(mapping.skippedCells).toBe(3);
    expect(mapping.newRows).toBe(1);
  });

  it('places by header when the first row names visible columns, case and spacing ignored', () => {
    const mapping = mapPaste({ table: [['  risk STATEMENT ', 'treatment_owner'], ['A', 'Jane Doe'], ['B', 'Bob Doe']], activeCell: { rowId: 'r1', columnKey: 'inherentRating' }, columns, rows });
    expect(mapping.mode).toBe('headers');
    expect([mapping.rows, mapping.columns]).toEqual([2, 2]);
    expect(mapping.placements).toEqual([
      { target: { rowId: 'r1' }, columnKey: 'riskStatement', raw: 'A' },
      { target: { rowId: 'r1' }, columnKey: 'treatmentOwner', raw: 'Jane Doe' },
      { target: { rowId: 'r2' }, columnKey: 'riskStatement', raw: 'B' },
    ]);
    expect(mapping.skippedHeaders).toEqual(['Suggested treatment owner']);
    expect(headerKey(' Treatment-Owner ')).toBe('treatmentowner');
  });

  it('places by risk number when a Risk number column is among the headers; an unknown number is an error', () => {
    const mapping = mapPaste({ table: [['Risk number', 'Statement'], ['rsk-2', 'Second'], ['RSK-9', 'Nowhere'], ['', 'Brand new']], activeCell: { rowId: 'r1', columnKey: 'riskNumber' }, columns, rows });
    expect(mapping.mode).toBe('riskNumber');
    expect(mapping.placements).toEqual([
      { target: { rowId: 'r2' }, columnKey: 'riskStatement', raw: 'Second' },
      { target: { newIndex: 1 }, columnKey: 'riskStatement', raw: 'Brand new' },
    ]);
    expect(mapping.unknownRiskNumbers).toEqual(['RSK-9']);
    expect(mapping.newRows).toBe(1);
  });

  it('reads a first row that is not all headers as values, by position', () => {
    expect(mapPaste({ table: [['Risk statement', 'high']], activeCell: { rowId: 'r1', columnKey: 'riskStatement' }, columns, rows }).mode).toBe('position');
  });

  it('fills every selected cell of the active column with one pasted value (D-16)', () => {
    const mapping = mapPaste({
      table: [['Jane Doe']],
      activeCell: { rowId: 'r1', columnKey: 'treatmentOwner' },
      columns,
      rows,
      selected: [{ rowId: 'r1', columnId: 'treatmentOwner' }, { rowId: 'r2', columnId: 'treatmentOwner' }, { rowId: 'r1', columnId: 'riskStatement' }],
    });
    expect(mapping.placements).toEqual([{ target: { rowId: 'r1' }, columnKey: 'treatmentOwner', raw: 'Jane Doe' }]);
    expect(mapping.skippedHeaders).toEqual(['Suggested treatment owner']);
  });
});
