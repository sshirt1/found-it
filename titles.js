// Book and game titles from a photo of a shelf, read on the device by a small free model (PaddleOCR). The photo never leaves the phone.
// The model is outside code, so it runs in reader.html, a sandboxed frame. Its files are fetched once and kept in their own cache.
const AT = 'https://huggingface.co/snowfluke/ppu-paddle-ocr-models/resolve/main/', KEEP = 'found-it-reader-1';
export const SETS = {
  tiny: ['detection/ort/PP-OCRv6_tiny_det.ort', 'recognition/ort/PP-OCRv6_tiny_rec.ort', 'recognition/ppocrv6_tiny_dict.txt'],
  small: ['detection/ort/PP-OCRv6_small_det.ort', 'recognition/ort/PP-OCRv6_small_rec.ort', 'recognition/ppocrv6_dict.txt'],
  en: ['detection/PP-OCRv5_mobile_det_infer.ort', 'recognition/multi/en/v5/en_PP-OCRv5_mobile_rec_infer.ort', 'recognition/multi/en/v5/ppocrv5_en_dict.txt'],
};
async function file(path, seen) { // with how much has arrived, and kept for next time
  const url = AT + path; let store = null; try { store = await caches.open(KEEP); const had = await store.match(url); if (had) return had.arrayBuffer(); } catch (e) { /* no cache in private windows */ }
  const r = await fetch(url, { referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('download ' + r.status); const parts = [], rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); seen(value.length); }
  const b = new Blob(parts); try { await store?.put(url, new Response(b)); } catch (e) { /* full */ } return b.arrayBuffer();
}
let frame = null, ready = null, wait = null;
const answer = (key, ms) => new Promise((ok, no) => { const t = setTimeout(() => { wait = null; no(new Error('timeout')); }, ms); wait = (m) => { if (m.error) { clearTimeout(t); wait = null; no(new Error(m.error)); } else if (key in m) { clearTimeout(t); wait = null; ok(m[key]); } }; });
addEventListener('message', (e) => { if (frame && e.source === frame.contentWindow && e.data?.reader) wait?.(e.data); });
export function closeReader() { frame?.remove(); frame = ready = wait = null; } // gives the phone its memory back
function open(step, set) {
  return ready ||= (async () => {
    let got = 0; const files = Promise.all(SETS[set].map((p) => file(p, (n) => { got += n; step({ mb: got / 1e6 }); }))); files.catch(() => {});
    frame = document.createElement('iframe'); frame.setAttribute('sandbox', 'allow-scripts'); frame.hidden = true; frame.src = new URL('./reader.html?v=2', import.meta.url).href; const up = answer('loaded', 60000); document.body.append(frame); await up;
    const [detection, recognition, charactersDictionary] = await files; const ok = answer('ready', 90000); frame.contentWindow.postMessage({ models: { detection, recognition, charactersDictionary } }, '*', [detection, recognition, charactersDictionary]); await ok;
  })().catch((e) => { closeReader(); throw e; });
}
// photo: an ImageBitmap or canvas. step({ mb }) while downloading, step({ reading }) after. → [{ text, main }]
export async function readTitles(photo, step = () => {}, set = 'tiny') {
  await open(step, set); step({ reading: true }); const b = await createImageBitmap(photo), got = answer('words', 120000); frame.contentWindow.postMessage({ photo: b }, '*', [b]); const words = await got; readTitles.raw = words; return titles(words);
}
// Words → titles: words in a row on one box, or down one spine, belong together. Big letters are most likely the title; small print is offered but not picked.
export function titles(words) {
  const ok = words.filter((w) => w.c >= 0.6 && /\p{L}{2}/u.test(w.t)).map((w) => { const up = w.up ?? w.h > w.w * 1.4; return { ...w, up, s: up ? w.w : w.h, a: up ? w.y : w.x, b: up ? w.y + w.h : w.x + w.w, m: up ? w.x + w.w / 2 : w.y + w.h / 2, n: w.t.replace(/\s/g, '').length }; }), out = [];
  for (const up of [false, true]) {
    const l = ok.filter((w) => w.up === up).sort((p, q) => p.a - q.a), rows = [];
    for (const w of l) { const r = rows.find((z) => { const p = z[z.length - 1], s = Math.max(p.s, w.s); return Math.abs(p.m - w.m) < s * 0.35 && Math.min(p.s, w.s) / s > 0.6 && w.a - p.b < s * 0.9 && w.a > p.a; }); if (r) r.push(w); else rows.push([w]); }
    out.push(...rows.map((r) => ({ text: r.map((w) => w.t).join(' '), s: Math.max(...r.map((w) => w.s)), a: r[0].a, b: r[r.length - 1].b, m: r.reduce((t, w) => t + w.m, 0) / r.length, up, c: r.reduce((t, w) => t + w.c, 0) / r.length })));
  }
  // small print under or over bigger letters on the same box is a slogan, not another title
  const near = (p, q) => p !== q && p.up === q.up && q.s > p.s * 1.6 && Math.abs(p.m - q.m) < (p.s + q.s) * 1.1 && Math.min(p.b, q.b) - Math.max(p.a, q.a) > 0, sizes = out.map((x) => x.s).sort((x, y) => x - y), mid = sizes[sizes.length >> 1] || 0;
  const seen = new Set(); return out.sort((p, q) => (p.up - q.up) || (p.up ? p.m - q.m : p.m - q.m || p.a - q.a)).map((x) => ({ text: neat(x.text), main: !out.some((q) => near(x, q)) && x.s > mid * 0.55 && x.text.replace(/[^\p{L}\d]/gu, '').length > 2 })).filter((x) => { const k = x.text.toLowerCase().replace(/[^\p{L}\d]/gu, ''); if (k.length < 3 || seen.has(k)) return false; seen.add(k); return true; });
}
const SMALL = new Set('a an and at by for from in of on or the to with'.split(' '));
const neat = (s) => { let t = s.replace(/\s+/g, ' ').replace(/^[^\p{L}\d]+|[^\p{L}\d!?)]+$/gu, '').slice(0, 80); if (t === t.toUpperCase() && /\p{L}{2}/u.test(t)) t = t.toLowerCase().split(' ').map((w, i) => (i && SMALL.has(w) ? w : w.replace(/^\P{L}*\p{L}/u, (c) => c.toUpperCase()))).join(' '); return t; };
