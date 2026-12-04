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
