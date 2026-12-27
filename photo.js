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
