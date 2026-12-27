// Found It: the whole page. Data comes from the found_it_* functions (database.sql); photos from the private bucket.
import { searchItems } from './search.js';
const URL_ = 'https://nktcagxllusndvldkdxn.supabase.co', KEY_ = 'sb_publishable_XGa9-FO-Ch7ZgxnfE4bEhQ_QFHvUxH1';
const sb = window.supabase.createClient(URL_, KEY_, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'found-it-auth' } });
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };
const ICON = {
  find: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 6 6"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5 12 4l9 4.5v8L12 21l-9-4.5zM3 8.5l9 4.5 9-4.5M12 13v8"/></svg>',
};
let D = get('foundIt.data'), offline = false, q = '', room = '';
const place = (id) => D.places.find((p) => p.id === id);
const inside = (id) => D.items.filter((i) => i.place === id);
const label = (p) => (p ? p.room + (p.spot ? ' › ' + p.spot : '') : '');
const tag = (p) => `<span class="tag">${esc(label(p))}</span>`;
const pic = (p) => (p?.thumb ? `<img class="pic" src="${esc(p.thumb)}" alt="">` : `<span class="pic nopic">${ICON.box}</span>`);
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
function itemRow(i, showTag = true) { const p = place(i.place); return `<li><button class="item" data-item="${i.id}">${pic(p)}<span class="t"><b>${esc(i.name)}</b>${showTag ? tag(p) : ''}${i.note ? `<span class="n">${esc(i.note)}</span>` : ''}</span></button></li>`; }
function placeRow(p) { const n = inside(p.id).length; return `<li><button class="item" data-go="place-${p.id}">${pic(p)}<span class="t"><b>${esc(p.spot || p.room)}</b><span class="n">${n === 1 ? '1 thing' : n + ' things'}</span></span></button></li>`; }
function results() {
  if (!q.trim()) {
    if (!D.places.length) return `<div class="empty"><h2>Nothing saved yet</h2><p>Start with one shelf or bin. Take a photo, then list what's in it.</p></div>`;
    const recent = [...D.items].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4), rooms = [...new Set(D.places.map((p) => p.room))];
    if (room && !rooms.includes(room)) room = '';
    const shown = D.places.filter((p) => !room || p.room === room);
    return `${recent.length ? `<h2 class="lab">Just put away</h2><ul class="list two">${recent.map((i) => itemRow(i)).join('')}</ul>` : ''}
      <h2 class="lab">Places</h2>${rooms.length > 1 ? `<div class="chips" style="margin-bottom:12px"><button data-room="" aria-pressed="${!room}">All</button>${rooms.map((r) => `<button data-room="${esc(r)}" aria-pressed="${room === r}">${esc(r)}</button>`).join('')}</div>` : ''}
      ${(room ? [room] : rooms).map((r) => `${rooms.length > 1 && !room ? `<h3 class="lab" style="margin-top:14px">${esc(r)}</h3>` : ''}<ul class="list two">${shown.filter((p) => p.room === r).map(placeRow).join('')}</ul>`).join('')}`;
  }
  const hit = searchItems(D, q);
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
      <div class="card"><form data-add="${p.id}"><label for="more" style="margin-top:0">Put something here</label><div style="display:flex;gap:8px"><input class="f" id="more" maxlength="80" placeholder="Ice skates" autocomplete="off" enterkeyhint="done"><button class="go" style="flex:none;min-height:54px;font-size:17px">Add</button></div></form></div>
      <div class="card">${things.length ? things.map((i) => `<div class="tight"><button class="t" data-item="${i.id}">${esc(i.name)}${i.note ? `<span>${esc(i.note)}</span>` : ''}</button></div>`).join('') : '<p class="hint">Nothing is saved in this place yet.</p>'}</div>
      <div class="row"><button class="alt" data-edit="${p.id}">Rename or change photo</button><button class="alt warn" data-kill="${p.id}">Delete this place</button></div></main>`;
    return undefined;
  }
  if (w === 'family') return family();
  const had = document.activeElement?.id === 'q';
  app.innerHTML = hero('Found It', esc(D.family.name), '', `<div class="search">${ICON.find}<input id="q" type="search" placeholder="What are you looking for?" aria-label="What are you looking for?" autocomplete="off" autocorrect="off" enterkeyhint="search" value="${esc(q)}"><button id="clear" aria-label="Clear" ${q ? '' : 'hidden'}>✕</button></div>`)
    + `<main class="wrap" id="res">${results()}</main><div class="fab"><div><button class="go" data-new="">Put something away</button></div></div>`;
  $('q').oninput = () => { q = $('q').value; $('clear').hidden = !q; $('res').innerHTML = results(); };
  $('clear').onclick = () => { q = ''; $('q').value = ''; $('clear').hidden = true; $('res').innerHTML = results(); $('q').focus(); };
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
const SHELF = `<svg class="shelf" viewBox="0 0 430 190" aria-hidden="true"><path d="M10 176h410M10 92h410" stroke="#1b2733" stroke-width="10" stroke-linecap="round"/><g stroke="#1b2733" stroke-width="5" stroke-linejoin="round"><path d="M34 34h92v53H34z" fill="#0b7a75"/><path d="M28 24h104v14H28z" fill="#12a39c"/><path d="M160 46h70v41h-70z" fill="#fff"/><path d="M252 87V40l30-18 30 18v47z" fill="#ff7f50"/><circle cx="364" cy="62" r="25" fill="#fff"/><path d="M40 118h120v53H40z" fill="#e9a15b"/><path d="M40 118h120l-14-14H54z" fill="#f3b878"/><path d="M190 110h34v61h-34zM224 122h28v49h-28z" fill="#5b8def"/><path d="M284 118h112v53H284z" fill="#fff"/></g><path d="M56 52h48v16H56zM66 138h68v16H66zM306 138h68v14h-68z" fill="#1b2733"/><circle cx="340" cy="144" r="34" fill="none" stroke="#1b2733" stroke-width="9"/><path d="m365 168 22 18" stroke="#1b2733" stroke-width="13" stroke-linecap="round"/></svg>`;
let mode = '';
function start() {
  const m = /^join-([A-Za-z0-9-]+)$/.exec(where()); if (m && !mode) mode = 'join';
  const code = m ? m[1].toUpperCase() : '', me = esc(get('foundIt.me') || '');
  $('app').innerHTML = `<div class="start"><div class="wrap" style="width:100%">${SHELF}<h1>Found It</h1><p class="sub">Save where you put things. Later, search and see the exact shelf.</p>
    ${mode === 'new' ? `<form class="card" data-form="new"><label for="fam" style="margin-top:0">What should we call your family?</label><input class="f" id="fam" maxlength="40" placeholder="The Millers" autocomplete="off"><label for="me">Your first name</label><input class="f" id="me" maxlength="30" value="${me}" autocomplete="given-name"><div class="row"><button class="go">Create our family</button><button type="button" class="alt" data-mode="">Back</button></div></form>`
    : mode === 'join' ? `<form class="card" data-form="join"><label for="code" style="margin-top:0">Family code</label><input class="f" id="code" value="${esc(code)}" placeholder="ABCD-2345" maxlength="12" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" style="text-transform:uppercase;letter-spacing:2px;font-weight:700"><label for="me">Your first name</label><input class="f" id="me" maxlength="30" value="${me}" autocomplete="given-name"><div class="row"><button class="go">Join</button><button type="button" class="alt" data-mode="">Back</button></div></form>`
    : `<div class="card"><button class="go" data-mode="new" style="width:100%">Start our family</button><button class="alt" data-mode="join" style="width:100%;margin-top:10px">Join with a code</button><p class="hint" style="margin-top:12px">Free, with no email or password.</p></div>`}</div></div>`;
}

// ---- pop-ups ----
function dlg(html, big) { const d = $('dlg'); d.className = big ? 'big' : ''; d.innerHTML = html; if (!d.open) d.showModal(); return d; }
const shut = () => { if ($('dlg').open) $('dlg').close(); };
function ask(title, text, yes, bad = true) { return new Promise((ok) => { const d = dlg(`<h2>${esc(title)}</h2><p style="margin-top:8px">${esc(text)}</p><div class="row"><button class="alt" data-x="0">Cancel</button><button class="${bad ? 'alt warn' : 'go'}" data-x="1">${esc(yes)}</button></div>`); d.onclick = (e) => { const x = e.target.dataset?.x; if (x == null) return; d.onclick = null; d.onclose = null; d.close(); ok(x === '1'); }; d.onclose = () => ok(false); }); }
function askText(title, value, max, go) { return new Promise((ok) => { const d = dlg(`<form><h2>${esc(title)}</h2><input class="f" id="ans" maxlength="${max}" value="${esc(value)}" aria-label="${esc(title)}" style="margin-top:12px"><div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">${esc(go)}</button></div></form>`); d.querySelector('form').onsubmit = (e) => { e.preventDefault(); const v = $('ans').value.trim(); if (!v) return; d.onclose = null; d.close(); ok(v); }; d.querySelector('[data-x]').onclick = () => d.close(); d.onclose = () => ok(null); }); }

const ROOMS = ['Garage', 'Basement', 'Attic', 'Hall closet', 'Bedroom', 'Kitchen', 'Shed'];
// New or changed place. Resolves to its id.
function placeForm(p) {
  return new Promise((done) => {
    let ph = null, gone = false; const rooms = [...new Set([...D.places.map((x) => x.room), ...ROOMS])].slice(0, 9);
    const d = dlg(`<form><h2>${p ? 'Change this place' : 'A new place'}</h2><label for="rm">Room</label><input class="f" id="rm" maxlength="40" value="${esc(p?.room || '')}" placeholder="Garage" autocomplete="off"><div class="chips" style="margin-top:8px">${rooms.map((r) => `<button type="button" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
      <label for="sp">Shelf, bin or drawer <i>(optional)</i></label><input class="f" id="sp" maxlength="60" value="${esc(p?.spot || '')}" placeholder="Left shelf, blue bin" autocomplete="off">
      <label>Photo <i>(optional, one covers everything here)</i></label><div id="pv"></div><div class="row"><button type="button" class="alt" data-ph="cam">Take a photo</button><button type="button" class="alt" data-ph="lib">Choose a photo</button></div>
      <div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">Save</button></div></form>`);
    const view = () => { const s = ph?.thumb || (!gone && p?.thumb); $('pv').innerHTML = s ? `<div style="display:flex;gap:10px;align-items:center"><img class="pic" style="width:120px;height:90px" src="${esc(s)}" alt="The photo"><button type="button" class="link warn" data-nop>Remove photo</button></div>` : ''; };
    view(); let finished = false; const end = (v) => { if (finished) return; finished = true; d.onclick = null; d.onclose = null; if (d.open) d.close(); done(v); };
    d.onclose = () => end(null);
    d.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.r) $('rm').value = b.dataset.r; else if ('x' in b.dataset) end(null); else if ('nop' in b.dataset) { ph = null; gone = true; view(); } else if (b.dataset.ph) { const f = await choose(b.dataset.ph); if (f) { try { ph = await shrink(f); gone = false; view(); } catch (x) { toast('That photo couldn\'t be opened. Try another one.'); } } }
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
function itemForm(i) {
  const p = place(i.place);
  const d = dlg(`<h2>${esc(i.name)}</h2>${tag(p)}${i.note ? `<p style="margin-top:8px">${esc(i.note)}</p>` : ''}<div style="margin-top:12px">${p.photo ? `<button class="photo" data-photo="${p.id}"><img class="blur" src="${esc(p.thumb || '')}" alt=""><span>Tap to see the photo</span></button>` : '<p class="hint">No photo of this place yet.</p>'}</div>
    <p class="hint" style="margin-top:10px">Saved ${day(i.at)}${i.by ? ` by ${esc(i.by)}` : ''}</p><div class="row"><button class="go" data-a="move">Move it</button><button class="alt" data-a="edit">Edit</button></div><div class="row"><button class="alt" data-a="place">See everything there</button><button class="alt warn" data-a="del">Delete</button></div><div class="row"><button class="alt" data-a="x">Close</button></div>`);
  d.onclose = null;
  d.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a;
    if (b.dataset.photo) showPhoto(b); else if (a === 'x') shut(); else if (a === 'place') { shut(); goTo('place-' + p.id); }
    else if (a === 'del') { if (await ask(`Delete “${i.name}”?`, 'It will be gone for your whole family.', 'Delete')) if (await act(() => rpc('item_delete', { p_id: i.id }), 'Deleted')) render(); }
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
  if (f.dataset.add) { const v = $('more').value.trim(); if (!v) return; if (await act(() => rpc('add', { p_place: f.dataset.add, p_names: [v] }), 'Saved')) { put('foundIt.last', f.dataset.add); render(); $('more').focus(); } return; }
  const me = $('me').value.trim(), join = f.dataset.form === 'join', x = (join ? $('code') : $('fam')).value.trim();
  if (!x) { toast(join ? 'Type the family code.' : 'Give your family a name.'); return; } if (!me) { toast('Type your first name.'); $('me').focus(); return; }
  if (busy) return; busy = true; const go = f.querySelector('.go'); go.disabled = true;
  try {
    await signIn(); let r = join ? await rpc('join', { p_code: x, p_me: me }) : await rpc('create', { p_family: x, p_me: me });
    if (r?.error === 'same name') { if (await ask(`Are you the same ${me}?`, `There's already a ${me} in this family. If that's you on another phone, this one takes its place. If not, go back and use a different name.`, 'Yes, that\'s me', false)) r = await rpc('join', { p_code: x, p_me: me, p_same: true }); else r = { error: 'stay' }; }
    if (r?.error) { if (r.error !== 'stay') toast('That code doesn\'t match a family. Check it and try again.'); } else { put('foundIt.me', me); set(r); mode = ''; history.replaceState(null, '', location.pathname); render(); }
  } catch (err) { console.warn(err); toast(/already in a family/.test(err.message) ? 'This phone is already in a family.' : friendly(err)); if (/already in/.test(err.message)) { await load(); render(); } } finally { busy = false; go.disabled = false; }
});

// ---- start ----
if (D) render();
load().then(() => { if (!$('dlg').open && document.activeElement?.id !== 'q') render(); tidy(); }).catch(() => { render(); toast('Couldn\'t connect. Check your internet.'); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && D && !busy && !$('dlg').open) load().then(() => { if (!$('dlg').open && !['q', 'more'].includes(document.activeElement?.id)) render(); }); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
