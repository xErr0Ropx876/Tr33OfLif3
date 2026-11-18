import zlib from 'zlib';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

/**
 * Generates a real valid PNG buffer with natural pixel variation so Stage 1 passes IHDR, magic bytes & statistical entropy checks.
 */
export function makeValidPngBase64(width = 320, height = 240, salt = 1): string {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Pseudo-textured scanlines to simulate natural leaf surface entropy cleanly
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 3;
      raw[idx] = (x * 7 + y * 3 + salt * 19) & 0xff;
      raw[idx + 1] = (120 + ((x * 13 + y * 5 + salt * 29) & 0x7f)) & 0xff;
      raw[idx + 2] = (x * 11 + y * 17 + salt * 41) & 0xff;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 1 });
  const buf = Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
  return buf.toString('base64');
}

/**
 * Generates a minimal valid JPEG binary with SOF0 dimensions + high-variance scan bytes + EOI.
 */
export function makeValidJpegBase64(width = 320, height = 240, salt = 2): string {
  const sof0 = Buffer.from([
    0xff, 0xc0, 0x00, 0x11, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01
  ]);
  const sosBody = Buffer.alloc(512);
  for (let i = 0; i < sosBody.length; i++) {
    sosBody[i] = ((i * 53 + salt * 97) % 250) + 1;
    if (sosBody[i] === 0xff) sosBody[i] = 0xfe; // avoid spurious markers
  }
  const buf = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
    Buffer.from('JFIF\0\x01\x01\x00\x00\x01\x00\x01\x00\x00', 'binary'),
    sof0,
    Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]),
    sosBody,
    Buffer.from([0xff, 0xd9])
  ]);
  return buf.toString('base64');
}
