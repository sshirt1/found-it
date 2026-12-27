// Found It: the whole page. Data comes from the found_it_* functions (database.sql); photos from the private bucket.
import { searchItems, searchLoose } from './search.js';
import { qrSVG } from './qr.js';
import { cap, low, the, KINDS, kindOf, parts, partHint, splitSpot, spotOf, copies, readHouse, rows, shortName, cellsOf, kindsOf, shelvesIn, cabinetOf, marksOf, markAt, mapFurniture } from './house.js';
import * as PM from './photomap.js';
import * as LB from './library.js';
import * as FL from './fill.js';
import * as KP from './keep.js';
import { flatten, readCorners, readWhole } from './photo.js';
import { readTitles, closeReader } from './titles.js';
import { readList, joinHeard, matchPlace, spotName, spotOrder, holder, askFor } from './list.js';
const URL_ = 'https://nktcagxllusndvldkdxn.supabase.co', KEY_ = 'sb_publishable_XGa9-FO-Ch7ZgxnfE4bEhQ_QFHvUxH1';
const sb = window.supabase.createClient(URL_, KEY_, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'found-it-auth' } });
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };
const ICON = {
  find: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 6 6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5 12 4l9 4.5v8L12 21l-9-4.5zM3 8.5l9 4.5 9-4.5M12 13v8"/></svg>',
};
let D = get('foundIt.data'), offline = false, q = '', room = '';
const place = (id) => D.places.find((p) => p.id === id);
const inside = (id) => D.items.filter((i) => i.place === id);
const roomText = (n) => { const x = (D?.family.rooms || []).find((y) => y.name.toLowerCase() === String(n).toLowerCase()); return x?.in ? `${x.in} › ${shortName(x)}` : n; }; // a closet is shown inside its room
const label = (p) => (p ? roomText(p.room) + (p.spot ? ' › ' + p.spot : '') : '');
const tag = (p) => `<span class="tag">${esc(label(p))}</span>`;
const pic = (p) => (p?.thumb ? `<img class="pic" src="${esc(p.thumb)}" alt="">` : `<span class="pic nopic">${ICON.box}</span>`);
const lent = (i) => (i.lent ? `<span class="lent">Lent to ${esc(i.lent)}${i.lentAt ? ', ' + day(i.lentAt) : ''}</span>` : '');
const day = (t) => { const d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };

// ---- talking to the server ----
const SAY = [[/failed to fetch|network|load failed/i, 'No connection right now. Try again when you\'re back online.'], [/too many tries/, 'Too many wrong codes. Try again in an hour.'], [/family is full/, 'That family already has 20 people.'],
  [/too many places/, 'You\'ve reached 1,000 places. Delete one to add more.'], [/too many things/, 'You\'ve reached 10,000 things. Delete some to add more.'], [/not found/, 'Someone in your family just deleted that.'], [/no family/, 'You\'re no longer in this family.'], [/rate limit/i, 'Too many new people from here at once. Try again in a little while.'], [/same name/, 'That name is already taken.'], [/too many maps/, 'This room has 30 photos already. Delete one first.'], [/bad date/, 'That date doesn\'t look right.'], [/bad closet/, 'A closet can only go inside a room.'], [/bad (piece|room)/, 'That name can\'t be used. Try another one.'], [/owner only/, 'Only the person who runs the family can do that.']];
const friendly = (e) => { const m = e?.message || String(e); return (SAY.find(([r]) => r.test(m)) || [0, 'That didn\'t work. Please try again.'])[1]; };
async function rpc(fn, args) { const { data, error } = await sb.rpc('found_it_' + fn, args); if (error) throw error; return data; }
// Each device makes its own sign-in by itself, so nobody needs an email or a password.
async function signIn() {
  const { data } = await sb.auth.getSession(); if (data.session) return;
  const { error } = await sb.auth.signUp({ email: `d-${crypto.randomUUID()}@devices.found-it.app`, password: crypto.randomUUID() + crypto.randomUUID() });
  if (error) throw error;
}
async function load() {
  try {
    const { data } = await sb.auth.getSession();
    if (!data.session) { if (navigator.onLine === false && D) { offline = true; return; } set(null); return; }
    set(await rpc('all')); offline = false;
  } catch (e) { offline = true; if (!D) throw e; }
}
function set(d) { D = d; put('foundIt.data', d); }
let busy = false;
// Do something on the server, then get everything fresh. Buttons wait meanwhile.
async function act(fn, done) {
  if (busy) return false; busy = true; document.body.style.cursor = 'progress';
  try { await fn(); await load(); if (done) toast(done); return true; } catch (e) { console.warn(e); toast(friendly(e)); return false; } finally { busy = false; document.body.style.cursor = ''; }
}
let tt; function toast(t, ms = 3200) { // shown on top of an open pop-up too
  const el = $('toast'), up = 'popover' in el; if (up) { el.popover = 'manual'; try { el.hidePopover(); } catch (e) { /* */ } } el.textContent = t; el.hidden = false; if (up) try { el.showPopover(); } catch (e) { /* */ }
  clearTimeout(tt); tt = setTimeout(() => { if (up) try { el.hidePopover(); } catch (e) { /* */ } el.hidden = true; }, ms);
}

// ---- photos: made small here (no location data is kept), one per place ----
// At once: toBlob() waits for a quiet moment, and a busy page may not have one for many seconds
const toJpeg = (c, q) => { const t = atob(c.toDataURL('image/jpeg', q).split(',')[1]), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return new Blob([a], { type: 'image/jpeg' }); };
async function shrink(file, big = false) { // big: a map, where small things have to be seen
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('photo')); img.src = url; });
    const K = Math.min(1, (big ? 2600 : 1600) / Math.max(img.naturalWidth, img.naturalHeight)), one = document.createElement('canvas'); one.width = Math.round(img.naturalWidth * K); one.height = Math.round(img.naturalHeight * K); one.getContext('2d').drawImage(img, 0, 0, one.width, one.height); // opened once, copied from there
    const draw = (max, w, h) => { const c = document.createElement('canvas'); const k = Math.min(1, max / Math.max(w, h)); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(one, 0, 0, c.width, c.height); return c; };
    let blob; for (const [max, ql] of big ? [[2600, 0.82], [2600, 0.7], [2200, 0.65], [1800, 0.6], [1400, 0.5]] : [[1600, 0.78], [1600, 0.65], [1280, 0.6], [1024, 0.5]]) { const c = draw(max, img.naturalWidth, img.naturalHeight); blob = toJpeg(c, ql); if (blob && blob.size <= (big ? 950000 : 420000)) break; }
    let thumb = ''; for (const [max, ql] of [[200, 0.6], [160, 0.5], [110, 0.4]]) { thumb = draw(max, img.naturalWidth, img.naturalHeight).toDataURL('image/jpeg', ql); if (thumb.length <= 9000) break; }
    if (!blob || blob.size > 1400000) throw new Error('photo');
    return { blob, thumb };
  } finally { URL.revokeObjectURL(url); }
}
const mapPhotos = () => (D.family.rooms || []).flatMap((x) => (x.maps || []).map((m) => m.photo));
const bucket = () => sb.storage.from('found-it');
const pathOf = (n) => `${D.family.id}/${n}`;
async function sendPhoto(ph) {
  const r = await rpc('room');
  if (r !== 'ok') throw Object.assign(new Error('full'), { say: r === 'family' ? `Your family has used all ${D.photoLimit} photos. Delete or replace one first.` : 'Photo space is full for now. You can still save the place without a photo.' });
  const n = crypto.randomUUID() + '.jpg', { error } = await bucket().upload(pathOf(n), ph.blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error; await keep(n, ph.blob); return n;
}
async function sendPart(blob) { const n = crypto.randomUUID() + '.jpg', { error } = await bucket().upload(pathOf(n), blob, { contentType: 'image/jpeg', cacheControl: '3600' }); if (error) throw error; return n; } // for Claude to read, not kept on this device
async function dropPhotos(names) { names = names.filter(Boolean); if (!names.length) return; try { await bucket().remove(names.map(pathOf)); const c = await caches.open('found-it-photos'); for (const n of names) await c.delete('./photo/' + n); } catch (e) { /* tidy() gets it later */ } }
async function keep(n, blob) { try { (await caches.open('found-it-photos')).put('./photo/' + n, new Response(blob)); } catch (e) { /* */ } }
// A photo is downloaded once and then kept on this device.
async function fullPhoto(n) {
  try { const m = await caches.match('./photo/' + n); if (m) return URL.createObjectURL(await m.blob()); } catch (e) { /* */ }
  const { data, error } = await bucket().download(pathOf(n)); if (error) throw error; keep(n, data); return URL.createObjectURL(data);
}
// Now and then: delete stored photos that no place uses any more (say, a phone that lost its signal halfway).
async function tidy() {
  if (!D || offline || Date.now() - (get('foundIt.tidy') || 0) < 7 * 864e5) return; put('foundIt.tidy', Date.now());
  const { data } = await bucket().list(D.family.id, { limit: 1100 }); const used = new Set([...D.places.map((p) => p.photo), ...mapPhotos(), ...FL.shotFiles()]);
  const old = (data || []).filter((f) => !used.has(f.name) && Date.now() - new Date(f.created_at) > 864e5).map((f) => f.name); if (old.length) dropPhotos(old);
}
const chooseMany = (which) => new Promise((ok) => { const i = $(which); i.value = ''; i.onchange = () => ok([...i.files].slice(0, 20)); i.click(); });
function choose(which) { return new Promise((ok) => { const i = $(which); i.value = ''; i.onchange = () => ok(i.files[0] || null); i.click(); }); }

// ---- pages ----
const where = () => location.hash.slice(1);
const goTo = (h) => { if (where() === h) render(); else location.hash = h; };
addEventListener('hashchange', () => { if ($('dlg').open) $('dlg').close(); render(); scrollTo(0, 0); });
function hero(title, sub, back, extra = '') {
  return `${offline ? '<div class="off">No connection. You can look, but not change anything.</div>' : ''}<header class="hero"><div class="wrap"><div class="bar">${back ? `<button class="back" data-go="${back === '/' ? '' : back}" aria-label="Back">←</button>` : ''}<h1>${title}${sub ? `<small>${sub}</small>` : ''}</h1>${back || back === null ? '' : '<button class="link" data-go="family" style="color:inherit;background:rgba(255,255,255,.55)">Family</button>'}</div>${extra}</div></header>`;
}
function itemRow(i, showTag = true) { const p = place(i.place); return `<li><button class="item" data-item="${i.id}">${i.kind ? LB.cover(i) : pic(p)}<span class="t"><b>${esc(i.name)}</b>${i.info?.by ? `<span class="n">${esc(i.info.by)}</span>` : ''}${showTag ? tag(p) : ''}${lent(i)}${KP.badges(i)}${i.note ? `<span class="n">${esc(i.note)}</span>` : ''}</span></button></li>`; }
const within = (rm, spot) => { const s = spot.toLowerCase(), r0 = rm.toLowerCase(); return D.places.filter((p) => p.room.toLowerCase() === r0 && (p.spot.toLowerCase() === s || p.spot.toLowerCase().startsWith(s + ', '))).flatMap((p) => inside(p.id)); };
const some3 = (t) => (t.length < 4 ? t.join(', ') : `${t.slice(0, 3).join(', ')} and ${t.length - 3} more`);
const peek = (p) => { const t = inside(p.id).map((i) => i.name); return !t.length ? 'Empty' : t.length < 4 ? t.join(', ') : `${t.slice(0, 3).join(', ')} and ${t.length - 3} more`; };
function placeRow(p) { return `<li><button class="item" data-go="place-${p.id}">${pic(p)}<span class="t"><b>${esc(p.spot || p.room)}</b><span class="n">${esc(peek(p))}</span></span></button></li>`; }
function results() {
  if (!q.trim()) {
    if (!D.places.length) return `${roomsCard()}<div class="empty"><h2>Nothing saved yet</h2><p>Stand in front of a closet or shelf and say what's there. It gets sorted into a list for you.</p></div>`;
    const recent = [...D.items].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4), rooms = [...new Set(D.places.map((p) => p.room))];
    if (room && !rooms.includes(room)) room = '';
    const shown = D.places.filter((p) => !room || p.room === room);
    const out = D.items.filter((i) => i.lent).sort((x, y) => String(x.lentAt).localeCompare(String(y.lentAt)));
    return `${roomsCard()}${out.length ? `<h2 class="lab">Lent out</h2><ul class="list two">${out.map((i) => itemRow(i)).join('')}</ul>` : ''}${recent.length ? `<h2 class="lab">Just put away</h2><ul class="list two">${recent.map((i) => itemRow(i)).join('')}</ul>` : ''}
      <h2 class="lab">Places</h2>${rooms.length > 1 ? `<div class="chips" style="margin-bottom:12px"><button data-room="" aria-pressed="${!room}">All</button>${rooms.map((r) => `<button data-room="${esc(r)}" aria-pressed="${room === r}">${esc(r)}</button>`).join('')}</div>` : ''}
      ${(room ? [room] : rooms).map((r) => `${rooms.length > 1 && !room ? `<h3 class="lab" style="margin-top:14px">${esc(r)}</h3>` : ''}<ul class="list two">${shown.filter((p) => p.room === r).sort((x, y) => spotOrder(x.spot, y.spot)).map(placeRow).join('')}</ul>`).join('')}`;
  }
  const said = askFor(q); if (said.room || said.spot) { const ps = placesFor(said); if (ps.length) return ps.length > 1 ? `<ul class="list two">${ps.map(placeRow).join('')}</ul>` : `<ul class="list two">${ps.map(placeRow).join('')}</ul><ul class="list" style="margin-top:10px">${inside(ps[0].id).map((i) => itemRow(i, false)).join('')}</ul>`; }
  const hit = searchItems(D, said.thing || q);
  if (!hit.items.length && !hit.places.length) return `<div class="empty"><h2>No “${esc(q.trim())}” saved</h2><p>Try a shorter word, or save where it is now.</p><div class="row" style="justify-content:center"><button class="alt" data-new="${esc(q.trim())}" style="flex:0 1 auto">Add “${esc(q.trim())}”</button></div></div>`;
  return `${hit.loose > 1 ? `<p class="hint">No “${esc(q.trim())}” saved. These are spelled almost the same:</p>` : hit.also ? `<p class="hint">No “${esc(q.trim())}” saved. Here's ${esc(listed(hit.also.slice(0, 3)))}:</p>` : ''}${hit.items.length ? `<ul class="list">${hit.items.slice(0, 40).map((i) => itemRow(i)).join('')}</ul>` : ''}${hit.places.length ? `<h2 class="lab">Places</h2><ul class="list two">${hit.places.slice(0, 10).map(placeRow).join('')}</ul>` : ''}`;
}
function render() {
  const w = where(), app = $('app');
  if (!D) return start();
  if (w === 'setup' || (!(D.family.rooms || []).length && !/^(place-|family)/.test(w))) return setupPage();
  if (w.startsWith('room-')) { const x = curRoom(); if (x) return roomPage(x, w.includes('~') ? decodeURIComponent(w.split('~')[1]) : ''); }
  if (w === 'mark') { if (PM.marking()) return PM.markPage(); history.replaceState(null, '', '#rooms'); return roomsPage(); }
  if (w === 'books' || w === 'games') return LB.page(w.slice(0, -1)); LB.leavePage(); if (w === 'bring') return LB.bringPage();
  if (w.startsWith('fill-')) { const x = roomNamed(decodeURIComponent(w.slice(5))); if (x) return FL.page(x.name); }
  if (['shopping', 'dates', 'declutter'].includes(w)) return KP.page(w); if (w === 'check') return FL.checkPage(); if (w === 'connect') return FL.connectPage();
  if (w === 'arrange') return arrangePage(); if (w === 'shape') { if (B) return shapePage(); history.replaceState(null, '', '#rooms'); return roomsPage(); }
  if (w.startsWith('place-') && place(w.slice(6))) {
    const p = place(w.slice(6)), things = inside(p.id);
    app.innerHTML = hero(esc(p.spot || p.room), p.spot ? esc(p.room) : '', '/') + `<main class="wrap">
      ${p.photo ? `<button class="photo" data-photo="${p.id}"><img class="blur" src="${esc(p.thumb || '')}" alt="Photo of ${esc(label(p))}"><span>Tap to see the photo</span></button>` : `${drawPlace(p) ? `<button class="mapped" data-go="${esc(roomLink(p.room, p.spot))}">${drawPlace(p)}<span>See it in the room</span></button>` : ''}<div class="card" ${drawPlace(p) ? '' : 'style="margin-top:0"'}><p><b>No photo.</b> <span class="hint">A photo helps everybody find the right shelf.</span></p><div class="row"><button class="alt" data-shoot="${p.id}" data-from="cam">Take a photo</button><button class="alt" data-shoot="${p.id}" data-from="lib">Choose a photo</button></div></div>`}
      <div class="card"><form data-add="${p.id}"><label for="more" style="margin-top:0">Put something here</label><div style="display:flex;gap:8px"><input class="f" id="more" maxlength="80" placeholder="Ice skates" autocomplete="off" enterkeyhint="done"><button class="go" style="flex:none;min-height:54px;font-size:17px">Add</button></div></form><button class="alt" data-talk="${p.id}" style="width:100%;margin-top:10px">${ICON.mic} Say what's here</button></div>
      <div class="card">${things.length ? things.map((i) => `<div class="tight"><button class="t" data-item="${i.id}">${esc(i.name)}${i.note ? `<span>${esc(i.note)}</span>` : ''}${lent(i)}</button></div>`).join('') : '<p class="hint">Nothing is saved in this place yet.</p>'}</div>
      <div class="row"><button class="alt" data-moveall="${p.id}">Move this</button><button class="alt" data-go="labels-${p.id}">Print a label</button></div><div class="row"><button class="alt" data-edit="${p.id}">Rename or change photo</button><button class="alt warn" data-kill="${p.id}">Delete this place</button></div></main>`;
    return undefined;
  }
  if (w.startsWith('place-')) { toast('That place was deleted, or it belongs to another family.'); history.replaceState(null, '', location.pathname); }
  if (w === 'family') return family(); if (w === 'rooms') return roomsPage(); if (w === 'labels' || w.startsWith('labels-')) return labelsPage(w.slice(7));
  const had = document.activeElement?.id === 'q';
  app.innerHTML = hero('Found It', esc(D.family.name), '', `<div class="search">${ICON.find}<input id="q" type="search" placeholder="What are you looking for?" aria-label="What are you looking for?" autocomplete="off" autocorrect="off" enterkeyhint="search" value="${esc(q)}"><button id="clear" aria-label="Clear" ${q ? '' : 'hidden'}>✕</button><button id="ask" aria-label="Ask out loud" ${q ? 'hidden' : ''}>${ICON.mic}</button></div>`)
    + `<main class="wrap"><div id="told" role="status"></div><div id="res">${results()}</div></main><div class="fab"><div><button class="go" data-talk>${ICON.mic} Say a list</button><button class="alt" data-new="">Add one</button></div></div>`;
  if (answer) showAnswer();
  $('ask').onclick = askAloud; $('q').onfocus = () => endAsk?.();
  $('q').oninput = () => { q = $('q').value; answer = ''; $('told').innerHTML = ''; $('ask').hidden = !!q; $('clear').hidden = !q; $('res').innerHTML = results(); };
  $('clear').onclick = () => { q = ''; answer = ''; window.speechSynthesis?.cancel(); $('told').innerHTML = ''; $('ask').hidden = false; $('q').value = ''; $('clear').hidden = true; $('res').innerHTML = results(); $('q').focus(); };
  if (had) { $('q').focus(); }
  return undefined;
}
function family() {
  const f = D.family, n = D.places.filter((p) => p.photo).length + mapPhotos().length + FL.shotFiles().length, code = f.code.slice(0, 4) + '-' + f.code.slice(4);
  $('app').innerHTML = hero(esc(f.name), `${D.members.length === 1 ? 'Just you so far' : D.members.length + ' people'}`, '/') + `<main class="wrap">
    <div class="card" style="margin-top:0"><h2 style="font-size:21px">Invite someone</h2><p class="hint">Anyone with this code can see and change everything here, so only give it to people you live with.</p><div class="code">${code}</div><div class="row"><button class="go" data-invite>Send an invite</button><button class="alt" data-copy>Copy the link</button></div>
      <p class="hint" style="margin-top:12px">Write the code down somewhere safe. It's also how you get back in on a new phone.</p></div>
    <div class="card"><h2 style="font-size:21px">People</h2>${D.members.map((m) => `<div class="tight"><span class="t">${esc(m.name)}${m.me ? ' (you)' : ''}${m.owner ? '<span>Runs this family</span>' : ''}</span>${f.mine && !m.me ? `<button class="link warn" data-out="${m.id}" data-name="${esc(m.name)}">Take out</button>` : ''}</div>`).join('')}</div>
    <div class="card"><h2 style="font-size:21px">Claude</h2><p class="hint">${D.claude?.on && D.claude?.at ? 'Connected. It can read your photos and save what\'s where.' : 'Connect it once, and it can read your photos and make the lists for you.'}</p><div class="row"><button class="${D.claude?.at ? 'alt' : 'go'}" data-go="connect">${D.claude?.at ? 'See the connection' : 'Connect Claude'}</button></div></div>
    <div class="card"><h2 style="font-size:21px">Photos</h2><div class="meter"><i style="width:${Math.min(100, n / D.photoLimit * 100)}%"></i></div><p class="hint">${n} of ${D.photoLimit} used. Only your family can open them.</p></div>
    ${KP.copyCard()}
    <div class="row">${f.mine ? '<button class="alt" data-rename>Rename the family</button><button class="alt" data-recode>Get a new code</button>' : ''}<button class="alt warn" data-leave>Leave this family</button>${f.mine ? '<button class="alt warn" data-wipe>Delete everything</button>' : ''}</div></main>`;
}
// ---- ask out loud ----
let answer = '', endAsk = null;
const placesFor = ({ room: r, spot: s }) => { const one = matchPlace(D.places, r, s); if (one && s) return [one]; const has = (x, y) => x.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter(Boolean).every((w) => y.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').includes(w)); return D.places.filter((p) => (!r || has(r, p.room)) && (!s || has(s, p.spot))).sort((x, y) => spotOrder(x.spot, y.spot)); };
const plural = (n) => /[^s]s$/i.test(n.trim()) && !/^an? /i.test(n);
const spoken = (p) => `in ${the(p.room)}${p.spot ? ', ' + low(p.spot) : ''}`;
const listed = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
function reply(text) { // what to search for, and the answer in words
  const said = askFor(text);
  if (said.room || said.spot) {
    const ps = placesFor(said), name = [said.room, said.spot].filter(Boolean).join(', '); q = text;
    if (!ps.length) return `I don't have anything saved for ${low(name)}.`; const n = ps.reduce((k, p) => k + inside(p.id).length, 0);
    if (ps.length > 1) return `There ${n === 1 ? 'is 1 thing' : `are ${n} things`} in ${ps.length} spots there.`;
    const t = inside(ps[0].id).map((i) => low(i.name)); return t.length ? `Here's what's there: ${listed(t.length > 8 ? [...t.slice(0, 7), `${t.length - 7} more`] : t)}.` : 'Nothing is saved there yet.';
  }
  const hit = searchLoose(D, said.thing); q = hit.items.length ? hit.q : said.thing; if (!hit.items.length) return `I don't have ${said.thing ? `“${said.thing}”` : 'that'} saved.`;
  const one = (i) => { const p = place(i.place), s = plural(i.name); return i.lent ? `The ${low(i.name)} ${s ? 'are' : 'is'} lent to ${i.lent}. ${s ? 'They go' : 'It goes'} ${spoken(p)}.` : `The ${low(i.name)} ${s ? 'are' : 'is'} ${spoken(p)}.`; };
  const top = hit.items.slice(0, 2); return top.map(one).join(' ') + (hit.items.length > 2 ? ` There ${hit.items.length === 3 ? 'is 1 more' : `are ${hit.items.length - 2} more`} on the screen.` : '');
}
function sayIt(t) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t.replace(/[“”]/g, '')); u.lang = 'en-US'; speechSynthesis.speak(u); } catch (e) { /* the answer is on the screen too */ } }
function showAnswer() { $('told').innerHTML = `<div class="ans"><p>${esc(answer)}</p><button class="alt" id="again" aria-label="Hear it">🔊</button></div>`; $('again').onclick = () => sayIt(answer); }
function askAloud() {
  if (endAsk) { endAsk(); return; }
  if (!Heard) { $('q').focus(); toast('Tap the microphone on your keyboard, then ask.'); return; }
  const box = $('q'), b = $('ask'); let text = '', over = false, tries = 0, h = null;
  const reset = () => { over = true; clearTimeout(t); endAsk = null; b.classList.remove('on'); b.setAttribute('aria-label', 'Ask out loud'); box.placeholder = 'What are you looking for?'; };
  const done = (why) => {
    if (over) return; if (!text.trim() && micOK && ['aborted', 'stuck', 'audio-capture'].includes(why) && tries++ < 3) { setTimeout(() => { if (!over) go(); }, 300 * tries); return; }
    reset(); if (!text.trim()) { box.value = ''; if (why && !['no-speech', 'aborted', 'stuck'].includes(why) && !micOK) { box.focus(); toast(why === 'not-allowed' ? 'The microphone is turned off for this page. Use the one on your keyboard.' : 'Listening doesn\'t work here. Use the microphone on your keyboard.'); } else toast('I didn\'t hear anything. Tap the microphone and try again.'); return; }
    if (where()) return; answer = reply(text); render(); scrollTo(0, 0); sayIt(answer);
  };
  const go = () => { h = hear({ long: false, ready: () => { if (!over) box.placeholder = 'Listening…'; }, go: (x) => { if (over) return; text = x.replace(/,,/g, ','); box.value = text; }, end: done }); };
  const t = setTimeout(() => h.stop(), 9000); endAsk = () => h.stop();
  b.classList.add('on'); b.setAttribute('aria-label', 'Stop listening'); box.value = ''; box.placeholder = 'One second…'; go();
}

// ---- rooms to go through ----
const roomList = () => { const m = new Map(); for (const x of D.family.rooms || []) m.set(x.name.toLowerCase(), { ...x, furn: [...(x.furn || []), ...mapFurniture(x)], listed: true }); for (const p of D.places) if (!m.has(p.room.toLowerCase())) m.set(p.room.toLowerCase(), { name: p.room, done: false, furn: [] }); return [...m.values()].map((x) => { const ps = D.places.filter((p) => p.room.toLowerCase() === x.name.toLowerCase()); return { ...x, in: x.in && m.has(x.in.toLowerCase()) ? x.in : '', spots: ps.length, n: ps.reduce((k, p) => k + inside(p.id).length, 0) }; }); };
const roomNamed = (n) => roomList().find((x) => x.name.toLowerCase() === String(n || '').toLowerCase());
const roomLink = (n, spot = '') => 'room-' + encodeURIComponent(n) + (spot ? '~' + encodeURIComponent(spot) : '');
const curRoom = () => roomNamed(decodeURIComponent(where().slice(5).split('~')[0]));
const floorsNow = () => D.family.floors || [];
const byName = (x, y) => x.name.localeCompare(y.name, undefined, { numeric: true });
const closetsOf = (x) => roomList().filter((y) => y.in && y.in.toLowerCase() === x.name.toLowerCase()).sort(byName);
// Floor by floor from the top, each room followed by its closets
function houseList() { const all = roomList(), fl = floorsNow(), at = (x) => { const i = fl.indexOf(x.floor); return i < 0 ? 99 : i; }; return all.filter((x) => !x.in).sort((x, y) => at(x) - at(y) || byName(x, y)).flatMap((x) => [x, ...all.filter((y) => y.in && y.in.toLowerCase() === x.name.toLowerCase()).sort(byName)]); }
const atSpot = (rm, spot) => D.places.find((p) => p.room.toLowerCase() === rm.toLowerCase() && p.spot.toLowerCase() === spot.toLowerCase());

// ---- drawing the furniture ---- from the front, with a button for every shelf, drawer and bin
function drawPiece(f, o = {}) {
  if (f.lay?.length) return drawShaped(f, o);
  // o: rm (whose shelves), tap ('at' or 'ws'), hit (a spot to point at), mini
  const ns = parts(f), { main, more } = rows(f), n1 = ns.length - more.length;
  const cell = (i) => {
    const name = ns[i], spot = spotOf(f.name, name), p = o.rm && atSpot(o.rm, spot), things = p ? inside(p.id) : [], kind = i < n1 ? f.kind : f.kind2, cls = `pt k-${kind}${things.length ? ' has' : ''}${o.hit && o.hit.toLowerCase() === spot.toLowerCase() ? ' hit' : ''}`;
    if (o.mini) return `<i class="${cls}"></i>`; const short = /\d+$/.exec(name)?.[0] || name.split(' ')[0], text = `<b>${esc(short)}</b><span>${things.length ? esc(peek(p)) : ''}</span>`;
    return o.tap ? `<button type="button" class="${cls}" data-${o.tap}="${esc(o.tap === 'ws' ? name : spot)}" aria-label="${esc(name)}${things.length ? ', ' + many(things.length, 'thing') : ', empty'}" ${o.tap === 'ws' ? `aria-pressed="${name === o.on}"` : ''}>${text}</button>` : `<span class="${cls}">${text}</span>`;
  };
  const row = (r) => `<div class="rw">${r.map(cell).join('')}</div>`, whole = o.rm && atSpot(o.rm, f.name), w = whole ? inside(whole.id) : [], hit = o.hit && o.hit.toLowerCase() === f.name.toLowerCase();
  const plain = o.mini ? `<i class="pt k-none${w.length ? ' has' : ''}"></i>` : o.tap === 'at' ? `<button type="button" class="pt k-none${w.length ? ' has' : ''}${hit ? ' hit' : ''}" data-at="${esc(f.name)}"><b>${ns.length ? 'Anywhere in it' : ''}</b><span>${w.length ? esc(peek(whole)) : ns.length ? '' : 'Tap to add'}</span></button>` : `<span class="pt k-none${hit ? ' hit' : ''}"><b></b><span>${w.length ? esc(peek(whole)) : ''}</span></span>`;
  return `<div class="fx${o.mini ? ' mini' : ''}${Math.max(...main.map((x) => x.length), 1) > 1 ? ' wide' : ''}">${main.map(row).join('')}${more.map(row).join('')}${!ns.length || (w.length && !o.mini) ? plain : ''}</div>`;
}
const minOf = (s) => (s.k === 'rod' ? 84 : s.k === 'cabinet' ? 130 : (s.x ? 1 : s.n) * 46); // how low a section can be and still be read and tapped
const inRow = (x) => cap(x.replace(/^\w+ (\d+) spot (\d+)$/, '$1, $2').replace(/^\w+ (\d+) (left|middle|right)$/, '$1 $2').replace(/^(Top|Middle|Bottom) \w+ (left|middle|right)$/, '$1 $2').replace(/^(Left|Middle|Right) \w+$/, '$1')); // "Shelf 2 left" is "2 left" on the picture
function drawShaped(f, o) {
  const cs = cellsOf(f.lay), whole = o.rm && atSpot(o.rm, f.name), loose = whole ? inside(whole.id) : [];
  const cell = (c) => {
    const spot = spotOf(f.name, c.name), cab = c.k === 'cabinet', p = o.rm && atSpot(o.rm, spot), things = cab && o.rm ? within(o.rm, spot) : p ? inside(p.id) : [], cls = `pt k-${c.k}${things.length ? ' has' : ''}${o.hit && (o.hit.toLowerCase() === spot.toLowerCase() || (cab && o.hit.toLowerCase().startsWith(spot.toLowerCase() + ','))) ? ' hit' : ''}`; if (o.mini) return `<i class="${cls}"></i>`;
    const short = c.k === 'rod' ? 'Hanging' : f.lay[c.c].s[c.s].x && !['bin', 'cabinet'].includes(c.k) && f.lay[c.c].s[c.s].n > 1 ? inRow(c.name) : c.name.replace(/^(Left|Middle|Right|Column \d) /, '').replace(/^\w+ (\d+)$/, '$1').replace(/^(Top|Middle|Bottom) .*/, '$1'), text = `<b>${esc(cap(short))}</b><span>${things.length ? esc(some3(things.map((x) => x.name))) : ''}</span>`;
    return o.tap ? `<button type="button" class="${cls}" data-${o.tap}="${esc(o.tap === 'ws' ? c.name : spot)}" aria-label="${esc(c.name)}${things.length ? ', ' + many(things.length, 'thing') : ', empty'}" ${o.tap === 'ws' ? `aria-pressed="${c.name === o.on || (cab && String(o.on || '').startsWith(c.name + ','))}"` : ''}>${text}</button>` : `<span class="${cls}">${text}</span>`;
  };
  const tall = Math.max(230, ...f.lay.map((c) => c.s.reduce((n, s) => n + minOf(s) + 4, 0))), wide = f.lay.reduce((n, c) => n + c.w, 0), least = Math.min(...f.lay.map((c) => c.w)), px = Math.min(460, Math.max(f.lay.length * 130, 112 * wide / least, ...f.lay.map((c) => Math.max(...c.s.map((s) => (s.x ? s.n * (s.k === 'cabinet' ? 0.85 : 1) : 1))) * 104 * wide / c.w)));
  const body = `<div class="sh" style="${o.mini ? '' : `height:${tall}px;width:${f.lay.some((c) => c.s.some((s) => s.k === 'cabinet' && s.n > 4)) ? `${Math.round(Math.max(px, ...f.lay.flatMap((c) => c.s.map((s) => (s.k === 'cabinet' ? s.n * 78 : 0)))))}px` : `min(${Math.round(px)}px,calc(100vw - 88px))`}`}">${f.lay.map((c, ci) => `<div class="co" style="flex:${c.w} 1 0">${c.s.map((s, si) => `<div class="se${s.x ? ' x' : ''}" style="flex:${s.h} 1 0;${o.mini ? '' : `min-height:${minOf(s)}px`}">${cs.filter((y) => y.c === ci && y.s === si).map(cell).join('')}</div>`).join('')}</div>`).join('')}</div>`;
  return `<div class="fx shaped${o.mini ? ' mini' : ''}">${body}${loose.length && !o.mini && o.tap === 'at' ? `<button type="button" class="pt k-none has${o.hit && o.hit.toLowerCase() === f.name.toLowerCase() ? ' hit' : ''}" data-at="${esc(f.name)}"><b>Anywhere in it</b><span>${esc(peek(whole))}</span></button>` : ''}</div>`;
}
// Where a saved place is, as a little picture; '' when its furniture isn't set up
function drawPlace(p) { const seen = PM.whereView(roomNamed(p.room), p.spot); if (seen) return seen; const f = roomNamed(p.room)?.furn.find((x) => splitSpot([x], p.spot).piece); return f ? `<div class="shows"><div>${drawPiece(f, { rm: p.room, hit: p.spot })}<p>${esc(f.name)}</p></div></div>` : ''; }
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function roomsCard() {
  const extra = FL.checkCard();
  const rs = roomList(), done = rs.filter((x) => x.done).length;
  const nb = LB.shelfOf('book').length, ng = LB.shelfOf('game').length; return `<button class="card prog" data-go="rooms" style="margin-top:0"><b>🏠 Your house</b><span class="hint">${done === rs.length ? 'Every room is done!' : `${done} of ${many(rs.length, 'room')} done`}</span><span class="meter"><i style="width:${done / rs.length * 100}%"></i></span></button><div class="trio"><button class="alt" data-go="books">📚 Books${nb ? ` <i>${nb}</i>` : ''}</button><button class="alt" data-go="games">🎲 Games${ng ? ` <i>${ng}</i>` : ''}</button><button class="alt" data-go="bring">📋 Bring in a list</button></div>${KP.homeCard()}${extra}`;
}
// The house from the outside with its front taken off: floors from the top down, each room with its furniture in it
const ROOF = '<svg class="roof" viewBox="0 0 400 74" preserveAspectRatio="none" aria-hidden="true"><path d="M2 73 200 4l198 69z" fill="#c8553d" stroke="#1b2733" stroke-width="4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
function roomsPage() {
  const all = houseList(), tops = all.filter((x) => !x.in), done = all.filter((x) => x.done).length, fl = [...floorsNow(), ...(tops.some((x) => !floorsNow().includes(x.floor)) ? [''] : [])];
  const mini = (x) => (x.furn.length ? x.furn.slice(0, 5).map((f) => drawPiece(f, { rm: x.name, mini: 1 })).join('') : '<em>Empty</em>');
  const tile = (x) => { const cs = all.filter((y) => y.in && y.in.toLowerCase() === x.name.toLowerCase()); return `<div class="tile${x.done ? ' did' : ''}"><button data-go="${esc(roomLink(x.name))}"><b>${esc(x.name)}${x.done ? ' ✓' : ''}</b><span class="minis">${mini(x)}</span><small>${x.n ? many(x.n, 'thing') : 'Nothing saved yet'}</small></button>${cs.map((c) => `<button class="clos" data-go="${esc(roomLink(c.name))}"><i class="door"></i><span><b>${esc(shortName(c))}${c.done ? ' ✓' : ''}</b><small>${c.n ? many(c.n, 'thing') : 'Empty'}</small></span></button>`).join('')}</div>`; };
  $('app').innerHTML = hero('Your house', `${done} of ${all.length} rooms done`, '/') + `<main class="wrap">
    ${floorsNow().length ? '' : `<div class="card" style="margin:0 0 14px"><p><b>Put your rooms on floors</b></p><p class="hint" style="margin-top:4px">Say which floor each room is on and which closets are inside which room.</p><div class="row"><button class="go" data-go="arrange">Do it now</button></div></div>`}
    <div class="house">${ROOF}${fl.map((n) => { const rs = tops.filter((x) => (n ? x.floor === n : !floorsNow().includes(x.floor))); return `<section class="floor">${n || floorsNow().length ? `<h2>${esc(n || 'No floor yet')}</h2>` : ''}<div class="tiles">${rs.map(tile).join('') || '<p class="hint">No rooms here yet.</p>'}</div></section>`; }).join('')}</div>
    <p class="hint" style="margin-top:10px">Tap a room to go in. Colored shelves have something on them.</p>
    <div class="row"><button class="alt" data-go="setup">+ Add rooms</button><button class="alt" data-go="arrange">Floors and closets</button>${D.places.length ? '<button class="alt" data-go="labels">Print labels</button>' : ''}</div></main>`;
}
// Which floor each room is on, and which closets are in which rooms
const FLOORS = ['Attic', 'Third floor', 'Upstairs', 'Main floor', 'Lower level', 'Basement'];
let A = null;
function arrangePage() {
  const all = houseList(); A ||= { floors: [...floorsNow()], rooms: Object.fromEntries(all.map((x) => [x.name, { floor: x.floor || '', in: x.in || (floorsNow().length ? '' : guessIn(x, all)) }])) }; if (!A.floors.length) A.floors = ['Main floor'];
  const opts = (list, on) => list.map(([v, t]) => `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(t)}</option>`).join(''), order = [...new Set([...FLOORS, ...A.floors])];
  $('app').innerHTML = hero('Floors and closets', '', 'rooms') + `<main class="wrap"><div class="card" style="margin-top:0"><b>Which floors do you have?</b><div class="chips" style="margin-top:10px">${order.map((f) => `<button data-fl="${esc(f)}" aria-pressed="${A.floors.includes(f)}">${esc(f)}</button>`).join('')}</div></div>
    ${all.map((x) => { const v = A.rooms[x.name] ||= { floor: x.floor || '', in: x.in || '' }, hasKids = Object.entries(A.rooms).some(([, y]) => y.in === x.name); return `<div class="card arr"><b>${esc(x.name)}</b><div>${v.in ? '' : `<select class="f" data-af="${esc(x.name)}" aria-label="Floor for ${esc(x.name)}">${opts(A.floors.map((f) => [f, f]), A.floors.includes(v.floor) ? v.floor : A.floors.includes('Main floor') ? 'Main floor' : A.floors[0])}</select>`}${hasKids ? '' : `<select class="f" data-ai="${esc(x.name)}" aria-label="Is ${esc(x.name)} inside a room?">${opts([['', 'Its own room'], ...all.filter((y) => y.name !== x.name && !A.rooms[y.name]?.in).map((y) => [y.name, 'Inside ' + y.name])], v.in)}</select>`}</div></div>`; }).join('')}</main>
    <div class="fab"><div><button class="go" data-savearr>Save</button></div></div>`;
  $('app').querySelectorAll('select').forEach((s) => { s.onchange = () => { if (s.dataset.af) A.rooms[s.dataset.af].floor = s.value; else { A.rooms[s.dataset.ai].in = s.value; const y = scrollY; arrangePage(); scrollTo(0, y); } }; });
}
const guessIn = (x, all) => (/closet/i.test(x.name) ? all.find((y) => y !== x && !/closet/i.test(y.name) && x.name.toLowerCase().startsWith(y.name.toLowerCase() + ' '))?.name || '' : '');
async function saveArrange() {
  const def = A.floors.includes('Main floor') ? 'Main floor' : A.floors[0], list = Object.entries(A.rooms).filter(([n]) => roomNamed(n)).map(([name, v]) => ({ name, floor: A.floors.includes(v.floor) ? v.floor : def, in: v.in }));
  const free = list.filter((x) => !x.in), kids = list.filter((x) => x.in); // rooms first, so every closet finds its room
  if (await act(() => rpc('house', { p_do: 'build', p_room: '', p_arg: { floors: [...new Set([...FLOORS, ...A.floors])].filter((f) => A.floors.includes(f)), rooms: [...free, ...kids] } }), 'Saved')) { A = null; goTo('rooms'); }
}
// One room, as you'd see it from its doorway: each wall with its furniture, things up high above things on the floor
const WALLS = [['left', 'Left wall'], ['back', 'Straight ahead'], ['right', 'Right wall'], ['front', 'Wall with the door'], ['middle', 'Middle of the room'], ['', 'Not on a wall yet']];
function roomPage(x, hit = '') {
  const ps = D.places.filter((p) => p.room.toLowerCase() === x.name.toLowerCase()).sort((m, n) => spotOrder(m.spot, n.spot)), cs = x.in ? [] : closetsOf(x), known = (p) => x.furn.some((f) => { const s = splitSpot([f], p.spot); return s.piece && (s.part || !s.other); }), rest = ps.filter((p) => !known(p));
  // drawn furniture; a piece whose every shelf is on a photo isn't drawn a second time
  const marked = new Set(marksOf(x).map((k) => k.s.toLowerCase())), drawn = x.furn.filter((f) => !f.map && !marked.has(f.name.toLowerCase()) && !(parts(f).length ? parts(f).filter((n) => !n.includes(', ')).every((n) => marked.has(spotOf(f.name, n).toLowerCase())) : false));
  const one = (f) => `<div class="stand">${drawPiece(f, { rm: x.name, tap: 'at', hit })}<button class="nm" data-piece="${esc(f.name)}">${esc(f.name)} <i>✎</i></button></div>`;
  const wall = ([k, n]) => { const fs = drawn.filter((f) => (f.wall || '') === k); if (!fs.length) return ''; const up = fs.filter((f) => f.up), down = fs.filter((f) => !f.up); return `<h2 class="lab">${drawn.some((f) => f.wall) || k ? n : 'Furniture'}</h2><div class="wall">${up.length ? `<div class="line high">${up.map(one).join('')}</div>` : ''}${down.length ? `<div class="line">${down.map(one).join('')}</div>` : ''}</div>`; }, maps = x.maps || [];
  $('app').innerHTML = hero(esc(x.in ? shortName(x) : x.name), [x.in, x.floor].filter(Boolean).map(esc).join(', '), x.in ? esc(roomLink(x.in)) : 'rooms') + `<main class="wrap"><button class="go" data-talkroom="${esc(x.name)}" style="width:100%">${ICON.mic} Say what's in here</button>
    ${FL.roomCard(x)}${maps.length ? '<p class="hint" style="margin-top:12px">Tap a shelf or cabinet to see or add what\'s in it.</p>' + PM.mapCards(x, hit) : ''}
    <div class="card snap"><b>${maps.length ? 'Mark another photo yourself' : 'Or mark a photo yourself'}</b><p class="hint">${maps.length ? 'Add as many photos as you need: up high, down low, each wall.' : 'The photo becomes your map. Each shelf, cabinet and bin gets marked right where it is, and you tap the real one. Only your family can see it.'}</p><div class="row"><button class="alt" data-map="cam">Take a photo</button><button class="alt" data-map="lib">Choose a photo</button></div></div>
    ${drawn.length ? WALLS.map(wall).join('') : ''}
    <details class="noph"><summary>Without a photo</summary><div class="row" style="margin-top:4px"><button class="alt" data-newpiece>+ Add furniture or bins</button><button class="alt" data-saypieces>${ICON.mic} Say the furniture</button></div>
    <div class="row"><button class="alt" data-shape>${drawn.length > 1 ? 'Put pieces together, or build an armoire' : 'Build an armoire or closet system'}</button></div><div class="row"><button class="alt" data-snap="lib">Make a drawing from a photo</button></div><p class="hint" style="margin-top:8px">For a drawing, the photo is read on this device and isn't kept.</p></details>
    ${cs.length || !x.in ? `<h2 class="lab">Closets</h2><div class="closets">${cs.map((c) => `<button class="clos" data-go="${esc(roomLink(c.name))}"><i class="door"></i><span><b>${esc(shortName(c))}</b><small>${c.n ? many(c.n, 'thing') : 'Empty'}</small></span></button>`).join('')}<button class="clos add" data-newcloset="${esc(x.name)}"><span><b>+ Add a closet</b></span></button></div>` : ''}
    ${rest.length ? `<h2 class="lab">${x.furn.length ? 'Somewhere else in here' : 'Places'}</h2><ul class="list two">${rest.map(placeRow).join('')}</ul>` : ''}
    <div class="row" style="margin-top:22px"><button class="alt" data-renameroom="${esc(x.name)}">Rename</button><button class="alt" data-mark="${esc(x.name)}" data-to="${x.done ? 'todo' : 'done'}">${x.done ? 'Not done after all' : 'Mark done'}</button>${ps.length || cs.length ? '' : `<button class="alt warn" data-mark="${esc(x.name)}" data-to="gone">Remove</button>`}</div></main>`;
  if (hit) $('app').querySelector('.hit')?.scrollIntoView({ block: 'center', inline: 'center' });
}
// What's on one shelf, without leaving the picture
// A cabinet that opens, drawn or on a photo: { base (its spot), title, sub, in (shelves inside), set }
function boxOf(rm, spot) {
  const x = roomNamed(rm), k = markAt(x, spot); if (k && (k.k === 'cabinet' || k.in)) return { base: k.s, title: k.s.split(', ').pop(), sub: k.s.split(', ').slice(0, -1).join(', '), in: k.in || 0, set: async (n) => { const was = shelvesIn(k), now = shelvesIn({ in: n }); return act(() => rpc('map', { p_do: 'inside', p_room: rm, p_arg: { s: k.s, in: n, moves: was.map((y, i) => [`${k.s}, ${low(y)}`, now[i] ? `${k.s}, ${low(now[i])}` : k.s]) } }), ''); } };
  const f = x?.furn.find((y) => splitSpot([y], spot).part), c = f && cabinetOf(f, splitSpot([f], spot).part); if (!c) return null; const base = spotOf(f.name, c.name);
  return { base, title: c.name, sub: f.name, in: c.in || 0, set: (n) => { const lay = f.lay.map((y, ci) => ({ ...y, s: y.s.map((z, si) => (z.k === 'cabinet' ? { ...z, i: Array.from({ length: z.n }, (_, i) => (ci === c.c && si === c.s && i === c.i ? n : z.i?.[i] || 0)) } : z)) })), was = shelvesIn(c), now = shelvesIn({ in: n }); return act(() => rpc('house', { p_do: 'shape', p_room: rm, p_arg: { old: f.name, name: f.name, wall: f.wall || '', up: !!f.up, drop: [], lay, moves: was.map((z, i) => [`${base}, ${low(z)}`, now[i] ? `${base}, ${low(now[i])}` : base]) } }), ''); } };
}
async function setShelves(rm, spot, by) { const b = boxOf(rm, spot); if (!b) return; const n = Math.max(0, Math.min(8, b.in + by)); if (n !== b.in && await b.set(n)) { render(); shelfSheet(rm, b.base, false); } } // things keep their shelf, counting from the top
const thing = (i) => `<div class="tight">${i.kind ? LB.cover(i, 'tiny') : ''}<button class="t" data-i="${i.id}">${esc(i.name)}${i.info?.by || i.note ? `<span>${esc([i.info?.by, i.note].filter(Boolean).join('. '))}</span>` : ''}${lent(i)}</button></div>`;
// Furniture that was set up before, now marked on a photo too: the mark opens it, with its own shelves
const pieceAt = (rm, spot) => { const x = roomNamed(rm); return x?.furn.find((f) => !f.map && f.name.toLowerCase() === spot.toLowerCase()) || null; };
function pieceSheet(rm, f) {
  const p = atSpot(rm, f.name), loose = p ? inside(p.id) : [], d = dlg(`<h2>${esc(f.name)}</h2><p class="hint">${esc(roomText(rm))}. Tap a shelf.</p><div class="shows">${drawPiece(f, { rm, tap: 'open' })}</div>${loose.length ? `<p class="hint" style="margin-top:12px">Somewhere in it</p>${loose.map(thing).join('')}` : ''}
    <div class="row"><button class="alt" data-say>${ICON.mic} Say what's here</button><button class="alt" data-chg>Change its shelves</button></div><div class="row"><button class="alt" data-x>Close</button></div>`);
  d.onclose = null; d.onclick = (e) => { const c = e.target.closest('button')?.dataset; if (!c) return; if (c.open) shelfSheet(rm, c.open); else if (c.i) itemForm(D.items.find((i) => i.id === c.i)); else if ('x' in c) shut(); else if ('say' in c) talk(p?.id || null, rm, f.name); else if ('chg' in c) { shut(); changePiece(rm, f.name); } };
}
function shelfSheet(rm, spot, swing = true) {
  const own = pieceAt(rm, spot); if (own && parts(own).length) { pieceSheet(rm, own); return; }
  const box = boxOf(rm, spot), whole = box && box.base.toLowerCase() === spot.toLowerCase(); if (whole && box.in) { cabinetSheet(rm, spot, swing); return; }
  const mk = markAt(roomNamed(rm), spot), up = mk?.rest && pieceAt(rm, mk.s), back = box?.in ? box : up; // from a cabinet on a photo, or from its own shelf
  const show = () => {
    const p = atSpot(rm, spot), things = p ? inside(p.id) : [], s = splitSpot(roomNamed(rm)?.furn, spot), loose = things.filter((i) => !i.kind), d = dlg(`<h2>${esc(s.part || s.piece || spot)}</h2><p class="hint">${esc([s.part ? s.piece : '', roomText(rm)].filter(Boolean).join(', '))}</p>
      <div style="margin-top:10px">${things.map(thing).join('') || (p ? '<p class="hint">Empty.</p>' : '<p class="hint">Nothing here yet. <button class="link" type="button" data-none>It\'s empty</button></p>')}</div>
      <form style="display:flex;gap:8px;margin-top:12px"><input class="f" id="put" maxlength="80" placeholder="Add something" aria-label="Add something" autocomplete="off" enterkeyhint="done"><button class="go" style="flex:none;min-height:54px;font-size:17px">Add</button></form>
      ${whole ? `<div class="cl" style="margin-top:12px"><span>Shelves inside it</span>${stepper('in', 0)}</div>` : ''}
      <div class="row"><button class="alt" data-say>${ICON.mic} Say what's here</button><button class="alt" data-titles>Titles from a photo</button></div>
      ${loose.length ? `<div class="chips" style="margin-top:12px;align-items:center"><span class="hint">These are all:</span><button data-allk="book">Books</button><button data-allk="game">Games</button></div>` : ''}
      <div class="row">${p ? '<button class="alt" data-more>Photo, label, move</button>' : ''}<button class="alt" data-x>${back ? 'Back to the cabinet' : 'Close'}</button></div>`);
    d.onclose = null;
    d.onclick = (e) => { const c = e.target.closest('button')?.dataset; if (!c) return; if (c.i) itemForm(D.items.find((i) => i.id === c.i)); else if ('x' in c) { if (box?.in) cabinetSheet(rm, box.base, false); else if (back) pieceSheet(rm, back); else shut(); } else if ('none' in c) act(() => placeAt(rm, spot), 'Marked empty').then((ok) => { if (ok) { render(); show(); } }); else if ('titles' in c) titleStart(rm, spot); else if (c.inc === 'in') setShelves(rm, spot, 1); else if ('more' in c) { shut(); goTo('place-' + p.id); } else if ('say' in c) talk(p?.id || null, rm, spot);
      else if (c.allk) act(() => rpc('kind', { p_ids: loose.map((i) => i.id), p_kind: c.allk }), c.allk === 'book' ? 'They\'re in your books now' : 'They\'re in your games now').then((ok) => { if (ok) { render(); show(); } }); };
    d.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const v = $('put').value.trim(); if (!v) return; if (await act(async () => { const id = await placeAt(rm, spot); await rpc('add', { p_place: id, p_names: [v] }); put('foundIt.last', id); }, 'Saved')) { render(); show(); $('put').focus(); } };
  };
  show();
}
function titleStart(rm, spot) {
  const d = dlg(`<h2>Titles from a photo</h2><p class="hint" style="margin-top:4px">One shelf at a time, straight on, close and bright.</p><label>What's on this shelf?</label><div class="big3"><button class="alt" data-k="book"><b>📚 Books</b><span>Each one is checked at Open Library, for its author and cover</span></button><button class="alt" data-k="game"><b>🎲 Board games</b><span>Checked against a list of games</span></button><button class="alt" data-k=""><b>Something else, or a mix</b></button></div><p class="hint" style="margin-top:12px">The photo is read on this device. A full or dark shelf is hard for it: for those, use “Bring in a list” on the home page.</p><div class="row"><button class="alt" data-x>Back</button></div>`);
  d.onclose = null; d.onclick = async (e) => { const c = e.target.closest('button')?.dataset; if (!c) return; if ('x' in c) shelfSheet(rm, spot, false); else if (c.k != null) { const f = await choose('lib'); if (f) titleSheet(rm, spot, f, c.k); } };
}

// Book and game titles read from a photo of this shelf: look them over, then save them all at once
async function titleSheet(rm, spot, f, kind = '') {
  const s = splitSpot(roomNamed(rm)?.furn, spot), name = [s.part || s.piece || spot, s.part ? s.piece : ''].filter(Boolean).join(', '); let off = false, url = '';
  const d = dlg(`<h2>Reading the titles</h2><p class="hint">${esc(name)}</p><div class="looking" style="margin-top:12px"><img id="tp" alt=""><i></i></div><p class="hint" id="ts" style="margin-top:10px;text-align:center">One moment…</p><div class="row"><button class="alt" data-x>Cancel</button></div>`);
  d.onclose = () => { off = true; closeReader(); if (url) URL.revokeObjectURL(url); d.onclose = null; }; d.onclick = (e) => { if (e.target.closest('[data-x]')) shut(); };
  let got;
  try {
    url = URL.createObjectURL(f); const img = $('tp'); await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('photo')); img.src = url; }); const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    got = await readTitles(c, (x) => { if (!off && $('ts')) $('ts').textContent = x.reading ? 'Reading…' : `Getting the reader ready, just this once (${x.mb.toFixed(0)} of 6 MB)`; });
  } catch (e) { if (off) return; console.warn('titles', e.message); d.onclose = null; closeReader(); shelfSheet(rm, spot, false); toast(e.message === 'photo' ? 'That photo couldn\'t be opened. Try another one.' : navigator.onLine === false ? 'The reader needs a connection the first time.' : 'The titles couldn\'t be read this time. Try again, or say them.'); return; }
  if (off) return; closeReader(); let l = []; try { l = await LB.sortTitles(got, { kind, off: () => off, step: (n, all) => { if (!off && $('ts')) $('ts').textContent = `Checking ${n} of ${all} at Open Library…`; } }); } catch (e) { console.warn(e); l = got.map((x) => ({ ...x, name: x.text, kind, tick: x.main })); }
  if (off) return; d.onclose = null; URL.revokeObjectURL(url);
  const here = new Set((atSpot(rm, spot) ? inside(atSpot(rm, spot).id) : []).map((i) => i.name.toLowerCase())), row = (x) => { const old = here.has(x.name.toLowerCase()); return `<div class="tt" data-n="${l.indexOf(x)}"><input type="checkbox" ${x.tick && !old ? 'checked' : ''} aria-label="Save ${esc(x.name)}">${x.info ? LB.cover(x, 'tiny') : ''}<input class="f" value="${esc(x.name)}" maxlength="80" aria-label="Title" autocomplete="off">${old ? '<small>already here</small>' : x.info?.by ? `<small>${esc(x.info.by)}</small>` : ''}</div>`; };
  const good = l.filter((x) => x.tick), poor = l.filter((x) => !x.tick);
  dlg(l.length ? `<form><h2>${good.length ? `Found ${many(good.length, 'title')}` : 'No sure titles here'}</h2><p class="hint">${esc(name)}. Look them over before you save.</p><div style="margin-top:10px">${good.map(row).join('')}</div>${poor.length ? `<details ${good.length ? '' : 'open'}><summary>Not sure about these (${poor.length})</summary><p class="hint">Fix the name and tick it to keep it.</p>${poor.map(row).join('')}</details>` : ''}<div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go" id="tsave"></button></div></form>`
    : `<h2>No titles found</h2><p class="hint" style="margin-top:6px">Try again closer up, straight on, with more light. One shelf at a time works best.</p><div class="row"><button class="alt" data-x>Back</button><button class="go" data-again>Another photo</button></div>`);
  const picked = () => [...d.querySelectorAll('.tt')].filter((x) => x.querySelector('[type=checkbox]').checked).map((x) => { const o = l[x.dataset.n], n = x.querySelector('.f').value.trim(), same = n === o.name; return { name: n, kind: (same && o.kind) || kind, ...(same && o.info ? { info: { ...o.info, seen: true } } : {}) }; }).filter((x) => x.name), count1 = () => { const n = picked().length, b = $('tsave'); if (b) { b.textContent = n ? `Save ${n}` : 'Save'; b.disabled = !n; } }; count1();
  d.oninput = (e) => { if (e.target.matches('.f')) { const c = e.target.closest('.tt').querySelector('[type=checkbox]'); if (!c.checked) c.checked = true; } count1(); }; d.onclick = (e) => { if (e.target.closest('[data-x]')) { d.oninput = null; shelfSheet(rm, spot, false); } else if (e.target.closest('[data-again]')) choose('lib').then((x) => { if (x) titleSheet(rm, spot, x, kind); }); };
  const fm = d.querySelector('form'); if (fm) fm.onsubmit = async (e) => { e.preventDefault(); const list = picked(); if (!list.length) return; $('tsave').disabled = true; if (await act(async () => { const id = await placeAt(rm, spot); for (let i = 0; i < list.length; i += 100) await rpc('add_more', { p_place: id, p_items: list.slice(i, i + 100) }); put('foundIt.last', id); }, `Saved ${list.length}`)) { d.oninput = null; render(); shelfSheet(rm, spot, false); } else $('tsave').disabled = false; };
}
// A cabinet with its door open: the shelves inside, each a button
function cabinetSheet(rm, base, swing) {
  const c = boxOf(rm, base); if (!c) { shut(); return; } const whole = atSpot(rm, base), loose = whole ? inside(whole.id) : [];
  const d = dlg(`<h2>${esc(c.title)}</h2><p class="hint">${esc([c.sub, roomText(rm)].filter(Boolean).join(', '))}</p>
    <div class="opened${swing ? ' swing' : ''}"><i class="leaf"></i><div class="ins2">${shelvesIn(c).map((x) => { const spot = `${base}, ${low(x)}`, p = atSpot(rm, spot), t = p ? inside(p.id) : []; return `<button class="pt${t.length ? ' has' : ''}" data-shelf="${esc(spot)}"><b>${esc(x)}</b><span>${t.length ? esc(some3(t.map((y) => y.name))) : 'Tap to add'}</span></button>`; }).join('')}</div></div>
    ${loose.length ? `<p class="hint" style="margin-top:12px">Somewhere in it</p>${loose.map(thing).join('')}` : ''}
    <div class="cl" style="margin-top:12px"><span>Shelves inside it</span>${stepper('in', c.in)}</div>
    <div class="row"><button class="alt" data-say>${ICON.mic} Say what's here</button><button class="alt" data-x>Close</button></div>`);
  d.onclose = null; d.onclick = (e) => { const s = e.target.closest('button')?.dataset; if (!s) return; if (s.shelf) shelfSheet(rm, s.shelf); else if (s.i) itemForm(D.items.find((i) => i.id === s.i)); else if (s.inc || s.dec) setShelves(rm, base, s.inc ? 1 : -1); else if ('x' in s) shut(); else if ('say' in s) talk(whole?.id || null, rm, base); };
}
const KNOWN = ['Bedroom', 'Bathroom', 'Kitchen', 'Living room', 'Dining room', 'Hallway', 'Laundry room', 'Storage room', 'Office', 'Playroom', 'Pantry', 'Mudroom', 'Garage', 'Shed'];
const EG = { Bedroom: ['Parents\' room', 'Kids\' room', 'Guest room'], Bathroom: ['Kids\' bathroom', 'Guest bathroom'] };
let Z = null; // step 0: floors; 1…: the rooms on each floor; last: names and closets
const stepper = (key, n) => `<span class="step"><button type="button" data-dec="${esc(key)}" aria-label="One less" ${n ? '' : 'disabled'}>−</button><b>${n}</b><button type="button" data-inc="${esc(key)}" aria-label="One more">+</button></span>`;
const zFloors = () => FLOORS.filter((f) => Z.floors.includes(f)).concat(Z.floors.filter((f) => !FLOORS.includes(f)));
// Every room picked so far, with the name it gets if nobody types one
function zRooms() {
  const fl = zFloors(), out = [], have = new Set(roomList().map((x) => x.name.toLowerCase())), all = (k) => fl.reduce((n, f) => n + (Z.n[f + '|' + k] || 0), 0);
  for (const f of fl) { for (const k of KNOWN) { const n = Z.n[f + '|' + k] || 0; for (let i = 0; i < n; i++) { const id = `${f}|${k}|${i}`; let d = all(k) === 1 ? k : n === 1 && fl.length > 1 && all(k) === fl.filter((g) => Z.n[g + '|' + k]).length ? `${f} ${low(k)}` : `${k} ${out.filter((x) => x.kind === k).length + 1}`; for (let j = 2; have.has(d.toLowerCase()) || out.some((x) => x.auto.toLowerCase() === d.toLowerCase()); j++) d = `${k} ${j}`; out.push({ id, floor: f, kind: k, auto: d, ask: !!EG[k] || all(k) > 1, eg: EG[k]?.[i] }); } } for (const x of Z.extra[f] || []) out.push({ id: `${f}|+${x}`, floor: f, kind: '', auto: x, ask: false }); }
  return out;
}
function setupPage() {
  const have = roomList(), first = !(D.family.rooms || []).length; Z ||= { step: 0, floors: floorsNow().length ? [...floorsNow()] : ['Main floor'], n: {}, extra: {}, names: {}, closets: {} };
  const fl = zFloors(), rs = zRooms(), f = fl[Z.step - 1], bar = (label, off = false) => `<div class="fab"><div>${Z.step ? '<button class="alt" data-setup="back">Back</button>' : ''}<button class="go" data-setup="next" ${off ? 'disabled' : ''}>${label}</button></div></div>`;
  if (Z.step === 0) $('app').innerHTML = hero(first ? 'Build your house' : 'Add rooms', first ? 'It only takes a minute.' : '', first ? '' : 'rooms') + `<main class="wrap" id="setup"><h2 style="margin-bottom:10px">Which floors do you have?</h2><div class="bld">${ROOF}${[...new Set([...FLOORS, ...Z.floors])].map((x) => `<button data-zf="${esc(x)}" aria-pressed="${Z.floors.includes(x)}">${esc(x)}</button>`).join('')}</div>${have.length ? `<p class="hint" style="margin-top:12px">Already here: ${esc(have.map((x) => x.name).join(', '))}.</p>` : ''}</main>${bar('Next', !Z.floors.length)}`;
  else if (f) $('app').innerHTML = hero(esc(fl.length > 1 ? f : 'Your rooms'), 'Which rooms are here? Closets come later.', '') + `<main class="wrap" id="setup"><div class="card" style="margin-top:0">${KNOWN.map((k) => { const key = f + '|' + k, n = Z.n[key] || 0; return `<div class="tight ${n ? 'yes' : ''}"><button class="t" data-inc="${esc(key)}">${k}</button>${stepper(key, n)}</div>`; }).join('')}</div>
    <div class="card"><label for="nr" style="margin-top:0">Something else</label><form data-room-new style="display:flex;gap:8px"><input class="f" id="nr" maxlength="40" placeholder="Sunroom" autocomplete="off"><button class="go" style="flex:none;min-height:54px;font-size:17px">Add</button></form>${Z.extra[f]?.length ? `<div class="chips" style="margin-top:10px">${Z.extra[f].map((x, i) => `<button data-unextra="${i}">${esc(x)} ✕</button>`).join('')}</div>` : ''}</div></main>${bar(Z.step < fl.length ? `Next: ${esc(low(fl[Z.step]))}` : 'Next: names and closets', Z.step === fl.length && !rs.length && !have.length)}`;
  else $('app').innerHTML = hero('Names and closets', 'Use the names your family says.', '') + `<main class="wrap" id="setup">${fl.map((g) => { const on = rs.filter((x) => x.floor === g); return on.length ? `<h2 class="lab">${esc(g)}</h2><div class="card" style="margin-top:0">${on.map((x) => `<div class="nmc">${x.ask ? `<input class="f" data-z="${esc(x.id)}" maxlength="40" value="${esc(Z.names[x.id] || '')}" placeholder="${esc(x.eg ? `${x.auto} (like ${x.eg})` : x.auto)}" aria-label="Name for ${esc(x.auto)}" autocomplete="off">` : `<b>${esc(x.auto)}</b>`}<div class="cl"><span>Closets in it</span>${stepper('c|' + x.id, Z.closets[x.id] || 0)}</div></div>`).join('')}</div>` : ''; }).join('') || '<p class="hint">No new rooms.</p>'}<p class="hint" style="margin-top:12px">Leave a name empty to keep the one shown. You can change all of this later.</p></main>${bar(rs.length ? `Build ${many(rs.length, 'room')}` : 'Save')}`;
}
async function setupTap(s) {
  const keep = () => document.querySelectorAll('[data-z]').forEach((i) => { Z.names[i.dataset.z] = i.value.trim(); }), fl = zFloors(), f = fl[Z.step - 1]; keep();
  if (s.zf) Z.floors = Z.floors.includes(s.zf) ? Z.floors.filter((x) => x !== s.zf) : [...Z.floors, s.zf];
  else if (s.inc || s.dec) { const k = s.inc || s.dec, bag = k.startsWith('c|') ? Z.closets : Z.n, key = k.replace(/^c\|/, ''); bag[key] = Math.min(9, Math.max(0, (bag[key] || 0) + (s.inc ? 1 : -1))); } else if (s.unextra) Z.extra[f].splice(+s.unextra, 1);
  else if (s.setup === 'back') { Z.step--; scrollTo(0, 0); } else if (s.setup === 'next' && Z.step <= fl.length) { Z.step++; scrollTo(0, 0); }
  else if (s.setup === 'next') {
    const first = !(D.family.rooms || []).length, have = roomList(), seen = new Set(have.map((x) => x.name.toLowerCase())), out = [];
    const add = (name, floor, inn = '') => { if (seen.has(name.toLowerCase())) { toast(`You have two called “${name}”. Give one another name.`); return false; } seen.add(name.toLowerCase()); out.push({ name, floor, in: inn }); return true; }, rs = zRooms().map((x) => ({ ...x, name: Z.names[x.id] || x.auto }));
    for (const x of rs) if (!add(x.name, x.floor)) return;
    for (const x of rs) { const n = Z.closets[x.id] || 0; for (let i = 0; i < n; i++) if (!add(`${x.name} closet${n > 1 ? ' ' + (i + 1) : ''}`.slice(0, 40), x.floor, x.name)) return; }
    const old = first || !floorsNow().length ? have.map((x) => ({ name: x.name, floor: x.floor || (fl.includes('Main floor') ? 'Main floor' : fl[0]), in: x.in || '' })) : [];
    if (await act(() => rpc('house', { p_do: 'build', p_room: '', p_arg: { floors: fl, rooms: [...old, ...out] } }), first ? 'Your house is ready' : 'Added')) { Z = null; goTo('rooms'); scrollTo(0, 0); } return;
  }
  const y = scrollY; setupPage(); if (!s.setup) scrollTo(0, y);
}

// ---- furniture ---- what it is, how many shelves or drawers, and which end is number 1
let dlg2; function sheet(html) { dlg2 ||= document.body.appendChild(document.createElement('dialog')); dlg2.id = 'dlg2'; dlg2.innerHTML = html; if (!dlg2.open) dlg2.showModal(); return dlg2; }
const TYPES = [['Bookshelf', 'shelf', 5], ['Shelves', 'shelf', 4], ['Dresser', 'drawer', 4], ['Nightstand', 'drawer', 2], ['Storage bins', 'bin', 4], ['Cabinets', 'cabinet', 4], ['Cabinet with shelves', 'shelf', 3], ['Shoe rack', 'shelf', 3], ['Desk', 'drawer', 3], ['Drawer tower', 'drawer', 5], ['Closet rod', '', 0]];
const HOLDS = [['shelf', 'Shelves'], ['drawer', 'Drawers'], ['bin', 'Bins'], ['', 'None of these']];
const picture = (f) => (parts(f).length ? `<div class="shows">${drawPiece(f)}</div>` : '');
const usual = (f) => +f.cols || rows(f).main[0]?.length || 1;
// Resolves to the pieces described (several when there are more of the same), 'gone', or null
function pieceForm(room, old = null) {
  return new Promise((done) => {
    const f = { wall: '', up: false, cols: 0, kind2: '', count2: 0, ...(old || { name: '', kind: 'shelf', count: 3, first: 'top' }) }, sibs = old ? (roomNamed(room)?.furn || []).filter((x) => !x.map) : [], saved = !!old && sibs.some((x) => x.name === old.name); let many1 = 1, end = null, typed = !!old;
    const draw = () => {
      const keep = dlg2?.open ? dlg2.scrollTop : 0, d = sheet(`<form><h2>${old ? 'Change this' : `Add to ${esc(low(room) === room ? room : the(room))}`}</h2>
        ${old ? '' : `<label>What is it?</label><div class="chips">${TYPES.map(([n], i) => `<button type="button" data-ty="${i}" aria-pressed="${f.type === i}">${n}</button>`).join('')}</div>`}
        <label for="pn">${old ? 'Name' : 'What do you call it?'}</label><input class="f" id="pn" maxlength="40" value="${esc(f.name)}" placeholder="James's nightstand" autocomplete="off">
        <label>What does it have?</label><div class="chips">${HOLDS.map(([k, n]) => `<button type="button" data-k="${k}" aria-pressed="${f.kind === k || (k === 'bin' && ['box', 'basket'].includes(f.kind))}">${n}</button>`).join('')}</div>
        ${f.kind ? `<label>How many ${KINDS[f.kind][1]}?</label>${stepper('count', f.count)}` : ''}
        ${f.kind && f.count > 1 ? `<label>Where is number 1?</label><div class="chips">${[['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']].map(([k, n]) => `<button type="button" data-f="${k}" aria-pressed="${f.first === k}">${n}</button>`).join('')}</div>` : ''}
        ${f.kind && f.count > 1 ? `<label>How many side by side in a row?</label>${stepper('cols', usual(f))}` : ''}
        ${f.kind && !['left', 'right'].includes(f.first) && f.kind !== 'bin' ? `<label>Anything different under those?</label><div class="chips">${[['', 'No'], ...['drawer', 'shelf'].filter((k) => k !== f.kind).map((k) => [k, cap(KINDS[k][1])])].map(([k, n]) => `<button type="button" data-k2="${k}" aria-pressed="${(f.kind2 || '') === k}">${n}</button>`).join('')}</div>${f.kind2 ? `<div style="margin-top:8px">${stepper('count2', f.count2)}</div>` : ''}` : ''}
        ${f.kind ? picture(f) : ''}
        <label>Where in the room? <i>(standing in the doorway)</i></label><div class="chips">${WALLS.slice(0, 5).map(([k, n]) => `<button type="button" data-w="${k}" aria-pressed="${f.wall === k}">${n}</button>`).join('')}</div>
        <div class="chips" style="margin-top:8px"><button type="button" data-up aria-pressed="${!!f.up}">Up high on the wall</button></div>
        ${saved && sibs.length > 1 ? '<label>Move it along the wall</label><div class="row" style="margin-top:0"><button type="button" class="alt" data-mv="-1">◀ Left</button><button type="button" class="alt" data-mv="1">Right ▶</button></div>' : ''}
        ${old ? '' : `<label>How many just like this, side by side?</label>${stepper('many', many1)}${many1 > 1 ? `<p class="hint" style="margin-top:6px">${esc(copies(f.name || 'Bookshelf', many1).join(', '))}</p>` : ''}`}
        <div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">${old ? 'Save' : 'Add'}</button></div>${saved && !$('dlg').open ? '<button type="button" class="link" data-shp style="margin-top:8px">Build its real shape</button>' : ''}${old ? '<button type="button" class="link warn" data-rm style="margin-top:8px">Take it off the list</button>' : ''}</form>`);
      d.scrollTop = keep; $('pn').oninput = () => { f.name = $('pn').value; typed = true; };
      d.onclose = () => end(null);
      d.onclick = (e) => {
        const b = e.target.closest('button'); if (!b || b.classList.contains('go')) return; const s = b.dataset;
        if ('x' in s) { end(null); return; } if ('rm' in s) { end('gone'); return; } if ('shp' in s) { end(null); startShape(roomNamed(room), old); return; }
        if (s.ty) { const [n, k, c] = TYPES[s.ty]; f.type = +s.ty; if (!typed || !f.name) { f.name = n; typed = false; } f.kind = k; f.count = c; f.first = k === 'bin' ? 'left' : 'top'; f.cols = 0; f.kind2 = ''; f.count2 = 0; } else if (s.k != null) { f.kind = s.k; if (s.k && !f.count) f.count = 3; if (s.k === 'bin' && f.first === 'top' && !old) f.first = 'left'; if (!s.k || s.k === 'bin' || f.kind2 === s.k) { f.kind2 = ''; f.count2 = 0; } } else if (s.f) f.first = s.f;
        else if (s.w != null) f.wall = f.wall === s.w ? '' : s.w; else if ('up' in s) f.up = !f.up; else if (s.k2 != null) { f.kind2 = s.k2; f.count2 = s.k2 ? f.count2 || 2 : 0; } else if (s.mv) { shiftPiece(room, old.name, +s.mv); return; }
        else if (s.inc === 'cols') f.cols = Math.min(8, f.count, usual(f) + 1); else if (s.dec === 'cols') f.cols = Math.max(1, usual(f) - 1); else if (s.inc === 'count2') f.count2 = Math.min(30, f.count2 + 1); else if (s.dec === 'count2') f.count2 = Math.max(1, f.count2 - 1);
        else if (s.inc === 'count') f.count = Math.min(30, f.count + 1); else if (s.dec === 'count') f.count = Math.max(1, f.count - 1); else if (s.inc) many1 = Math.min(12, many1 + 1); else if (s.dec) many1 = Math.max(1, many1 - 1); draw();
      };
      d.querySelector('form').onsubmit = (e) => { e.preventDefault(); const n = $('pn').value.replace(/,/g, ' ').replace(/\s+/g, ' ').trim(); if (!n) { $('pn').focus(); toast('What do you call it?'); return; } const g = { kind: f.kind, count: f.kind ? f.count : 0, first: f.first, wall: f.wall, up: !!f.up, cols: f.cols || 0, kind2: f.kind && !['left', 'right'].includes(f.first) ? f.kind2 : '', count2: f.kind2 ? f.count2 : 0 }; end(old ? [{ name: n, ...g }] : copies(n, many1).map((x) => ({ name: x.slice(0, 40), ...g }))); };
    };
    let over = false; end = (v) => { if (over) return; over = true; dlg2.onclose = null; dlg2.onclick = null; if (dlg2.open) dlg2.close(); done(v); }; draw();
  });
}
async function shiftPiece(room, name, by) { // past the next piece on the same wall
  const fs = roomNamed(room).furn.filter((x) => !x.map), me = fs.find((x) => x.name === name), row = fs.filter((x) => (x.wall || '') === (me.wall || '') && !!x.up === !!me.up), to = row[row.indexOf(me) + by]; if (!to) { toast('It\'s already at the end of that wall.'); return; }
  const o = fs.map((x) => x.name), i = o.indexOf(name), j = o.indexOf(to.name); [o[i], o[j]] = [o[j], o[i]]; if (await act(() => rpc('house', { p_do: 'order', p_room: room, p_arg: o }), `Now ${by < 0 ? 'left' : 'right'} of ${to.name}`)) render();
}
const savePieces = (room, list) => act(async () => { for (const p of list) { if (roomNamed(room)?.furn.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) continue; await rpc('house', p.kind === 'cabinet' ? { p_do: 'shape', p_room: room, p_arg: { old: '', name: p.name, wall: p.wall || '', up: !!p.up, drop: [], moves: [], lay: [{ w: 1, s: [{ k: 'cabinet', n: Math.max(1, +p.count || 1), x: true, h: 3, i: [] }] }] } } : { p_do: 'piece', p_room: room, p_arg: p }); } }, list.length > 1 ? `Added ${list.length}` : 'Added');
async function changePiece(room, name) {
  const old = roomNamed(room)?.furn.find((x) => x.name === name); if (old?.lay?.length) { startShape(roomNamed(room), old); return; }
  const got = old && await pieceForm(room, old); if (!got) return;
  if (got === 'gone') { if (await ask(`Take “${name}” off the list?`, 'Anything saved in it stays saved and still turns up in a search.', 'Take it off')) if (await act(() => rpc('house', { p_do: 'unpiece', p_room: room, p_arg: { old: name } }), 'Done')) render(); return; }
  const p = got[0], solo = (f) => ({ ...f, kind2: '' }), was = parts(solo(old)), now = parts(solo(p)), at = (f, i, n) => (['bottom', 'right'].includes(f) ? n - 1 - i : i); // the same real shelf keeps its things, whatever its number is now
  const pairs = was.map((x, i) => [low(x), now.length ? low(now[at(p.first, at(old.first, i, was.length), now.length)] || x) : low(x)]); // drawers under the shelves keep theirs by number
  if (old.kind2 && old.kind2 === p.kind2) { const w2 = parts(old).slice(was.length), n2 = parts(p).slice(now.length); w2.forEach((x, i) => { if (n2[i]) pairs.push([low(x), low(n2[i])]); }); }
  if (await act(() => rpc('house', { p_do: 'piece', p_room: room, p_arg: { ...p, old: name, parts: pairs } }), 'Saved')) render();
}
// Say or type the furniture: "three bookshelves with five shelves each, James's nightstand with one drawer"
function sayPieces(room) {
  let list = [], live = '', typing = !Heard || noMic, note = ''; const knows = roomList().some((x) => x.furn.length); const names = () => roomList().map((x) => x.name), d = dlg('<div id="tk"></div>'); d.className = 'talk';
  const add = (t) => { let last = list[list.length - 1]?.room || room; for (const p of readHouse(t.replace(/,,/g, ','), names(), last)) if (!list.some((x) => x.name.toLowerCase() === p.name.toLowerCase() && x.room === p.room)) list.push({ ...p, room: p.room || room }); };
  const EG2 = '<p class="hint" style="margin-top:8px">Like “three bookshelves with five shelves each, a nightstand with two drawers”.</p>', start = () => { note = ''; live = ''; listen((t) => { live = t; if (d.open) draw(); }, (why) => { live = ''; note = WHY[why] || ''; if (why && !WHY[why]) { typing = true; note = 'Listening doesn\'t work here. Tap the box and use the microphone on your keyboard.'; } if (d.open) draw(); }, add); draw(); };
  const cards = (l) => l.map((p, i) => `<div class="tight"><button class="t" data-ed="${i}">${esc(p.name)}<span>${esc([p.room, p.kind && p.count ? many(p.count, '§').replace(/§s?/, KINDS[p.kind][p.count === 1 ? 0 : 1]) : ''].filter(Boolean).join(' · '))}</span></button><button class="link warn" data-rmp="${i}" aria-label="Remove ${esc(p.name)}">✕</button></div>`).join('');
  const draw = () => {
    const on = !!ear, shown = on && live ? [...list, ...readHouse(live.replace(/,,/g, ','), names(), list[list.length - 1]?.room || room)] : list;
    if (on && $('heard')) { $('heard').textContent = hearing(live); $('list').innerHTML = cards(shown); return; }
    $('tk').innerHTML = `<h2>${on ? 'Listening' : list.length ? many(list.length, 'piece') : 'What holds your things?'}</h2>${on ? `<p class="heard" id="heard">${hearing('')}</p>${knows || list.length ? '' : EG2}` : list.length ? '<p class="hint" style="margin-top:4px">Tap one to fix it.</p>' : ''}${note ? `<p class="note">${note}</p>` : ''}
      <div id="list">${cards(shown)}</div>${typing && !on ? `<label for="ty">${Heard ? 'Type it' : 'Tap here, then the microphone on your keyboard'}</label><textarea class="f" id="ty" rows="3" placeholder="A dresser with six drawers, a shoe rack with three shelves"></textarea><div class="row"><button class="${list.length ? 'alt' : 'go'}" data-a="read">Add to the list</button></div>` : ''}
      <div class="foot">${on ? '<button class="go stop" data-a="stop"><i></i> Stop</button>' : `${Heard ? `<button class="${list.length ? 'alt' : 'go'}" data-a="talk">${ICON.mic} ${list.length ? 'Say more' : 'Start talking'}</button>` : ''}${list.length ? '<button class="go" data-a="save">Save</button>' : ''}`}</div>${on ? '<div class="row small"><button class="link" data-a="type">Type it instead</button><button class="link" data-a="x">Close</button></div>' : `<div class="row small">${Heard && !typing ? '<button class="link" data-a="type">Type it instead</button>' : ''}<button class="link" data-a="x">Close</button></div>`}`;
  };
  d.onclose = () => { hush(false); d.className = ''; d.onclick = null; };
  d.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const s = b.dataset; if (ear && !['stop', 'type', 'x'].includes(s.a)) return;
    if (s.rmp) { list.splice(+s.rmp, 1); draw(); } else if (s.ed) { const p = list[+s.ed], g = await pieceForm(p.room, p); if (g === 'gone') list.splice(+s.ed, 1); else if (g) list[+s.ed] = { ...g[0], room: p.room }; draw(); }
    else if (s.a === 'talk') start();
    else if (s.a === 'stop') { b.disabled = true; await hush(); } else if (s.a === 'type') { typing = true; if (ear) await hush(); draw(); $('ty').focus(); } else if (s.a === 'read') { const v = $('ty').value; if (!v.trim()) return; const n = list.length; add(v); draw(); if (list.length === n) toast('I didn\'t catch any furniture there. Try “a dresser with six drawers”.'); } else if (s.a === 'x') shut();
    else if (s.a === 'save') { b.disabled = true; const ok = await act(async () => { while (list.length) { const { room: rm, ...p } = list[0]; if (!roomNamed(rm)?.furn.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) await rpc('house', { p_do: 'piece', p_room: rm, p_arg: p }); list.shift(); } }, 'Saved'); if (ok) { shut(); render(); } else draw(); }
  };
  if (typing) draw(); else start();
}

// ---- building a piece section by section ---- columns side by side, each with shelves, a hanging rod, drawers or bins from the top down
// B: { room, old, name, wall, up, cols: [{ w, s: [{ id, k, n, x, h, was }] }], sel, used, lost, photo }. `was` is the spot each shelf had before, so its things go along.
let B = null, secNo = 0;
const PARTS = [['shelf', 'Shelf'], ['rod', 'Hanging rod'], ['drawer', 'Drawers'], ['bin', 'Bins'], ['cabinet', 'Cabinets']];
const sec = (k, n = 1, h = 0, was = []) => ({ id: ++secNo, k, n, x: ['bin', 'box', 'basket', 'cabinet'].includes(k), i: [], h: h || (k === 'rod' ? 4 : k === 'cabinet' ? 3 : ['bin', 'box', 'basket'].includes(k) ? 1.2 : n), was: Array.from({ length: n }, (_, i) => was[i] || null) });
const hangs = (f) => /\b(rod|rail|rack|hang\w*)\b/i.test(f.name);
function sectionsOf(f) { // a piece made before, as sections from the top down
  const ns = parts(f).map((x) => spotOf(f.name, x)); if (!ns.length) return [sec(hangs(f) ? 'rod' : 'shelf', 1, 0, [f.name])];
  const { more } = rows(f), n1 = ns.length - more.length, main = ns.slice(0, n1); if (f.first === 'bottom') main.reverse(); if (f.first === 'right') main.reverse(); const s = sec(f.kind, n1, 0, main); s.x = ['left', 'right'].includes(f.first); return [s, ...(more.length ? [sec(f.kind2, more.length, 0, ns.slice(n1))] : [])];
}
function startShape(rm, old = null) {
  const cols = old?.lay?.length ? (() => { const cs = cellsOf(old.lay); return old.lay.map((c, ci) => ({ w: c.w, s: c.s.map((x, si) => ({ ...sec(x.k, x.n, x.h, cs.filter((y) => y.c === ci && y.s === si).map((y) => spotOf(old.name, y.name))), x: !!x.x, i: [...(x.i || [])] })) })); })() : old ? [{ w: 2, s: sectionsOf(old) }] : [];
  B = { room: rm.name, old: old?.name || '', name: old?.name || '', wall: old?.wall || '', up: !!old?.up, cols, sel: 0, used: [], lost: [], photo: null, step: '' }; goTo('shape');
}
const find = (id) => { for (const [c, col] of B.cols.entries()) { const i = col.s.findIndex((x) => x.id === id); if (i >= 0) return { c, i, s: col.s[i], col }; } return null; };
const sweep = () => { B.cols = B.cols.filter((c) => c.s.length); };
function putSec(s, c = -1, i = -1, fresh = false) { // into a column, or a new one
  if (fresh || !B.cols.length) B.cols.splice(fresh && c === 0 ? 0 : B.cols.length, 0, { w: B.cols.length ? Math.min(...B.cols.map((x) => x.w)) : 2, s: [s] }); else { const at = find(B.sel); if (c < 0) c = at ? at.c : 0; if (i < 0) i = at && at.c === c ? at.i + 1 : B.cols[c].s.length; B.cols[c].s.splice(i, 0, s); } B.sel = s.id;
}
function moveSec(id, c, i, fresh) { const at = find(id); if (!at) return; at.col.s.splice(at.i, 1); if (!fresh && at.c === c && at.i < i) i--; if (fresh) B.cols.splice(c, 0, { w: at.col.w, s: [at.s] }); else B.cols[c].s.splice(i, 0, at.s); sweep(); B.sel = id; }
function resize(s, n) { n = Math.max(1, Math.min(30, n)); if (s.k === 'rod') n = Math.min(n, 1); while (s.was.length > n) { const x = s.was.pop(); if (x) B.lost.push(x); } while (s.was.length < n) s.was.push(null); if (!s.x && s.k !== 'rod' && !B.photo) s.h *= n / s.n; s.n = n; }
// Another piece in the room becomes part of this one: it fills a matching empty section, or comes in as a new one
function takeIn(f) {
  const right = /\bright\b/i.test(f.name), left = /\bleft\b/i.test(f.name); B.used.push(f.name); if (!B.name && /armoire|wardrobe|closet system/i.test(f.name)) B.name = cap(/armoire|wardrobe|closet system/i.exec(f.name)[0].toLowerCase());
  for (const s of sectionsOf(f)) {
    const same = (x) => x.k === s.k || (['bin', 'box', 'basket'].includes(x.k) && ['bin', 'box', 'basket'].includes(s.k)), fits = B.cols.map((c, ci) => { const free = c.s.filter(same).flatMap((x) => x.was.map((w, i) => (w ? null : [x, i])).filter(Boolean)); return { ci, free, ok: free.length >= s.n || (free.length && s.k !== 'shelf' && s.k !== 'rod') }; }).filter((y) => y.ok && !(right && y.ci === 0 && B.cols.length > 1) && !(left && y.ci > 0)).sort((x, y) => Math.abs(x.free.length - s.n) - Math.abs(y.free.length - s.n))[0];
    if (B.photo && fits) { const x0 = fits.free[0][0]; if (fits.free.length < s.n) resize(x0, x0.n + s.n - fits.free.length); let k = 0; for (const x of B.cols[fits.ci].s.filter(same)) x.was = x.was.map((w) => w || s.was[k++] || null); B.sel = x0.id; }
    else if (right && B.cols.length < 2) putSec(s, B.cols.length, -1, true); else if (right) { B.sel = 0; putSec(s, B.cols.length - 1); } else if (B.cols.length) { B.sel = 0; putSec(s, 0); } else putSec(s);
  }
}
function shapePage() {
  const rm = roomNamed(B.room); if (!rm) { B = null; goTo('rooms'); return; } if (B.step === 'photo') { photoPage(); return; } if (B.step === 'look') { $('app').innerHTML = hero('Looking at the photo', '', '') + `<main class="wrap shape"><div class="looking"><img src="${B.shot.url}" alt=""><i></i></div><p class="hint" style="margin-top:10px;text-align:center">Finding the shelves…</p></main>`; return; }
  const others = rm.furn.filter((f) => !f.map && f.name !== B.old && !f.lay?.length && !B.used.includes(f.name)), at = find(B.sel), cs = B.cols.length ? cellsOf(B.cols) : [], ph = B.photo && !B.photo.hide;
  const tall = Math.max(ph ? 0 : 340, ...B.cols.map((c) => c.s.reduce((n, s) => n + (ph ? 0 : minOf(s) + 12), 0)));
  const held = (w) => { const p = w && atSpot(B.room, w), n = p ? inside(p.id).length : 0; return n ? peek(p) : ''; };
  const nameBox = `<label for="sn" style="margin-top:0">What do you call it?</label><input class="f" id="sn" maxlength="40" value="${esc(B.name)}" placeholder="James's armoire" autocomplete="off">`;
  const section = (s, ci, si) => `<div class="se bs${s.x ? ' x' : ''}${s.id === B.sel ? ' on' : ''}" data-sec="${s.id}" style="flex:${s.h} 1 0;min-height:${ph ? 0 : minOf(s)}px"><span class="grip" data-grip="${s.id}" aria-hidden="true">⠿</span>${cs.filter((y) => y.c === ci && y.s === si).map((y, i) => `<span class="pt k-${s.k}${held(s.was[i]) ? ' has' : ''}"><b>${esc(s.k === 'rod' ? 'Hanging' : s.k === 'cabinet' ? /\d+$/.exec(y.name)?.[0] || y.name : s.x && s.n > 1 && !['bin', 'cabinet'].includes(s.k) ? inRow(y.name) : cap(y.name.replace(/^(Left|Middle|Right|Column \d) (?=\w+ \d|top|middle|bottom|shelf|drawer|bin)/, '')))}</b><span>${esc(held(s.was[i]))}</span></span>`).join('')}</div>`;
  $('app').innerHTML = hero(B.old ? 'Change its shape' : 'Build a piece', esc(roomText(B.room)), esc(roomLink(B.room))) + `<main class="wrap shape">
    ${ph && B.shot ? `<div class="card" style="margin-top:0"><p style="margin-bottom:10px"><b>${esc(B.found)}</b></p>${nameBox}</div>` : ''}
    ${B.cols.length ? `<div class="cv${ph ? ' ph' : ''}" id="cv" style="${ph ? `aspect-ratio:${B.photo.w}/${B.photo.h};background-image:url(${B.photo.url})` : `height:${tall}px`}">${B.cols.map((c, ci) => `${ci ? `<i class="vd" data-vd="${ci}"></i>` : ''}<div class="co" data-c="${ci}" style="flex:${c.w} 1 0">${c.s.map((s, si) => `${si ? `<i class="hd" data-hd="${s.id}"></i>` : ''}${section(s, ci, si)}`).join('')}</div>`).join('')}<div class="ins" id="ins" hidden></div></div>
      <p class="hint" style="margin-top:8px">Tap a part to change it. Hold <b>⠿</b> to drag it anywhere. Drag the lines to resize.</p>` : `<div class="card" style="margin-top:0"><p><b>Build it the way it really looks.</b></p><p class="hint" style="margin-top:4px">Start from a photo, or add the parts yourself: shelves, a hanging rod, drawers and bins, in one or more columns.</p></div>`}
    ${ph && B.shot ? `<div class="card"><b>Not right?</b><p class="hint">Tap what it is, or mark its corners.</p><div class="chips" style="margin-top:8px">${[['shelf', 'Shelves'], ['bin', 'Bins or boxes'], ['drawer', 'Drawers'], ['cabinet', 'Cabinets']].map(([k, n]) => `<button data-sg="${k}" aria-pressed="${B.shot.hint === k}">${n}</button>`).join('')}<button data-sp="again">Mark the corners</button></div></div>` : ''}
    ${at ? `<div class="card tools"><div class="chips">${PARTS.map(([k, n]) => `<button data-sk="${k}" aria-pressed="${at.s.k === k}">${n}</button>`).join('')}</div>${at.s.k === 'rod' ? '' : `<div class="cl"><span>How many</span>${stepper('sec', at.s.n)}</div>`}${at.s.n > 1 && at.s.k !== 'rod' ? `<div class="chips" style="margin-top:8px"><button data-sx="0" aria-pressed="${!at.s.x}">One above the other</button><button data-sx="1" aria-pressed="${!!at.s.x}">Side by side</button></div>` : ''}
      <div class="arrows"><button class="alt" data-sm="up" aria-label="Move up">▲</button><button class="alt" data-sm="down" aria-label="Move down">▼</button><button class="alt" data-sm="left" aria-label="Move left">◀</button><button class="alt" data-sm="right" aria-label="Move right">▶</button><button class="alt" data-sm="split">Split</button><button class="alt warn" data-sm="del">Remove</button></div></div>` : ''}
    <div class="card"><b>Add a part</b><div class="chips" style="margin-top:8px">${PARTS.map(([k, n]) => `<button data-sa="${k}">+ ${n}</button>`).join('')}${B.cols.length ? '<button data-sa="col">+ Column on the right</button>' : ''}</div>
      ${others.length ? `<b style="display:block;margin-top:14px">Already in this room</b><p class="hint">Tap one to make it part of this. Anything saved in it comes along.</p><div class="chips" style="margin-top:8px">${others.map((f) => `<button data-st="${esc(f.name)}">${esc(f.name)}</button>`).join('')}</div>` : ''}</div>
    <div class="card"><b>${B.cols.length ? 'Match it to a photo' : 'Start from a photo'}</b><p class="hint">Stand back and get all of it in. Open an armoire's doors; kitchen cabinets can stay closed. The photo is read on this device and isn't saved or sent anywhere.</p><div class="row"><button class="alt" data-sp="cam">Take a photo</button><button class="alt" data-sp="lib">Choose a photo</button></div>${B.photo ? `<div class="row"><button class="alt" data-sp="hide">${B.photo.hide ? 'Show the photo' : 'Hide the photo'}</button></div>` : ''}</div>
    ${B.cols.length ? `<div class="card">${ph && B.shot ? '' : nameBox}<label${ph && B.shot ? ' style="margin-top:0"' : ''}>Where in the room? <i>(standing in the doorway)</i></label><div class="chips">${WALLS.slice(0, 5).map(([k, n]) => `<button data-sw="${k}" aria-pressed="${B.wall === k}">${n}</button>`).join('')}</div>${B.old ? '<button class="link warn" data-soff style="margin-top:10px">Take it off the list</button>' : ''}</div>` : ''}</main>
    ${B.cols.length ? '<div class="fab"><div><button class="go" data-ssave>Save</button></div></div>' : ''}`;
  if ($('sn')) $('sn').oninput = () => { B.name = $('sn').value; }; if ($('cv')) wireShape($('cv'));
}
function reshape() { const y = scrollY; shapePage(); scrollTo(0, y); }
// Dragging: a section by its grip, and the lines between sections and columns
function wireShape(cv) {
  cv.onpointerdown = (e) => {
    const g = e.target.closest('[data-grip]'), hd = e.target.closest('[data-hd]'), vd = e.target.closest('[data-vd]'); if (!g && !hd && !vd) return; e.preventDefault(); const go = (move, up) => { const m = (x) => { x.preventDefault(); move(x); }, u = (x) => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); up(x); }; addEventListener('pointermove', m, { passive: false }); addEventListener('pointerup', u); addEventListener('pointercancel', u); };
    if (hd) { const lower = hd.nextElementSibling, upper = hd.previousElementSibling, a = find(+upper.dataset.sec).s, b = find(+lower.dataset.sec).s, A = upper.offsetHeight, H = A + lower.offsetHeight, y = e.clientY, sum = a.h + b.h; go((x) => { const top = Math.max(18, Math.min(H - 18, A + x.clientY - y)); a.h = sum * top / H; b.h = sum - a.h; upper.style.flexGrow = a.h; lower.style.flexGrow = b.h; }, () => {}); return; }
    if (vd) { const right = vd.nextElementSibling, left = vd.previousElementSibling, a = B.cols[+left.dataset.c], b = B.cols[+right.dataset.c], A = left.offsetWidth, W = A + right.offsetWidth, x0 = e.clientX, sum = a.w + b.w; go((x) => { const l = Math.max(44, Math.min(W - 44, A + x.clientX - x0)); a.w = sum * l / W; b.w = sum - a.w; left.style.flexGrow = a.w; right.style.flexGrow = b.w; }, () => {}); return; }
    const id = +g.dataset.grip, el = g.closest('.bs'), ins = $('ins'), box = cv.getBoundingClientRect(), ghost = el.cloneNode(true); ghost.className += ' ghost'; ghost.style.cssText = `width:${el.offsetWidth}px;height:${Math.min(el.offsetHeight, 120)}px`; document.body.append(ghost); el.classList.add('gone'); let to = null;
    const move = (x) => {
      ghost.style.left = x.clientX - 20 + 'px'; ghost.style.top = x.clientY - 24 + 'px'; const cols = [...cv.querySelectorAll('.co')], rs = cols.map((c) => c.getBoundingClientRect()), edge = 22; ins.hidden = false;
      if (x.clientX < rs[0].left + 4 || x.clientX > rs[rs.length - 1].right - edge) { const first = x.clientX < rs[0].left + 4; to = { c: first ? 0 : cols.length, fresh: true }; ins.style.cssText = `left:${first ? 0 : box.width - 8}px;top:0;width:8px;height:100%`; return; }
      let c = rs.findIndex((r) => x.clientX < r.right); if (c < 0) c = rs.length - 1; const ss = [...cols[c].querySelectorAll('.bs')], i = ss.filter((s) => { const r = s.getBoundingClientRect(); return x.clientY > r.top + r.height / 2; }).length, y = i < ss.length ? ss[i].getBoundingClientRect().top : ss[ss.length - 1].getBoundingClientRect().bottom;
      to = { c, i }; ins.style.cssText = `left:${rs[c].left - box.left}px;width:${rs[c].width}px;top:${Math.max(0, y - box.top - 5)}px;height:8px`;
    };
    move(e); go(move, (x) => { ghost.remove(); if (x.type === 'pointerup' && to) moveSec(id, to.c, to.i, to.fresh); else B.sel = id; reshape(); });
  };
  cv.onclick = (e) => { const s = e.target.closest('[data-sec]'); if (!s || e.target.closest('[data-grip]')) return; const id = +s.dataset.sec; B.sel = B.sel === id ? 0 : id; reshape(); };
}
async function shapeTap(s) {
  const at = find(B.sel);
  if (s.sk) { if (at.s.k !== s.sk) { at.s.k = s.sk; if (s.sk === 'rod') resize(at.s, 1); at.s.x = ['bin', 'cabinet'].includes(s.sk); } } else if (s.inc) resize(at.s, at.s.n + 1); else if (s.dec) resize(at.s, at.s.n - 1); else if (s.sx) at.s.x = s.sx === '1';
  else if (s.sa) { if (s.sa === 'col') putSec(sec('shelf', 3), 1, -1, true); else putSec(sec(s.sa, s.sa === 'drawer' ? 2 : s.sa === 'cabinet' ? 3 : 1, B.photo ? 1 : 0)); }
  else if (s.st) takeIn(roomNamed(B.room).furn.find((f) => f.name === s.st));
  else if (s.sw != null) B.wall = B.wall === s.sw ? '' : s.sw;
  else if (s.sm === 'del') { at.s.was.forEach((x) => x && B.lost.push(x)); at.col.s.splice(at.i, 1); if (B.photo && at.col.s.length) at.col.s[Math.max(0, at.i - 1)].h += at.s.h; sweep(); B.sel = 0; }
  else if (s.sm === 'split') { const h = at.s.h; if (at.s.n > 1) { const k = Math.ceil(at.s.n / 2), rest = at.s.was.splice(k); at.s.n = k; at.s.h = h / 2; at.col.s.splice(at.i + 1, 0, { ...sec(at.s.k, rest.length, h / 2, rest), x: at.s.x }); } else { at.s.h = h / 2; at.col.s.splice(at.i + 1, 0, sec(at.s.k === 'rod' ? 'shelf' : at.s.k, 1, h / 2)); } }
  else if (s.sm === 'up') { if (at.i) moveSec(at.s.id, at.c, at.i - 1); } else if (s.sm === 'down') { if (at.i < at.col.s.length - 1) moveSec(at.s.id, at.c, at.i + 2); }
  else if (s.sm === 'left') { if (at.c) moveSec(at.s.id, at.c - 1, Math.min(at.i, B.cols[at.c - 1].s.length)); else if (at.col.s.length > 1) moveSec(at.s.id, 0, 0, true); }
  else if (s.sm === 'right') { if (at.c < B.cols.length - 1) moveSec(at.s.id, at.c + 1, Math.min(at.i, B.cols[at.c + 1].s.length)); else if (at.col.s.length > 1) moveSec(at.s.id, B.cols.length, 0, true); }
  else if (s.sp === 'hide') B.photo.hide = !B.photo.hide; else if (s.sp === 'again') B.step = 'photo';
  else if (s.sp) { const f = await choose(s.sp); if (f && B) await openPhoto(f); return; }
  else if (s.sg != null) { B.shot.hint = s.sg; await look(); return; }
  else if ('soff' in s) { const name = B.old, rm = B.room; if (await ask(`Take “${name}” off the list?`, 'Anything saved in it stays saved and still turns up in a search.', 'Take it off')) if (await act(() => rpc('house', { p_do: 'unpiece', p_room: rm, p_arg: { old: name } }), 'Done')) { B = null; goTo(roomLink(rm)); } return; }
  else if ('ssave' in s) {
    const name = B.name.replace(/,/g, ' ').replace(/\s+/g, ' ').trim(); if (!name) { $('sn').scrollIntoView({ block: 'center' }); $('sn').focus(); toast('What do you call it?'); return; }
    if (roomNamed(B.room).furn.some((f) => f.name.toLowerCase() === name.toLowerCase() && f.name !== B.old && !B.used.includes(f.name))) { toast('There\'s already something with that name in this room.'); return; }
    const lay = B.cols.map((c) => ({ w: +c.w.toFixed(2), s: c.s.map((x) => ({ k: x.k, n: x.n, x: !!x.x, h: +x.h.toFixed(2), ...(x.k === 'cabinet' ? { i: Array.from({ length: x.n }, (_, i) => x.i?.[i] || 0) } : {}) })) })), was = B.cols.flatMap((c) => c.s.flatMap((x) => x.was)), moves = [...cellsOf(lay).map((c, i) => [was[i], spotOf(name, c.name)]).filter(([x]) => x), ...B.lost.map((x) => [x, name])], rm = B.room;
    for (const [from, to] of [...moves]) for (const p of D.places) if (p.room.toLowerCase() === rm.toLowerCase() && p.spot.toLowerCase().startsWith(from.toLowerCase() + ', ')) moves.push([p.spot, to + p.spot.slice(from.length)]); // the shelves inside a cabinet go with it
    if (await act(() => rpc('house', { p_do: 'shape', p_room: rm, p_arg: { old: B.old, name, wall: B.wall, up: B.up, lay, drop: B.used, moves } }), 'Saved')) { const shot = !!B.photo; B = null; goTo(roomLink(rm)); scrollTo(0, 0); setTimeout(() => { const el = [...document.querySelectorAll('[data-piece]')].find((x) => x.dataset.piece === name); el?.closest('.stand')?.scrollIntoView({ block: 'center' }); if (el && shot) toast(lay.some((c) => c.s.some((x) => x.k === 'cabinet')) ? 'Saved. Tap a cabinet to open it.' : 'Saved. Tap a shelf to say what\'s on it.'); }, 60); } return;
  }
  reshape();
}
// ---- from a photo ---- read on the device. Most of the time nothing has to be marked; when it isn't clear, the person drags four corners.
const START = [[0.12, 0.07], [0.88, 0.07], [0.88, 0.93], [0.12, 0.93]], rest = () => new Promise((ok) => setTimeout(ok, 30));
async function openPhoto(f) {
  try {
    const url = URL.createObjectURL(f), img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; }); const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    B.shot = { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data, url: c.toDataURL('image/jpeg', 0.8), q: START.map((p) => [...p]), hint: '', auto: true };
  } catch (e) { toast('That photo couldn\'t be opened. Try another one.'); return; }
  const mine = B; B.step = 'look'; shapePage(); scrollTo(0, 0); await rest(); const s = B.shot, g = readWhole(s.d, s.w, s.h); let x; do { x = g.next(); await rest(); if (B !== mine || B.step !== 'look') return; } while (!x.done);
  if (x.value) { s.q = x.value.q; useReading(x.value); } else { s.auto = false; B.step = 'photo'; shapePage(); }
}
async function look() { const mine = B; B.step = 'look'; shapePage(); scrollTo(0, 0); await rest(); if (B !== mine) return; const s = B.shot; useReading(readCorners(s.d, s.w, s.h, s.q, s.hint)); }
function photoPage() {
  const s = B.shot, D4 = ['top left', 'top right', 'bottom right', 'bottom left']; $('app').innerHTML = hero('Mark the furniture', 'Drag each dot to a corner of it.', '') + `<main class="wrap shape"><div class="crop" id="crop" style="width:min(100%,${(62 * s.w / s.h).toFixed(1)}vh);aspect-ratio:${s.w}/${s.h};background-image:url(${s.url})"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path id="shade" fill-rule="evenodd"/><path id="edge"/></svg>${D4.map((n, i) => `<i class="dot" data-k="${i}" role="img" aria-label="${n} corner"></i>`).join('')}</div>
    <p class="hint" style="margin-top:10px">Use the inside edges, without open doors. Close enough is fine: you can fix anything next.</p><label>What is it?</label><div class="chips">${[['', 'Not sure'], ['shelf', 'Shelves'], ['bin', 'Bins or boxes'], ['drawer', 'Drawers'], ['cabinet', 'Cabinets']].map(([k, n]) => `<button data-ph="${k}" aria-pressed="${s.hint === k}">${n}</button>`).join('')}</div></main><div class="fab"><div><button class="alt" data-pcancel>Back</button><button class="go" data-pfind>Find the shelves</button></div></div>`;
  const el = $('crop'), dots = [...el.querySelectorAll('.dot')], show = () => { dots.forEach((d, i) => { d.style.left = s.q[i][0] * 100 + '%'; d.style.top = s.q[i][1] * 100 + '%'; }); const p = 'M' + s.q.map(([x, y]) => `${(x * 100).toFixed(2)} ${(y * 100).toFixed(2)}`).join('L') + 'Z'; $('shade').setAttribute('d', 'M0 0H100V100H0Z' + p); $('edge').setAttribute('d', p); }; show();
  el.onpointerdown = (e) => {
    const r0 = el.getBoundingClientRect(), px = (e.clientX - r0.left) / r0.width, py = (e.clientY - r0.top) / r0.height, far = (i) => Math.hypot((s.q[i][0] - px) * r0.width, (s.q[i][1] - py) * r0.height), i = [0, 1, 2, 3].sort((x, y) => far(x) - far(y))[0]; if (far(i) > 70) return; e.preventDefault(); const o = [...s.q[i]], x0 = e.clientX, y0 = e.clientY, lim = (v, lo, hi) => Math.min(hi, Math.max(lo, v)); dots[i].classList.add('on');
    const m = (x) => { x.preventDefault(); const L = i === 0 || i === 3, T = i < 2; s.q[i] = [lim(o[0] + (x.clientX - x0) / r0.width, L ? 0 : Math.max(s.q[0][0], s.q[3][0]) + 0.08, L ? Math.min(s.q[1][0], s.q[2][0]) - 0.08 : 1), lim(o[1] + (x.clientY - y0) / r0.height, T ? 0 : Math.max(s.q[0][1], s.q[1][1]) + 0.08, T ? Math.min(s.q[2][1], s.q[3][1]) - 0.08 : 1)]; show(); };
    const u = () => { dots[i].classList.remove('on'); removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); }; addEventListener('pointermove', m, { passive: false }); addEventListener('pointerup', u); addEventListener('pointercancel', u);
  };
}
const CALLED = { bins: 'Storage bins', bookcase: 'Bookcase', armoire: 'Armoire', drawers: 'Dresser', shelves: 'Shelves', cabinets: 'Cabinets' };
function useReading({ what, cols }) {
  const inn = B.cols.flatMap((c) => c.s).find((x) => x.k === 'cabinet')?.i || [], had = B.cols.length ? Object.fromEntries(cellsOf(B.cols).map((y, i) => [y.name, B.cols.flatMap((z) => z.s.flatMap((x) => x.was))[i]]).filter(([, x]) => x)) : {};
  B.cols = cols.map((y, i) => ({ w: +((i + 1 < cols.length ? cols[i + 1].x : 1) - (i ? y.x : 0)).toFixed(3) * 10, s: y.parts.map((p) => ({ ...sec(p.kind, p.n, p.h * 10), x: p.n > 1 || p.kind === 'cabinet', i: p.kind === 'cabinet' ? [...inn] : [] })) }));
  // shelves this piece had before keep their things when the same one is found again; pieces taken in earlier go back to the list to be placed again
  const mine = (x) => B.old && (x.toLowerCase() === B.old.toLowerCase() || x.toLowerCase().startsWith(B.old.toLowerCase() + ',')); B.used = []; B.lost = B.lost.filter(mine);
  const cs = cellsOf(B.cols); for (const y of cs) { const x = had[y.name]; if (x && mine(x)) { B.cols[y.c].s[y.s].was[y.i] = x; delete had[y.name]; } }
  // a photo can't show how many bins or drawers sit side by side, so the ones known before stay
  for (const [nm, x] of Object.entries(had)) { const k = kindOf(nm.replace(/\s*\d+$/, '').split(' ').pop()), s = mine(x) && ['bin', 'drawer', 'box', 'basket'].includes(k) && B.cols.flatMap((y) => y.s).find((y) => y.k === k); if (s) { const no = +(/\d+$/.exec(nm)?.[0] || s.n + 1); resize(s, Math.max(s.n, no)); s.x = true; if (!s.was[no - 1]) { s.was[no - 1] = x; delete had[nm]; } } }
  B.lost.push(...Object.values(had).filter(mine));
  const s = B.shot, W = Math.min(720, Math.round(s.w * (s.q[1][0] - s.q[0][0]))), H = Math.round(W * ((s.q[3][1] - s.q[0][1] + s.q[2][1] - s.q[1][1]) * s.h) / ((s.q[1][0] - s.q[0][0] + s.q[2][0] - s.q[3][0]) * s.w)), rgb = flatten(s.d, s.w, s.h, s.q, W, H), c = document.createElement('canvas'), out = new ImageData(W, H); c.width = W; c.height = H; for (let i = 0; i < W * H; i++) { out.data[i * 4] = rgb[i * 3]; out.data[i * 4 + 1] = rgb[i * 3 + 1]; out.data[i * 4 + 2] = rgb[i * 3 + 2]; out.data[i * 4 + 3] = 255; } c.getContext('2d').putImageData(out, 0, 0);
  B.photo = { url: c.toDataURL('image/jpeg', 0.8), w: W, h: H }; B.step = ''; B.sel = 0; const all = B.cols.flatMap((y) => y.s), n = cellsOf(B.cols).length, one = B.cols.length === 1;
  B.found = what === 'cabinets' ? `Looks like ${many(n, 'cabinet')}.` : n < 2 ? 'I couldn\'t find the shelves.' : what === 'bins' ? (one ? `Looks like ${n} stacked bins.` : `Looks like ${n} bins.`) : what === 'drawers' ? `Looks like ${n} drawers.` : what === 'armoire' ? `Looks like an armoire: ${B.cols.map((y) => y.s.map((x) => (x.k === 'rod' ? 'a hanging rod' : x.k === 'bin' ? 'bins' : 'a shelf'))).flat().reduce((t, x) => { const last = t[t.length - 1]; if (x === 'a shelf' && /shel/.test(last || '')) t[t.length - 1] = `${(parseInt(last, 10) || 1) + 1} shelves`; else t.push(x); return t; }, []).join(', ')}.` : all.some((x) => x.n > 1) ? `Looks like a bookcase: ${all.length} shelves, ${n} sections in all.` : `Looks like ${B.cols.length > 1 ? `${B.cols.length} columns with ` : ''}${n} shelves${B.cols.length > 1 ? ' in all' : ''}.`;
  const taken = (x) => roomNamed(B.room).furn.some((f) => f.name.toLowerCase() === x.toLowerCase()); if (!B.name || B.auto === B.name) { const base = what === 'cabinets' && /kitchen/i.test(B.room) ? 'Kitchen cabinets' : CALLED[what]; let x = base, i = 2; while (taken(x)) x = `${base} ${i++}`; B.name = B.auto = x; }
  shapePage(); scrollTo(0, 0);
}

// ---- where is it? ---- the same picker everywhere: the room, then the furniture, then the shelf. Only the room is needed.
function whereBox(el, room = '', spot = '') {
  let extra = false, s = splitSpot(roomNamed(room)?.furn, spot), piece = s.piece, part = s.part, other = s.other, own = !!other; if (room && !roomNamed(room)) extra = true;
  const draw = () => {
    const rs = houseList(), rm = roomNamed(room), f = rm?.furn.find((x) => x.name === piece), ns = f ? parts(f) : [];
    el.innerHTML = `<label>Which room?</label><div class="chips">${rs.map((x) => `<button type="button" data-wr="${esc(x.name)}" aria-pressed="${!extra && x.name === rm?.name}">${esc(x.in ? roomText(x.name) : x.name)}</button>`).join('')}<button type="button" data-wx aria-pressed="${extra}">+ New room</button></div>${extra ? `<input class="f" data-wn maxlength="40" value="${esc(rm ? '' : room)}" placeholder="What's it called?" aria-label="New room" autocomplete="off" style="margin-top:8px">` : ''}
      ${rm || extra ? `<label>What's it in or on? <i>(optional)</i></label><div class="chips">${(rm?.furn || []).map((x) => `<button type="button" data-wp="${esc(x.name)}" aria-pressed="${x.name === piece}">${esc(x.name)}</button>`).join('')}${rm ? '<button type="button" data-wa>+ Add furniture or bins</button>' : ''}<button type="button" data-wo aria-pressed="${own}">Somewhere else</button></div>` : ''}
      ${ns.length && !own ? `<label>Tap the ${esc(KINDS[f.kind]?.[0] || 'part')} <i>(optional)</i></label><div class="shows">${drawPiece(f, { rm: rm.name, tap: 'ws', on: part })}</div>${(() => { const c = cabinetOf(f, part), in2 = shelvesIn(c); return in2.length ? `<label>Which shelf in it? <i>(optional)</i></label><div class="chips">${in2.map((x) => { const v = `${c.name}, ${low(x)}`; return `<button type="button" data-ws="${esc(v)}" aria-pressed="${v === part}">${esc(x)}</button>`; }).join('')}</div>` : ''; })()}` : ''}
      ${own ? `<input class="f" data-wt maxlength="60" value="${esc(other)}" placeholder="Floor, top of the closet, blue bin" aria-label="Where exactly" autocomplete="off" style="margin-top:8px">` : ''}`;
    const n = el.querySelector('[data-wn]'), t = el.querySelector('[data-wt]'); if (n) n.oninput = () => { room = n.value; }; if (t) t.oninput = () => { other = t.value; };
  };
  el.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const c = b.dataset; if (![...'rxpaos'].some((k) => 'w' + k in c)) return; e.stopPropagation();
    if (c.wr) { if (room !== c.wr) { piece = part = other = ''; own = false; } room = c.wr; extra = false; } else if ('wx' in c) { extra = true; room = piece = part = other = ''; own = false; }
    else if (c.wp) { if (piece === c.wp && !own) piece = ''; else piece = c.wp; part = other = ''; own = false; } else if (c.ws) part = part === c.ws ? (part.includes(', ') ? part.split(', ')[0] : '') : c.ws; else if ('wo' in c) { own = !own; part = other = ''; }
    else if ('wa' in c) { const g = await pieceForm(room); if (!g || !(await savePieces(room, g))) return; piece = g[0].name; part = other = ''; own = false; }
    draw(); if ('wx' in c) el.querySelector('[data-wn]')?.focus(); else if ('wo' in c && own) el.querySelector('[data-wt]')?.focus();
  };
  draw();
  return { get: () => ({ room: room.trim(), spot: own && other.trim() ? spotOf(piece, cap(other.trim())) : spotOf(piece, part) }) };
}
const needRoom = (v) => { if (v.room) return false; toast('Which room is it in?'); return true; };
// The saved place there, made now if it's new. Only inside act().
async function placeAt(room, spot, made = []) { const p = [...D.places, ...made].find((x) => x.room.toLowerCase() === room.toLowerCase() && x.spot.toLowerCase() === spot.toLowerCase()); return p ? p.id : rpc('place', { p_id: null, p_room: room, p_spot: spot, p_photo: null, p_thumb: null }); }

// ---- labels to print ---- 2 × 4 inches, ten to a page. The code opens this place; only somebody already in the family sees what's there.
let picked = null, pickedFor = null;
function labelsPage(id) {
  if (!picked || pickedFor !== id) { pickedFor = id; picked = new Set(id && place(id) ? [id] : D.places.map((p) => p.id)); }
  const rooms = [...new Set(D.places.map((p) => p.room))], on = rooms.flatMap((r) => D.places.filter((p) => p.room === r && picked.has(p.id)).sort((x, y) => spotOrder(x.spot, y.spot))), base = location.origin + location.pathname + '#place-';
  const one = (p) => { const h = holder(p.spot), big = h.name || p.spot || p.room, small = [big === p.room ? '' : p.room, h.name ? h.rest : ''].filter(Boolean).join(', '); return `<div class="lb">${qrSVG(base + p.id)}<div><b class="${big.length > 26 ? 'l3' : big.length > 13 ? 'l2' : ''}">${esc(big)}</b>${small ? `<span>${esc(small)}</span>` : ''}<small>Scan to see what's inside</small></div></div>`; };
  const pages = []; for (let i = 0; i < on.length; i += 10) pages.push(on.slice(i, i + 10));
  $('app').innerHTML = `<div class="noprint">${hero('Print labels', '', id && place(id) ? 'place-' + id : 'rooms')}<main class="wrap" style="padding-bottom:20px"><p>Tape one on each bin or shelf. Point a phone's camera at it to see what's inside.</p><p class="hint" style="margin-top:6px">Use plain paper and cut them out, or 2 × 4 inch label sheets (Avery 5163, ten on a page). Print at 100% size.</p>
    ${rooms.map((r) => { const ps = D.places.filter((p) => p.room === r).sort((x, y) => spotOrder(x.spot, y.spot)); return `<h2 class="lab">${esc(r)}</h2><div class="chips">${ps.map((p) => `<button data-lab="${p.id}" aria-pressed="${picked.has(p.id)}">${esc(p.spot || p.room)}</button>`).join('')}</div>`; }).join('')}
    <div class="row"><button class="alt" data-lab="${on.length === D.places.length ? 'none' : 'all'}">${on.length === D.places.length ? 'Clear all' : 'Choose all'}</button><button class="go" data-print ${on.length ? '' : 'disabled'}>Print ${on.length ? many(on.length, 'label') : 'labels'}</button></div></main></div>
    <div class="sheets">${pages.map((g) => `<div class="sheet">${g.map(one).join('')}</div>`).join('')}</div>`;
}

// ---- a whole bin moved ----
async function moveAll(p) {
  const h = holder(p.spot), bin = h.name && !splitSpot(roomNamed(p.room)?.furn, p.spot).piece, what = bin ? h.name : p.spot || p.room, n = inside(p.id).length;
  const d = dlg(`<form><h2>Where is “${esc(what)}” now?</h2><p class="hint" style="margin-top:4px">${n ? `${n === 1 ? 'The 1 thing' : `All ${n} things`} in it will move too.` : 'Nothing is in it yet.'}</p><div id="wb"></div>
    <div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">Move it</button></div>${n && D.places.length > 1 ? '<button type="button" class="link" data-in style="margin-top:8px">Put the things in another saved place instead</button>' : ''}</form>`);
  const wb = whereBox($('wb'), p.room, bin ? h.rest : p.spot);
  d.onclose = null;
  const into = async (to) => { let spare; if (await act(async () => { spare = await rpc('join_places', { p_from: p.id, p_to: to.id }); }, `Moved to ${label(to)}`)) { if (spare) dropPhotos([spare]); shut(); goTo('place-' + to.id); } };
  d.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const s = b.dataset; if ('x' in s) shut();
    else if ('in' in s) d.innerHTML = `<h2>Put everything where?</h2><p class="hint" style="margin-top:4px">“${esc(label(p))}” will be taken off your list.</p><div class="pick" style="max-height:55vh">${D.places.filter((x) => x.id !== p.id).map((x) => `<button data-into="${x.id}">${pic(x)}<span>${esc(label(x))}</span></button>`).join('')}</div><div class="row"><button class="alt" data-x>Cancel</button></div>`;
    else if (s.into) into(place(s.into));
  };
  d.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); const v = wb.get(); if (needRoom(v)) return; const r = v.room, s = (bin ? spotOf(h.name, v.spot) : v.spot).slice(0, 90);
    const same = D.places.find((x) => x.id !== p.id && x.room.toLowerCase() === r.toLowerCase() && x.spot.toLowerCase() === s.toLowerCase());
    if (same) { if (await ask('You already have that place', `“${label(same)}” is saved already. Put everything together there?`, 'Put together', false)) into(same); return; }
    if (await act(() => rpc('place', { p_id: p.id, p_room: r, p_spot: s, p_photo: null, p_thumb: null }), 'Moved')) { shut(); render(); if (p.photo) toast('Moved. If the photo shows the old spot, take a new one.'); }
  };
}
const SHELF = `<svg class="shelf" viewBox="0 0 430 190" aria-hidden="true"><path d="M10 176h410M10 92h410" stroke="#1b2733" stroke-width="10" stroke-linecap="round"/><g stroke="#1b2733" stroke-width="5" stroke-linejoin="round"><path d="M34 34h92v53H34z" fill="#0b7a75"/><path d="M28 24h104v14H28z" fill="#12a39c"/><path d="M160 46h70v41h-70z" fill="#fff"/><path d="M252 87V40l30-18 30 18v47z" fill="#ff7f50"/><circle cx="364" cy="62" r="25" fill="#fff"/><path d="M40 118h120v53H40z" fill="#e9a15b"/><path d="M40 118h120l-14-14H54z" fill="#f3b878"/><path d="M190 110h34v61h-34zM224 122h28v49h-28z" fill="#5b8def"/><path d="M284 118h112v53H284z" fill="#fff"/></g><path d="M56 52h48v16H56zM66 138h68v16H66zM306 138h68v14h-68z" fill="#1b2733"/><circle cx="340" cy="144" r="34" fill="none" stroke="#1b2733" stroke-width="9"/><path d="m365 168 22 18" stroke="#1b2733" stroke-width="13" stroke-linecap="round"/></svg>`;
let mode = '';
function start() {
  if (where().startsWith('place-')) { put('foundIt.go', { id: where().slice(6), at: Date.now() }); if (!mode) mode = 'join'; }
  const m = /^join-([A-Za-z0-9-]+)$/.exec(where()); if (m && !mode) mode = 'join';
  const code = m ? m[1].toUpperCase() : '', me = esc(get('foundIt.me') || '');
  $('app').innerHTML = `<div class="start"><div class="wrap" style="width:100%">${SHELF}<h1>Found It</h1><p class="sub">Save where you put things. Later, search and see the exact shelf.</p>
    ${where().startsWith('place-') ? '<p class="note" style="text-align:left">You scanned a label. Join its family with their code to see what\'s inside.</p>' : ''}
    ${mode === 'new' ? `<form class="card" data-form="new"><label for="fam" style="margin-top:0">What should we call your family?</label><input class="f" id="fam" maxlength="40" placeholder="The Millers" autocomplete="off"><label for="me">Your first name</label><input class="f" id="me" maxlength="30" value="${me}" autocomplete="given-name"><div class="row"><button class="go">Create our family</button><button type="button" class="alt" data-mode="">Back</button></div></form>`
    : mode === 'join' ? `<form class="card" data-form="join"><label for="code" style="margin-top:0">Family code</label><input class="f" id="code" value="${esc(code)}" placeholder="ABCD-2345" maxlength="12" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" style="text-transform:uppercase;letter-spacing:2px;font-weight:700"><label for="me">Your first name</label><input class="f" id="me" maxlength="30" value="${me}" autocomplete="given-name"><div class="row"><button class="go">Join</button><button type="button" class="alt" data-mode="">Back</button></div></form>`
    : `<div class="card"><button class="go" data-mode="new" style="width:100%">Start our family</button><button class="alt" data-mode="join" style="width:100%;margin-top:10px">Join with a code</button><p class="hint" style="margin-top:12px">Free, with no email or password.</p></div>`}</div></div>`;
}

// ---- pop-ups ----
function dlg(html, big) { const d = $('dlg'); d.className = big ? 'big' : ''; d.innerHTML = html; if (!d.open) d.showModal(); return d; }
const shut = () => { if ($('dlg').open) $('dlg').close(); };
function ask(title, text, yes, bad = true) { return new Promise((ok) => { const d = dlg(`<h2>${esc(title)}</h2><p style="margin-top:8px">${esc(text)}</p><div class="row"><button class="alt" data-x="0">Cancel</button><button class="${bad ? 'alt warn' : 'go'}" data-x="1">${esc(yes)}</button></div>`); d.onclick = (e) => { const x = e.target.dataset?.x; if (x == null) return; d.onclick = null; d.onclose = null; d.close(); ok(x === '1'); }; d.onclose = () => ok(false); }); }
function askText(title, value, max, go) { return new Promise((ok) => { const d = dlg(`<form><h2>${esc(title)}</h2><input class="f" id="ans" maxlength="${max}" value="${esc(value)}" aria-label="${esc(title)}" style="margin-top:12px"><div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">${esc(go)}</button></div></form>`); d.querySelector('form').onsubmit = (e) => { e.preventDefault(); const v = $('ans').value.trim(); if (!v) return; d.onclose = null; d.close(); ok(v); }; d.querySelector('[data-x]').onclick = () => d.close(); d.onclose = () => ok(null); }); }

// New or changed place. Resolves to its id.
function placeForm(p) {
  return new Promise((done) => {
    let ph = null, gone = false;
    const d = dlg(`<form><h2>${p ? 'Change this place' : 'A new place'}</h2><div id="wb"></div>
      <label>Photo <i>(optional, not needed if the words are clear)</i></label><div id="pv"></div><div class="row"><button type="button" class="alt" data-ph="cam">Take a photo</button><button type="button" class="alt" data-ph="lib">Choose a photo</button></div>
      <div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">Save</button></div></form>`);
    const view = () => { const s = ph?.thumb || (!gone && p?.thumb); $('pv').innerHTML = s ? `<div style="display:flex;gap:10px;align-items:center"><img class="pic" style="width:120px;height:90px" src="${esc(s)}" alt="The photo"><button type="button" class="link warn" data-nop>Remove photo</button></div>` : ''; };
    const wb = whereBox($('wb'), p?.room || room, p?.spot || ''); view(); let finished = false; const end = (v) => { if (finished) return; finished = true; d.onclick = null; d.onclose = null; if (d.open) d.close(); done(v); };
    d.onclose = () => end(null);
    d.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if ('x' in b.dataset) end(null); else if ('nop' in b.dataset) { ph = null; gone = true; view(); } else if (b.dataset.ph) { const f = await choose(b.dataset.ph); if (f) { try { ph = await shrink(f); gone = false; view(); } catch (x) { toast('That photo couldn\'t be opened. Try another one.'); } } }
    };
    d.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); const v = wb.get(), r = v.room, s = v.spot; if (needRoom(v)) return;
      const go = d.querySelector('.go'); go.disabled = true; go.textContent = 'Saving…'; let id = null, up = null;
      const ok = await act(async () => {
        try { if (ph) up = await sendPhoto(ph); id = await rpc('place', { p_id: p?.id || null, p_room: r, p_spot: s, p_photo: up || (gone ? '' : null), p_thumb: up ? ph.thumb : null }); } catch (x) { if (up) dropPhotos([up]); if (x.say) { toast(x.say); } throw x; }
        if (p?.photo && (up || gone)) dropPhotos([p.photo]);
      });
      if (ok) end(id); else { go.disabled = false; go.textContent = 'Save'; if (ph && (await rpc('room').catch(() => 'ok')) !== 'ok') toast('There\'s no space for more photos. You can save without one.'); }
    };
  });
}
// Put things away: what, then where.
async function addForm(name = '', at = null, kind = '') {
  const lastP = place(get('foundIt.last')), init = at || (lastP ? { room: lastP.room, spot: lastP.spot } : { room: '', spot: '' });
  const d = dlg(`<form><h2>Put something away</h2><label for="nm">What is it? <i>(one on each line)</i></label><textarea class="f" id="nm" rows="2" placeholder="Ice skates">${esc(name)}</textarea><div class="chips" id="ak" style="margin-top:10px">${[['', 'Thing'], ['book', '📚 Book'], ['game', '🎲 Game']].map(([k, n]) => `<button type="button" data-ak="${k}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div><div id="wb"></div><label for="nt">Note <i>(optional)</i></label><input class="f" id="nt" maxlength="200" placeholder="Size 6, black bag" autocomplete="off">
    <div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">Save</button></div></form>`);
  const wb = whereBox($('wb'), init.room, init.spot); d.onclose = null; if (!name) $('nm').focus();
  d.onclick = (e) => { const k = e.target.closest('[data-ak]')?.dataset.ak; if (k != null) { kind = k; $('ak').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ak === kind)); } if (e.target.closest('[data-x]')) shut(); };
  d.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); const names = $('nm').value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 60), v = wb.get(); if (!names.length) { $('nm').focus(); toast('What are you putting away?'); return; } if (needRoom(v)) return; let id;
    if (await act(async () => { id = await placeAt(v.room, v.spot); await rpc('add_more', { p_place: id, p_items: names.map((n) => ({ name: n, note: $('nt').value, kind })) }); }, names.length > 1 ? `Saved ${names.length} things` : 'Saved')) { put('foundIt.last', id); shut(); q = ''; render(); }
  };
}

// ---- say a list ---- the phone turns speech into words, list.js turns the words into rooms, shelves and things, and nothing is saved until it has been looked over
const Heard = window.SpeechRecognition || window.webkitSpeechRecognition;
let T = null; // what is being logged now: { secs: [{ room, furn, spot, things }], at, pre }
const mineNow = () => D.items.map((i) => i.name);
const sameSec = (a, b) => a.room.toLowerCase() === b.room.toLowerCase() && spotName(a).toLowerCase() === spotName(b).toLowerCase();
const count = (secs) => secs.reduce((n, s) => n + s.things.length, 0);
function merged(live) { // the list so far, plus what is being said right now
  const secs = T.secs.map((s) => ({ ...s, things: [...s.things] }));
  for (const s of live) { const had = secs.find((x) => sameSec(x, s)); if (!had) secs.push({ ...s, things: [...s.things] }); else for (const t of s.things) if (!had.things.some((x) => x.toLowerCase() === t.toLowerCase())) had.things.push(t); }
  return secs;
}
const read = (text) => readList(text, mineNow(), T.at, roomList());
const stash = () => { try { sessionStorage.setItem('foundIt.said', JSON.stringify(T)); } catch (e) { /* */ } }; // so a call or a reload doesn't lose the list
function take(text) { if (!T || !text.trim()) return; const r = read(text); T.secs = merged(r.secs); T.at = r.at; stash(); }
const dropDraft = () => { T = null; try { sessionStorage.removeItem('foundIt.said'); } catch (e) { /* */ } };
// ---- the microphone ---- a phone has one, and it takes a moment to let go. A new session on top of an old one hears nothing, so there is only ever one, and one that hangs is replaced.
let micNow = null, micOK = false, noMic = false, fails = 0, waiting = [];
const letGo = (r) => { if (micNow === r) { micNow = null; waiting.splice(0).forEach((f) => f()); } };
const freeMic = () => (micNow ? new Promise((ok) => { const r = micNow; setTimeout(() => letGo(r), 1000); waiting.push(ok); try { r.abort(); } catch (e) { letGo(r); } }) : null);
// One session: text(so far) while it hears, ready() once it's on, end(why) exactly once
function hear({ go: text, ready, end, long = true }) {
  let r = null, over = false, on = false, why = '', heard = false, t1 = 0, t2 = 0;
  const fin = (w) => { clearTimeout(t1); clearTimeout(t2); if (!over) { over = true; end(w); } }, drop = (w) => { why = w; const me = r; try { me.abort(); } catch (e) { /* */ } setTimeout(() => { letGo(me); fin(w); }, 700); };
  const run = () => {
    if (over) return; const me = r = micNow = new Heard(); r.lang = navigator.language || 'en-US'; r.continuous = long; r.interimResults = true;
    r.onstart = r.onaudiostart = () => { micOK = true; noMic = false; fails = 0; clearTimeout(t1); if (!on && !over) { on = true; ready?.(); } };
    r.onspeechstart = () => { if (!heard) { clearTimeout(t2); t2 = setTimeout(() => { if (!heard && !over) drop('stuck'); }, 5000); } }; // somebody is talking and no words come
    r.onresult = (e) => { micOK = heard = true; clearTimeout(t1); clearTimeout(t2); if (!over) text(joinHeard(Array.from(e.results, (x) => x[0]?.transcript || ''))); };
    r.onerror = (e) => { why ||= e.error; }; r.onend = () => { letGo(me); fin(why); };
    if (micOK) t1 = setTimeout(() => { if (!on && !over) drop('stuck'); }, 2500); // not the first time: then the phone may be asking for permission
    try { r.start(); } catch (e) { letGo(me); fin(e.name === 'InvalidStateError' ? 'stuck' : 'broken'); }
  };
  try { if (window.speechSynthesis?.speaking) speechSynthesis.cancel(); } catch (e) { /* */ }
  const w = freeMic(); if (w) w.then(run); else run(); // straight away when it can, since some phones only allow it during the tap
  return {
    stop() { if (over) return; if (!r) { fin(''); return; } const me = r; try { me.stop(); } catch (e) { letGo(me); fin(''); return; } setTimeout(() => { if (micNow === me) try { me.abort(); } catch (e) { letGo(me); } fin(''); }, 1500); },
    kill() { over = true; clearTimeout(t1); clearTimeout(t2); if (micNow === r && r) try { r.abort(); } catch (e) { letGo(r); } }, // it still says when it has let go
  };
}
// Listening for a list. Phones stop by themselves after a pause, so it starts again until the person taps Stop.
let ear = null;
function listen(show, over, sink = take) {
  const me = ear = { on: true, text: '', done: null, ready: false, h: null }; let quiet = 0, bad = 0;
  me.finish = (why) => { if (ear !== me) return; ear = null; clearTimeout(me.t); if (['broken', 'not-allowed', 'service-not-allowed'].includes(why)) { if (micOK && !fails++) why = 'pause'; else { noMic = true; micOK = false; } } over(why); me.done?.(); };
  const go = () => {
    if (ear !== me) return; const began = Date.now(); me.live = true;
    me.h = hear({ go: (t) => { me.text = t; if (ear === me) show(t); }, ready: () => { if (ear === me && !me.ready) { me.ready = true; show(''); } }, end: (why) => {
      me.live = false; if (ear !== me) return; const got = me.text; me.text = ''; sink(got); show(''); if (!me.on) { me.finish(''); return; }
      if (['not-allowed', 'service-not-allowed', 'network', 'language-not-supported'].includes(why) || (!micOK && ['audio-capture', 'broken'].includes(why))) { me.finish(why); return; }
      if (got) quiet = bad = 0; else if (['aborted', 'stuck', 'audio-capture', 'broken'].includes(why) || Date.now() - began < 1000) bad++; else { quiet++; bad = 0; }
      if (bad >= 5) me.finish('broken'); else if (quiet >= 4) me.finish('quiet'); else me.t = setTimeout(go, bad ? 300 * bad : 120);
    } });
  };
  go();
}
function hush(keepIt = true) { // stop, and wait a moment for the last words
  const me = ear; if (!me) return Promise.resolve(); me.on = false; clearTimeout(me.t); if (!keepIt) { ear = null; me.h?.kill(); return Promise.resolve(); }
  return new Promise((ok) => { me.done = ok; if (me.live) me.h.stop(); else me.finish(''); });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (ear) hush(); else if (endAsk) endAsk(); } }); // a phone cuts the microphone off in the background
const hearing = (live) => (live ? '“' + live.replace(/,,/g, ',').slice(-90) + '”' : ear?.ready ? 'Listening…' : 'One second…');
const WHY = { pause: 'The microphone paused. Tap to keep going.', quiet: 'It went quiet, so I stopped listening.', network: 'Listening needs an internet connection.' };
function talk(pre = null, inRoom = '', inSpot = '') {
  if (offline) { toast('No connection right now. Try again when you\'re back online.'); return; }
  if (T && !count(T.secs)) T = null;
  if (!T) { let old = null; try { old = JSON.parse(sessionStorage.getItem('foundIt.said')); } catch (e) { /* */ } T = old && count(old.secs) ? old : { secs: [], at: {}, pre }; }
  T.pre = pre; const p = place(pre); if (p) { const s = splitSpot(roomNamed(p.room)?.furn, p.spot); T.at = { room: p.room, furn: s.piece, spot: s.piece ? low(s.part || s.other) : p.spot }; } else if (inRoom) { const s = splitSpot(roomNamed(inRoom)?.furn, inSpot); T.at = { room: inRoom, furn: s.piece, spot: s.piece ? low(s.part || s.other) : inSpot }; }
  let typing = !Heard || noMic, note = ''; const knows = D.items.length > 0 || get('foundIt.talked'); put('foundIt.talked', 1);
  const d = dlg('<div id="tk"></div>'); d.className = 'talk';
  const where = (s) => [s.room ? roomText(s.room) : 'Which room?', spotName(s)].filter(Boolean).join(' › ');
  const unsure = (s) => { const rm = roomNamed(s.room); if (!s.room) return ''; if (!rm) return 'new room'; const k = kindOf((s.spot || '').replace(/\s*\d+$/, '').split(' ').pop()); return !s.furn && k && rm.furn.filter((f) => kindsOf(f).includes(k)).length > 1 ? 'on which one?' : ''; };
  const old = (t) => { const i = D.items.find((x) => x.name.toLowerCase() === t.toLowerCase()); return i ? label(place(i.place)) : ''; };
  const secHTML = (secs, live) => secs.map((s, i) => `<section class="sec"><button class="tag ${s.room ? '' : 'ask'}" data-sec="${i}" ${live ? 'tabindex="-1"' : ''}>${esc(where(s))}${unsure(s) ? `<i>${unsure(s)}</i>` : ''}</button><div class="things">${s.things.map((t, j) => `<button data-th="${i},${j}">${esc(t)}${old(t) ? `<small>also in ${esc(old(t))}</small>` : ''}</button>`).join('') || '<span class="hint">Nothing here yet</span>'}</div></section>`).join('');
  const draw = (live = '') => {
    const secs = live ? merged(read(live).secs) : T.secs, n = count(secs), on = !!ear, box = $('list'), keepAt = d.scrollTop;
    if (on && $('heard')) { box.innerHTML = secHTML(secs, true); $('heard').textContent = hearing(live); $('tk').querySelector('[data-a=save]').hidden = !n; box.lastElementChild?.scrollIntoView({ block: 'nearest' }); return; }
    $('tk').innerHTML = `<h2>${on ? 'Listening' : n ? `${n} ${n === 1 ? 'thing' : 'things'} so far` : 'Say what you have'}</h2>
      ${on ? `<p class="heard" id="heard" aria-live="off">${hearing('')}</p>${knows || n ? '' : EG1}` : n ? '<p class="hint" style="margin-top:4px">Tap anything to fix it. Nothing is saved yet.</p>' : ''}
      ${note ? `<p class="note">${note}</p>` : ''}
      <div id="list">${secHTML(secs, on)}</div>
      ${typing && !on ? `<label for="ty">${Heard ? 'Type your list' : 'Tap here, then the microphone on your keyboard'}</label><textarea class="f" id="ty" rows="3" placeholder="Hall closet, top shelf: hats, scarves"></textarea><div class="row"><button class="${n ? 'alt' : 'go'}" data-a="read">Add to the list</button></div>` : ''}
      <div class="foot">${on ? `<button class="go stop" data-a="stop"><i></i> Stop</button><button class="go" data-a="save" ${n ? '' : 'hidden'}>Save</button>` : `${Heard ? `<button class="${n ? 'alt' : 'go'}" data-a="talk">${ICON.mic} ${n ? 'Say more' : 'Start talking'}</button>` : ''}${n ? `<button class="go" data-a="save">Save ${n === 1 ? 'it' : 'all ' + n}</button>` : ''}`}</div>
      ${on ? '<div class="row small"><button class="link" data-a="type">Type it instead</button><button class="link" data-a="x">Close</button></div>' : `<div class="row small">${Heard && !typing ? '<button class="link" data-a="type">Type it instead</button>' : ''}${T.secs.length ? '<button class="link warn" data-a="clear">Start over</button>' : ''}<button class="link" data-a="x">${n ? 'Finish later' : 'Close'}</button></div>`}`;
    d.scrollTop = on ? d.scrollHeight : keepAt;
  };
  const EG1 = '<p class="hint" style="margin-top:8px">Say the shelf, then what\'s on it: “Top shelf, tent, sleeping bags. Middle shelf, ice skates.”</p>';
  const over = (why) => {
    const mic = 'Or tap the box below and use the microphone on your keyboard.'; if (why && !WHY[why]) typing = true;
    note = WHY[why] || { 'not-allowed': `Found It isn't allowed to use the microphone. You can allow it in your browser's settings. ${mic}`, 'audio-capture': `I can't find a microphone. ${mic}` }[why] || (why ? `Listening doesn't work in this app or browser. ${mic}` : '');
    if (d.open && T) { draw(); if (why && !WHY[why]) $('ty')?.scrollIntoView({ block: 'center' }); }
  };
  d.onclose = () => { hush(false); d.className = ''; d.onclick = null; };
  const start = () => { note = ''; if (!Heard) return; listen((t) => { if (T && d.open) draw(t); }, over); draw(); };
  // fix one thing: reword, split, join, move or remove
  const fixThing = (i, j) => {
    const s = T.secs[i], t = s.things[j], w = t.split(' ');
    $('tk').innerHTML = `<form><h2>Fix this</h2><input class="f" id="fx" maxlength="80" value="${esc(t)}" aria-label="What is it?" autocomplete="off" style="margin-top:12px">
      ${w.length > 1 ? `<label>Is it two things? Tap where to split</label><div class="cut">${w.map((x, k) => `${k ? `<button type="button" data-cut="${k}" aria-label="Split before ${esc(x)}">✂</button>` : ''}<span>${esc(x)}</span>`).join('')}</div>` : ''}
      ${j ? `<div class="row"><button type="button" class="alt" data-join>Join with “${esc(s.things[j - 1])}”</button></div>` : ''}
      ${T.secs.length > 1 ? `<label for="mv">Where is it?</label><select class="f" id="mv">${T.secs.map((x, k) => `<option value="${k}" ${k === i ? 'selected' : ''}>${esc(where(x))}</option>`).join('')}</select>` : ''}
      <div class="row"><button type="button" class="alt warn" data-rm>Remove</button><button class="go">Done</button></div></form>`; d.scrollTop = 0;
    const back = () => { stash(); draw(); }, f = $('tk').querySelector('form');
    f.onsubmit = (e) => { e.preventDefault(); const v = $('fx').value.trim(), to = +($('mv')?.value ?? i); s.things.splice(j, 1, ...(v && to === i ? [v] : [])); if (v && to !== i) T.secs[to].things.push(v); back(); };
    f.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const c = b.dataset; const up = (x) => x[0].toUpperCase() + x.slice(1); if (c.cut) { s.things.splice(j, 1, w.slice(0, c.cut).join(' '), up(w.slice(c.cut).join(' '))); back(); } else if ('join' in c) { s.things.splice(j - 1, 2, s.things[j - 1] + ' ' + t.toLowerCase()); back(); } else if ('rm' in c) { s.things.splice(j, 1); back(); } };
  };
  const fixPlace = (i) => {
    const s = T.secs[i], blank = T.secs.filter((x) => !x.room).length;
    $('tk').innerHTML = `<form><h2>Where is this?</h2><p class="hint" style="margin-top:4px">${esc(s.things.slice(0, 4).join(', '))}${s.things.length > 4 ? '…' : ''}</p><div id="wb"></div>${blank > 1 && !s.room ? `<p class="hint" style="margin-top:8px">This room is used for all ${blank} places that don't have one.</p>` : ''}
      <div class="row"><button type="button" class="alt" data-b>Back</button><button class="go">Done</button></div></form>`; d.scrollTop = 0;
    const f = $('tk').querySelector('form'), wb = whereBox($('wb'), roomNamed(s.room)?.name || s.room, spotName(s));
    f.onclick = (e) => { if (e.target.closest('[data-b]')) draw(); };
    f.onsubmit = (e) => { e.preventDefault(); const v = wb.get(); if (needRoom(v)) return; const was = !s.room, here = sameSec(s, { room: T.at.room || '', furn: T.at.furn || '', spot: T.at.spot || '' }), t = splitSpot(roomNamed(v.room)?.furn, v.spot); s.room = v.room; s.furn = t.piece; s.spot = t.piece ? low(t.part || t.other) : v.spot; if (was) for (const x of T.secs) x.room ||= v.room; if (here) T.at = { room: s.room, furn: s.furn, spot: s.spot }; else if (!T.at.room) T.at.room = v.room; const all = T.secs; T.secs = []; T.secs = all.reduce((o, x) => { T.secs = o; return merged([x]); }, []); stash(); draw(); };
  };
  const save = async (b) => {
    T.secs = T.secs.filter((s) => s.things.length); const none = T.secs.findIndex((s) => !s.room); if (none >= 0) { fixPlace(none); toast('Which room is this in?'); return; }
    b.disabled = true; b.textContent = 'Saving…'; const total = count(T.secs), spots = T.secs.length, oneRoom = new Set(T.secs.map((s) => s.room.toLowerCase())).size === 1; let last = null, some = false;
    const ok = await act(async () => {
      const made = [], newFurn = new Set(); // furniture that was only mentioned is added to the room, to be filled in later
      while (T.secs.length) { // one place at a time, and each is crossed off once saved, so trying again never saves it twice
        const s = T.secs[0], sp = spotName(s); let id = matchPlace([...D.places, ...made], s.room, sp)?.id;
        if (!id) { id = await rpc('place', { p_id: null, p_room: s.room, p_spot: sp, p_photo: null, p_thumb: null }); made.push({ id, room: s.room, spot: sp }); }
        await rpc('add', { p_place: id, p_names: s.things, p_note: '' }); if (s.furn && !roomNamed(s.room)?.furn.some((f) => f.name.toLowerCase() === s.furn.toLowerCase()) && !newFurn.has(s.room + s.furn)) { newFurn.add(s.room + s.furn); await rpc('house', { p_do: 'piece', p_room: s.room, p_arg: { name: cap(s.furn), kind: '', count: 0, first: 'top' } }); } last = id; some = true; T.secs.shift();
      }
    });
    if (!ok) { if (some) { await load().catch(() => {}); render(); } stash(); draw(); return; }
    put('foundIt.last', last); dropDraft(); q = ''; room = (oneRoom && place(last)?.room) || ''; render();
    d.onclose = null; d.className = ''; dlg(`<h2>Saved ${total} ${total === 1 ? 'thing' : 'things'}</h2><p style="margin-top:8px">${spots === 1 ? `They're in ${esc(label(place(last)))}.` : `They're sorted into ${spots} places.`} Search for any of them to see where it is.</p><div class="row"><button class="go" data-more>${ICON.mic} Another spot</button><button class="alt" data-x>Done</button></div>`);
    d.onclick = (e) => { const c = e.target.closest('button')?.dataset; if (!c) return; if ('more' in c) { d.onclick = null; talk(null, place(last)?.room || ''); } else shut(); };
  };
  d.onclick = async (e) => {
    let b = e.target.closest('button'); if (!b || b.closest('form')) return; const a = b.dataset.a;
    if (b.dataset.th || b.dataset.sec) { if (ear) { await hush(); return; } if (b.dataset.sec) fixPlace(+b.dataset.sec); else fixThing(...b.dataset.th.split(',').map(Number)); } else if (a === 'talk') start(); else if (a === 'stop') { b.disabled = true; await hush(); }
    else if (a === 'type') { typing = true; if (ear) await hush(); note = ''; draw(); $('ty').focus(); } else if (a === 'read') { const v = $('ty').value; if (!v.trim()) { $('ty').focus(); return; } take(v); note = ''; draw(); } else if (a === 'clear') { if (count(T.secs) > 3 && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to clear it all'; return; } const pr = T.pre, pl = place(pr); dropDraft(); T = { secs: [], at: pl ? { room: pl.room, furn: '', spot: pl.spot } : inRoom ? { room: inRoom, furn: '', spot: inSpot } : {}, pre: pr }; note = ''; draw(); }
    else if (a === 'save') { if (ear) { b.disabled = true; await hush(); if (!T || !count(T.secs)) return; draw(); b = $('tk').querySelector('[data-a=save]'); } if ($('ty')?.value.trim()) { take($('ty').value); draw(); toast('I added what was in the box. Check it, then save.'); return; } save(b); } else if (a === 'x') { if (!count(T.secs)) dropDraft(); shut(); }
  };
  if (typing) draw(); else start(); // tapping the button was asking to talk
}
function itemForm(i) {
  const p = place(i.place);
  const d = dlg(`${i.kind ? `<div class="bk">${LB.cover(i, 'large')}<div><h2>${esc(i.name)}</h2>${i.info?.by ? `<p class="hint">${esc(i.info.by)}</p>` : ''}${tag(p)}</div></div>` : `<h2>${esc(i.name)}</h2>${tag(p)}`}${lent(i)}${i.note ? `<p style="margin-top:8px">${esc(i.note)}</p>` : ''}${i.lent && i.care?.due ? KP.badges({ ...i, care: { due: i.care.due } }) : ''}${KP.itemChips(i)}${i.info?.unsure || i.info?.gone ? `<p class="hint" style="margin-top:8px">${i.info.gone ? 'Not in the newest photo of this place.' : 'Claude wasn\'t sure about this one.'}</p>` : ''}<div style="margin-top:12px">${p.photo ? `<button class="photo" data-photo="${p.id}"><img class="blur" src="${esc(p.thumb || '')}" alt=""><span>Tap to see the photo</span></button>` : drawPlace(p)}</div>
    <p class="hint" style="margin-top:10px">Saved ${day(i.at)}${i.by ? ` by ${esc(i.by)}` : ''}</p><div class="row"><button class="go" data-a="move">Move it</button><button class="alt" data-a="edit">Edit</button></div><div class="row"><button class="alt" data-a="map">Show me where</button><button class="alt" data-a="place">See everything there</button><button class="alt warn" data-a="del">Delete</button></div><div class="row">${i.kind === 'book' ? '<button class="alt" data-a="look">Look it up</button>' : ''}<button class="alt" data-a="${i.lent ? 'back' : 'lend'}">${i.lent ? 'It\'s back' : 'Lend it'}</button><button class="alt" data-a="x">Close</button></div>`);
  const reopen = (x) => { render(); if (x) itemForm(x); else shut(); };
  d.onclose = null;
  d.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a;
    if (b.dataset.photo) showPhoto(b); else if (a === 'x') shut(); else if (a === 'map') { shut(); goTo(roomLink(p.room, p.spot)); } else if (a === 'place') { shut(); goTo('place-' + p.id); }
    else if (a === 'del') { if (await ask(`Delete “${i.name}”?`, 'It will be gone for your whole family.', 'Delete')) if (await act(() => rpc('item_delete', { p_id: i.id }), 'Deleted')) render(); }
    else if (a === 'back') { if (await act(() => rpc('lend', { p_id: i.id, p_to: '' }), `Good. It goes ${spoken(p)}.`)) { shut(); render(); } }
    else if (a === 'lend') KP.lendForm(i, reopen); else if (['low', 'date', 'out'].includes(a)) KP.itemTap(a, i, reopen);
    else if (a === 'look') { const b1 = await LB.choose(i); if (b1 && await act(async () => { if (b1.name !== i.name) await rpc('item', { p_id: i.id, p_place: i.place, p_name: b1.name, p_note: i.note }); await rpc('item_info', { p_id: i.id, p_kind: 'book', p_info: { by: b1.by, cover: b1.cover, seen: true } }); }, 'Saved')) render(); const now = D.items.find((x) => x.id === i.id); if (now) itemForm(now); }
    else if (a === 'edit') { d.innerHTML = `<form><h2>Edit</h2><label for="en">What is it?</label><input class="f" id="en" maxlength="80" value="${esc(i.name)}"><label for="et">Note</label><input class="f" id="et" maxlength="200" value="${esc(i.note)}"><label for="ek">It's a</label><select class="f" id="ek">${[['', 'Thing'], ['book', 'Book'], ['game', 'Board game']].map(([k, n]) => `<option value="${k}" ${k === (i.kind || '') ? 'selected' : ''}>${n}</option>`).join('')}</select><label for="eb">Author <i>(books)</i></label><input class="f" id="eb" maxlength="120" value="${esc(i.info?.by || '')}"><div class="row"><button type="button" class="alt" data-a="x">Cancel</button><button class="go">Save</button></div></form>`; d.querySelector('form').onsubmit = async (x) => { x.preventDefault(); if (!$('en').value.trim()) return; const k = $('ek').value, info = k === 'book' ? { ...i.info, unsure: false, gone: false, by: $('eb').value.trim(), ...($('en').value.trim() !== i.name ? { cover: 0, seen: false } : {}) } : {}; if (await act(async () => { await rpc('item', { p_id: i.id, p_place: i.place, p_name: $('en').value, p_note: $('et').value }); if (k !== (i.kind || '') || i.info?.unsure || i.info?.gone || (k === 'book' && JSON.stringify(info) !== JSON.stringify(i.info || {}))) await rpc('item_info', { p_id: i.id, p_kind: k, p_info: info }); }, 'Saved')) { shut(); render(); } }; }
    else if (a === 'move') {
      d.innerHTML = `<form><h2>Where is “${esc(i.name)}” now?</h2><div id="wb"></div><div class="row"><button type="button" class="alt" data-a="x">Cancel</button><button class="go">Move it</button></div></form>`; const wb = whereBox($('wb'), p.room, p.spot);
      d.querySelector('form').onsubmit = async (x) => { x.preventDefault(); const v = wb.get(); if (needRoom(v)) return; if (await act(async () => { const to = await placeAt(v.room, v.spot); await rpc('item', { p_id: i.id, p_place: to, p_name: i.name, p_note: i.note }); }, 'Moved')) { shut(); render(); } };
    }
  };
}
async function showPhoto(b) {
  const p = place(b.dataset.photo), s = b.querySelector('span'); if (b.dataset.full) { dlg(`<img src="${b.dataset.full}" alt="Photo of ${esc(label(p))}"><button data-x>Close</button>`, true).onclick = shut; return; }
  s.textContent = 'Getting the photo…';
  try { const u = await fullPhoto(p.photo), im = b.querySelector('img'); im.onload = () => im.classList.remove('blur'); im.src = u; b.dataset.full = u; s.textContent = 'Tap to make it bigger'; } catch (e) { s.textContent = 'Couldn\'t get the photo. Tap to try again.'; }
}

// ---- taps ----
const link = () => `${location.origin}${location.pathname}#join-${D.family.code}`;
$('app').addEventListener('click', async (e) => {
  const area = e.target.closest?.('polygon[data-spot]'); if (area) { shelfSheet(curRoom().name, area.dataset.spot); return; }
  const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
  if (s.save) { KP.saveCopy(s.save).catch((x) => { console.warn(x); toast('That didn\'t work. Please try again.'); }); return; }
  if (s.mode != null) { mode = s.mode; if (!mode && where()) history.replaceState(null, '', location.pathname); start(); } else if (s.go != null) { goTo(s.go); } else if (s.room != null) { room = s.room; $('res').innerHTML = results(); } else if (s.item) itemForm(D.items.find((i) => i.id === s.item)); else if (s.photo) showPhoto(b);
  else if (s.talk != null) talk(s.talk || null); else if (s.talkroom) talk(null, s.talkroom); else if (s.moveall) moveAll(place(s.moveall));
  else if (s.mark) { if (s.to === 'gone' && roomNamed(s.mark)?.furn.length && !await ask(`Remove “${s.mark}”?`, 'The furniture you set up in it goes too.', 'Remove')) return; if (await act(() => rpc('room_mark', { p_room: s.mark, p_state: s.to }), s.to === 'done' ? `${s.mark} is done!` : '')) { if (s.to === 'gone' && where().startsWith('room-')) goTo('rooms'); else render(); } } else if ('pcancel' in s) { B.step = ''; shapePage(); } else if ('pfind' in s) { look().catch((x) => { console.warn(x); if (!B) return; B.step = ''; shapePage(); toast('That photo couldn\'t be read. You can still build it by hand.'); }); } else if (s.ph != null) { B.shot.hint = s.ph; $('app').querySelectorAll('[data-ph]').forEach((y) => y.setAttribute('aria-pressed', y.dataset.ph === s.ph)); }
  else if (where() === 'shape' && B && (s.sk || s.inc || s.dec || s.sx || s.sa || s.st || s.sw != null || s.sm || s.sp || s.sg != null || 'soff' in s || 'ssave' in s)) shapeTap(s);
  else if (s.inc || s.dec || s.unextra || s.setup || s.zf) setupTap(s); else if (s.fl) { A.floors = A.floors.includes(s.fl) ? A.floors.filter((x) => x !== s.fl) : [...A.floors, s.fl]; const y = scrollY; arrangePage(); scrollTo(0, y); } else if ('savearr' in s) saveArrange();
  else if (s.newcloset) { const v = await askText(`A closet in ${the(s.newcloset)}`, `${s.newcloset} closet`, 40, 'Add'); if (v && roomNamed(v)) toast('That name is already taken.'); else if (v && await act(() => rpc('house', { p_do: 'build', p_room: '', p_arg: { rooms: [{ name: v, in: s.newcloset }] } }), 'Added')) render(); } else if (s.at != null) { shelfSheet(curRoom().name, s.at); }
  else if ('newpiece' in s) { const rm = curRoom().name, g = await pieceForm(rm); if (g && await savePieces(rm, g)) render(); } else if ('shape' in s) startShape(curRoom()); else if (s.map) { const rm = curRoom(), f = await choose(s.map); if (f) PM.openMarks({ room: rm.name, file: f }); } else if (s.editmap) { const rm = curRoom(); PM.openMarks({ room: rm.name, map: rm.maps.find((m) => m.id === s.editmap) }); } else if (s.snap) { const rm = curRoom(), f = await choose(s.snap); if (f) { startShape(rm); await openPhoto(f); } } else if ('saypieces' in s) sayPieces(curRoom().name); else if (s.piece) changePiece(curRoom().name, s.piece);
  else if (s.renameroom) { const v = await askText('What should this room be called?', s.renameroom, 40, 'Save'), kids = closetsOf({ name: s.renameroom }); if (v && v !== s.renameroom && await act(async () => { await rpc('house', { p_do: 'rename', p_room: s.renameroom, p_arg: { name: v } }); for (const c of kids) if (shortName(c) !== c.name) await rpc('house', { p_do: 'rename', p_room: c.name, p_arg: { name: `${v} ${low(shortName(c))}`.slice(0, 40) } }); }, 'Renamed')) goTo(roomLink(v)); }
  else if (s.lab) { if (s.lab === 'all') picked = new Set(D.places.map((p) => p.id)); else if (s.lab === 'none') picked = new Set(); else if (!picked.delete(s.lab)) picked.add(s.lab); const y = scrollY; render(); scrollTo(0, y); } else if ('print' in s) print();
  else if (s.new != null) addForm(s.new); else if (s.edit) { await placeForm(place(s.edit)); render(); }
  else if (s.shoot) { const p = place(s.shoot), f = await choose(s.from); if (!f) return; let ph; try { ph = await shrink(f); } catch (x) { toast('That photo couldn\'t be opened. Try another one.'); return; } toast('Saving the photo…'); let why = ''; const ok = await act(async () => { try { const n = await sendPhoto(ph); try { await rpc('place', { p_id: p.id, p_room: p.room, p_spot: p.spot, p_photo: n, p_thumb: ph.thumb }); } catch (x) { dropPhotos([n]); throw x; } } catch (x) { why = x.say || ''; throw x; } }, 'Photo saved'); if (why) toast(why); if (ok) render(); }
  else if (s.kill) { const p = place(s.kill), n = inside(p.id).length; if (await ask(`Delete “${label(p)}”?`, n ? `The ${n === 1 ? '1 thing' : n + ' things'} saved here will be deleted too. To keep them, move them first.` : 'It will be gone for your whole family.', 'Delete')) if (await act(async () => { await rpc('place_delete', { p_id: p.id }); await dropPhotos([p.photo]); }, 'Deleted')) goTo(''); }
  else if ('invite' in s || 'copy' in s) { const text = `Join “${D.family.name}” on Found It, so we can all look up where things are. Code: ${D.family.code}`; if ('invite' in s && navigator.share) { navigator.share({ title: 'Found It', text, url: link() }).catch(() => {}); } else { try { await navigator.clipboard.writeText('invite' in s ? `${text}\n${link()}` : link()); toast('Copied. Paste it in a message.'); } catch (x) { toast('Give them the code shown here.'); } } }
  else if (s.out) { if (await ask(`Take out ${s.name}?`, 'They won\'t see your things any more. Get a new code too, or they can come back with the old one.', 'Take out')) if (await act(() => rpc('manage', { p_do: 'remove', p_arg: s.out }), 'Done')) render(); }
  else if ('rename' in s) { const v = await askText('Rename the family', D.family.name, 40, 'Save'); if (v && await act(() => rpc('manage', { p_do: 'rename', p_arg: v }), 'Saved')) render(); }
  else if ('recode' in s) { if (await ask('Get a new code?', 'The old code and invite links stop working. People already in stay in.', 'New code', false)) if (await act(() => rpc('manage', { p_do: 'code' }), 'New code is ready')) render(); }
  else if ('leave' in s) { const last = D.members.length === 1; if (await ask('Leave this family?', last ? 'You\'re the only one here, so everything saved will be deleted for good.' : 'You can come back with the code.', last ? 'Leave and delete' : 'Leave')) { const ph = last ? [...D.places.map((p) => p.photo), ...mapPhotos(), ...FL.shotFiles()] : []; if (await act(async () => { if (last && (mapPhotos().length || FL.shotFiles().length)) await rpc('map', { p_do: 'clear', p_room: '', p_arg: {} }); await dropPhotos(ph); await rpc('leave'); })) out(); } }
  else if ('wipe' in s) { if (await ask('Delete everything?', `All ${D.items.length} things, every place and every photo, for the whole family. This can't be undone.`, 'Delete it all')) if (await act(async () => { const ph = [...D.places.map((p) => p.photo), ...mapPhotos(), ...FL.shotFiles()]; await rpc('map', { p_do: 'clear', p_room: '', p_arg: {} }); await dropPhotos(ph); await rpc('manage', { p_do: 'delete' }); }, 'Everything is deleted')) out(); }
});
function out() { set(null); mode = ''; q = ''; history.replaceState(null, '', location.pathname); render(); }
$('app').addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target;
  if ('roomNew' in f.dataset) { const v = $('nr').value.trim(), g = zFloors()[Z.step - 1], bag = Z.extra[g] ||= []; if (v && !bag.includes(v)) { bag.push(v); setupPage(); $('nr').focus(); } return; }
  if (f.dataset.add) { const v = $('more').value.trim(); if (!v) return; if (await act(() => rpc('add', { p_place: f.dataset.add, p_names: [v] }), 'Saved')) { put('foundIt.last', f.dataset.add); render(); $('more').focus(); } return; }
  const me = $('me').value.trim(), join = f.dataset.form === 'join', x = (join ? $('code') : $('fam')).value.trim();
  if (!x) { toast(join ? 'Type the family code.' : 'Give your family a name.'); return; } if (!me) { toast('Type your first name.'); $('me').focus(); return; }
  if (busy) return; busy = true; const go = f.querySelector('.go'); go.disabled = true;
  try {
    await signIn(); let r = join ? await rpc('join', { p_code: x, p_me: me }) : await rpc('create', { p_family: x, p_me: me });
    if (r?.error === 'same name') { if (await ask(`Are you the same ${me}?`, `There's already a ${me} in this family. If that's you on another phone, this one takes its place. If not, go back and use a different name.`, 'Yes, that\'s me', false)) r = await rpc('join', { p_code: x, p_me: me, p_same: true }); else r = { error: 'stay' }; }
    if (r?.error) { if (r.error !== 'stay') toast('That code doesn\'t match a family. Check it and try again.'); } else { put('foundIt.me', me); set(r); mode = ''; const g = get('foundIt.go'); put('foundIt.go', null); history.replaceState(null, '', location.pathname + (g && Date.now() - g.at < 36e5 && place(g.id) ? '#place-' + g.id : '')); render(); }
  } catch (err) { console.warn(err); toast(/already in a family/.test(err.message) ? 'This phone is already in a family.' : friendly(err)); if (/already in/.test(err.message)) { await load(); render(); } } finally { busy = false; go.disabled = false; }
});

// ---- start ----
const SHARED = { esc, ICON, D: () => D, offline: () => offline, place, label, tag, lent, many, hero, act, rpc, toast, dlg, shut, ask, askText, choose, shrink, sendPhoto, dropPhotos, fullPhoto, toJpeg, sendPart, chooseMany, itemForm, URL_, goTo, roomLink, roomNamed, roomText, houseList, within, placeAt, addForm, openMarks: PM.openMarks, namesAt: (rm, spot) => { const p = atSpot(rm, spot); return p ? inside(p.id).map((i) => i.name) : []; }, placesIn: (rm) => D.places.filter((p) => p.room.toLowerCase() === rm.toLowerCase() && p.spot).map((p) => p.spot), spotsIn: (rm) => { const x = roomNamed(rm); return [...new Set([...marksOf(x).map((k) => k.s), ...(x?.furn || []).filter((f) => !f.map).flatMap((f) => (parts(f).length ? parts(f).map((n) => spotOf(f.name, n)) : [f.name]))])]; }, pieceAt, drawPiece, search: (t) => searchItems(D, t).items };
PM.setup(SHARED); LB.setup(SHARED); FL.setup(SHARED); KP.setup(SHARED); PM.watchPhotos();
if (D) render();
load().then(() => { if (!$('dlg').open && document.activeElement?.id !== 'q') render(); tidy(); }).catch(() => { render(); toast('Couldn\'t connect. Check your internet.'); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && D && !busy && !$('dlg').open) load().then(() => { if (!$('dlg').open && !['mark', 'bring'].includes(where()) && !['q', 'more', 'lq'].includes(document.activeElement?.id)) render(); }); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
