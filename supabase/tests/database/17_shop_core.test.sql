-- Shop core: buying, limits, reveal gating, approval and refund, tickets. Run in the SQL editor on a test project; it rolls back.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(10);

update members set user_id = null, claimed_at = null where name in ('Micah', 'Langston');
insert into public.__ids values ('micah', tests.create_user('Micah')), ('lang', tests.create_user('Langston'));
select tests.make_committee(public.__id('lang'));
-- the newest ceremony is the current season
insert into public.seasons (id, name, ceremony_at) values ('00000000-0000-0000-0000-0000000000a9', 'T', now() + interval '3650 days');

select tests.authenticate_as(public.__id('micah'));
create temp table b1 as select public.shop_buy('larry_refill') as id;
insert into public.__tap(line) select is((select balance from public.market_accounts where user_id = public.__id('micah')), 85.0000::numeric, 'buying spends the price');
insert into public.__tap(line) select is((select delta from public.credit_ledger where ref = (select id from b1)), -15.0000::numeric, 'the spend is in the ledger');
insert into public.__tap(line) select throws_ok($$select public.shop_buy('name_award')$$, 'not available yet', 'after-reveal items are locked before the reveal');
insert into public.__tap(line) select throws_ok($$select public.shop_buy('extra_vote')$$, 'not available yet', 'next-season items are locked before the reveal');
select tests.clear_authentication();
update public.market_accounts set balance = 10 where user_id = public.__id('micah');
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok($$select public.shop_buy('avatar_ring')$$, 'not enough credits', 'too few credits is refused');
insert into public.__tap(line) select is((select balance from public.market_accounts where user_id = public.__id('micah')), 10.0000::numeric, 'a refused buy changes nothing');
select tests.clear_authentication();

-- release the season, then approval items and limits
update public.seasons set results_released_at = now() where id = '00000000-0000-0000-0000-0000000000a9';
update public.market_accounts set balance = 600 where user_id = public.__id('micah');
select tests.authenticate_as(public.__id('micah'));
create temp table b2 as select public.shop_buy('name_award', jsonb_build_object('title', 'Best Snack', 'recipient_member_id', (select id from public.members limit 1))) as id;
insert into public.__tap(line) select is((select status from public.shop_purchases where id = (select id from b2)), 'pending', 'an approval item waits as pending');
insert into public.__tap(line) select throws_ok($$select public.shop_buy('name_award')$$, 'limit reached', 'once per season');
insert into public.__tap(line) select throws_ok($$select public.shop_review((select id from b2), false)$$, 'committee only', 'members cannot review');
select tests.clear_authentication();

-- a committee member rejects twice: refunded once
select tests.authenticate_as(public.__id('lang'));
select public.shop_review((select id from b2), false);
select public.shop_review((select id from b2), false);
select tests.clear_authentication();
insert into public.__tap(line) select is((select balance from public.market_accounts where user_id = public.__id('micah')), 600.0000::numeric, 'a rejection refunds the price exactly once');

select * from public.__tap order by n;
rollback;
