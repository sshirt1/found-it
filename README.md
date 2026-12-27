# Found It

Remember where things are at home: search "ice skates", see the shelf, tap for a photo of it.

- A plain web page on GitHub Pages: `index.html`, `style.css`, `app.js`, `search.js` (forgiving search), `list.js` (spoken lists), `sw.js` (opens with no signal).
- `database.sql` sets up its own `found_it` section in the shared Supabase project (Gold Star Groove). The page can only call the `found_it_*` functions.
- No emails or passwords: each device makes its own sign-in, and a family is opened with its 8-character code. The code is the key.
- Photos: one per place, shrunk to under about 190 KB on the device (which also removes location data), in a private bucket only the family can open. The full photo loads only when tapped and is then kept on the device. Limits are in `found_it.lim()`: 150 photos a family, and no new photos once every app in the project together holds 700 MB of the free 1 GB.
- 🎤 Say a list: the browser's own speech service (free, nothing recorded or stored here) turns talking into words; `list.js` sorts the words into rooms, spots ("Left top shelf", "Dresser, top drawer", "Shelf 2") and things. Browsers with no speech service show a box for the keyboard's microphone. Nothing is saved until the person has looked over the list. A spot is just the place's `spot` text, so there's no extra table.
- 🎤 in the search box: a spoken question ("where are the ice skates?", "what's in the garage?", `askFor()` in `list.js`) is answered on the screen and out loud.
- The house: `families.rooms` holds each room and its furniture (`{ name, kind, count, first }`: 5 shelves, number 1 at the top). `house.js` names the shelves, understands "second from the bottom" and reads spoken furniture. A saved place is still just a room and words ("Left bookshelf, shelf 2"), so renaming a piece or a room rewrites those words (`found_it_house`). `whereBox()` in `app.js` is the one picker for where something is.
- The picture: `families.floors` lists the floors (top first), a room has `floor`, a closet has `in` (its room). A piece also has `wall`, `up` (high on the wall), `cols` (how many side by side) and `kind2`/`count2` (drawers under the shelves). `roomsPage()` draws the house, `roomPage()` one room from its doorway, `drawPiece()` the furniture with a button per shelf; `#room-<name>~<spot>` points at one shelf.
- Armoires and closet systems: a piece can have `lay`, columns of sections (`{ k, n, x, h }`: shelves, hanging rod, drawers, bins). `shapePage()` builds it by dragging, and can take in other pieces of the room; `found_it_house('shape')` saves it and moves everything saved in them along.
- From a photo: `photo.js` finds shelves by their long straight edges, on the device, with no AI service. The photo is never uploaded or kept.
- Labels (`#labels`): 2 × 4 inch, ten to a page (Avery 5163). `qr.js` makes the code, a link to `#place-<id>`; it holds no family code, so a stranger who scans one sees nothing.
- A bin's spot is its name, then its shelf ("Blue bin, left top shelf"): `holder()` tells them apart when a whole bin moves.
- Tests: `node test/house.test.mjs`, `node test/list.test.mjs` (the speech sorter; add any sentence that came out wrong), `bash test/run.sh` (database, needs Postgres 16), `node test/search.test.mjs`.
- After changing a file, raise the number in `CACHE` in `sw.js`.
