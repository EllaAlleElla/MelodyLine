// Draws build/icon.png (a melody line on a rounded square) with no dependencies.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SIZE = 512;
const points = [[96, 330], [200, 210], [304, 290], [416, 150]];

const segmentDistance = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const cover = (distance) => Math.max(0, Math.min(1, 0.5 - distance));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const radius = 112;
    const qx = Math.max(Math.abs(x + 0.5 - SIZE / 2) - (SIZE / 2 - 8 - radius), 0);
    const qy = Math.max(Math.abs(y + 0.5 - SIZE / 2) - (SIZE / 2 - 8 - radius), 0);
    const alpha = cover(Math.hypot(qx, qy) - radius);
    let color = mix([108, 156, 255], [72, 82, 190], (x + y) / (SIZE * 2));
    let line = Infinity;
    for (let i = 1; i < points.length; i++) line = Math.min(line, segmentDistance(x, y, points[i - 1], points[i]));
    color = mix(color, [255, 255, 255], cover(line - 13) * 0.85);
    const dot = Math.min(...points.map(([px, py]) => Math.hypot(x - px, y - py)));
    color = mix(color, [255, 255, 255], cover(dot - 36));
    raw.set([...color.map(Math.round), Math.round(alpha * 255)], y * (SIZE * 4 + 1) + 1 + x * 4);
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => (buf.reduce((c, b) => crcTable[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
const chunk = (type, data) => {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(body));
  return Buffer.concat([head, body, tail]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr.set([8, 6, 0, 0, 0], 8);

mkdirSync(new URL('../build/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('../build/icon.png', import.meta.url),
  Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]),
);
