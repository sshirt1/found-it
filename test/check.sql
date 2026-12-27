create function pg_temp.fails(q text, want text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then if sqlerrm like '%' || want || '%' then return; end if; raise exception 'wrong error for %: %', q, sqlerrm; end; raise exception 'should have failed: %', q; end $$;
create table public.t (k text primary key, v text); grant all on public.t to authenticated;
set role authenticated;
set t.uid = '00000000-0000-0000-0000-000000000001';
do $$ declare a jsonb; p uuid; begin
  assert public.found_it_all() is null;
  a := public.found_it_create('  The   Smiths ', 'Dad'); assert a->'family'->>'name' = 'The Smiths'; assert length(a->'family'->>'code') = 8; assert (a->'family'->>'mine')::boolean;
  insert into t values ('code', a->'family'->>'code'), ('fam', a->'family'->>'id');
  p := public.found_it_place(null, 'Garage', 'Left shelf'); insert into t values ('place', p::text);
  assert public.found_it_add(p, array['Ice skates', ' ', 'Tent']) = 2;
  a := public.found_it_all(); assert jsonb_array_length(a->'items') = 2; assert a->'items'->0->>'by' = 'Dad';
  insert into storage.objects (bucket_id, name, metadata) values ('found-it', (a->'family'->>'id') || '/11111111-1111-1111-1111-111111111111.jpg', '{"size":150000}');
  perform public.found_it_place(p, 'Garage', 'Left shelf', '11111111-1111-1111-1111-111111111111.jpg', 'data:image/jpeg;base64,AAAA');
  perform public.found_it_place(p, 'Garage', 'Top shelf');
  a := public.found_it_all(); assert a->'places'->0->>'photo' like '1111%'; assert a->'places'->0->>'spot' = 'Top shelf';
end $$;
select pg_temp.fails($q$ select public.found_it_create('X','Y') $q$, 'already in');
-- lending, joining two places, rooms to do
do $$ declare a jsonb; p uuid := (select v from t where k='place')::uuid; q uuid; i uuid; begin
  a := public.found_it_all(); i := (a->'items'->1->>'id')::uuid; assert a->'items'->1->>'lent' = '';
  perform public.found_it_lend(i, '  Shai '); a := public.found_it_all(); assert a->'items'->1->>'lent' = 'Shai' and a->'items'->1->>'lentAt' is not null;
  perform public.found_it_lend(i, ''); a := public.found_it_all(); assert a->'items'->1->>'lent' = '' and a->'items'->1->>'lentAt' is null;
  q := public.found_it_place(null, 'Attic', 'Blue bin'); perform public.found_it_add(q, array['Kite']);
  perform pg_temp.fails(format('select public.found_it_join_places(%L, %L)', q, q), 'not found');
  assert public.found_it_join_places(q, p) is null; a := public.found_it_all(); assert jsonb_array_length(a->'items') = 3 and jsonb_array_length(a->'places') = 1;
  perform public.found_it_item_delete((select (x->>'id')::uuid from jsonb_array_elements(a->'items') x where x->>'name' = 'Kite'));
  q := public.found_it_place(null, 'Shed', ''); assert public.found_it_join_places(p, q) is null; a := public.found_it_all(); assert a->'places'->0->>'photo' like '1111%', 'the photo goes along';
  p := public.found_it_place(q, 'Garage', 'Top shelf'); update t set v = p::text where k = 'place';
  perform public.found_it_room_mark('Garage', 'todo'); perform public.found_it_room_mark('garage', 'done'); perform public.found_it_room_mark('Attic', 'todo'); a := public.found_it_all()->'family'->'rooms';
  assert jsonb_array_length(a) = 2 and a->0->>'name' = 'Attic' and (a->1->>'done')::boolean; perform public.found_it_room_mark('ATTIC', 'gone'); assert jsonb_array_length(public.found_it_all()->'family'->'rooms') = 1;
end $$;
select pg_temp.fails($q$ select public.found_it_room_mark('A', 'x') $q$, 'bad room');
-- running low, dates, letting go, loans that are due
do $$ declare a jsonb; i uuid; c jsonb; begin
  i := (public.found_it_all()->'items'->0->>'id')::uuid; perform public.found_it_care(i, '{"low": true, "date": "2027-02-01", "what": "replace", "every": 3, "junk": 1}'); perform public.found_it_care(i, '{"out": "donate"}');
  a := public.found_it_all(); c := a->'items'->0->'care'; assert c = '{"low": true, "date": "2027-02-01", "what": "replace", "every": 3, "out": "donate"}', c::text;
  perform public.found_it_item_info(i, '', '{}'); assert public.found_it_all()->'items'->0->'care' = c, 'editing keeps it';
  perform public.found_it_lend(i, 'Shai'); perform public.found_it_care(i, '{"due": "2027-01-05", "low": null}'); assert public.found_it_all()->'items'->0->'care'->>'due' = '2027-01-05' and not public.found_it_all()->'items'->0->'care' ? 'low';
  perform public.found_it_lend(i, ''); assert not public.found_it_all()->'items'->0->'care' ? 'due'; perform public.found_it_care(i, '{"date": null, "out": null}'); assert public.found_it_all()->'items'->0->'care' = '{}';
  perform pg_temp.fails(format('select public.found_it_care(%L, %L)', i, '{"date": "2027-02-31"}'), 'bad date'); perform pg_temp.fails(format('select public.found_it_care(%L, %L)', i, '{"due": "soon"}'), 'bad date'); perform pg_temp.fails(format('select public.found_it_care(%L, %L)', gen_random_uuid(), '{"low": true}'), 'not found');
end $$;
-- the house: rooms, furniture, new names everywhere
do $$ declare a jsonb; q uuid; q2 uuid; begin
  perform public.found_it_house('rooms', '', '["Bedroom 1", "Closet", " closet ", "", "Garage"]'); a := public.found_it_all()->'family'->'rooms'; assert jsonb_array_length(a) = 3, a::text; assert (a->2->>'done')::boolean, 'garage stays done';
  perform public.found_it_house('piece', 'Closet', '{"name": "Bookshelf", "kind": "shelf", "count": 3, "first": "top"}');
  perform public.found_it_house('piece', 'Closet', '{"name": "Shoe rack", "kind": "shelf", "count": 2}');
  q := public.found_it_place(null, 'Closet', 'Bookshelf, top shelf'); q2 := public.found_it_place(null, 'closet', 'Blue bin, bookshelf, bottom shelf');
  perform public.found_it_house('piece', 'closet', '{"old": "bookshelf", "name": "James''s shelf", "kind": "shelf", "count": 5, "parts": [["Top shelf", "shelf 1"], ["Bottom shelf", "shelf 5"]]}');
  a := public.found_it_all(); assert (select p->>'spot' from jsonb_array_elements(a->'places') p where (p->>'id')::uuid = q) = 'James''s shelf, shelf 1'; assert (select p->>'spot' from jsonb_array_elements(a->'places') p where (p->>'id')::uuid = q2) = 'Blue bin, James''s shelf, shelf 5';
  assert (select r->'furn'->0->>'name' from jsonb_array_elements(a->'family'->'rooms') r where r->>'name' = 'Closet') = 'James''s shelf', 'order stays';
  perform pg_temp.fails($q$ select public.found_it_house('piece', 'Closet', '{"old": "Shoe rack", "name": "james''s SHELF"}') $q$, 'same name');
  perform pg_temp.fails($q$ select public.found_it_house('piece', 'Closet', '{"name": "X", "kind": "<b>"}') $q$, 'bad piece');
  perform pg_temp.fails($q$ select public.found_it_house('rename', 'Closet', '{"name": "Garage"}') $q$, 'same name');
  perform public.found_it_house('rename', 'closet', '{"name": "Our closet"}'); perform public.found_it_room_mark('Our closet', 'done'); a := public.found_it_all();
  assert (select count(*) from jsonb_array_elements(a->'places') p where p->>'room' = 'Our closet') = 2; assert (select jsonb_array_length(r->'furn') from jsonb_array_elements(a->'family'->'rooms') r where r->>'name' = 'Our closet') = 2, 'marking a room keeps its furniture';
  perform public.found_it_house('build', '', '{"floors": ["Upstairs", "Main floor", ""], "rooms": [{"name": "Bedroom 1", "floor": "Upstairs"}, {"name": "Our closet", "in": "bedroom 1"}, {"name": "Hallway", "floor": "Main floor"}]}');
  a := public.found_it_all()->'family'; assert a->'floors' = '["Upstairs", "Main floor"]'; assert (select (r->>'in') || (r->>'floor') || jsonb_array_length(r->'furn') || (r->>'done') from jsonb_array_elements(a->'rooms') r where r->>'name' = 'Our closet') = 'Bedroom 1Upstairs2true', a::text;
  perform pg_temp.fails($q$ select public.found_it_house('build', '', '{"rooms": [{"name": "Hallway", "in": "Our closet"}]}') $q$, 'bad closet');
  perform pg_temp.fails($q$ select public.found_it_house('build', '', '{"rooms": [{"name": "Bedroom 1", "in": "Hallway"}]}') $q$, 'bad closet');
  perform public.found_it_house('build', '', '{"rooms": [{"name": "bedroom 1", "floor": "Main floor"}]}'); perform public.found_it_house('rename', 'Bedroom 1', '{"name": "Parents room"}'); a := public.found_it_all()->'family';
  assert jsonb_array_length(a->'floors') = 2 and (select (r->>'in') || (r->>'floor') from jsonb_array_elements(a->'rooms') r where r->>'name' = 'Our closet') = 'Parents roomMain floor', a::text;
  perform public.found_it_house('order', 'our closet', '["shoe rack", "James''s shelf"]'); perform public.found_it_house('piece', 'Our closet', '{"old": "Shoe rack", "name": "Shoe rack", "kind": "shelf", "count": 3, "wall": "left", "up": true, "cols": 2, "kind2": "drawer", "count2": 2}');
  a := (select r->'furn' from jsonb_array_elements(public.found_it_all()->'family'->'rooms') r where r->>'name' = 'Our closet'); assert a->0->>'name' = 'Shoe rack' and a->0->>'wall' = 'left' and (a->0->>'count2')::int = 2 and (a->0->>'up')::boolean, 'order ' || a::text;
  perform public.found_it_house('unpiece', 'Our closet', '{"old": "Shoe rack"}'); perform public.found_it_place_delete(q); perform public.found_it_place_delete(q2);
  assert (select jsonb_array_length(r->'furn') from jsonb_array_elements(public.found_it_all()->'family'->'rooms') r where r->>'name' = 'Our closet') = 1;
end $$;
select pg_temp.fails(format($q$ insert into storage.objects (bucket_id,name) values ('found-it','%s/../x.jpg') $q$, (select v from t where k='fam')), 'row-level');
select pg_temp.fails($q$ select public.found_it_place(null,'A','','x','<script>') $q$, 'bad photo');
select pg_temp.fails($q$ select * from found_it.items $q$, 'permission denied');
select pg_temp.fails($q$ select found_it.new_code() $q$, 'permission denied');
-- several pieces become one armoire, and everything in them moves to the same spot in it
do $$ declare a jsonb; f jsonb; begin
  perform public.found_it_house('rooms', '', '["Den"]'); perform public.found_it_house('piece', 'Den', '{"name": "Lamp table", "kind": "", "count": 0}'); perform public.found_it_house('piece', 'Den', '{"name": "Shelves", "kind": "shelf", "count": 1}'); perform public.found_it_house('piece', 'Den', '{"name": "Closet rod", "kind": "", "count": 0}'); perform public.found_it_house('piece', 'Den', '{"name": "Right shelves", "kind": "shelf", "count": 4}');
  perform public.found_it_add(public.found_it_place(null, 'Den', 'Shelves, shelf'), array['Hats']); perform public.found_it_add(public.found_it_place(null, 'Den', 'Closet rod'), array['Pants']); perform public.found_it_add(public.found_it_place(null, 'Den', 'Right shelves, shelf 2'), array['Spray']); perform public.found_it_add(public.found_it_place(null, 'Den', 'Right shelves, behind it'), array['Cord']);
  perform public.found_it_add(public.found_it_place(null, 'Den', 'Blue bin, right shelves, shelf 2'), array['Dice']); perform public.found_it_add(public.found_it_place(null, 'Den', 'Shelves'), array['Loose']); perform public.found_it_add(public.found_it_place(null, 'Den', 'Right shelves'), array['Loose two']);
  perform public.found_it_house('shape', 'den', '{"name": "Armoire", "wall": "left", "drop": ["Shelves", "closet rod", "Right shelves"], "moves": [["Shelves, shelf", "Armoire, left shelf"], ["Closet rod", "Armoire, hanging rod"], ["Right shelves, shelf 2", "Armoire, right shelf 2"]],
    "lay": [{"w": 2, "s": [{"k": "shelf", "n": 1, "h": 1}, {"k": "rod", "n": 1, "h": 4}, {"k": "bin", "n": 2, "x": true, "h": 1}, {"k": "<b>", "n": 1}]}, {"w": 1, "s": [{"k": "shelf", "n": 4, "h": 4}]}, {"w": 1, "s": []}]}');
  a := public.found_it_all(); f := (select r->'furn' from jsonb_array_elements(a->'family'->'rooms') r where r->>'name' = 'Den'); assert jsonb_array_length(f) = 2 and f->0->>'name' = 'Lamp table' and f->1->>'name' = 'Armoire' and jsonb_array_length(f->1->'lay') = 2 and jsonb_array_length(f->1->'lay'->0->'s') = 3, f::text;
  assert (select string_agg((i->>'name') || '=' || (p->>'spot'), ' | ' order by i->>'name') from jsonb_array_elements(a->'items') i join jsonb_array_elements(a->'places') p on p->>'id' = i->>'place' where p->>'room' = 'Den')
    = 'Cord=Armoire, behind it | Dice=Blue bin, armoire, right shelf 2 | Hats=Armoire, left shelf | Loose=Armoire | Loose two=Armoire | Pants=Armoire, hanging rod | Spray=Armoire, right shelf 2', (select string_agg((i->>'name') || '=' || (p->>'spot'), ' | ' order by i->>'name') from jsonb_array_elements(a->'items') i join jsonb_array_elements(a->'places') p on p->>'id' = i->>'place' where p->>'room' = 'Den');
  assert (select count(*) from jsonb_array_elements(a->'places') p where p->>'spot' = 'Armoire') = 1, 'two places became one';
  perform pg_temp.fails($q$ select public.found_it_house('shape', 'Den', '{"name": "lamp TABLE", "lay": [{"s": [{"k": "shelf", "n": 1}]}]}') $q$, 'same name'); perform pg_temp.fails($q$ select public.found_it_house('shape', 'Den', '{"name": "X", "lay": [{"s": []}]}') $q$, 'bad piece');
  perform public.found_it_place_delete((p->>'id')::uuid) from jsonb_array_elements(a->'places') p where p->>'room' = 'Den'; perform public.found_it_room_mark('Den', 'gone');
end $$;
-- a stranger sees and changes nothing
set t.uid = '00000000-0000-0000-0000-000000000002';
do $$ declare n int; begin
  assert public.found_it_all() is null; select count(*) into n from storage.objects; assert n = 0;
  delete from storage.objects; perform public.found_it_create('Others', 'Zed');
  perform pg_temp.fails(format('select public.found_it_add(%L, array[''x''])', (select v from t where k='place')), 'not found');
  perform pg_temp.fails(format('select public.found_it_place(%L, ''x'', '''')', (select v from t where k='place')), 'not found');
  perform pg_temp.fails(format('select public.found_it_join_places(%L, %L)', (select v from t where k='place'), public.found_it_place(null, 'Mine', '')), 'not found');
  perform public.found_it_place_delete((select v from t where k='place')::uuid);
end $$;
select pg_temp.fails(format($q$ insert into storage.objects (bucket_id,name) values ('found-it','%s/22222222-2222-2222-2222-222222222222.jpg') $q$, (select v from t where k='fam')), 'row-level');
-- someone with the code joins; wrong codes run out
set t.uid = '00000000-0000-0000-0000-000000000003';
do $$ declare a jsonb; begin
  for i in 1..9 loop assert public.found_it_join('NOPE2345', 'Mom')->>'error' = 'wrong code'; end loop;
  a := public.found_it_join(lower((select substr(v,1,4) || '-' || substr(v,5) from t where k='code')), 'Mom');
  assert jsonb_array_length(a->'items') = 2 and jsonb_array_length(a->'members') = 2; assert not (a->'family'->>'mine')::boolean;
  assert (select count(*) from storage.objects) = 1;
  perform public.found_it_item((a->'items'->0->>'id')::uuid, (a->'places'->0->>'id')::uuid, 'Ice skates', 'size 6');
  perform pg_temp.fails('select public.found_it_manage(''delete'')', 'owner only');
end $$;
set t.uid = '00000000-0000-0000-0000-000000000004';
do $$ begin for i in 1..10 loop perform public.found_it_join('NOPE2345', 'Eve'); end loop; end $$;
select pg_temp.fails(format('select public.found_it_join(%L, ''Eve'')', (select v from t where k='code')), 'too many tries');
-- owner: new code, take Mom out; then the owner leaves
set t.uid = '00000000-0000-0000-0000-000000000001';
do $$ declare a jsonb; begin
  a := public.found_it_manage('code'); assert a->'family'->>'code' <> (select v from t where k='code');
  update t set v = a->'family'->>'code' where k = 'code';
  a := public.found_it_manage('remove', '00000000-0000-0000-0000-000000000003'); assert jsonb_array_length(a->'members') = 1; end $$;
set t.uid = '00000000-0000-0000-0000-000000000003';
do $$ begin assert public.found_it_all() is null; assert (select count(*) from storage.objects) = 0; perform public.found_it_join((select v from t where k='code'), 'Mom'); end $$;
set t.uid = '00000000-0000-0000-0000-000000000001'; select public.found_it_leave();
set t.uid = '00000000-0000-0000-0000-000000000003';
do $$ begin assert (public.found_it_all()->'family'->>'mine')::boolean, 'Mom takes over'; perform public.found_it_leave(); assert public.found_it_all() is null; end $$;
-- same person, new phone: takes over the old one, and stays the owner
set t.uid = '00000000-0000-0000-0000-000000000001';
do $$ declare a jsonb := public.found_it_create('Again', 'Pat'); begin update t set v = a->'family'->>'code' where k = 'code'; end $$;
set t.uid = '00000000-0000-0000-0000-000000000005';
do $$ declare a jsonb; c text := (select v from t where k='code'); begin
  assert public.found_it_join(c, 'pat')->>'error' = 'same name'; assert public.found_it_all() is null;
  a := public.found_it_join(c, 'pat', true); assert (a->'family'->>'mine')::boolean and jsonb_array_length(a->'members') = 1; perform public.found_it_manage('delete'); end $$;
-- photo maps, books and games
set t.uid = '00000000-0000-0000-0000-000000000004'; reset role; delete from found_it.tries; set role authenticated;
do $$ declare a jsonb; f text; m text; m2 text; pl uuid; q jsonb := '[[0.1,0.1],[0.3,0.1],[0.3,0.5],[0.1,0.55555]]'; ph text := '33333333-3333-3333-3333-333333333333.jpg'; begin
  a := public.found_it_create('Maps', 'Kim'); f := a->'family'->>'id'; perform public.found_it_house('rooms', '', '["Kitchen"]');
  insert into storage.objects (bucket_id, name, metadata) values ('found-it', f || '/' || ph, '{"size":1000}');
  m := public.found_it_map('save', 'Kitchen', jsonb_build_object('name', 'Sink', 'photo', ph, 'thumb', '', 'w', 1200, 'h', 900, 'marks', jsonb_build_array(jsonb_build_object('s', 'Cabinet 1', 'k', 'cabinet', 'q', q, 'in', 3), jsonb_build_object('s', 'Cabinet 2', 'k', 'cabinet', 'q', q))));
  pl := public.found_it_place(null, 'Kitchen', 'Cabinet 1, top shelf'); perform public.found_it_add_more(pl, '[{"name":"Mugs"},{"name":"Big Trouble","kind":"book","info":{"by":"Dave Barry","cover":"123","evil":1}}]');
  a := public.found_it_all(); assert a->'family'->'rooms'->0->'maps'->0->'marks'->0->>'in' = '3' and (a->'family'->'rooms'->0->'maps'->0->'marks'->0->'q'->3->>1) = '0.5556';
  assert (select i->'info' from jsonb_array_elements(a->'items') i where i->>'name' = 'Big Trouble') = '{"by":"Dave Barry","cover":123}' and (select i->>'kind' from jsonb_array_elements(a->'items') i where i->>'name' = 'Mugs') = '';
  -- swapping two names takes their things along, and a map's photo can't be tidied away by an old page
  perform public.found_it_place(null, 'Kitchen', 'Cabinet 2');
  assert public.found_it_map('save', 'kitchen', jsonb_build_object('id', m, 'name', 'Sink', 'photo', ph, 'w', 1200, 'h', 900, 'marks', jsonb_build_array(jsonb_build_object('s', 'Cabinet 2', 'k', 'cabinet', 'q', q, 'in', 3), jsonb_build_object('s', 'Dairy', 'k', 'cabinet', 'q', q)), 'moves', '[["Cabinet 1","Cabinet 2"],["Cabinet 2","Dairy"]]'::jsonb)) = m;
  a := public.found_it_all(); assert (select string_agg(p->>'spot', '|' order by p->>'spot') from jsonb_array_elements(a->'places') p) = 'Cabinet 2, top shelf|Dairy';
  assert not public.found_it_photo_free(f || '/' || ph); delete from storage.objects where bucket_id = 'found-it'; assert (select count(*) from storage.objects) = 1;
  perform public.found_it_map('inside', 'Kitchen', '{"s":"cabinet 2","in":2,"moves":[["Cabinet 2, top shelf","Cabinet 2, bottom shelf"]]}'); a := public.found_it_all(); assert a->'family'->'rooms'->0->'maps'->0->'marks'->0->>'in' = '2' and exists (select 1 from jsonb_array_elements(a->'places') p where p->>'spot' = 'Cabinet 2, bottom shelf');
  perform public.found_it_kind(array(select i->>'id' from jsonb_array_elements(a->'items') i), 'game'); a := public.found_it_all(); assert not exists (select 1 from jsonb_array_elements(a->'items') i where i->>'kind' <> 'game');
  perform public.found_it_item_info((a->'items'->0->>'id')::uuid, 'book', '{"by":"Me","seen":true}');
  perform pg_temp.fails(format($q$ select public.found_it_map('save', 'Kitchen', '{"photo":"%s","w":1,"h":1,"marks":[{"s":"A","k":"shelf","q":[[0,0],[1,0],[1,1],[0,1]]},{"s":"a","k":"shelf","q":[[0,0],[1,0],[1,1],[0,1]]}]}') $q$, ph), 'same name');
  perform pg_temp.fails($q$ select public.found_it_map('save', 'Kitchen', '{"photo":"x","marks":[]}') $q$, 'bad map'); perform pg_temp.fails(format($q$ select public.found_it_map('save', 'Kitchen', '{"photo":"%s","w":1,"h":1,"marks":[{"s":"A","k":"shelf","q":[[0,0]]}]}') $q$, ph), 'bad map');
  m2 := public.found_it_map('save', 'Den', jsonb_build_object('name', '', 'photo', ph, 'w', 1, 'h', 1, 'marks', '[]'::jsonb)); perform public.found_it_map('delete', 'Den', jsonb_build_object('id', m2)); a := public.found_it_all(); assert (select r->'maps' from jsonb_array_elements(a->'family'->'rooms') r where r->>'name' = 'Den') = '[]';
end $$;
set t.uid = '00000000-0000-0000-0000-000000000002'; do $$ begin assert not public.found_it_photo_free((select name from storage.objects limit 1)) or (select count(*) from storage.objects) = 0; end $$;
set t.uid = '00000000-0000-0000-0000-000000000004'; do $$ begin perform public.found_it_map('clear', '', '{}'); delete from storage.objects where bucket_id = 'found-it'; assert (select count(*) from storage.objects) = 0; perform public.found_it_manage('delete'); end $$;
-- Claude's connector: looks, marks and adds, only with the secret address, and its work can be taken back
set t.uid = '00000000-0000-0000-0000-000000000005';
do $$ declare a jsonb; f text; m text; sh text; key text; b jsonb; ph text := '44444444-4444-4444-4444-444444444444.jpg'; pt text := '55555555-5555-5555-5555-555555555555.jpg'; begin
  a := public.found_it_create('Con', 'Lee'); f := a->'family'->>'id'; perform public.found_it_house('rooms', '', '["Den"]'); key := public.found_it_key('get'); assert key = public.found_it_key('get') and length(key) = 48; insert into t values ('key', key);
  insert into storage.objects (bucket_id, name, metadata) values ('found-it', f || '/' || ph, '{"size":1}'), ('found-it', f || '/' || pt, '{"size":1}');
  m := public.found_it_map('save', 'Den', jsonb_build_object('name', 'Wall', 'photo', ph, 'w', 10, 'h', 9, 'marks', '[]'::jsonb)); sh := public.found_it_shot('add', jsonb_build_object('room', 'Den', 'map', m, 'parts', jsonb_build_array(pt)))#>>'{}'; insert into t values ('sh', sh);
  assert not public.found_it_photo_free(f || '/' || pt); perform pg_temp.fails('select public.found_it_claude(''x'', ''home'', ''{}'')', 'permission denied'); perform public.found_it_add(public.found_it_place(null, 'Den', 'Rack, shelf 1'), array['Risk']);
end $$;
reset role; grant select on t to service_role; set t.uid = ''; set role service_role;
do $$ declare key text := (select v from t where k = 'key'); sh text := (select v from t where k = 'sh'); r jsonb; begin
  perform pg_temp.fails('select public.found_it_claude(''nope'', ''home'', ''{}'')', 'no family'); assert public.found_it_claude(key, 'home', '{}')->'rooms'->0->>'waiting' = '1'; assert public.found_it_claude(key, 'file', jsonb_build_object('photo', sh))->>'path' like '%55555.jpg';
  assert public.found_it_claude(key, 'mark', jsonb_build_object('photo', sh, 'marks', '[{"s":"Rack, shelf 1","k":"shelf","q":[[0,0],[1,0],[1,1],[0,1]]}]'::jsonb))->>'marks' = '1';
  assert public.found_it_claude(key, 'mark', jsonb_build_object('photo', sh, 'marks', '[{"s":"rack, shelf 1","k":"shelf","q":[[0,0],[1,0],[1,1],[0,1]]},{"s":"Bin","k":"bin","q":[[0,0],[1,0],[1,1],[0,1]]}]'::jsonb))->>'marks' = '2';
  r := public.found_it_claude(key, 'put', jsonb_build_object('room', 'den', 'places', '[{"place":"rack, shelf 1","things":[{"name":"Risk","kind":"game"},{"name":"Risk","kind":"game"},{"name":"Emma","kind":"book","author":"Jane Austen","unsure":true}]},{"place":"Bin","things":[]}]'::jsonb, 'done', jsonb_build_array(sh)));
  assert r->>'added' = '2' and r->>'already' = '1' and r->>'waiting' = '0' and jsonb_array_length(r->'files') = 1, r::text; assert public.found_it_claude(key, 'find', '{"text":"austen"}')->0->>'place' = 'Rack, shelf 1';
  assert jsonb_array_length(public.found_it_claude(key, 'room', '{"room":"Den"}')->'places'->0->'things') = 3; r := public.found_it_claude(key, 'change', '{"room":"Den","changes":[{"thing":"emma","place":"Rack, shelf 1","new_name":"Emma!","new_place":"bin","sure":true},{"thing":"Nope","place":"Bin"},{"thing":"Risk","place":"Rack, shelf 1","not_seen":true}]}'); assert r->>'changed' = '2' and r->'not_found' = '["Nope"]', r::text; assert public.found_it_claude(key, 'find', '{"text":"emma"}')->0->>'place' = 'Bin';
  perform pg_temp.fails(format('select public.found_it_claude(%L, ''put'', ''{"room":"Moon"}'')', key), 'no room');
end $$;
reset role; set t.uid = '00000000-0000-0000-0000-000000000005'; set role authenticated;
do $$ declare a jsonb := public.found_it_all(); k text; begin
  assert exists (select 1 from jsonb_array_elements(a->'items') i where i->'info'->>'gone' = 'true'); assert public.found_it_undo((select (l->>'id')::uuid from jsonb_array_elements(a->'log') l where l->>'what' like 'changed%')) = 2; a := public.found_it_all();
  assert (select i->'info'->>'unsure' from jsonb_array_elements(a->'items') i where i->>'name' = 'Emma') = 'true' and (a->'shots'->0->>'done')::boolean and (a->'claude'->>'on')::boolean; assert public.found_it_photo_free((a->'family'->>'id') || '/55555555-5555-5555-5555-555555555555.jpg');
  assert public.found_it_undo((select (l->>'id')::uuid from jsonb_array_elements(a->'log') l where l->>'n' = '2')) = 2; assert jsonb_array_length(public.found_it_all()->'items') = 1;
  k := public.found_it_key('get'); perform public.found_it_manage('code'); assert k <> public.found_it_key('get'); assert public.found_it_key('off') is null; perform public.found_it_map('clear', '', '{}'); delete from storage.objects where bucket_id = 'found-it'; assert (select count(*) from storage.objects) = 0; perform public.found_it_manage('delete');
end $$;
-- full
reset role; insert into storage.objects (bucket_id, name, metadata) values ('photos', 'big', '{"size":850000000}'); set role authenticated;
set t.uid = '00000000-0000-0000-0000-000000000002';
do $$ begin assert public.found_it_room() = 'all'; assert not public.found_it_photo_ok((public.found_it_all()->'family'->>'id') || '/22222222-2222-2222-2222-222222222222.jpg', true); end $$;
set role anon; select pg_temp.fails('select public.found_it_all()', 'permission denied');
reset role; do $$ begin assert (select count(*) from found_it.families) = 1; end $$;
select 'database ok';
