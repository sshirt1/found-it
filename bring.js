// A list written somewhere else (by Claude, from a photo) → places, things and marks to save. No page code here (test/bring.test.mjs).
//   Room: Office
//   Photo: Wall of shelves
//   Place: Bookcase, shelf 1 left @ 12 9, 40 9, 40 24, 12 24 [shelf]
//   Books: / Games: / Things:      ← what the lines below are
//   - Big Trouble | Dave Barry
import { kindOf } from './house.js';
export function readBring(text) {
  const out = []; let room = null, photo = null, place = null, kind = ''; const bad = [];
  const R = (n) => { room = out.find((x) => x.room.toLowerCase() === n.toLowerCase()); if (!room) out.push(room = { room: n, photos: [], places: [] }); photo = place = null; kind = ''; };
  const P = (s) => { if (!room) R(''); place = room.places.find((x) => x.spot.toLowerCase() === s.toLowerCase()); if (!place) room.places.push(place = { spot: s, things: [] }); };
  for (let l of String(text || '').replace(/\r/g, '').split('\n')) {
    l = l.replace(/[*`_#>]{2,}/g, '').replace(/^\s*#+\s*/, '').trim(); if (!l || /^```/.test(l) || /^-{3,}$/.test(l)) continue;
    const m = /^(room|photo|picture|place|spot|shelf|books?|games?|board games?|things?|items?|other)\s*:\s*(.*)$/i.exec(l), k = m?.[1].toLowerCase(), v = m?.[2].trim();
    if (k === 'room') R(v.slice(0, 40)); else if (k === 'photo' || k === 'picture') { if (!room) R(''); room.photos.push(photo = { name: v.slice(0, 40), marks: [] }); }
    else if (k === 'place' || k === 'spot' || (k === 'shelf' && v)) {
      const at = /\s*@\s*([-\d.,;\s()%]+)/.exec(v), br = /\[([^\]]*)\]/.exec(v), s = v.replace(/\s*@.*$/, '').replace(/\s*\[[^\]]*\]/, '').trim().replace(/^./, (c) => c.toUpperCase()).slice(0, 90); if (!s) { bad.push(l); continue; } P(s); kind = '';
      if (at && photo) { const n = (at[1].match(/\d+(\.\d+)?/g) || []).map(Number), box = n.length === 4 ? [n[0], n[1], n[2], n[1], n[2], n[3], n[0], n[3]] : n; if (box.length === 8 && box.every((x) => x <= 100)) { const w = (br?.[1] || '').toLowerCase(), last = s.split(', ').pop(), guess = kindOf((/[a-z]+/i.exec(w) || [''])[0]) || last.split(' ').map(kindOf).find(Boolean) || 'spot', inn = +(/(\d+)\s*(?:shel|inside)/.exec(w)?.[1] || 0); if (!photo.marks.some((x) => x.s.toLowerCase() === s.toLowerCase())) photo.marks.push({ s, k: guess, q: [0, 2, 4, 6].map((i) => [box[i] / 100, box[i + 1] / 100]), ...(inn ? { in: Math.min(12, inn) } : {}) }); } else bad.push(l); }
    } else if (m && k !== 'shelf') { kind = /^book/.test(k) ? 'book' : /game/.test(k) ? 'game' : ''; if (v) for (const x of v.split(/\s*;\s*/)) thing(x); }
    else if (/^[-•*–]\s*|^\d+[.)]\s+/.test(l)) thing(l.replace(/^[-•*–]\s*|^\d+[.)]\s+/, '')); else if (/^found it/i.test(l)) continue; else bad.push(l);
  }
  function thing(t) { t = t.trim(); if (!t) return; let k = kind; const p = /^(book|game)\s*:\s*/i.exec(t); if (p) { k = p[1].toLowerCase(); t = t.slice(p[0].length); } if (!place) { if (!room) R(''); P(''); } const [name, more = ''] = t.split(/\s*\|\s*/); place.things.push({ name: name.slice(0, 80), kind: k, ...(k === 'book' && more ? { info: { by: more.slice(0, 120) } } : more ? { note: more.slice(0, 200) } : {}) }); }
  return { rooms: out.filter((r) => r.photos.length || r.places.some((p) => p.things.length) || r.room), bad };
}
// What to add: things that aren't there yet. Two copies in the list are two copies on the shelf.
export function fresh(things, there) { const have = new Map(); for (const x of there) { const k = x.toLowerCase(); have.set(k, (have.get(k) || 0) + 1); } return things.filter((x) => { const k = x.name.toLowerCase(), n = have.get(k) || 0; if (n) { have.set(k, n - 1); return false; } return true; }); }
// The question to send along with a photo
export const question = (rooms) => `Here is a photo of a place in my home. Please turn it into a list for my home organizer app, Found It. Answer with only the list, in a code block, in exactly this form:

Room: Office
Photo: Wall of shelves
Place: Bookcase, shelf 1 left @ 12 9, 40 9, 40 24, 12 24 [shelf]
Books:
- Big Trouble | Dave Barry
Games:
- Pandemic
Things:
- Stapler | black, in the back

The rules:
- One "Place:" line for every shelf, drawer, bin or cabinet you can see, even if it is empty or closed.
- After @ come its four corners: top left, top right, bottom right, bottom left. Each is "x y" in percent of the photo's width and height, so 0 0 is the top left corner of the photo and 100 100 the bottom right.
- In brackets: shelf, drawer, bin, cabinet or spot. For a closed cabinet use [cabinet].
- Name parts of one piece alike: "Bookcase, shelf 1 left", "Bookcase, shelf 1 right", "Bookcase, shelf 2". Shelf 1 is the top one. Cabinets are "Cabinet 1", "Cabinet 2" and so on, from the left.
- Books are written "Title | Author". Use the full, correct title. Leave out anything you can't read or aren't sure of.
- Only list what you can really see.${rooms.length ? `\n\nWhat I already have, so please use the same names where they fit:\n${rooms.map((r) => `${r.name}${r.spots.length ? ': ' + r.spots.slice(0, 40).join('; ') : ''}`).join('\n')}` : ''}`;
