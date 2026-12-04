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
