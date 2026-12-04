-- Next-season tokens: extra vote and MYOC auto acceptance. Run after 20261203000600_shop_next_season.sql. Rolls back.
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

-- last season (where the tokens were bought) and this season (where they are spent)
insert into public.seasons (id, name, ceremony_at) values
  ('00000000-0000-0000-0000-0000000000e1', 'Old', now() - interval '200 days'),
  ('00000000-0000-0000-0000-0000000000e2', 'New', now() + interval '30 days');
insert into public.ballots (id, season_id, name, round, status, opens_at, closes_at)
  values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e2', 'Main', 'main', 'open', now() - interval '1 hour', now() + interval '1 day');
insert into public.categories (id, ballot_id, name) values ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f1', 'Best Room');
insert into public.myoc_windows (id, season_id, opens_at, closes_at) values ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000e2', now() - interval '1 hour', now() + interval '1 day');

-- a token bought in the SAME season as the ballot can't be spent yet
insert into public.shop_purchases (user_id, item_id, season_id, status, price) values
  (public.__id('micah'), 'extra_vote', '00000000-0000-0000-0000-0000000000e2', 'active', 500);
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok($$select public.extra_vote_spend('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')$$, 'available from next season', 'a token bought this season waits');
select tests.clear_authentication();

-- a token from last season works once per ballot
insert into public.shop_purchases (user_id, item_id, season_id, status, price) values
  (public.__id('micah'), 'extra_vote', '00000000-0000-0000-0000-0000000000e1', 'active', 500),
  (public.__id('micah'), 'extra_vote', '00000000-0000-0000-0000-0000000000e1', 'active', 500);
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select lives_ok($$select public.extra_vote_spend('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')$$, 'an earlier-season token can be spent');
insert into public.__tap(line) select throws_ok($$select public.extra_vote_spend('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')$$, 'you already used an extra vote on this ballot', 'only one per ballot');
select tests.clear_authentication();

-- who can see the spent extras
select tests.authenticate_as(public.__id('lang'));
insert into public.__tap(line) select is((select count(*)::int from public.extra_votes_for_ballot('00000000-0000-0000-0000-0000000000f1')), 1, 'the committee sees the extra vote');
select tests.clear_authentication();
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok($$select * from public.extra_votes_for_ballot('00000000-0000-0000-0000-0000000000f1')$$, 'committee only', 'a member does not');
select tests.clear_authentication();

-- MYOC auto acceptance
insert into public.shop_purchases (user_id, item_id, season_id, status, price) values
  (public.__id('micah'), 'myoc_auto', '00000000-0000-0000-0000-0000000000e1', 'active', 300);
insert into public.myoc_ideas (id, window_id, author_id, name) values
  ('00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000f3', public.__id('micah'), 'Best Snack'),
  ('00000000-0000-0000-0000-0000000000f5', '00000000-0000-0000-0000-0000000000f3', public.__id('lang'), 'Best Seat');
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok($$select public.myoc_use_auto('00000000-0000-0000-0000-0000000000f5')$$, 'that idea cannot be auto accepted', 'not someone else''s idea');
insert into public.__tap(line) select throws_ok($$update public.myoc_ideas set status = 'accepted' where id = '00000000-0000-0000-0000-0000000000f4'$$, 'status is read-only', 'a member still cannot accept directly');
select public.myoc_use_auto('00000000-0000-0000-0000-0000000000f4');
select tests.clear_authentication();
insert into public.__tap(line) select is((select status from public.myoc_ideas where id = '00000000-0000-0000-0000-0000000000f4'), 'accepted', 'the idea is accepted');
insert into public.__tap(line) select is((select status from public.shop_purchases where item_id = 'myoc_auto'), 'used', 'the token is used');
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok($$select public.myoc_use_auto('00000000-0000-0000-0000-0000000000f4')$$, 'that idea cannot be auto accepted', 'an accepted idea can''t be accepted again');
select tests.clear_authentication();

select * from public.__tap order by n;
rollback;
