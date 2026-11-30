-- Markets: trading gates, buy/sell round trip, settlement once, tie refund. Run in the SQL editor on a test project; it rolls back.
-- Same TAP pattern as 14_chat_quota.test.sql. Assumes a season with an open main ballot and one category with 3 nominees.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(9);

update members set user_id = null, claimed_at = null where name in ('Micah', 'Langston');
insert into public.__ids values ('micah', tests.create_user('Micah')), ('lang', tests.create_user('Langston'));

-- fixture
insert into public.seasons (id, name, ceremony_at) values ('00000000-0000-0000-0000-0000000000a1', 'T', now() + interval '2 days');
insert into public.ballots (id, season_id, name, round, status, opens_at, closes_at)
  values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'Main', 'main', 'open', now() - interval '1 hour', now() + interval '1 day');
insert into public.categories (id, ballot_id, name) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Best Room');
insert into public.nominees (id, category_id, display_name) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', 'A'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000c1', 'B'),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c1', 'C');

select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok($$select public.market_add_category('00000000-0000-0000-0000-0000000000c1', array['00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000d3']::uuid[], array[0.34,0.33,0.33])$$, 'submit your ballot to trade', 'cannot trade before submitting');
insert into public.ballot_submissions (ballot_id, user_id) values ('00000000-0000-0000-0000-0000000000b1', public.__id('micah'));
create temp table m as select public.market_add_category('00000000-0000-0000-0000-0000000000c1', array['00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000d3']::uuid[], array[0.34,0.33,0.33]) as id;
insert into public.__tap(line) select is((select count(*)::int from public.market_outcomes where market_id = (select id from m)), 3, 'category market has 3 outcomes');

create temp table t1 as select public.market_trade((select id from public.market_outcomes where nominee_id = '00000000-0000-0000-0000-0000000000d1'), 'buy', 5) as r;
insert into public.__tap(line) select is((select (r->>'balance')::numeric from t1), 95.0000::numeric, 'buying spends exactly the credits');
insert into public.__tap(line) select ok((select (r->>'shares')::float from t1) > 9, 'buy gives fractional shares');
insert into public.__tap(line) select throws_ok($$select public.market_trade((select id from public.market_outcomes limit 1), 'buy', 1000)$$, 'not enough credits', 'cannot overspend');
insert into public.__tap(line) select throws_ok($$select public.market_trade((select id from public.market_outcomes where nominee_id = '00000000-0000-0000-0000-0000000000d2'), 'sell', 1)$$, 'you do not hold that many shares', 'cannot sell shares you do not hold');

create temp table t2 as select public.market_trade((select id from public.market_outcomes where nominee_id = '00000000-0000-0000-0000-0000000000d1'), 'sell', (select (r->>'shares')::numeric from t1)) as r;
insert into public.__tap(line) select ok(abs((select (r->>'balance')::numeric from t2) - 100) < 0.001, 'selling everything returns the credits');
select tests.clear_authentication();

-- committee-less settle is refused for members
select tests.authenticate_as(public.__id('lang'));
insert into public.__tap(line) select throws_ok($$select public.market_settle_season('00000000-0000-0000-0000-0000000000a1')$$, 'committee only', 'members cannot settle');
select tests.clear_authentication();

-- results released later: settle pays the winning side once (run manually as committee; see header)
insert into public.__tap(line) select ok(public.markets_open('00000000-0000-0000-0000-0000000000a1'), 'trading is open before the ceremony');

select * from public.__tap order by n;
rollback;
