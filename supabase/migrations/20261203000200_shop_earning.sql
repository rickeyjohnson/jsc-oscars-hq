-- DB CHANGE (not applied): earning credits from the Labs games, and the Markets leaderboard by lifetime profit.
-- Run after 20261203000100_shop_core.sql. Game earnings are capped at 20 a day (America/New_York day).

create function public.game_today_earned(p_user uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(delta), 0) from public.credit_ledger
  where user_id = p_user and kind in ('higher_lower', 'slots')
    and (created_at at time zone 'America/New_York')::date = (now() at time zone 'America/New_York')::date;
$$;

-- Pays up to p_amount, never past the daily cap. Returns what was paid.
create function public.game_pay(p_user uuid, p_kind text, p_amount numeric) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_room numeric;
  v_pay numeric;
begin
  perform pg_advisory_xact_lock(hashtext('game_pay:' || p_user::text));
  v_room := greatest(20 - public.game_today_earned(p_user), 0);
  v_pay := least(p_amount, v_room);
  if v_pay <= 0 then return 0; end if;
  insert into public.market_accounts (user_id) values (p_user) on conflict do nothing;
  update public.market_accounts set balance = balance + v_pay where user_id = p_user;
  insert into public.credit_ledger (user_id, delta, kind) values (p_user, v_pay, p_kind);
  return v_pay;
end $$;

-- A higher-or-lower streak reached p_value. Pays 1 on every multiple of 3, at most once every 2 seconds.
create function public.game_earn(p_kind text, p_value int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_paid numeric := 0;
begin
  if v_uid is null or not exists (select 1 from public.members m where m.user_id = v_uid) then raise exception 'members only'; end if;
  if p_kind <> 'higher_lower' then raise exception 'unknown game'; end if;
  if p_value > 0 and p_value % 3 = 0
     and not exists (select 1 from public.credit_ledger where user_id = v_uid and kind = 'higher_lower' and created_at > now() - interval '2 seconds') then
    v_paid := public.game_pay(v_uid, 'higher_lower', 1);
  end if;
  return jsonb_build_object('paid', v_paid, 'today', public.game_today_earned(v_uid), 'cap', 20);
end $$;

-- One slot spin, rolled here. Odds mirror client/src/lib/labs/slots.ts (jackpot 8%, pair 25%). A jackpot pays 2.
create function public.slot_spin(p_faces int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_roll double precision := random();
  v_a int; v_b int; v_c int;
  v_outcome text;
  v_paid numeric := 0;
begin
  if v_uid is null or not exists (select 1 from public.members m where m.user_id = v_uid) then raise exception 'members only'; end if;
  if p_faces < 1 then raise exception 'no faces'; end if;
  v_a := floor(random() * p_faces)::int;
  if v_roll < 0.08 then
    v_b := v_a; v_c := v_a; v_outcome := 'jackpot';
  elsif v_roll < 0.33 and p_faces > 1 then
    v_b := v_a; v_c := (v_a + 1 + floor(random() * (p_faces - 1))::int) % p_faces; v_outcome := 'pair';
  else
    v_b := floor(random() * p_faces)::int; v_c := floor(random() * p_faces)::int;
    v_outcome := case when v_a = v_b and v_b = v_c then 'jackpot' when v_a = v_b or v_b = v_c or v_a = v_c then 'pair' else 'miss' end;
  end if;
  if v_outcome = 'jackpot' then v_paid := public.game_pay(v_uid, 'slots', 2); end if;
  return jsonb_build_object('faces', jsonb_build_array(v_a, v_b, v_c), 'outcome', v_outcome, 'paid', v_paid);
end $$;

-- Ranked by lifetime market profit: balance minus the 100 start, minus game earnings and shop moves.
drop function public.market_leaderboard(uuid);
create function public.market_leaderboard(p_season uuid) returns table (user_id uuid, name text, balance numeric, profit numeric)
language sql stable security definer set search_path = '' as $$
  select a.user_id, coalesce(m.name, 'Member'), a.balance,
         a.balance - 100 - coalesce((select sum(l.delta) from public.credit_ledger l where l.user_id = a.user_id), 0)
  from public.market_accounts a left join public.members m on m.user_id = a.user_id
  order by 4 desc, m.name;
$$;

revoke all on function public.game_today_earned(uuid), public.game_pay(uuid, text, numeric) from public, anon, authenticated;
revoke all on function public.game_earn(text, int), public.slot_spin(int), public.market_leaderboard(uuid) from public, anon;
grant execute on function public.game_earn(text, int), public.slot_spin(int), public.market_leaderboard(uuid) to authenticated;
