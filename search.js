// Finding things by a few letters, a plural or a small typo. No page code here (test/search.test.mjs).
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const stem = (w) => (w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 4 && /(ch|sh|x|ss)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
// one letter wrong, missing, extra or swapped
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  const A = a.slice(i), B = b.slice(i);
  return A.slice(1) === B.slice(1) || A.slice(1) === B || A === B.slice(1) || (A[0] === B[1] && A[1] === B[0] && A.slice(2) === B.slice(2));
}
// How well one word fits: a whole word 10, the start of one 7, the end of one 5 ("board" in "skateboard").
// loose 1 also takes letters inside a word, loose 2 a small typo.
function fit(w, h, loose) {
  const s = stem(w), t = stem(h);
  if (h === w || t === s) return 10;
  if (h.startsWith(w) || t.startsWith(s)) return 7;
  if (s.length > 3 && t.endsWith(s)) return 5;
  if (loose > 0 && w.length > 2 && h.includes(w)) return 4;
  if (loose > 1 && s.length > 3 && near(s, t)) return 3;
  return loose > 1 && s.length > 4 && near(s, t.slice(0, s.length)) ? 2 : 0;
}
function score(words, hay, loose = 0) {
  let total = 0;
  for (const w of words) { const best = Math.max(0, ...hay.map((h) => fit(w, h, loose))); if (!best) return 0; total += best; }
  return total;
}
export function searchItems(D, q) {
  const words = norm(q).split(' ').filter((w, i, a) => w && (a.length === 1 || !['the', 'my', 'a', 'our', 'is', 'where', 'are'].includes(w)));
  if (!words.length) return { items: [], places: [] };
  const placeOf = new Map(D.places.map((p) => [p.id, p]));
  const rank = (list, f) => list.map((x) => [f(x), x]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).map(([, x]) => x);
  // Real matches only. Looser ones come up when there is no real one, so "paint" doesn't bring "pants" but "piant" still finds paint.
  for (const loose of [0, 1, 2]) {
    const r = {
      // the name counts most; the note and the place's name help too ("skates garage"). A typo is never matched in a note, where nobody would see why.
      items: rank(D.items, (i) => { const p = placeOf.get(i.place), n = norm(i.name).split(' '), own = [...n, ...norm(i.info?.by).split(' '), ...(loose > 1 ? [] : norm(i.note).split(' '))], all = [...own, ...norm(p?.room + ' ' + p?.spot).split(' ')]; if (!words.some((w) => score([w], own, loose))) return 0; return score(words, n, loose) * 3 || score(words, all, loose); }),
      places: rank(D.places, (p) => score(words, norm(p.room + ' ' + p.spot).split(' '), loose)),
    };
    if (r.items.length || r.places.length) return { ...r, loose };
  }
  return { items: [], places: [], loose: 0 };
}

// For spoken questions: if every word together finds nothing ("the ice skates for the kids"), let go of the least useful words.
export function searchLoose(D, q) {
  const ws = norm(q).split(' ').filter((w) => w && !['the', 'my', 'our', 'a', 'an', 'for', 'of', 'to', 'in', 'on', 'and', 'with', 'is', 'are', 'that', 'we', 'i'].includes(w));
  for (let n = ws.length; n > 0; n--) for (let i = 0; i + n <= ws.length; i++) { const t = ws.slice(i, i + n).join(' '); if (n < ws.length && t.length < 3) continue; const r = searchItems(D, t); if (r.items.length || (n === ws.length && r.places.length)) return { q: t, ...r }; }
  return { q: ws.join(' '), items: [], places: [] };
}
