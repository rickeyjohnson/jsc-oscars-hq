-- DB CHANGE (not applied): when each member voted in past semesters, for the past voting stickers.
-- Own rows only; the committee can read all. Filled by supabase/manual/seed_past_votes.sql.

create table if not exists public.past_votes (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  season_label text not null,
  ballot_label text not null,
  voted_at timestamptz,  -- null = voted, but the time is unknown (Fall 23)
  unique (member_id, ballot_label)
);

alter table public.past_votes enable row level security;
revoke all on public.past_votes from anon, authenticated;
grant select on public.past_votes to authenticated;

create policy "past_votes_select" on public.past_votes
  for select to authenticated
  using (member_id in (select m.id from public.members m where m.user_id = (select auth.uid())) or public.is_committee());
