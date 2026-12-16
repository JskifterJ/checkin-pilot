import { crc32, deflateSync } from "node:zlib";

/** Encodes an 8-bit grayscale image as PNG (no dependencies). */
export function encodeGrayPng(width: number, height: number, gray: Uint8Array): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0; // filter: none
    raw.set(gray.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Converts pdf.js decoded image data to 8-bit grayscale.
 * kind 1 = 1 bit per pixel (rows padded to bytes), 2 = RGB, 3 = RGBA.
 */
export function toGray(width: number, height: number, kind: number, data: Uint8Array | Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(width * height);
  if (kind === 1) {
    const rowBytes = Math.ceil(width / 8);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) out[y * width + x] = (data[y * rowBytes + (x >> 3)]! >> (7 - (x & 7))) & 1 ? 255 : 0;
    return out;
  }
  const ch = kind === 2 ? 3 : 4;
  for (let i = 0; i < width * height; i++) {
    const r = data[i * ch]!, g = data[i * ch + 1]!, b = data[i * ch + 2]!;
    const a = ch === 4 ? data[i * ch + 3]! / 255 : 1;
    // Composite on white so transparent backgrounds do not turn black.
    out[i] = Math.round((0.299 * r + 0.587 * g + 0.114 * b) * a + 255 * (1 - a));
  }
  return out;
}
