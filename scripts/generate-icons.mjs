import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(__dirname, "../public/icons");
mkdirSync(iconsDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createPinIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size * 0.42;
  const rOuter = size * 0.27;
  const rInner = size * 0.105;
  const corner = size * 0.22;
  const tipY = size * 0.8;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const dx = Math.max(0, Math.abs(px - size / 2) - (size / 2 - corner));
      const dy = Math.max(0, Math.abs(py - size / 2) - (size / 2 - corner));
      const inBg = dx * dx + dy * dy <= corner * corner;

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      if (inBg) {
        r = 15;
        g = 23;
        b = 42;
        a = 255;

        const pdx = px - cx;
        const pdy = py - cy;
        const dist = Math.hypot(pdx, pdy);
        const inCircle = dist <= rOuter;
        const inCone =
          py >= cy &&
          py <= tipY &&
          Math.abs(pdx) <= rOuter * (1 - (py - cy) / (tipY - cy)) * 0.96;

        if (inCircle || inCone) {
          r = 248;
          g = 250;
          b = 252;
          a = 255;
        }
        if (dist <= rInner) {
          r = 16;
          g = 185;
          b = 129;
          a = 255;
        }
      }

      const idx = rowStart + 1 + x * 4;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", deflateSync(raw)),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(iconsDir, `icon${size}.png`), createPinIconPng(size));
}

console.log("Generated icons in", iconsDir);
