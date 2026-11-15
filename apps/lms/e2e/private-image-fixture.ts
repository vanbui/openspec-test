import { crc32, deflateSync } from 'node:zlib';
function chunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const payload = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  checksum.writeUInt32BE(crc32(payload));
  return Buffer.concat([length, payload, checksum]);
}
/** One opaque raster pixel with valid chunk checksums and compressed scanline data. */
export function privateImageFixture(atCap = false) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4);
  header[8] = 8; header[9] = 6;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.from([0, 0, 0, 0, 255]))), chunk('IEND', Buffer.alloc(0))]);
  if (!atCap) return png;
  const bytes = Buffer.from(Uint8Array.from({ length: 26214400 }, (_, index) => index % 251));
  png.copy(bytes); return bytes;
}
