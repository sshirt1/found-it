// Found It: the whole page. Data comes from the found_it_* functions (database.sql); photos from the private bucket.
import { searchItems, searchLoose } from './search.js';
import { qrSVG } from './qr.js';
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
const label = (p) => (p ? p.room + (p.spot ? ' › ' + p.spot : '') : '');
const tag = (p) => `<span class="tag">${esc(label(p))}</span>`;
const pic = (p) => (p?.thumb ? `<img class="pic" src="${esc(p.thumb)}" alt="">` : `<span class="pic nopic">${ICON.box}</span>`);
const lent = (i) => (i.lent ? `<span class="lent">Lent to ${esc(i.lent)}${i.lentAt ? ', ' + day(i.lentAt) : ''}</span>` : '');
const day = (t) => { const d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };

// ---- talking to the server ----
const SAY = [[/failed to fetch|network|load failed/i, 'No connection right now. Try again when you\'re back online.'], [/too many tries/, 'Too many wrong codes. Try again in an hour.'], [/family is full/, 'That family already has 20 people.'],
  [/too many places/, 'You\'ve reached 300 places. Delete one to add more.'], [/too many things/, 'You\'ve reached 3,000 things. Delete some to add more.'], [/not found/, 'Someone in your family just deleted that.'], [/no family/, 'You\'re no longer in this family.'], [/rate limit/i, 'Too many new people from here at once. Try again in a little while.'], [/owner only/, 'Only the person who runs the family can do that.']];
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
let tt; function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, 3200); }

// ---- photos: made small here (no location data is kept), one per place ----
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('photo')); img.src = url; });
    const draw = (max, w, h) => { const c = document.createElement('canvas'); const k = Math.min(1, max / Math.max(w, h)); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); return c; };
    let blob; for (const [max, ql] of [[1280, 0.72], [1280, 0.55], [1024, 0.5], [800, 0.45]]) { const c = draw(max, img.naturalWidth, img.naturalHeight); blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', ql)); if (blob && blob.size <= 190000) break; }
    let thumb = ''; for (const [max, ql] of [[200, 0.6], [160, 0.5], [110, 0.4]]) { thumb = draw(max, img.naturalWidth, img.naturalHeight).toDataURL('image/jpeg', ql); if (thumb.length <= 9000) break; }
    if (!blob || blob.size > 390000) throw new Error('photo');
    return { blob, thumb };
  } finally { URL.revokeObjectURL(url); }
}
const bucket = () => sb.storage.from('found-it');
const pathOf = (n) => `${D.family.id}/${n}`;
async function sendPhoto(ph) {
  const r = await rpc('room');
  if (r !== 'ok') throw Object.assign(new Error('full'), { say: r === 'family' ? `Your family has used all ${D.photoLimit} photos. Delete or replace one first.` : 'Photo space is full for now. You can still save the place without a photo.' });
  const n = crypto.randomUUID() + '.jpg', { error } = await bucket().upload(pathOf(n), ph.blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error; await keep(n, ph.blob); return n;
}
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
  const { data } = await bucket().list(D.family.id, { limit: 400 }); const used = new Set(D.places.map((p) => p.photo));
  const old = (data || []).filter((f) => !used.has(f.name) && Date.now() - new Date(f.created_at) > 864e5).map((f) => f.name); if (old.length) dropPhotos(old);
}
function choose(which) { return new Promise((ok) => { const i = $(which); i.value = ''; i.onchange = () => ok(i.files[0] || null); i.click(); }); }

// ---- pages ----
const where = () => location.hash.slice(1);
const goTo = (h) => { if (where() === h) render(); else location.hash = h; };
addEventListener('hashchange', () => { if ($('dlg').open) $('dlg').close(); render(); scrollTo(0, 0); });
function hero(title, sub, back, extra = '') {
  return `${offline ? '<div class="off">No connection. You can look, but not change anything.</div>' : ''}<header class="hero"><div class="wrap"><div class="bar">${back ? `<button class="back" data-go="${back === '/' ? '' : back}" aria-label="Back">←</button>` : ''}<h1>${title}${sub ? `<small>${sub}</small>` : ''}</h1>${back ? '' : '<button class="link" data-go="family" style="color:inherit;background:rgba(255,255,255,.55)">Family</button>'}</div>${extra}</div></header>`;
}
function itemRow(i, showTag = true) { const p = place(i.place); return `<li><button class="item" data-item="${i.id}">${pic(p)}<span class="t"><b>${esc(i.name)}</b>${showTag ? tag(p) : ''}${lent(i)}${i.note ? `<span class="n">${esc(i.note)}</span>` : ''}</span></button></li>`; }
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
  return `${hit.items.length ? `<ul class="list">${hit.items.slice(0, 40).map((i) => itemRow(i)).join('')}</ul>` : ''}${hit.places.length ? `<h2 class="lab">Places</h2><ul class="list two">${hit.places.slice(0, 10).map(placeRow).join('')}</ul>` : ''}`;
}
function render() {
  const w = where(), app = $('app');
  if (!D) return start();
  if (w.startsWith('place-') && place(w.slice(6))) {
    const p = place(w.slice(6)), things = inside(p.id);
    app.innerHTML = hero(esc(p.spot || p.room), p.spot ? esc(p.room) : '', '/') + `<main class="wrap">
      ${p.photo ? `<button class="photo" data-photo="${p.id}"><img class="blur" src="${esc(p.thumb || '')}" alt="Photo of ${esc(label(p))}"><span>Tap to see the photo</span></button>` : `<div class="card" style="margin-top:0"><p><b>No photo yet.</b> <span class="hint">A photo helps everybody find the right shelf.</span></p><div class="row"><button class="alt" data-shoot="${p.id}" data-from="cam">Take a photo</button><button class="alt" data-shoot="${p.id}" data-from="lib">Choose a photo</button></div></div>`}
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
  const f = D.family, n = D.places.filter((p) => p.photo).length, code = f.code.slice(0, 4) + '-' + f.code.slice(4);
  $('app').innerHTML = hero(esc(f.name), `${D.members.length === 1 ? 'Just you so far' : D.members.length + ' people'}`, '/') + `<main class="wrap">
    <div class="card" style="margin-top:0"><h2 style="font-size:21px">Invite someone</h2><p class="hint">Anyone with this code can see and change everything here, so only give it to people you live with.</p><div class="code">${code}</div><div class="row"><button class="go" data-invite>Send an invite</button><button class="alt" data-copy>Copy the link</button></div>
      <p class="hint" style="margin-top:12px">Write the code down somewhere safe. It's also how you get back in on a new phone.</p></div>
    <div class="card"><h2 style="font-size:21px">People</h2>${D.members.map((m) => `<div class="tight"><span class="t">${esc(m.name)}${m.me ? ' (you)' : ''}${m.owner ? '<span>Runs this family</span>' : ''}</span>${f.mine && !m.me ? `<button class="link warn" data-out="${m.id}" data-name="${esc(m.name)}">Take out</button>` : ''}</div>`).join('')}</div>
    <div class="card"><h2 style="font-size:21px">Photos</h2><div class="meter"><i style="width:${Math.min(100, n / D.photoLimit * 100)}%"></i></div><p class="hint">${n} of ${D.photoLimit} used. Photos are made small first, and only your family can open them.</p></div>
    <div class="row">${f.mine ? '<button class="alt" data-rename>Rename the family</button><button class="alt" data-recode>Get a new code</button>' : ''}<button class="alt warn" data-leave>Leave this family</button>${f.mine ? '<button class="alt warn" data-wipe>Delete everything</button>' : ''}</div></main>`;
}
// ---- ask out loud ----
let answer = '', endAsk = null;
const placesFor = ({ room: r, spot: s }) => { const one = matchPlace(D.places, r, s); if (one && s) return [one]; const has = (x, y) => x.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter(Boolean).every((w) => y.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').includes(w)); return D.places.filter((p) => (!r || has(r, p.room)) && (!s || has(s, p.spot))).sort((x, y) => spotOrder(x.spot, y.spot)); };
const plural = (n) => /[^s]s$/i.test(n.trim()) && !/^an? /i.test(n);
const low = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const spoken = (p) => `in the ${low(p.room)}${p.spot ? ', ' + low(p.spot) : ''}`;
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
  const box = $('q'), b = $('ask'); let text = '', why = '', over = false; const r = new Heard(); r.lang = navigator.language || 'en-US'; r.interimResults = true; r.continuous = false; try { speechSynthesis.cancel(); } catch (e) { /* */ }
  const reset = () => { over = true; clearTimeout(t); endAsk = null; b.classList.remove('on'); b.setAttribute('aria-label', 'Ask out loud'); box.placeholder = 'What are you looking for?'; };
  const done = () => {
    if (over) return; reset(); if (!text.trim()) { box.value = ''; if (why && !['no-speech', 'aborted'].includes(why)) { box.focus(); toast(why === 'not-allowed' ? 'The microphone is turned off for this page. Use the one on your keyboard.' : 'Listening doesn\'t work here. Use the microphone on your keyboard.'); } else toast('I didn\'t hear anything. Tap the microphone and try again.'); return; }
    if (where()) return; answer = reply(text); render(); scrollTo(0, 0); sayIt(answer);
  };
  const t = setTimeout(() => { try { r.stop(); } catch (e) { /* */ } setTimeout(done, 800); }, 9000);
  endAsk = () => { try { r.stop(); } catch (e) { /* */ } setTimeout(done, 1200); };
  r.onresult = (e) => { if (over) return; text = joinHeard(Array.from(e.results, (x) => x[0]?.transcript || '')); box.value = text; }; r.onerror = (e) => { why = e.error; }; r.onend = done;
  b.classList.add('on'); b.setAttribute('aria-label', 'Stop listening'); box.value = ''; box.placeholder = 'Listening…';
  try { r.start(); } catch (e) { why = 'broken'; done(); }
}

// ---- rooms to go through ----
const roomList = () => { const m = new Map(); for (const x of D.family.rooms || []) m.set(x.name.toLowerCase(), { ...x, listed: true }); for (const p of D.places) if (!m.has(p.room.toLowerCase())) m.set(p.room.toLowerCase(), { name: p.room, done: false }); return [...m.values()].map((x) => { const ps = D.places.filter((p) => p.room.toLowerCase() === x.name.toLowerCase()); return { ...x, spots: ps.length, n: ps.reduce((k, p) => k + inside(p.id).length, 0) }; }); };
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function roomsCard() {
  const rs = roomList(), done = rs.filter((x) => x.done).length;
  if (!rs.length) return '<button class="card prog" data-go="rooms" style="margin-top:0"><b>Make a list of rooms</b><span class="hint">Do one at a time and see how far you\'ve come.</span></button>';
  return `<button class="card prog" data-go="rooms" style="margin-top:0"><b>${done === rs.length ? 'Every room is done!' : `${done} of ${many(rs.length, 'room')} done`}</b><span class="meter"><i style="width:${done / rs.length * 100}%"></i></span></button>`;
}
function roomsPage() {
  const rs = roomList().sort((x, y) => x.done - y.done || y.n - x.n || x.name.localeCompare(y.name)), done = rs.filter((x) => x.done).length, more = MORE.filter((r) => !rs.some((x) => x.name.toLowerCase() === r.toLowerCase()));
  $('app').innerHTML = hero('Rooms', rs.length ? `${done} of ${rs.length} done` : '', '/') + `<main class="wrap">
    ${rs.length ? `<div class="meter big"><i style="width:${done / rs.length * 100}%"></i></div>` : '<p class="hint" style="margin-bottom:12px">Pick the rooms you want to go through. Then do one whenever you have a few minutes.</p>'}
    ${rs.map((x) => `<div class="card room ${x.done ? 'did' : ''}"><div class="t"><b>${esc(x.name)}</b><span class="hint">${x.spots ? `${many(x.spots, 'spot')}, ${many(x.n, 'thing')}` : 'Not started'}</span></div><button class="chk" data-mark="${esc(x.name)}" data-to="${x.done ? 'todo' : 'done'}" aria-pressed="${x.done}">${x.done ? '✓ Done' : 'Mark done'}</button><div class="row"><button class="alt" data-talkroom="${esc(x.name)}">${ICON.mic} Say a list</button>${x.spots ? `<button class="alt" data-see="${esc(x.name)}">See it</button>` : `<button class="alt warn" data-mark="${esc(x.name)}" data-to="gone">Remove</button>`}</div></div>`).join('')}
    <div class="card"><h2 style="font-size:21px">Add a room</h2><div class="chips" style="margin-top:10px">${more.map((r) => `<button data-mark="${r}" data-to="todo">+ ${r}</button>`).join('')}</div><form data-room-new style="display:flex;gap:8px;margin-top:12px"><input class="f" id="nr" maxlength="40" placeholder="Another room" aria-label="Another room" autocomplete="off"><button class="go" style="flex:none;min-height:54px;font-size:17px">Add</button></form></div>
    ${D.places.length ? '<div class="row"><button class="alt" data-go="labels">Print labels for shelves and bins</button></div>' : ''}</main>`;
}
const MORE = ['Kitchen', 'Garage', 'Basement', 'Attic', 'Storage room', 'Hall closet', 'Main bedroom', 'Kids\' room', 'Bathroom', 'Laundry room', 'Office', 'Living room', 'Shed'];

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
  const h = holder(p.spot), rooms = [...new Set([...D.places.map((x) => x.room), ...ROOMS])].slice(0, 9), what = h.name || p.spot || p.room, n = inside(p.id).length;
  const d = dlg(`<form><h2>Where is “${esc(what)}” now?</h2><p class="hint" style="margin-top:4px">${n ? `${n === 1 ? 'The 1 thing' : `All ${n} things`} in it will move too.` : 'Nothing is in it yet.'}</p><label for="rm" style="margin-top:12px">Room</label><input class="f" id="rm" maxlength="40" value="${esc(p.room)}" autocomplete="off"><div class="chips" style="margin-top:8px">${rooms.map((r) => `<button type="button" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
    <label for="sp">${h.name ? 'Which shelf is it on?' : 'Shelf, drawer or bin'} <i>(optional)</i></label><input class="f" id="sp" maxlength="40" value="${esc(h.name ? h.rest : p.spot)}" placeholder="Left top shelf" autocomplete="off"><div class="chips" style="margin-top:8px">${SPOTS.map((r) => `<button type="button" data-s="${r}">${r}</button>`).join('')}</div>
    <div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">Move it</button></div>${n && D.places.length > 1 ? '<button type="button" class="link" data-in style="margin-top:8px">Put the things in another saved place instead</button>' : ''}</form>`);
  d.onclose = null;
  const into = async (to) => { let spare; if (await act(async () => { spare = await rpc('join_places', { p_from: p.id, p_to: to.id }); }, `Moved to ${label(to)}`)) { if (spare) dropPhotos([spare]); shut(); goTo('place-' + to.id); } };
  d.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const s = b.dataset; if (s.r) $('rm').value = s.r; else if (s.s) $('sp').value = s.s; else if ('x' in s) shut();
    else if ('in' in s) d.innerHTML = `<h2>Put everything where?</h2><p class="hint" style="margin-top:4px">“${esc(label(p))}” will be taken off your list.</p><div class="pick" style="max-height:55vh">${D.places.filter((x) => x.id !== p.id).map((x) => `<button data-into="${x.id}">${pic(x)}<span>${esc(label(x))}</span></button>`).join('')}</div><div class="row"><button class="alt" data-x>Cancel</button></div>`;
    else if (s.into) into(place(s.into));
  };
  d.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); const r = $('rm').value.trim(), at = $('sp').value.trim(), s = [h.name, h.name ? low(at) : at].filter(Boolean).join(', ').slice(0, 60); if (!r) { toast('Which room is it in?'); $('rm').focus(); return; }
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

const ROOMS = ['Garage', 'Basement', 'Attic', 'Hall closet', 'Bedroom', 'Kitchen', 'Storage room'], SPOTS = ['Top shelf', 'Middle shelf', 'Bottom shelf', 'Top drawer', 'Cabinet', 'Floor'];
// New or changed place. Resolves to its id.
function placeForm(p) {
  return new Promise((done) => {
    let ph = null, gone = false; const rooms = [...new Set([...D.places.map((x) => x.room), ...ROOMS])].slice(0, 9);
    const d = dlg(`<form><h2>${p ? 'Change this place' : 'A new place'}</h2><label for="rm">Room</label><input class="f" id="rm" maxlength="40" value="${esc(p?.room || '')}" placeholder="Garage" autocomplete="off"><div class="chips" style="margin-top:8px">${rooms.map((r) => `<button type="button" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
      <label for="sp">Shelf, bin or drawer <i>(optional)</i></label><input class="f" id="sp" maxlength="60" value="${esc(p?.spot || '')}" placeholder="Left top shelf" autocomplete="off"><div class="chips" style="margin-top:8px">${SPOTS.map((r) => `<button type="button" data-s="${r}">${r}</button>`).join('')}</div>
      <label>Photo <i>(optional, not needed if the words are clear)</i></label><div id="pv"></div><div class="row"><button type="button" class="alt" data-ph="cam">Take a photo</button><button type="button" class="alt" data-ph="lib">Choose a photo</button></div>
      <div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">Save</button></div></form>`);
    const view = () => { const s = ph?.thumb || (!gone && p?.thumb); $('pv').innerHTML = s ? `<div style="display:flex;gap:10px;align-items:center"><img class="pic" style="width:120px;height:90px" src="${esc(s)}" alt="The photo"><button type="button" class="link warn" data-nop>Remove photo</button></div>` : ''; };
    view(); let finished = false; const end = (v) => { if (finished) return; finished = true; d.onclick = null; d.onclose = null; if (d.open) d.close(); done(v); };
    d.onclose = () => end(null);
    d.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.r) $('rm').value = b.dataset.r; else if (b.dataset.s) $('sp').value = b.dataset.s; else if ('x' in b.dataset) end(null); else if ('nop' in b.dataset) { ph = null; gone = true; view(); } else if (b.dataset.ph) { const f = await choose(b.dataset.ph); if (f) { try { ph = await shrink(f); gone = false; view(); } catch (x) { toast('That photo couldn\'t be opened. Try another one.'); } } }
    };
    d.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); const r = $('rm').value.trim(), s = $('sp').value.trim(); if (!r) { $('rm').focus(); toast('Which room is it in?'); return; }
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
async function addForm(name = '', pre = null, note = '') {
  if (!D.places.length) { const id = await placeForm(null); if (!id) return; pre = id; }
  let sel = pre || get('foundIt.last'); if (!place(sel)) sel = D.places.length === 1 ? D.places[0].id : null;
  const d = dlg(`<form><h2>Put something away</h2><label for="nm">What is it? <i>(one on each line)</i></label><textarea class="f" id="nm" rows="2" placeholder="Ice skates">${esc(name)}</textarea><label for="nt">Note <i>(optional)</i></label><input class="f" id="nt" maxlength="200" placeholder="Size 6, black bag" value="${esc(note)}" autocomplete="off">
    <label>Where?</label><button type="button" class="alt" data-np style="width:100%">+ A new place</button><div class="pick"></div><div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">Save</button></div></form>`);
  const list = () => { const ps = [...D.places].sort((a, b) => (b.id === sel) - (a.id === sel)); d.querySelector('.pick').innerHTML = ps.map((p) => `<button type="button" data-p="${p.id}" aria-pressed="${p.id === sel}">${pic(p)}<span>${esc(label(p))}</span></button>`).join(''); };
  list(); d.onclose = null; if (!name) $('nm').focus();
  d.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if ('x' in b.dataset) shut(); else if (b.dataset.p) { sel = b.dataset.p; d.querySelectorAll('[data-p]').forEach((x) => x.setAttribute('aria-pressed', x === b)); } else if ('np' in b.dataset) { const keepN = $('nm').value, keepT = $('nt').value; d.onclick = null; const id = await placeForm(null); addForm(keepN, id || sel, keepT); }
  };
  d.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); const names = $('nm').value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 60); if (!names.length) { $('nm').focus(); toast('What are you putting away?'); return; } if (!sel) { toast('Pick a place, or add a new one.'); return; }
    if (await act(() => rpc('add', { p_place: sel, p_names: names, p_note: $('nt').value }), names.length > 1 ? `Saved ${names.length} things` : 'Saved')) { put('foundIt.last', sel); shut(); q = ''; render(); }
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
const read = (text) => readList(text, mineNow(), T.at);
const stash = () => { try { sessionStorage.setItem('foundIt.said', JSON.stringify(T)); } catch (e) { /* */ } }; // so a call or a reload doesn't lose the list
function take(text) { if (!T || !text.trim()) return; const r = read(text); T.secs = merged(r.secs); T.at = r.at; stash(); }
const dropDraft = () => { T = null; try { sessionStorage.removeItem('foundIt.said'); } catch (e) { /* */ } };
// Listening. Phones stop by themselves after a pause, so it starts again until the person taps Stop.
let ear = null;
function listen(show, over) {
  const me = ear = { on: true, text: '', done: null }; let quiet = 0, quick = 0;
  const finish = (why) => { if (ear !== me) return; ear = null; clearTimeout(me.t); over(why); me.done?.(); };
  const go = () => {
    if (ear !== me) return; let parts = [], began = Date.now(), why = ''; const r = me.r = new Heard(); r.lang = navigator.language || 'en-US'; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => { parts = Array.from(e.results, (x) => x[0]?.transcript || ''); me.text = joinHeard(parts); if (ear === me) show(me.text); };
    r.onerror = (e) => { why = e.error; };
    r.onend = () => {
      if (ear !== me) return; const got = me.text; me.text = ''; take(got); show('');
      if (!me.on) return finish('');
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported'].includes(why)) return finish(why);
      quiet = got ? 0 : quiet + 1; quick = !got && Date.now() - began < 1200 ? quick + 1 : 0;
      if (quick >= 3) return finish('broken'); if (quiet >= 4) return finish('quiet'); me.t = setTimeout(go, 250); return undefined;
    };
    try { r.start(); } catch (e) { finish('broken'); }
  };
  go();
}
function hush(keepIt = true) { // stop, and wait a moment for the last words
  const me = ear; if (!me) return Promise.resolve(); me.on = false; clearTimeout(me.t); if (!keepIt) { ear = null; try { me.r.onend = null; me.r.abort(); } catch (e) { /* */ } return Promise.resolve(); }
  return new Promise((ok) => { const end = () => { if (ear === me) me.r.onend?.(); ok(); }; me.done = ok; setTimeout(end, 1500); try { me.r.stop(); } catch (e) { end(); } });
}
function talk(pre = null, inRoom = '') {
  if (offline) { toast('No connection right now. Try again when you\'re back online.'); return; }
  if (T && !count(T.secs)) T = null;
  if (!T) { let old = null; try { old = JSON.parse(sessionStorage.getItem('foundIt.said')); } catch (e) { /* */ } T = old && count(old.secs) ? old : { secs: [], at: {}, pre }; }
  T.pre = pre; const p = place(pre); if (p) T.at = { room: p.room, furn: '', spot: p.spot }; else if (inRoom) T.at = { room: inRoom, furn: '', spot: '' };
  let typing = !Heard, note = '';
  const d = dlg('<div id="tk"></div>'); d.className = 'talk';
  const where = (s) => [s.room || 'Which room?', spotName(s)].filter(Boolean).join(' › ');
  const old = (t) => { const i = D.items.find((x) => x.name.toLowerCase() === t.toLowerCase()); return i ? label(place(i.place)) : ''; };
  const secHTML = (secs, live) => secs.map((s, i) => `<section class="sec"><button class="tag ${s.room ? '' : 'ask'}" data-sec="${i}" ${live ? 'tabindex="-1"' : ''}>${esc(where(s))}</button><div class="things">${s.things.map((t, j) => `<button data-th="${i},${j}">${esc(t)}${old(t) ? `<small>also in ${esc(old(t))}</small>` : ''}</button>`).join('') || '<span class="hint">Nothing here yet</span>'}</div></section>`).join('');
  const draw = (live = '') => {
    const secs = live ? merged(read(live).secs) : T.secs, n = count(secs), on = !!ear, box = $('list'), keepAt = d.scrollTop;
    if (on && $('heard')) { box.innerHTML = secHTML(secs, true); $('heard').textContent = live ? '“' + live.slice(-90) + '”' : 'Listening…'; box.lastElementChild?.scrollIntoView({ block: 'nearest' }); return; }
    $('tk').innerHTML = `<h2>${on ? 'Listening' : n ? `${n} ${n === 1 ? 'thing' : 'things'} so far` : 'Say what you have'}</h2>
      ${on ? '<p class="heard" id="heard" aria-live="off">Listening…</p>' : n ? '<p class="hint" style="margin-top:4px">Tap anything to fix it. Nothing is saved yet.</p>' : p || inRoom ? `<div class="eg"><p>${p ? `For <b>${esc(label(p))}</b>. Just say what's there: “tent, sleeping bags…”` : `For <b>${esc(inRoom)}</b>. Say the shelf, then what's on it: “<b>Top shelf:</b> tent, sleeping bags. <b>Middle shelf:</b> ice skates…”`}</p></div>` : `<div class="eg"><p>“Storage room. <b>Left top shelf:</b> tent, sleeping bags. <b>Left middle shelf:</b> ice skates, bike helmet…”</p></div><p class="hint">Say the room, then the shelf or drawer, then what's on it. When you get to the next shelf, just say it.</p>`}
      ${note ? `<p class="note">${note}</p>` : ''}
      <div id="list">${secHTML(secs, on)}</div>
      ${typing && !on ? `<label for="ty">${Heard ? 'Type your list' : 'Tap here, then the microphone on your keyboard'}</label><textarea class="f" id="ty" rows="3" placeholder="Hall closet, top shelf: hats, scarves"></textarea><div class="row"><button class="${n ? 'alt' : 'go'}" data-a="read">Add to the list</button></div>` : ''}
      <div class="foot">${on ? `<button class="go stop" data-a="stop"><i></i> Stop</button>` : `${Heard ? `<button class="${n ? 'alt' : 'go'}" data-a="talk">${ICON.mic} ${n ? 'Say more' : 'Start talking'}</button>` : ''}${n ? `<button class="go" data-a="save">Save ${n === 1 ? 'it' : 'all ' + n}</button>` : ''}`}</div>
      ${on ? '' : `<div class="row small">${Heard && !typing ? '<button class="link" data-a="type">Type it instead</button>' : ''}${T.secs.length ? '<button class="link warn" data-a="clear">Start over</button>' : ''}<button class="link" data-a="x">${n ? 'Finish later' : 'Close'}</button></div>`}`;
    d.scrollTop = on ? d.scrollHeight : keepAt;
  };
  const over = (why) => {
    const mic = 'Or tap the box below and use the microphone on your keyboard.'; if (why && why !== 'quiet') typing = true;
    note = { 'not-allowed': `Found It isn't allowed to use the microphone. You can allow it in your browser's settings. ${mic}`, quiet: 'I stopped listening because it went quiet.', network: 'Listening needs an internet connection.', 'audio-capture': `I can't find a microphone. ${mic}` }[why] || (why ? `Listening doesn't work in this app or browser. ${mic}` : '');
    if (d.open && T) { draw(); if (why && why !== 'quiet') $('ty')?.scrollIntoView({ block: 'center' }); }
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
    const s = T.secs[i], rooms = [...new Set([...T.secs.map((x) => x.room).filter(Boolean), ...D.places.map((x) => x.room), ...ROOMS])].slice(0, 9), blank = T.secs.filter((x) => !x.room).length;
    $('tk').innerHTML = `<form><h2>Where is this?</h2><p class="hint" style="margin-top:4px">${esc(s.things.slice(0, 4).join(', '))}${s.things.length > 4 ? '…' : ''}</p><label for="rm">Room</label><input class="f" id="rm" maxlength="40" value="${esc(s.room)}" placeholder="Storage room" autocomplete="off"><div class="chips" style="margin-top:8px">${rooms.map((r) => `<button type="button" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>${blank > 1 && !s.room ? `<p class="hint" style="margin-top:8px">This room is used for all ${blank} places that don't have one.</p>` : ''}
      <label for="sp">Shelf, drawer or bin <i>(optional)</i></label><input class="f" id="sp" maxlength="60" value="${esc(spotName(s))}" placeholder="Left top shelf" autocomplete="off"><div class="chips" style="margin-top:8px">${SPOTS.map((r) => `<button type="button" data-s="${r}">${r}</button>`).join('')}</div>
      <div class="row"><button type="button" class="alt" data-b>Back</button><button class="go">Done</button></div></form>`; d.scrollTop = 0;
    const f = $('tk').querySelector('form');
    f.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.r) $('rm').value = b.dataset.r; else if (b.dataset.s) $('sp').value = b.dataset.s; else if ('b' in b.dataset) draw(); };
    f.onsubmit = (e) => { e.preventDefault(); const r = $('rm').value.trim(); if (!r) { toast('Which room is it in?'); $('rm').focus(); return; } const was = !s.room, here = sameSec(s, { room: T.at.room || '', furn: T.at.furn || '', spot: T.at.spot || '' }); s.room = r; s.furn = ''; s.spot = $('sp').value.trim(); if (was) for (const x of T.secs) x.room ||= r; if (here) T.at = { room: r, furn: '', spot: s.spot }; else if (!T.at.room) T.at.room = r; const all = T.secs; T.secs = []; T.secs = all.reduce((o, x) => { T.secs = o; return merged([x]); }, []); stash(); draw(); };
  };
  const save = async (b) => {
    T.secs = T.secs.filter((s) => s.things.length); const none = T.secs.findIndex((s) => !s.room); if (none >= 0) { fixPlace(none); toast('Which room is this in?'); return; }
    b.disabled = true; b.textContent = 'Saving…'; const total = count(T.secs), spots = T.secs.length, oneRoom = new Set(T.secs.map((s) => s.room.toLowerCase())).size === 1; let last = null, some = false;
    const ok = await act(async () => {
      const made = [];
      while (T.secs.length) { // one place at a time, and each is crossed off once saved, so trying again never saves it twice
        const s = T.secs[0], sp = spotName(s); let id = matchPlace([...D.places, ...made], s.room, sp)?.id;
        if (!id) { id = await rpc('place', { p_id: null, p_room: s.room, p_spot: sp, p_photo: null, p_thumb: null }); made.push({ id, room: s.room, spot: sp }); }
        await rpc('add', { p_place: id, p_names: s.things, p_note: '' }); last = id; some = true; T.secs.shift();
      }
    });
    if (!ok) { if (some) { await load().catch(() => {}); render(); } stash(); draw(); return; }
    put('foundIt.last', last); dropDraft(); q = ''; room = (oneRoom && place(last)?.room) || ''; render();
    d.onclose = null; d.className = ''; dlg(`<h2>Saved ${total} ${total === 1 ? 'thing' : 'things'}</h2><p style="margin-top:8px">${spots === 1 ? `They're in ${esc(label(place(last)))}.` : `They're sorted into ${spots} places.`} Search for any of them to see where it is.</p><div class="row"><button class="go" data-more>${ICON.mic} Another spot</button><button class="alt" data-x>Done</button></div>`);
    d.onclick = (e) => { const c = e.target.closest('button')?.dataset; if (!c) return; if ('more' in c) { d.onclick = null; talk(); } else shut(); };
  };
  d.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || b.closest('form')) return; const a = b.dataset.a;
    if (b.dataset.th || b.dataset.sec) { if (ear) { await hush(); return; } if (b.dataset.sec) fixPlace(+b.dataset.sec); else fixThing(...b.dataset.th.split(',').map(Number)); } else if (a === 'talk') start(); else if (a === 'stop') { b.disabled = true; await hush(); }
    else if (a === 'type') { typing = true; note = ''; draw(); $('ty').focus(); } else if (a === 'read') { const v = $('ty').value; if (!v.trim()) { $('ty').focus(); return; } take(v); note = ''; draw(); } else if (a === 'clear') { if (count(T.secs) > 3 && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to clear it all'; return; } const pr = T.pre, pl = place(pr); dropDraft(); T = { secs: [], at: pl ? { room: pl.room, furn: '', spot: pl.spot } : inRoom ? { room: inRoom } : {}, pre: pr }; note = ''; draw(); }
    else if (a === 'save') { if ($('ty')?.value.trim()) { take($('ty').value); draw(); toast('I added what was in the box. Check it, then save.'); return; } save(b); } else if (a === 'x') { if (!count(T.secs)) dropDraft(); shut(); }
  };
  draw();
}
function itemForm(i) {
  const p = place(i.place);
  const d = dlg(`<h2>${esc(i.name)}</h2>${tag(p)}${lent(i)}${i.note ? `<p style="margin-top:8px">${esc(i.note)}</p>` : ''}<div style="margin-top:12px">${p.photo ? `<button class="photo" data-photo="${p.id}"><img class="blur" src="${esc(p.thumb || '')}" alt=""><span>Tap to see the photo</span></button>` : '<p class="hint">No photo of this place yet.</p>'}</div>
    <p class="hint" style="margin-top:10px">Saved ${day(i.at)}${i.by ? ` by ${esc(i.by)}` : ''}</p><div class="row"><button class="go" data-a="move">Move it</button><button class="alt" data-a="edit">Edit</button></div><div class="row"><button class="alt" data-a="place">See everything there</button><button class="alt warn" data-a="del">Delete</button></div><div class="row"><button class="alt" data-a="${i.lent ? 'back' : 'lend'}">${i.lent ? 'It\'s back' : 'Lend it'}</button><button class="alt" data-a="x">Close</button></div>`);
  d.onclose = null;
  d.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a;
    if (b.dataset.photo) showPhoto(b); else if (a === 'x') shut(); else if (a === 'place') { shut(); goTo('place-' + p.id); }
    else if (a === 'del') { if (await ask(`Delete “${i.name}”?`, 'It will be gone for your whole family.', 'Delete')) if (await act(() => rpc('item_delete', { p_id: i.id }), 'Deleted')) render(); }
    else if (a === 'back') { if (await act(() => rpc('lend', { p_id: i.id, p_to: '' }), `Good. It goes ${spoken(p)}.`)) { shut(); render(); } }
    else if (a === 'lend') { const who = await askText(`Who has “${i.name}”?`, '', 40, 'Save'); if (who && await act(() => rpc('lend', { p_id: i.id, p_to: who }), `Lent to ${who}`)) render(); }
    else if (a === 'edit') { d.innerHTML = `<form><h2>Edit</h2><label for="en">What is it?</label><input class="f" id="en" maxlength="80" value="${esc(i.name)}"><label for="et">Note</label><input class="f" id="et" maxlength="200" value="${esc(i.note)}"><div class="row"><button type="button" class="alt" data-a="x">Cancel</button><button class="go">Save</button></div></form>`; d.querySelector('form').onsubmit = async (x) => { x.preventDefault(); if (!$('en').value.trim()) return; if (await act(() => rpc('item', { p_id: i.id, p_place: i.place, p_name: $('en').value, p_note: $('et').value }), 'Saved')) { shut(); render(); } }; }
    else if (a === 'move') { d.innerHTML = `<h2>Where is “${esc(i.name)}” now?</h2><div class="pick" style="max-height:55vh">${D.places.filter((x) => x.id !== i.place).map((x) => `<button data-to="${x.id}">${pic(x)}<span>${esc(label(x))}</span></button>`).join('')}</div><div class="row"><button class="alt" data-a="new">+ A new place</button><button class="alt" data-a="x">Cancel</button></div>`; }
    let to = b.dataset.to; if (a === 'new') { d.onclick = null; to = await placeForm(null); }
    if (to && await act(() => rpc('item', { p_id: i.id, p_place: to, p_name: i.name, p_note: i.note }), 'Moved')) { shut(); render(); }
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
  const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
  if (s.mode != null) { mode = s.mode; if (!mode && where()) history.replaceState(null, '', location.pathname); start(); } else if (s.go != null) { goTo(s.go); } else if (s.room != null) { room = s.room; $('res').innerHTML = results(); } else if (s.item) itemForm(D.items.find((i) => i.id === s.item)); else if (s.photo) showPhoto(b);
  else if (s.talk != null) talk(s.talk || null); else if (s.talkroom) talk(null, s.talkroom); else if (s.moveall) moveAll(place(s.moveall));
  else if (s.mark) { if (await act(() => rpc('room_mark', { p_room: s.mark, p_state: s.to }), s.to === 'done' ? `${s.mark} is done!` : '')) render(); } else if (s.see) { room = s.see; q = ''; goTo(''); }
  else if (s.lab) { if (s.lab === 'all') picked = new Set(D.places.map((p) => p.id)); else if (s.lab === 'none') picked = new Set(); else if (!picked.delete(s.lab)) picked.add(s.lab); const y = scrollY; render(); scrollTo(0, y); } else if ('print' in s) print();
  else if (s.new != null) addForm(s.new); else if (s.edit) { await placeForm(place(s.edit)); render(); }
  else if (s.shoot) { const p = place(s.shoot), f = await choose(s.from); if (!f) return; let ph; try { ph = await shrink(f); } catch (x) { toast('That photo couldn\'t be opened. Try another one.'); return; } toast('Saving the photo…'); let why = ''; const ok = await act(async () => { try { const n = await sendPhoto(ph); try { await rpc('place', { p_id: p.id, p_room: p.room, p_spot: p.spot, p_photo: n, p_thumb: ph.thumb }); } catch (x) { dropPhotos([n]); throw x; } } catch (x) { why = x.say || ''; throw x; } }, 'Photo saved'); if (why) toast(why); if (ok) render(); }
  else if (s.kill) { const p = place(s.kill), n = inside(p.id).length; if (await ask(`Delete “${label(p)}”?`, n ? `The ${n === 1 ? '1 thing' : n + ' things'} saved here will be deleted too. To keep them, move them first.` : 'It will be gone for your whole family.', 'Delete')) if (await act(async () => { await rpc('place_delete', { p_id: p.id }); await dropPhotos([p.photo]); }, 'Deleted')) goTo(''); }
  else if ('invite' in s || 'copy' in s) { const text = `Join “${D.family.name}” on Found It, so we can all look up where things are. Code: ${D.family.code}`; if ('invite' in s && navigator.share) { navigator.share({ title: 'Found It', text, url: link() }).catch(() => {}); } else { try { await navigator.clipboard.writeText('invite' in s ? `${text}\n${link()}` : link()); toast('Copied. Paste it in a message.'); } catch (x) { toast('Give them the code shown here.'); } } }
  else if (s.out) { if (await ask(`Take out ${s.name}?`, 'They won\'t see your things any more. Get a new code too, or they can come back with the old one.', 'Take out')) if (await act(() => rpc('manage', { p_do: 'remove', p_arg: s.out }), 'Done')) render(); }
  else if ('rename' in s) { const v = await askText('Rename the family', D.family.name, 40, 'Save'); if (v && await act(() => rpc('manage', { p_do: 'rename', p_arg: v }), 'Saved')) render(); }
  else if ('recode' in s) { if (await ask('Get a new code?', 'The old code and invite links stop working. People already in stay in.', 'New code', false)) if (await act(() => rpc('manage', { p_do: 'code' }), 'New code is ready')) render(); }
  else if ('leave' in s) { const last = D.members.length === 1; if (await ask('Leave this family?', last ? 'You\'re the only one here, so everything saved will be deleted for good.' : 'You can come back with the code.', last ? 'Leave and delete' : 'Leave')) { const ph = last ? D.places.map((p) => p.photo) : []; if (await act(async () => { await dropPhotos(ph); await rpc('leave'); })) out(); } }
  else if ('wipe' in s) { if (await ask('Delete everything?', `All ${D.items.length} things, every place and every photo, for the whole family. This can't be undone.`, 'Delete it all')) if (await act(async () => { await dropPhotos(D.places.map((p) => p.photo)); await rpc('manage', { p_do: 'delete' }); }, 'Everything is deleted')) out(); }
});
function out() { set(null); mode = ''; q = ''; history.replaceState(null, '', location.pathname); render(); }
$('app').addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target;
  if ('roomNew' in f.dataset) { const v = $('nr').value.trim(); if (v && await act(() => rpc('room_mark', { p_room: v, p_state: 'todo' }))) render(); return; }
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
if (D) render();
load().then(() => { if (!$('dlg').open && document.activeElement?.id !== 'q') render(); tidy(); }).catch(() => { render(); toast('Couldn\'t connect. Check your internet.'); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && D && !busy && !$('dlg').open) load().then(() => { if (!$('dlg').open && !['q', 'more'].includes(document.activeElement?.id)) render(); }); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
