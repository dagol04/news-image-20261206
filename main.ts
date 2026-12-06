// The World Today — Sunday 6 December 2026.
// A newspaper front page that sums up the day's world news in one image.
// Node 22, standard library only. No network, no clock, no randomness:
// every run writes the exact same bytes to /output/entry.png.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The image is drawn pixel by pixel into an RGB buffer with a small
// 5x7 bitmap font, then encoded as a PNG (zlib from node:zlib).

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

// ---------------------------------------------------------------------------
// Canvas
// ---------------------------------------------------------------------------

const W = 1024;
const H = 1024;

const PAPER = 0xf7f1e3; // newsprint cream
const INK = 0x141210; // near-black ink
const RED = 0xa8231a; // headline red
const NAVY = 0x1d3a5f;
const GREY = 0x6b645a;
const LIGHT = 0xe9e0cb; // panel tint
const WHITE = 0xffffff;

const buf = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) {
  buf[i * 3] = (PAPER >> 16) & 0xff;
  buf[i * 3 + 1] = (PAPER >> 8) & 0xff;
  buf[i * 3 + 2] = PAPER & 0xff;
}

function px(x: number, y: number, c: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  buf[o] = (c >> 16) & 0xff;
  buf[o + 1] = (c >> 8) & 0xff;
  buf[o + 2] = c & 0xff;
}

function fillRect(x: number, y: number, w: number, h: number, c: number): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) px(xx, yy, c);
  }
}

function hline(x: number, y: number, w: number, c: number, t = 1): void {
  fillRect(x, y, w, t, c);
}

function vline(x: number, y: number, h: number, c: number, t = 1): void {
  fillRect(x, y, t, h, c);
}

function frame(x: number, y: number, w: number, h: number, c: number, t = 2): void {
  hline(x, y, w, c, t);
  hline(x, y + h - t, w, c, t);
  vline(x, y, h, c, t);
  vline(x + w - t, y, h, c, t);
}

function line(x0: number, y0: number, x1: number, y1: number, c: number): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    px(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: number): void {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -half; x <= half; x++) px(cx + x, cy + y, c);
  }
}

/** Fill a triangle. */
function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number): void {
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: Array<[number, number, number, number]> = [[x0, y0, x1, y1], [x1, y1, x2, y2], [x2, y2, x0, y0]];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
    }
    if (xs.length >= 2) {
      const a = Math.min(...xs);
      const b = Math.max(...xs);
      for (let x = Math.ceil(a); x <= Math.floor(b); x++) px(x, y, c);
    }
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font (all-caps newspaper style). Each glyph is 7 rows of 5 bits.
// ---------------------------------------------------------------------------

type Glyph = [number, number, number, number, number, number, number];
const FONT: Record<string, Glyph> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  '3': [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ',': [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ':': [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ';': [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  '?': [0x0e, 0x11, 0x01, 0x06, 0x04, 0, 0x04],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  '"': [0x0a, 0x0a, 0, 0, 0, 0, 0],
  '-': [0, 0, 0, 0x0e, 0, 0, 0],
  '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  '/': [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  '%': [0x19, 0x1a, 0x02, 0x04, 0x08, 0x0b, 0x13],
  '$': [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  '&': [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  '+': [0, 0x04, 0x04, 0x0e, 0x04, 0x04, 0],
  '=': [0, 0, 0x1f, 0, 0x1f, 0, 0],
  '*': [0, 0x15, 0x0e, 0x15, 0, 0, 0],
  '#': [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a],
  _: [0, 0, 0, 0, 0, 0, 0x1f],
  '@': [0x0e, 0x11, 0x17, 0x15, 0x16, 0x10, 0x0e],
};

/** Width of a string at a given scale (6 px per glyph cell). */
function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(s: string, x: number, y: number, scale: number, c: number): void {
  const up = s.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    const g = FONT[up[i]!] ?? FONT['?']!;
    const gx = x + i * 6 * scale;
    for (let row = 0; row < 7; row++) {
      const bits = g[row]!;
      for (let col = 0; col < 5; col++) {
        if (bits & (1 << (4 - col))) fillRect(gx + col * scale, y + row * scale, scale, scale, c);
      }
    }
  }
}

function drawTextCentered(s: string, cx: number, y: number, scale: number, c: number): void {
  drawText(s, Math.round(cx - textWidth(s, scale) / 2), y, scale, c);
}

/** Word-wrap `s` to lines no wider than `maxW` px at `scale`; returns lines. */
function wrap(s: string, maxW: number, scale: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur === '' ? w : cur + ' ' + w;
    if (textWidth(test, scale) <= maxW || cur === '') cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

function drawPara(s: string, x: number, y: number, maxW: number, scale: number, c: number, leading: number): number {
  const lines = wrap(s, maxW, scale);
  for (let i = 0; i < lines.length; i++) drawText(lines[i]!, x, y + i * leading, scale, c);
  return y + lines.length * leading;
}

// ---------------------------------------------------------------------------
// PNG encoder (filter 0, zlib deflate, CRC32)
// ---------------------------------------------------------------------------

const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    buf.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Scenes — simple flat-colour illustrations, one per story panel
// ---------------------------------------------------------------------------

const SKY = 0xbfd9e8;
const SAND = 0xd9a86c;
const ROCK = 0x8a6a4a;
const DARK = 0x2b2b26;
const FLAME = 0xe86a1c;
const FLAME2 = 0xf5b81e;
const SEA = 0x2e6f8e;
const GREEN = 0x2e7d4f;
const BUSH = 0x5a7d3a;

// 1. Reko Diq mine, Balochistan: desert mountains, open pit, trucks.
function sceneMine(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xe8d9b0);
  fillRect(x, y, w, Math.floor(h * 0.55), SKY);
  fillCircle(x + Math.floor(w * 0.82), y + 22, 16, 0xf5e6a8);
  tri(x, y + Math.floor(h * 0.55), x + Math.floor(w * 0.35), y + 18, x + Math.floor(w * 0.6), y + Math.floor(h * 0.55), ROCK);
  tri(x + Math.floor(w * 0.45), y + Math.floor(h * 0.55), x + Math.floor(w * 0.75), y + 8, x + w, y + Math.floor(h * 0.55), 0x6e5238);
  // terraced open pit
  fillRect(x, y + Math.floor(h * 0.55), w, h - Math.floor(h * 0.55), SAND);
  fillRect(x + Math.floor(w * 0.08), y + Math.floor(h * 0.62), Math.floor(w * 0.84), 8, 0xb98a52);
  fillRect(x + Math.floor(w * 0.16), y + Math.floor(h * 0.72), Math.floor(w * 0.68), 8, 0xb98a52);
  fillRect(x + Math.floor(w * 0.26), y + Math.floor(h * 0.82), Math.floor(w * 0.48), 8, 0xb98a52);
  // haul truck
  fillRect(x + Math.floor(w * 0.55), y + h - 34, 52, 16, FLAME);
  fillRect(x + Math.floor(w * 0.55) + 36, y + h - 46, 16, 12, RED);
  fillCircle(x + Math.floor(w * 0.55) + 12, y + h - 16, 6, DARK);
  fillCircle(x + Math.floor(w * 0.55) + 40, y + h - 16, 6, DARK);
  // red alert banner
  fillRect(x, y, w, 16, RED);
}

// 2. Fujian tunnel fire: dark tunnel mouth, flames, road.
function sceneTunnel(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, DARK);
  fillRect(x, y, w, Math.floor(h * 0.3), 0x3a3f45);
  // tunnel arch
  fillRect(x + Math.floor(w * 0.18), y + Math.floor(h * 0.28), Math.floor(w * 0.64), Math.floor(h * 0.62), 0x111111);
  // flames
  for (let i = 0; i < 5; i++) {
    const fx = x + Math.floor(w * (0.28 + i * 0.1));
    tri(fx, y + h - 18, fx + 12, y + Math.floor(h * 0.42), fx + 24, y + h - 18, i % 2 === 0 ? FLAME : FLAME2);
  }
  fillRect(x + Math.floor(w * 0.3), y + h - 22, Math.floor(w * 0.4), 6, FLAME2);
  // road
  fillRect(x, y + h - 16, w, 16, 0x555555);
  for (let i = 0; i < 6; i++) fillRect(x + 8 + i * Math.floor(w / 6), y + h - 9, 18, 3, 0xf5e6a8);
  // smoke
  fillCircle(x + Math.floor(w * 0.3), y + Math.floor(h * 0.3), 14, 0x777777);
  fillCircle(x + Math.floor(w * 0.62), y + Math.floor(h * 0.26), 17, 0x888888);
  fillCircle(x + Math.floor(w * 0.5), y + Math.floor(h * 0.18), 12, 0x777777);
}

// 3. Fort Hood: US flag, columns, dawn sky.
function sceneFlag(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xd9c9a8);
  // flag
  const fx = x + Math.floor(w * 0.08);
  const fy = y + 10;
  const fw = Math.floor(w * 0.84);
  const fh = Math.floor(h * 0.52);
  for (let i = 0; i < 7; i++) fillRect(fx, fy + Math.floor((i * fh) / 7), fw, Math.ceil(fh / 7), i % 2 === 0 ? 0xb22234 : WHITE);
  fillRect(fx, fy, Math.floor(fw * 0.4), Math.floor(fh * 0.55), NAVY);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) fillCircle(fx + 8 + c * 14, fy + 8 + r * 10, 2, WHITE);
  // courthouse columns
  const by = y + Math.floor(h * 0.62);
  fillRect(x + Math.floor(w * 0.06), by, Math.floor(w * 0.88), 10, INK);
  for (let i = 0; i < 4; i++) fillRect(x + Math.floor(w * (0.12 + i * 0.22)), by + 10, 12, h - (by - y) - 26, INK);
  fillRect(x + Math.floor(w * 0.06), y + h - 16, Math.floor(w * 0.88), 8, INK);
}

// 4. Strait of Hormuz: sea, tanker, jet, sun.
function sceneSea(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  fillCircle(x + Math.floor(w * 0.78), y + 20, 18, FLAME2);
  fillRect(x, y + Math.floor(h * 0.55), w, h - Math.floor(h * 0.55), SEA);
  // waves
  for (let i = 0; i < 4; i++) {
    fillRect(x + 10 + i * 30, y + Math.floor(h * 0.62) + (i % 2) * 14, 22, 3, 0x9fd4e8);
    fillRect(x + 24 + i * 30, y + Math.floor(h * 0.78) + (i % 2) * 10, 22, 3, 0x9fd4e8);
  }
  // tanker
  const tx = x + Math.floor(w * 0.1);
  const ty = y + Math.floor(h * 0.58);
  fillRect(tx, ty, Math.floor(w * 0.55), 18, RED);
  fillRect(tx + 10, ty - 14, 20, 14, WHITE);
  fillRect(tx + Math.floor(w * 0.42), ty - 22, 8, 22, INK);
  fillRect(tx + 34, ty - 8, 12, 8, 0x333333);
  // jet silhouette
  const jx = x + Math.floor(w * 0.62);
  const jy = y + Math.floor(h * 0.28);
  fillRect(jx, jy, 46, 6, DARK);
  tri(jx + 40, jy, jx + 56, jy + 3, jx + 40, jy + 6, DARK);
  tri(jx + 16, jy, jx + 26, jy - 12, jx + 30, jy, DARK);
  tri(jx + 16, jy + 6, jx + 26, jy + 16, jx + 30, jy + 6, DARK);
}

// 5. Ukraine: dam wall, river, city skyline, smoke.
function sceneDam(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xc9d6de);
  // skyline
  fillRect(x + 8, y + 14, 22, 44, 0x5a6b7a);
  fillRect(x + 36, y + 6, 18, 52, 0x46586a);
  fillRect(x + 60, y + 20, 26, 38, 0x5a6b7a);
  fillRect(x + w - 40, y + 10, 20, 48, 0x46586a);
  fillRect(x + w - 70, y + 24, 22, 34, 0x5a6b7a);
  // smoke column
  fillCircle(x + Math.floor(w * 0.72), y + 16, 12, 0x777777);
  fillCircle(x + Math.floor(w * 0.76), y + 8, 9, 0x888888);
  // dam wall
  fillRect(x, y + Math.floor(h * 0.55), w, Math.floor(h * 0.2), 0x8a8f96);
  for (let i = 0; i < 6; i++) fillRect(x + 6 + i * Math.floor(w / 6), y + Math.floor(h * 0.55), 4, Math.floor(h * 0.2), 0x6a6f76);
  // river
  fillRect(x, y + Math.floor(h * 0.75), w, h - Math.floor(h * 0.75), 0x4a7fa5);
  for (let i = 0; i < 5; i++) fillRect(x + 12 + i * 34, y + Math.floor(h * 0.82) + (i % 2) * 10, 24, 3, 0xa8cce0);
}

// 6. Gambia: ballot box, flag stripes, sun.
function sceneVote(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, 0xead9a8);
  fillCircle(x + Math.floor(w * 0.8), y + 20, 16, FLAME2);
  // flag stripes (red, blue, green)
  fillRect(x, y + Math.floor(h * 0.18), w, 12, 0xce1126);
  fillRect(x, y + Math.floor(h * 0.18) + 12, w, 12, 0x0c1c8c);
  fillRect(x, y + Math.floor(h * 0.18) + 24, w, 12, GREEN);
  // ballot box
  const bx = x + Math.floor(w * 0.32);
  const by = y + Math.floor(h * 0.52);
  fillRect(bx, by, Math.floor(w * 0.36), 44, 0x8a5a2b);
  fillRect(bx - 6, by - 10, Math.floor(w * 0.36) + 12, 10, 0x6e4520);
  fillRect(bx + Math.floor(w * 0.15), by - 22, 6, 12, WHITE);
  fillRect(bx + Math.floor(w * 0.15) - 12, by - 34, 30, 16, WHITE);
  line(bx + Math.floor(w * 0.15) - 8, by - 26, bx + Math.floor(w * 0.15) - 2, by - 20, GREEN);
  line(bx + Math.floor(w * 0.15) - 2, by - 20, bx + Math.floor(w * 0.15) + 12, by - 32, GREEN);
  // ground
  fillRect(x, y + h - 18, w, 18, BUSH);
  // crowd dots
  for (let i = 0; i < 6; i++) {
    fillCircle(x + 14 + i * 16, y + h - 26, 4, i % 2 === 0 ? RED : NAVY);
  }
}

// ---------------------------------------------------------------------------
// Front page layout
// ---------------------------------------------------------------------------

const M = 28; // page margin
const CW = W - 2 * M; // content width

function kicker(x: number, y: number, s: string): void {
  drawText(s, x, y, 2, RED);
}

function panel(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, LIGHT);
  frame(x, y, w, h, INK, 2);
}

/** Panel with scene on top, headline + body below. */
function panelTopScene(
  x: number, y: number, w: number, h: number,
  kick: string, head: string, body: string, scene: (x: number, y: number, w: number, h: number) => void,
): void {
  panel(x, y, w, h);
  const pad = 12;
  const sceneH = Math.floor(h * 0.36);
  scene(x + 2, y + 2, w - 4, sceneH - 2);
  hline(x, y + sceneH, w, INK, 2);
  const tx = x + pad;
  let cy = y + sceneH + 10;
  kicker(tx, cy, kick);
  cy += 18;
  const headLines = wrap(head, w - 2 * pad, 3);
  for (const ln of headLines) {
    drawText(ln, tx, cy, 3, INK);
    cy += 26;
  }
  cy += 2;
  drawPara(body, tx, cy, w - 2 * pad, 2, INK, 17);
}

/** Panel with scene on the left, text on the right. */
function panelSideScene(
  x: number, y: number, w: number, h: number,
  kick: string, head: string, body: string, scene: (x: number, y: number, w: number, h: number) => void,
  sceneW: number,
): void {
  panel(x, y, w, h);
  scene(x + 2, y + 2, sceneW - 2, h - 4);
  vline(x + sceneW, y, h, INK, 2);
  const tx = x + sceneW + 16;
  const tw = w - sceneW - 32;
  let cy = y + 16;
  kicker(tx, cy, kick);
  cy += 20;
  const headLines = wrap(head, tw, 3);
  for (const ln of headLines) {
    drawText(ln, tx, cy, 3, INK);
    cy += 27;
  }
  cy += 4;
  drawPara(body, tx, cy, tw, 2, INK, 18);
}

// --- Masthead ---
drawTextCentered('THE WORLD TODAY', W / 2, 20, 7, INK);
hline(M, 82, CW, INK, 3);
drawTextCentered('SUNDAY, 6 DECEMBER 2026', W / 2, 92, 4, RED);
drawTextCentered('SIX STORIES FROM AROUND THE WORLD - IN ONE PAGE', W / 2, 126, 2, GREY);
hline(M, 140, CW, INK, 2);

// --- Lead story: Reko Diq siege ends ---
panelSideScene(
  M, 152, CW, 196,
  'PAKISTAN - CONFLICT',
  'SIEGE AT REKO DIQ ENDS: 8 HOSTAGES DEAD',
  'Gunmen seized the copper-gold mine in Balochistan and held dozens of workers. Troops stormed the camp and killed all seven attackers. One soldier also died.',
  sceneMine,
  380,
);

// --- Row A: three panels ---
const rowAY = 360;
const rowAH = 252;
const gap = 12;
const colW = Math.floor((CW - 2 * gap) / 3);
panelTopScene(M, rowAY, colW, rowAH,
  'CHINA - DISASTER',
  '26 KILLED IN TUNNEL FIRE',
  'A truck fire trapped a bus in a Fujian tunnel. Five detained.',
  sceneTunnel);
panelTopScene(M + colW + gap, rowAY, colW, rowAH,
  'UNITED STATES - JUSTICE',
  'FORT HOOD SHOOTER EXECUTED',
  'Hasan shot by firing squad. First US military execution in decades.',
  sceneFlag);
panelTopScene(M + 2 * (colW + gap), rowAY, colW, rowAH,
  'HORMUZ - STANDOFF',
  'F-16 DOWN AS IRAN HOLDS FIRM',
  'Tehran sets terms to reopen the strait. A US jet crashed; the pilot was rescued.',
  sceneSea);

// --- Row B: two panels ---
const rowBY = 624;
const rowBH = 236;
const halfW = Math.floor((CW - gap) / 2);
panelSideScene(M, rowBY, halfW, rowBH,
  'UKRAINE - WAR',
  'STRIKES HIT KYIV AND KANIV DAM',
  'Russian attacks killed at least 12. A dam was targeted and a shopping centre hit.',
  sceneDam,
  200);
panelSideScene(M + halfW + gap, rowBY, halfW, rowBH,
  'GAMBIA - ELECTION',
  'GAMBIANS VOTE ON THIRD TERM',
  'President Barrow seeks a third term against six rivals. Voters cite high prices and power cuts.',
  sceneVote,
  200);

// --- Markets ticker ---
const tickY = 876;
fillRect(M, tickY, CW, 34, INK);
drawTextCentered('MARKETS: BITCOIN BELOW $41,000, DOWN 33% IN A MONTH - S&P 500 -1.47%', W / 2, tickY + 10, 2, WHITE);

// --- Footer: sources ---
drawTextCentered('SOURCES: BBC - THE GUARDIAN - REUTERS - CBS - AL JAZEERA - XINHUA', W / 2, 924, 2, GREY);
drawTextCentered('ALL STORIES REPORTED ON SUNDAY 6 DECEMBER 2026', W / 2, 946, 2, GREY);
hline(M, 972, CW, INK, 2);
drawTextCentered('THE WORLD TODAY - 6 DECEMBER 2026', W / 2, 984, 2, INK);

// ---------------------------------------------------------------------------
// Write the image
// ---------------------------------------------------------------------------

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
const png = encodePNG();
writeFileSync(join(outDir, 'entry.png'), png);
console.log(`wrote entry.png: ${png.length} bytes, ${W}x${H}`);
