-- Larry refill: a purchase today lifts the cap by 10; one from yesterday does not. Rolls back.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(4);

update members set user_id = null, claimed_at = null where name in ('Micah');
insert into public.__ids values ('micah', tests.create_user('Micah'));
insert into public.seasons (id, name, ceremony_at) values ('00000000-0000-0000-0000-0000000000a8', 'T', now() + interval '3650 days');

select tests.authenticate_as(public.__id('micah'));
select public.chat_take_quota(2, 400);
select public.chat_take_quota(2, 400);
insert into public.__tap(line) select is((select public.chat_take_quota(2, 400)->>'ok'), 'false', 'the cap of 2 stops the third question');
select tests.clear_authentication();

insert into public.shop_purchases (user_id, item_id, season_id, status, price, created_at)
  values (public.__id('micah'), 'larry_refill', '00000000-0000-0000-0000-0000000000a8', 'active', 15, now() - interval '2 days');
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select is((select public.chat_take_quota(2, 400)->>'ok'), 'false', 'a refill from two days ago adds nothing');
select tests.clear_authentication();

insert into public.shop_purchases (user_id, item_id, season_id, status, price)
  values (public.__id('micah'), 'larry_refill', '00000000-0000-0000-0000-0000000000a8', 'active', 15);
select tests.authenticate_as(public.__id('micah'));
create temp table q as select public.chat_take_quota(2, 400) as r;
insert into public.__tap(line) select is((select r->>'ok' from q), 'true', 'a refill today lets the next question through');
insert into public.__tap(line) select is((select (r->>'left')::int from q), 9, 'and leaves 9');
select tests.clear_authentication();

select * from public.__tap order by n;
rollback;
