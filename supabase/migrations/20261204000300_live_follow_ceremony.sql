-- DB CHANGE (not applied): a live ballot that starts "with the ceremony" follows the season's ceremony time, even if the time is
-- changed after the ballot was made. Run after 20261204000200_live_publish.sql. Same functions as before, with the start time read live.

create or replace function public.live_state() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_b public.live_ballots%rowtype; v_c public.live_categories%rowtype; v_me uuid; v_mine text; v_voted int;
begin
  if v_uid is null then return null; end if;
  update public.live_ballots set status = 'live' where status = 'scheduled' and start_mode = 'ceremony' and (select s.ceremony_at from public.seasons s order by s.ceremony_at desc nulls last limit 1) <= now();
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

create or replace function public.live_screen() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_b public.live_ballots%rowtype; v_c public.live_categories%rowtype;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  update public.live_ballots set status = 'live' where status = 'scheduled' and start_mode = 'ceremony' and (select s.ceremony_at from public.seasons s order by s.ceremony_at desc nulls last limit 1) <= now();
  select * into v_b from public.live_ballots order by (status = 'closed'), created_at desc limit 1;
  if not found then return jsonb_build_object('ballot', null); end if;
  select * into v_c from public.live_categories where live_ballot_id = v_b.id and state = 'voting' limit 1;
  if not found then
    select * into v_c from public.live_categories where live_ballot_id = v_b.id and state = 'done' order by closed_at desc limit 1;
  end if;
  if not found or v_b.status = 'scheduled' then
    return jsonb_build_object('ballot', jsonb_build_object('name', v_b.name, 'status', v_b.status, 'starts_at', case when v_b.start_mode = 'ceremony' then (select s.ceremony_at from public.seasons s order by s.ceremony_at desc nulls last limit 1) else v_b.starts_at end), 'category', null);
  end if;
  return jsonb_build_object(
    'ballot', jsonb_build_object('name', v_b.name, 'status', v_b.status, 'starts_at', case when v_b.start_mode = 'ceremony' then (select s.ceremony_at from public.seasons s order by s.ceremony_at desc nulls last limit 1) else v_b.starts_at end),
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

create or replace function public.live_admin() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_b public.live_ballots%rowtype;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  select * into v_b from public.live_ballots order by (status = 'closed'), created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', v_b.id, 'name', v_b.name, 'status', v_b.status, 'start_mode', v_b.start_mode, 'starts_at', case when v_b.start_mode = 'ceremony' then (select s.ceremony_at from public.seasons s order by s.ceremony_at desc nulls last limit 1) else v_b.starts_at end,
    'published', v_b.published_ballot_id is not null,
    'results_released', coalesce((select s.results_released_at is not null from public.seasons s order by s.ceremony_at desc nulls last limit 1), false),
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'position', c.position, 'name', c.name, 'mode', c.mode, 'group_size', c.group_size, 'state', c.state, 'winners', c.winners,
        'options', coalesce((select jsonb_agg(o.name order by o.position) from public.live_options o where o.category_id = c.id), '[]'::jsonb)) order by c.position)
      from public.live_categories c where c.live_ballot_id = v_b.id), '[]'::jsonb));
end $$;
