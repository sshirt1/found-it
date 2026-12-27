// Found It's connector for Claude. The work is in mcp.js; this gives it the database and the photos.
// Deployed with "verify JWT" off: the secret key in the address is the way in, and found_it_claude() checks it.
import { handle } from './mcp.js';
const URL_ = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, H = { apikey: KEY, authorization: `Bearer ${KEY}` };
const file = (p: string) => p.split('/').map(encodeURIComponent).join('/');
Deno.serve((req: Request) => handle(req, (key: string) => ({
  async db(what: string, arg: unknown) {
    const r = await fetch(`${URL_}/rest/v1/rpc/found_it_claude`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ p_key: key, p_do: what, p_arg: arg }) }), b = await r.json();
    if (!r.ok) throw new Error(b?.message || `database ${r.status}`); return b;
  },
  async photo(path: string) {
    const r = await fetch(`${URL_}/storage/v1/object/found-it/${file(path)}`, { headers: H }); if (!r.ok) throw new Error('photo gone'); const a = new Uint8Array(await r.arrayBuffer());
    let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s);
  },
  async drop(paths: string[]) { await fetch(`${URL_}/storage/v1/object/found-it`, { method: 'DELETE', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ prefixes: paths }) }); },
})));
