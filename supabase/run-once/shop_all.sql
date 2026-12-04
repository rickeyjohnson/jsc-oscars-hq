-- Credits and the shop, all five migrations in order. Paste into the Supabase SQL editor once. Not applied automatically.

-- ======== 20261203000100_shop_core ========
-- DB CHANGE (not applied): credits ledger and the shop. Run after the Markets migrations.
-- Balances stay in market_accounts; every change is also a credit_ledger row. All writes go through the functions below.

create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  delta numeric(14,4) not null,
  kind text not null,
  ref uuid,
  created_at timestamptz not null default now()
);
create index credit_ledger_user_idx on public.credit_ledger (user_id, created_at);

create table public.shop_items (
  id text primary key,
  name text not null,
  price numeric(14,4) not null check (price >= 0),
  available_from text not null check (available_from in ('always', 'after_reveal', 'next_season')),
  needs_approval boolean not null default false,
  per_season_limit int,
  active boolean not null default true
);

create table public.shop_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null references public.shop_items (id),
  season_id uuid not null references public.seasons (id) on delete cascade,
  status text not null check (status in ('active', 'pending', 'approved', 'rejected', 'redeemed', 'used')),
  payload jsonb not null default '{}'::jsonb,
  price numeric(14,4) not null,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index shop_purchases_user_idx on public.shop_purchases (user_id, created_at);
create index shop_purchases_item_idx on public.shop_purchases (item_id, season_id);

alter table public.credit_ledger enable row level security;
alter table public.shop_items enable row level security;
alter table public.shop_purchases enable row level security;
revoke all on public.credit_ledger, public.shop_items, public.shop_purchases from anon, authenticated;
grant select on public.credit_ledger, public.shop_items, public.shop_purchases to authenticated;
create policy "credit_ledger_select" on public.credit_ledger for select to authenticated using (user_id = (select auth.uid()));
create policy "shop_items_select" on public.shop_items for select to authenticated using (true);
create policy "shop_purchases_select" on public.shop_purchases for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_committee()));

insert into public.shop_items (id, name, price, available_from, needs_approval, per_season_limit) values
  ('larry_refill', 'Larry refill', 15, 'always', false, null),
  ('avatar_ring', 'Avatar ring', 25, 'always', false, null),
  ('name_flair', 'Name flair', 40, 'always', false, null),
  ('victory_lap', 'Victory lap', 45, 'after_reveal', false, null),
  ('hot_take', 'Hot take poll', 50, 'after_reveal', true, null),
  ('asterisk', 'Asterisk', 60, 'after_reveal', true, null),
  ('speech_ticket', 'Acceptance speech ticket', 80, 'after_reveal', false, null),
  ('name_award', 'Name an award + pick the winner', 250, 'after_reveal', true, 1),
  ('myoc_auto', 'MYOC auto acceptance', 300, 'next_season', false, 1),
  ('extra_vote', 'Extra vote', 500, 'next_season', false, 1);

-- The current season is the one with the latest ceremony (same rule as the app).
create function public.shop_season() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.seasons order by ceremony_at desc nulls last limit 1;
$$;

create function public.shop_buy(p_item text, p_payload jsonb default '{}'::jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_item public.shop_items;
  v_season uuid := public.shop_season();
  v_released boolean;
  v_bal numeric;
  v_status text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'sign in to shop'; end if;
  if not exists (select 1 from public.members m where m.user_id = v_uid) then raise exception 'members only'; end if;
  select * into v_item from public.shop_items where id = p_item and active;
  if not found then raise exception 'no such item'; end if;
  select s.results_released_at is not null into v_released from public.seasons s where s.id = v_season;
  if v_item.available_from in ('after_reveal', 'next_season') and not coalesce(v_released, false) then raise exception 'not available yet'; end if;
  insert into public.market_accounts (user_id) values (v_uid) on conflict do nothing;
  select balance into v_bal from public.market_accounts where user_id = v_uid for update;
  if v_item.per_season_limit is not null and (
    select count(*) from public.shop_purchases where user_id = v_uid and item_id = p_item and season_id = v_season and status <> 'rejected'
  ) >= v_item.per_season_limit then raise exception 'limit reached'; end if;
  if v_bal < v_item.price then raise exception 'not enough credits'; end if;
  v_status := case when v_item.needs_approval or (p_item = 'name_flair' and coalesce((p_payload->>'custom')::boolean, false)) then 'pending' else 'active' end;
  update public.market_accounts set balance = balance - v_item.price where user_id = v_uid;
  insert into public.shop_purchases (user_id, item_id, season_id, status, payload, price)
    values (v_uid, p_item, v_season, v_status, coalesce(p_payload, '{}'::jsonb), v_item.price) returning id into v_id;
  insert into public.credit_ledger (user_id, delta, kind, ref) values (v_uid, -v_item.price, 'shop_buy', v_id);
  return v_id;
end $$;

create function public.shop_review(p_purchase uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.shop_purchases;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  select * into v_p from public.shop_purchases where id = p_purchase for update;
  if not found then raise exception 'no such purchase'; end if;
  if v_p.status <> 'pending' then return; end if;
  if p_approve then
    update public.shop_purchases set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now() where id = p_purchase;
  else
    update public.shop_purchases set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now() where id = p_purchase;
    update public.market_accounts set balance = balance + v_p.price where user_id = v_p.user_id;
    insert into public.credit_ledger (user_id, delta, kind, ref) values (v_p.user_id, v_p.price, 'shop_refund', p_purchase);
  end if;
end $$;

create function public.shop_redeem(p_purchase uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.shop_purchases;
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  select * into v_p from public.shop_purchases where id = p_purchase for update;
  if not found or v_p.item_id <> 'speech_ticket' then raise exception 'no such ticket'; end if;
  if v_p.status <> 'active' then raise exception 'ticket already redeemed'; end if;
  update public.shop_purchases set status = 'redeemed', reviewed_by = auth.uid(), reviewed_at = now() where id = p_purchase;
end $$;

revoke all on function public.shop_buy(text, jsonb), public.shop_review(uuid, boolean), public.shop_redeem(uuid) from public, anon;
grant execute on function public.shop_buy(text, jsonb), public.shop_review(uuid, boolean), public.shop_redeem(uuid) to authenticated;
revoke all on function public.shop_season() from public, anon;
grant execute on function public.shop_season() to authenticated;

-- ======== 20261203000200_shop_earning ========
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

-- ======== 20261203000300_larry_refill ========
-- DB CHANGE (not applied): a Larry refill purchase adds 10 questions to today's allowance. Run after 20261203000100_shop_core.sql.
-- Same signature and result shape as before, so the edge function needs no change.
create or replace function public.chat_take_quota(p_user_cap int, p_global_cap int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid   uuid := auth.uid();
  today date := (now() at time zone 'America/New_York')::date;
  mine  int;
  total int;
  cap   int;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('chat_take_quota'));
  select p_user_cap + 10 * count(*)::int into cap from public.shop_purchases
    where user_id = uid and item_id = 'larry_refill' and status = 'active'
      and (created_at at time zone 'America/New_York')::date = today;
  select coalesce(sum(n), 0) into total from public.chat_usage where day = today;
  select coalesce(max(n), 0) into mine from public.chat_usage where day = today and user_id = uid;
  if mine >= cap then
    return jsonb_build_object('ok', false, 'reason', 'user', 'left', 0);
  end if;
  if total >= p_global_cap then
    return jsonb_build_object('ok', false, 'reason', 'global', 'left', 0);
  end if;
  insert into public.chat_usage (day, user_id, n) values (today, uid, 1)
  on conflict (day, user_id) do update set n = public.chat_usage.n + 1;
  return jsonb_build_object('ok', true, 'reason', null, 'left', cap - mine - 1);
end;
$$;

-- ======== 20261203000400_cosmetics ========
-- DB CHANGE (not applied): what each member shows off. Run after 20261203000100_shop_core.sql.
-- The latest ring and the latest flair that are live (bought, and for typed flair, approved). One row per member who has any.
create function public.member_cosmetics() returns table (member_id uuid, name text, ring text, flair text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.name,
    (select p.payload->>'color' from public.shop_purchases p
       where p.user_id = m.user_id and p.item_id = 'avatar_ring' and p.status = 'active' order by p.created_at desc limit 1),
    (select p.payload->>'text' from public.shop_purchases p
       where p.user_id = m.user_id and p.item_id = 'name_flair' and p.status in ('active', 'approved') order by p.created_at desc limit 1)
  from public.members m
  where m.user_id is not null;
$$;
revoke all on function public.member_cosmetics() from public, anon;
grant execute on function public.member_cosmetics() to authenticated;

-- ======== 20261203000500_shop_postreveal ========
-- DB CHANGE (not applied): after-the-reveal shop items: victory laps, hot take polls, asterisks, named awards (speech tickets need nothing extra).
-- Run after 20261203000100_shop_core.sql.

-- A purchase is checked as it is stored, so a bad payload rolls the whole buy back (the credits too).
create function public.shop_validate_purchase() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
begin
  if new.item_id = 'victory_lap' then
    select m.id into v_member from public.members m where m.user_id = new.user_id;
    if not exists (
      select 1 from public.results r join public.nominees n on n.id = r.winner_nominee_id
      where r.category_id = (new.payload->>'category_id')::uuid and v_member = any (n.member_ids)
    ) then raise exception 'you did not win that category'; end if;
  elsif new.item_id = 'asterisk' then
    if not exists (select 1 from public.results r where r.category_id = (new.payload->>'category_id')::uuid) then raise exception 'that category has no result'; end if;
    if length(btrim(coalesce(new.payload->>'text', ''))) not between 1 and 80 then raise exception 'footnote must be 1 to 80 characters'; end if;
  elsif new.item_id = 'hot_take' then
    if length(btrim(coalesce(new.payload->>'question', ''))) not between 1 and 120 then raise exception 'question must be 1 to 120 characters'; end if;
  elsif new.item_id = 'name_award' then
    if length(btrim(coalesce(new.payload->>'title', ''))) not between 1 and 60 then raise exception 'award name must be 1 to 60 characters'; end if;
    if not exists (select 1 from public.members m where m.id = (new.payload->>'recipient_member_id')::uuid) then raise exception 'pick a member to win it'; end if;
  end if;
  return new;
end $$;
create trigger shop_purchases_validate before insert on public.shop_purchases
  for each row execute function public.shop_validate_purchase();

create table public.hot_take_votes (
  purchase_id uuid not null references public.shop_purchases (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  yes boolean not null,
  primary key (purchase_id, user_id)
);
alter table public.hot_take_votes enable row level security;
revoke all on public.hot_take_votes from anon, authenticated;

-- A poll is live for a day after the committee approves it.
create function public.hot_take_vote(p_purchase uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.members m where m.user_id = v_uid) then raise exception 'members only'; end if;
  if not exists (
    select 1 from public.shop_purchases p
    where p.id = p_purchase and p.item_id = 'hot_take' and p.status = 'approved' and p.reviewed_at > now() - interval '1 day'
  ) then raise exception 'that poll is not open'; end if;
  insert into public.hot_take_votes (purchase_id, user_id, yes) values (p_purchase, v_uid, p_yes)
  on conflict (purchase_id, user_id) do update set yes = excluded.yes;
end $$;

create function public.hot_takes() returns table (purchase_id uuid, name text, question text, yes_count bigint, no_count bigint, my_vote boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(m.name, 'A member'), p.payload->>'question',
    (select count(*) from public.hot_take_votes v where v.purchase_id = p.id and v.yes),
    (select count(*) from public.hot_take_votes v where v.purchase_id = p.id and not v.yes),
    (select v.yes from public.hot_take_votes v where v.purchase_id = p.id and v.user_id = auth.uid())
  from public.shop_purchases p left join public.members m on m.user_id = p.user_id
  where p.item_id = 'hot_take' and p.status = 'approved' and p.reviewed_at > now() - interval '1 day'
  order by p.reviewed_at desc;
$$;

create function public.victory_laps() returns table (purchase_id uuid, name text, category text)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(m.name, 'A member'), c.name
  from public.shop_purchases p
  left join public.members m on m.user_id = p.user_id
  left join public.categories c on c.id = (p.payload->>'category_id')::uuid
  where p.item_id = 'victory_lap' and p.status = 'active' and p.created_at > now() - interval '1 day'
  order by p.created_at desc;
$$;

create function public.result_asterisks(p_season uuid) returns table (category_id uuid, text text, name text)
language sql stable security definer set search_path = '' as $$
  select (p.payload->>'category_id')::uuid, p.payload->>'text', coalesce(m.name, 'A member')
  from public.shop_purchases p left join public.members m on m.user_id = p.user_id
  where p.item_id = 'asterisk' and p.status = 'approved' and p.season_id = p_season
  order by p.reviewed_at;
$$;

create function public.special_awards(p_season uuid) returns table (purchase_id uuid, title text, recipient text, buyer text, reason text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.payload->>'title', coalesce(r.name, 'A member'), coalesce(b.name, 'A member'), nullif(p.payload->>'reason', '')
  from public.shop_purchases p
  left join public.members r on r.id = (p.payload->>'recipient_member_id')::uuid
  left join public.members b on b.user_id = p.user_id
  where p.item_id = 'name_award' and p.status = 'approved' and p.season_id = p_season
  order by p.reviewed_at;
$$;

revoke all on function public.hot_take_vote(uuid, boolean), public.hot_takes(), public.victory_laps(), public.result_asterisks(uuid), public.special_awards(uuid) from public, anon;
grant execute on function public.hot_take_vote(uuid, boolean), public.hot_takes(), public.victory_laps(), public.result_asterisks(uuid), public.special_awards(uuid) to authenticated;
revoke all on function public.shop_validate_purchase() from public, anon, authenticated;
