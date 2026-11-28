import { decode, isBlurhashValid } from 'blurhash';

// Turns a product's blurhash (sent by the API) into a tiny image data URL for
// next/image's placeholder="blur". Pure JS (no <canvas>), so it gives the same
// result on the server and in the browser — no hydration mismatch.
// 8×8 is plenty: Next blurs and stretches it anyway. ~400 bytes each.

const SIZE  = 8;
const cache = new Map<string, string | undefined>();

export function blurhashDataUrl(hash?: string | null): string | undefined {
  if (!hash) return undefined;
  if (cache.has(hash)) return cache.get(hash);
  let url: string | undefined;
  try {
    if (isBlurhashValid(hash).result) url = toBmp(decode(hash, SIZE, SIZE), SIZE, SIZE);
  } catch { url = undefined; }
  cache.set(hash, url);
  return url;
}

/** RGBA pixels → 24-bit BMP data URL (rows bottom-up, 4-byte aligned). */
function toBmp(rgba: Uint8ClampedArray, w: number, h: number): string {
  const rowSize = Math.ceil((w * 3) / 4) * 4;
  const size    = 54 + rowSize * h;
  const b       = new Uint8Array(size);
  const v       = new DataView(b.buffer);
  b[0] = 0x42; b[1] = 0x4d;                 // "BM"
  v.setUint32(2, size, true);
  v.setUint32(10, 54, true);                // pixel data offset
  v.setUint32(14, 40, true);                // BITMAPINFOHEADER
  v.setInt32(18, w, true);
  v.setInt32(22, h, true);
  v.setUint16(26, 1, true);                 // planes
  v.setUint16(28, 24, true);                // bits per pixel
  v.setUint32(34, rowSize * h, true);
  for (let y = 0; y < h; y++) {
    const row = 54 + (h - 1 - y) * rowSize;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, o = row + x * 3;
      b[o] = rgba[i + 2]; b[o + 1] = rgba[i + 1]; b[o + 2] = rgba[i]; // BGR
    }
  }
  let bin = '';
  for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
  return `data:image/bmp;base64,${btoa(bin)}`;
}
