import assert from 'node:assert'; import { findShelves } from '../photo.js';
// drawn furniture: columns of shelves with clutter on them, a light front edge on each shelf and shadow beneath it
let seed = 7; const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
function draw(cols, w = 300, h = 400) {
  const p = new Uint8Array(w * h).fill(90), box = (x0, y0, x1, y1, v) => { for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(w, x1); x++) p[y * w + x] = v + (R() - 0.5) * 6; }; box(0, 0, w, h, 90);
  const cw = w / cols.length; cols.forEach((n, c) => { const sh = h / n; for (let i = 0; i < n; i++) { const y = i * sh; box(c * cw, y, (c + 1) * cw, y + sh * 0.15, 45); for (let x = c * cw + 8; x < (c + 1) * cw - 20; x += 14 + R() * 20) if (R() < 0.6) box(x, y + sh * (0.35 + R() * 0.4), x + 8 + R() * 10, y + sh, 30 + R() * 200); if (i) box(c * cw, y - 3, (c + 1) * cw, y + 3, 190); } if (c) box(c * cw - 4, 0, c * cw + 4, h, 190); }); return [p, w, h];
}
let right = 0; const all = [[3], [5], [2, 4], [4, 4], [3, 5], [6], [2, 3, 4], [4, 2]]; for (const c of all) { const got = findShelves(...draw(c)).map((x) => x.parts.length); if (got.join() === c.join()) right++; else console.log('wanted', c, 'got', got); }
assert(right >= all.length - 1, `${right} of ${all.length}`); assert.equal(findShelves(new Uint8Array(300 * 300).fill(120), 300, 300).length, 1); console.log('photo ok', right, 'of', all.length);
