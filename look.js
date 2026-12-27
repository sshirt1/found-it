// Looks at a photo in the background, so the page never freezes. photomap.js talks to it. The photo stays on this device.
import { findCase, cellsIn, readCorners, findStack } from './photo.js';
import { edges, boxAt, findFronts } from './doors.js';
import { cellsOf } from './house.js';
let P = null, E = null; const eyes = () => (E ||= edges(P.d, P.w, P.h));
// names from the layout: [{ s: 'Shelf 2 left', k, q }]
const named = (cols) => { const lay = cols.map((c) => ({ w: 1, s: c.map((p) => ({ k: p.k, n: p.cells.length, x: p.cells.length > 1, h: 1 })) })), qs = cols.flatMap((c) => c.flatMap((p) => p.cells)); return cellsOf(lay).map((c, i) => ({ s: c.name, k: c.k, q: qs[i] })); };
const rest = () => new Promise((ok) => setTimeout(ok, 0)); let now = 0;
onmessage = async (e) => {
  const m = e.data; if (m.photo) { P = m.photo; E = null; now++; return; } if (m.stop) { now++; return; }
  const me = m.op === 'tap' ? now : ++now, say = (x) => postMessage({ id: m.id, ...x }), run = async (g, show) => { let x; for (;;) { x = g.next(); if (x.done) return x.value; if (show && x.value) show(x.value); await rest(); if (me !== now) return null; } };
  try {
    if (m.op === 'tap') { const b = boxAt(eyes(), m.x, m.y); say({ q: b && b.v > 0.55 && b.area > 0.002 ? b.q : null }); return; }
    if (m.op === 'fronts') { const r = await run(findFronts(eyes()), (l) => say({ some: l.map((x) => x.q) })); say({ marks: (r || []).map((x) => ({ q: x.q, k: x.tall < 0.62 ? 'drawer' : 'cabinet' })) }); return; }
    if (m.op === 'bins') { const q = m.q || findStack(P.d, P.w, P.h), r = q && readCorners(P.d, P.w, P.h, q, 'bin'); say({ marks: r ? named(cellsIn(r)) : [] }); return; }
    const r = await run(findCase(P.d, P.w, P.h, m.q || null, m.kind || 'shelf')); say({ marks: !r ? [] : named(r.rows ? [r.rows] : cellsIn(r.any)) });
  } catch (x) { say({ error: String(x?.message || x) }); }
};
