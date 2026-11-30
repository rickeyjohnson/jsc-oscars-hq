-- DB CHANGE (not applied): play-money prediction markets. Run BEFORE 20261201000200_markets_functions.sql.
-- Members can read market data; every write goes through the SECURITY DEFINER functions in the next file.

create table public.market_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance numeric(14,4) not null default 100 check (balance >= 0)
);

create table public.markets (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  category_id uuid not null unique references public.categories (id) on delete cascade,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'settled')),
  settled_at timestamptz,
  created_at timestamptz not null default now()
);
create index markets_season_id_idx on public.markets (season_id);

create table public.market_outcomes (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets (id) on delete cascade,
  nominee_id uuid not null references public.nominees (id) on delete cascade,
  q double precision not null,
  unique (market_id, nominee_id)
);
create index market_outcomes_nominee_id_idx on public.market_outcomes (nominee_id);

create table public.market_trades (
  id uuid primary key default gen_random_uuid(),
  market_id uuid not null references public.markets (id) on delete cascade,
  outcome_id uuid not null references public.market_outcomes (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  shares double precision not null,
  credits numeric(14,4) not null,
  price_after double precision not null,
  created_at timestamptz not null default now()
);
create index market_trades_market_id_idx on public.market_trades (market_id, created_at);
create index market_trades_outcome_id_idx on public.market_trades (outcome_id);
create index market_trades_user_id_idx on public.market_trades (user_id);

create table public.market_positions (
  user_id uuid not null references auth.users (id) on delete cascade,
  outcome_id uuid not null references public.market_outcomes (id) on delete cascade,
  shares double precision not null default 0,
  cost_basis numeric(14,4) not null default 0,
  primary key (user_id, outcome_id)
);
create index market_positions_outcome_id_idx on public.market_positions (outcome_id);

alter table public.market_accounts enable row level security;
alter table public.markets enable row level security;
alter table public.market_outcomes enable row level security;
alter table public.market_trades enable row level security;
alter table public.market_positions enable row level security;
revoke all on public.market_accounts, public.markets, public.market_outcomes, public.market_trades, public.market_positions from anon, authenticated;
grant select on public.market_accounts, public.markets, public.market_outcomes, public.market_trades, public.market_positions to authenticated;

create policy "market_accounts_select" on public.market_accounts
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_committee()));
create policy "market_positions_select" on public.market_positions
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_committee()));
create policy "markets_select" on public.markets for select to authenticated using (true);
create policy "market_outcomes_select" on public.market_outcomes for select to authenticated using (true);
create policy "market_trades_select" on public.market_trades for select to authenticated using (true);

-- Trading is open until the earlier of the ceremony and the results release.
create function public.markets_open(p_season uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select now() < least(coalesce(s.ceremony_at, 'infinity'::timestamptz), coalesce(s.results_released_at, 'infinity'::timestamptz))
    from public.seasons s where s.id = p_season
  ), false);
$$;
