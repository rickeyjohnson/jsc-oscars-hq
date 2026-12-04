-- Game earning: streak pays, the 2 second gap, the daily cap, slot spins, profit leaderboard. Rolls back.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(8);

update members set user_id = null, claimed_at = null where name in ('Micah');
insert into public.__ids values ('micah', tests.create_user('Micah'));

select tests.authenticate_as(public.__id('micah'));
create temp table e1 as select public.game_earn('higher_lower', 3) as r;
insert into public.__tap(line) select is((select (r->>'paid')::numeric from e1), 1::numeric, 'a streak of 3 pays 1');
create temp table e2 as select public.game_earn('higher_lower', 6) as r;
insert into public.__tap(line) select is((select (r->>'paid')::numeric from e2), 0::numeric, 'a second claim inside 2 seconds pays 0');
create temp table e3 as select public.game_earn('higher_lower', 4) as r;
insert into public.__tap(line) select is((select (r->>'paid')::numeric from e3), 0::numeric, 'a streak of 4 pays 0');
select tests.clear_authentication();

-- 19 already earned today: a jackpot-sized payout is clipped to the room left
delete from public.credit_ledger where user_id = public.__id('micah');
insert into public.credit_ledger (user_id, delta, kind) values (public.__id('micah'), 19, 'slots');
-- game_pay is internal (not granted to members), so it is called as the owner
create temp table c1 as select public.game_pay(public.__id('micah'), 'slots', 2) as paid;
insert into public.__tap(line) select is((select paid from c1), 1::numeric, 'the cap pays only the room left');
create temp table c2 as select public.game_pay(public.__id('micah'), 'slots', 2) as paid;
insert into public.__tap(line) select is((select paid from c2), 0::numeric, 'at the cap nothing is paid');

select tests.authenticate_as(public.__id('micah'));
create temp table s1 as select public.slot_spin(5) as r;
insert into public.__tap(line) select ok((select (r->'faces'->>0)::int between 0 and 4 and (r->'faces'->>1)::int between 0 and 4 and (r->'faces'->>2)::int between 0 and 4 from s1), 'slot faces are in range');
insert into public.__tap(line) select ok((select r->>'outcome' in ('jackpot', 'pair', 'miss') from s1), 'slot outcome is one of three');
select tests.clear_authentication();

-- a shop spend does not change the profit ranking
delete from public.credit_ledger where user_id = public.__id('micah');
update public.market_accounts set balance = 100 where user_id = public.__id('micah');
insert into public.credit_ledger (user_id, delta, kind) values (public.__id('micah'), -15, 'shop_buy');
update public.market_accounts set balance = 85 where user_id = public.__id('micah');
insert into public.__tap(line) select is((select profit from public.market_leaderboard(null) where user_id = public.__id('micah')), 0::numeric, 'shopping leaves profit at 0');

select * from public.__tap order by n;
rollback;
