// The house: rooms, the furniture in each, and the shelves, drawers or bins in each piece. No page code here (test/house.test.mjs).
// A piece: { name: 'Left bookshelf', kind: 'shelf', count: 5, first: 'top' }. Number 1 is at the `first` end.
export const flat = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const own = (s) => /^\S+('s|s')(\s|$)/i.test(s); // "James's nightstand" keeps its capital
export const low = (s) => (/^[A-Z][a-z]/.test(s) && !own(s) ? s[0].toLowerCase() + s.slice(1) : s);
export const the = (s) => (own(s) ? s : 'the ' + low(s));
export const KINDS = { shelf: ['shelf', 'shelves'], drawer: ['drawer', 'drawers'], bin: ['bin', 'bins'], box: ['box', 'boxes'], basket: ['basket', 'baskets'], cubby: ['cubby', 'cubbies'], hook: ['hook', 'hooks'], section: ['section', 'sections'], rod: ['hanging rod', 'hanging rods'], cabinet: ['cabinet', 'cabinets'] };
export const kindOf = (w) => { const x = flat(w); return Object.keys(KINDS).find((k) => KINDS[k].includes(x)) || ({ cupboard: 'cabinet', cupboards: 'cabinet', tote: 'bin', totes: 'bin', tub: 'bin', tubs: 'bin', container: 'bin', containers: 'bin', crate: 'box', crates: 'box', cubbyhole: 'cubby', cubbyholes: 'cubby', compartment: 'section', compartments: 'section', level: 'shelf', levels: 'shelf', row: 'shelf', rows: 'shelf', rod: 'rod', rods: 'rod', hanging: 'rod', tier: 'shelf', tiers: 'shelf', doors: 'section' }[x]) || ''; };
const across = (p) => ['left', 'right'].includes(p.first);
// The names of its parts, number 1 first. Some have two kinds, one above the other: shelves, then drawers under them.
export const parts = (p) => (p?.names ? p.names : p?.lay?.length ? [...cellsOf(p.lay).map((c) => c.name), ...cellsOf(p.lay).flatMap((c) => shelvesIn(c).map((x) => `${c.name}, ${low(x)}`))] : [...some(p), ...(p?.kind2 && p.kind2 !== p.kind ? some({ kind: p.kind2, count: p.count2, first: across(p) ? 'top' : p.first }) : [])]);
function some(p) {
  const n = Math.min(30, Math.max(0, +p?.count || 0)), k = KINDS[p?.kind] ? p.kind : ''; if (!n || !k) return [];
  const noun = KINDS[k][0]; if (n === 1) return [cap(noun)]; if (n > 3 || ['bin', 'box', 'basket', 'hook', 'cabinet'].includes(k)) return Array.from({ length: n }, (_, i) => `${cap(noun)} ${i + 1}`);
  const row = across(p) ? ['Left', 'Middle', 'Right'] : ['Top', 'Middle', 'Bottom'], at = n === 2 ? [row[0], row[2]] : row; if (['bottom', 'right'].includes(p.first)) at.reverse(); return at.map((x) => `${x} ${noun}`);
}
// ---- furniture with its own shape ---- lay: columns from left to right, { w, s: [{ k, n, x, h }] }, each with sections from the top down.
// A section is n shelves, drawers or bins (x: side by side) or a hanging rod. "Left shelf", "Hanging rod", "Bin 2", "Right shelf 3"
const colName = (i, n) => (n < 2 ? '' : n === 2 ? ['Left', 'Right'][i] : n === 3 ? ['Left', 'Middle', 'Right'][i] : `Column ${i + 1}`);
function groups(lay) { // everything of one kind in one column is numbered together
  const out = []; lay.forEach((c, ci) => { for (const k of new Set(c.s.map((x) => x.k))) { const rs = divided(c, k); if (rs) { const many = lay.filter((y) => y.s.some((x) => x.k === k)).length > 1, side = colName(ci, lay.length), line = some({ kind: k, count: rs.length, first: 'top' }); out.push({ ci, k, count: rs.length, side, rows: rs, line, names: rs.flatMap((n, i) => Array.from({ length: n }, (_, j) => (rs.length < 2 ? `${n > 3 ? '' : `${colName(j, n)} `}${KINDS[k][0]}${n > 3 ? ` ${j + 1}` : ''}` : `${line[i]}${n < 2 ? '' : n > 3 ? ` spot ${j + 1}` : ` ${low(colName(j, n))}`}`)).map((x) => cap(many ? `${side} ${low(x)}` : x))) }); continue; } const count = c.s.filter((x) => x.k === k).reduce((n, x) => n + x.n, 0), many = lay.filter((y) => y.s.some((x) => x.k === k)).length > 1, side = colName(ci, lay.length); out.push({ ci, k, count, side, names: some({ kind: k, count, first: 'top' }).map((x) => (many ? `${side} ${low(x)}` : x)) }); } }); return out;
}
// Rows that are divided from side to side, like a bookcase with upright boards: "Shelf 2 left". How many there are in each row, or null
function divided(c, k) { const s = c.s.filter((x) => x.k === k); return ['bin', 'box', 'basket', 'hook', 'rod', 'cabinet'].includes(k) || !s.some((x) => x.x && x.n > 1) ? null : s.flatMap((x) => (x.x ? [x.n] : Array(x.n).fill(1))); }
// Every shelf, drawer, bin and rod: { c, s, i, k, name }, column by column
export function cellsOf(lay) { const g = groups(lay), used = {}; return lay.flatMap((c, ci) => c.s.flatMap((x, si) => Array.from({ length: x.n }, (_, i) => { const id = ci + x.k, at = used[id] = (used[id] ?? -1) + 1; return { c: ci, s: si, i, k: x.k, ...(x.k === 'cabinet' && x.i?.[i] ? { in: x.i[i] } : {}), name: g.find((y) => y.ci === ci && y.k === x.k).names[at] }; }))); }
// A cabinet opens: the shelves inside one, from the top. `i` in its section says how many each has.
export const shelvesIn = (c) => (c?.in ? some({ kind: 'shelf', count: c.in, first: 'top' }) : []);
// The cabinet a spot is in: "cabinet 3" for "Cabinet 3, top shelf"
export const cabinetOf = (p, part) => (p?.lay ? cellsOf(p.lay).find((c) => c.k === 'cabinet' && (flat(c.name) === flat(part) || String(part).toLowerCase().startsWith(c.name.toLowerCase() + ','))) || null : null);
// "cabinet 3, top shelf", "second shelf in the third cabinet"; null when cabinets weren't meant
function cabPart(p, t) {
  const cs = cellsOf(p.lay).filter((c) => c.k === 'cabinet'), m = /(?:\b(\w+) )?\b(?:cabinet|cupboard)s?\b(?: (?:number |no )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b)?/.exec(t); if (!cs.length || !m) return null;
  let n = m[2] ? num(m[2]) : 0, before = false; if (!n && m[1]) { n = Math.max(0, TH.indexOf(m[1])) || +(/^(\d+)(?:st|nd|rd|th)$/.exec(m[1])?.[1] || 0) || (['left', 'leftmost'].includes(m[1]) ? 1 : ['right', 'rightmost', 'last'].includes(m[1]) ? cs.length : m[1] === 'middle' && cs.length % 2 ? (cs.length + 1) / 2 : 0); before = !!n; }
  if (!n && cs.length === 1) n = 1; const c = cs[n - 1]; if (!c) return ''; const rest = (t.slice(0, m.index) + ' ' + (before || !m[1] ? '' : m[1]) + ' ' + t.slice(m.index + m[0].length)).replace(/\b(of|in|the|on|inside|from)\b/g, ' ').replace(/\s+/g, ' ').trim(); if (!rest) return c.name;
  const v = c.in ? partOf({ kind: 'shelf', count: c.in, first: 'top' }, rest) : ''; return v ? `${c.name}, ${low(v)}` : '';
}
export const kindsOf = (p) => (p?.lay?.length ? [...new Set(p.lay.flatMap((c) => c.s.map((x) => x.k)))] : [p?.kind, p?.kind2].filter(Boolean));
// "second shelf on the left", "shelf 2 left", "left second shelf"; null when this piece isn't one with divided rows
function rowPart(p, t) {
  const g = groups(p.lay), all = g.filter((x) => x.rows); if (!all.length || p.lay.length > 1) return null; const w = t.split(' '), kind = w.map(kindOf).find(Boolean), x = kind ? all.find((y) => y.k === kind) : g.length === 1 && all[0]; if (!x) return null;
  const S = { left: 0, leftmost: 0, right: 2, rightmost: 2, middle: 1, center: 1 }, level = (z) => num(z) && !['a', 'an'].includes(z) || TH.indexOf(z) > 0 || ['top', 'bottom', 'last', 'upper', 'lower', 'highest', 'lowest'].includes(z), mids = w.filter((z) => S[z] === 1).length;
  let sub = w.map((z) => S[z]).find((z) => z === 0 || z === 2); if (sub == null && mids && (mids > 1 || w.some(level) || x.rows.length < 2)) sub = 1;
  const spotNo = /\bspot (\w+)/.exec(t)?.[1], rest = w.filter((z, i) => !(z in S && (S[z] !== 1 || sub === 1)) && !(spotNo && (z === 'spot' || w[i - 1] === 'spot')) && !['side', 'hand', 'on', 'the', 'in'].includes(z)); let row = 0;
  if (x.rows.length > 1) { if (!rest.some(level) && !(sub === 1 && mids > 1) && !(sub !== 1 && mids)) return ''; const v = partOf({ kind: x.k, count: x.rows.length, first: 'top' }, (rest.some(level) ? rest : ['middle', ...rest]).join(' ')); row = x.line.indexOf(v); if (row < 0) return ''; }
  const n = x.rows[row], at = x.rows.slice(0, row).reduce((a, b) => a + b, 0); if (n < 2) return x.names[at]; if (spotNo) return x.names[at + num(spotNo) - 1] || ''; if (x.rows.length < 2 && n > 3) return x.names[Math.max(0, ...w.map((z) => num(z) || Math.max(0, TH.indexOf(z)))) - 1] || ''; if (sub == null || (sub === 1 && n !== 3)) return ''; return x.names[at + (sub === 2 ? n - 1 : sub)];
}
function layPart(p, said) {
  const names = parts(p), t = flat(said), exact = names.find((x) => flat(x) === t); if (exact) return exact; const cab = cabPart(p, t); if (cab != null) return cab;
  const inRow = rowPart(p, t); if (inRow != null) return inRow;
  const w = t.split(' '), kind = /\bhanging\b/.test(t) ? 'rod' : w.map(kindOf).find(Boolean), sides = { left: 'Left', leftmost: 'Left', right: 'Right', rightmost: 'Right', middle: 'Middle', center: 'Middle' };
  let g = groups(p.lay); if (kind) g = g.filter((x) => x.k === kind || (['bin', 'box', 'basket'].includes(kind) && ['bin', 'box', 'basket'].includes(x.k)));
  const side = w.map((x) => sides[x]).find((x) => x && g.some((y) => y.side === x) && (x !== 'Middle' || w.some((z) => ['top', 'bottom'].includes(z)) || p.lay.length === 3)), rest = w.filter((x) => !side || sides[x] !== side).join(' ');
  if (side) g = g.filter((x) => x.side === side); if (!kind && !side && g.length > 1) return '';
  const no = Math.max(0, ...w.map((x) => (['a', 'an'].includes(x) ? 0 : num(x) || Math.max(0, TH.indexOf(x)))));
  for (const x of g) { if (no > x.count) continue; const base = { kind: x.k, count: x.count, first: 'top' }, v = partOf(base, rest) || (x.count === 1 && !/\d/.test(rest) ? some(base)[0] : ''); if (v) return x.names[some(base).indexOf(v)]; } return '';
}
// "Shelf 1 (top)"
export function partHint(p, i) { if (p.lay?.length) return ''; const n = +p.count; if (i >= n) return ''; if (n < 2 || !/\d$/.test(parts(p)[i] || '')) return ''; const f = p.first || 'top', other = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[f]; return i === 0 ? f : i === n - 1 ? other : ''; }
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, couple: 2 };
const TH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
export const num = (w) => (/^\d{1,2}$/.test(w) ? +w : NUM[w] || 0);
// Which part somebody means: "drawer two", "second shelf", "bottom", "2". Gives its name, or '' when it can't be one of these.
export function partOf(p, said) {
  if (p.names) return namedPart(p, said);
  if (p.lay?.length) return layPart(p, said);
  if (p.kind2 && p.kind2 !== p.kind && flat(said).split(' ').some((w) => kindOf(w) === p.kind2)) return partOf({ kind: p.kind2, count: p.count2, first: across(p) ? 'top' : p.first }, said); p = { ...p, kind2: '' };
  const names = parts(p), n = names.length, w = flat(said).split(' ').filter(Boolean); if (!n || !w.length) return '';
  const noun = w.map(kindOf).find(Boolean); if (noun && noun !== p.kind && !(['bin', 'box', 'basket'].includes(noun) && ['bin', 'box', 'basket'].includes(p.kind))) return '';
  const exact = names.find((x) => flat(x) === w.join(' ')); if (exact) return exact; if (n === 1) return names[0];
  const f = p.first || 'top', flip = ['bottom', 'right'].includes(f), from = /\bfrom (?:the )?(top|bottom|left|right)\b/.exec(w.join(' '))?.[1];
  let i = 0; for (const x of w) { if (x === 'a' || x === 'an') continue; const v = num(x) || Math.max(0, TH.indexOf(x)) || +(/^(\d{1,2})(st|nd|rd|th)$/.exec(x)?.[1] || 0); if (v) { i = v; break; } }
  if (i) { if (from && from !== f) i = n + 1 - i; return names[i - 1] || ''; }
  const at = across(p) ? { left: 1, leftmost: 1, right: n, rightmost: n } : { top: 1, highest: 1, upper: 1, topmost: 1, bottom: n, lowest: n, lower: n, bottommost: n }; let hit = w.map((x) => at[x]).find(Boolean);
  if (!hit && w.some((x) => ['middle', 'center'].includes(x)) && n % 2) return names[(n - 1) / 2]; if (!hit && w.includes('last')) return names[n - 1];
  if (hit && flip) hit = n + 1 - hit; return hit ? names[hit - 1] : '';
}
export const spotOf = (piece, part) => [piece, piece && part ? low(part) : part].filter(Boolean).join(', ');
// A place's words taken apart again: { piece, part, other }
export function splitSpot(pieces, spot) {
  const s = String(spot || ''), p = [...(pieces || [])].sort((a, b) => b.name.length - a.name.length).find((x) => flat(s) === flat(x.name) || s.toLowerCase().startsWith(x.name.toLowerCase() + ',')); if (!p) return { piece: '', part: '', other: s };
  const rest = s.slice(p.name.length).replace(/^,\s*/, ''), part = parts(p).find((x) => flat(x) === flat(rest)) || ''; return { piece: p.name, part, other: part ? '' : cap(rest) };
}
// Two of the same are left and right, three are left, middle and right, more are numbered from the left.
export const copies = (name, n) => (n < 2 ? [cap(name)] : n < 4 ? (n === 2 ? ['Left', 'Right'] : ['Left', 'Middle', 'Right']).map((x) => `${x} ${low(name)}`) : Array.from({ length: Math.min(n, 12) }, (_, i) => `${cap(name)} ${i + 1}`));
const one = (w) => (/(shelves)$/i.test(w) ? w.replace(/ves$/i, 'f') : /(boxes|benches|couches)$/i.test(w) ? w.slice(0, -2) : /ies$/i.test(w) ? w.replace(/ies$/i, 'y') : /[^s]s$/i.test(w) && !/'s$/.test(w) ? w.slice(0, -1) : w);
const N = '(\\d{1,2}|a couple of|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
const amount = (s) => num(String(s || '').toLowerCase().replace('a couple of', 'couple'));
const FILL = /^(?:(?:and|then|okay|ok|so|um+|uh+|also|now|next|there's|there is|there are|i have|i've got|we have|we've got|it has|has|have|got|plus|well|there|here's|in there|we|i|my list is|let's see)[\s,]+)+/i;
const IN_ROOM = "(?:room|closet|garage|attic|basement|bedroom|kitchen|shed|pantry|bathroom|office|playroom|hallway|den|cellar|mudroom|laundry|nursery|study|library)";
// "In the storage room there are three bookshelves with five shelves each. In my closet, 8 storage bins." → pieces to look over
export function readHouse(text, rooms = [], room = '') {
  const t = ' ' + String(text || '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim() + ' ', out = [];
  const bits = t.split(/[.;\n:]\s|,\s|\s(?:and then|and|then|plus)\s(?=(?:my|the|our|in|on|a|an|one|two|three|four|five|six|seven|eight|nine|ten|another|\d+|there|\S+'s?)\s)/i).map((x) => x.trim()).filter(Boolean);
  const names = [...rooms].sort((a, b) => b.length - a.length);
  for (let s of bits) {
    s = s.replace(/[,.;:]+$/, '').replace(FILL, '').trim(); if (!s) continue;
    const np = (x) => flat(x).replace(/'/g, ''), f = np(s).replace(/^(?:in|for|inside|on to|onto)?\s*(?:the|my|our)?\s*/, ''), known = names.find((r) => f === np(r) || f.startsWith(np(r) + ' ')), rx = known ? new RegExp(`^(?:in\\s+|for\\s+|inside\\s+)?(?:(?:the|my|our)\\s+)?\\S+(?:\\s+\\S+){${known.split(' ').length - 1}}`, 'i') : new RegExp(`^(?:(?:in|for|inside)\\s+(?:the|my|our)?\\s*|(?:the|my|our)\\s+(?=[\\w' ]{0,24}${IN_ROOM}\\s+(?:has|have)\\b))([\\w' ]{0,24}?${IN_ROOM}(?:\\s+(?:room|closet))?)(?=\\s|$)`, 'i'), m = rx.exec(s);
    if (m && (known || m[1])) { const all = /^(?:in|for|inside)\s/i.test(s) || known; if (all || m[1]) { room = known || cap(m[1].trim()); s = s.slice(m[0].length).replace(/^[\s,]+/, '').replace(FILL, '').trim(); if (!s) continue; } }
    const each = new RegExp(`^${N}\\s+([a-z]+)\\s+(?:each|in each|on each)$`, 'i').exec(s); if (each && kindOf(each[2]) && out.length) { const last = out[out.length - 1]; for (const y of out.filter((z) => z.set === last.set)) { y.kind = kindOf(each[2]); y.count = amount(each[1]); } continue; }
    let w = new RegExp(`^(.*?)\\s*(?:that |which )?(?:each )?(?:with|has|have|having)\\s+(?:about )?${N}\\s+([a-z]+)(?:\\s+(?:each|in it|in them|on it))?$`, 'i').exec(s), count = 0, kind = '', name = s;
    if (w && kindOf(w[3])) { count = amount(w[2]); kind = kindOf(w[3]); name = w[1].replace(FILL, '').replace(/\beach\b/i, '').trim(); if (!name) { const last = out[out.length - 1]; if (last) for (const x of out.filter((y) => y.set === last.set)) { x.kind = kind; x.count = count; } continue; } }
    let side = /\s+(?:on|against|at|to) (?:the )?(?:far )?(left|right|middle|center|back)(?:most)?( side| wall| hand side)?\b/i.exec(name), wall = ''; if (side) { name = name.replace(side[0], ' ').trim(); wall = { left: 'left', right: 'right', back: 'back' }[side[1].toLowerCase()] || ''; side = / wall/i.test(side[2] || '') || wall === 'back' ? '' : side[1].toLowerCase(); }
    name = name.replace(/\b(left|right)most\b/i, '$1').replace(/^(?:the|my|our|another|some)\s+/i, ''); const q = new RegExp(`^${N}\\s+(.+)$`, 'i').exec(name); let many = 1; if (q) { many = amount(q[1]) || 1; name = q[2]; } name = name.replace(/^(?:other|more)\s+/i, '').trim(); if (!name || name.length > 40) continue;
    const last = name.split(' ').pop(), lk = kindOf(last);
    if (!count && lk && many > 1 && /s$/i.test(last)) { kind = lk; count = many; many = 1; } else if (many > 1) name = name.replace(/\S+$/, one(last));
    if (side) name = `${side} ${low(name)}`;
    const set = out.length + 1; for (const x of copies(name.replace(/\bnight stand\b/i, 'nightstand').replace(/\bbook shel(f|ves)\b/i, 'bookshel$1'), many)) if (!out.some((y) => flat(y.name) === flat(x) && flat(y.room) === flat(room))) out.push({ room, name: x.slice(0, 40), kind, count: Math.min(count, 30), first: ['bin', 'box', 'basket', 'cabinet'].includes(kind) ? 'left' : 'top', ...(wall ? { wall } : {}), set });
  }
  return out.map(({ set, ...x }) => x);
}

// ---- the picture ---- the parts as you'd see them from the front: rows of part numbers, top row first
export function rows(p) {
  if (p.names) return { main: p.names.map((_, i) => [i]), more: [] };
  const n = some(p).length, side = across(p), c = Math.max(1, Math.min(n || 1, +p.cols || (side ? Math.min(n, 4) : 1))), out = [];
  for (let i = 0; i < n; i += c) { const row = Array.from({ length: Math.min(c, n - i) }, (_, j) => i + j); if (p.first === 'right') row.reverse(); out.push(row); } if (p.first === 'bottom') out.reverse();
  const m = p.kind2 && p.kind2 !== p.kind ? some({ kind: p.kind2, count: p.count2, first: 'top' }).length : 0; const low2 = Array.from({ length: m }, (_, i) => [n + i]); return { main: out, more: p.first === 'bottom' ? low2.reverse() : low2 };
}
// A closet's own name inside its room: "Kids' room closet" in "Kids' room" is "Closet"
export const shortName = (x) => (x.in && x.name.toLowerCase().startsWith(x.in.toLowerCase() + ' ') ? cap(x.name.slice(x.in.length + 1)) : x.name);

// ---- photo maps ---- a room's photos with its shelves, cabinets and bins marked on them. Each mark is a spot: "Cabinet 3", or "Bookcase, shelf 2 left"
export const marksOf = (rm) => (rm?.maps || []).flatMap((m) => m.marks.map((k) => ({ ...k, map: m })));
// The mark a saved place is in, and what's left of its words: "Cabinet 3, top shelf" → Cabinet 3 and "top shelf"
export function markAt(rm, spot) { const s = String(spot || '').toLowerCase(), all = marksOf(rm); const m = all.find((k) => k.s.toLowerCase() === s) || all.filter((k) => s.startsWith(k.s.toLowerCase() + ',')).sort((a, b) => b.s.length - a.s.length)[0]; return m ? { ...m, rest: spot.slice(m.s.length).replace(/^,\s*/, '') } : null; }
// What's marked on the photos, as furniture, so it can be said out loud and picked like any other piece
export function mapFurniture(rm) {
  const has = new Set((rm?.furn || []).map((f) => f.name.toLowerCase())), by = new Map();
  for (const k of marksOf(rm)) { const [a, ...b] = k.s.split(', '), key = a.toLowerCase(); if (has.has(key)) continue; const g = by.get(key) || by.set(key, { name: a, kinds: [], subs: new Map(), in: 0 }).get(key); if (b.length) { g.subs.set(b.join(', ').toLowerCase(), cap(b.join(', '))); g.kinds.push(k.k); } else g.in = Math.max(g.in, k.in || 0); }
  return [...by.values()].map((g) => { const base = { name: g.name, kind: g.in ? 'shelf' : '', count: g.in, first: 'top', wall: '', up: false, map: true }; if (!g.subs.size) return base; const names = [...g.subs.values()], lay = layOf(names); return lay ? { ...base, kind: '', count: 0, lay } : { ...base, kind: KINDS[g.kinds[0]] ? g.kinds[0] : 'shelf', count: names.length, names }; });
}
// "Shelf 1 left", "Shelf 1 right", "Shelf 2" → the bookcase that has exactly those, or null
export function layOf(names) {
  for (const k of ['shelf', 'drawer', 'bin', 'cabinet', 'box', 'cubby']) {
    const n = names.length, tries = [[{ k, n, x: k === 'cabinet' || k === 'bin', h: n }]], noun = cap(KINDS[k][0]), levels = new Map(); for (const x of names) { const lv = x.replace(/ (left|middle|right|spot \d+)$/i, ''); levels.set(lv, (levels.get(lv) || 0) + 1); }
    if (levels.size > 1 && levels.size < n) tries.push(some({ kind: k, count: levels.size, first: 'top' }).map((lv) => ({ k, n: levels.get(lv) || 1, x: (levels.get(lv) || 1) > 1, h: 1 }))); if ([...names].every((x) => !x.startsWith(noun) && !x.toLowerCase().includes(KINDS[k][0]))) continue;
    for (const s of tries) { const lay = [{ w: 1, s }], got = cellsOf(lay).map((c) => c.name.toLowerCase()); if (got.length === n && names.every((x) => got.includes(x.toLowerCase()))) return lay; }
  } return null;
}
const OFTEN = new Set(['the', 'a', 'an', 'on', 'in', 'of', 'at', 'number', 'side', 'my', 'one']), same = (w) => String(TH.indexOf(w) > 0 ? TH.indexOf(w) : num(w) || +(/^(\d{1,2})(?:st|nd|rd|th)$/.exec(w)?.[1] || 0) || (KINDS[kindOf(w)] ? kindOf(w) : w));
function namedPart(p, said) { // names somebody made up: every word they said has to be in one, and in only one
  const w = flat(said).split(' ').filter((x) => x && (!OFTEN.has(x) || x === 'one')).map(same), t = p.names.map((n) => [n, flat(n).split(' ').map(same)]); if (!w.length) return ''; const all = t.find(([n]) => flat(n) === flat(said)); if (all) return all[0];
  const hit = t.filter(([, x]) => w.every((y) => x.includes(y))); return hit.length === 1 ? hit[0][0] : hit.find(([, x]) => x.length === w.length)?.[0] || '';
}
// A free name like "Cabinet 4": the next number nobody uses
export function nextName(noun, taken) { const s = new Set([...taken].map((x) => x.toLowerCase())); for (let i = 1; ; i++) if (!s.has(`${noun} ${i}`.toLowerCase())) return `${cap(noun)} ${i}`; }
