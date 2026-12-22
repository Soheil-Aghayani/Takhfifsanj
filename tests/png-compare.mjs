import fs from 'node:fs';
import { inflateSync } from 'node:zlib';

// Chromium screenshots are non-interlaced, 8-bit RGB or RGBA PNGs.
function readPixels(file) {
  const data = fs.readFileSync(file), width = data.readUInt32BE(16), height = data.readUInt32BE(20);
  const channels = data[25] === 2 ? 3 : data[25] === 6 ? 4 : 0;
  if (data[24] !== 8 || !channels || data[28] !== 0) throw new Error('Unsupported screenshot PNG');
  const chunks = [];
  for (let offset = 8; offset < data.length;) {
    const size = data.readUInt32BE(offset), type = data.toString('ascii', offset + 4, offset + 8);
    if (type === 'IDAT') chunks.push(data.subarray(offset + 8, offset + 8 + size));
    offset += size + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * channels, pixels = Buffer.alloc(stride * height);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) throw new Error('Unsupported PNG filter');
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x, a = x >= channels ? pixels[i - channels] : 0;
      const b = y ? pixels[i - stride] : 0, c = y && x >= channels ? pixels[i - stride - channels] : 0;
      const prediction = [0, a, b, (a + b) >> 1, paeth(a, b, c)][filter];
      pixels[i] = (raw[y * (stride + 1) + 1 + x] + prediction) & 255;
    }
  }
  return { width, height, channels, pixels };
}

export function screenshotDifference(first, second) {
  const a = readPixels(first), b = readPixels(second);
  if (a.width !== b.width || a.height !== b.height || a.channels !== b.channels) return 1;
  let changed = 0;
  for (let i = 0; i < a.pixels.length; i += a.channels) {
    if ([0, 1, 2].some(c => Math.abs(a.pixels[i + c] - b.pixels[i + c]) > 24)) changed++;
  }
  return changed / (a.width * a.height);
}
