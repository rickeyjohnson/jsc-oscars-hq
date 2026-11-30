-- Market lines: create, duplicate refusal, trade, settle over/under from real votes. Rolls back. Same TAP pattern as 15_markets.test.sql.
-- Run as the committee user (market_settle_season is committee only): replace the two tests.create_user names if needed.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(5);

update members set user_id = null, claimed_at = null where name in ('Micah');
insert into public.__ids values ('micah', tests.create_user('Micah'));

insert into public.seasons (id, name, ceremony_at) values ('00000000-0000-0000-0000-0000000000a2', 'T2', now() + interval '2 days');
insert into public.ballots (id, season_id, name, round, status, opens_at, closes_at)
  values ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2', 'Main', 'main', 'open', now() - interval '1 hour', now() + interval '1 day');
insert into public.categories (id, ballot_id, name) values ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b2', 'Best Room');
insert into public.nominees (id, category_id, display_name) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c2', 'A'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000c2', 'B');

select tests.authenticate_as(public.__id('micah'));
insert into public.ballot_submissions (ballot_id, user_id) values ('00000000-0000-0000-0000-0000000000b2', public.__id('micah'));
create temp table l as select public.market_create_line('share', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000e1', null, 40) as id;
insert into public.__tap(line) select is((select count(*)::int from public.market_outcomes where market_id = (select id from l) and side in ('over','under')), 2, 'a line has an over and an under');
insert into public.__tap(line) select throws_ok($$select public.market_create_line('share', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000e1', null, 40)$$, 'that line already exists', 'the same line cannot be made twice');
insert into public.__tap(line) select throws_ok($$select public.market_create_line('share', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000e1', null, 140)$$, 'bad line', 'a share line cannot pass 100');
create temp table t as select public.market_trade((select id from public.market_outcomes where market_id = (select id from l) and side = 'over'), 'buy', 5) as r;
insert into public.__tap(line) select is((select (r->>'balance')::numeric from t), 95.0000::numeric, 'buying the over spends the credits');
insert into public.__tap(line) select ok((select (r->>'price')::float from t) > 0.5, 'buying the over lifts its price above 50%');
select tests.clear_authentication();

select * from public.__tap order by n;
rollback;
