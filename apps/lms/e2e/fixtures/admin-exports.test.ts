// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { csvRows, unzipWorkbook, workbookRows } from './admin-exports';

function zip(entries: Record<string, string>, method = 8) {
  const locals: Buffer[] = [], directory: Buffer[] = []; let offset = 0;
  for (const [name, value] of Object.entries(entries)) {
    const filename = Buffer.from(name), content = Buffer.from(value), compressed = method === 8 ? deflateRawSync(content) : content;
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(method, 8);
    local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(content.length, 22); local.writeUInt16LE(filename.length, 26);
    locals.push(local, filename, compressed);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50); central.writeUInt16LE(method, 10);
    central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(content.length, 24); central.writeUInt16LE(filename.length, 28); central.writeUInt32LE(offset, 42);
    directory.push(central, filename); offset += local.length + filename.length + compressed.length;
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(entries).length, 8); end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(Buffer.concat(directory).length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...directory, end]);
}
describe('download file inspection', () => {
  it('keeps CSV header order, empty trailing cells, escaped quotes and multiline feedback', () => {
    expect(csvRows('\uFEFFid,feedback,score\r\na,"quoted ""text"",\nnext",\r\n')).toEqual([['id', 'feedback', 'score'], ['a', 'quoted "text",\nnext', '']]);
    expect(csvRows('"feedback\r",value\r\n')).toEqual([['feedback\r', 'value']]);
    expect(() => csvRows('a,"broken')).toThrow('Unclosed');
  });
  it.each([0, 8])('reads method %s central directory entries and metadata', method => {
    const entries = { 'xl/worksheets/sheet1.xml': '<worksheet/>', 'docProps/core.xml': '<creator>fixture</creator>' };
    expect(Object.fromEntries(unzipWorkbook(zip(entries, method)))).toEqual(entries);
  });
  it('rejects missing, truncated, oversized, encrypted and unsupported ZIP entries', () => {
    expect(() => unzipWorkbook(Buffer.from('bad'))).toThrow();
    const original = zip({ 'sheet.xml': 'content' });
    expect(() => unzipWorkbook(original.subarray(0, -10))).toThrow();
    for (const [position, value, width] of [[8, 1, 2], [10, 99, 2], [24, 129 * 1024 * 1024, 4], [42, original.length, 4]] as const) {
      const data = Buffer.from(original), central = data.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
      if (width === 2) data.writeUInt16LE(value, central + position); else data.writeUInt32LE(value, central + position);
      expect(() => unzipWorkbook(data)).toThrow();
    }
  });
  it('reads shared/inline strings, sparse cells, numeric instants, escapes and empty cells', () => {
    const parts = new Map([
      ['xl/sharedStrings.xml', '<sst><si><t>first &amp; second</t></si><si><r><t>rich </t></r><r><t>text</t></r></si></sst>'],
      ['xl/worksheets/sheet1.xml', '<worksheet><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>&apos;=literal&#10;text</t></is></c><c r="D1"><v>46357.999</v></c><c r="E1"/></row><row r="2"><c r="B2" t="s"><v>1</v></c></row></worksheet>'],
    ]);
    expect(workbookRows(parts, 5)).toEqual([['first & second', '', "'=literal\ntext", '46357.999', ''], ['', 'rich text', '', '', '']]);
    expect(() => workbookRows(new Map(), 1)).toThrow('Missing');
  });
});
