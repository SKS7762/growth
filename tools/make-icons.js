// Generates the app icons (pure Node, no dependencies): node tools/make-icons.js
const zlib = require('zlib'), fs = require('fs'), path = require('path');
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const c1 = [124, 140, 255], c2 = [177, 140, 255], bg = [11, 16, 32];
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      let col = mix(bg, [30, 42, 96], Math.max(0, 1 - Math.hypot(u - .85, v + .1) * 1.4));
      // growth ring + rising leaf arrow
      const d = Math.hypot(u - .5, v - .5), ring = Math.abs(d - .30) < .045;
      const ang = Math.atan2(v - .5, u - .5), onArc = ang > -2.2 && ang < 1.9; // open gap top-left
      if (ring && onArc) col = mix(c1, c2, v);
      // upward arrow (stem + head) in the middle
      const stem = Math.abs(u - .5) < .035 && v > .36 && v < .66;
      const head = v >= .30 && v < .45 && Math.abs(u - .5) < (v - .30) * .75 + .005 ? false : false;
      const tri = v > .27 && v < .44 && Math.abs(u - .5) < (v - .27) * .9;
      if (stem || tri) col = mix(c1, c2, .5);
      const i = y * (size * 4 + 1) + 1 + x * 4;
      raw[i] = col[0]; raw[i + 1] = col[1]; raw[i + 2] = col[2]; raw[i + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const out = path.join(__dirname, '..', 'app', 'icons'); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon-192.png'), png(192));
fs.writeFileSync(path.join(out, 'icon-512.png'), png(512));
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), png(180));
console.log('icons written to', out);
