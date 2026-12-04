-- After-reveal items: a victory lap needs a real win, polls count one vote each and only once approved, asterisks and awards show once approved. Rolls back.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(8);

update members set user_id = null, claimed_at = null where name in ('Micah', 'Langston');
insert into public.__ids values ('micah', tests.create_user('Micah')), ('lang', tests.create_user('Langston'));
select tests.make_committee(public.__id('lang'));
insert into public.seasons (id, name, ceremony_at, results_released_at) values ('00000000-0000-0000-0000-0000000000a6', 'T', now() + interval '3650 days', now());
insert into public.ballots (id, season_id, name, round, status, opens_at, closes_at)
  values ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000a6', 'Main', 'main', 'released', now() - interval '2 days', now() - interval '1 day');
insert into public.categories (id, ballot_id, name) values ('00000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000b6', 'Best Room');
insert into public.nominees (id, category_id, display_name, member_ids) values
  ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000c6', 'Micah', array[(select id from public.members where name = 'Micah')]),
  ('00000000-0000-0000-0000-0000000000d7', '00000000-0000-0000-0000-0000000000c6', 'Other', '{}');
insert into public.results (category_id, decided_ballot_id, winner_nominee_id, nominee_ids)
  values ('00000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000d6', array['00000000-0000-0000-0000-0000000000d6','00000000-0000-0000-0000-0000000000d7']::uuid[]);
insert into public.market_accounts (user_id, balance) values (public.__id('micah'), 500), (public.__id('lang'), 500);

select tests.authenticate_as(public.__id('lang'));
insert into public.__tap(line) select throws_ok($$select public.shop_buy('victory_lap', '{"category_id":"00000000-0000-0000-0000-0000000000c6"}')$$, 'you did not win that category', 'a victory lap needs a real win');
select tests.clear_authentication();

select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select lives_ok($$select public.shop_buy('victory_lap', '{"category_id":"00000000-0000-0000-0000-0000000000c6"}')$$, 'the winner can buy a victory lap');
insert into public.__tap(line) select is((select count(*)::int from public.victory_laps()), 1, 'the lap is on Home');
create temp table poll as select public.shop_buy('hot_take', '{"question":"Did Micah deserve it?"}') as id;
insert into public.__tap(line) select throws_ok($$select public.hot_take_vote((select id from poll), true)$$, 'that poll is not open', 'an unapproved poll cannot be voted on');
create temp table star as select public.shop_buy('asterisk', '{"category_id":"00000000-0000-0000-0000-0000000000c6","text":"*rigged"}') as id;
select tests.clear_authentication();

select tests.authenticate_as(public.__id('lang'));
select public.shop_review((select id from poll), true);
select public.shop_review((select id from star), true);
select public.hot_take_vote((select id from poll), true);
select public.hot_take_vote((select id from poll), false);
insert into public.__tap(line) select is((select yes_count + no_count from public.hot_takes() limit 1), 1::bigint, 'one vote per member, the latest counts');
insert into public.__tap(line) select is((select text from public.result_asterisks('00000000-0000-0000-0000-0000000000a6') limit 1), '*rigged', 'an approved asterisk shows');
select tests.clear_authentication();

select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok($$select public.shop_buy('name_award', '{"title":"Best Snack","recipient_member_id":"00000000-0000-0000-0000-000000000000"}')$$, 'pick a member to win it', 'an award needs a real winner');
insert into public.__tap(line) select is((select count(*)::int from public.special_awards('00000000-0000-0000-0000-0000000000a6')), 0, 'no approved awards yet');
select tests.clear_authentication();

select * from public.__tap order by n;
rollback;
