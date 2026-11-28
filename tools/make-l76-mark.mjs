// Makes site/img/l76-mark.png: the L76 app icon (site/img/home-icon.png) with its white background made clear, for use on navy
// (the news list's placeholder for a story with no picture, Ben, Nov 28 2026). The amber L keeps its color; the light gray "76"
// becomes a soft white so it reads on navy. No packages: a small PNG reader and writer.   node tools/make-l76-mark.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
const src = fs.readFileSync('site/img/home-icon.png');
let p = 8, w, h, ct, idat = [];
while (p < src.length) { const len = src.readUInt32BE(p), type = src.toString('ascii', p + 4, p + 8), d = src.subarray(p + 8, p + 8 + len);
  if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8) throw new Error('8-bit PNG expected'); } else if (type === 'IDAT') idat.push(d); p += 12 + len; }
const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 0; if (!bpp) throw new Error('RGB or RGBA PNG expected');
const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(h * stride);
for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], s = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
  for (let x = 0; x < stride; x++) { const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
    let v = s[x]; if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
    px[y * stride + x] = v & 255; } }
// darkest gray of the "76" (unsaturated, visible pixels)
let g76 = 255; for (let i = 0; i < w * h; i++) { const r = px[i * bpp], g = px[i * bpp + 1], b = px[i * bpp + 2], al = bpp === 4 ? px[i * bpp + 3] : 255;
  if (al > 200 && Math.max(r, g, b) - Math.min(r, g, b) < 20) g76 = Math.min(g76, Math.min(r, g, b)); }
const out = Buffer.alloc(h * (w * 4 + 1)), AMBER = [255, 158, 11], SOFT = [232, 236, 242];
for (let y = 0; y < h; y++) { out[y * (w * 4 + 1)] = 0;
  for (let x = 0; x < w; x++) { const i = (y * w + x) * bpp, r = px[i], g = px[i + 1], b = px[i + 2], al0 = bpp === 4 ? px[i + 3] / 255 : 1;
    const sat = Math.max(r, g, b) - Math.min(r, g, b); let col, al;
    if (sat > 30) { col = AMBER; al = Math.min(1, (255 - b) / (255 - AMBER[2])); }                 // the L (and its smooth edge)
    else { col = SOFT; al = Math.max(0, Math.min(1, (255 - Math.min(r, g, b)) / Math.max(1, 255 - g76))); }   // the 76, or background
    const o = y * (w * 4 + 1) + 1 + x * 4; out[o] = col[0]; out[o + 1] = col[1]; out[o + 2] = col[2]; out[o + 3] = Math.round(255 * al * al0); } }
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t, 'ascii'), d]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
fs.writeFileSync('site/img/l76-mark.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
console.log(`site/img/l76-mark.png ${w}x${h}, "76" gray ${g76}`);
