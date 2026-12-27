-- Found It: remember where things are at home. Everything lives in its own `found_it` schema, apart from every other
-- app in this Supabase project. The page can only call the public.found_it_* functions below; it can't read the tables.
-- Safe to run again.
--
-- Who's who: each device quietly makes its own sign-in the first time (no email, no password to remember). A family is
-- opened with its code, so the code is the key: anyone who has it can get in. The person who made the family can change it.
-- Photos: one per place (a shelf or a bin), kept in the private `found-it` storage bucket under <family id>/<photo id>.jpg.

create schema if not exists found_it;
revoke all on schema found_it from public, anon, authenticated;

create table if not exists found_it.families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  owner uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists found_it.members (
  user_id uuid primary key references auth.users (id) on delete cascade,   -- one family per device
  family_id uuid not null references found_it.families (id) on delete cascade,
  name text not null,
  joined_at timestamptz not null default now()
);
create index if not exists members_family on found_it.members (family_id);
create table if not exists found_it.places (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references found_it.families (id) on delete cascade,
  room text not null,
  spot text not null default '',
  photo text,                       -- the photo's file name, <photo id>.jpg
  thumb text,                       -- a tiny copy (about 4 KB) shown in lists, so the real photo loads only when tapped
  by_name text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists places_family on found_it.places (family_id);
create table if not exists found_it.items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references found_it.families (id) on delete cascade,
  place_id uuid not null references found_it.places (id) on delete cascade,
  name text not null,
  note text not null default '',
  by_name text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists items_family on found_it.items (family_id);
create index if not exists items_place on found_it.items (place_id);
-- who has something that was lent out, and since when
alter table found_it.items add column if not exists lent_to text not null default '';
alter table found_it.items add column if not exists lent_at timestamptz;
-- 'book', 'game' or nothing; info: {"by": "Dave Barry", "cover": 123 (Open Library's number for the cover), "seen": true (looked up already)}
alter table found_it.items add column if not exists kind text not null default '';
alter table found_it.items add column if not exists info jsonb not null default '{}';
-- the house, room by room: {"closet": {"name": "Closet", "done": false, "furn": [{"name": "Left bookshelf", "kind": "shelf", "count": 5, "first": "top"}]}}
-- "maps" in a room are photos of it with the shelves, cabinets and bins marked where they really are:
-- [{"id", "name": "Above the sink", "photo", "thumb", "w", "h", "marks": [{"s": "Cabinet 3" (the spot of its place), "k": "cabinet", "q": [[x, y] × 4, parts of 1], "in": 3 (shelves inside)}]}]
alter table found_it.families add column if not exists rooms jsonb not null default '{}';
-- the floors, top one first; a room has "floor", and a closet has "in" (the room it belongs to)
alter table found_it.families add column if not exists floors jsonb not null default '[]';
create table if not exists found_it.tries (user_id uuid not null, at timestamptz not null default now());
create index if not exists tries_user on found_it.tries (user_id, at);
alter table found_it.families enable row level security;
alter table found_it.members enable row level security;
alter table found_it.places enable row level security;
alter table found_it.items enable row level security;
alter table found_it.tries enable row level security;
-- Claude: a secret address for the family's connector (supabase/functions/found-it), the photos waiting for it, and what it saved.
alter table found_it.families add column if not exists claude_key text unique;
alter table found_it.families add column if not exists claude_at timestamptz;   -- last time it was used
create table if not exists found_it.shots (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references found_it.families (id) on delete cascade,
  room text not null,
  spot text not null default '',      -- the cabinet or drawer it's the inside of; '' for a photo of the room
  map text not null default '',       -- the photo map it's a reading copy of
  parts text[] not null,              -- file names: the whole photo, then close-ups of it. Gone once it has been read
  by_name text not null default '',
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists shots_family on found_it.shots (family_id);
create table if not exists found_it.claude_log (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references found_it.families (id) on delete cascade,
  room text not null, what text not null, items uuid[] not null default '{}', at timestamptz not null default now(), undone boolean not null default false,
  was jsonb not null default '[]'   -- how changed things were before, so it can be put back
);
create index if not exists claude_log_family on found_it.claude_log (family_id, at);
alter table found_it.shots enable row level security;
alter table found_it.claude_log enable row level security;

-- ---- limits (one place to change them) ----
create or replace function found_it.lim(k text) returns bigint language sql immutable as $$
  select case k when 'photos' then 1000 when 'places' then 1000 when 'items' then 10000 when 'members' then 20
    when 'all_photos_bytes' then 850000000 end::bigint   -- of the free 1 GB, for every app in the project together
$$;

-- ---- helpers ----
create or replace function found_it.clean(t text, n int) returns text language sql immutable as $$
  select left(btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')), n)
$$;
create or replace function found_it.my_family() returns uuid language sql stable security definer set search_path = '' as $$
  select family_id from found_it.members where user_id = auth.uid()
$$;
create or replace function found_it.need() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare f uuid := found_it.my_family();
begin if f is null then raise exception 'no family'; end if; return f; end $$;
create or replace function found_it.my_name() returns text language sql stable security definer set search_path = '' as $$
  select name from found_it.members where user_id = auth.uid()
$$;
-- 8 letters and numbers, without the ones that look alike (0 O 1 I L)
create or replace function found_it.new_code() returns text language plpgsql volatile set search_path = '' as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text; b bytea;
begin
  loop
    b := extensions.gen_random_bytes(16);
    select string_agg(substr(a, 1 + get_byte(b, i) % 31, 1), '') into c from generate_series(0, 7) i;
    exit when not exists (select 1 from found_it.families where code = c);
  end loop;
  return c;
end $$;

-- ---- what the page can call ----
-- Everything in one go (the page keeps a copy, so searching works with no signal).
create or replace function public.found_it_all() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare f uuid := found_it.my_family(); r jsonb;
begin
  if f is null then return null; end if;
  select jsonb_build_object(
    'family', jsonb_build_object('id', x.id, 'name', x.name, 'code', x.code, 'mine', x.owner = auth.uid(), 'floors', x.floors,
      'rooms', (select coalesce(jsonb_agg(v order by lower(v->>'name')), '[]') from jsonb_each(x.rooms) e(k, v))),
    'me', found_it.my_name(),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.name, 'owner', m.user_id = x.owner, 'me', m.user_id = auth.uid()) order by m.joined_at), '[]') from found_it.members m where m.family_id = f),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'room', p.room, 'spot', p.spot, 'photo', p.photo, 'thumb', p.thumb, 'at', p.updated_at) order by lower(p.room), lower(p.spot)), '[]') from found_it.places p where p.family_id = f),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'place', i.place_id, 'name', i.name, 'note', i.note, 'by', i.by_name, 'at', i.updated_at, 'lent', i.lent_to, 'lentAt', i.lent_at, 'kind', i.kind, 'info', i.info, 'care', i.care) order by lower(i.name)), '[]') from found_it.items i where i.family_id = f),
    'shots', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'room', s.room, 'spot', s.spot, 'map', s.map, 'parts', to_jsonb(s.parts), 'done', s.done_at is not null, 'at', s.created_at) order by s.created_at), '[]') from found_it.shots s where s.family_id = f),
    'log', (select coalesce(jsonb_agg(l order by l->>'at' desc), '[]') from (select jsonb_build_object('id', g.id, 'room', g.room, 'what', g.what, 'n', cardinality(g.items) + jsonb_array_length(g.was), 'at', g.at) l from found_it.claude_log g where g.family_id = f and not g.undone and g.at > now() - interval '7 days' order by g.at desc limit 20) q),
    'claude', jsonb_build_object('on', x.claude_key is not null, 'at', x.claude_at),
    'photoLimit', found_it.lim('photos')) into r
  from found_it.families x where x.id = f;
  return r;
end $$;

create or replace function public.found_it_create(p_family text, p_me text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid; n text := found_it.clean(p_family, 40); me text := found_it.clean(p_me, 30);
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if n = '' or me = '' then raise exception 'name needed'; end if;
  if found_it.my_family() is not null then raise exception 'already in a family'; end if;
  insert into found_it.families (name, code, owner) values (n, found_it.new_code(), auth.uid()) returning id into f;
  insert into found_it.members (user_id, family_id, name) values (auth.uid(), f, me);
  return public.found_it_all();
end $$;

create or replace function public.found_it_join(p_code text, p_me text, p_same boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid; old uuid; me text := found_it.clean(p_me, 30); c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if me = '' then raise exception 'name needed'; end if;
  if found_it.my_family() is not null then raise exception 'already in a family'; end if;
  perform pg_advisory_xact_lock(hashtext('found_it' || auth.uid()::text));
  if (select count(*) from found_it.tries where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then raise exception 'too many tries'; end if;
  select id into f from found_it.families where code = c;
  if f is null then
    -- a raise would undo this insert, so a wrong code answers with an error field instead
    insert into found_it.tries (user_id) values (auth.uid());
    delete from found_it.tries where at < now() - interval '1 day';
    return jsonb_build_object('error', 'wrong code');
  end if;
  -- the same person on a new phone (or a browser that forgot): their old device's place is handed over, if they say so
  select user_id into old from found_it.members where family_id = f and lower(name) = lower(me) order by joined_at limit 1;
  if old is not null then
    if not p_same then return jsonb_build_object('error', 'same name'); end if;
    update found_it.families set owner = auth.uid() where id = f and owner = old;
    delete from found_it.members where user_id = old;
  end if;
  if (select count(*) from found_it.members where family_id = f) >= found_it.lim('members') then raise exception 'family is full'; end if;
  insert into found_it.members (user_id, family_id, name) values (auth.uid(), f, me);
  return public.found_it_all();
end $$;

-- Leave. The last one out closes the family (the page deletes its photos first); if the owner leaves, the next member takes over.
create or replace function public.found_it_leave() returns void language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); nxt uuid;
begin
  delete from found_it.members where user_id = auth.uid();
  select user_id into nxt from found_it.members where family_id = f order by joined_at limit 1;
  if nxt is null then delete from found_it.families where id = f;
  else update found_it.families set owner = nxt where id = f and owner = auth.uid(); end if;
end $$;
-- Owner only: a new code (the old one stops working), taking a device out, renaming, or deleting it all.
create or replace function public.found_it_manage(p_do text, p_arg text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need();
begin
  if not exists (select 1 from found_it.families where id = f and owner = auth.uid()) then raise exception 'owner only'; end if;
  if p_do = 'code' then update found_it.families set code = found_it.new_code(), claude_key = null where id = f; -- the connector's address changes too
  elsif p_do = 'remove' then delete from found_it.members where family_id = f and user_id = p_arg::uuid and user_id <> auth.uid();
  elsif p_do = 'rename' then update found_it.families set name = found_it.clean(p_arg, 40) where id = f and found_it.clean(p_arg, 40) <> '';
  elsif p_do = 'delete' then delete from found_it.families where id = f; return null;
  else raise exception 'unknown'; end if;
  return public.found_it_all();
end $$;

-- Add or change a place. p_photo: null = leave it, '' = no photo, or a file name that has been uploaded.
create or replace function public.found_it_place(p_id uuid, p_room text, p_spot text, p_photo text default null, p_thumb text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); r text := found_it.clean(p_room, 40); s text := found_it.clean(p_spot, 90); v uuid;
begin
  if r = '' then raise exception 'name needed'; end if;
  if p_photo <> '' and p_photo !~ '^[0-9a-f-]{36}\.jpg$' then raise exception 'bad photo'; end if;
  if p_thumb <> '' and (length(p_thumb) > 12000 or p_thumb !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then raise exception 'bad photo'; end if;
  if p_id is null then
    if (select count(*) from found_it.places where family_id = f) >= found_it.lim('places') then raise exception 'too many places'; end if;
    insert into found_it.places (family_id, room, spot, photo, thumb, by_name) values (f, r, s, nullif(p_photo, ''), nullif(p_thumb, ''), found_it.my_name()) returning id into v;
  else
    update found_it.places set room = r, spot = s, photo = case when p_photo is null then photo else nullif(p_photo, '') end,
      thumb = case when p_photo is null then thumb else nullif(p_thumb, '') end, by_name = found_it.my_name(), updated_at = now()
      where id = p_id and family_id = f returning id into v;
    if v is null then raise exception 'not found'; end if;
  end if;
  return v;
end $$;
create or replace function public.found_it_place_delete(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from found_it.places where id = p_id and family_id = found_it.need()
$$;

-- Add several things to one place at once.
create or replace function public.found_it_add(p_place uuid, p_names text[], p_note text default '') returns int language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); n int;
begin
  if not exists (select 1 from found_it.places where id = p_place and family_id = f) then raise exception 'not found'; end if;
  if (select count(*) from found_it.items where family_id = f) + coalesce(array_length(p_names, 1), 0) > found_it.lim('items') then raise exception 'too many things'; end if;
  insert into found_it.items (family_id, place_id, name, note, by_name)
    select f, p_place, found_it.clean(x, 80), found_it.clean(p_note, 200), found_it.my_name() from unnest(p_names) x where found_it.clean(x, 80) <> '';
  get diagnostics n = row_count; return n;
end $$;
create or replace function public.found_it_item(p_id uuid, p_place uuid, p_name text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need();
begin
  if found_it.clean(p_name, 80) = '' then raise exception 'name needed'; end if;
  if not exists (select 1 from found_it.places where id = p_place and family_id = f) then raise exception 'not found'; end if;
  update found_it.items set place_id = p_place, name = found_it.clean(p_name, 80), note = found_it.clean(p_note, 200), by_name = found_it.my_name(), updated_at = now() where id = p_id and family_id = f;
  if not found then raise exception 'not found'; end if;
end $$;
create or replace function public.found_it_item_delete(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from found_it.items where id = p_id and family_id = found_it.need()
$$;

-- What a family keeps an eye on, apart from info, so that editing a thing never loses it: low (on the shopping list), date with what it's for and every how many months it comes back, out (to let go of), due (when a loan comes back)
alter table found_it.items add column if not exists care jsonb not null default '{}';
create or replace function found_it.care(c jsonb) returns jsonb language plpgsql stable as $$
declare d text; k text;
begin
  foreach k in array array['date', 'due'] loop d := coalesce(c->>k, ''); if d <> '' then begin if d !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' then raise exception 'x'; end if; perform d::date; exception when others then raise exception 'bad date'; end; end if; end loop;
  return jsonb_strip_nulls(jsonb_build_object('low', case when c->>'low' = 'true' then true end, 'due', nullif(c->>'due', ''), 'out', case when c->>'out' in ('donate', 'sell', 'toss') then c->>'out' end))
    || case when coalesce(c->>'date', '') = '' then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object('date', c->>'date', 'what', case when c->>'what' in ('expires', 'warranty', 'replace', 'service') then c->>'what' else 'expires' end, 'every', case when c->>'every' in ('1', '2', '3', '6', '12', '24') then (c->>'every')::int end)) end;
end $$;
-- Changes only what's in p_set; null takes something off
create or replace function public.found_it_care(p_id uuid, p_set jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need();
begin
  if jsonb_typeof(p_set) is distinct from 'object' then raise exception 'bad list'; end if;
  update found_it.items set care = found_it.care(care || p_set) where id = p_id and family_id = f; if not found then raise exception 'not found'; end if;
end $$;
-- Lent out (a name), or back again (nothing). When it was put away stays the same.
create or replace function public.found_it_lend(p_id uuid, p_to text) returns void language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); t text := found_it.clean(p_to, 40);
begin
  update found_it.items set lent_to = t, lent_at = case when t = '' then null else now() end, care = care - 'due' where id = p_id and family_id = f;
  if not found then raise exception 'not found'; end if;
end $$;
-- Everything in one place goes to another, and the first place is taken away. Gives back a photo that nothing uses any more.
create or replace function public.found_it_join_places(p_from uuid, p_to uuid) returns text language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); a found_it.places; b found_it.places; spare text;
begin
  select * into a from found_it.places where id = p_from and family_id = f for update; if not found then raise exception 'not found'; end if;
  select * into b from found_it.places where id = p_to and family_id = f for update; if not found or a.id = b.id then raise exception 'not found'; end if;
  update found_it.items set place_id = b.id where place_id = a.id;
  if b.photo is null and a.photo is not null then update found_it.places set photo = a.photo, thumb = a.thumb where id = b.id; else spare := a.photo; end if;
  delete from found_it.places where id = a.id; return spare;
end $$;
-- A room on the family's to-do list: 'todo', 'done' or 'gone' (off the list).
create or replace function public.found_it_room_mark(p_room text, p_state text) returns void language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); n text := found_it.clean(p_room, 40);
begin
  if n = '' or p_state not in ('todo', 'done', 'gone') then raise exception 'bad room'; end if;
  if p_state = 'gone' then update found_it.families set rooms = rooms - lower(n) where id = f; return; end if;
  update found_it.families set rooms = rooms || jsonb_build_object(lower(n), coalesce(rooms->lower(n), '{}') || jsonb_build_object('name', n, 'done', p_state = 'done')) where id = f and (rooms ? lower(n) or (select count(*) from jsonb_object_keys(rooms)) < 60);
end $$;

-- Setting up the house. 'build': floors and rooms. 'rooms': add these names. 'rename': a room gets a new name, and so do its places.
-- 'shape': a piece built section by section. 'piece': add or change a piece of furniture; p_arg.old is its name until now, p_arg.parts pairs of old and new shelf names. 'unpiece': take one off the list.
create or replace function public.found_it_house(p_do text, p_room text, p_arg jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); h jsonb; k text := lower(found_it.clean(p_room, 40)); n text; x text; one jsonb; old text; list jsonb; c int; fl jsonb; r jsonb; par text; lay jsonb; gone text[];
begin
  select rooms, floors into h, fl from found_it.families where id = f for update;
  if p_do = 'rooms' then
    for x in select found_it.clean(v, 40) from jsonb_array_elements_text(p_arg) v limit 60 loop
      if x <> '' and not h ? lower(x) and (select count(*) from jsonb_object_keys(h)) < 60 then h := h || jsonb_build_object(lower(x), jsonb_build_object('name', x, 'done', false)); end if;
    end loop;
  elsif p_do = 'build' then -- the floors, and where each room is; rooms that are new are added
    if jsonb_typeof(p_arg->'floors') = 'array' then select coalesce(jsonb_agg(found_it.clean(v, 30)), '[]') into fl from (select v from jsonb_array_elements_text(p_arg->'floors') v where found_it.clean(v, 30) <> '' limit 8) q; end if;
    for r in select v from jsonb_array_elements(p_arg->'rooms') v limit 60 loop
      n := found_it.clean(r->>'name', 40); par := lower(found_it.clean(r->>'in', 40)); if n = '' then continue; end if;
      if not h ? lower(n) and (select count(*) from jsonb_object_keys(h)) >= 60 then raise exception 'too many places'; end if;
      -- a closet goes in a room, never in another closet or in itself
      if par <> '' and (par = lower(n) or not h ? par or coalesce(h->par->>'in', '') <> '' or exists (select 1 from jsonb_each(h) e where lower(e.value->>'in') = lower(n))) then raise exception 'bad closet'; end if;
      h := h || jsonb_build_object(lower(n), coalesce(h->lower(n), jsonb_build_object('name', n, 'done', false)) || jsonb_build_object('floor', found_it.clean(coalesce(case when par <> '' then h->par->>'floor' end, r->>'floor'), 30), 'in', coalesce(case when par <> '' then h->par->>'name' end, '')));
      select coalesce(jsonb_object_agg(e.key, case when lower(e.value->>'in') = lower(n) then e.value || jsonb_build_object('floor', h->lower(n)->>'floor') else e.value end), '{}') into h from jsonb_each(h) e;
    end loop;
  elsif p_do = 'order' then -- furniture from left to right
    select coalesce(jsonb_agg(v order by array_position(array(select lower(o) from jsonb_array_elements_text(p_arg) o), lower(v->>'name')), i), '[]') into list from jsonb_array_elements(coalesce(h->k->'furn', '[]')) with ordinality e(v, i);
    if not h ? k then raise exception 'bad room'; end if; h := jsonb_set(h, array[k, 'furn'], list);
  elsif p_do = 'shape' then -- a piece with its own shape, maybe made out of others (drop); moves: pairs of old and new spots
    one := h->k; if one is null then raise exception 'bad room'; end if; list := coalesce(one->'furn', '[]');
    old := lower(found_it.clean(p_arg->>'old', 40)); n := replace(found_it.clean(p_arg->>'name', 40), ',', '');
    gone := array(select lower(found_it.clean(v, 40)) from jsonb_array_elements_text(coalesce(p_arg->'drop', '[]')) v) || case when old = '' then '{}'::text[] else array[old] end;
    if n = '' or jsonb_typeof(p_arg->'lay') is distinct from 'array' or coalesce(p_arg->>'wall', '') not in ('', 'left', 'back', 'right', 'front', 'middle') then raise exception 'bad piece'; end if;
    if exists (select 1 from jsonb_array_elements(list) v where lower(v->>'name') = lower(n) and lower(v->>'name') <> all(gone)) then raise exception 'same name'; end if;
    select jsonb_agg(jsonb_build_object('w', least(20, greatest(0.2, coalesce((cc->>'w')::numeric, 1))), 's', s) order by ci) into lay from (
      select cc, ci, (select jsonb_agg(jsonb_build_object('k', x1->>'k', 'n', least(30, greatest(1, coalesce((x1->>'n')::int, 1))), 'x', coalesce((x1->>'x')::boolean, false), 'h', least(50, greatest(0.1, coalesce((x1->>'h')::numeric, 1)))) || case when x1->>'k' = 'cabinet' then jsonb_build_object('i', (select coalesce(jsonb_agg(least(12, greatest(0, v::int)) order by vi), '[]') from jsonb_array_elements_text(coalesce(x1->'i', '[]')) with ordinality t(v, vi) where vi <= 30)) else '{}' end order by si)
        from jsonb_array_elements(cc->'s') with ordinality z(x1, si) where si <= 14 and x1->>'k' in ('shelf', 'drawer', 'bin', 'box', 'basket', 'cubby', 'hook', 'section', 'rod', 'cabinet')) s
      from jsonb_array_elements(p_arg->'lay') with ordinality y(cc, ci) where ci <= 6) q where s is not null;
    if lay is null or (select sum((s->>'n')::int) from jsonb_array_elements(lay) cc, jsonb_array_elements(cc->'s') s) > 80 then raise exception 'bad piece'; end if;
    r := jsonb_build_object('name', n, 'kind', '', 'count', 0, 'first', 'top', 'wall', coalesce(p_arg->>'wall', ''), 'up', coalesce((p_arg->>'up')::boolean, false), 'cols', 0, 'kind2', '', 'count2', 0, 'lay', lay);
    -- it takes the place of the first piece it was made from
    select min(i) into c from jsonb_array_elements(list) with ordinality e(v, i) where lower(v->>'name') = any(gone);
    if c is null and jsonb_array_length(list) >= 40 then raise exception 'too many places'; end if;
    select jsonb_agg(v order by i) into list from (select case when i = c then r else v end v, i from jsonb_array_elements(list) with ordinality e(v, i) where i = c or lower(v->>'name') <> all(gone) union all select r, 1000 where c is null) q;
    h := h || jsonb_build_object(k, one || jsonb_build_object('furn', list));
    update found_it.places p set spot = left(coalesce(
        (select m->>1 from jsonb_array_elements(coalesce(p_arg->'moves', '[]')) m where lower(m->>0) = lower(p.spot) limit 1),
        (select left(p.spot, length(p.spot) - length(m->>0)) || lower(left(m->>1, 1)) || substr(m->>1, 2) from jsonb_array_elements(coalesce(p_arg->'moves', '[]')) m where right(lower(p.spot), length(m->>0) + 2) = ', ' || lower(m->>0) order by length(m->>0) desc limit 1),
        (select n || substr(p.spot, length(g) + 1) from unnest(gone) g where lower(p.spot) = g or left(lower(p.spot), length(g) + 2) = g || ', ' limit 1), p.spot), 90)
      where family_id = f and lower(room) = k;
    -- two places that became one are put together
    for r in select jsonb_agg(id order by (photo is null), id) from found_it.places where family_id = f and lower(room) = k group by lower(spot) having count(*) > 1 loop
      update found_it.items set place_id = (r->>0)::uuid where place_id in (select v::uuid from jsonb_array_elements_text(r) v); delete from found_it.places where id in (select v::uuid from jsonb_array_elements_text(r) v) and id <> (r->>0)::uuid;
    end loop;
  elsif p_do = 'rename' then
    n := found_it.clean(p_arg->>'name', 40); if n = '' or k = '' then raise exception 'bad room'; end if;
    if lower(n) <> k and (h ? lower(n) or exists (select 1 from found_it.places where family_id = f and lower(room) = lower(n))) then raise exception 'same name'; end if;
    h := (h - k) || jsonb_build_object(lower(n), coalesce(h->k, '{"done": false}') || jsonb_build_object('name', n));
    select coalesce(jsonb_object_agg(e.key, case when lower(e.value->>'in') = k then e.value || jsonb_build_object('in', n) else e.value end), '{}') into h from jsonb_each(h) e;
    update found_it.places set room = n where family_id = f and lower(room) = k;
  elsif p_do in ('piece', 'unpiece') then
    if k = '' then raise exception 'bad room'; end if;
    old := lower(found_it.clean(p_arg->>'old', 40)); one := coalesce(h->k, jsonb_build_object('name', found_it.clean(p_room, 40), 'done', false)); list := coalesce(one->'furn', '[]');
    if p_do = 'unpiece' then
      select coalesce(jsonb_agg(v order by i), '[]') into list from jsonb_array_elements(list) with ordinality e(v, i) where lower(v->>'name') <> old;
    else
      n := replace(found_it.clean(p_arg->>'name', 40), ',', ''); c := least(30, greatest(0, coalesce((p_arg->>'count')::int, 0)));
      if n = '' or coalesce(p_arg->>'kind', '') not in ('', 'shelf', 'drawer', 'bin', 'box', 'basket', 'cubby', 'hook', 'section') or coalesce(p_arg->>'first', 'top') not in ('top', 'bottom', 'left', 'right')
        or coalesce(p_arg->>'kind2', '') not in ('', 'shelf', 'drawer', 'bin', 'box', 'basket', 'cubby', 'hook', 'section') or coalesce(p_arg->>'wall', '') not in ('', 'left', 'back', 'right', 'front', 'middle') then raise exception 'bad piece'; end if;
      if lower(n) <> old and exists (select 1 from jsonb_array_elements(list) v where lower(v->>'name') = lower(n)) then raise exception 'same name'; end if;
      if jsonb_array_length(list) >= 40 then raise exception 'too many places'; end if;
      select jsonb_build_object('name', n, 'kind', coalesce(p_arg->>'kind', ''), 'count', c, 'first', coalesce(p_arg->>'first', 'top'), 'wall', coalesce(p_arg->>'wall', ''), 'up', coalesce((p_arg->>'up')::boolean, false),
        'cols', least(8, greatest(0, coalesce((p_arg->>'cols')::int, 0))), 'kind2', coalesce(p_arg->>'kind2', ''), 'count2', least(30, greatest(0, coalesce((p_arg->>'count2')::int, 0)))) into x;
      if exists (select 1 from jsonb_array_elements(list) v where lower(v->>'name') = old) then
        select jsonb_agg(case when lower(v->>'name') = old then x::jsonb else v end order by i) into list from jsonb_array_elements(list) with ordinality e(v, i);
      else list := list || jsonb_build_array(x::jsonb); end if;
      -- "Left bookshelf, top shelf": the words between the commas are changed one by one, wherever the piece is named
      if old <> '' then
        update found_it.places p set spot = left(coalesce((select string_agg(case when lower(w) = old then n
            when lower(before) = old then coalesce((select m->>1 from jsonb_array_elements(coalesce(p_arg->'parts', '[]')) m where lower(m->>0) = lower(w) limit 1), w) else w end, ', ' order by i)
          from (select btrim(v) as w, i, lag(btrim(v)) over (order by i) as before from regexp_split_to_table(p.spot, ',') with ordinality e(v, i)) q), ''), 90)
        where family_id = f and lower(room) = k and position(old in lower(p.spot)) > 0;
      end if;
    end if;
    h := h || jsonb_build_object(k, one || jsonb_build_object('furn', list));
  else raise exception 'bad room'; end if;
  update found_it.families set rooms = h, floors = fl where id = f;
end $$;

-- Several things for one place at once, with what they are: [{"name", "note", "kind", "info"}]
create or replace function found_it.info(i jsonb) returns jsonb language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object('by', nullif(found_it.clean(i->>'by', 120), ''), 'cover', case when i->>'cover' ~ '^[1-9][0-9]{0,11}$' then (i->>'cover')::bigint end, 'seen', case when i->>'seen' = 'true' then true end, 'unsure', case when i->>'unsure' = 'true' then true end, 'gone', case when i->>'gone' = 'true' then true end))
$$;
create or replace function public.found_it_add_more(p_place uuid, p_items jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); n int;
begin
  if not exists (select 1 from found_it.places where id = p_place and family_id = f) then raise exception 'not found'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 or exists (select 1 from jsonb_array_elements(p_items) x where coalesce(x->>'kind', '') not in ('', 'book', 'game')) then raise exception 'bad list'; end if;
  if (select count(*) from found_it.items where family_id = f) + jsonb_array_length(p_items) > found_it.lim('items') then raise exception 'too many things'; end if;
  insert into found_it.items (family_id, place_id, name, note, by_name, kind, info)
    select f, p_place, found_it.clean(x->>'name', 80), found_it.clean(x->>'note', 200), found_it.my_name(), coalesce(x->>'kind', ''), found_it.info(x->'info') from jsonb_array_elements(p_items) x where found_it.clean(x->>'name', 80) <> '';
  get diagnostics n = row_count; return n;
end $$;
-- What one thing is: a book, a game or neither, and its details. When it was put away stays the same.
create or replace function public.found_it_item_info(p_id uuid, p_kind text, p_info jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need();
begin
  if coalesce(p_kind, '') not in ('', 'book', 'game') then raise exception 'bad list'; end if;
  update found_it.items set kind = coalesce(p_kind, ''), info = found_it.info(p_info) where id = p_id and family_id = f; if not found then raise exception 'not found'; end if;
end $$;
-- "These are all books": several things at once
create or replace function public.found_it_kind(p_ids text[], p_kind text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_kind, '') not in ('', 'book', 'game') then raise exception 'bad list'; end if;
  update found_it.items set kind = coalesce(p_kind, ''), info = '{}' where family_id = found_it.need() and id::text = any(p_ids) and kind <> coalesce(p_kind, '');
end $$;

-- ---- photo maps ----
-- Places get new spots: [["Cabinet 1", "Dairy cabinet"], …]; whatever is inside one ("Cabinet 1, top shelf") goes along. Two places that end up the same are put together.
create or replace function found_it.move_spots(f uuid, k text, moves jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  update found_it.places p set spot = left(q.now, 90) from (select a.id, coalesce(
      (select found_it.clean(m->>1, 90) from jsonb_array_elements(moves) m where lower(m->>0) = lower(a.spot) limit 1),
      (select found_it.clean(m->>1, 90) || substr(a.spot, length(m->>0) + 1) from jsonb_array_elements(moves) m where left(lower(a.spot), length(m->>0) + 2) = lower(m->>0) || ', ' order by length(m->>0) desc limit 1)) as now
    from found_it.places a where a.family_id = f and lower(a.room) = k) q where q.id = p.id and q.now is not null and q.now <> '' and q.now <> p.spot;
  for r in select jsonb_agg(id order by (photo is null), id) from found_it.places where family_id = f and lower(room) = k group by lower(spot) having count(*) > 1 loop
    update found_it.items set place_id = (r->>0)::uuid where place_id in (select v::uuid from jsonb_array_elements_text(r) v); delete from found_it.places where id in (select v::uuid from jsonb_array_elements_text(r) v) and id <> (r->>0)::uuid;
  end loop;
end $$;
-- p_do: 'save' (a new one, or the one with p_arg.id), 'delete', 'inside' (p_arg: s, in, moves: how many shelves a cabinet has inside, in every photo of it), 'clear' (every map of the family, before everything is deleted)
create or replace function public.found_it_map(p_do text, p_room text, p_arg jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); h jsonb; k text := lower(found_it.clean(p_room, 40)); one jsonb; list jsonb; marks jsonb; id text := p_arg->>'id'; mp jsonb;
begin
  select rooms into h from found_it.families x where x.id = f for update;
  if p_do = 'clear' then update found_it.families x set rooms = (select coalesce(jsonb_object_agg(e.key, e.value - 'maps'), '{}') from jsonb_each(h) e) where x.id = f; delete from found_it.shots s where s.family_id = f; return ''; end if;
  if k = '' then raise exception 'bad room'; end if;
  one := coalesce(h->k, jsonb_build_object('name', found_it.clean(p_room, 40), 'done', false)); list := coalesce(one->'maps', '[]');
  if p_do = 'delete' then
    select coalesce(jsonb_agg(v order by i), '[]') into list from jsonb_array_elements(list) with ordinality e(v, i) where v->>'id' <> id;
  elsif p_do = 'inside' then
    select coalesce(jsonb_agg(v || jsonb_build_object('marks', (select coalesce(jsonb_agg(case when lower(m->>'s') = lower(p_arg->>'s') then m || jsonb_build_object('in', least(12, greatest(0, (p_arg->>'in')::int))) else m end order by j), '[]') from jsonb_array_elements(v->'marks') with ordinality z(m, j))) order by i), '[]') into list from jsonb_array_elements(list) with ordinality e(v, i);
    perform found_it.move_spots(f, k, coalesce(p_arg->'moves', '[]'));
  elsif p_do = 'save' then
    if jsonb_typeof(p_arg->'marks') <> 'array' or jsonb_array_length(p_arg->'marks') > 150 or coalesce(p_arg->>'photo', '') !~ '^[0-9a-f-]{36}\.jpg$' or coalesce(length(p_arg->>'thumb'), 0) > 12000 or coalesce(p_arg->>'thumb', '') !~ '^(data:image/jpeg;base64,[A-Za-z0-9+/=]+)?$' then raise exception 'bad map'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('s', found_it.clean(m->>'s', 90), 'k', m->>'k', 'q', (select jsonb_agg(jsonb_build_array(round(least(1, greatest(0, (p->>0)::numeric)), 4), round(least(1, greatest(0, (p->>1)::numeric)), 4)) order by pi) from jsonb_array_elements(m->'q') with ordinality t(p, pi) where pi <= 4))
        || case when (m->>'in')::int > 0 then jsonb_build_object('in', least(12, (m->>'in')::int)) else '{}' end order by i), '[]') into marks from jsonb_array_elements(p_arg->'marks') with ordinality e(m, i);
    if exists (select 1 from jsonb_array_elements(marks) m where m->>'s' = '' or jsonb_array_length(m->'q') <> 4 or coalesce(m->>'k', '') not in ('shelf', 'drawer', 'bin', 'box', 'basket', 'cubby', 'hook', 'section', 'rod', 'cabinet', 'spot')) then raise exception 'bad map'; end if;
    if (select count(*) from jsonb_array_elements(marks)) <> (select count(distinct lower(m->>'s')) from jsonb_array_elements(marks) m) then raise exception 'same name'; end if;
    mp := jsonb_build_object('id', coalesce(id, gen_random_uuid()::text), 'name', found_it.clean(p_arg->>'name', 40), 'photo', p_arg->>'photo', 'thumb', coalesce(p_arg->>'thumb', ''), 'w', least(9000, greatest(1, (p_arg->>'w')::int)), 'h', least(9000, greatest(1, (p_arg->>'h')::int)), 'marks', marks);
    if exists (select 1 from jsonb_array_elements(list) v where v->>'id' = id) then select jsonb_agg(case when v->>'id' = id then mp else v end order by i) into list from jsonb_array_elements(list) with ordinality e(v, i);
    elsif id is not null then raise exception 'not found';
    elsif jsonb_array_length(list) >= 30 then raise exception 'too many maps';
    else list := list || jsonb_build_array(mp); end if; id := mp->>'id';
    perform found_it.move_spots(f, k, coalesce(p_arg->'moves', '[]'));
  else raise exception 'bad map'; end if;
  update found_it.families x set rooms = h || jsonb_build_object(k, one || jsonb_build_object('maps', list)) where x.id = f; return id;
end $$;

-- ---- photos ----
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('found-it', 'found-it', false, 1500000, array['image/jpeg'])
  on conflict (id) do update set public = false, file_size_limit = 1500000, allowed_mime_types = array['image/jpeg'];

-- May the caller touch this file? Only files in their own family's folder; adding one also needs room left.
create or replace function public.found_it_photo_ok(p_name text, p_add boolean default false) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare f uuid := found_it.my_family();
begin
  if f is null or p_name !~ ('^' || f::text || '/[0-9a-f-]{36}\.jpg$') then return false; end if;
  if not p_add then return true; end if;
  if (select count(*) from storage.objects where bucket_id = 'found-it' and name like f::text || '/%') >= found_it.lim('photos') + 5 then return false; end if;
  return (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects) < found_it.lim('all_photos_bytes');
end $$;
-- Is there room for another photo? (so the page can explain, instead of just failing)
create or replace function public.found_it_room() returns text language plpgsql stable security definer set search_path = '' as $$
declare f uuid := found_it.need();
begin
  if (select count(*) from storage.objects where bucket_id = 'found-it' and name like f::text || '/%') >= found_it.lim('photos') then return 'family'; end if;
  if (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects) >= found_it.lim('all_photos_bytes') then return 'all'; end if;
  return 'ok';
end $$;
-- A photo that's still a map can't be deleted: an older copy of the page doesn't know about maps, and would tidy it away.
create or replace function public.found_it_photo_free(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.found_it_photo_ok(p_name) and not exists (select 1 from found_it.families x, jsonb_each(x.rooms) e, jsonb_array_elements(coalesce(e.value->'maps', '[]')) m where x.id = found_it.my_family() and m->>'photo' = split_part(p_name, '/', 2))
    and not exists (select 1 from found_it.shots s where s.family_id = found_it.my_family() and s.done_at is null and split_part(p_name, '/', 2) = any(s.parts))
$$;
drop policy if exists "found-it read" on storage.objects;
drop policy if exists "found-it add" on storage.objects;
drop policy if exists "found-it delete" on storage.objects;
create policy "found-it read" on storage.objects for select to authenticated using (bucket_id = 'found-it' and public.found_it_photo_ok(name));
create policy "found-it add" on storage.objects for insert to authenticated with check (bucket_id = 'found-it' and public.found_it_photo_ok(name, true));
create policy "found-it delete" on storage.objects for delete to authenticated using (bucket_id = 'found-it' and public.found_it_photo_free(name));

-- ---- Claude ----
-- The connector's secret address: 'get', 'new' (the old one stops working) or 'off'. Whoever has it can see and add things, like the family code.
create or replace function public.found_it_key(p_do text) returns text language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); k text;
begin
  select claude_key into k from found_it.families where id = f for update;
  if p_do = 'off' then k := null; elsif p_do = 'new' or (p_do = 'get' and k is null) then k := encode(extensions.gen_random_bytes(24), 'hex'); elsif p_do <> 'get' then raise exception 'unknown'; end if;
  update found_it.families set claude_key = k where id = f; return k;
end $$;
-- A photo for Claude to read: 'add' (room, spot, map, parts) or 'drop' (id). Gives back its id, or the files that are free now.
create or replace function public.found_it_shot(p_do text, p_arg jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); v uuid; ps text[];
begin
  if p_do = 'drop' then delete from found_it.shots where id = (p_arg->>'id')::uuid and family_id = f returning case when done_at is null then parts else '{}' end into ps; return to_jsonb(coalesce(ps, '{}')); end if;
  select array_agg(x order by i) into ps from jsonb_array_elements_text(p_arg->'parts') with ordinality e(x, i);
  if p_do <> 'add' or found_it.clean(p_arg->>'room', 40) = '' or ps is null or cardinality(ps) > 10 or exists (select 1 from unnest(ps) x where x !~ '^[0-9a-f-]{36}\.jpg$') then raise exception 'bad photo'; end if;
  if (select count(*) from found_it.shots where family_id = f and done_at is null) >= 80 then raise exception 'too many waiting'; end if;
  insert into found_it.shots (family_id, room, spot, map, parts, by_name) values (f, found_it.clean(p_arg->>'room', 40), found_it.clean(p_arg->>'spot', 90), found_it.clean(p_arg->>'map', 40), ps, found_it.my_name()) returning id into v; return to_jsonb(v);
end $$;
-- Take back what Claude added in one go. Things somebody changed since then (moved, renamed) stay.
create or replace function public.found_it_undo(p_id uuid) returns int language plpgsql security definer set search_path = '' as $$
declare f uuid := found_it.need(); g found_it.claude_log; n int;
begin
  select * into g from found_it.claude_log where id = p_id and family_id = f and not undone for update; if not found then raise exception 'not found'; end if;
  delete from found_it.items where family_id = f and id = any(g.items) and by_name = 'Claude' and lent_to = ''; get diagnostics n = row_count;
  with w as (select (x->>'id')::uuid i, x from jsonb_array_elements(g.was) x), done as (update found_it.items i set name = w.x->>'name', note = w.x->>'note', kind = w.x->>'kind', info = w.x->'info', place_id = (w.x->>'place')::uuid from w
    where i.id = w.i and i.family_id = f and exists (select 1 from found_it.places p where p.id = (w.x->>'place')::uuid and p.family_id = f) returning 1) select n + count(*) into n from done;
  update found_it.claude_log set undone = true where id = p_id; return n;
end $$;
-- Everything the connector can do, for the family whose address it is. Only the server may call this. It can look, mark photos and add things; it can't delete, and what it changes can be put back.
create or replace function public.found_it_claude(p_key text, p_do text, p_arg jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f uuid; u uuid; h jsonb; k text; rm text; r jsonb; t jsonb; s found_it.shots; mp jsonb; marks jsonb; pl uuid; ids uuid[]; got uuid[] := '{}'; old int := 0; files text[] := '{}'; sp text; n int; ws text[]; key_room text;
begin
  if length(coalesce(p_key, '')) < 40 then raise exception 'no family'; end if;
  select x.id, x.rooms into f, h from found_it.families x where x.claude_key = p_key; if f is null then raise exception 'no family'; end if;
  select user_id into u from found_it.members where family_id = f order by joined_at limit 1; if u is null then raise exception 'no family'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', u::text, true);
  update found_it.families set claude_at = now() where id = f;
  if p_do = 'home' then
    return (select jsonb_build_object('family', x.name, 'floors', x.floors, 'rooms', (select coalesce(jsonb_agg(jsonb_build_object('room', e.value->>'name', 'floor', e.value->>'floor', 'inside', e.value->>'in',
      'things', (select count(*) from found_it.items i join found_it.places p on p.id = i.place_id where p.family_id = f and lower(p.room) = e.key), 'photos', jsonb_array_length(coalesce(e.value->'maps', '[]')),
      'waiting', (select count(*) from found_it.shots z where z.family_id = f and lower(z.room) = e.key and z.done_at is null)) order by e.key), '[]') from jsonb_each(x.rooms) e)) from found_it.families x where x.id = f);
  end if;
  if p_do = 'find' then
    select array_agg(w) into ws from (select w from regexp_split_to_table(lower(found_it.clean(p_arg->>'text', 80)), '[^[:alnum:]]+') w where w <> '' limit 8) q;
    return (select coalesce(jsonb_agg(z), '[]') from (select jsonb_build_object('thing', i.name, 'room', p.room, 'place', p.spot, 'note', i.note, 'by', i.info->>'by', 'lent_to', i.lent_to) z from found_it.items i join found_it.places p on p.id = i.place_id
      where i.family_id = f and ws is not null and (select bool_and(position(w in lower(i.name || ' ' || i.note || ' ' || coalesce(i.info->>'by', ''))) > 0) from unnest(ws) w) order by i.name limit 40) q);
  end if;
  if p_do = 'addroom' then rm := found_it.clean(p_arg->>'room', 40); if rm = '' then raise exception 'bad room'; end if; perform public.found_it_house('rooms', '', jsonb_build_array(rm)); return to_jsonb(rm); end if;
  if p_do in ('file', 'mark') then
    select * into s from found_it.shots z where z.family_id = f and z.id::text = p_arg->>'photo';
    if p_do = 'file' then
      if s.id is null then raise exception 'no photo'; end if; if s.done_at is not null then raise exception 'photo gone'; end if; n := greatest(0, least(cardinality(s.parts) - 1, coalesce((p_arg->>'part')::int, 0)));
      return jsonb_build_object('path', f || '/' || s.parts[n + 1], 'parts', cardinality(s.parts), 'room', s.room, 'place', s.spot, 'part', n);
    end if;
    select e.key, v into k, mp from jsonb_each(h) e, jsonb_array_elements(coalesce(e.value->'maps', '[]')) v where v->>'id' = coalesce(nullif(s.map, ''), p_arg->>'photo') limit 1; if mp is null then raise exception 'no photo'; end if;
    marks := case when p_arg->>'replace' = 'true' then '[]' else (select coalesce(jsonb_agg(m order by i), '[]') from jsonb_array_elements(mp->'marks') with ordinality e(m, i) where not exists (select 1 from jsonb_array_elements(p_arg->'marks') w where lower(found_it.clean(w->>'s', 90)) = lower(m->>'s'))) end || (p_arg->'marks');
    perform public.found_it_map('save', h->k->>'name', mp || jsonb_build_object('marks', marks, 'name', coalesce(nullif(found_it.clean(p_arg->>'name', 40), ''), mp->>'name')));
    insert into found_it.claude_log (family_id, room, what) values (f, h->k->>'name', 'marked ' || jsonb_array_length(p_arg->'marks') || ' places on “' || coalesce(nullif(found_it.clean(p_arg->>'name', 40), ''), nullif(mp->>'name', ''), 'a photo') || '”');
    return jsonb_build_object('room', h->k->>'name', 'marks', jsonb_array_length(marks));
  end if;
  -- the rest is about one room
  k := lower(found_it.clean(p_arg->>'room', 40)); rm := coalesce(h->k->>'name', (select p.room from found_it.places p where p.family_id = f and lower(p.room) = k limit 1)); if rm is null then raise exception 'no room'; end if;
  if p_do = 'room' then
    return jsonb_build_object('room', rm, 'data', coalesce(h->k, '{}') - 'maps', 'maps', (select coalesce(jsonb_agg(v - 'thumb' - 'photo' order by i), '[]') from jsonb_array_elements(coalesce(h->k->'maps', '[]')) with ordinality e(v, i)),
      'places', (select coalesce(jsonb_agg(jsonb_build_object('place', p.spot, 'things', (select coalesce(jsonb_agg(i.name order by lower(i.name)), '[]') from found_it.items i where i.place_id = p.id)) order by lower(p.spot)), '[]') from found_it.places p where p.family_id = f and lower(p.room) = k),
      'shots', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'place', z.spot, 'map', z.map, 'parts', cardinality(z.parts)) order by z.map = '', z.created_at), '[]') from found_it.shots z where z.family_id = f and lower(z.room) = k and z.done_at is null));
  elsif p_do = 'put' then
    if jsonb_typeof(coalesce(p_arg->'places', '[]')) <> 'array' or jsonb_array_length(coalesce(p_arg->'places', '[]')) > 120 then raise exception 'bad list'; end if;
    for r in select v from jsonb_array_elements(coalesce(p_arg->'places', '[]')) v loop
      sp := found_it.clean(r->>'place', 90); sp := upper(left(sp, 1)) || substr(sp, 2); if jsonb_array_length(coalesce(r->'things', '[]')) = 0 then continue; end if; if jsonb_array_length(r->'things') > 200 then raise exception 'bad list'; end if;
      if (select count(*) from found_it.items where family_id = f) + jsonb_array_length(r->'things') > found_it.lim('items') then raise exception 'too many things'; end if;
      select p.id into pl from found_it.places p where p.family_id = f and lower(p.room) = k and lower(p.spot) = lower(sp) limit 1; if pl is null then pl := public.found_it_place(null, rm, sp); end if;
      -- what's there already isn't added again; two copies on the list are two copies on the shelf
      with x as (select found_it.clean(v->>'name', 80) nm, v, row_number() over (partition by lower(found_it.clean(v->>'name', 80)) order by i) c, i from jsonb_array_elements(r->'things') with ordinality e(v, i)),
        ins as (insert into found_it.items (family_id, place_id, name, note, by_name, kind, info) select f, pl, nm, found_it.clean(v->>'note', 200), 'Claude', case when v->>'kind' in ('book', 'game') then v->>'kind' else '' end, found_it.info(jsonb_build_object('by', v->>'author', 'unsure', v->>'unsure'))
          from x where nm <> '' and c > (select count(*) from found_it.items i where i.place_id = pl and lower(i.name) = lower(nm)) order by i returning id)
      select coalesce(array_agg(id), '{}') into ids from ins;
      got := got || ids; old := old + jsonb_array_length(r->'things') - cardinality(ids); pl := null;
    end loop;
    for s in update found_it.shots z set done_at = now() where z.family_id = f and z.done_at is null and z.id::text in (select v from jsonb_array_elements_text(coalesce(p_arg->'done', '[]')) v) returning * loop files := files || (select array_agg(f || '/' || x) from unnest(s.parts) x); end loop;
    if cardinality(got) > 0 then insert into found_it.claude_log (family_id, room, what, items) values (f, rm, 'added ' || cardinality(got) || case when cardinality(got) = 1 then ' thing' else ' things' end, got); end if;
    return jsonb_build_object('room', rm, 'added', cardinality(got), 'already', old, 'files', to_jsonb(files), 'waiting', (select count(*) from found_it.shots z where z.family_id = f and lower(z.room) = k and z.done_at is null));
  end if;
  if p_do = 'change' then -- rename, move, add a note, or say that something is right after all or wasn't there this time
    if jsonb_typeof(p_arg->'changes') <> 'array' or jsonb_array_length(p_arg->'changes') > 200 then raise exception 'bad list'; end if; marks := '[]'; mp := '[]';
    for r in select v from jsonb_array_elements(p_arg->'changes') v loop
      select to_jsonb(i) into t from found_it.items i join found_it.places p on p.id = i.place_id where i.family_id = f and lower(p.room) = k and lower(p.spot) = lower(found_it.clean(r->>'place', 90)) and lower(i.name) = lower(found_it.clean(r->>'thing', 80)) order by i.id limit 1;
      if t is null then mp := mp || jsonb_build_array(coalesce(r->>'thing', '')); continue; end if; pl := (t->>'place_id')::uuid;
      if coalesce(r->>'new_place', r->>'new_room', '') <> '' then
        sp := found_it.clean(coalesce(nullif(r->>'new_place', ''), case when r->>'new_room' is null then r->>'place' else '' end), 90); sp := upper(left(sp, 1)) || substr(sp, 2);
        select coalesce(h->lower(found_it.clean(r->>'new_room', 40))->>'name', case when coalesce(r->>'new_room', '') = '' then rm end) into key_room; if key_room is null then raise exception 'no room'; end if;
        select p.id into pl from found_it.places p where p.family_id = f and lower(p.room) = lower(key_room) and lower(p.spot) = lower(sp) limit 1; if pl is null then pl := public.found_it_place(null, key_room, sp); end if;
      end if;
      marks := marks || jsonb_build_array(jsonb_build_object('id', t->>'id', 'name', t->>'name', 'note', t->>'note', 'kind', t->>'kind', 'info', t->'info', 'place', t->>'place_id'));
      update found_it.items i set place_id = pl, name = coalesce(nullif(found_it.clean(r->>'new_name', 80), ''), i.name), note = case when coalesce(r->>'new_note', '') = '' then i.note else found_it.clean(r->>'new_note', 200) end, kind = case when r->>'kind' in ('book', 'game') then r->>'kind' when r->>'kind' = 'thing' then '' else i.kind end,
        info = found_it.info(i.info || (case when r ? 'author' then jsonb_build_object('by', r->>'author', 'seen', false) else '{}'::jsonb end) || (case when r->>'sure' = 'true' then '{"unsure": false, "gone": false}'::jsonb else '{}'::jsonb end) || (case when r->>'not_seen' = 'true' then '{"gone": true}'::jsonb else '{}'::jsonb end)), updated_at = case when pl <> i.place_id then now() else i.updated_at end
        where i.id = (t->>'id')::uuid; t := null;
    end loop;
    if jsonb_array_length(marks) > 0 then insert into found_it.claude_log (family_id, room, what, was) values (f, rm, 'changed ' || jsonb_array_length(marks) || case when jsonb_array_length(marks) = 1 then ' thing' else ' things' end, marks); end if;
    return jsonb_build_object('room', rm, 'changed', jsonb_array_length(marks), 'not_found', mp);
  end if;
  raise exception 'unknown';
end $$;

-- ---- who may call what ----
do $$ declare r record; begin
  for r in select p.oid::regprocedure::text as sig, n.nspname as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'found_it' or (n.nspname = 'public' and p.proname like 'found\_it\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    if r.sig like '%found_it_claude(%' then execute format('grant execute on function %s to service_role', r.sig); -- only the connector
    elsif r.s = 'public' then execute format('grant execute on function %s to authenticated', r.sig); end if;
  end loop;
end $$;
