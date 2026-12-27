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
-- full
reset role; insert into storage.objects (bucket_id, name, metadata) values ('photos', 'big', '{"size":700000000}'); set role authenticated;
set t.uid = '00000000-0000-0000-0000-000000000002';
do $$ begin assert public.found_it_room() = 'all'; assert not public.found_it_photo_ok((public.found_it_all()->'family'->>'id') || '/22222222-2222-2222-2222-222222222222.jpg', true); end $$;
set role anon; select pg_temp.fails('select public.found_it_all()', 'permission denied');
reset role; do $$ begin assert (select count(*) from found_it.families) = 1; end $$;
select 'database ok';
