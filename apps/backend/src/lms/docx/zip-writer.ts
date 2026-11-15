import * as zlib from 'zlib';
export interface ZipEntryInput {
    name: string;
    data: Buffer;
}
const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;
const VERSION_MADE_BY = 20;
const VERSION_NEEDED_TO_EXTRACT = 20;
const DOS_TIME = 0x0000;
const DOS_DATE = 0x0021;
const MAX_UINT32 = 0xffffffff;
const MAX_ENTRIES = 0xffff;
const LOCAL_HEADER_SIZE = 30;
const CENTRAL_HEADER_SIZE = 46;
const EOCD_SIZE = 22;
let crc32Table: Uint32Array | null = null;
function buildCrc32Table(): Uint32Array {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[n] = c >>> 0;
    }
    return table;
}
function crc32Fallback(data: Buffer): number {
    if (!crc32Table) {
        crc32Table = buildCrc32Table();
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
export function writeZip(entries: readonly ZipEntryInput[]): Buffer {
    if (entries.length > MAX_ENTRIES) {
        throw new Error(`writeZip: entry count ${entries.length} exceeds the maximum of ${MAX_ENTRIES} (no ZIP64 support)`);
    }
    const localChunks: Buffer[] = [];
    const centralChunks: Buffer[] = [];
    let localOffset = 0;
    for (const entry of entries) {
        const nameBuffer = Buffer.from(entry.name, 'utf8');
        if (entry.data.length > MAX_UINT32) {
            throw new Error(`writeZip: entry "${entry.name}" is ${entry.data.length} bytes, exceeding the maximum of ${MAX_UINT32} (no ZIP64 support)`);
        }
        const crc = computeCrc32(entry.data);
        const size = entry.data.length;
        const localHeader = Buffer.alloc(LOCAL_HEADER_SIZE);
        localHeader.writeUInt32LE(LOCAL_FILE_HEADER_SIGNATURE, 0);
        localHeader.writeUInt16LE(VERSION_NEEDED_TO_EXTRACT, 4);
        localHeader.writeUInt16LE(0, 6);
        localHeader.writeUInt16LE(0, 8);
        localHeader.writeUInt16LE(DOS_TIME, 10);
        localHeader.writeUInt16LE(DOS_DATE, 12);
        localHeader.writeUInt32LE(crc, 14);
        localHeader.writeUInt32LE(size, 18);
        localHeader.writeUInt32LE(size, 22);
        localHeader.writeUInt16LE(nameBuffer.length, 26);
        localHeader.writeUInt16LE(0, 28);
        localChunks.push(localHeader, nameBuffer, entry.data);
        const centralHeader = Buffer.alloc(CENTRAL_HEADER_SIZE);
        centralHeader.writeUInt32LE(CENTRAL_DIRECTORY_SIGNATURE, 0);
        centralHeader.writeUInt16LE(VERSION_MADE_BY, 4);
        centralHeader.writeUInt16LE(VERSION_NEEDED_TO_EXTRACT, 6);
        centralHeader.writeUInt16LE(0, 8);
        centralHeader.writeUInt16LE(0, 10);
        centralHeader.writeUInt16LE(DOS_TIME, 12);
        centralHeader.writeUInt16LE(DOS_DATE, 14);
        centralHeader.writeUInt32LE(crc, 16);
        centralHeader.writeUInt32LE(size, 20);
        centralHeader.writeUInt32LE(size, 24);
        centralHeader.writeUInt16LE(nameBuffer.length, 28);
        centralHeader.writeUInt16LE(0, 30);
        centralHeader.writeUInt16LE(0, 32);
        centralHeader.writeUInt16LE(0, 34);
        centralHeader.writeUInt16LE(0, 36);
        centralHeader.writeUInt32LE(0, 38);
        centralHeader.writeUInt32LE(localOffset, 42);
        centralChunks.push(centralHeader, nameBuffer);
        localOffset += LOCAL_HEADER_SIZE + nameBuffer.length + entry.data.length;
    }
    const centralDirectory = Buffer.concat(centralChunks);
    const centralDirectoryOffset = localOffset;
    const centralDirectorySize = centralDirectory.length;
    const eocd = Buffer.alloc(EOCD_SIZE);
    eocd.writeUInt32LE(EOCD_SIGNATURE, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(centralDirectorySize, 12);
    eocd.writeUInt32LE(centralDirectoryOffset, 16);
    eocd.writeUInt16LE(0, 20);
    return Buffer.concat([...localChunks, centralDirectory, eocd]);
}
