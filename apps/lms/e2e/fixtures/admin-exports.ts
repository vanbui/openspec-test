import { inflateRawSync } from 'node:zlib';

export type ExportKind = 'roster' | 'gradebook' | 'results';
export type AdminExports = {
  classId: string; emptyClassId: string; exactClassId: string; overClassId: string;
  foreignClassId: string; nonOperationalClassId: string; academicPeriod: string; academicPeriodId: string; instant: string; feedback: string; sentinels: string[];
  studentIds: string[]; workIds: string[]; attemptIds: string[];
};
export type ExportControl = { mode?: 'normal' | 'delayed' | 'error'; release?: boolean; failAppend?: boolean; disabled?: boolean };
export type ExportEvidence = {
  memory: { rss: number; heapUsed: number; heapTotal: number; external: number; arrayBuffers: number; lifetimeMaxRssBytes: number };
  events: { requestId: string; payload: { format: string; rowCount: number } }[];
  transfers: { requestId: string; chunks: number; bytes: number; auditedBeforeBytes: boolean; completed: boolean; cancelled: boolean }[];
};
export const headers = {
  roster: ['studentId', 'studentName', 'yearLevel', 'campus', 'classId', 'className', 'academicPeriod', 'enrolmentId', 'lifecycleStatus'],
  gradebook: ['studentId', 'studentName', 'classId', 'className', 'academicPeriod', 'workId', 'workTitle', 'workType', 'dueAt', 'submissionStatus', 'releaseStatus', 'score', 'maxScore', 'publishedAt', 'feedback'],
  results: ['studentId', 'studentName', 'classId', 'className', 'academicPeriod', 'workId', 'workTitle', 'workType', 'attemptId', 'submittedAt', 'releaseStatus', 'score', 'maxScore', 'publishedAt', 'feedback'],
} satisfies Record<ExportKind, string[]>;

/** Read quoted CSV cells, including embedded commas, escaped quotes and newlines. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(c === '\n' ? cell.replace(/\r$/, '') : cell); cell = '';
      if (c === '\n') { rows.push(row); row = []; }
    } else cell += c;
  }
  if (quoted) throw new Error('Unclosed CSV quote.');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Inspect the central directory, then inflate only stored/deflated entries with explicit bounds. */
export function unzipWorkbook(bytes: Buffer): Map<string, string> {
  let end = bytes.length - 22;
  for (; end >= Math.max(0, bytes.length - 65557); end--) if (bytes.readUInt32LE(end) === 0x06054b50) break;
  if (end < 0 || bytes.readUInt32LE(end) !== 0x06054b50) throw new Error('Missing ZIP directory.');
  if (bytes.readUInt16LE(end + 4) || bytes.readUInt16LE(end + 6)) throw new Error('Split ZIP refused.');
  const count = bytes.readUInt16LE(end + 10), directorySize = bytes.readUInt32LE(end + 12);
  let at = bytes.readUInt32LE(end + 16), inflated = 0;
  const stop = at + directorySize, result = new Map<string, string>();
  if (stop > end) throw new Error('Invalid ZIP directory bounds.');
  for (let index = 0; index < count; index++) {
    if (at + 46 > stop || bytes.readUInt32LE(at) !== 0x02014b50) throw new Error('Invalid ZIP entry.');
    const flags = bytes.readUInt16LE(at + 8), method = bytes.readUInt16LE(at + 10);
    const compressed = bytes.readUInt32LE(at + 20), size = bytes.readUInt32LE(at + 24);
    const nameSize = bytes.readUInt16LE(at + 28), extra = bytes.readUInt16LE(at + 30), comment = bytes.readUInt16LE(at + 32);
    const offset = bytes.readUInt32LE(at + 42), name = bytes.subarray(at + 46, at + 46 + nameSize).toString();
    inflated += size;
    if (inflated > 128 * 1024 * 1024 || flags & 1 || ![0, 8].includes(method) || result.has(name)) throw new Error('Unsupported ZIP entry.');
    if (offset + 30 > bytes.length || bytes.readUInt32LE(offset) !== 0x04034b50) throw new Error('Invalid local ZIP header.');
    const start = offset + 30 + bytes.readUInt16LE(offset + 26) + bytes.readUInt16LE(offset + 28);
    if (start + compressed > at) throw new Error('Invalid ZIP data bounds.');
    const data = bytes.subarray(start, start + compressed);
    const value = method === 8 ? inflateRawSync(data, { maxOutputLength: Math.max(1, size) }) : data;
    if (value.length !== size) throw new Error('Invalid inflated ZIP size.');
    result.set(name, value.toString('utf8')); at += 46 + nameSize + extra + comment;
  }
  if (at !== stop) throw new Error('Invalid ZIP directory length.');
  return result;
}
const decodeXml = (value: string) => value.replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n: string) => String.fromCodePoint(n[0]!.toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const textNodes = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => decodeXml(m[1]!)).join('');

export function workbookRows(parts: Map<string, string>, width: number): string[][] {
  const strings = [...(parts.get('xl/sharedStrings.xml') ?? '').matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m => textNodes(m[1]!));
  const sheet = parts.get('xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error('Missing export worksheet.');
  return [...sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(row => {
    const cells = Array<string>(width).fill('');
    for (const match of row[1]!.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const reference = /\br="([A-Z]+)\d+"/.exec(match[1]!);
      if (!reference) throw new Error('Missing cell reference.');
      let column = 0;
      for (const letter of reference[1]!) column = column * 26 + letter.charCodeAt(0) - 64;
      const body = match[2] ?? '', value = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? '';
      cells[column - 1] = /\bt="s"/.test(match[1]!) ? strings[Number(value)]! : /\bt="inlineStr"/.test(match[1]!) ? textNodes(body) : decodeXml(value);
    }
    return cells;
  });
}
