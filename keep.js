// What the family keeps an eye on: things running low, dates, loans that are due, things to let go of. And a copy of everything to keep.
let X = null; export const setup = (x) => { X = x; }; const $ = (id) => document.getElementById(id), esc = (s) => X.esc(s), care = (i) => i.care || {};
const WHAT = { expires: 'Expires', warranty: 'Warranty ends', replace: 'Replace', service: 'Service' }, OUT = { donate: 'Donate', sell: 'Sell', toss: 'Throw away' }, EVERY = [[0, 'Just once'], [1, 'Every month'], [2, 'Every 2 months'], [3, 'Every 3 months'], [6, 'Every 6 months'], [12, 'Every year'], [24, 'Every 2 years']];
// ---- dates ---- plain "2027-02-01", always the day it is where you are
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const daysTo = (date, now = today()) => Math.round((Date.parse(date) - Date.parse(now)) / 864e5);
// The same day some months later, or that month's last day; always after today
export function nextDate(date, every, now = today()) { const [y, m, d] = date.split('-').map(Number); for (let n = every; ; n += every) { const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate(), t = new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10); if (t > now) return t; } }
const nice = (date) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(y !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };
const away = (n) => (n < -1 ? `${-n} days ago` : n === -1 ? 'yesterday' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
// Everything with a date, soonest first: { i, date, days, loan }
export const dated = (items, now = today()) => items.flatMap((i) => [...(care(i).date ? [{ i, date: care(i).date }] : []), ...(i.lent && care(i).due ? [{ i, date: care(i).due, loan: true }] : [])]).map((x) => ({ ...x, days: daysTo(x.date, now) })).sort((a, b) => a.days - b.days || a.i.name.localeCompare(b.i.name));
const says = (x) => (x.loan ? `${esc(x.i.lent)} brings it back` : WHAT[care(x.i).what] || 'Expires');
const low = () => X.D().items.filter((i) => care(i).low), out = () => X.D().items.filter((i) => care(i).out);

// ---- on the home page and on a thing ----
export const badges = (i) => { const c = care(i), n = c.date ? daysTo(c.date) : 99, l = [...(c.low ? ['Running low'] : []), ...(n <= 30 ? [`${WHAT[c.what]} ${n < -1 || n > 1 ? nice(c.date) : away(n)}`] : []), ...(c.out ? [`To ${{ donate: 'donate', sell: 'sell', toss: 'throw away' }[c.out]}`] : []), ...(i.lent && c.due ? [`Due back ${nice(c.due)}`] : [])]; return l.map((t) => `<span class="lent care">${esc(t)}</span>`).join(''); };
export function homeCard() {
  const s = low().length, o = out().length, d = dated(X.D().items), soon = d.filter((x) => x.days <= 30), n = (k) => (k ? ` <i>${k}</i>` : '');
  return `<div class="trio"><button class="alt" data-go="shopping">🛒 Shopping${n(s)}</button><button class="alt" data-go="dates">📅 Dates${n(soon.length)}</button><button class="alt" data-go="declutter">📦 Let go${n(o)}</button></div>${soon.length ? `<button class="card prog" data-go="dates" style="margin-top:0"><b>📅 Coming up</b><span class="hint">${soon.slice(0, 3).map((x) => `${esc(x.i.name)}: ${says(x).replace(/^./, (c) => (x.loan ? c : c.toLowerCase()))} ${away(x.days)}`).join('<br>')}${soon.length > 3 ? `<br>and ${soon.length - 3} more` : ''}</span></button>` : ''}`;
}
export const itemChips = (i) => { const c = care(i); return `<div class="chips keepc"><button data-a="low" aria-pressed="${!!c.low}">🛒 Running low</button><button data-a="date" aria-pressed="${!!c.date}">📅 ${c.date ? `${WHAT[c.what]} ${esc(nice(c.date))}` : 'Add a date'}</button><button data-a="out" aria-pressed="${!!c.out}">📦 ${c.out ? OUT[c.out] : 'Let it go'}</button></div>`; };
const set = (i, p, done) => X.act(() => X.rpc('care', { p_id: i.id, p_set: p }), done);
const now = (i) => X.D().items.find((x) => x.id === i.id);
// A tap on one of those; back() shows the thing again
export async function itemTap(a, i, back) {
  if (a === 'low') { if (await set(i, { low: care(i).low ? null : true }, care(i).low ? 'Off the shopping list' : 'On the shopping list')) back(now(i)); return; }
  const d = X.dlg(a === 'out' ? `<h2>Let go of “${esc(i.name)}”?</h2><p class="hint">It goes on a list and stays where it is until you say it's gone.</p><div class="stack">${Object.entries(OUT).map(([k, n]) => `<button class="alt" data-o="${k}" aria-pressed="${care(i).out === k}">${n}</button>`).join('')}${care(i).out ? '<button class="alt" data-o="">Keep it after all</button>' : ''}<button class="alt" data-x>Cancel</button></div>`
    : `<form><h2>A date for “${esc(i.name)}”</h2><label for="kw">What happens then?</label><select class="f" id="kw">${Object.entries(WHAT).map(([k, n]) => `<option value="${k}" ${care(i).what === k ? 'selected' : ''}>${n}</option>`).join('')}</select><label for="kd">When?</label><input class="f" id="kd" type="date" min="2000-01-01" max="2099-12-31" required value="${esc(care(i).date || '')}"><label for="ke">Does it come around again?</label><select class="f" id="ke">${EVERY.map(([k, n]) => `<option value="${k}" ${(care(i).every || 0) === k ? 'selected' : ''}>${n}</option>`).join('')}</select><div class="row"><button type="button" class="alt" data-x>Cancel</button>${care(i).date ? '<button type="button" class="alt warn" data-none>Take the date off</button>' : ''}<button class="go">Save</button></div></form>`);
  d.onclose = null; const save = async (p, t) => { if (await set(i, p, t)) back(now(i)); };
  d.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) back(i); else if ('none' in b.dataset) save({ date: null, what: null, every: null }, 'Date taken off'); else if (b.dataset.o != null) save({ out: b.dataset.o || null }, b.dataset.o ? 'On the list' : 'Staying'); };
  const f = d.querySelector('form'); if (f) f.onsubmit = (e) => { e.preventDefault(); if ($('kd').value) save({ date: $('kd').value, what: $('kw').value, every: +$('ke').value || null }, 'Saved'); };
}
// Who has it, and when it should come back
export function lendForm(i, back) {
  const d = X.dlg(`<form><h2>Who has “${esc(i.name)}”?</h2><label for="lw">Name</label><input class="f" id="lw" maxlength="40" required autocomplete="off" value="${esc(i.lent || '')}"><label for="ld">Back by <i>(if you know)</i></label><input class="f" id="ld" type="date" min="2000-01-01" max="2099-12-31" value="${esc(care(i).due || '')}"><div class="row"><button type="button" class="alt" data-x>Cancel</button><button class="go">Save</button></div></form>`); d.onclose = null;
  d.onclick = (e) => { if (e.target.closest('[data-x]')) back(i); };
  d.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const who = $('lw').value.trim(), due = $('ld').value; if (!who) return; if (await X.act(async () => { if (who !== i.lent) await X.rpc('lend', { p_id: i.id, p_to: who }); if (due || care(i).due) await X.rpc('care', { p_id: i.id, p_set: { due: due || null } }); }, `Lent to ${who}`)) back(now(i)); };
}

// ---- the three pages ----
const row = (i, sub, btns) => `<div class="chk2"><div><button class="t" data-item="${i.id}"><b>${esc(i.name)}</b></button>${sub ? `<span class="hint">${sub}</span>` : ''}${X.tag(X.place(i.place))}</div><div class="row">${btns.map(([k, n, w]) => `<button class="alt${w ? ' warn' : ''}" data-k="${k}" data-id="${i.id}">${n}</button>`).join('')}</div></div>`;
const empty = (h, p) => `<div class="empty"><h2>${h}</h2><p>${p}</p></div>`;
let find = '';
const found = () => { const l = find.trim() ? X.search(find).filter((i) => !care(i).low).slice(0, 6) : []; return find.trim() ? l.map((i) => `<div class="tight"><span class="t">${esc(i.name)}<span>${esc(X.label(X.place(i.place)))}</span></span><button class="alt" style="flex:none" data-k="want" data-id="${i.id}">Add</button></div>`).join('') || '<p class="hint" style="margin-top:8px">Nothing by that name is saved, or it\'s on the list already.</p>' : ''; };
export const text = (l) => l.map((i) => `• ${i.name}${i.note ? ` (${i.note})` : ''}`).join('\n');
export function page(w) {
  let body;
  if (w === 'shopping') { const l = low(); body = `<div class="card" style="margin-top:0"><label for="kf" style="margin-top:0">What's running low?</label><input class="f" id="kf" value="${esc(find)}" placeholder="Garbage bags" autocomplete="off" enterkeyhint="search"><div id="kr">${found()}</div></div>${l.length ? `<div class="card">${l.map((i) => row(i, i.note ? esc(i.note) : '', [['got', 'Got it']])).join('')}</div><div class="row"><button class="alt" data-k="send">Send the list</button></div>` : empty('Nothing to buy', 'When something runs low, find it above or tap “Running low” on it.')}`; }
  else if (w === 'dates') { const l = dated(X.D().items), part = (h, k) => (k.length ? `<div class="card"><h2 style="font-size:21px">${h}</h2>${k.map((x) => row(x.i, `${says(x)} ${esc(nice(x.date))}, ${away(x.days)}`, x.loan ? [['back', 'It\'s back']] : [['done', care(x.i).every ? 'Done, next time' : 'Done']])).join('')}</div>` : ''); body = l.length ? part('Past', l.filter((x) => x.days < 0)) + part('In the next 30 days', l.filter((x) => x.days >= 0 && x.days <= 30)) + part('Later', l.filter((x) => x.days > 30)) : empty('No dates yet', 'Open something, like the air filters or the car seat, and tap “Add a date”.'); }
  else { const l = out(); body = l.length ? Object.entries(OUT).map(([k, n]) => { const t = l.filter((i) => care(i).out === k); return t.length ? `<div class="card"><h2 style="font-size:21px">${n} <span class="hint">${t.length}</span></h2>${t.map((i) => row(i, i.note ? esc(i.note) : '', [['keep', 'Keep it'], ['gone', 'It\'s gone', 1]])).join('')}</div>` : ''; }).join('') : empty('Nothing to let go of', 'Open something you don\'t need and tap “Let it go”. It waits here until it\'s out of the house.'); }
  $('app').innerHTML = X.hero({ shopping: 'Shopping', dates: 'Dates', declutter: 'Let go' }[w], { shopping: 'What\'s running low', dates: 'What\'s coming up', declutter: 'To donate, sell or throw away' }[w], '/') + `<main class="wrap">${body}</main>`;
  const again = () => { const y = scrollY; page(w); scrollTo(0, y); }; if ($('kf')) $('kf').oninput = () => { find = $('kf').value; $('kr').innerHTML = found(); };
  document.querySelector('main').onclick = async (e) => {
    const s = e.target.closest('[data-k]')?.dataset; if (!s) return; const i = s.id && X.D().items.find((x) => x.id === s.id), c = i && care(i); let ok = false;
    if (s.k === 'send') { const t = text(low()); try { if (navigator.share) await navigator.share({ text: t }); else { await navigator.clipboard.writeText(t); X.toast('Copied'); } } catch (x) { if (x.name !== 'AbortError') X.toast('That didn\'t work. Try again.'); } return; }
    if (!i) return;
    if (s.k === 'want') { ok = await set(i, { low: true }, 'On the shopping list'); if (ok) find = ''; } else if (s.k === 'got') ok = await set(i, { low: null }, 'Good'); else if (s.k === 'keep') ok = await set(i, { out: null }, 'Staying');
    else if (s.k === 'done') { const n = c.every && nextDate(c.date, c.every); ok = await set(i, n ? { date: n } : { date: null, what: null, every: null }, n ? `Next: ${nice(n)}` : 'Done'); }
    else if (s.k === 'back') ok = await X.act(() => X.rpc('lend', { p_id: i.id, p_to: '' }), 'Good');
    else if (s.k === 'gone') ok = await X.ask(`Is “${i.name}” out of the house?`, 'It comes off your lists for the whole family.', 'Yes, it\'s gone') && await X.act(() => X.rpc('item_delete', { p_id: i.id }), 'Gone');
    if (ok) again();
  };
}

// ---- a copy to keep ----
const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = '\'' + t; return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }; // a spreadsheet must never run a name as a formula
export function sheet(D) {
  const at = new Map(D.places.map((p) => [p.id, p])), rows = D.items.map((i) => { const p = at.get(i.place) || {}, c = care(i); return [p.room, p.spot, i.name, i.note, { book: 'Book', game: 'Game' }[i.kind] || '', i.info?.by, i.lent, c.due, c.low ? 'Yes' : '', c.date ? WHAT[c.what] : '', c.date, OUT[c.out], i.at ? today(new Date(i.at)) : '']; }).sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1]), undefined, { numeric: true }) || a[2].localeCompare(b[2]));
  return '\ufeff' + [['Room', 'Place', 'Thing', 'Note', 'Kind', 'Author', 'Lent to', 'Back by', 'Running low', 'Date for', 'Date', 'Let go', 'Saved on'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
export const everything = (D) => { const { code, ...family } = D.family, { claude, me, members, shots, ...rest } = D; return JSON.stringify({ app: 'Found It', saved: new Date().toISOString(), ...rest, family }, null, 1); }; // no family code: whoever has that can get in
export const copyCard = () => `<div class="card"><h2 style="font-size:21px">Keep a copy</h2><p class="hint">All ${X.many(X.D().items.length, 'thing')} and where they are. The spreadsheet opens in Excel, Numbers or Google Sheets. The full copy also has your rooms and marks. Your photos aren't in either one.</p><div class="row"><button class="go" data-save="csv">Spreadsheet</button><button class="alt" data-save="json">Full copy</button></div></div>`;
export async function saveCopy(k) {
  const D = X.D(), name = `Found It ${today()}.${k}`, type = k === 'csv' ? 'text/csv' : 'application/json', file = new File([k === 'csv' ? sheet(D) : everything(D)], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } } // a phone's own sheet can save it to Files
  const u = URL.createObjectURL(file), a = Object.assign(document.createElement('a'), { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); X.toast('Saved to your downloads');
}
