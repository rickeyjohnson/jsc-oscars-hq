-- DB CHANGE (not applied): live ballots for the ceremony. Committee pre-makes one, starts it with the ceremony (or early),
-- opens one category at a time, and members vote on their phones. Everything goes through functions; the tables are closed to the API.
-- Members never learn how many categories there are, and never see results until a category is done.

create table public.live_ballots (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'closed')),
  start_mode text not null default 'ceremony' check (start_mode in ('ceremony', 'hand')),
  starts_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create table public.live_categories (
  id uuid primary key default gen_random_uuid(),
  live_ballot_id uuid not null references public.live_ballots (id) on delete cascade,
  position int not null,
  name text not null check (char_length(name) between 1 and 120),
  mode text not null check (mode in ('everyone', 'preset', 'group')),
  group_size int check (group_size between 2 and 6),
  state text not null default 'waiting' check (state in ('waiting', 'voting', 'done')),
  opened_at timestamptz,
  closed_at timestamptz,
  winners jsonb
);
create index live_categories_ballot_idx on public.live_categories (live_ballot_id, position);
create table public.live_options (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.live_categories (id) on delete cascade,
  position int not null,
  name text not null check (char_length(name) between 1 and 80)
);
create table public.live_votes (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.live_categories (id) on delete cascade,
  voter_id uuid not null references auth.users (id) on delete cascade,
  nominee text not null,
  created_at timestamptz not null default now(),
  unique (category_id, voter_id)
);

alter table public.live_ballots enable row level security;
alter table public.live_categories enable row level security;
alter table public.live_options enable row level security;
alter table public.live_votes enable row level security;
revoke all on public.live_ballots, public.live_categories, public.live_options, public.live_votes from anon, authenticated;

-- How many people can vote: every member who has claimed their name.
create function public.live_total() returns int language sql stable security definer set search_path = '' as
  $$ select greatest(1, (select count(*)::int from public.members where user_id is not null)) $$;

-- A nominee key as words: a member name, a preset option, or "A + B" for a group.
create function public.live_nominee_name(p_cat uuid, p_key text) returns text language plpgsql stable security definer set search_path = '' as $$
declare v_mode text;
begin
  select mode into v_mode from public.live_categories where id = p_cat;
  if v_mode = 'preset' then
    return (select name from public.live_options where id::text = p_key and category_id = p_cat);
  end if;
  return (select string_agg(m.name, ' + ' order by m.name) from public.members m where m.id::text = any (string_to_array(p_key, '|')));
end $$;

-- Close a category: freeze the winners (top vote getters, none if nobody voted). Internal: not granted to the API.
create function public.live_finish(p_cat uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_top int; v_win jsonb;
begin
  select max(c) into v_top from (select count(*) c from public.live_votes where category_id = p_cat group by nominee) t;
  select coalesce(jsonb_agg(jsonb_build_object('id', nominee, 'name', public.live_nominee_name(p_cat, nominee))), '[]'::jsonb) into v_win
    from (select nominee from public.live_votes where category_id = p_cat group by nominee having count(*) = v_top order by nominee) w
    where v_top is not null;
  update public.live_categories set state = 'done', closed_at = now(), winners = coalesce(v_win, '[]'::jsonb) where id = p_cat and state = 'voting';
end $$;
revoke execute on function public.live_finish(uuid), public.live_nominee_name(uuid, text), public.live_total() from public, anon, authenticated;

-- Committee: pre-make a live ballot. p_categories = [{name, mode, group_size?, options?: [text]}]
create function public.live_create(p_name text, p_start_mode text, p_categories jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid(); v_cat uuid; c jsonb; o jsonb; v_pos int := 0; v_opt int; v_at timestamptz; v_mode text;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  if exists (select 1 from public.live_ballots where status <> 'closed') then raise exception 'a live ballot already exists'; end if;
  if jsonb_typeof(p_categories) <> 'array' or jsonb_array_length(p_categories) = 0 then raise exception 'add at least one category'; end if;
  if p_start_mode not in ('ceremony', 'hand') then raise exception 'bad start mode'; end if;
  select ceremony_at into v_at from public.seasons order by ceremony_at desc nulls last limit 1;
  insert into public.live_ballots (id, name, start_mode, starts_at, created_by)
    values (v_id, trim(p_name), p_start_mode, case when p_start_mode = 'ceremony' then v_at end, (select auth.uid()));
  for c in select * from jsonb_array_elements(p_categories) loop
    v_pos := v_pos + 1;
    v_mode := c ->> 'mode';
    v_cat := gen_random_uuid();
    insert into public.live_categories (id, live_ballot_id, position, name, mode, group_size)
      values (v_cat, v_id, v_pos, trim(c ->> 'name'), v_mode, case when v_mode = 'group' then coalesce((c ->> 'group_size')::int, 2) end);
    if v_mode = 'preset' then
      v_opt := 0;
      for o in select * from jsonb_array_elements(coalesce(c -> 'options', '[]'::jsonb)) loop
        v_opt := v_opt + 1;
        insert into public.live_options (category_id, position, name) values (v_cat, v_opt, trim(o #>> '{}'));
      end loop;
      if v_opt < 2 then raise exception 'a preset category needs at least two options'; end if;
    end if;
  end loop;
  return v_id;
end $$;

create function public.live_go_live(p_ballot uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  update public.live_ballots set status = 'live' where id = p_ballot and status = 'scheduled';
  if not found then raise exception 'that ballot is not scheduled'; end if;
end $$;

create function public.live_end(p_ballot uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  if exists (select 1 from public.live_categories where live_ballot_id = p_ballot and state = 'voting') then raise exception 'stop the open category first'; end if;
  update public.live_ballots set status = 'closed', closed_at = now() where id = p_ballot and status = 'live';
  if not found then raise exception 'that ballot is not live'; end if;
end $$;

-- Committee: throw away a ballot that has not gone live.
create function public.live_discard(p_ballot uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  delete from public.live_ballots where id = p_ballot and status = 'scheduled';
  if not found then raise exception 'only a scheduled ballot can be discarded'; end if;
end $$;

create function public.live_open_category(p_cat uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_ballot uuid;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  select b.id into v_ballot from public.live_categories c join public.live_ballots b on b.id = c.live_ballot_id where c.id = p_cat and b.status = 'live' for update of b;
  if v_ballot is null then raise exception 'that ballot is not live'; end if;
  if exists (select 1 from public.live_categories where live_ballot_id = v_ballot and state = 'voting') then raise exception 'another category is open'; end if;
  update public.live_categories set state = 'voting', opened_at = now() where id = p_cat and state = 'waiting';
  if not found then raise exception 'that category was already opened'; end if;
end $$;

create function public.live_close_category(p_cat uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  if not exists (select 1 from public.live_categories where id = p_cat and state = 'voting') then raise exception 'that category is not open'; end if;
  perform public.live_finish(p_cat);
end $$;

-- Member (committee too): cast the one vote for the open category. Nominee: a member id, a preset option id, or member ids joined by '|' for a group.
create function public.live_vote(p_cat uuid, p_nominee text) returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_me uuid; v_cat public.live_categories%rowtype; v_key text; v_ids uuid[]; v_n int;
begin
  if v_uid is null then raise exception 'sign in'; end if;
  select id into v_me from public.members where user_id = v_uid;
  if v_me is null then raise exception 'members only'; end if;
  select c.* into v_cat from public.live_categories c join public.live_ballots b on b.id = c.live_ballot_id
    where c.id = p_cat and c.state = 'voting' and b.status = 'live' for update of c;
  if not found then raise exception 'voting is closed'; end if;

  if v_cat.mode = 'everyone' then
    if not exists (select 1 from public.members where id::text = p_nominee) then raise exception 'not a member'; end if;
    if p_nominee = v_me::text then raise exception 'you cannot vote for yourself'; end if;
    v_key := p_nominee;
  elsif v_cat.mode = 'preset' then
    if not exists (select 1 from public.live_options where id::text = p_nominee and category_id = p_cat) then raise exception 'not an option'; end if;
    v_key := p_nominee;
  else
    select array_agg(distinct x::uuid) into v_ids from unnest(string_to_array(p_nominee, '|')) x;
    v_n := coalesce(array_length(v_ids, 1), 0);
    if v_n <> v_cat.group_size then raise exception 'pick exactly % people', v_cat.group_size; end if;
    if (select count(*) from public.members where id = any (v_ids)) <> v_n then raise exception 'not a member'; end if;
    if v_me = any (v_ids) then raise exception 'you cannot vote for a group you are in'; end if;
    select string_agg(x::text, '|' order by x) into v_key from unnest(v_ids) x;
  end if;

  begin
    insert into public.live_votes (category_id, voter_id, nominee) values (p_cat, v_uid, v_key);
  exception when unique_violation then
    raise exception 'you already voted';
  end;
  if (select count(*) from public.live_votes where category_id = p_cat) >= public.live_total() then
    perform public.live_finish(p_cat);
  end if;
end $$;

-- Everyone signed in: what the Home card and the voting screen need. Nothing about other categories, no counts per nominee.
create function public.live_state() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_b public.live_ballots%rowtype; v_c public.live_categories%rowtype; v_me uuid; v_mine text; v_voted int;
begin
  if v_uid is null then return null; end if;
  update public.live_ballots set status = 'live' where status = 'scheduled' and start_mode = 'ceremony' and starts_at <= now();
  select * into v_b from public.live_ballots where status = 'live' limit 1;
  if not found then return null; end if;
  select id into v_me from public.members where user_id = v_uid;
  select * into v_c from public.live_categories where live_ballot_id = v_b.id and state = 'voting' limit 1;
  if not found then
    select * into v_c from public.live_categories where live_ballot_id = v_b.id and state = 'done' order by closed_at desc limit 1;
  end if;
  if not found then return jsonb_build_object('ballot', jsonb_build_object('id', v_b.id, 'name', v_b.name), 'me', v_me, 'category', null); end if;
  select nominee into v_mine from public.live_votes where category_id = v_c.id and voter_id = v_uid;
  select count(*)::int into v_voted from public.live_votes where category_id = v_c.id;
  return jsonb_build_object(
    'ballot', jsonb_build_object('id', v_b.id, 'name', v_b.name),
    'me', v_me,
    'category', jsonb_build_object(
      'id', v_c.id, 'name', v_c.name, 'mode', v_c.mode, 'group_size', v_c.group_size, 'state', v_c.state,
      'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) order by o.position) from public.live_options o where o.category_id = v_c.id), '[]'::jsonb),
      'my_vote', v_mine, 'voted', v_voted, 'total', public.live_total(),
      'winners', case when v_c.state = 'done' then v_c.winners end));
end $$;

-- Committee: the whole ballot, for the manage screen.
create function public.live_admin() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_b public.live_ballots%rowtype;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  select * into v_b from public.live_ballots order by (status = 'closed'), created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', v_b.id, 'name', v_b.name, 'status', v_b.status, 'start_mode', v_b.start_mode, 'starts_at', v_b.starts_at,
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'position', c.position, 'name', c.name, 'mode', c.mode, 'group_size', c.group_size, 'state', c.state, 'winners', c.winners,
        'options', coalesce((select jsonb_agg(o.name order by o.position) from public.live_options o where o.category_id = c.id), '[]'::jsonb)) order by c.position)
      from public.live_categories c where c.live_ballot_id = v_b.id), '[]'::jsonb));
end $$;

-- Committee only: the live screen. Counts per nominee, updated every second or two by the client.
create function public.live_screen() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_b public.live_ballots%rowtype; v_c public.live_categories%rowtype;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  update public.live_ballots set status = 'live' where status = 'scheduled' and start_mode = 'ceremony' and starts_at <= now();
  select * into v_b from public.live_ballots order by (status = 'closed'), created_at desc limit 1;
  if not found then return jsonb_build_object('ballot', null); end if;
  select * into v_c from public.live_categories where live_ballot_id = v_b.id and state = 'voting' limit 1;
  if not found then
    select * into v_c from public.live_categories where live_ballot_id = v_b.id and state = 'done' order by closed_at desc limit 1;
  end if;
  if not found or v_b.status = 'scheduled' then
    return jsonb_build_object('ballot', jsonb_build_object('name', v_b.name, 'status', v_b.status, 'starts_at', v_b.starts_at), 'category', null);
  end if;
  return jsonb_build_object(
    'ballot', jsonb_build_object('name', v_b.name, 'status', v_b.status, 'starts_at', v_b.starts_at),
    'category', jsonb_build_object('id', v_c.id, 'name', v_c.name, 'mode', v_c.mode, 'group_size', v_c.group_size, 'state', v_c.state),
    'voted', (select count(*)::int from public.live_votes where category_id = v_c.id),
    'total', public.live_total(),
    'nominees', case
      when v_c.mode = 'everyone' then coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'count', (select count(*)::int from public.live_votes v where v.category_id = v_c.id and v.nominee = m.id::text)) order by m.name) from public.members m), '[]'::jsonb)
      when v_c.mode = 'preset' then coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'count', (select count(*)::int from public.live_votes v where v.category_id = v_c.id and v.nominee = o.id::text)) order by o.position) from public.live_options o where o.category_id = v_c.id), '[]'::jsonb)
      else coalesce((select jsonb_agg(jsonb_build_object('id', g.nominee, 'name', public.live_nominee_name(v_c.id, g.nominee), 'count', g.n) order by g.n desc, g.nominee) from (select nominee, count(*)::int n from public.live_votes where category_id = v_c.id group by nominee) g), '[]'::jsonb)
    end,
    'winners', case when v_c.state = 'done' then v_c.winners end);
end $$;

revoke execute on function public.live_create(text, text, jsonb), public.live_go_live(uuid), public.live_end(uuid), public.live_discard(uuid),
  public.live_open_category(uuid), public.live_close_category(uuid), public.live_vote(uuid, text), public.live_state(), public.live_admin(), public.live_screen() from public, anon;
grant execute on function public.live_create(text, text, jsonb), public.live_go_live(uuid), public.live_end(uuid), public.live_discard(uuid),
  public.live_open_category(uuid), public.live_close_category(uuid), public.live_vote(uuid, text), public.live_state(), public.live_admin(), public.live_screen() to authenticated;
