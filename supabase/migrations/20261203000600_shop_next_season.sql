-- DB CHANGE (not applied): shop tokens for next season: extra vote and MYOC auto acceptance.
-- Run after 20261203000100_shop_core.sql and 20261124000700_myoc_no_limit.sql.
-- A token bought in season S only works in a different (later) season.

create or replace function public.myoc_ideas_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_committee boolean;
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  if coalesce(auth.role(), '') not in ('authenticated','anon') then
    return new;
  end if;
  -- myoc_use_auto (shop token) accepts an idea on the member's behalf; it sets this flag for its own transaction only
  if current_setting('app.myoc_auto', true) = 'on' then
    return new;
  end if;
  v_committee := public.is_committee();

  if tg_op = 'INSERT' then
    -- everyone (committee too) suggests as a member
    if v_uid is null or new.author_id is distinct from v_uid then
      raise exception 'you can only suggest as yourself' using errcode = '42501';
    end if;
    if not exists (select 1 from public.members m where m.user_id = v_uid) then
      raise exception 'only claimed members can suggest' using errcode = '42501';
    end if;
    if not public.myoc_window_is_open(new.window_id) then
      raise exception 'suggestions are not open';
    end if;
    if new.status <> 'submitted' or new.merged_into is not null or new.assigned_category is not null then
      raise exception 'new ideas must be plain submissions';
    end if;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  -- UPDATE
  if new.window_id is distinct from old.window_id or new.author_id is distinct from old.author_id
     or new.created_at is distinct from old.created_at then
    raise exception 'ideas cannot be moved or re-owned';
  end if;
  if v_committee then
    if new.merged_into is not null and not exists (
      select 1 from public.myoc_ideas t where t.id = new.merged_into and t.window_id = old.window_id
    ) then
      raise exception 'merge target must be in the same window';
    end if;
    return new;
  end if;
  -- member rules
  if old.author_id is distinct from v_uid then
    raise exception 'not your idea' using errcode = '42501';
  end if;
  if not public.myoc_window_is_open(old.window_id) then
    raise exception 'suggestions are closed';
  end if;
  if old.status <> 'submitted' then
    raise exception 'this idea can no longer be changed';
  end if;
  if new.status not in ('submitted','withdrawn') then
    raise exception 'status is read-only' using errcode = '42501';
  end if;
  if new.merged_into is distinct from old.merged_into or new.assigned_category is distinct from old.assigned_category then
    raise exception 'committee-only field' using errcode = '42501';
  end if;
  return new;
end $$;

-- Which season a ballot or window belongs to is how "next season" is decided.
create function public.extra_vote_spend(p_ballot uuid, p_category uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_season uuid;
  v_token uuid;
begin
  if v_uid is null or not exists (select 1 from public.members m where m.user_id = v_uid) then raise exception 'members only'; end if;
  select b.season_id into v_season from public.ballots b where b.id = p_ballot and b.round = 'main' and public.ballot_is_open(b.id);
  if v_season is null then raise exception 'that ballot is not open'; end if;
  if not exists (select 1 from public.categories c where c.id = p_category and c.ballot_id = p_ballot) then raise exception 'that category is not on this ballot'; end if;
  if exists (select 1 from public.shop_purchases p where p.user_id = v_uid and p.item_id = 'extra_vote' and p.status = 'used' and p.payload->>'ballot_id' = p_ballot::text) then
    raise exception 'you already used an extra vote on this ballot';
  end if;
  select p.id into v_token from public.shop_purchases p
    where p.user_id = v_uid and p.item_id = 'extra_vote' and p.status = 'active' and p.season_id <> v_season
    order by p.created_at limit 1 for update;
  if v_token is null then
    if exists (select 1 from public.shop_purchases p where p.user_id = v_uid and p.item_id = 'extra_vote' and p.status = 'active') then
      raise exception 'available from next season';
    end if;
    raise exception 'you have no extra vote';
  end if;
  update public.shop_purchases set status = 'used', payload = payload || jsonb_build_object('ballot_id', p_ballot, 'category_id', p_category) where id = v_token;
end $$;

create function public.extra_votes_for_ballot(p_ballot uuid) returns table (voter_id uuid, category_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_committee() then raise exception 'committee only'; end if;
  return query
    select p.user_id, (p.payload->>'category_id')::uuid from public.shop_purchases p
    where p.item_id = 'extra_vote' and p.status = 'used' and p.payload->>'ballot_id' = p_ballot::text;
end $$;

create function public.myoc_use_auto(p_idea uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_season uuid;
  v_token uuid;
begin
  if v_uid is null or not exists (select 1 from public.members m where m.user_id = v_uid) then raise exception 'members only'; end if;
  select w.season_id into v_season from public.myoc_ideas i join public.myoc_windows w on w.id = i.window_id
    where i.id = p_idea and i.author_id = v_uid and i.status = 'submitted' and public.myoc_window_is_open(i.window_id);
  if v_season is null then raise exception 'that idea cannot be auto accepted'; end if;
  select p.id into v_token from public.shop_purchases p
    where p.user_id = v_uid and p.item_id = 'myoc_auto' and p.status = 'active' and p.season_id <> v_season
    order by p.created_at limit 1 for update;
  if v_token is null then
    if exists (select 1 from public.shop_purchases p where p.user_id = v_uid and p.item_id = 'myoc_auto' and p.status = 'active') then
      raise exception 'available from next season';
    end if;
    raise exception 'you have no auto acceptance';
  end if;
  perform set_config('app.myoc_auto', 'on', true);
  update public.myoc_ideas set status = 'accepted' where id = p_idea;
  perform set_config('app.myoc_auto', 'off', true);
  update public.shop_purchases set status = 'used', payload = payload || jsonb_build_object('idea_id', p_idea) where id = v_token;
end $$;

revoke all on function public.extra_vote_spend(uuid, uuid), public.extra_votes_for_ballot(uuid), public.myoc_use_auto(uuid) from public, anon;
grant execute on function public.extra_vote_spend(uuid, uuid), public.extra_votes_for_ballot(uuid), public.myoc_use_auto(uuid) to authenticated;
