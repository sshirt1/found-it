# Found It

Remember where things are at home: search "ice skates", see the shelf, tap for a photo of it.

- A plain web page on GitHub Pages: `index.html`, `style.css`, `app.js`, `search.js` (forgiving search), `sw.js` (opens with no signal).
- `database.sql` sets up its own `found_it` section in the shared Supabase project (Gold Star Groove). The page can only call the `found_it_*` functions.
- No emails or passwords: each device makes its own sign-in, and a family is opened with its 8-character code. The code is the key.
- Photos: one per place, shrunk to under about 190 KB on the device (which also removes location data), in a private bucket only the family can open. The full photo loads only when tapped and is then kept on the device. Limits are in `found_it.lim()`: 150 photos a family, and no new photos once every app in the project together holds 700 MB of the free 1 GB.
- Tests: `bash test/run.sh` (database, needs Postgres 16), `node test/search.test.mjs`.
- After changing a file, raise the number in `CACHE` in `sw.js`.
