import * as zlib from 'zlib';
import { DocxImportError, DocxImportErrorCode, MAX_DOCX_BYTES, MAX_ENTRY_DECOMPRESSED_BYTES, MAX_TOTAL_DECOMPRESSED_BYTES, MAX_ZIP_ENTRIES, } from './types';
export interface ZipArchive {
    names(): string[];
    has(name: string): boolean;
    read(name: string): Buffer;
}
export interface ZipLimits {
    maxFileBytes?: number;
    maxEntries?: number;
    maxTotalDecompressedBytes?: number;
    maxEntryDecompressedBytes?: number;
}
const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;
const LOCAL_HEADER_SIZE = 30;
const CENTRAL_HEADER_SIZE = 46;
const EOCD_SIZE = 22;
const MAX_ZIP_COMMENT_BYTES = 0xffff;
const COMPRESSION_STORE = 0;
const COMPRESSION_DEFLATE = 8;
const FLAG_ENCRYPTED = 0x0001;
const FLAG_DATA_DESCRIPTOR = 0x0008;
const ZIP64_COUNT_SENTINEL = 0xffff;
const ZIP64_SIZE_SENTINEL = 0xffffffff;
interface ResolvedLimits {
    maxFileBytes: number;
    maxEntries: number;
    maxTotalDecompressedBytes: number;
    maxEntryDecompressedBytes: number;
}
interface CentralEntry {
    name: string;
    nameBytes: Buffer;
    flags: number;
    method: number;
    crc32: number;
    compressedSize: number;
    uncompressedSize: number;
    localHeaderOffset: number;
}
function fail(code: DocxImportErrorCode, message: string): never {
    throw new DocxImportError(code, message);
}
function resolveLimits(limits?: ZipLimits): ResolvedLimits {
    const provided = limits || {};
    return {
        maxFileBytes: typeof provided.maxFileBytes === 'number' ? provided.maxFileBytes : MAX_DOCX_BYTES,
        maxEntries: typeof provided.maxEntries === 'number' ? provided.maxEntries : MAX_ZIP_ENTRIES,
        maxTotalDecompressedBytes: typeof provided.maxTotalDecompressedBytes === 'number'
            ? provided.maxTotalDecompressedBytes
            : MAX_TOTAL_DECOMPRESSED_BYTES,
        maxEntryDecompressedBytes: typeof provided.maxEntryDecompressedBytes === 'number'
            ? provided.maxEntryDecompressedBytes
            : MAX_ENTRY_DECOMPRESSED_BYTES,
    };
}
function readU16(buffer: Buffer, offset: number, code: DocxImportErrorCode, what: string): number {
    if (offset < 0 || offset + 2 > buffer.length) {
        fail(code, `Truncated archive: cannot read ${what} at offset ${offset}`);
    }
    return buffer.readUInt16LE(offset);
}
function readU32(buffer: Buffer, offset: number, code: DocxImportErrorCode, what: string): number {
    if (offset < 0 || offset + 4 > buffer.length) {
        fail(code, `Truncated archive: cannot read ${what} at offset ${offset}`);
    }
    return buffer.readUInt32LE(offset);
}
function readBytes(buffer: Buffer, offset: number, length: number, code: DocxImportErrorCode, what: string): Buffer {
    if (offset < 0 || length < 0 || offset + length > buffer.length) {
        fail(code, `Truncated archive: cannot read ${length} bytes of ${what} at offset ${offset}`);
    }
    return Buffer.from(buffer.subarray(offset, offset + length));
}
let crc32Table: Uint32Array | null = null;
function crc32Fallback(data: Buffer): number {
    if (!crc32Table) {
        const table = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) {
                c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
            }
            table[n] = c >>> 0;
        }
        crc32Table = table;
    }
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) {
        crc = crc32Table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}
function computeCrc32(data: Buffer): number {
    const nativeCrc32 = (zlib as unknown as {
        crc32?: (input: Buffer) => number;
    }).crc32;
    if (typeof nativeCrc32 === 'function') {
        return nativeCrc32(data) >>> 0;
    }
    return crc32Fallback(data);
}
function assertSafeEntryName(name: string): void {
    if (name.length === 0) {
        fail('zip-unsafe-path', 'Archive contains an entry with an empty name');
    }
    if (name.indexOf('\u0000') !== -1) {
        fail('zip-unsafe-path', 'Archive entry name contains a NUL byte');
    }
    if (name.indexOf('\\') !== -1) {
        fail('zip-unsafe-path', `Archive entry name contains a backslash: ${JSON.stringify(name)}`);
    }
    if (name.charAt(0) === '/') {
        fail('zip-unsafe-path', `Archive entry name is absolute: ${JSON.stringify(name)}`);
    }
    if (/^[A-Za-z]:/.test(name)) {
        fail('zip-unsafe-path', `Archive entry name starts with a drive letter: ${JSON.stringify(name)}`);
    }
    const segments = name.split('/');
    for (let i = 0; i < segments.length; i++) {
        if (segments[i] === '..') {
            fail('zip-unsafe-path', `Archive entry name contains a ".." segment: ${JSON.stringify(name)}`);
        }
    }
}
function findEocdOffset(buffer: Buffer): number {
    if (buffer.length < EOCD_SIZE) {
        fail('not-a-zip', 'Buffer is too small to contain a ZIP end-of-central-directory record');
    }
    const scanStart = Math.max(0, buffer.length - (EOCD_SIZE + MAX_ZIP_COMMENT_BYTES));
    for (let offset = buffer.length - EOCD_SIZE; offset >= scanStart; offset--) {
        if (buffer.readUInt32LE(offset) !== EOCD_SIGNATURE) {
            continue;
        }
        const commentLength = buffer.readUInt16LE(offset + 20);
        if (offset + EOCD_SIZE + commentLength === buffer.length) {
            return offset;
        }
    }
    return fail('not-a-zip', 'No ZIP end-of-central-directory record found');
}
function readCentralDirectory(buffer: Buffer, eocdOffset: number, limits: ResolvedLimits): CentralEntry[] {
    const diskNumber = buffer.readUInt16LE(eocdOffset + 4);
    const cdStartDisk = buffer.readUInt16LE(eocdOffset + 6);
    const entriesOnDisk = buffer.readUInt16LE(eocdOffset + 8);
    const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
    const cdSize = buffer.readUInt32LE(eocdOffset + 12);
    const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
    if (diskNumber !== 0 || cdStartDisk !== 0) {
        fail('zip-unsupported', 'Multi-disk ZIP archives are not supported');
    }
    if (entriesOnDisk !== totalEntries) {
        fail('zip-unsupported', 'ZIP archives spanning multiple disks are not supported');
    }
    if (totalEntries === ZIP64_COUNT_SENTINEL ||
        entriesOnDisk === ZIP64_COUNT_SENTINEL ||
        cdSize === ZIP64_SIZE_SENTINEL ||
        cdOffset === ZIP64_SIZE_SENTINEL) {
        fail('zip-unsupported', 'ZIP64 archives are not supported');
    }
    if (totalEntries > limits.maxEntries) {
        fail('zip-too-many-entries', `Archive declares ${totalEntries} entries, exceeding the maximum of ${limits.maxEntries}`);
    }
    const cdEnd = cdOffset + cdSize;
    if (cdEnd > buffer.length || cdEnd > eocdOffset) {
        fail('zip-corrupt', 'Central directory extends beyond the archive');
    }
    const entries: CentralEntry[] = [];
    const seen = new Set<string>();
    let declaredDecompressedTotal = 0;
    let declaredCompressedTotal = 0;
    let pos = cdOffset;
    for (let index = 0; index < totalEntries; index++) {
        if (pos + CENTRAL_HEADER_SIZE > cdEnd) {
            fail('zip-corrupt', 'Central directory is truncated');
        }
        if (buffer.readUInt32LE(pos) !== CENTRAL_DIRECTORY_SIGNATURE) {
            fail('zip-corrupt', `Bad central directory record signature at offset ${pos}`);
        }
        const flags = buffer.readUInt16LE(pos + 8);
        const method = buffer.readUInt16LE(pos + 10);
        const crc = buffer.readUInt32LE(pos + 16);
        const compressedSize = buffer.readUInt32LE(pos + 20);
        const uncompressedSize = buffer.readUInt32LE(pos + 24);
        const nameLength = buffer.readUInt16LE(pos + 28);
        const extraLength = buffer.readUInt16LE(pos + 30);
        const commentLength = buffer.readUInt16LE(pos + 32);
        const localHeaderOffset = buffer.readUInt32LE(pos + 42);
        const recordEnd = pos + CENTRAL_HEADER_SIZE + nameLength + extraLength + commentLength;
        if (recordEnd > cdEnd) {
            fail('zip-corrupt', 'Central directory record extends beyond the central directory');
        }
        if (method !== COMPRESSION_STORE && method !== COMPRESSION_DEFLATE) {
            fail('zip-unsupported', `Unsupported compression method ${method}`);
        }
        if ((flags & FLAG_ENCRYPTED) !== 0) {
            fail('zip-unsupported', 'Encrypted ZIP entries are not supported');
        }
        if ((flags & FLAG_DATA_DESCRIPTOR) !== 0) {
            fail('zip-unsupported', 'ZIP entries using a data descriptor are not supported');
        }
        const nameBytes = readBytes(buffer, pos + CENTRAL_HEADER_SIZE, nameLength, 'zip-corrupt', 'entry name');
        const name = nameBytes.toString('utf8');
        assertSafeEntryName(name);
        if (seen.has(name)) {
            fail('zip-corrupt', `Duplicate archive entry name: ${JSON.stringify(name)}`);
        }
        seen.add(name);
        if (uncompressedSize > limits.maxEntryDecompressedBytes) {
            fail('zip-too-large', `Entry ${JSON.stringify(name)} declares ${uncompressedSize} decompressed bytes, exceeding the per-entry maximum of ${limits.maxEntryDecompressedBytes}`);
        }
        declaredDecompressedTotal += uncompressedSize;
        if (declaredDecompressedTotal > limits.maxTotalDecompressedBytes) {
            fail('zip-too-large', `Archive declares more than ${limits.maxTotalDecompressedBytes} decompressed bytes in total`);
        }
        declaredCompressedTotal += compressedSize;
        if (declaredCompressedTotal > buffer.length) {
            fail('zip-corrupt', 'Archive entries declare more compressed bytes than the archive contains');
        }
        entries.push({
            name,
            nameBytes,
            flags,
            method,
            crc32: crc,
            compressedSize,
            uncompressedSize,
            localHeaderOffset,
        });
        pos = recordEnd;
    }
    if (pos !== cdEnd) {
        fail('zip-corrupt', 'Central directory size does not match its records');
    }
    return entries;
}
function isOutputTooLarge(err: unknown): boolean {
    const candidate = err as {
        code?: unknown;
        message?: unknown;
    };
    if (candidate && candidate.code === 'ERR_BUFFER_TOO_LARGE') {
        return true;
    }
    const message = candidate && typeof candidate.message === 'string' ? candidate.message : '';
    return /maxoutputlength|too large|larger than/i.test(message);
}
function readEntryData(buffer: Buffer, entry: CentralEntry, limits: ResolvedLimits, maxOutputLength: number): Buffer {
    const localOffset = entry.localHeaderOffset;
    if (localOffset < 0 || localOffset + LOCAL_HEADER_SIZE > buffer.length) {
        fail('zip-corrupt', `Local header for ${JSON.stringify(entry.name)} lies outside the archive`);
    }
    if (readU32(buffer, localOffset, 'zip-corrupt', 'local file header signature') !== LOCAL_FILE_HEADER_SIGNATURE) {
        fail('zip-corrupt', `Bad local file header signature for ${JSON.stringify(entry.name)}`);
    }
    const localFlags = readU16(buffer, localOffset + 6, 'zip-corrupt', 'local general purpose flags');
    const localMethod = readU16(buffer, localOffset + 8, 'zip-corrupt', 'local compression method');
    const localCrc32 = readU32(buffer, localOffset + 14, 'zip-corrupt', 'local CRC-32');
    const localCompressedSize = readU32(buffer, localOffset + 18, 'zip-corrupt', 'local compressed size');
    const localUncompressedSize = readU32(buffer, localOffset + 22, 'zip-corrupt', 'local uncompressed size');
    const localNameLength = readU16(buffer, localOffset + 26, 'zip-corrupt', 'local file name length');
    const localExtraLength = readU16(buffer, localOffset + 28, 'zip-corrupt', 'local extra field length');
    const localNameBytes = readBytes(buffer, localOffset + LOCAL_HEADER_SIZE, localNameLength, 'zip-corrupt', 'local file name');
    if (!localNameBytes.equals(entry.nameBytes) ||
        localFlags !== entry.flags ||
        localCrc32 !== entry.crc32 ||
        localMethod !== entry.method ||
        localCompressedSize !== entry.compressedSize ||
        localUncompressedSize !== entry.uncompressedSize) {
        fail('zip-corrupt', `Local header disagrees with the central directory for ${JSON.stringify(entry.name)}`);
    }
    const dataOffset = localOffset + LOCAL_HEADER_SIZE + localNameLength + localExtraLength;
    if (entry.method === COMPRESSION_STORE && entry.uncompressedSize > maxOutputLength) {
        fail('zip-too-large', `Entry ${JSON.stringify(entry.name)} decompresses to more than the ${maxOutputLength} bytes still allowed`);
    }
    const compressed = readBytes(buffer, dataOffset, entry.compressedSize, 'zip-corrupt', `compressed data for ${JSON.stringify(entry.name)}`);
    if (entry.method === COMPRESSION_STORE) {
        if (compressed.length !== entry.uncompressedSize) {
            fail('zip-corrupt', `Stored entry ${JSON.stringify(entry.name)} has ${compressed.length} bytes but declares ${entry.uncompressedSize}`);
        }
        return compressed;
    }
    try {
        return zlib.inflateRawSync(compressed, { maxOutputLength });
    }
    catch (err) {
        if (isOutputTooLarge(err)) {
            fail('zip-too-large', `Entry ${JSON.stringify(entry.name)} decompresses to more than the ${maxOutputLength} bytes still allowed`);
        }
        return fail('zip-corrupt', `Entry ${JSON.stringify(entry.name)} could not be decompressed`);
    }
}
export function openDocxZip(buffer: Buffer, limits?: ZipLimits): ZipArchive {
    const resolved = resolveLimits(limits);
    if (buffer.length > resolved.maxFileBytes) {
        fail('file-too-large', `File is ${buffer.length} bytes, exceeding the maximum of ${resolved.maxFileBytes}`);
    }
    const eocdOffset = findEocdOffset(buffer);
    const entries = readCentralDirectory(buffer, eocdOffset, resolved);
    const byName = new Map<string, CentralEntry>();
    const order: string[] = [];
    for (const entry of entries) {
        byName.set(entry.name, entry);
        order.push(entry.name);
    }
    const cache = new Map<string, Buffer>();
    const failures = new Map<string, DocxImportError>();
    let actualDecompressedTotal = 0;
    function read(name: string): Buffer {
        const cached = cache.get(name);
        if (cached) {
            return cached;
        }
        const failed = failures.get(name);
        if (failed) {
            throw failed;
        }
        const entry = byName.get(name);
        if (!entry) {
            fail('zip-corrupt', `Archive does not contain an entry named ${JSON.stringify(name)}`);
        }
        const remaining = resolved.maxTotalDecompressedBytes - actualDecompressedTotal;
        if (remaining <= 0) {
            fail('zip-too-large', `Reading ${JSON.stringify(name)} would exceed the cumulative decompressed maximum of ${resolved.maxTotalDecompressedBytes} bytes`);
        }
        const grant = Math.min(resolved.maxEntryDecompressedBytes, remaining);
        actualDecompressedTotal += grant;
        try {
            const data = readEntryData(buffer, entry, resolved, grant);
            actualDecompressedTotal -= grant - data.length;
            if (actualDecompressedTotal > resolved.maxTotalDecompressedBytes) {
                fail('zip-too-large', `Reading ${JSON.stringify(name)} would exceed the cumulative decompressed maximum of ${resolved.maxTotalDecompressedBytes} bytes`);
            }
            if (computeCrc32(data) !== entry.crc32) {
                fail('zip-corrupt', `CRC-32 mismatch for ${JSON.stringify(name)}`);
            }
            cache.set(name, data);
            return data;
        }
        catch (err) {
            if (err instanceof DocxImportError) {
                failures.set(name, err);
            }
            throw err;
        }
    }
    return {
        names(): string[] {
            return order.slice();
        },
        has(name: string): boolean {
            return byName.has(name);
        },
        read,
    };
}
