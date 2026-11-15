import { describe, it } from "node:test";
import { expect } from "./expect";
import * as zlib from 'zlib';
import { DocxImportError, DocxImportErrorCode } from '../../../src/lms/docx/types';
import { openDocxZip } from '../../../src/lms/docx/zip-reader';
import { writeZip } from '../../../src/lms/docx/zip-writer';
const LOCAL_HEADER_SIZE = 30;
const CENTRAL_HEADER_SIZE = 46;
const EOCD_SIZE = 22;
const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;
function crc32(data: Buffer): number {
    const native = (zlib as unknown as {
        crc32?: (input: Buffer) => number;
    }).crc32;
    return native!(data) >>> 0;
}
function catchDocxError(fn: () => unknown): DocxImportError {
    let caught: unknown = undefined;
    try {
        fn();
    }
    catch (err) {
        caught = err;
    }
    expect(caught).toBeInstanceOf(DocxImportError);
    return caught as DocxImportError;
}
function expectDocxError(fn: () => unknown, code: DocxImportErrorCode): void {
    expect(catchDocxError(fn).code).toBe(code);
}
function eocdOffsetOf(zip: Buffer): number {
    return zip.length - EOCD_SIZE;
}
function centralDirectoryOffsetOf(zip: Buffer): number {
    return zip.readUInt32LE(eocdOffsetOf(zip) + 16);
}
function centralRecordOffsetOf(zip: Buffer, index: number): number {
    let pos = centralDirectoryOffsetOf(zip);
    for (let i = 0; i < index; i++) {
        const nameLength = zip.readUInt16LE(pos + 28);
        const extraLength = zip.readUInt16LE(pos + 30);
        const commentLength = zip.readUInt16LE(pos + 32);
        pos += CENTRAL_HEADER_SIZE + nameLength + extraLength + commentLength;
    }
    return pos;
}
function localHeaderOffsetOf(zip: Buffer, index: number): number {
    return zip.readUInt32LE(centralRecordOffsetOf(zip, index) + 42);
}
function patch(zip: Buffer, mutate: (copy: Buffer) => void): Buffer {
    const copy = Buffer.from(zip);
    mutate(copy);
    return copy;
}
interface RawZipEntry {
    name: string;
    method: number;
    stored: Buffer;
    crc: number;
    uncompressedSize: number;
    flags: number;
}
function buildRawZip(entries: readonly RawZipEntry[]): Buffer {
    const localChunks: Buffer[] = [];
    const centralChunks: Buffer[] = [];
    let localOffset = 0;
    for (const entry of entries) {
        const nameBuffer = Buffer.from(entry.name, 'utf8');
        const localHeader = Buffer.alloc(LOCAL_HEADER_SIZE);
        localHeader.writeUInt32LE(LOCAL_FILE_HEADER_SIGNATURE, 0);
        localHeader.writeUInt16LE(20, 4);
        localHeader.writeUInt16LE(entry.flags, 6);
        localHeader.writeUInt16LE(entry.method, 8);
        localHeader.writeUInt16LE(0, 10);
        localHeader.writeUInt16LE(0x21, 12);
        localHeader.writeUInt32LE(entry.crc, 14);
        localHeader.writeUInt32LE(entry.stored.length, 18);
        localHeader.writeUInt32LE(entry.uncompressedSize, 22);
        localHeader.writeUInt16LE(nameBuffer.length, 26);
        localHeader.writeUInt16LE(0, 28);
        localChunks.push(localHeader, nameBuffer, entry.stored);
        const centralHeader = Buffer.alloc(CENTRAL_HEADER_SIZE);
        centralHeader.writeUInt32LE(CENTRAL_DIRECTORY_SIGNATURE, 0);
        centralHeader.writeUInt16LE(20, 4);
        centralHeader.writeUInt16LE(20, 6);
        centralHeader.writeUInt16LE(entry.flags, 8);
        centralHeader.writeUInt16LE(entry.method, 10);
        centralHeader.writeUInt16LE(0, 12);
        centralHeader.writeUInt16LE(0x21, 14);
        centralHeader.writeUInt32LE(entry.crc, 16);
        centralHeader.writeUInt32LE(entry.stored.length, 20);
        centralHeader.writeUInt32LE(entry.uncompressedSize, 24);
        centralHeader.writeUInt16LE(nameBuffer.length, 28);
        centralHeader.writeUInt16LE(0, 30);
        centralHeader.writeUInt16LE(0, 32);
        centralHeader.writeUInt16LE(0, 34);
        centralHeader.writeUInt16LE(0, 36);
        centralHeader.writeUInt32LE(0, 38);
        centralHeader.writeUInt32LE(localOffset, 42);
        centralChunks.push(centralHeader, nameBuffer);
        localOffset += LOCAL_HEADER_SIZE + nameBuffer.length + entry.stored.length;
    }
    const centralDirectory = Buffer.concat(centralChunks);
    const eocd = Buffer.alloc(EOCD_SIZE);
    eocd.writeUInt32LE(EOCD_SIGNATURE, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralDirectory.length, 12);
    eocd.writeUInt32LE(localOffset, 16);
    eocd.writeUInt16LE(0, 20);
    return Buffer.concat([...localChunks, centralDirectory, eocd]);
}
function deflateEntry(name: string, payload: Buffer, declaredSize?: number): RawZipEntry {
    return {
        name,
        method: 8,
        stored: zlib.deflateRawSync(payload),
        crc: crc32(payload),
        uncompressedSize: declaredSize === undefined ? payload.length : declaredSize,
        flags: 0,
    };
}
const DOCUMENT_XML = Buffer.from('<w:document><w:body/></w:document>', 'utf8');
const RELS_XML = Buffer.from('<Relationships/>', 'utf8');
function validArchive(): Buffer {
    return writeZip([
        { name: 'word/document.xml', data: DOCUMENT_XML },
        { name: 'word/_rels/document.xml.rels', data: RELS_XML },
    ]);
}
describe('openDocxZip — valid archives', () => {
    it('round-trips a store-only archive: names(), has(), read()', () => {
        const zip = openDocxZip(validArchive());
        expect(zip.names()).toEqual(['word/document.xml', 'word/_rels/document.xml.rels']);
        expect(zip.has('word/document.xml')).toBe(true);
        expect(zip.has('word/styles.xml')).toBe(false);
        expect(zip.read('word/document.xml').equals(DOCUMENT_XML)).toBe(true);
        expect(zip.read('word/_rels/document.xml.rels').equals(RELS_XML)).toBe(true);
    });
    it('does not expose internal state through names()', () => {
        const zip = openDocxZip(validArchive());
        const names = zip.names();
        names.push('injected');
        expect(zip.names()).toHaveLength(2);
    });
    it('never returns a view aliasing the input buffer', () => {
        const source = validArchive();
        const zip = openDocxZip(source);
        const out = zip.read('word/document.xml');
        out.fill(0);
        expect(openDocxZip(source).read('word/document.xml').equals(DOCUMENT_XML)).toBe(true);
    });
    it('round-trips a deflate (method 8) entry', () => {
        const payload = Buffer.from('<w:document>'.concat('x'.repeat(5000), '</w:document>'), 'utf8');
        const raw = buildRawZip([deflateEntry('word/document.xml', payload)]);
        const zip = openDocxZip(raw);
        expect(zip.names()).toEqual(['word/document.xml']);
        expect(zip.read('word/document.xml').equals(payload)).toBe(true);
    });
    it('accepts an empty stored entry', () => {
        const zip = openDocxZip(writeZip([{ name: 'word/document.xml', data: Buffer.alloc(0) }]));
        expect(zip.read('word/document.xml').length).toBe(0);
    });
});
describe('openDocxZip — file size', () => {
    it('rejects a buffer larger than maxFileBytes', () => {
        expectDocxError(() => openDocxZip(validArchive(), { maxFileBytes: 16 }), 'file-too-large');
    });
});
describe('openDocxZip — EOCD location', () => {
    it('rejects an empty buffer', () => {
        expectDocxError(() => openDocxZip(Buffer.alloc(0)), 'not-a-zip');
    });
    it('rejects a truncated buffer', () => {
        expectDocxError(() => openDocxZip(validArchive().subarray(0, 10)), 'not-a-zip');
    });
    it('rejects a buffer that is a valid archive with its tail cut off', () => {
        const zip = validArchive();
        expectDocxError(() => openDocxZip(zip.subarray(0, zip.length - 5)), 'not-a-zip');
    });
    it('rejects a buffer with no EOCD signature at all', () => {
        expectDocxError(() => openDocxZip(Buffer.alloc(512, 0x41)), 'not-a-zip');
    });
    it('finds the real EOCD even when an EOCD signature is planted inside the zip comment', () => {
        const base = validArchive();
        const baseLength = base.length;
        const comment = Buffer.alloc(64, 0x2e);
        comment.writeUInt32LE(EOCD_SIGNATURE, 0);
        comment.writeUInt16LE(0xffff, 4);
        comment.writeUInt16LE(0xffff, 6);
        comment.writeUInt16LE(0xffff, 8);
        comment.writeUInt16LE(0xffff, 10);
        comment.writeUInt32LE(0xffffffff, 12);
        comment.writeUInt32LE(0xffffffff, 16);
        comment.writeUInt16LE(0xffff, 20);
        const spoofed = Buffer.concat([base, comment]);
        spoofed.writeUInt16LE(comment.length, baseLength - EOCD_SIZE + 20);
        const zip = openDocxZip(spoofed);
        expect(zip.names()).toEqual(['word/document.xml', 'word/_rels/document.xml.rels']);
        expect(zip.read('word/document.xml').equals(DOCUMENT_XML)).toBe(true);
    });
    it('rejects an EOCD whose comment length does not reach the end of the buffer', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(5, eocdOffsetOf(copy) + 20);
        });
        expectDocxError(() => openDocxZip(zip), 'not-a-zip');
    });
});
describe('openDocxZip — unsupported EOCD shapes', () => {
    it('rejects a multi-disk archive (disk number != 0)', () => {
        const zip = patch(validArchive(), (copy) => copy.writeUInt16LE(1, eocdOffsetOf(copy) + 4));
        expectDocxError(() => openDocxZip(zip), 'zip-unsupported');
    });
    it('rejects a central directory that starts on another disk', () => {
        const zip = patch(validArchive(), (copy) => copy.writeUInt16LE(1, eocdOffsetOf(copy) + 6));
        expectDocxError(() => openDocxZip(zip), 'zip-unsupported');
    });
    it('rejects an EOCD whose per-disk entry count differs from its total entry count', () => {
        const zip = patch(validArchive(), (copy) => copy.writeUInt16LE(1, eocdOffsetOf(copy) + 8));
        expectDocxError(() => openDocxZip(zip), 'zip-unsupported');
    });
    it('rejects the ZIP64 entry-count sentinel', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(0xffff, eocdOffsetOf(copy) + 8);
            copy.writeUInt16LE(0xffff, eocdOffsetOf(copy) + 10);
        });
        expectDocxError(() => openDocxZip(zip), 'zip-unsupported');
    });
    it('rejects the ZIP64 central-directory-size sentinel', () => {
        const zip = patch(validArchive(), (copy) => copy.writeUInt32LE(0xffffffff, eocdOffsetOf(copy) + 12));
        expectDocxError(() => openDocxZip(zip), 'zip-unsupported');
    });
    it('rejects the ZIP64 central-directory-offset sentinel', () => {
        const zip = patch(validArchive(), (copy) => copy.writeUInt32LE(0xffffffff, eocdOffsetOf(copy) + 16));
        expectDocxError(() => openDocxZip(zip), 'zip-unsupported');
    });
    it('rejects an entry count over the cap', () => {
        expectDocxError(() => openDocxZip(validArchive(), { maxEntries: 1 }), 'zip-too-many-entries');
    });
});
describe('openDocxZip — central directory walk', () => {
    it('rejects a central directory extending past the end of the buffer', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt32LE(copy.length - 4, eocdOffsetOf(copy) + 16);
        });
        expectDocxError(() => openDocxZip(zip), 'zip-corrupt');
    });
    it('rejects a central directory overlapping the EOCD', () => {
        const zip = patch(validArchive(), (copy) => {
            const eocd = eocdOffsetOf(copy);
            const cdOffset = copy.readUInt32LE(eocd + 16);
            copy.writeUInt32LE(eocd - cdOffset + 4, eocd + 12);
        });
        expectDocxError(() => openDocxZip(zip), 'zip-corrupt');
    });
    it('rejects a record count that does not match the EOCD', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(3, eocdOffsetOf(copy) + 8);
            copy.writeUInt16LE(3, eocdOffsetOf(copy) + 10);
        });
        expectDocxError(() => openDocxZip(zip), 'zip-corrupt');
    });
    it('rejects a walk that does not consume exactly cdSize bytes', () => {
        const zip = patch(validArchive(), (copy) => {
            const eocd = eocdOffsetOf(copy);
            copy.writeUInt32LE(copy.readUInt32LE(eocd + 12) - 4, eocd + 12);
        });
        expectDocxError(() => openDocxZip(zip), 'zip-corrupt');
    });
    it('rejects a bad central directory record signature', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt32LE(0x0a0b0c0d, centralRecordOffsetOf(copy, 0));
        });
        expectDocxError(() => openDocxZip(zip), 'zip-corrupt');
    });
    it('rejects duplicate entry names', () => {
        const zip = writeZip([
            { name: 'word/document.xml', data: DOCUMENT_XML },
            { name: 'word/document.xml', data: DOCUMENT_XML },
        ]);
        expectDocxError(() => openDocxZip(zip), 'zip-corrupt');
    });
});
describe('openDocxZip — unsupported entries', () => {
    it('rejects an unsupported compression method', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(12, centralRecordOffsetOf(copy, 0) + 10);
        });
        expectDocxError(() => openDocxZip(zip), 'zip-unsupported');
    });
    it('rejects an encrypted entry (general purpose flag bit 0)', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(0x0001, centralRecordOffsetOf(copy, 0) + 8);
        });
        expectDocxError(() => openDocxZip(zip), 'zip-unsupported');
    });
    it('rejects an entry using a data descriptor (general purpose flag bit 3)', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(0x0008, centralRecordOffsetOf(copy, 0) + 8);
        });
        expectDocxError(() => openDocxZip(zip), 'zip-unsupported');
    });
});
describe('openDocxZip — unsafe entry names', () => {
    const unsafeNames = [
        '',
        '/etc/passwd',
        'word/../../etc/passwd',
        '../document.xml',
        'word/..',
        '..',
        'word\\document.xml',
        'C:/word/document.xml',
        'c:\\word\\document.xml',
        'word/docu\u0000ment.xml',
    ];
    for (const name of unsafeNames) {
        it(`rejects the entry name ${JSON.stringify(name)}`, () => {
            const zip = writeZip([{ name, data: DOCUMENT_XML }]);
            expectDocxError(() => openDocxZip(zip), 'zip-unsafe-path');
        });
    }
    it('accepts a name that merely contains dots without a .. segment', () => {
        const zip = openDocxZip(writeZip([{ name: 'word/..document..xml', data: DOCUMENT_XML }]));
        expect(zip.has('word/..document..xml')).toBe(true);
    });
});
describe('openDocxZip — size budgets', () => {
    it('rejects a declared uncompressed size over the per-entry cap', () => {
        expectDocxError(() => openDocxZip(validArchive(), { maxEntryDecompressedBytes: 8 }), 'zip-too-large');
    });
    it('rejects a declared total over the cumulative cap', () => {
        expectDocxError(() => openDocxZip(validArchive(), {
            maxEntryDecompressedBytes: 1024,
            maxTotalDecompressedBytes: 40,
        }), 'zip-too-large');
    });
    it('rejects a lying header: a tiny declared size that inflates past the per-entry cap', () => {
        const payload = Buffer.alloc(64 * 1024, 0x41);
        const raw = buildRawZip([deflateEntry('word/document.xml', payload, 10)]);
        const zip = openDocxZip(raw, { maxEntryDecompressedBytes: 512 });
        expect(zip.has('word/document.xml')).toBe(true);
        expectDocxError(() => zip.read('word/document.xml'), 'zip-too-large');
    });
    it('rejects a cumulative ACTUAL decompressed overflow across several entries', () => {
        const payload = Buffer.alloc(200, 0x42);
        const raw = buildRawZip([
            deflateEntry('a.xml', payload, 10),
            deflateEntry('b.xml', payload, 10),
            deflateEntry('c.xml', payload, 10),
        ]);
        const zip = openDocxZip(raw, {
            maxEntryDecompressedBytes: 4096,
            maxTotalDecompressedBytes: 300,
        });
        expect(zip.read('a.xml').length).toBe(200);
        expectDocxError(() => zip.read('b.xml'), 'zip-too-large');
    });
    it('charges the cumulative budget once per entry no matter how often it is read', () => {
        const payload = Buffer.alloc(200, 0x43);
        const raw = buildRawZip([deflateEntry('a.xml', payload, 10), deflateEntry('b.xml', payload, 10)]);
        const zip = openDocxZip(raw, {
            maxEntryDecompressedBytes: 4096,
            maxTotalDecompressedBytes: 250,
        });
        const first = zip.read('a.xml');
        const second = zip.read('a.xml');
        const third = zip.read('a.xml');
        expect(first.equals(payload)).toBe(true);
        expect(second.equals(payload)).toBe(true);
        expect(third.equals(payload)).toBe(true);
        expectDocxError(() => zip.read('b.xml'), 'zip-too-large');
    });
    it('caps a single entry at the REMAINING cumulative allowance, not just the per-entry maximum', () => {
        const payload = Buffer.alloc(200, 0x48);
        const raw = buildRawZip([deflateEntry('a.xml', payload, 10), deflateEntry('b.xml', payload, 10)]);
        const zip = openDocxZip(raw, { maxEntryDecompressedBytes: 4096, maxTotalDecompressedBytes: 250 });
        expect(zip.read('a.xml').length).toBe(200);
        const error = catchDocxError(() => zip.read('b.xml'));
        expect(error.code).toBe('zip-too-large');
        expect(error.message).toContain('50 bytes still allowed');
    });
    it('charges a rejected entry against the cumulative budget, because the work was really done', () => {
        const payload = Buffer.alloc(200, 0x49);
        const raw = buildRawZip([
            { ...deflateEntry('bad.xml', payload, 10), crc: 0xdeadbeef },
            deflateEntry('good.xml', payload, 10),
        ]);
        const zip = openDocxZip(raw, { maxEntryDecompressedBytes: 4096, maxTotalDecompressedBytes: 350 });
        expectDocxError(() => zip.read('bad.xml'), 'zip-corrupt');
        expectDocxError(() => zip.read('good.xml'), 'zip-too-large');
    });
    it('caches a failed read, so repeating it neither re-inflates nor re-charges the budget', () => {
        const payload = Buffer.alloc(200, 0x4a);
        const raw = buildRawZip([
            { ...deflateEntry('bad.xml', payload, 10), crc: 0xdeadbeef },
            deflateEntry('good.xml', payload, 10),
        ]);
        const zip = openDocxZip(raw, { maxEntryDecompressedBytes: 4096, maxTotalDecompressedBytes: 450 });
        const first = catchDocxError(() => zip.read('bad.xml'));
        expect(first.code).toBe('zip-corrupt');
        expect(catchDocxError(() => zip.read('bad.xml'))).toBe(first);
        expect(catchDocxError(() => zip.read('bad.xml'))).toBe(first);
        expect(zip.read('good.xml').equals(payload)).toBe(true);
    });
    it('charges a FAILED inflate against the cumulative budget', () => {
        const bomb = Buffer.alloc(4096, 0x4b);
        const small = Buffer.alloc(40, 0x4c);
        const raw = buildRawZip([
            deflateEntry('bomb1.xml', bomb, 10),
            deflateEntry('bomb2.xml', bomb, 10),
            deflateEntry('ok.xml', small, 40),
        ]);
        const zip = openDocxZip(raw, { maxEntryDecompressedBytes: 100, maxTotalDecompressedBytes: 200 });
        expectDocxError(() => zip.read('bomb1.xml'), 'zip-too-large');
        expectDocxError(() => zip.read('bomb2.xml'), 'zip-too-large');
        const error = catchDocxError(() => zip.read('ok.xml'));
        expect(error.code).toBe('zip-too-large');
        expect(error.message).toContain('cumulative decompressed maximum');
    });
    it('refuses a stored entry larger than the remaining allowance without copying it', () => {
        const bomb = Buffer.alloc(4096, 0x4d);
        const stored = Buffer.alloc(150, 0x4e);
        const raw = buildRawZip([
            deflateEntry('bomb.xml', bomb, 10),
            { name: 'stored.xml', method: 0, stored, crc: crc32(stored), uncompressedSize: stored.length, flags: 0 },
        ]);
        const zip = openDocxZip(raw, { maxEntryDecompressedBytes: 200, maxTotalDecompressedBytes: 300 });
        expectDocxError(() => zip.read('bomb.xml'), 'zip-too-large');
        const error = catchDocxError(() => zip.read('stored.xml'));
        expect(error.code).toBe('zip-too-large');
        expect(error.message).toContain('100 bytes still allowed');
    });
    it('rejects an archive whose entries declare more compressed bytes than it contains', () => {
        const payload = Buffer.alloc(4096, 0x4f);
        const honest = buildRawZip([deflateEntry('a.xml', payload), deflateEntry('b.xml', payload)]);
        const tampered = patch(honest, (copy) => {
            copy.writeUInt32LE(copy.length, centralRecordOffsetOf(copy, 0) + 20);
        });
        expectDocxError(() => openDocxZip(tampered), 'zip-corrupt');
    });
    it('charges a stored entry against the cumulative budget once', () => {
        const data = Buffer.alloc(100, 0x44);
        const zip = openDocxZip(writeZip([
            { name: 'a.xml', data },
            { name: 'b.xml', data },
        ]), {
            maxTotalDecompressedBytes: 250,
            maxEntryDecompressedBytes: 1024,
        });
        expect(zip.read('a.xml').length).toBe(100);
        expect(zip.read('a.xml').length).toBe(100);
        expect(zip.read('a.xml').length).toBe(100);
        expect(zip.read('b.xml').length).toBe(100);
    });
});
describe('openDocxZip — read() integrity', () => {
    it('throws for a name that does not exist', () => {
        const zip = openDocxZip(validArchive());
        let caught: unknown = undefined;
        try {
            zip.read('word/missing.xml');
        }
        catch (err) {
            caught = err;
        }
        expect(caught).toBeInstanceOf(DocxImportError);
    });
    it('rejects a CRC-32 mismatch', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt32LE(0xdeadbeef, centralRecordOffsetOf(copy, 0) + 16);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a bad local file header signature', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt32LE(0x0a0b0c0d, localHeaderOffsetOf(copy, 0));
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a local header offset pointing outside the buffer', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt32LE(copy.length + 1000, centralRecordOffsetOf(copy, 0) + 42);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a local header offset that leaves no room for the header itself', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt32LE(copy.length - 4, centralRecordOffsetOf(copy, 0) + 42);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a local/central compression method disagreement', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(8, localHeaderOffsetOf(copy, 0) + 8);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a local/central compressed size disagreement', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt32LE(3, localHeaderOffsetOf(copy, 0) + 18);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a local/central uncompressed size disagreement', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt32LE(3, localHeaderOffsetOf(copy, 0) + 22);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a local/central file name disagreement', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.write('W', localHeaderOffsetOf(copy, 0) + LOCAL_HEADER_SIZE, 1, 'ascii');
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a local header that sets the encryption flag the central header does not', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(0x0001, localHeaderOffsetOf(copy, 0) + 6);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a local header that sets the data-descriptor flag the central header does not', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(0x0008, localHeaderOffsetOf(copy, 0) + 6);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a local/central CRC-32 disagreement', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt32LE(0xdeadbeef, localHeaderOffsetOf(copy, 0) + 14);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects byte-distinct local and central names that decode to the same string', () => {
        const zip = patch(validArchive(), (copy) => {
            copy[centralRecordOffsetOf(copy, 0) + CENTRAL_HEADER_SIZE + 5] = 0xff;
            copy[localHeaderOffsetOf(copy, 0) + LOCAL_HEADER_SIZE + 5] = 0xfe;
        });
        const archive = openDocxZip(zip);
        expect(archive.names()[0]).toBe('word/�ocument.xml');
        expectDocxError(() => archive.read('word/�ocument.xml'), 'zip-corrupt');
    });
    it('uses the LOCAL header extra-field length, not the central directory one', () => {
        const zip = patch(validArchive(), (copy) => {
            copy.writeUInt16LE(4, localHeaderOffsetOf(copy, 0) + 28);
        });
        expectDocxError(() => openDocxZip(zip).read('word/document.xml'), 'zip-corrupt');
    });
    it('rejects a compressed range extending past the end of the buffer', () => {
        const zip = validArchive();
        const patched = patch(zip, (copy) => {
            const record = centralRecordOffsetOf(copy, 1);
            const local = copy.readUInt32LE(record + 42);
            copy.writeUInt32LE(copy.length, record + 20);
            copy.writeUInt32LE(copy.length, record + 24);
            copy.writeUInt32LE(copy.length, local + 18);
            copy.writeUInt32LE(copy.length, local + 22);
        });
        expectDocxError(() => openDocxZip(patched).read('word/_rels/document.xml.rels'), 'zip-corrupt');
    });
    it('rejects a corrupt deflate stream', () => {
        const payload = Buffer.from('hello world hello world hello world', 'utf8');
        const raw = buildRawZip([deflateEntry('a.xml', payload)]);
        const broken = patch(raw, (copy) => {
            const dataStart = LOCAL_HEADER_SIZE + Buffer.byteLength('a.xml');
            copy[dataStart + 2] = copy[dataStart + 2] ^ 0xff;
            copy[dataStart + 3] = copy[dataStart + 3] ^ 0xff;
        });
        expectDocxError(() => openDocxZip(broken).read('a.xml'), 'zip-corrupt');
    });
    it('rejects a stored entry whose data length differs from its uncompressed size', () => {
        const data = Buffer.alloc(64, 0x45);
        const raw = buildRawZip([
            { name: 'a.xml', method: 0, stored: data, crc: crc32(data), uncompressedSize: 32, flags: 0 },
        ]);
        expectDocxError(() => openDocxZip(raw).read('a.xml'), 'zip-corrupt');
    });
});
