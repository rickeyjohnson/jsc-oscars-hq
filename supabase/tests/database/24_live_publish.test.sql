-- Adding a finished live ballot to results and stats. Run after 20261204000200_live_publish.sql. Rolls back.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(9);

delete from public.live_ballots; -- start clean (rolled back)
update members set user_id = null, claimed_at = null;
insert into public.__ids values ('micah', tests.create_user('Micah')), ('rico', tests.create_user('Rico')), ('lang', tests.create_user('Langston'));
select tests.make_committee(public.__id('lang'));
insert into public.__ids select 'm_micah', id from public.members where name = 'Micah';
insert into public.__ids select 'm_rico', id from public.members where name = 'Rico';
insert into public.__ids select 'm_lang', id from public.members where name = 'Langston';
-- the newest season, results not released yet
insert into public.seasons (id, name, ceremony_at) values ('00000000-0000-0000-0000-0000000000a1', 'Live test', now() + interval '400 days');

select tests.authenticate_as(public.__id('lang'));
select public.live_create('Ceremony', 'hand', '[{"name":"Late","mode":"everyone"},{"name":"Moment","mode":"preset","options":["Sushi","Couch"]},{"name":"Never","mode":"everyone"}]'::jsonb);
select tests.clear_authentication();
insert into public.__ids select 'b', id from public.live_ballots where name = 'Ceremony';
insert into public.__ids select 'c1', id from public.live_categories where name = 'Late';
insert into public.__ids select 'c2', id from public.live_categories where name = 'Moment';
insert into public.__ids select 'sushi', id from public.live_options where name = 'Sushi';
insert into public.__ids select 'couch', id from public.live_options where name = 'Couch';

select tests.authenticate_as(public.__id('lang'));
select public.live_go_live(public.__id('b'));
insert into public.__tap(line) select throws_ok($$select public.live_publish(public.__id('b'))$$, 'end the live ballot first', 'not before it ends');
select public.live_open_category(public.__id('c1'));
select public.live_vote(public.__id('c1'), public.__id('m_rico')::text);
select tests.clear_authentication();
select tests.authenticate_as(public.__id('micah'));
select public.live_vote(public.__id('c1'), public.__id('m_rico')::text);
select tests.clear_authentication();
select tests.authenticate_as(public.__id('rico'));
select public.live_vote(public.__id('c1'), public.__id('m_micah')::text);
select tests.clear_authentication();
select tests.authenticate_as(public.__id('lang'));
select public.live_open_category(public.__id('c2'));
select public.live_vote(public.__id('c2'), public.__id('couch')::text);
select tests.clear_authentication();
select tests.authenticate_as(public.__id('micah'));
select public.live_vote(public.__id('c2'), public.__id('sushi')::text);
select tests.clear_authentication();
select tests.authenticate_as(public.__id('rico'));
select public.live_vote(public.__id('c2'), public.__id('sushi')::text);
select tests.clear_authentication();
select tests.authenticate_as(public.__id('lang'));
select public.live_end(public.__id('b'));
insert into public.__tap(line) select throws_ok($$select public.live_publish(public.__id('b'))$$, 'release the results first', 'not before the results are released');
select tests.clear_authentication();

update public.seasons set results_released_at = now() where id = '00000000-0000-0000-0000-0000000000a1';
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok($$select public.live_publish(public.__id('b'))$$, 'committee only', 'members can''t publish');
select tests.clear_authentication();
select tests.authenticate_as(public.__id('lang'));
insert into public.__tap(line) select lives_ok($$select public.live_publish(public.__id('b'))$$, 'the committee adds it to results');
insert into public.__tap(line) select throws_ok($$select public.live_publish(public.__id('b'))$$, 'already added to results', 'only once');
select tests.clear_authentication();

insert into public.__tap(line) select is((select count(*)::int from public.categories c join public.ballots b on b.id = c.ballot_id where b.name = 'Ceremony' and b.round = 'main' and b.season_id = '00000000-0000-0000-0000-0000000000a1'), 2, 'the unopened category is left out');
insert into public.__tap(line) select is((select n.display_name from public.results r join public.nominees n on n.id = r.winner_nominee_id join public.categories c on c.id = r.category_id where c.name = 'Late'), 'Rico', 'a member win is recorded');
insert into public.__tap(line) select is((select n.display_name from public.results r join public.nominees n on n.id = r.winner_nominee_id join public.categories c on c.id = r.category_id where c.name = 'Moment'), 'Sushi', 'a preset win is recorded');
insert into public.__tap(line) select is((select count(*)::int from public.votes v join public.ballots b on b.id = v.ballot_id where b.name = 'Ceremony'), 6, 'every vote is copied');

select * from public.__tap order by n;
rollback;
