import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'icons');

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function setPixel(rgba, size, x, y, color) {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const i = (y * size + x) * 4;
  rgba[i] = color[0];
  rgba[i + 1] = color[1];
  rgba[i + 2] = color[2];
  rgba[i + 3] = color[3];
}

function fillRect(rgba, size, x, y, w, h, color) {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(size, Math.ceil(x + w));
  const y1 = Math.min(size, Math.ceil(y + h));
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) setPixel(rgba, size, px, py, color);
  }
}

function fillRoundRect(rgba, size, x, y, w, h, r, color) {
  const radius = Math.max(0, r);
  for (let py = Math.floor(y); py < y + h; py += 1) {
    for (let px = Math.floor(x); px < x + w; px += 1) {
      const dx = px < x + radius ? x + radius - px : px > x + w - radius ? px - (x + w - radius) : 0;
      const dy = py < y + radius ? y + radius - py : py > y + h - radius ? py - (y + h - radius) : 0;
      if (dx * dx + dy * dy <= radius * radius + radius) setPixel(rgba, size, px, py, color);
    }
  }
}

function drawIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const bg = [31, 58, 52, 255];
  const cream = [243, 238, 228, 255];
  const accent = [196, 92, 38, 255];
  fillRect(rgba, size, 0, 0, size, size, bg);

  const pad = size * 0.18;
  const gap = size * 0.06;
  const cell = (size - pad * 2 - gap) / 2;
  const radius = size * 0.045;
  const cells = [
    [pad, pad],
    [pad + cell + gap, pad],
    [pad, pad + cell + gap],
    [pad + cell + gap, pad + cell + gap],
  ];
  cells.forEach(([x, y], index) => {
    fillRoundRect(rgba, size, x, y, cell, cell, radius, index === 3 ? accent : cream);
  });
  return encodePng(size, size, rgba);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, 'icon-192.png'), drawIcon(192));
writeFileSync(path.join(outDir, 'icon-512.png'), drawIcon(512));
writeFileSync(path.join(outDir, 'apple-touch-icon.png'), drawIcon(180));
console.log('Wrote Cubby icons to', outDir);
