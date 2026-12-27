// Books and board games: what a title really is. Games are checked against a list in the app. Books are looked up at Open Library (openlibrary.org),
// a free library catalog run by the Internet Archive: only the title goes there, one question a second, and never the photo. (test/books.test.mjs)
import { GAMES } from './games.js';
export const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
function far(a, b, within) { // letters to change to get from a to b; within: a may be anywhere inside b
  let p = Array.from({ length: b.length + 1 }, (_, i) => (within ? 0 : i)); for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : OOPS.has(a[i - 1] + b[j - 1]) ? 0.3 : 1)); p = r; } return within ? Math.min(...p) : p[b.length];
}
const OOPS = new Set(['0o', 'o0', '1l', 'l1', '1i', 'i1', 'li', 'il', '5s', 's5', '8b', 'b8']); // letters a reader mixes up
// 0 to 1: how sure it is that these read letters are this title. Part of a long title counts for a bit less.
export function alike(read, title) {
  const a = plain(read), b = plain(title); if (!a || !b) return 0; if (a === b) return 1; const n = Math.max(a.length, b.length); if (Math.min(a.length, b.length) < 4) return 0; const all = 1 - far(a, b) / n;
  const [s, l] = a.length < b.length ? [a, b] : [b, a], inn = s.length >= 6 ? (1 - far(s, l, true) / s.length) * (0.62 + 0.36 * s.length / l.length) : 0; return Math.max(all, inn);
}
const GP = GAMES.map((g) => [g, plain(g.replace(/^the /i, ''))]);
const GENERIC = new Set('strategy party family classic edition deluxe players adult kids travel junior original memory cards dice trivia puzzle word words'.split(' ').filter((w) => w !== 'memory')); // printed on every box
export function gameLike(read) { let best = null; const r = String(read).replace(/\b(the|game of|board game|card game|game)\b/gi, ' '); if (plain(r).length < 3 || GENERIC.has(plain(r))) return null; for (const [g, p] of GP) { const s = p === plain(r) || p === plain(read) ? 1 : p.length < 5 || plain(r).length < 5 ? 0 : alike(r, p); if (s > (best?.score || 0)) best = { name: g, score: s }; } return best && best.score >= 0.78 ? best : null; }
// ---- the reader's letters, made readable ---- "DA v e BARRY" → "Dave Barry"; other alphabets it wasn't asked for go
export function tidy(s) {
  let t = String(s || '').replace(/[^\p{Script=Latin}\p{Script=Hebrew}\d\s!?'’&:.,\-+()/]/gu, ' ').replace(/\s+/g, ' ').trim(); const w = t.split(' '), out = []; // single letters in a row were one word
  for (let i = 0; i < w.length; i++) { const short = (x) => /^\p{L}{1}$/u.test(x) && !/^[aI]$/.test(x); if (out.length && short(w[i]) && !/[\d!?.,]$/.test(out[out.length - 1])) { out[out.length - 1] += w[i]; if (w[i + 1] && /^[\p{Lu}]{2,}$|^\p{L}{1,2}$/u.test(w[i + 1]) && out[out.length - 1].length < 5) out[out.length - 1] += w[++i]; } else out.push(w[i]); } t = out.join(' ').replace(/['’] ?[Ss](?=[a-zA-Z])/g, "'s ").replace(/^[^\p{L}\d]+|[^\p{L}\d!?)]+$/gu, '');
  return t.split(' ').map((x, i) => (/^\p{L}{2,}/u.test(x) ? (i && LITTLE.has(x.toLowerCase()) ? x.toLowerCase() : (/^(Mc|Mac|De)?\p{Lu}\p{Ll}+([-'’]\p{L}\p{Ll}*)?$/u.test(x) ? x : x[0].toUpperCase() + x.slice(1).toLowerCase())) : x)).join(' ').slice(0, 80);
}
const LITTLE = new Set('a an and at by for from in of on or the to with'.split(' '));
export const PUBLISHERS = new Set('crown life penguin puffin scholastic bantam ballantine berkley doubleday random house vintage anchor knopf harper harpercollins viking dell avon signet tor putnam norton wiley artscroll feldheim gamewright hasbro mattel ravensburger mindware zman zmangames parkerbrothers miltonbradley pressman edition party junior travel new york times bestseller bestselling author volume'.split(' '));
// Looks like a title at all? Scraps, publishers and lone words of slogans don't get a tick by themselves.
export const titleish = (s) => { const p = plain(s), w = String(s).split(' ').filter((x) => /\p{L}{2}/u.test(x)); return p.length >= 6 && !PUBLISHERS.has(p) && !w.every((x) => PUBLISHERS.has(plain(x))) && w.some((x) => x.length > 3) && w.length >= String(s).split(' ').length * 0.6; };

// ---- Open Library ----
const AT = 'https://openlibrary.org/search.json', FIELDS = 'title,author_name,cover_i,edition_count'; let last = 0, line = Promise.resolve();
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function get(q, limit = 8) { // one at a time, a second apart, as the site asks
  const go = line.then(async () => { const t = 1100 - (Date.now() - last); if (t > 0) await wait(t); last = Date.now(); const c = new AbortController(), k = setTimeout(() => c.abort(), 12000); try { const r = await fetch(`${AT}?${new URLSearchParams({ ...q, fields: FIELDS, limit })}`, { signal: c.signal, referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('books ' + r.status); return ((await r.json()).docs || []).filter((d) => d.title).map((d) => ({ name: d.title, by: (d.author_name || []).slice(0, 2).join(', '), cover: d.cover_i > 0 ? d.cover_i : 0, n: d.edition_count || 1 })); } finally { clearTimeout(k); } });
  line = go.catch(() => {}); return go;
}
export const coverURL = (id, size = 'M') => `https://covers.openlibrary.org/b/id/${+id}-${size}.jpg`;
// whole words that match, when some in between were missed: "Mars … Venus"
const wordsIn = (read, title, last) => { const big = (t) => String(t).split(/[^\p{L}\d]+/u).map(plain).filter((x) => x.length > 3 && !plain(last).includes(x)), a = big(read), b = big(title), hit = a.filter((x) => b.some((y) => 1 - far(x, y) / Math.max(x.length, y.length) > 0.75)), n = (l) => l.reduce((t, x) => t + x.length, 0); return hit.length < 2 ? 0 : (0.6 + 0.35 * Math.min(1, n(hit) / (n(b) || 1))) * (0.5 + 0.5 * hit.length / a.length); };
const rate = (read, b) => { const last = (b.by.split(', ')[0] || ''), no = (t) => { let x = plain(t); const p = plain(last); if (p.length > 4 && x.length > p.length + 3) x = x.replace(p, ''); return x; }, p = plain(last), r = plain(read); if (p.length > 4 && r.length <= p.length + 3 && 1 - far(r, p) / p.length > 0.7) return 0.4; /* only the author's name */ return Math.max(alike(read, b.name), alike(read, `${last} ${b.name}`), alike(no(read), no(b.name)) * 0.97, wordsIn(read, b.name, last)); };
export function pickBook(read, list) { const l = list.map((b) => ({ ...b, score: rate(read, b) })).sort((x, y) => (y.score + (y.cover ? 0.03 : 0) + Math.min(0.03, y.n / 1000)) - (x.score + (x.cover ? 0.03 : 0) + Math.min(0.03, x.n / 1000))); return l[0] || null; }
export async function findBook(title, by = '') { const list = await get({ q: `${title} ${by}`.replace(/[:"()[\]!?*~^/\\+&|-]/g, ' ').replace(/\s+/g, ' ').trim() }); const best = pickBook(title, list); return best && best.score >= 0.74 ? best : null; }
export const someBooks = (text) => get({ q: text.replace(/[:"()[\]!?*~^/\\+&|-]/g, ' ') }, 8);
export const booksBy = (author) => get({ author, sort: 'editions' }, 100);
// Many scraps from one shelf. A shelf often has several books by one person, so once an author shows up twice, all their books are tried on whatever is still unread.
export async function sortTitles(reads, { kind = '', step = () => {}, off = () => false } = {}) {
  const out = reads.map((r) => ({ read: r.text, name: tidy(r.text), main: r.main, kind: '', info: null, sure: 0 })), books = [];
  if (kind !== 'book') for (const x of out) { const g = gameLike(x.name); if (g) Object.assign(x, { name: g.name, kind: 'game', sure: g.score }); } const games = out.filter((x) => x.kind).length;
  if (kind === 'book' || (!kind && games < 2 && out.length > 2)) {
    const todo = out.filter((x) => !x.kind && plain(x.name).length >= 5).slice(0, 30); let i = 0, bad = 0;
    for (const x of todo) { if (off() || bad > 2) break; step(++i, todo.length); try { const b = await findBook(x.name); if (b) { Object.assign(x, { name: b.name, kind: 'book', info: { by: b.by, cover: b.cover }, sure: b.score }); books.push(x); } } catch (e) { bad++; } }
    const n = new Map(); for (const b of books) { const a = b.info.by.split(', ')[0]; if (a) n.set(a, (n.get(a) || 0) + 1); } for (const x of out) for (const a of n.keys()) if (!x.kind && alike(x.name, a) > 0.8) { n.set(a, n.get(a) + 1); x.author = true; }
    for (const [a, k] of n) { if (k < 2 || off()) continue; let list = []; try { list = await booksBy(a); } catch (e) { break; } for (const x of out) { if (x.kind && x.sure > 0.9) continue; const b = pickBook(x.name, list); if (b && b.score > Math.max(0.7, x.sure)) Object.assign(x, { name: b.name, kind: 'book', info: { by: b.by, cover: b.cover }, sure: b.score }); } }
  }
  const seen = new Set(); return out.filter((x) => { const k = plain(x.name); if (k.length < 3 || (seen.has(k) && x.kind)) return false; seen.add(k); return true; }).map((x) => ({ ...x, tick: x.kind ? x.sure >= 0.74 : !x.author && x.main && titleish(x.name) && !kind }));
}
