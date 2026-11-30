-- DB CHANGE (not applied): market maker, trading, settlement. Run after 20261201000100_markets_tables.sql.
-- The math mirrors client/src/lib/markets/lmsr.ts (liquidity 40; a share pays 1 credit if it wins).

create function public.market_cost(p_q double precision[]) returns double precision
language sql immutable set search_path = '' as $$
  select 40 * ln(sum(exp(v / 40))) from unnest(p_q) as v;
$$;

create function public.market_season_of(p_market uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.season_id from public.markets m where m.id = p_market;
$$;

-- Can this user trade in this season right now? Must have submitted a main ballot; the committee only while a main ballot is open.
create function public.market_check_can_trade(p_season uuid, p_user uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_user is null then raise exception 'sign in to trade'; end if;
  if not public.markets_open(p_season) then raise exception 'trading closed'; end if;
  if not exists (
    select 1 from public.ballot_submissions s join public.ballots b on b.id = s.ballot_id
    where s.user_id = p_user and b.season_id = p_season and b.round = 'main'
  ) then raise exception 'submit your ballot to trade'; end if;
  if public.is_committee() and not exists (
    select 1 from public.ballots b where b.season_id = p_season and b.round = 'main' and public.ballot_is_open(b.id)
  ) then raise exception 'committee is view only once ballots close'; end if;
end $$;

create function public.market_add_category(p_category uuid, p_nominees uuid[], p_seed_prices numeric[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_season uuid;
  v_market uuid;
  i int;
begin
  select b.season_id into v_season from public.categories c join public.ballots b on b.id = c.ballot_id
    where c.id = p_category and b.round = 'main' and public.ballot_is_open(b.id);
  if v_season is null then raise exception 'pick a category from the open ballot'; end if;
  perform public.market_check_can_trade(v_season, v_uid);
  if coalesce(array_length(p_nominees, 1), 0) <> 3 or coalesce(array_length(p_seed_prices, 1), 0) <> 3 then raise exception 'pick exactly 3 nominees'; end if;
  if (select count(*) from public.nominees n where n.category_id = p_category and n.id = any (p_nominees)) <> 3 then raise exception 'nominees must belong to the category'; end if;
  if abs((select sum(v) from unnest(p_seed_prices) v) - 1) > 0.000001 or exists (select 1 from unnest(p_seed_prices) v where v <= 0 or v >= 1) then raise exception 'bad starting prices'; end if;
  if exists (select 1 from public.markets where category_id = p_category) then raise exception 'this category already has a market'; end if;
  insert into public.markets (season_id, category_id, created_by) values (v_season, p_category, v_uid) returning id into v_market;
  for i in 1..3 loop
    insert into public.market_outcomes (market_id, nominee_id, q) values (v_market, p_nominees[i], 40 * ln(p_seed_prices[i]::double precision));
  end loop;
  return v_market;
end $$;

create function public.market_add_outcome(p_market uuid, p_nominee uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_season uuid := public.market_season_of(p_market);
  v_cat uuid;
  v_s double precision;
  v_id uuid;
begin
  if v_season is null then raise exception 'unknown market'; end if;
  perform public.market_check_can_trade(v_season, v_uid);
  select m.category_id into v_cat from public.markets m where m.id = p_market and m.status = 'open' for update;
  if v_cat is null then raise exception 'market is closed'; end if;
  if not exists (select 1 from public.nominees n where n.id = p_nominee and n.category_id = v_cat) then raise exception 'nominee is not in this category'; end if;
  if exists (select 1 from public.market_outcomes o where o.market_id = p_market and o.nominee_id = p_nominee) then raise exception 'already in this market'; end if;
  select sum(exp(o.q / 40)) into v_s from public.market_outcomes o where o.market_id = p_market;
  insert into public.market_outcomes (market_id, nominee_id, q) values (p_market, p_nominee, 40 * ln((0.03 * v_s) / 0.97)) returning id into v_id;
  return v_id;
end $$;

-- p_side 'buy': p_amount = credits to spend. 'sell': p_amount = shares to sell. Returns the new price and balance.
create function public.market_trade(p_outcome uuid, p_side text, p_amount numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_market uuid;
  v_season uuid;
  v_ids uuid[];
  v_q double precision[];
  v_idx int;
  v_base double precision;
  v_lo double precision := 0;
  v_hi double precision;
  v_mid double precision;
  v_shares double precision;
  v_credits double precision;
  v_bal numeric;
  v_pos public.market_positions;
  v_price double precision;
  k int;
begin
  if p_side not in ('buy', 'sell') or p_amount is null or p_amount <= 0 then raise exception 'bad trade'; end if;
  select o.market_id into v_market from public.market_outcomes o where o.id = p_outcome;
  if v_market is null then raise exception 'unknown outcome'; end if;
  v_season := public.market_season_of(v_market);
  perform public.market_check_can_trade(v_season, v_uid);
  perform 1 from public.markets m where m.id = v_market and m.status = 'open' for update;
  if not found then raise exception 'market is closed'; end if;

  insert into public.market_accounts (user_id) values (v_uid) on conflict do nothing;
  select balance into v_bal from public.market_accounts where user_id = v_uid for update;
  select array_agg(o.id order by o.id), array_agg(o.q order by o.id) into v_ids, v_q from public.market_outcomes o where o.market_id = v_market;
  v_idx := array_position(v_ids, p_outcome);
  v_base := public.market_cost(v_q);
  insert into public.market_positions (user_id, outcome_id) values (v_uid, p_outcome) on conflict do nothing;
  select * into v_pos from public.market_positions where user_id = v_uid and outcome_id = p_outcome for update;

  if p_side = 'buy' then
    if p_amount > v_bal then raise exception 'not enough credits'; end if;
    v_hi := p_amount::double precision * 100;
    for k in 1..40 loop
      v_mid := (v_lo + v_hi) / 2;
      v_q[v_idx] := v_q[v_idx] + v_mid;
      if public.market_cost(v_q) - v_base < p_amount then v_lo := v_mid; else v_hi := v_mid; end if;
      v_q[v_idx] := v_q[v_idx] - v_mid;
    end loop;
    v_shares := v_lo;
    v_credits := p_amount;
    v_q[v_idx] := v_q[v_idx] + v_shares;
    update public.market_accounts set balance = balance - p_amount where user_id = v_uid;
    update public.market_positions set shares = shares + v_shares, cost_basis = cost_basis + p_amount where user_id = v_uid and outcome_id = p_outcome;
    v_bal := v_bal - p_amount;
  else
    if p_amount::double precision > v_pos.shares + 0.0000001 then raise exception 'you do not hold that many shares'; end if;
    v_shares := least(p_amount::double precision, v_pos.shares);
    v_q[v_idx] := v_q[v_idx] - v_shares;
    v_credits := v_base - public.market_cost(v_q);
    update public.market_accounts set balance = balance + round(v_credits::numeric, 4) where user_id = v_uid;
    update public.market_positions
      set cost_basis = case when shares > 0 then cost_basis * (1 - v_shares / shares) else 0 end, shares = shares - v_shares
      where user_id = v_uid and outcome_id = p_outcome;
    v_bal := v_bal + round(v_credits::numeric, 4);
    v_shares := -v_shares;
  end if;

  update public.market_outcomes set q = v_q[v_idx] where id = p_outcome;
  v_price := exp(v_q[v_idx] / 40) / (select sum(exp(x / 40)) from unnest(v_q) x);
  insert into public.market_trades (market_id, outcome_id, user_id, shares, credits, price_after)
    values (v_market, p_outcome, v_uid, v_shares, case when p_side = 'buy' then v_credits else -v_credits end, v_price);
  return jsonb_build_object('price', v_price, 'balance', v_bal, 'shares', v_shares);
end $$;

-- Committee: remove a market (or one outcome) that nobody has traded on yet.
create function public.market_remove(p_market uuid, p_outcome uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  if exists (select 1 from public.market_trades t where t.market_id = p_market and (p_outcome is null or t.outcome_id = p_outcome)) then
    raise exception 'people already traded on this';
  end if;
  if p_outcome is null then delete from public.markets where id = p_market;
  else delete from public.market_outcomes where id = p_outcome and market_id = p_market; end if;
end $$;

-- Committee (or the release flow): pay out every open market whose category has a result. Safe to run twice.
create function public.market_settle_season(p_season uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  m record;
  v_winner uuid;
  v_winner_nominee uuid;
  n int := 0;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  for m in select mk.id, mk.category_id from public.markets mk where mk.season_id = p_season and mk.status = 'open' for update loop
    if not exists (select 1 from public.results r where r.category_id = m.category_id) then continue; end if;
    select r.winner_nominee_id into v_winner_nominee from public.results r where r.category_id = m.category_id;
    select o.id into v_winner from public.market_outcomes o where o.market_id = m.id and o.nominee_id = v_winner_nominee;
    if v_winner_nominee is not null then
      -- A winner that nobody listed in the market means every position loses.
      update public.market_accounts a set balance = a.balance + round(p.shares::numeric, 4)
        from public.market_positions p where v_winner is not null and p.outcome_id = v_winner and p.user_id = a.user_id and p.shares > 0;
    else
      -- No single winner (a tie): everyone gets their cost back.
      update public.market_accounts a set balance = a.balance + p.total
        from (select pos.user_id, sum(pos.cost_basis) as total from public.market_positions pos
              join public.market_outcomes o on o.id = pos.outcome_id where o.market_id = m.id group by pos.user_id) p
        where p.user_id = a.user_id;
    end if;
    update public.markets set status = 'settled', settled_at = now() where id = m.id;
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.market_leaderboard(p_season uuid) returns table (user_id uuid, name text, balance numeric)
language sql stable security definer set search_path = '' as $$
  select a.user_id, coalesce(m.name, 'Member'), a.balance
  from public.market_accounts a left join public.members m on m.user_id = a.user_id
  order by a.balance desc, m.name;
$$;

revoke all on function public.market_add_category(uuid, uuid[], numeric[]), public.market_add_outcome(uuid, uuid),
  public.market_trade(uuid, text, numeric), public.market_remove(uuid, uuid), public.market_settle_season(uuid),
  public.market_leaderboard(uuid) from public, anon;
grant execute on function public.market_add_category(uuid, uuid[], numeric[]), public.market_add_outcome(uuid, uuid),
  public.market_trade(uuid, text, numeric), public.market_remove(uuid, uuid), public.market_settle_season(uuid),
  public.market_leaderboard(uuid) to authenticated;
revoke all on function public.market_cost(double precision[]), public.market_season_of(uuid), public.market_check_can_trade(uuid, uuid) from public, anon, authenticated;
