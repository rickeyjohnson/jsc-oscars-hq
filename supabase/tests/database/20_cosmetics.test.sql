-- Cosmetics: a bought ring shows, no purchase shows nothing, typed flair shows only once approved. Rolls back.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(4);

update members set user_id = null, claimed_at = null where name in ('Micah', 'Langston');
insert into public.__ids values ('micah', tests.create_user('Micah')), ('lang', tests.create_user('Langston'));
insert into public.seasons (id, name, ceremony_at) values ('00000000-0000-0000-0000-0000000000a7', 'T', now() + interval '3650 days');

insert into public.shop_purchases (user_id, item_id, season_id, status, payload, price) values
  (public.__id('micah'), 'avatar_ring', '00000000-0000-0000-0000-0000000000a7', 'active', '{"color":"gold"}', 25),
  (public.__id('micah'), 'name_flair', '00000000-0000-0000-0000-0000000000a7', 'pending', '{"text":"Big Cheese","custom":true}', 40);

select tests.authenticate_as(public.__id('lang'));
insert into public.__tap(line) select is((select ring from public.member_cosmetics() where name = 'Micah'), 'gold', 'a bought ring shows');
insert into public.__tap(line) select is((select flair from public.member_cosmetics() where name = 'Micah'), null, 'a typed flair waits for approval');
insert into public.__tap(line) select is((select ring from public.member_cosmetics() where name = 'Langston'), null, 'no purchase, no ring');
select tests.clear_authentication();
update public.shop_purchases set status = 'approved' where item_id = 'name_flair' and user_id = public.__id('micah');
select tests.authenticate_as(public.__id('lang'));
insert into public.__tap(line) select is((select flair from public.member_cosmetics() where name = 'Micah'), 'Big Cheese', 'approved flair shows');
select tests.clear_authentication();

select * from public.__tap order by n;
rollback;
