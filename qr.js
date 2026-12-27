// Makes the square code on a printed label. Text up to 106 letters, medium error correction, so a scuffed label still scans.
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x * 2 ^ (x > 127 ? 285 : 0); }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
const V = [0, [10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27]]; // size: [check bytes, blocks, bytes in each]
function check(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const h = [...g, 0]; g.forEach((c, j) => { h[j + 1] ^= mul(c, EXP[i]); }); g = h; }
  const r = [...data, ...Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const k = r[i]; if (k) g.forEach((c, j) => { r[i + j] ^= mul(c, k); }); } return r.slice(data.length);
}
const MASK = [(y, x) => (y + x) % 2, (y) => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => ((y >> 1) + (x / 3 | 0)) % 2, (y, x) => (y * x) % 2 + (y * x) % 3, (y, x) => ((y * x) % 2 + (y * x) % 3) % 2, (y, x) => ((y + x) % 2 + (y * x) % 3) % 2];
export function qr(text) { // rows of true (dark) and false
  const b = [...new TextEncoder().encode(text)], v = V.findIndex((s) => s && s[1] * s[2] >= b.length + 2); if (v < 0) throw new Error('too long for a label');
  const [n, blocks, size] = V[v], cap = blocks * size, bits = []; const push = (x, k) => { for (let i = k - 1; i >= 0; i--) bits.push(x >> i & 1); };
  push(4, 4); push(b.length, 8); b.forEach((x) => push(x, 8)); push(0, Math.min(4, cap * 8 - bits.length));
  const bytes = []; for (let i = 0; i < bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join('').padEnd(8, '0'), 2)); for (let i = 0; bytes.length < cap; i++) bytes.push(i % 2 ? 17 : 236);
  const D = Array.from({ length: blocks }, (_, i) => bytes.slice(i * size, (i + 1) * size)), C = D.map((d) => check(d, n)), all = [];
  for (let i = 0; i < size; i++) D.forEach((d) => all.push(d[i])); for (let i = 0; i < n; i++) C.forEach((c) => all.push(c[i]));
  const S = 17 + 4 * v, M = Array.from({ length: S }, () => Array(S).fill(null)), set = (y, x, d) => { if (y >= 0 && x >= 0 && y < S && x < S) M[y][x] = !!d; };
  for (const [Y, X] of [[0, 0], [0, S - 7], [S - 7, 0]]) for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) { const r = Math.max(Math.abs(y - 3), Math.abs(x - 3)); set(Y + y, X + x, r !== 2 && r < 4); }
  if (v > 1) for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) set(S - 7 + y, S - 7 + x, Math.max(Math.abs(y), Math.abs(x)) !== 1);
  for (let i = 8; i < S - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const form = (m, k) => { let e = k << 10; for (let i = 14; i > 9; i--) if (e >> i & 1) e ^= 0x537 << (i - 10); const f = ((k << 10) | e) ^ 0x5412, at = (i) => f >> i & 1; for (let i = 0; i < 15; i++) { const y = i < 6 ? i : i < 8 ? i + 1 : S - 15 + i; m[y][8] = !!at(i); const x = i < 8 ? S - 1 - i : i < 9 ? 7 : 14 - i; m[8][x] = !!at(i); } m[S - 8][8] = true; };
  form(M, 0); const open = []; let up = true; for (let x = S - 1; x > 0; x -= 2) { if (x === 6) x--; for (let i = 0; i < S; i++) { const y = up ? S - 1 - i : i; for (const c of [x, x - 1]) if (M[y][c] === null) open.push([y, c]); } up = !up; }
  let best, low = Infinity;
  for (let k = 0; k < 8; k++) {
    const m = M.map((r) => [...r]); open.forEach(([y, x], i) => { m[y][x] = !!((all[i >> 3] >> (7 - i % 8) & 1) ^ (MASK[k](y, x) === 0 ? 1 : 0)); }); form(m, k);
    let p = 0, dark = 0; for (const g of [m, m[0].map((_, x) => m.map((r) => r[x]))]) for (const r of g) { let run = 1; for (let i = 1; i <= S; i++) { if (r[i] === r[i - 1]) run++; else { if (run > 4) p += run - 2; run = 1; } } const s = r.map(Number).join(''); for (const f of ['10111010000', '00001011101']) for (let i = s.indexOf(f); i >= 0; i = s.indexOf(f, i + 1)) p += 40; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { dark += m[y][x]; if (y && x && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3; }
    p += Math.floor(Math.abs(dark / S / S * 20 - 10)) * 10; if (p < low) { low = p; best = m; }
  }
  return best;
}
export const qrSVG = (text) => { const m = qr(text), S = m.length + 8; return `<svg class="qr" viewBox="0 0 ${S} ${S}" shape-rendering="crispEdges" aria-hidden="true"><path fill="#fff" d="M0 0h${S}v${S}H0z"/><path d="${m.map((r, y) => r.map((d, x) => (d ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join('')}"/></svg>`; };
