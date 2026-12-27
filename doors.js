// Finds cabinet doors and drawer fronts in a photo, one by one, wherever they are: high, low, around a corner. On the device, plain arithmetic.
// Each is a box with four straight sides that really are edges in the photo. boxAt() looks around one point somebody tapped; findFronts() tries many points.
import { flatten } from './photo.js';
export function edges(d, W, H, c = 4, w = 420) {
  const h = Math.round(w * H / W), rgb = flatten(d, W, H, [[0, 0], [1, 0], [1, 1], [0, 1]], w, h, c), N = w * h, p = new Float32Array(N), gx = new Float32Array(N), gy = new Float32Array(N), m = new Float32Array(N);
  for (let i = 0; i < N; i++) p[i] = 110 * Math.log(1 + (rgb[i * 3] * 0.35 + rgb[i * 3 + 1] * 0.45 + rgb[i * 3 + 2] * 0.2) / 25); // dark corners of a room count as much as bright ones
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, a = p[i - w - 1], b = p[i - w + 1], e = p[i + w - 1], f = p[i + w + 1]; gx[i] = (b + 2 * p[i + 1] + f - a - 2 * p[i - 1] - e) / 8; gy[i] = (e + 2 * p[i + w] + f - a - 2 * p[i - w] - b) / 8; m[i] = Math.hypot(gx[i], gy[i]); }
  const E = { rgb, w, h, gx, gy, m }; E.v = lines(E, true); E.h2 = lines(E, false); return E;
}
// how much of the straight line between two points is an edge that runs along it
function along(E, x0, y0, x1, y1) {
  const { w, h, gx, gy, m } = E, L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(4, Math.round(L)), nx = -(y1 - y0) / L, ny = (x1 - x0) / L; let k = 0, all = 0;
  for (let s = 0; s <= n; s++) { const X = x0 + (x1 - x0) * s / n, Y = y0 + (y1 - y0) * s / n; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; all++; let hit = false; for (let o = -1; o <= 1 && !hit; o++) { const x = Math.round(X + nx * o), y = Math.round(Y + ny * o); if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue; const i = y * w + x; hit = m[i] > 1.3 && Math.abs(gx[i] * nx + gy[i] * ny) > m[i] * 0.85; } if (hit) k++; }
  return all ? k / all : 0;
}
// long straight edges, up-down or left-right: { at (where it crosses the middle of the photo), t (slant), a, b (from, to) }
function lines(E, up) {
  const { w, h, gx, gy, m } = E, n = up ? w : h, len = up ? h : w, mid = len / 2, gap = Math.max(3, Math.round(len * 0.015)), found = [];
  for (let at = -Math.round(n * 0.15); at < n * 1.15; at++) for (let k = -14; k <= 14; k++) {
    const t = k * 0.025; let a = -1, last = 0, c = 0, sum = 0;
    for (let s = 1; s <= len; s++) {
      let g = 0; if (s < len - 1) { const o = Math.round(at + t * (s - mid)); if (o > 0 && o < n - 1) { const i = up ? s * w + o : o * w + s, along0 = up ? Math.abs(gx[i] - t * gy[i]) : Math.abs(gy[i] - t * gx[i]); if (m[i] > 1.6 && along0 > m[i] * 0.93 * Math.hypot(1, t)) g = m[i]; } }
      if (g) { if (a < 0) { a = s; c = 0; sum = 0; } last = s; c++; sum += Math.min(g, 12); } else if (a >= 0 && (s >= len - 1 || s - last > gap)) { const l = last - a; if (l > Math.min(w, h) * 0.07 && c / l > 0.72) found.push({ at, t, a, b: last, v: c + sum * 0.12 }); a = -1; }
    }
  }
  found.sort((x, y) => y.v - x.v); const out = []; for (const f of found) { const c = (f.a + f.b) / 2, o = f.at + f.t * (c - mid); if (!out.some((k) => c > k.a - 4 && c < k.b + 4 && Math.abs(k.at + k.t * (c - mid) - o) < 2.2)) out.push(f); if (out.length > 260) break; }
  return out;
}
const cross = (v, z, E) => { const x = (v.at + v.t * (z.at - z.t * E.w / 2 - E.h / 2)) / (1 - v.t * z.t); return [x, z.at + z.t * (x - E.w / 2)]; };
// The box around a point, as four corners in parts of 1, or null. sizes are parts of the photo.
export function boxAt(E, px, py, { least = 0.5, rims = true } = {}) {
  const { w, h } = E, X = px * w, Y = py * h, xOf = (l, y) => l.at + l.t * (y - h / 2), yOf = (l, x) => l.at + l.t * (x - w / 2), rim = (at) => ({ at, t: 0, a: 0, b: 1e4, rim: true });
  const vs = E.v.filter((l) => l.a < Y + h * 0.12 && l.b > Y - h * 0.12).map((l) => ({ ...l, d: xOf(l, Y) - X })), hs = E.h2.filter((l) => l.a < X + w * 0.1 && l.b > X - w * 0.1).map((l) => ({ ...l, d: yOf(l, X) - Y })), near = (l, s, max, r) => [...l.filter((z) => z.d * s > 3 && z.d * s < max).sort((p, q) => q.v - p.v).slice(0, 10), ...(rims ? [r] : [])];
  const Ls = near(vs, -1, w * 0.4, rim(0)), Rs = near(vs, 1, w * 0.4, rim(w - 1)), Ts = near(hs, -1, h * 0.6, rim(0)), Bs = near(hs, 1, h * 0.6, rim(h - 1)), memo = E.memo ||= new Map(), list = []; let win = null;
  const sup = (l, p, q) => { if (l.rim) return 0.62; const k = (((Math.round(p[0]) + 60) * 1100 + Math.round(p[1]) + 60) * 1100 + Math.round(q[0]) + 60) * 1100 + Math.round(q[1]) + 60; let v = memo.get(k); if (v == null) memo.set(k, v = along(E, ...p, ...q)); return v; };
  for (const L of Ls) for (const R of Rs) { if (Math.abs(L.t - R.t) > 0.26) continue; for (const T of Ts) { const nw = cross(L, T, E), ne = cross(R, T, E), W0 = ne[0] - nw[0]; if (W0 < w * 0.05) continue; const st = sup(T, nw, ne); if (st < least) continue; for (const B of Bs) {
    if (Math.abs(T.t - B.t) > 0.3 || +!!L.rim + +!!R.rim + +!!T.rim + +!!B.rim > 1) continue; const sw = cross(L, B, E), se = cross(R, B, E), h1 = sw[1] - nw[1], h2 = se[1] - ne[1], W1 = se[0] - sw[0]; if (Math.min(h1, h2) < h * 0.05 || W1 < w * 0.05 || Math.max(W0, W1) / Math.min(W0, W1) > 1.45 || Math.max(h1, h2) / Math.min(h1, h2) > 1.45) continue; if (![nw, ne, se, sw].every(([x, y]) => x > -3 && y > -3 && x < w + 3 && y < h + 3)) continue;
    const sb = sup(B, sw, se); if (sb < least) continue; const sl = sup(L, nw, sw); if (sl < least) continue; const sr = sup(R, ne, se); if (sr < least) continue; const s = [st, sb, sl, sr], area = (W0 + W1) * (h1 + h2) / 4 / (w * h); const v = (st + sb + sl + sr) / 4 * 0.6 + Math.min(...s) * 0.4 + Math.log2(area / 0.03) * 0.03 - (Math.abs(L.t - R.t) + Math.abs(T.t - B.t)) * 0.6; // sides that lean apart are rarely one door
    list.push({ v, s, area, W0, h1, p: [nw, ne, se, sw], rim: [L, R, T, B].some((z) => z.rim) });
  } } }
  list.sort((a, b) => b.v - a.v);
  for (const z of list.slice(0, 1500)) {
    if (win && z.v <= win.v) break; const [nw, ne, se, sw] = z.p, at = (f, g) => { const a = [nw[0] + (ne[0] - nw[0]) * f, nw[1] + (ne[1] - nw[1]) * f], b = [sw[0] + (se[0] - sw[0]) * f, sw[1] + (se[1] - sw[1]) * f]; return [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g]; };
    // the frame of a door is one color all the way around
    const cs = []; for (const [f, g] of AT) { const [x, y] = at(f, g), i = (Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)))) * 3, t = E.rgb[i] + E.rgb[i + 1] + E.rgb[i + 2] + 30; cs.push([E.rgb[i] / t, E.rgb[i + 1] / t, E.rgb[i + 2] / t]); }
    const color = [0, 1, 2].map((k) => cs.map((x) => x[k]).sort((a, b) => a - b)[cs.length >> 1]), even = cs.filter((x) => Math.hypot(...x.map((v, k) => v - color[k])) < 0.045).length / cs.length; let v = z.v - (1 - even) * 0.35; if (win && v <= win.v) continue;
    // a line right through the middle: two doors, or two drawers, taken as one
    let cut = 0; for (let f = 0.3; f <= 0.7 && cut < 0.95; f += 0.025) cut = Math.max(cut, along(E, ...at(f, 0.06), ...at(f, 0.94)), along(E, ...at(0.06, f), ...at(0.94, f))); v -= Math.max(0, cut - 0.5) * 1.1;
    if (!win || v > win.v) win = { v, s: z.s, area: z.area, cut, color, even, rim: z.rim, tall: (z.h1 / z.W0), q: z.p.map(([x, y]) => [Math.min(1, Math.max(0, x / w)), Math.min(1, Math.max(0, y / h))]) };
  }
  return win;
}
const AT = []; for (const g of [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) AT.push([0.06, g], [0.94, g]); AT.push([0.35, 0.04], [0.65, 0.04], [0.35, 0.96], [0.65, 0.96], [0.5, 0.5]);
const share = (a, b) => { const r = (q) => [Math.min(q[0][0], q[3][0]), Math.min(q[0][1], q[1][1]), Math.max(q[1][0], q[2][0]), Math.max(q[2][1], q[3][1])], [p, s] = [r(a), r(b)], x = Math.min(p[2], s[2]) - Math.max(p[0], s[0]), y = Math.min(p[3], s[3]) - Math.max(p[1], s[1]); return x <= 0 || y <= 0 ? 0 : x * y / Math.min((p[2] - p[0]) * (p[3] - p[1]), (s[2] - s[0]) * (s[3] - s[1])); };
// Every door and drawer it's sure of, in reading order: [{ q, tall }]. A generator, so the page can breathe between points.
export function* findFronts(E) {
  const got = []; for (let y = 0.08; y < 0.97; y += 0.105) { for (let x = 0.05; x < 0.98; x += 0.075) { if (got.some((g) => g.v > 0.8 && share(g.q, [[x, y], [x + 0.001, y], [x + 0.001, y + 0.001], [x, y + 0.001]]) > 0.9)) continue; const b = boxAt(E, x, y, { least: 0.55, rims: false }); if (b && b.v > 0.72 && b.even > 0.6 && b.tall < 6 && b.tall > 0.12) got.push(b); } yield; }
  got.sort((a, b) => b.v - a.v); let keep = []; for (const g of got) if (!keep.some((k) => share(k.q, g.q) > 0.2)) keep.push(g);
  // doors in one kitchen are one color; a microwave or a fridge isn't one of them
  const worth = (n, x) => n + x.v * (0.4 + Math.min(1, (Math.max(...x.color) - Math.min(...x.color)) * 6)), same = (a, b) => Math.hypot(...a.color.map((v, i) => v - b.color[i])) < 0.055, sets = keep.map((k) => keep.filter((x) => same(k, x))); keep = sets.sort((a, b) => b.reduce(worth, 0) - a.reduce(worth, 0))[0] || [];
  // a second, less picky look, only for more of the same wood
  if (keep.length) { const more = []; for (let y = 0.05; y < 0.98; y += 0.06) { for (let x = 0.04; x < 0.98; x += 0.055) { if ([...keep, ...more].some((g) => share(g.q, [[x, y], [x + 0.001, y], [x + 0.001, y + 0.001], [x, y + 0.001]]) > 0.9)) continue; const i = (Math.round(y * E.h) * E.w + Math.round(x * E.w)) * 3, t = E.rgb[i] + E.rgb[i + 1] + E.rgb[i + 2] + 30; if (!keep.some((k) => Math.hypot(...k.color.map((v, j) => v - E.rgb[i + j] / t)) < 0.06)) continue; const b = boxAt(E, x, y, { least: 0.42, rims: false }); if (b && b.v > 0.6 && b.even > 0.55 && b.tall < 6 && b.tall > 0.12 && keep.some((k) => same(k, b)) && !keep.some((k) => share(k.q, b.q) > 0.25)) more.push(b); } yield keep; } more.sort((a, b) => b.v - a.v); for (const g of more) if (!keep.some((k) => share(k.q, g.q) > 0.2)) keep.push(g); }
  return inOrder(keep);
}
// top row first, each row from the left
export function inOrder(l) { const c = l.map((x) => ({ x, l: Math.min(...x.q.map((p) => p[0])), t: (x.q[0][1] + x.q[1][1]) / 2, b: (x.q[2][1] + x.q[3][1]) / 2 })).sort((a, b) => a.t - b.t), rows = []; for (const z of c) { const r = rows.find((y) => { const f = y[0], o = Math.min(f.b, z.b) - Math.max(f.t, z.t); return o > Math.min(f.b - f.t, z.b - z.t) * 0.55; }); if (r) r.push(z); else rows.push([z]); } return rows.flatMap((r) => r.sort((a, b) => a.l - b.l).map((z) => z.x)); }
