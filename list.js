import { flat, cap, low, num, kindOf, kindsOf, parts, partOf, cellsOf, cabinetOf, shelvesIn } from './house.js';
// Turns what somebody said ("here's the stuff in my closet, bike helmet ice skates and a Lego set") into a place and separate things.
// No page code here (test/list.test.mjs). Phones often write speech with no commas, so long runs are split using common household things.
const words = (s) => s.split(/\s+/).filter(Boolean);
const isNum = (x) => (['a', 'an', 'couple'].includes(x) ? 0 : num(x));

// ---- where ---- "storage room, left top shelf" is a room and a spot in it; "dresser, top drawer" adds the furniture
const set = (s) => new Set(s.split(' '));
const ROOM = set('closet garage attic basement bedroom kitchen kitchenette shed pantry bathroom office playroom hallway hall den cellar mudroom porch laundry nursery storage crawlspace study library foyer entryway car trunk house room rooms sukkah');
const NOTALONE = set('car trunk house room rooms study hall library laundry storage sukkah'); // could be part of a thing, so these need "in the"
const ROOMISH = set("storage hall master guest guests kids kid's kids' living dining family laundry front back upstairs downstairs coat linen utility spare main game play sun basement garage bedroom kitchen bathroom hallway first second third boys girls boys' girls' walk-in walk");
const FURN = set('dresser desk bookcase bookshelf wardrobe nightstand cabinet cabinets cupboard armoire hutch rack chest credenza buffet sideboard shelving workbench fridge refrigerator freezer');
const FADJ = set('shoe book storage filing file medicine china tool toy tv spice coat night corner drawer shelving wire closet jewelry'), FEND = set('unit stand tower organizer');
const DRAWERS = set('dresser desk nightstand chest buffet sideboard credenza'), SHELVES = set('bookcase bookshelf rack shelving');
const HOLD = set('shelf shelves drawer drawers cabinet cabinets cupboard bin bins box basket tote crate cubby compartment hook rack row');
const WEAK = set('shelf shelves drawer drawers cabinet cabinets cupboard bin bins box basket tote crate cubby compartment hook hooks rack floor wall rod rail bag tub container bed sofa couch table counter sink stairs door suitcase');
const POS = set('top bottom middle center centre left right upper lower back front first second third fourth fifth sixth seventh eighth last far next highest lowest 1st 2nd 3rd 4th 5th 6th 7th 8th top-left top-right bottom-left bottom-right');
const PLAIN = set('big small blue red green black white clear gray grey yellow orange purple pink brown plastic cardboard wooden metal');
const SIDES = set('side wall section column unit');
const NUM = { one: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const PREP = set('in on inside under at behind above beside'), DET = set("the my our his her their a mom's dad's");
const EMPTY = set("here's here is are all of the my our these this that's that stuff things thing items item everything what what's whats list lists contents i we have has had got i've we've want to log logging add adding i'm doing going do let's lets keep kept put goes go start starting with next now then and okay ok so um uh uhm er hmm moving over onto to move we're it's it there there's which also located up down on in from for be is has contains a an some oh alright right well yes yeah you'll find plus like first last");
const bare = (s) => s.replace(/[,.:;!?]+$/, ''), stop = (s) => /[,.:;!?\n]$/.test(s || '');
const stem = (x) => x.replace(/(?:s'|'s|')$/, '').replace(/most$/, '').replace(/^center$|^centre$/, 'middle').replace(/([^s])s$/, '$1');
const GLUEY = set('on the in at of my our side hand far');
function reader(w, H = []) {
  const f = w.map(flat), n = w.length;
  const ends = (i) => i >= n || stop(w[i - 1]) || ['and', 'then'].includes(f[i]); // the clause is over before word i
  const det = (i) => (DET.has(f[i]) ? i + 1 : i);
  const skip = (i) => (PREP.has(f[i]) || ['of', 'from'].includes(f[i]) ? det(i + 1) : i);
  // words i… that spell out a name, in any order: "bookshelf on the left side" is the "Left bookshelf"
  function spells(i, name) {
    const want = new Set(flat(name).split(' ').map(stem)), got = new Set(); let k = i, end = 0;
    for (; k < n && k < i + 9; k++) { const x = stem(f[k]); if (want.has(x) && !got.has(x)) { got.add(x); end = k + 1; if (got.size === want.size) break; if (stop(w[k])) break; } else if (k > i && GLUEY.has(f[k]) && !stop(w[k])) continue; else break; }
    if (got.size < want.size) return 0; while (!stop(w[end - 1]) && ['side', 'hand', 'wall'].includes(f[end])) end++; return end;
  }
  function myRoom(i) { let best = null; for (const x of H) { const e = spells(i, x.name); if (e && (!best || e > best.end)) best = { end: e, room: x.name }; } return best; }
  function myPiece(i, inRoom) {
    const all = H.flatMap((x) => (x.furn || []).map((p) => ({ p, room: x.name }))), here = all.filter((x) => flat(x.room) === flat(inRoom));
    const find = (list) => { let best = null; for (const x of list) { const e = spells(i, x.p.name); if (e && (!best || e > best.end)) best = { end: e, piece: x.p, room: x.room, twice: false }; else if (e && e === best?.end) best.twice = true; } return best && !best.twice ? best : null; };
    const full = find(here) || (inRoom ? null : find(all)) || find(all.filter((x) => x.p.name.includes(' '))); if (full) return full;
    // "the cabinet on the right wall", when the picture says which one that is
    for (let k = i; k < Math.min(n, i + 3); k++) { if (stop(w[k])) break; const m = f[k + 1] === 'on' && !stop(w[k + 1]) ? (f[k + 2] === 'the' ? 3 : 2) : 0, side = m && { left: 'left', right: 'right', back: 'back', middle: 'middle' }[f[k + m]]; if (!side) continue; const said = f.slice(i, k + 1).map(stem), c = here.filter(({ p }) => { const x = flat(p.name).split(' ').map(stem); return p.wall === side && said.every((y) => x.includes(y)); }); if (c.length === 1) { let e = k + m + 1; while (!stop(w[e - 1]) && ['side', 'wall', 'hand'].includes(f[e])) e++; return { end: e, piece: c[0].p, room: c[0].room }; } }
    // "the dresser" when only one piece here is a dresser
    for (let k = i; k < Math.min(n, i + 3); k++) { const said = f.slice(i, k + 1).map(stem), last = said[said.length - 1]; const c = here.filter(({ p }) => { const x = flat(p.name).split(' ').map(stem); return x[x.length - 1] === last && said.every((y) => x.includes(y)); }); if (c.length === 1 && !kindOf(f[k])) return { end: k + 1, piece: c[0].p, room: c[0].room }; if (stop(w[k])) break; }
    return null;
  }
  // "the closet" is the closet of the room we're in
  function closet(any, inside) { const top = H.find((r) => flat(r.name) === flat(inside)), base = top?.in || top?.name; if (!base) return ''; const x = flat(any).split(' ').map(stem), c = H.filter((r) => flat(r.in) === flat(base) && x.every((z) => flat(r.name).split(' ').map(stem).includes(z))); return c.length === 1 ? c[0].name : ''; }
  function room(i, prep, inside = '') {
    const mine = myRoom(i), any = anyRoom(i, prep); if (any && inside && (!mine || flat(mine.room) === flat(any.room))) { const c = closet(any.room, inside); if (c) return { ...any, room: c }; }
    if (any && !mine?.room.includes(' ')) { const nq = (y) => flat(y).split(' ').map(stem).join(' '), top = H.find((r) => nq(any.room).startsWith(nq(r.name) + ' ')), c = top && closet(any.room.split(' ').slice(top.name.split(' ').length).join(' '), top.name); if (c) return { ...any, room: c }; } // "the hallway closet" is the "Coat closet" there
    if (mine && (!any || mine.end >= any.end)) return mine; if (!any) return null;
    const x = flat(any.room).split(' ').map(stem), fit = H.filter((r) => { const y = flat(r.name).split(' ').map(stem); return x.every((z) => y.includes(z)); }); if (fit.length === 1) any.room = fit[0].name; return any; // "the closet" is "Our closet" when there's just one
  }
  function anyRoom(i, prep) {
    for (let k = i; k < Math.min(n, i + 4); k++) {
      if (ROOM.has(f[k])) { let e = k; while (e + 1 < n && !stop(w[e]) && (['closet', 'room'].includes(f[e + 1]) || (['storage', 'laundry'].includes(f[e + 1]) && ['room', 'closet'].includes(f[e + 2])))) e++; if (!prep && NOTALONE.has(f[e]) && e === i) return null; return { end: e + 1, room: bare(w.slice(i, e + 1).join(' ')) }; }
      if (stop(w[k]) || POS.has(f[k]) && !ROOMISH.has(f[k]) || WEAK.has(f[k]) || FURN.has(f[k]) || (!prep && !ROOMISH.has(f[k]) && !/'s?$/.test(f[k]))) return null;
    }
    return null;
  }
  function number(k) { // "shelf 2", "shelf number two", "shelf two"
    let j = k; if (['number', 'no'].includes(f[j])) j++; const x = f[j]; if (x == null || stop(w[k - 1])) return null;
    const v = /^\d{1,2}$/.test(x) ? +x : (j > k || !['to', 'too', 'for'].includes(x)) ? NUM[x] : null; return v ? { end: j + 1, v } : null;
  }
  function spot(i, prep) {
    if (f[i] === 'hanging' && !stop(w[i]) && ['rod', 'rack', 'rail', 'bar', 'section', 'part', 'area', 'space'].includes(f[i + 1])) return { end: i + 2, spot: 'hanging rod', strong: true };
    let k = i, pos = 0; while (k < n && (POS.has(f[k]) || PLAIN.has(f[k]) || (k > i && f[k] === 'number'))) { if (POS.has(f[k])) pos++; k++; }
    if (pos && SIDES.has(f[k]) && k > i) return { end: k + 1, side: bare(w.slice(i, k + 1).map((x) => x.replace(/[,.]+$/, '')).join(' ')) };
    if (k < n && HOLD.has(f[k])) {
      const head = w.slice(i, k + 1).map((x) => x.replace(/[,.:;]+$/, '')).join(' '), num = number(k + 1);
      if (num && (!pos || !['shelves', 'box', 'bins', 'drawers'].includes(f[k])) && !(HOLD.has(f[num.end]) && !number(num.end + 1))) return { end: num.end, spot: `${head} ${num.v}`, strong: true };
      if (pos) { let e = k + 1; if (!stop(w[k])) { if (['down', 'up'].includes(f[e])) e++; else if (f[e] === 'from' && f[e + 1] === 'the' && ['top', 'bottom'].includes(f[e + 2])) e += 3; } const tail = e > k + 1 && !(f[k + 1] === 'down') && f[i] !== 'next' ? ' ' + bare(w.slice(k + 1, e).join(' ')) : ''; return { end: e, spot: head + tail, strong: true }; }
    }
    for (let j = i; j < Math.min(n, i + 3); j++) { if (ROOM.has(f[j]) && !WEAK.has(f[j])) return null; if (WEAK.has(f[j]) && (prep || /:$/.test(w[j]))) return { end: j + 1, spot: bare(w.slice(i, j + 1).join(' ')) }; if (stop(w[j])) break; }
    return null;
  }
  // everything that says where, starting at word i: room, furniture and spot in any order
  return function head(i, clause, now = {}) {
    let k = i, r = '', fu = '', sp = '', strong = false, last = 0, prep = PREP.has(f[i]) ? f[i] : '';
    // "drawer 1 has hats, 2 has scarves", "the bottom one has…"
    if (clause && now.piece) { let j = det(i); const no = f[j] === 'number' ? 1 : 0; j += no; const v = isNum(f[j]) || ORDER.includes(f[j]) || ['top', 'middle', 'bottom', 'last'].includes(f[j]); let e = j + 1; if (v && !stop(w[j]) && f[e] === 'one') e++; if (v && partOf(now.piece, f[j]) && (no || stop(w[e - 1]) || (now.bare && f[e] === 'and') || HAS.has(f[e]) || HAVE2.has(`${f[e]} ${f[e + 1]}`))) return { end: e, room: '', furn: '', spot: f[j], prep: '', strong: true, bare: true, over: ends(e) }; }
    const t0 = f[i + 1] === 'the' ? 1 : 0, top = prep === 'on' && f[i + 1 + t0] === 'top' && f[i + 2 + t0] === 'of'; if (top) { const j = det(i + 3 + t0); if (j < n && f[j]) return { end: j + 1, room: '', furn: '', spot: 'top of the ' + bare(w[j]), prep, strong: true, free: true, over: ends(j + 1) }; }
    if (prep === 'on' && f[i + 1] === 'the' && ['left', 'right'].includes(f[i + 2]) && !HOLD.has(f[i + 3]) && !POS.has(f[i + 3]) && !SIDES.has(f[i + 3])) return { end: i + 3, room: '', furn: '', spot: `${f[i + 2]} side`, sideOnly: true, prep, strong: true };
    k = det(prep ? i + 1 : i); if (!prep && k > i && !clause) return null;
    const p0 = prep || (k > i ? 'det' : ''); let piece = null, fr = '';
    for (let part = 0; part < 4; part++) {
      const j = part ? det(skip(k)) : k, linked = part > 0 && j > k, before = part > 0 && stop(w[k - 1]);
      const leads = (e) => /:$/.test(w[e - 1]) || HAS.has(f[e]) || (kindOf(f[e]) && (HAS.has(f[e + 1]) || stop(w[e]))) || !!spot(det(skip(e)), '')?.strong;
      let mp = !piece && !fu && !sp && myPiece(j, r || now.room); if (mp && !(part ? linked : prep) && !leads(mp.end) && !(clause && mp.piece.name.includes(' ') && (ends(mp.end) || !kindOf(f[mp.end])))) mp = null; if (mp && !part && ['a', 'an'].includes(f[j - 1])) mp = null; // "desk" the furniture, not "desk lamp"
      if (mp && !clause && !prep && !part && !mp.piece.name.includes(' ')) mp = null; if (mp && !(r && flat(mp.room) !== flat(r))) { piece = mp.piece; fr = mp.room; fu = piece.name; strong = true; k = last = mp.end; continue; }
      const s = !sp && !(/\b(bin|cabinet|rack|drawers|dresser|cupboard)( on the (far )?(left|right))/.test(f.slice(j, j + 7).join(' ')) && !part && !POS.has(f[j])) && spot(j, (part ? linked : !!prep) && !before);
      if (s && (s.strong || s.side || !part || linked)) { if (s.side) { if (fu) break; fu = s.side; strong = true; } else { sp = s.spot; strong = strong || !!s.strong; } k = last = s.end; continue; }
      if (part && (r || piece) && !sp && !before && /^(drawers?|shelf|shelves|cupboard)$/.test(f[j])) { sp = bare(w[j]); k = last = j + 1; continue; } // "kitchen drawer"
      if (r && linked && !sp && !piece) { const a = anyRoom(j, true), c = a && closet(a.room, r); if (c && flat(c) !== flat(r)) { r = c; k = last = a.end; continue; } }
      const m = !r && room(j, part ? linked : prep, now.room); if (m && (part ? linked || clause : prep || clause)) { r = m.room; k = last = m.end; continue; }
      let q = j; while ((PLAIN.has(f[q]) || (FADJ.has(f[q]) && (FURN.has(f[q + 1]) || FEND.has(f[q + 1]) || f[q + 1] === 'bin'))) && !stop(w[q])) q++; const sideOf = (e) => (f[e] === 'on' && !stop(w[e - 1]) ? /^(left|right)$/.exec(f[e + 1] === 'the' ? f[e + 2 + (f[e + 2] === 'far' ? 1 : 0)] : '') : null);
      if (!fu && !sp && (prep || clause) && (FURN.has(f[q]) || (q > j && (FEND.has(f[q]) || f[q] === 'bin'))) && sideOf(q + 1)) { fu = `${sideOf(q + 1)[1]} ${bare(w.slice(j, q + 1).join(' '))}`; k = q + 3 + (f[q + 3] === 'far' ? 1 : 0); while (!stop(w[k - 1]) && ['left', 'right', 'side', 'hand', 'wall'].includes(f[k])) k++; last = k; strong = true; continue; }
      if (!fu && (FURN.has(f[q]) || (q > j && FEND.has(f[q]))) && !(part && before && !leads(q + 1)) && !(FURN.has(f[q + 1]) && !stop(w[q]))) { fu = bare(w.slice(j, q + 1).join(' ')); k = last = q + 1; continue; }
      break;
    }
    if (!last || (!r && !fu && !sp)) return null;
    if (['under', 'behind', 'above', 'beside'].includes(prep) && sp && !r && !strong) sp = `${prep} the ${sp}`;
    const over = ends(last) || new RegExp('^' + HAVE + '$', 'i').test(f[last] || '') || HAVE2.has(`${f[last]} ${f[last + 1]}`);
    // without "in the" or "top", only trust it when it stands alone: "garage: tent" yes, "garage door opener" no
    if (!strong && !prep && !(clause && over && (r || /:$/.test(w[last - 1])))) return null;
    if (!strong && prep && !r && !clause && !/(shel(f|ves)|drawers?|cabinets?|cupboard|dresser|bins?)$/i.test(sp || fu)) return null; // "cables in the blue bag" stays one thing
    return { end: last, room: r || (piece && flat(fr) !== flat(now.room) ? fr : ''), furn: fu, piece, spot: sp, strong, prep: p0 && prep, over: ends(last) };
  };
}
const HAS = set("has have is are contains holds there's there");
const HAVE = "(?:i've|we've|have|has|contains|is|are|there's|there)", HAVE2 = new Set(['i have', 'we have', 'i got', 'i keep', 'we keep', "i've got", 'you have']);
// "next shelf" after "left top shelf" is "left second shelf"
const ORDER = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
function after(prev, now) {
  if (!/^next\b/i.test(now) || !prev) return now; const p = prev.toLowerCase(), num = /^(.*\D)(\d+)$/.exec(p); if (num) return num[1] + (+num[2] + 1);
  const t = p.replace(/\b(top|middle|first|second|third|fourth|fifth|sixth|seventh)\b/, (x) => ({ top: 'second', middle: 'bottom' }[x] || ORDER[ORDER.indexOf(x) + 1])); return t === p ? now : t;
}
export const spotName = (s) => cap([s.furn, s.furn ? low(s.spot || '') : s.spot].filter(Boolean).join(', ')).slice(0, 90);
// Which piece and part somebody means, given what this room really has
function settle(rm, cur, said) { // { furn, spot }, or null when the words don't settle it
  const ps = rm?.furn || [], x = flat(said).split(' '), sides = x.filter((y, i) => ['left', 'right'].includes(y) || (['middle', 'center'].includes(y) && x.some((z, k) => k !== i && ['top', 'bottom', 'middle', 'upper', 'lower'].includes(z))) || (y === 'center')).map((y) => (y === 'center' ? 'middle' : y));
  const near = (p) => p.lay?.length > 1 || p.lay?.[0]?.s.some((s) => s.x && s.n > 1) || sides.every((y) => flat(p.name).split(' ').includes(y)), give = (p) => { const part = partOf(p, p.lay?.length ? said : sides.length && !['left', 'right'].includes(p.first) ? x.filter((y) => !sides.includes(y === 'center' ? 'middle' : y)).join(' ') : said); return part ? { furn: p.name, spot: low(part) } : null; };
  if (cur && /^next\b/.test(flat(said))) return null;
  if (cur && (!sides.length || near(cur) || ['left', 'right'].includes(cur.first))) { const g = give(cur); if (g) return g; }
  const kind = x.map(kindOf).find(Boolean), fit = ps.filter((p) => kindsOf(p).includes(kind) && near(p)); if (!kind || fit.length !== 1) return null;
  const rest = x.filter((y) => !sides.includes(y === 'center' ? 'middle' : y) && !kindOf(y)); return rest.length ? give(fit[0]) : { furn: fit[0].name, spot: '' };
}
const isDivided = (p) => p?.lay?.length === 1 && p.lay[0].s.some((s) => s.x && s.n > 1 && !['bin', 'box', 'basket', 'cabinet'].includes(s.k));
// "on the left side", "left side", "in the middle", "left:" from word i; alone: it has to be said as a place of its own
function sideAt(w, i, alone) {
  const f = (k) => flat(w[k] || ''); let k = i, said = false; if (['on', 'in', 'at', 'to'].includes(f(k))) { k++; said = true; } if (f(k) === 'the') { k++; } if (f(k) === 'far') k++; const side = { left: 'left', right: 'right', middle: 'middle', center: 'middle' }[f(k)]; if (!side) return null; const the = f(k - 1) === 'the' && k > i;
  let e = k + 1; while (!stop(w[e - 1]) && ['side', 'hand', 'section', 'part', 'one'].includes(f(e))) { e++; said = true; } if (kindOf(f(e)) && !stop(w[e - 1])) return null; return !alone || said || the || stop(w[e - 1]) ? { side, end: e } : null;
}
// The row it's in, "shelf 3", or the one so many further down
function levelOf(p, spot, more = 0) { const ns = parts(p), level = (x) => x.replace(/ (left|middle|right|spot \d+)$/i, ''), all = [...new Set(ns.map(level))], i = all.findIndex((x) => flat(x) === flat(level(ns.find((y) => flat(y) === flat(spot)) || ''))), at = i >= 0 ? i : all.findIndex((x) => [1, 2, 3].some((k) => { const side = ['left', 'right', 'middle'][k - 1], y = partOf(p, `${spot} ${side}`); return y && level(y) === x; })); return low(all[at < 0 ? -1 : at + more] || (more ? '' : spot)); }
const only = (t) => { const x = flat(t).split(' ').filter(Boolean); return x.every((y) => EMPTY.has(y)); };
// Everything at once. `from` is where the last list left off. Gives [{ room, furn, spot, things }] in the order it was said.
export function readList(text, mine = [], from = {}, house = []) {
  const w = words(String(text || '').replace(/[’`]/g, "'").replace(/\n+/g, ' ; ').replace(/\s+([,.:;])/g, '$1')), head = reader(w, house), roomOf = (x) => house.find((y) => flat(y.name) === flat(x)), pieceOf = (a) => roomOf(a.room)?.furn?.find((p) => flat(p.name) === flat(a.furn));
  let at = { room: from.room || '', furn: from.furn || '', spot: from.spot || '' }; const secs = [];
  const add = (place, t, always) => { const things = splitThings(t, mine); if (!things.length && !always) return; let s = secs.find((x) => flat(x.room) === flat(place.room) && flat(spotName(x)) === flat(spotName(place))); if (!s) secs.push(s = { ...place, things: [] }); for (const x of things) if (!s.things.some((y) => flat(y) === flat(x))) s.things.push(x); };
  let buf = [], from0 = 0, wait = [], wasBare = false; // words not used yet, and where their last clause began
  const flush = () => { const t = buf.join(' ').replace(/\b(?:and|then)\s*$/i, ''), got = splitThings(t, mine).length; if (got) { for (const x of [...wait, at]) add(x, t); wait = []; } else if (wasBare) wait.push(at); else wait = []; buf = []; from0 = 0; }; // "4, 5 and 6 have socks"
  for (let i = 0; i < w.length;) {
    // a bookcase whose rows are divided: "second shelf, left side", and then "on the right" is still that shelf
    const c = buf.slice(from0).join(' '), clause = only(c), was0 = pieceOf(at), row0 = clause && isDivided(was0) && at.spot && sideAt(w, i, true);
    if (row0) { const x = partOf(was0, `${levelOf(was0, at.spot)} ${row0.side}`); if (x) { flush(); at = { room: at.room, furn: at.furn, spot: low(x) }; wasBare = false; i = row0.end; continue; } }
    // "on the top shelf of cabinet 1"
    const kab = clause && [was0, ...(roomOf(at.room)?.furn || [])].filter((p) => p?.lay && kindsOf(p).includes('cabinet')), of = kab?.length && /^((?:(?:on|in) )?(?:the )?(\w+ shelf|shelf \w+) (?:of|in|inside|on) (?:the )?(cabinet (?:number )?\w+|\w+ cabinet))\b/.exec(flat(w.slice(i, i + 10).join(' ')));
    if (of) { const p = kab[0], x = (kab[0] === was0 || new Set(kab).size === 1) && partOf(p, `${of[3]} ${of[2]}`); if (x) { flush(); at = { room: at.room, furn: p.name, spot: low(x) }; wasBare = false; i += of[1].split(' ').length; continue; } }
    const h = head(i, clause, { room: at.room, piece: pieceOf(at), bare: wasBare });
    if (h) {
      const dv = [h.piece, h.room ? null : was0].find(isDivided); if (dv && h.spot && !h.free) { const nx = /^next\b/i.test(h.spot) && !h.piece ? levelOf(dv, at.spot, 1) : ''; if (nx) h.spot = nx; const s = !partOf(dv, h.spot) && sideAt(w, h.end, false); if (s && partOf(dv, `${h.spot} ${s.side}`)) { h.spot += ' ' + s.side; h.end = s.end; h.over = true; } }
      // cabinets: "cabinet 2, top shelf", then "bottom shelf" is still in that cabinet, and "next cabinet" is the one after it
      const cb = [h.piece, h.room ? null : was0].find((p) => p?.lay && kindsOf(p).includes('cabinet'));
      if (cb && h.spot && !h.free) {
        const cs = cellsOf(cb.lay).filter((c) => c.k === 'cabinet'), now = !h.piece && !h.room && cabinetOf(cb, at.spot); if (/^next (cabinet|cupboard)$/i.test(flat(h.spot)) && now) h.spot = low(cs[cs.findIndex((c) => c.name === now.name) + 1]?.name || h.spot);
        const c = cabinetOf(cb, partOf(cb, h.spot) || ''); if (c && !h.spot.includes(',') && flat(partOf(cb, h.spot)) === flat(c.name)) { let k = h.end; while (['on', 'in', 'the'].includes(flat(w[k] || ''))) k++; const two = flat(w.slice(k, k + 2).join(' ')), say = /^\w+ shelf$/.test(two) ? two : /^shelf \w+$/.test(two) ? two : '', x = say && partOf(cb, `${low(c.name)} ${say}`); if (x) { h.spot = low(x); h.end = k + 2; h.over = true; } }
        else if (!c && now?.in && /\bshelf\b/.test(flat(h.spot))) { const x = /^next shelf$/.test(flat(h.spot)) ? (() => { const s = shelvesIn(now), i = s.findIndex((y) => flat(at.spot).endsWith(flat(y))); return s[i + 1] ? `${now.name}, ${low(s[i + 1])}` : ''; })() : partOf(cb, `${low(now.name)} ${h.spot}`); if (x) h.spot = low(x); }
      }
      // inside an armoire with columns, "on the right side" is its right side, for the shelves that follow too
      const arm = !h.room && !h.piece && pieceOf(at), sd = arm?.lay?.length > 1 && /^(left|right|middle|center) (side|section|column|part|half)$/.exec(flat(h.sideOnly ? h.spot : h.furn));
      if (sd) { flush(); at = { ...at, spot: '', side: sd[1] }; if (h.sideOnly || !h.spot) { i = h.end; wasBare = false; continue; } h.furn = ''; }
      if (arm?.lay?.length > 1 && at.side && h.spot && h.strong && !/\b(left|right|middle|center)\b/.test(flat(h.spot)) && partOf(arm, `${at.side} ${h.spot}`)) h.spot = `${at.side} ${h.spot}`;
      const to = { ...(at.side && !h.room && !h.piece ? { side: at.side } : {}), room: h.room ? cap(h.room) : at.room, furn: h.furn || (h.room ? '' : at.furn), spot: h.spot }, cur = h.piece || (h.room ? null : pieceOf(at)), was = cur && !h.piece && /^next\b/i.test(h.spot) ? parts(cur).findIndex((x) => flat(x) === flat(at.spot)) : -1;
      const fixed = h.free || !h.spot ? null : was >= 0 && parts(cur)[was + 1] ? { furn: cur.name, spot: low(parts(cur)[was + 1]) } : (h.strong || cur) && (h.piece || !h.furn) ? settle(roomOf(to.room), cur, h.spot) : null;
      if (fixed) Object.assign(to, fixed);
      else if (!h.room && !h.furn) { const x = flat(h.spot), g = flat(at.furn).split(' ').pop(); if (h.free || cur || (DRAWERS.has(g) && !/drawer/.test(x)) || (SHELVES.has(g) && !/shel|row/.test(x)) || !h.strong) to.furn = ''; to.spot = after(at.spot, h.spot); }
      if (h.prep && !clause && h.over) { const mineOnly = buf.splice(from0); flush(); add(to, mineOnly.join(' ')); from0 = 0; } // "a tent on the top shelf, boots …"
      else { flush(); at = to; wasBare = !!h.bare || (/\d$/.test(h.spot) && h.over); }
      i = h.end; continue;
    }
    buf.push(w[i]); if (stop(w[i]) || /^(and|then)$/i.test(w[i])) from0 = buf.length; i++;
  }
  flush(); return { secs, at };
}
// The saved place somebody means, in whatever order the words came ("top left shelf", "left top shelf").
export function matchPlace(places, room, spot) {
  const drop = set('the my our in on of'), bits = (s) => flat(s).replace(/'s?\b/g, '').split(' ').filter((x) => x && !drop.has(x));
  const said = bits(room + ' ' + spot); if (!said.length) return null;
  const all = places.map((p) => ({ p, w: bits(p.room + ' ' + p.spot) }));
  const same = all.filter(({ w }) => w.length === said.length && said.every((x) => w.includes(x))); if (same.length) return same[0].p;
  const h = holder(spot); if (h.name && !h.rest && room) { const k = flat(h.name), at = places.filter((p) => flat(p.room) === flat(room) && flat(holder(p.spot).name) === k); if (at.length === 1) return at[0]; } // "blue bin" finds "Blue bin, left top shelf"
  return null;
}

// ---- what ----
const TOGETHER = ['salt and pepper', 'black and white', 'arts and crafts', 'mac and cheese', 'bow and arrow', 'bows and arrows', 'washer and dryer', 'nuts and bolts', 'dungeons and dragons', 'chutes and ladders', 'snakes and ladders', 'hide and seek', 'pots and pans', 'cars and trucks', 'odds and ends', 'pen and paper', 'mortar and pestle', 'his and hers', 'bed and breakfast', 'lost and found', 'peanut butter and jelly', 'hook and loop', 'table and chairs', 'ball and glove'];
const NOISE = /^(?:(?:ok|okay|um+|uh+|uhm|er|erm|hmm+|oh|so|well|like|and|also|then|plus|next|yes|yeah|alright|right|now|basically|actually|maybe|let's see|let me see|what else|you know|i think|i guess|i see|i've got|i have got|i have|we've got|we have got|we have|i got|there's|there is|there are|here's|here is|here are|that's|those are|these are|this is|it's|it has|a pair of|pair of|a couple of|a bunch of|a few|some|a|an|the|my|our|another|one more|more like|finally|lastly|my list is|the list is|has|have|is|are|contains|i keep|we keep|of)(?:[\s,]+|$))+/i;
const NOTHING = /^(?:(?:and|i think|i guess|ok|okay|um|uh|so|well)\s+)*(?:that's it|that is it|that's all|that is all|that's everything|that's about it|all done|done|i'm done|the end|stop|finished|that's the list|here's the list|here's my list|here's all the (?:items|things|stuff)|stuff|things|items|list|else|other|and|of|too|as well|in there|over there)(?:\s+(?:for now|i think|in there|in here))?$/i;
const PHRASES = `bike helmet;bike pump;bike lock;bike rack;bicycle helmet;bicycle pump;ski helmet;ice skates;hockey skates;roller skates;roller blades;hockey stick;hockey sticks;birthday presents;birthday present;birthday candles;birthday decorations;birthday gifts;gift bags;gift bag;gift wrap;wrapping paper;tissue paper;lego set;lego sets;board games;board game;card games;video games;video game;game console;tennis racket;tennis rackets;tennis balls;ping pong paddles;ping pong balls;baseball bat;baseball glove;baseball mitt;golf clubs;golf balls;golf bag;soccer ball;soccer cleats;football cleats;beach ball;beach towels;beach towel;beach chairs;beach umbrella;beach toys;sleeping bag;sleeping bags;camping gear;camping stove;camp stove;camping chairs;folding chairs;folding table;card table;lawn chairs;high chair;booster seat;car seat;car seats;baby clothes;baby monitor;baby gate;pack and play;christmas lights;christmas tree;christmas ornaments;christmas decorations;halloween costumes;halloween decorations;hanukkah menorah;menorah;shabbat candles;candle sticks;kiddush cup;seder plate;passover dishes;sukkah decorations;string lights;extension cord;extension cords;power strip;power drill;tool box;tool kit;tape measure;duct tape;packing tape;scotch tape;light bulbs;flash light;first aid kit;fire extinguisher;air mattress;air pump;air filter;air filters;space heater;ceiling fan;sewing machine;sewing kit;ironing board;vacuum cleaner;vacuum bags;carpet cleaner;garment bag;shoe rack;shoe box;shoe boxes;dress shoes;dress shirts;running shoes;tennis shoes;rain boots;rain coat;rain coats;rain jacket;snow boots;snow pants;snow suit;snow shovel;snow blower;snow tires;ski boots;ski pants;ski poles;winter coat;winter coats;winter clothes;winter boots;winter hats;summer clothes;bathing suit;bathing suits;swim suits;swim goggles;pool toys;pool noodles;life jacket;life jackets;hiking boots;hiking poles;fishing rod;fishing rods;fishing pole;tackle box;photo albums;photo album;picture frames;picture frame;old photos;tax returns;tax papers;file folders;filing cabinet;school supplies;school projects;art supplies;craft supplies;coloring books;colored pencils;glue gun;hot glue gun;glue sticks;hole punch;paper towels;toilet paper;paper plates;plastic cups;cleaning supplies;laundry detergent;table cloth;table cloths;serving platter;serving bowls;cake pan;cake stand;muffin tin;cookie cutters;cookie sheets;crock pot;slow cooker;rice cooker;waffle maker;waffle iron;coffee maker;instant pot;stand mixer;hand mixer;food processor;air fryer;water bottles;water bottle;lunch box;lunch boxes;cooler bag;back pack;duffel bag;duffle bag;suit case;tote bags;tote bag;yoga mat;exercise ball;jump rope;resistance bands;dumb bells;hand weights;stuffed animals;stuffed animal;train set;train tracks;play dough;doll house;dress up clothes;costume jewelry;jewelry box;bed sheets;bed sheet;extra blankets;extra pillows;throw blankets;pillow cases;shower curtain;curtain rod;hair dryer;curling iron;dog food;dog bed;dog leash;cat food;cat carrier;litter box;garden hose;garden tools;lawn mower;leaf blower;hedge trimmer;paint cans;paint brushes;paint brush;paint rollers;step ladder;step stool;moving boxes;storage bins;old laptop;phone chargers;phone charger;charging cables;hdmi cable;hdmi cables;record player;vinyl records;music stand;guitar case;office supplies;printer paper;printer ink;hand sanitizer;face masks;sun screen;bug spray;hand warmers;nerf guns;nerf gun;water guns;water balloons;bubble machine;magna tiles;hot wheels;puzzle pieces;punch bowl;wine glasses;ice bucket;ice cream maker;picnic basket;picnic blanket;hula hoop;pogo stick;skate board;balance bike;training wheels;knee pads;elbow pads;shin guards;mouth guard;boxing gloves;work gloves;winter gloves;oven mitts;safe deposit;spare keys;spare key;spare tire;jumper cables;roof rack;ice scraper;car wax;motor oil`.split(';');
const ONES = new Set(`helmet helmets skates rollerblades rollerskates skateboard skateboards scooter scooters bike bikes bicycle bicycles tricycle trike wagon stroller strollers crib bassinet presents gifts legos lego puzzles puzzle games toys dolls doll barbies blocks cars trucks trains books book magazines albums photos pictures papers documents folders binders notebooks pens pencils markers crayons scissors stapler tape glue paint paints yarn fabric ribbon ribbons stickers beads clothes clothing coat coats jacket jackets sweater sweaters sweatshirts sweatshirt hoodie hoodies shirts pants jeans shorts dresses skirts suit suits tuxedo ties belts belt scarf scarves hat hats gloves mittens socks underwear pajamas robe shoes boots sandals sneakers slippers heels cleats purse purses backpack backpacks suitcase suitcases luggage briefcase umbrella umbrellas blanket blankets quilt quilts comforter pillow pillows sheets towels towel tablecloth tablecloths napkins curtains rug rugs lamp lamps candles candlesticks vase vases mirror clock clocks fan heater humidifier dehumidifier vacuum broom mop bucket iron tent tents tarp cooler coolers thermos lantern lanterns flashlight flashlights batteries battery toolbox tools hammer screwdriver screwdrivers wrench wrenches pliers drill saw sander nails screws level ladder rope chain hose rake shovel shovels wheelbarrow mower fertilizer seeds pots planters grill charcoal propane basketball basketballs football footballs baseball soccer volleyball frisbee frisbees bat racket rackets paddles kayak canoe surfboard snowboard skis sled sleds toboggan weights dumbbells treadmill trampoline goggles snorkel flippers guitar keyboard violin drums piano ukulele trumpet flute camera cameras camcorder tripod binoculars telescope microscope laptop laptops computer tablet monitor printer scanner speakers speaker headphones chargers charger cables cords adapters router phone phones tv projector dvds cds records movies tapes costumes costume decorations ornaments wreath wreaths garland balloons streamers banner dishes plates bowls cups mugs glasses silverware utensils pans tupperware platters blender toaster mixer juicer griddle teapot kettle thermometer medicine vitamins bandages diapers wipes bottles soap shampoo detergent bleach sponges lightbulbs keys jewelry watches necklaces trophies trophy medals globe map maps flag flags sunscreen easel canvas canvases menorah dreidels siddur tallit tefillin kite kites marbles yoyo walkers cane crutches wheelchair passports passport`.split(/\s+/));
const TAIL = new Set('box boxes bag bags bin bins case cases set sets stand rack cover covers parts kit kits holder pack packs supplies stuff things collection pieces'.split(' '));
const SOLO = set('tent ladder broom mop vacuum cooler stroller lantern scooter suitcase backpack umbrella blanket pillow helmet shovel rake wrench heater humidifier trampoline treadmill kayak canoe sled wagon crib toaster blender telescope tripod flashlight stapler scissors'); // hardly ever the first half of something else's name
const GLUE = new Set('of with for from in without that that\'s to'.split(' '));
// "bike helmet ice skates rollerblades" → three things
function runOn(chunk, known) {
  const w = words(chunk), f = w.map(flat); if (w.length === 2 && !known.has(f.join(' ')) && (/[^s]s$/.test(f[0]) && !f[0].includes("'") || SOLO.has(f[0])) && ONES.has(f[0]) && ONES.has(f[1])) return w; // "hats scarves", "tent lantern", but not "laptop charger"
  if (w.length < 3) return [chunk];
  const at = (i) => { for (let n = Math.min(5, w.length - i); n > 1; n--) if (known.has(f.slice(i, i + n).join(' '))) return n; return ONES.has(f[i].replace(/'s$/, '')) && !/'s$/.test(f[i]) ? 1 : 0; };
  const out = []; let cur = [], loose = 0, i = 0;
  while (i < w.length) {
    const n = at(i); if (!n) { cur.push(w[i]); loose++; i++; continue; }
    cur.push(...w.slice(i, i + n)); i += n;
    while (i < w.length && TAIL.has(f[i]) && !at(i)) cur.push(w[i++]);
    if (i < w.length && GLUE.has(f[i])) { cur.push(w[i++]); loose++; continue; } // "box of", "tent for"
    if (/^\d+$/.test(f[i] || '') && i === w.length - 1) cur.push(w[i++]);
    out.push(cur.join(' ')); cur = [];
  }
  if (cur.length) { if (out.length && GLUE.has(flat(cur[0]))) out[out.length - 1] += ' ' + cur.join(' '); else out.push(cur.join(' ')); }
  // three words only come apart when every word is accounted for: "rollerblades ice skates"
  return w.length === 3 && loose ? [chunk] : out;
}
const tidy = (s) => { let t = s.trim().replace(/^[\s\-–•*,.:;!?"“”]+|[\s\-–,.:;!?"“”]+$/g, ''); for (let i = 0; i < 3; i++) t = t.replace(NOISE, '').trim(); return t.replace(/\s+(?:um+|uh+|too|as well|and|also)$/i, '').replace(/[\s,.:;!?]+$/, ''); };
export function splitThings(text, mine = []) {
  let t = String(text || '').replace(/[’`]/g, "'").replace(/\b(\d),(\d{3})\b/g, '$1$2').trim(); if (!t) return [];
  TOGETHER.concat('pack and play').forEach((p) => { t = t.replace(new RegExp('\\b' + p + '\\b', 'gi'), (m) => m.replace(/ and /i, ' \u0001 ')); });
  const known = new Set([...PHRASES, ...mine.map(flat).filter((x) => x.includes(' '))]);
  // Somebody who says commas has said where one thing ends: only the "and" before the last one ("cups, bowls and plates") still counts. A pause (two commas) is only a guess.
  if (/[^,]\s*,(?!,)\s*[^,\s]/.test(t.replace(/^[\s,.;:]+/, ''))) {
    const out = [], add = (c) => { const clean = tidy(c || ''); if (!clean || NOTHING.test(clean) || only(clean)) return; const x = cap(clean.replace(/\u0001/g, 'and').replace(/\s+/g, ' ')).slice(0, 80).trim(); if (x && !out.some((y) => flat(y) === flat(x)) && !/^(?:empty|nothing|not much)(?: (?:in|on) (?:it|there|here))?$/.test(flat(x))) out.push(x); };
    for (const s of t.split(/[;:!?\n•]+|\.(?=\s|$)/)) { const c = s.split(/,+/).filter((x) => x.trim()); c.forEach((x, i) => { const m = i && i === c.length - 1 ? x.split(/\sand\s(?!.*\sand\s)/i) : [x]; m.forEach(add); }); }
    return out;
  }
  const chunks = t.split(/[,;:!?\n•]+|\.(?=\s|$)|\s(?:and then|and also|and|also|plus|as well as|um+|uh+|next is|next up)(?=\s|$)|\s(?:i've got|i have|we have|we've got|there's|there is|there are)\s/i);
  const out = [], seen = new Set();
  for (const c of chunks) {
    const clean = tidy(c || ''); if (!clean || NOTHING.test(clean) || only(clean)) continue;
    for (const part of runOn(clean, known)) {
      const x = cap(tidy(part).replace(/\u0001/g, 'and').replace(/\s+/g, ' ')).slice(0, 80).trim(), key = flat(x);
      if (!key || seen.has(key) || NOTHING.test(x) || only(x) || /^(?:empty|nothing|not much)(?: (?:in|on) (?:it|there|here))?$/.test(key)) continue; seen.add(key); out.push(x);
    }
  }
  return out;
}
// The words a phone has heard so far. Some send each part, some send the whole thing again each time.
export function joinHeard(said) {
  const parts = said.map((p) => String(p || '').replace(/\s*,?\s*\b(?:comma|coma)\b\s*,?/gi, ', ').replace(/^\s*, /, ', ')); // the word, when the phone writes it out
  const out = []; for (const p of parts) { const t = String(p || '').trim(); if (!t) continue; const last = out[out.length - 1]; if (last && flat(t).startsWith(flat(last))) out[out.length - 1] = t; else out.push(t); }
  // a pause is as good as a comma, unless the sentence was plainly not over
  return out.reduce((a, t) => (a ? a + (/^,/.test(t) ? '' : /(?:^|\s)(?:and|a|an|the|my|our|of|with|some|in|on|for|i have|i've got|there's|here's|is|are|um|uh)$/i.test(a) || /^(?:of|with|and|for|in|on)\s/i.test(t) ? ' ' : /[,.;:]$/.test(a) ? ' ' : ',, ') + t : t), '');
}

// Left before center before right, then top to bottom, then by number, so a room's shelves list in the order you'd see them.
export function spotOrder(a, b) {
  const col = (s) => (/\bleft\b/.test(s) ? 1 : /\b(center|centre)\b/.test(s) ? 2 : /\bright\b/.test(s) ? 3 : 0), row = (s) => { const i = ['top', 'upper', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'middle', 'lower', 'bottom'].findIndex((x) => new RegExp('\\b' + x + '\\b').test(s)); return i < 0 ? (/\d/.test(s) ? 3 : -1) : i; };
  const x = flat(a), y = flat(b), base = (s) => s.replace(/\b(left|center|centre|right|top|upper|middle|lower|bottom|first|second|third|fourth|fifth|sixth|seventh|eighth|\d+)\b/g, '').replace(/\s+/g, ' ').trim();
  return base(x).localeCompare(base(y)) || col(x) - col(y) || row(x) - row(y) || x.localeCompare(y, undefined, { numeric: true });
}

// A bin or a box has a name of its own and sits somewhere: "Left shelf, blue bin" → { name: 'Blue bin', rest: 'Left shelf' }
export function holder(spot) {
  const parts = String(spot || '').split(',').map((x) => x.trim()).filter(Boolean), i = parts.findIndex((x) => /\b(bin|box|tote|crate|basket|bag|chest|suitcase|tub|container|bucket|trunk|case)(\s+\d+)?$/i.test(x));
  return i < 0 ? { name: '', rest: parts.join(', ') } : { name: cap(parts[i]), rest: cap(parts.filter((_, j) => j !== i).join(', ')) };
}
// ---- questions ---- "hey, where did we put the ice skates?" → { thing: 'ice skates' }, "what's in the garage?" → { room: 'Garage', spot: '' }
const POLITE = /^(?:(?:hey|hi|ok|okay|um+|uh+|so|please|found it|can you|could you|do you know|i need to know|tell me|show me|i need|i want|i'm looking for|we're looking for|looking for|look for|search for|find me|find)[,.]?\s+)+/i;
export function askFor(text) {
  let t = String(text || '').replace(/[’`]/g, "'").replace(/[?!.]+\s*$/, '').trim(); const full = t; t = t.replace(POLITE, '');
  const what = /^(?:what's|what is|what are|what do (?:we|i) (?:have|keep)|what did (?:we|i) put|whats|list|everything|what's all)\s+(?:everything |all |the stuff |stored |kept )*((?:in|on|inside|under|at)\s+.+)$/i.exec(t);
  if (what) { const w = what[1].replace(/^(\w+)\s+(?!the |my |our )/i, '$1 the '), p = readList(w).at; if (p.room || p.spot) return { room: p.room || '', spot: spotName(p) }; }
  const q = t.replace(/^(?:where(?:'s| is| are| was| were|'d| did| do| would| can| could)?|wheres|who has|who's got|who borrowed|who did (?:we|i) lend|did (?:we|i) lend|do (?:we|i) (?:still )?(?:have|own)|have (?:we|i) got|is there|are there|which (?:shelf|bin|drawer|room) (?:has|is|are))\s+/i, '');
  if (q === t && t === full) return { thing: t };
  return { thing: q.replace(/^(?:(?:we|i|you|they|mom|dad)\s+)?(?:(?:put|leave|left|keep|store|stored|stash|find|move|last put)\s+)?/i, '').replace(/^(?:(?:the|my|our|a|an|any|some|all|of|those|that|these)\s+)+/i, '').replace(/\s+(?:at|now|right now|please|located|kept|stored|put|go|anywhere|somewhere|again|to)$/i, '').trim() };
}
