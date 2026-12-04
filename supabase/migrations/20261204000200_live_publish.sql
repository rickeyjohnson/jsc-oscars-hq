-- DB CHANGE (not applied): add a finished live ballot to the real results and stats. Run after 20261204000100_live_ballots.sql.
-- The committee presses one button, after the results are released. It writes an ordinary ballot (with categories, nominees, votes
-- and results) for the current season, so Results, the leaderboard and My stats pick the wins up with no other change.
-- A category nobody voted on, or that was never opened, is left out. A tie has no winner (nominations still count).

alter table public.live_ballots add column if not exists published_ballot_id uuid references public.ballots (id) on delete set null;

-- Same function as before, plus whether it was added to results and whether the results are released.
create or replace function public.live_admin() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_b public.live_ballots%rowtype;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  select * into v_b from public.live_ballots order by (status = 'closed'), created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', v_b.id, 'name', v_b.name, 'status', v_b.status, 'start_mode', v_b.start_mode, 'starts_at', v_b.starts_at,
    'published', v_b.published_ballot_id is not null,
    'results_released', coalesce((select s.results_released_at is not null from public.seasons s order by s.ceremony_at desc nulls last limit 1), false),
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'position', c.position, 'name', c.name, 'mode', c.mode, 'group_size', c.group_size, 'state', c.state, 'winners', c.winners,
        'options', coalesce((select jsonb_agg(o.name order by o.position) from public.live_options o where o.category_id = c.id), '[]'::jsonb)) order by c.position)
      from public.live_categories c where c.live_ballot_id = v_b.id), '[]'::jsonb));
end $$;

create function public.live_publish(p_ballot uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_lb public.live_ballots%rowtype; v_season public.seasons%rowtype; v_new uuid := gen_random_uuid();
  v_open timestamptz; v_close timestamptz;
  c public.live_categories%rowtype; v_cat uuid; k record; v_nom uuid; v_map jsonb;
  v_ids uuid[]; v_top3 uuid[]; v_leaders uuid[]; v_win uuid; v_places jsonb;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  select * into v_lb from public.live_ballots where id = p_ballot for update;
  if not found or v_lb.status <> 'closed' then raise exception 'end the live ballot first'; end if;
  if v_lb.published_ballot_id is not null then raise exception 'already added to results'; end if;
  select * into v_season from public.seasons order by ceremony_at desc nulls last limit 1;
  if v_season.results_released_at is null then raise exception 'release the results first'; end if;
  select min(opened_at), max(closed_at) into v_open, v_close from public.live_categories where live_ballot_id = p_ballot and state = 'done';
  if v_open is null then raise exception 'no category was voted on'; end if;
  if v_close <= v_open then v_close := v_open + interval '1 second'; end if;

  insert into public.ballots (id, season_id, name, round, status, opens_at, closes_at)
    values (v_new, v_season.id, v_lb.name, 'main', 'released', v_open, v_close);

  for c in select * from public.live_categories where live_ballot_id = p_ballot and state = 'done' order by position loop
    if not exists (select 1 from public.live_votes where category_id = c.id) then continue; end if;
    v_cat := gen_random_uuid();
    insert into public.categories (id, ballot_id, name, sort_order, nominee_mode, group_size)
      values (v_cat, v_new, c.name, c.position, c.mode::public.nominee_mode, c.group_size);

    v_map := '{}'::jsonb;
    if c.mode = 'preset' then
      for k in select o.id::text as key, o.name from public.live_options o where o.category_id = c.id order by o.position loop
        insert into public.nominees (category_id, display_name, type, member_ids, created_by) values (v_cat, k.name, 'noun', '{}', null) returning id into v_nom;
        v_map := v_map || jsonb_build_object(k.key, v_nom);
      end loop;
    else
      for k in select distinct nominee as key from public.live_votes where category_id = c.id loop
        insert into public.nominees (category_id, display_name, type, member_ids, created_by)
          values (v_cat, public.live_nominee_name(c.id, k.key), (case when c.mode = 'group' then 'group' else 'person' end)::public.nominee_type,
                  (select array_agg(x::uuid order by x::uuid) from unnest(string_to_array(k.key, '|')) x), null)
          returning id into v_nom;
        v_map := v_map || jsonb_build_object(k.key, v_nom);
      end loop;
    end if;

    insert into public.votes (ballot_id, category_id, nominee_id, voter_id)
      select v_new, v_cat, (v_map ->> lv.nominee)::uuid, lv.voter_id from public.live_votes lv where lv.category_id = c.id;

    select array_agg(value::uuid) into v_ids from jsonb_each_text(v_map);
    select jsonb_agg(jsonb_build_object('nominee_id', nid, 'slot', case when rn <= 3 then rn end, 'place', pl, 'tied', same >= 2) order by rn),
           array_agg(nid order by rn) filter (where rn <= 3),
           array_agg(nid) filter (where pl = 1 and n > 0)
      into v_places, v_top3, v_leaders
      from (select nid, n, row_number() over (order by n desc, nid) rn, rank() over (order by n desc) pl, count(*) over (partition by n) same
              from (select value::uuid as nid, (select count(*) from public.live_votes lv where lv.category_id = c.id and lv.nominee = key) as n from jsonb_each_text(v_map)) x) y;
    v_win := case when array_length(v_leaders, 1) = 1 then v_leaders[1] end;
    insert into public.results (category_id, decided_ballot_id, winner_nominee_id, nominee_ids, top3_nominee_ids, decided_by, places)
      values (v_cat, v_new, v_win, v_ids, coalesce(v_top3, '{}'), case when v_win is not null then 'votes'::public.decided_by end, v_places);
  end loop;

  update public.live_ballots set published_ballot_id = v_new where id = p_ballot;
  return v_new;
end $$;
revoke execute on function public.live_publish(uuid) from public, anon;
grant execute on function public.live_publish(uuid) to authenticated;
