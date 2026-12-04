-- Live ballots. Run after 20261204000100_live_ballots.sql. Rolls back.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(17);

-- exactly three claimed members, so "everyone voted" means three votes
delete from public.live_ballots; -- start clean (rolled back)
update members set user_id = null, claimed_at = null;
insert into public.__ids values ('micah', tests.create_user('Micah')), ('rico', tests.create_user('Rico')), ('lang', tests.create_user('Langston'));
select tests.make_committee(public.__id('lang'));
insert into public.__ids select 'm_micah', id from public.members where name = 'Micah';
insert into public.__ids select 'm_rico', id from public.members where name = 'Rico';
insert into public.__ids select 'm_lang', id from public.members where name = 'Langston';

select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok($$select public.live_create('X', 'hand', '[{"name":"A","mode":"everyone"}]'::jsonb)$$, 'committee only', 'members can''t make a live ballot');
select tests.clear_authentication();

select tests.authenticate_as(public.__id('lang'));
insert into public.__tap(line) select lives_ok($$select public.live_create('Ceremony', 'hand', '[{"name":"Late to the wedding","mode":"everyone"},{"name":"Best moment","mode":"preset","options":["Sushi","Couch"]},{"name":"Best duo","mode":"group","group_size":2}]'::jsonb)$$, 'the committee pre-makes one');
insert into public.__tap(line) select throws_ok($$select public.live_create('Again', 'hand', '[{"name":"A","mode":"everyone"}]'::jsonb)$$, 'a live ballot already exists', 'only one at a time');
select tests.clear_authentication();

insert into public.__ids select 'b', id from public.live_ballots where name = 'Ceremony';
insert into public.__ids select 'c1', id from public.live_categories where position = 1;
insert into public.__ids select 'c2', id from public.live_categories where position = 2;
insert into public.__ids select 'c3', id from public.live_categories where position = 3;
insert into public.__ids select 'optA', id from public.live_options where name = 'Sushi';

-- a scheduled ballot is invisible to members
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select is(public.live_state(), null, 'members see nothing before it goes live');
insert into public.__tap(line) select throws_ok($$select public.live_open_category(public.__id('c1'))$$, 'committee only', 'members can''t open a category');
select tests.clear_authentication();

select tests.authenticate_as(public.__id('lang'));
select public.live_go_live(public.__id('b'));
select public.live_open_category(public.__id('c1'));
insert into public.__tap(line) select throws_ok($$select public.live_open_category(public.__id('c2'))$$, 'another category is open', 'one category at a time');
select tests.clear_authentication();

-- voting rules
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select is((public.live_state() -> 'category' ->> 'name'), 'Late to the wedding', 'members see the open category');
insert into public.__tap(line) select ok(not ((public.live_state() -> 'category') ? 'nominees'), 'members get no tallies');
insert into public.__tap(line) select throws_ok($$select public.live_vote(public.__id('c1'), public.__id('m_micah')::text)$$, 'you cannot vote for yourself', 'no voting for yourself');
select public.live_vote(public.__id('c1'), public.__id('m_rico')::text);
insert into public.__tap(line) select throws_ok($$select public.live_vote(public.__id('c1'), public.__id('m_lang')::text)$$, 'you already voted', 'one vote each');
insert into public.__tap(line) select throws_ok($$select public.live_screen()$$, 'committee only', 'members can''t see the live screen');
select tests.clear_authentication();

select tests.authenticate_as(public.__id('lang'));
insert into public.__tap(line) select is((select (n ->> 'count')::int from jsonb_array_elements(public.live_screen() -> 'nominees') n where n ->> 'name' = 'Rico'), 1, 'the live screen counts the vote');
select public.live_close_category(public.__id('c1'));
insert into public.__tap(line) select is((public.live_screen() -> 'winners' -> 0 ->> 'name'), 'Rico', 'stopping declares the winner');
select public.live_open_category(public.__id('c3'));
select tests.clear_authentication();

-- a group category: exactly the right size, never one you're in
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select throws_ok(format($$select public.live_vote(%L, %L)$$, public.__id('c3'), public.__id('m_rico')::text), 'pick exactly 2 people', 'a duo needs two');
insert into public.__tap(line) select throws_ok(format($$select public.live_vote(%L, %L)$$, public.__id('c3'), public.__id('m_micah')::text || '|' || public.__id('m_rico')::text), 'you cannot vote for a group you are in', 'not a group you''re in');
select public.live_vote(public.__id('c3'), public.__id('m_rico')::text || '|' || public.__id('m_lang')::text);
select tests.clear_authentication();
select tests.authenticate_as(public.__id('rico'));
select public.live_vote(public.__id('c3'), public.__id('m_lang')::text || '|' || public.__id('m_micah')::text);
select tests.clear_authentication();
select tests.authenticate_as(public.__id('lang'));
select public.live_vote(public.__id('c3'), public.__id('m_micah')::text || '|' || public.__id('m_rico')::text);
select tests.clear_authentication();
insert into public.__tap(line) select is((select state from public.live_categories where id = public.__id('c3')), 'done', 'it closes by itself once everyone has voted');
select tests.authenticate_as(public.__id('lang'));
select public.live_end(public.__id('b'));
select tests.clear_authentication();
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select is(public.live_state(), null, 'members see nothing once it ends');
select tests.clear_authentication();

select * from public.__tap order by n;
rollback;
