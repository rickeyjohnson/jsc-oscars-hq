-- DB CHANGE (not applied): committee approval for claimed awards.
-- A member's claim lands on their own shelf right away, marked pending, until the committee approves it.
-- Everything already on shelves is approved. A member can't approve their own award; changing an approved award's name sends it back to pending.

alter table public.trophy_awards add column if not exists verified boolean not null default false;
update public.trophy_awards set verified = true;

create or replace function public.trophy_awards_guard() returns trigger
language plpgsql
as $$
begin
  -- The SQL editor and server code (no signed-in user) and the committee may set it freely.
  if auth.uid() is not null and not public.is_committee() then
    if tg_op = 'INSERT' then
      new.verified := false;
    elsif new.award is distinct from old.award then
      new.verified := false;
    else
      new.verified := old.verified;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trophy_awards_guard on public.trophy_awards;
create trigger trophy_awards_guard before insert or update on public.trophy_awards
  for each row execute function public.trophy_awards_guard();

create policy "trophy_awards_committee_select" on public.trophy_awards
  for select to authenticated using (public.is_committee());
create policy "trophy_awards_committee_update" on public.trophy_awards
  for update to authenticated using (public.is_committee()) with check (public.is_committee());
create policy "trophy_awards_committee_delete" on public.trophy_awards
  for delete to authenticated using (public.is_committee());
