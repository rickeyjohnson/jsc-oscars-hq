-- DB CHANGE (not applied): over/under lines on things you can vote for. Run after 20261201000200_markets_functions.sql.
-- A line is a market with two outcomes (over / under) on a number: a nominee's vote share or votes, a category's voters, or a member's wins.
-- The same trade function and math as category markets. "My own" lines are added by the committee by hand later.

alter table public.markets drop constraint if exists markets_category_id_key;
alter table public.markets alter column category_id drop not null;
alter table public.markets
  add column kind text not null default 'category' check (kind in ('category', 'line')),
  add column title text,
  add column metric text check (metric in ('share', 'votes', 'turnout', 'wins')),
  add column subject_nominee_id uuid references public.nominees (id) on delete cascade,
  add column subject_member_id uuid references public.members (id) on delete cascade,
  add column line_value numeric;
create unique index markets_category_unique_idx on public.markets (category_id) where kind = 'category';
create index markets_subject_nominee_idx on public.markets (subject_nominee_id);
create index markets_subject_member_idx on public.markets (subject_member_id);

alter table public.market_outcomes alter column nominee_id drop not null;
alter table public.market_outcomes add column side text check (side in ('over', 'under'));
create unique index market_outcomes_side_idx on public.market_outcomes (market_id, side) where side is not null;

create function public.market_create_line(p_metric text, p_category uuid, p_nominee uuid, p_member uuid, p_line numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_season uuid;
  v_title text;
  v_cat_name text;
  v_nom_name text;
  v_member_name text;
  v_market uuid;
begin
  if p_metric not in ('share', 'votes', 'turnout', 'wins') then raise exception 'unknown line type'; end if;
  if p_line is null or p_line < 0 or (p_metric = 'share' and p_line > 100) then raise exception 'bad line'; end if;
  if p_metric = 'wins' then
    select m.name into v_member_name from public.members m where m.id = p_member;
    if v_member_name is null then raise exception 'pick a member'; end if;
    -- the current season is the one with an open main ballot
    select b.season_id into v_season from public.ballots b where b.round = 'main' and public.ballot_is_open(b.id) limit 1;
    if v_season is null then raise exception 'no open ballot'; end if;
    v_title := v_member_name || '''s awards this season';
    p_category := null; p_nominee := null;
  else
    select b.season_id, c.name into v_season, v_cat_name
      from public.categories c join public.ballots b on b.id = c.ballot_id
      where c.id = p_category and b.round = 'main' and public.ballot_is_open(b.id);
    if v_season is null then raise exception 'pick a category from the open ballot'; end if;
    if p_metric in ('share', 'votes') then
      select n.display_name into v_nom_name from public.nominees n where n.id = p_nominee and n.category_id = p_category;
      if v_nom_name is null then raise exception 'nominee is not in this category'; end if;
      v_title := v_nom_name || '''s ' || case when p_metric = 'share' then 'vote share' else 'votes' end || ' in ' || v_cat_name;
    else
      v_title := 'Voters in ' || v_cat_name;
      p_nominee := null;
    end if;
    p_member := null;
  end if;
  perform public.market_check_can_trade(v_season, v_uid);
  if exists (
    select 1 from public.markets m where m.kind = 'line' and m.season_id = v_season and m.metric = p_metric and m.line_value = p_line
      and m.category_id is not distinct from p_category and m.subject_nominee_id is not distinct from p_nominee and m.subject_member_id is not distinct from p_member
  ) then raise exception 'that line already exists'; end if;
  insert into public.markets (season_id, category_id, created_by, kind, title, metric, subject_nominee_id, subject_member_id, line_value)
    values (v_season, p_category, v_uid, 'line', v_title, p_metric, p_nominee, p_member, p_line) returning id into v_market;
  insert into public.market_outcomes (market_id, side, q) values (v_market, 'over', 0), (v_market, 'under', 0);
  return v_market;
end $$;

-- Same as before, plus: pay out lines from the real vote counts and results. A line that lands exactly on the number refunds cost.
create or replace function public.market_settle_season(p_season uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  m record;
  v_winner uuid;
  v_winner_nominee uuid;
  v_value numeric;
  v_side text;
  v_ready boolean;
  n int := 0;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  for m in select mk.* from public.markets mk where mk.season_id = p_season and mk.status = 'open' for update loop
    v_winner := null;
    if m.kind = 'category' then
      if not exists (select 1 from public.results r where r.category_id = m.category_id) then continue; end if;
      select r.winner_nominee_id into v_winner_nominee from public.results r where r.category_id = m.category_id;
      select o.id into v_winner from public.market_outcomes o where o.market_id = m.id and o.nominee_id = v_winner_nominee;
      if v_winner_nominee is not null then
        update public.market_accounts a set balance = a.balance + round(p.shares::numeric, 4)
          from public.market_positions p where v_winner is not null and p.outcome_id = v_winner and p.user_id = a.user_id and p.shares > 0;
      else
        update public.market_accounts a set balance = a.balance + p.total
          from (select pos.user_id, sum(pos.cost_basis) as total from public.market_positions pos
                join public.market_outcomes o on o.id = pos.outcome_id where o.market_id = m.id group by pos.user_id) p
          where p.user_id = a.user_id;
      end if;
    else
      -- line: needs the real number
      if m.metric = 'wins' then
        select s.results_released_at is not null into v_ready from public.seasons s where s.id = p_season;
        if not coalesce(v_ready, false) then continue; end if;
        select count(*) into v_value from public.results r
          join public.categories c on c.id = r.category_id join public.ballots b on b.id = c.ballot_id and b.round = 'main' and b.season_id = p_season
          join public.nominees nm on nm.id = r.winner_nominee_id
          where m.subject_member_id = any (nm.member_ids);
      else
        if not exists (select 1 from public.results r where r.category_id = m.category_id) then continue; end if;
        if m.metric = 'turnout' then
          select count(*) into v_value from public.votes v join public.ballots b on b.id = v.ballot_id and b.round = 'main' where v.category_id = m.category_id;
        elsif m.metric = 'votes' then
          select count(*) into v_value from public.votes v join public.ballots b on b.id = v.ballot_id and b.round = 'main'
            where v.category_id = m.category_id and v.nominee_id = m.subject_nominee_id;
        else
          select coalesce(100.0 * count(*) filter (where v.nominee_id = m.subject_nominee_id) / nullif(count(*), 0), 0) into v_value
            from public.votes v join public.ballots b on b.id = v.ballot_id and b.round = 'main' where v.category_id = m.category_id;
        end if;
      end if;
      if v_value = m.line_value then
        update public.market_accounts a set balance = a.balance + p.total
          from (select pos.user_id, sum(pos.cost_basis) as total from public.market_positions pos
                join public.market_outcomes o on o.id = pos.outcome_id where o.market_id = m.id group by pos.user_id) p
          where p.user_id = a.user_id;
      else
        v_side := case when v_value > m.line_value then 'over' else 'under' end;
        update public.market_accounts a set balance = a.balance + round(p.shares::numeric, 4)
          from public.market_positions p join public.market_outcomes o on o.id = p.outcome_id
          where o.market_id = m.id and o.side = v_side and p.user_id = a.user_id and p.shares > 0;
      end if;
    end if;
    update public.markets set status = 'settled', settled_at = now() where id = m.id;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.market_create_line(text, uuid, uuid, uuid, numeric) from public, anon;
grant execute on function public.market_create_line(text, uuid, uuid, uuid, numeric) to authenticated;
