// Finds the shelves in a photo of furniture, on the device, with plain arithmetic (no AI service, and the photo goes nowhere).
// It looks for long straight edges: upright ones that split the furniture into columns, level ones that are shelves.
// `px` is gray, 0-255, w × h, already cut to the inside of the furniture. Gives columns of sections, all as parts of 1.
export function findShelves(px, w, h) {
  const at = (x, y) => px[y * w + x], gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; gx[i] = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) / 8;
    gy[i] = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) / 8;
  }
  // how much of a slightly tilted line really is an edge, the same way round all along it
  const upright = (x0, tilt, a, b) => { let p = 0, m = 0; for (let y = a; y < b; y++) { const x = Math.round(x0 + tilt * (y - h / 2)); if (x < 1 || x >= w - 1) continue; const i = y * w + x, g = gx[i]; if (Math.abs(g) > 1.6 && Math.abs(g) > Math.abs(gy[i])) { if (g > 0) p++; else m++; } } return Math.max(p, m) / (b - a); };
  const level = (y0, tilt, a, b) => { let p = 0, m = 0; const mid = (a + b) / 2; for (let x = a; x < b; x++) { const y = Math.round(y0 + tilt * (x - mid)); if (y < 1 || y >= h - 1) continue; const i = y * w + x, g = gy[i]; if (Math.abs(g) > 1.6 && Math.abs(g) > Math.abs(gx[i])) { if (g > 0) p++; else m++; } } return Math.max(p, m) / (b - a); };
  const best = (f, n, tilts, need, gap) => { const s = []; for (let v = 0; v < n; v++) { let top = 0; for (const t of tilts) top = Math.max(top, f(v, t)); s.push(top); } const out = []; for (let v = 0; v < n; v++) if (s[v] >= need && s.slice(Math.max(0, v - gap), v + gap + 1).every((z) => z <= s[v]) && !out.some((o) => v - o.v < gap)) out.push({ v, s: s[v] }); return out; };
  const T = [-0.08, -0.06, -0.04, -0.02, 0, 0.02, 0.04, 0.06, 0.08], tilted = (f, v) => T.reduce((b, t) => { const x = f(v, t); return x > b[0] ? [x, t] : b; }, [-1, 0]);
  const mean = (x0, x1, y0, y1) => { let t = 0, n = 0; for (let y = Math.max(0, y0 | 0); y < Math.min(h, y1); y++) for (let x = x0; x < x1; x++) { t += at(x, y); n++; } return n ? t / n : 0; };

  // columns: between upright edges that run nearly the whole height; anything very narrow between two of them is the post itself
  const lines = [0, ...best((x, t) => upright(x, t, Math.round(h * 0.03), Math.round(h * 0.97)), w, T, 0.7, Math.round(w * 0.03)).map((o) => o.v).filter((v) => v > w * 0.05 && v < w * 0.95), w - 1];
  let cols = []; for (let i = 1; i < lines.length; i++) if (lines[i] - lines[i - 1] >= w * 0.13) cols.push([lines[i - 1], lines[i]]);
  if (!cols.length || cols.length > 5) cols = [[0, w - 1]];

  const out = cols.map(([a, b]) => {
    const pad = Math.max(2, Math.round((b - a) * 0.04)), A = a + pad, B = b - pad, mid = (A + B) / 2, f = (y, t) => level(y, t, A, B);
    const found = best(f, h, T, 0.5, Math.round(h * 0.03)).filter((o) => o.v > h * 0.05 && o.v < h * 0.95).map((o) => {
      const [, tilt] = tilted(f, o.v), row = (d) => { const v = []; for (let x = A; x < B; x++) { const y = Math.round(o.v + d + tilt * (x - mid)); if (y >= 0 && y < h) v.push(at(x, y)); } return v; }, avg = (d0, d1) => { let t = 0, n = 0; for (let d = d0; d <= d1; d++) for (const x of row(d)) { t += x; n++; } return n ? t / n : 0; };
      let even = 0; for (const d of [-3, -2, -1, 1, 2, 3]) { const v = row(d); for (let c = 0; c < 256; c += 3) even = Math.max(even, v.filter((z) => Math.abs(z - c) <= 9).length / (v.length || 1)); }
      return { y: o.v, s: o.s, even, on: avg(-2, 1), above: avg(-9, -5), below: avg(4, 9) };
    });
    // how busy a stretch is: clothes on hangers have lots of upright edges, a drawer or bin front has almost none of any kind
    const busy = (y0, y1) => { let u = 0, l = 0, n = 0; for (let y = Math.round(y0) + 4; y < y1 - 4; y++) for (let x = A; x < B; x++) { const i = y * w + x; if (Math.abs(gx[i]) > 4) u++; if (Math.abs(gy[i]) > 4) l++; n++; } return n ? [u / n, l / n] : [0, 0]; };
    const flat = (y) => { const [u, l] = busy(y, Math.min(h * 0.97, y + h * 0.12)); return u < 0.12 && l < 0.12; };
    const shelf = (o) => o.below < o.on * 0.8 || o.below < o.above * 0.7 || (o.s > 0.9 && o.even > 0.9 && o.below < o.above && Math.abs(o.on - o.below) > 12);
    const good = found.filter((o) => o.s >= 0.78 && o.even >= 0.75), sure = good.filter(shelf).map((o) => o.y);
    // dark above and light below is either the front of a bin or drawer, or just where a shelf's shadow ends: a shadow is short
    const fronts = good.filter((o) => !shelf(o) && o.below > o.above * 1.25 && flat(o.y)).filter((o) => { const up = Math.max(0, ...sure.filter((y) => y < o.y)), down = Math.min(h, ...sure.filter((y) => y > o.y)); return o.y - up > (down - up) * 0.35; }).map((o) => o.y);
    let cuts = [...sure, ...fronts].sort((x, y) => x - y);
    // a thin dark strip right under a shelf, with light below it, is that shelf's shadow and not another shelf
    for (let i = 1; i < cuts.length; i++) { const t = cuts[i] - cuts[i - 1], next = (cuts[i + 1] ?? h) - cuts[i]; if (t < h * 0.1 && t < next * 0.35 && mean(A, B, cuts[i - 1] + 5, cuts[i] - 2) < mean(A, B, cuts[i] + 3, cuts[i] + 3 + t) * 0.85) cuts.splice(i--, 1); }
    // shelves are often evenly spaced, so a half-hidden one counts if it's right where the next one should be
    if (cuts.length >= 2) { const gap = cuts[cuts.length - 1] - cuts[cuts.length - 2]; const next = found.find((o) => o.y > cuts[cuts.length - 1] && Math.abs(o.y - cuts[cuts.length - 1] - gap) < h * 0.03); if (next && gap > h * 0.1) cuts.push(next.y); }
    cuts = cuts.filter((y, i) => !i || y - cuts[i - 1] > h * 0.05).slice(0, 11);
    const ends = [0, ...cuts, h];
    return { x: a / w, w: (b - a) / w, parts: ends.slice(1).map((y1, i) => { const y0 = ends[i], [u, l] = busy(y0, y1), tall = (y1 - y0) / h; return { h: tall, kind: tall > 0.3 && u > 0.2 && u > l * 1.25 ? 'rod' : i && u < 0.1 && l < 0.1 && mean(A, B, y0 + 6, y1 - 6) > mean(A, B, y0 - 12, y0 - 4) * 1.4 ? 'bin' : 'shelf' }; }) };
  });
  const quiet = (c) => { const a = Math.round(c.x * w) + 3, b = Math.round((c.x + c.w) * w) - 3; let n = 0, t = 0; for (let y = 3; y < h - 3; y += 2) for (let x = a; x < b; x++) { if (Math.abs(gx[y * w + x]) + Math.abs(gy[y * w + x]) > 6) n++; t++; } return n / t < 0.06; };
  const keep = out.filter((c) => c.parts.length > 1 || !quiet(c)); return keep.length ? keep : out; // an open door or a side panel isn't a column
}

// The part of a photo between four corners (top left, top right, bottom right, bottom left, as parts of 1), straightened out: rgb, w × h.
// Boards look bent and leaning when the picture is taken from an angle; after this they're level and upright.
export function flatten(d, W, H, q, w, h, c = 4) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q.map(([x, y]) => [x * W, y * H]), ax = x1 - x2, bx = x3 - x2, sx = x0 - x1 + x2 - x3, ay = y1 - y2, by = y3 - y2, sy = y0 - y1 + y2 - y3, D = ax * by - bx * ay || 1e-9;
  const g = (sx * by - bx * sy) / D, k = (ax * sy - sx * ay) / D, m = [x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0], out = new Uint8ClampedArray(w * h * 3), S = Math.max(1, Math.min(4, Math.round(W * (q[1][0] - q[0][0]) / w)));
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) { let r = 0, gr = 0, b = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const U = (u + (i + 0.5) / S) / w, V = (v + (j + 0.5) / S) / h, z = g * U + k * V + 1, X = Math.min(W - 1, Math.max(0, ((m[0] * U + m[1] * V + m[2]) / z) | 0)), Y = Math.min(H - 1, Math.max(0, ((m[3] * U + m[4] * V + m[5]) / z) | 0)), p = (Y * W + X) * c; r += d[p]; gr += d[p + 1]; b += d[p + 2]; } const o = (v * w + u) * 3, n = S * S; out[o] = r / n; out[o + 1] = gr / n; out[o + 2] = b / n; }
  return out;
}

// What the piece is and how it's laid out. `rgb` is straightened, w × h. hint: 'shelf', 'bin' or 'drawer' when the person said so.
// → { what: 'bins' | 'bookcase' | 'armoire' | 'drawers' | 'shelves', cols: [{ x, w, parts: [{ h, kind, n }] }] }; n > 1 is that many side by side.
export function findLayout(rgb, w, h, hint = '') {
  const N = w * h, L = new Float32Array(N), R = new Float32Array(N), G = new Float32Array(N), px = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2], s = r + g + b + 24; L[i] = (r + g + b) / 3; R[i] = (r + 8) / s; G[i] = (g + 8) / s; px[i] = r * 0.299 + g * 0.587 + b * 0.114; }
  findLayout.sure = 0; const stack = hint === 'shelf' || hint === 'drawer' ? null : lids(), grid = hint === 'bin' ? null : boards();
  let cols = stack || grid || findShelves(px, w, h).map((c) => ({ ...c, parts: c.parts.map((p) => ({ ...p, n: 1 })) }));
  if (hint) cols = cols.map((c) => ({ ...c, parts: c.parts.map((p) => ({ ...p, kind: hint })) }));
  const all = cols.flatMap((c) => c.parts), is = (k) => all.every((p) => p.kind === k);
  return { what: all.some((p) => p.kind === 'rod') ? 'armoire' : is('bin') ? 'bins' : is('drawer') ? 'drawers' : all.reduce((n, p) => n + p.n, 0) >= 4 ? 'bookcase' : 'shelves', cols };

  // Every pixel of about one color, and how much of each level strip has it. Strips may sag or lean a little, so each third is matched on its own.
  // `slope`: how much brighter it gets from left to right, for furniture that's all one color and only the shading tells a board from its backing.
  function paint(r, g, l, lo, hi, near, slope = 0) { const m = new Uint8Array(N), at = Float32Array.from({ length: w }, (_, x) => l * Math.exp(slope * (x / w - 0.5))), nn = near * near; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const q = at[x]; if (L[i] > q * lo && L[i] < q * hi) { const a = R[i] - r, b = G[i] - g; if (a * a + b * b < nn) m[i] = 1; } } return m; }
  function ways() { return colors().flatMap(([r, g, l, share]) => [[r, g, l, 0.45, 1.9, 0, share], ...[-0.6, -0.3, 0, 0.3, 0.6].map((k) => [r, g, l, 0.84, 1.2, k, share])]); }
  function strips(m, from = 0, to = w, T = 6) { const sum = Array.from({ length: T }, (_, t) => { const a = Math.round(from + (to - from) * t / T), b = Math.round(from + (to - from) * (t + 1) / T); return Float32Array.from({ length: h }, (_, y) => { let n = 0; for (let x = a; x < b; x++) n += m[y * w + x]; return n / (b - a); }); }), slack = Math.round(h * 0.008); return Float32Array.from({ length: h }, (_, y) => { let s = 0; for (const c of sum) { let top = 0; for (let d = -slack; d <= slack; d++) top = Math.max(top, c[y + d] || 0); s += top; } return s / T; }); }
  // the colors worth trying: the ones there's a fair amount of
  function colors() { const bins = new Map(); for (let y = 1; y < h; y += 2) for (let x = 1; x < w; x += 2) { const i = y * w + x, k = `${Math.round(R[i] / 0.03)},${Math.round(G[i] / 0.03)},${Math.round(Math.log2(L[i] + 12) * 1.6)}`, b = bins.get(k) || [0, 0, 0, 0]; b[0]++; b[1] += R[i]; b[2] += G[i]; b[3] += L[i]; bins.set(k, b); } return [...bins.values()].filter((b) => b[0] > N / 4 * 0.006).sort((a, b) => b[0] - a[0]).slice(0, 26).map((b) => [b[1] / b[0], b[2] / b[0], b[3] / b[0], b[0] * 4 / N]); }
  function bands(s, need, join, thick) { const out = []; let a = -1; for (let y = 0; y <= h; y++) { const on = y < h && s[y] >= need; if (on && a < 0) a = y; if (!on && a >= 0) { const p = out[out.length - 1]; if (p && a - p[1] <= join) p[1] = y; else out.push([a, y]); a = -1; } } return out.filter(([p, q]) => q - p >= h * 0.006 && q - p <= h * thick); }

  // Stacked bins: lids of one color, about evenly spaced, with plain fronts of another color between them
  function lids() {
    let best = null; const mid = [Math.round(w * 0.12), Math.round(w * 0.88)];
    for (const [r, g, l, lo, hi, slope, share] of ways()) {
      if (share > 0.5) continue; const s = strips(paint(r, g, l, lo, hi, 0.055, slope)), bs = bands(s, 0.55, Math.round(h * 0.022), 0.2); if (bs.length < 2 || bs.length > 9) continue;
      const tops = bs.map((b) => b[0]), end = bs[bs.length - 1][1], gaps = tops.slice(1).map((y, i) => y - tops[i]), avg = gaps.reduce((a, b) => a + b, 0) / gaps.length; if (gaps.some((x) => Math.abs(x - avg) > avg * 0.4) || avg < h * 0.07) continue;
      const cuts = [...tops]; if (h - end < avg * 0.35) cuts.pop(); if (tops[0] > avg * 0.6) cuts.unshift(0); if (cuts.length < 2 || tops[0] > avg * 1.3) continue; // the last strip can be the floor, or the first lid can be out of the picture
      // the fronts: plain, all alike, and clearly another color than the lids
      const fronts = cuts.map((y, i) => { const lid = bs.find((b) => b[0] >= y - 1 && b[0] < y + avg * 0.5 && b[0] === y), a = (lid ? lid[1] : y) + 3, b = (cuts[i + 1] ?? h) - 3; let n = 0, sr = 0, sg = 0, sl = 0, busy = 0; for (let yy = a; yy < b; yy++) for (let x = mid[0]; x < mid[1]; x++) { const i1 = yy * w + x; n++; sr += R[i1]; sg += G[i1]; sl += L[i1]; if (Math.abs(L[i1 + 1] - L[i1 - 1]) + Math.abs(L[Math.min(N - 1, i1 + w)] - L[i1 - w]) > 22) busy++; } return n ? { r: sr / n, g: sg / n, l: sl / n, busy: busy / n } : null; });
      if (fronts.some((f) => !f || f.busy > 0.16)) continue; const plain = Math.max(...fronts.map((f) => f.busy)) < 0.05; const far = fronts.map((f) => Math.max(Math.hypot(f.r - r, f.g - g) / 0.07, Math.abs(Math.log2((f.l + 10) / (l + 10))) / 1.1)); if (Math.min(...far) < (hint === 'bin' ? 0.2 : plain ? 1 : 1.6)) continue;
      const score = bs.reduce((a, [p, q]) => a + Math.max(...s.slice(p, q)), 0) / bs.length + cuts.length * 0.03 - fronts.reduce((a, f) => a + f.busy, 0) / fronts.length; if (!best || score > best.score) best = { score, cuts, far, busy: fronts.map((f) => f.busy) };
    }
    findLayout.lids = best; if (!best) return null; const ends = [...best.cuts, h]; ends[0] = 0; return [{ x: 0, w: 1, parts: best.cuts.map((_, i) => ({ h: (ends[i + 1] - ends[i]) / h, kind: 'bin', n: 1 })) }];
  }

  // Bookcases: level boards of one color right across, then upright boards of the same color in each row. Rows can be divided in different places.
  function boards() {
    const tried = [];
    function pick(rows, thick) {
      // book spines can look like upright boards, so of every way to divide a row take the most sensible: sure boards, and no slivers
      rows = rows.map((ds, i) => ds.map((d) => (rows.some((o, k) => k !== i && o.some((z) => z.peak > 0.93 && Math.abs(z.c - d.c) < w * 0.03 && Math.abs(z.wide - d.wide) < 6)) ? { ...d, peak: Math.min(1, d.peak + 0.2) } : d))); // in line with one in another row
      const sure = rows.flat().filter((d) => d.peak >= 0.97).map((d) => d.wide).sort((x, y) => x - y), usual = sure.length > 1 ? sure[Math.floor(sure.length * 0.6)] : Math.min(thick, w * 0.04);
      const good = rows.map((ds) => ds.filter((d) => d.wide >= usual * 0.6 && d.wide <= usual * 2 + 2)), lone = good.filter((d) => d.length).length < 2, div = good.map((ds) => {
        const c = ds.sort((x, y) => y.peak - x.peak).slice(0, 6).filter((d) => d.peak > (lone ? 0.97 : 0.8)); let top = [0, []];
        for (let k = 1; k < 1 << c.length; k++) { const on = c.filter((_, i) => k >> i & 1).sort((x, y) => x.c - y.c), xs = [0, ...on.map((d) => d.c), w], ws = xs.slice(1).map((x, i) => x - xs[i]), v = 0.5 + on.reduce((t, d) => t + (d.peak - 0.6) * 0.75, 0) - (1 - Math.min(...ws) / Math.max(...ws)); if (v > top[0]) top = [v, on]; } return top[1];
      });
      return div;
    }
    const even = (hs) => 1 - Math.sqrt(hs.reduce((t, x) => t + (x / (h / hs.length) - 1) ** 2, 0) / hs.length);
    let best = null;
    for (const [r, g, l, lo, hi, slope] of ways()) {
      const m = paint(r, g, l, lo, hi, 0.05, slope), s = strips(m), sorted = [...s].sort((a, b) => a - b), base = sorted[Math.round(h * 0.4)]; if (base > 0.4) continue;
      const need = Math.max(0.42, base + 0.24); let bs = bands(s, need, Math.round(h * 0.012), 0.075).filter(([a, b]) => { const y = (a + b) / 2; return y > h * 0.06 && y < h * 0.95; }).filter(([a, b]) => Math.max(...s.slice(a, b)) > need + 0.06);
      if (!bs.length) continue; const mids = [0, ...bs.map(([a, b]) => (a + b) / 2), h], hs = mids.slice(1).map((y, i) => y - mids[i]), typical = [...hs].sort((a, b) => a - b)[hs.length >> 1]; if (hs.some((x) => x < typical * 0.4) || bs.length > 11) continue;
      // an upright board that runs the whole height splits it into columns, and each column has shelves of its own
      const tall = new Float32Array(w); for (let t = 0; t < 12; t++) { const y0 = Math.round(h * t / 12), y1 = Math.round(h * (t + 1) / 12); for (let x = Math.round(w * 0.08); x < w * 0.92; x++) { let top = 0; for (let d = -2; d <= 2; d++) { let n = 0; for (let y = y0; y < y1; y++) n += m[y * w + x + d]; top = Math.max(top, n / (y1 - y0)); } tall[x] += top > 0.6 ? 1 / 12 : 0; } }
      const post = [...tall].some((v, x) => v > 0.8 && tall[Math.max(0, x - Math.round(w * 0.05))] < 0.55 && tall[Math.min(w - 1, x + Math.round(w * 0.05))] < 0.55);
      // boards that are only on one side of it: each column has its own shelves. The same on both sides: they go right across
      const posts = post ? [...tall].map((v, x) => [v, x]).filter(([v]) => v > 0.8).sort((x, y) => y[0] - x[0]).reduce((k, [, x]) => (k.every((z) => Math.abs(z - x) > w * 0.09) ? [...k, x] : k), []).sort((x, y) => x - y) : [], ends = [0, ...posts, w], sides = post ? ends.slice(1).map((x, i) => strips(m, ends[i] + w * 0.03, x - w * 0.03, 3)) : [];
      const across = !sides.some((p, i) => bands(p, 0.72, Math.round(h * 0.012), 0.075).filter(([y0, y1]) => (y0 + y1) / 2 > h * 0.07 && (y0 + y1) / 2 < h * 0.94).some(([y0, y1]) => sides.some((q, n) => n !== i && Math.max(0, ...q.slice(Math.max(0, y0 - Math.round(h * 0.02)), y1 + Math.round(h * 0.02))) < 0.3)));
      const thick = [...bs].map(([a, b]) => b - a).sort((x, y) => x - y)[bs.length >> 1]; if (even(hs) < 0.55) continue;
      const rows = hs.map((_, i) => { // upright boards in this row: narrow, the board's color nearly all the way up, and something else beside them
        const a = Math.round(i ? bs[i - 1][1] + 2 : h * 0.02), b = Math.round(i < bs.length ? bs[i][0] - 2 : h * 0.98), H = b - a, T = 5, col = new Float32Array(w); if (H < 8) return [];
        const near = bs.slice(Math.max(0, i - 1), i + 1), wide = Math.round(w * 0.05), sums = new Float32Array(w), ns = new Float32Array(w), own = new Float32Array(w); // how bright the boards above and below are, all along
        for (const [p, q] of near) for (let y = p; y < q; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { sums[x] += L[y * w + x]; ns[x]++; }
        for (let x = 0; x < w; x++) { let t = 0, n = 0; for (let X = Math.max(0, x - wide); X <= Math.min(w - 1, x + wide); X++) { t += sums[X]; n += ns[X]; } own[x] = n > 3 ? t / n : l * Math.exp(slope * (x / w - 0.5)); }
        const like = (y, x) => { const k = y * w + x, q = L[k] / own[x]; return q > (lo < 0.6 ? 0.5 : 0.72) && q < (lo < 0.6 ? 1.7 : 1.3) && Math.hypot(R[k] - r, G[k] - g) < 0.05; }, off = Math.max(4, Math.round(thick * 0.5) + 3);
        const other = (k, X, y) => { if (X < 0 || X >= w) return true; const z = y * w + X; return Math.abs(Math.log2((L[k] + 6) / (L[z] + 6))) > 0.13 || Math.hypot(R[k] - R[z], G[k] - G[z]) > 0.03; };
        for (let x = 0; x < w; x++) for (let t = 0; t < T; t++) { const y0 = a + Math.round(H * t / T), y1 = a + Math.round(H * (t + 1) / T); let top = 0; for (let d = -2; d <= 2; d++) { const X = x + d; if (X < 0 || X >= w) continue; let n = 0; for (let y = y0; y < y1; y++) { const k = y * w + X; if (like(y, X) && other(k, X - off, y) && other(k, X + off, y)) n++; } top = Math.max(top, n / (y1 - y0)); } col[x] += top / T; }
        const out = []; let p = -1; for (let x = 0; x <= w; x++) { const on = x < w && col[x] >= 0.62; if (on && p < 0) p = x; if (!on && p >= 0) { const c = (p + x) / 2, wide = x - p; if (wide >= 4 && wide <= w * 0.065 && c > w * 0.08 && c < w * 0.92) { let peak = 0; for (let q = p; q < x; q++) peak = Math.max(peak, col[q]); out.push({ c, peak, wide }); } p = -1; } } return out;
      });
      const div = pick(rows, thick);
      const strong = bs.reduce((t, [a, b]) => t + Math.max(...s.slice(a, b)) - base, 0) / bs.length, ev = even(hs), score = strong + ev * 0.5 + Math.min(6, bs.length) * 0.05 + 0.6 * Math.min(1, div.flat().reduce((t, d) => t + Math.max(0, d.peak - 0.75) * 4, 0) / hs.length);
      const it = { score, thick, lo, slope, mids, div, rows, strong, even: ev, post: post && !across, color: [r, g, l].map((x) => +x.toFixed(2)) }; tried.push(it); if (!best || score > best.score) best = it;
    }
    // the same boards seen in several close shades: a real upright board shows in most of them, a book spine in one or two
    if (best && !best.post) {
      const like = tried.filter((c) => c.score > best.score - 0.4 && c.strong > best.strong * 0.75 && c.mids.length === best.mids.length && c.mids.every((y, i) => Math.abs(y - best.mids[i]) < h * 0.025)).sort((x, y) => y.score - x.score).slice(0, 8);
      if (like.length > 2) { const rows = best.rows.map((_, i) => { const all = []; for (const c of like) for (const d of c.rows[i]) { let g = all.find((z) => Math.abs(z.c - d.c) < w * 0.025); if (!g) all.push(g = { c: d.c, peak: 0, wide: d.wide, by: new Map() }); if (d.peak > (g.by.get(c) || 0)) { g.by.set(c, d.peak); if (d.peak > g.peak) { g.peak = d.peak; g.c = d.c; g.wide = d.wide; } } } return all.map((g) => ({ c: g.c, wide: g.wide, peak: g.peak * 0.5 + 0.5 * [...g.by.values()].reduce((x, y) => x + y, 0) / like.length })); }); best = { ...best, div: pick(rows, best.thick), merged: like.length }; }
    }
    findLayout.why = best; if (!best || best.post || best.mids.length < 4 || best.strong < 0.3 || (best.div.some((d) => d.length) && best.div.flat().filter((d) => d.peak >= 0.97).length < Math.max(2, best.div.length * 0.45))) return null; const { mids, div } = best, n = div.map((d) => d.length + 1), H = (i) => (mids[i + 1] - mids[i]) / h;
    if (Math.max(...n) > 4 && Math.min(...n) < 3) return null; // nobody builds that: it's books or boxes that look like boards
    if (n.every((x) => x === 1)) return null; // no upright boards: the other way of looking does those
    // divided in the same places all the way down: columns
    if (n.every((x) => x === n[0]) && div.every((d) => d.every((e, i) => Math.abs(e.c - div[0][i].c) < w * 0.05))) { const xs = [0, ...div[0].map((e) => e.c / w), 1]; return xs.slice(1).map((x, i) => ({ x: xs[i], w: x - xs[i], parts: n.map((_, j) => ({ h: H(j), kind: 'shelf', n: 1 })) })); }
    { const all = div.flat(); const stray = [0, n.length - 1].some((i) => n[i] === 1 && !n.some((x, k) => k !== i && x === 1)); if (!stray && best.strong > 0.4 && best.even > 0.7 && all.length >= 2 && all.every((d) => d.peak > 0.79)) findLayout.sure = best.score; }
    return [{ x: 0, w: 1, parts: n.map((k, i) => ({ h: H(i), kind: 'shelf', n: k, cuts: div[i].map((e) => e.c / w) })) }];
  }
}

// Where a stack of bins is in the whole photo, from its lids: four corners as parts of 1, or null when there's no clear stack.
export function findStack(d, W, H, c = 4) {
  const w = 160, h = Math.round(w * H / W), rgb = flatten(d, W, H, [[0, 0], [1, 0], [1, 1], [0, 1]], w, h, c), N = w * h, K = new Map(), S = (i) => rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2] + 24; let best = null;
  const key = (i) => { const s = S(i); return [Math.round((rgb[i * 3] + 8) / s / 0.035), Math.round((rgb[i * 3 + 1] + 8) / s / 0.035)]; };
  for (let i = 0; i < N; i++) if (S(i) > 150) { const k = key(i).join(); K.set(k, (K.get(k) || 0) + 1); }
  for (const [k, n] of K) {
    if (n < N * 0.015 || n > N * 0.4) continue; const [r, g] = k.split(',').map((x) => x * 0.035), on = (i) => { const s = S(i); return s > 110 && Math.hypot((rgb[i * 3] + 8) / s - r, (rgb[i * 3 + 1] + 8) / s - g) < 0.045; };
    const runs = Array.from({ length: h }, (_, y) => { let a = -1, last = -1, top = [0, 0]; for (let x = 0; x <= w; x++) { if (x < w && on(y * w + x)) { if (a < 0) a = x; last = x; } else if (a >= 0 && (x === w || x - last > 3)) { if (last - a > top[1] - top[0]) top = [a, last]; a = -1; } } return top; });
    const lids = []; let cur = null; for (let y = 0; y <= h; y++) { const run = runs[y]; if (y < h && run[1] - run[0] > w * 0.2) { if (cur) { cur.b = y; cur.runs.push(run); } else cur = { a: y, b: y, runs: [run] }; } else if (cur && (y === h || y - cur.b > 2)) { if (cur.b - cur.a < h * 0.14) lids.push(cur); cur = null; } }
    if (lids.length < 2 || lids.length > 9) continue; const e = lids.map((l) => l.runs.reduce((x, y) => (y[1] - y[0] > x[1] - x[0] ? y : x))), gap = lids.slice(1).map((l, i) => l.b - lids[i].b), avg = gap.reduce((x, y) => x + y, 0) / gap.length;
    if (gap.some((x) => Math.abs(x - avg) > avg * 0.35) || e.some((x, i) => i && Math.min(x[1], e[i - 1][1]) - Math.max(x[0], e[i - 1][0]) < (x[1] - x[0]) * 0.7)) continue;
    const m = lids.length - 1, y1 = Math.min(h, lids[m].b + gap[m - 1]), slide = (i) => e[m][i] + (e[m][i] - e[0][i]) / m, q = [[e[0][0], Math.max(0, lids[0].a - 1)], [e[0][1] + 1, Math.max(0, lids[0].a - 1)], [slide(1) + 1, y1], [slide(0), y1]].map(([x, y]) => [Math.min(1, Math.max(0, x / w)), Math.min(1, Math.max(0, y / h))]);
    if (!best || lids.length > best.n) best = { n: lids.length, q };
  }
  return best && best.q;
}

// Straightened and read, given the corners. `hint` as in findLayout.
export function readCorners(d, W, H, q, hint = '', c = 4, w = 300) {
  const up = (q[3][1] - q[0][1] + q[2][1] - q[1][1]) * H, side = (q[1][0] - q[0][0] + q[2][0] - q[3][0]) * W, h = Math.max(60, Math.min(w * 3, Math.round(w * up / side)));
  if (hint === 'cabinet') { const r = findDoors(flatten(d, W, H, q, w, h, c), w, h, true), n = r ? r.ws.length : 1; return { what: 'cabinets', cols: [{ x: 0, w: 1, parts: [{ h: 1, kind: 'cabinet', n }] }], q, sure: 1 }; }
  return { ...findLayout(flatten(d, W, H, q, w, h, c), w, h, hint), q, sure: findLayout.sure };
}
// The whole photo, with nobody marking anything: only an answer when it's a clear one, or else null and the person marks the corners.
export function* readWhole(d, W, H, c = 4) {
  const s = findStack(d, W, H, c); if (s) { const r = readCorners(d, W, H, s, '', c); if (r.what === 'bins') return r; } yield;
  { const w = 300, h = Math.round(w * H / W), r = findDoors(flatten(d, W, H, [[0, 0], [1, 0], [1, 1], [0, 1]], w, h, c), w, h); if (r) return { what: 'cabinets', cols: [{ x: 0, w: 1, parts: [{ h: 1, kind: 'cabinet', n: r.ws.length }] }], q: r.q, sure: 1 }; } yield;
  // two different boxes have to give the same rows
  const seen = []; for (const [l, t, r, b] of [[0.18, 0.05, 0.9, 0.97], [0.2, 0.08, 0.86, 0.93], [0.14, 0.05, 0.92, 0.96], [0.1, 0.08, 0.9, 0.92], [0.15, 0.1, 0.85, 0.9], [0.2, 0.06, 0.8, 0.94]]) {
    const x = readCorners(d, W, H, [[l, t], [r, t], [r, b], [l, b]], 'shelf', c); if (x.sure) { const key = x.cols[0].parts.map((p) => p.n).join(), same = seen.find((y) => y.key === key); if (same) return same.x.sure > x.sure ? same.x : x; seen.push({ key, x }); } yield;
  }
  return null;
}

// Closed cabinet doors side by side. Their gaps are long upright lines that start and stop together; the panels inside a door are fainter and shorter.
// → { q: corners of the row of doors, ws: how wide each door is (parts of 1), sure }, or null. `told`: the person said these are cabinets.
export function findDoors(rgb, w, h, told = false) {
  const N = w * h, px = new Float32Array(N), gx = new Float32Array(N), gy = new Float32Array(N); for (let i = 0; i < N; i++) px[i] = rgb[i * 3] * 0.299 + rgb[i * 3 + 1] * 0.587 + rgb[i * 3 + 2] * 0.114;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, a = px[i - w - 1], b = px[i - w + 1], c = px[i + w - 1], d = px[i + w + 1]; gx[i] = Math.abs(b + 2 * px[i + 1] + d - a - 2 * px[i - 1] - c) / 8; gy[i] = Math.abs(c + 2 * px[i + w] + d - a - 2 * px[i - w] - b) / 8; }
  const all = [], gap = Math.max(2, Math.round(h * 0.03)), mid = h / 2, on = (s, y) => s.x + s.t * (y - mid);
  for (let x0 = 1; x0 < w - 1; x0++) for (let k = -8; k <= 8; k++) {
    const t = k * 0.02; let best = null, a = -1, last = -1, n = 0, sum = 0; for (let y = 1; y <= h; y++) { let g = 0; if (y < h - 1) { const x = Math.round(x0 + t * (y - mid)); if (x > 0 && x < w - 1) { const i = y * w + x; if (gx[i] > 1.5 && gx[i] > gy[i]) g = gx[i]; } } if (g) { if (a < 0) { a = y; n = 0; sum = 0; } last = y; n++; sum += g; } else if (a >= 0 && (y >= h - 1 || y - last > gap)) { const len = last - a; if (len > h * 0.22 && n / len > 0.75 && (!best || n > best.n)) best = { x: x0, t, a, b: last, n, s: sum / n }; a = -1; } }
    if (best) all.push(best);
  }
  if (!all.length) return null; const longest = Math.max(...all.map((s) => s.b - s.a)), long = all.filter((s) => s.b - s.a > longest * 0.7).map((s) => ({ ...s, v: Math.min(s.s, 14) * (s.b - s.a) / longest })).sort((x, y) => y.v - x.v);
  // the strongest in each place; a gap between doors often has two or three lines close together
  const lines = []; for (const s of long) { const y = (s.a + s.b) / 2; if (!lines.some((k) => Math.abs(on(k, y) - on(s, y)) < w * 0.042)) lines.push(s); if (lines.length > 13) break; }
  const strong = lines.slice(0, 4), med = (l) => [...l].sort((x, y) => x - y)[l.length >> 1], ref = Math.max(...strong.map((s) => s.v)) || 1;
  // where the doors start and stop: a level (maybe slanting) line through the ends of the strong lines
  const fit = (get) => { const p = strong.map((s) => [on(s, get(s)), get(s)]); let best = [0, med(p.map((x) => x[1]))], err = Infinity; for (let i = 0; i < p.length; i++) for (let j = 0; j < p.length; j++) { const m = i === j ? 0 : (p[j][1] - p[i][1]) / ((p[j][0] - p[i][0]) || 1); if (Math.abs(m) > 0.2) continue; const c = p[i][1] - m * p[i][0], e = med(p.map((z) => Math.abs(z[1] - m * z[0] - c))) + Math.abs(m) * 2; if (e < err) { err = e; best = [m, c]; } } return { at: (x) => best[0] * x + best[1], err }; };
  const top = fit((s) => s.a), bot = fit((s) => s.b), cy = (top.at(w / 2) + bot.at(w / 2)) / 2, xs = lines.map((s) => ({ s, x: on(s, cy), v: s.v / ref })).sort((x, y) => x.x - y.x);
  // which lines are the gaps: strong ones that leave doors of about the same width
  // past the last gap: another door cut off by the photo looks like the one beside it, a wall doesn't
  const look = (x0, x1) => { const s = [0, 0, 0]; let n = 0; for (let y = Math.round(cy - (cy - top.at((x0 + x1) / 2)) * 0.8); y < cy + (bot.at((x0 + x1) / 2) - cy) * 0.8; y++) for (let x = Math.round(x0 + (x1 - x0) * 0.2); x < x0 + (x1 - x0) * 0.8; x++) if (y >= 0 && y < h) { const i = (y * w + x) * 3; s[0] += rgb[i]; s[1] += rgb[i + 1]; s[2] += rgb[i + 2]; n++; } return n ? s.map((v) => v / n) : [0, 0, 0]; };
  const alike = (p, q) => { const lp = p[0] + p[1] + p[2] + 30, lq = q[0] + q[1] + q[2] + 30; return Math.abs(Math.log2(lp / lq)) < 0.45 && Math.hypot(p[0] / lp - q[0] / lq, p[1] / lp - q[1] / lq, p[2] / lp - q[2] / lq) < 0.035; };
  const c = xs.filter((z) => z.v > 0.28), solid = c.filter((z) => z.v > 0.55 && z.x > w * 0.03 && z.x < w * 0.97), s0 = solid[0], s1 = solid[solid.length - 1], ends = told ? [0.5, 0.5] : [solid.length > 1 && alike(look(0, s0.x), look(s0.x, solid[1].x)) ? 0.5 : -3, solid.length > 1 && alike(look(s1.x, w - 1), look(solid[solid.length - 2].x, s1.x)) ? 0.5 : -3];
  const edge = [{ x: 0, v: ends[0], out: true }, ...c.filter((z) => z.x > w * 0.03 && z.x < w * 0.97), { x: w - 1, v: ends[1], out: true }], M = edge.length; let win = null;
  for (let k = 0; k < 1 << M; k++) { const p = edge.filter((_, i) => k >> i & 1); if (p.length < 2 || p.length > 11) continue; const ws = p.slice(1).map((z, i) => z.x - p[i].x), lo = Math.min(...ws), hi = Math.max(...ws); if (lo < w * 0.06) continue; const inside = p.slice(1, -1), missed = c.filter((z) => z.x > p[0].x + 3 && z.x < p[p.length - 1].x - 3 && !p.includes(z)).reduce((t, z) => t + Math.max(0, z.v - 0.55), 0), v = inside.reduce((t, z) => t + z.v - 0.42, 0) + (p[0].v + p[p.length - 1].v) * 0.3 - (1 - lo / hi) * 1.1 - missed * 1.2 + (p[p.length - 1].x - p[0].x) / w * 0.6; if (!win || v > win.v) win = { v, p, ws, lo, hi }; }
  if (!win) return null; const P = win.p, L = P[0], Z = P[P.length - 1], xAt = (e, y) => (e.s ? on(e.s, y) : e.x), T = (x) => Math.max(0, top.at(x)), D = (x) => Math.min(h, bot.at(x)), full = Z.x - L.x;
  let busy = 0, n = 0; for (let y = Math.ceil(Math.max(T(L.x), T(Z.x))) + 2; y < Math.min(D(L.x), D(Z.x)) - 2; y++) for (let x = Math.ceil(L.x) + 1; x < Z.x - 1; x++) { n++; if (gx[y * w + x] + gy[y * w + x] > 9) busy++; }
  let board = 0; for (let f = 0.22; f < 0.78; f += 0.4 / h) { let k = 0, m = 0; for (let x = Math.ceil(L.x) + 2; x < Z.x - 2; x++) { const y = Math.round(top.at(x) + (bot.at(x) - top.at(x)) * f); m++; for (let d = -1; d <= 1; d++) { const i = (y + d) * w + x; if (i > 0 && i < N && gy[i] > 1.5 && gy[i] > gx[i]) { k++; break; } } } if (m) board = Math.max(board, k / m); } // a level board across the middle: shelves, not doors
  const inner = P.slice(1, -1), tall = (bot.at(w / 2) - top.at(w / 2)) / win.ws.reduce((a, b) => a + b, 0) * win.ws.length;
  const sure = P.length > 2 && n > 0 && board < 0.5 && busy / n < 0.17 && top.err < h * 0.035 && bot.err < h * 0.035 && win.lo / win.hi > 0.55 && Math.min(...inner.map((z) => z.v)) > 0.45 && tall > 0.75 && full > w * 0.4;
  findDoors.why = { board, busy: busy / n, top: top.err / h, bot: bot.err / h, even: win.lo / win.hi, weak: Math.min(...inner.map((z) => z.v)), tall, lines: xs.map((z) => `${Math.round(z.x / w * 100)}:${z.v.toFixed(2)}`).join(' ') };
  if (!sure && !told) return null; const q = told ? null : [[xAt(L, T(L.x)), T(L.x)], [xAt(Z, T(Z.x)), T(Z.x)], [xAt(Z, D(Z.x)), D(Z.x)], [xAt(L, D(L.x)), D(L.x)]].map(([x, y]) => [Math.min(1, Math.max(0, x / w)), Math.min(1, Math.max(0, y / h))]);
  return { q, ws: win.ws.map((x) => x / full), sure };
}

// Every shelf of a reading, as its own four corners in the photo
export function cellsIn(r) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = r.q, ax = x1 - x2, bx = x3 - x2, sx = x0 - x1 + x2 - x3, ay = y1 - y2, by = y3 - y2, sy = y0 - y1 + y2 - y3, D = ax * by - bx * ay || 1e-9, g = (sx * by - bx * sy) / D, k = (ax * sy - sx * ay) / D;
  const at = (u, v) => { const z = g * u + k * v + 1; return [((x1 - x0 + g * x1) * u + (x3 - x0 + k * x3) * v + x0) / z, ((y1 - y0 + g * y1) * u + (y3 - y0 + k * y3) * v + y0) / z].map((p) => Math.min(1, Math.max(0, p))); };
  return r.cols.map((c) => { const all = c.parts.reduce((t, p) => t + p.h, 0) || 1; let v = 0; return c.parts.map((p) => { const a = v, b = v += p.h / all, xs = p.cuts?.length === p.n - 1 ? [0, ...p.cuts, 1] : Array.from({ length: p.n + 1 }, (_, i) => i / p.n); return { k: p.kind, n: p.n, h: p.h, cells: xs.slice(1).map((x, i) => { const l = c.x + c.w * xs[i], rr = c.x + c.w * x; return [at(l, a), at(rr, a), at(rr, b), at(l, b)]; }) }; }); });
}
// A bookcase in a photo, looked at many times with the corners nudged: each row is what most looks say it is. q: the corners somebody marked, or null.
// → { rows: [{ k, cells }] } from the top, or null. A generator, so it can be stopped.
export function* findCase(d, W, H, q = null, hint = 'shelf', c = 4) {
  const tries = [], seen = []; if (q) for (const [a, b, t] of [[0, 0, 0], [0.02, 0.02, 0.01], [0.04, 0.04, 0.02], [0.02, 0, 0], [0, 0.02, 0.02], [0.04, 0.02, 0], [0.02, 0.04, 0], [0.04, 0, 0.02], [0, 0.04, 0.02], [0.03, 0.03, 0], [0.01, 0.01, 0.03], [-0.02, -0.02, 0]]) { const w = q[1][0] - q[0][0], h = q[3][1] - q[0][1]; tries.push([[q[0][0] + a * w, q[0][1] + t * h], [q[1][0] - b * w, q[1][1] + t * h], [q[2][0] - b * w, q[2][1]], [q[3][0] + a * w, q[3][1]]].map((p) => p.map((v) => Math.min(1, Math.max(0, v))))); }
  else for (const [l, r, t, b, tl, tr, s] of [[0.18, 0.1, 0.05, 0.03, 0, 0, 0], [0.1, 0.1, 0.08, 0.04, 0.03, 0.05, 0], [0.04, 0.04, 0.05, 0, 0, 0, 0], [0.1, 0.04, 0.03, 0, 0.03, 0.09, 0.04], [0.16, 0.16, 0.08, 0.04, 0, 0, 0], [0.1, 0.1, 0.03, 0, 0, 0, 0], [0.1, 0.04, 0.08, 0, 0.03, 0.09, 0], [0.04, 0.1, 0.03, 0, 0.09, 0.03, 0], [0.2, 0.14, 0.08, 0.07, 0, 0, 0], [0.1, 0.1, 0.08, 0, 0.03, 0.05, 0.04], [0.14, 0.08, 0.05, 0.04, 0, 0, 0], [0.1, 0.04, 0.03, 0.04, 0.03, 0.05, 0.04], [0.04, 0.04, 0.08, 0.04, 0.05, 0.05, 0], [0.04, 0.04, 0.03, 0.04, 0, 0, 0], [0.1, 0.1, 0.03, 0.04, 0.03, 0.03, 0], [0.1, 0.04, 0.08, 0.04, 0, 0.09, 0], [0.16, 0.1, 0.03, 0, 0.03, 0.05, 0.04], [0.06, 0.12, 0.06, 0.02, 0.03, 0.05, 0]]) tries.push([[l, t], [1 - r, t + s], [1 - r - tr, 1 - b], [l + tl, 1 - b]]);
  for (const x of tries) { const r = readCorners(d, W, H, x, hint, c); if (r.sure) seen.push(r); yield; if (seen.length >= 7) break; }
  if (seen.length < (q ? 1 : 2)) return q ? { any: readCorners(d, W, H, q, hint, c) } : null;
  const by = new Map(); for (const r of seen) { const n = r.cols[0].parts.length; by.set(n, [...(by.get(n) || []), r]); } const l = [...by.values()].sort((a, b) => b.length - a.length)[0]; if (!q && l.length < 2) return null; l.sort((a, b) => b.sure - a.sure);
  return { rows: l[0].cols[0].parts.map((_, i) => { const ns = l.map((r) => r.cols[0].parts[i].n), often = [...new Set(ns)].sort((a, b) => ns.filter((x) => x === b).length - ns.filter((x) => x === a).length), top = ns.filter((x) => x === often[0]).length, mid = [...ns].sort((a, b) => a - b)[ns.length >> 1], n = often[1] && ns.filter((x) => x === often[1]).length === top ? mid : often[0]; return cellsIn(l.find((r) => r.cols[0].parts[i].n === n))[0][i]; }) };
}
