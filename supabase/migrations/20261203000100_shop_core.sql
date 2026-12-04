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
