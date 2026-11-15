import * as zlib from 'zlib';
import { describe, it } from "node:test";
import { expect } from "./expect";
import { buildDocx, buildSimpleDocx, type DocxPackageSpec } from '../../../src/lms/docx/docx-writer';
import { writeZip, type ZipEntryInput } from '../../../src/lms/docx/zip-writer';
interface ParsedZipEntry {
    name: string;
    crc32: number;
    compressedSize: number;
    uncompressedSize: number;
    localHeaderOffset: number;
    data: Buffer;
}
function findEocd(buffer: Buffer): {
    offset: number;
} {
    const offset = buffer.length - 22;
    const signature = buffer.readUInt32LE(offset);
    if (signature !== 0x06054b50) {
        throw new Error('EOCD signature not found at buffer.length - 22');
    }
    return { offset };
}
function parseZipEntries(buffer: Buffer): ParsedZipEntry[] {
    const { offset: eocdOffset } = findEocd(buffer);
    const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
    const centralDirectorySize = buffer.readUInt32LE(eocdOffset + 12);
    const centralDirectoryOffset = buffer.readUInt32LE(eocdOffset + 16);
    const entries: ParsedZipEntry[] = [];
    let cursor = centralDirectoryOffset;
    for (let i = 0; i < totalEntries; i++) {
        const signature = buffer.readUInt32LE(cursor);
        if (signature !== 0x02014b50) {
            throw new Error(`bad central directory signature at entry ${i}`);
        }
        const crc32Value = buffer.readUInt32LE(cursor + 16);
        const compressedSize = buffer.readUInt32LE(cursor + 20);
        const uncompressedSize = buffer.readUInt32LE(cursor + 24);
        const nameLength = buffer.readUInt16LE(cursor + 28);
        const extraLength = buffer.readUInt16LE(cursor + 30);
        const commentLength = buffer.readUInt16LE(cursor + 32);
        const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
        const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);
        const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
        const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
        const data = buffer.subarray(dataStart, dataStart + compressedSize);
        entries.push({ name, crc32: crc32Value, compressedSize, uncompressedSize, localHeaderOffset, data });
        cursor += 46 + nameLength + extraLength + commentLength;
    }
    expect(cursor - centralDirectoryOffset).toBe(centralDirectorySize);
    return entries;
}
function readPart(docxBuffer: Buffer, partName: string): string {
    const entries = parseZipEntries(docxBuffer);
    const entry = entries.find((e) => e.name === partName);
    if (!entry) {
        throw new Error(`part not found: ${partName}`);
    }
    return entry.data.toString('utf8');
}
describe('writeZip — byte determinism', () => {
    it('produces identical buffers for identical input across separate calls', () => {
        const entries: ZipEntryInput[] = [
            { name: 'a.txt', data: Buffer.from('hello world') },
            { name: 'dir/b.xml', data: Buffer.from('<x/>') },
        ];
        const first = writeZip(entries);
        const second = writeZip(entries.map((e) => ({ name: e.name, data: Buffer.from(e.data) })));
        expect(first.equals(second)).toBe(true);
    });
    it('is not sensitive to Date.now() — two calls a tick apart still match', () => {
        const entries: ZipEntryInput[] = [{ name: 'x.txt', data: Buffer.from('same bytes') }];
        const a = writeZip(entries);
        const b = writeZip(entries);
        expect(a).toEqual(b);
    });
});
describe('writeZip — structural layout', () => {
    it('starts with a local file header signature', () => {
        const buffer = writeZip([{ name: 'only.txt', data: Buffer.from('x') }]);
        expect(buffer.readUInt32LE(0)).toBe(0x04034b50);
    });
    it('places the EOCD as the last 22 bytes with self-consistent fields', () => {
        const entries: ZipEntryInput[] = [
            { name: 'one.txt', data: Buffer.from('one') },
            { name: 'two.txt', data: Buffer.from('two-two') },
            { name: 'three.txt', data: Buffer.from('') },
        ];
        const buffer = writeZip(entries);
        const eocdOffset = buffer.length - 22;
        expect(buffer.readUInt32LE(eocdOffset)).toBe(0x06054b50);
        const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
        const centralDirectorySize = buffer.readUInt32LE(eocdOffset + 12);
        const centralDirectoryOffset = buffer.readUInt32LE(eocdOffset + 16);
        const commentLength = buffer.readUInt16LE(eocdOffset + 20);
        expect(totalEntries).toBe(entries.length);
        expect(commentLength).toBe(0);
        expect(centralDirectoryOffset + centralDirectorySize).toBe(eocdOffset);
        const parsed = parseZipEntries(buffer);
        expect(parsed.map((e) => e.name)).toEqual(['one.txt', 'two.txt', 'three.txt']);
    });
    it('writes fixed DOS date 0x0021 / time 0x0000 for every entry (1980-01-01 00:00:00)', () => {
        const buffer = writeZip([{ name: 'a', data: Buffer.from('a') }]);
        expect(buffer.readUInt16LE(10)).toBe(0x0000);
        expect(buffer.readUInt16LE(12)).toBe(0x0021);
    });
    it('records method 0 (stored) with compressedSize === uncompressedSize', () => {
        const data = Buffer.from('deterministic payload, stored verbatim');
        const buffer = writeZip([{ name: 'p.bin', data }]);
        const [entry] = parseZipEntries(buffer);
        expect(entry.compressedSize).toBe(data.length);
        expect(entry.uncompressedSize).toBe(data.length);
        expect(entry.data.equals(data)).toBe(true);
    });
    it('rejects an entry count over 0xFFFF without emitting ZIP64', () => {
        const entries: ZipEntryInput[] = Array.from({ length: 0x10000 }, (_, i) => ({
            name: `f${i}`,
            data: Buffer.alloc(0),
        }));
        expect(() => writeZip(entries)).toThrow();
    });
});
describe('writeZip — CRC-32', () => {
    it('matches zlib.crc32 for a known payload', () => {
        const data = Buffer.from('123456789');
        const buffer = writeZip([{ name: 'crc.txt', data }]);
        const [entry] = parseZipEntries(buffer);
        const crcFn = (zlib as unknown as {
            crc32?: (input: Buffer) => number;
        }).crc32;
        expect(typeof crcFn).toBe('function');
        expect(entry.crc32 >>> 0).toBe((crcFn as (input: Buffer) => number)(data) >>> 0);
    });
});
describe('buildDocx — package shape', () => {
    const minimalSpec: DocxPackageSpec = {
        blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'text', text: 'Hello' }] } }],
    };
    it('starts with the ZIP local file header signature PK\\x03\\x04', () => {
        const buffer = buildDocx(minimalSpec);
        expect(buffer.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    });
    it('contains every required OOXML part name', () => {
        const buffer = buildDocx(minimalSpec);
        const names = parseZipEntries(buffer).map((e) => e.name);
        expect(names).toEqual(expect.arrayContaining([
            '[Content_Types].xml',
            '_rels/.rels',
            'word/document.xml',
            'word/_rels/document.xml.rels',
            'word/styles.xml',
            'docProps/core.xml',
            'docProps/app.xml',
        ]));
    });
    it('emits a media part for each non-external image and skips external ones', () => {
        const spec: DocxPackageSpec = {
            blocks: [
                {
                    kind: 'paragraph',
                    paragraph: { runs: [{ kind: 'image', relationshipId: 'rId10' }] },
                },
            ],
            media: [
                { relationshipId: 'rId10', target: 'media/image1.png', data: Buffer.from([1, 2, 3]) },
                {
                    relationshipId: 'rId11',
                    target: 'https://example.com/external.png',
                    data: Buffer.alloc(0),
                    external: true,
                },
            ],
        };
        const buffer = buildDocx(spec);
        const names = parseZipEntries(buffer).map((e) => e.name);
        expect(names).toContain('word/media/image1.png');
        expect(names).not.toContain('word/media/https://example.com/external.png');
        const contentTypes = readPart(buffer, '[Content_Types].xml');
        expect(contentTypes).toContain('Extension="png"');
        expect(contentTypes).toContain('Override PartName="/word/document.xml"');
        const rels = readPart(buffer, 'word/_rels/document.xml.rels');
        expect(rels).toContain('Id="rId10"');
        expect(rels).toContain('Target="media/image1.png"');
        expect(rels).toContain('Id="rId11"');
        expect(rels).toContain('TargetMode="External"');
    });
    it('declares the required OOXML namespaces on w:document', () => {
        const buffer = buildDocx(minimalSpec);
        const doc = readPart(buffer, 'word/document.xml');
        for (const ns of [
            'xmlns:w=',
            'xmlns:r=',
            'xmlns:m=',
            'xmlns:wp=',
            'xmlns:a=',
            'xmlns:pic=',
            'xmlns:v=',
            'xmlns:mc=',
            'xmlns:w14=',
        ]) {
            expect(doc).toContain(ns);
        }
    });
    it('writes deterministic bytes across repeated builds of the same spec', () => {
        const first = buildDocx(minimalSpec);
        const second = buildDocx(minimalSpec);
        expect(first.equals(second)).toBe(true);
    });
    it('declares the OPC content type of every part it writes', () => {
        const contentTypes = readPart(buildDocx(minimalSpec), '[Content_Types].xml');
        for (const [partName, contentType] of [
            ['/word/document.xml', 'wordprocessingml.document.main+xml'],
            ['/word/styles.xml', 'wordprocessingml.styles+xml'],
            ['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'],
            ['/docProps/app.xml', 'extended-properties+xml'],
        ]) {
            expect(contentTypes).toContain(`PartName="${partName}"`);
            expect(contentTypes).toContain(contentType);
        }
    });
    it('emits a numbering part, relationship and content type only when a list item exists', () => {
        const withoutList = buildDocx(minimalSpec);
        expect(parseZipEntries(withoutList).map((e) => e.name)).not.toContain('word/numbering.xml');
        expect(readPart(withoutList, '[Content_Types].xml')).not.toContain('numbering');
        const withList = buildDocx({
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'text', text: 'item' }], listItem: true } }],
        });
        expect(parseZipEntries(withList).map((e) => e.name)).toContain('word/numbering.xml');
        expect(readPart(withList, '[Content_Types].xml')).toContain('wordprocessingml.numbering+xml');
        expect(readPart(withList, 'word/_rels/document.xml.rels')).toContain('Target="numbering.xml"');
        expect(readPart(withList, 'word/numbering.xml')).toContain('w:numId="1"');
    });
    it('makes every emitted part reachable from a package or document relationship', () => {
        const buffer = buildDocx(minimalSpec);
        const packageRels = readPart(buffer, '_rels/.rels');
        expect(packageRels).toContain('Target="word/document.xml"');
        expect(packageRels).toContain('Target="docProps/core.xml"');
        expect(packageRels).toContain('Target="docProps/app.xml"');
        expect(packageRels).toContain('metadata/core-properties');
        expect(packageRels).toContain('extended-properties');
        expect(readPart(buffer, 'word/_rels/document.xml.rels')).toContain('Target="styles.xml"');
    });
});
describe('buildDocx — run rendering fragments', () => {
    it('emits <w:b/> for a bold text run', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'text', text: 'bold', bold: true }] } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<w:b/>');
    });
    it('emits a w:sym element with uppercase 4-digit hex w:char', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'sym', font: 'Wingdings', charCode: 0xf0fe }] } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<w:sym w:font="Wingdings" w:char="F0FE"/>');
    });
    it('wraps a display omml run in <m:oMathPara>', () => {
        const spec: DocxPackageSpec = {
            blocks: [
                {
                    kind: 'paragraph',
                    paragraph: { runs: [{ kind: 'omml', xml: '<m:r><m:t>x</m:t></m:r>', display: true }] },
                },
            ],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<m:oMathPara><m:oMath><m:r><m:t>x</m:t></m:r></m:oMath></m:oMathPara>');
    });
    it('does not wrap an inline (non-display) omml run in m:oMathPara', () => {
        const spec: DocxPackageSpec = {
            blocks: [
                {
                    kind: 'paragraph',
                    paragraph: { runs: [{ kind: 'omml', xml: '<m:r><m:t>y</m:t></m:r>', display: false }] },
                },
            ],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<m:oMath><m:r><m:t>y</m:t></m:r></m:oMath>');
        expect(doc).not.toContain('m:oMathPara');
    });
    it('emits r:embed with the given relationship id for an image run', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'image', relationshipId: 'rId42' }] } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('r:embed="rId42"');
    });
    it('emits a legacy VML picture referencing r:id for an imageVml run', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'imageVml', relationshipId: 'rId7' }] } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<w:pict>');
        expect(doc).toContain('r:id="rId7"');
    });
    it('escapes & < > " in text content', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'text', text: `A & B < C > "D"` }] } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('A &amp; B &lt; C &gt; &quot;D&quot;');
        expect(doc).not.toContain('A & B');
    });
    it('carries xml:space="preserve" on a leading-space text run', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'text', text: '  leading space' }] } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('xml:space="preserve"');
    });
    it('carries xml:space="preserve" on a trailing-space text run', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'text', text: 'trailing space  ' }] } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('xml:space="preserve"');
    });
    it('does not carry xml:space="preserve" on a plain text run', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'text', text: 'no leading or trailing space' }] } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).not.toContain('xml:space="preserve"');
    });
    it('emits <w:br/> for a break run', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'break' }] } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<w:br/>');
    });
    it('wraps inserted runs in <w:ins> keeping <w:t> for the visible text', () => {
        const spec: DocxPackageSpec = {
            blocks: [
                {
                    kind: 'paragraph',
                    paragraph: { runs: [{ kind: 'inserted', runs: [{ kind: 'text', text: 'added' }] }] },
                },
            ],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<w:ins');
        expect(doc).toContain('<w:t>added</w:t>');
    });
    it('wraps deleted runs in <w:del> using <w:delText> instead of <w:t>', () => {
        const spec: DocxPackageSpec = {
            blocks: [
                {
                    kind: 'paragraph',
                    paragraph: { runs: [{ kind: 'deleted', runs: [{ kind: 'text', text: 'removed' }] }] },
                },
            ],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<w:del');
        expect(doc).toContain('<w:delText>removed</w:delText>');
        expect(doc).not.toContain('<w:t>removed</w:t>');
    });
    it('emits mc:AlternateContent with a Choice and a Fallback branch', () => {
        const spec: DocxPackageSpec = {
            blocks: [
                {
                    kind: 'paragraph',
                    paragraph: {
                        runs: [
                            {
                                kind: 'alternateContent',
                                choice: [{ kind: 'text', text: 'choice-text' }],
                                fallback: [{ kind: 'text', text: 'fallback-text' }],
                            },
                        ],
                    },
                },
            ],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<mc:AlternateContent>');
        expect(doc).toContain('<mc:Choice');
        expect(doc).toContain('choice-text');
        expect(doc).toContain('<mc:Fallback>');
        expect(doc).toContain('fallback-text');
    });
    it('wraps sdt runs in <w:sdt><w:sdtContent>', () => {
        const spec: DocxPackageSpec = {
            blocks: [
                {
                    kind: 'paragraph',
                    paragraph: { runs: [{ kind: 'sdt', runs: [{ kind: 'text', text: 'sdt-text' }] }] },
                },
            ],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<w:sdt>');
        expect(doc).toContain('<w:sdtContent>');
        expect(doc).toContain('sdt-text');
    });
    it('emits <w:numPr> for a list-item paragraph', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'text', text: 'item' }], listItem: true } }],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<w:numPr>');
    });
    it('flattens a table into w:tbl / w:tr / w:tc containing paragraphs', () => {
        const spec: DocxPackageSpec = {
            blocks: [
                {
                    kind: 'table',
                    table: {
                        rows: [[[{ runs: [{ kind: 'text', text: 'cell-1' }] }], [{ runs: [{ kind: 'text', text: 'cell-2' }] }]]],
                    },
                },
            ],
        };
        const doc = readPart(buildDocx(spec), 'word/document.xml');
        expect(doc).toContain('<w:tbl>');
        expect(doc).toContain('<w:tr>');
        expect(doc).toContain('<w:tc>');
        expect(doc).toContain('cell-1');
        expect(doc).toContain('cell-2');
    });
    it('writes extraParts verbatim as additional zip entries', () => {
        const spec: DocxPackageSpec = {
            blocks: [{ kind: 'paragraph', paragraph: { runs: [{ kind: 'text', text: 'x' }] } }],
            extraParts: [{ name: 'word/glossary/document.xml', data: Buffer.from('<glossary/>') }],
        };
        const buffer = buildDocx(spec);
        const names = parseZipEntries(buffer).map((e) => e.name);
        expect(names).toContain('word/glossary/document.xml');
        expect(readPart(buffer, 'word/glossary/document.xml')).toBe('<glossary/>');
    });
});
describe('buildSimpleDocx', () => {
    it('builds a valid docx package from plain text paragraphs', () => {
        const buffer = buildSimpleDocx(['First paragraph.', 'Second paragraph.']);
        expect(buffer.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
        const doc = readPart(buffer, 'word/document.xml');
        expect(doc).toContain('First paragraph.');
        expect(doc).toContain('Second paragraph.');
    });
    it('is byte-deterministic', () => {
        const a = buildSimpleDocx(['same input']);
        const b = buildSimpleDocx(['same input']);
        expect(a.equals(b)).toBe(true);
    });
});
