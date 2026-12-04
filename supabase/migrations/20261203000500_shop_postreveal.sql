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
