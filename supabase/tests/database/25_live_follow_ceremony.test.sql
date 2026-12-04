-- A live ballot that starts with the ceremony follows the season's ceremony time. Run after 20261204000300_live_follow_ceremony.sql. Rolls back.
begin;

create table public.__tap (n serial primary key, line text);
create table public.__ids (k text primary key, v uuid);
grant select, insert on public.__tap to authenticated, anon;
grant usage on sequence public.__tap_n_seq to authenticated, anon;
grant select on public.__ids to authenticated, anon;
create function public.__id(p_k text) returns uuid language sql stable security definer set search_path = '' as
  $$ select v from public.__ids where k = p_k $$;

insert into public.__tap(line) select plan(4);

delete from public.live_ballots;
update members set user_id = null, claimed_at = null;
insert into public.__ids values ('micah', tests.create_user('Micah')), ('lang', tests.create_user('Langston'));
select tests.make_committee(public.__id('lang'));
insert into public.seasons (id, name, ceremony_at) values ('00000000-0000-0000-0000-0000000000b1', 'Follow test', now() + interval '400 days');

select tests.authenticate_as(public.__id('lang'));
select public.live_create('Ceremony', 'ceremony', '[{"name":"Late","mode":"everyone"}]'::jsonb);
insert into public.__tap(line) select ok((public.live_admin() ->> 'starts_at')::timestamptz > now() + interval '300 days', 'it shows the ceremony time');
select tests.clear_authentication();

select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select is(public.live_state(), null, 'nothing before the ceremony');
select tests.clear_authentication();

-- the ceremony is moved earlier, to an hour ago: the ballot follows it
update public.seasons set ceremony_at = now() - interval '10 days' where id <> '00000000-0000-0000-0000-0000000000b1';
update public.seasons set ceremony_at = now() - interval '1 hour' where id = '00000000-0000-0000-0000-0000000000b1';
select tests.authenticate_as(public.__id('lang'));
insert into public.__tap(line) select ok((public.live_admin() ->> 'starts_at')::timestamptz < now(), 'the new time shows');
select tests.clear_authentication();
select tests.authenticate_as(public.__id('micah'));
insert into public.__tap(line) select is((public.live_state() -> 'ballot' ->> 'name'), 'Ceremony', 'it goes live at the new time');
select tests.clear_authentication();

select * from public.__tap order by n;
rollback;
